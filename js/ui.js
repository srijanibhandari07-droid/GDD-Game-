window.TR = window.TR || {};

TR.UI = (function () {
  const el = id => document.getElementById(id);

  let currentScreen = 'menu';
  let returnToPause = false;
  let hangarPreviewId = 'classic';
  let handlers = {};
  let levelBannerTimer = null;

  // Dirty-check caches to prevent 60 FPS DOM thrashing
  let lastDistText = '';
  let lastSpeedText = '';
  let lastLevelText = '';
  let lastEnvText = '';
  let lastCrystalsText = '';
  let lastMultText = '';
  let lastTimerText = '';
  let lastHpSig = '';
  let lastPuSig = '';
  let lastMissionSig = '';
  let lastAbilitySig = '';

  const SCREEN_IDS = [
    'screen-menu',
    'screen-hangar',
    'screen-modes',
    'screen-missions',
    'screen-achievements',
    'screen-leaderboard',
    'screen-settings',
    'screen-pause',
    'screen-gameover'
  ];

  function showScreen(name) {
    currentScreen = name;
    SCREEN_IDS.forEach(id => {
      const node = el(id);
      if (!node) return;
      const key = id.replace('screen-', '');
      node.classList.toggle('hidden', key !== name);
    });

    const hud = el('hud');
    if (hud) hud.classList.toggle('hidden', name !== 'play');

    if (name === 'play') {
      applyMobileLayout();
    }

    if (name === 'hangar') {
      const store = TR.Storage.get();
      hangarPreviewId = store.selectedAircraft;
      renderHangar();
      TR.Aircraft.HangarPreview.init(el('hangar-preview-box'));
      TR.Aircraft.HangarPreview.start(hangarPreviewId);
    } else {
      TR.Aircraft.HangarPreview.stop();
    }

    if (name === 'menu') renderMenu();
    if (name === 'modes') renderModes();
    if (name === 'missions') renderMissions();
    if (name === 'achievements') renderAchievements();
    if (name === 'leaderboard') renderLeaderboard();
    if (name === 'settings') renderSettings();
  }

  function isTouchControlsActive() {
    const mode = TR.Storage.get().settings.mobileControlsMode || 'auto';
    if (mode === 'on') return true;
    if (mode === 'off') return false;
    return TR.CONFIG.isMobileDevice();
  }

  function applyMobileLayout() {
    const s = TR.Storage.get().settings;
    const useMobile = isTouchControlsActive();
    const mc = el('mobile-controls');
    const dc = el('speed-controls');
    const hint = el('portrait-hint');

    if (mc) mc.classList.toggle('hidden', !useMobile);
    if (dc) dc.classList.toggle('hidden', useMobile);
    if (hint) hint.classList.toggle('show-hint', useMobile);

    if (mc) {
      mc.classList.toggle('left-handed', !!s.leftHanded);
    }
    const scaleMap = { small: '0.84', medium: '1', large: '1.18' };
    document.documentElement.style.setProperty('--btn-scale', scaleMap[s.buttonSize || 'medium'] || '1');
    document.documentElement.style.setProperty('--ctrl-opacity', String(s.controlOpacity != null ? s.controlOpacity : 0.85));
  }

  function toggleFullscreen() {
    const doc = document;
    const docEl = document.documentElement;
    const fsEl = doc.fullscreenElement || doc.webkitFullscreenElement;
    if (fsEl) {
      const exit = doc.exitFullscreen || doc.webkitExitFullscreen;
      if (exit) {
        Promise.resolve(exit.call(doc)).catch(() => {});
      }
      return;
    }
    const req = docEl.requestFullscreen || docEl.webkitRequestFullscreen;
    if (req) {
      Promise.resolve(req.call(docEl)).catch(() => {
        window.scrollTo(0, 1);
        showToast('Fullscreen expanded mode active');
      });
    } else {
      window.scrollTo(0, 1);
      showToast('Fullscreen API unavailable on this browser — viewport maximized');
    }
  }

  function renderMenu() {
    const store = TR.Storage.get();
    const craft = TR.Aircraft.getSpec(store.selectedAircraft);
    const mode = TR.CONFIG.GAME_MODES[store.selectedMode] || TR.CONFIG.GAME_MODES.endless;
    const diff = TR.CONFIG.DIFFICULTIES[store.selectedDifficulty] || TR.CONFIG.DIFFICULTIES.normal;

    el('menu-crystals').textContent = store.crystals;
    el('menu-craft').textContent = craft.name;
    el('menu-mode').textContent = mode.short;
    el('menu-diff').textContent = diff.name;
    el('menu-best').textContent = store.bestScores[mode.id] || 0;
  }

  function renderHangar() {
    const store = TR.Storage.get();
    el('hangar-crystals').textContent = store.crystals;

    const fleetEl = el('hangar-fleet');
    fleetEl.innerHTML = '';
    TR.Aircraft.FLEET.forEach(spec => {
      const unlocked = TR.Storage.isAircraftUnlocked(spec.id);
      const selected = store.selectedAircraft === spec.id;
      const inspecting = hangarPreviewId === spec.id;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'craft-card' + (inspecting ? ' selected' : '') + (unlocked ? '' : ' locked');
      btn.innerHTML =
        '<strong>' + spec.name + (selected ? ' ✓' : '') + '</strong>' +
        '<small>' + (unlocked ? spec.role : '🔒 ' + spec.unlockHint) + '</small>';
      btn.addEventListener('click', () => {
        TR.Audio.playClick();
        hangarPreviewId = spec.id;
        if (TR.Storage.isAircraftUnlocked(spec.id)) {
          store.selectedAircraft = spec.id;
          TR.Storage.save();
          if (handlers.onCraftChanged) handlers.onCraftChanged(spec.id);
        }
        renderHangar();
        TR.Aircraft.HangarPreview.setAircraft(hangarPreviewId);
      });
      fleetEl.appendChild(btn);
    });

    const spec = TR.Aircraft.getSpec(hangarPreviewId);
    const unlocked = TR.Storage.isAircraftUnlocked(spec.id);
    const custom = TR.Storage.getCustomization(spec.id);

    el('hangar-craft-name').textContent = spec.name;
    el('hangar-craft-desc').textContent = spec.desc;

    const statsEl = el('hangar-stats');
    statsEl.innerHTML = '';
    [
      ['Speed', spec.stats.speed],
      ['Acceleration', spec.stats.acceleration],
      ['Handling', spec.stats.handling],
      ['Maneuverability', spec.stats.maneuverability]
    ].forEach(([label, val]) => {
      const row = document.createElement('div');
      row.className = 'stat-row';
      row.innerHTML =
        '<span>' + label + '</span>' +
        '<div class="stat-track"><div class="stat-fill" style="width:' + val + '%"></div></div>' +
        '<span>' + val + '</span>';
      statsEl.appendChild(row);
    });

    const actionEl = el('hangar-unlock-area');
    actionEl.innerHTML = '';
    if (!unlocked) {
      const unlockBtn = document.createElement('button');
      unlockBtn.type = 'button';
      unlockBtn.className = 'btn-primary';
      unlockBtn.style.padding = '10px 20px';
      unlockBtn.style.fontSize = '14px';
      unlockBtn.textContent = 'Unlock for ' + spec.cost + ' 💎';
      unlockBtn.disabled = store.crystals < spec.cost;
      if (store.crystals < spec.cost) unlockBtn.style.opacity = '0.5';
      unlockBtn.addEventListener('click', () => {
        if (TR.Storage.spendCrystals(spec.cost)) {
          TR.Storage.unlockAircraft(spec.id);
          store.selectedAircraft = spec.id;
          TR.Storage.save();
          TR.Audio.playUnlock();
          showToast('Unlocked ' + spec.name + '!');
          TR.Missions.evaluate({ unlockedCount: store.unlockedAircraft.length });
          if (handlers.onCraftChanged) handlers.onCraftChanged(spec.id);
          renderHangar();
          TR.Aircraft.HangarPreview.setAircraft(spec.id);
        }
      });
      actionEl.appendChild(unlockBtn);
    } else if (store.selectedAircraft !== spec.id) {
      const equipBtn = document.createElement('button');
      equipBtn.type = 'button';
      equipBtn.className = 'btn-primary';
      equipBtn.style.padding = '10px 20px';
      equipBtn.style.fontSize = '14px';
      equipBtn.textContent = 'Select Aircraft';
      equipBtn.addEventListener('click', () => {
        TR.Audio.playClick();
        store.selectedAircraft = spec.id;
        TR.Storage.save();
        if (handlers.onCraftChanged) handlers.onCraftChanged(spec.id);
        renderHangar();
      });
      actionEl.appendChild(equipBtn);
    } else {
      const badge = document.createElement('span');
      badge.className = 'crystal-badge';
      badge.style.borderColor = '#7ff0d6';
      badge.style.color = '#7ff0d6';
      badge.textContent = 'Active Aircraft';
      actionEl.appendChild(badge);
    }

    renderSwatches('swatches-body', TR.CONFIG.CUSTOMIZATION.COLOR_SWATCHES, custom.bodyColor, col => { custom.bodyColor = col; saveAndRefreshCraft(); });
    renderSwatches('swatches-secondary', TR.CONFIG.CUSTOMIZATION.COLOR_SWATCHES, custom.secondaryColor, col => { custom.secondaryColor = col; saveAndRefreshCraft(); });
    renderSwatches('swatches-engine', TR.CONFIG.CUSTOMIZATION.GLOW_SWATCHES, custom.engineColor, col => { custom.engineColor = col; saveAndRefreshCraft(); });
    renderSwatches('swatches-neon', TR.CONFIG.CUSTOMIZATION.GLOW_SWATCHES, custom.neonColor, col => { custom.neonColor = col; saveAndRefreshCraft(); });
    renderPills('pills-material', TR.CONFIG.CUSTOMIZATION.MATERIALS, custom.materialType, val => { custom.materialType = val; saveAndRefreshCraft(); });
    renderPills('pills-trail', TR.CONFIG.CUSTOMIZATION.TRAIL_STYLES, custom.trailStyle, val => { custom.trailStyle = val; saveAndRefreshCraft(); });
  }

  function saveAndRefreshCraft() {
    TR.Audio.playClick();
    TR.Storage.save();
    TR.Aircraft.HangarPreview.setAircraft(hangarPreviewId);
    renderHangar();
    if (handlers.onCraftChanged) handlers.onCraftChanged(TR.Storage.get().selectedAircraft);
  }

  function renderSwatches(containerId, list, activeColor, onSelect) {
    const wrap = el(containerId);
    wrap.innerHTML = '';
    list.forEach(c => {
      const sw = document.createElement('button');
      sw.type = 'button';
      sw.className = 'swatch' + (activeColor.toLowerCase() === c.toLowerCase() ? ' active' : '');
      sw.style.background = c;
      sw.title = c;
      sw.addEventListener('click', () => onSelect(c));
      wrap.appendChild(sw);
    });
  }

  function renderPills(containerId, items, activeId, onSelect) {
    const wrap = el(containerId);
    wrap.innerHTML = '';
    items.forEach(item => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'pill-opt' + (activeId === item.id ? ' active' : '');
      btn.textContent = item.name;
      btn.addEventListener('click', () => onSelect(item.id));
      wrap.appendChild(btn);
    });
  }

  function renderModes() {
    const store = TR.Storage.get();
    const modesEl = el('modes-grid');
    modesEl.innerHTML = '';
    Object.values(TR.CONFIG.GAME_MODES).forEach(m => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'select-card' + (store.selectedMode === m.id ? ' active' : '');
      card.innerHTML =
        '<strong>' + m.name + '</strong>' +
        '<p>' + m.desc + '</p>' +
        '<p style="margin-top:6px;color:#ffd166">Best: ' + (store.bestScores[m.id] || 0) + ' · ' + m.scoreMult + 'x pts</p>';
      card.addEventListener('click', () => {
        TR.Audio.playClick();
        store.selectedMode = m.id;
        TR.Storage.save();
        renderModes();
      });
      modesEl.appendChild(card);
    });

    const diffEl = el('diff-grid');
    diffEl.innerHTML = '';
    Object.values(TR.CONFIG.DIFFICULTIES).forEach(d => {
      const card = document.createElement('button');
      card.type = 'button';
      card.className = 'select-card' + (store.selectedDifficulty === d.id ? ' active' : '');
      card.innerHTML =
        '<strong style="color:' + d.color + '">' + d.name + '</strong>' +
        '<p>' + d.desc + '</p>' +
        '<p style="margin-top:6px;color:#9aa4e0">Max ' + (d.maxSpeed * 10) + ' km/h · ' + d.scoreMult + 'x pts</p>';
      card.addEventListener('click', () => {
        TR.Audio.playClick();
        store.selectedDifficulty = d.id;
        TR.Storage.save();
        renderModes();
      });
      diffEl.appendChild(card);
    });
  }

  function renderMissions() {
    const list = TR.Missions.getMissionsWithMeta();
    const wrap = el('missions-list');
    wrap.innerHTML = '';
    list.forEach(m => {
      const div = document.createElement('div');
      div.className = 'list-item' + (m.completed ? ' done' : '');
      div.innerHTML =
        '<div><h4>' + m.title + '</h4><p>' + m.desc + '</p></div>' +
        '<div style="text-align:right"><strong>' + Math.floor(m.progress) + ' / ' + m.target + '</strong>' +
        '<p style="color:#ffd166">' + (m.completed ? 'Completed ✓' : '+' + m.reward + ' 💎') + '</p></div>';
      wrap.appendChild(div);
    });
  }

  function renderAchievements() {
    const list = TR.Missions.getAchievementsWithMeta();
    const wrap = el('achievements-list');
    wrap.innerHTML = '';
    list.forEach(a => {
      const div = document.createElement('div');
      div.className = 'list-item' + (a.unlocked ? ' done' : '');
      div.innerHTML =
        '<div><h4>' + a.title + '</h4><p>' + a.desc + '</p></div>' +
        '<div style="text-align:right"><strong>' + Math.floor(a.progress) + ' / ' + a.target + '</strong>' +
        '<p style="color:#ffd166">' + (a.unlocked ? 'Unlocked ✓' : '+' + a.reward + ' 💎') + '</p></div>';
      wrap.appendChild(div);
    });
  }

  function renderLeaderboard() {
    const store = TR.Storage.get();
    const stats = store.stats;
    el('lb-stats').innerHTML =
      '<div class="summary-pill">Flights <strong>' + stats.totalRuns + '</strong></div>' +
      '<div class="summary-pill">Total Dist <strong>' + Math.floor(stats.totalDistance) + ' m</strong></div>' +
      '<div class="summary-pill">Best Dist <strong>' + Math.floor(stats.bestDistance) + ' m</strong></div>' +
      '<div class="summary-pill">Top Speed <strong>' + Math.round(stats.maxSpeedReached * 10) + ' km/h</strong></div>' +
      '<div class="summary-pill">Dodged <strong>' + stats.totalObstaclesDodged + '</strong></div>';

    const wrap = el('lb-list');
    wrap.innerHTML = '';
    if (!store.leaderboard.length) {
      wrap.innerHTML = '<div class="list-item"><p>No flights recorded yet. Launch into the tunnel to set your first record!</p></div>';
      return;
    }
    store.leaderboard.slice(0, 10).forEach((row, idx) => {
      const mode = TR.CONFIG.GAME_MODES[row.mode] || { short: row.mode };
      const craft = TR.Aircraft.getSpec(row.aircraft);
      const div = document.createElement('div');
      div.className = 'list-item';
      div.innerHTML =
        '<div><h4>#' + (idx + 1) + ' · ' + row.score + ' pts</h4>' +
        '<p>' + mode.short + ' (' + row.difficulty + ') · ' + craft.name + ' · ' + row.date + '</p></div>' +
        '<div style="text-align:right"><strong>' + row.distance + ' m</strong><p style="color:#ffd166">' + row.crystals + ' 💎</p></div>';
      wrap.appendChild(div);
    });
  }

  function renderSettings() {
    const s = TR.Storage.get().settings;

    renderPills('pills-graphics', Object.values(TR.CONFIG.GRAPHICS_PRESETS).map(g => ({ id: g.id, name: g.label })), s.graphics, val => {
      s.graphics = val;
      const p = TR.CONFIG.GRAPHICS_PRESETS[val];
      if (p && val !== 'auto') {
        s.shadows = p.shadows;
        s.motionBlur = p.motionBlur;
        s.reflections = p.reflections;
        s.bloomIntensity = p.bloomIntensity;
      }
      TR.Storage.save();
      if (handlers.onQualityChanged) handlers.onQualityChanged(val);
      renderSettings();
    });

    el('set-res-scale').value = Math.round((s.renderScale || 1) * 100);
    el('val-res-scale').textContent = Math.round((s.renderScale || 1) * 100) + '%';
    el('set-particles').value = Math.round((s.particleDensity != null ? s.particleDensity : 1) * 100);
    el('val-particles').textContent = Math.round((s.particleDensity != null ? s.particleDensity : 1) * 100) + '%';
    el('set-bloom').value = Math.round((s.bloomIntensity != null ? s.bloomIntensity : 1) * 100);
    el('val-bloom').textContent = Math.round((s.bloomIntensity != null ? s.bloomIntensity : 1) * 100) + '%';
    el('set-shadows').textContent = s.shadows ? 'On' : 'Off';
    el('set-motionblur').textContent = s.motionBlur ? 'On' : 'Off';
    el('set-reflections').textContent = s.reflections !== false ? 'On' : 'Off';
    el('set-perf-mon').textContent = s.showPerfMonitor ? 'On' : 'Off';
    el('set-debug-mode').textContent = s.debugMode ? 'On' : 'Off';

    renderPills('pills-fps', [
      { id: '0', name: 'Uncapped' },
      { id: '60', name: '60 FPS' },
      { id: '30', name: '30 FPS' }
    ], String(s.fpsLimit || 0), val => {
      s.fpsLimit = Number(val);
      TR.Storage.save();
      renderSettings();
    });

    renderPills('pills-mobile-mode', [
      { id: 'auto', name: 'Auto' },
      { id: 'on', name: 'Always On' },
      { id: 'off', name: 'Off' }
    ], s.mobileControlsMode || 'auto', val => {
      s.mobileControlsMode = val;
      TR.Storage.save();
      applyMobileLayout();
      renderSettings();
    });

    el('set-joy-sens').value = Math.round((s.joystickSensitivity || 1) * 100);
    el('val-joy-sens').textContent = Math.round((s.joystickSensitivity || 1) * 100) + '%';
    renderPills('pills-btn-size', [
      { id: 'small', name: 'Small' },
      { id: 'medium', name: 'Medium' },
      { id: 'large', name: 'Large' }
    ], s.buttonSize || 'medium', val => {
      s.buttonSize = val;
      TR.Storage.save();
      applyMobileLayout();
      renderSettings();
    });
    el('set-ctrl-opacity').value = Math.round((s.controlOpacity != null ? s.controlOpacity : 0.85) * 100);
    el('val-ctrl-opacity').textContent = Math.round((s.controlOpacity != null ? s.controlOpacity : 0.85) * 100) + '%';
    el('set-lefthanded').textContent = s.leftHanded ? 'On' : 'Off';
    el('set-tilt').textContent = s.tiltControls ? 'On' : 'Off';

    el('set-music-vol').value = Math.round(s.musicVolume * 100);
    el('set-sfx-vol').value = Math.round(s.sfxVolume * 100);
    el('set-music-mute').textContent = s.musicMuted ? 'Unmute' : 'Mute';
    el('set-sfx-mute').textContent = s.sfxMuted ? 'Unmute' : 'Mute';
    el('set-invert').textContent = s.invertSteer ? 'On' : 'Off';
    el('set-autopause').textContent = s.autoPause ? 'On' : 'Off';
    el('set-sens').value = Math.round(s.steerSensitivity * 100);

    renderPills('pills-camera', TR.CONFIG.CAMERA_MODES.map((c, idx) => ({ id: String(idx), name: c.name })), String(s.cameraIndex), val => {
      s.cameraIndex = Number(val);
      TR.Storage.save();
      if (handlers.onCameraChanged) handlers.onCameraChanged(s.cameraIndex);
      renderSettings();
    });
  }

  function updateHUD(data) {
    const lvlStr = String(data.level);
    if (lvlStr !== lastLevelText) {
      lastLevelText = lvlStr;
      el('hud-level').textContent = lvlStr;
    }

    const envStr = data.envName + ' · ' + data.shapeName;
    if (envStr !== lastEnvText) {
      lastEnvText = envStr;
      el('hud-env').textContent = envStr;
    }

    const distStr = String(data.distance);
    if (distStr !== lastDistText) {
      lastDistText = distStr;
      el('hud-dist').textContent = distStr;
    }

    const spdStr = String(Math.round(data.speed * 10));
    if (spdStr !== lastSpeedText) {
      lastSpeedText = spdStr;
      el('hud-speed').textContent = spdStr;
    }
    el('hud-speed-bar').style.width = data.speedPct.toFixed(1) + '%';

    const cryStr = String(data.runCrystals);
    if (cryStr !== lastCrystalsText) {
      lastCrystalsText = cryStr;
      el('hud-crystals').textContent = cryStr;
    }

    const multStr = data.multiplier.toFixed(1) + 'x';
    if (multStr !== lastMultText) {
      lastMultText = multStr;
      el('hud-mult').textContent = multStr;
    }

    const timerWrap = el('hud-timer-wrap');
    if (data.timeLeft != null) {
      timerWrap.classList.remove('hidden');
      const tStr = Math.ceil(data.timeLeft) + 's';
      if (tStr !== lastTimerText) {
        lastTimerText = tStr;
        el('hud-timer').textContent = tStr;
      }
    } else if (lastTimerText !== '') {
      lastTimerText = '';
      timerWrap.classList.add('hidden');
    }

    const hpSig = data.hp + '|' + data.maxHp + '|' + (data.hasShield ? 1 : 0);
    if (hpSig !== lastHpSig) {
      lastHpSig = hpSig;
      const hpWrap = el('hud-hp');
      hpWrap.innerHTML = '';
      const maxPips = Math.min(data.maxHp, 5);
      for (let i = 0; i < maxPips; i++) {
        const pip = document.createElement('span');
        pip.className = 'hp-pip' + (i < data.hp ? ' full' : '');
        hpWrap.appendChild(pip);
      }
      if (data.hasShield) {
        const sPip = document.createElement('span');
        sPip.className = 'hp-pip shielded';
        hpWrap.appendChild(sPip);
      }
    }

    const puSig = data.activePowerups.map(p => p.id + ':' + p.remaining.toFixed(1)).join('|');
    if (puSig !== lastPuSig) {
      lastPuSig = puSig;
      const puWrap = el('hud-powerups');
      puWrap.innerHTML = '';
      data.activePowerups.forEach(p => {
        const chip = document.createElement('div');
        chip.className = 'pu-chip';
        chip.style.borderColor = p.type.hex;
        chip.innerHTML = '<span>' + p.type.icon + ' ' + p.type.name + '</span><span class="pu-time">' + p.remaining.toFixed(1) + 's</span>';
        puWrap.appendChild(chip);
      });
    }

    if (data.mission) {
      const mSig = data.mission.title + ':' + data.mission.current + '/' + data.mission.target + ':' + data.mission.completed;
      if (mSig !== lastMissionSig) {
        lastMissionSig = mSig;
        el('hud-mission-pill').innerHTML =
          '<strong>Mission: ' + data.mission.title + '</strong>' +
          data.mission.current + ' / ' + data.mission.target + (data.mission.completed ? ' ✓' : '');
      }
    }

    // Mobile Special Ability charge indicator
    const chargePct = Math.round((data.abilityCharge != null ? data.abilityCharge : 1) * 100);
    const abSig = String(chargePct);
    if (abSig !== lastAbilitySig) {
      lastAbilitySig = abSig;
      const btnAb = el('btn-mobile-ability');
      const fill = el('ability-fill');
      const lbl = el('ability-label');
      if (fill) fill.style.width = chargePct + '%';
      if (btnAb) btnAb.classList.toggle('ready', chargePct >= 100);
      if (lbl) lbl.textContent = chargePct >= 100 ? '⚡ Pulse Ready' : '⚡ Charging ' + chargePct + '%';
    }
  }

  function updatePerfMonitor(stats) {
    const node = el('perf-monitor');
    if (!node) return;
    if (!stats.visible) {
      node.classList.add('hidden');
      return;
    }
    node.classList.remove('hidden');
    node.innerHTML =
      'FPS: ' + stats.fps + ' (' + stats.frameMs.toFixed(1) + ' ms)<br>' +
      'Quality: ' + stats.qualityLabel + '<br>' +
      'Draw Calls: ' + stats.drawCalls + ' | Tris: ' + stats.triangles + '<br>' +
      'Active Obstacles: ' + stats.activeItems;
  }

  function updateDebugPanel(info) {
    const node = el('debug-panel');
    if (!node) return;
    if (!info.visible) {
      node.classList.add('hidden');
      return;
    }
    node.classList.remove('hidden');
    node.innerHTML =
      '<strong>DEBUG COLLISION &amp; PHYSICS</strong><br>' +
      'Pos: (' + info.px + ', ' + info.py + ', ' + info.pz + ')<br>' +
      'Theta: ' + info.theta + ' rad | Clear: ' + info.clearance + '<br>' +
      'Speed: ' + info.speed + ' | dt: ' + info.dt + 's (' + info.substeps + ' sub)<br>' +
      'Colliders: ' + info.colliders + ' | TunnelR: ' + info.tunnelR + '<br>' +
      'Last Hit: ' + (info.lastHit || 'None') + '<br>' +
      'GO Reason: ' + (info.goReason || 'Alive');
  }

  function showLevelBanner(text, colorHex) {
    const b = el('hud-level-banner');
    b.textContent = text;
    if (colorHex) {
      b.style.color = colorHex;
      b.style.borderColor = colorHex;
    }
    b.classList.add('show');
    clearTimeout(levelBannerTimer);
    levelBannerTimer = setTimeout(() => b.classList.remove('show'), 2300);
  }

  function updateEventBanner(warning, warningLeft, active, activeLeft) {
    const b = el('hud-event-banner');
    if (warning) {
      b.className = 'hud-banner warn show';
      b.textContent = '⚠ WARNING: ' + warning.name + ' in ' + warningLeft.toFixed(1) + 's — ' + warning.desc;
    } else if (active) {
      b.className = 'hud-banner show';
      b.style.color = active.color;
      b.style.borderColor = active.color;
      b.textContent = active.name + ' · ' + activeLeft.toFixed(1) + 's';
    } else {
      b.className = 'hud-banner';
    }
  }

  function showToast(message) {
    const stack = el('toast-stack');
    const t = document.createElement('div');
    t.className = 'toast';
    t.textContent = message;
    stack.appendChild(t);
    setTimeout(() => {
      t.style.opacity = '0';
      setTimeout(() => t.remove(), 250);
    }, 2800);
  }

  function showGameOver(summary) {
    el('go-title').textContent = summary.victory ? 'Sector Conquered!' : (summary.timeUp ? 'Time Complete!' : 'Aircraft Destroyed');
    el('go-reason').textContent = summary.reason || '';
    el('go-score').textContent = summary.score;
    el('go-dist').textContent = summary.distance + ' m';
    el('go-crystals').textContent = '+' + summary.crystals + ' 💎';
    el('go-level').textContent = 'Lvl ' + summary.level;
    el('go-best-badge').classList.toggle('hidden', !summary.isNewBest);
    showScreen('gameover');
  }

  function bindHandlers(h) {
    handlers = h || {};

    el('btn-play-main').addEventListener('click', () => { TR.Audio.playClick(); handlers.onStartRun && handlers.onStartRun(); });
    el('btn-open-hangar').addEventListener('click', () => { TR.Audio.playClick(); showScreen('hangar'); });
    el('btn-open-modes').addEventListener('click', () => { TR.Audio.playClick(); showScreen('modes'); });
    el('btn-open-missions').addEventListener('click', () => { TR.Audio.playClick(); showScreen('missions'); });
    el('btn-open-achievements').addEventListener('click', () => { TR.Audio.playClick(); showScreen('achievements'); });
    el('btn-open-leaderboard').addEventListener('click', () => { TR.Audio.playClick(); showScreen('leaderboard'); });
    el('btn-open-settings').addEventListener('click', () => { TR.Audio.playClick(); returnToPause = false; showScreen('settings'); });

    document.querySelectorAll('[data-back-menu]').forEach(btn => {
      btn.addEventListener('click', () => {
        TR.Audio.playClick();
        if (returnToPause) {
          returnToPause = false;
          showScreen('pause');
        } else {
          showScreen('menu');
        }
      });
    });

    el('btn-hangar-fly').addEventListener('click', () => { TR.Audio.playClick(); handlers.onStartRun && handlers.onStartRun(); });
    el('btn-modes-fly').addEventListener('click', () => { TR.Audio.playClick(); handlers.onStartRun && handlers.onStartRun(); });

    el('btn-hud-pause').addEventListener('click', () => { TR.Audio.playClick(); handlers.onPauseToggle && handlers.onPauseToggle(); });
    el('btn-hud-cam').addEventListener('click', () => { TR.Audio.playClick(); handlers.onCycleCamera && handlers.onCycleCamera(); });
    el('btn-hud-fs').addEventListener('click', () => { TR.Audio.playClick(); toggleFullscreen(); });
    el('btn-menu-fs').addEventListener('click', () => { TR.Audio.playClick(); toggleFullscreen(); });

    el('btn-resume').addEventListener('click', () => { TR.Audio.playClick(); handlers.onPauseToggle && handlers.onPauseToggle(); });
    el('btn-pause-restart').addEventListener('click', () => { TR.Audio.playClick(); handlers.onStartRun && handlers.onStartRun(); });
    el('btn-pause-settings').addEventListener('click', () => { TR.Audio.playClick(); returnToPause = true; showScreen('settings'); });
    el('btn-pause-menu').addEventListener('click', () => { TR.Audio.playClick(); handlers.onExitToMenu && handlers.onExitToMenu(); });

    el('btn-go-retry').addEventListener('click', () => { TR.Audio.playClick(); handlers.onStartRun && handlers.onStartRun(); });
    el('btn-go-hangar').addEventListener('click', () => { TR.Audio.playClick(); showScreen('hangar'); });
    el('btn-go-menu').addEventListener('click', () => { TR.Audio.playClick(); handlers.onExitToMenu && handlers.onExitToMenu(); });

    // Settings listeners
    el('set-res-scale').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.renderScale = Number(e.target.value) / 100;
      el('val-res-scale').textContent = e.target.value + '%';
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
    });
    el('set-particles').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.particleDensity = Number(e.target.value) / 100;
      el('val-particles').textContent = e.target.value + '%';
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
    });
    el('set-bloom').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.bloomIntensity = Number(e.target.value) / 100;
      el('val-bloom').textContent = e.target.value + '%';
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
    });
    el('set-shadows').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.shadows = !s.shadows;
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
      renderSettings();
    });
    el('set-motionblur').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.motionBlur = !s.motionBlur;
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
      renderSettings();
    });
    el('set-reflections').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.reflections = !(s.reflections !== false);
      TR.Storage.save();
      handlers.onQualityChanged && handlers.onQualityChanged(s.graphics);
      renderSettings();
    });
    el('set-perf-mon').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.showPerfMonitor = !s.showPerfMonitor;
      TR.Storage.save();
      renderSettings();
    });
    el('set-debug-mode').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.debugMode = !s.debugMode;
      TR.Storage.save();
      handlers.onDebugToggled && handlers.onDebugToggled(s.debugMode);
      renderSettings();
    });

    // Mobile control settings
    el('set-joy-sens').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.joystickSensitivity = Number(e.target.value) / 100;
      el('val-joy-sens').textContent = e.target.value + '%';
      TR.Storage.save();
    });
    el('set-ctrl-opacity').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.controlOpacity = Number(e.target.value) / 100;
      el('val-ctrl-opacity').textContent = e.target.value + '%';
      TR.Storage.save();
      applyMobileLayout();
    });
    el('set-lefthanded').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.leftHanded = !s.leftHanded;
      TR.Storage.save();
      applyMobileLayout();
      renderSettings();
    });
    el('set-tilt').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      if (!s.tiltControls && typeof DeviceOrientationEvent !== 'undefined' && typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission().then(res => {
          if (res === 'granted') {
            s.tiltControls = true;
            TR.Storage.save();
            renderSettings();
          } else {
            showToast('Tilt permission denied');
          }
        }).catch(() => showToast('Tilt sensor unavailable'));
      } else {
        s.tiltControls = !s.tiltControls;
        TR.Storage.save();
        renderSettings();
      }
    });

    // Audio & Gameplay settings
    el('set-music-vol').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.musicVolume = Number(e.target.value) / 100;
      TR.Storage.save();
      TR.Audio.applySettings();
    });
    el('set-sfx-vol').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.sfxVolume = Number(e.target.value) / 100;
      TR.Storage.save();
      TR.Audio.applySettings();
    });
    el('set-music-mute').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.musicMuted = !s.musicMuted;
      TR.Storage.save();
      TR.Audio.applySettings();
      renderSettings();
    });
    el('set-sfx-mute').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.sfxMuted = !s.sfxMuted;
      TR.Storage.save();
      TR.Audio.applySettings();
      renderSettings();
    });
    el('set-invert').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.invertSteer = !s.invertSteer;
      TR.Storage.save();
      renderSettings();
    });
    el('set-autopause').addEventListener('click', () => {
      const s = TR.Storage.get().settings;
      s.autoPause = !s.autoPause;
      TR.Storage.save();
      renderSettings();
    });
    el('set-sens').addEventListener('input', e => {
      const s = TR.Storage.get().settings;
      s.steerSensitivity = Number(e.target.value) / 100;
      TR.Storage.save();
    });
    el('btn-reset-save').addEventListener('click', () => {
      if (confirm('Reset all crystals, unlocks, scores, missions and settings?')) {
        TR.Storage.resetAll();
        TR.Missions.ensureDailyMissions();
        TR.Audio.applySettings();
        if (handlers.onCraftChanged) handlers.onCraftChanged('classic');
        showToast('Save data reset');
        renderSettings();
      }
    });
  }

  return {
    showScreen,
    getCurrentScreen: () => currentScreen,
    applyMobileLayout,
    isTouchControlsActive,
    toggleFullscreen,
    updateHUD,
    updatePerfMonitor,
    updateDebugPanel,
    showLevelBanner,
    updateEventBanner,
    showToast,
    showGameOver,
    bindHandlers
  };
})();
