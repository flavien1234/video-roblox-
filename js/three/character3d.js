// Personnage 3D humanoïde (style cartoon réaliste) articulé :
// bassin, buste, cou/tête, épaules, coudes, hanches, genoux. Il regarde vers +z, pieds à y = 0.
const Char3D = (() => {
  const SKINS = ['#f1c27d', '#8d5524', '#ffdbac', '#c68642', '#e0ac69', '#5c3a21', '#f5d0b5', '#a0663a', '#ffcd94', '#d49a6a'];
  const SHIRTS = ['#c62828', '#1565c0', '#2e7d32', '#6a1b9a', '#ef6c00', '#00838f', '#ad1457', '#4e342e', '#f9a825', '#283593'];
  const PANTS = ['#1a237e', '#3e3e3e', '#2f4f6f', '#4e3b2a', '#263238', '#5d6d7e', '#212121', '#6d5d4b', '#37474f', '#0d47a1'];
  const HAIRS = ['#2b1a10', '#0e0e0e', '#c68e3a', '#7a2e12', '#4a2c17', '#e3c16f', '#151515', '#5b3a22', '#3b2314', '#a0522d'];
  const STYLES = ['short', 'long', 'afro', 'cap', 'ponytail', 'buzz', 'bun', 'short', 'beanie', 'long'];
  const IRIS = ['#5d3a1a', '#2e6da4', '#3e2a14', '#4f7f3a', '#5d3a1a', '#2b1a10', '#6b8fb8', '#5d3a1a', '#3e2a14', '#4f7f3a'];

  function look(i) {
    const n = SKINS.length;
    return {
      skin: SKINS[i % n], shirt: SHIRTS[(i * 3) % n], pants: PANTS[(i * 7 + 1) % n],
      hair: HAIRS[(i * 3 + 1) % n], style: STYLES[i % n], iris: IRIS[i % n],
      longSleeves: i % 3 === 1, shorts: i % 4 === 2, shoes: ['#f5f5f5', '#212121', '#6d4c41', '#c62828'][i % 4],
      hat: SHIRTS[(i + 5) % n],
    };
  }

  const G = {};
  const capsule = (r, l) => G[`c${r}|${l}`] || (G[`c${r}|${l}`] = new THREE.CapsuleGeometry(r, l, 6, 14));
  const sphere = (r) => G[`s${r}`] || (G[`s${r}`] = new THREE.SphereGeometry(r, 24, 16));
  function mat(color, rough = 0.75, extra = {}) {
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

  const HIP_H = 0.955;
  const HEAD_R = 0.14;

  function build(i) {
    const L = look(i);
    const M = {
      skin: mat(L.skin, 0.6), shirt: mat(L.shirt, 0.85), pants: mat(L.pants, 0.9), shoes: mat(L.shoes, 0.55),
      hair: mat(L.hair, 0.7), hat: mat(L.hat, 0.8), sole: mat('#e0e0e0', 0.8),
      face: new THREE.MeshStandardMaterial({ map: Tex.face('smile', L.iris), transparent: true, roughness: 0.5, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }),
    };
    const base = { skin: new THREE.Color(L.skin), shirt: new THREE.Color(L.shirt), pants: new THREE.Color(L.pants), white: new THREE.Color('#ffffff') };

    const root = new THREE.Group();
    const body = new THREE.Group();
    body.scale.setScalar(1.1);
    root.add(body);
    const hips = joint(body, 0, HIP_H, 0, 'YXZ');
    part(hips, capsule(0.125, 0.16), M.pants, [0, 0, 0], [1, 1, 0.78], [0, 0, Math.PI / 2]);
    // ceinture
    part(hips, new THREE.CylinderGeometry(0.17, 0.17, 0.04, 20), mat('#3e2723', 0.5), [0, 0.07, 0], [1.1, 1, 0.75]);

    const spine = joint(hips, 0, 0.06, 0, 'YXZ');
    part(spine, capsule(0.165, 0.24), M.shirt, [0, 0.22, 0], [1.12, 1, 0.74]);
    part(spine, capsule(0.11, 0.26), M.shirt, [0, 0.43, 0], [1, 1, 0.9], [0, 0, Math.PI / 2]);

    const neck = joint(spine, 0, 0.54, 0, 'YXZ');
    part(neck, new THREE.CylinderGeometry(0.048, 0.055, 0.12, 12), M.skin, [0, 0.04, 0]);
    const head = part(neck, sphere(HEAD_R), M.skin, [0, 0.21, 0], [0.93, 1.06, 1]);
    // visage (calotte sphérique transparente)
    const faceGeo = new THREE.SphereGeometry(HEAD_R * 1.003, 32, 24, Math.PI / 2 - 0.95, 1.9, 0.78, 1.62);
    part(head, faceGeo, M.face).castShadow = false;
    part(head, sphere(0.022), M.skin, [0, -0.01, HEAD_R * 0.98], [1, 1.2, 1]); // nez
    for (const s of [-1, 1]) part(head, sphere(0.03), M.skin, [s * HEAD_R * 0.97, 0, 0], [0.5, 1, 0.8]); // oreilles

    // cheveux / chapeaux
    const hairCap = (sc = 1.06, theta = 1.35) => part(head, new THREE.SphereGeometry(HEAD_R * sc, 24, 16, 0, Math.PI * 2, 0, theta), M.hair, [0, 0.005, -0.01], [1, 1, 1], [-0.25, 0, 0]);
    switch (L.style) {
      case 'short': hairCap(); break;
      case 'buzz': hairCap(1.02, 1.2); break;
      case 'long':
        hairCap(1.07, 1.45);
        part(head, capsule(0.1, 0.18), M.hair, [0, -0.1, -0.06], [1.15, 1, 0.6]);
        break;
      case 'ponytail':
        hairCap(1.06, 1.4);
        part(head, capsule(0.04, 0.16), M.hair, [0, -0.06, -0.14], [1, 1, 1], [0.4, 0, 0]);
        break;
      case 'bun':
        hairCap(1.06, 1.4);
        part(head, sphere(0.06), M.hair, [0, 0.1, -0.09]);
        break;
      case 'afro':
        part(head, sphere(HEAD_R * 1.3), M.hair, [0, 0.05, -0.04], [1.05, 0.95, 1]);
        break;
      case 'cap':
        hairCap(1.04, 1.4);
        part(head, new THREE.SphereGeometry(HEAD_R * 1.1, 24, 12, 0, Math.PI * 2, 0, 1.4), M.hat, [0, 0.02, 0], [1, 1, 1], [-0.12, 0, 0]);
        part(head, new THREE.CylinderGeometry(0.11, 0.11, 0.015, 20, 1, false, -Math.PI / 2, Math.PI), M.hat, [0, 0.055, 0.1], [1, 1, 1.1], [0.15, 0, 0]);
        break;
      case 'beanie':
        part(head, new THREE.SphereGeometry(HEAD_R * 1.1, 24, 12, 0, Math.PI * 2, 0, 1.45), M.hat, [0, 0.02, 0], [1, 1.12, 1], [-0.15, 0, 0]);
        part(head, sphere(0.035), mat('#fafafa'), [0, 0.15, -0.01]);
        break;
    }

    // bras
    const arm = (side) => {
      const sh = joint(spine, side * 0.23, 0.45, 0, 'XZY');
      part(sh, sphere(0.085), M.shirt, [0, -0.01, 0]);
      part(sh, capsule(0.066, 0.18), L.longSleeves ? M.shirt : M.skin, [0, -0.15, 0]);
      part(sh, capsule(0.076, 0.07), M.shirt, [0, -0.06, 0]);
      const el = joint(sh, 0, -0.29, 0);
      part(el, capsule(0.058, 0.18), L.longSleeves ? M.shirt : M.skin, [0, -0.12, 0]);
      const hand = part(el, sphere(0.062), M.skin, [0, -0.29, 0.005], [0.78, 1.15, 0.55]);
      part(hand, sphere(0.022), M.skin, [-side * 0.04, 0.02, 0.03], [1, 1.6, 1]); // pouce
      return { sh, el };
    };
    const aL = arm(-1), aR = arm(1);
    // jambes
    const leg = (side) => {
      const hp = joint(hips, side * 0.1, -0.03, 0, 'XZY');
      part(hp, capsule(0.1, 0.28), M.pants, [0, -0.21, 0]);
      const kn = joint(hp, 0, -0.44, 0);
      part(kn, capsule(0.078, 0.28), L.shorts ? M.skin : M.pants, [0, -0.2, 0]);
      if (L.shorts) part(hp, capsule(0.106, 0.12), M.pants, [0, -0.16, 0]);
      part(kn, capsule(0.064, 0.14), M.shoes, [0, -0.43, 0.05], [1.05, 1, 1], [Math.PI / 2, 0, 0]);
      part(kn, new THREE.BoxGeometry(0.12, 0.025, 0.25), M.sole, [0, -0.475, 0.05]);
      return { hp, kn };
    };
    const lL = leg(-1), lR = leg(1);

    const ice = new THREE.Mesh(new THREE.BoxGeometry(1.05, 2.2, 0.85), new THREE.MeshPhysicalMaterial({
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
  const LIE_Y = 0.2 - HIP_H;
  const KNEEL_Y = -0.47;
  return { build, apply, look, HIP_H, LIE_Y, KNEEL_Y };
})();
