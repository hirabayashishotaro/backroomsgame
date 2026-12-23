import { describe, expect, it } from 'vitest';
import { ARENA_S, ARENA_THEMES, arenaGenome, arenaSlots, bossTestArena, isBossTest, randomArenaId } from '../src/levels/hand/bossArena';
import { ARENA_DOOR_SHARE, arenaBehind, makeGenContext, resolveExitTarget, resolveLevel } from '../src/levels/registry';
import { entityTableFor } from '../src/entities/director';
import { BOSS_IDS, RANDOM_BOSS_SHARE, bossOf, isRandomBoss } from '../src/entities/bossDefs';
import { materialTable } from '../src/world/materialTable';

const ids = [...ARENA_THEMES.flatMap((t) => [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `boss:${t}:${n}`)), ...Array.from({ length: 24 }, (_, i) => `boss:mix:${100 + i * 37}`)];
const chunksOf = (id: string, seed = 5) => {
  const def = resolveLevel(id);
  const ctx = makeGenContext(seed, def);
  return [-1, 0].flatMap((cx) => [-1, 0].map((cz) => ({ cx, cz, d: def.generator(ctx, cx, cz) })));
};

describe('boss arenas', () => {
  it('are deterministic, closed and have no doors of their own', () => {
    for (const id of ids) {
      const def = resolveLevel(id);
      expect(def.topology).toBe('closed');
      expect(def.arena!.radius).toBeGreaterThan(24);
      expect(def.arena!.radius).toBeLessThan(45);
      const a = chunksOf(id);
      for (const { d } of a) expect(d.props.filter((p) => /door|exit/.test(p.kind))).toEqual([]);
      expect(def.generator(makeGenContext(5, def), 2, 0).floors).toEqual([]);
    }
    expect(chunksOf(ids[0])).toEqual(chunksOf(ids[0], 99)); // the same arena from any door
  });

  it('every polygon is sound, inside its limits and made of a known material', () => {
    const bad: string[] = [];
    for (const id of ids) {
      const def = resolveLevel(id);
      const table = materialTable(def.palette);
      let n = 0;
      for (const { d, cx, cz } of chunksOf(id))
        for (const p of d.polys ?? []) {
          n++;
          if (!p.p.every(Number.isFinite) || p.uv.length !== (p.p.length / 3) * 2) bad.push(id + ' shape ' + p.mat);
          for (let i = 0; i < p.p.length; i += 3) if (Math.hypot(p.p[i] + cx * ARENA_S, p.p[i + 2] + cz * ARENA_S) > 64) bad.push(id + ' outside ' + p.mat);
          if (!(p.mat in table)) bad.push(id + ' material ' + p.mat);
        }
      expect(n).toBeGreaterThan(500);
      expect(n).toBeLessThan(60000);
      expect(def.arena!.wallH).toBeGreaterThan(0.9);
    }
    expect([...new Set(bad)]).toEqual([]);
  });

  it('lays weapons and ammunition all around the edge, and you arrive in the clear', () => {
    for (const id of ids) {
      const def = resolveLevel(id);
      const R = def.arena!.radius;
      const slots = arenaSlots(id);
      const weapons = slots.filter((s) => s.kind === 'weapon');
      expect(weapons.length).toBeGreaterThanOrEqual(7);
      expect(weapons.map((s) => s.id)).toContain('axe');
      expect(slots.filter((s) => s.kind === 'ammo').length).toBeGreaterThanOrEqual(6);
      for (const s of slots) {
        expect(Math.hypot(s.x, s.z)).toBeGreaterThan(R - 3);
        expect(Math.hypot(s.x, s.z)).toBeLessThan(R - 0.5);
      }
      // Every quarter of the ring holds something to fight with.
      const q = new Set(slots.map((s) => Math.floor((Math.atan2(s.z, s.x) + Math.PI) / (Math.PI / 2 + 1e-9))));
      expect(q.size).toBe(4);
      expect(chunksOf(id).reduce((n, c) => n + c.d.items.length, 0)).toBe(slots.length);
      const solids = chunksOf(id).flatMap(({ d, cx, cz }) => (d.solids ?? []).map((b) => ({ ...b, minX: b.minX + cx * 64, maxX: b.maxX + cx * 64, minZ: b.minZ + cz * 64, maxZ: b.maxZ + cz * 64 })));
      const free = (x: number, z: number, r: number) => solids.every((b) => x + r < b.minX || x - r > b.maxX || z + r < b.minZ || z - r > b.maxZ);
      expect(free(def.spawn.x, def.spawn.z, 1)).toBe(true);
      expect(free(0, 0, 6)).toBe(true);
      expect(Math.hypot(def.spawn.x, def.spawn.z)).toBeLessThan(R - 2);
    }
  });

  it('differ from one another, and light stays in range', () => {
    const looks = new Set(ids.map((id) => { const g = arenaGenome(id); return [g.sky, g.ground, g.path, g.wall, g.storeys.map((s) => s.k).join()].join('|'); }));
    expect(looks.size).toBeGreaterThan(ids.length * 0.9);
    for (const id of ids) {
      const l = resolveLevel(id).lightSampler(makeGenContext(1, resolveLevel(id)), 0, 0);
      for (const [x, y, z] of [[0, 0, 0], [20, 0, 10], [-15, 1, 25], [30, 8, 30]]) {
        const v = l(x, y, z, 0, 1, 0);
        expect(v).toBeGreaterThan(0);
        expect(v).toBeLessThanOrEqual(1.3);
      }
    }
  });

  it('some doors lead there, always the same ones, never from Level 0; the way out leads elsewhere', () => {
    const door = resolveLevel('1').exits.find((r) => r.kind === 'door') ?? { kind: 'door' as const, targets: [{ levelId: '2', weight: 1 }], discovery: '' };
    const hits = Array.from({ length: 2000 }, (_, k) => arenaBehind(9, '1', door, 'k' + k));
    const n = hits.filter(Boolean).length / 2000;
    expect(n).toBeGreaterThan(ARENA_DOOR_SHARE * 0.7);
    expect(n).toBeLessThan(ARENA_DOOR_SHARE * 1.3);
    expect(arenaBehind(9, '1', door, 'k3')).toBe(arenaBehind(9, '1', door, 'k3'));
    expect(new Set(hits.filter(Boolean)).size).toBeGreaterThan(100);
    for (let k = 0; k < 200; k++) expect(arenaBehind(9, '0', door, 'k' + k)).toBeNull();
    const id = 'boss:glacier:3';
    const out = resolveLevel(id).exits[0];
    expect(arenaBehind(9, id, out, 'x')).toBeNull();
    expect(resolveExitTarget(9, id, out, 'x').startsWith('boss:')).toBe(false);
  });

  it('holds only its boss: always the same one, and every one can be met', () => {
    expect(entityTableFor(ids[0], { dark: false, safe: false })).toEqual([]);
    for (const id of ids) expect(bossOf(id)).toBe(bossOf(id));
    const all = Array.from({ length: 400 }, (_, i) => bossOf(randomArenaId(i * 7919)));
    expect(new Set(all.filter((b) => !isRandomBoss(b))).size).toBe(BOSS_IDS.length);
    const share = all.filter(isRandomBoss).length / all.length;
    expect(share).toBeGreaterThan(RANDOM_BOSS_SHARE * 0.75);
    expect(share).toBeLessThan(RANDOM_BOSS_SHARE * 1.25);
  });

  it("the developer's fights use arenas of their own, for any boss in any world", () => {
    for (const th of ARENA_THEMES)
      for (const b of BOSS_IDS) {
        const id = bossTestArena(th, 17, (x) => bossOf(x) === b);
        expect(id.startsWith(`boss:${th}:`)).toBe(true);
        expect(bossOf(id)).toBe(b);
        expect(isBossTest(id)).toBe(true);
      }
    for (let h = 0; h < 5000; h++) expect(isBossTest(randomArenaId(h * 7919))).toBe(false);
  });
});
