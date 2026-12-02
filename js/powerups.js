window.TR = window.TR || {};

TR.PowerUps = (function () {
  const TYPES = {
    shield:      { id: 'shield',      name: 'Shield',       color: 0x38bdf8, hex: '#38bdf8', duration: 14, weight: 20, icon: '🛡️' },
    nitro:       { id: 'nitro',       name: 'Nitro Boost',  color: 0xff6b35, hex: '#ff6b35', duration: 6,  weight: 18, icon: '🔥' },
    magnet:      { id: 'magnet',      name: 'Magnet',       color: 0xfacc15, hex: '#facc15', duration: 10, weight: 20, icon: '🧲' },
    slowmo:      { id: 'slowmo',      name: 'Slow Motion',  color: 0xa78bfa, hex: '#a78bfa', duration: 7,  weight: 14, icon: '⏱️' },
    phase:       { id: 'phase',       name: 'Phase Shift',  color: 0x22d3ee, hex: '#22d3ee', duration: 7,  weight: 14, icon: '👻' },
    doubleScore: { id: 'doubleScore', name: 'Double Score', color: 0x34d399, hex: '#34d399', duration: 10, weight: 16, icon: '✖️2' },
    repair:      { id: 'repair',      name: 'Repair Kit',   color: 0xf43f5e, hex: '#f43f5e', duration: 0,  weight: 12, icon: '➕' }
  };

  let worldRef = null;
  let pickups = [];
  const pool = {};
  let sharedGeo = null;
  let sharedMats = null;

  let active = {};
  let shieldCharges = 0;
  let spawnCooldown = 5;

  // Rechargeable tactical special ability (activated via Action Button or 'E')
  let abilityCharge = 1.0; // 0..1 (ready at 1.0)
  const ABILITY_RECHARGE_RATE = 1 / 20; // 20 seconds full recharge

  function initShared() {
    if (sharedGeo) return;
    sharedGeo = {
      core: new THREE.IcosahedronGeometry(0.42, 0),
      ring: new THREE.TorusGeometry(0.62, 0.04, 8, 24)
    };
    sharedMats = {};
    const glowTex = TR.Textures.getGlowSpriteTexture();
    Object.values(TYPES).forEach(t => {
      sharedMats[t.id] = {
        core: new THREE.MeshStandardMaterial({
          color: t.color,
          emissive: t.color,
          emissiveIntensity: 0.9,
          metalness: 0.3,
          roughness: 0.2
        }),
        ring: new THREE.MeshBasicMaterial({ color: t.color, transparent: true, opacity: 0.85 }),
        glow: new THREE.SpriteMaterial({
          map: glowTex,
          color: t.color,
          blending: THREE.AdditiveBlending,
          transparent: true,
          depthWrite: false,
          opacity: 0.95
        })
      };
      pool[t.id] = [];
    });
  }

  function init(world) {
    worldRef = world;
    initShared();
  }

  function wrapAngle(a) {
    a = (a + Math.PI) % (Math.PI * 2);
    if (a < 0) a += Math.PI * 2;
    return a - Math.PI;
  }

  function pickType(allowRepair) {
    const entries = Object.values(TYPES).filter(t => allowRepair || t.id !== 'repair');
    const total = entries.reduce((sum, t) => sum + t.weight, 0);
    let r = Math.random() * total;
    for (const t of entries) {
      r -= t.weight;
      if (r <= 0) return t;
    }
    return entries[0];
  }

  function releasePickup(p) {
    p.active = false;
    if (worldRef) worldRef.remove(p.group);
    if (pool[p.type.id] && pool[p.type.id].length < 8) {
      pool[p.type.id].push(p);
    }
  }

  function trySpawn(z, allowRepair) {
    if (spawnCooldown > 0 || pickups.length >= 2) return;
    const type = pickType(allowRepair);
    const angle = Math.random() * Math.PI * 2;

    let p = pool[type.id].pop();
    if (!p) {
      const m = sharedMats[type.id];
      const group = new THREE.Group();
      const core = new THREE.Mesh(sharedGeo.core, m.core);
      const ring = new THREE.Mesh(sharedGeo.ring, m.ring);
      const glow = new THREE.Sprite(m.glow);
      glow.scale.set(2.5, 2.5, 1);
      group.add(core, ring, glow);
      p = { group, core, ring, type };
    }

    p.active = true;
    p.angle = angle;
    p.z = z;
    p.prevZ = z;

    const surfR = TR.Tunnel.getSurfaceRadius(angle, z);
    const r = Math.max(1.2, surfR - 1.35);
    p.group.position.set(r * Math.sin(angle), -r * Math.cos(angle), z);
    p.group.rotation.z = angle;

    worldRef.add(p.group);
    pickups.push(p);
    spawnCooldown = 8.5 + Math.random() * 5.5;
  }

  function activate(typeId, customDuration) {
    const t = TYPES[typeId];
    if (!t) return null;
    if (typeId === 'shield') {
      shieldCharges = 1;
      active.shield = customDuration || t.duration;
    } else if (typeId === 'repair') {
      return { type: t, repaired: true };
    } else {
      active[typeId] = Math.max(active[typeId] || 0, customDuration || t.duration);
    }
    return { type: t, repaired: false };
  }

  function triggerSpecialAbility() {
    if (abilityCharge < 1.0) return false;
    abilityCharge = 0;
    // Grants a 3.5s Phase Shift + short Nitro pulse!
    activate('phase', 3.5);
    activate('nitro', 3.5);
    return true;
  }

  function addAbilityCharge(amount) {
    abilityCharge = Math.min(1.0, abilityCharge + amount);
  }

  function consumeShield() {
    if (shieldCharges > 0 || active.shield > 0) {
      shieldCharges = 0;
      delete active.shield;
      return true;
    }
    return false;
  }

  function update(dt, dz, theta, isDead) {
    spawnCooldown = Math.max(0, spawnCooldown - dt);
    if (!isDead && abilityCharge < 1.0) {
      abilityCharge = Math.min(1.0, abilityCharge + ABILITY_RECHARGE_RATE * dt);
    }

    const collected = [];

    for (const key of Object.keys(active)) {
      active[key] -= dt;
      if (active[key] <= 0) {
        delete active[key];
        if (key === 'shield') shieldCharges = 0;
      }
    }

    const playerZ = TR.CONFIG.PLAYER_Z;

    for (let i = pickups.length - 1; i >= 0; i--) {
      const p = pickups[i];
      if (!p.active) {
        pickups.splice(i, 1);
        continue;
      }
      p.prevZ = p.z;
      p.z += dz;

      const surfR = TR.Tunnel.getSurfaceRadius(p.angle, p.z);
      const r = Math.max(1.2, surfR - 1.35);
      p.group.position.set(r * Math.sin(p.angle), -r * Math.cos(p.angle), p.z);
      p.group.rotation.z = p.angle;
      p.core.rotation.y += dt * 3;
      p.ring.rotation.x += dt * 2.5;
      p.ring.rotation.y += dt * 1.8;

      const minZ = Math.min(p.prevZ, p.z) - 0.65;
      const maxZ = Math.max(p.prevZ, p.z) + 0.65;
      const zOverlap = maxZ >= (playerZ - 0.6) && minZ <= (playerZ + 0.6);

      if (!isDead && zOverlap && Math.abs(wrapAngle(p.angle - theta)) < 0.44) {
        const res = activate(p.type.id);
        if (res) collected.push(res);
        releasePickup(p);
        pickups.splice(i, 1);
        continue;
      }

      if (p.z > TR.Tunnel.Z_START) {
        releasePickup(p);
        pickups.splice(i, 1);
      }
    }

    return collected;
  }

  function getActiveList() {
    return Object.keys(active).map(k => ({
      id: k,
      type: TYPES[k],
      remaining: active[k],
      max: TYPES[k].duration
    }));
  }

  function getScoreMultiplier() {
    let m = 1;
    if (active.nitro > 0) m *= 2;
    if (active.doubleScore > 0) m *= 2;
    return m;
  }

  function reset() {
    for (let i = pickups.length - 1; i >= 0; i--) {
      releasePickup(pickups[i]);
    }
    pickups = [];
    active = {};
    shieldCharges = 0;
    spawnCooldown = 4;
    abilityCharge = 1.0;
  }

  return {
    TYPES,
    init,
    trySpawn,
    activate,
    triggerSpecialAbility,
    addAbilityCharge,
    getAbilityCharge: () => abilityCharge,
    consumeShield,
    update,
    getActiveList,
    getScoreMultiplier,
    has: id => (active[id] || 0) > 0,
    hasAnyActive: () => Object.keys(active).length > 0,
    reset
  };
})();
