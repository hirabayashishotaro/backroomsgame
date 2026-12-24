import { describe, expect, it } from 'vitest';
import { abilityOf, allAbilities, BASE_ABILITIES, bossPart, isAbility, scrollAbility, SCROLL_ABILITIES, seenAbility, type AbilityId } from '../src/abilities/abilityDefs';
import { DEFAULT_SETTINGS, findConflict, sanitizeSettings } from '../src/core/settings';
import { bladeOf, Fighter, COST, GUARD, meleeClass, STYLES, type Act, type FightInput, type MeleeClass } from '../src/weapons/meleeMoves';
import { weaponOf } from '../src/weapons/weaponIndex';
import { weaponGenome } from '../src/weapons/weaponGenome';
import type { WeaponId } from '../src/weapons/weaponDefs';
import { relicMoves } from '../src/weapons/relicDefs';
import { Stats } from '../src/player/stats';
import { abilityIcon, iconArt } from '../src/abilities/abilityIcons';
import { Profile } from '../src/systems/profile';
import { PlayerController, WALK } from '../src/player/controller';

const none: FightInput = { press: false, held: false, guardPress: false, guardHeld: false, back: false, dashing: false, grounded: true, breath: 100 };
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
  it('the guard lasts as long as its gauge, ends whenever you let go, and fills again', () => {
    const f = new Fighter();
    run(f, 'sword', 3, { guardHeld: true }, { guardPress: true });
    expect(f.guarding).toBe(true);
    run(f, 'sword', 0.05, {});
    expect(f.guarding).toBe(false);
    const g = f.gauge;
    // No wait before it can be raised again
    run(f, 'sword', 0.05, { guardHeld: true }, { guardPress: true });
    expect(f.guarding).toBe(true);
    expect(f.gauge).toBeLessThan(g);
    run(f, 'sword', 9, { guardHeld: true });
    expect(f.guarding).toBe(false);
    run(f, 'sword', 8, {});
    expect(f.gauge).toBe(100);
  });
  it('a blow on the guard costs gauge; let go just before it and it is thrown back; too early does nothing', () => {
    const f = new Fighter();
    expect(f.blow(30)).toBeNull();
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    const g = f.gauge;
    expect(f.blow(30)).toBe('guard');
    expect(f.gauge).toBeCloseTo(g - 30 * GUARD.hit);
    run(f, 'sword', 0.3, { guardHeld: true });
    run(f, 'sword', 0.1, {});
    expect(f.blow(30)).toBe('just');
    run(f, 'sword', 1, {});
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    run(f, 'sword', 0.4, {});
    expect(f.blow(30)).toBeNull();
    // A hair late
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    f.blow(10);
    expect(run(f, 'sword', 0.05, {}).some((a) => a.k === 'late')).toBe(true);
  });
  it('the big moves need dash gauge: without it, a plain cut', () => {
    expect(run(new Fighter(), 'sword', 0.05, { back: true }, { press: true })).toContainEqual({ k: 'start', move: STYLES.sword.rise, cost: COST.rise });
    for (const i of [{ back: true }, { dashing: true }]) {
      const a = run(new Fighter(), 'sword', 0.05, { ...i, breath: 10 }, { press: true });
      expect(a.some((x) => x.k === 'short')).toBe(true);
      expect(starts(a)).toEqual(['']);
    }
    expect(new Stats().spend(200)).toBe(false);
  });
  it('holding forward: you run until the gauge is empty, walk until it is half full, and can insist before that', () => {
    const s = new Stats();
    const go = () => s.update(0.05, { running: s.canRun, drainMul: 0, difficulty: 'normal' });
    while (s.canRun) go();
    expect(s.stamina).toBe(0);
    s.push(); // nothing to run on
    expect(s.canRun).toBe(false);
    while (!s.canRun) {
      expect(s.stamina).toBeLessThan(50);
      go();
    }
    expect(s.stamina).toBeGreaterThanOrEqual(50);
    while (s.canRun) go();
    while (s.stamina < 20) go();
    expect(s.canRun).toBe(false);
    s.push();
    expect(s.canRun).toBe(true);
    for (let i = 0; i < 10; i++) go();
    expect(s.canRun).toBe(true);
    expect(s.stamina).toBeLessThan(20);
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
      expect(a.name && a.desc && iconArt(id as never) && a.cd > 0, id).toBeTruthy();
    }
    expect(isAbility('boss:nobody:nothing')).toBe(false);
    expect(isAbility('toString')).toBe(false);
    expect(bossPart('dashcut')).toBeNull();
    expect(seenAbility('dash', 'namahage')).toBe('dashcut');
  });
  it('the developer can choose everything, random bosses\' techniques included', () => {
    const all = allAbilities();
    // Every one has a drawing of its own (random bosses share theirs), without any writing.
    const art = all.filter((id) => !id.startsWith('boss:rnd')).map((id) => iconArt(id));
    expect(art.every(Boolean)).toBe(true);
    expect(new Set(art).size).toBe(art.length);
    for (const id of all) {
      expect(iconArt(id), id).toBeTruthy();
      expect(abilityIcon(id)).not.toMatch(/<text|NaN|undefined|[^\x00-\x7f]/);
    }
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
    // Upward: it rises, then falls back without flying on.
    p.lunge(0, 0, 0, 0.3, 32);
    let top = 0;
    for (let i = 0; i < 180; i++) {
      p.step(DT, { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false } as never, world as never);
      top = Math.max(top, p.y);
    }
    expect(top).toBeGreaterThan(9);
    expect(top).toBeLessThan(13);
    expect(p.y).toBe(0);
  });
});
