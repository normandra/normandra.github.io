// Full-viewport 3D-to-2D Disney line-art simulation of Biscuit & Miso with utility-driven behavior.
import { createCatRenderer } from './cat3d.js';

const PALETTES = {
  light: { bg: '#faf9f5', ink: '#141413', soft: 'rgba(20,20,19,0.34)', glint: '#faf9f5' },
  dark: { bg: '#111110', ink: '#f3f2ed', soft: 'rgba(243,242,237,0.34)', glint: '#111110' },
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
  return (Math.sin(u * 4.3 + seed * 1.7) * 0.65 + Math.cos(u * 9.1 - seed * 2.3) * 0.35) * 0.72 +
    Math.sin(u * 23.0 + seed * 5.9) * 0.28 * 0.28;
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

function drawYarn(ctx, yarn, pal) {
  ctx.save();
  ctx.translate(yarn.x, yarn.y);
  ctx.scale(yarn.scale, yarn.scale);
  inkStroke(ctx, [['M', 6, 6], ['C', 17, 11, 25, 5, 34, 9], ['Q', 42, 12, 47, 8]], { seed: 71, amp: 0.38, width: 1.45, color: pal.soft });
  ctx.rotate(yarn.rot);
  inkBlob(ctx, 0, 0, 9.5, 9.2, { seed: 72, amp: 0.42, width: 1.85, color: pal.ink, fill: pal.bg });
  inkStroke(ctx, [['M', -6, -5], ['Q', 0, -1, 7, -3.5]], { seed: 73, amp: 0.28, width: 1.25, color: pal.ink });
  inkStroke(ctx, [['M', -8, 1], ['Q', 0, 4.5, 8, 0]], { seed: 74, amp: 0.28, width: 1.25, color: pal.ink });
  inkStroke(ctx, [['M', -3.5, -8], ['Q', 1.8, 0, -2.5, 8]], { seed: 75, amp: 0.28, width: 1.25, color: pal.ink });
  ctx.restore();
}

export function initBackgroundCats(canvas) {
  if (!canvas || !canvas.getContext) return;
  const ctx = canvas.getContext('2d');

  const catRenderer = createCatRenderer();
  let vw = window.innerWidth, vh = window.innerHeight, dpr = Math.min(window.devicePixelRatio || 1, 2);
  const wrapEl = document.querySelector('.wrap');
  let wrapRect = { left: vw * 0.25, right: vw * 0.75, top: 80, bottom: vh - 60 };
  let theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';

  const syncTheme = () => { theme = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light'; };

  function measureLayout() {
    vw = window.innerWidth; vh = window.innerHeight;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(vw * dpr);
    canvas.height = Math.round(vh * dpr);
    if (wrapEl) wrapRect = wrapEl.getBoundingClientRect();
  }
  measureLayout();
  window.addEventListener('resize', measureLayout, { passive: true });
  new MutationObserver(syncTheme).observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });

  const isDesktopLayout = () => vw >= 1040 && wrapRect.left > 125;

  function computePerches() {
    if (isDesktopLayout()) {
      const lx = clamp(wrapRect.left * 0.5, 62, wrapRect.left - 54);
      const rx = clamp(wrapRect.right + (vw - wrapRect.right) * 0.5, wrapRect.right + 54, vw - 62);
      return [
        { x: lx, y: vh - 46, zone: 'left' },
        { x: lx + 14, y: vh * 0.56, zone: 'left' },
        { x: lx - 8, y: Math.max(170, vh * 0.32), zone: 'left' },
        { x: rx, y: vh - 46, zone: 'right' },
        { x: rx - 12, y: vh * 0.58, zone: 'right' },
        { x: rx + 6, y: Math.max(175, vh * 0.34), zone: 'right' },
        { x: clamp(vw * 0.32, 90, vw - 90), y: vh - 34, zone: 'bottom' },
        { x: clamp(vw * 0.68, 90, vw - 90), y: vh - 34, zone: 'bottom' },
      ];
    }
    return [
      { x: clamp(vw * 0.2, 54, vw - 54), y: vh - 34, zone: 'bottom' },
      { x: clamp(vw * 0.45, 54, vw - 54), y: vh - 30, zone: 'bottom' },
      { x: clamp(vw * 0.78, 54, vw - 54), y: vh - 34, zone: 'bottom' },
      { x: clamp(vw * 0.62, 54, vw - 54), y: vh - 38, zone: 'bottom' },
    ];
  }

  let perches = computePerches();
  const clampWalkable = (x, y) => ({
    x: clamp(x, 54, vw - 54),
    y: clamp(y, isDesktopLayout() ? 140 : Math.max(140, vh - 82), vh - 24),
  });

  const yarnInit = isDesktopLayout()
    ? { x: perches[3].x - 24, y: vh - 32 }
    : { x: clamp(vw * 0.64, 50, vw - 50), y: vh - 26 };
  const yarn = { x: yarnInit.x, y: yarnInit.y, vx: 0, vy: 0, rot: 0.4, activeTimer: 0, scale: isDesktopLayout() ? 1 : 0.82 };
  const ripples = [];

  function makeCat(cfg) {
    const scale = isDesktopLayout() ? 1.0 : 0.8;
    return {
      ...cfg,
      scale,
      vx: 0, vy: 0, targetX: cfg.x, targetY: cfg.y,
      walkPhase: cfg.seed, blink: 0, blinkCooldown: 2.5 + (cfg.seed % 3),
      lookX: 0, lookY: 0, headTilt: 0, earTwitchL: 0, earTwitchR: 0,
      goal: cfg.initialGoal, pose: cfg.initialPose,
      goalElapsed: 0, minDuration: 4, maxDuration: 18, phaseTimer: 0,
      animAccum: 0, animFrame: cfg.seed % 14,
      poseHold: 0, dirHold: 0, arrived: false, batCooldown: 0, petCooldown: 0, startleCooldown: 0,
      pounceT: 0, pounceStartX: cfg.x, pounceStartY: cfg.y, pounceEndX: cfg.x, pounceEndY: cfg.y,
      energy: cfg.initialEnergy, curiosity: cfg.curiosityBase, social: 0.42, trust: 0.88, boredom: 0,
      petCharge: 0, renderAlpha: 0.86, evalTimer: 0.25, mark: '', markTimer: 0,
    };
  }

  // Miso: calm, curled asleep in bottom-left margin.
  const miso = makeCat({
    id: 'miso',
    x: perches[0].x, y: perches[0].y, dir: 1,
    speed: 82, hunterBias: 0.14, sleepBias: 0.85, curiosityBase: 0.48,
    initialGoal: 'nap', initialPose: 'nap', initialEnergy: 0.55,
    seed: 17, tabby: false, collarDot: true,
  });

  // Biscuit: bold hunter-playful, awake in right margin.
  const biscuitPos = isDesktopLayout() ? perches[3] : perches[2];
  const biscuit = makeCat({
    id: 'biscuit',
    x: biscuitPos.x, y: biscuitPos.y, dir: -1,
    speed: 102, hunterBias: 1.0, sleepBias: 0.35, curiosityBase: 0.78,
    initialGoal: 'watch_cursor', initialPose: 'sit', initialEnergy: 0.84,
    seed: 53, tabby: true, collarDot: false,
  });

  const cats = [miso, biscuit];

  window.addEventListener('resize', () => {
    perches = computePerches();
    for (const c of cats) {
      const clamped = clampWalkable(c.x, c.y);
      c.x = clamped.x; c.y = clamped.y;
      const tClamped = clampWalkable(c.targetX, c.targetY);
      c.targetX = tClamped.x; c.targetY = tClamped.y;
    }
    yarn.x = clamp(yarn.x, 46, vw - 46);
    yarn.y = clamp(yarn.y, isDesktopLayout() ? 140 : Math.max(140, vh - 82), vh - 24);
  }, { passive: true });

  const mouse = { x: vw * 0.5, y: vh * 0.5, vx: 0, vy: 0, speed: 0, inside: false, stillTime: 0, lastMoveAge: 9 };
  let scrollGlance = 0, scrollGlanceDir = 0, lastScrollY = window.scrollY;

  window.addEventListener('pointermove', (e) => {
    const nx = clamp(e.clientX, 0, vw), ny = clamp(e.clientY, 0, vh);
    const dx = nx - mouse.x, dy = ny - mouse.y;
    mouse.vx = lerp(mouse.vx, dx * 48, 0.35);
    mouse.vy = lerp(mouse.vy, dy * 48, 0.35);
    mouse.speed = Math.hypot(mouse.vx, mouse.vy);
    mouse.x = nx; mouse.y = ny;
    mouse.inside = true;
    mouse.stillTime = mouse.speed < 25 ? mouse.stillTime : 0;
    if (mouse.speed > 40) mouse.lastMoveAge = 0;

    // Gentle petting stroke accumulation vs sudden startle lunge!
    for (const c of cats) {
      const d = dist(c.x, c.y - 20 * c.scale, nx, ny);
      if (d < 54 && mouse.speed >= 18 && mouse.speed <= 270) {
        c.petCharge = clamp(c.petCharge + 0.14, 0, 1.3);
        c.boredom = Math.max(0, c.boredom - 0.15);
      } else if (d < 150 && mouse.speed > 920 && c.goal !== 'nap' && c.goal !== 'flee' && c.goal !== 'startled' && c.startleCooldown <= 0) {
        const toward = (c.x - nx) * mouse.vx + (c.y - ny) * mouse.vy;
        if (toward > 0) startStartle(c, nx, ny);
      }
    }
  }, { passive: true });

  window.addEventListener('pointerleave', () => { mouse.inside = false; mouse.speed = 0; });

  window.addEventListener('scroll', () => {
    const sy = window.scrollY;
    scrollGlanceDir = sy >= lastScrollY ? 1 : -1;
    lastScrollY = sy;
    scrollGlance = 0.7;
    if (wrapEl) wrapRect = wrapEl.getBoundingClientRect();
  }, { passive: true });

  // Clicking empty whitespace (never interactive buttons/links) rolls the subtle yarn ball cleanly.
  window.addEventListener('pointerdown', (e) => {
    if (e.target && e.target.closest && e.target.closest('a,button,input,textarea,select,.tone-switch')) return;
    const ptX = clamp(e.clientX, 46, vw - 46), ptY = clamp(e.clientY, 140, vh - 24);
    ripples.push({ x: ptX, y: ptY, r: 4, alpha: 0.55 });
    const clampedTarget = clampWalkable(ptX, ptY);
    const dx = clampedTarget.x - yarn.x, dy = clampedTarget.y - yarn.y, d = Math.hypot(dx, dy);
    if (d < 40) {
      const ang = (ptX > vw * 0.5 ? Math.PI : 0) + (Math.random() - 0.5) * 0.8;
      yarn.vx = Math.cos(ang) * 260; yarn.vy = Math.sin(ang) * 120;
    } else {
      const sp = clamp(d * 1.15, 160, 320);
      yarn.vx = (dx / d) * sp; yarn.vy = (dy / d) * sp;
    }
    yarn.activeTimer = 4.5;
    biscuit.boredom = Math.max(0, biscuit.boredom - 0.45);
    if (biscuit.goal !== 'flee' && biscuit.goal !== 'startled') {
      setGoal(biscuit, 'chase_yarn', 1.2, 5.0);
      biscuit.mark = '?'; biscuit.markTimer = 0.85;
    }
  }, { passive: true });

  function pickSafePerch(fromX, fromY, minDist = 180) {
    let best = perches[0], bestScore = -1e9;
    for (const p of perches) {
      const d = dist(fromX, fromY, p.x, p.y);
      const score = (d >= minDist ? d : d * 0.35) + Math.random() * 60;
      if (score > bestScore) { bestScore = score; best = p; }
    }
    return clampWalkable(best.x + (Math.random() - 0.5) * 26, best.y + (Math.random() - 0.5) * 14);
  }

  function setPose(cat, nextPose, minHold = 0.6, force = false) {
    if (nextPose === cat.pose) return;
    if (!force && cat.poseHold > 0) return;
    cat.pose = nextPose;
    cat.poseHold = minHold;
  }

  function setDir(cat, nextDir, force = false) {
    if (nextDir !== cat.dir && (force || cat.dirHold <= 0)) {
      cat.dir = nextDir;
      cat.dirHold = 0.42;
    }
  }

  function startStartle(cat, threatX, threatY) {
    cat.goal = 'startled';
    setPose(cat, 'startled', 0.42, true);
    cat.arrived = false;
    cat.goalElapsed = 0;
    cat.minDuration = 0.42;
    cat.maxDuration = 0.45;
    cat.startleCooldown = 2.6;
    cat.trust = Math.max(0.18, cat.trust - 0.28);
    cat.mark = '!';
    cat.markTimer = 0.85;
    const safe = pickSafePerch(threatX, threatY, 210);
    cat.targetX = safe.x;
    cat.targetY = safe.y;
  }

  function setGoal(cat, goal, minDur, maxDur, extra = {}, force = false) {
    if (cat.goal === 'pet' && goal !== 'pet') cat.petCooldown = 2.0;
    cat.goal = goal;
    cat.goalElapsed = 0;
    cat.minDuration = minDur;
    cat.maxDuration = maxDur;
    cat.phaseTimer = 0;
    cat.arrived = false;
    if (extra.x !== undefined) cat.targetX = extra.x;
    if (extra.y !== undefined) cat.targetY = extra.y;
    if (goal === 'nap' || goal === 'cuddle_nap') {
      if (dist(cat.x, cat.y, cat.targetX, cat.targetY) <= 22) {
        cat.arrived = true;
        setPose(cat, 'nap', 1.2, force);
      } else {
        setPose(cat, 'walk', 0.6, force);
      }
    } else if (goal === 'hunt_cursor' || goal === 'play_chase') {
      setPose(cat, 'stalk', 0.75, force);
    } else if (goal === 'watch_cursor' || goal === 'sit') {
      setPose(cat, 'sit', 0.6, force);
    } else if (goal === 'groom' || goal === 'pet' || goal === 'flee' || goal === 'zoomies') {
      setPose(cat, goal, 0.6, force);
    } else {
      setPose(cat, 'walk', 0.6, force);
    }
  }

  function chooseGoal(cat, other) {
    const dMouse = mouse.inside ? dist(cat.x, cat.y - 18, mouse.x, mouse.y) : 9999;
    const dOther = dist(cat.x, cat.y, other.x, other.y);
    if (cat.poseHold > 0 && cat.goal !== 'flee' && cat.goal !== 'startled') return;
    const isHysteresis = cat.goalElapsed < cat.minDuration;
    if (isHysteresis && cat.goal !== 'flee' && cat.goal !== 'startled') return;

    const scores = {
      nap: (1 - cat.energy) * (0.65 + cat.sleepBias * 0.45) - (mouse.inside && dMouse < 130 ? 0.2 : 0),
      sit: 0.24,
      groom: 0.26 + (cat.boredom * 0.24) + (cat.goal === 'hunt_cursor' ? 0.35 : 0),
      wander_margin: 0.24 + cat.energy * 0.22 + cat.boredom * 0.16,
      watch_cursor: mouse.inside && dMouse < 420 ? 0.35 + cat.curiosity * 0.32 * (1 - cat.boredom * 0.78) + (1 - cat.trust) * 0.25 : 0,
      inspect_cursor: mouse.inside && dMouse >= 70 && dMouse < 290 && mouse.speed < 200 && cat.trust > 0.5
        ? (0.42 + cat.curiosity * 0.48) * (1 - cat.boredom * 0.92) : 0,
      hunt_cursor: mouse.inside && cat.hunterBias > 0.4 && dMouse > 115 && dMouse < 340 && mouse.lastMoveAge < 2.2 && mouse.speed < 440 && cat.energy > 0.46 && cat.trust > 0.45
        ? (0.58 + cat.curiosity * 0.38) * cat.hunterBias * (1 - cat.boredom * 0.7) : 0,
      chase_yarn: yarn.activeTimer > 0 ? (cat.id === 'biscuit' ? 0.92 : 0.45 * cat.energy) : 0,
      social_sniff: cat.social * 0.58 * (dOther > 110 && other.goal !== 'flee' && other.goal !== 'zoomies' ? 1 : 0.25),
      play_chase: cat.hunterBias > 0.5 && other.pose !== 'nap' && cat.energy > 0.7 && cat.social > 0.52 && dOther < 340 ? 0.58 * cat.social * cat.energy : 0,
      cuddle_nap: other.pose === 'nap' && cat.energy < 0.48 ? 0.62 * cat.social + (1 - cat.energy) * 0.35 : 0,
      zoomies: cat.id === 'biscuit' && cat.energy > 0.88 && cat.boredom > 0.35 ? 0.74 : 0,
    };

    if (cat.goal in scores && cat.goalElapsed < cat.maxDuration) {
      scores[cat.goal] += 0.18;
    }

    let bestGoal = 'groom', bestVal = -1;
    for (const k in scores) {
      if (scores[k] > bestVal) { bestVal = scores[k]; bestGoal = k; }
    }
    if (bestGoal === cat.goal && cat.goalElapsed < cat.maxDuration) return;
    if (bestGoal === 'nap' && cat.goal === 'nap' && cat.pose === 'nap') {
      cat.goalElapsed = 0;
      return;
    }

    if (bestGoal === 'nap') {
      const p = perches[Math.floor(Math.random() * (isDesktopLayout() ? 6 : perches.length))];
      const cPos = clampWalkable(p.x, p.y);
      setGoal(cat, 'nap', 6, 16, cPos);
    } else if (bestGoal === 'cuddle_nap') {
      const side = other.x > vw * 0.5 ? -94 : 94;
      const cPos = clampWalkable(other.x + side, other.y + 4);
      setGoal(cat, 'cuddle_nap', 6, 15, cPos);
    } else if (bestGoal === 'inspect_cursor') {
      // Respectful inspection ring ~92px away along nearest open margin side — never 0px collision!
      const ang = Math.atan2(cat.y - mouse.y, cat.x - mouse.x);
      const ring = clampWalkable(mouse.x + Math.cos(ang) * 92, mouse.y + Math.sin(ang) * 92 + 12);
      setGoal(cat, 'inspect_cursor', 2.4, 5.2, ring);
    } else if (bestGoal === 'hunt_cursor' || bestGoal === 'play_chase') {
      setGoal(cat, bestGoal, 2.2, 4.4);
    } else if (bestGoal === 'watch_cursor') {
      setGoal(cat, 'watch_cursor', 1.8, 4.2);
    } else if (bestGoal === 'sit') {
      setGoal(cat, 'sit', 2.2, 4.5);
    } else if (bestGoal === 'chase_yarn') {
      setGoal(cat, 'chase_yarn', 1.4, 4.5);
    } else if (bestGoal === 'social_sniff') {
      const side = cat.x >= other.x ? 78 : -78;
      setGoal(cat, 'social_sniff', 2.2, 4.5, clampWalkable(other.x + side, other.y));
    } else if (bestGoal === 'zoomies') {
      const p = pickSafePerch(cat.x, cat.y, 260);
      setGoal(cat, 'zoomies', 1.4, 2.2, p);
    } else if (bestGoal === 'wander_margin') {
      const p = perches[Math.floor(Math.random() * perches.length)];
      setGoal(cat, 'wander_margin', 2.2, 5.2, clampWalkable(p.x + (Math.random() - 0.5) * 30, p.y));
    } else {
      setGoal(cat, 'groom', 2.5, 4.8);
    }
  }

  function updateCat(cat, other, dt, t) {
    cat.scale = lerp(cat.scale, isDesktopLayout() ? 1.0 : 0.8, dt * 4);
    cat.goalElapsed += dt;
    cat.phaseTimer += dt;
    cat.animAccum += dt;
    if (cat.animAccum >= 1 / 14) {
      cat.animFrame += Math.floor(cat.animAccum * 14);
      cat.animAccum %= (1 / 14);
    }
    if (cat.poseHold > 0) cat.poseHold -= dt;
    if (cat.dirHold > 0) cat.dirHold -= dt;
    if (cat.batCooldown > 0) cat.batCooldown -= dt;
    if (cat.petCooldown > 0) cat.petCooldown -= dt;
    if (cat.startleCooldown > 0) cat.startleCooldown -= dt;
    cat.blinkCooldown -= dt;
    if (cat.blink > 0) cat.blink -= dt;
    else if (cat.blinkCooldown <= 0) { cat.blink = 0.14; cat.blinkCooldown = 2.6 + ((Math.sin(t + cat.seed) + 1) * 1.4); }
    if (cat.markTimer > 0) cat.markTimer -= dt;

    // Drive updates.
    const resting = cat.pose === 'nap' || cat.pose === 'sit' || cat.pose === 'groom' || cat.pose === 'pet';
    cat.energy = clamp(cat.energy + (resting ? 0.045 : -0.055) * dt, 0.08, 1);
    cat.trust = clamp(cat.trust + (mouse.speed < 280 ? 0.04 : -0.02) * dt, 0.15, 1);
    cat.social = clamp(cat.social + (dist(cat.x, cat.y, other.x, other.y) > 200 ? 0.03 : -0.04) * dt, 0.1, 1);
    cat.petCharge = Math.max(0, cat.petCharge - dt * 0.32);

    const dMouse = mouse.inside ? dist(cat.x, cat.y - 20 * cat.scale, mouse.x, mouse.y) : 9999;
    if (mouse.inside && dMouse < 220 && mouse.stillTime > 1.8) {
      cat.boredom = clamp(cat.boredom + dt * 0.14, 0, 1);
    } else {
      cat.boredom = Math.max(0, cat.boredom - dt * 0.08);
    }

    // Immediate petting & startled transitions with hysteresis and cooldowns.
    if (cat.goal === 'startled') {
      if (cat.goalElapsed >= cat.minDuration) setGoal(cat, 'flee', 1.4, 2.8);
    } else if (cat.goal === 'pet') {
      if (cat.goalElapsed >= 1.8 && cat.petCharge <= 0.22) {
        cat.petCooldown = 2.0;
        chooseGoal(cat, other);
      }
    } else if (cat.petCharge > 0.62 && cat.petCooldown <= 0 && cat.goal !== 'flee') {
      setGoal(cat, 'pet', 1.8, 3.0);
    } else {
      cat.evalTimer -= dt;
      if (cat.evalTimer <= 0 || cat.goalElapsed >= cat.maxDuration) {
        cat.evalTimer = 0.35;
        chooseGoal(cat, other);
      }
    }

    // Gaze & ear tracking (single-owner facing: never override dir while walking/fleeing/zooming).
    const isMovingPose = cat.pose === 'walk' || cat.pose === 'flee' || cat.pose === 'zoomies';
    if (cat.pose === 'nap') {
      cat.lookX = cat.lookY = cat.headTilt = 0;
    } else if (scrollGlance > 0) {
      cat.lookY = lerp(cat.lookY, scrollGlanceDir * 0.7, dt * 10);
      cat.headTilt = lerp(cat.headTilt, scrollGlanceDir * 0.08, dt * 8);
    } else if (cat.goal === 'hunt_cursor' || cat.goal === 'watch_cursor' || cat.goal === 'inspect_cursor' || cat.goal === 'pet' || cat.goal === 'play_chase') {
      const gx = cat.goal === 'play_chase' ? other.x : mouse.x;
      const gy = cat.goal === 'play_chase' ? other.y - 16 : mouse.y;
      const dxM = gx - cat.x, dyM = gy - (cat.y - 24), lenM = Math.hypot(dxM, dyM) || 1;
      cat.lookX = lerp(cat.lookX, dxM / lenM, dt * 8);
      cat.lookY = lerp(cat.lookY, dyM / lenM, dt * 8);
      cat.headTilt = lerp(cat.headTilt, clamp((dyM / lenM) * 0.2, -0.18, 0.18), dt * 6);
      if (!isMovingPose && cat.pose !== 'pounce' && Math.abs(dxM) > 28) setDir(cat, dxM >= 0 ? 1 : -1);
    } else if (cat.goal === 'chase_yarn') {
      const dxY = yarn.x - cat.x, dyY = yarn.y - cat.y, lenY = Math.hypot(dxY, dyY) || 1;
      cat.lookX = lerp(cat.lookX, dxY / lenY, dt * 7);
      cat.lookY = lerp(cat.lookY, dyY / lenY, dt * 7);
      if (!isMovingPose && Math.abs(dxY) > 28) setDir(cat, dxY >= 0 ? 1 : -1);
    } else {
      cat.lookX = lerp(cat.lookX, cat.dir * 0.25, dt * 3);
      cat.lookY = lerp(cat.lookY, 0.05, dt * 3);
      cat.headTilt = lerp(cat.headTilt, 0, dt * 3);
    }

    cat.earTwitchL = lerp(cat.earTwitchL, Math.sin(t * 1.7 + cat.seed) * 0.12, dt * 4);
    cat.earTwitchR = lerp(cat.earTwitchR, Math.cos(t * 2.1 + cat.seed) * 0.12, dt * 4);

    // Execute active goal locomotion & phases.
    if (cat.goal === 'hunt_cursor' || cat.goal === 'play_chase') {
      const txTarget = cat.goal === 'play_chase' ? other.x : mouse.x;
      const tyTarget = cat.goal === 'play_chase' ? other.y : mouse.y;
      const dTarget = dist(cat.x, cat.y, txTarget, tyTarget);
      if (cat.pose === 'stalk') {
        const ang = Math.atan2(cat.y - tyTarget, cat.x - txTarget);
        const pounceReadyPt = clampWalkable(txTarget + Math.cos(ang) * 125, tyTarget + Math.sin(ang) * 125);
        const dx = pounceReadyPt.x - cat.x, dy = pounceReadyPt.y - cat.y, d = Math.hypot(dx, dy);
        if (cat.phaseTimer < 0.75 || (d > 14 && cat.phaseTimer < 1.8)) {
          if (d > 14) {
            const sp = cat.speed * 0.56;
            cat.x += (dx / d) * sp * dt; cat.y += (dy / d) * sp * dt;
            cat.walkPhase += dt * 4.5;
          }
        } else {
          setPose(cat, 'wiggle', 0.58, true);
          cat.phaseTimer = 0;
        }
      } else if (cat.pose === 'wiggle') {
        if (cat.phaseTimer >= 0.58) {
          const ang = Math.atan2(tyTarget - cat.y, txTarget - cat.x);
          const distLand = Math.max(24, Math.min(82, dTarget - 30));
          const land = clampWalkable(cat.x + Math.cos(ang) * distLand, cat.y + Math.sin(ang) * distLand);
          cat.pounceStartX = cat.x; cat.pounceStartY = cat.y;
          cat.pounceEndX = land.x; cat.pounceEndY = land.y;
          cat.pounceT = 0; cat.phaseTimer = 0;
          setPose(cat, 'pounce', 0.42, true);
          setDir(cat, land.x >= cat.x ? 1 : -1, true);
        }
      } else if (cat.pose === 'pounce') {
        cat.pounceT = Math.min(1, cat.pounceT + dt / 0.42);
        const ease = smoothstep(cat.pounceT);
        cat.x = lerp(cat.pounceStartX, cat.pounceEndX, ease);
        cat.y = lerp(cat.pounceStartY, cat.pounceEndY, ease);
        if (cat.pounceT >= 1) {
          if (cat.goal === 'play_chase' && other.pose !== 'nap') {
            setGoal(other, 'zoomies', 1.2, 1.8, pickSafePerch(cat.x, cat.y, 180));
          }
          setGoal(cat, 'groom', 2.0, 3.2);
          cat.boredom = clamp(cat.boredom + 0.35, 0, 1);
          cat.social = Math.max(0.15, cat.social - 0.35);
        }
      }
    } else if (cat.goal === 'chase_yarn') {
      const dx = yarn.x - cat.x, dy = yarn.y - cat.y, d = Math.hypot(dx, dy);
      if (!cat.arrived && d <= 36) {
        cat.arrived = true;
        setPose(cat, 'inspect', 0.55);
      } else if (cat.arrived && d >= 72) {
        cat.arrived = false;
        setPose(cat, 'walk', 0.55);
      }
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 1.15;
        cat.x = clamp(cat.x + (dx / d) * sp * dt, 52, vw - 52);
        cat.y = clamp(cat.y + (dy / d) * sp * dt, isDesktopLayout() ? 140 : vh - 86, vh - 24);
        if (Math.abs(dx) > 18) setDir(cat, dx >= 0 ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setPose(cat, 'inspect', 0.55);
        if (cat.batCooldown <= 0 && Math.hypot(yarn.vx, yarn.vy) < 40 && yarn.activeTimer > 0.4) {
          yarn.vx = cat.dir * 160; yarn.vy = (Math.random() - 0.5) * 90;
          cat.batCooldown = 1.0;
        }
      }
    } else if (cat.goal === 'inspect_cursor') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 18) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 0.85 * smoothstep(d / 28);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else if (cat.pose === 'reach') {
        if (mouse.y > cat.y - 22 || dMouse > 138) setPose(cat, 'inspect', 0.7);
      } else if (mouse.y < cat.y - 46 && dMouse < 105) {
        setPose(cat, 'reach', 0.7);
      } else {
        setPose(cat, 'inspect', 0.7);
      }
    } else if (cat.goal === 'social_sniff') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 16) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 0.82;
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setPose(cat, 'inspect', 0.6);
        if (Math.abs(other.x - cat.x) > 24) setDir(cat, other.x >= cat.x ? 1 : -1);
        cat.lookX = cat.dir * 0.6;
        cat.social = Math.max(0.1, cat.social - dt * 0.25);
      }
    } else if (cat.goal === 'nap' || cat.goal === 'cuddle_nap') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 16) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.6);
        const sp = cat.speed * 0.78 * smoothstep(d / 26);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setPose(cat, 'nap', 1.2);
      }
    } else if (cat.pose === 'walk' || cat.pose === 'flee' || cat.pose === 'zoomies') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 16) cat.arrived = true;
      if (!cat.arrived) {
        const mult = cat.pose === 'flee' ? 1.65 : cat.pose === 'zoomies' ? 1.8 : 0.88;
        const sp = cat.speed * mult * smoothstep(d / 24);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        if (cat.goal === 'flee') {
          if (Math.abs(mouse.x - cat.x) > 24) setDir(cat, mouse.x >= cat.x ? 1 : -1);
          setGoal(cat, 'watch_cursor', 2.0, 3.5);
        } else {
          setGoal(cat, 'sit', 2.2, 4.5);
        }
      }
    }

    // Readability dimming when crossing behind the central .wrap text column.
    const behindText =
      cat.x > wrapRect.left - 14 &&
      cat.x < wrapRect.right + 14 &&
      cat.y > wrapRect.top + 10 &&
      cat.y < wrapRect.bottom - 10;
    const dimAlpha = isDesktopLayout() ? 0.28 : 0.44;
    cat.renderAlpha = lerp(cat.renderAlpha, behindText ? dimAlpha : 0.86, dt * 6);
  }

  function updatePhysics(dt, t) {
    if (mouse.inside) {
      mouse.stillTime += dt;
      mouse.lastMoveAge += dt;
      mouse.vx *= Math.pow(0.05, dt);
      mouse.vy *= Math.pow(0.05, dt);
      mouse.speed = Math.hypot(mouse.vx, mouse.vy);
    }
    if (scrollGlance > 0) scrollGlance = Math.max(0, scrollGlance - dt);
    if (yarn.activeTimer > 0) yarn.activeTimer = Math.max(0, yarn.activeTimer - dt);
    yarn.scale = isDesktopLayout() ? 1.0 : 0.82;

    if (Math.hypot(yarn.vx, yarn.vy) > 1.5) {
      yarn.x += yarn.vx * dt; yarn.y += yarn.vy * dt; yarn.rot += yarn.vx * dt * 0.085;
      yarn.vx *= Math.pow(0.22, dt); yarn.vy *= Math.pow(0.22, dt);
      const minY = isDesktopLayout() ? 140 : vh - 86;
      if (yarn.x < 46 || yarn.x > vw - 46) { yarn.x = clamp(yarn.x, 46, vw - 46); yarn.vx *= -0.7; }
      if (yarn.y < minY || yarn.y > vh - 22) { yarn.y = clamp(yarn.y, minY, vh - 22); yarn.vy *= -0.7; }
    }

    for (let i = ripples.length - 1; i >= 0; i--) {
      ripples[i].r += dt * 40; ripples[i].alpha -= dt * 1.15;
      if (ripples[i].alpha <= 0) ripples.splice(i, 1);
    }

    updateCat(miso, biscuit, dt, t);
    updateCat(biscuit, miso, dt, t);

    // Prevent cat-to-cat clipping only when both cats are actively walking.
    const dx = biscuit.x - miso.x, dy = biscuit.y - miso.y, d = Math.hypot(dx, dy);
    const mMoving = (miso.pose === 'walk' || miso.pose === 'flee' || miso.pose === 'zoomies') && !miso.arrived;
    const bMoving = (biscuit.pose === 'walk' || biscuit.pose === 'flee' || biscuit.pose === 'zoomies') && !biscuit.arrived;
    if (d > 0.1 && d < 72 && mMoving && bMoving) {
      const push = (72 - d) * 0.5;
      biscuit.x = clamp(biscuit.x + (dx / d) * push, 52, vw - 52);
      miso.x = clamp(miso.x - (dx / d) * push, 52, vw - 52);
    }
  }

  function render(t) {
    syncTheme();
    const pal = PALETTES[theme];
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    for (const rp of ripples) {
      ctx.save();
      ctx.globalAlpha = clamp(rp.alpha, 0, 1);
      inkBlob(ctx, rp.x, rp.y, rp.r, rp.r * 0.45, { seed: Math.round(rp.x + rp.y), amp: 0.38, width: 1.2, color: pal.soft });
      ctx.restore();
    }

    const items = [{ kind: 'yarn', y: yarn.y }, { kind: 'cat', cat: miso, y: miso.y }, { kind: 'cat', cat: biscuit, y: biscuit.y }];
    items.sort((a, b) => a.y - b.y);

    for (const item of items) {
      if (item.kind === 'yarn') {
        const yBehind = yarn.x > wrapRect.left && yarn.x < wrapRect.right && yarn.y < wrapRect.bottom;
        ctx.save();
        ctx.globalAlpha = yBehind ? 0.3 : 0.78;
        drawYarn(ctx, yarn, pal);
        ctx.restore();
      } else {
        const c = item.cat;
        ctx.save();
        ctx.globalAlpha = c.renderAlpha;
        catRenderer.drawCat(ctx, c, pal, c.animFrame / 14, theme);

        if (c.markTimer > 0 && c.mark) {
          ctx.globalAlpha = c.renderAlpha * clamp(c.markTimer * 1.4, 0, 1);
          const mx = c.x + c.dir * 8, my = c.y - 66 * c.scale;
          if (c.mark === '!') {
            inkStroke(ctx, [['M', mx, my - 10], ['L', mx, my - 2]], { seed: 401, amp: 0.25, width: 1.9, color: pal.ink });
            inkBlob(ctx, mx, my + 2.5, 1.3, 1.3, { seed: 402, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
          } else {
            inkStroke(ctx, [['M', mx - 3, my - 9], ['C', mx - 3, my - 14, mx + 4, my - 14, mx + 3, my - 8], ['Q', mx, my - 5, mx, my - 2]], { seed: 403, amp: 0.25, width: 1.8, color: pal.ink });
            inkBlob(ctx, mx, my + 2.5, 1.2, 1.2, { seed: 404, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
          }
        }
        ctx.restore();
      }
    }
    ctx.restore();
  }

  if (window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    render(0);
    return;
  }

  let raf = 0, lastTs = 0, elapsed = 0, visible = true;
  const loop = (ts) => {
    raf = 0;
    if (!visible) return;
    const dt = lastTs ? Math.min((ts - lastTs) / 1000, 0.05) : 0.016;
    lastTs = ts; elapsed += dt;
    updatePhysics(dt, elapsed);
    render(elapsed);
    raf = requestAnimationFrame(loop);
  };
  const kick = () => { if (!raf && visible) { lastTs = 0; raf = requestAnimationFrame(loop); } };

  document.addEventListener('visibilitychange', () => { visible = !document.hidden; if (visible) kick(); });
  kick();
}
