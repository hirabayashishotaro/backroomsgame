/**
 * Entities in the world, projectiles and hit detection. The game supplies a
 * Host with world queries, the player, audio and HUD; this module keeps the
 * per-frame logic in one place.
 */
import * as THREE from 'three';
import { PlayerController, type WorldQuery } from '../player/controller';
import { groundHeight, rayBox, type WBox } from '../world/collision';
import { ENTITIES, type EntityKind } from './entityDefs';
import type { ChimeraGenome, ChimeraSound } from './chimera';
import { shadeLook } from './bossShade';
import { bossDef, phaseOf, type BossId } from './bossDefs';
import { atBack, MIDS, SWARM, type MidId } from './midDefs';
import { MidSystem, type Mid } from './midSystem';
import { BossSystem, disposeTree, type Ball, type Boss, type Flung, type Side } from './bossSystem';
import { BLAST_KNOCK, BLOATER, BOMBER, BOULDER, FANMAN, GIANT, GUST, NAMAHAGE, NAMAHAGE_DASH, PEEKER, WITCH, inSlash, chimeraReach, hurt, newBrain, think, type BrainState } from './brain';
import { animateEntity, buildBombMesh, buildBoulderMesh, buildChimeraMesh, buildEntityMesh, buildFxProjectile, buildWindMesh, buildRocketMesh, disposeEntityMesh, setEntityAlpha } from './models';
import { stepProjectile } from '../weapons/weaponLogic';
import { falloffFactor, type WeaponDef } from '../weapons/weaponDefs';
import { relicInfo } from '../weapons/relicDefs';
import type { RelicId } from '../weapons/weaponDefs';
import { buildShotMesh } from '../weapons/shotModels';
import { buildEcho, RelicCast } from './relicCast';
import type { Deed } from '../abilities/abilityDefs';
import type { AudioSystem, EntityVoiceKind } from '../systems/audio';

export interface Host {
  fx: THREE.Object3D;
  toRender: (x: number, z: number) => [number, number];
  world: WorldQuery;
  /** Distance to the first world surface along a ray, or null. */
  rayWorld: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) => number | null;
  player: PlayerController;
  audio: AudioSystem;
  /** Entities may not step here (near return doorways). */
  isSafe: (x: number, z: number) => boolean;
  /** How far away new entities appear [min, max] (closed levels such as the island are small). */
  spawnRange: () => [number, number];
  /** Ground at this height is hazardous (under the lava line): entities keep out. */
  isHazard: (groundY: number) => boolean;
  /** `from`: where it comes from, seen from you (null: from above). `ball`: hands over what flew, to be thrown back. True: met by a perfect guard. */
  onPlayerHit: (kind: EntityKind, damage: number, from: Side, name?: string) => boolean;
  /** The player was thrown by their own rocket's blast (no fall damage until they land). */
  onSelfBlast: () => void;
  /** Hit by a ranged attack (bullet, lightning): damage without the jump scare. */
  onRangedHit: (kind: EntityKind, damage: number, from: Side, ball?: Ball) => boolean;
  catches: (from: Side) => boolean;
  /** A mid-boss strikes: did it get through? It slows you, or blinds you, for `t` seconds. */
  onMidHit: (damage: number, from: Side, name: string, ball?: Ball) => 'full' | 'met' | null;
  onSlow: (t: number) => void;
  onInk: (t: number) => void;
  onSeen: (kind: EntityKind, name?: string, genome?: ChimeraGenome, boss?: BossId, mid?: MidId) => void;
  onKilled: (kind: EntityKind, at: { x: number; y: number; z: number }, name?: string, genome?: ChimeraGenome, boss?: BossId, mid?: MidId) => void;
  onHit: (head: boolean, kill: boolean) => void;
  /** A weapon that drinks: health for you. */
  onLeech: (hp: number) => void;
  /** Something was seen doing what you could learn from. */
  onDeed: (deed: Deed, kind: EntityKind) => void;
  onBossMove: (boss: BossId, move: string) => void;
}

interface Entity {
  kind: EntityKind;
  brain: BrainState;
  body: PlayerController;
  mesh: THREE.Group;
  phase: number;
  flash: number;
  seen: boolean;
  voiceT: number;
  stuck: number;
  /** It can see you. */
  los?: boolean;
  /** A practice target: its rail, and how long it has been down. */
  rail?: { x: number; z: number; slide: number; speed: number; yaw: number; down: number; t: number };
  detour: number;
  detourT: number;
  /** Footstep counter (giant). */
  lastStep: number;
  /** Consecutive detours (longer each time, same side) and time moving freely. */
  tries: number;
  freeT: number;
  /** Side-to-side weave while approaching (phase and rate). */
  weave: number;
  weaveF: number;
  /** Namahage: the direction the blade will come down (locked when it is raised). */
  slashYaw?: number;
  /** Namahage's dash cut: its locked line (start, end, height) and progress (-1 = still winding up). */
  dash?: { x0: number; z0: number; x1: number; z1: number; y: number; t: number; hit: boolean; yaw: number };
  /** Animation timers: giant's throw, witch's raised staff. */
  actT?: number;
  /** Hound: time until it may leap aside again. */
  hopT?: number;
  /** Random entities: the genome. */
  genome?: ChimeraGenome;
  /** The boss's technique you last saw begin. */
  sawMove?: string | null;
  /** A boss's health a frame ago, to tell when it is struck. */
  hpWas?: number;
  /** Bosses: their own fight logic (bossSystem.ts). */
  boss?: Boss;
  /** Mid-bosses (midSystem.ts). */
  mid?: Mid;
  /** Slowed by a cold weapon: seconds left. */
  chillT?: number;
  /** Burning (or poisoned): damage per second, seconds left, colour, time to the next spark. */
  burn?: { dps: number; t: number; color: number; tick: number; def: WeaponDef };
  /** Display name and full health (a random entity's own). */
  name: string;
  maxHp: number;
}

interface EnemyShot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  mesh: THREE.Object3D;
  damage: number;
  kind: EntityKind;
  by: Entity;
}

/** A lightning strike: a glowing ring on the ground, then the bolt. */
interface Strike {
  /** Colours of the ring and the bolt (a random entity's own; default: the witch's pale blue). */
  colors?: [number, number];
  snd?: ChimeraSound;
  x: number;
  y: number;
  z: number;
  t: number;
  /** Warning time, radius, damage; who cast it (player strikes never hurt the player). */
  warn: number;
  radius: number;
  damage: number;
  stun: number;
  owner: 'witch' | 'player';
  def: WeaponDef | null;
  ring: THREE.Mesh;
  bolt: THREE.Mesh | null;
}

/** Fanman's ball of wind: slow, straight, throws the player aside. */
interface Wind {
  x: number;
  y: number;
  z: number;
  vx: number;
  vz: number;
  life: number;
  mesh: THREE.Group;
  /** Who blew it (damage, knockback); a witch's gust does not chase chest height. */
  kind: 'fanman' | 'witch';
  damage?: number;
  by: Entity;
  /** Spark colour when it bursts (a random entity's own). */
  color?: number;
  snd?: ChimeraSound;
}

/** The giant's boulder: flies in an arc to a marked spot and crushes what is there. */
interface Boulder {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  tx: number;
  ty: number;
  tz: number;
  t: number;
  flight: number;
  mesh: THREE.Group;
  ring: THREE.Group;
  colors?: [number, number];
  snd?: ChimeraSound;
}

/** A thrown bomb: flies in an arc, lands, blinks, then explodes. */
interface Bomb {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  landed: boolean;
  fuse: number;
  life: number;
  mesh: THREE.Group;
  damage: number;
  /** Blink colours and explosion colours (a random entity's own). */
  colors?: [number, number];
  snd?: ChimeraSound;
}

/** Share of the damage that gets through a boss's body of gold. */
const GUARD = 0.15;
const BOMB_GRAVITY = 14;

/** Which sounds are a warning cue, an attack, an impact (random entities swap them for their own). */
const SOUND_CUE = new Set<EntityVoiceKind>(['aim', 'roar', 'hiss', 'zap', 'groan']);
/** How close to the dash line cuts: namahage's, or wider for big random entities. */
const dashWidth = (e: { genome?: ChimeraGenome }) => (e.genome ? NAMAHAGE_DASH.width * Math.max(0.8, e.genome.scale) : NAMAHAGE_DASH.width);
const SOUND_FIRE = new Set<EntityVoiceKind>(['shot', 'snipe', 'swish', 'whoosh', 'spaan']);
const SOUND_IMPACT = new Set<EntityVoiceKind>(['thunder', 'boom', 'stomp']);

/** Max upward speed from your own rocket: v^2 / 2g = 15^2 / 32 = about 7 m of height. */
export const ROCKET_JUMP_VY = 15;

/** An entity will not step down further than this (m). */
const LEDGE_DROP = 1.6;

/** Enemy bullet speed (m/s): fast, but you can see it and step aside. */
export const ENEMY_SHOT_SPEED = 55;

interface Projectile {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  def: WeaponDef;
  mesh: THREE.Object3D;
  travelled: number;
  /** Bodies it has gone through, bounces left, on its way back to your hand. */
  passed?: Set<Entity>;
  bounces?: number;
  back?: boolean;
  /** Blows struck so far, and seconds until the next (`WeaponDef.multi`). */
  struck?: number;
  wait?: number;
  /** One of the pieces a splitting shot bursts into. */
  piece?: boolean;
  /** Thrown back at whoever sent it: how its body is cleared away. */
  drop?: (mesh: THREE.Object3D) => void;
}

interface Spark {
  mesh: THREE.Mesh;
  t: number;
  life: number;
  size: number;
  x: number;
  y: number;
  z: number;
}

/** Hit volumes in entity space: forward offset f, height range, half-size, head flag. */
/**
 * Hit volumes in the entity's own frame (it faces -Z): `f` = offset backward
 * (negative = in front), height range, half-width `r` and half-depth `d`
 * (defaults to r). Boxes follow the model's rotation, so they hug the body:
 * a shot aimed at the head from close below is no longer caught by an
 * invisible slab in front of the chest.
 */
type HitBox = { f: number; y0: number; y1: number; r: number; d?: number; head: boolean };
const HUMAN = (h: number, w = 0.3): HitBox[] => [
  { f: 0, y0: 0, y1: h * 0.815, r: w, d: 0.19, head: false },
  { f: 0, y0: h * 0.815, y1: h, r: 0.17, head: true },
];
const HITBOXES: Record<EntityKind, HitBox[]> = {
  smiler: [
    { f: 0, y0: 1.15, y1: 1.95, r: 0.45, d: 0.45, head: false },
    { f: -0.35, y0: 1.6, y1: 1.95, r: 0.3, d: 0.2, head: true },
  ],
  hound: [
    { f: 0, y0: 0.05, y1: 1.0, r: 0.26, d: 0.68, head: false },
    { f: -0.78, y0: 0.82, y1: 1.18, r: 0.18, d: 0.25, head: true },
  ],
  duller: HUMAN(1.85),
  faceling: HUMAN(1.8),
  skinstealer: HUMAN(2.0, 0.26),
  bloater: [
    { f: 0, y0: 0.1, y1: 1.5, r: 0.6, d: 0.56, head: false },
    { f: 0, y0: 1.5, y1: 1.85, r: 0.2, head: true },
  ],
  giant: [
    { f: 0, y0: 0, y1: 3.1, r: 0.75, d: 0.38, head: false }, // legs
    { f: 0, y0: 3.1, y1: 5.35, r: 1.15, d: 0.48, head: false }, // torso and arms
    { f: 0, y0: 5.3, y1: 6.45, r: 0.58, d: 0.58, head: true },
  ],
  gunman: [
    { f: 0, y0: 0, y1: 1.5, r: 0.3, d: 0.2, head: false },
    { f: -0.45, y0: 1.2, y1: 1.5, r: 0.12, d: 0.45, head: false }, // outstretched arm
    { f: 0, y0: 1.5, y1: 1.9, r: 0.2, head: true },
  ],
  witch: [
    { f: 0, y0: 0, y1: 1.45, r: 0.4, d: 0.4, head: false },
    { f: 0, y0: 1.45, y1: 2.1, r: 0.17, head: true },
  ],
  bomber: [
    { f: 0, y0: 0, y1: 1.42, r: 0.38, d: 0.3, head: false },
    { f: 0.33, y0: 0.85, y1: 1.45, r: 0.3, d: 0.25, head: false }, // sack on the back
    { f: 0, y0: 1.42, y1: 1.76, r: 0.17, head: true },
  ],
  peeker: [
    { f: 0, y0: 0, y1: 1.45, r: 0.3, d: 0.2, head: false },
    { f: -0.3, y0: 1.45, y1: 1.8, r: 0.12, d: 0.5, head: true }, // the rifle that is its head
  ],
  spider: [
    { f: 0.15, y0: 0.15, y1: 0.95, r: 0.75, d: 0.65, head: false },
    { f: -0.75, y0: 0.3, y1: 0.8, r: 0.3, d: 0.25, head: true },
  ],
  namahage: [
    { f: 0, y0: 0, y1: 1.55, r: 0.42, d: 0.35, head: false }, // body in its straw cape
    { f: -0.05, y0: 1.55, y1: 2.05, r: 0.22, d: 0.2, head: true }, // the mask
  ],
  fanman: [
    { f: 0, y0: 0, y1: 1.45, r: 0.3, d: 0.2, head: false },
    { f: 0, y0: 1.45, y1: 2.05, r: 0.32, d: 0.15, head: true }, // the fan
  ],
  bug: HUMAN(1.8),
  bot: [
    { f: 0, y0: 0.2, y1: 1.47, r: 0.36, d: 0.16, head: false },
    { f: 0, y0: 1.47, y1: 1.82, r: 0.16, head: true },
  ],
  mid: HUMAN(1.8), // replaced by each mid-boss's own boxes (midDefs.ts)
  boss: HUMAN(1.8), // replaced by each boss's own boxes (bossDefs.ts)
  chimera: HUMAN(1.8), // replaced by each random entity's own boxes
};

/** Eye-level height used for line of sight. */
const CHEST: Partial<Record<EntityKind, number>> = { giant: 4.2, bloater: 1.0, hound: 0.8, spider: 0.6, peeker: 1.6 };

export interface RayHit {
  t: number;
  entity: Entity | null;
  head: boolean;
}

export class EntitySystem {
  readonly entities: Entity[] = [];
  readonly projectiles: Projectile[] = [];
  readonly shots: EnemyShot[] = [];
  readonly strikes: Strike[] = [];
  readonly bombs: Bomb[] = [];
  readonly winds: Wind[] = [];
  readonly boulders: Boulder[] = [];
  /** Developer combat lab: entities stand still and never attack. */
  aiStopped = false;
  private sparks: Spark[] = [];
  private prevPX = 0;
  private prevPZ = 0;
  private sparkGeo = new THREE.SphereGeometry(0.04, 6, 4);
  private shotGeo = new THREE.BoxGeometry(0.05, 0.05, 0.7);
  private ringGeo = new THREE.RingGeometry(0.86, 1, 40);
  private boltGeo = new THREE.CylinderGeometry(0.12, 0.25, 30, 6);

  /** Boss fights: their techniques and what those leave in the arena. */
  readonly bosses: BossSystem;
  readonly mids: MidSystem;
  /** Share of the damage you deal that comes back to you (a passive). */
  drink = 0;

  constructor(private host: Host) {
    this.bosses = new BossSystem({
      fx: host.fx,
      player: host.player,
      audio: host.audio,
      toRender: host.toRender,
      rayWorld: host.rayWorld,
      round: () => host.world.round?.() ?? 40,
      hurt: (dmg, from, ball) => host.onRangedHit('boss', dmg, from ?? null, ball),
      catches: (from) => host.catches(from),
      spark: (x, y, z, c, size, life) => this.spark(x, y, z, c, size, life),
    });
    this.mids = new MidSystem({
      fx: host.fx,
      player: host.player,
      audio: host.audio,
      world: host.world,
      toRender: host.toRender,
      rayWorld: host.rayWorld,
      isSafe: host.isSafe,
      hit: host.onMidHit,
      slow: host.onSlow,
      ink: host.onInk,
      own: (m, share) => {
        const e = this.entities.find((q) => q.mid === m);
        if (!e || e.brain.hp <= 0) return;
        if (share > 0) e.brain.hp = Math.min(e.maxHp, e.brain.hp + e.maxHp * share);
        else {
          e.brain.guard = 1;
          this.wound(e, -share * e.maxHp);
        }
      },
      spark: (x, y, z, c, size, life) => this.spark(x, y, z, c, size, life),
    });
  }

  /** Every way an entity can fall ends here (of a swarm only the last one counts). */
  private fell(e: Entity): void {
    const m = e.mid;
    if (m && this.entities.some((o) => o !== e && o.mid?.pack === m.pack && o.brain.hp > 0)) return;
    this.host.onKilled(e.kind, { x: e.body.x, y: e.body.y, z: e.body.z }, e.name, e.genome, e.boss?.id, m?.id);
  }

  spawnMid(id: MidId, x: number, y: number, z: number): void {
    const def = MIDS[id];
    const hp = id === 'flies' ? 1 : def.hp;
    for (const m of this.mids.create(id, x, y, z, () => new PlayerController())) {
      const brain = newBrain('mid');
      brain.hp = hp;
      this.entities.push({ kind: 'mid', mid: m, name: def.name, maxHp: hp, brain, body: m.body, mesh: m.mesh, phase: 0, flash: 0, seen: false, voiceT: 2, stuck: 0, detour: 0, detourT: 0, lastStep: 0, tries: 0, freeT: 0, weave: 0, weaveF: 1 });
    }
  }

  /** The mid-boss about: which, how much of its health is left (0..1), whether it is after you. Null: none. */
  get midNow(): { id: MidId; name: string; health: number; awake: boolean; leaving: boolean } | null {
    const all = this.entities.filter((e) => e.mid);
    const lead = all.find((e) => e.brain.hp > 0);
    if (!lead) return null;
    const { pack, id } = lead.mid!;
    const own = all.filter((e) => e.mid!.pack === pack && e.brain.hp > 0);
    return { id, name: lead.name, health: id === 'flies' ? own.length / SWARM : lead.brain.hp / lead.maxHp, awake: pack.awake, leaving: pack.leaving };
  }

  /** A mid-boss's frame. Returns false once it is gone. */
  private updateMid(e: Entity, m: Mid, dt: number): boolean {
    if (e.flash > 0) m.flash = Math.max(m.flash, e.flash);
    e.flash = 0;
    if (e.brain.stunT > 0) {
      if (e.brain.hp > 0) this.mids.daze(m, Math.min(1.5, e.brain.stunT * 0.5));
      e.brain.stunT = 0;
    }
    const alive = this.mids.update(m, e.brain.hp, dt, this.aiStopped || this.hidden > 0);
    e.brain.alpha = m.alpha;
    const p = this.host.player;
    // (The shy one can only be hurt from behind.)
    e.brain.guard = m.id === 'dashman' && !atBack(m.yaw, m.body.x, m.body.z, p.x, p.z) ? 0 : 1;
    if (!e.seen && m.alpha > 0.6 && m.pack.awake) {
      e.seen = true;
      if (!m.n) this.host.onSeen('mid', e.name, undefined, undefined, m.id);
    }
    return alive;
  }

  get active(): number {
    return this.entities.length;
  }

  clear(): void {
    for (const e of this.entities) disposeEntityMesh(e.mesh);
    this.entities.length = 0;
    this.bosses.clear();
    this.mids.clear();
    for (const c of this.casts) this.keepEcho(c.echo.id, c.end());
    this.casts.length = 0;
    for (const p of this.projectiles) p.mesh.removeFromParent();
    this.projectiles.length = 0;
    for (const s of this.sparks) s.mesh.removeFromParent();
    this.sparks.length = 0;
    for (const s of this.shots) s.mesh.removeFromParent();
    this.shots.length = 0;
    for (const s of this.strikes) {
      s.ring.removeFromParent();
      s.bolt?.removeFromParent();
    }
    this.strikes.length = 0;
    for (const bm of this.bombs) bm.mesh.removeFromParent();
    this.bombs.length = 0;
    for (const w of this.winds) disposeEntityMesh(w.mesh);
    this.winds.length = 0;
    for (const r of this.boulders) {
      disposeEntityMesh(r.mesh);
      disposeEntityMesh(r.ring);
    }
    this.boulders.length = 0;
    for (const f of this.flashes) disposeEntityMesh(f.obj as THREE.Group);
    this.flashes.length = 0;
    if (this.aimRing) this.aimRing.visible = false;
    for (const mesh of this.lasers.values()) {
      (mesh.material as THREE.Material).dispose();
      mesh.removeFromParent();
    }
    this.lasers.clear();
  }

  // ------------------------------------------------------------------ spawn --

  /** Find a spawn point 30-55 m away, on ground at the player's level, out of sight. */
  /** `near`: closer by and even in plain sight (the harmless Bug, where there is no hidden spot). */
  trySpawn(kind: EntityKind, rng: () => number, genome?: ChimeraGenome, near = false): boolean {
    const p = this.host.player;
    const fx = p.dirX;
    const fz = p.dirZ;
    for (let k = 0; k < 40; k++) {
      // Prefer behind and to the sides.
      const a = Math.atan2(-fz, -fx) + (rng() - 0.5) * Math.PI * (k < 20 && !near ? 1.2 : 2);
      const [d0, d1] = near ? [3, 18] : this.host.spawnRange();
      const d = d0 + rng() * (d1 - d0);
      const x = p.x + Math.cos(a) * d;
      const z = p.z + Math.sin(a) * d;
      const round = this.host.world.round?.();
      if (round && Math.hypot(x, z) > round - 1) continue; // outside a round arena
      const floors = this.host.world.floors(x, z);
      const boxes = this.host.world.boxes(x, z);
      const terr = this.host.world.terrain?.(x, z) ?? null;
      if (!floors.length && terr === null && !boxes.length) continue; // not loaded
      let g = groundHeight(x, z, 0.3, p.y + 2.5, floors, boxes);
      if (terr !== null && terr <= p.y + 2.5 && terr > g) g = terr;
      if (!Number.isFinite(g) || Math.abs(g - p.y) > 3) continue;
      const top = kind === 'giant' ? 7 : genome ? Math.max(1.9, genome.height + 0.2) : 1.9;
      const pad = kind === 'giant' ? 1.3 : genome ? Math.max(0.5, genome.width + 0.3) : 0.5;
      if (boxes.some((b) => b.maxY > g + 0.3 && b.minY < g + top && x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad)) continue;
      if (this.host.isSafe(x, z)) continue;
      if (this.host.isHazard(g)) continue;
      // Reachable: walking straight there never crosses a gap, a hazard or an
      // invisible barrier (no spawning out at sea beyond the island's current).
      if (!this.reachable(p.x, p.y, p.z, x, g, z)) continue;
      // Out of sight: behind the player or hidden by a wall.
      const dx = x - p.x;
      const dz = z - p.z;
      const dl = Math.hypot(dx, dz);
      const inFront = (dx * fx + dz * fz) / dl > 0.25;
      if (inFront && !near) {
        const ey = p.y + p.eye;
        const hit = this.host.rayWorld(p.x, ey, p.z, dx / dl, (g + 1.2 - ey) / dl, dz / dl, dl);
        if (hit === null || hit > dl - 1) continue;
      }
      this.spawnAt(kind, x, g, z, genome);
      return true;
    }
    return false;
  }

  spawnAt(kind: EntityKind, x: number, y: number, z: number, genome?: ChimeraGenome): void {
    const body = new PlayerController();
    body.x = x;
    body.y = y;
    body.z = z;
    const mesh = genome ? buildChimeraMesh(genome) : buildEntityMesh(kind);
    setEntityAlpha(mesh, 0);
    this.host.fx.add(mesh);
    this.entities.push({ kind, genome, name: genome?.name ?? ENTITIES[kind].name, maxHp: genome?.hp ?? ENTITIES[kind].hp, brain: newBrain(kind, genome), body, mesh, phase: 0, flash: 0, seen: false, voiceT: 2, stuck: 0, detour: 0, detourT: 0, lastStep: 0, tries: 0, freeT: 0, weave: Math.random() * 6.28, weaveF: 1.4 + Math.random() * 0.9 });
  }

  /** A practice target that slides `slide` metres either way along z, facing `yaw`. */
  spawnBot(x: number, y: number, z: number, slide: number, speed: number, yaw: number): void {
    this.spawnAt('bot', x, y, z);
    const e = this.entities[this.entities.length - 1];
    e.rail = { x, z, slide, speed, yaw, down: 0, t: Math.random() * 10 };
    e.seen = true;
    e.brain.alpha = 1;
    setEntityAlpha(e.mesh, 1);
  }

  private updateBot(e: Entity, dt: number): void {
    const r = e.rail!;
    const b = e.body;
    const dummy = e.mesh.getObjectByName('dummy');
    if (e.brain.hp <= 0) {
      // Falls flat, lies a moment, stands up again.
      r.down += dt;
      if (r.down > 2) {
        r.down = 0;
        e.brain = newBrain('bot');
        e.brain.alpha = 1;
      }
    } else r.t += dt;
    b.x = r.x;
    b.z = r.z + (r.slide ? Math.sin((r.t * r.speed) / r.slide) * r.slide : 0);
    b.kx = b.kz = 0;
    e.mesh.rotation.y = b.yaw = r.yaw;
    const [rx, rz] = this.host.toRender(b.x, b.z);
    e.mesh.position.set(rx, b.y, rz);
    e.flash = Math.max(0, e.flash - dt * 5);
    if (dummy) dummy.rotation.x = e.brain.hp <= 0 ? 1.5 * Math.min(1, r.down * 5) * (r.down > 1.7 ? (2 - r.down) / 0.3 : 1) : e.flash * 0.12;
  }

  /** Has anything noticed the player (it is after them, near and in sight - or a boss is here)? */
  get noticed(): boolean {
    const p = this.host.player;
    return this.entities.some((e) => {
      if (e.kind === 'bot' || e.kind === 'bug' || e.brain.hp <= 0) return false;
      if (e.boss) return true;
      if (e.mid) return e.mid.pack.awake && !e.mid.pack.leaving;
      const d = Math.hypot(e.body.x - p.x, e.body.z - p.z);
      return !['idle', 'stalk', 'fade', 'flee'].includes(e.brain.mode) && (d < 14 || (d < 60 && !!e.los));
    });
  }

  /** `health` = share of its health it starts with (its phase follows). */
  spawnBoss(id: BossId, x: number, z: number, health = 1): void {
    const body = new PlayerController();
    const boss = this.bosses.create(id, x, z);
    body.x = x;
    body.z = z;
    const def = bossDef(id);
    const brain = newBrain('boss');
    brain.hp = def.hp * health;
    boss.phase = phaseOf(health, def.pace?.at);
    this.entities.push({ kind: 'boss', boss, name: def.name, maxHp: def.hp, brain, body, mesh: boss.mesh, phase: 0, flash: 0, seen: false, voiceT: 2, stuck: 0, detour: 0, detourT: 0, lastStep: 0, tries: 0, freeT: 0, weave: 0, weaveF: 1 });
  }

  /** Distance on the ground from a point to an entity (a boss: to the nearest part of its body). */
  private gap(e: Entity, x: number, z: number): number {
    if (!e.boss) return Math.hypot(e.body.x - x, e.body.z - z);
    const { def, yaw } = e.boss;
    const dx = x - e.body.x;
    const dz = z - e.body.z;
    const back = Math.sin(yaw) * dx + Math.cos(yaw) * dz;
    const side = Math.cos(yaw) * dx - Math.sin(yaw) * dz;
    return Math.min(...def.hitboxes.map((h) => Math.max(0, Math.hypot(Math.max(0, Math.abs(back - h.f * def.scale) - (h.d ?? h.r) * def.scale), Math.max(0, Math.abs(side) - h.r * def.scale)))));
  }

  /** A boss's frame. Returns false once it is gone. */
  private updateBossEntity(e: Entity, b: Boss, dt: number): boolean {
    b.flash = Math.max(b.flash, e.flash);
    e.flash = 0;
    if (e.brain.hp < (e.hpWas ?? e.brain.hp)) b.struck = (b.struck ?? 0) + 1;
    e.hpWas = e.brain.hp;
    const alive = this.bosses.update(b, Math.max(0, e.brain.hp / e.maxHp), dt, this.aiStopped);
    e.body.x = b.x;
    e.body.y = b.y;
    e.body.z = b.z;
    e.body.yaw = b.yaw;
    e.body.kx = e.body.kz = 0; // blasts do not move it
    e.brain.alpha = b.alpha;
    e.brain.guard = b.guard > 0 ? GUARD : 1;
    if (b.move !== e.sawMove) {
      e.sawMove = b.move;
      const p = this.host.player;
      const l = Math.hypot(b.x - p.x, b.z - p.z) || 1;
      if (b.move && ((b.x - p.x) * p.dirX + (b.z - p.z) * p.dirZ) / l > 0.4) this.host.onBossMove(b.id, b.move);
    }
    if (!e.seen && b.alpha > 0.6) {
      e.seen = true;
      this.host.onSeen('boss', e.name, undefined, b.id);
    }
    return alive;
  }

  // ---------------------------------------------------------------- update --

  update(dt: number): void {
    const step = dt;
    this.hidden = Math.max(0, this.hidden - dt);
    const p = this.host.player;
    const vx = dt > 0 ? (p.x - this.prevPX) / dt : 0;
    const vz = dt > 0 ? (p.z - this.prevPZ) / dt : 0;
    this.prevPX = p.x;
    this.prevPZ = p.z;
    const ey = p.y + p.eye;
    const cp = Math.cos(p.pitch);
    const lx = -Math.sin(p.yaw) * cp;
    const ly = Math.sin(p.pitch);
    const lz = -Math.cos(p.yaw) * cp;
    const running = p.speed > 4.2;
    const crouching = p.eye < 1.3;

    for (let i = this.entities.length - 1; i >= 0; i--) {
      const e = this.entities[i];
      if (e.burn) this.burning(e, step);
      // The cold: time runs slower for it (bosses feel it less).
      const dt = e.chillT && e.chillT > 0 ? step * (e.boss ? 0.8 : e.mid ? 0.65 : 0.45) : step;
      if (e.chillT) e.chillT = Math.max(0, e.chillT - step);
      if (e.boss) {
        if (!this.updateBossEntity(e, e.boss, dt)) {
          disposeEntityMesh(e.mesh);
          this.entities.splice(i, 1);
        }
        continue;
      }
      if (e.mid) {
        if (!this.updateMid(e, e.mid, dt)) {
          disposeEntityMesh(e.mesh);
          this.entities.splice(i, 1);
        }
        continue;
      }
      if (e.kind === 'bot') {
        this.updateBot(e, dt);
        continue;
      }
      const b = e.body;
      const dx = p.x - b.x;
      const dz = p.z - b.z;
      const dist = Math.hypot(dx, dz) || 0.001;
      // Perception
      const chestY = b.y + (e.genome?.chest ?? CHEST[e.kind] ?? 1.3);
      const tx = b.x - p.x;
      const ty = chestY - ey;
      const tz = b.z - p.z;
      const tl = Math.hypot(tx, ty, tz) || 1;
      const wall = this.host.rayWorld(p.x, ey, p.z, tx / tl, ty / tl, tz / tl, tl);
      const los = wall === null || wall > tl - 0.4;
      e.los = los;
      const facing = (tx * lx + ty * ly + tz * lz) / tl;
      const watched = los && facing > (e.kind === 'smiler' ? 0.94 : 0.965) && dist < 70;
      const retreat = (vx * -dx + vz * -dz) / dist; // moving away from it
      if (watched && !e.seen && e.brain.alpha > 0.5 && dist < 40) {
        e.seen = true;
        this.host.onSeen(e.kind, e.name, e.genome);
      }
      const stop = (this.aiStopped || this.hidden > 0) && e.brain.hp > 0;
      const prevMode = e.brain.mode;
      const d = stop
        ? { speed: 0, gone: false }
        : think(e.brain, { dist, watched, los, playerRunning: running, playerCrouching: crouching, playerRetreat: retreat }, dt);
      if (stop) e.brain.alpha = Math.min(1, e.brain.alpha + dt);
      if (los && facing > 0.5 && dist < 45 && e.brain.alpha > 0.5) {
        const deed: Deed | null = d.explode ? 'explode' : d.stomp ? 'stomp' : d.fire ? 'fire' : d.cast ? 'cast' : d.toss ? 'toss' : d.snipe ? 'snipe' : d.dash ? 'dash' : d.slash ? 'slash' : d.blow ? 'blow' : d.hurl ? 'hurl' : d.gust ? 'gust' : e.brain.mode === 'chase' && prevMode !== 'chase' ? 'chase' : null;
        if (deed) this.host.onDeed(deed, e.kind);
      }
      if (d.explode) {
        const g0 = e.genome;
        this.explode(b.x, b.y, b.z, g0 ? BLOATER.radius * Math.max(0.7, g0.scale) : BLOATER.radius, g0 ? g0.damage : ENTITIES.bloater.damage, BLAST_KNOCK, e.kind, e);
        disposeEntityMesh(e.mesh);
        this.entities.splice(i, 1);
        continue;
      }
      if (d.stomp) this.stomp(e, dist);
      if (d.fire) this.enemyFire(e, dist);
      if (d.cast) this.cast(e, dist);
      if (d.toss) this.toss(e, dist);
      if (e.kind === 'peeker' || e.genome?.attack === 'snipe') this.aimLaser(e, d.aim, d.snipe === true, dist);
      if (d.slash) this.slash(e, dist);
      if ((e.kind === 'namahage' || e.genome?.attack === 'slash') && e.brain.mode === 'dash' && prevMode !== 'dash') this.dashWindup(e, dist);
      if (d.dash && e.dash) {
        e.dash.t = 0;
        this.say(e.genome?.sound, 'spaan', this.panTo(b.x, b.z), dist);
      }
      if (d.blow) this.blow(e, dist);
      if (d.hurl) this.hurl(e, dist);
      if (d.gust) this.gust(e, dist);
      if ((e.kind === 'namahage' || e.genome?.attack === 'slash') && e.brain.mode === 'attack' && prevMode !== 'attack') {
        this.say(e.genome?.sound, 'roar', this.panTo(b.x, b.z), dist);
        e.slashYaw = Math.atan2(-(p.x - b.x), -(p.z - b.z));
        this.slashWarning(e);
      }
      if (e.brain.mode !== prevMode) {
        if ((e.kind === 'bloater' || e.genome) && e.brain.mode === 'fuse') this.say(e.genome?.sound, 'hiss', this.panTo(b.x, b.z), dist);
        if (e.genome?.attack === 'stomp' && e.brain.mode === 'attack') this.say(e.genome?.sound, 'groan', this.panTo(b.x, b.z), dist);
        if (e.kind === 'giant' && e.brain.mode === 'attack') this.say(e.genome?.sound, 'groan', this.panTo(b.x, b.z), dist);
      }
      if (d.gone || dist > 110) {
        disposeEntityMesh(e.mesh);
        this.entities.splice(i, 1);
        continue;
      }
      // Movement toward (or away from) the player, with a simple detour when stuck.
      const face = Math.atan2(-dx, -dz); // face the player (forward = (-sin, -cos))
      let yaw = face;
      if (e.detourT > 0) {
        e.detourT -= dt;
        yaw += e.detour;
      } else if (e.kind !== 'giant' && (e.genome?.scale ?? 1) < 2 && d.speed > 0 && dist > 3) {
        // Weave from side to side while closing in, as if dodging bullets.
        e.weave += dt * e.weaveF;
        yaw += Math.sin(e.weave) * 1.0 * Math.min(1, (dist - 3) / 4);
      }
      // Hound: when you aim at it (or now and then while weaving in), it leaps aside.
      let hopSide = 0;
      if ((e.kind === 'hound' || e.genome?.move === 'hopper') && !stop && (e.brain.mode === 'chase' || e.brain.mode === 'stalk') && b.grounded && dist > 3.5) {
        e.hopT = (e.hopT ?? 0.6) - dt;
        if (e.hopT <= 0 && (watched || (e.brain.mode === 'chase' && Math.random() < dt * 0.6))) {
          e.hopT = 1.1 + Math.random() * 0.8;
          hopSide = Math.sin(e.weave) >= 0 ? -1 : 1;
          // Only where it lands on ground at about the same height.
          const rxs = Math.cos(b.yaw);
          const rzs = -Math.sin(b.yaw);
          const lx = b.x + rxs * hopSide * 3;
          const lz = b.z + rzs * hopSide * 3;
          const g = this.groundAt(lx, lz, b.y + 1);
          if (Math.abs(g - b.y) < 1 && !this.host.isHazard(g)) {
            b.vy = 6.2;
            b.grounded = false;
            b.knock(rxs * hopSide, rzs * hopSide, 6.5, 0);
            if (los && facing > 0.5) this.host.onDeed('hop', e.kind);
            e.weave += Math.PI; // swing the other way afterwards
          } else hopSide = 0;
        }
      }
      // Never walk through the player: hold just short of contact range.
      const fwd = d.speed > 0 && dist < (e.kind === 'giant' ? 2 : e.genome ? Math.max(0.85, e.genome.width + 0.5) : 0.85) ? 0 : d.speed;
      const side = d.strafe ?? 0;
      const speed = Math.hypot(fwd, side);
      const ox = b.x;
      const oz = b.z;
      b.yaw = yaw;
      if (speed > 0.01) {
        const oy = b.y;
        const wasGrounded = b.grounded;
        b.step(dt, { forward: fwd / speed, strafe: side / speed, sprint: false, crouch: false, jump: false, speed }, this.host.world);
        if (this.host.isSafe(b.x, b.z)) {
          b.x = ox;
          b.z = oz;
        }
        // Never walk off a ledge: if the ground just ahead drops away (a gap, the
        // edge of a sky road, a lava sea), stay put and look for another way.
        let ledge = false;
        if (wasGrounded && (b.x !== ox || b.z !== oz)) {
          const mvx = b.x - ox;
          const mvz = b.z - oz;
          const ml = Math.hypot(mvx, mvz) || 1;
          const g = this.groundAt(b.x + (mvx / ml) * 0.45, b.z + (mvz / ml) * 0.45, oy + 0.6);
          if (g < oy - LEDGE_DROP || this.host.isHazard(g)) {
            b.x = ox;
            b.z = oz;
            b.y = oy;
            b.vy = 0;
            b.grounded = true;
            ledge = true;
          }
        }
        const moved = Math.hypot(b.x - ox, b.z - oz);
        if (moved < speed * dt * 0.3) {
          e.stuck += dt;
          e.freeT = 0;
        } else {
          e.stuck = Math.max(0, e.stuck - dt);
          e.freeT += dt;
          if (e.freeT > 2.5) e.tries = 0;
        }
        if (e.stuck > 0.3 && e.detourT <= 0) {
          // Go around: keep to the same side and walk further each time it is still blocked.
          const side = e.tries > 0 ? Math.sign(e.detour) : Math.random() < 0.5 ? -1 : 1;
          e.detour = side * (1.1 + Math.random() * 0.4);
          e.detourT = Math.min(3.5, 0.8 + 0.7 * e.tries);
          e.tries++;
          e.stuck = 0;
          if (b.grounded && !ledge) b.vy = 6; // hop over low obstacles (never at a ledge)
        }
        e.phase += moved * (e.kind === 'giant' ? 1.1 : 3);
        if (e.kind === 'giant' && Math.floor(e.phase / Math.PI) !== e.lastStep) {
          e.lastStep = Math.floor(e.phase / Math.PI);
          this.say(e.genome?.sound, 'stomp', this.panTo(b.x, b.z), dist);
        }
      } else b.step(dt, { forward: 0, strafe: 0, sprint: false, crouch: false, jump: false }, this.host.world);
      if (e.dash && e.dash.t >= 0) this.dashMove(e, dt);
      else if (e.dash && e.brain.mode !== 'dash') e.dash = undefined;
      if (b.y < p.y - 30) {
        // fell out of the world
        disposeEntityMesh(e.mesh);
        this.entities.splice(i, 1);
        continue;
      }
      // Contact attack, then it leaves (SPEC: escapable encounters).
      const vertical = Math.abs(b.y - p.y) < 1.6;
      const contact = e.genome ? e.genome.attack === 'contact' : e.kind !== 'bloater' && e.kind !== 'giant' && e.kind !== 'gunman' && e.kind !== 'witch' && e.kind !== 'bomber' && e.kind !== 'peeker' && e.kind !== 'fanman' && e.kind !== 'namahage' && e.kind !== 'bug';
      const reachC = e.genome ? chimeraReach(e.genome) : 1.15;
      if (!stop && contact && dist < reachC && vertical && e.brain.alpha > 0.35 && e.brain.mode !== 'fade' && e.brain.mode !== 'flee' && e.brain.mode !== 'frozen') {
        this.host.onPlayerHit(e.kind, e.genome?.damage ?? ENTITIES[e.kind].damage, [b.x - p.x, b.z - p.z], e.name);
        e.brain.mode = 'flee';
        e.brain.t = 0;
      }
      // Voices
      e.voiceT -= dt;
      if (e.voiceT <= 0 && e.brain.alpha > 0.3) {
        const pan = this.panTo(b.x, b.z);
        const kind = e.genome ? e.genome.voice : e.kind === 'fanman' ? 'whirr' : e.kind === 'namahage' ? 'stamp' : e.kind === 'spider' ? 'skitter' : e.kind === 'bug' ? 'glitch' : e.kind === 'hound' ? 'growl' : e.kind === 'smiler' ? 'giggle' : e.kind === 'skinstealer' ? 'help' : e.kind === 'duller' ? 'hum' : e.kind === 'giant' ? 'groan' : 'step';
        if (e.kind !== 'bloater') this.say(e.genome?.sound, kind, pan, dist);
        e.voiceT = e.brain.mode === 'chase' ? 1.6 + Math.random() : 4 + Math.random() * 5;
      }
      // Render
      const [rx, rz] = this.host.toRender(b.x, b.z);
      e.mesh.position.set(rx, b.y, rz);
      const facesYou = e.genome ? e.genome.move === 'range' || e.genome.attack === 'slash' : e.kind === 'gunman' || e.kind === 'witch' || e.kind === 'bomber' || e.kind === 'peeker' || e.kind === 'fanman' || e.kind === 'namahage';
      e.mesh.rotation.y = e.dash ? e.dash.yaw : facesYou ? (e.brain.mode === 'attack' && e.slashYaw !== undefined ? e.slashYaw : face) : yaw;
      e.flash = Math.max(0, e.flash - dt * 5);
      const base = e.genome?.scale ?? 1;
      if (e.kind === 'bloater' || e.genome?.attack === 'burst') {
        // Swells and flickers while the fuse burns.
        const k = e.brain.mode === 'fuse' ? Math.min(1, e.brain.t / BLOATER.fuse) : 0;
        e.mesh.scale.setScalar(base * (1 + 0.4 * k * k));
        if (k > 0 && Math.sin(e.brain.t * (8 + 30 * k)) > 0) e.flash = Math.max(e.flash, 0.8);
      }
      if (e.genome) this.chimeraEffects(e, dt, speed);
      if (e.kind === 'bug') {
        // Glitch: now and then it skips sideways or flickers out of place for a frame.
        // (Visual only: the body never moves through walls.)
        if (Math.random() < 0.06) e.mesh.position.z += (Math.random() - 0.5) * 0.8;
        e.mesh.scale.set(base, base * (Math.random() < 0.05 ? 0.6 + Math.random() * 0.8 : 1), base);
        if (Math.random() < 0.04) e.mesh.position.x += (Math.random() - 0.5) * 0.6;
      }
      if (e.kind === 'namahage' || e.genome?.attack === 'slash') {
        // Blade raised during the wind-up, swung down after.
        const arm = e.mesh.getObjectByName('armR');
        if (arm) {
          const up = e.brain.mode === 'attack' ? Math.min(1, e.brain.t / NAMAHAGE.windup) : 0;
          const after = e.brain.mode !== 'attack' && e.brain.watch > (e.genome?.cooldown ?? NAMAHAGE.recover) - 0.25 ? 1 : 0;
          arm.rotation.x = after ? 1.1 : 0.3 + 2.4 * up; // + = forward and up (overhead at ~2.7)
          arm.rotation.z = 0;
          if (e.dash) {
            // Dash cut: the blade held level out to the side, then swept across in the dash.
            const k = e.dash.t < 0 ? Math.min(1, e.brain.t / NAMAHAGE_DASH.windup) : 1;
            arm.rotation.x = 1.5 * k;
            arm.rotation.z = (e.dash.t < 0 ? -1.2 : 1.0) * k;
          }
        }
      }
      if (e.kind === 'fanman' || e.genome?.head === 'fan') {
        const blades = e.mesh.getObjectByName('blades');
        if (blades) blades.rotation.z += dt * (e.brain.cd > FANMAN.cooldown - 0.4 ? 40 : 14);
      }
      if (e.kind === 'giant') e.mesh.rotation.x = e.brain.mode === 'attack' ? -0.12 * Math.min(1, e.brain.t / GIANT.windup) : 0;
      setEntityAlpha(e.mesh, e.brain.alpha);
      animateEntity(e.mesh, e.kind, e.phase, speed, e.flash, dt);
      if (e.actT !== undefined && e.actT > 0) {
        e.actT -= dt;
        const k = Math.max(0, e.actT);
        if (e.kind === 'giant' || e.genome?.attack === 'boulder') {
          // Right arm swings from behind the head forward as it lets go.
          const arm = e.mesh.getObjectByName('armR');
          if (arm) arm.rotation.x = k > 0.45 ? -2.4 * ((0.9 - k) / 0.45) : -2.4 + 3.4 * ((0.45 - k) / 0.45);
        }
        if (e.kind === 'witch' || e.genome?.close === 'gust') {
          // Staff raised high over its head, the orb flaring.
          const st = e.mesh.getObjectByName('staff');
          const orb = e.mesh.getObjectByName('orb');
          const up = Math.min(1, k / 0.3);
          if (st) st.position.y = 0.95 + 0.55 * up;
          if (orb) {
            orb.position.y = 1.83 + 0.55 * up;
            orb.scale.setScalar(1 + 2.5 * up);
          }
        }
      }
      if (e.kind === 'hound') e.mesh.rotation.z = b.grounded ? 0 : Math.sin(e.weave) >= 0 ? 0.35 : -0.35;
    }
    // Lasers of peekers that are gone
    for (const [e, mesh] of this.lasers)
      if (!this.entities.includes(e)) {
        (mesh.material as THREE.Material).dispose();
        mesh.removeFromParent();
        this.lasers.delete(e);
      }
    this.bosses.updateHazards(dt);
    this.mids.updateHazards(dt);
    this.updateCasts(dt);
    this.updateProjectiles(dt);
    this.updateShots(dt);
    this.updateStrikes(dt);
    this.updateBombs(dt);
    this.updateWinds(dt);
    this.updateBoulders(dt);
    this.updateFlashes(dt);
    this.updateBeams(dt);
    this.updateFx(dt);
  }

  private panTo(x: number, z: number): number {
    const p = this.host.player;
    const dx = x - p.x;
    const dz = z - p.z;
    const right = { x: Math.cos(p.yaw), z: -Math.sin(p.yaw) };
    return (dx * right.x + dz * right.z) / (Math.hypot(dx, dz) || 1);
  }

  // --------------------------------------------------------------- hitting --

  /** Nearest entity hit along a ray within max, or null. */
  rayEntities(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip?: Set<Entity>, pad = 0): RayHit | null {
    let best: RayHit | null = null;
    for (const e of this.entities) {
      if (e.brain.mode === 'flee' && e.brain.hp <= 0) continue;
      if (skip?.has(e)) continue;
      if (e.boss && (e.boss.ghost < 0.5 || e.boss.dodge > 0)) continue; // behind its veil, or slipping aside
      if (e.mid && e.mid.sunk > 1.2) continue; // under the floor
      const b = e.body;
      // (In the middle of a leap it is that much higher.)
      const by = b.y + (e.mid ? Math.max(0, -e.mid.sunk) : 0);
      // Into the model's frame: x = its right, z = its back (it faces -z).
      const yaw = e.mesh.rotation.y;
      const c = Math.cos(yaw);
      const sn = Math.sin(yaw);
      const rx = ox - b.x;
      const rz = oz - b.z;
      const lox = rx * c - rz * sn;
      const loz = rx * sn + rz * c;
      const ldx = dx * c - dz * sn;
      const ldz = dx * sn + dz * c;
      // Swelling (bloaters) scales the boxes; a random entity's boxes are already at its size.
      const base = e.genome?.scale ?? 1;
      const k = e.mesh.scale.x / base;
      const ky = (e.mesh.scale.y || base) / base;
      for (const hb of e.boss ? e.boss.def.hitboxes : e.mid ? e.mid.def.hitboxes : e.genome ? e.genome.hitboxes : HITBOXES[e.kind]) {
        const d = (hb.d ?? hb.r) * k;
        const box: WBox = { minX: -hb.r * k - pad, maxX: hb.r * k + pad, minY: by + hb.y0 * ky - pad, maxY: by + hb.y1 * ky + pad, minZ: hb.f * k - d - pad, maxZ: hb.f * k + d + pad };
        const h = rayBox(lox, oy, loz, ldx, dy, ldz, box, max);
        if (h && (!best || h.t < best.t - 1e-4 || (Math.abs(h.t - best.t) < 0.05 && hb.head))) best = { t: h.t, entity: e, head: hb.head };
      }
    }
    return best;
  }

  /** Nearest hit: entity or world. */
  castRay(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number, skip?: Set<Entity>, pad = 0): RayHit | null {
    const w = this.host.rayWorld(ox, oy, oz, dx, dy, dz, max);
    const e = this.rayEntities(ox, oy, oz, dx, dy, dz, w ?? max, skip, pad);
    if (e) return e;
    return w === null ? null : { t: w, entity: null, head: false };
  }

  damage(e: Entity, def: WeaponDef, dmg: number, head: boolean, at: [number, number, number]): void {
    // (Off a body of gold it glances.)
    if (e.boss && e.boss.guard > 0) this.spark(at[0], at[1], at[2], 0xffe08a, 5);
    this.hidden = 0; // you give yourself away
    if (e.brain.guard === 0) {
      // (It turns everything aside from the front.)
      this.spark(at[0], at[1], at[2], 0xd8e8f0, 3);
      this.host.audio.impact(false, this.panTo(at[0], at[2]), Math.hypot(at[0] - this.host.player.x, at[2] - this.host.player.z));
      return;
    }
    const total = dmg * (head ? def.headMultiplier : 1) * this.might;
    const dead = hurt(e.brain, total);
    e.flash = 1;
    this.host.audio.impact(true, this.panTo(at[0], at[2]), Math.hypot(at[0] - this.host.player.x, at[2] - this.host.player.z));
    this.host.onHit(head, dead);
    if (dead) this.fell(e);
    this.spark(at[0], at[1], at[2], e.kind === 'bot' ? 0xffd890 : 0xa01010);
    this.perks(e, def, total, at);
  }

  // ------------------------------------------------ what random weapons add --

  /** Everything a hit does besides its damage (`dmg` = what it did). */
  private perks(e: Entity, def: WeaponDef, dmg: number, at: [number, number, number], chain = true): void {
    const p = this.host.player;
    const alive = e.brain.hp > 0;
    const drink = (def.leech ?? 0) + (e.kind === 'bot' ? 0 : this.drink);
    if (drink) this.host.onLeech(dmg * drink);
    if (def.push && alive && !e.boss && !e.mid && e.kind !== 'giant') e.body.knock(e.body.x - p.x || 0.01, e.body.z - p.z, def.push * Math.min(1, dmg / 40), 1.5);
    if (def.chill && alive) e.chillT = Math.max(e.chillT ?? 0, def.chill);
    if (def.burn && alive) {
      // Fresh hits add up: what is left of the old fire and the new one, over the full time again.
      const left = e.burn ? e.burn.dps * e.burn.t : 0;
      e.burn = { dps: (left + dmg * def.burn.share) / def.burn.time, t: def.burn.time, color: def.fx?.color ?? 0xff8030, tick: 0, def };
    }
    if (def.chain && chain) {
      const seen = new Set([e]);
      let from = at;
      for (let n = 0; n < def.chain.n; n++) {
        let next: Entity | null = null;
        let best = def.chain.range;
        for (const o of this.entities) {
          if (seen.has(o) || o.brain.hp <= 0 || Math.abs(o.body.y - e.body.y) > 5) continue;
          const d = this.gap(o, from[0], from[2]);
          if (d < best) (best = d), (next = o);
        }
        if (!next) break;
        seen.add(next);
        const to: [number, number, number] = [next.body.x, next.body.y + 1.1, next.body.z];
        const [rx, rz] = this.host.toRender(from[0], from[2]);
        this.beam(new THREE.Vector3(rx, from[1], rz), to, def.fx?.color ?? 0xfff0a0);
        const d = dmg * def.chain.share;
        this.wound(next, d);
        this.perks(next, def, d, to, false);
        from = to;
      }
    }
  }

  /** Damage without a shot: fire, a leap of lightning, a relic. */
  private wound(e: Entity, dmg: number, quiet = false): void {
    if (e.brain.hp <= 0 || e.brain.guard === 0) return;
    const dead = hurt(e.brain, dmg);
    if (!quiet) this.hidden = 0;
    e.flash = Math.max(e.flash, quiet ? 0.35 : 1);
    if (!quiet || dead) this.host.onHit(false, dead);
    if (dead) this.fell(e);
  }

  private burning(e: Entity, dt: number): void {
    const f = e.burn!;
    f.t -= dt;
    f.tick -= dt;
    if (f.t <= 0 || e.brain.hp <= 0) {
      e.burn = undefined;
      return;
    }
    if (f.tick > 0) return;
    // (In steps, so that the brain is not told of a new wound every frame.)
    f.tick = 0.25;
    const was = e.brain.hp;
    this.wound(e, f.dps * 0.25, true);
    // (An old fire still smouldering is not a new blow.)
    if (e.hpWas !== undefined) e.hpWas -= was - e.brain.hp;
    const w = e.boss ? e.boss.def.body : 0.4;
    this.spark(e.body.x + (Math.random() - 0.5) * w * 2, e.body.y + 0.4 + Math.random() * (e.boss ? 3.5 : 1.3), e.body.z + (Math.random() - 0.5) * w * 2, f.color, 3, 0.4);
  }

  /** Every living enemy that a weapon can touch now. */
  private foes(): Entity[] {
    return this.entities.filter((e) => e.brain.hp > 0 && e.brain.alpha > 0.3 && !(e.boss && (e.boss.ghost < 0.5 || e.boss.dodge > 0 || e.boss.dying >= 0)) && !(e.mid && e.mid.sunk > 1.2));
  }

  /** Half-width of its body, and its height. */
  private bulk(e: Entity): { r: number; h: number } {
    if (e.boss) return { r: e.boss.def.body * 0.7, h: Math.max(...e.boss.def.hitboxes.map((h) => h.y1)) };
    const boxes = e.genome?.hitboxes ?? e.mid?.def.hitboxes ?? HITBOXES[e.kind];
    return { r: Math.max(0, Math.max(...boxes.map((h) => h.r)) - 0.3), h: Math.max(...boxes.map((h) => h.y1)) };
  }

  /** The enemy nearest to where you aim (within about 35 degrees, in sight), or null. */
  private aimed(o: [number, number, number], d: [number, number, number], max: number, cone = 0.8): Entity | null {
    let best: Entity | null = null;
    let score = cone;
    for (const e of this.foes()) {
      const [dx, dy, dz] = [e.body.x - o[0], e.body.y + 1 - o[1], e.body.z - o[2]];
      const l = Math.hypot(dx, dy, dz) || 1;
      if (l > max) continue;
      const c = (dx * d[0] + dy * d[1] + dz * d[2]) / l;
      if (c <= score) continue;
      const w = this.host.rayWorld(o[0], o[1], o[2], dx / l, dy / l, dz / l, l);
      if (w !== null && w < l - 0.6) continue;
      score = c;
      best = e;
    }
    return best;
  }

  /** Uses of bosses' keepsakes under way. */
  readonly casts: RelicCast<Entity>[] = [];

  /** Echoes' bodies made ahead of their use (a keepsake in your hand, abilities at the ready). */
  private spares = new Map<BossId, THREE.Group>();
  readyRelic(id: RelicId): void {
    const r = relicInfo(id);
    if (r && !this.spares.has(r.boss)) this.keepEcho(r.boss, buildEcho(r.boss));
  }
  private keepEcho(boss: BossId, mesh: THREE.Group): void {
    const old = this.spares.get(boss);
    if (old) disposeTree(old);
    this.spares.delete(boss);
    this.spares.set(boss, mesh);
    if (this.spares.size > 4) {
      const [first, body] = this.spares.entries().next().value!;
      disposeTree(body);
      this.spares.delete(first);
    }
  }
  private takeEcho(boss: BossId): THREE.Group {
    const s = this.spares.get(boss);
    if (!s) return buildEcho(boss);
    this.spares.delete(boss);
    // (One of them wears what you wear: you may have changed since.)
    if (s.userData.skin !== undefined && s.userData.skin !== shadeLook.skin()) {
      disposeTree(s);
      return buildEcho(boss);
    }
    return s;
  }

  /** You use a boss's keepsake: its technique, aimed at the enemy you look at (or at that spot). */
  castRelic(id: RelicId, o: [number, number, number], d: [number, number, number], power = 1): boolean {
    const r = relicInfo(id);
    if (!r) return false;
    const p = this.host.player;
    const target = this.aimed(o, d, 45);
    let aim: [number, number, number];
    if (target) aim = [target.body.x, target.body.y, target.body.z];
    else {
      // Out in front of you, as far as the way is clear.
      const flat = Math.hypot(d[0], d[2]) || 1;
      const [fx, fz] = [d[0] / flat, d[2] / flat];
      const far = Math.max(1, Math.min(12, (this.host.rayWorld(o[0], o[1], o[2], fx, 0, fz, 12) ?? 12) - 0.6));
      aim = [p.x + fx * far, p.y, p.z + fz * far];
    }
    // From the floor under you, even in the middle of a jump.
    const g = this.groundAt(p.x, p.z, p.y + 0.5);
    this.casts.push(
      new RelicCast<Entity>(
        {
          fx: this.host.fx,
          audio: this.host.audio,
          toRender: this.host.toRender,
          rayWorld: this.host.rayWorld,
          spark: (x, y, z, c, size, life) => this.spark(x, y, z, c, size, life),
          player: p,
          foes: () => this.foes(),
          see: (e) => ({ x: e.body.x, y: e.body.y, z: e.body.z, ...this.bulk(e), grounded: e.boss ? e.boss.y < 0.4 : e.mid ? !e.mid.def.flier : e.body.grounded }),
          hurt: (e, dmg, at, kx, kz, knock, up) => {
            this.spark(at[0], at[1], at[2], r.glow, 6, 0.3);
            this.wound(e, dmg * power * this.might);
            if (knock && !e.boss && !e.mid && e.kind !== 'giant') e.body.knock(kx || 0.01, kz, knock, up);
          },
          tug: (e, dx, dz, v, step) => {
            if (e.boss || e.mid || e.kind === 'giant') return;
            e.body.kx += dx * v * 6 * step;
            e.body.kz += dz * v * 6 * step;
          },
        },
        r.boss,
        r.move,
        // (The whirlpool turns round the middle of its ring: that is the enemy.)
        r.move === 'whirl' && target ? [aim[0], aim[1], aim[2] + 0.01] : [p.x, Number.isFinite(g) && g > p.y - 6 ? g : p.y, p.z],
        aim,
        target,
        r,
        this.takeEcho(r.boss),
      ),
    );
    return true;
  }

  private updateCasts(dt: number): void {
    for (let i = this.casts.length - 1; i >= 0; i--)
      if (!this.casts[i].tick(dt)) {
        this.keepEcho(this.casts[i].echo.id, this.casts[i].end());
        this.casts.splice(i, 1);
      }
  }

  /** You fire: a boss that is quick on its feet may slip aside, big bubbles may burst. */
  private alertBosses(o: [number, number, number], d: [number, number, number]): void {
    for (const e of this.entities) if (e.boss) this.bosses.playerFires(o, d, e.boss);
  }

  /** Hitscan shot (pistol): instant, damage falls off with distance. */
  /** Returns where the shot ended (hit point, or the end of its range). */
  hitscan(def: WeaponDef, o: [number, number, number], d: [number, number, number]): [number, number, number] {
    this.alertBosses(o, d);
    const passed = new Set<Entity>();
    for (;;) {
      const h = this.castRay(o[0], o[1], o[2], d[0], d[1], d[2], def.range, passed);
      if (!h) return [o[0] + d[0] * def.range, o[1] + d[1] * def.range, o[2] + d[2] * def.range];
      const at: [number, number, number] = [o[0] + d[0] * h.t, o[1] + d[1] * h.t, o[2] + d[2] * h.t];
      if (!h.entity) {
        this.spark(at[0] - d[0] * 0.03, at[1] - d[1] * 0.03, at[2] - d[2] * 0.03, def.fx?.color ?? 0xffe0a0);
        this.host.audio.impact(false, this.panTo(at[0], at[2]), h.t);
        return at;
      }
      if (this.turned(h.entity, def, at)) return at;
      this.damage(h.entity, def, def.damage * falloffFactor(def, h.t), h.head, at);
      passed.add(h.entity);
      if (passed.size > (def.pierce ?? 0)) return at;
    }
  }

  /** A shot the master strikes out of the air (and back at you). */
  private turned(e: Entity, def: WeaponDef, at: [number, number, number], gap = 0.12): boolean {
    if (!e.mid || e.brain.hp <= 0 || !this.mids.parries(e.mid)) return false;
    this.hidden = 0;
    this.mids.deflect(e.mid, at, def.fx?.color ?? 0xffd890, gap);
    return true;
  }

  /** Projectile (magnum bullet, rocket, a random weapon's shot). */
  launch(def: WeaponDef, o: [number, number, number], d: [number, number, number], start: THREE.Vector3, look?: THREE.Object3D): void {
    this.alertBosses(o, d);
    const speed = def.speed ?? 100;
    let mesh: THREE.Object3D;
    if (look) mesh = look;
    else if (def.fx) {
      mesh = buildShotMesh(def);
    } else if (def.explosive) {
      mesh = buildRocketMesh();
    } else {
      const m = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.025, 1.2), new THREE.MeshBasicMaterial({ color: 0xffe8a0, transparent: true, opacity: 0.85 }));
      mesh = m;
    }
    this.host.fx.add(mesh);
    // Visual starts at the muzzle; the hit test starts at the eye (what you aimed at is what you hit).
    mesh.position.copy(start);
    this.projectiles.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * speed, vy: d[1] * speed, vz: d[2] * speed, g: def.gravity ?? 0, def, mesh, travelled: 0, bounces: def.bounce ?? 0 });
  }

  private updateProjectiles(dt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      const sub = Math.max(1, Math.ceil((Math.hypot(pr.vx, pr.vy, pr.vz) * dt) / 1.5));
      let done = false;
      for (let s = 0; s < sub && !done; s++) {
        // (Clinging to what it burns, it all but stands still.)
        const h = (dt / sub) * (pr.wait! > 0 ? 0.08 : 1);
        if (pr.wait! > 0 && (pr.wait! -= dt / sub) <= 0) pr.passed = undefined;
        if (pr.def.home && !pr.back) this.homing(pr, h);
        if (pr.back && this.comeBack(pr, h)) {
          done = true;
          this.dropShot(pr);
          break;
        }
        const x0 = pr.x;
        const y0 = pr.y;
        const z0 = pr.z;
        stepProjectile(pr, pr.g, h);
        const sx = pr.x - x0;
        const sy = pr.y - y0;
        const sz = pr.z - z0;
        const len = Math.hypot(sx, sy, sz) || 1e-6;
        const pad = pr.def.size ?? 0;
        // (On its way back it flies over everything but bodies.)
        let hit = pr.back ? this.rayEntities(x0, y0, z0, sx / len, sy / len, sz / len, len, pr.passed, pad) : this.castRay(x0, y0, z0, sx / len, sy / len, sz / len, len, pr.passed, pad);
        pr.travelled += len;
        if (pr.struck && !hit?.entity) {
          // (Already inside what it burns: looked for from a little way back.)
          const b = 2;
          const [ux, uy, uz] = [sx / len, sy / len, sz / len];
          const again = this.rayEntities(x0 - ux * b, y0 - uy * b, z0 - uz * b, ux, uy, uz, b + len, pr.passed, pad);
          if (again) hit = { ...again, t: Math.max(0, again.t - b) };
        }
        if (hit?.entity && !pr.drop && this.turned(hit.entity, pr.def, [x0 + (sx / len) * hit.t, y0 + (sy / len) * hit.t, z0 + (sz / len) * hit.t])) {
          this.dropShot(pr);
          done = true;
        } else if (hit && pr.def.fx) done = this.shotHits(pr, hit, [x0, y0, z0], [sx / len, sy / len, sz / len]);
        else if (hit) {
          const at: [number, number, number] = [x0 + (sx / len) * hit.t, y0 + (sy / len) * hit.t, z0 + (sz / len) * hit.t];
          if (pr.def.explosive) {
            // Detonate just in front of the surface it hit.
            const back = 0.15;
            this.rocketBlast(pr.def, [at[0] - (sx / len) * back, at[1] - (sy / len) * back, at[2] - (sz / len) * back], hit.entity);
          } else if (hit.entity) this.damage(hit.entity, pr.def, pr.def.damage, hit.head, at);
          else {
            this.spark(at[0] - sx / len * 0.03, at[1] - sy / len * 0.03, at[2] - sz / len * 0.03, 0xffe0a0);
            this.host.audio.impact(false, this.panTo(at[0], at[2]), Math.hypot(at[0] - this.host.player.x, at[2] - this.host.player.z));
          }
          pr.mesh.removeFromParent();
          done = true;
        }
      }
      if (!done && pr.def.returns && !pr.back && pr.travelled > pr.def.range) this.turnBack(pr);
      if (!done && (pr.travelled > (pr.back ? 200 : pr.def.range) || pr.y < this.host.player.y - 60)) {
        if (pr.def.explosive && pr.def.fx) this.rocketBlast(pr.def, [pr.x, pr.y, pr.z], null);
        this.dropShot(pr);
        done = true;
      }
      if (done) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const [rx, rz] = this.host.toRender(pr.x, pr.z);
      // The tracer drifts from the muzzle onto the true path over the first metres.
      const blend = Math.min(1, pr.travelled / 2.5);
      const target = new THREE.Vector3(rx, pr.y, rz);
      pr.mesh.position.lerp(target, 0.35 + 0.65 * blend);
      pr.mesh.lookAt(pr.mesh.position.x + pr.vx, pr.mesh.position.y + pr.vy, pr.mesh.position.z + pr.vz);
      if (pr.def.fx) this.trail(pr, dt);
      else if (pr.def.explosive) this.spark(pr.x - pr.vx * 0.012, pr.y - pr.vy * 0.012, pr.z - pr.vz * 0.012, Math.random() < 0.3 ? 0xffa040 : 0x9a9a96, 3 + Math.random() * 2, 0.6);
    }
  }

  // --- shots of random weapons ---

  private dropShot(pr: Projectile): void {
    if (pr.drop) return pr.drop(pr.mesh);
    pr.mesh.removeFromParent();
    if (pr.def.fx) pr.mesh.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.Material).dispose() : undefined));
  }

  /** Turns toward the nearest enemy ahead of it. */
  private homing(pr: Projectile, dt: number): void {
    const v = Math.hypot(pr.vx, pr.vy, pr.vz) || 1;
    const d: [number, number, number] = [pr.vx / v, pr.vy / v, pr.vz / v];
    let best: Entity | null = null;
    let score = 0;
    for (const e of this.foes()) {
      if (pr.passed?.has(e)) continue;
      const [dx, dy, dz] = [e.body.x - pr.x, e.body.y + 1.1 - pr.y, e.body.z - pr.z];
      const l = Math.hypot(dx, dy, dz) || 1;
      const q = (dx * d[0] + dy * d[1] + dz * d[2]) / l;
      if (l > 26 || q < 0.1) continue;
      if (q / (4 + l) > score) (score = q / (4 + l)), (best = e);
    }
    if (!best) return;
    const [dx, dy, dz] = [best.body.x - pr.x, best.body.y + Math.min(1.6, this.bulk(best).h * 0.6) - pr.y, best.body.z - pr.z];
    const l = Math.hypot(dx, dy, dz) || 1;
    const w: [number, number, number] = [dx / l, dy / l, dz / l];
    const ang = Math.acos(Math.max(-1, Math.min(1, w[0] * d[0] + w[1] * d[1] + w[2] * d[2])));
    if (ang < 1e-3) return;
    const k = Math.min(1, (pr.def.home! * dt) / ang);
    const n = [0, 1, 2].map((i) => d[i] + (w[i] - d[i]) * k);
    const m = Math.hypot(n[0], n[1], n[2]) || 1;
    [pr.vx, pr.vy, pr.vz] = [(n[0] / m) * v, (n[1] / m) * v, (n[2] / m) * v];
  }

  /** A blade that comes home: it turns, and can cut everyone once more. */
  private turnBack(pr: Projectile): void {
    pr.back = true;
    pr.passed = undefined;
    pr.g = 0;
    pr.travelled = 0;
  }

  private comeBack(pr: Projectile, dt: number): boolean {
    const p = this.host.player;
    const [dx, dy, dz] = [p.x - pr.x, p.y + p.eye - 0.35 - pr.y, p.z - pr.z];
    const l = Math.hypot(dx, dy, dz);
    const v = (pr.def.speed ?? 30) * 1.1;
    if (l < Math.max(0.8, v * dt)) return true;
    [pr.vx, pr.vy, pr.vz] = [(dx / l) * v, (dy / l) * v, (dz / l) * v];
    return false;
  }

  /** A shot of a random weapon meets something. Returns true when that is its end. */
  private shotHits(pr: Projectile, hit: RayHit, o: [number, number, number], d: [number, number, number]): boolean {
    const { def } = pr;
    const at: [number, number, number] = [o[0] + d[0] * hit.t, o[1] + d[1] * hit.t, o[2] + d[2] * hit.t];
    const out: [number, number, number] = [at[0] - d[0] * 0.15, at[1] - d[1] * 0.15, at[2] - d[2] * 0.15];
    if (!hit.entity) {
      this.spark(out[0], out[1], out[2], def.fx!.color, 2);
      if (def.returns) {
        [pr.x, pr.y, pr.z] = out;
        this.turnBack(pr);
        return false;
      }
      if (pr.bounces! > 0) {
        // Off the wall: the axis it met turns round.
        pr.bounces!--;
        [pr.x, pr.y, pr.z] = out;
        const v: [number, number, number] = [pr.vx, pr.vy, pr.vz];
        const met = [0, 1, 2].map((i) => {
          const a: [number, number, number] = [0, 0, 0];
          a[i] = Math.sign(v[i]) || 1;
          return Math.abs(d[i]) > 0.02 && this.host.rayWorld(out[0], out[1], out[2], a[0], a[1], a[2], 0.3) !== null;
        });
        if (!met.some(Boolean)) met.fill(true);
        const keep = def.gravity ? 0.65 : 1;
        [pr.vx, pr.vy, pr.vz] = [0, 1, 2].map((i) => v[i] * (met[i] ? -1 : 1) * keep) as [number, number, number];
        this.host.audio.impact(false, this.panTo(at[0], at[2]), Math.hypot(at[0] - this.host.player.x, at[2] - this.host.player.z));
        return false;
      }
      if (def.explosive) this.rocketBlast(def, out, null);
      else this.host.audio.impact(false, this.panTo(at[0], at[2]), Math.hypot(at[0] - this.host.player.x, at[2] - this.host.player.z));
      if (def.split && !pr.piece) this.shatter(pr, out, null);
      this.dropShot(pr);
      return true;
    }
    if (def.multi) {
      const last = (pr.struck = (pr.struck ?? 0) + 1) >= def.multi.hits;
      this.damage(hit.entity, last ? def : { ...def, push: undefined }, def.damage, hit.head, at);
      for (let i = 0; i < 4; i++) this.spark(at[0], at[1], at[2], i % 2 ? def.fx!.color : 0xffd080, 4, 0.35);
      pr.wait = def.multi.every;
      (pr.passed ??= new Set()).add(hit.entity);
      if (last) this.dropShot(pr);
      return last;
    }
    // (His own shot, thrown back at him: that he did not expect.)
    if (pr.drop && hit.entity.mid?.id === 'goblin') this.mids.daze(hit.entity.mid, 1.8);
    if (def.explosive) this.rocketBlast(def, out, hit.entity);
    else this.damage(hit.entity, def, def.damage, hit.head, at);
    (pr.passed ??= new Set()).add(hit.entity);
    if (def.split && !pr.piece && pr.passed.size === 1) this.shatter(pr, at, hit.entity);
    if (!def.explosive && pr.passed.size <= (def.pierce ?? 0)) return false;
    this.dropShot(pr);
    return true;
  }

  /** It bursts into small ones that fly off in every direction (not into the one it struck). */
  private shatter(pr: Projectile, at: [number, number, number], from: Entity | null): void {
    const { def } = pr;
    const n = def.split!;
    const small: WeaponDef = { ...def, damage: def.damage * 0.4, split: undefined, bounce: 1, returns: undefined, range: 14, size: Math.max(0.1, (def.size ?? 0.1) * 0.7), explosive: def.explosive && { ...def.explosive, radius: def.explosive.radius * 0.55, selfKnock: 0, knock: def.explosive.knock * 0.5 } };
    const a0 = Math.random() * Math.PI * 2;
    for (let i = 0; i < n; i++) {
      const a = a0 + (i / n) * Math.PI * 2;
      const v = Math.min(26, (def.speed ?? 40) * 0.6);
      const up = (Math.random() - 0.3) * 6;
      const mesh = buildShotMesh(small, 0.6);
      this.host.fx.add(mesh);
      const [rx, rz] = this.host.toRender(at[0], at[2]);
      mesh.position.set(rx, at[1], rz);
      this.projectiles.push({ x: at[0], y: at[1], z: at[2], vx: Math.cos(a) * v, vy: up, vz: Math.sin(a) * v, g: def.gravity ?? 0, def: small, mesh, travelled: 3, bounces: 1, piece: true, passed: from ? new Set([from]) : undefined });
    }
  }

  private trail(pr: Projectile, dt: number): void {
    const fx = pr.def.fx!;
    const s = fx.shape;
    if (s === 'disc') pr.mesh.children[0].rotation.y += dt * 22;
    else if (s === 'flame') {
      // Swells and thins out along its way.
      const k = Math.min(1, pr.travelled / pr.def.range);
      pr.mesh.scale.setScalar(0.35 + 1.5 * k);
      pr.mesh.traverse((o) => ((o as THREE.Mesh).isMesh ? void (((o as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.5 * (1 - k)) : undefined));
      return;
    }
    // (Never right in front of your eyes.)
    if (Math.hypot(pr.x - this.host.player.x, pr.z - this.host.player.z) < 2.5) return;
    if (Math.random() > dt * (s === 'rocket' || s === 'grenade' ? 60 : 24)) return;
    if (s === 'nail' || s === 'tracer' || s === 'arrow') return;
    this.spark(pr.x - pr.vx * 0.012, pr.y - pr.vy * 0.012, pr.z - pr.vz * 0.012, s === 'rocket' && Math.random() < 0.6 ? 0x9a9a96 : Math.random() < 0.6 ? fx.color : fx.second, s === 'rocket' ? 3.5 : 1.6, 0.4);
  }

  /** You are hidden for this long: entities lose sight of you (until you strike). */
  hidden = 0;
  /** Everything you do hurts this many times as much. */
  might = 1;

  /**
   * A cut: everyone within reach and angle (more on the head you aim at).
   * `once` holds those already struck by the same move. Returns how many it hit.
   */
  cut(def: WeaponDef, o: { power?: number; reach?: number; arc?: number; push?: number; lift?: number; pull?: number; tilt?: number; quiet?: boolean; once?: Set<object>; round?: boolean } = {}): number {
    const p = this.host.player;
    const ey = p.y + p.eye;
    const cp = Math.cos(p.pitch);
    const d: [number, number, number] = [-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp];
    const reach = (def.reach ?? 2.5) * (o.reach ?? 1);
    const arc = o.arc ?? def.sweep ?? 1.2;
    const dmg = def.damage * (o.power ?? 1);
    const direct = this.castRay(p.x, ey, p.z, d[0], d[1], d[2], reach + 0.4);
    let n = 0;
    for (const e of this.foes()) {
      if (o.once?.has(e)) continue;
      const { r, h } = this.bulk(e);
      const gap = Math.max(0, this.gap(e, p.x, p.z) - (e.boss ? 0 : 0.3 + r));
      if (o.round) {
        // All about you, above and below as well.
        if (gap > reach || e.body.y > ey + reach || e.body.y + h < p.y - reach) continue;
      } else if (e !== direct?.entity) {
        if (gap > reach || e.body.y > ey + reach * 0.7 || e.body.y + h < p.y - 1.2) continue;
        const [dx, dz] = [e.body.x - p.x, e.body.z - p.z];
        const l = Math.hypot(dx, dz) || 1;
        const off = Math.acos(Math.max(-1, Math.min(1, (dx * -Math.sin(p.yaw) + dz * -Math.cos(p.yaw)) / l)));
        // (Right on top of you: any way you face is good enough.)
        if (l > 1 && off > arc / 2 + Math.atan2(0.3 + r + (e.boss ? e.boss.def.body : 0), l)) continue;
        const w = this.host.rayWorld(p.x, ey, p.z, dx / l, 0, dz / l, l);
        if (w !== null && w < l - 0.6 - r) continue;
      }
      n++;
      o.once?.add(e);
      const at: [number, number, number] = [e.body.x + (p.x - e.body.x) * 0.3, e.body.y + Math.min(1.2, h * 0.6), e.body.z + (p.z - e.body.z) * 0.3];
      this.damage(e, def, dmg, e === direct?.entity && direct.head, at);
      this.shove(e, p.x, p.z, o.pull ? -o.pull : (o.push ?? 0), o.lift ?? 0);
    }
    if (!o.quiet) this.arcFx(reach, arc, o.tilt ?? 0, def.fx?.color ?? 0xf4f0e0);
    if (!n && direct && !o.quiet) {
      this.spark(p.x + d[0] * (direct.t - 0.05), ey + d[1] * (direct.t - 0.05), p.z + d[2] * (direct.t - 0.05), 0xffe0a0);
      this.host.audio.impact(false, 0, direct.t);
    }
    return n;
  }

  /** The cut that flies off a weapon that slashes the air. */
  airSlash(def: WeaponDef): void {
    if (!def.slash) return;
    const flying: WeaponDef = { ...def, kind: 'projectile', damage: def.damage * def.slash.share, range: def.slash.range, speed: 26, size: 0.6, pierce: 99, sweep: undefined, slash: undefined, fx: { ...(def.fx ?? { color: 0xf4f0e0, second: 0xffffff }), shape: 'slash' } };
    this.shootFrom(flying);
  }

  /** Something flies from your hands along your aim. */
  shootFrom(def: WeaponDef, scale = 1, mesh?: THREE.Object3D, up = 0, side = 0): void {
    const p = this.host.player;
    const yaw = p.yaw + side;
    const cp = Math.cos(p.pitch + up);
    const d: [number, number, number] = [-Math.sin(yaw) * cp, Math.sin(p.pitch + up), -Math.cos(yaw) * cp];
    const ey = p.y + p.eye;
    // (A big ball of light is seen a little further off: it would fill the view.)
    const ahead = def.fx?.shape === 'orb' && !mesh ? 1 + 2.5 * (def.size ?? 0) : 1;
    const [rx, rz] = this.host.toRender(p.x + d[0] * ahead, p.z + d[2] * ahead);
    this.launch(def, [p.x, ey - 0.1, p.z], d, new THREE.Vector3(rx, ey - 0.2 + d[1] * ahead, rz), mesh);
    this.projectiles[this.projectiles.length - 1].mesh.scale.multiplyScalar(scale);
  }

  /** A blow met perfectly: only a flash. What was no ball simply comes to nothing. */
  clash(): void {
    this.arcFx(2.2, 2.2, 0.8, 0xfff4c8);
  }

  /** A ball met perfectly goes back to whoever sent it, just as it is. */
  throwBack(b: Flung, dmg: number): void {
    const p = this.host.player;
    const speed = Math.max(22, Math.hypot(b.vx, b.vy, b.vz));
    const o: [number, number, number] = [p.x, Math.max(p.y + 0.4, Math.min(p.y + 1.7, b.y)), p.z];
    // To the one who sent it, or (it is gone) back along its way.
    const e = this.foes().find((q) => q.body === b.by || q.boss === b.by);
    const v = e ? [e.body.x - o[0], e.body.y + Math.min(1.6, this.bulk(e).h * 0.55) - o[1], e.body.z - o[2]] : [-b.vx, -b.vy, -b.vz];
    const l = Math.hypot(v[0], v[1], v[2]) || 1;
    const d = v.map((q) => q / l);
    const def: WeaponDef = {
      id: 'fist', name: '', kind: 'projectile', mag: 0, interval: 0, reloadTime: 0, damage: Math.max(140, dmg * 6), hipSpread: 0, adsSpread: 0, adsZoom: 1, headMultiplier: 1,
      range: 70, speed, size: Math.min(0.9, b.r), home: 5, push: b.push, explosive: b.burst ? { radius: b.burst, knock: 8, selfKnock: 0 } : undefined, fx: { color: b.color, second: 0xffffff, shape: 'orb' },
    };
    const [rx, rz] = this.host.toRender(o[0] + d[0] * 0.8, o[2] + d[2] * 0.8);
    this.host.fx.add(b.mesh);
    b.mesh.position.set(rx, o[1] + d[1] * 0.8, rz);
    this.projectiles.push({ x: o[0], y: o[1], z: o[2], vx: d[0] * speed, vy: d[1] * speed, vz: d[2] * speed, g: 0, def, mesh: b.mesh, travelled: 0, bounces: 0, drop: b.drop });
  }

  /** Thrown away from (x, z) (negative: toward it) and up. Bosses and giants stand firm. */
  private shove(e: Entity, x: number, z: number, push: number, lift: number): void {
    if ((!push && !lift) || e.boss || e.mid || e.kind === 'giant' || e.kind === 'bot' || e.brain.hp <= 0) return;
    const s = Math.sign(push) || 1;
    e.body.knock((e.body.x - x || 0.01) * s, (e.body.z - z) * s, Math.abs(push), lift);
  }

  /** A shock on the ground round (x, z): everyone near is hurt and thrown. */
  quake(x: number, y: number, z: number, radius: number, def: WeaponDef, dmg: number, push = 0, lift = 0): number {
    let n = 0;
    for (const e of this.foes()) {
      const d = this.gap(e, x, z) - (e.boss ? 0 : 0.3);
      if (d >= radius || Math.abs(e.body.y - y) > 3.5) continue;
      n++;
      this.damage(e, def, dmg * (1 - 0.35 * Math.max(0, d / radius)), false, [e.body.x, e.body.y + 1, e.body.z]);
      this.shove(e, x, z, push, lift);
    }
    const c = def.fx?.color ?? 0xd8c8a0;
    const g = new THREE.Group();
    for (const [k, op] of [[1, 0.8], [0.72, 0.45], [0.42, 0.3]] as const) {
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 40), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false }));
      ring.rotation.x = -Math.PI / 2;
      ring.scale.setScalar(radius * k);
      g.add(ring);
    }
    const [rx, rz] = this.host.toRender(x, z);
    g.position.set(rx, y + 0.12, rz);
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: 0.45, max: 0.45, grow: 0.25 });
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      this.spark(x + Math.cos(a) * radius * 0.6, y + 0.25, z + Math.sin(a) * radius * 0.6, i % 2 ? c : 0x9a8e78, 6, 0.4);
    }
    return n;
  }

  /** The streak a blade leaves before your eyes: brighter at the edge, thinning out behind. */
  private arcFx(reach: number, arc: number, tilt: number, color: number): void {
    const p = this.host.player;
    const [r0, r1] = [reach * 0.62, reach];
    const seg = Math.max(12, Math.round(arc * 9));
    const pos: number[] = [];
    const idx: number[] = [];
    for (let i = 0; i <= seg; i++) {
      const u = i / seg;
      const a = (u - 0.5) * arc;
      // (Pointed at both ends.)
      const w = Math.sin(Math.min(1, u * 1.15) * Math.PI) ** 0.6;
      const inner = r1 - (r1 - r0) * w;
      for (const r of [inner, r1]) pos.push(-Math.sin(a) * r, 0, -Math.cos(a) * r);
      if (i) idx.push(i * 2 - 2, i * 2 - 1, i * 2, i * 2 - 1, i * 2 + 1, i * 2);
    }
    const mk = (c: number, op: number, y: number) => {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setIndex(idx);
      const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: op, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.y = y;
      return m;
    };
    const g = new THREE.Group();
    g.rotation.order = 'YXZ';
    g.add(mk(color, 0.42, 0), mk(0xffffff, 0.22, 0.015));
    const [rx, rz] = this.host.toRender(p.x, p.z);
    g.position.set(rx, p.y + p.eye - 0.42, rz);
    g.rotation.set(p.pitch * 0.7, p.yaw, tilt);
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: 0.2, max: 0.2, grow: 0 });
  }

  // ---------------------------------------------------- your own abilities --

  /** Everyone in front of you within `max` is stunned (bosses are only hurt). */
  daze(max: number, cone: number, time: number, def: WeaponDef): number {
    const p = this.host.player;
    let n = 0;
    for (const e of this.foes()) {
      const [dx, dz] = [e.body.x - p.x, e.body.z - p.z];
      const l = Math.hypot(dx, dz) || 1;
      if (this.gap(e, p.x, p.z) > max || (dx * p.dirX + dz * p.dirZ) / l < cone) continue;
      const w = this.host.rayWorld(p.x, p.y + p.eye, p.z, dx / l, 0, dz / l, l);
      if (w !== null && w < l - 0.8) continue;
      n++;
      this.damage(e, def, def.damage, false, [e.body.x, e.body.y + 1.2, e.body.z]);
      if (!e.boss) e.brain.stunT = Math.max(e.brain.stunT, time);
    }
    return n;
  }

  /** Time runs slow for everyone near. */
  slow(max: number, time: number): number {
    const p = this.host.player;
    const near = this.foes().filter((e) => this.gap(e, p.x, p.z) < max);
    for (const e of near) {
      e.chillT = Math.max(e.chillT ?? 0, time);
      this.spark(e.body.x, e.body.y + 1.2, e.body.z, 0x90c0e8, 14, 0.5);
    }
    return near.length;
  }

  /** Strength drawn out of the one you aim at. */
  drain(max: number, def: WeaponDef, to: THREE.Vector3): boolean {
    const p = this.host.player;
    const cp = Math.cos(p.pitch);
    const e = this.aimed([p.x, p.y + p.eye, p.z], [-Math.sin(p.yaw) * cp, Math.sin(p.pitch), -Math.cos(p.yaw) * cp], max, 0.7);
    if (!e) return false;
    const at: [number, number, number] = [e.body.x, e.body.y + 1.1, e.body.z];
    this.beam(to, at, def.fx!.color);
    for (let i = 1; i < 8; i++) this.spark(p.x + ((at[0] - p.x) * i) / 8, p.y + 1.2 + ((at[1] - p.y - 1.2) * i) / 8, p.z + ((at[2] - p.z) * i) / 8, def.fx!.color, 3, 0.2 + i * 0.05);
    this.damage(e, def, def.damage, false, at);
    return true;
  }

  puff(x: number, y: number, z: number, color: number, size: number, life: number): void {
    this.spark(x, y, z, color, size, life);
  }

  private spark(x: number, y: number, z: number, color: number, size = 1, life = 0.25): void {
    const mesh = new THREE.Mesh(this.sparkGeo, new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false }));
    this.host.fx.add(mesh);
    this.sparks.push({ mesh, t: life, life, size, x, y, z });
  }

  /**
   * Explosion (bloater burst, bomber's bomb): damage falls off with distance,
   * and everything inside the radius - player and entities - is blown away.
   */
  private explode(x: number, y: number, z: number, radius: number, damage: number, knock: number, kind: EntityKind, source: Entity | null, colors?: [number, number], snd?: ChimeraSound): void {
    const p = this.host.player;
    const dist = Math.hypot(p.x - x, p.z - z);
    const s = radius / 5.5;
    const c = colors ?? (source?.genome ? [source.genome.fx.main, source.genome.fx.second] : null);
    this.spark(x, y + 1, z, c ? c[0] : 0xffb050, 55 * s, 0.45);
    this.spark(x, y + 1, z, c ? c[1] : 0xfff0c0, 25 * s, 0.25);
    for (let k = 0; k < 14; k++) this.spark(x + (Math.random() - 0.5) * 3 * s, y + 0.3 + Math.random() * 2.2, z + (Math.random() - 0.5) * 3 * s, c ? c[1] : 0x6a5a40, 4, 0.7);
    this.say(snd ?? source?.genome?.sound, 'boom', this.panTo(x, z), dist);
    if (dist < radius && Math.abs(p.y - y) < 3) {
      const k = 1 - dist / radius;
      const dmg = damage * (0.25 + 0.75 * k);
      // (Right at your feet: from below.)
      const from: Side = dist < 0.6 ? null : [x - p.x, z - p.z];
      const met = kind === 'bloater' || kind === 'chimera' ? this.host.onPlayerHit(kind, dmg, from, source?.name) : this.host.onRangedHit(kind, dmg, from);
      // Blown back (and a little up): stronger the closer you were.
      if (!met) p.knock(p.x - x || 0.01, p.z - z, knock * (0.4 + 0.6 * k), 3 + 4 * k);
    }
    for (const e of this.entities) {
      if (e === source || e.brain.hp <= 0) continue;
      const d = this.gap(e, x, z);
      if (d >= radius || Math.abs(e.body.y - y) > 3) continue;
      const k = 1 - d / radius;
      const dead = hurt(e.brain, damage * (0.25 + 0.75 * k));
      e.flash = 1;
      if (dead) this.fell(e);
      if (e.kind !== 'giant') e.body.knock(e.body.x - x || 0.01, e.body.z - z, knock * (0.4 + 0.6 * k), 3 + 4 * k);
    }
  }

  /**
   * Rocket blast: full damage to the entity it struck, falloff for the rest,
   * everything thrown outward. The player is thrown too (rocket jumps) but
   * never hurt by their own rocket.
   */
  private rocketBlast(def: WeaponDef, at: [number, number, number], direct: Entity | null): void {
    const ex = def.explosive!;
    const R = ex.radius;
    const [x, y, z] = at;
    const p = this.host.player;
    const s = R / 5.5;
    this.spark(x, y, z, def.fx?.color ?? 0xffb050, 55 * s, 0.45);
    this.spark(x, y, z, def.fx?.second ?? 0xfff0c0, 25 * s, 0.25);
    for (let k = 0; k < (def.fx && R < 3 ? 4 : 16); k++) this.spark(x + (Math.random() - 0.5) * 3 * s, y + (Math.random() - 0.3) * 2, z + (Math.random() - 0.5) * 3 * s, 0x5a5048, 4, 0.8);
    this.host.audio.entityVoice('boom', this.panTo(x, z), Math.hypot(p.x - x, p.z - z));
    for (const e of this.entities) {
      if (e.brain.hp <= 0) continue;
      const b = e.body;
      const d = e === direct ? 0 : e.boss ? Math.hypot(this.gap(e, x, z), Math.max(0, b.y - y)) : Math.hypot(b.x - x, b.y + 0.9 - y, b.z - z);
      if (d >= R) continue;
      const k = 1 - d / R;
      this.damage(e, def, e === direct ? def.damage : def.damage * (0.3 + 0.7 * k), false, [b.x, b.y + 1, b.z]);
      if (e.kind !== 'giant') b.knock(b.x - x || 0.01, b.z - z, ex.knock * (0.4 + 0.6 * k), 3 + 5 * k);
    }
    // The shooter: thrown away from the blast along the 3D direction - fire at your feet to fly.
    const dx = p.x - x;
    const dy = p.y + 0.9 - y;
    const dz = p.z - z;
    const d = Math.hypot(dx, dy, dz);
    if (d < R && ex.selfKnock > 0) {
      const k = 1 - d / R;
      const S = ex.selfKnock * (0.35 + 0.65 * k);
      const l = d || 1;
      const up = Math.max(0, (dy / l) * S) + 2 * k;
      p.kx += (dx / l) * S;
      p.kz += (dz / l) * S;
      if (up > 0.5) {
        p.vy = Math.min(ROCKET_JUMP_VY, Math.max(p.vy, 0) + up);
        p.grounded = false;
      }
      this.host.onSelfBlast();
    }
  }

  /** Can someone on foot get from here to there in a straight line (walls aside)? */
  walkable(x: number, y: number, z: number): boolean {
    const p = this.host.player;
    return this.reachable(p.x, p.y, p.z, x, y, z);
  }

  /** Rough reachability: ground all along the straight line, no big drops, hazards or invisible walls. */
  private reachable(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number): boolean {
    const L = Math.hypot(x1 - x0, z1 - z0);
    const n = Math.max(2, Math.ceil(L / 1.5));
    let prev = y0;
    for (let i = 1; i <= n; i++) {
      const u = i / n;
      const x = x0 + (x1 - x0) * u;
      const z = z0 + (z1 - z0) * u;
      for (const b of this.host.world.boxes(x, z) as Array<WBox & { invisible?: boolean }>)
        if (b.invisible && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3) return false;
      const g = this.groundAt(x, z, Math.max(prev, y0 + (y1 - y0) * u) + 3);
      if (!Number.isFinite(g) || g < prev - 4 || this.host.isHazard(g)) return false;
      prev = g;
    }
    return true;
  }

  /** Highest ground (floors, box tops, terrain) under (x, z) no higher than maxY, or -Infinity. */
  private groundAt(x: number, z: number, maxY: number): number {
    const w = this.host.world;
    let g = groundHeight(x, z, 0.15, maxY, w.floors(x, z), w.boxes(x, z));
    const t = w.terrain?.(x, z) ?? null;
    if (t !== null && t <= maxY && t > g) g = t;
    return g;
  }

  /** Bomber: lob a bomb so that it lands where the player stands. */
  private toss(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const ox = b.x - Math.sin(b.yaw) * 0.4;
    const oy = b.y + (e.genome ? e.genome.shoulderY : 1.7);
    const oz = b.z - Math.cos(b.yaw) * 0.4;
    // Lead the target a little and miss by a bit, so moving keeps you safe.
    const T = Math.max(0.8, Math.min(1.6, dist / 13));
    const tx = p.x + (Math.random() - 0.5) * 1.6;
    const tz = p.z + (Math.random() - 0.5) * 1.6;
    const vx = (tx - ox) / T;
    const vz = (tz - oz) / T;
    const vy = (p.y + 0.15 - oy + 0.5 * BOMB_GRAVITY * T * T) / T;
    const mesh = buildBombMesh();
    if (e.genome) {
      // Its own bomb: a different shape and colours around the blinking light.
      const body = mesh.children[0];
      body.visible = false;
      mesh.add(buildFxProjectile(e.genome.fx, e.genome.seed, 0.15));
    }
    this.host.fx.add(mesh);
    this.bombs.push({ x: ox, y: oy, z: oz, vx, vy, vz, landed: false, fuse: BOMBER.fuse, life: 6, mesh, damage: e.genome?.damage ?? ENTITIES.bomber.damage, colors: e.genome ? [e.genome.fx.warn, e.genome.fx.main] : undefined, snd: e.genome?.sound });
    if (e.genome) this.say(e.genome.sound, 'whoosh', this.panTo(b.x, b.z), dist);
    else this.host.audio.throwWhoosh();
    void dist;
  }

  private updateBombs(dt: number): void {
    for (let i = this.bombs.length - 1; i >= 0; i--) {
      const bm = this.bombs[i];
      bm.life -= dt;
      if (!bm.landed) {
        const x0 = bm.x;
        const y0 = bm.y;
        const z0 = bm.z;
        bm.vy -= BOMB_GRAVITY * dt;
        bm.x += bm.vx * dt;
        bm.y += bm.vy * dt;
        bm.z += bm.vz * dt;
        const sx = bm.x - x0;
        const sy = bm.y - y0;
        const sz = bm.z - z0;
        const len = Math.hypot(sx, sy, sz) || 1e-6;
        const hit = this.host.rayWorld(x0, y0, z0, sx / len, sy / len, sz / len, len + 0.15);
        if (hit !== null) {
          // Stop at the surface; if it hit a wall, drop to the floor below.
          const back = Math.max(0, hit - 0.2);
          bm.x = x0 + (sx / len) * back;
          bm.z = z0 + (sz / len) * back;
          const yHit = y0 + (sy / len) * back;
          const g = groundHeight(bm.x, bm.z, 0.1, yHit + 0.3, this.host.world.floors(bm.x, bm.z), this.host.world.boxes(bm.x, bm.z));
          const terr = this.host.world.terrain?.(bm.x, bm.z) ?? null;
          let ground = Number.isFinite(g) ? g : yHit;
          if (terr !== null && terr <= yHit + 0.3 && terr > ground) ground = terr;
          bm.y = ground + 0.14;
          bm.landed = true;
          this.host.audio.impact(false, this.panTo(bm.x, bm.z), Math.hypot(bm.x - this.host.player.x, bm.z - this.host.player.z));
        }
      } else bm.fuse -= dt;
      if ((bm.landed && bm.fuse <= 0) || bm.life <= 0) {
        bm.mesh.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material as THREE.Material).dispose() : undefined));
        bm.mesh.removeFromParent();
        this.bombs.splice(i, 1);
        this.explode(bm.x, bm.y - 0.14, bm.z, BOMBER.radius, bm.damage, BOMBER.knock, 'bomber', null, bm.colors, bm.snd);
        continue;
      }
      const [rx, rz] = this.host.toRender(bm.x, bm.z);
      bm.mesh.position.set(rx, bm.y, rz);
      if (!bm.landed) bm.mesh.rotation.x += dt * 8;
      // Red light blinks faster as the fuse runs down.
      const light = bm.mesh.getObjectByName('light') as THREE.Mesh;
      const rate = bm.landed ? 4 + (1 - bm.fuse / BOMBER.fuse) * 20 : 3;
      (light.material as THREE.MeshBasicMaterial).color.setHex(Math.sin(performance.now() * 0.001 * rate * Math.PI * 2) > 0 ? (bm.colors?.[0] ?? 0xff2a1a) : 0x401010);
    }
  }

  /** Gunman: one revolver round toward the player's chest, with a little spread. */
  private enemyFire(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const rx = Math.cos(b.yaw);
    const rz = -Math.sin(b.yaw);
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const sc = e.genome?.scale ?? 1;
    const ox = b.x + fx * 0.45 * sc + rx * 0.25 * sc;
    const oy = b.y + (e.genome ? e.genome.shoulderY * 0.95 : 1.35);
    const oz = b.z + fz * 0.45 * sc + rz * 0.25 * sc;
    let dx = p.x - ox;
    let dy = p.y + 1.15 - oy;
    let dz = p.z - oz;
    const l = Math.hypot(dx, dy, dz) || 1;
    const sp = 0.035;
    dx = dx / l + (Math.random() - 0.5) * sp * 2;
    dy = dy / l + (Math.random() - 0.5) * sp;
    dz = dz / l + (Math.random() - 0.5) * sp * 2;
    const n = Math.hypot(dx, dy, dz);
    const mesh: THREE.Object3D = e.genome ? buildFxProjectile(e.genome.fx, e.genome.seed, 0.09) : new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.95 }));
    this.host.fx.add(mesh);
    this.shots.push({ x: ox, y: oy, z: oz, vx: (dx / n) * ENEMY_SHOT_SPEED, vy: (dy / n) * ENEMY_SHOT_SPEED, vz: (dz / n) * ENEMY_SHOT_SPEED, life: 1.5, mesh, damage: e.genome?.damage ?? ENTITIES.gunman.damage, kind: e.kind, by: e });
    this.spark(ox, oy, oz, e.genome?.fx.second ?? 0xffc060, 3, 0.08);
    this.say(e.genome?.sound, 'shot', this.panTo(b.x, b.z), dist);
  }

  private updateShots(dt: number): void {
    const p = this.host.player;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.life -= dt;
      const len = Math.hypot(s.vx, s.vy, s.vz) * dt;
      const dx = s.vx / ENEMY_SHOT_SPEED;
      const dy = s.vy / ENEMY_SHOT_SPEED;
      const dz = s.vz / ENEMY_SHOT_SPEED;
      // Does this step pass through the player (a 0.35 m capsule)?
      const tx = p.x - s.x;
      const tz = p.z - s.z;
      const tc = Math.max(0, Math.min(len, tx * dx + tz * dz));
      const cx = s.x + dx * tc - p.x;
      const cz = s.z + dz * tc - p.z;
      const cy = s.y + dy * tc;
      const hitPlayer = Math.hypot(cx, cz) < 0.35 && cy > p.y && cy < p.y + 1.85;
      const wall = this.host.rayWorld(s.x, s.y, s.z, dx, dy, dz, len);
      let done = s.life <= 0;
      if (hitPlayer && (wall === null || wall > tc)) {
        this.host.onRangedHit(s.kind, s.damage, [-s.vx, -s.vz], () => {
          const mesh = s.mesh;
          s.mesh = new THREE.Group();
          return { mesh, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, r: 0.12, color: s.by.genome?.fx.main ?? 0xffd080, by: s.by.body, drop: (m) => disposeEntityMesh(m as THREE.Group) };
        });
        done = true;
      } else if (wall !== null) {
        this.spark(s.x + dx * wall, s.y + dy * wall, s.z + dz * wall, 0xffe0a0);
        done = true;
      }
      if (done) {
        disposeEntityMesh(s.mesh as THREE.Group);
        this.shots.splice(i, 1);
        continue;
      }
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.z += s.vz * dt;
      const [rx, rz] = this.host.toRender(s.x, s.z);
      s.mesh.position.set(rx, s.y, rz);
      s.mesh.lookAt(rx + s.vx, s.y + s.vy, rz + s.vz);
    }
  }

  /** Namahage: the blade comes down in an arc in front of it. */
  private slash(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const yaw = e.slashYaw ?? Math.atan2(-(p.x - b.x), -(p.z - b.z));
    e.slashYaw = undefined;
    const k = e.genome ? chimeraReach(e.genome) / NAMAHAGE.reach : 1;
    const dmg = e.genome?.damage ?? ENTITIES.namahage.damage;
    this.slashEffect(b.x, b.y, b.z, yaw, k, e.genome ? [e.genome.fx.main, e.genome.fx.second] : undefined);
    this.say(e.genome?.sound, 'swish', this.panTo(b.x, b.z), dist);
    // Everything in the box in front of it is cut (the player, and other entities too).
    if (inSlash(b.x, b.y, b.z, yaw, p.x, p.y, p.z, 0.3, k)) {
      if (!this.host.onRangedHit(e.kind, dmg, [b.x - p.x, b.z - p.z])) p.knock(p.x - b.x || 0.01, p.z - b.z, 6, 2.5);
    }
    for (const o of this.entities) {
      if (o === e || o.brain.hp <= 0 || !inSlash(b.x, b.y, b.z, yaw, o.body.x, o.body.y, o.body.z, 0.4, k)) continue;
      o.flash = 1;
      if (hurt(o.brain, dmg)) this.host.onKilled(o.kind, { x: o.body.x, y: o.body.y, z: o.body.z }, o.name, o.genome);
    }
  }

  /** Random entities: their moving parts and effects (wheels, tails, floating, orbiting lights, trails, flicker, pulse). */
  private chimeraEffects(e: Entity, dt: number, speed: number): void {
    const g = e.genome!;
    const m = e.mesh;
    const t = performance.now() * 0.001 + (g.seed % 100);
    const wheel = m.getObjectByName('wheel');
    if (wheel) wheel.rotation.x -= (speed * dt) / (0.3 * g.scale);
    const floater = m.getObjectByName('body');
    if (floater && g.lower === 'float') floater.position.y = Math.sin(t * 2) * 0.12;
    m.traverse((o) => {
      if (o.name === 'tail') o.rotation.y = Math.sin(t * 6 + o.position.z * 3) * 0.35 * Math.min(1, speed / 2 + 0.3);
    });
    const orbit = m.getObjectByName('orbit');
    if (orbit) orbit.rotation.y += dt * 2.4;
    const aura = m.getObjectByName('aura');
    if (aura) aura.scale.setScalar(1 + Math.sin(t * 3) * 0.08);
    if (g.effect === 'pulse' && e.brain.mode !== 'fuse') m.scale.setScalar(g.scale * (1 + Math.sin(t * 4) * 0.06));
    if (g.effect === 'flicker') m.visible = Math.sin(t * 23) + Math.sin(t * 7.3) > -1.4;
    if (g.effect === 'trail' && speed > 0.5 && Math.random() < dt * 25) this.spark(e.body.x, e.body.y + g.hipY * 0.6, e.body.z, g.glow, 2, 0.5);
  }

  /**
   * Play an entity sound; a random entity's sounds go through its own sound
   * genome (its own cue, attack and impact sounds, its own soft pitch).
   */
  private say(snd: ChimeraSound | undefined, name: EntityVoiceKind, pan: number, dist: number): void {
    if (!snd) return this.host.audio.entityVoice(name, pan, dist);
    const role = SOUND_CUE.has(name) ? snd.cue : SOUND_FIRE.has(name) ? snd.fire : SOUND_IMPACT.has(name) ? snd.impact : name;
    this.host.audio.entityVoice(role, pan, dist, { pitch: snd.pitch });
  }

  /**
   * Namahage starts its dash cut: lock the line toward you, cut short by walls,
   * drops and hazards, and show it on the floor while the blade is held level.
   */
  private dashWindup(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const D = NAMAHAGE_DASH;
    const yaw = Math.atan2(-(p.x - b.x), -(p.z - b.z));
    const dx = -Math.sin(yaw);
    const dz = -Math.cos(yaw);
    // Straight on past you, as far as the floor and the walls allow.
    let len = Math.min(D.range, dist + 6);
    const wall = this.host.rayWorld(b.x, b.y + 1, b.z, dx, 0, dz, len);
    if (wall !== null) len = Math.max(0, wall - 0.8);
    for (let s = 0.8; s < len; s += 0.8) {
      const g = this.groundAt(b.x + dx * s, b.z + dz * s, b.y + 1);
      if (Math.abs(g - b.y) > 0.8 || this.host.isHazard(g)) {
        len = Math.max(0, s - 0.8);
        break;
      }
    }
    e.dash = { x0: b.x, z0: b.z, x1: b.x + dx * len, z1: b.z + dz * len, y: b.y, t: -1, hit: false, yaw };
    this.say(e.genome?.sound, 'roar', this.panTo(b.x, b.z), dist);
    // The warning: a long strip along the line (red, or the random entity's warning colour).
    const g = new THREE.Group();
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(dashWidth(e) * 2, Math.max(0.5, len)), new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0xff3020, transparent: true, opacity: 0.3, depthWrite: false, side: THREE.DoubleSide }));
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.22, -len / 2);
    strip.renderOrder = 5;
    g.add(strip);
    const [rx, rz] = this.host.toRender(b.x, b.z);
    g.position.set(rx, b.y, rz);
    g.rotation.y = yaw;
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: D.windup, max: D.windup, grow: 0, warn: true });
  }

  /** The dash itself: shoot along the line, cutting what is close to it. */
  private dashMove(e: Entity, dt: number): void {
    const dsh = e.dash!;
    const b = e.body;
    const p = this.host.player;
    const D = NAMAHAGE_DASH;
    const ox = b.x;
    const oz = b.z;
    dsh.t += dt;
    const k = Math.min(1, dsh.t / D.dur);
    b.x = dsh.x0 + (dsh.x1 - dsh.x0) * k;
    b.z = dsh.z0 + (dsh.z1 - dsh.z0) * k;
    b.y = dsh.y;
    b.vy = 0;
    // Afterimages along the way
    if (Math.random() < 0.8) this.spark(b.x, b.y + (e.genome ? e.genome.shoulderY : 1.1), b.z, e.genome?.fx.second ?? 0xe8e8f0, 6, 0.25);
    // Cut: the player close to the segment travelled this frame.
    if (!dsh.hit && Math.abs(p.y - b.y) < 1.8) {
      const sx = b.x - ox;
      const sz = b.z - oz;
      const l2 = sx * sx + sz * sz || 1e-6;
      const u = Math.max(0, Math.min(1, ((p.x - ox) * sx + (p.z - oz) * sz) / l2));
      const cx = ox + sx * u - p.x;
      const cz = oz + sz * u - p.z;
      if (Math.hypot(cx, cz) < dashWidth(e)) {
        dsh.hit = true;
        const met = this.host.onRangedHit(e.kind, e.genome ? Math.round(e.genome.damage * 1.5) : D.damage, [dsh.x0 - p.x, dsh.z0 - p.z]);
        // Thrown aside, away from the line.
        const side = (p.x - ox) * -sz + (p.z - oz) * sx >= 0 ? 1 : -1;
        if (!met) p.knock(-sz * side || 0.01, sx * side, 9, 3);
      }
    }
    if (k >= 1) {
      this.dashTrail(dsh, e.genome ? [e.genome.fx.main, e.genome.fx.second, e.genome.shoulderY] : undefined);
      e.dash = undefined;
    }
  }

  /** A bright streak left along the dash line, fading out. */
  private dashTrail(d: NonNullable<Entity['dash']>, fx?: [number, number, number]): void {
    const len = Math.hypot(d.x1 - d.x0, d.z1 - d.z0);
    if (len < 0.5) return;
    const g = new THREE.Group();
    const [rx, rz] = this.host.toRender(d.x0, d.z0);
    g.position.set(rx, d.y, rz);
    g.rotation.y = d.yaw;
    const mk = (y: number, h: number, w: number, color: number, op: number) => {
      const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, len), new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, depthWrite: false, blending: THREE.AdditiveBlending }));
      m.position.set(0, y, -len / 2);
      g.add(m);
    };
    const y = fx ? fx[2] : 1.1;
    mk(y, 0.06, 0.06, fx ? fx[0] : 0xffffff, 0.95); // the cut itself
    mk(y, 0.5, 0.02, fx ? fx[1] : 0xc8e0ff, 0.45); // its glow
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: 0.45, max: 0.45, grow: 0 });
  }

  /** Short-lived effect meshes (slash arcs, warnings) that fade out. */
  private flashes: Array<{ obj: THREE.Object3D; t: number; max: number; grow: number; follow?: Entity; base?: number; warn?: boolean }> = [];

  /** While the blade is raised: a faint red strip on the ground shows where it will land. */
  private slashWarning(e: Entity): void {
    const g = new THREE.Group();
    if (e.genome) g.scale.setScalar(chimeraReach(e.genome) / NAMAHAGE.reach);
    const mat = new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0xff3020, transparent: true, opacity: 0.28, depthWrite: false, side: THREE.DoubleSide });
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(NAMAHAGE.halfW * 2, NAMAHAGE.len + 0.4), mat);
    strip.rotation.x = -Math.PI / 2;
    strip.position.set(0, 0.22, -(NAMAHAGE.len - 0.4) / 2); // above shallow water sheets
    strip.renderOrder = 5; // drawn after transparent water sheets
    g.add(strip);
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: e.genome ? 0.6 : NAMAHAGE.windup, max: e.genome ? 0.6 : NAMAHAGE.windup, grow: 0, follow: e });
  }

  /** The cut: a bright crescent sweeping from overhead down to the floor, plus a streak along the ground. */
  private slashEffect(x: number, y: number, z: number, yaw: number, kk = 1, colors?: [number, number]): void {
    const g = new THREE.Group();
    const [rx, rz] = this.host.toRender(x, z);
    g.position.set(rx, y, rz);
    g.rotation.y = yaw;
    g.scale.setScalar(kk);
    const mk = (inner: number, outer: number, color: number, opacity: number) =>
      new THREE.Mesh(new THREE.RingGeometry(inner, outer, 28, 1, -0.75, 2.4), new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
    // Ring lies in the XY plane; turn it so +x points forward (-z): a vertical arc ahead.
    for (const [dx, inner, outer, color, op] of [
      [0, 2.6, 4.3, colors?.[0] ?? 0xffffff, 0.85],
      [-0.9, 2.2, 3.6, colors?.[1] ?? 0xc8e0ff, 0.55],
      [0.9, 2.2, 3.6, colors?.[1] ?? 0xc8e0ff, 0.55],
    ] as Array<[number, number, number, number, number]>) {
      const arc = mk(inner, outer, color, op);
      arc.rotation.y = Math.PI / 2;
      arc.scale.y = 0.5; // a flattened arc, so it fits under low ceilings
      arc.position.set(dx, 0.9, 0);
      g.add(arc);
    }
    // Where it struck the floor
    const streak = new THREE.Mesh(new THREE.PlaneGeometry(NAMAHAGE.halfW * 2, 0.5), new THREE.MeshBasicMaterial({ color: colors?.[0] ?? 0xffffff, transparent: true, opacity: 0.6, depthWrite: false, side: THREE.DoubleSide }));
    streak.rotation.x = -Math.PI / 2;
    streak.position.set(0, 0.23, -NAMAHAGE.len * 0.75);
    g.add(streak);
    g.traverse((o) => (o.renderOrder = 5));
    this.host.fx.add(g);
    this.flashes.push({ obj: g, t: 0.28, max: 0.28, grow: 0.25, base: kk });
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    this.spark(x + fx * NAMAHAGE.len * 0.75, y + 0.2, z + fz * NAMAHAGE.len * 0.75, 0xe8e8f0, 22, 0.25);
  }

  private updateFlashes(dt: number): void {
    for (let i = this.flashes.length - 1; i >= 0; i--) {
      const f = this.flashes[i];
      f.t -= dt;
      const k = Math.max(0, f.t / f.max);
      if (f.follow) {
        // The warning stays under the namahage, along its locked direction.
        const e = f.follow;
        const [rx, rz] = this.host.toRender(e.body.x, e.body.z);
        f.obj.position.set(rx, e.body.y, rz);
        f.obj.rotation.y = e.slashYaw ?? f.obj.rotation.y;
        if (!this.entities.includes(e) || e.brain.mode !== 'attack') f.t = 0;
      }
      f.obj.traverse((o) => {
        const m = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
        if (!m) return;
        if (m.userData.base === undefined) m.userData.base = m.opacity;
        // Warnings brighten as the blade goes up; cuts fade out.
        m.opacity = (m.userData.base as number) * (f.follow || f.warn ? 1 + 1.6 * (1 - k) : k);
      });
      if (f.grow) f.obj.scale.setScalar((f.base ?? 1) * (1 + f.grow * (1 - k)));
      if (f.t <= 0) {
        disposeEntityMesh(f.obj as THREE.Group);
        this.flashes.splice(i, 1);
      }
    }
  }

  /** Fanman: a slow ball of swirling air toward the player. */
  private blow(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const x = b.x + fx * 0.6;
    const z = b.z + fz * 0.6;
    const y = b.y + (e.genome ? e.genome.shoulderY : 1.5);
    const dx = p.x - x;
    const dz = p.z - z;
    const l = Math.hypot(dx, dz) || 1;
    const mesh = e.genome ? buildWindMesh(e.genome.fx.main, e.genome.fx.second) : buildWindMesh();
    if (e.genome && e.genome.fx.shape !== 'ring') mesh.add(buildFxProjectile(e.genome.fx, e.genome.seed, 0.12));
    this.host.fx.add(mesh);
    this.winds.push({ x, y, z, vx: (dx / l) * FANMAN.speed, vz: (dz / l) * FANMAN.speed, life: FANMAN.maxRange / FANMAN.speed + 1, mesh, kind: 'fanman', damage: e.genome?.damage, color: e.genome?.fx.second, snd: e.genome?.sound, by: e });
    this.say(e.genome?.sound, 'whoosh', this.panTo(b.x, b.z), dist);
  }

  private updateWinds(dt: number): void {
    const p = this.host.player;
    for (let i = this.winds.length - 1; i >= 0; i--) {
      const w = this.winds[i];
      w.life -= dt;
      // The ball drifts down toward chest height so it can be jumped over only barely.
      const ty = p.y + 1.0;
      if (w.kind === 'fanman') w.y += Math.max(-1, Math.min(1, ty - w.y)) * dt * 0.8;
      const sp = Math.hypot(w.vx, w.vz);
      const step = sp * dt;
      const wall = this.host.rayWorld(w.x, w.y, w.z, w.vx / sp, 0, w.vz / sp, step + 0.4);
      const hitPlayer = Math.hypot(p.x - w.x, p.z - w.z) < 0.85 && w.y > p.y - 0.3 && w.y < p.y + 2.1;
      if (hitPlayer) {
        const met = this.host.onRangedHit(w.kind, w.damage ?? (w.kind === 'witch' ? GUST.damage : ENTITIES.fanman.damage), [-w.vx, -w.vz], () => {
          const mesh = w.mesh;
          w.mesh = new THREE.Group();
          return { mesh, x: w.x, y: w.y, z: w.z, vx: w.vx, vy: 0, vz: w.vz, r: 0.6, color: w.color ?? 0xd8f4ff, push: 30, by: w.by.body, drop: (m) => disposeEntityMesh(m as THREE.Group) };
        });
        // Thrown far aside, along the way the wind was going.
        if (!met) p.knock(w.vx, w.vz, w.kind === 'witch' ? GUST.knock : FANMAN.knock, w.kind === 'witch' ? GUST.lift : FANMAN.lift);
        this.spark(w.x, w.y, w.z, w.color ?? 0xd8f4ff, 22, 0.35);
        this.say(w.snd, 'whoosh', this.panTo(w.x, w.z), 0);
      } else if (wall !== null) this.spark(w.x, w.y, w.z, w.color ?? 0xd8f4ff, 10, 0.3);
      if (hitPlayer || wall !== null || w.life <= 0) {
        disposeEntityMesh(w.mesh);
        this.winds.splice(i, 1);
        continue;
      }
      w.x += w.vx * dt;
      w.z += w.vz * dt;
      const [rx, rz] = this.host.toRender(w.x, w.z);
      w.mesh.position.set(rx, w.y, rz);
      w.mesh.rotation.y += dt * 9;
      w.mesh.rotation.x += dt * 5;
    }
  }

  /** Giant: tear up a boulder and hurl it in an arc at where the player stands; a red ring marks the spot. */
  private hurl(e: Entity, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const x = b.x + fx * 1.2;
    const z = b.z + fz * 1.2;
    const y = b.y + 6.2;
    const tx = p.x;
    const tz = p.z;
    const ty = this.groundAt(tx, tz, p.y + 1.5);
    const flight = Math.max(1.3, Math.min(3, Math.hypot(tx - x, tz - z) / BOULDER.speed));
    const g = 18;
    const mesh = e.genome ? buildFxProjectile(e.genome.fx, e.genome.seed, 0.7) : buildBoulderMesh();
    this.host.fx.add(mesh);
    const ring = new THREE.Group();
    const mat = new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0xff2a10, transparent: true, opacity: 0.35, side: THREE.DoubleSide, depthWrite: false });
    const disc = new THREE.Mesh(new THREE.CircleGeometry(BOULDER.radius, 40), mat);
    disc.rotation.x = -Math.PI / 2;
    const edge = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0xff4020, transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false }));
    edge.rotation.x = -Math.PI / 2;
    edge.scale.setScalar(BOULDER.radius);
    ring.add(disc, edge);
    // A warning: drawn over the ground even on slopes (a flat disc would sink into a hillside).
    for (const m of [mat, edge.material as THREE.MeshBasicMaterial]) m.depthTest = false;
    ring.traverse((o) => (o.renderOrder = 6));
    const [rx, rz] = this.host.toRender(tx, tz);
    ring.position.set(rx, ty + 0.24, rz);
    this.host.fx.add(ring);
    this.boulders.push({ x, y, z, vx: (tx - x) / flight, vy: (ty + 0.6 - y + 0.5 * g * flight * flight) / flight, vz: (tz - z) / flight, tx, ty, tz, t: 0, flight, mesh, ring, colors: e.genome ? [e.genome.fx.main, e.genome.fx.second] : undefined, snd: e.genome?.sound });
    e.actT = 0.9;
    this.say(e.genome?.sound, 'groan', this.panTo(b.x, b.z), dist);
  }

  private updateBoulders(dt: number): void {
    const g = 18;
    for (let i = this.boulders.length - 1; i >= 0; i--) {
      const r = this.boulders[i];
      r.t += dt;
      const sp = Math.hypot(r.vx, r.vy, r.vz) || 1;
      const wall = this.host.rayWorld(r.x, r.y, r.z, r.vx / sp, r.vy / sp, r.vz / sp, sp * dt + 0.6);
      r.x += r.vx * dt;
      r.y += r.vy * dt;
      r.z += r.vz * dt;
      r.vy -= g * dt;
      const landed = r.t >= r.flight || (r.vy < 0 && r.y <= r.ty + 0.6);
      // The ring grows brighter as the boulder comes down.
      const k = Math.min(1, r.t / r.flight);
      const [disc, edge] = r.ring.children as THREE.Mesh[];
      (disc.material as THREE.MeshBasicMaterial).opacity = 0.18 + 0.4 * k;
      (edge.material as THREE.MeshBasicMaterial).opacity = Math.sin(r.t * (8 + 20 * k)) > -0.3 ? 0.95 : 0.4;
      if (landed || (wall !== null && r.t > 0.3)) {
        this.crush(r.x, Math.min(r.y, r.ty + 0.6) - 0.6, r.z, [-r.vx, -r.vz], r.colors, r.snd);
        disposeEntityMesh(r.mesh);
        disposeEntityMesh(r.ring);
        this.boulders.splice(i, 1);
        continue;
      }
      const [rx, rz] = this.host.toRender(r.x, r.z);
      r.mesh.position.set(rx, r.y, rz);
      r.mesh.rotation.x += dt * 3;
      r.mesh.rotation.z += dt * 2;
    }
  }

  /** The boulder lands: damage and knockback around it (the player and entities, giants excepted). */
  private crush(x: number, y: number, z: number, way: Side, colors?: [number, number], snd?: ChimeraSound): void {
    const p = this.host.player;
    this.spark(x, y + 0.5, z, colors?.[0] ?? 0x8a8070, 50, 0.6);
    this.spark(x, y + 0.3, z, colors?.[1] ?? 0xc8b898, 20, 0.35);
    const d = Math.hypot(p.x - x, p.z - z);
    this.say(snd, 'stomp', this.panTo(x, z), d);
    if (d < BOULDER.radius && Math.abs(p.y - y) < 2.5) {
      const k = 1 - d / BOULDER.radius;
      if (!this.host.onRangedHit('giant', BOULDER.damage * (0.5 + 0.5 * k), d < 1.5 ? way : [x - p.x, z - p.z])) p.knock(p.x - x || 0.01, p.z - z, BOULDER.knock * (0.5 + 0.5 * k), 3 + 3 * k);
    }
    for (const e of this.entities) {
      if (e.kind === 'giant' || e.brain.hp <= 0) continue;
      const de = this.gap(e, x, z);
      if (de >= BOULDER.radius || Math.abs(e.body.y - y) > 2.5) continue;
      e.flash = 1;
      if (hurt(e.brain, BOULDER.damage)) this.fell(e);
      e.body.knock(e.body.x - x || 0.01, e.body.z - z, BOULDER.knock, 3);
    }
  }

  /** Witch: raise the staff and send gusts out in eight directions. */
  private gust(e: Entity, dist: number): void {
    const b = e.body;
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + b.yaw;
      const vx = Math.sin(a) * GUST.speed;
      const vz = Math.cos(a) * GUST.speed;
      const mesh = e.genome ? buildWindMesh(e.genome.fx.second, e.genome.fx.main) : buildWindMesh();
      this.host.fx.add(mesh);
      this.winds.push({ x: b.x + Math.sin(a) * 0.6, y: b.y + 1.1, z: b.z + Math.cos(a) * 0.6, vx, vz, life: GUST.range / GUST.speed, mesh, kind: 'witch', color: e.genome?.fx.main, snd: e.genome?.sound, by: e });
    }
    this.spark(b.x, b.y + 1.2, b.z, e.genome?.fx.second ?? 0xd8f4ff, 30, 0.4);
    e.actT = 0.6;
    e.flash = 0.4;
    this.say(e.genome?.sound, 'whoosh', this.panTo(b.x, b.z), dist);
  }

  private lasers = new Map<Entity, THREE.Mesh>();
  private aimDirs = new Map<Entity, [number, number, number]>();

  /**
   * Peeker: a red laser from its rifle-head toward you while it aims. It
   * follows you until it locks (PEEKER.lock), blinks, then the round flies
   * along the locked line - step aside the moment the laser stops moving.
   */
  private aimLaser(e: Entity, aim: number | undefined, snipe: boolean, dist: number): void {
    const b = e.body;
    const p = this.host.player;
    let laser = this.lasers.get(e);
    if (aim === undefined) {
      if (laser) laser.visible = false;
      return;
    }
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    const sc = e.genome?.scale ?? 1;
    const ox = b.x + fx * 1.15 * sc; // the muzzle
    const oy = b.y + (e.genome ? e.genome.shoulderY + 0.15 * sc : 1.62);
    const oz = b.z + fz * 1.15 * sc;
    let dir = this.aimDirs.get(e);
    if (!dir || aim < PEEKER.lock) {
      const dx = p.x - ox;
      const dy = p.y + 1.2 - oy;
      const dz = p.z - oz;
      const l = Math.hypot(dx, dy, dz) || 1;
      dir = [dx / l, dy / l, dz / l];
      this.aimDirs.set(e, dir);
      if (aim === 0) this.say(e.genome?.sound, 'aim', this.panTo(b.x, b.z), dist);
    }
    const wall = this.host.rayWorld(ox, oy, oz, dir[0], dir[1], dir[2], 90);
    const len = wall ?? 90;
    if (snipe) {
      // Does the locked line pass through the player (0.4 m capsule) before a wall?
      const h2 = dir[0] * dir[0] + dir[2] * dir[2] || 1e-6;
      const tc = Math.max(0, ((p.x - ox) * dir[0] + (p.z - oz) * dir[2]) / h2);
      const cx = ox + dir[0] * tc - p.x;
      const cz = oz + dir[2] * tc - p.z;
      const cy = oy + dir[1] * tc;
      if (Math.hypot(cx, cz) < 0.4 && cy > p.y - 0.1 && cy < p.y + 1.9 && tc < len)
        this.host.onRangedHit(e.kind, e.genome?.damage ?? ENTITIES.peeker.damage, [-dir[0], -dir[2]], () => {
          // (Its round is too fast to be seen coming: it is seen going back.)
          const v = ENEMY_SHOT_SPEED * 1.6;
          const mesh = e.genome ? buildFxProjectile(e.genome.fx, e.genome.seed, 0.09) : new THREE.Mesh(this.shotGeo, new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.95 }));
          return { mesh, x: p.x, y: cy, z: p.z, vx: dir[0] * v, vy: dir[1] * v, vz: dir[2] * v, r: 0.12, color: e.genome?.fx.main ?? 0xfff0c0, by: e.body, drop: (m) => disposeEntityMesh(m as THREE.Group) };
        });
      const [rx, rz] = this.host.toRender(ox, oz);
      this.beam(new THREE.Vector3(rx, oy, rz), [ox + dir[0] * len, oy + dir[1] * len, oz + dir[2] * len], e.genome?.fx.main ?? 0xfff0c0);
      this.spark(ox, oy, oz, 0xffe0a0, 6, 0.12);
      this.say(e.genome?.sound, 'snipe', this.panTo(b.x, b.z), dist);
      this.aimDirs.delete(e);
      e.flash = 0.5;
      if (laser) laser.visible = false;
      return;
    }
    if (!laser) {
      laser = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0xff2020, transparent: true, opacity: 0.4, depthWrite: false }));
      this.host.fx.add(laser);
      this.lasers.set(e, laser);
    }
    const [rx, rz] = this.host.toRender(ox, oz);
    const start = new THREE.Vector3(rx, oy, rz);
    const end = new THREE.Vector3(rx + dir[0] * len, oy + dir[1] * len, rz + dir[2] * len);
    laser.visible = true;
    laser.position.copy(start).lerp(end, 0.5);
    laser.scale.set(0.6, 0.6, len);
    laser.lookAt(end);
    const locked = aim >= PEEKER.lock;
    (laser.material as THREE.MeshBasicMaterial).opacity = locked ? (Math.sin(performance.now() * 0.05) > 0 ? 0.95 : 0.3) : 0.25 + 0.45 * aim;
  }

  /** Witch: mark the ground under the player; lightning falls there shortly after. */
  private cast(e: Entity, dist: number): void {
    const p = this.host.player;
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: e.genome?.fx.warn ?? 0x9ad8ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    this.host.fx.add(ring);
    this.strikes.push({ x: p.x, y: p.y, z: p.z, t: WITCH.warn, warn: WITCH.warn, radius: WITCH.radius, damage: e.genome?.damage ?? ENTITIES.witch.damage, stun: 0, owner: 'witch', def: null, ring, bolt: null, colors: e.genome ? [e.genome.fx.warn, e.genome.fx.main] : undefined, snd: e.genome?.sound });
    e.flash = 0.6;
    this.say(e.genome?.sound, 'zap', this.panTo(p.x, p.z), 0);
    void dist;
  }

  private updateStrikes(dt: number): void {
    const p = this.host.player;
    for (let i = this.strikes.length - 1; i >= 0; i--) {
      const s = this.strikes[i];
      const before = s.t;
      s.t -= dt;
      const [rx, rz] = this.host.toRender(s.x, s.z);
      s.ring.position.set(rx, s.y + 0.04, rz);
      const ringMat = s.ring.material as THREE.MeshBasicMaterial;
      if (s.t > 0) {
        // Warning: the ring brightens and pulses faster as the strike nears.
        const k = 1 - s.t / s.warn;
        ringMat.opacity = 0.35 + 0.5 * k * (0.6 + 0.4 * Math.sin(k * 40));
        s.ring.scale.setScalar(s.radius);
      } else if (before > 0) {
        // Strike.
        const bolt = new THREE.Mesh(this.boltGeo, new THREE.MeshBasicMaterial({ color: s.colors?.[1] ?? 0xeaf6ff, transparent: true, opacity: 1, depthWrite: false }));
        bolt.position.set(rx, s.y + 15, rz);
        this.host.fx.add(bolt);
        s.bolt = bolt;
        this.spark(s.x, s.y + 0.5, s.z, s.colors?.[1] ?? 0xbfe6ff, 60, 0.35);
        const d = Math.hypot(p.x - s.x, p.z - s.z);
        this.say(s.snd, 'thunder', this.panTo(s.x, s.z), d);
        if (s.owner === 'witch' && d < s.radius && Math.abs(p.y - s.y) < 3) this.host.onRangedHit('witch', s.damage, d < 1 ? null : [s.x - p.x, s.z - p.z]);
        for (const e of this.entities) {
          // Lightning hurts anything standing in it (a witch is not hurt by its own kind's spell).
          if (e.brain.hp <= 0 || (s.owner === 'witch' && e.kind === 'witch')) continue;
          if (this.gap(e, s.x, s.z) >= s.radius || Math.abs(e.body.y - s.y) > 3) continue;
          if (s.def) this.damage(e, s.def, s.damage, false, [e.body.x, e.body.y + 1, e.body.z]);
          else if (hurt(e.brain, s.damage)) this.fell(e); // counts like every other kill
          if (s.stun > 0) e.brain.stunT = Math.max(e.brain.stunT, s.stun);
        }
      } else {
        const f = Math.max(0, 1 + s.t / 0.35);
        ringMat.opacity = 0.8 * f;
        if (s.bolt) {
          s.bolt.position.set(rx, s.y + 15, rz);
          (s.bolt.material as THREE.MeshBasicMaterial).opacity = f * (0.6 + 0.4 * Math.random());
          s.bolt.scale.x = s.bolt.scale.z = 0.6 + Math.random() * 0.8;
        }
        if (f <= 0) {
          ringMat.dispose();
          s.ring.removeFromParent();
          if (s.bolt) {
            (s.bolt.material as THREE.Material).dispose();
            s.bolt.removeFromParent();
          }
          this.strikes.splice(i, 1);
        }
      }
    }
  }

  // ----------------------------------------------------------- the staff --

  private aimRing: THREE.Mesh | null = null;

  /** Show the staff's magic circle on the ground at (x, y, z), or hide it (null). */
  showSpellCircle(at: [number, number, number] | null, radius = 3.5): void {
    if (!at) {
      if (this.aimRing) this.aimRing.visible = false;
      return;
    }
    if (!this.aimRing) {
      this.aimRing = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: 0xd8a8ff, transparent: true, opacity: 0.7, side: THREE.DoubleSide, depthWrite: false }));
      this.aimRing.rotation.x = -Math.PI / 2;
      this.host.fx.add(this.aimRing);
    }
    const [rx, rz] = this.host.toRender(at[0], at[2]);
    this.aimRing.visible = true;
    this.aimRing.position.set(rx, at[1] + 0.05, rz);
    this.aimRing.scale.setScalar(radius);
    this.aimRing.rotation.z += 0.03;
    (this.aimRing.material as THREE.MeshBasicMaterial).opacity = 0.55 + 0.25 * Math.sin(performance.now() * 0.008);
  }

  /** The player's lightning: falls `def.spell.delay` s later on the circle, hurts and stuns entities only. */
  castPlayerStrike(def: WeaponDef, at: [number, number, number], quiet = false): void {
    const sp = def.spell!;
    const ring = new THREE.Mesh(this.ringGeo, new THREE.MeshBasicMaterial({ color: def.fx?.color ?? 0xd8a8ff, transparent: true, opacity: 0.0, side: THREE.DoubleSide, depthWrite: false }));
    ring.rotation.x = -Math.PI / 2;
    this.host.fx.add(ring);
    this.strikes.push({ x: at[0], y: at[1], z: at[2], t: sp.delay, warn: sp.delay, radius: sp.radius, damage: sp.damage, stun: sp.stun, owner: 'player', def, ring, bolt: null, colors: def.fx && [def.fx.color, def.fx.second] });
    if (!quiet) this.host.audio.entityVoice('zap', 0, 0);
  }

  /** The staff's bolt: an instant beam from the orb to what it hit. */
  beam(from: THREE.Vector3, to: [number, number, number], color = 0xe0b8ff): void {
    const [tx, tz] = this.host.toRender(to[0], to[2]);
    const end = new THREE.Vector3(tx, to[1], tz);
    const len = from.distanceTo(end);
    if (len < 0.05) return;
    const mesh = new THREE.Mesh(this.beamGeo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.9, depthWrite: false }));
    mesh.position.copy(from).lerp(end, 0.5);
    mesh.scale.set(1, 1, len);
    mesh.lookAt(end);
    this.host.fx.add(mesh);
    this.beams.push({ mesh, t: 0.12 });
    this.spark(to[0], to[1], to[2], color === 0xe0b8ff ? 0xd8a8ff : color, 3, 0.2);
  }

  private laserMesh: THREE.Group | null = null;
  private laserHitT = 0;

  /**
   * The laser gun, one frame of it: a beam from the muzzle (`from`, render
   * space) along the aim; whatever it touches takes damage-per-second x dt
   * (more on the head). Returns the world point it reaches.
   */
  laserBeam(def: WeaponDef, o: [number, number, number], d: [number, number, number], dt: number, from: THREE.Vector3): [number, number, number] {
    const h = this.castRay(o[0], o[1], o[2], d[0], d[1], d[2], def.range);
    const t = h ? h.t : def.range;
    const end: [number, number, number] = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t];
    if (h?.entity) this.hidden = 0;
    if (h?.entity && h.entity.brain.guard !== 0 && !this.turned(h.entity, def, end, 0.4)) {
      const e = h.entity;
      if (this.drink && e.kind !== 'bot') this.host.onLeech(def.damage * dt * this.drink);
      const dead = hurt(e.brain, def.damage * dt * (h.head ? def.headMultiplier : 1) * this.might);
      e.flash = Math.max(e.flash, 0.6);
      this.laserHitT -= dt;
      if (dead) {
        this.host.onHit(h.head, true);
        this.fell(e);
      } else if (this.laserHitT <= 0) {
        // A hit marker now and then while it burns (not every frame).
        this.laserHitT = 0.15;
        this.host.onHit(h.head, false);
        if (def.fx) this.perks(e, def, def.damage * 0.15, end);
      }
    }
    if (h && Math.random() < dt * 40) this.spark(end[0] - d[0] * 0.05, end[1] - d[1] * 0.05, end[2] - d[2] * 0.05, def.fx?.color ?? 0x9ff6ff, 2, 0.15);
    // The beam itself: a bright core inside a soft glow, flickering a little.
    if (!this.laserMesh) {
      const g = new THREE.Group();
      const core = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1, 6, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0xe8ffff, transparent: true, opacity: 0.95, depthWrite: false }));
      const glow = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.04, 1, 8, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5), new THREE.MeshBasicMaterial({ color: 0x4fe6ff, transparent: true, opacity: 0.35, depthWrite: false, blending: THREE.AdditiveBlending }));
      g.add(core, glow);
      this.laserMesh = g;
      this.host.fx.add(g);
    }
    const [tx, tz] = this.host.toRender(end[0], end[2]);
    const tgt = new THREE.Vector3(tx, end[1], tz);
    const len = from.distanceTo(tgt);
    const g = this.laserMesh;
    ((g.children[1] as THREE.Mesh).material as THREE.MeshBasicMaterial).color.setHex(def.fx?.color ?? 0x4fe6ff);
    g.visible = true;
    g.position.copy(from);
    g.lookAt(tgt);
    g.scale.set(0.85 + Math.random() * 0.3, 0.85 + Math.random() * 0.3, Math.max(0.01, len));
    return end;
  }

  /** The laser stops: hide the beam. */
  laserOff(): void {
    if (this.laserMesh) this.laserMesh.visible = false;
  }

  private beams: Array<{ mesh: THREE.Mesh; t: number }> = [];
  private beamGeo = new THREE.BoxGeometry(0.035, 0.035, 1);

  private updateBeams(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.t -= dt;
      (b.mesh.material as THREE.MeshBasicMaterial).opacity = Math.max(0, b.t / 0.12) * 0.9;
      if (b.t <= 0) {
        (b.mesh.material as THREE.Material).dispose();
        b.mesh.removeFromParent();
        this.beams.splice(i, 1);
      }
    }
  }

  /** Giant stomp: a shockwave around its feet. */
  private stomp(e: Entity, dist: number): void {
    const b = e.body;
    const fx = -Math.sin(b.yaw);
    const fz = -Math.cos(b.yaw);
    this.spark(b.x + fx * 1.2, b.y + 0.2, b.z + fz * 1.2, e.genome?.fx.main ?? 0x9a9080, 40, 0.4);
    this.say(e.genome?.sound, 'stomp', this.panTo(b.x, b.z), Math.max(0, dist - 10));
    const p = this.host.player;
    const reach = e.genome ? chimeraReach(e.genome) : GIANT.reach;
    if (dist < reach + 1.2 && Math.abs(p.y - b.y) < 3) this.host.onPlayerHit(e.kind, e.genome?.damage ?? ENTITIES.giant.damage, [b.x - p.x, b.z - p.z], e.name);
  }

  private updateFx(dt: number): void {
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.t -= dt;
      const [rx, rz] = this.host.toRender(s.x, s.z);
      s.mesh.position.set(rx, s.y, rz);
      const f = Math.max(0, s.t / s.life);
      (s.mesh.material as THREE.MeshBasicMaterial).opacity = f;
      s.mesh.scale.setScalar(s.size * (1 + (1 - f) * 1.5));
      if (s.t <= 0) {
        (s.mesh.material as THREE.Material).dispose();
        s.mesh.removeFromParent();
        this.sparks.splice(i, 1);
      }
    }
  }
}
