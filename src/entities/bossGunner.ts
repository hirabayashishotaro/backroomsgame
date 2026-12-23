/**
 * 橙の遊撃兵: the one boss of human size (after the user's picture): orange
 * hair, a headset with glowing pointed cups, a torn cloak, a high-visibility
 * vest and a light machine gun. Her limbs are solved from where the hands and
 * feet should be, so she can run, slide, kneel, kick and turn over in the air.
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { lathe, mix, noise, Sculpt, sphere, V } from './bossSculpt';

type Pose = Record<string, number>;
type P3 = [number, number, number];

const HAIR = 0xd8551c;
const GREEN = 0x3d4a38;
const PANTS = 0x35372c;
const VEST = 0xc6e02a;
const BLACK = 0x1b1c1e;
const LIT = 0xe8ff4a;

/** Lengths (m): thigh, shin, upper arm, forearm; and the height of the hips. */
const [THIGH, SHIN, UPPER, FORE] = [0.43, 0.42, 0.27, 0.27];
const HIP = 0.88;
/** Where the hands hold the gun (in its own frame; the butt is its origin). */
const GRIP = V(0.0, -0.12, -0.36);
const FOREGRIP = V(-0.01, -0.13, -0.74);
const MIDDLE = 0.95;

export const GUNNER_POSES: Record<string, Pose> = {
  rest: { hip: 0.06, bx: 0.1, ly: 0, lz: -0.1, rz: 0.1 },
  aim: { hip: 0.12, bx: 0.16, lz: -0.2, rz: 0.24, lx: -0.05, rx: 0.06 },
  kneel: { hip: 0.42, bx: 0.1, lz: -0.32, rz: 0.36, rx: 0.02, ry: 0.02 },
  run: { hip: 0.12, bx: 0.42, gx: -0.45, gd: 0.1 },
  crouch: { hip: 0.34, bx: 0.45, lz: -0.14, rz: 0.16, gx: -0.2 },
  // Down on one hip, the leading leg out in front.
  slide: { hip: 0.6, bx: -0.5, lz: -0.86, ly: 0.06, rz: -0.3, rx: 0.16, ry: 0.02, gx: 0.45, 'head.x': 0.35, lean: 0.12 },
  throw: { hip: 0.1, bx: 0.05, by: 0.5, free: 1, hx: -0.3, hy: 0.78, hz: 0.12, lz: -0.3, rz: 0.25, gx: -0.5 },
  toss: { hip: 0.14, bx: 0.35, by: -0.35, free: 1, hx: -0.15, hy: 0.5, hz: -0.55, lz: -0.32, rz: 0.3, gx: -0.5 },
  signal: { hip: 0.02, bx: -0.08, free: 1, hx: -0.2, hy: 1.02, hz: -0.06, 'head.x': 0.2, gx: -0.6 },
  // Butt of the gun: wound up, then across.
  wind: { hip: 0.16, bx: 0.15, by: -0.9, gx: 0.9, gy: -0.6, lz: -0.2, rz: 0.24 },
  strike: { hip: 0.18, bx: 0.3, by: 1.0, gx: 0.2, gy: 1.1, lz: -0.1, rz: 0.34 },
  flip: { turn: 1, hip: 0.1, bx: 0.5, ly: 0.42, ry: 0.42, lz: -0.2, rz: -0.12, gx: -0.1 },
  // Straight up; then head first, cloak streaming.
  soar: { turn: 1, hip: -0.02, bx: -0.1, ly: 0.02, ry: 0.16, lz: 0.02, rz: 0.12, free: 1, hx: -0.16, hy: 0.98, hz: -0.08, gx: -0.8, 'head.x': 0.5 },
  dive: { turn: 1, hip: -0.02, bx: 0.15, ly: 0.12, ry: 0.05, lz: 0.2, rz: 0.12, gx: -0.1, 'head.x': 0.6 },
  // On the rim of the saucer, shooting down.
  perch: { hip: 0.26, bx: 0.3, lz: -0.24, rz: 0.26, lx: -0.06, rx: 0.08, gx: -0.55 },
  land: { hip: 0.5, bx: 0.55, lx: -0.1, rx: 0.14, lz: -0.3, rz: 0.24, gx: -0.4, 'head.x': 0.3 },
  // Footwork: weight thrown to one side, or a tight roll.
  dodgeR: { hip: 0.3, tilt: -0.42, bx: 0.3, lx: -0.28, rx: 0.3, gx: -0.15 },
  dodgeL: { hip: 0.3, tilt: 0.42, bx: 0.3, lx: -0.3, rx: 0.28, gx: -0.15 },
  duck: { hip: 0.52, bx: 0.75, lx: -0.12, rx: 0.12, lz: -0.2, rz: 0.24, 'head.x': 0.5 },
  roar: { hip: 0.16, bx: -0.05, free: 1, hx: -0.17, hy: 0.7, hz: -0.05, 'head.x': 0.25, lx: -0.08, rx: 0.08, gx: -0.7 },
};

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);

function gun(): THREE.Group {
  const M = (x: number, y: number, z: number) => mix(0x2c2e31, 0x4a4d52, 0.6 * noise(x, y, z, 5));
  const s = new Sculpt(0.62);
  // Skeleton stock, receiver, top cover, box of ammunition.
  s.limb([0, 0.03, 0], [0, 0.03, -0.26], 0.018, 0.018, M)
    .limb([0, -0.09, 0], [0, -0.01, -0.24], 0.014, 0.016, M)
    .add(box(0.045, 0.17, 0.03), BLACK, [0, -0.03, 0.005])
    .add(box(0.062, 0.1, 0.34), M, [0, 0.02, -0.4])
    .add(box(0.054, 0.035, 0.3), 0x3a3d42, [0, 0.085, -0.4])
    .add(box(0.032, 0.12, 0.045), BLACK, [0, -0.09, -0.35], [-0.3, 0, 0])
    .add(box(0.1, 0.15, 0.13), 0x26282b, [0.01, -0.12, -0.5])
    .add(box(0.102, 0.02, 0.132), 0x46494e, [0.01, -0.06, -0.5])
    // Vented handguard with rails, foregrip, barrel, front sight, muzzle.
    .add(box(0.06, 0.075, 0.27), 0x303236, [0, 0.03, -0.71])
    .add(box(0.024, 0.02, 0.56), 0x55585e, [0, 0.112, -0.52])
    .add(cyl(0.018, 0.02, 0.11), BLACK, [0, -0.06, -0.74])
    .limb([0, 0.035, -0.84], [0, 0.035, -1.1], 0.014, 0.012, 0x3a3c40)
    .add(cyl(0.02, 0.017, 0.07), BLACK, [0, 0.035, -1.12], [Math.PI / 2, 0, 0])
    .add(box(0.012, 0.075, 0.016), M, [0, 0.08, -0.94]);
  for (let i = 0; i < 6; i++) for (const x of [-0.031, 0.031]) s.add(cyl(0.012, 0.012, 0.004, 8), 0x0a0a0b, [x, 0.045, -0.6 - i * 0.042], [0, 0, Math.PI / 2]);
  // Holographic sight.
  s.add(box(0.05, 0.06, 0.1), 0x222427, [0, 0.15, -0.42]).add(box(0.034, 0.04, 0.004), 0x7affc0, [0, 0.165, -0.472]);
  const g = s.joint('gun');
  // Its small green displays light themselves.
  g.add(new Sculpt(1).add(box(0.003, 0.02, 0.06), 0x4aff8a, [0.033, 0.05, -0.42]).add(box(0.003, 0.018, 0.08), 0x4aff8a, [0.0315, 0.01, -0.7]).add(box(0.003, 0.018, 0.08), 0x4aff8a, [-0.0315, 0.01, -0.7]).joint('gunlight'));
  return g;
}

/** A torn sheet of cloth hanging from the shoulders: ragged below, with holes. */
function cloak(): THREE.BufferGeometry {
  const [n, m] = [16, 16];
  const pos: number[] = [];
  const at = (i: number, j: number): P3 => {
    const u = i / n - 0.5;
    const v = j / m;
    const w = 0.42 + v * 0.36;
    const tear = j === m ? hash01(61, i) * 0.26 : 0;
    return [u * w, -v * 0.98 + tear, 0.1 - Math.abs(u) * Math.abs(u) * 0.5 + v * 0.14 + 0.035 * Math.sin(u * 22 + v * 2) * v];
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < m; j++) {
      if (j > 9 && hash01(62, i, j) < 0.05 + (j - 9) * 0.035) continue;
      const [a, b, c, d] = [at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)];
      pos.push(...a, ...d, ...b, ...b, ...d, ...c);
    }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

export function buildGunner(): THREE.Group {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  rig.position.y = MIDDLE;
  root.add(rig);
  const inner = new THREE.Group();
  inner.position.y = -MIDDLE;
  rig.add(inner);
  const cloth = (base: number) => (x: number, y: number, z: number) => mix(base, 0x14170f, 0.4 * noise(x, y, z, 7) * noise(x * 0.3, y * 0.3, z * 0.3, 8));

  // Trunk: jacket, vest with pouches and reflective bands, scarf.
  const t = new Sculpt(0.62)
    .add(sphere(1, 16, 12), cloth(PANTS), [0, 0.0, 0], [0, 0, 0], [0.165, 0.13, 0.125])
    .add(cyl(0.165, 0.145, 0.42, 16), cloth(GREEN), [0, 0.24, 0], [0, 0, 0], [1, 1, 0.72])
    .add(sphere(1, 16, 10), cloth(GREEN), [0, 0.42, 0], [0, 0, 0], [0.19, 0.09, 0.12])
    .add(cyl(0.176, 0.162, 0.34, 18), (x, y, z) => (Math.abs(y - 0.23) < 0.022 ? 0xc8ccc8 : Math.abs(x) < 0.012 && z < 0 ? 0x5a6a18 : mix(VEST, 0x7d8f1c, 0.55 * noise(x, y, z, 9))), [0, 0.25, 0], [0, 0, 0], [1, 1, 0.76])
    .add(cyl(0.172, 0.17, 0.045, 18), 0x4a4636, [0, 0.06, 0], [0, 0, 0], [1, 1, 0.76])
    .add(new THREE.TorusGeometry(0.075, 0.035, 8, 16).rotateX(Math.PI / 2), 0x25272a, [0, 0.51, -0.01], [0, 0, 0], [1.1, 1.2, 1]);
  for (let i = 0; i < 4; i++) {
    const a = (i - 1.5) * 0.46;
    t.add(box(0.07, 0.1, 0.045), mix(VEST, 0x8a9a22, i % 2 ? 0.45 : 0.25), [Math.sin(a) * 0.17, 0.13, -Math.cos(a) * 0.14], [0, -a, 0]).add(box(0.072, 0.03, 0.05), 0x9aae24, [Math.sin(a) * 0.17, 0.17, -Math.cos(a) * 0.14], [0, -a, 0]);
  }
  for (const s of [-1, 1]) t.limb([s * 0.1, 0.46, -0.06], [s * 0.115, 0.1, -0.135], 0.018, 0.018, s > 0 ? 0x4a4636 : 0xb8bcb8, 6).add(box(0.07, 0.11, 0.05), 0x47493a, [s * 0.17, 0.0, 0.04]);
  const body = t.joint('body', [0, HIP, 0]);
  inner.add(body);
  const cape = new Sculpt(0.6).add(cloak(), (x, y, z) => mix(0x3a3836, 0x1c1b1b, 0.5 * noise(x, y, z, 12) + (y < -0.8 ? 0.35 : 0))).add(new THREE.TorusGeometry(0.15, 0.045, 7, 18, Math.PI * 1.3).rotateX(Math.PI / 2).rotateY(0.45), 0x343230, [0, 0.0, 0.0], [0, 0, 0], [1.1, 0.9, 0.8]).joint('cape', [0, 0.47, 0.02]);
  body.add(cape);

  // Head: face, orange hair, the headset.
  const h = new Sculpt(0.72);
  h.add(sphere(1, 22, 18), (x, y, z) => (noise(x, y, z, 13) > 0.94 ? 0xb98a72 : 0xf0cdb4), [0, 0.1, 0], [0, 0, 0], [0.088, 0.112, 0.098])
    .add(sphere(1, 14, 10), 0xf0cdb4, [0, 0.035, -0.032], [0, 0, 0], [0.056, 0.05, 0.058])
    .add(cyl(0.042, 0.048, 0.1), 0xe2b89c, [0, -0.02, 0.012])
    .add(new THREE.ConeGeometry(0.011, 0.03, 6), 0xe8bfa4, [0, 0.086, -0.1], [0.35, 0, 0])
    .add(box(0.032, 0.006, 0.006), 0xb8685a, [0, 0.043, -0.09]);
  for (const s of [-1, 1])
    h.add(sphere(1, 10, 8), 0xffffff, [s * 0.034, 0.107, -0.087], [0, s * -0.25, 0], [0.018, 0.01, 0.008])
      .add(sphere(1, 10, 8), 0x3a6ab0, [s * 0.034, 0.107, -0.094], [0, 0, 0], [0.0085, 0.0095, 0.004])
      .add(sphere(1, 8, 6), 0x0c0c10, [s * 0.034, 0.107, -0.0975], [0, 0, 0], [0.0042, 0.005, 0.002])
      .add(box(0.036, 0.005, 0.006), 0x4a2416, [s * 0.034, 0.121, -0.094], [0, s * -0.25, s * -0.05])
      .add(box(0.036, 0.007, 0.006), 0x9a4218, [s * 0.034, 0.136, -0.092], [0, s * -0.25, s * -0.1]);
  const strand = (x: number, y: number, z: number) => mix(HAIR, noise(x, 0, z, 14) > 0.5 ? 0xf58a3a : 0x9a3410, 0.6 * noise(x, y * 0.2, z, 15));
  h.add(new THREE.SphereGeometry(1, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.56).rotateX(0.42), strand, [0, 0.12, 0.012], [0, 0, 0], [0.104, 0.118, 0.112]);
  for (let i = 0; i < 15; i++) {
    // The fringe.
    const a = (i / 14 - 0.5) * 2.0;
    const y = 0.128 + 0.012 * hash01(63, i) - (Math.abs(a) > 0.8 ? 0.012 : 0);
    h.tube([[Math.sin(a) * 0.055, 0.226, -Math.cos(a) * 0.052], [Math.sin(a) * 0.1, 0.19, -Math.cos(a) * 0.1], [Math.sin(a) * 0.104, y, -Math.cos(a) * 0.106]], 0.0105, i % 3 ? HAIR : 0xee7a30, 6, 5);
  }
  for (const s of [-1, 1])
    for (let i = 0; i < 5; i++) h.tube([[s * 0.085, 0.18, -0.055 + i * 0.018], [s * 0.106, 0.08, -0.066 + i * 0.02], [s * (0.1 + 0.012 * (i % 2)), -0.04 - 0.05 * hash01(64, i), -0.07 + i * 0.022], [s * (0.115 + 0.01 * i), -0.15 - 0.07 * hash01(65, i), -0.085 + i * 0.03]], 0.011, i % 2 ? HAIR : 0xe86c26, 10, 5);
  h.add(new THREE.TorusGeometry(0.122, 0.013, 7, 24, Math.PI), BLACK, [0, 0.118, 0.0], [0, 0, 0], [1, 1.02, 1.9]);
  for (const s of [-1, 1]) h.add(cyl(0.052, 0.056, 0.035, 18), BLACK, [s * 0.112, 0.105, 0.0], [0, 0, Math.PI / 2]).add(new THREE.ConeGeometry(0.056, 0.085, 4).rotateY(Math.PI / 4), 0x26282a, [s * 0.168, 0.105, 0.0], [0, 0, -s * (Math.PI / 2)]);
  const head = h.joint('head', [0, 0.53, -0.01]);
  const lamps = new Sculpt(1);
  for (const s of [-1, 1]) {
    lamps.add(new THREE.TorusGeometry(0.049, 0.005, 5, 20), LIT, [s * 0.132, 0.105, 0], [0, Math.PI / 2, 0]);
    // Rows of small lights on the faces of the pointed cups.
    for (let r = 0; r < 4; r++) for (let c = -r; c <= r; c++) for (const f of [-1, 1]) lamps.add(sphere(0.0036, 6, 4), 0xffd83a, [s * (0.192 - r * 0.015), 0.105 + c * 0.0085, f * (0.012 + r * 0.0098)]);
  }
  head.add(lamps.joint('lamps'));
  body.add(head);
  const tail = new Sculpt(0.7);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const [x, z] = [Math.cos(a) * 0.026, Math.sin(a) * 0.022];
    tail.tube([[x * 0.5, 0, z * 0.5], [x * 1.4, -0.03, 0.07 + z], [x * 2.0, -0.2, 0.1 + z * 1.5], [x * 1.6, -0.4 - 0.1 * hash01(66, i), 0.09 + z * 2]], 0.0145, i % 3 ? HAIR : 0xf08034, 12, 5);
  }
  tail.add(new THREE.TorusGeometry(0.024, 0.009, 6, 12), BLACK, [0, 0, 0.012]);
  head.add(tail.joint('tail', [0, 0.17, 0.1]));
  body.add(gun());

  // Limbs hang down from their own origin; the pose code turns them.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const up = new Sculpt(0.6).limb([0, 0.02, 0], [0, -UPPER, 0], 0.056, 0.045, cloth(GREEN), 10).add(sphere(0.06, 12, 8), cloth(GREEN)).add(box(0.03, 0.09, 0.085), 0x4c5a44, [s * 0.04, -0.12, 0]);
    const lo = new Sculpt(0.6).add(sphere(0.046, 10, 8), cloth(GREEN)).limb([0, 0, 0], [0, -FORE + 0.06, 0], 0.045, 0.036, cloth(GREEN), 10).add(cyl(0.041, 0.041, 0.035), 0x2c3528, [0, -FORE + 0.07, 0]).add(sphere(1, 12, 8), 0x202225, [0, -FORE - 0.01, 0], [0, 0, 0], [0.036, 0.05, 0.036]).limb([0, -FORE - 0.02, -0.02], [0, -FORE - 0.05, -0.035], 0.015, 0.012, 0xf0cdb4, 6);
    body.add(up.joint('up' + n), lo.joint('lo' + n));
    const th = new Sculpt(0.6).limb([0, 0.03, 0], [0, -THIGH, 0], 0.088, 0.062, cloth(PANTS), 12).add(box(0.05, 0.13, 0.1), 0x3f4133, [s * 0.066, -0.2, 0]).add(cyl(0.08, 0.077, 0.025, 12), 0x24251f, [0, -0.14, 0]);
    const sh = new Sculpt(0.6).add(sphere(0.062, 12, 8), cloth(PANTS)).add(box(0.09, 0.12, 0.04), 0x2a2c2c, [0, -0.01, -0.055]).limb([0, 0, 0], [0, -SHIN + 0.12, 0], 0.06, 0.05, cloth(PANTS), 12).limb([0, -SHIN + 0.15, 0], [0, -SHIN, 0], 0.055, 0.05, BLACK, 12);
    const bt = new Sculpt(0.6).add(box(0.09, 0.055, 0.25), BLACK, [0, -0.045, -0.05]).add(sphere(1, 12, 8), 0x232427, [0, -0.02, -0.07], [0, 0, 0], [0.05, 0.05, 0.11]).add(box(0.094, 0.018, 0.255), 0x4a4a44, [0, -0.072, -0.05]);
    inner.add(th.joint('th' + n), sh.joint('sh' + n), bt.joint('bt' + n));
  }
  // The flash at the muzzle.
  const fl = new Sculpt(1);
  for (let i = 0; i < 5; i++) fl.add(new THREE.ConeGeometry(0.035, 0.24, 5).translate(0, 0.12, 0), i % 2 ? 0xfff6c0 : 0xffc040, [0, 0, 0], [-Math.PI / 2 + (i ? 0.45 * Math.cos(i * 1.57) : 0), 0, i ? 0.45 * Math.sin(i * 1.57) : 0]);
  const flash = fl.joint('flash', [0, 0.035, -1.16]);
  root.traverse((o) => {
    if (o.name === 'gun') o.add(flash);
  });
  return root;
}

/** The flying saucer she comes on (about 6 m across; its deck is at y = 0). */
export function buildSaucer(): THREE.Group {
  const metal = (x: number, y: number, z: number) => mix(0xaab4bc, 0x4c565e, (Math.floor((Math.atan2(x, z) / Math.PI) * 9) % 2 ? 0.55 : 0.15) + 0.25 * noise(x, y, z, 31));
  const s = new Sculpt(0.6)
    .add(lathe([[0.02, -0.95], [0.75, -0.9], [1.15, -0.62], [2.1, -0.4], [2.95, -0.16], [3.0, -0.08], [2.5, 0.0], [0.02, 0.0]], 54), metal)
    .add(new THREE.TorusGeometry(2.97, 0.07, 7, 60).rotateX(Math.PI / 2), 0x2a3036, [0, -0.12, 0])
    .add(new THREE.CylinderGeometry(1.0, 1.0, 0.03, 36), 0x2c3238, [0, 0.01, 0]);
  const g = s.joint('hull');
  const l = new Sculpt(1).add(new THREE.TorusGeometry(1.0, 0.035, 6, 40).rotateX(Math.PI / 2), LIT, [0, 0.02, 0]).add(new THREE.CylinderGeometry(0.62, 0.45, 0.08, 24), 0xffb060, [0, -0.95, 0]);
  for (let i = 0; i < 18; i++) {
    const a = (i / 18) * Math.PI * 2;
    l.add(sphere(0.09, 10, 8), i % 3 ? 0xffa040 : LIT, [Math.cos(a) * 2.55, -0.32, Math.sin(a) * 2.55]);
  }
  g.add(l.joint('lights'));
  // (Stays in sight when she vanishes.)
  g.userData.own = g.children[1].userData.own = true;
  const out = new THREE.Group();
  out.name = 'saucer';
  out.add(g);
  return out;
}

const DOWN = V(0, -1, 0);
/** Two bones from `a` toward `t`, bending toward `pole`. Returns where they end. */
export function reach(upper: THREE.Object3D, lower: THREE.Object3D, a: THREE.Vector3, t: THREE.Vector3, l1: number, l2: number, pole: THREE.Vector3): THREE.Vector3 {
  const d = t.clone().sub(a);
  const len = Math.max(0.05, Math.min(l1 + l2 - 0.002, d.length()));
  if (d.lengthSq() < 1e-8) d.copy(DOWN);
  d.normalize();
  const x = Math.max(-l1, Math.min(l1, (l1 * l1 - l2 * l2 + len * len) / (2 * len)));
  const side = pole.clone().addScaledVector(d, -pole.dot(d));
  if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
  side.normalize();
  const mid = a.clone().addScaledVector(d, x).addScaledVector(side, Math.sqrt(Math.max(0, l1 * l1 - x * x)));
  const end = a.clone().addScaledVector(d, len);
  upper.position.copy(a);
  upper.quaternion.setFromUnitVectors(DOWN, mid.clone().sub(a).normalize());
  lower.position.copy(mid);
  lower.quaternion.setFromUnitVectors(DOWN, end.clone().sub(mid).normalize());
  return end;
}

/** `dir`: which way she moves in her own frame (right, forward), m/s. */
export function poseGunner(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number, dir: [number, number]): void {
  const v = (n: string) => p[n] ?? 0;
  const air = Math.min(1, Math.abs(v('turn')));
  const go = Math.min(1, speed / 3) * (1 - air) * (1 - Math.min(1, v('hip') / 0.45));
  const h = Math.hypot(...dir) || 1;
  const [mx, mz] = [dir[0] / h, -dir[1] / h];
  const fwd = dir[1] / h;
  const run = go * Math.min(1, speed / 6);
  // Turning over: once round about her middle while `spin` runs from 0 to 1.
  j.rig.rotation.set(-v('spin') * Math.PI * 2, 0, v('tilt') - run * 0.14 * mx);
  const breathe = Math.sin(t * 2.1) * 0.006;
  const hipY = HIP - v('hip') + breathe + run * 0.03 * Math.abs(Math.sin(walk)) - v('lean') * 0.2;
  j.rig.position.set(0, MIDDLE - v('tilt') * v('tilt') * 0.35, 0);
  j.body.position.set(0, hipY, 0);
  const twist = -0.3 + v('by');
  j.body.rotation.set(-v('bx') - run * 0.16 * Math.max(0, fwd) + breathe, twist + run * 0.06 * Math.sin(walk), 0, 'YXZ');
  j.head.rotation.set(v('bx') * 0.75 + run * 0.12 + v('head.x'), -twist * 0.9, 0, 'YXZ');
  j.tail.rotation.set(-run * 0.75 * Math.max(0.2, fwd) - air * 0.6 + Math.sin(t * 3 + walk) * 0.08, 0, Math.sin(t * 2.3) * 0.08 - run * 0.4 * mx);
  j.cape.rotation.set(-run * 0.55 * Math.max(0.25, fwd) - air * 0.8 - v('bx') * 0.45 + Math.sin(t * 2.6) * 0.05 - Math.min(0.25, v('hip')), 0, -run * 0.35 * mx + Math.sin(t * 1.9) * 0.03);
  // The gun looks ahead whatever the trunk does; recoil shakes it.
  const kickBack = v('fire') > 0.05 ? Math.sin(t * 95) * 0.012 * v('fire') : 0;
  j.gun.position.set(0.125, 0.37 - v('gd'), -0.09 + Math.abs(kickBack));
  j.gun.rotation.set(v('bx') + v('gx') + run * 0.14 * Math.max(0, fwd) + kickBack, -twist + v('gy'), 0, 'YXZ');
  j.flash.scale.setScalar(v('fire') > 0.3 ? 0.6 + 0.7 * Math.abs(Math.sin(t * 57)) : 0.001);
  j.flash.rotation.z = t * 40;
  const hold = (q: THREE.Vector3) => q.clone().applyEuler(j.gun.rotation).add(j.gun.position);
  reach(j.upR, j.loR, V(0.185, 0.43, 0), hold(GRIP), UPPER, FORE, V(0.8, -0.8, 0.4));
  const free = Math.min(1, v('free'));
  const left = hold(FOREGRIP).lerp(V(v('hx'), v('hy'), v('hz')), free);
  reach(j.upL, j.loL, V(-0.185, 0.43, 0), left, UPPER, FORE, V(-0.8, -0.7, 0.2));
  for (const [n, s, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as const) {
    const k = n === 'L' ? 'l' : 'r';
    // A step: forward through the air, back along the ground.
    const c = Math.sin(walk + ph);
    const step = go * (0.16 + 0.26 * run) * c;
    const lift = go * (0.07 + 0.17 * run) * Math.max(0, Math.cos(walk + ph));
    const foot = V(s * 0.115 + v(k + 'x') * (1 - 0.5 * go) + mx * step, 0.085 + v(k + 'y') + lift, v(k + 'z') * (1 - 0.6 * go) + mz * step);
    const end = reach(j['th' + n], j['sh' + n], V(s * 0.09, hipY - 0.03, 0), foot, THIGH, SHIN, V(s * 0.12, 0, -1));
    j['bt' + n].position.copy(end);
    // Toes follow the shin when the foot is off the ground.
    j['bt' + n].rotation.set(Math.min(1.1, (v(k + 'y') * 1.1 + lift * 1.6) * (v(k + 'z') < -0.5 ? 1.2 : -1)), s * -0.15, 0);
  }
}
