import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { itemOf, isItemId, ammoBoxOf } from '../src/items/itemDefs';
import { augmentLoot } from '../src/items/weaponLoot';
import { Inventory } from '../src/player/inventory';
import { Arsenal } from '../src/weapons/weaponLogic';
import { BUDGET, FAMILIES, FAMILY_IDS, gunFrom, perSecond, weaponGenome } from '../src/weapons/weaponGenome';
import { buildWeaponModel } from '../src/weapons/weaponModels';
import { buildShotMesh } from '../src/weapons/shotModels';
import { weaponOf } from '../src/weapons/weaponIndex';
import type { GunId } from '../src/weapons/weaponDefs';

const MANY = Array.from({ length: 1500 }, (_, i) => weaponGenome(gunFrom(i)));

describe('random weapons', () => {
  it('follow from their number alone', () => {
    const a = JSON.stringify(weaponGenome('gun:777'));
    for (let i = 0; i < 450; i++) weaponGenome(`gun:${5000 + i}`); // (past the cache)
    expect(JSON.stringify(weaponGenome('gun:777'))).toBe(a);
    expect(weaponGenome('gun:778').def).not.toEqual(weaponGenome('gun:777').def);
  });

  it('come in every family, element and rarity, the best ones seldom', () => {
    expect(FAMILY_IDS.length).toBeGreaterThanOrEqual(20);
    expect(new Set(MANY.map((g) => g.family)).size).toBe(FAMILY_IDS.length);
    expect(new Set(MANY.map((g) => g.element)).size).toBe(6);
    const n = [0, 1, 2, 3].map((r) => MANY.filter((g) => g.rarity === r).length);
    expect(n[0]).toBeGreaterThan(n[1]);
    expect(n[2]).toBeGreaterThan(n[3]);
    expect(n[3]).toBeGreaterThan(20);
    expect(new Set(MANY.map((g) => g.def.name)).size).toBeGreaterThan(400);
  });

  it('stay within reason: what they do per second fits their rarity', () => {
    for (const g of MANY) {
      const { def } = g;
      const dps = perSecond(def) * (1 + (def.burn?.share ?? 0));
      expect(dps, def.name).toBeGreaterThan(BUDGET * 0.35);
      expect(dps, def.name).toBeLessThan(BUDGET * 4);
      for (const v of [def.damage, def.range, def.interval + def.reloadTime + (def.beam?.fuel ?? 0)]) expect(v > 0 && Number.isFinite(v)).toBe(true);
      if (def.mag) expect(Number.isInteger(def.mag) && def.mag > 0).toBe(true);
      // Feeds on a box you can find, charges itself, or needs nothing.
      expect(def.kind === 'melee' || def.kind === 'beam' || !!def.charge || !!ammoBoxOf(g.id)).toBe(true);
      expect(def.name.length).toBeGreaterThan(0);
      expect(def.name.length).toBeLessThan(18);
    }
    const mean = (r: number) => { const q = MANY.filter((g) => g.rarity === r).map((g) => perSecond(g.def)); return q.reduce((a, b) => a + b, 0) / q.length; };
    expect(mean(3)).toBeGreaterThan(mean(0) * 1.3);
  });

  it('each have a model with a muzzle, of a size to hold, and something to fire', () => {
    const seen = new Set<string>();
    for (const g of MANY) {
      const n = [...seen].filter((s) => s.startsWith(g.family)).length;
      if (n >= 4) continue;
      seen.add(g.family + g.id);
      const m = buildWeaponModel(g.id);
      expect(m.getObjectByName('muzzle')!.position.z).toBeLessThan(0);
      const size = new THREE.Box3().setFromObject(m).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z), g.family).toBeLessThan(1.5);
      expect(Math.max(size.x, size.y, size.z), g.family).toBeGreaterThan(0.15);
      if (g.def.kind === 'projectile') expect(buildShotMesh(g.def).children.length).toBeGreaterThan(0);
    }
    expect(seen.size).toBe(FAMILY_IDS.length * 4);
    expect(Object.values(FAMILIES).every((f) => f.names.length > 1)).toBe(true);
  });

  it('load, fire and reload; those that charge themselves need no ammunition', () => {
    const a = new Arsenal();
    const own = MANY.find((g) => g.def.charge && g.def.mag > 2)!;
    a.gainWeapon(own.id, false);
    for (let i = 0; i < own.def.mag; i++) {
      a.cooldown = 0;
      expect(a.fire(own.id)).toBeTruthy();
    }
    a.cooldown = 0;
    expect(a.fire(own.id)).toBe('empty');
    expect(a.startReload(own.id)).toBe(true);
    a.update(own.def.reloadTime + 0.01);
    expect(a.loaded(own.id)).toBe(own.def.mag);
    const fed = MANY.find((g) => g.family === 'handgun')!;
    a.gainWeapon(fed.id, false);
    a.cooldown = 0;
    a.fire(fed.id);
    expect(a.canReload(fed.id)).toBe(false);
    a.addAmmo('pistol', 5);
    expect(a.startReload(fed.id)).toBe(true);
    const ray = MANY.find((g) => g.family === 'ray')!;
    expect(a.canReload(ray.id)).toBe(false);
  });

  it('survive a save, and unknown ones do not', () => {
    const inv = new Inventory();
    inv.load({ slots: ['gun:42', 'relic:saint:stars', 'relic:saint:nonsense' as never, 'gun:x' as never, 'relic:nobody:a' as never, 'pistol'], selected: 0 });
    expect(inv.slots.slice(0, 6)).toEqual(['gun:42', 'relic:saint:stars', null, null, null, 'pistol']);
    expect(isItemId('gun:9')).toBe(true);
    expect(isItemId('toString')).toBe(false);
    expect(itemOf('gun:42').kind).toBe('weapon');
    expect(weaponOf('gun:42' as GunId).id).toBe('gun:42');
  });

  it('lie beside the fallen about as often as the usual ones, each with its ammunition', () => {
    let guns = 0;
    let all = 0;
    for (let i = 0; i < 6000; i++) {
      const data = { levelId: 'x', cx: i, cz: 3, size: 32, items: [{ uid: 'a', id: 'almond_water', x: 1, y: 0, z: 1, rot: 0 }] } as never as Parameters<typeof augmentLoot>[0];
      if (!augmentLoot(data, 77, false).length) continue;
      all++;
      const id = data.items[0].id;
      if (id.startsWith('gun:')) guns++;
      const box = ammoBoxOf(id);
      expect(data.items.length).toBe(box ? 2 : 1);
      if (box) expect(data.items[1].id).toBe(box);
    }
    expect(all).toBeGreaterThan(400);
    expect(guns / all).toBeGreaterThan(0.45);
    expect(guns / all).toBeLessThan(0.65);
  });
});
