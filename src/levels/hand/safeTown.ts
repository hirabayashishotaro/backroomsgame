/**
 * The safe level (user design): a closed town taken back by green. No enemies
 * come here. A shopping street with cracked asphalt leads from the town gate
 * to a round square; along it stand an apartment block whose doors open onto
 * the levels already seen, the ruin of a department store (your own room is
 * the first one at the front), a canteen and an armourer's garage. Around the
 * fountain stand the doors of the named bosses; beyond the square lie a hot
 * spring (east) and a shooting range (west). Original layout, names and signs.
 *
 * Everything is laid out once in world coordinates and cut into chunks.
 */
import { hash01, hashInts } from '../../core/rng';
import type { Box, ChunkData, Poly, Prop, Zone } from '../../world/chunkData';
import type { LevelDefinition, LightSampler } from '../levelDefinition';
import { box, emptyOut, sampler, type Out } from '../shapes/kit';
import { block, face, flatFrame, prism, wallQuad, type Frame } from '../shapes/arenaKit';
import { bench, brokenFrame, ivy, leafyTree, oldBuilding, oldCar, opening, room, roundFountain, rubble, sideFrame, sign, tuft, tuftRing, type Side } from './townKit';
import { buildStore } from './townStore';
import { buildYard } from './townYard';
import { clutterTown } from './townStreet';
import { crowdOf, FOLK, type Folk } from './townFolk';
import { SKY_PRESETS } from '../../systems/skyPresets';
import { SAFE_LEVEL } from '../../systems/escape';
import { BOSS_IDS, bossOf, type BossId } from '../../entities/bossDefs';
import { randomArenaId } from './bossArena';

const S = 32;
/** Middle of the square, and how far from it the boss doors stand. */
export const SQUARE = { x: 0, z: -44, ring: 10.5, half: 24 };
/** The outer edge of everything one can walk on. */
export const TOWN = { x0: -56, x1: 52, z0: -126, z1: 64 };
/** The hot springs: ellipses of water (the way in is on the west side). */
export const SPRINGS = [
  { x: 39, z: -51, rx: 6, rz: 4.6, water: 'hot-spring' },
  { x: 41, z: -36, rx: 4, rz: 3.2, water: 'milky-water' },
];
/** Shooting range: the firing line, and the targets (x, z, how far each slides along z, its speed). */
export const RANGE = { line: -31, x0: -56, x1: -24, z0: -60, z1: -30 };
export const BOTS: Array<{ x: number; z: number; slide: number; speed: number }> = [
  { x: -38, z: -53, slide: 0, speed: 0 },
  { x: -39, z: -45, slide: 0, speed: 0 },
  { x: -38, z: -36, slide: 2.2, speed: 1.1 },
  { x: -45, z: -49, slide: 3, speed: 1.8 },
  { x: -46, z: -39, slide: 0, speed: 0 },
  { x: -52, z: -54, slide: 3.4, speed: 2.8 },
  { x: -52.5, z: -44, slide: 0, speed: 0 },
  { x: -52, z: -35, slide: 3, speed: 2.2 },
];

/** Apartment: floors, doors a floor, sizes. */
export const APT = { floors: 5, per: 7, gap: 3.2, x: 14.8, z0: 6.4, rise: 3.2, walk: 1.8 };

/** The levels behind the apartment doors, in order (the door numbers follow it). */
export const APT_LEVELS = [
  '0', '1', '2', '4.3', '7.5', '13', '14', '27', '37', '139', 'u1', 'u2', 'u3', 'void',
  '111', '222', '303', '666', '1000', '808', '120', '512', '77', '451', '313', '900', 'null', '212', '9999', '37.2', '186', 'chaos',
  'vaporwave', 'memphis', 'sento',
];

/** The arena a boss's door at the fountain opens onto: always that boss, one arena per world. */
export function bossDoorArena(worldSeed: number, boss: BossId): string {
  const k = (BOSS_IDS as BossId[]).indexOf(boss);
  for (let i = 0; i < 4000; i++) {
    const id = randomArenaId(hashInts(worldSeed, 0xb055, k, i));
    if (bossOf(id) === boss) return id;
  }
  return randomArenaId(k);
}

// --- The town --------------------------------------------------------------------

/** Buildings that throw shade (world boxes). */
const occluders: Array<[number, number, number, number, number, number]> = [];

function build(): Out {
  const o = emptyOut();
  const { solids, decor, polys: P, lights } = o;
  const rnd = (salt: number, ...k: number[]) => hash01(0x5afe, salt, ...k);
  const zone = (kind: Zone['kind'], x0: number, z0: number, x1: number, z1: number, name?: string) => o.zones.push({ kind, name, x0, z0, x1, z1 });

  // --- Ground ---
  for (const s of [-1, 1]) {
    box(solids, s * 5.5, 0, -18, s * 9, 0.13, 64, 'old-paving');
    box(solids, s * 5.5, 0, -18, s * 5.72, 0.15, 64, 'concrete-old');
  }
  // The square's paving.
  box(decor, -24, 0, -68, 24, 0.02, -20, 'old-paving');
  for (let i = 0; i < 32; i++) {
    const [a, b] = [(i / 32) * Math.PI * 2, ((i + 1) / 32) * Math.PI * 2];
    for (const [r0, r1] of [[5.6, 6.1], [13.4, 14]] as const) {
      const at = (t: number, r: number) => [SQUARE.x + Math.cos(t) * r, 0.035, SQUARE.z + Math.sin(t) * r];
      P.push({ mat: 'fountain-stone', p: [...at(b, r1), ...at(a, r1), ...at(a, r0), ...at(b, r0)], uv: [1, 0, 0, 0, 0, 0.5, 1, 0.5], shade: 1.1 });
    }
  }
  box(decor, 24, 0, -62, 52, 0.02, -28, 'moss-ground');
  box(decor, -56, 0, -60, -24, 0.02, -30, 'moss-ground');
  // Crossing, centre line, puddles.
  for (let x = -5; x < 5; x += 1.05) P.push({ mat: 'worn-paint', p: [x, 0.012, 34, x + 0.6, 0.012, 34, x + 0.6, 0.012, 30, x, 0.012, 30], uv: [x / 4, 0, x / 4 + 0.15, 0, x / 4 + 0.15, 1, x / 4, 1] });
  for (let x = -5; x < 5; x += 1.05) P.push({ mat: 'worn-paint', p: [x, 0.012, -13, x + 0.6, 0.012, -13, x + 0.6, 0.012, -17, x, 0.012, -17], uv: [x / 4, 0, x / 4 + 0.15, 0, x / 4 + 0.15, 1, x / 4, 1] });
  for (let z = -10; z < 60; z += 6) if (z < 25 || z > 34) P.push({ mat: 'worn-paint', p: [-0.08, 0.012, z + 3, 0.08, 0.012, z + 3, 0.08, 0.012, z, -0.08, 0.012, z], uv: [0.1, 0, 0.14, 0, 0.14, 0.8, 0.1, 0.8] });
  const puddle = (x: number, z: number, rx: number, rz: number, s: number) => {
    const at = (i: number): [number, number, number] => {
      const t = (i / 28) * Math.PI * 2;
      const k = 0.86 + Math.sin(t * 2 + s) * 0.12 + Math.sin(t * 3 + s * 1.7) * 0.09 + Math.sin(t * 5 + s) * 0.04;
      return [x + Math.cos(t) * rx * k, 0.02, z + Math.sin(t) * rz * k];
    };
    for (let i = 0; i < 28; i++) P.push({ mat: 'puddle', p: [x, 0.02, z, ...at(i + 1), ...at(i)], uv: [0, 0, 1, 0, 1, 1] });
  };
  for (const [x, z, a, b] of [[2.2, 50, 1.8, 1.1], [-2.4, 40, 2.4, 1.3], [1, 26, 1.6, 2.4], [-3, 6, 1.5, 2.1], [2.8, -6, 2, 1.2], [-1, -14, 1.3, 1]] as const) puddle(x, z, a, b, Math.round(z));

  // --- The town gate, behind you as you arrive ---
  box(solids, -9, 0, 64, 9, 7, 66, 'concrete-old');
  box(decor, -9, 7, 63.8, 9, 7.6, 66.2, 'concrete-old');
  const [gate] = sideFrame(-9, 64, 9, 66, 'n');
  ivy(P, gate, -9, 9, 0, 7.5, 901, 0.75);
  o.props.push({ uid: 'gate-out', kind: 'metal-door', x: 4, y: 0, z: 63.97, rotY: Math.PI, color: 0x4a5a48 });
  sign(o, 2.9, 2.5, 63.86, 5.1, 3.05, 63.94, 'sg-out');
  lights.push({ x: 4, y: 3.4, z: 62.6, I: 1.6 });
  zone('piece', -9, 54, 9, 64, 'gate');
  // The arch over the street with the town's name.
  for (const s of [-1, 1]) {
    box(solids, s * 6.1 - 0.2, 0.1, 47.8, s * 6.1 + 0.2, 6.4, 48.2, 'rust');
    ivy(P, flatFrame(s * 6.1, 0, 48.25, 0), -0.6, 0.6, 0, 6.6, 910 + s, 1);
  }
  box(decor, -6.4, 5.1, 47.9, 6.4, 6.6, 48.1, 'sg-arch');
  box(decor, -6.6, 6.6, 47.85, 6.6, 6.75, 48.15, 'rust');

  // --- West side ---
  oldBuilding(o, -21, 46, -9, 66, 0, 19.2, 'facade-grey', 11, { sides: ['e', 's'], balconies: ['e'] });
  sign(o, -9, 6.5, 57, -7.7, 12.5, 57.2, 'sg-clock');
  // The canteen: an open front, tables inside.
  room(o, -18.6, 28.4, -9, 45.6, 3.5, 'plaster-old', 'old-boards');
  oldBuilding(o, -21, 28, -9, 46, 3.7, 12.8, 'facade-cream', 12, { sides: ['e'], balconies: ['e'], ivy: 0.6 });
  opening(o, 'e', -9, 28, 46, 0, 3.7, [[31, 43]], 'plaster-old');
  sign(o, -8.95, 3.75, 32, -8.75, 4.7, 42, 'sg-canteen');
  box(solids, -16.6, 0, 31, -15.8, 1.05, 43, 'wood-dark');
  for (const y of [1.5, 2.1]) box(decor, -18.5, y, 31.5, -18.1, y + 0.06, 42.5, 'shelf');
  for (let k = 0; k < 14; k++) box(decor, -18.4, 1.56 + (k % 2) * 0.6, 32 + k * 0.72, -18.2, 1.78 + (k % 2) * 0.6, 32.16 + k * 0.72, ['m-red', 'tile-white', 'm-teal', 'oke-yellow'][k % 4]);
  for (const [x, z] of [[-13.8, 32.5], [-11.4, 36.5], [-14.2, 38.6], [-11.6, 42]]) {
    box(solids, x - 0.55, 0.7, z - 0.55, x + 0.55, 0.76, z + 0.55, 'wood-dark');
    box(decor, x - 0.06, 0, z - 0.06, x + 0.06, 0.7, z + 0.06, 'black-iron');
    for (const s of [-1, 1]) {
      box(solids, x - 0.2, 0, z + s * 0.95 - 0.2, x + 0.2, 0.45, z + s * 0.95 + 0.2, 'crate');
      box(decor, x - 0.05, 0.76, z + s * 0.25 - 0.05, x + 0.05, 0.86, z + s * 0.25 + 0.05, 'tile-white');
    }
  }
  for (const z of [33, 37, 41]) lights.push({ x: -13.5, y: 2.9, z, I: 1.9 }), box(decor, -13.7, 3.1, z - 0.2, -13.3, 3.35, z + 0.2, 'lantern');
  zone('piece', -18, 29, -9.4, 45, 'canteen');

  buildStore(o);

  // --- East side ---
  // The armourer's garage.
  room(o, 9, 46.4, 19, 61.6, 3.5, 'concrete-old', 'floor-old');
  oldBuilding(o, 9, 46, 21, 66, 3.7, 16, 'facade-cream', 21, { sides: ['w'], balconies: ['w'], ivy: 0.75 });
  opening(o, 'w', 9, 46, 62, 0, 3.7, [[48, 60]], 'concrete-old');
  box(solids, 9, 0, 61.6, 21, 3.7, 66, 'concrete-old');
  sign(o, 8.75, 3.75, 49.5, 8.95, 4.7, 58.5, 'sg-armour');
  box(solids, 12.4, 0, 50, 13.2, 1, 58, 'crate');
  box(solids, 17.9, 0, 48, 18.9, 1.1, 60, 'shelf');
  for (let k = 0; k < 9; k++) {
    // Weapons in outline on a pegboard, boxes of ammunition.
    box(decor, 18.8, 1.4 + (k % 3) * 0.6, 48.6 + k * 1.2, 18.9, 1.5 + (k % 3) * 0.6, 49.6 + k * 1.2, 'black-iron');
    box(decor, 18.8, 1.25 + (k % 3) * 0.6, 48.7 + k * 1.2, 18.9, 1.42 + (k % 3) * 0.6, 48.85 + k * 1.2, 'wood-dark');
  }
  for (const [x, z] of [[14.8, 47.4], [15.9, 47.6], [15.3, 47.5]]) box(solids, x - 0.45, 0, z - 0.4, x + 0.45, 0.8, z + 0.4, 'crate');
  for (const z of [51, 57]) lights.push({ x: 14.5, y: 2.9, z, I: 2 }), box(decor, 14.1, 3.3, z - 0.6, 14.9, 3.38, z + 0.6, 'glow');
  zone('piece', 9.4, 47, 18.6, 61, 'armoury');

  oldBuilding(o, 9, 40.4, 21, 46, 0, 25.6, 'facade-grey', 22, { sides: ['w', 's', 'n'], ivy: 0.85 });
  sign(o, 7.7, 5.5, 42.2, 9, 13.5, 42.4, 'sg-records');
  buildApartment(o);
  // The bare frame of a building that came down.
  brokenFrame(o, 10, -19.4, 23.6, 2.6, 5, 31);
  box(solids, 9.6, 0, -19.6, 24, 1.4, 3, 'invisible');
  box(solids, 9.6, 1.4, -19.6, 24, 6, 3, 'invisible');
  for (let k = 0; k < 7; k++) rubble(o, 11.5 + rnd(20, k) * 11, -18 + k * 3.2, 1.8, 7, 320 + k);
  for (let k = 0; k < 26; k++) tuft(P, 10.5 + rnd(21, k) * 12, 0.02, -19 + rnd(22, k) * 21, 1.6 + rnd(23, k), 1.2 + rnd(24, k) * 1.2, ['fern', 'pampas', 'fern', 'wildflowers'][k % 4], k);
  leafyTree(o, 17, -8, 9, 3.6, 'leaf-card', 33);

  // --- Around the square ---
  oldBuilding(o, -38, -30, -24, -20, 0, 16, 'facade-cream', 41, { sides: ['e'], balconies: ['e'] });
  oldBuilding(o, 24, -28, 38, -14, 0, 19.2, 'facade-grey', 43, { sides: ['w', 'n'], balconies: ['w'] });
  // Walls between the square and its neighbours, with a wide opening in each.
  for (const s of [-1, 1])
    for (const [a, b] of [[-68, -49], [-39, s < 0 ? -30 : -28]]) {
      box(solids, s * 24 - 0.3, 0, a, s * 24 + 0.3, 3.4, b, 'concrete-old');
      for (const side of ['e', 'w'] as const) {
        const [F, w] = sideFrame(s * 24 - 0.3, a, s * 24 + 0.3, b, side);
        ivy(P, F, -w, w, 0, 3.7, 450 + s * 7 + a + (side === 'e' ? 3 : 0), 0.85);
      }
    }
  for (const s of [-1, 1]) for (const z of [-49, -39]) box(solids, s * 24 - 0.45, 0, z - 0.45, s * 24 + 0.45, 4.2, z + 0.45, 'brick');
  box(decor, 23.85, 4.2, -49.4, 24.15, 5.3, -38.6, 'sg-spring');
  box(decor, -24.15, 4.2, -49.4, -23.85, 5.3, -38.6, 'sg-range');

  roundFountain(o, SQUARE.x, SQUARE.z, 3.8);
  // Where the bosses' doors will rise: one worn slab for each in the paving.
  for (const id of BOSS_IDS) {
    const [x, z] = doorPlace(id);
    prism(P, x, z, 1.5, 1.45, 0, 0.05, 12, 'fountain-stone', { shade: 0.86 });
  }
  zone('piece', -15, -59, 15, -29, 'fountain');
  for (const [x, z, k] of [[-18, -26, 0], [18, -26, 1], [-18.5, -62, 1], [18.5, -62, 0], [-20, -55, 0], [20, -54, 1]] as const) {
    prism(P, x, z, 1.7, 1.6, 0, 0.5, 12, 'fountain-stone', { cap: false });
    prism(P, x, z, 1.6, 0.4, 0.5, 0.62, 12, 'moss-ground', {});
    box(solids, x - 1.35, 0, z - 1.35, x + 1.35, 0.5, z + 1.35, 'hidden');
    leafyTree(o, x, z, 9 + k * 2, 3.8, k ? 'leaf-card-gold' : 'leaf-card', 60 + Math.round(x + z), 0.5);
    for (let i = 0; i < 6; i++) tuft(P, x + Math.cos(i) * 1.1, 0.5, z + Math.sin(i) * 1.1, 0.8, 0.5, i % 2 ? 'wildflowers' : 'fern', i);
  }
  for (const [x, z] of [[-8, -27], [8, -27], [-9, -62], [9, -62]]) bench(o, x, z);

  buildSpring(o);
  buildRange(o);
  buildYard(o);
  clutterTown(o, APT);

  // --- Things along the street ---
  oldCar(o, 3.4, 43.5, Math.PI + 0.12, 'car', 'car-red', 1);
  oldCar(o, -3.9, 24.5, 0.1, 'car', 'car-white', 2);
  oldCar(o, 3.7, 16, Math.PI, 'bus', 'car-blue', 3);
  oldCar(o, -3.6, -3, -0.35, 'van', 'car-white', 4);
  oldCar(o, 2.6, -11.5, 2.3, 'car', 'car-blue', 5);
  // Traffic light on an arm, rusted; the road sign; street lamps; poles and wires.
  box(solids, 5.9, 0.1, 35.4, 6.1, 6.2, 35.6, 'rust');
  box(decor, 1.6, 5.85, 35.44, 6, 5.95, 35.56, 'rust');
  box(decor, 1.7, 5.1, 35.35, 3.1, 5.6, 35.62, 'black-iron');
  for (let k = 0; k < 3; k++) box(decor, 1.8 + k * 0.42, 5.2, 35.63, 2.12 + k * 0.42, 5.5, 35.65, ['m-green', 'oke-yellow', 'm-red'][k]);
  face(P, flatFrame(4.2, 0, 35.66, 0), [[-1.3, 4.1, 0], [1.3, 4.1, 0], [1.3, 6, 0], [-1.3, 6, 0]], [[0, 0.02], [0.8, 0.02], [0.8, 0.98], [0, 0.98]], 'ivy');
  box(solids, -6.1, 0.1, 27.4, -5.9, 5.8, 27.6, 'metal');
  box(decor, -6.05, 4.2, 27.62, -2.9, 5.8, 27.7, 'sg-road');
  box(decor, -6.05, 5.6, 27.45, -2.9, 5.7, 27.6, 'metal');
  for (const [k, z] of [58, 44, 28.5, 8, -10].entries()) {
    const s = k % 2 ? 1 : -1;
    const x = s * 8.2;
    box(solids, x - 0.15, 0.1, z - 0.15, x + 0.15, 9.4, z + 0.15, 'concrete-old');
    box(decor, x - 0.8, 8.5, z - 0.05, x + 0.8, 8.6, z + 0.05, 'black-iron');
    tuftRing(P, x, 0.13, z, k);
    face(P, flatFrame(x, 0, z + 0.2, 0), [[-0.45, 0.1, 0], [0.45, 0.1, 0], [0.3, 5 + k * 0.5, 0], [-0.3, 5 + k * 0.5, 0]], [[0, 0.99], [0.4, 0.99], [0.4, 0.01], [0, 0.01]], 'ivy');
    // Wires, sagging, to the next pole.
    const next = [58, 44, 28.5, 8, -10][k + 1];
    if (next !== undefined)
      for (const dy of [8.65, 8.3]) {
        const n = 6;
        for (let i = 0; i < n; i++) {
          const at = (t: number): [number, number, number] => [x + (-2 * x) * t, dy - Math.sin(t * Math.PI) * 0.9, z + (next - z) * t];
          const [a, b] = [at(i / n), at((i + 1) / n)];
          for (const h of [0.03, -0.03]) P.push({ mat: 'black-iron', p: [a[0], a[1], a[2], b[0], b[1], b[2], b[0], b[1] + h, b[2], a[0], a[1] + h, a[2]], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
        }
      }
  }
  for (const [x, z] of [[-6.4, 52], [6.4, 24], [-6.4, 10], [6.4, -4]]) {
    box(solids, x - 0.07, 0.1, z - 0.07, x + 0.07, 4.4, z + 0.07, 'black-iron');
    box(decor, x - 0.22, 4.4, z - 0.22, x + 0.22, 4.85, z + 0.22, 'lantern');
    box(decor, x - 0.28, 4.85, z - 0.28, x + 0.28, 4.95, z + 0.28, 'black-iron');
    lights.push({ x, y: 4.2, z, I: 1.4 });
  }
  // Trees that broke through the pavement.
  for (const [x, z, h, r, k] of [[-7.4, 49, 8, 2.8, 0], [7.4, 38.5, 9, 3, 1], [-7.3, 11.5, 9.5, 3.2, 0], [7.2, 27, 7.5, 2.6, 0], [7.3, 1, 9, 3.2, 1], [-7.4, -13, 8.5, 3, 1], [7.4, -14, 7.5, 2.7, 0]] as const) leafyTree(o, x, z, h, r, k ? 'leaf-card-gold' : 'leaf-card', Math.round(x * 13 + z), 0.13);
  for (const [x, z, r] of [[-6.6, 38, 1.1], [6.7, 12, 1], [5.6, -18, 1.4], [-5.8, -17.5, 1.1]] as const) rubble(o, x, z, r, 6, Math.round(z + 200), 0.1);
  // Grass in the cracks, along the kerbs, against the walls.
  const kinds = ['grass-tuft', 'fern', 'wildflowers', 'fern', 'grass-tuft', 'pampas'];
  for (let k = 0; k < 330; k++) {
    const side = rnd(31, k) < 0.5 ? -1 : 1;
    const q = rnd(32, k);
    const x = side * (q < 0.45 ? 5.2 + rnd(33, k) * 0.9 : q < 0.8 ? 8.2 + rnd(33, k) * 0.6 : rnd(33, k) * 5);
    const z = -19 + rnd(34, k) * 82;
    if (Math.abs(x) > 8 && ((x < 0 && ((z > 30 && z < 44) || (z > 17.6 && z < 22.4) || (z > -5 && z < 9))) || (x > 0 && z > 3 && z < 61))) continue;
    if (Math.abs(x) < 4.6 && z > 56) continue;
    const mat = kinds[Math.floor(rnd(35, k) * (q > 0.8 ? 3 : 6))];
    const s = mat === 'pampas' ? 1.5 : mat === 'fern' ? 1 : 0.85;
    tuft(P, x, Math.abs(x) > 5.5 ? 0.12 : 0, z, s * (0.7 + rnd(36, k) * 0.7), s * (0.5 + rnd(37, k) * 0.6), mat, rnd(38, k) * 3, 1.05);
  }
  for (let k = 0; k < 150; k++) {
    const a = rnd(41, k) * Math.PI * 2;
    const r = 14.5 + rnd(42, k) * 11;
    const [x, z] = [Math.max(-23, Math.min(23, Math.cos(a) * r * 1.3)), Math.max(-67, Math.min(-21, SQUARE.z + Math.sin(a) * r * 1.3))];
    if (Math.abs(x) < 5 && z > -32) continue;
    if (Math.abs(z + 44) < 5.5) continue;
    tuft(P, x, 0.02, z, 0.7 + rnd(43, k) * 0.7, 0.4 + rnd(44, k) * 0.6, kinds[Math.floor(rnd(45, k) * 6)], a, 1.05);
  }
  for (let k = 0; k < 60; k++) {
    // Patches of moss over the asphalt.
    const [x, z, r] = [(rnd(51, k) - 0.5) * 11, -18 + rnd(52, k) * 80, 0.7 + rnd(53, k) * 1.5];
    P.push({ mat: 'moss-patch', p: [x - r, 0.016 + (k % 5) * 0.001, z + r, x + r, 0.016 + (k % 5) * 0.001, z + r, x + r, 0.016 + (k % 5) * 0.001, z - r, x - r, 0.016 + (k % 5) * 0.001, z - r], uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }

  // --- Beyond: more of the town, out of reach ---
  for (const [x0, z0, x1, z1, h, side] of [
    [-74, -64, -60, -44, 28, 'e'], [-72, -40, -60, -22, 19, 'e'], [56, -66, 70, -46, 24, 'w'], [56, -42, 72, -24, 32, 'w'],
    [-52, -14, -40, 8, 26, 'e'], [28, -8, 42, 12, 32, 'w'], [28, 18, 40, 36, 24, 'w'], [-40, 34, -25, 52, 28, 'e'],
    [-8, 74, 12, 88, 26, 'n'], [-30, -176, -6, -156, 44, 's'], [16, -180, 44, -160, 52, 's'], [-74, -110, -62, -90, 36, 'e'],
  ] as Array<[number, number, number, number, number, Side]>)
    oldBuilding(o, x0, z0, x1, z1, 0, h, h % 2 ? 'facade-cream' : 'facade-grey', 500 + x0, { sides: [side, side === 's' ? 'e' : 's'], ivy: 0.6 });
  leaningTower(P, -14, -168, 104);
  // Nobody walks (or is thrown) out of town.
  const T = TOWN;
  for (const [a, b, c, d] of [[T.x0 - 1, T.z0 - 1, T.x0, T.z1 + 2], [T.x1, T.z0 - 1, T.x1 + 1, T.z1 + 2], [T.x0, T.z0 - 1, T.x1, T.z0], [T.x0, T.z1, T.x1, T.z1 + 1]]) box(solids, a, 0, b, c, 40, d, 'invisible');
  return o;
}

/** A tower that leans far over, behind the roofs. */
function leaningTower(P: Poly[], x: number, z: number, h: number): void {
  const w = 7;
  const lean = 21;
  const c: Array<[number, number]> = [[-w, w], [w, w], [w, -w], [-w, -w]];
  for (let i = 0; i < 4; i++) {
    const [a, b] = [c[i], c[(i + 1) % 4]];
    P.push({ mat: 'facade-grey', p: [x + a[0], 0, z + a[1], x + b[0], 0, z + b[1], x + b[0] + lean, h, z + b[1], x + a[0] + lean, h, z + a[1]], uv: [0, 0, w * 2, 0, w * 2, h, 0, h], shade: 0.95 });
  }
  P.push({ mat: 'concrete-old', p: [x - w + lean, h, z + w, x + w + lean, h, z + w, x + w + lean, h, z - w, x - w + lean, h, z - w], uv: [0, 0, 14, 0, 14, 14, 0, 14] });
  const F: Frame = (u, y, d) => [x + u + (lean * y) / h, y, z + w - d];
  ivy(P, F, -w, w, 6, h, 777, 0.8, false);
}

/** The apartment block: open galleries facing the street, one door per level, stairs at the south end. */
function buildApartment(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  const { floors, per, gap, x, z0, rise, walk } = APT;
  const z1 = z0 + per * gap; // 28.8
  const g0 = x - walk; // outer edge of the galleries
  const top = floors * rise;
  box(solids, x, 0, z0 - 2.4, x + 9.6, top + 0.8, 40.4, 'apt-wall');
  // The south end behind the stairs, the north wing wall.
  box(solids, g0, 0, z0 - 2.4, x, top + 0.8, z0, 'apt-wall');
  box(solids, g0 - 0.2, top, z0 - 2.4, x + 9.6, top + 0.8, 36.2, 'concrete-old');
  const lane = 1.35;
  const sz = z1 + 1.5; // the stairs run south from here
  const steps = 8;
  const run = 0.32;
  const half = sz + steps * run; // the half landing
  const sx0 = g0 - lane - 0.1;
  for (let f = 0; f < floors; f++) {
    const y = f * rise;
    if (f > 0) box(solids, g0, y - 0.2, z0, x, y, z1, 'concrete-old');
    // Landing across both flights.
    if (f > 0) box(solids, sx0, y - 0.2, z1, x, y, sz, 'concrete-old');
    // Parapet of the gallery, with a railing above; the way out of the ground floor stays open.
    if (f > 0) {
      box(solids, g0 - 0.12, y - 0.2, z0, g0, y + 0.55, z1, 'concrete-old');
      box(solids, g0 - 0.1, y + 0.55, z0, g0 - 0.02, y + 1.1, z1, 'hidden');
      const F = flatFrame(g0 - 0.06, 0, (z0 + z1) / 2, -Math.PI / 2);
      wallQuad(P, F, -(z1 - z0) / 2, y + 0.55, (z1 - z0) / 2, y + 1.12, 0, 'railing');
      for (let k = 0; k < 9; k++) {
        const q = hash01(140, f, k);
        const u = -(z1 - z0) / 2 + k * 2.5;
        const h = 0.6 + q * 2;
        if (q < 0.62) face(P, F, [[u, y + 0.6 - h, -0.1], [u + 2.6, y + 0.6 - h, -0.1], [u + 2.6, y + 1.1, -0.1], [u, y + 1.1, -0.1]], [[u / 3.2, 0.01], [(u + 2.6) / 3.2, 0.01], [(u + 2.6) / 3.2, 0.99], [u / 3.2, 0.99]], 'ivy', 1.05);
      }
      // Rail around the landing's open west side.
      box(solids, sx0 - 0.1, y - 0.2, z1, sx0, y + 1.05, sz, 'concrete-old');
      box(solids, sx0, y - 0.2, z1 - 0.1, g0, y + 1.05, z1, 'concrete-old');
    }
    if (f < floors - 1) {
      // Up along the wall side, back along the street side.
      for (let i = 0; i < steps; i++) {
        const a = y + ((i + 1) * rise) / 2 / steps;
        const b = y + rise / 2 + ((i + 1) * rise) / 2 / steps;
        box(solids, g0 + 0.05, a - 0.24, sz + i * run, x, a, sz + (i + 1) * run, 'concrete-old');
        box(solids, sx0, b - 0.24, half - (i + 1) * run, g0 - 0.05, b, half - i * run, 'concrete-old');
      }
      box(solids, sx0, y + rise / 2 - 0.2, half, x, y + rise / 2, half + 1.5, 'concrete-old');
      box(solids, sx0 - 0.1, y + rise / 2 - 0.2, sz, sx0, y + rise + 0.95, half + 1.5, 'concrete-old');
      box(solids, sx0, y + rise / 2 - 0.2, half + 1.5, x, y + rise + 0.95, half + 1.6, 'concrete-old');
      // The wall between the flights.
      box(solids, g0 - 0.05, y + 0.0, sz, g0 + 0.05, y + rise - 0.2, half, 'apt-wall');
    } else {
      box(solids, g0 - 0.05, y, sz, x, y + 1.05, sz + 0.1, 'concrete-old');
    }
    for (let k = 0; k < per; k++) {
      const n = f * per + k;
      const z = z1 - (k + 0.5) * gap;
      if (n < APT_LEVELS.length) o.props.push({ uid: 'apt:' + APT_LEVELS[n], kind: 'apt-door', x: x - 0.02, y, z, rotY: -Math.PI / 2, color: [0x3f6b62, 0x7a4a3a, 0x4a5a7a, 0x7a6a3a, 0x5a4a6a][f] });
      box(decor, x - 0.03, y + 1.1, z + 0.85, x, y + 2, z + 1.5, 'car-glass');
      box(decor, x - 0.07, y + 1.02, z + 0.8, x, y + 1.1, z + 1.55, 'concrete-old');
      if (hash01(150, n) < 0.35) {
        prism(P, x - 0.35, z + 1.2, 0.13, 0.17, y, y + 0.3, 7, 'brick');
        tuft(P, x - 0.35, y + 0.28, z + 1.2, 0.6, 0.6, n % 2 ? 'wildflowers' : 'fern', n);
      }
    }
    for (const z of [z0 + 4, z0 + 11, z0 + 18]) {
      box(decor, x - 1, y + rise - 0.3, z - 0.3, x - 0.8, y + rise - 0.21, z + 0.3, 'glow');
      lights.push({ x: x - 0.9, y: y + rise - 0.6, z, I: 0.9 });
    }
  }
  const roofZ = half + 1.6;
  box(solids, x - 0.02, 0, roofZ, x, top + 0.8, 36.2, 'apt-wall');
  box(solids, sx0 - 0.1, 0, roofZ, x, top + 0.8, 40.4, 'apt-wall');
  box(solids, sx0 - 0.1, top - 0.2, z1, x, top, roofZ, 'concrete-old');
  const [F] = sideFrame(sx0 - 0.1, roofZ, x, 40.4, 'w');
  const wF = (40.4 - roofZ) / 2;
  ivy(P, F, -wF, wF, 0, top + 1, 151, 1);
  box(decor, sx0 - 0.16, 5.4, roofZ + 0.5, sx0 - 0.1, 11.4, roofZ + 1.9, 'sg-apt');
  const [G] = sideFrame(g0, z0 - 2.4, x, z0, 'w');
  ivy(P, G, -1.2, 1.2, 0, top + 1, 152, 1);
  ivy(P, flatFrame(g0 - 0.25, 0, (z0 + 36) / 2, -Math.PI / 2), -(36 - z0) / 2, (36 - z0) / 2, top - 2, top + 0.9, 153, 0.7, false);
  // The front garden: a path to the galleries, hedges either side of it.
  box(decor, 9, 0, z0 - 2.4, g0, 0.03, 40.4, 'moss-ground');
  box(decor, 9, 0, 19, g0, 0.05, 22, 'old-paving');
  box(decor, g0, 0, z0, x, 0.04, sz + 0.2, 'floor-old');
  for (const [a, b] of [[z0 - 2.2, 17.5], [23.5, 28]]) {
    box(solids, 9, 0, a, 9.5, 0.8, b, 'brick');
    for (let z = a + 0.4; z < b; z += 0.8) tuft(P, 9.25, 0.75, z, 1.1, 0.7, hash01(154, Math.round(z * 10)) < 0.3 ? 'wildflowers' : 'fern', z, 1.05);
  }
  for (let k = 0; k < 26; k++) tuft(P, 9.8 + hash01(155, k) * 2.6, 0.02, z0 - 2 + hash01(156, k) * 14, 0.8, 0.5, ['wildflowers', 'grass-tuft', 'fern'][k % 3], k, 1.05);
  sign(o, 8.9, 1, 17.7, 8.98, 2, 18.9, 'sg-apt-plate');
  box(solids, 8.9, 0, 17.6, 9.1, 2.1, 17.7, 'black-iron');
  o.zones.push({ kind: 'piece', name: 'apartment', x0: g0 - 2, z0, x1: x, z1: roofZ });
}

/** Where a boss's door stands: x, z, the way it faces. */
export function doorPlace(id: BossId): [number, number, number] {
  const a = (((BOSS_IDS as BossId[]).indexOf(id) + 1) * Math.PI * 2) / (BOSS_IDS.length + 1); // from the south, going round
  return [SQUARE.x + Math.sin(a) * SQUARE.ring, SQUARE.z + Math.cos(a) * SQUARE.ring, a + Math.PI];
}

/** The doors around the fountain, each in a stone frame; the south side is the way in. */
function buildBossRing(o: Out, ids: BossId[]): void {
  const P = o.polys;
  ids.forEach((id) => {
    const k = (BOSS_IDS as BossId[]).indexOf(id);
    const [x, z, rot] = doorPlace(id);
    const F = flatFrame(x, 0, z, rot);
    for (const s of [-1, 1]) block(P, F, s * 1.05 - 0.3, 0, -0.25, s * 1.05 + 0.3, 3, 0.45, 'fountain-stone', { sides: true, back: true });
    block(P, F, -1.55, 3, -0.35, 1.55, 3.6, 0.55, 'fountain-stone', { sides: true, back: true, under: true });
    block(P, F, -0.75, 0, 0.1, 0.75, 3, 0.4, 'fountain-stone', { back: true });
    // Two broad steps.
    block(P, F, -1.6, 0, -1.3, 1.6, 0.12, -0.25, 'fountain-stone', { sides: true });
    ivy(P, flatFrame(x + Math.sin(rot) * 0.35, 0, z + Math.cos(rot) * 0.35, rot), -1.5, -0.95, 0.2, 3.1, 810 + k, 1);
    ivy(P, flatFrame(x - Math.sin(rot) * 0.5, 0, z - Math.cos(rot) * 0.5, rot + Math.PI), -1.4, 1.4, 0, 3.6, 830 + k, 0.8);
    for (const s of [-1, 0, 1]) {
      const [px, , pz] = F(s * 0.95, 0, 0.1);
      box(o.solids, px - 0.3, 0, pz - 0.3, px + 0.3, 3.4, pz + 0.3, 'hidden');
    }
    const [dx, , dz] = F(0, 0, 0.05);
    o.props.push({ uid: 'boss:' + id, kind: 'boss-door', x: dx, y: 0.02, z: dz, rotY: rot });
  });
}

/** The open-air bath: two pools among rocks, a wash place, a rest hut. */
function buildSpring(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  // Bamboo fence.
  for (const [a, b, c, d] of [[24.3, -62, 52, -61.7], [51.7, -62, 52, -28], [38, -28.3, 52, -28]]) {
    box(solids, a, 0, b, c, 2.8, d, 'bamboo');
    box(decor, a - 0.05, 2.8, b - 0.05, c + 0.05, 2.9, d + 0.05, 'wood-dark');
  }
  for (const [k, s] of SPRINGS.entries()) {
    const n = 26;
    for (let i = 0; i < n; i++) {
      const [a, b] = [(i / n) * Math.PI * 2, ((i + 1) / n) * Math.PI * 2];
      P.push({ mat: s.water, p: [s.x, 0.4, s.z, s.x + Math.cos(b) * s.rx, 0.4, s.z + Math.sin(b) * s.rz, s.x + Math.cos(a) * s.rx, 0.4, s.z + Math.sin(a) * s.rz], uv: [0, 0, 1, 0, 1, 1] });
    }
    o.zones.push({ kind: 'water', x0: s.x - s.rx * 0.86, z0: s.z - s.rz * 0.8, x1: s.x + s.rx * 0.86, z1: s.z + s.rz * 0.8 });
    const m = Math.round((Math.PI * (s.rx + s.rz)) / 0.95);
    for (let i = 0; i < m; i++) {
      const a = (i / m) * Math.PI * 2;
      const q = 0.42 + hash01(600 + k, i) * 0.4;
      // Low stepping stones where you walk in (west), boulders elsewhere.
      const way = Math.abs(Math.abs(a - Math.PI)) < 0.5;
      const h = way ? 0.3 : hash01(601 + k, i) < 0.3 ? 0.9 + hash01(602, i) * 0.8 : 0.5 + hash01(603, i) * 0.25;
      const [x, z] = [s.x + Math.cos(a) * (s.rx + 0.1), s.z + Math.sin(a) * (s.rz + 0.1)];
      const mat = hash01(604 + k, i) < 0.25 ? 'onsen-rock-red' : 'onsen-rock';
      prism(P, x, z, q * 1.25, q * 0.8, 0, h, 6, mat, { turn: i, dx: (hash01(605, i) - 0.5) * 0.2 });
      box(solids, x - q * 0.8, 0, z - q * 0.8, x + q * 0.8, h, z + q * 0.8, 'hidden');
      if (i % 4 === 1 && !way) tuft(P, x + Math.cos(a) * 0.7, 0.02, z + Math.sin(a) * 0.7, 1, 0.8, 'fern', i);
    }
  }
  // Water runs in from a bamboo spout.
  box(solids, 44.6, 0, -52.4, 45.4, 1.3, -51.6, 'onsen-rock');
  box(decor, 43.2, 1.25, -52.07, 44.9, 1.37, -51.93, 'bamboo');
  box(decor, 43.2, 0.4, -52.05, 43.26, 1.27, -51.95, 'falling-water');
  // The rest hut: a roof on posts, benches, baskets.
  for (const [x, z] of [[27, -60.6], [33.4, -60.6], [27, -56.6], [33.4, -56.6]]) box(solids, x - 0.1, 0, z - 0.1, x + 0.1, 2.8, z + 0.1, 'cedar-dark');
  box(decor, 26.6, 0, -61, 33.8, 0.12, -56.2, 'cedar');
  box(solids, 26.6, 0.4, -61, 33.8, 0.48, -60.2, 'cedar');
  for (const e of [-1, 1]) {
    const F = flatFrame(30.2, 0, -58.6, e > 0 ? 0 : Math.PI);
    face(P, F, [[-4.1, 2.7, -3], [4.1, 2.7, -3], [4.1, 4.2, 0], [-4.1, 4.2, 0]], [[0, 0], [8.2, 0], [8.2, 3.4], [0, 3.4]], 'old-boards');
    face(P, F, [[-4.1, 4.15, 0], [4.1, 4.15, 0], [4.1, 2.65, -3], [-4.1, 2.65, -3]], [[0, 0], [8.2, 0], [8.2, 3.4], [0, 3.4]], 'cedar-dark', 0.6);
  }
  for (let k = 0; k < 5; k++) box(solids, 27.6 + k * 1.2, 0.48, -60.95, 28.3 + k * 1.2, 0.8, -60.45, k % 2 ? 'oke-yellow' : 'cedar');
  for (const [x, z] of [[30, -57], [26, -39], [36, -43.5], [47, -45], [46, -33]]) {
    // Stone lanterns.
    prism(P, x, z, 0.3, 0.22, 0, 0.2, 6, 'fountain-stone');
    prism(P, x, z, 0.12, 0.12, 0.2, 0.95, 6, 'fountain-stone');
    prism(P, x, z, 0.26, 0.26, 0.95, 1.3, 6, 'lantern');
    prism(P, x, z, 0.46, 0.06, 1.3, 1.62, 6, 'fountain-stone');
    box(solids, x - 0.2, 0, z - 0.2, x + 0.2, 1.5, z + 0.2, 'hidden');
    lights.push({ x, y: 1.3, z, I: 1 });
  }
  leafyTree(o, 48, -57, 8, 3.4, 'leaf-card-gold', 91);
  leafyTree(o, 49, -41, 9, 3.6, 'leaf-card', 92);
  leafyTree(o, 27.5, -33, 7, 2.8, 'leaf-card-gold', 93);
  // Stepping stones from the square.
  for (let k = 0; k < 9; k++) prism(P, 25 + k * 0.95, -44.5 - (k > 4 ? (k - 4) * 0.9 : 0) + (k % 2) * 0.3, 0.42, 0.4, 0, 0.07, 7, 'fountain-stone', { turn: k });
  for (let k = 0; k < 70; k++) {
    const [x, z] = [25 + hash01(610, k) * 26, -61 + hash01(611, k) * 32];
    if (SPRINGS.some((s) => ((x - s.x) / (s.rx + 1)) ** 2 + ((z - s.z) / (s.rz + 1)) ** 2 < 1) || (z < -55.5 && x < 34.5) || (x < 34 && Math.abs(z + 45.5) < 3)) continue;
    tuft(P, x, 0.02, z, 0.8 + hash01(612, k) * 0.7, 0.5 + hash01(613, k) * 0.6, ['fern', 'grass-tuft', 'wildflowers', 'pampas'][k % 4], k, 1.05);
  }
  o.zones.push({ kind: 'piece', name: 'spring', x0: 24.6, z0: -61, x1: 51, z1: -29 });
}

/** The shooting range: a firing line, lanes with rails for the targets, sandbags and a backstop. */
function buildRange(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  const R = RANGE;
  for (const [a, b, c, d] of [[R.x0, R.z0 - 0.4, R.x1, R.z0], [R.x0, R.z1, R.x1, R.z1 + 0.4], [R.x0, R.z0, R.x0 + 0.5, R.z1]]) box(solids, a, 0, b, c, 5, d, 'concrete-old');
  const [B, w] = sideFrame(R.x0, R.z0, R.x0 + 0.5, R.z1, 'e');
  ivy(P, B, -w, w, 1.4, 5.3, 200, 0.7, false);
  ivy(P, flatFrame(-40, 0, R.z0, 0), -16, 16, 0, 5.3, 201, 0.6);
  ivy(P, flatFrame(-40, 0, R.z1, Math.PI), -16, 16, 0, 5.3, 202, 0.6);
  // Sandbags along the backstop.
  for (let i = 0; i < 4; i++) for (let z = R.z0 + 0.4 + (i % 2) * 0.4; z < R.z1 - 0.8; z += 0.82) box(decor, R.x0 + 0.5, i * 0.32, z, R.x0 + 1.15 - i * 0.1, i * 0.32 + 0.3, z + 0.78, 'sandbag');
  box(solids, R.x0 + 0.5, 0, R.z0, R.x0 + 1.1, 1.28, R.z1, 'hidden');
  // Counters on the firing line; ways through on both ends.
  for (let z = R.z0 + 3; z < R.z1 - 4; z += 4.6) {
    box(solids, R.line - 0.35, 0.92, z, R.line + 0.35, 1, z + 3.6, 'old-boards');
    for (const q of [z + 0.1, z + 3.4]) box(solids, R.line - 0.3, 0, q, R.line + 0.3, 0.92, q + 0.1, 'old-boards');
    box(decor, R.line - 0.1, 1, z + 0.5, R.line + 0.15, 1.16, z + 0.85, 'crate');
  }
  // A light roof over the shooters.
  for (let z = R.z0 + 0.8; z < R.z1; z += 7) for (const x of [R.line - 0.6, -26]) box(solids, x - 0.07, 0, z - 0.07, x + 0.07, 3.2, z + 0.07, 'rust');
  box(decor, R.line - 1.1, 3.2, R.z0 + 0.3, -25.4, 3.3, R.z1 - 0.3, 'corrugated');
  for (const z of [-56, -45, -34]) lights.push({ x: -29, y: 2.8, z, I: 1.5 }), box(decor, -29.4, 3.05, z - 0.5, -28.6, 3.15, z + 0.5, 'glow');
  // Distance boards.
  for (const [k, x] of [-38.6, -45.6, -52.4].entries()) for (const z of [R.z0 + 0.1, R.z1 - 0.14]) box(decor, x - 0.7, 2.2, z, x + 0.7, 2.9, z + 0.04, ['sg-8m', 'sg-15m', 'sg-22m'][k]);
  for (const b of BOTS) {
    box(decor, b.x - 0.06, 0.03, b.z - b.slide - 0.5, b.x + 0.06, 0.09, b.z + b.slide + 0.5, 'rust');
    if (b.slide) for (const s of [-1, 1]) box(decor, b.x - 0.15, 0.02, b.z + s * (b.slide + 0.5) - 0.06, b.x + 0.15, 0.3, b.z + s * (b.slide + 0.5) + 0.06, 'rust');
  }
  // The start panel for the timed round.
  box(solids, -27.9, 0, -38.2, -27.5, 1.35, -37.4, 'vault-steel');
  box(decor, -27.5, 0.85, -38.05, -27.47, 1.25, -37.55, 'sg-start');
  o.props.push({ uid: 'range', kind: 'spot', x: -27.4, y: -0.05, z: -37.8, rotY: Math.PI / 2 });
  for (const [x, z] of [[-34.6, -47.5], [-42, -57], [-42, -33]]) rubble(o, x, z, 0.9, 5, Math.round(x));
  for (let k = 0; k < 46; k++) {
    const [x, z] = [R.x0 + 2 + hash01(620, k) * 22, R.z0 + 1 + hash01(621, k) * 28];
    if (BOTS.some((b) => Math.abs(b.x - x) < 1.4 && Math.abs(b.z - z) < b.slide + 1.4)) continue;
    tuft(P, x, 0.02, z, 0.7, 0.35 + hash01(622, k) * 0.2, ['grass-tuft', 'wildflowers', 'fern'][k % 3], k, 1.05);
  }
  o.zones.push({ kind: 'piece', name: 'range', x0: R.x0 + 1, z0: R.z0, x1: R.x1 - 0.6, z1: R.z1 });
}

// --- Cutting it into chunks -----------------------------------------------------

let layout: Out | null = null;
let crowd: Folk[] = [];
type Cells = Map<string, { solids: Box[]; decor: Box[]; polys: Poly[]; props: Prop[]; zones: Zone[] }>;
let cells: Cells | null = null;
let doorCells: Cells = new Map();
let doorKey = '';

/** The whole town in world coordinates (without the bosses' doors). */
export function townLayout(): Out {
  if (!layout) {
    crowd = crowdOf(() => (layout = build()));
    occluders.length = 0;
    for (const b of layout!.solids) if (b.maxY > 3 && b.mat !== 'invisible' && b.mat !== 'hidden' && (b.maxX - b.minX) * (b.maxZ - b.minZ) > 6) occluders.push([b.minX, b.minY, b.minZ, b.maxX, b.maxY, b.maxZ]);
  }
  return layout!;
}

/** Everyone in town. */
export function townPeople(): Folk[] {
  townLayout();
  return [...FOLK, ...crowd];
}

/** The doors of the bosses challenged so far, and only those (user design). */
function doorsOf(ids: string[]): Cells {
  const list = (BOSS_IDS as BossId[]).filter((id) => ids.includes(id));
  if (list.join() !== doorKey) {
    doorKey = list.join();
    const o = emptyOut();
    buildBossRing(o, list);
    doorCells = cut(o);
  }
  return doorCells;
}

function cellsOf(): Cells {
  return (cells ??= cut(townLayout()));
}

/** Cut a layout in world coordinates into chunks. */
function cut(L: Out): Cells {
  const m: Cells = new Map();
  const cell = (cx: number, cz: number) => {
    const k = cx + ',' + cz;
    let c = m.get(k);
    if (!c) m.set(k, (c = { solids: [], decor: [], polys: [], props: [], zones: [] }));
    return c;
  };
  const spread = (x0: number, z0: number, x1: number, z1: number, f: (cx: number, cz: number, a: number, b: number, c: number, d: number) => void) => {
    for (let cx = Math.floor(x0 / S); cx * S < x1; cx++)
      for (let cz = Math.floor(z0 / S); cz * S < z1; cz++) {
        const [a, b] = [Math.max(x0, cx * S), Math.max(z0, cz * S)];
        const [c, d] = [Math.min(x1, (cx + 1) * S), Math.min(z1, (cz + 1) * S)];
        if (c - a > 1e-6 && d - b > 1e-6) f(cx, cz, a - cx * S, b - cz * S, c - cx * S, d - cz * S);
      }
  };
  for (const list of ['solids', 'decor'] as const)
    for (const b of L[list]) {
      // (A picture must not be cut in two: it goes whole into the cell its middle is in.)
      if (b.mat.startsWith('sg-')) {
        const [cx, cz] = [Math.floor((b.minX + b.maxX) / 2 / S), Math.floor((b.minZ + b.maxZ) / 2 / S)];
        cell(cx, cz)[list].push({ ...b, minX: b.minX - cx * S, maxX: b.maxX - cx * S, minZ: b.minZ - cz * S, maxZ: b.maxZ - cz * S });
      } else spread(b.minX, b.minZ, b.maxX, b.maxZ, (cx, cz, minX, minZ, maxX, maxZ) => cell(cx, cz)[list].push({ ...b, minX, minZ, maxX, maxZ }));
    }
  for (const z of L.zones) spread(z.x0, z.z0, z.x1, z.z1, (cx, cz, x0, z0, x1, z1) => cell(cx, cz).zones.push({ ...z, x0, z0, x1, z1 }));
  for (const p of L.polys) {
    const n = p.p.length / 3;
    let [x, z] = [0, 0];
    for (let i = 0; i < n; i++) (x += p.p[i * 3] / n), (z += p.p[i * 3 + 2] / n);
    const [cx, cz] = [Math.floor(x / S), Math.floor(z / S)];
    cell(cx, cz).polys.push({ ...p, p: p.p.map((v, i) => (i % 3 === 0 ? v - cx * S : i % 3 === 2 ? v - cz * S : v)) });
  }
  for (const p of L.props) {
    const [cx, cz] = [Math.floor(p.x / S), Math.floor(p.z / S)];
    cell(cx, cz).props.push({ ...p, x: p.x - cx * S, z: p.z - cz * S });
  }
  return m;
}

const SUN = (() => {
  const d = SKY_PRESETS.haze.sunDir;
  const l = Math.hypot(...d);
  return d.map((v) => v / l) as [number, number, number];
})();

/** Is the sun hidden behind a building, seen from here? */
function shaded(x: number, y: number, z: number, occ: typeof occluders): boolean {
  for (const b of occ) {
    const tx0 = (b[0] - x) / SUN[0];
    const tx1 = (b[3] - x) / SUN[0];
    let t0 = Math.max(0.05, Math.min(tx0, tx1));
    let t1 = Math.max(tx0, tx1);
    const ty0 = (b[1] - y) / SUN[1];
    const ty1 = (b[4] - y) / SUN[1];
    t0 = Math.max(t0, ty0);
    t1 = Math.min(t1, ty1);
    const tz0 = (b[2] - z) / SUN[2];
    const tz1 = (b[5] - z) / SUN[2];
    t0 = Math.max(t0, Math.min(tz0, tz1));
    t1 = Math.min(t1, Math.max(tz0, tz1));
    if (t1 > t0) return true;
  }
  return false;
}

/** Daylight with real shade from the buildings, and the lamps. */
function townLight(cx: number, cz: number): LightSampler {
  const L = townLayout();
  const [mx, mz] = [(cx + 0.5) * S, (cz + 0.5) * S];
  const lamps = sampler(0, null, L.lights.filter((l) => Math.abs(l.x - mx) < S && Math.abs(l.z - mz) < S));
  const occ = occluders.filter((b) => b[0] < mx + 60 && b[3] > mx - 60 && b[2] < mz + 60 && b[5] > mz - 60);
  return (x, y, z, nx, ny, nz) => {
    const sun = Math.max(0, nx * SUN[0] + ny * SUN[1] + nz * SUN[2]);
    const sky = 0.47 + 0.16 * Math.max(0, ny) - (ny < -0.5 ? 0.16 : 0);
    const dark = shaded(x + nx * 0.1, y + 0.05, z + nz * 0.1, occ);
    const lit = dark ? 0 : 0.18 + sun * 0.66;
    // Under a roof the lamps do the work: pools of light, never washed out.
    const l = lamps(x, y, z, nx, ny, nz);
    return dark ? Math.min(1.02, sky * 0.82 + l * 0.42) : Math.min(1.4, sky + lit + l * 0.75);
  };
}

export const levelSafeTown: LevelDefinition = {
  id: SAFE_LEVEL,
  title: 'SAFE LEVEL',
  name: '木漏れ日町',
  subtitle: '木漏れ日町',
  threatClass: 0,
  chunkSize: S,
  ceilingHeight: 40,
  palette: {
    wallTex: 'concrete-old',
    floorTex: 'asphalt-old',
    ceilingTex: 'white',
    lightColor: 0xfff0d0,
    fogColor: SKY_PRESETS.haze.horizon,
    fogDensity: 0.0125,
    ambient: 0.7,
    lightTint: [1.06, 1, 0.88],
  },
  generator: (ctx, cx, cz): ChunkData => {
    const c = cellsOf().get(cx + ',' + cz);
    const d = doorsOf(ctx.doors ?? []).get(cx + ',' + cz);
    const data: ChunkData = {
      levelId: ctx.level.id, cx, cz, size: S,
      solids: [...(c?.solids ?? []), ...(d?.solids ?? [])].map((b) => ({ ...b })),
      decor: c?.decor ?? [],
      polys: c?.polys.length || d ? [...(c?.polys ?? []), ...(d?.polys ?? [])] : undefined,
      lights: [], floors: [], ceilings: [], items: [],
      props: [...(c?.props ?? []), ...(d?.props ?? [])].map((p) => ({ ...p })),
      zones: c?.zones ?? [],
    };
    // The ground reaches past the edge, so nothing ends in mid-air.
    if (cx >= -4 && cx <= 3 && cz >= -6 && cz <= 3) data.floors.push({ x0: 0, z0: 0, x1: S, z1: S, y: 0 });
    return data;
  },
  lightSampler: (_ctx, cx, cz) => townLight(cx, cz),
  setPieces: [
    { id: 'gate', name: '町の門', desc: '蔦に覆われた門。ここから外の階層へ出ていける。' },
    { id: 'apartment', name: '青葉ハイツ', desc: '一度訪れた階層につながる扉が並ぶマンション。' },
    { id: 'store', name: '百貨店の跡', desc: '吹き抜けに大きな木が育った百貨店。調査隊員たちが天幕を張って暮らしている。' },
    { id: 'myroom', name: '自分の部屋', desc: '百貨店の一番手前の小さな部屋。武器庫と寝床がある。' },
    { id: 'hq', name: '調査本部', desc: '持ち帰られた記録が集まる、散らかった部屋。' },
    { id: 'living', name: '二階の居住区', desc: '窓際の寝床、共同の食卓、並んだ寝台。' },
    { id: 'lab', name: '研究所', desc: 'エンティティの検体と、アーモンドウォーターを調べている。' },
    { id: 'hospital', name: '野戦病院', desc: '外で傷ついた隊員が運び込まれる天幕。' },
    { id: 'camp', name: '野営地', desc: '焚き火を囲んで天幕が並ぶ。' },
    { id: 'market', name: '市場の通り', desc: '持ち寄った品を並べる屋台。' },
    { id: 'greenhouse', name: '温室', desc: '古い窓枠で組んだ温室。野菜を育てている。' },
    { id: 'fountain', name: '円い泉の広場', desc: '泉を囲んで、一度挑んだ強敵の扉が立ち上がる。' },
    { id: 'spring', name: '露天の温泉', desc: '湯に浸かると、傷が癒えていく。' },
    { id: 'range', name: '射撃場', desc: '的のBOTが並ぶ練習場。' },
    { id: 'canteen', name: '食堂', desc: '調査隊員たちが集まる食堂。' },
    { id: 'armoury', name: '武器係の作業場', desc: '壊れた銃を直して、人に配っている。' },
  ],
  lootTable: { perCell: 0, rules: [] },
  exits: [
    {
      kind: 'door',
      prop: 'metal-door',
      targets: ['1', '2', '4.3', '13', '27', '37', '139', '111', '303', '1000', '120', '77', '451', '212', '186', 'sento'].map((levelId) => ({ levelId, weight: 1 })),
      discovery: '町の門をくぐると、別の階層に出る。',
    },
  ],
  drainMul: 0,
  hallucination: 0,
  footstep: 'concrete',
  ambience: { humFreq: 0, humGain: 0, noiseGain: 0.012, noiseCutoff: 700 },
  environment: 'open-sky',
  sky: { kind: 'haze' },
  soundscape: 'town',
  kindLabel: '安全レベル',
  topology: 'closed',
  meshDetail: 1.3,
  spawn: { x: 0, y: 0, z: 59.5, yaw: 0 },
  arrival: () => ({ x: 0, y: 0, z: 59.5, yaw: 0 }),
};
