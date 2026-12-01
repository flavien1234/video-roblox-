// Assemble les scènes en une timeline, dessine chaque image (décor + textes façon TikTok)
// et gère la lecture.
class Player {
  constructor(canvas, audio) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.audio = audio;
    this.T = 0;
    this.playing = false;
    this.timeline = [];
    this.total = 0;
    this.lastIndex = -1;
    this.onTick = null;
    this.onEnd = null;
    this.onSceneChange = null;
    this._loop = this._loop.bind(this);
    this.world3d = new World3D(World.W, World.H);
  }

  setStyle(style) {
    this.world3d.setStyle(style);
  }

  setQuality(q) {
    this.world3d.setQuality(q);
    if (!this.playing) this.render();
  }

  setProject(project) {
    this.project = project;
    this.buildTimeline();
    if (this.T > this.total) this.T = 0;
    if (!this.playing) this.render();
  }

  buildTimeline() {
    const p = this.project;
    const s = p.settings;
    const list = [];
    const scenes = p.scenes.length ? p.scenes : [{ text: '', dur: 3, bg: 'city', sky: 'day', action: 'idle', count: 5, fx: [] }];
    const first = scenes[0], last = scenes[scenes.length - 1];
    if (s.intro) {
      const cineIntro = (s.style || 'cinema') !== 'classic';
      list.push({ kind: 'intro', dur: cineIntro ? 4 : 3.2, bg: first.bg, sky: (first.sky || 'day').split('>')[0], action: cineIntro ? 'walk' : 'idle', count: first.count, fx: cineIntro ? (first.fx || []).filter((f) => ['sun', 'birds', 'cars', 'stars', 'moon'].includes(f)) : ['question'], text: '' });
    }
    scenes.forEach((sc, i) => list.push({ ...sc, kind: 'scene', num: i, dur: Math.max(1, Number(sc.dur) || 3), fx: sc.fx || [] }));
    if (s.outro) {
      const sky = (last.sky || 'day').split('>').pop();
      list.push({ kind: 'outro', dur: 3.5, bg: last.bg, sky, action: 'cheer', count: last.count, fx: ['stars'].filter(() => ['night', 'black'].includes(sky)), text: s.outroText || '' });
    }
    let start = 0;
    for (const sc of list) { sc.start = start; start += sc.dur; }
    this.timeline = list;
    this.total = start;
  }

  at(T) {
    const tl = this.timeline;
    for (let i = 0; i < tl.length; i++) {
      if (T < tl[i].start + tl[i].dur || i === tl.length - 1) return { scene: tl[i], index: i, t: Math.max(0, T - tl[i].start) };
    }
    return { scene: tl[0], index: 0, t: 0 };
  }

  // ---------- lecture ----------
  play() {
    if (this.playing) return;
    if (this.T >= this.total - 0.01) this.T = 0;
    this.playing = true;
    this.audio.resume();
    this.audio.resetMusic(this.T);
    this.startWall = performance.now();
    this.startT = this.T;
    this.lastIndex = -1;
    requestAnimationFrame(this._loop);
  }

  pause() {
    this.playing = false;
    if (this.audio.ctx) this.audio.setMusicLevel(0);
    if (window.speechSynthesis) speechSynthesis.cancel();
  }

  seek(T) {
    this.T = Math.max(0, Math.min(this.total, T));
    if (this.playing) {
      this.startWall = performance.now();
      this.startT = this.T;
      this.audio.resetMusic(this.T);
      this.lastIndex = -1;
    } else this.render();
    if (this.onTick) this.onTick(this.T);
  }

  _loop(now) {
    if (!this.playing) return;
    this.T = this.startT + (now - this.startWall) / 1000;
    if (this.T >= this.total) {
      this.T = this.total;
      this.render();
      this.pause();
      if (this.onTick) this.onTick(this.T);
      if (this.onEnd) this.onEnd();
      return;
    }
    const { scene, index } = this.at(this.T);
    const s = this.project.settings;
    const silent = (scene.fx || []).includes('silence');
    if (index !== this.lastIndex) {
      this.lastIndex = index;
      if (s.sfx && !silent) this.audio.sceneSfx(scene);
      this.audio.setMusicLevel(s.music && !silent ? 0.5 : 0);
      if (this.onSceneChange) this.onSceneChange(scene, index);
    }
    if (s.music) this.audio.scheduleMusic(this.T, (scene.fx || []).includes('shake'));
    else this.audio.resetMusic(this.T);
    this.render();
    if (this.onTick) this.onTick(this.T);
    requestAnimationFrame(this._loop);
  }

  // ---------- rendu ----------
  render() {
    if (!this.timeline.length) return;
    const ctx = this.ctx;
    const { scene, t } = this.at(this.T);
    const W = World.W, H = World.H;
    ctx.save();
    ctx.clearRect(0, 0, W, H);
    const info = this.world3d.render(scene, t);
    ctx.drawImage(this.world3d.canvas, 0, 0, W, H);
    if (info.underwater > 0) {
      ctx.fillStyle = `rgba(10,60,140,${0.8 * info.underwater})`;
      ctx.fillRect(0, 0, W, H);
    }
    World.overlay(ctx, scene, t);
    if (this.cine) {
      this.drawCinema(ctx, scene, t);
      ctx.restore();
      return;
    }
    World.drawMarks(ctx, info.marks, t);
    if (scene.kind === 'intro') this.drawIntro(ctx, t, scene);
    else if (scene.kind === 'outro') this.drawOutro(ctx, t, scene);
    else {
      this.drawHeader(ctx);
      this.drawLabel(ctx, scene, t);
      this.drawEmoji(ctx, scene, t);
      this.drawCaption(ctx, scene.text || '', t, scene.dur, 905, { anchor: 'top', size: 62 });
    }
    this.drawProgress(ctx);
    ctx.restore();
  }

  // =================== Style « cinéma » (façon What if?) ===================
  get cine() { return (this.project.settings.style || 'cinema') !== 'classic'; }

  questionSentence() {
    const q = (this.project.question || '').trim();
    return (/^(il|ils)\b/i.test(q) ? "Et s'" : 'Et si ') + q;
  }

  parseT(label) {
    const m = String(label || '').trim().toLowerCase().replace(',', '.').match(/^(\d+(?:\.\d+)?)\s*(s|sec|secondes?|min|minutes?|h|heures?)$/);
    if (!m) return null;
    const v = Number(m[1]);
    return m[2].startsWith('min') ? v * 60 : m[2].startsWith('h') ? v * 3600 : v;
  }

  fmtClock(v) {
    v = Math.max(0, v);
    const p2 = (n) => String(Math.floor(n)).padStart(2, '0');
    if (v >= 3600) return `${Math.floor(v / 3600)}:${p2((v % 3600) / 60)}:${p2(v % 60)}`;
    return `${Math.floor(v / 60)}:${p2(v % 60)}.${String(Math.floor((v % 1) * 1000)).padStart(3, '0')}`;
  }

  soft(ctx, text, x, y, { color = '#fff', alpha = 1, blur = 18 } = {}) {
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = blur; ctx.shadowOffsetY = 2;
    ctx.fillStyle = color;
    ctx.fillText(text, x, y);
    ctx.restore();
  }

  spaced(ctx, px) { if ('letterSpacing' in ctx) ctx.letterSpacing = px + 'px'; }

  drawCinema(ctx, scene, t) {
    const W = World.W;
    const SERIF = '"Cormorant Garamond", "Playfair Display", Georgia, "Times New Roman", serif';
    const SANS = 'Inter, "Helvetica Neue", Arial, sans-serif';
    // fine barre de progression
    ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(0, 0, W, 5);
    ctx.fillStyle = 'rgba(255,255,255,0.85)'; ctx.fillRect(0, 0, W * (this.T / (this.total || 1)), 5);

    if (scene.kind === 'intro') {
      const a = Math.min(1, t / 0.6);
      this.serifBlock(ctx, this.questionSentence(), 560, 78, a, SERIF, 940);
      this.hud(ctx, 'ÇA COMMENCE DANS', this.fmtClock(scene.dur - t), 1 - t / scene.dur, '', SERIF, SANS, a);
      return;
    }
    if (scene.kind === 'outro') {
      const a = Math.min(1, t / 0.6);
      this.cineCaption(ctx, scene.text, t, scene.dur, 560, 70, SERIF);
      const k = World.ease(Math.min(1, Math.max(0, (t - 0.9) / 0.5)));
      if (k > 0) {
        ctx.save();
        ctx.globalAlpha = k * a;
        ctx.font = `600 30px ${SANS}`; this.spaced(ctx, 6);
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        const txt = 'ABONNE-TOI POUR LA SUITE';
        const w = ctx.measureText(txt).width + 70;
        ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 2.5;
        ctx.beginPath(); ctx.roundRect(W / 2 - w / 2, 760, w, 74, 37); ctx.stroke();
        this.soft(ctx, txt, W / 2, 798);
        ctx.restore();
      }
      return;
    }
    // question rappelée en haut
    ctx.save();
    ctx.font = `italic 500 40px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const { lines } = this.wrap(ctx, this.questionSentence(), 900);
    lines.slice(0, 2).forEach((ln, k) => this.soft(ctx, ln.words.map((w) => w.word).join(' '), W / 2, 250 + k * 46, { alpha: 0.88 }));
    ctx.restore();
    // texte de la scène
    this.cineCaption(ctx, scene.text || '', t, scene.dur, 440, 64, SERIF);
    // compteur / chrono
    if (scene.label) {
      const idx = this.timeline.indexOf(scene);
      const next = this.timeline.slice(idx + 1).find((s) => s.kind === 'scene');
      const v1 = this.parseT(scene.label), v2 = next ? this.parseT(next.label) : null;
      const title = (this.project.settings.hudLabel || 'TEMPS ÉCOULÉ').toUpperCase();
      let big, sub = '';
      if (v1 != null) {
        const v = v2 != null && v2 > v1 ? v1 + (v2 - v1) * Math.min(1, t / scene.dur) : v1 + t;
        big = this.fmtClock(v);
        sub = scene.label;
      } else { big = scene.label; }
      this.hud(ctx, title, big, t / scene.dur, sub, SERIF, SANS, Math.min(1, t / 0.4));
    }
  }

  serifBlock(ctx, text, y, size, alpha, SERIF, maxW) {
    ctx.save();
    ctx.font = `500 ${size}px ${SERIF}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const { lines } = this.wrap(ctx, text, maxW);
    const lh = size * 1.12;
    const y0 = y - ((lines.length - 1) * lh) / 2;
    lines.forEach((ln, k) => this.soft(ctx, ln.words.map((w) => w.word).join(' '), World.W / 2, y0 + k * lh, { alpha, blur: 22 }));
    ctx.restore();
  }

  cineCaption(ctx, text, t, dur, top, size, SERIF) {
    if (!text) return;
    ctx.save();
    ctx.font = `500 ${size}px ${SERIF}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const { lines, space } = this.wrap(ctx, text, 920);
    const total = lines.reduce((n, l) => n + l.words.length, 0);
    const revealDur = Math.max(0.4, Math.min(dur * 0.6, total * 0.22));
    const lh = size * 1.15;
    let y = top, idx = 0;
    const fadeOut = Math.min(1, Math.max(0, (dur - t) / 0.35));
    for (const ln of lines) {
      let x = World.W / 2 - ln.w / 2;
      for (const w of ln.words) {
        const start = (idx / total) * revealDur;
        const a = Math.min(1, Math.max(0, (t - start) / 0.35));
        if (a > 0) this.soft(ctx, w.word, x, y + (1 - World.ease(a)) * 14, { alpha: a * fadeOut, blur: 20 });
        x += w.w + space; idx++;
      }
      y += lh;
    }
    ctx.restore();
  }

  hud(ctx, title, big, progress, sub, SERIF, SANS, alpha) {
    const cx = 130, cy = 740, r = 64;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4; ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(255,255,255,0.3)';
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.stroke();
    const a0 = -Math.PI / 2, a1 = a0 + Math.PI * 2 * Math.max(0.001, Math.min(1, progress));
    ctx.shadowColor = 'rgba(0,0,0,0.4)'; ctx.shadowBlur = 8;
    ctx.strokeStyle = 'rgba(255,255,255,0.95)';
    ctx.beginPath(); ctx.arc(cx, cy, r, a0, a1); ctx.stroke();
    ctx.fillStyle = '#ffd54f'; ctx.shadowColor = 'rgba(255,213,79,0.9)'; ctx.shadowBlur = 14;
    ctx.beginPath(); ctx.arc(cx + Math.cos(a1) * r, cy + Math.sin(a1) * r, 7, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
    ctx.font = `600 30px ${SANS}`; this.spaced(ctx, 5);
    this.soft(ctx, title, 64, 905, { alpha });
    this.spaced(ctx, 0);
    ctx.font = `500 96px ${SERIF}`;
    this.soft(ctx, big, 60, 995, { alpha });
    if (sub) {
      ctx.font = `500 26px ui-monospace, "SF Mono", Menlo, Consolas, monospace`; this.spaced(ctx, 3);
      this.soft(ctx, sub, 66, 1045, { alpha: alpha * 0.6 });
    }
    ctx.restore();
  }

  font(size, weight = 900) {
    return `${weight} ${size}px "Arial Black", "Arial Bold", Arial, sans-serif`;
  }

  outlined(ctx, text, x, y, fill, stroke = '#000', lw = 12) {
    ctx.lineJoin = 'round';
    ctx.lineWidth = lw; ctx.strokeStyle = stroke;
    ctx.strokeText(text, x, y);
    ctx.fillStyle = fill;
    ctx.fillText(text, x, y);
  }

  wrap(ctx, text, maxW) {
    const words = text.split(/\s+/).filter(Boolean);
    const lines = [];
    let line = [];
    let w = 0;
    const space = ctx.measureText(' ').width;
    for (const word of words) {
      const ww = ctx.measureText(word).width;
      if (line.length && w + space + ww > maxW) { lines.push({ words: line, w }); line = []; w = 0; }
      w += (line.length ? space : 0) + ww;
      line.push({ word, w: ww });
    }
    if (line.length) lines.push({ words: line, w });
    return { lines, space };
  }

  drawProgress(ctx) {
    const W = World.W;
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.fillRect(0, 0, W, 14);
    ctx.fillStyle = '#ffd600';
    ctx.fillRect(0, 0, W * (this.T / (this.total || 1)), 14);
  }

  drawHeader(ctx) {
    const W = World.W;
    const q = this.project.question || '';
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'top';
    ctx.font = this.font(54);
    const { lines } = this.wrap(ctx, q, 920);
    const shown = lines.slice(0, 3);
    const h = 90 + shown.length * 66 + 20;
    ctx.fillStyle = 'rgba(0,0,0,0.55)';
    ctx.beginPath(); ctx.roundRect(50, 170, W - 100, h, 30); ctx.fill();
    ctx.font = this.font(40);
    this.outlined(ctx, "QU'EST-CE QUI SE PASSERAIT SI...", W / 2, 196, '#ffd600', '#000', 8);
    ctx.font = this.font(54);
    shown.forEach((ln, k) => {
      this.outlined(ctx, ln.words.map((w) => w.word).join(' '), W / 2, 256 + k * 66, '#fff', '#000', 10);
    });
    ctx.restore();
    this.headerBottom = 170 + h;
  }

  drawLabel(ctx, scene, t) {
    if (!scene.label) return;
    const W = World.W;
    const k = World.ease(Math.min(1, t / 0.3));
    ctx.save();
    ctx.font = this.font(64);
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    const txt = '⏱ ' + scene.label;
    const w = ctx.measureText(txt).width + 70;
    const y = (this.headerBottom || 400) + 80;
    ctx.translate(W / 2, y);
    ctx.scale(0.5 + 0.5 * k + Math.sin(k * Math.PI) * 0.15, 0.5 + 0.5 * k + Math.sin(k * Math.PI) * 0.15);
    ctx.fillStyle = '#ff1744';
    ctx.beginPath(); ctx.roundRect(-w / 2, -50, w, 100, 50); ctx.fill();
    ctx.lineWidth = 6; ctx.strokeStyle = '#fff'; ctx.stroke();
    ctx.fillStyle = '#fff';
    ctx.fillText(txt, 0, 4);
    ctx.restore();
  }

  drawEmoji(ctx, scene, t) {
    if (!scene.emoji) return;
    const k = Math.min(1, Math.max(0, (t - 0.2) / 0.35));
    if (k <= 0) return;
    const s = World.ease(k) + Math.sin(k * Math.PI) * 0.3;
    ctx.save();
    ctx.translate(World.W / 2, 730 + Math.sin(t * 3) * 12);
    ctx.rotate(Math.sin(t * 2.5) * 0.08);
    ctx.scale(s, s);
    ctx.font = '160px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif';
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.shadowColor = 'rgba(0,0,0,0.5)'; ctx.shadowBlur = 30;
    ctx.fillText(scene.emoji, 0, 0);
    ctx.restore();
  }

  drawCaption(ctx, text, t, dur, centerY, opts = {}) {
    if (!text) return;
    const W = World.W;
    const size = opts.size || 66;
    ctx.save();
    ctx.font = this.font(size);
    ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
    const { lines, space } = this.wrap(ctx, text, opts.maxW || 900);
    const total = lines.reduce((n, l) => n + l.words.length, 0);
    const revealDur = Math.max(0.3, Math.min(dur * 0.75, total * 0.32));
    const shown = opts.instant ? total : Math.min(total, Math.floor((t / revealDur) * total) + 1);
    const lh = size * 1.25;
    let y = opts.anchor === 'top' ? centerY + lh / 2 : centerY - ((lines.length - 1) * lh) / 2;
    let idx = 0;
    for (const ln of lines) {
      let x = W / 2 - ln.w / 2;
      for (const w of ln.words) {
        if (idx < shown) {
          const current = idx === shown - 1 && shown < total + 1 && !opts.instant && t < revealDur + 0.4;
          const fresh = Math.max(0, Math.min(1, (t - (idx / total) * revealDur) / 0.12));
          ctx.save();
          ctx.translate(x + w.w / 2, y);
          const sc = (current ? 1.12 : 1) * (0.7 + 0.3 * fresh);
          ctx.scale(sc, sc);
          ctx.textAlign = 'center';
          this.outlined(ctx, w.word, 0, 0, current ? '#ffd600' : (opts.color || '#fff'), '#000', 14);
          ctx.restore();
        }
        x += w.w + space;
        idx++;
      }
      y += lh;
    }
    ctx.restore();
  }

  drawIntro(ctx, t, scene) {
    const W = World.W;
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(0, 0, W, World.H);
    const k = World.ease(Math.min(1, t / 0.45));
    ctx.save();
    ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.translate(W / 2, 560);
    ctx.scale(0.4 + 0.6 * k, 0.4 + 0.6 * k);
    ctx.rotate(-0.04);
    ctx.font = this.font(84);
    this.outlined(ctx, "QU'EST-CE QUI", 0, -60, '#ffd600', '#000', 16);
    this.outlined(ctx, 'SE PASSERAIT SI...', 0, 50, '#ffd600', '#000', 16);
    ctx.restore();
    if (t > 0.5) this.drawCaption(ctx, this.project.question || '', t - 0.5, scene.dur - 0.5, 1000, { size: 76, maxW: 940 });
  }

  drawOutro(ctx, t, scene) {
    const W = World.W;
    ctx.fillStyle = 'rgba(0,0,0,0.4)';
    ctx.fillRect(0, 0, W, World.H);
    this.drawCaption(ctx, scene.text, t, scene.dur, 820, { size: 76, maxW: 920 });
    const k = World.ease(Math.min(1, Math.max(0, (t - 0.8) / 0.4)));
    if (k > 0) {
      ctx.save();
      ctx.translate(W / 2, 1180);
      ctx.scale(k, k);
      ctx.fillStyle = '#ff1744';
      ctx.beginPath(); ctx.roundRect(-260, -70, 520, 140, 70); ctx.fill();
      ctx.lineWidth = 8; ctx.strokeStyle = '#fff'; ctx.stroke();
      ctx.font = this.font(64); ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#fff';
      ctx.fillText('+ ABONNE-TOI', 0, 4);
      ctx.restore();
    }
  }
}
