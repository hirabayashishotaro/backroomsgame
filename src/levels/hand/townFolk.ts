/**
 * The people of the safe town (pure data): where each stands, sits or walks,
 * and who they are. What they say is in ja.json (`folk.<who>`, lines split by
 * `|`; `folk.<who>.name` is the name shown). Those listed here stand at fixed
 * places; everyone in a bed, at a desk or by a fire is put there by the
 * furniture itself (`person`) while the town is laid out.
 */
export type Pose = 'stand' | 'sit' | 'lean' | 'aim' | 'floor' | 'kneel' | 'lie';

export interface Folk {
  id: string;
  /** Whose lines they speak (several people may share a set). */
  who: string;
  x: number;
  y: number;
  z: number;
  /** A point they face. */
  look: [number, number];
  pose?: Pose;
  /** Walks to and fro between points, or round a circle. */
  route?: Array<[number, number]>;
  circle?: { x: number; z: number; r: number };
  speed?: number;
}

const f = (id: string, who: string, x: number, z: number, look: [number, number], more: Partial<Folk> = {}): Folk => ({ id, who, x, y: 0, z, look, ...more });

let crowd: Folk[] | null = null;

/** Whoever the furniture seats while `build` runs. */
export function crowdOf(build: () => void): Folk[] {
  const list: Folk[] = (crowd = []);
  build();
  crowd = null;
  return list;
}

/** Someone here, facing `rot` (0 = +z). `y` is the floor (or the mattress of a sleeper, whose head points to `rot`). */
export function person(who: string, x: number, y: number, z: number, rot: number, pose: Pose = 'stand'): void {
  crowd?.push({ id: 'c' + crowd.length, who, x, y, z, look: [x + Math.sin(rot), z + Math.cos(rot)], pose });
}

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
  f('eat1', 'eat1', -13.8, 33.45, [-13.8, 30], { pose: 'sit' }),
  f('eat2', 'eat2', -13.8, 31.55, [-13.8, 36], { pose: 'sit' }),
  f('eat3', 'eat3', -11.4, 35.55, [-11.4, 40], { pose: 'sit' }),
  f('eat4', 'eat4', -14.2, 39.55, [-14.2, 36], { pose: 'sit' }),
  f('eat5', 'eat5', -11.6, 42.95, [-11.6, 40], { pose: 'sit' }),
  f('eat6', 'eat6', -11.6, 41.05, [-11.6, 46], { pose: 'sit' }),
  // Apartment.
  f('caretaker', 'caretaker', 10.4, 23, [6, 20.5], { y: 0.03 }),
  f('gallery1', 'gallery1', 13.5, 11, [6, 11], { y: 3.2 }),
  f('gallery2', 'gallery2', 13.5, 17, [6, 16], { y: 6.4 }),
  // Department store.
  f('room', 'room', -8.1, 18.2, [-5, 20], { y: 0.13 }),
  f('store1', 'store1', -14.2, 0.6, [-9, 1.5]),
  f('store2', 'store2', -15.6, 7.6, [-13.4, 9.6]),
  // The square.
  f('blade', 'blade', 4.4, -24.6, [1, -21]),
  f('boss', 'boss', -3.4, -30.8, [0, -25]),
  f('birds', 'birds', -13, -33.5, [-15, -36]),
  f('bench1', 'bench1', -8.4, -27, [-8.4, -40], { pose: 'sit' }),
  f('bench2', 'bench2', 9.3, -62, [9.3, -50], { pose: 'sit' }),
  // Hot spring.
  f('spring', 'spring', 26.4, -41.6, [24, -44]),
  f('bath', 'bath', 29.1, -60.4, [29.1, -50], { pose: 'sit' }),
  // Shooting range.
  f('range', 'range', -26.4, -39.6, [-24, -43]),
  f('shoot1', 'shoot1', -30.2, -51.8, [-50, -51.8], { pose: 'aim' }),
  f('shoot2', 'shoot2', -30.2, -34.2, [-50, -34.2], { pose: 'aim' }),
  // Out for a walk.
  f('walk1', 'walk1', -1.1, 40, [0, 0], { route: [[-1.1, 47], [-0.9, 8], [-0.3, -26]], speed: 1.15 }),
  f('walk2', 'walk2', 0.5, 10, [0, 0], { route: [[0.1, -25], [-0.2, -11], [0.3, 20], [0.2, 50]], speed: 1.3 }),
  f('walk3', 'walk3', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 7.4 }, speed: 0.9 }),
  f('walk4', 'walk4', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 15.6 }, speed: -1.2 }),
  f('walk5', 'walk5', 0, 0, [0, 0], { circle: { x: 0, z: -44, r: 14.8 }, speed: 1.05 }),
  f('walk6', 'walk6', 0, 0, [0, 0], { route: [[0.6, -70], [0.4, -121]], speed: 1.2 }),
  f('walk7', 'walk7', 0, 0, [0, 0], { route: [[-1.4, -118], [-1.2, -64]], speed: 1 }),
  f('walk8', 'walk8', 0, 0, [0, 0], { route: [[-10.6, 2.4], [-16.2, 4.8]], speed: 0.9 }),
];
