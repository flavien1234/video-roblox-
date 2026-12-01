// Modèles 3D détaillés : arbres, buissons, montagnes, animaux (vache, chien, oiseau).
const Props = (() => {
  const R = (i) => World.rnd(i);
  const G = {};
  const memo = (k, f) => G[k] || (G[k] = f());

  function mesh(geo, mat, parent, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast; m.receiveShadow = true;
    if (parent) parent.add(m);
    return m;
  }
  const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, metalness: 0, ...o });

  // bruit 3D simple et déterministe (pour déformer les formes)
  function noise3(x, y, z) {
    return Math.sin(x * 2.1 + Math.sin(y * 1.7)) * 0.5 + Math.sin(y * 2.7 + Math.sin(z * 1.3)) * 0.3 + Math.sin(z * 3.1 + Math.sin(x * 2.3)) * 0.2;
  }

  // sphère "bosselée" avec occlusion ambiante (plus sombre en dessous) → feuillage naturel
  function blob(seed, detail = 2, amp = 0.22, dark = 0.45) {
    return memo(`blob${seed}|${detail}|${amp}|${dark}`, () => {
      const g = new THREE.SphereGeometry(1, 20 + detail * 6, 14 + detail * 4); // indexée → ombrage lisse
      const p = g.attributes.position;
      const col = new Float32Array(p.count * 3);
      const v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) {
        v.fromBufferAttribute(p, i).normalize();
        const n = noise3(v.x * 2.2 + seed, v.y * 2.2 + seed * 0.7, v.z * 2.2 - seed);
        const fine = noise3(v.x * 7 + seed, v.y * 7, v.z * 7) * 0.35;
        v.multiplyScalar(1 + amp * (n + fine));
        p.setXYZ(i, v.x, v.y, v.z);
        const ao = dark + (1 - dark) * Math.min(1, Math.max(0, (v.y + 1) / 1.6)); // plus sombre en bas
        col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      g.computeVertexNormals();
      return g;
    });
  }

  const leafMats = {};
  function leafMat(h, s, l) {
    const k = `${h.toFixed(3)}|${s}|${l.toFixed(3)}`;
    return leafMats[k] || (leafMats[k] = std(new THREE.Color().setHSL(h, s, l), { vertexColors: true, roughness: 0.92 }));
  }
  let barkMat = null;
  const bark = () => barkMat || (barkMat = std('#ffffff', { map: Tex.bark(), roughness: 0.95 }));

  // ---------- arbres ----------
  function tree(seed, kind = 'round', autumn = false) {
    const g = new THREE.Group();
    if (kind === 'pine') {
      mesh(new THREE.CylinderGeometry(0.12, 0.26, 3.2, 10), bark(), g).position.y = 1.6;
      const m = leafMat(0.37, 0.4, 0.13 + R(seed) * 0.05);
      for (let k = 0; k < 6; k++) {
        const r = 1.9 - k * 0.3, y = 1.6 + k * 0.75;
        const c = mesh(memo('pinecone', () => {
          const cg = new THREE.ConeGeometry(1, 1.4, 14, 3);
          const p = cg.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
          for (let i = 0; i < p.count; i++) {
            v.fromBufferAttribute(p, i);
            const d = 1 + 0.12 * Math.sin(Math.atan2(v.z, v.x) * 9) * (0.7 - v.y);
            p.setXYZ(i, v.x * d, v.y, v.z * d);
            const ao = 0.5 + 0.5 * (v.y + 0.7) / 1.4;
            col[i * 3] = col[i * 3 + 1] = col[i * 3 + 2] = ao;
          }
          cg.setAttribute('color', new THREE.BufferAttribute(col, 3));
          cg.computeVertexNormals();
          return cg;
        }), m, g);
        c.scale.set(r, 1, r); c.position.y = y; c.rotation.y = k;
      }
      return g;
    }
    // feuillu : tronc légèrement penché + branches + amas de feuillage
    const trunk = mesh(new THREE.CylinderGeometry(0.13, 0.27, 2.9, 10), bark(), g);
    trunk.position.y = 1.45; trunk.rotation.z = (R(seed) - 0.5) * 0.08;
    for (let b = 0; b < 3; b++) {
      const br = mesh(new THREE.CylinderGeometry(0.04, 0.09, 1.3, 7), bark(), g);
      const a = b * 2.1 + R(seed + b);
      br.position.set(Math.cos(a) * 0.35, 2.6, Math.sin(a) * 0.35);
      br.rotation.set(Math.sin(a) * 0.8, 0, -Math.cos(a) * 0.8);
    }
    const hue = autumn ? [0.08, 0.11, 0.05, 0.14][Math.floor(R(seed + 9) * 4)] : 0.24 + R(seed + 1) * 0.07;
    const n = 9;
    for (let k = 0; k < n; k++) {
      const a = (k / n) * Math.PI * 2 + R(seed + k) * 0.6;
      const rr = k === 0 ? 0 : 0.8 + R(seed + k + 20) * 0.6;
      const y = 3.6 + (k === 0 ? 0.6 : (R(seed + k + 30) - 0.3) * 1.2);
      const s = k === 0 ? 1.5 : 0.85 + R(seed + k + 40) * 0.45;
      const m = leafMat(hue + (R(seed + k + 50) - 0.5) * 0.03, autumn ? 0.7 : 0.45, (autumn ? 0.32 : 0.2) + R(seed + k + 60) * 0.07);
      const f = mesh(blob((seed + k) % 6), m, g);
      f.position.set(Math.cos(a) * rr, y, Math.sin(a) * rr);
      f.scale.set(s, s * 0.85, s);
      f.rotation.set(R(k) * 3, R(k + 1) * 3, 0);
    }
    return g;
  }

  function bush(seed, s = 1) {
    const g = new THREE.Group();
    for (let k = 0; k < 4; k++) {
      const m = leafMat(0.27 + R(seed + k) * 0.04, 0.45, 0.16 + R(seed + k + 1) * 0.06);
      const b = mesh(blob((seed + k) % 6, 2, 0.25, 0.35), m, g);
      const sc = (0.45 + R(seed + k + 2) * 0.2) * s;
      b.scale.set(sc, sc * 0.8, sc);
      b.position.set((k - 1.5) * 0.4 * s, sc * 0.6, (R(seed + k + 3) - 0.5) * 0.4 * s);
    }
    return g;
  }

  // ---------- montagne avec neige ----------
  function mountain(seed, rad, hgt) {
    const g = new THREE.ConeGeometry(rad, hgt, 48, 16);
    const p = g.attributes.position, col = new Float32Array(p.count * 3), v = new THREE.Vector3();
    const rock = new THREE.Color('#6d737c'), rock2 = new THREE.Color('#5a5f66'), snow = new THREE.Color('#f2f6fb'), grass = new THREE.Color('#4f6e3a');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i);
      const h = (v.y + hgt / 2) / hgt; // 0 en bas, 1 au sommet
      const a = Math.atan2(v.z, v.x);
      const n = noise3(Math.cos(a) * 3 + seed, h * 5, Math.sin(a) * 3);
      const d = 1 + 0.18 * n * (1 - h * 0.5) + 0.06 * noise3(a * 7, h * 20, seed);
      p.setXYZ(i, v.x * d, v.y + n * hgt * 0.04, v.z * d);
      const snowLine = 0.62 + 0.1 * noise3(a * 4, seed, 1);
      if (h > snowLine) c.copy(snow);
      else if (h < 0.18) c.copy(grass).lerp(rock, h / 0.18);
      else c.copy(rock).lerp(rock2, 0.5 + 0.5 * n);
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.computeVertexNormals();
    return mesh(g, std('#ffffff', { vertexColors: true, roughness: 0.95 }), null, false);
  }

  // ---------- vache ----------
  function cow(scale = 1) {
    const g = new THREE.Group();
    const hide = std('#ffffff', { map: Tex.cowHide(), roughness: 0.8 });
    const white = std('#f3efe8', { roughness: 0.8 }), pink = std('#e8a5a5', { roughness: 0.6 }), black = std('#1b1b1b', { roughness: 0.6 });
    const horn = std('#e9dfc6', { roughness: 0.5 }), hoof = std('#2a2420', { roughness: 0.6 });
    const body = mesh(new THREE.SphereGeometry(1, 32, 20), hide, g);
    body.scale.set(1.05, 0.52, 0.48); body.position.y = 1.05;
    const chest = mesh(new THREE.SphereGeometry(1, 24, 16), hide, g);
    chest.scale.set(0.42, 0.48, 0.44); chest.position.set(0.72, 1.08, 0);
    const rump = mesh(new THREE.SphereGeometry(1, 24, 16), hide, g);
    rump.scale.set(0.45, 0.5, 0.46); rump.position.set(-0.72, 1.12, 0);
    // tête (articulée pour brouter)
    const neck = new THREE.Group(); neck.position.set(0.98, 1.2, 0); g.add(neck);
    const nk = mesh(new THREE.CapsuleGeometry(0.2, 0.3, 6, 12), hide, neck); nk.rotation.z = -1.0; nk.position.set(0.18, 0.02, 0);
    const head = new THREE.Group(); head.position.set(0.42, -0.08, 0); neck.add(head);
    const skull = mesh(new THREE.CapsuleGeometry(0.17, 0.28, 6, 12), white, head); skull.rotation.z = -1.2; skull.position.set(0.12, -0.05, 0);
    const muzzle = mesh(new THREE.SphereGeometry(1, 16, 12), pink, head); muzzle.scale.set(0.14, 0.12, 0.17); muzzle.position.set(0.33, -0.2, 0);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.025, 8, 6), black, head).position.set(0.44, -0.19, s * 0.06);       // naseaux
      mesh(new THREE.SphereGeometry(0.035, 10, 8), black, head).position.set(0.12, 0.06, s * 0.15);       // yeux
      const ear = mesh(new THREE.SphereGeometry(1, 12, 8), hide, head); ear.scale.set(0.06, 0.04, 0.13); ear.position.set(0.0, 0.1, s * 0.23); ear.rotation.x = s * 0.4;
      const hr = mesh(new THREE.ConeGeometry(0.03, 0.14, 8), horn, head); hr.position.set(-0.02, 0.2, s * 0.13); hr.rotation.x = s * 0.6;
    }
    // pattes
    const legs = [];
    for (const [x, z] of [[0.68, 0.24], [0.68, -0.24], [-0.7, 0.24], [-0.7, -0.24]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.85, z); g.add(hip);
      mesh(new THREE.CylinderGeometry(0.1, 0.08, 0.45, 10).translate(0, -0.22, 0), hide, hip);
      const kn = new THREE.Group(); kn.position.y = -0.45; hip.add(kn);
      mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.32, 10).translate(0, -0.16, 0), white, kn);
      mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.08, 10), hoof, kn).position.y = -0.36;
      legs.push(hip);
    }
    const udder = mesh(new THREE.SphereGeometry(0.15, 14, 10), pink, g); udder.position.set(-0.45, 0.62, 0);
    const tail = new THREE.Group(); tail.position.set(-1.12, 1.25, 0); g.add(tail);
    mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.7, 6).translate(0, -0.35, 0), hide, tail);
    mesh(new THREE.SphereGeometry(0.06, 8, 6), black, tail).position.y = -0.72;
    g.scale.setScalar(scale);
    g.userData = { neck, legs, tail };
    return g;
  }
  // broute / marche / agite la queue
  function animateCow(c, t, seed, walking = 0) {
    const u = c.userData;
    const graze = Math.sin(t * 0.35 + seed) > -0.2;
    u.neck.rotation.z = graze ? -0.75 + Math.sin(t * 3 + seed) * 0.06 : -0.05 + Math.sin(t * 0.8 + seed) * 0.08;
    u.tail.rotation.x = Math.sin(t * 2.2 + seed) * 0.35;
    u.legs.forEach((l, k) => { l.rotation.z = walking * Math.sin(t * 4 + (k % 2 ? Math.PI : 0) + (k > 1 ? Math.PI / 2 : 0)) * 0.35; });
  }

  // ---------- chien ----------
  function dog(color = '#c8a165') {
    const g = new THREE.Group();
    const fur = std(color, { roughness: 0.9 }), dark = std(new THREE.Color(color).multiplyScalar(0.55), { roughness: 0.9 });
    const black = std('#111', { roughness: 0.4 });
    const body = mesh(new THREE.CapsuleGeometry(0.17, 0.45, 8, 14), fur, g); body.rotation.z = Math.PI / 2; body.position.y = 0.52;
    const chest = mesh(new THREE.SphereGeometry(0.2, 16, 12), fur, g); chest.position.set(0.25, 0.55, 0);
    const neck = new THREE.Group(); neck.position.set(0.36, 0.62, 0); g.add(neck);
    const nk = mesh(new THREE.CapsuleGeometry(0.1, 0.16, 6, 10), fur, neck); nk.rotation.z = -0.7; nk.position.set(0.06, 0.08, 0);
    const head = new THREE.Group(); head.position.set(0.14, 0.2, 0); neck.add(head);
    mesh(new THREE.SphereGeometry(0.14, 18, 14), fur, head).scale.set(1.05, 0.95, 0.95);
    const snout = mesh(new THREE.CapsuleGeometry(0.065, 0.1, 6, 10), fur, head); snout.rotation.z = Math.PI / 2 + 0.15; snout.position.set(0.16, -0.04, 0);
    mesh(new THREE.SphereGeometry(0.035, 10, 8), black, head).position.set(0.27, -0.02, 0);
    for (const s of [-1, 1]) {
      mesh(new THREE.SphereGeometry(0.022, 8, 6), black, head).position.set(0.1, 0.05, s * 0.08);
      const ear = mesh(new THREE.SphereGeometry(1, 12, 8), dark, head); ear.scale.set(0.05, 0.11, 0.04); ear.position.set(-0.02, -0.02, s * 0.13); ear.rotation.x = s * 0.2;
    }
    const legs = [];
    for (const [x, z] of [[0.24, 0.09], [0.24, -0.09], [-0.24, 0.09], [-0.24, -0.09]]) {
      const hip = new THREE.Group(); hip.position.set(x, 0.45, z); g.add(hip);
      mesh(new THREE.CapsuleGeometry(0.045, 0.32, 6, 8).translate(0, -0.2, 0), fur, hip);
      mesh(new THREE.SphereGeometry(0.05, 8, 6), dark, hip).position.set(0.02, -0.43, 0);
      legs.push(hip);
    }
    const tail = new THREE.Group(); tail.position.set(-0.38, 0.6, 0); g.add(tail);
    const tl = mesh(new THREE.CapsuleGeometry(0.03, 0.28, 4, 8), fur, tail); tl.position.set(-0.08, 0.12, 0); tl.rotation.z = 0.7;
    g.userData = { neck, legs, tail };
    return g;
  }
  function animateDog(d, t, seed, speed = 1) {
    const u = d.userData;
    const f = 2.6 * speed;
    u.legs.forEach((l, k) => { l.rotation.z = Math.sin(t * f * Math.PI + (k === 0 || k === 3 ? 0 : Math.PI)) * 0.55 * speed; });
    u.tail.rotation.x = Math.sin(t * 12 + seed) * 0.5;
    u.neck.rotation.z = Math.sin(t * f * Math.PI * 2) * 0.05;
  }

  // ---------- oiseau (ailes articulées en 2 parties) ----------
  function bird(kind = 'pigeon') {
    const g = new THREE.Group();
    const gull = kind === 'gull';
    const bodyM = std(gull ? '#f2f2f2' : '#8d939c', { roughness: 0.7 });
    const wingM = std(gull ? '#b9c0c8' : '#7a808a', { roughness: 0.7 });
    const tipM = std(gull ? '#1a1a1a' : '#4a4f57', { roughness: 0.7 });
    const beakM = std(gull ? '#f2b10c' : '#3a3a3a', { roughness: 0.5 });
    const body = mesh(new THREE.SphereGeometry(1, 16, 12), bodyM, g); body.scale.set(0.13, 0.11, 0.26);
    const head = mesh(new THREE.SphereGeometry(0.075, 12, 10), gull ? bodyM : std('#5f6670'), g); head.position.set(0, 0.08, 0.22);
    if (!gull) { const neckC = mesh(new THREE.SphereGeometry(0.08, 10, 8), std('#4f7a6d', { metalness: 0.3, roughness: 0.4 }), g); neckC.position.set(0, 0.03, 0.16); }
    const beak = mesh(new THREE.ConeGeometry(0.022, 0.08, 8), beakM, g); beak.rotation.x = Math.PI / 2; beak.position.set(0, 0.07, 0.31);
    for (const s of [-1, 1]) mesh(new THREE.SphereGeometry(0.012, 6, 4), std('#111'), g).position.set(s * 0.05, 0.1, 0.26);
    const tail = mesh(new THREE.BoxGeometry(0.14, 0.02, 0.16), tipM, g); tail.position.set(0, 0.01, -0.3); tail.rotation.x = -0.15;
    const legM = std(gull ? '#e0a96d' : '#c9787a', { roughness: 0.6 });
    for (const sx of [-1, 1]) mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.1, 5), legM, g, false).position.set(sx * 0.04, -0.14, 0.02);
    const wing = (side) => {
      const sh = new THREE.Group(); sh.position.set(side * 0.08, 0.05, 0.02); g.add(sh);
      const inner = mesh(new THREE.BoxGeometry(0.34, 0.02, 0.2), wingM, sh); inner.position.x = side * 0.17;
      const el = new THREE.Group(); el.position.x = side * 0.34; sh.add(el);
      const outer = mesh(new THREE.BoxGeometry(0.32, 0.015, 0.15), wingM, el); outer.position.set(side * 0.16, 0, -0.02);
      const tip = mesh(new THREE.BoxGeometry(0.1, 0.012, 0.12), tipM, el); tip.position.set(side * 0.34, 0, -0.04);
      return { sh, el };
    };
    const L = wing(-1), Rw = wing(1);
    g.userData = { wl: L.sh, wr: Rw.sh, wlo: L.el, wro: Rw.el };
    return g;
  }
  // battement d'ailes (flap en radians), ou ailes repliées
  function flapBird(b, phase, folded = false) {
    const u = b.userData;
    if (folded) {
      u.wl.rotation.set(0, -1.35, 0.15); u.wr.rotation.set(0, 1.35, -0.15);
      u.wlo.rotation.set(0, -0.2, 0); u.wro.rotation.set(0, 0.2, 0);
      return;
    }
    const a = Math.sin(phase) * 0.75, b2 = Math.sin(phase - 0.7) * 0.5;
    u.wl.rotation.set(0, 0, a); u.wr.rotation.set(0, 0, -a);
    u.wlo.rotation.set(0, 0, b2); u.wro.rotation.set(0, 0, -b2);
  }

  return { tree, bush, mountain, cow, animateCow, dog, animateDog, bird, flapBird };
})();
