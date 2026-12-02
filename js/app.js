// Interface : éditeur de scènes, aperçu, export vidéo.
(() => {
  const $ = (s) => document.querySelector(s);
  const canvas = $('#canvas');
  const audio = new AudioEngine();
  const player = new Player(canvas, audio);
  const STORE = 'etsi-studio-project';

  const clone = (o) => JSON.parse(JSON.stringify(o));
  const blankScene = () => ({ label: '', text: '', dur: 4.5, bg: 'city', sky: 'day', action: 'idle', count: 5, emoji: '', fx: [] });

  function fromPreset(p) {
    return { series: p.series || '', episode: p.episode || 1, question: p.question, recap: p.recap || '', next: p.next || '', scenes: clone(p.scenes), settings: { ...DEFAULT_SETTINGS } };
  }

  let project;
  try {
    const saved = JSON.parse(localStorage.getItem(STORE) || 'null');
    if (saved && Array.isArray(saved.scenes) && 'series' in saved) project = sanitize(saved);
  } catch (e) { /* stockage indisponible */ }
  if (!project) project = fromPreset(PRESETS[0]);

  function save() {
    try { localStorage.setItem(STORE, JSON.stringify(project)); } catch (e) { /* ignore */ }
  }

  function sanitize(p) {
    const pick = (v, dict, def) => (v in dict ? v : def);
    const scenes = (p.scenes || []).slice(0, 40).map((s) => ({
      label: String(s.label || '').slice(0, 30),
      text: String(s.text || '').slice(0, 300),
      dur: Math.min(20, Math.max(1, Number(s.dur) || 4)),
      bg: pick(s.bg, World.BACKGROUNDS, 'city'),
      sky: String(s.sky || 'day').split('>').every((k) => ['day', 'sunset', 'night', 'black', 'storm', 'red', 'space', 'green'].includes(k)) ? String(s.sky || 'day') : 'day',
      action: pick(s.action, World.ACTIONS, 'idle'),
      count: Math.min(10, Math.max(0, Math.round(s.count == null ? 5 : Number(s.count)))),
      emoji: String(s.emoji || '').slice(0, 8),
      fx: (Array.isArray(s.fx) ? s.fx : []).filter((f) => f in World.EFFECTS),
    }));
    let q = String(p.title || p.question || '').trim();
    q = q.replace(/^(et\s+)?qu['’]est[- ]ce\s+qui\s+se\s+passerait\s+si\s*/i, '');
    const txt = (v, n) => String(v || '').slice(0, n);
    return {
      series: txt(p.series, 60), episode: Math.max(1, Math.min(999, Math.round(Number(p.episode) || 1))),
      question: q, recap: txt(p.recap, 300), next: txt(p.next, 100),
      scenes, settings: { ...DEFAULT_SETTINGS, ...(p.settings || {}) },
    };
  }

  // ---------- préréglages ----------
  const presetSel = $('#preset');
  const opt = (p) => `<option value="${p.id}">Épisode ${p.episode} : ${p.question}</option>`;
  const seriesNames = [...new Set(PRESETS.map((p) => p.series))];
  presetSel.innerHTML = '<option value="">📺 Épisodes prêts...</option>' +
    seriesNames.map((n) => `<optgroup label="📺 ${n} — saison 1">${PRESETS.filter((p) => p.series === n).map(opt).join('')}</optgroup>`).join('');
  presetSel.addEventListener('change', () => {
    const p = PRESETS.find((x) => x.id === presetSel.value);
    presetSel.value = '';
    if (!p) return;
    const settings = project.settings;
    project = fromPreset(p);
    project.settings = settings;
    refreshAll();
    player.seek(0);
    toast('Scénario chargé !');
  });
  $('#btn-new').addEventListener('click', () => {
    if (!confirm('Commencer un nouveau scénario vide ?')) return;
    project = { series: '', episode: 1, question: '', recap: '', next: '', scenes: [blankScene()], settings: project.settings };
    project.scenes[0].label = '0 s';
    refreshAll();
    player.seek(0);
    $('#question').focus();
  });

  // ---------- réglages globaux ----------
  const q = $('#question');
  q.addEventListener('input', () => { project.question = q.value; changed(); });
  $('#series').addEventListener('input', (e) => { project.series = e.target.value; changed(); });
  $('#episode').addEventListener('input', (e) => { project.episode = Math.max(1, Math.round(Number(e.target.value) || 1)); changed(); });
  $('#next-title').addEventListener('input', (e) => { project.next = e.target.value; changed(); });
  $('#recap').addEventListener('input', (e) => { project.recap = e.target.value; changed(); });
  // épisode suivant : charge l'épisode prêt s'il existe, sinon prépare un épisode vide qui reprend la suite
  $('#btn-next-ep').addEventListener('click', () => {
    const n = (project.episode || 1) + 1;
    const ready = PRESETS.find((p) => p.series === project.series && p.episode === n);
    const settings = project.settings;
    if (ready) { project = fromPreset(ready); project.settings = settings; toast(`Épisode ${n} chargé !`); }
    else {
      const last = project.scenes[project.scenes.length - 1];
      const recap = [project.question && `Dans l'épisode ${project.episode} (${project.question})`, last && last.text].filter(Boolean).join(' : ');
      project = {
        series: project.series, episode: n, question: project.next || '', recap, next: '',
        scenes: [{ ...blankScene(), label: last ? last.label : '', bg: last ? last.bg : 'city', sky: last ? last.sky : 'day', text: '' }],
        settings,
      };
      toast(`Épisode ${n} créé : écris la suite, ou utilise la consigne IA 🤖`);
    }
    refreshAll(); player.seek(0);
  });
  const opts = { intro: '#opt-intro', outro: '#opt-outro', music: '#opt-music', sfx: '#opt-sfx', voice: '#opt-voice' };
  for (const [k, sel] of Object.entries(opts)) {
    $(sel).addEventListener('change', (e) => {
      project.settings[k] = e.target.checked;
      if (k === 'voice' && !e.target.checked && window.speechSynthesis) speechSynthesis.cancel();
      changed();
    });
  }
  $('#outro-text').addEventListener('input', (e) => { project.settings.outroText = e.target.value; changed(); });
  $('#opt-quality').addEventListener('change', (e) => {
    project.settings.quality = e.target.value;
    player.setQuality(e.target.value);
    save();
  });

  // ---------- durée : au moins 1 minute ----------
  const MIN_DUR = 62;
  $('#btn-stretch').addEventListener('click', () => {
    const extra = player.total - project.scenes.reduce((n, sc) => n + sc.dur, 0); // intro + fin
    const target = MIN_DUR + 3 - extra;
    let sum = project.scenes.reduce((n, sc) => n + sc.dur, 0);
    if (player.total >= MIN_DUR) return toast('La vidéo dure déjà plus d\'une minute 👍');
    const maxPossible = project.scenes.length * 8;
    if (maxPossible < target) {
      toast(`Ajoute des scènes : il en faut au moins ${Math.ceil(target / 8)} pour dépasser 1 min`);
    }
    const f = Math.min(target, maxPossible) / sum;
    project.scenes.forEach((sc) => { sc.dur = Math.min(8, Math.round(sc.dur * f * 2) / 2); });
    renderScenes(); changed();
    if (player.total >= MIN_DUR) toast(`Vidéo rallongée : ${Math.round(player.total)} s`);
  });

  // ---------- éditeur de scènes ----------
  const list = $('#scenes');
  const tpl = $('#scene-tpl');

  function fillSelect(sel, dict) {
    sel.innerHTML = Object.entries(dict).map(([k, v]) => `<option value="${k}">${v}</option>`).join('');
  }

  function sceneStart(i) {
    const tl = player.timeline.find((s) => s.kind === 'scene' && s.num === i);
    return tl ? tl.start : 0;
  }

  function renderScenes() {
    list.innerHTML = '';
    project.scenes.forEach((sc, i) => {
      const el = tpl.content.firstElementChild.cloneNode(true);
      el.dataset.index = i;
      el.querySelector('.num').textContent = i + 1;
      const f = (c) => el.querySelector(c);
      f('.label').value = sc.label || '';
      f('.emoji').value = sc.emoji || '';
      f('.dur').value = sc.dur;
      f('.text').value = sc.text || '';
      fillSelect(f('.bg'), World.BACKGROUNDS);
      const skies = { ...World.SKY_LIST };
      if (!(sc.sky in skies)) skies[sc.sky] = sc.sky;
      fillSelect(f('.sky'), skies);
      fillSelect(f('.action'), World.ACTIONS);
      f('.bg').value = sc.bg; f('.sky').value = sc.sky; f('.action').value = sc.action;
      f('.count').value = sc.count;
      const grid = f('.fx-grid');
      grid.innerHTML = Object.entries(World.EFFECTS).map(([k, v]) =>
        `<label><input type="checkbox" value="${k}" ${sc.fx.includes(k) ? 'checked' : ''}> ${v}</label>`).join('');
      const fxList = f('.fx-list');
      const showFx = () => { fxList.textContent = sc.fx.length ? sc.fx.map((k) => World.EFFECTS[k]).join(', ') : 'aucun'; };
      showFx();

      const bind = (cls, key, conv = (v) => v) => {
        f(cls).addEventListener('input', (e) => { sc[key] = conv(e.target.value); changed(i); });
      };
      bind('.label', 'label'); bind('.emoji', 'emoji'); bind('.text', 'text');
      bind('.dur', 'dur', (v) => Math.min(20, Math.max(1, Number(v) || 1)));
      bind('.bg', 'bg'); bind('.sky', 'sky'); bind('.action', 'action');
      bind('.count', 'count', (v) => Math.min(10, Math.max(0, Math.round(Number(v) || 0))));
      grid.addEventListener('change', () => {
        sc.fx = [...grid.querySelectorAll('input:checked')].map((x) => x.value);
        showFx(); changed(i);
      });
      f('.goto').addEventListener('click', () => { player.seek(sceneStart(i)); });
      f('.text').addEventListener('focus', () => { if (!player.playing) player.seek(sceneStart(i) + Math.min(sc.dur * 0.8, 3)); });
      f('.up').addEventListener('click', () => move(i, -1));
      f('.down').addEventListener('click', () => move(i, 1));
      f('.dup').addEventListener('click', () => { project.scenes.splice(i + 1, 0, clone(sc)); structural(); });
      f('.del').addEventListener('click', () => {
        if (project.scenes.length <= 1) return toast('Il faut au moins une scène');
        project.scenes.splice(i, 1); structural();
      });
      list.appendChild(el);
    });
    $('#scene-count').textContent = project.scenes.length;
  }

  function move(i, d) {
    const j = i + d;
    if (j < 0 || j >= project.scenes.length) return;
    const a = project.scenes;
    [a[i], a[j]] = [a[j], a[i]];
    structural();
  }

  $('#btn-add').addEventListener('click', () => {
    const last = project.scenes[project.scenes.length - 1];
    const s = last ? { ...clone(last), text: '', label: '', emoji: '', fx: last.fx.filter((f) => ['stars', 'sun', 'moon'].includes(f)) } : blankScene();
    project.scenes.push(s);
    structural();
    player.seek(sceneStart(project.scenes.length - 1) + 0.5);
    list.lastElementChild.scrollIntoView({ behavior: 'smooth', block: 'center' });
    list.lastElementChild.querySelector('.text').focus();
  });

  function structural() { renderScenes(); changed(); }

  function changed() {
    player.setProject(project);
    updateTime(player.T);
    $('#dur-hint').textContent = Math.ceil(player.total);
    const td = $('#total-dur');
    td.textContent = `⏱ ${fmt(player.total)}`;
    td.className = 'pill ' + (player.total >= MIN_DUR ? 'ok' : 'warn');
    td.title = player.total >= MIN_DUR ? 'Plus d\'une minute : parfait pour TikTok' : 'Moins d\'une minute : ajoute des scènes ou clique sur « Passer à 1 min+ »';
    save();
  }

  function refreshAll() {
    q.value = project.question;
    $('#series').value = project.series || '';
    $('#episode').value = project.episode || 1;
    $('#next-title').value = project.next || '';
    $('#recap').value = project.recap || '';
    for (const [k, sel] of Object.entries(opts)) $(sel).checked = !!project.settings[k];
    $('#outro-text').value = project.settings.outroText || '';
    $('#opt-quality').value = project.settings.quality || 'high';
    player.setQuality(project.settings.quality || 'high');
    renderScenes();
    changed();
  }

  // ---------- lecture ----------
  const btnPlay = $('#btn-play');
  const seek = $('#seek');
  const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  let activeIdx = -1;
  function updateTime(T) {
    seek.max = player.total;
    seek.value = T;
    $('#time').textContent = `${fmt(T)} / ${fmt(player.total)}`;
    const { scene } = player.at(T);
    const idx = scene && scene.kind === 'scene' ? scene.num : -1;
    if (idx !== activeIdx) {
      activeIdx = idx;
      list.querySelectorAll('.scene').forEach((el) => el.classList.toggle('active', Number(el.dataset.index) === idx));
    }
  }
  player.onTick = updateTime;
  player.onEnd = () => { btnPlay.textContent = '▶'; if (recorder) finishRecording(); };
  player.onSceneChange = (scene) => {
    if (!project.settings.voice || recorder || !window.speechSynthesis) return;
    speechSynthesis.cancel();
    let txt = scene.text;
    if (scene.kind === 'intro') txt = [project.series, `Épisode ${project.episode || 1}`, project.question, project.recap && 'Précédemment : ' + project.recap].filter(Boolean).join('. ');
    if (scene.kind === 'outro' && project.next) txt = `À suivre : ${project.next}. ${scene.text}`;
    if (!txt) return;
    const u = new SpeechSynthesisUtterance(txt.replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ''));
    u.lang = 'fr-FR'; u.rate = 1.15; u.pitch = 1.05;
    const v = speechSynthesis.getVoices().find((x) => x.lang && x.lang.startsWith('fr'));
    if (v) u.voice = v;
    speechSynthesis.speak(u);
  };

  btnPlay.addEventListener('click', () => {
    if (recorder) return;
    if (player.playing) { player.pause(); btnPlay.textContent = '▶'; }
    else { player.play(); btnPlay.textContent = '❚❚'; }
  });
  $('#btn-restart').addEventListener('click', () => { if (!recorder) player.seek(0); });
  seek.addEventListener('input', () => { if (!recorder) player.seek(Number(seek.value)); });
  document.addEventListener('keydown', (e) => {
    if (e.code === 'Space' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
      e.preventDefault(); btnPlay.click();
    }
  });

  // ---------- export vidéo ----------
  let recorder = null, chunks = [], micStream = null, micNodes = null;
  const btnRec = $('#btn-record');

  function pickMime() {
    const types = [
      'video/mp4;codecs="avc1.42E01F,mp4a.40.2"',
      'video/mp4;codecs=avc1,mp4a',
      'video/mp4',
      'video/webm;codecs=vp9,opus',
      'video/webm;codecs=vp8,opus',
      'video/webm',
    ];
    return types.find((t) => window.MediaRecorder && MediaRecorder.isTypeSupported(t)) || '';
  }

  btnRec.addEventListener('click', async () => {
    if (recorder) { finishRecording(); return; }
    if (!window.MediaRecorder || !canvas.captureStream) {
      alert("Ton navigateur ne permet pas l'export vidéo. Utilise Chrome, Edge ou Firefox récent sur ordinateur.");
      return;
    }
    player.pause();
    if (window.speechSynthesis) speechSynthesis.cancel();
    audio.resume();
    const tracks = [...canvas.captureStream(30).getVideoTracks()];
    if ($('#opt-mic').checked) {
      try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true } });
        const src = audio.ctx.createMediaStreamSource(micStream);
        const g = audio.ctx.createGain(); g.gain.value = 1.6;
        src.connect(g); g.connect(audio.recDest);
        micNodes = [src, g];
        // on baisse la musique pour que la voix s'entende
        audio.musicBus.gain.value = 0.25;
      } catch (e) {
        alert("Impossible d'accéder au micro. L'export continue sans ta voix.");
      }
    }
    tracks.push(...audio.recDest.stream.getAudioTracks());
    const mime = pickMime();
    try {
      recorder = new MediaRecorder(new MediaStream(tracks), { mimeType: mime || undefined, videoBitsPerSecond: 8_000_000, audioBitsPerSecond: 160_000 });
    } catch (e) {
      recorder = new MediaRecorder(new MediaStream(tracks));
    }
    chunks = [];
    recorder.ondataavailable = (e) => { if (e.data && e.data.size) chunks.push(e.data); };
    recorder.onstop = onRecorded;
    $('#download').hidden = true;
    document.body.classList.add('recording');
    $('#rec-badge').hidden = false;
    btnRec.textContent = '■ Arrêter l\'export';
    btnRec.classList.add('stop');
    btnPlay.disabled = true;
    // petit délai pour que la 1re image soit propre
    player.seek(0);
    player.render();
    setTimeout(() => {
      recorder.start(250);
      player.play();
    }, 300);
  });

  function finishRecording() {
    if (!recorder) return;
    player.pause();
    if (recorder.state !== 'inactive') setTimeout(() => recorder && recorder.state !== 'inactive' && recorder.stop(), 400);
  }

  function onRecorded() {
    const type = recorder.mimeType || 'video/webm';
    const ext = type.includes('mp4') ? 'mp4' : 'webm';
    const blob = new Blob(chunks, { type });
    const url = URL.createObjectURL(blob);
    const slug = (`${project.series || 'serie'}-ep${project.episode || 1}-${project.question}`).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60) || 'video';
    const dl = $('#download');
    dl.innerHTML = `<a href="${url}" download="${slug}.${ext}">⬇ Télécharger la vidéo (.${ext}, ${(blob.size / 1e6).toFixed(1)} Mo)</a>` +
      (ext === 'webm' ? '<p>Format WebM : TikTok l\'accepte depuis un ordinateur. Pour un MP4, utilise un convertisseur (ex. HandBrake) ou un Chrome récent.</p>' : '');
    dl.hidden = false;
    if (micStream) { micStream.getTracks().forEach((t) => t.stop()); micStream = null; }
    if (micNodes) { micNodes.forEach((n) => n.disconnect()); micNodes = null; audio.musicBus.gain.value = 0.5; }
    recorder = null;
    document.body.classList.remove('recording');
    $('#rec-badge').hidden = true;
    btnRec.textContent = '⬤ Exporter la vidéo';
    btnRec.classList.remove('stop');
    btnPlay.disabled = false;
    btnPlay.textContent = '▶';
    toast('Vidéo prête ! 🎉');
  }

  // ---------- IA / JSON ----------
  function aiPrompt() {
    const list = (d) => Object.keys(d).join(', ');
    const ep = project.episode || 1;
    return `Tu écris une série TikTok en épisodes qui se suivent, style « brainrot » : des histoires complètement absurdes, qui n'ont AUCUN sens, avec des personnages récurrents (le Roi Pigeon géant couronné, le canard en plastique géant Premier Ministre, le requin en baskets prof de sport, le croissant de l'espace...).
Série : « ${project.series || '[NOM DE LA SÉRIE]'} ». Écris l'épisode ${ep}${project.question ? ` intitulé « ${project.question} »` : ''}.
${project.recap ? `Précédemment : ${project.recap}\nL'épisode doit reprendre EXACTEMENT là où le précédent s'est arrêté.` : "C'est le premier épisode : présente la situation et les personnages."}
Phrases courtes et percutantes, ton pince-sans-rire, humour pour ados, moments absurdes (« Jour 3 · 8 h », « Minuit », « Mardi »...). Pas de contenu méchant ni vulgaire.
Termine par un cliffhanger (suspense) qui donne envie de voir l'épisode suivant.

Réponds UNIQUEMENT avec du JSON valide, sans texte autour, au format :
{
  "series": "${project.series || '...'}",
  "episode": ${project.episode || 1},
  "title": "${project.question || 'Titre de l\'épisode'}",
  "recap": "Résumé en une phrase de l'épisode précédent (vide si épisode 1)",
  "next": "Titre de l'épisode suivant",
  "scenes": [
    { "label": "0 s", "text": "Phrase courte qui décrit ce qui se passe.", "dur": 4, "bg": "city", "sky": "day", "action": "walk", "count": 5, "emoji": "💨", "fx": ["birds", "cars"] }
  ]
}

Règles :
- 13 à 16 scènes, pour une vidéo de PLUS D'UNE MINUTE (total des "dur" ≥ 60 secondes).
- "text" : 25 mots maximum. "label" : le moment (ex : "0 s", "3 s", "1 jour", "Après").
- "dur" : durée en secondes (4 à 6).
- "bg" parmi : ${list(World.BACKGROUNDS)}
- "sky" parmi : day, sunset, night, black, storm, red, green, space — ou une transition comme "day>black".
- "action" (ce que font les personnages) parmi : ${list(World.ACTIONS)}
- "fx" (0 à 4 effets) parmi : ${list(World.EFFECTS)}
- "emoji" : un seul emoji qui résume la scène.
- La dernière scène est un cliffhanger qui annonce l'épisode suivant (dont le titre va dans "next").
- Utilise beaucoup les effets absurdes : giant_pigeon, shark, shark_jump, croissant_ufo, duck, disco, baguette_rain, cow_rain, bighead, et les actions tpose et spin.`;
  }

  async function copy(text, msg) {
    try { await navigator.clipboard.writeText(text); toast(msg); }
    catch (e) { $('#json').value = text; toast('Copie impossible : texte placé dans la zone JSON'); }
  }
  $('#btn-copy-prompt').addEventListener('click', () => copy(aiPrompt(), 'Consigne copiée ! Colle-la dans ton IA.'));
  $('#btn-export-json').addEventListener('click', () => {
    $('#json').value = JSON.stringify({ series: project.series, episode: project.episode, title: project.question, recap: project.recap, next: project.next, scenes: project.scenes }, null, 2);
  });
  $('#btn-import').addEventListener('click', () => {
    let raw = $('#json').value.trim();
    const a = raw.indexOf('{'), b = raw.lastIndexOf('}');
    if (a >= 0 && b > a) raw = raw.slice(a, b + 1);
    try {
      const data = JSON.parse(raw);
      const p = sanitize({ ...data, settings: project.settings });
      if (!p.scenes.length) throw new Error('aucune scène');
      if (!p.question) p.question = project.question;
      if (!data.series) p.series = project.series;
      if (!data.episode) p.episode = project.episode;
      project = p;
      refreshAll();
      player.seek(0);
      toast(`${p.scenes.length} scènes importées !`);
    } catch (e) {
      alert('JSON invalide : ' + e.message);
    }
  });
  $('#btn-copy-script').addEventListener('click', () => {
    const lines = [`${project.series ? project.series + ', ' : ''}épisode ${project.episode || 1} : ${project.question}`,
      project.recap && 'Précédemment : ' + project.recap, ...project.scenes.map((s) => s.text),
      project.next && 'À suivre : ' + project.next];
    if (project.settings.outro) lines.push(project.settings.outroText);
    copy(lines.filter(Boolean).join('\n'), 'Texte copié ! Utilise-le avec la synthèse vocale de TikTok.');
  });

  // ---------- divers ----------
  let toastTimer;
  function toast(msg) {
    const t = $('#toast');
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }
  if (window.speechSynthesis) speechSynthesis.getVoices();

  refreshAll();
  player.seek(0);
  // attendre les polices pour un premier rendu propre
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => player.render());
})();
