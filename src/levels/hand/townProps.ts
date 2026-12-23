/**
 * The furniture of a place people really live in (pure): bunks with sleepers,
 * tents, desks full of screens, heaps of food, crates, field beds, laboratory
 * glass, creatures in tanks. Everything is drawn with a few materials and a
 * colour per polygon, so a room may be as cluttered as it likes.
 *
 * `rot` is the way a piece faces (0 = +z, PI/2 = +x), as in `flatFrame`.
 */
import { hash01 } from '../../core/rng';
import type { Poly } from '../../world/chunkData';
import { box, type Out } from '../shapes/kit';
import { block, face, flatFrame, prism, type Frame } from '../shapes/arenaKit';
import { tuft } from './townKit';
import { person, type Pose } from './townFolk';

type RGB = [number, number, number];
const memo = new Map<number, RGB>();
/** A colour as painted (sRGB) to the linear multiplier the mesh wants. */
export function dye(hex: number): RGB {
  let c = memo.get(hex);
  if (!c) memo.set(hex, (c = [16, 8, 0].map((s) => (((hex >> s) & 255) / 255) ** 2.2) as RGB));
  return c;
}

const CLOTH = [0x5f6b42, 0xb5652e, 0x4a6a8a, 0x9a4238, 0xc9b88a, 0x6d6f72, 0x7a5a78, 0x3f7a68, 0xd0a03c];
const BRIGHT = [0xc0392e, 0xe0a52c, 0x3f7f9f, 0x5a8f4a, 0xe8e2d0, 0xd8753a, 0x7a4a8a];
const PAPER = [0xf3ecd8, 0xe8dcb8, 0xffffff, 0xd8e4ec, 0xf2d9a8];
const pick = <T>(a: T[], k: number): T => a[Math.floor(k * a.length) % a.length];
export const cloth = (k: number) => pick(CLOTH, hash01(8800, Math.round(k * 977)));

/** One placed piece: a local frame with coloured blocks and collision. */
export class Piece {
  readonly P: Poly[];
  readonly F: Frame;
  constructor(readonly o: Out, readonly x: number, readonly y: number, readonly z: number, readonly rot: number) {
    this.P = o.polys;
    this.F = flatFrame(x, y, z, rot);
  }
  /** Colour whatever `f` adds. */
  tint(color: number, f: () => void): this {
    const n = this.P.length;
    f();
    const t = dye(color);
    for (let i = n; i < this.P.length; i++) this.P[i].tint = t;
    return this;
  }
  /** A block: u to the right, y up, d away from the viewer. */
  b(u0: number, y0: number, d0: number, u1: number, y1: number, d1: number, color: number, mat = 'paint', under = false): this {
    return this.tint(color, () => block(this.P, this.F, u0, y0, d0, u1, y1, d1, mat, { sides: true, back: true, under }));
  }
  /** Something round and upright at (u, d). */
  can(u: number, d: number, r: number, y0: number, y1: number, color: number, r1 = r, n = 7, mat = 'paint'): this {
    const [x, y, z] = this.F(u, 0, d);
    return this.tint(color, () => prism(this.P, x, z, r, r1, y + y0, y + y1, n, mat));
  }
  /** A free face (seen from both sides when `two`). */
  f(pts: Array<[number, number, number]>, color: number, mat = 'cloth', two = false, shade = 1): this {
    const uv = pts.map(([u, y, d]) => [u + d * 0.3, y + d] as [number, number]);
    return this.tint(color, () => {
      face(this.P, this.F, pts, uv, mat, shade);
      if (two) face(this.P, this.F, [...pts].reverse(), [...uv].reverse(), mat, shade * 0.8);
    });
  }
  /** A picture on the front. */
  pic(u0: number, y0: number, u1: number, y1: number, d: number, mat: string): this {
    face(this.P, this.F, [[u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d]], [[0, 0], [1, 0], [1, 1], [0, 1]], mat);
    return this;
  }
  /** What one bumps into. */
  hit(u0: number, d0: number, u1: number, d1: number, h: number, y0 = 0): this {
    const c = [this.F(u0, 0, d0), this.F(u1, 0, d0), this.F(u1, 0, d1), this.F(u0, 0, d1)];
    const k = Math.abs(Math.sin(this.rot * 2)) * 0.14; // turned pieces: a slightly smaller box
    const [xs, zs] = [c.map((p) => p[0]), c.map((p) => p[2])];
    const [x0, x1, z0, z1] = [Math.min(...xs), Math.max(...xs), Math.min(...zs), Math.max(...zs)];
    const [ex, ez] = [(x1 - x0) * k, (z1 - z0) * k];
    box(this.o.solids, x0 + ex, this.y + y0, z0 + ez, x1 - ex, this.y + h, z1 - ez, 'hidden');
    return this;
  }
  /** Someone at (u, d), facing the viewer turned by `turn`. */
  who(who: string, u: number, y: number, d: number, turn = 0, pose: Pose = 'stand'): this {
    const [x, , z] = this.F(u, 0, d);
    person(who, x, this.y + y, z, this.rot + turn, pose);
    return this;
  }
}
const at = (o: Out, x: number, y: number, z: number, rot = 0) => new Piece(o, x, y, z, rot);
const rnd = (x: number, z: number, k: number) => hash01(8801, Math.round(x * 50), Math.round(z * 50), k);

// --- Light -----------------------------------------------------------------

/** A bare bulb on a wire. */
export function bulb(o: Out, x: number, y: number, z: number, I = 2, drop = 0.6): void {
  box(o.decor, x - 0.012, y, z - 0.012, x + 0.012, y + drop, z + 0.012, 'black-iron');
  prism(o.polys, x, z, 0.05, 0.1, y - 0.16, y - 0.05, 6, 'lantern', { cap: false });
  prism(o.polys, x, z, 0.1, 0.03, y - 0.05, y + 0.03, 6, 'lantern');
  o.lights.push({ x, y: y - 0.25, z, I });
}

/** A camping lantern on the floor or a table. */
export function campLight(o: Out, x: number, y: number, z: number, I = 1.1): void {
  at(o, x, y, z).can(0, 0, 0.08, 0, 0.05, 0x3a4a3a).can(0, 0, 0.07, 0.2, 0.26, 0x3a4a3a);
  prism(o.polys, x, z, 0.055, 0.055, y + 0.05, y + 0.2, 6, 'lantern', { cap: false });
  o.lights.push({ x, y: y + 0.4, z, I });
}

/** A wire of small lights between two points. */
export function fairyLights(o: Out, a: [number, number, number], b: [number, number, number], sag = 0.5): void {
  const n = Math.max(4, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 0.9));
  const pt = (t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t - Math.sin(t * Math.PI) * sag, a[2] + (b[2] - a[2]) * t];
  for (let i = 0; i < n; i++) {
    const [p, q] = [pt(i / n), pt((i + 1) / n)];
    for (const h of [0.015, -0.015]) o.polys.push({ mat: 'black-iron', p: [...p, ...q, q[0], q[1] + h, q[2], p[0], p[1] + h, p[2]], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
    if (i) prism(o.polys, p[0], p[2], 0.035, 0.035, p[1] - 0.1, p[1] - 0.02, 5, 'lantern');
  }
  const m = pt(0.5);
  o.lights.push({ x: m[0], y: m[1] - 0.2, z: m[2], I: 1.2 });
}

/** A cable lying about on the floor. */
export function cable(o: Out, y: number, pts: Array<[number, number]>, color = 0x1c1c1e): void {
  for (let i = 0; i + 1 < pts.length; i++) {
    const [[a, b], [c, d]] = [pts[i], pts[i + 1]];
    const n = 5;
    const l = Math.hypot(c - a, d - b) || 1;
    const [ex, ez] = [-(d - b) / l, (c - a) / l];
    const p = (t: number, s: number) => {
      const w = Math.sin(t * Math.PI * 2 + i) * 0.14 + s * 0.018;
      return [a + (c - a) * t + ex * w, y + 0.012, b + (d - b) * t + ez * w];
    };
    for (let k = 0; k < n; k++) o.polys.push({ mat: 'paint', tint: dye(color), p: [...p(k / n, -1), ...p(k / n, 1), ...p((k + 1) / n, 1), ...p((k + 1) / n, -1)], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }
}

// --- Loose things ------------------------------------------------------------

/** Sheets of paper scattered flat. */
export function papers(o: Out, x: number, y: number, z: number, rx: number, rz: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const p = at(o, x + (rnd(x, z, i) - 0.5) * 2 * rx, y + 0.008 + (i % 4) * 0.003, z + (rnd(x, z, i + 50) - 0.5) * 2 * rz, rnd(x, z, i + 90) * 6.28);
    p.f([[-0.105, 0, -0.15], [0.105, 0, -0.15], [0.105, 0, 0.15], [-0.105, 0, 0.15]], pick(PAPER, rnd(x, z, i + 130)), 'paint');
    if (i % 3 === 0) for (let k = 0; k < 3; k++) p.f([[-0.08, 0.002, -0.1 + k * 0.07], [0.06, 0.002, -0.1 + k * 0.07], [0.06, 0.002, -0.08 + k * 0.07], [-0.08, 0.002, -0.08 + k * 0.07]], 0x55565a, 'paint');
  }
}

/** Notes, photographs and plans pinned all over a wall (`rot` = the way the wall faces). */
export function pinned(o: Out, x: number, y: number, z: number, rot: number, w: number, n: number): void {
  const p = at(o, x, y, z, rot);
  for (let i = 0; i < n; i++) {
    const [u, v, s, c] = [600, 640, 680, 720].map((k) => rnd(x, z, i + k));
    const [a, b] = [(u - 0.5) * w, 1 + v * 1];
    const [hw, hh] = [0.07 + s * 0.09, 0.1 + c * 0.08];
    const l = (c - 0.5) * 0.12;
    const photo = i % 4 === 1;
    const d = -0.012 - (i % 5) * 0.002;
    const quad = (x0: number, y0: number, x1: number, y1: number, e: number, col: number) => p.f([[a + x0 + y0 * l, b + y0 - x0 * l, e], [a + x1 + y0 * l, b + y0 - x1 * l, e], [a + x1 + y1 * l, b + y1 - x1 * l, e], [a + x0 + y1 * l, b + y1 - x0 * l, e]], col, 'paint', true);
    quad(-hw, -hh, hw, hh, d, photo ? 0xefeadc : pick(PAPER, s));
    if (photo) quad(-hw * 0.82, -hh * 0.55, hw * 0.82, hh * 0.86, d - 0.002, pick([0x4a4428, 0x1c2024, 0x3a4a50, 0x5a5230], u));
    else for (let k = 0; k < 4; k++) quad(-hw * 0.75, hh * (0.55 - k * 0.32), hw * (0.35 + rnd(x + k, z, i) * 0.4), hh * (0.62 - k * 0.32), d - 0.002, 0x55565a);
    quad(-0.012, hh * 0.86, 0.012, hh * 0.86 + 0.024, d - 0.004, 0xc03028);
  }
}

/** Coats, bags and helmets on a row of hooks. */
export function hooks(o: Out, x: number, y: number, z: number, rot: number, n: number): void {
  const p = at(o, x, y, z, rot);
  const w = n * 0.17;
  p.b(-w, 1.72, -0.03, w, 1.8, 0, 0x5c4428, 'plank');
  for (let i = 0; i < n; i++) {
    const u = -w + 0.17 + i * 0.34;
    const c = pick(CLOTH, rnd(x, z, 760 + i));
    if (i % 4 === 3) p.can(u, -0.12, 0.14, 1.52, 1.66, 0xe8b820, 0.08, 8);
    else if (i % 4 === 2) p.b(u - 0.13, 1.2, -0.17, u + 0.13, 1.6, -0.03, c, 'cloth').b(u - 0.02, 1.6, -0.06, u + 0.02, 1.76, -0.03, 0x3a3428);
    else p.b(u - 0.15, 0.82 + (i % 3) * 0.08, -0.13, u + 0.15, 1.7, -0.03, c, 'cloth').b(u - 0.21, 1.05, -0.11, u - 0.15, 1.62, -0.04, c, 'cloth').b(u + 0.15, 1.05, -0.11, u + 0.21, 1.62, -0.04, c, 'cloth');
  }
}

/** Food and dishes strewn over a surface: tins, bottles, bowls, bread, fruit, packets. */
export function food(o: Out, x: number, y: number, z: number, rx: number, rz: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [a, b, k, c] = [rnd(x, z, i + 200), rnd(x, z, i + 260), rnd(x, z, i + 320), rnd(x, z, i + 380)];
    const p = at(o, x + (a - 0.5) * 2 * rx, y, z + (b - 0.5) * 2 * rz, k * 6.28);
    const q = Math.floor(rnd(x, z, i + 440) * 9);
    if (q === 0) p.can(0, 0, 0.042, 0, 0.11, pick(BRIGHT, c)).can(0, 0, 0.043, 0.11, 0.115, 0xc8ccd0);
    else if (q === 1) p.can(0, 0, 0.035, 0, 0.16, 0xe8eef0).can(0, 0, 0.036, 0.05, 0.11, 0xe0c060).can(0, 0, 0.016, 0.16, 0.21, 0x3a6ab0); // almond water
    else if (q === 2) p.can(0, 0, 0.045, 0, 0.06, pick([0xe8e2d0, 0x9a4238, 0x4a6a8a], c), 0.085, 9).can(0, 0, 0.07, 0.045, 0.05, pick([0xb06a30, 0xd8c890, 0x7a8a3a], k));
    else if (q === 3) p.b(-0.13, 0, -0.05, 0.13, 0.08, 0.05, 0xb87a3a).b(-0.11, 0.08, -0.035, 0.11, 0.1, 0.035, 0xd09a54); // bread
    else if (q === 4) for (let j = 0; j < 3; j++) p.can((j - 1) * 0.085, (j % 2) * 0.06, 0.03, 0, 0.07, pick([0xc83a2a, 0xe09a2a, 0x8aa83a], c + j * 0.05), 0.026, 6);
    else if (q === 5) p.b(-0.08, 0, -0.03, 0.08, 0.22, 0.03, pick(BRIGHT, c)).b(-0.05, 0.08, -0.034, 0.05, 0.16, 0.03, 0xf3ecd8); // a packet
    else if (q === 6) p.can(0, 0, 0.12, 0, 0.018, 0xe8e6de, 0.13, 10).b(-0.04, 0.018, -0.03, 0.06, 0.05, 0.03, 0x9a5a2c);
    else if (q === 7) p.can(0, 0, 0.04, 0, 0.095, pick([0xe8e2d0, 0x3f7f9f, 0x9a4238], c)).b(0.04, 0.025, -0.01, 0.065, 0.075, 0.01, 0xe8e2d0); // a mug
    else p.b(-0.12, 0, -0.08, 0.12, 0.05, 0.08, 0x8a8f94).b(-0.1, 0.05, -0.06, 0.1, 0.056, 0.06, pick([0xb5652e, 0xd8c890, 0x5a7a3a], c)); // a ration tin
  }
}

/** Boxes, crates and cartons piled anyhow over an area. */
export function pile(o: Out, x: number, y: number, z: number, n: number, seed = 1): void {
  let top = 0;
  for (let i = 0; i < n; i++) {
    const k = (j: number) => hash01(8810, seed, Math.round(x * 10), Math.round(z * 10), i * 7 + j);
    const [w, h, d] = [0.22 + k(1) * 0.16, 0.26 + k(2) * 0.26, 0.2 + k(3) * 0.12];
    const up = i >= Math.ceil(n * 0.55) && top > 0;
    const [px, pz] = up ? [x + (k(4) - 0.5) * 0.3, z + (k(5) - 0.5) * 0.3] : [x + (i % 2 ? 1 : -1) * (0.28 + (i >> 1) * 0.1), z + ((i >> 1) % 2 ? 0.36 : -0.3) + (k(5) - 0.5) * 0.1];
    const p = at(o, px, y + (up ? top : 0), pz, (k(6) - 0.5) * 0.7);
    const kind = Math.floor(k(0) * 4);
    if (kind === 0) p.b(-w, 0, -d, w, h, d, 0xa9824e, 'plank').b(-w - 0.01, h * 0.42, -d - 0.012, w + 0.01, h * 0.56, d + 0.012, 0x7a5a34, 'plank');
    else if (kind === 1) p.b(-w, 0, -d, w, h, d, 0xb58c5c).b(-w - 0.002, 0, -0.03, w + 0.002, h + 0.003, 0.03, 0xd8c49a);
    else if (kind === 2) p.b(-w, 0, -d, w, h, d, pick([0x3f6a4a, 0x46586a, 0x8a3a30], k(8))).b(-0.08, h * 0.5, -d - 0.02, 0.08, h * 0.62, d + 0.02, 0x22262a);
    else p.b(-w, 0, -d, w, h * 0.9, d, 0xc49a68).f([[-w, h * 0.9, -d], [-w * 1.7, h * 1.05, -d], [-w * 1.7, h * 1.05, d], [-w, h * 0.9, d]], 0xb58c5c, 'paint', true).b(-w * 0.7, h * 0.9, -d * 0.6, w * 0.3, h * 1.05, d * 0.4, pick(CLOTH, k(9)), 'cloth');
    if (!up) top = Math.max(top, h);
  }
  const r = n < 3 ? 0.35 : 0.55;
  box(o.solids, x - r, y, z - r, x + r, y + Math.max(0.5, top + (n > 3 ? 0.35 : 0)), z + r, 'hidden');
}

/** Backpacks, boots, blankets, bags dropped around. */
export function belongings(o: Out, x: number, y: number, z: number, rx: number, rz: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [a, b, c, q] = [0, 1, 2, 3].map((j) => rnd(x, z, 500 + i * 5 + j));
    const p = at(o, x + (a - 0.5) * 2 * rx, y, z + (b - 0.5) * 2 * rz, c * 6.28);
    const col = pick(CLOTH, q);
    if (i % 5 === 0) p.b(-0.17, 0, -0.11, 0.17, 0.44, 0.1, col, 'cloth').b(-0.13, 0.05, -0.18, 0.13, 0.24, -0.11, col, 'cloth').b(-0.15, 0.44, -0.08, 0.15, 0.52, 0.08, 0x3a3428, 'cloth');
    else if (i % 5 === 1) for (const s of [-0.09, 0.09]) p.b(s - 0.05, 0, -0.13, s + 0.05, 0.09, 0.13, 0x3a2a1e).b(s - 0.05, 0.09, 0.02, s + 0.05, 0.24, 0.13, 0x4a3626);
    else if (i % 5 === 2) p.b(-0.32, 0, -0.24, 0.28, 0.07, 0.22, col, 'cloth').b(-0.2, 0.07, -0.14, 0.3, 0.13, 0.2, pick(CLOTH, a), 'cloth').b(-0.25, 0.13, -0.18, 0.05, 0.17, 0.05, pick(CLOTH, c), 'cloth');
    else if (i % 5 === 3) p.b(-0.2, 0, -0.14, 0.2, 0.05, 0.14, 0x6a2f2a).b(-0.17, 0.05, -0.12, 0.2, 0.09, 0.13, 0x2f4a6a).b(-0.15, 0.09, -0.13, 0.17, 0.12, 0.1, 0xc9b88a);
    else p.can(0, 0, 0.13, 0, 0.27, 0x8a9296, 0.16, 9).can(0, 0, 0.14, 0.2, 0.21, 0x6a9aa8, 0.14, 9);
  }
}

// --- Beds and shelters ------------------------------------------------------------

/** A sleeper lying in frame `p` with the head at the far end; `y` = the mattress top. */
function sleeper(p: Piece, y: number, d: number, quilt: number, who: string, u = 0): void {
  p.who(who, u, y, d, Math.PI, 'lie');
  p.b(u - 0.36, y, d - 1.02, u + 0.36, y + 0.27, d + 0.3, quilt, 'cloth').b(u - 0.42, y, d - 1.04, u + 0.42, y + 0.1, d + 0.34, quilt, 'cloth').b(u - 0.37, y + 0.27, d + 0.16, u + 0.37, y + 0.29, d + 0.31, 0xe8e2d0, 'cloth');
}

/** A bed (or two, one above the other); its foot towards `rot`. `asleep` = who lies in it (below, above). */
export function bed(o: Out, x: number, y: number, z: number, rot: number, opt: { bunk?: boolean; asleep?: [string?, string?]; steel?: boolean } = {}): void {
  const p = at(o, x, y, z, rot);
  const k = rnd(x, z, 700 + Math.round(y));
  const wood = opt.steel ? 0x5a6468 : pick([0x7a5434, 0x8a6440, 0x5a4028], k);
  const m = opt.steel ? 'paint' : 'plank';
  const levels = opt.bunk ? [0.32, 1.38] : [0.32];
  const h = opt.bunk ? 1.85 : 0.62;
  for (const u of [-0.45, 0.4]) for (const d of [-1, 0.95]) p.b(u, 0, d, u + 0.05, h, d + 0.05, wood, m);
  levels.forEach((l, i) => {
    const q = pick(CLOTH, rnd(x, z, 710 + i + Math.round(y)));
    p.b(-0.45, l - 0.1, -1, 0.45, l, 1, wood, m, true).b(-0.42, l, -0.97, 0.42, l + 0.13, 0.97, 0xddd6c2, 'cloth');
    const top = l + 0.13;
    p.b(-0.28, top, 0.6, 0.26, top + 0.1, 0.92, 0xf0ece0, 'cloth');
    const who = opt.asleep?.[i];
    if (who) sleeper(p, top, -0.02, q, who);
    else if (rnd(x, z, 720 + i) < 0.6) p.b(-0.43, top, -0.98, 0.43, top + 0.06, 0.2, q, 'cloth').b(-0.44, top + 0.06, -0.1, 0.2, top + 0.14, 0.34, q, 'cloth').f([[-0.445, l - 0.22, -0.8], [-0.445, l - 0.22, 0], [-0.445, top + 0.05, 0], [-0.445, top + 0.05, -0.8]], q, 'cloth', true);
    else p.b(-0.3, top, -0.9, 0.3, top + 0.2, -0.5, q, 'cloth'); // folded
  });
  if (opt.bunk) {
    for (const u of [-0.45, 0.42]) p.b(u, 1.66, -0.2, u + 0.03, 1.7, 0.95, wood, m);
    for (let i = 0; i < 4; i++) p.b(0.46, 0.35 + i * 0.3, -0.85, 0.49, 0.39 + i * 0.3, -0.5, wood, m);
    for (const d of [-0.87, -0.5]) p.b(0.45, 0, d, 0.5, 1.7, d + 0.04, wood, m);
  }
  p.hit(-0.46, -1.02, 0.5, 1.02, opt.bunk ? 1.8 : 0.5);
}

/** Someone on a mat on the floor, wrapped in a sleeping bag. */
export function sleepingBag(o: Out, x: number, y: number, z: number, rot: number, who?: string): void {
  const p = at(o, x, y, z, rot);
  const q = cloth(x * 3 + z);
  p.b(-0.4, 0, -1.02, 0.4, 0.05, 1.02, 0x4a5a6a, 'cloth').b(-0.2, 0.05, 0.66, 0.2, 0.15, 0.96, pick(CLOTH, rnd(x, z, 2)), 'cloth');
  if (who) sleeper(p, 0.05, -0.02, q, who);
  else p.b(-0.35, 0.05, -0.98, 0.35, 0.12, 0.5, q, 'cloth').f([[-0.3, 0.125, 0.1], [0.36, 0.2, 0.0], [0.4, 0.125, 0.6], [-0.1, 0.125, 0.62]], q, 'cloth', true, 1.2);
}

/** A ridge tent with its flaps tied back; someone may sleep in it. */
export function tent(o: Out, x: number, y: number, z: number, rot: number, color: number, who?: string, s = 1): void {
  const p = at(o, x, y, z, rot);
  const [w, h, l] = [1.05 * s, 1.5 * s, 1.25 * s];
  for (const e of [-1, 1]) {
    // The sides sag a little between ridge and pegs.
    const [a, b, c]: Array<[number, number]> = [[e * w, 0], [e * w * 0.46, h * 0.48], [0, h]];
    for (const [q, r] of [[a, b], [b, c]]) p.f([[q[0], q[1], -l], [q[0], q[1], l], [r[0], r[1], l], [r[0], r[1], -l]], color, 'cloth', true, e > 0 ? 1 : 0.92);
    p.f([[e * w, 0, -l], [e * w * 0.62, 0, -l - 0.18], [e * w * 0.3, h * 0.55, -l - 0.06], [0, h, -l]], color, 'cloth', true, 0.86);
    p.b(e * (w + 0.22) - 0.02, 0, -l, e * (w + 0.22) + 0.02, 0.12, -l + 0.04, 0x9a9a92).b(e * (w + 0.22) - 0.02, 0, l, e * (w + 0.22) + 0.02, 0.12, l + 0.04, 0x9a9a92);
  }
  p.f([[w, 0, l], [-w, 0, l], [0, h, l]], color, 'cloth', true, 0.7);
  p.b(-0.02, 0, -l - 0.02, 0.02, h + 0.06, -l + 0.02, 0xb8b4a8).b(-w, 0, -l, w, 0.02, l, 0x55584a, 'cloth');
  const q = pick(CLOTH, rnd(x, z, 3));
  // (The head at the open end, so one can see that somebody is home.)
  if (who) {
    const r = at(o, x, y, z, rot + Math.PI);
    r.b(-0.38, 0.02, -1, 0.38, 0.08, 1, 0x6a7a8a, 'cloth');
    sleeper(r, 0.08, 0, q, who);
  } else p.b(-0.4, 0.02, -0.9, 0.3, 0.14, 0.9, q, 'cloth').b(0.35, 0.02, -0.4, 0.7, 0.3, 0.1, pick(CLOTH, rnd(x, z, 4)), 'cloth');
  p.hit(-w * 0.8, -l, w * 0.8, l, h * 0.8);
}

/** A sagging awning on four poles. */
export function awning(o: Out, x: number, y: number, z: number, rot: number, w: number, d: number, h: number, color: number, stripe?: number): void {
  const p = at(o, x, y, z, rot);
  const n = 6;
  for (let i = 0; i < n; i++) {
    const [a, b] = [-w + (2 * w * i) / n, -w + (2 * w * (i + 1)) / n];
    const sag = (u: number) => h - 0.22 * (1 - (u / w) ** 2);
    const c = stripe !== undefined && i % 2 ? stripe : color;
    p.f([[a, sag(a) - 0.25, -d], [b, sag(b) - 0.25, -d], [b, sag(b) + 0.1, d], [a, sag(a) + 0.1, d]], c, 'cloth', true, 1.05);
    p.f([[a, sag(a) - 0.5, -d], [b, sag(b) - 0.5, -d], [b, sag(b) - 0.25, -d], [a, sag(a) - 0.25, -d]], c, 'cloth', true);
  }
  for (const e of [-w, w]) for (const [q, t] of [[-d, h - 0.25], [d, h + 0.1]]) p.b(e - 0.03, 0, q - 0.03, e + 0.03, t, q + 0.03, 0x8a7a5a, 'plank').hit(e - 0.05, q - 0.05, e + 0.05, q + 0.05, 2);
}

/** A cloth hung from a rail to make a room of a corner. */
export function curtain(o: Out, x0: number, z0: number, x1: number, z1: number, y: number, h: number, color: number, solid = true): void {
  const l = Math.hypot(x1 - x0, z1 - z0);
  const p = at(o, x0, y, z0, Math.atan2(-(z1 - z0), x1 - x0));
  const n = Math.max(2, Math.round(l / 0.28));
  const wave = (i: number) => (i % 2 ? 0.05 : -0.05);
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * l, ((i + 1) / n) * l];
    p.f([[a, 0.08, wave(i)], [b, 0.08, wave(i + 1)], [b, h, wave(i + 1) * 0.6], [a, h, wave(i) * 0.6]], color, 'cloth', true, i % 2 ? 1 : 0.9);
  }
  p.b(-0.05, h, -0.015, l + 0.05, h + 0.03, 0.015, 0x6a6a66);
  if (solid) p.hit(0, -0.05, l, 0.05, h);
}

/** Washing on a line. */
export function washing(o: Out, a: [number, number, number], b: [number, number, number], n: number): void {
  const l = Math.hypot(b[0] - a[0], b[2] - a[2]);
  const p = at(o, a[0], a[1], a[2], Math.atan2(-(b[2] - a[2]), b[0] - a[0]));
  p.b(0, 0, -0.01, l, 0.015, 0.01, 0xd8d0b8);
  for (let i = 0; i < n; i++) {
    const u = (l * (i + 0.5)) / n;
    const k = rnd(a[0], a[2], 800 + i);
    const c = pick([...CLOTH, 0xe8e2d0, 0xe8e2d0, 0xd8d8d0], rnd(a[0], a[2], 840 + i));
    const w = Math.min(0.3, (l / n) * 0.42);
    if (k < 0.4) p.f([[u - w, -0.75, 0], [u + w, -0.75, 0.03], [u + w, 0, 0], [u - w, 0, 0]], c, 'cloth', true); // a towel
    else if (k < 0.75) p.f([[u - w * 0.7, -0.62, 0], [u + w * 0.7, -0.62, 0], [u + w * 0.7, 0, 0], [u - w * 0.7, 0, 0]], c, 'cloth', true).f([[u - w * 1.25, -0.34, 0.01], [u - w * 0.7, -0.4, 0.01], [u - w * 0.7, 0, 0.01], [u - w * 0.9, 0, 0.01]], c, 'cloth', true).f([[u + w * 0.7, -0.4, 0.01], [u + w * 1.25, -0.34, 0.01], [u + w * 0.9, 0, 0.01], [u + w * 0.7, 0, 0.01]], c, 'cloth', true);
    else for (const s of [-1, 1]) p.f([[u + s * w * 0.35 - w * 0.3, -0.85, 0], [u + s * w * 0.35 + w * 0.3, -0.85, 0], [u + s * w * 0.3 + w * 0.32, 0, 0], [u + s * w * 0.3 - w * 0.32, 0, 0]], c, 'cloth', true);
  }
}

// --- Tables, chairs, stoves -------------------------------------------------------------

export function table(o: Out, x: number, y: number, z: number, rot: number, w: number, d: number, opt: { h?: number; color?: number; food?: number; papers?: number; steel?: boolean } = {}): void {
  const p = at(o, x, y, z, rot);
  const h = opt.h ?? 0.74;
  const c = opt.color ?? (opt.steel ? 0xc4cacc : 0x8a6440);
  const m = opt.steel ? 'paint' : 'plank';
  p.b(-w, h - 0.05, -d, w, h, d, c, m, true);
  for (const u of [-w + 0.05, w - 0.1]) for (const q of [-d + 0.05, d - 0.1]) p.b(u, 0, q, u + 0.05, h - 0.05, q + 0.05, opt.steel ? 0x8a9094 : 0x5a4028, m);
  p.hit(-w, -d, w, d, h);
  const side = Math.abs(Math.sin(rot)) > 0.7;
  const [rx, rz] = side ? [d * 0.8, w * 0.85] : [w * 0.85, d * 0.8];
  if (opt.papers) papers(o, x, y + h, z, rx, rz, opt.papers);
  if (opt.food) food(o, x, y + h, z, rx, rz, opt.food);
}

export function chair(o: Out, x: number, y: number, z: number, rot: number, who?: string, fallen = false): void {
  if (fallen) {
    at(o, x, y, z, rot).b(-0.2, 0, -0.45, 0.2, 0.04, 0, 0x6a6a5a).b(-0.2, 0, 0, 0.2, 0.42, 0.04, 0x8a4a34).b(-0.19, 0, 0.04, -0.16, 0.03, 0.44, 0x4a4a44).b(0.16, 0.38, 0.04, 0.19, 0.41, 0.44, 0x4a4a44);
    return;
  }
  const c = pick([0x8a4a34, 0x4a6a6a, 0x7a6a4a, 0x5a5a5a], rnd(x, z, 5));
  const p = at(o, x, y, z, rot);
  p.b(-0.2, 0.42, -0.2, 0.2, 0.46, 0.2, c, 'paint', true).b(-0.19, 0.46, 0.17, 0.19, 0.88, 0.2, c);
  for (const u of [-0.19, 0.16]) for (const d of [-0.19, 0.16]) p.b(u, 0, d, u + 0.03, 0.42, d + 0.03, 0x4a4a44);
  p.hit(-0.18, -0.18, 0.18, 0.18, 0.44);
  if (who) p.who(who, 0, 0, 0, 0, 'sit');
}

/** A worn sofa; up to two people on it. */
export function sofa(o: Out, x: number, y: number, z: number, rot: number, color: number, who: Array<string | undefined> = []): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.95, 0.08, -0.4, 0.95, 0.4, 0.42, color, 'cloth').b(-0.95, 0.4, 0.2, 0.95, 0.86, 0.44, color, 'cloth').b(-1.08, 0.05, -0.4, -0.9, 0.6, 0.44, color, 'cloth').b(0.9, 0.05, -0.4, 1.08, 0.6, 0.44, color, 'cloth');
  for (const s of [-1, 1]) p.b(s * 0.45 - 0.42, 0.4, -0.38, s * 0.45 + 0.42, 0.48, 0.2, color, 'cloth');
  p.b(-0.85, 0.48, 0.05, -0.5, 0.75, 0.18, 0xc9b88a, 'cloth').b(0.3, 0.84, 0.1, 1, 0.89, 0.47, cloth(x + z), 'cloth').b(0.32, 0.45, 0.17, 0.9, 0.87, 0.2, cloth(x + z), 'cloth');
  p.hit(-1.05, -0.4, 1.05, 0.44, 0.48).hit(-1.05, 0.2, 1.05, 0.44, 0.86);
  who.forEach((w, i) => w && p.who(w, i ? 0.42 : -0.42, 0.02, 0, (i ? 1 : -1) * 0.2, 'sit'));
}

/** A camp stove with a steaming pot. */
export function stove(o: Out, x: number, y: number, z: number, big = false): void {
  const s = big ? 1.7 : 1;
  const p = at(o, x, y, z, rnd(x, z, 9));
  p.can(0, 0, 0.16 * s, 0, 0.16, 0x3a3c3e).can(0, 0, 0.17 * s, 0.2, 0.2 + 0.22 * s, 0x8a9094, 0.18 * s, 11).can(0, 0, 0.155 * s, 0.2 + 0.22 * s, 0.205 + 0.22 * s, 0xb0702e, 0.155 * s, 11);
  prism(o.polys, x, z, 0.13 * s, 0.1 * s, y + 0.15, y + 0.21, 8, 'ember');
  p.b(0.05, 0.2 + 0.1 * s, -0.01, 0.08, 0.42 + 0.3 * s, 0.01, 0xc8ccd0);
  box(o.solids, x - 0.2 * s, y, z - 0.2 * s, x + 0.2 * s, y + 0.45, z + 0.2 * s, 'hidden');
  o.lights.push({ x, y: y + 0.7, z, I: 0.7 });
}

/** An open fire in a ring of stones. */
export function campfire(o: Out, x: number, y: number, z: number): void {
  const p = at(o, x, y, z);
  for (let i = 0; i < 9; i++) p.can(Math.cos(i * 0.7) * 0.48, Math.sin(i * 0.7) * 0.48, 0.14, 0, 0.16, 0x7a756a, 0.09, 5);
  for (let i = 0; i < 5; i++) at(o, x, y, z, i * 1.26).f([[-0.05, 0.02, -0.34], [0.05, 0.02, -0.34], [0.03, 0.36, 0], [-0.03, 0.36, 0]], 0x4a3020, 'plank', true);
  for (let i = 0; i < 3; i++) {
    const F = flatFrame(x, y, z, i * 1.05);
    for (const r of [0, 1]) face(o.polys, F, r ? [[0.22, 0.1, 0], [-0.22, 0.1, 0], [0.04, 0.75 - i * 0.12, 0]] : [[-0.22, 0.1, 0], [0.22, 0.1, 0], [0.04, 0.75 - i * 0.12, 0]], [[0, 0], [1, 0], [0.5, 1]], i % 2 ? 'lantern' : 'ember');
  }
  box(o.solids, x - 0.4, y, z - 0.4, x + 0.4, y + 0.5, z + 0.4, 'hidden');
  o.lights.push({ x, y: y + 0.8, z, I: 2.2 });
}

/** Shelves crammed with tins, boxes, bottles and files. */
export function rack(o: Out, x: number, y: number, z: number, rot: number, w: number, h: number, kind: 'food' | 'files' | 'water' | 'tools' | 'medicine' = 'food', steel = false): void {
  const p = at(o, x, y, z, rot);
  const c = steel ? 0x7a8488 : 0x7a5a38;
  const m = steel ? 'paint' : 'plank';
  for (const u of [-w, w - 0.05]) p.b(u, 0, -0.2, u + 0.05, h, 0.2, c, m);
  const n = Math.max(2, Math.round(h / 0.45));
  for (let i = 0; i < n; i++) {
    const l = 0.12 + (i * (h - 0.2)) / (n - 1);
    p.b(-w, l - 0.03, -0.2, w, l, 0.2, c, m, true);
    if (i === n - 1 && h > 1.7) break;
    for (let u = -w + 0.12; u < w - 0.1; ) {
      const [a, b] = [rnd(x + u, z + i, 900), rnd(x + u, z + i, 901)];
      const room = (h - 0.2) / (n - 1) - 0.06;
      if (a < 0.1) u += 0.12;
      else if (kind === 'files') p.b(u - 0.03, l, -0.13, u + 0.03, l + Math.min(room, 0.26 + b * 0.06), 0.12, pick([0x3a4a6a, 0x8a3a30, 0xd8cfae, 0x3a5a44, 0x2a2a2a], b)), (u += 0.065);
      else if (kind === 'water') p.can(u, -0.06, 0.042, l, l + 0.18, 0xe8eef0).can(u, -0.06, 0.043, l + 0.05, l + 0.12, 0xe0c060).can(u, -0.06, 0.018, l + 0.18, l + 0.23, 0x3a6ab0), (u += 0.105);
      else if (kind === 'medicine') p.b(u - 0.06, l, -0.12, u + 0.06, l + 0.1 + b * 0.14, 0.06, a < 0.55 ? 0xf0f0ea : pick([0x9ac0d0, 0xb8d0a8], b)).b(u - 0.03, l + 0.04, -0.125, u + 0.03, l + 0.08, 0, 0xc03a34), (u += 0.15);
      else if (kind === 'tools') p.b(u - 0.08, l, -0.12, u + 0.08, l + 0.08 + b * 0.2, 0.1, pick([0xb0483a, 0x3a3c40, 0x8a9094, 0xd0a03c], a)), (u += 0.2);
      else if (a < 0.6) p.can(u, -0.05, 0.048, l, l + 0.12, pick(BRIGHT, b)), b < 0.4 && p.can(u, -0.05, 0.048, l + 0.121, l + 0.24, pick(BRIGHT, a * 1.6)), (u += 0.11);
      else p.b(u - 0.03, l, -0.12, u + 0.12, l + Math.min(room, 0.18 + b * 0.16), 0.08, pick([0xb58c5c, 0xd8c890, 0xa04838, 0x5a7a4a], b)), (u += 0.19);
    }
  }
  p.hit(-w, -0.2, w, 0.2, h);
}

// --- Survey equipment ----------------------------------------------------------------

export const SCREENS = ['sg-scr-map', 'sg-scr-wave', 'sg-scr-data', 'sg-scr-eye'];

/** A desk in use: screens, keyboards, papers, mugs, cables; `who` sits at it (their back to `rot`). */
export function computerDesk(o: Out, x: number, y: number, z: number, rot: number, w: number, who?: string, screens = 2): void {
  const p = at(o, x, y, z, rot);
  table(o, x, y, z, rot, w, 0.36, { color: 0x9a8a70, papers: 5, food: 2 });
  for (let i = 0; i < screens; i++) {
    const u = -w + ((i + 0.5) * 2 * w) / screens + (rnd(x, z, 20 + i) - 0.5) * 0.12;
    const [px, , pz] = p.F(u, 0, 0.12);
    const q = at(o, px, y, pz, rot + (rnd(x, z, 30 + i) - 0.5) * 0.35);
    const pic = SCREENS[Math.floor(rnd(x, z, 40 + i) * 4)];
    if (rnd(x, z, 50 + i) < 0.4) q.b(-0.23, 0.76, -0.12, 0.23, 1.14, 0.18, 0xc9c2ac).b(-0.15, 0.8, 0.18, 0.15, 1.08, 0.3, 0xb8b09a).pic(-0.18, 0.81, 0.18, 1.09, -0.123, pic); // an old tube
    else q.b(-0.29, 0.86, -0.02, 0.29, 1.22, 0.02, 0x1e2022).b(-0.03, 0.74, 0, 0.03, 0.88, 0.03, 0x2a2c2e).pic(-0.27, 0.88, 0.27, 1.2, -0.023, pic);
    q.b(-0.2, 0.745, -0.36, 0.17, 0.765, -0.22, 0x2e3032);
    for (let k = 0; k < 4; k++) q.b(-0.18 + k * 0.085, 0.766, -0.345, -0.11 + k * 0.085, 0.772, -0.235, 0x5a5e62);
  }
  p.b(w * 0.45, 0, 0.0, w * 0.45 + 0.18, 0.42, 0.34, 0x26282c).b(w * 0.45 + 0.02, 0.32, -0.004, w * 0.45 + 0.07, 0.34, 0.0, 0x6cff8a);
  const c = p.F(0, 0, -0.62);
  if (who !== undefined) chair(o, c[0], y, c[2], rot + Math.PI, who || undefined);
  const [e, f] = [p.F(w * 0.5, 0, 0.3), p.F(w * 0.2 + 0.4, 0, 1.1)];
  cable(o, y, [[e[0], e[2]], [(e[0] + f[0]) / 2 + 0.1, (e[2] + f[2]) / 2], [f[0], f[2]]]);
  o.lights.push({ x: p.F(0, 0, -0.4)[0], y: y + 1.2, z: p.F(0, 0, -0.4)[2], I: 0.5 });
}

/** A rack of machines with blinking lights. */
export function serverRack(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.32, 0, -0.32, 0.32, 1.95, 0.35, 0x22252a);
  for (let i = 0; i < 9; i++) {
    p.b(-0.28, 0.12 + i * 0.2, -0.335, 0.28, 0.28 + i * 0.2, -0.3, i % 3 ? 0x3a3f46 : 0x565c64);
    for (let k = 0; k < 4; k++) {
      const c = rnd(x + k, z + i, 77);
      const F = p.F;
      face(o.polys, F, [[-0.22 + k * 0.05, 0.18 + i * 0.2, -0.338], [-0.195 + k * 0.05, 0.18 + i * 0.2, -0.338], [-0.195 + k * 0.05, 0.205 + i * 0.2, -0.338], [-0.22 + k * 0.05, 0.205 + i * 0.2, -0.338]], [[0, 0], [1, 0], [1, 1], [0, 1]], c < 0.6 ? 'radio-glow' : c < 0.85 ? 'lantern' : 'led-red');
    }
  }
  p.hit(-0.32, -0.33, 0.32, 0.35, 1.95);
}

/** A radio set with dials, a microphone and a mast lead. */
export function radioSet(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.3, 0, -0.14, 0.3, 0.32, 0.16, 0x4a5642).b(-0.26, 0.2, -0.145, 0, 0.28, -0.13, 0x1e2420).b(0.32, 0, -0.1, 0.62, 0.24, 0.14, 0x5a5a4a);
  face(o.polys, p.F, [[-0.25, 0.205, -0.147], [-0.01, 0.205, -0.147], [-0.01, 0.275, -0.147], [-0.25, 0.275, -0.147]], [[0, 0], [1, 0], [1, 1], [0, 1]], 'radio-glow');
  for (let k = 0; k < 4; k++) p.can(-0.2 + k * 0.13, -0.17, 0.025, 0.05, 0.1, 0xd8d0b8);
  p.b(-0.02, 0.32, 0.1, 0, 1.3, 0.12, 0xb8bcc0).can(-0.42, -0.1, 0.05, 0, 0.02, 0x22262a).b(-0.43, 0.02, -0.11, -0.41, 0.24, -0.09, 0x22262a).b(-0.45, 0.22, -0.17, -0.39, 0.28, -0.08, 0x3a3e42);
}

/** A board on legs (or on the wall, `y0` its lower edge) with a picture. */
export function board(o: Out, x: number, y: number, z: number, rot: number, w: number, h: number, mat: string, legs = true, y0 = 0.85): void {
  const p = at(o, x, y, z, rot);
  p.b(-w - 0.04, y0 - 0.04, 0, w + 0.04, y0 + h + 0.04, 0.05, 0x7a5a38, 'plank').pic(-w, y0, w, y0 + h, -0.006, mat);
  if (legs) {
    for (const u of [-w, w - 0.05]) p.b(u, 0, 0.02, u + 0.05, y0, 0.07, 0x5a4028, 'plank').b(u - 0.01, 0, -0.25, u + 0.06, 0.04, 0.32, 0x5a4028, 'plank');
    p.hit(-w, -0.05, w, 0.1, y0 + h);
  }
}

/** The big table everything is planned on: a lit plan, pins, mugs, radios. */
export function planTable(o: Out, x: number, y: number, z: number, rot: number, w: number, d: number): void {
  const p = at(o, x, y, z, rot);
  table(o, x, y, z, rot, w, d, { h: 0.86, color: 0x5a4630 });
  face(o.polys, p.F, [[-w * 0.92, 0.868, -d * 0.88], [w * 0.92, 0.868, -d * 0.88], [w * 0.92, 0.868, d * 0.88], [-w * 0.92, 0.868, d * 0.88]], [[0, 0], [1, 0], [1, 1], [0, 1]], 'sg-plan');
  for (let i = 0; i < 12; i++) {
    const [u, q] = [(rnd(x, z, 60 + i) - 0.5) * w * 1.7, (rnd(x, z, 80 + i) - 0.5) * d * 1.6];
    p.can(u, q, 0.012, 0.87, 0.95, 0xd8d0b8, 0.012, 4).can(u, q, 0.028, 0.94, 0.98, pick([0xd03a2a, 0x3a7ad0, 0xe0b02a], rnd(x, z, 100 + i)), 0.02, 5);
  }
  papers(o, x, y + 0.872, z, (Math.abs(Math.sin(rot)) > 0.7 ? d : w) * 0.85, (Math.abs(Math.sin(rot)) > 0.7 ? w : d) * 0.8, 7);
  food(o, p.F(w * 0.8, 0, d * 0.6)[0], y + 0.87, p.F(w * 0.8, 0, d * 0.6)[2], 0.15, 0.15, 3);
}

/** A generator, fuel cans beside it. */
export function generator(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.6, 0.12, -0.35, 0.6, 0.8, 0.35, 0xc08a2a).b(-0.65, 0, -0.4, 0.65, 0.12, 0.4, 0x2a2c2e).b(-0.5, 0.25, -0.36, 0.1, 0.65, -0.3, 0x2e3234).can(0.4, 0, 0.05, 0.8, 1.2, 0x4a4a48);
  for (let i = 0; i < 5; i++) p.b(-0.46, 0.29 + i * 0.07, -0.37, 0.06, 0.32 + i * 0.07, -0.34, 0x6a6e70);
  for (const [i, c] of [0xb0483a, 0x4a6a4a, 0xb0483a].entries()) p.b(0.85 + i * 0.24, 0, -0.2 + (i % 2) * 0.15, 1.05 + i * 0.24, 0.42, -0.05 + (i % 2) * 0.15, c).b(0.9 + i * 0.24, 0.42, -0.16 + (i % 2) * 0.15, 0.98 + i * 0.24, 0.48, -0.1 + (i % 2) * 0.15, c);
  p.hit(-0.65, -0.4, 0.65, 0.4, 0.85).hit(0.85, -0.2, 1.55, 0.1, 0.44);
}

export function barrels(o: Out, x: number, y: number, z: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const [px, pz] = [x + (i % 2) * 0.62 + (i > 1 ? 0.2 : 0), z + Math.floor(i / 2) * 0.62];
    const p = at(o, px, y, pz);
    const c = pick([0x3f6f9a, 0x9a4a34, 0x4a6a4a, 0x6a6e70], rnd(px, pz, 1));
    p.can(0, 0, 0.29, 0, 0.88, c, 0.29, 12);
    for (const h of [0.27, 0.58]) p.can(0, 0, 0.305, h, h + 0.04, c, 0.305, 12);
    box(o.solids, px - 0.25, y, pz - 0.25, px + 0.25, y + 0.88, pz + 0.25, 'hidden');
  }
}

/** A water tank on a stand with taps. */
export function waterTank(o: Out, x: number, y: number, z: number): void {
  const p = at(o, x, y, z);
  for (const u of [-0.75, 0.65]) for (const d of [-0.75, 0.65]) p.b(u, 0, d, u + 0.1, 1.1, d + 0.1, 0x5a4028, 'plank');
  p.b(-0.85, 1.1, -0.85, 0.85, 1.2, 0.85, 0x7a5a38, 'plank', true).can(0, 0, 0.8, 1.2, 2.5, 0x4a7a9a, 0.8, 16).can(0, 0, 0.8, 2.5, 2.7, 0x4a7a9a, 0.3, 16);
  for (const h of [1.55, 2.05]) p.can(0, 0, 0.82, h, h + 0.05, 0x3a5f7a, 0.82, 16);
  for (const u of [-0.4, 0, 0.4]) p.b(u - 0.02, 0.9, -0.95, u + 0.02, 1.0, -0.8, 0xc8a040).b(u - 0.02, 0.8, -0.97, u + 0.02, 0.92, -0.93, 0xc8a040);
  p.can(0.0, -0.95, 0.17, 0, 0.3, 0x8a9296, 0.2, 10);
  p.hit(-0.8, -0.8, 0.8, 0.8, 2.6);
}

// --- Medical --------------------------------------------------------------------------

/** A field bed with a patient, a drip beside it. */
export function sickbed(o: Out, x: number, y: number, z: number, rot: number, who?: string): void {
  const p = at(o, x, y, z, rot);
  for (const u of [-0.42, 0.38]) for (const d of [-0.95, 0.9]) p.b(u, 0, d, u + 0.04, 0.46, d + 0.05, 0x9aa2a6);
  p.b(-0.42, 0.42, -0.98, 0.42, 0.48, 0.98, 0x9aa2a6, 'paint', true).b(-0.4, 0.48, -0.96, 0.4, 0.55, 0.96, 0xf0f0ea, 'cloth').b(-0.26, 0.55, 0.62, 0.26, 0.64, 0.92, 0xffffff, 'cloth');
  if (who) sleeper(p, 0.55, -0.02, pick([0xb8ccd0, 0xd8dcd8, 0xc8d0b0], rnd(x, z, 6)), who);
  else p.b(-0.3, 0.55, -0.9, 0.3, 0.7, -0.55, 0xb8ccd0, 'cloth');
  p.hit(-0.42, -0.98, 0.42, 0.98, 0.55);
  if (rnd(x, z, 7) < 0.75) {
    p.can(0.62, 0.7, 0.16, 0, 0.03, 0x8a9094, 0.16, 6).b(0.61, 0, 0.69, 0.635, 1.75, 0.715, 0xb8c0c4).b(0.5, 1.72, 0.69, 0.74, 1.745, 0.715, 0xb8c0c4).b(0.48, 1.45, 0.68, 0.57, 1.71, 0.73, 0xd8ecf0);
    p.f([[0.52, 1.45, 0.7], [0.535, 1.45, 0.7], [0.335, 0.72, 0.2], [0.32, 0.72, 0.2]], 0xe8f0f0, 'paint', true);
  }
}

/** A trolley of bandages, bottles, bowls. */
export function medTrolley(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  for (const h of [0.3, 0.8]) p.b(-0.35, h, -0.22, 0.35, h + 0.03, 0.22, 0xc8d0d2, 'paint', true);
  for (const u of [-0.35, 0.32]) for (const d of [-0.22, 0.19]) p.b(u, 0.05, d, u + 0.03, 0.95, d + 0.03, 0x9aa2a6);
  for (let i = 0; i < 6; i++) {
    const [u, d] = [-0.25 + (i % 3) * 0.22, i < 3 ? -0.08 : 0.1];
    if (i % 2) p.can(u, d, 0.035, 0.83, 0.97, pick([0x9a5a2a, 0xe8f0f0, 0x5a9ab0], rnd(x, z, i)));
    else p.b(u - 0.05, 0.83, d - 0.05, u + 0.05, 0.9, d + 0.05, 0xf4f2ea).can(u, d, 0.05, 0.33, 0.42, 0xf4f2ea);
  }
  p.b(-0.3, 0.33, 0, 0.0, 0.5, 0.18, 0xf0f0ea).b(-0.18, 0.37, -0.005, -0.12, 0.46, 0, 0xc83a34).b(-0.22, 0.4, -0.005, -0.08, 0.43, 0, 0xc83a34);
  p.hit(-0.35, -0.22, 0.35, 0.22, 0.95);
}

/** A crate with a red cross. */
export function aidBox(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.35, 0, -0.25, 0.35, 0.42, 0.25, 0xf0eee4).b(-0.05, 0.1, -0.256, 0.05, 0.34, -0.25, 0xc83a34).b(-0.12, 0.17, -0.256, 0.12, 0.27, -0.25, 0xc83a34).b(-0.05, 0.42, -0.12, 0.05, 0.424, 0.12, 0xc83a34).b(-0.12, 0.42, -0.05, 0.12, 0.424, 0.05, 0xc83a34);
  p.hit(-0.35, -0.25, 0.35, 0.25, 0.42);
}

// --- Laboratory ------------------------------------------------------------------------------

/** A bench of glassware, bottles under test, a microscope, a burner; `who` works at it. */
export function labBench(o: Out, x: number, y: number, z: number, rot: number, w: number, who: string[] = []): void {
  const p = at(o, x, y, z, rot);
  p.b(-w, 0, -0.32, w, 0.88, 0.36, 0xd2d8d4).b(-w - 0.04, 0.88, -0.38, w + 0.04, 0.93, 0.4, 0x3a4044);
  for (let u = -w + 0.5; u < w; u += 0.75) p.b(u, 0.1, -0.325, u + 0.02, 0.84, -0.31, 0x8a9490).b(u + 0.1, 0.62, -0.34, u + 0.35, 0.65, -0.32, 0x6a7074);
  const liquids = [0xe8d8a0, 0xd8b84a, 0x7ab8c8, 0xb05a4a, 0x8ac06a, 0xf0ead0, 0x8a6ab8];
  let i = 0;
  for (let u = -w + 0.18; u < w - 0.12; i++) {
    const [k, c, d] = [rnd(x + u, z, 1000), pick(liquids, rnd(x + u, z, 1001)), (rnd(x + u, z, 1002) - 0.3) * 0.4];
    if (k < 0.24) p.can(u, d, 0.085, 0.93, 1.06, c, 0.03, 9).can(u, d, 0.028, 1.06, 1.15, 0xdcecf0), (u += 0.24); // a flask
    else if (k < 0.42) for (let j = 0; j < 4; j++) p.can(u + j * 0.05, d, 0.016, 0.95, 1.1, pick(liquids, rnd(u + j, z, 5)), 0.016, 5), j === 3 && (p.b(u - 0.03, 0.93, d - 0.03, u + 0.18, 1.0, d + 0.03, 0x9a7a4a), (u += 0.3)); // test tubes
    else if (k < 0.62) { // almond water, sampled
      for (let j = 0; j < 3; j++) p.can(u + j * 0.09, d + (j % 2) * 0.08, 0.036, 0.93, 1.1, 0xe8eef0).can(u + j * 0.09, d + (j % 2) * 0.08, 0.037, 0.98, 1.05, 0xe0c060).can(u + j * 0.09, d + (j % 2) * 0.08, 0.016, 1.1, 1.15, 0x3a6ab0);
      u += 0.34;
    } else if (k < 0.78) { // a microscope
      p.b(u - 0.08, 0.93, -0.1, u + 0.08, 0.96, 0.12, 0x26282c).b(u - 0.025, 0.96, 0.06, u + 0.025, 1.24, 0.11, 0x3a3e44).b(u - 0.03, 1.12, -0.06, u + 0.03, 1.28, 0.06, 0x3a3e44).can(u, -0.03, 0.025, 1.02, 1.12, 0xc8ccd0).b(u - 0.06, 1.02, -0.08, u + 0.06, 1.035, 0.06, 0x55595e);
      u += 0.32;
    } else if (k < 0.9) { // a round flask over a flame
      p.can(u, 0, 0.045, 0.93, 1.0, 0x8a9094).can(u, 0, 0.09, 1.12, 1.2, c, 0.1, 9).can(u, 0, 0.1, 1.2, 1.27, 0xdcecf0, 0.03, 9).can(u, 0, 0.025, 1.27, 1.4, 0xdcecf0);
      const [fx, , fz] = p.F(u, 0, 0);
      prism(o.polys, fx, fz, 0.022, 0.001, y + 1, y + 1.1, 5, 'glow-blue');
      p.b(u - 0.13, 0.93, 0.1, u - 0.11, 1.42, 0.12, 0x8a9094).b(u - 0.13, 1.28, 0, u + 0.02, 1.3, 0.12, 0x8a9094);
      u += 0.34;
    } else {
      const [px, , pz] = p.F(u + 0.12, 0, -0.1);
      papers(o, px, y + 0.932, pz, 0.12, 0.12, 4);
      u += 0.36;
    }
  }
  p.hit(-w, -0.36, w, 0.4, 0.93);
  who.forEach((q, j) => p.who(q, -w + ((j + 0.5) * 2 * w) / who.length, 0, -0.75, Math.PI, 'lean'));
}

export type Specimen = 'grin' | 'hound' | 'hand' | 'moth' | 'coil' | 'faceless';
export const SPECIMENS: Specimen[] = ['grin', 'hound', 'hand', 'moth', 'coil', 'faceless'];

/** What floats in a tank: made up for this game, never quite clear what it was. */
function specimen(p: Piece, kind: Specimen, y: number): void {
  const F = p.F;
  const eye = (u: number, h: number, d: number, r: number, mat = 'led-white') => face(p.P, F, [[u - r, h - r, d], [u + r, h - r, d], [u + r, h + r, d], [u - r, h + r, d]], [[0, 0], [1, 0], [1, 1], [0, 1]], mat);
  if (kind === 'grin') {
    p.can(0, 0, 0.12, y + 0.3, y + 0.62, 0x101014, 0.3, 9).can(0, 0, 0.3, y + 0.62, y + 0.95, 0x101014, 0.16, 9);
    for (const s of [-1, 1]) eye(s * 0.11, y + 0.76, -0.3, 0.035);
    for (let i = -4; i <= 4; i++) eye(i * 0.035, y + 0.55 + (i * i) * 0.005, -0.29, 0.013);
    for (let i = 0; i < 5; i++) p.can((i - 2) * 0.07, 0, 0.025, y - 0.1 - (i % 2) * 0.15, y + 0.34, 0x18181e, 0.04, 5);
  } else if (kind === 'hound') {
    p.b(-0.16, y + 0.2, -0.18, 0.16, y + 0.9, 0.14, 0x4a2f2a).b(-0.13, y + 0.86, -0.32, 0.13, y + 1.12, 0.04, 0x5a3830).b(-0.08, y + 0.88, -0.46, 0.08, y + 1.0, -0.32, 0x6a4438);
    for (const [u, d] of [[-0.17, -0.2], [0.13, -0.24], [-0.17, 0.05], [0.13, 0.08]]) p.b(u, y - 0.2, d, u + 0.06, y + 0.34, d + 0.07, 0x3a2420);
    for (const s of [-1, 1]) eye(s * 0.07, y + 1.03, -0.33, 0.018, 'led-red');
  } else if (kind === 'hand') {
    p.b(-0.2, y + 0.3, -0.08, 0.2, y + 0.72, 0.08, 0xc8b8a0).b(-0.09, y - 0.25, -0.07, 0.09, y + 0.3, 0.07, 0xb8a48c);
    for (let i = 0; i < 4; i++) p.b(-0.19 + i * 0.1, y + 0.72, -0.05, -0.11 + i * 0.1, y + 1.12 + Math.sin(i + 0.6) * 0.1, 0.03, 0xc8b8a0).b(-0.18 + i * 0.1, y + 1.05 + Math.sin(i + 0.6) * 0.1, -0.06, -0.12 + i * 0.1, y + 1.12 + Math.sin(i + 0.6) * 0.1, -0.05, 0x5a3a3a);
    p.b(0.2, y + 0.42, -0.05, 0.3, y + 0.8, 0.03, 0xb8a48c);
    eye(0, y + 0.5, -0.085, 0.07);
    eye(0, y + 0.5, -0.09, 0.03, 'black-iron');
  } else if (kind === 'moth') {
    p.can(0, 0, 0.06, y + 0.1, y + 0.85, 0x6a5a40, 0.09, 7).can(0, 0, 0.1, y + 0.85, y + 1.02, 0x8a7a58, 0.06, 7);
    for (const s of [-1, 1]) {
      p.f([[0, y + 0.8, 0.04], [s * 0.42, y + 1.15, 0.1], [s * 0.4, y + 0.6, 0.12], [0, y + 0.45, 0.04]], 0xc0a070, 'cloth', true).f([[0, y + 0.5, 0.05], [s * 0.36, y + 0.55, 0.13], [s * 0.25, y + 0.05, 0.1]], 0x9a7a4a, 'cloth', true);
      eye(s * 0.24, y + 0.85, 0.02, 0.05, 'lantern');
    }
  } else if (kind === 'coil') {
    for (let i = 0; i < 26; i++) {
      const [a, r] = [i * 0.62, 0.17 + Math.sin(i * 0.5) * 0.05];
      p.can(Math.cos(a) * r, Math.sin(a) * r, 0.065, y - 0.25 + i * 0.05, y - 0.13 + i * 0.05, i % 2 ? 0x4a6a4a : 0x3a5a4a, 0.055, 6);
    }
    eye(0.05, y + 1.05, -0.2, 0.03, 'lantern');
  } else {
    p.b(-0.17, y + 0.2, -0.09, 0.17, y + 0.72, 0.09, 0x8a8a86).b(-0.11, y + 0.76, -0.11, 0.11, y + 1.02, 0.11, 0xcabfae);
    for (const s of [-1, 1]) p.b(s * 0.22 - 0.04, y + 0.12, -0.05, s * 0.22 + 0.04, y + 0.7, 0.05, 0x8a8a86).b(s * 0.09 - 0.06, y - 0.32, -0.06, s * 0.09 + 0.06, y + 0.2, 0.06, 0x3a3e4a);
  }
}

/** A glass cylinder with something in it, lit from below. */
export function specimenTank(o: Out, x: number, y: number, z: number, rot: number, kind: Specimen): void {
  const p = at(o, x, y, z, rot);
  p.can(0, 0, 0.62, 0, 0.35, 0x3a4246, 0.58, 14).can(0, 0, 0.64, 0.1, 0.16, 0xd0a03c, 0.64, 14).can(0, 0, 0.58, 2.3, 2.55, 0x3a4246, 0.62, 14).can(0.2, 0.1, 0.05, 2.55, 3.1, 0x6a7074).can(-0.2, 0.05, 0.035, 2.55, 3.1, 0x6a7074);
  specimen(p, kind, 0.95);
  prism(o.polys, x, z, 0.52, 0.52, y + 0.35, y + 0.37, 14, 'radio-glow');
  prism(o.polys, x, z, 0.54, 0.54, y + 0.36, y + 2.3, 14, 'tank-liquid', { cap: false });
  p.b(-0.2, 0.42, -0.62, 0.2, 0.68, -0.56, 0x22262a).pic(-0.18, 0.44, 0.18, 0.66, -0.625, 'sg-scr-wave');
  box(o.solids, x - 0.5, y, z - 0.5, x + 0.5, y + 2.6, z + 0.5, 'hidden');
  o.lights.push({ x: p.F(0, 0, -0.9)[0], y: y + 1.4, z: p.F(0, 0, -0.9)[2], I: 0.7 });
}

/** An examination table with something under straps, a lamp over it. */
export function examTable(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.55, 0.8, -1.2, 0.55, 0.88, 1.2, 0xb8c0c2, 'paint', true).b(-0.2, 0, -0.5, 0.2, 0.8, 0.5, 0x7a8286);
  // A long grey thing with too many arms.
  p.b(-0.2, 0.88, -0.45, 0.2, 1.12, 0.5, 0x6f6a60).b(-0.13, 0.9, 0.5, 0.13, 1.14, 0.82, 0x7d776a).b(-0.15, 0.88, -1.1, -0.03, 1.0, -0.45, 0x5a564e).b(0.04, 0.88, -1.15, 0.15, 1.0, -0.45, 0x5a564e);
  for (const s of [-1, 1]) for (const d of [-0.25, 0.1, 0.4]) p.b(s * 0.34 - 0.13, 0.88, d - 0.05, s * 0.34 + 0.13, 0.97, d + 0.05, 0x6a655b).b(s * 0.5 - 0.05, 0.68, d - 0.04, s * 0.5 + 0.05, 0.93, d + 0.04, 0x6a655b);
  for (const d of [-0.7, -0.05, 0.3]) p.b(-0.56, 1.0, d, 0.56, 1.14, d + 0.05, 0x8a5a34, 'cloth');
  p.b(-0.06, 1.14, 0.58, 0.06, 1.15, 0.7, 0x2a1a1a);
  p.hit(-0.55, -1.2, 0.55, 1.2, 1.05);
  prism(o.polys, x, z, 0.4, 0.18, y + 2.3, y + 2.45, 12, 'black-iron');
  prism(o.polys, x, z, 0.02, 0.34, y + 2.28, y + 2.3, 12, 'glow', { cap: false });
  p.b(-0.02, 2.45, -0.02, 0.02, 3.6, 0.02, 0x3a3e42);
  o.lights.push({ x, y: y + 2.1, z, I: 2.2 });
}

/** A steel cage, something looking out. */
export function cage(o: Out, x: number, y: number, z: number, rot: number, eyes = 2): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.8, 0, -0.7, 0.8, 0.12, 0.7, 0x33373b).b(-0.8, 1.75, -0.7, 0.8, 1.85, 0.7, 0x33373b, 'paint', true);
  for (let u = -0.78; u <= 0.79; u += 0.156) p.b(u - 0.015, 0.12, -0.7, u + 0.015, 1.75, -0.67, 0x6a7276).b(u - 0.015, 0.12, 0.67, u + 0.015, 1.75, 0.7, 0x6a7276);
  for (let d = -0.55; d < 0.6; d += 0.18) for (const u of [-0.79, 0.76]) p.b(u, 0.12, d, u + 0.03, 1.75, d + 0.03, 0x6a7276);
  p.b(-0.4, 0.12, -0.1, 0.4, 0.75, 0.45, 0x1a1a1e, 'cloth').b(-0.25, 0.7, -0.2, 0.2, 1.05, 0.25, 0x1a1a1e, 'cloth');
  for (let i = 0; i < eyes; i++) {
    const [u, h] = [-0.13 + i * 0.16, 0.9 + (i % 2) * 0.02];
    face(o.polys, p.F, [[u - 0.03, h - 0.02, -0.205], [u + 0.03, h - 0.02, -0.205], [u + 0.03, h + 0.025, -0.205], [u - 0.03, h + 0.025, -0.205]], [[0, 0], [1, 0], [1, 1], [0, 1]], 'lantern');
  }
  p.hit(-0.8, -0.7, 0.8, 0.7, 1.85);
}

/** Humming machines along a laboratory wall: a centrifuge, an oscilloscope, bottles in a cooler. */
export function labMachine(o: Out, x: number, y: number, z: number, rot: number, k: number): void {
  const p = at(o, x, y, z, rot);
  if (k % 3 === 0) p.b(-0.45, 0, -0.35, 0.45, 0.85, 0.35, 0xd8dcd6).can(0, 0, 0.32, 0.85, 1.0, 0x8a9498, 0.3, 14).pic(-0.35, 0.6, 0.0, 0.78, -0.355, 'sg-scr-wave').hit(-0.45, -0.35, 0.45, 0.35, 0.95);
  else if (k % 3 === 1) {
    p.b(-0.5, 0, -0.3, 0.5, 1.9, 0.35, 0xe0e4e0).b(-0.42, 0.3, -0.31, 0.42, 1.75, -0.3, 0x9ac0cc);
    for (let r = 0; r < 4; r++) for (let c = 0; c < 6; c++) p.b(-0.36 + c * 0.125, 0.36 + r * 0.35, -0.322, -0.29 + c * 0.125, 0.56 + r * 0.35, -0.31, c % 3 ? 0xf0f4f4 : 0xe0c060);
    p.hit(-0.5, -0.3, 0.5, 0.35, 1.9);
  } else p.b(-0.5, 0, -0.35, 0.5, 1.3, 0.35, 0x5a666a).pic(-0.42, 0.75, 0.05, 1.15, -0.355, 'sg-scr-data').b(0.12, 0.8, -0.37, 0.42, 1.1, -0.35, 0x2a2e32).can(0.2, -0.38, 0.03, 0.5, 0.56, 0xd0a03c).hit(-0.5, -0.35, 0.5, 0.35, 1.3);
}

// --- Out of doors --------------------------------------------------------------------------------

/** A stall under a striped awning, its counter heaped with goods. */
export function stall(o: Out, x: number, y: number, z: number, rot: number, a: number, b: number, who?: string, kind: 'food' | 'goods' = 'food'): void {
  const p = at(o, x, y, z, rot);
  awning(o, x, y, z, rot, 1.5, 0.95, 2.5, a, b);
  p.b(-1.4, 0, -0.75, 1.4, 0.82, -0.7, 0x8a6440, 'plank').b(-1.45, 0.82, -0.85, 1.45, 0.88, -0.1, 0xa07a4c, 'plank', true).hit(-1.4, -0.8, 1.4, -0.15, 0.88);
  const side = Math.abs(Math.sin(rot)) > 0.7;
  const [cx, , cz] = p.F(0, 0, -0.47);
  if (kind === 'food') {
    food(o, cx, y + 0.88, cz, side ? 0.28 : 1.25, side ? 1.25 : 0.28, 22);
    for (const [i, c] of [0xc83a2a, 0xe09a2a, 0x8aa83a].entries()) {
      p.b(-1.3 + i * 0.95, 0.1, -1.25, -0.6 + i * 0.95, 0.35, -0.85, 0xa9824e, 'plank');
      for (let j = 0; j < 9; j++) p.can(-1.2 + i * 0.95 + (j % 5) * 0.13, -1.17 + Math.floor(j / 5) * 0.17, 0.055, 0.35, 0.46, c, 0.04, 6);
    }
    p.hit(-1.3, -1.25, 1.3, -0.85, 0.4);
  } else for (let i = 0; i < 9; i++) p.b(-1.3 + i * 0.29, 0.88, -0.75 + (i % 2) * 0.2, -1.1 + i * 0.29, 0.98 + rnd(x, z, i) * 0.25, -0.5 + (i % 2) * 0.2, pick(BRIGHT, rnd(x, z, i + 9)));
  if (who) p.who(who, 0, 0, 0.35);
}

/** A bed of earth with rows of vegetables. */
export function planter(o: Out, x: number, y: number, z: number, rot: number, w: number, d: number, crop: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-w, 0, -d, w, 0.42, d, 0x7a5a38, 'plank').b(-w + 0.06, 0.42, -d + 0.06, w - 0.06, 0.43, d - 0.06, 0x3a2a1c, 'cloth');
  for (let u = -w + 0.25; u < w - 0.1; u += 0.42)
    for (let q = -d + 0.22; q < d - 0.1; q += 0.4) {
      const [px, , pz] = p.F(u, 0, q);
      if (crop % 3 === 0) {
        tuft(o.polys, px, y + 0.42, pz, 0.45, 0.75, 'fern', u);
        p.can(u, q, 0.05, 0.72, 0.81, 0xc83a2a, 0.04, 6).can(u + 0.08, q + 0.05, 0.045, 0.6, 0.68, 0xd8552a, 0.035, 6);
      } else if (crop % 3 === 1) p.can(u, q, 0.08, 0.42, 0.52, 0x8ab85a, 0.17, 8).can(u, q, 0.1, 0.5, 0.6, 0xa8cc6a, 0.06, 8);
      else tuft(o.polys, px, y + 0.42, pz, 0.4, 0.4, 'grass-tuft', q);
    }
  p.hit(-w, -d, w, d, 0.45);
}

/** Sandbags in a low wall. */
export function sandbags(o: Out, x: number, y: number, z: number, rot: number, w: number, rows = 3): void {
  const p = at(o, x, y, z, rot);
  for (let r = 0; r < rows; r++) for (let u = -w + (r % 2) * 0.2; u < w - 0.2; u += 0.52) p.b(u, r * 0.22, -0.18 + (rnd(u, r, 3) - 0.5) * 0.05, u + 0.5, r * 0.22 + 0.21, 0.18, 0xa8966c, 'cloth');
  p.hit(-w, -0.18, w, 0.18, rows * 0.22);
}

/** A bicycle-wheeled handcart full of bundles. */
export function cart(o: Out, x: number, y: number, z: number, rot: number): void {
  const p = at(o, x, y, z, rot);
  p.b(-0.5, 0.45, -0.8, 0.5, 0.52, 0.8, 0x8a6440, 'plank', true).b(-0.52, 0.52, -0.8, -0.47, 0.85, 0.8, 0x7a5434, 'plank').b(0.47, 0.52, -0.8, 0.52, 0.85, 0.8, 0x7a5434, 'plank');
  for (const u of [-0.45, 0.4]) p.b(u, 0.5, -1.6, u + 0.05, 0.55, -0.8, 0x7a5434, 'plank');
  for (const s of [-1, 1]) for (let i = 0; i < 10; i++) {
    const [a, b] = [(i / 10) * Math.PI * 2, ((i + 1) / 10) * Math.PI * 2];
    const c = (t: number, r: number): [number, number, number] => [s * 0.6, 0.4 + Math.sin(t) * r, Math.cos(t) * r];
    p.f([c(a, 0.34), c(b, 0.34), c(b, 0.4), c(a, 0.4)], 0x2a2a2a, 'paint', true).f([c(a, 0.02), c(a + 0.05, 0.02), c(a + 0.02, 0.36), c(a, 0.36)], 0x8a9094, 'paint', true);
  }
  p.b(-0.42, 0.52, -0.7, 0.1, 0.95, -0.1, 0xb58c5c).b(0.0, 0.52, -0.1, 0.42, 0.9, 0.6, cloth(x), 'cloth').b(-0.4, 0.52, 0.05, -0.05, 0.8, 0.7, cloth(z), 'cloth').b(-0.2, 0.93, -0.5, 0.3, 1.15, 0.2, cloth(x + z), 'cloth');
  p.hit(-0.6, -0.8, 0.6, 0.8, 1);
}
