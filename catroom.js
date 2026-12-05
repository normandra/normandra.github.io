// Hand-drawn fineliner ink simulation of Biscuit & Miso on cold-press watercolor paper.
const W = 720, H = 450, FLOOR_Y = 278;

const PALETTES = {
  light: {
    paper: '#f8f6f1',
    paperHi: 'rgba(255,255,255,0.42)',
    paperLo: 'rgba(138,128,110,0.065)',
    ink: '#1c1b19',
    inkSoft: 'rgba(28,27,25,0.36)',
    inkFaint: 'rgba(28,27,25,0.16)',
    sun: 'rgba(255,238,190,0.22)',
    glint: '#f8f6f1',
  },
  dark: {
    paper: '#171715',
    paperHi: 'rgba(255,252,240,0.032)',
    paperLo: 'rgba(0,0,0,0.24)',
    ink: '#eceae3',
    inkSoft: 'rgba(236,234,227,0.36)',
    inkFaint: 'rgba(236,234,227,0.14)',
    sun: 'rgba(255,236,178,0.055)',
    glint: '#171715',
  },
};

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const dist = (ax, ay, bx, by) => Math.hypot(bx - ax, by - ay);
const smoothstep = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

function penOffset(seed, u) {
  const slow = Math.sin(u * 4.3 + seed * 1.7) * 0.65 + Math.cos(u * 9.1 - seed * 2.3) * 0.35;
  const tooth = Math.sin(u * 23.0 + seed * 5.9) * 0.28;
  return slow * 0.72 + tooth * 0.28;
}

function createPaperTile(theme) {
  const pal = PALETTES[theme];
  const tile = document.createElement('canvas');
  tile.width = tile.height = 128;
  const g = tile.getContext('2d');
  g.fillStyle = pal.paper;
  g.fillRect(0, 0, 128, 128);

  for (let i = 0; i < 600; i++) {
    const x = ((hash1(i * 1.37 + 1) + 1) * 0.5) * 128;
    const y = ((hash1(i * 2.91 + 7) + 1) * 0.5) * 128;
    const r = 0.45 + ((hash1(i * 4.13) + 1) * 0.5) * 1.1;
    g.fillStyle = i % 2 === 0 ? pal.paperHi : pal.paperLo;
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  g.lineWidth = 0.6;
  for (let i = 0; i < 38; i++) {
    const x = ((hash1(i * 7.1 + 90) + 1) * 0.5) * 128;
    const y = ((hash1(i * 3.7 + 44) + 1) * 0.5) * 128;
    const ang = hash1(i * 5.3) * Math.PI;
    const len = 3 + ((hash1(i * 2.2) + 1) * 0.5) * 5;
    g.strokeStyle = i % 3 === 0 ? pal.paperHi : pal.paperLo;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  return tile;
}

function buildWobblyPoints(segs, seed = 1, amp = 0.65, closed = false) {
  const pts = [];
  let cx = 0, cy = 0, uAcc = 0;
  const pushPt = (x, y, nx, ny, u) => {
    const off = penOffset(seed, u) * amp;
    pts.push([x + nx * off, y + ny * off]);
  };
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s], cmd = seg[0];
    if (cmd === 'M') {
      cx = seg[1]; cy = seg[2];
      pts.push([cx, cy]);
    } else if (cmd === 'L') {
      const x1 = seg[1], y1 = seg[2], len = Math.hypot(x1 - cx, y1 - cy);
      const steps = Math.max(2, Math.ceil(len / 8));
      const nx = len > 0.01 ? -(y1 - cy) / len : 0, ny = len > 0.01 ? (x1 - cx) / len : 0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        uAcc += len / steps / 18;
        pushPt(lerp(cx, x1, t), lerp(cy, y1, t), nx, ny, uAcc);
      }
      cx = x1; cy = y1;
    } else if (cmd === 'Q') {
      const qx = seg[1], qy = seg[2], x1 = seg[3], y1 = seg[4];
      const approxLen = Math.hypot(qx - cx, qy - cy) + Math.hypot(x1 - qx, y1 - qy);
      const steps = Math.max(4, Math.ceil(approxLen / 7));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const px = mt * mt * cx + 2 * mt * t * qx + t * t * x1;
        const py = mt * mt * cy + 2 * mt * t * qy + t * t * y1;
        const tx = 2 * mt * (qx - cx) + 2 * t * (x1 - qx);
        const ty = 2 * mt * (qy - cy) + 2 * t * (y1 - qy);
        const tl = Math.hypot(tx, ty) || 1;
        uAcc += approxLen / steps / 18;
        pushPt(px, py, -ty / tl, tx / tl, uAcc);
      }
      cx = x1; cy = y1;
    } else if (cmd === 'C') {
      const c1x = seg[1], c1y = seg[2], c2x = seg[3], c2y = seg[4], x1 = seg[5], y1 = seg[6];
      const approxLen = Math.hypot(c1x - cx, c1y - cy) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x1 - c2x, y1 - c2y);
      const steps = Math.max(5, Math.ceil(approxLen / 7));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const px = mt * mt * mt * cx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
        const py = mt * mt * mt * cy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
        const tx = 3 * mt * mt * (c1x - cx) + 6 * mt * t * (c2x - c1x) + 3 * t * t * (x1 - c2x);
        const ty = 3 * mt * mt * (c1y - cy) + 6 * mt * t * (c2y - c1y) + 3 * t * t * (y1 - c2y);
        const tl = Math.hypot(tx, ty) || 1;
        uAcc += approxLen / steps / 18;
        pushPt(px, py, -ty / tl, tx / tl, uAcc);
      }
      cx = x1; cy = y1;
    }
  }
  if (closed && pts.length > 2) {
    const last = pts[pts.length - 1];
    pts[pts.length - 1] = [lerp(last[0], pts[0][0], 0.5), lerp(last[1], pts[0][1], 0.5)];
  }
  return pts;
}

function traceSmooth(ctx, pts, closed = false) {
  if (!pts.length) return;
  ctx.beginPath();
  ctx.moveTo(pts[0][0], pts[0][1]);
  for (let i = 1; i < pts.length - 1; i++) {
    ctx.quadraticCurveTo(pts[i][0], pts[i][1], (pts[i][0] + pts[i + 1][0]) * 0.5, (pts[i][1] + pts[i + 1][1]) * 0.5);
  }
  ctx.lineTo(pts[pts.length - 1][0], pts[pts.length - 1][1]);
  if (closed) ctx.closePath();
}

function inkStroke(ctx, segs, opts = {}) {
  const { seed = 1, amp = 0.6, width = 2.15, color = null, closed = false, fill = null, doublePass = false } = opts;
  const pts = buildWobblyPoints(segs, seed, amp, closed);
  traceSmooth(ctx, pts, closed);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (color) ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.stroke();
  if (doublePass) {
    ctx.save();
    ctx.globalAlpha *= 0.28;
    ctx.lineWidth = width * 0.72;
    ctx.translate(0.25 * hash1(seed + 9), 0.25 * hash1(seed + 17));
    traceSmooth(ctx, pts, closed);
    ctx.stroke();
    ctx.restore();
  }
}

function inkBlob(ctx, cx, cy, rx, ry, opts = {}) {
  const k = 0.55228;
  inkStroke(ctx, [
    ['M', cx, cy - ry],
    ['C', cx + rx * k, cy - ry, cx + rx, cy - ry * k, cx + rx, cy],
    ['C', cx + rx, cy + ry * k, cx + rx * k, cy + ry, cx, cy + ry],
    ['C', cx - rx * k, cy + ry, cx - rx, cy + ry * k, cx - rx, cy],
    ['C', cx - rx, cy - ry * k, cx - rx * k, cy - ry, cx, cy - ry],
  ], { ...opts, closed: true });
}

function drawInkHead(ctx, cx, cy, opts) {
  const {
    dir = 1, tilt = 0, earTiltL = 0, earTiltR = 0, sleepy = false,
    lookX = 0, lookY = 0, blink = false, startled = false, collarDot = false,
    paperFill, ink, glint, seed = 11,
  } = opts;
  const eY = startled ? 2 : 0;
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(tilt);

  // Paper fill silhouette keeps room strokes from bleeding behind the face while keeping crown open.
  const fillPts = buildWobblyPoints([
    ['M', -13, -15], ['L', -15 + earTiltL * 3, -30 - eY], ['L', -4, -19], ['Q', 0, -20.5, 4, -19],
    ['L', 15 + earTiltR * 3, -30 - eY], ['L', 13, -15],
    ['C', 21.5, -7, 22, 7.5, 16, 13.5], ['Q', 0, 18.5, -16, 13.5], ['C', -22, 7.5, -21.5, -7, -13, -15],
  ], seed, 0.55, true);
  traceSmooth(ctx, fillPts, true);
  ctx.fillStyle = paperFill;
  ctx.fill();

  // Open-crown contour with softly rounded ear peaks.
  inkStroke(ctx, [
    ['M', -4.8, -14.5],
    ['Q', -8.6, -21.5, -13.2 + earTiltL * 3, -29.2 - eY],
    ['C', -14.6 + earTiltL * 3, -31.2 - eY, -16.4 + earTiltL * 2, -30.5 - eY, -16.8, -26.5],
    ['Q', -17.6, -18, -17.3, -10.5],
    ['C', -21.8, -1.5, -20.5, 9.5, -13.5, 13.8],
    ['Q', 0, 18.2, 13.5, 13.8],
    ['C', 20.5, 9.5, 21.8, -1.5, 17.3, -10.5],
    ['Q', 17.6, -18, 16.8, -26.5],
    ['C', 16.4 + earTiltR * 2, -30.5 - eY, 14.6 + earTiltR * 3, -31.2 - eY, 13.2 + earTiltR * 3, -29.2 - eY],
    ['Q', 8.6, -21.5, 4.8, -14.5],
  ], { seed, amp: 0.62, width: 2.25, color: ink, doublePass: true });

  // Two short asymmetrical low cheek whiskers per side (zero nose/mouth clutter).
  const whiskers = [
    [['M', -15.5, 9.2], ['Q', -22, 10.6, -26.5, 11.4]],
    [['M', -13.8, 12.2], ['Q', -19.5, 15.2, -23.5, 17.2]],
    [['M', 15.5, 8.8], ['Q', 21.5, 9.6, 26.2, 10.2]],
    [['M', 13.8, 12.0], ['Q', 19.8, 14.5, 24.0, 16.4]],
  ];
  for (let i = 0; i < whiskers.length; i++) {
    inkStroke(ctx, whiskers[i], { seed: seed + 30 + i * 7, amp: 0.35, width: 1.75, color: ink });
  }

  const exShift = clamp(lookX * 2.4, -2.5, 2.5) + dir * 0.4;
  const eyShift = clamp(lookY * 1.8, -2.0, 2.0);
  if (sleepy || blink) {
    inkStroke(ctx, [['M', -11.8 + exShift * 0.3, -1.8 + eyShift * 0.3], ['Q', -8.4, -0.4, -5.2, 0.7]], { seed: seed + 71, amp: 0.28, width: 2.35, color: ink });
    inkStroke(ctx, [['M', 5.2, 0.6], ['Q', 8.5, -0.5, 11.8 + exShift * 0.3, -1.9 + eyShift * 0.3]], { seed: seed + 79, amp: 0.28, width: 2.35, color: ink });
  } else {
    const rX = startled ? 2.45 : 2.15, rY = startled ? 2.85 : 2.4;
    for (const side of [-1, 1]) {
      const ex = side * 8.4 + exShift, ey = -1.2 + eyShift;
      inkBlob(ctx, ex, ey, rX, rY, { seed: seed + 90 + side * 5, amp: 0.22, width: 1.1, color: ink, fill: ink });
      ctx.fillStyle = glint;
      ctx.beginPath();
      ctx.arc(ex - 0.65, ey - 0.8, 0.72, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  if (collarDot) {
    inkBlob(ctx, 0, 17.4, 2.2, 2.2, { seed: seed + 123, amp: 0.18, width: 1.5, color: ink, fill: paperFill });
  }
  ctx.restore();
}

function drawCurledNapCat(ctx, cat, pal, paperFill, t) {
  const breath = Math.sin(t * 1.45 + cat.seed) * 1.1;
  const tailTipWiggle = Math.sin(t * 0.85 + cat.seed * 2) * 3.2;
  ctx.save();
  ctx.translate(cat.x, cat.y);
  ctx.scale(cat.dir >= 0 ? 1 : -1, 1);

  // Generous double-lined J-sweeping curved tail with rounded tip.
  inkStroke(ctx, [
    ['M', 37, -1],
    ['C', 58, 3, 64, 25, 42, 36],
    ['C', 22, 45, 5, 39, 6, 30],
    ['C', 7, 23, 24, 27, 37, 21 + tailTipWiggle * 0.25],
    ['C', 49, 15, 47, 6, 33, 5],
  ], { seed: cat.seed + 5, amp: 0.68, width: 2.2, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  // Sweeping dome back & plump oval loaf.
  inkStroke(ctx, [
    ['M', -36, 9],
    ['C', -48, -12, -33, -47 - breath, 4, -48 - breath],
    ['C', 44, -49 - breath, 56, -18, 43, 9],
    ['C', 34, 22, 5, 22, -18, 19],
    ['C', -29, 18, -33, 15, -36, 9],
  ], { seed: cat.seed + 13, amp: 0.72, width: 2.28, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  // Open interior haunch contour.
  inkStroke(ctx, [
    ['M', 19, -25 - breath * 0.5],
    ['C', -1, -23, -6, 3, 4, 14],
    ['C', 11, 20, 25, 19, 34, 15],
  ], { seed: cat.seed + 29, amp: 0.58, width: 2.15, color: pal.ink });

  if (cat.tabby) {
    inkStroke(ctx, [['M', -6, -45 - breath], ['Q', -4, -39 - breath, -7, -35 - breath]], { seed: cat.seed + 41, amp: 0.3, width: 1.8, color: pal.ink });
    inkStroke(ctx, [['M', 3, -45.5 - breath], ['Q', 5, -40 - breath, 2.5, -36 - breath]], { seed: cat.seed + 43, amp: 0.3, width: 1.8, color: pal.ink });
  }

  drawInkHead(ctx, -18, 4, { dir: 1, tilt: -0.05, sleepy: true, paperFill, ink: pal.ink, glint: pal.glint, seed: cat.seed + 60 });
  ctx.restore();
}

function drawSeatedCat(ctx, cat, pal, paperFill, t) {
  const f = cat.dir >= 0 ? 1 : -1;
  const breath = Math.sin(t * 1.9 + cat.seed) * 0.9;
  const purrSway = cat.state === 'pet' ? Math.sin(t * 5.5) * 1.6 : 0;
  const tailSway = Math.sin(t * (cat.state === 'pet' ? 3.2 : 1.7) + cat.seed) * 7;

  ctx.save();
  ctx.translate(cat.x, cat.y);
  ctx.scale(f, 1);

  inkStroke(ctx, [
    ['M', -18, 4],
    ['C', -37, 2 - tailSway * 0.4, -46, -18 - tailSway * 0.5, -38, -32 - tailSway * 0.4],
    ['C', -33, -39 - tailSway * 0.4, -25, -35 - tailSway * 0.4, -27, -27 - tailSway * 0.35],
    ['C', -32, -17 - tailSway * 0.35, -27, -4, -14, -2],
  ], { seed: cat.seed + 101, amp: 0.65, width: 2.18, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  inkStroke(ctx, [
    ['M', -7, -26 - breath],
    ['C', -24, -18, -28, 3, -18, 12],
    ['Q', 0, 15, 16, 12],
    ['C', 21, 4, 17, -18, 9, -26 - breath],
    ['Q', 1, -29 - breath, -7, -26 - breath],
  ], { seed: cat.seed + 107, amp: 0.68, width: 2.25, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  inkStroke(ctx, [['M', -10, -8], ['C', -21, -4, -21, 9, -8, 12.5]], { seed: cat.seed + 113, amp: 0.52, width: 2.1, color: pal.ink });

  if (cat.state === 'reach') {
    inkStroke(ctx, [['M', -1, -4], ['C', -2, 6, -3, 13, 2, 13.5], ['C', 7, 13.5, 6, 6, 5, -4]], { seed: cat.seed + 117, amp: 0.42, width: 2.05, color: pal.ink, fill: paperFill });
    const rw = Math.sin(t * 5.2) * 3.5;
    inkStroke(ctx, [['M', 8, -11], ['C', 17, -18 + rw * 0.4, 24, -27 + rw, 20, -32 + rw], ['C', 15, -35 + rw, 10, -24 + rw * 0.5, 5, -17]], { seed: cat.seed + 119, amp: 0.45, width: 2.15, color: pal.ink, fill: paperFill });
  } else if (cat.state === 'groom') {
    const lk = Math.sin(t * 6.5) * 2.2;
    inkStroke(ctx, [['M', -2, -2], ['C', -3, 7, -3, 13, 2, 13.5], ['C', 6, 13.5, 6, 7, 5, -2]], { seed: cat.seed + 121, amp: 0.42, width: 2.05, color: pal.ink, fill: paperFill });
    inkStroke(ctx, [['M', 8, -10], ['C', 15, -18 + lk, 14, -27 + lk, 9, -28 + lk], ['C', 4, -28 + lk, 4, -18 + lk, 3, -12]], { seed: cat.seed + 125, amp: 0.42, width: 2.05, color: pal.ink, fill: paperFill });
  } else {
    inkStroke(ctx, [['M', -1, -3], ['C', -2, 7, -2, 13.5, 3, 13.5], ['C', 7, 13.5, 7, 7, 6, -3]], { seed: cat.seed + 127, amp: 0.4, width: 2.0, color: pal.ink, fill: paperFill });
    inkStroke(ctx, [['M', 7, -3], ['C', 7, 7, 7, 13.2, 11.5, 13.2], ['C', 15.5, 13.2, 15.5, 7, 14, -3]], { seed: cat.seed + 131, amp: 0.4, width: 2.0, color: pal.ink, fill: paperFill });
  }

  if (cat.tabby) {
    inkStroke(ctx, [['M', -21, -8], ['Q', -15, -7, -12, -5]], { seed: cat.seed + 137, amp: 0.25, width: 1.75, color: pal.ink });
    inkStroke(ctx, [['M', -23, -1], ['Q', -17, 0, -14, 1.5]], { seed: cat.seed + 139, amp: 0.25, width: 1.75, color: pal.ink });
  }

  const headTilt = cat.state === 'pet' ? 0.14 + purrSway * 0.03 : cat.state === 'groom' ? 0.24 : clamp(cat.headTilt, -0.22, 0.22);
  drawInkHead(ctx, 2 + purrSway * 0.4, -35 - breath * 0.7, {
    dir: f, tilt: headTilt, earTiltL: cat.earTwitchL, earTiltR: cat.earTwitchR,
    sleepy: cat.state === 'pet' || cat.state === 'groom',
    lookX: cat.lookX * f, lookY: cat.lookY, blink: cat.blink > 0, startled: cat.state === 'startled',
    collarDot: cat.collarDot, paperFill, ink: pal.ink, glint: pal.glint, seed: cat.seed + 149,
  });
  ctx.restore();
}

function drawWalkingCat(ctx, cat, pal, paperFill, t) {
  const f = cat.dir >= 0 ? 1 : -1;
  const p = cat.walkPhase;
  const bob = Math.abs(Math.sin(p)) * 2.1;
  const tailSway = Math.sin(t * 2.8 + cat.seed) * 6;

  const drawLeg = (hipX, hipY, stride, lift, legSeed) => {
    const footX = hipX + stride * 7.5, footY = 12.5 - lift * 5.2;
    const kneeX = lerp(hipX, footX, 0.45) + 1.2, kneeY = lerp(hipY, footY, 0.52);
    inkStroke(ctx, [
      ['M', hipX - 3.6, hipY],
      ['Q', kneeX - 3.0, kneeY, footX - 2.6, footY - 1.5],
      ['C', footX - 2.4, footY + 2.5, footX + 3.8, footY + 2.5, footX + 3.4, footY - 1.5],
      ['Q', kneeX + 3.0, kneeY, hipX + 3.8, hipY],
    ], { seed: legSeed, amp: 0.36, width: 2.05, color: pal.ink, fill: paperFill });
  };

  ctx.save();
  ctx.translate(cat.x, cat.y - bob);
  ctx.scale(f, 1);

  drawLeg(-17, -4, Math.sin(p + Math.PI * 0.7), Math.max(0, -Math.cos(p + Math.PI * 0.7)), cat.seed + 201);
  drawLeg(14, -4, Math.sin(p + Math.PI * 1.7), Math.max(0, -Math.cos(p + Math.PI * 1.7)), cat.seed + 203);

  inkStroke(ctx, [
    ['M', -24, -17],
    ['C', -39, -22 - tailSway * 0.3, -46, -42 - tailSway * 0.5, -36, -50 - tailSway * 0.5],
    ['C', -32, -55 - tailSway * 0.5, -26, -51 - tailSway * 0.5, -29, -45 - tailSway * 0.4],
    ['C', -34, -37 - tailSway * 0.35, -31, -21, -20, -11],
  ], { seed: cat.seed + 211, amp: 0.58, width: 2.1, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  inkStroke(ctx, [
    ['M', -21, -22], ['C', -6, -28, 12, -26, 22, -19], ['C', 28, -14, 27, -2, 18, 0],
    ['C', 4, 2, -9, 2, -21, -1], ['C', -28, -4, -29, -18, -21, -22],
  ], { seed: cat.seed + 223, amp: 0.62, width: 2.22, color: pal.ink, fill: paperFill, closed: true, doublePass: true });

  if (cat.tabby) {
    inkStroke(ctx, [['M', -8, -25], ['Q', -6, -19, -8, -16]], { seed: cat.seed + 227, amp: 0.25, width: 1.75, color: pal.ink });
    inkStroke(ctx, [['M', 0, -25.5], ['Q', 2, -20, 0, -17]], { seed: cat.seed + 229, amp: 0.25, width: 1.75, color: pal.ink });
  }

  drawLeg(-14, -2, Math.sin(p), Math.max(0, -Math.cos(p)), cat.seed + 233);
  drawLeg(16, -2, Math.sin(p + Math.PI), Math.max(0, -Math.cos(p + Math.PI)), cat.seed + 239);

  drawInkHead(ctx, 23, -24, {
    dir: f, tilt: clamp(cat.headTilt, -0.15, 0.15), earTiltL: cat.earTwitchL, earTiltR: cat.earTwitchR,
    sleepy: false, lookX: cat.lookX * f, lookY: cat.lookY, blink: cat.blink > 0,
    collarDot: cat.collarDot, paperFill, ink: pal.ink, glint: pal.glint, seed: cat.seed + 251,
  });
  ctx.restore();
}

function drawRoomBackdrop(ctx, pal, paperFill, t) {
  const pen = pal.inkSoft, faint = pal.inkFaint;

  inkStroke(ctx, [['M', 92, 0], ['L', 92, FLOOR_Y], ['L', 0, FLOOR_Y + 46]], { seed: 1, amp: 0.65, width: 1.35, color: pen });
  inkStroke(ctx, [['M', 92, FLOOR_Y], ['L', W, FLOOR_Y]], { seed: 2, amp: 0.7, width: 1.35, color: pen });

  inkStroke(ctx, [['M', 132, 44], ['L', 252, 44], ['L', 252, 196], ['L', 132, 196], ['L', 132, 44]], { seed: 3, amp: 0.55, width: 1.35, color: pen });
  inkStroke(ctx, [['M', 192, 44], ['L', 192, 196]], { seed: 4, amp: 0.45, width: 1.15, color: pen });
  inkStroke(ctx, [['M', 132, 118], ['L', 252, 118]], { seed: 5, amp: 0.45, width: 1.15, color: pen });

  ctx.save();
  ctx.beginPath();
  ctx.rect(134, 46, 116, 148);
  ctx.clip();
  const cx = 148 + ((t * 4.5) % 135) - 25;
  inkStroke(ctx, [['M', cx, 92], ['C', cx - 4, 82, cx + 9, 77, cx + 16, 82], ['C', cx + 20, 74, cx + 34, 76, cx + 36, 85], ['C', cx + 43, 86, cx + 43, 94, cx + 35, 95], ['L', cx + 4, 95]], { seed: 6, amp: 0.3, width: 1.1, color: faint, closed: true });
  ctx.restore();

  ctx.save();
  ctx.fillStyle = pal.sun;
  ctx.beginPath();
  ctx.moveTo(132, 196); ctx.lineTo(252, 196); ctx.lineTo(318, 386); ctx.lineTo(106, 386);
  ctx.closePath();
  ctx.fill();
  ctx.restore();

  inkStroke(ctx, [['M', 356, 72], ['L', 340, 88]], { seed: 7, amp: 0.25, width: 1.0, color: faint });
  inkStroke(ctx, [['M', 356, 72], ['L', 372, 88]], { seed: 8, amp: 0.25, width: 1.0, color: faint });
  inkStroke(ctx, [['M', 330, 88], ['L', 382, 88], ['L', 382, 142], ['L', 330, 142], ['L', 330, 88]], { seed: 9, amp: 0.45, width: 1.25, color: pen });
  inkStroke(ctx, [['M', 348, 112], ['L', 346, 102], ['L', 352, 108], ['M', 360, 108], ['L', 366, 102], ['L', 364, 112], ['C', 368, 120, 364, 129, 356, 129], ['C', 348, 129, 344, 120, 348, 112]], { seed: 10, amp: 0.25, width: 1.15, color: pen });

  inkStroke(ctx, [['M', 118, 320], ['L', 428, 320], ['L', 454, 396], ['L', 94, 396], ['L', 118, 320]], { seed: 11, amp: 0.75, width: 1.2, color: faint });
  for (let i = 0; i < 6; i++) {
    const ry = 326 + i * 12, lx = lerp(114, 96, i / 5), rx = lerp(430, 451, i / 5);
    inkStroke(ctx, [['M', lx, ry], ['L', lx - 6, ry + 1]], { seed: 20 + i, amp: 0.2, width: 1.0, color: faint });
    inkStroke(ctx, [['M', rx, ry], ['L', rx + 6, ry + 1]], { seed: 30 + i, amp: 0.2, width: 1.0, color: faint });
  }

  inkStroke(ctx, [['M', 588, 250], ['C', 605, 246, 628, 246, 646, 250], ['C', 648, 255, 648, 259, 644, 260], ['C', 626, 263, 606, 263, 588, 259], ['C', 585, 256, 585, 252, 588, 250]], { seed: 12, amp: 0.45, width: 1.35, color: pen, fill: paperFill, closed: true });
  inkStroke(ctx, [['M', 596, 261], ['L', 588, 318]], { seed: 13, amp: 0.4, width: 1.3, color: pen });
  inkStroke(ctx, [['M', 636, 261], ['L', 644, 318]], { seed: 14, amp: 0.4, width: 1.3, color: pen });
  inkStroke(ctx, [['M', 616, 263], ['L', 616, 306]], { seed: 15, amp: 0.35, width: 1.2, color: faint });
  inkStroke(ctx, [['M', 593, 290], ['L', 639, 290]], { seed: 16, amp: 0.35, width: 1.1, color: faint });

  inkStroke(ctx, [['M', 602, 224], ['L', 632, 224], ['L', 627, 250], ['L', 607, 250], ['L', 602, 224]], { seed: 17, amp: 0.4, width: 1.35, color: pen, fill: paperFill, closed: true });
  [[['M', 616, 224], ['Q', 604, 198, 594, 188], ['Q', 608, 192, 616, 214]], [['M', 617, 224], ['Q', 618, 186, 619, 171], ['Q', 627, 188, 620, 216]], [['M', 618, 224], ['Q', 633, 199, 642, 192], ['Q', 634, 211, 620, 220]]].forEach((lf, i) => {
    inkStroke(ctx, lf, { seed: 40 + i, amp: 0.35, width: 1.28, color: pen, fill: paperFill });
  });

  inkStroke(ctx, [['M', 124, 344], ['C', 132, 326, 238, 325, 246, 344], ['C', 250, 361, 228, 370, 185, 370], ['C', 142, 370, 120, 360, 124, 344]], { seed: 51, amp: 0.65, width: 1.45, color: pen, fill: paperFill, closed: true });
  inkStroke(ctx, [['M', 160, 355], ['Q', 185, 359, 210, 355]], { seed: 52, amp: 0.35, width: 1.05, color: faint });
}

function drawBoxBack(ctx, pal, paperFill) {
  inkStroke(ctx, [['M', 474, 288], ['L', 546, 288], ['L', 546, 332], ['L', 474, 332], ['L', 474, 288]], { seed: 61, amp: 0.5, width: 1.35, color: pal.inkSoft, fill: paperFill, closed: true });
  inkStroke(ctx, [['M', 474, 288], ['L', 466, 275], ['L', 538, 275], ['L', 546, 288]], { seed: 62, amp: 0.45, width: 1.25, color: pal.inkSoft });
}

function drawBoxFront(ctx, pal, paperFill) {
  inkStroke(ctx, [['M', 474, 294], ['L', 546, 294], ['L', 546, 336], ['L', 474, 336], ['L', 474, 294]], { seed: 63, amp: 0.55, width: 1.45, color: pal.inkSoft, fill: paperFill, closed: true });
  inkStroke(ctx, [['M', 474, 294], ['L', 481, 307], ['L', 551, 307], ['L', 546, 294]], { seed: 64, amp: 0.45, width: 1.35, color: pal.inkSoft, fill: paperFill });
}

function drawBoxCat(ctx, cat, pal, paperFill, t) {
  const f = cat.dir >= 0 ? 1 : -1;
  const bob = Math.sin(t * 2.1 + cat.seed) * 1.2;
  const tailWag = Math.sin(t * 2.4 + cat.seed) * 4;
  ctx.save();
  ctx.translate(510, 296 + bob);
  inkStroke(ctx, [['M', -24, 0], ['C', -33, -12, -35 - tailWag * 0.4, -24, -29 - tailWag * 0.3, -27], ['C', -23 - tailWag * 0.3, -29, -20, -16, -18, 0]], { seed: cat.seed + 301, amp: 0.5, width: 2.1, color: pal.ink, fill: paperFill });
  drawInkHead(ctx, 0, -14, { dir: f, tilt: clamp(cat.headTilt, -0.18, 0.18), earTiltL: cat.earTwitchL, earTiltR: cat.earTwitchR, sleepy: false, lookX: cat.lookX, lookY: cat.lookY, blink: cat.blink > 0, collarDot: cat.collarDot, paperFill, ink: pal.ink, glint: pal.glint, seed: cat.seed + 311 });
  for (const sx of [-12, 12]) {
    inkStroke(ctx, [['M', sx - 4, -1], ['C', sx - 5, 6, sx - 3, 9, sx, 9], ['C', sx + 4, 9, sx + 5, 6, sx + 4, -1]], { seed: cat.seed + 320 + sx, amp: 0.35, width: 2.05, color: pal.ink, fill: paperFill });
  }
  ctx.restore();
}

function drawYarn(ctx, yarn, pal, paperFill) {
  ctx.save();
  ctx.translate(yarn.x, yarn.y);
  inkStroke(ctx, [['M', 7, 7], ['C', 19, 13, 28, 6, 39, 11], ['Q', 48, 14, 54, 9]], { seed: 71, amp: 0.4, width: 1.55, color: pal.inkSoft });
  ctx.rotate(yarn.rot);
  inkBlob(ctx, 0, 0, 11, 10.6, { seed: 72, amp: 0.45, width: 1.95, color: pal.ink, fill: paperFill });
  inkStroke(ctx, [['M', -7, -6], ['Q', 0, -1, 8, -4]], { seed: 73, amp: 0.3, width: 1.35, color: pal.ink });
  inkStroke(ctx, [['M', -9, 1], ['Q', 0, 5, 9, 0]], { seed: 74, amp: 0.3, width: 1.35, color: pal.ink });
  inkStroke(ctx, [['M', -4, -9], ['Q', 2, 0, -3, 9]], { seed: 75, amp: 0.3, width: 1.35, color: pal.ink });
  ctx.restore();
}

export function initCatRoom(canvas) {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');
  let dpr = Math.min(window.devicePixelRatio || 1, 2);
  let theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  let paperPattern = ctx.createPattern(createPaperTile(theme), 'repeat');

  const syncTheme = () => {
    const next = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
    if (next !== theme) {
      theme = next;
      paperPattern = ctx.createPattern(createPaperTile(theme), 'repeat');
    }
  };
  const resize = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
  };
  resize();
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const CUSHION = { x: 185, y: 344 }, BOX = { x: 510, y: 312 };
  const SPOTS = [{ x: 280, y: 332 }, { x: 382, y: 368 }, { x: 420, y: 318 }, { x: 145, y: 392 }, { x: 565, y: 375 }, { x: 325, y: 312 }];
  const yarn = { x: 416, y: 382, vx: 0, vy: 0, rot: 0.4, activeTimer: 0 };
  const ripples = [];

  const makeCat = (cfg) => ({
    ...cfg, vx: 0, vy: 0, targetX: cfg.x, targetY: cfg.y, walkPhase: cfg.seed, stateTimer: cfg.initialTimer,
    blink: 0, blinkCooldown: 2.5 + (cfg.seed % 3), lookX: 0, lookY: 0, headTilt: 0,
    earTwitchL: 0, earTwitchR: 0, startleTimer: 0, mark: '', markTimer: 0,
  });

  const miso = makeCat({ id: 'miso', x: CUSHION.x, y: CUSHION.y, dir: 1, speed: 78, detectR: 195, state: 'nap', initialTimer: 16, seed: 17, tabby: false, collarDot: true });
  const biscuit = makeCat({ id: 'biscuit', x: 410, y: 342, dir: -1, speed: 96, detectR: 265, state: 'sit', initialTimer: 3.5, seed: 53, tabby: true, collarDot: false });
  const cats = [miso, biscuit];

  const mouse = { x: W * 0.5, y: H * 0.5, px: W * 0.5, py: H * 0.5, inside: false, stillTime: 0 };
  const toLogical = (cx, cy) => {
    const r = canvas.getBoundingClientRect();
    return { x: clamp(((cx - r.left) / r.width) * W, 0, W), y: clamp(((cy - r.top) / r.height) * H, 0, H) };
  };

  canvas.addEventListener('pointermove', (e) => {
    const pt = toLogical(e.clientX, e.clientY);
    mouse.px = mouse.x; mouse.py = mouse.y;
    mouse.x = pt.x; mouse.y = pt.y;
    mouse.inside = true; mouse.stillTime = 0;
    if (Math.hypot(mouse.x - mouse.px, mouse.y - mouse.py) > 42) {
      for (const c of cats) {
        if (c.state !== 'nap' && c.state !== 'box' && dist(c.x, c.y - 18, pt.x, pt.y) < 58) {
          c.state = 'startled'; c.startleTimer = 0.55; c.mark = '!'; c.markTimer = 0.8;
        }
      }
    }
  });
  canvas.addEventListener('pointerleave', () => { mouse.inside = false; });
  canvas.addEventListener('pointerdown', (e) => {
    const pt = toLogical(e.clientX, e.clientY);
    mouse.x = pt.x; mouse.y = pt.y; mouse.inside = true;
    ripples.push({ x: pt.x, y: pt.y, r: 4, alpha: 0.7 });
    const floorY = clamp(pt.y, FLOOR_Y + 26, H - 24), dx = pt.x - yarn.x, dy = floorY - yarn.y, d = Math.hypot(dx, dy);
    if (d < 36) {
      const ang = (pt.x > W * 0.5 ? Math.PI : 0) + (Math.random() - 0.5) * 0.9;
      yarn.vx = Math.cos(ang) * 260; yarn.vy = Math.sin(ang) * 140;
    } else {
      const sp = clamp(d * 1.4, 150, 290);
      yarn.vx = (dx / d) * sp; yarn.vy = (dy / d) * sp;
    }
    yarn.activeTimer = 4.0;
    if (biscuit.state === 'box') { biscuit.x = BOX.x - 16; biscuit.y = BOX.y + 38; }
    biscuit.state = 'walk'; biscuit.targetX = clamp(pt.x, 86, W - 78); biscuit.targetY = clamp(floorY, FLOOR_Y + 26, H - 22);
    biscuit.stateTimer = 4.2; biscuit.mark = '?'; biscuit.markTimer = 0.9;
  });

  function updateCat(cat, other, dt, t) {
    cat.blinkCooldown -= dt;
    if (cat.blink > 0) cat.blink -= dt;
    else if (cat.blinkCooldown <= 0) { cat.blink = 0.14; cat.blinkCooldown = 2.6 + ((Math.sin(t + cat.seed) + 1) * 1.4); }
    if (cat.markTimer > 0) cat.markTimer -= dt;
    if (cat.startleTimer > 0) {
      cat.startleTimer -= dt;
      if (cat.startleTimer <= 0 && cat.state === 'startled') { cat.state = 'inspect'; cat.stateTimer = 2.0; }
    }
    cat.earTwitchL = lerp(cat.earTwitchL, Math.sin(t * 1.7 + cat.seed) * 0.12, dt * 4);
    cat.earTwitchR = lerp(cat.earTwitchR, Math.cos(t * 2.1 + cat.seed) * 0.12, dt * 4);

    const dMouse = mouse.inside ? dist(cat.x, cat.y - 18, mouse.x, mouse.y) : Infinity;
    if (mouse.inside && dMouse < cat.detectR) {
      const dxM = mouse.x - cat.x, dyM = mouse.y - (cat.y - 24), lenM = Math.hypot(dxM, dyM) || 1;
      cat.lookX = lerp(cat.lookX, dxM / lenM, dt * 8);
      cat.lookY = lerp(cat.lookY, dyM / lenM, dt * 8);
      cat.headTilt = lerp(cat.headTilt, clamp((dyM / lenM) * 0.2, -0.18, 0.18), dt * 6);
      if (Math.abs(dxM) > 10) cat.dir = dxM >= 0 ? 1 : -1;

      if (cat.state === 'nap' && dMouse < 105 && mouse.stillTime > 0.25) {
        cat.state = 'pet'; cat.stateTimer = 2.6; cat.earTwitchR = 0.45;
      } else if (cat.state !== 'nap' && cat.state !== 'startled') {
        if (cat.state === 'box') {
          if (dMouse < 130 && cat.id === 'biscuit') { cat.x = BOX.x - 16; cat.y = BOX.y + 38; cat.state = 'walk'; }
        } else if (dMouse < 44 && mouse.y > cat.y - 48 && mouse.y < cat.y + 20) {
          cat.state = 'pet'; cat.stateTimer = 1.4;
        } else if (dMouse < 92 && mouse.y < cat.y - 28) {
          cat.state = 'reach'; cat.stateTimer = 1.2;
        } else if (dMouse > 76) {
          const sideOffset = cat.id === 'biscuit' ? -52 : 52;
          let tx = clamp(mouse.x + sideOffset * 0.78, 86, W - 78), ty = clamp(mouse.y + 28, FLOOR_Y + 26, H - 22);
          if (dist(tx, ty, other.x, other.y) < 78 && other.state !== 'box') {
            tx = clamp(other.x + (tx >= other.x ? 1 : -1) * 78, 86, W - 78);
          }
          cat.targetX = tx; cat.targetY = ty; cat.state = 'walk';
        } else {
          cat.state = 'inspect'; cat.stateTimer = 1.5;
        }
      }
    } else if (yarn.activeTimer > 0 && (cat.id === 'biscuit' || cat.state !== 'nap')) {
      const dxY = yarn.x - cat.x, dyY = yarn.y - cat.y, dY = Math.hypot(dxY, dyY);
      cat.lookX = lerp(cat.lookX, dxY / (dY || 1), dt * 7);
      cat.lookY = lerp(cat.lookY, dyY / (dY || 1), dt * 7);
      if (Math.abs(dxY) > 8) cat.dir = dxY >= 0 ? 1 : -1;
      if (dY > 42) {
        cat.targetX = clamp(yarn.x - cat.dir * 34, 86, W - 78);
        cat.targetY = clamp(yarn.y + 6, FLOOR_Y + 26, H - 22);
        cat.state = 'walk';
      } else {
        if (Math.hypot(yarn.vx, yarn.vy) < 45) { yarn.vx = cat.dir * 135; yarn.vy = (Math.random() - 0.5) * 75; }
        cat.state = 'inspect';
      }
    } else {
      cat.lookX = lerp(cat.lookX, cat.dir * 0.25, dt * 3);
      cat.lookY = lerp(cat.lookY, 0.05, dt * 3);
      cat.headTilt = lerp(cat.headTilt, 0, dt * 3);
      cat.stateTimer -= dt;
      if (cat.state === 'walk') {
        if (dist(cat.x, cat.y, cat.targetX, cat.targetY) < 8 || cat.stateTimer <= 0) {
          if (dist(cat.x, cat.y, CUSHION.x, CUSHION.y) < 26 && cat.id === 'miso') {
            cat.x = CUSHION.x; cat.y = CUSHION.y; cat.state = 'nap'; cat.stateTimer = 14 + Math.random() * 8;
          } else if (dist(cat.x, cat.y, BOX.x, BOX.y + 24) < 34 && cat.id === 'biscuit') {
            cat.state = 'box'; cat.stateTimer = 6 + Math.random() * 4;
          } else {
            cat.state = Math.random() < 0.35 ? 'groom' : 'sit'; cat.stateTimer = 3.5 + Math.random() * 4;
          }
        }
      } else if (cat.stateTimer <= 0) {
        const roll = Math.random();
        if (cat.id === 'miso' && roll < 0.52) { cat.targetX = CUSHION.x; cat.targetY = CUSHION.y; cat.state = 'walk'; cat.stateTimer = 7; }
        else if (cat.id === 'biscuit' && roll < 0.32 && other.state !== 'box') { cat.targetX = BOX.x; cat.targetY = BOX.y + 22; cat.state = 'walk'; cat.stateTimer = 6; }
        else if (roll < 0.68) {
          const sp = SPOTS[Math.floor(Math.random() * SPOTS.length)];
          cat.targetX = sp.x + (Math.random() - 0.5) * 32; cat.targetY = sp.y + (Math.random() - 0.5) * 20;
          cat.state = 'walk'; cat.stateTimer = 5.5;
        } else { cat.state = roll < 0.85 ? 'groom' : 'sit'; cat.stateTimer = 3.5 + Math.random() * 3.5; }
      }
    }

    if (cat.state === 'walk') {
      const dx = cat.targetX - cat.x, dy = cat.targetY - cat.y, d = Math.hypot(dx, dy);
      if (d > 6) {
        const sp = cat.speed * smoothstep(d / 32);
        cat.vx = (dx / d) * sp; cat.vy = (dy / d) * sp;
        cat.x = clamp(cat.x + cat.vx * dt, 78, W - 74); cat.y = clamp(cat.y + cat.vy * dt, FLOOR_Y + 24, H - 20);
        if (Math.abs(cat.vx) > 6) cat.dir = cat.vx >= 0 ? 1 : -1;
        cat.walkPhase += dt * (sp * 0.105);
      } else {
        cat.state = mouse.inside && dMouse < cat.detectR ? 'inspect' : 'sit';
      }
    }
  }

  function updatePhysics(dt, t) {
    if (mouse.inside) mouse.stillTime += dt;
    if (yarn.activeTimer > 0) yarn.activeTimer = Math.max(0, yarn.activeTimer - dt);
    if (Math.hypot(yarn.vx, yarn.vy) > 1.5) {
      yarn.x += yarn.vx * dt; yarn.y += yarn.vy * dt; yarn.rot += yarn.vx * dt * 0.085;
      yarn.vx *= Math.pow(0.22, dt); yarn.vy *= Math.pow(0.22, dt);
      if (yarn.x < 70 || yarn.x > W - 70) { yarn.x = clamp(yarn.x, 70, W - 70); yarn.vx *= -0.7; }
      if (yarn.y < FLOOR_Y + 24 || yarn.y > H - 24) { yarn.y = clamp(yarn.y, FLOOR_Y + 24, H - 24); yarn.vy *= -0.7; }
    }
    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].r += dt * 42; ripples[i].alpha -= dt * 1.1;
      if (ripples[i].alpha <= 0) ripples.splice(i, 1);
    }
    updateCat(miso, biscuit, dt, t);
    updateCat(biscuit, miso, dt, t);
    if (miso.state !== 'box' && biscuit.state !== 'box' && miso.state !== 'nap') {
      const dx = biscuit.x - miso.x, dy = biscuit.y - miso.y, d = Math.hypot(dx, dy);
      if (d > 0.1 && d < 76) {
        const push = (76 - d) * 0.5;
        biscuit.x = clamp(biscuit.x + (dx / d) * push, 78, W - 74);
        miso.x = clamp(miso.x - (dx / d) * push, 78, W - 74);
      }
    }
  }

  function render(t) {
    syncTheme();
    const pal = PALETTES[theme], fill = paperPattern || pal.paper;
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, W, H);
    drawRoomBackdrop(ctx, pal, fill, t);

    for (const rp of ripples) {
      ctx.save();
      ctx.globalAlpha = clamp(rp.alpha, 0, 1);
      inkBlob(ctx, rp.x, rp.y, rp.r, rp.r * 0.45, { seed: Math.round(rp.x + rp.y), amp: 0.4, width: 1.25, color: pal.inkSoft });
      ctx.restore();
    }

    drawBoxBack(ctx, pal, fill);
    for (const cat of cats) if (cat.state === 'box') drawBoxCat(ctx, cat, pal, fill, t);
    drawBoxFront(ctx, pal, fill);

    const floorItems = [{ kind: 'yarn', y: yarn.y }];
    for (const cat of cats) if (cat.state !== 'box') floorItems.push({ kind: 'cat', cat, y: cat.y });
    floorItems.sort((a, b) => a.y - b.y);

    for (const item of floorItems) {
      if (item.kind === 'yarn') {
        drawYarn(ctx, yarn, pal, fill);
      } else {
        const c = item.cat;
        if (c.state === 'nap') drawCurledNapCat(ctx, c, pal, fill, t);
        else if (c.state === 'walk') drawWalkingCat(ctx, c, pal, fill, t);
        else drawSeatedCat(ctx, c, pal, fill, t);

        if (c.markTimer > 0 && c.mark) {
          ctx.save();
          ctx.globalAlpha = clamp(c.markTimer * 1.4, 0, 1);
          const mx = c.x + c.dir * 8, my = c.y - 68;
          if (c.mark === '!') {
            inkStroke(ctx, [['M', mx, my - 10], ['L', mx, my - 2]], { seed: 401, amp: 0.25, width: 1.9, color: pal.ink });
            inkBlob(ctx, mx, my + 2.5, 1.3, 1.3, { seed: 402, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
          } else {
            inkStroke(ctx, [['M', mx - 3, my - 9], ['C', mx - 3, my - 14, mx + 4, my - 14, mx + 3, my - 8], ['Q', mx, my - 5, mx, my - 2]], { seed: 403, amp: 0.25, width: 1.8, color: pal.ink });
            inkBlob(ctx, mx, my + 2.5, 1.2, 1.2, { seed: 404, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
          }
          ctx.restore();
        }
      }
    }
    ctx.restore();
  }

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) { render(0); return; }

  let raf = 0, lastTs = 0, elapsed = 0, visible = true, inView = true;
  const loop = (ts) => {
    raf = 0;
    if (!visible || !inView) return;
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts; elapsed += dt;
    updatePhysics(dt, elapsed);
    render(elapsed);
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && visible && inView) { lastTs = 0; raf = requestAnimationFrame(loop); } };

  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) kick(); });
  if ('IntersectionObserver' in window) {
    new IntersectionObserver((entries) => { inView = entries[0] ? entries[0].isIntersecting : true; if (inView) kick(); }, { threshold: 0.05 }).observe(canvas);
  }
  kick();
}
