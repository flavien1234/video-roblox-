// Monde 3D : décors, éclairage, caméra cinématique, personnages et effets spéciaux.
class World3D {
  constructor(W, H) {
    this.W = W; this.H = H;
    const canvas = document.createElement('canvas');
    canvas.width = W; canvas.height = H;
    this.canvas = canvas;
    const r = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
    r.setPixelRatio(1);
    r.setSize(W, H, false);
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer = r;

    const scene = new THREE.Scene();
    this.scene = scene;
    scene.fog = new THREE.Fog('#cfeaff', 40, 230);
    this.camera = new THREE.PerspectiveCamera(42, W / H, 0.1, 2000);

    this.buildLights();
    this.buildSky();
    this.envs = {
      city: this.buildCity(),
      country: this.buildCountry(),
      ocean: this.buildOcean(),
      desert: this.buildDesert(),
      space: this.buildSpace(),
    };
    this.chars = [];
    for (let i = 0; i < 10; i++) {
      const c = Char3D.build(i);
      scene.add(c.root);
      c.sweat = [0, 1].map(() => {
        const m = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: '#4fc3f7', roughness: 0.1 }));
        scene.add(m); return m;
      });
      c.dust = this.sprites(4, Tex.smoke(), THREE.NormalBlending, '#d7ccc8');
      this.chars.push(c);
    }
    this.buildFx();
    this.tmpV = new THREE.Vector3();
  }

  setQuality(q) {
    const s = { high: 1, medium: 0.75, fast: 0.5 }[q] || 1;
    this.renderer.setSize(Math.round(this.W * s), Math.round(this.H * s), false);
    this.renderer.shadowMap.enabled = q !== 'fast';
    this.sun.castShadow = q !== 'fast';
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => { m.needsUpdate = true; }); });
  }

  // ---------- utilitaires ----------
  rnd(i) { return World.rnd(i); }
  mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = true;
    (parent || this.scene).add(m);
    return m;
  }
  std(color, opts = {}) { return new THREE.MeshStandardMaterial({ color, roughness: 0.8, metalness: 0.02, ...opts }); }
  sprites(n, map, blending, color, parent) {
    const arr = [];
    for (let i = 0; i < n; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, color, blending, transparent: true, depthWrite: false, fog: blending === THREE.NormalBlending }));
      s.visible = false;
      (parent || this.scene).add(s);
      arr.push(s);
    }
    return arr;
  }
  hideAll(arr) { for (const s of arr) s.visible = false; }

  // ---------- lumières & ciel ----------
  buildLights() {
    this.hemi = new THREE.HemisphereLight('#cfe8ff', '#6b6b5a', 0.75);
    this.scene.add(this.hemi);
    const sun = new THREE.DirectionalLight('#fff4e0', 1.1);
    sun.position.set(9, 16, 11);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    const sc = sun.shadow.camera;
    sc.left = -16; sc.right = 16; sc.top = 16; sc.bottom = -16; sc.near = 1; sc.far = 60;
    sun.shadow.bias = -0.0005;
    sun.shadow.normalBias = 0.02;
    this.scene.add(sun);
    this.scene.add(sun.target);
    this.sun = sun;
    this.flashLight = new THREE.PointLight('#ffb74d', 0, 60, 1.6);
    this.scene.add(this.flashLight);
  }

  buildSky() {
    this.skyMat = new THREE.ShaderMaterial({
      side: THREE.BackSide, depthWrite: false, fog: false,
      uniforms: { top: { value: new THREE.Color() }, bottom: { value: new THREE.Color() } },
      vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform vec3 top; uniform vec3 bottom; varying vec3 vP; void main(){ float h = clamp(vP.y * 1.7 + 0.08, 0.0, 1.0); gl_FragColor = vec4(mix(bottom, top, pow(h, 0.75)), 1.0); }',
    });
    this.sky = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), this.skyMat);
    this.sky.renderOrder = -10;
    this.scene.add(this.sky);
    // étoiles
    const n = 2500, pos = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const a = this.rnd(i) * Math.PI * 2, e = Math.asin(this.rnd(i + 3000) * 0.98 + 0.02);
      pos[i * 3] = Math.cos(a) * Math.cos(e) * 800; pos[i * 3 + 1] = Math.sin(e) * 800; pos[i * 3 + 2] = Math.sin(a) * Math.cos(e) * 800;
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    this.stars = new THREE.Points(g, new THREE.PointsMaterial({ color: '#ffffff', size: 2.2, sizeAttenuation: false, transparent: true, fog: false, depthWrite: false }));
    this.scene.add(this.stars);
    // soleil
    this.sunGroup = new THREE.Group();
    this.sunBall = new THREE.Mesh(new THREE.SphereGeometry(6, 24, 16), new THREE.MeshBasicMaterial({ color: '#fff7c2', fog: false }));
    this.sunGroup.add(this.sunBall);
    this.sunGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.glow('255,230,150'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, fog: false }));
    this.sunGlow.scale.set(70, 70, 1);
    this.sunGroup.add(this.sunGlow);
    this.sunGroup.position.set(22, 42, -135);
    this.scene.add(this.sunGroup);
    // lune
    this.moonGroup = new THREE.Group();
    this.moonBall = new THREE.Mesh(new THREE.SphereGeometry(5, 24, 16), new THREE.MeshBasicMaterial({ map: Tex.moon(), fog: false }));
    this.moonGroup.add(this.moonBall);
    this.moonGlow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.glow('220,230,255'), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
    this.moonGlow.scale.set(34, 34, 1);
    this.moonGroup.add(this.moonGlow);
    this.moonGroup.position.set(-20, 40, -130);
    this.scene.add(this.moonGroup);
    this.moonBurst = this.sprites(14, Tex.glow('230,230,255'), THREE.AdditiveBlending, '#ffffff');
    // Terre dans le ciel
    this.skyEarth = new THREE.Mesh(new THREE.SphereGeometry(9, 32, 20), new THREE.MeshStandardMaterial({ map: Tex.earth(), roughness: 0.8, fog: false }));
    this.skyEarth.position.set(-16, 44, -130);
    this.scene.add(this.skyEarth);
  }

  // ---------- décors ----------
  ground(parent, color, map, rep = 40, size = 400) {
    const m = this.std(color, { map });
    if (map) { map.repeat.set(rep, rep); }
    const g = this.mesh(new THREE.PlaneGeometry(size, size), m, parent, false);
    g.rotation.x = -Math.PI / 2;
    return g;
  }

  tree(parent, x, z, s = 1, colors = ['#6d4c2f', '#2e8b3a', '#3fa34d']) {
    const g = new THREE.Group();
    g.position.set(x, 0, z); g.scale.setScalar(s);
    this.mesh(new THREE.BoxGeometry(0.5, 2.2, 0.5), this.std(colors[0]), g).position.y = 1.1;
    this.mesh(new THREE.BoxGeometry(2.4, 1.8, 2.4), this.std(colors[1]), g).position.y = 2.9;
    this.mesh(new THREE.BoxGeometry(1.6, 1.2, 1.6), this.std(colors[2]), g).position.y = 4.1;
    parent.add(g);
    return g;
  }

  buildCity() {
    const env = new THREE.Group(); this.scene.add(env);
    env.userData.grounds = [];
    env.userData.grounds.push(this.ground(env, '#a9adb3', Tex.noise('#b4b8be', ['#a7abb1', '#c0c4ca', '#9da1a7'], 256, 1500, 'concrete'), 60));
    // route
    const road = this.mesh(new THREE.PlaneGeometry(400, 7), this.std('#3d4148', { map: Tex.noise('#3d4148', ['#353940', '#454951'], 128, 600, 'asphalt') }), env, false);
    road.material.map.repeat.set(100, 2);
    road.rotation.x = -Math.PI / 2; road.position.set(0, 0.02, -5.5);
    env.userData.grounds.push(road);
    for (let x = -100; x < 100; x += 4) {
      const d = this.mesh(new THREE.BoxGeometry(2, 0.02, 0.18), this.std('#f2f2f2'), env, false);
      d.position.set(x, 0.035, -5.5);
    }
    const curb = this.mesh(new THREE.BoxGeometry(400, 0.18, 0.4), this.std('#c9ccd1'), env);
    curb.position.set(0, 0.09, -1.95);
    // immeubles
    env.userData.buildings = [];
    const winDay = Tex.windows(false), winNight = Tex.windows(true);
    const addB = (x, z, w, d, h, k) => {
      const map = winDay.clone(); map.needsUpdate = true; map.repeat.set(Math.round(w / 2), Math.round(h / 2.6));
      const em = winNight.clone(); em.needsUpdate = true; em.repeat.copy(map.repeat);
      const tint = new THREE.Color().setHSL(0.58 + this.rnd(k) * 0.1, 0.12 + this.rnd(k + 1) * 0.15, 0.62 + this.rnd(k + 2) * 0.2);
      const m = new THREE.MeshStandardMaterial({ color: tint, map, emissiveMap: em, emissive: '#ffffff', emissiveIntensity: 0, roughness: 0.7 });
      const b = this.mesh(new THREE.BoxGeometry(w, h, d), [m, m, this.std('#5f6670'), m, m, m], env);
      b.position.set(x, h / 2, z);
      const roof = this.mesh(new THREE.BoxGeometry(w * 0.4, 1.2, d * 0.4), this.std('#7a818b'), b);
      roof.position.y = h / 2 + 0.6;
      b.userData = { h, x, z, k, mat: m };
      env.userData.buildings.push(b);
    };
    let k = 0;
    for (let x = -42; x < 42; x += 7.5 + this.rnd(k) * 2) { k++; addB(x, -14 - this.rnd(k + 9) * 4, 6 + this.rnd(k) * 2, 7, 12 + this.rnd(k + 4) * 26, k); }
    for (let x = -60; x < 60; x += 10) { k++; addB(x + this.rnd(k) * 4, -32 - this.rnd(k + 3) * 10, 8, 8, 25 + this.rnd(k + 5) * 40, k); }
    for (const side of [-1, 1]) for (let z = -10; z < 4; z += 7) { k++; addB(side * (13 + this.rnd(k) * 2), z, 7, 6, 10 + this.rnd(k + 6) * 16, k); }
    // lampadaires
    env.userData.lamps = [];
    for (const x of [-6.5, 6.5]) {
      const pole = this.mesh(new THREE.BoxGeometry(0.15, 4.2, 0.15), this.std('#37474f'), env); pole.position.set(x, 2.1, -1.4);
      const arm = this.mesh(new THREE.BoxGeometry(0.9, 0.12, 0.12), this.std('#37474f'), env); arm.position.set(x - Math.sign(x) * 0.4, 4.1, -1.4);
      const lampM = new THREE.MeshStandardMaterial({ color: '#fff3c4', emissive: '#ffe08a', emissiveIntensity: 0 });
      const lamp = this.mesh(new THREE.BoxGeometry(0.45, 0.15, 0.3), lampM, env); lamp.position.set(x - Math.sign(x) * 0.8, 4.0, -1.4);
      const glow = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.glow('255,220,140'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
      glow.scale.set(3, 3, 1); glow.position.copy(lamp.position); env.add(glow);
      env.userData.lamps.push({ lampM, glow });
    }
    this.tree(env, -9, -2.6, 0.8); this.tree(env, 9.5, -2.8, 0.9);
    // bancs
    for (const x of [-3.8, 3.8]) {
      const b = this.mesh(new THREE.BoxGeometry(1.8, 0.12, 0.6), this.std('#8d6e63'), env); b.position.set(x, 0.5, -2.8);
      this.mesh(new THREE.BoxGeometry(1.8, 0.5, 0.1), this.std('#8d6e63'), env).position.set(x, 0.85, -3.05);
    }
    return env;
  }

  buildCountry() {
    const env = new THREE.Group(); this.scene.add(env);
    env.userData.grounds = [this.ground(env, '#62b04e', Tex.noise('#5fae4b', ['#57a144', '#6cbd57', '#4f9a3d', '#79c463'], 256, 1800, 'grass'), 50)];
    const hillM = this.std('#5aa748', { flatShading: true });
    for (let i = 0; i < 8; i++) {
      const h = this.mesh(new THREE.SphereGeometry(1, 12, 8), hillM, env, false);
      h.scale.set(30 + this.rnd(i) * 30, 8 + this.rnd(i + 1) * 12, 25);
      h.position.set(-120 + i * 35, -2, -70 - this.rnd(i + 2) * 40);
    }
    const mtM = this.std('#7d8a99', { flatShading: true });
    for (let i = 0; i < 6; i++) {
      const m = this.mesh(new THREE.ConeGeometry(30 + this.rnd(i) * 20, 40 + this.rnd(i + 1) * 30, 5), mtM, env, false);
      m.position.set(-150 + i * 60, 15, -190);
    }
    for (let i = 0; i < 22; i++) {
      const x = (this.rnd(i + 40) - 0.5) * 70, z = -6 - this.rnd(i + 41) * 35;
      if (Math.abs(x) < 3 && z > -9) continue;
      this.tree(env, x, z, 0.7 + this.rnd(i + 42) * 0.7);
    }
    for (const [x, z] of [[-8, 2], [9, 3], [-11, -3]]) this.tree(env, x, z, 0.9);
    // maison
    const house = new THREE.Group(); house.position.set(8, 0, -11); house.rotation.y = -0.4; env.add(house);
    this.mesh(new THREE.BoxGeometry(6, 3.6, 5), this.std('#f0d2a8'), house).position.y = 1.8;
    const roof = this.mesh(new THREE.ConeGeometry(4.8, 2.6, 4), this.std('#b23a2b', { flatShading: true }), house);
    roof.position.y = 4.9; roof.rotation.y = Math.PI / 4;
    this.mesh(new THREE.BoxGeometry(1.1, 2, 0.1), this.std('#6d4c41'), house).position.set(0.8, 1, 2.52);
    const winM = new THREE.MeshStandardMaterial({ color: '#9ad7f5', emissive: '#ffd27a', emissiveIntensity: 0 });
    this.mesh(new THREE.BoxGeometry(1.1, 1, 0.1), winM, house).position.set(-1.5, 2, 2.52);
    env.userData.winM = winM;
    // clôture
    const fM = this.std('#e8e1d3');
    for (let x = -14; x < 14; x += 1.4) this.mesh(new THREE.BoxGeometry(0.15, 1, 0.15), fM, env).position.set(x, 0.5, -6);
    for (const y of [0.4, 0.8]) this.mesh(new THREE.BoxGeometry(28, 0.1, 0.08), fM, env).position.set(0, y, -6);
    return env;
  }

  buildOcean() {
    const env = new THREE.Group(); this.scene.add(env);
    const sand = this.ground(env, '#f1d391', Tex.noise('#f1d391', ['#e8c97f', '#f7deaa', '#e2c070'], 256, 1500, 'sand'), 50, 400);
    sand.position.z = 196; // sable devant (z > -4)
    env.userData.grounds = [sand];
    const water = new THREE.PlaneGeometry(500, 300, 90, 50);
    water.rotateX(-Math.PI / 2);
    water.translate(0, 0, -154);
    env.userData.waterGeo = water;
    env.userData.waterBase = Float32Array.from(water.attributes.position.array);
    const wm = new THREE.MeshStandardMaterial({ color: '#1e88e5', roughness: 0.25, metalness: 0.15, flatShading: true, transparent: true, opacity: 0.93 });
    env.userData.waterMat = wm;
    const w = this.mesh(water, wm, env, false);
    w.position.y = -0.1;
    // écume au bord
    const foam = this.mesh(new THREE.BoxGeometry(400, 0.05, 0.6), this.std('#ffffff'), env, false); foam.position.set(0, 0.02, -4.1);
    env.userData.foam = foam;
    // parasol + serviette
    const pole = this.mesh(new THREE.CylinderGeometry(0.06, 0.06, 3, 8), this.std('#795548'), env); pole.position.set(5.5, 1.5, -1.5);
    const top = this.mesh(new THREE.ConeGeometry(2, 0.8, 8), this.std('#e53935', { flatShading: true }), env); top.position.set(5.5, 3.1, -1.5);
    this.mesh(new THREE.BoxGeometry(1, 0.03, 2), this.std('#29b6f6'), env, false).position.set(4.5, 0.02, -0.3);
    // palmier
    const palm = new THREE.Group(); palm.position.set(-7, 0, -2.5); env.add(palm);
    for (let i = 0; i < 7; i++) { const s = this.mesh(new THREE.BoxGeometry(0.45, 0.85, 0.45), this.std(i % 2 ? '#8d6e63' : '#795548'), palm); s.position.set(i * 0.12, 0.42 + i * 0.82, 0); s.rotation.z = -0.06; }
    for (let i = 0; i < 6; i++) {
      const l = this.mesh(new THREE.BoxGeometry(3, 0.1, 0.7), this.std('#2e7d32'), palm);
      const a = i / 6 * Math.PI * 2;
      l.position.set(0.8 + Math.cos(a) * 1.3, 6.1, Math.sin(a) * 1.3); l.rotation.y = -a; l.rotation.z = -0.35;
    }
    // île au loin
    const isl = this.mesh(new THREE.SphereGeometry(1, 10, 6), this.std('#4caf50', { flatShading: true }), env, false);
    isl.scale.set(25, 7, 12); isl.position.set(-60, -1, -150);
    return env;
  }

  buildDesert() {
    const env = new THREE.Group(); this.scene.add(env);
    const g = new THREE.PlaneGeometry(400, 400, 80, 80);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const far = Math.max(0, -z - 10) / 30;
      p.setY(i, Math.min(1, far) * (2.5 * Math.sin(x * 0.07) * Math.cos(z * 0.05) + 2.5) * (1 + far * 0.4));
    }
    g.computeVertexNormals();
    const sandMap = Tex.noise('#e6b864', ['#dcae5a', '#efc57a', '#d4a24e'], 256, 1500, 'dsand');
    sandMap.repeat.set(50, 50);
    const sand = this.mesh(g, this.std('#e6b864', { map: sandMap, flatShading: true }), env, false);
    env.userData.grounds = [sand];
    const cM = this.std('#2e7d32');
    for (const [x, z, h] of [[-6, -6, 3], [7, -9, 4], [-12, -16, 3.5], [14, -20, 5], [3, -26, 3]]) {
      const c = new THREE.Group(); c.position.set(x, 0, z); env.add(c);
      this.mesh(new THREE.BoxGeometry(0.7, h, 0.7), cM, c).position.y = h / 2;
      this.mesh(new THREE.BoxGeometry(1, 0.45, 0.45), cM, c).position.set(-0.7, h * 0.55, 0);
      this.mesh(new THREE.BoxGeometry(0.45, 1.2, 0.45), cM, c).position.set(-1.0, h * 0.55 + 0.6, 0);
      this.mesh(new THREE.BoxGeometry(1, 0.45, 0.45), cM, c).position.set(0.7, h * 0.4, 0);
      this.mesh(new THREE.BoxGeometry(0.45, 1, 0.45), cM, c).position.set(1.0, h * 0.4 + 0.5, 0);
    }
    const mesaM = this.std('#b5653b', { flatShading: true });
    for (let i = 0; i < 5; i++) {
      const m = this.mesh(new THREE.CylinderGeometry(12 + this.rnd(i) * 10, 16 + this.rnd(i) * 10, 18 + this.rnd(i + 1) * 15, 7), mesaM, env, false);
      m.position.set(-120 + i * 60, 8, -160 - this.rnd(i + 2) * 30);
    }
    const rockM = this.std('#9e8466', { flatShading: true });
    for (let i = 0; i < 10; i++) {
      const r = this.mesh(new THREE.DodecahedronGeometry(0.3 + this.rnd(i) * 0.6), rockM, env);
      r.position.set((this.rnd(i + 5) - 0.5) * 24, 0.1, -3 - this.rnd(i + 6) * 15);
    }
    return env;
  }

  buildSpace() {
    const env = new THREE.Group(); this.scene.add(env);
    const g = new THREE.PlaneGeometry(400, 400, 60, 60);
    g.rotateX(-Math.PI / 2);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      p.setY(i, z < -12 ? (Math.sin(x * 0.2) * Math.cos(z * 0.15) + 1) * 1.2 : 0);
    }
    g.computeVertexNormals();
    const gr = this.mesh(g, this.std('#a3a3a3', { flatShading: true, map: Tex.noise('#a3a3a3', ['#8f8f8f', '#b5b5b5'], 256, 1200, 'regolith') }), env, false);
    gr.material.map.repeat.set(40, 40);
    env.userData.grounds = [gr];
    const cM = this.std('#8a8a8a', { flatShading: true });
    for (let i = 0; i < 9; i++) {
      const c = this.mesh(new THREE.TorusGeometry(1.2 + this.rnd(i) * 2, 0.3, 6, 16), cM, env, false);
      c.rotation.x = -Math.PI / 2; c.scale.z = 0.4;
      c.position.set((this.rnd(i + 1) - 0.5) * 30, 0, -4 - this.rnd(i + 2) * 25);
    }
    const earth = new THREE.Mesh(new THREE.SphereGeometry(26, 48, 32), new THREE.MeshStandardMaterial({ map: Tex.earth(), roughness: 0.8, fog: false }));
    earth.position.set(-10, 48, -150);
    env.add(earth);
    env.userData.earth = earth;
    const atm = new THREE.Sprite(new THREE.SpriteMaterial({ map: Tex.glow('120,180,255'), blending: THREE.AdditiveBlending, transparent: true, opacity: 0.6, depthWrite: false, fog: false }));
    atm.scale.set(80, 80, 1); atm.position.copy(earth.position); env.add(atm);
    // drapeau
    this.mesh(new THREE.CylinderGeometry(0.04, 0.04, 2.4, 6), this.std('#dddddd'), env).position.set(-4, 1.2, -2);
    this.mesh(new THREE.BoxGeometry(1.2, 0.7, 0.03), this.std('#e53935'), env).position.set(-3.38, 2.05, -2);
    return env;
  }

  // ---------- effets ----------
  buildFx() {
    const S = this.scene;
    // oiseaux
    this.birds = [];
    const birdM = this.std('#263238');
    for (let i = 0; i < 12; i++) {
      const b = new THREE.Group();
      this.mesh(new THREE.BoxGeometry(0.25, 0.2, 0.6), birdM, b);
      const wl = new THREE.Object3D(); wl.position.x = -0.1; b.add(wl);
      this.mesh(new THREE.BoxGeometry(0.8, 0.04, 0.35), birdM, wl).position.x = -0.4;
      const wr = new THREE.Object3D(); wr.position.x = 0.1; b.add(wr);
      this.mesh(new THREE.BoxGeometry(0.8, 0.04, 0.35), birdM, wr).position.x = 0.4;
      b.userData = { wl, wr };
      S.add(b); this.birds.push(b);
    }
    // avion
    const pl = new THREE.Group();
    const white = this.std('#eceff1', { roughness: 0.4 }), blue = this.std('#1565c0');
    const fus = this.mesh(new THREE.CylinderGeometry(1.1, 0.9, 16, 12), white, pl); fus.rotation.z = Math.PI / 2;
    const nose = this.mesh(new THREE.SphereGeometry(1.1, 12, 8), white, pl); nose.position.x = 8; nose.scale.x = 1.6;
    this.mesh(new THREE.BoxGeometry(4, 0.25, 18), white, pl).position.set(0.5, -0.3, 0);
    this.mesh(new THREE.BoxGeometry(2.4, 3.4, 0.25), blue, pl).position.set(-7, 1.8, 0);
    this.mesh(new THREE.BoxGeometry(2, 0.2, 6), white, pl).position.set(-7, 0.4, 0);
    for (const z of [-4, 4]) { const e = this.mesh(new THREE.CylinderGeometry(0.55, 0.55, 2, 10), this.std('#90a4ae'), pl); e.rotation.z = Math.PI / 2; e.position.set(1.2, -1, z); }
    this.plane = pl; S.add(pl);
    this.planeSmoke = this.sprites(24, Tex.smoke(), THREE.NormalBlending, '#555555');
    // voitures
    this.cars = [];
    const carColors = ['#e53935', '#fdd835', '#1e88e5', '#43a047', '#f5f5f5', '#8e24aa'];
    const wheelG = new THREE.CylinderGeometry(0.38, 0.38, 0.3, 14); wheelG.rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      const body = this.std(carColors[i], { roughness: 0.35, metalness: 0.3 });
      this.mesh(new THREE.BoxGeometry(3.6, 0.8, 1.7), body, c).position.y = 0.75;
      this.mesh(new THREE.BoxGeometry(2, 0.7, 1.55), body, c).position.set(-0.2, 1.5, 0);
      const glass = this.std('#90caf9', { roughness: 0.1, metalness: 0.4 });
      this.mesh(new THREE.BoxGeometry(2.05, 0.5, 1.4), glass, c).position.set(-0.2, 1.5, 0);
      this.mesh(new THREE.BoxGeometry(0.05, 0.2, 0.4), this.std('#fff59d', { emissive: '#fff59d', emissiveIntensity: 0.6 }), c).position.set(1.81, 0.85, 0.5);
      this.mesh(new THREE.BoxGeometry(0.05, 0.2, 0.4), this.std('#fff59d', { emissive: '#fff59d', emissiveIntensity: 0.6 }), c).position.set(1.81, 0.85, -0.5);
      const wheels = [];
      for (const [x, z] of [[-1.1, 0.8], [1.1, 0.8], [-1.1, -0.8], [1.1, -0.8]]) { const w = this.mesh(wheelG, this.std('#212121'), c); w.position.set(x, 0.38, z); wheels.push(w); }
      c.userData.wheels = wheels;
      S.add(c); this.cars.push(c);
    }
    // feu de camp
    const fire = new THREE.Group(); fire.position.set(0, 0, 0.3); S.add(fire);
    const logM = this.std('#5d4037');
    for (const a of [0.5, -0.5, 1.6]) { const l = this.mesh(new THREE.CylinderGeometry(0.12, 0.12, 1.3, 8), logM, fire); l.rotation.z = Math.PI / 2; l.rotation.y = a; l.position.y = 0.12; }
    const stoneM = this.std('#757575', { flatShading: true });
    for (let i = 0; i < 9; i++) { const s = this.mesh(new THREE.DodecahedronGeometry(0.18), stoneM, fire); const a = i / 9 * Math.PI * 2; s.position.set(Math.cos(a) * 0.75, 0.1, Math.sin(a) * 0.75); }
    this.fire = fire;
    this.flames = this.sprites(36, Tex.glow('255,160,40'), THREE.AdditiveBlending, '#ffffff', fire);
    this.fireSmoke = this.sprites(16, Tex.smoke(), THREE.NormalBlending, '#888888', fire);
    this.fireLight = new THREE.PointLight('#ff8a3d', 0, 14, 1.5); this.fireLight.position.set(0, 1.2, 0); fire.add(this.fireLight);
    // objets qui flottent
    this.floaters = [];
    const addF = (obj) => { S.add(obj); this.floaters.push(obj); };
    for (let i = 0; i < 5; i++) addF(this.mesh(new THREE.DodecahedronGeometry(0.4 + this.rnd(i) * 0.5), this.std('#8d8d8d', { flatShading: true })));
    for (let i = 0; i < 3; i++) addF(this.mesh(new THREE.BoxGeometry(0.8, 0.8, 0.8), this.std('#a1662f')));
    addF(this.mesh(new THREE.SphereGeometry(0.35, 16, 12), this.std('#ff7043')));
    const cow = new THREE.Group();
    const cw = this.std('#fafafa'), cb = this.std('#212121'), cp = this.std('#f8bbd0');
    this.mesh(new THREE.BoxGeometry(1.8, 0.9, 0.9), cw, cow).position.y = 1;
    this.mesh(new THREE.BoxGeometry(0.6, 0.5, 0.6), cb, cow).position.set(-0.3, 1.2, 0.2);
    const ch = this.mesh(new THREE.BoxGeometry(0.6, 0.6, 0.6), cw, cow); ch.position.set(1.1, 1.3, 0);
    this.mesh(new THREE.BoxGeometry(0.15, 0.3, 0.5), cp, ch).position.set(0.32, -0.1, 0);
    for (const [x, z] of [[-0.6, 0.3], [0.6, 0.3], [-0.6, -0.3], [0.6, -0.3]]) this.mesh(new THREE.BoxGeometry(0.22, 0.6, 0.22), cw, cow).position.set(x, 0.3, z);
    addF(cow);
    const bench = new THREE.Group();
    this.mesh(new THREE.BoxGeometry(1.8, 0.12, 0.6), this.std('#8d6e63'), bench);
    this.mesh(new THREE.BoxGeometry(1.8, 0.5, 0.1), this.std('#8d6e63'), bench).position.set(0, 0.3, -0.25);
    addF(bench);
    addF(this.tree(this.scene, 0, 0, 0.5));
    // bulles (eau qui bout)
    this.bubbleMesh = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: '#e3f2fd', transparent: true, opacity: 0.75, roughness: 0.05 }), 140);
    S.add(this.bubbleMesh);
    this.steam = this.sprites(26, Tex.smoke(), THREE.NormalBlending, '#ffffff');
    // inondation
    const fg = new THREE.PlaneGeometry(200, 200, 40, 40); fg.rotateX(-Math.PI / 2);
    this.floodGeo = fg; this.floodBase = Float32Array.from(fg.attributes.position.array);
    this.flood = this.mesh(fg, new THREE.MeshStandardMaterial({ color: '#1976d2', transparent: true, opacity: 0.72, roughness: 0.2, flatShading: true }), S, false);
    // tsunami
    const sh = new THREE.Shape();
    sh.moveTo(-45, -1); sh.lineTo(-45, 0);
    sh.quadraticCurveTo(-14, 2, -4, 16);
    sh.quadraticCurveTo(0, 22, 5, 19);
    sh.quadraticCurveTo(8, 16, 5.5, 14.5);
    sh.quadraticCurveTo(3, 15, 2.6, 11);
    sh.quadraticCurveTo(2.5, 4, 4, -1);
    const wg = new THREE.ExtrudeGeometry(sh, { depth: 260, bevelEnabled: false, curveSegments: 10 });
    wg.rotateY(-Math.PI / 2); wg.translate(130, 0, 0);
    this.wave = this.mesh(wg, new THREE.MeshStandardMaterial({ color: '#1565c0', roughness: 0.3, metalness: 0.1, flatShading: true }), S, false);
    this.waveFoam = this.sprites(40, Tex.smoke(), THREE.NormalBlending, '#ffffff');
    // explosions (pool)
    this.booms = [];
    for (let i = 0; i < 6; i++) {
      const fireS = this.sprites(10, Tex.glow('255,150,40'), THREE.AdditiveBlending, '#ffffff');
      const smokeS = this.sprites(10, Tex.smoke(), THREE.NormalBlending, '#5d5d5d');
      const ring = this.mesh(new THREE.RingGeometry(0.8, 1, 40), new THREE.MeshBasicMaterial({ color: '#fff3e0', transparent: true, side: THREE.DoubleSide, depthWrite: false }), S, false);
      ring.rotation.x = -Math.PI / 2;
      const debris = [];
      for (let k = 0; k < 10; k++) debris.push(this.mesh(new THREE.BoxGeometry(0.35, 0.35, 0.35), this.std(k % 2 ? '#5d4037' : '#757575', { flatShading: true })));
      this.booms.push({ fireS, smokeS, ring, debris });
    }
    // météorites
    this.meteors = [];
    for (let i = 0; i < 6; i++) {
      const m = this.mesh(new THREE.DodecahedronGeometry(1.1), new THREE.MeshStandardMaterial({ color: '#4e342e', emissive: '#ff6d00', emissiveIntensity: 0.9, flatShading: true }));
      const trail = this.sprites(10, Tex.glow('255,170,60'), THREE.AdditiveBlending, '#ffffff');
      this.meteors.push({ m, trail });
    }
    // pluie / vent (segments)
    const mkLines = (n, color, opacity) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 6), 3));
      const l = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
      l.frustumCulled = false; S.add(l); return l;
    };
    this.rain = mkLines(1800, '#b3c7e6', 0.55);
    this.windLines = mkLines(120, '#ffffff', 0.6);
    const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(2000 * 3), 3));
    this.snow = new THREE.Points(sg, new THREE.PointsMaterial({ color: '#ffffff', size: 0.12, map: Tex.glow(), transparent: true, depthWrite: false }));
    this.snow.frustumCulled = false; S.add(this.snow);
    this.debris = [];
    for (let i = 0; i < 24; i++) this.debris.push(this.mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3), this.std(['#7cb342', '#8d6e63', '#fdd835', '#e0e0e0'][i % 4])));
    // éclair
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(40 * 3), 3));
    this.bolt = new THREE.Line(bg, new THREE.LineBasicMaterial({ color: '#e3f2fd', transparent: true, fog: false }));
    this.bolt.frustumCulled = false; S.add(this.bolt);
    this.boltGlow = this.sprites(1, Tex.glow('200,220,255'), THREE.AdditiveBlending, '#ffffff')[0];
    // fissures
    this.cracks = [];
    const crM = new THREE.MeshBasicMaterial({ color: '#111111' });
    for (let b = 0; b < 7; b++) {
      let x = 0, z = -1.5, a = (b / 7) * Math.PI * 2;
      for (let k = 0; k < 9; k++) {
        a += (this.rnd(b * 20 + k) - 0.5) * 1.1;
        const len = 0.6 + this.rnd(b * 30 + k) * 0.8;
        const seg = this.mesh(new THREE.BoxGeometry(len, 0.03, 0.09 * (1 - k / 12)), crM, S, false);
        seg.position.set(x + Math.cos(a) * len / 2, 0.03, z + Math.sin(a) * len / 2);
        seg.rotation.y = -a;
        seg.userData.order = k;
        x += Math.cos(a) * len; z += Math.sin(a) * len;
        this.cracks.push(seg);
      }
    }
    this.collapseDust = this.sprites(40, Tex.smoke(), THREE.NormalBlending, '#bcaaa4');
  }

  // explosion animée (age en secondes)
  boom(b, pos, age, scale = 1) {
    const vis = age >= 0 && age < 3;
    b.ring.visible = vis && age < 0.8;
    for (const s of b.fireS) s.visible = vis && age < 1.1;
    for (const s of b.smokeS) s.visible = vis;
    for (const d of b.debris) d.visible = vis && age < 2;
    if (!vis) return 0;
    const R = this.rnd.bind(this);
    b.fireS.forEach((s, k) => {
      const a = Math.min(1, age / 1.1);
      const dir = [R(k) - 0.5, R(k + 1) * 0.8, R(k + 2) - 0.5];
      s.position.set(pos.x + dir[0] * 4 * scale * a, pos.y + 0.5 + dir[1] * 4 * scale * a, pos.z + dir[2] * 4 * scale * a);
      const sz = scale * (2 + 5 * Math.sqrt(a)) * (0.7 + R(k + 3) * 0.6);
      s.scale.set(sz, sz, 1);
      s.material.opacity = 1 - a;
    });
    b.smokeS.forEach((s, k) => {
      const a = Math.min(1, age / 3);
      s.position.set(pos.x + (R(k + 9) - 0.5) * 5 * scale * a, pos.y + 1 + a * 7 * scale + R(k + 4) * 2, pos.z + (R(k + 5) - 0.5) * 4 * scale);
      const sz = scale * (2 + 6 * a);
      s.scale.set(sz, sz, 1);
      s.material.opacity = 0.7 * (1 - a) * Math.min(1, age / 0.3);
    });
    const ra = Math.min(1, age / 0.8);
    b.ring.position.set(pos.x, 0.08, pos.z);
    b.ring.scale.setScalar(scale * (1 + ra * 12));
    b.ring.material.opacity = 0.8 * (1 - ra);
    b.debris.forEach((d, k) => {
      const v = [(R(k + 20) - 0.5) * 12, 6 + R(k + 21) * 8, (R(k + 22) - 0.5) * 12];
      const y = pos.y + v[1] * age * scale - 4.9 * age * age;
      d.position.set(pos.x + v[0] * age * scale, Math.max(0.15, y), pos.z + v[2] * age * scale);
      d.rotation.set(age * 8 + k, age * 6, 0);
    });
    return Math.max(0, 1 - age / 0.6);
  }

  // ---------- caméra ----------
  cameraFor(scene, t) {
    const num = scene.kind === 'intro' ? -1 : scene.kind === 'outro' ? -2 : (scene.num || 0);
    const k = World.ease(World.clamp(t / scene.dur, 0, 1));
    let dist = 16, height = 3, ang = 0, tx = 0, ty = 3.6;
    const fx = scene.fx || [];
    const sky = ['birds_fall', 'plane_fall', 'meteor', 'moon_gone', 'lightning', 'plane'].some((f) => fx.includes(f));
    const shots = ['push', 'orbitL', 'crane', 'orbitR', 'pull'];
    let shot = num === -1 ? 'intro' : num === -2 ? 'push' : shots[num % shots.length];
    if (sky && num >= 0) shot = 'low';
    if (scene.action === 'float' || scene.action === 'fall') shot = 'tiltUp';
    if (scene.bg === 'space') { dist = 17; }
    switch (shot) {
      case 'intro': ang = 0.45 - 0.45 * k; dist = 18 - 2 * k; break;
      case 'push': dist = 17.5 - 2.5 * k; break;
      case 'pull': dist = 15 + 2.5 * k; height = 2.6; break;
      case 'orbitL': ang = 0.3 - 0.24 * k; break;
      case 'orbitR': ang = -0.3 + 0.24 * k; break;
      case 'crane': height = 2 + 2.4 * k; ty = 3.6 + 0.3 * k; break;
      case 'low': height = 1.3; ty = 5.4 + 0.5 * k; dist = 15.5 - 1 * k; ang = 0.12 * (1 - k); break;
      case 'tiltUp': height = 2.4; ty = 3.8 + 2.4 * k; dist = 16.5; break;
    }
    if (scene.action === 'flyaway') tx = 1.6 * k;
    if (fx.includes('tsunami')) { dist += 2; ty += 1.5; }
    const cam = this.camera;
    cam.position.set(tx + Math.sin(ang) * dist, height, Math.cos(ang) * dist);
    cam.lookAt(tx, ty, 0);
    return shot;
  }

  // ---------- rendu d'une image ----------
  render(scene, t) {
    const fx = scene.fx || [];
    const has = (f) => fx.includes(f);
    const R = this.rnd.bind(this);
    for (const b of this.booms) this.boom(b, { x: 0, y: 0, z: 0 }, -1);
    const sky = World.skyState(scene.sky, t, scene.dur);
    const dark = sky.dark;
    const c1 = new THREE.Color(sky.top[0]).lerp(new THREE.Color(sky.top[1]), sky.k);
    const c2 = new THREE.Color(sky.bottom[0]).lerp(new THREE.Color(sky.bottom[1]), sky.k);
    this.skyMat.uniforms.top.value.copy(c1);
    this.skyMat.uniforms.bottom.value.copy(c2);
    const isSpace = scene.bg === 'space';
    this.scene.fog.color.copy(c2);
    this.scene.fog.near = isSpace ? 500 : 45; this.scene.fog.far = isSpace ? 2000 : 260;

    // éclairage
    const sunVisible = has('sun') || has('sun_hot');
    const harsh = sunVisible && dark > 0.6; // ciel noir mais soleil présent (ex : plus d'air)
    let sunI = harsh ? 1.25 : THREE.MathUtils.lerp(1.1, 0.16, dark);
    let hemiI = THREE.MathUtils.lerp(0.8, harsh ? 0.32 : 0.32, dark);
    if (isSpace) { sunI = 1.2; hemiI = 0.25; }
    if (has('sun_hot')) { sunI = 1.5; }
    this.sun.intensity = sunI;
    this.sun.color.set(has('sun_hot') ? '#ffb27a' : dark > 0.6 && !harsh ? '#9fb4ff' : '#fff4e0');
    this.hemi.intensity = hemiI;
    this.hemi.color.copy(c2).lerp(new THREE.Color('#ffffff'), 0.4);
    this.hemi.groundColor.set(dark > 0.6 ? '#1a1a26' : '#7a6e5a');
    // éclairs
    let lightningOn = false;
    if (has('lightning')) {
      const cyc = t % 2.2;
      lightningOn = cyc < 0.12 || (cyc > 0.2 && cyc < 0.26);
      if (lightningOn) this.hemi.intensity += 1.2;
    }

    // ciel : étoiles, soleil, lune, Terre
    this.stars.visible = dark > 0.4 || has('stars') || isSpace;
    this.stars.material.opacity = isSpace ? 1 : World.clamp((dark - 0.3) * 1.6, 0, 1) || (has('stars') ? 1 : 0);
    if (has('stars')) this.stars.material.opacity = Math.max(this.stars.material.opacity, 0.9);
    this.sunGroup.visible = sunVisible;
    if (sunVisible) {
      const hot = has('sun_hot');
      const pulse = hot ? 1 + Math.sin(t * 5) * 0.06 : 1;
      this.sunGroup.scale.setScalar((hot ? 1.8 : 1) * pulse);
      this.sunBall.material.color.set(hot ? '#ff7a3d' : '#fff7c2');
      this.sunGlow.material.color.set(hot ? '#ff5a1f' : '#ffffff');
    }
    this.moonGroup.visible = has('moon') || has('moon_gone');
    this.hideAll(this.moonBurst);
    if (has('moon_gone')) {
      const k = World.clamp((t - 0.9) / 0.7, 0, 1);
      this.moonGroup.scale.setScalar(1 - World.ease(k));
      this.moonGroup.visible = k < 1;
      if (t > 0.9 && t < 3) {
        const a = (t - 0.9) / 2.1;
        this.moonBurst.forEach((s, i) => {
          const an = i / this.moonBurst.length * Math.PI * 2;
          s.visible = true;
          s.position.set(-20 + Math.cos(an) * a * 25, 40 + Math.sin(an) * a * 25, -130);
          s.scale.setScalar(8 * (1 - a) + 2);
          s.material.opacity = 1 - a;
        });
      }
    } else this.moonGroup.scale.setScalar(1);
    this.skyEarth.visible = has('earth');
    this.skyEarth.rotation.y = t * 0.1;

    // décor
    for (const [k, env] of Object.entries(this.envs)) env.visible = k === (scene.bg in this.envs ? scene.bg : 'city');
    const env = this.envs[scene.bg] || this.envs.city;
    const snowy = has('snow') || has('ice') ? World.clamp(t / 2, 0, 1) * 0.75 : 0;
    for (const g of env.userData.grounds || []) {
      if (!g.userData.baseColor) g.userData.baseColor = g.material.color.clone();
      g.material.color.copy(g.userData.baseColor).lerp(new THREE.Color('#f2f8ff'), snowy);
    }
    if (env.userData.buildings) {
      const collapse = has('collapse');
      const lights = World.clamp((dark - 0.35) * 2, 0, 1) * (harsh ? 0.6 : 1);
      for (const b of env.userData.buildings) {
        const u = b.userData;
        u.mat.emissiveIntensity = lights * 0.9;
        let st = 0;
        if (collapse) st = World.clamp((t - 0.3 - R(u.k + 3) * 1.6) / 2.2, 0, 1);
        const e = World.ease(st);
        b.position.y = u.h / 2 - u.h * 0.85 * e;
        b.rotation.z = (R(u.k + 7) - 0.5) * 0.5 * e;
        b.rotation.x = (R(u.k + 8) - 0.5) * 0.3 * e;
        const shake = (has('shake') || has('cracks')) && !collapse ? 0.04 : collapse && st > 0 && st < 1 ? 0.15 : 0;
        b.position.x = u.x + Math.sin(t * 40 + u.k) * shake;
      }
      for (const l of env.userData.lamps) { l.lampM.emissiveIntensity = lights * 2; l.glow.visible = lights > 0.1; l.glow.material.opacity = lights; }
    }
    if (env.userData.winM) env.userData.winM.emissiveIntensity = World.clamp((dark - 0.35) * 2, 0, 1);
    if (env.userData.waterGeo) {
      const g = env.userData.waterGeo, p = g.attributes.position.array, b0 = env.userData.waterBase;
      const boil = has('boil');
      for (let i = 0; i < p.length; i += 3) {
        const x = b0[i], z = b0[i + 2];
        let y = 0.22 * Math.sin(x * 0.25 + t * 1.3) + 0.18 * Math.sin(z * 0.35 + t * 1.7) + 0.08 * Math.sin((x + z) * 0.8 + t * 2.5);
        if (boil) y += 0.25 * Math.sin(x * 3.1 + t * 9 + z) * Math.sin(z * 2.7 + t * 7);
        p[i + 1] = y * Math.min(1, (-z - 3) / 6);
      }
      g.attributes.position.needsUpdate = true;
      g.computeVertexNormals();
      env.userData.waterMat.color.set(dark > 0.6 ? '#0d2f57' : '#1e88e5');
      if (has('ice')) env.userData.waterMat.color.lerp(new THREE.Color('#dff3ff'), World.clamp(t / 2, 0, 1));
      env.userData.foam.position.z = -4.1 + Math.sin(t * 1.2) * 0.3;
    }

    // personnages
    const n = World.clamp(scene.count == null ? 5 : scene.count, 0, 10);
    const lay = Poses.layout(n, scene);
    const marks = [];
    this.chars.forEach((c, i) => {
      const vis = i < n;
      c.root.visible = vis;
      c.sweat.forEach((s) => { s.visible = false; });
      this.hideAll(c.dust);
      if (!vis) return;
      const p = Poses.get(scene.action, i, t, scene.dur, lay[i]);
      Char3D.apply(c, p);
      if (p.mark || p.zzz) marks.push({ c, kind: p.zzz ? 'zzz' : p.mark, i });
      if (p.sweat) {
        c.root.updateMatrixWorld(true);
        c.head.getWorldPosition(this.tmpV);
        c.sweat.forEach((s, k) => {
          const a = (t * 1.3 + k * 0.5 + i * 0.3) % 1;
          s.visible = true;
          s.position.set(this.tmpV.x + (k ? 0.35 : -0.35), this.tmpV.y + 0.2 - a * 0.6, this.tmpV.z + 0.2);
        });
      }
      if (p.dust >= 0 && p.dust < 1.2) {
        c.dust.forEach((s, k) => {
          const a = p.dust / 1.2;
          s.visible = true;
          s.position.set(p.x + (k - 1.5) * 0.5 * (1 + a), 0.3 + a * 0.6, p.z + (R(k + i) - 0.5) * 0.6);
          s.scale.setScalar(0.8 + a * 1.6);
          s.material.opacity = 0.7 * (1 - a);
        });
      }
    });

    // --- effets ---
    // oiseaux
    const birdsOn = has('birds') || has('birds_fall');
    this.birds.forEach((b, i) => {
      b.visible = birdsOn;
      if (!birdsOn) return;
      const y0 = 8 + R(i + 4) * 6, z = -6 - R(i + 5) * 16;
      const x0 = ((R(i) * 60 + t * (3.5 + R(i + 1) * 2)) % 60) - 30;
      const flap = Math.sin(t * 13 + i * 2) * 0.8;
      if (has('birds_fall')) {
        const s0 = 0.1 + R(i + 3) * 0.8;
        const d = Math.max(0, t - s0);
        const y = y0 - 4.9 * d * d;
        if (y > 0.15) {
          b.position.set(x0 - t * 2 + (t < s0 ? 0 : d * 2), y, z);
          b.rotation.set(d * 4, 0, d * 6);
          b.userData.wl.rotation.z = d > 0 ? 0.3 : flap; b.userData.wr.rotation.z = d > 0 ? -0.3 : -flap;
        } else {
          const tl = (Math.sqrt((y0 - 0.15) / 4.9));
          b.position.set(x0 - (s0 + tl) * 2 + tl * 2 + (t - s0 - tl) * 0, 0.12, z);
          b.rotation.set(0, i, Math.PI / 2);
        }
      } else {
        b.position.set(x0, y0 + Math.sin(t * 2 + i) * 0.6, z);
        b.rotation.set(0, Math.PI / 2, Math.sin(t * 2 + i) * 0.15);
        b.userData.wl.rotation.z = flap; b.userData.wr.rotation.z = -flap;
      }
    });
    // avion
    const planeOn = has('plane') || has('plane_fall');
    this.plane.visible = planeOn;
    this.hideAll(this.planeSmoke);
    let flash = 0;
    if (planeOn) {
      if (has('plane_fall')) {
        const T = 2.6;
        const k = Math.min(1, t / T);
        const x = -45 + 55 * k, y = 34 - 34 * k * k, z = -55;
        this.plane.position.set(x, Math.max(0, y), z);
        this.plane.rotation.set(0.15 * t, 0, -0.25 - 0.9 * k);
        this.plane.visible = t < T;
        this.planeSmoke.forEach((s, i) => {
          const back = i * 0.11;
          const kk = Math.max(0, Math.min(1, (t - back) / T));
          if (t - back < 0 || t > T + 3) return;
          s.visible = true;
          s.position.set(-45 + 55 * kk - 4, 34 - 34 * kk * kk + 1 + i * 0.12, z);
          s.scale.setScalar(3 + i * 0.35);
          s.material.opacity = 0.75 * (1 - i / 26);
        });
        flash = Math.max(flash, this.boom(this.booms[5], { x: 10, y: 0, z: -55 }, t - T, 3.5));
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
      const lane = i % 2 ? -6.8 : -4.2, dir = i % 2 ? -1 : 1;
      const x = ((R(i) * 80 + dir * t * 7) % 80 + 80) % 80 - 40;
      if (carMode === 'drive') {
        c.position.set(x, 0, lane); c.rotation.set(0, dir > 0 ? 0 : Math.PI, 0);
        for (const w of c.userData.wheels) w.rotation.z = -t * 18;
      } else if (carMode === 'fly') {
        const x0 = (i - 2) * 5, st = Math.max(0, t - 0.3 - i * 0.12);
        c.position.set(x0 + 6 * st + 5 * st * st, Math.min(6, 4 * st) + 0.0, lane + st);
        c.rotation.set(st * 2, 0, -st * 4);
      } else {
        const x0 = (i - 2) * 5, st = Math.max(0, t - i * 0.2);
        c.position.set(x0, 0.6 * st + 0.04 * st * st, lane);
        c.rotation.set(Math.sin(st * 0.7 + i) * 0.4, st * 0.2, st * 0.25 * (i % 2 ? 1 : -1));
      }
    });
    // feu
    const fireOn = has('fire') || has('fire_out');
    this.fire.visible = fireOn;
    this.fireLight.intensity = 0;
    if (fireOn) {
      const k = has('fire_out') ? World.clamp(1 - t / 0.9, 0, 1) : 1;
      this.flames.forEach((s, i) => {
        const life = 0.7 + R(i) * 0.4;
        const a = ((t + R(i + 1) * life) % life) / life;
        s.visible = k > 0;
        const r = 0.35 * (1 - a);
        s.position.set(Math.sin(i * 2.3) * r, 0.25 + a * 1.6 * k, Math.cos(i * 1.7) * r);
        const sz = (1.1 * (1 - a) + 0.25) * k;
        s.scale.set(sz, sz * 1.3, 1);
        s.material.color.setRGB(1, 0.85 - a * 0.6, 0.4 - a * 0.4);
        s.material.opacity = 1 - a * 0.7;
      });
      this.fireLight.intensity = k * (2.2 + Math.sin(t * 23) * 0.3 + Math.sin(t * 37) * 0.2);
      this.fireSmoke.forEach((s, i) => {
        const on = has('fire_out') || i < 5;
        s.visible = on;
        if (!on) return;
        const a = ((t * 0.4 + i / this.fireSmoke.length) % 1);
        s.position.set(Math.sin(t + i) * 0.3 * a, 0.6 + a * 5, a * 0.5);
        s.scale.setScalar(0.6 + a * 2.5);
        s.material.opacity = (has('fire_out') ? 0.65 : 0.25) * (1 - a) * (has('fire_out') ? World.clamp(t / 0.5, 0, 1) : 1);
      });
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
    this.hideAll(this.steam);
    if (boilOn) {
      const m = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
      const ocean = scene.bg === 'ocean';
      for (let i = 0; i < 140; i++) {
        const life = 0.5 + R(i) * 0.7;
        const a = ((t + R(i + 1) * life) % life) / life;
        const x = (R(i + 2) - 0.5) * 36, z = ocean ? -5 - R(i + 3) * 30 : -3 - R(i + 3) * 10;
        ps.set(x, (ocean ? 0.05 : 0.02) + a * 0.35, z);
        const s = 0.06 + a * (0.12 + R(i + 4) * 0.2);
        sc.set(s, s, s);
        m.compose(ps, q, sc);
        this.bubbleMesh.setMatrixAt(i, m);
      }
      this.bubbleMesh.instanceMatrix.needsUpdate = true;
      this.steam.forEach((s, i) => {
        const a = ((t * 0.35 + i / this.steam.length) % 1);
        s.visible = true;
        s.position.set((R(i + 9) - 0.5) * 40, 0.5 + a * 8, (ocean ? -6 : -3) - R(i + 10) * 25);
        s.scale.setScalar(2 + a * 5);
        s.material.opacity = 0.45 * Math.sin(Math.PI * a) * World.clamp(t / 0.8, 0, 1);
      });
    }
    // inondation
    this.flood.visible = has('flood');
    if (has('flood')) {
      const lvl = World.ease(World.clamp(t / (scene.dur * 0.7), 0, 1)) * 1.4;
      const p = this.floodGeo.attributes.position.array, b0 = this.floodBase;
      for (let i = 0; i < p.length; i += 3) p[i + 1] = lvl + 0.12 * Math.sin(b0[i] * 0.6 + t * 2) * Math.sin(b0[i + 2] * 0.5 + t * 1.6);
      this.floodGeo.attributes.position.needsUpdate = true;
      this.floodGeo.computeVertexNormals();
    }
    // tsunami
    this.wave.visible = has('tsunami');
    this.hideAll(this.waveFoam);
    let underwater = 0;
    if (has('tsunami')) {
      const k = World.clamp(t / (scene.dur * 0.85), 0, 1);
      const z = THREE.MathUtils.lerp(-110, 22, World.ease(k));
      const s = 0.6 + 0.6 * k;
      this.wave.position.set(0, -1, z);
      this.wave.scale.set(1, s, s);
      this.waveFoam.forEach((f, i) => {
        f.visible = true;
        f.position.set((i / this.waveFoam.length - 0.5) * 70 + Math.sin(t * 3 + i) * 1, (19 + Math.sin(t * 4 + i) * 1.2) * s - 1, z + 3 * s);
        f.scale.setScalar(4 + R(i) * 3);
        f.material.opacity = 0.85;
      });
      if (z > this.camera.position.z - 3) underwater = World.clamp((z - (this.camera.position.z - 3)) / 3, 0, 1);
    }
    // météorites & explosion
    let shakeBoost = 0;
    this.meteors.forEach((me, i) => {
      const on = has('meteor');
      const start = i * 0.55, fallT = 1.1;
      const age = t - start;
      const target = { x: (R(i + 30) - 0.5) * 22, y: 0, z: -7 - R(i + 31) * 18 };
      me.m.visible = on && age >= 0 && age < fallT;
      this.hideAll(me.trail);
      if (!on) return;
      if (age >= 0 && age < fallT) {
        const k = age / fallT;
        const from = { x: target.x - 30, y: 60, z: target.z - 25 };
        me.m.position.set(THREE.MathUtils.lerp(from.x, target.x, k), THREE.MathUtils.lerp(from.y, target.y, k), THREE.MathUtils.lerp(from.z, target.z, k));
        me.m.rotation.set(t * 3, t * 2, 0);
        me.trail.forEach((s, j) => {
          const kk = Math.max(0, k - j * 0.03);
          s.visible = true;
          s.position.set(THREE.MathUtils.lerp(from.x, target.x, kk), THREE.MathUtils.lerp(from.y, target.y, kk), THREE.MathUtils.lerp(from.z, target.z, kk));
          s.scale.setScalar(5 - j * 0.4);
          s.material.opacity = 1 - j / 10;
        });
      }
      if (i < 5) {
        const f = this.boom(this.booms[i], target, age - fallT, 1.6);
        if (f > 0) { flash = Math.max(flash, f); this.flashLight.position.set(target.x, 4, target.z); shakeBoost = Math.max(shakeBoost, f); }
      }
    });
    if (has('explosion')) {
      const f = this.boom(this.booms[has('meteor') ? 5 : 4], { x: 0, y: 0, z: -14 }, t - 0.3, 3);
      if (f > 0) { flash = Math.max(flash, f); this.flashLight.position.set(0, 5, -12); shakeBoost = Math.max(shakeBoost, f); }
    }
    if (has('plane_fall') && t > 2.6 && t < 3.3) { this.flashLight.position.set(10, 6, -50); shakeBoost = Math.max(shakeBoost, flash * 0.5); }
    this.flashLight.intensity = flash * 6;
    // pluie
    this.rain.visible = has('rain');
    if (this.rain.visible) {
      const p = this.rain.geometry.attributes.position.array;
      for (let i = 0; i < 1800; i++) {
        const x = (R(i) - 0.5) * 40, z = 10 - R(i + 5000) * 40;
        const y = 22 - ((R(i + 9000) * 22 + t * 26) % 22);
        p.set([x, y, z, x - 0.12, y + 0.7, z], i * 6);
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
    // neige
    this.snow.visible = has('snow');
    if (this.snow.visible) {
      const p = this.snow.geometry.attributes.position.array;
      for (let i = 0; i < 2000; i++) {
        const x = (R(i + 11) - 0.5) * 40 + Math.sin(t + i) * 0.6, z = 10 - R(i + 12) * 40;
        const y = 20 - ((R(i + 13) * 20 + t * (1.2 + R(i) * 0.8)) % 20);
        p[i * 3] = x; p[i * 3 + 1] = y; p[i * 3 + 2] = z;
      }
      this.snow.geometry.attributes.position.needsUpdate = true;
    }
    // vent
    this.windLines.visible = has('wind');
    this.debris.forEach((d) => { d.visible = has('wind'); });
    if (has('wind')) {
      const p = this.windLines.geometry.attributes.position.array;
      for (let i = 0; i < 120; i++) {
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
    }
    // éclair
    this.bolt.visible = lightningOn; this.boltGlow.visible = lightningOn;
    if (lightningOn) {
      const n = Math.floor(t / 2.2);
      const p = this.bolt.geometry.attributes.position.array;
      let x = (R(n + 600) - 0.5) * 40, y = 60, z = -40 - R(n + 601) * 30;
      const x0 = x, z0 = z;
      for (let k = 0; k < 40; k++) {
        p[k * 3] = x; p[k * 3 + 1] = y; p[k * 3 + 2] = z;
        x += (R(n * 50 + k) - 0.5) * 5; y -= 1.55; z += (R(n * 70 + k) - 0.5) * 1.5;
      }
      this.bolt.geometry.attributes.position.needsUpdate = true;
      this.boltGlow.position.set(x0, 30, z0); this.boltGlow.scale.set(30, 60, 1);
    }
    // fissures
    const cracksOn = has('cracks');
    for (const c of this.cracks) {
      const g = World.clamp(t * 3 - c.userData.order * 0.35, 0, 1);
      c.visible = cracksOn && g > 0;
      c.scale.x = Math.max(0.001, g);
    }
    // poussière d'effondrement
    this.hideAll(this.collapseDust);
    if (has('collapse') && env.userData.buildings) {
      this.collapseDust.forEach((s, i) => {
        const b = env.userData.buildings[i % env.userData.buildings.length];
        const a = World.clamp((t - 0.4 - R(i) * 1.5) / 3, 0, 1);
        if (a <= 0 || a >= 1) return;
        s.visible = true;
        s.position.set(b.userData.x + (R(i + 1) - 0.5) * 8, 1 + a * 10, b.userData.z + 4);
        s.scale.setScalar(5 + a * 10);
        s.material.opacity = 0.6 * Math.sin(Math.PI * a);
      });
    }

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

    this.renderer.render(this.scene, this.camera);

    // positions écran des marqueurs
    const out = [];
    for (const m of marks) {
      m.c.head.getWorldPosition(this.tmpV);
      const dist = this.tmpV.distanceTo(this.camera.position);
      this.tmpV.y += 0.75;
      this.tmpV.project(this.camera);
      out.push({ kind: m.kind, i: m.i, x: (this.tmpV.x + 1) / 2 * this.W, y: (1 - this.tmpV.y) / 2 * this.H, size: 1100 / dist });
    }
    return { marks: out, underwater, flash };
  }
}
