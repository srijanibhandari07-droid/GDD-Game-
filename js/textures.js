window.TR = window.TR || {};

TR.Textures = (function () {
  const cache = {};

  function makeCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    return [c, c.getContext('2d')];
  }

  function wrapTexture(canvas, isSrgb, rx, ry) {
    const t = new THREE.CanvasTexture(canvas);
    if (isSrgb) t.encoding = THREE.sRGBEncoding;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 8;
    if (rx || ry) t.repeat.set(rx || 1, ry || 1);
    return t;
  }

  function addNoise(ctx, count, size, w, h) {
    for (let i = 0; i < count; i++) {
      ctx.fillStyle = 'rgba(' + (Math.random() < 0.5 ? '255,255,255' : '0,0,0') + ',' + (Math.random() * 0.1) + ')';
      ctx.fillRect(Math.random() * (w || 512), Math.random() * (h || 512), Math.random() * size + 1, Math.random() * size + 1);
    }
  }

  function getGlowSpriteTexture() {
    if (cache.glowSprite) return cache.glowSprite;
    const [c, ctx] = makeCanvas(128, 128);
    const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,1)');
    grad.addColorStop(0.25, 'rgba(255,255,255,0.42)');
    grad.addColorStop(0.6, 'rgba(255,255,255,0.08)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
    cache.glowSprite = new THREE.CanvasTexture(c);
    return cache.glowSprite;
  }

  function getHazardTexture() {
    if (cache.hazard) return cache.hazard;
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#f2b705';
    ctx.fillRect(0, 0, 256, 256);
    ctx.fillStyle = '#15151a';
    for (let i = -256; i < 512; i += 64) {
      ctx.beginPath();
      ctx.moveTo(i, 0);
      ctx.lineTo(i + 32, 0);
      ctx.lineTo(i + 288, 256);
      ctx.lineTo(i + 256, 256);
      ctx.fill();
    }
    addNoise(ctx, 2000, 3, 256, 256);
    ctx.strokeStyle = '#15151a';
    ctx.lineWidth = 14;
    ctx.strokeRect(0, 0, 256, 256);
    cache.hazard = wrapTexture(c, true);
    return cache.hazard;
  }

  function getEnergyTexture() {
    if (cache.energy) return cache.energy;
    const [c, ctx] = makeCanvas(256, 256);
    ctx.fillStyle = '#101420';
    ctx.fillRect(0, 0, 256, 256);
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 3;
    for (let y = 0; y <= 256; y += 32) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(256, y);
      ctx.stroke();
    }
    for (let x = 0; x <= 256; x += 64) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, 256);
      ctx.stroke();
    }
    cache.energy = wrapTexture(c, true, 2, 2);
    return cache.energy;
  }

  function getWallTexture(style) {
    const key = 'wall_' + style;
    if (cache[key]) return cache[key];
    const [c, ctx] = makeCanvas(512, 512);

    if (style === 'reactor') {
      ctx.fillStyle = '#3b2c2a';
      ctx.fillRect(0, 0, 512, 512);
      addNoise(ctx, 7000, 3);
      ctx.fillStyle = 'rgba(10,8,8,0.45)';
      for (let y = 32; y < 512; y += 64) ctx.fillRect(24, y, 464, 18);
      ctx.strokeStyle = '#181111';
      ctx.lineWidth = 8;
      ctx.strokeRect(4, 4, 504, 504);
    } else if (style === 'matrix') {
      ctx.fillStyle = '#192f29';
      ctx.fillRect(0, 0, 512, 512);
      addNoise(ctx, 4000, 2);
      ctx.strokeStyle = 'rgba(160,255,215,0.22)';
      ctx.lineWidth = 2;
      for (let i = 0; i < 512; i += 64) {
        ctx.strokeRect(i, 0, 64, 512);
        ctx.beginPath();
        ctx.moveTo(0, i);
        ctx.lineTo(512, i);
        ctx.stroke();
      }
    } else if (style === 'frozen') {
      ctx.fillStyle = '#a8cbe8';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 65; i++) {
        ctx.fillStyle = 'rgba(255,255,255,' + (0.06 + Math.random() * 0.16) + ')';
        ctx.beginPath();
        const x = Math.random() * 512, y = Math.random() * 512;
        ctx.moveTo(x, y);
        ctx.lineTo(x + 60, y + 25);
        ctx.lineTo(x + 20, y + 75);
        ctx.closePath();
        ctx.fill();
      }
      ctx.strokeStyle = 'rgba(235,248,255,0.45)';
      ctx.lineWidth = 3;
      ctx.strokeRect(4, 4, 504, 504);
    } else if (style === 'solar') {
      ctx.fillStyle = '#4a321a';
      ctx.fillRect(0, 0, 512, 512);
      addNoise(ctx, 6000, 3);
      ctx.strokeStyle = 'rgba(255,210,120,0.25)';
      ctx.lineWidth = 3;
      for (let y = 0; y < 512; y += 64) {
        for (let x = 0; x < 512; x += 64) {
          ctx.strokeRect(x + 6, y + 6, 52, 52);
        }
      }
    } else if (style === 'cosmic') {
      ctx.fillStyle = '#121328';
      ctx.fillRect(0, 0, 512, 512);
      for (let i = 0; i < 220; i++) {
        ctx.fillStyle = 'rgba(220,235,255,' + (0.2 + Math.random() * 0.7) + ')';
        const r = Math.random() * 2 + 0.5;
        ctx.fillRect(Math.random() * 512, Math.random() * 512, r, r);
      }
      ctx.strokeStyle = 'rgba(130,150,255,0.12)';
      ctx.lineWidth = 2;
      ctx.strokeRect(2, 2, 508, 508);
    } else if (style === 'quantum') {
      ctx.fillStyle = '#2d254c';
      ctx.fillRect(0, 0, 512, 512);
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 3;
      for (let i = -256; i < 512; i += 64) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 512);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(i + 256, 0);
        ctx.lineTo(i, 512);
        ctx.stroke();
      }
    } else {
      // cyber default
      ctx.fillStyle = '#4a5272';
      ctx.fillRect(0, 0, 512, 512);
      addNoise(ctx, 8500, 3);
      for (let i = 0; i < 48; i++) {
        ctx.fillStyle = 'rgba(8,10,24,' + (0.05 + Math.random() * 0.12) + ')';
        ctx.fillRect(Math.random() * 512, 0, 2 + Math.random() * 9, 512);
      }
      ctx.strokeStyle = 'rgba(6,8,20,0.95)';
      ctx.lineWidth = 5;
      ctx.strokeRect(2, 2, 508, 508);
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(256, 0);
      ctx.lineTo(256, 512);
      ctx.moveTo(0, 256);
      ctx.lineTo(512, 256);
      ctx.stroke();
      for (const x of [18, 238, 274, 494]) {
        for (const y of [18, 238, 274, 494]) {
          ctx.fillStyle = '#232842';
          ctx.beginPath();
          ctx.arc(x, y, 5, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.beginPath();
          ctx.arc(x - 1.5, y - 1.5, 2, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    cache[key] = wrapTexture(c, true, 8, 36);
    return cache[key];
  }

  function getGlowMapTexture(style) {
    const key = 'glowmap_' + style;
    if (cache[key]) return cache[key];
    const [c, ctx] = makeCanvas(512, 512);
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, 512, 512);

    if (style === 'matrix') {
      ctx.fillStyle = '#ffffff';
      for (let x = 32; x < 512; x += 128) ctx.fillRect(x, 0, 5, 512);
      ctx.fillStyle = '#999999';
      for (let y = 0; y < 512; y += 64) ctx.fillRect(0, y, 512, 4);
    } else if (style === 'frozen') {
      ctx.strokeStyle = '#dddddd';
      ctx.lineWidth = 4;
      for (let i = 0; i < 512; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 64, 256);
        ctx.lineTo(i, 512);
        ctx.stroke();
      }
    } else if (style === 'solar') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(250, 0, 12, 512);
      ctx.fillStyle = '#aaaaaa';
      for (let y = 16; y < 512; y += 64) {
        ctx.fillRect(100, y, 18, 22);
        ctx.fillRect(394, y, 18, 22);
      }
    } else if (style === 'quantum') {
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 5;
      for (let i = -256; i < 512; i += 128) {
        ctx.beginPath();
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 256, 512);
        ctx.stroke();
      }
    } else {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(252, 0, 8, 512);
      ctx.fillStyle = '#bbbbbb';
      for (let y = 0; y < 512; y += 64) ctx.fillRect(124, y, 5, 32);
      for (let y = 32; y < 512; y += 64) ctx.fillRect(380, y, 5, 32);
    }

    cache[key] = wrapTexture(c, true, 8, 36);
    return cache[key];
  }

  return {
    getGlowSpriteTexture,
    getHazardTexture,
    getEnergyTexture,
    getWallTexture,
    getGlowMapTexture
  };
})();
