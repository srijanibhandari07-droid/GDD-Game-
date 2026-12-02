window.TR = window.TR || {};

TR.Tunnel = (function () {
  const SHAPES = [
    { id: 'circle',    name: 'Circular Tunnel' },
    { id: 'hexagon',   name: 'Hexagonal Tunnel' },
    { id: 'square',    name: 'Square Tunnel' },
    { id: 'triangle',  name: 'Triangular Tunnel' },
    { id: 'octagon',   name: 'Octagonal Tunnel' },
    { id: 'spiral',    name: 'Spiral Corridor' },
    { id: 'twisted',   name: 'Twisted Conduit' },
    { id: 'irregular', name: 'Irregular Nexus' },
    { id: 'openSpace', name: 'Open Space Sector' }
  ];

  const Z_SEGMENTS = 48;
  const Z_START = 14;
  const Z_END = -210;
  const Z_LEN = Z_START - Z_END;
  const RING_COUNT = 44;
  const RING_SPACING = 5;
  const TOTAL_RING_LEN = RING_COUNT * RING_SPACING;

  let sceneRef = null;
  let worldGroup = null;
  let wallMesh = null;
  let wallMat = null;
  let ribMat = null;
  let topLampMat = null;
  let sideLampMat = null;
  let holoRingMat = null;
  let topLampInst = null;
  let sideLampInst = null;
  let holoRingInst = null;
  let rings = [];
  let topLampSprites = [];
  let sideLampSprites = [];
  let starField = null;
  let starMat = null;
  let nebulaPlanes = [];

  // Reusable dummy Object3D for InstancedMesh matrix updates (0 allocations/frame)
  const dummyObj = new THREE.Object3D();

  let radialSegments = 40;
  let currentShape = 'circle';
  let targetShape = 'circle';
  let morphProgress = 1;
  let shapePhase = 0;

  let baseRadius = TR.CONFIG.TUNNEL_RADIUS;
  let radiusScale = 1.0;
  let targetRadiusScale = 1.0;
  let twistAmount = 0;
  let targetTwist = 0;
  let collapseFactor = 0;
  let blackoutFactor = 0;
  let quantumFactor = 0;

  const curBg = new THREE.Color(0x0b0d24);
  const tgtBg = new THREE.Color(0x0b0d24);
  const tgtWall = new THREE.Color(0xdce6ff);
  const tgtGlow = new THREE.Color(0x19d3ff);
  const tgtRib = new THREE.Color(0x2b3150);
  const tgtTopLamp = new THREE.Color(0xaac8ff);
  const tgtSideLamp = new THREE.Color(0x9b5de5);
  const tgtHemiSky = new THREE.Color(0x7f90e0);
  const tgtHemiGround = new THREE.Color(0x161830);
  let targetWallOpacity = 1.0;
  let currentTextureStyle = '';

  let hemiLight = null;
  let headLight = null;
  let shadowLight = null;

  function polygonRadius(angle, sides, sharpness) {
    const sector = (Math.PI * 2) / sides;
    let local = ((angle % sector) + sector) % sector;
    local -= sector * 0.5;
    return 1 / Math.cos(local * sharpness);
  }

  function shapeFactor(shapeId, angle, zLocal) {
    switch (shapeId) {
      case 'hexagon':
        return polygonRadius(angle, 6, 0.94) * 0.96;
      case 'square':
        return polygonRadius(angle + Math.PI * 0.25, 4, 0.86) * 0.92;
      case 'triangle':
        return polygonRadius(angle + Math.PI, 3, 0.72) * 0.94;
      case 'octagon':
        return polygonRadius(angle, 8, 0.96) * 0.98;
      case 'spiral':
        return 1.0 + 0.16 * Math.sin(angle * 2 + zLocal * 0.13 + shapePhase);
      case 'twisted': {
        const twistAngle = angle + zLocal * 0.055 + shapePhase * 0.6;
        return polygonRadius(twistAngle, 4, 0.85) * 0.93;
      }
      case 'irregular':
        return 1.0 + 0.13 * Math.sin(angle * 3 + shapePhase * 0.4) + 0.08 * Math.cos(angle * 5 - 0.7);
      case 'openSpace':
        return 1.24;
      case 'circle':
      default:
        return 1.0;
    }
  }

  function getSurfaceRadius(angle, zLocal) {
    const zTwist = twistAmount * (zLocal - TR.CONFIG.PLAYER_Z) * 0.012;
    const effAngle = angle + zTwist;
    const f1 = shapeFactor(currentShape, effAngle, zLocal);
    const f2 = morphProgress < 1 ? shapeFactor(targetShape, effAngle, zLocal) : f1;
    let factor = f1 + (f2 - f1) * morphProgress;

    if (quantumFactor > 0.01) {
      factor += Math.sin(effAngle * 4 + zLocal * 0.18 + shapePhase * 2.2) * 0.09 * quantumFactor;
    }
    const collapseScale = 1 - collapseFactor * 0.16;
    const r = baseRadius * radiusScale * collapseScale * factor;
    return Number.isFinite(r) ? Math.max(2.5, r) : baseRadius;
  }

  function buildWallGeometry() {
    const cols = radialSegments + 1;
    const rows = Z_SEGMENTS + 1;
    const count = cols * rows;
    const positions = new Float32Array(count * 3);
    const normals = new Float32Array(count * 3);
    const uvs = new Float32Array(count * 2);
    const indices = [];

    for (let r = 0; r < rows; r++) {
      const v = r / Z_SEGMENTS;
      const z = Z_START - v * Z_LEN;
      for (let c = 0; c < cols; c++) {
        const u = c / radialSegments;
        const angle = u * Math.PI * 2;
        const idx = r * cols + c;
        const rad = getSurfaceRadius(angle, z);
        const s = Math.sin(angle);
        const co = Math.cos(angle);

        positions[idx * 3] = rad * s;
        positions[idx * 3 + 1] = -rad * co;
        positions[idx * 3 + 2] = z;

        normals[idx * 3] = -s;
        normals[idx * 3 + 1] = co;
        normals[idx * 3 + 2] = 0;

        uvs[idx * 2] = u;
        uvs[idx * 2 + 1] = v;
      }
    }

    for (let r = 0; r < Z_SEGMENTS; r++) {
      for (let c = 0; c < radialSegments; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = (r + 1) * cols + c;
        const e = d + 1;
        indices.push(a, b, d);
        indices.push(b, e, d);
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    return geo;
  }

  function updateWallGeometry() {
    if (!wallMesh) return;
    const pos = wallMesh.geometry.attributes.position;
    const norm = wallMesh.geometry.attributes.normal;
    const cols = radialSegments + 1;
    const rows = Z_SEGMENTS + 1;

    for (let r = 0; r < rows; r++) {
      const v = r / Z_SEGMENTS;
      const z = Z_START - v * Z_LEN;
      const zTwist = twistAmount * (z - TR.CONFIG.PLAYER_Z) * 0.012;
      for (let c = 0; c < cols; c++) {
        const u = c / radialSegments;
        const angle = u * Math.PI * 2 + zTwist;
        const idx = r * cols + c;
        const rad = getSurfaceRadius(u * Math.PI * 2, z);
        const s = Math.sin(angle);
        const co = Math.cos(angle);
        pos.array[idx * 3] = rad * s;
        pos.array[idx * 3 + 1] = -rad * co;
        if (norm) {
          norm.array[idx * 3] = -s;
          norm.array[idx * 3 + 1] = co;
        }
      }
    }
    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
  }

  function buildRingLineGeometry(zLocal) {
    const pts = [];
    const segs = radialSegments;
    for (let i = 0; i <= segs; i++) {
      const a = (i / segs) * Math.PI * 2;
      const rad = getSurfaceRadius(a, zLocal) - 0.04;
      pts.push(rad * Math.sin(a), -rad * Math.cos(a), 0);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
    return geo;
  }

  function updateRingLine(ring) {
    const pos = ring.line.geometry.attributes.position;
    const segs = radialSegments;
    const zLocal = ring.z;
    const zTwist = twistAmount * (zLocal - TR.CONFIG.PLAYER_Z) * 0.012;

    for (let i = 0; i <= segs; i++) {
      const baseA = (i / segs) * Math.PI * 2;
      const effA = baseA + zTwist;
      const rad = getSurfaceRadius(baseA, zLocal) - 0.04;
      pos.array[i * 3] = rad * Math.sin(effA);
      pos.array[i * 3 + 1] = -rad * Math.cos(effA);
    }
    pos.needsUpdate = true;
  }

  function syncRingTransforms(updateLines) {
    let topIdx = 0;
    let sideIdx = 0;
    let holoIdx = 0;

    for (let i = 0; i < rings.length; i++) {
      const ring = rings[i];
      ring.line.position.z = ring.z;
      if (updateLines) updateRingLine(ring);

      if (ring.hasHolo && holoRingInst) {
        dummyObj.position.set(0, 0, ring.z);
        dummyObj.rotation.set(0, 0, 0);
        const s = radiusScale * (1 - collapseFactor * 0.16);
        dummyObj.scale.set(s, s, 1);
        dummyObj.updateMatrix();
        holoRingInst.setMatrixAt(holoIdx++, dummyObj.matrix);
      }

      if (ring.hasLamps) {
        const rTop = getSurfaceRadius(Math.PI, ring.z) - 0.18;
        if (topLampInst) {
          dummyObj.position.set(0, rTop, ring.z);
          dummyObj.rotation.set(0, 0, 0);
          dummyObj.scale.set(1, 1, 1);
          dummyObj.updateMatrix();
          topLampInst.setMatrixAt(topIdx++, dummyObj.matrix);
        }
        if (ring.topGlow) {
          ring.topGlow.position.set(0, rTop - 0.65, ring.z);
        }

        const rRight = getSurfaceRadius(Math.PI * 0.5, ring.z) - 0.18;
        const rLeft = getSurfaceRadius(Math.PI * 1.5, ring.z) - 0.18;
        if (sideLampInst) {
          dummyObj.position.set(-rLeft, 0, ring.z);
          dummyObj.rotation.set(0, 0, Math.PI / 2);
          dummyObj.scale.set(0.5, 1, 0.7);
          dummyObj.updateMatrix();
          sideLampInst.setMatrixAt(sideIdx++, dummyObj.matrix);

          dummyObj.position.set(rRight, 0, ring.z);
          dummyObj.rotation.set(0, 0, Math.PI / 2);
          dummyObj.scale.set(0.5, 1, 0.7);
          dummyObj.updateMatrix();
          sideLampInst.setMatrixAt(sideIdx++, dummyObj.matrix);
        }
        if (ring.sideGlowL) ring.sideGlowL.position.set(-rLeft + 0.5, 0, ring.z);
        if (ring.sideGlowR) ring.sideGlowR.position.set(rRight - 0.5, 0, ring.z);
      }
    }

    if (topLampInst) topLampInst.instanceMatrix.needsUpdate = true;
    if (sideLampInst) sideLampInst.instanceMatrix.needsUpdate = true;
    if (holoRingInst) holoRingInst.instanceMatrix.needsUpdate = true;
  }

  function init(scene, qualityPreset) {
    sceneRef = scene;
    radialSegments = qualityPreset.radialSegments || 36;
    const env0 = TR.Environments.getByIndex(0);

    scene.background = curBg.clone();
    scene.fog = new THREE.Fog(env0.bg, 14, 178);

    worldGroup = new THREE.Group();
    scene.add(worldGroup);

    const wallTex = TR.Textures.getWallTexture(env0.textureStyle);
    const glowMap = TR.Textures.getGlowMapTexture(env0.textureStyle);
    currentTextureStyle = env0.textureStyle;

    wallMat = new THREE.MeshStandardMaterial({
      color: env0.wallTint,
      map: wallTex,
      bumpMap: wallTex,
      bumpScale: 1.8,
      emissive: env0.glow,
      emissiveMap: glowMap,
      emissiveIntensity: 1.35,
      roughness: env0.roughness,
      metalness: env0.metalness,
      transparent: true,
      opacity: 1.0,
      side: THREE.FrontSide
    });

    wallMesh = new THREE.Mesh(buildWallGeometry(), wallMat);
    wallMesh.receiveShadow = true;
    worldGroup.add(wallMesh);

    ribMat = new THREE.LineBasicMaterial({ color: env0.rib, transparent: true, opacity: 0.9 });
    const lampGeo = new THREE.BoxGeometry(1.2, 0.07, 0.65);
    topLampMat = new THREE.MeshBasicMaterial({ color: env0.topLamp });
    sideLampMat = new THREE.MeshBasicMaterial({ color: env0.sideLamp });
    holoRingMat = new THREE.MeshBasicMaterial({ color: env0.glow, transparent: true, opacity: 0.18 });
    const glowTex = TR.Textures.getGlowSpriteTexture();

    const lampRingCount = Math.ceil(RING_COUNT / 2);
    const holoCount = Math.ceil(RING_COUNT / 3);

    if (typeof THREE.InstancedMesh === 'function') {
      topLampInst = new THREE.InstancedMesh(lampGeo, topLampMat, lampRingCount);
      sideLampInst = new THREE.InstancedMesh(lampGeo, sideLampMat, lampRingCount * 2);
      holoRingInst = new THREE.InstancedMesh(new THREE.TorusGeometry(baseRadius - 0.08, 0.045, 6, 32), holoRingMat, holoCount);
      worldGroup.add(topLampInst, sideLampInst, holoRingInst);
    }

    rings = [];
    topLampSprites = [];
    sideLampSprites = [];

    for (let i = 0; i < RING_COUNT; i++) {
      const z = Z_START - 2 - i * RING_SPACING;
      const line = new THREE.Line(buildRingLineGeometry(z), ribMat);
      line.position.z = z;
      worldGroup.add(line);

      const hasLamps = i % 2 === 0;
      const hasHolo = i % 3 === 0;
      const ringObj = { z, line, hasLamps, hasHolo, topGlow: null, sideGlowL: null, sideGlowR: null };

      if (hasLamps) {
        const topGlow = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: env0.topLamp, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.42 })
        );
        topGlow.scale.set(5.0, 5.0, 1);
        worldGroup.add(topGlow);
        topLampSprites.push(topGlow);
        ringObj.topGlow = topGlow;

        const sgL = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: env0.sideLamp, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.36 })
        );
        sgL.scale.set(2.6, 2.6, 1);
        const sgR = new THREE.Sprite(
          new THREE.SpriteMaterial({ map: glowTex, color: env0.sideLamp, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.36 })
        );
        sgR.scale.set(2.6, 2.6, 1);
        worldGroup.add(sgL, sgR);
        sideLampSprites.push(sgL, sgR);
        ringObj.sideGlowL = sgL;
        ringObj.sideGlowR = sgR;
      }

      rings.push(ringObj);
    }

    syncRingTransforms(true);

    // Starfield
    const starCount = 360;
    const starPos = new Float32Array(starCount * 3);
    for (let i = 0; i < starCount; i++) {
      const ang = Math.random() * Math.PI * 2;
      const distR = 8 + Math.random() * 28;
      starPos[i * 3] = Math.cos(ang) * distR;
      starPos[i * 3 + 1] = Math.sin(ang) * distR;
      starPos[i * 3 + 2] = Z_START - Math.random() * Z_LEN;
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute('position', new THREE.BufferAttribute(starPos, 3));
    starMat = new THREE.PointsMaterial({
      map: glowTex,
      size: 0.55,
      color: 0xffffff,
      transparent: true,
      opacity: 0.25,
      blending: THREE.AdditiveBlending,
      depthWrite: false
    });
    starField = new THREE.Points(starGeo, starMat);
    worldGroup.add(starField);

    nebulaPlanes = [];
    for (let i = 0; i < 6; i++) {
      const neb = new THREE.Sprite(
        new THREE.SpriteMaterial({
          map: glowTex,
          color: i % 2 === 0 ? 0x6366f1 : 0xd946ef,
          transparent: true,
          opacity: 0.08,
          blending: THREE.AdditiveBlending,
          depthWrite: false
        })
      );
      const a = (i / 6) * Math.PI * 2;
      neb.position.set(Math.cos(a) * 16, Math.sin(a) * 16, -50 - i * 24);
      neb.scale.set(28, 28, 1);
      worldGroup.add(neb);
      nebulaPlanes.push(neb);
    }

    hemiLight = new THREE.HemisphereLight(env0.hemiSky, env0.hemiGround, 0.78);
    scene.add(hemiLight);

    headLight = new THREE.SpotLight(0xe8f0ff, 2.8, 85, 0.55, 0.7, 1);
    headLight.position.set(0, -3.6, TR.CONFIG.PLAYER_Z + 1);
    headLight.target.position.set(0, -2.5, TR.CONFIG.PLAYER_Z - 34);
    scene.add(headLight, headLight.target);

    shadowLight = new THREE.SpotLight(0xd0e0ff, 2.5, 14, 0.7, 0.6, 1);
    shadowLight.position.set(0, -baseRadius + 4.5, TR.CONFIG.PLAYER_Z + 0.5);
    shadowLight.target.position.set(0, -baseRadius, TR.CONFIG.PLAYER_Z);
    shadowLight.castShadow = !!qualityPreset.shadows;
    shadowLight.shadow.mapSize.set(1024, 1024);
    shadowLight.shadow.bias = -0.0006;
    shadowLight.shadow.camera.near = 1;
    shadowLight.shadow.camera.far = 14;
    scene.add(shadowLight, shadowLight.target);

    applyEnvironment(env0, true);
  }

  function applyQuality(preset) {
    if (shadowLight) shadowLight.castShadow = !!preset.shadows;
  }

  function setShape(nextShapeId, immediate) {
    if (immediate) {
      currentShape = nextShapeId;
      targetShape = nextShapeId;
      morphProgress = 1;
      updateWallGeometry();
      syncRingTransforms(true);
      return;
    }
    if (nextShapeId === targetShape) return;
    currentShape = morphProgress >= 0.99 ? targetShape : currentShape;
    targetShape = nextShapeId;
    morphProgress = 0;
  }

  function applyEnvironment(env, immediate) {
    tgtBg.setHex(env.bg);
    tgtWall.setHex(env.wallTint);
    tgtGlow.setHex(env.glow);
    tgtRib.setHex(env.rib);
    tgtTopLamp.setHex(env.topLamp);
    tgtSideLamp.setHex(env.sideLamp);
    tgtHemiSky.setHex(env.hemiSky);
    tgtHemiGround.setHex(env.hemiGround);
    targetWallOpacity = env.wallOpacity;
    quantumFactor = env.quantumShift ? 0.65 : 0;

    if (env.textureStyle !== currentTextureStyle) {
      currentTextureStyle = env.textureStyle;
      const wt = TR.Textures.getWallTexture(env.textureStyle);
      const gm = TR.Textures.getGlowMapTexture(env.textureStyle);
      wallMat.map = wt;
      wallMat.bumpMap = wt;
      wallMat.emissiveMap = gm;
      wallMat.roughness = env.roughness;
      wallMat.metalness = env.metalness;
      wallMat.needsUpdate = true;
    }

    if (immediate) {
      sceneRef.background.copy(tgtBg);
      sceneRef.fog.color.copy(tgtBg);
      wallMat.color.copy(tgtWall);
      wallMat.emissive.copy(tgtGlow);
      wallMat.opacity = targetWallOpacity;
      ribMat.color.copy(tgtRib);
      topLampMat.color.copy(tgtTopLamp);
      sideLampMat.color.copy(tgtSideLamp);
      holoRingMat.color.copy(tgtGlow);
      hemiLight.color.copy(tgtHemiSky);
      hemiLight.groundColor.copy(tgtHemiGround);
      topLampSprites.forEach(s => s.material.color.copy(tgtTopLamp));
      sideLampSprites.forEach(s => s.material.color.copy(tgtSideLamp));
    }
  }

  function setModifiers(opts) {
    if (opts.radiusScale != null) targetRadiusScale = opts.radiusScale;
    if (opts.twist != null) targetTwist = opts.twist;
    if (opts.collapse != null) collapseFactor = opts.collapse;
    if (opts.blackout != null) blackoutFactor = opts.blackout;
    if (opts.quantum != null) quantumFactor = Math.max(quantumFactor, opts.quantum);
  }

  function update(dt, dz, theta, elapsed, isQuantumEnv) {
    shapePhase = (shapePhase + dt * 1.6) % (Math.PI * 200);

    let needsMeshUpdate = false;
    if (morphProgress < 1) {
      morphProgress = Math.min(1, morphProgress + dt * 0.55);
      needsMeshUpdate = true;
    }

    if (Math.abs(targetRadiusScale - radiusScale) > 0.002) {
      radiusScale += (targetRadiusScale - radiusScale) * Math.min(dt * 2, 1);
      needsMeshUpdate = true;
    }

    if (Math.abs(targetTwist - twistAmount) > 0.002) {
      twistAmount += (targetTwist - twistAmount) * Math.min(dt * 1.5, 1);
      needsMeshUpdate = true;
    }

    const activeDynamicShape =
      currentShape === 'spiral' || targetShape === 'spiral' ||
      currentShape === 'twisted' || targetShape === 'twisted' ||
      quantumFactor > 0.02 || collapseFactor > 0.01;

    if (needsMeshUpdate || activeDynamicShape) {
      updateWallGeometry();
    }

    if (isQuantumEnv) {
      const hue = (elapsed * 0.08) % 1;
      tgtGlow.setHSL(hue, 0.88, 0.58);
      tgtSideLamp.setHSL((hue + 0.35) % 1, 0.85, 0.6);
    }

    const blend = Math.min(dt * 2.2, 1);
    sceneRef.background.lerp(tgtBg, blend);
    sceneRef.fog.color.lerp(tgtBg, blend);
    wallMat.color.lerp(tgtWall, blend);
    wallMat.emissive.lerp(tgtGlow, blend);
    ribMat.color.lerp(tgtRib, blend);
    topLampMat.color.lerp(tgtTopLamp, blend);
    sideLampMat.color.lerp(tgtSideLamp, blend);
    holoRingMat.color.lerp(tgtGlow, blend);
    hemiLight.color.lerp(tgtHemiSky, blend);
    hemiLight.groundColor.lerp(tgtHemiGround, blend);

    const openSpaceFactor =
      (currentShape === 'openSpace' ? 1 - morphProgress : 0) +
      (targetShape === 'openSpace' ? morphProgress : 0);
    const desiredOpacity = Math.max(0.06, targetWallOpacity * (1 - openSpaceFactor * 0.9));
    wallMat.opacity += (desiredOpacity - wallMat.opacity) * Math.min(dt * 3, 1);
    holoRingMat.opacity = openSpaceFactor > 0.3 ? 0.48 : 0.16;

    const lightMul = 1 - blackoutFactor * 0.82;
    hemiLight.intensity += (0.78 * lightMul - hemiLight.intensity) * Math.min(dt * 4, 1);
    wallMat.emissiveIntensity += ((1.35 * (1 - blackoutFactor * 0.65)) - wallMat.emissiveIntensity) * Math.min(dt * 4, 1);
    headLight.intensity += ((2.8 + blackoutFactor * 3.0) - headLight.intensity) * Math.min(dt * 4, 1);

    for (let i = 0; i < topLampSprites.length; i++) {
      topLampSprites[i].material.color.lerp(tgtTopLamp, blend);
      topLampSprites[i].material.opacity = 0.42 * lightMul;
    }
    for (let i = 0; i < sideLampSprites.length; i++) {
      sideLampSprites[i].material.color.lerp(tgtSideLamp, blend);
      sideLampSprites[i].material.opacity = 0.36 * lightMul;
    }

    // Wrap UV offsets modulo 1.0 to avoid floating-point jitter over long endless runs
    const uvStep = dz / (Z_LEN / 36);
    if (wallMat.map) {
      wallMat.map.offset.y = ((wallMat.map.offset.y - uvStep) % 1 + 1) % 1;
    }
    if (wallMat.emissiveMap) {
      wallMat.emissiveMap.offset.y = ((wallMat.emissiveMap.offset.y - uvStep) % 1 + 1) % 1;
    }

    // Seamless ring recycling using while-loop to survive any dt spike
    for (let i = 0; i < rings.length; i++) {
      rings[i].z += dz;
      while (rings[i].z > Z_START) {
        rings[i].z -= TOTAL_RING_LEN;
      }
    }
    syncRingTransforms(needsMeshUpdate || activeDynamicShape);

    if (starField) {
      const sp = starField.geometry.attributes.position;
      for (let i = 0; i < sp.count; i++) {
        sp.array[i * 3 + 2] += dz * 0.45;
        while (sp.array[i * 3 + 2] > Z_START) sp.array[i * 3 + 2] -= Z_LEN;
      }
      sp.needsUpdate = true;
      starMat.opacity += (((openSpaceFactor > 0.3 || targetWallOpacity < 0.6) ? 0.9 : 0.22) - starMat.opacity) * Math.min(dt * 3, 1);
    }

    for (let i = 0; i < nebulaPlanes.length; i++) {
      nebulaPlanes[i].position.z += dz * 0.25;
      while (nebulaPlanes[i].position.z > Z_START) nebulaPlanes[i].position.z -= 160;
      nebulaPlanes[i].material.opacity = (openSpaceFactor > 0.3 || targetWallOpacity < 0.6) ? 0.22 : 0.05;
    }

    worldGroup.rotation.z = -theta;
  }

  function reset() {
    currentShape = 'circle';
    targetShape = 'circle';
    morphProgress = 1;
    shapePhase = 0;
    radiusScale = 1.0;
    targetRadiusScale = 1.0;
    twistAmount = 0;
    targetTwist = 0;
    collapseFactor = 0;
    blackoutFactor = 0;
    quantumFactor = 0;
    for (let i = 0; i < rings.length; i++) {
      rings[i].z = Z_START - 2 - i * RING_SPACING;
    }
    applyEnvironment(TR.Environments.getByIndex(0), true);
    updateWallGeometry();
    syncRingTransforms(true);
  }

  return {
    SHAPES,
    Z_START,
    Z_END,
    init,
    applyQuality,
    setShape,
    applyEnvironment,
    setModifiers,
    getSurfaceRadius,
    update,
    reset,
    getWorld: () => worldGroup,
    getCurrentShapeName: () => {
      const found = SHAPES.find(s => s.id === targetShape);
      return found ? found.name : 'Circular Tunnel';
    },
    getCurrentShapeId: () => targetShape
  };
})();
