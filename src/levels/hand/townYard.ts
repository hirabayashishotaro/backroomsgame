/**
 * The yard north of the square (user design: more of the town, with all sorts
 * of facilities): a research laboratory (creatures in tanks, almond water
 * under test), a field hospital, a glasshouse, a camp of tents, a market and
 * a workshop at the back gate. Reached through the arch under the old block.
 */
import { hash01 } from '../../core/rng';
import { box, type Out } from '../shapes/kit';
import { flatFrame, prism } from '../shapes/arenaKit';
import { ivy, leafyTree, oldBuilding, oldCar, opening, rubble, sideFrame, sign, tuft } from './townKit';
import {
  aidBox, awning, barrels, bed, belongings, board, bulb, cable, cage, campfire, campLight, cart, chair, cloth, computerDesk, curtain, examTable, fairyLights, food, generator, labBench, labMachine,
  hooks, medTrolley, papers, pinned, Piece, pile, planter, rack, radioSet, sandbags, serverRack, sickbed, sleepingBag, SPECIMENS, specimenTank, stall, stove, table, tent, washing, waterTank,
} from './townProps';
import { person } from './townFolk';

const S = Math.PI;
const E = Math.PI / 2;
const W = -Math.PI / 2;
export const YARD = { x0: -44, x1: 44, z0: -126, z1: -76 };

export function buildYard(o: Out): void {
  const { solids, decor, polys: P } = o;
  const Y = YARD;
  // The old block north of the square, a wide arch through it.
  oldBuilding(o, -24, -76, -6.5, -68, 0, 22.4, 'facade-grey', 42, { sides: ['s', 'n'], balconies: ['s'], ivy: 0.75 });
  oldBuilding(o, 6.5, -76, 24, -68, 0, 22.4, 'facade-grey', 44, { sides: ['s', 'n'], balconies: ['s'], ivy: 0.75 });
  oldBuilding(o, -6.5, -76, 6.5, -68, 6.2, 22.4, 'facade-grey', 45, { sides: ['s', 'n'], ivy: 0.6 });
  sign(o, -2.2, 4.9, -67.95, 2.2, 6.1, -67.85, 'sg-yard');
  for (const s of [-1, 1]) bulb(o, s * 3, 4.8, -72, 2.4, 1.4);
  pile(o, -5.4, 0, -73.4, 5, 40);
  cart(o, 5, 0, -71.5, 0.2);
  belongings(o, 5.2, 0, -74.2, 0.6, 0.8, 5);
  // What closes it in.
  oldBuilding(o, -46, -76, -24, -61, 0, 24, 'facade-cream', 46, { sides: ['n', 'e'], ivy: 0.7 });
  oldBuilding(o, 24, -76, 46, -62.4, 0, 27, 'facade-grey', 47, { sides: ['n', 'w'], ivy: 0.7 });
  oldBuilding(o, -60, -128, Y.x0, -76, 0, 22.4, 'facade-grey', 48, { sides: ['e'], balconies: ['e'], ivy: 0.7 });
  oldBuilding(o, Y.x1, -128, 60, -76, 0, 25.6, 'facade-cream', 49, { sides: ['w'], balconies: ['w'], ivy: 0.7 });
  oldBuilding(o, -44, -142, -7, Y.z0, 0, 19.2, 'facade-cream', 50, { sides: ['s'], balconies: ['s'], ivy: 0.7 });
  oldBuilding(o, 7, -142, 44, Y.z0, 0, 22.4, 'facade-grey', 51, { sides: ['s'], balconies: ['s'], ivy: 0.7 });
  box(solids, -7, 0, -127, 7, 5.5, Y.z0, 'rust');
  for (let x = -6.5; x < 7; x += 1.3) box(decor, x, 0, Y.z0, x + 0.12, 5.5, Y.z0 + 0.08, 'black-iron');
  ivy(P, flatFrame(0, 0, Y.z0, 0), -7, 7, 0, 5.8, 460, 0.6);
  box(decor, Y.x0, 0, Y.z0, Y.x1, 0.015, Y.z1, 'moss-ground');
  box(decor, -7, 0, Y.z0, 7, 0.022, -68, 'old-paving');

  lab(o);
  hospital(o);
  glasshouse(o);
  camp(o);
  avenue(o);

  for (let k = 0; k < 190; k++) {
    const [x, z] = [Y.x0 + 1 + hash01(700, k) * 86, Y.z0 + 1 + hash01(701, k) * 48];
    if (Math.abs(x) < 7 ? hash01(702, k) < 0.75 : (x < -11 && x > -43 && ((z > -107 && z < -79) || z < -108)) || (x > 11 && x < 41 && z < -108)) continue;
    tuft(P, x, 0.015, z, 0.7 + hash01(703, k) * 0.8, 0.4 + hash01(704, k) * 0.7, ['grass-tuft', 'fern', 'wildflowers', 'pampas'][k % 4], k, 1.05);
  }
}

/** The laboratory: a hall of samples, the water room, the entity room. */
function lab(o: Out): void {
  const { solids, decor, polys: P } = o;
  const [x0, x1, z0, z1, H] = [-42, -12, -106, -80, 3.9];
  oldBuilding(o, x0, z0, x1, z1, H + 0.2, 14.4, 'facade-grey', 52, { sides: ['e', 's', 'n'], ivy: 0.6 });
  box(solids, x0, H, z0, x1, H + 0.2, z1, 'lab-wall');
  box(solids, x0, 0, z0, x1, H, z0 + 0.3, 'lab-wall');
  box(solids, x0, 0, z1 - 0.3, x1, H, z1, 'lab-wall');
  box(solids, x0, 0, z0, x0 + 0.3, H, z1, 'lab-wall');
  opening(o, 'e', x1, z0, z1, 0, H + 0.2, [[-95.5, -90.5]], 'concrete-old', 3);
  const [N] = sideFrame(x0, z0, x1, z1, 's');
  ivy(P, N, -15, 15, 0, 4.4, 461, 0.7);
  box(decor, x0, 0, z0, x1, 0.035, z1, 'lab-floor');
  sign(o, x1, 3.15, -95.2, x1 + 0.12, 4.75, -90.8, 'sg-lab');
  // Walls inside: two ways into the rooms, a window to look through.
  const ix = -20.2;
  const cut = (a: number, b: number) => box(solids, ix, 0, a, ix + 0.2, H, b, 'lab-wall');
  cut(z0, -101);
  cut(-98.6, -93.2);
  cut(-93, -88.4);
  cut(-86, z1);
  for (const [a, b] of [[-101, -98.6], [-88.4, -86]]) box(solids, ix, 2.5, a, ix + 0.2, H, b, 'lab-wall');
  box(solids, x0, 0, -93.2, ix + 0.2, H, -93, 'lab-wall');

  // The hall: samples coming in, lockers, a counter, notices.
  table(o, -14.4, 0, -89, W, 1.3, 0.4, { papers: 8, food: 2, steel: true });
  person('labdesk', -13.5, 0, -88.6, W);
  computerDesk(o, -19.7, 0, -96, E, 1.1, 'data', 2);
  board(o, -19.98, 0, -91.5, E, 1.6, 1.4, 'sg-board', false, 1);
  board(o, -12.36, 0, -99, W, 1.5, 1.4, 'sg-anatomy', false, 1);
  pile(o, -13.4, 0, -103.6, 6, 41);
  pile(o, -15.4, 0, -104.6, 5, 42);
  pile(o, -13.2, 0, -82, 5, 43);
  rack(o, -16.4, 0, -80.55, S, 1.6, 2.2, 'water', true);
  rack(o, -18.8, 0, -80.55, S, 0.8, 2.2, 'files', true);
  cage(o, -18.9, 0, -104.8, 0.0, 2);
  cage(o, -13.3, 0, -100.6, W, 3);
  aidBox(o, -13, 0, -86.4, W);
  for (const z of [-83, -92, -102]) bulb(o, -16, 3.2, z, 2, 0.7);
  papers(o, -16, 0.04, -92, 2.6, 9, 26);
  cable(o, 0.035, [[-19.2, -95], [-18.2, -90], [-19.6, -87.2], [-23, -87]]);
  belongings(o, -13.4, 0.04, -84.4, 0.6, 0.6, 4);
  sofaBench(o, -15.8, -99.6);
  // Samples nobody has got round to: crates in the middle of the floor, notes on every wall.
  pile(o, -16.6, 0, -86.6, 6, 46);
  pile(o, -17.4, 0, -93.4, 5, 47);
  barrels(o, -14.2, 0, -97.4, 3);
  medTrolley(o, -17, 0, -90.4, 0.5);
  sickbed(o, -16.6, 0, -103.6, E, 'patient');
  hooks(o, -12.32, 0, -82.8, W, 6);
  pinned(o, -12.32, 0, -87.6, W, 2.6, 18);
  pinned(o, -12.32, 0, -103, W, 3.4, 20);
  pinned(o, -19.98, 0, -84, E, 3, 20);
  pinned(o, -19.98, 0, -97, E, 2.6, 18);

  // Almond water: every bottle anyone brings in is weighed, boiled, lit through.
  // (Two rows back to back: each worked at from its own side.)
  labBench(o, -31, 0, -87, S, 3.4, ['water', 'water', 'water']);
  labBench(o, -31, 0, -86.2, 0, 3.4, ['water', 'water']);
  labBench(o, -33.4, 0, -80.85, S, 3, ['water']);
  rack(o, -27.4, 0, -80.6, S, 1.8, 2.3, 'water', true);
  rack(o, -23.4, 0, -80.6, S, 1.8, 2.3, 'water', true);
  labMachine(o, -41.3, 0, -82.4, E, 1);
  labMachine(o, -41.3, 0, -84.2, E, 0);
  labMachine(o, -41.3, 0, -86, E, 2);
  labMachine(o, -41.3, 0, -87.6, E, 1);
  computerDesk(o, -41.1, 0, -90.6, E, 1.4, 'data', 3);
  // A still, three jars high.
  const p = new Piece(o, -24.2, 0, -91.6, 0);
  for (let i = 0; i < 3; i++) p.can(-1 + i, 0, 0.34, 0.5, 1.15, [0xd8c070, 0xe4d8a8, 0xeef2f0][i], 0.34, 12).can(-1 + i, 0, 0.36, 1.15, 1.22, 0x8a9498, 0.12, 12).can(-1 + i, 0, 0.05, 1.22, 1.6, 0x9aa4a8).b(-1.25 + i, 0, -0.25, -0.75 + i, 0.5, 0.25, 0x4a5256);
  p.b(-1, 1.55, -0.04, 1, 1.63, 0.04, 0x9aa4a8).hit(-1.4, -0.35, 1.4, 0.35, 1.6);
  person('water', -24, 0, -90.4, S, 'lean');
  board(o, -34, 0, -92.97, 0, 2, 1.5, 'sg-wboard', false, 1);
  board(o, -30.4, 0, -92.97, 0, 1.1, 1.4, 'sg-water', false, 1.05);
  pile(o, -27.6, 0, -92, 4, 44);
  food(o, -24, 0.04, -83.4, 1.2, 0.8, 7);
  papers(o, -31, 0.04, -89.6, 8, 1.8, 24);
  for (const x of [-38, -31, -24]) for (const z of [-83.4, -89.4]) bulb(o, x, 3.1, z, 1.9, 0.8);
  cable(o, 0.035, [[-40.6, -89], [-36, -88.6], [-27.6, -89], [-24, -91]]);

  table(o, -36.4, 0, -84.2, 0.1, 1.3, 0.5, { papers: 9, food: 6, steel: true });
  table(o, -26, 0, -87.4, E + 0.1, 1.2, 0.45, { papers: 8, food: 8, steel: true });
  person('water', -26.9, 0, -87.2, E, 'lean');
  person('water', -36.2, 0, -85.2, 0, 'lean');
  pile(o, -37.4, 0, -88.4, 6, 48);
  pile(o, -34, 0, -91.8, 4, 49);
  pile(o, -29, 0, -82.4, 4, 50);
  barrels(o, -22.4, 0, -84.4, 3);
  serverRack(o, -38.6, 0, -92.5, 0);
  // Bottles by the crate, by the row, on the floor.
  for (let i = 0; i < 30; i++) {
    const [u, v] = [i % 10, Math.floor(i / 10)];
    if (hash01(720, i) > 0.2) new Piece(o, -29.6 + u * 0.13, 0.036, -84.6 + v * 0.14, 0).can(0, 0, 0.035, 0, 0.16, 0xe8eef0).can(0, 0, 0.036, 0.05, 0.11, 0xe0c060).can(0, 0, 0.016, 0.16, 0.21, 0x3a6ab0);
  }
  pinned(o, -41.68, 0, -86.5, E, 10, 46);
  pinned(o, -27, 0, -92.98, 0, 4, 26);
  pinned(o, -20.22, 0, -90.6, W, 3.6, 22);
  // The entity room: tanks along two walls, the table in the middle.
  SPECIMENS.forEach((k, i) => (i < 4 ? specimenTank(o, -40.2 + i * 2.6, 0, -104.6, 0, k) : specimenTank(o, -41, 0, -101.8 + (i - 4) * 2.6, E, k)));
  examTable(o, -31.6, 0, -98.8, 0.12);
  person('entity', -33, 0, -98.6, E, 'lean');
  person('entity', -30.3, 0, -99.2, W);
  person('entity', -31.5, 0, -96.9, S, 'lean');
  medTrolley(o, -33.2, 0, -100.4, 0.6);
  examTable(o, -26.2, 0, -100.2, E + 0.15);
  person('entity', -28, 0, -100.4, E, 'lean');
  medTrolley(o, -25, 0, -99, 2);
  table(o, -36.6, 0, -99.6, 0.5, 1, 0.45, { papers: 10, food: 3, steel: true });
  person('entity', -36.4, 0, -98.4, S + 0.4, 'lean');
  pile(o, -29.4, 0, -102.6, 5, 51);
  pile(o, -33.4, 0, -94.6, 5, 52);
  cage(o, -22.4, 0, -99.2, W, 1);
  pinned(o, -36, 0, -93.22, S, 5, 26);
  pinned(o, -26, 0, -93.22, S, 4, 24);
  pinned(o, -20.22, 0, -96.6, W, 2.4, 14);
  hooks(o, -31.6, 0, -93.22, S, 5);
  labBench(o, -36, 0, -93.7, S, 2.6, ['entity']);
  labBench(o, -28.6, 0, -93.7, S, 2.2, ['entity']);
  cage(o, -22.2, 0, -104.6, 0, 2);
  cage(o, -24.4, 0, -104.7, 0.1, 4);
  person('keeper', -23.2, 0, -102.6, S);
  computerDesk(o, -28.4, 0, -105.1, 0, 1.4, 'data', 3);
  serverRack(o, -26.4, 0, -105.2, 0);
  labMachine(o, -21, 0, -96, W, 2);
  board(o, -20.24, 0, -103, W, 1.4, 1.5, 'sg-anatomy', false, 1);
  person('tankwatch', -37.6, 0, -102.6, S - 0.3);
  papers(o, -31, 0.04, -99, 7, 4, 26);
  cable(o, 0.035, [[-39, -103.6], [-34, -103], [-29, -104]], 0x7a3a2a);
  cable(o, 0.035, [[-40.2, -99], [-36, -101.6], [-28, -103.8]]);
  pile(o, -22, 0, -94.6, 5, 45);
  for (const [x, z] of [[-37, -97.6], [-25.4, -98.4]]) bulb(o, x, 3.1, z, 1.3, 0.8);
  o.zones.push({ kind: 'piece', name: 'lab', x0: x0 + 0.4, z0: z0 + 0.4, x1: x1 - 0.4, z1: z1 - 0.4 });
}

function sofaBench(o: Out, x: number, z: number): void {
  new Piece(o, x, 0, z, 0).b(-1, 0.36, -0.22, 1, 0.44, 0.22, 0x8a9494).b(-0.9, 0, -0.15, -0.82, 0.36, 0.15, 0x5a6266).b(0.82, 0, -0.15, 0.9, 0.36, 0.15, 0x5a6266).hit(-1, -0.22, 1, 0.22, 0.44);
  person('waiting', x - 0.4, 0, z, 0, 'sit');
}

/** The field hospital: sheets for walls, a roof of canvas, more beds than nurses. */
function hospital(o: Out): void {
  const { solids, decor } = o;
  const [x0, x1, z0, z1] = [12, 40, -124, -109.5];
  box(decor, x0, 0, z0, x1, 0.04, z1, 'old-boards');
  for (let x = x0; x <= x1; x += 7) for (const z of [z0, (z0 + z1) / 2, z1]) box(solids, x - 0.08, 0, z - 0.08, x + 0.08, z === z0 || z === z1 ? 3.1 : 4.3, z + 0.08, 'wood-dark');
  const mz = (z0 + z1) / 2;
  const p = new Piece(o, (x0 + x1) / 2, 0, mz, 0);
  const [hw, hd] = [(x1 - x0) / 2 + 0.4, (z1 - z0) / 2 + 0.5];
  for (let i = 0; i < 8; i++) {
    const [a, b] = [-hw + (i * hw) / 4, -hw + ((i + 1) * hw) / 4];
    const c = i % 2 ? 0xd8d4c4 : 0xe8e4d6;
    p.f([[a, 3, -hd], [b, 3, -hd], [b, 4.35, 0], [a, 4.35, 0]], c, 'cloth', true).f([[a, 4.35, 0], [b, 4.35, 0], [b, 3, hd], [a, 3, hd]], c, 'cloth', true, 0.95);
    p.f([[a, 2.6, -hd], [b, 2.6, -hd], [b, 3, -hd], [a, 3, -hd]], c, 'cloth', true);
  }
  curtain(o, x0, z0, x1, z0, 0, 2.9, 0xc9c4b0);
  curtain(o, x1, z0, x1, z1, 0, 2.9, 0xc9c4b0);
  curtain(o, x0 + 9, z1, x1, z1, 0, 2.9, 0xc9c4b0);
  sign(o, x0 + 2.4, 2.75, z1 + 0.55, x0 + 5.6, 4.15, z1 + 0.65, 'sg-cross');
  for (let i = 0; i < 8; i++) {
    const x = x0 + 4.4 + i * 2.9;
    sickbed(o, x, 0, z0 + 1.4, S + S, hash01(710, i) < 0.75 ? 'patient' : undefined);
    if (i % 2) curtain(o, x + 1.4, z0 + 0.2, x + 1.4, z0 + 2.8, 0, 2.1, 0xdfe6e2);
    if (i > 2) sickbed(o, x, 0, z1 - 1.5, S, hash01(711, i) < 0.75 ? 'patient' : undefined);
  }
  person('nurse', x0 + 5.9, 0, z0 + 1.6, W, 'kneel');
  person('nurse', x0 + 11.7, 0, z0 + 1.2, W, 'lean');
  person('doctor', x0 + 16, 0, mz - 1.6, S);
  person('nurse', x0 + 20.2, 0, z1 - 3.1, 0.2);
  person('nurse', x0 + 14.5, 0, z1 - 1.4, E, 'kneel');
  // Beds are short: the lightly hurt sit on the floor and wait.
  for (const [i, [x, z, r]] of ([[13.2, -119, E], [13, -117.4, E + 0.3], [13.3, -115.6, E - 0.2]] as const).entries()) person('waiting', x, 0, z, r, i === 1 ? 'floor' : 'floor');
  sleepingBag(o, 14.6, 0.04, -122, 0.2, 'patient');
  table(o, x0 + 15.4, 0, mz + 0.4, 0, 1.6, 0.45, { papers: 6, food: 3, steel: true });
  for (const [x, r] of [[x0 + 9.5, 0.2], [x0 + 21, 0.5], [x0 + 25.4, -0.3]] as const) medTrolley(o, x, 0, mz, r);
  rack(o, x1 - 0.5, 0, -118.4, W, 1.6, 2, 'medicine', true);
  rack(o, x1 - 0.5, 0, -114.6, W, 1.4, 2, 'medicine', true);
  for (const [x, z, r] of [[38.4, -122.8, 0.2], [37.6, -112, 0.5], [30.4, -116.4, 0], [30.6, -115.6, 0.4], [17.6, -110.4, 0.1]] as const) aidBox(o, x, 0, z, r);
  aidBox(o, 30.4, 0.42, -116.3, 0.3);
  washing(o, [22, 2.6, -112.6], [32, 2.6, -112.9], 9);
  belongings(o, 15, 0.04, -118, 0.8, 1.6, 7);
  for (let x = 16; x < 40; x += 6) bulb(o, x, 2.9, mz, 2, 1.1);
  // The ambulance, such as it is.
  oldCar(o, 9.6, -112.8, 0.25, 'van', 'car-white', 61);
  o.zones.push({ kind: 'piece', name: 'hospital', x0, z0, x1, z1 });
}

/** The glasshouse: vegetables under old window frames. */
function glasshouse(o: Out): void {
  const { solids, decor } = o;
  const [x0, x1, z0, z1, h] = [-42, -14, -124.5, -109.5, 2.6];
  const mz = (z0 + z1) / 2;
  box(decor, x0, 0, z0, x1, 0.03, z1, 'floor-old');
  const pane = (a: number, b: number, c: number, d: number) => {
    box(solids, a, 0, b, c, 0.5, d, 'brick');
    box(solids, a, 0.5, b, c, h, d, 'hidden');
    const long = c - a > d - b;
    const [m, q] = [(b + d) / 2, (a + c) / 2];
    box(decor, long ? a : q - 0.02, 0.5, long ? m - 0.02 : b, long ? c : q + 0.02, h, long ? m + 0.02 : d, 'glass');
    for (let t = long ? a : b; t <= (long ? c : d) + 0.01; t += 1.4) box(decor, long ? t - 0.04 : a, 0.5, long ? b : t - 0.04, long ? t + 0.04 : c, h, long ? d : t + 0.04, 'wood-dark');
    box(decor, a, h, b, c, h + 0.1, d, 'wood-dark');
  };
  pane(x0, z0, x1, z0 + 0.15);
  pane(x0, z1 - 0.15, x1, z1);
  pane(x0, z0, x0 + 0.15, z1);
  pane(x1 - 0.15, z0, x1, mz - 1);
  pane(x1 - 0.15, mz + 1, x1, z1);
  for (const s of [-1, 1]) {
    const F = flatFrame((x0 + x1) / 2, 0, mz, s > 0 ? 0 : S);
    const hw = (x1 - x0) / 2;
    const pts: Array<[number, number, number]> = [F(-hw, h, -(z1 - z0) / 2), F(hw, h, -(z1 - z0) / 2), F(hw, 4.6, 0), F(-hw, 4.6, 0)];
    o.polys.push({ mat: 'glass', p: pts.flat(), uv: [0, 0, 1, 0, 1, 1, 0, 1] });
  }
  for (let x = x0; x <= x1 + 0.1; x += 3.5) {
    for (const s of [-1, 1]) new Piece(o, x, 0, mz, s > 0 ? 0 : S).f([[-0.05, h, -7.5], [0.05, h, -7.5], [0.05, 4.62, 0], [-0.05, 4.62, 0]], 0x5a4028, 'plank', true);
    if (x > x0 && x < x1) box(solids, x - 0.05, 0, mz - 0.05, x + 0.05, 4.6, mz + 0.05, 'wood-dark');
  }
  box(decor, x0, 4.56, mz - 0.06, x1, 4.68, mz + 0.06, 'wood-dark');
  for (let i = 0; i < 6; i++) for (const [r, z] of [-122, -118.9, -115.1, -112].entries()) if (i || r === 0 || r === 3) planter(o, -39.4 + i * 4.3, 0, z, 0, 1.7, 0.75, i + r);
  for (const [who, x, z, r] of [['farmer', -36.8, -120.5, S], ['farmer', -28.2, -113.5, 0.1], ['farmer', -20, -120.4, S]] as const) person(who, x, 0, z, r, 'lean');
  barrels(o, -40.8, 0, -118, 3);
  new Piece(o, -16, 0, -118.6, 0.3).can(0, 0, 0.15, 0, 0.3, 0x5a8a7a, 0.17, 9).b(0.12, 0.16, -0.02, 0.4, 0.2, 0.02, 0x5a8a7a);
  pile(o, -15.4, 0, -122.8, 3, 46);
  rack(o, -40.4, 0, -115.4, E, 0.8, 1.7, 'tools');
  for (const x of [-36, -27, -18]) bulb(o, x, 3, mz - 0.3, 1.3, 1.4);
  o.zones.push({ kind: 'piece', name: 'greenhouse', x0, z0, x1, z1 });
}

/** The camp in the open: tents as they came, a fire in the middle. */
function camp(o: Out): void {
  const C = [0x5f6b42, 0xb5652e, 0x4a6a8a, 0xd0a03c, 0x9a4238, 0xc9b88a, 0x3f7a68];
  const T: Array<[number, number, number]> = [
    [18, -80, 0.2], [22.6, -79.4, -0.1], [27.4, -80.2, 0.15], [32, -79.6, 0], [37, -80.4, -0.3], [41, -84.6, W], [41.2, -89, W + 0.2], [40.8, -94, W - 0.1], [41, -99, W], [38, -104.4, S + 0.3],
    [32.6, -104.8, S - 0.1], [27.6, -104.4, S], [22, -105, S + 0.2], [17, -103.6, S - 0.3], [15.6, -97.6, E], [15.4, -86.4, E - 0.2], [24, -86, 0.7], [33.6, -97.8, 3.6],
  ];
  T.forEach(([x, z, r], i) => {
    tent(o, x, 0.015, z, r, C[i % 7], hash01(720, i) < 0.55 ? 'sleep' : undefined, 1 + (i % 3) * 0.08);
    const [fx, fz] = [Math.sin(r), Math.cos(r)];
    belongings(o, x + fx * 2.2 + fz * 0.8, 0.015, z + fz * 2.2 - fx * 0.8, 0.5, 0.5, 3);
    if (i % 3 === 0) campLight(o, x + fx * 1.8 - fz * 0.7, 0.015, z + fz * 1.8 + fx * 0.7, 0.9);
    if (i % 4 === 1) pile(o, x + fz * 1.9, 0, z - fx * 1.9, 3, 50 + i);
  });
  campfire(o, 28.6, 0, -92.4);
  for (let i = 0; i < 6; i++) {
    const a = i * 1.05 + 0.3;
    const [x, z] = [28.6 + Math.sin(a) * 1.9, -92.4 + Math.cos(a) * 1.9];
    if (i === 4) continue;
    if (i % 2) person('camper', x, 0, z, a + S, 'floor');
    else chair(o, x, 0, z, a + S, 'camper');
  }
  campfire(o, 20.6, 0, -95);
  chair(o, 19.2, 0, -96, 0.9, 'camper');
  person('camper', 21.9, 0, -94, a4(21.9, -94, 20.6, -95), 'floor');
  awning(o, 33.6, 0, -88.4, 0.1, 2.4, 1.7, 2.7, 0x5f6b42);
  table(o, 33.6, 0, -88.4, 0.1, 1.5, 0.45, { food: 24 });
  person('soup', 33.4, 0, -89.6, 0.1, 'lean');
  stove(o, 35.6, 0, -89, true);
  bed(o, 36.4, 0, -100.2, 0.3, { steel: true, asleep: ['sleep'] });
  washing(o, [18.6, 2.3, -90.6], [24.6, 2.4, -89], 9);
  washing(o, [35.6, 2.3, -94], [39.4, 2.3, -101.6], 9);
  for (const [x, z] of [[18.6, -90.6], [24.6, -89], [35.6, -94], [39.4, -101.6]]) box(o.solids, x - 0.05, 0, z - 0.05, x + 0.05, 2.45, z + 0.05, 'wood-dark');
  fairyLights(o, [15, 3, -84], [28, 3.2, -88], 0.6);
  fairyLights(o, [28, 3.2, -88], [38, 3, -86], 0.6);
  for (const [x, z] of [[15, -84], [28, -88], [38, -86]]) box(o.solids, x - 0.06, 0, z - 0.06, x + 0.06, 3.3, z + 0.06, 'wood-dark');
  leafyTree(o, 26, -99.4, 8.5, 3.4, 'leaf-card-gold', 721);
  leafyTree(o, 35, -84, 7, 2.6, 'leaf-card', 722);
  o.zones.push({ kind: 'piece', name: 'camp', x0: 12, z0: -107, x1: 43, z1: -77 });
}
const a4 = (x: number, z: number, tx: number, tz: number) => Math.atan2(tx - x, tz - z);

/** Between them: the market, water, the workshop at the closed back gate. */
function avenue(o: Out): void {
  const { solids, polys: P } = o;
  const goods: Array<[number, number, number, number, 'food' | 'goods']> = [[-8.6, -80, 0xb0483a, 0xe8e2d0, 'food'], [-8.6, -84.4, 0x3f6f5a, 0xe8e2d0, 'goods'], [-8.6, -88.8, 0xc08a2a, 0xe8e2d0, 'food'], [9.4, -81, 0x3f5f8a, 0xe8e2d0, 'goods'], [9.4, -85.4, 0xb0483a, 0xe0c060, 'food'], [9.4, -98, 0x7a4a6a, 0xe8e2d0, 'food']];
  for (const [i, [x, z, a, b, kind]] of goods.entries()) {
    stall(o, x, 0, z, x < 0 ? E : W, a, b, 'trader', kind);
    if (i % 2 === 0) person('shopper', x < 0 ? -6.5 : 7.3, 0, z + 0.3, x < 0 ? W : E);
    pile(o, x * 1.18, 0, z - 2.1, 3, 60 + i);
  }
  fairyLights(o, [-7.6, 3.2, -78.6], [8.4, 3.2, -80], 0.7);
  fairyLights(o, [-7.6, 3.2, -87], [8.4, 3.2, -86], 0.7);
  waterTank(o, -9.4, 0, -98.4);
  waterTank(o, -9.4, 0, -101);
  person('queue', -7.6, 0, -99, W);
  cart(o, -6.4, 0, -103.6, 0.5);
  board(o, 8.6, 0, -92, W, 1.8, 1.5, 'sg-board');
  person('shopper', 7, 0, -92.4, E);
  // The workshop.
  awning(o, -7.6, 0, -121.4, E, 3, 2.2, 3, 0x6d6f72);
  generator(o, -9, 0, -123.4, E);
  generator(o, -9, 0, -120, E);
  table(o, -6.6, 0, -118.6, 0, 1.3, 0.4, { papers: 3 });
  person('fixer', -6.8, 0, -119.5, 0, 'lean');
  rack(o, -9.6, 0, -117, E, 1, 1.9, 'tools', true);
  barrels(o, -5, 0, -124.8, 4);
  oldCar(o, 5.6, -120.6, -0.2, 'car', 'car-red', 62);
  person('fixer', 3.7, 0, -121.6, E, 'kneel');
  belongings(o, 3, 0.02, -120, 0.4, 0.8, 5);
  cable(o, 0.02, [[-8, -119.4], [-9.6, -112], [-10.6, -100], [-11.4, -95]]);
  cable(o, 0.02, [[-8, -122], [2, -116.6], [11, -115]], 0x7a3a2a);
  // The guards at the back gate, a radio mast.
  for (const [x, r] of [[-2.6, 0.1], [1.8, -0.1]] as const) sandbags(o, x, 0, -123.4, r, 1.6, 4);
  person('guard', -2.4, 0, -124.6, S);
  person('guard', 2.2, 0, -124.7, S);
  const p = new Piece(o, 9.6, 0, -106.4, 0);
  for (const [u, d] of [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]]) prism(P, 9.6 + u, -106.4 - d, 0.05, 0.03, 0, 15, 4, 'rust', { dx: -u * 0.85, dz: d * 0.85 });
  for (let h = 1.2; h < 14; h += 1.6) p.b(-0.5 * (1 - h / 17), h, -0.5 * (1 - h / 17), 0.5 * (1 - h / 17), h + 0.05, 0.5 * (1 - h / 17), 0x8a4a2a);
  p.b(-0.9, 13.2, -0.03, 0.9, 13.26, 0.03, 0x9aa0a4).b(-0.6, 12.2, -0.03, 0.6, 12.26, 0.03, 0x9aa0a4).can(0, -0.3, 0.05, 11, 11.1, 0xd8dcd8, 0.5, 12);
  box(solids, 9, 0, -107, 10.2, 3, -105.8, 'hidden');
  table(o, 8, 0, -104.4, S, 0.8, 0.35);
  radioSet(o, 8, 0.74, -104.4, S);
  chair(o, 8, 0, -105.2, 0, 'radio');
  rubble(o, 11, -123.6, 1, 6, 725);
  rubble(o, -11.6, -107.7, 0.8, 5, 726);
  leafyTree(o, -10.6, -110.6, 9, 3.2, 'leaf-card-gold', 723);
  cable(o, 0.02, [[9, -105], [4, -100], [-8, -96.6], [-12, -94]]);
  for (const c of [0, 1]) belongings(o, c ? 5 : -5.4, 0.02, c ? -95 : -92, 0.7, 1.2, 4);
  pile(o, -5.6, 0, -108.6, 5, 70);
  new Piece(o, 5.4, 0, -109.6, 0.2).b(-0.6, 0, -0.5, 0.6, 0.14, 0.5, cloth(4), 'cloth');
  o.zones.push({ kind: 'piece', name: 'market', x0: -10, z0: -102, x1: 10, z1: -77 });
}
