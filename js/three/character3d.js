// Personnage 3D humain, silhouette fine et formes lisses (proportions réalistes).
// Articulé : bassin, buste, cou/tête, épaules, coudes, hanches, genoux. Il regarde vers +z, pieds à y = 0.
const Char3D = (() => {
  const SKINS = ['#f1c27d', '#8d5524', '#ffdbac', '#c68642', '#e0ac69', '#5c3a21', '#f5d0b5', '#a0663a', '#ffcd94', '#d49a6a'];
  const SHIRTS = ['#c62828', '#1565c0', '#d4a017', '#5d4037', '#ef6c00', '#00838f', '#ad1457', '#2e7d32', '#eceff1', '#283593'];
  const PANTS = ['#1c2541', '#3e3e3e', '#1f2f4f', '#4e3b2a', '#263238', '#5d6d7e', '#212121', '#6d5d4b', '#1a237e', '#37474f'];
  const HAIRS = ['#2b1a10', '#0e0e0e', '#c68e3a', '#7a2e12', '#4a2c17', '#e3c16f', '#151515', '#5b3a22', '#3b2314', '#a0522d'];
  const STYLES = ['short', 'long', 'afro', 'cap', 'ponytail', 'buzz', 'bun', 'short', 'beanie', 'long'];
  const IRIS = ['#5d3a1a', '#2e6da4', '#3e2a14', '#4f7f3a', '#5d3a1a', '#2b1a10', '#6b8fb8', '#5d3a1a', '#3e2a14', '#4f7f3a'];

  function look(i) {
    const n = SKINS.length;
    return {
      skin: SKINS[i % n], shirt: SHIRTS[(i * 3) % n], pants: PANTS[(i * 7 + 1) % n],
      hair: HAIRS[(i * 3 + 1) % n], style: STYLES[i % n], iris: IRIS[i % n],
      longSleeves: i % 3 !== 2, shorts: i % 5 === 2, shoes: ['#f5f5f5', '#212121', '#6d4c41', '#eeeeee'][i % 4],
      outfit: ['tee', 'hoodie', 'stripes', 'tee', 'hoodie', 'logo', 'tee', 'stripes', 'hoodie', 'logo'][i % n],
      glasses: i % 4 === 1, backpack: i % 3 === 0, skirt: i % 5 === 4,
      hat: SHIRTS[(i + 5) % n], height: 0.96 + World.rnd(i + 77) * 0.1, build: 0.93 + World.rnd(i + 78) * 0.14,
    };
  }

  // ---------- géométries lisses (mises en cache) ----------
  const G = {};
  const memo = (k, f) => G[k] || (G[k] = f());
  const sphere = (r) => memo(`s${r}`, () => new THREE.SphereGeometry(r, 28, 18));
  // membre conique, accroché par le haut (y de 0 à -len)
  const limb = (r1, r2, len) => memo(`l${r1}|${r2}|${len}`, () => { const g = new THREE.CylinderGeometry(r1, r2, len, 20, 1); g.translate(0, -len / 2, 0); return g; });
  // forme de révolution (profil [rayon, hauteur])
  const lathe = (key, pts) => memo(key, () => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), 32));
  const capsule = (r, l) => memo(`c${r}|${l}`, () => new THREE.CapsuleGeometry(r, l, 8, 16));

  function mat(color, rough = 0.8, extra = {}) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0, ...extra });
  }
  function part(parent, geo, material, pos, scale, rot) {
    const m = new THREE.Mesh(geo, material);
    if (pos) m.position.set(pos[0], pos[1], pos[2]);
    if (scale) m.scale.set(scale[0], scale[1], scale[2]);
    if (rot) m.rotation.set(rot[0], rot[1], rot[2]);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function joint(parent, x, y, z, order) {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    if (order) o.rotation.order = order;
    parent.add(o);
    return o;
  }

  const HIP_H = 0.96;
  const HEAD_R = 0.108;
  const THIGH = 0.44, SHIN = 0.42;

  function build(i) {
    const L = look(i);
    const M = {
      skin: new THREE.MeshPhysicalMaterial({ color: L.skin, roughness: 0.55, sheen: 0.4, sheenRoughness: 0.5, sheenColor: new THREE.Color('#ffd9c4') }),
      shirt: new THREE.MeshPhysicalMaterial({ color: L.shirt, roughness: 0.88, sheen: 1, sheenRoughness: 0.6, sheenColor: new THREE.Color(L.shirt).lerp(new THREE.Color('#ffffff'), 0.5),
        map: L.outfit === 'stripes' ? Tex.stripesShirt() : L.outfit === 'logo' ? Tex.logoShirt(i) : null }),
      pants: new THREE.MeshPhysicalMaterial({ color: L.pants, roughness: 0.9, sheen: 0.8, sheenRoughness: 0.7, sheenColor: new THREE.Color(L.pants).lerp(new THREE.Color('#ffffff'), 0.4), map: L.skirt ? null : Tex.denim() }),
      shoes: mat(L.shoes, 0.6),
      hair: mat(L.hair, 0.65), hat: mat(L.hat, 0.8), sole: mat('#d9d9d9', 0.8), belt: mat('#2b2420', 0.5),
      face: new THREE.MeshStandardMaterial({ map: Tex.face('smile', L.iris), transparent: true, roughness: 0.55, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
    const base = { skin: new THREE.Color(L.skin), shirt: new THREE.Color(L.shirt), pants: new THREE.Color(L.pants), white: new THREE.Color('#ffffff') };

    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.set(1.08 * L.build, 1.08 * L.height, 1.08 * L.build);
    root.add(body);

    // bassin (pantalon)
    const hips = joint(body, 0, HIP_H, 0, 'YXZ');
    part(hips, lathe('pelvis', [[0.001, -0.1], [0.11, -0.09], [0.15, -0.03], [0.155, 0.04], [0.145, 0.12], [0.001, 0.13]]), M.pants, [0, 0, 0], [1.12, 1, 0.78]);
    part(hips, limb(0.152, 0.152, 0.035), M.belt, [0, 0.11, 0], [1.13, 1, 0.79]);

    // buste (haut qui recouvre légèrement le pantalon → raccord propre)
    const spine = joint(hips, 0, 0.06, 0, 'YXZ');
    part(spine, lathe('torso', [[0.001, -0.02], [0.162, 0.0], [0.152, 0.12], [0.158, 0.24], [0.175, 0.36], [0.17, 0.45], [0.13, 0.52], [0.06, 0.56], [0.001, 0.565]]), M.shirt, [0, 0, 0], [1.16, 1, 0.7]);

    // col
    part(spine, new THREE.TorusGeometry(0.062, 0.016, 8, 24), M.shirt, [0, 0.545, 0.005], [1.05, 1, 0.85], [Math.PI / 2, 0, 0]);
    if (L.outfit === 'hoodie') {
      const hood = part(spine, new THREE.SphereGeometry(0.12, 20, 14, 0, Math.PI * 2, Math.PI * 0.35, Math.PI * 0.55), M.shirt, [0, 0.52, -0.075], [1.05, 0.75, 0.8], [-0.5, 0, 0]);
      hood.material = M.shirt;
      part(spine, new THREE.BoxGeometry(0.2, 0.09, 0.02), M.shirt, [0, 0.12, 0.112], [1, 1, 1], [-0.05, 0, 0]); // poche kangourou
    }
    if (L.backpack) {
      part(spine, capsule(0.1, 0.16), mat(['#263238', '#c62828', '#1565c0', '#f9a825'][i % 4], 0.8), [0, 0.3, -0.16], [1.3, 1, 0.55]);
      for (const sx of [-0.09, 0.09]) part(spine, new THREE.TorusGeometry(0.13, 0.012, 6, 16, Math.PI), mat('#1d1d1d', 0.7), [sx, 0.32, -0.02], [1, 1.25, 1.05], [0, Math.PI / 2, 0]);
    }
    const neck = joint(spine, 0, 0.55, 0, 'YXZ');
    part(neck, limb(0.045, 0.052, 0.11), M.skin, [0, 0.11, 0]);
    const head = part(neck, sphere(HEAD_R), M.skin, [0, 0.19, 0.005], [0.9, 1.12, 0.98]);
    // mâchoire légère
    part(head, sphere(HEAD_R * 0.8), M.skin, [0, -HEAD_R * 0.32, HEAD_R * 0.12], [0.95, 0.75, 0.9]);
    const faceGeo = new THREE.SphereGeometry(HEAD_R * 1.004, 36, 28, Math.PI / 2 - 0.95, 1.9, 0.78, 1.62);
    part(head, faceGeo, M.face).castShadow = false;
    part(head, sphere(0.017), M.skin, [0, -0.012, HEAD_R * 0.97], [0.9, 1.3, 1]); // nez
    for (const s of [-1, 1]) part(head, sphere(0.024), M.skin, [s * HEAD_R * 0.95, -0.005, -0.005], [0.45, 1, 0.75]); // oreilles

    if (L.glasses) {
      const fr = mat('#1b1b1b', 0.35);
      for (const sx of [-1, 1]) part(head, new THREE.TorusGeometry(0.026, 0.004, 6, 18), fr, [sx * 0.04, 0.005, HEAD_R * 0.97]);
      part(head, new THREE.CylinderGeometry(0.003, 0.003, 0.03, 5), fr, [0, 0.01, HEAD_R * 1.0], [1, 1, 1], [0, 0, Math.PI / 2]);
    }
    // cheveux / chapeaux
    const hairCap = (sc = 1.06, theta = 1.35, tilt = -0.28) => part(head, new THREE.SphereGeometry(HEAD_R * sc, 28, 16, 0, Math.PI * 2, 0, theta), M.hair, [0, 0.004, -0.008], [1, 1, 1], [tilt, 0, 0]);
    switch (L.style) {
      case 'short': hairCap(1.07, 1.3); part(head, sphere(HEAD_R * 0.85), M.hair, [0.01, 0.075, 0.04], [1.05, 0.38, 0.75], [0.25, 0, -0.15]); break;
      case 'buzz': hairCap(1.025, 1.2); break;
      case 'long':
        hairCap(1.08, 1.5);
        part(head, sphere(HEAD_R * 0.85), M.hair, [-0.01, 0.075, 0.045], [1.08, 0.36, 0.72], [0.3, 0, 0.18]);
        part(head, capsule(0.075, 0.16), M.hair, [0, -0.09, -0.055], [1.3, 1, 0.55]);
        break;
      case 'ponytail':
        hairCap(1.07, 1.42);
        part(head, capsule(0.03, 0.15), M.hair, [0, -0.06, -0.12], [1, 1, 1], [0.45, 0, 0]);
        break;
      case 'bun':
        hairCap(1.07, 1.42);
        part(head, sphere(0.045), M.hair, [0, 0.09, -0.08]);
        break;
      case 'afro':
        part(head, sphere(HEAD_R * 1.28), M.hair, [0, 0.04, -0.035], [1.05, 0.92, 1]);
        break;
      case 'cap':
        hairCap(1.04, 1.4);
        part(head, new THREE.SphereGeometry(HEAD_R * 1.1, 28, 12, 0, Math.PI * 2, 0, 1.42), M.hat, [0, 0.015, 0], [1, 1, 1], [-0.12, 0, 0]);
        part(head, new THREE.CylinderGeometry(0.095, 0.095, 0.012, 24, 1, false, -Math.PI / 2, Math.PI), M.hat, [0, 0.045, 0.085], [1, 1, 1.15], [0.15, 0, 0]);
        break;
      case 'beanie':
        part(head, new THREE.SphereGeometry(HEAD_R * 1.1, 28, 12, 0, Math.PI * 2, 0, 1.45), M.hat, [0, 0.015, 0], [1, 1.12, 1], [-0.15, 0, 0]);
        part(head, sphere(0.03), mat('#fafafa'), [0, 0.13, -0.01]);
        break;
    }

    // bras : épaule arrondie, bras et avant-bras coniques, main
    const sleeve = L.longSleeves ? M.shirt : M.skin;
    const arm = (side) => {
      const sh = joint(spine, side * 0.205, 0.46, 0, 'XZY');
      part(sh, sphere(0.068), M.shirt, [0, -0.01, 0], [1, 1, 0.95]);
      part(sh, limb(0.064, 0.058, 0.13), M.shirt, [0, -0.005, 0]);
      part(sh, limb(0.052, 0.045, 0.33), sleeve, [0, -0.01, 0]);
      const el = joint(sh, 0, -0.33, 0);
      part(el, sphere(0.046), sleeve);
      part(el, limb(0.045, 0.036, 0.27), sleeve, [0, 0, 0]);
      if (L.longSleeves) part(el, limb(0.034, 0.033, 0.03), M.skin, [0, -0.26, 0]);
      const hand = part(el, capsule(0.028, 0.035), M.skin, [0, -0.3, 0.004], [1.35, 1, 0.62]); // paume
      for (let f = 0; f < 4; f++) { // doigts légèrement repliés
        const fg = part(hand, capsule(0.0085, 0.045 - Math.abs(f - 1.5) * 0.006), M.skin, [(f - 1.5) * 0.0145, -0.06, 0.006], [1, 1, 1], [-0.35, 0, 0]);
        fg.castShadow = false;
      }
      part(hand, capsule(0.01, 0.03), M.skin, [-side * 0.036, -0.01, 0.02], [1, 1, 1], [0.3, 0, side * 0.6]); // pouce
      return { sh, el };
    };
    const aL = arm(-1), aR = arm(1);

    // jambes : cuisse et mollet coniques, genou arrondi, chaussure
    const leg = (side) => {
      const hp = joint(hips, side * 0.088, -0.02, 0, 'XZY');
      part(hp, sphere(0.088), M.pants, [0, -0.01, 0]);
      part(hp, limb(0.088, 0.064, THIGH), M.pants, [0, 0, 0]);
      const kn = joint(hp, 0, -THIGH, 0);
      const bare = L.shorts || L.skirt;
      part(kn, sphere(0.064), bare ? M.skin : M.pants);
      part(kn, limb(0.063, 0.046, SHIN), bare ? M.skin : M.pants, [0, 0, 0]);
      if (L.shorts && !L.skirt) part(hp, limb(0.094, 0.084, 0.26), M.pants, [0, -0.005, 0]);
      for (let l = 0; l < 3; l++) part(kn, new THREE.BoxGeometry(0.05, 0.006, 0.008), mat('#fafafa'), [0, -SHIN - 0.0 + 0.01, 0.075 + l * 0.025], [1, 1, 1], [0.5, 0, 0]).castShadow = false;
      part(kn, capsule(0.05, 0.14), M.shoes, [0, -SHIN - 0.035, 0.045], [1.05, 0.85, 1], [Math.PI / 2, 0, 0]);
      part(kn, new THREE.BoxGeometry(0.1, 0.02, 0.24), M.sole, [0, -SHIN - 0.072, 0.045]);
      return { hp, kn };
    };
    const lL = leg(-1), lR = leg(1);
    if (L.skirt) part(hips, lathe('skirt', [[0.001, 0.08], [0.165, 0.08], [0.19, -0.05], [0.25, -0.32], [0.001, -0.32]]), M.pants, [0, 0, 0], [1.1, 1, 0.85]);

    const ice = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.2, 0.8), new THREE.MeshPhysicalMaterial({
      color: '#cfefff', transparent: true, opacity: 0.4, roughness: 0.05, metalness: 0, clearcoat: 1, depthWrite: false,
    }));
    ice.position.y = 1.1; ice.visible = false;
    root.add(ice);

    return { root, body, hips, spine, neck, head, shL: aL.sh, elL: aL.el, shR: aR.sh, elR: aR.el, hipL: lL.hp, knL: lL.kn, hipR: lR.hp, knR: lR.kn, ice, M, base, look: L, faceKind: 'smile' };
  }

  const tmp = new THREE.Color();
  function apply(c, p) {
    c.root.position.set(p.x, p.y, p.z);
    c.root.rotation.y = p.facing;
    c.hips.position.set(p.hipX || 0, HIP_H + p.hipY, 0);
    c.hips.rotation.set(p.bodyX, p.bodyY, p.bodyZ);
    c.spine.rotation.set(p.spineX, p.spineY, p.spineZ);
    c.neck.rotation.set(p.headX, p.headY, p.headZ);
    c.shL.rotation.set(p.shLx, 0, p.shLz); c.elL.rotation.x = p.elL;
    c.shR.rotation.set(p.shRx, 0, p.shRz); c.elR.rotation.x = p.elR;
    c.hipL.rotation.set(p.hipLx, 0, p.hipLz); c.knL.rotation.x = p.knL;
    c.hipR.rotation.set(p.hipRx, 0, p.hipRz); c.knR.rotation.x = p.knR;
    if (c.faceKind !== p.face) { c.faceKind = p.face; c.M.face.map = Tex.face(p.face, c.look.iris); c.M.face.needsUpdate = true; }
    const amt = p.tintAmt || 0;
    if (amt > 0) tmp.set(p.tint || '#4fc3f7');
    c.M.skin.color.copy(c.base.skin); if (amt) c.M.skin.color.lerp(tmp, amt);
    c.M.shirt.color.copy(c.base.shirt); if (amt) c.M.shirt.color.lerp(tmp, amt * 0.5);
    c.M.pants.color.copy(c.base.pants); if (amt) c.M.pants.color.lerp(tmp, amt * 0.5);
    c.M.face.color.copy(c.base.white); if (amt) c.M.face.color.lerp(tmp, amt * 0.6);
    c.ice.visible = p.ice > 0.01;
    if (c.ice.visible) { const s = 0.3 + 0.7 * p.ice; c.ice.scale.set(s, s, s); c.ice.position.y = 1.1 * s; }
  }

  // hauteur du bassin quand le personnage est couché sur le côté, ou à genoux
  const LIE_Y = 0.17 - HIP_H;
  const KNEEL_Y = -(SHIN + 0.04);
  return { build, apply, look, HIP_H, LIE_Y, KNEEL_Y };
})();
