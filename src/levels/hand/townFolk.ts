/**
 * The people of the safe town (pure data): where each stands, sits or walks,
 * and who they are. What they say is in ja.json (`folk.<who>`, lines split by
 * `|`; `folk.<who>.name` is the name shown).
 */
export interface Folk {
  id: string;
  /** Whose lines they speak (several people may share a set). */
  who: string;
  x: number;
  y: number;
  z: number;
  /** A point they face. */
  look: [number, number];
  pose?: 'stand' | 'sit' | 'lean' | 'aim';
  /** Walks to and fro between points, or round a circle. */
  route?: Array<[number, number]>;
  circle?: { x: number; z: number; r: number };
  speed?: number;
}

const f = (id: string, who: string, x: number, z: number, look: [number, number], more: Partial<Folk> = {}): Folk => ({ id, who, x, y: 0, z, look, ...more });

/** She gives the bell that brings you back here. */
export const ACE = 'ace';

export const FOLK: Folk[] = [
  f(ACE, 'ace', -1.9, 54.2, [0, 59.5]),
  f('gate', 'gate', 5.9, 61.8, [0, 56], { y: 0.13 }),
  f('medic', 'medic', -7.7, 53.6, [-3, 54], { y: 0.13 }),
  // Armourer's garage.
  f('armour', 'armour', 14, 54, [9, 54]),
  f('armour2', 'armour2', 16.8, 57.6, [18, 57.6], { pose: 'lean' }),
  // Canteen.
  f('cook', 'cook', -17.3, 37, [-9, 37]),
  f('eat1', 'smiler', -13.8, 33.45, [-13.8, 30], { pose: 'sit' }),
  f('eat2', 'hound', -13.8, 31.55, [-13.8, 36], { pose: 'sit' }),
  f('eat3', 'giant', -11.4, 35.55, [-11.4, 40], { pose: 'sit' }),
  f('eat4', 'levels', -14.2, 39.55, [-14.2, 36], { pose: 'sit' }),
  f('eat5', 'weapons', -11.6, 42.95, [-11.6, 40], { pose: 'sit' }),
  f('eat6', 'faceling', -11.6, 41.05, [-11.6, 46], { pose: 'sit' }),
  // Apartment.
  f('caretaker', 'caretaker', 10.4, 23, [6, 20.5], { y: 0.03 }),
  f('gallery1', 'tenant', 13.5, 11, [6, 11], { y: 3.2 }),
  f('gallery2', 'tenant2', 13.5, 17, [6, 16], { y: 6.4 }),
  // Department store.
  f('room', 'room', -8.2, 17.9, [-5, 20], { y: 0.13 }),
  f('store1', 'store', -14.6, 0.5, [-24, -1.5], { y: 0.03 }),
  f('store2', 'mapper', -20.4, 9.4, [-24, 0], { y: 0.03 }),
  // The square.
  f('boss', 'boss', -3.4, -30.8, [0, -25]),
  f('birds', 'birds', -13, -33.5, [-15, -36]),
  f('bench1', 'rest', -8.4, -27, [-8.4, -40], { pose: 'sit' }),
  f('bench2', 'rest2', 9.3, -62, [9.3, -50], { pose: 'sit' }),
  // Hot spring.
  f('spring', 'spring', 26.4, -41.6, [24, -44]),
  f('bath', 'bath', 29.1, -60.4, [29.1, -50], { pose: 'sit' }),
  // Shooting range.
  f('range', 'range', -26.4, -39.6, [-24, -43]),
  f('shoot1', 'shooter', -30.2, -51.8, [-50, -51.8], { pose: 'aim' }),
  f('shoot2', 'shooter2', -30.2, -34.2, [-50, -34.2], { pose: 'aim' }),
  // Out for a walk.
  f('walk1', 'walk1', -1.1, 40, [0, 0], { route: [[-1.1, 47], [-0.9, 8], [-0.3, -26]], speed: 1.15 }),
  f('walk2', 'walk2', 0.5, 10, [0, 0], { route: [[0.1, -25], [-0.2, -11], [0.3, 20], [0.2, 50]], speed: 1.3 }),
  f('walk3', 'walk3', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 7.4 }, speed: 0.9 }),
  f('walk4', 'walk4', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 15.6 }, speed: -1.2 }),
  f('walk5', 'walk5', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 14.8 }, speed: 1.05 }),
];
