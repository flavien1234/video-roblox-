// Musique et bruitages générés avec la Web Audio API (enregistrés dans la vidéo).
class AudioEngine {
  constructor() {
    this.ctx = null;
  }

  ensure() {
    if (this.ctx) return;
    const ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.9;
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = 0.5;
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = 0.8;
    this.musicBus.connect(this.master);
    this.sfxBus.connect(this.master);
    this.master.connect(ctx.destination);
    this.recDest = ctx.createMediaStreamDestination();
    this.master.connect(this.recDest);

    const len = ctx.sampleRate * 2;
    this.noise = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noise.getChannelData(0);
    for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;

    this.nextStep = 0; // en temps "lecteur"
    this.step = 0;
  }

  resume() { this.ensure(); if (this.ctx.state !== 'running') this.ctx.resume(); }

  // ---------- musique ----------
  resetMusic(playerTime) {
    const STEP = 60 / 118 / 2;
    this.step = Math.ceil(playerTime / STEP);
    this.nextStep = this.step * STEP;
  }

  setMusicLevel(level) {
    if (!this.ctx) return;
    this.musicBus.gain.setTargetAtTime(level, this.ctx.currentTime, 0.08);
  }

  tone(type, freq, when, dur, vol, bus, glideTo) {
    const ctx = this.ctx;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (glideTo) o.frequency.exponentialRampToValueAtTime(glideTo, when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    o.connect(g); g.connect(bus || this.musicBus);
    o.start(when); o.stop(when + dur + 0.05);
  }

  noiseHit(when, dur, vol, filterType, freq, bus, freqTo) {
    const ctx = this.ctx;
    const s = ctx.createBufferSource();
    s.buffer = this.noise;
    const f = ctx.createBiquadFilter();
    f.type = filterType; f.frequency.setValueAtTime(freq, when);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, when + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    s.connect(f); f.connect(g); g.connect(bus || this.musicBus);
    s.start(when, Math.random()); s.stop(when + dur + 0.05);
  }

  // Appelé à chaque frame : programme les notes à venir.
  scheduleMusic(playerTime, intense) {
    if (!this.ctx) return;
    const STEP = 60 / 118 / 2;
    const midi = (m) => 440 * Math.pow(2, (m - 69) / 12);
    // Am - F - C - G  (ambiance "mystère" un peu fun)
    const chords = [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]];
    const arp = [0, 1, 2, 1, 0, 2, 1, 2];
    while (this.nextStep < playerTime + 0.2) {
      const when = this.ctx.currentTime + Math.max(0, this.nextStep - playerTime);
      const s = this.step;
      const bar = Math.floor(s / 8) % 4;
      const ch = chords[bar];
      const inBar = s % 8;
      // basse
      if (inBar === 0 || inBar === 3 || inBar === 6) this.tone('triangle', midi(ch[0] - 12), when, STEP * 1.8, 0.35);
      // arpège
      this.tone('square', midi(ch[arp[inBar]] + 12), when, STEP * 0.9, 0.06);
      // batterie
      if (inBar % 4 === 0) this.tone('sine', 150, when, 0.18, 0.6, null, 45); // kick
      if (inBar % 4 === 2) this.noiseHit(when, 0.12, 0.18, 'highpass', 1500); // snare
      this.noiseHit(when, 0.04, intense ? 0.08 : 0.04, 'highpass', 7000); // hat
      this.step++;
      this.nextStep += STEP;
    }
  }

  // ---------- bruitages ----------
  sfx(name) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime + 0.01;
    const B = this.sfxBus;
    switch (name) {
      case 'whoosh': this.noiseHit(t, 0.35, 0.25, 'bandpass', 400, B, 3000); break;
      case 'boom':
        this.tone('sine', 110, t, 0.9, 0.9, B, 30);
        this.noiseHit(t, 1.0, 0.6, 'lowpass', 1200, B, 100);
        break;
      case 'rumble': this.noiseHit(t, 2.0, 0.5, 'lowpass', 160, B); break;
      case 'wind': this.noiseHit(t, 2.5, 0.35, 'bandpass', 500, B, 1400); this.noiseHit(t + 1, 2.0, 0.3, 'bandpass', 900, B, 400); break;
      case 'zap': this.tone('sawtooth', 1200, t, 0.4, 0.2, B, 150); break;
      case 'pop': this.tone('sine', 500, t, 0.12, 0.35, B, 1200); break;
      case 'ding': this.tone('triangle', 1318, t, 0.6, 0.3, B); this.tone('triangle', 1760, t + 0.08, 0.6, 0.2, B); break;
      case 'splash': this.noiseHit(t, 0.8, 0.4, 'lowpass', 2500, B, 300); break;
      case 'tweet': for (let k = 0; k < 3; k++) this.tone('sine', 2400, t + k * 0.13, 0.08, 0.12, B, 3400); break;
      case 'fall': this.tone('square', 900, t, 1.0, 0.12, B, 120); break;
      case 'cold': this.tone('sine', 2093, t, 1.2, 0.12, B, 1900); this.tone('sine', 2637, t + 0.1, 1.2, 0.08, B); break;
      case 'bubble': for (let k = 0; k < 5; k++) this.tone('sine', 300 + Math.random() * 400, t + k * 0.12, 0.1, 0.25, B, 900); break;
      case 'quack': for (let k = 0; k < 2; k++) { this.tone('square', 620, t + k * 0.28, 0.18, 0.12, B, 380); this.noiseHit(t + k * 0.28, 0.15, 0.08, 'bandpass', 900, B); } break;
      case 'moo': this.tone('sawtooth', 190, t, 1.1, 0.16, B, 120); this.tone('sawtooth', 192, t + 0.02, 1.1, 0.1, B, 118); break;
      case 'coo': for (let k = 0; k < 3; k++) this.tone('sine', 330, t + k * 0.22, 0.2, 0.25, B, 250); break;
      case 'ufo': for (let k = 0; k < 8; k++) this.tone('sine', 700 + (k % 2) * 300, t + k * 0.09, 0.1, 0.12, B); break;
      case 'boing': this.tone('sine', 180, t, 0.45, 0.4, B, 620); break;
      case 'bloop': this.tone('sine', 900, t, 0.25, 0.3, B, 200); break;
      case 'party': [72, 76, 79, 84].forEach((m, k) => this.tone('square', 440 * Math.pow(2, (m - 69) / 12), t + k * 0.09, 0.2, 0.12, B)); break;
    }
  }

  // Bruitages déclenchés au début d'une scène, selon ses effets/actions.
  sceneSfx(scene) {
    const fx = scene.fx || [];
    const has = (f) => fx.includes(f);
    this.sfx('whoosh');
    if (has('explosion') || has('meteor') || has('collapse') || has('plane_fall')) this.sfx('boom');
    if (has('shake')) this.sfx('rumble');
    if (has('wind') || has('tsunami')) this.sfx('wind');
    if (has('flash') || has('moon_gone')) this.sfx('zap');
    if (has('birds')) this.sfx('tweet');
    if (has('boil')) this.sfx('bubble');
    if (has('flood') || has('tsunami')) this.sfx('splash');
    if (has('ice') || has('snow')) this.sfx('cold');
    if (scene.action === 'fall' || has('birds_fall')) this.sfx('fall');
    if (scene.action === 'cheer' || scene.action === 'dance') this.sfx('party');
    if (has('duck')) this.sfx('quack');
    if (has('cow_rain')) { this.sfx('moo'); setTimeout(() => this.sfx('boom'), 900); }
    if (has('giant_pigeon')) this.sfx('coo');
    if (has('croissant_ufo')) this.sfx('ufo');
    if (has('baguette_rain')) [0, 350, 700, 1100].forEach((d) => setTimeout(() => this.sfx('boing'), d));
    if (has('shark') || has('shark_jump')) this.sfx('bloop');
    if (has('disco') || scene.action === 'spin' || scene.action === 'tpose') this.sfx('party');
    if (scene.emoji) setTimeout(() => this.sfx('pop'), 250);
  }
}
