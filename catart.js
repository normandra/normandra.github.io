// @ferk248 Callipeg-inspired 2D animation renderer: oversized V-notched round heads,
// chalky dry-brush grey washes, rough construction pencil underdrawing, bold ink outlines,
// wide half-lidded pale-yellow eyes, and stepped 10 FPS full-body squash-and-stretch.

const CEL = 240;
const CX = 120;
const FOOT_Y = 190;

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return (s - Math.floor(s)) * 2 - 1;
}

function penWobble(seed, u) {
  return (Math.sin(u * 3.9 + seed * 1.7) * 0.62 + Math.cos(u * 8.7 - seed * 2.1) * 0.38) * 0.72 +
    Math.sin(u * 21.0 + seed * 5.3) * 0.24;
}

function buildWobblyPts(segs, seed = 1, amp = 0.75, closed = false) {
  const pts = [];
  let cx = 0, cy = 0, uAcc = 0;
  const pushPt = (x, y, nx, ny, u) => {
    const off = penWobble(seed, u) * amp;
    pts.push([x + nx * off, y + ny * off]);
  };
  for (let s = 0; s < segs.length; s++) {
    const seg = segs[s], cmd = seg[0];
    if (cmd === 'M') { cx = seg[1]; cy = seg[2]; pts.push([cx, cy]); }
    else if (cmd === 'L') {
      const x1 = seg[1], y1 = seg[2], len = Math.hypot(x1 - cx, y1 - cy), steps = Math.max(2, Math.ceil(len / 8));
      const nx = len > 0.01 ? -(y1 - cy) / len : 0, ny = len > 0.01 ? (x1 - cx) / len : 0;
      for (let i = 1; i <= steps; i++) {
        const t = i / steps; uAcc += len / steps / 18;
        pushPt(lerp(cx, x1, t), lerp(cy, y1, t), nx, ny, uAcc);
      }
      cx = x1; cy = y1;
    } else if (cmd === 'Q') {
      const qx = seg[1], qy = seg[2], x1 = seg[3], y1 = seg[4];
      const approx = Math.hypot(qx - cx, qy - cy) + Math.hypot(x1 - qx, y1 - qy), steps = Math.max(4, Math.ceil(approx / 7));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const px = mt * mt * cx + 2 * mt * t * qx + t * t * x1, py = mt * mt * cy + 2 * mt * t * qy + t * t * y1;
        const tx = 2 * mt * (qx - cx) + 2 * t * (x1 - qx), ty = 2 * mt * (qy - cy) + 2 * t * (y1 - qy), tl = Math.hypot(tx, ty) || 1;
        uAcc += approx / steps / 18;
        pushPt(px, py, -ty / tl, tx / tl, uAcc);
      }
      cx = x1; cy = y1;
    } else if (cmd === 'C') {
      const c1x = seg[1], c1y = seg[2], c2x = seg[3], c2y = seg[4], x1 = seg[5], y1 = seg[6];
      const approx = Math.hypot(c1x - cx, c1y - cy) + Math.hypot(c2x - c1x, c2y - c1y) + Math.hypot(x1 - c2x, y1 - c2y);
      const steps = Math.max(5, Math.ceil(approx / 7));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps, mt = 1 - t;
        const px = mt * mt * mt * cx + 3 * mt * mt * t * c1x + 3 * mt * t * t * c2x + t * t * t * x1;
        const py = mt * mt * mt * cy + 3 * mt * mt * t * c1y + 3 * mt * t * t * c2y + t * t * t * y1;
        const tx = 3 * mt * mt * (c1x - cx) + 6 * mt * t * (c2x - c1x) + 3 * t * t * (x1 - c2x);
        const ty = 3 * mt * mt * (c1y - cy) + 6 * mt * t * (c2y - c1y) + 3 * t * t * (y1 - c2y), tl = Math.hypot(tx, ty) || 1;
        uAcc += approx / steps / 18;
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

function brushPath(ctx, segs, opts = {}) {
  const { seed = 1, amp = 0.72, width = 2.8, color = null, fill = null, closed = false, boil = 0 } = opts;
  const pts = buildWobblyPts(segs, seed + boil * 3.1, amp, closed);
  traceSmooth(ctx, pts, closed);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (color) {
    ctx.strokeStyle = color;
    ctx.lineCap = ctx.lineJoin = 'round';
    ctx.lineWidth = width;
    ctx.stroke();
  }
}

function createChalkPattern(ctx, baseHex, seed) {
  const tile = document.createElement('canvas');
  tile.width = tile.height = 96;
  const g = tile.getContext('2d');
  g.fillStyle = baseHex;
  g.fillRect(0, 0, 96, 96);

  // Subtle dry-brush chalk tooth & pale sponge streaks matching Callipeg rough wash.
  for (let i = 0; i < 380; i++) {
    const x = ((hash1(i * 1.9 + seed) + 1) * 0.5) * 96;
    const y = ((hash1(i * 3.1 + seed * 2) + 1) * 0.5) * 96;
    const r = 0.6 + ((hash1(i * 4.7) + 1) * 0.5) * 1.9;
    g.fillStyle = i % 3 === 0 ? 'rgba(255,255,255,0.12)' : 'rgba(0,0,0,0.045)';
    g.beginPath();
    g.arc(x, y, r, 0, Math.PI * 2);
    g.fill();
  }
  for (let i = 0; i < 26; i++) {
    const x = ((hash1(i * 6.3 + seed) + 1) * 0.5) * 96;
    const y = ((hash1(i * 2.7 + seed) + 1) * 0.5) * 96;
    const len = 8 + ((hash1(i * 5.1) + 1) * 0.5) * 14;
    const ang = hash1(i * 3.9) * 0.45 - 0.35;
    g.strokeStyle = i % 2 === 0 ? 'rgba(255,255,255,0.11)' : 'rgba(0,0,0,0.035)';
    g.lineWidth = 2.6;
    g.lineCap = 'round';
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    g.stroke();
  }
  return ctx.createPattern(tile, 'repeat');
}

// Giant rounded V-notched @ferk248 cat head with rough pencil construction arcs,
// forehead 'M' tabby marks, wide half-lidded pale-yellow eyes, and deadpan dash mouth.
function drawFerkHead(ctx, cx, cy, opts) {
  const {
    dir = 1, turn = 0.25, tilt = 0, sleepy = false, wide = false, focus = false,
    lookX = 0, lookY = 0, earPerch = 0, tabby = true, collarDot = false,
    wash, pal, boil = 0, seed = 11, scale = 1,
  } = opts;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);
  ctx.rotate(tilt);

  // Perspective shift for 3/4 head rotation across rounded head sphere.
  const shift = clamp(turn, -0.75, 0.75) * 11;
  const notchX = shift * 0.52;
  const earRise = 39 + earPerch * 3;
  const farPeakH = earRise + Math.abs(shift) * 0.25;
  const nearPeakH = earRise - Math.abs(shift) * 0.15;
  const leftPeakY = -(turn >= 0 ? farPeakH : nearPeakH);
  const rightPeakY = -(turn >= 0 ? nearPeakH : farPeakH);

  // Outer giant V-notched head contour (continuous rounded cheeks -> ear hills -> center V notch).
  const headSegs = [
    ['M', notchX, -22 - earPerch * 1.5],
    ['C', notchX - 8, -33, -24 + shift * 0.2, leftPeakY - 2, -29 + shift * 0.15, leftPeakY + 6],
    ['C', -35, -18, -39, 4, -33, 17],
    ['C', -25, 29, 25, 29, 33, 17],
    ['C', 39, 4, 35, -18, 29 + shift * 0.15, rightPeakY + 6],
    ['C', 24 + shift * 0.2, rightPeakY - 2, notchX + 8, -33, notchX, -22 - earPerch * 1.5],
  ];

  // 1. Loose faint rough construction pencil oval & ear guide arcs beneath ink.
  ctx.save();
  ctx.strokeStyle = pal.sketch;
  ctx.lineWidth = 1.05;
  ctx.beginPath();
  ctx.ellipse(0, 2, 34, 24, 0, 0, Math.PI * 2);
  ctx.stroke();
  brushPath(ctx, [
    ['M', -29 + shift * 0.2, leftPeakY + 9],
    ['Q', -38, 2, -31, 19],
    ['Q', 0, 31, 31, 19],
  ], { seed: seed + 2, amp: 1.05, width: 0.95, color: pal.sketch, boil });
  ctx.restore();

  // 2. Chalky dry-brush grey wash + bold organic charcoal outline.
  brushPath(ctx, headSegs, {
    seed,
    amp: 0.85,
    width: 3.1,
    color: pal.ink,
    fill: wash,
    closed: true,
    boil,
  });

  // 3. Graphic tabby forehead 'M' + flanking curve ticks (@ferk248 signature!).
  const fx = shift * 0.65;
  if (tabby) {
    brushPath(ctx, [
      ['M', fx - 10, -8],
      ['L', fx - 5.5, -19],
      ['L', fx, -11],
      ['L', fx + 5.5, -19],
      ['L', fx + 10, -8],
    ], { seed: seed + 17, amp: 0.45, width: 2.1, color: pal.ink, boil });
    brushPath(ctx, [['M', fx - 16, -9], ['Q', fx - 14, -15, fx - 11, -18]], { seed: seed + 19, amp: 0.35, width: 1.75, color: pal.ink, boil });
    brushPath(ctx, [['M', fx + 16, -9], ['Q', fx + 14, -15, fx + 11, -18]], { seed: seed + 23, amp: 0.35, width: 1.75, color: pal.ink, boil });
  } else {
    // Miso: softer minimal brow ticks (no harsh M, keeping siblings distinct).
    brushPath(ctx, [['M', fx - 9, -12], ['Q', fx - 6, -15, fx - 3, -12]], { seed: seed + 25, amp: 0.3, width: 1.7, color: pal.ink, boil });
    brushPath(ctx, [['M', fx + 3, -12], ['Q', fx + 6, -15, fx + 9, -12]], { seed: seed + 27, amp: 0.3, width: 1.7, color: pal.ink, boil });
  }

  // 4. Eyes: either sweeping horizontal curved sleepy lashes or wide half-lidded pale-yellow eyes!
  const eyeCenterY = 2 + lookY * 2.5;
  const lx = fx - 14.5 + (turn < 0 ? 1.5 : 0);
  const rx = fx + 14.5 + (turn > 0 ? -1.5 : 0);
  const lScale = clamp(1.0 + turn * 0.18, 0.72, 1.05);
  const rScale = clamp(1.0 - turn * 0.18, 0.72, 1.05);

  if (sleepy) {
    for (const [ex, es, eSeed] of [[lx, lScale, 31], [rx, rScale, 37]]) {
      const ew = 12 * es;
      brushPath(ctx, [
        ['M', ex - ew, eyeCenterY - 1.5],
        ['Q', ex, eyeCenterY + 3.2, ex + ew, eyeCenterY - 1.5],
      ], { seed: seed + eSeed, amp: 0.4, width: 2.6, color: pal.ink, boil });
    }
  } else {
    const eh = wide ? 6.8 : focus ? 3.5 : 4.4;
    const ewBase = wide ? 10.5 : 11.2;
    const pShiftX = clamp(lookX * 3.2, -3.5, 3.5);
    const pShiftY = clamp(lookY * 1.4, -1.2, 1.4);

    for (const [ex, es, eSeed] of [[lx, lScale, 41], [rx, rScale, 47]]) {
      const ew = ewBase * es;
      const topY = eyeCenterY - (wide ? eh : eh * 0.52);
      const botY = eyeCenterY + eh;
      // Pale-yellow iris wash fill + lower lid outline
      brushPath(ctx, [
        ['M', ex - ew, topY + 0.5],
        ['Q', ex, topY - (wide ? 3.5 : 0.8), ex + ew, topY + 0.5],
        ['C', ex + ew * 0.9, botY + 1.5, ex - ew * 0.9, botY + 1.5, ex - ew, topY + 0.5],
      ], { seed: seed + eSeed, amp: 0.35, width: 1.9, color: pal.ink, fill: pal.eyeYellow, closed: true, boil });

      // Heavy flat deadpan upper eyelid stroke
      brushPath(ctx, [
        ['M', ex - ew - 1.2, topY + 0.4],
        ['Q', ex, topY - (wide ? 3.0 : 0.2), ex + ew + 1.2, topY + 0.4],
      ], { seed: seed + eSeed + 2, amp: 0.35, width: 2.5, color: pal.ink, boil });

      // Small black dot pupil
      const pr = wide ? 1.8 : 2.15;
      ctx.fillStyle = pal.ink;
      ctx.beginPath();
      ctx.arc(ex + pShiftX * es, lerp(topY, botY, 0.52) + pShiftY, pr, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // 5. Tiny deadpan dash mouth (no nose triangle!) + bold short cheek whisker ticks.
  const mx = fx + shift * 0.15;
  brushPath(ctx, [['M', mx - 3.2, 14.2], ['Q', mx, 13.4, mx + 3.2, 14.6]], {
    seed: seed + 59, amp: 0.25, width: 1.95, color: pal.ink, boil,
  });

  // Short cheek whisker ticks cutting inward from left and right cheek outlines.
  [
    [['M', -36, 7], ['L', -24, 9.5]],
    [['M', -35, 13.5], ['L', -25, 15.5]],
    [['M', 36, 7], ['L', 24, 9.5]],
    [['M', 35, 13.5], ['L', 25, 15.5]],
  ].forEach((w, i) => brushPath(ctx, w, { seed: seed + 61 + i * 3, amp: 0.3, width: 1.9, color: pal.ink, boil }));

  // Subtle collar-bell circle tucked under chin for Miso when awake/upright.
  if (collarDot) {
    brushPath(ctx, [
      ['M', mx - 3, 25], ['C', mx - 3, 22, mx + 3, 22, mx + 3, 25],
      ['C', mx + 3, 28, mx - 3, 28, mx - 3, 25],
    ], { seed: seed + 83, amp: 0.2, width: 1.7, color: pal.ink, fill: pal.eyeYellow, closed: true, boil });
  }

  void dir;
  ctx.restore();
}

// Draw striped curving @ferk248 tail with solid dark tip.
function drawFerkTail(ctx, pts, thickness, opts) {
  const { wash, pal, boil = 0, seed = 91, tabby = true } = opts;
  if (pts.length < 3) return;
  const n = pts.length;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const pPrev = pts[Math.max(0, i - 1)], pNext = pts[Math.min(n - 1, i + 1)];
    const dx = pNext[0] - pPrev[0], dy = pNext[1] - pPrev[1];
    const l = Math.hypot(dx, dy) || 1;
    const r = thickness * (i === n - 1 ? 0.88 : 1.0);
    left.push([pts[i][0] - (dy / l) * r, pts[i][1] + (dx / l) * r]);
    right.push([pts[i][0] + (dy / l) * r, pts[i][1] - (dx / l) * r]);
  }
  const segs = [['M', left[0][0], left[0][1]]];
  for (let i = 1; i < n; i++) segs.push(['L', left[i][0], left[i][1]]);
  const tip = pts[n - 1];
  segs.push(['Q', tip[0] + (tip[0] - pts[n - 2][0]) * 0.45, tip[1] + (tip[1] - pts[n - 2][1]) * 0.45, right[n - 1][0], right[n - 1][1]]);
  for (let i = n - 2; i >= 0; i--) segs.push(['L', right[i][0], right[i][1]]);

  brushPath(ctx, segs, { seed, amp: 0.65, width: 2.6, color: pal.ink, fill: wash, closed: true, boil });

  // Dark tail tip + graphic tabby stripe ticks across tail body.
  ctx.fillStyle = pal.ink;
  ctx.beginPath();
  ctx.arc(tip[0], tip[1], thickness * 0.92, 0, Math.PI * 2);
  ctx.fill();
  if (tabby) {
    for (let i = 1; i < n - 1; i++) {
      brushPath(ctx, [['M', lerp(pts[i][0], left[i][0], 0.8), lerp(pts[i][1], left[i][1], 0.8)], ['L', pts[i][0], pts[i][1]]], {
        seed: seed + i * 7, amp: 0.25, width: 1.85, color: pal.ink, boil,
      });
    }
  }
}

export function createCatRenderer() {
  const cels = new Map();
  let patternCache = { theme: '', biscuit: null, miso: null };

  function ensureWashes(ctx, pal, themeKey) {
    if (patternCache.theme !== themeKey) {
      patternCache = {
        theme: themeKey,
        biscuit: createChalkPattern(ctx, pal.washBiscuit, 13),
        miso: createChalkPattern(ctx, pal.washMiso, 41),
      };
    }
    return patternCache;
  }

  function renderFerkCel(ctx, cat, pal, t, themeKey) {
    const washes = ensureWashes(ctx, pal, themeKey);
    const wash = cat.tabby ? washes.biscuit : washes.miso;
    const f = cat.dir >= 0 ? 1 : -1;
    const pose = cat.pose || 'sit';
    const isResting = pose === 'nap' || pose === 'sit' || pose === 'pet' || pose === 'inspect' || pose === 'watch';
    const boil = isResting ? 0 : (cat.animFrame || Math.floor(t * 10)) % 3;
    const turn = clamp((cat.lookX || 0) * 0.85 + f * 0.24, -0.75, 0.75);
    const seed = cat.seed || 17;

    ctx.clearRect(0, 0, CEL, CEL);

    if (pose === 'nap') {
      // Iconic @ferk248 curled loaf pose (step_9_shot_2.png).
      const breath = Math.sin(t * 1.45 + seed) * 2.2;
      const tailWig = Math.sin(t * 0.9 + seed) * 2.5;
      const bx = CX - f * 8, by = FOOT_Y - 12;

      ctx.save();
      // Loose faint construction circle around curled loaf rump
      ctx.strokeStyle = pal.sketch;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.ellipse(bx - f * 6, by - 13, 33, 21, 0, 0, Math.PI * 2);
      ctx.stroke();

      // Curled chalk-washed loaf body
      const loafSegs = [
        ['M', bx - f * 35, by - 4],
        ['C', bx - f * 44, by - 26 - breath, bx - f * 18, by - 42 - breath, bx + f * 12, by - 36 - breath],
        ['C', bx + f * 34, by - 30 - breath, bx + f * 38, by - 10, bx + f * 26, by],
        ['Q', bx, by + 4, bx - f * 35, by - 4],
      ];
      brushPath(ctx, loafSegs, { seed: seed + 10, amp: 0.85, width: 2.9, color: pal.ink, fill: wash, closed: true, boil: 0 });

      // Graphic tabby back stripes / zig-zag spine marks
      if (cat.tabby) {
        brushPath(ctx, [
          ['M', bx - f * 24, by - 26 - breath * 0.6],
          ['L', bx - f * 20, by - 34 - breath * 0.8],
          ['L', bx - f * 14, by - 27 - breath * 0.7],
          ['L', bx - f * 9, by - 35 - breath * 0.9],
          ['L', bx - f * 3, by - 28 - breath * 0.7],
        ], { seed: seed + 14, amp: 0.4, width: 2.2, color: pal.ink, boil: 0 });
        brushPath(ctx, [['M', bx - f * 22, by - 16], ['L', bx - f * 20, by - 21]], { seed: seed + 15, amp: 0.25, width: 1.8, color: pal.ink });
        brushPath(ctx, [['M', bx - f * 13, by - 14], ['L', bx - f * 12, by - 19]], { seed: seed + 16, amp: 0.25, width: 1.8, color: pal.ink });
      }

      // Curled striped tail wrapping in front of rump with dark tip
      drawFerkTail(ctx, [
        [bx - f * 28, by - 2],
        [bx - f * 36, by - 8],
        [bx - f * 30, by - 18 + tailWig * 0.3],
        [bx - f * 19, by - 15 + tailWig * 0.4],
      ], 4.4, { wash, pal, boil: 0, seed: seed + 19, tabby: cat.tabby });

      // Heavy grounded ink shadow line beneath loaf & tucked paw
      brushPath(ctx, [['M', bx - 30, by + 2], ['L', bx + 28, by + 2]], { seed: seed + 21, amp: 0.5, width: 3.3, color: pal.ink });

      // Giant sleeping head tucked softly forward on the loaf
      drawFerkHead(ctx, bx + f * 22, by - 20 - breath * 0.25, {
        dir: f, turn: f * 0.22, tilt: f * -0.05, sleepy: true, tabby: cat.tabby,
        wash, pal, boil: 0, seed: seed + 31, scale: 0.88,
      });
      ctx.restore();
    } else if (pose === 'walk' || pose === 'flee' || pose === 'zoomies' || pose === 'stalk' || pose === 'wiggle') {
      // Full-body 8-frame squash-and-stretch quadruped bounce + head follow-through lag!
      const isFast = pose === 'flee' || pose === 'zoomies';
      const isStalk = pose === 'stalk' || pose === 'wiggle';
      const isWig = pose === 'wiggle';
      const wp = cat.walkPhase || 0;
      const bounce = isStalk ? 0 : Math.abs(Math.sin(wp)) * (isFast ? 7 : 4.5);
      const sqX = isStalk ? 1.14 : (1.0 + Math.cos(wp * 2) * (isFast ? 0.08 : 0.04));
      const sqY = isStalk ? 0.72 : (1.0 - Math.cos(wp * 2) * (isFast ? 0.08 : 0.04));
      const wigY = isWig ? Math.sin(t * 28) * 3 : 0;
      const tailWave = Math.sin(t * (isFast ? 7 : isWig ? 11 : 3.2) + seed) * 8;
      const by = FOOT_Y - 10 - bounce;

      // Trailing striped tail
      const tPts = pose === 'flee'
        ? [[CX - f * 24, by - 8], [CX - f * 42, by - 2], [CX - f * 56, by + 4], [CX - f * 64, by + 1]]
        : isStalk
          ? [[CX - f * 26, by - 6 + wigY], [CX - f * 44, by - 2 + tailWave * 0.4], [CX - f * 58, by - 4 + tailWave], [CX - f * 66, by - 12 + tailWave]]
          : [[CX - f * 24, by - 14], [CX - f * 38, by - 26], [CX - f * 44 + tailWave * 0.3, by - 42], [CX - f * 36 + tailWave * 0.6, by - 48]];
      drawFerkTail(ctx, tPts, 4.3, { wash, pal, boil, seed: seed + 101, tabby: cat.tabby });

      // Stubby rounded stepping legs (far pair first, then body, then near pair)
      const drawStubLeg = (lx, phase, lSeed) => {
        const sx = f * Math.sin(phase) * (isStalk ? 4 : isFast ? 14 : 9);
        const lift = isStalk ? 0 : Math.max(0, Math.cos(phase)) * (isFast ? 9 : 6);
        const fx = lx + sx, fy = FOOT_Y - 2 - lift;
        brushPath(ctx, [
          ['M', lx - f * 4.5, by - 6],
          ['Q', fx - f * 5, fy + 2, fx + f * 1.5, fy],
          ['Q', fx + f * 5.5, fy + 2, lx + f * 4.5, by - 6],
        ], { seed: lSeed, amp: 0.45, width: 2.5, color: pal.ink, fill: wash, closed: true, boil });
      };

      drawStubLeg(CX - f * 14, wp + Math.PI * 0.7, seed + 111);
      drawStubLeg(CX + f * 12, wp + Math.PI * 1.7, seed + 113);

      // Compact pill/loaf walking body with squash-and-stretch
      ctx.save();
      ctx.translate(CX, by - 14);
      ctx.scale(f * sqX, sqY);
      const bodySegs = [
        ['M', -28, 2],
        ['C', -32, -16, -12, -24, 12, -20],
        ['C', 30, -16, 32, 4, 24, 12],
        ['Q', 0, 16, -24, 12],
        ['Q', -29, 8, -28, 2],
      ];
      brushPath(ctx, bodySegs, { seed: seed + 121, amp: 0.75, width: 2.85, color: pal.ink, fill: wash, closed: true, boil });
      if (cat.tabby) {
        brushPath(ctx, [['M', -6, -21], ['L', -4, -14]], { seed: seed + 123, amp: 0.25, width: 1.9, color: pal.ink, boil });
        brushPath(ctx, [['M', 4, -20], ['L', 5, -13]], { seed: seed + 125, amp: 0.25, width: 1.9, color: pal.ink, boil });
      }
      ctx.restore();

      drawStubLeg(CX - f * 10, wp, seed + 131);
      drawStubLeg(CX + f * 15, wp + Math.PI, seed + 137);

      // Oversized head bobbing with subtle 1-frame follow-through
      const headLagY = Math.sin(wp * 2 - 0.7) * (isFast ? 3.5 : 2.0);
      drawFerkHead(ctx, CX + f * 24, by - (isStalk ? 20 : 30) + headLagY, {
        dir: f, turn: f * 0.58 + (cat.lookX || 0) * 0.2,
        tilt: f * (isStalk ? 0.08 : (cat.headTilt || 0) * 0.5),
        wide: pose === 'flee', focus: isStalk,
        lookX: cat.lookX, lookY: cat.lookY, earPerch: pose === 'flee' ? -1 : isStalk ? -0.5 : 0.2,
        tabby: cat.tabby, collarDot: cat.collarDot, wash, pal, boil, seed: seed + 149, scale: 0.82,
      });
    } else if (pose === 'pounce' || pose === 'hop') {
      const pt = clamp(cat.pounceT || 0.4, 0, 1);
      const arcY = 4 * pt * (1 - pt) * 32;
      const pitch = lerp(-0.34, 0.28, pt) * f;
      const by = FOOT_Y - 22 - arcY;

      ctx.save();
      ctx.translate(CX, by);
      ctx.rotate(pitch);
      drawFerkTail(ctx, [[0 - f * 24, 0], [0 - f * 44, -3], [0 - f * 60, -8]], 4.2, { wash, pal, boil, seed: seed + 161, tabby: cat.tabby });
      // Outstretched front & hind stubby paws + stretched loaf torso
      brushPath(ctx, [['M', f * 16, -2], ['Q', f * 36, -6, f * 38, 2], ['Q', f * 30, 8, f * 14, 6]], { seed: seed + 163, amp: 0.4, width: 2.5, color: pal.ink, fill: wash, closed: true, boil });
      brushPath(ctx, [['M', -f * 18, 2], ['Q', -f * 36, 6, -f * 36, 12], ['Q', -f * 26, 15, -f * 14, 8]], { seed: seed + 165, amp: 0.4, width: 2.5, color: pal.ink, fill: wash, closed: true, boil });
      brushPath(ctx, [
        ['M', -f * 24, -8], ['C', -f * 14, -18, f * 16, -18, f * 24, -6],
        ['C', f * 28, 4, f * 16, 10, -f * 16, 10], ['C', -f * 26, 8, -f * 28, -2, -f * 24, -8],
      ], { seed: seed + 167, amp: 0.75, width: 2.85, color: pal.ink, fill: wash, closed: true, boil });
      drawFerkHead(ctx, f * 24, -14, {
        dir: f, turn: f * 0.55, wide: true, tabby: cat.tabby, collarDot: cat.collarDot,
        wash, pal, boil, seed: seed + 173, scale: 0.82,
      });
      ctx.restore();
    } else if (pose === 'eat' || pose === 'scratch') {
      const isEat = pose === 'eat';
      const bob = isEat ? Math.sin(t * 10 + seed) * 3.5 : Math.sin(t * 11 + seed) * 5;
      const by = FOOT_Y - 8;

      drawFerkTail(ctx, [
        [CX - f * 20, by - 8], [CX - f * 36, by - 16], [CX - f * 42, by - 32 + bob * 0.4], [CX - f * 34, by - 40 + bob * 0.5],
      ], 4.3, { wash, pal, boil, seed: seed + 181, tabby: cat.tabby });

      if (isEat) {
        // Low leaned eating loaf
        brushPath(ctx, [
          ['M', CX - f * 26, by - 4],
          ['C', CX - f * 28, by - 28, CX + f * 12, by - 28, CX + f * 24, by - 6],
          ['Q', CX, by + 4, CX - f * 26, by - 4],
        ], { seed: seed + 183, amp: 0.75, width: 2.85, color: pal.ink, fill: wash, closed: true, boil });
        brushPath(ctx, [['M', CX - 24, by + 2], ['L', CX + 24, by + 2]], { seed: seed + 185, amp: 0.45, width: 3.2, color: pal.ink });
        drawFerkHead(ctx, CX + f * 22, by - 12 + bob, {
          dir: f, turn: f * 0.52, tilt: f * 0.32, sleepy: true, tabby: cat.tabby,
          wash, pal, boil, seed: seed + 187, scale: 0.80,
        });
      } else {
        // Stretched upright scratching torso + raking paws
        brushPath(ctx, [
          ['M', CX - f * 18, by],
          ['C', CX - f * 24, by - 32, CX - f * 10, by - 58, CX + f * 10, by - 54],
          ['C', CX + f * 24, by - 44, CX + f * 20, by - 14, CX + f * 14, by],
        ], { seed: seed + 191, amp: 0.75, width: 2.85, color: pal.ink, fill: wash, closed: true, boil });
        brushPath(ctx, [['M', CX + f * 12, by - 42], ['Q', CX + f * 30, by - 52 + bob, CX + f * 28, by - 44 + bob], ['Q', CX + f * 22, by - 36 + bob, CX + f * 10, by - 34]], {
          seed: seed + 193, amp: 0.4, width: 2.5, color: pal.ink, fill: wash, closed: true, boil,
        });
        brushPath(ctx, [['M', CX - 18, by + 2], ['L', CX + 18, by + 2]], { seed: seed + 195, amp: 0.45, width: 3.2, color: pal.ink });
        drawFerkHead(ctx, CX + f * 8, by - 66, {
          dir: f, turn: f * 0.45, tilt: f * -0.1, tabby: cat.tabby, collarDot: cat.collarDot,
          lookX: f * 0.5, lookY: -0.3, wash, pal, boil, seed: seed + 197, scale: 0.80,
        });
      }
    } else {
      // Iconic @ferk248 upright bell/pear seated pose (step_7.png) — covers sit, watch, inspect, reach, pet, groom, startled.
      const isStartled = pose === 'startled';
      const isPet = pose === 'pet';
      const isGroom = pose === 'groom';
      const isReach = pose === 'reach';
      const hopY = isStartled ? 12 : 0;
      const sqX = isPet ? 1.07 : isStartled ? 0.92 : 1.0;
      const sqY = isPet ? 0.94 : isStartled ? 1.12 : 1.0;
      const tailWag = Math.sin(t * (isPet ? 3.5 : pose === 'inspect' ? 4.5 : 1.8) + seed) * 5;
      const by = FOOT_Y - 4 - hopY;

      // S-curved striped tail with solid dark tip sweeping gracefully out behind
      drawFerkTail(ctx, [
        [CX - f * 20, by - 2],
        [CX - f * 36, by - 3],
        [CX - f * 41 - tailWag * 0.4, by - 20],
        [CX - f * 36 - tailWag * 0.8, by - 36],
        [CX - f * 44 - tailWag, by - 42],
      ], 4.4, { wash, pal, boil, seed: seed + 201, tabby: cat.tabby });

      // Compact heavy-bottomed bell/pear body
      ctx.save();
      ctx.translate(CX, by);
      ctx.scale(sqX, sqY);

      ctx.strokeStyle = pal.sketch;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.ellipse(-f * 2, -21, 24, 22, 0, 0, Math.PI * 2);
      ctx.stroke();

      const sitBody = [
        ['M', -f * 24, 0],
        ['C', -f * 28, -22, -f * 14, -44, 0, -45],
        ['C', f * 16, -45, f * 24, -22, f * 22, 0],
        ['Q', 0, 4, -f * 24, 0],
      ];
      brushPath(ctx, sitBody, { seed: seed + 211, amp: 0.78, width: 2.95, color: pal.ink, fill: wash, closed: true, boil });

      // Graphic tabby side ticks & bold chest border line (step_7.png!)
      if (cat.tabby) {
        brushPath(ctx, [['M', -f * 24, -18], ['L', -f * 16, -16]], { seed: seed + 213, amp: 0.25, width: 1.85, color: pal.ink, boil });
        brushPath(ctx, [['M', -f * 25, -10], ['L', -f * 17, -9]], { seed: seed + 215, amp: 0.25, width: 1.85, color: pal.ink, boil });
        brushPath(ctx, [['M', -f * 24, -3], ['L', -f * 17, -3]], { seed: seed + 217, amp: 0.25, width: 1.85, color: pal.ink, boil });
      }
      brushPath(ctx, [['M', -f * 16, -32], ['Q', f * 4, -34, f * 18, -28]], { seed: seed + 219, amp: 0.35, width: 1.85, color: pal.ink, boil });

      // Heavy grounded ink shadow line beneath seated base
      brushPath(ctx, [['M', -24, 2], ['L', 22, 2]], { seed: seed + 221, amp: 0.45, width: 3.4, color: pal.ink });

      // Stubby paw animations for reach & groom
      if (isReach) {
        const rw = Math.sin(t * 5.2) * 4;
        brushPath(ctx, [
          ['M', f * 14, -22], ['Q', f * 32, -32 + rw, f * 34, -24 + rw],
          ['Q', f * 30, -17 + rw, f * 16, -15],
        ], { seed: seed + 223, amp: 0.4, width: 2.5, color: pal.ink, fill: wash, closed: true, boil });
      } else if (isGroom) {
        const lk = Math.sin(t * 6.5) * 3;
        brushPath(ctx, [
          ['M', f * 12, -24], ['Q', f * 24, -38 + lk, f * 18, -44 + lk],
          ['Q', f * 10, -44 + lk, f * 8, -26],
        ], { seed: seed + 225, amp: 0.4, width: 2.5, color: pal.ink, fill: wash, closed: true, boil });
      }
      ctx.restore();

      // Giant rounded V-notched head leaned gently forward in signature @ferk248 posture
      const hShiftX = f * (isReach ? 10 : isGroom ? 6 : 8) + (isPet ? Math.sin(t * 5) * 2.5 : 0);
      const hTilt = f * (isPet ? 0.16 : isGroom ? 0.24 : 0.08) + (cat.headTilt || 0) * 0.6;
      drawFerkHead(ctx, CX + hShiftX, by - 56 * sqY, {
        dir: f,
        turn: clamp(f * 0.28 + (cat.lookX || 0) * 0.42, -0.7, 0.7),
        tilt: hTilt,
        sleepy: isPet || isGroom || (cat.blink || 0) > 0,
        wide: isStartled,
        lookX: cat.lookX,
        lookY: cat.lookY,
        earPerch: isStartled ? 1 : isPet ? -0.5 : 0,
        tabby: cat.tabby,
        collarDot: cat.collarDot,
        wash, pal, boil, seed: seed + 241, scale: 0.88,
      });
    }
  }

  return {
    drawCat(mainCtx, cat, pal, t, themeKey) {
      const steppedFrame = cat.animFrame !== undefined ? cat.animFrame : Math.floor(t * 10);
      const steppedTime = steppedFrame / 10;
      const drawSize = 148 * (cat.scale || 1.0);

      // Headless / stub-canvas fast path (e.g., jsc 1200-frame anti-flicker harness without document.createElement).
      if (typeof document === 'undefined' || !document.createElement) {
        const tagY = (cat.pose === 'hop' || cat.pose === 'pounce') ? -46
          : cat.pose === 'eat' ? -34
          : cat.pose === 'scratch' ? -30
          : cat.pose === 'nap' ? -20
          : (cat.pose === 'stalk' || cat.pose === 'wiggle') ? -24
          : (cat.pose === 'walk' || cat.pose === 'flee' || cat.pose === 'zoomies') ? -56
          : -65;
        mainCtx.save();
        mainCtx.translate(cat.x, cat.y);
        mainCtx.scale(cat.dir >= 0 ? 1 : -1, 1);
        mainCtx.save();
        mainCtx.translate(0, tagY);
        mainCtx.restore();
        mainCtx.restore();
        return;
      }

      let entry = cels.get(cat.id);
      if (!entry) {
        const cCanvas = document.createElement('canvas');
        cCanvas.width = cCanvas.height = CEL;
        entry = { canvas: cCanvas, ctx: cCanvas.getContext('2d'), lastKey: '' };
        cels.set(cat.id, entry);
      }

      const poseKey = `${steppedFrame}:${cat.pose}:${cat.dir}:${(cat.blink || 0) > 0 ? 1 : 0}:${themeKey}`;
      if (entry.lastKey !== poseKey) {
        entry.lastKey = poseKey;
        renderFerkCel(entry.ctx, cat, pal, steppedTime, themeKey);
      }

      const footYRatio = FOOT_Y / CEL;
      mainCtx.drawImage(
        entry.canvas,
        cat.x - drawSize * 0.5,
        (cat.y + 10 * (cat.scale || 1)) - drawSize * footYRatio,
        drawSize,
        drawSize
      );
    },
  };
}
