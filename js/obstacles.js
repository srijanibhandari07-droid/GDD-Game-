window.TR = window.TR || {};

TR.Obstacles = (function () {
  let worldRef = null;
  let items = [];
  let nextId = 1;

  const pools = {
    crystal: [],
    barrier: [],
    moving: [],
    laser: [],
    energyWall: [],
    holoBarrier: [],
    mine: [],
    blade: [],
    door: [],
    rotating: [],
    movingGap: [],
    meteor: []
  };

  let shared = null;

  function initShared() {
    if (shared) return;
    const hzTex = TR.Textures.getHazardTexture();
    const enTex = TR.Textures.getEnergyTexture();
    const glowTex = TR.Textures.getGlowSpriteTexture();

    shared = {
      glowTex,
      hazMat: new THREE.MeshStandardMaterial({ map: hzTex, metalness: 0.45, roughness: 0.48 }),
      darkMat: new THREE.MeshStandardMaterial({ color: 0x1a1e30, metalness: 0.65, roughness: 0.4 }),
      crystalMat: new THREE.MeshStandardMaterial({ color: 0xffc233, emissive: 0xff9a00, emissiveIntensity: 0.95, metalness: 0.2, roughness: 0.12 }),
      crystalGeo: new THREE.OctahedronGeometry(0.35),
      unitBoxGeo: new THREE.BoxGeometry(1, 1.5, 1.2),
      unitBaseGeo: new THREE.BoxGeometry(1, 0.16, 1.4),
      poleGeo: new THREE.CylinderGeometry(0.06, 0.06, 0.32, 8),
      beaconGeo: new THREE.SphereGeometry(0.13, 8, 8),
      pylonGeo: new THREE.BoxGeometry(0.26, 1.7, 0.38),
      beamGeo: new THREE.CylinderGeometry(0.055, 0.055, 2.4, 8),
      planeWallGeo: new THREE.PlaneGeometry(2.4, 1.7),
      doorLeafGeo: new THREE.BoxGeometry(2.0, 1.6, 0.9),
      ringSegGeo: new THREE.BoxGeometry(1.75, 1.45, 0.95),
      hubGeo: new THREE.CylinderGeometry(0.2, 0.2, 0.4, 12),
      bladeBarGeo: new THREE.BoxGeometry(1.75, 0.14, 0.18),
      mineGeo: new THREE.IcosahedronGeometry(0.45, 0),
      meteorGeo: new THREE.DodecahedronGeometry(0.55, 0),
      warnRingGeo: new THREE.RingGeometry(0.45, 0.58, 18),
      laserMat: new THREE.MeshBasicMaterial({ color: 0xff2a55, transparent: true, opacity: 0.88 }),
      energyMat: new THREE.MeshBasicMaterial({ map: enTex, color: 0x38bdf8, transparent: true, opacity: 0.58, side: THREE.DoubleSide }),
      holoMat: new THREE.MeshBasicMaterial({ map: enTex, color: 0xd946ef, transparent: true, opacity: 0.62, side: THREE.DoubleSide }),
      mineMat: new THREE.MeshStandardMaterial({ color: 0x2a1824, emissive: 0xff2244, emissiveIntensity: 0.6, metalness: 0.7, roughness: 0.3 }),
      mineRingMat: new THREE.MeshBasicMaterial({ color: 0xff3355, side: THREE.DoubleSide }),
      bladeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, emissive: 0xff3355, emissiveIntensity: 0.35, metalness: 0.85, roughness: 0.2 }),
      meteorMat: new THREE.MeshStandardMaterial({ color: 0x5c3a28, emissive: 0xff5722, emissiveIntensity: 0.45, roughness: 0.85, metalness: 0.15 }),
      beaconMat: new THREE.MeshBasicMaterial({ color: 0xff3355 })
    };
  }

  function makeGlow(color, size, opacity) {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: shared.glowTex,
        color,
        blending: THREE.AdditiveBlending,
        transparent: true,
        depthWrite: false,
        opacity: opacity == null ? 0.9 : opacity
      })
    );
    s.scale.set(size, size, 1);
    return s;
  }

  function wrapAngle(a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }

  function init(world) {
    worldRef = world;
    initShared();
  }

  function releaseItem(item) {
    item.active = false;
    item.alreadyHit = false;
    if (worldRef) worldRef.remove(item.group);
    const pool = pools[item.poolKey];
    if (pool && pool.length < 48) {
      pool.push(item);
    }
  }

  function resetCommon(item, kind, poolKey, angle, z) {
    item.id = item.id || nextId++;
    item.kind = kind;
    item.poolKey = poolKey;
    item.active = true;
    item.alreadyHit = false;
    item.dodged = false;
    item.angle = angle;
    item.baseAngle = angle;
    item.z = z;
    item.prevZ = z;
  }

  function acquireCrystal(angle, z, radiusOffset) {
    let item = pools.crystal.pop();
    if (!item) {
      const group = new THREE.Group();
      const mesh = new THREE.Mesh(shared.crystalGeo, shared.crystalMat);
      mesh.scale.set(0.85, 1.4, 0.85);
      group.add(mesh);
      group.add(makeGlow(0xffb020, 2.1, 0.8));
      item = { group, mesh };
    }
    resetCommon(item, 'crystal', 'crystal', angle, z);
    item.radiusOffset = radiusOffset || 1.25;
    item.zHalf = 0.55;
    item.halfAngle = 0.34;
    item.radialMin = 0.4;
    item.radialMax = 2.2;
    item.phaseEligible = false;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireBarrier(angle, z, width, moving) {
    const key = moving ? 'moving' : 'barrier';
    let item = pools[key].pop();
    if (!item) {
      const group = new THREE.Group();
      const box = new THREE.Mesh(shared.unitBoxGeo, shared.hazMat);
      group.add(box);
      const base = new THREE.Mesh(shared.unitBaseGeo, shared.darkMat);
      base.position.y = -0.7;
      group.add(base);
      const pole = new THREE.Mesh(shared.poleGeo, shared.darkMat);
      pole.position.y = 0.9;
      group.add(pole);
      const bc = new THREE.Mesh(shared.beaconGeo, shared.beaconMat);
      bc.position.y = 1.12;
      group.add(bc);
      const bs = makeGlow(0xff2a4a, 1.7, 1);
      bs.position.y = 1.12;
      group.add(bs);
      item = { group, box, base, bs };
    }
    resetCommon(item, key, key, angle, z);
    item.box.scale.x = width;
    item.base.scale.x = width + 0.3;
    item.width = width;
    item.radiusOffset = 0.75;
    item.zHalf = 0.6;
    item.halfAngle = width / 2 / TR.CONFIG.TUNNEL_RADIUS;
    item.radialMin = 0.0;
    item.radialMax = 1.5;
    item.moveSpeed = moving ? (1.35 + Math.random() * 0.9) : 0;
    item.moveAmp = moving ? 0.5 : 0;
    item.phaseOffset = Math.random() * Math.PI * 2;
    item.phaseEligible = !!moving;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireLaserGate(angle, z) {
    let item = pools.laser.pop();
    if (!item) {
      const group = new THREE.Group();
      const w = 2.4;
      for (const sd of [-1, 1]) {
        const pylon = new THREE.Mesh(shared.pylonGeo, shared.darkMat);
        pylon.position.set(sd * (w * 0.5), 0.1, 0);
        group.add(pylon);
        const tip = makeGlow(0xff2a55, 1.4, 0.95);
        tip.position.set(sd * (w * 0.5), 0.95, 0);
        group.add(tip);
      }
      const beam1 = new THREE.Mesh(shared.beamGeo, shared.laserMat);
      beam1.rotation.z = Math.PI / 2;
      beam1.position.y = 0.1;
      group.add(beam1);

      const beam2 = new THREE.Mesh(shared.beamGeo, shared.laserMat);
      beam2.rotation.z = Math.PI / 2;
      beam2.position.y = 0.65;
      group.add(beam2);
      item = { group };
    }
    resetCommon(item, 'laser', 'laser', angle, z);
    item.width = 2.4;
    item.radiusOffset = 0.78;
    item.zHalf = 0.25;
    item.halfAngle = 2.4 / 2 / TR.CONFIG.TUNNEL_RADIUS;
    item.radialMin = 0.0;
    item.radialMax = 1.75;
    item.phaseEligible = true;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireEnergyWall(angle, z, isHolo) {
    const key = isHolo ? 'holoBarrier' : 'energyWall';
    let item = pools[key].pop();
    if (!item) {
      const group = new THREE.Group();
      const mat = (isHolo ? shared.holoMat : shared.energyMat).clone();
      const wall = new THREE.Mesh(shared.planeWallGeo, mat);
      wall.position.y = 0.15;
      group.add(wall);
      const frame = new THREE.Mesh(shared.unitBaseGeo, shared.darkMat);
      frame.scale.x = 2.6;
      frame.position.y = -0.68;
      group.add(frame);
      const bs = makeGlow(isHolo ? 0xd946ef : 0x38bdf8, 2.0, 0.9);
      bs.position.y = 1.05;
      group.add(bs);
      item = { group, wallMat: mat, bs };
    }
    resetCommon(item, key, key, angle, z);
    item.width = 2.4;
    item.radiusOffset = 0.78;
    item.zHalf = 0.22;
    item.halfAngle = 2.4 / 2 / TR.CONFIG.TUNNEL_RADIUS;
    item.radialMin = 0.0;
    item.radialMax = 1.75;
    item.phaseOffset = Math.random() * Math.PI * 2;
    item.phaseEligible = true;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireMine(angle, z) {
    let item = pools.mine.pop();
    if (!item) {
      const group = new THREE.Group();
      const core = new THREE.Mesh(shared.mineGeo, shared.mineMat);
      group.add(core);
      const ring = new THREE.Mesh(shared.warnRingGeo, shared.mineRingMat);
      group.add(ring);
      const bs = makeGlow(0xff2244, 2.0, 0.85);
      group.add(bs);
      item = { group, core, ring, bs };
    }
    resetCommon(item, 'mine', 'mine', angle, z);
    item.radiusOffset = 1.15;
    item.zHalf = 0.45;
    item.halfAngle = 0.14;
    item.radialMin = 0.55;
    item.radialMax = 1.75;
    item.phaseOffset = Math.random() * Math.PI * 2;
    item.phaseEligible = false;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireSpinningBlade(angle, z) {
    let item = pools.blade.pop();
    if (!item) {
      const group = new THREE.Group();
      const hub = new THREE.Mesh(shared.hubGeo, shared.darkMat);
      hub.rotation.x = Math.PI / 2;
      group.add(hub);
      const spinner = new THREE.Group();
      const b1 = new THREE.Mesh(shared.bladeBarGeo, shared.bladeMat);
      const b2 = new THREE.Mesh(shared.bladeBarGeo, shared.bladeMat);
      b2.rotation.z = Math.PI / 2;
      spinner.add(b1, b2);
      group.add(spinner);
      group.add(makeGlow(0xff3355, 1.8, 0.8));
      item = { group, spinner };
    }
    resetCommon(item, 'blade', 'blade', angle, z);
    item.radiusOffset = 0.9;
    item.zHalf = 0.25;
    item.halfAngle = 0.2;
    item.radialMin = 0.0;
    item.radialMax = 1.8;
    item.phaseEligible = false;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireClosingDoor(safeAngle, z) {
    let item = pools.door.pop();
    if (!item) {
      const group = new THREE.Group();
      const leafL = new THREE.Mesh(shared.doorLeafGeo, shared.hazMat);
      const leafR = new THREE.Mesh(shared.doorLeafGeo, shared.hazMat);
      group.add(leafL, leafR);
      const bs = makeGlow(0xff9f1c, 1.8, 0.9);
      bs.position.y = 0.95;
      group.add(bs);
      item = { group, leafL, leafR, bs };
    }
    resetCommon(item, 'door', 'door', safeAngle, z);
    item.radiusOffset = 0.82;
    item.zHalf = 0.45;
    item.gapHalfAngle = 0.56;
    item.radialMin = 0.0;
    item.radialMax = 1.7;
    item.phaseOffset = Math.random() * Math.PI * 2;
    item.phaseEligible = true;
    syncDoorLeaves(item, 0.5);
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function syncDoorLeaves(item, closeFactor) {
    // Visual inner edges align precisely with +/- gapHalfAngle on tunnel arc
    item.gapHalfAngle = 0.44 + (1 - closeFactor) * 0.26;
    const surfR = TR.Tunnel.getSurfaceRadius(item.angle, item.z) - item.radiusOffset;
    const halfGapChord = surfR * Math.sin(item.gapHalfAngle);
    const leafHalfWidth = 1.0; // shared.doorLeafGeo width is 2.0
    const offset = halfGapChord + leafHalfWidth;
    item.leafL.position.x = -offset;
    item.leafR.position.x = offset;
  }

  function acquireRingGate(safeAngle, z, isRotating) {
    const key = isRotating ? 'rotating' : 'movingGap';
    let item = pools[key].pop();
    if (!item) {
      const group = new THREE.Group();
      const localAngles = [1.05, 2.15, -2.15, -1.05];
      const segMeshes = localAngles.map(localA => {
        const seg = new THREE.Mesh(shared.ringSegGeo, shared.hazMat);
        group.add(seg);
        return { seg, localA };
      });
      item = { group, segMeshes };
    }
    resetCommon(item, key, key, safeAngle, z);
    item.radiusOffset = 0.8;
    item.zHalf = 0.48;
    item.gapHalfAngle = 0.72; // Inner visual edge is at ~1.05 - 0.18 = 0.87 rad (generous safe margin!)
    item.radialMin = 0.0;
    item.radialMax = 1.7;
    item.rotSpeed = isRotating ? (Math.random() < 0.5 ? 0.6 : -0.6) : 0;
    item.moveAmp = isRotating ? 0 : 0.65;
    item.phaseOffset = Math.random() * Math.PI * 2;
    item.phaseEligible = false;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function acquireMeteor(angle, z) {
    let item = pools.meteor.pop();
    if (!item) {
      const group = new THREE.Group();
      const rock = new THREE.Mesh(shared.meteorGeo, shared.meteorMat);
      group.add(rock);
      const glow = makeGlow(0xff6b35, 2.3, 0.85);
      group.add(glow);
      item = { group, rock, glow };
    }
    resetCommon(item, 'meteor', 'meteor', angle, z);
    item.radiusOffset = 1.05;
    item.zHalf = 0.5;
    item.halfAngle = 0.16;
    item.radialMin = 0.45;
    item.radialMax = 1.75;
    item.extraSpeed = 7 + Math.random() * 5;
    item.phaseEligible = false;
    positionOnTunnel(item);
    worldRef.add(item.group);
    items.push(item);
    return item;
  }

  function positionOnTunnel(item) {
    if (item.kind === 'rotating' || item.kind === 'movingGap') {
      item.group.position.set(0, 0, item.z);
      item.group.rotation.z = item.angle;
      for (let i = 0; i < item.segMeshes.length; i++) {
        const sm = item.segMeshes[i];
        const r = Math.max(1.4, TR.Tunnel.getSurfaceRadius(item.angle + sm.localA, item.z) - item.radiusOffset);
        sm.seg.position.set(r * Math.sin(sm.localA), -r * Math.cos(sm.localA), 0);
        sm.seg.rotation.z = sm.localA;
      }
      return;
    }
    const surfR = TR.Tunnel.getSurfaceRadius(item.angle, item.z);
    const r = Math.max(1.2, surfR - item.radiusOffset);
    item.group.position.set(r * Math.sin(item.angle), -r * Math.cos(item.angle), item.z);
    item.group.rotation.z = item.angle;
  }

  function spawnRow(z, ctx) {
    const diff = ctx.diff;
    const mode = ctx.mode;
    const hazardScale = diff.spawnDensity * mode.hazardMult;

    const safeAngle = Math.random() * Math.PI * 2;
    const safeClearance = 0.78;

    if (ctx.crystalStorm) {
      for (let c = 0; c < 3; c++) {
        acquireCrystal(safeAngle + (c - 1) * 0.45, z - c * 2.5, 1.25);
      }
      if (Math.random() < 0.35 * hazardScale) {
        acquireBarrier(safeAngle + Math.PI, z, 1.6, false);
      }
      return;
    }

    const roll = Math.random();
    const allowComplex = ctx.level >= 2 || mode.id === 'hyperdrive';
    const isSpace = ctx.env.id === 'cosmic' || TR.Tunnel.getCurrentShapeId() === 'openSpace';

    if (isSpace && roll < 0.28 && mode.id !== 'zen') {
      const meteorCount = Math.min(3, Math.max(1, Math.round(2 * hazardScale)));
      for (let m = 0; m < meteorCount; m++) {
        const a = safeAngle + Math.PI * 0.5 + m * 1.1;
        if (Math.abs(wrapAngle(a - safeAngle)) > safeClearance) {
          acquireMeteor(a, z - m * 3);
        }
      }
    } else if (allowComplex && roll < 0.18 && mode.id !== 'zen') {
      acquireRingGate(safeAngle, z, Math.random() < 0.55);
    } else if (allowComplex && roll < 0.30 && mode.id !== 'zen') {
      acquireClosingDoor(safeAngle, z);
    } else {
      const baseCount = mode.id === 'zen' ? (Math.random() < 0.25 ? 1 : 0) :
        1 + (Math.random() < Math.min(0.24 + ctx.distance / 900, 0.82) * hazardScale ? 1 : 0) +
            (Math.random() < Math.min(ctx.distance / 1800, 0.45) * hazardScale ? 1 : 0);

      const used = [];
      for (let k = 0; k < baseCount; k++) {
        let a = 0;
        let tries = 0;
        let valid = false;
        while (tries < 14) {
          a = Math.random() * Math.PI * 2;
          tries++;
          if (Math.abs(wrapAngle(a - safeAngle)) < safeClearance) continue;
          if (used.some(u => Math.abs(wrapAngle(a - u)) < 1.15)) continue;
          valid = true;
          break;
        }
        if (!valid) continue;
        used.push(a);

        const typeRoll = Math.random();
        if (ctx.level >= 2 && typeRoll < 0.16) {
          acquireLaserGate(a, z);
        } else if (ctx.level >= 2 && typeRoll < 0.30) {
          acquireEnergyWall(a, z, Math.random() < 0.5);
        } else if (ctx.level >= 2 && typeRoll < 0.44) {
          acquireMine(a, z);
        } else if (ctx.level >= 3 && typeRoll < 0.56) {
          acquireSpinningBlade(a, z);
        } else {
          const isMoving = Math.random() < diff.movingChance * 0.45 && ctx.level >= 2;
          acquireBarrier(a, z, 1.45 + Math.random() * 1.4, isMoving);
        }
      }
    }

    const crystalChance = Math.min(0.95, 0.62 * mode.crystalMult);
    if (Math.random() < crystalChance) {
      const crystalCount = mode.id === 'crystalRush' ? 2 : 1;
      for (let c = 0; c < crystalCount; c++) {
        acquireCrystal(safeAngle + (Math.random() - 0.5) * 0.85, z - TR.CONFIG.RING_SPACING * (0.6 + c * 0.7), 1.25);
      }
    }
  }

  function sweptOverlapZ(prevZ, currZ, zHalf, playerZ, playerHalfZ) {
    const minZ = Math.min(prevZ, currZ) - zHalf;
    const maxZ = Math.max(prevZ, currZ) + zHalf;
    return maxZ >= (playerZ - playerHalfZ) && minZ <= (playerZ + playerHalfZ);
  }

  function update(dt, dz, theta, elapsed, playerState) {
    // playerState: { hasMagnet, hasPhase, isDead, playerClearance }
    const results = {
      crystalsCollected: 0,
      dodgedCount: 0,
      hitItem: null,
      hitDiagnostic: null
    };

    const playerZ = TR.CONFIG.PLAYER_Z;
    const playerHalfZ = 0.52;
    const playerHalfAngle = 0.085;
    const playerClearance = playerState.playerClearance != null ? playerState.playerClearance : 0.88;
    const playerRadialHalf = 0.28;

    for (let i = items.length - 1; i >= 0; i--) {
      const item = items[i];
      if (!item.active) {
        items.splice(i, 1);
        continue;
      }

      item.prevZ = item.z;
      const forwardMove = item.kind === 'meteor' ? dz + item.extraSpeed * dt : dz;
      item.z += forwardMove;

      if (item.kind === 'crystal') {
        item.mesh.rotation.y += dt * 3.2;
        if (playerState.hasMagnet && item.z > -42 && item.z < 2) {
          const diffA = wrapAngle(theta - item.angle);
          item.angle += diffA * Math.min(dt * 8.0, 1);
          item.z += Math.sign(playerZ - item.z) * dt * 8;
        }
      } else if (item.kind === 'moving') {
        item.angle = item.baseAngle + Math.sin(elapsed * item.moveSpeed + item.phaseOffset) * item.moveAmp;
      } else if (item.kind === 'mine') {
        item.core.rotation.x += dt * 2.2;
        item.core.rotation.y += dt * 2.7;
        item.ring.scale.setScalar(1 + 0.18 * Math.sin(elapsed * 8 + item.phaseOffset));
      } else if (item.kind === 'blade') {
        item.spinner.rotation.z += dt * 5.2;
      } else if (item.kind === 'meteor') {
        item.rock.rotation.x += dt * 3;
        item.rock.rotation.y += dt * 2.4;
      } else if (item.kind === 'holoBarrier') {
        item.wallMat.opacity = 0.35 + 0.45 * Math.abs(Math.sin(elapsed * 3.5 + item.phaseOffset));
      } else if (item.kind === 'door') {
        const closeFactor = 0.5 + 0.5 * Math.sin(elapsed * 2.8 + item.phaseOffset);
        syncDoorLeaves(item, closeFactor);
      } else if (item.kind === 'rotating') {
        item.angle += item.rotSpeed * dt;
      } else if (item.kind === 'movingGap') {
        item.angle = item.baseAngle + Math.sin(elapsed * 1.4 + item.phaseOffset) * item.moveAmp;
      }

      if (item.bs) {
        item.bs.material.opacity = 0.48 + 0.52 * Math.abs(Math.sin(elapsed * 6 + item.angle));
      }

      positionOnTunnel(item);

      // Swept Z + exact angular + radial bounds collision check
      if (!playerState.isDead && !item.alreadyHit &&
          Number.isFinite(item.z) && Number.isFinite(item.angle) && Number.isFinite(theta)) {

        const zHit = sweptOverlapZ(item.prevZ, item.z, item.zHalf, playerZ, playerHalfZ);
        if (zHit) {
          const distA = Math.abs(wrapAngle(item.angle - theta));

          if (item.kind === 'crystal') {
            const pickupAngle = playerState.hasMagnet ? 0.58 : item.halfAngle + playerHalfAngle;
            if (distA < pickupAngle) {
              results.crystalsCollected++;
              releaseItem(item);
              items.splice(i, 1);
              continue;
            }
          } else {
            const radialHit =
              (playerClearance + playerRadialHalf) >= item.radialMin &&
              (playerClearance - playerRadialHalf) <= item.radialMax;

            let angularHit = false;
            if (item.kind === 'rotating' || item.kind === 'movingGap' || item.kind === 'door') {
              angularHit = distA > item.gapHalfAngle;
            } else {
              angularHit = distA < (item.halfAngle + playerHalfAngle);
            }

            if (radialHit && angularHit) {
              const canPhase = playerState.hasPhase && item.phaseEligible;
              if (!canPhase) {
                item.alreadyHit = true;
                results.hitItem = item;
                results.hitDiagnostic = {
                  id: item.id,
                  kind: item.kind,
                  itemZ: Number(item.z.toFixed(3)),
                  prevZ: Number(item.prevZ.toFixed(3)),
                  itemAngle: Number(wrapAngle(item.angle).toFixed(3)),
                  playerTheta: Number(wrapAngle(theta).toFixed(3)),
                  distA: Number(distA.toFixed(3)),
                  halfAngle: Number((item.halfAngle || item.gapHalfAngle || 0).toFixed(3)),
                  playerClearance: Number(playerClearance.toFixed(3))
                };
              }
            }
          }
        }
      }

      if (!item.dodged && item.kind !== 'crystal' && item.z > playerZ + 1.5 && !item.alreadyHit) {
        item.dodged = true;
        results.dodgedCount++;
      }

      if (item.z > TR.Tunnel.Z_START) {
        releaseItem(item);
        items.splice(i, 1);
      }
    }

    return results;
  }

  function clearAll() {
    for (let i = items.length - 1; i >= 0; i--) {
      releaseItem(items[i]);
    }
    items = [];
  }

  function getActiveItems() {
    return items;
  }

  return {
    init,
    spawnRow,
    update,
    clearAll,
    getActiveItems,
    getActiveCount: () => items.length,
    wrapAngle
  };
})();
