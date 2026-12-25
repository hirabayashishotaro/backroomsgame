import { describe, expect, it } from 'vitest';
import { makeGenContext, resolveLevel } from '../src/levels/registry';
import { augmentLoot } from '../src/items/weaponLoot';

describe('weapon loot', () => {
  it('corpses with weapons are rare, deterministic, and always on an item spot', () => {
    const L = resolveLevel('1');
    const ctx = makeGenContext(9, L);
    let chunks = 0;
    let corpses = 0;
    let spots = 0;
    let kept = 0;
    let random = 0;
    const weapons = new Set<string>();
    for (let cx = -15; cx < 15; cx++)
      for (let cz = -15; cz < 15; cz++) {
        const d = L.generator(ctx, cx, cz);
        if (!d.items.length) continue;
        chunks++;
        const before = d.items.map((i) => i.x + ',' + i.z);
        spots += before.length;
        const c = augmentLoot(d, ctx.levelSeed, false);
        const d2 = L.generator(ctx, cx, cz);
        expect(augmentLoot(d2, ctx.levelSeed, false)).toEqual(c);
        for (const i of d.items) expect(before).toContain(i.x + ',' + i.z);
        kept += d.items.length;
        corpses += c.length;
        for (const it of d.items) {
          if (it.id.startsWith('gun:')) random++;
          if (['pistol', 'magnum', 'shotgun', 'axe'].includes(it.id)) weapons.add(it.id);
        }
      }
    expect(corpses / chunks).toBeGreaterThan(0.17);
    expect(corpses / chunks).toBeLessThan(0.27);
    // Most of them hold an ordinary weapon.
    expect(random / corpses).toBeLessThan(0.25);
    // Most spots still hold their water.
    expect(kept / spots).toBeGreaterThan(0.8);
    expect(weapons.size).toBeGreaterThanOrEqual(3);
  });
  it('no weapons in the ending room', () => {
    const L = resolveLevel('frontrooms');
    const d = L.generator(makeGenContext(1, L), 0, 0);
    expect(augmentLoot(d, 1, true)).toEqual([]);
  });
});
