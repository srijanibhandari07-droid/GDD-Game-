window.TR = window.TR || {};

TR.CONFIG = {
  TUNNEL_RADIUS: 5,
  PLAYER_Z: -6,
  RING_SPACING: 5,
  RING_COUNT: 30,
  LEVEL_STEP_METERS: 100,
  BASE_START_SPEED: 14,
  MIN_SPEED: 8,

  DIFFICULTIES: {
    easy: {
      id: 'easy',
      name: 'Easy',
      desc: 'Forgiving speed & obstacle spacing',
      startSpeed: 12,
      speedGainPer100m: 1.8,
      maxSpeed: 36,
      spawnDensity: 0.78,
      movingChance: 0.25,
      scoreMult: 0.85,
      color: '#6ee7b7'
    },
    normal: {
      id: 'normal',
      name: 'Normal',
      desc: 'Balanced arcade challenge',
      startSpeed: 14,
      speedGainPer100m: 2.5,
      maxSpeed: 46,
      spawnDensity: 1.0,
      movingChance: 0.45,
      scoreMult: 1.0,
      color: '#7ff0d6'
    },
    hard: {
      id: 'hard',
      name: 'Hard',
      desc: 'Fast reflexes & complex barriers',
      startSpeed: 17,
      speedGainPer100m: 3.1,
      maxSpeed: 54,
      spawnDensity: 1.22,
      movingChance: 0.65,
      scoreMult: 1.4,
      color: '#ffd166'
    },
    nightmare: {
      id: 'nightmare',
      name: 'Nightmare',
      desc: 'Extreme velocity & relentless hazards',
      startSpeed: 20,
      speedGainPer100m: 3.8,
      maxSpeed: 64,
      spawnDensity: 1.45,
      movingChance: 0.85,
      scoreMult: 2.0,
      color: '#ff5d73'
    }
  },

  GAME_MODES: {
    endless: {
      id: 'endless',
      name: 'Endless Mode',
      short: 'Endless',
      desc: 'Survive as far as possible through evolving tunnels and worlds.',
      health: 1,
      timeLimit: 0,
      hazardMult: 1.0,
      crystalMult: 1.0,
      speedBias: 0,
      scoreMult: 1.0
    },
    timeAttack: {
      id: 'timeAttack',
      name: 'Time Attack',
      short: 'Time Attack',
      desc: 'Race the 75-second clock and cover maximum distance.',
      health: 1,
      timeLimit: 75,
      hazardMult: 0.85,
      crystalMult: 1.2,
      speedBias: 4,
      scoreMult: 1.2
    },
    survival: {
      id: 'survival',
      name: 'Survival Mode',
      short: 'Survival',
      desc: '3 Hull Integrity points. Endure escalating hazards & repair kits.',
      health: 3,
      timeLimit: 0,
      hazardMult: 1.15,
      crystalMult: 1.0,
      speedBias: 1,
      scoreMult: 1.3
    },
    crystalRush: {
      id: 'crystalRush',
      name: 'Crystal Rush',
      short: 'Crystal Rush',
      desc: '60-second crystal blitz with rich shard streams and magnets.',
      health: 2,
      timeLimit: 60,
      hazardMult: 0.72,
      crystalMult: 2.6,
      speedBias: 2,
      scoreMult: 1.1
    },
    hyperdrive: {
      id: 'hyperdrive',
      name: 'Hyperdrive Mode',
      short: 'Hyperdrive',
      desc: 'Blistering speed from launch with rapid obstacles and 2x points.',
      health: 1,
      timeLimit: 0,
      hazardMult: 1.1,
      crystalMult: 1.4,
      speedBias: 11,
      scoreMult: 2.0
    },
    adventure: {
      id: 'adventure',
      name: 'Adventure Mode',
      short: 'Adventure',
      desc: 'Clear all 7 dimensional sectors (150 m each) to conquer the tunnel.',
      health: 3,
      timeLimit: 0,
      hazardMult: 1.0,
      crystalMult: 1.25,
      speedBias: 0,
      scoreMult: 1.5,
      stageMeters: 150,
      totalStages: 7
    },
    zen: {
      id: 'zen',
      name: 'Zen Mode',
      short: 'Zen',
      desc: 'Relaxed scenic flight with minimal hazards and shifting vistas.',
      health: 99,
      timeLimit: 0,
      hazardMult: 0.25,
      crystalMult: 1.3,
      speedBias: -2,
      scoreMult: 0.5
    }
  },

  GRAPHICS_PRESETS: {
    auto: {
      id: 'auto',
      label: 'Auto',
      pixelRatio: 1.5,
      shadows: false,
      dustCount: 140,
      trailSegments: 16,
      bloomGlow: true,
      bloomIntensity: 0.9,
      speedLines: true,
      motionBlur: true,
      reflections: true,
      distortion: true,
      radialSegments: 36
    },
    low: {
      id: 'low',
      label: 'Low',
      pixelRatio: 1,
      shadows: false,
      dustCount: 65,
      trailSegments: 8,
      bloomGlow: false,
      bloomIntensity: 0,
      speedLines: false,
      motionBlur: false,
      reflections: false,
      distortion: false,
      radialSegments: 24
    },
    medium: {
      id: 'medium',
      label: 'Medium',
      pixelRatio: 1.25,
      shadows: false,
      dustCount: 120,
      trailSegments: 14,
      bloomGlow: true,
      bloomIntensity: 0.75,
      speedLines: true,
      motionBlur: false,
      reflections: true,
      distortion: false,
      radialSegments: 32
    },
    high: {
      id: 'high',
      label: 'High',
      pixelRatio: 1.75,
      shadows: true,
      dustCount: 190,
      trailSegments: 22,
      bloomGlow: true,
      bloomIntensity: 1.0,
      speedLines: true,
      motionBlur: true,
      reflections: true,
      distortion: true,
      radialSegments: 40
    },
    ultra: {
      id: 'ultra',
      label: 'Ultra',
      pixelRatio: 2,
      shadows: true,
      dustCount: 260,
      trailSegments: 28,
      bloomGlow: true,
      bloomIntensity: 1.25,
      speedLines: true,
      motionBlur: true,
      reflections: true,
      distortion: true,
      radialSegments: 48
    }
  },

  isMobileDevice: function () {
    if (typeof window === 'undefined') return false;
    const coarse = window.matchMedia && window.matchMedia('(pointer: coarse)').matches;
    const touch = ('ontouchstart' in window) || (typeof navigator !== 'undefined' && navigator.maxTouchPoints > 0);
    const small = window.innerWidth <= 920;
    return !!(coarse || (touch && small) || /Android|iPhone|iPad|iPod/i.test((typeof navigator !== 'undefined' && navigator.userAgent) || ''));
  },

  CAMERA_MODES: [
    { id: 'thirdPerson', name: 'Third-Person', fovOffset: 0 },
    { id: 'cockpit', name: 'Cockpit View', fovOffset: 8 },
    { id: 'chase', name: 'Cinematic Chase', fovOffset: 4 },
    { id: 'wide', name: 'Wide Racing', fovOffset: 14 },
    { id: 'dynamic', name: 'Dynamic Orbit', fovOffset: 2 }
  ],

  CUSTOMIZATION: {
    COLOR_SWATCHES: [
      '#b7c1d6', '#ffffff', '#1d2236', '#1fd2ae', '#38bdf8',
      '#6366f1', '#d946ef', '#f43f5e', '#f59e0b', '#10b981'
    ],
    GLOW_SWATCHES: [
      '#19d3ff', '#7ff0d6', '#ff8a3d', '#f43f5e', '#d946ef',
      '#facc15', '#38bdf8', '#30ff70', '#ffffff'
    ],
    MATERIALS: [
      { id: 'metallic', name: 'Metallic Alloy' },
      { id: 'matte', name: 'Stealth Carbon' },
      { id: 'holographic', name: 'Holographic Prism' }
    ],
    TRAIL_STYLES: [
      { id: 'plasma', name: 'Plasma Stream' },
      { id: 'neon', name: 'Neon Ribbon' },
      { id: 'starfire', name: 'Starfire Sparks' },
      { id: 'quantum', name: 'Quantum Pulse' }
    ]
  }
};
