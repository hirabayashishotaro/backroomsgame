import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOOST, BOSSES, MAX_HIT, BOSS_IDS, bossFromKey, bossKey, inZone, phaseOf, pickMove, type BossId, type Situation } from '../src/entities/bossDefs';
import { MOVES } from '../src/entities/bossMoves';
import { POSES, applyPose, buildBossMesh } from '../src/entities/bossModels';
import { BossSystem, type Boss, type BossHost } from '../src/entities/bossSystem';
import { ENTITIES } from '../src/entities/entityDefs';
import { PlayerController } from '../src/player/controller';
import { Rng } from '../src/core/rng';

const R = 32;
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
const busy = (s: BossSystem) => s.zones.length + s.waves.length + s.shots.length + s.beams.length + s.spots.length;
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
      const melee = { saint: 'sweep', drifter: 'tail', clown: 'hammer', piper: 'kick', surfer: 'cutback' }[id];
      expect(near[melee]).toBeGreaterThan((far[melee] ?? 0) + 100);
      const late = { saint: 'judgement', drifter: 'shoal', clown: 'spotlight', piper: 'horn', surfer: 'orbs' }[id];
      expect(low[late]).toBeGreaterThan(40);
      expect(count(calm)[late] ?? 0).toBe(0);
      expect(new Set([near, far, low].flatMap(Object.keys)).size).toBe(d.moves.length);
    }
  });

  it('change at two points of their health', () => {
    expect([1, 0.7, 0.5, 0.34, 0.1].map(phaseOf)).toEqual([0, 0, 1, 1, 2]);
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

  it('are large, face -Z, stand on the floor and hold every pose', () => {
    for (const id of BOSS_IDS) {
      const g = buildBossMesh(id);
      for (const [n, p] of Object.entries(POSES[id])) {
        applyPose(g, id, p, 1.3, 0.4, 3);
        g.traverse((o) => expect([...o.position, ...o.scale, o.rotation.x, o.rotation.y, o.rotation.z].every(Number.isFinite), id + n).toBe(true));
      }
      applyPose(g, id, {}, 0, 0, 0);
      g.updateMatrixWorld(true);
      const box = new THREE.Box3().setFromObject(g, true);
      const size = box.getSize(new THREE.Vector3());
      expect(Math.max(size.y, size.z)).toBeGreaterThan(5);
      expect(box.min.y, id).toBeGreaterThan(-0.4);
    }
  });

  it.each(BOSS_IDS)('%s: every technique runs to its end at every phase, threatens a target that stands still, and leaves nothing behind', (id) => {
    const harmless: string[] = [];
    for (const m of BOSSES[id].moves)
        for (const phase of [0, 1, 2]) {
          // At the distance the technique is meant for.
          const dist = [3, 6, 10, 14, 20].reduce((a, d) => (m.fit({ ...calm, dist: d, hp: 0.2 }) > m.fit({ ...calm, dist: a, hp: 0.2 }) ? d : a), 3);
          const { sys, boss, hits, fx, player } = setup(id, { pz: dist });
          boss.phase = phase;
          sys.begin(boss, m.id, MOVES[id][m.id](sys, boss));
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
          for (const h of hits) expect(h).toBeLessThan(40);
        }
    expect(harmless).toEqual([]);
  });

  it('never strike without warning: nothing hurts in the first 0.4 s of a technique', () => {
    for (const id of BOSS_IDS)
      for (const m of BOSSES[id].moves) {
        const { sys, boss, hits } = setup(id, { pz: 6 });
        boss.phase = 2;
        sys.begin(boss, m.id, MOVES[id][m.id](sys, boss));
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

  it.each(BOSS_IDS)('%s: a whole fight: many techniques, both changes, then it falls and its attacks vanish', (id) => {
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
});
