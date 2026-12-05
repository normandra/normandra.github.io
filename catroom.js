const W = 720;
const H = 405;
const FLOOR_Y = 262;
const CUSHION = { x: 176, y: 314 };
const BOX = { x: 492, y: 294, w: 84, h: 44 };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const dist = (ax, ay, bx, by) => Math.hypot(ax - bx, ay - by);
export function initCatRoom(canvas) {
if (!canvas) return () => {};
const ctx = canvas.getContext('2d');
if (!ctx) return () => {};
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
const st = {
cssW: W,
cssH: H,
dpr: 1,
ink: '#141413',
surface: '#ffffff',
t: 0,
lastTs: performance.now(),
hidden: document.hidden,
inView: true,
rafId: 0,
pointer: { x: W * 0.5, y: H * 0.5, inside: false, speed: 0, lastMoveT: -10 },
ripples: [],
particles: [],
yarn: { x: 365, y: 342, vx: 18, vy: 0, r: 9.5, rot: 0 },
cats: [
{
id: 'biscuit',
tabby: true,
collar: false,
x: 310,
y: 326,
tx: 310,
ty: 326,
dir: 1,
speed: 92,
detectR: 255,
state: 'sit',
stateT: 0,
nextPlan: 2.2,
walkPhase: 0,
blinkT: 2.4,
blinking: false,
mark: null,
markT: 0,
particleCd: 0,
greetCd: 0,
},
{
id: 'miso',
tabby: false,
collar: true,
x: CUSHION.x,
y: CUSHION.y,
tx: CUSHION.x,
ty: CUSHION.y,
dir: 1,
speed: 74,
detectR: 185,
state: 'nap',
stateT: 0,
nextPlan: 5.5,
walkPhase: 0,
blinkT: 3.7,
blinking: false,
mark: null,
markT: 0,
particleCd: 0,
greetCd: 0,
},
],
};
function readTheme() {
const cs = getComputedStyle(document.documentElement);
st.ink = cs.getPropertyValue('--ink').trim() || '#141413';
st.surface = cs.getPropertyValue('--surface').trim() || '#ffffff';
}
function resize() {
const rect = canvas.getBoundingClientRect();
st.cssW = Math.max(200, rect.width || W);
st.cssH = Math.max(120, rect.height || H);
st.dpr = Math.min(window.devicePixelRatio || 1, 2);
canvas.width = Math.round(st.cssW * st.dpr);
canvas.height = Math.round(st.cssH * st.dpr);
}
function toRoomCoords(clientX, clientY) {
const rect = canvas.getBoundingClientRect();
return {
x: clamp(((clientX - rect.left) / Math.max(1, rect.width)) * W, 0, W),
y: clamp(((clientY - rect.top) / Math.max(1, rect.height)) * H, 0, H),
};
}
function setMark(cat, sym, dur = 0.9) {
if (cat.mark === sym && cat.markT > 0.25) return;
cat.mark = sym;
cat.markT = dur;
}
function addParticle(kind, x, y, vx = 0, vy = -16, maxLife = 1.15) {
if (st.particles.length > 26) st.particles.shift();
st.particles.push({ kind, x, y, vx, vy, life: 0, maxLife });
}
function setState(cat, next) {
if (cat.state === next) return;
cat.state = next;
cat.stateT = 0;
}
function clampFloor(x, y) {
return { x: clamp(x, 66, W - 78), y: clamp(y, FLOOR_Y + 18, H - 30) };
}
function pickAutonomousPlan(cat, other) {
const boxBusy = other.state === 'box' || (other.state === 'walk' && dist(other.tx, other.ty, BOX.x, BOX.y) < 28);
const cushionBusy = other.state === 'nap' || (other.state === 'walk' && dist(other.tx, other.ty, CUSHION.x, CUSHION.y) < 28);
const r = Math.random();
if (!boxBusy && r < 0.22) {
cat.tx = BOX.x;
cat.ty = BOX.y + 4;
cat.goal = 'box';
setState(cat, 'walk');
cat.nextPlan = 7 + Math.random() * 4;
return;
}
if (!cushionBusy && r < 0.44) {
cat.tx = CUSHION.x;
cat.ty = CUSHION.y;
cat.goal = 'nap';
setState(cat, 'walk');
cat.nextPlan = 8 + Math.random() * 5;
return;
}
if (r < 0.62 && dist(cat.x, cat.y, st.yarn.x, st.yarn.y) < 260) {
const side = cat.x < st.yarn.x ? -20 : 20;
const p = clampFloor(st.yarn.x + side, st.yarn.y);
cat.tx = p.x;
cat.ty = p.y;
cat.goal = 'bat';
setState(cat, 'walk');
cat.nextPlan = 3.2 + Math.random() * 2;
return;
}
if (r < 0.76 && cat.greetCd <= 0 && other.state !== 'box') {
const side = cat.x < other.x ? -42 : 42;
const p = clampFloor(other.x + side, other.y + 4);
cat.tx = p.x;
cat.ty = p.y;
cat.goal = 'greet';
setState(cat, 'walk');
cat.nextPlan = 3.5;
return;
}
if (r < 0.88 && cat.state === 'sit') {
cat.goal = null;
setState(cat, 'groom');
cat.nextPlan = 2.6 + Math.random() * 1.4;
return;
}
const p = clampFloor(95 + Math.random() * (W - 210), FLOOR_Y + 26 + Math.random() * 76);
cat.tx = p.x;
cat.ty = p.y;
cat.goal = 'sit';
setState(cat, 'walk');
cat.nextPlan = 4 + Math.random() * 3.5;
}
function updateCat(cat, other, dt) {
cat.stateT += dt;
cat.greetCd = Math.max(0, cat.greetCd - dt);
cat.particleCd = Math.max(0, cat.particleCd - dt);
if (cat.markT > 0) {
cat.markT -= dt;
if (cat.markT <= 0) cat.mark = null;
}
cat.blinkT -= dt;
if (cat.blinkT <= 0) {
if (!cat.blinking) {
cat.blinking = true;
cat.blinkT = 0.13;
} else {
cat.blinking = false;
cat.blinkT = 3 + Math.random() * 2.4;
}
}
if (cat.state === 'nap' && cat.particleCd <= 0) {
cat.particleCd = 1.15;
addParticle('z', cat.x + 16, cat.y - 26, 6, -13, 1.35);
}
if (cat.state === 'startled') {
if (cat.stateT >= 0.55) {
setState(cat, 'sit');
cat.nextPlan = 2.5;
}
return;
}
const p = st.pointer;
const pFresh = p.inside && st.t - p.lastMoveT < 4.5;
const pFloorY = clamp(p.y, FLOOR_Y + 20, H - 30);
const dCursor = dist(cat.x, cat.y - 34, p.x, p.y);
const headHit = Math.abs(p.x - cat.x) < 28 && Math.abs(p.y - (cat.y - 58)) < 32;
if (p.inside && p.speed > 980 && dCursor < 62 && cat.state !== 'box') {
cat.dir = p.x >= cat.x ? 1 : -1;
cat.goal = null;
setState(cat, 'startled');
setMark(cat, '!', 0.65);
return;
}
if (pFresh && cat.state !== 'box') {
if (headHit && p.speed < 280) {
cat.dir = p.x >= cat.x ? 1 : -1;
cat.goal = null;
setState(cat, 'pet');
if (cat.particleCd <= 0) {
cat.particleCd = 0.55;
addParticle('heart', cat.x + (Math.random() - 0.5) * 16, cat.y - 96, (Math.random() - 0.5) * 10, -18, 1.0);
}
return;
}
if (dCursor < cat.detectR) {
const hoverAbove = p.y < cat.y - 44 && p.y > cat.y - 140 && Math.abs(p.x - cat.x) < 72;
let side = cat.id === 'biscuit' ? (cat.x <= p.x ? -38 : 38) : (cat.x < p.x ? -46 : 46);
if (dist(p.x + side, pFloorY, other.x, other.y) < 50) side = -side;
const target = clampFloor(p.x + side, pFloorY);
const gap = dist(cat.x, cat.y, target.x, target.y);
if (hoverAbove && Math.abs(p.x - cat.x) < 54) {
cat.dir = p.x >= cat.x ? 1 : -1;
cat.goal = null;
setState(cat, 'reach');
return;
}
if (gap > 22) {
if (cat.state === 'nap' || cat.state === 'sit' || cat.state === 'groom') {
setMark(cat, '?', 0.7);
}
cat.tx = target.x;
cat.ty = target.y;
cat.goal = 'cursor';
setState(cat, 'walk');
} else {
cat.dir = p.x >= cat.x ? 1 : -1;
cat.goal = null;
setState(cat, p.y < cat.y - 42 ? 'reach' : 'inspect');
}
}
} else if (cat.state === 'inspect' || cat.state === 'reach' || cat.state === 'pet') {
setState(cat, 'sit');
cat.nextPlan = 2.2 + Math.random() * 2;
}
if (cat.state === 'walk') {
const dx = cat.tx - cat.x;
const dy = cat.ty - cat.y;
const d = Math.hypot(dx, dy);
if (d < 4) {
cat.x = cat.tx;
cat.y = cat.ty;
if (cat.goal === 'box') {
cat.dir = -1;
setState(cat, 'box');
} else if (cat.goal === 'nap') {
setState(cat, 'nap');
} else if (cat.goal === 'bat') {
cat.dir = st.yarn.x >= cat.x ? 1 : -1;
st.yarn.vx = cat.dir * (110 + Math.random() * 55);
st.yarn.vy = (Math.random() - 0.5) * 60;
setState(cat, 'sit');
setMark(cat, '♪', 0.65);
} else if (cat.goal === 'greet') {
cat.dir = other.x >= cat.x ? 1 : -1;
other.dir = -cat.dir;
cat.greetCd = 14;
other.greetCd = 14;
setState(cat, 'sit');
setMark(cat, '♡', 0.9);
setMark(other, '♡', 0.9);
} else if (cat.goal === 'cursor') {
cat.dir = p.x >= cat.x ? 1 : -1;
setState(cat, p.y < cat.y - 42 ? 'reach' : 'inspect');
} else {
setState(cat, 'sit');
}
cat.goal = null;
} else {
const step = Math.min(d, cat.speed * dt);
cat.x += (dx / d) * step;
cat.y += (dy / d) * step;
if (Math.abs(dx) > 1.5) cat.dir = dx > 0 ? 1 : -1;
cat.walkPhase += dt * 11;
}
return;
}
if (cat.state === 'sit' || cat.state === 'nap' || cat.state === 'box' || cat.state === 'groom') {
cat.nextPlan -= dt;
if (cat.nextPlan <= 0) {
pickAutonomousPlan(cat, other);
}
}
}
function update(dt) {
st.t += dt;
st.pointer.speed *= Math.pow(0.05, dt);
const y = st.yarn;
y.x += y.vx * dt;
y.y += y.vy * dt;
y.rot += (y.vx * dt) / y.r;
const damp = Math.pow(0.28, dt);
y.vx *= damp;
y.vy *= damp;
if (y.x < 52) { y.x = 52; y.vx = Math.abs(y.vx) * 0.72; }
if (y.x > W - 64) { y.x = W - 64; y.vx = -Math.abs(y.vx) * 0.72; }
if (y.y < FLOOR_Y + 18) { y.y = FLOOR_Y + 18; y.vy = Math.abs(y.vy) * 0.72; }
if (y.y > H - 22) { y.y = H - 22; y.vy = -Math.abs(y.vy) * 0.72; }
for (let i = st.ripples.length - 1; i >= 0; i--) {
st.ripples[i].life += dt;
if (st.ripples[i].life >= 0.65) st.ripples.splice(i, 1);
}
for (let i = st.particles.length - 1; i >= 0; i--) {
const pt = st.particles[i];
pt.life += dt;
pt.x += pt.vx * dt;
pt.y += pt.vy * dt;
if (pt.life >= pt.maxLife) st.particles.splice(i, 1);
}
updateCat(st.cats[0], st.cats[1], dt);
updateCat(st.cats[1], st.cats[0], dt);
}
function drawRoom() {
ctx.save();
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.surface;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
ctx.globalAlpha = 0.24;
ctx.lineWidth = 1.1;
ctx.beginPath();
ctx.moveTo(82, 0); ctx.lineTo(82, FLOOR_Y); ctx.lineTo(W - 82, FLOOR_Y); ctx.lineTo(W - 82, 0);
ctx.moveTo(82, FLOOR_Y); ctx.lineTo(0, 326);
ctx.moveTo(W - 82, FLOOR_Y); ctx.lineTo(W, 326);
ctx.moveTo(82, FLOOR_Y - 7); ctx.lineTo(W - 82, FLOOR_Y - 7);
ctx.stroke();
ctx.globalAlpha = 0.3;
ctx.beginPath();
ctx.rect(134, 46, 110, 114);
ctx.moveTo(189, 46); ctx.lineTo(189, 160);
ctx.moveTo(134, 103); ctx.lineTo(244, 103);
ctx.moveTo(126, 160); ctx.lineTo(252, 160);
ctx.stroke();
ctx.save();
ctx.beginPath();
ctx.rect(136, 48, 106, 110);
ctx.clip();
const cloudX = 148 + ((st.t * 4) % 92);
ctx.globalAlpha = 0.22;
ctx.beginPath();
ctx.arc(cloudX, 76, 8, Math.PI, 0);
ctx.arc(cloudX + 10, 76, 6, Math.PI, 0);
ctx.stroke();
ctx.restore();
ctx.globalAlpha = 0.08;
ctx.beginPath();
ctx.moveTo(134, 160); ctx.lineTo(92, 342);
ctx.moveTo(244, 160); ctx.lineTo(254, 342);
ctx.stroke();
ctx.globalAlpha = 0.28;
ctx.beginPath();
ctx.rect(368, 74, 58, 44);
ctx.moveTo(385, 106); ctx.lineTo(388, 90); ctx.lineTo(395, 96);
ctx.lineTo(401, 96); ctx.lineTo(408, 90); ctx.lineTo(411, 106);
ctx.stroke();
ctx.globalAlpha = 0.22;
ctx.beginPath();
ctx.ellipse(180, 322, 86, 26, 0, 0, Math.PI * 2);
ctx.stroke();
ctx.globalAlpha = 0.34;
ctx.beginPath();
ctx.ellipse(CUSHION.x, CUSHION.y + 4, 38, 14, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.globalAlpha = 0.18;
ctx.beginPath();
ctx.ellipse(CUSHION.x, CUSHION.y + 4, 24, 7.5, 0, 0, Math.PI * 2);
ctx.stroke();
ctx.globalAlpha = 0.34;
ctx.beginPath();
ctx.moveTo(618, 224); ctx.lineTo(676, 224);
ctx.moveTo(626, 224); ctx.lineTo(622, 280);
ctx.moveTo(668, 224); ctx.lineTo(672, 280);
ctx.stroke();
ctx.beginPath();
ctx.moveTo(637, 224); ctx.lineTo(634, 200); ctx.lineTo(658, 200); ctx.lineTo(655, 224);
ctx.closePath();
ctx.fill();
ctx.stroke();
const sway = Math.sin(st.t * 1.4) * 2.5;
ctx.beginPath();
ctx.moveTo(646, 200); ctx.quadraticCurveTo(644, 180, 634 + sway, 170);
ctx.moveTo(646, 200); ctx.quadraticCurveTo(648, 175, 650 + sway * 0.8, 162);
ctx.moveTo(646, 200); ctx.quadraticCurveTo(652, 182, 661 + sway, 174);
ctx.stroke();
st.ripples.forEach((rp) => {
const p = rp.life / 0.65;
ctx.globalAlpha = (1 - p) * 0.25;
ctx.beginPath();
ctx.ellipse(rp.x, rp.y, 6 + p * 22, 2.5 + p * 8, 0, 0, Math.PI * 2);
ctx.stroke();
});
ctx.restore();
}
function drawBoxBack() {
const { x, y, w, h } = BOX;
const hw = w * 0.5;
ctx.save();
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.surface;
ctx.globalAlpha = 0.42;
ctx.lineWidth = 1.3;
ctx.lineJoin = 'round';
ctx.beginPath();
ctx.rect(x - hw, y - h, w, h);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(x - hw, y - h); ctx.lineTo(x - hw - 10, y - h - 10); ctx.lineTo(x + hw - 10, y - h - 10); ctx.lineTo(x + hw, y - h);
ctx.stroke();
ctx.restore();
}
function drawBoxFront() {
const { x, y, w, h } = BOX;
const hw = w * 0.5;
ctx.save();
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.surface;
ctx.globalAlpha = 0.55;
ctx.lineWidth = 1.4;
ctx.lineJoin = 'round';
ctx.beginPath();
ctx.rect(x - hw, y - h + 10, w, h - 10);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(x - hw, y - h + 10);
ctx.lineTo(x - hw + 6, y - h + 21);
ctx.lineTo(x + hw - 6, y - h + 21);
ctx.lineTo(x + hw, y - h + 10);
ctx.closePath();
ctx.fill();
ctx.stroke();
ctx.restore();
}
function drawYarn() {
const { x, y, r, rot } = st.yarn;
ctx.save();
ctx.translate(x, y - r + 2);
ctx.rotate(rot);
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.surface;
ctx.globalAlpha = 0.72;
ctx.lineWidth = 1.45;
ctx.beginPath();
ctx.arc(0, 0, r, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.lineWidth = 1.05;
ctx.beginPath();
ctx.arc(-2, -1, r * 0.62, -0.7, 1.9);
ctx.moveTo(-6, -4); ctx.quadraticCurveTo(1, 0, 7, -3);
ctx.moveTo(-5, 4); ctx.quadraticCurveTo(2, -1, 6, 4);
ctx.stroke();
ctx.restore();
}
function drawCatHead(cat, hx, hy, lookX, lookY, happyEyes = false, wideMouth = false, noseTwitch = 0) {
ctx.save();
ctx.translate(hx, hy);
ctx.fillStyle = st.surface;
ctx.strokeStyle = st.ink;
ctx.lineWidth = 1.65;
ctx.beginPath();
ctx.moveTo(-18, -12);
ctx.bezierCurveTo(-20, -20, -19, -29, -18, -40);
ctx.lineTo(-7, -31);
ctx.quadraticCurveTo(0, -33, 7, -31);
ctx.lineTo(18, -40);
ctx.bezierCurveTo(19, -29, 20, -20, 18, -12);
ctx.bezierCurveTo(17, -3, 9, 0, 0, 0);
ctx.bezierCurveTo(-9, 0, -17, -3, -18, -12);
ctx.closePath();
ctx.fill();
ctx.stroke();
ctx.lineWidth = 1.15;
ctx.beginPath();
ctx.moveTo(-15, -34); ctx.lineTo(-10, -31);
ctx.moveTo(15, -34); ctx.lineTo(10, -31);
if (cat.tabby) {
ctx.moveTo(-3.5, -28.5); ctx.lineTo(-3.5, -24.5);
ctx.moveTo(0, -29.5); ctx.lineTo(0, -24);
ctx.moveTo(3.5, -28.5); ctx.lineTo(3.5, -24.5);
}
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-15, -13); ctx.lineTo(-27, -15 + noseTwitch);
ctx.moveTo(-15, -9.5); ctx.lineTo(-26, -8 - noseTwitch);
ctx.moveTo(15, -13); ctx.lineTo(27, -15 + noseTwitch);
ctx.moveTo(15, -9.5); ctx.lineTo(26, -8 - noseTwitch);
ctx.stroke();
ctx.lineWidth = 1.5;
[-7.2, 7.2].forEach((ex) => {
if (happyEyes) {
ctx.beginPath();
ctx.arc(ex, -15.5, 2.8, Math.PI * 1.15, Math.PI * 1.85);
ctx.stroke();
} else if (cat.blinking) {
ctx.beginPath();
ctx.moveTo(ex - 2.6, -16.5);
ctx.quadraticCurveTo(ex, -15, ex + 2.6, -16.5);
ctx.stroke();
} else {
ctx.fillStyle = st.ink;
ctx.beginPath();
ctx.arc(ex + lookX, -16.5 + lookY, 1.85, 0, Math.PI * 2);
ctx.fill();
ctx.fillStyle = st.surface;
}
});
ctx.fillStyle = st.ink;
ctx.beginPath();
ctx.moveTo(-2, -13 + noseTwitch * 0.4);
ctx.lineTo(2, -13 + noseTwitch * 0.4);
ctx.lineTo(0, -10.5 + noseTwitch * 0.4);
ctx.closePath();
ctx.fill();
ctx.fillStyle = st.surface;
ctx.lineWidth = 1.25;
if (wideMouth) {
ctx.beginPath();
ctx.arc(0, -7.5, 2.1, 0, Math.PI * 2);
ctx.stroke();
} else {
ctx.beginPath();
ctx.moveTo(0, -10.5); ctx.lineTo(0, -8.8);
ctx.moveTo(-3.8, -8.6); ctx.quadraticCurveTo(-1.9, -6.4, 0, -8.8);
ctx.quadraticCurveTo(1.9, -6.4, 3.8, -8.8);
ctx.stroke();
}
ctx.restore();
}
function drawCatMark(cat, yOffset = -98) {
if (!cat.mark) return;
const a = Math.min(1, cat.markT * 2);
ctx.save();
ctx.globalAlpha = a * 0.85;
ctx.fillStyle = st.ink;
ctx.strokeStyle = st.ink;
ctx.font = '500 11px JetBrains Mono, monospace';
ctx.textAlign = 'center';
ctx.fillText(cat.mark, 0, yOffset);
ctx.restore();
}
function drawWalkingCat(cat, lookX, lookY) {
const stride = Math.sin(cat.walkPhase);
const bob = Math.abs(stride) * 1.6;
const tailWag = Math.sin(st.t * 4) * 5;
ctx.save();
ctx.scale(cat.dir, 1);
ctx.lineWidth = 1.5;
ctx.beginPath();
ctx.moveTo(-14, -14); ctx.lineTo(-16 - stride * 7, 0);
ctx.moveTo(11, -14); ctx.lineTo(13 + stride * 7, 0);
ctx.stroke();
ctx.lineWidth = 1.65;
ctx.beginPath();
ctx.moveTo(-19, -24 - bob);
ctx.bezierCurveTo(-34, -28 - bob, -38, -46 + tailWag * 0.5, -28, -54 + tailWag);
ctx.stroke();
ctx.beginPath();
ctx.ellipse(0, -21 - bob, 21, 12.5, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-11, -13 - bob); ctx.lineTo(-11 + stride * 8, 0);
ctx.moveTo(13, -13 - bob); ctx.lineTo(13 - stride * 8, 0);
ctx.stroke();
if (cat.collar) {
ctx.beginPath();
ctx.moveTo(12, -31 - bob); ctx.lineTo(18, -24 - bob);
ctx.stroke();
ctx.beginPath();
ctx.arc(19, -21 - bob, 2.3, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
}
ctx.save();
ctx.translate(18, -32 - bob);
ctx.scale(cat.dir, 1);
drawCatHead(cat, 0, 0, lookX, lookY, false, false, 0);
ctx.restore();
ctx.restore();
drawCatMark(cat, -82);
}
function drawSleepingCat(cat) {
const breath = 1 + Math.sin(st.t * 1.9) * 0.024;
ctx.save();
ctx.scale(breath, 2 - breath);
ctx.lineWidth = 1.65;
ctx.beginPath();
ctx.ellipse(0, -13, 25, 13.5, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(14, -7);
ctx.quadraticCurveTo(3, -1, -16, -6);
ctx.stroke();
ctx.save();
ctx.translate(-10, -14);
ctx.beginPath();
ctx.arc(0, 0, 12.5, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
ctx.beginPath();
ctx.moveTo(-10, -8); ctx.lineTo(-13, -18); ctx.lineTo(-4, -12);
ctx.moveTo(3, -12); ctx.lineTo(10, -18); ctx.lineTo(11, -7);
ctx.stroke();
ctx.lineWidth = 1.3;
ctx.beginPath();
ctx.arc(-5, -1, 2.4, 0.2, Math.PI - 0.2);
ctx.arc(4, -1, 2.4, 0.2, Math.PI - 0.2);
ctx.stroke();
ctx.restore();
ctx.restore();
}
function drawCat(cat) {
const s = 0.84 + ((cat.y - FLOOR_Y) / 115) * 0.16;
const p = st.pointer;
const lookX = p.inside ? clamp((p.x - cat.x) * 0.015, -1.5, 1.5) : 0;
const lookY = p.inside ? clamp((p.y - (cat.y - 58)) * 0.015, -1.2, 1.2) : 0;
ctx.save();
ctx.translate(cat.x, cat.y);
ctx.scale(s, s);
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.surface;
ctx.lineCap = 'round';
ctx.lineJoin = 'round';
ctx.globalAlpha = 0.88;
if (cat.state === 'walk') {
drawWalkingCat(cat, lookX, lookY);
ctx.restore();
return;
}
if (cat.state === 'nap') {
drawSleepingCat(cat);
ctx.restore();
return;
}
if (cat.state === 'box') {
drawCatHead(cat, 0, -40, lookX, lookY, false, false, 0);
ctx.lineWidth = 1.55;
[-11, 11].forEach((px) => {
ctx.beginPath();
ctx.ellipse(px, -34, 5.2, 3.2, 0, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
});
drawCatMark(cat, -90);
ctx.restore();
return;
}
const hop = cat.state === 'startled' ? -Math.abs(Math.sin(cat.stateT * Math.PI * 1.8)) * 11 : 0;
const lean = cat.state === 'inspect' ? cat.dir * 3 : cat.state === 'pet' ? Math.sin(st.t * 4) * 1.5 : 0;
const noseTwitch = cat.state === 'inspect' ? Math.sin(st.t * 16) * 0.9 : 0;
const happy = cat.state === 'pet';
const tailSpeed = happy ? 6.5 : 2.1;
const tailAmp = happy ? 11 : 5;
const tailWave = Math.sin(st.t * tailSpeed + (cat.id === 'miso' ? 1.8 : 0)) * tailAmp;
ctx.translate(0, hop);
ctx.save();
ctx.globalAlpha = 0.2;
ctx.lineWidth = 1.1;
ctx.beginPath();
ctx.moveTo(-24, 0); ctx.lineTo(24, 0);
ctx.stroke();
ctx.restore();
ctx.lineWidth = 1.65;
const td = -cat.dir;
ctx.beginPath();
ctx.moveTo(td * 17, -10);
ctx.bezierCurveTo(td * 34, -12, td * (38 + tailWave * 0.4), -32, td * (30 + tailWave), -44);
ctx.stroke();
if (cat.tabby) {
ctx.lineWidth = 1.15;
ctx.beginPath();
ctx.moveTo(td * (30 + tailWave * 0.8) - 2, -39);
ctx.lineTo(td * (30 + tailWave * 0.8) + 2, -37);
ctx.stroke();
}
ctx.lineWidth = 1.65;
ctx.beginPath();
ctx.moveTo(-18, 0);
ctx.bezierCurveTo(-22, -19, -16, -35, -12, -44);
ctx.lineTo(12, -44);
ctx.bezierCurveTo(18, -34, 22, -18, 18, 0);
ctx.closePath();
ctx.fill();
ctx.stroke();
if (cat.collar) {
ctx.lineWidth = 1.3;
ctx.beginPath();
ctx.moveTo(-11, -43); ctx.quadraticCurveTo(0, -39, 11, -43);
ctx.stroke();
ctx.beginPath();
ctx.arc(0, -38.5, 2.4, 0, Math.PI * 2);
ctx.fill();
ctx.stroke();
}
drawCatHead(cat, lean, -41, lookX, lookY, happy, cat.state === 'startled', noseTwitch);
ctx.lineWidth = 1.5;
const reachSide = cat.dir;
if (cat.state === 'reach') {
const targetLocalX = clamp((p.x - cat.x) / s, -32, 32);
const targetLocalY = clamp((p.y - cat.y) / s, -82, -32);
const wave = Math.sin(st.t * 8) * 3;
ctx.beginPath();
ctx.ellipse(-reachSide * 7, -3, 5.5, 3.4, 0, 0, Math.PI * 2);
ctx.fill(); ctx.stroke();
const px = reachSide * 13 + (targetLocalX - reachSide * 13) * 0.45;
const py = -42 + (targetLocalY + 42) * 0.35 + wave;
ctx.beginPath();
ctx.moveTo(reachSide * 11, -34);
ctx.quadraticCurveTo(reachSide * 20, -38, px, py);
ctx.stroke();
ctx.beginPath();
ctx.ellipse(px, py, 5, 3.5, -0.4 * reachSide, 0, Math.PI * 2);
ctx.fill(); ctx.stroke();
} else if (cat.state === 'groom') {
ctx.beginPath();
ctx.ellipse(-7, -3, 5.5, 3.4, 0, 0, Math.PI * 2);
ctx.fill(); ctx.stroke();
const gx = 12 + Math.cos(st.t * 7) * 3;
const gy = -48 + Math.sin(st.t * 7) * 4;
ctx.beginPath();
ctx.moveTo(10, -34); ctx.quadraticCurveTo(18, -40, gx, gy);
ctx.stroke();
ctx.beginPath();
ctx.ellipse(gx, gy, 4.8, 3.4, 0.3, 0, Math.PI * 2);
ctx.fill(); ctx.stroke();
} else {
[-7.2, 7.2].forEach((px) => {
ctx.beginPath();
ctx.ellipse(px, -3, 5.5, 3.4, 0, 0, Math.PI * 2);
ctx.fill(); ctx.stroke();
});
}
drawCatMark(cat, -92);
ctx.restore();
}
function drawParticles() {
ctx.save();
ctx.strokeStyle = st.ink;
ctx.fillStyle = st.ink;
ctx.lineCap = 'round';
st.particles.forEach((pt) => {
const a = Math.sin((pt.life / pt.maxLife) * Math.PI) * 0.72;
ctx.globalAlpha = Math.max(0, a);
if (pt.kind === 'z') {
ctx.font = '500 10px JetBrains Mono, monospace';
ctx.fillText('z', pt.x, pt.y);
} else if (pt.kind === 'heart') {
ctx.save();
ctx.translate(pt.x, pt.y);
ctx.lineWidth = 1.2;
ctx.beginPath();
ctx.moveTo(0, 3);
ctx.bezierCurveTo(-5, -1, -5, -6, -2, -6);
ctx.bezierCurveTo(-0.3, -6, 0, -4, 0, -3.2);
ctx.bezierCurveTo(0, -4, 0.3, -6, 2, -6);
ctx.bezierCurveTo(5, -6, 5, -1, 0, 3);
ctx.stroke();
ctx.restore();
}
});
ctx.restore();
}
function render() {
const scale = st.cssW / W;
ctx.setTransform(st.dpr * scale, 0, 0, st.dpr * scale, 0, 0);
ctx.clearRect(0, 0, W, H);
drawRoom();
const boxCat = st.cats.find((c) => c.state === 'box');
const items = [
{ y: BOX.y, draw: () => { drawBoxBack(); if (boxCat) drawCat(boxCat); drawBoxFront(); } },
{ y: st.yarn.y, draw: drawYarn },
];
st.cats.forEach((c) => {
if (c.state !== 'box') items.push({ y: c.y, draw: () => drawCat(c) });
});
items.sort((a, b) => a.y - b.y).forEach((it) => it.draw());
drawParticles();
}
function tick(ts) {
const dt = Math.min(0.05, Math.max(0.001, (ts - st.lastTs) / 1000));
st.lastTs = ts;
update(dt);
render();
if (!reduceMotion && !st.hidden && st.inView) st.rafId = requestAnimationFrame(tick);
}
const start = () => {
if (!st.rafId && !reduceMotion && !st.hidden && st.inView) {
st.lastTs = performance.now();
st.rafId = requestAnimationFrame(tick);
}
};
const stop = () => {
if (st.rafId) { cancelAnimationFrame(st.rafId); st.rafId = 0; }
};
const onMove = (e) => {
const pt = toRoomCoords(e.clientX, e.clientY);
const dx = pt.x - st.pointer.x;
const dy = pt.y - st.pointer.y;
const dt = Math.max(0.016, st.t - st.pointer.lastMoveT);
st.pointer.speed = Math.min(2000, Math.hypot(dx, dy) / dt);
st.pointer.x = pt.x;
st.pointer.y = pt.y;
st.pointer.inside = true;
st.pointer.lastMoveT = st.t;
};
const onLeave = () => { st.pointer.inside = false; };
const onClick = (e) => {
const pt = toRoomCoords(e.clientX, e.clientY);
const fy = clamp(pt.y, FLOOR_Y + 18, H - 22);
const dx = pt.x - st.yarn.x;
const dy = fy - st.yarn.y;
const d = Math.max(1, Math.hypot(dx, dy));
const speed = clamp(d * 1.4, 90, 260);
st.yarn.vx = (dx / d) * speed;
st.yarn.vy = (dy / d) * speed;
st.ripples.push({ x: pt.x, y: fy, life: 0 });
onMove(e);
};
canvas.addEventListener('pointermove', onMove);
canvas.addEventListener('pointerleave', onLeave);
canvas.addEventListener('click', onClick);
const visObs = 'IntersectionObserver' in window
? new IntersectionObserver((entries) => {
st.inView = entries[0]?.isIntersecting ?? true;
st.inView ? start() : stop();
}, { threshold: 0.05 })
: null;
visObs?.observe(canvas);
const themeObs = new MutationObserver(() => {
readTheme();
if (reduceMotion || !st.rafId) render();
});
themeObs.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
const onVis = () => { st.hidden = document.hidden; st.hidden ? stop() : start(); };
const onResize = () => { resize(); if (reduceMotion || !st.rafId) render(); };
document.addEventListener('visibilitychange', onVis);
window.addEventListener('resize', onResize, { passive: true });
readTheme();
resize();
if (reduceMotion) {
st.cats[0].state = 'sit';
st.cats[1].state = 'nap';
render();
} else {
start();
}
return () => {
stop();
visObs?.disconnect();
themeObs.disconnect();
canvas.removeEventListener('pointermove', onMove);
canvas.removeEventListener('pointerleave', onLeave);
canvas.removeEventListener('click', onClick);
document.removeEventListener('visibilitychange', onVis);
window.removeEventListener('resize', onResize);
};
}
