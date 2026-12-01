// Animations des personnages : chaque action renvoie la pose (angles des articulations)
// en fonction du temps. Sans état → on peut aller à n'importe quel instant.
const Poses = (() => {
  const { rnd, clamp, lerp, ease, easeOut } = World;
  const PI = Math.PI;
  const S = Math.sin, C = Math.cos;
  const BEAT = 118 / 60; // tempo de la musique
  const WALK_SPEED = 1.35;

  function base(b) {
    return {
      x: b.x, y: 0, z: b.z, facing: b.facing,
      hipX: 0, hipY: 0, bodyX: 0, bodyY: 0, bodyZ: 0,
      spineX: 0, spineY: 0, spineZ: 0, headX: 0, headY: 0, headZ: 0,
      shLx: 0, shLz: -0.08, shRx: 0, shRz: 0.08, elL: -0.12, elR: -0.12,
      hipLx: 0, hipLz: 0, hipRx: 0, hipRz: 0, knL: 0.04, knR: 0.04,
      face: 'smile', tint: null, tintAmt: 0, ice: 0, mark: null, sweat: false, zzz: false, dust: -1,
    };
  }
  const NUMERIC = ['x', 'y', 'z', 'facing', 'hipX', 'hipY', 'bodyX', 'bodyY', 'bodyZ', 'spineX', 'spineY', 'spineZ', 'headX', 'headY', 'headZ',
    'shLx', 'shLz', 'shRx', 'shRz', 'elL', 'elR', 'hipLx', 'hipLz', 'hipRx', 'hipRz', 'knL', 'knR'];

  const blinkFace = (t, ph, face = 'smile') => (((t + ph) % 3.7) < 0.12 ? 'blink' : face);

  // ---------- actions ----------
  const A = {};

  A.idle = (p, i, t, ph) => {
    const br = S(t * 1.6 + ph);
    p.spineX = 0.02 * br; p.headX = 0.04 * S(t * 0.5 + ph) - 0.02 * br;
    p.headY = 0.35 * S(t * 0.33 + ph) * S(t * 0.17 + ph * 2);
    p.shLz = -0.1 - 0.025 * br; p.shRz = 0.1 + 0.025 * br;
    p.shLx = 0.05 * S(t * 0.7 + ph); p.shRx = -0.05 * S(t * 0.7 + ph);
    // transfert du poids d'une jambe à l'autre
    const w = S(t * 0.35 + ph);
    p.bodyZ = 0.035 * w; p.hipX = 0.04 * w; p.spineZ = -0.03 * w;
    p.knL = 0.05 + 0.12 * Math.max(0, -w); p.knR = 0.05 + 0.12 * Math.max(0, w);
    p.hipY = -0.01 * Math.abs(w);
    p.face = blinkFace(t, ph);
  };

  A.talk = (p, i, t, ph) => {
    A.idle(p, i, t, ph);
    p.facing += (i % 2 ? -0.5 : 0.5);
    const speaking = S(t * 0.9 + ph) > -0.2;
    if (speaking) {
      p.shRx = -0.5 - 0.35 * S(t * 3 + ph); p.elR = -1.1 + 0.35 * S(t * 4.3 + ph); p.shRz = 0.2;
      p.shLx = -0.25 - 0.2 * S(t * 2.4 + ph); p.elL = -0.9;
      p.face = S(t * 14 + ph) > 0 ? 'talk' : 'smile';
      p.headX = 0.06 * S(t * 5 + ph);
    } else {
      p.face = blinkFace(t, ph, 'smile');
      p.headZ = 0.12;
    }
  };

  A.walk = (p, i, t, ph, b) => {
    const dir = i % 2 ? -1 : 1;
    const speed = 1.35;
    const span = 16;
    if (b.cine) { // marche droit devant, de dos, la caméra suit
      p.x = b.x + 0.12 * S(t * 0.5 + ph);
      p.z = b.z - WALK_SPEED * t;
      p.facing = PI + 0.05 * S(t * 0.4 + ph);
    } else {
      p.x = ((b.x + dir * speed * t + 8) % span + span) % span - 8;
      p.z = b.z * 1.2;
      p.facing = dir * PI / 2;
    }
    const f = 0.92, ph2 = 2 * PI * f * t + ph;
    const s = S(ph2), c = C(ph2);
    p.hipLx = -0.5 * s; p.hipRx = 0.5 * s;
    p.knL = 0.08 + 0.75 * Math.max(0, c) ** 1.4; p.knR = 0.08 + 0.75 * Math.max(0, -c) ** 1.4;
    p.shLx = 0.42 * s; p.shRx = -0.42 * s;
    p.elL = -0.25 - 0.35 * Math.max(0, -s); p.elR = -0.25 - 0.35 * Math.max(0, s);
    p.shLz = -0.1; p.shRz = 0.1;
    p.hipY = -0.035 + 0.035 * C(2 * ph2);
    p.spineY = 0.12 * s; p.bodyY = -0.08 * s; p.bodyZ = 0.03 * s;
    p.spineX = 0.05; p.headY = -0.1 * s + (i % 3 === 0 ? -dir * 0.5 * Math.max(0, S(t * 0.6 + ph)) : 0);
    p.face = blinkFace(t, ph);
  };

  function run(p, t, ph, f, amp) {
    const ph2 = 2 * PI * f * t + ph;
    const s = S(ph2), c = C(ph2);
    p.hipLx = -amp * s; p.hipRx = amp * s;
    p.knL = 0.25 + 1.3 * Math.max(0, c); p.knR = 0.25 + 1.3 * Math.max(0, -c);
    p.shLx = 0.9 * s; p.shRx = -0.9 * s; p.elL = -1.45; p.elR = -1.45;
    p.spineX = 0.22; p.headX = -0.12;
    p.hipY = -0.06 + 0.07 * Math.abs(C(ph2));
    p.spineY = 0.15 * s; p.bodyY = -0.1 * s;
    return ph2;
  }

  A.panic = (p, i, t, ph, b) => {
    const w1 = 0.7 + rnd(i) * 0.3, w2 = 1.2 + rnd(i + 5) * 0.4;
    p.x = b.x + 2.0 * S(w1 * t + ph);
    p.z = b.z + 1.1 * S(w2 * t + ph * 2);
    const vx = 2.0 * w1 * C(w1 * t + ph), vz = 1.1 * w2 * C(w2 * t + ph * 2);
    p.facing = Math.atan2(vx, vz);
    const ph2 = run(p, t, ph, 1.7, 0.8);
    if (i % 2) { // bras en l'air
      p.shLz = -2.6 + 0.4 * S(ph2 * 2); p.shRz = 2.6 + 0.4 * S(ph2 * 2 + 1); p.shLx = 0; p.shRx = 0; p.elL = -0.4; p.elR = -0.4;
      p.headY = 0.5 * S(t * 5 + ph);
    }
    p.face = 'scared'; p.sweat = true;
  };

  A.surprise = (p, i, t, ph) => {
    A.idle(p, i, t, ph);
    const delay = rnd(i + 3) * 0.12;
    const tt = Math.max(0, t - delay);
    const k = easeOut(clamp(tt / 0.18, 0, 1));
    const hop = clamp(tt / 0.42, 0, 1);
    p.y = 0.2 * S(PI * hop);
    p.knL = p.knR = 0.1 + 0.35 * S(PI * clamp((tt - 0.3) / 0.3, 0, 1));
    p.hipY = -0.08 * S(PI * clamp((tt - 0.3) / 0.3, 0, 1));
    p.z -= 0.3 * easeOut(clamp(tt / 0.5, 0, 1));
    p.shLz = -1.2 * k; p.shRz = 1.2 * k; p.shLx = p.shRx = -0.7 * k; p.elL = p.elR = -1.7 * k;
    p.spineX = -0.15 * k; p.headX = -0.12 * k;
    if (tt > 0.5) { p.x += 0.012 * S(t * 45); p.headY = 0.25 * S(t * 1.5 + ph); }
    p.face = 'surprise';
    p.mark = t < 1.8 ? '!' : null;
  };

  A.lookup = (p, i, t, ph) => {
    A.idle(p, i, t, ph);
    p.headX = -0.55; p.headY = 0.3 * S(t * 0.6 + ph); p.spineX = -0.1;
    if (i % 2) { p.shRx = -2.5; p.elR = -0.05; p.shRz = 0.25; } // montre du doigt
    else { p.shRx = -2.1; p.elR = -1.9; p.shRz = -0.35; } // main en visière
    p.face = 'surprise';
    p.mark = i % 3 === 0 ? '?' : null;
  };

  A.point = (p, i, t, ph) => {
    A.idle(p, i, t, ph);
    p.facing += (i % 2 ? 0.3 : -0.3);
    p.shRx = -1.6 - 0.15 * S(t * 2 + ph); p.elR = -0.05; p.shRz = -0.1; p.spineY = 0.2; p.headX = -0.2;
    p.face = S(t * 12 + ph) > 0 ? 'talk' : 'surprise';
  };

  A.choke = (p, i, t, ph, b, dur) => {
    const k = clamp(t / (dur * 0.85), 0, 1);
    p.shLx = -1.25; p.shLz = 0.6; p.elL = -1.95;
    p.shRx = -1.25; p.shRz = -0.6; p.elR = -1.95;
    p.spineX = 0.12 + 0.3 * k + 0.04 * S(t * 3 + ph);
    p.headX = 0.12 + 0.15 * S(t * 2.6 + ph); p.headY = 0.2 * S(t * 1.7 + ph);
    p.x += 0.18 * S(t * 1.1 + ph) + 0.02 * S(t * 37 + ph);
    p.facing += 0.35 * S(t * 0.7 + ph);
    p.knL = 0.15 + 0.1 * S(t * 2 + ph); p.knR = 0.15 - 0.1 * S(t * 2 + ph);
    // tombe à genoux à la fin
    const kk = ease(clamp((k - 0.62) / 0.3, 0, 1));
    if (kk > 0) {
      p.hipY = lerp(p.hipY, Char3D.KNEEL_Y, kk);
      p.knL = lerp(p.knL, 1.55, kk); p.knR = lerp(p.knR, 1.55, kk);
      p.hipLx = lerp(0, -0.05, kk); p.hipRx = lerp(0, -0.05, kk);
    }
    p.face = 'choke';
    p.tint = '#5c6bc0'; p.tintAmt = 0.1 + 0.5 * k;
  };

  A.float = (p, i, t, ph) => {
    const st = Math.max(0, t - i * 0.15);
    p.y = 0.45 * st + 0.04 * st * st + 0.1 * S(st * 2 + ph);
    p.bodyX = (i % 2 ? 1 : -1) * 0.22 * st + 0.2 * S(st * 0.8 + ph);
    p.bodyZ = 0.5 * S(st * 0.6 + ph);
    p.shLz = -1.2 - 0.5 * S(t * 2 + ph); p.shRz = 1.2 + 0.5 * S(t * 2 + ph + 1);
    p.shLx = -0.4 * S(t * 1.5 + ph); p.shRx = 0.4 * S(t * 1.5 + ph);
    p.elL = -0.5 + 0.3 * S(t * 2.2 + ph); p.elR = -0.5 + 0.3 * S(t * 2.4 + ph);
    p.hipLx = 0.4 * S(t * 1.8 + ph); p.hipRx = -0.4 * S(t * 1.8 + ph);
    p.knL = 0.5 + 0.3 * S(t * 2 + ph); p.knR = 0.5 - 0.3 * S(t * 2 + ph);
    p.hipLz = -0.15; p.hipRz = 0.15;
    p.headY = 0.4 * S(t + ph);
    p.face = i % 2 ? 'scared' : 'happy';
  };

  A.flyaway = (p, i, t, ph) => {
    const st = Math.max(0, t - 0.35 - i * 0.12);
    if (st <= 0) { // résiste au vent
      A.idle(p, i, t, ph);
      p.spineX = -0.35; p.shLx = 0.9; p.shRx = 0.9; p.knL = 0.3; p.hipRx = -0.4; p.face = 'scared';
      return;
    }
    p.x += 5 * st + 4 * st * st;
    p.y = Math.min(4, 3.2 * st);
    p.z += 0.8 * st * (rnd(i) - 0.5);
    p.bodyZ = -st * 5.5; p.bodyX = st * 1.8 * (i % 2 ? 1 : -1);
    p.shLz = -2.2 + 0.4 * S(t * 12 + ph); p.shRz = 2.2 + 0.4 * S(t * 13 + ph);
    p.elL = -0.3; p.elR = -0.3;
    p.hipLz = -0.5; p.hipRz = 0.5; p.knL = 0.3 + 0.3 * S(t * 10 + ph); p.knR = 0.3 + 0.3 * S(t * 11 + ph);
    p.face = 'scared';
  };

  function lying(p, i, side) {
    p.bodyZ = side * PI / 2; p.hipY = Char3D.LIE_Y; p.bodyY = 0;
    p.shLz = -1.3; p.shRz = 0.9; p.elL = -0.4; p.elR = -0.9; p.shRx = -1.2; p.shLx = -0.5;
    p.hipLz = -0.25; p.hipRz = 0.1; p.knR = 0.7; p.hipRx = -0.4;
    p.headZ = side * 0.15;
  }

  A.fall = (p, i, t, ph) => {
    const T = 0.9 + i * 0.17;
    const side = i % 2 ? 1 : -1;
    if (t < T) {
      const k = t / T;
      p.y = 13 * (1 - k * k);
      p.bodyX = t * 2.5 * side; p.bodyZ = t * 1.5;
      p.shLz = -2.4 + 0.5 * S(t * 15 + ph); p.shRz = 2.4 + 0.5 * S(t * 14 + ph);
      p.hipLx = 0.6 * S(t * 12 + ph); p.hipRx = -0.6 * S(t * 12 + ph); p.knL = p.knR = 0.6;
      p.face = 'scared';
    } else {
      const d = t - T;
      lying(p, i, side);
      p.hipY += 0.45 * Math.abs(S(d * 9)) * Math.exp(-d * 6);
      p.face = 'ko';
      p.dust = d;
    }
  };

  A.ko = (p, i, t, ph) => {
    lying(p, i, i % 2 ? 1 : -1);
    p.face = 'ko';
    if (S(t * 0.8 + ph) > 0.97) p.knR += 0.2 * S(t * 30);
  };

  A.sleep = (p, i, t, ph) => {
    lying(p, i, i % 2 ? 1 : -1);
    p.shLz = -0.3; p.elL = -1.2; p.shRz = 0.4; p.elR = -1.3; p.knR = 0.9; p.knL = 0.5;
    p.spineX = 0.03 * S(t * 1.2 + ph);
    p.face = 'sleep'; p.zzz = true;
  };

  A.jump = (p, i, t) => {
    const P = 1.45;
    const c = ((t + 0.4 + i * 0.02) % P) / P;
    if (c < 0.25) { // prise d'élan
      const d = ease(c / 0.25);
      p.hipY = -0.3 * d; p.knL = p.knR = 1.1 * d; p.hipLx = p.hipRx = -0.75 * d;
      p.spineX = 0.4 * d; p.shLx = p.shRx = 0.9 * d; p.elL = p.elR = -0.2;
    } else if (c < 0.75) { // en l'air
      const a = (c - 0.25) / 0.5;
      p.y = 1.0 * 4 * a * (1 - a);
      const up = easeOut(clamp(a * 3, 0, 1));
      p.shLx = p.shRx = lerp(0.9, -2.9, up); p.shLz = -0.3; p.shRz = 0.3; p.elL = p.elR = -0.15;
      p.knL = p.knR = 0.7 * S(PI * a); p.hipLx = p.hipRx = -0.4 * S(PI * a);
      p.spineX = lerp(0.4, -0.05, up);
    } else { // réception
      const e = (c - 0.75) / 0.25;
      const s = S(PI * e);
      p.hipY = -0.25 * s; p.knL = p.knR = 0.9 * s; p.hipLx = p.hipRx = -0.6 * s; p.spineX = 0.3 * s;
      p.shLx = p.shRx = lerp(-2.9, 0, ease(e)); p.shLz = -0.3; p.shRz = 0.3;
    }
    p.face = 'happy';
  };

  A.cheer = (p, i, t, ph) => {
    const P = 0.55;
    const c = ((t + rnd(i) * P) % P) / P;
    p.y = 0.28 * S(PI * c);
    p.knL = p.knR = 0.4 * Math.max(0, C(PI * c * 2)) * (c > 0.8 || c < 0.1 ? 1 : 0.3);
    p.shLz = -2.6 + 0.35 * S(t * 9 + ph); p.shRz = 2.6 + 0.35 * S(t * 9 + ph + 1);
    p.elL = -0.3 + 0.3 * S(t * 9 + ph); p.elR = -0.3 + 0.3 * S(t * 9 + ph + 1);
    p.headX = -0.15; p.spineX = -0.08; p.headZ = 0.1 * S(t * 4 + ph);
    p.face = 'happy';
  };

  A.dance = (p, i, t, ph) => {
    const b = t * BEAT * 2 * PI;
    const bounce = (1 + C(b)) / 2;
    p.knL = p.knR = 0.1 + 0.3 * bounce; p.hipY = -0.07 * bounce; p.headX = 0.12 * S(b);
    switch (i % 3) {
      case 0: // bras qui pompent
        p.shLx = -1.0 - 0.9 * Math.max(0, S(b / 2)); p.shRx = -1.0 - 0.9 * Math.max(0, -S(b / 2));
        p.elL = p.elR = -1.3; p.bodyZ = 0.1 * S(b / 2); p.spineZ = -0.08 * S(b / 2);
        p.face = 'cool';
        break;
      case 1: // pas chassés + clap
        p.x += 0.35 * S(b / 4); p.bodyZ = 0.08 * C(b / 4);
        p.shLx = p.shRx = -1.2; p.shLz = 0.2 + 0.25 * Math.abs(S(b)); p.shRz = -0.2 - 0.25 * Math.abs(S(b)); p.elL = p.elR = -0.7;
        p.hipLz = -0.15 * Math.max(0, S(b / 4)); p.hipRz = 0.15 * Math.max(0, -S(b / 4));
        p.face = 'happy';
        break;
      default: { // balancier des bras
        const s = S(b / 2);
        p.shLx = 0.7 * s; p.shRx = 0.7 * s; p.shLz = -0.4 - 0.2 * s; p.shRz = 0.4 - 0.2 * s;
        p.bodyY = -0.35 * s; p.spineY = 0.2 * s; p.hipX = 0.08 * s;
        p.face = 'happy';
      }
    }
  };

  A.freeze = (p, i, t, ph) => {
    const k = clamp(t / 1.4, 0, 1);
    p.shLx = -1.0; p.shLz = 0.85; p.elL = -1.9; p.shRx = -1.0; p.shRz = -0.85; p.elR = -1.9;
    p.spineX = 0.18; p.headX = 0.15; p.knL = p.knR = 0.18; p.hipLz = 0.05; p.hipRz = -0.05;
    const tr = 0.05 * (1 - k) * S(t * 45 + ph);
    p.x += tr * 0.4; p.bodyZ = tr;
    p.face = 'scared';
    p.tint = '#b3e5fc'; p.tintAmt = 0.7 * k; p.ice = k;
  };

  A.hot = (p, i, t, ph) => {
    A.idle(p, i, t * 0.6, ph);
    p.spineX = 0.28; p.headX = 0.2 + 0.1 * S(t * 0.8 + ph);
    const wipe = S(t * 0.5 + ph) > 0.6;
    if (wipe) { p.shRx = -2.4; p.shRz = -0.6; p.elR = -1.5 + 0.3 * S(t * 6); p.headX = -0.1; }
    else { p.shRx = -1.9; p.shRz = -0.3; p.elR = -1.7 + 0.45 * S(t * 15 + ph); }
    p.shLx = 0.1 * S(t + ph); p.shLz = -0.05;
    p.knL = 0.2; p.knR = 0.1 + 0.15 * S(t + ph);
    p.face = 'hot'; p.tint = '#ff3d00'; p.tintAmt = 0.22 + 0.06 * S(t * 3 + ph); p.sweat = true;
  };

  A.cool = (p, i, t, ph) => {
    A.idle(p, i, t, ph);
    p.shLx = -0.95; p.shLz = 0.75; p.elL = -1.9; p.shRx = -0.85; p.shRz = -0.75; p.elR = -1.95;
    p.headX = 0.08 * S(t * BEAT * PI); p.bodyZ = 0.06; p.hipX = 0.06; p.knR = 0.3; p.hipRz = 0.12;
    p.face = 'cool';
  };

  // ---------- placement ----------
  const CINE_POS = [[-1.5, -0.4], [1.35, 1.7], [-0.25, -2.3], [2.4, -1.1], [-2.6, 0.9], [0.75, -3.6], [-1.25, -4.4], [1.9, -4.0], [-2.1, -2.9], [0.2, 0.5]];
  function layout(n, scene, cine) {
    const fire = (scene.fx || []).some((f) => f === 'fire' || f === 'fire_out');
    const out = [];
    if (fire) {
      for (let i = 0; i < n; i++) {
        const a = PI * (1.12 + 0.76 * (n === 1 ? 0.5 : i / (n - 1)));
        const x = 2.3 * C(a), z = 0.3 + 1.6 * S(a);
        out.push({ x, z, facing: Math.atan2(-x, 0.3 - z + 2) });
      }
      return out;
    }
    if (cine) {
      for (let i = 0; i < n; i++) {
        const [x, z] = CINE_POS[i % CINE_POS.length];
        out.push({ x: (x + (rnd(i + 11) - 0.5) * 0.2) * 1.15, z: z - 2.6, facing: -x * 0.08 + (rnd(i + 7) - 0.5) * 0.3, cine: true });
      }
      return out;
    }
    const front = Math.ceil(n / 2), back = n - front;
    for (let i = 0; i < n; i++) {
      const isFront = i % 2 === 0;
      const j = Math.floor(i / 2), m = isFront ? front : back;
      const x = (j - (m - 1) / 2) * 1.55 + (isFront ? 0 : (m < front ? 0 : 0.78)) + (rnd(i + 11) - 0.5) * 0.25;
      const z = isFront ? 1.0 + (rnd(i) - 0.5) * 0.3 : -0.8 + (rnd(i + 2) - 0.5) * 0.4;
      out.push({ x, z, facing: -x * 0.07 + (rnd(i + 7) - 0.5) * 0.4 });
    }
    return out;
  }

  // en mode cinéma : calmes = de dos ; réactions = se retournent vers la caméra
  const CALM = ['idle', 'talk', 'lookup', 'point', 'jump', 'cheer', 'dance', 'float'];
  const TURN = ['surprise', 'choke', 'freeze', 'hot', 'cool'];
  function cineFacing(p, action, t, b) {
    if (!b.cine) return;
    const rel = p.facing - b.facing;
    if (CALM.includes(action)) p.facing = PI + rel;
    else if (TURN.includes(action)) p.facing = lerp(PI + rel, b.facing + rel, ease(clamp((t - 0.05) / 0.6, 0, 1)));
  }

  function get(action, i, t, dur, b, cine) {
    const ph = rnd(i + 1) * 6.28;
    const fn = A[action] || A.idle;
    const p = base(b);
    fn(p, i, t, ph, b, dur);
    cineFacing(p, action, t, b);
    // transition douce depuis une pose neutre au début de la scène
    const blendT = 0.35;
    if (t < blendT && !['fall', 'ko', 'sleep', 'walk'].includes(action)) {
      const q = base(b);
      A.idle(q, i, t, ph);
      cineFacing(q, 'idle', t, b);
      const k = ease(t / blendT);
      for (const key of NUMERIC) p[key] = lerp(q[key], p[key], k);
    }
    return p;
  }

  return { get, layout, WALK_SPEED };
})();
