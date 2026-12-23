/**
 * The safe level (user design): a closed town taken back by green. No enemies
 * come here. A shopping street with cracked asphalt leads from the town gate
 * to a round square; along it stand an apartment block whose doors open onto
 * the levels already seen, the ruin of a department store (your own room is
 * the first one at the front), a canteen and an armourer's garage. Around the
 * fountain stand the doors of the named bosses; beyond the square lie a hot
 * spring (east) and a shooting range (west). Original layout, names and signs.
 *
 * Everything is laid out once in world coordinates and cut into chunks.
 */
import { hash01, hashInts } from '../../core/rng';
import type { Box, ChunkData, Poly, Prop, Zone } from '../../world/chunkData';
import type { LevelDefinition, LightSampler } from '../levelDefinition';
import { box, emptyOut, sampler, type Out } from '../shapes/kit';
import { block, face, flatFrame, flatQuad, prism, wallQuad, type Frame } from '../shapes/arenaKit';
import { SKY_PRESETS } from '../../systems/skyPresets';
import { SAFE_LEVEL } from '../../systems/escape';
import { BOSS_IDS, bossOf, type BossId } from '../../entities/bossDefs';
import { randomArenaId } from './bossArena';

const S = 32;
/** Middle of the square, and how far from it the boss doors stand. */
export const SQUARE = { x: 0, z: -44, ring: 10.5, half: 24 };
/** The outer edge of everything one can walk on. */
export const TOWN = { x0: -56, x1: 52, z0: -68, z1: 64 };
/** The hot springs: ellipses of water (the way in is on the west side). */
export const SPRINGS = [
  { x: 39, z: -51, rx: 6, rz: 4.6, water: 'hot-spring' },
  { x: 41, z: -36, rx: 4, rz: 3.2, water: 'milky-water' },
];
/** Shooting range: the firing line, and the targets (x, z, how far each slides along z, its speed). */
export const RANGE = { line: -31, x0: -56, x1: -24, z0: -60, z1: -30 };
export const BOTS: Array<{ x: number; z: number; slide: number; speed: number }> = [
  { x: -38, z: -53, slide: 0, speed: 0 },
  { x: -39, z: -45, slide: 0, speed: 0 },
  { x: -38, z: -36, slide: 2.2, speed: 1.1 },
  { x: -45, z: -49, slide: 3, speed: 1.8 },
  { x: -46, z: -39, slide: 0, speed: 0 },
  { x: -52, z: -54, slide: 3.4, speed: 2.8 },
  { x: -52.5, z: -44, slide: 0, speed: 0 },
  { x: -52, z: -35, slide: 3, speed: 2.2 },
];

/** Apartment: floors, doors a floor, sizes. */
export const APT = { floors: 5, per: 7, gap: 3.2, x: 14.8, z0: 6.4, rise: 3.2, walk: 1.8 };

/** The levels behind the apartment doors, in order (the door numbers follow it). */
export const APT_LEVELS = [
  '0', '1', '2', '4.3', '7.5', '13', '14', '27', '37', '139', 'u1', 'u2', 'u3', 'void',
  '111', '222', '303', '666', '1000', '808', '120', '512', '77', '451', '313', '900', 'null', '212', '9999', '37.2', '186', 'chaos',
  'vaporwave', 'memphis', 'sento',
];

/** The arena a boss's door at the fountain opens onto: always that boss, one arena per world. */
export function bossDoorArena(worldSeed: number, boss: BossId): string {
  const k = (BOSS_IDS as BossId[]).indexOf(boss);
  for (let i = 0; i < 4000; i++) {
    const id = randomArenaId(hashInts(worldSeed, 0xb055, k, i));
    if (bossOf(id) === boss) return id;
  }
  return randomArenaId(k);
}

// --- Plants ------------------------------------------------------------------

/** Two crossed upright cards (grass, ferns, flowers). */
export function tuft(P: Poly[], x: number, y: number, z: number, w: number, h: number, mat: string, turn: number, shade = 1): void {
  for (const t of [turn, turn + Math.PI / 2]) {
    const [cx, cz] = [(Math.cos(t) * w) / 2, (Math.sin(t) * w) / 2];
    P.push({ mat, p: [x - cx, y, z - cz, x + cx, y, z + cz, x + cx, y + h, z + cz, x - cx, y + h, z - cz], uv: [0, 0.01, 1, 0.01, 1, 0.99, 0, 0.99], shade });
  }
}

/** A broad tree: a trunk with two limbs, a crown of leaf cards. `o.solids` gets the trunk. */
export function leafyTree(o: Out, x: number, z: number, h: number, r: number, mat: string, seed: number, y = 0): void {
  const rnd = (k: number) => hash01(seed, 7100 + k);
  const lean = (rnd(1) - 0.5) * 0.8;
  const top = h * 0.55;
  prism(o.polys, x, z, 0.16 + h * 0.025, 0.12 + h * 0.012, y, y + top, 7, 'bark', { cap: false, dx: lean, dz: lean * 0.6 });
  for (const s of [-1, 1]) prism(o.polys, x + lean * 0.7, z + lean * 0.4, 0.13, 0.05, y + top * 0.72, y + h * 0.82, 5, 'bark', { cap: false, dx: s * r * 0.45, dz: (rnd(2) - 0.5) * r });
  box(o.solids, x - 0.25, y, z - 0.25, x + 0.25, y + 2.2, z + 0.25, 'hidden');
  const n = Math.round(16 + r * 6);
  for (let i = 0; i < n; i++) {
    const a = rnd(10 + i * 5) * Math.PI * 2;
    const q = Math.sqrt(rnd(11 + i * 5)) * r * 0.78;
    const v = rnd(12 + i * 5) * 2 - 1;
    const px = x + lean + Math.cos(a) * q;
    const pz = z + lean * 0.6 + Math.sin(a) * q;
    const py = y + h * 0.74 + v * h * 0.24 * Math.sqrt(1 - (q / r) ** 2);
    const s = r * (0.42 + rnd(13 + i * 5) * 0.28);
    const t = rnd(14 + i * 5) * Math.PI;
    // Half of the cards stand, half lie at a slant: the crown is dense from below too.
    const tilt = i % 2 ? 0.25 : 1.15;
    const ux = Math.cos(t) * s;
    const uz = Math.sin(t) * s;
    const vx = -Math.sin(t) * Math.sin(tilt) * s;
    const vy = Math.cos(tilt) * s;
    const vz = Math.cos(t) * Math.sin(tilt) * s;
    o.polys.push({ mat, p: [px - ux - vx, py - vy, pz - uz - vz, px + ux - vx, py - vy, pz + uz - vz, px + ux + vx, py + vy, pz + uz + vz, px - ux + vx, py + vy, pz - uz + vz], uv: [0, 0, 1, 0, 1, 1, 0, 1], shade: 0.78 + 0.3 * (v * 0.5 + 0.5) + rnd(15 + i * 5) * 0.12 });
  }
}

/** Ivy over a wall seen in frame F: hanging from `y1` and climbing from `y0`. `d` < 0 is in front of the wall. */
export function ivy(P: Poly[], F: Frame, u0: number, u1: number, y0: number, y1: number, seed: number, amount = 0.7, ground = true): void {
  let k = 0;
  const strip = (u: number, w: number, a: number, b: number, up: boolean) => {
    const [l, r] = [Math.max(u0, u - w / 2), Math.min(u1, u + w / 2)];
    if (r - l < 0.4 || b - a < 0.8) return;
    const d = -0.05 - hash01(seed, 7203, k) * 0.2;
    const [va, vb] = up ? [0.995, 0.005] : [0.005, 0.995];
    face(P, F, [[l, a, d], [r, a, d], [r, b, d], [l, b, d]], [[l / 3.2, va], [r / 3.2, va], [r / 3.2, vb], [l / 3.2, vb]], 'ivy', 0.82 + hash01(seed, 7204, k) * 0.3);
  };
  for (let u = u0; u < u1; u += 1.5, k++) {
    if (hash01(seed, 7200, k) < amount) {
      const h = Math.min(y1 - y0, 1.8 + hash01(seed, 7201, k) ** 1.6 * 11);
      strip(u + 0.8, 2.2 + hash01(seed, 7202, k) * 1.8, y1 - h, y1 + 0.15, false);
    }
    if (ground && hash01(seed, 7205, k) < amount) strip(u + 0.6, 2.4 + hash01(seed, 7206, k) * 1.8, y0, y0 + Math.min(y1 - y0, 1.4 + hash01(seed, 7207, k) ** 1.8 * 9), true);
  }
}

// --- Buildings ----------------------------------------------------------------

type Side = 'n' | 's' | 'e' | 'w';

/** The frame of one side of a block, u = 0 in its middle; returns the half width too. */
function sideFrame(x0: number, z0: number, x1: number, z1: number, side: Side): [Frame, number] {
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  if (side === 's') return [flatFrame(cx, 0, z1, 0), (x1 - x0) / 2];
  if (side === 'n') return [flatFrame(cx, 0, z0, Math.PI), (x1 - x0) / 2];
  if (side === 'e') return [flatFrame(x1, 0, cz, Math.PI / 2), (z1 - z0) / 2];
  return [flatFrame(x0, 0, cz, -Math.PI / 2), (z1 - z0) / 2];
}

/** A weathered block: the walls, a parapet, balconies on some sides, ivy. */
export function oldBuilding(o: Out, x0: number, z0: number, x1: number, z1: number, y0: number, y1: number, mat: string, seed: number, opt: { sides: Side[]; balconies?: Side[]; ivy?: number } = { sides: ['s'] }): void {
  box(o.solids, x0, y0, z0, x1, y1, z1, mat);
  box(o.solids, x0 - 0.15, y1, z0 - 0.15, x1 + 0.15, y1 + 0.7, z1 + 0.15, 'concrete-old');
  // Tanks and sheds on the roof.
  if (x1 - x0 > 5) box(o.decor, x0 + 1.5, y1 + 0.7, z0 + 1.5, x0 + 4, y1 + 2.6, z0 + 3.8, 'concrete-old');
  opt.sides.forEach((side, i) => {
    const [F, w] = sideFrame(x0, z0, x1, z1, side);
    if (opt.balconies?.includes(side)) {
      for (let y = Math.max(3.2, Math.ceil((y0 + 0.5) / 3.2) * 3.2), f = 0; y < y1 - 2; y += 3.2, f++) {
        for (let u = -w + 0.4, b = 0; u + 3 < w; u += 3.4, b++) {
          const q = hash01(seed, 7300 + i, f, b);
          if (q < 0.12) continue; // fell off long ago
          block(o.polys, F, u, y - 0.16, -1.05, u + 3, y, 0, 'concrete-old', { sides: true, under: true });
          if (q < 0.55) wallQuad(o.polys, F, u, y, u + 3, y + 0.95, -1.03, 'railing');
          else block(o.polys, F, u, y, -1.05, u + 3, y + 0.95, -0.93, 'concrete-old', { sides: true });
          if (q > 0.3 && q < 0.7) face(o.polys, F, [[u, y - 1.6 - q, -1.08], [u + 3, y - 1.6 - q, -1.08], [u + 3, y + 1.05, -1.08], [u, y + 1.05, -1.08]], [[u / 3.2, 0.005], [(u + 3) / 3.2, 0.005], [(u + 3) / 3.2, 0.995], [u / 3.2, 0.995]], 'ivy', 1.02);
          if (q > 0.8) block(o.polys, F, u + 0.3, y, -0.5, u + 1.1, y + 0.6, -0.15, 'arena-trim', { sides: true, shade: 0.75 }); // an air conditioner
        }
      }
    }
    if (opt.ivy !== 0) ivy(o.polys, F, -w, w, y0, y1 + 0.6, seed * 7 + i, opt.ivy ?? 0.7, y0 < 1);
  });
}

/** A signboard: a picture on a thin box, on brackets. */
function sign(o: Out, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string): void {
  box(o.decor, x0, y0, z0, x1, y1, z1, mat);
  box(o.decor, x0 - 0.02, y1, z0 - 0.02, x1 + 0.02, y1 + 0.06, z1 + 0.02, 'black-iron');
  box(o.decor, x0 - 0.02, y0 - 0.06, z0 - 0.02, x1 + 0.02, y0, z1 + 0.02, 'black-iron');
}

/** An abandoned car (or van, bus): its nose toward `rot`, grown over. */
export function oldCar(o: Out, x: number, z: number, rot: number, kind: 'car' | 'van' | 'bus', paint: string, seed: number, y = 0): void {
  const F = flatFrame(x, y, z, rot);
  const P = o.polys;
  const [L, W, H, waist] = kind === 'car' ? [4.1, 1.7, 1.42, 0.82] : kind === 'van' ? [4.4, 1.8, 1.95, 1.05] : [9.2, 2.4, 2.95, 1.25];
  // u = across, d = from the nose backwards.
  const [hw, h0] = [W / 2, 0.24];
  const body = (y0: number, y1: number, d0: number, d1: number, w: number, mat: string) => block(P, F, -w, y0, d0, w, y1, d1, mat, { sides: true, back: true });
  body(h0, waist, -L / 2, L / 2, hw, paint);
  // Cabin: slanting glass at both ends, windows along the sides, a roof.
  const [c0, c1] = kind === 'car' ? [-L * 0.2, L * 0.36] : kind === 'van' ? [-L * 0.38, L * 0.47] : [-L * 0.48, L * 0.49];
  const s = kind === 'car' ? 0.5 : kind === 'van' ? 0.3 : 0.1;
  const r = hw - 0.12;
  const g = 'car-glass';
  face(P, F, [[-hw, waist, c0], [hw, waist, c0], [r, H, c0 + s], [-r, H, c0 + s]], [[0, 0], [1, 0], [1, 1], [0, 1]], g, 1.05);
  face(P, F, [[hw, waist, c1], [-hw, waist, c1], [-r, H, c1 - s * 0.7], [r, H, c1 - s * 0.7]], [[0, 0], [1, 0], [1, 1], [0, 1]], g);
  for (const e of [-1, 1]) {
    const q: Array<[number, number, number]> = [[e * hw, waist, c0], [e * hw, waist, c1], [e * r, H, c1 - s * 0.7], [e * r, H, c0 + s]];
    face(P, F, e > 0 ? q : [...q].reverse(), [[0, 0], [1, 0], [1, 1], [0, 1]], g, 0.95);
    // Pillars between the windows.
    const n = kind === 'bus' ? 6 : 2;
    for (let i = 0; i <= n; i++) {
      const d = c0 + s * 0.5 + ((c1 - c0 - s) * i) / n;
      block(P, F, e * hw - 0.05, waist, d - 0.05, e * hw + 0.05 - e * 0.04, H, d + 0.05, paint, { sides: true });
    }
    for (const d of [-L * 0.31, L * 0.31]) {
      // Flat tyres.
      const [wx, , wz] = F(e * (hw - 0.1), 0, d);
      const a = rot;
      const [ux, uz] = [-Math.sin(a), -Math.cos(a)];
      const [nx, nz] = [Math.cos(a) * e, -Math.sin(a) * e];
      const R = kind === 'bus' ? 0.46 : 0.31;
      for (let i = 0; i < 12; i++) {
        const [a0, a1] = [(i / 12) * Math.PI * 2, ((i + 1) / 12) * Math.PI * 2];
        const at = (t: number): [number, number, number] => [wx + nx * 0.13 + ux * Math.cos(t) * R, y + R * 0.92 + Math.sin(t) * R * 0.92, wz + nz * 0.13 + uz * Math.cos(t) * R];
        const c: [number, number, number] = [wx + nx * 0.14, y + R * 0.92, wz + nz * 0.14];
        const tri = e > 0 ? [c, at(a1), at(a0)] : [c, at(a0), at(a1)];
        P.push({ mat: 'black-iron', p: tri.flat(), uv: [0, 0, 1, 0, 1, 1] });
        // (Both windings: whichever faces outward is seen.)
        P.push({ mat: 'black-iron', p: [tri[0], tri[2], tri[1]].flat(), uv: [0, 0, 1, 0, 1, 1] });
      }
    }
  }
  flatQuad(P, F, -r, r, c0 + s, c1 - s * 0.7, H, paint, 1.05);
  for (const e of [-1, 1]) wallQuad(P, F, e * hw * 0.68 - 0.14, 0.5, e * hw * 0.68 + 0.14, 0.68, -L / 2 - 0.02, 'canvas', 0.7);
  // Moss and creepers on the roof and the bonnet, hanging down the sides.
  for (let i = 0; i < (kind === 'bus' ? 9 : 4); i++) {
    const d = -L * 0.45 + hash01(seed, 7401, i) * L * 0.85;
    const onRoof = d > c0 + s && d < c1 - s;
    const [px, , pz] = F((hash01(seed, 7402, i) - 0.5) * W * 0.7, 0, d);
    tuft(P, px, y + (onRoof ? H : d < c0 ? waist : waist + 0.1) - 0.03, pz, 0.9, 0.45, hash01(seed, 7403, i) < 0.4 ? 'wildflowers' : 'fern', i);
    const e = i % 2 ? 1 : -1;
    const top = onRoof ? H + 0.03 : waist + 0.03;
    const q: Array<[number, number, number]> = [[e * (hw + 0.05), 0.15, d - 0.7], [e * (hw + 0.05), 0.15, d + 0.9], [e * (onRoof ? r + 0.03 : hw + 0.03), top, d + 0.9], [e * (onRoof ? r + 0.03 : hw + 0.03), top, d - 0.7]];
    face(P, F, q, [[i * 0.3, 0.02], [i * 0.3 + 0.5, 0.02], [i * 0.3 + 0.5, 0.98], [i * 0.3, 0.98]], 'ivy', 1);
  }
  // Collision: a row of boxes along its length.
  const n = Math.max(2, Math.round(L / 1.1));
  for (let i = 0; i < n; i++) {
    const [px, , pz] = F(0, 0, -L / 2 + ((i + 0.5) / n) * L);
    const diag = Math.abs(Math.sin(rot * 2)) * 0.12;
    const [ex, ez] = [Math.abs(Math.cos(rot)) * hw + (Math.abs(Math.sin(rot)) * L) / n / 2 - diag, Math.abs(Math.sin(rot)) * hw + (Math.abs(Math.cos(rot)) * L) / n / 2 - diag];
    box(o.solids, px - ex, y, pz - ez, px + ex, y + H - (kind === 'car' && (i === 0 || i === n - 1) ? 0.55 : 0), pz + ez, 'hidden');
  }
}

/** A bare concrete frame: columns and broken floors. */
export function brokenFrame(o: Out, x0: number, z0: number, x1: number, z1: number, floors: number, seed: number, rise = 3.4): void {
  const nx = Math.max(1, Math.round((x1 - x0) / 5));
  const nz = Math.max(1, Math.round((z1 - z0) / 5));
  const at = (i: number, k: number): [number, number] => [x0 + ((x1 - x0) * i) / nx, z0 + ((z1 - z0) * k) / nz];
  for (let i = 0; i <= nx; i++)
    for (let k = 0; k <= nz; k++) {
      const [x, z] = at(i, k);
      const h = Math.max(1, floors - Math.floor(hash01(seed, 7501, i, k) * floors * 0.8)) * rise - hash01(seed, 7502, i, k) * 1.5;
      box(o.solids, x - 0.3, 0, z - 0.3, x + 0.3, h, z + 0.3, 'concrete-old');
      if (hash01(seed, 7503, i, k) < 0.6) for (const [dx, dz] of [[-0.15, 0.1], [0.12, -0.1]]) box(o.decor, x + dx - 0.02, h, z + dz - 0.02, x + dx + 0.02, h + 0.9, z + dz + 0.02, 'rust');
    }
  for (let f = 1; f <= floors; f++)
    for (let i = 0; i < nx; i++)
      for (let k = 0; k < nz; k++) {
        if (hash01(seed, 7504, i, k, f) < 0.22 + f * 0.09) continue;
        const [a, c] = at(i, k);
        const [b, d] = at(i + 1, k + 1);
        const y = f * rise;
        box(o.solids, a - 0.3, y - 0.35, c - 0.3, b + 0.3, y, d + 0.3, 'concrete-old');
        for (const side of ['w', 's', 'n'] as const) {
          const [F, w] = sideFrame(a - 0.3, c - 0.3, b + 0.3, d + 0.3, side);
          if (hash01(seed, 7505, i * 8 + k, f, side.charCodeAt(0)) < 0.6) ivy(o.polys, F, -w, w, Math.max(0.3, y - 2.6), y + 0.1, seed + f * 31 + i * 7 + k, 0.6, false);
        }
        if (hash01(seed, 7506, i, k, f) < 0.6) tuft(o.polys, (a + b) / 2, y, (c + d) / 2, 2.4, 1.5, 'pampas', f);
      }
}

/** Broken slabs in a heap (each a tilted block). */
export function rubble(o: Out, x: number, z: number, r: number, n: number, seed: number, y = 0): void {
  for (let i = 0; i < n; i++) {
    const a = hash01(seed, 7601, i) * Math.PI * 2;
    const q = Math.sqrt(hash01(seed, 7602, i)) * r;
    const s = 0.35 + hash01(seed, 7603, i) * 0.8;
    const t = 0.12 + hash01(seed, 7604, i) * 0.2;
    const px = x + Math.cos(a) * q;
    const pz = z + Math.sin(a) * q;
    const turn = hash01(seed, 7605, i) * 3;
    const lift = 0.1 + (1 - q / r) * 0.5 + hash01(seed, 7606, i) * 0.2;
    const [c, n0] = [Math.cos(turn), Math.sin(turn)];
    const slope = (hash01(seed, 7607, i) - 0.5) * 0.9;
    const pt = (u: number, v: number, h: number): [number, number, number] => [px + u * c - v * n0, y + Math.max(0, lift + u * slope + h), pz + u * n0 + v * c];
    const w = s * 0.7;
    const top = [pt(-s, w, t), pt(s, w, t), pt(s, -w, t), pt(-s, -w, t)];
    const bot = [pt(-s, w, 0), pt(s, w, 0), pt(s, -w, 0), pt(-s, -w, 0)];
    const uv = [0, 0, 2 * s, 0, 2 * s, 2 * w, 0, 2 * w];
    o.polys.push({ mat: 'concrete-old', p: top.flat(), uv });
    for (let e = 0; e < 4; e++) {
      const f = (e + 1) % 4;
      o.polys.push({ mat: 'concrete-old', p: [...bot[e], ...bot[f], ...top[f], ...top[e]], uv: [0, 0, 1.4 * s, 0, 1.4 * s, t, 0, t], shade: 0.85 });
    }
  }
  box(o.solids, x - r * 0.55, y, z - r * 0.55, x + r * 0.55, y + 0.4, z + r * 0.55, 'hidden');
}

/** A round stone basin with water and a spout; returns nothing (collision included). */
export function roundFountain(o: Out, x: number, z: number, r: number, y = 0): void {
  const P = o.polys;
  const n = 24;
  prism(P, x, z, r + 0.35, r + 0.28, y, y + 0.55, n, 'fountain-stone', { cap: false });
  for (let i = 0; i < n; i++) {
    const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
    const at = (t: number, q: number, h: number): [number, number, number] => [x + Math.cos(t) * q, y + h, z + Math.sin(t) * q];
    const w = 1.8;
    P.push({ mat: 'fountain-stone', p: [...at(b, r + 0.28, 0.55), ...at(a, r + 0.28, 0.55), ...at(a, r - 0.15, 0.55), ...at(b, r - 0.15, 0.55)].slice(), uv: [w, 0, 0, 0, 0, 0.4, w, 0.4], shade: 1.08 });
    P.push({ mat: 'fountain-stone', p: [...at(a, r - 0.15, 0), ...at(b, r - 0.15, 0), ...at(b, r - 0.15, 0.55), ...at(a, r - 0.15, 0.55)], uv: [0, 0, w, 0, w, 0.5, 0, 0.5], shade: 0.7 });
    P.push({ mat: 'fountain-water', p: [x, y + 0.42, z, ...at(b, r - 0.15, 0.42), ...at(a, r - 0.15, 0.42)], uv: [0, 0, 1, 0, 1, 1] });
  }
  // Two bowls on a stem, water spilling over their edges.
  prism(P, x, z, 0.5, 0.32, y, y + 1.5, 10, 'fountain-stone', { cap: false });
  prism(P, x, z, 0.45, 1.5, y + 1.35, y + 1.75, 16, 'fountain-stone', { cap: false });
  prism(P, x, z, 1.42, 1.4, y + 1.7, y + 1.72, 16, 'fountain-water');
  prism(P, x, z, 0.28, 0.2, y + 1.7, y + 2.6, 8, 'fountain-stone', { cap: false });
  prism(P, x, z, 0.25, 0.8, y + 2.5, y + 2.78, 14, 'fountain-stone', { cap: false });
  prism(P, x, z, 0.74, 0.72, y + 2.74, y + 2.76, 14, 'fountain-water');
  prism(P, x, z, 1.52, 1.9, y + 1.72, y + 0.42, 16, 'falling-water', { cap: false });
  prism(P, x, z, 0.82, 1.05, y + 2.74, y + 1.74, 14, 'falling-water', { cap: false });
  prism(P, x, z, 0.05, 0.16, y + 2.7, y + 3.4, 8, 'falling-water', { cap: false });
  const q = (r + 0.3) * 0.92;
  for (const [a, b] of [[1, 0.38], [0.71, 0.71], [0.38, 1]]) box(o.solids, x - q * a, y, z - q * b, x + q * a, y + 0.55, z + q * b, 'hidden');
  box(o.solids, x - 0.5, y, z - 0.5, x + 0.5, y + 2.6, z + 0.5, 'hidden');
}

// --- The town --------------------------------------------------------------------

/** Buildings that throw shade (world boxes). */
const occluders: Array<[number, number, number, number, number, number]> = [];

function build(): Out {
  const o = emptyOut();
  const { solids, decor, polys: P, lights } = o;
  const rnd = (salt: number, ...k: number[]) => hash01(0x5afe, salt, ...k);
  const zone = (kind: Zone['kind'], x0: number, z0: number, x1: number, z1: number, name?: string) => o.zones.push({ kind, name, x0, z0, x1, z1 });

  // --- Ground ---
  for (const s of [-1, 1]) {
    box(solids, s * 5.5, 0, -18, s * 9, 0.13, 64, 'old-paving');
    box(solids, s * 5.5, 0, -18, s * 5.72, 0.15, 64, 'concrete-old');
  }
  // The square's paving.
  box(decor, -24, 0, -68, 24, 0.02, -20, 'old-paving');
  for (let i = 0; i < 32; i++) {
    const [a, b] = [(i / 32) * Math.PI * 2, ((i + 1) / 32) * Math.PI * 2];
    for (const [r0, r1] of [[5.6, 6.1], [13.4, 14]] as const) {
      const at = (t: number, r: number) => [SQUARE.x + Math.cos(t) * r, 0.035, SQUARE.z + Math.sin(t) * r];
      P.push({ mat: 'fountain-stone', p: [...at(b, r1), ...at(a, r1), ...at(a, r0), ...at(b, r0)], uv: [1, 0, 0, 0, 0, 0.5, 1, 0.5], shade: 1.1 });
    }
  }
  box(decor, 24, 0, -62, 52, 0.02, -28, 'moss-ground');
  box(decor, -56, 0, -60, -24, 0.02, -30, 'moss-ground');
  // Crossing, centre line, puddles.
  for (let x = -5; x < 5; x += 1.05) P.push({ mat: 'worn-paint', p: [x, 0.012, 34, x + 0.6, 0.012, 34, x + 0.6, 0.012, 30, x, 0.012, 30], uv: [x / 4, 0, x / 4 + 0.15, 0, x / 4 + 0.15, 1, x / 4, 1] });
  for (let x = -5; x < 5; x += 1.05) P.push({ mat: 'worn-paint', p: [x, 0.012, -13, x + 0.6, 0.012, -13, x + 0.6, 0.012, -17, x, 0.012, -17], uv: [x / 4, 0, x / 4 + 0.15, 0, x / 4 + 0.15, 1, x / 4, 1] });
  for (let z = -10; z < 60; z += 6) if (z < 25 || z > 34) P.push({ mat: 'worn-paint', p: [-0.08, 0.012, z + 3, 0.08, 0.012, z + 3, 0.08, 0.012, z, -0.08, 0.012, z], uv: [0.1, 0, 0.14, 0, 0.14, 0.8, 0.1, 0.8] });
  const puddle = (x: number, z: number, rx: number, rz: number, s: number) => {
    const at = (i: number): [number, number, number] => {
      const t = (i / 28) * Math.PI * 2;
      const k = 0.86 + Math.sin(t * 2 + s) * 0.12 + Math.sin(t * 3 + s * 1.7) * 0.09 + Math.sin(t * 5 + s) * 0.04;
      return [x + Math.cos(t) * rx * k, 0.02, z + Math.sin(t) * rz * k];
    };
    for (let i = 0; i < 28; i++) P.push({ mat: 'puddle', p: [x, 0.02, z, ...at(i + 1), ...at(i)], uv: [0, 0, 1, 0, 1, 1] });
  };
  for (const [x, z, a, b] of [[2.2, 50, 1.8, 1.1], [-2.4, 40, 2.4, 1.3], [1, 26, 1.6, 2.4], [-3, 6, 1.5, 2.1], [2.8, -6, 2, 1.2], [-1, -14, 1.3, 1]] as const) puddle(x, z, a, b, Math.round(z));

  // --- The town gate, behind you as you arrive ---
  box(solids, -9, 0, 64, 9, 7, 66, 'concrete-old');
  box(decor, -9, 7, 63.8, 9, 7.6, 66.2, 'concrete-old');
  const [gate] = sideFrame(-9, 64, 9, 66, 'n');
  ivy(P, gate, -9, 9, 0, 7.5, 901, 0.75);
  o.props.push({ uid: 'gate-out', kind: 'metal-door', x: 4, y: 0, z: 63.97, rotY: Math.PI, color: 0x4a5a48 });
  sign(o, 2.9, 2.5, 63.86, 5.1, 3.05, 63.94, 'sg-out');
  lights.push({ x: 4, y: 3.4, z: 62.6, I: 1.6 });
  zone('piece', -9, 54, 9, 64, 'gate');
  // The arch over the street with the town's name.
  for (const s of [-1, 1]) {
    box(solids, s * 6.1 - 0.2, 0.1, 47.8, s * 6.1 + 0.2, 6.4, 48.2, 'rust');
    ivy(P, flatFrame(s * 6.1, 0, 48.25, 0), -0.6, 0.6, 0, 6.6, 910 + s, 1);
  }
  box(decor, -6.4, 5.1, 47.9, 6.4, 6.6, 48.1, 'sg-arch');
  box(decor, -6.6, 6.6, 47.85, 6.6, 6.75, 48.15, 'rust');

  // --- West side ---
  oldBuilding(o, -21, 46, -9, 66, 0, 19.2, 'facade-grey', 11, { sides: ['e', 's'], balconies: ['e'] });
  sign(o, -9, 6.5, 57, -7.7, 12.5, 57.2, 'sg-clock');
  // The canteen: an open front, tables inside.
  room(o, -18.6, 28.4, -9, 45.6, 3.5, 'plaster-old', 'old-boards');
  oldBuilding(o, -21, 28, -9, 46, 3.7, 12.8, 'facade-cream', 12, { sides: ['e'], balconies: ['e'], ivy: 0.6 });
  opening(o, 'e', -9, 28, 46, 0, 3.7, [[31, 43]], 'plaster-old');
  sign(o, -8.95, 3.75, 32, -8.75, 4.7, 42, 'sg-canteen');
  box(solids, -16.6, 0, 31, -15.8, 1.05, 43, 'wood-dark');
  for (const y of [1.5, 2.1]) box(decor, -18.5, y, 31.5, -18.1, y + 0.06, 42.5, 'shelf');
  for (let k = 0; k < 14; k++) box(decor, -18.4, 1.56 + (k % 2) * 0.6, 32 + k * 0.72, -18.2, 1.78 + (k % 2) * 0.6, 32.16 + k * 0.72, ['m-red', 'tile-white', 'm-teal', 'oke-yellow'][k % 4]);
  for (const [x, z] of [[-13.8, 32.5], [-11.4, 36.5], [-14.2, 38.6], [-11.6, 42]]) {
    box(solids, x - 0.55, 0.7, z - 0.55, x + 0.55, 0.76, z + 0.55, 'wood-dark');
    box(decor, x - 0.06, 0, z - 0.06, x + 0.06, 0.7, z + 0.06, 'black-iron');
    for (const s of [-1, 1]) {
      box(solids, x - 0.2, 0, z + s * 0.95 - 0.2, x + 0.2, 0.45, z + s * 0.95 + 0.2, 'crate');
      box(decor, x - 0.05, 0.76, z + s * 0.25 - 0.05, x + 0.05, 0.86, z + s * 0.25 + 0.05, 'tile-white');
    }
  }
  for (const z of [33, 37, 41]) lights.push({ x: -13.5, y: 2.9, z, I: 1.9 }), box(decor, -13.7, 3.1, z - 0.2, -13.3, 3.35, z + 0.2, 'lantern');
  zone('piece', -18, 29, -9.4, 45, 'canteen');

  buildStore(o);

  // --- East side ---
  // The armourer's garage.
  room(o, 9, 46.4, 19, 61.6, 3.5, 'concrete-old', 'floor-old');
  oldBuilding(o, 9, 46, 21, 66, 3.7, 16, 'facade-cream', 21, { sides: ['w'], balconies: ['w'], ivy: 0.75 });
  opening(o, 'w', 9, 46, 62, 0, 3.7, [[48, 60]], 'concrete-old');
  box(solids, 9, 0, 61.6, 21, 3.7, 66, 'concrete-old');
  sign(o, 8.75, 3.75, 49.5, 8.95, 4.7, 58.5, 'sg-armour');
  box(solids, 12.4, 0, 50, 13.2, 1, 58, 'crate');
  box(solids, 17.9, 0, 48, 18.9, 1.1, 60, 'shelf');
  for (let k = 0; k < 9; k++) {
    // Weapons in outline on a pegboard, boxes of ammunition.
    box(decor, 18.8, 1.4 + (k % 3) * 0.6, 48.6 + k * 1.2, 18.9, 1.5 + (k % 3) * 0.6, 49.6 + k * 1.2, 'black-iron');
    box(decor, 18.8, 1.25 + (k % 3) * 0.6, 48.7 + k * 1.2, 18.9, 1.42 + (k % 3) * 0.6, 48.85 + k * 1.2, 'wood-dark');
  }
  for (const [x, z] of [[14.8, 47.4], [15.9, 47.6], [15.3, 47.5]]) box(solids, x - 0.45, 0, z - 0.4, x + 0.45, 0.8, z + 0.4, 'crate');
  for (const z of [51, 57]) lights.push({ x: 14.5, y: 2.9, z, I: 2 }), box(decor, 14.1, 3.3, z - 0.6, 14.9, 3.38, z + 0.6, 'glow');
  zone('piece', 9.4, 47, 18.6, 61, 'armoury');

  oldBuilding(o, 9, 40.4, 21, 46, 0, 25.6, 'facade-grey', 22, { sides: ['w', 's', 'n'], ivy: 0.85 });
  sign(o, 7.7, 5.5, 42.2, 9, 13.5, 42.4, 'sg-records');
  buildApartment(o);
  // The bare frame of a building that came down.
  brokenFrame(o, 10, -19.4, 23.6, 2.6, 5, 31);
  box(solids, 9.6, 0, -19.6, 24, 1.4, 3, 'invisible');
  box(solids, 9.6, 1.4, -19.6, 24, 6, 3, 'invisible');
  for (let k = 0; k < 7; k++) rubble(o, 11.5 + rnd(20, k) * 11, -18 + k * 3.2, 1.8, 7, 320 + k);
  for (let k = 0; k < 26; k++) tuft(P, 10.5 + rnd(21, k) * 12, 0.02, -19 + rnd(22, k) * 21, 1.6 + rnd(23, k), 1.2 + rnd(24, k) * 1.2, ['fern', 'pampas', 'fern', 'wildflowers'][k % 4], k);
  leafyTree(o, 17, -8, 9, 3.6, 'leaf-card', 33);

  // --- Around the square ---
  oldBuilding(o, -38, -30, -24, -20, 0, 16, 'facade-cream', 41, { sides: ['e'], balconies: ['e'] });
  oldBuilding(o, -24, -76, 24, -68, 0, 22.4, 'facade-grey', 42, { sides: ['s'], balconies: ['s'], ivy: 0.75 });
  oldBuilding(o, 24, -28, 38, -14, 0, 19.2, 'facade-grey', 43, { sides: ['w', 'n'], balconies: ['w'] });
  // Walls between the square and its neighbours, with a wide opening in each.
  for (const s of [-1, 1])
    for (const [a, b] of [[-68, -49], [-39, s < 0 ? -30 : -28]]) {
      box(solids, s * 24 - 0.3, 0, a, s * 24 + 0.3, 3.4, b, 'concrete-old');
      for (const side of ['e', 'w'] as const) {
        const [F, w] = sideFrame(s * 24 - 0.3, a, s * 24 + 0.3, b, side);
        ivy(P, F, -w, w, 0, 3.7, 450 + s * 7 + a + (side === 'e' ? 3 : 0), 0.85);
      }
    }
  for (const s of [-1, 1]) for (const z of [-49, -39]) box(solids, s * 24 - 0.45, 0, z - 0.45, s * 24 + 0.45, 4.2, z + 0.45, 'brick');
  box(decor, 23.85, 4.2, -49.4, 24.15, 5.3, -38.6, 'sg-spring');
  box(decor, -24.15, 4.2, -49.4, -23.85, 5.3, -38.6, 'sg-range');

  roundFountain(o, SQUARE.x, SQUARE.z, 3.8);
  buildBossRing(o);
  zone('piece', -15, -59, 15, -29, 'fountain');
  for (const [x, z, k] of [[-18, -26, 0], [18, -26, 1], [-18.5, -62, 1], [18.5, -62, 0], [-20, -55, 0], [20, -54, 1]] as const) {
    prism(P, x, z, 1.7, 1.6, 0, 0.5, 12, 'fountain-stone', { cap: false });
    prism(P, x, z, 1.6, 0.4, 0.5, 0.62, 12, 'moss-ground', {});
    box(solids, x - 1.35, 0, z - 1.35, x + 1.35, 0.5, z + 1.35, 'hidden');
    leafyTree(o, x, z, 9 + k * 2, 3.8, k ? 'leaf-card-gold' : 'leaf-card', 60 + Math.round(x + z), 0.5);
    for (let i = 0; i < 6; i++) tuft(P, x + Math.cos(i) * 1.1, 0.5, z + Math.sin(i) * 1.1, 0.8, 0.5, i % 2 ? 'wildflowers' : 'fern', i);
  }
  for (const [x, z] of [[-8, -27], [8, -27], [-9, -62], [9, -62]]) bench(o, x, z);

  buildSpring(o);
  buildRange(o);

  // --- Things along the street ---
  oldCar(o, 3.4, 43.5, Math.PI + 0.12, 'car', 'car-red', 1);
  oldCar(o, -3.9, 24.5, 0.1, 'car', 'car-white', 2);
  oldCar(o, 3.7, 16, Math.PI, 'bus', 'car-blue', 3);
  oldCar(o, -3.6, -3, -0.35, 'van', 'car-white', 4);
  oldCar(o, 2.6, -11.5, 2.3, 'car', 'car-blue', 5);
  // Traffic light on an arm, rusted; the road sign; street lamps; poles and wires.
  box(solids, 5.9, 0.1, 35.4, 6.1, 6.2, 35.6, 'rust');
  box(decor, 1.6, 5.85, 35.44, 6, 5.95, 35.56, 'rust');
  box(decor, 1.7, 5.1, 35.35, 3.1, 5.6, 35.62, 'black-iron');
  for (let k = 0; k < 3; k++) box(decor, 1.8 + k * 0.42, 5.2, 35.63, 2.12 + k * 0.42, 5.5, 35.65, ['m-green', 'oke-yellow', 'm-red'][k]);
  face(P, flatFrame(4.2, 0, 35.66, 0), [[-1.3, 4.1, 0], [1.3, 4.1, 0], [1.3, 6, 0], [-1.3, 6, 0]], [[0, 0.02], [0.8, 0.02], [0.8, 0.98], [0, 0.98]], 'ivy');
  box(solids, -6.1, 0.1, 27.4, -5.9, 5.8, 27.6, 'metal');
  box(decor, -6.05, 4.2, 27.62, -2.9, 5.8, 27.7, 'sg-road');
  box(decor, -6.05, 5.6, 27.45, -2.9, 5.7, 27.6, 'metal');
  for (const [k, z] of [58, 44, 28.5, 8, -10].entries()) {
    const s = k % 2 ? 1 : -1;
    const x = s * 8.2;
    box(solids, x - 0.15, 0.1, z - 0.15, x + 0.15, 9.4, z + 0.15, 'concrete-old');
    box(decor, x - 0.8, 8.5, z - 0.05, x + 0.8, 8.6, z + 0.05, 'black-iron');
    tuftRing(P, x, 0.13, z, k);
    face(P, flatFrame(x, 0, z + 0.2, 0), [[-0.45, 0.1, 0], [0.45, 0.1, 0], [0.3, 5 + k * 0.5, 0], [-0.3, 5 + k * 0.5, 0]], [[0, 0.99], [0.4, 0.99], [0.4, 0.01], [0, 0.01]], 'ivy');
    // Wires, sagging, to the next pole.
    const next = [58, 44, 28.5, 8, -10][k + 1];
    if (next !== undefined)
      for (const dy of [8.65, 8.3]) {
        const n = 6;
        for (let i = 0; i < n; i++) {
          const at = (t: number): [number, number, number] => [x + (-2 * x) * t, dy - Math.sin(t * Math.PI) * 0.9, z + (next - z) * t];
          const [a, b] = [at(i / n), at((i + 1) / n)];
          for (const h of [0.03, -0.03]) P.push({ mat: 'black-iron', p: [a[0], a[1], a[2], b[0], b[1], b[2], b[0], b[1] + h, b[2], a[0], a[1] + h, a[2]], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
        }
      }
  }
  for (const [x, z] of [[-6.4, 52], [6.4, 24], [-6.4, 10], [6.4, -4]]) {
    box(solids, x - 0.07, 0.1, z - 0.07, x + 0.07, 4.4, z + 0.07, 'black-iron');
    box(decor, x - 0.22, 4.4, z - 0.22, x + 0.22, 4.85, z + 0.22, 'lantern');
    box(decor, x - 0.28, 4.85, z - 0.28, x + 0.28, 4.95, z + 0.28, 'black-iron');
    lights.push({ x, y: 4.2, z, I: 1.4 });
  }
  // Trees that broke through the pavement.
  for (const [x, z, h, r, k] of [[-7.4, 49, 8, 2.8, 0], [7.4, 38.5, 9, 3, 1], [-7.3, 11.5, 9.5, 3.2, 0], [7.2, 27, 7.5, 2.6, 0], [7.3, 1, 9, 3.2, 1], [-7.4, -13, 8.5, 3, 1], [7.4, -14, 7.5, 2.7, 0]] as const) leafyTree(o, x, z, h, r, k ? 'leaf-card-gold' : 'leaf-card', Math.round(x * 13 + z), 0.13);
  for (const [x, z, r] of [[-6.6, 38, 1.1], [6.7, 12, 1], [5.6, -18, 1.4], [-5.8, -17.5, 1.1]] as const) rubble(o, x, z, r, 6, Math.round(z + 200), 0.1);
  // Grass in the cracks, along the kerbs, against the walls.
  const kinds = ['grass-tuft', 'fern', 'wildflowers', 'fern', 'grass-tuft', 'pampas'];
  for (let k = 0; k < 330; k++) {
    const side = rnd(31, k) < 0.5 ? -1 : 1;
    const q = rnd(32, k);
    const x = side * (q < 0.45 ? 5.2 + rnd(33, k) * 0.9 : q < 0.8 ? 8.2 + rnd(33, k) * 0.6 : rnd(33, k) * 5);
    const z = -19 + rnd(34, k) * 82;
    if (Math.abs(x) > 8 && ((x < 0 && ((z > 30 && z < 44) || (z > 17.6 && z < 22.4) || (z > -5 && z < 9))) || (x > 0 && z > 3 && z < 61))) continue;
    if (Math.abs(x) < 4.6 && z > 56) continue;
    const mat = kinds[Math.floor(rnd(35, k) * (q > 0.8 ? 3 : 6))];
    const s = mat === 'pampas' ? 1.5 : mat === 'fern' ? 1 : 0.85;
    tuft(P, x, Math.abs(x) > 5.5 ? 0.12 : 0, z, s * (0.7 + rnd(36, k) * 0.7), s * (0.5 + rnd(37, k) * 0.6), mat, rnd(38, k) * 3, 1.05);
  }
  for (let k = 0; k < 150; k++) {
    const a = rnd(41, k) * Math.PI * 2;
    const r = 14.5 + rnd(42, k) * 11;
    const [x, z] = [Math.max(-23, Math.min(23, Math.cos(a) * r * 1.3)), Math.max(-67, Math.min(-21, SQUARE.z + Math.sin(a) * r * 1.3))];
    if (Math.abs(x) < 5 && z > -32) continue;
    if (Math.abs(z + 44) < 5.5) continue;
    tuft(P, x, 0.02, z, 0.7 + rnd(43, k) * 0.7, 0.4 + rnd(44, k) * 0.6, kinds[Math.floor(rnd(45, k) * 6)], a, 1.05);
  }
  for (let k = 0; k < 60; k++) {
    // Patches of moss over the asphalt.
    const [x, z, r] = [(rnd(51, k) - 0.5) * 11, -18 + rnd(52, k) * 80, 0.7 + rnd(53, k) * 1.5];
    P.push({ mat: 'moss-patch', p: [x - r, 0.016 + (k % 5) * 0.001, z + r, x + r, 0.016 + (k % 5) * 0.001, z + r, x + r, 0.016 + (k % 5) * 0.001, z - r, x - r, 0.016 + (k % 5) * 0.001, z - r], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }

  // --- Beyond: more of the town, out of reach ---
  for (const [x0, z0, x1, z1, h, side] of [
    [-74, -64, -60, -44, 28, 'e'], [-72, -40, -60, -22, 19, 'e'], [56, -66, 70, -46, 24, 'w'], [56, -42, 72, -24, 32, 'w'],
    [-52, -14, -40, 8, 26, 'e'], [28, -8, 42, 12, 32, 'w'], [28, 18, 40, 36, 24, 'w'], [-40, 34, -25, 52, 28, 'e'],
    [-46, -88, -28, -66, 30, 's'], [28, -90, 46, -66, 27, 's'], [-8, 74, 12, 88, 26, 'n'],
  ] as Array<[number, number, number, number, number, Side]>)
    oldBuilding(o, x0, z0, x1, z1, 0, h, h % 2 ? 'facade-cream' : 'facade-grey', 500 + x0, { sides: [side, side === 's' ? 'e' : 's'], ivy: 0.6 });
  leaningTower(P, -14, -118, 78);
  // Nobody walks (or is thrown) out of town.
  const T = TOWN;
  for (const [a, b, c, d] of [[T.x0 - 1, T.z0 - 1, T.x0, T.z1 + 2], [T.x1, T.z0 - 1, T.x1 + 1, T.z1 + 2], [T.x0, T.z0 - 1, T.x1, T.z0], [T.x0, T.z1, T.x1, T.z1 + 1]]) box(solids, a, 0, b, c, 40, d, 'invisible');
  return o;
}

function tuftRing(P: Poly[], x: number, y: number, z: number, k: number): void {
  for (let i = 0; i < 4; i++) tuft(P, x + Math.cos(i * 1.6 + k) * 0.35, y, z + Math.sin(i * 1.6 + k) * 0.35, 0.8, 0.55, i % 2 ? 'fern' : 'grass-tuft', i);
}

function bench(o: Out, x: number, z: number): void {
  box(o.solids, x - 0.9, 0.4, z - 0.24, x + 0.9, 0.47, z + 0.24, 'old-boards');
  for (const s of [-0.7, 0.7]) box(o.solids, x + s - 0.06, 0, z - 0.2, x + s + 0.06, 0.4, z + 0.2, 'concrete-old');
}

/** A tower that leans far over, behind the roofs. */
function leaningTower(P: Poly[], x: number, z: number, h: number): void {
  const w = 7;
  const lean = 21;
  const c: Array<[number, number]> = [[-w, w], [w, w], [w, -w], [-w, -w]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [c[i], c[(i + 1) % 4]];
    P.push({ mat: 'facade-grey', p: [x + a[0], 0, z + a[1], x + b[0], 0, z + b[1], x + b[0] + lean, h, z + b[1], x + a[0] + lean, h, z + a[1]], uv: [0, 0, w * 2, 0, w * 2, h, 0, h], shade: 0.95 });
  }
  P.push({ mat: 'concrete-old', p: [x - w + lean, h, z + w, x + w + lean, h, z + w, x + w + lean, h, z - w, x - w + lean, h, z - w], uv: [0, 0, 14, 0, 14, 14, 0, 14] });
  const F: Frame = (u, y, d) => [x + u + (lean * y) / h, y, z + w - d];
  ivy(P, F, -w, w, 6, h, 777, 0.8, false);
}

/** Back and side walls, floor and ceiling of a ground-floor room (its street side is left open). */
function room(o: Out, x0: number, z0: number, x1: number, z1: number, h: number, wall: string, floor: string): void {
  const west = x0 < 0;
  box(o.decor, x0, 0, z0, x1, 0.03, z1, floor);
  box(o.solids, x0 - 0.4, h, z0 - 0.4, x1, h + 0.2, z1 + 0.4, wall);
  box(o.solids, west ? x0 - 0.4 : x1, 0, z0 - 0.4, west ? x0 : x1 + 0.4, h, z1 + 0.4, wall);
  box(o.solids, x0, 0, z0 - 0.4, x1, h, z0, wall);
  box(o.solids, x0, 0, z1, x1, h, z1 + 0.4, wall);
}

/** A street wall at x with openings (z ranges); lintels above 3 m. */
function opening(o: Out, side: 'e' | 'w', x: number, z0: number, z1: number, y0: number, y1: number, gaps: Array<[number, number]>, mat: string, head = 3): void {
  const t = side === 'e' ? -0.3 : 0.3;
  let z = z0;
  for (const [a, b] of [...gaps, [z1, z1] as [number, number]]) {
    if (a > z) box(o.solids, x, y0, z, x + t, y1, a, mat);
    if (b > a) box(o.solids, x, head, a, x + t, y1, b, mat);
    z = b;
  }
}

/** The ruin of the department store, your room at its front corner. */
function buildStore(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  const [X0, X1, Z0, Z1] = [-37, -9, -20, 26.6];
  const H = 4.4;
  // Ground floor walls.
  box(solids, X0 - 0.4, 0, Z0, X0, H, Z1, 'concrete-old');
  box(solids, X0, 0, Z0, X1, H, Z0 + 0.4, 'concrete-old');
  box(solids, X0, 0, Z1 - 0.4, X1, H, Z1 + 1.4, 'concrete-old');
  opening(o, 'e', X1, Z0, Z1, 0, H, [[-4, 8], [19.1, 20.5]], 'store-tile', 3.4);
  box(solids, X1 - 0.3, 2.3, 19.1, X1, 3.4, 20.5, 'store-tile');
  // Shop windows, blind with ivy.
  for (const [a, b] of [[-18.5, -12], [-11, -5], [9, 14.8]]) {
    box(decor, X1, 0.6, a, X1 + 0.03, 2.9, b, 'car-glass');
    for (let z = a; z <= b + 0.01; z += (b - a) / 3) box(decor, X1, 0.5, z - 0.05, X1 + 0.07, 3, z + 0.05, 'bronze');
  }
  // Upper floors around a hall open to the sky.
  const [hx0, hx1, hz0, hz1] = [-30, -18, -9, 7];
  const T = 19.2;
  const up = (x0: number, z0: number, x1: number, z1: number, h: number) => box(solids, x0, H, z0, x1, h, z1, 'store-tile');
  up(hx1, Z0, X1, Z1 + 1.4, T);
  up(X0 - 0.4, Z0, hx0, Z1 + 1.4, T - 3);
  up(hx0, Z0, hx1, hz0, T - 5);
  up(hx0, hz1, hx1, Z1 + 1.4, T);
  box(solids, hx1 - 0.15, T, Z0 - 0.15, X1 + 0.15, T + 0.7, Z1 + 1.55, 'concrete-old');
  const [E, w] = sideFrame(X0, Z0, X1, Z1 + 1.4, 'e');
  // The front: rows of tall windows, cornices, the name, ivy pouring down.
  for (let f = 0; f < 4; f++) {
    const y = H + 0.9 + f * 3.6;
    for (let u = -w + 1.2; u + 2.4 < w; u += 3.35) {
      if (hash01(88, f, Math.round(u * 10)) < 0.1) continue;
      wallQuad(P, E, u, y, u + 2.3, y + 2.2, -0.03, 'car-glass', 0.8);
      block(P, E, u - 0.12, y - 0.16, -0.16, u + 2.42, y, 0, 'concrete-old', { sides: true });
      wallQuad(P, E, u + 1.1, y, u + 1.2, y + 2.2, -0.05, 'bronze');
    }
    block(P, E, -w, y - 0.75, -0.3, w, y - 0.5, 0, 'concrete-old', { under: true });
  }
  ivy(P, E, -w, w, H, T + 0.6, 120, 0.85, false);
  ivy(P, E, -w, w, H + 6, T + 0.6, 121, 0.7, false);
  ivy(P, E, 5, 13.5, 0, 6, 122, 0.8);
  box(decor, X1, H - 0.9, -3.6, X1 + 0.16, H + 0.7, 7.6, 'sg-store');
  sign(o, X1, 8, -13, X1 + 1.5, 17, -12.75, 'sg-store-v');
  const [N, wn] = sideFrame(X0, Z0, X1, Z1, 'n');
  ivy(P, N, -wn, wn, 0, T, 123, 0.85);
  // The hall.
  box(decor, X0, 0, Z0, X1, 0.03, 15.6, 'store-floor');
  box(decor, hx0 + 0.6, 0.02, hz0 + 0.6, hx1 - 0.6, 0.06, hz1 - 0.6, 'moss-ground');
  for (const x of [-31, -24, -17, -12]) for (const z of [-14, 11]) box(solids, x - 0.35, 0, z - 0.35, x + 0.35, H, z + 0.35, 'store-tile');
  for (const [x, z] of [[-31, -2], [-17, -6.5], [-17, 9]]) box(solids, x - 0.35, 0, z - 0.35, x + 0.35, H, z + 0.35, 'store-tile');
  // Ivy down the inner walls of the hall.
  for (const [a, b, c, d, s] of [[hx0, hz0 - 1, hx1, hz0, 's'], [hx0, hz1, hx1, hz1 + 1, 'n'], [hx0 - 1, hz0, hx0, hz1, 'e'], [hx1, hz0, hx1 + 1, hz1, 'w']] as Array<[number, number, number, number, Side]>) {
    const [F, q] = sideFrame(a, b, c, d, s);
    ivy(P, F, -q, q, H - 1.6, 14, 130 + a, 0.8, false);
  }
  leafyTree(o, -24, -1.5, 13, 4.6, 'leaf-card', 71);
  for (let k = 0; k < 40; k++) tuft(P, hx0 + 0.8 + hash01(9, k) * 10.4, 0.05, hz0 + 0.8 + hash01(10, k) * 14.4, 1, 0.75, ['fern', 'wildflowers', 'grass-tuft', 'fern'][k % 4], k);
  // Counters, a stopped escalator, a heap where the ceiling fell.
  for (const [x, z, a, b] of [[-14, -10.5, 1.8, 0.45], [-14, 12.6, 2.2, 0.45], [-33.6, 4, 0.45, 2.4], [-33.6, -9, 0.45, 2.4], [-24, -17, 3, 0.45]]) {
    box(solids, x - a, 0, z - b, x + a, 0.95, z + b, 'wood-dark');
    box(decor, x - a - 0.05, 0.95, z - b - 0.05, x + a + 0.05, 1, z + b + 0.05, 'glass');
  }
  for (let i = 0; i < 12; i++) box(solids, -23 + i * 0.36, 0, 12.2, -22.64 + i * 0.36, Math.min(H, 0.32 * (i + 1)), 14, i % 2 ? 'metal' : 'black-iron');
  rubble(o, -29, 10, 1.6, 9, 77);
  for (const [x, z] of [[-13, 2], [-13, -15], [-33, -14], [-33, 12], [-24, 13]]) lights.push({ x, y: 3.6, z, I: 1.5 });
  o.zones.push({ kind: 'piece', name: 'store', x0: -36, z0: -19, x1: -9.6, z1: 15 });

  // --- Your room ---
  const [rx0, rz0, rz1] = [-18.6, 16, 26.2];
  box(solids, rx0 - 0.4, 0, rz0 - 0.4, rx0, H, rz1, 'my-wall');
  box(solids, rx0, 0, rz0 - 0.4, X1 - 0.3, H, rz0, 'my-wall');
  box(solids, X0, 0, 15.6, rx0 - 0.4, H, Z1, 'concrete-old'); // (nothing behind it)
  box(solids, rx0, 3.2, rz0, X1 - 0.3, H, rz1, 'my-wall');
  box(decor, rx0, 0, rz0, X1, 0.04, rz1, 'my-floor');
  for (const [a, b, c, d] of [[rx0, rz1 - 0.02, X1 - 0.3, rz1], [X1 - 0.34, 20.5, X1 - 0.3, rz1], [X1 - 0.34, rz0, X1 - 0.3, 19.1]]) box(decor, a, 0, b, c, 3.2, d, 'my-wall');
  box(decor, rx0, 0.04, rz0, rx0 + 0.03, 0.18, rz1, 'wood-dark');
  sign(o, X1 + 0.02, 2.35, 18.9, X1 + 0.1, 2.85, 20.7, 'sg-myroom');
  // Bed by the back wall.
  box(solids, rx0 + 0.1, 0, 23.2, rx0 + 2.3, 0.42, 24.7, 'wood-dark');
  box(solids, rx0 + 0.15, 0.42, 23.25, rx0 + 2.25, 0.62, 24.65, 'canvas');
  box(decor, rx0 + 0.8, 0.6, 23.2, rx0 + 2.3, 0.68, 24.7, 'my-quilt');
  box(decor, rx0 + 0.2, 0.62, 23.6, rx0 + 0.65, 0.76, 24.3, 'canvas');
  box(solids, rx0, 0, 23.1, rx0 + 0.1, 1.1, 24.8, 'wood-dark');
  o.props.push({ uid: 'bed', kind: 'spot', x: rx0 + 1.3, y: -0.35, z: 23.6, rotY: Math.PI });
  // The weapon vault: a steel cabinet with a rack beside it.
  box(solids, -15.4, 0, rz0, -12.4, 2.3, rz0 + 0.7, 'vault-steel');
  box(decor, -13.93, 0.1, rz0 + 0.7, -13.87, 2.2, rz0 + 0.72, 'black-iron');
  box(decor, -14.2, 1, rz0 + 0.7, -14.05, 1.3, rz0 + 0.76, 'bronze');
  box(decor, -13.75, 1, rz0 + 0.7, -13.6, 1.3, rz0 + 0.76, 'bronze');
  box(decor, -15.4, 2.02, rz0 + 0.7, -12.4, 2.12, rz0 + 0.72, 'hazard');
  o.props.push({ uid: 'vault', kind: 'spot', x: -13.9, y: 0, z: rz0 + 0.72, rotY: 0 });
  // A desk with a lamp, a shelf of books, a rug, a round window seat with plants.
  box(solids, -11.4, 0.72, 24.9, -9.7, 0.78, 26, 'old-boards');
  for (const x of [-11.3, -9.8]) box(solids, x - 0.05, 0, 25, x + 0.05, 0.72, 25.9, 'old-boards');
  box(decor, -10, 0.78, 25.5, -9.8, 1.15, 25.7, 'lantern');
  box(decor, -11, 0.78, 25.3, -10.5, 0.82, 25.7, 'pages');
  box(solids, rx0 + 0.02, 0, 17, rx0 + 0.45, 2, 20.6, 'shelf');
  box(decor, rx0 + 0.45, 0.3, 17.1, rx0 + 0.47, 1.8, 20.5, 'book-wall');
  box(decor, -16.2, 0.04, 19, -12.2, 0.06, 22, 'red-carpet');
  box(solids, -15, 0.4, 20, -13.6, 0.46, 21, 'old-boards');
  for (const [x, z] of [[-10, 17], [-9.9, 22.4], [-17.9, 22]]) {
    prism(P, x, z, 0.16, 0.22, 0.04, 0.4, 8, 'brick');
    tuft(P, x, 0.38, z, 0.9, 1, 'fern', x);
  }
  lights.push({ x: -14, y: 2.7, z: 21, I: 3 }, { x: -10.4, y: 1.6, z: 25, I: 1.2 });
  box(decor, -14.25, 2.75, 20.75, -13.75, 3.05, 21.25, 'lantern');
  o.zones.push({ kind: 'piece', name: 'myroom', x0: rx0, z0: rz0, x1: X1 - 0.3, z1: rz1 });
}

/** The apartment block: open galleries facing the street, one door per level, stairs at the south end. */
function buildApartment(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  const { floors, per, gap, x, z0, rise, walk } = APT;
  const z1 = z0 + per * gap; // 28.8
  const g0 = x - walk; // outer edge of the galleries
  const top = floors * rise;
  box(solids, x, 0, z0 - 2.4, x + 9.6, top + 0.8, 40.4, 'apt-wall');
  // The south end behind the stairs, the north wing wall.
  box(solids, g0, 0, z0 - 2.4, x, top + 0.8, z0, 'apt-wall');
  box(solids, g0 - 0.2, top, z0 - 2.4, x + 9.6, top + 0.8, 36.2, 'concrete-old');
  const lane = 1.35;
  const sz = z1 + 1.5; // the stairs run south from here
  const steps = 8;
  const run = 0.32;
  const half = sz + steps * run; // the half landing
  const sx0 = g0 - lane - 0.1;
  for (let f = 0; f < floors; f++) {
    const y = f * rise;
    if (f > 0) box(solids, g0, y - 0.2, z0, x, y, z1, 'concrete-old');
    // Landing across both flights.
    if (f > 0) box(solids, sx0, y - 0.2, z1, x, y, sz, 'concrete-old');
    // Parapet of the gallery, with a railing above; the way out of the ground floor stays open.
    if (f > 0) {
      box(solids, g0 - 0.12, y - 0.2, z0, g0, y + 0.55, z1, 'concrete-old');
      box(solids, g0 - 0.1, y + 0.55, z0, g0 - 0.02, y + 1.1, z1, 'hidden');
      const F = flatFrame(g0 - 0.06, 0, (z0 + z1) / 2, -Math.PI / 2);
      wallQuad(P, F, -(z1 - z0) / 2, y + 0.55, (z1 - z0) / 2, y + 1.12, 0, 'railing');
      for (let k = 0; k < 9; k++) {
        const q = hash01(140, f, k);
        const u = -(z1 - z0) / 2 + k * 2.5;
        const h = 0.6 + q * 2;
        if (q < 0.62) face(P, F, [[u, y + 0.6 - h, -0.1], [u + 2.6, y + 0.6 - h, -0.1], [u + 2.6, y + 1.1, -0.1], [u, y + 1.1, -0.1]], [[u / 3.2, 0.01], [(u + 2.6) / 3.2, 0.01], [(u + 2.6) / 3.2, 0.99], [u / 3.2, 0.99]], 'ivy', 1.05);
      }
      // Rail around the landing's open west side.
      box(solids, sx0 - 0.1, y - 0.2, z1, sx0, y + 1.05, sz, 'concrete-old');
      box(solids, sx0, y - 0.2, z1 - 0.1, g0, y + 1.05, z1, 'concrete-old');
    }
    if (f < floors - 1) {
      // Up along the wall side, back along the street side.
      for (let i = 0; i < steps; i++) {
        const a = y + ((i + 1) * rise) / 2 / steps;
        const b = y + rise / 2 + ((i + 1) * rise) / 2 / steps;
        box(solids, g0 + 0.05, a - 0.24, sz + i * run, x, a, sz + (i + 1) * run, 'concrete-old');
        box(solids, sx0, b - 0.24, half - (i + 1) * run, g0 - 0.05, b, half - i * run, 'concrete-old');
      }
      box(solids, sx0, y + rise / 2 - 0.2, half, x, y + rise / 2, half + 1.5, 'concrete-old');
      box(solids, sx0 - 0.1, y + rise / 2 - 0.2, sz, sx0, y + rise + 0.95, half + 1.5, 'concrete-old');
      box(solids, sx0, y + rise / 2 - 0.2, half + 1.5, x, y + rise + 0.95, half + 1.6, 'concrete-old');
      // The wall between the flights.
      box(solids, g0 - 0.05, y + 0.0, sz, g0 + 0.05, y + rise - 0.2, half, 'apt-wall');
    } else {
      box(solids, g0 - 0.05, y, sz, x, y + 1.05, sz + 0.1, 'concrete-old');
    }
    for (let k = 0; k < per; k++) {
      const n = f * per + k;
      const z = z1 - (k + 0.5) * gap;
      if (n < APT_LEVELS.length) o.props.push({ uid: 'apt:' + APT_LEVELS[n], kind: 'apt-door', x: x - 0.02, y, z, rotY: -Math.PI / 2, color: [0x3f6b62, 0x7a4a3a, 0x4a5a7a, 0x7a6a3a, 0x5a4a6a][f] });
      box(decor, x - 0.03, y + 1.1, z + 0.85, x, y + 2, z + 1.5, 'car-glass');
      box(decor, x - 0.07, y + 1.02, z + 0.8, x, y + 1.1, z + 1.55, 'concrete-old');
      if (hash01(150, n) < 0.35) {
        prism(P, x - 0.35, z + 1.2, 0.13, 0.17, y, y + 0.3, 7, 'brick');
        tuft(P, x - 0.35, y + 0.28, z + 1.2, 0.6, 0.6, n % 2 ? 'wildflowers' : 'fern', n);
      }
    }
    for (const z of [z0 + 4, z0 + 11, z0 + 18]) {
      box(decor, x - 1, y + rise - 0.3, z - 0.3, x - 0.8, y + rise - 0.21, z + 0.3, 'glow');
      lights.push({ x: x - 0.9, y: y + rise - 0.6, z, I: 0.9 });
    }
  }
  const roofZ = half + 1.6;
  box(solids, x - 0.02, 0, roofZ, x, top + 0.8, 36.2, 'apt-wall');
  box(solids, sx0 - 0.1, 0, roofZ, x, top + 0.8, 40.4, 'apt-wall');
  box(solids, sx0 - 0.1, top - 0.2, z1, x, top, roofZ, 'concrete-old');
  const [F] = sideFrame(sx0 - 0.1, roofZ, x, 40.4, 'w');
  const wF = (40.4 - roofZ) / 2;
  ivy(P, F, -wF, wF, 0, top + 1, 151, 1);
  box(decor, sx0 - 0.16, 5.4, roofZ + 0.5, sx0 - 0.1, 11.4, roofZ + 1.9, 'sg-apt');
  const [G] = sideFrame(g0, z0 - 2.4, x, z0, 'w');
  ivy(P, G, -1.2, 1.2, 0, top + 1, 152, 1);
  ivy(P, flatFrame(g0 - 0.25, 0, (z0 + 36) / 2, -Math.PI / 2), -(36 - z0) / 2, (36 - z0) / 2, top - 2, top + 0.9, 153, 0.7, false);
  // The front garden: a path to the galleries, hedges either side of it.
  box(decor, 9, 0, z0 - 2.4, g0, 0.03, 40.4, 'moss-ground');
  box(decor, 9, 0, 19, g0, 0.05, 22, 'old-paving');
  box(decor, g0, 0, z0, x, 0.04, sz + 0.2, 'floor-old');
  for (const [a, b] of [[z0 - 2.2, 17.5], [23.5, 28]]) {
    box(solids, 9, 0, a, 9.5, 0.8, b, 'brick');
    for (let z = a + 0.4; z < b; z += 0.8) tuft(P, 9.25, 0.75, z, 1.1, 0.7, hash01(154, Math.round(z * 10)) < 0.3 ? 'wildflowers' : 'fern', z, 1.05);
  }
  for (let k = 0; k < 26; k++) tuft(P, 9.8 + hash01(155, k) * 2.6, 0.02, z0 - 2 + hash01(156, k) * 14, 0.8, 0.5, ['wildflowers', 'grass-tuft', 'fern'][k % 3], k, 1.05);
  sign(o, 8.9, 1, 17.7, 8.98, 2, 18.9, 'sg-apt-plate');
  box(solids, 8.9, 0, 17.6, 9.1, 2.1, 17.7, 'black-iron');
  o.zones.push({ kind: 'piece', name: 'apartment', x0: g0 - 2, z0, x1: x, z1: roofZ });
}

/** The seven doors around the fountain, each in a stone frame; the south side is the way in. */
function buildBossRing(o: Out): void {
  const P = o.polys;
  BOSS_IDS.forEach((id, k) => {
    const a = ((k + 1) * Math.PI) / 4; // from the south, going round
    const x = SQUARE.x + Math.sin(a) * SQUARE.ring;
    const z = SQUARE.z + Math.cos(a) * SQUARE.ring;
    const rot = a + Math.PI; // facing the fountain
    const F = flatFrame(x, 0, z, rot);
    for (const s of [-1, 1]) block(P, F, s * 1.05 - 0.3, 0, -0.25, s * 1.05 + 0.3, 3, 0.45, 'fountain-stone', { sides: true, back: true });
    block(P, F, -1.55, 3, -0.35, 1.55, 3.6, 0.55, 'fountain-stone', { sides: true, back: true, under: true });
    block(P, F, -0.75, 0, 0.1, 0.75, 3, 0.4, 'fountain-stone', { back: true });
    // Two broad steps.
    block(P, F, -1.6, 0, -1.3, 1.6, 0.12, -0.25, 'fountain-stone', { sides: true });
    ivy(P, flatFrame(x + Math.sin(rot) * 0.35, 0, z + Math.cos(rot) * 0.35, rot), -1.5, -0.95, 0.2, 3.1, 810 + k, 1);
    ivy(P, flatFrame(x - Math.sin(rot) * 0.5, 0, z - Math.cos(rot) * 0.5, rot + Math.PI), -1.4, 1.4, 0, 3.6, 830 + k, 0.8);
    for (const s of [-1, 0, 1]) {
      const [px, , pz] = F(s * 0.95, 0, 0.1);
      box(o.solids, px - 0.3, 0, pz - 0.3, px + 0.3, 3.4, pz + 0.3, 'hidden');
    }
    const [dx, , dz] = F(0, 0, 0.05);
    o.props.push({ uid: 'boss:' + id, kind: 'boss-door', x: dx, y: 0.02, z: dz, rotY: rot });
    o.lights.push({ x: x + Math.sin(rot) * 1.6, y: 2.4, z: z + Math.cos(rot) * 1.6, I: 0.7 });
  });
}

/** The open-air bath: two pools among rocks, a wash place, a rest hut. */
function buildSpring(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  // Bamboo fence.
  for (const [a, b, c, d] of [[24.3, -62, 52, -61.7], [51.7, -62, 52, -28], [38, -28.3, 52, -28]]) {
    box(solids, a, 0, b, c, 2.8, d, 'bamboo');
    box(decor, a - 0.05, 2.8, b - 0.05, c + 0.05, 2.9, d + 0.05, 'wood-dark');
  }
  for (const [k, s] of SPRINGS.entries()) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      P.push({ mat: s.water, p: [s.x, 0.4, s.z, s.x + Math.cos(b) * s.rx, 0.4, s.z + Math.sin(b) * s.rz, s.x + Math.cos(a) * s.rx, 0.4, s.z + Math.sin(a) * s.rz], uv: [0, 0, 1, 0, 1, 1] });
    }
    o.zones.push({ kind: 'water', x0: s.x - s.rx * 0.86, z0: s.z - s.rz * 0.8, x1: s.x + s.rx * 0.86, z1: s.z + s.rz * 0.8 });
    const m = Math.round((Math.PI * (s.rx + s.rz)) / 0.95);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const q = 0.42 + hash01(600 + k, i) * 0.4;
      // Low stepping stones where you walk in (west), boulders elsewhere.
      const way = Math.abs(Math.abs(a - Math.PI)) < 0.5;
      const h = way ? 0.3 : hash01(601 + k, i) < 0.3 ? 0.9 + hash01(602, i) * 0.8 : 0.5 + hash01(603, i) * 0.25;
      const [x, z] = [s.x + Math.cos(a) * (s.rx + 0.1), s.z + Math.sin(a) * (s.rz + 0.1)];
      const mat = hash01(604 + k, i) < 0.25 ? 'onsen-rock-red' : 'onsen-rock';
      prism(P, x, z, q * 1.25, q * 0.8, 0, h, 6, mat, { turn: i, dx: (hash01(605, i) - 0.5) * 0.2 });
      box(solids, x - q * 0.8, 0, z - q * 0.8, x + q * 0.8, h, z + q * 0.8, 'hidden');
      if (i % 4 === 1 && !way) tuft(P, x + Math.cos(a) * 0.7, 0.02, z + Math.sin(a) * 0.7, 1, 0.8, 'fern', i);
    }
  }
  // Water runs in from a bamboo spout.
  box(solids, 44.6, 0, -52.4, 45.4, 1.3, -51.6, 'onsen-rock');
  box(decor, 43.2, 1.25, -52.07, 44.9, 1.37, -51.93, 'bamboo');
  box(decor, 43.2, 0.4, -52.05, 43.26, 1.27, -51.95, 'falling-water');
  // The rest hut: a roof on posts, benches, baskets.
  for (const [x, z] of [[27, -60.6], [33.4, -60.6], [27, -56.6], [33.4, -56.6]]) box(solids, x - 0.1, 0, z - 0.1, x + 0.1, 2.8, z + 0.1, 'cedar-dark');
  box(decor, 26.6, 0, -61, 33.8, 0.12, -56.2, 'cedar');
  box(solids, 26.6, 0.4, -61, 33.8, 0.48, -60.2, 'cedar');
  for (const e of [-1, 1]) {
    const F = flatFrame(30.2, 0, -58.6, e > 0 ? 0 : Math.PI);
    face(P, F, [[-4.1, 2.7, -3], [4.1, 2.7, -3], [4.1, 4.2, 0], [-4.1, 4.2, 0]], [[0, 0], [8.2, 0], [8.2, 3.4], [0, 3.4]], 'old-boards');
    face(P, F, [[-4.1, 4.15, 0], [4.1, 4.15, 0], [4.1, 2.65, -3], [-4.1, 2.65, -3]], [[0, 0], [8.2, 0], [8.2, 3.4], [0, 3.4]], 'cedar-dark', 0.6);
  }
  for (let k = 0; k < 5; k++) box(solids, 27.6 + k * 1.2, 0.48, -60.95, 28.3 + k * 1.2, 0.8, -60.45, k % 2 ? 'oke-yellow' : 'cedar');
  for (const [x, z] of [[30, -57], [26, -39], [36, -43.5], [47, -45], [46, -33]]) {
    // Stone lanterns.
    prism(P, x, z, 0.3, 0.22, 0, 0.2, 6, 'fountain-stone');
    prism(P, x, z, 0.12, 0.12, 0.2, 0.95, 6, 'fountain-stone');
    prism(P, x, z, 0.26, 0.26, 0.95, 1.3, 6, 'lantern');
    prism(P, x, z, 0.46, 0.06, 1.3, 1.62, 6, 'fountain-stone');
    box(solids, x - 0.2, 0, z - 0.2, x + 0.2, 1.5, z + 0.2, 'hidden');
    lights.push({ x, y: 1.3, z, I: 1 });
  }
  leafyTree(o, 48, -57, 8, 3.4, 'leaf-card-gold', 91);
  leafyTree(o, 49, -41, 9, 3.6, 'leaf-card', 92);
  leafyTree(o, 27.5, -33, 7, 2.8, 'leaf-card-gold', 93);
  // Stepping stones from the square.
  for (let k = 0; k < 9; k++) prism(P, 25 + k * 0.95, -44.5 - (k > 4 ? (k - 4) * 0.9 : 0) + (k % 2) * 0.3, 0.42, 0.4, 0, 0.07, 7, 'fountain-stone', { turn: k });
  for (let k = 0; k < 70; k++) {
    const [x, z] = [25 + hash01(610, k) * 26, -61 + hash01(611, k) * 32];
    if (SPRINGS.some((s) => ((x - s.x) / (s.rx + 1)) ** 2 + ((z - s.z) / (s.rz + 1)) ** 2 < 1) || (z < -55.5 && x < 34.5) || (x < 34 && Math.abs(z + 45.5) < 3)) continue;
    tuft(P, x, 0.02, z, 0.8 + hash01(612, k) * 0.7, 0.5 + hash01(613, k) * 0.6, ['fern', 'grass-tuft', 'wildflowers', 'pampas'][k % 4], k, 1.05);
  }
  o.zones.push({ kind: 'piece', name: 'spring', x0: 24.6, z0: -61, x1: 51, z1: -29 });
}

/** The shooting range: a firing line, lanes with rails for the targets, sandbags and a backstop. */
function buildRange(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  const R = RANGE;
  for (const [a, b, c, d] of [[R.x0, R.z0 - 0.4, R.x1, R.z0], [R.x0, R.z1, R.x1, R.z1 + 0.4], [R.x0, R.z0, R.x0 + 0.5, R.z1]]) box(solids, a, 0, b, c, 5, d, 'concrete-old');
  const [B, w] = sideFrame(R.x0, R.z0, R.x0 + 0.5, R.z1, 'e');
  ivy(P, B, -w, w, 1.4, 5.3, 200, 0.7, false);
  ivy(P, flatFrame(-40, 0, R.z0, 0), -16, 16, 0, 5.3, 201, 0.6);
  ivy(P, flatFrame(-40, 0, R.z1, Math.PI), -16, 16, 0, 5.3, 202, 0.6);
  // Sandbags along the backstop.
  for (let i = 0; i < 4; i++) for (let z = R.z0 + 0.4 + (i % 2) * 0.4; z < R.z1 - 0.8; z += 0.82) box(decor, R.x0 + 0.5, i * 0.32, z, R.x0 + 1.15 - i * 0.1, i * 0.32 + 0.3, z + 0.78, 'sandbag');
  box(solids, R.x0 + 0.5, 0, R.z0, R.x0 + 1.1, 1.28, R.z1, 'hidden');
  // Counters on the firing line; ways through on both ends.
  for (let z = R.z0 + 3; z < R.z1 - 4; z += 4.6) {
    box(solids, R.line - 0.35, 0.92, z, R.line + 0.35, 1, z + 3.6, 'old-boards');
    for (const q of [z + 0.1, z + 3.4]) box(solids, R.line - 0.3, 0, q, R.line + 0.3, 0.92, q + 0.1, 'old-boards');
    box(decor, R.line - 0.1, 1, z + 0.5, R.line + 0.15, 1.16, z + 0.85, 'crate');
  }
  // A light roof over the shooters.
  for (let z = R.z0 + 0.8; z < R.z1; z += 7) for (const x of [R.line - 0.6, -26]) box(solids, x - 0.07, 0, z - 0.07, x + 0.07, 3.2, z + 0.07, 'rust');
  box(decor, R.line - 1.1, 3.2, R.z0 + 0.3, -25.4, 3.3, R.z1 - 0.3, 'corrugated');
  for (const z of [-56, -45, -34]) lights.push({ x: -29, y: 2.8, z, I: 1.5 }), box(decor, -29.4, 3.05, z - 0.5, -28.6, 3.15, z + 0.5, 'glow');
  // Distance boards.
  for (const [k, x] of [-38.6, -45.6, -52.4].entries()) for (const z of [R.z0 + 0.1, R.z1 - 0.14]) box(decor, x - 0.7, 2.2, z, x + 0.7, 2.9, z + 0.04, ['sg-8m', 'sg-15m', 'sg-22m'][k]);
  for (const b of BOTS) {
    box(decor, b.x - 0.06, 0.03, b.z - b.slide - 0.5, b.x + 0.06, 0.09, b.z + b.slide + 0.5, 'rust');
    if (b.slide) for (const s of [-1, 1]) box(decor, b.x - 0.15, 0.02, b.z + s * (b.slide + 0.5) - 0.06, b.x + 0.15, 0.3, b.z + s * (b.slide + 0.5) + 0.06, 'rust');
  }
  // The start panel for the timed round.
  box(solids, -27.9, 0, -38.2, -27.5, 1.35, -37.4, 'vault-steel');
  box(decor, -27.5, 0.85, -38.05, -27.47, 1.25, -37.55, 'sg-start');
  o.props.push({ uid: 'range', kind: 'spot', x: -27.4, y: -0.05, z: -37.8, rotY: Math.PI / 2 });
  for (const [x, z] of [[-34.6, -47.5], [-42, -57], [-42, -33]]) rubble(o, x, z, 0.9, 5, Math.round(x));
  for (let k = 0; k < 46; k++) {
    const [x, z] = [R.x0 + 2 + hash01(620, k) * 22, R.z0 + 1 + hash01(621, k) * 28];
    if (BOTS.some((b) => Math.abs(b.x - x) < 1.4 && Math.abs(b.z - z) < b.slide + 1.4)) continue;
    tuft(P, x, 0.02, z, 0.7, 0.35 + hash01(622, k) * 0.2, ['grass-tuft', 'wildflowers', 'fern'][k % 3], k, 1.05);
  }
  o.zones.push({ kind: 'piece', name: 'range', x0: R.x0 + 1, z0: R.z0, x1: R.x1 - 0.6, z1: R.z1 });
}

// --- Cutting it into chunks -----------------------------------------------------

let layout: Out | null = null;
type Cells = Map<string, { solids: Box[]; decor: Box[]; polys: Poly[]; props: Prop[]; zones: Zone[] }>;
let cells: Cells | null = null;

/** The whole town in world coordinates. */
export function townLayout(): Out {
  if (!layout) {
    layout = build();
    occluders.length = 0;
    for (const b of layout.solids) if (b.maxY > 3 && b.mat !== 'invisible' && b.mat !== 'hidden' && (b.maxX - b.minX) * (b.maxZ - b.minZ) > 6) occluders.push([b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ]);
  }
  return layout;
}

function cellsOf(): Cells {
  if (cells) return cells;
  const m: Cells = new Map();
  const cell = (cx: number, cz: number) => {
    const k = cx + ',' + cz;
    let c = m.get(k);
    if (!c) m.set(k, (c = { solids: [], decor: [], polys: [], props: [], zones: [] }));
    return c;
  };
  const L = townLayout();
  const spread = (x0: number, z0: number, x1: number, z1: number, f: (cx: number, cz: number, a: number, b: number, c: number, d: number) => void) => {
    for (let cx = Math.floor(x0 / S); cx * S < x1; cx++)
      for (let cz = Math.floor(z0 / S); cz * S < z1; cz++) {
        const [a, b] = [Math.max(x0, cx * S), Math.max(z0, cz * S)];
        const [c, d] = [Math.min(x1, (cx + 1) * S), Math.min(z1, (cz + 1) * S)];
        if (c - a > 1e-6 && d - b > 1e-6) f(cx, cz, a - cx * S, b - cz * S, c - cx * S, d - cz * S);
      }
  };
  for (const list of ['solids', 'decor'] as const)
    for (const b of L[list]) {
      // (A picture must not be cut in two: it goes whole into the cell its middle is in.)
      if (b.mat.startsWith('sg-')) {
        const [cx, cz] = [Math.floor((b.minX + b.maxX) / 2 / S), Math.floor((b.minZ + b.maxZ) / 2 / S)];
        cell(cx, cz)[list].push({ ...b, minX: b.minX - cx * S, maxX: b.maxX - cx * S, minZ: b.minZ - cz * S, maxZ: b.maxZ - cz * S });
      } else spread(b.minX, b.minZ, b.maxX, b.maxZ, (cx, cz, minX, minZ, maxX, maxZ) => cell(cx, cz)[list].push({ ...b, minX, minZ, maxX, maxZ }));
    }
  for (const z of L.zones) spread(z.x0, z.z0, z.x1, z.z1, (cx, cz, x0, z0, x1, z1) => cell(cx, cz).zones.push({ ...z, x0, z0, x1, z1 }));
  for (const p of L.polys) {
    const n = p.p.length / 3;
    let [x, z] = [0, 0];
    for (let i = 0; i < n; i++) (x += p.p[i * 3] / n), (z += p.p[i * 3 + 2] / n);
    const [cx, cz] = [Math.floor(x / S), Math.floor(z / S)];
    cell(cx, cz).polys.push({ ...p, p: p.p.map((v, i) => (i % 3 === 0 ? v - cx * S : i % 3 === 2 ? v - cz * S : v)) });
  }
  for (const p of L.props) {
    const [cx, cz] = [Math.floor(p.x / S), Math.floor(p.z / S)];
    cell(cx, cz).props.push({ ...p, x: p.x - cx * S, z: p.z - cz * S });
  }
  return (cells = m);
}

const SUN = (() => {
  const d = SKY_PRESETS.haze.sunDir;
  const l = Math.hypot(...d);
  return d.map((v) => v / l) as [number, number, number];
})();

/** Is the sun hidden behind a building, seen from here? */
function shaded(x: number, y: number, z: number, occ: typeof occluders): boolean {
  for (const b of occ) {
    const tx0 = (b[0] - x) / SUN[0];
    const tx1 = (b[3] - x) / SUN[0];
    let t0 = Math.max(0.05, Math.min(tx0, tx1));
    let t1 = Math.max(tx0, tx1);
    const ty0 = (b[1] - y) / SUN[1];
    const ty1 = (b[4] - y) / SUN[1];
    t0 = Math.max(t0, ty0);
    t1 = Math.min(t1, ty1);
    const tz0 = (b[2] - z) / SUN[2];
    const tz1 = (b[5] - z) / SUN[2];
    t0 = Math.max(t0, Math.min(tz0, tz1));
    t1 = Math.min(t1, Math.max(tz0, tz1));
    if (t1 > t0) return true;
  }
  return false;
}

/** Daylight with real shade from the buildings, and the lamps. */
function townLight(cx: number, cz: number): LightSampler {
  const L = townLayout();
  const [mx, mz] = [(cx + 0.5) * S, (cz + 0.5) * S];
  const lamps = sampler(0, null, L.lights.filter((l) => Math.abs(l.x - mx) < S && Math.abs(l.z - mz) < S));
  const occ = occluders.filter((b) => b[0] < mx + 60 && b[3] > mx - 60 && b[2] < mz + 60 && b[5] > mz - 60);
  return (x, y, z, nx, ny, nz) => {
    const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
    const sky = 0.47 + 0.16 * Math.max(0, ny) - (ny < -0.5 ? 0.16 : 0);
    const lit = shaded(x + nx * 0.1, y + 0.05, z + nz * 0.1, occ) ? 0 : 0.18 + sun * 0.66;
    return Math.min(1.4, sky + lit + lamps(x, y, z, nx, ny, nz) * 0.75);
  };
}

export const levelSafeTown: LevelDefinition = {
  id: SAFE_LEVEL,
  title: 'SAFE LEVEL',
  name: '木漏れ日町',
  subtitle: '木漏れ日町',
  threatClass: 0,
  chunkSize: S,
  ceilingHeight: 40,
  palette: {
    wallTex: 'concrete-old',
    floorTex: 'asphalt-old',
    ceilingTex: 'white',
    lightColor: 0xfff0d0,
    fogColor: SKY_PRESETS.haze.horizon,
    fogDensity: 0.0125,
    ambient: 0.7,
    lightTint: [1.06, 1, 0.88],
  },
  generator: (ctx, cx, cz): ChunkData => {
    const c = cellsOf().get(cx + ',' + cz);
    const data: ChunkData = {
      levelId: ctx.level.id, cx, cz, size: S,
      solids: c ? c.solids.map((b) => ({ ...b })) : [],
      decor: c?.decor ?? [],
      polys: c?.polys.length ? c.polys : undefined,
      lights: [], floors: [], ceilings: [], items: [],
      props: c ? c.props.map((p) => ({ ...p })) : [],
      zones: c?.zones ?? [],
    };
    // The ground reaches past the edge, so nothing ends in mid-air.
    if (cx >= -4 && cx <= 3 && cz >= -5 && cz <= 3) data.floors.push({ x0: 0, z0: 0, x1: S, z1: S, y: 0 });
    return data;
  },
  lightSampler: (_ctx, cx, cz) => townLight(cx, cz),
  setPieces: [
    { id: 'gate', name: '町の門', desc: '蔦に覆われた門。ここから外の階層へ出ていける。' },
    { id: 'apartment', name: '青葉ハイツ', desc: '一度訪れた階層につながる扉が並ぶマンション。' },
    { id: 'store', name: '百貨店の跡', desc: '天井が抜け、吹き抜けに大きな木が育った百貨店。' },
    { id: 'myroom', name: '自分の部屋', desc: '百貨店の一番手前。武器庫と寝床がある。' },
    { id: 'fountain', name: '円い泉の広場', desc: '泉を囲んで、赤と金の扉が七つ立っている。' },
    { id: 'spring', name: '露天の温泉', desc: '湯に浸かると、傷が癒えていく。' },
    { id: 'range', name: '射撃場', desc: '的のBOTが並ぶ練習場。' },
    { id: 'canteen', name: '食堂', desc: '調査隊員たちが集まる食堂。' },
    { id: 'armoury', name: '武器係の作業場', desc: '壊れた銃を直して、人に配っている。' },
  ],
  lootTable: { perCell: 0, rules: [] },
  exits: [
    {
      kind: 'door',
      prop: 'metal-door',
      targets: ['1', '2', '4.3', '13', '27', '37', '139', '111', '303', '1000', '120', '77', '451', '212', '186', 'sento'].map((levelId) => ({ levelId, weight: 1 })),
      discovery: '町の門をくぐると、別の階層に出る。',
    },
  ],
  drainMul: 0,
  hallucination: 0,
  footstep: 'concrete',
  ambience: { humFreq: 0, humGain: 0, noiseGain: 0.012, noiseCutoff: 700 },
  environment: 'open-sky',
  sky: { kind: 'haze' },
  soundscape: 'town',
  kindLabel: '安全レベル',
  topology: 'closed',
  meshDetail: 1.3,
  spawn: { x: 0, y: 0, z: 59.5, yaw: 0 },
  arrival: () => ({ x: 0, y: 0, z: 59.5, yaw: 0 }),
};
