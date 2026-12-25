import { describe, expect, it } from 'vitest';
import { abilityOf, allAbilities, BASE_ABILITIES, bossPart, isAbility, scrollAbility, SCROLL_ABILITIES, seenAbility, type AbilityId } from '../src/abilities/abilityDefs';
import { Abilities } from '../src/abilities/cast';
import { DEFAULT_SETTINGS, findConflict, sanitizeSettings } from '../src/core/settings';
import { WEAPONS } from '../src/weapons/weaponDefs';
import { bladeOf, Command, Fighter, FINGER, fingerOf, COST, GUARD, guards, meetsGuard, meleeClass, STYLES, type Act, type FightInput, type MeleeClass } from '../src/weapons/meleeMoves';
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
  it('a guard meets only what comes from the front half; the back of whoever guards takes it in full', () => {
    // (Looking along -z.)
    expect([[0, -5], [4, -1], [-4, -1], [3, 0]].map((q) => meetsGuard(q as [number, number], 0, -1))).toEqual([true, true, true, true]);
    expect([[0, 5], [4, 1]].map((q) => meetsGuard(q as [number, number], 0, -1))).toEqual([false, false]);
    expect(meetsGuard(null, 0, -1)).toBe(true);
    const f = new Fighter();
    expect(f.blow(30, false)).toBeNull();
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    const g = f.gauge;
    expect(f.blow(30, false)).toBe('behind');
    expect(f.gauge).toBe(g);
    run(f, 'sword', 0.03, {});
    expect(f.open).toBe(true);
    expect(f.blow(30, false)).toBeNull(); // not even at the right moment
    expect(f.blow(30)).toBe('just');
  });
  it('every gun guards like a blade does, without the blade of light, and shoots straighter for it', () => {
    const f = new Fighter();
    const step = (o: object = {}) => f.plain(DT, { guardPress: false, guardHeld: false, grounded: true, ...o });
    expect(step({ guardPress: true, guardHeld: true })).toEqual([{ k: 'guard' }]);
    for (let i = 0; i < 30; i++) step({ guardHeld: true });
    expect(f.blow(10)).toBe('guard');
    for (let i = 0; i < 30; i++) step({ guardHeld: true });
    step();
    expect(f.guarding).toBe(false);
    expect(f.blow(10)).toBe('just');
    for (const id of ['pistol', 'magnum', 'rocket', 'shotgun', 'laser', 'axe'] as WeaponId[]) expect(guards(id), id).toBe(true);
    expect(guards('fist')).toBe(true);
    expect(guards('staff')).toBe(false);
    for (let i = 0; i < 400; i++) {
      const g = weaponGenome(`gun:${i}`);
      if (meleeClass(g.id)) continue;
      expect(guards(g.id), g.family).toBe(true);
      if (g.def.kind !== 'beam') expect(g.def.adsSpread, g.family).toBeLessThan(g.def.hipSpread);
      if (g.family === 'sniper') expect([4, 6, 8]).toContain(g.def.scope);
    }
  });
  it('what seeks its own way is weak: a whole swarm is worth a few plain shots', () => {
    const total = (m: { cuts: { power: number; shots?: { n: number; def: { home?: number } } }[] }) => m.cuts.reduce((q, c) => q + (c.shots?.def.home ? c.power * c.shots.n : 0), 0);
    for (const S of Object.values(STYLES)) {
      expect(total(S.rise)).toBeLessThan(3.5);
      if (S.blade?.def.home) expect(S.blade.power * S.blade.n).toBeLessThan(3.5);
    }
  });
  it('a blow on the guard costs gauge; let go just before it and it is thrown back; too early does nothing', () => {
    const f = new Fighter();
    expect(f.blow(30)).toBeNull();
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    const g = f.gauge;
    expect(f.blow(30)).toBe('guard');
    expect(f.gauge).toBeCloseTo(g - 30 * GUARD.hit);
    run(f, 'sword', 0.4, { guardHeld: true });
    run(f, 'sword', 0.03, {});
    expect(f.blow(30)).toBe('just');
    run(f, 'sword', 1, {});
    run(f, 'sword', 0.5, { guardHeld: true }, { guardPress: true });
    run(f, 'sword', 0.12, {});
    expect(f.blow(30)).toBeNull();
  });
  it('a blow is thrown back only in frames 1 to 5 after letting go, frames 4 to 8 after a tap, and not out of the stun', () => {
    const base: FightInput = { press: false, held: false, back: false, dashing: false, grounded: true, guardHeld: false, guardPress: false, breath: 100 };
    /** Frames of guard, then a blow `n` frames after it was let go; `hit` = a blow held off so many frames before that. */
    const after = (hold: number, n: number, dt = 1 / 60, prep?: (f: Fighter) => void) => {
      const f = new Fighter();
      prep?.(f);
      f.update(dt, 'sword', 0.4, { ...base, guardHeld: true, guardPress: true });
      for (let i = 1; i < hold; i++) f.update(dt, 'sword', 0.4, { ...base, guardHeld: true });
      for (let i = 0; i < n; i++) f.update(dt, 'sword', 0.4, base);
      return f.blow(20);
    };
    expect([0, 1, 2, 3, 4, 5, 6, 7].map((n) => after(20, n))).toEqual(['guard', 'just', 'just', 'just', 'just', 'just', null, null]);
    // A tap: held for one frame, it stays up for three.
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8].map((n) => after(1, n))).toEqual(['guard', 'guard', 'guard', 'just', 'just', 'just', 'just', 'just', null]);
    // As long on a slow machine as on a quick one.
    expect([1, 2, 3].map((n) => after(10, n, 1 / 30))).toEqual(['just', 'just', null]);
    expect([5, 10, 12].map((n) => after(40, n, 1 / 120))).toEqual(['just', 'just', null]);

    /** Held off a blow of 20 (9 frames of stun), lets go `wait` frames after it; a second one the moment the guard is down. */
    const chain = (wait: number, flow: boolean) => {
      const f = new Fighter();
      const go = (n: number, i: Partial<FightInput>) => {
        for (let k = 0; k < n; k++) f.update(1 / 60, 'sword', 0.4, { ...base, ...i });
      };
      const up = () => (go(1, { guardHeld: true, guardPress: true }), go(5, { guardHeld: true }));
      up();
      if (flow) {
        go(1, {});
        expect(f.blow(20)).toBe('just');
        up();
      }
      expect(f.blow(20)).toBe('guard');
      go(wait, { guardHeld: true });
      let n = 0;
      while (f.guarding && n++ < 40) go(1, {});
      return [f.blow(20), wait + n];
    };
    // Pinned behind the guard until the stun ends, and nothing is thrown back in the three frames after it.
    expect(chain(0, false)).toEqual([null, 9]);
    expect(chain(10, false)[0]).toBeNull();
    expect(chain(14, false)[0]).toBe('just');
    expect(chain(0, true)[0]).toBe('just');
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
  it('attack while guarding lets a blade of light go; bare hands shoot from a finger, and the guard stays up', () => {
    const f = new Fighter();
    run(f, 'axe', 0.2, { guardHeld: true }, { guardPress: true });
    expect(run(f, 'axe', 0.1, { guardHeld: true }, { press: true, held: true }).filter((x) => x.k === 'blade')).toHaveLength(1);
    expect(f.guarding).toBe(false);
    const b = new Fighter();
    expect(run(b, 'fist', 0.2, { guardHeld: true }, { guardPress: true })).toEqual([{ k: 'guard' }]);
    const g = b.gauge;
    expect(run(b, 'fist', 0.1, { guardHeld: true }, { press: true, held: true })).toEqual([{ k: 'finger' }]);
    expect(b.guarding).toBe(true);
    expect(b.gauge).toBeLessThan(g - FINGER.gauge);
    expect(b.blow(10)).toBe('guard');
    // One press, one shot; never a punch from behind the guard.
    expect(run(b, 'fist', 0.5, { guardHeld: true, held: true })).toEqual([]);
    const shot = fingerOf(WEAPONS.fist);
    expect(shot.kind).toBe('hitscan');
    expect(shot.damage).toBeCloseTo(30, 0);
  });
  it("bare hands' command: left and right together, then forward and attack", () => {
    const play = (steps: string[]) => {
      const c = new Command();
      let was = '';
      return steps.map((s) => {
        const r = c.update(DT, { left: s.includes('A'), right: s.includes('D'), back: s.includes('S'), fwdPress: s.includes('W') && !was.includes('W'), press: s.includes('x') });
        was = s;
        return r;
      }).filter(Boolean);
    };
    const hold = (s: string, n: number) => Array.from({ length: n }, () => s);
    expect(play([...hold('AD', 5), ...hold('', 5), ...hold('W', 5), 'Wx'])).toEqual(['go']);
    expect(play([...hold('AD', 5), 'ADWx'])).toEqual(['go']);
    // The click a hair before forward.
    expect(play([...hold('AD', 5), 'x', '', 'W'])).toEqual(['wait', 'wait', 'go']);
    // A plain click after all.
    expect(play([...hold('AD', 5), 'x', ...hold('', 12)]).pop()).toBe('late');
    // Back just before the two: the burning one.
    expect(play([...hold('S', 5), ...hold('', 5), ...hold('AD', 5), 'W', 'Wx'])).toEqual(['hot']);
    expect(play([...hold('S', 5), 'SAD', 'AD', 'W', 'Wx'])).toEqual(['hot']);
    expect(play([...hold('S', 5), ...hold('', 30), ...hold('AD', 5), 'W', 'Wx'])).toEqual(['go']);
    // All of it within 0.4 s of the two going down, however long they are held.
    expect(play([...hold('AD', 15), ...hold('W', 7), 'Wx'])).toEqual(['go']);
    expect(play([...hold('AD', 15), ...hold('W', 12), 'Wx'])).toEqual([]);
    expect(play([...hold('AD', 40), 'ADW', 'ADWx'])).toEqual([]);
    // Running and swerving never sets it off; nor does one side alone, or being too slow.
    expect(play([...hold('WA', 5), 'WAD', ...hold('WD', 3), 'WDx'])).not.toContain('go');
    expect(play([...hold('A', 5), ...hold('D', 5), 'W', 'Wx'])).toEqual([]);
    expect(play([...hold('AD', 5), ...hold('', 60), 'W', 'Wx'])).toEqual([]);

    const f = new Fighter();
    const acts = run(f, 'fist', 0.4, {}, { secret: 'go' });
    expect(acts.map((a) => a.k)).toEqual(['start', 'cut']);
    expect(acts[0]).toMatchObject({ cost: 0 });
    expect(run(new Fighter(), 'fist', 0.5, {}, { secret: 'hot', breath: 0 }).map((a) => a.k)).toEqual(['start', 'cut']);
    expect(run(new Fighter(), 'sword', 0.4, {}, { secret: 'go' })).toEqual([]);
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
      // (Seekers are weak one by one: the whole flight counts.)
      expect(b.damage * (b.home ? STYLES[cls].blade!.n : 1)).toBeGreaterThan(def.damage);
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
  it('an ability just put at the ready waits twice as long; going back and forth does not help', () => {
    const a = new Abilities({} as never);
    a.swapped(['dashcut', null], ['dashcut', 'bomb']);
    expect(a.left('dashcut')).toBe(0);
    expect([a.left('bomb'), a.full('bomb')]).toEqual([12, 12]);
    expect(a.use('bomb')).toBe(false);
    a.swapped(['dashcut', 'bomb'], ['bomb', 'dashcut']); // only the places traded
    expect(a.left('dashcut')).toBe(0);
    a.swapped(['bomb', 'dashcut'], ['blink', 'dashcut']);
    a.swapped(['blink', 'dashcut'], ['bomb', 'dashcut']);
    expect(a.left('bomb')).toBe(12);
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
