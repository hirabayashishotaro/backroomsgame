/** The body of a boss put together at random (bossGenome.ts): parts, colours and shared poses. */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import type { BossGenome } from './bossGenome';
import { lathe, mix, noise, Sculpt, sphere, type Paint } from './bossSculpt';

type Pose = Record<string, number>;
type P3 = [number, number, number];
const TAU = Math.PI * 2;

/** Arms: x raises forward, z raises sideways (for the left arm it is mirrored). */
export const RANDOM_POSES: Record<string, Pose> = {
  rest: { 'arm.z': 0.25, 'arm.x': 0.15 },
  raise: { 'arm.z': 2.5, 'arm.x': 0.3, 'head.x': 0.2, spread: 0.6 },
  aim: { 'arm.x': 1.55, 'arm.z': 0.1, 'body.x': 0.1 },
  cast: { 'arm.x': 1.3, 'arm.z': 0.9, 'head.x': 0.12, spread: 0.8 },
  wind: { 'body.y': 1.15, 'arm.x': 1.3, 'arm.z': 1.1 },
  cut: { 'body.y': -1.25, 'arm.x': 1.3, 'arm.z': 0.8, 'body.x': 0.2 },
  lift: { 'arm.x': 3.0, 'arm.z': 0.25, 'body.x': -0.25, spread: 0.5 },
  slam: { 'arm.x': 0.9, 'arm.z': 0.2, 'body.x': 0.5, squat: 0.3 },
  coil: { 'body.x': 0.35, squat: 0.35, 'arm.x': -0.5, 'arm.z': 0.6 },
  dash: { 'body.x': 0.55, 'arm.x': -0.9, 'arm.z': 0.5, 'head.x': -0.35, spread: 0.2 },
  fly: { 'arm.z': 1.9, 'body.x': 0.2, spread: 1 },
  roar: { 'arm.z': 2.0, 'arm.x': -0.2, 'body.x': -0.25, 'head.x': 0.35, spread: 1 },
};

function painter(g: BossGenome): (x: number, y: number, z: number) => number {
  const { color: a, second: b, seed } = g;
  const s = seed % 97;
  switch (g.pattern) {
    case 'stripes':
      return (x, y, z) => mix(a, b, (Math.sin(y * 9 + Math.sin(Math.atan2(x, z) * 2 + s)) > 0.2 ? 0.95 : 0.05) + 0.12 * noise(x, y, z, s));
    case 'spots':
      return (x, y, z) => mix(a, b, hash01(s, Math.round(x * 4), Math.round(y * 4), Math.round(z * 4)) > 0.68 ? 0.95 : 0.12 * noise(x, y, z, s));
    case 'scales':
      return (x, y, z) => mix(a, b, 0.5 + 0.5 * Math.sin(y * 16 + Math.floor(Math.atan2(x, z) * 5) * Math.PI) - 0.15 * noise(x, y, z, s));
    case 'veins':
      return (x, y, z) => (Math.abs(Math.sin(x * 5 + Math.sin(y * 4) * 1.6) * Math.sin(y * 5 + Math.cos(z * 5) * 1.5)) < 0.09 ? g.glow : mix(a, b, 0.3 * noise(x, y, z, s)));
    case 'patch':
      return (x, y, z) => mix(a, b, Math.floor(hash01(s, Math.floor(x * 2.2), Math.floor(y * 2.2), Math.floor(z * 2.2)) * 4) / 3);
    case 'gradient':
      return (x, y, z) => mix(a, b, 0.5 + y * 0.32 + 0.12 * (noise(x, y, z, s) - 0.5));
    default:
      return (x, y, z) => mix(a, b, 0.35 * noise(x, y, z, s));
  }
}

const cone = (r: number, h: number, n = 8) => new THREE.ConeGeometry(r, h, n);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** One leg from the hip (its origin) to the ground, knee pushed out by `out`. */
function leg(paint: Paint, trim: number, H: number, r: number, knee: P3, foot: P3): Sculpt {
  const s = new Sculpt(0.58);
  s.add(sphere(r * 1.15, 14, 10), paint).limb([0, 0, 0], knee, r, r * 0.72, paint, 10).add(sphere(r * 0.85, 12, 8), trim, knee);
  const a: P3 = [foot[0], -H + 0.18, foot[2] + 0.08];
  return s.limb(knee, a, r * 0.72, r * 0.5, paint, 10).add(sphere(1, 14, 8), trim, [foot[0], -H + 0.12, foot[2] - r * 0.4], [0, 0, 0], [r * 0.85, 0.13, r * 1.35]);
}

function head(g: BossGenome, k: number): Sculpt {
  const paint = painter(g);
  const s = new Sculpt(0.66);
  const eyes = (y: number, z: number, d: number, r: number, c = g.glow) => {
    for (const q of [-1, 1]) s.add(sphere(r, 12, 8), c, [q * d, y, z], [0, 0, 0], [1, 1, 0.5]);
  };
  s.limb([0, -0.15, 0.02], [0, 0.2, 0], 0.2, 0.17, paint);
  switch (g.head) {
    case 'skull':
      s.add(sphere(1, 22, 16), (x, y, z) => mix(0xefe6d0, 0xa89878, 0.5 * noise(x, y, z, k)), [0, 0.62, 0.03], [0, 0, 0], [0.42, 0.42, 0.48])
        .add(box(0.4, 0.24, 0.34), 0xe2d8be, [0, 0.27, -0.2])
        .add(cone(0.07, 0.16, 3), 0x15110e, [0, 0.46, -0.44], [0.2, 0, 0]);
      for (const q of [-1, 1]) s.add(sphere(0.13, 14, 10), 0x100c0a, [q * 0.17, 0.62, -0.36], [0, 0, 0], [1, 1, 0.6]).add(sphere(0.05, 10, 8), g.glow, [q * 0.17, 0.62, -0.43]);
      for (let i = 0; i < 7; i++) s.add(box(0.04, 0.11, 0.03), 0xfffaf0, [-0.15 + i * 0.05, 0.27, -0.38]);
      break;
    case 'eye':
      s.add(sphere(0.56, 28, 20), (x, y, z) => mix(0xf4eee4, 0xc05a4a, noise(x, y, z, k) > 0.86 ? 0.6 : 0.04), [0, 0.58, 0])
        .add(sphere(0.3, 20, 14), g.glow, [0, 0.58, -0.36], [0, 0, 0], [1, 1, 0.75])
        .add(sphere(0.14, 16, 12), 0x0a0808, [0, 0.58, -0.53], [0, 0, 0], [0.55, 1.15, 0.6])
        .add(new THREE.SphereGeometry(0.6, 26, 10, 0, TAU, 0, Math.PI * 0.34), paint, [0, 0.58, 0], [-0.25, 0, 0]);
      break;
    case 'mask':
      s.add(sphere(1, 20, 14), paint, [0, 0.55, 0.08], [0, 0, 0], [0.42, 0.52, 0.4])
        .add(sphere(1, 24, 18), (x) => (Math.abs(x) < 0.02 ? 0x2a2420 : 0xf2ece0), [0, 0.54, -0.12], [0, 0, 0], [0.4, 0.55, 0.3])
        .add(new THREE.TorusGeometry(0.17, 0.02, 5, 18, Math.PI).rotateZ(Math.PI), 0x2a1a18, [0, 0.38, -0.4], [0.25, 0, 0]);
      for (const q of [-1, 1]) s.add(sphere(0.1, 14, 8), 0x140f0d, [q * 0.16, 0.62, -0.37], [0, 0, q * 0.35], [1.2, 0.45, 0.5]).add(sphere(0.035, 8, 6), g.glow, [q * 0.16, 0.62, -0.42]).limb([q * 0.2, 0.52, -0.38], [q * 0.22, 0.2, -0.3], 0.016, 0.01, g.accent, 5);
      break;
    case 'screen':
      s.add(box(1.0, 0.82, 0.6), paint, [0, 0.6, 0.02]).add(box(0.84, 0.64, 0.04), 0x0c0e12, [0, 0.62, -0.29]);
      for (let i = 0; i < 12; i++) for (let l = 0; l < 9; l++) if (hash01(71, k, i, l) > 0.45) s.add(box(0.058, 0.05, 0.02), hash01(72, i, l) > 0.6 ? 0xffffff : g.glow, [-0.36 + i * 0.066, 0.36 + l * 0.066, -0.315]);
      for (const q of [-1, 1]) s.limb([q * 0.1, 1.0, 0], [q * 0.38, 1.38, 0.05], 0.02, 0.012, 0x9a9a9a, 5);
      break;
    case 'lantern':
      s.add(lathe([[0.16, 0.12], [0.46, 0.3], [0.52, 0.6], [0.44, 0.92], [0.16, 1.06]], 20), (_x, y) => (Math.sin(y * 42) > 0.55 ? g.accent : mix(g.glow, 0xffffff, 0.45)))
        .add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), 0x1c1a18, [0, 1.08, 0])
        .add(new THREE.CylinderGeometry(0.2, 0.2, 0.09, 14), 0x1c1a18, [0, 0.12, 0]);
      for (const q of [-1, 1]) s.add(sphere(0.09, 12, 8), 0x120e0c, [q * 0.18, 0.66, -0.47], [0, 0, 0], [1, 1.3, 0.4]);
      s.add(sphere(0.14, 14, 8), 0x120e0c, [0, 0.4, -0.45], [0, 0, 0], [1.4, 0.45, 0.5]);
      break;
    case 'beak':
      s.add(sphere(1, 20, 14), paint, [0, 0.6, 0.02], [0, 0, 0], [0.38, 0.4, 0.44]).add(cone(0.24, 1.15, 10), g.accent, [0, 0.5, -0.78], [-Math.PI / 2 - 0.12, 0, 0], [1, 1, 0.75]);
      eyes(0.7, -0.22, 0.28, 0.11, 0xf6f0e0);
      eyes(0.7, -0.29, 0.3, 0.055, 0x0c0a08);
      for (let i = 0; i < 7; i++) s.add(cone(0.05, 0.5, 5), i % 2 ? g.accent : g.second, [0, 0.95 - Math.abs(i - 3) * 0.02, -0.1 + i * 0.08], [0.25 + i * 0.12, 0, 0]);
      break;
    case 'bloom':
      s.add(sphere(0.27, 16, 12), 0x2a1c14, [0, 0.6, -0.16]);
      for (let w = 0; w < 2; w++) for (let i = 0; i < 9; i++) {
        const a = ((i + w * 0.5) / 9) * TAU;
        s.add(sphere(1, 12, 8), w ? g.accent : mix(g.accent, 0xffffff, 0.35), [Math.cos(a) * 0.42, 0.6 + Math.sin(a) * 0.42, -0.06 + w * 0.1], [0, 0, a], [0.3, 0.14, 0.05]);
      }
      eyes(0.66, -0.4, 0.1, 0.05);
      for (let i = 0; i < 12; i++) s.add(sphere(0.022, 6, 4), g.glow, [Math.cos(i * 2.4) * 0.02 * i * 0.9, 0.6 + Math.sin(i * 2.4) * 0.02 * i * 0.9, -0.42]);
      break;
    case 'helm':
      s.add(lathe([[0.36, 0.1], [0.43, 0.35], [0.45, 0.65], [0.3, 0.98], [0.02, 1.1]], 22), (x, y, z) => mix(0x9a9ea6, 0x4a4e58, 0.6 * noise(x, y, z, k)))
        .add(box(0.62, 0.07, 0.14), 0x08080a, [0, 0.62, -0.38])
        .add(box(0.06, 0.42, 0.12), g.accent, [0, 0.4, -0.4]);
      eyes(0.62, -0.46, 0.14, 0.04);
      for (let i = 0; i < 9; i++) s.add(cone(0.07, 0.42, 5), g.accent, [0, 1.12 - Math.pow(i / 9, 2) * 0.35, -0.14 + i * 0.075], [0.15 + i * 0.14, 0, 0]);
      break;
  }
  for (let i = 0; i < g.horns; i++) {
    const side = g.horns === 1 ? 0 : g.horns === 3 && i === 2 ? 0 : i % 2 ? 1 : -1;
    const y = 0.95;
    const horn = (_x: number, yy: number) => (Math.floor(yy * 14) % 2 ? 0xe6dcc4 : mix(g.accent, 0x2a2018, 0.4));
    if (side) s.tube([[side * 0.24, y - 0.08, 0], [side * 0.52, y + 0.18, 0.02], [side * 0.62, y + 0.55, 0.12], [side * 0.46, y + 0.86, 0.04]], 0.065, horn, 14, 8);
    else s.add(cone(0.1, 0.75, 9), horn, [0, y + 0.3, -0.12], [-0.3, 0, 0]);
  }
  return s;
}

function torso(g: BossGenome): Sculpt {
  const s = new Sculpt(0.58);
  const paint = painter(g);
  const T = g.shoulderY - g.hipY;
  const w = g.half;
  switch (g.torso) {
    case 'barrel':
      s.add(lathe([[0.4, -0.1], [w * 0.85, T * 0.15], [w, T * 0.45], [w * 0.95, T * 0.8], [w * 0.5, T * 1.02], [0.12, T * 1.06]], 32), paint, [0, 0, 0], [0, 0, 0], [1, 1, 0.82]);
      for (const y of [0.25, 0.7]) s.add(new THREE.TorusGeometry(w * 0.98, 0.05, 7, 34).rotateX(Math.PI / 2), g.accent, [0, T * y, 0], [0, 0, 0], [1, 1, 0.84]);
      break;
    case 'ribs':
      s.tube([[0, -0.1, 0.18], [0, T * 0.4, 0.3], [0, T * 0.8, 0.18], [0, T * 1.05, 0]], 0.17, paint, 16, 9);
      for (let i = 0; i < 6; i++) {
        const y = T * (0.28 + i * 0.125);
        const q = w * (0.75 + 0.3 * Math.sin((i / 5) * Math.PI));
        for (const e of [-1, 1]) s.tube([[0, y, 0.28], [e * q, y - 0.02, 0.1], [e * q * 0.85, y - 0.14, -0.38], [e * 0.1, y - 0.2, -0.52]], 0.065, paint, 14, 7);
      }
      s.add(sphere(0.34, 18, 14), g.glow, [0, T * 0.6, -0.05]).add(sphere(1, 14, 10), paint, [0, 0, 0.1], [0, 0, 0], [w * 0.62, 0.24, 0.36]).limb([-w, T * 0.97, 0], [w, T * 0.97, 0], 0.13, 0.13, paint);
      break;
    case 'box':
      s.add(new THREE.BoxGeometry(w * 1.9, T, w * 1.35, 9, 9, 7), paint, [0, T * 0.5, 0]).add(box(w * 1.3, T * 0.5, 0.06), g.accent, [0, T * 0.56, -w * 0.7]);
      for (let i = 0; i < 9; i++) s.add(sphere(0.07, 10, 8), i % 4 === 0 ? g.glow : 0x241f1c, [((i % 3) - 1) * w * 0.38, T * (0.4 + Math.floor(i / 3) * 0.16), -w * 0.72]);
      break;
    case 'orb':
      s.add(sphere(1, 30, 22), paint, [0, T * 0.5, 0], [0, 0, 0], [w, T * 0.56, w * 0.95]);
      for (let i = 0; i < 9; i++) {
        const a = hash01(73, g.seed, i) * TAU;
        const y = 0.25 + hash01(74, g.seed, i) * 0.55;
        const q = Math.sin(y * Math.PI);
        s.add(sphere(0.06 + hash01(75, g.seed, i) * 0.09, 12, 8), i % 3 ? g.accent : g.glow, [Math.sin(a) * w * q, T * y, -Math.abs(Math.cos(a)) * w * 0.95 * q]);
      }
      break;
    case 'tower':
      for (let i = 0; i < 4; i++) s.add(new THREE.CylinderGeometry(w * (0.92 - i * 0.05), w * (1.04 - i * 0.05), T * 0.25, 10, 3), paint, [0, T * (0.125 + i * 0.25), 0]).add(new THREE.CylinderGeometry(w * 1.12, w * 1.12, 0.09, 10), g.accent, [0, T * (i + 1) * 0.25, 0]);
      for (let i = 0; i < 6; i++) s.add(box(0.13, 0.24, 0.05), g.glow, [((i % 2) - 0.5) * 0.44, T * (0.13 + Math.floor(i / 2) * 0.25), -w * 0.95]);
      break;
    case 'bell':
      s.add(lathe([[w * 1.12, -0.12], [w * 0.98, T * 0.2], [w * 0.72, T * 0.6], [w * 0.62, T * 0.88], [0.3, T * 1.03], [0.05, T * 1.05]], 34), paint);
      for (const y of [0.0, 0.55, 0.82]) s.add(new THREE.TorusGeometry(w * (y < 0.1 ? 1.09 : y < 0.6 ? 0.79 : 0.66), 0.045, 6, 34).rotateX(Math.PI / 2), g.accent, [0, T * y, 0]);
      break;
  }
  return s.limb([-w * 0.95, T * 0.95, 0], [w * 0.95, T * 0.95, 0], 0.19, 0.19, paint);
}

function arm(g: BossGenome, side: number, len: number): Sculpt {
  const paint = painter(g);
  const s = new Sculpt(0.6);
  const elbow: P3 = [side * 0.2, -len * 0.5, 0.1];
  const wrist: P3 = [side * 0.08, -len, -0.16];
  s.add(sphere(0.27, 16, 12), g.accent).limb([0, 0, 0], elbow, 0.19, 0.14, paint, 10).add(sphere(0.16, 12, 8), g.accent, elbow).limb(elbow, wrist, 0.15, 0.11, paint, 10);
  const [x, y, z] = wrist;
  switch (g.hand) {
    case 'claw':
      s.add(sphere(0.19, 14, 10), paint, wrist);
      for (let i = 0; i < 4; i++) s.tube([[x + (i - 1.5) * 0.09, y - 0.08, z - 0.05], [x + (i - 1.5) * 0.15, y - 0.36, z - 0.22], [x + (i - 1.5) * 0.13, y - 0.62, z - 0.12]], 0.045, i % 2 ? 0xf0e8d4 : 0xd8ccb0, 9, 6);
      break;
    case 'blade':
      s.add(sphere(0.15, 12, 8), g.accent, wrist).add(new THREE.CylinderGeometry(0.17, 0.01, 1.7, 4, 2).rotateY(Math.PI / 4), (_x, yy) => mix(0xe4e6ea, g.glow, Math.max(0, -yy - len - 0.7)), [x, y - 0.92, z], [0, 0, 0], [0.3, 1, 1.1]);
      break;
    case 'hammer':
      s.limb([x, y + 0.1, z], [x, y - 0.55, z - 0.05], 0.09, 0.09, 0x5a4a3a).add(new THREE.CylinderGeometry(0.36, 0.36, 0.86, 14).rotateX(Math.PI / 2), (_x, _y, zz) => (Math.abs(zz - z) > 0.33 ? g.accent : 0x5a5e66), [x, y - 0.72, z - 0.05]);
      break;
    case 'orb':
      s.add(sphere(0.12, 12, 8), paint, wrist).add(sphere(0.3, 18, 14), g.glow, [x, y - 0.34, z]).add(new THREE.TorusGeometry(0.38, 0.03, 6, 24), g.accent, [x, y - 0.34, z], [1.2, 0, 0]);
      break;
    case 'lash':
      for (let i = 0; i < 3; i++) s.tube([[x, y, z], [x + (i - 1) * 0.2, y - 0.35, z - 0.12], [x + (i - 1) * 0.34, y - 0.8, z + 0.12], [x + (i - 1) * 0.26, y - 1.05, z - 0.1]], 0.06 - i * 0.006, i === 1 ? g.accent : paint, 14, 7);
      break;
  }
  return s;
}

function backPiece(g: BossGenome): THREE.Group[] {
  const T = g.shoulderY - g.hipY;
  const y = T * 0.8;
  if (g.back === 'wings') {
    // Two joints, so that they can spread.
    return [-1, 1].map((e) => {
      const s = new Sculpt(0.62);
      s.tube([[0, 0, 0], [e * 0.9, 0.75, 0.3], [e * 2.1, 0.7, 0.45]], 0.09, g.accent, 14, 7);
      for (let i = 0; i < 9; i++) {
        const u = i / 8;
        s.add(sphere(1, 10, 8), i % 2 ? g.second : mix(g.color, 0xffffff, 0.25), [e * (0.45 + u * 1.75), 0.42 + Math.sin(u * 2.4) * 0.35 - 0.62 - u * 0.12, 0.3 + u * 0.12], [0, 0, e * (0.12 + u * 0.4)], [0.17, 0.85 - u * 0.12, 0.035]);
      }
      return s.joint(e < 0 ? 'wingL' : 'wingR', [e * 0.25, y, g.half * 0.65]);
    });
  }
  const s = new Sculpt(g.back === 'crystals' ? 0.75 : 0.6);
  if (g.back === 'spikes')
    for (let i = 0; i < 14; i++) {
      const u = (i % 7) / 6;
      s.add(cone(0.11, 0.7 + 0.4 * hash01(76, g.seed, i), 6), i % 3 ? 0xe6dcc4 : g.accent, [(i < 7 ? -1 : 1) * (0.16 + 0.24 * hash01(77, i)), -T * 0.65 + u * T * 0.95, 0.18], [1.15 + (u - 0.5) * -0.8, 0, (i < 7 ? 1 : -1) * 0.35]);
    }
  if (g.back === 'crystals')
    for (let i = 0; i < 10; i++) {
      const a = (i / 9 - 0.5) * 2.4;
      const l = 0.8 + 0.8 * hash01(78, g.seed, i);
      s.add(new THREE.OctahedronGeometry(1), i % 2 ? g.glow : mix(g.glow, 0xffffff, 0.4), [Math.sin(a) * 0.65, 0.05 + Math.cos(a) * 0.55, 0.3], [0.35, 0, -a], [0.13, l * 0.6, 0.13]);
    }
  if (g.back === 'halo') {
    s.add(new THREE.TorusGeometry(1.25, 0.05, 7, 48), g.glow, [0, 0.95, 0.3]).add(new THREE.TorusGeometry(1.0, 0.025, 6, 48), g.accent, [0, 0.95, 0.3]);
    for (let i = 0; i < 16; i++) s.add(cone(0.05, 0.42, 4), i % 2 ? g.accent : g.glow, [Math.sin((i / 16) * TAU) * 1.5, 0.95 + Math.cos((i / 16) * TAU) * 1.5, 0.3], [0, 0, -(i / 16) * TAU]);
  }
  if (g.back === 'banners')
    for (const e of [-1, 0, 1]) {
      s.limb([e * 0.35, -0.5, 0.15], [e * 0.95, 1.95, 0.25], 0.035, 0.03, 0x5a4a3a, 6);
      s.add(new THREE.PlaneGeometry(0.6, 1.5, 4, 10), (x, yy) => (Math.sin(yy * 9 + x) > 0.75 ? g.glow : e ? g.accent : g.second), [e * 0.95 + (e || 1) * 0.3, 1.1, 0.27], [0.08, 0, e * -0.06]);
    }
  return g.back === 'none' ? [] : [s.joint('back', [0, y, g.half * 0.6])];
}

export function buildRandomBoss(g: BossGenome): THREE.Group {
  const root = new THREE.Group();
  const paint = painter(g);
  const H = g.hipY;
  const legs: Array<{ at: P3; knee: P3; foot: P3; r: number }> = [];
  if (g.lower === 'biped') for (const e of [-1, 1]) legs.push({ at: [e * 0.42, H, 0], knee: [e * 0.1, -H * 0.48, -0.22], foot: [e * 0.08, 0, 0], r: 0.27 });
  if (g.lower === 'quad') for (const f of [-1, 1]) for (const e of [-1, 1]) legs.push({ at: [e * 0.55, H, f * 0.75 + 0.3], knee: [e * 0.28, -H * 0.42, f * 0.12], foot: [e * 0.2, 0, f * 0.15], r: 0.22 });
  if (g.lower === 'spider')
    for (let i = 0; i < 6; i++) {
      const e = i % 2 ? 1 : -1;
      const f = Math.floor(i / 2) - 1;
      legs.push({ at: [e * 0.45, H, f * 0.45 + 0.2], knee: [e * 0.95, 0.55, f * 0.5], foot: [e * 1.55, 0, f * 0.95], r: 0.15 });
    }
  legs.forEach((l, i) => root.add(leg(paint, g.accent, H, l.r, l.knee, l.foot).joint('leg' + i, l.at)));
  const low = new Sculpt(0.56);
  if (g.lower === 'biped') low.add(sphere(1, 18, 12), paint, [0, H, 0], [0, 0, 0], [g.half * 0.72, 0.36, 0.5]);
  if (g.lower === 'quad') low.add(sphere(1, 24, 16), paint, [0, H + 0.02, 0.35], [0, 0, 0], [0.72, 0.5, 1.25]).tube([[0, H + 0.1, 1.5], [0, H - 0.1, 2.0], [0, H - 0.7, 2.2]], 0.1, g.accent, 12, 7);
  if (g.lower === 'spider') low.add(sphere(1, 22, 14), paint, [0, H, 0.2], [0, 0, 0], [0.72, 0.4, 0.8]).add(sphere(1, 24, 16), paint, [0, H + 0.25, 1.3], [0, 0, 0], [0.7, 0.62, 0.85]);
  if (g.lower === 'gown') {
    low.add(lathe([[1.55, 0.03], [1.35, H * 0.3], [0.95, H * 0.7], [0.62, H * 1.03]], 60), (x, y, z) => mix(paint(x, y, z), 0x15110f, Math.sin(Math.atan2(x, z) * 14) > 0.55 ? 0.35 : 0));
    for (let i = 0; i < 18; i++) low.add(sphere(0.07, 8, 6), i % 2 ? g.accent : g.glow, [Math.cos((i / 18) * TAU) * 1.52, 0.12, Math.sin((i / 18) * TAU) * 1.52]);
  }
  if (g.lower === 'gown' || g.lower === 'biped' || g.lower === 'quad' || g.lower === 'spider') root.add(low.joint('low'));
  if (g.lower === 'wheel') {
    const r = H * 0.8;
    const w = new Sculpt(0.6).add(new THREE.TorusGeometry(r - 0.16, 0.17, 10, 44).rotateY(Math.PI / 2), paint).add(new THREE.CylinderGeometry(0.24, 0.24, 0.8, 14).rotateZ(Math.PI / 2), g.accent);
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      w.limb([0, 0, 0], [0, Math.cos(a) * (r - 0.2), Math.sin(a) * (r - 0.2)], 0.06, 0.06, i % 2 ? g.accent : paint, 6).add(cone(0.1, 0.2, 5), g.glow, [0, Math.cos(a) * (r - 0.06), Math.sin(a) * (r - 0.06)], [a, 0, 0]);
    }
    root.add(w.joint('wheel', [0, r + 0.02, 0]));
    const fork = new Sculpt(0.6);
    for (const e of [-1, 1]) fork.limb([e * 0.38, r, 0], [e * 0.38, H + 0.2, 0], 0.1, 0.12, g.accent);
    root.add(fork.limb([-0.45, H + 0.1, 0], [0.45, H + 0.1, 0], 0.16, 0.16, paint).joint('low'));
  }
  if (g.lower === 'serpent') {
    // A coil on the ground and a tail behind.
    for (let i = 0; i < 12; i++) {
      const s = new Sculpt(0.56).add(sphere(1, 18, 12), paint, [0, 0, 0], [0, 0, 0], [0.66 - i * 0.042, 0.6 - i * 0.04, 0.62]);
      s.add(cone(0.08, 0.3, 5), g.accent, [0, 0.62 - i * 0.04, 0], [0.4, 0, 0]);
      root.add(s.joint('seg' + i, [0, 0.6 - i * 0.04, i * 0.5]));
    }
    root.add(new Sculpt(0.56).tube([[0, 0.5, 0.35], [0, 0.85, 0.05], [0, H + 0.15, 0]], 0.55, paint, 12, 14).joint('low'));
  }
  const body = torso(g).joint('body', [0, H, 0]);
  const T = g.shoulderY - H;
  for (let i = 0; i < g.heads; i++) {
    const o = g.heads === 1 ? 0 : i - (g.heads - 1) / 2;
    const hj = head(g, i).joint('head' + i, [o * 0.85, T + 0.08 - Math.abs(o) * 0.12, -0.05]);
    if (g.heads > 1) hj.scale.setScalar(o === 0 ? 0.95 : 0.78);
    hj.userData.turn = o * -0.35;
    body.add(hj);
  }
  const len = Math.min(2.4, g.shoulderY * 0.5);
  for (let i = 0; i < g.arms; i++) {
    const e = i % 2 ? 1 : -1;
    const row = i >> 1;
    body.add(arm(g, e, len * (row ? 0.82 : 1)).joint('arm' + i, [e * (g.half + 0.08), T * (row ? 0.6 : 0.95), 0]));
  }
  for (const b of backPiece(g)) body.add(b);
  root.add(body);
  // A glow while its strength is raised.
  const aura = new THREE.Group();
  aura.name = 'aura';
  aura.position.y = g.topY * 0.5;
  for (const k of [1, 0.8]) {
    const q = new THREE.Mesh(sphere(1, 24, 16), new THREE.MeshBasicMaterial({ color: g.fx, transparent: true, opacity: 0.14, depthWrite: false, blending: THREE.AdditiveBlending }));
    q.scale.set(1.9 * k, g.topY * 0.62 * k, 1.9 * k);
    aura.add(q);
  }
  root.add(aura);
  return root;
}

export function poseRandomBoss(j: Record<string, THREE.Object3D>, g: BossGenome, p: Pose, t: number, walk: number, speed: number, boosted: boolean): void {
  const v = (n: string) => p[n] ?? 0;
  const go = Math.min(1, speed / 3);
  const sq = v('squat');
  const bob = (g.lower === 'wheel' || g.lower === 'serpent' || g.lower === 'gown' ? 0.04 * Math.sin(t * 1.7) : 0.12 * Math.abs(Math.sin(walk)) * go + 0.03 * Math.sin(t * 1.8)) - sq * 0.8;
  j.body.position.y = g.hipY + bob;
  j.body.rotation.set(-v('body.x') + 0.03 * Math.sin(t * 1.4), v('body.y') + 0.05 * Math.sin(t * 0.8), 0.04 * Math.sin(t * 1.1) + 0.05 * go * Math.sin(walk));
  for (let i = 0; i < g.heads; i++) {
    const h = j['head' + i];
    h.rotation.set(-v('head.x') + 0.07 * Math.sin(t * 1.3 + i * 2), (h.userData.turn as number) + 0.14 * Math.sin(t * 0.7 + i * 2.3) - v('body.y') * 0.6, 0.06 * Math.sin(t * 0.9 + i));
  }
  for (let i = 0; i < g.arms; i++) {
    const e = i % 2 ? 1 : -1;
    const row = i >> 1;
    const lag = row ? 0.75 : 1;
    j['arm' + i].rotation.set(v('arm.x') * lag + 0.1 * Math.sin(t * 1.5 + i) + 0.35 * go * Math.sin(walk + (e > 0 ? Math.PI : 0) + row), 0, e * (v('arm.z') * lag + 0.06 * Math.sin(t * 1.2 + i) + row * 0.2));
  }
  for (let i = 0; j['leg' + i]; i++) {
    const l = j['leg' + i];
    const ph = g.lower === 'biped' ? i * Math.PI : g.lower === 'quad' ? (i === 0 || i === 3 ? 0 : Math.PI) : (i % 2 ? 0 : Math.PI) + Math.floor(i / 2) * Math.PI;
    const sw = Math.sin(walk + ph) * go;
    if (g.lower === 'spider') l.rotation.set(0, sw * 0.35, 0.12 * Math.max(0, Math.cos(walk + ph)) * go * (i % 2 ? 1 : -1));
    else l.rotation.set(sw * 0.5, 0, 0);
    l.scale.y = 1 - (sq * 0.8) / g.hipY;
    l.position.y = g.hipY - sq * 0.8 + (g.lower === 'biped' || g.lower === 'quad' ? 0.02 * go : 0);
  }
  if (j.low) j.low.position.y = g.lower === 'biped' || g.lower === 'quad' || g.lower === 'spider' ? bob : 0;
  if (g.lower === 'gown') j.low.scale.set(1 + 0.03 * Math.sin(t * 2), 1 + bob / g.hipY, 1 + 0.03 * Math.cos(t * 2));
  if (j.wheel) j.wheel.rotation.x = -walk * 0.9;
  for (let i = 0; i < 12 && j.seg0; i++) j['seg' + i].position.x = Math.sin(t * 2.2 - i * 0.55) * 0.07 * i;
  if (j.wingL) for (const [n, e] of [['wingL', -1], ['wingR', 1]] as const) j[n].rotation.set(0, e * (-0.5 + v('spread') * 0.75), e * (0.1 * Math.sin(t * 2.4) + v('spread') * 0.35));
  j.aura.scale.setScalar(boosted ? 1 + 0.06 * Math.sin(t * 9) : 0.001);
}
