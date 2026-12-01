// Décors, actions des personnages et effets spéciaux.
// Tout est calculé à partir du temps (pas d'état), donc on peut "seek" n'importe où.
const World = (() => {
  const W = 1080, H = 1920, GROUND = 1650;

  const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);

  // ---------- CIEL ----------
  const SKIES = {
    day: ['#3d9cff', '#bfe6ff'],
    sunset: ['#ff6a5c', '#ffc27a'],
    night: ['#070b26', '#283070'],
    black: ['#000000', '#07070d'],
    storm: ['#30353f', '#7a808c'],
    red: ['#4a0606', '#ff5a2a'],
    space: ['#000000', '#05051a'],
    green: ['#0b3d2a', '#7be3a4'],
  };
  function skyColors(sky, t, dur) {
    const parts = String(sky || 'day').split('>');
    const a = SKIES[parts[0]] || SKIES.day;
    if (parts.length < 2) return a;
    const b = SKIES[parts[1]] || SKIES.day;
    const k = ease(clamp(t / Math.min(dur * 0.5, 2.5), 0, 1));
    return [Blocky.mix(a[0], b[0], k), Blocky.mix(a[1], b[1], k)];
  }
  function skyIsDark(sky, t, dur) {
    const parts = String(sky || 'day').split('>');
    const last = (parts.length > 1 && t > Math.min(dur * 0.5, 2.5) * 0.5) ? parts[1] : parts[0];
    return ['night', 'black', 'space'].includes(last);
  }

  function drawSky(ctx, scene, t) {
    const [c1, c2] = skyColors(scene.sky, t, scene.dur);
    const g = ctx.createLinearGradient(0, 0, 0, GROUND);
    g.addColorStop(0, c1); g.addColorStop(1, c2);
    ctx.fillStyle = g;
    ctx.fillRect(-60, -60, W + 120, H + 120);
  }

  function drawStars(ctx, t, alpha = 1) {
    ctx.save();
    for (let i = 0; i < 120; i++) {
      const x = rnd(i) * W, y = rnd(i + 500) * (GROUND - 300);
      const tw = 0.5 + 0.5 * Math.sin(t * 3 + i);
      ctx.globalAlpha = alpha * (0.4 + 0.6 * tw);
      ctx.fillStyle = '#fff';
      const s = 2 + rnd(i + 900) * 3;
      ctx.fillRect(x, y, s, s);
    }
    ctx.restore();
  }

  // ---------- DÉCORS ----------
  function cityBuildings(ctx, scene, t, dark) {
    const fx = scene.fx || [];
    const collapse = fx.includes('collapse');
    const cracks = fx.includes('cracks') || collapse;
    let x = -40;
    for (let i = 0; i < 9; i++) {
      const w = 110 + rnd(i) * 90;
      const h = 380 + rnd(i + 20) * 520;
      let sink = 0, tilt = 0;
      if (collapse) {
        const st = clamp((t - 0.4 - rnd(i + 3) * 1.2) / 1.6, 0, 1);
        sink = ease(st) * h * 0.85;
        tilt = (rnd(i + 7) - 0.5) * 0.35 * st;
      }
      ctx.save();
      ctx.translate(x + w / 2, GROUND - 120);
      ctx.rotate(tilt);
      const top = -h + sink;
      ctx.fillStyle = dark ? Blocky.mix('#1f2633', '#323c4d', rnd(i + 40)) : Blocky.mix('#5c6b80', '#8c9bb0', rnd(i + 40));
      ctx.fillRect(-w / 2, top, w, h - sink);
      // fenêtres
      for (let wy = top + 24; wy < -30; wy += 52) {
        for (let wx = -w / 2 + 16; wx < w / 2 - 30; wx += 38) {
          const lit = rnd(i * 100 + wx + wy * 3) > (dark ? 0.45 : 0.7);
          ctx.fillStyle = lit ? (dark ? '#ffe082' : '#e3f2fd') : (dark ? '#1a1f2b' : '#9fb3c8');
          ctx.fillRect(wx, wy, 20, 28);
        }
      }
      if (cracks) {
        ctx.strokeStyle = '#1b1b1b';
        ctx.lineWidth = 5;
        ctx.beginPath();
        let cx = (rnd(i + 70) - 0.5) * w * 0.5, cy = top + 10;
        ctx.moveTo(cx, cy);
        const grow = clamp(t / 1.5, 0, 1);
        for (let k = 0; k < 8 * grow; k++) { cx += (rnd(i * 13 + k) - 0.5) * 50; cy += h / 10; ctx.lineTo(cx, cy); }
        ctx.stroke();
      }
      ctx.restore();
      if (collapse && sink > 5) {
        // poussière
        for (let k = 0; k < 6; k++) {
          ctx.fillStyle = `rgba(180,170,150,${0.35 * clamp(sink / h, 0, 1)})`;
          ctx.beginPath();
          ctx.arc(x + rnd(i * 9 + k) * w, GROUND - 120 - rnd(k + i) * 60, 40 + rnd(k * 3 + i) * 40, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      x += w + 6;
    }
  }

  function drawGroundCity(ctx, dark) {
    ctx.fillStyle = dark ? '#2b3a26' : '#6abf4b';
    ctx.fillRect(-60, GROUND - 120, W + 120, 40);
    ctx.fillStyle = dark ? '#222' : '#555b63';
    ctx.fillRect(-60, GROUND - 80, W + 120, 80);
    ctx.fillStyle = dark ? '#888' : '#f2f2f2';
    for (let x = 0; x < W; x += 120) ctx.fillRect(x, GROUND - 44, 60, 8);
    ctx.fillStyle = dark ? '#555' : '#b9bec5';
    ctx.fillRect(-60, GROUND, W + 120, H - GROUND + 60);
    ctx.fillStyle = dark ? '#444' : '#a5abb3';
    for (let x = 0; x < W; x += 90) ctx.fillRect(x, GROUND, 4, H - GROUND);
  }

  function drawCountry(ctx, dark) {
    const hill = (y, amp, col, seed) => {
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.moveTo(-60, GROUND);
      for (let x = -60; x <= W + 60; x += 30) ctx.lineTo(x, y + Math.sin(x / 180 + seed) * amp);
      ctx.lineTo(W + 60, GROUND); ctx.closePath(); ctx.fill();
    };
    hill(GROUND - 420, 60, dark ? '#1d3b22' : '#7cc96a', 1);
    hill(GROUND - 260, 40, dark ? '#24502b' : '#5cb04a', 3);
    // arbres
    for (let i = 0; i < 6; i++) {
      const x = 60 + i * 190 + rnd(i) * 60, y = GROUND - 210 + rnd(i + 3) * 40;
      ctx.fillStyle = dark ? '#3b2a1a' : '#7b4f2c';
      ctx.fillRect(x - 12, y - 70, 24, 70);
      ctx.fillStyle = dark ? '#143018' : '#2e8b3a';
      ctx.fillRect(x - 55, y - 170, 110, 110);
      ctx.fillStyle = dark ? '#1a3d1f' : '#3fa34d';
      ctx.fillRect(x - 38, y - 210, 76, 60);
    }
    // maison
    ctx.fillStyle = dark ? '#6b5440' : '#e8c39e';
    ctx.fillRect(760, GROUND - 330, 200, 150);
    ctx.fillStyle = dark ? '#5a1d1d' : '#c0392b';
    ctx.beginPath(); ctx.moveTo(740, GROUND - 330); ctx.lineTo(860, GROUND - 420); ctx.lineTo(980, GROUND - 330); ctx.fill();
    ctx.fillStyle = dark ? '#ffe082' : '#81d4fa';
    ctx.fillRect(790, GROUND - 300, 50, 50);
    ctx.fillStyle = '#5d4037'; ctx.fillRect(880, GROUND - 270, 50, 90);
    // herbe
    ctx.fillStyle = dark ? '#2a4f2c' : '#4caf50';
    ctx.fillRect(-60, GROUND - 180, W + 120, H - GROUND + 240);
    ctx.fillStyle = dark ? '#234425' : '#43a047';
    for (let i = 0; i < 40; i++) ctx.fillRect(rnd(i) * W, GROUND - 160 + rnd(i + 9) * 400, 30, 12);
  }

  function drawOcean(ctx, scene, t, dark) {
    const horizon = GROUND - 520;
    const g = ctx.createLinearGradient(0, horizon, 0, GROUND - 150);
    g.addColorStop(0, dark ? '#0b2545' : '#1976d2');
    g.addColorStop(1, dark ? '#13315c' : '#4fc3f7');
    ctx.fillStyle = g;
    ctx.fillRect(-60, horizon, W + 120, 400);
    ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = 4;
    for (let i = 0; i < 14; i++) {
      const y = horizon + 20 + i * 26;
      const off = (t * 40 * (1 + (i % 3))) % 200;
      ctx.beginPath();
      for (let x = -200 + off; x < W + 100; x += 200) { ctx.moveTo(x, y); ctx.lineTo(x + 60, y); }
      ctx.stroke();
    }
    // sable
    ctx.fillStyle = dark ? '#8a7a55' : '#f4d58d';
    ctx.beginPath(); ctx.moveTo(-60, GROUND - 150);
    for (let x = -60; x <= W + 60; x += 40) ctx.lineTo(x, GROUND - 150 + Math.sin(x / 90 + t * 2) * 8);
    ctx.lineTo(W + 60, H + 60); ctx.lineTo(-60, H + 60); ctx.fill();
    // parasol
    ctx.fillStyle = '#795548'; ctx.fillRect(918, GROUND - 330, 10, 200);
    ctx.fillStyle = '#e53935';
    ctx.beginPath(); ctx.arc(923, GROUND - 330, 100, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.beginPath(); ctx.moveTo(923, GROUND - 330); ctx.arc(923, GROUND - 330, 100, Math.PI * 1.33, Math.PI * 1.66); ctx.fill();
  }

  function drawDesert(ctx, dark) {
    ctx.fillStyle = dark ? '#7a5a2e' : '#e9b864';
    ctx.beginPath(); ctx.moveTo(-60, GROUND - 300);
    for (let x = -60; x <= W + 60; x += 30) ctx.lineTo(x, GROUND - 330 + Math.sin(x / 220) * 70);
    ctx.lineTo(W + 60, H + 60); ctx.lineTo(-60, H + 60); ctx.fill();
    ctx.fillStyle = dark ? '#8f6b37' : '#f5cf85';
    ctx.fillRect(-60, GROUND - 150, W + 120, H);
    for (const [x, h] of [[120, 220], [880, 280], [620, 160]]) {
      ctx.fillStyle = dark ? '#1f4d27' : '#2e7d32';
      ctx.fillRect(x - 25, GROUND - 160 - h, 50, h);
      ctx.fillRect(x - 85, GROUND - 160 - h * 0.7, 40, 26);
      ctx.fillRect(x - 85, GROUND - 160 - h * 0.95, 26, h * 0.3);
      ctx.fillRect(x + 25, GROUND - 160 - h * 0.5, 40, 26);
      ctx.fillRect(x + 50, GROUND - 160 - h * 0.75, 26, h * 0.3);
    }
  }

  function drawEarth(ctx, x, y, r, t, alpha = 1) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.fillStyle = '#1e88e5';
    ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.save(); ctx.clip();
    ctx.fillStyle = '#43a047';
    for (let i = 0; i < 7; i++) {
      const cx = x - r + (((rnd(i) * 2 * r + t * 30) % (3 * r)) - r * 0.5);
      ctx.fillRect(cx, y - r + rnd(i + 4) * 1.6 * r, r * (0.3 + rnd(i + 8) * 0.4), r * (0.2 + rnd(i + 9) * 0.3));
    }
    ctx.fillStyle = 'rgba(255,255,255,0.8)';
    ctx.fillRect(x - r, y - r, 2 * r, r * 0.18);
    ctx.fillRect(x - r, y + r * 0.84, 2 * r, r * 0.2);
    const sh = ctx.createLinearGradient(x - r, y, x + r, y);
    sh.addColorStop(0, 'rgba(0,0,0,0)'); sh.addColorStop(1, 'rgba(0,0,0,0.45)');
    ctx.fillStyle = sh; ctx.fillRect(x - r, y - r, 2 * r, 2 * r);
    ctx.restore();
    ctx.strokeStyle = 'rgba(130,200,255,0.6)'; ctx.lineWidth = 8;
    ctx.beginPath(); ctx.arc(x, y, r + 4, 0, Math.PI * 2); ctx.stroke();
    ctx.restore();
  }

  function drawSpace(ctx, scene, t) {
    drawStars(ctx, t);
    drawEarth(ctx, 540, 820, 300, t);
    // sol lunaire / plateforme
    ctx.fillStyle = '#9e9e9e';
    ctx.fillRect(-60, GROUND - 40, W + 120, H);
    ctx.fillStyle = '#7d7d7d';
    for (let i = 0; i < 10; i++) {
      ctx.beginPath(); ctx.ellipse(rnd(i) * W, GROUND + 30 + rnd(i + 2) * 200, 50, 16, 0, 0, Math.PI * 2); ctx.fill();
    }
  }

  // ---------- EFFETS (arrière-plan) ----------
  function drawSun(ctx, t, hot) {
    const x = 860, y = 640;
    const pulse = hot ? 1 + Math.sin(t * 6) * 0.08 : 1;
    ctx.save();
    const g = ctx.createRadialGradient(x, y, 20, x, y, 240 * pulse);
    g.addColorStop(0, hot ? 'rgba(255,120,40,0.9)' : 'rgba(255,240,150,0.9)');
    g.addColorStop(1, 'rgba(255,200,80,0)');
    ctx.fillStyle = g;
    ctx.beginPath(); ctx.arc(x, y, 240 * pulse, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = hot ? '#ff5722' : '#ffeb3b';
    ctx.fillRect(x - 80 * pulse, y - 80 * pulse, 160 * pulse, 160 * pulse);
    ctx.fillStyle = hot ? '#ff8a50' : '#fff59d';
    ctx.fillRect(x - 50 * pulse, y - 50 * pulse, 100 * pulse, 100 * pulse);
    ctx.restore();
  }

  function drawMoon(ctx, t, gone, dur) {
    const x = 200, y = 660;
    let a = 1, s = 1;
    if (gone) { const k = clamp((t - 0.8) / 1.0, 0, 1); a = 1 - k; s = 1 + k * 0.6; }
    if (a <= 0) {
      // petit nuage "pouf"
      const k = clamp((t - 1.8) / 0.8, 0, 1);
      if (k < 1) {
        ctx.save(); ctx.globalAlpha = 1 - k; ctx.fillStyle = '#ddd';
        for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x + Math.cos(i) * 80 * (1 + k), y + Math.sin(i) * 80 * (1 + k), 30, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      return;
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(255,255,220,0.25)';
    ctx.beginPath(); ctx.arc(0, 0, 130, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f5f3e1';
    ctx.beginPath(); ctx.arc(0, 0, 95, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#d8d4bd';
    for (const [cx, cy, r] of [[-30, -20, 18], [25, 15, 24], [-10, 40, 12], [40, -40, 10]]) { ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function bird(ctx, x, y, s, flap, rot = 0) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.strokeStyle = '#222'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    const w = Math.sin(flap) * 14;
    ctx.beginPath(); ctx.moveTo(-26, -w); ctx.lineTo(0, 4); ctx.lineTo(26, -w); ctx.stroke();
    ctx.restore();
  }
  function drawBirds(ctx, t, falling) {
    for (let i = 0; i < 7; i++) {
      const bx = ((rnd(i) * W + t * (90 + rnd(i + 1) * 60)) % (W + 200)) - 100;
      const by = 260 + rnd(i + 4) * 500;
      if (!falling) bird(ctx, bx, by + Math.sin(t * 3 + i) * 15, 1 + rnd(i + 7) * 0.5, t * 14 + i);
      else {
        const start = rnd(i + 3) * 0.6;
        const k = Math.max(0, t - start);
        const fy = by + 0.5 * 1400 * k * k;
        if (fy < GROUND - 100) bird(ctx, rnd(i) * W, fy, 1.2, 0.3, k * 5);
        else { ctx.fillStyle = '#333'; ctx.fillRect(rnd(i) * W - 18, GROUND - 110, 36, 10); }
      }
    }
  }

  function plane(ctx, x, y, rot, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.fillStyle = '#eceff1';
    ctx.beginPath(); ctx.roundRect(-110, -18, 220, 36, 18); ctx.fill();
    ctx.fillStyle = '#90a4ae';
    ctx.beginPath(); ctx.moveTo(-10, 0); ctx.lineTo(-60, 70); ctx.lineTo(-30, 70); ctx.lineTo(40, 0); ctx.fill();
    ctx.beginPath(); ctx.moveTo(-90, -10); ctx.lineTo(-120, -60); ctx.lineTo(-100, -60); ctx.lineTo(-60, -10); ctx.fill();
    ctx.fillStyle = '#29b6f6';
    for (let k = -70; k < 80; k += 26) ctx.fillRect(k, -8, 14, 10);
    ctx.restore();
  }
  function drawPlane(ctx, t, falling) {
    if (!falling) plane(ctx, -200 + ((t * 160) % (W + 400)), 520, -0.05);
    else {
      const k = t;
      const x = 200 + k * 200, y = 400 + 0.5 * 500 * k * k;
      if (y < GROUND - 160) {
        plane(ctx, x, y, 0.2 + k * 0.4);
        ctx.fillStyle = 'rgba(80,80,80,0.5)';
        for (let i = 1; i < 8; i++) { ctx.beginPath(); ctx.arc(x - i * 40, y - i * 30 * (1 - k * 0.2), 14 + i * 4, 0, Math.PI * 2); ctx.fill(); }
      } else explosion(ctx, x, GROUND - 160, (y - (GROUND - 160)) / 1200);
    }
  }

  function car(ctx, x, y, color, rot = 0, s = 1) {
    ctx.save(); ctx.translate(x, y); ctx.rotate(rot); ctx.scale(s, s);
    ctx.fillStyle = color;
    ctx.beginPath(); ctx.roundRect(-80, -50, 160, 40, 8); ctx.fill();
    ctx.beginPath(); ctx.roundRect(-45, -82, 90, 36, 8); ctx.fill();
    ctx.fillStyle = '#b3e5fc'; ctx.fillRect(-36, -76, 32, 24); ctx.fillRect(4, -76, 32, 24);
    ctx.fillStyle = '#212121';
    ctx.beginPath(); ctx.arc(-48, -10, 18, 0, Math.PI * 2); ctx.arc(48, -10, 18, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  const CAR_COLORS = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#ffffff'];
  function drawCars(ctx, t, mode) {
    for (let i = 0; i < 3; i++) {
      const c = CAR_COLORS[i % CAR_COLORS.length];
      const baseX = ((rnd(i) * W + t * 220 * (i % 2 ? -1 : 1)) % (W + 300) + W + 300) % (W + 300) - 150;
      const y = GROUND - 40;
      if (mode === 'drive') car(ctx, baseX, y, c);
      else if (mode === 'fly') {
        const k = Math.max(0, t - i * 0.2);
        car(ctx, rnd(i) * W + k * k * 900, y - k * 250 - Math.sin(k * 3) * 60, c, k * 4);
      } else if (mode === 'float') {
        car(ctx, rnd(i + 2) * (W - 200) + 100, y - t * 90 - rnd(i) * 200, c, Math.sin(t + i) * 0.6 + t * 0.2);
      }
    }
  }

  function drawFire(ctx, t, out) {
    const x = 540, y = GROUND - 20;
    // bûches
    ctx.fillStyle = '#5d4037';
    ctx.save(); ctx.translate(x, y); ctx.rotate(0.3); ctx.fillRect(-70, -12, 140, 24); ctx.rotate(-0.6); ctx.fillRect(-70, -12, 140, 24); ctx.restore();
    let k = 1;
    if (out) k = clamp(1 - t / 0.7, 0, 1);
    if (k > 0) {
      for (let i = 0; i < 6; i++) {
        const fh = (110 + Math.sin(t * 12 + i * 2) * 30) * k;
        const fx = x + (i - 2.5) * 22;
        ctx.fillStyle = i % 2 ? '#ff9800' : '#ff5722';
        ctx.beginPath(); ctx.moveTo(fx - 26, y - 10); ctx.lineTo(fx, y - 10 - fh); ctx.lineTo(fx + 26, y - 10); ctx.fill();
      }
      ctx.fillStyle = '#ffeb3b';
      ctx.beginPath(); ctx.moveTo(x - 30, y - 10); ctx.lineTo(x, y - 10 - 70 * k); ctx.lineTo(x + 30, y - 10); ctx.fill();
    }
    if (out) {
      for (let i = 0; i < 8; i++) {
        const st = (t * 0.8 + i / 8) % 1;
        ctx.fillStyle = `rgba(120,120,120,${0.5 * (1 - st)})`;
        ctx.beginPath(); ctx.arc(x + Math.sin(i + t * 2) * 30, y - 40 - st * 400, 20 + st * 40, 0, Math.PI * 2); ctx.fill();
      }
    }
  }

  // ---------- EFFETS (premier plan) ----------
  function explosion(ctx, x, y, k) {
    if (k < 0 || k > 1) return;
    ctx.save();
    const r = 60 + k * 380;
    ctx.globalAlpha = 1 - k;
    ctx.fillStyle = '#ffeb3b'; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#ff9800'; ctx.beginPath(); ctx.arc(x, y, r * 0.75, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#f44336'; ctx.beginPath(); ctx.arc(x, y, r * 0.45, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#5d4037';
    for (let i = 0; i < 14; i++) {
      const a = i / 14 * Math.PI * 2;
      ctx.fillRect(x + Math.cos(a) * r * 1.1, y + Math.sin(a) * r * 1.1, 26, 26);
    }
    ctx.restore();
  }

  function drawMeteors(ctx, t) {
    for (let i = 0; i < 5; i++) {
      const start = i * 0.55;
      const k = (t - start) / 0.9;
      const tx = 120 + rnd(i) * 840;
      if (k >= 0 && k <= 1) {
        const x = lerp(tx - 500, tx, k), y = lerp(-100, GROUND - 120, k);
        ctx.save();
        const g = ctx.createLinearGradient(x - 300, y - 400, x, y);
        g.addColorStop(0, 'rgba(255,150,0,0)'); g.addColorStop(1, 'rgba(255,200,0,0.9)');
        ctx.strokeStyle = g; ctx.lineWidth = 36; ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(x - 300, y - 400 * 1.08); ctx.lineTo(x, y); ctx.stroke();
        ctx.fillStyle = '#6d4c41'; ctx.fillRect(x - 34, y - 34, 68, 68);
        ctx.restore();
      } else if (k > 1) explosion(ctx, tx, GROUND - 120, (k - 1) * 0.9 / 0.8);
    }
  }

  function drawRain(ctx, t, snow) {
    ctx.save();
    ctx.strokeStyle = 'rgba(200,220,255,0.7)'; ctx.lineWidth = 4; ctx.fillStyle = '#fff';
    for (let i = 0; i < 140; i++) {
      const sp = snow ? 120 + rnd(i) * 80 : 1400 + rnd(i) * 400;
      const x = (rnd(i + 3) * W + (snow ? Math.sin(t + i) * 30 : -t * 200)) % W;
      const y = (rnd(i + 8) * H + t * sp) % H;
      if (snow) { ctx.fillRect((x + W) % W, y, 10, 10); }
      else { ctx.beginPath(); ctx.moveTo((x + W) % W, y); ctx.lineTo((x + W) % W - 10, y + 40); ctx.stroke(); }
    }
    ctx.restore();
  }

  function drawWind(ctx, t) {
    ctx.save();
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 6; ctx.lineCap = 'round';
    for (let i = 0; i < 26; i++) {
      const y = 150 + rnd(i) * (GROUND - 100);
      const len = 120 + rnd(i + 1) * 260;
      const x = ((rnd(i + 2) * W + t * (1500 + rnd(i) * 900)) % (W + len * 2)) - len;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + len, y); ctx.stroke();
    }
    // débris
    ctx.fillStyle = '#6d4c41';
    for (let i = 0; i < 10; i++) {
      const x = ((rnd(i + 30) * W + t * 1100) % (W + 100)) - 50;
      const y = 400 + rnd(i + 31) * 1100 + Math.sin(t * 5 + i) * 40;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * 8 + i); ctx.fillRect(-14, -14, 28, 28); ctx.restore();
    }
    ctx.restore();
  }

  function drawFlood(ctx, t, dur) {
    const lvl = ease(clamp(t / (dur * 0.7), 0, 1)) * 330;
    const y = GROUND + 40 - lvl;
    ctx.save();
    ctx.fillStyle = 'rgba(30,136,229,0.6)';
    ctx.beginPath(); ctx.moveTo(-60, H + 60);
    for (let x = -60; x <= W + 60; x += 30) ctx.lineTo(x, y + Math.sin(x / 60 + t * 4) * 12);
    ctx.lineTo(W + 60, H + 60); ctx.fill();
    ctx.restore();
  }

  function drawTsunami(ctx, t, dur) {
    const k = clamp(t / (dur * 0.8), 0, 1);
    const x = lerp(W + 400, -700, ease(k));
    ctx.save();
    ctx.fillStyle = '#1565c0';
    ctx.beginPath();
    ctx.moveTo(x, GROUND + 300);
    ctx.quadraticCurveTo(x - 100, 400, x + 250, 300);
    ctx.quadraticCurveTo(x + 350, 280, x + 330, 420);
    ctx.quadraticCurveTo(x + 260, 380, x + 260, 520);
    ctx.lineTo(x + 2000, 520); ctx.lineTo(x + 2000, H + 60); ctx.lineTo(x, H + 60);
    ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    for (let i = 0; i < 12; i++) { ctx.beginPath(); ctx.arc(x + 200 + i * 14, 310 + Math.sin(i + t * 10) * 10, 14, 0, Math.PI * 2); ctx.fill(); }
    ctx.restore();
  }

  function drawBoil(ctx, t, bg) {
    ctx.save();
    const top = bg === 'ocean' ? GROUND - 500 : GROUND - 120;
    const bottom = bg === 'ocean' ? GROUND - 160 : GROUND;
    for (let i = 0; i < 40; i++) {
      const st = (t * (0.8 + rnd(i) * 0.8) + rnd(i + 1)) % 1;
      const x = rnd(i + 2) * W;
      const y = lerp(bottom, top, st);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 4;
      ctx.beginPath(); ctx.arc(x, y, 6 + st * 16, 0, Math.PI * 2); ctx.stroke();
    }
    // vapeur
    for (let i = 0; i < 8; i++) {
      const st = (t * 0.5 + i / 8) % 1;
      ctx.fillStyle = `rgba(255,255,255,${0.35 * (1 - st)})`;
      ctx.beginPath(); ctx.arc(rnd(i + 50) * W, top - st * 300, 40 + st * 60, 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  function drawFloatingObjects(ctx, t) {
    const items = ['🪨', '🪑', '🛒', '🐄', '🌳', '⚽', '🛹', '🗑️'];
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < items.length; i++) {
      const x = 80 + rnd(i) * 920 + Math.sin(t + i) * 30;
      const y = GROUND - 80 - t * (60 + rnd(i + 1) * 80) - rnd(i + 2) * 300;
      ctx.save(); ctx.translate(x, y); ctx.rotate(t * (rnd(i + 3) - 0.5) * 2);
      ctx.font = `${70 + rnd(i + 4) * 50}px sans-serif`;
      ctx.fillText(items[i], 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  function drawHeat(ctx, t) {
    ctx.save();
    ctx.fillStyle = `rgba(255,80,0,${0.18 + Math.sin(t * 4) * 0.05})`;
    ctx.fillRect(-60, -60, W + 120, H + 120);
    ctx.strokeStyle = 'rgba(255,200,150,0.35)'; ctx.lineWidth = 5;
    for (let i = 0; i < 12; i++) {
      const x = rnd(i) * W;
      ctx.beginPath();
      for (let y = GROUND; y > GROUND - 700; y -= 20) ctx.lineTo(x + Math.sin(y / 40 + t * 6 + i) * 12, y - ((t * 200) % 40));
      ctx.stroke();
    }
    ctx.restore();
  }

  function drawIce(ctx, t) {
    ctx.save();
    ctx.fillStyle = 'rgba(180,230,255,0.22)';
    ctx.fillRect(-60, -60, W + 120, H + 120);
    // givre dans les coins
    ctx.strokeStyle = 'rgba(255,255,255,0.8)'; ctx.lineWidth = 4;
    const grow = clamp(t / 1.5, 0, 1);
    for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI / 2;
        const len = (150 + rnd(i) * 200) * grow;
        const ex = cx + dx * Math.cos(a) * len, ey = cy + dy * Math.sin(a) * len;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
        ctx.beginPath(); ctx.moveTo(lerp(cx, ex, 0.6), lerp(cy, ey, 0.6)); ctx.lineTo(lerp(cx, ex, 0.6) + dx * 30, lerp(cy, ey, 0.6) + dy * 10); ctx.stroke();
      }
    }
    ctx.restore();
  }

  function drawSilence(ctx, t) {
    const x = 900, y = 520;
    const s = 1 + Math.sin(t * 4) * 0.05;
    ctx.save(); ctx.translate(x, y); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.arc(0, 0, 90, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#fff';
    ctx.fillRect(-46, -20, 26, 40);
    ctx.beginPath(); ctx.moveTo(-20, -20); ctx.lineTo(10, -46); ctx.lineTo(10, 46); ctx.lineTo(-20, 20); ctx.fill();
    ctx.strokeStyle = '#ff1744'; ctx.lineWidth = 12; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(26, -26); ctx.lineTo(62, 26); ctx.moveTo(62, -26); ctx.lineTo(26, 26); ctx.stroke();
    ctx.restore();
  }

  function drawQuestion(ctx, t) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (let i = 0; i < 3; i++) {
      const x = 200 + i * 340, y = 640 + Math.sin(t * 3 + i * 2) * 40;
      ctx.font = '900 150px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 14; ctx.strokeStyle = '#000';
      ctx.strokeText('?', x, y);
      ctx.fillStyle = ['#ffd600', '#ff4081', '#00e5ff'][i];
      ctx.fillText('?', x, y);
    }
    ctx.restore();
  }

  function drawZzz(ctx, xs, t) {
    ctx.save();
    ctx.font = '900 54px "Arial Black", sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
    for (const x of xs) {
      for (let k = 0; k < 3; k++) {
        const st = (t * 0.6 + k / 3) % 1;
        ctx.globalAlpha = 1 - st;
        ctx.strokeText('Z', x + 60 + st * 60, GROUND - 120 - st * 160);
        ctx.fillText('Z', x + 60 + st * 60, GROUND - 120 - st * 160);
      }
    }
    ctx.restore();
  }

  // ---------- ACTIONS DES PERSONNAGES ----------
  // Renvoie la pose d'un personnage i à l'instant t de la scène.
  function pose(action, i, t, dur, baseX) {
    const p = { x: baseX, y: GROUND, rot: 0, armL: 0.15, armR: 0.15, legL: 0, legR: 0, face: 'smile', t, i };
    const ph = i * 1.7;
    switch (action) {
      case 'walk': {
        const dir = i % 2 ? -1 : 1;
        const span = W + 240;
        p.x = ((baseX + dir * 150 * t) % span + span) % span - 120;
        const s = Math.sin(t * 9 + ph);
        p.legL = s * 0.5; p.legR = -s * 0.5; p.armL = -s * 0.4; p.armR = s * 0.4;
        p.y -= Math.abs(Math.cos(t * 9 + ph)) * 6;
        break;
      }
      case 'surprise': {
        const k = clamp(t / 0.25, 0, 1);
        p.y -= Math.sin(k * Math.PI) * 50;
        p.armL = p.armR = 0.15 + k * 1.1;
        p.face = 'surprise';
        p.mark = t < 1.6 ? '!' : null;
        break;
      }
      case 'lookup': {
        p.face = 'surprise';
        p.armL = 0.3; p.armR = 2.4 + Math.sin(t * 3 + ph) * 0.2;
        p.mark = '?';
        break;
      }
      case 'panic': {
        const s = Math.sin(t * 16 + ph);
        p.x = baseX + Math.sin(t * 3.2 + ph) * 130;
        p.legL = s * 0.7; p.legR = -s * 0.7;
        p.armL = 2.6 + Math.sin(t * 20 + ph) * 0.4; p.armR = 2.6 - Math.sin(t * 20 + ph) * 0.4;
        p.y -= Math.abs(s) * 12;
        p.face = 'scared'; p.sweat = true;
        break;
      }
      case 'choke': {
        const k = clamp(t / (dur * 0.8), 0, 1);
        p.x = baseX + Math.sin(t * 40 + ph) * 3 * (1 + k);
        p.armL = -2.25 + Math.sin(t * 8 + ph) * 0.1; p.armR = -2.25 + Math.cos(t * 8 + ph) * 0.1;
        p.armsFront = true;
        p.legL = 0.15; p.legR = 0.15;
        p.face = 'choke';
        p.tint = '#5c6bc0'; p.tintAmt = 0.15 + k * 0.5;
        p.rot = Math.sin(t * 2 + ph) * 0.08 * k;
        break;
      }
      case 'float': {
        const st = Math.max(0, t - i * 0.12);
        p.y = GROUND - st * 110 - Math.sin(st * 2 + ph) * 20;
        p.rot = Math.sin(st + ph) * 0.4 + st * 0.35 * (i % 2 ? 1 : -1);
        p.armL = p.armR = 1.4 + Math.sin(t * 4 + ph) * 0.3;
        p.legL = 0.3 + Math.sin(t * 3 + ph) * 0.2; p.legR = 0.3;
        p.face = i % 2 ? 'scared' : 'happy';
        p.noShadow = st > 0.3;
        break;
      }
      case 'flyaway': {
        const st = Math.max(0, t - i * 0.15);
        p.x = baseX + st * st * 1100;
        p.y = GROUND - Math.min(st * 500, 300 + rnd(i) * 200);
        p.rot = st * 7;
        p.armL = p.armR = 2.8; p.legL = 0.5; p.legR = 0.5;
        p.face = 'scared';
        p.noShadow = st > 0.1;
        break;
      }
      case 'fall': {
        const st = Math.max(0, t - i * 0.15);
        const land = 0.55;
        if (st < land) {
          const k = st / land;
          p.y = GROUND - (1 - k * k) * 1500;
          p.armL = p.armR = 2.7; p.face = 'scared'; p.rot = st * 3; p.noShadow = true;
        } else {
          p.rot = Math.PI / 2 * (i % 2 ? 1 : -1); p.y = GROUND - 30; p.face = 'ko'; p.noShadow = true;
          p.splat = st - land < 0.4 ? st - land : null;
        }
        break;
      }
      case 'ko': {
        p.rot = Math.PI / 2 * (i % 2 ? 1 : -1); p.y = GROUND - 30; p.face = 'ko'; p.noShadow = true;
        break;
      }
      case 'sleep': {
        p.rot = Math.PI / 2 * (i % 2 ? 1 : -1); p.y = GROUND - 30; p.face = 'sleep'; p.noShadow = true; p.zzz = true;
        break;
      }
      case 'jump': {
        const s = Math.abs(Math.sin(t * Math.PI * 0.9));
        p.y -= s * 180;
        p.armL = p.armR = 0.3 + s * 2.4;
        p.legL = p.legR = s * 0.4;
        p.face = 'happy';
        break;
      }
      case 'cheer': {
        p.y -= Math.abs(Math.sin(t * 6 + ph)) * 40;
        p.armL = 2.6 + Math.sin(t * 12 + ph) * 0.3; p.armR = 2.6 - Math.sin(t * 12 + ph) * 0.3;
        p.face = 'happy';
        break;
      }
      case 'dance': {
        const s = Math.sin(t * 7 + ph);
        p.rot = s * 0.15;
        p.armL = 1.2 + s * 1.2; p.armR = 1.2 - s * 1.2;
        p.legL = Math.max(0, s) * 0.6; p.legR = Math.max(0, -s) * 0.6;
        p.y -= Math.abs(s) * 20;
        p.face = i % 3 === 0 ? 'cool' : 'happy';
        break;
      }
      case 'freeze': {
        p.face = 'scared'; p.tint = '#b3e5fc'; p.tintAmt = clamp(t / 1.2, 0, 0.7);
        p.armL = 0.6; p.armR = 0.6;
        p.ice = clamp(t / 1.2, 0, 1);
        p.x = baseX + (t < 1.2 ? Math.sin(t * 50) * 3 : 0);
        break;
      }
      case 'hot': {
        p.face = 'hot'; p.tint = '#ff3d00'; p.tintAmt = 0.25 + Math.sin(t * 3 + ph) * 0.05;
        p.armL = 0.2; p.armR = 2.2 + Math.sin(t * 14 + ph) * 0.5;
        p.sweat = true;
        break;
      }
      case 'cool': {
        p.face = 'cool'; p.armL = -0.2; p.armR = 0.8 + Math.sin(t * 2) * 0.1;
        break;
      }
      default: { // idle
        p.y -= Math.sin(t * 3 + ph) * 3;
        p.armL = 0.15 + Math.sin(t * 2 + ph) * 0.08; p.armR = 0.15 - Math.sin(t * 2 + ph) * 0.08;
      }
    }
    return p;
  }

  function charPositions(n) {
    const xs = [];
    const margin = 150;
    for (let i = 0; i < n; i++) xs.push(n === 1 ? W / 2 : margin + (W - 2 * margin) * (i / (n - 1)));
    return xs;
  }

  function drawCharacters(ctx, scene, t) {
    const n = clamp(scene.count == null ? 5 : scene.count, 0, 10);
    const xs = charPositions(n);
    const fire = (scene.fx || []).some((f) => f === 'fire' || f === 'fire_out');
    const zzzXs = [];
    const order = xs.map((x, i) => i).sort((a, b) => (a % 2) - (b % 2));
    for (const i of order) {
      let bx = xs[i];
      if (fire && Math.abs(bx - 540) < 120) bx += bx < 540 ? -130 : 130;
      const p = pose(scene.action, i, t, scene.dur, bx);
      p.look = Blocky.look(i + (scene.seed || 0));
      p.scale = (i % 2 ? 1.0 : 1.12);
      if (i % 2) p.y -= 30;
      Blocky.draw(ctx, p);
      if (p.ice) {
        ctx.save();
        ctx.globalAlpha = 0.45 * p.ice;
        ctx.fillStyle = '#e1f5fe'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 5;
        ctx.beginPath(); ctx.roundRect(p.x - 75 * p.scale, p.y - 245 * p.scale, 150 * p.scale, 250 * p.scale, 10); ctx.fill(); ctx.stroke();
        ctx.restore();
      }
      if (p.sweat) {
        ctx.fillStyle = '#4fc3f7';
        for (let k = 0; k < 2; k++) {
          const st = (t * 1.5 + k * 0.5 + i * 0.3) % 1;
          ctx.beginPath(); ctx.arc(p.x + (k ? 40 : -40) * p.scale, p.y - 210 * p.scale + st * 60, 8, 0, Math.PI * 2); ctx.fill();
        }
      }
      if (p.mark) {
        ctx.save();
        ctx.font = '900 90px "Arial Black", Impact, sans-serif'; ctx.textAlign = 'center';
        ctx.lineWidth = 10; ctx.strokeStyle = '#000'; ctx.fillStyle = p.mark === '!' ? '#ff1744' : '#ffd600';
        const my = p.y - 270 * p.scale + Math.sin(t * 8 + i) * 6;
        ctx.strokeText(p.mark, p.x, my); ctx.fillText(p.mark, p.x, my);
        ctx.restore();
      }
      if (p.splat != null) {
        ctx.save(); ctx.globalAlpha = 1 - p.splat / 0.4; ctx.fillStyle = '#d7ccc8';
        for (let k = 0; k < 5; k++) { ctx.beginPath(); ctx.arc(p.x + (k - 2) * 40, GROUND - 10 - p.splat * 60, 20 + p.splat * 40, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      }
      if (p.zzz) zzzXs.push(p.x);
    }
    if (zzzXs.length) drawZzz(ctx, zzzXs, t);
  }

  // ---------- SCÈNE COMPLÈTE ----------
  function drawScene(ctx, scene, t) {
    const fx = scene.fx || [];
    const has = (f) => fx.includes(f);
    const dark = skyIsDark(scene.sky, t, scene.dur);

    ctx.save();
    // caméra : petit "zoom punch" au début + tremblement
    const punch = 1 + 0.06 * Math.max(0, 1 - t / 0.3);
    ctx.translate(W / 2, H / 2); ctx.scale(punch, punch); ctx.translate(-W / 2, -H / 2);
    if (has('shake')) {
      const a = 14;
      ctx.translate(Math.sin(t * 53) * a, Math.cos(t * 47) * a);
    }

    drawSky(ctx, scene, t);
    if (dark || has('stars')) drawStars(ctx, t, has('stars') ? 1 : 0.7);
    if (has('sun') || has('sun_hot')) drawSun(ctx, t, has('sun_hot'));
    if (has('moon') || has('moon_gone')) drawMoon(ctx, t, has('moon_gone'), scene.dur);
    if (has('earth')) drawEarth(ctx, 820, 420, 150, t);

    switch (scene.bg) {
      case 'country': drawCountry(ctx, dark); break;
      case 'ocean': drawOcean(ctx, scene, t, dark); break;
      case 'desert': drawDesert(ctx, dark); break;
      case 'space': drawSpace(ctx, scene, t); break;
      default: cityBuildings(ctx, scene, t, dark); drawGroundCity(ctx, dark);
    }

    if (has('birds')) drawBirds(ctx, t, false);
    if (has('birds_fall')) drawBirds(ctx, t, true);
    if (has('plane')) drawPlane(ctx, t, false);
    if (has('plane_fall')) drawPlane(ctx, t, true);
    if (has('cars')) drawCars(ctx, t, 'drive');
    if (has('cars_fly')) drawCars(ctx, t, 'fly');
    if (has('cars_float')) drawCars(ctx, t, 'float');
    if (has('fire')) drawFire(ctx, t, false);
    if (has('fire_out')) drawFire(ctx, t, true);
    if (has('float_objects')) drawFloatingObjects(ctx, t);

    drawCharacters(ctx, scene, t);

    if (has('boil')) drawBoil(ctx, t, scene.bg);
    if (has('flood')) drawFlood(ctx, t, scene.dur);
    if (has('tsunami')) drawTsunami(ctx, t, scene.dur);
    if (has('meteor')) drawMeteors(ctx, t);
    if (has('explosion')) explosion(ctx, 540, GROUND - 300, (t - 0.2) / 1.2);
    if (has('rain')) drawRain(ctx, t, false);
    if (has('snow')) drawRain(ctx, t, true);
    if (has('wind')) drawWind(ctx, t);
    if (has('heat')) drawHeat(ctx, t);
    if (has('ice')) drawIce(ctx, t);
    if (has('silence')) drawSilence(ctx, t);
    if (has('question')) drawQuestion(ctx, t);
    ctx.restore();

    if (has('flash')) {
      const k = clamp(1 - t / 0.6, 0, 1);
      if (k > 0) { ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fillRect(0, 0, W, H); }
    }
    if (has('darken')) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H); }
  }

  const BACKGROUNDS = { city: 'Ville', country: 'Campagne', ocean: 'Plage / océan', desert: 'Désert', space: 'Espace' };
  const SKY_LIST = {
    day: 'Jour', sunset: 'Coucher de soleil', night: 'Nuit', black: 'Noir total', storm: 'Orage', red: 'Rouge (apocalypse)', green: 'Vert (bizarre)',
    'day>black': 'Jour → noir', 'black>day': 'Noir → jour', 'day>night': 'Jour → nuit', 'night>day': 'Nuit → jour', 'day>red': 'Jour → rouge', 'day>storm': 'Jour → orage',
  };
  const ACTIONS = {
    idle: 'Tranquilles', walk: 'Se promènent', surprise: 'Surpris !', lookup: 'Regardent le ciel', panic: 'Paniquent', choke: 'Étouffent',
    float: 'Flottent', flyaway: 'Projetés au loin', fall: 'Tombent du ciel', ko: 'K.O. au sol', sleep: 'Dorment', jump: 'Sautent',
    cheer: 'Font la fête', dance: 'Dansent', freeze: 'Gelés', hot: 'Ont trop chaud', cool: 'Stylés 😎',
  };
  const EFFECTS = {
    birds: 'Oiseaux', birds_fall: 'Oiseaux qui tombent', plane: 'Avion', plane_fall: 'Avion qui tombe', cars: 'Voitures',
    cars_fly: 'Voitures projetées', cars_float: 'Voitures qui flottent', fire: 'Feu de camp', fire_out: 'Feu qui s\'éteint',
    float_objects: 'Objets qui flottent', sun: 'Soleil', sun_hot: 'Soleil brûlant', moon: 'Lune', moon_gone: 'Lune qui disparaît',
    stars: 'Étoiles', earth: 'Terre dans le ciel', boil: 'Eau qui bout', flood: 'Inondation', tsunami: 'Tsunami', meteor: 'Météorites',
    explosion: 'Explosion', rain: 'Pluie', snow: 'Neige', wind: 'Vent violent', heat: 'Chaleur', ice: 'Gel', cracks: 'Fissures',
    collapse: 'Immeubles qui s\'effondrent', shake: 'Tremblement', flash: 'Flash blanc', darken: 'Assombrir', silence: 'Silence (coupe le son)',
    question: 'Points d\'interrogation',
  };

  return { W, H, GROUND, drawScene, BACKGROUNDS, SKY_LIST, ACTIONS, EFFECTS, clamp, ease, rnd };
})();
