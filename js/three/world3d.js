// Monde 3D : décors, éclairage HDR, reflets, post-traitement (halo / bloom, étalonnage),
// caméra cinématique, personnages et effets spéciaux à particules.
THREE.ColorManagement.legacyMode = false; // couleurs en espace linéaire (rendu réaliste)

// ---------- Système de particules (des milliers de points en un seul appel) ----------
class PSys {
  constructor(n, map, additive) {
    this.n = n;
    const g = new THREE.BufferGeometry();
    this.pos = new Float32Array(n * 3); this.col = new Float32Array(n * 3); this.alpha = new Float32Array(n); this.size = new Float32Array(n);
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('pcolor', new THREE.BufferAttribute(this.col, 3));
    g.setAttribute('palpha', new THREE.BufferAttribute(this.alpha, 1));
    g.setAttribute('psize', new THREE.BufferAttribute(this.size, 1));
    this.geo = g;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: map }, scale: { value: 1000 } },
      vertexShader: `attribute vec3 pcolor; attribute float palpha; attribute float psize; uniform float scale;
        varying vec3 vC; varying float vA;
        void main(){ vC = pcolor; vA = palpha; vec4 mv = modelViewMatrix * vec4(position, 1.0);
          gl_PointSize = psize * scale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; varying vec3 vC; varying float vA;
        void main(){ vec4 t = texture2D(map, gl_PointCoord); gl_FragColor = vec4(vC * t.rgb, t.a * vA); }`,
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
    this.points = new THREE.Points(g, this.mat);
    this.points.frustumCulled = false;
    this.points.renderOrder = additive ? 3 : 2;
    this.i = 0;
  }
  begin() { this.i = 0; }
  add(x, y, z, size, r, g, b, a) {
    const i = this.i;
    if (i >= this.n || a <= 0.003) return;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.alpha[i] = a; this.size[i] = size;
    this.i++;
  }
  end() {
    this.geo.setDrawRange(0, this.i);
    for (const k of ['position', 'pcolor', 'palpha', 'psize']) this.geo.attributes[k].needsUpdate = true;
  }
}

class World3D {
  constructor(W, H) {
    this.W = W; this.H = H;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;
    this.hdrType = r.capabilities.isWebGL2 ? THREE.HalfFloatType : THREE.UnsignedByteType;

    const scene = new THREE.Scene();
    this.scene = scene;
    scene.fog = new THREE.Fog('#cfeaff', 40, 260);
    this.camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 2000);
    this.tmpV = new THREE.Vector3();
    this.tmpC = new THREE.Color();
    this.quality = 'high';
    this.renderH = H;
    this.exposure = 1; this.bloomStrength = 0.6; this.envIntensity = 1;

    this.buildPost();
    this.buildLights();
    this.buildSky();
    this.pmrem = new THREE.PMREMGenerator(r);
    this.envCache = new Map();

    this.envs = {
      city: this.buildCity(),
      country: this.buildCountry(),
      ocean: this.buildOcean(),
      desert: this.buildDesert(),
      space: this.buildSpace(),
    };
    this.chars = [];
    const sweatG = new THREE.SphereGeometry(0.03, 8, 6);
    const sweatM = new THREE.MeshStandardMaterial({ color: '#bfe8ff', roughness: 0.05, transparent: true, opacity: 0.85 });
    for (let i = 0; i < 10; i++) {
      const c = Char3D.build(i);
      scene.add(c.root);
      c.sweat = [0, 1].map(() => { const m = new THREE.Mesh(sweatG, sweatM); scene.add(m); return m; });
      this.chars.push(c);
    }
    // particules : additives (feu, étincelles, lueurs) et normales (fumée, poussière, écume)
    this.pAdd = new PSys(6000, Tex.glow(), true);
    this.pSmoke = new PSys(3500, Tex.smoke(), false);
    scene.add(this.pAdd.points, this.pSmoke.points);
    this.buildFx();
    this.buildBrainrot();
    this.stdMats = [];
    scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { if (m.isMeshStandardMaterial && !this.stdMats.includes(m)) this.stdMats.push(m); }); });
  }

  // ---------- post-traitement ----------
  buildPost() {
    const W = this.W, H = this.H;
    this.rtScene = new THREE.WebGLRenderTarget(W, H, { type: this.hdrType, samples: 4 });
    this.rtA = new THREE.WebGLRenderTarget(W / 4, H / 4, { type: this.hdrType });
    this.rtB = new THREE.WebGLRenderTarget(W / 4, H / 4, { type: this.hdrType });
    this.postCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.postScene = new THREE.Scene();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.postScene.add(this.quad);
    const vs = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
    this.brightMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, threshold: { value: 1.6 } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform float threshold; varying vec2 vUv;
        void main(){ vec3 c = texture2D(t, vUv).rgb; float l = max(c.r, max(c.g, c.b));
          gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.6, l), 1.0); }`,
    });
    this.blurMat = new THREE.ShaderMaterial({
      uniforms: { t: { value: null }, dir: { value: new THREE.Vector2() } }, vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D t; uniform vec2 dir; varying vec2 vUv;
        void main(){
          vec3 c = texture2D(t, vUv).rgb * 0.227;
          c += (texture2D(t, vUv + dir * 1.385).rgb + texture2D(t, vUv - dir * 1.385).rgb) * 0.316;
          c += (texture2D(t, vUv + dir * 3.231).rgb + texture2D(t, vUv - dir * 3.231).rgb) * 0.070;
          gl_FragColor = vec4(c, 1.0); }`,
    });
    this.compMat = new THREE.ShaderMaterial({
      uniforms: {
        tScene: { value: null }, tBloom: { value: null }, bloom: { value: 0.9 }, exposure: { value: 1.0 },
        saturation: { value: 1.12 }, grade: { value: new THREE.Vector3(1, 1, 1) }, vignette: { value: 0.55 }, time: { value: 0 },
      },
      vertexShader: vs, depthTest: false, depthWrite: false,
      fragmentShader: `uniform sampler2D tScene; uniform sampler2D tBloom; uniform float bloom; uniform float exposure;
        uniform float saturation; uniform vec3 grade; uniform float vignette; uniform float time; varying vec2 vUv;
        vec3 aces(vec3 x){ return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14), 0.0, 1.0); }
        vec3 toSRGB(vec3 c){ return mix(c * 12.92, 1.055 * pow(c, vec3(1.0 / 2.4)) - 0.055, step(0.0031308, c)); }
        void main(){
          vec3 c = texture2D(tScene, vUv).rgb + texture2D(tBloom, vUv).rgb * bloom;
          c = aces(c * exposure);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, saturation) * grade;
          vec2 d = vUv - 0.5; c *= 1.0 - vignette * dot(d, d) * 1.5;
          c = toSRGB(clamp(c, 0.0, 1.0));
          float n = fract(sin(dot(vUv * vec2(1080.0, 1920.0) + time, vec2(12.9898, 78.233))) * 43758.5453);
          gl_FragColor = vec4(c + (n - 0.5) * 0.02, 1.0); }`,
    });
  }

  setQuality(q) {
    this.quality = q;
    const s = { high: 1, medium: 0.75, fast: 0.5 }[q] || 1;
    const w = Math.round(this.W * s), h = Math.round(this.H * s);
    this.renderer.setSize(w, h, false);
    this.rtScene.setSize(w, h);
    this.rtA.setSize(Math.round(w / 4), Math.round(h / 4));
    this.rtB.setSize(Math.round(w / 4), Math.round(h / 4));
    this.renderer.shadowMap.enabled = q !== 'fast';
    this.sun.castShadow = q !== 'fast';
    const ms = q === 'high' ? 2048 : 1024;
    this.sun.shadow.mapSize.set(ms, ms);
    if (this.sun.shadow.map) { this.sun.shadow.map.dispose(); this.sun.shadow.map = null; }
    this.renderH = h;
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }

  post(t) {
    const r = this.renderer;
    const pass = (mat, target) => { this.quad.material = mat; r.setRenderTarget(target); r.render(this.postScene, this.postCam); };
    const bloomOn = this.quality !== 'fast';
    if (bloomOn) {
      this.brightMat.uniforms.t.value = this.rtScene.texture;
      pass(this.brightMat, this.rtA);
      const tw = 1 / this.rtA.width, th = 1 / this.rtA.height;
      for (const k of [1, 2.2]) {
        this.blurMat.uniforms.t.value = this.rtA.texture; this.blurMat.uniforms.dir.value.set(tw * k, 0); pass(this.blurMat, this.rtB);
        this.blurMat.uniforms.t.value = this.rtB.texture; this.blurMat.uniforms.dir.value.set(0, th * k); pass(this.blurMat, this.rtA);
      }
    }
    const u = this.compMat.uniforms;
    u.tScene.value = this.rtScene.texture;
    u.tBloom.value = this.rtA.texture;
    u.bloom.value = bloomOn ? this.bloomStrength : 0;
    u.time.value = (t * 60) % 1000;
    pass(this.compMat, null);
  }

  // ---------- utilitaires ----------
  rnd(i) { return World.rnd(i); }
  mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = true;
    (parent || this.scene).add(m);
    return m;
  }
  std(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...opts }); }
  sprite(map, color, scale, parent) {
    const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    s.scale.set(scale, scale, 1);
    (parent || this.scene).add(s);
    return s;
  }

  // ---------- lumières & ciel ----------
  buildLights() {
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#6b6b5a', 0.5);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff1dc', 2.6);
    sun.position.set(10, 17, 7);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -18; sc.right = 18; sc.top = 18; sc.bottom = -18; sc.near = 1; sc.far = 70;
    sun.shadow.bias = -0.0008;
    sun.shadow.normalBias = 0.06;
    this.scene.add(sun); this.scene.add(sun.target);
    sun.target.position.set(0, 0, -2);
    this.sun = sun;
    this.rim = new THREE.DirectionalLight('#9fc4ff', 0.6); // contre-jour pour détacher les silhouettes
    this.rim.position.set(-8, 6, -12);
    this.scene.add(this.rim);
    this.flashLight = new THREE.PointLight('#ffb15c', 0, 80, 1.4);
    this.scene.add(this.flashLight);
    this.fireLight = new THREE.PointLight('#ff8a3d', 0, 16, 1.4);
    this.scene.add(this.fireLight);
    this.lampLights = [-6.5, 6.5].map((x) => { const l = new THREE.PointLight('#ffd08a', 0, 14, 1.5); l.position.set(x - Math.sign(x) * 0.8, 3.9, -1.4); this.scene.add(l); return l; });
  }

  skyMaterial() {
    return new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: {
        top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() }, sunDir: { value: new THREE.Vector3(0.15, 0.3, -1).normalize() },
        sunCol: { value: new THREE.Color('#fff0c0') }, sunAmt: { value: 1 }, cloud: { value: 0.4 }, cloudCol: { value: new THREE.Color('#ffffff') }, time: { value: 0 },
      },
      vertexShader: 'varying vec3 vP; void main(){ vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform vec3 top; uniform vec3 bottom; uniform vec3 sunDir; uniform vec3 sunCol; uniform float sunAmt;
        uniform float cloud; uniform vec3 cloudCol; uniform float time; varying vec3 vP;
        float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < 6; i++){ v += a * noise(p); p = p * 2.03 + 1.7; a *= 0.5; } return v; }
        void main(){
          vec3 d = normalize(vP);
          float h = clamp(d.y * 1.7 + 0.08, 0.0, 1.0);
          vec3 col = mix(bottom, top, pow(h, 0.75));
          float s = max(dot(d, sunDir), 0.0);
          col += sunCol * (pow(s, 300.0) * 6.0 + pow(s, 24.0) * 0.5 + pow(s, 4.0) * 0.12) * sunAmt;
          if (d.y > 0.0 && cloud > 0.01) {
            vec2 uv = d.xz / (d.y + 0.12) * 0.9 + vec2(time * 0.015, 0.0);
            float n = fbm(uv * 1.4);
            float c = smoothstep(1.0 - cloud, 1.0 - cloud + 0.3, n) * smoothstep(0.0, 0.12, d.y);
            float shade = 0.65 + 0.35 * smoothstep(0.3, 0.8, fbm(uv * 2.8 + 5.0));
            vec3 cc = cloudCol * shade + sunCol * pow(s, 6.0) * 0.6 * sunAmt;
            col = mix(col, cc, c * 0.92);
          }
          gl_FragColor = vec4(col, 1.0);
        }`,
    });
  }

  buildSky() {
    this.skyMat = this.skyMaterial();
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 48, 24), this.skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    // scène dédiée pour générer la carte d'environnement (reflets + éclairage ambiant)
    this.envScene = new THREE.Scene();
    this.envSkyMat = this.skyMaterial();
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.envSkyMat));
    this.envGround = new THREE.Mesh(new THREE.CircleGeometry(90, 32), new THREE.MeshBasicMaterial({ color: '#555' }));
    this.envGround.rotation.x = -Math.PI / 2; this.envGround.position.y = -2;
    this.envScene.add(this.envGround);
    // étoiles
    const n = 3000, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = this.rnd(i) * Math.PI * 2, e = Math.asin(this.rnd(i + 3000) * 0.98 + 0.02);
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 800; pos[i * 3 + 1] = Math.sin(e) * 800; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 800;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: new THREE.Color(1.6, 1.6, 1.8), size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.scene.add(this.stars);
    // soleil
    this.sunGroup = new THREE.Group();
    this.sunBall = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ color: new THREE.Color(14, 12, 8), fog: false }));
    this.sunGroup.add(this.sunBall);
    this.sunGlow = this.sprite(Tex.glow('255,220,160'), new THREE.Color(2, 1.7, 1.2), 60, this.sunGroup);
    this.sunGroup.position.set(22, 42, -135);
    this.scene.add(this.sunGroup);
    // lune
    this.moonGroup = new THREE.Group();
    this.moonBall = new THREE.Mesh(new THREE.SphereGeometry(5, 32, 16), new THREE.MeshBasicMaterial({ map: Tex.moon(), color: new THREE.Color(2.2, 2.2, 2.1), fog: false }));
    this.moonGroup.add(this.moonBall);
    this.moonGlow = this.sprite(Tex.glow('200,215,255'), new THREE.Color(0.6, 0.65, 0.8), 34, this.moonGroup);
    this.moonGroup.position.set(-20, 40, -130);
    this.scene.add(this.moonGroup);
    // Terre dans le ciel
    this.skyEarth = new THREE.Mesh(new THREE.SphereGeometry(9, 48, 32), new THREE.MeshStandardMaterial({ map: Tex.earth(), roughness: 0.7, fog: false }));
    this.skyEarth.position.set(-16, 44, -130);
    this.scene.add(this.skyEarth);
  }

  envFor(key, setup) {
    if (!this.envCache.has(key)) {
      setup(this.envSkyMat.uniforms);
      if (this.envCache.size > 24) { const [k, v] = this.envCache.entries().next().value; v.dispose(); this.envCache.delete(k); }
      this.envCache.set(key, this.pmrem.fromScene(this.envScene, 0.03).texture);
    }
    return this.envCache.get(key);
  }

  // ---------- éléments de décor ----------
  ground(parent, map, rep = 40, size = 400, color = '#ffffff') {
    map.repeat.set(rep, rep);
    const g = this.mesh(new THREE.PlaneGeometry(size, size), this.std(color, { map }), parent, false);
    g.rotation.x = -Math.PI / 2;
    return g;
  }

  tree(parent, x, z, s = 1, kind = 'round') {
    const g = Props.tree(Math.round(Math.abs(x * 7 + z * 13)), kind);
    g.position.set(x, 0, z); g.scale.setScalar(s);
    g.rotation.y = this.rnd(x * 7 + z) * 6;
    parent.add(g);
    return g;
  }

  bush(parent, x, z, s = 1) {
    const b = Props.bush(Math.round(Math.abs(x * 5 + z * 3)), s);
    b.position.set(x, 0, z);
    parent.add(b);
  }

  grassField(parent, n, x0, x1, z0, z1, color) {
    const geo = new THREE.ConeGeometry(0.035, 0.38, 3); geo.translate(0, 0.19, 0);
    const im = new THREE.InstancedMesh(geo, this.std('#ffffff', { roughness: 0.9 }), n);
    const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), s = new THREE.Vector3(), p = new THREE.Vector3();
    const c = new THREE.Color();
    for (let i = 0; i < n; i++) {
      p.set(x0 + this.rnd(i * 3 + 1) * (x1 - x0), 0, z0 + this.rnd(i * 3 + 2) * (z1 - z0));
      e.set((this.rnd(i + 7) - 0.5) * 0.5, this.rnd(i + 8) * 6, (this.rnd(i + 9) - 0.5) * 0.5);
      q.setFromEuler(e);
      const k = 0.5 + this.rnd(i + 10) * 0.6; s.set(k, k * (0.35 + this.rnd(i + 11) * 0.45), k);
      m.compose(p, q, s); im.setMatrixAt(i, m);
      c.set(color).offsetHSL((this.rnd(i + 12) - 0.5) * 0.05, 0, (this.rnd(i + 13) - 0.5) * 0.12);
      im.setColorAt(i, c);
    }
    im.receiveShadow = true;
    parent.add(im);
    return im;
  }

  // ---------- décors ----------
  buildCity() {
    const env = new THREE.Group(); this.scene.add(env);
    env.userData.grounds = [this.ground(env, Tex.paving(), 70)];
    const roadMap = Tex.asphalt().clone(); roadMap.needsUpdate = true; roadMap.repeat.set(60, 1.2);
    const road = this.mesh(new THREE.PlaneGeometry(400, 7.5), this.std('#ffffff', { map: roadMap, roughness: 0.92 }), env, false);
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -5.6);
    env.userData.grounds.push(road);
    const lineM = this.std('#e8e8e8', { roughness: 0.6 });
    for (let x = -100; x < 100; x += 5) this.mesh(new THREE.BoxGeometry(2.5, 0.01, 0.15), lineM, env, false).position.set(x, 0.03, -5.6);
    for (let k = 0; k < 8; k++) this.mesh(new THREE.BoxGeometry(0.5, 0.01, 6.5), lineM, env, false).position.set(-11 + k * 0.9, 0.03, -5.6);
    const curbM = this.std('#b9b8b2', { roughness: 0.8 });
    this.mesh(new THREE.BoxGeometry(400, 0.16, 0.35), curbM, env).position.set(0, 0.08, -1.75);
    this.mesh(new THREE.BoxGeometry(400, 0.16, 0.35), curbM, env).position.set(0, 0.08, -9.45);
    // immeubles
    env.userData.buildings = [];
    const SHOPS = [['BOULANGERIE', '#5e3418', '#f6e3c0'], ['CAFÉ', '#1f3d2b', '#f2e6c9'], ['PHARMACIE', '#0f6b3a', '#ffffff'], ['PIZZERIA', '#8c1c13', '#fff3d6'], ['FLEURISTE', '#4a2b5c', '#f7e8ff'], ['LIBRAIRIE', '#1d2f4f', '#f0e2c2'], ['MARCHÉ', '#2f4a1d', '#fffbe0']];
    const stoneM = this.std('#4a4440', { roughness: 0.85 }), trimM = this.std('#d8d2c6', { roughness: 0.7 }), roofM = this.std('#5b5f66');
    const metalM = this.std('#9aa0a6', { metalness: 0.6, roughness: 0.35 }), darkM = this.std('#1d1f22', { roughness: 0.6 });
    const glassM = new THREE.MeshPhysicalMaterial({ color: '#0f1820', metalness: 0.1, roughness: 0.03, clearcoat: 1, transparent: true, opacity: 0.35 });
    const addB = (x, z, w, d, h, k) => {
      const style = Math.floor(this.rnd(k + 30) * 6);
      const near = z > -22;
      const G0 = 3.4; // rez-de-chaussée
      const map = Tex.facade(style, false).clone(); map.needsUpdate = true; map.repeat.set(Math.max(1, Math.round(w / 3.2)), Math.max(1, Math.round((h - G0) / 3.2)));
      const em = Tex.facade(style, true).clone(); em.needsUpdate = true; em.repeat.copy(map.repeat);
      const m = new THREE.MeshStandardMaterial({ map, emissiveMap: em, emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.8, metalness: 0.02 });
      const grp = new THREE.Group();
      grp.position.set(x, 0, z);
      const b = this.mesh(new THREE.BoxGeometry(w, h - G0, d), [m, m, roofM, m, m, m], grp);
      b.position.y = G0 + (h - G0) / 2;
      this.mesh(new THREE.BoxGeometry(w + 0.1, G0, d + 0.1), stoneM, grp).position.y = G0 / 2;
      this.mesh(new THREE.BoxGeometry(w + 0.35, 0.25, d + 0.35), trimM, grp).position.y = G0 + 0.12;
      // corniche + acrotère
      this.mesh(new THREE.BoxGeometry(w + 0.5, 0.45, d + 0.5), trimM, grp).position.y = h + 0.22;
      for (const [px, pz, pw, pd] of [[0, d / 2, w, 0.15], [0, -d / 2, w, 0.15], [w / 2, 0, 0.15, d], [-w / 2, 0, 0.15, d]]) this.mesh(new THREE.BoxGeometry(pw + 0.3, 0.6, pd + 0.1), trimM, grp).position.set(px, h + 0.75, pz);
      let shopM = null;
      if (near) {
        // bandeaux d'étage en relief
        for (let y = G0 + 3.2; y < h - 1; y += 3.2) this.mesh(new THREE.BoxGeometry(w + 0.12, 0.1, 0.22), trimM, grp).position.set(0, y, d / 2 + 0.06);
        // vitrine
        const [name, bg, fg] = SHOPS[k % SHOPS.length];
        shopM = new THREE.MeshStandardMaterial({ map: Tex.shop(k), emissiveMap: Tex.shop(k), emissive: new THREE.Color(1, 0.9, 0.75), emissiveIntensity: 0.25, roughness: 0.6 });
        const sw = w * 0.62;
        const sh = this.mesh(new THREE.PlaneGeometry(sw, 2.1), shopM, grp, false); sh.position.set(-w * 0.12, 1.25, d / 2 + 0.06);
        this.mesh(new THREE.PlaneGeometry(sw, 2.1), glassM, grp, false).position.set(-w * 0.12, 1.25, d / 2 + 0.08);
        for (const fx of [-w * 0.12 - sw / 2, -w * 0.12 + sw / 2, -w * 0.12]) this.mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), darkM, grp).position.set(fx, 1.25, d / 2 + 0.1);
        this.mesh(new THREE.BoxGeometry(sw + 0.1, 0.08, 0.1), darkM, grp).position.set(-w * 0.12, 2.32, d / 2 + 0.1);
        const door = this.mesh(new THREE.BoxGeometry(1.0, 2.2, 0.08), this.std('#3b2a1f', { roughness: 0.6 }), grp); door.position.set(w * 0.33, 1.1, d / 2 + 0.06);
        this.mesh(new THREE.BoxGeometry(0.05, 0.3, 0.05), metalM, grp).position.set(w * 0.33 - 0.35, 1.1, d / 2 + 0.13);
        const signM = new THREE.MeshStandardMaterial({ map: Tex.sign(name, bg, fg), emissiveMap: Tex.sign(name, bg, fg), emissive: new THREE.Color(1, 1, 1), emissiveIntensity: 0, roughness: 0.5 });
        const sg = this.mesh(new THREE.BoxGeometry(w * 0.8, 0.55, 0.1), [darkM, darkM, darkM, darkM, signM, darkM], grp); sg.position.set(0, 2.85, d / 2 + 0.1);
        grp.userData.signM = signM;
        // store en toile
        const aw = this.mesh(new THREE.BoxGeometry(sw + 0.3, 0.05, 1.1), this.std(bg, { roughness: 0.85 }), grp); aw.position.set(-w * 0.12, 2.45, d / 2 + 0.6); aw.rotation.x = 0.3;
        // jardinières aux fenêtres
        if (this.rnd(k + 70) > 0.5) for (let y = G0 + 3.2 + 0.1; y < Math.min(h - 1, G0 + 9.7); y += 3.2) for (const fx of [-w / 4, w / 4]) {
          this.mesh(new THREE.BoxGeometry(0.9, 0.2, 0.25), this.std('#6d4c41'), grp).position.set(fx, y + 0.12, d / 2 + 0.15);
          const fl = Props.bush(k + Math.round(y), 0.35); fl.position.set(fx, y + 0.2, d / 2 + 0.15); grp.add(fl);
        }
      }
      // toit : climatiseurs, château d'eau ou antenne
      for (let a = 0; a < 2; a++) {
        const ac = this.mesh(new THREE.BoxGeometry(1.2, 0.8, 0.9), metalM, grp); ac.position.set((this.rnd(k + a) - 0.5) * (w - 2), h + 0.85, (this.rnd(k + a + 5) - 0.5) * (d - 2));
      }
      if (this.rnd(k + 9) > 0.5) {
        const wt = new THREE.Group(); wt.position.set(w * 0.22, h + 0.45, -d * 0.15); grp.add(wt);
        this.mesh(new THREE.CylinderGeometry(1, 1, 2, 14), this.std('#6d5446', { roughness: 0.9 }), wt).position.y = 2;
        this.mesh(new THREE.ConeGeometry(1.1, 0.9, 14), this.std('#4e3b31'), wt).position.y = 3.45;
        for (const [lx, lz] of [[-0.7, -0.7], [0.7, -0.7], [-0.7, 0.7], [0.7, 0.7]]) this.mesh(new THREE.BoxGeometry(0.08, 1, 0.08), darkM, wt).position.set(lx, 0.5, lz);
      } else {
        this.mesh(new THREE.CylinderGeometry(0.04, 0.06, 3.5, 6), metalM, grp).position.set(-w * 0.25, h + 2.2, 0);
      }
      // gratte-ciel : partie haute en retrait
      if (h > 45) {
        const top = this.mesh(new THREE.BoxGeometry(w * 0.68, h * 0.22, d * 0.68), [m, m, roofM, m, m, m], grp); top.position.y = h + 0.45 + h * 0.11;
        this.mesh(new THREE.CylinderGeometry(0.06, 0.1, 6, 6), metalM, grp).position.y = h * 1.22 + 3.5;
      }
      env.add(grp);
      Object.assign(grp.userData, { h, x, z, k, mat: m, shopM });
      env.userData.buildings.push(grp);
    };
    let k = 0;
    for (let x = -42; x < 42; x += 8 + this.rnd(k) * 2) { k++; addB(x, -17 - this.rnd(k + 9) * 3, 7 + this.rnd(k) * 2, 8, 14 + this.rnd(k + 4) * 26, k); }
    for (let x = -70; x < 70; x += 11) { k++; addB(x + this.rnd(k) * 4, -36 - this.rnd(k + 3) * 10, 9, 9, 30 + this.rnd(k + 5) * 45, k); }
    for (const side of [-1, 1]) for (let z = -12; z < 6; z += 7.5) { k++; addB(side * (15 + this.rnd(k) * 2), z, 7, 7, 12 + this.rnd(k + 6) * 18, k); }
    const farM = this.std('#7d8796');
    for (let x = -200; x < 200; x += 14) { k++; const h = 30 + this.rnd(k) * 70; const b = this.mesh(new THREE.BoxGeometry(12, h, 12), farM, env, false); b.position.set(x, h / 2, -110 - this.rnd(k + 1) * 30); }
    // lampadaires
    env.userData.lamps = [];
    const poleM = this.std('#2f3a40', { metalness: 0.6, roughness: 0.4 });
    for (const x of [-6.5, 6.5]) {
      this.mesh(new THREE.CylinderGeometry(0.07, 0.1, 4.2, 10), poleM, env).position.set(x, 2.1, -1.4);
      this.mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), poleM, env).position.set(x - Math.sign(x) * 0.4, 4.15, -1.4);
      const lampM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: new THREE.Color(1, 0.8, 0.5), emissiveIntensity: 0 });
      const lamp = this.mesh(new THREE.CylinderGeometry(0.12, 0.25, 0.18, 12), lampM, env); lamp.position.set(x - Math.sign(x) * 0.8, 4.02, -1.4);
      const glow = this.sprite(Tex.glow('255,210,140'), new THREE.Color(1, 0.8, 0.5), 3.5, env); glow.position.copy(lamp.position);
      env.userData.lamps.push({ lampM, glow });
    }
    this.tree(env, -9.5, -2.8, 0.75); this.tree(env, 10, -3, 0.85);
    this.bush(env, -4.8, -2.9); this.bush(env, 5, -2.9, 0.9);
    const wood = this.std('#8d6e63'), metal = this.std('#37474f', { metalness: 0.6, roughness: 0.4 });
    for (const x of [-3.2, 3.2]) {
      for (const dz of [0, 0.18, 0.36]) this.mesh(new THREE.BoxGeometry(1.8, 0.05, 0.14), wood, env).position.set(x, 0.48, -2.6 - dz);
      for (const dy of [0.7, 0.88]) this.mesh(new THREE.BoxGeometry(1.8, 0.12, 0.05), wood, env).position.set(x, dy, -2.85);
      for (const dx of [-0.8, 0.8]) this.mesh(new THREE.BoxGeometry(0.06, 0.48, 0.45), metal, env).position.set(x + dx, 0.24, -2.75);
    }
    this.mesh(new THREE.CylinderGeometry(0.25, 0.22, 0.8, 14), this.std('#2e7d32', { roughness: 0.5 }), env).position.set(8.2, 0.4, -2.4);
    this.mesh(new THREE.CylinderGeometry(0.14, 0.16, 0.6, 12), this.std('#c62828', { roughness: 0.4 }), env).position.set(-7.6, 0.3, -2.2);
    return env;
  }

  buildCountry() {
    const env = new THREE.Group(); this.scene.add(env);
    env.userData.grounds = [this.ground(env, Tex.grass(), 60)];
    this.grassField(env, 7000, -16, 16, -16, 7, '#4c8a34');
    const dirt = this.mesh(new THREE.PlaneGeometry(2.6, 60), this.std('#9a7b56', { map: Tex.sand(), roughness: 1 }), env, false);
    dirt.rotation.x = -Math.PI / 2; dirt.rotation.z = 0.5; dirt.position.set(6, 0.01, -14);
    const hillM = this.std('#5b8f3c', { roughness: 0.95 });
    for (let i = 0; i < 9; i++) {
      const h = this.mesh(new THREE.SphereGeometry(1, 32, 16), hillM, env, false);
      h.scale.set(35 + this.rnd(i) * 30, 9 + this.rnd(i + 1) * 12, 28);
      h.position.set(-140 + i * 35, -2, -75 - this.rnd(i + 2) * 40);
    }
    for (let i = 0; i < 7; i++) {
      const hgt = 50 + this.rnd(i + 1) * 45, rad = 32 + this.rnd(i) * 22;
      const m = Props.mountain(i * 3.7, rad, hgt); m.position.set(-180 + i * 60, hgt / 2 - 6, -200 - this.rnd(i + 5) * 30); m.rotation.y = i;
      env.add(m);
    }
    for (let i = 0; i < 30; i++) {
      const x = (this.rnd(i + 40) - 0.5) * 80, z = -8 - this.rnd(i + 41) * 40;
      if (Math.abs(x - 8) < 5 && z > -16) continue;
      this.tree(env, x, z, 0.7 + this.rnd(i + 42) * 0.7, this.rnd(i + 43) > 0.6 ? 'pine' : 'round');
    }
    for (const [x, z] of [[-8.5, 2], [9.5, 3], [-11, -3]]) this.tree(env, x, z, 0.9);
    this.bush(env, -5.5, -5); this.bush(env, 4, -6, 1.2); this.bush(env, -12, 0, 1.1);
    const fl = new THREE.InstancedMesh(new THREE.SphereGeometry(0.06, 6, 4), this.std('#ffffff'), 300);
    const m = new THREE.Matrix4(), c = new THREE.Color();
    for (let i = 0; i < 300; i++) {
      m.makeTranslation((this.rnd(i + 500) - 0.5) * 30, 0.3, -14 + this.rnd(i + 501) * 20);
      fl.setMatrixAt(i, m); fl.setColorAt(i, c.set(['#ffeb3b', '#f06292', '#ffffff', '#ba68c8'][i % 4]));
    }
    env.add(fl);
    // vaches qui broutent derrière la clôture
    env.userData.cows = [[-6, -10, 0.4], [-10.5, -12.5, -0.6], [2.5, -15, 2.6]].map(([x, z, ry]) => {
      const c = Props.cow(0.95); c.position.set(x, 0, z); c.rotation.y = ry; c.traverse((o) => { if (o.isMesh) o.castShadow = true; }); env.add(c); return c;
    });
    // maison
    const house = new THREE.Group(); house.position.set(8, 0, -12); house.rotation.y = -0.4; env.add(house);
    this.mesh(new THREE.BoxGeometry(6, 3.6, 5), this.std('#efe2cf'), house).position.y = 1.8;
    const roofM = this.std('#8e3b2e', { roughness: 0.7 });
    for (const s of [-1, 1]) { const r = this.mesh(new THREE.BoxGeometry(6.6, 0.15, 3.3), roofM, house); r.position.set(0, 4.45, s * 1.25); r.rotation.x = s * 0.62; }
    const gable = new THREE.Shape(); gable.moveTo(-2.5, 0); gable.lineTo(0, 1.75); gable.lineTo(2.5, 0);
    const gG = new THREE.ShapeGeometry(gable); gG.rotateY(Math.PI / 2);
    for (const s of [-1, 1]) { const gm = this.mesh(gG, this.std('#efe2cf', { side: THREE.DoubleSide }), house); gm.position.set(s * 3, 3.6, 0); }
    this.mesh(new THREE.BoxGeometry(0.6, 1.6, 0.6), this.std('#7b4a3a'), house).position.set(1.6, 5, -0.8);
    this.mesh(new THREE.BoxGeometry(1.1, 2.1, 0.08), this.std('#5d4037'), house).position.set(0.9, 1.05, 2.52);
    const winM = new THREE.MeshStandardMaterial({ color: '#9ad7f5', roughness: 0.1, metalness: 0.2, emissive: new THREE.Color(1, 0.7, 0.35), emissiveIntensity: 0 });
    for (const x of [-1.3, -2.3]) this.mesh(new THREE.BoxGeometry(0.8, 1.0, 0.08), winM, house).position.set(x + 0.5, 2.1, 2.52);
    env.userData.winM = winM;
    const fM = this.std('#d9cdb8');
    for (let x = -16; x < 16; x += 1.5) this.mesh(new THREE.BoxGeometry(0.12, 1, 0.12), fM, env).position.set(x, 0.5, -7);
    for (const y of [0.4, 0.8]) this.mesh(new THREE.BoxGeometry(32, 0.08, 0.06), fM, env).position.set(0, y, -7);
    return env;
  }

  buildOcean() {
    const env = new THREE.Group(); this.scene.add(env);
    const sand = this.ground(env, Tex.sand(), 60, 400);
    sand.position.z = 196;
    const wetMap = Tex.sand().clone(); wetMap.needsUpdate = true; wetMap.repeat.set(60, 0.4);
    const wet = this.mesh(new THREE.PlaneGeometry(400, 2.5), this.std('#8f744d', { roughness: 0.3, map: wetMap }), env, false);
    wet.rotation.x = -Math.PI / 2; wet.position.set(0, 0.01, -3.3);
    env.userData.grounds = [sand];
    const water = new THREE.PlaneGeometry(500, 300, 160, 70);
    water.rotateX(-Math.PI / 2);
    water.translate(0, 0, -154);
    env.userData.waterGeo = water;
    env.userData.waterBase = Float32Array.from(water.attributes.position.array);
    const wm = new THREE.MeshPhysicalMaterial({ color: '#0b5f8a', roughness: 0.08, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.1, transparent: true, opacity: 0.92 });
    env.userData.waterMat = wm;
    const w = this.mesh(water, wm, env, false);
    w.position.y = -0.1;
    this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 3, 8), this.std('#e0e0e0', { metalness: 0.5, roughness: 0.3 }), env).position.set(5.5, 1.5, -1.5);
    const top = this.mesh(new THREE.ConeGeometry(2, 0.7, 16, 1, true), this.std('#e53935', { side: THREE.DoubleSide }), env); top.position.set(5.5, 3.05, -1.5);
    this.mesh(new THREE.BoxGeometry(1, 0.02, 2), this.std('#29b6f6'), env, false).position.set(4.5, 0.02, -0.3);
    this.mesh(new THREE.SphereGeometry(0.3, 20, 14), this.std('#ff7043', { roughness: 0.4 }), env).position.set(3.2, 0.3, 1.8);
    const palm = new THREE.Group(); palm.position.set(-7, 0, -2.5); env.add(palm);
    const trunkM = this.std('#ffffff', { map: Tex.bark() });
    let px = 0, py = 0;
    for (let i = 0; i < 9; i++) { const s = this.mesh(new THREE.CylinderGeometry(0.2 - i * 0.008, 0.24 - i * 0.008, 0.75, 10), trunkM, palm); s.position.set(px, py + 0.37, 0); s.rotation.z = -0.05 - i * 0.025; px += 0.03 + i * 0.02; py += 0.72; }
    const leafM = this.std('#2e7d32', { side: THREE.DoubleSide, roughness: 0.8 });
    for (let i = 0; i < 8; i++) {
      const l = this.mesh(new THREE.ConeGeometry(0.35, 3.2, 4, 1), leafM, palm);
      const a = i / 8 * Math.PI * 2;
      l.scale.z = 0.15;
      l.position.set(px + Math.cos(a) * 1.4, py - 0.3, Math.sin(a) * 1.4);
      l.rotation.set(0, -a, Math.PI / 2 + 0.5);
    }
    const isl = this.mesh(new THREE.SphereGeometry(1, 24, 12), this.std('#4a7d3a'), env, false);
    isl.scale.set(25, 7, 12); isl.position.set(-60, -1, -150);
    return env;
  }

  buildDesert() {
    const env = new THREE.Group(); this.scene.add(env);
    const g = new THREE.PlaneGeometry(400, 400, 120, 120);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const far = Math.min(1.5, Math.max(0, -z - 8) / 25);
      p.setY(i, far * (3 * Math.sin(x * 0.06 + Math.sin(z * 0.03) * 2) * Math.cos(z * 0.045) + 3));
    }
    g.computeVertexNormals();
    const sandMap = Tex.sand().clone(); sandMap.needsUpdate = true; sandMap.repeat.set(60, 60);
    const sand = this.mesh(g, this.std('#ffe2b0', { map: sandMap, roughness: 1 }), env, false);
    env.userData.grounds = [sand];
    const cM = this.std('#3d7a35', { roughness: 0.7 });
    const cap = (r, l) => new THREE.CapsuleGeometry(r, l, 6, 12);
    for (const [x, z, h] of [[-6, -6, 3], [7, -9, 4], [-12, -16, 3.5], [14, -20, 5], [3, -26, 3]]) {
      const c = new THREE.Group(); c.position.set(x, 0, z); env.add(c);
      this.mesh(cap(0.32, h), cM, c).position.y = h / 2;
      const a1 = this.mesh(cap(0.2, 0.6), cM, c); a1.position.set(-0.45, h * 0.5, 0); a1.rotation.z = Math.PI / 2;
      this.mesh(cap(0.2, 1), cM, c).position.set(-0.75, h * 0.5 + 0.55, 0);
      const a2 = this.mesh(cap(0.2, 0.5), cM, c); a2.position.set(0.45, h * 0.38, 0); a2.rotation.z = Math.PI / 2;
      this.mesh(cap(0.2, 0.8), cM, c).position.set(0.72, h * 0.38 + 0.45, 0);
    }
    const mesaM = this.std('#a55a35', { flatShading: true });
    for (let i = 0; i < 5; i++) {
      const m = this.mesh(new THREE.CylinderGeometry(12 + this.rnd(i) * 10, 16 + this.rnd(i) * 10, 18 + this.rnd(i + 1) * 15, 9), mesaM, env, false);
      m.position.set(-120 + i * 60, 8, -160 - this.rnd(i + 2) * 30);
    }
    const rockM = this.std('#8b6f52', { flatShading: true });
    for (let i = 0; i < 14; i++) {
      const r = this.mesh(new THREE.DodecahedronGeometry(0.3 + this.rnd(i) * 0.7, 1), rockM, env);
      r.position.set((this.rnd(i + 5) - 0.5) * 26, 0.1, -3 - this.rnd(i + 6) * 18); r.scale.y = 0.6;
    }
    return env;
  }

  buildSpace() {
    const env = new THREE.Group(); this.scene.add(env);
    const g = new THREE.PlaneGeometry(400, 400, 100, 100);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, z < -12 ? (Math.sin(x * 0.2) * Math.cos(z * 0.15) + 1) * 1.4 : 0);
    }
    g.computeVertexNormals();
    const map = Tex.regolith(); map.repeat.set(40, 40);
    const gr = this.mesh(g, this.std('#ffffff', { map, roughness: 1 }), env, false);
    env.userData.grounds = [gr];
    const cM = this.std('#8a8a8a', { roughness: 1 });
    for (let i = 0; i < 9; i++) {
      const c = this.mesh(new THREE.TorusGeometry(1.2 + this.rnd(i) * 2, 0.3, 8, 24), cM, env, false);
      c.rotation.x = -Math.PI / 2; c.scale.z = 0.4;
      c.position.set((this.rnd(i + 1) - 0.5) * 30, 0, -4 - this.rnd(i + 2) * 25);
    }
    const earth = new THREE.Mesh(new THREE.SphereGeometry(26, 64, 48), new THREE.MeshStandardMaterial({ map: Tex.earth(), roughness: 0.6, fog: false }));
    earth.position.set(-10, 48, -150);
    env.add(earth);
    env.userData.earth = earth;
    this.sprite(Tex.glow('120,180,255'), new THREE.Color(0.4, 0.6, 1.2), 75, env).position.copy(earth.position);
    this.mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), this.std('#dddddd', { metalness: 0.7, roughness: 0.3 }), env).position.set(-4, 1.2, -2);
    this.mesh(new THREE.BoxGeometry(1.2, 0.7, 0.02), this.std('#c62828'), env).position.set(-3.38, 2.05, -2);
    return env;
  }

  // ---------- voiture réaliste (avant vers +x, roues posées à y = 0) ----------
  carModel(type, color) {
    const c = new THREE.Group();
    const suv = type === 'suv', hatch = type === 'hatch';
    const W = suv ? 1.84 : 1.74;          // largeur
    const R = suv ? 0.4 : 0.35;           // rayon des roues
    const wb = suv ? 1.4 : hatch ? 1.25 : 1.38; // demi-empattement
    const front = hatch ? 1.95 : 2.25, rear = hatch ? -1.9 : -2.25;
    const belt = suv ? 1.12 : 0.98, roof = suv ? 1.78 : hatch ? 1.48 : 1.44, sill = suv ? 0.42 : 0.3;
    const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.55, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.06 });
    const dark = new THREE.MeshStandardMaterial({ color: '#141619', roughness: 0.75 });
    const chrome = new THREE.MeshStandardMaterial({ color: '#d0d4d8', metalness: 1, roughness: 0.18 });
    const glass = new THREE.MeshPhysicalMaterial({ color: '#16202b', metalness: 0.2, roughness: 0.04, clearcoat: 1, transparent: true, opacity: 0.92 });
    const extrude = (shape, depth, bevel, mat) => {
      const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 4, curveSegments: 14 });
      g.translate(0, 0, -depth / 2);
      return this.mesh(g, mat, c);
    };
    // --- caisse basse avec passages de roue ---
    const sh = new THREE.Shape();
    const ar = R + 0.06;
    sh.moveTo(rear + 0.05, sill);
    sh.lineTo(-wb - ar, sill);
    sh.absarc(-wb, sill, ar, Math.PI, 0, true);
    sh.lineTo(wb - ar, sill);
    sh.absarc(wb, sill, ar, Math.PI, 0, true);
    sh.lineTo(front - 0.08, sill);
    sh.quadraticCurveTo(front + 0.04, sill + 0.02, front + 0.03, sill + 0.28);
    sh.lineTo(front - 0.02, belt - 0.14);
    sh.quadraticCurveTo(front - 0.08, belt - 0.06, front - 0.4, belt - 0.04);
    sh.lineTo(wb - 0.35, belt);                         // capot
    sh.lineTo(hatch ? rear + 0.15 : -wb - 0.1, belt);   // ceinture de caisse
    if (hatch) { sh.lineTo(rear + 0.02, belt - 0.05); }
    else { sh.lineTo(rear + 0.25, belt + 0.03); sh.quadraticCurveTo(rear + 0.02, belt + 0.02, rear, belt - 0.2); } // coffre
    sh.lineTo(rear - 0.02, sill + 0.15);
    sh.quadraticCurveTo(rear - 0.02, sill, rear + 0.05, sill);
    extrude(sh, W - 0.14, 0.07, paint);
    // --- habitacle vitré ---
    const ws = wb - 0.38;                 // bas du pare-brise
    const wt = suv ? 0.45 : 0.28;         // haut du pare-brise
    const rt = hatch ? rear + 0.18 : suv ? rear + 0.25 : -wb + 0.55; // haut de la lunette
    const rb = hatch ? rear + 0.12 : suv ? rear + 0.12 : -wb - 0.15; // bas de la lunette
    const cab = new THREE.Shape();
    cab.moveTo(ws, belt - 0.02);
    cab.lineTo(wt, roof - 0.04);
    cab.lineTo(rt, roof - 0.04);
    cab.lineTo(rb, belt - 0.02);
    cab.closePath();
    extrude(cab, W - 0.3, 0.05, glass);
    // toit
    const rf = new THREE.Shape();
    rf.moveTo(wt + 0.04, roof - 0.06); rf.quadraticCurveTo((wt + rt) / 2, roof + 0.03, rt - 0.05, roof - 0.06);
    rf.lineTo(rt - 0.02, roof - 0.1); rf.lineTo(wt + 0.02, roof - 0.1); rf.closePath();
    extrude(rf, W - 0.26, 0.05, paint);
    // montants (A, B, C)
    const pillar = (x1, y1, x2, y2) => {
      const len = Math.hypot(x2 - x1, y2 - y1);
      for (const z of [-1, 1]) {
        const m = this.mesh(new THREE.BoxGeometry(len, 0.07, 0.06), paint, c);
        m.position.set((x1 + x2) / 2, (y1 + y2) / 2, z * (W / 2 - 0.12));
        m.rotation.z = Math.atan2(y2 - y1, x2 - x1);
      }
    };
    pillar(ws, belt, wt, roof - 0.06);
    pillar(rt, roof - 0.06, rb, belt);
    const bx = (wt + rt) / 2 + (suv ? -0.1 : 0.05);
    pillar(bx, belt, bx + 0.02, roof - 0.07);
    if (suv) pillar(rt + 0.55, belt, rt + 0.5, roof - 0.07);
    // --- roues ---
    const tireG = new THREE.CylinderGeometry(R, R, 0.24, 28); tireG.rotateX(Math.PI / 2);
    const wallG = new THREE.TorusGeometry(R - 0.03, 0.045, 10, 28);
    const rimG = new THREE.CylinderGeometry(R * 0.62, R * 0.62, 0.25, 24); rimG.rotateX(Math.PI / 2);
    const tire = new THREE.MeshStandardMaterial({ color: '#111214', roughness: 0.92 });
    const rimM = new THREE.MeshStandardMaterial({ color: '#b9bec4', metalness: 0.9, roughness: 0.25 });
    const wheels = [];
    for (const [x, z] of [[-wb, 1], [wb, 1], [-wb, -1], [wb, -1]]) {
      const w = new THREE.Group(); w.position.set(x, R, z * (W / 2 - 0.12)); c.add(w);
      this.mesh(tireG, tire, w);
      for (const s of [-1, 1]) { const t = this.mesh(wallG, tire, w); t.position.z = s * 0.1; }
      const rim = this.mesh(rimG, rimM, w); rim.position.z = z * 0.01;
      for (let k = 0; k < 5; k++) {
        const sp = this.mesh(new THREE.BoxGeometry(R * 1.1, 0.05, 0.04), new THREE.MeshStandardMaterial({ color: '#3a3d42', metalness: 0.6, roughness: 0.4 }), w);
        sp.rotation.z = k / 5 * Math.PI; sp.position.z = z * 0.13;
      }
      this.mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.27, 12).rotateX(Math.PI / 2), chrome, w);
      wheels.push(w);
    }
    // --- détails ---
    const head = new THREE.MeshStandardMaterial({ color: '#f4f6f8', emissive: new THREE.Color(2.4, 2.3, 2.0), emissiveIntensity: 1, roughness: 0.1 });
    const tail = new THREE.MeshStandardMaterial({ color: '#8b0000', emissive: new THREE.Color(1.6, 0.05, 0.05), emissiveIntensity: 1, roughness: 0.2 });
    for (const z of [-1, 1]) {
      const h = this.mesh(new THREE.BoxGeometry(0.08, 0.1, 0.36), head, c); h.position.set(front - 0.03, belt - 0.2, z * (W / 2 - 0.28)); h.rotation.y = z * -0.25;
      const tl = this.mesh(new THREE.BoxGeometry(0.06, 0.12, 0.38), tail, c); tl.position.set(rear - 0.03, belt - 0.15, z * (W / 2 - 0.25));
      const mir = this.mesh(new THREE.BoxGeometry(0.16, 0.1, 0.14), paint, c); mir.position.set(ws - 0.08, belt + 0.06, z * (W / 2 + 0.03));
      for (const x of [bx + 0.35, bx - 0.55]) { const hd = this.mesh(new THREE.BoxGeometry(0.16, 0.03, 0.02), chrome, c); hd.position.set(x, belt - 0.12, z * (W / 2 + 0.005)); }
      for (const x of (suv ? [ws + 0.05, bx, rt + 0.52] : [ws + 0.05, bx, rb + 0.05])) { // lignes des portières
        const dl = this.mesh(new THREE.BoxGeometry(0.012, belt - sill - 0.08, 0.012), dark, c); dl.position.set(x, (belt + sill) / 2 + 0.02, z * (W / 2 + 0.001));
      }
      const sk = this.mesh(new THREE.BoxGeometry(2 * wb - 2 * ar, 0.1, 0.06), dark, c); sk.position.set(0, sill + 0.03, z * (W / 2 - 0.02)); // bas de caisse
    }
    const grille = this.mesh(new THREE.BoxGeometry(0.05, 0.16, W * 0.5), dark, c); grille.position.set(front + 0.01, sill + 0.32, 0);
    for (let k = 0; k < 3; k++) { const gl = this.mesh(new THREE.BoxGeometry(0.06, 0.012, W * 0.5), chrome, c); gl.position.set(front + 0.02, sill + 0.27 + k * 0.05, 0); }
    for (const x of [front + 0.03, rear - 0.03]) {
      const bp = this.mesh(new THREE.BoxGeometry(0.08, 0.12, W - 0.1), dark, c); bp.position.set(x, sill + 0.08, 0);
      const pl = this.mesh(new THREE.BoxGeometry(0.02, 0.11, 0.42), new THREE.MeshStandardMaterial({ color: '#f5f5f5', roughness: 0.5 }), c); pl.position.set(x + Math.sign(x) * 0.04, sill + 0.17, 0);
    }
    this.mesh(new THREE.BoxGeometry(2 * wb + 0.6, 0.18, W - 0.3), dark, c).position.set(0, sill + 0.02, 0); // dessous
    if (type === 'taxi') {
      const sign = this.mesh(new THREE.BoxGeometry(0.5, 0.16, 0.22), new THREE.MeshStandardMaterial({ color: '#fff8d0', emissive: new THREE.Color(1.5, 1.3, 0.6), emissiveIntensity: 1 }), c);
      sign.position.set((wt + rt) / 2, roof + 0.06, 0);
      for (const z of [-1, 1]) { const ch = this.mesh(new THREE.BoxGeometry(1.6, 0.08, 0.01), dark, c); ch.position.set(0, belt - 0.3, z * (W / 2 + 0.002)); }
    }
    if (suv) for (const z of [-1, 1]) { const rr = this.mesh(new THREE.BoxGeometry(1.5, 0.04, 0.05), chrome, c); rr.position.set((wt + rt) / 2, roof + 0.02, z * (W / 2 - 0.3)); }
    c.userData.wheels = wheels;
    return c;
  }

  // ---------- objets des effets ----------
  buildFx() {
    const S = this.scene;
    this.birds = [];
    for (let i = 0; i < 14; i++) { const b = Props.bird(i % 3 === 0 ? 'gull' : 'pigeon'); S.add(b); this.birds.push(b); }
    // animaux au sol : chien + pigeons
    this.dog = Props.dog('#c49a5b'); S.add(this.dog);
    this.groundBirds = [];
    for (let i = 0; i < 7; i++) { const b = Props.bird('pigeon'); b.scale.setScalar(0.9); S.add(b); this.groundBirds.push(b); }
    // avion de ligne
    const pl = new THREE.Group();
    const white = this.std('#eef1f4', { roughness: 0.35, metalness: 0.3 }), blue = this.std('#0d47a1', { roughness: 0.4 });
    const fus = this.mesh(new THREE.CapsuleGeometry(1.1, 14, 8, 16), white, pl); fus.rotation.z = Math.PI / 2;
    const wing = new THREE.Shape(); wing.moveTo(0, 0); wing.lineTo(-3, 9); wing.lineTo(-4.5, 9); wing.lineTo(-3, 0);
    const wG = new THREE.ExtrudeGeometry(wing, { depth: 0.25, bevelEnabled: false }); wG.rotateX(Math.PI / 2);
    for (const s of [-1, 1]) { const w = this.mesh(wG, white, pl); w.position.set(2, -0.5, 0); w.scale.z = s; }
    this.mesh(new THREE.BoxGeometry(2.4, 3.4, 0.2), blue, pl).position.set(-7.5, 2, 0);
    this.mesh(new THREE.BoxGeometry(1.8, 0.15, 6), white, pl).position.set(-7.5, 0.4, 0);
    for (const z of [-4, 4]) { const e = this.mesh(new THREE.CylinderGeometry(0.55, 0.5, 2, 14), this.std('#90a4ae', { metalness: 0.6, roughness: 0.3 }), pl); e.rotation.z = Math.PI / 2; e.position.set(0.8, -1, z); }
    this.plane = pl; S.add(pl);
    // voitures (modèles détaillés : berline, citadine, SUV, taxi)
    this.cars = [];
    const models = [['sedan', '#9e1b1b'], ['taxi', '#f2c200'], ['suv', '#1d3557'], ['hatch', '#2f5d3a'], ['sedan', '#d9dde2'], ['suv', '#2b2b2e']];
    models.forEach(([type, color]) => { const c = this.carModel(type, color); S.add(c); this.cars.push(c); });
    // feu de camp
    const fire = new THREE.Group(); fire.position.set(0, 0, 0.3); S.add(fire);
    const logM = this.std('#ffffff', { map: Tex.bark() });
    for (const a of [0.5, -0.5, 1.6, 2.6]) { const l = this.mesh(new THREE.CylinderGeometry(0.1, 0.12, 1.2, 10), logM, fire); l.rotation.z = Math.PI / 2 - 0.35; l.rotation.y = a; l.position.y = 0.2; }
    const stoneM = this.std('#6d6d6d', { flatShading: true });
    for (let i = 0; i < 11; i++) { const s = this.mesh(new THREE.DodecahedronGeometry(0.17, 1), stoneM, fire); const a = i / 11 * Math.PI * 2; s.position.set(Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75); }
    this.ember = this.mesh(new THREE.CircleGeometry(0.55, 20), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 0.8, 0.1) }), fire, false);
    this.ember.rotation.x = -Math.PI / 2; this.ember.position.y = 0.03;
    this.fire = fire;
    // objets qui flottent
    this.floaters = [];
    const addF = (obj) => { S.add(obj); this.floaters.push(obj); };
    for (let i = 0; i < 5; i++) addF(this.mesh(new THREE.DodecahedronGeometry(0.4 + this.rnd(i) * 0.5, 1), this.std('#7d7d7d', { flatShading: true })));
    for (let i = 0; i < 3; i++) addF(this.mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), this.std('#a1662f')));
    addF(this.mesh(new THREE.SphereGeometry(0.35, 20, 14), this.std('#ff7043', { roughness: 0.4 })));
    const cow = Props.cow(0.9);
    addF(cow);
    const bench = new THREE.Group();
    this.mesh(new THREE.BoxGeometry(1.8, 0.1, 0.5), this.std('#8d6e63'), bench);
    this.mesh(new THREE.BoxGeometry(1.8, 0.4, 0.06), this.std('#8d6e63'), bench).position.set(0, 0.3, -0.22);
    addF(bench);
    addF(this.tree(this.scene, 0, 0, 0.45));
    // bulles (eau qui bout)
    this.bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 12, 8), new THREE.MeshPhysicalMaterial({ color: '#e3f2fd', transparent: true, opacity: 0.6, roughness: 0, clearcoat: 1 }), 220);
    S.add(this.bubbleMesh);
    // inondation
    const fg = new THREE.PlaneGeometry(200, 200, 80, 80); fg.rotateX(-Math.PI / 2);
    this.floodGeo = fg; this.floodBase = Float32Array.from(fg.attributes.position.array);
    this.flood = this.mesh(fg, new THREE.MeshPhysicalMaterial({ color: '#3b6f7e', transparent: true, opacity: 0.82, roughness: 0.06, clearcoat: 1 }), S, false);
    // tsunami
    const sh = new THREE.Shape();
    sh.moveTo(-45, -1); sh.lineTo(-45, 0);
    sh.quadraticCurveTo(-14, 2, -4, 16);
    sh.quadraticCurveTo(0, 22, 5, 19);
    sh.quadraticCurveTo(8, 16, 5.5, 14.5);
    sh.quadraticCurveTo(3, 15, 2.6, 11);
    sh.quadraticCurveTo(2.5, 4, 4, -1);
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 260, bevelEnabled: false, curveSegments: 16, steps: 60 });
    wg.rotateY(-Math.PI / 2); wg.translate(130, 0, 0);
    this.waveGeo = wg; this.waveBase = Float32Array.from(wg.attributes.position.array);
    this.wave = this.mesh(wg, new THREE.MeshPhysicalMaterial({ color: '#0c5b7a', roughness: 0.1, clearcoat: 1, clearcoatRoughness: 0.1 }), S, false);
    // explosions : débris, onde de choc, traces au sol
    this.booms = [];
    for (let i = 0; i < 7; i++) {
      const ring = this.mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 2.4, 1.6), transparent: true, side: THREE.DoubleSide, depthWrite: false }), S, false);
      ring.rotation.x = -Math.PI / 2;
      const scorch = this.mesh(new THREE.CircleGeometry(1, 24), new THREE.MeshBasicMaterial({ color: '#000', transparent: true, opacity: 0.6, depthWrite: false }), S, false);
      scorch.rotation.x = -Math.PI / 2;
      const debris = [];
      for (let k = 0; k < 16; k++) debris.push(this.mesh(new THREE.DodecahedronGeometry(0.12 + this.rnd(k + i * 20) * 0.22, 0), this.std(k % 3 ? '#4e3b2e' : '#6e6e6e', { flatShading: true })));
      this.booms.push({ ring, scorch, debris });
    }
    // météorites
    this.meteors = [];
    for (let i = 0; i < 6; i++) {
      this.meteors.push(this.mesh(new THREE.DodecahedronGeometry(1.1, 1), new THREE.MeshStandardMaterial({ color: '#3e2723', emissive: new THREE.Color(4, 1.2, 0.2), emissiveIntensity: 1, flatShading: true })));
    }
    // pluie / vent
    const mkLines = (n, color, opacity) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.frustumCulled = false; S.add(l); return l;
    };
    this.rain = mkLines(2600, '#a9bdd6', 0.45);
    this.windLines = mkLines(140, '#ffffff', 0.35);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3000 * 3), 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: new THREE.Color(1.3, 1.3, 1.4), size: 0.1, map: Tex.glow(), transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false; S.add(this.snow);
    this.debris = [];
    for (let i = 0; i < 30; i++) this.debris.push(this.mesh(new THREE.BoxGeometry(0.25, 0.03, 0.18), this.std(['#7cb342', '#8d6e63', '#fdd835', '#e0e0e0', '#558b2f'][i % 5])));
    // éclair
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(60 * 3), 3));
    this.bolt = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: new THREE.Color(6, 7, 9), transparent: true, fog: false }));
    this.bolt.frustumCulled = false; S.add(this.bolt);
    this.boltGlow = this.sprite(Tex.glow('200,220,255'), new THREE.Color(1.5, 1.7, 2.2), 1);
    // fissures
    this.cracks = [];
    const crM = new THREE.MeshBasicMaterial({ color: '#0a0a0a' });
    for (let b = 0; b < 8; b++) {
      let x = 0, z = -1.5, a = (b / 8) * Math.PI * 2;
      for (let k = 0; k < 10; k++) {
        a += (this.rnd(b * 20 + k) - 0.5) * 1.1;
        const len = 0.6 + this.rnd(b * 30 + k) * 0.8;
        const seg = this.mesh(new THREE.BoxGeometry(len, 0.04, 0.12 * (1 - k / 13)), crM, S, false);
        seg.position.set(x + Math.cos(a) * len / 2, 0.02, z + Math.sin(a) * len / 2);
        seg.rotation.y = -a;
        seg.userData = { order: k, x, z };
        x += Math.cos(a) * len; z += Math.sin(a) * len;
        this.cracks.push(seg);
      }
    }
  }

  // ---------- objets absurdes ----------
  buildBrainrot() {
    const S = this.scene;
    const shadowAll = (o) => { o.traverse((m) => { if (m.isMesh) m.castShadow = true; }); return o; };
    // pigeon géant couronné
    this.kingPigeon = shadowAll(Props.bird('pigeon'));
    const cr = Props.crown(); cr.position.set(0, 0.16, 0.2); cr.scale.setScalar(0.9); this.kingPigeon.add(cr);
    this.kingPigeon.scale.setScalar(16);
    S.add(this.kingPigeon);
    // requin en baskets
    this.shark = shadowAll(Props.shark()); S.add(this.shark);
    // croissant spatial
    this.croissant = shadowAll(Props.croissant()); S.add(this.croissant);
    this.ufoLight = new THREE.PointLight('#8fffe0', 0, 30, 1.2); S.add(this.ufoLight);
    // canard géant
    this.duck = shadowAll(Props.duck()); S.add(this.duck);
    // disco
    this.disco = Props.discoBall(); S.add(this.disco);
    this.discoBeams = [];
    const cols = ['#ff2bd6', '#00e5ff', '#ffe600', '#7cff4f', '#ff5a1f', '#8a5bff'];
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 1.6, 16, 20, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i]).multiplyScalar(1.6), transparent: true, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide }));
      m.geometry.translate(0, -8, 0);
      S.add(m); this.discoBeams.push(m);
    }
    this.discoLights = cols.slice(0, 3).map((c) => { const l = new THREE.PointLight(c, 0, 25, 1.3); S.add(l); return l; });
    // pluie de baguettes
    this.baguettes = new THREE.InstancedMesh(Props.baguetteGeo(), new THREE.MeshStandardMaterial({ color: '#d99a3e', roughness: 0.6, map: Tex.pastry() }), 160);
    this.baguettes.castShadow = true; this.baguettes.frustumCulled = false;
    S.add(this.baguettes);
    // pluie de vaches
    this.rainCows = [0, 1, 2, 3, 4].map(() => { const c = shadowAll(Props.cow(0.9)); S.add(c); return c; });
  }

  renderBrainrot(scene, t, has, R, A, Sm) {
    const out = { shake: 0 };
    const scared = ['panic', 'flyaway', 'surprise'].includes(scene.action);
    // --- pigeon roi ---
    const kp = this.kingPigeon;
    kp.visible = has('giant_pigeon');
    if (kp.visible) {
      const land = has('shake') ? World.clamp(t / 1.4, 0, 1) : 1;
      const y = 0.18 * 16 + (1 - World.ease(land)) * 40;
      kp.position.set(2.8, y, -11);
      kp.rotation.set(Math.max(0, Math.sin(t * 1.3)) * 0.25 * land, -0.5 + Math.sin(t * 0.4) * 0.3, 0);
      Props.flapBird(kp, t * 6, land >= 1);
      if (land < 1 && land > 0.85) out.shake = 0.3;
    }
    // --- requin ---
    const sh = this.shark;
    sh.visible = has('shark') || has('shark_jump');
    if (sh.visible) {
      let x = 1.9 + Math.sin(t * 0.7) * 0.7, y = 0, walk = 1;
      if (has('shark_jump')) {
        const a = World.clamp((t - 0.6) / (scene.dur - 1.2), 0, 1);
        y = Math.max(0, 4 * a * (1 - a) * 30);
        walk = a > 0 && a < 1 ? 0.2 : 1;
        x = 1.9;
      }
      sh.position.set(x, y, 2.3);
      sh.rotation.y = -0.35 + Math.cos(t * 0.7) * 0.4;
      Props.animateShark(sh, t, walk);
    }
    // --- croissant spatial ---
    const cs = this.croissant;
    cs.visible = has('croissant_ufo');
    this.ufoLight.intensity = 0;
    if (cs.visible) {
      const arrive = World.ease(World.clamp(t / 1.5, 0, 1));
      cs.position.set(-0.5 + Math.sin(t * 0.6) * 0.6, 13.5 + (1 - arrive) * 30 + Math.sin(t * 1.4) * 0.3, -7);
      cs.rotation.set(0.15, t * 0.25, Math.sin(t * 0.8) * 0.06);
      cs.userData.lights.forEach((l, k) => { l.material.emissiveIntensity = 0.4 + 0.6 * Math.max(0, Math.sin(t * 6 - k)); });
      const beamOn = t > 1.4;
      cs.userData.beam.visible = beamOn;
      cs.userData.beam.material.opacity = 0.12 + 0.06 * Math.sin(t * 10);
      if (beamOn) {
        this.ufoLight.position.set(cs.position.x, 2, cs.position.z + 1); this.ufoLight.intensity = 6;
        for (let k = 0; k < 60; k++) {
          const a = ((t * 0.6 + R(k + 1500)) % 1);
          const an = R(k + 1501) * 6.28 + t;
          A.add(cs.position.x + Math.cos(an) * (2.5 - a * 1.8), a * 9, cs.position.z + Math.sin(an) * (2.5 - a * 1.8), 0.15, 0.8, 2.4, 2, 1 - a);
        }
      }
    }
    // --- canard géant ---
    const dk = this.duck;
    dk.visible = has('duck');
    if (dk.visible) {
      const ocean = scene.bg === 'ocean';
      const s = ocean ? 3.2 : 2.6;
      dk.scale.setScalar(s);
      if (ocean) { dk.position.set(-2 + Math.sin(t * 0.3) * 2, -0.9 + Math.sin(t * 1.6) * 0.25, -16); dk.rotation.set(Math.sin(t * 1.2) * 0.08, 0.9 + Math.sin(t * 0.5) * 0.2, Math.sin(t * 1.5) * 0.06); }
      else {
        const k = t / scene.dur;
        const bounce = Math.abs(Math.sin(t * 3)) * 2.5 * (1 - k * 0.5);
        dk.position.set(-14 + 28 * k, bounce, -6); dk.rotation.set(0, 0, -t * 0.5);
        if (Math.abs(Math.sin(t * 3)) < 0.08) out.shake = Math.max(out.shake, 0.15);
      }
    }
    // --- disco ---
    const dOn = has('disco');
    this.disco.visible = dOn;
    this.discoBeams.forEach((b) => { b.visible = dOn; });
    this.discoLights.forEach((l) => { l.intensity = 0; });
    if (dOn) {
      this.disco.position.set(0, 6.8, -2.5);
      this.disco.userData.ball.rotation.y = t * 1.2;
      this.discoBeams.forEach((b, i) => {
        b.position.copy(this.disco.position);
        b.rotation.set(Math.PI + Math.sin(t * 1.3 + i) * 0.7, 0, Math.cos(t * 1.1 + i * 1.7) * 0.7);
      });
      this.discoLights.forEach((l, i) => {
        l.position.set(Math.sin(t * 2 + i * 2.1) * 5, 3, Math.cos(t * 2 + i * 2.1) * 3);
        l.intensity = 3 * (0.5 + 0.5 * Math.sin(t * 8 + i * 2));
      });
      for (let k = 0; k < 80; k++) { // reflets de la boule
        const a = R(k + 1700) * 6.28 + t * 1.2, el = R(k + 1701) * 1.2;
        const d = 6 + R(k + 1702) * 10;
        const c = [[2, 0.4, 1.8], [0.3, 1.8, 2], [2, 1.8, 0.3]][k % 3];
        A.add(Math.cos(a) * d, 6.8 - Math.sin(el) * d * 0.6, -2.5 + Math.sin(a) * d * 0.6, 0.18, c[0], c[1], c[2], 0.9 * (0.5 + 0.5 * Math.sin(t * 9 + k)));
      }
    }
    // --- pluie de baguettes ---
    const bOn = has('baguette_rain');
    this.baguettes.visible = bOn;
    if (bOn) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(1.7, 1.7, 1.7), p = new THREE.Vector3();
      for (let i = 0; i < 160; i++) {
        const t0 = R(i + 1800) * scene.dur * 0.75;
        const x = (R(i + 1801) - 0.5) * 18, z = 4 - R(i + 1802) * 16;
        const d = t - t0;
        const h0 = 22 + R(i + 1803) * 8;
        let y = h0 - 4.9 * d * d;
        if (d < 0) y = 99;
        const landed = y <= 0.09;
        e.set(landed ? 0 : d * (2 + R(i) * 3), R(i + 1804) * 6, landed ? 0 : d * 3);
        q.setFromEuler(e);
        p.set(x, landed ? 0.13 : y, z);
        m.compose(p, q, sc);
        this.baguettes.setMatrixAt(i, m);
      }
      this.baguettes.instanceMatrix.needsUpdate = true;
    }
    // --- pluie de vaches ---
    this.rainCows.forEach((c, i) => {
      c.visible = has('cow_rain');
      if (!c.visible) return;
      const t0 = 0.2 + i * 0.55;
      const d = Math.max(0, t - t0);
      const y = 30 - 4.9 * d * d;
      const x = (R(i + 1900) - 0.5) * 14, z = -4 - R(i + 1901) * 8;
      if (y > 0) { c.position.set(x, y, z); c.rotation.set(d * 2, i, d * 3); Props.animateCow(c, t * 4, i, 1.5); }
      else {
        const after = d - Math.sqrt(30 / 4.9);
        c.position.set(x, Math.abs(Math.sin(after * 8)) * 0.8 * Math.exp(-after * 4), z); c.rotation.set(0, i, 0);
        Props.animateCow(c, t, i, 0);
        if (after < 0.25) out.shake = Math.max(out.shake, 0.25);
        if (after < 1) for (let k = 0; k < 10; k++) Sm.add(x + Math.cos(k) * (0.5 + after * 2), 0.3 + after, z + Math.sin(k) * (0.5 + after), 1 + after * 2, 0.5, 0.45, 0.38, 0.6 * (1 - after));
      }
    });
    return out;
  }

  // ---------- explosion animée (age en secondes) ----------
  boom(b, pos, age, scale = 1) {
    if (age < 0) return 0;
    const R = (i) => this.rnd(i + pos.x * 13 + pos.z * 7);
    b.scorch.visible = true;
    b.scorch.position.set(pos.x, 0.025, pos.z);
    b.scorch.scale.setScalar(scale * 2.5 * Math.min(1, age * 4 + 0.01));
    if (age > 4) return 0;
    const A = this.pAdd, Sm = this.pSmoke;
    // boule de feu
    for (let k = 0; k < 46; k++) {
      const a = Math.min(1, age / (0.9 + R(k) * 0.5));
      if (a >= 1) continue;
      const dx = R(k + 1) - 0.5, dy = R(k + 2) * 0.9, dz = R(k + 3) - 0.5;
      const sp = 4.5 * scale * Math.sqrt(a);
      const heat = 1 - a;
      A.add(pos.x + dx * sp, pos.y + 0.4 + dy * sp + a * 2 * scale, pos.z + dz * sp,
        scale * (1.6 + 3 * Math.sqrt(a)) * (0.7 + R(k + 4) * 0.6),
        4 * heat + 1.2, 2.2 * heat * heat + 0.3, 0.6 * heat * heat * heat + 0.05, heat * 0.9);
    }
    // étincelles balistiques
    for (let k = 0; k < 70; k++) {
      const life = 0.8 + R(k + 20) * 1.2;
      if (age > life) continue;
      const v = [(R(k + 21) - 0.5) * 16, 5 + R(k + 22) * 12, (R(k + 23) - 0.5) * 16];
      const y = pos.y + v[1] * age * scale - 4.9 * age * age;
      if (y < 0) continue;
      A.add(pos.x + v[0] * age * scale, y, pos.z + v[2] * age * scale, 0.18 * scale, 5, 2.6, 0.8, 1 - age / life);
    }
    // fumée qui monte
    for (let k = 0; k < 40; k++) {
      const st = Math.max(0, age - 0.15 - R(k + 40) * 0.4);
      if (st <= 0) continue;
      const g = 0.18 + R(k + 41) * 0.12;
      const sp = Math.min(1, st);
      Sm.add(pos.x + (R(k + 42) - 0.5) * 6 * scale * sp, pos.y + 1 + st * 2.4 * scale + R(k + 43) * 3 * scale * sp, pos.z + (R(k + 44) - 0.5) * 5 * scale,
        scale * (2.5 + st * 3), g, g * 0.95, g * 0.9, 0.85 * (1 - age / 4) * Math.min(1, st * 3));
    }
    // poussière qui roule au sol
    for (let k = 0; k < 30; k++) {
      const an = k / 30 * Math.PI * 2;
      const d = scale * (1 + 9 * (1 - Math.exp(-age * 2)));
      Sm.add(pos.x + Math.cos(an) * d, 0.5 + R(k + 60) * 0.6, pos.z + Math.sin(an) * d, scale * (1.5 + age * 1.5), 0.45, 0.4, 0.33, 0.6 * Math.max(0, 1 - age / 3));
    }
    const ra = Math.min(1, age / 0.9);
    b.ring.visible = age < 0.9;
    b.ring.position.set(pos.x, 0.1, pos.z);
    b.ring.scale.setScalar(scale * (1 + ra * 14));
    b.ring.material.opacity = 0.9 * (1 - ra);
    b.debris.forEach((d, k) => {
      d.visible = age < 3.5;
      const v = [(R(k + 80) - 0.5) * 14 * scale, (5 + R(k + 81) * 10) * scale, (R(k + 82) - 0.5) * 14 * scale];
      const tl = (v[1] + Math.sqrt(v[1] * v[1] + 19.6 * pos.y)) / 9.8; // instant où il touche le sol
      const tt = Math.min(age, tl);
      d.position.set(pos.x + v[0] * tt, Math.max(0.12, pos.y + v[1] * tt - 4.9 * tt * tt), pos.z + v[2] * tt);
      d.rotation.set(tt * 8 + k, tt * 6, 0);
    });
    return Math.max(0, 1 - age / 0.7);
  }

  // ---------- caméra ----------
  cameraFor(scene, t) {
    const num = scene.kind === 'intro' ? -1 : scene.kind === 'outro' ? -2 : (scene.num || 0);
    const k = World.ease(World.clamp(t / scene.dur, 0, 1));
    let dist = 14.5, height = 2.6, ang = 0, tx = 0, ty = 3.2;
    const fx = scene.fx || [];
    const sky = ['birds_fall', 'plane_fall', 'meteor', 'moon_gone', 'lightning', 'plane'].some((f) => fx.includes(f));
    const shots = ['push', 'orbitL', 'crane', 'orbitR', 'pull'];
    let shot = num === -1 ? 'intro' : num === -2 ? 'push' : shots[num % shots.length];
    if (sky && num >= 0) shot = 'low';
    if (scene.action === 'float' || scene.action === 'fall') shot = 'tiltUp';
    if (scene.bg === 'space') { dist = 16; }
    switch (shot) {
      case 'intro': ang = 0.45 - 0.45 * k; dist = 16.5 - 2 * k; break;
      case 'push': dist = 16 - 2.5 * k; break;
      case 'pull': dist = 13.5 + 2.5 * k; height = 2.2; break;
      case 'orbitL': ang = 0.3 - 0.24 * k; break;
      case 'orbitR': ang = -0.3 + 0.24 * k; break;
      case 'crane': height = 1.8 + 2.4 * k; ty = 3.2 + 0.3 * k; break;
      case 'low': height = 1.1; ty = 4.9 + 0.5 * k; dist = 14 - 1 * k; ang = 0.12 * (1 - k); break;
      case 'tiltUp': height = 2.2; ty = 3.4 + 2.4 * k; dist = 15; break;
    }
    if (scene.action === 'flyaway') tx = 1.6 * k;
    if (fx.includes('tsunami')) { dist += 2; ty += 1.5; }
    // léger mouvement "caméra à l'épaule"
    const hx = Math.sin(t * 0.7 + num) * 0.06, hy = Math.sin(t * 0.9 + num * 2) * 0.04;
    const cam = this.camera;
    cam.position.set(tx + Math.sin(ang) * dist + hx, height + hy, Math.cos(ang) * dist);
    cam.lookAt(tx, ty, 0);
    return shot;
  }

  // ---------- rendu d'une image ----------
  render(scene, t) {
    const fx = scene.fx || [];
    const has = (f) => fx.includes(f);
    const R = (i) => this.rnd(i);
    const A = this.pAdd, Sm = this.pSmoke;
    A.begin(); Sm.begin();
    const sky = World.skyState(scene.sky, t, scene.dur);
    const dark = sky.dark;
    const c1 = new THREE.Color(sky.top[0]).lerp(new THREE.Color(sky.top[1]), sky.k);
    const c2 = new THREE.Color(sky.bottom[0]).lerp(new THREE.Color(sky.bottom[1]), sky.k);
    const isSpace = scene.bg === 'space';
    const skyName = sky.k > 0.5 ? sky.b : sky.a;
    const sunVisible = has('sun') || has('sun_hot');
    const harsh = sunVisible && dark > 0.6; // ciel noir mais soleil présent (ex : plus d'air)
    const cloud = { day: 0.42, sunset: 0.38, storm: 0.95, night: 0.25, red: 0.5, green: 0.5 }[skyName] || 0;
    const cloudCol = { day: '#ffffff', sunset: '#ffb38a', storm: '#5a606b', night: '#1a2035', red: '#7a3020', green: '#bfe8cf' }[skyName] || '#ffffff';
    const sunCol = has('sun_hot') ? new THREE.Color(1.6, 0.5, 0.15) : new THREE.Color(1, 0.92, 0.75);
    const sunAmt = (sunVisible || dark < 0.4) && !isSpace && skyName !== 'storm' ? (harsh ? 0.4 : 1) : 0;
    const setSky = (u) => {
      u.top.value.copy(c1); u.bottom.value.copy(c2);
      u.cloud.value = cloud; u.cloudCol.value.set(cloudCol);
      u.sunCol.value.copy(sunCol); u.sunAmt.value = sunAmt;
    };
    setSky(this.skyMat.uniforms);
    this.skyMat.uniforms.time.value = t + (scene.start || 0);
    // carte d'environnement (reflets et lumière ambiante), mise en cache
    const q = (c) => [c.r, c.g, c.b].map((v) => Math.round(v * 40)).join(',');
    const envKey = `${q(c1)}|${q(c2)}|${cloud}|${cloudCol}|${sunAmt}|${has('sun_hot')}`;
    this.envGround.material.color.copy(c2).multiplyScalar(0.35);
    this.scene.environment = this.envFor(envKey, (u) => { setSky(u); u.time.value = 0; });

    this.scene.fog.color.copy(c2);
    this.scene.fog.near = isSpace ? 500 : 50; this.scene.fog.far = isSpace ? 2000 : (skyName === 'storm' ? 150 : 280);

    // éclairage
    let sunI = harsh ? 2.2 : THREE.MathUtils.lerp(1.9, 0.3, dark);
    let hemiI = THREE.MathUtils.lerp(0.3, 0.1, dark);
    if (isSpace) { sunI = 2.2; hemiI = 0.06; }
    if (has('sun_hot')) sunI = 2.5;
    if (skyName === 'storm') sunI *= 0.45;
    this.sun.intensity = sunI;
    this.sun.color.set(has('sun_hot') ? '#ffa060' : skyName === 'sunset' ? '#ffb070' : dark > 0.6 && !harsh ? '#8fa8ff' : '#fff1dc');
    this.hemi.intensity = hemiI;
    this.hemi.color.copy(c1).lerp(new THREE.Color('#ffffff'), 0.5);
    this.hemi.groundColor.set(dark > 0.6 ? '#151520' : '#5e5444');
    this.rim.intensity = dark > 0.6 ? 0.35 : 0.6;
    this.envIntensity = THREE.MathUtils.lerp(0.55, 0.15, dark) * (harsh ? 0.4 : 1);
    this.exposure = THREE.MathUtils.lerp(0.85, 1.25, dark) * (harsh ? 0.85 : 1);
    this.bloomStrength = THREE.MathUtils.lerp(0.45, 0.9, dark);
    let lightningOn = false;
    if (has('lightning')) {
      const cyc = t % 2.2;
      lightningOn = cyc < 0.12 || (cyc > 0.2 && cyc < 0.26);
      if (lightningOn) this.hemi.intensity += 2.5;
    }

    // ciel : étoiles, soleil, lune, Terre
    this.stars.visible = dark > 0.4 || has('stars') || isSpace;
    this.stars.material.opacity = isSpace ? 1 : Math.max(World.clamp((dark - 0.3) * 1.6, 0, 1), has('stars') ? 0.9 : 0);
    this.sunGroup.visible = sunVisible;
    if (sunVisible) {
      const hot = has('sun_hot');
      const pulse = hot ? 1 + Math.sin(t * 5) * 0.06 : 1;
      this.sunGroup.scale.setScalar((hot ? 1.8 : 1) * pulse);
      this.sunBall.material.color.setRGB(hot ? 16 : 14, hot ? 5 : 12, hot ? 1.5 : 8);
      this.sunGlow.material.color.setRGB(hot ? 3 : 2, hot ? 0.9 : 1.7, hot ? 0.3 : 1.2);
    }
    this.moonGroup.visible = has('moon') || has('moon_gone');
    if (has('moon_gone')) {
      const k = World.clamp((t - 0.9) / 0.7, 0, 1);
      this.moonGroup.scale.setScalar(Math.max(0.001, 1 - World.ease(k)));
      this.moonGroup.visible = k < 1;
      if (t > 0.9 && t < 3.2) {
        const a = (t - 0.9) / 2.3;
        for (let i = 0; i < 80; i++) {
          const an = R(i) * Math.PI * 2, el = (R(i + 1) - 0.5) * Math.PI;
          const d = a * (15 + R(i + 2) * 20);
          A.add(-20 + Math.cos(an) * Math.cos(el) * d, 40 + Math.sin(el) * d, -130 + Math.sin(an) * Math.cos(el) * d, 3 * (1 - a) + 1, 2, 2.1, 2.5, 1 - a);
        }
      }
    } else this.moonGroup.scale.setScalar(1);
    this.skyEarth.visible = has('earth');
    this.skyEarth.rotation.y = t * 0.1;

    // décor
    for (const [k, env] of Object.entries(this.envs)) env.visible = k === (scene.bg in this.envs ? scene.bg : 'city');
    const env = this.envs[scene.bg] || this.envs.city;
    const snowy = has('snow') || has('ice') ? World.clamp(t / 2, 0, 1) * 0.7 : 0;
    for (const g of env.userData.grounds || []) {
      if (!g.userData.baseColor) g.userData.baseColor = g.material.color.clone();
      g.material.color.copy(g.userData.baseColor).lerp(new THREE.Color('#dfe9f2'), snowy);
      g.material.emissive.setRGB(snowy * 0.55, snowy * 0.6, snowy * 0.68);
      g.material.roughness = has('rain') || has('flood') ? 0.35 : 0.9; // sol mouillé
    }
    const nightLights = World.clamp((dark - 0.35) * 2, 0, 1) * (harsh ? 0.6 : 1);
    if (env.userData.buildings) {
      const collapse = has('collapse');
      for (const b of env.userData.buildings) {
        const u = b.userData;
        u.mat.emissiveIntensity = nightLights * 0.85;
        if (u.shopM) u.shopM.emissiveIntensity = 0.25 + nightLights * 1.6;
        if (u.signM) u.signM.emissiveIntensity = nightLights * 1.2;
        let st = 0;
        if (collapse) st = World.clamp((t - 0.3 - R(u.k + 3) * 1.6) / 2.2, 0, 1);
        const e = World.ease(st);
        b.position.y = -u.h * 0.85 * e;
        b.rotation.z = (R(u.k + 7) - 0.5) * 0.5 * e;
        b.rotation.x = (R(u.k + 8) - 0.5) * 0.3 * e;
        const shake = (has('shake') || has('cracks')) && !collapse ? 0.04 : collapse && st > 0 && st < 1 ? 0.15 : 0;
        b.position.x = u.x + Math.sin(t * 40 + u.k) * shake;
        if (collapse && st > 0.02 && st < 1 && u.z > -45) {
          for (let k = 0; k < 10; k++) {
            const a = (t * 0.5 + k / 10) % 1;
            Sm.add(u.x + (R(k + u.k) - 0.5) * 9, 1 + a * 9 * st + u.h * (1 - e) * 0.1, u.z + 4 + R(k + 3) * 2, 6 + a * 8, 0.42, 0.38, 0.33, 0.55 * Math.sin(Math.PI * a) * Math.sin(Math.PI * st));
          }
        }
      }
      for (const l of env.userData.lamps) { l.lampM.emissiveIntensity = nightLights * 3; l.glow.visible = nightLights > 0.1; l.glow.material.opacity = nightLights; }
    }
    this.lampLights.forEach((l) => { l.intensity = (scene.bg === 'city' || !(scene.bg in this.envs)) ? nightLights * 2.2 : 0; });
    if (env.userData.winM) env.userData.winM.emissiveIntensity = nightLights * 2;
    if (env.userData.cows) env.userData.cows.forEach((c, i) => { Props.animateCow(c, t + (scene.start || 0), i * 2.3, 0); c.visible = !has('float_objects') || i > 0; });
    if (env.userData.waterGeo) {
      const g = env.userData.waterGeo, p = g.attributes.position.array, b0 = env.userData.waterBase;
      const boil = has('boil');
      for (let i = 0; i < p.length; i += 3) {
        const x = b0[i], z = b0[i + 2];
        let y = 0.22 * Math.sin(x * 0.25 + t * 1.3) + 0.18 * Math.sin(z * 0.35 + t * 1.7) + 0.07 * Math.sin((x * 0.7 + z) * 0.9 + t * 2.6) + 0.03 * Math.sin(x * 2.1 - z * 1.7 + t * 4);
        if (boil) y += 0.22 * Math.sin(x * 3.1 + t * 9 + z) * Math.sin(z * 2.7 + t * 7);
        p[i + 1] = y * Math.min(1, (-z - 3) / 6);
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      env.userData.waterMat.color.set(dark > 0.6 ? '#06223a' : '#0b5f8a');
      if (has('ice')) env.userData.waterMat.color.lerp(new THREE.Color('#e6f6ff'), World.clamp(t / 2, 0, 1));
      if (!has('ice')) { // écume du rivage
        for (let k = 0; k < 90; k++) {
          const x = (R(k + 300) - 0.5) * 40;
          const wave = Math.sin(t * 1.2 + x * 0.1);
          Sm.add(x, 0.05, -3.8 + wave * 0.4 + R(k + 301) * 0.3, 0.5 + R(k + 302) * 0.5, 1, 1, 1, 0.22 * (0.6 + 0.4 * wave));
        }
      }
    }

    // personnages
    const n = World.clamp(scene.count == null ? 5 : scene.count, 0, 10);
    const lay = Poses.layout(n, scene);
    const marks = [];
    this.chars.forEach((c, i) => {
      const vis = i < n;
      c.root.visible = vis;
      c.sweat.forEach((s) => { s.visible = false; });
      if (!vis) return;
      const p = Poses.get(scene.action, i, t, scene.dur, lay[i]);
      Char3D.apply(c, p);
      const hk = has('bighead') ? 1 + 1.3 * World.ease(World.clamp(t / 0.6, 0, 1)) : 1;
      c.head.scale.set(0.9 * hk, 1.12 * hk, 0.98 * hk);
      if (p.mark || p.zzz) marks.push({ c, kind: p.zzz ? 'zzz' : p.mark, i });
      if (p.sweat) {
        c.root.updateMatrixWorld(true);
        c.head.getWorldPosition(this.tmpV);
        c.sweat.forEach((s, k) => {
          const a = (t * 1.3 + k * 0.5 + i * 0.3) % 1;
          s.visible = true;
          s.position.set(this.tmpV.x + (k ? 0.13 : -0.13), this.tmpV.y + 0.05 - a * 0.35, this.tmpV.z + 0.1);
        });
      }
      if (p.dust >= 0 && p.dust < 1.5) {
        const a = p.dust / 1.5;
        for (let k = 0; k < 14; k++) {
          const an = k / 14 * Math.PI * 2;
          Sm.add(p.x + Math.cos(an) * (0.4 + a * 1.4), 0.15 + a * 0.5 + R(k) * 0.2, p.z + Math.sin(an) * (0.3 + a), 0.7 + a * 1.5, 0.5, 0.46, 0.4, 0.6 * (1 - a));
        }
      }
    });

    // --- effets ---
    const birdsOn = has('birds') || has('birds_fall');
    this.birds.forEach((b, i) => {
      b.visible = birdsOn;
      if (!birdsOn) return;
      const y0 = 8 + R(i + 4) * 6, z = -6 - R(i + 5) * 16;
      const x0 = ((R(i) * 60 + t * (3.5 + R(i + 1) * 2)) % 60) - 30;
      const flap = Math.sin(t * 11 + i * 2) * 0.7;
      if (has('birds_fall')) {
        const s0 = 0.1 + R(i + 3) * 0.8;
        const d = Math.max(0, t - s0);
        const y = y0 - 4.9 * d * d;
        if (y > 0.12) {
          b.position.set(x0 - t * 2 + (t < s0 ? 0 : d * 2), y, z);
          b.rotation.set(d * 4, 0, d * 6);
          Props.flapBird(b, d > 0 ? 0.6 : t * 11 + i * 2, false);
        } else {
          b.position.set(x0 - s0 * 2, 0.1, z);
          b.rotation.set(0, i, Math.PI / 2);
        }
      } else {
        b.position.set(x0, y0 + Math.sin(t * 2 + i) * 0.6, z);
        b.rotation.set(0, Math.PI / 2, Math.sin(t * 2 + i) * 0.15);
        Props.flapBird(b, t * 11 + i * 2, false);
      }
    });
    // animaux au sol : chien qui trotte, pigeons qui picorent (et s'envolent en cas de panique)
    const animalsOn = has('animals');
    this.dog.visible = animalsOn;
    this.groundBirds.forEach((b) => { b.visible = animalsOn; });
    if (animalsOn) {
      const scared = ['panic', 'flyaway', 'surprise', 'jump'].includes(scene.action) || has('shake');
      const dx = ((t * (scared ? 5 : 2.2)) % 26) - 13;
      this.dog.position.set(dx, 0, 2.8); this.dog.rotation.y = 0;
      Props.animateDog(this.dog, t, 1, scared ? 1.8 : 1);
      this.groundBirds.forEach((b, i) => {
        const x = (R(i + 800) - 0.5) * 10, z = 1.4 + R(i + 801) * 3;
        const up = scared ? Math.max(0, t - R(i) * 0.4) : 0;
        b.position.set(x + up * 2 * (R(i + 802) - 0.5), 0.18 + up * up * 2.5 + up * 1.5, z - up * 2);
        b.rotation.set(up > 0 ? -0.3 : Math.max(0, Math.sin(t * 5 + i * 3)) * 0.5, R(i + 803) * 6, 0);
        Props.flapBird(b, t * 14 + i, up <= 0);
      });
    }
    // explosions : tout est caché, puis réaffiché par les effets actifs
    let flash = 0, shakeBoost = 0;
    for (const b of this.booms) { b.ring.visible = false; b.scorch.visible = false; b.debris.forEach((d) => { d.visible = false; }); }
    // avion
    const planeOn = has('plane') || has('plane_fall');
    this.plane.visible = planeOn;
    if (planeOn) {
      if (has('plane_fall')) {
        const T = 2.6, z = -55;
        const at = (tt) => { const k = Math.min(1, tt / T); return [-45 + 55 * k, Math.max(0, 34 - 34 * k * k)]; };
        const [x, y] = at(t);
        this.plane.position.set(x, y, z);
        this.plane.rotation.set(0.15 * t, 0, -0.25 - 0.9 * Math.min(1, t / T));
        this.plane.visible = t < T;
        for (let k = 0; k < 90; k++) {
          const back = k * 0.03;
          if (t - back < 0.2 || t - back > T) continue;
          const [sx, sy] = at(t - back);
          const g = 0.12;
          Sm.add(sx - 3, sy + 1, z + (R(k) - 0.5), 2 + back * 4, g, g, g, 0.8 * Math.max(0, 1 - back / 2.7));
          if (k < 20) A.add(sx - 2, sy, z, 1.6 - k * 0.05, 4, 1.6, 0.3, 1 - k / 20);
        }
        const f = this.boom(this.booms[6], { x: 10, y: 0, z: -55 }, t - T, 3.5);
        if (f > 0) { flash = Math.max(flash, f); this.flashLight.position.set(10, 6, -48); shakeBoost = Math.max(shakeBoost, f * 0.5); }
      } else {
        this.plane.position.set(-80 + (t / scene.dur) * 160, 32, -70);
        this.plane.rotation.set(0, 0, 0.03);
      }
    }
    // voitures
    const carMode = has('cars_fly') ? 'fly' : has('cars_float') ? 'float' : has('cars') ? 'drive' : null;
    this.cars.forEach((c, i) => {
      c.visible = !!carMode && i < 5;
      if (!c.visible) return;
      const lane = i % 2 ? -7.2 : -4.2, dir = i % 2 ? -1 : 1;
      const x = ((R(i) * 50 + i * 9 + dir * t * 7) % 50 + 50) % 50 - 25;
      if (carMode === 'drive') {
        c.position.set(x, 0, lane); c.rotation.set(0, dir > 0 ? 0 : Math.PI, 0);
        for (const w of c.userData.wheels) w.rotation.z = -t * 18;
      } else if (carMode === 'fly') {
        const x0 = (i - 2) * 5, st = Math.max(0, t - 0.3 - i * 0.12);
        c.position.set(x0 + 6 * st + 5 * st * st, Math.min(6, 4 * st), lane + st);
        c.rotation.set(st * 2, 0, -st * 4);
      } else {
        const x0 = (i - 2) * 5, st = Math.max(0, t - i * 0.2);
        c.position.set(x0, 0.6 * st + 0.04 * st * st, lane);
        c.rotation.set(Math.sin(st * 0.7 + i) * 0.4, st * 0.2, st * 0.25 * (i % 2 ? 1 : -1));
      }
    });
    // feu de camp
    const fireOn = has('fire') || has('fire_out');
    this.fire.visible = fireOn;
    this.fireLight.intensity = 0;
    if (fireOn) {
      const k = has('fire_out') ? World.clamp(1 - t / 0.9, 0, 1) : 1;
      const fx0 = 0, fz0 = 0.3;
      this.ember.material.color.setRGB(3 * (0.3 + 0.7 * k), 0.7 * (0.3 + 0.7 * k), 0.1);
      for (let i = 0; i < 160 * k; i++) {
        const life = 0.5 + R(i) * 0.5;
        const a = ((t + R(i + 1) * life) % life) / life;
        const r = 0.4 * (1 - a) * Math.sqrt(R(i + 2));
        const an = R(i + 3) * 6.28 + t * 2;
        const heat = 1 - a;
        A.add(fx0 + Math.cos(an) * r + Math.sin(t * 3 + i) * 0.05 * a, 0.2 + a * 1.7 * k, fz0 + Math.sin(an) * r,
          (0.55 * heat + 0.15) * (0.6 + 0.4 * k), 3.5 * heat + 0.6, 1.6 * heat * heat + 0.2, 0.4 * heat * heat * heat + 0.02, (1 - a) * 0.8);
      }
      for (let i = 0; i < 30 * k; i++) { // braises qui s'envolent
        const life = 1.5 + R(i + 50) * 1.5;
        const a = ((t + R(i + 51) * life) % life) / life;
        A.add(fx0 + Math.sin(t * 2 + i) * 0.4 * a + (R(i + 52) - 0.5) * 0.4, 0.4 + a * 4, fz0 + (R(i + 53) - 0.5) * 0.4 + Math.cos(t * 1.7 + i) * 0.3 * a, 0.06, 5, 2, 0.4, 1 - a);
      }
      const smokeN = has('fire_out') ? 45 : 14;
      for (let i = 0; i < smokeN; i++) {
        const a = ((t * 0.35 + i / smokeN) % 1);
        const g = 0.2;
        Sm.add(fx0 + Math.sin(t * 0.8 + i) * 0.4 * a, 1 + a * 6, fz0 + a * 0.6, 0.8 + a * 3, g, g, g, (has('fire_out') ? 0.7 * World.clamp(t / 0.4, 0, 1) : 0.25) * (1 - a));
      }
      this.fireLight.position.set(fx0, 1.1, fz0);
      this.fireLight.intensity = k * (6 + Math.sin(t * 23) * 1 + Math.sin(t * 37) * 0.7);
    }
    // objets qui flottent
    const floatOn = has('float_objects');
    this.floaters.forEach((o, i) => {
      o.visible = floatOn;
      if (!floatOn) return;
      const x = (R(i + 70) - 0.5) * 14, z = -2 - R(i + 71) * 8;
      const st = Math.max(0, t - R(i + 72) * 0.6);
      o.position.set(x + Math.sin(st * 0.5 + i) * 0.5, 0.3 + st * (0.5 + R(i + 73) * 0.6) + R(i + 74) * 0.5, z);
      o.rotation.set(st * (R(i + 75) - 0.5) * 1.5, st * (R(i + 76) - 0.5), st * (R(i + 77) - 0.5) * 1.5);
    });
    // eau qui bout
    const boilOn = has('boil');
    this.bubbleMesh.visible = boilOn;
    if (boilOn) {
      const m = new THREE.Matrix4(), qq = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
      const ocean = scene.bg === 'ocean';
      for (let i = 0; i < 220; i++) {
        const life = 0.4 + R(i) * 0.6;
        const a = ((t + R(i + 1) * life) % life) / life;
        const x = (R(i + 2) - 0.5) * 36, z = ocean ? -4.5 - R(i + 3) * 30 : -3 - R(i + 3) * 10;
        ps.set(x, (ocean ? 0.05 : 0.02) + a * 0.3, z);
        const s = 0.05 + a * (0.1 + R(i + 4) * 0.22);
        sc.set(s, s * 0.85, s);
        m.compose(ps, qq, sc);
        this.bubbleMesh.setMatrixAt(i, m);
      }
      this.bubbleMesh.instanceMatrix.needsUpdate = true;
      for (let i = 0; i < 70; i++) {
        const a = ((t * 0.3 + i / 70) % 1);
        Sm.add((R(i + 9) - 0.5) * 40, 0.4 + a * 9, (ocean ? -5 : -3) - R(i + 10) * 28, 2.5 + a * 6, 1, 1, 1, 0.45 * Math.sin(Math.PI * a) * World.clamp(t / 0.8, 0, 1));
      }
    }
    // inondation
    this.flood.visible = has('flood');
    if (has('flood')) {
      const lvl = World.ease(World.clamp(t / (scene.dur * 0.7), 0, 1)) * 1.3;
      const p = this.floodGeo.attributes.position.array, b0 = this.floodBase;
      for (let i = 0; i < p.length; i += 3) p[i + 1] = lvl + 0.1 * Math.sin(b0[i] * 0.6 + t * 2) * Math.sin(b0[i + 2] * 0.5 + t * 1.6) + 0.03 * Math.sin(b0[i] * 2.3 + t * 5);
      this.floodGeo.attributes.position.needsUpdate = true;
      this.floodGeo.computeVertexNormals();
      for (let k = 0; k < 40; k++) { const x = (R(k + 700) - 0.5) * 16; Sm.add(x, lvl + 0.05, -2 + R(k + 701) * 4, 0.6, 1, 1, 1, 0.35); }
    }
    // tsunami
    this.wave.visible = has('tsunami');
    let underwater = 0;
    if (has('tsunami')) {
      const k = World.clamp(t / (scene.dur * 0.85), 0, 1);
      const z = THREE.MathUtils.lerp(-110, 22, World.ease(k));
      const s = 0.6 + 0.6 * k;
      this.wave.position.set(0, -1, z);
      this.wave.scale.set(1, s, s);
      const p = this.waveGeo.attributes.position.array, b0 = this.waveBase;
      for (let i = 0; i < p.length; i += 3) p[i + 1] = b0[i + 1] + Math.sin(b0[i] * 0.15 + t * 2) * 0.8 * (b0[i + 1] / 20);
      this.waveGeo.attributes.position.needsUpdate = true;
      this.waveGeo.computeVertexNormals();
      for (let i = 0; i < 400; i++) {
        const x = (R(i + 900) - 0.5) * 90;
        const a = ((t * 0.8 + R(i + 901)) % 1);
        const crestY = (20 + Math.sin(x * 0.15 + t * 2) * 0.8) * s - 1;
        Sm.add(x, crestY + a * 5 * s, z + 4 * s + a * 6, 2 + a * 5, 1, 1, 1, 0.8 * (1 - a));
      }
      for (let i = 0; i < 120; i++) {
        const x = (R(i + 1200) - 0.5) * 90;
        Sm.add(x, 0.5 + R(i + 1201) * 2, z + 4 * s + R(i + 1202) * 3, 3 + R(i) * 3, 0.9, 0.95, 1, 0.6);
      }
      if (z > this.camera.position.z - 3) underwater = World.clamp((z - (this.camera.position.z - 3)) / 3, 0, 1);
    }
    // météorites & explosion
    this.meteors.forEach((me, i) => {
      const on = has('meteor');
      const start = i * 0.55, fallT = 1.1;
      const age = t - start;
      const target = { x: (R(i + 30) - 0.5) * 22, y: 0, z: -7 - R(i + 31) * 18 };
      me.visible = on && age >= 0 && age < fallT;
      if (!on) return;
      const from = { x: target.x - 30, y: 60, z: target.z - 25 };
      const at = (k) => [THREE.MathUtils.lerp(from.x, target.x, k), THREE.MathUtils.lerp(from.y, target.y, k), THREE.MathUtils.lerp(from.z, target.z, k)];
      if (age >= 0 && age < fallT) {
        const k = age / fallT;
        const [x, y, zz] = at(k);
        me.position.set(x, y, zz);
        me.rotation.set(t * 3, t * 2, 0);
        for (let j = 0; j < 40; j++) {
          const kk = Math.max(0, k - j * 0.012);
          const [tx2, ty2, tz2] = at(kk);
          const fade = 1 - j / 40;
          A.add(tx2 + (R(j + i * 50) - 0.5) * 0.6, ty2, tz2, 3.2 * fade + 0.4, 5 * fade + 0.5, 2 * fade * fade + 0.2, 0.4 * fade, fade);
          if (j % 2) Sm.add(tx2 - 1, ty2 + 1, tz2 - 1, 2 + j * 0.1, 0.15, 0.13, 0.12, 0.5 * fade);
        }
      }
      if (i < 5) {
        const f = this.boom(this.booms[i], target, age - fallT, 1.6);
        if (f > 0) { flash = Math.max(flash, f); this.flashLight.position.set(target.x, 4, target.z + 3); shakeBoost = Math.max(shakeBoost, f); }
      }
    });
    if (has('explosion')) {
      const f = this.boom(this.booms[5], { x: 0, y: 0, z: -14 }, t - 0.3, 3);
      if (f > 0) { flash = Math.max(flash, f); this.flashLight.position.set(0, 6, -10); shakeBoost = Math.max(shakeBoost, f); }
    }
    this.flashLight.intensity = flash * 30;
    // pluie (+ éclaboussures)
    this.rain.visible = has('rain');
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < 2600; i++) {
        const x = (R(i) - 0.5) * 40, z = 12 - R(i + 5000) * 42;
        const y = 22 - ((R(i + 9000) * 22 + t * 26) % 22);
        p.set([x, y, z, x - 0.1, y + 0.6, z], i * 6);
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
      for (let i = 0; i < 160; i++) {
        const a = ((t * 3 + R(i + 400)) % 1);
        A.add((R(i + 401) - 0.5) * 24, 0.05 + a * 0.12, 6 - R(i + 402) * 18, 0.12 + a * 0.1, 0.5, 0.55, 0.65, 0.5 * (1 - a));
      }
    }
    // neige
    this.snow.visible = has('snow');
    if (this.snow.visible) {
      const p = this.snow.geometry.attributes.position.array;
      for (let i = 0; i < 3000; i++) {
        const x = (R(i + 11) - 0.5) * 40 + Math.sin(t + i) * 0.6, z = 12 - R(i + 12) * 42;
        const y = 20 - ((R(i + 13) * 20 + t * (1.2 + R(i) * 0.8)) % 20);
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }
    // vent (+ poussière et débris)
    this.windLines.visible = has('wind');
    this.debris.forEach((d) => { d.visible = has('wind'); });
    if (has('wind')) {
      const p = this.windLines.geometry.attributes.position.array;
      for (let i = 0; i < 140; i++) {
        const len = 2 + R(i) * 5, y = 0.3 + R(i + 1) * 9, z = 8 - R(i + 2) * 30;
        const x = ((R(i + 3) * 60 + t * (30 + R(i + 4) * 20)) % 60) - 30;
        p.set([x, y, z, x + len, y + Math.sin(t * 3 + i) * 0.1, z], i * 6);
      }
      this.windLines.geometry.attributes.position.needsUpdate = true;
      this.debris.forEach((d, i) => {
        const x = ((R(i + 40) * 50 + t * (14 + R(i + 41) * 10)) % 50) - 25;
        d.position.set(x, 0.3 + R(i + 42) * 5 + Math.sin(t * 5 + i) * 0.6, 6 - R(i + 43) * 20);
        d.rotation.set(t * 9 + i, t * 7, t * 5);
      });
      const dustC = scene.bg === 'desert' ? [0.75, 0.55, 0.3] : [0.55, 0.52, 0.48];
      for (let i = 0; i < 160; i++) {
        const x = ((R(i + 600) * 70 + t * (18 + R(i + 601) * 8)) % 70) - 35;
        Sm.add(x, 0.3 + R(i + 602) * 3, 6 - R(i + 603) * 26, 2 + R(i + 604) * 3, dustC[0], dustC[1], dustC[2], 0.28);
      }
    }
    // éclair
    this.bolt.visible = lightningOn; this.boltGlow.visible = lightningOn;
    if (lightningOn) {
      const nb = Math.floor(t / 2.2);
      const p = this.bolt.geometry.attributes.position.array;
      let x = (R(nb + 600) - 0.5) * 40, y = 60, z = -40 - R(nb + 601) * 30;
      const x0 = x, z0 = z;
      for (let k = 0; k < 60; k++) {
        p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z;
        x += (R(nb * 50 + k) - 0.5) * 3.5; y -= 1.03; z += (R(nb * 70 + k) - 0.5) * 1.2;
      }
      this.bolt.geometry.attributes.position.needsUpdate = true;
      this.boltGlow.position.set(x0, 30, z0); this.boltGlow.scale.set(40, 70, 1);
      this.flashLight.position.set(x0, 30, z0); this.flashLight.intensity = Math.max(this.flashLight.intensity, 40);
    }
    // fissures
    const cracksOn = has('cracks');
    for (const c of this.cracks) {
      const g = World.clamp(t * 3 - c.userData.order * 0.35, 0, 1);
      c.visible = cracksOn && g > 0;
      c.scale.x = Math.max(0.001, g);
      if (c.visible && g < 1 && c.userData.order % 2 === 0) {
        for (let k = 0; k < 3; k++) Sm.add(c.userData.x + (R(k) - 0.5), 0.3 + k * 0.3, c.userData.z, 1.2, 0.5, 0.46, 0.4, 0.5 * (1 - g));
      }
    }

    const br = this.renderBrainrot(scene, t, has, R, A, Sm);
    shakeBoost = Math.max(shakeBoost, br.shake);
    // caméra
    this.cameraFor(scene, t);
    const shakeA = (has('shake') ? 0.12 : 0) + shakeBoost * 0.35 + (has('collapse') ? 0.05 : 0);
    if (shakeA) {
      this.camera.position.x += Math.sin(t * 53) * shakeA;
      this.camera.position.y += Math.cos(t * 47) * shakeA;
      this.camera.rotation.z += Math.sin(t * 31) * shakeA * 0.05;
    }
    this.camera.updateMatrixWorld();
    this.sky.position.copy(this.camera.position);
    this.stars.position.copy(this.camera.position);

    A.end(); Sm.end();
    const scale = this.renderH / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)));
    A.mat.uniforms.scale.value = scale; Sm.mat.uniforms.scale.value = scale;
    for (const m of this.stdMats) m.envMapIntensity = this.envIntensity;

    this.compMat.uniforms.exposure.value = this.exposure;
    this.compMat.uniforms.grade.value.set(...(has('sun_hot') || skyName === 'red' ? [1.08, 0.97, 0.88] : has('ice') || has('snow') ? [0.94, 1, 1.08] : dark > 0.6 ? [0.92, 0.97, 1.1] : [1.02, 1, 0.97]));
    this.renderer.setRenderTarget(this.rtScene);
    this.renderer.render(this.scene, this.camera);
    this.post(t);

    // positions écran des marqueurs
    const out = [];
    for (const m of marks) {
      m.c.head.getWorldPosition(this.tmpV);
      const dist = this.tmpV.distanceTo(this.camera.position);
      this.tmpV.y += 0.45;
      this.tmpV.project(this.camera);
      out.push({ kind: m.kind, i: m.i, x: (this.tmpV.x + 1) / 2 * this.W, y: (1 - this.tmpV.y) / 2 * this.H, size: 1100 / dist });
    }
    return { marks: out, underwater, flash };
  }
}
