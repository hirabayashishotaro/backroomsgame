import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOOST, BOSSES, DEADLY, FATAL, MAX_HIT, MIGHTY, BOSS_IDS, bossDef, bossFromKey, bossKey, inZone, LOW, phaseOf, pickMove, SKY, struckBy, touches, type BossId, type Situation } from '../src/entities/bossDefs';
import { bossGenome, TECHS } from '../src/entities/bossGenome';
import { MOVES, movesOf } from '../src/entities/bossMoves';
import { applyPose, buildBossMesh, posesOf } from '../src/entities/bossModels';
import { shadeLook, wielded } from '../src/entities/bossShade';
import { formOf } from '../src/entities/bossElder';
import { BossSystem, type Boss, type BossHost, type Ball, type Side } from '../src/entities/bossSystem';
import { hurt, type BrainState } from '../src/entities/brain';
import { ENTITIES } from '../src/entities/entityDefs';
import { PlayerController } from '../src/player/controller';
import { Rng } from '../src/core/rng';

const R = 32;
/** Some of those put together at random. */
const RANDOM: BossId[] = Array.from({ length: 9 }, (_, i) => `rnd${1000 + i * 7919}` as const);
const ALL: BossId[] = [...BOSS_IDS, ...RANDOM];
const calm: Situation = { dist: 12, hp: 1, edge: 15, behind: false, still: 0, far: 0 };

function setup(id: BossId, o: { px?: number; pz?: number; wall?: number | null } = {}) {
  const player = new PlayerController();
  player.x = o.px ?? 0;
  player.z = o.pz ?? 14;
  player.grounded = true;
  const fx = new THREE.Group();
  const hits: number[] = [];
  const host = { fx, player, audio: { entityVoice() {}, bossNote() {} }, toRender: (x: number, z: number) => [x, z], rayWorld: () => o.wall ?? null, round: () => R, hurt: (d: number) => hits.push(d), spark() {} } as unknown as BossHost;
  const sys = new BossSystem(host);
  const boss = sys.create(id, 0, 0);
  boss.alpha = 1;
  return { sys, boss, player, fx, hits };
}
const busy = (s: BossSystem) => s.zones.length + s.waves.length + s.shots.length + s.beams.length + s.spots.length + s.rings.length + s.doubles.length;
const step = (s: BossSystem, b: Boss, hp = 1, dt = 1 / 30) => {
  const alive = s.update(b, hp, dt);
  s.updateHazards(dt);
  return alive;
};

describe('the bosses', () => {
  it('are far tougher than anything else and have 5 to 10 techniques, each with a script', () => {
    const most = Math.max(...Object.entries(ENTITIES).filter(([k]) => k !== 'boss' && k !== 'bug').map(([, e]) => e.hp));
    for (const id of BOSS_IDS) {
      const d = BOSSES[id];
      expect(d.hp).toBeGreaterThan(most * 2);
      expect(d.moves.length).toBeGreaterThanOrEqual(5);
      expect(d.moves.length).toBeLessThanOrEqual(10);
      expect(Object.keys(MOVES[id]).sort()).toEqual(d.moves.map((m) => m.id).sort());
      expect(bossFromKey(bossKey(id))).toBe(id);
    }
    expect(bossFromKey('chimera:3')).toBeNull();
  });

  it('say where each blow comes from, and hand over only what flies: shots and lobs, never blasts', () => {
    const got: Array<{ from: Side; ball?: Ball }> = [];
    const world = (z = 10) => {
      const o = setup('gunner', { pz: z });
      o.boss.script = null;
      o.sys.update(o.boss, 1, 0);
      o.sys.clear();
      got.length = 0;
      o.sys.host.hurt = (_d, from, ball) => (got.push({ from: from ?? null, ball }), true);
      return o;
    };
    const run = (s: BossSystem) => { for (let i = 0; i < 90; i++) s.updateHazards(1 / 60); };
    // A shot from the boss (at the origin; you stand at +z).
    const a = world();
    const mesh = new THREE.Group();
    a.sys.shot({ x: 0, y: 1, z: 0, aim: true, speed: 20, dmg: 10, r: 0.3, life: 3, burst: 3, mesh, color: 1 });
    run(a.sys);
    expect(got).toHaveLength(1);
    expect(got[0].from![1]).toBeLessThan(0);
    // A lob is a ball while it flies; once taken, it never lands.
    const lob = { shape: 'circle' as const, x: 0, z: 10, yaw: 0, r: 5, w: 0, warn: 1, dmg: 20, motion: 'lob' as const, from: [0, 3, 0] as [number, number, number], prop: () => new THREE.Group() };
    let landed = 0;
    const b = world();
    b.sys.host.hurt = (_d, from, ball) => {
      got.push({ from: from ?? null, ball });
      const f = ball!();
      expect(f.vz).toBeGreaterThan(0);
      expect(f.burst).toBeGreaterThan(0);
      return true;
    };
    b.sys.zone({ ...lob, then: () => landed++ });
    run(b.sys);
    expect([got.length, landed, b.sys.zones.length]).toEqual([1, 0, 0]);
    // Its blast, a wave and a mark on the ground: nothing to throw back.
    const c = world(13);
    c.sys.zone(lob);
    run(c.sys);
    c.sys.zone({ ...lob, z: 13, motion: undefined, prop: undefined, from: undefined });
    run(c.sys);
    expect(got).toHaveLength(2);
    expect(got.every((g) => !g.ball)).toBe(true);
    expect(got[1].from![1]).toBeLessThan(0); // (right under you: from the boss)
  });

  it('choose by the situation, never twice in a row, and use everything in the end', () => {
    for (const id of BOSS_IDS) {
      const d = BOSSES[id];
      const rng = new Rng(7);
      const count = (s: Situation) => {
        const n: Record<string, number> = {};
        const recent: string[] = [];
        for (let i = 0; i < 600; i++) {
          const m = pickMove(d, s, recent, () => rng.float());
          expect(m.id).not.toBe(recent[recent.length - 1]);
          recent.push(m.id);
          n[m.id] = (n[m.id] ?? 0) + 1;
        }
        return n;
      };
      const near = count({ ...calm, dist: 3 });
      const far = count({ ...calm, dist: 25, far: 8 });
      const low = count({ ...calm, hp: 0.2 });
      const melee = { saint: 'sweep', drifter: 'tail', clown: 'hammer', piper: 'kick', surfer: 'cutback', gunner: 'flank', sage: 'chain', elder: 'buck', shade: 'shotgun', griffin: 'talons', emperor: 'palms' }[id];
      expect(near[melee]).toBeGreaterThan((far[melee] ?? 0) + 100);
      const late = { saint: 'judgement', drifter: 'shoal', clown: 'spotlight', piper: 'horn', surfer: 'orbs', gunner: 'strafe', sage: 'golden', elder: 'thousand', shade: 'onslaught', griffin: 'coronation', emperor: 'mandate' }[id];
      expect(low[late]).toBeGreaterThan(40);
      expect(count(calm)[late] ?? 0).toBe(0);
      expect(new Set([near, far, low].flatMap(Object.keys)).size).toBe(d.moves.length);
    }
  });

  it('change at two points of their health', () => {
    expect([1, 0.7, 0.5, 0.34, 0.1].map((h) => phaseOf(h))).toEqual([0, 0, 1, 1, 2]);
  });

  it('marked ground covers what it shows', () => {
    const line = { shape: 'line' as const, x: 0, z: 0, yaw: 0, r: 10, w: 2 };
    expect(inZone(line, 0, -5)).toBe(true);
    expect(inZone(line, 0, 5)).toBe(false);
    expect(inZone(line, 2, -5)).toBe(false);
    expect(inZone({ ...line, yaw: Math.PI / 2 }, -5, 0)).toBe(true);
    const fan = { shape: 'fan' as const, x: 0, z: 0, yaw: 0, r: 8, w: 2 };
    expect(inZone(fan, 3, -5)).toBe(true);
    expect(inZone(fan, 5, -1)).toBe(false);
    expect(inZone({ ...fan, shape: 'circle' }, 0, 7)).toBe(true);
  });

  it('are large (but for one of human size), face -Z, stand on the floor and hold every pose', () => {
    for (const id of ALL) {
      const g = buildBossMesh(id);
      for (const [n, p] of Object.entries(posesOf(id))) {
        applyPose(g, id, p, 1.3, 0.4, 3);
        g.traverse((o) => expect([...o.position, ...o.scale, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite), id + n).toBe(true));
      }
      applyPose(g, id, {}, 0, 0, 0);
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g, true);
      const size = box.getSize(new THREE.Vector3());
      if (id === 'gunner' || id === 'shade') expect(size.y).toBeLessThan(2.3);
      else expect(Math.max(size.y, size.z)).toBeGreaterThan(5);
      expect(box.min.y, id).toBeGreaterThan(-0.4);
    }
  });

  it.each(ALL)('%s: every technique runs to its end at every phase, threatens a target that stands still, and leaves nothing behind', (id) => {
    const harmless: string[] = [];
    for (const m of bossDef(id).moves)
        for (const phase of [0, 1, 2]) {
          // At the distance the technique is meant for.
          const dist = [3, 6, 10, 14, 20].reduce((a, d) => (m.fit({ ...calm, dist: d, hp: 0.2 }) > m.fit({ ...calm, dist: a, hp: 0.2 }) ? d : a), 3);
          const { sys, boss, hits, fx, player } = setup(id, { pz: dist });
          boss.phase = phase;
          sys.begin(boss, m.id, movesOf(id)[m.id](sys, boss));
          let t = 0;
          while (boss.move === m.id && t < 20) {
            step(sys, boss);
            t += 1 / 30;
            expect(Math.hypot(boss.x, boss.z)).toBeLessThanOrEqual(R);
            player.kx = player.kz = 0;
          }
          expect(t, id + m.id).toBeLessThan(15);
          expect(t, id + m.id).toBeGreaterThan(1);
          for (let i = 0; i < 300; i++) sys.updateHazards(1 / 30);
          expect(busy(sys), id + m.id).toBe(0);
          expect(fx.children).toEqual([boss.mesh]);
          if (!hits.length) harmless.push(id + ':' + m.id + ':' + phase);
          // (A fist that takes two turns, and a rare blow that kills, are meant to do more.)
          for (const h of hits) if (!(id === 'emperor' && (h === DEADLY || (m.id === 'fist' && h === MIGHTY)))) expect(h, id + m.id).toBeLessThan(40);
        }
    expect(harmless).toEqual([]);
  }, 20000);

  it.each(ALL)('%s: never strikes without warning: nothing hurts in the first 0.4 s of a technique', (id) => {
      for (const m of bossDef(id).moves) {
        const { sys, boss, hits } = setup(id, { pz: 6 });
        boss.phase = 2;
        sys.begin(boss, m.id, movesOf(id)[m.id](sys, boss));
        for (let t = 0; t < 0.4; t += 1 / 30) step(sys, boss);
        expect(hits, id + m.id).toEqual([]);
      }
  });

  it('raised strength makes every hit harder for a while, up to a limit, and wears off', () => {
    const { sys, boss, hits, player } = setup('surfer', { pz: 20 });
    const strike = (dmg: number) => {
      hits.length = 0;
      for (let i = 0; i < 40; i++) sys.updateHazards(1 / 30);
      sys.hit(dmg);
      return hits[0];
    };
    player.grounded = false;
    player.y = 3;
    boss.rest = 999;
    step(sys, boss);
    expect(strike(20)).toBe(20);
    boss.boost = BOOST.time;
    step(sys, boss);
    expect(strike(20)).toBeCloseTo(20 * BOOST.power);
    expect(strike(45)).toBe(MAX_HIT);
    for (let t = 0; t < BOOST.time + 1; t += 1 / 30) step(sys, boss);
    expect(strike(20)).toBe(20);
    expect(BOSSES.surfer.moves.find((m) => m.id === 'boost')!.fit({ ...calm, boosted: true })).toBe(0);
  });

  it('the ball of darkness can be outrun, and the great wave leaves a gap', () => {
    const a = setup('surfer', { pz: 12 });
    a.sys.begin(a.boss, 'abyss', MOVES.surfer.abyss(a.sys, a.boss));
    for (let t = 0; t < 4; t += 1 / 30) {
      const mark = a.sys.zones[0];
      // Run straight out of the mark, and jump the ring that follows.
      if (mark && !mark.struck && Math.hypot(a.player.x - mark.x, a.player.z - mark.z) < 10) a.player.x += 5 / 30;
      a.player.grounded = !!mark && !mark.struck;
      a.player.y = a.player.grounded ? 0 : 1;
      step(a.sys, a.boss);
    }
    expect(a.hits).toEqual([]);
    const w = setup('surfer', { pz: 12 });
    w.sys.begin(w.boss, 'tsunami', MOVES.surfer.tsunami(w.sys, w.boss));
    const row: number[] = [];
    for (let t = 0; t < 6; t += 1 / 30) {
      step(w.sys, w.boss);
      for (let x = -28; x <= 28; x++) if (w.sys.zones.some((z) => inZone(z, x, 12))) row[x + 40] = 1;
    }
    const covered = row.filter(Boolean).length;
    expect(covered).toBeGreaterThan(35);
    expect(covered).toBeLessThan(57);
  });

  it('rings can be jumped and beams are stopped by cover', () => {
    const a = setup('drifter', { pz: 8 });
    a.sys.wave(0, 0);
    for (let i = 0; i < 90; i++) {
      a.player.y = 1;
      a.player.grounded = false;
      a.sys.updateHazards(1 / 30);
    }
    expect(a.hits).toEqual([]);
    const beam = { yaw: Math.PI, turn: 0, warn: 0.1, dur: 1, len: 60, w: 0.6, y: 4, dmg: 20, color: 0xffffff };
    const b = setup('saint', { pz: 12, wall: 5 });
    b.sys.beam(b.boss, beam);
    for (let i = 0; i < 60; i++) b.sys.updateHazards(1 / 30);
    expect(b.hits).toEqual([]);
    const c = setup('saint', { pz: 12 });
    c.sys.beam(c.boss, beam);
    for (let i = 0; i < 60; i++) c.sys.updateHazards(1 / 30);
    expect(c.hits.length).toBeGreaterThan(0);
  });

  /** Hits taken by someone who hangs at height `y` while one technique runs. */
  const hang = (id: BossId, move: string, y: number, times = 4) => {
    let n = 0;
    for (let i = 0; i < times; i++) {
      const a = setup(id, { pz: 7 });
      Object.assign(a.player, { y, grounded: y === 0 });
      a.boss.phase = 1;
      a.boss.alpha = 1;
      a.boss.rest = 999;
      a.sys.begin(a.boss, move, movesOf(id)[move](a.sys, a.boss));
      for (let t = 0; t < 9; t += 1 / 30) {
        a.boss.rest = 999;
        step(a.sys, a.boss, 0.5);
      }
      n += a.hits.length;
    }
    return n;
  };

  it('what falls, flashes down or flies reaches you up in the air as well', () => {
    const sky: Partial<Record<BossId, string[]>> = {
      saint: ['stars', 'rain', 'gaze', 'starfall', 'judgement'],
      drifter: ['ribs', 'shoal'],
      clown: ['juggle', 'cards', 'balloons', 'spotlight'],
      piper: ['notes', 'spiral'],
      surfer: ['spray', 'cutter', 'orbs'],
      gunner: ['burst', 'dive', 'bubbles'],
      sage: ['pillar'],
      elder: ['skyrun', 'gallop'],
      shade: ['pistol', 'rocket', 'staff', 'dashcut', 'blades', 'skystep'],
      griffin: ['fireball', 'breath', 'feathers', 'skyfire', 'stoop', 'coronation'],
      emperor: ['counter', 'blackbolt', 'beads', 'fret', 'mandate'],
    };
    for (const [id, moves] of Object.entries(sky)) for (const move of moves ?? []) expect(hang(id as BossId, move, 9), `${id} ${move}`).toBeGreaterThan(0);
  }, 20000);

  it('what runs along the ground can still be leapt over', () => {
    for (const [id, move] of [['drifter', 'sonar'], ['drifter', 'tail'], ['drifter', 'charge'], ['piper', 'horn'], ['sage', 'sweep'], ['clown', 'boxes']] as const) expect(hang(id, move, 6, 1), move).toBe(0);
  });

  it('strikes have a height: the ground, a blow, a blast, the whole sky', () => {
    const z = { shape: 'circle' as const, x: 0, z: 0, yaw: 0, r: 5, w: 0 };
    const at = (x: number, y: number) => ({ x, y, z: 0, r: 0, h: 1.8 });
    expect([1, 3, 20].map((y) => struckBy(z, at(1, y), LOW))).toEqual([true, false, false]);
    expect([1, 3, 20].map((y) => struckBy(z, at(1, y), 6))).toEqual([true, true, false]);
    expect([1, 3, 20].map((y) => struckBy(z, at(1, y), SKY))).toEqual([true, true, true]);
    expect(struckBy(z, at(7, 3), SKY)).toBe(false);
    // A blast is round: high over its middle it reaches farther than high over its edge.
    expect(struckBy(z, at(0, 5), 0, true)).toBe(true);
    expect(struckBy(z, at(4, 5), 0, true)).toBe(false);
    expect(touches(0, 8, 0, 1, at(0, 9.2))).toBe(true);
    expect(touches(0, 8, 0, 1, at(0, 4))).toBe(false);
  });

  it('a falling thing strikes you on its way down, and only below it and in its path', () => {
    const drop = (x: number, y: number) => {
      const a = setup('saint', { px: 5 + x, pz: 5 });
      Object.assign(a.player, { y, grounded: false });
      a.sys.zone({ shape: 'circle', x: 5, z: 5, yaw: 0, r: 2, w: 0, warn: 1, dmg: 20, motion: 'fall', prop: () => new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1)) });
      let t = 0;
      for (; t < 2 && !a.hits.length; t += 1 / 60) a.sys.updateHazards(1 / 60);
      return a.hits.length ? t : null;
    };
    const [high, low] = [drop(0, 12), drop(0, 3)];
    expect(high).not.toBeNull();
    expect(high!).toBeLessThan(low!);
    expect(low!).toBeLessThan(1.02);
    expect(drop(3, 8)).toBeNull();
  });

  it.each(ALL)('%s: a whole fight: many techniques, both changes, then it falls and its attacks vanish', (id) => {
    {
      const { sys, boss, player, fx } = setup(id);
      const seen = new Set<string>();
      for (let t = 0; t < 150; t += 1 / 30) {
        player.x = Math.sin(t * 0.3) * 15;
        player.z = Math.cos(t * 0.4) * 15;
        step(sys, boss, 1 - t / 160);
        if (boss.move) seen.add(boss.move);
        expect(Number.isFinite(boss.x + boss.z + boss.y + boss.yaw)).toBe(true);
      }
      expect(boss.phase).toBe(2);
      expect(seen.has('roar')).toBe(true);
      expect(seen.size).toBeGreaterThanOrEqual(7);
      let t = 0;
      while (step(sys, boss, 0)) t += 1 / 30;
      expect(t).toBeLessThan(4);
      expect(busy(sys)).toBe(0);
      expect(fx.children).toEqual([boss.mesh]);
    }
  });

  it('put together at random: the same from the same number, all different, with techniques of every kind', () => {
    const ids = Array.from({ length: 300 }, (_, i) => `rnd${i + 1}` as const);
    const most = Math.max(...Object.entries(ENTITIES).filter(([k]) => k !== 'boss' && k !== 'bug').map(([, e]) => e.hp));
    const used = new Set<string>();
    for (const id of ids) {
      const g = bossGenome(id);
      const d = g.def;
      expect(d.hp).toBeGreaterThan(most * 2);
      expect(d.moves.length).toBeGreaterThanOrEqual(7);
      expect(d.moves.length).toBeLessThanOrEqual(10);
      expect(new Set(d.moves.map((m) => m.id)).size).toBe(d.moves.length);
      expect(new Set(d.moves.map((m) => TECHS[m.id].kind)).size).toBe(7);
      expect(Object.keys(movesOf(id)).sort()).toEqual(d.moves.map((m) => m.id).sort());
      expect(g.topY * d.scale).toBeGreaterThan(5.9);
      expect(g.topY * d.scale).toBeLessThan(9.6);
      expect(bossFromKey(bossKey(id))).toBe(id);
      d.moves.forEach((m) => used.add(m.id));
    }
    expect([...used].sort()).toEqual(Object.keys(TECHS).sort());
    expect(new Set(ids.map((id) => { const g = bossGenome(id); return [g.lower, g.torso, g.head, g.heads, g.arms, g.hand, g.back, g.pattern].join(); })).size).toBeGreaterThan(280);
    expect(new Set(ids.map((id) => bossDef(id).name)).size).toBeGreaterThan(200);
  });

  it('the soldier comes on a saucer, slips aside when shot at, and runs out of dodges', () => {
    const { sys, boss } = setup('gunner', { pz: 14 });
    step(sys, boss);
    expect(boss.riding).toBe(true);
    expect(boss.y).toBeGreaterThan(5);
    for (let t = 0; t < 5 && boss.move === 'enter'; t += 1 / 30) step(sys, boss);
    expect(boss.riding).toBe(false);
    expect(boss.y).toBe(0);
    let dodged = 0;
    for (let i = 0; i < 60; i++) {
      boss.rest = 99;
      const d = Math.hypot(boss.x, boss.z - 14);
      const was = boss.dodge > 0;
      sys.playerFires([0, 1.6, 14], [boss.x / d, -0.6 / d, (boss.z - 14) / d], boss);
      if (!was && boss.dodge > 0) dodged++;
      step(sys, boss, 1, 0.05);
    }
    // Three in hand, and about one more every 1.3 s: far fewer than the shots.
    expect(dodged).toBeGreaterThanOrEqual(3);
    expect(dodged).toBeLessThanOrEqual(6);
    // Not while she kneels to fire, and not from a shot that misses by far.
    boss.wits = 3;
    boss.dodge = -9;
    sys.playerFires([0, 1.6, 14], [-(boss.z - 14) / 20, 0, boss.x / 20], boss); // (at a right angle)
    expect(boss.dodge).toBeLessThan(0);
    boss.glide = null;
    sys.begin(boss, 'suppress', MOVES.gunner.suppress(sys, boss));
    step(sys, boss);
    const d = Math.hypot(boss.x, boss.z - 14);
    sys.playerFires([0, 1.6, 14], [boss.x / d, -0.6 / d, (boss.z - 14) / d], boss);
    expect(boss.dodge).toBeLessThan(0);
  });

  it('the monkey king waits on his staff, leaps down, and is smaller than the giants', () => {
    const { sys, boss } = setup('sage', { pz: 16 });
    for (let t = 0; t < 0.3; t += 1 / 30) step(sys, boss);
    expect(boss.y).toBeGreaterThan(7);
    for (let t = 0; t < 8 && boss.move === 'enter'; t += 1 / 30) step(sys, boss);
    expect(boss.move).toBeNull();
    expect(boss.y).toBe(0);
    const tall = (id: BossId) => Math.max(...bossDef(id).hitboxes.map((h) => h.y1)) * bossDef(id).scale;
    expect(tall('sage')).toBeGreaterThan(tall('gunner') * 2);
    expect(tall('sage')).toBeLessThan(tall('saint') * 0.75);
  });

  it('the swordsman is all horse until his first change; his cuts come after he has passed', () => {
    const { sys, boss, player, hits } = setup('elder', { pz: 14 });
    step(sys, boss);
    expect(boss.y).toBeGreaterThan(10);
    expect(formOf(boss.mesh)).toBe(0);
    for (let t = 0; t < 8 && boss.move === 'enter'; t += 1 / 30) step(sys, boss);
    expect(boss.y).toBe(0);
    const seen = new Set<string>();
    for (let t = 0; t < 40; t += 1 / 30) {
      step(sys, boss, 0.8);
      if (boss.move) seen.add(boss.move);
    }
    expect([...seen].every((m) => ['gallop', 'trample', 'buck', 'skyrun'].includes(m)), [...seen].join()).toBe(true);
    expect(formOf(boss.mesh)).toBe(0);
    for (let t = 0; t < 20 && !formOf(boss.mesh); t += 1 / 30) step(sys, boss, 0.6);
    expect(formOf(boss.mesh)).toBe(1);
    // Late cuts: nothing until every pass is over, and stepping out of the lines saves you.
    sys.clear();
    hits.length = 0;
    player.kx = player.kz = 0;
    sys.begin(boss, 'afterglow', MOVES.elder.afterglow(sys, boss));
    let first = -1;
    let lines = 0;
    for (let t = 0; t < 6; t += 1 / 30) {
      step(sys, boss, 0.6);
      lines = Math.max(lines, sys.zones.length);
      if (hits.length && first < 0) first = t;
    }
    expect(lines).toBeGreaterThanOrEqual(3);
    expect(first).toBeGreaterThan(1.8);
  });

  it('the dark self looks like you, fights with guns until half its health, then with the sword, faster and closer', () => {
    shadeLook.skin = () => 'researcher';
    const { sys, boss, player } = setup('shade', { pz: 12 });
    shadeLook.skin = () => 'suit';
    expect(boss.mesh.getObjectByName('helmet')).toBeDefined();
    const run = (hp: number, secs: number) => {
      const seen = new Set<string>();
      let [near, n] = [0, 0];
      for (let t = 0; t < secs; t += 1 / 30) {
        // (Walking about the middle of the ring.)
        player.x = Math.sin(t * 0.5) * 8;
        player.z = Math.cos(t * 0.5) * 8;
        step(sys, boss, hp);
        if (!boss.move) near += Math.hypot(boss.x - player.x, boss.z - player.z), n++;
        else if (boss.move !== 'enter') seen.add(boss.move);
      }
      return { seen, near: near / n };
    };
    const well = run(0.55, 120);
    expect(boss.phase).toBe(0);
    expect(['combo', 'blades', 'onslaught'].some((m) => well.seen.has(m))).toBe(false);
    // (Which one comes when is chance; each is fired with the weapon it is named after.)
    for (const a of ['pistol', 'shotgun', 'rocket', 'staff'] as const) {
      const one = setup('shade');
      one.sys.begin(one.boss, a, MOVES.shade[a](one.sys, one.boss));
      step(one.sys, one.boss);
      expect(wielded(one.boss.mesh)).toBe(a);
    }
    const hurt = run(0.45, 120);
    expect(boss.phase).toBe(1);
    expect(hurt.seen.has('roar')).toBe(true);
    expect(hurt.seen.has('combo')).toBe(true);
    expect(hurt.near).toBeLessThan(well.near - 0.8);
    while (boss.move) step(sys, boss, 0.45);
    expect(wielded(boss.mesh)).toBe('sword');
    expect(BOSSES.shade.pace!.haste[1]).toBeGreaterThanOrEqual(1.3);
  });

  it('the ring of fire burns only where it burns, and can be jumped', () => {
    for (const jump of [false, true]) {
      const { sys, player, hits } = setup('sage', { px: 0, pz: 4 });
      sys.ring({ x: 0, z: 0, r: 9, speed: 2, warn: 0.5, dmg: 18, color: 0xff4a1a });
      for (let t = 0; t < 8; t += 1 / 30) {
        const near = Math.abs((sys.rings[0]?.r ?? 0) - 4) < 0.9;
        player.y = jump && near ? 1 : 0;
        player.grounded = !(jump && near);
        sys.updateHazards(1 / 30);
        player.x = 0;
        player.z = 4;
        if (t < 1.8) expect(hits).toEqual([]);
      }
      expect(hits.length > 0).toBe(!jump);
      expect(sys.rings.length).toBe(0);
    }
  });

  it('his long sweep can be jumped; a body of gold is hardly hurt, for a while', () => {
    const { sys, boss, player, hits } = setup('sage', { pz: 10 });
    sys.begin(boss, 'sweep', MOVES.sage.sweep(sys, boss));
    for (let t = 0; t < 7; t += 1 / 30) {
      player.y = 1;
      player.grounded = false;
      step(sys, boss);
    }
    expect(hits).toEqual([]);
    boss.phase = 2;
    sys.begin(boss, 'golden', MOVES.sage.golden(sys, boss));
    let gold = 0;
    for (let t = 0; t < 7; t += 1 / 30) {
      step(sys, boss, 0.2);
      if (boss.guard > 0) gold += 1 / 30;
    }
    expect(gold).toBeGreaterThan(2);
    expect(gold).toBeLessThan(3.6);
    expect(hurt({ hp: 100, guard: 0.15, kind: 'boss' } as BrainState, 100)).toBe(false);
  });

  it('big bubbles can be shot down', () => {
    const { sys, boss, hits } = setup('gunner', { pz: 14 });
    sys.begin(boss, 'bubbles', MOVES.gunner.bubbles(sys, boss));
    for (let t = 0; t < 2; t += 1 / 30) step(sys, boss);
    const n = sys.shots.length;
    expect(n).toBeGreaterThan(0);
    const s = sys.shots[0];
    const l = Math.hypot(s.x, s.y - 1.6, s.z - 14);
    for (let i = 0; i < 40; i++) sys.playerFires([0, 1.6, 14], [s.x / l, (s.y - 1.6) / l, (s.z - 14) / l], boss);
    sys.updateHazards(1 / 60);
    expect(sys.shots.length).toBeLessThan(n);
    expect(hits).toEqual([]);
  });

  it('the griffin king: fastest of the large ones, fights from the air as well, and always lands again', () => {
    const large = BOSS_IDS.filter((id) => id !== 'griffin' && !BOSSES[id].cruises && BOSSES[id].scale > 1);
    for (const id of large) expect(BOSSES.griffin.walk * BOSSES.griffin.pace!.haste[0], id).toBeGreaterThan(BOSSES[id].walk);
    for (const move of ['skyfire', 'stoop', 'flyby', 'coronation']) {
      const { sys, boss } = setup('griffin', { pz: 12 });
      boss.alpha = 1;
      sys.begin(boss, move, MOVES.griffin[move](sys, boss));
      let top = 0;
      for (let t = 0; t < 15 && boss.move === move; t += 1 / 30) {
        step(sys, boss);
        top = Math.max(top, boss.y);
      }
      expect(top, move).toBeGreaterThan(4);
      expect(boss.y, move).toBeLessThan(0.01);
    }
  }, 20000);

  it('the emperor: his stance answers a blow, and only a blow, wherever you are', () => {
    const run = (at: number | null, dist = 28) => {
      const { sys, boss, hits, player } = setup('emperor', { pz: dist });
      sys.begin(boss, 'counter', MOVES.emperor.counter(sys, boss));
      let guarded = 0;
      let soon = 0;
      for (let t = 0; t < 14 && boss.move === 'counter'; t += 1 / 30) {
        if (at !== null && Math.abs(t - at) < 1 / 60) boss.struck = (boss.struck ?? 0) + 1;
        // (Leaping about does not help.)
        player.x = Math.sin(t * 5) * 9;
        player.y = 7;
        player.grounded = false;
        step(sys, boss);
        if (boss.guard > 0) guarded += 1 / 30;
        if (at !== null && t < at + 2.4) soon = hits.length;
      }
      expect(guarded).toBeGreaterThan(1);
      expect(boss.guard).toBe(0);
      expect(boss.y).toBeLessThan(0.01);
      return soon;
    };
    expect(run(1.4)).toBeGreaterThanOrEqual(3);
    expect(run(1.4, 6)).toBeGreaterThanOrEqual(3);
    // Struck by what was already on its way as he took the stance: no answer.
    expect(run(0.2)).toBe(0);
  });

  it('the emperor: the two-turn fist guards first and strikes harder than anything; the killing blow is rare and can be left', () => {
    const { sys, boss, hits } = setup('emperor', { pz: 7 });
    sys.begin(boss, 'fist', MOVES.emperor.fist(sys, boss));
    let first = 0;
    for (let t = 0; t < 14 && boss.move === 'fist'; t += 1 / 30) {
      if (!hits.length) expect(boss.guard).toBeGreaterThan(t < 0.05 ? -1 : 0);
      step(sys, boss);
      if (hits.length && !first) first = t;
    }
    expect(first).toBeGreaterThan(3);
    expect(hits[0]).toBe(MIGHTY);
    expect(MIGHTY).toBeGreaterThan(MAX_HIT);
    expect(boss.guard).toBe(0);
    // Out of 3 x 160 forms of the open hand about one in eight kills whoever stays.
    const rnd = Math.random;
    const g = new Rng(77);
    Math.random = () => g.float();
    try {
      let [deaths, walked] = [0, 0];
      for (const move of ['palms', 'gates', 'blackbolt']) for (let i = 0; i < 160; i++) for (const walk of i % 4 ? [false] : [false, true]) {
        const a = setup('emperor', { pz: 6 });
        a.sys.begin(a.boss, move, MOVES.emperor[move](a.sys, a.boss));
        for (let t = 0; t < 12 && a.boss.move === move; t += 1 / 20) {
          step(a.sys, a.boss, 1, 1 / 20);
          const z = a.sys.zones.find((q) => q.dmg === DEADLY && !q.struck);
          // Straight out of the mark, at a walk.
          if (walk && z) {
            const side = z.shape === 'line' ? [Math.cos(z.yaw), -Math.sin(z.yaw)] : [1, 0];
            a.player.x += side[0] * 0.24;
            a.player.z += side[1] * 0.24;
          }
          if (!z) a.player.x = 0;
        }
        const dead = a.hits.includes(DEADLY);
        if (walk) walked += dead ? 1 : 0;
        else deaths += dead ? 1 : 0;
      }
      expect(deaths / 480).toBeGreaterThan(FATAL * 0.55);
      expect(deaths / 480).toBeLessThan(FATAL * 1.45);
      expect(walked).toBe(0);
    } finally {
      Math.random = rnd;
    }
  }, 60000);
});
