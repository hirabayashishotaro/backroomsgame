import { describe, expect, it } from 'vitest';
import { abilityOf, allAbilities, BASE_ABILITIES, bossPart, isAbility, scrollAbility, SCROLL_ABILITIES, seenAbility, type AbilityId } from '../src/abilities/abilityDefs';
import { DEFAULT_SETTINGS, findConflict, sanitizeSettings } from '../src/core/settings';
import { bladeOf, Fighter, GUARD, meleeClass, STYLES, type Act, type FightInput, type MeleeClass } from '../src/weapons/meleeMoves';
import { weaponOf } from '../src/weapons/weaponIndex';
import { weaponGenome } from '../src/weapons/weaponGenome';
import type { WeaponId } from '../src/weapons/weaponDefs';
import { relicMoves } from '../src/weapons/relicDefs';
import { Profile } from '../src/systems/profile';
import { PlayerController, WALK } from '../src/player/controller';

const none: FightInput = { press: false, held: false, guardPress: false, guardHeld: false, back: false, dashing: false, grounded: true };
const DT = 1 / 60;
function run(f: Fighter, cls: MeleeClass, sec: number, i: Partial<FightInput>, first: Partial<FightInput> = {}): Act[] {
  const out: Act[] = [];
  for (let n = 0; n < Math.round(sec / DT); n++) out.push(...f.update(DT, cls, 0.5, { ...none, ...i, ...(n ? {} : first) }));
  return out;
}
const starts = (a: Act[]) => a.flatMap((x) => (x.k === 'start' ? [x.move.name] : []));

describe('melee moves', () => {
  it('a tap is one light cut; taps alternate', () => {
    const f = new Fighter();
    const a = run(f, 'sword', 0.55, {}, { press: true, held: true });
    expect(a.filter((x) => x.k === 'cut')).toHaveLength(1);
    const b = run(f, 'sword', 0.55, {}, { press: true, held: true });
    const m = (l: Act[]) => l.flatMap((x) => (x.k === 'start' ? [x.move.motion] : []));
    expect(m(a)).not.toEqual(m(b));
  });
  it('a sword held and let go throws you into a whole-body cut', () => {
    const f = new Fighter();
    run(f, 'sword', 1.2, { held: true }, { press: true });
    expect(f.charge).toBe(1);
    const a = run(f, 'sword', 0.6, {});
    expect(starts(a)).toEqual(['全身斬り']);
    expect(f.charge).toBe(0);
  });
  it('an axe held spins and keeps cutting, then has to stop', () => {
    const f = new Fighter();
    const a = run(f, 'axe', 6, { held: true }, { press: true });
    const spins = a.filter((x) => x.k === 'spin').length;
    expect(spins).toBeGreaterThan(9);
    expect(spins).toBeLessThan(15);
    expect(f.spin).toBe(-1);
  });
  it('back + attack rises with a sword once until you land', () => {
    const f = new Fighter();
    run(f, 'sword', 0.1, {});
    expect(starts(run(f, 'sword', 0.7, { back: true, grounded: false }, { press: true }))).toEqual(['斬り上げ']);
    expect(starts(run(f, 'sword', 0.7, { back: true, grounded: false }, { press: true }))).not.toContain('斬り上げ');
    run(f, 'sword', 0.2, {});
    expect(starts(run(f, 'sword', 0.7, { back: true }, { press: true }))).toEqual(['斬り上げ']);
  });
  it('attacking in a dash is a move of its own for every kind', () => {
    for (const cls of Object.keys(STYLES) as MeleeClass[]) expect(starts(run(new Fighter(), cls, 0.5, { dashing: true }, { press: true }))).toEqual([STYLES[cls].dash.name]);
  });
  it('a wand taps out its own bolts, and what it gathered flies off when let go', () => {
    const f = new Fighter();
    const tap = run(f, 'wand', 0.6, {}, { press: true, held: true });
    expect(tap.filter((x) => x.k === 'start' && x.move.fire)).toHaveLength(1);
    expect(tap.some((x) => x.k === 'cut')).toBe(false);
    run(f, 'wand', 1.2, { held: true }, { press: true });
    expect(run(f, 'wand', 0.5, {}).filter((x) => x.k === 'cut' && x.cut.shots)).toHaveLength(1);
    // The witch's staff shoots on its own: a plain press is no move.
    expect(run(new Fighter(), 'staff', 1.5, { held: true }, { press: true })).toEqual([]);
    expect(meleeClass('pistol')).toBeNull();
    expect(meleeClass('staff')).toBe('staff');
  });
  it('the guard holds one second at most, ends when let go, and takes five to come back', () => {
    const f = new Fighter();
    run(f, 'sword', 0.95, { guardHeld: true }, { guardPress: true });
    expect(f.guarding).toBe(true);
    run(f, 'sword', 0.1, { guardHeld: true });
    expect(f.guarding).toBe(false);
    run(f, 'sword', 4.7, {});
    run(f, 'sword', 0.05, { guardHeld: true }, { guardPress: true });
    expect(f.guarding).toBe(false);
    run(f, 'sword', 0.4, {});
    run(f, 'sword', 0.05, { guardHeld: true }, { guardPress: true });
    expect(f.guarding).toBe(true);
    run(f, 'sword', 0.05, {});
    expect(f.guarding).toBe(false);
    expect(f.guardCd).toBeGreaterThan(GUARD.cooldown - 0.2);
  });
  it('attack while guarding lets a blade of light go; bare hands have none', () => {
    const f = new Fighter();
    run(f, 'axe', 0.2, { guardHeld: true }, { guardPress: true });
    expect(run(f, 'axe', 0.1, { guardHeld: true }, { press: true, held: true }).filter((x) => x.k === 'blade')).toHaveLength(1);
    expect(f.guarding).toBe(false);
    expect(run(new Fighter(), 'fist', 0.2, { guardHeld: true }, { guardPress: true })).toEqual([]);
  });
  it('every melee weapon has a class, and its blade keeps its element', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 1500; s++) {
      const id: WeaponId = `gun:${s}`;
      const def = weaponOf(id);
      const cls = meleeClass(id);
      if (def.kind === 'melee') expect(cls).not.toBeNull();
      if (!cls) continue;
      expect(STYLES[cls], weaponGenome(id).family).toBeTruthy();
      seen.add(cls);
      const b = bladeOf(def, cls)!;
      expect(b.damage).toBeGreaterThan(def.damage);
      expect(!!b.returns).toBe(cls === 'disc' || cls === 'axe');
      expect(b.kind).toBe('projectile');
      for (const k of ['burn', 'chill', 'chain'] as const) expect(b[k]).toEqual(def[k]);
    }
    expect([...seen].sort()).toEqual(['disc', 'hammer', 'scythe', 'spear', 'sword', 'wand']);
  });
});

describe('abilities', () => {
  it('every ability is described, and boss techniques resolve', () => {
    for (const id of BASE_ABILITIES) {
      const a = abilityOf(id)!;
      expect(a.name && a.desc && [...a.glyph].length === 1 && a.cd > 0, id).toBeTruthy();
    }
    expect(isAbility('boss:nobody:nothing')).toBe(false);
    expect(isAbility('toString')).toBe(false);
    expect(bossPart('dashcut')).toBeNull();
    expect(seenAbility('dash', 'namahage')).toBe('dashcut');
  });
  it('the developer can choose everything, random bosses\' techniques included', () => {
    const all = allAbilities();
    expect(new Set(all).size).toBe(all.length);
    for (const id of all) expect(isAbility(id), id).toBe(true);
    const kinds = new Set(all.filter((id) => id.startsWith('boss:rnd')).map((id) => id.split(':')[2]));
    for (let n = 5000; n < 5300; n++) for (const m of relicMoves(`rnd${n}`)) expect(kinds.has(m.id), m.id).toBe(true);
  });
  it('a scroll teaches something new, the same for the same scroll, until nothing is left', () => {
    const known: AbilityId[] = [];
    for (let i = 0; i < BASE_ABILITIES.length; i++) {
      const id = scrollAbility(i * 77, known)!;
      expect(scrollAbility(i * 77, known)).toBe(id);
      expect(known).not.toContain(id);
      known.push(id);
    }
    expect(scrollAbility(5, known)).toBeNull();
    let rare = 0;
    for (let i = 0; i < 400; i++) if (SCROLL_ABILITIES.includes(scrollAbility(i, [])!)) rare++;
    expect(rare / 400).toBeGreaterThan(0.65);
  });
  it('learnt abilities fill the empty places, trade places, and are kept', () => {
    const m = new Map<string, string>();
    const store = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => (m.set(k, v), true), remove: (k: string) => void m.delete(k) };
    const p = new Profile(store as never);
    expect(p.learn('dashcut')).toBe(true);
    expect(p.learn('dashcut')).toBe(false);
    p.learn('bomb');
    p.learn('blink');
    expect(p.data.equip).toEqual(['dashcut', 'bomb']);
    p.ready(0, 'bomb');
    expect(p.data.equip).toEqual(['bomb', 'dashcut']);
    const again = new Profile(store as never);
    again.load();
    expect(again.data).toEqual(p.data);
  });
});

describe('keys and moving', () => {
  it('Shift is the first ability now, also for old settings, without taking a key someone set', () => {
    expect(DEFAULT_SETTINGS.bindings.ability1).toContain('ShiftLeft');
    expect(DEFAULT_SETTINGS.bindings.sprint).not.toContain('ShiftLeft');
    const old = JSON.parse(JSON.stringify(DEFAULT_SETTINGS));
    delete old.bindings.ability1;
    delete old.bindings.ability2;
    old.bindings.sprint = ['ShiftLeft', 'KeyC'];
    old.bindings.jump = ['Space', 'Mouse3'];
    const s = sanitizeSettings(old);
    expect(s.bindings.sprint).toEqual(['KeyC']);
    expect(s.bindings.ability1).toEqual(['ShiftLeft']);
    expect(s.bindings.jump).toEqual(['Space', 'Mouse3']);
    expect(s.bindings.ability2).toEqual(['KeyE', 'Mouse4']);
  });
  it('no two default keys clash, and picking up may share its key with an ability', () => {
    const b = DEFAULT_SETTINGS.bindings;
    for (const [a, codes] of Object.entries(b)) for (const c of codes) expect(findConflict(b, a as never, c), `${a} ${c}`).toBeNull();
    expect(findConflict(b, 'jump', 'KeyE')).not.toBeNull();
  });
  it('walks 1.2 times as fast as before, and a lunge goes its way', () => {
    expect(WALK).toBeCloseTo(3.2 * 1.2);
    const p = new PlayerController();
    const world = { boxes: () => [], floors: () => [{ x0: -99, x1: 99, z0: -99, z1: 99, y: 0 }], terrain: () => 0, ceilings: () => [] };
    [p.x, p.y, p.z] = [0, 0, 0];
    p.lunge(1, 0, 20, 0.25);
    for (let i = 0; i < 30; i++) p.step(DT, { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false } as never, world as never);
    expect(p.x).toBeCloseTo(5, 0);
    expect(p.lunging).toBe(false);
  });
});
