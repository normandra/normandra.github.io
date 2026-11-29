/**
 * Zero-dependency 3D perspective projection Canvas 2D engine for normandra.github.io.
 * Smoothly morphs between 7 mathematical scenes synced to chapters and hover accents.
 */

const hexToRgb = (hex) => {
  const c = hex.replace('#', '');
  const n = parseInt(c.length === 3 ? c.replace(/(.)/g, '$1$1') : c, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};

const mixRgb = (a, b, t) => [
  Math.round(a[0] + (b[0] - a[0]) * t),
  Math.round(a[1] + (b[1] - a[1]) * t),
  Math.round(a[2] + (b[2] - a[2]) * t),
];

const rgba = (rgb, a) => `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${a.toFixed(3)})`;

function rotatePoint([x, y, z], rx, ry, rz) {
  const cy = Math.cos(rx), sy = Math.sin(rx);
  const y1 = y * cy - z * sy, z1 = y * sy + z * cy;
  const cx = Math.cos(ry), sx = Math.sin(ry);
  const x2 = x * cx + z1 * sx, z2 = -x * sx + z1 * cx;
  if (!rz) return [x2, y1, z2];
  const cz = Math.cos(rz), sz = Math.sin(rz);
  return [x2 * cz - y1 * sz, x2 * sz + y1 * cz, z2];
}

function project(p, cx, cy, scale, fov = 4.6) {
  const z = p[2] + fov;
  if (z <= 0.25) return null;
  const f = (scale * fov) / z;
  return [cx + p[0] * f, cy + p[1] * f, f / scale];
}

function strokeLine(ctx, a, b, color, width = 1) {
  if (!a || !b) return;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.beginPath();
  ctx.moveTo(a[0], a[1]);
  ctx.lineTo(b[0], b[1]);
  ctx.stroke();
}

function fillDot(ctx, p, r, color) {
  if (!p) return;
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.arc(p[0], p[1], r, 0, Math.PI * 2);
  ctx.fill();
}

function buildSphereLattice(lats = 7, lons = 14) {
  const nodes = [], edges = [];
  for (let i = 1; i < lats; i++) {
    const phi = (Math.PI * i) / lats;
    for (let j = 0; j < lons; j++) {
      const th = (2 * Math.PI * j) / lons;
      nodes.push([Math.sin(phi) * Math.cos(th), Math.cos(phi), Math.sin(phi) * Math.sin(th)]);
    }
  }
  const north = nodes.length; nodes.push([0, 1, 0]);
  const south = nodes.length; nodes.push([0, -1, 0]);
  const idx = (i, j) => (i - 1) * lons + (j % lons);
  for (let i = 1; i < lats; i++) {
    for (let j = 0; j < lons; j++) {
      const a = idx(i, j);
      edges.push([a, idx(i, j + 1)]);
      if (i < lats - 1) edges.push([a, idx(i + 1, j)]);
      if (i === 1) edges.push([north, a]);
      if (i === lats - 1) edges.push([south, a]);
    }
  }
  return { nodes, edges };
}

function buildGraphCluster(count = 26) {
  const nodes = [], edges = [];
  const golden = Math.PI * (3 - Math.sqrt(5));
  for (let i = 0; i < count; i++) {
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(Math.max(0, 1 - y * y));
    const th = golden * i;
    const rad = 0.72 + ((i * 37) % 10) * 0.042;
    nodes.push([Math.cos(th) * r * rad, y * rad, Math.sin(th) * r * rad]);
  }
  for (let i = 0; i < count; i++) {
    for (let j = i + 1; j < count; j++) {
      const d = Math.hypot(nodes[i][0] - nodes[j][0], nodes[i][1] - nodes[j][1], nodes[i][2] - nodes[j][2]);
      if (d < 0.78) edges.push([i, j]);
    }
  }
  return { nodes, edges, route: [0, 3, 7, 12, 16, 21, 24, 18, 11, 5, 0] };
}

function buildTesseract() {
  const verts4 = [], edges = [];
  for (let i = 0; i < 16; i++) {
    verts4.push([i & 1 ? 0.85 : -0.85, i & 2 ? 0.85 : -0.85, i & 4 ? 0.85 : -0.85, i & 8 ? 0.85 : -0.85]);
    for (let b = 0; b < 4; b++) {
      const j = i ^ (1 << b);
      if (i < j) edges.push([i, j]);
    }
  }
  return { verts4, edges };
}

export function createStage3D(canvas) {
  const ctx = canvas.getContext('2d', { alpha: true });
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const sphere = buildSphereLattice();
  const graph = buildGraphCluster();
  const tesseract = buildTesseract();

  const st = {
    w: 0, h: 0, dpr: 1, scene: 'hero', t: 0, lastTs: performance.now(),
    mx: 0, my: 0, tmx: 0, tmy: 0, vel: 0,
    c1: hexToRgb('#4f8cff'), c2: hexToRgb('#22d3ee'),
    tc1: hexToRgb('#4f8cff'), tc2: hexToRgb('#22d3ee'),
    shards: [], rafId: 0, hidden: document.hidden,
  };

  function resize() {
    st.dpr = Math.min(window.devicePixelRatio || 1, 2);
    st.w = window.innerWidth;
    st.h = window.innerHeight;
    canvas.width = Math.round(st.w * st.dpr);
    canvas.height = Math.round(st.h * st.dpr);
    canvas.style.width = `${st.w}px`;
    canvas.style.height = `${st.h}px`;
    ctx.setTransform(st.dpr, 0, 0, st.dpr, 0, 0);
  }

  function drawGrid(c1, c2, t) {
    const hy = st.h * 0.74;
    const vx = st.w * 0.5 + st.mx * 45;
    for (let i = -8; i <= 8; i++) {
      strokeLine(ctx, [vx + i * 16, hy], [vx + (i / 8) * st.w * 1.15, st.h + 20], rgba(c1, 0.045));
    }
    const sp = (t * 0.32) % 1;
    for (let r = 0; r < 10; r++) {
      const p = (r + sp) / 10;
      const y = hy + Math.pow(p, 2.25) * (st.h - hy + 20);
      strokeLine(ctx, [0, y], [st.w, y], rgba(c2, p * 0.085));
    }
  }

  function drawHero(cx, cy, s, t, c1, c2) {
    const rx = 0.28 + st.my * 0.35 + Math.sin(t * 0.25) * 0.08;
    const ry = t * 0.22 + st.mx * 0.55;
    const pts = sphere.nodes.map((n) => project(rotatePoint(n, rx, ry, 0.14), cx, cy, s));
    for (const [i, j] of sphere.edges) {
      const a = pts[i], b = pts[j];
      if (a && b) strokeLine(ctx, a, b, rgba(c1, Math.max(0.06, Math.min(0.32, (a[2] + b[2]) * 0.12))));
    }
    [0, 1].forEach((ring) => {
      const tx = (ring ? -0.82 : 1.18) + st.my * 0.2;
      const ty = t * (ring ? -0.25 : 0.35);
      const tz = ring ? -0.42 : 0.35;
      const rad = ring ? 1.56 : 1.38;
      const rgb = ring ? c1 : c2;
      ctx.strokeStyle = rgba(rgb, 0.24);
      ctx.lineWidth = 1.1;
      ctx.beginPath();
      let started = false;
      for (let k = 0; k <= 48; k++) {
        const a = (k / 48) * Math.PI * 2;
        const pt = project(rotatePoint([Math.cos(a) * rad, 0, Math.sin(a) * rad], tx, ty, tz), cx, cy, s);
        if (!pt) continue;
        if (!started) { ctx.moveTo(pt[0], pt[1]); started = true; } else ctx.lineTo(pt[0], pt[1]);
      }
      ctx.stroke();
      const sa = t * (ring ? -0.7 : 0.95) + ring * 2.1;
      const sat = project(rotatePoint([Math.cos(sa) * rad, 0, Math.sin(sa) * rad], tx, ty, tz), cx, cy, s);
      if (sat) fillDot(ctx, sat, 3.2 * sat[2], rgba(rgb, 0.92));
    });
  }

  function drawGoogle(cx, cy, s, t, c1, c2) {
    const rx = 0.25 + st.my * 0.3, ry = t * 0.26 + st.mx * 0.5;
    const core = project([0, 0, 0], cx, cy, s);
    const pts = graph.nodes.map((n, idx) => {
      const w = 1.18 * (1 + Math.sin(t * 1.4 + idx) * 0.06);
      return project(rotatePoint([n[0] * w, n[1] * w, n[2] * w], rx, ry, 0), cx, cy, s);
    });
    for (const [i, j] of graph.edges) strokeLine(ctx, pts[i], pts[j], rgba(c1, 0.14));
    if (core) {
      for (let k = 0; k < 5; k++) {
        const tgt = pts[(Math.floor(t * 0.9) + k * 5) % pts.length];
        if (!tgt) continue;
        strokeLine(ctx, core, tgt, rgba(c2, 0.42), 1.4);
        const u = (t * 1.3 + k * 0.2) % 1;
        fillDot(ctx, [core[0] + (tgt[0] - core[0]) * u, core[1] + (tgt[1] - core[1]) * u], 3, rgba(c2, 0.95));
      }
      ctx.strokeStyle = rgba(c1, 0.55); ctx.lineWidth = 1.5;
      ctx.beginPath(); ctx.arc(core[0], core[1], 10 + Math.sin(t * 3) * 3, 0, Math.PI * 2); ctx.stroke();
    }
    pts.forEach((p, i) => p && fillDot(ctx, p, Math.max(1.6, 2.8 * p[2]), rgba(i % 4 === 0 ? c2 : c1, 0.72)));
  }

  function drawZalando(cx, cy, s, t, c1, c2) {
    const rx = 0.52 + st.my * 0.28, ry = t * 0.2 + st.mx * 0.45;
    const rings = [0.68, 1.12, 1.48].map((rad, ri) => {
      const n = 6 + ri * 4;
      const arr = Array.from({ length: n }, (_, i) => {
        const a = (i / n) * Math.PI * 2 + t * (ri % 2 === 0 ? 0.16 : -0.12);
        return project(rotatePoint([Math.cos(a) * rad, (ri - 1) * 0.24 + Math.sin(a * 2 + t) * 0.05, Math.sin(a) * rad], rx, ry, 0), cx, cy, s);
      });
      for (let i = 0; i < n; i++) strokeLine(ctx, arr[i], arr[(i + 1) % n], rgba(c1, 0.24), 1.1);
      return arr;
    });
    rings[0].forEach((p0, i) => {
      const p1 = rings[1][(i * 2) % rings[1].length];
      const p2 = rings[2][(i * 2 + 1) % rings[2].length];
      if (p0 && p1) {
        strokeLine(ctx, p0, p1, rgba(c2, 0.22));
        const u = (t * 0.85 + i * 0.18) % 1;
        fillDot(ctx, [p0[0] + (p1[0] - p0[0]) * u, p0[1] + (p1[1] - p0[1]) * u], 2.5, rgba(c2, 0.95));
      }
      strokeLine(ctx, p1, p2, rgba(c1, 0.16));
    });
    rings.forEach((arr) => arr.forEach((p) => p && fillDot(ctx, p, Math.max(2, 3 * p[2]), rgba(c1, 0.85))));
  }

  function drawErganto(cx, cy, s, t, c1, c2) {
    const rx = 0.35 + st.my * 0.35, ry = t * 0.25 + st.mx * 0.5;
    const pts = graph.nodes.map((n) => project(rotatePoint([n[0] * 1.15, n[1] * 1.15, n[2] * 1.15], rx, ry, 0.1), cx, cy, s));
    for (const [i, j] of graph.edges) strokeLine(ctx, pts[i], pts[j], rgba(c1, 0.16));
    const rt = graph.route, seg = Math.floor(t * 1.8) % (rt.length - 1), u = (t * 1.8) % 1;
    for (let k = 0; k < rt.length - 1; k++) {
      const a = pts[rt[k]], b = pts[rt[k + 1]];
      if (!a || !b) continue;
      strokeLine(ctx, a, b, rgba(c2, k === seg ? 0.92 : 0.42), k === seg ? 2.2 : 1.4);
      if (k === seg) fillDot(ctx, [a[0] + (b[0] - a[0]) * u, a[1] + (b[1] - a[1]) * u], 3.6, '#ffffff');
    }
    pts.forEach((p, i) => {
      if (!p) return;
      const onRt = rt.includes(i);
      fillDot(ctx, p, Math.max(1.8, (onRt ? 3.8 : 2.3) * p[2]), rgba(onRt ? c2 : c1, onRt ? 0.95 : 0.5));
    });
  }

  function drawDcaiti(cx, cy, s, t, c1, c2) {
    const rx = 0.22 + st.my * 0.25, ry = Math.sin(t * 0.45) * 0.35 + st.mx * 0.45;
    const apex = project(rotatePoint([0, 0, -1.15], rx, ry, 0), cx, cy, s);
    const base = [[-1.15, -0.72, 1], [1.15, -0.72, 1], [1.15, 0.72, 1], [-1.15, 0.72, 1]]
      .map((v) => project(rotatePoint(v, rx, ry, 0), cx, cy, s));
    for (let i = 0; i < 4; i++) {
      strokeLine(ctx, apex, base[i], rgba(c2, 0.34), 1.2);
      strokeLine(ctx, base[i], base[(i + 1) % 4], rgba(c2, 0.34), 1.2);
    }
    const edges = [[0,1],[1,2],[2,3],[3,0],[4,5],[5,6],[6,7],[7,4],[0,4],[1,5],[2,6],[3,7]];
    const boxes = [
      [[-0.36, 0.14, 0.18 + Math.sin(t * 1.1) * 0.15], [0.17, 0.13, 0.22], c1],
      [[0.42, -0.1, 0.45 + Math.cos(t * 0.9) * 0.16], [0.14, 0.21, 0.16], c2],
    ];
    boxes.forEach(([pos, half, col]) => {
      const vs = Array.from({ length: 8 }, (_, i) => project(rotatePoint([
        pos[0] + (i & 1 ? half[0] : -half[0]),
        pos[1] + (i & 2 ? half[1] : -half[1]),
        pos[2] + (i & 4 ? half[2] : -half[2]),
      ], rx, ry, 0), cx, cy, s));
      edges.forEach(([a, b]) => strokeLine(ctx, vs[a], vs[b], rgba(col, 0.65), 1.3));
    });
  }

  function drawTesseract(cx, cy, s, t, c1, c2) {
    const aX = t * 0.48, aZ = t * 0.31, rx = 0.32 + st.my * 0.35, ry = t * 0.22 + st.mx * 0.5;
    const proj = tesseract.verts4.map(([x, y, z, w]) => {
      const x1 = x * Math.cos(aX) - w * Math.sin(aX), w1 = x * Math.sin(aX) + w * Math.cos(aX);
      const z1 = z * Math.cos(aZ) - w1 * Math.sin(aZ), w2 = z * Math.sin(aZ) + w1 * Math.cos(aZ);
      const f = 1.65 / Math.max(0.6, 2.6 - w2);
      return { pt: project(rotatePoint([x1 * f, y * f, z1 * f], rx, ry, 0), cx, cy, s), w: w2 };
    });
    for (const [i, j] of tesseract.edges) {
      const isW = (i ^ j) === 8;
      strokeLine(ctx, proj[i].pt, proj[j].pt, rgba(isW ? c2 : c1, isW ? 0.56 : 0.34), isW ? 1.5 : 1.1);
    }
    proj.forEach((v) => v.pt && fillDot(ctx, v.pt, Math.max(1.8, 2.8 * v.pt[2]), rgba(v.w > 0 ? c2 : c1, 0.82)));
  }

  function drawProjects(cx, cy, s, t, c1, c2) {
    const rx = 0.4 + st.my * 0.3, ry = t * 0.24 + st.mx * 0.45;
    const vs = [[0,-1.25,0],[0,1.25,0],[1.1,0,0],[-1.1,0,0],[0,0,1.1],[0,0,-1.1],[0.72,-0.45,0.72],[-0.72,-0.45,0.72],[0.72,0.45,-0.72],[-0.72,0.45,-0.72]]
      .map((v) => project(rotatePoint(v, rx, ry, 0.18), cx, cy, s));
    const ed = [[0,2],[0,3],[0,4],[0,5],[1,2],[1,3],[1,4],[1,5],[2,4],[4,3],[3,5],[5,2],[6,7],[7,9],[9,8],[8,6],[0,6],[0,7],[1,8],[1,9]];
    ed.forEach(([a, b], i) => strokeLine(ctx, vs[a], vs[b], rgba(i >= 12 ? c2 : c1, 0.34), 1.2));
    vs.forEach((p) => p && fillDot(ctx, p, 2.8, rgba(c2, 0.82)));
  }

  function drawShards(dt, c1, c2) {
    const cx = st.w * 0.5, cy = st.h * 0.5, s = Math.min(st.w, st.h) * 0.38;
    for (let i = st.shards.length - 1; i >= 0; i--) {
      const sh = st.shards[i];
      sh.life += dt;
      if (sh.life >= sh.maxLife) { st.shards.splice(i, 1); continue; }
      sh.x += sh.vx * dt; sh.y += sh.vy * dt; sh.z += sh.vz * dt; sh.rot += sh.vrot * dt;
      const p = project([sh.x, sh.y, sh.z], cx, cy, s, 3.2);
      if (!p) continue;
      const a = (1 - sh.life / sh.maxLife) * 0.85, sz = sh.size * p[2];
      ctx.save();
      ctx.translate(p[0], p[1]); ctx.rotate(sh.rot);
      ctx.strokeStyle = rgba(sh.teal ? c2 : c1, a);
      ctx.fillStyle = rgba(sh.teal ? c2 : c1, a * 0.18);
      ctx.lineWidth = 1.2;
      ctx.fillRect(-sz * 0.7, -sz * 0.45, sz * 1.4, sz * 0.9);
      ctx.strokeRect(-sz * 0.7, -sz * 0.45, sz * 1.4, sz * 0.9);
      ctx.restore();
    }
  }

  const drawers = {
    hero: drawHero, google: drawGoogle, zalando: drawZalando,
    erganto: drawErganto, dcaiti: drawDcaiti, tuberlin: drawTesseract, projects: drawProjects,
  };

  function renderFrame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - st.lastTs) / 1000));
    st.lastTs = ts;
    if (!reduceMotion) {
      st.t += dt * (1 + Math.min(1.8, Math.abs(st.vel) * 0.08));
      st.vel *= 0.92;
      st.mx += (st.tmx - st.mx) * 0.06;
      st.my += (st.tmy - st.my) * 0.06;
      st.c1 = mixRgb(st.c1, st.tc1, 0.08);
      st.c2 = mixRgb(st.c2, st.tc2, 0.08);
    }
    ctx.clearRect(0, 0, st.w, st.h);
    const mobile = st.w < 880;
    const cx = st.w * (mobile ? 0.56 : 0.72), cy = st.h * (mobile ? 0.38 : 0.48);
    const s = Math.min(st.w, st.h) * (mobile ? 0.25 : 0.27);
    drawGrid(st.c1, st.c2, st.t);
    (drawers[st.scene] || drawHero)(cx, cy, s, st.t, st.c1, st.c2);
    if (st.shards.length) drawShards(dt, st.c1, st.c2);
    if (!reduceMotion && !st.hidden) st.rafId = requestAnimationFrame(renderFrame);
  }

  const start = () => { if (!st.rafId && !reduceMotion && !st.hidden) { st.lastTs = performance.now(); st.rafId = requestAnimationFrame(renderFrame); } };
  const stop = () => { if (st.rafId) { cancelAnimationFrame(st.rafId); st.rafId = 0; } };

  window.addEventListener('resize', () => { resize(); if (reduceMotion) renderFrame(performance.now()); }, { passive: true });
  window.addEventListener('pointermove', (e) => {
    if (reduceMotion || !st.w) return;
    st.tmx = (e.clientX / st.w - 0.5) * 2;
    st.tmy = (e.clientY / st.h - 0.5) * 2;
  }, { passive: true });
  document.addEventListener('visibilitychange', () => { st.hidden = document.hidden; st.hidden ? stop() : start(); });

  resize();
  reduceMotion ? renderFrame(performance.now()) : start();

  return {
    setScene(name) { if (st.scene !== name) { st.scene = name || 'hero'; if (reduceMotion) renderFrame(performance.now()); } },
    setAccent(h1, h2) {
      if (h1) st.tc1 = hexToRgb(h1);
      if (h2) st.tc2 = hexToRgb(h2);
      if (reduceMotion) { st.c1 = st.tc1; st.c2 = st.tc2; renderFrame(performance.now()); }
    },
    setScrollVelocity(v) { st.vel = v; },
    triggerShatter() {
      if (reduceMotion) return;
      st.shards = Array.from({ length: 84 }, (_, i) => {
        const a = (i / 84) * Math.PI * 2 + (Math.random() - 0.5) * 0.35;
        const sp = 1.6 + Math.random() * 3.4;
        return {
          x: (Math.random() - 0.5) * 1.1, y: (Math.random() - 0.5) * 0.7, z: (Math.random() - 0.5) * 0.3,
          vx: Math.cos(a) * sp, vy: Math.sin(a) * sp * 0.75 - 0.3, vz: -1.4 - Math.random() * 2.4,
          rot: Math.random() * Math.PI, vrot: (Math.random() - 0.5) * 9,
          size: 16 + Math.random() * 28, life: 0, maxLife: 0.9 + Math.random() * 0.55, teal: i % 2 === 0,
        };
      });
    },
  };
}
