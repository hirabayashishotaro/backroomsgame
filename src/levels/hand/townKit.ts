/**
 * Building pieces of the overgrown town (pure): plants, old houses, cars,
 * ruins, fountains, rooms. Used by the safe level and, through features.ts,
 * by the random levels.
 */
import { hash01 } from '../../core/rng';
import type { Poly } from '../../world/chunkData';
import { box, type Out } from '../shapes/kit';
import { block, face, flatFrame, flatQuad, prism, wallQuad, type Frame } from '../shapes/arenaKit';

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

export type Side = 'n' | 's' | 'e' | 'w';

/** The frame of one side of a block, u = 0 in its middle; returns the half width too. */
export function sideFrame(x0: number, z0: number, x1: number, z1: number, side: Side): [Frame, number] {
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
export function sign(o: Out, x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, mat: string): void {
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

export function tuftRing(P: Poly[], x: number, y: number, z: number, k: number): void {
  for (let i = 0; i < 4; i++) tuft(P, x + Math.cos(i * 1.6 + k) * 0.35, y, z + Math.sin(i * 1.6 + k) * 0.35, 0.8, 0.55, i % 2 ? 'fern' : 'grass-tuft', i);
}

export function bench(o: Out, x: number, z: number): void {
  box(o.solids, x - 0.9, 0.4, z - 0.24, x + 0.9, 0.47, z + 0.24, 'old-boards');
  for (const s of [-0.7, 0.7]) box(o.solids, x + s - 0.06, 0, z - 0.2, x + s + 0.06, 0.4, z + 0.2, 'concrete-old');
}

/** Back and side walls, floor and ceiling of a ground-floor room (its street side is left open). */
export function room(o: Out, x0: number, z0: number, x1: number, z1: number, h: number, wall: string, floor: string): void {
  const west = x0 < 0;
  box(o.decor, x0, 0, z0, x1, 0.03, z1, floor);
  box(o.solids, x0 - 0.4, h, z0 - 0.4, x1, h + 0.2, z1 + 0.4, wall);
  box(o.solids, west ? x0 - 0.4 : x1, 0, z0 - 0.4, west ? x0 : x1 + 0.4, h, z1 + 0.4, wall);
  box(o.solids, x0, 0, z0 - 0.4, x1, h, z0, wall);
  box(o.solids, x0, 0, z1, x1, h, z1 + 0.4, wall);
}

/** A street wall at x with openings (z ranges); lintels above 3 m. */
export function opening(o: Out, side: 'e' | 'w', x: number, z0: number, z1: number, y0: number, y1: number, gaps: Array<[number, number]>, mat: string, head = 3): void {
  const t = side === 'e' ? -0.3 : 0.3;
  let z = z0;
  for (const [a, b] of [...gaps, [z1, z1] as [number, number]]) {
    if (a > z) box(o.solids, x, y0, z, x + t, y1, a, mat);
    if (b > a) box(o.solids, x, head, a, x + t, y1, b, mat);
    z = b;
  }
}

