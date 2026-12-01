// Textures générées au canvas (pas de fichiers image externes).
const Tex = (() => {
  const cache = {};
  const R = (i) => World.rnd(i);

  function canvas(w, h, draw) {
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    draw(c.getContext('2d'), w, h);
    return c;
  }
  function tex(c, color = true) {
    const t = new THREE.CanvasTexture(c);
    if (color) t.encoding = THREE.sRGBEncoding;
    t.anisotropy = 8;
    return t;
  }
  function memo(key, make) { if (!cache[key]) cache[key] = make(); return cache[key]; }

  // bruit "value noise" multi-échelle, pour des surfaces naturelles
  function valueNoise(size, seed, octaves = 5) {
    const out = new Float32Array(size * size);
    let amp = 1, total = 0;
    for (let o = 0; o < octaves; o++) {
      const cells = 4 << o;
      const grid = [];
      for (let i = 0; i < (cells + 1) * (cells + 1); i++) grid.push(R(seed * 1000 + o * 97 + (i % (cells + 1)) * 13 + Math.floor(i / (cells + 1)) * 7919));
      // la grille boucle pour une texture répétable
      const g = (x, y) => grid[(y % cells) * (cells + 1) + (x % cells)];
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const fx = x / size * cells, fy = y / size * cells;
        const ix = Math.floor(fx), iy = Math.floor(fy);
        let tx = fx - ix, ty = fy - iy;
        tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const v = (g(ix, iy) * (1 - tx) + g(ix + 1, iy) * tx) * (1 - ty) + (g(ix, iy + 1) * (1 - tx) + g(ix + 1, iy + 1) * tx) * ty;
        out[y * size + x] += v * amp;
      }
      total += amp; amp *= 0.55;
    }
    for (let i = 0; i < out.length; i++) out[i] /= total;
    return out;
  }
  function hex(h) { const v = parseInt(h.slice(1), 16); return [(v >> 16) & 255, (v >> 8) & 255, v & 255]; }
  function noiseTex(key, size, c1, c2, seed, extra) {
    return memo(key, () => {
      const t = tex(canvas(size, size, (ctx) => {
        const n = valueNoise(size, seed);
        const img = ctx.createImageData(size, size);
        const a = hex(c1), b = hex(c2);
        for (let i = 0; i < n.length; i++) {
          const k = Math.min(1, Math.max(0, (n[i] - 0.3) * 2.2));
          img.data[i * 4] = a[0] + (b[0] - a[0]) * k;
          img.data[i * 4 + 1] = a[1] + (b[1] - a[1]) * k;
          img.data[i * 4 + 2] = a[2] + (b[2] - a[2]) * k;
          img.data[i * 4 + 3] = 255;
        }
        ctx.putImageData(img, 0, 0);
        if (extra) extra(ctx, size);
      }));
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
  }

  const grass = () => noiseTex('grass', 512, '#3f7d2c', '#78b54a', 1, (ctx, s) => {
    for (let i = 0; i < 2500; i++) {
      ctx.strokeStyle = R(i) > 0.5 ? 'rgba(40,90,25,0.5)' : 'rgba(140,190,80,0.45)';
      ctx.lineWidth = 1.5;
      const x = R(i + 1) * s, y = R(i + 2) * s;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + (R(i + 3) - 0.5) * 6, y - 4 - R(i + 4) * 8); ctx.stroke();
    }
  });
  const paving = () => noiseTex('paving', 512, '#9a9a96', '#c4c3bd', 2, (ctx, s) => {
    ctx.strokeStyle = 'rgba(60,60,58,0.55)'; ctx.lineWidth = 3;
    const n = 8, st = s / n;
    for (let i = 0; i <= n; i++) { ctx.beginPath(); ctx.moveTo(0, i * st); ctx.lineTo(s, i * st); ctx.stroke(); }
    for (let r = 0; r < n; r++) for (let i = 0; i <= n; i++) {
      const x = i * st + (r % 2 ? st / 2 : 0);
      ctx.beginPath(); ctx.moveTo(x, r * st); ctx.lineTo(x, (r + 1) * st); ctx.stroke();
    }
    for (let i = 0; i < 40; i++) { ctx.fillStyle = 'rgba(40,40,40,0.12)'; ctx.beginPath(); ctx.arc(R(i + 50) * s, R(i + 51) * s, 6 + R(i + 52) * 20, 0, Math.PI * 2); ctx.fill(); }
  });
  const asphalt = () => noiseTex('asphalt', 512, '#2a2c30', '#4a4d52', 3, (ctx, s) => {
    for (let i = 0; i < 4000; i++) { ctx.fillStyle = R(i) > 0.5 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.15)'; ctx.fillRect(R(i + 1) * s, R(i + 2) * s, 2, 2); }
    ctx.strokeStyle = 'rgba(15,15,15,0.6)'; ctx.lineWidth = 2;
    for (let c = 0; c < 4; c++) {
      let x = R(c + 90) * s, y = R(c + 91) * s;
      ctx.beginPath(); ctx.moveTo(x, y);
      for (let k = 0; k < 12; k++) { x += (R(c * 30 + k) - 0.5) * 40; y += (R(c * 40 + k) - 0.3) * 30; ctx.lineTo(x, y); }
      ctx.stroke();
    }
  });
  const sand = () => noiseTex('sand', 512, '#c9a36a', '#f0d6a0', 4, (ctx, s) => {
    ctx.strokeStyle = 'rgba(150,115,60,0.18)'; ctx.lineWidth = 3;
    for (let y = 0; y < s; y += 14) {
      ctx.beginPath();
      for (let x = 0; x <= s; x += 16) ctx.lineTo(x, y + Math.sin(x / 40 + y) * 5);
      ctx.stroke();
    }
  });
  const regolith = () => noiseTex('regolith', 512, '#6e6e6e', '#b0aeaa', 5, (ctx, s) => {
    for (let i = 0; i < 60; i++) {
      const x = R(i) * s, y = R(i + 1) * s, r = 4 + R(i + 2) * 18;
      ctx.strokeStyle = 'rgba(40,40,40,0.35)'; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fill();
    }
  });

  // façades d'immeubles
  function facade(style, night) {
    return memo(`facade-${style}-${night}`, () => {
      const t = tex(canvas(128, 128, (ctx) => {
        const wall = ['#b9b2a6', '#8d99a6', '#c7a98a', '#7a8590', '#9a5a44', '#a9b8c8'][style];
        ctx.fillStyle = night ? '#000' : wall; ctx.fillRect(0, 0, 128, 128);
        if (!night && style === 4) { // briques
          ctx.strokeStyle = 'rgba(60,30,20,0.35)'; ctx.lineWidth = 1;
          for (let y = 0; y < 128; y += 6) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(128, y); ctx.stroke(); }
        }
        if (!night && style === 5) { // tour vitrée : bandes verticales
          for (let x = 0; x < 128; x += 16) { const g = ctx.createLinearGradient(x, 0, x + 16, 128); g.addColorStop(0, '#c9d6e2'); g.addColorStop(1, '#7f93a8'); ctx.fillStyle = g; ctx.fillRect(x + 1, 0, 14, 128); }
          ctx.fillStyle = 'rgba(255,255,255,0.15)'; for (let y = 0; y < 128; y += 10) ctx.fillRect(0, y, 128, 1);
          return;
        }
        if (!night) {
          for (let i = 0; i < 300; i++) { ctx.fillStyle = `rgba(0,0,0,${R(i + style) * 0.06})`; ctx.fillRect(R(i + 1) * 128, R(i + 2) * 128, 3, 3); }
          ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(0, 60, 128, 4); ctx.fillRect(0, 124, 128, 4);
        }
        for (let y = 0; y < 2; y++) for (let x = 0; x < 2; x++) {
          const wx = 14 + x * 64, wy = 12 + y * 64;
          const lit = R(style * 31 + x * 7 + y * 13) > 0.4;
          if (night) {
            ctx.fillStyle = lit ? (R(x + y + style) > 0.5 ? '#ffd58a' : '#cfe3ff') : '#000';
            ctx.fillRect(wx, wy, 36, 42);
          } else {
            ctx.fillStyle = '#555'; ctx.fillRect(wx - 3, wy - 3, 42, 48);
            const g = ctx.createLinearGradient(wx, wy, wx + 36, wy + 42);
            g.addColorStop(0, '#9fc3df'); g.addColorStop(0.5, '#4f7593'); g.addColorStop(1, '#2d4659');
            ctx.fillStyle = g; ctx.fillRect(wx, wy, 36, 42);
            ctx.fillStyle = 'rgba(255,255,255,0.25)'; ctx.fillRect(wx + 2, wy + 2, 8, 38);
            ctx.fillStyle = '#666'; ctx.fillRect(wx + 17, wy, 2, 42);
          }
        }
      }), !night);
      t.wrapS = t.wrapT = THREE.RepeatWrapping;
      return t;
    });
  }

  // ---------- visages (transparents, posés sur la tête ronde) ----------
  function drawFace(ctx, kind, iris) {
    const S = 256;
    ctx.clearRect(0, 0, S, S);
    ctx.translate(128, 140); ctx.scale(1.35, 1.35); ctx.translate(-128, -140);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    const EY = 112, EX = 50;
    const eye = (side, open = 1, look = [0, 0], small = false) => {
      const x = 128 + side * EX, y = EY;
      if (open <= 0.1) {
        ctx.strokeStyle = '#2b1a12'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.arc(x, y - 4, 18, 0.25, Math.PI - 0.25); ctx.stroke();
        return;
      }
      ctx.save();
      ctx.beginPath(); ctx.ellipse(x, y, 21, 15 * open, 0, 0, Math.PI * 2); ctx.clip();
      ctx.fillStyle = '#fbfbfb'; ctx.fillRect(x - 25, y - 20, 50, 40);
      const ir = small ? 7 : 11;
      ctx.fillStyle = iris; ctx.beginPath(); ctx.arc(x + look[0], y + look[1], ir, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#0d0d0d'; ctx.beginPath(); ctx.arc(x + look[0], y + look[1], ir * 0.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x + look[0] + 4, y + look[1] - 4, 3, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = 'rgba(0,0,0,0.12)'; ctx.fillRect(x - 25, y - 20, 50, 7);
      ctx.restore();
      ctx.strokeStyle = '#2b1a12'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.ellipse(x, y, 21, 15 * open, 0, Math.PI * 1.05, Math.PI * 1.95); ctx.stroke();
    };
    const brow = (side, lift = 0, tilt = 0) => {
      ctx.strokeStyle = '#3b2416'; ctx.lineWidth = 7;
      const x = 128 + side * EX, y = EY - 30 - lift;
      ctx.beginPath(); ctx.moveTo(x - 18, y + side * tilt); ctx.quadraticCurveTo(x, y - 5, x + 18, y - side * tilt); ctx.stroke();
    };
    const blush = (a = 0.18) => {
      ctx.fillStyle = `rgba(230,90,90,${a})`;
      for (const s of [-1, 1]) { ctx.beginPath(); ctx.ellipse(128 + s * 66, 158, 18, 10, 0, 0, Math.PI * 2); ctx.fill(); }
    };
    const MY = 182;
    const lips = '#a8524a';
    switch (kind) {
      case 'smile': case 'blink':
        if (kind === 'blink') { eye(-1, 0); eye(1, 0); } else { eye(-1); eye(1); }
        brow(-1); brow(1); blush(0.12);
        ctx.strokeStyle = lips; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(100, MY - 4); ctx.quadraticCurveTo(128, MY + 14, 156, MY - 4); ctx.stroke();
        break;
      case 'happy':
        eye(-1, 0.75); eye(1, 0.75); brow(-1, 4); brow(1, 4); blush(0.25);
        ctx.fillStyle = '#5a1f1f';
        ctx.beginPath(); ctx.moveTo(96, MY - 10); ctx.quadraticCurveTo(128, MY + 34, 160, MY - 10); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(104, MY - 10, 48, 9);
        ctx.fillStyle = '#e57373'; ctx.beginPath(); ctx.ellipse(128, MY + 10, 14, 6, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'talk':
        eye(-1); eye(1); brow(-1, 2); brow(1, 2); blush(0.1);
        ctx.fillStyle = '#5a1f1f'; ctx.beginPath(); ctx.ellipse(128, MY, 18, 11, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(114, MY - 11, 28, 5);
        break;
      case 'surprise':
        eye(-1, 1.25, [0, -2], true); eye(1, 1.25, [0, -2], true); brow(-1, 14); brow(1, 14);
        ctx.fillStyle = '#5a1f1f'; ctx.beginPath(); ctx.ellipse(128, MY + 2, 12, 17, 0, 0, Math.PI * 2); ctx.fill();
        break;
      case 'scared':
        eye(-1, 1.3, [3, 0], true); eye(1, 1.3, [-3, 0], true); brow(-1, 12, -8); brow(1, 12, -8);
        ctx.fillStyle = '#5a1f1f';
        ctx.beginPath(); ctx.moveTo(100, MY + 8); ctx.quadraticCurveTo(128, MY - 22, 156, MY + 8); ctx.quadraticCurveTo(128, MY + 2, 100, MY + 8); ctx.fill();
        ctx.fillStyle = '#fff'; ctx.fillRect(110, MY - 6, 36, 6);
        break;
      case 'choke':
        eye(-1, 1.35, [0, 0], true); eye(1, 1.35, [0, 0], true); brow(-1, 6, -10); brow(1, 6, -10);
        ctx.fillStyle = 'rgba(255,255,255,0.25)';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.arc(128 + s * 62, 165, 20, 0, Math.PI * 2); ctx.fill(); }
        ctx.strokeStyle = lips; ctx.lineWidth = 7;
        ctx.beginPath(); ctx.moveTo(108, MY);
        for (let k = 1; k <= 6; k++) ctx.lineTo(108 + k * 7, MY + (k % 2 ? -5 : 5));
        ctx.stroke();
        break;
      case 'ko':
        for (const s of [-1, 1]) {
          ctx.strokeStyle = '#2b1a12'; ctx.lineWidth = 6;
          const x = 128 + s * EX;
          ctx.beginPath(); ctx.moveTo(x - 12, EY - 12); ctx.lineTo(x + 12, EY + 12); ctx.moveTo(x + 12, EY - 12); ctx.lineTo(x - 12, EY + 12); ctx.stroke();
        }
        brow(-1, -4); brow(1, -4);
        ctx.fillStyle = '#5a1f1f'; ctx.beginPath(); ctx.ellipse(128, MY, 14, 7, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e57373'; ctx.beginPath(); ctx.ellipse(138, MY + 9, 8, 10, 0.3, 0, Math.PI * 2); ctx.fill();
        break;
      case 'sleep':
        eye(-1, 0); eye(1, 0); brow(-1, -2); brow(1, -2); blush(0.15);
        ctx.strokeStyle = lips; ctx.lineWidth = 5; ctx.beginPath(); ctx.ellipse(128, MY, 6, 5, 0, 0, Math.PI * 2); ctx.stroke();
        break;
      case 'cool':
        ctx.fillStyle = '#111';
        for (const s of [-1, 1]) { ctx.beginPath(); ctx.roundRect(128 + s * EX - 28, EY - 18, 56, 34, 10); ctx.fill(); }
        ctx.fillRect(110, EY - 14, 36, 6);
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        for (const s of [-1, 1]) ctx.fillRect(128 + s * EX - 18, EY - 12, 10, 6);
        brow(-1, 10); brow(1, 2);
        ctx.strokeStyle = lips; ctx.lineWidth = 6;
        ctx.beginPath(); ctx.moveTo(108, MY); ctx.quadraticCurveTo(136, MY + 8, 158, MY - 8); ctx.stroke();
        break;
      case 'hot':
        eye(-1, 0.45, [0, 3]); eye(1, 0.45, [0, 3]); brow(-1, 4, -6); brow(1, 4, -6); blush(0.4);
        ctx.fillStyle = '#5a1f1f'; ctx.beginPath(); ctx.ellipse(128, MY, 16, 10, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#e57373'; ctx.beginPath(); ctx.ellipse(128, MY + 12, 10, 12, 0, 0, Math.PI * 2); ctx.fill();
        break;
    }
  }
  function face(kind, iris = '#5d3a1a') {
    return memo(`face-${kind}-${iris}`, () => tex(canvas(256, 256, (ctx) => drawFace(ctx, kind, iris))));
  }

  // ---------- particules / lueurs ----------
  function glow(color = '255,255,255') {
    return memo('glow-' + color, () => tex(canvas(128, 128, (ctx) => {
      const g = ctx.createRadialGradient(64, 64, 0, 64, 64, 64);
      g.addColorStop(0, `rgba(${color},1)`); g.addColorStop(0.2, `rgba(${color},0.7)`); g.addColorStop(0.5, `rgba(${color},0.18)`); g.addColorStop(1, `rgba(${color},0)`);
      ctx.fillStyle = g; ctx.fillRect(0, 0, 128, 128);
    })));
  }
  function smoke() {
    return memo('smoke', () => tex(canvas(128, 128, (ctx) => {
      const n = valueNoise(128, 9, 4);
      const img = ctx.createImageData(128, 128);
      for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
        const d = Math.hypot(x - 64, y - 64) / 64;
        const fall = Math.max(0, 1 - d * d);
        const v = n[y * 128 + x];
        const a = Math.max(0, Math.min(1, (v * 1.6 - 0.35) * fall * 1.4));
        const i = (y * 128 + x) * 4;
        const shade = 200 + v * 55;
        img.data[i] = shade; img.data[i + 1] = shade; img.data[i + 2] = shade; img.data[i + 3] = a * 255;
      }
      ctx.putImageData(img, 0, 0);
    })));
  }
  function earth() {
    return memo('earth', () => tex(canvas(1024, 512, (ctx) => {
      const n = valueNoise(256, 21, 6);
      const img = ctx.createImageData(1024, 512);
      for (let y = 0; y < 512; y++) for (let x = 0; x < 1024; x++) {
        const v = n[(y % 256) * 256 + (x % 256)] * 0.6 + n[((y * 3) % 256) * 256 + ((x * 3 + 50) % 256)] * 0.4;
        const lat = Math.abs(y - 256) / 256;
        let c;
        if (lat > 0.86) c = [240, 245, 250];
        else if (v > 0.53) c = lat < 0.35 && v > 0.6 ? [190, 160, 100] : [60 + v * 60, 120 + v * 40, 50];
        else c = [20, 60 + v * 60, 140 + v * 60];
        const i = (y * 1024 + x) * 4;
        img.data[i] = c[0]; img.data[i + 1] = c[1]; img.data[i + 2] = c[2]; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      ctx.fillStyle = 'rgba(255,255,255,0.5)';
      for (let i = 0; i < 90; i++) { ctx.beginPath(); ctx.ellipse(R(i + 50) * 1024, R(i + 60) * 512, 30 + R(i) * 50, 6 + R(i + 1) * 8, R(i + 2), 0, Math.PI * 2); ctx.fill(); }
    })));
  }
  function moon() {
    return memo('moon', () => tex(canvas(512, 256, (ctx) => {
      const n = valueNoise(256, 33, 5);
      const img = ctx.createImageData(512, 256);
      for (let y = 0; y < 256; y++) for (let x = 0; x < 512; x++) {
        const v = 170 + n[y * 256 + (x % 256)] * 80;
        const i = (y * 512 + x) * 4;
        img.data[i] = v; img.data[i + 1] = v; img.data[i + 2] = v - 8; img.data[i + 3] = 255;
      }
      ctx.putImageData(img, 0, 0);
      for (let i = 0; i < 60; i++) {
        const x = R(i + 1) * 512, y = R(i + 2) * 256, r = 3 + R(i + 3) * 16;
        ctx.fillStyle = 'rgba(80,80,80,0.25)'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.2)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x - 1, y - 1, r, Math.PI, Math.PI * 1.6); ctx.stroke();
      }
    })));
  }
  function stripes() {
    return memo('stripes', () => tex(canvas(256, 64, (ctx) => {
      for (let i = 0; i < 8; i++) { ctx.fillStyle = i % 2 ? '#f5f5f5' : '#d32f2f'; ctx.fillRect(i * 32, 0, 32, 64); }
    })));
  }
  function bark() { return noiseTex('bark', 128, '#4a3424', '#7a5a3e', 7); }

  return { stripes, face, glow, smoke, earth, moon, grass, paving, asphalt, sand, regolith, facade, bark };
})();
