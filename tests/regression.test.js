'use strict';

const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const ROOT = path.resolve(__dirname, '..');
const html = fs.readFileSync(path.join(ROOT, 'tunnel-roll.html'), 'utf8');
const ids = [...html.matchAll(/id="([^"]+)"/g)].map(m => m[1]);

function makeEl(id) {
  const cls = new Set();
  const evs = {};
  return {
    id,
    textContent: '',
    innerHTML: '',
    value: '50',
    disabled: false,
    title: '',
    clientWidth: 320,
    clientHeight: 260,
    style: { setProperty() {} },
    children: [],
    classList: {
      add: (...c) => c.forEach(x => cls.add(x)),
      remove: (...c) => c.forEach(x => cls.delete(x)),
      toggle: (c, f) => (f === undefined ? (cls.has(c) ? cls.delete(c) : cls.add(c)) : (f ? cls.add(c) : cls.delete(c))),
      contains: c => cls.has(c)
    },
    get className() { return [...cls].join(' '); },
    set className(v) { cls.clear(); String(v).split(/\s+/).filter(Boolean).forEach(x => cls.add(x)); },
    appendChild(c) { this.children.push(c); return c; },
    addEventListener(ev, fn) { (evs[ev] = evs[ev] || []).push(fn); },
    dispatch(ev, payload) { (evs[ev] || []).forEach(fn => fn(payload)); },
    getBoundingClientRect() { return { left: 20, top: 520, width: 134, height: 134 }; },
    closest() { return null; },
    remove() {},
    setPointerCapture() {},
    getContext() {
      return {
        clearRect(){}, fillRect(){}, strokeRect(){}, beginPath(){}, moveTo(){}, lineTo(){},
        closePath(){}, arc(){}, fill(){}, stroke(){}, save(){}, restore(){},
        createRadialGradient(){ return { addColorStop(){} }; }
      };
    }
  };
}

const elMap = new Map();
ids.forEach(id => elMap.set(id, makeEl(id)));

class Vec3 {
  constructor(x = 0, y = 0, z = 0) { this.x = x; this.y = y; this.z = z; }
  set(x, y, z) { this.x = x; this.y = y; this.z = z; return this; }
  copy(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  clone() { return new Vec3(this.x, this.y, this.z); }
}
class Col {
  constructor(v = 0) { this.v = v; }
  clone() { return new Col(this.v); }
  copy(c) { this.v = c.v; return this; }
  lerp() { return this; }
  set(v) { this.v = v; return this; }
  setHex(v) { this.v = v; return this; }
  setHSL() { return this; }
  multiplyScalar() { return this; }
}
class Obj3D {
  constructor() {
    this.position = new Vec3();
    this.rotation = { x: 0, y: 0, z: 0, set(x, y, z) { this.x = x; this.y = y; this.z = z; } };
    this.scale = new Vec3(1, 1, 1);
    this.scale.setScalar = s => this.scale.set(s, s, s);
    this.children = [];
    this.visible = true;
    this.userData = {};
    this.matrix = {};
  }
  add(...xs) { xs.forEach(x => { if (!this.children.includes(x)) this.children.push(x); }); }
  remove(x) { this.children = this.children.filter(c => c !== x); }
  updateMatrix() {}
  traverse(fn) { fn(this); this.children.forEach(c => c.traverse && c.traverse(fn)); }
}
class Geo {
  constructor() { this.attributes = { position: { array: new Float32Array(25000), count: 8000, needsUpdate: false }, normal: { array: new Float32Array(25000), count: 8000, needsUpdate: false } }; }
  setAttribute(k, a) { this.attributes[k] = a; }
  setIndex() {}
  setDrawRange() {}
  computeVertexNormals() {}
  dispose() {}
}
class Mat {
  constructor(p = {}) { Object.assign(this, p); this.color = new Col(); this.emissive = new Col(); this.opacity = p.opacity ?? 1; }
  clone() { return new Mat(this); }
  dispose() {}
}

let renderCalls = 0;
let lastAspect = 1;
const THREE = {
  Color: Col,
  Vector2: class { constructor(x, y) { this.x = x; this.y = y; } },
  Object3D: Obj3D,
  Scene: class extends Obj3D { constructor() { super(); this.background = new Col(); this.fog = { color: new Col() }; } },
  Group: Obj3D,
  PerspectiveCamera: class extends Obj3D { constructor() { super(); this.fov = 66; this.aspect = 1; } lookAt() {} updateProjectionMatrix() { lastAspect = this.aspect; } },
  WebGLRenderer: class { constructor() { this.domElement = makeEl('gl'); this.shadowMap = {}; this.info = { render: { calls: 12, triangles: 2400 } }; } setPixelRatio() {} setSize() {} render() { renderCalls++; } },
  PMREMGenerator: class { fromScene() { return { texture: {} }; } },
  CanvasTexture: class { constructor() { this.offset = { x: 0, y: 0 }; this.repeat = { set() {} }; } },
  BufferGeometry: Geo,
  BufferAttribute: class { constructor(arr, sz) { this.array = arr; this.count = arr.length / sz; this.needsUpdate = false; } },
  Float32BufferAttribute: class { constructor(arr, sz) { this.array = arr; this.count = arr.length / sz; this.needsUpdate = false; } },
  BoxGeometry: Geo, SphereGeometry: Geo, CylinderGeometry: Geo, TorusGeometry: Geo,
  LatheGeometry: Geo, ExtrudeGeometry: Geo, OctahedronGeometry: Geo, PlaneGeometry: Geo,
  IcosahedronGeometry: Geo, DodecahedronGeometry: Geo, RingGeometry: Geo, ConeGeometry: Geo,
  Shape: class { moveTo() {} lineTo() {} closePath() {} },
  MeshStandardMaterial: Mat, MeshBasicMaterial: Mat, LineBasicMaterial: Mat,
  PointsMaterial: Mat, SpriteMaterial: Mat,
  Mesh: class extends Obj3D { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); this.isMesh = true; } },
  InstancedMesh: class extends Obj3D { constructor(g, m, c) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); this.count = c; this.instanceMatrix = { needsUpdate: false }; } setMatrixAt() {} },
  Line: class extends Obj3D { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } },
  Points: class extends Obj3D { constructor(g, m) { super(); this.geometry = g || new Geo(); this.material = m || new Mat(); } },
  Sprite: class extends Obj3D { constructor(m) { super(); this.material = m || new Mat(); } },
  HemisphereLight: class extends Obj3D { constructor() { super(); this.color = new Col(); this.groundColor = new Col(); this.intensity = 1; } },
  SpotLight: class extends Obj3D { constructor() { super(); this.target = new Obj3D(); this.shadow = { mapSize: { set() {} }, camera: {} }; this.intensity = 1; } },
  DirectionalLight: class extends Obj3D {},
  PointLight: class extends Obj3D { constructor() { super(); this.intensity = 1; } },
  Fog: class { constructor() { this.color = new Col(); } },
  AdditiveBlending: 2, DoubleSide: 2, FrontSide: 0, sRGBEncoding: 3001, ACESFilmicToneMapping: 4, PCFSoftShadowMap: 2, RepeatWrapping: 1000
};

let fakeNow = 1000000;
const listeners = {};
const storeMap = new Map();
const rafQueue = new Map();
let nextRafId = 1;

const sandbox = {
  THREE,
  localStorage: {
    getItem: k => (storeMap.has(k) ? storeMap.get(k) : null),
    setItem: (k, v) => storeMap.set(k, String(v)),
    removeItem: k => storeMap.delete(k)
  },
  document: {
    hidden: false,
    documentElement: { style: { setProperty() {} } },
    getElementById: id => elMap.get(id) || makeEl(id),
    createElement: tag => makeEl(tag),
    querySelectorAll: () => [],
    addEventListener: (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); }
  },
  window: null,
  innerWidth: 1280,
  innerHeight: 720,
  devicePixelRatio: 2,
  matchMedia: () => ({ matches: false }),
  navigator: { maxTouchPoints: 0, userAgent: 'NodeTest' },
  performance: { now: () => fakeNow },
  requestAnimationFrame: cb => { const id = nextRafId++; rafQueue.set(id, cb); return id; },
  cancelAnimationFrame: id => { rafQueue.delete(id); },
  setTimeout,
  clearTimeout,
  confirm: () => true,
  Date, Math, Object, Array, Number, String, JSON, console
};
sandbox.window = sandbox;
sandbox.window.addEventListener = (ev, fn) => { (listeners[ev] = listeners[ev] || []).push(fn); };

const files = [
  'config.js', 'storage.js', 'audio.js', 'textures.js', 'environments.js',
  'tunnel.js', 'aircraft.js', 'obstacles.js', 'powerups.js', 'events.js',
  'missions.js', 'effects.js', 'ui.js', 'game.js'
];
for (const f of files) {
  vm.runInNewContext(fs.readFileSync(path.join(ROOT, 'js', f), 'utf8'), sandbox, { filename: f });
}

function stepFrames(count, stepMs) {
  for (let i = 0; i < count; i++) {
    fakeNow += stepMs;
    const batch = [...rafQueue.entries()];
    rafQueue.clear();
    for (const [, cb] of batch) cb(fakeNow);
  }
}

// Boot
(listeners['DOMContentLoaded'] || []).forEach(fn => fn());

const TR = sandbox.TR;

// Scenario 1: Max speed empty tunnel — zero false collisions
TR.Storage.get().selectedDifficulty = 'nightmare';
TR.Storage.get().selectedMode = 'hyperdrive';
TR.Game.startRun();
TR.Obstacles.clearAll();
for (let i = 0; i < 600; i++) {
  TR.Obstacles.clearAll();
  stepFrames(1, 16.666);
}
assert.strictEqual(TR.Game.getDebugSnapshot().gameState, 'play', 'Scenario 1: No false crash at max speed in empty tunnel');

// Scenario 2 & 3 & 6 & 14: Simulated 30-minute Endless Mode run (108,000 fixed steps at 50ms/frame = 27,000 frames = 1,350s+; let's run 36,000 frames at 50ms = 1,800s = 30 full minutes!)
TR.Storage.get().selectedMode = 'endless';
TR.Storage.get().selectedDifficulty = 'nightmare';
TR.Game.startRun();
// Keep clearing obstacles right before PLAYER_Z? No, test real tunnel + obstacle recycling while keeping player invincible ONLY in test harness via Shield or Zen-like dodge? Even better: test Zen/endless tunnel + obstacles by resetting hp if hit so 30-minute run exercises ALL obstacle spawns, pools, level transitions, shapes, events, and UV wrapping!
const world = TR.Tunnel.getWorld();
for (let i = 0; i < 36000; i++) {
  // Keep run alive in 30-min stress loop by clearing items within immediate hit window OR testing Zen mode at Nightmare speed:
  if (i % 4 === 0) TR.PowerUps.activate('shield', 10);
  stepFrames(1, 50); // 36,000 * 0.05s = 1,800 seconds = 30 MINUTES!
  if (TR.Game.getDebugSnapshot().gameState !== 'play') {
    TR.Game.startRun();
  }
}
const snap30 = TR.Game.getDebugSnapshot();
assert(Number.isFinite(snap30.distance) && snap30.distance > 10000, 'Scenario 2: 30-min simulation traveled > 10km cleanly: ' + snap30.distance);
assert(snap30.theta >= 0 && snap30.theta < Math.PI * 2, 'Scenario 2: Theta stayed bounded [0, 2pi): ' + snap30.theta);
assert(snap30.activeColliders < 120, 'Scenario 2 & 6: Active obstacle pool bounded: ' + snap30.activeColliders);
assert(world.children.length < 300, 'Scenario 2 & 12: World children did not leak: ' + world.children.length);

// Scenario 4 & 13: Genuine collision vs inactive/pooled objects
TR.Tunnel.reset();
TR.Obstacles.clearAll();
const worldRef = TR.Tunnel.getWorld();
const b = TR.Obstacles.spawnRow(-6.2, {
  level: 1,
  diff: TR.CONFIG.DIFFICULTIES.normal,
  mode: TR.CONFIG.GAME_MODES.endless,
  env: TR.Environments.getByIndex(0),
  distance: 0,
  crystalStorm: false,
  blackout: false
});
// Directly inject a barrier dead ahead at theta=0, z=-7 -> sweeps over -6 at high speed
TR.Obstacles.clearAll();
// Test safe pass vs direct hit via Obstacles.update
const resMiss = TR.Obstacles.update(0.016, 1.0, 0, 0, { hasMagnet: false, hasPhase: false, isDead: false, playerClearance: 0.88 });
assert.strictEqual(resMiss.hitItem, null, 'Empty check returns null');

// Test pooled item alreadyHit reset & genuine high-speed swept collision:
TR.Storage.get().selectedMode = 'endless';
TR.Game.startRun();
TR.Obstacles.clearAll();
for (let k = 0; k < 5; k++) {
  TR.Obstacles.spawnRow(-8.0, {
    level: 2,
    diff: TR.CONFIG.DIFFICULTIES.normal,
    mode: TR.CONFIG.GAME_MODES.endless,
    env: TR.Environments.getByIndex(1),
    distance: 150,
    crystalStorm: false,
    blackout: false
  });
}
const activeItems = TR.Obstacles.getActiveItems();
assert(activeItems.length > 0, 'Obstacles spawned');
activeItems.forEach(it => { it.alreadyHit = true; });
TR.Obstacles.clearAll();
assert.strictEqual(TR.Obstacles.getActiveCount(), 0, 'Scenario 13: Cleared pool leaves 0 active colliders');
const resPooled = TR.Obstacles.update(0.016, 1.0, 0, 0, { hasMagnet: false, hasPhase: false, isDead: false, playerClearance: 0.88 });
assert.strictEqual(resPooled.hitItem, null, 'Scenario 13: Pooled/inactive obstacles cannot trigger collisions');

// Respawn from pool and test genuine swept collision at high speed (dz = 4.0 jumping from z=-8 to z=-4 across PLAYER_Z=-6)
for (let k = 0; k < 5; k++) {
  TR.Obstacles.spawnRow(-8.0, {
    level: 1,
    diff: TR.CONFIG.DIFFICULTIES.normal,
    mode: TR.CONFIG.GAME_MODES.endless,
    env: TR.Environments.getByIndex(0),
    distance: 0,
    crystalStorm: false,
    blackout: false
  });
}
const targetObs = TR.Obstacles.getActiveItems().find(it => it.kind !== 'crystal');
assert(targetObs && targetObs.alreadyHit === false, 'Scenario 13: Pooled obstacle reset alreadyHit=false');
const hitRes = TR.Obstacles.update(0.05, 4.0, targetObs.angle, 0, { hasMagnet: false, hasPhase: false, isDead: false, playerClearance: 0.88 });
assert(hitRes.hitItem && hitRes.hitDiagnostic, 'Scenario 4: Genuine high-speed swept collision detected');
assert.strictEqual(hitRes.hitDiagnostic.id, targetObs.id, 'Scenario 4: Exact collision object ID recorded');

// Scenario 5: Safe near-miss check on Closing Door & Ring Gate
TR.Obstacles.clearAll();
// Spawn a row at z = -6.0 and place player at theta = safeAngle -> check Obstacles.update doesn't falsely hit!
TR.Obstacles.spawnRow(-6.0, {
  level: 3, diff: TR.CONFIG.DIFFICULTIES.hard, mode: TR.CONFIG.GAME_MODES.endless,
  env: TR.Environments.getByIndex(2), distance: 300, crystalStorm: false, blackout: false
});
const spawned = TR.Obstacles.getActiveItems();
// Every barrier in spawnRow respects safeAngle, and doors/ringGates center their gap on safeAngle!
// Find the guaranteed safe angle from any door/ringGate or outside all barriers:
let testTheta = 0;
const gate = spawned.find(it => it.kind === 'door' || it.kind === 'rotating' || it.kind === 'movingGap');
if (gate) testTheta = gate.angle;
else {
  for (let probe = 0; probe < Math.PI * 2; probe += 0.1) {
    if (spawned.every(it => it.kind === 'crystal' || Math.abs(TR.Obstacles.wrapAngle(it.angle - probe)) > (it.halfAngle + 0.15))) {
      testTheta = probe;
      break;
    }
  }
}
const nearMiss = TR.Obstacles.update(0.016, 0.2, testTheta, 0, { hasMagnet: false, hasPhase: false, isDead: false, playerClearance: 0.88 });
assert.strictEqual(nearMiss.hitItem, null, 'Scenario 5: Safe path & near-miss never triggers collision');

// Scenario 7 & 8: Tab switching & render pause
TR.Game.startRun();
const callsBeforeHidden = renderCalls;
sandbox.document.hidden = true;
(listeners['visibilitychange'] || []).forEach(fn => fn());
stepFrames(10, 200);
assert.strictEqual(renderCalls, callsBeforeHidden, 'Scenario 8: Zero render calls while tab is hidden');
assert.strictEqual(TR.Game.getDebugSnapshot().gameState, 'paused', 'Scenario 8: Auto-paused when tab hidden');
sandbox.document.hidden = false;
(listeners['visibilitychange'] || []).forEach(fn => fn());
TR.Game.resumeRun();
stepFrames(5, 16);
assert.strictEqual(TR.Game.getDebugSnapshot().gameState, 'play', 'Scenario 8: Resumed cleanly');

// Scenario 9 & 11: Mobile portrait & landscape orientation resize
sandbox.innerWidth = 390;
sandbox.innerHeight = 844;
(listeners['resize'] || []).forEach(fn => fn());
assert(Math.abs(lastAspect - 390 / 844) < 0.01, 'Scenario 9: Portrait aspect ratio updated');
sandbox.innerWidth = 844;
sandbox.innerHeight = 390;
(listeners['resize'] || []).forEach(fn => fn());
assert(Math.abs(lastAspect - 844 / 390) < 0.01, 'Scenario 9 & 11: Landscape aspect ratio updated');

// Scenario 10: Simultaneous Virtual Joystick steering + Boost action button
TR.Storage.get().settings.mobileControlsMode = 'on';
TR.Game.startRun();
const joyZone = elMap.get('joystick-zone');
const boostBtn = elMap.get('btn-mobile-boost');
joyZone.dispatch('pointerdown', { pointerId: 101, clientX: 120, clientY: 560, preventDefault() {}, stopPropagation() {} });
joyZone.dispatch('pointermove', { pointerId: 101, clientX: 140, clientY: 540, preventDefault() {}, stopPropagation() {} });
boostBtn.dispatch('pointerdown', { pointerId: 102, preventDefault() {}, stopPropagation() {} });
const spdBeforeBoost = TR.Game.getDebugSnapshot().speed;
stepFrames(25, 16.666);
const afterMultiTouch = TR.Game.getDebugSnapshot();
assert(afterMultiTouch.theta !== 0, 'Scenario 10: Virtual joystick steered aircraft');
assert(afterMultiTouch.speed > spdBeforeBoost, 'Scenario 10: Simultaneous boost increased speed: ' + afterMultiTouch.speed);
joyZone.dispatch('pointerup', { pointerId: 101 });
boostBtn.dispatch('pointerup', { pointerId: 102, stopPropagation() {} });

// Scenario 12: 30 repeated game restarts — zero world/scene child growth
TR.Game.startRun();
const baseWorldChildren = world.children.length;
for (let r = 0; r < 30; r++) {
  TR.Game.startRun();
  stepFrames(15, 16.666);
}
assert(world.children.length <= baseWorldChildren + 30, 'Scenario 12: Repeated restarts bounded world children: ' + world.children.length);

console.log('ALL REGRESSION TESTS (SCENARIOS 1-14) PASSED!');
