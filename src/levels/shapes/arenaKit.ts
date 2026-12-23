/**
 * Building kit for the boss arenas (pure): polygons bent around a ring (arches,
 * stepped seats, colonnades, bookcases, basalt, ice) and a few free-standing
 * pieces. The same builders also work flat, so random levels can use them as
 * features (see features.ts).
 */
import { hash01 } from '../../core/rng';
import type { Box, Poly } from '../../world/chunkData';

/**
 * A curved or flat building frame: u = metres to the right (seen from the
 * front), y = up, d = depth away from the viewer.
 */
export type Frame = (u: number, y: number, d: number) => [number, number, number];

/** A ring of radius R around the origin, seen from its centre. */
export const ringFrame =
  (R: number): Frame =>
  (u, y, d) => [Math.cos(u / R) * (R + d), y, Math.sin(u / R) * (R + d)];

/** A flat frame at (x, y0, z), its front facing `rot` (0 = +z), scaled by s. */
export const flatFrame =
  (x: number, y0: number, z: number, rot: number, s = 1): Frame =>
  (u, y, d) => {
    const c = Math.cos(rot);
    const n = Math.sin(rot);
    return [x + (u * c - d * n) * s, y0 + y * s, z + (-u * n - d * c) * s];
  };

type C3 = [number, number, number];

/** A face given by frame corners (counter-clockwise seen from the front of that face). */
export function face(P: Poly[], F: Frame, pts: C3[], uv: Array<[number, number]>, mat: string, shade = 1): void {
  P.push({ mat, p: pts.flatMap(([u, y, d]) => F(u, y, d)), uv: uv.flat(), ...(shade !== 1 ? { shade } : {}) });
}

/** Upright rectangle facing the viewer at depth d. */
export function wallQuad(P: Poly[], F: Frame, u0: number, y0: number, u1: number, y1: number, d: number, mat: string, shade = 1): void {
  if (u1 - u0 < 1e-4 || y1 - y0 < 1e-4) return;
  face(P, F, [[u0, y0, d], [u1, y0, d], [u1, y1, d], [u0, y1, d]], [[u0, y0], [u1, y0], [u1, y1], [u0, y1]], mat, shade);
}

/** Horizontal rectangle facing up (or down). */
export function flatQuad(P: Poly[], F: Frame, u0: number, u1: number, d0: number, d1: number, y: number, mat: string, shade = 1, down = false): void {
  const a: C3[] = [[u0, y, d0], [u1, y, d0], [u1, y, d1], [u0, y, d1]];
  const t: Array<[number, number]> = [[u0, d0], [u1, d0], [u1, d1], [u0, d1]];
  if (down) (a.reverse(), t.reverse());
  face(P, F, a, t, mat, shade);
}

/** A block in the frame: front, top, and optionally its sides and underside. */
export function block(P: Poly[], F: Frame, u0: number, y0: number, d0: number, u1: number, y1: number, d1: number, mat: string, o: { sides?: boolean; under?: boolean; back?: boolean; shade?: number } = {}): void {
  const s = o.shade ?? 1;
  wallQuad(P, F, u0, y0, u1, y1, d0, mat, s);
  flatQuad(P, F, u0, u1, d0, d1, y1, mat, s);
  if (o.under) flatQuad(P, F, u0, u1, d0, d1, y0, mat, s * 0.7, true);
  if (o.sides) {
    face(P, F, [[u0, y0, d1], [u0, y0, d0], [u0, y1, d0], [u0, y1, d1]], [[d1, y0], [d0, y0], [d0, y1], [d1, y1]], mat, s);
    face(P, F, [[u1, y0, d0], [u1, y0, d1], [u1, y1, d1], [u1, y1, d0]], [[d0, y0], [d1, y0], [d1, y1], [d0, y1]], mat, s);
  }
  if (o.back) face(P, F, [[u1, y0, d1], [u0, y0, d1], [u0, y1, d1], [u1, y1, d1]], [[u1, y0], [u0, y0], [u0, y1], [u1, y1]], mat, s);
}

export interface BayMats {
  wall: string;
  trim: string;
}

/** One arched bay: piers, round arch, soffit, dark recess (or open sky behind), a pilaster and a cornice. */
export function archBay(P: Poly[], F: Frame, u0: number, u1: number, y0: number, y1: number, d: number, m: BayMats, o: { depth?: number; pier?: number; open?: boolean; pilaster?: boolean; cornice?: boolean; back?: string } = {}): void {
  const depth = o.depth ?? 1.6;
  const w = u1 - u0;
  const pier = (o.pier ?? 0.22) * w;
  const a = u0 + pier;
  const b = u1 - pier;
  const r = (b - a) / 2;
  const c = (a + b) / 2;
  const cor = o.cornice === false ? 0 : 0.42;
  const top = y1 - cor;
  const spring = Math.max(y0 + 0.3, Math.min(top - r - 0.35, y0 + (top - y0) * 0.68));
  wallQuad(P, F, u0, y0, a, top, d, m.wall);
  wallQuad(P, F, b, y0, u1, top, d, m.wall);
  const n = 8;
  const at = (i: number): [number, number] => [c - Math.cos((i / n) * Math.PI) * r, spring + Math.sin((i / n) * Math.PI) * r];
  for (let i = 0; i < n; i++) {
    const [ua, ya] = at(i);
    const [ub, yb] = at(i + 1);
    face(P, F, [[ua, ya, d], [ub, yb, d], [ub, top, d], [ua, top, d]], [[ua, ya], [ub, yb], [ub, top], [ua, top]], m.wall);
    // Soffit, seen from below.
    face(P, F, [[ua, ya, d + depth], [ub, yb, d + depth], [ub, yb, d], [ua, ya, d]], [[0, i * 0.4], [0, i * 0.4 + 0.4], [depth, i * 0.4 + 0.4], [depth, i * 0.4]], m.wall, 0.62);
  }
  face(P, F, [[a, y0, d], [a, y0, d + depth], [a, spring, d + depth], [a, spring, d]], [[0, y0], [depth, y0], [depth, spring], [0, spring]], m.wall, 0.68);
  face(P, F, [[b, y0, d + depth], [b, y0, d], [b, spring, d], [b, spring, d + depth]], [[0, y0], [depth, y0], [depth, spring], [0, spring]], m.wall, 0.68);
  if (!o.open) wallQuad(P, F, a, y0, b, spring + r, d + depth, o.back ?? m.wall, 0.4);
  if (o.pilaster !== false) {
    const pw = Math.min(0.22, pier * 0.42);
    block(P, F, u0 - pw, y0, d - 0.16, u0 + pw, top, d, m.trim, { sides: true });
    block(P, F, u0 - pw * 1.7, top - 0.3, d - 0.26, u0 + pw * 1.7, top, d, m.trim, { sides: true, under: true });
  }
  if (cor) {
    block(P, F, u0, top, d - 0.3, u1, y1, d + depth, m.trim, { under: true });
    wallQuad(P, F, u0, top - 0.14, u1, top, d - 0.08, m.trim, 0.92);
  }
}

/** A bay with one small square window (a dark recess, or lit from inside). */
export function windowBay(P: Poly[], F: Frame, u0: number, u1: number, y0: number, y1: number, d: number, m: BayMats, back = m.wall): void {
  const w = u1 - u0;
  const h = y1 - y0 - 0.42;
  const s = Math.min(w * 0.36, h * 0.44);
  const c = (u0 + u1) / 2;
  const [a, b] = [c - s / 2, c + s / 2];
  const [v0, v1] = [y0 + h * 0.3, y0 + h * 0.3 + s * 1.2];
  const e = d + 0.7;
  const top = y1 - 0.42;
  wallQuad(P, F, u0, y0, a, top, d, m.wall);
  wallQuad(P, F, b, y0, u1, top, d, m.wall);
  wallQuad(P, F, a, y0, b, v0, d, m.wall);
  wallQuad(P, F, a, v1, b, top, d, m.wall);
  flatQuad(P, F, a, b, d, e, v0, m.trim, 0.8);
  flatQuad(P, F, a, b, d, e, v1, m.wall, 0.5, true);
  face(P, F, [[a, v0, d], [a, v0, e], [a, v1, e], [a, v1, d]], [[0, v0], [0.7, v0], [0.7, v1], [0, v1]], m.wall, 0.6);
  face(P, F, [[b, v0, e], [b, v0, d], [b, v1, d], [b, v1, e]], [[0, v0], [0.7, v0], [0.7, v1], [0, v1]], m.wall, 0.6);
  wallQuad(P, F, a, v0, b, v1, e, back, back === m.wall ? 0.32 : 1);
  block(P, F, a - 0.25, v1 + 0.12, d - 0.14, b + 0.25, v1 + 0.32, d, m.trim, { sides: true, under: true });
  block(P, F, a - 0.18, v0 - 0.2, d - 0.12, b + 0.18, v0 - 0.02, d, m.trim, { sides: true, under: true });
  block(P, F, u0, top, d - 0.26, u1, y1, d + 1, m.trim, { under: true });
}

/** A round pillar (n sides) at a frame point, with base and capital. */
export function pillar(P: Poly[], F: Frame, u: number, y0: number, y1: number, d: number, r: number, mat: string, n = 8): void {
  const [x, , z] = F(u, 0, d);
  prism(P, x, z, r * 1.35, r * 1.35, F(0, y0, 0)[1], F(0, y0 + r * 0.7, 0)[1], n, mat);
  prism(P, x, z, r, r * 0.86, F(0, y0 + r * 0.7, 0)[1], F(0, y1 - r, 0)[1], n, mat, { cap: false });
  prism(P, x, z, r * 0.95, r * 1.45, F(0, y1 - r, 0)[1], F(0, y1, 0)[1], n, mat, { cap: false });
}

/** Free-standing colonnade bay: columns in front, a back wall with small arched windows open to the sky, a heavy cornice. */
export function colonnadeBay(P: Poly[], F: Frame, u0: number, u1: number, y0: number, y1: number, d: number, m: BayMats, columns = 1): void {
  const deep = 2.6;
  const top = y1 - 1;
  flatQuad(P, F, u0, u1, d, d + deep, y0 + 0.02, m.trim, 0.85);
  archBay(P, F, u0, u1, y0, top, d + deep, m, { open: true, pier: 0.33, depth: 0.5, pilaster: false, cornice: false });
  for (let k = 0; k < columns; k++) pillar(P, F, u0 + ((u1 - u0) * k) / columns, y0, top, d + 0.45, 0.34, m.trim);
  block(P, F, u0, top, d - 0.1, u1, y1 - 0.4, d + deep + 0.5, m.wall, { under: true });
  block(P, F, u0, y1 - 0.4, d - 0.5, u1, y1, d + deep + 0.7, m.trim, { under: true });
}

/** Stepped stone (or coloured) seating. Returns nothing: rises `rows * rise`, runs back `rows * run`. */
export function seatsBay(P: Poly[], F: Frame, u0: number, u1: number, y0: number, d: number, rows: number, rise: number, run: number, mat: string, tread = mat): void {
  for (let r = 0; r < rows; r++) {
    wallQuad(P, F, u0, y0 + r * rise, u1, y0 + (r + 1) * rise, d + r * run, mat, 0.88);
    flatQuad(P, F, u0, u1, d + r * run, d + (r + 1) * run, y0 + (r + 1) * rise, tread);
  }
}

/** Railing with balusters along a bay. */
export function balustrade(P: Poly[], F: Frame, u0: number, u1: number, y: number, d: number, mat: string, n = 5): void {
  block(P, F, u0, y, d, u1, y + 0.14, d + 0.34, mat, { back: true });
  block(P, F, u0, y + 0.78, d - 0.04, u1, y + 0.95, d + 0.38, mat, { under: true, back: true });
  block(P, F, u0 - 0.22, y, d - 0.06, u0 + 0.22, y + 1.02, d + 0.4, mat, { sides: true, back: true });
  const w = (u1 - u0) / (n + 1);
  for (let k = 1; k <= n; k++) block(P, F, u0 + k * w - 0.07, y + 0.14, d + 0.1, u0 + k * w + 0.07, y + 0.78, d + 0.24, mat, { sides: true });
}

/** One storey of a round library: uprights, books, a gallery with a railing on top. */
export function bookBay(P: Poly[], F: Frame, u0: number, u1: number, y0: number, y1: number, d: number, m: BayMats, rail = true): void {
  const post = 0.16;
  block(P, F, u0 - post, y0, d - 0.12, u0 + post, y1 - 0.35, d + 0.5, m.trim, { sides: true });
  wallQuad(P, F, u0 + post, y0, u1 - post, y0 + 0.5, d, m.trim, 0.85);
  wallQuad(P, F, u0 + post, y0 + 0.5, u1 - post, y1 - 0.35, d + 0.38, 'book-wall');
  flatQuad(P, F, u0 + post, u1 - post, d, d + 0.38, y0 + 0.5, m.trim, 0.8);
  wallQuad(P, F, u0, y1 - 0.35, u1, y1, d - 0.2, m.trim);
  flatQuad(P, F, u0, u1, d - 0.2, d + 0.5, y1 - 0.35, m.trim, 0.45, true);
  flatQuad(P, F, u0, u1, d - 0.2, d + 1.3, y1, m.trim);
  if (rail) {
    block(P, F, u0, y1 + 0.85, d - 0.14, u1, y1 + 0.93, d - 0.06, 'bronze', { under: true, back: true });
    for (let k = 0; k < 4; k++) block(P, F, u0 + ((u1 - u0) * k) / 4 - 0.025, y1, d - 0.12, u0 + ((u1 - u0) * k) / 4 + 0.025, y1 + 0.85, d - 0.08, 'bronze', { sides: true });
  }
}

/** Tapered n-sided prism in plain coordinates (x, z = axis). */
export function prism(P: Poly[], x: number, z: number, r0: number, r1: number, y0: number, y1: number, n: number, mat: string, o: { cap?: boolean; turn?: number; dx?: number; dz?: number; only?: (nx: number, nz: number) => boolean; shade?: number } = {}): void {
  const turn = o.turn ?? 0;
  const tx = x + (o.dx ?? 0);
  const tz = z + (o.dz ?? 0);
  const s = o.shade !== undefined ? { shade: o.shade } : {};
  const c = Array.from({ length: n + 1 }, (_, i) => [Math.cos(turn + (i / n) * Math.PI * 2), Math.sin(turn + (i / n) * Math.PI * 2)]);
  const side = 2 * Math.max(r0, r1) * Math.sin(Math.PI / n);
  for (let i = 0; i < n; i++) {
    const [ax, az] = c[i + 1];
    const [bx, bz] = c[i];
    if (o.only && !o.only((ax + bx) / 2, (az + bz) / 2)) continue;
    const u = i * side;
    if (r1 > 0.001) P.push({ mat, p: [x + ax * r0, y0, z + az * r0, x + bx * r0, y0, z + bz * r0, tx + bx * r1, y1, tz + bz * r1, tx + ax * r1, y1, tz + az * r1], uv: [u, y0, u + side, y0, u + side, y1, u, y1], ...s });
    else P.push({ mat, p: [x + ax * r0, y0, z + az * r0, x + bx * r0, y0, z + bz * r0, tx, y1, tz], uv: [u, y0, u + side, y0, u + side / 2, y1], ...s });
    if (o.cap !== false && r1 > 0.001) P.push({ mat, p: [tx, y1, tz, tx + ax * r1, y1, tz + az * r1, tx + bx * r1, y1, tz + bz * r1], uv: [0, 0, ax * r1, az * r1, bx * r1, bz * r1], ...s });
  }
}

/** The mouth of a pipe sticking out of a wall (radius 0.75 m). */
export function pipeMouth(P: Poly[], F: Frame, u: number, y: number, d: number): void {
  const n = 10;
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const at = (t: number, r: number, dd: number): [number, number, number] => [u + Math.cos(t) * r, y + Math.sin(t) * r, dd];
    face(P, F, [at(b, 0.75, d - 0.9), at(b, 0.75, d), at(a, 0.75, d), at(a, 0.75, d - 0.9)], [[0, 0], [1, 0], [1, 0.4], [0, 0.4]], 'pipe');
    face(P, F, [at(a, 0.55, d - 0.9), at(a, 0.75, d - 0.9), at(b, 0.75, d - 0.9), at(b, 0.55, d - 0.9)], [[0, 0], [0.2, 0], [0.2, 0.4], [0, 0.4]], 'pipe', 1.1);
    face(P, F, [[u, y, d - 0.7], at(a, 0.6, d - 0.7), at(b, 0.6, d - 0.7)], [[0, 0], [1, 0], [1, 1]], 'dark', 0.4);
  }
}

/** Flat ring (or disc, r0 = 0) on the ground, textured in plan so neighbours match. */
export function annulus(P: Poly[], r0: number, r1: number, y: number, n: number, mat: string, shade = 1, steps = 1): void {
  for (let i = 0; i < n; i++)
    for (let k = 0; k < steps; k++) {
      const a = (i / n) * Math.PI * 2;
      const b = ((i + 1) / n) * Math.PI * 2;
      const q0 = r0 + ((r1 - r0) * k) / steps;
      const q1 = r0 + ((r1 - r0) * (k + 1)) / steps;
      const pts: Array<[number, number]> = [[Math.cos(b) * q1, Math.sin(b) * q1], [Math.cos(a) * q1, Math.sin(a) * q1], [Math.cos(a) * q0, Math.sin(a) * q0]];
      if (q0 > 0.001) pts.push([Math.cos(b) * q0, Math.sin(b) * q0]);
      P.push({ mat, p: pts.flatMap(([x, z]) => [x, y, z]), uv: pts.flat(), ...(shade !== 1 ? { shade } : {}) });
    }
}

/** A ribbon on the ground along a line of points (a path, a crack, a painted line). */
export function ribbon(P: Poly[], pts: Array<[number, number]>, width: (t: number) => number, y: number, mat: string): void {
  const n = pts.length;
  const edge = pts.map(([x, z], i) => {
    const [ax, az] = pts[Math.max(0, i - 1)];
    const [bx, bz] = pts[Math.min(n - 1, i + 1)];
    const l = Math.hypot(bx - ax, bz - az) || 1;
    const w = width(i / (n - 1)) / 2;
    return [x - ((bz - az) / l) * w, z + ((bx - ax) / l) * w, x + ((bz - az) / l) * w, z - ((bx - ax) / l) * w];
  });
  for (let i = 0; i < n - 1; i++) {
    const [lx, lz, rx, rz] = edge[i];
    const [mx, mz, sx, sz] = edge[i + 1];
    // (left = +perpendicular; counter-clockwise seen from above)
    P.push({ mat, p: [rx, y, rz, lx, y, lz, mx, y, mz, sx, y, sz].slice(), uv: [rx, rz, lx, lz, mx, mz, sx, sz] });
  }
}

/** Broken rock or ice: a faceted wall around the ring, its crest jagged. `wide` = metres per facet. */
export function crag(P: Poly[], R: number, d: number, y0: number, h: number, seed: number, salt: number, mat: string, o: { wide?: number; rows?: number; rough?: number; lean?: number; jag?: number } = {}): void {
  const cols = Math.max(12, Math.round((2 * Math.PI * R) / (o.wide ?? 4)));
  const rows = o.rows ?? 5;
  const rough = o.rough ?? 2;
  const v = (i: number, k: number): C3 => {
    const q = ((i % cols) + cols) % cols;
    const a = ((i + (hash01(seed, salt, q, k) - 0.5) * 0.7) / cols) * Math.PI * 2;
    const crest = 1 + (hash01(seed, salt + 1, q) - 0.5) * (o.jag ?? 0.7);
    const r = R + d + (k / rows) * (o.lean ?? 3) + (k === 0 ? 0 : hash01(seed, salt + 2, q, k) * rough);
    const y = k === 0 ? y0 : y0 + (h * crest * (k + (k < rows ? (hash01(seed, salt + 3, q, k) - 0.5) * 0.6 : 0))) / rows;
    return [Math.cos(a) * r, y, Math.sin(a) * r];
  };
  for (let i = 0; i < cols; i++)
    for (let k = 0; k < rows; k++) {
      const [a, b, c, e] = [v(i, k), v(i + 1, k), v(i + 1, k + 1), v(i, k + 1)];
      const u = (i / cols) * 2 * Math.PI * R;
      const w = (2 * Math.PI * R) / cols;
      const s = 0.86 + hash01(seed, salt + 4, i, k) * 0.28;
      P.push({ mat, p: [...a, ...b, ...c], uv: [u, a[1], u + w, b[1], u + w, c[1]], shade: s });
      P.push({ mat, p: [...a, ...c, ...e], uv: [u, a[1], u + w, c[1], u, e[1]], shade: s * 0.93 });
    }
}

/** Organ-pipe rock: rows of six-sided columns climbing away from the ring. */
export function organPipes(P: Poly[], R: number, d: number, y0: number, h: number, rows: number, seed: number, salt: number, mat: string): void {
  let low = y0;
  for (let k = 0; k < rows; k++) {
    const r = R + d + 0.9 + k * 1.45;
    const n = Math.round((2 * Math.PI * r) / 1.75);
    const base = y0 + (h * (k + 1)) / rows;
    for (let i = 0; i < n; i++) {
      const a = ((i + (k % 2) / 2) / n) * Math.PI * 2;
      const swell = 0.75 + 0.5 * hash01(seed, salt, Math.floor((i / n) * 24), 0);
      const top = Math.max(low + 0.4, base * swell + (hash01(seed, salt + 1, i, k) - 0.5) * 2.4);
      const [x, z] = [Math.cos(a) * r, Math.sin(a) * r];
      prism(P, x, z, 1.02, 1.02, Math.max(y0, low - 3), top, 6, mat, { turn: a, shade: 0.8 + hash01(seed, salt + 2, i, k) * 0.35, only: (nx, nz) => nx * x + nz * z < 0.1 * r });
    }
    low = Math.max(y0, base * 0.6);
  }
}

// ---------------------------------------------------------------------------
// Free-standing pieces (origin = ground centre). Each also adds collision boxes.
// ---------------------------------------------------------------------------

export type PieceId = 'cafe' | 'lamp' | 'cypress' | 'column' | 'icespire' | 'basalt' | 'vent' | 'desk' | 'bookpile' | 'pipe' | 'barrier' | 'mast';

export interface Sink {
  polys: Poly[];
  solids: Box[];
}

const hidden = (o: Sink, x: number, y0: number, z: number, r: number, y1: number, rz = r): void => {
  o.solids.push({ minX: x - r, maxX: x + r, minY: y0, maxY: y1, minZ: z - rz, maxZ: z + rz, mat: 'hidden' });
};

/** Footprint radius of each piece at scale 1. */
export const PIECE_R: Record<PieceId, number> = { cafe: 1.7, lamp: 0.3, cypress: 0.7, column: 0.8, icespire: 1.5, basalt: 2, vent: 1.3, desk: 2.2, bookpile: 0.8, pipe: 1.6, barrier: 1.6, mast: 0.5 };

export function piece(o: Sink, id: PieceId, x: number, y: number, z: number, rot: number, s: number, k: number): void {
  const P = o.polys;
  const F = flatFrame(x, y, z, rot, s);
  const r = (n: number) => (k * 9301.7 * (n + 1)) % 1;
  switch (id) {
    case 'cafe': {
      prism(P, x, z, 0.62 * s, 0.62 * s, y + 0.7 * s, y + 0.75 * s, 12, 'canvas');
      prism(P, x, z, 0.05 * s, 0.05 * s, y, y + 2.3 * s, 6, 'black-iron', { cap: false });
      prism(P, x, z, 0.3 * s, 0.26 * s, y, y + 0.06 * s, 8, 'black-iron');
      // Parasol: canvas above, its shaded underside below.
      prism(P, x, z, 1.35 * s, 0, y + 2.05 * s, y + 2.6 * s, 8, 'canvas');
      for (let i = 0; i < 8; i++) {
        const [a, b] = [(i / 8) * Math.PI * 2, ((i + 1) / 8) * Math.PI * 2];
        P.push({ mat: 'canvas', shade: 0.72, p: [x, y + 2.56 * s, z, x + Math.cos(a) * 1.33 * s, y + 2.05 * s, z + Math.sin(a) * 1.33 * s, x + Math.cos(b) * 1.33 * s, y + 2.05 * s, z + Math.sin(b) * 1.33 * s], uv: [0, 0, 1, 0, 1, 1] });
      }
      for (let c = 0; c < 3 + Math.floor(r(1) * 2); c++) {
        const a = rot + c * (Math.PI / 2) + (r(c + 2) - 0.5) * 0.5;
        const G = flatFrame(x + Math.sin(a) * 1.15 * s, y, z + Math.cos(a) * 1.15 * s, a + Math.PI, s);
        block(P, G, -0.23, 0.4, -0.23, 0.23, 0.46, 0.23, 'rattan', { sides: true, back: true, under: true });
        block(P, G, -0.23, 0.46, 0.18, 0.23, 0.92, 0.23, 'rattan', { sides: true, back: true });
        for (const [lu, ld] of [[-0.2, -0.2], [0.2, -0.2], [-0.2, 0.2], [0.2, 0.2]]) block(P, G, lu - 0.02, 0, ld - 0.02, lu + 0.02, 0.4, ld + 0.02, 'rattan', { sides: true, back: true });
      }
      hidden(o, x, y, z, 0.45 * s, y + 0.75 * s);
      break;
    }
    case 'lamp': {
      prism(P, x, z, 0.14 * s, 0.1 * s, y, y + 0.4 * s, 8, 'black-iron');
      prism(P, x, z, 0.05 * s, 0.04 * s, y + 0.4 * s, y + 3 * s, 6, 'black-iron', { cap: false });
      prism(P, x, z, 0.1 * s, 0.17 * s, y + 3 * s, y + 3.38 * s, 6, 'lantern', { cap: false });
      prism(P, x, z, 0.22 * s, 0, y + 3.38 * s, y + 3.62 * s, 6, 'black-iron');
      hidden(o, x, y, z, 0.12 * s, y + 3 * s);
      break;
    }
    case 'cypress': {
      const h = (3 + r(1) * 1.6) * s;
      prism(P, x, z, 0.1 * s, 0.1 * s, y, y + 0.4 * s, 6, 'bark', { cap: false });
      prism(P, x, z, 0.32 * s, 0.55 * s, y + 0.25 * s, y + h * 0.35, 7, 'leaves-dark', { cap: false, shade: 0.85 });
      prism(P, x, z, 0.55 * s, 0, y + h * 0.35, y + h, 7, 'leaves-dark');
      hidden(o, x, y, z, 0.3 * s, y + h * 0.7);
      break;
    }
    case 'column': {
      // A broken column, sometimes with a fallen drum beside it.
      const h = (1.2 + r(1) * 3.4) * s;
      prism(P, x, z, 0.75 * s, 0.75 * s, y, y + 0.25 * s, 12, 'ceiling');
      prism(P, x, z, 0.52 * s, 0.48 * s, y + 0.25 * s, y + h, 12, 'ceiling', { dx: 0.02 });
      hidden(o, x, y, z, 0.5 * s, y + h);
      break;
    }
    case 'icespire': {
      const mat = r(4) < 0.5 ? 'ice' : 'ice-deep';
      for (let i = 0; i < 4; i++) {
        const a = rot + i * 1.9;
        const q = i ? (0.7 + r(i) * 0.4) * s : 0;
        const h = (i ? 1.2 + r(i + 5) * 1.8 : 3.2 + r(9) * 2.6) * s;
        prism(P, x + Math.cos(a) * q, z + Math.sin(a) * q, (i ? 0.42 : 0.75) * s, 0, y - 0.1, y + h, 5, mat, { turn: a, dx: Math.cos(a) * 0.35 * s, dz: Math.sin(a) * 0.35 * s });
      }
      hidden(o, x, y, z, 0.62 * s, y + 2.4 * s);
      break;
    }
    case 'basalt': {
      for (let i = 0; i < 7; i++) {
        const a = i ? rot + ((i - 1) / 6) * Math.PI * 2 : 0;
        const q = i ? 0.96 * s : 0;
        const h = (0.6 + r(i) * (i ? 1.8 : 3)) * s;
        prism(P, x + Math.cos(a) * q, z + Math.sin(a) * q, 0.56 * s, 0.56 * s, y, y + h, 6, 'basalt', { turn: rot + Math.PI / 6, shade: 0.9 + r(i + 7) * 0.4 });
        hidden(o, x + Math.cos(a) * q, y, z + Math.sin(a) * q, 0.44 * s, y + h);
      }
      break;
    }
    case 'vent': {
      prism(P, x, z, 1.3 * s, 0.5 * s, y, y + 1.1 * s, 7, 'ash', { cap: false, turn: rot });
      prism(P, x, z, 0.46 * s, 0.46 * s, y + 0.9 * s, y + 1.02 * s, 7, 'lava', { turn: rot });
      hidden(o, x, y, z, 0.85 * s, y + 1.1 * s);
      break;
    }
    case 'desk': {
      // (Quarter turns only: its collision is a box.)
      const G = flatFrame(x, y, z, Math.round(rot / (Math.PI / 2)) * (Math.PI / 2), s);
      block(P, G, -1.8, 0.72, -0.55, 1.8, 0.8, 0.55, 'wood-dark', { sides: true, back: true, under: true });
      for (const u of [-1.6, 1.5]) block(P, G, u, 0, -0.45, u + 0.1, 0.72, 0.45, 'wood-dark', { sides: true, back: true });
      for (const u of [-0.9, 0.9]) {
        block(P, G, u - 0.03, 0.8, -0.03, u + 0.03, 1.15, 0.03, 'bronze', { sides: true, back: true });
        block(P, G, u - 0.22, 1.12, -0.1, u + 0.22, 1.24, 0.1, 'gem-green', { sides: true, back: true, under: true });
      }
      block(P, G, -0.25, 0.8, -0.2, 0.2, 0.92, 0.15, 'book-red', { sides: true, back: true });
      const flip = Math.round(rot / (Math.PI / 2)) % 2 !== 0;
      hidden(o, x, y, z, (flip ? 0.55 : 1.8) * s, y + 0.8 * s, (flip ? 1.8 : 0.55) * s);
      break;
    }
    case 'bookpile': {
      const n = 4 + Math.floor(r(1) * 7);
      for (let i = 0; i < n; i++) {
        const G = flatFrame(x + (r(i + 2) - 0.5) * 0.16 * s, y, z + (r(i + 3) - 0.5) * 0.16 * s, rot + (r(i + 4) - 0.5) * 1.2, s);
        block(P, G, -0.42, i * 0.17, -0.3, 0.42, i * 0.17 + 0.16, 0.3, ['book-red', 'book-blue', 'book-green', 'book-brown'][Math.floor(r(i + 9) * 4)], { sides: true, back: true });
      }
      hidden(o, x, y, z, 0.4 * s, y + n * 0.17 * s);
      break;
    }
    case 'pipe': {
      // A riser out of the floor with a hand wheel.
      prism(P, x, z, 0.8 * s, 0.8 * s, y, y + 1.3 * s, 12, 'metal');
      prism(P, x, z, 1.0 * s, 1.0 * s, y + 1.0 * s, y + 1.16 * s, 12, 'hazard');
      prism(P, x, z, 0.07 * s, 0.07 * s, y + 1.3 * s, y + 1.75 * s, 6, 'metal');
      prism(P, x, z, 0.42 * s, 0.42 * s, y + 1.72 * s, y + 1.8 * s, 10, 'm-red');
      hidden(o, x, y, z, 0.72 * s, y + 1.3 * s);
      break;
    }
    case 'barrier': {
      const G = flatFrame(x, y, z, Math.round(rot / (Math.PI / 2)) * (Math.PI / 2), s);
      block(P, G, -1.5, 0, -0.3, 1.5, 0.35, 0.3, 'stone', { sides: true, back: true });
      block(P, G, -1.5, 0.35, -0.14, 1.5, 1.05, 0.14, 'arena-seat', { sides: true, back: true });
      block(P, G, -1.5, 0.98, -0.17, 1.5, 1.04, 0.17, 'led-white', { sides: true, back: true });
      const flip = Math.round(rot / (Math.PI / 2)) % 2 !== 0;
      hidden(o, x, y, z, (flip ? 0.25 : 1.5) * s, y + 1.05 * s, (flip ? 1.5 : 0.25) * s);
      break;
    }
    case 'mast': {
      prism(P, x, z, 0.3 * s, 0.18 * s, y, y + 9 * s, 6, 'metal', { cap: false });
      block(P, F, -1.6, 8.4, -0.35, 1.6, 10.2, 0, 'black-iron', { sides: true, back: true, under: true });
      for (let i = 0; i < 4; i++) for (let j = 0; j < 2; j++) wallQuad(P, F, -1.45 + i * 0.75, 8.55 + j * 0.8, -0.85 + i * 0.75, 9.2 + j * 0.8, -0.37, 'led-white');
      hidden(o, x, y, z, 0.28 * s, y + 9 * s);
      break;
    }
  }
}
