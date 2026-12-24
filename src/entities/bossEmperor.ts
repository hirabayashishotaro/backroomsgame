/**
 * 面帛の雷帝: an emperor nobody has seen the face of (after the user's
 * pictures): a flat crown with strings of beads, and from it a long cloth that
 * hides him down to the belt. Ours wears thunder frets in place of lozenges, a
 * mantle in two trains, wide sleeves, a plated apron, and boots whose toes turn
 * into the head of a spear. His robe changes with the fight: ivory, gold,
 * black. Hands and feet are solved from where they should be (bossGunner.ts).
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { jag } from './bossElder';
import { reach } from './bossGunner';
import { lathe, mix, noise, Sculpt, sphere, V, type Paint } from './bossSculpt';

type Pose = Record<string, number>;

const [THIGH, SHIN, UPPER, FORE] = [0.5, 0.49, 0.32, 0.32];
const HIP = 1.03;
const MIDDLE = 1.1;
const SHOULDER = V(0.25, 0.47, 0);
const HAND = V(0.36, -0.02, -0.1);
const [VEIL, APRON, TRAIN, BRAID] = [5, 5, 7, 9];

/**
 * hip, bx, by, l*, r*, tilt, turn, spin: as for the soldier. R* / L* = the hands,
 * from where they hang. lux / nox = light / darkness gathered in the right hand.
 * volt = lightning crawls over him, whirl = he spins like a top, veil = the
 * cloth stirs and lifts (and something looks out), spear = the right foot is one.
 */
export const EMPEROR_POSES: Record<string, Pose> = {
  // Hands folded in the sleeves.
  rest: { hip: 0.02, Rx: -0.3, Ry: 0.24, Rz: -0.2, Lx: 0.3, Ly: 0.24, Lz: -0.2, lz: -0.05, rz: 0.06 },
  sit: { turn: 1, hip: 0.43, bx: -0.04, Rx: 0.12, Ry: 0.16, Rz: -0.16, Lx: -0.12, Ly: 0.16, Lz: -0.16, lx: -0.06, rx: 0.06, lz: -0.46, rz: -0.46, ly: -0.0, seat: 1 },
  command: { turn: 1, hip: 0.43, bx: 0.05, Rx: 0.05, Ry: 0.66, Rz: -0.5, Lx: -0.12, Ly: 0.16, Lz: -0.16, lx: -0.06, rx: 0.06, lz: -0.46, rz: -0.46, seat: 1, volt: 0.6 },
  // The stance: palms crossed before the breast, feet planted wide.
  stance: { hip: 0.2, bx: 0.04, Rx: -0.4, Ry: 0.5, Rz: -0.3, Lx: 0.4, Ly: 0.42, Lz: -0.34, lx: -0.22, rx: 0.22, lz: 0.02, rz: 0.02, volt: 1 },
  answer: { hip: 0.0, bx: 0.05, Rx: 0.34, Ry: 0.5, Rz: 0.0, Lx: -0.34, Ly: 0.5, Lz: 0.0, volt: 1.6, whirl: 1, ly: 0.12, ry: 0.36, lz: 0, rz: -0.1, turn: 1 },
  // Two turns: gathering; on his way with it; drawn back; and through.
  gather: { hip: 0.12, bx: -0.04, by: 0.2, Rx: -0.16, Ry: 1.05, Rz: -0.18, Lx: 0.2, Ly: 0.66, Lz: -0.26, lux: 1.3, nox: 1.3, lx: -0.12, rx: 0.12 },
  carry: { hip: 0.08, bx: 0.02, by: 0.1, Rx: -0.3, Ry: 0.3, Rz: -0.42, Lx: 0.26, Ly: 0.62, Lz: -0.4, lux: 1.5, nox: 1.5 },
  cock: { hip: 0.3, bx: 0.0, by: -0.8, Rx: 0.3, Ry: 0.86, Rz: 0.2, Lx: 0.1, Ly: 0.5, Lz: -0.5, lux: 2.4, nox: 2.4, lz: -0.46, rz: 0.4, lx: -0.05, rx: 0.12 },
  punch: { hip: 0.36, bx: 0.36, by: 0.9, Rx: -0.36, Ry: 0.4, Rz: -0.62, Lx: 0.12, Ly: 0.2, Lz: 0.36, lux: 2.2, nox: 2.2, lz: -0.56, rz: 0.56 },
  // Open hands.
  drawR: { hip: 0.22, bx: 0.02, by: -0.7, Rx: 0.04, Ry: 0.42, Rz: 0.2, Lx: 0.1, Ly: 0.5, Lz: -0.46, lz: -0.32, rz: 0.3 },
  palmR: { hip: 0.28, bx: 0.22, by: 0.6, Rx: -0.3, Ry: 0.46, Rz: -0.62, Lx: 0.06, Ly: 0.2, Lz: 0.2, lz: -0.42, rz: 0.42 },
  drawL: { hip: 0.22, bx: 0.02, by: 0.7, Lx: -0.04, Ly: 0.42, Lz: 0.2, Rx: -0.1, Ry: 0.5, Rz: -0.46, lz: 0.3, rz: -0.32 },
  palmL: { hip: 0.28, bx: 0.22, by: -0.6, Lx: 0.3, Ly: 0.46, Lz: -0.62, Rx: -0.06, Ry: 0.2, Rz: 0.2, lz: 0.42, rz: -0.42 },
  // The cloth stirs: this one must not touch you.
  doom: { hip: 0.18, bx: -0.08, by: -0.85, Rx: 0.0, Ry: 0.72, Rz: 0.1, Lx: 0.1, Ly: 0.6, Lz: -0.5, veil: 1, nox: 0.8, lux: 0.4, volt: 0.4, lz: -0.3, rz: 0.36 },
  gone: { hip: 0.34, bx: 0.36, by: 0.8, Rx: -0.34, Ry: 0.5, Rz: -0.64, Lx: 0.1, Ly: 0.2, Lz: 0.34, veil: 1.3, nox: 1.4, lux: 0.8, lz: -0.52, rz: 0.5 },
  sweepU: { hip: 0.1, bx: -0.06, by: -0.6, Rx: 0.24, Ry: 0.6, Rz: 0.14, Lx: -0.1, Ly: 0.5, Lz: -0.2 },
  spin: { hip: 0.12, bx: 0.02, Rx: 0.3, Ry: 0.44, Rz: 0.02, Lx: -0.3, Ly: 0.44, Lz: 0.02, whirl: 1, lx: 0.03, rx: -0.03 },
  crouch: { hip: 0.44, bx: 0.5, Rx: 0.04, Ry: 0.1, Rz: 0.2, Lx: -0.04, Ly: 0.1, Lz: 0.2, lx: -0.1, rx: 0.1, lz: -0.14, rz: 0.18 },
  soar: { turn: 1, hip: 0, bx: 0.1, Rx: 0.2, Ry: 0.5, Rz: 0.14, Lx: -0.2, Ly: 0.5, Lz: 0.14, ly: 0.3, ry: 0.16, lz: -0.1, rz: 0.12 },
  // One leg a spear, the whole of him behind it.
  spear: { turn: 1, hip: 0.0, bx: -0.62, Rx: 0.2, Ry: 0.36, Rz: 0.34, Lx: -0.2, Ly: 0.36, Lz: 0.34, rx: -0.12, ry: 0.42, rz: -0.95, ly: 0.52, lz: 0.02, spear: 1, volt: 0.3 },
  dive: { turn: 1, hip: 0, bx: 0.7, by: 0.3, Rx: -0.2, Ry: 0.4, Rz: -0.6, Lx: -0.2, Ly: 0.6, Lz: 0.3, nox: 2, ly: 0.4, ry: 0.5, lz: 0.4, rz: 0.2 },
  hang: { turn: 1, hip: 0, bx: -0.1, by: -0.5, Rx: 0.04, Ry: 1.1, Rz: 0.14, Lx: -0.05, Ly: 0.5, Lz: -0.3, nox: 1.6, ly: 0.36, ry: 0.14, lz: -0.1, rz: 0.16 },
  land: { hip: 0.5, bx: 0.6, Rx: -0.2, Ry: -0.3, Rz: -0.3, Lx: -0.24, Ly: 0.5, Lz: 0.3, lx: -0.16, rx: 0.16, lz: -0.34, rz: 0.36 },
  toss: { hip: 0.08, bx: 0.16, Rx: 0.14, Ry: 0.6, Rz: -0.4, Lx: -0.14, Ly: 0.6, Lz: -0.4, veil: 0.3 },
  call: { hip: 0.0, bx: -0.1, Rx: 0.1, Ry: 1.16, Rz: 0.0, Lx: 0.2, Ly: 0.3, Lz: -0.2, volt: 0.8, lx: -0.08, rx: 0.08 },
  dodgeR: { hip: 0.26, tilt: -0.36, bx: 0.2, Ry: 0.3, Ly: 0.3, lx: -0.28, rx: 0.3 },
  dodgeL: { hip: 0.26, tilt: 0.36, bx: 0.2, Ry: 0.3, Ly: 0.3, lx: -0.3, rx: 0.28 },
  duck: { hip: 0.5, bx: 0.7, Ry: 0.3, Ly: 0.3, lx: -0.2, rx: 0.2 },
  roar: { hip: 0.04, bx: -0.2, Rx: 0.3, Ry: 0.72, Rz: 0.0, Lx: -0.3, Ly: 0.72, Lz: 0.0, volt: 1.3, lx: -0.16, rx: 0.16, veil: 0.5 },
};

/** Cloth, lining, edge, thread, plates - for each of his three robes. */
const ROBES = [
  { cloth: 0xe6dfcd, shade: 0xb0a690, lining: 0x4a1f94, edge: 0x1c1630, gold: 0xc9a02c, plate: 0x3a4640, sash: 0x2a1c50 },
  { cloth: 0xe2ae1e, shade: 0xa06c10, lining: 0x2a1a12, edge: 0x1a1210, gold: 0xf6ecc8, plate: 0x8a5a14, sash: 0x5a2478 },
  { cloth: 0x262032, shade: 0x100c18, lining: 0x6a5210, edge: 0xc89c1c, gold: 0xe8c030, plate: 0xb08a34, sash: 0xb02020 },
];
type Robe = (typeof ROBES)[number];
const SKIN = 0xc4cfe4;
const JADE = 0x4fc79a;
const GOLD = 0xe0b43a;
export const VOLT = 0xffd84a;

const cyl = (a: number, b: number, h: number, n = 16, k = 1) => new THREE.CylinderGeometry(a, b, h, n, k);
const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);

/** A square thunder fret about (0, 0), of half width 1: is this point on the thread? */
function fret(x: number, y: number): boolean {
  const d = Math.max(Math.abs(x), Math.abs(y));
  if (d > 1) return false;
  if (d > 0.78) return true;
  // (A spiral: every ring is open on one side.)
  if (d > 0.36 && d < 0.56) return !(x > 0.2 && y > -0.1 && y < 0.36);
  return d < 0.17 || (y > 0.56 && y < 0.78 && x > 0.3 && x < 0.52);
}

/** A sheet hanging from y = 0: half width by height, bowed forward by `bow`, painted by (across -1..1, down in m). */
function sheet(s: Sculpt, w0: number, w1: number, h: number, bow: number, paint: (u: number, y: number) => number, lining: number, ny = 18, nx = 22, turned = false): void {
  for (const back of [0, 1]) {
    const g = new THREE.PlaneGeometry(2, 1, nx, ny);
    const p = g.getAttribute('position');
    for (let i = 0; i < p.count; i++) {
      const [u, v] = [p.getX(i), 0.5 - p.getY(i)];
      p.setXYZ(i, u * (w0 + (w1 - w0) * v), -v * h, -bow * (1 - u * u) + back * 0.012);
    }
    g.computeVertexNormals();
    s.add(g, !!back !== turned ? lining : (x, y) => paint(x / (w0 + ((w1 - w0) * -y) / h), -y));
  }
}

/** A profile with `n` steps between its points (paint shows only at vertices). */
const finer = (pts: Array<[number, number]>, n: number): Array<[number, number]> => pts.flatMap((p, i) => (i ? Array.from({ length: n }, (_, k): [number, number] => [0, 1].map((a) => pts[i - 1][a] + ((p[a] - pts[i - 1][a]) * (k + 1)) / n) as [number, number]) : [p]));

const edged = (r: Robe, inner: (u: number, y: number) => number) => (u: number, y: number): number => {
  const a = Math.abs(u);
  if (a > 0.94) return r.edge;
  if (a > 0.76) return Math.abs(((y * 11) % 1) - 0.5) + Math.abs(a - 0.85) * 5 < 0.46 ? r.gold : r.edge;
  return inner(u, y);
};

function build(k: number): THREE.Group {
  const r = ROBES[k];
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  rig.position.y = MIDDLE;
  root.add(rig);
  const inner = new THREE.Group();
  inner.name = 'inner';
  inner.position.y = -MIDDLE;
  rig.add(inner);
  const cloth: Paint = (x, y, z) => mix(r.cloth, r.shade, 0.35 * noise(x * 0.6, y * 0.2, z * 0.6, 111) + 0.3 * Math.max(0, Math.sin(Math.atan2(x, z) * 9 + y * 3)));

  // Trunk: a robe crossed over the breast, a wide sash, a stiff collar.
  const t = new Sculpt(0.62)
    .add(sphere(1, 20, 14), cloth, [0, 0, 0], [0, 0, 0], [0.185, 0.15, 0.145])
    .add(cyl(0.225, 0.17, 0.36, 28, 8), cloth, [0, 0.19, 0], [0, 0, 0], [1, 1, 0.7])
    .add(sphere(1, 26, 18), cloth, [0, 0.4, 0], [0, 0, 0], [0.27, 0.17, 0.165])
    .add(cyl(0.178, 0.186, 0.12, 28), r.sash, [0, 0.05, 0], [0, 0, 0], [1, 1, 0.8])
    .add(cyl(0.186, 0.186, 0.014, 28), r.gold, [0, 0.115, 0], [0, 0, 0], [1, 1, 0.8])
    .add(cyl(0.19, 0.19, 0.014, 28), r.gold, [0, -0.012, 0], [0, 0, 0], [1, 1, 0.8])
    .add(cyl(0.07, 0.09, 0.16), 0x12101a, [0, 0.58, 0]);
  for (const s of [-1, 1]) {
    // Shoulder wings, standing up beside the head like a pair of blades.
    for (let i = 0; i < 9; i++) {
      const u = i / 8;
      t.add(box(0.06, 0.06, 0.05), i % 2 ? r.gold : r.edge, [s * (0.2 + u * 0.13), 0.52 + u * 0.34, 0.05 + u * 0.06], [0, 0, s * -0.36], [1.35 - u * 0.95, 1, 0.5]);
      t.add(box(0.075, 0.06, 0.05), r.cloth, [s * (0.2 + u * 0.13), 0.52 + u * 0.34, 0.065 + u * 0.06], [0, 0, s * -0.36], [1.35 - u * 0.95, 1, 0.5]);
    }
    t.add(sphere(1, 16, 10), cloth, [s * 0.235, 0.47, 0], [0, 0, s * -0.3], [0.125, 0.095, 0.125]);
    t.limb([s * 0.17, 0.53, -0.1], [s * -0.06, 0.12, -0.165], 0.026, 0.02, r.edge, 6).limb([s * 0.165, 0.535, -0.108], [s * -0.062, 0.13, -0.174], 0.01, 0.008, r.gold, 5);
  }
  const cape = finer([[0.1, 0.575], [0.2, 0.535], [0.3, 0.45], [0.345, 0.3], [0.355, 0.14]], 5);
  const open = 0.5;
  const mantle: Paint = (x, y, z) => {
    const a = Math.abs(Math.atan2(x, -z / 0.72));
    if (a < open + 0.09 || y < 0.165) return r.edge;
    if (a < open + 0.24) return Math.abs(((y * 11) % 1) - 0.5) + Math.abs(a - open - 0.165) * 7 < 0.5 ? r.gold : r.edge;
    if (y < 0.215) return Math.abs(((a * 7) % 1) - 0.5) + Math.abs(y - 0.19) * 14 < 0.42 ? r.gold : r.edge;
    return mix(r.cloth, r.shade, 0.55 * Math.max(0, Math.sin(a * 13)) + 0.2 * noise(x, y, z, 121));
  };
  t.add(lathe(cape, 60, open, Math.PI * 2 - open * 2), mantle, [0, 0, 0], [0, 0, 0], [1, 1, 0.72]).add(lathe(cape.map(([a, b]) => [a - 0.012, b - 0.004]), 40, open, Math.PI * 2 - open * 2), r.lining, [0, 0, 0], [0, 0, 0], [1, 1, 0.72]);
  // The breast below: another layer, dark, with a gold hem on each side.
  t.add(cyl(0.232, 0.178, 0.37, 30, 10), (x, y) => (Math.abs(Math.abs(x) - 0.06 - (y - 0.1) * 0.18) < 0.012 ? r.gold : r.lining), [0, 0.2, 0], [0, 0, 0], [1, 1, 0.72]);
  const body = t.joint('body', [0, HIP, 0]);
  inner.add(body);
  // The skirt, in two halves that part for the legs.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const q = new Sculpt(0.64);
    const len = Math.PI - 0.42;
    const pat: Paint = (x, y, z) => {
      const a = Math.atan2(s * x, -z); // 0 = in front
      if (y < -0.8) return r.edge;
      if (y < -0.7) return Math.abs(((a * 7) % 1) - 0.5) * 0.1 + Math.abs(y + 0.75) < 0.045 ? r.gold : r.edge;
      if (a < 0.62) return Math.abs(((-y * 11) % 1) - 0.5) + Math.abs(a - 0.52) * 7 < 0.5 ? r.gold : r.edge;
      if (fret((a - 1.75) / 0.52, (y + 0.44) / 0.155)) return r.gold;
      return mix(r.cloth, r.shade, 0.5 * Math.max(0, Math.sin(a * 11)) + 0.2 * noise(x, y * 0.3, z, 112));
    };
    const shape: Array<[number, number]> = [[0.175, 0.02], [0.215, -0.15], [0.29, -0.45], [0.39, -0.84]];
    q.add(lathe(finer(shape, 6), 64, s > 0 ? 0 : Math.PI + 0.42, len), pat, [0, 0, 0], [0, 0, 0], [1, 1, 0.86]);
    q.add(lathe(shape.map(([a, b]) => [a - 0.012, b]), 34, s > 0 ? 0 : Math.PI + 0.42, len), r.lining, [0, 0, 0], [0, 0, 0], [1, 1, 0.86]);
    body.add(q.joint('sk' + n));
  }
  // The plated apron: a tongue of overlapping blades, down to the shins.
  let on: THREE.Object3D = body;
  for (let i = 0; i < APRON; i++) {
    const w = 0.086;
    const p = new Sculpt(0.6);
    p.add(new THREE.BoxGeometry(w * 2, 0.15, 0.016, 12, 10, 1), (x, y) => (Math.abs(x) > w - 0.014 || y < -0.128 ? r.gold : Math.abs(((x / w) * 2 + 8) % 1 - 0.5) < 0.08 || y > -0.022 ? 0x101214 : mix(r.plate, 0xffffff, 0.12 + y * 1.2)), [0, -0.07, 0]);
    if (i === APRON - 1) for (let q = 0; q < 7; q++) p.add(cyl(0.006, 0.012, 0.15, 5), r.sash, [(q - 3) * 0.024, -0.21, 0]);
    const j = p.joint('ap' + i, i ? [0, -0.125, -0.006] : [0, -0.02, -0.176]);
    on.add(j);
    on = j;
  }

  // Head: nothing but darkness; a crown with a flat board; strings of beads; and the cloth.
  const h = new Sculpt(0.66)
    .add(sphere(1, 20, 14), 0x0c0a12, [0, 0.12, 0], [0, 0, 0], [0.1, 0.135, 0.115])
    .add(cyl(0.128, 0.112, 0.13, 26, 3), (_x, y) => (Math.abs(y - 0.25) > 0.05 ? r.gold : r.edge), [0, 0.25, 0])
    .add(sphere(1, 12, 8), JADE, [0, 0.25, -0.12], [0, 0, 0], [0.03, 0.03, 0.02])
    .add(new THREE.BoxGeometry(0.4, 0.024, 0.62, 22, 1, 34), (x, _y, z) => (Math.abs(x) > 0.18 || Math.abs(z) > 0.29 ? r.gold : fret(x / 0.13, ((z + 0.45) % 0.3 - 0.15) / 0.12) ? r.gold : r.cloth), [0, 0.345, -0.03], [-0.1, 0, 0]);
  for (let i = 0; i < 14; i++) h.add(new THREE.ConeGeometry(0.03, 0.34 + 0.1 * hash01(113, i), 5).translate(0, -0.15, 0), 0x100c16, [Math.sin(i * 0.45 - 2.9) * 0.085, 0.16, Math.abs(Math.cos(i * 0.45 - 2.9)) * 0.08 + 0.01], [-0.25, 0, Math.sin(i * 0.45 - 2.9) * 0.25]);
  const head = h.joint('head', [0, 0.6, -0.01]);
  // (The board is subdivided so that its fret shows.)
  for (const [n, z] of [['F', -0.33], ['B', 0.27]] as const) for (let i = 0; i < 6; i++) {
    const s = new Sculpt(0.8);
    for (let q = 0; q < 5; q++) s.add(new THREE.OctahedronGeometry(1), q % 2 ? 0xf4efe0 : q === 4 ? GOLD : JADE, [0, -0.03 - q * 0.036, 0], [0, 0, 0], [0.0125, 0.019, 0.0125]);
    head.add(s.joint(`bd${n}${i}`, [(i - 2.5) * 0.066, 0.345 + (n === 'F' ? -0.04 : 0.02), z]));
  }
  on = head;
  for (let i = 0; i < VEIL; i++) {
    const s = new Sculpt(0.84);
    const L = 0.17;
    sheet(s, 0.112 + i * 0.004, 0.116 + i * 0.004, L, 0.035, (u, y) => {
      const Y = i * L + y;
      if (i === VEIL - 1 && y > L - 0.02) return r.gold;
      const a = Math.abs(u);
      if (a > 0.86) return r.gold;
      if (a > 0.78) return r.edge;
      // Thunder frets, one below the other, between bars.
      const m = Y % 0.2;
      if (m < 0.012) return r.gold;
      return fret(u / 0.62, (m - 0.106) / 0.076) ? (k === 0 ? r.edge : r.gold) : k === 2 ? 0xe8dfc4 : k ? 0x2a1a12 : r.cloth;
    }, r.lining, 20, 28);
    const j = s.joint('ve' + i, i ? [0, -L, 0] : [0, 0.325, -0.2]);
    on.add(j);
    on = j;
  }
  // What looks out when it lifts.
  const eyes = new Sculpt(1);
  for (const s of [-1, 1]) eyes.add(sphere(1, 10, 8), 0xffffff, [s * 0.042, 0.145, -0.105], [0, s * -0.3, s * 0.3], [0.026, 0.009, 0.01]);
  head.add(eyes.joint('eyes'));
  // A braid down his back, bound in gold.
  on = head;
  for (let i = 0; i < BRAID; i++) {
    const s = new Sculpt(0.55);
    const w = 0.042 * (1 - i * 0.05);
    for (const q of [-1, 1]) s.add(sphere(1, 9, 7), 0x17121e, [q * w * 0.5, -0.055, 0], [0, 0, q * 0.6], [w * 0.75, 0.062, w * 0.8]);
    if (i % 3 === 2) s.add(cyl(w * 1.1, w * 1.1, 0.024, 10), GOLD, [0, -0.1, 0]);
    if (i === BRAID - 1) s.add(new THREE.ConeGeometry(0.03, 0.16, 6), 0xb0281e, [0, -0.19, 0], [Math.PI, 0, 0]);
    const j = s.joint('br' + i, i ? [0, -0.105, 0] : [0, 0.1, 0.11]);
    on.add(j);
    on = j;
  }
  body.add(head);

  // The mantle: two long trains from the shoulders.
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    on = body;
    for (let i = 0; i < TRAIN; i++) {
      const q = new Sculpt(0.66);
      const L = 0.3;
      sheet(q, 0.15 + i * 0.02, 0.17 + i * 0.02, L, -0.03, edged(r, (u, y) => {
        const Y = i * L + y;
        return fret(u / 0.62, ((Y % 0.6) - 0.3) / 0.13) ? r.gold : mix(r.cloth, r.shade, 0.4 * Math.max(0, Math.sin(u * 7)));
      }), r.lining, 20, 26, true);
      // (Its good side is behind.)
      const j = q.joint(`tr${n}${i}`, i ? [0, -L, 0] : [s * 0.19, 0.44, 0.215]);
      on.add(j);
      on = j;
    }
  }

  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const up = new Sculpt(0.6).add(sphere(1, 14, 10), cloth, [0, 0, 0], [0, 0, 0], [0.1, 0.09, 0.1]).add(cyl(0.088, 0.1, UPPER, 16, 5), cloth, [0, -UPPER / 2, 0]);
    // A sleeve like a trumpet.
    const lo = new Sculpt(0.6).add(sphere(0.098, 14, 10), cloth).add(lathe([[0.098, 0], [0.112, -0.1], [0.138, -0.2], [0.17, -0.265]], 26), (x, y, z) => (y < -0.245 ? r.edge : y < -0.21 ? (Math.sin(Math.atan2(x, z) * 9) > 0 ? r.gold : r.edge) : mix(r.cloth, r.shade, 0.35 * Math.max(0, Math.sin(Math.atan2(x, z) * 7)))), [0, 0, 0], [0, 0, 0], [0.8, 1, 1]).add(lathe([[0.09, 0], [0.165, -0.263]], 24), r.lining, [0, 0, 0], [0, 0, 0], [0.8, 1, 1]);
    // The hand: pale, thin, with long nails.
    lo.add(cyl(0.034, 0.03, 0.16, 12), SKIN, [0, -FORE + 0.06, 0]).add(cyl(0.04, 0.04, 0.02, 14), GOLD, [0, -FORE + 0.02, 0]).add(sphere(1, 14, 10), SKIN, [0, -FORE - 0.035, 0], [0, 0, 0], [0.043, 0.055, 0.024]);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.021;
      const l = 0.1 - Math.abs(i - 1.4) * 0.012;
      lo.limb([x, -FORE - 0.075, 0], [x * 1.25, -FORE - 0.075 - l * 0.6, -0.008], 0.0115, 0.0095, SKIN, 7).limb([x * 1.25, -FORE - 0.075 - l * 0.6, -0.008], [x * 1.35, -FORE - 0.075 - l, -0.022], 0.0095, 0.007, SKIN, 7).limb([x * 1.35, -FORE - 0.07 - l, -0.022], [x * 1.4, -FORE - 0.12 - l, -0.036], 0.0075, 0.001, 0x6a6488, 5);
    }
    lo.limb([-s * 0.036, -FORE - 0.02, -0.01], [-s * 0.07, -FORE - 0.075, -0.03], 0.0125, 0.009, SKIN, 7).limb([-s * 0.07, -FORE - 0.075, -0.03], [-s * 0.074, -FORE - 0.125, -0.044], 0.008, 0.001, 0x6a6488, 5);
    const low = lo.joint('lo' + n);
    if (s > 0) for (const [nm, dark] of [['lux', false], ['nox', true]] as const) {
      const g = orb(0.13, dark);
      g.name = nm;
      g.position.set(0, -FORE - 0.1, 0);
      low.add(g);
    }
    inner.add(up.joint('up' + n), low);
    // What hangs from the sleeve: along +X toward the elbow, down -Y.
    const sl = new Sculpt(0.66);
    for (const z of [-0.05, 0.05]) {
      const g = new THREE.PlaneGeometry(1, 1, 18, 26);
      const p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) {
        const [u, v] = [p.getX(i) + 0.5, 0.5 - p.getY(i)];
        const deep = 0.62 * (1 - 0.72 * u * u);
        p.setXYZ(i, 0.0 + u * 0.36, -0.06 - v * deep, z * (1 - v * 0.8));
      }
      g.computeVertexNormals();
      sl.add(g, (x, y) => {
        const deep = 0.62 * (1 - 0.72 * (x / 0.36) ** 2);
        const v = (-y - 0.06) / deep;
        if (v > 0.95 || x < 0.018) return r.edge;
        if (v > 0.86) return Math.sin(x * 90) > 0 ? r.gold : r.edge;
        return fret((x - 0.13) / 0.085, (y + 0.32) / 0.085) ? r.gold : mix(r.cloth, r.shade, 0.35 * Math.max(0, Math.sin(x * 40)));
      });
    }
    inner.add(sl.joint('sl' + n));

    // Dark hose with jagged gold, boots that curl up at the toe.
    const jagged: Paint = (x, y, z) => (z < 0.02 && Math.abs(x) < 0.03 + 0.028 * Math.abs(((y * 9) % 1) * 2 - (y < 0 ? -1 : 1)) ? (k === 2 ? GOLD : 0xc4ae5c) : 0x17131f);
    const th = new Sculpt(0.58).add(sphere(0.1, 14, 10), 0x17131f).add(cyl(0.07, 0.105, THIGH, 18, 14).rotateX(Math.PI).translate(0, 0, 0), jagged, [0, -THIGH / 2, 0]);
    const sh = new Sculpt(0.58).add(sphere(0.073, 12, 8), 0xc4ae5c).add(cyl(0.072, 0.045, SHIN, 18, 14), jagged, [0, -SHIN / 2, 0]).add(sphere(1, 12, 10), 0x17131f, [0, -0.13, 0.026], [0, 0, 0], [0.062, 0.12, 0.055]);
    const bt = new Sculpt(0.62).add(sphere(1, 14, 10), 0x17131f, [0, -0.02, -0.05], [0, 0, 0], [0.054, 0.052, 0.13]).add(sphere(1, 14, 8), 0xe2d9bc, [0, -0.045, -0.07], [0, 0, 0], [0.06, 0.03, 0.15]).tube([[0, -0.045, -0.18], [0, -0.035, -0.25], [0, 0.03, -0.285], [0, 0.07, -0.25]], 0.02, 0xe2d9bc, 12, 6).add(new THREE.ConeGeometry(0.018, 0.06, 5), GOLD, [0, 0.07, -0.225], [2.1, 0, 0]);
    const boot = bt.joint('bt' + n);
    if (s > 0) {
      // The spear: along the shin, from the ankle on.
      const sp = new THREE.Group();
      sp.name = 'spr';
      sp.add(new Sculpt(0.7)
        .add(new THREE.ConeGeometry(0.1, 0.62, 4, 6), (x) => (x > 0 ? 0xf8f0d0 : 0xb8a878), [0, -0.33, 0], [Math.PI, 0, 0], [1, 1, 0.34])
        .add(new THREE.ConeGeometry(0.17, 0.2, 4), GOLD, [0, -0.06, 0], [Math.PI, 0, 0], [1, 1, 0.3])
        .add(cyl(0.06, 0.05, 0.1, 10), r.edge, [0, 0.04, 0]).joint('head2'));
      const glow = new THREE.Mesh(new THREE.ConeGeometry(0.26, 1.15, 14, 1, true).rotateX(Math.PI).translate(0, -0.28, 0), new THREE.MeshBasicMaterial({ color: VOLT, transparent: true, opacity: 0.32, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      sp.add(glow);
      const shin = sh.joint('sh' + n);
      sp.position.set(0, -SHIN, 0);
      shin.add(sp);
      inner.add(shin);
    } else inner.add(sh.joint('sh' + n));
    inner.add(th.joint('th' + n), boot);
  }
  // Lightning that crawls over him.
  const volt = new THREE.Group();
  volt.name = 'volt';
  for (let i = 0; i < 14; i++) {
    const g = new THREE.Group();
    const l = 0.6 + 0.6 * hash01(114, i);
    g.add(jag(l, 0.035, VOLT, true, i, 0.12), jag(l, 0.012, 0xfffbe0, false, i, 0.12));
    const a = i * 2.4;
    g.position.set(Math.cos(a) * 0.36, 0.1 + 1.5 * hash01(115, i), Math.sin(a) * 0.36);
    g.rotation.set((hash01(116, i) - 0.5) * 3, a, 0);
    volt.add(g);
  }
  inner.add(volt);
  return root;
}

/** A ball of light, or of darkness with a pale rim, about (0, 0, 0). */
export function orb(r: number, dark: boolean): THREE.Group {
  const g = new THREE.Group();
  const shell = (k: number, c: number, o: number, side: THREE.Side = THREE.BackSide, add = false) => new THREE.Mesh(sphere(r * k, 20, 14), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, side, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending }));
  g.add(new THREE.Mesh(sphere(r * 0.5, 18, 12), new THREE.MeshBasicMaterial({ color: dark ? 0x08020f : 0xffffff, transparent: true })));
  for (const [k, c, o] of (dark ? [[0.62, 0xe8d8ff, 0.95], [0.72, 0x9a50ff, 0.7], [1, 0x3a1080, 0.45], [1.5, 0x1a0640, 0.3]] : [[0.66, 0xfff6c0, 0.9], [0.86, 0xffe070, 0.6], [1.15, 0xffc030, 0.35], [1.6, 0xffb020, 0.16]]) as Array<[number, number, number]>) g.add(shell(k, c, o));
  for (let i = 0; i < 7; i++) {
    const j = new THREE.Group();
    j.add(jag(r * 1.7, r * 0.12, dark ? 0xb080ff : 0xffe890, true, 200 + i, r * 0.25));
    j.rotation.set(hash01(117, i) * 6, hash01(118, i) * 6, 0);
    g.add(j);
  }
  return g;
}

let made: THREE.Group | null = null;
/** Sculpted once, in every robe (it takes a while); each one that is asked for is a copy, with the colours of all three kept beside those that show. */
export function buildEmperor(): THREE.Group {
  if (!made) {
    const all = ROBES.map((_, k) => build(k));
    const list = all.map((g) => {
      const m: THREE.Mesh[] = [];
      g.traverse((o) => void ((o as THREE.Mesh).isMesh && (o as THREE.Mesh).geometry.getAttribute('color') && m.push(o as THREE.Mesh)));
      return m;
    });
    list[0].forEach((m, i) => (m.geometry.userData.robes = list.map((l) => l[i].geometry.getAttribute('color'))));
    made = all[0];
  }
  const g = made.clone(true);
  g.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry = m.geometry.clone();
    m.material = (m.material as THREE.Material).clone();
  });
  return g;
}

/** 0 = ivory, 1 = gold, 2 = black. */
export function setRobe(mesh: THREE.Object3D, k: number): void {
  mesh.userData.robe = k;
  mesh.traverse((o) => {
    const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
    const all = g?.userData.robes as THREE.BufferAttribute[] | undefined;
    if (g && all) g.setAttribute('color', all[k]);
  });
}

/** His seat: a stepped dais, a high chair, and behind it a great square frame standing on its corner, with strings of beads. */
export function buildThrone(): THREE.Group {
  const stone = (x: number, y: number, z: number) => mix(0x2a2632, 0x14111a, noise(x * 0.3, y * 0.3, z * 0.3, 119));
  const s = new Sculpt(0.6);
  for (let i = 0; i < 3; i++) {
    const w = 6.4 - i * 1.3;
    s.add(new THREE.BoxGeometry(w, 0.36, w * 0.9, 22, 1, 20), (x, y, z) => (y > i * 0.36 + 0.3 ? stone(x, y, z) : Math.abs((((x + z) * 1.6 + 50) % 1) - 0.5) + Math.abs(y - i * 0.36 - 0.18) * 2.2 < 0.42 ? GOLD : 0x1a1622), [0, 0.18 + i * 0.36, 0]);
  }
  s.add(box(2.3, 0.95, 1.7), stone, [0, 1.55, 0.25]).add(box(2.4, 0.12, 1.8), GOLD, [0, 2.05, 0.25]).add(box(2.0, 0.1, 1.5), 0x5a2478, [0, 2.14, 0.2]).add(box(2.2, 3.4, 0.3), stone, [0, 3.7, 1.15]);
  for (const q of [-1, 1]) {
    s.add(box(0.34, 0.24, 1.8), GOLD, [q * 1.2, 2.85, 0.2]).add(box(0.26, 0.75, 0.26), stone, [q * 1.2, 2.45, -0.55]).add(box(0.2, 3.4, 0.36), GOLD, [q * 1.1, 3.7, 1.12]);
    s.add(sphere(0.22, 14, 10), JADE, [q * 1.2, 3.0, -0.7]);
  }
  // The frame: three squares, one in the other.
  for (const [w, d, c] of [[4.0, 0.42, GOLD], [2.3, 0.34, 0x1a1622], [1.5, 0.3, GOLD]] as const) for (let i = 0; i < 4; i++) {
    const a = (i * Math.PI) / 2 + Math.PI / 4;
    s.add(box(w, d, 0.36), c, [Math.cos(a) * (w / 2 - d / 2), 7.0 + Math.sin(a) * (w / 2 - d / 2), 1.2], [0, 0, a + Math.PI / 2]);
  }
  s.add(new THREE.OctahedronGeometry(0.42), 0xfff4c0, [0, 7.0, 1.1]);
  for (const q of [-1, 1]) for (let i = 0; i < 7; i++) s.add(new THREE.OctahedronGeometry(1), i % 2 ? 0xf4efe0 : JADE, [q * 2.75, 6.6 - i * 0.36, 1.2], [0, 0, 0], [0.1, 0.17, 0.1]);
  return s.joint('throne');
}

/** `dir`: which way he moves in his own frame (right, forward), m/s. `dark`: what he gathers is darkness. */
export function poseEmperor(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number, dir: [number, number], dark: boolean): void {
  const v = (n: string) => p[n] ?? 0;
  const air = Math.min(1, Math.abs(v('turn')));
  const seat = Math.min(1, v('seat'));
  const go = Math.min(1, speed / 4) * (1 - air) * (1 - Math.min(1, v('hip') / 0.5));
  const l = Math.hypot(...dir) || 1;
  const [mx, mz] = [dir[0] / l, -dir[1] / l];
  const run = go * Math.min(1, speed / 11);
  const whirl = Math.min(1, v('whirl'));
  j.rig.rotation.set(-v('spin') * Math.PI * 2, whirl > 0.02 ? whirl * t * 24 : 0, v('tilt') - run * 0.12 * mx, 'XYZ');
  j.rig.position.set(0, MIDDLE - v('tilt') * v('tilt') * 0.35, 0);
  const breathe = Math.sin(t * 1.3) * 0.006;
  // (He hardly seems to walk: he glides.)
  const hipY = HIP - v('hip') + breathe + run * 0.02 * Math.abs(Math.sin(walk));
  j.body.position.set(0, hipY, 0);
  const twist = v('by') + go * 0.05 * Math.sin(walk);
  const lean = v('bx') + run * 0.2 * Math.max(0, dir[1] / l);
  j.body.rotation.set(-lean + breathe, twist, 0, 'YXZ');
  const nod = lean * 0.8;
  j.head.rotation.set(nod, -twist * 0.85, 0, 'YXZ');
  // The cloth: hangs straight down whatever the head does, blown back when he hurries.
  const wind = Math.min(1, Math.max(-0.4, dir[1] / 12)) * (1 - seat);
  const stir = v('veil');
  for (let i = 0; i < VEIL; i++) j['ve' + i].rotation.set((i ? 0 : (lean - nod) * 1 - 0.02) + (i < 3 ? 1 : 0.4) * (stir * 0.36 + whirl * 0.16 - Math.max(-0.05, wind) * 0.02) + Math.sin(t * 2 - i * 0.8) * (0.012 + 0.04 * stir) , 0, Math.sin(t * 1.3 - i * 0.7) * (0.012 + 0.05 * stir));
  j.eyes.visible = stir > 0.25;
  for (const n of ['F', 'B']) for (let i = 0; i < 6; i++) j[`bd${n}${i}`].rotation.set((n === 'F' ? 1 : -1) * whirl * 1.1 - nod * 0.2 + wind * -0.5 + Math.sin(t * 2.6 + i) * 0.05, 0, Math.sin(t * 2.1 + i * 0.9) * 0.05);
  for (let i = 0; i < BRAID; i++) j['br' + i].rotation.set((i ? 0 : lean - nod - 0.16) - (i < 4 ? 0.1 : 0.03) * (wind * 1.4 + whirl * 2.4 + air * 0.6) + Math.sin(t * 1.7 - i * 0.6) * 0.03, 0, Math.sin(t * 1.2 - i * 0.5) * 0.04 + whirl * (i < 4 ? 0.12 : 0));
  // The trains fall to the floor and lie on it; in the air and in a spin they stream.
  const fly = Math.max(air * (1 - seat), whirl);
  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    for (let i = 0; i < TRAIN; i++) {
      const bend = i === 0 ? lean - 0.2 - 0.5 * wind * (1 - fly) - 0.75 * fly : i < 3 ? -0.06 - 0.12 * wind * (1 - fly) : i < 5 ? (-0.55 + 0.4 * fly) * (1 - 0.3 * Math.max(0, wind)) : -0.12 * (1 - fly);
      j[`tr${n}${i}`].rotation.set(bend + Math.sin(t * 1.9 - i * 0.7 + s) * (0.025 + 0.06 * Math.max(fly, wind)), 0, i === 0 ? s * (0.12 + 0.5 * whirl + 0.3 * seat) : s * 0.03 + Math.sin(t * 1.4 - i * 0.6 + s) * 0.03, 'ZXY');
    }
  }
  // Lightning: flickers from place to place.
  const volt = Math.max(0, v('volt'));
  j.volt.position.y = -v('hip') * 0.6;
  j.volt.children.forEach((c, i) => {
    const on = volt > 0.05 && hash01(120, i, Math.floor(t * 14)) < 0.25 + volt * 0.45;
    c.visible = on;
    c.scale.setScalar(on ? 0.6 + 0.7 * Math.min(1.6, volt) : 0.001);
    c.rotation.y = i * 2.4 + Math.floor(t * 14) * 1.7;
  });
  for (const [n, on] of [['lux', !dark], ['nox', dark]] as const) {
    j[n].visible = on && v(n) > 0.02;
    j[n].scale.setScalar(on ? Math.max(0.001, v(n) * (1 + 0.07 * Math.sin(t * 29))) : 0.001);
    j[n].rotation.set(t * 3, t * 4.3, 0);
  }
  j.spr.visible = v('spear') > 0.02;
  j.spr.scale.setScalar(Math.max(0.001, v('spear')));
  j.spr.rotation.y = t * 30 * Math.min(1, v('spear'));

  for (const [n, s] of [['L', -1], ['R', 1]] as const) {
    const at = V(s * SHOULDER.x, SHOULDER.y, SHOULDER.z).applyEuler(j.body.rotation).add(j.body.position);
    const to = V(s * HAND.x + v(n + 'x'), HAND.y + v(n + 'y'), HAND.z + v(n + 'z') + go * 0.06 * Math.sin(walk) * s).applyEuler(j.body.rotation).add(j.body.position);
    const end = reach(j['up' + n], j['lo' + n], at, to, UPPER, FORE, V(s * 0.9, -0.5, 0.5));
    // The hanging part of the sleeve: from the wrist back along the arm, and down.
    const back = j['lo' + n].position.clone().sub(end).normalize();
    const down = V(0, -1, 0.35 + 0.8 * Math.max(0, wind)).add(V(s * 0.9, 0.7, 0).multiplyScalar(whirl)).addScaledVector(V(0, 0.6, 0.7), air * (1 - seat));
    down.addScaledVector(back, -down.dot(back)).normalize();
    const side = back.clone().cross(down.clone().negate());
    j['sl' + n].quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(back, down.negate(), side));
    j['sl' + n].position.copy(end).addScaledVector(back, 0.05);
  }
  for (const [n, s, ph] of [['L', -1, 0], ['R', 1, Math.PI]] as const) {
    const k = n === 'L' ? 'l' : 'r';
    const c = Math.sin(walk + ph);
    const step = go * (0.14 + 0.24 * run) * c;
    const lift = go * (0.04 + 0.14 * run) * Math.max(0, Math.cos(walk + ph));
    const foot = V(s * 0.12 + v(k + 'x') * (1 - 0.5 * go) + mx * step, 0.075 + v(k + 'y') + lift, v(k + 'z') * (1 - 0.6 * go) + mz * step);
    const end = reach(j['th' + n], j['sh' + n], V(s * 0.1, hipY - 0.03, 0), foot, THIGH, SHIN, V(s * 0.25, 0.2, -1));
    j['bt' + n].position.copy(end);
    // (As a spear the foot points along the leg.)
    const point = s > 0 ? Math.min(1, v('spear')) : 0;
    j['bt' + n].rotation.set(-Math.min(1.1, v(k + 'y') * 1.1 + lift * 1.6) * (1 - point), s * -0.25, 0);
    j['bt' + n].scale.setScalar(Math.max(0.001, 1 - point));
    const raise = Math.max(0, Math.min(1.35, Math.atan2(-j['sh' + n].position.z, Math.max(0.05, hipY - j['sh' + n].position.y))));
    j['sk' + n].rotation.set(lean * 0.9 + raise * 0.22 - (fly * 0.35 + 0.25 * wind) * (1 - whirl), 0, s * (0.03 + 0.12 * whirl + raise * 0.16 + Math.sin(t * 1.6 + s) * 0.01));
    j['sk' + n].scale.set(1 + 0.45 * whirl, 1 - 0.25 * whirl - 0.42 * seat, 1 + 0.45 * whirl);
  }
  const knee = Math.max(0, Math.min(1.3, Math.atan2(-Math.min(j.shL.position.z, j.shR.position.z), Math.max(0.05, hipY - j.shL.position.y))));
  for (let i = 0; i < APRON; i++) j['ap' + i].rotation.set((i ? (i === 3 ? -1.1 * seat : 0) : lean + 0.2 + knee * (0.3 + 0.75 * seat) - fly * 0.2 * (1 - whirl) + whirl * 0.35) + Math.sin(t * 1.8 - i * 0.6) * 0.02, 0, Math.sin(t * 1.5 - i * 0.5) * 0.02);
}
