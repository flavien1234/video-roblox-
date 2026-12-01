// Textures générées au canvas (pas de fichiers image externes).
const Tex = (() => {
  const cache = {};
  const SKIN = '#f5cd30';

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function tex(c, srgb = false) {
    const t = new THREE.CanvasTexture(c);
    if (srgb) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 4;
    return t;
  }

  // ---------- visages ----------
  function drawFace(ctx, kind) {
    ctx.fillStyle = SKIN; ctx.fillRect(0, 0, 128, 128);
    ctx.translate(64, 70);
    ctx.scale(2, 2);
    ctx.fillStyle = '#111'; ctx.strokeStyle = '#111'; ctx.lineWidth = 3.5; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const eye = (x, y, w = 7, h = 11) => { ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 3); ctx.fill(); };
    const shine = (x, y) => { ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, 1.6, 0, Math.PI * 2); ctx.fill(); ctx.fillStyle = '#111'; };
    switch (kind) {
      case 'ko':
        for (const ex of [-11, 11]) { ctx.beginPath(); ctx.moveTo(ex - 6, -12); ctx.lineTo(ex + 6, 0); ctx.moveTo(ex + 6, -12); ctx.lineTo(ex - 6, 0); ctx.stroke(); }
        ctx.beginPath(); ctx.moveTo(-9, 12); ctx.quadraticCurveTo(0, 8, 9, 12); ctx.stroke();
        break;
      case 'sleep':
        ctx.beginPath(); ctx.arc(-11, -6, 6, 0.2, Math.PI - 0.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(11, -6, 6, 0.2, Math.PI - 0.2); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 12, 3.5, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'scared':
        ctx.fillStyle = '#fff';
        for (const ex of [-11, 11]) { ctx.beginPath(); ctx.arc(ex, -6, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#111'; eye(-11, -5, 5, 5); eye(11, -5, 5, 5);
        ctx.beginPath(); ctx.moveTo(-19, -19); ctx.lineTo(-5, -22); ctx.moveTo(19, -19); ctx.lineTo(5, -22); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 14, 6, 8, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'choke':
        eye(-11, -6, 9, 9); eye(11, -6, 9, 9); shine(-9, -8); shine(13, -8);
        ctx.fillStyle = 'rgba(255,255,255,0.3)';
        ctx.beginPath(); ctx.arc(-19, 9, 7, 0, Math.PI * 2); ctx.arc(19, 9, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath(); ctx.moveTo(-10, 13);
        for (let k = 0; k <= 4; k++) ctx.lineTo(-10 + k * 5, 13 + (k % 2 ? -3 : 3));
        ctx.stroke();
        break;
      case 'happy':
        ctx.beginPath(); ctx.arc(-11, -4, 5, Math.PI + 0.3, -0.3); ctx.stroke();
        ctx.beginPath(); ctx.arc(11, -4, 5, Math.PI + 0.3, -0.3); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 5, 12, 0.1, Math.PI - 0.1); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#e53950'; ctx.beginPath(); ctx.ellipse(0, 13, 6, 3, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'cool':
        ctx.beginPath(); ctx.roundRect(-23, -13, 20, 11, 3); ctx.roundRect(3, -13, 20, 11, 3); ctx.fill();
        ctx.fillRect(-5, -11, 10, 3);
        ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(-20, -11, 5, 3); ctx.fillRect(6, -11, 5, 3);
        ctx.beginPath(); ctx.arc(3, 7, 9, 0.2, Math.PI - 0.7); ctx.stroke();
        break;
      case 'hot':
        ctx.beginPath(); ctx.moveTo(-18, -7); ctx.lineTo(-5, -4); ctx.moveTo(18, -7); ctx.lineTo(5, -4); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 13, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff5c8a'; ctx.beginPath(); ctx.ellipse(0, 19, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'surprise':
        eye(-11, -6, 8, 13); eye(11, -6, 8, 13); shine(-9, -9); shine(13, -9);
        ctx.beginPath(); ctx.moveTo(-17, -18); ctx.lineTo(-6, -20); ctx.moveTo(17, -18); ctx.lineTo(6, -20); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 13, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'talk':
        eye(-11, -6); eye(11, -6); shine(-9, -9); shine(13, -9);
        ctx.beginPath(); ctx.ellipse(0, 10, 8, 5, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'blink':
        ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-6, -6); ctx.moveTo(6, -6); ctx.lineTo(16, -6); ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 3, 11, 0.35, Math.PI - 0.35); ctx.stroke();
        break;
      default: // smile
        eye(-11, -6); eye(11, -6); shine(-9, -9); shine(13, -9);
        ctx.beginPath(); ctx.arc(0, 3, 11, 0.35, Math.PI - 0.35); ctx.stroke();
    }
  }
  function face(kind) {
    const key = 'face-' + kind;
    if (!cache[key]) cache[key] = tex(canvas(128, 128, (ctx) => drawFace(ctx, kind)));
    return cache[key];
  }

  // ---------- divers ----------
  function glow(color = '255,255,255') {
    const key = 'glow-' + color;
    if (!cache[key]) cache[key] = tex(canvas(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.25, `rgba(${color},0.6)`); g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    }));
    return cache[key];
  }
  function smoke() {
    if (!cache.smoke) cache.smoke = tex(canvas(128, 128, (ctx) => {
      for (let i = 0; i < 14; i++) {
        const x = 64 + (World.rnd(i) - 0.5) * 50, y = 64 + (World.rnd(i + 9) - 0.5) * 50, r = 20 + World.rnd(i + 3) * 26;
        const g = ctx.createRadialGradient(x, y, 0, x, y, r);
        g.addColorStop(0, 'rgba(255,255,255,0.35)'); g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
      }
    }));
    return cache.smoke;
  }
  function windows(night) {
    const key = 'win-' + night;
    if (!cache[key]) {
      const c = canvas(64, 128, (ctx) => {
        ctx.fillStyle = night ? '#000' : '#7d8ba0'; ctx.fillRect(0, 0, 64, 128);
        for (let y = 0; y < 4; y++) for (let x = 0; x < 2; x++) {
          const lit = World.rnd(x * 7 + y * 13 + 3) > 0.45;
          ctx.fillStyle = night ? (lit ? '#ffd27a' : '#000') : '#bcd7f0';
          ctx.fillRect(8 + x * 30, 8 + y * 30, 18, 22);
          if (!night) { ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.fillRect(8 + x * 30, 8 + y * 30, 6, 22); }
        }
      });
      const t = tex(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      t.magFilter = THREE.NearestFilter;
      cache[key] = t;
    }
    return cache[key];
  }
  function noise(base, spots, size = 256, n = 900, key) {
    key = key || 'noise-' + base + spots.join();
    if (!cache[key]) {
      const t = tex(canvas(size, size, (ctx) => {
        ctx.fillStyle = base; ctx.fillRect(0, 0, size, size);
        for (let i = 0; i < n; i++) {
          ctx.fillStyle = spots[i % spots.length];
          const s = 2 + World.rnd(i + 5) * 6;
          ctx.fillRect(World.rnd(i) * size, World.rnd(i + 1000) * size, s, s);
        }
      }));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      cache[key] = t;
    }
    return cache[key];
  }
  function earth() {
    if (!cache.earth) cache.earth = tex(canvas(512, 256, (ctx) => {
      ctx.fillStyle = '#1565c0'; ctx.fillRect(0, 0, 512, 256);
      for (let i = 0; i < 26; i++) {
        const x = World.rnd(i) * 512, y = 40 + World.rnd(i + 3) * 176, r = 14 + World.rnd(i + 7) * 40;
        ctx.fillStyle = World.rnd(i + 2) > 0.3 ? '#3f9b45' : '#c9a86b';
        ctx.beginPath(); ctx.ellipse(x, y, r * 1.4, r, World.rnd(i + 8) * 3, 0, Math.PI * 2); ctx.fill();
      }
      ctx.fillStyle = '#f5f8ff'; ctx.fillRect(0, 0, 512, 22); ctx.fillRect(0, 236, 512, 20);
      ctx.fillStyle = 'rgba(255,255,255,0.55)';
      for (let i = 0; i < 40; i++) { ctx.beginPath(); ctx.ellipse(World.rnd(i + 50) * 512, World.rnd(i + 60) * 256, 30, 6, 0, 0, Math.PI * 2); ctx.fill(); }
    }));
    return cache.earth;
  }
  function moon() {
    if (!cache.moon) cache.moon = tex(canvas(256, 128, (ctx) => {
      ctx.fillStyle = '#e8e6d9'; ctx.fillRect(0, 0, 256, 128);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = World.rnd(i) > 0.5 ? '#c9c5b3' : '#d6d2c0';
        ctx.beginPath(); ctx.arc(World.rnd(i + 1) * 256, World.rnd(i + 2) * 128, 3 + World.rnd(i + 3) * 14, 0, Math.PI * 2); ctx.fill();
      }
    }));
    return cache.moon;
  }

  return { face, glow, smoke, windows, noise, earth, moon, SKIN };
})();
