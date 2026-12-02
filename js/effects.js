window.TR = window.TR || {};

TR.Effects = (function () {
  let sceneRef = null;
  let dustPoints = null;
  let dustMat = null;
  let dustCount = 180;
  const MAX_DUST = 320;

  // Pre-allocated exhaust particle buffer (zero GC allocations)
  const MAX_EXHAUST = 64;
  let exhaustPoints = null;
  let exhaustMat = null;
  const exhaustPos = new Float32Array(MAX_EXHAUST * 3);
  const exhaustAge = new Float32Array(MAX_EXHAUST);
  const exhaustMaxAge = new Float32Array(MAX_EXHAUST);
  let exhaustCursor = 0;

  // Pre-allocated spark particle buffer (zero GC allocations)
  const MAX_SPARKS = 48;
  let sparkPoints = null;
  let sparkMat = null;
  const sparkPos = new Float32Array(MAX_SPARKS * 3);
  const sparkVel = new Float32Array(MAX_SPARKS * 3);
  const sparkAge = new Float32Array(MAX_SPARKS);

  // Pre-allocated energy wave pool
  const WAVE_POOL_SIZE = 4;
  let wavePool = [];

  let shieldSphere = null;
  let crashFlash = null;
  let crashTimer = 0;

  let fxCanvas = null;
  let fxCtx = null;
  let speedLines = [];
  let quality = {
    id: 'high',
    dustCount: 190,
    trailSegments: 22,
    bloomGlow: true,
    bloomIntensity: 1.0,
    speedLines: true,
    motionBlur: true,
    distortion: true
  };
  let particleDensity = 1.0;
  let bloomIntensity = 1.0;
  let motionBlurEnabled = true;
  let hyperspaceActive = false;
  let distortionAmount = 0;

  const tgtDustColor = new THREE.Color(0xaac8ff);
  const tmpColor = new THREE.Color();

  function init(scene, overlayCanvas, preset) {
    sceneRef = scene;
    fxCanvas = overlayCanvas;
    fxCtx = fxCanvas ? fxCanvas.getContext('2d') : null;
    const glowTex = TR.Textures.getGlowSpriteTexture();

    // 1. Dust particle pool
    const dp = new Float32Array(MAX_DUST * 3);
    for (let i = 0; i < MAX_DUST; i++) {
      placeDust(dp, i, -Math.random() * 140);
    }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.BufferAttribute(dp, 3));
    dustMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.24,
      color: 0xaac8ff,
      transparent: true,
      opacity: 0.72,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    dustPoints = new THREE.Points(dg, dustMat);
    scene.add(dustPoints);

    // 2. Exhaust particle ring buffer
    for (let i = 0; i < MAX_EXHAUST; i++) {
      exhaustPos[i * 3 + 2] = 999;
      exhaustAge[i] = 0;
    }
    const eg = new THREE.BufferGeometry();
    eg.setAttribute('position', new THREE.BufferAttribute(exhaustPos, 3));
    exhaustMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.45,
      color: 0xff8a3d,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    exhaustPoints = new THREE.Points(eg, exhaustMat);
    scene.add(exhaustPoints);

    // 3. Spark particle ring buffer
    for (let i = 0; i < MAX_SPARKS; i++) {
      sparkPos[i * 3 + 2] = 999;
      sparkAge[i] = 0;
    }
    const sg = new THREE.BufferGeometry();
    sg.setAttribute('position', new THREE.BufferAttribute(sparkPos, 3));
    sparkMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.42,
      color: 0xff9f43,
      transparent: true,
      opacity: 0.9,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    sparkPoints = new THREE.Points(sg, sparkMat);
    scene.add(sparkPoints);

    // 4. Energy wave pool (4 reusable torus meshes)
    const waveGeo = new THREE.TorusGeometry(0.9, 0.06, 8, 28);
    wavePool = [];
    for (let i = 0; i < WAVE_POOL_SIZE; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x7ff0d6,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false
      });
      const mesh = new THREE.Mesh(waveGeo, mat);
      mesh.visible = false;
      scene.add(mesh);
      wavePool.push({ mesh, mat, active: false, age: 0, maxAge: 0.65 });
    }

    // 5. Shield sphere
    shieldSphere = new THREE.Mesh(
      new THREE.SphereGeometry(1.35, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.22, wireframe: true })
    );
    shieldSphere.visible = false;
    scene.add(shieldSphere);

    // 6. Reusable crash flash sprite
    crashFlash = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa040,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0
      })
    );
    crashFlash.visible = false;
    scene.add(crashFlash);

    speedLines = [];
    for (let i = 0; i < 42; i++) {
      speedLines.push({
        angle: Math.random() * Math.PI * 2,
        dist: 0.2 + Math.random() * 0.75,
        len: 0.08 + Math.random() * 0.16,
        speed: 0.8 + Math.random() * 1.4
      });
    }

    applyQuality(preset);
    resizeOverlay();
    window.addEventListener('resize', resizeOverlay);
  }

  function resizeOverlay() {
    if (!fxCanvas) return;
    fxCanvas.width = window.innerWidth;
    fxCanvas.height = window.innerHeight;
  }

  function placeDust(arr, idx, z) {
    const a = Math.random() * Math.PI * 2;
    const r = Math.sqrt(Math.random()) * (TR.CONFIG.TUNNEL_RADIUS - 0.65);
    arr[idx * 3] = Math.cos(a) * r;
    arr[idx * 3 + 1] = Math.sin(a) * r;
    arr[idx * 3 + 2] = z;
  }

  function applyQuality(preset, overrides) {
    if (preset) quality = preset;
    const s = overrides || TR.Storage.get().settings;
    particleDensity = s.particleDensity != null ? s.particleDensity : 1.0;
    bloomIntensity = (s.bloomIntensity != null ? s.bloomIntensity : 1.0) * (quality.bloomIntensity != null ? quality.bloomIntensity : 1.0);
    motionBlurEnabled = s.motionBlur != null ? s.motionBlur : !!quality.motionBlur;

    dustCount = Math.max(20, Math.min(MAX_DUST, Math.round((quality.dustCount || 160) * particleDensity)));
    if (dustPoints) {
      dustPoints.geometry.setDrawRange(0, dustCount);
    }
  }

  function setDustColor(hex) {
    tgtDustColor.setHex(hex);
  }

  function spawnSparks(pos, colorHex, count) {
    if (sparkMat && colorHex != null) {
      sparkMat.color.setHex(colorHex);
    }
    const n = Math.min(MAX_SPARKS, Math.round((count || 16) * particleDensity));
    for (let i = 0; i < n; i++) {
      const idx = i % MAX_SPARKS;
      sparkPos[idx * 3] = pos.x;
      sparkPos[idx * 3 + 1] = pos.y;
      sparkPos[idx * 3 + 2] = pos.z;
      sparkVel[idx * 3] = (Math.random() - 0.5) * 10;
      sparkVel[idx * 3 + 1] = (Math.random() - 0.3) * 10;
      sparkVel[idx * 3 + 2] = (Math.random() - 0.5) * 10;
      sparkAge[idx] = 0.55 + Math.random() * 0.25;
    }
    if (sparkPoints) sparkPoints.geometry.attributes.position.needsUpdate = true;
  }

  function spawnEnergyWave(pos, colorHex) {
    const slot = wavePool.find(w => !w.active) || wavePool[0];
    if (!slot) return;
    slot.active = true;
    slot.age = 0;
    slot.mesh.visible = true;
    slot.mesh.position.copy(pos);
    slot.mesh.scale.setScalar(1);
    slot.mat.color.setHex(colorHex || 0x7ff0d6);
    slot.mat.opacity = 0.9;
  }

  function spawnCrashFlash(pos) {
    if (crashFlash) {
      crashFlash.visible = true;
      crashFlash.position.copy(pos);
      crashFlash.scale.setScalar(2);
      crashFlash.material.opacity = 1;
      crashTimer = 0;
    }
    spawnSparks(pos, 0xff7b00, 28);
  }

  function emitExhaust(playerPos, craftCustom, speedRatio) {
    if (quality.id === 'low' || particleDensity <= 0.1) return;
    if (Math.random() > (0.55 + speedRatio * 0.45) * particleDensity) return;

    const style = (craftCustom && craftCustom.trailStyle) || 'plasma';
    const spread = style === 'starfire' ? 0.35 : 0.16;
    if (exhaustMat && craftCustom && craftCustom.engineColor) {
      tmpColor.set(craftCustom.engineColor);
      exhaustMat.color.lerp(tmpColor, 0.25);
    }

    const idx = exhaustCursor;
    exhaustCursor = (exhaustCursor + 1) % MAX_EXHAUST;
    exhaustPos[idx * 3] = playerPos.x + (Math.random() - 0.5) * spread;
    exhaustPos[idx * 3 + 1] = playerPos.y + (Math.random() - 0.5) * spread;
    exhaustPos[idx * 3 + 2] = playerPos.z + 1.05;
    exhaustMaxAge[idx] = style === 'neon' ? 0.36 : 0.26;
    exhaustAge[idx] = exhaustMaxAge[idx];
  }

  function update(dt, dz, elapsed, opts) {
    const dp = dustPoints.geometry.attributes.position.array;
    const speedStreak = opts.hyperspace ? 2.4 : (1.05 + opts.speedRatio * 0.8);
    for (let i = 0; i < dustCount; i++) {
      dp[i * 3 + 2] += dz * speedStreak;
      while (dp[i * 3 + 2] > 10) placeDust(dp, i, -140);
    }
    dustPoints.geometry.attributes.position.needsUpdate = true;
    dustMat.color.lerp(tgtDustColor, Math.min(dt * 2.5, 1));
    dustMat.size = opts.hyperspace ? 0.36 : (0.2 + opts.speedRatio * 0.12);

    if (shieldSphere) {
      shieldSphere.visible = !!opts.hasShield && opts.isPlaying;
      if (shieldSphere.visible && opts.playerPos) {
        shieldSphere.position.copy(opts.playerPos);
        shieldSphere.rotation.y += dt * 1.8;
        shieldSphere.rotation.z += dt * 1.2;
      }
    }

    // Update exhaust ring buffer
    if (opts.isPlaying && opts.playerPos && opts.craftCustom) {
      emitExhaust(opts.playerPos, opts.craftCustom, opts.speedRatio);
    }
    for (let i = 0; i < MAX_EXHAUST; i++) {
      if (exhaustAge[i] > 0) {
        exhaustAge[i] -= dt;
        exhaustPos[i * 3 + 2] += dz * 0.9;
        if (exhaustAge[i] <= 0) exhaustPos[i * 3 + 2] = 999;
      }
    }
    exhaustPoints.geometry.attributes.position.needsUpdate = true;

    // Update spark ring buffer
    let hasSparks = false;
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (sparkAge[i] > 0) {
        hasSparks = true;
        sparkAge[i] -= dt;
        sparkPos[i * 3] += sparkVel[i * 3] * dt;
        sparkPos[i * 3 + 1] += sparkVel[i * 3 + 1] * dt;
        sparkPos[i * 3 + 2] += sparkVel[i * 3 + 2] * dt + dz * 0.4;
        if (sparkAge[i] <= 0) sparkPos[i * 3 + 2] = 999;
      }
    }
    if (hasSparks) sparkPoints.geometry.attributes.position.needsUpdate = true;

    // Update pooled energy waves
    for (let i = 0; i < wavePool.length; i++) {
      const w = wavePool[i];
      if (!w.active) continue;
      w.age += dt;
      const p = w.age / w.maxAge;
      if (p >= 1) {
        w.active = false;
        w.mesh.visible = false;
      } else {
        w.mesh.scale.setScalar(1 + p * 4.5);
        w.mesh.position.z -= dz * 0.35;
        w.mat.opacity = Math.max(0, 1 - p);
      }
    }

    // Crash flash
    if (crashFlash && crashFlash.visible) {
      crashTimer += dt;
      const k = Math.min(crashTimer / 0.6, 1);
      crashFlash.scale.setScalar(2 + k * 9.5);
      crashFlash.material.opacity = 1 - k;
      if (k >= 1) crashFlash.visible = false;
    }

    hyperspaceActive = !!opts.hyperspace;
    distortionAmount = opts.distortion || 0;
    renderOverlay(dt, elapsed, opts);
  }

  function renderOverlay(dt, elapsed, opts) {
    if (!fxCtx || !fxCanvas) return;
    const w = fxCanvas.width;
    const h = fxCanvas.height;
    fxCtx.clearRect(0, 0, w, h);

    if (!opts.isPlaying) return;

    const cx = w * 0.5;
    const cy = h * 0.5;
    const maxR = Math.hypot(cx, cy);

    if ((quality.speedLines || motionBlurEnabled) && (opts.speedRatio > 0.32 || hyperspaceActive)) {
      const intensity = hyperspaceActive ? 1.0 : Math.min(1, (opts.speedRatio - 0.32) * 1.4);
      fxCtx.save();
      fxCtx.lineCap = 'round';
      const count = hyperspaceActive ? speedLines.length : Math.floor(speedLines.length * intensity * 0.65);
      for (let i = 0; i < count; i++) {
        const sl = speedLines[i];
        sl.dist += dt * sl.speed * (hyperspaceActive ? 2.4 : (0.9 + opts.speedRatio * 1.2));
        if (sl.dist > 1.15) {
          sl.dist = 0.18 + Math.random() * 0.15;
          sl.angle = Math.random() * Math.PI * 2;
        }
        const r1 = sl.dist * maxR;
        const r2 = (sl.dist + sl.len * (hyperspaceActive || motionBlurEnabled ? 1.8 : 1.0)) * maxR;
        fxCtx.strokeStyle = hyperspaceActive
          ? 'rgba(127, 240, 214, ' + (0.22 + intensity * 0.36) + ')'
          : 'rgba(200, 225, 255, ' + (0.09 + intensity * 0.22) + ')';
        fxCtx.lineWidth = hyperspaceActive ? 2.4 : 1.4;
        fxCtx.beginPath();
        fxCtx.moveTo(cx + Math.cos(sl.angle) * r1, cy + Math.sin(sl.angle) * r1);
        fxCtx.lineTo(cx + Math.cos(sl.angle) * r2, cy + Math.sin(sl.angle) * r2);
        fxCtx.stroke();
      }
      fxCtx.restore();
    }

    if (bloomIntensity > 0.05 && (hyperspaceActive || opts.speedRatio > 0.65)) {
      const alpha = Math.min(0.32, (hyperspaceActive ? 0.2 : 0.08) * bloomIntensity);
      const grad = fxCtx.createRadialGradient(cx, cy, maxR * 0.42, cx, cy, maxR);
      grad.addColorStop(0, 'rgba(0,0,0,0)');
      grad.addColorStop(1, hyperspaceActive ? 'rgba(56, 189, 248, ' + alpha + ')' : 'rgba(127, 240, 214, ' + alpha + ')');
      fxCtx.fillStyle = grad;
      fxCtx.fillRect(0, 0, w, h);
    }

    if (quality.distortion && distortionAmount > 0.05) {
      fxCtx.fillStyle = 'rgba(217, 70, 239, ' + (0.04 * distortionAmount) + ')';
      const offset = (elapsed * 120) % 16;
      for (let y = offset; y < h; y += 16) {
        fxCtx.fillRect(0, y, w, 2);
      }
    }
  }

  function clearRunEffects() {
    for (let i = 0; i < MAX_EXHAUST; i++) {
      exhaustAge[i] = 0;
      exhaustPos[i * 3 + 2] = 999;
    }
    if (exhaustPoints) exhaustPoints.geometry.attributes.position.needsUpdate = true;

    for (let i = 0; i < MAX_SPARKS; i++) {
      sparkAge[i] = 0;
      sparkPos[i * 3 + 2] = 999;
    }
    if (sparkPoints) sparkPoints.geometry.attributes.position.needsUpdate = true;

    wavePool.forEach(w => { w.active = false; w.mesh.visible = false; });
    if (crashFlash) crashFlash.visible = false;
    if (shieldSphere) shieldSphere.visible = false;
  }

  return {
    init,
    applyQuality,
    setDustColor,
    spawnSparks,
    spawnEnergyWave,
    spawnCrashFlash,
    update,
    clearRunEffects
  };
})();
