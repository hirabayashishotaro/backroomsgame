/**
 * 雲踏みの猿王: our own picture of the Monkey King of the old legend - a
 * golden fillet, two long plumes that trail after every move, a tiger skin
 * round the waist, crimson lacquer armour, boots that tread on clouds, and
 * the staff that grows as long as he likes. Hands and feet are solved from
 * where they should be (bossGunner.ts, `reach`); the staff leads the hands.
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { reach } from './bossGunner';
import { lathe, mix, noise, Sculpt, sphere, V } from './bossSculpt';

type Pose = Record<string, number>;
type P3 = [number, number, number];

const FUR = 0x6a4222;
const SKIN = 0xa8603c;
const RED = 0x701511;
const GOLD = 0xc88e34;
const DARK = 0x2a1512;
const FIRE = 0xffc850;

const [THIGH, SHIN, UPPER, FORE] = [0.47, 0.44, 0.31, 0.3];
const HIP = 0.95;
const MIDDLE = 1.02;
const SHOULDER = V(0.26, 0.47, 0);
/** Half the length of the staff at rest. */
export const HALF = 1.05;
const PLUME = 11;
const TAIL = 9;

/**
 * hip, bx, by, l*, r*, tilt, turn, spin: as for the soldier (bossGunner.ts).
 * The staff: s* = where it is held (offset from the chest), az / el = where its
 * tip points (az + = to his left, el + = up), off = how far ahead of the hands
 * its middle is, add = longer by this, long = grown to the length the technique
 * asks for (`stretch`), hot / red = it shines, bare = he has let go of it,
 * wheel / orbit = it spins before him / overhead. free + h* = his left hand is
 * elsewhere, k* = his right hand once he has let go. gold = body of gold.
 */
export const SAGE_POSES: Record<string, Pose> = {
  // Strolls with the staff trailing low behind him.
  rest: { hip: 0.05, bx: 0.08, sx: 0.36, sy: -0.24, sz: 0.36, az: -2.75, el: -0.2, off: 0.3, free: 1, hx: -0.4, hy: 0.9, hz: -0.08, lz: -0.06, rz: 0.08 },
  guard: { hip: 0.2, bx: 0.16, az: 0.5, el: 0.4, lz: -0.26, rz: 0.3, lx: -0.06, rx: 0.08 },
  windR: { hip: 0.24, bx: 0.14, by: -0.85, sx: 0.28, sy: 0.08, sz: 0.24, az: -2.2, el: 0.12, off: 0.3, lz: -0.24, rz: 0.32, lx: -0.08, rx: 0.12 },
  cutL: { hip: 0.26, bx: 0.26, by: 0.85, sx: -0.26, sy: 0.0, sz: 0.06, az: 1.95, el: -0.06, off: 0.45, add: 0.5, lz: 0.1, rz: -0.36, lx: -0.1, rx: 0.06 },
  windL: { hip: 0.24, bx: 0.14, by: 0.85, sx: -0.28, sy: 0.08, sz: 0.24, az: 2.2, el: 0.12, off: 0.3, lz: 0.3, rz: -0.26, lx: -0.12, rx: 0.08 },
  cutR: { hip: 0.26, bx: 0.26, by: -0.85, sx: 0.26, sy: 0.0, sz: 0.06, az: -1.95, el: -0.06, off: 0.45, add: 0.5, lz: -0.36, rz: 0.1, lx: -0.06, rx: 0.1 },
  lift: { hip: 0.08, bx: -0.2, sy: 0.72, sz: 0.3, el: 2.35, off: 0.35, lz: -0.3, rz: 0.3, 'head.x': 0.05 },
  smash: { hip: 0.4, bx: 0.62, sy: -0.02, sz: -0.24, el: -0.2, off: 0.55, add: 0.6, lz: -0.42, rz: 0.4, lx: -0.08, rx: 0.1, 'head.x': 0.2 },
  // The long thrust: drawn back to the hip, then all of it goes forward.
  draw: { hip: 0.34, bx: 0.02, by: -0.95, sx: 0.24, sy: 0.02, sz: 0.4, off: 0.05, hot: 0.5, red: 0.6, lz: -0.4, rz: 0.42, lx: -0.05, rx: 0.12 },
  lunge: { hip: 0.42, bx: 0.3, by: 0.55, sx: 0.0, sy: -0.16, sz: -0.22, off: 0.7, long: 1, hot: 1, red: 1, lz: -0.62, rz: 0.6, lx: -0.02, rx: 0.08, 'head.x': 0.1 },
  // The staff at its greatest length, held low.
  span: { hip: 0.42, bx: 0.36, sy: -0.24, sz: -0.12, el: -0.02, off: 0.7, long: 1, hot: 1, lz: -0.3, rz: 0.3, lx: -0.3, rx: 0.3, 'head.x': 0.2 },
  heaven: { hip: -0.01, bx: -0.12, sx: 0.26, sy: 0.82, sz: 0.3, el: 1.57, off: 0.3, hot: 1, free: 1, hx: -0.42, hy: 1.0, hz: 0.06, 'head.x': 0.35, lx: -0.05, rx: 0.05 },
  twirl: { hip: 0.12, bx: -0.05, sx: 0.12, sy: 0.88, sz: 0.28, orbit: 1, hot: 1, free: 1, hx: -0.5, hy: 1.25, hz: -0.15, 'head.x': 0.15, lz: -0.2, rz: 0.24 },
  wheel: { hip: 0.16, bx: 0.1, sx: 0.06, sy: 0.06, sz: -0.12, wheel: 1, hot: 1, gold: 1, free: 1, hx: -0.44, hy: 1.1, hz: 0.12, lz: -0.2, rz: 0.24 },
  // Low, the staff far behind, red heat gathering in it.
  charge: { hip: 0.46, bx: 0.42, by: -0.8, sx: 0.4, sy: -0.02, sz: 0.44, az: -2.5, el: 0.15, off: 0.35, red: 1, hot: 1, free: 1, hx: -0.24, hy: 1.05, hz: -0.42, lz: -0.5, rz: 0.5, lx: -0.05, rx: 0.12, 'head.x': 0.05 },
  flash: { hip: 0.42, bx: 0.36, by: 0.95, sx: -0.26, sy: 0.05, sz: -0.02, az: 2.0, el: 0.1, off: 0.6, add: 1.3, red: 1, hot: 1, lz: 0.5, rz: -0.6, lx: -0.06, rx: 0.06, 'head.x': 0.1 },
  flip: { turn: 1, hip: 0.08, bx: 0.6, sy: -0.18, sz: -0.04, az: 1.57, ly: 0.5, ry: 0.46, lz: -0.28, rz: -0.2, lx: -0.08, rx: 0.08 },
  soar: { turn: 1, hip: -0.02, bx: -0.15, sx: 0.12, sy: 0.85, sz: 0.24, el: 1.57, off: 0.3, hot: 1, ly: 0.04, ry: 0.34, lz: 0.05, rz: -0.1, 'head.x': 0.3 },
  plunge: { turn: 1, hip: 0.0, bx: -0.05, sy: 0.7, sz: 0.36, el: 2.3, off: 0.4, add: 0.4, hot: 1, red: 0.3, ly: 0.42, ry: 0.3, lz: 0.12, rz: -0.22, lx: -0.1, rx: 0.1, 'head.x': -0.1 },
  land: { hip: 0.56, bx: 0.66, sx: 0.46, sy: 0.32, sz: 0.4, az: -2.5, el: 0.45, off: 0.2, free: 1, hx: -0.24, hy: 0.62, hz: -0.52, lx: -0.2, rx: 0.2, lz: -0.3, rz: 0.36, 'head.x': 0.35 },
  crouch: { hip: 0.48, bx: 0.6, sx: 0.36, sy: 0.0, sz: 0.36, az: -2.6, el: 0.2, off: 0.2, free: 1, hx: -0.4, hy: 1.2, hz: 0.24, lx: -0.16, rx: 0.16, lz: -0.1, rz: 0.14, 'head.x': 0.25 },
  // Squatting on top of the staff, one hand shading his eyes.
  atop: { hip: 0.54, bx: 0.3, bare: 1, free: 1, hx: -0.06, hy: 1.7, hz: -0.42, kx: 0.34, ky: 1.12, kz: -0.36, lx: 0.02, rx: -0.02, lz: -0.02, rz: -0.02, 'head.x': 0.3 },
  // Staff planted beside him, a tuft of hair blown from the palm.
  pluck: { hip: 0.04, sx: 0.46, sy: 0.0, sz: 0.2, el: 1.57, free: 1, hx: -0.05, hy: 1.56, hz: -0.36, 'head.x': 0.1, lz: -0.1, rz: 0.12 },
  planted: { hip: 0.08, bx: -0.04, sy: 0.0, sz: -0.06, el: 1.57, gold: 1, hot: 1, lx: -0.12, rx: 0.12, 'head.x': -0.08 },
  burst: { hip: 0.16, bx: -0.22, sx: 0.5, sy: 0.4, sz: 0.36, az: -1.1, el: 0.9, gold: 1, hot: 1, free: 1, hx: -0.62, hy: 1.62, hz: 0.04, lx: -0.2, rx: 0.2, 'head.x': 0.4 },
  point: { hip: 0.12, bx: 0.1, by: -0.6, sx: 0.12, sy: 0.24, sz: -0.24, off: 0.7, free: 1, hx: -0.4, hy: 1.0, hz: 0.24, lz: -0.2, rz: 0.24, rx: 0.06 },
  dodgeR: { hip: 0.34, tilt: -0.4, bx: 0.3, sx: 0.2, sy: -0.02, sz: 0.24, az: -2.2, el: 0.2, lx: -0.3, rx: 0.32 },
  dodgeL: { hip: 0.34, tilt: 0.4, bx: 0.3, sx: 0.2, sy: -0.02, sz: 0.24, az: -2.2, el: 0.2, lx: -0.32, rx: 0.3 },
  duck: { hip: 0.58, bx: 0.85, sx: 0.36, sy: 0.2, sz: 0.36, az: -2.6, el: 0.3, free: 1, hx: -0.3, hy: 0.8, hz: -0.3, lx: -0.2, rx: 0.2, 'head.x': 0.5 },
  roar: { hip: 0.12, bx: -0.24, sx: 0.5, sy: 0.3, sz: 0.36, az: -1.2, el: 0.8, hot: 1, free: 1, hx: -0.6, hy: 1.55, hz: 0.0, lx: -0.16, rx: 0.16, 'head.x': 0.45 },
};

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const torus = (r: number, t: number, n = 24, a = 6, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, a, n, arc);

const lacquer = (x: number, y: number, z: number) => mix(RED, 0x3c0c0c, 0.7 * noise(x * 0.5, y * 0.5, z * 0.5, 71));
const metal = (x: number, y: number, z: number) => mix(GOLD, 0x8a5418, 0.75 * noise(x, y, z, 72));
const fur = (x: number, y: number, z: number) => mix(FUR, noise(x, y, z, 73) > 0.6 ? 0xa06c38 : 0x3a2010, 0.6 * noise(x, y, z, 74));
/** Black stripes on orange, pale below. */
const tiger = (x: number, y: number, z: number) => {
  const a = Math.atan2(x, -z);
  const w = Math.sin(a * 13 + Math.sin(y * 24 + a * 3) * 1.3);
  return w > 0.45 ? 0x1c120c : mix(0xd88a34, 0xf0d8a8, Math.max(0, -y * 2.4 - 0.1));
};

/** A curl of cloud, its middle at `at`, lying on a surface that looks along -Z. */
function curl(s: Sculpt, at: P3, r: number, side: number, c: number | typeof metal = metal): void {
  const pts: P3[] = [];
  for (let i = 0; i <= 16; i++) {
    const a = (i / 16) * Math.PI * 3.2;
    const q = r * (0.15 + 0.85 * (i / 16));
    pts.push([at[0] + side * Math.cos(a) * q, at[1] + Math.sin(a) * q, at[2] + Math.abs(at[0] + side * Math.cos(a) * q) * 0.25]);
  }
  s.tube(pts, r * 0.11, c, 26, 5);
}

/** A sheet of overlapping round scales, hanging from y = 0; its lower edge is a row of them. */
function scales(s: Sculpt, w0: number, w1: number, h: number, bow: number, rows: number, trim: number): void {
  for (let i = 0; i < rows; i++) {
    const v = (i + 0.5) / rows;
    const w = w0 + (w1 - w0) * v;
    const n = Math.max(3, Math.round(w / 0.05));
    for (let k = 0; k < n; k++) {
      const u = (k + (i % 2 ? 0.5 : 0.25)) / n - 0.375 / n - 0.5 + 0.25 / n;
      const x = u * w;
      const last = i === rows - 1;
      s.add(cyl(0.034, 0.034, 0.012, 9), last ? metal : (i + k) % 5 === 0 ? 0xa8702a : mix(RED, 0x4a1010, hash01(75, i, k)), [x, -v * h, -bow * (1 - 4 * u * u) - 0.012 * (rows - i) * 0.3], [Math.PI / 2 - 0.22, 0, u * -0.7], [1, 1, 1.25]);
    }
  }
  for (const q of [-1, 1]) s.limb([(q * w0) / 2, 0, 0], [(q * w1) / 2, -h, 0], 0.012, 0.012, trim, 5);
}

/** The staff, along +Y; its three parts are moved apart as it grows. */
function staff(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'staff';
  const wood = (x: number, y: number, z: number) => mix(0x2c1410, 0x120808, noise(x, y * 0.3, z, 76));
  g.add(new Sculpt(0.7).add(new THREE.CylinderGeometry(0.03, 0.03, 1, 12, 8), wood).joint('shaft'));
  for (const [n, q] of [['tip', 1], ['butt', -1]] as const) {
    const e = new Sculpt(0.78).add(cyl(0.042, 0.042, 0.42, 16), (x, y, z) => (Math.sin(y * 70 + Math.atan2(x, z) * 2) > 0.35 ? 0xf4cc5c : 0x9a6418), [0, -q * 0.21, 0]);
    for (const y of [0.0, 0.1, 0.32, 0.43]) e.add(torus(0.044, 0.011, 18).rotateX(Math.PI / 2), 0xf8d878, [0, -q * y, 0]);
    e.add(sphere(0.043, 14, 8), 0xf8d878, [0, 0, 0], [0, 0, 0], [1, 0.6, 1]).add(torus(0.036, 0.008, 14).rotateX(Math.PI / 2), 0xd83a2a, [0, -q * 0.52, 0]);
    g.add(e.joint(n));
  }
  for (const [n, c, r] of [['hotG', FIRE, 0.054], ['redG', 0xff3a18, 0.076]] as const) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 14, 1), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.38, depthWrite: false, blending: THREE.AdditiveBlending }));
    m.name = n;
    g.add(m);
  }
  return g;
}

export function buildSage(): THREE.Group {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  rig.position.y = MIDDLE;
  root.add(rig);
  const inner = new THREE.Group();
  inner.name = 'inner';
  inner.position.y = -MIDDLE;
  rig.add(inner);

  // Trunk: lacquer cuirass with a sun mirror, curls of cloud, a jade buckle, the tiger skin.
  const t = new Sculpt(0.5)
    .add(sphere(1, 18, 12), DARK, [0, 0.0, 0], [0, 0, 0], [0.19, 0.15, 0.15])
    .add(cyl(0.225, 0.17, 0.3, 24), lacquer, [0, 0.2, 0], [0, 0, 0], [1, 1, 0.76])
    .add(sphere(1, 26, 18), lacquer, [0, 0.38, 0], [0, 0, 0], [0.265, 0.17, 0.185])
    .add(torus(0.105, 0.028, 26).rotateX(Math.PI / 2), metal, [0, 0.52, 0], [0.12, 0, 0], [1.1, 1, 1])
    .add(cyl(0.08, 0.1, 0.12), fur, [0, 0.53, 0]);
  for (const y of [0.09, 0.155, 0.22]) t.add(torus(0.19 + (y - 0.09) * 0.17, 0.009, 30, 5).rotateX(Math.PI / 2), metal, [0, y, 0], [0, 0, 0], [1, 1, 0.77]);
  // The mirror: a sun with twelve rays.
  t.add(cyl(0.078, 0.078, 0.02, 28), 0xb8893c, [0, 0.37, -0.19], [Math.PI / 2 - 0.08, 0, 0]).add(torus(0.085, 0.013, 28), metal, [0, 0.37, -0.196], [-0.08, 0, 0]).add(torus(0.056, 0.007, 26), 0xffe09a, [0, 0.37, -0.2], [-0.08, 0, 0]).add(sphere(1, 16, 10), 0xffe9b0, [0, 0.37, -0.197], [0, 0, 0], [0.03, 0.03, 0.014]);
  for (let i = 0; i < 8; i++) t.add(sphere(0.007, 6, 5), 0xffe09a, [Math.cos(i * 0.785) * 0.042, 0.37 + Math.sin(i * 0.785) * 0.042, -0.2]);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    t.add(new THREE.ConeGeometry(0.014, 0.05, 4), metal, [Math.cos(a) * 0.118, 0.37 + Math.sin(a) * 0.118, -0.185 + Math.abs(Math.cos(a)) * 0.012], [0, 0, a - Math.PI / 2]);
  }
  for (const s of [-1, 1]) {
    curl(t, [s * 0.175, 0.4, -0.186], 0.05, s);
    curl(t, [s * 0.12, 0.245, -0.18], 0.034, -s);
    t.limb([s * 0.15, 0.53, -0.08], [s * 0.19, 0.44, -0.15], 0.022, 0.018, 0x1e0c0a, 6).limb([s * 0.15, 0.53, 0.06], [s * 0.18, 0.4, 0.16], 0.022, 0.018, 0x1e0c0a, 6);
  }
  t.add(cyl(0.196, 0.2, 0.075, 28), 0x20100c, [0, 0.03, 0], [0, 0, 0], [1, 1, 0.82]).add(sphere(1, 16, 10), 0x3aa078, [0, 0.03, -0.172], [0, 0, 0], [0.042, 0.042, 0.02]).add(torus(0.05, 0.012, 22), metal, [0, 0.03, -0.172]);
  for (let i = 0; i < 14; i++) {
    const a = ((i + 0.5) / 14) * Math.PI * 2;
    if (Math.abs(Math.sin(a)) > 0.3 || Math.cos(a) < 0) t.add(sphere(0.014, 8, 6), metal, [Math.sin(a) * 0.2, 0.03, -Math.cos(a) * 0.165]);
  }
  const body = t.joint('body', [0, HIP, 0]);
  inner.add(body);
  body.add(new Sculpt(0.62).add(lathe([[0.19, 0.0], [0.23, -0.1], [0.285, -0.26]], 64), tiger, [0, 0, 0], [0, 0, 0], [1, 1, 0.82]).joint('kilt', [0, 0.0, 0]));
  // Tassets of scales: before each thigh, beside it, and behind.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const a = new Sculpt(0.6);
    scales(a, 0.17, 0.25, 0.46, 0.03, 8, 0xb87c2c);
    const f = a.joint('ta' + n, [s * 0.11, -0.03, -0.175]);
    body.add(f);
    const q = new Sculpt(0.6);
    scales(q, 0.2, 0.3, 0.42, 0.04, 7, 0xb87c2c);
    const side = q.joint('ts' + n, [s * 0.215, -0.02, 0.02]);
    side.rotation.set(0, s * -1.45, 0, 'YXZ');
    body.add(side);
  }
  const back = new Sculpt(0.6);
  scales(back, 0.28, 0.42, 0.48, 0.03, 8, 0xb87c2c);
  const bk = back.joint('tb', [0, -0.02, 0.18]);
  bk.rotation.set(0, Math.PI, 0, 'YXZ');
  body.add(bk);
  // The tiger's hide: a long flap in front, over the scales.
  const flap = new THREE.PlaneGeometry(1, 1, 14, 34);
  const fp = flap.getAttribute('position');
  for (let i = 0; i < fp.count; i++) {
    const [u, w] = [0.5 - fp.getY(i), fp.getX(i)];
    // (Ragged below, drawn to a point.)
    fp.setXYZ(i, w * (0.2 - 0.05 * u), -u * (0.5 - Math.abs(w) * 0.26 + 0.02 * Math.sin(w * 40)), -0.03 * (1 - 4 * w * w));
  }
  flap.computeVertexNormals();
  body.add(new Sculpt(0.66).add(flap, (x, y) => {
    const a = Math.abs(x);
    return y > -0.02 ? 0x20100c : a > 0.082 + y * 0.03 ? 0xf0dcb0 : Math.sin(y * 78 + a * 26 + 0.8 * Math.sin(x * 40)) > 0.5 && a > 0.012 ? 0x1c120c : mix(0xe0913a, 0xb8641e, a * 6);
  }).joint('flap', [0, 0.0, -0.2]));
  // A sash with two long ends, streaming behind.
  const sash = new Sculpt(0.66);
  for (const s of [-1, 1]) {
    const g = new THREE.PlaneGeometry(1, 1, 3, 22);
    const q = g.getAttribute('position');
    for (let i = 0; i < q.count; i++) {
      const u = 0.5 - q.getY(i);
      q.setXYZ(i, s * (0.04 + u * 0.2) + q.getX(i) * (0.085 - 0.02 * u) * (u > 0.97 ? 0.4 : 1), -u * 0.92, 0.02 + 0.04 * Math.sin(u * 8 + s) * u);
    }
    g.computeVertexNormals();
    sash.add(g, (x, y, z) => (y < -0.86 ? 0xc8902e : mix(0x1f7a68, 0x0a302c, 0.5 + 0.5 * Math.sin(y * 9) + 0.3 * noise(x, y, z, 82))));
  }
  body.add(sash.joint('sash', [0, 0.02, 0.2]));

  // Head: the fur, the bare face like a peach split in two, deep brow, whiskers, the fillet.
  const h = new Sculpt(0.66)
    .add(sphere(1, 24, 18), fur, [0, 0.13, 0.015], [0, 0, 0], [0.118, 0.14, 0.128])
    .add(sphere(1, 18, 12), SKIN, [0, 0.062, -0.075], [0, 0, 0], [0.066, 0.056, 0.068])
    .add(sphere(1, 16, 10), mix(SKIN, 0x5a2a18, 0.3), [0, 0.034, -0.078], [0, 0, 0], [0.056, 0.036, 0.056])
    .add(box(0.074, 0.006, 0.01), 0x3a140c, [0, 0.052, -0.137])
    .add(sphere(1, 10, 8), 0x7a3c26, [0, 0.098, -0.132], [0, 0, 0], [0.024, 0.014, 0.014])
    .limb([0, 0.105, -0.13], [0, 0.155, -0.118], 0.018, 0.015, SKIN, 8);
  for (const s of [-1, 1]) {
    h.add(sphere(1, 16, 12), SKIN, [s * 0.044, 0.132, -0.082], [0, 0, 0], [0.052, 0.052, 0.034])
      .add(sphere(1, 12, 8), 0x2a1008, [s * 0.043, 0.136, -0.108], [0, s * -0.2, s * 0.12], [0.029, 0.018, 0.012])
      .add(sphere(1, 14, 8), mix(FUR, 0x2a1408, 0.6), [s * 0.045, 0.17, -0.108], [0, s * -0.25, s * 0.38], [0.044, 0.014, 0.024])
      .add(sphere(0.006, 6, 5), 0x1a0a06, [s * 0.01, 0.094, -0.144])
      .add(new THREE.ConeGeometry(0.0065, 0.022, 5), 0xf0e4c8, [s * 0.028, 0.044, -0.134], [Math.PI, 0, 0])
      .add(sphere(1, 12, 10), SKIN, [s * 0.126, 0.128, 0.02], [0, s * 0.5, 0], [0.018, 0.044, 0.034])
      .add(sphere(1, 10, 8), 0x6a3020, [s * 0.134, 0.128, 0.014], [0, s * 0.5, 0], [0.012, 0.028, 0.02]);
    // Whiskers swept back along the jaw, and up from the temples.
    for (let i = 0; i < 22; i++) {
      const u = i / 21;
      const a = -0.5 + u * 1.9;
      const r = 0.115;
      const [x, y, z] = [s * r * Math.cos(a * 0.55) * 0.9, 0.125 - Math.sin(a) * 0.12, -0.075 + 0.06 * hash01(77, i) + (u < 0.3 ? 0.03 : 0)];
      h.add(new THREE.ConeGeometry(0.02, 0.105 + 0.05 * hash01(78, i), 5).translate(0, 0.045, 0), fur, [x, y, z], [0.95, 0, -s * (1.0 + a * 0.75)]);
    }
  }
  for (let i = 0; i < 26; i++) {
    const a = hash01(79, i) * Math.PI * 2;
    const q = 0.1 * hash01(80, i);
    h.add(new THREE.ConeGeometry(0.02, 0.09, 5), fur, [Math.cos(a) * q, 0.24 - q * 0.3, 0.05 + Math.sin(a) * q], [0.9, 0, -Math.cos(a) * 0.5]);
  }
  for (let i = 0; i < 7; i++) h.add(new THREE.ConeGeometry(0.018, 0.09, 5), fur, [(i - 3) * 0.018, -0.005 - 0.012 * (3 - Math.abs(i - 3)), -0.07], [Math.PI - 0.25, 0, (i - 3) * -0.12]);
  // The golden fillet, its two ends rolled up over the brow like clouds.
  h.add(torus(0.128, 0.013, 34).rotateX(Math.PI / 2), metal, [0, 0.188, 0.012], [0.16, 0, 0], [0.98, 1, 1.03]);
  for (const s of [-1, 1]) curl(h, [s * 0.034, 0.222, -0.13], 0.032, -s);
  // A small crown behind it: five petals around a red bead, sockets for the plumes.
  for (let i = 0; i < 5; i++) {
    const a = (i / 4 - 0.5) * 2.2;
    h.add(new THREE.ConeGeometry(0.03, 0.12 - Math.abs(i - 2) * 0.018, 4), metal, [Math.sin(a) * 0.075, 0.285 - Math.abs(i - 2) * 0.01, 0.01 - Math.cos(a) * 0.055], [0.12, a, Math.sin(a) * -0.3], [1, 1, 0.4]);
  }
  h.add(cyl(0.07, 0.085, 0.05, 20), metal, [0, 0.245, 0.01]).add(sphere(0.026, 12, 8), 0xe03a24, [0, 0.285, -0.058]);
  for (const s of [-1, 1]) h.limb([s * 0.045, 0.25, 0.03], [s * 0.068, 0.32, 0.045], 0.018, 0.014, 0x8a1c16, 8).add(sphere(0.026, 10, 8), 0xd8301e, [s * 0.07, 0.325, 0.046]);
  const head = h.joint('head', [0, 0.57, -0.015]);
  const eyes = new Sculpt(1);
  for (const s of [-1, 1]) eyes.add(sphere(1, 12, 8), 0xffd040, [s * 0.042, 0.135, -0.1165], [0, s * -0.2, s * 0.12], [0.0165, 0.0105, 0.006]).add(sphere(1, 8, 6), 0xc02a08, [s * 0.041, 0.135, -0.1215], [0, 0, 0], [0.006, 0.0085, 0.003]);
  const lit = eyes.joint('eyes');
  for (const s of [-1, 1]) for (const [q, o] of [[0.026, 0.4], [0.05, 0.16]]) {
    const halo = new THREE.Mesh(sphere(q, 12, 8), new THREE.MeshBasicMaterial({ color: 0xff5a10, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }));
    halo.position.set(s * 0.042, 0.135, -0.12);
    lit.add(halo);
  }
  head.add(lit);
  body.add(head);
  // The two plumes: a chain each, barred brown and gold, thinning to a whip.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    let on: THREE.Object3D = head;
    for (let i = 0; i < PLUME; i++) {
      const [w, l] = [0.03 * (1 - (i / PLUME) * 0.72), 0.17];
      const p = new Sculpt(0.75).add(new THREE.CylinderGeometry(w * 0.93, w, l * 1.06, 6, 6), (_x, y) => (Math.sin((y + i * l) * 95) > 0.35 ? 0x3a1c10 : mix(0xe0a050, 0x9a3a1c, i / PLUME)), [0, l / 2, 0], [0, 0, 0], [1, 1, 0.35]);
      const j = p.joint(`pl${n}${i}`, i ? [0, l, 0] : [s * 0.07, 0.335, 0.046]);
      on.add(j);
      on = j;
    }
  }
  let on: THREE.Object3D = body;
  for (let i = 0; i < TAIL; i++) {
    const w = 0.034 * (1 - (i / TAIL) * 0.35);
    const j = new Sculpt(0.6).add(sphere(1, 8, 6), fur, [0, 0, 0.05], [0, 0, 0], [w * 1.12, w * 1.12, 0.075]).joint('tl' + i, i ? [0, 0, 0.1] : [0, -0.06, 0.16]);
    on.add(j);
    on = j;
  }

  // Limbs hang down from their own origin.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const up = new Sculpt(0.58).add(sphere(0.085, 14, 10), lacquer).limb([0, 0.0, 0], [0, -UPPER, 0], 0.08, 0.06, fur, 12);
    // The shoulder: three plates, one over the other, each with a wave breaking off its edge.
    for (let i = 0; i < 3; i++) {
      up.add(new THREE.SphereGeometry(1, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.46), (x, y, z) => (y < 0.012 - i * 0.075 ? metal(x, y, z) : lacquer(x, y, z)), [s * (0.022 + i * 0.012), 0.01 - i * 0.075, 0], [0, 0, s * -0.42], [0.125 - i * 0.006, 0.1, 0.13 - i * 0.006]);
      // (Licks of flame, sharp at the end.)
      const q = 1 - i * 0.16;
      for (const z of [-0.085, -0.03, 0.03, 0.085]) {
        const big = Math.abs(z) < 0.05 ? 1.2 : 0.9;
        const k: P3[] = [[s * (0.09 + i * 0.012), 0.025 - i * 0.075, z], [s * (0.15 + i * 0.014), 0.045 - i * 0.075, z * 1.15], [s * (0.18 + i * 0.014), 0.045 - i * 0.075 + 0.06 * q * big, z * 1.3], [s * (0.175 + i * 0.014), 0.045 - i * 0.075 + 0.15 * q * big, z * 1.45]];
        up.limb(k[0], k[1], 0.03 * q, 0.026 * q, metal, 5).limb(k[1], k[2], 0.026 * q, 0.017 * q, metal, 5).limb(k[2], k[3], 0.018 * q, 0.001, metal, 5);
      }
    }
    up.add(sphere(1, 14, 10), metal, [s * 0.105, 0.03, 0], [0, 0, 0], [0.03, 0.046, 0.046]);
    for (let i = 0; i < 9; i++) up.add(new THREE.ConeGeometry(0.018, 0.07, 5), fur, [Math.cos(i * 0.7) * 0.055, -UPPER + 0.05, Math.sin(i * 0.7) * 0.055], [Math.PI, 0, 0]);
    const lo = new Sculpt(0.6).add(sphere(0.062, 12, 8), fur).limb([0, 0, 0], [0, -FORE + 0.03, 0], 0.058, 0.042, fur, 12).limb([0, -0.08, 0], [0, -FORE + 0.045, 0], 0.068, 0.054, lacquer, 14);
    for (const y of [-0.08, -0.165, -FORE + 0.05]) lo.add(torus(0.064 - (y + 0.08) * -0.07, 0.01, 18, 5).rotateX(Math.PI / 2), metal, [0, y, 0]);
    for (let i = 0; i < 4; i++) lo.add(new THREE.ConeGeometry(0.016, 0.07, 4), metal, [s * 0.07, -0.09 - i * 0.045, 0], [0, 0, s * -0.7]);
    lo.add(sphere(1, 12, 8), 0x5a2e1c, [0, -FORE - 0.02, 0], [0, 0, 0], [0.046, 0.056, 0.042]);
    for (let i = 0; i < 4; i++) lo.tube([[-0.03 + i * 0.02, -FORE - 0.05, -0.02], [-0.032 + i * 0.021, -FORE - 0.095, -0.028], [-0.03 + i * 0.02, -FORE - 0.105, 0.012]], 0.0115, 0x4a2416, 6, 5);
    inner.add(up.joint('up' + n), lo.joint('lo' + n));

    const th = new Sculpt(0.58).limb([0, 0.03, 0], [0, -THIGH, 0], 0.115, 0.082, (x, y, z) => mix(0x4a1512, 0x240a0a, noise(x, y * 0.3, z, 81)), 14).add(torus(0.088, 0.018, 18).rotateX(Math.PI / 2), 0x1e0c0a, [0, -THIGH + 0.05, 0]);
    const sh = new Sculpt(0.58)
      .add(sphere(0.08, 12, 8), DARK)
      .limb([0, 0, 0], [0, -SHIN, 0], 0.078, 0.055, 0x1c1210, 14)
      .add(sphere(1, 14, 10), metal, [0, 0.0, -0.045], [0, 0, 0], [0.068, 0.075, 0.05])
      .add(new THREE.CylinderGeometry(0.088, 0.066, 0.29, 16, 4, true, Math.PI * 0.5, Math.PI), lacquer, [0, -0.2, 0])
      .add(torus(0.088, 0.011, 20, 5).rotateX(Math.PI / 2), metal, [0, -0.06, 0])
      .add(torus(0.068, 0.011, 20, 5).rotateX(Math.PI / 2), metal, [0, -0.345, 0])
      .add(new THREE.ConeGeometry(0.024, 0.09, 4), metal, [0, 0.055, -0.07], [-0.2, 0, 0]);
    curl(sh, [0, -0.17, -0.095], 0.034, s);
    // Boots with toes rolled up into little clouds.
    const cream = 0xe8dcc0;
    const bt = new Sculpt(0.62).add(sphere(1, 14, 10), 0x1a1214, [0, -0.02, -0.06], [0, 0, 0], [0.066, 0.06, 0.15]).add(box(0.12, 0.026, 0.3), cream, [0, -0.072, -0.05]);
    bt.tube([[0, -0.07, -0.18], [0, -0.055, -0.235], [0, 0.0, -0.255], [0, 0.025, -0.225], [0, 0.005, -0.2]], 0.018, cream, 14, 6);
    for (const q of [-1, 1]) bt.add(sphere(0.026, 8, 6), cream, [q * 0.058, -0.035, -0.11]).add(sphere(0.02, 8, 6), cream, [q * 0.06, -0.03, -0.065]);
    inner.add(th.joint('th' + n), sh.joint('sh' + n), bt.joint('bt' + n));
  }
  inner.add(staff());
  shade(root);
  // Darkness rises off him like smoke.
  const mist = new THREE.Group();
  mist.name = 'mist';
  for (let i = 0; i < MIST; i++) mist.add(new THREE.Mesh(wisp(i), new THREE.MeshBasicMaterial({ color: i % 5 ? 0x050308 : 0x3a0a06, vertexColors: true, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide })));
  inner.add(mist);
  return root;
}

const MIST = 26;
/** A scrap of smoke: dark in the middle, nothing at its ragged edge (it stands facing the way he does: toward you). */
function wisp(seed: number): THREE.BufferGeometry {
  const [n, rings] = [18, 4];
  const pos: number[] = [];
  const col: number[] = [];
  const at = (i: number, k: number) => {
    const a = (i / n) * Math.PI * 2;
    const u = k / rings;
    const q = 0.24 * u * (0.75 + 0.5 * hash01(89, seed, i % n));
    pos.push(Math.cos(a) * q, Math.sin(a) * q * 1.7, 0);
    col.push(1, 1, 1, 0.6 * (1 - u) * (1 - u));
  };
  for (let i = 0; i < n; i++) for (let k = 0; k < rings; k++) for (const [a, b] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) at(i + a, k + b);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return g;
}
/** He is the shadow of a king: every colour sinks toward black, cold in the dark parts, only the brightest metal still catches the light. */
function shade(root: THREE.Object3D): void {
  root.traverse((o) => {
    if (o.name === 'eyes') return;
    const m = o as THREE.Mesh;
    const c = m.isMesh && o.parent?.name !== 'eyes' ? m.geometry.getAttribute('color') : undefined;
    if (!c) return;
    // (The staff keeps more of its gold.)
    const k = ['shaft', 'tip', 'butt'].includes(o.parent?.name ?? '') ? 0.6 : 0.2;
    for (let i = 0; i < c.count; i++) {
      const [x, y, z] = [c.getX(i), c.getY(i), c.getZ(i)];
      const l = x * 0.35 + y * 0.5 + z * 0.15;
      const q = k * (0.75 + 0.3 * l);
      c.setXYZ(i, (x * 0.9 + l * 0.1) * q + 0.0035, (y * 0.9 + l * 0.1) * q + 0.003, (z * 0.9 + l * 0.1) * q + 0.006);
    }
  });
}

/** How long the staff becomes when a pose lets it grow: its tip `metres` from his hands. */
export function stretch(mesh: THREE.Group, metres: number): void {
  const j = mesh.userData.joints as Record<string, THREE.Object3D>;
  if (j?.staff) j.staff.userData.ext = Math.max(0, metres / mesh.scale.x - HALF - 0.7);
}

const UP = V(0, 1, 0);
const WHITE = new THREE.Color(1, 1, 1);
const GILT = new THREE.Color(11, 7.6, 2.2);

/** `dir`: which way he moves in his own frame (right, forward), m/s. */
export function poseSage(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number, boosted: boolean, dir: [number, number]): void {
  const v = (n: string) => p[n] ?? 0;
  const air = Math.min(1, Math.abs(v('turn')));
  const go = Math.min(1, speed / 4) * (1 - air) * (1 - Math.min(1, v('hip') / 0.5));
  const l = Math.hypot(...dir) || 1;
  const [mx, mz] = [dir[0] / l, -dir[1] / l];
  const fwd = dir[1] / l;
  const run = go * Math.min(1, speed / 11);
  j.rig.rotation.set(-v('spin') * Math.PI * 2, 0, v('tilt') - run * 0.12 * mx);
  j.rig.position.set(0, MIDDLE - v('tilt') * v('tilt') * 0.35, 0);
  const breathe = Math.sin(t * 1.6) * 0.007;
  const hipY = HIP - v('hip') + breathe + (go * 0.012 + run * 0.03) * Math.abs(Math.sin(walk));
  const drop = hipY - HIP;
  j.body.position.set(0, hipY, 0);
  const twist = v('by');
  j.body.rotation.set(-v('bx') - run * 0.2 * Math.max(0, fwd) + breathe, twist + go * 0.09 * Math.sin(walk), go * 0.03 * Math.sin(walk), 'YXZ');
  j.head.rotation.set(v('bx') * 0.75 + run * 0.12 + v('head.x'), -twist * 0.85 + 0.07 * Math.sin(t * 0.7), 0, 'YXZ');
  // The plumes arch back and lag behind whatever he does.
  const lag = Math.max(-1, Math.min(1, dir[1] / 14));
  const sideways = Math.max(-1, Math.min(1, dir[0] / 14));
  for (const [n, s] of [['L', -1], ['R', 1]] as const)
    for (let i = 0; i < PLUME; i++) {
      const u = i / PLUME;
      const wave = Math.sin(t * 2.3 - i * 0.55 + s * 0.5) * (0.03 + 0.05 * u) + Math.sin(walk * 2 - i * 0.4) * 0.05 * go;
      j[`pl${n}${i}`].rotation.set((i ? 0.13 + 0.23 * u : 0.02) + wave + lag * 0.09 - air * 0.12 * u - v('bx') * 0.05, 0, i ? s * -0.045 + sideways * 0.09 + Math.sin(t * 1.7 - i * 0.5 + s) * 0.03 : s * -0.34);
    }
  for (let i = 0; i < TAIL; i++) j['tl' + i].rotation.set((i < 1 ? 0.7 : i < 4 ? -0.12 : -0.42) + Math.sin(t * 1.9 - i * 0.6) * 0.07, (i ? 0 : -0.35) + Math.sin(t * 1.3 - i * 0.5) * 0.13 - sideways * 0.1, 0);
  j.sash.rotation.set(-0.12 - run * 0.7 * Math.max(0.2, fwd) - air * 0.9 + Math.sin(t * 2.2) * 0.05, 0, Math.sin(t * 1.5) * 0.05 - run * 0.4 * mx);
  // Smoke: each puff climbs, swells and thins out, trailing behind when he moves.
  j.mist.children.forEach((c, i) => {
    const k = (t * (0.32 + 0.12 * hash01(83, i)) + hash01(84, i)) % 1;
    const a = hash01(85, i) * Math.PI * 2 + t * 0.25;
    const w = 0.2 + 0.2 * hash01(86, i);
    c.position.set(Math.cos(a) * w - sideways * k * 0.9, 0.12 + (1.5 * hash01(87, i) + k * 0.7) * (1 + drop * 0.4), Math.sin(a) * w + 0.08 + lag * k * 1.1);
    c.scale.setScalar(Math.max(0.001, Math.sin(k * Math.PI) * (0.9 + 0.9 * hash01(88, i))));
  });

  // The staff: held at `at`, pointing along `d`.
  const at = V(v('sx'), 1.12 + v('sy') + drop, -0.36 + v('sz'));
  const [az, el] = [v('az'), v('el')];
  const d = V(-Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el));
  const [wh, orb] = [Math.min(1, v('wheel')), Math.min(1, v('orbit'))];
  if (wh > 0.02) d.lerp(V(Math.cos(t * 17), Math.sin(t * 17), -0.05), wh);
  if (orb > 0.02) d.lerp(V(Math.cos(t * 15), 0.06, Math.sin(t * 15)), orb);
  d.normalize();
  const ext = (j.staff.userData.ext as number | undefined) ?? 0;
  const grown = Math.max(0, v('long')) * ext;
  const [tip, butt] = [HALF + v('off') + v('add') + grown, -HALF + v('off')];
  const fat = 1 + Math.min(0.6, v('add') * 0.2 + grown * 0.08);
  const bare = Math.min(1, v('bare'));
  j.staff.visible = bare < 0.5;
  j.staff.position.copy(at);
  j.staff.quaternion.setFromUnitVectors(UP, d);
  j.staff.scale.set(fat, 1, fat);
  j.shaft.position.y = (tip + butt) / 2;
  j.shaft.scale.y = Math.max(0.1, tip - butt - 0.7);
  j.tip.position.y = tip;
  j.tip.scale.y = j.butt.scale.y = Math.min(2, fat);
  j.butt.position.y = butt;
  const hot = Math.max(v('hot'), boosted ? 0.85 : 0);
  for (const [n, q] of [['hotG', hot], ['redG', v('red')]] as const) {
    const k = q < 0.05 ? 0.0001 : q * (1 + 0.14 * Math.sin(t * 31));
    j[n].position.y = (tip + butt) / 2;
    j[n].scale.set(k, q < 0.05 ? 0.0001 : tip - butt + 0.06, k);
  }

  // Arms reach for it.
  const shoulder = (s: number) => V(s * SHOULDER.x, SHOULDER.y, 0).applyEuler(j.body.rotation).add(j.body.position);
  const right = at.clone().addScaledVector(d, 0.16 * (1 - Math.min(1, v('free')))).lerp(V(v('kx'), v('ky') + drop, v('kz')), bare);
  reach(j.upR, j.loR, shoulder(1), right, UPPER, FORE, V(0.8, -0.7, 0.45));
  const left = at.clone().addScaledVector(d, -0.2).lerp(V(v('hx'), v('hy') + drop, v('hz')), Math.min(1, v('free')));
  reach(j.upL, j.loL, shoulder(-1), left, UPPER, FORE, V(-0.8, -0.7, 0.35));

  let knees = 0;
  for (const [n, s, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as const) {
    const k = n === 'L' ? 'l' : 'r';
    const c = Math.sin(walk + ph);
    const step = go * (0.2 + 0.22 * run) * c;
    const lift = go * (0.07 + 0.17 * run) * Math.max(0, Math.cos(walk + ph));
    const foot = V(s * 0.17 + v(k + 'x') * (1 - 0.4 * go) + mx * step, 0.09 + v(k + 'y') + lift, v(k + 'z') * (1 - 0.6 * go) + mz * step);
    const end = reach(j['th' + n], j['sh' + n], V(s * 0.11, hipY - 0.03, 0), foot, THIGH, SHIN, V(s * 0.5, 0, -1));
    j['bt' + n].position.copy(end);
    j['bt' + n].rotation.set(-Math.min(1.1, v(k + 'y') * 1.1 + lift * 1.6), s * -0.3, 0);
    // The tasset before the thigh is lifted by it.
    const raise = Math.max(0, Math.min(1.5, Math.atan2(-j['sh' + n].position.z, Math.max(0.05, hipY - j['sh' + n].position.y))));
    knees = Math.max(knees, raise);
    j['ta' + n].rotation.set(raise * 0.95 + v('bx') + 0.1, s * 0.12, s * 0.1, 'YXZ');
    j['ts' + n].rotation.x = 0.2 + run * 0.15 + raise * 0.15;
  }
  j.flap.rotation.x = knees * 0.75 + v('bx') + 0.1 + run * 0.1;
  j.kilt.rotation.x = v('bx') * 0.6 + knees * 0.12;
  j.tb.rotation.x = 0.16 + run * 0.35 * Math.max(0, fwd) + air * 0.4 - v('bx') * 0.4;

  // A body of gold (the colours are only touched when that changes).
  const gold = Math.round(Math.min(1, v('gold')) * 20) / 20;
  if ((j.rig.userData.gold ?? 0) !== gold) {
    j.rig.userData.gold = gold;
    j.rig.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (m?.vertexColors && o.parent !== j.mist) m.userData.col = WHITE.clone().lerp(GILT, gold);
    });
  }
}
