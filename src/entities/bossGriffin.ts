/**
 * 焔冠の鷲王: a winged king after the user's picture - an eagle's head on a
 * broad frame, talons for hands and feet, a lion's tail. Ours wears a circlet
 * of gold whose points are living flames, a green stone on the breast, a crest
 * swept back, and feathers that glow at their tips. Hands and feet are solved
 * from where they should be (bossGunner.ts, `reach`).
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { reach } from './bossGunner';
import { mix, noise, Sculpt, sphere, V } from './bossSculpt';

type Pose = Record<string, number>;
type P3 = [number, number, number];

const COAT = 0xc85a1e;
const DEEP = 0x8a2f12;
const RUFF = 0xf0e2c4;
const SCALE = 0xe0a62c;
const GOLD = 0xf0b840;
const CLAW = 0x1c1418;
const WING = 0xb02a18;

const [THIGH, SHIN, UPPER, FORE] = [0.48, 0.46, 0.33, 0.33];
const HIP = 0.98;
const MIDDLE = 1.05;
const SHOULDER = V(0.33, 0.47, 0.01);
/** Where a hand hangs at ease (from the hips). */
const HAND = V(0.5, -0.06, -0.12);
const TAIL = 10;

/**
 * hip, bx, by, l*, r*, tilt, turn, spin: as for the soldier. R* / L* = the hands,
 * from where they hang. wl = wings raised, wf = folded in (+) or stretched (-),
 * wb = swept back (+) or thrown forward (-), fly = they beat. orb = a ball of
 * fire in the right hand. jaw = beak open, hot = more fire.
 */
export const GRIFFIN_POSES: Record<string, Pose> = {
  rest: { hip: 0.06, bx: 0.06, wl: -0.1, wf: 0.35, wb: 0.35, lx: -0.06, rx: 0.06, lz: -0.06, rz: 0.08 },
  // As in the user's video: the ball held low at his side, a stride, the arm far back, and through.
  hold: { hip: 0.12, bx: 0.02, by: -0.35, Rx: 0.06, Ry: 0.14, Rz: -0.2, orb: 1, Lx: 0.06, Ly: 0.1, Lz: -0.06, lz: -0.2, rz: 0.2, wl: 0.05, wb: 0.2 },
  wind: { hip: 0.22, bx: -0.12, by: -0.95, Rx: 0.02, Ry: 0.62, Rz: 0.36, orb: 1.35, Lx: 0.1, Ly: 0.66, Lz: -0.55, lz: -0.42, rz: 0.36, wl: 0.25, wf: -0.1, wb: 0.1, 'head.x': 0.05 },
  hurl: { hip: 0.26, bx: 0.45, by: 0.85, Rx: -0.34, Ry: 0.34, Rz: -0.56, Lx: 0.12, Ly: 0.12, Lz: 0.4, lz: -0.5, rz: 0.5, wl: -0.1, wf: -0.2, wb: 0.6 },
  lift: { hip: 0.02, bx: -0.16, by: -0.12, Rx: -0.02, Ry: 1.24, Rz: 0.02, Lx: 0.1, Ly: 0.3, Lz: 0.1, lx: -0.1, rx: 0.1, wl: 0.45, wf: -0.25, wb: 0.05, 'head.x': 0.25, jaw: 0.4 },
  cast: { hip: 0.3, bx: 0.6, by: 0.35, Rx: -0.24, Ry: 0.42, Rz: -0.56, Lx: 0.14, Ly: 0.1, Lz: 0.36, lz: -0.46, rz: 0.42, wl: -0.3, wf: -0.2, wb: 0.7 },
  // Talons.
  clawR: { hip: 0.24, bx: 0.02, by: -0.85, Rx: 0.24, Ry: 0.86, Rz: 0.26, Lx: 0.0, Ly: 0.36, Lz: -0.36, lz: -0.36, rz: 0.36, wl: 0.3, wb: 0.2, jaw: 0.5 },
  tearR: { hip: 0.32, bx: 0.52, by: 0.85, Rx: -0.6, Ry: 0.1, Rz: -0.4, Lx: 0.14, Ly: 0.2, Lz: 0.36, lz: 0.32, rz: -0.44, wl: -0.1, wb: 0.65 },
  clawL: { hip: 0.24, bx: 0.02, by: 0.85, Lx: -0.24, Ly: 0.86, Lz: 0.26, Rx: 0.0, Ry: 0.36, Rz: -0.36, lz: 0.36, rz: -0.36, wl: 0.3, wb: 0.2, jaw: 0.5 },
  tearL: { hip: 0.32, bx: 0.52, by: -0.85, Lx: 0.6, Ly: 0.1, Lz: -0.4, Rx: 0.14, Ry: 0.2, Rz: 0.36, lz: -0.44, rz: 0.32, wl: -0.1, wb: 0.65 },
  both: { hip: 0.12, bx: -0.24, Rx: 0.14, Ry: 1.1, Rz: 0.1, Lx: -0.14, Ly: 1.1, Lz: 0.1, wl: 0.55, wf: -0.2, wb: 0.0, jaw: 0.7, 'head.x': 0.1, lz: -0.2, rz: 0.2 },
  rend: { hip: 0.46, bx: 0.75, Rx: -0.3, Ry: 0.0, Rz: -0.5, Lx: 0.3, Ly: 0.0, Lz: -0.5, wl: -0.2, wf: -0.2, wb: 0.8, lz: -0.4, rz: 0.4, 'head.x': 0.2 },
  breathe: { hip: 0.18, bx: -0.2, Rx: 0.12, Ry: 0.14, Rz: 0.3, Lx: -0.12, Ly: 0.14, Lz: 0.3, wl: 0.3, wf: -0.1, wb: 0.2, 'head.x': 0.4, hot: 0.6, lz: -0.16, rz: 0.2 },
  blaze: { hip: 0.26, bx: 0.4, Rx: 0.16, Ry: 0.1, Rz: 0.36, Lx: -0.16, Ly: 0.1, Lz: 0.36, wl: 0.05, wf: -0.2, wb: 0.5, 'head.x': 0.05, jaw: 1, hot: 1, lz: -0.3, rz: 0.36 },
  // Wings.
  spread: { hip: 0.1, bx: -0.1, Rx: 0.2, Ry: 0.4, Rz: 0.05, Lx: -0.2, Ly: 0.4, Lz: 0.05, wl: 0.6, wf: -0.45, wb: 0.15, hot: 0.6, 'head.x': 0.1 },
  beat: { hip: 0.26, bx: 0.4, Rx: 0.1, Ry: 0.2, Rz: -0.1, Lx: -0.1, Ly: 0.2, Lz: -0.1, wl: -0.35, wf: -0.35, wb: -0.95, hot: 0.6, lz: -0.2, rz: 0.24 },
  hover: { turn: 1, fly: 1, hip: 0.02, bx: 0.12, Rx: 0.06, Ry: 0.3, Rz: -0.2, orb: 0.8, Lx: -0.04, Ly: 0.2, Lz: -0.1, wl: 0.2, wf: -0.25, wb: 0.15, ly: 0.2, ry: 0.3, lz: 0.14, rz: 0.24, 'head.x': 0.15 },
  toss: { turn: 1, fly: 1, hip: 0.02, bx: 0.36, by: 0.6, Rx: -0.2, Ry: 0.34, Rz: -0.5, Lx: 0.1, Ly: 0.2, Lz: 0.2, wl: 0.2, wf: -0.25, wb: 0.15, ly: 0.26, ry: 0.16, lz: 0.3, rz: 0.12, 'head.x': 0.1 },
  crouch: { hip: 0.46, bx: 0.6, Rx: 0.04, Ry: 0.0, Rz: -0.1, Lx: -0.04, Ly: 0.0, Lz: -0.1, wl: 0.5, wf: 0.1, wb: 0.3, lz: -0.14, rz: 0.2, 'head.x': 0.3 },
  soar: { turn: 1, fly: 0.7, hip: -0.02, bx: 0.05, Rx: 0.0, Ry: 0.0, Rz: 0.2, Lx: 0.0, Ly: 0.0, Lz: 0.2, wl: -0.4, wf: 0.1, wb: 0.5, ly: 0.04, ry: 0.12, lz: 0.16, rz: 0.1, 'head.x': 0.45 },
  // Head first, wings drawn in, talons out.
  stoop: { turn: 1, hip: 0.0, bx: 1.15, Rx: -0.1, Ry: 0.66, Rz: -0.54, Lx: 0.1, Ly: 0.66, Lz: -0.54, wl: 0.15, wf: 0.5, wb: 1.1, ly: 0.5, ry: 0.56, lz: 0.75, rz: 0.66, hot: 1, 'head.x': 0.35, jaw: 0.5 },
  land: { hip: 0.5, bx: 0.66, Rx: -0.1, Ry: -0.34, Rz: -0.34, Lx: -0.2, Ly: 0.5, Lz: 0.3, wl: 0.45, wf: -0.3, wb: 0.4, lx: -0.16, rx: 0.16, lz: -0.34, rz: 0.36, 'head.x': 0.35 },
  dodgeR: { hip: 0.3, tilt: -0.4, bx: 0.3, Ry: 0.3, Ly: 0.3, wl: 0.2, wf: 0.2, wb: 0.4, lx: -0.28, rx: 0.3 },
  dodgeL: { hip: 0.3, tilt: 0.4, bx: 0.3, Ry: 0.3, Ly: 0.3, wl: 0.2, wf: 0.2, wb: 0.4, lx: -0.3, rx: 0.28 },
  duck: { hip: 0.52, bx: 0.8, Ry: 0.3, Ly: 0.3, Rz: -0.2, Lz: -0.2, wl: -0.1, wf: 0.4, wb: 0.9, lx: -0.2, rx: 0.2, 'head.x': 0.4 },
  roar: { hip: 0.1, bx: -0.26, Rx: 0.28, Ry: 0.7, Rz: 0.0, Lx: -0.28, Ly: 0.7, Lz: 0.0, wl: 0.6, wf: -0.45, wb: 0.05, jaw: 1, hot: 1, 'head.x': 0.4, lx: -0.16, rx: 0.16 },
};

const cyl = (a: number, b: number, h: number, n = 14) => new THREE.CylinderGeometry(a, b, h, n);
const torus = (r: number, t: number, n = 24, a = 6) => new THREE.TorusGeometry(r, t, a, n);

/** Small feathers: rows of scallops, dark in the gaps. */
const plumage = (light: number, dark: number, size = 1) => (x: number, y: number, z: number) => {
  const a = Math.atan2(x, -z);
  const row = y * 26 / size;
  const u = Math.abs(((a * 7 + (Math.floor(row) % 2) * 0.5 * Math.PI) / Math.PI) % 1);
  return mix(light, dark, 0.55 * (row - Math.floor(row) < 0.28 ? 1 : 0.25) + 0.2 * Math.abs(u - 0.5) + 0.3 * noise(x, y, z, 91));
};
const coat = plumage(COAT, DEEP);
const scaly = (x: number, y: number, z: number) => mix(SCALE, 0x8a5a14, (Math.sin(y * 90) > 0.55 ? 0.6 : 0) + 0.35 * noise(x, y, z, 92));
const wool = (x: number, y: number, z: number) => mix(RUFF, 0xb89a70, 0.6 * noise(x, y, z, 93));

/** One feather, hanging from its root along -Y, glowing toward the tip. */
function feather(s: Sculpt, at: P3, turn: number, len: number, w: number, base: number, seed: number): void {
  const c = mix(base, 0x5a1210, 0.4 * hash01(94, seed));
  s.add(sphere(1, 8, 9).translate(0, -1, 0).scale(1, 0.5, 1), (x, y, z) => {
    const u = Math.hypot(x - at[0], y - at[1], z - at[2]) / len;
    return u > 0.93 ? 0xffd070 : u > 0.82 ? 0xff8428 : mix(c, 0x3a0a0c, Math.max(0, u - 0.35) * 0.9);
  }, at, [0, 0, turn], [w, len, 0.014]);
}

/** The bone of a wing runs along +X (`q` = 1) or -X; its feathers hang from it. */
function wing(q: number): THREE.Group {
  const n = q > 0 ? 'R' : 'L';
  const a = new Sculpt(0.62);
  a.limb([0, 0, 0], [q * 0.62, 0.12, 0], 0.075, 0.055, WING, 8).add(sphere(0.066, 10, 8), WING, [q * 0.62, 0.12, 0]);
  for (let i = 0; i < 8; i++) feather(a, [q * (0.04 + i * 0.082), 0.02 + i * 0.012, 0.03], q * (0.04 + i * 0.03), 0.66 + i * 0.055, 0.066, WING, i);
  for (let r = 0; r < 3; r++) for (let i = 0; i < 9; i++) feather(a, [q * (0.0 + i * 0.076), 0.06 + i * 0.012 - r * 0.02, -0.012 - (2 - r) * 0.018], q * (0.05 + i * 0.02), 0.2 + r * 0.13, 0.058, mix(0xd8481e, WING, r / 2), 20 + r * 9 + i);
  const b = new Sculpt(0.62);
  b.limb([0, 0, 0], [q * 0.46, -0.1, 0], 0.056, 0.022, WING, 8);
  for (let i = 0; i < 10; i++) {
    const u = i / 9;
    feather(b, [q * 0.46 * u, -0.1 * u, 0.028 - i * 0.002], q * (0.24 + u * 1.0), 1.02 + 0.2 * Math.sin(u * 2.6), 0.064, WING, 60 + i);
  }
  for (let r = 0; r < 2; r++) for (let i = 0; i < 8; i++) feather(b, [q * (0.02 + i * 0.06), 0.04 - i * 0.013 - r * 0.02, -0.012 - (1 - r) * 0.018], q * (0.22 + i * 0.11), 0.26 + r * 0.2, 0.052, mix(0xd8481e, WING, r * 0.8), 80 + r * 8 + i);
  const inner = a.joint('w1' + n, [q * 0.12, 0.44, 0.17]);
  inner.add(b.joint('w2' + n, [q * 0.62, 0.12, 0]));
  return inner;
}

/** A limb hanging down from y = 0, swelling with muscle; fine enough for its feathers to show. */
const flesh = (len: number, ra: number, rb: number, swell: number, high = 0.35): THREE.BufferGeometry => {
  const g = new THREE.CylinderGeometry(1, 1, len, 18, 14).translate(0, -len / 2, 0);
  const p = g.getAttribute('position');
  for (let i = 0; i < p.count; i++) {
    const u = -p.getY(i) / len;
    const q = (ra + (rb - ra) * u) * (1 + swell * Math.exp(-Math.pow((u - high) / 0.24, 2)));
    p.setXYZ(i, p.getX(i) * q, p.getY(i), p.getZ(i) * q);
  }
  g.computeVertexNormals();
  return g;
};

export interface Lick {
  at?: P3;
  /** Which way it points (default: up). */
  dir?: P3;
  h: number;
  w: number;
}
const LAYERS: Array<[number, number, number]> = [[1, 0xff5a14, 0.55], [0.66, 0xffb030, 0.75], [0.36, 0xfff2b0, 0.9]];
/** Tongues of flame, all in one mesh: a yellow heart in an orange skin, thinning toward the tip. */
export function blaze(licks: Lick[]): THREE.Mesh {
  const pos: number[] = [];
  const col: number[] = [];
  const N = 7;
  const q = new THREE.Quaternion();
  // (Profile of a flame: round below, then drawn out to a point.)
  const shape = [[0, -0.55], [0.75, -0.3], [1, 0.05], [0.72, 0.3], [0.34, 0.62], [0, 1]];
  for (const [k, c, o] of LAYERS) {
    const C = new THREE.Color(c);
    for (const l of licks) {
      const at = V(...(l.at ?? [0, 0, 0]));
      q.setFromUnitVectors(V(0, 1, 0), V(...(l.dir ?? [0, 1, 0])).normalize());
      const put = (i: number, j: number) => {
        const a = (i / N) * Math.PI * 2;
        const [r, y] = shape[j];
        const v = V(Math.cos(a) * r * l.w * k, y < 0 ? y * l.w * k * 1.6 : y * l.h * k, Math.sin(a) * r * l.w * k).applyQuaternion(q).add(at);
        pos.push(v.x, v.y, v.z);
        col.push(C.r, C.g, C.b, o * (1 - 0.65 * Math.max(0, y)));
      };
      for (let j = 0; j < shape.length - 1; j++) for (let i = 0; i < N; i++) for (const [x, y] of [[0, 0], [0, 1], [1, 1], [0, 0], [1, 1], [1, 0]]) put(i + x, j + y);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }));
}
export const tongue = (h: number, w: number): THREE.Mesh => blaze([{ h, w }]);

/** A ball of fire of radius `r`, flying toward -Z: a white heart, flames licking back. `pale` = the white sun, whose rays go every way. */
export function fireball(r: number, pale = false): THREE.Group {
  const g = new THREE.Group();
  // (The shells are seen from inside, so that they stand round the heart and never over it.)
  const shells: Array<[number, number, number]> = pale ? [[0.78, 0xffffff, 0.75], [0.9, 0xfff0c8, 0.5], [1.05, 0xffd890, 0.3], [1.3, 0xffb870, 0.14]] : [[0.72, 0xffd050, 0.9], [0.86, 0xff9a28, 0.7], [1, 0xff5a14, 0.45], [1.25, 0xff4010, 0.16]];
  g.add(new THREE.Mesh(sphere(r * (pale ? 0.68 : 0.56), 18, 12), new THREE.MeshBasicMaterial({ color: pale ? 0xffffff : 0xfff6c8, transparent: true })));
  const licks: Lick[] = [];
  const n = pale ? 22 : 10;
  for (let i = 0; i < n; i++) {
    const a = i * 2.4;
    const z = pale ? 1 - (2 * i + 1) / n : 0.55 + 0.4 * hash01(101, i);
    const q = Math.sqrt(1 - z * z);
    const dir: P3 = [Math.cos(a) * q, Math.sin(a) * q, z];
    licks.push({ at: [dir[0] * r * 0.72, dir[1] * r * 0.72, dir[2] * r * 0.5], dir: pale ? dir : [dir[0] * 0.5, dir[1] * 0.5, 1], h: r * (pale ? 0.7 : 1.2 + 0.8 * hash01(100, i)), w: r * (pale ? 0.13 : 0.24) });
  }
  g.add(blaze(licks));
  for (const [k, c, o] of shells) g.add(new THREE.Mesh(sphere(r * k, 18, 12), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side: THREE.BackSide, depthWrite: false })));
  return g;
}

export function buildGriffin(): THREE.Group {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  rig.position.y = MIDDLE;
  root.add(rig);
  const inner = new THREE.Group();
  inner.name = 'inner';
  inner.position.y = -MIDDLE;
  rig.add(inner);

  // Trunk: narrow hips, a great chest, paler down the front.
  const front = (x: number, y: number, z: number) => (z < -0.06 && Math.abs(x) < 0.13 - Math.max(0, 0.2 - y) * 0.2 ? plumage(0xe88a38, 0xb85a1c, 1.2)(x, y, z) : coat(x, y, z));
  const t = new Sculpt(0.52)
    .add(sphere(1, 20, 14), coat, [0, 0.0, 0], [0, 0, 0], [0.2, 0.15, 0.15])
    .add(new THREE.CylinderGeometry(0.245, 0.17, 0.32, 40, 10), front, [0, 0.17, 0], [0, 0, 0], [1, 1, 0.72])
    .add(sphere(1, 28, 20), front, [0, 0.38, 0], [0, 0, 0], [0.325, 0.205, 0.21])
    .add(sphere(1, 16, 12), coat, [0, 0.52, 0.03], [0, 0, 0], [0.22, 0.1, 0.13])
    .add(cyl(0.1, 0.15, 0.18), coat, [0, 0.57, -0.005]);
  for (const s of [-1, 1]) {
    t.add(sphere(1, 18, 12), front, [s * 0.125, 0.375, -0.115], [0, s * -0.3, s * 0.12], [0.135, 0.1, 0.09]);
    for (let i = 0; i < 3; i++) t.add(sphere(1, 10, 8), front, [s * 0.05, 0.235 - i * 0.075, -0.142 + i * 0.012], [0, 0, 0], [0.05, 0.036, 0.025]);
  }
  // The ruff: a V of thick wool down the breast, full round the neck.
  for (let i = 0; i < 62; i++) {
    const a = (i / 62) * Math.PI * 2;
    const f = Math.max(0, Math.cos(a));
    const [x, z] = [Math.sin(a) * 0.235, -Math.cos(a) * 0.17];
    const y = 0.55 - Math.pow(f, 2.2) * 0.29;
    t.add(sphere(1, 7, 6), wool, [x * (1 - f * 0.28), y, z - f * 0.045], [hash01(95, i), a, 0], [0.056, 0.046, 0.05]);
    if (i % 2) t.add(new THREE.ConeGeometry(0.026, 0.11, 5), wool, [x * (1 - f * 0.28) * 1.08, y - 0.05, z * 1.06 - f * 0.05], [Math.PI, 0, Math.sin(a) * 0.5]);
  }
  // A green stone in gold on a chain.
  t.add(new THREE.OctahedronGeometry(1), (_x, y) => (y > 0.3 ? 0xa8ffd8 : 0x1fae7c), [0, 0.29, -0.262], [0, 0, 0], [0.052, 0.072, 0.03]).add(torus(0.07, 0.013, 6), GOLD, [0, 0.29, -0.25], [0, 0, Math.PI / 6], [1, 1.2, 1]);
  for (const s of [-1, 1]) for (let i = 0; i < 7; i++) t.add(torus(0.017, 0.006, 8, 4), GOLD, [s * (0.06 + i * 0.024), 0.33 + i * 0.03, -0.268 + i * 0.012], [0, i % 2, s * -0.7]);
  const body = t.joint('body', [0, HIP, 0]);
  inner.add(body);

  // An eagle's head: long crest, heavy brow, hooked beak.
  const face = plumage(0xe07828, 0x9a3c14, 0.8);
  const h = new Sculpt(0.62)
    .add(sphere(1, 22, 16), face, [0, 0.13, 0.005], [0, 0, 0], [0.108, 0.13, 0.125])
    .add(cyl(0.095, 0.135, 0.16, 18), face, [0, 0.03, 0.01]);
  for (let i = 0; i < 12; i++) h.add(new THREE.ConeGeometry(0.028, 0.2 + 0.08 * hash01(96, i), 5).translate(0, 0.09, 0), mix(0xd8481e, DEEP, hash01(97, i)), [((i % 4) - 1.5) * 0.042, 0.19 - Math.floor(i / 4) * 0.062, 0.075 + (i > 7 ? 0.015 : 0)], [1.35 + Math.floor(i / 4) * 0.35, 0, ((i % 4) - 1.5) * -0.16]);
  const horn = (x: number, y: number, z: number) => mix(0xf4c040, 0x9a6210, Math.max(0, -z - 0.17) * 5 + 0.2 * noise(x, y, z, 98));
  h.add(sphere(1, 16, 10), horn, [0, 0.12, -0.115], [0, 0, 0], [0.05, 0.043, 0.06])
    .limb([0, 0.13, -0.14], [0, 0.112, -0.205], 0.04, 0.03, horn, 10)
    .limb([0, 0.114, -0.2], [0, 0.068, -0.232], 0.03, 0.016, horn, 8)
    .limb([0, 0.07, -0.231], [0, 0.032, -0.222], 0.016, 0.001, 0x6a4210, 7);
  for (const s of [-1, 1])
    h.add(sphere(1, 12, 8), 0x3a140c, [s * 0.06, 0.158, -0.082], [0, s * -0.5, s * 0.25], [0.034, 0.022, 0.026])
      .add(sphere(1, 12, 8), 0x9a3414, [s * 0.058, 0.186, -0.092], [0.15, s * -0.45, s * 0.42], [0.048, 0.013, 0.032])
      .add(sphere(0.005, 5, 4), 0x3a2008, [s * 0.02, 0.146, -0.166]);
  const head = h.joint('head', [0, 0.64, -0.02]);
  head.add(new Sculpt(0.6).add(sphere(1, 12, 8), horn, [0, 0, -0.055], [0, 0, 0], [0.036, 0.017, 0.062]).joint('jaw', [0, 0.092, -0.105]));
  const eyes = new Sculpt(1);
  for (const s of [-1, 1]) eyes.add(sphere(1, 10, 8), 0xffe060, [s * 0.066, 0.157, -0.098], [0, s * -0.5, s * 0.25], [0.02, 0.013, 0.012]).add(sphere(1, 7, 6), 0x2a0804, [s * 0.066, 0.157, -0.109], [0, 0, 0], [0.007, 0.01, 0.004]);
  head.add(eyes.joint('eyes'));
  // The circlet, its points alight.
  const c = new Sculpt(0.68).add(cyl(0.118, 0.112, 0.05, 28), (x, y, z) => mix(GOLD, 0x9a6418, 0.7 * noise(x, y, z, 99))).add(torus(0.118, 0.011, 28).rotateX(Math.PI / 2), 0xffe08a, [0, 0.026, 0]).add(torus(0.114, 0.011, 28).rotateX(Math.PI / 2), 0xffe08a, [0, -0.026, 0]);
  const flames = new THREE.Group();
  flames.name = 'crownF';
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2;
    const [x, z] = [Math.sin(a) * 0.12, -Math.cos(a) * 0.12];
    const tall = i % 2 ? 0.075 : 0.12;
    c.add(new THREE.ConeGeometry(0.026, tall, 4), GOLD, [x * 1.04, 0.026 + tall / 2, z * 1.04], [-Math.cos(a) * 0.15, 0, -Math.sin(a) * 0.15]).add(sphere(0.011, 8, 6), i % 2 ? 0x2fd89a : 0xff5030, [x * 1.02, 0, z * 1.02]);
    const f = tongue(0.13, 0.024);
    f.position.set(x * 1.12, 0.03 + tall, z * 1.12);
    flames.add(f);
  }
  const crown = c.joint('crown', [0, 0.268, 0.015]);
  crown.rotation.x = 0.1;
  crown.add(flames);
  head.add(crown);
  body.add(head, wing(-1), wing(1));

  // A lion's tail, its tuft on fire.
  let on: THREE.Object3D = body;
  for (let i = 0; i < TAIL; i++) {
    const s = new Sculpt(0.6).add(sphere(1, 9, 7), COAT, [0, 0, 0.05], [0, 0, 0], [0.034 - i * 0.0012, 0.034 - i * 0.0012, 0.08]);
    if (i === TAIL - 1) for (let k = 0; k < 9; k++) s.add(new THREE.ConeGeometry(0.036, 0.26, 5).translate(0, 0.1, 0), k % 2 ? 0xd8381a : 0xff7a24, [0, 0, 0.09], [Math.PI / 2 + Math.cos(k * 0.7) * 0.3, 0, Math.sin(k * 0.7) * 0.3]);
    const j = s.joint('tl' + i, i ? [0, 0, 0.105] : [0, -0.05, 0.14]);
    if (i === TAIL - 1) {
      const f = tongue(0.34, 0.06);
      f.name = 'tailF';
      f.rotation.x = Math.PI / 2;
      f.position.z = 0.16;
      j.add(f);
    }
    on.add(j);
    on = j;
  }

  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const up = new Sculpt(0.54).add(sphere(1, 16, 12), coat, [s * 0.01, -0.02, 0], [0, 0, 0], [0.14, 0.135, 0.13]).add(flesh(UPPER, 0.1, 0.078, 0.22, 0.5), coat);
    const lo = new Sculpt(0.56).add(sphere(0.075, 12, 8), coat).add(flesh(FORE - 0.02, 0.074, 0.056, 0.22), scaly);
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      lo.add(sphere(1, 7, 6), wool, [Math.cos(a) * 0.075, -0.055 - (i % 3) * 0.036, Math.sin(a) * 0.075], [0, a, 0], [0.046, 0.04, 0.046]);
    }
    // The hand: three long fingers and a thumb, every one a hook.
    lo.add(sphere(1, 14, 10), scaly, [0, -FORE - 0.035, 0], [0, 0, 0], [0.068, 0.072, 0.05]);
    const finger = (x: number, z: number, out: number, len: number) => {
      const y = -FORE - 0.085;
      lo.limb([x, y, z], [x * 1.35 + out, y - len * 0.55, z - 0.02], 0.028, 0.024, scaly, 7).limb([x * 1.35 + out, y - len * 0.55, z - 0.02], [x * 1.4 + out, y - len, z - 0.05], 0.025, 0.02, scaly, 7).limb([x * 1.4 + out, y - len, z - 0.05], [x * 1.3 + out, y - len - 0.06, z - 0.085], 0.021, 0.012, CLAW, 6).limb([x * 1.3 + out, y - len - 0.06, z - 0.085], [x * 1.1 + out, y - len - 0.09, z - 0.13], 0.012, 0.001, CLAW, 6);
    };
    for (const x of [-0.045, 0, 0.045]) finger(x, 0, 0, 0.115 - Math.abs(x) * 0.4);
    finger(-s * 0.05, -0.03, -s * 0.03, 0.06);
    const low = lo.joint('lo' + n);
    if (s > 0) {
      // What he throws.
      const orb = new THREE.Group();
      orb.name = 'orb';
      orb.position.set(0, -FORE - 0.22, -0.05);
      const ball = fireball(0.15);
      ball.rotation.x = -Math.PI / 2;
      orb.add(ball);
      low.add(orb);
    }
    inner.add(up.joint('up' + n), low);

    const th = new Sculpt(0.54).add(sphere(1, 16, 12), coat, [0, 0, 0], [0, 0, 0], [0.135, 0.12, 0.13]).add(flesh(THIGH, 0.135, 0.09, 0.26), coat);
    const sh = new Sculpt(0.54).add(sphere(0.085, 12, 8), coat).add(flesh(SHIN, 0.086, 0.054, 0.36, 0.3), coat);
    const bt = new Sculpt(0.56).add(sphere(1, 14, 10), coat, [0, -0.015, -0.03], [0, 0, 0], [0.074, 0.062, 0.12]);
    const toe = (x: number, z: number, d: number) => bt.limb([x * 0.6, -0.03, z], [x * 1.25, -0.052, z + d * 0.1], 0.038, 0.032, COAT, 8).limb([x * 1.25, -0.05, z + d * 0.1], [x * 1.45, -0.058, z + d * 0.17], 0.028, 0.017, CLAW, 6).limb([x * 1.45, -0.058, z + d * 0.17], [x * 1.5, -0.084, z + d * 0.23], 0.017, 0.001, CLAW, 6);
    for (const x of [-0.065, 0, 0.065]) toe(x, -0.09, -1);
    toe(0, 0.03, 1);
    inner.add(th.joint('th' + n), sh.joint('sh' + n), bt.joint('bt' + n));
  }
  return root;
}

/** How fiercely he burns between techniques (0 = as he comes, up to 1). */
export const setHeat = (mesh: THREE.Group, k: number): void => void (mesh.userData.heat = k);

/** `dir`: which way he moves in his own frame (right, forward), m/s. */
export function poseGriffin(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number, dir: [number, number], heat: number): void {
  const v = (n: string) => p[n] ?? 0;
  const air = Math.min(1, Math.abs(v('turn')));
  const go = Math.min(1, speed / 4) * (1 - air) * (1 - Math.min(1, v('hip') / 0.5));
  const l = Math.hypot(...dir) || 1;
  const [mx, mz] = [dir[0] / l, -dir[1] / l];
  const fwd = dir[1] / l;
  // At speed his wings carry him: long low bounds.
  const run = go * Math.min(1, speed / 11);
  j.rig.rotation.set(-v('spin') * Math.PI * 2, 0, v('tilt') - run * 0.16 * mx);
  j.rig.position.set(0, MIDDLE - v('tilt') * v('tilt') * 0.35, 0);
  const breathe = Math.sin(t * 1.8) * 0.008;
  const hipY = HIP - v('hip') + breathe + (go * 0.012 + run * 0.05) * Math.abs(Math.sin(walk));
  j.body.position.set(0, hipY, 0);
  const twist = v('by') + go * 0.08 * Math.sin(walk);
  j.body.rotation.set(-v('bx') - run * 0.28 * Math.max(0, fwd) + breathe, twist, 0, 'YXZ');
  j.head.rotation.set(v('bx') * 0.75 + run * 0.2 + v('head.x'), -twist * 0.85 + 0.06 * Math.sin(t * 0.8), 0, 'YXZ');
  j.jaw.rotation.x = -v('jaw') * 0.5;
  const beat = Math.min(1, v('fly') + run * 0.55);
  const flap = Math.sin(t * (9 + 3 * v('fly')));
  const lag = Math.sin(t * (9 + 3 * v('fly')) - 0.9);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    j['w1' + n].rotation.set(0.05, s * -(v('wb') + 0.12 + run * 0.25 * Math.max(0, fwd) + 0.12 * beat * lag), s * (0.62 + v('wl') + 0.6 * beat * flap + 0.03 * Math.sin(t * 1.4)), 'YXZ');
    j['w2' + n].rotation.set(0, s * -v('wb') * 0.25, s * (-0.42 - v('wf') * 1.4 + 0.45 * beat * lag));
  }
  for (let i = 0; i < TAIL; i++) j['tl' + i].rotation.set((i < 1 ? 0.75 : i < 5 ? -0.02 : -0.3) + Math.sin(t * 2.1 - i * 0.55) * 0.07 - air * 0.05, (i ? 0 : 0.4) + Math.sin(t * 1.5 - i * 0.5) * 0.12, 0);
  const fire = 1 + heat * 0.8 + v('hot') * 0.7;
  j.crownF.children.forEach((f, i) => f.scale.set(1, fire * (0.85 + 0.3 * Math.sin(t * 17 + i * 2.3)), 1));
  j.tailF.scale.set(fire, fire * (0.9 + 0.2 * Math.sin(t * 15)), fire);
  const orb = v('orb') * (1 + 0.06 * Math.sin(t * 31));
  j.orb.scale.setScalar(Math.max(0.001, orb));
  j.orb.rotation.y = t * 5;
  // The arms: from the shoulders of the turned trunk to where the hands should be.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const at = V(s * SHOULDER.x, SHOULDER.y, SHOULDER.z).applyEuler(j.body.rotation).add(j.body.position);
    const swing = go * 0.22 * Math.sin(walk) * s;
    const to = V(s * HAND.x + v(n + 'x'), HAND.y + v(n + 'y') + Math.abs(swing) * 0.2, HAND.z + v(n + 'z') + swing).applyEuler(j.body.rotation).add(j.body.position);
    reach(j['up' + n], j['lo' + n], at, to, UPPER, FORE, V(s * 0.8, -0.35, 0.7));
  }
  for (const [n, s, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as const) {
    const k = n === 'L' ? 'l' : 'r';
    const c = Math.sin(walk + ph);
    const step = go * (0.2 + 0.3 * run) * c;
    const lift = go * (0.08 + 0.2 * run) * Math.max(0, Math.cos(walk + ph));
    const foot = V(s * 0.15 + v(k + 'x') * (1 - 0.5 * go) + mx * step, 0.085 + v(k + 'y') + lift, v(k + 'z') * (1 - 0.6 * go) + mz * step);
    if (air > 0.5) foot.y += v('hip') * -0.5;
    const end = reach(j['th' + n], j['sh' + n], V(s * 0.115, hipY - 0.03, 0), foot, THIGH, SHIN, V(s * 0.2, 0, -1));
    j['bt' + n].position.copy(end);
    j['bt' + n].rotation.set(Math.min(1.2, (v(k + 'y') * 1.3 + lift * 1.6) * -1), s * -0.2, 0);
  }
}
