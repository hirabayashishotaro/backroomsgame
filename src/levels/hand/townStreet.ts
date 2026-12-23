/** What people have left standing about in the older part of the town: checkpoint, street, canteen, garage, galleries. */
import { hash01 } from '../../core/rng';
import type { Out } from '../shapes/kit';
import { aidBox, awning, barrels, belongings, board, cable, campfire, cart, chair, fairyLights, food, generator, papers, Piece, pile, radioSet, rack, sandbags, sleepingBag, stall, stove, table, tent, washing } from './townProps';
import { person } from './townFolk';

const E = Math.PI / 2;
const W = -Math.PI / 2;

export function clutterTown(o: Out, apt: { x: number; walk: number; rise: number; z0: number }): void {
  // The checkpoint at the gate.
  sandbags(o, -6.6, 0.13, 58.6, 0.2, 1.4, 4);
  sandbags(o, 6.9, 0.13, 57.4, -0.2, 1.3, 4);
  awning(o, -7.2, 0.13, 61.2, E, 1.7, 1.2, 2.6, 0x5f6b42);
  table(o, -7.3, 0.13, 61.4, E, 1, 0.35, { papers: 5, food: 3 });
  radioSet(o, -7.35, 0.87, 60.8, E);
  chair(o, -8.1, 0.13, 61.5, E, 'radio');
  aidBox(o, -8.1, 0.13, 55.2, 0.3);
  pile(o, 7.8, 0.13, 59.4, 4, 80);
  belongings(o, 7.4, 0.13, 55.4, 0.6, 1, 4);
  // Along the street: a tent on the pavement, a tea stall, handcarts, lines of washing from house to house.
  tent(o, -7.4, 0.13, 26.6, E, 0x4a6a8a, 'sleep');
  stall(o, 7.3, 0.13, 32.4, W, 0xb0483a, 0xe8e2d0, 'trader', 'food');
  cart(o, 4.6, 0, 29.2, 0.7);
  cart(o, -4.6, 0, 12.6, -0.3);
  pile(o, -7.8, 0.13, 13.4, 4, 81);
  pile(o, 7.7, 0.13, 6, 5, 82);
  pile(o, -7.8, 0.13, -7.4, 5, 83);
  belongings(o, -7.2, 0.13, 10.4, 0.5, 1, 5);
  sleepingBag(o, 7.6, 0.13, -8.4, 0, 'sleep');
  campfire(o, -6.9, 0.13, -9.4);
  chair(o, -7.4, 0.13, -10.8, 0.3, 'camper');
  person('camper', -6, 0.13, -10.7, -0.7, 'floor');
  for (const [z, h] of [[52, 6.6], [37, 7.2], [22.6, 6.4], [-6.4, 6.8]]) {
    washing(o, [-8.9, h, z], [8.9, h + 0.3, z + 1.4], 17);
    for (const s of [-1, 1]) new Piece(o, s * 8.9, h, s < 0 ? z : z + 1.4, 0).b(-0.05, -0.05, -0.05, 0.05, 0.4, 0.05, 0x4a4a44);
  }
  fairyLights(o, [-8.8, 5.2, 34], [8.8, 5.2, 36.4], 0.9);
  fairyLights(o, [-8.8, 5.2, 14], [8.8, 5, 12], 0.9);
  cable(o, 0.02, [[-5.4, 55], [-4.8, 44], [-5.2, 30], [-5.4, 20]]);
  // The canteen, mid-shift.
  for (const [x, z] of [[-13.8, 32.5], [-11.4, 36.5], [-14.2, 38.6], [-11.6, 42]]) food(o, x, 0.76, z, 0.45, 0.45, 9);
  food(o, -16.2, 1.05, 37, 0.3, 5.4, 34);
  stove(o, -17.8, 0, 33, true);
  pile(o, -10.2, 0, 44.6, 4, 84);
  pile(o, -17.8, 0, 44.4, 5, 85);
  person('soup', -17.4, 0, 40.4, E, 'lean');
  papers(o, -12.6, 0.035, 38, 2.6, 5, 12);
  belongings(o, -10.2, 0.035, 34.4, 0.6, 1, 4);
  // The garage: parts everywhere.
  rack(o, 10, 0, 47.2, 0, 0.8, 2, 'tools', true);
  papers(o, 12.8, 1.0, 54, 0.3, 3.4, 10);
  for (let i = 0; i < 9; i++) new Piece(o, 12.8 + (hash01(90, i) - 0.5) * 0.4, 1, 50.6 + i * 0.82, hash01(91, i) * 6).b(-0.2, 0, -0.03, 0.2, 0.06, 0.03, 0x2a2c30).b(-0.2, -0.0, -0.03, -0.08, 0.05, 0.12, 0x6a4a2a);
  pile(o, 16.4, 0, 60.4, 5, 86);
  pile(o, 10.4, 0, 60.6, 4, 87);
  barrels(o, 17, 0, 47.6, 2);
  // Around the square: somebody is always packing or unpacking.
  pile(o, 13, 0, -22.4, 5, 88);
  pile(o, -13.6, 0, -22.6, 4, 89);
  tent(o, 20.8, 0.02, -31.2, W, 0xb5652e, 'sleep');
  tent(o, 21, 0.02, -34.6, W + 0.2, 0x5f6b42);
  belongings(o, 18.4, 0.02, -33, 0.6, 1, 6);
  tent(o, -20.8, 0.02, -65.4, E, 0xd0a03c, 'sleep');
  cart(o, 15, 0, -64.6, 1.2);
  board(o, -12.4, 0, -65.8, 0, 1.6, 1.4, 'sg-board');
  generator(o, 21.6, 0, -58.8, W);
  // Range: the shooters' things. Spring: towels.
  pile(o, -25.6, 0, -56.6, 4, 90);
  rack(o, -25.2, 0, -33, W, 1, 1.8, 'tools', true);
  washing(o, [27.1, 2.3, -56.5], [33.3, 2.3, -56.5], 7);
  // The galleries of the apartments are lived in too.
  for (let f = 0; f < 5; f++) {
    const y = f * apt.rise + (f ? 0 : 0.04);
    for (let k = 0; k < 3; k++) {
      const z = apt.z0 + 2.4 + k * 6.4 + hash01(92, f, k) * 1.4;
      if (f) washing(o, [apt.x - 1.55, y + 2.35, z - 1.4], [apt.x - 1.55, y + 2.35, z + 1.4], 5);
    }
    if (f) belongings(o, apt.x - 1.55, y, apt.z0 + 0.6, 0.1, 0.3, 3);
  }
  o.lights.push({ x: 0, y: 5, z: 34.8, I: 0.6 });
}
