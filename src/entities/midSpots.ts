/**
 * Where a mid-boss can turn up (pure): it needs room to move about. A wide
 * place is a circle of nearly level ground with hardly anything standing in
 * it and headroom above; over an abyss, a clear body of air is enough.
 */
import { groundHeight, rectCeiling, type FloorRect, type WBox } from '../world/collision';

export interface SpotWorld {
  boxes: (x: number, z: number) => WBox[];
  floors: (x: number, z: number) => FloorRect[];
  terrain?: (x: number, z: number) => number | null;
  ceilings?: (x: number, z: number) => FloorRect[];
}

/** Radius and headroom of a wide place (m). */
export const WIDE = { r: 6.5, h: 3.3 };
/** Clear air a flier needs round it where there is no ground. */
export const AIRY = { r: 6 };

export function groundOf(w: SpotWorld, x: number, z: number, maxY: number): number {
  const g = groundHeight(x, z, 0.2, maxY, w.floors(x, z), w.boxes(x, z));
  const t = w.terrain?.(x, z) ?? null;
  return t !== null && t <= maxY && t > g ? t : g;
}

/** Free height over (x, y, z). */
export function headroom(w: SpotWorld, x: number, y: number, z: number): number {
  let top = Math.min(rectCeiling(x, z, y + 1, w.ceilings?.(x, z) ?? []), rectCeiling(x, z, y + 1, w.floors(x, z)));
  for (const b of w.boxes(x, z)) if (b.minY > y + 0.8 && x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ) top = Math.min(top, b.minY);
  return top - y;
}

/** Points of a disc: its middle, a ring half-way out, a ring at its edge. */
const DISC: Array<[number, number]> = [[0, 0]];
for (const [n, k] of [[6, 0.45], [12, 0.95]] as const) for (let i = 0; i < n; i++) DISC.push([Math.cos((i / n) * Math.PI * 2) * k, Math.sin((i / n) * Math.PI * 2) * k]);

/** The ground height of a wide place at (x, z), or null if it is not one. */
export function wideAt(w: SpotWorld, x: number, z: number, maxY: number, r = WIDE.r): number | null {
  const y = groundOf(w, x, z, maxY);
  if (!Number.isFinite(y)) return null;
  let bad = 0;
  for (const [ux, uz] of DISC) {
    const [px, pz] = [x + ux * r, z + uz * r];
    const g = groundOf(w, px, pz, y + 2.5);
    const inside = w.boxes(px, pz).some((b) => b.maxY > g + 0.6 && b.minY < g + 1.8 && px > b.minX - 0.4 && px < b.maxX + 0.4 && pz > b.minZ - 0.4 && pz < b.maxZ + 0.4);
    if (!Number.isFinite(g) || Math.abs(g - y) > 1.6 || inside || headroom(w, px, g, pz) < WIDE.h) bad++;
    // (A pillar or two is fine; the middle itself must be free.)
    if (bad > 3 || (bad && !ux && !uz)) return null;
  }
  // No wall right across it: from the middle you can see its edge almost everywhere.
  let shut = 0;
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    for (let d = 1; d < r; d += 0.8) {
      const [px, pz] = [x + Math.cos(a) * d, z + Math.sin(a) * d];
      if (w.boxes(px, pz).some((b) => b.maxY > y + 1.4 && b.minY < y + 1.2 && px > b.minX - 0.05 && px < b.maxX + 0.05 && pz > b.minZ - 0.05 && pz < b.maxZ + 0.05)) {
        shut++;
        break;
      }
    }
  }
  return shut > 3 ? null : y;
}

/** Nothing solid round (x, y, z). */
export function airyAt(w: SpotWorld, x: number, y: number, z: number, r = AIRY.r): boolean {
  let bad = 0;
  for (const [ux, uz] of DISC) {
    const [px, pz] = [x + ux * r, z + uz * r];
    const t = w.terrain?.(px, pz) ?? null;
    if ((t !== null && t > y - 1) || w.boxes(px, pz).some((b) => b.maxY > y - 1 && b.minY < y + 2.5 && px > b.minX - 0.4 && px < b.maxX + 0.4 && pz > b.minZ - 0.4 && pz < b.maxZ + 0.4)) if (++bad > 2) return false;
  }
  return true;
}
