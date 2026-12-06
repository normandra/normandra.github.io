// Full-viewport @ferk248 Callipeg-inspired 2D animation simulation of Biscuit & Miso with storyboard margin props & click-noise AI.
import { createCatRenderer } from './catart.js?v=14';

const PALETTES = {
  light: {
    bg: '#faf9f5',
    ink: '#1c1b1a',
    faceInk: '#1c1b1a',
    sketch: 'rgba(32,32,32,0.22)',
    washWhite: '#efeae0',
    washOrange: '#df8c46',
    orangeStripe: '#b96426',
    washBlack: '#222120',
    eyeYellow: '#e7df8a',
    paper: '#ffffff',
    paperBorder: 'rgba(28,27,26,0.28)',
    angry: '#d64531',
    soft: 'rgba(28,27,26,0.34)',
    prop: 'rgba(98,144,170,0.46)',
    propFaint: 'rgba(98,144,170,0.22)',
    glint: '#faf9f5',
  },
  dark: {
    bg: '#111110',
    ink: '#eceae2',
    faceInk: '#1c1b1a',
    sketch: 'rgba(236,234,226,0.20)',
    washWhite: '#dbd6ca',
    washOrange: '#c97a38',
    orangeStripe: '#8f4b18',
    washBlack: '#1c1b1a',
    eyeYellow: '#d6cc6e',
    paper: '#1c1b1a',
    paperBorder: 'rgba(236,234,226,0.30)',
    angry: '#ef6452',
    soft: 'rgba(236,234,226,0.34)',
    prop: 'rgba(130,174,198,0.36)',
    propFaint: 'rgba(130,174,198,0.18)',
    glint: '#111110',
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
  return (Math.sin(u * 4.3 + seed * 1.7) * 0.65 + Math.cos(u * 9.1 - seed * 2.3) * 0.35) * 0.72 +
    Math.sin(u * 23.0 + seed * 5.9) * 0.078;
}

function buildWobblyPoints(segs, seed = 1, amp = 0.55, closed = false) {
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
  const { seed = 1, amp = 0.55, width = 1.6, color = null, closed = false, fill = null } = opts;
  const pts = buildWobblyPoints(segs, seed, amp, closed);
  traceSmooth(ctx, pts, closed);
  if (fill) { ctx.fillStyle = fill; ctx.fill(); }
  if (color) ctx.strokeStyle = color;
  ctx.lineCap = ctx.lineJoin = 'round';
  ctx.lineWidth = width;
  ctx.stroke();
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

  const isDesktopLayout = () => vw >= 1040 && wrapRect.left > 140;

  function computeProps() {
    const s = isDesktopLayout() ? 1.0 : 0.78;
    if (isDesktopLayout()) {
      const bedX = clamp(wrapRect.left * 0.30, 62, wrapRect.left - 120);
      const bedY = vh - 30;
      const bowlX = bedX + 132 < wrapRect.left - 38 ? bedX + 132 : clamp(vw * 0.32, 96, vw - 96);
      const bowlY = vh - 22;
      const treeX = clamp(wrapRect.right + (vw - wrapRect.right) * 0.52, wrapRect.right + 84, vw - 76);
      const baseY = vh - 18;
      const midY = vh - 108, midX = treeX - 22;
      const topY = vh - 196, topX = treeX + 16;
      return {
        scale: s,
        bed: { x: bedX, y: bedY },
        bowls: { x: bowlX, y: bowlY, foodX: bowlX - 18, waterX: bowlX + 18 },
        tree: {
          x: treeX, baseY, midX, midY, topX, topY, hasTop: true,
          baseSpot: { x: treeX - 50, y: vh - 26 },
          scratchSpot: { x: treeX - 36, y: vh - 24 },
          midSpot: { x: midX, y: midY - 12 },
          topSpot: { x: topX, y: topY - 12 },
        },
      };
    }
    const bedX = clamp(vw * 0.20, 56, vw - 56), bedY = vh - 26;
    const bowlX = clamp(vw * 0.50, 125, vw - 125), bowlY = vh - 18;
    const treeX = clamp(vw * 0.80, 56, vw - 52), baseY = vh - 18, midY = vh - 72;
    return {
      scale: s,
      bed: { x: bedX, y: bedY },
      bowls: { x: bowlX, y: bowlY, foodX: bowlX - 14, waterX: bowlX + 14 },
      tree: {
        x: treeX, baseY, midX: treeX, midY, topX: treeX, topY: midY, hasTop: false,
        baseSpot: { x: treeX - 42, y: vh - 24 },
        scratchSpot: { x: treeX - 28, y: vh - 22 },
        midSpot: { x: treeX, y: midY - 10 },
        topSpot: { x: treeX, y: midY - 10 },
      },
    };
  }

  let props = computeProps();

  function computePerches() {
    if (isDesktopLayout()) {
      const lx = props.bed.x;
      const rx = props.tree.x - 42;
      return [
        { x: props.bed.x, y: props.bed.y - 4 },
        { x: lx + 16, y: vh * 0.56 },
        { x: lx - 8, y: Math.max(170, vh * 0.34) },
        { x: rx, y: vh - 34 },
        { x: rx - 14, y: vh * 0.58 },
        { x: clamp(vw * 0.34, 90, vw - 90), y: vh - 30 },
        { x: clamp(vw * 0.66, 90, vw - 90), y: vh - 30 },
      ];
    }
    return [
      { x: props.bed.x, y: props.bed.y - 4 },
      { x: clamp(vw * 0.38, 54, vw - 54), y: vh - 28 },
      { x: props.tree.baseSpot.x, y: props.tree.baseSpot.y },
      { x: clamp(vw * 0.64, 54, vw - 54), y: vh - 32 },
    ];
  }

  let perches = computePerches();
  const clampWalkable = (x, y) => ({
    x: clamp(x, 54, vw - 54),
    y: clamp(y, isDesktopLayout() ? 140 : Math.max(140, vh - 82), vh - 22),
  });
  const clampPageTarget = (x, y) => ({
    x: clamp(x, 48, vw - 48),
    y: clamp(y, 76, vh - 24),
  });

  const reduceMotion = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  const hasDom = typeof document !== 'undefined'
    && typeof document.querySelectorAll === 'function'
    && typeof document.createElement === 'function'
    && typeof document.createTreeWalker === 'function';

  let wordSpans = [];
  const stolenWords = [];
  let simElapsed = 0;
  let lastThemeBat = -60;
  let lastUserThemeToggle = -60;
  let lastBattedEl = null;

  function tokenizeContainer(el) {
    if (!hasDom || reduceMotion || !el || el.querySelector('.cat-word')) return;
    const textNodes = [];
    const walker = document.createTreeWalker(el, typeof NodeFilter !== 'undefined' ? NodeFilter.SHOW_TEXT : 4);
    let node;
    while ((node = walker.nextNode())) {
      if (node.nodeValue && /\S/.test(node.nodeValue)) textNodes.push(node);
    }
    for (const tn of textNodes) {
      const frag = document.createDocumentFragment();
      const parts = tn.nodeValue.split(/(\s+)/);
      let changed = false;
      for (const part of parts) {
        if (!part) continue;
        const m = part.match(/^([^A-Za-z]*)([A-Za-z][A-Za-z'’-]{2,}[A-Za-z])([^A-Za-z]*)$/);
        if (m) {
          if (m[1]) frag.appendChild(document.createTextNode(m[1]));
          const span = document.createElement('span');
          span.className = 'cat-word';
          span.textContent = m[2];
          frag.appendChild(span);
          wordSpans.push(span);
          if (m[3]) frag.appendChild(document.createTextNode(m[3]));
          changed = true;
        } else {
          frag.appendChild(document.createTextNode(part));
        }
      }
      if (changed && tn.parentNode) tn.parentNode.replaceChild(frag, tn);
    }
  }

  function refreshAllWords() {
    if (!hasDom || reduceMotion) return;
    wordSpans = wordSpans.filter((s) => s.isConnected);
    document.querySelectorAll('.hero-role, .hero-copy, .contact-copy, .career-desc').forEach((el) => {
      tokenizeContainer(el);
    });
  }

  if (hasDom && !reduceMotion) {
    refreshAllWords();
    const timelineEl = document.querySelector('#career-timeline');
    if (timelineEl && typeof MutationObserver !== 'undefined') {
      let retokenizeTimer = 0;
      new MutationObserver(() => {
        clearTimeout(retokenizeTimer);
        retokenizeTimer = setTimeout(() => {
          for (let i = stolenWords.length - 1; i >= 0; i--) {
            const w = stolenWords[i];
            if (!w.el || !w.el.isConnected) {
              if (w.holder && w.holder.carriedWord === w) w.holder.carriedWord = null;
              stolenWords.splice(i, 1);
            }
          }
          refreshAllWords();
        }, 180);
      }).observe(timelineEl, { childList: true, subtree: true });
    }
    const themeBtnEl = document.querySelector('#theme-btn');
    if (themeBtnEl) {
      themeBtnEl.addEventListener('click', (e) => {
        if (e && e.isTrusted) lastUserThemeToggle = simElapsed;
      }, { passive: true });
    }
  }

  const isOnHeist = (c) => c.goal === 'steal_word' || c.goal === 'bat_component' || c.goal === 'play_word' || c.goal === 'rampage' || !!c.carriedWord;
  const noiseWaves = [];
  const heistSparks = [];
  const clawMarks = [];
  const spilledKibble = [];
  let bowlsSpilled = false;
  const noise = { x: vw * 0.5, y: vh * 0.5, timer: 0, seq: 0 };
  let heistCount = 0;

  function spawnHeistSparks(x, y) {
    heistSparks.push({ x, y, age: 0, dur: 0.48 });
  }

  function spawnClawMark(x, y, dir = 1) {
    if (clawMarks.length >= 28) clawMarks.shift();
    clawMarks.push({ x, y, angle: dir * (0.28 + Math.random() * 0.25), dir, seed: Math.floor(Math.random() * 900) });
  }

  function makeCat(cfg) {
    const scale = isDesktopLayout() ? 1.0 : 0.8;
    return {
      ...cfg,
      scale,
      vx: 0, vy: 0, targetX: cfg.x, targetY: cfg.y,
      walkPhase: cfg.seed, blink: 0, blinkCooldown: 2.5 + (cfg.seed % 3),
      lookX: 0, lookY: 0, headTilt: 0, earTwitchL: 0, earTwitchR: 0,
      goal: cfg.initialGoal, pose: cfg.initialPose,
      goalElapsed: 0, minDuration: cfg.id === 'biscuit' ? 0.9 : 4, maxDuration: cfg.id === 'biscuit' ? 1.3 : 10, phaseTimer: 0,
      animAccum: 0, animFrame: cfg.seed % 10,
      poseHold: 0, dirHold: 0, arrived: cfg.initialArrived || false,
      petCooldown: 0, startleCooldown: 0, treeCooldown: 0,
      mischiefCooldown: cfg.id === 'biscuit' ? 0.8 : 7.5,
      nextMischief: cfg.id === 'biscuit' ? 'steal_word' : 'bat_component',
      anger: 0, rampageTimer: 0, disturbCooldown: 0, rampageStepTimer: 0, rampageKind: 'word',
      onTree: cfg.initialTree || 0, targetTree: 0, pendingGoal: null,
      carriedWord: null, targetWordEl: null, playWordRef: null,
      targetCompEl: null, targetCompAction: '', compBatted: false, carryPhase: 0,
      noiseGlanceTimer: 0, pomSwing: 0,
      pounceT: 0, pounceStartX: cfg.x, pounceStartY: cfg.y, pounceEndX: cfg.x, pounceEndY: cfg.y,
      energy: cfg.initialEnergy, hunger: cfg.initialHunger,
      curiosity: cfg.curiosityBase, social: 0.42, trust: 0.88, boredom: 0,
      petCharge: 0, renderAlpha: 0.86, evalTimer: 0.25, mark: '', markTimer: 0,
    };
  }

  // Miso: calm black-and-white tuxedo, curled asleep on the left cushion bed.
  const miso = makeCat({
    id: 'miso',
    x: props.bed.x, y: props.bed.y - 4, dir: 1,
    speed: 80, hunterBias: 0.14, sleepBias: 0.85, curiosityBase: 0.48,
    initialGoal: 'nap', initialPose: 'nap', initialEnergy: 0.55, initialHunger: 0.22,
    initialArrived: true, initialTree: 0, seed: 17, coat: 'tuxedo', tabby: false, collarDot: true,
  });

  // Biscuit: curious white-and-orange bicolor, perched on cat tree middle shelf (desktop) or beside scratcher (mobile).
  const bStart = isDesktopLayout() ? props.tree.midSpot : props.tree.baseSpot;
  const biscuit = makeCat({
    id: 'biscuit',
    x: bStart.x, y: bStart.y, dir: -1,
    speed: 100, hunterBias: 1.0, sleepBias: 0.35, curiosityBase: 0.78,
    initialGoal: isDesktopLayout() ? 'tree_perch' : 'watch_cursor',
    initialPose: 'sit', initialEnergy: 0.84, initialHunger: 0.34,
    initialArrived: true, initialTree: isDesktopLayout() ? 1 : 0,
    seed: 53, coat: 'orange', tabby: true, collarDot: false,
  });

  const cats = [miso, biscuit];

  window.addEventListener('resize', () => {
    props = computeProps();
    perches = computePerches();
    for (const c of cats) {
      if (!props.tree.hasTop && c.onTree === 2) c.onTree = 1;
      if (c.onTree === 1) {
        c.x = props.tree.midSpot.x; c.y = props.tree.midSpot.y;
        c.targetX = c.x; c.targetY = c.y;
      } else if (c.onTree === 2) {
        c.x = props.tree.topSpot.x; c.y = props.tree.topSpot.y;
        c.targetX = c.x; c.targetY = c.y;
      } else {
        const cl = clampWalkable(c.x, c.y);
        c.x = cl.x; c.y = cl.y;
        const tl = clampWalkable(c.targetX, c.targetY);
        c.targetX = tl.x; c.targetY = tl.y;
      }
    }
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

    for (const c of cats) {
      const d = dist(c.x, c.y - 20 * c.scale, nx, ny);
      if (d < 145 && mouse.speed > 420 && c.disturbCooldown <= 0) {
        c.disturbCooldown = 0.35;
        disturbCat(c, 0.34, nx, ny);
      }
      if (isOnHeist(c)) continue;
      if (d < 54 && mouse.speed >= 18 && mouse.speed <= 270) {
        c.petCharge = clamp(c.petCharge + 0.14, 0, 1.3);
        c.boredom = Math.max(0, c.boredom - 0.15);
      } else if (d < 150 && mouse.speed > 920 && c.goal !== 'nap' && c.goal !== 'tree_nap' && c.goal !== 'flee' && c.goal !== 'startled' && c.startleCooldown <= 0 && c.onTree === 0 && c.anger < 0.85) {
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

  function getCatMouthPos(cat) {
    const sc = cat.scale || 1;
    const f = cat.dir >= 0 ? 1 : -1;
    const p = cat.pose || 'sit';
    if (p === 'walk' || p === 'flee' || p === 'zoomies' || p === 'stalk' || p === 'wiggle') {
      return { x: cat.x + f * 32 * sc, y: cat.y - (p === 'stalk' || p === 'wiggle' ? -1 : 1) * sc, tilt: f * 0.14 };
    }
    if (p === 'pounce' || p === 'hop') {
      return { x: cat.x + f * 30 * sc, y: cat.y - 12 * sc, tilt: -f * 0.12 };
    }
    return { x: cat.x + f * 26 * sc, y: cat.y - 13 * sc, tilt: f * 0.08 };
  }

  function stealWordNow(cat, el, allowRampageCap = false) {
    if (!hasDom || !el || !el.isConnected || el.classList.contains('is-stolen')) return null;
    const cap = allowRampageCap ? 18 : 6;
    if (stolenWords.length >= cap || cat.carriedWord) return null;
    const text = (el.textContent || '').trim();
    if (!text) return null;
    const r = el.getBoundingClientRect();
    const cs = typeof getComputedStyle === 'function' ? getComputedStyle(el) : null;
    const font = cs ? `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}` : '16px sans-serif';
    el.classList.add('is-stolen');
    let measuredW = r.width;
    if (ctx.measureText) {
      ctx.save();
      ctx.font = font;
      measuredW = Math.max(measuredW, ctx.measureText(text).width);
      ctx.restore();
    }
    const w = {
      el,
      text,
      font,
      width: Math.max(24, measuredW + 12),
      height: Math.max(18, r.height + 5),
      x: r.left + r.width * 0.5,
      y: r.top + r.height * 0.5,
      vx: 0,
      vy: 0,
      angle: (Math.random() - 0.5) * 0.24,
      vAngle: 0,
      state: 'carried',
      holder: cat,
      looseAge: 0,
      maxLooseAge: 9.5 + Math.random() * 4.0,
      bats: 0,
      returnT: 0,
      returnStartX: 0,
      returnStartY: 0,
      returnStartAngle: 0,
    };
    stolenWords.push(w);
    cat.carriedWord = w;
    heistCount += 1;
    spawnHeistSparks(r.left + r.width * 0.5, r.top + r.height * 0.5);
    return w;
  }

  function dropCarriedWord(cat, vx = 0, vy = -130) {
    if (!cat || !cat.carriedWord) return null;
    const w = cat.carriedWord;
    cat.carriedWord = null;
    w.holder = null;
    w.state = 'loose';
    w.looseAge = 0;
    w.vx = vx;
    w.vy = vy;
    w.vAngle = (vx >= 0 ? 1 : -1) * (1.8 + Math.random() * 2.2);
    return w;
  }

  function startReturnWord(w) {
    if (!w || w.state === 'returning') return;
    if (w.holder && w.holder.carriedWord === w) {
      w.holder.carriedWord = null;
      w.holder = null;
    }
    for (const c of cats) {
      if (c.playWordRef === w) c.playWordRef = null;
    }
    w.state = 'returning';
    w.returnT = 0;
    w.returnStartX = w.x;
    w.returnStartY = w.y;
    w.returnStartAngle = w.angle;
  }

  function pickWordTarget(nearX = null, nearY = null) {
    if (!hasDom || !wordSpans.length) return null;
    const avail = [];
    const heroAvail = [];
    for (const el of wordSpans) {
      if (!el.isConnected || el.classList.contains('is-stolen')) continue;
      const r = el.getBoundingClientRect();
      if (r.width > 12 && r.height > 8 && r.top >= 40 && r.bottom <= vh - 36 && r.left >= 28 && r.right <= vw - 28) {
        const entry = { el, rect: r };
        avail.push(entry);
        if (el.closest && el.closest('.hero')) heroAvail.push(entry);
      }
    }
    if (heroAvail.length > 0 && (heistCount === 0 || Math.random() < 0.72)) {
      return heroAvail[Math.floor(Math.random() * heroAvail.length)];
    }
    if (!avail.length) return null;
    if (nearX !== null && nearY !== null) {
      avail.sort((a, b) => dist(nearX, nearY, a.rect.left, a.rect.top) - dist(nearX, nearY, b.rect.left, b.rect.top));
      return avail[Math.floor(Math.random() * Math.min(4, avail.length))];
    }
    return avail[Math.floor(Math.random() * avail.length)];
  }

  function pickComponentTarget() {
    if (!hasDom) return null;
    const candidates = [];
    const addCandidate = (el, action) => {
      if (!el || !el.isConnected || el === lastBattedEl) return;
      const r = el.getBoundingClientRect();
      if (r.width > 8 && r.height > 8 && r.top >= 18 && r.bottom <= vh - 18 && r.left >= 18 && r.right <= vw - 18) {
        candidates.push({ el, action, rect: r });
      }
    };
    document.querySelectorAll('.tone-btn:not(.is-active)').forEach((el) => {
      addCandidate(el, 'click');
      addCandidate(el, 'click');
    });
    const statusBtn = document.querySelector('#status-btn');
    addCandidate(statusBtn, 'click');
    addCandidate(statusBtn, 'click');
    document.querySelectorAll('.ul-link, .brand, .career-org').forEach((el) => addCandidate(el, 'knock'));
    const themeBtn = document.querySelector('#theme-btn');
    if (themeBtn) {
      const canFlipTheme = (simElapsed - lastThemeBat > 45) && (simElapsed - lastUserThemeToggle > 15);
      addCandidate(themeBtn, canFlipTheme ? 'theme' : 'knock');
    }
    const dnpBtn = document.querySelector('#dnp-btn');
    if (dnpBtn) addCandidate(dnpBtn, dnpBtn.textContent.trim() === 'do not press' ? 'dnp' : 'knock');
    if (!candidates.length) return null;
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  function applyComponentBat(el, action, cat, wreck = false) {
    if (!hasDom || !el || !el.isConnected) return;
    lastBattedEl = el;
    const br = el.getBoundingClientRect();
    spawnHeistSparks(br.left + br.width * 0.5, br.top + br.height * 0.5);
    if (wreck) spawnClawMark(br.left + br.width * 0.5, br.top + br.height * 0.5, cat.dir);
    el.style.setProperty('--bat-rot', `${cat.dir * (wreck ? 14 : 8)}deg`);
    el.classList.remove('cat-batted');
    void el.offsetWidth;
    el.classList.add('cat-batted');
    setTimeout(() => el.classList.remove('cat-batted'), 440);

    const knockAskew = () => {
      const prevDx = parseFloat(el.dataset.catDx || '0');
      const prevDy = parseFloat(el.dataset.catDy || '0');
      const prevRot = parseFloat(el.dataset.catRot || '0');
      const stepX = wreck ? (14 + Math.random() * 12) : (6 + Math.random() * 6);
      const stepY = wreck ? (6 + Math.random() * 12) : (2 + Math.random() * 4);
      const stepR = wreck ? (10 + Math.random() * 10) : (5 + Math.random() * 6);
      const nextDx = clamp(Math.round(prevDx + cat.dir * stepX), -46, 46);
      const nextDy = clamp(Math.round(prevDy + stepY), -16, 42);
      const nextRot = clamp(Math.round(prevRot + cat.dir * stepR), -28, 28);
      el.dataset.catDx = String(nextDx);
      el.dataset.catDy = String(nextDy);
      el.dataset.catRot = String(nextRot);
      el.style.setProperty('--cat-dx', `${nextDx}px`);
      el.style.setProperty('--cat-dy', `${nextDy}px`);
      el.style.setProperty('--cat-rot', `${nextRot}deg`);
      el.classList.add('cat-knocked');
    };

    if (action === 'click') {
      el.click();
      if (wreck) knockAskew();
      cat.mark = wreck ? '#' : '♪';
      cat.markTimer = 0.95;
    } else if (action === 'theme') {
      lastThemeBat = simElapsed;
      el.click();
      if (wreck) knockAskew();
      cat.mark = wreck ? '#' : '!';
      cat.markTimer = 0.95;
      if (!wreck) startStartle(cat, cat.x + cat.dir * 18, cat.y);
    } else if (action === 'dnp') {
      el.click();
      if (wreck) knockAskew();
      cat.mark = wreck ? '#' : '!';
      cat.markTimer = 0.9;
      if (!wreck) {
        setTimeout(() => {
          if (cat.goal !== 'nap' && cat.rampageTimer <= 0) startStartle(cat, vw - 40, vh - 40);
        }, 260);
      }
    } else {
      knockAskew();
      cat.mark = wreck ? '#' : '♪';
      cat.markTimer = 0.85;
    }
  }

  function startRampage(cat) {
    cat.rampageTimer = 10.5;
    cat.anger = 1.0;
    cat.mark = '#';
    cat.markTimer = 2.0;
    cat.rampageStepTimer = 0;
    cat.rampageKind = 'word';
    cat.targetWordEl = null;
    cat.targetCompEl = null;
    if (cat.carriedWord) dropCarriedWord(cat, cat.dir * 160, -180);
    spawnHeistSparks(cat.x, cat.y - 20);
    spawnClawMark(cat.x, cat.y - 10, cat.dir);
    if (cat.onTree > 0) startHopDown(cat, 'rampage');
    else setGoal(cat, 'rampage', 10.0, 12.5, {}, true);
  }

  function disturbCat(cat, amount, fromX, fromY) {
    if (!cat || cat.rampageTimer > 0) return;
    cat.anger = clamp(cat.anger + amount, 0, 1);
    if (cat.anger >= 0.42) {
      cat.mark = '#';
      cat.markTimer = 1.2;
    }
    if (cat.anger >= 0.85) {
      startRampage(cat);
      return;
    }
    void fromX;
    void fromY;
  }

  function pickRampageTarget(cat) {
    cat.rampageKind = cat.rampageKind === 'word' ? 'comp' : 'word';
    if (hasDom && cat.rampageKind === 'word') {
      const words = [];
      for (const el of wordSpans) {
        if (!el.isConnected || el.classList.contains('is-stolen')) continue;
        const r = el.getBoundingClientRect();
        if (r.width > 10 && r.height > 8 && r.top >= 40 && r.bottom <= vh - 36 && r.left >= 24 && r.right <= vw - 24) {
          words.push({ el, rect: r });
        }
      }
      if (words.length) {
        const pick = words[Math.floor(Math.random() * words.length)];
        return { kind: 'word', el: pick.el, x: pick.rect.left + pick.rect.width * 0.5, y: pick.rect.bottom + 8 };
      }
    }
    if (hasDom) {
      const comps = [];
      const addComp = (el, action) => {
        if (!el || !el.isConnected || el === cat.targetCompEl) return;
        const r = el.getBoundingClientRect();
        if (r.width > 8 && r.height > 8 && r.top >= 18 && r.bottom <= vh - 18 && r.left >= 18 && r.right <= vw - 18) {
          comps.push({ el, action, rect: r });
        }
      };
      document.querySelectorAll('.tone-btn:not(.is-active), #status-btn').forEach((el) => addComp(el, Math.random() < 0.6 ? 'click' : 'knock'));
      document.querySelectorAll('h1, .ul-link, .brand, .career-org, .career-dates, .nav-links a, #dnp-btn').forEach((el) => addComp(el, 'knock'));
      const themeBtn = document.querySelector('#theme-btn');
      if (themeBtn) {
        const canFlipTheme = (simElapsed - lastThemeBat > 30) && (simElapsed - lastUserThemeToggle > 12);
        addComp(themeBtn, canFlipTheme && Math.random() < 0.45 ? 'theme' : 'knock');
      }
      if (comps.length) {
        const pick = comps[Math.floor(Math.random() * comps.length)];
        return { kind: 'comp', el: pick.el, action: pick.action, x: pick.rect.left + pick.rect.width * 0.5, y: pick.rect.bottom + 10 };
      }
    }
    const pt = clampPageTarget(60 + Math.random() * (vw - 120), 90 + Math.random() * (vh - 120));
    return { kind: 'spot', x: pt.x, y: pt.y };
  }

  // Clicking empty whitespace emits acoustic noise; clicking a word dispatches a word heist; clicking a stolen gap restores it.
  window.addEventListener('pointerdown', (e) => {
    const tEl = e.target;
    const rawPtX = clamp(e.clientX, 24, vw - 24), rawPtY = clamp(e.clientY, 24, vh - 20);
    if (hasDom && tEl && tEl.closest) {
      const stolenEl = tEl.closest('.cat-word.is-stolen');
      if (stolenEl) {
        const match = stolenWords.find((w) => w.el === stolenEl);
        if (match) startReturnWord(match);
        const nearest = dist(miso.x, miso.y, rawPtX, rawPtY) <= dist(biscuit.x, biscuit.y, rawPtX, rawPtY) ? miso : biscuit;
        if (nearest.disturbCooldown <= 0) {
          nearest.disturbCooldown = 0.25;
          disturbCat(nearest, 0.28, rawPtX, rawPtY);
        }
        return;
      }
      if (tEl.closest('a,button,input,textarea,select,.tone-switch')) return;
    }

    const ptX = rawPtX, ptY = rawPtY;
    const looseHit = stolenWords.find((w) => w.state === 'loose' && dist(ptX, ptY, w.x, w.y) < 34);
    if (looseHit) {
      const dirX = looseHit.x >= ptX ? 1 : -1;
      looseHit.vx = dirX * (130 + Math.random() * 80);
      looseHit.vy = -180;
      looseHit.vAngle = dirX * 6;
      const awake = cats.filter((c) => !c.carriedWord && c.pose !== 'nap' && c.goal !== 'flee' && c.goal !== 'startled' && c.rampageTimer <= 0);
      const actor = awake[0] || cats[0];
      if (actor && actor.onTree === 0 && actor.rampageTimer <= 0) {
        setGoal(actor, 'play_word', 2.8, 5.5, { playWordRef: looseHit }, true);
      }
      return;
    }

    if (hasDom && !reduceMotion && tEl && tEl.closest && stolenWords.length < 6) {
      const wordEl = tEl.closest('.cat-word:not(.is-stolen)');
      if (wordEl) {
        const wr = wordEl.getBoundingClientRect();
        const tx = wr.left + wr.width * 0.5, ty = wr.bottom + 8;
        noiseWaves.push({ x: ptX, y: ptY, age: 0, dur: 0.75 });
        noise.x = ptX; noise.y = ptY; noise.timer = 3.2; noise.seq += 1;
        const pool = cats.filter((c) => !c.carriedWord && c.rampageTimer <= 0 && c.goal !== 'flee' && c.goal !== 'startled' && c.goal !== 'hop_up' && c.goal !== 'hop_down');
        const actor = pool.find((c) => c.id === 'biscuit' && c.goal !== 'eat')
          || pool.find((c) => c.pose !== 'nap')
          || pool[0];
        if (actor) {
          actor.boredom = Math.max(0, actor.boredom - 0.35);
          actor.mark = '?'; actor.markTimer = 0.85;
          const extra = { targetWordEl: wordEl, x: tx, y: ty };
          if (actor.onTree > 0) startHopDown(actor, 'steal_word', extra);
          else setGoal(actor, 'steal_word', 9.0, 16.0, extra, true);
          return;
        }
      }
    }

    noiseWaves.push({ x: ptX, y: ptY, age: 0, dur: 0.95 });
    noise.x = ptX; noise.y = ptY; noise.timer = 4.6; noise.seq += 1;

    for (const c of cats) {
      const dNoise = dist(c.x, c.y - 16 * c.scale, ptX, ptY);
      if (dNoise < 180 && c.disturbCooldown <= 0) {
        c.disturbCooldown = 0.25;
        disturbCat(c, 0.44, ptX, ptY);
      } else if (dNoise < 280 && c.disturbCooldown <= 0) {
        c.disturbCooldown = 0.25;
        disturbCat(c, 0.20, ptX, ptY);
      }
      if (isOnHeist(c)) continue;
      c.boredom = Math.max(0, c.boredom - 0.35);

      if (dNoise < 115) {
        if (c.pose === 'nap') {
          setGoal(c, 'watch_noise', 2.2, 4.0, {}, true);
          c.mark = '?'; c.markTimer = 0.9;
        } else if (c.goal !== 'flee' && c.goal !== 'startled' && c.goal !== 'hop_up' && c.goal !== 'hop_down' && c.startleCooldown <= 0) {
          if (c.onTree > 0) {
            setGoal(c, 'watch_noise', 2.0, 3.6, {}, true);
            c.mark = '!'; c.markTimer = 0.8;
          } else {
            startStartle(c, ptX, ptY);
          }
        }
      } else if (dNoise < 390) {
        if (c.pose === 'nap') {
          c.earTwitchL = 0.55; c.earTwitchR = -0.45;
        } else if (c.id === 'biscuit' && c.goal !== 'flee' && c.goal !== 'startled' && c.goal !== 'eat' && c.goal !== 'hop_up' && c.goal !== 'hop_down') {
          c.mark = '?'; c.markTimer = 0.85;
          const ang = Math.atan2(c.y - ptY, c.x - ptX);
          const spot = clampWalkable(ptX + Math.cos(ang) * 76, ptY + Math.sin(ang) * 76);
          if (c.onTree > 0) startHopDown(c, 'investigate_noise', spot);
          else setGoal(c, 'investigate_noise', 2.2, 4.6, spot);
        } else if (c.goal !== 'eat' && c.goal !== 'flee' && c.goal !== 'startled' && c.goal !== 'hop_up' && c.goal !== 'hop_down') {
          setGoal(c, 'watch_noise', 1.8, 3.6);
        }
      } else if (c.pose !== 'nap') {
        c.noiseGlanceTimer = 1.6;
        c.earTwitchL = 0.45; c.earTwitchR = -0.35;
      }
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

  function startHop(cat, destX, destY, targetTree, goalName, minDur, maxDur, nextGoalAfter = null) {
    cat.goal = goalName;
    cat.goalElapsed = 0;
    cat.minDuration = minDur;
    cat.maxDuration = maxDur;
    cat.phaseTimer = 0;
    cat.arrived = false;
    cat.targetTree = targetTree;
    cat.pendingGoal = nextGoalAfter;
    cat.pounceStartX = cat.x; cat.pounceStartY = cat.y;
    cat.pounceEndX = destX; cat.pounceEndY = destY;
    cat.targetX = destX; cat.targetY = destY;
    cat.pounceT = 0;
    setPose(cat, 'hop', 0.45, true);
    if (Math.abs(destX - cat.x) > 10) setDir(cat, destX >= cat.x ? 1 : -1, true);
  }

  function startHopDown(cat, nextGoal, nextExtra = {}) {
    startHop(cat, props.tree.baseSpot.x, props.tree.baseSpot.y, 0, 'hop_down', 0.45, 0.6, { goal: nextGoal, extra: nextExtra });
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
    if (goal !== 'steal_word' && cat.carriedWord) {
      dropCarriedWord(cat, cat.dir * 55, -135);
    }
    cat.goal = goal;
    cat.goalElapsed = 0;
    cat.minDuration = minDur;
    cat.maxDuration = maxDur;
    cat.phaseTimer = 0;
    cat.arrived = false;
    cat.pendingGoal = null;
    cat.targetWordEl = extra.targetWordEl !== undefined ? extra.targetWordEl : (goal === 'steal_word' ? cat.targetWordEl : null);
    cat.playWordRef = extra.playWordRef !== undefined ? extra.playWordRef : (goal === 'play_word' ? cat.playWordRef : null);
    cat.targetCompEl = extra.targetCompEl !== undefined ? extra.targetCompEl : (goal === 'bat_component' ? cat.targetCompEl : null);
    cat.targetCompAction = extra.targetCompAction !== undefined ? extra.targetCompAction : '';
    cat.compBatted = false;
    cat.carryPhase = 0;
    if (extra.x !== undefined) cat.targetX = extra.x;
    if (extra.y !== undefined) cat.targetY = extra.y;
    if (extra.targetTree !== undefined) cat.targetTree = extra.targetTree;

    if (goal === 'nap' || goal === 'cuddle_nap') {
      if (dist(cat.x, cat.y, cat.targetX, cat.targetY) <= 22) {
        cat.arrived = true;
        setPose(cat, 'nap', 1.2, force);
      } else {
        setPose(cat, 'walk', 0.6, force);
      }
    } else if (goal === 'tree_perch' || goal === 'tree_nap') {
      if (cat.onTree === cat.targetTree && dist(cat.x, cat.y, cat.targetX, cat.targetY) <= 24) {
        cat.arrived = true;
        setPose(cat, goal === 'tree_nap' ? 'nap' : 'sit', 1.0, force);
      } else {
        setPose(cat, 'walk', 0.6, force);
      }
    } else if (goal === 'eat' || goal === 'scratch_tree' || goal === 'investigate_noise' || goal === 'inspect_cursor') {
      if (dist(cat.x, cat.y, cat.targetX, cat.targetY) <= 22) {
        cat.arrived = true;
        setPose(cat, goal === 'eat' ? 'eat' : goal === 'scratch_tree' ? 'scratch' : 'inspect', 0.8, force);
      } else {
        setPose(cat, 'walk', 0.6, force);
      }
    } else if (goal === 'steal_word' || goal === 'play_word' || goal === 'bat_component') {
      setPose(cat, 'walk', 0.55, force);
    } else if (goal === 'rampage') {
      setPose(cat, 'zoomies', 0.65, force);
    } else if (goal === 'hunt_cursor' || goal === 'play_chase') {
      setPose(cat, 'stalk', 0.75, force);
    } else if (goal === 'watch_cursor' || goal === 'watch_noise' || goal === 'sit') {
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
    if (cat.goal === 'hop_up' || cat.goal === 'hop_down') return;
    if (cat.carriedWord) return;
    if ((cat.goal === 'steal_word' || cat.goal === 'bat_component' || cat.goal === 'play_word' || cat.goal === 'rampage') && cat.goalElapsed < cat.maxDuration) return;
    const isHysteresis = cat.goalElapsed < cat.minDuration;
    if (isHysteresis && cat.goal !== 'flee' && cat.goal !== 'startled') return;

    const otherOnBed = dist(other.x, other.y, props.bed.x, props.bed.y) < 42;
    const treeAvailable = cat.treeCooldown <= 0 && other.onTree === 0;
    const looseWord = (hasDom && !reduceMotion) ? stolenWords.find((w) => w.state === 'loose' && w.bats < 3) : null;
    const canMischief = hasDom && !reduceMotion && cat.mischiefCooldown <= 0;

    const scores = {
      nap: (1 - cat.energy) * (0.62 + cat.sleepBias * 0.42) - (mouse.inside && dMouse < 130 ? 0.2 : 0),
      eat: cat.hunger > 0.50 ? 0.52 + cat.hunger * 0.62 : 0,
      scratch_tree: cat.onTree === 0 && cat.energy > 0.48 && cat.boredom > 0.18 ? 0.34 + cat.energy * 0.20 : 0,
      tree_perch: treeAvailable && cat.energy > 0.46 ? (cat.id === 'biscuit' ? 0.48 : 0.30) + cat.curiosity * 0.16 : (cat.onTree > 0 ? 0.36 : 0),
      tree_nap: (cat.onTree > 0 || treeAvailable) && cat.energy < 0.44 ? 0.50 + cat.sleepBias * 0.25 : 0,
      sit: 0.24,
      groom: 0.26 + (cat.boredom * 0.22) + (cat.goal === 'hunt_cursor' ? 0.34 : 0),
      wander_margin: 0.24 + cat.energy * 0.20 + cat.boredom * 0.15,
      watch_cursor: mouse.inside && dMouse < 420 ? 0.34 + cat.curiosity * 0.32 * (1 - cat.boredom * 0.78) + (1 - cat.trust) * 0.25 : 0,
      inspect_cursor: cat.onTree === 0 && mouse.inside && dMouse >= 70 && dMouse < 290 && mouse.speed < 200 && cat.trust > 0.5
        ? (0.40 + cat.curiosity * 0.46) * (1 - cat.boredom * 0.92) : 0,
      hunt_cursor: cat.onTree === 0 && mouse.inside && cat.hunterBias > 0.4 && dMouse > 115 && dMouse < 340 && mouse.lastMoveAge < 2.2 && mouse.speed < 440 && cat.energy > 0.46 && cat.trust > 0.45
        ? (0.56 + cat.curiosity * 0.38) * cat.hunterBias * (1 - cat.boredom * 0.7) : 0,
      play_word: looseWord && !cat.carriedWord ? 0.92 : 0,
      steal_word: canMischief && !cat.carriedWord && stolenWords.length < 6 && wordSpans.length > 0 && cat.energy > 0.34
        ? (cat.nextMischief === 'steal_word' ? 0.92 : 0.72) + cat.curiosity * 0.12 : 0,
      bat_component: canMischief && !cat.carriedWord && cat.energy > 0.34
        ? (cat.nextMischief === 'bat_component' ? 0.92 : 0.72) + cat.curiosity * 0.12 : 0,
      social_sniff: other.onTree === 0 && cat.social * 0.56 * (dOther > 110 && other.goal !== 'flee' && other.goal !== 'zoomies' ? 1 : 0.25) || 0,
      play_chase: cat.onTree === 0 && other.onTree === 0 && cat.hunterBias > 0.5 && other.pose !== 'nap' && cat.energy > 0.7 && cat.social > 0.52 && dOther < 340 ? 0.56 * cat.social * cat.energy : 0,
      cuddle_nap: other.pose === 'nap' && other.onTree === 0 && cat.energy < 0.48 ? 0.58 * cat.social + (1 - cat.energy) * 0.32 : 0,
      zoomies: cat.id === 'biscuit' && cat.energy > 0.88 && cat.boredom > 0.35 ? 0.72 : 0,
    };

    if (cat.goal in scores && cat.goalElapsed < cat.maxDuration) {
      scores[cat.goal] += 0.18;
    }

    let bestGoal = 'groom', bestVal = -1;
    for (const k in scores) {
      if (scores[k] > bestVal) { bestVal = scores[k]; bestGoal = k; }
    }
    if (bestGoal === cat.goal && cat.goalElapsed < cat.maxDuration) return;
    if ((bestGoal === 'nap' || bestGoal === 'tree_nap') && (cat.goal === 'nap' || cat.goal === 'tree_nap') && cat.pose === 'nap') {
      cat.goalElapsed = 0;
      return;
    }

    const goalTarget = {};
    if (bestGoal === 'nap') {
      const p = (!otherOnBed && (cat.id === 'miso' || Math.random() < 0.55))
        ? { x: props.bed.x, y: props.bed.y - 4 }
        : clampWalkable(perches[Math.floor(Math.random() * perches.length)].x, perches[Math.floor(Math.random() * perches.length)].y);
      goalTarget.x = p.x; goalTarget.y = p.y;
    } else if (bestGoal === 'cuddle_nap') {
      const side = other.x > vw * 0.5 ? -94 : 94;
      const cPos = clampWalkable(other.x + side, other.y + 4);
      goalTarget.x = cPos.x; goalTarget.y = cPos.y;
    } else if (bestGoal === 'eat') {
      goalTarget.x = clamp(props.bowls.foodX - 24, 52, vw - 52);
      goalTarget.y = clamp(props.bowls.y - 4, isDesktopLayout() ? 140 : vh - 80, vh - 20);
    } else if (bestGoal === 'scratch_tree') {
      goalTarget.x = props.tree.scratchSpot.x;
      goalTarget.y = props.tree.scratchSpot.y;
    } else if (bestGoal === 'steal_word') {
      const pick = pickWordTarget(cat.x, cat.y);
      if (!pick) bestGoal = 'wander_margin';
      else {
        goalTarget.targetWordEl = pick.el;
        goalTarget.x = pick.rect.left + pick.rect.width * 0.5;
        goalTarget.y = pick.rect.bottom + 8;
      }
    } else if (bestGoal === 'play_word') {
      if (!looseWord) bestGoal = 'sit';
      else {
        goalTarget.playWordRef = looseWord;
        goalTarget.x = looseWord.x;
        goalTarget.y = looseWord.y;
      }
    } else if (bestGoal === 'bat_component') {
      const pick = pickComponentTarget();
      if (!pick) bestGoal = 'wander_margin';
      else {
        goalTarget.targetCompEl = pick.el;
        goalTarget.targetCompAction = pick.action;
        goalTarget.x = pick.rect.left + pick.rect.width * 0.5;
        goalTarget.y = pick.rect.bottom + 12;
      }
    } else if (bestGoal === 'tree_perch' || bestGoal === 'tree_nap') {
      const lvl = (props.tree.hasTop && (Math.random() < 0.52 || cat.onTree === 2)) ? 2 : 1;
      goalTarget.targetTree = lvl;
      if (cat.onTree === 0) {
        goalTarget.x = props.tree.baseSpot.x; goalTarget.y = props.tree.baseSpot.y;
        if (dist(cat.x, cat.y, goalTarget.x, goalTarget.y) <= 22) {
          const sp = lvl === 2 ? props.tree.topSpot : props.tree.midSpot;
          startHop(cat, sp.x, sp.y, lvl, 'hop_up', 0.45, 0.6, { goal: bestGoal, extra: { x: sp.x, y: sp.y, targetTree: lvl } });
          return;
        }
      } else {
        const sp = lvl === 2 ? props.tree.topSpot : props.tree.midSpot;
        goalTarget.x = sp.x; goalTarget.y = sp.y;
        if (lvl !== cat.onTree) {
          startHop(cat, sp.x, sp.y, lvl, 'hop_up', 0.45, 0.6, { goal: bestGoal, extra: goalTarget });
          return;
        }
      }
    } else if (bestGoal === 'inspect_cursor') {
      const ang = Math.atan2(cat.y - mouse.y, cat.x - mouse.x);
      const ring = clampWalkable(mouse.x + Math.cos(ang) * 92, mouse.y + Math.sin(ang) * 92 + 12);
      goalTarget.x = ring.x; goalTarget.y = ring.y;
    } else if (bestGoal === 'social_sniff') {
      const side = cat.x >= other.x ? 78 : -78;
      const sPos = clampWalkable(other.x + side, other.y);
      goalTarget.x = sPos.x; goalTarget.y = sPos.y;
    } else if (bestGoal === 'zoomies') {
      const p = pickSafePerch(cat.x, cat.y, 260);
      goalTarget.x = p.x; goalTarget.y = p.y;
    }
    if (bestGoal === 'wander_margin') {
      const p = perches[Math.floor(Math.random() * perches.length)];
      const wPos = clampWalkable(p.x + (Math.random() - 0.5) * 30, p.y);
      goalTarget.x = wPos.x; goalTarget.y = wPos.y;
    }

    // If currently perched on the cat tree and switching to a floor goal, smoothly hop down first!
    const isTreeGoal = bestGoal === 'tree_perch' || bestGoal === 'tree_nap' || bestGoal === 'watch_cursor' || bestGoal === 'groom' || bestGoal === 'sit';
    if (cat.onTree > 0 && !isTreeGoal) {
      cat.treeCooldown = 5.0;
      startHopDown(cat, bestGoal, goalTarget);
      return;
    }

    if (bestGoal === 'nap' || bestGoal === 'cuddle_nap') setGoal(cat, bestGoal, 6, 16, goalTarget);
    else if (bestGoal === 'tree_nap') setGoal(cat, 'tree_nap', 6, 15, goalTarget);
    else if (bestGoal === 'tree_perch') setGoal(cat, 'tree_perch', 4, 9, goalTarget);
    else if (bestGoal === 'eat') setGoal(cat, 'eat', 3.5, 5.5, goalTarget);
    else if (bestGoal === 'scratch_tree') setGoal(cat, 'scratch_tree', 2.8, 4.4, goalTarget);
    else if (bestGoal === 'steal_word') setGoal(cat, 'steal_word', 9.0, 16.0, goalTarget);
    else if (bestGoal === 'play_word') setGoal(cat, 'play_word', 3.5, 7.5, goalTarget);
    else if (bestGoal === 'bat_component') setGoal(cat, 'bat_component', 8.5, 14.0, goalTarget);
    else if (bestGoal === 'inspect_cursor') setGoal(cat, 'inspect_cursor', 2.4, 5.2, goalTarget);
    else if (bestGoal === 'hunt_cursor' || bestGoal === 'play_chase') setGoal(cat, bestGoal, 2.2, 4.4);
    else if (bestGoal === 'watch_cursor') setGoal(cat, 'watch_cursor', 1.8, 4.2);
    else if (bestGoal === 'sit') setGoal(cat, 'sit', 2.2, 4.5);
    else if (bestGoal === 'social_sniff' || bestGoal === 'wander_margin') setGoal(cat, bestGoal, 2.2, 4.8, goalTarget);
    else if (bestGoal === 'zoomies') setGoal(cat, 'zoomies', 1.4, 2.2, goalTarget);
    else setGoal(cat, 'groom', 2.5, 4.8);
  }

  function updateCat(cat, other, dt, t) {
    cat.scale = lerp(cat.scale, isDesktopLayout() ? 1.0 : 0.8, dt * 4);
    cat.goalElapsed += dt;
    cat.phaseTimer += dt;
    cat.animAccum += dt;
    if (cat.animAccum >= 1 / 10) {
      cat.animFrame += Math.floor(cat.animAccum * 10);
      cat.animAccum %= (1 / 10);
    }
    if (cat.poseHold > 0) cat.poseHold -= dt;
    if (cat.dirHold > 0) cat.dirHold -= dt;
    if (cat.petCooldown > 0) cat.petCooldown -= dt;
    if (cat.startleCooldown > 0) cat.startleCooldown -= dt;
    if (cat.treeCooldown > 0) cat.treeCooldown -= dt;
    if (cat.mischiefCooldown > 0) cat.mischiefCooldown -= dt;
    if (cat.disturbCooldown > 0) cat.disturbCooldown -= dt;
    if (cat.rampageTimer <= 0 && cat.anger > 0) cat.anger = Math.max(0, cat.anger - dt * 0.022);
    if (cat.noiseGlanceTimer > 0) cat.noiseGlanceTimer -= dt;
    cat.pomSwing *= Math.pow(0.25, dt);

    cat.blinkCooldown -= dt;
    if (cat.blink > 0) cat.blink -= dt;
    else if (cat.blinkCooldown <= 0) { cat.blink = 0.14; cat.blinkCooldown = 2.6 + ((Math.sin(t + cat.seed) + 1) * 1.4); }
    if (cat.markTimer > 0) cat.markTimer -= dt;

    // Drive updates.
    const resting = cat.pose === 'nap' || cat.pose === 'sit' || cat.pose === 'groom' || cat.pose === 'pet';
    cat.energy = clamp(cat.energy + (resting ? 0.045 : -0.055) * dt, 0.08, 1);
    cat.hunger = clamp(cat.hunger + (cat.pose === 'eat' ? -0.22 : 0.014) * dt, 0.0, 1);
    cat.trust = clamp(cat.trust + (mouse.speed < 280 ? 0.04 : -0.02) * dt, 0.15, 1);
    cat.social = clamp(cat.social + (dist(cat.x, cat.y, other.x, other.y) > 200 ? 0.03 : -0.04) * dt, 0.1, 1);
    cat.petCharge = Math.max(0, cat.petCharge - dt * 0.32);

    const dMouse = mouse.inside ? dist(cat.x, cat.y - 20 * cat.scale, mouse.x, mouse.y) : 9999;
    if (mouse.inside && dMouse < 220 && mouse.stillTime > 1.8) {
      cat.boredom = clamp(cat.boredom + dt * 0.14, 0, 1);
    } else {
      cat.boredom = Math.max(0, cat.boredom - dt * 0.08);
    }

    if (cat.goal === 'startled') {
      if (cat.goalElapsed >= cat.minDuration) setGoal(cat, 'flee', 1.4, 2.8);
    } else if (cat.goal === 'hop_up' || cat.goal === 'hop_down') {
      // Wait for hop arc completion below.
    } else if (cat.goal === 'pet') {
      if (cat.goalElapsed >= 1.8 && cat.petCharge <= 0.22) {
        cat.petCooldown = 2.0;
        chooseGoal(cat, other);
      }
    } else if (cat.petCharge > 0.62 && cat.petCooldown <= 0 && cat.goal !== 'flee' && cat.goal !== 'eat' && !isOnHeist(cat)) {
      setGoal(cat, 'pet', 1.8, 3.0);
    } else {
      cat.evalTimer -= dt;
      if (cat.evalTimer <= 0 || cat.goalElapsed >= cat.maxDuration) {
        cat.evalTimer = 0.35;
        chooseGoal(cat, other);
      }
    }

    // Gaze & ear tracking (single-owner facing).
    const isMovingPose = cat.pose === 'walk' || cat.pose === 'flee' || cat.pose === 'zoomies' || cat.pose === 'hop';
    if (cat.pose === 'nap') {
      cat.lookX = cat.lookY = cat.headTilt = 0;
    } else if (cat.pose === 'eat' || cat.pose === 'scratch') {
      cat.lookX = cat.dir * 0.35; cat.lookY = cat.pose === 'eat' ? 0.45 : -0.2;
      cat.headTilt = 0;
    } else if (cat.goal === 'watch_noise' || cat.goal === 'investigate_noise' || cat.noiseGlanceTimer > 0) {
      const dxN = noise.x - cat.x, dyN = noise.y - (cat.y - 24), lenN = Math.hypot(dxN, dyN) || 1;
      cat.lookX = lerp(cat.lookX, dxN / lenN, dt * 8);
      cat.lookY = lerp(cat.lookY, dyN / lenN, dt * 8);
      cat.headTilt = lerp(cat.headTilt, clamp((dyN / lenN) * 0.2, -0.18, 0.18), dt * 6);
      if (!isMovingPose && Math.abs(dxN) > 28) setDir(cat, dxN >= 0 ? 1 : -1);
    } else if (scrollGlance > 0) {
      cat.lookY = lerp(cat.lookY, scrollGlanceDir * 0.7, dt * 10);
      cat.headTilt = lerp(cat.headTilt, scrollGlanceDir * 0.08, dt * 8);
    } else if (cat.goal === 'hunt_cursor' || cat.goal === 'watch_cursor' || cat.goal === 'inspect_cursor' || cat.goal === 'pet' || cat.goal === 'play_chase' || cat.goal === 'tree_perch') {
      const gx = cat.goal === 'play_chase' ? other.x : (mouse.inside ? mouse.x : cat.x + cat.dir * 120);
      const gy = cat.goal === 'play_chase' ? other.y - 16 : (mouse.inside ? mouse.y : cat.y - 10);
      const dxM = gx - cat.x, dyM = gy - (cat.y - 24), lenM = Math.hypot(dxM, dyM) || 1;
      cat.lookX = lerp(cat.lookX, dxM / lenM, dt * 8);
      cat.lookY = lerp(cat.lookY, dyM / lenM, dt * 8);
      cat.headTilt = lerp(cat.headTilt, clamp((dyM / lenM) * 0.2, -0.18, 0.18), dt * 6);
      if (!isMovingPose && cat.pose !== 'pounce' && Math.abs(dxM) > 28) setDir(cat, dxM >= 0 ? 1 : -1);
    } else {
      cat.lookX = lerp(cat.lookX, cat.dir * 0.25, dt * 3);
      cat.lookY = lerp(cat.lookY, 0.05, dt * 3);
      cat.headTilt = lerp(cat.headTilt, 0, dt * 3);
    }

    cat.earTwitchL = lerp(cat.earTwitchL, Math.sin(t * 1.7 + cat.seed) * 0.12, dt * 4);
    cat.earTwitchR = lerp(cat.earTwitchR, Math.cos(t * 2.1 + cat.seed) * 0.12, dt * 4);

    // Execute goal locomotion & poses.
    if (cat.goal === 'hop_up' || cat.goal === 'hop_down') {
      cat.pounceT = Math.min(1, cat.pounceT + dt / 0.45);
      const ease = smoothstep(cat.pounceT);
      cat.x = lerp(cat.pounceStartX, cat.pounceEndX, ease);
      cat.y = lerp(cat.pounceStartY, cat.pounceEndY, ease);
      if (cat.pounceT >= 1) {
        cat.onTree = cat.targetTree;
        cat.pomSwing = 0.6;
        if (cat.pendingGoal) {
          const pg = cat.pendingGoal;
          cat.pendingGoal = null;
          const durMin = pg.goal === 'rampage' ? 10.0 : pg.goal === 'steal_word' ? 9.0 : pg.goal === 'bat_component' ? 8.5 : pg.goal === 'play_word' ? 3.5 : pg.goal.includes('nap') ? 6 : 2.5;
          const durMax = pg.goal === 'rampage' ? 12.5 : pg.goal === 'steal_word' ? 16.0 : pg.goal === 'bat_component' ? 14.0 : pg.goal === 'play_word' ? 7.5 : pg.goal.includes('nap') ? 15 : 5.5;
          setGoal(cat, pg.goal, durMin, durMax, pg.extra || {}, true);
        } else {
          setGoal(cat, 'sit', 2.5, 4.5, {}, true);
        }
      }
    } else if (cat.goal === 'hunt_cursor' || cat.goal === 'play_chase') {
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
    } else if (cat.goal === 'tree_perch' || cat.goal === 'tree_nap') {
      if (cat.onTree === 0) {
        const d = dist(cat.x, cat.y, props.tree.baseSpot.x, props.tree.baseSpot.y);
        if (d > 18) {
          setPose(cat, 'walk', 0.55);
          const sp = cat.speed * 0.9;
          cat.x += ((props.tree.baseSpot.x - cat.x) / d) * sp * dt;
          cat.y += ((props.tree.baseSpot.y - cat.y) / d) * sp * dt;
          if (Math.abs(props.tree.baseSpot.x - cat.x) > 18) setDir(cat, props.tree.baseSpot.x >= cat.x ? 1 : -1);
          cat.walkPhase += dt * (sp * 0.1);
        } else {
          const lvl = cat.targetTree || 1;
          const sp = lvl === 2 ? props.tree.topSpot : props.tree.midSpot;
          startHop(cat, sp.x, sp.y, lvl, 'hop_up', 0.45, 0.6, { goal: cat.goal, extra: { x: sp.x, y: sp.y, targetTree: lvl } });
        }
      } else {
        cat.arrived = true;
        setPose(cat, cat.goal === 'tree_nap' ? 'nap' : 'sit', 0.8);
      }
    } else if (cat.goal === 'eat') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 16) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 0.88 * smoothstep(d / 24);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setDir(cat, 1, true);
        setPose(cat, 'eat', 1.8);
        if (cat.hunger < 0.05) setGoal(cat, 'groom', 2.0, 3.2);
      }
    } else if (cat.goal === 'scratch_tree') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 16) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 0.9 * smoothstep(d / 24);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setDir(cat, 1, true);
        setPose(cat, 'scratch', 1.6);
      }
    } else if (cat.goal === 'investigate_noise') {
      const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
      if (!cat.arrived && d <= 18) cat.arrived = true;
      if (!cat.arrived) {
        setPose(cat, 'walk', 0.55);
        const sp = cat.speed * 0.95 * smoothstep(d / 26);
        cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
        cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
        if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        setPose(cat, 'inspect', 0.8);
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
    } else if (cat.goal === 'steal_word') {
      if (!cat.carriedWord) {
        const wEl = cat.targetWordEl;
        if (!wEl || !wEl.isConnected || wEl.classList.contains('is-stolen')) {
          cat.mischiefCooldown = 3.0;
          cat.nextMischief = 'bat_component';
          setGoal(cat, 'sit', 1.6, 3.0);
        } else {
          const r = wEl.getBoundingClientRect();
          const wx = r.left + r.width * 0.5;
          const side = cat.x >= wx ? 14 : -14;
          const pt = clampPageTarget(wx + side, r.bottom + 8);
          const d = dist(cat.x, cat.y, pt.x, pt.y);
          if (!cat.arrived && d <= 20) {
            cat.arrived = true;
            cat.phaseTimer = 0;
            setDir(cat, wx >= cat.x ? 1 : -1, true);
            setPose(cat, 'reach', 0.42, true);
          } else if (!cat.arrived) {
            setPose(cat, 'walk', 0.55);
            const sp = cat.speed * 1.95 * smoothstep(d / 20);
            cat.x += ((pt.x - cat.x) / d) * sp * dt;
            cat.y += ((pt.y - cat.y) / d) * sp * dt;
            if (Math.abs(pt.x - cat.x) > 16) setDir(cat, pt.x >= cat.x ? 1 : -1);
            cat.walkPhase += dt * (sp * 0.1);
          } else if (cat.phaseTimer >= 0.38) {
            const stolen = stealWordNow(cat, wEl);
            if (!stolen) {
              cat.mischiefCooldown = 3.0;
              cat.nextMischief = 'bat_component';
              setGoal(cat, 'sit', 1.6, 3.0);
            } else {
              const marginDrop = isDesktopLayout()
                ? (cat.x < vw * 0.5 ? { x: clamp(wrapRect.left - 85, 64, vw - 64), y: vh - 46 } : { x: clamp(wrapRect.right + 85, 64, vw - 64), y: vh - 46 })
                : clampWalkable(clamp(cat.x + (Math.random() - 0.5) * 140, 70, vw - 70), vh - 36);
              cat.targetX = marginDrop.x;
              cat.targetY = marginDrop.y;
              cat.arrived = false;
              cat.phaseTimer = 0;
              cat.mark = '!';
              cat.markTimer = 0.7;
              setPose(cat, 'walk', 0.65, true);
              setDir(cat, cat.targetX >= cat.x ? 1 : -1, true);
            }
          }
        }
      } else {
        cat.headTilt = -0.14 * cat.dir;
        const d = dist(cat.x, cat.y, cat.targetX, cat.targetY);
        if (d <= 22 || cat.goalElapsed >= cat.maxDuration - 0.5) {
          cat.mischiefCooldown = cat.id === 'biscuit' ? 5.5 : 9.0;
          cat.nextMischief = 'bat_component';
          const w = dropCarriedWord(cat, cat.dir * (65 + Math.random() * 55), -155);
          if (w) setGoal(cat, 'play_word', 3.5, 7.5, { playWordRef: w }, true);
          else setGoal(cat, 'sit', 1.8, 3.2);
        } else {
          setPose(cat, 'walk', 0.55);
          const sp = cat.speed * 1.95;
          cat.x += ((cat.targetX - cat.x) / d) * sp * dt;
          cat.y += ((cat.targetY - cat.y) / d) * sp * dt;
          if (Math.abs(cat.targetX - cat.x) > 18) setDir(cat, cat.targetX >= cat.x ? 1 : -1);
          cat.walkPhase += dt * (sp * 0.1);
        }
      }
    } else if (cat.goal === 'play_word') {
      const w = cat.playWordRef;
      if (!w || w.state !== 'loose' || !stolenWords.includes(w)) {
        cat.playWordRef = null;
        setGoal(cat, 'sit', 1.6, 3.0);
      } else if (!cat.arrived) {
        const pt = clampPageTarget(w.x + (cat.x >= w.x ? 24 : -24), w.y + 4);
        const d = dist(cat.x, cat.y, pt.x, pt.y);
        if (d <= 24) {
          cat.arrived = true;
          cat.phaseTimer = 0;
          setDir(cat, w.x >= cat.x ? 1 : -1, true);
          setPose(cat, 'reach', 0.55, true);
        } else {
          setPose(cat, 'walk', 0.55);
          const sp = cat.speed * 1.65;
          cat.x += ((pt.x - cat.x) / d) * sp * dt;
          cat.y += ((pt.y - cat.y) / d) * sp * dt;
          if (Math.abs(pt.x - cat.x) > 18) setDir(cat, pt.x >= cat.x ? 1 : -1);
          cat.walkPhase += dt * (sp * 0.1);
        }
      } else {
        if (cat.phaseTimer >= 0.24 && cat.phaseTimer < 0.30 + dt && w.bats < 3 && cat.carryPhase <= w.bats) {
          cat.carryPhase = w.bats + 1;
          w.vx = cat.dir * (110 + Math.random() * 90);
          w.vy = -(135 + Math.random() * 75);
          w.vAngle = cat.dir * (5 + Math.random() * 5);
          w.bats += 1;
          cat.mark = '♪';
          cat.markTimer = 0.65;
        } else if (cat.phaseTimer >= 0.58) {
          if (w.bats >= 3) {
            cat.playWordRef = null;
            setGoal(cat, 'groom', 2.0, 3.6);
          } else {
            cat.arrived = false;
            cat.phaseTimer = 0;
            setPose(cat, 'walk', 0.55, true);
          }
        }
      }
    } else if (cat.goal === 'bat_component') {
      const el = cat.targetCompEl;
      if (!el || !el.isConnected) {
        cat.mischiefCooldown = 3.0;
        cat.nextMischief = 'steal_word';
        setGoal(cat, 'sit', 1.6, 3.0);
      } else {
        const r = el.getBoundingClientRect();
        const cxMid = r.left + r.width * 0.5;
        const side = cat.x < cxMid ? -22 : r.width + 22;
        const pt = clampPageTarget(r.left + side, r.bottom + 14);
        const d = dist(cat.x, cat.y, pt.x, pt.y);
        if (!cat.arrived && d <= 22) {
          cat.arrived = true;
          cat.phaseTimer = 0;
          setDir(cat, cxMid >= cat.x ? 1 : -1, true);
          setPose(cat, 'reach', 0.55, true);
        } else if (!cat.arrived) {
          setPose(cat, 'walk', 0.55);
          const sp = cat.speed * 1.95 * smoothstep(d / 20);
          cat.x += ((pt.x - cat.x) / d) * sp * dt;
          cat.y += ((pt.y - cat.y) / d) * sp * dt;
          if (Math.abs(pt.x - cat.x) > 16) setDir(cat, pt.x >= cat.x ? 1 : -1);
          cat.walkPhase += dt * (sp * 0.1);
        } else {
          if (!cat.compBatted && cat.phaseTimer >= 0.36) {
            cat.compBatted = true;
            cat.mischiefCooldown = cat.id === 'biscuit' ? 5.5 : 9.0;
            cat.nextMischief = 'steal_word';
            applyComponentBat(el, cat.targetCompAction || 'knock', cat);
          }
          if (cat.compBatted && cat.goal === 'bat_component' && cat.phaseTimer >= 1.1) {
            setGoal(cat, 'sit', 1.8, 3.2);
          }
        }
      }
    } else if (cat.goal === 'rampage') {
      cat.rampageTimer -= dt;
      cat.rampageStepTimer -= dt;
      cat.mark = '#';
      cat.markTimer = Math.max(cat.markTimer, 0.4);
      setPose(cat, 'zoomies', 0.65);

      if ((!cat.targetWordEl && !cat.targetCompEl) || cat.rampageStepTimer <= 0) {
        const tgt = pickRampageTarget(cat);
        cat.targetWordEl = tgt.kind === 'word' ? tgt.el : null;
        cat.targetCompEl = tgt.kind === 'comp' ? tgt.el : null;
        cat.targetCompAction = tgt.action || 'knock';
        cat.targetX = tgt.x;
        cat.targetY = tgt.y;
        cat.rampageStepTimer = 2.4;
      }

      let tx = cat.targetX, ty = cat.targetY;
      if (cat.targetWordEl) {
        if (!cat.targetWordEl.isConnected || cat.targetWordEl.classList.contains('is-stolen')) {
          cat.targetWordEl = null;
        } else {
          const r = cat.targetWordEl.getBoundingClientRect();
          tx = r.left + r.width * 0.5;
          ty = r.bottom + 8;
        }
      } else if (cat.targetCompEl) {
        if (!cat.targetCompEl.isConnected) {
          cat.targetCompEl = null;
        } else {
          const r = cat.targetCompEl.getBoundingClientRect();
          tx = r.left + r.width * 0.5;
          ty = r.bottom + 10;
        }
      }

      const pt = clampPageTarget(tx, ty);
      const d = dist(cat.x, cat.y, pt.x, pt.y);
      if (d > 34) {
        const sp = cat.speed * 2.55;
        cat.x += ((pt.x - cat.x) / d) * sp * dt;
        cat.y += ((pt.y - cat.y) / d) * sp * dt;
        if (Math.abs(pt.x - cat.x) > 16) setDir(cat, pt.x >= cat.x ? 1 : -1);
        cat.walkPhase += dt * (sp * 0.1);
      } else {
        if (cat.targetWordEl && !cat.targetWordEl.classList.contains('is-stolen')) {
          const w = stealWordNow(cat, cat.targetWordEl, true);
          if (w) {
            dropCarriedWord(cat, (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 140), -210 - Math.random() * 80);
          }
          spawnClawMark(cat.x, cat.y - 14, cat.dir);
          cat.targetWordEl = null;
        } else if (cat.targetCompEl) {
          applyComponentBat(cat.targetCompEl, cat.targetCompAction || 'knock', cat, true);
          cat.targetCompEl = null;
        } else {
          spawnClawMark(cat.x, cat.y - 14, cat.dir);
        }
        cat.rampageStepTimer = 0;
      }

      if (!bowlsSpilled && dist(cat.x, cat.y, props.bowls.x, props.bowls.y) < 82) {
        bowlsSpilled = true;
        spawnHeistSparks(props.bowls.x, props.bowls.y);
        for (let i = 0; i < 14; i++) {
          spilledKibble.push({
            x: props.bowls.foodX + (Math.random() - 0.5) * 68,
            y: props.bowls.y + (Math.random() - 0.3) * 26,
            r: 1.8 + Math.random() * 1.4,
            seed: i * 17,
          });
        }
      }

      if (dist(cat.x, cat.y, other.x, other.y) < 115 && other.rampageTimer <= 0 && other.disturbCooldown <= 0) {
        other.disturbCooldown = 1.0;
        disturbCat(other, 0.45, cat.x, cat.y);
      }

      if (cat.rampageTimer <= 0) {
        cat.rampageTimer = 0;
        cat.anger = 0.25;
        cat.energy = 0.30;
        cat.mischiefCooldown = 6.0;
        cat.targetWordEl = null;
        cat.targetCompEl = null;
        setGoal(cat, 'groom', 2.2, 3.8);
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

    const isActingOnPage = cat.goal === 'steal_word' || cat.goal === 'play_word' || cat.goal === 'bat_component' || !!cat.carriedWord;
    const behindText =
      !isActingOnPage &&
      cat.x > wrapRect.left - 14 &&
      cat.x < wrapRect.right + 14 &&
      cat.y > wrapRect.top + 10 &&
      cat.y < wrapRect.bottom - 10;
    const dimAlpha = isDesktopLayout() ? 0.28 : 0.44;
    cat.renderAlpha = lerp(cat.renderAlpha, isActingOnPage ? 0.94 : (behindText ? dimAlpha : 0.86), dt * 6);
  }

  function updateStolenWords(dt, t) {
    for (let i = stolenWords.length - 1; i >= 0; i--) {
      const w = stolenWords[i];
      if (!w.el || !w.el.isConnected) {
        if (w.holder && w.holder.carriedWord === w) w.holder.carriedWord = null;
        stolenWords.splice(i, 1);
        continue;
      }
      if (w.state === 'carried') {
        const h = w.holder;
        if (!h || h.pose === 'startled' || h.pose === 'flee' || h.pose === 'nap' || h.pose === 'eat') {
          dropCarriedWord(h || { carriedWord: w }, ((h && h.dir) || 1) * -60, -140);
          continue;
        }
        const mp = getCatMouthPos(h);
        w.x = lerp(w.x, mp.x, Math.min(1, dt * 20));
        w.y = lerp(w.y, mp.y, Math.min(1, dt * 20));
        w.angle = lerp(w.angle, mp.tilt + Math.sin(t * 7 + h.seed) * 0.06, Math.min(1, dt * 14));
      } else if (w.state === 'loose') {
        w.looseAge += dt;
        w.vy += 420 * dt;
        w.x += w.vx * dt;
        w.y += w.vy * dt;
        w.angle += w.vAngle * dt;
        const floorY = vh - 22;
        if (w.y >= floorY) {
          w.y = floorY;
          if (Math.abs(w.vy) > 45) w.vy = -w.vy * 0.48;
          else w.vy = 0;
          w.vx *= Math.pow(0.08, dt);
          w.vAngle *= Math.pow(0.06, dt);
        } else {
          w.vx *= Math.pow(0.55, dt);
          w.vAngle *= Math.pow(0.45, dt);
        }
        const halfW = Math.max(36, (w.width || 60) * 0.5 + 8);
        if (w.x < halfW) { w.x = halfW; w.vx = Math.abs(w.vx) * 0.7; w.vAngle = -w.vAngle; }
        if (w.x > vw - halfW) { w.x = vw - halfW; w.vx = -Math.abs(w.vx) * 0.7; w.vAngle = -w.vAngle; }
      } else if (w.state === 'returning') {
        w.returnT = Math.min(1, w.returnT + dt / 0.55);
        const ease = smoothstep(w.returnT);
        const r = w.el.getBoundingClientRect();
        const tx = r.left + r.width * 0.5;
        const ty = r.top + r.height * 0.5;
        w.x = lerp(w.returnStartX, tx, ease);
        w.y = lerp(w.returnStartY, ty, ease) - Math.sin(w.returnT * Math.PI) * 38;
        w.angle = lerp(w.returnStartAngle, 0, ease);
        if (w.returnT >= 1) {
          w.el.classList.remove('is-stolen');
          w.el.classList.add('is-returning');
          const restoredEl = w.el;
          setTimeout(() => restoredEl.classList.remove('is-returning'), 360);
          stolenWords.splice(i, 1);
        }
      }
    }
  }

  function updatePhysics(dt, t) {
    simElapsed = t;
    if (mouse.inside) {
      mouse.stillTime += dt;
      mouse.lastMoveAge += dt;
      mouse.vx *= Math.pow(0.05, dt);
      mouse.vy *= Math.pow(0.05, dt);
      mouse.speed = Math.hypot(mouse.vx, mouse.vy);
    }
    if (scrollGlance > 0) scrollGlance = Math.max(0, scrollGlance - dt);
    if (noise.timer > 0) noise.timer = Math.max(0, noise.timer - dt);

    for (let i = noiseWaves.length - 1; i >= 0; i--) {
      noiseWaves[i].age += dt;
      if (noiseWaves[i].age >= noiseWaves[i].dur) noiseWaves.splice(i, 1);
    }
    for (let i = heistSparks.length - 1; i >= 0; i--) {
      heistSparks[i].age += dt;
      if (heistSparks[i].age >= heistSparks[i].dur) heistSparks.splice(i, 1);
    }

    updateCat(miso, biscuit, dt, t);
    updateCat(biscuit, miso, dt, t);
    updateStolenWords(dt, t);

    const dx = biscuit.x - miso.x, dy = biscuit.y - miso.y, d = Math.hypot(dx, dy);
    const mMoving = (miso.pose === 'walk' || miso.pose === 'flee' || miso.pose === 'zoomies') && !miso.arrived;
    const bMoving = (biscuit.pose === 'walk' || biscuit.pose === 'flee' || biscuit.pose === 'zoomies') && !biscuit.arrived;
    if (d > 0.1 && d < 72 && mMoving && bMoving) {
      const push = (72 - d) * 0.5;
      biscuit.x = clamp(biscuit.x + (dx / d) * push, 52, vw - 52);
      miso.x = clamp(miso.x - (dx / d) * push, 52, vw - 52);
    }
  }

  function drawProps(pal, t) {
    const s = props.scale;
    const propAlpha = (px, py) => {
      const behind = px > wrapRect.left - 18 && px < wrapRect.right + 18 && py > wrapRect.top + 8 && py < wrapRect.bottom - 8;
      return behind ? (isDesktopLayout() ? 0.34 : 0.44) : 0.82;
    };

    // 1. Cozy round bed cushion in loose storyboard blue-pencil lines + faint stipple dots.
    ctx.save();
    ctx.globalAlpha = propAlpha(props.bed.x, props.bed.y);
    inkBlob(ctx, props.bed.x, props.bed.y, 44 * s, 15 * s, { seed: 21, amp: 0.72, width: 1.5, color: pal.prop, fill: pal.bg });
    inkBlob(ctx, props.bed.x, props.bed.y - 1.5 * s, 31 * s, 8.5 * s, { seed: 22, amp: 0.55, width: 1.1, color: pal.propFaint });
    inkStroke(ctx, [['M', props.bed.x - 52 * s, props.bed.y + 13 * s], ['L', props.bed.x + 56 * s, props.bed.y + 13 * s]], { seed: 24, amp: 0.5, width: 1.0, color: pal.propFaint });
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = pal.propFaint;
      ctx.beginPath();
      ctx.arc(props.bed.x + (i - 3.5) * 11 * s, props.bed.y + (16 + (i % 2) * 3) * s, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();

    // 2. Food & water bowls (tilted + scattered pellets when kicked during a rampage).
    ctx.save();
    ctx.globalAlpha = propAlpha(props.bowls.x, props.bowls.y);
    for (const [bx, isFood] of [[props.bowls.foodX, true], [props.bowls.waterX, false]]) {
      const by = props.bowls.y;
      ctx.save();
      if (isFood && bowlsSpilled) {
        ctx.translate(bx, by + 4);
        ctx.rotate(-0.34);
        ctx.translate(-bx, -(by + 4));
      }
      inkStroke(ctx, [
        ['M', bx - 13 * s, by], ['L', bx - 10 * s, by + 9 * s],
        ['Q', bx, by + 12 * s, bx + 10 * s, by + 9 * s], ['L', bx + 13 * s, by],
      ], { seed: isFood ? 31 : 35, amp: 0.3, width: 1.35, color: pal.prop, fill: pal.bg });
      inkBlob(ctx, bx, by, 13 * s, 4.5 * s, { seed: isFood ? 32 : 36, amp: 0.25, width: 1.35, color: pal.prop, fill: pal.bg });
      if (isFood && !bowlsSpilled) {
        for (const ox of [-4, 0, 4]) {
          inkBlob(ctx, bx + ox * s, by - 1 * s, 2.1 * s, 1.5 * s, { seed: 40 + ox, amp: 0.15, width: 1.0, color: pal.prop });
        }
      } else if (!isFood) {
        inkStroke(ctx, [['M', bx - 7 * s, by + 0.5], ['Q', bx, by + 2.2 * s, bx + 7 * s, by + 0.5]], {
          seed: 47, amp: 0.2, width: 0.95, color: pal.propFaint,
        });
      }
      ctx.restore();
    }
    if (bowlsSpilled) {
      for (const k of spilledKibble) {
        inkBlob(ctx, k.x, k.y, k.r * s, k.r * 0.72 * s, { seed: k.seed, amp: 0.15, width: 1.0, color: pal.prop, fill: pal.bg });
      }
    }
    ctx.restore();

    // 3. Minimalist cat tree (scratching post, rounded platforms, & dangling pom-pom).
    const tr = props.tree;
    ctx.save();
    ctx.globalAlpha = propAlpha(tr.x, tr.baseY);
    // Rounded base plinth
    inkBlob(ctx, tr.x, tr.baseY, 44 * s, 9 * s, { seed: 51, amp: 0.45, width: 1.4, color: pal.prop, fill: pal.bg });
    // Main scratching post -> mid platform (separate left/right strokes so traceSmooth never bridges 'M').
    inkStroke(ctx, [['M', tr.x - 16 * s, tr.baseY - 4 * s], ['L', tr.x - 16 * s, tr.midY + 4]], {
      seed: 52, amp: 0.35, width: 1.35, color: pal.prop,
    });
    inkStroke(ctx, [['M', tr.x - 4 * s, tr.baseY - 4 * s], ['L', tr.x - 4 * s, tr.midY + 4]], {
      seed: 53, amp: 0.35, width: 1.35, color: pal.prop,
    });
    // Subtle sisal rope ticks along post
    const postTop = tr.midY + 12, postBot = tr.baseY - 10;
    for (let y = postTop; y < postBot; y += 11) {
      inkStroke(ctx, [['M', tr.x - 16 * s, y], ['Q', tr.x - 10 * s, y + 2, tr.x - 4 * s, y]], {
        seed: 60 + Math.round(y), amp: 0.2, width: 0.9, color: pal.propFaint,
      });
    }
    // Mid platform cushion
    inkBlob(ctx, tr.midX, tr.midY, 34 * s, 8 * s, { seed: 54, amp: 0.4, width: 1.4, color: pal.prop, fill: pal.bg });

    if (tr.hasTop) {
      // Secondary post -> top platform (separate strokes, no mid-path 'M').
      inkStroke(ctx, [['M', tr.x + 10 * s, tr.midY - 2], ['L', tr.x + 10 * s, tr.topY + 4]], {
        seed: 55, amp: 0.35, width: 1.35, color: pal.prop,
      });
      inkStroke(ctx, [['M', tr.x + 22 * s, tr.midY - 2], ['L', tr.x + 22 * s, tr.topY + 4]], {
        seed: 59, amp: 0.35, width: 1.35, color: pal.prop,
      });
      inkBlob(ctx, tr.topX, tr.topY, 33 * s, 8 * s, { seed: 56, amp: 0.4, width: 1.4, color: pal.prop, fill: pal.bg });
      // Cute dangling soft pom-pom under top shelf + storyboard floor guide ticks.
      const sw = (Math.sin(t * 2.2) * 2.5 + Math.sin(t * 7.5) * 8 * (miso.pomSwing + biscuit.pomSwing)) * s;
      const ax = tr.topX - 18 * s, ay = tr.topY + 7 * s;
      inkStroke(ctx, [['M', ax, ay], ['Q', ax + sw * 0.5, ay + 12 * s, ax + sw, ay + 24 * s]], { seed: 57, amp: 0.25, width: 1.05, color: pal.propFaint });
      inkBlob(ctx, ax + sw, ay + 27 * s, 4.5 * s, 4.5 * s, { seed: 58, amp: 0.35, width: 1.3, color: pal.prop, fill: pal.bg });
    }
    inkStroke(ctx, [['M', tr.x - 58 * s, tr.baseY + 8 * s], ['L', tr.x + 58 * s, tr.baseY + 8 * s]], { seed: 59, amp: 0.5, width: 1.0, color: pal.propFaint });
    for (let i = 0; i < 8; i++) {
      ctx.fillStyle = pal.propFaint;
      ctx.beginPath();
      ctx.arc(tr.x + (i - 3.5) * 12 * s, tr.baseY + (11 + (i % 2) * 3) * s, 1.1, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  function drawStolenWord(w, pal) {
    if (!ctx.fillText || !ctx.measureText) return;
    ctx.save();
    ctx.font = w.font;
    const padX = 8, padY = 4;
    const tw = Math.max(w.width - padX * 2, ctx.measureText(w.text).width);
    const bw = tw + padX * 2;
    const bh = Math.max(20, w.height + padY * 0.5);
    ctx.translate(w.x, w.y);
    ctx.rotate(w.angle);
    ctx.fillStyle = theme === 'dark' ? 'rgba(0,0,0,0.45)' : 'rgba(0,0,0,0.14)';
    ctx.fillRect(-bw * 0.5 + 2, -bh * 0.5 + 2, bw, bh);
    inkStroke(ctx, [
      ['M', -bw * 0.5, -bh * 0.5],
      ['L', bw * 0.5, -bh * 0.5],
      ['L', bw * 0.5, bh * 0.5],
      ['L', -bw * 0.5, bh * 0.5],
    ], { seed: Math.round(w.width) + 7, amp: 0.45, width: 1.55, color: pal.paperBorder, fill: pal.paper, closed: true });
    ctx.fillStyle = pal.ink;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(w.text, 0, 1);
    ctx.restore();
  }

  function render(t) {
    syncTheme();
    const pal = PALETTES[theme];
    ctx.save();
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, vw, vh);

    // Draw room props gently behind cats.
    drawProps(pal, t);

    // Draw expanding sound-wave noise stimuli on click.
    for (const w of noiseWaves) {
      const p = w.age / w.dur;
      const al = (1 - p) * 0.58;
      for (const offset of [0, 14, 26]) {
        const rad = p * 56 - offset;
        if (rad <= 2) continue;
        ctx.save();
        ctx.globalAlpha = al * (1 - offset / 42);
        inkBlob(ctx, w.x, w.y, rad, rad * 0.52, { seed: Math.round(w.x + offset), amp: 0.32, width: 1.25, color: pal.ink });
        ctx.restore();
      }
      // Subtle acoustic wave ticks `(( ))`
      if (p < 0.7) {
        const spread = 12 + p * 22;
        ctx.save();
        ctx.globalAlpha = al * 0.9;
        inkStroke(ctx, [['M', w.x - spread, w.y - 7], ['Q', w.x - spread - 4, w.y, w.x - spread, w.y + 7]], { seed: 91, amp: 0.2, width: 1.2, color: pal.ink });
        inkStroke(ctx, [['M', w.x + spread, w.y - 7], ['Q', w.x + spread + 4, w.y, w.x + spread, w.y + 7]], { seed: 92, amp: 0.2, width: 1.2, color: pal.ink });
        ctx.restore();
      }
    }

    // Draw persistent rampage claw marks behind cats.
    for (const cm of clawMarks) {
      ctx.save();
      ctx.globalAlpha = 0.26;
      ctx.translate(cm.x, cm.y);
      ctx.rotate(cm.angle);
      for (const oy of [-5, 0, 5]) {
        inkStroke(ctx, [['M', -13, oy], ['Q', 0, oy - 2, 13, oy + 1]], { seed: cm.seed + oy, amp: 0.3, width: 1.65, color: pal.ink });
      }
      ctx.restore();
    }

    const items = [
      { cat: miso, y: miso.onTree > 0 ? props.tree.baseY + 200 : miso.y },
      { cat: biscuit, y: biscuit.onTree > 0 ? props.tree.baseY + 200 : biscuit.y },
    ];
    items.sort((a, b) => a.y - b.y);

    for (const item of items) {
      const c = item.cat;
      ctx.save();
      ctx.globalAlpha = c.renderAlpha;
      catRenderer.drawCat(ctx, c, pal, c.animFrame / 10, theme);
      if (c.carriedWord && c.carriedWord.state === 'carried') {
        drawStolenWord(c.carriedWord, pal);
      }

      if (c.rampageTimer > 0 || (c.markTimer > 0 && c.mark)) {
        const showAnger = c.rampageTimer > 0 || c.mark === '#';
        ctx.globalAlpha = c.renderAlpha * clamp((c.rampageTimer > 0 ? 1 : c.markTimer * 1.4), 0, 1);
        const mx = c.x + c.dir * 8, my = c.y - 68 * c.scale;
        if (showAnger) {
          const ac = pal.angry || pal.ink;
          inkStroke(ctx, [['M', mx - 7, my - 8], ['Q', mx - 2, my - 4, mx - 7, my]], { seed: 411, amp: 0.15, width: 2.0, color: ac });
          inkStroke(ctx, [['M', mx + 7, my - 8], ['Q', mx + 2, my - 4, mx + 7, my]], { seed: 412, amp: 0.15, width: 2.0, color: ac });
          inkStroke(ctx, [['M', mx - 4, my - 11], ['Q', mx, my - 6, mx + 4, my - 11]], { seed: 413, amp: 0.15, width: 2.0, color: ac });
          inkStroke(ctx, [['M', mx - 4, my + 3], ['Q', mx, my - 2, mx + 4, my + 3]], { seed: 414, amp: 0.15, width: 2.0, color: ac });
        } else if (c.mark === '!') {
          inkStroke(ctx, [['M', mx, my - 10], ['L', mx, my - 2]], { seed: 401, amp: 0.25, width: 1.9, color: pal.ink });
          inkBlob(ctx, mx, my + 2.5, 1.3, 1.3, { seed: 402, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
        } else if (c.mark === '♪') {
          inkBlob(ctx, mx - 2.5, my + 1, 2.2, 1.7, { seed: 405, amp: 0.15, width: 1.2, color: pal.ink, fill: pal.ink });
          inkStroke(ctx, [['M', mx - 0.5, my + 1], ['L', mx - 0.5, my - 10], ['Q', mx + 5, my - 10, mx + 5, my - 6]], { seed: 406, amp: 0.2, width: 1.7, color: pal.ink });
        } else {
          inkStroke(ctx, [['M', mx - 3, my - 9], ['C', mx - 3, my - 14, mx + 4, my - 14, mx + 3, my - 8], ['Q', mx, my - 5, mx, my - 2]], { seed: 403, amp: 0.25, width: 1.8, color: pal.ink });
          inkBlob(ctx, mx, my + 2.5, 1.2, 1.2, { seed: 404, amp: 0.1, width: 1, color: pal.ink, fill: pal.ink });
        }
      }
      ctx.restore();
    }

    for (const w of stolenWords) {
      if (w.state !== 'carried') drawStolenWord(w, pal);
    }

    for (const sp of heistSparks) {
      const p = sp.age / sp.dur;
      ctx.save();
      ctx.globalAlpha = (1 - p) * 0.85;
      for (let k = 0; k < 6; k++) {
        const ang = (k / 6) * Math.PI * 2 + 0.3;
        const r0 = 8 + p * 14;
        const r1 = r0 + 7 * (1 - p * 0.5);
        inkStroke(ctx, [
          ['M', sp.x + Math.cos(ang) * r0, sp.y + Math.sin(ang) * r0],
          ['L', sp.x + Math.cos(ang) * r1, sp.y + Math.sin(ang) * r1],
        ], { seed: 300 + k, amp: 0.25, width: 1.7, color: pal.ink });
      }
      ctx.restore();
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
