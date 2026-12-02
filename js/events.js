window.TR = window.TR || {};

TR.Events = (function () {
  const CATALOG = [
    { id: 'blackout',          name: 'Tunnel Blackout',             desc: 'Tunnel lights offline! Rely on your nose spotlight.',   duration: 9,  color: '#94a3b8' },
    { id: 'gravityReversal',   name: 'Gravity Reversal',            desc: 'Tunnel inverted — steering controls reversed!',        duration: 8,  color: '#f43f5e' },
    { id: 'crystalStorm',      name: 'Crystal Storm',               desc: 'Crystal surge incoming — harvest the golden streams!', duration: 8,  color: '#ffd166' },
    { id: 'hyperdriveZone',    name: 'Hyperdrive Zone',             desc: 'Warp corridor engaged: extreme speed & 2x bonus!',    duration: 7,  color: '#38bdf8' },
    { id: 'reactorShutdown',   name: 'Emergency Reactor Shutdown',  desc: 'Reactor critical — denser hazards ahead!',             duration: 9,  color: '#ff6b35' },
    { id: 'tunnelCollapse',    name: 'Tunnel Collapse',             desc: 'Structural squeeze — tunnel walls closing in!',        duration: 8,  color: '#f97316' },
    { id: 'zeroGravity',       name: 'Zero Gravity Zone',           desc: 'Low gravity — higher flight altitude & drift!',        duration: 9,  color: '#7ff0d6' },
    { id: 'quantumDistortion', name: 'Quantum Distortion',          desc: 'Space-time ripple — tunnel geometry warping!',         duration: 8,  color: '#d946ef' }
  ];

  let activeEvent = null;
  let pendingEvent = null;
  let warningTimer = 0;
  let activeTimer = 0;
  let cooldown = 16;
  let eventsCompletedThisRun = 0;

  function reset() {
    activeEvent = null;
    pendingEvent = null;
    warningTimer = 0;
    activeTimer = 0;
    cooldown = 16;
    eventsCompletedThisRun = 0;
  }

  function update(dt, level, modeId) {
    // No chaotic events in Zen mode or level 1 early warmup
    if (modeId === 'zen' || level < 2) {
      return { warning: null, active: null, ended: false };
    }

    let ended = false;

    if (pendingEvent) {
      warningTimer -= dt;
      if (warningTimer <= 0) {
        activeEvent = pendingEvent;
        activeTimer = activeEvent.duration;
        pendingEvent = null;
      }
      return { warning: pendingEvent, warningLeft: warningTimer, active: activeEvent, activeLeft: activeTimer, ended };
    }

    if (activeEvent) {
      activeTimer -= dt;
      if (activeTimer <= 0) {
        activeEvent = null;
        cooldown = 18 + Math.random() * 10;
        eventsCompletedThisRun++;
        ended = true;
      }
      return { warning: null, active: activeEvent, activeLeft: activeTimer, ended };
    }

    cooldown -= dt;
    if (cooldown <= 0) {
      pendingEvent = CATALOG[Math.floor(Math.random() * CATALOG.length)];
      warningTimer = 2.6;
      TR.Audio.playEventWarning();
    }

    return { warning: pendingEvent, warningLeft: warningTimer, active: null, activeLeft: 0, ended };
  }

  function getModifiers() {
    const id = activeEvent ? activeEvent.id : '';
    return {
      id,
      blackout: id === 'blackout' ? 1 : 0,
      invertSteer: id === 'gravityReversal',
      crystalStorm: id === 'crystalStorm',
      hyperdrive: id === 'hyperdriveZone',
      reactorAlert: id === 'reactorShutdown',
      collapse: id === 'tunnelCollapse' ? 1 : 0,
      zeroGravity: id === 'zeroGravity',
      quantum: id === 'quantumDistortion' ? 1 : 0
    };
  }

  return {
    CATALOG,
    reset,
    update,
    getModifiers,
    getActive: () => activeEvent,
    getPending: () => pendingEvent,
    getCompletedCount: () => eventsCompletedThisRun
  };
})();
