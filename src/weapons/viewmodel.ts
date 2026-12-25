/** The item in your hands: hip/ADS poses, kick, reload, swing, throw and muzzle flash. */
import * as THREE from 'three';
import type { ItemId } from '../items/itemDefs';
import { itemOf } from '../items/itemDefs';
import { buildWeaponModel } from './weaponModels';
import { weaponGenome, type Hold } from './weaponGenome';
import { isGun, isRelic, weaponOf } from './weaponIndex';
import type { Motion } from './meleeMoves';
import { buildItemMesh } from '../world/objectMeshes';

interface Pose {
  hip: THREE.Vector3;
  ads: THREE.Vector3;
  rot: THREE.Euler;
}

const POSES: Record<string, Pose> = {
  pistol: { hip: new THREE.Vector3(0.17, -0.16, -0.36), ads: new THREE.Vector3(0, -0.1, -0.36), rot: new THREE.Euler(0, 0, 0) },
  silver_pistol: { hip: new THREE.Vector3(0.17, -0.16, -0.36), ads: new THREE.Vector3(0, -0.1, -0.36), rot: new THREE.Euler(0, 0, 0) },
  gold_pistol: { hip: new THREE.Vector3(0.17, -0.16, -0.36), ads: new THREE.Vector3(0, -0.1, -0.36), rot: new THREE.Euler(0, 0, 0) },
  magnum: { hip: new THREE.Vector3(0.17, -0.17, -0.36), ads: new THREE.Vector3(0, -0.13, -0.4), rot: new THREE.Euler(0, 0, 0) },
  rocket: { hip: new THREE.Vector3(0.26, -0.22, -0.5), ads: new THREE.Vector3(0.13, -0.2, -0.5), rot: new THREE.Euler(0, 0.05, 0) },
  shotgun: { hip: new THREE.Vector3(0.18, -0.17, -0.34), ads: new THREE.Vector3(0, -0.12, -0.36), rot: new THREE.Euler(0, 0, 0) },
  staff: { hip: new THREE.Vector3(0.22, -0.2, -0.36), ads: new THREE.Vector3(0.16, -0.18, -0.36), rot: new THREE.Euler(0.35, 0.1, 0.15) },
  laser: { hip: new THREE.Vector3(0.18, -0.17, -0.36), ads: new THREE.Vector3(0, -0.12, -0.38), rot: new THREE.Euler(0, 0, 0) },
  axe: { hip: new THREE.Vector3(0.24, -0.22, -0.25), ads: new THREE.Vector3(0.2, -0.2, -0.25), rot: new THREE.Euler(0.5, 0.15, 0.25) },
  fist: { hip: new THREE.Vector3(0.2, -0.2, -0.32), ads: new THREE.Vector3(0.2, -0.2, -0.32), rot: new THREE.Euler(0.15, 0, 0) },
  almond_water: { hip: new THREE.Vector3(0.2, -0.24, -0.38), ads: new THREE.Vector3(0.2, -0.24, -0.38), rot: new THREE.Euler(0, 0, 0) },
};

/** How random weapons are held, by their family's grip. */
const HOLDS: Record<Hold, Pose> = {
  gun: POSES.pistol,
  long: { hip: new THREE.Vector3(0.18, -0.18, -0.3), ads: new THREE.Vector3(0, -0.125, -0.32), rot: new THREE.Euler(0, 0, 0) },
  tube: POSES.rocket,
  staff: POSES.staff,
  blade: POSES.axe,
  disc: { hip: new THREE.Vector3(0.24, -0.2, -0.3), ads: new THREE.Vector3(0.17, -0.18, -0.32), rot: new THREE.Euler(0.5, 0.2, 0.35) },
};

function poseOf(id: ItemId | null | undefined): Pose {
  if (id === null) return POSES.fist;
  if (id === undefined) return POSES.pistol;
  if (isGun(id)) return HOLDS[weaponGenome(id).hold];
  if (isRelic(id)) return id.startsWith('relic:gunner') ? HOLDS.gun : HOLDS.staff;
  return POSES[id] ?? POSES.pistol;
}

/** Offsets from the held pose: [time 0..1, x, y, z, rx, ry, rz]. */
type Key = [number, number, number, number, number, number, number];
export type HandMotion = Motion | 'throw' | 'cast' | 'stab';
const MOTIONS: Record<HandMotion, Key[]> = {
  jab: [[0, 0, 0, 0, 0, 0, 0], [0.35, -0.1, 0.04, -0.22, -0.15, 0, 0], [1, 0, 0, 0, 0, 0, 0]],
  cutL: [[0, 0, 0, 0, 0, 0, 0], [0.2, 0.12, 0.08, 0.04, -0.2, -1.1, -1.1], [0.55, -0.42, 0.02, -0.12, -0.5, 1.5, -1.3], [0.7, -0.44, -0.04, -0.05, -0.5, 1.7, -1.2], [1, 0, 0, 0, 0, 0, 0]],
  cutR: [[0, 0, 0, 0, 0, 0, 0], [0.2, -0.42, 0.06, 0, -0.3, 1.4, 1], [0.55, 0.14, 0.03, -0.14, -0.5, -1.0, 1.2], [0.7, 0.16, -0.03, -0.05, -0.5, -1.2, 1.1], [1, 0, 0, 0, 0, 0, 0]],
  chop: [[0, 0, 0, 0, 0, 0, 0], [0.25, 0, 0.12, 0.1, 1.1, 0.1, 0], [0.55, -0.14, -0.02, -0.18, -1.35, 0.35, 0.1], [0.7, -0.14, -0.08, -0.15, -1.45, 0.35, 0.1], [1, 0, 0, 0, 0, 0, 0]],
  thrust: [[0, 0, 0, 0, 0, 0, 0], [0.2, 0.02, 0.02, 0.2, -0.45, 0, 0], [0.42, -0.14, 0.08, -0.5, -0.52, 0.05, 0], [0.65, -0.14, 0.08, -0.46, -0.52, 0.05, 0], [1, 0, 0, 0, 0, 0, 0]],
  stab: [[0, 0, 0, 0, 0, 0, 0], [0.42, -0.14, 0.08, -0.4, -0.4, 0.05, 0], [1, 0, 0, 0, 0, 0, 0]],
  lunge: [[0, 0.14, 0.1, 0.1, -0.1, -1.3, -1.2], [0.15, 0.16, 0.1, 0.1, -0.2, -1.5, -1.3], [0.5, -0.5, 0.02, -0.2, -0.5, 1.7, -1.4], [0.75, -0.52, -0.02, -0.1, -0.5, 1.9, -1.3], [1, 0, 0, 0, 0, 0, 0]],
  rise: [[0, 0, 0, 0, 0, 0, 0], [0.16, -0.06, -0.16, 0, -1.4, 0.2, 0.2], [0.5, -0.16, 0.24, -0.16, 1.0, 0.1, 0.1], [0.75, -0.14, 0.26, -0.1, 1.2, 0.1, 0.1], [1, 0, 0, 0, 0, 0, 0]],
  slam: [[0, -0.1, 0.2, 0.12, 1.3, 0.1, 0], [0.22, -0.1, 0.24, 0.12, 1.5, 0.1, 0], [0.4, -0.18, -0.12, -0.25, -1.5, 0.2, 0], [0.7, -0.18, -0.16, -0.22, -1.55, 0.2, 0], [1, 0, 0, 0, 0, 0, 0]],
  blade: [[0, -0.26, 0.1, 0, -0.2, 1.2, 1.2], [0.35, 0.14, 0.08, -0.3, -0.4, -1.1, 1.3], [0.6, 0.16, 0.04, -0.24, -0.4, -1.3, 1.2], [1, 0, 0, 0, 0, 0, 0]],
  throw: [[0, 0.02, 0.12, 0.2, 0.9, 0, 0], [0.25, 0.02, 0.14, 0.22, 1, 0, 0], [0.45, -0.06, 0.06, -0.4, -0.6, 0, 0], [1, 0, -0.4, 0, 0, 0, 0]],
  cast: [[0, 0, -0.2, 0, 0, 0, 0], [0.3, -0.1, 0.1, -0.18, 0.3, 0, 0], [0.7, -0.1, 0.1, -0.18, 0.3, 0, 0], [1, 0, -0.35, 0, 0, 0, 0]],
};
export type Stance = 'guard' | 'block' | 'cross' | 'charge' | 'spin';
const STANCES: Record<Stance, number[]> = {
  guard: [-0.2, 0.16, -0.14, 0.15, 0.75, 1.15],
  // (A gun is raised to the eye, and the other hand comes up under it.)
  block: [0, 0, 0, 0, 0, 0],
  // (Bare hands: both forearms crossed before you, see `CrossedArms`.)
  cross: [0, 0, 0, 0, 0, 0],
  charge: [0.1, 0.06, 0.1, 0.25, -1.0, -0.8],
  spin: [0.02, 0.06, -0.12, -0.45, 0, -1.4],
};

/** How far into aiming the eye is at the telescope. */
export const SCOPE_FROM = 0.55;

export class ViewModel {
  readonly root = new THREE.Group();
  private holder = new THREE.Group();
  private model: THREE.Object3D | null = null;
  /** undefined = nothing set yet; null = empty hands (the fist). */
  private current: ItemId | null | undefined = undefined;
  private flash: THREE.Mesh;
  private flashT = 0;
  private kickT = 0;
  private kickAmt = 0;
  private throwT = -1;
  private raiseT = 1;
  private reloadT = -1;
  private reloadDur = 1;
  /** 0 = hip, 1 = fully aimed. */
  ads = 0;
  /** The other hand, under a gun while you guard with it. */
  private support: THREE.Group | null = null;
  private supportAt = new THREE.Vector3();
  private sightY = 0;
  private scoped = false;
  private act: { keys: Key[]; t: number; dur: number } | null = null;
  /** How the weapon is held between moves, and how far into it (0..1). */
  stance: Stance | null = null;
  private stances: Record<Stance, number> = { guard: 0, block: 0, cross: 0, charge: 0, spin: 0 };
  private turn = 0;
  /** Both forearms, while bare hands guard. */
  private arms: CrossedArms | null = null;
  private pointT = 0;

  /** The right hand comes out of the guard and fires from its finger. */
  point(): void {
    this.pointT = POINT;
    this.crossArms().muzzle.add(this.flash);
    this.flashT = 0.05;
    this.pose(0);
  }

  /** Two open palms, with light gathering between them for `gather` seconds; then both push it out. */
  private palms: { root: THREE.Group; orbs: THREE.Group[] } | null = null;
  private surgeT = -1;
  private gather = 0.2;
  private hot = false;
  surge(gather: number, hot = false): void {
    this.hot = hot;
    this.surgeT = 0;
    this.gather = gather;
    this.act = null;
    if (!this.palms) this.root.add((this.palms = buildPalms(this.hands)).root);
  }

  private pushPalms(dt: number): boolean {
    if (this.surgeT < 0 || !this.palms) return false;
    this.surgeT += dt;
    const { root, orbs } = this.palms;
    const orb = orbs[this.hot ? 1 : 0];
    orbs[this.hot ? 0 : 1].visible = false;
    const t = this.surgeT;
    const out = this.gather + 0.28;
    if (t > out + 0.12 || this.borrowed || this.current !== null) {
      this.surgeT = -1;
      root.visible = false;
      this.raiseT = 0.3;
      return false;
    }
    root.visible = true;
    // Drawn back to the hip, thrust forward, and down again.
    const up = Math.min(1, t / 0.07);
    const push = 1 - Math.pow(1 - Math.max(0, Math.min(1, (t - this.gather + 0.04) / 0.08)), 3);
    const down = Math.max(0, (t - out) / 0.12);
    root.position.set(0.13 * (1 - push), -0.2 + 0.07 * push - 0.3 * (1 - up) - 0.35 * down, -0.36 - 0.14 * push);
    root.rotation.set(0.1 * push, 0.35 * (1 - push), -0.25 * (1 - push));
    orb.visible = t < this.gather;
    orb.scale.setScalar(0.25 + 0.75 * Math.min(1, t / this.gather) + Math.random() * 0.12);
    return true;
  }

  private freePalms(): void {
    if (!this.palms) return;
    this.palms.root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.Material).dispose() : undefined));
    freeSupport(this.palms.root);
    this.palms = null;
    this.surgeT = -1;
  }

  private crossArms(): CrossedArms {
    if (!this.arms) this.root.add((this.arms = buildCrossedArms(this.hands)).root);
    return this.arms;
  }

  /** Places the forearms: how far up they are, how far the right hand is out to shoot. */
  private pose(dt: number): void {
    const up = this.borrowed || this.current !== null ? 0 : this.stances.cross;
    this.pointT = Math.max(0, this.pointT - dt);
    const surging = this.pushPalms(dt);
    if (this.current === null && this.model && !this.borrowed) this.model.visible = up < 0.3 && !surging;
    if (up <= 0.02 && !this.arms) return;
    const a = this.crossArms();
    a.root.visible = up > 0.02;
    a.root.position.set(0, -0.3 * (1 - up), 0);
    // Out at once, a kick, and back into the guard.
    const k = Math.min(1, this.pointT / 0.12);
    const kick = Math.exp(-(POINT - this.pointT) * 16);
    a.right.position.lerpVectors(a.rest.at, a.aim.at, k);
    a.right.quaternion.slerpQuaternions(a.rest.turn, a.aim.turn, k);
    a.right.position.z += 0.05 * kick * k;
    a.right.rotateX(0.35 * kick * k);
    // (The other arm makes room.)
    a.left.position.set(0.12 - 0.1 * k, -0.075 - 0.09 * k, -0.44);
    a.fist.visible = k < 0.5;
    a.finger.visible = !a.fist.visible;
  }
  /** Something an ability puts in your hands for a moment. */
  private borrowed: { model: THREE.Object3D; left: number; free: () => void } | null = null;

  /** Play a move with what is in your hands. */
  play(motion: HandMotion, dur: number): void {
    this.act = { keys: MOTIONS[motion], t: 0, dur };
  }

  /** Take out something else for `dur` seconds (null: the bare hand), and use it. */
  borrow(model: THREE.Object3D | null, motion: HandMotion, dur: number): void {
    this.giveBack();
    const own = !model;
    const m = model ?? buildFist(this.hands);
    if (this.model) this.model.visible = false;
    this.holder.add(m);
    // (The hand's materials belong to the outfit.)
    this.borrowed = { model: m, left: dur, free: () => m.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).geometry.dispose(), own || ((o as THREE.Mesh).material as THREE.Material).dispose()) : undefined)) };
    this.play(motion, dur);
  }
  private giveBack(): void {
    if (!this.borrowed) return;
    this.borrowed.model.removeFromParent();
    this.borrowed.free();
    this.borrowed = null;
    if (this.model) this.model.visible = true;
    this.raiseT = 0.3;
  }

  constructor(camera: THREE.Camera) {
    camera.add(this.root);
    this.root.add(this.holder);
    this.flash = new THREE.Mesh(
      new THREE.PlaneGeometry(0.12, 0.12),
      new THREE.MeshBasicMaterial({ color: 0xffd890, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }),
    );
    this.flash.renderOrder = 10;
  }

  /** The outfit's hand and sleeve, for the bare fist. */
  private hands: { hand: THREE.Material; sleeve: THREE.Material } | null = null;

  /** A new outfit: the fist takes its colours (rebuilt now if it is showing). */
  setHands(h: { hand: THREE.Material; sleeve: THREE.Material }): void {
    this.hands?.hand.dispose();
    this.hands?.sleeve.dispose();
    this.hands = h;
    if (this.support) freeSupport(this.support);
    this.support = null;
    this.freePalms();
    if (this.arms) {
      this.flash.removeFromParent();
      this.arms.root.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.Material).dispose() : undefined));
      freeSupport(this.arms.root);
      this.arms = null;
    }
    if (this.current === null) {
      this.current = undefined;
      this.set(null);
    }
  }

  set(id: ItemId | null): void {
    if (id === this.current) return;
    this.current = id;
    this.act = null;
    this.stance = null;
    if (this.model) {
      this.model.removeFromParent();
      this.model.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && !m.userData.sharedGeo) m.geometry.dispose();
      });
    }
    this.model = null;
    this.reloadT = -1;
    this.scoped = false;
    this.giveBack();
    if (!id) {
      // Empty hands: a fist ready to punch.
      this.model = buildFist(this.hands);
      this.holder.add(this.model);
      this.raiseT = 0;
      return;
    }
    const def = itemOf(id);
    if (def.kind === 'weapon') this.model = buildWeaponModel(def.weapon!, 0.95);
    else if (id === 'almond_water') this.model = buildItemMesh(id, 0.9);
    if (!this.model) return;
    // Aiming, the eye looks just over the top of whatever is on the gun.
    this.sightY = -(new THREE.Box3().setFromObject(this.model).max.y + 0.022);
    this.supportAt.copy(underneath(this.model));
    this.scoped = def.kind === 'weapon' && !!weaponOf(def.weapon!).scope;
    this.holder.add(this.model);
    const muzzle = this.model.getObjectByName('muzzle');
    if (muzzle) muzzle.add(this.flash);
    this.raiseT = 0;
  }

  /** Fired: visual kick (and flash for guns). */
  fire(kind: 'hitscan' | 'projectile' | 'thrown' | 'spell' | 'beam' | 'relic', strength: number): void {
    if (kind === 'beam') {
      // Firing the laser: a steady tremble.
      this.kickT = 0;
      this.kickAmt = strength;
      return;
    }
    if (kind === 'thrown' || kind === 'spell' || kind === 'relic') this.throwT = 0;
    else {
      this.kickT = 0;
      this.kickAmt = strength;
      this.flashT = 0.05;
      this.flash.rotation.z = Math.random() * Math.PI;
    }
  }

  reload(duration: number): void {
    this.reloadT = 0;
    this.reloadDur = duration;
  }

  update(dt: number, opts: { aiming: boolean; bob: number; speed: number; lookDX: number; lookDY: number }): void {
    const pose = this.borrowed ? POSES.pistol : poseOf(this.current);
    this.ads += ((opts.aiming ? 1 : 0) - this.ads) * Math.min(1, dt * 14);
    const p = pose.hip.clone().lerp(new THREE.Vector3(pose.ads.x, Math.min(pose.ads.y, this.sightY), pose.ads.z), this.ads);
    // Through a telescope you see no gun.
    this.holder.visible = !(this.scoped && this.ads > SCOPE_FROM && !this.borrowed);
    // Sway and bob (smaller while aiming)
    const k = 1 - this.ads * 0.85;
    p.x += Math.sin(opts.bob) * 0.008 * k * Math.min(1, opts.speed / 3) - opts.lookDX * 0.0004 * k;
    p.y += Math.abs(Math.cos(opts.bob)) * 0.008 * k * Math.min(1, opts.speed / 3) + opts.lookDY * 0.0004 * k;
    // Raise when switching
    this.raiseT = Math.min(1, this.raiseT + dt * 4);
    p.y -= (1 - this.raiseT) * 0.25;
    const rot = pose.rot.clone();
    rot.x *= 1 - this.ads;
    rot.y *= 1 - this.ads;
    rot.z *= 1 - this.ads;
    // Kick: snap back, pitch up, recover
    if (this.kickT >= 0) {
      this.kickT += dt;
      const e = Math.exp(-this.kickT * 18);
      p.z += 0.05 * this.kickAmt * e;
      rot.x += 0.25 * this.kickAmt * e;
      if (this.kickT > 0.5) this.kickT = -1;
    }
    // Reload: dip and roll
    if (this.reloadT >= 0) {
      this.reloadT += dt;
      const t = Math.min(1, this.reloadT / this.reloadDur);
      const d = Math.sin(t * Math.PI);
      p.y -= 0.12 * d;
      rot.z += 0.6 * d;
      rot.x += 0.3 * d;
      if (t >= 1) this.reloadT = -1;
    }
    // A throw or a spell: arm forward
    if (this.throwT >= 0) {
      this.throwT += dt;
      const t = this.throwT / 0.3;
      const a = Math.sin(Math.min(1, t) * Math.PI);
      p.z -= 0.15 * a;
      rot.x -= 0.5 * a;
      if (t > 1) this.throwT = -1;
    }
    // A move, or a stance held between moves
    const add = (o: number[], k: number) => {
      p.x += o[0] * k;
      p.y += o[1] * k;
      p.z += o[2] * k;
      rot.x += o[3] * k;
      rot.y += o[4] * k;
      rot.z += o[5] * k;
    };
    if (this.act) {
      this.act.t += dt / this.act.dur;
      const { keys, t } = this.act;
      const i = Math.max(1, keys.findIndex((q) => q[0] >= t));
      const [a, b] = [keys[i - 1], keys[i]];
      const u = Math.min(1, (t - a[0]) / (b[0] - a[0]));
      const e = u * u * (3 - 2 * u);
      add(a.slice(1).map((v, n) => v + (b[n + 1] - v) * e), 1);
      if (t >= 1) this.act = null;
    }
    for (const s of ['guard', 'block', 'cross', 'charge', 'spin'] as const) {
      this.stances[s] += ((this.stance === s ? 1 : 0) - this.stances[s]) * Math.min(1, dt * (s === 'charge' || s === 'spin' ? 14 : 26));
      if (this.stances[s] > 0.004) add(STANCES[s], this.stances[s]);
    }
    if (this.stance === 'charge') {
      p.x += (Math.random() - 0.5) * 0.004;
      p.y += (Math.random() - 0.5) * 0.004;
    }
    // Spinning: the weapon goes round you.
    if (this.stance === 'spin') this.turn = (this.turn + dt * 26) % (Math.PI * 2);
    else if (this.turn) this.turn = this.turn + dt * 26 >= Math.PI * 2 ? 0 : this.turn + dt * 26;
    this.root.rotation.y = this.turn;
    this.pose(dt);
    if (this.arms) {
      // (They sway as the hand does.)
      this.arms.root.position.x += p.x - pose.hip.x;
      this.arms.root.position.y += p.y - pose.hip.y;
    }
    const up = this.borrowed ? 0 : this.stances.block;
    if (up > 0.02 && !this.support) this.holder.add((this.support = buildSupport(this.hands)));
    if (this.support) {
      this.support.visible = up > 0.02;
      this.support.position.set(this.supportAt.x - 0.16 * (1 - up), this.supportAt.y - 0.3 * (1 - up), this.supportAt.z + 0.1 * (1 - up));
    }
    if (this.borrowed && (this.borrowed.left -= dt) <= 0) this.giveBack();
    this.holder.position.copy(p);
    this.holder.rotation.copy(rot);
    // Muzzle flash
    this.flashT -= dt;
    (this.flash.material as THREE.MeshBasicMaterial).opacity = this.flashT > 0 ? 0.95 : 0;
    this.flash.scale.setScalar((this.flashT > 0 ? 1 + Math.random() * 0.6 : 1) * (this.pointT > 0 ? 0.5 : 1));
  }

  get muzzleWorld(): THREE.Vector3 {
    if (this.arms && this.pointT > 0) return this.arms.muzzle.getWorldPosition(new THREE.Vector3());
    const m = (this.borrowed?.model ?? this.model)?.getObjectByName('muzzle');
    return m ? m.getWorldPosition(new THREE.Vector3()) : this.root.getWorldPosition(new THREE.Vector3());
  }
}

/** A bare fist (and wrist), knuckles forward. */
function buildFist(h: { hand: THREE.Material; sleeve: THREE.Material } | null): THREE.Group {
  const g = new THREE.Group();
  const skin = h?.hand ?? new THREE.MeshBasicMaterial({ color: 0xd9a582 });
  // Knuckles a shade darker than the hand (or the same material when it is textured / metal).
  const base = skin as THREE.MeshBasicMaterial;
  const dark = base.map || base.envMap ? base : new THREE.MeshBasicMaterial({ color: base.color.clone().multiplyScalar(0.82) });
  const hand = new THREE.Mesh(new THREE.BoxGeometry(0.085, 0.075, 0.1), skin);
  g.add(hand);
  for (let k = 0; k < 4; k++) {
    const knuckle = new THREE.Mesh(new THREE.BoxGeometry(0.019, 0.022, 0.02), dark);
    knuckle.position.set(-0.03 + k * 0.02, 0.025, -0.05);
    g.add(knuckle);
  }
  const thumb = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.03, 0.06), skin);
  thumb.position.set(-0.05, -0.015, -0.02);
  g.add(thumb);
  const wrist = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.065, 0.16), h?.sleeve ?? new THREE.MeshBasicMaterial({ color: 0x4a4a52 }));
  wrist.position.set(0, -0.005, 0.12);
  g.add(wrist);
  return g;
}

/** Seconds the finger stays out after a shot. */
const POINT = 0.34;

interface CrossedArms {
  root: THREE.Group;
  left: THREE.Group;
  right: THREE.Group;
  fist: THREE.Object3D;
  finger: THREE.Object3D;
  muzzle: THREE.Object3D;
  /** Where the right arm is in the guard, and when it shoots. */
  rest: { at: THREE.Vector3; turn: THREE.Quaternion };
  aim: { at: THREE.Vector3; turn: THREE.Quaternion };
}

/** A hand on its forearm: closed (the fingers on the +y side, toward you), or as a finger gun (the thumb up). Shaded, so that it reads as a hand. */
function buildHand(h: { hand: THREE.Material; sleeve: THREE.Material } | null, finger: boolean): THREE.Group {
  const g = new THREE.Group();
  const tint = (m: THREE.Material | undefined, color: number, k: number) => {
    const c = (m ? m.clone() : new THREE.MeshBasicMaterial({ color })) as THREE.MeshBasicMaterial;
    c.color.multiplyScalar(k);
    return c;
  };
  const [light, mid, dark] = [1, 0.86, 0.66].map((k) => tint(h?.hand, 0xd9a582, k));
  const [cloth, cuff] = [1, 0.72].map((k) => tint(h?.sleeve, 0x4a4a52, k));
  const box = (m: THREE.Material, w: number, t: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m);
    q.position.set(x, y, z);
    q.rotation.set(rx, ry, 0);
    g.add(q);
  };
  if (finger) {
    box(mid, 0.08, 0.06, 0.085, 0, 0, 0);
    box(light, 0.074, 0.012, 0.082, 0, 0.033, 0);
    // The other three curled under, the first one out, the thumb up.
    for (let k = 1; k < 4; k++) box(k % 2 ? dark : mid, 0.019, 0.05, 0.02, -0.03 + k * 0.021, -0.002, -0.05);
    box(light, 0.021, 0.022, 0.115, -0.03, 0.022, -0.095);
    box(mid, 0.0215, 0.005, 0.114, -0.03, 0.0095, -0.095);
    box(light, 0.023, 0.062, 0.022, -0.036, 0.062, 0.005, 0.28);
    box(dark, 0.017, 0.016, 0.004, -0.036, 0.083, 0.0225, 0.28);
    const tip = new THREE.Object3D();
    tip.name = 'muzzle';
    tip.position.set(-0.03, 0.022, -0.16);
    g.add(tip);
  } else {
    box(dark, 0.086, 0.074, 0.098, 0, 0, 0);
    for (let k = 0; k < 4; k++) {
      const d = 0.058 - Math.abs(k - 1.5) * 0.004;
      box(k % 2 ? light : mid, 0.0165, 0.026, d, -0.0325 + k * 0.0217, 0.03, -0.05 + d / 2);
      box(mid, 0.0165, 0.05, 0.012, -0.0325 + k * 0.0217, 0.004, -0.05);
    }
    box(mid, 0.082, 0.03, 0.03, 0, 0.022, 0.034);
    // The thumb across the fingers, from the inner side: the upper one, with the arms crossed.
    box(light, 0.066, 0.02, 0.021, 0.014, 0.048, 0.008, 0, -0.28);
    box(dark, 0.013, 0.004, 0.014, -0.012, 0.058, 0.0005, 0, -0.28);
  }
  box(mid, 0.058, 0.052, 0.04, 0, 0, 0.06);
  box(cuff, 0.08, 0.072, 0.024, 0, 0, 0.086);
  box(cloth, 0.072, 0.064, 0.36, 0, 0, 0.27);
  box(cuff, 0.05, 0.066, 0.36, 0, -0.001, 0.27);
  return g;
}

/** The ball of light from both hands: pale in the middle, bluer outwards, with a streak behind it (-z) when it flies; `hot`: red instead. */
export function buildSurge(r: number, flying = false, hot = false): THREE.Group {
  const g = new THREE.Group();
  const put = (geo: THREE.BufferGeometry, color: number, opacity: number) => {
    const q = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false }));
    g.add(q);
    return q;
  };
  const [a, b, c, d] = hot ? [0xc01808, 0xe83810, 0xff7828, 0xfff0b8] : [0x2468e0, 0x3088f8, 0x60b8ff, 0xd8f4ff];
  const shells = [[1, a, 0.2], [0.82, b, 0.35], [0.62, c, 0.6], [0.4, d, 1]] as const;
  shells.forEach(([k, color, o], i) => (put(new THREE.IcosahedronGeometry(r * k, 3), color, o).renderOrder = i));
  if (flying)
    for (const [k, len, color, o] of [[0.8, 4.2, a, 0.22], [0.5, 3, c, 0.35]] as const)
      put(new THREE.ConeGeometry(r * k, r * len, 20, 1, true).rotateX(-Math.PI / 2).translate(0, 0, (-r * len) / 2), color, o);
  return g;
}

/** Both hands open, heels together, the backs of them toward you; between them a ball of light. */
function buildPalms(h: { hand: THREE.Material; sleeve: THREE.Material } | null): { root: THREE.Group; orbs: THREE.Group[] } {
  const root = new THREE.Group();
  const tint = (m: THREE.Material | undefined, color: number, k: number) => {
    const c = (m ? m.clone() : new THREE.MeshBasicMaterial({ color })) as THREE.MeshBasicMaterial;
    c.color.multiplyScalar(k);
    return c;
  };
  for (const s of [-1, 1]) {
    const [light, mid, dark] = [1, 0.86, 0.68].map((k) => tint(h?.hand, 0xd9a582, k));
    const [cloth, cuff] = [1, 0.72].map((k) => tint(h?.sleeve, 0x4a4a52, k));
    // In its own frame: fingers up (+y), the back of the hand toward you (+z), the thumb inwards.
    const hand = new THREE.Group();
    const box = (to: THREE.Group, m: THREE.Material, w: number, t: number, d: number, x: number, y: number, z: number, rx = 0, rz = 0) => {
      const q = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m);
      q.position.set(x, y, z);
      q.rotation.set(rx, 0, rz);
      to.add(q);
    };
    box(hand, mid, 0.08, 0.085, 0.03, 0, 0.045, 0);
    box(hand, light, 0.07, 0.074, 0.006, 0, 0.046, 0.016);
    for (let k = 0; k < 4; k++) {
      const len = [0.06, 0.07, 0.066, 0.05][k];
      const x = s * (-0.031 + k * 0.0207);
      box(hand, k % 2 ? light : mid, 0.0175, len, 0.02, x * 1.08, 0.088 + len / 2, -0.008, -0.3, -x * 3);
      box(hand, dark, 0.012, 0.01, 0.004, x, 0.088, 0.018);
    }
    box(hand, light, 0.021, 0.06, 0.022, -s * 0.052, 0.045, -0.012, -0.2, s * 0.75);
    hand.position.set(s * 0.022, 0, 0);
    hand.rotation.z = -s * 0.62;
    const arm = new THREE.Group();
    box(arm, mid, 0.055, 0.05, 0.05, 0, 0, 0.015);
    box(arm, cuff, 0.08, 0.072, 0.024, 0, 0, 0.05);
    box(arm, cloth, 0.072, 0.064, 0.4, 0, 0, 0.25);
    arm.position.set(s * 0.03, -0.012, 0.01);
    arm.rotation.set(0.5, s * 0.5, 0, 'YXZ');
    root.add(hand, arm);
  }
  const orbs = [buildSurge(0.13), buildSurge(0.15, false, true)];
  for (const o of orbs) o.position.set(0, 0.1, -0.05);
  root.add(...orbs);
  return { root, orbs };
}

/** Both forearms crossed before you, fists up. (Your eye is at the origin.) */
function buildCrossedArms(h: { hand: THREE.Material; sleeve: THREE.Material } | null): CrossedArms {
  const root = new THREE.Group();
  // Fist up and leaning inwards over the other arm, the elbow low and outside.
  const lean = (s: number) => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, s * 0.85)).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.15, 0, 0)));
  const left = buildHand(h, false);
  left.scale.x = -1;
  left.position.set(0.12, -0.075, -0.44);
  left.quaternion.copy(lean(-1));
  const right = new THREE.Group();
  const fist = buildHand(h, false);
  const finger = buildHand(h, true);
  right.add(fist, finger);
  root.add(left, right);
  return {
    root, left, right, fist, finger, muzzle: finger.getObjectByName('muzzle')!,
    rest: { at: new THREE.Vector3(-0.12, -0.075, -0.36), turn: lean(1) },
    aim: { at: new THREE.Vector3(0.17, -0.14, -0.4), turn: new THREE.Quaternion().setFromEuler(new THREE.Euler(0.12, 0.3, 0, 'YXZ')) },
  };
}

/** Where a hand goes under a gun: the lowest point of it, a little more than half-way to the muzzle. */
function underneath(model: THREE.Object3D): THREE.Vector3 {
  const box = new THREE.Box3().setFromObject(model);
  const z = Math.max(-0.3, box.min.z * 0.5);
  let y = Infinity;
  model.updateMatrixWorld(true);
  const b = new THREE.Box3();
  model.traverse((o) => {
    if (!(o as THREE.Mesh).isMesh) return;
    b.setFromObject(o);
    // (What stands on the middle line there; not limbs, magazines behind it or ornaments at the side.)
    if (b.min.z < z && b.max.z > z && b.min.x < 0.01 && b.max.x > -0.01) y = Math.min(y, b.min.y);
  });
  return new THREE.Vector3(0, Number.isFinite(y) ? Math.max(y, -0.07) : 0, z);
}

/** The left hand from below: palm up, fingers around the far side, the forearm across in front of you. */
function buildSupport(h: { hand: THREE.Material; sleeve: THREE.Material } | null): THREE.Group {
  const g = new THREE.Group();
  const skin = h?.hand ?? new THREE.MeshBasicMaterial({ color: 0xd9a582 });
  const sleeve = h?.sleeve ?? new THREE.MeshBasicMaterial({ color: 0x4a4a52 });
  const box = (m: THREE.Material, w: number, t: number, d: number, x: number, y: number, z: number, rz = 0, ry = 0) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(w, t, d), m);
    q.position.set(x, y, z);
    q.rotation.set(0, ry, rz);
    g.add(q);
  };
  box(skin, 0.085, 0.032, 0.085, -0.004, -0.018, 0, 0.12);
  for (let i = 0; i < 4; i++) box(skin, 0.018, 0.05, 0.018, 0.041, 0.008 - (i === 3 ? 0.006 : 0), -0.032 + i * 0.021, 0.12);
  box(skin, 0.02, 0.048, 0.024, -0.045, 0.006, 0.016, -0.25);
  const arm = new THREE.Group();
  arm.position.set(-0.035, -0.03, 0.01);
  arm.rotation.set(0, 0.55, 0.42);
  const part = (m: THREE.Material, w: number, len: number, x: number) => {
    const q = new THREE.Mesh(new THREE.BoxGeometry(len, w, w), m);
    q.position.set(x, 0, 0);
    arm.add(q);
  };
  part(skin, 0.052, 0.06, -0.025);
  part(sleeve, 0.074, 0.42, -0.255);
  part(sleeve, 0.082, 0.025, -0.06);
  g.add(arm);
  return g;
}

/** (The materials belong to the outfit.) */
function freeSupport(g: THREE.Group): void {
  g.removeFromParent();
  g.traverse((o) => ((o as THREE.Mesh).isMesh ? (o as THREE.Mesh).geometry.dispose() : undefined));
}
