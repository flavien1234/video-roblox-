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
      list.push({ kind: 'intro', dur: 3.2, bg: first.bg, sky: (first.sky || 'day').split('>')[0], action: 'idle', count: first.count, fx: ['question'], text: '' });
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
