/**
 * Fighting with blades, axes, fists, and also wands and returning discs (user design): what each kind of weapon
 * can do, and the little machine that turns buttons into those moves. Pure:
 * it only says what happens and when (`Act`); the game carries it out.
 *
 * - tap: a cut (they alternate sides); hold: charge, then the big one (an axe
 *   spins for as long as you hold);
 * - back + attack (costs dash gauge): an upward cut (a sword carries you up with it, once per landing);
 * - forward twice, then attack (costs dash gauge): a whole-body cut that throws you forward;
 * - right button: guard for as long as its gauge lasts; let go just before the
 *   blow lands and it is thrown back. Attack while guarding: a blade of light,
 *   different for every kind of weapon. (Guns guard too, and go on firing: `guards`.
 *   Bare hands guard with crossed arms, and shoot from a finger: `FINGER`.)
 */
import type { WeaponDef, WeaponId } from './weaponDefs';
import { isGun } from './weaponIndex';
import { weaponGenome } from './weaponGenome';

export type MeleeClass = 'sword' | 'axe' | 'hammer' | 'spear' | 'scythe' | 'fist' | 'wand' | 'disc' | 'staff';
export type Motion = 'jab' | 'cutL' | 'cutR' | 'chop' | 'thrust' | 'lunge' | 'rise' | 'slam' | 'blade';

/**
 * The guard's gauge (0..100): what holding (per second), raising it, each point
 * of damage held off and the blade of light take; what comes back per second,
 * after `rest` seconds. `share` of a blow still gets through.
 */
export const GUARD = { hold: 14, raise: 6, hit: 0.7, blade: 35, back: 22, rest: 0.7, share: 0.2, reward: 35, behind: 1.5 };

/** Does what comes from (x, z) - seen from you - meet a guard held toward (dx, dz)? Your whole front half; null: from right above or below. */
export const meetsGuard = (from: readonly [number, number] | null | undefined, dx: number, dz: number): boolean => !from || from[0] * dx + from[1] * dz >= 0;
/**
 * A blow is thrown back in the first `open` frames after you let go of the
 * guard, and at no other time. Once raised it stays up for `least` frames; a
 * blow it holds off pins you behind it (`stun` + `per` for each point of
 * damage, `most` at most), and letting go within `heavy` frames after that
 * throws nothing back - unless you did so less than `flow` frames ago.
 * (In frames of 1/60 s, whatever the machine manages.)
 */
export const JUST = { open: 5, least: 3, stun: 4, per: 0.25, most: 20, heavy: 3, flow: 30 };
const F = 1 / 60;
/** A hair, so that the last frame of a count belongs to it. */
const HAIR = F / 4;
/** The finger gun: its strength (times the fist's), the wait between shots, what each takes from the guard's gauge. */
export const FINGER = { power: 0.77, wait: 0.28, gauge: 5, range: 60, falloff: { near: 20, far: 60, minFactor: 0.5 } };
/** What the big moves take from the dash gauge. */
export const COST = { rise: 35, dash: 28 };
/** Holding longer than this starts a charge. */
export const CHARGE_FROM = 0.22;
/** A press this long before you are ready still counts. */
const BUFFER = 0.22;

export interface Cut {
  /** Seconds into the move. */
  at: number;
  /** Times the weapon's damage, reach and angle (`arc`: its own angle in radians instead). */
  power: number;
  reach?: number;
  arc?: number;
  push?: number;
  /** Throws them up (m/s). */
  lift?: number;
  /** Drags them to you instead. */
  pull?: number;
  /** A shock on the ground ahead of you with this radius, instead of a cut. */
  quake?: number;
  /** Roll of the arc you see (rad). */
  tilt?: number;
  /** Magic or discs flying off instead of a cut. */
  shots?: Volley;
}

/** Several of the weapon's shots at once, spread over `fan` radians. */
export interface Volley {
  n: number;
  fan: number;
  scale: number;
  shape: 'wave' | 'disc' | 'orb' | 'tracer';
  def: Partial<WeaponDef>;
}

export interface Move {
  name: string;
  /** The weapon's ordinary shot. */
  fire?: boolean;
  motion: Motion;
  dur: number;
  cuts: Cut[];
  /** Everyone is struck once at most in the whole move. */
  once?: boolean;
  /** Throws you forward (negative: back) at this speed for this long. */
  dash?: { speed: number; time: number };
  jump?: number;
  /** Nothing can hurt you for this long. */
  safe?: number;
}

export interface MeleeStyle {
  /** (None: the weapon has its own way of shooting.) */
  light: Move[];
  charge: { time: number; spin?: { every: number; max: number; cut: Cut }; move?: Move };
  rise: Move;
  dash: Move;
  /** The blade of light: changes to the weapon as it flies. */
  blade: (Volley & { name: string; power: number; color: number }) | null;
  /** ... or a shot from the finger, the guard still up. */
  finger?: boolean;
  /** What the hidden commands call up (`Command`). They cost nothing. */
  secret?: { go: Move; hot: Move };
}

/** Cuts all along a dash. */
const along = (power: number, time: number, o: Partial<Cut> = {}): Cut[] => Array.from({ length: Math.ceil(time / 0.05) + 1 }, (_, i) => ({ at: 0.04 + i * 0.05, power, arc: 3.4, ...o }));
const light = (motion: Motion, tilt: number, o: Partial<Move> = {}, cut: Partial<Cut> = {}): Move => ({ name: '', motion, dur: 0.36, cuts: [{ at: 0.13, power: 1, tilt, ...cut }], ...o });

const SHOOT: Move = { name: '', motion: 'jab', dur: 0.05, cuts: [], fire: true };
/**
 * Magic: a leap away that leaves a rain of light, and a blink through whatever stands in the way.
 * (What seeks its own way hardly misses, so it is weak: all ten lights together are worth about three bolts.)
 */
const MAGIC_RISE: Move = {
  name: '退き星', motion: 'rise', dur: 0.5, jump: 8, dash: { speed: -13, time: 0.3 }, safe: 0.35,
  cuts: [0.12, 0.24].map((at) => ({ at, power: 0.32, shots: { n: 5, fan: 0.55, scale: 0.5, shape: 'orb', def: { speed: 40, range: 50, size: 0.35, home: 2.5 } } })),
};
const MAGIC_DASH: Move = {
  name: '瞬き抜け', motion: 'lunge', dur: 0.45, once: true, dash: { speed: 75, time: 0.12 }, safe: 0.4,
  cuts: [...along(2, 0.1, { reach: 1.2 }), { at: 0.2, power: 3, quake: 4.5, push: 11, lift: 5 }],
};

export const STYLES: Record<MeleeClass, MeleeStyle> = {
  sword: {
    light: [light('cutL', 0.35), light('cutR', -0.35), light('chop', 1.2, {}, { power: 1.25 })],
    charge: { time: 0.75, move: { name: '全身斬り', motion: 'lunge', dur: 0.5, once: true, dash: { speed: 27, time: 0.26 }, safe: 0.35, cuts: along(3, 0.26, { reach: 1.1, tilt: 0.2 }) } },
    rise: { name: '斬り上げ', motion: 'rise', dur: 0.45, once: true, jump: 10.6, cuts: [0.06, 0.16, 0.28].map((at) => ({ at, power: 1.5, arc: 2, reach: 1.25, lift: 8, tilt: 1.4 })) },
    dash: { name: '駆け抜け斬り', motion: 'cutL', dur: 0.4, once: true, dash: { speed: 17, time: 0.2 }, safe: 0.25, cuts: along(1.9, 0.2) },
    blade: { name: '光の刃', n: 1, fan: 0, power: 2.4, color: 0xbfe8ff, scale: 1.7, shape: 'wave', def: { speed: 32, range: 45, size: 1.1, pierce: 99 } },
  },
  axe: {
    light: [light('chop', 1), light('cutL', 0.3), light('cutR', -0.3)],
    charge: { time: 0.5, spin: { every: 0.24, max: 3, cut: { at: 0, power: 0.75, arc: Math.PI * 2, reach: 1.2, tilt: 0 } } },
    rise: { name: '斬り上げ', motion: 'rise', dur: 0.5, cuts: [{ at: 0.1, power: 1.8, arc: 2.1, reach: 1.35, lift: 9.5, tilt: 1.4 }] },
    dash: { name: '全身斬り', motion: 'lunge', dur: 0.65, once: true, dash: { speed: 30, time: 0.36 }, safe: 0.45, cuts: along(2.8, 0.36, { reach: 1.1, push: 9, tilt: 0.25 }) },
    blade: { name: '戻り刃', n: 1, fan: 0, power: 1.7, color: 0xffc890, scale: 1.9, shape: 'disc', def: { speed: 24, range: 15, size: 0.8, pierce: 99, returns: true } },
  },
  hammer: {
    light: [light('chop', 1.1, { dur: 0.5 }, { at: 0.18 }), light('cutL', 0.2, { dur: 0.5 }, { at: 0.18 })],
    charge: { time: 0.95, move: { name: '地砕き', motion: 'slam', dur: 0.7, dash: { speed: 24, time: 0.24 }, safe: 0.35, cuts: [{ at: 0.26, power: 2.8, quake: 6.5, push: 9, lift: 6 }] } },
    rise: { name: 'かち上げ', motion: 'rise', dur: 0.55, cuts: [{ at: 0.14, power: 1.6, arc: 2.1, reach: 1.3, lift: 12, tilt: 1.4 }] },
    dash: { name: '跳び潰し', motion: 'slam', dur: 0.7, once: true, dash: { speed: 20, time: 0.26 }, safe: 0.35, cuts: [...along(1, 0.2), { at: 0.28, power: 2.1, quake: 4.5, push: 10, lift: 4 }] },
    blade: { name: '砕ける光', n: 1, fan: 0, power: 2, color: 0xffd070, scale: 0.8, shape: 'orb', def: { speed: 24, range: 40, size: 0.5, explosive: { radius: 4.5, knock: 14, selfKnock: 0 } } },
  },
  spear: {
    light: [light('thrust', 0), light('thrust', 0), light('cutL', 0.2, {}, { arc: 2.2, reach: 0.8 })],
    charge: { time: 0.65, move: { name: '一閃突き', motion: 'thrust', dur: 0.5, once: true, dash: { speed: 34, time: 0.26 }, safe: 0.35, cuts: along(2.8, 0.26, { arc: 1.3 }) } },
    rise: { name: '跳び退き突き', motion: 'thrust', dur: 0.45, dash: { speed: -15, time: 0.24 }, safe: 0.25, cuts: [{ at: 0.08, power: 1.6, arc: 1, push: 9 }] },
    dash: { name: '駆け突き', motion: 'thrust', dur: 0.45, once: true, dash: { speed: 22, time: 0.24 }, safe: 0.3, cuts: along(2.1, 0.24, { arc: 1.3 }) },
    blade: { name: '光の穂先', n: 1, fan: 0, power: 2.6, color: 0xc8ffd8, scale: 2.6, shape: 'tracer', def: { speed: 85, range: 90, size: 0.4, pierce: 99, headMultiplier: 2 } },
  },
  scythe: {
    light: [light('cutL', 0.15), light('cutR', -0.15)],
    charge: { time: 0.8, move: { name: '大刈り', motion: 'lunge', dur: 0.6, cuts: [{ at: 0.12, power: 0.6, arc: Math.PI * 2, reach: 1.7, pull: 13, tilt: 0 }, { at: 0.36, power: 2.2, arc: Math.PI * 2, reach: 1.15, tilt: 0 }] } },
    rise: { name: '刈り上げ', motion: 'rise', dur: 0.5, once: true, jump: 7.5, cuts: [0.08, 0.2].map((at) => ({ at, power: 1.5, arc: 2.4, reach: 1.2, lift: 8, tilt: 1.4 })) },
    dash: { name: '駆け刈り', motion: 'cutR', dur: 0.5, once: true, dash: { speed: 20, time: 0.24 }, safe: 0.3, cuts: along(1.9, 0.24, { reach: 1.1 }) },
    blade: { name: '追う三日月', n: 1, fan: 0, power: 1.3, color: 0xd8a8ff, scale: 1.4, shape: 'wave', def: { speed: 22, range: 40, size: 0.8, pierce: 3, home: 3.5, leech: 0.05 } },
  },
  fist: {
    light: [light('jab', 0, { dur: 0.3 }, { at: 0.08 })],
    charge: { time: 0.6, move: { name: '正拳', motion: 'thrust', dur: 0.45, once: true, dash: { speed: 15, time: 0.16 }, safe: 0.2, cuts: along(3.2, 0.16, { arc: 1.2, push: 14 }) } },
    rise: { name: '昇り拳', motion: 'rise', dur: 0.45, once: true, jump: 7.5, cuts: [0.06, 0.18].map((at) => ({ at, power: 1.8, arc: 1.7, reach: 1.3, lift: 9, tilt: 1.4 })) },
    dash: { name: '駆け込み', motion: 'thrust', dur: 0.4, once: true, dash: { speed: 18, time: 0.2 }, safe: 0.25, cuts: along(2.4, 0.2, { arc: 1.3, push: 9 }) },
    blade: null,
    finger: true,
    // Light gathers between the palms, and both hands push it out.
    // (The burning one creeps along, and burns again and again whatever it runs into.)
    secret: {
      go: { name: '両手の光', motion: 'jab', dur: 0.55, cuts: [{ at: 0.2, power: 5, shots: { n: 1, fan: 0, scale: 1, shape: 'orb', def: { speed: 30, range: 60, size: 0.6, push: 16 } } }] },
      hot: { name: '両手の炎', motion: 'jab', dur: 0.8, cuts: [{ at: 0.4, power: 1.4, shots: { n: 1, fan: 0, scale: 1, shape: 'orb', def: { speed: 9, range: 45, size: 0.8, push: 16, multi: { hits: 6, every: 0.13 } } } }] },
    },
  },
  // A tap is the wand's own bolt; the magic gathers while you hold.
  wand: {
    light: [SHOOT],
    charge: { time: 0.8, move: { name: '大魔弾', motion: 'thrust', dur: 0.4, cuts: [{ at: 0.1, power: 6, shots: { n: 1, fan: 0, scale: 0.7, shape: 'orb', def: { speed: 26, range: 60, size: 0.9, explosive: { radius: 4.5, knock: 13, selfKnock: 0 } } } }] } },
    rise: MAGIC_RISE,
    dash: MAGIC_DASH,
    blade: { name: '星の群れ', power: 0.45, color: 0xc8b8ff, n: 7, fan: 1.3, scale: 0.45, shape: 'orb', def: { speed: 24, range: 45, size: 0.4, home: 6 } },
  },
  disc: {
    light: [SHOOT],
    charge: { time: 0.7, move: { name: '大円刃', motion: 'cutL', dur: 0.45, cuts: [{ at: 0.12, power: 2.6, shots: { n: 1, fan: 0, scale: 2.6, shape: 'disc', def: { speed: 26, range: 24, size: 1.1, pierce: 99, returns: true } } }] } },
    rise: { name: '舞い上がり', motion: 'rise', dur: 0.5, jump: 9.5, cuts: [0.06, 0.2, 0.34].map((at) => ({ at, power: 0.9, reach: 1.5, arc: Math.PI * 2, lift: 6, tilt: 0.2 })) },
    dash: { name: '輪舞', motion: 'cutR', dur: 0.5, once: true, dash: { speed: 22, time: 0.26 }, safe: 0.35, cuts: along(2.4, 0.26, { reach: 1.4, arc: Math.PI * 2 }) },
    blade: { name: '三つ輪', power: 1.3, color: 0xffe0a0, n: 3, fan: 0.7, scale: 1.5, shape: 'disc', def: { speed: 28, range: 18, size: 0.7, pierce: 99, returns: true } },
  },
  // The witch's staff keeps its stream of bolts and its lightning on the right button.
  staff: { light: [], charge: { time: 1 }, rise: MAGIC_RISE, dash: MAGIC_DASH, blade: null },
};

/** What kind of fighting this weapon is for (null: guns and the like, which only shoot). */
export function meleeClass(id: WeaponId): MeleeClass | null {
  const c = isGun(id) ? weaponGenome(id).family : id;
  return Object.hasOwn(STYLES, c) ? (c as MeleeClass) : null;
}

/** Does the right button raise a guard with this in hand? (All guns do, and bare hands; not the witch's staff.) */
export function guards(id: WeaponId): boolean {
  const cls = meleeClass(id);
  return !cls || !!STYLES[cls].blade || !!STYLES[cls].finger;
}

/** The fist as a finger gun: strikes at once, a long way off. */
export function fingerOf(def: WeaponDef): WeaponDef {
  return { ...def, kind: 'hitscan', sweep: undefined, reach: undefined, damage: def.damage * FINGER.power, range: FINGER.range, falloff: FINGER.falloff };
}

/** One of a volley: the weapon's strength and element, flying its own way. */
export function volleyOf(def: WeaponDef, v: Volley, power: number, color = 0xf4f0e0): WeaponDef {
  const fx = def.fx;
  return { ...def, sweep: undefined, slash: undefined, spell: undefined, split: undefined, bounce: undefined, gravity: undefined, returns: undefined, ...v.def, kind: 'projectile', damage: def.damage * (def.pellets ?? 1) * power, pellets: undefined, fx: { color: fx?.color ?? color, second: fx?.second ?? 0xffffff, shape: v.shape } };
}

/** The weapon as its blade of light: keeps its element (fire, cold, lightning...). */
export function bladeOf(def: WeaponDef, cls: MeleeClass): WeaponDef | null {
  const b = STYLES[cls].blade;
  if (!b) return null;
  return { ...volleyOf(def, b, b.power, b.color), push: (def.push ?? 0) + 4, leech: Math.max(def.leech ?? 0, b.def.leech ?? 0) || undefined };
}

export interface FightInput {
  /** Attack pressed this frame / held; the guard button likewise. */
  press: boolean;
  held: boolean;
  guardPress: boolean;
  guardHeld: boolean;
  back: boolean;
  /** Forward was tapped twice. */
  dashing: boolean;
  grounded: boolean;
  /** What is left in the dash gauge. */
  breath: number;
  /** A hidden command was just completed. */
  secret?: 'go' | 'hot' | null;
}

/**
 * The hidden commands of bare hands (user design): left and right together,
 * then forward and attack, all within `TIME` seconds of the two going down
 * ('go'); with back pressed just before them it is the burning one ('hot').
 * Forward must be pressed after the two, so that running and swerving never
 * sets it off by accident; the click may come a hair before forward (`EARLY`).
 */
export class Command {
  static readonly TIME = 0.4;
  static readonly EARLY = 0.1;
  /** Seconds left: since back was down, since left and right went down together, of a click held back. */
  private back = 0;
  private left = 0;
  private click = 0;
  private both = false;
  private fwd = false;
  private hot = false;

  /** 'go' / 'hot': completed now. 'wait': hold this click back a moment, forward may still come. 'late': it did not, so it was a plain click. */
  update(dt: number, i: { left: boolean; right: boolean; back: boolean; fwdPress: boolean; press: boolean }): 'go' | 'hot' | 'wait' | 'late' | null {
    this.back = i.back ? Command.TIME : Math.max(0, this.back - dt);
    const both = i.left && i.right;
    if (both && !this.both) {
      this.left = Command.TIME;
      this.fwd = false;
      this.hot = this.back > 0;
    } else {
      this.left = Math.max(0, this.left - dt);
      if (i.fwdPress) this.fwd = true;
    }
    this.both = both;
    const waiting = this.click > 0;
    this.click = Math.max(0, this.click - dt);
    if (this.left > 0 && this.fwd && (i.press || waiting)) {
      this.left = this.click = this.back = 0;
      return this.hot ? 'hot' : 'go';
    }
    if (i.press && this.left > 0) {
      this.click = Command.EARLY;
      return 'wait';
    }
    if (waiting) return this.click > 0 ? 'wait' : 'late';
    return null;
  }

  reset(): void {
    this.back = this.left = this.click = 0;
  }
}

export type Act =
  | { k: 'start'; move: Move; cost: number }
  /** Too little in the dash gauge for the move asked for. */
  | { k: 'short' }
  | { k: 'cut'; cut: Cut; move: Move; scale: number }
  | { k: 'spin'; cut: Cut; first: boolean }
  | { k: 'blade' }
  | { k: 'finger' }
  | { k: 'guard' };

export class Fighter {
  /** Seconds until the next attack. */
  cd = 0;
  /** 0..1 while charging (0 = not). */
  charge = 0;
  /** Seconds of spinning so far (-1 = not spinning). */
  spin = -1;
  /** The guard's gauge, 0..100. */
  gauge = 100;
  guarding = false;
  /** Frames in which a blow is thrown back (a passive makes them more). */
  frames = JUST.open;
  private guardT = 0;
  private restT = 9;
  /** Seconds left in which a blow is thrown back. */
  private justT = 0;
  private rewarded = false;
  /** Seconds left of being pinned behind the guard (below 0: since then). */
  private stunT = -9;
  /** Seconds since a blow was thrown back. */
  private flowT = 9;
  private hold = -1;
  private wish = 0;
  private combo = 0;
  private comboT = 0;
  private spinT = 0;
  private risen = false;
  private air = 0;
  private cur: { move: Move; t: number; next: number; scale: number } | null = null;

  /** In the middle of a move. */
  get busy(): boolean {
    return !!this.cur;
  }

  /** Another weapon in hand: whatever was under way stops (the waits stay). */
  reset(): void {
    this.cur = null;
    this.stopCharge();
    if (this.guarding) this.dropGuard();
    this.justT = 0;
  }

  /** A blow met now would be thrown back. */
  get open(): boolean {
    return this.justT > 0;
  }

  /** A blow of `dmg` comes: 'just' = met perfectly, 'guard' = GUARD.share of it gets through, 'behind' = into the back of whoever guards: GUARD.behind times as much. */
  blow(dmg: number, front = true): 'just' | 'guard' | 'behind' | null {
    if (!front) return this.guarding ? 'behind' : null;
    if (this.justT > 0) {
      this.reward();
      return 'just';
    }
    if (!this.guarding) return null;
    this.gauge = Math.max(0, this.gauge - dmg * GUARD.hit);
    this.stunT = Math.max(this.stunT, Math.min(JUST.most, JUST.stun + dmg * JUST.per) * F);
    return 'guard';
  }

  private reward(): void {
    this.flowT = 0;
    if (this.rewarded) return;
    this.rewarded = true;
    this.gauge = Math.min(100, this.gauge + GUARD.reward);
  }

  private stopCharge(): void {
    this.hold = -1;
    this.charge = 0;
    this.spin = -1;
    this.wish = 0;
  }
  private dropGuard(): void {
    this.guarding = false;
    this.restT = 0;
  }

  private tick(dt: number): void {
    this.cd = Math.max(0, this.cd - dt);
    this.justT -= dt;
    this.stunT -= dt;
    this.flowT += dt;
    if (this.guarding) return;
    this.restT += dt;
    if (this.restT > GUARD.rest) this.gauge = Math.min(100, this.gauge + dt * GUARD.back);
  }

  private start(out: Act[], move: Move, wait: number, scale = 1, cost = 0): void {
    this.cur = { move, t: 0, next: 0, scale };
    this.cd = wait;
    out.push({ k: 'start', move, cost });
  }

  /** Time passes without a melee weapon in hand. */
  idle(dt: number, grounded: boolean): void {
    this.tick(dt);
    if (grounded) this.risen = false;
  }

  /** With a gun in hand: nothing but the guard (the trigger works as ever behind it). */
  plain(dt: number, i: Pick<FightInput, 'guardPress' | 'guardHeld' | 'grounded'>): Act[] {
    const out: Act[] = [];
    if (dt <= 0) return out;
    this.idle(dt, i.grounded);
    this.guard(dt, { ...i, press: false }, true, false, out);
    return out;
  }

  private guard(dt: number, i: Pick<FightInput, 'guardPress' | 'guardHeld' | 'press'>, can: boolean, blade: boolean, out: Act[]): void {
    if (this.guarding) {
      this.guardT += dt;
      this.gauge = Math.max(0, this.gauge - dt * GUARD.hold);
      if (i.press && blade && this.gauge >= GUARD.blade) {
        this.gauge -= GUARD.blade;
        this.dropGuard();
        this.wish = 0;
        this.cd = 0.45;
        out.push({ k: 'blade' });
      } else if (!i.guardHeld && this.guardT > JUST.least * F - HAIR && this.stunT < HAIR) {
        this.dropGuard();
        this.rewarded = false;
        if (this.stunT < -(JUST.heavy * F + HAIR) || this.flowT < JUST.flow * F) this.justT = Math.max(HAIR, this.frames * F + HAIR - dt); // (this frame is the first)
      } else if (this.gauge <= 0) this.dropGuard();
    } else if (can && i.guardPress && this.gauge > GUARD.raise * 2 && !this.cur) {
      this.stopCharge();
      this.guarding = true;
      this.guardT = 0;
      this.stunT = -9;
      this.gauge -= GUARD.raise;
      out.push({ k: 'guard' });
    }
  }

  update(dt: number, cls: MeleeClass, interval: number, i: FightInput): Act[] {
    const S = STYLES[cls];
    const out: Act[] = [];
    if (dt <= 0) return out;
    this.tick(dt);
    this.comboT -= dt;
    this.wish = i.press ? BUFFER : Math.max(0, this.wish - dt);
    // (Counted on the ground for a moment, so that the leap itself does not end it.)
    this.air = i.grounded ? this.air + dt : 0;
    if (this.air > 0.06) this.risen = false;

    this.guard(dt, i, !!S.blade || !!S.finger, !!S.blade, out);
    if (S.finger && this.guarding && this.wish > 0 && this.cd <= 0) {
      this.wish = 0;
      this.cd = FINGER.wait;
      this.gauge = Math.max(0, this.gauge - FINGER.gauge);
      out.push({ k: 'finger' });
    }

    // --- the move under way ---
    if (this.cur) {
      const c = this.cur;
      c.t += dt;
      while (c.next < c.move.cuts.length && c.move.cuts[c.next].at <= c.t) out.push({ k: 'cut', cut: c.move.cuts[c.next++], move: c.move, scale: c.scale });
      if (c.t >= c.move.dur) this.cur = null;
    }
    if (this.guarding) return out;

    // --- the hidden command (it breaks off a punch under way) ---
    if (i.secret && S.secret) {
      this.wish = 0;
      const m = S.secret[i.secret];
      if (this.cur?.move !== S.secret.go && this.cur?.move !== S.secret.hot) {
        this.stopCharge();
        this.start(out, m, m.dur + 0.15);
        return out;
      }
    }

    // --- a press ---
    if (this.wish > 0 && this.cd <= 0 && this.spin < 0) {
      this.wish = 0;
      const rise = i.back && !(S.rise.jump && this.risen);
      const enough = i.breath >= (rise ? COST.rise : COST.dash);
      if ((rise || i.dashing) && !enough) out.push({ k: 'short' });
      if (rise && enough) {
        if (S.rise.jump) (this.risen = true), (this.air = 0);
        this.start(out, S.rise, Math.max(interval, S.rise.dur), 1, COST.rise);
        this.hold = -1;
      } else if (i.dashing && !i.back && enough) {
        this.start(out, S.dash, Math.max(interval, S.dash.dur) + 0.1, 1, COST.dash);
        this.hold = -1;
      } else if (S.light.length) {
        if (this.comboT <= 0) this.combo = 0;
        const m = S.light[this.combo++ % S.light.length];
        this.comboT = interval + 0.6;
        // (A slow weapon lands its blow a little later.)
        this.start(out, m, interval);
        this.hold = 0;
      }
    }

    // --- holding on ---
    if (this.hold >= 0) {
      if (i.held) {
        this.hold += dt;
        this.charge = Math.max(0, Math.min(1, (this.hold - CHARGE_FROM) / S.charge.time));
        const sp = S.charge.spin;
        if (sp && this.charge >= 1) {
          const first = this.spin < 0;
          if (first) (this.spin = 0), (this.spinT = 0);
          this.spin += dt;
          this.spinT -= dt;
          if (this.spinT <= 0) {
            this.spinT += sp.every;
            out.push({ k: 'spin', cut: sp.cut, first });
          }
          if (this.spin >= sp.max) {
            this.stopCharge();
            this.cd = 0.7;
          }
        }
      } else {
        const k = this.charge;
        const spun = this.spin >= 0;
        this.stopCharge();
        if (spun) this.cd = Math.max(this.cd, 0.35);
        else if (S.charge.move && k >= 0.5) this.start(out, S.charge.move, S.charge.move.dur + 0.1, k >= 1 ? 1 : 0.4 + 0.5 * k);
      }
    }
    return out;
  }
}
