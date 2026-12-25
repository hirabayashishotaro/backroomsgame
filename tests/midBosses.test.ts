import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { PASSIVE, PASSIVE_IDS, PASSIVES, passiveOf } from '../src/abilities/passiveDefs';
import { passiveIcon } from '../src/abilities/abilityIcons';
import { EntitySystem, type Host } from '../src/entities/entitySystem';
import { atBack, findSpot, MID_IDS, midFromKey, midKey, MASTER_P, MIDS, pickMid, SWARM } from '../src/entities/midDefs';
import { wideAt, type SpotWorld } from '../src/entities/midSpots';
import { PlayerController } from '../src/player/controller';
import { makeGenContext, resolveLevel } from '../src/levels/registry';
import { sampleTerrain } from '../src/world/terrain';
import { Profile } from '../src/systems/profile';
import { STYLES, volleyOf } from '../src/weapons/meleeMoves';
import { weaponOf } from '../src/weapons/weaponIndex';
import { creatureHint, creatureMesh } from '../src/entities/creature';
import type { WBox } from '../src/world/collision';
import texts from '../src/ui/ja.json';

const FLOOR = { x0: -200, z0: -200, x1: 200, z1: 200, y: 0 };
const flat = (boxes: WBox[] = [], floors = [FLOOR]) => ({ boxes: () => boxes, floors: () => floors });
const wall = (minX: number, maxX: number, minZ: number, maxZ: number, maxY = 9): WBox => ({ minX, maxX, minZ, maxZ, minY: 0, maxY });

function setup(guard: 'full' | 'met' | null = 'full', world = flat()) {
  const p = new PlayerController();
  const audio = new Proxy({}, { get: () => () => {} }) as Host['audio'];
  const log = { hits: [] as Array<{ dmg: number; name: string }>, killed: [] as string[], slow: 0, ink: 0, leech: 0 };
  const ents = new EntitySystem({
    fx: new THREE.Group(), toRender: (x, z) => [x, z], world, player: p, audio,
    rayWorld: (_x, y, _z, _dx, dy, _dz, max) => (dy < 0 && y / -dy < max ? y / -dy : null),
    isSafe: () => false, spawnRange: () => [9, 20], isHazard: () => false, onPlayerHit: () => false, onSelfBlast: () => {}, onRangedHit: () => false, catches: () => false,
    onMidHit: (dmg, _from, name) => (log.hits.push({ dmg, name }), guard),
    onSlow: (t) => (log.slow = t), onInk: (t) => (log.ink = t),
    onSeen: () => {}, onKilled: (_k, _at, _n, _g, _b, mid) => void log.killed.push(mid!), onHit: () => {}, onLeech: (h) => (log.leech += h), onDeed: () => {}, onBossMove: () => {},
  });
  const run = (s: number, each?: () => void) => {
    for (let t = 0; t < s; t += 1 / 60) (each?.(), ents.update(1 / 60));
  };
  return { ents, p, log, run };
}
const pistol = weaponOf('pistol');

describe('mid-bosses', () => {
  it('each has three motions (the master four), its own passive, a body, words and an emblem', () => {
    expect(MID_IDS).toHaveLength(8);
    expect(new Set(MID_IDS.map(passiveOf)).size).toBe(8);
    expect(PASSIVE_IDS).toHaveLength(8);
    for (const id of MID_IDS) {
      expect(MIDS[id].moves).toHaveLength(id === 'goblin' ? 4 : 3);
      expect(midFromKey(midKey(id))).toBe(id);
      expect(creatureMesh({ key: midKey(id), kind: 'mid' }).children.length).toBeGreaterThan(0);
      expect(creatureHint({ key: midKey(id), kind: 'mid' })).toBe(MIDS[id].hint);
      expect((texts as Record<string, string>)['omen.mid.' + id]).toBeTruthy();
    }
    for (const id of PASSIVE_IDS) {
      expect(passiveIcon(id)).not.toMatch(/<text/);
      expect(PASSIVES[id].desc).toBeTruthy();
    }
  });

  it('only fliers come over an abyss', () => {
    for (let i = 0; i < 40; i++) expect(MIDS[pickMid(() => i / 40, true)].flier).toBe(true);
    expect(new Set(Array.from({ length: 70 }, (_, i) => pickMid(() => i / 70, false))).size).toBe(8);
    // The master is far rarer than any other.
    const n = Array.from({ length: 5000 }, (_, i) => pickMid(() => i / 5000, false)).filter((id) => id === 'goblin').length / 5000;
    expect(n).toBeCloseTo(MASTER_P, 2);
  });

  it('every motion of every one can hurt (or slow, or blind) whoever stands still', () => {
    for (const id of MID_IDS)
      for (const move of MIDS[id].moves) {
        const { ents, p, log, run } = setup();
        ents.mids.only = move;
        ents.spawnMid(id, 0, 0, -9);
        // (Never facing it, so that the runner's blow lands.)
        run(16, () => {
          const e = ents.entities[0];
          if (e) p.yaw = Math.atan2(e.body.x - p.x, e.body.z - p.z);
          p.x = p.z = p.y = 0;
          p.kx = p.kz = 0;
        });
        expect(log.hits.length + log.slow + log.ink, `${id}/${move}`).toBeGreaterThan(0);
        for (const h of log.hits) expect(h.dmg, `${id}/${move}`).toBeLessThanOrEqual(60);
      }
  });

  it('the runner is only hurt from behind; met face to face, it is the one that suffers', () => {
    const { ents, p, log, run } = setup();
    ents.spawnMid('dashman', 0, 0, -6);
    run(0.3);
    const e = ents.entities[0];
    const hp = e.brain.hp;
    ents.damage(e, pistol, 50, false, [0, 1, -6]);
    expect(e.brain.hp).toBe(hp);
    e.mid!.yaw += Math.PI;
    e.mid!.track = false;
    run(1 / 60);
    ents.damage(e, pistol, 50, false, [0, 1, -6]);
    expect(e.brain.hp).toBeCloseTo(hp - 50);
    e.mid!.track = true;
    let stunned = false;
    run(20, () => {
      p.yaw = Math.atan2(-(e.body.x - p.x), -(e.body.z - p.z));
      p.x = p.z = 0;
      stunned ||= e.mid!.stun > 0;
    });
    expect(stunned).toBe(true);
    expect(log.hits).toHaveLength(0);
    expect(e.brain.hp).toBeLessThan(hp - 50);
    expect(atBack(0, 0, 0, 0, 5)).toBe(true);
    expect(atBack(0, 0, 0, 0, -5)).toBe(false);
  });

  it('the black cloak is healed by a blow that gets through, not by one held off', () => {
    for (const guard of ['full', null] as const) {
      const { ents, p, log, run } = setup(guard);
      ents.mids.only = 'reap';
      ents.spawnMid('ghost', 0, 0, -5);
      run(0.2);
      const e = ents.entities[0];
      e.brain.hp = 500;
      let whole = false;
      run(12, () => {
        p.x = p.z = p.y = 0;
        whole ||= e.brain.hp === e.maxHp;
      });
      expect(log.hits.length).toBeGreaterThan(0);
      expect(whole).toBe(guard === 'full');
    }
  });

  it('the slow red ball of light burns what it meets six times over, then is gone', () => {
    const { ents, p, run } = setup();
    ents.spawnMid('ghost', 0, 0, -6);
    const e = ents.entities[0];
    e.brain.hp = e.maxHp;
    const cut = STYLES.fist.secret!.hot.cuts[0];
    const def = volleyOf(weaponOf('fist'), cut.shots!, cut.power, 0xff5020);
    ents.shootFrom(def);
    const seen = new Set<number>();
    run(3, () => {
      e.mid!.pack.wait = 9;
      [e.mid!.body.x, e.mid!.body.y, e.mid!.body.z] = [0, 0, -6];
      p.x = p.z = p.y = 0;
      seen.add(Math.round(e.brain.hp));
    });
    expect(seen.size).toBe(1 + cut.shots!.def.multi!.hits);
    expect(e.maxHp - e.brain.hp).toBeGreaterThan(def.damage * cut.shots!.def.multi!.hits - 1);
  });

  it('the master turns shots aside from the front and sends them back; not while he breathes, nor from behind', () => {
    const { ents, p, log, run } = setup();
    ents.spawnMid('goblin', 0, 0, -8);
    const e = ents.entities[0];
    const m = e.mid!;
    const still = () => {
      m.pack.wait = 9;
      [m.body.x, m.body.y, m.body.z] = [0, 0, -8];
      p.x = p.z = p.y = 0;
    };
    m.pack.awake = true;
    run(0.5, still);
    const shoot = () => ents.hitscan(pistol, [0, 0.5, 0], [0, 0, -1]);
    const hp = e.brain.hp;
    shoot();
    expect(e.brain.hp).toBe(hp);
    run(0.6, still);
    expect(log.hits.map((h) => h.name)).toEqual([MIDS.goblin.name]);
    // A flying shot as well.
    ents.launch({ ...pistol, kind: 'projectile', speed: 40 }, [0, 0.5, 0], [0, 0, -1], new THREE.Vector3());
    run(0.6, still);
    expect(e.brain.hp).toBe(hp);
    // Out of breath, or from behind: it goes home.
    m.pose = 'down';
    shoot();
    expect(e.brain.hp).toBeLessThan(hp);
    const now = e.brain.hp;
    m.pose = 'rest';
    m.yaw = 0;
    shoot();
    expect(e.brain.hp).toBeLessThan(now);
    // Blows always do.
    m.yaw = Math.PI;
    const last = e.brain.hp;
    ents.damage(e, weaponOf('axe'), 50, false, [0, 1, -8]);
    expect(e.brain.hp).toBeLessThan(last);
  });

  it('a fly slips out of your aim, but not for ever', () => {
    const { ents, p, run } = setup();
    ents.spawnMid('flies', 0, 0, -5);
    const pack = ents.entities[0].mid!.pack;
    pack.awake = true;
    const aim = () => {
      const m = ents.entities[0].mid!.body;
      p.yaw = Math.atan2(-(m.x - p.x), -(m.z - p.z));
      p.pitch = Math.atan2(m.y + 0.2 - p.y - p.eye, Math.hypot(m.x - p.x, m.z - p.z));
    };
    const slip = ents.entities[0].mid!.slip;
    let slips = 0;
    let was = 0;
    let first = -1;
    let t = 0;
    run(6, () => {
      pack.wait = 9; // no attacks
      p.x = p.z = p.y = 0;
      if (slip.t > was) {
        slips++;
        if (first < 0) first = t;
      }
      was = slip.t;
      t += 1 / 60;
      aim();
    });
    expect(first).toBeGreaterThan(0.12);
    expect(slips).toBeGreaterThanOrEqual(4);
    expect(slips).toBeLessThanOrEqual(8);
  });

  it('eight flies share one bar; each falls to a single blow, and only the last one counts', () => {
    const { ents, log, run } = setup();
    ents.spawnMid('flies', 0, 0, -12);
    run(0.2);
    expect(ents.entities).toHaveLength(SWARM);
    for (let n = SWARM; n > 0; n--) {
      expect(ents.midNow!.health).toBeCloseTo(n / SWARM);
      expect(log.killed).toHaveLength(0);
      ents.damage(ents.entities.find((e) => e.brain.hp > 0)!, pistol, 1, false, [0, 1, 0]);
    }
    expect(log.killed).toEqual(['flies']);
    expect(ents.midNow).toBeNull();
    run(1);
    expect(ents.entities).toHaveLength(0);
  });

  it('loses you after a while and is gone', () => {
    const { ents, p, run } = setup();
    ents.spawnMid('ghost', 0, 0, -8);
    run(1);
    expect(ents.midNow!.awake).toBe(true);
    run(18, () => ((p.x = 90), (p.z = 0)));
    expect(ents.entities).toHaveLength(0);
  });

  it('gives back a little of what you deal, if you wear that passive', () => {
    const { ents, log, run } = setup();
    ents.spawnMid('octopus', 0, 0, -8);
    run(0.2);
    ents.damage(ents.entities[0], pistol, 100, false, [0, 1, 0]);
    expect(log.leech).toBe(0);
    ents.drink = PASSIVE.siphon;
    ents.damage(ents.entities[0], pistol, 100, false, [0, 1, 0]);
    expect(log.leech).toBeCloseTo(100 * PASSIVE.siphon);
  });
});

describe('places for mid-bosses', () => {
  it('open ground is wide, a corridor or a low room is not', () => {
    expect(wideAt(flat(), 0, 0, 2)).toBe(0);
    expect(wideAt(flat([wall(-200, 200, -2.2, -2), wall(-200, 200, 2, 2.2)]), 0, 0, 2)).toBeNull();
    expect(wideAt({ ...flat(), ceilings: () => [{ ...FLOOR, y: 2.6 }] }, 0, 0, 2)).toBeNull();
    expect(wideAt(flat([], [])  , 0, 0, 2)).toBeNull();
  });

  it('even the narrowest levels open out somewhere near every arrival', () => {
    for (const id of ['2', '4.3', '14', '27', '139', '222']) {
      const L = resolveLevel(id);
      const ctx = makeGenContext(31, L);
      const S = L.chunkSize;
      const cache = new Map<string, { b: WBox[]; f: typeof FLOOR[]; c: typeof FLOOR[]; t: (x: number, z: number) => number | null }>();
      const at = (x: number, z: number) => {
        const [cx, cz] = [Math.floor(x / S), Math.floor(z / S)];
        const key = cx + ',' + cz;
        let d = cache.get(key);
        if (!d) {
          const raw = L.generator(ctx, cx, cz, 0);
          const [ox, oz] = [cx * S, cz * S];
          const move = (q: { x0: number; z0: number; x1: number; z1: number; y: number }) => ({ x0: q.x0 + ox, z0: q.z0 + oz, x1: q.x1 + ox, z1: q.z1 + oz, y: q.y });
          d = { b: raw.solids.map((b) => ({ ...b, minX: b.minX + ox, maxX: b.maxX + ox, minZ: b.minZ + oz, maxZ: b.maxZ + oz })), f: raw.floors.map(move), c: raw.ceilings.map(move), t: (x2, z2) => (raw.terrain ? sampleTerrain(raw.terrain, x2 - ox, z2 - oz) : null) };
          cache.set(key, d);
        }
        return d;
      };
      const w: SpotWorld = { boxes: (x, z) => at(x, z).b.filter((b) => x > b.minX - 1 && x < b.maxX + 1 && z > b.minZ - 1 && z < b.maxZ + 1), floors: (x, z) => at(x, z).f, ceilings: (x, z) => at(x, z).c, terrain: (x, z) => at(x, z).t(x, z) };
      let found = 0;
      for (let e = 0; e < 5; e++) {
        const a = L.arrival!(ctx, 100 + e * 77);
        let k = e * 1000;
        // (As in the game: a little search every 0.7 s, for a minute or so of standing still.)
        const rng = () => ((Math.sin(++k * 12.9898) * 43758.5453) % 1 + 1) % 1;
        if (findSpot(w, a, false, rng, () => true, 6000)) found++;
      }
      expect(found, id).toBeGreaterThanOrEqual(3);
    }
  });
});

describe('passives', () => {
  const step = (p: PlayerController, w: ReturnType<typeof flat>, o: { jump?: boolean; hold?: boolean; forward?: number }) => p.step(1 / 60, { forward: o.forward ?? 0, strafe: 0, sprint: false, crouch: false, jump: !!o.jump, hold: o.hold }, w);

  it('holding jump hangs in the air for about five seconds', () => {
    const air = (hover: boolean, hold: boolean) => {
      const p = new PlayerController();
      p.gift.hover = hover;
      step(p, flat(), { jump: true, hold });
      let t = 0;
      while (!p.grounded && t < 20) (step(p, flat(), { hold }), (t += 1 / 60));
      return t;
    };
    expect(air(false, true)).toBeLessThan(1);
    expect(air(true, false)).toBeLessThan(1);
    expect(air(true, true)).toBeGreaterThan(5);
    expect(air(true, true)).toBeLessThan(6.5);
  });

  it('climbs a wall a little, and leaps off it', () => {
    const w = flat([wall(-5, 5, -1.5, -1)]);
    const top = (gift: boolean) => {
      const p = new PlayerController();
      p.gift.wall = gift;
      step(p, w, { jump: true, forward: 1 });
      let y = 0;
      for (let i = 0; i < 200 && !p.grounded; i++) (step(p, w, { forward: 1 }), (y = Math.max(y, p.y)));
      return y;
    };
    expect(top(false)).toBeLessThan(1.2);
    expect(top(true)).toBeGreaterThan(3.5);
    expect(top(true)).toBeLessThan(6);
    const p = new PlayerController();
    p.gift.wall = true;
    p.z = -0.65;
    step(p, w, { jump: true });
    for (let i = 0; i < 20; i++) step(p, w, {});
    const y = p.y;
    step(p, w, { jump: true });
    for (let i = 0; i < 15; i++) step(p, w, {});
    expect(p.y).toBeGreaterThan(y + 0.6);
    expect(p.z).toBeGreaterThan(-0.2);
  });

  it('are kept, worn two at a time and swapped; old profiles have none', () => {
    const m = new Map<string, string>();
    const kv = { get: (k: string) => m.get(k) ?? null, set: (k: string, v: string) => void m.set(k, v), remove: (k: string) => void m.delete(k) } as never;
    m.set('profile', JSON.stringify({ skin: 'suit', passives: ['swift', 'nonsense'], worn: ['nonsense'] }));
    const p = new Profile(kv);
    p.load();
    expect(p.data.passives).toEqual(['swift']);
    expect(p.data.worn).toEqual([null, null]);
    expect(p.gain('hover')).toBe(true);
    expect(p.gain('hover')).toBe(false);
    p.wear(1, 'swift');
    expect(p.data.worn).toEqual(['hover', 'swift']);
    p.wear(0, 'swift');
    expect(p.data.worn).toEqual(['swift', 'hover']);
    const q = new Profile(kv);
    q.load();
    expect(q.data.worn).toEqual(['swift', 'hover']);
  });
});
