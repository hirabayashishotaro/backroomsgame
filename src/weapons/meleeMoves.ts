/**
 * Fighting with blades, axes and fists (user design): what each kind of weapon
 * can do, and the little machine that turns buttons into those moves. Pure:
 * it only says what happens and when (`Act`); the game carries it out.
 *
 * - tap: a cut (they alternate sides); hold: charge, then the big one (an axe
 *   spins for as long as you hold);
 * - back + attack: an upward cut (a sword carries you up with it, once per landing);
 * - attack while dashing: a whole-body cut that throws you forward;
 * - right button: guard, one second at most, then five to recover; attack while
 *   guarding: a blade of light, different for every kind of weapon.
 */
import type { WeaponDef, WeaponId } from './weaponDefs';
import { isGun } from './weaponIndex';
import { weaponGenome } from './weaponGenome';

export type MeleeClass = 'sword' | 'axe' | 'hammer' | 'spear' | 'scythe' | 'fist';
export type Motion = 'jab' | 'cutL' | 'cutR' | 'chop' | 'thrust' | 'lunge' | 'rise' | 'slam' | 'blade';

export const GUARD = { time: 1, cooldown: 5 };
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
}

export interface Move {
  name: string;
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
  light: Move[];
  charge: { time: number; spin?: { every: number; max: number; cut: Cut }; move?: Move };
  rise: Move;
  dash: Move;
  /** The blade of light: changes to the weapon as it flies. */
  blade: { name: string; power: number; color: number; scale: number; def: Partial<WeaponDef>; shape: 'wave' | 'disc' | 'orb' | 'tracer' } | null;
}

/** Cuts all along a dash. */
const along = (power: number, time: number, o: Partial<Cut> = {}): Cut[] => Array.from({ length: Math.ceil(time / 0.05) + 1 }, (_, i) => ({ at: 0.04 + i * 0.05, power, arc: 3.4, ...o }));
const light = (motion: Motion, tilt: number, o: Partial<Move> = {}, cut: Partial<Cut> = {}): Move => ({ name: '', motion, dur: 0.36, cuts: [{ at: 0.13, power: 1, tilt, ...cut }], ...o });

export const STYLES: Record<MeleeClass, MeleeStyle> = {
  sword: {
    light: [light('cutL', 0.35), light('cutR', -0.35), light('chop', 1.2, {}, { power: 1.25 })],
    charge: { time: 0.75, move: { name: '全身斬り', motion: 'lunge', dur: 0.5, once: true, dash: { speed: 27, time: 0.26 }, safe: 0.35, cuts: along(3, 0.26, { reach: 1.1, tilt: 0.2 }) } },
    rise: { name: '斬り上げ', motion: 'rise', dur: 0.45, once: true, jump: 10.6, cuts: [0.06, 0.16, 0.28].map((at) => ({ at, power: 1.5, arc: 2, reach: 1.25, lift: 8, tilt: 1.4 })) },
    dash: { name: '駆け抜け斬り', motion: 'cutL', dur: 0.4, once: true, dash: { speed: 17, time: 0.2 }, safe: 0.25, cuts: along(1.9, 0.2) },
    blade: { name: '光の刃', power: 2.4, color: 0xbfe8ff, scale: 1.7, shape: 'wave', def: { speed: 32, range: 45, size: 1.1, pierce: 99 } },
  },
  axe: {
    light: [light('chop', 1), light('cutL', 0.3), light('cutR', -0.3)],
    charge: { time: 0.5, spin: { every: 0.24, max: 3, cut: { at: 0, power: 0.75, arc: Math.PI * 2, reach: 1.2, tilt: 0 } } },
    rise: { name: '斬り上げ', motion: 'rise', dur: 0.5, cuts: [{ at: 0.1, power: 1.8, arc: 2.1, reach: 1.35, lift: 9.5, tilt: 1.4 }] },
    dash: { name: '全身斬り', motion: 'lunge', dur: 0.65, once: true, dash: { speed: 30, time: 0.36 }, safe: 0.45, cuts: along(2.8, 0.36, { reach: 1.1, push: 9, tilt: 0.25 }) },
    blade: { name: '戻り刃', power: 1.7, color: 0xffc890, scale: 1.9, shape: 'disc', def: { speed: 24, range: 15, size: 0.8, pierce: 99, returns: true } },
  },
  hammer: {
    light: [light('chop', 1.1, { dur: 0.5 }, { at: 0.18 }), light('cutL', 0.2, { dur: 0.5 }, { at: 0.18 })],
    charge: { time: 0.95, move: { name: '地砕き', motion: 'slam', dur: 0.7, cuts: [{ at: 0.2, power: 2.8, quake: 5, push: 9, lift: 6 }] } },
    rise: { name: 'かち上げ', motion: 'rise', dur: 0.55, cuts: [{ at: 0.14, power: 1.6, arc: 2.1, reach: 1.3, lift: 12, tilt: 1.4 }] },
    dash: { name: '跳び潰し', motion: 'slam', dur: 0.7, dash: { speed: 20, time: 0.26 }, safe: 0.35, cuts: [{ at: 0.28, power: 2.1, quake: 3.6, push: 10, lift: 4 }] },
    blade: { name: '砕ける光', power: 2, color: 0xffd070, scale: 1.4, shape: 'orb', def: { speed: 24, range: 40, size: 0.5, explosive: { radius: 4.5, knock: 14, selfKnock: 0 } } },
  },
  spear: {
    light: [light('thrust', 0), light('thrust', 0), light('cutL', 0.2, {}, { arc: 2.2, reach: 0.8 })],
    charge: { time: 0.65, move: { name: '一閃突き', motion: 'thrust', dur: 0.5, once: true, dash: { speed: 34, time: 0.26 }, safe: 0.35, cuts: along(2.8, 0.26, { arc: 1.3 }) } },
    rise: { name: '跳び退き突き', motion: 'thrust', dur: 0.45, dash: { speed: -15, time: 0.24 }, safe: 0.25, cuts: [{ at: 0.08, power: 1.6, arc: 1, push: 9 }] },
    dash: { name: '駆け突き', motion: 'thrust', dur: 0.45, once: true, dash: { speed: 22, time: 0.24 }, safe: 0.3, cuts: along(2.1, 0.24, { arc: 1.3 }) },
    blade: { name: '光の穂先', power: 2.6, color: 0xc8ffd8, scale: 2.6, shape: 'tracer', def: { speed: 85, range: 90, size: 0.4, pierce: 99, headMultiplier: 2 } },
  },
  scythe: {
    light: [light('cutL', 0.15), light('cutR', -0.15)],
    charge: { time: 0.8, move: { name: '大刈り', motion: 'lunge', dur: 0.6, cuts: [{ at: 0.12, power: 0.6, arc: Math.PI * 2, reach: 1.7, pull: 13, tilt: 0 }, { at: 0.36, power: 2.2, arc: Math.PI * 2, reach: 1.15, tilt: 0 }] } },
    rise: { name: '刈り上げ', motion: 'rise', dur: 0.5, once: true, jump: 7.5, cuts: [0.08, 0.2].map((at) => ({ at, power: 1.5, arc: 2.4, reach: 1.2, lift: 8, tilt: 1.4 })) },
    dash: { name: '駆け刈り', motion: 'cutR', dur: 0.5, once: true, dash: { speed: 20, time: 0.24 }, safe: 0.3, cuts: along(1.9, 0.24, { reach: 1.1 }) },
    blade: { name: '追う三日月', power: 2, color: 0xd8a8ff, scale: 1.4, shape: 'wave', def: { speed: 22, range: 40, size: 0.8, pierce: 3, home: 3.5, leech: 0.05 } },
  },
  fist: {
    light: [light('jab', 0, { dur: 0.3 }, { at: 0.08 })],
    charge: { time: 0.6, move: { name: '正拳', motion: 'thrust', dur: 0.45, once: true, dash: { speed: 15, time: 0.16 }, safe: 0.2, cuts: along(3.2, 0.16, { arc: 1.2, push: 14 }) } },
    rise: { name: '昇り拳', motion: 'rise', dur: 0.45, once: true, jump: 7.5, cuts: [0.06, 0.18].map((at) => ({ at, power: 1.8, arc: 1.7, reach: 1.3, lift: 9, tilt: 1.4 })) },
    dash: { name: '駆け込み', motion: 'thrust', dur: 0.4, once: true, dash: { speed: 18, time: 0.2 }, safe: 0.25, cuts: along(2.4, 0.2, { arc: 1.3, push: 9 }) },
    blade: null,
  },
};

export function meleeClass(id: WeaponId): MeleeClass {
  if (isGun(id)) return weaponGenome(id).family as MeleeClass;
  return id === 'axe' ? 'axe' : 'fist';
}

/** The weapon as its blade of light: keeps its element (fire, cold, lightning...). */
export function bladeOf(def: WeaponDef, cls: MeleeClass): WeaponDef | null {
  const b = STYLES[cls].blade;
  if (!b) return null;
  const color = def.fx?.color ?? b.color;
  return { ...def, sweep: undefined, slash: undefined, push: (def.push ?? 0) + 4, ...b.def, leech: Math.max(def.leech ?? 0, b.def.leech ?? 0) || undefined, kind: 'projectile', damage: def.damage * b.power, fx: { color, second: def.fx?.second ?? 0xffffff, shape: b.shape } };
}

export interface FightInput {
  /** Attack pressed this frame / held; the guard button likewise. */
  press: boolean;
  held: boolean;
  guardPress: boolean;
  guardHeld: boolean;
  back: boolean;
  dashing: boolean;
  grounded: boolean;
}

export type Act =
  | { k: 'start'; move: Move }
  | { k: 'cut'; cut: Cut; move: Move; scale: number }
  | { k: 'spin'; cut: Cut; first: boolean }
  | { k: 'blade' }
  | { k: 'guard' };

export class Fighter {
  /** Seconds until the next attack. */
  cd = 0;
  /** 0..1 while charging (0 = not). */
  charge = 0;
  /** Seconds of spinning so far (-1 = not spinning). */
  spin = -1;
  guardT = 0;
  guardCd = 0;
  private hold = -1;
  private wish = 0;
  private combo = 0;
  private comboT = 0;
  private spinT = 0;
  private risen = false;
  private air = 0;
  private cur: { move: Move; t: number; next: number; scale: number } | null = null;

  get guarding(): boolean {
    return this.guardT > 0;
  }

  /** Another weapon in hand: whatever was under way stops (the waits stay). */
  reset(): void {
    this.cur = null;
    this.stopCharge();
    if (this.guardT > 0) this.dropGuard();
  }

  private stopCharge(): void {
    this.hold = -1;
    this.charge = 0;
    this.spin = -1;
    this.wish = 0;
  }
  private dropGuard(): void {
    this.guardT = 0;
    this.guardCd = GUARD.cooldown;
  }

  private start(out: Act[], move: Move, wait: number, scale = 1): void {
    this.cur = { move, t: 0, next: 0, scale };
    this.cd = wait;
    out.push({ k: 'start', move });
  }

  /** Time passes without a melee weapon in hand. */
  idle(dt: number, grounded: boolean): void {
    this.cd = Math.max(0, this.cd - dt);
    this.guardCd = Math.max(0, this.guardCd - dt);
    if (grounded) this.risen = false;
  }

  update(dt: number, cls: MeleeClass, interval: number, i: FightInput): Act[] {
    const S = STYLES[cls];
    const out: Act[] = [];
    if (dt <= 0) return out;
    this.cd = Math.max(0, this.cd - dt);
    this.guardCd = Math.max(0, this.guardCd - dt);
    this.comboT -= dt;
    this.wish = i.press ? BUFFER : Math.max(0, this.wish - dt);
    // (Counted on the ground for a moment, so that the leap itself does not end it.)
    this.air = i.grounded ? this.air + dt : 0;
    if (this.air > 0.06) this.risen = false;

    // --- guard ---
    if (this.guardT > 0) {
      this.guardT -= dt;
      if (i.press && S.blade) {
        this.dropGuard();
        this.wish = 0;
        this.cd = 0.45;
        out.push({ k: 'blade' });
      } else if (!i.guardHeld || this.guardT <= 0) this.dropGuard();
    } else if (S.blade && i.guardPress && this.guardCd <= 0 && !this.cur) {
      this.stopCharge();
      this.guardT = GUARD.time;
      out.push({ k: 'guard' });
    }

    // --- the move under way ---
    if (this.cur) {
      const c = this.cur;
      c.t += dt;
      while (c.next < c.move.cuts.length && c.move.cuts[c.next].at <= c.t) out.push({ k: 'cut', cut: c.move.cuts[c.next++], move: c.move, scale: c.scale });
      if (c.t >= c.move.dur) this.cur = null;
    }
    if (this.guardT > 0) return out;

    // --- a press ---
    if (this.wish > 0 && this.cd <= 0 && this.spin < 0) {
      this.wish = 0;
      if (i.back && !(S.rise.jump && this.risen)) {
        if (S.rise.jump) (this.risen = true), (this.air = 0);
        this.start(out, S.rise, Math.max(interval, S.rise.dur));
        this.hold = -1;
      } else if (i.dashing) {
        this.start(out, S.dash, Math.max(interval, S.dash.dur) + 0.1);
        this.hold = -1;
      } else {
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
