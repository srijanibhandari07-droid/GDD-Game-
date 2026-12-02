window.TR = window.TR || {};

TR.Audio = (function () {
  let ctx = null;
  let masterGain = null;
  let musicGain = null;
  let sfxGain = null;

  let engineOsc1 = null;
  let engineOsc2 = null;
  let engineFilter = null;
  let engineGain = null;
  let engineRunning = false;

  let musicTimer = null;
  let musicPlaying = false;
  let musicStep = 0;
  let musicIntensity = 0.2;
  let currentScale = [110, 130.81, 146.83, 164.81, 196, 220, 261.63, 293.66];

  function ensureContext() {
    if (ctx) {
      if (ctx.state === 'suspended') {
        ctx.resume().catch(() => {});
      }
      return true;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return false;
    try {
      ctx = new AudioCtx();
      masterGain = ctx.createGain();
      musicGain = ctx.createGain();
      sfxGain = ctx.createGain();
      musicGain.connect(masterGain);
      sfxGain.connect(masterGain);
      masterGain.connect(ctx.destination);
      applySettings();
      return true;
    } catch (e) {
      return false;
    }
  }

  function applySettings() {
    if (!ctx) return;
    const s = TR.Storage.get().settings;
    const now = ctx.currentTime;
    musicGain.gain.setTargetAtTime(s.musicMuted ? 0 : s.musicVolume * 0.45, now, 0.04);
    sfxGain.gain.setTargetAtTime(s.sfxMuted ? 0 : s.sfxVolume * 0.75, now, 0.04);
  }

  function startEngine() {
    if (!ensureContext() || engineRunning) return;
    const now = ctx.currentTime;
    engineOsc1 = ctx.createOscillator();
    engineOsc2 = ctx.createOscillator();
    engineFilter = ctx.createBiquadFilter();
    engineGain = ctx.createGain();

    engineOsc1.type = 'sawtooth';
    engineOsc2.type = 'triangle';
    engineOsc1.frequency.setValueAtTime(58, now);
    engineOsc2.frequency.setValueAtTime(116, now);

    engineFilter.type = 'lowpass';
    engineFilter.frequency.setValueAtTime(220, now);
    engineFilter.Q.setValueAtTime(2.5, now);

    engineGain.gain.setValueAtTime(0.0001, now);

    engineOsc1.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(sfxGain);

    engineOsc1.start(now);
    engineOsc2.start(now);
    engineRunning = true;
  }

  function updateEngine(speedRatio, isActive, boostFactor) {
    if (!ctx || !engineRunning) return;
    const now = ctx.currentTime;
    if (!isActive) {
      engineGain.gain.setTargetAtTime(0.0001, now, 0.08);
      return;
    }
    const baseFreq = 52 + speedRatio * 75 + (boostFactor || 0) * 28;
    engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    engineOsc2.frequency.setTargetAtTime(baseFreq * 1.99, now, 0.06);
    engineFilter.frequency.setTargetAtTime(180 + speedRatio * 900 + (boostFactor || 0) * 600, now, 0.08);
    engineGain.gain.setTargetAtTime(0.055 + speedRatio * 0.05, now, 0.06);
  }

  function stopEngine() {
    if (!ctx || !engineRunning) return;
    engineGain.gain.setTargetAtTime(0.0001, ctx.currentTime, 0.06);
  }

  function playTone(freq, endFreq, duration, type, volume, targetBus) {
    if (!ensureContext()) return;
    const bus = targetBus || sfxGain;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type || 'sine';
    osc.frequency.setValueAtTime(freq, now);
    if (endFreq && endFreq !== freq) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);
    }
    g.gain.setValueAtTime(volume || 0.18, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(bus);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function playNoise(duration, filterFreq, volume) {
    if (!ensureContext()) return;
    const now = ctx.currentTime;
    const bufferSize = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / bufferSize);
    }
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(filterFreq || 900, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(volume || 0.25, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(sfxGain);
    src.start(now);
  }

  function playCrystal(combo) {
    const pitch = 620 + Math.min((combo || 0) * 45, 480);
    playTone(pitch, pitch * 1.45, 0.14, 'triangle', 0.16);
    setTimeout(() => playTone(pitch * 1.5, pitch * 1.8, 0.12, 'sine', 0.1), 35);
  }

  function playPowerup() {
    playTone(330, 660, 0.18, 'triangle', 0.18);
    setTimeout(() => playTone(523, 1046, 0.22, 'sine', 0.15), 80);
  }

  function playShieldBreak() {
    playTone(540, 140, 0.28, 'sawtooth', 0.2);
    playNoise(0.24, 1400, 0.2);
  }

  function playHit() {
    playTone(180, 48, 0.32, 'sawtooth', 0.26);
    playNoise(0.32, 680, 0.3);
  }

  function playCrash() {
    playTone(150, 32, 0.55, 'sawtooth', 0.3);
    playNoise(0.65, 520, 0.42);
  }

  function playLevelUp() {
    const notes = [440, 554.37, 659.25, 880];
    notes.forEach((n, i) => {
      setTimeout(() => playTone(n, n * 1.02, 0.22, 'triangle', 0.14), i * 65);
    });
  }

  function playEventWarning() {
    playTone(760, 520, 0.18, 'square', 0.12);
    setTimeout(() => playTone(760, 520, 0.18, 'square', 0.12), 240);
  }

  function playHyperspace() {
    playTone(160, 920, 0.42, 'sawtooth', 0.14);
    playNoise(0.45, 2200, 0.14);
  }

  function playAccel(up) {
    if (up) playTone(210, 420, 0.12, 'triangle', 0.08);
    else playTone(320, 160, 0.12, 'sine', 0.08);
  }

  function playClick() {
    playTone(580, 740, 0.06, 'sine', 0.08);
  }

  function playUnlock() {
    [523.25, 659.25, 783.99, 1046.5].forEach((n, i) => {
      setTimeout(() => playTone(n, n, 0.24, 'triangle', 0.16), i * 70);
    });
  }

  function setMusicScale(scale) {
    if (Array.isArray(scale) && scale.length >= 6) currentScale = scale;
  }

  function setMusicIntensity(val) {
    musicIntensity = Math.max(0, Math.min(1, val));
  }

  function tickMusic() {
    if (!ctx || !musicPlaying || ctx.state !== 'running') return;
    const s = TR.Storage.get().settings;
    if (s.musicMuted || s.musicVolume <= 0.01) return;

    const step = musicStep % 16;
    const now = ctx.currentTime;

    // Bass pulse on quarter/eighth notes
    if (step % 2 === 0 || musicIntensity > 0.55) {
      const bassRoot = currentScale[step < 8 ? 0 : step < 12 ? 3 : 4] * 0.5;
      const osc = ctx.createOscillator();
      const filt = ctx.createBiquadFilter();
      const g = ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(bassRoot, now);
      filt.type = 'lowpass';
      filt.frequency.setValueAtTime(220 + musicIntensity * 520, now);
      g.gain.setValueAtTime(0.11, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.17);
      osc.connect(filt);
      filt.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.19);
    }

    // Arpeggio synth melody
    const arpOrder = [0, 2, 4, 5, 4, 2, 3, 6, 0, 2, 5, 7, 5, 4, 3, 1];
    const freq = currentScale[arpOrder[step] % currentScale.length];
    if (step % 2 === 1 || musicIntensity > 0.3) {
      const osc = ctx.createOscillator();
      const g = ctx.createGain();
      osc.type = musicIntensity > 0.65 ? 'square' : 'triangle';
      osc.frequency.setValueAtTime(freq * 2, now);
      g.gain.setValueAtTime(0.04 + musicIntensity * 0.04, now);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.14);
      osc.connect(g);
      g.connect(musicGain);
      osc.start(now);
      osc.stop(now + 0.16);
    }

    // Driving kick on downbeats & crisp hi-hat as intensity climbs
    if (step % 4 === 0) {
      const kOsc = ctx.createOscillator();
      const kg = ctx.createGain();
      kOsc.type = 'sine';
      kOsc.frequency.setValueAtTime(125, now);
      kOsc.frequency.exponentialRampToValueAtTime(38, now + 0.11);
      kg.gain.setValueAtTime(0.18, now);
      kg.gain.exponentialRampToValueAtTime(0.0001, now + 0.13);
      kOsc.connect(kg);
      kg.connect(musicGain);
      kOsc.start(now);
      kOsc.stop(now + 0.14);
    } else if (musicIntensity > 0.35 && step % 2 === 1) {
      const len = Math.floor(ctx.sampleRate * 0.04);
      const buf = ctx.createBuffer(1, len, ctx.sampleRate);
      const ch = buf.getChannelData(0);
      for (let i = 0; i < len; i++) ch[i] = (Math.random() * 2 - 1) * (1 - i / len);
      const src = ctx.createBufferSource();
      src.buffer = buf;
      const hp = ctx.createBiquadFilter();
      hp.type = 'highpass';
      hp.frequency.setValueAtTime(5500, now);
      const hg = ctx.createGain();
      hg.gain.setValueAtTime(0.04 * musicIntensity, now);
      src.connect(hp);
      hp.connect(hg);
      hg.connect(musicGain);
      src.start(now);
    }

    musicStep++;
  }

  function startMusic() {
    if (!ensureContext()) return;
    if (musicPlaying) return;
    musicPlaying = true;
    scheduleNextMusicLoop();
  }

  function scheduleNextMusicLoop() {
    clearTimeout(musicTimer);
    if (!musicPlaying) return;
    tickMusic();
    const intervalMs = Math.round(175 - musicIntensity * 55); // ~85 to 125+ BPM 16th-note feel
    musicTimer = setTimeout(scheduleNextMusicLoop, intervalMs);
  }

  function stopMusic() {
    musicPlaying = false;
    clearTimeout(musicTimer);
  }

  function suspend() {
    stopEngine();
    if (ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  }

  function resume() {
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
  }

  return {
    ensureContext,
    applySettings,
    startEngine,
    updateEngine,
    stopEngine,
    startMusic,
    stopMusic,
    setMusicScale,
    setMusicIntensity,
    suspend,
    resume,
    playCrystal,
    playPowerup,
    playShieldBreak,
    playHit,
    playCrash,
    playLevelUp,
    playEventWarning,
    playHyperspace,
    playAccel,
    playClick,
    playUnlock
  };
})();
