window.TR = window.TR || {};

TR.Missions = (function () {
  const MISSION_POOL = [
    { id: 'dist1000',     title: 'Long Haul',          desc: 'Travel 1,000 meters in one run',             metric: 'runDistance',     target: 1000, reward: 60 },
    { id: 'crystals50',   title: 'Crystal Collector',  desc: 'Collect 50 crystals in one run',             metric: 'runCrystals',     target: 50,   reward: 55 },
    { id: 'survive60',    title: 'Endurance Pilot',    desc: 'Survive for 60 seconds in a single run',     metric: 'runTime',         target: 60,   reward: 50 },
    { id: 'dodge30',      title: 'Evasive Maneuvers',  desc: 'Dodge 30 obstacles in one run',              metric: 'runDodged',       target: 30,   reward: 45 },
    { id: 'pureLevel',    title: 'Purist Flight',      desc: 'Complete a level without using power-ups',   metric: 'pureLevels',      target: 1,    reward: 50 },
    { id: 'maxSpeed15',   title: 'Afterburner Master', desc: 'Maintain top speed for 15 seconds',          metric: 'maxSpeedTime',    target: 15,   reward: 65 },
    { id: 'rotatingT',    title: 'Vortex Navigator',   desc: 'Clear a spiral or twisted tunnel section',   metric: 'twistedCleared',  target: 1,    reward: 55 },
    { id: 'unlock3',      title: 'Fleet Commander',    desc: 'Own 3 unlocked aircraft in the Hangar',      metric: 'unlockedCount',   target: 3,    reward: 80 }
  ];

  const ACHIEVEMENTS = [
    { id: 'firstFlight',   title: 'First Launch',       desc: 'Complete your first flight in the tunnel',          metric: 'totalRuns',              target: 1,     reward: 25 },
    { id: 'dist1000Run',   title: 'Kilometer Ace',      desc: 'Reach 1,000 m in a single run',                     metric: 'bestDistance',           target: 1000,  reward: 75 },
    { id: 'crystal100',    title: 'Crystal Hoarder',    desc: 'Earn 150 total crystals across all runs',           metric: 'totalCrystalsEarned',    target: 150,   reward: 60 },
    { id: 'dodge100',      title: 'Untouchable',        desc: 'Dodge 150 obstacles in total',                      metric: 'totalObstaclesDodged',   target: 150,   reward: 70 },
    { id: 'speedDemon',    title: 'Mach Velocity',      desc: 'Reach 450 km/h flight velocity',                    metric: 'maxSpeedReached',        target: 45,    reward: 65 },
    { id: 'fleet3',        title: 'Hangar Expansion',   desc: 'Unlock 3 different aircraft',                       metric: 'unlockedAircraftCount',  target: 3,     reward: 90 },
    { id: 'eventSurvivor', title: 'Storm Chaser',       desc: 'Survive 5 dynamic random tunnel events',            metric: 'eventsSurvived',         target: 5,     reward: 80 },
    { id: 'adventureWin',  title: 'Dimension Conqueror',desc: 'Complete all 7 sectors of Adventure Mode',          metric: 'adventureCompleted',     target: 1,     reward: 150 }
  ];

  function ensureDailyMissions() {
    const store = TR.Storage.get();
    const today = TR.Storage.todayKey();
    if (!store.dailyMissions || store.dailyDate !== today) {
      // Deterministic daily rotation picking 4 varied missions + always keep trackable pool
      const seed = today.split('-').reduce((a, b) => a + Number(b), 0);
      const picked = [];
      for (let i = 0; i < 4; i++) {
        const idx = (seed + i * 2) % MISSION_POOL.length;
        const tpl = MISSION_POOL[idx];
        picked.push({
          id: tpl.id,
          progress: 0,
          completed: false,
          claimed: false
        });
      }
      store.dailyDate = today;
      store.dailyMissions = picked;
      TR.Storage.save();
    }
    return store.dailyMissions;
  }

  function getMissionsWithMeta() {
    const daily = ensureDailyMissions();
    return daily.map(entry => {
      const tpl = MISSION_POOL.find(m => m.id === entry.id) || MISSION_POOL[0];
      return Object.assign({}, tpl, entry);
    });
  }

  function getAchievementsWithMeta() {
    const store = TR.Storage.get();
    return ACHIEVEMENTS.map(a => {
      const saved = store.achievements[a.id] || { progress: 0, unlocked: false };
      return Object.assign({}, a, saved);
    });
  }

  function checkSpecialAircraftUnlocks(runMetrics) {
    const store = TR.Storage.get();
    const completedMissions = ensureDailyMissions().filter(m => m.completed).length;
    const unlockedAch = Object.values(store.achievements).filter(a => a.unlocked).length;
    const bestDist = Math.max(store.stats.bestDistance || 0, (runMetrics && runMetrics.runDistance) || 0);
    const newlyUnlocked = [];

    if (completedMissions >= 1 && TR.Storage.unlockAircraft('falcon')) {
      newlyUnlocked.push('Stealth Falcon');
    }
    if (bestDist >= 1000 && TR.Storage.unlockAircraft('interceptor')) {
      newlyUnlocked.push('Cyber Interceptor');
    }
    if (unlockedAch >= 3 && TR.Storage.unlockAircraft('alien')) {
      newlyUnlocked.push('Alien Spaceship');
    }
    if (completedMissions >= 3 && TR.Storage.unlockAircraft('quantum')) {
      newlyUnlocked.push('Quantum Racer');
    }
    if (store.stats.adventureCompleted >= 1 && TR.Storage.unlockAircraft('phoenix')) {
      newlyUnlocked.push('Legendary Phoenix');
    }
    return newlyUnlocked;
  }

  function evaluate(runMetrics) {
    const store = TR.Storage.get();
    const daily = ensureDailyMissions();
    const notifications = [];

    const combined = Object.assign({}, runMetrics, {
      unlockedCount: store.unlockedAircraft.length
    });

    // Evaluate daily missions
    for (const m of daily) {
      if (m.completed) continue;
      const tpl = MISSION_POOL.find(x => x.id === m.id);
      if (!tpl) continue;
      const val = combined[tpl.metric] || 0;
      m.progress = Math.max(m.progress, Math.min(val, tpl.target));
      if (val >= tpl.target) {
        m.progress = tpl.target;
        m.completed = true;
        TR.Storage.addCrystals(tpl.reward);
        notifications.push({ kind: 'mission', title: tpl.title, reward: tpl.reward });
      }
    }

    // Evaluate long-term achievements
    const achMetrics = {
      totalRuns: store.stats.totalRuns,
      bestDistance: store.stats.bestDistance,
      totalCrystalsEarned: store.stats.totalCrystalsEarned,
      totalObstaclesDodged: store.stats.totalObstaclesDodged,
      maxSpeedReached: store.stats.maxSpeedReached,
      unlockedAircraftCount: store.unlockedAircraft.length,
      eventsSurvived: store.stats.eventsSurvived,
      adventureCompleted: store.stats.adventureCompleted
    };

    for (const a of ACHIEVEMENTS) {
      const rec = store.achievements[a.id] || { progress: 0, unlocked: false };
      if (rec.unlocked) continue;
      const val = achMetrics[a.metric] || 0;
      rec.progress = Math.max(rec.progress, Math.min(val, a.target));
      if (val >= a.target) {
        rec.progress = a.target;
        rec.unlocked = true;
        TR.Storage.addCrystals(a.reward);
        notifications.push({ kind: 'achievement', title: a.title, reward: a.reward });
      }
      store.achievements[a.id] = rec;
    }

    const craftUnlocks = checkSpecialAircraftUnlocks(runMetrics);
    craftUnlocks.forEach(name => {
      notifications.push({ kind: 'unlock', title: name + ' Unlocked!', reward: 0 });
    });

    TR.Storage.save();
    return notifications;
  }

  function getActiveHudMission(runMetrics) {
    const list = getMissionsWithMeta();
    const pending = list.find(m => !m.completed) || list[0];
    if (!pending) return null;
    const liveVal = runMetrics ? Math.max(pending.progress, runMetrics[pending.metric] || 0) : pending.progress;
    return {
      title: pending.title,
      desc: pending.desc,
      current: Math.min(Math.floor(liveVal), pending.target),
      target: pending.target,
      completed: pending.completed
    };
  }

  return {
    MISSION_POOL,
    ACHIEVEMENTS,
    ensureDailyMissions,
    getMissionsWithMeta,
    getAchievementsWithMeta,
    evaluate,
    getActiveHudMission
  };
})();
