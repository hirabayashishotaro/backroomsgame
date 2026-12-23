/**
 * Weapon state machine (pure, unit-tested): magazines, reloading (as often as you like),
 * fire rate and the magnum's "kick, then the next shot returns" recoil.
 */
import type { WeaponDef, WeaponId } from './weaponDefs';
import { weaponOf } from './weaponIndex';

export interface FireResult {
  def: WeaponDef;
  /** Aim correction to apply BEFORE firing (radians, + = down): the reticle returns. */
  returnPitch: number;
  /** Kick to apply AFTER firing (radians, + = up). */
  kick: number;
}

export interface ArsenalData {
  mags: Partial<Record<WeaponId, number>>;
}

export class Arsenal {
  mags: Partial<Record<WeaponId, number>> = {};
  /** Seconds until the held weapon may fire again. */
  cooldown = 0;
  /** Reload in progress: weapon and time left. */
  reloading: { id: WeaponId; left: number } | null = null;
  /** Outstanding magnum kick (radians) the next shot will take back. */
  recoilDebt = 0;

  /** Picking up a weapon: a full magazine. */
  gainWeapon(id: WeaponId): void {
    const def = weaponOf(id);
    if (def.mag > 0) this.mags[id] = def.mag;
  }

  /** Rounds available to fire right now. */
  loaded(id: WeaponId): number {
    const def = weaponOf(id);
    if (def.kind === 'melee' || def.kind === 'spell' || def.kind === 'beam' || def.infinite || def.mag === 0) return Infinity;
    return this.mags[id] ?? 0;
  }

  canReload(id: WeaponId): boolean {
    const def = weaponOf(id);
    return def.mag > 0 && !def.infinite && !this.reloading && (this.mags[id] ?? 0) < def.mag;
  }

  startReload(id: WeaponId): boolean {
    if (!this.canReload(id)) return false;
    this.reloading = { id, left: weaponOf(id).reloadTime };
    return true;
  }

  /** Switching weapons cancels a reload. */
  cancelReload(): void {
    this.reloading = null;
  }

  /** Advance timers. Returns true when a reload finished this step. */
  update(dt: number): boolean {
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.reloading) {
      this.reloading.left -= dt;
      if (this.reloading.left <= 0) {
        const id = this.reloading.id;
        this.mags[id] = weaponOf(id).mag;
        this.reloading = null;
        return true;
      }
    }
    return false;
  }

  /**
   * The player pulled the aim down by `rad` (mouse/stick): that pays off part
   * of the outstanding kick, so manual recoil control is respected.
   */
  aimedDown(rad: number): void {
    if (rad > 0) this.recoilDebt = Math.max(0, this.recoilDebt - rad);
  }

  /** Try to fire. Returns null if not possible (cooldown, reloading, empty). */
  fire(id: WeaponId): FireResult | 'empty' | null {
    const def = weaponOf(id);
    if (this.cooldown > 0 || (this.reloading && def.kind !== 'melee' && def.kind !== 'spell')) return null;
    if (def.kind !== 'melee' && def.kind !== 'spell') {
      if (this.loaded(id) <= 0) return 'empty';
      if (def.mag > 0 && !def.infinite) this.mags[id] = (this.mags[id] ?? 0) - 1;
    }
    this.cooldown = def.interval;
    // Magnum: first take back the previous kick (the reticle returns), then kick again.
    const returnPitch = def.kick ? this.recoilDebt : 0;
    const kick = def.kick ?? 0;
    this.recoilDebt = kick;
    return { def, returnPitch, kick };
  }

  /** One more round without a new pull of the trigger (the rest of a burst). */
  spend(id: WeaponId): boolean {
    if ((this.mags[id] ?? 0) <= 0 || this.reloading) return false;
    this.mags[id] = this.mags[id]! - 1;
    return true;
  }

  toJSON(): ArsenalData {
    return { mags: { ...this.mags } };
  }

  load(d: ArsenalData | undefined): void {
    this.mags = { ...(d?.mags ?? {}) };
    this.cooldown = 0;
    this.reloading = null;
    this.recoilDebt = 0;
  }
}

/** Projectile integration step (semi-implicit Euler). */
export function stepProjectile(p: { x: number; y: number; z: number; vx: number; vy: number; vz: number }, g: number, dt: number): void {
  p.vy -= g * dt;
  p.x += p.vx * dt;
  p.y += p.vy * dt;
  p.z += p.vz * dt;
}
