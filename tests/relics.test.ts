import { describe, expect, it } from 'vitest';
import * as THREE from 'three';
import { BOSS_IDS, type BossId } from '../src/entities/bossDefs';
import { TECHS } from '../src/entities/bossGenome';
import { RelicCast, type CastHost } from '../src/entities/relicCast';
import { PlayerController } from '../src/player/controller';
import { relicInfo, relicMoves, relicOf } from '../src/weapons/relicDefs';
import type { RelicId } from '../src/weapons/weaponDefs';
import { buildWeaponModel } from '../src/weapons/weaponModels';

interface Dummy { x: number; y: number; z: number; r: number; got: number }

/** One use of a keepsake at an enemy `dist` m off (another beside it), somewhere far from the middle of the world. */
function use(id: RelicId, dist: number, o: { wall?: number } = {}) {
  const info = relicInfo(id)!;
  const player = new PlayerController();
  const at: [number, number, number] = [500, 12, -300];
  Object.assign(player, { x: at[0], y: at[1], z: at[2], grounded: true });
  const foes: Dummy[] = [{ x: at[0], y: at[1], z: at[2] - dist, r: 0, got: 0 }, { x: at[0] + 2.5, y: at[1], z: at[2] - dist - 1, r: 0, got: 0 }];
  const fx = new THREE.Group();
  const host = {
    fx, player, audio: { entityVoice() {}, bossNote() {} }, toRender: (x: number, z: number) => [x - at[0], z - at[2]], spark() {},
    // (A wall right across, `wall` m ahead.)
    rayWorld: (_x: number, _y: number, z: number, _dx: number, _dy: number, dz: number, max: number) => {
      if (o.wall === undefined || dz >= 0) return null;
      const t = (z - (at[2] - o.wall)) / -dz;
      return t > 0 && t < max ? t : null;
    },
    foes: () => foes, see: (f: Dummy) => ({ ...f, h: 1.8, grounded: true }), hurt: (f: Dummy, d: number) => (f.got += d),
    tug: (f: Dummy, dx: number, dz: number, v: number, dt: number) => ((f.x += dx * v * dt), (f.z += dz * v * dt)),
  } as unknown as CastHost<Dummy>;
  const from: [number, number, number] = info.move === 'whirl' ? [foes[0].x, foes[0].y, foes[0].z + 0.01] : at;
  const c = new RelicCast(host, info.boss, info.move, from, [foes[0].x, foes[0].y, foes[0].z], foes[0], info);
  const hp = player.x + player.z + player.kx + player.kz;
  let t = 0;
  while (c.tick(1 / 30) && t < 25) t += 1 / 30;
  c.end();
  expect(player.x + player.z + player.kx + player.kz).toBe(hp); // it never moves you
  return { foes, t, fx };
}

const RANDOM: BossId[] = Array.from({ length: 24 }, (_, i) => `rnd${1000 + i * 7919}` as BossId);
/** Every technique of the library once, whoever has it. */
const library = () => {
  const found = new Map<string, RelicId>();
  for (const b of RANDOM) for (const m of relicMoves(b)) if (!found.has(m.id)) found.set(m.id, `relic:${b}:${m.id}`);
  return [...found.values()];
};

describe('what a boss leaves behind', () => {
  it('is one of its own techniques, always the same for the same arena', () => {
    for (const b of [...BOSS_IDS, ...RANDOM]) {
      expect(relicMoves(b).length).toBeGreaterThanOrEqual(5);
      const ids = new Set(Array.from({ length: 60 }, (_, h) => relicOf(b, h)));
      expect(ids.size).toBeGreaterThan(3);
      for (const id of ids) expect(relicInfo(id)?.boss).toBe(b);
      expect(relicOf(b, 5)).toBe(relicOf(b, 5));
    }
    expect(library().length).toBe(Object.keys(TECHS).length - 1); // all but the one that only raises its strength
    expect(relicInfo('relic:surfer:boost')).toBeNull();
    expect(relicInfo('relic:rnd5:nothing')).toBeNull();
  });

  it('has a form of its own for every boss', () => {
    const forms = new Set(BOSS_IDS.map((b) => relicInfo(relicOf(b, 1))!.parts.map((p) => p.s + p.a.join()).join('|')));
    expect(forms.size).toBe(BOSS_IDS.length);
    for (const b of [...BOSS_IDS, ...RANDOM.slice(0, 6)]) {
      const size = new THREE.Box3().setFromObject(buildWeaponModel(relicOf(b, 2))).getSize(new THREE.Vector3());
      expect(Math.max(size.x, size.y, size.z)).toBeLessThan(1.1);
      expect(Math.max(size.x, size.y, size.z)).toBeGreaterThan(0.3);
    }
  });

  const cases: Array<[string, () => RelicId[]]> = [...BOSS_IDS.map((b): [string, () => RelicId[]] => [b, () => relicMoves(b).map((m) => `relic:${b}:${m.id}` as RelicId)]), ...[0, 1, 2].map((k): [string, () => RelicId[]] => [`random ${k}`, () => library().filter((_, i) => i % 3 === k)])];
  it.each(cases)('really works: every technique of %s hurts enemies, then leaves nothing behind', (_n, ids) => {
    for (const id of ids()) {
      const r = use(id, 8);
      const sum = r.foes[0].got + r.foes[1].got;
      expect(sum, id).toBeGreaterThan(400);
      expect(r.foes[0].got, id).toBeLessThan(5000);
      expect(r.t, id).toBeLessThan(12);
      expect(r.fx.children.length, id).toBe(0);
    }
  }, 20000);

  it('does not reach through walls', () => {
    for (const id of ['relic:saint:stars', 'relic:clown:hammer', 'relic:piper:stamp', 'relic:surfer:abyss'] as RelicId[]) expect(use(id, 9, { wall: 4 }).foes.map((f) => f.got), id).toEqual([0, 0]);
  });
});
