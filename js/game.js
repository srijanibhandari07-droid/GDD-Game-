window.TR = window.TR || {};

TR.Game = (function () {
  const el = id => document.getElementById(id);

  let renderer = null;
  let scene = null;
  let camera = null;
  let envTexture = null;
  let playerGroup = null;
  let activeCraftMesh = null;

  let gameState = 'menu'; // 'menu', 'play', 'paused', 'dead'
  let rafId = null;
  let theta = 0;
  let steerSmoothed = 0;
  let playerAltOffset = 0;
  let playerClearance = 0.88;
  let speed = 14;
  let speedOffset = 0;
  let distance = 0;
  let level = 1;
  let runCrystals = 0;
  let crystalCombo = 0;
  let crystalComboTimer = 0;
  let runScore = 0;
  let scoreFloat = 0;
  let runTime = 0;
  let timeLeft = null;
  let dodgedCount = 0;
  let maxSpeedHoldTime = 0;
  let usedPowerupThisRun = false;
  let pureLevelsCompleted = 0;
  let twistedClearedThisRun = 0;

  let hp = 1;
  let maxHp = 1;
  let invulnTimer = 0;
  let spawnCursorZ = -90;
  let shake = 0;
  let elapsed = 0;
  let cameraIndex = 0;
  let simAccum = 0;
  const FIXED_DT = 1 / 60;

  // Controls state
  const keys = {};
  let touchSteer = 0;
  let steerPointerId = null;
  let speedHold = 0;
  let joyX = 0;
  let joyY = 0;
  let joyPointerId = null;
  let tiltSteer = 0;

  // Adaptive quality & Performance monitor state
  let autoTier = 'medium';
  let fpsFrameCount = 0;
  let fpsTimeAccum = 0;
  let currentFps = 60;
  let currentFrameMs = 16.6;
  let highFpsStreak = 0;
  let lastRenderTime = 0;

  // Collision Debug Visualizer
  let debugGroup = null;
  let debugPlayerBox = null;
  let debugTunnelRing = null;
  let debugColliderPool = [];
  let lastHitDiag = null;
  let lastGoReason = 'Alive';
  let lastSubsteps = 1;

  const SHAPE_PROGRESSION = [
    'circle', 'hexagon', 'square', 'triangle', 'octagon',
    'spiral', 'twisted', 'irregular', 'openSpace'
  ];

  function resolveQualityPreset() {
    const s = TR.Storage.get().settings;
    if (s.graphics === 'auto') {
      return TR.CONFIG.GRAPHICS_PRESETS[autoTier] || TR.CONFIG.GRAPHICS_PRESETS.medium;
    }
    return TR.CONFIG.GRAPHICS_PRESETS[s.graphics] || TR.CONFIG.GRAPHICS_PRESETS.high;
  }

  function init() {
    const store = TR.Storage.get();
    autoTier = TR.CONFIG.isMobileDevice() ? 'medium' : 'high';
    const quality = resolveQualityPreset();
    cameraIndex = store.settings.cameraIndex || 0;

    const canvas = el('game-canvas');
    renderer = new THREE.WebGLRenderer({ canvas, antialias: quality.id !== 'low', powerPreference: 'high-performance' });
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.15;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;

    scene = new THREE.Scene();
    camera = new THREE.PerspectiveCamera(66, 1, 0.1, 240);
    camera.position.set(0, -1.6, 2.5);
    camera.lookAt(0, -1.2, -12);

    (function setupEnvMap() {
      const es = new THREE.Scene();
      es.background = new THREE.Color(0x1a2142);
      const mk = (c, s, x, y, z, w, h, d) => {
        const m = new THREE.Mesh(
          new THREE.BoxGeometry(w, h, d),
          new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(s) })
        );
        m.position.set(x, y, z);
        es.add(m);
      };
      mk(0xdfe9ff, 5, 0, 8, 0, 10, 0.5, 3);
      mk(0xffc890, 4, -8, 0, 2, 0.5, 5, 6);
      mk(0x9cc4ff, 3, 8, 1, -2, 0.5, 4, 6);
      mk(0xffffff, 3, 0, -2, -8, 8, 2, 0.5);
      const pm = new THREE.PMREMGenerator(renderer);
      envTexture = pm.fromScene(es, 0.02).texture;
      if (store.settings.reflections !== false) scene.environment = envTexture;
    })();

    TR.Tunnel.init(scene, quality);
    TR.Obstacles.init(TR.Tunnel.getWorld());
    TR.PowerUps.init(TR.Tunnel.getWorld());
    TR.Effects.init(scene, el('fx-canvas'), quality);
    TR.Missions.ensureDailyMissions();

    playerGroup = new THREE.Group();
    playerGroup.position.set(0, -(TR.CONFIG.TUNNEL_RADIUS - 0.88), TR.CONFIG.PLAYER_Z);
    scene.add(playerGroup);
    rebuildPlayerAircraft(store.selectedAircraft);

    initDebugHelpers();
    applyQuality();
    handleResize();

    window.addEventListener('resize', handleResize);
    window.addEventListener('orientationchange', () => setTimeout(handleResize, 120));
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', handleResize);
    }

    bindControls();

    TR.UI.bindHandlers({
      onStartRun: startRun,
      onPauseToggle: togglePause,
      onExitToMenu: exitToMenu,
      onCycleCamera: cycleCamera,
      onCraftChanged: id => rebuildPlayerAircraft(id),
      onQualityChanged: () => applyQuality(),
      onCameraChanged: idx => { cameraIndex = idx; },
      onDebugToggled: enabled => { if (debugGroup) debugGroup.visible = !!enabled; }
    });

    TR.UI.showScreen('menu');

    document.addEventListener('visibilitychange', () => {
      const s = TR.Storage.get().settings;
      if (document.hidden) {
        if (gameState === 'play' && s.autoPause) pauseRun();
        TR.Audio.suspend();
      } else {
        lastTime = performance.now();
        TR.Audio.resume();
      }
    });

    cancelAnimationFrame(rafId);
    rafId = requestAnimationFrame(loop);
  }

  function initDebugHelpers() {
    debugGroup = new THREE.Group();
    debugGroup.visible = !!TR.Storage.get().settings.debugMode;
    scene.add(debugGroup);

    debugPlayerBox = new THREE.Mesh(
      new THREE.BoxGeometry(0.92, 0.56, 1.04),
      new THREE.MeshBasicMaterial({ color: 0x00ff88, wireframe: true })
    );
    debugGroup.add(debugPlayerBox);

    const ringPts = [];
    for (let i = 0; i <= 36; i++) {
      const a = (i / 36) * Math.PI * 2;
      ringPts.push(Math.sin(a) * 5, -Math.cos(a) * 5, 0);
    }
    const ringGeo = new THREE.BufferGeometry();
    ringGeo.setAttribute('position', new THREE.Float32BufferAttribute(ringPts, 3));
    debugTunnelRing = new THREE.Line(ringGeo, new THREE.LineBasicMaterial({ color: 0x38bdf8 }));
    debugTunnelRing.position.z = TR.CONFIG.PLAYER_Z;
    debugGroup.add(debugTunnelRing);

    const colGeo = new THREE.BoxGeometry(1, 1, 1);
    const colMat = new THREE.MeshBasicMaterial({ color: 0xff3366, wireframe: true });
    debugColliderPool = [];
    for (let i = 0; i < 24; i++) {
      const m = new THREE.Mesh(colGeo, colMat);
      m.visible = false;
      TR.Tunnel.getWorld().add(m);
      debugColliderPool.push(m);
    }
  }

  function updateDebugVisuals(dt, activeColliders) {
    const enabled = !!TR.Storage.get().settings.debugMode;
    if (debugGroup) debugGroup.visible = enabled;

    for (let i = 0; i < debugColliderPool.length; i++) {
      debugColliderPool[i].visible = false;
    }

    if (!enabled) {
      TR.UI.updateDebugPanel({ visible: false });
      return;
    }

    if (debugPlayerBox) {
      debugPlayerBox.position.copy(playerGroup.position);
    }
    if (debugTunnelRing) {
      const pos = debugTunnelRing.geometry.attributes.position;
      for (let i = 0; i <= 36; i++) {
        const a = (i / 36) * Math.PI * 2;
        const r = TR.Tunnel.getSurfaceRadius(theta + a, TR.CONFIG.PLAYER_Z);
        pos.array[i * 3] = r * Math.sin(a);
        pos.array[i * 3 + 1] = -r * Math.cos(a);
      }
      pos.needsUpdate = true;
    }

    let dbgIdx = 0;
    for (let i = 0; i < activeColliders.length && dbgIdx < debugColliderPool.length; i++) {
      const item = activeColliders[i];
      if (!item.active || item.kind === 'crystal' || item.z < -70 || item.z > 6) continue;
      const box = debugColliderPool[dbgIdx++];
      box.visible = true;
      box.position.copy(item.group.position);
      box.rotation.z = item.group.rotation.z;
      const w = item.width || (item.halfAngle ? item.halfAngle * 2 * TR.CONFIG.TUNNEL_RADIUS : 2.2);
      const h = Math.max(0.4, (item.radialMax || 1.5) - (item.radialMin || 0));
      box.scale.set(w, h, (item.zHalf || 0.5) * 2);
    }

    TR.UI.updateDebugPanel({
      visible: true,
      px: playerGroup.position.x.toFixed(2),
      py: playerGroup.position.y.toFixed(2),
      pz: playerGroup.position.z.toFixed(2),
      theta: theta.toFixed(2),
      clearance: playerClearance.toFixed(2),
      speed: speed.toFixed(1),
      dt: dt.toFixed(4),
      substeps: lastSubsteps,
      colliders: activeColliders.length,
      tunnelR: TR.Tunnel.getSurfaceRadius(theta, TR.CONFIG.PLAYER_Z).toFixed(2),
      lastHit: lastHitDiag ? (lastHitDiag.kind + ' #' + lastHitDiag.id + ' z=' + lastHitDiag.itemZ) : 'None',
      goReason: lastGoReason
    });
  }

  function handleResize() {
    if (!renderer || !camera) return;
    const w = window.visualViewport ? window.visualViewport.width : window.innerWidth;
    const h = window.visualViewport ? window.visualViewport.height : window.innerHeight;
    renderer.setSize(Math.max(1, w), Math.max(1, h));
    camera.aspect = Math.max(1, w) / Math.max(1, h);
    camera.updateProjectionMatrix();
    if (gameState === 'play') TR.UI.applyMobileLayout();
  }

  function applyQuality() {
    const s = TR.Storage.get().settings;
    const preset = resolveQualityPreset();
    const resScale = s.renderScale != null ? s.renderScale : 1.0;
    const effectiveRatio = clamp(Math.min(window.devicePixelRatio || 1, preset.pixelRatio) * resScale, 0.5, 2.2);

    if (renderer) {
      renderer.setPixelRatio(effectiveRatio);
      const useShadows = s.graphics === 'auto' ? preset.shadows : (s.shadows != null ? s.shadows : preset.shadows);
      renderer.shadowMap.enabled = !!useShadows;
    }
    if (scene) {
      const useRefl = s.reflections != null ? s.reflections : preset.reflections;
      scene.environment = useRefl ? envTexture : null;
    }

    TR.Tunnel.applyQuality(preset);
    TR.Effects.applyQuality(preset, s);
  }

  function rebuildPlayerAircraft(aircraftId) {
    if (activeCraftMesh) playerGroup.remove(activeCraftMesh);
    activeCraftMesh = TR.Aircraft.buildMesh(aircraftId, TR.Storage.getCustomization(aircraftId));
    activeCraftMesh.scale.setScalar(0.6);
    playerGroup.add(activeCraftMesh);
  }

  function clamp(v, min, max) {
    return Math.max(min, Math.min(max, v));
  }

  function cycleCamera() {
    cameraIndex = (cameraIndex + 1) % TR.CONFIG.CAMERA_MODES.length;
    const store = TR.Storage.get();
    store.settings.cameraIndex = cameraIndex;
    TR.Storage.save();
    TR.UI.showToast('Camera: ' + TR.CONFIG.CAMERA_MODES[cameraIndex].name);
  }

  function startRun() {
    TR.Audio.ensureContext();
    TR.Audio.resume();
    TR.Audio.startEngine();
    TR.Audio.startMusic();

    const store = TR.Storage.get();
    const mode = TR.CONFIG.GAME_MODES[store.selectedMode] || TR.CONFIG.GAME_MODES.endless;
    const diff = TR.CONFIG.DIFFICULTIES[store.selectedDifficulty] || TR.CONFIG.DIFFICULTIES.normal;
    const craft = TR.Aircraft.getSpec(store.selectedAircraft);

    rebuildPlayerAircraft(store.selectedAircraft);
    TR.Obstacles.clearAll();
    TR.PowerUps.reset();
    TR.Events.reset();
    TR.Effects.clearRunEffects();
    TR.Tunnel.reset();

    theta = 0;
    steerSmoothed = 0;
    playerAltOffset = 0;
    playerClearance = 0.88;
    speed = (diff.startSpeed + mode.speedBias) * craft.speedMult;
    speedOffset = 0;
    distance = 0;
    level = 1;
    runCrystals = 0;
    crystalCombo = 0;
    crystalComboTimer = 0;
    runScore = 0;
    scoreFloat = 0;
    runTime = 0;
    timeLeft = mode.timeLimit > 0 ? mode.timeLimit : null;
    dodgedCount = 0;
    maxSpeedHoldTime = 0;
    usedPowerupThisRun = false;
    pureLevelsCompleted = 0;
    twistedClearedThisRun = 0;
    simAccum = 0;
    lastHitDiag = null;
    lastGoReason = 'Alive';

    hp = mode.health;
    maxHp = mode.health;
    invulnTimer = 0;
    spawnCursorZ = -85;
    shake = 0;

    const env0 = TR.Environments.getByIndex(0);
    TR.Tunnel.applyEnvironment(env0, true);
    TR.Tunnel.setShape('circle', true);
    TR.Effects.setDustColor(env0.dust);
    TR.Audio.setMusicScale(env0.musicScale);

    playerGroup.visible = true;
    gameState = 'play';
    lastTime = performance.now();
    TR.UI.showScreen('play');
    TR.UI.showLevelBanner('Level 1 · ' + env0.name, env0.accentHex);
  }

  function pauseRun() {
    if (gameState !== 'play') return;
    gameState = 'paused';
    resetInputHolds();
    TR.Audio.stopEngine();
    TR.UI.showScreen('pause');
  }

  function resumeRun() {
    if (gameState !== 'paused') return;
    lastTime = performance.now();
    simAccum = 0;
    TR.Audio.resume();
    TR.Audio.startEngine();
    gameState = 'play';
    TR.UI.showScreen('play');
  }

  function togglePause() {
    if (gameState === 'play') pauseRun();
    else if (gameState === 'paused') resumeRun();
  }

  function exitToMenu() {
    gameState = 'menu';
    resetInputHolds();
    TR.Audio.stopEngine();
    TR.Audio.stopMusic();
    TR.Obstacles.clearAll();
    TR.PowerUps.reset();
    TR.Events.reset();
    TR.Effects.clearRunEffects();
    TR.Tunnel.reset();
    playerGroup.visible = true;
    TR.UI.showScreen('menu');
  }

  function resetInputHolds() {
    speedHold = 0;
    touchSteer = 0;
    steerPointerId = null;
    joyX = 0;
    joyY = 0;
    joyPointerId = null;
    const knob = el('joystick-knob');
    if (knob) knob.style.transform = 'translate(0px, 0px)';
    const jz = el('joystick-zone');
    if (jz) jz.classList.remove('dragging');
    ['btn-speed-up', 'btn-speed-down', 'btn-mobile-boost', 'btn-mobile-brake'].forEach(id => {
      const b = el(id);
      if (b) b.classList.remove('active');
    });
  }

  function finishRun(victory, timeUp, reasonText) {
    gameState = 'dead';
    lastGoReason = reasonText || (victory ? 'Adventure Sector Cleared' : (timeUp ? 'Timer Expired' : 'Obstacle Collision'));
    resetInputHolds();
    TR.Audio.stopEngine();
    TR.Audio.stopMusic();

    if (!victory && !timeUp) {
      shake = 1.4;
      playerGroup.visible = false;
      TR.Effects.spawnCrashFlash(playerGroup.position);
      TR.Audio.playCrash();
    } else {
      TR.Audio.playLevelUp();
    }

    const store = TR.Storage.get();
    const mode = TR.CONFIG.GAME_MODES[store.selectedMode] || TR.CONFIG.GAME_MODES.endless;
    const d = Math.floor(distance);
    const finalScore = Math.floor(runScore + runCrystals * 25 + (victory ? 500 : 0));

    TR.Storage.addCrystals(runCrystals);
    store.stats.totalRuns += 1;
    store.stats.totalDistance += d;
    store.stats.totalObstaclesDodged += dodgedCount;
    store.stats.totalTimePlayed += runTime;
    store.stats.eventsSurvived += TR.Events.getCompletedCount();
    if (victory && mode.id === 'adventure') {
      store.stats.adventureCompleted += 1;
    }

    const isNewBest = TR.Storage.recordRun({
      score: finalScore,
      distance: d,
      crystals: runCrystals,
      mode: mode.id,
      difficulty: store.selectedDifficulty,
      aircraft: store.selectedAircraft
    });

    const notes = TR.Missions.evaluate({
      runDistance: d,
      runCrystals,
      runTime,
      runDodged: dodgedCount,
      pureLevels: pureLevelsCompleted,
      maxSpeedTime: maxSpeedHoldTime,
      twistedCleared: twistedClearedThisRun
    });
    notes.forEach(n => {
      TR.UI.showToast((n.kind === 'unlock' ? '✈ ' : '★ ') + n.title + (n.reward ? ' (+' + n.reward + ' 💎)' : ''));
    });

    setTimeout(() => {
      if (gameState === 'dead') {
        TR.UI.showGameOver({
          victory,
          timeUp,
          reason: lastGoReason,
          score: finalScore,
          distance: d,
          crystals: runCrystals,
          level,
          isNewBest
        });
      }
    }, victory || timeUp ? 250 : 650);
  }

  function handleDamage(diag) {
    if (!diag) return;
    lastHitDiag = diag;

    if (invulnTimer > 0) return;
    if (TR.PowerUps.consumeShield()) {
      invulnTimer = 1.1;
      shake = 0.7;
      TR.Audio.playShieldBreak();
      TR.Effects.spawnEnergyWave(playerGroup.position, 0x38bdf8);
      TR.Effects.spawnSparks(playerGroup.position, 0x38bdf8, 16);
      TR.UI.showToast('Shield Absorbed Impact!');
      return;
    }

    const mode = TR.CONFIG.GAME_MODES[TR.Storage.get().selectedMode];
    if (mode && mode.id === 'zen') {
      invulnTimer = 1.0;
      shake = 0.35;
      TR.Effects.spawnSparks(playerGroup.position, 0x7ff0d6, 10);
      return;
    }

    hp -= 1;
    if (hp <= 0) {
      const reason = 'Impact with ' + diag.kind + ' (#' + diag.id + ', z=' + diag.itemZ + ', Δθ=' + diag.distA + ')';
      finishRun(false, false, reason);
    } else {
      invulnTimer = 1.4;
      shake = 0.95;
      TR.Audio.playHit();
      TR.Effects.spawnSparks(playerGroup.position, 0xff5d73, 18);
      TR.UI.showToast('Hull Damaged! (' + hp + ' left)');
    }
  }

  function triggerAbility() {
    if (gameState !== 'play') return;
    if (TR.PowerUps.triggerSpecialAbility()) {
      usedPowerupThisRun = true;
      TR.Audio.playPowerup();
      TR.Audio.playHyperspace();
      TR.Effects.spawnEnergyWave(playerGroup.position, 0x38bdf8);
      TR.UI.showToast('⚡ Tactical Pulse Activated!');
    }
  }

  function bindControls() {
    window.addEventListener('keydown', e => {
      const k = e.key.toLowerCase();
      if (['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's', ' '].includes(k)) {
        if (gameState === 'play' || gameState === 'paused') e.preventDefault();
      }
      keys[k] = true;

      if (k === 'escape' || k === 'p') {
        if (gameState === 'play' || gameState === 'paused') togglePause();
      } else if (k === 'c' && gameState === 'play') {
        cycleCamera();
      } else if (k === 'e' && gameState === 'play') {
        triggerAbility();
      } else if (k === 'f3') {
        e.preventDefault();
        const s = TR.Storage.get().settings;
        s.debugMode = !s.debugMode;
        TR.Storage.save();
        TR.UI.showToast('Debug Mode: ' + (s.debugMode ? 'ON' : 'OFF'));
      } else if ((k === ' ' || k === 'enter') && gameState === 'dead') {
        startRun();
      }
    });

    window.addEventListener('keyup', e => {
      keys[e.key.toLowerCase()] = false;
    });

    // Desktop touch-half steering (only when mobile joystick is not active)
    window.addEventListener('pointerdown', e => {
      if (gameState !== 'play') return;
      if (TR.UI.isTouchControlsActive()) return;
      if (e.target.closest('#speed-controls') || e.target.closest('.hud-icon-btn') || e.target.closest('.overlay-screen')) return;
      steerPointerId = e.pointerId;
      touchSteer = e.clientX < window.innerWidth / 2 ? -1 : 1;
    });

    window.addEventListener('pointermove', e => {
      if (gameState !== 'play') return;
      if (e.pointerId === steerPointerId && e.buttons) {
        touchSteer = e.clientX < window.innerWidth / 2 ? -1 : 1;
      }
    });

    const releaseSteer = e => {
      if (e.pointerId === steerPointerId) {
        touchSteer = 0;
        steerPointerId = null;
      }
    };
    window.addEventListener('pointerup', releaseSteer);
    window.addEventListener('pointercancel', releaseSteer);
    window.addEventListener('lostpointercapture', releaseSteer);

    // Virtual Analog Joystick (multi-touch Pointer Events)
    const joyZone = el('joystick-zone');
    const joyKnob = el('joystick-knob');
    if (joyZone && joyKnob) {
      const updateJoyFromEvent = e => {
        const rect = joyZone.getBoundingClientRect();
        const cx = rect.left + rect.width * 0.5;
        const cy = rect.top + rect.height * 0.5;
        const maxR = rect.width * 0.38;
        let dx = e.clientX - cx;
        let dy = e.clientY - cy;
        const dist = Math.hypot(dx, dy);
        if (dist > maxR && dist > 0) {
          dx = (dx / dist) * maxR;
          dy = (dy / dist) * maxR;
        }
        joyKnob.style.transform = 'translate(' + dx.toFixed(1) + 'px, ' + dy.toFixed(1) + 'px)';
        const sens = TR.Storage.get().settings.joystickSensitivity || 1.0;
        joyX = clamp((dx / maxR) * sens, -1, 1);
        joyY = clamp((-dy / maxR) * sens, -1, 1); // Up on stick = +1
      };

      joyZone.addEventListener('pointerdown', e => {
        if (gameState !== 'play') return;
        e.preventDefault();
        e.stopPropagation();
        joyPointerId = e.pointerId;
        joyZone.classList.add('dragging');
        if (joyZone.setPointerCapture) {
          try { joyZone.setPointerCapture(e.pointerId); } catch (err) {}
        }
        updateJoyFromEvent(e);
      });

      joyZone.addEventListener('pointermove', e => {
        if (e.pointerId !== joyPointerId || gameState !== 'play') return;
        e.preventDefault();
        updateJoyFromEvent(e);
      });

      const releaseJoy = e => {
        if (e.pointerId !== joyPointerId) return;
        joyPointerId = null;
        joyX = 0;
        joyY = 0;
        joyZone.classList.remove('dragging');
        joyKnob.style.transform = 'translate(0px, 0px)';
      };
      joyZone.addEventListener('pointerup', releaseJoy);
      joyZone.addEventListener('pointercancel', releaseJoy);
      joyZone.addEventListener('lostpointercapture', releaseJoy);
    }

    // Bind Desktop & Mobile Boost / Brake / Ability buttons
    const bindHoldBtn = (btnId, dir) => {
      const btn = el(btnId);
      if (!btn) return;
      const start = e => {
        e.preventDefault();
        e.stopPropagation();
        if (gameState !== 'play') return;
        speedHold = dir;
        speedOffset = clamp(speedOffset + dir * 2.2, -8, 20);
        btn.classList.add('active');
        TR.Audio.playAccel(dir > 0);
      };
      const stop = e => {
        e.stopPropagation();
        if (speedHold === dir) speedHold = 0;
        btn.classList.remove('active');
      };
      btn.addEventListener('pointerdown', start);
      btn.addEventListener('pointerup', stop);
      btn.addEventListener('pointerleave', stop);
      btn.addEventListener('pointercancel', stop);
      btn.addEventListener('lostpointercapture', stop);
    };

    bindHoldBtn('btn-speed-up', 1);
    bindHoldBtn('btn-speed-down', -1);
    bindHoldBtn('btn-mobile-boost', 1);
    bindHoldBtn('btn-mobile-brake', -1);

    const abilityBtn = el('btn-mobile-ability');
    if (abilityBtn) {
      abilityBtn.addEventListener('pointerdown', e => {
        e.preventDefault();
        e.stopPropagation();
        triggerAbility();
      });
    }

    // Optional device tilt steering
    window.addEventListener('deviceorientation', e => {
      const s = TR.Storage.get().settings;
      if (!s.tiltControls || gameState !== 'play') {
        tiltSteer = 0;
        return;
      }
      const isLandscape = window.innerWidth > window.innerHeight;
      const rawAngle = isLandscape ? (e.beta || 0) : (e.gamma || 0);
      tiltSteer = clamp(rawAngle / 28, -1, 1);
    });
  }

  function stepSimulation(stepDt, store, mode, diff, craft) {
    runTime += stepDt;
    invulnTimer = Math.max(0, invulnTimer - stepDt);
    crystalComboTimer = Math.max(0, crystalComboTimer - stepDt);
    if (crystalComboTimer <= 0) crystalCombo = 0;

    if (timeLeft !== null) {
      timeLeft -= stepDt;
      if (timeLeft <= 0) {
        timeLeft = 0;
        finishRun(false, true, 'Time Limit Reached');
        return;
      }
    }

    const evState = TR.Events.update(stepDt, level, mode.id);
    TR.UI.updateEventBanner(evState.warning, evState.warningLeft || 0, evState.active, evState.activeLeft || 0);
    const eventMods = TR.Events.getModifiers();

    // Combine keyboard, joystick X, touch-half, and optional tilt
    let rawSteer = (keys['arrowright'] || keys['d'] ? 1 : 0) - (keys['arrowleft'] || keys['a'] ? 1 : 0);
    if (!rawSteer && Math.abs(joyX) > 0.04) rawSteer = joyX;
    if (!rawSteer && touchSteer) rawSteer = touchSteer;
    if (!rawSteer && store.settings.tiltControls && Math.abs(tiltSteer) > 0.05) rawSteer = tiltSteer;
    if (store.settings.invertSteer) rawSteer *= -1;
    if (eventMods.invertSteer) rawSteer *= -1;

    const resp = craft.responsiveness * store.settings.steerSensitivity;
    steerSmoothed += (rawSteer - steerSmoothed) * Math.min(stepDt * resp, 1);
    theta = (theta + steerSmoothed * craft.turnRate * store.settings.steerSensitivity * stepDt) % (Math.PI * 2);
    if (theta < 0) theta += Math.PI * 2;

    // Virtual joystick Y controls vertical altitude hover inside tunnel cleanly
    const targetAlt = joyY * 0.42;
    playerAltOffset += (targetAlt - playerAltOffset) * Math.min(stepDt * 10, 1);
    playerClearance = clamp(0.88 + playerAltOffset + (eventMods.zeroGravity ? 0.36 : 0), 0.62, 1.55);

    const keySpd = (keys['arrowup'] || keys['w'] ? 1 : 0) - (keys['arrowdown'] || keys['s'] ? 1 : 0);
    const totalSpdIn = clamp(speedHold + keySpd, -1, 1);
    if (totalSpdIn !== 0) {
      speedOffset = clamp(speedOffset + totalSpdIn * 15 * craft.accelMult * stepDt, -8, 20);
    }

    const stageStep = mode.stageMeters || TR.CONFIG.LEVEL_STEP_METERS;
    const levelBase = (diff.startSpeed + mode.speedBias + (level - 1) * diff.speedGainPer100m) * craft.speedMult;
    const slowMoMult = TR.PowerUps.has('slowmo') ? 0.58 : 1.0;
    const nitroBonus = TR.PowerUps.has('nitro') ? 10 : 0;
    const eventSpeedBonus = eventMods.hyperdrive ? 11 : 0;

    const maxCap = diff.maxSpeed * craft.speedMult + (TR.PowerUps.has('nitro') || eventMods.hyperdrive ? 10 : 0);
    const targetSpeed = clamp((levelBase + speedOffset + nitroBonus + eventSpeedBonus) * slowMoMult, TR.CONFIG.MIN_SPEED, maxCap);
    speed += (targetSpeed - speed) * Math.min(stepDt * 6 * craft.accelMult, 1);
    if (speed > store.stats.maxSpeedReached) store.stats.maxSpeedReached = speed;

    if (speed >= diff.maxSpeed * 0.9) maxSpeedHoldTime += stepDt;

    const dz = speed * stepDt;
    distance += dz * 0.5;

    const mult = diff.scoreMult * mode.scoreMult * TR.PowerUps.getScoreMultiplier() * (eventMods.hyperdrive ? 2 : 1);
    scoreFloat += dz * 0.5 * mult;
    runScore = Math.floor(scoreFloat);

    // Level & Environment & Shape transition
    const newLevel = Math.floor(distance / stageStep) + 1;
    if (newLevel > level) {
      const prevShape = TR.Tunnel.getCurrentShapeId();
      if (prevShape === 'spiral' || prevShape === 'twisted') twistedClearedThisRun++;
      if (!usedPowerupThisRun) pureLevelsCompleted++;

      level = newLevel;
      if (mode.id === 'adventure' && level > mode.totalStages) {
        finishRun(true, false, 'All 7 Adventure Sectors Conquered');
        return;
      }
      const nextEnv = TR.Environments.getByIndex(level - 1);
      const nextShape = nextEnv.id === 'cosmic' ? 'openSpace' : SHAPE_PROGRESSION[(level - 1) % SHAPE_PROGRESSION.length];
      TR.Tunnel.applyEnvironment(nextEnv, false);
      TR.Tunnel.setShape(nextShape, false);
      TR.Tunnel.setModifiers({
        radiusScale: (level % 4 === 0) ? 1.12 : 1.0,
        twist: (nextShape === 'twisted' || nextShape === 'spiral') ? 0.8 : 0
      });
      TR.Effects.setDustColor(nextEnv.dust);
      TR.Effects.spawnEnergyWave(playerGroup.position, nextEnv.glow);
      TR.Audio.setMusicScale(nextEnv.musicScale);
      TR.Audio.playLevelUp();
      TR.UI.showLevelBanner('Level ' + level + ' · ' + nextEnv.name + ' (' + TR.Tunnel.getCurrentShapeName() + ')', nextEnv.accentHex);
    }

    TR.Tunnel.setModifiers({
      collapse: eventMods.collapse,
      blackout: eventMods.blackout,
      quantum: eventMods.quantum
    });

    // Speed-aware continuous look-ahead generation (never runs out of tunnel/obstacles!)
    spawnCursorZ += dz;
    const lookAhead = Math.min(200, Math.max(120, speed * 3.0 + 30));
    const env = TR.Environments.getByIndex(level - 1);
    while (spawnCursorZ > -lookAhead) {
      TR.Obstacles.spawnRow(spawnCursorZ, {
        level,
        diff,
        mode,
        env,
        distance,
        crystalStorm: eventMods.crystalStorm,
        blackout: eventMods.blackout > 0
      });
      if (Math.random() < (mode.id === 'crystalRush' ? 0.35 : 0.22)) {
        TR.PowerUps.trySpawn(spawnCursorZ - 6, mode.health > 1);
      }
      const reactionFactor = Math.max(1.9, (4.3 - Math.min(distance / 1200, 1.8) + speed * 0.025) / (diff.spawnDensity * (eventMods.reactorAlert ? 1.18 : 1)));
      spawnCursorZ -= TR.CONFIG.RING_SPACING * reactionFactor;
    }

    // Physics substeps for high-speed swept collision accuracy
    const substeps = speed > 30 ? Math.min(4, Math.ceil(speed / 26)) : 1;
    lastSubsteps = substeps;
    const subDt = stepDt / substeps;
    const subDz = dz / substeps;

    for (let s = 0; s < substeps; s++) {
      if (gameState !== 'play') break;
      const obsRes = TR.Obstacles.update(subDt, subDz, theta, elapsed, {
        hasMagnet: TR.PowerUps.has('magnet'),
        hasPhase: TR.PowerUps.has('phase'),
        isDead: false,
        playerClearance
      });
      if (obsRes.crystalsCollected > 0) {
        runCrystals += obsRes.crystalsCollected;
        crystalCombo += obsRes.crystalsCollected;
        crystalComboTimer = 2.5;
        shake = Math.max(shake, 0.22);
        TR.PowerUps.addAbilityCharge(obsRes.crystalsCollected * 0.04);
        TR.Audio.playCrystal(crystalCombo);
      }
      if (obsRes.dodgedCount > 0) dodgedCount += obsRes.dodgedCount;
      if (obsRes.hitItem && obsRes.hitDiagnostic) {
        handleDamage(obsRes.hitDiagnostic);
      }

      const puCollected = TR.PowerUps.update(subDt, subDz, theta, false);
      for (let pIdx = 0; pIdx < puCollected.length; pIdx++) {
        const p = puCollected[pIdx];
        usedPowerupThisRun = true;
        store.stats.totalPowerupsUsed += 1;
        TR.Audio.playPowerup();
        TR.Effects.spawnEnergyWave(playerGroup.position, p.type.color);
        if (p.repaired) {
          if (hp < maxHp) {
            hp++;
            TR.UI.showToast('Repair Kit: +1 Hull Integrity!');
          } else {
            runCrystals += 15;
            TR.UI.showToast('Full Hull! +15 Bonus Crystals');
          }
        } else {
          if (p.type.id === 'nitro') TR.Audio.playHyperspace();
          TR.UI.showToast(p.type.icon + ' ' + p.type.name + ' Activated!');
        }
      }
    }

    return { eventMods, mult, dz };
  }

  function updateAdaptiveQuality(dt) {
    fpsFrameCount++;
    fpsTimeAccum += dt;
    if (fpsTimeAccum < 0.5) return;

    currentFps = Math.round(fpsFrameCount / fpsTimeAccum);
    currentFrameMs = (fpsTimeAccum / fpsFrameCount) * 1000;
    fpsFrameCount = 0;
    fpsTimeAccum = 0;

    const s = TR.Storage.get().settings;
    if (s.graphics === 'auto' && gameState === 'play') {
      if (currentFps < 36 && autoTier !== 'low') {
        autoTier = autoTier === 'ultra' ? 'high' : (autoTier === 'high' ? 'medium' : 'low');
        highFpsStreak = 0;
        applyQuality();
      } else if (currentFps >= 56 && autoTier !== 'high') {
        highFpsStreak += 0.5;
        if (highFpsStreak >= 5.0) {
          autoTier = autoTier === 'low' ? 'medium' : 'high';
          highFpsStreak = 0;
          applyQuality();
        }
      } else {
        highFpsStreak = 0;
      }
    }

    const preset = resolveQualityPreset();
    TR.UI.updatePerfMonitor({
      visible: !!s.showPerfMonitor,
      fps: currentFps,
      frameMs: currentFrameMs,
      qualityLabel: s.graphics === 'auto' ? 'Auto (' + preset.label + ')' : preset.label,
      drawCalls: renderer && renderer.info ? renderer.info.render.calls : 0,
      triangles: renderer && renderer.info ? renderer.info.render.triangles : 0,
      activeItems: TR.Obstacles.getActiveCount()
    });
  }

  function updateCamera(dt, speedRatio, baseFov, invertRoll) {
    const camMode = TR.CONFIG.CAMERA_MODES[cameraIndex] || TR.CONFIG.CAMERA_MODES[0];
    const pPos = playerGroup.position;
    let targetX = 0;
    let targetY = pPos.y + 2.45;
    let targetZ = 2.5;
    let lookY = pPos.y + 0.5;
    let lookZ = -18;
    let rollTarget = -steerSmoothed * 0.14 + (invertRoll ? Math.PI : 0);

    if (camMode.id === 'cockpit') {
      targetX = pPos.x;
      targetY = pPos.y + 0.24;
      targetZ = pPos.z - 0.32;
      lookY = pPos.y + 0.12;
      lookZ = pPos.z - 25;
      rollTarget = -steerSmoothed * 0.22 + (invertRoll ? Math.PI : 0);
      if (activeCraftMesh) activeCraftMesh.visible = false;
    } else {
      if (activeCraftMesh) activeCraftMesh.visible = true;
      if (camMode.id === 'chase') {
        targetY = pPos.y + 1.9;
        targetZ = pPos.z + 4.8;
        lookY = pPos.y + 0.2;
        lookZ = pPos.z - 20;
      } else if (camMode.id === 'wide') {
        targetY = pPos.y + 2.6;
        targetZ = 3.2;
      } else if (camMode.id === 'dynamic') {
        targetX = Math.sin(elapsed * 0.9) * 0.85;
        targetY = pPos.y + 2.2 + Math.cos(elapsed * 1.1) * 0.35;
        targetZ = 2.2 + Math.sin(elapsed * 0.7) * 0.6;
      }
    }

    const camLerp = Math.min(dt * 8, 1);
    camera.position.x += (targetX - camera.position.x) * camLerp + (Math.random() - 0.5) * shake * 0.45;
    camera.position.y += (targetY - camera.position.y) * camLerp + (Math.random() - 0.5) * shake * 0.45;
    camera.position.z += (targetZ - camera.position.z) * camLerp;
    camera.lookAt(0, lookY, lookZ);
    camera.rotation.z = rollTarget;

    const desiredFov = clamp(baseFov + camMode.fovOffset + speedRatio * 18, 60, 96);
    camera.fov += (desiredFov - camera.fov) * Math.min(dt * 6, 1);
    camera.updateProjectionMatrix();
  }

  let lastTime = performance.now();

  function loop(now) {
    rafId = requestAnimationFrame(loop);

    // Pause rendering completely when tab is hidden
    if (document.hidden) {
      lastTime = now;
      return;
    }

    const store = TR.Storage.get();
    const fpsLimit = store.settings.fpsLimit || 0;
    if (fpsLimit > 0) {
      const minMs = 1000 / fpsLimit;
      if (now - lastRenderTime < minMs - 1) return;
      lastRenderTime = now;
    }

    const rawDt = Math.max(0, (now - lastTime) / 1000);
    const dt = Math.min(rawDt, 0.05);
    lastTime = now;
    elapsed = (elapsed + dt) % 36000;

    updateAdaptiveQuality(dt);

    if (gameState === 'paused') {
      renderer.render(scene, camera);
      return;
    }

    const mode = TR.CONFIG.GAME_MODES[store.selectedMode] || TR.CONFIG.GAME_MODES.endless;
    const diff = TR.CONFIG.DIFFICULTIES[store.selectedDifficulty] || TR.CONFIG.DIFFICULTIES.normal;
    const craft = TR.Aircraft.getSpec(store.selectedAircraft);
    const craftCustom = TR.Storage.getCustomization(store.selectedAircraft);

    let dz = 6 * dt;
    let speedRatio = 0.2;
    let hyperspace = false;
    let eventMods = { blackout: 0, invertSteer: false, crystalStorm: false, hyperdrive: false, reactorAlert: false, collapse: 0, zeroGravity: false, quantum: 0 };

    if (gameState === 'play') {
      simAccum = Math.min(simAccum + dt, 0.08);
      let lastStepRes = null;
      let totalDz = 0;

      while (simAccum >= FIXED_DT && gameState === 'play') {
        lastStepRes = stepSimulation(FIXED_DT, store, mode, diff, craft);
        totalDz += speed * FIXED_DT;
        simAccum -= FIXED_DT;
      }

      if (lastStepRes) {
        eventMods = lastStepRes.eventMods;
        dz = totalDz || (speed * dt);
      } else {
        dz = speed * dt;
      }

      speedRatio = clamp((speed - TR.CONFIG.MIN_SPEED) / (diff.maxSpeed - TR.CONFIG.MIN_SPEED), 0, 1.3);
      hyperspace = speed >= diff.maxSpeed * 0.85 || TR.PowerUps.has('nitro') || eventMods.hyperdrive;

      TR.Audio.updateEngine(clamp(speedRatio, 0, 1.2), true, TR.PowerUps.has('nitro') ? 1 : 0);
      TR.Audio.setMusicIntensity(clamp(0.2 + (level - 1) * 0.1 + speedRatio * 0.35, 0.15, 1.0));

      const mult = diff.scoreMult * mode.scoreMult * TR.PowerUps.getScoreMultiplier() * (eventMods.hyperdrive ? 2 : 1);
      TR.UI.updateHUD({
        level,
        envName: TR.Environments.getByIndex(level - 1).name,
        shapeName: TR.Tunnel.getCurrentShapeName(),
        distance: Math.floor(distance),
        speed,
        speedPct: clamp((speed - TR.CONFIG.MIN_SPEED) / (diff.maxSpeed - TR.CONFIG.MIN_SPEED) * 100, 5, 100),
        runCrystals,
        multiplier: mult,
        timeLeft,
        hp,
        maxHp,
        hasShield: TR.PowerUps.has('shield'),
        abilityCharge: TR.PowerUps.getAbilityCharge(),
        activePowerups: TR.PowerUps.getActiveList(),
        mission: TR.Missions.getActiveHudMission({
          runDistance: distance,
          runCrystals,
          runTime,
          runDodged: dodgedCount,
          pureLevels: pureLevelsCompleted,
          maxSpeedTime: maxSpeedHoldTime,
          twistedCleared: twistedClearedThisRun
        })
      });
    } else {
      theta = (theta + dt * 0.35) % (Math.PI * 2);
      if (gameState === 'dead') {
        TR.Obstacles.update(dt, dz * 0.5, theta, elapsed, { isDead: true, playerClearance });
      }
    }

    const activeEnv = TR.Environments.getByIndex(level - 1);
    TR.Tunnel.update(dt, dz, theta, elapsed, !!activeEnv.quantumShift);

    const surfR = TR.Tunnel.getSurfaceRadius(theta, TR.CONFIG.PLAYER_Z);
    const targetPlayerY = -(surfR - playerClearance) + Math.sin(elapsed * 7) * 0.04;
    playerGroup.position.y += (targetPlayerY - playerGroup.position.y) * Math.min(dt * 14, 1);

    if (activeCraftMesh) {
      activeCraftMesh.rotation.z += (steerSmoothed * 0.62 - activeCraftMesh.rotation.z) * Math.min(dt * 11, 1);
      activeCraftMesh.rotation.x = Math.sin(elapsed * 5) * 0.03 + joyY * 0.14;
      TR.Aircraft.animateCraft(activeCraftMesh, dt, elapsed, speedRatio, TR.PowerUps.has('phase') || invulnTimer > 0);
    }

    TR.Effects.update(dt, dz, elapsed, {
      playerPos: playerGroup.position,
      speedRatio,
      hasShield: TR.PowerUps.has('shield'),
      craftCustom,
      hyperspace,
      distortion: eventMods.quantum || (activeEnv.quantumShift ? 0.5 : 0),
      isPlaying: gameState === 'play'
    });

    updateDebugVisuals(dt, TR.Obstacles.getActiveItems());

    shake = Math.max(0, shake - dt * 2.4);
    updateCamera(dt, speedRatio, 64, eventMods.invertSteer);

    renderer.render(scene, camera);
  }

  window.addEventListener('DOMContentLoaded', init);

  return {
    startRun,
    pauseRun,
    resumeRun,
    exitToMenu,
    cycleCamera,
    triggerAbility,
    getDebugSnapshot: () => ({
      gameState,
      distance,
      level,
      speed,
      theta,
      hp,
      activeColliders: TR.Obstacles.getActiveCount(),
      lastHitDiag,
      lastGoReason
    })
  };
})();
