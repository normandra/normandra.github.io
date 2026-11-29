export function initDonutCat(canvas) {
if (!canvas) return () => {};
const ctx = canvas.getContext('2d');
if (!ctx) return () => {};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const dprBuf = 2;
const bufSize = 72;
const donutBuf = document.createElement('canvas');
donutBuf.width = bufSize * dprBuf;
donutBuf.height = bufSize * dprBuf;
const dctx = donutBuf.getContext('2d');
const st = {
w: 0,
h: 0,
dpr: 1,
ink: '#141413',
bg: '#faf9f5',
dark: false,
t: 0,
lastTs: performance.now(),
hidden: document.hidden,
rafId: 0,
state: 'idle',
stateTimer: 0,
nextSpawn: 0.9,
blinkTimer: 2.6,
blinking: false,
queued: 0,
donut: null,
crumbs: [],
heart: null,
};
function readTheme() {
const cs = getComputedStyle(document.documentElement);
st.ink = cs.getPropertyValue('--ink').trim() || '#141413';
st.bg = cs.getPropertyValue('--bg').trim() || '#faf9f5';
st.dark = document.documentElement.dataset.theme === 'dark';
}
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
function getAnchor() {
if (st.w >= 1060) {
const marginStart = (st.w + 720) * 0.5;
const rightSpace = st.w - marginStart;
const x = Math.min(st.w - 98, marginStart + rightSpace * 0.52);
const y = Math.min(st.h - 140, Math.max(250, st.h * 0.66));
return { x, y, scale: 1, alpha: st.dark ? 0.27 : 0.24 };
}
if (st.w >= 860) {
return { x: st.w - 72, y: st.h - 115, scale: 0.82, alpha: st.dark ? 0.2 : 0.17 };
}
return { x: st.w - 64, y: st.h - 88, scale: 0.68, alpha: st.dark ? 0.12 : 0.1 };
}
function traceBitePath(c, bx, by, br) {
c.beginPath();
c.arc(bx, by, br, 0, Math.PI * 2);
c.arc(bx - 4.2, by + 3.4, br * 0.56, 0, Math.PI * 2);
c.arc(bx + 4.2, by + 3.4, br * 0.56, 0, Math.PI * 2);
}
function renderDonutSprite(bites) {
const cx = bufSize * 0.5;
const cy = bufSize * 0.5;
const R = 15.5;
const rHole = 5.2;
dctx.setTransform(dprBuf, 0, 0, dprBuf, 0, 0);
dctx.clearRect(0, 0, bufSize, bufSize);
dctx.lineCap = 'round';
dctx.lineJoin = 'round';
dctx.globalCompositeOperation = 'source-over';
dctx.fillStyle = st.bg;
dctx.beginPath();
dctx.arc(cx, cy, R, 0, Math.PI * 2);
dctx.fill();
dctx.globalCompositeOperation = 'destination-out';
dctx.beginPath();
dctx.arc(cx, cy, rHole, 0, Math.PI * 2);
dctx.fill();
dctx.globalCompositeOperation = 'source-over';
dctx.strokeStyle = st.ink;
dctx.lineWidth = 1.6;
dctx.beginPath();
dctx.arc(cx, cy, R, 0, Math.PI * 2);
dctx.stroke();
dctx.beginPath();
dctx.arc(cx, cy, rHole, 0, Math.PI * 2);
dctx.stroke();
dctx.lineWidth = 1.15;
dctx.beginPath();
const steps = 44;
for (let i = 0; i <= steps; i++) {
const a = (i / steps) * Math.PI * 2;
const rad = 10.9 + Math.sin(a * 7) * 1.45;
const px = cx + Math.cos(a) * rad;
const py = cy + Math.sin(a) * rad;
if (i === 0) dctx.moveTo(px, py);
else dctx.lineTo(px, py);
}
dctx.closePath();
dctx.stroke();
dctx.lineWidth = 1.3;
[0.4, 1.9, 3.5, 5.1].forEach((ang, idx) => {
const sr = 8.8 + (idx % 2) * 2.1;
const sx = cx + Math.cos(ang) * sr;
const sy = cy + Math.sin(ang) * sr;
const ta = ang + 1.1;
dctx.beginPath();
dctx.moveTo(sx - Math.cos(ta) * 1.5, sy - Math.sin(ta) * 1.5);
dctx.lineTo(sx + Math.cos(ta) * 1.5, sy + Math.sin(ta) * 1.5);
dctx.stroke();
});
const biteSpots = [
[cx - 10.5, cy - 8.5, 8.8],
[cx + 0.5, cy - 13.5, 9.2],
[cx + 10.8, cy - 7.5, 9.0],
];
for (let i = 0; i < Math.min(bites, biteSpots.length); i++) {
const [bx, by, br] = biteSpots[i];
dctx.globalCompositeOperation = 'destination-out';
traceBitePath(dctx, bx, by, br);
dctx.fill();
dctx.globalCompositeOperation = 'source-atop';
dctx.strokeStyle = st.ink;
dctx.lineWidth = 2.6;
traceBitePath(dctx, bx, by, br);
dctx.stroke();
}
dctx.globalCompositeOperation = 'source-over';
}
function spawnDonut(startOffsetX = -62, startOffsetY = -176) {
st.state = 'tracking';
st.stateTimer = 0;
st.donut = {
sx: startOffsetX,
sy: startOffsetY,
x: startOffsetX,
y: startOffsetY,
rot: -0.4,
bites: 0,
progress: 0,
duration: 1.45,
};
}
function popCrumbs(x, y) {
for (let i = 0; i < 4; i++) {
st.crumbs.push({
x: x + (Math.random() - 0.5) * 10,
y: y + (Math.random() - 0.5) * 6,
vx: (Math.random() - 0.5) * 34 - 8,
vy: -14 - Math.random() * 20,
life: 0,
maxLife: 0.7 + Math.random() * 0.25,
dash: i % 2 === 0,
});
}
}
function update(dt) {
st.t += dt;
st.blinkTimer -= dt;
if (st.blinkTimer <= 0) {
if (!st.blinking) {
st.blinking = true;
st.blinkTimer = 0.13;
} else {
st.blinking = false;
st.blinkTimer = 3.2 + Math.random() * 2.2;
}
}
for (let i = st.crumbs.length - 1; i >= 0; i--) {
const p = st.crumbs[i];
p.life += dt;
if (p.life >= p.maxLife) { st.crumbs.splice(i, 1); continue; }
p.vy += 88 * dt;
p.x += p.vx * dt;
p.y += p.vy * dt;
}
if (st.heart) {
st.heart.life += dt;
st.heart.y -= 20 * dt;
if (st.heart.life >= st.heart.maxLife) st.heart = null;
}
const zeroG = document.body.classList.contains('zero-g');
st.stateTimer += dt;
if (st.state === 'idle') {
st.nextSpawn -= dt;
if (st.queued > 0 || st.nextSpawn <= 0) {
if (st.queued > 0) st.queued -= 1;
spawnDonut(-58 + (Math.random() - 0.5) * 22, -172);
}
} else if (st.state === 'tracking' && st.donut) {
const d = st.donut;
d.progress = Math.min(1, d.progress + dt / d.duration);
const ease = 1 - Math.pow(1 - d.progress, 3);
const targetX = -26;
const targetY = -56;
const arc = Math.sin(d.progress * Math.PI) * (zeroG ? -24 : -14);
d.x = d.sx + (targetX - d.sx) * ease;
d.y = d.sy + (targetY - d.sy) * ease + arc;
d.rot = -0.4 + d.progress * 0.7;
if (d.progress >= 0.62) {
st.state = 'reaching';
st.stateTimer = 0;
}
} else if (st.state === 'reaching' && st.donut) {
const d = st.donut;
d.progress = Math.min(1, d.progress + dt / d.duration);
const ease = 1 - Math.pow(1 - d.progress, 3);
d.x = d.sx + (-22 - d.sx) * ease;
d.y = d.sy + (-56 - d.sy) * ease;
d.rot += dt * 0.5;
if (d.progress >= 1 || st.stateTimer >= 0.42) {
st.state = 'eating';
st.stateTimer = 0;
}
} else if (st.state === 'eating' && st.donut) {
const d = st.donut;
const bob = Math.sin(st.stateTimer * 10.5) * 2.5;
d.x += (-12 - d.x) * Math.min(1, dt * 10);
d.y += (-62 + bob - d.y) * Math.min(1, dt * 10);
d.rot = -0.18 + Math.sin(st.stateTimer * 6) * 0.12;
const biteAt = Math.min(3, Math.floor(st.stateTimer / 0.52) + 1);
if (biteAt > d.bites) {
d.bites = biteAt;
popCrumbs(-6, -65);
}
if (st.stateTimer >= 1.75) {
st.donut = null;
st.state = 'happy';
st.stateTimer = 0;
st.heart = { x: 24, y: -108, life: 0, maxLife: 1.15 };
}
} else if (st.state === 'happy') {
if (st.stateTimer >= 1.25) {
st.state = 'idle';
st.stateTimer = 0;
st.nextSpawn = 2.4 + Math.random() * 1.1;
}
}
}
function drawScene() {
ctx.clearRect(0, 0, st.w, st.h);
const { x: ax, y: ay, scale, alpha } = getAnchor();
ctx.save();
ctx.translate(ax, ay);
ctx.scale(scale, scale);
ctx.globalAlpha = alpha;
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.bg;
ctx.lineWidth = 1.65;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
const swaySpeed = st.state === 'happy' ? 7.2 : 2.1;
const swayAmp = st.state === 'happy' ? 11 : 5.5;
const tailWave = Math.sin(st.t * swaySpeed) * swayAmp;
const headBob = st.state === 'eating' ? Math.sin(st.t * 11) * 1.8 : 0;
ctx.beginPath();
ctx.moveTo(-42, 0);
ctx.lineTo(44, 0);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(22, -13);
ctx.bezierCurveTo(46, -15, 52 + tailWave * 0.6, -42, 41 + tailWave, -56);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-24, 0);
ctx.bezierCurveTo(-29, -24, -22, -46, -16, -57);
ctx.lineTo(16, -57);
ctx.bezierCurveTo(25, -44, 30, -22, 24, 0);
ctx.closePath();
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.arc(13, -15, 11, -0.35, 1.45);
ctx.stroke();
ctx.save();
ctx.translate(0, headBob);
ctx.beginPath();
ctx.moveTo(-25, -71);
ctx.bezierCurveTo(-28, -81, -26, -92, -25, -108);
ctx.lineTo(-10, -96);
ctx.quadraticCurveTo(0, -99, 10, -96);
ctx.lineTo(25, -108);
ctx.bezierCurveTo(26, -92, 28, -81, 25, -71);
ctx.bezierCurveTo(24, -59, 12, -54, 0, -54);
ctx.bezierCurveTo(-12, -54, -24, -59, -25, -71);
ctx.closePath();
ctx.fill();
ctx.stroke();
ctx.lineWidth = 1.25;
ctx.beginPath();
ctx.moveTo(-21, -100);
ctx.lineTo(-14, -96);
ctx.moveTo(21, -100);
ctx.lineTo(14, -96);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-21, -72); ctx.lineTo(-36, -74);
ctx.moveTo(-21, -67); ctx.lineTo(-35, -65);
ctx.moveTo(21, -72); ctx.lineTo(36, -74);
ctx.moveTo(21, -67); ctx.lineTo(35, -65);
ctx.stroke();
ctx.lineWidth = 1.6;
const lookX = st.donut ? Math.max(-1.6, Math.min(1.6, st.donut.x * 0.02)) : 0;
const lookY = st.donut ? Math.max(-1.2, Math.min(1.2, (st.donut.y + 76) * 0.015)) : 0;
[-10, 10].forEach((ex) => {
if (st.state === 'happy') {
ctx.beginPath();
ctx.arc(ex, -75.5, 3.6, Math.PI * 1.15, Math.PI * 1.85);
ctx.stroke();
} else if (st.blinking) {
ctx.beginPath();
ctx.moveTo(ex - 3.2, -77);
ctx.quadraticCurveTo(ex, -75, ex + 3.2, -77);
ctx.stroke();
} else {
ctx.fillStyle = st.ink;
ctx.beginPath();
ctx.arc(ex + lookX, -77 + lookY, 2.25, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = st.bg;
}
});
ctx.fillStyle = st.ink;
ctx.beginPath();
ctx.moveTo(-2.5, -72);
ctx.lineTo(2.5, -72);
ctx.lineTo(0, -69);
ctx.closePath();
ctx.fill();
ctx.fillStyle = st.bg;
ctx.lineWidth = 1.45;
if (st.state === 'reaching') {
ctx.beginPath();
ctx.arc(0, -65.5, 2.5, 0, Math.PI * 2);
ctx.stroke();
} else if (st.state === 'eating') {
const open = Math.sin(st.t * 16) > 0;
if (open) {
ctx.beginPath();
ctx.ellipse(0, -64.8, 3.3, 4.1, 0, 0, Math.PI * 2);
ctx.stroke();
} else {
ctx.beginPath();
ctx.moveTo(-5, -66.5);
ctx.quadraticCurveTo(-2.5, -63.5, 0, -66.5);
ctx.quadraticCurveTo(2.5, -63.5, 5, -66.5);
ctx.stroke();
}
} else {
ctx.beginPath();
ctx.moveTo(0, -69);
ctx.lineTo(0, -66.8);
ctx.moveTo(-4.8, -66.5);
ctx.quadraticCurveTo(-2.4, -63.5, 0, -66.8);
ctx.quadraticCurveTo(2.4, -63.5, 4.8, -66.5);
ctx.stroke();
}
ctx.restore();
if (st.donut) {
renderDonutSprite(st.donut.bites);
ctx.save();
ctx.translate(st.donut.x, st.donut.y);
ctx.rotate(st.donut.rot);
ctx.drawImage(donutBuf, -bufSize * 0.5, -bufSize * 0.5, bufSize, bufSize);
ctx.restore();
}
ctx.lineWidth = 1.6;
ctx.beginPath();
ctx.ellipse(9, -4, 7.2, 4.4, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(7.5, -1.5); ctx.lineTo(7.5, -4);
ctx.moveTo(11, -1.5); ctx.lineTo(11, -4);
ctx.stroke();
let pawLift = 0;
if (st.state === 'reaching') pawLift = Math.min(1, st.stateTimer / 0.3);
else if (st.state === 'eating') pawLift = 1;
else if (st.state === 'happy') pawLift = Math.max(0, 1 - st.stateTimer / 0.35);
if (pawLift > 0.05) {
const px = -12 - pawLift * 5;
const py = -14 - pawLift * 39 + (st.state === 'eating' ? headBob : 0);
ctx.beginPath();
ctx.moveTo(-15, -44);
ctx.quadraticCurveTo(-24, -48, px, py);
ctx.stroke();
ctx.beginPath();
ctx.ellipse(px, py, 6.2, 4.4, -0.45, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
} else {
ctx.beginPath();
ctx.ellipse(-9, -4, 7.2, 4.4, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-10.5, -1.5); ctx.lineTo(-10.5, -4);
ctx.moveTo(-7, -1.5); ctx.lineTo(-7, -4);
ctx.stroke();
}
ctx.lineWidth = 1.4;
st.crumbs.forEach((p) => {
const ca = (1 - p.life / p.maxLife) * alpha;
ctx.save();
ctx.globalAlpha = ca;
if (p.dash) {
ctx.beginPath();
ctx.moveTo(p.x - 1.5, p.y);
ctx.lineTo(p.x + 1.5, p.y - 1.2);
ctx.stroke();
} else {
ctx.fillStyle = st.ink;
ctx.beginPath();
ctx.arc(p.x, p.y, 1.3, 0, Math.PI * 2);
ctx.fill();
}
ctx.restore();
});
if (st.heart) {
const ha = Math.sin((st.heart.life / st.heart.maxLife) * Math.PI) * alpha;
ctx.save();
ctx.globalAlpha = Math.max(0, ha);
ctx.translate(st.heart.x, st.heart.y);
ctx.lineWidth = 1.4;
ctx.beginPath();
ctx.moveTo(0, 4);
ctx.bezierCurveTo(-7, -1, -7, -8, -3, -8);
ctx.bezierCurveTo(-0.5, -8, 0, -5.5, 0, -4.5);
ctx.bezierCurveTo(0, -5.5, 0.5, -8, 3, -8);
ctx.bezierCurveTo(7, -8, 7, -1, 0, 4);
ctx.stroke();
ctx.restore();
}
ctx.restore();
}
function tick(ts) {
const dt = Math.min(0.05, Math.max(0.001, (ts - st.lastTs) / 1000));
st.lastTs = ts;
update(dt);
drawScene();
if (!reduceMotion && !st.hidden) st.rafId = requestAnimationFrame(tick);
}
const start = () => {
if (!st.rafId && !reduceMotion && !st.hidden) {
st.lastTs = performance.now();
st.rafId = requestAnimationFrame(tick);
}
};
const stop = () => {
if (st.rafId) { cancelAnimationFrame(st.rafId); st.rafId = 0; }
};
const onClick = (e) => {
if (reduceMotion) return;
if (e.target.closest('a, button, .card, .tone-switch, .archive-row, input, textarea, select')) return;
if (st.state === 'idle' || st.state === 'happy') {
spawnDonut(-64, -170);
} else if (st.queued < 2) {
st.queued += 1;
}
};
const onVis = () => { st.hidden = document.hidden; st.hidden ? stop() : start(); };
const onResize = () => { resize(); if (reduceMotion) drawScene(); };
const themeObserver = new MutationObserver(() => {
readTheme();
if (reduceMotion) drawScene();
});
themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
window.addEventListener('resize', onResize, { passive: true });
document.addEventListener('visibilitychange', onVis);
document.addEventListener('click', onClick);
readTheme();
resize();
if (reduceMotion) {
st.state = 'eating';
st.donut = { x: -13, y: -62, rot: -0.2, bites: 1 };
drawScene();
} else {
start();
}
return () => {
stop();
themeObserver.disconnect();
window.removeEventListener('resize', onResize);
document.removeEventListener('visibilitychange', onVis);
document.removeEventListener('click', onClick);
};
}
