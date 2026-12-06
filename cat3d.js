// High-fidelity Disney pre-color cleanup line art: 3D articulated feline rig + 2-pass WebGL2 contour shader + 3D facial overlay.

const CEL_SIZE = 256;
const WORLD_HALF = 1.6;
const WORLD_TO_CEL = (CEL_SIZE * 0.5) / WORLD_HALF; // 80 px per world unit

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (t) => { const c = clamp(t, 0, 1); return c * c * (3 - 2 * c); };

function v3(x = 0, y = 0, z = 0) { return [x, y, z]; }
function add3(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function mul3(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function lerp3(a, b, t) { return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)]; }
function norm3(a) {
  const l = Math.hypot(a[0], a[1], a[2]) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
}

// Column-major 3x3 rotation matrix from yaw (Y), pitch (X), roll (Z) around local head space.
// Local head space: +X = cat's left cheek, +Y = up, +Z = snout forward.
function makeHeadMat(yaw, pitch, roll) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw);
  const cp = Math.cos(pitch), sp = Math.sin(pitch);
  const cr = Math.cos(roll), sr = Math.sin(roll);
  // M = Ry(yaw) * Rx(pitch) * Rz(roll)
  const r00 = cy * cr + sy * sp * sr, r01 = -cy * sr + sy * sp * cr, r02 = sy * cp;
  const r10 = cp * sr,                r11 = cp * cr,                 r12 = -sp;
  const r20 = -sy * cr + cy * sp * sr, r21 = sy * sr + cy * sp * cr, r22 = cy * cp;
  return [r00, r10, r20, r01, r11, r21, r02, r12, r22];
}

function xformHead(pos, m, lx, ly, lz) {
  return [
    pos[0] + m[0] * lx + m[3] * ly + m[6] * lz,
    pos[1] + m[1] * lx + m[4] * ly + m[7] * lz,
    pos[2] + m[2] * lx + m[5] * ly + m[8] * lz,
  ];
}

function xformVec(m, lx, ly, lz) {
  return [
    m[0] * lx + m[3] * ly + m[6] * lz,
    m[1] * lx + m[4] * ly + m[7] * lz,
    m[2] * lx + m[5] * ly + m[8] * lz,
  ];
}

function projectCel(p) {
  return [CEL_SIZE * 0.5 + p[0] * WORLD_TO_CEL, CEL_SIZE * 0.5 - p[1] * WORLD_TO_CEL];
}

// Evaluates full-body 3D skeletal pose (spine[5], legs[16], tail[6], headPos, headMat) for stepped frame time `t`.
export function evaluateCatRig(cat, t) {
  const f = cat.dir >= 0 ? 1 : -1;
  const pose = cat.pose || 'sit';
  const mirrorX = (pt) => [pt[0] * f, pt[1], pt[2]];

  // Smooth gaze angles mapped into local 3D head yaw/pitch/roll.
  const lookHoriz = clamp((cat.lookX || 0) * f, -1, 1);
  const lookVert = clamp(-(cat.lookY || 0), -0.8, 0.8);
  const tilt = clamp(cat.headTilt || 0, -0.35, 0.35);

  let spine, legs, tail, headPos, headYaw, headPitch, headRoll;
  let earPin = 0; // -1 swept back, +1 alert tall
  let squashY = 1.0;

  if (pose === 'nap') {
    // Full 230-degree curled 3D crescent on ground y ~ -0.75 with gentle breathing ribcage lift.
    const breath = Math.sin(t * 1.45 + (cat.seed || 1)) * 0.025;
    const tailTipWave = Math.sin(t * 0.9 + (cat.seed || 1)) * 0.05;
    spine = [
      [0.42, -0.44, -0.08],
      [0.36, -0.22 + breath * 0.6, -0.14],
      [0.02, -0.18 + breath, -0.12],
      [-0.32, -0.34 + breath * 0.4, 0.04],
      [-0.24, -0.36, 0.16],
    ];
    // Tucked paws neatly under chin/rump.
    const pf = [-0.26, -0.62, 0.22];
    const pb = [0.28, -0.60, 0.14];
    legs = [
      [-0.28, -0.42, 0.08], [-0.34, -0.56, 0.18], [-0.28, -0.62, 0.22], [-0.14, -0.64, 0.28],
      [-0.20, -0.44, -0.05], [-0.26, -0.58, 0.02], [-0.22, -0.63, 0.08], [-0.12, -0.64, 0.14],
      [0.40, -0.44, 0.02], [0.24, -0.48, 0.18], [0.32, -0.58, 0.15], pb,
      [0.44, -0.46, -0.12], [0.28, -0.50, -0.04], [0.34, -0.60, -0.02], [0.22, -0.63, 0.04],
    ];
    tail = [
      [0.44, -0.48, -0.02],
      [0.64, -0.56, 0.08],
      [0.58, -0.68, 0.24],
      [0.34, -0.72, 0.34],
      [0.08, -0.69 + tailTipWave * 0.25, 0.34],
      [-0.12, -0.65 + tailTipWave * 0.4, 0.28],
    ];
    headPos = [-0.24, -0.36, 0.24];
    headYaw = f * 0.26;
    headPitch = 0.28;
    headRoll = f * -0.14;
  } else if (pose === 'walk' || pose === 'flee' || pose === 'zoomies') {
    const isFast = pose === 'flee' || pose === 'zoomies';
    const isFlee = pose === 'flee';
    const wp = cat.walkPhase || 0;
    const bounce = Math.sin(wp * 2.0) * (isFast ? 0.055 : 0.032);
    const chestDrop = Math.sin(wp + 0.4) * (isFast ? 0.045 : 0.028);
    const hipDrop = Math.sin(wp + Math.PI + 0.2) * (isFast ? 0.05 : 0.03);
    const hipSway = Math.sin(wp) * 0.045;
    const tailWave = Math.sin(t * (isFast ? 7.0 : 3.2) + (cat.seed || 1));

    // Quadruped spine oriented in 3/4 profile (+X forward, slight +Z turn toward camera for depth separation).
    spine = [
      [-0.44, -0.22 + hipDrop + bounce, -0.06 + hipSway * 0.5],
      [-0.16, -0.18 + bounce * 0.7, -0.02],
      [0.14, -0.16 + chestDrop + bounce, 0.03],
      [0.36, -0.04 + chestDrop, 0.06],
      [0.45, 0.24 + chestDrop * 0.6, 0.09],
    ];

    const makeFrontLeg = (phase, zBase) => {
      const s = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase)) * (isFast ? 0.19 : 0.13);
      const sh = [0.31, -0.18 + chestDrop + (s * 0.03), zBase];
      const elb = [sh[0] - 0.07 + s * 0.06, sh[1] - 0.22 + lift * 0.35, zBase * 1.05];
      const wr = [sh[0] + s * 0.24, -0.58 + lift * 0.9, zBase * 1.08];
      const paw = [wr[0] + 0.06 + Math.max(0, s) * 0.05, -0.74 + lift * 0.95, zBase * 1.1];
      return [sh, elb, wr, paw];
    };
    const makeHindLeg = (phase, zBase) => {
      const s = Math.sin(phase);
      const lift = Math.max(0, Math.cos(phase)) * (isFast ? 0.19 : 0.13);
      const hip = [-0.42, -0.23 + hipDrop, zBase + hipSway * 0.4];
      const sti = [hip[0] + 0.12 + s * 0.09, hip[1] - 0.18 + lift * 0.35, zBase * 1.05];
      const hock = [hip[0] - 0.06 + s * 0.21, -0.52 + lift * 0.8, zBase * 1.08];
      const paw = [hock[0] + 0.11 + s * 0.05, -0.74 + lift * 0.95, zBase * 1.1];
      return [hip, sti, hock, paw];
    };

    const nearF = makeFrontLeg(wp, 0.14);
    const farF = makeFrontLeg(wp + Math.PI, -0.11);
    const nearH = makeHindLeg(wp + Math.PI * 0.72, 0.13);
    const farH = makeHindLeg(wp + Math.PI * 1.72, -0.12);
    legs = [...nearF, ...farF, ...nearH, ...farH];

    if (isFlee) {
      earPin = -0.85;
      tail = [
        [-0.48, -0.22 + hipDrop, -0.06],
        [-0.66, -0.34, -0.08],
        [-0.84, -0.48 + tailWave * 0.04, -0.06],
        [-0.98, -0.56 + tailWave * 0.06, -0.02],
        [-1.08, -0.55 + tailWave * 0.08, 0.03],
        [-1.14, -0.49 + tailWave * 0.1, 0.07],
      ];
    } else {
      earPin = isFast ? 0.35 : 0.15;
      tail = [
        [-0.48, -0.20 + hipDrop, -0.06],
        [-0.64, -0.04, -0.08],
        [-0.76, 0.22 + tailWave * 0.04, -0.06 + tailWave * 0.04],
        [-0.78, 0.48 + tailWave * 0.06, -0.02 + tailWave * 0.06],
        [-0.70 + tailWave * 0.04, 0.64, 0.04],
        [-0.58 + tailWave * 0.08, 0.68, 0.08],
      ];
    }

    headPos = [0.49, 0.34 + chestDrop * 0.45, 0.11];
    // Body already faces ~+X (+0.95 rad yaw); turn head gently toward look target.
    headYaw = f * (1.02 + lookHoriz * 0.45);
    headPitch = isFlee ? 0.12 : 0.06 + lookVert * 0.22;
    headRoll = f * (tilt * 0.55);
  } else if (pose === 'stalk' || pose === 'wiggle') {
    const isWig = pose === 'wiggle';
    const wig = isWig ? Math.sin(t * 28) * 0.065 : Math.sin(cat.walkPhase || 0) * 0.025;
    const creep = isWig ? 0 : Math.sin(cat.walkPhase || 0) * 0.08;
    const tailFlick = Math.sin(t * (isWig ? 11.5 : 4.2) + (cat.seed || 1)) * 0.08;

    earPin = -0.62;
    squashY = 0.94;
    // Low crouched predator spine: chest dropped down near floor, hindquarters cocked higher!
    spine = [
      [-0.46, -0.34 + Math.abs(wig) * 0.3, -0.04 + wig],
      [-0.18, -0.44, -0.01 + wig * 0.4],
      [0.14, -0.50, 0.04],
      [0.36, -0.46, 0.08],
      [0.50, -0.34, 0.12],
    ];
    legs = [
      [0.28, -0.50, 0.16], [0.16, -0.64, 0.20], [0.28, -0.71, 0.18], [0.36, -0.75, 0.18],
      [0.26, -0.52, -0.10], [0.16 - creep * 0.3, -0.64, -0.12], [0.26 + creep * 0.4, -0.71, -0.10], [0.32 + creep * 0.4, -0.75, -0.10],
      [-0.44, -0.36, 0.15 + wig], [-0.28, -0.50, 0.19 + wig * 0.7], [-0.46, -0.64, 0.17 + wig * 0.4], [-0.34, -0.75, 0.16],
      [-0.46, -0.38, -0.11 + wig], [-0.30, -0.52, -0.12 + wig * 0.7], [-0.48, -0.65, -0.11 + wig * 0.4], [-0.36, -0.75, -0.11],
    ];
    tail = [
      [-0.50, -0.34, -0.04 + wig],
      [-0.68, -0.46, -0.05 + wig * 0.8],
      [-0.86, -0.58 + tailFlick * 0.4, -0.02 + tailFlick],
      [-1.02, -0.66 + tailFlick * 0.8, 0.04 + tailFlick * 1.2],
      [-1.14, -0.64 + tailFlick * 1.2, 0.09],
      [-1.22, -0.56 + tailFlick * 1.4, 0.12],
    ];
    headPos = [0.56, -0.28, 0.14];
    headYaw = f * (1.06 + lookHoriz * 0.35);
    headPitch = 0.06 + lookVert * 0.18;
    headRoll = 0;
  } else if (pose === 'pounce' || pose === 'hop') {
    const pt = clamp(cat.pounceT || 0.4, 0, 1);
    const stretch = 1.0 + Math.sin(pt * Math.PI) * 0.14;
    const pitchArc = lerp(-0.34, 0.28, pt);
    const py = Math.sin(pt * Math.PI) * 0.28;
    const rotY = (x, y) => [x * Math.cos(pitchArc) - y * Math.sin(pitchArc), x * Math.sin(pitchArc) + y * Math.cos(pitchArc) + py];

    earPin = -0.25;
    squashY = 0.92;
    const spRaw = [[-0.48 * stretch, -0.12], [-0.16 * stretch, -0.08], [0.16 * stretch, -0.06], [0.40 * stretch, 0.02], [0.54 * stretch, 0.16]];
    spine = spRaw.map(([x, y], i) => { const r = rotY(x, y); return [r[0], r[1], (i - 2) * 0.02]; });

    const f1 = [rotY(0.32 * stretch, -0.08), rotY(0.54 * stretch, -0.10), rotY(0.74 * stretch, -0.12), rotY(0.84 * stretch, -0.16)];
    const f2 = [rotY(0.30 * stretch, -0.10), rotY(0.50 * stretch, -0.14), rotY(0.68 * stretch, -0.18), rotY(0.78 * stretch, -0.22)];
    const h1 = [rotY(-0.46 * stretch, -0.14), rotY(-0.68 * stretch, -0.24), rotY(-0.88 * stretch, -0.34), rotY(-0.98 * stretch, -0.40)];
    const h2 = [rotY(-0.48 * stretch, -0.16), rotY(-0.66 * stretch, -0.28), rotY(-0.84 * stretch, -0.38), rotY(-0.92 * stretch, -0.44)];
    legs = [
      ...f1.map(r => [r[0], r[1], 0.12]),
      ...f2.map(r => [r[0], r[1], -0.10]),
      ...h1.map(r => [r[0], r[1], 0.11]),
      ...h2.map(r => [r[0], r[1], -0.10]),
    ];
    tail = [
      [-0.50, -0.12], [-0.72, -0.16], [-0.94, -0.22], [-1.12, -0.26], [-1.26, -0.28], [-1.34, -0.26],
    ].map(([x, y], i) => { const r = rotY(x * stretch, y); return [r[0], r[1], -0.02 + i * 0.01]; });
    const hr = rotY(0.58 * stretch, 0.22);
    headPos = [hr[0], hr[1], 0.10];
    headYaw = f * 1.12;
    headPitch = pitchArc * 0.5;
    headRoll = 0;
  } else if (pose === 'eat') {
    const chew = Math.sin(t * 9.5 + (cat.seed || 1)) * 0.028;
    const tailWag = Math.sin(t * 2.2 + (cat.seed || 1)) * 0.07;
    earPin = 0.05;
    spine = [
      [-0.42, -0.26, -0.04],
      [-0.14, -0.22, -0.02],
      [0.14, -0.28, 0.03],
      [0.32, -0.40 + chew * 0.5, 0.06],
      [0.42, -0.46 + chew, 0.09],
    ];
    legs = [
      [0.26, -0.34, 0.14], [0.28, -0.52, 0.15], [0.27, -0.66, 0.15], [0.30, -0.74, 0.16],
      [0.24, -0.36, -0.10], [0.25, -0.54, -0.10], [0.24, -0.67, -0.09], [0.27, -0.74, -0.09],
      [-0.42, -0.26, 0.14], [-0.28, -0.44, 0.17], [-0.46, -0.62, 0.15], [-0.36, -0.74, 0.15],
      [-0.44, -0.28, -0.11], [-0.30, -0.46, -0.11], [-0.48, -0.63, -0.10], [-0.38, -0.74, -0.10],
    ];
    tail = [
      [-0.46, -0.24, -0.04], [-0.62, -0.16, -0.05], [-0.74, -0.02 + tailWag * 0.4, 0.02],
      [-0.74, 0.16 + tailWag, 0.08], [-0.64 + tailWag * 0.6, 0.28, 0.12], [-0.52 + tailWag, 0.26, 0.14],
    ];
    headPos = [0.49, -0.48 + chew * 1.15, 0.11];
    headYaw = f * 0.85;
    headPitch = 0.58 + chew * 2.2;
    headRoll = 0;
  } else if (pose === 'scratch') {
    const sw = Math.sin(t * 10.5 + (cat.seed || 1));
    const tailWag = Math.sin(t * 3.8 + (cat.seed || 1)) * 0.09;
    earPin = 0.15;
    spine = [
      [-0.14, -0.48, -0.06],
      [-0.06, -0.22, -0.04],
      [0.06, 0.06, 0.02],
      [0.18, 0.28, 0.06],
      [0.24, 0.42, 0.08],
    ];
    legs = [
      [0.18, 0.22, 0.14], [0.36, 0.34 + sw * 0.08, 0.15], [0.48, 0.46 + sw * 0.14, 0.14], [0.54, 0.44 + sw * 0.15, 0.14],
      [0.14, 0.20, -0.10], [0.32, 0.30 - sw * 0.08, -0.10], [0.44, 0.40 - sw * 0.14, -0.09], [0.50, 0.38 - sw * 0.15, -0.09],
      [-0.16, -0.46, 0.15], [-0.04, -0.58, 0.19], [-0.20, -0.69, 0.16], [-0.06, -0.74, 0.18],
      [-0.18, -0.48, -0.12], [-0.06, -0.60, -0.14], [-0.22, -0.70, -0.12], [-0.08, -0.74, -0.12],
    ];
    tail = [
      [-0.20, -0.52, -0.08], [-0.42, -0.56, -0.06], [-0.62, -0.42 + tailWag * 0.4, 0.04],
      [-0.68, -0.18 + tailWag, 0.12], [-0.60 + tailWag, 0.04, 0.15], [-0.48 + tailWag, 0.12, 0.15],
    ];
    headPos = [0.28, 0.48, 0.10];
    headYaw = f * 0.72;
    headPitch = -0.14;
    headRoll = f * 0.08;
  } else {
    // Seated / watch / inspect / reach / pet / groom / startled — proud 3/4 Disney sitting posture.
    const isStartled = pose === 'startled';
    const isPet = pose === 'pet';
    const isGroom = pose === 'groom';
    const isReach = pose === 'reach';
    const breath = Math.sin(t * 2.1 + (cat.seed || 1)) * 0.018;
    const purr = isPet ? Math.sin(t * 5.2) * 0.04 : 0;
    const hop = isStartled ? 0.12 : 0;
    const archBack = isStartled ? -0.14 : isPet ? -0.05 : isGroom ? -0.07 : 0;
    const tailWag = Math.sin(t * (isPet ? 3.4 : pose === 'inspect' ? 4.4 : 1.7) + (cat.seed || 1));

    earPin = isStartled ? 0.85 : isPet ? -0.25 : 0.25;
    spine = [
      [-0.14, -0.52 + hop, -0.08],
      [-0.18 + archBack, -0.28 + hop, -0.07],
      [-0.08 + archBack * 0.5, 0.02 + breath + hop, 0.01],
      [0.02, 0.24 + breath + hop, 0.06],
      [0.06 + purr * 0.3, 0.42 + breath + hop, 0.08],
    ];

    // Hind haunches folded cleanly on floor around y ~ -0.74
    const hindNear = [[-0.18, -0.46 + hop, 0.15], [-0.04, -0.56 + hop, 0.22], [-0.22, -0.70 + hop, 0.18], [-0.06, -0.74 + hop, 0.22]];
    const hindFar = [[-0.16, -0.48 + hop, -0.14], [-0.04, -0.58 + hop, -0.18], [-0.20, -0.71 + hop, -0.14], [-0.06, -0.74 + hop, -0.16]];

    // Near front leg animates richly for reach & groom!
    let frontNear;
    if (isReach) {
      const rw = Math.sin(t * 5.0) * 0.07;
      frontNear = [
        [0.08, 0.16 + hop, 0.13],
        [0.24, 0.04 + rw * 0.4 + hop, 0.19],
        [0.44, 0.22 + rw + hop, 0.24],
        [0.52, 0.17 + rw + hop, 0.26],
      ];
    } else if (isGroom) {
      const lk = Math.sin(t * 6.5) * 0.06;
      frontNear = [
        [0.08, 0.14 + hop, 0.13],
        [0.26, 0.12 + lk * 0.4 + hop, 0.20],
        [0.18, 0.34 + lk + hop, 0.24],
        [0.14, 0.44 + lk + hop, 0.22],
      ];
    } else {
      frontNear = [
        [0.06, 0.14 + hop, 0.12],
        [0.10, -0.18 + hop, 0.15],
        [0.14, -0.54 + hop, 0.16],
        [0.20, -0.74 + hop, 0.18],
      ];
    }
    const frontFar = [
      [0.02, 0.14 + hop, -0.09],
      [0.05, -0.18 + hop, -0.09],
      [0.08, -0.54 + hop, -0.08],
      [0.15, -0.74 + hop, -0.06],
    ];
    legs = [...frontNear, ...frontFar, ...hindNear, ...hindFar];

    tail = [
      [-0.22, -0.58 + hop, -0.10],
      [-0.44, -0.64 + hop, -0.08],
      [-0.62, -0.52 + hop + tailWag * 0.04, 0.04 + tailWag * 0.08],
      [-0.66, -0.26 + hop + tailWag * 0.06, 0.14 + tailWag * 0.12],
      [-0.56 + tailWag * 0.08, -0.04 + hop, 0.18 + tailWag * 0.14],
      [-0.44 + tailWag * 0.12, 0.04 + hop, 0.16 + tailWag * 0.16],
    ];

    const hLift = isGroom ? -0.08 : 0;
    headPos = [0.08 + purr * 0.4, 0.50 + breath + hop + hLift, 0.10];
    // Natural 3/4 view (~0.48 rad) pivoting smoothly with true 3D cursor yaw & pitch!
    headYaw = f * (isGroom ? 0.32 : 0.48 + lookHoriz * 0.62);
    headPitch = isGroom ? 0.34 : isPet ? -0.14 : lookVert * 0.28;
    headRoll = f * (isPet ? 0.22 + purr * 1.5 : isGroom ? 0.28 : tilt);
  }

  // Mirror skeleton across X when facing left (-1) so lighting & proportions stay consistent.
  const mSpine = spine.map(mirrorX);
  const mLegs = legs.map(mirrorX);
  const mTail = tail.map(mirrorX);
  const mHeadPos = mirrorX(headPos);
  const headMat = makeHeadMat(headYaw, headPitch, headRoll);

  return {
    spine: mSpine,
    legs: mLegs,
    tail: mTail,
    headPos: mHeadPos,
    headMat,
    earPin,
    squashY,
    facing: f,
  };
}

const VS_QUAD = `#version 300 es
in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`;

// Pass 1: Raymarches sculpted smooth-blended 3D feline SDF and outputs G-buffer (normal.xy, depth, partID).
const FS_GBUFFER = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform vec3 uSpine[5];
uniform vec3 uLegs[16];
uniform vec3 uTail[6];
uniform vec3 uHeadPos;
uniform mat3 uHeadMat;
uniform vec4 uMeta; // earPin, squashY, facing, time

float smin(float a, float b, float k) {
  float h = clamp(0.5 + 0.5 * (b - a) / k, 0.0, 1.0);
  return mix(b, a, h) - k * h * (1.0 - h);
}

float smax(float a, float b, float k) {
  return -smin(-a, -b, k);
}

float sdTaperedCapsule(vec3 p, vec3 a, vec3 b, float ra, float rb) {
  vec3 ba = b - a;
  float l2 = dot(ba, ba);
  float rr = ra - rb;
  float a2 = l2 - rr * rr;
  float il2 = 1.0 / max(l2, 1e-5);
  vec3 pa = p - a;
  float y = dot(pa, ba);
  float z = y - l2;
  vec3 d = pa * l2 - ba * y;
  float x2 = dot(d, d);
  float y2 = y * y * l2;
  float z2 = z * z * l2;
  float k = sign(rr) * rr * rr * x2;
  if (sign(z) * a2 * z2 > k) return sqrt(x2 + z2) * il2 - rb;
  if (sign(y) * a2 * y2 < k) return sqrt(x2 + y2) * il2 - ra;
  return (sqrt(x2 * a2 * il2) + y * rr) * il2 - ra;
}

float sdEllipsoid(vec3 p, vec3 r) {
  float k0 = length(p / r);
  float k1 = length(p / (r * r));
  return k0 * (k0 - 1.0) / max(k1, 1e-5);
}

// Merge part distance cleanly with distinct partID tracking for contour overlap ink lines.
vec2 opU(vec2 a, vec2 b) { return a.x < b.x ? a : b; }

vec2 mapScene(vec3 p) {
  float f = uMeta.z;
  float earPin = uMeta.x;

  // 1. Plump Cozy Torso & Soft Neck (partID = 0.45).
  float dTorso = sdTaperedCapsule(p, uSpine[0], uSpine[1], 0.27, 0.235);
  dTorso = smin(dTorso, sdTaperedCapsule(p, uSpine[1], uSpine[2], 0.235, 0.27), 0.14);
  dTorso = smin(dTorso, sdTaperedCapsule(p, uSpine[2], uSpine[3], 0.255, 0.195), 0.13);
  dTorso = smin(dTorso, sdTaperedCapsule(p, uSpine[3], uSpine[4], 0.195, 0.172), 0.12);
  vec3 chestPt = uSpine[2] + vec3(f * 0.05, -0.03, 0.08);
  dTorso = smin(dTorso, sdEllipsoid(p - chestPt, vec3(0.20, 0.21, 0.19)), 0.12);
  vec2 res = vec2(dTorso, 0.45);

  // 2. Rounder Plush Disney Head (partID = 0.85, softly rounded ears & chubby cheeks).
  vec3 hp = transpose(uHeadMat) * (p - uHeadPos);
  float dHead = sdEllipsoid(hp - vec3(0.0, 0.02, 0.0), vec3(0.295, 0.265, 0.27));
  float ckL = sdTaperedCapsule(hp, vec3(0.14, -0.04, 0.04), vec3(0.22, -0.055, 0.01), 0.115, 0.085);
  float ckR = sdTaperedCapsule(hp, vec3(-0.14, -0.04, 0.04), vec3(-0.22, -0.055, 0.01), 0.115, 0.085);
  dHead = smin(dHead, min(ckL, ckR), 0.11);
  float muzzle = sdTaperedCapsule(hp, vec3(0.0, -0.04, 0.12), vec3(0.0, -0.065, 0.24), 0.112, 0.088);
  float chin = sdEllipsoid(hp - vec3(0.0, -0.115, 0.19), vec3(0.085, 0.06, 0.085));
  dHead = smin(dHead, smin(muzzle, chin, 0.055), 0.085);

  float earTopY = 0.39 + earPin * 0.035;
  float earBackZ = -0.03 + min(0.0, earPin) * 0.07;
  vec3 eBaseL = vec3(0.14, 0.17, -0.02), eTipL = vec3(0.23, earTopY, earBackZ);
  vec3 eBaseR = vec3(-0.14, 0.17, -0.02), eTipR = vec3(-0.23, earTopY, earBackZ);
  float earL = sdTaperedCapsule(hp, eBaseL, eTipL, 0.112, 0.048);
  float earR = sdTaperedCapsule(hp, eBaseR, eTipR, 0.112, 0.048);
  float holL = sdTaperedCapsule(hp, eBaseL + vec3(-0.01, 0.03, 0.075), eTipL + vec3(-0.015, -0.04, 0.06), 0.062, 0.024);
  float holR = sdTaperedCapsule(hp, eBaseR + vec3(0.01, 0.03, 0.075), eTipR + vec3(0.015, -0.04, 0.06), 0.062, 0.024);
  earL = smax(earL, -holL, 0.038);
  earR = smax(earR, -holR, 0.038);
  float dEars = min(earL, earR);
  float dHeadAll = smin(dHead, dEars, 0.072);
  res = opU(res, vec2(dHeadAll, 0.85));

  // 3. Chubby Plush Limbs.
  float legRadii[3];
  legRadii[0] = 0.088; legRadii[1] = 0.068; legRadii[2] = 0.056;
  float legIds[4];
  legIds[0] = 0.62; legIds[1] = 0.25; legIds[2] = 0.74; legIds[3] = 0.34;

  for (int li = 0; li < 4; li++) {
    int bi = li * 4;
    float dl = sdTaperedCapsule(p, uLegs[bi], uLegs[bi + 1], legRadii[0], legRadii[1]);
    dl = smin(dl, sdTaperedCapsule(p, uLegs[bi + 1], uLegs[bi + 2], legRadii[1], legRadii[2]), 0.042);
    dl = smin(dl, sdTaperedCapsule(p, uLegs[bi + 2], uLegs[bi + 3], legRadii[2], 0.050), 0.036);
    vec3 pawPt = uLegs[bi + 3] + vec3(f * 0.014, -0.004, 0.0);
    dl = smin(dl, sdEllipsoid(p - pawPt, vec3(0.066, 0.048, 0.062)), 0.035);
    res = opU(res, vec2(dl, legIds[li]));
  }

  // 4. Fluffy Plush 6-Segment Tail (partID = 0.96).
  float dTail = 1e5;
  float tr[6];
  tr[0] = 0.066; tr[1] = 0.078; tr[2] = 0.084; tr[3] = 0.080; tr[4] = 0.070; tr[5] = 0.056;
  for (int ti = 0; ti < 5; ti++) {
    dTail = smin(dTail, sdTaperedCapsule(p, uTail[ti], uTail[ti + 1], tr[ti], tr[ti + 1]), 0.03);
  }
  res = opU(res, vec2(dTail, 0.96));

  return res;
}

vec3 calcNormal(vec3 p) {
  const vec2 e = vec2(0.0035, -0.0035);
  return normalize(
    e.xyy * mapScene(p + e.xyy).x +
    e.yyx * mapScene(p + e.yyx).x +
    e.yxy * mapScene(p + e.yxy).x +
    e.xxx * mapScene(p + e.xxx).x
  );
}

void main() {
  vec2 ndc = v_uv * 2.0 - 1.0;
  vec3 ro = vec3(ndc * 1.6, 2.5);
  vec3 rd = vec3(0.0, 0.0, -1.0);

  // Fast bounding-box cull outside cat envelope.
  if (length(ndc) > 1.05) {
    fragColor = vec4(0.5, 0.5, 1.0, 0.0);
    return;
  }

  float t = 0.5;
  float partID = 0.0;
  bool hit = false;
  for (int i = 0; i < 48; i++) {
    vec3 p = ro + rd * t;
    vec2 h = mapScene(p);
    if (h.x < 0.0028) {
      hit = true;
      partID = h.y;
      break;
    }
    t += h.x;
    if (t > 4.2) break;
  }

  if (!hit) {
    fragColor = vec4(0.5, 0.5, 1.0, 0.0);
    return;
  }

  vec3 pos = ro + rd * t;
  vec3 n = calcNormal(pos);
  float normDepth = clamp((t - 1.0) / 2.8, 0.0, 1.0);
  fragColor = vec4(n.x * 0.5 + 0.5, n.y * 0.5 + 0.5, normDepth, partID);
}`;

// Pass 2: Disney Pre-Color Cleanup Line-Art Contour Extractor
const FS_CONTOUR = `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D uGBuf;
uniform vec2 uTexel;
uniform vec3 uBg;
uniform vec3 uInk;
uniform float uBoiler; // tiny frame-stepped pencil tooth phase when moving

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 unpackN(vec4 g) {
  vec2 xy = g.rg * 2.0 - 1.0;
  float z = sqrt(max(0.0, 1.0 - dot(xy, xy)));
  return normalize(vec3(xy, z));
}

void main() {
  vec4 c = texture(uGBuf, v_uv);
  float centerHit = step(0.05, c.a);

  // Sample 8-neighborhood at ~1.65px for confident Disney cleanup pencil weight.
  vec2 offs[8];
  offs[0] = vec2(-1.65,  0.0); offs[1] = vec2( 1.65,  0.0);
  offs[2] = vec2( 0.0, -1.65); offs[3] = vec2( 0.0,  1.65);
  offs[4] = vec2(-1.22, -1.22); offs[5] = vec2( 1.22, -1.22);
  offs[6] = vec2(-1.22,  1.22); offs[7] = vec2( 1.22,  1.22);

  vec3 nC = unpackN(c);
  float silEdge = 0.0;
  float occEdge = 0.0;
  float creaseEdge = 0.0;

  for (int i = 0; i < 8; i++) {
    vec4 nb = texture(uGBuf, v_uv + offs[i] * uTexel);
    float nbHit = step(0.05, nb.a);

    // 1. Clean outer silhouette boundary drawn on the outside rim + 1px inner border.
    if (nbHit != centerHit) {
      silEdge += (i < 4) ? 0.34 : 0.22;
    }

    if (centerHit > 0.5 && nbHit > 0.5) {
      float dJump = nb.b - c.b;
      float pDiff = abs(nb.a - c.a);
      if (dJump > 0.032 || (pDiff > 0.11 && dJump > -0.008)) {
        occEdge += (i < 4) ? 0.32 : 0.20;
      }
      vec3 nN = unpackN(nb);
      float nd = 1.0 - max(0.0, dot(nC, nN));
      if (nd > 0.36) {
        creaseEdge += smoothstep(0.36, 0.80, nd) * ((i < 4) ? 0.24 : 0.14);
      }
    }
  }

  // Soft pencil-sketch contour blending: less sharp, rounder weighted curves.
  float weightMod = clamp(1.0 - nC.y * 0.22, 0.86, 1.24);
  float sil = smoothstep(0.18, 0.84, silEdge * weightMod);
  float occ = smoothstep(0.22, 0.86, occEdge * weightMod);
  float crease = smoothstep(0.28, 0.90, creaseEdge) * 0.42;

  float shadowGuide = 0.0;
  if (centerHit > 0.5) {
    float ndl = dot(nC, normalize(vec3(-0.45, 0.65, 0.60)));
    float band = 1.0 - smoothstep(0.0, 0.06, abs(ndl - 0.10));
    shadowGuide = band * 0.11;
  }

  float tooth = mix(0.84, 1.0, hash12(floor(gl_FragCoord.xy) + uBoiler * 17.0));
  float inkAmount = clamp(max(sil, occ) + crease * (1.0 - max(sil, occ)) + shadowGuide * (1.0 - max(sil, occ)), 0.0, 1.0);
  inkAmount *= mix(1.0, tooth, 0.24) * 0.90;

  if (centerHit < 0.5 && inkAmount < 0.03) {
    fragColor = vec4(0.0);
    return;
  }

  float outAlpha = max(centerHit, inkAmount);
  vec3 col = mix(uBg, uInk, clamp(inkAmount / max(outAlpha, 1e-4), 0.0, 1.0));
  fragColor = vec4(col, outAlpha);
}`;

function compileShader(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
    throw new Error('Shader compile failed: ' + gl.getShaderInfoLog(s));
  }
  return s;
}

function linkProgram(gl, vsSrc, fsSrc) {
  const p = gl.createProgram();
  gl.attachShader(p, compileShader(gl, gl.VERTEX_SHADER, vsSrc));
  gl.attachShader(p, compileShader(gl, gl.FRAGMENT_SHADER, fsSrc));
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    throw new Error('Program link failed: ' + gl.getProgramInfoLog(p));
  }
  return p;
}

function hexToRgb01(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

// 3D-Projected Disney Facial & Whisker Cleanup Ink Overlay onto 256x256 cel.
function drawDisneyFaceOverlay(ctx, cat, rig, pal) {
  const { headPos, headMat } = rig;
  const f = rig.facing;
  const pose = cat.pose || 'sit';
  const sleepy = pose === 'nap' || pose === 'pet' || pose === 'groom' || pose === 'eat' || (cat.blink || 0) > 0;
  const wide = pose === 'startled' || pose === 'stalk' || pose === 'wiggle' || pose === 'pounce' || pose === 'hop';

  const projLocal = (lx, ly, lz) => {
    const wp = xformHead(headPos, headMat, lx, ly, lz);
    const n = xformVec(headMat, lx, ly, lz);
    return { pt: projectCel(wp), z: wp[2], nz: n[2] };
  };

  ctx.save();
  ctx.strokeStyle = pal.ink;
  ctx.fillStyle = pal.ink;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  // Forward head axis to check eye & nose visibility cleanly on extreme profile turns.
  const fwd = xformVec(headMat, 0, 0, 1);
  const rightVec = xformVec(headMat, 1, 0, 0);

  // 1. Expressive Disney Almond Eyes (far eye foreshortens cleanly and culls if hidden).
  for (const side of [-1, 1]) {
    const normSide = norm3(xformVec(headMat, side * 0.38, 0.08, 0.92));
    if (normSide[2] < 0.08) continue;

    const eOuter = projLocal(side * 0.155, 0.048, 0.225).pt;
    const eInner = projLocal(side * 0.058, 0.028, 0.265).pt;
    const eTop = projLocal(side * 0.106, 0.088, 0.252).pt;
    const eBot = projLocal(side * 0.106, 0.012, 0.252).pt;
    const irisPt = projLocal(
      side * 0.104 + (cat.lookX || 0) * rightVec[0] * 0.016,
      0.046 - (cat.lookY || 0) * 0.014,
      0.260
    ).pt;

    if (sleepy) {
      const mid = lerp3([eInner[0], eInner[1], 0], [eOuter[0], eOuter[1], 0], 0.5);
      ctx.lineWidth = 1.9;
      ctx.beginPath();
      ctx.moveTo(eInner[0], eInner[1] + 1);
      ctx.quadraticCurveTo(mid[0], mid[1] + 3.8, eOuter[0], eOuter[1] + 0.5);
      ctx.stroke();
    } else {
      const foreshorten = clamp(normSide[2], 0.35, 1.0);
      ctx.lineWidth = 2.05;
      ctx.beginPath();
      ctx.moveTo(eInner[0], eInner[1]);
      ctx.quadraticCurveTo(eTop[0], eTop[1] - (wide ? 1.2 : 0), eOuter[0], eOuter[1] - 0.5);
      ctx.stroke();

      ctx.save();
      ctx.globalAlpha *= 0.48;
      ctx.lineWidth = 1.0;
      ctx.beginPath();
      ctx.moveTo(lerp(eInner[0], eOuter[0], 0.22), lerp(eInner[1], eBot[1], 0.8));
      ctx.quadraticCurveTo(eBot[0], eBot[1] + 1.0, lerp(eInner[0], eOuter[0], 0.78), lerp(eOuter[1], eBot[1], 0.8));
      ctx.stroke();
      ctx.restore();

      const rx = (wide ? 4.2 : 3.8) * foreshorten;
      const ry = wide ? 4.7 : 4.2;
      ctx.beginPath();
      ctx.ellipse(irisPt[0], irisPt[1], rx, ry, 0, 0, Math.PI * 2);
      ctx.fill();

      ctx.fillStyle = pal.glint;
      ctx.beginPath();
      ctx.arc(irisPt[0] - rx * 0.32, irisPt[1] - ry * 0.30, 1.35, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = pal.ink;

      const bIn = projLocal(side * 0.072, 0.122, 0.242).pt;
      const bOut = projLocal(side * 0.128, 0.130, 0.215).pt;
      ctx.save();
      ctx.globalAlpha *= 0.48;
      ctx.lineWidth = 1.05;
      ctx.beginPath();
      ctx.moveTo(bIn[0], bIn[1]);
      ctx.quadraticCurveTo((bIn[0] + bOut[0]) * 0.5, (bIn[1] + bOut[1]) * 0.5 - 1.1, bOut[0], bOut[1]);
      ctx.stroke();
      ctx.restore();
    }
  }

  // 2. Soft Tiny Rounded Nose & Delicate Muzzle Curve.
  if (fwd[2] > -0.15) {
    const nC = projLocal(0.0, -0.048, 0.312).pt;
    ctx.beginPath();
    ctx.ellipse(nC[0], nC[1], 2.1, 1.45, 0, 0, Math.PI * 2);
    ctx.fill();

    const mC = projLocal(0, -0.076, 0.305).pt;
    const mL = projLocal(-0.045, -0.070, 0.285).pt;
    const mR = projLocal(0.045, -0.070, 0.285).pt;
    ctx.save();
    ctx.globalAlpha *= 0.78;
    ctx.lineWidth = 1.15;
    ctx.beginPath();
    ctx.moveTo(nC[0], nC[1] + 1.2);
    ctx.lineTo(mC[0], mC[1]);
    ctx.moveTo(mL[0], mL[1]);
    ctx.quadraticCurveTo(lerp(mL[0], mC[0], 0.5), mC[1] + 2.1, mC[0], mC[1]);
    ctx.quadraticCurveTo(lerp(mR[0], mC[0], 0.5), mC[1] + 2.1, mR[0], mR[1]);
    ctx.stroke();
    ctx.restore();
  }

  // 3. Soft Foreshortened Whiskers.
  for (const side of [-1, 1]) {
    if (norm3(xformVec(headMat, side * 0.6, -0.1, 0.8))[2] < -0.1) continue;
    const wRoots = [
      [side * 0.09, -0.055, 0.265],
      [side * 0.095, -0.070, 0.258],
      [side * 0.085, -0.084, 0.248],
    ];
    const wTips = [
      [side * 0.34, -0.032, 0.20],
      [side * 0.36, -0.080, 0.18],
      [side * 0.32, -0.125, 0.17],
    ];
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.lineWidth = 0.95;
    for (let i = 0; i < 3; i++) {
      const a = projLocal(...wRoots[i]).pt;
      const b = projLocal(...wTips[i]).pt;
      const ctrl = [(a[0] + b[0]) * 0.5, lerp(a[1], b[1], 0.38) - 1.4];
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.quadraticCurveTo(ctrl[0], ctrl[1], b[0], b[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 4. Subtle Disney Inner-Ear Fur Flicks + Personality Marks (Miso collar dot / Biscuit tabby forehead M).
  for (const side of [-1, 1]) {
    const tuftA = projLocal(side * 0.145, 0.21, 0.04).pt;
    const tuftB = projLocal(side * 0.105, 0.25, 0.05).pt;
    ctx.save();
    ctx.globalAlpha *= 0.62;
    ctx.lineWidth = 1.1;
    ctx.beginPath();
    ctx.moveTo(tuftA[0], tuftA[1]);
    ctx.quadraticCurveTo(lerp(tuftA[0], tuftB[0], 0.5), tuftA[1] - 1.5, tuftB[0], tuftB[1]);
    ctx.stroke();
    ctx.restore();
  }

  if (cat.tabby && fwd[2] > 0.1) {
    // Biscuit's subtle 3-stroke Disney tabby forehead mark.
    ctx.save();
    ctx.globalAlpha *= 0.65;
    ctx.lineWidth = 1.25;
    for (const tx of [-0.036, 0.0, 0.036]) {
      const a = projLocal(tx, 0.165, 0.165).pt;
      const b = projLocal(tx * 1.15, 0.215, 0.115).pt;
      ctx.beginPath();
      ctx.moveTo(a[0], a[1]);
      ctx.lineTo(b[0], b[1]);
      ctx.stroke();
    }
    ctx.restore();
  }

  if (cat.collarDot && pose !== 'nap') {
    const col = projLocal(0, -0.17, 0.13).pt;
    ctx.fillStyle = pal.bg;
    ctx.lineWidth = 1.45;
    ctx.beginPath();
    ctx.arc(col[0], col[1], 2.7, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  // Subtle silhouette line hint for far cheek when head turns in strong profile (`|rightVec.z|` high).
  void rightVec;
  ctx.restore();
}

export function createCatRenderer() {
  // Per-cat cached 256x256 cel canvases to avoid redundant GPU shader runs when animation frame holds.
  const cels = new Map();

  let gl = null;
  let glCanvas = null;
  let gBufFBO = null, gBufTex = null;
  let progG = null, progC = null, vao = null;
  let locG = null, locC = null;

  function initGL() {
    if (typeof document === 'undefined' || !document.createElement) return false;
    glCanvas = document.createElement('canvas');
    glCanvas.width = glCanvas.height = CEL_SIZE;
    const context = glCanvas.getContext('webgl2', {
      alpha: true,
      premultipliedAlpha: false,
      antialias: false,
      preserveDrawingBuffer: true,
    });
    if (!context) return false;
    gl = context;

    try {
      progG = linkProgram(gl, VS_QUAD, FS_GBUFFER);
      progC = linkProgram(gl, VS_QUAD, FS_CONTOUR);
    } catch (e) {
      gl = null;
      return false;
    }

    // Fullscreen triangle-strip quad VAO.
    vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    // G-Buffer RGBA8 texture with NEAREST filtering (never bilinearly blend depth/partID taps!).
    gBufTex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, gBufTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, CEL_SIZE, CEL_SIZE, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    gBufFBO = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, gBufFBO);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, gBufTex, 0);

    locG = {
      spine: gl.getUniformLocation(progG, 'uSpine'),
      legs: gl.getUniformLocation(progG, 'uLegs'),
      tail: gl.getUniformLocation(progG, 'uTail'),
      headPos: gl.getUniformLocation(progG, 'uHeadPos'),
      headMat: gl.getUniformLocation(progG, 'uHeadMat'),
      meta: gl.getUniformLocation(progG, 'uMeta'),
    };
    locC = {
      gBuf: gl.getUniformLocation(progC, 'uGBuf'),
      texel: gl.getUniformLocation(progC, 'uTexel'),
      bg: gl.getUniformLocation(progC, 'uBg'),
      ink: gl.getUniformLocation(progC, 'uInk'),
      boiler: gl.getUniformLocation(progC, 'uBoiler'),
    };
    return true;
  }

  const hasGL = initGL();
  const spineFlat = new Float32Array(15);
  const legsFlat = new Float32Array(48);
  const tailFlat = new Float32Array(18);

  function fillFlat(dst, arr) {
    for (let i = 0; i < arr.length; i++) {
      dst[i * 3] = arr[i][0];
      dst[i * 3 + 1] = arr[i][1];
      dst[i * 3 + 2] = arr[i][2];
    }
  }

  function renderRigToGL(rig, pal, steppedFrame) {
    fillFlat(spineFlat, rig.spine);
    fillFlat(legsFlat, rig.legs);
    fillFlat(tailFlat, rig.tail);

    gl.bindVertexArray(vao);
    gl.viewport(0, 0, CEL_SIZE, CEL_SIZE);

    // Pass 1 -> G-Buffer FBO
    gl.bindFramebuffer(gl.FRAMEBUFFER, gBufFBO);
    gl.useProgram(progG);
    gl.uniform3fv(locG.spine, spineFlat);
    gl.uniform3fv(locG.legs, legsFlat);
    gl.uniform3fv(locG.tail, tailFlat);
    gl.uniform3f(locG.headPos, rig.headPos[0], rig.headPos[1], rig.headPos[2]);
    gl.uniformMatrix3fv(locG.headMat, false, rig.headMat);
    gl.uniform4f(locG.meta, rig.earPin, rig.squashY, rig.facing, steppedFrame);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);

    // Pass 2 -> Contours onto glCanvas
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.useProgram(progC);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, gBufTex);
    gl.uniform1i(locC.gBuf, 0);
    gl.uniform2f(locC.texel, 1 / CEL_SIZE, 1 / CEL_SIZE);
    const bgRgb = hexToRgb01(pal.bg), inkRgb = hexToRgb01(pal.ink);
    gl.uniform3f(locC.bg, bgRgb[0], bgRgb[1], bgRgb[2]);
    gl.uniform3f(locC.ink, inkRgb[0], inkRgb[1], inkRgb[2]);
    gl.uniform1f(locC.boiler, (steppedFrame % 3));
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  // Lightweight 2D Canvas fallback (also keeps headless non-WebGL tests deterministic).
  function renderFallback2D(ctx, cat, rig, pal) {
    const pSpine = rig.spine.map(projectCel);
    ctx.save();
    ctx.strokeStyle = pal.ink;
    ctx.fillStyle = pal.bg;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.lineWidth = 2.4;

    // Draw tail
    const pTail = rig.tail.map(projectCel);
    ctx.beginPath();
    ctx.moveTo(pTail[0][0], pTail[0][1]);
    for (let i = 1; i < pTail.length; i++) ctx.lineTo(pTail[i][0], pTail[i][1]);
    ctx.stroke();

    // Draw legs
    for (let l = 0; l < 4; l++) {
      const lp = rig.legs.slice(l * 4, l * 4 + 4).map(projectCel);
      ctx.beginPath();
      ctx.moveTo(lp[0][0], lp[0][1]);
      for (let j = 1; j < 4; j++) ctx.lineTo(lp[j][0], lp[j][1]);
      ctx.stroke();
    }

    // Draw torso curve
    ctx.beginPath();
    ctx.moveTo(pSpine[0][0], pSpine[0][1]);
    for (let i = 1; i < pSpine.length; i++) ctx.lineTo(pSpine[i][0], pSpine[i][1]);
    ctx.lineWidth = 14;
    ctx.stroke();
    ctx.restore();
    drawDisneyFaceOverlay(ctx, cat, rig, pal);
  }

  return {
    drawCat(mainCtx, cat, pal, t, themeKey) {
      // Stepped discrete 14 FPS ("on twos") cel refresh key.
      const steppedFrame = cat.animFrame !== undefined ? cat.animFrame : Math.floor(t * 14);
      const steppedTime = steppedFrame / 14;
      const drawSize = 164 * (cat.scale || 1.0);

      // Headless / stub-canvas fast path (e.g. jsc test runner without document.createElement).
      if (!hasGL && (typeof document === 'undefined' || !document.createElement)) {
        const rig = evaluateCatRig(cat, steppedTime);
        const hCel = projectCel(rig.headPos);
        mainCtx.save();
        mainCtx.translate(cat.x, cat.y);
        mainCtx.scale(cat.dir >= 0 ? 1 : -1, 1);
        mainCtx.save();
        const tagY = (cat.pose === 'hop' || cat.pose === 'pounce') ? -46
          : cat.pose === 'eat' ? -34
          : cat.pose === 'scratch' ? -30
          : Math.round((hCel[1] - 188) * 0.65);
        mainCtx.translate(0, tagY);
        mainCtx.restore();
        mainCtx.restore();
        return;
      }

      let entry = cels.get(cat.id);
      if (!entry) {
        const cCanvas = document.createElement('canvas');
        cCanvas.width = cCanvas.height = CEL_SIZE;
        entry = { canvas: cCanvas, ctx: cCanvas.getContext('2d'), lastFrame: -1, lastTheme: '' };
        cels.set(cat.id, entry);
      }

      const poseKey = `${steppedFrame}:${cat.pose}:${cat.dir}:${(cat.blink || 0) > 0 ? 1 : 0}:${themeKey}`;
      if (entry.lastKey !== poseKey) {
        entry.lastKey = poseKey;
        const rig = evaluateCatRig(cat, steppedTime);
        entry.ctx.clearRect(0, 0, CEL_SIZE, CEL_SIZE);
        if (hasGL) {
          renderRigToGL(rig, pal, steppedFrame);
          entry.ctx.drawImage(glCanvas, 0, 0, CEL_SIZE, CEL_SIZE);
          drawDisneyFaceOverlay(entry.ctx, cat, rig, pal);
        } else {
          renderFallback2D(entry.ctx, cat, rig, pal);
        }
      }

      // Ground plane y = -0.74 in world space sits at cel y = 128 + 0.74 * 80 = 187.2 px (0.731 * CEL_SIZE).
      // Align ground contact cleanly to cat.y + 12 (feet baseline).
      const footYRatio = 187.2 / CEL_SIZE;
      mainCtx.drawImage(
        entry.canvas,
        cat.x - drawSize * 0.5,
        (cat.y + 12 * (cat.scale || 1)) - drawSize * footYRatio,
        drawSize,
        drawSize
      );
    },
  };
}
