/**
 * Weapons (user design). Pure data.
 * - Pistol: hitscan (instant), damage falls off with distance, 12-round
 *   magazine, no recoil.
 * - Magnum: projectile with travel time, no damage falloff, 6 rounds; each
 *   shot kicks the aim up, and the next shot fires from where you were aiming
 *   before the kick (the reticle returns).
 * - Kunai: thrown, arcs under gravity, picked up in bundles of 10, can be
 *   collected again after throwing.
 * - Axe: melee.
 * - Rocket launcher (rare): slow rocket that explodes; the blast throws
 *   everything back - including you (rocket jumps), without hurting you.
 */
export type BaseWeaponId = 'pistol' | 'magnum' | 'kunai' | 'axe' | 'rocket' | 'shotgun' | 'staff' | 'laser' | 'fist' | 'silver_pistol' | 'gold_pistol';
/** Put together from a number (weaponGenome.ts). */
export type GunId = `gun:${number}`;
/** Left behind by a boss: `relic:<boss>:<technique>` (relicDefs.ts). */
export type RelicId = `relic:${string}`;
export type WeaponId = BaseWeaponId | GunId | RelicId;
export type AmmoType = 'pistol' | 'magnum' | 'kunai' | 'rocket' | 'shotgun';

export interface WeaponDef {
  id: WeaponId;
  name: string;
  kind: 'hitscan' | 'projectile' | 'thrown' | 'melee' | 'spell' | 'beam' | 'relic';
  /** Rounds per magazine (0 = no magazine: kunai uses the reserve directly, axe none). */
  mag: number;
  ammo?: AmmoType;
  /** Seconds between shots / throws / swings. */
  interval: number;
  reloadTime: number;
  damage: number;
  /** Hitscan falloff: full damage up to `near`, linear down to `minFactor` at `far`. */
  falloff?: { near: number; far: number; minFactor: number };
  /** Projectile speed (m/s) and gravity (m/s^2). */
  speed?: number;
  gravity?: number;
  /** Upward aim kick per shot (radians). */
  kick?: number;
  /** Spread (radians, half-angle) when firing from the hip / aiming down sights. */
  hipSpread: number;
  adsSpread: number;
  /** FOV multiplier while aiming. */
  adsZoom: number;
  headMultiplier: number;
  /** Melee reach (m). */
  reach?: number;
  /** Max range for hitscan / projectile life (m). */
  range: number;
  /** Keeps firing while the button is held. */
  auto?: boolean;
  /** Spare rounds that come with the weapon when picked up. */
  bundle?: number;
  /** Hitscan pellets per shot (shotgun); `damage` is per pellet. */
  pellets?: number;
  /** Spell (staff): aim a circle on the ground, lightning falls `delay` s after release. */
  spell?: { radius: number; delay: number; stun: number; damage: number; cooldown: number };
  /**
   * Continuous beam (laser gun): `damage` is per second while it touches;
   * `fuel` seconds of firing when full, refilling from empty in `recharge`
   * seconds once you have stopped for `delay` seconds.
   */
  beam?: { fuel: number; recharge: number; delay: number };
  /** Never runs out (the trophy pistols). */
  infinite?: boolean;
  /** A trophy pistol: its own sound and look. */
  trophy?: 'silver' | 'gold';
  /** Explodes on impact: blast radius (m), knockback on entities and on the player (m/s). */
  explosive?: { radius: number; knock: number; selfKnock: number };

  // --- What random weapons can do besides (weaponGenome.ts) ---
  /** No ammunition: the magazine fills itself again (`reloadTime`). */
  charge?: boolean;
  /** Shots per pull of the trigger, `gap` seconds apart (each takes a round). */
  burst?: { n: number; gap: number };
  /** Goes through this many bodies. */
  pierce?: number;
  /** Projectile: bounces off walls this many times. */
  bounce?: number;
  /** Projectile: turns toward the nearest enemy (rad/s). */
  home?: number;
  /** Projectile: bursts into this many smaller ones where it hits. */
  split?: number;
  /** Projectile: flies out, turns, and comes back to your hand, cutting both ways. */
  returns?: boolean;
  /** Projectile: hit radius (m; default a thin line). */
  size?: number;
  /** Jumps on to `n` more enemies within `range` m, each for `share` of the damage. */
  chain?: { n: number; range: number; share: number };
  /** Burns: this share of the damage again, over `time` seconds. */
  burn?: { share: number; time: number };
  /** Slows what it hits for this many seconds. */
  chill?: number;
  /** Health you get back per point of damage. */
  leech?: number;
  /** Pushes what it hits (m/s). */
  push?: number;
  /** Melee: cuts everything within this angle (rad, whole width). */
  sweep?: number;
  /** Melee: also sends a flying cut (share of the damage, range m). */
  slash?: { share: number; range: number };
  /** Colours of what it fires (light, second), and its shape. */
  fx?: { color: number; second: number; shape: 'bolt' | 'arrow' | 'disc' | 'nail' | 'grenade' | 'rocket' | 'flame' | 'slash' | 'tracer' | 'orb' };
  sound?: { kind: 'light' | 'heavy' | 'rocket' | 'zap' | 'throw' | 'flame'; pitch: number };
  /** A boss's technique: the boss, the technique, seconds until it can be used again. */
  relic?: { boss: string; move: string; cooldown: number };
}

export const WEAPONS: Record<BaseWeaponId, WeaponDef> = {
  pistol: {
    id: 'pistol',
    name: 'ピストル',
    kind: 'hitscan',
    mag: 12,
    ammo: 'pistol',
    interval: 0.14,
    reloadTime: 1.4,
    damage: 30,
    falloff: { near: 12, far: 60, minFactor: 0.4 },
    hipSpread: 0.012,
    adsSpread: 0,
    adsZoom: 0.72,
    headMultiplier: 2,
    range: 250,
  },
  /** Silver trophy pistol (a clear without dying): a pistol that never runs out, with its own sound. */
  silver_pistol: {
    id: 'silver_pistol',
    name: 'シルバーピストル',
    kind: 'hitscan',
    mag: 12,
    interval: 0.14,
    reloadTime: 0,
    damage: 30,
    falloff: { near: 12, far: 60, minFactor: 0.4 },
    hipSpread: 0.012,
    adsSpread: 0,
    adsZoom: 0.72,
    headMultiplier: 2,
    range: 250,
    infinite: true,
    trophy: 'silver',
  },
  /** Gold trophy pistol (a clear without being hurt): never runs out, 1.5x damage, headshots twice as strong again. */
  gold_pistol: {
    id: 'gold_pistol',
    name: 'ゴールドピストル',
    kind: 'hitscan',
    mag: 12,
    interval: 0.14,
    reloadTime: 0,
    damage: 45,
    falloff: { near: 12, far: 60, minFactor: 0.4 },
    hipSpread: 0.012,
    adsSpread: 0,
    adsZoom: 0.72,
    headMultiplier: 4,
    range: 250,
    infinite: true,
    trophy: 'gold',
  },
  magnum: {
    id: 'magnum',
    name: 'マグナム',
    kind: 'projectile',
    mag: 6,
    ammo: 'magnum',
    interval: 0.55,
    reloadTime: 2.3,
    damage: 95,
    speed: 180,
    gravity: 0,
    kick: 0.06,
    hipSpread: 0.02,
    adsSpread: 0,
    adsZoom: 0.6,
    headMultiplier: 2,
    range: 400,
  },
  kunai: {
    id: 'kunai',
    name: 'クナイ',
    kind: 'thrown',
    mag: 0,
    ammo: 'kunai',
    interval: 0.5, // 2 per second
    auto: true,
    reloadTime: 0,
    damage: 55,
    speed: 45,
    // Flies straight (user request); past its range it drops so it can be collected.
    gravity: 0,
    hipSpread: 0.006,
    adsSpread: 0,
    adsZoom: 0.85,
    headMultiplier: 2.5,
    range: 70,
  },
  rocket: {
    id: 'rocket',
    name: 'ロケットランチャー',
    kind: 'projectile',
    mag: 1,
    ammo: 'rocket',
    bundle: 4, // 5 rockets in all
    interval: 0.9,
    reloadTime: 1.4,
    damage: 150,
    speed: 36, // 0.8x the kunai
    gravity: 0,
    hipSpread: 0.008,
    adsSpread: 0,
    adsZoom: 0.8,
    headMultiplier: 1,
    range: 200,
    explosive: { radius: 4.5, knock: 18, selfKnock: 18 },
  },
  shotgun: {
    id: 'shotgun',
    name: 'ショットガン',
    kind: 'hitscan',
    mag: 6,
    ammo: 'shotgun',
    pellets: 8, // 8 x 25 = 200 when every pellet lands up close
    interval: 0.8,
    reloadTime: 2.4,
    damage: 25,
    falloff: { near: 5, far: 25, minFactor: 0.15 },
    hipSpread: 0.075,
    adsSpread: 0.055,
    adsZoom: 0.85,
    headMultiplier: 1.5,
    range: 60,
  },
  staff: {
    id: 'staff',
    name: '魔法の杖',
    kind: 'spell',
    mag: 0,
    // Left click: an instant magic bolt every 0.4 s (hold to keep firing), no aiming down sights.
    interval: 0.4,
    auto: true,
    reloadTime: 0,
    damage: 30,
    hipSpread: 0.004,
    adsSpread: 0.004,
    adsZoom: 1,
    headMultiplier: 1.5,
    range: 80,
    // Right click: the lightning circle (its own cooldown).
    spell: { radius: 3.5, delay: 0.3, stun: 1, damage: 100, cooldown: 3 },
  },
  laser: {
    id: 'laser',
    name: 'レーザーガン',
    kind: 'beam',
    mag: 0,
    interval: 0,
    reloadTime: 0,
    damage: 100, // per second
    hipSpread: 0,
    adsSpread: 0,
    adsZoom: 1.2,
    headMultiplier: 1.5,
    range: 60,
    beam: { fuel: 3, recharge: 5, delay: 0.5 },
  },
  axe: {
    id: 'axe',
    name: '斧',
    kind: 'melee',
    mag: 0,
    interval: 0.7,
    reloadTime: 0,
    damage: 55,
    reach: 2.1,
    hipSpread: 0,
    adsSpread: 0,
    adsZoom: 1,
    headMultiplier: 1.5,
    range: 2.1,
  },
  /** Bare hands: used whenever the selected slot is empty (not an item). Works like the axe, weaker and quicker. */
  fist: {
    id: 'fist',
    name: '素手',
    kind: 'melee',
    mag: 0,
    interval: 0.45,
    reloadTime: 0,
    damage: 20,
    reach: 1.7,
    hipSpread: 0,
    adsSpread: 0,
    adsZoom: 1,
    headMultiplier: 1.5,
    range: 1.7,
  },
};

/** Ammo found lying around / in a pickup. */
export const AMMO_PICKUP: Record<AmmoType, number> = { pistol: 12, magnum: 6, kunai: 10, rocket: 5, shotgun: 8 };
/** Reserve limit (user request: 999 for everything). */
export const AMMO_MAX: Record<AmmoType, number> = { pistol: 999, magnum: 999, kunai: 999, rocket: 999, shotgun: 999 };

/** Damage multiplier at distance d for a hitscan weapon. */
export function falloffFactor(def: WeaponDef, d: number): number {
  const f = def.falloff;
  if (!f) return 1;
  if (d <= f.near) return 1;
  if (d >= f.far) return f.minFactor;
  return 1 - ((d - f.near) / (f.far - f.near)) * (1 - f.minFactor);
}
