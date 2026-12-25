/** Carrying out abilities (abilityDefs.ts): yours, so nothing here can hurt you. */
import * as THREE from 'three';
import type { EntitySystem } from '../entities/entitySystem';
import { buildBombMesh, buildBoulderMesh, buildWindMesh } from '../entities/models';
import type { PlayerController } from '../player/controller';
import type { Stats } from '../player/stats';
import type { AudioSystem } from '../systems/audio';
import type { ViewModel } from '../weapons/viewmodel';
import type { WeaponDef } from '../weapons/weaponDefs';
import { buildWeaponModel } from '../weapons/weaponModels';
import { abilityOf, BOSS_POWER, bossPart, type AbilityId, type BaseAbility } from './abilityDefs';

export interface AbilityHost {
  ents: EntitySystem;
  player: PlayerController;
  stats: Stats;
  audio: AudioSystem;
  view: ViewModel;
  /** Your aim, with a little spread if wanted. */
  aim: (spread: number) => [number, number, number];
  /** The ground you look at, at most `range` m away. */
  ground: (range: number) => [number, number, number];
  ray: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) => number | null;
  /** The next landing does not hurt. */
  soften: () => void;
}

const def = (damage: number, color: number, o: Partial<WeaponDef> = {}): WeaponDef => ({ id: 'fist', name: '', kind: 'projectile', mag: 0, interval: 0, reloadTime: 0, damage, hipSpread: 0, adsSpread: 0, adsZoom: 1, headMultiplier: 1, range: 60, fx: { color, second: 0xffffff, shape: 'orb' }, ...o });
const blast = (radius: number, knock: number) => ({ radius, knock, selfKnock: 0 });

const box = (g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, c: number) => {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c }));
  m.position.set(x, y, z);
  g.add(m);
};
const muzzle = (g: THREE.Group, z: number) => {
  const o = new THREE.Object3D();
  o.name = 'muzzle';
  o.position.set(0, 0.03, z);
  g.add(o);
  return g;
};
export function kodachi(): THREE.Group {
  const g = new THREE.Group();
  box(g, 0.022, 0.028, 0.15, 0, 0, 0.05, 0x3a2430);
  for (const z of [0.01, 0.05, 0.09]) box(g, 0.024, 0.03, 0.012, 0, 0, z, 0xb8a070);
  box(g, 0.06, 0.07, 0.012, 0, 0, -0.03, 0x8a7038);
  box(g, 0.008, 0.034, 0.36, 0, 0.004, -0.215, 0xc4ccd4);
  box(g, 0.004, 0.008, 0.36, 0, -0.014, -0.215, 0xffffff);
  return muzzle(g, -0.4);
}
function longGun(): THREE.Group {
  const g = new THREE.Group();
  box(g, 0.04, 0.08, 0.2, 0, -0.02, 0.14, 0x4a3426);
  box(g, 0.04, 0.05, 0.26, 0, 0.02, -0.08, 0x24262a);
  box(g, 0.018, 0.018, 0.6, 0, 0.03, -0.5, 0x3a3d42);
  box(g, 0.03, 0.035, 0.16, 0, 0.075, -0.06, 0x16181c);
  box(g, 0.022, 0.02, 0.006, 0, 0.075, -0.143, 0xff5040);
  return muzzle(g, -0.82);
}
const small = (m: THREE.Group, k: number) => {
  const g = new THREE.Group();
  m.scale.setScalar(k);
  g.add(m);
  return g;
};

/** An ability just put at the ready has to wait this many times its usual wait. */
export const SWAP_WAIT = 2;

export class Abilities {
  /** Seconds until each can be used again. */
  private cd = new Map<AbilityId, number>();
  /** Out of how long that is (longer than usual after changing abilities). */
  private whole = new Map<AbilityId, number>();
  /** How long strength, speed and the shell of light still last. */
  readonly on = { might: 0, haste: 0, ward: 0 };
  private later: Array<{ t: number; fn: () => void }> = [];
  private leap = false;

  constructor(private h: AbilityHost) {}

  left(id: AbilityId): number {
    return this.cd.get(id) ?? 0;
  }

  /** The full length of the present wait (for the ring). */
  full(id: AbilityId): number {
    return this.whole.get(id) ?? abilityOf(id)?.cd ?? 1;
  }

  /** What is at the ready was changed: whatever was not there before starts with twice its usual wait. */
  swapped(before: ReadonlyArray<AbilityId | null>, now: ReadonlyArray<AbilityId | null>): void {
    for (const id of now) if (id && !before.includes(id)) this.wait(id, SWAP_WAIT * (abilityOf(id)?.cd ?? 0));
  }

  private wait(id: AbilityId, time: number): void {
    this.cd.set(id, time);
    this.whole.set(id, time);
  }

  /** A new run, or another world: nothing under way. */
  clear(refresh = false): void {
    this.later.length = 0;
    this.leap = false;
    this.on.might = this.on.haste = this.on.ward = 0;
    this.h.ents.hidden = 0;
    if (refresh) this.cd.clear();
  }

  update(dt: number): void {
    for (const [k, v] of this.cd) this.cd.set(k, Math.max(0, v - dt));
    const { on, h } = this;
    for (const k of ['might', 'haste', 'ward'] as const) on[k] = Math.max(0, on[k] - dt);
    h.ents.might = on.might > 0 ? 1.6 : 1;
    h.player.haste = on.haste > 0 ? 1.5 : 1;
    for (const q of this.later.splice(0)) (q.t -= dt) > 0 ? this.later.push(q) : q.fn();
    if (this.leap && h.player.grounded && dt > 0) {
      this.leap = false;
      const p = h.player;
      h.ents.quake(p.x, p.y, p.z, 4, def(160, 0xd8b070, { kind: 'melee' }), 160, 5, 4);
      h.audio.entityVoice('growl', 0, 0);
    }
  }

  /** Use it. False if it is not ready, or there was nothing to use it on. */
  use(id: AbilityId): boolean {
    const a = abilityOf(id);
    if (!a || this.left(id) > 0) return false;
    const b = bossPart(id);
    const p = this.h.player;
    if (b) {
      this.h.view.borrow(null, 'cast', 0.7);
      if (!this.h.ents.castRelic(b.relic, [p.x, p.y + p.eye, p.z], this.h.aim(0), BOSS_POWER)) return false;
    } else if (this.base[id as BaseAbility](a.color) === false) return false;
    this.wait(id, a.cd);
    return true;
  }

  private then(t: number, fn: () => void): void {
    this.later.push({ t, fn });
  }

  private base: Record<BaseAbility, (color: number) => boolean | void> = {
    dashcut: (c) => {
      const { ents, player: p, view, audio, aim, soften } = this.h;
      const d = aim(0);
      view.borrow(kodachi(), 'lunge', 0.5);
      // Where you look, up as well (on the ground, not into it).
      const up = p.grounded ? Math.max(0, d[1]) : d[1];
      p.lunge(d[0], d[2], 32 * (up === 0 ? 1 : Math.hypot(d[0], d[2])), 0.3, up > 0.12 || !p.grounded ? 32 * up : 0);
      soften();
      this.on.ward = Math.max(this.on.ward, 0.4);
      audio.entityVoice('spaan', 0, 0);
      const once = new Set<object>();
      const w = def(150, c, { kind: 'melee', reach: 3.4 });
      for (let i = 0; i < 7; i++) this.then(i * 0.05, () => ents.cut(w, { arc: 3.6, round: true, once, quiet: i % 2 === 1, tilt: 0.25 }));
    },
    bomb: (c) => {
      const { ents, view, audio } = this.h;
      view.borrow(small(buildBombMesh(), 0.7), 'throw', 0.5);
      audio.throwWhoosh();
      this.then(0.16, () => ents.shootFrom(def(230, c, { speed: 24, gravity: 13, size: 0.15, explosive: blast(4.6, 14) }), 1, buildBombMesh(), 0.14));
    },
    lightning: (c) => {
      const { ents, view, ground } = this.h;
      view.borrow(buildWeaponModel('staff'), 'cast', 0.6);
      ents.castPlayerStrike(def(180, c, { spell: { radius: 3.8, delay: 0.3, stun: 1, damage: 180, cooldown: 0 } }), ground(45));
    },
    quickshot: (c) => {
      const { ents, player: p, view, audio, aim } = this.h;
      view.borrow(buildWeaponModel('pistol'), 'stab', 0.75);
      const w = def(38, c, { kind: 'hitscan', headMultiplier: 2, range: 90 });
      for (let i = 0; i < 6; i++)
        this.then(0.06 + i * 0.09, () => {
          ents.beam(view.muzzleWorld, ents.hitscan(w, [p.x, p.y + p.eye, p.z], aim(0.012)), c);
          view.fire('hitscan', 0.8);
          audio.gunshot('pistol');
        });
    },
    snipe: (c) => {
      const { ents, player: p, view, audio, aim } = this.h;
      view.borrow(longGun(), 'stab', 0.8);
      this.then(0.18, () => {
        ents.beam(view.muzzleWorld, ents.hitscan(def(260, c, { kind: 'hitscan', headMultiplier: 2, pierce: 5, range: 300 }), [p.x, p.y + p.eye, p.z], aim(0)), c);
        view.fire('hitscan', 2.4);
        audio.gunshot('magnum');
      });
    },
    gale: (c) => {
      this.h.view.borrow(null, 'cast', 0.5);
      this.h.audio.entityVoice('whoosh', 0, 0);
      this.h.ents.shootFrom(def(70, c, { speed: 22, size: 0.9, pierce: 99, push: 60, range: 35 }), 1, buildWindMesh());
    },
    cyclone: (c) => {
      const { ents, player: p, view, audio } = this.h;
      view.borrow(null, 'cast', 0.6);
      audio.entityVoice('whoosh', 0, 0);
      ents.quake(p.x, p.y, p.z, 8, def(110, c), 110, 15, 9);
      for (let i = 0; i < 24; i++) ents.puff(p.x + Math.cos(i * 0.9) * (2 + i * 0.22), p.y + i * 0.12, p.z + Math.sin(i * 0.9) * (2 + i * 0.22), c, 5, 0.3 + i * 0.02);
    },
    quake: (c) => {
      const { ents, player: p, view, audio } = this.h;
      view.borrow(null, 'slam', 0.6);
      this.then(0.2, () => {
        audio.entityVoice('stomp', 0, 0);
        ents.quake(p.x, p.y, p.z, 8, def(190, c), 190, 6, 5);
      });
    },
    boulder: (c) => {
      const { ents, view, audio } = this.h;
      view.borrow(small(buildBoulderMesh(), 0.16), 'throw', 0.6);
      audio.throwWhoosh();
      this.then(0.22, () => ents.shootFrom(def(330, c, { speed: 21, gravity: 12, size: 0.6, explosive: blast(4.6, 16) }), 1, buildBoulderMesh(), 0.2));
    },
    blast: (c) => {
      const { ents, player: p, view, audio } = this.h;
      view.borrow(null, 'slam', 0.5);
      this.on.ward = Math.max(this.on.ward, 0.5);
      this.then(0.22, () => {
        audio.entityVoice('boom', 0, 0);
        ents.quake(p.x, p.y, p.z, 6.5, def(300, c), 300, 15, 6);
        for (let i = 0; i < 16; i++) ents.puff(p.x + Math.cos(i) * 3, p.y + 0.3 + (i % 5) * 0.4, p.z + Math.sin(i) * 3, i % 2 ? c : 0xfff0b0, 9, 0.5);
      });
    },
    pounce: () => {
      const { player: p, view, audio, aim, soften } = this.h;
      const d = aim(0);
      view.borrow(null, 'lunge', 0.6);
      p.vy = 6.4;
      p.grounded = false;
      p.lunge(d[0], d[2], 15, 0.6);
      soften();
      this.on.ward = Math.max(this.on.ward, 0.5);
      this.then(0.05, () => (this.leap = true));
      audio.throwWhoosh();
    },
    grin: (c) => {
      const { ents, player: p, view, audio } = this.h;
      view.borrow(null, 'cast', 0.7);
      audio.entityVoice('giggle', 0, 0);
      ents.daze(16, 0.45, 2.5, def(40, c));
      for (let i = -4; i <= 4; i++) ents.puff(p.x - Math.sin(p.yaw + i * 0.12) * 4, p.y + 1.3 + i * i * 0.03, p.z - Math.cos(p.yaw + i * 0.12) * 4, c, 5, 0.5);
    },
    veil: (c) => {
      const { ents, player: p, view, audio } = this.h;
      view.borrow(null, 'cast', 0.6);
      ents.hidden = 5;
      audio.entityVoice('whoosh', 0, 6);
      for (let i = 0; i < 10; i++) ents.puff(p.x + Math.cos(i) * 1.6, p.y + 0.2 + i * 0.16, p.z + Math.sin(i) * 1.6, c, 7, 0.6);
    },
    thread: (c) => {
      const { ents, player: p, view, audio, aim, ray, soften } = this.h;
      const d = aim(0);
      const t = ray(p.x, p.y + p.eye, p.z, d[0], d[1], d[2], 25);
      if (t === null || t < 2.5) return false;
      view.borrow(null, 'thrust', 0.5);
      const at: [number, number, number] = [p.x + d[0] * t, p.y + p.eye + d[1] * t, p.z + d[2] * t];
      ents.beam(view.muzzleWorld, at, c);
      audio.throwWhoosh();
      // Off the ground and there in a third of a second or so; the rise is what gravity will take back.
      const time = Math.max(0.2, t / 38);
      p.lunge(d[0], d[2], (Math.hypot(d[0], d[2]) * Math.max(0, t - 0.8)) / time, time);
      p.vy = Math.min(17, Math.max(2.5, (d[1] * t) / time + 8 * time + 1.5));
      p.grounded = false;
      soften();
    },
    siphon: (c) => {
      const { ents, view, stats, audio } = this.h;
      view.borrow(null, 'cast', 0.6);
      if (!ents.drain(20, def(130, c), view.muzzleWorld)) return false;
      stats.heal(25);
      audio.entityVoice('hum', 0, 3);
    },
    blink: (c) => {
      const { ents, player: p, view, audio, aim } = this.h;
      const d = aim(0);
      view.borrow(null, 'cast', 0.3);
      ents.puff(p.x, p.y + 1, p.z, c, 22, 0.35);
      p.lunge(d[0], d[2], 160, 0.05);
      this.on.ward = Math.max(this.on.ward, 0.2);
      audio.entityVoice('zap', 0, 8);
    },
    might: (c) => this.buff('might', 8, c),
    haste: (c) => this.buff('haste', 7, c),
    ward: (c) => this.buff('ward', 3, c),
    mend: (c) => {
      this.h.stats.heal(40);
      this.glow(c);
    },
    stasis: (c) => {
      this.h.ents.slow(30, 5);
      this.glow(c);
    },
    skystep: (c) => {
      const { ents, player: p, view, audio, soften } = this.h;
      view.borrow(null, 'rise', 0.5);
      ents.puff(p.x, p.y + 0.1, p.z, c, 20, 0.4);
      p.vy = 12.8;
      p.grounded = false;
      soften();
      audio.throwWhoosh();
    },
    starfall: (c) => {
      const { ents, view, ground, audio } = this.h;
      view.borrow(null, 'rise', 0.7);
      const [x, y, z] = ground(40);
      audio.bossNote('bell', 660, 1.2, 0, 3);
      for (let i = 0; i < 7; i++) {
        const [a, r] = [i * 2.4, i ? 1.2 + i * 0.45 : 0];
        ents.castPlayerStrike(def(95, c, { spell: { radius: 2.6, delay: 0.35 + i * 0.14, stun: 0.3, damage: 95, cooldown: 0 } }), [x + Math.cos(a) * r, y, z + Math.sin(a) * r], true);
      }
    },
  };

  private buff(k: 'might' | 'haste' | 'ward', time: number, color: number): void {
    this.on[k] = time;
    this.glow(color);
  }
  private glow(color: number): void {
    const { ents, player: p, view, audio } = this.h;
    view.borrow(null, 'rise', 0.55);
    audio.bossNote('bell', 520, 0.9, 0, 4);
    for (let i = 0; i < 14; i++) ents.puff(p.x + Math.cos(i * 1.3) * 1.5, p.y + 0.1 + i * 0.14, p.z + Math.sin(i * 1.3) * 1.5, color, 4, 0.3 + i * 0.03);
  }
}
