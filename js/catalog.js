// Catalogue (décors, ciels, actions, effets) + petits outils + effets dessinés en 2D par-dessus la 3D.
const World = (() => {
  const W = 1080, H = 1920;
  const rnd = (i) => { const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453; return x - Math.floor(x); };
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const easeOut = (t) => 1 - Math.pow(1 - t, 3);

  const SKIES = {
    day: ['#2f86ff', '#cfeaff'],
    sunset: ['#3b3f9e', '#ff9a5c'],
    night: ['#02040f', '#1b2350'],
    black: ['#000000', '#06060a'],
    storm: ['#22262e', '#6d737e'],
    red: ['#3a0505', '#ff5a2a'],
    space: ['#000000', '#020208'],
    green: ['#062e1f', '#7be3a4'],
  };
  const DARK = { night: 0.85, black: 1, space: 1, storm: 0.45, red: 0.3, sunset: 0.25, green: 0.3, day: 0 };

  function skyState(sky, t, dur) {
    const parts = String(sky || 'day').split('>');
    const a = parts[0] in SKIES ? parts[0] : 'day';
    const b = parts.length > 1 && parts[1] in SKIES ? parts[1] : a;
    const k = parts.length > 1 ? ease(clamp(t / Math.min(dur * 0.5, 2.5), 0, 1)) : 0;
    return { a, b, k, top: [SKIES[a][0], SKIES[b][0]], bottom: [SKIES[a][1], SKIES[b][1]], dark: lerp(DARK[a], DARK[b], k) };
  }

  // ---------- effets 2D par-dessus l'image 3D ----------
  function overlay(ctx, scene, t) {
    const fx = scene.fx || [];
    const has = (f) => fx.includes(f);
    if (has('heat')) {
      ctx.save();
      const g = ctx.createRadialGradient(W / 2, H / 2, 300, W / 2, H / 2, 1200);
      g.addColorStop(0, `rgba(255,120,0,${0.08 + Math.sin(t * 4) * 0.03})`);
      g.addColorStop(1, 'rgba(255,40,0,0.35)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
      ctx.restore();
    }
    if (has('ice')) drawFrost(ctx, t);
    if (has('silence')) drawSilence(ctx, t);
    if (has('question')) drawQuestion(ctx, t);
    if (has('darken')) { ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillRect(0, 0, W, H); }
    if (has('flash')) {
      const k = clamp(1 - t / 0.6, 0, 1);
      if (k > 0) { ctx.fillStyle = `rgba(255,255,255,${k})`; ctx.fillRect(0, 0, W, H); }
    }
    if (has('lightning')) {
      const cycle = (t % 2.2);
      if (cycle < 0.12 || (cycle > 0.2 && cycle < 0.26)) { ctx.fillStyle = 'rgba(220,230,255,0.35)'; ctx.fillRect(0, 0, W, H); }
    }
  }

  function drawFrost(ctx, t) {
    ctx.save();
    const g = ctx.createRadialGradient(W / 2, H / 2, 400, W / 2, H / 2, 1100);
    g.addColorStop(0, 'rgba(200,240,255,0)'); g.addColorStop(1, 'rgba(220,245,255,0.55)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = 'rgba(255,255,255,0.75)'; ctx.lineWidth = 3;
    const grow = clamp(t / 1.5, 0, 1);
    for (const [cx, cy, dx, dy] of [[0, 0, 1, 1], [W, 0, -1, 1], [0, H, 1, -1], [W, H, -1, -1]]) {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI / 2;
        const len = (160 + rnd(i) * 240) * grow;
        const ex = cx + dx * Math.cos(a) * len, ey = cy + dy * Math.sin(a) * len;
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(ex, ey); ctx.stroke();
        for (const f of [0.4, 0.7]) {
          const bx = lerp(cx, ex, f), by = lerp(cy, ey, f);
          ctx.beginPath(); ctx.moveTo(bx, by); ctx.lineTo(bx + dx * 28, by + dy * 6); ctx.moveTo(bx, by); ctx.lineTo(bx + dx * 6, by + dy * 28); ctx.stroke();
        }
      }
    }
    ctx.restore();
  }

  function drawSilence(ctx, t) {
    const x = 900, y = 620;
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
      const x = 200 + i * 340, y = 300 + Math.sin(t * 3 + i * 2) * 40;
      ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 2 + i) * 0.2);
      ctx.font = '900 150px "Arial Black", Impact, sans-serif';
      ctx.lineWidth = 14; ctx.strokeStyle = '#000';
      ctx.strokeText('?', 0, 0);
      ctx.fillStyle = ['#ffd600', '#ff4081', '#00e5ff'][i];
      ctx.fillText('?', 0, 0);
      ctx.restore();
    }
    ctx.restore();
  }

  // Marqueurs au-dessus des têtes (« ! », « ? », Zzz), positions projetées depuis la 3D.
  function drawMarks(ctx, marks, t) {
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    for (const m of marks) {
      if (m.kind === 'zzz') {
        ctx.font = '900 54px "Arial Black", sans-serif'; ctx.fillStyle = '#fff'; ctx.strokeStyle = '#000'; ctx.lineWidth = 6;
        for (let k = 0; k < 3; k++) {
          const st = (t * 0.6 + k / 3 + m.i * 0.17) % 1;
          ctx.globalAlpha = 1 - st;
          const x = m.x + 30 + st * 60, y = m.y - 20 - st * 140;
          ctx.strokeText('Z', x, y); ctx.fillText('Z', x, y);
        }
        ctx.globalAlpha = 1;
      } else {
        const sz = Math.max(50, Math.min(110, m.size));
        ctx.font = `900 ${sz}px "Arial Black", Impact, sans-serif`;
        ctx.lineWidth = sz / 9; ctx.strokeStyle = '#000';
        ctx.fillStyle = m.kind === '!' ? '#ff1744' : '#ffd600';
        const y = m.y - 20 + Math.sin(t * 8 + m.i) * 6;
        ctx.strokeText(m.kind, m.x, y); ctx.fillText(m.kind, m.x, y);
      }
    }
    ctx.restore();
  }

  const BACKGROUNDS = { city: 'Ville', country: 'Campagne', ocean: 'Plage / océan', desert: 'Désert', space: 'Espace' };
  const SKY_LIST = {
    day: 'Jour', sunset: 'Coucher de soleil', night: 'Nuit', black: 'Noir total', storm: 'Orage', red: 'Rouge (apocalypse)', green: 'Vert (bizarre)', space: 'Espace',
    'day>black': 'Jour → noir', 'black>day': 'Noir → jour', 'day>night': 'Jour → nuit', 'night>day': 'Nuit → jour', 'day>red': 'Jour → rouge', 'day>storm': 'Jour → orage', 'black>storm': 'Noir → orage',
  };
  const ACTIONS = {
    idle: 'Tranquilles', walk: 'Se promènent', surprise: 'Surpris !', lookup: 'Regardent le ciel', panic: 'Paniquent (courent)', choke: 'Étouffent',
    float: 'Flottent', flyaway: 'Projetés au loin', fall: 'Tombent du ciel', ko: 'K.O. au sol', sleep: 'Dorment', jump: 'Sautent',
    cheer: 'Font la fête', dance: 'Dansent', freeze: 'Gelés', hot: 'Ont trop chaud', cool: 'Stylés 😎', talk: 'Discutent', point: 'Montrent du doigt', tpose: 'T-pose', spin: 'Tournent comme des toupies',
  };
  const EFFECTS = {
    giant_pigeon: 'Pigeon géant couronné', shark: 'Requin en baskets', shark_jump: 'Requin qui saute (très haut)', croissant_ufo: 'Croissant de l\'espace',
    duck: 'Canard en plastique géant', disco: 'Boule disco', baguette_rain: 'Pluie de baguettes', cow_rain: 'Pluie de vaches', bighead: 'Grosses têtes',
    birds: 'Oiseaux', animals: 'Animaux (chien, pigeons)', birds_fall: 'Oiseaux qui tombent', plane: 'Avion', plane_fall: 'Avion qui tombe', cars: 'Voitures',
    cars_fly: 'Voitures projetées', cars_float: 'Voitures qui flottent', fire: 'Feu de camp', fire_out: 'Feu qui s\'éteint',
    float_objects: 'Objets qui flottent', sun: 'Soleil', sun_hot: 'Soleil brûlant', moon: 'Lune', moon_gone: 'Lune qui disparaît',
    stars: 'Étoiles', earth: 'Terre dans le ciel', boil: 'Eau qui bout', flood: 'Inondation', tsunami: 'Tsunami', meteor: 'Météorites',
    explosion: 'Explosion', rain: 'Pluie', snow: 'Neige', wind: 'Vent violent', lightning: 'Éclairs', heat: 'Chaleur', ice: 'Gel', cracks: 'Fissures',
    collapse: 'Immeubles qui s\'effondrent', shake: 'Tremblement', flash: 'Flash blanc', darken: 'Assombrir', silence: 'Silence (coupe le son)',
    question: 'Points d\'interrogation',
  };

  return { W, H, rnd, clamp, lerp, ease, easeOut, skyState, overlay, drawMarks, BACKGROUNDS, SKY_LIST, ACTIONS, EFFECTS };
})();
