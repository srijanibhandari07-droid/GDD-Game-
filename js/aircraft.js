window.TR = window.TR || {};

TR.Aircraft = (function () {
  const FLEET = [
    {
      id: 'classic',
      name: 'Classic Fighter Jet',
      role: 'Balanced All-Rounder',
      desc: 'Reliable twin-engine interceptor with steady handling and solid top speed.',
      cost: 0,
      unlockHint: 'Unlocked by default',
      stats: { speed: 70, acceleration: 72, handling: 74, maneuverability: 72 },
      speedMult: 1.0,
      accelMult: 1.0,
      turnRate: 2.75,
      responsiveness: 12
    },
    {
      id: 'falcon',
      name: 'Stealth Falcon',
      role: 'Precision Stealth Craft',
      desc: 'Chined stealth airframe built for crisp, tight cornering in narrow tunnels.',
      cost: 60,
      unlockHint: '60 Crystals or Complete 1 Mission',
      stats: { speed: 74, acceleration: 78, handling: 88, maneuverability: 90 },
      speedMult: 1.04,
      accelMult: 1.08,
      turnRate: 3.1,
      responsiveness: 15
    },
    {
      id: 'interceptor',
      name: 'Cyber Interceptor',
      role: 'High-Velocity Striker',
      desc: 'Split-wing cyber chassis with amplified twin thrusters and high top speed.',
      cost: 140,
      unlockHint: '140 Crystals or Travel 1,000 m',
      stats: { speed: 88, acceleration: 86, handling: 78, maneuverability: 80 },
      speedMult: 1.12,
      accelMult: 1.16,
      turnRate: 2.9,
      responsiveness: 13.5
    },
    {
      id: 'alien',
      name: 'Alien Spaceship',
      role: 'Anti-Gravity Saucer',
      desc: 'Extraterrestrial omni-thruster vessel with ultra-smooth lateral glide.',
      cost: 240,
      unlockHint: '240 Crystals or Unlock 3 Achievements',
      stats: { speed: 84, acceleration: 90, handling: 94, maneuverability: 96 },
      speedMult: 1.08,
      accelMult: 1.22,
      turnRate: 3.3,
      responsiveness: 17
    },
    {
      id: 'quantum',
      name: 'Quantum Racer',
      role: 'Gyroscopic Warp Craft',
      desc: 'Tri-prong quantum frame with rotating energy rings and instant acceleration.',
      cost: 360,
      unlockHint: '360 Crystals or Complete 3 Missions',
      stats: { speed: 94, acceleration: 96, handling: 86, maneuverability: 88 },
      speedMult: 1.16,
      accelMult: 1.28,
      turnRate: 3.15,
      responsiveness: 15.5
    },
    {
      id: 'phoenix',
      name: 'Legendary Phoenix',
      role: 'Apex Solar Flagship',
      desc: 'Mythic winged flagship powered by triple plasma cores for ultimate dominance.',
      cost: 520,
      unlockHint: '520 Crystals or Clear Adventure Mode',
      stats: { speed: 98, acceleration: 95, handling: 95, maneuverability: 95 },
      speedMult: 1.2,
      accelMult: 1.26,
      turnRate: 3.35,
      responsiveness: 16.5
    }
  ];

  function getSpec(id) {
    return FLEET.find(a => a.id === id) || FLEET[0];
  }

  function extrudeShape(points, depth, bevel) {
    const shape = new THREE.Shape();
    points.forEach((p, i) => (i ? shape.lineTo(p[0], p[1]) : shape.moveTo(p[0], p[1])));
    shape.closePath();
    return new THREE.ExtrudeGeometry(shape, {
      depth: depth,
      bevelEnabled: !!bevel,
      bevelThickness: 0.012,
      bevelSize: 0.012,
      bevelSegments: 1
    });
  }

  function buildMaterials(custom) {
    const isHolo = custom.materialType === 'holographic';
    const isMatte = custom.materialType === 'matte';

    const hull = new THREE.MeshStandardMaterial({
      color: custom.bodyColor,
      metalness: isHolo ? 0.92 : (isMatte ? 0.25 : 0.78),
      roughness: isHolo ? 0.14 : (isMatte ? 0.72 : 0.28),
      emissive: isHolo ? custom.neonColor : '#000000',
      emissiveIntensity: isHolo ? 0.24 : 0,
      transparent: isHolo,
      opacity: isHolo ? 0.88 : 1,
      side: THREE.DoubleSide
    });

    const secondary = new THREE.MeshStandardMaterial({
      color: custom.secondaryColor,
      metalness: isMatte ? 0.3 : 0.65,
      roughness: isMatte ? 0.78 : 0.42,
      side: THREE.DoubleSide
    });

    const neon = new THREE.MeshStandardMaterial({
      color: custom.neonColor,
      emissive: custom.neonColor,
      emissiveIntensity: 0.95,
      metalness: 0.35,
      roughness: 0.25,
      side: THREE.DoubleSide
    });

    const glass = new THREE.MeshStandardMaterial({
      color: 0x162b5c,
      metalness: 1,
      roughness: 0.05,
      transparent: true,
      opacity: 0.88,
      envMapIntensity: 2.5
    });

    const engineMatOuter = new THREE.MeshBasicMaterial({
      color: custom.engineColor,
      transparent: true,
      opacity: 0.78,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    const engineMatInner = new THREE.MeshBasicMaterial({
      color: 0xe6f7ff,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });

    return { hull, secondary, neon, glass, engineMatOuter, engineMatInner };
  }

  function addPart(parent, geo, mat, x, y, z, rot) {
    const m = new THREE.Mesh(geo, mat);
    m.position.set(x || 0, y || 0, z || 0);
    if (rot) Object.assign(m.rotation, rot);
    parent.add(m);
    return m;
  }

  function addThruster(parent, mats, custom, x, y, z, scale) {
    const s = scale || 1;
    const glowTex = TR.Textures.getGlowSpriteTexture();
    addPart(parent, new THREE.CylinderGeometry(0.12 * s, 0.1 * s, 0.25 * s, 16, 1, true), mats.secondary, x, y, z, { x: Math.PI / 2 });
    const outer = addPart(parent, new THREE.ConeGeometry(0.1 * s, 0.85 * s, 12, 1, true), mats.engineMatOuter, x, y, z + 0.52 * s, { x: Math.PI / 2 });
    const inner = addPart(parent, new THREE.ConeGeometry(0.05 * s, 0.45 * s, 10, 1, true), mats.engineMatInner, x, y, z + 0.34 * s, { x: Math.PI / 2 });
    const glow = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: custom.engineColor,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: 0.9
      })
    );
    glow.position.set(x, y, z + 0.14 * s);
    glow.scale.setScalar(1.1 * s);
    parent.add(glow);
    return { outer, inner, glow, baseZ: z };
  }

  function buildMesh(aircraftId, custom) {
    const cfg = custom || TR.Storage.getCustomization(aircraftId);
    const mats = buildMaterials(cfg);
    const root = new THREE.Group();
    const glowTex = TR.Textures.getGlowSpriteTexture();
    const flames = [];
    const spinners = [];

    if (aircraftId === 'falcon') {
      // Stealth Falcon
      const bodyGeo = extrudeShape([[0, -1.65], [0.52, -0.35], [0.42, 0.85], [0, 1.15], [-0.42, 0.85], [-0.52, -0.35]], 0.14, true);
      addPart(root, bodyGeo, mats.hull, 0, -0.05, 0, { x: Math.PI / 2 });
      addPart(root, new THREE.SphereGeometry(0.95, 16, 12), mats.glass, 0, 0.16, -0.25).scale.set(0.2, 0.13, 0.62);

      const stealthWing = extrudeShape([[0.35, -0.1], [1.65, -0.85], [1.48, -1.15], [0.32, -0.78]], 0.045, true);
      for (const sd of [1, -1]) {
        const w = addPart(root, stealthWing, mats.hull, 0, -0.02, -0.1, { x: -Math.PI / 2 });
        w.scale.x = sd;
        const trim = addPart(root, new THREE.BoxGeometry(0.05, 0.04, 1.05), mats.neon, sd * 1.48, -0.01, 0.85, { y: sd * 0.36 });
        trim.scale.x = 1;
        const vfin = addPart(root, extrudeShape([[0, 0], [0.55, 0], [0.7, 0.52], [0.42, 0.52]], 0.03, true), mats.secondary, sd * 0.38, 0.05, 0.72, { y: -Math.PI / 2, z: -sd * 0.62 });
        vfin.castShadow = true;
        flames.push(addThruster(root, mats, cfg, sd * 0.24, 0, 1.18, 0.95));
      }
    } else if (aircraftId === 'interceptor') {
      // Cyber Interceptor
      const profile = [[0, -1.75], [0.09, -1.4], [0.21, -0.5], [0.24, 0.45], [0.15, 1.2], [0, 1.4]].map(p => new THREE.Vector2(p[0], p[1]));
      addPart(root, new THREE.LatheGeometry(profile, 24), mats.hull, 0, 0, 0, { x: -Math.PI / 2 }).scale.set(1.05, 1, 0.75);
      addPart(root, new THREE.SphereGeometry(1, 18, 12), mats.glass, 0, 0.16, -0.35).scale.set(0.15, 0.13, 0.65);

      const upperWing = extrudeShape([[0.18, 0.2], [1.7, -0.55], [1.55, -0.82], [0.18, -0.55]], 0.04, true);
      const lowerWing = extrudeShape([[0.18, 0.05], [1.25, -0.4], [1.15, -0.68], [0.18, -0.45]], 0.035, true);
      for (const sd of [1, -1]) {
        const uw = addPart(root, upperWing, mats.hull, 0, 0.04, 0, { x: -Math.PI / 2, z: sd * 0.05 });
        uw.scale.x = sd;
        const lw = addPart(root, lowerWing, mats.secondary, 0, -0.09, 0.1, { x: -Math.PI / 2, z: -sd * 0.08 });
        lw.scale.x = sd;
        addPart(root, new THREE.BoxGeometry(0.05, 0.05, 1.4), mats.neon, sd * 1.62, 0.05, 0.42);
        flames.push(addThruster(root, mats, cfg, sd * 0.34, -0.02, 1.22, 0.95));
      }
      flames.push(addThruster(root, mats, cfg, 0, 0.04, 1.38, 1.1));
    } else if (aircraftId === 'alien') {
      // Alien Spaceship
      addPart(root, new THREE.CylinderGeometry(1.15, 1.32, 0.16, 28), mats.hull, 0, -0.04, 0).scale.set(1.15, 1, 0.95);
      addPart(root, new THREE.SphereGeometry(0.55, 24, 16), mats.glass, 0, 0.14, -0.05).scale.set(1, 0.55, 1.1);
      const ring = addPart(root, new THREE.TorusGeometry(0.95, 0.055, 10, 32), mats.neon, 0, 0.02, 0, { x: Math.PI / 2 });
      spinners.push({ mesh: ring, axis: 'z', speed: 2.2 });

      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * Math.PI * 2;
        addPart(root, new THREE.BoxGeometry(0.24, 0.1, 0.65), mats.secondary, Math.sin(a) * 1.1, 0, Math.cos(a) * 0.95, { y: a });
      }
      flames.push(addThruster(root, mats, cfg, -0.45, -0.04, 1.05, 0.9));
      flames.push(addThruster(root, mats, cfg, 0.45, -0.04, 1.05, 0.9));
      flames.push(addThruster(root, mats, cfg, 0, 0.02, 1.15, 1.15));
    } else if (aircraftId === 'quantum') {
      // Quantum Racer
      addPart(root, new THREE.OctahedronGeometry(0.45, 1), mats.hull, 0, 0.02, -0.15).scale.set(0.85, 0.55, 2.2);
      addPart(root, new THREE.SphereGeometry(0.26, 16, 12), mats.glass, 0, 0.18, -0.25).scale.set(0.75, 0.65, 1.6);

      const gyro1 = addPart(root, new THREE.TorusGeometry(0.58, 0.04, 8, 28), mats.neon, 0, 0.02, 0.15);
      const gyro2 = addPart(root, new THREE.TorusGeometry(0.76, 0.035, 8, 28), mats.secondary, 0, 0.02, 0.35);
      spinners.push({ mesh: gyro1, axis: 'z', speed: 3.4 });
      spinners.push({ mesh: gyro2, axis: 'z', speed: -2.6 });

      for (const sd of [1, -1]) {
        addPart(root, new THREE.BoxGeometry(0.14, 0.1, 2.1), mats.hull, sd * 0.85, -0.02, -0.15);
        addPart(root, new THREE.BoxGeometry(0.06, 0.05, 1.9), mats.neon, sd * 0.95, -0.02, -0.18);
        addPart(root, new THREE.BoxGeometry(0.75, 0.06, 0.25), mats.secondary, sd * 0.48, -0.02, 0.2);
        flames.push(addThruster(root, mats, cfg, sd * 0.85, -0.02, 0.96, 0.88));
      }
      flames.push(addThruster(root, mats, cfg, 0, 0.02, 1.1, 1.15));
    } else if (aircraftId === 'phoenix') {
      // Legendary Phoenix
      const profile = [[0, -1.7], [0.14, -1.3], [0.27, -0.4], [0.26, 0.5], [0.14, 1.25], [0, 1.5]].map(p => new THREE.Vector2(p[0], p[1]));
      addPart(root, new THREE.LatheGeometry(profile, 28), mats.hull, 0, 0, 0, { x: -Math.PI / 2 }).scale.set(1.1, 1, 0.85);
      addPart(root, new THREE.SphereGeometry(1, 18, 12), mats.glass, 0, 0.18, -0.4).scale.set(0.18, 0.14, 0.6);

      const feather1 = extrudeShape([[0.22, 0.45], [1.85, -0.35], [1.62, -0.75], [0.22, -0.35]], 0.045, true);
      const feather2 = extrudeShape([[0.2, -0.1], [1.55, -0.85], [1.3, -1.12], [0.2, -0.72]], 0.04, true);
      for (const sd of [1, -1]) {
        const w1 = addPart(root, feather1, mats.hull, 0, 0.02, -0.1, { x: -Math.PI / 2 });
        w1.scale.x = sd;
        const w2 = addPart(root, feather2, mats.neon, 0, -0.03, 0.08, { x: -Math.PI / 2 });
        w2.scale.x = sd;
        addPart(root, extrudeShape([[0, 0], [0.45, 0], [0.65, 0.65], [0.35, 0.65]], 0.035, true), mats.secondary, sd * 0.28, 0.1, 0.72, { y: -Math.PI / 2, z: -sd * 0.4 });
        flames.push(addThruster(root, mats, cfg, sd * 0.25, -0.02, 1.26, 0.95));
      }
      flames.push(addThruster(root, mats, cfg, 0, 0.05, 1.42, 1.2));
    } else {
      // Classic Fighter Jet (default)
      const prof = [[0, -1.4], [0.1, -1.36], [0.19, -1.1], [0.25, -0.5], [0.27, 0.1], [0.22, 0.7], [0.13, 1.15], [0.06, 1.45], [0, 1.62]].map(p => new THREE.Vector2(p[0], p[1]));
      addPart(root, new THREE.LatheGeometry(prof, 28), mats.hull, 0, 0, 0, { x: -Math.PI / 2 }).scale.set(1.15, 1, 0.8);
      addPart(root, new THREE.SphereGeometry(1, 20, 14), mats.glass, 0, 0.17, -0.4).scale.set(0.17, 0.14, 0.55);
      addPart(root, new THREE.BoxGeometry(0.07, 0.05, 1), mats.secondary, 0, 0.2, 0.55);
      addPart(root, new THREE.CylinderGeometry(0.012, 0.012, 0.5, 6), mats.secondary, 0, 0, -1.75, { x: Math.PI / 2 });

      const wingG = extrudeShape([[0.2, 0.35], [1.6, -0.7], [1.6, -1], [0.2, -0.95]], 0.05, true);
      const ailG = extrudeShape([[0.85, -0.72], [1.55, -0.72], [1.55, -1], [0.85, -0.98]], 0.058, false);
      for (const sd of [1, -1]) {
        const w = addPart(root, wingG, mats.hull, 0, -0.03, -0.2, { x: -Math.PI / 2 });
        w.scale.x = sd;
        const a = addPart(root, ailG, mats.neon, 0, -0.03, -0.2, { x: -Math.PI / 2 });
        a.scale.x = sd;
        const nav = addPart(root, new THREE.SphereGeometry(0.04, 8, 6), new THREE.MeshBasicMaterial({ color: sd > 0 ? 0x30ff70 : 0xff3050 }), sd * 1.6, 0, 0.55);
        const ns = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex, color: sd > 0 ? 0x30ff70 : 0xff3050, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.8 }));
        ns.scale.setScalar(0.7);
        ns.position.copy(nav.position);
        root.add(ns);

        const tp = addPart(root, extrudeShape([[0.15, 0.15], [0.8, -0.25], [0.8, -0.45], [0.15, -0.4]], 0.04, true), mats.hull, 0, 0.02, 0.95, { x: -Math.PI / 2 });
        tp.scale.x = sd;
        const pv = new THREE.Group();
        pv.position.set(sd * 0.3, 0.12, 0.75);
        pv.rotation.z = -sd * 0.3;
        root.add(pv);
        const fin = new THREE.Mesh(extrudeShape([[0, 0], [0.5, 0], [0.62, 0.62], [0.38, 0.62]], 0.035, true), mats.neon);
        fin.rotation.y = -Math.PI / 2;
        pv.add(fin);

        const ex = sd * 0.2;
        addPart(root, new THREE.CylinderGeometry(0.13, 0.15, 1, 16), mats.hull, ex, -0.03, 0.7, { x: Math.PI / 2 });
        addPart(root, new THREE.TorusGeometry(0.13, 0.025, 8, 16), mats.secondary, ex, -0.03, 0.2);
        flames.push(addThruster(root, mats, cfg, ex, -0.03, 1.3, 1.0));
      }
    }

    const engineLight = new THREE.PointLight(cfg.engineColor, 2, 8);
    engineLight.position.set(0, 0, 2);
    root.add(engineLight);

    root.traverse(obj => {
      if (obj.isMesh && obj.material !== mats.glass && obj.material.blending !== THREE.AdditiveBlending) {
        obj.castShadow = true;
      }
    });

    root.userData = {
      id: aircraftId,
      flames,
      spinners,
      engineLight,
      mats
    };
    return root;
  }

  function animateCraft(craftGroup, dt, elapsed, speedRatio, isPhased) {
    if (!craftGroup || !craftGroup.userData) return;
    const { flames, spinners, engineLight, mats } = craftGroup.userData;
    const throttleScale = Math.max(0.55, Math.min(1.85, 0.65 + speedRatio * 1.1));

    if (flames) {
      flames.forEach(f => {
        const flicker = (0.85 + Math.random() * 0.3) * throttleScale;
        f.outer.scale.y = flicker;
        f.outer.position.z = f.baseZ + 0.1 + 0.42 * flicker;
        f.inner.scale.y = flicker;
        f.inner.position.z = f.baseZ + 0.1 + 0.22 * flicker;
        f.glow.scale.setScalar(1.0 * throttleScale);
      });
    }
    if (spinners) {
      spinners.forEach(s => {
        s.mesh.rotation[s.axis] += dt * s.speed * (1 + speedRatio);
      });
    }
    if (engineLight) {
      engineLight.intensity = (1.6 + Math.random() * 0.45) * throttleScale;
    }
    if (mats && mats.hull) {
      const targetOpacity = isPhased ? 0.38 : (TR.Storage.getCustomization(craftGroup.userData.id).materialType === 'holographic' ? 0.88 : 1.0);
      mats.hull.transparent = targetOpacity < 0.99;
      mats.hull.opacity += (targetOpacity - mats.hull.opacity) * Math.min(dt * 12, 1);
    }
  }

  // =========================================================
  // HANGAR LIVE 3D PREVIEW CONTROLLER
  // =========================================================
  const HangarPreview = (function () {
    let container = null;
    let renderer = null;
    let scene = null;
    let camera = null;
    let holder = null;
    let craft = null;
    let active = false;
    let rafId = null;
    let rotY = 0.55;
    let rotX = 0.18;
    let dragging = false;
    let lastX = 0;
    let lastY = 0;
    let currentId = 'classic';

    function init(el) {
      if (!el || renderer) return;
      container = el;
      renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
      renderer.outputEncoding = THREE.sRGBEncoding;
      container.innerHTML = '';
      container.appendChild(renderer.domElement);

      scene = new THREE.Scene();
      camera = new THREE.PerspectiveCamera(42, 1, 0.1, 50);
      camera.position.set(0, 0.85, 4.4);
      camera.lookAt(0, 0, 0);

      // Studio lighting + simple env
      const es = new THREE.Scene();
      es.background = new THREE.Color(0x182040);
      const pm = new THREE.PMREMGenerator(renderer);
      scene.environment = pm.fromScene(es, 0.04).texture;

      scene.add(new THREE.HemisphereLight(0xa5b4fc, 0x0b0d24, 1.1));
      const key = new THREE.DirectionalLight(0xffffff, 1.6);
      key.position.set(3, 5, 4);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0x7ff0d6, 1.1);
      rim.position.set(-4, 2, -3);
      scene.add(rim);

      holder = new THREE.Group();
      scene.add(holder);

      // Holographic pedestal ring
      const ped = new THREE.Mesh(
        new THREE.RingGeometry(1.35, 1.55, 48),
        new THREE.MeshBasicMaterial({ color: 0x7ff0d6, side: THREE.DoubleSide, transparent: true, opacity: 0.45 })
      );
      ped.rotation.x = -Math.PI / 2;
      ped.position.y = -0.7;
      scene.add(ped);

      const canvas = renderer.domElement;
      canvas.addEventListener('pointerdown', e => {
        dragging = true;
        lastX = e.clientX;
        lastY = e.clientY;
        canvas.setPointerCapture(e.pointerId);
      });
      canvas.addEventListener('pointermove', e => {
        if (!dragging) return;
        rotY += (e.clientX - lastX) * 0.012;
        rotX = Math.max(-0.55, Math.min(0.65, rotX + (e.clientY - lastY) * 0.008));
        lastX = e.clientX;
        lastY = e.clientY;
      });
      canvas.addEventListener('pointerup', () => { dragging = false; });
      canvas.addEventListener('pointercancel', () => { dragging = false; });

      resize();
      window.addEventListener('resize', resize);
    }

    function resize() {
      if (!renderer || !container) return;
      const w = container.clientWidth || 320;
      const h = container.clientHeight || 260;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    }

    function setAircraft(id, custom) {
      currentId = id;
      if (!holder) return;
      if (craft) holder.remove(craft);
      craft = buildMesh(id, custom || TR.Storage.getCustomization(id));
      craft.scale.setScalar(0.92);
      holder.add(craft);
    }

    function start(id) {
      active = true;
      resize();
      setAircraft(id || currentId);
      let last = performance.now();
      function tick(now) {
        if (!active) return;
        rafId = requestAnimationFrame(tick);
        const dt = Math.min((now - last) / 1000, 0.05);
        last = now;
        if (!dragging) rotY += dt * 0.55;
        if (holder) {
          holder.rotation.y = rotY;
          holder.rotation.x = rotX;
          holder.position.y = Math.sin(now * 0.0025) * 0.07;
        }
        animateCraft(craft, dt, now * 0.001, 0.45, false);
        renderer.render(scene, camera);
      }
      cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(tick);
    }

    function stop() {
      active = false;
      cancelAnimationFrame(rafId);
    }

    return { init, resize, setAircraft, start, stop };
  })();

  return {
    FLEET,
    getSpec,
    buildMesh,
    animateCraft,
    HangarPreview
  };
})();
