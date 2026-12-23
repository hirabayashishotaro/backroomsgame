/**
 * The ruin of the department store, where most of the survey members live
 * (user design: the only safe place there is, crowded and untidy).
 * Ground floor: a hall round a tree under the open sky, tents, a first-aid
 * corner, a soup kitchen; at the front a passage with your own small room
 * first, then bunk rooms, a kitchen, a computer room and the survey
 * headquarters. Two stairs lead up to the living floor: curtained nooks
 * along the windows, a dormitory, a lounge, a workshop.
 */
import { hash01 } from '../../core/rng';
import { box, type Out } from '../shapes/kit';
import { block, flatFrame, prism, wallQuad } from '../shapes/arenaKit';
import { ivy, leafyTree, opening, rubble, sideFrame, sign, tuft, type Side } from './townKit';
import {
  aidBox, barrels, hooks, pinned, bed, belongings, board, bulb, cable, campLight, chair, cloth, computerDesk, curtain, fairyLights, food, medTrolley, papers, Piece, pile, planTable, rack, radioSet,
  serverRack, sickbed, sleepingBag, sofa, stove, table, tent, washing,
} from './townProps';
import { person } from './townFolk';

const [X0, X1, Z0, Z1] = [-37, -9, -20, 26.6];
/** Underside of the ground floor's ceiling, the living floor, its ceiling. */
const H = 4.4;
export const FLOOR2 = 4.65;
const TOP2 = 8.3;
/** The hall under the open sky. */
const HALL = { x0: -30, x1: -18, z0: -9, z1: 7 };
/** Holes in the upper floor over the two stairs: x range, z range, the way up. */
const STAIRS = [
  { x0: -24.4, x1: -18.65, z0: 12.1, z1: 14.1, dir: 1 },
  { x0: -23.75, x1: -18, z0: -19.4, z1: -17.5, dir: -1 },
];
const S = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;

/** A slab with rectangular holes. */
function slab(o: Out, y0: number, y1: number, mat: string): void {
  const holes = [HALL, ...STAIRS];
  const zs = [Z0, Z1 + 1.4, ...holes.flatMap((h) => [h.z0, h.z1])].sort((a, b) => a - b);
  for (let i = 0; i + 1 < zs.length; i++) {
    const [a, b] = [zs[i], zs[i + 1]];
    if (b - a < 0.01) continue;
    const m = (a + b) / 2;
    let x = X0 - 0.4;
    for (const h of holes.filter((q) => q.z0 < m && q.z1 > m).sort((p, q) => p.x0 - q.x0)) {
      box(o.solids, x, y0, a, h.x0, y1, b, mat);
      x = h.x1;
    }
    box(o.solids, x, y0, a, X1, y1, b, mat);
  }
}

export function buildStore(o: Out): void {
  const { solids, decor, polys: P, lights } = o;
  // --- The shell ---
  box(solids, X0 - 0.4, 0, Z0, X0, H, Z1, 'concrete-old');
  box(solids, X0, 0, Z0, X1, H, Z0 + 0.4, 'concrete-old');
  box(solids, X0, 0, Z1 - 0.4, X1, H, Z1 + 1.4, 'concrete-old');
  opening(o, 'e', X1, Z0, Z1, 0, H, [[-4, 8], [19.1, 20.5]], 'store-tile', 3.4);
  box(solids, X1 - 0.3, 2.3, 19.1, X1, 3.4, 20.5, 'store-tile');
  for (const [a, b] of [[-18.5, -12], [-11, -5], [9, 14.8]]) {
    box(decor, X1, 0.6, a, X1 + 0.03, 2.9, b, 'car-glass');
    for (let z = a; z <= b + 0.01; z += (b - a) / 3) box(decor, X1, 0.5, z - 0.05, X1 + 0.07, 3, z + 0.05, 'bronze');
  }
  slab(o, H, H + 0.17, 'store-tile');
  slab(o, H + 0.17, FLOOR2, 'old-boards');
  // The living floor's walls: real windows over the street.
  box(solids, X0 - 0.4, H, Z0, X0, TOP2, Z1 + 1.4, 'plaster-old');
  box(solids, X0, FLOOR2, Z0, X1, TOP2, Z0 + 0.4, 'plaster-old');
  box(solids, X0, FLOOR2, Z1 - 0.4, X1, TOP2, Z1 + 1.4, 'plaster-old');
  box(solids, X1 - 0.35, FLOOR2, Z0, X1, 5.45, Z1 + 1.4, 'store-tile');
  box(solids, X1 - 0.35, 7.6, Z0, X1, TOP2, Z1 + 1.4, 'store-tile');
  let z = Z0;
  for (let c = -17.4; c < 26; c += 4.1) {
    box(solids, X1 - 0.35, 5.45, z, X1, 7.6, c - 1.2, 'store-tile');
    box(decor, X1 - 0.2, 5.45, c - 1.2, X1 - 0.17, 7.6, c + 1.2, 'glass');
    box(solids, X1 - 0.3, 5.45, c - 1.2, X1 - 0.05, 7.6, c + 1.2, 'invisible');
    for (const q of [c - 1.2, c - 0.03, c + 1.14]) box(decor, X1 - 0.22, 5.45, q, X1 - 0.14, 7.6, q + 0.06, 'bronze');
    box(decor, X1 - 0.22, 6.9, c - 1.2, X1 - 0.14, 6.96, c + 1.2, 'bronze');
    z = c + 1.2;
  }
  box(solids, X1 - 0.35, 5.45, z, X1, 7.6, Z1 + 1.4, 'store-tile');
  // Above it: floors nobody can reach any more, around the open hall.
  const T = 19.2;
  const up = (x0: number, z0: number, x1: number, z1: number, h: number) => box(solids, x0, TOP2, z0, x1, h, z1, 'store-tile');
  up(HALL.x1, Z0, X1, Z1 + 1.4, T);
  up(X0 - 0.4, Z0, HALL.x0, Z1 + 1.4, T - 3);
  up(HALL.x0, Z0, HALL.x1, HALL.z0, T - 5);
  up(HALL.x0, HALL.z1, HALL.x1, Z1 + 1.4, T);
  box(solids, HALL.x1 - 0.15, T, Z0 - 0.15, X1 + 0.15, T + 0.7, Z1 + 1.55, 'concrete-old');
  const [EF, w] = sideFrame(X0, Z0, X1, Z1 + 1.4, 'e');
  for (let f = 0; f < 4; f++) {
    const y = H + 0.9 + f * 3.6;
    if (f)
      for (let u = -w + 1.2; u + 2.4 < w; u += 3.35) {
        if (hash01(88, f, Math.round(u * 10)) < 0.1) continue;
        wallQuad(P, EF, u, y, u + 2.3, y + 2.2, -0.03, 'car-glass', 0.8);
        block(P, EF, u - 0.12, y - 0.16, -0.16, u + 2.42, y, 0, 'concrete-old', { sides: true });
        wallQuad(P, EF, u + 1.1, y, u + 1.2, y + 2.2, -0.05, 'bronze');
      }
    block(P, EF, -w, y - 0.75, -0.3, w, y - 0.5, 0, 'concrete-old', { under: true });
  }
  ivy(P, EF, -w, w, TOP2 - 0.6, T + 0.6, 120, 0.85, false);
  ivy(P, EF, -w, w, H + 6, T + 0.6, 121, 0.7, false);
  ivy(P, EF, 5, 13.5, 0, 5.4, 122, 0.8);
  box(decor, X1, H - 0.9, -3.6, X1 + 0.36, H + 0.7, 7.6, 'sg-store');
  sign(o, X1, 8, -13, X1 + 1.5, 13.6, -12.75, 'sg-store-v');
  const [NF, wn] = sideFrame(X0, Z0, X1, Z1, 'n');
  ivy(P, NF, -wn, wn, 0, T, 123, 0.85);
  for (const [a, b, c, d, s] of [[HALL.x0, HALL.z0 - 1, HALL.x1, HALL.z0, 's'], [HALL.x0, HALL.z1, HALL.x1, HALL.z1 + 1, 'n'], [HALL.x0 - 1, HALL.z0, HALL.x0, HALL.z1, 'e'], [HALL.x1, HALL.z0, HALL.x1 + 1, HALL.z1, 'w']] as Array<[number, number, number, number, Side]>) {
    const [F, q] = sideFrame(a, b, c, d, s);
    ivy(P, F, -q, q, TOP2 - 1.2, 14.5, 130 + a, 0.85, false);
    ivy(P, F, -q, q, H - 1.3, FLOOR2 + 0.9, 140 + a, 0.55, false);
  }
  // Pillars, below and above.
  for (const [x, q] of [[-31, -14], [-24, -14], [-17, -14], [-12, -14], [-31, 11], [-24, 11], [-17, 11], [-12, 11], [-31, -2], [-17, -6.5], [-17, 9]]) box(solids, x - 0.35, 0, q - 0.35, x + 0.35, H, q + 0.35, 'store-tile');
  for (const [x, q] of [[-31, -14], [-17, -14], [-31, 11], [-17, 11], [-31, 20], [-24, 20], [-17, 20], [-31, -2], [-17, -2]]) box(solids, x - 0.3, FLOOR2, q - 0.3, x + 0.3, TOP2, q + 0.3, 'store-tile');
  // The stairs, and rails around every hole.
  for (const s of STAIRS) {
    for (let i = 0; i < 15; i++) {
      const a = s.dir > 0 ? s.x0 + 0.2 + i * 0.37 : s.x1 - 0.2 - (i + 1) * 0.37;
      box(solids, a, 0, s.z0 + 0.1, a + 0.37, (FLOOR2 * (i + 1)) / 15, s.z1 - 0.1, i % 2 ? 'metal' : 'concrete-old');
    }
    rail(o, s.x0, s.z0 - 0.06, s.x1, s.z0);
    rail(o, s.x0, s.z1, s.x1, s.z1 + 0.06);
    if (s.dir > 0) rail(o, s.x0 - 0.06, s.z0, s.x0, s.z1);
    else rail(o, s.x1, s.z0, s.x1 + 0.06, s.z1);
  }
  rail(o, HALL.x0, HALL.z0 - 0.06, HALL.x1, HALL.z0);
  rail(o, HALL.x0, HALL.z1, HALL.x1, HALL.z1 + 0.06);
  rail(o, HALL.x0 - 0.06, HALL.z0, HALL.x0, HALL.z1);
  rail(o, HALL.x1, HALL.z0, HALL.x1 + 0.06, HALL.z1);

  hall(o);
  rooms(o);
  livingFloor(o);
  lights.push({ x: -13, y: 3.6, z: 2, I: 1.5 });
}

/** A railing on the living floor along a thin box. */
function rail(o: Out, x0: number, z0: number, x1: number, z1: number): void {
  const long = x1 - x0 > z1 - z0;
  box(o.solids, x0, FLOOR2, z0, x1, FLOOR2 + 1.05, z1, 'hidden');
  box(o.decor, x0, FLOOR2 + 1.02, z0, x1, FLOOR2 + 1.08, z1, 'wood-dark');
  const [cx, cz] = [(x0 + x1) / 2, (z0 + z1) / 2];
  const h = (long ? x1 - x0 : z1 - z0) / 2;
  for (const r of long ? [0, S] : [E, W]) wallQuad(o.polys, flatFrame(cx, 0, cz, r), -h, FLOOR2, h, FLOOR2 + 1.02, 0, 'railing');
}

/** The ground floor around the tree. */
function hall(o: Out): void {
  const { decor, polys: P } = o;
  const h = HALL;
  box(decor, X0, 0, Z0, X1, 0.03, 15.6, 'store-floor');
  box(decor, h.x0 + 0.6, 0.02, h.z0 + 0.6, h.x1 - 0.6, 0.06, h.z1 - 0.6, 'moss-ground');
  leafyTree(o, -24, -1.5, 13, 4.6, 'leaf-card', 71);
  for (let k = 0; k < 34; k++) tuft(P, h.x0 + 0.8 + hash01(9, k) * 10.4, 0.05, h.z0 + 0.8 + hash01(10, k) * 14.4, 1, 0.75, ['fern', 'wildflowers', 'grass-tuft', 'fern'][k % 4], k);
  // Round the tree: benches made of crates, someone with a book, washing.
  for (const [x, z, r] of [[-22.4, 1.8, -2.4], [-26, 1.4, 2.6], [-21.8, -4.2, -0.9]] as const) chair(o, x, 0.05, z, r, 'hallrest');
  washing(o, [-29.6, 2.4, -7.6], [-24.4, 2.5, -8.2], 6);
  tent(o, -27.6, 0.05, -5.6, 0.6, 0xb5652e, 'sleep');
  // Reception by the entrance: who is out, who came back.
  table(o, -13.4, 0, 9.8, S, 1.2, 0.4, { papers: 9, food: 3 });
  person('desk1', -13.4, 0, 10.6, S);
  board(o, -10.3, 0, 13.4, W, 1.5, 1.4, 'sg-board');
  board(o, -13.6, 0, 14.9, S, 1.4, 1.3, 'sg-wboard');
  pile(o, -15.6, 0, 14.6, 5, 1);
  pile(o, -10.2, 0, 15, 4, 2);
  belongings(o, -11.6, 0.03, 8.8, 0.8, 0.5, 4);
  // First aid, screened off by sheets.
  curtain(o, -16.2, -6.9, -12.4, -6.9, 0, 2.2, 0xdfe4e0);
  curtain(o, -16.2, -19.4, -16.2, -13.2, 0, 2.2, 0xdfe4e0);
  for (const [i, q] of [-17.6, -15.2, -12.8, -10.4].entries()) sickbed(o, -10.7, 0, q, W, i === 2 ? undefined : 'patient');
  person('nurse', -12.4, 0, -16.4, 0.9, 'kneel');
  person('nurse', -13.8, 0, -11.2, E);
  medTrolley(o, -14.6, 0, -12.2, 0.3);
  medTrolley(o, -12.7, 0, -18.7, 0);
  rack(o, -14.6, 0, -8, 0, 0.9, 1.9, 'medicine', true);
  aidBox(o, -13, 0, -8.3, 0.4);
  aidBox(o, -13.1, 0.42, -8.25, -0.2);
  chair(o, -14.9, 0, -15.4, E, 'waiting');
  chair(o, -14.9, 0, -14.4, E, 'waiting');
  bulb(o, -13, 3.4, -10.5, 1.8, 1);
  bulb(o, -13, 3.4, -16, 1.8, 1);
  // Tents along the far wall, their owners' things between them.
  for (const [i, q] of [-17.2, -13.2, -8.4, -4.6].entries()) {
    tent(o, -35.2, 0, q, E + (hash01(31, i) - 0.5) * 0.3, [0x5f6b42, 0x4a6a8a, 0xd0a03c, 0x9a4238][i], i % 2 ? 'sleep' : undefined);
    belongings(o, -32.9, 0.03, q + 1.6, 0.8, 0.5, 4);
    campLight(o, -33, 0.03, q + 0.5, 0.8);
  }
  chair(o, -32.6, 0, -11.2, 2.2, 'camper');
  washing(o, [-36.4, 2.5, -10.9], [-31.2, 2.4, -11.4], 6);
  sleepingBag(o, -28.6, 0.03, -16.8, E, 'sleep');
  sleepingBag(o, -28.4, 0.03, -18.4, E);
  sleepingBag(o, -26, 0.03, -11.2, E + 0.1, 'sleep');
  pile(o, -26, 0, -18.6, 5, 3);
  // The soup kitchen: a long pot, a line of people.
  table(o, -35.2, 0, 4.4, E, 2.2, 0.4, { food: 16 });
  stove(o, -34.8, 0, 8.4, true);
  stove(o, -35.8, 0, 9.6, true);
  person('soup', -36.1, 0, 7.4, E, 'lean');
  for (let i = 0; i < 3; i++) person('queue', -33.2 + (i % 2) * 0.2, 0, 8.2 - i * 1.1, W + (i === 1 ? 0.5 : 0));
  rack(o, -36.6, 0, 12.8, E, 1.4, 2.1, 'food');
  pile(o, -34.4, 0, 14.6, 5, 4);
  table(o, -29.4, 0, 12.6, 0.1, 1.3, 0.5, { food: 18 });
  for (const [x, z, r] of [[-30.2, 11.5, 0], [-28.7, 11.6, 0.2], [-30, 13.7, S], [-28.6, 13.7, S - 0.2]] as const) chair(o, x, 0, z, r, 'eating');
  chair(o, -27.2, 0, 11, 1, undefined, true);
  bulb(o, -34, 3.2, 6, 2, 1.2);
  bulb(o, -29.4, 3, 12.6, 2, 1.4);
  rubble(o, -20, 0, 9.4, 1, 6, 77);
  rubble(o, -26, 9.2, 1.1, 7, 78);
  sofa(o, -20.4, 0, -11.2, 0.1, 0x7a5a4a, ['chat', 'chat']);
  sofa(o, -20.6, 0, -14.9, S, 0x5a6a5a, [undefined, 'chat']);
  table(o, -20.4, 0, -13, 0, 0.7, 0.35, { h: 0.42, food: 9 });
  papers(o, -18, 0.03, -12, 1.4, 2.2, 10);
  bulb(o, -20.4, 3.2, -13, 1.9, 1.2);
  bulb(o, -34, 3.4, -13, 1.6, 1);
  o.zones.push({ kind: 'piece', name: 'store', x0: -36, z0: -19, x1: -9.6, z1: 15 });
}

/** The front: a passage from the street, small rooms on both sides, the headquarters at its end. */
function rooms(o: Out): void {
  const { solids, decor } = o;
  const wall = (x0: number, z0: number, x1: number, z1: number, mat = 'my-wall') => box(solids, x0, 0, z0, x1, H, z1, mat);
  const run = (z: number, gaps: Array<[number, number]>) => {
    let x = -27.2;
    for (const [a, b] of [...gaps, [X1 - 0.3, X1 - 0.3] as [number, number]]) {
      wall(x, z, a, z + 0.2);
      if (b > a) {
        box(solids, a, 2.15, z, b, H, z + 0.2, 'my-wall');
        for (const q of [a - 0.05, b]) box(decor, q, 0, z - 0.03, q + 0.05, 2.2, z + 0.23, 'wood-dark');
        box(decor, a - 0.05, 2.15, z - 0.03, b + 0.05, 2.2, z + 0.23, 'wood-dark');
      }
      x = b;
    }
  };
  // Hall side: a wall with one way through.
  wall(X0, 15.6, -27.1, 16);
  wall(-25.9, 15.6, X1 - 0.3, 16);
  box(solids, -27.1, 2.4, 15.6, -25.9, H, 16, 'my-wall');
  box(solids, X0, 3.1, 16, X1 - 0.3, H, Z1 - 0.4, 'my-wall');
  box(decor, X0, 0, 15.6, X1, 0.04, Z1 - 0.4, 'my-floor');
  run(20.7, [[-24.4, -23.3], [-20, -18.9], [-15.6, -14.5], [-10.9, -9.8]]);
  // (The north side starts east of the way through to the hall.)
  wall(-25.9, 16, -25.7, 19.1);
  for (const [a, b] of [[-25.9, -24.5], [-23.4, -18.6], [-17.5, -13], [-11.9, X1 - 0.3]]) wall(a, 18.9, b, 19.1);
  for (const [a, b] of [[-24.5, -23.4], [-18.6, -17.5], [-13, -11.9]]) {
    box(solids, a, 2.15, 18.9, b, H, 19.1, 'my-wall');
    for (const q of [a - 0.05, b]) box(decor, q, 0, 18.87, q + 0.05, 2.2, 19.13, 'wood-dark');
  }
  for (const x of [-21.4, -15.2]) wall(x, 16, x + 0.2, 18.9);
  for (const x of [-22.9, -18.5, -14.05]) wall(x, 20.9, x + 0.15, Z1 - 0.4);
  // The headquarters' wall with a wide way in.
  wall(-27.4, 20.7, -27.2, Z1 - 0.4);
  wall(-27.4, 16, -27.1, 19.1);
  box(solids, -27.4, 2.4, 19.1, -27.2, H, 20.7, 'my-wall');
  // The passage: coats, boots, crates, notices, a lamp every few metres.
  for (const x of [-12, -17, -22]) bulb(o, x, 2.6, 19.9, 1.1, 0.5);
  pile(o, -16.6, 0, 19.55, 2, 5);
  belongings(o, -21.4, 0.04, 20.3, 0.9, 0.12, 5);
  belongings(o, -12.8, 0.04, 20.4, 0.7, 0.1, 4);
  cable(o, 0.03, [[-10, 20.55], [-15, 20.5], [-20, 20.55], [-26.8, 20.2]]);
  sign(o, X1 + 0.02, 2.35, 18.9, X1 + 0.1, 2.95, 20.7, 'sg-myroom');
  // Walls that have been lived against.
  hooks(o, -14, 0, 19.12, 0, 5);
  hooks(o, -20.6, 0, 19.12, 0, 6);
  hooks(o, -12.4, 0, 20.68, S, 4);
  hooks(o, -21.6, 0, 20.68, S, 4);
  for (const [x, z, r, w, n] of [[-10.4, 19.11, 0, 1.6, 9], [-16.4, 19.11, 0, 1.6, 10], [-23, 19.11, 0, 0.7, 6], [-17.2, 20.69, S, 2, 14], [-25.8, 20.69, S, 2, 14]] as const) pinned(o, x, 0, z, r, w, n);
  papers(o, -17, 0.045, 19.9, 7, 0.5, 26);
  food(o, -17.2, 0.045, 20.45, 2, 0.12, 6);
  food(o, -24, 0.045, 20.4, 1.4, 0.12, 5);
  myRoom(o);

  // Bunks for the night shift.
  for (const [i, x] of [-17.75, -16.3, -14.85].entries()) bed(o, x + (i === 2 ? 0.25 : 0), 0, 25.1, S, { bunk: true, steel: true, asleep: [['sleep', undefined], [undefined, 'sleep'], ['sleep', 'sleep']][i] as [string?, string?] });
  belongings(o, -17.4, 0.04, 22.4, 0.7, 0.8, 7);
  rack(o, -18.1, 0, 21.9, E, 0.7, 1.7, 'files');
  chair(o, -16.4, 0, 22.6, 0.8);
  washing(o, [-18.3, 2.3, 23.4], [-14.1, 2.3, 23.2], 6);
  bulb(o, -16.2, 2.5, 22.8, 1.8);
  pinned(o, -14.06, 0, 22.4, W, 1.8, 11);
  pinned(o, -18.34, 0, 23.6, E, 2.4, 13);
  papers(o, -16.3, 0.045, 22.6, 1.6, 1.2, 12);
  // A kitchen that is never tidied.
  table(o, -20.4, 0, 23.8, 0, 1.25, 0.55, { food: 30 });
  for (const [x, z, r] of [[-21.2, 22.8, 0], [-19.6, 22.7, 0.2], [-20.9, 24.9, S], [-19.7, 24.8, S]] as const) chair(o, x, 0, z, r, z < 24 ? 'eating' : undefined);
  rack(o, -20.6, 0, 25.95, S, 1.9, 2.1, 'food');
  stove(o, -22.3, 0, 21.6);
  pile(o, -22.2, 0, 25.4, 4, 6);
  food(o, -19.4, 0.04, 21.6, 0.5, 0.4, 6);
  chair(o, -18.9, 0, 25.4, 2, undefined, true);
  bulb(o, -20.4, 2.4, 23.8, 2.2);
  pinned(o, -18.51, 0, 23, W, 2.6, 14);
  hooks(o, -22.74, 0, 23.8, E, 5);
  food(o, -20.6, 0.045, 24.2, 1.6, 1.2, 14);
  papers(o, -20.6, 0.045, 23.4, 1.6, 1.8, 10);
  // Data: everything the teams bring back is typed in here.
  computerDesk(o, -26.75, 0, 22.4, E, 1.1, 'data', 3);
  computerDesk(o, -26.75, 0, 24.9, E, 1.1, 'data', 3);
  computerDesk(o, -23.2, 0, 24.6, W, 1.1, 'data', 2);
  serverRack(o, -23.25, 0, 22.6, W);
  serverRack(o, -25, 0, 25.8, S);
  papers(o, -25, 0.04, 23.6, 0.7, 1.6, 14);
  cable(o, 0.04, [[-25, 25.4], [-24.9, 23], [-23.8, 21.3]]);
  bulb(o, -25, 2.5, 23.6, 1.2);
  pinned(o, -22.91, 0, 23.6, W, 3, 22);
  pinned(o, -27.19, 0, 23.6, E, 3.4, 26);
  // Stores, a washroom, another dormitory.
  rack(o, -14.75, 0, 17.4, E, 1, 2.2, 'water', true);
  rack(o, -9.65, 0, 17.4, W, 1.1, 2.2, 'food', true);
  pile(o, -11, 0, 16.6, 5, 7);
  pile(o, -13.1, 0, 16.5, 4, 8);
  person('stores', -12.3, 0, 17.7, 0.2);
  bulb(o, -12.2, 2.5, 17.5, 1.7);
  bed(o, -20.7, 0, 17.1, E, { bunk: true, asleep: ['sleep', undefined] });
  bed(o, -16.2, 0, 16.6, W, { bunk: true, asleep: [undefined, 'sleep'] });
  belongings(o, -18.3, 0.04, 16.7, 0.8, 0.4, 5);
  person('awake', -18.2, 0, 17.6, 0.3, 'floor');
  bulb(o, -18.4, 2.5, 17.6, 1.6);
  for (let i = 0; i < 2; i++) new Piece(o, -25.2 + i * 0.75, 0, 16.4, 0).b(-0.33, 0, -0.32, 0.33, 0.9, 0.3, 0xe2e4de).can(0, 0, 0.2, 0.9, 0.93, 0x8a9498, 0.2, 12).b(-0.28, 0.78, -0.33, 0.1, 0.86, -0.32, 0x5a6064).hit(-0.33, -0.32, 0.33, 0.3, 0.9);
  washing(o, [-25.6, 2.2, 17.9], [-21.5, 2.2, 17.6], 7);
  belongings(o, -22.4, 0.04, 17, 0.6, 0.6, 8);
  person('laundry', -23.9, 0, 17.8, 2.6);
  bulb(o, -23.6, 2.5, 17.4, 1.5);

  // --- The headquarters ---
  pinned(o, -36.98, 0, 21, E, 7.5, 44);
  pinned(o, -30, 0, 26.18, S, 3, 22);
  pinned(o, -34, 0, 16.02, 0, 3, 14);
  sleepingBag(o, -34.8, 0.04, 22.9, 0.3, 'sleep');
  food(o, -31.8, 0.045, 24, 2, 0.7, 12);
  barrels(o, -35.9, 0, 25.6, 2);
  planTable(o, -31.8, 0, 21, E, 1.9, 0.95);
  for (const [x, z, r] of [[-33.4, 20.2, E], [-33.5, 21.9, E + 0.2], [-30.2, 20.6, W], [-30.1, 22, W - 0.3], [-31.6, 18.4, 0]] as const) person('hq', x, 0, z, r, z > 21.8 ? 'lean' : 'stand');
  computerDesk(o, -36.2, 0, 18, E, 1.3, 'data', 3);
  computerDesk(o, -36.2, 0, 21, E, 1.3, 'data', 3);
  computerDesk(o, -36.2, 0, 24, E, 1.3, '', 3);
  serverRack(o, -34.4, 0, 16.4, 0);
  serverRack(o, -33.7, 0, 16.4, 0);
  table(o, -29.6, 0, 25.6, S, 1.6, 0.4, { papers: 7, food: 3 });
  radioSet(o, -30.3, 0.74, 25.65, S);
  radioSet(o, -28.8, 0.74, 25.65, S + 0.15);
  chair(o, -30.2, 0, 24.8, 0, 'radio');
  chair(o, -28.8, 0, 24.7, 0.1, 'radio');
  board(o, -31.2, 0, 16.03, 0, 1.6, 1.5, 'sg-board', false, 0.9);
  board(o, -28.6, 0, 16.03, 0, 0.75, 1.3, 'sg-anatomy', false, 1);
  board(o, -27.45, 0, 23.2, W, 1.7, 1.5, 'sg-wboard', false, 0.95);
  board(o, -33.4, 0, 26.17, S, 1.8, 1.6, 'sg-plan', false, 0.9);
  rack(o, -27.75, 0, 17.3, W, 1, 2.2, 'files');
  pile(o, -34.2, 0, 25.4, 4, 9);
  pile(o, -28.2, 0, 21.9, 3, 10);
  papers(o, -32, 0.04, 21.5, 3.4, 3.6, 40);
  belongings(o, -29.4, 0.04, 23.6, 0.7, 0.5, 4);
  cable(o, 0.04, [[-34.2, 17], [-33.4, 19], [-35.3, 22.6]]);
  cable(o, 0.04, [[-34, 17], [-30, 18.6], [-27.6, 20.4]], 0x7a3a2a);
  cable(o, 0.04, [[-29.6, 25.2], [-32.6, 24], [-35.4, 24.6]]);
  bed(o, -29, 0, 17.6, E, { steel: true, asleep: ['sleep'] });
  for (const [x, z] of [[-31.8, 19.8], [-31.8, 22.4], [-35, 24.6], [-29.2, 25]]) bulb(o, x, 2.5, z, 1.5);
  o.zones.push({ kind: 'piece', name: 'hq', x0: -36.8, z0: 16, x1: -27.4, z1: 26.2 });
}

/** Your room: the first door on the left. Small, shared with whoever sleeps in the upper bunk, never tidy. */
function myRoom(o: Out): void {
  const { solids, decor } = o;
  const [x0, x1, z0, z1] = [-13.9, X1 - 0.3, 20.9, 25.4];
  box(solids, x0, 0, z1, x1, H, Z1 - 0.4, 'my-wall');
  box(decor, x1 - 0.02, 0, z0, x1, 3.1, z1, 'my-wall');
  // Two beds, one above the other: the lower one is yours.
  bed(o, x0 + 0.5, 0, 24.35, S, { bunk: true, asleep: [undefined, 'roommate'] });
  o.props.push({ uid: 'bed', kind: 'spot', x: x0 + 1.05, y: -0.35, z: 24, rotY: E });
  // The weapon vault, a rack of pegs over it.
  box(solids, -11.7, 0, z1 - 0.65, -9.75, 2.1, z1, 'vault-steel');
  box(decor, -10.75, 0.1, z1 - 0.67, -10.7, 2, z1 - 0.65, 'black-iron');
  for (const x of [-10.98, -10.6]) box(decor, x, 1, z1 - 0.71, x + 0.13, 1.28, z1 - 0.65, 'bronze');
  box(decor, -11.7, 1.86, z1 - 0.67, -9.75, 1.95, z1 - 0.65, 'hazard');
  o.props.push({ uid: 'vault', kind: 'spot', x: -10.7, y: 0, z: z1 - 0.68, rotY: S });
  pile(o, -10.4, 2.1, z1 - 0.32, 2, 11);
  // The desk: a machine for the day's notes, supper, a photograph.
  computerDesk(o, x0 + 0.42, 0, 21.95, E, 0.85, '', 2);
  board(o, x0 + 0.02, 0, 22, E, 0.8, 0.75, 'sg-board', false, 1.4);
  // Shelf, food on the floor, clothes on a line, boots, a rug that has seen better days.
  rack(o, x1 - 0.22, 0, 22.7, W, 0.85, 1.95, 'food');
  box(decor, -12.6, 0.04, 22.2, -10.3, 0.055, 24.1, 'red-carpet');
  food(o, -10.2, 0.05, 23.9, 0.32, 0.4, 7);
  belongings(o, -12.2, 0.05, 24.6, 0.4, 0.3, 5);
  papers(o, -11.6, 0.055, 22.7, 0.9, 0.7, 12);
  pile(o, -9.95, 0, 21.25, 1, 12);
  washing(o, [x0 + 0.1, 2.45, 23.1], [x1 - 0.1, 2.4, 23.5], 6);
  new Piece(o, -11.5, 0.05, 23.5, 0.4).b(-0.3, 0, -0.3, 0.3, 0.12, 0.3, 0xb5652e, 'cloth').b(0.45, 0, -0.1, 0.72, 0.22, 0.16, 0x7a5a38, 'plank').can(0.58, 0.02, 0.04, 0.22, 0.32, 0xe8e2d0);
  campLight(o, -10.05, 0.42, 21.2, 0.5);
  bulb(o, -11.5, 2.5, 22.6, 2);
  fairyLights(o, [x0 + 0.1, 2.75, 21.1], [x1 - 0.1, 2.7, 21.2], 0.2);
  prism(o.polys, -13.5, 23.05, 0.12, 0.16, 0.04, 0.3, 7, 'brick');
  tuft(o.polys, -13.5, 0.28, 23.05, 0.5, 0.6, 'fern', 1);
  pinned(o, x1 - 0.03, 0, 24.1, W, 1.2, 9);
  pinned(o, -12.6, 0, z0 + 0.01, 0, 2.2, 15);
  hooks(o, x0 + 0.02, 0, 23.25, E, 2);
  sleepingBag(o, -10.9, 0.06, 23.7, W + 0.15);
  o.zones.push({ kind: 'piece', name: 'myroom', x0, z0, x1, z1 });
}

/** The living floor. */
function livingFloor(o: Out): void {
  const Y = FLOOR2;
  const n = (k: number) => hash01(8900, k);
  // Nooks along the windows, each somebody's home behind a curtain.
  for (let i = 0; i < 7; i++) {
    const [a, b] = [-19 + i * 4.1, -15.1 + i * 4.1];
    const c = cloth(i * 1.7);
    curtain(o, -14.4, b + 0.1, -9.5, b + 0.1, Y, 2.3, c);
    if (i % 3 !== 1) curtain(o, -14.4, a + (i % 2 ? 1.9 : 0.1), -14.4, a + (i % 2 ? 3.9 : 2.1), Y, 2.3, c);
    const m = (a + b) / 2;
    if (i % 4 === 0) {
      bed(o, -10.6, Y, a + 0.75, W, { bunk: true, asleep: ['sleep', i ? undefined : 'sleep'] });
      table(o, -10.1, Y, m + 0.7, W, 0.6, 0.35, { food: 6, papers: 3 });
      chair(o, -11, Y, m + 0.7, E, 'home');
    } else if (i % 4 === 1) {
      sleepingBag(o, -10.7, Y, a + 0.7, W, 'sleep');
      sleepingBag(o, -10.7, Y, a + 1.7, W);
      person('home', -12.6, Y, b - 0.7, W, 'floor');
      stove(o, -13.4, Y, b - 0.7);
      food(o, -12.4, Y, b - 0.4, 0.5, 0.2, 5);
    } else if (i % 4 === 2) {
      sofa(o, -10.1, Y, m, W, cloth(i + 3), ['home', i % 2 ? undefined : 'home']);
      table(o, -11.5, Y, m, W, 0.5, 0.3, { h: 0.4, food: 7 });
      new Piece(o, -13.6, Y, m, E).b(-0.35, 0, -0.2, 0.35, 0.45, 0.2, 0x7a5a38, 'plank').b(-0.3, 0.45, -0.2, 0.3, 0.92, 0.2, 0x2a2622).pic(-0.24, 0.52, 0.16, 0.86, -0.205, 'sg-scr-wave').hit(-0.35, -0.2, 0.35, 0.2, 0.9);
    } else {
      bed(o, -10.6, Y, a + 0.7, W, { asleep: [undefined] });
      rack(o, -10.2, Y, b - 0.3, S, 0.7, 1.7, 'files');
      person('reader', -12.6, Y, m + 0.3, E, 'floor');
      papers(o, -12, Y, m + 0.3, 0.6, 0.5, 7);
    }
    belongings(o, -12.6, Y, m - 0.4, 1, 0.8, 5);
    campLight(o, -13.8, Y, a + 0.6, 0.9);
    if (i % 2) washing(o, [-14.2, Y + 2.4, m], [-9.6, Y + 2.4, m + 0.2], 6);
    pile(o, -13.8, Y, b - 0.45, 1 + (i % 3), 20 + i);
  }
  fairyLights(o, [-16.6, Y + 3, -19], [-16.6, Y + 3, -4], 0.4);
  fairyLights(o, [-16.6, Y + 3, -3], [-16.4, Y + 3, 10.5], 0.4);
  papers(o, -16, Y, -4, 1.2, 13, 34);
  belongings(o, -16.9, Y, -12, 0.4, 5, 10);
  belongings(o, -16.9, Y, 3, 0.4, 5, 8);
  // The dormitory: rows of field beds, half of them taken.
  for (let i = 0; i < 8; i++)
    for (const [r, z] of [25, 21.6].entries()) {
      const x = -35.8 + i * 2.05 + (r ? 0.3 : 0);
      if ((r && i === 2) || (r && i === 3)) continue;
      const asleep = n(i * 2 + r) < 0.6;
      if (n(40 + i * 2 + r) < 0.7) bed(o, x, Y, z, S, { steel: true, asleep: asleep ? ['sleep'] : undefined });
      else bed(o, x, Y, z, S, { bunk: true, asleep: [asleep ? 'sleep' : undefined, n(60 + i) < 0.5 ? 'sleep' : undefined] });
      belongings(o, x + 1.02, Y, z - 0.3, 0.1, 0.6, 2);
    }
  curtain(o, -36.9, 19.6, -31.5, 19.6, Y, 2.2, 0x6d6f72);
  washing(o, [-30.8, Y + 2.6, 18.4], [-24.2, Y + 2.7, 18.2], 9);
  for (const x of [-33, -27, -21]) bulb(o, x, Y + 2.8, 23.2, 1.1, 0.8);
  // Tents between the dormitory and the stairs.
  for (const [i, [x, z, r]] of ([[-13, 24.6, W], [-13, 21.6, W + 0.2], [-13.2, 18, W - 0.1], [-12.6, 14.8, W]] as const).entries()) {
    tent(o, x, Y, z, r, [0xd0a03c, 0x4a6a8a, 0x5f6b42, 0xb5652e][i], i % 2 ? undefined : 'sleep');
    belongings(o, x - 2, Y, z + 0.9, 0.5, 0.4, 3);
  }
  campLight(o, -15.6, Y, 19.8, 1.4);
  person('night', -16, Y, 18.6, 0.5, 'floor');
  person('night', -15.2, Y, 21, S - 0.4, 'floor');
  food(o, -15.7, Y, 19.3, 0.4, 0.3, 5);
  // A long common table that has never been cleared.
  table(o, -31.6, Y, 14.6, 0, 2.6, 0.55, { food: 40, papers: 4 });
  for (let i = 0; i < 5; i++) {
    if (i !== 3) chair(o, -33.6 + i, Y, 13.6, (n(80 + i) - 0.5) * 0.5, i % 2 ? undefined : 'eating');
    if (i !== 1) chair(o, -33.6 + i, Y, 15.6, S + (n(90 + i) - 0.5) * 0.5, i % 2 ? 'eating' : undefined);
  }
  rack(o, -36.6, Y, 13.6, E, 1.5, 2, 'food');
  rack(o, -36.6, Y, 17, E, 1.3, 2, 'water');
  stove(o, -35.6, Y, 11);
  stove(o, -35.2, Y, 9.9);
  person('soup', -34.3, Y, 10.4, W, 'lean');
  pile(o, -33, Y, 9.6, 4, 30);
  bulb(o, -32.8, Y + 2.3, 14.6, 1.7, 1.3);
  bulb(o, -30.4, Y + 2.3, 14.6, 1.7, 1.3);
  // Knocked together in the west: a workshop, washing, a radio for the evening.
  table(o, -36.4, Y, 4.6, E, 1.7, 0.42, { papers: 3 });
  rack(o, -36.65, Y, 0.6, E, 1.4, 2, 'tools');
  person('fixer', -35.4, Y, 4.8, W, 'lean');
  new Piece(o, -36.4, Y + 0.74, 5.2, E).b(-0.3, 0, -0.15, 0.2, 0.14, 0.1, 0x3a3e44).b(0.3, 0, -0.1, 0.5, 0.25, 0.1, 0xb0483a).can(-0.5, 0, 0.08, 0, 0.2, 0x8a9094);
  radioSet(o, -36.4, Y + 0.74, 3.6, E);
  pile(o, -35.8, Y, 7.6, 5, 31);
  washing(o, [-36.7, Y + 2.4, -3.4], [-31.4, Y + 2.5, -3.6], 7);
  washing(o, [-36.7, Y + 2.4, -5.2], [-31.4, Y + 2.5, -5], 7);
  person('laundry', -33.8, Y, -2.4, S);
  belongings(o, -34.2, Y, -6.4, 1.3, 0.5, 9);
  bulb(o, -34.4, Y + 2.6, 4, 1.7, 1);
  bulb(o, -34.4, Y + 2.6, -4.4, 1.4, 1);
  // People who arrived last sleep wherever there was floor left.
  for (const [i, [x, z, r]] of ([[-32.4, 1.4, 0.2], [-34.6, -0.6, E], [-32, 5.6, S], [-32.6, -8.6, E + 0.2]] as const).entries()) sleepingBag(o, x, Y, z, r, i === 2 ? undefined : 'sleep');
  belongings(o, -33.2, Y, 2.6, 1.6, 2.4, 12);
  papers(o, -33.6, Y, 2, 2.6, 6, 26);
  food(o, -33.4, Y, 0.2, 0.7, 0.6, 7);
  pinned(o, -36.98, Y, 7.4, E, 3, 18);
  pinned(o, -36.98, Y, -2, E, 3, 16);
  hooks(o, -36.98, Y, -5.4, E, 6);
  pinned(o, -36.98, Y, -10.6, E, 3, 16);
  pinned(o, -36.98, Y, -16.6, E, 3, 16);
  tent(o, -30.8, Y, -11.6, 0.3, 0x8a3a30, 'sleep');
  belongings(o, -31.4, Y, -15.6, 3.6, 2.4, 14);
  papers(o, -31.4, Y, -15.4, 4.6, 3, 34);
  food(o, -31, Y, -16.8, 1.2, 0.8, 9);
  pile(o, -24.8, Y, -18.8, 5, 34);
  // The lounge in the north: sofas, books, cards, a guitar nobody can tune.
  sofa(o, -35.9, Y, -14, E, 0x7a4a3a, ['chat', undefined]);
  sofa(o, -33.6, Y, -18.6, 0, 0x4a6a6a, ['chat', 'chat']);
  table(o, -33.6, Y, -15, 0.2, 0.75, 0.45, { h: 0.45, food: 9, papers: 5 });
  rack(o, -30.4, Y, -19.3, 0, 1.4, 2.2, 'files');
  rack(o, -27.4, Y, -19.3, 0, 1.4, 2.2, 'files');
  table(o, -27.4, Y, -13.6, 0.1, 0.6, 0.6, { papers: 10 });
  for (const [x, z, r] of [[-28.6, -13.7, E], [-26.2, -13.5, W], [-27.4, -14.8, 0]] as const) chair(o, x, Y, z, r, 'cards');
  chair(o, -27.2, Y, -12.4, S);
  sleepingBag(o, -21, Y, -12, E, 'sleep');
  sleepingBag(o, -21.2, Y, -13.4, E + 0.1, 'sleep');
  sleepingBag(o, -21, Y, -14.9, E - 0.1);
  belongings(o, -19.2, Y, -13.6, 0.5, 1.4, 6);
  pile(o, -24.6, Y, -11, 3, 32);
  barrels(o, -36, Y, -10.6, 2);
  bulb(o, -33.8, Y + 2.5, -15.6, 1.9, 1.1);
  bulb(o, -27.4, Y + 2.3, -13.6, 1.6, 1.3);
  bulb(o, -21, Y + 2.6, -13.2, 1.1, 1);
  fairyLights(o, [-36.8, Y + 3, -10], [-24, Y + 3, -10], 0.4);
  for (const [x, z] of [[-30.7, -9.6], [-17.4, 7.6], [-30.8, 7.7], [-17.3, -9.5]]) {
    prism(o.polys, x, z, 0.2, 0.27, Y, Y + 0.42, 8, 'brick');
    tuft(o.polys, x, Y + 0.4, z, 0.9, 1, 'fern', x);
  }
  o.zones.push({ kind: 'piece', name: 'living', y0: FLOOR2 - 0.6, x0: -36.8, z0: -19.4, x1: -9.4, z1: 26 });
}
