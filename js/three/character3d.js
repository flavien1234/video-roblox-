// Personnage 3D "en blocs" articulé : bassin, buste, tête, épaules, coudes, hanches, genoux.
// Il regarde vers +z. Les pieds sont à y = 0.
const Char3D = (() => {
  const SHIRTS = ['#e53935', '#1e88e5', '#43a047', '#8e24aa', '#fb8c00', '#00acc1', '#f06292', '#6d4c41', '#fdd835', '#3949ab'];
  const PANTS = ['#1a237e', '#263238', '#2e7d32', '#3e2723', '#424242', '#0d47a1', '#4a148c', '#37474f', '#5d4037', '#212121'];
  const HAIRS = ['#3e2723', '#212121', '#ffb300', '#d84315', '#5d4037', null, '#212121', '#8d6e63', '#ffe082', '#4e342e'];
  const HATS = [null, 'cap', null, null, 'cap', 'beanie', null, 'crown', null, 'cap'];

  function look(i) {
    const n = SHIRTS.length;
    return {
      shirt: SHIRTS[i % n], pants: PANTS[(i * 3 + 1) % n], hair: HAIRS[(i * 7 + 2) % n],
      hat: HATS[i % n], hatColor: SHIRTS[(i + 4) % n],
    };
  }

  const geoCache = {};
  function geo(w, h, d) {
    const k = `${w}|${h}|${d}`;
    if (!geoCache[k]) geoCache[k] = new THREE.BoxGeometry(w, h, d);
    return geoCache[k];
  }
  function mat(color, rough = 0.65) {
    return new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: 0.02 });
  }
  function box(parent, w, h, d, material, x, y, z) {
    const m = new THREE.Mesh(geo(w, h, d), material);
    m.position.set(x || 0, y || 0, z || 0);
    m.castShadow = true; m.receiveShadow = true;
    parent.add(m);
    return m;
  }
  function joint(parent, x, y, z) {
    const o = new THREE.Object3D();
    o.position.set(x, y, z);
    parent.add(o);
    return o;
  }

  const HIP_H = 0.86;

  function build(i) {
    const L = look(i);
    const M = {
      skin: mat(Tex.SKIN, 0.55), shirt: mat(L.shirt), pants: mat(L.pants), shoes: mat('#2b2b2b', 0.8),
      hair: mat(L.hair || '#000'), hat: mat(L.hatColor),
      face: new THREE.MeshStandardMaterial({ map: Tex.face('smile'), roughness: 0.55 }),
    };
    const base = { skin: new THREE.Color(Tex.SKIN), shirt: new THREE.Color(L.shirt), pants: new THREE.Color(L.pants), white: new THREE.Color('#ffffff') };

    const root = new THREE.Group();
    const hips = joint(root, 0, HIP_H, 0);
    hips.rotation.order = 'YXZ';
    box(hips, 0.78, 0.2, 0.42, M.pants, 0, 0, 0);
    // buste
    const spine = joint(hips, 0, 0.08, 0);
    spine.rotation.order = 'YXZ';
    box(spine, 0.82, 0.78, 0.44, M.shirt, 0, 0.4, 0);
    // tête
    const neck = joint(spine, 0, 0.8, 0);
    neck.rotation.order = 'YXZ';
    box(neck, 0.26, 0.12, 0.26, M.skin, 0, 0.04, 0);
    const head = new THREE.Mesh(geo(0.58, 0.56, 0.56), [M.skin, M.skin, M.skin, M.skin, M.face, M.skin]);
    head.position.set(0, 0.36, 0); head.castShadow = true; head.receiveShadow = true;
    neck.add(head);
    if (L.hair && L.hat !== 'beanie') {
      box(neck, 0.62, 0.14, 0.6, M.hair, 0, 0.66, 0);
      box(neck, 0.62, 0.34, 0.12, M.hair, 0, 0.5, -0.26);
    }
    if (L.hat === 'cap') {
      box(neck, 0.64, 0.17, 0.62, M.hat, 0, 0.7, 0);
      box(neck, 0.52, 0.05, 0.3, M.hat, 0, 0.63, 0.42);
    } else if (L.hat === 'beanie') {
      box(neck, 0.64, 0.3, 0.62, M.hat, 0, 0.7, 0);
      box(neck, 0.14, 0.14, 0.14, mat('#ffffff'), 0, 0.9, 0);
    } else if (L.hat === 'crown') {
      const gold = new THREE.MeshStandardMaterial({ color: '#ffd600', metalness: 0.6, roughness: 0.3 });
      box(neck, 0.6, 0.1, 0.6, gold, 0, 0.72, 0);
      for (const [x, z] of [[-0.25, -0.25], [0.25, -0.25], [-0.25, 0.25], [0.25, 0.25]]) box(neck, 0.1, 0.18, 0.1, gold, x, 0.84, z);
    }
    // bras : épaule -> coude -> main
    const arm = (side) => {
      const sh = joint(spine, side * 0.55, 0.72, 0);
      sh.rotation.order = 'XZY';
      box(sh, 0.28, 0.42, 0.3, M.shirt, 0, -0.17, 0);
      const el = joint(sh, 0, -0.38, 0);
      box(el, 0.26, 0.34, 0.28, M.skin, 0, -0.15, 0);
      box(el, 0.27, 0.12, 0.29, M.skin, 0, -0.37, 0.01);
      return { sh, el };
    };
    const aL = arm(-1), aR = arm(1);
    // jambes : hanche -> genou -> pied
    const leg = (side) => {
      const hp = joint(hips, side * 0.2, -0.02, 0);
      hp.rotation.order = 'XZY';
      box(hp, 0.37, 0.42, 0.4, M.pants, 0, -0.2, 0);
      const kn = joint(hp, 0, -0.41, 0);
      box(kn, 0.35, 0.34, 0.38, M.pants, 0, -0.16, 0);
      box(kn, 0.37, 0.1, 0.48, M.shoes, 0, -0.37, 0.05);
      return { hp, kn };
    };
    const lL = leg(-1), lR = leg(1);

    // bloc de glace
    const ice = new THREE.Mesh(geo(1.5, 2.35, 1.1), new THREE.MeshStandardMaterial({
      color: '#bfe9ff', transparent: true, opacity: 0.45, roughness: 0.05, metalness: 0.1, depthWrite: false,
    }));
    ice.position.y = 1.15; ice.visible = false;
    root.add(ice);

    return { root, hips, spine, neck, head, shL: aL.sh, elL: aL.el, shR: aR.sh, elR: aR.el, hipL: lL.hp, knL: lL.kn, hipR: lR.hp, knR: lR.kn, ice, M, base, faceKind: 'smile' };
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
    if (c.faceKind !== p.face) { c.faceKind = p.face; c.M.face.map = Tex.face(p.face); c.M.face.needsUpdate = true; }
    const amt = p.tintAmt || 0;
    if (amt > 0) tmp.set(p.tint || '#4fc3f7');
    c.M.skin.color.copy(c.base.skin); if (amt) c.M.skin.color.lerp(tmp, amt);
    c.M.shirt.color.copy(c.base.shirt); if (amt) c.M.shirt.color.lerp(tmp, amt * 0.6);
    c.M.pants.color.copy(c.base.pants); if (amt) c.M.pants.color.lerp(tmp, amt * 0.6);
    c.M.face.color.copy(c.base.white); if (amt) c.M.face.color.lerp(tmp, amt);
    c.ice.visible = p.ice > 0.01;
    if (c.ice.visible) { const s = 0.3 + 0.7 * p.ice; c.ice.scale.set(s, s, s); c.ice.position.y = 1.15 * s; }
  }

  return { build, apply, look, HIP_H };
})();
