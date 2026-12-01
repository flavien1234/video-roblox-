// Personnages "blocky" (style jeu de blocs) dessinés au canvas.
// Le personnage est dessiné avec les pieds en (x, y).
const Blocky = (() => {
  const SKIN = '#f5cd30';

  const SHIRTS = ['#e53935', '#1e88e5', '#43a047', '#8e24aa', '#fb8c00', '#00acc1', '#f06292', '#6d4c41'];
  const PANTS = ['#1a237e', '#263238', '#2e7d32', '#3e2723', '#424242', '#0d47a1', '#4a148c', '#37474f'];
  const HAIRS = ['#3e2723', '#212121', '#ffb300', '#d84315', '#5d4037', null, '#212121', '#8d6e63'];
  const HATS = [null, 'cap', null, null, 'cap', 'beanie', null, 'crown'];

  function look(i) {
    const n = SHIRTS.length;
    return {
      shirt: SHIRTS[i % n],
      pants: PANTS[(i * 3 + 1) % n],
      hair: HAIRS[(i * 5 + 2) % n],
      hat: HATS[i % n],
      hatColor: SHIRTS[(i + 3) % n],
    };
  }

  function hexToRgb(h) {
    const v = parseInt(h.slice(1), 16);
    return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  }
  function mix(a, b, t) {
    const A = hexToRgb(a), B = hexToRgb(b);
    const c = A.map((x, k) => Math.round(x + (B[k] - x) * t));
    return `rgb(${c[0]},${c[1]},${c[2]})`;
  }

  function box(ctx, x, y, w, h, r, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
    ctx.lineWidth = 3;
    ctx.strokeStyle = 'rgba(0,0,0,0.35)';
    ctx.stroke();
  }

  function limb(ctx, px, py, angle, w, h, color) {
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(angle);
    box(ctx, -w / 2, -4, w, h, 6, color);
    ctx.restore();
  }

  function face(ctx, kind, t) {
    // centre de la tête en (0,0), tête 56x56
    ctx.fillStyle = '#111';
    ctx.strokeStyle = '#111';
    ctx.lineWidth = 4;
    ctx.lineCap = 'round';
    const eye = (x, y, w = 7, h = 11) => { ctx.beginPath(); ctx.roundRect(x - w / 2, y - h / 2, w, h, 3); ctx.fill(); };
    switch (kind) {
      case 'ko': {
        for (const ex of [-12, 12]) {
          ctx.beginPath();
          ctx.moveTo(ex - 6, -10); ctx.lineTo(ex + 6, 2);
          ctx.moveTo(ex + 6, -10); ctx.lineTo(ex - 6, 2);
          ctx.stroke();
        }
        ctx.beginPath(); ctx.moveTo(-10, 14); ctx.lineTo(10, 14); ctx.stroke();
        break;
      }
      case 'sleep': {
        ctx.beginPath();
        ctx.moveTo(-18, -4); ctx.lineTo(-6, -4);
        ctx.moveTo(6, -4); ctx.lineTo(18, -4);
        ctx.stroke();
        ctx.beginPath(); ctx.arc(0, 14, 4, 0, Math.PI * 2); ctx.stroke();
        break;
      }
      case 'scared': {
        ctx.fillStyle = '#fff';
        for (const ex of [-12, 12]) { ctx.beginPath(); ctx.arc(ex, -5, 8, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
        ctx.fillStyle = '#111';
        eye(-12, -5, 5, 5); eye(12, -5, 5, 5);
        ctx.beginPath(); ctx.moveTo(-20, -18); ctx.lineTo(-6, -22); ctx.moveTo(20, -18); ctx.lineTo(6, -22); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 15, 7, 9, 0, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'choke': {
        eye(-12, -6, 9, 9); eye(12, -6, 9, 9);
        // joues gonflées
        ctx.fillStyle = 'rgba(255,255,255,0.35)';
        ctx.beginPath(); ctx.arc(-18, 10, 7, 0, Math.PI * 2); ctx.arc(18, 10, 7, 0, Math.PI * 2); ctx.fill();
        ctx.beginPath();
        ctx.moveTo(-10, 14);
        for (let k = 0; k <= 4; k++) ctx.lineTo(-10 + k * 5, 14 + (k % 2 ? -4 : 4));
        ctx.stroke();
        break;
      }
      case 'happy': {
        eye(-12, -6); eye(12, -6);
        ctx.beginPath(); ctx.arc(0, 6, 12, 0.1, Math.PI - 0.1); ctx.closePath(); ctx.fill();
        break;
      }
      case 'cool': {
        ctx.beginPath(); ctx.roundRect(-24, -12, 20, 11, 3); ctx.roundRect(4, -12, 20, 11, 3); ctx.fill();
        ctx.fillRect(-6, -10, 12, 3);
        ctx.beginPath(); ctx.arc(2, 8, 9, 0.2, Math.PI - 0.6); ctx.stroke();
        break;
      }
      case 'hot': {
        ctx.beginPath(); ctx.moveTo(-18, -6); ctx.lineTo(-6, -4); ctx.moveTo(18, -6); ctx.lineTo(6, -4); ctx.stroke();
        ctx.beginPath(); ctx.ellipse(0, 14, 8, 6, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = '#ff5c8a';
        ctx.beginPath(); ctx.ellipse(0, 20 + Math.sin(t * 12) * 1.5, 5, 6, 0, 0, Math.PI * 2); ctx.fill();
        break;
      }
      case 'surprise': {
        eye(-12, -6, 8, 13); eye(12, -6, 8, 13);
        ctx.beginPath(); ctx.arc(0, 14, 6, 0, Math.PI * 2); ctx.fill();
        break;
      }
      default: { // smile
        const blink = (Math.sin(t * 1.7) > 0.985);
        if (blink) { ctx.beginPath(); ctx.moveTo(-16, -6); ctx.lineTo(-8, -6); ctx.moveTo(8, -6); ctx.lineTo(16, -6); ctx.stroke(); }
        else { eye(-12, -6); eye(12, -6); }
        ctx.beginPath(); ctx.arc(0, 4, 11, 0.35, Math.PI - 0.35); ctx.stroke();
      }
    }
  }

  // p : {x, y, scale, rot, look, armL, armR, legL, legR, face, tint, tintAmt, alpha, armsFront, t}
  function draw(ctx, p) {
    const L = p.look;
    const s = p.scale || 1;
    ctx.save();
    ctx.globalAlpha = p.alpha == null ? 1 : p.alpha;
    ctx.translate(p.x, p.y);
    ctx.scale(s, s);
    // ombre
    if (!p.noShadow) {
      ctx.save();
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(0, 2, 44, 10, 0, 0, Math.PI * 2); ctx.fill();
      ctx.restore();
    }
    // rotation autour du centre du corps
    ctx.translate(0, -100);
    ctx.rotate(p.rot || 0);
    ctx.translate(0, 100);

    const tint = (c) => (p.tintAmt ? mix(c.startsWith('#') ? c : '#ffffff', p.tint || '#4fc3f7', p.tintAmt) : c);
    const skin = tint(SKIN);

    // jambes
    limb(ctx, -15, -72, p.legL || 0, 28, 74, tint(L.pants));
    limb(ctx, 15, -72, -(p.legR || 0), 28, 74, tint(L.pants));
    // torse
    box(ctx, -32, -142, 64, 74, 6, tint(L.shirt));

    const arms = () => {
      limb(ctx, -44, -136, p.armL || 0, 24, 68, skin);
      limb(ctx, 44, -136, -(p.armR || 0), 24, 68, skin);
      // manches
      ctx.save(); ctx.translate(-44, -136); ctx.rotate(p.armL || 0); box(ctx, -13, -6, 26, 26, 5, tint(L.shirt)); ctx.restore();
      ctx.save(); ctx.translate(44, -136); ctx.rotate(-(p.armR || 0)); box(ctx, -13, -6, 26, 26, 5, tint(L.shirt)); ctx.restore();
    };
    if (!p.armsFront) arms();

    // tête
    ctx.save();
    ctx.translate(0, -176);
    ctx.fillStyle = skin;
    box(ctx, -12, 22, 24, 10, 3, skin); // cou
    box(ctx, -30, -30, 60, 58, 12, skin);
    if (L.hair && L.hat !== 'beanie') {
      box(ctx, -31, -34, 62, 16, 8, tint(L.hair));
    }
    face(ctx, p.face || 'smile', p.t || 0);
    if (L.hat === 'cap') {
      box(ctx, -32, -40, 64, 20, 8, tint(L.hatColor));
      box(ctx, 0, -26, 46, 8, 4, tint(L.hatColor));
    } else if (L.hat === 'beanie') {
      box(ctx, -32, -46, 64, 28, 12, tint(L.hatColor));
      ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(0, -48, 7, 0, Math.PI * 2); ctx.fill();
    } else if (L.hat === 'crown') {
      ctx.fillStyle = '#ffd600';
      ctx.beginPath();
      ctx.moveTo(-24, -28); ctx.lineTo(-24, -50); ctx.lineTo(-12, -38); ctx.lineTo(0, -54);
      ctx.lineTo(12, -38); ctx.lineTo(24, -50); ctx.lineTo(24, -28); ctx.closePath();
      ctx.fill(); ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.stroke();
    }
    ctx.restore();

    if (p.armsFront) arms();
    ctx.restore();
  }

  return { draw, look, mix };
})();
