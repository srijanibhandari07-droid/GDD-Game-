window.TR = window.TR || {};

TR.Storage = (function () {
  const SAVE_KEY = 'tunnelRollSave_v2';
  const LEGACY_BEST_KEY = 'tunnelRollBest';

  function todayKey() {
    const d = new Date();
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  }

  function defaultCustomization(aircraftId) {
    const defaults = {
      classic:     { bodyColor: '#b7c1d6', secondaryColor: '#1d2236', engineColor: '#ff8a3d', neonColor: '#1fd2ae', trailStyle: 'plasma',  materialType: 'metallic' },
      falcon:      { bodyColor: '#2a314a', secondaryColor: '#111524', engineColor: '#38bdf8', neonColor: '#7ff0d6', trailStyle: 'neon',    materialType: 'matte' },
      interceptor: { bodyColor: '#dfe8ff', secondaryColor: '#252b48', engineColor: '#d946ef', neonColor: '#19d3ff', trailStyle: 'neon',    materialType: 'metallic' },
      alien:       { bodyColor: '#203b39', secondaryColor: '#0e1d20', engineColor: '#30ff70', neonColor: '#10b981', trailStyle: 'quantum', materialType: 'holographic' },
      quantum:     { bodyColor: '#312e81', secondaryColor: '#1e1b4b', engineColor: '#f43f5e', neonColor: '#38bdf8', trailStyle: 'quantum', materialType: 'holographic' },
      phoenix:     { bodyColor: '#f59e0b', secondaryColor: '#451a03', engineColor: '#facc15', neonColor: '#ff5d73', trailStyle: 'starfire',materialType: 'metallic' }
    };
    return Object.assign({}, defaults[aircraftId] || defaults.classic);
  }

  function createDefaultState() {
    let legacyBest = 0;
    try {
      legacyBest = Number(localStorage.getItem(LEGACY_BEST_KEY)) || 0;
    } catch (e) {}

    return {
      crystals: 0,
      selectedAircraft: 'classic',
      unlockedAircraft: ['classic'],
      unlockedSkins: [],
      customizations: {
        classic: defaultCustomization('classic'),
        falcon: defaultCustomization('falcon'),
        interceptor: defaultCustomization('interceptor'),
        alien: defaultCustomization('alien'),
        quantum: defaultCustomization('quantum'),
        phoenix: defaultCustomization('phoenix')
      },
      selectedMode: 'endless',
      selectedDifficulty: 'normal',
      bestScores: {
        endless: legacyBest,
        timeAttack: 0,
        survival: 0,
        crystalRush: 0,
        hyperdrive: 0,
        adventure: 0,
        zen: 0
      },
      leaderboard: legacyBest > 0 ? [{
        score: legacyBest,
        distance: legacyBest,
        crystals: 0,
        mode: 'endless',
        difficulty: 'normal',
        aircraft: 'classic',
        date: todayKey()
      }] : [],
      achievements: {},
      dailyDate: todayKey(),
      dailyMissions: null,
      stats: {
        totalRuns: 0,
        totalDistance: 0,
        totalCrystalsEarned: 0,
        totalObstaclesDodged: 0,
        totalPowerupsUsed: 0,
        totalTimePlayed: 0,
        bestDistance: 0,
        maxSpeedReached: 0,
        rotatingTunnelsCleared: 0,
        eventsSurvived: 0,
        adventureCompleted: 0
      },
      settings: {
        graphics: 'auto',
        renderScale: 1.0,
        particleDensity: 1.0,
        bloomIntensity: 1.0,
        shadows: true,
        motionBlur: true,
        reflections: true,
        fpsLimit: 0,
        musicVolume: 0.55,
        sfxVolume: 0.75,
        musicMuted: false,
        sfxMuted: false,
        cameraIndex: 0,
        invertSteer: false,
        steerSensitivity: 1.0,
        autoPause: true,
        mobileControlsMode: 'auto',
        joystickSensitivity: 1.0,
        buttonSize: 'medium',
        controlOpacity: 0.85,
        leftHanded: false,
        tiltControls: false,
        showPerfMonitor: false,
        debugMode: false
      }
    };
  }

  let data = createDefaultState();

  function load() {
    try {
      const raw = localStorage.getItem(SAVE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        const base = createDefaultState();
        data = Object.assign({}, base, parsed);
        data.bestScores = Object.assign({}, base.bestScores, parsed.bestScores || {});
        data.stats = Object.assign({}, base.stats, parsed.stats || {});
        data.settings = Object.assign({}, base.settings, parsed.settings || {});
        data.customizations = Object.assign({}, base.customizations, parsed.customizations || {});
        if (!Array.isArray(data.unlockedAircraft) || !data.unlockedAircraft.length) {
          data.unlockedAircraft = ['classic'];
        }
        if (!Array.isArray(data.leaderboard)) data.leaderboard = [];
      }
    } catch (e) {
      data = createDefaultState();
    }
    return data;
  }

  function save() {
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(data));
      localStorage.setItem(LEGACY_BEST_KEY, String(data.bestScores.endless || 0));
    } catch (e) {}
  }

  function get() {
    return data;
  }

  function resetAll() {
    data = createDefaultState();
    data.bestScores.endless = 0;
    data.leaderboard = [];
    try {
      localStorage.removeItem(SAVE_KEY);
      localStorage.removeItem(LEGACY_BEST_KEY);
    } catch (e) {}
    save();
    return data;
  }

  function addCrystals(amount) {
    if (!amount || amount <= 0) return data.crystals;
    data.crystals += Math.floor(amount);
    data.stats.totalCrystalsEarned += Math.floor(amount);
    save();
    return data.crystals;
  }

  function spendCrystals(amount) {
    if (data.crystals < amount) return false;
    data.crystals -= amount;
    save();
    return true;
  }

  function unlockAircraft(id) {
    if (!data.unlockedAircraft.includes(id)) {
      data.unlockedAircraft.push(id);
      save();
      return true;
    }
    return false;
  }

  function isAircraftUnlocked(id) {
    return data.unlockedAircraft.includes(id);
  }

  function getCustomization(aircraftId) {
    if (!data.customizations[aircraftId]) {
      data.customizations[aircraftId] = defaultCustomization(aircraftId);
    }
    return data.customizations[aircraftId];
  }

  function recordRun(entry) {
    const mode = entry.mode || 'endless';
    const isNewBest = entry.score > (data.bestScores[mode] || 0);
    if (isNewBest) {
      data.bestScores[mode] = entry.score;
    }
    if (entry.distance > data.stats.bestDistance) {
      data.stats.bestDistance = entry.distance;
    }
    data.leaderboard.push({
      score: entry.score,
      distance: entry.distance,
      crystals: entry.crystals,
      mode: mode,
      difficulty: entry.difficulty || 'normal',
      aircraft: entry.aircraft || 'classic',
      date: todayKey()
    });
    data.leaderboard.sort((a, b) => b.score - a.score);
    if (data.leaderboard.length > 20) {
      data.leaderboard.length = 20;
    }
    save();
    return isNewBest;
  }

  load();

  return {
    load,
    save,
    get,
    resetAll,
    todayKey,
    defaultCustomization,
    addCrystals,
    spendCrystals,
    unlockAircraft,
    isAircraftUnlocked,
    getCustomization,
    recordRun
  };
})();
