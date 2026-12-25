import { describe, expect, it } from 'vitest';
import { APT_LEVELS, bossDoorArena, BOTS, levelSafeTown, SPRINGS, SQUARE, townLayout, townPeople } from '../src/levels/hand/safeTown';
import { HAND_LEVEL_IDS, makeGenContext, resolveLevel } from '../src/levels/registry';
import { BOSS_IDS, bossOf } from '../src/entities/bossDefs';
import { EscapeProgress, SAFE_LEVEL } from '../src/systems/escape';
import { validateSave } from '../src/core/save';
import { Profile } from '../src/systems/profile';
import type { KeyValueStore } from '../src/core/storage';
import ja from '../src/ui/ja.json';

const CELL = 0.2;
const boxes = townLayout().solids;
const grid = new Map<string, typeof boxes>();
const ctx0 = { ...makeGenContext(5, levelSafeTown), doors: [...BOSS_IDS] as string[] };
const bossChunks = [-1, 0].flatMap((cx) => [-3, -2, -1].map((cz) => ({ cx, cz, d: levelSafeTown.generator(ctx0, cx, cz) })));
const bossDoors = bossChunks.flatMap(({ cx, cz, d }) => d.props.filter((p) => p.kind === 'boss-door').map((p) => ({ ...p, x: p.x + cx * 32, z: p.z + cz * 32 })));
for (const b of boxes)
  for (let i = Math.floor((b.minX - 0.3) / 2); i <= Math.floor((b.maxX + 0.3) / 2); i++)
    for (let k = Math.floor((b.minZ - 0.3) / 2); k <= Math.floor((b.maxZ + 0.3) / 2); k++) {
      const key = i + ',' + k;
      (grid.get(key) ?? grid.set(key, []).get(key)!).push(b);
    }
/** Height one stands at when stepping to (x, z) from height y, or null if blocked. */
function stand(x: number, z: number, y: number): number | null {
  const near = (grid.get(Math.floor(x / 2) + ',' + Math.floor(z / 2)) ?? []).filter((b) => x > b.minX - 0.28 && x < b.maxX + 0.28 && z > b.minZ - 0.28 && z < b.maxZ + 0.28);
  let g = 0;
  for (const b of near) if (b.maxY <= y + 0.45 && b.maxY > g) g = b.maxY;
  return near.some((b) => b.maxY > g + 0.01 && b.minY < g + 1.8) ? null : g;
}
const seen = new Map<string, number[]>();
{
  const queue: Array<[number, number, number]> = [[0, Math.round(59.4 / CELL), 0]];
  seen.set('0,' + queue[0][1], [0]);
  while (queue.length) {
    const [i, k, y] = queue.pop()!;
    for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const [p, q] = [i + a, k + b];
      const g = stand(p * CELL, q * CELL, y);
      if (g === null || y - g > 1.2) continue;
      const key = p + ',' + q;
      const hs = seen.get(key) ?? seen.set(key, []).get(key)!;
      if (hs.some((h) => Math.abs(h - g) < 0.3)) continue;
      hs.push(g);
      queue.push([p, q, g]);
    }
  }
}
const reach = (x: number, z: number, y: number, r: number): boolean => {
  for (let i = Math.ceil((x - r) / CELL); i * CELL <= x + r; i++)
    for (let k = Math.ceil((z - r) / CELL); k * CELL <= z + r; k++) if (Math.hypot(i * CELL - x, k * CELL - z) < r && seen.get(i + ',' + k)?.some((h) => Math.abs(h - y) < 0.6)) return true;
  return false;
};

describe('safe town', () => {
  it('is a closed level without enemies, exits only by its gate', () => {
    expect(resolveLevel(SAFE_LEVEL)).toBe(levelSafeTown);
    expect(levelSafeTown.topology).toBe('closed');
    expect(levelSafeTown.drainMul).toBe(0);
    expect(levelSafeTown.exits).toHaveLength(1);
    for (const k of seen.keys()) {
      const [x, z] = k.split(',').map((v) => Number(v) * CELL);
      if (x < -56.1 || x > 52.1 || z < -126.1 || z > 64.1) throw new Error('out of town at ' + k);
    }
  });
  it('has an apartment door for every hand-made level', () => {
    expect([...APT_LEVELS].sort()).toEqual(HAND_LEVEL_IDS.filter((id) => id !== 'frontrooms').sort());
    expect(townLayout().props.filter((p) => p.kind === 'apt-door')).toHaveLength(APT_LEVELS.length);
  });
  it('lets the player walk to every door, everyone, the springs and the range', () => {
    const bad: string[] = [];
    for (const p of [...townLayout().props, ...bossDoors]) if (!reach(p.x + Math.sin(p.rotY) * 0.9, p.z + Math.cos(p.rotY) * 0.9, p.kind === 'spot' ? 0 : p.y, 0.6)) bad.push(p.uid);
    for (const f of townPeople()) if (!f.route && !f.circle && !reach(f.x, f.z, f.pose === 'lie' && f.y % 4.65 > 1.2 ? f.y - 1.5 : f.y, 2.5)) bad.push(`${f.id}:${f.who} ${f.x.toFixed(1)},${f.y.toFixed(1)},${f.z.toFixed(1)}`);
    for (const s of SPRINGS) if (!reach(s.x, s.z, 0, 1)) bad.push('spring ' + s.x);
    if (!reach(-30, -45, 0, 1)) bad.push('range');
    expect(bad).toEqual([]);
  });
  it('has nobody standing in a desk, a bench or a table', () => {
    const bad: string[] = [];
    for (const f of townPeople()) {
      if (f.route || f.circle || (f.pose && f.pose !== 'stand' && f.pose !== 'lean')) continue;
      for (const b of boxes) if (b.maxY > f.y + 0.5 && b.minY < f.y + 1.6 && Math.hypot(Math.max(b.minX - f.x, 0, f.x - b.maxX), Math.max(b.minZ - f.z, 0, f.z - b.maxZ)) < 0.2) bad.push(`${f.id}:${f.who} ${f.x},${f.z}`);
    }
    expect(bad).toEqual([]);
  });
  it('keeps walkers out of walls', () => {
    const bad: string[] = [];
    for (const f of townPeople()) {
      const pts: Array<[number, number]> = [];
      if (f.circle) for (let a = 0; a < 6.28; a += 0.03) pts.push([f.circle.x + Math.sin(a) * f.circle.r, f.circle.z + Math.cos(a) * f.circle.r]);
      if (f.route) f.route.forEach((p, i) => {
        const q = f.route![(i + 1) % f.route!.length];
        for (let t = 0; t <= 1; t += 0.005) pts.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
      });
      if (pts.some(([x, z]) => stand(x, z, 0) === null)) bad.push(f.id);
    }
    expect(bad).toEqual([]);
  });
  it('puts targets where nothing hides them', () => {
    for (const b of BOTS) for (const s of [-1, 0, 1]) expect(stand(b.x, b.z + s * b.slide, 0), `${b.x},${b.z}`).not.toBeNull();
  });
  it('has the right boss behind every door at the fountain, all around it', () => {
    const doors = bossDoors;
    expect(doors.map((d) => d.uid.slice(5)).sort()).toEqual([...BOSS_IDS].sort());
    for (const d of doors) expect(Math.hypot(d.x - SQUARE.x, d.z - SQUARE.z)).toBeCloseTo(SQUARE.ring, 0);
    for (const seed of [1, 99, 123456]) for (const b of BOSS_IDS) expect(bossOf(bossDoorArena(seed, b))).toBe(b);
  });
  it('shows only the doors of bosses already challenged', () => {
    const count = (doors: string[]) => [-1, 0].flatMap((cx) => [-3, -2, -1].flatMap((cz) => levelSafeTown.generator({ ...ctx0, doors }, cx, cz).props.filter((p) => p.kind === 'boss-door').map((p) => p.uid)));
    expect(count([])).toEqual([]);
    expect(count([BOSS_IDS[2]])).toEqual(['boss:' + BOSS_IDS[2]]);
    const m = new Map<string, string>();
    const kv = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) } as unknown as KeyValueStore;
    new Profile(kv).challenged(BOSS_IDS[2]);
    const b = new Profile(kv);
    b.load();
    expect(b.data.bosses).toEqual([BOSS_IDS[2]]);
  });
  it('is crowded: people asleep, hurt, at work, on both floors', () => {
    const all = townPeople();
    const n = (who: string) => all.filter((f) => f.who === who).length;
    expect(all.length).toBeGreaterThan(120);
    expect(n('sleep')).toBeGreaterThan(20);
    expect(n('patient')).toBeGreaterThan(8);
    expect(n('water')).toBeGreaterThan(3);
    expect(n('entity')).toBeGreaterThan(3);
    expect(all.filter((f) => f.y > 4.6 && f.y < 7 && f.x < -9).length).toBeGreaterThan(25);
  });
  it('generates the same chunks every time, everything inside its chunk', () => {
    const ctx = makeGenContext(5, levelSafeTown);
    const a = levelSafeTown.generator(ctx, 0, 0);
    expect(levelSafeTown.generator(ctx, 0, 0)).toEqual(a);
    let doors = 0;
    for (let cx = -4; cx < 4; cx++) for (let cz = -6; cz < 4; cz++) doors += levelSafeTown.generator(ctx, cx, cz).props.filter((p) => p.x >= 0 && p.x <= 32 && p.z >= 0 && p.z <= 32).length;
    expect(doors).toBe(townLayout().props.length);
  });
  it('gives everyone a name and something to say', () => {
    const t = ja as Record<string, string>;
    for (const f of townPeople()) for (const k of [`folk.${f.who}`, `folk.${f.who}.name`]) expect(t[k], k).toBeTruthy();
  });
  it('does not count toward the escape', () => {
    const e = new EscapeProgress();
    expect(e.status([SAFE_LEVEL]).levels).toBe(0);
  });
  it('saves its state; broken or older saves start afresh', () => {
    const p = { x: 0, y: 0, z: 0, yaw: 0 };
    const base = { version: 1, worldSeed: 1, levelId: '0', player: p, entry: p, stats: { health: 1, stamina: 1 }, inventory: { slots: [] } };
    const town = { hops: 7, seen: true, bell: true, gun: 5, food: 6, wins: 2 };
    expect(validateSave({ ...base, town })!.town).toEqual(town);
    expect(validateSave(base)!.town).toBeUndefined();
    expect(validateSave({ ...base, town: { hops: 'x' } })!.town).toEqual({ hops: 0, seen: false, bell: false, gun: -99, food: -99, wins: 0 });
  });
  it('keeps weapons in the vault across runs, once each, and nothing else', () => {
    const m = new Map<string, string>();
    const kv = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v) } as unknown as KeyValueStore;
    const a = new Profile(kv);
    expect(a.keep('pistol')).toBe(true);
    expect(a.keep('pistol')).toBe(false);
    expect(a.keep('almond_water')).toBe(false);
    const b = new Profile(kv);
    b.load();
    expect(b.data.vault).toEqual(['pistol']);
    expect(b.release('pistol')).toBe(true);
    m.set('profile', JSON.stringify({ vault: ['nonsense', 'axe', 3] }));
    b.load();
    expect(b.data.vault).toEqual(['axe']);
  });
});
