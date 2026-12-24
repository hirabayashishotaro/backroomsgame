/**
 * Weapon finds (pure, deterministic): now and then a chunk holds the body
 * of a fallen survey-team member with a weapon beside it. Placed on existing item
 * spots, so everything lands on walkable ground in every kind of level.
 */
import { hash01, hashInts, hashString } from '../core/rng';
import type { ChunkData } from '../world/chunkData';
import type { ItemId } from './itemDefs';
import { GUN_SHARE, gunFrom } from '../weapons/weaponGenome';

export interface Corpse {
  uid: string;
  x: number;
  y: number;
  z: number;
  rot: number;
}

/** One roll per chunk, and one more for every so many item spots (small levels are a single chunk with many). */
const CORPSE_EVERY = 4;
/** Chance per roll of a corpse with a weapon, and of an item spot that lies empty (loose ammunition used to lie there). */
export const CORPSE_P = 0.22; // raised three times now (user requests)
export const EMPTY_P = 0.12;
/** Chance per chunk that a scroll lies in place of a bottle. */
export const SCROLL_P = 0.03;

const WEAPON_TABLE: Array<[ItemId, number]> = [
  ['pistol', 45],
  ['kunai', 22],
  ['axe', 18],
  ['magnum', 15],
  ['shotgun', 16],
  ['rocket', 4], // very rare
  ['laser', 5], // rare
];

function pick(u: number): ItemId {
  const total = WEAPON_TABLE.reduce((s, w) => s + w[1], 0);
  let x = u * total;
  for (const [id, w] of WEAPON_TABLE) {
    x -= w;
    if (x < 0) return id;
  }
  return 'pistol';
}

/** Adds weapons to a chunk and returns corpses to draw. Mutates `data.items`. */
export function augmentLoot(data: ChunkData, levelSeed: number, safeLevel: boolean): Corpse[] {
  if (safeLevel || !data.items.length) return [];
  const key = hashString(data.levelId + ':' + data.cx + ',' + data.cz + ',' + (data.cy ?? 0));
  // Work on copies: generators may hand out cached item objects.
  data.items = data.items.map((i) => ({ ...i }));
  const corpses: Corpse[] = [];
  data.items = data.items.filter((it, k) => {
    if (it.id !== 'almond_water') return true;
    if (k % CORPSE_EVERY === 0 && hash01(levelSeed, 1301, key, k) < CORPSE_P) {
      // The body lies next to the spot; the weapon lies on it.
      const rot = hash01(levelSeed, 1302, key, k) * Math.PI * 2;
      corpses.push({ uid: 'corpse', x: it.x, y: it.y, z: it.z, rot });
      it.id = hash01(levelSeed, 1305, key, k) < GUN_SHARE ? gunFrom(hashInts(levelSeed, 1306, key, k)) : pick(hash01(levelSeed, 1303, key, k));
      return true;
    }
    return hash01(levelSeed, 1304, key, k) >= EMPTY_P;
  });
  if (hash01(levelSeed, 1311, key) < SCROLL_P) {
    const spot = data.items.filter((i) => i.id === 'almond_water').pop();
    if (spot) spot.id = `scroll:${hashInts(levelSeed, 1312, key)}`;
  }
  return corpses;
}
