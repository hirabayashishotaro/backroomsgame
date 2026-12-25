/**
 * Boss fights: how a boss moves and chooses, and everything its techniques
 * put into the arena - marked ground, shockwaves, shots, sweeping beams,
 * pulls, a chasing light. The techniques are generator scripts (bossMoves.ts)
 * that yield the seconds to wait.
 *
 * Every attack is announced: ground lights up before it is struck, beams
 * appear thin before they burn, shots can be seen coming.
 */
import * as THREE from 'three';
import type { PlayerController } from '../player/controller';
import type { AudioSystem, EntityVoiceKind } from '../systems/audio';
import { BOOST, HASTE, MAX_HIT, REST, bossDef, LOW, inZone, phaseOf, pickMove, struckBy, touches, type BossDef, type BossId, type Situation, type ZoneShape } from './bossDefs';
import { dive } from './bossGunnerMoves';
import { buildSaucer } from './bossGunner';
import { enterElder, turnElder } from './bossElderMoves';
import { formOf, setForm } from './bossElder';
import { enterEmperor, turnEmperor } from './bossEmperorMoves';
import { enterGriffin, turnGriffin } from './bossGriffinMoves';
import { enterShade, shadeAtEase, turnShade } from './bossShadeMoves';
import { enterSage } from './bossSageMoves';
import { applyPose, buildBossMesh, posesOf, type Pose } from './bossModels';
import { movesOf } from './bossMoves';

/** Something that flies and was met by a perfect guard: it goes back the way it came, as it is. */
export interface Flung {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  /** Half its width, its colour, and how far its burst reaches (0: none). */
  r: number;
  color: number;
  burst?: number;
  /** Throws what it strikes. */
  push?: number;
  /** Who sent it. */
  by?: { x: number; z: number };
  drop: (mesh: THREE.Object3D) => void;
}
/** Where a blow comes from (seen from you; null: from above), and what hands over the ball if it is one. */
export type Side = readonly [number, number] | null;
export type Ball = () => Flung;

export interface BossHost {
  fx: THREE.Object3D;
  player: PlayerController;
  audio: AudioSystem;
  toRender: (x: number, z: number) => [number, number];
  rayWorld: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) => number | null;
  round: () => number;
  /** True: met by a perfect guard. */
  hurt: (damage: number, from?: Side, ball?: Ball) => boolean | void;
  /** What comes from there now would be met by a perfect guard. */
  catches?: (from: Side) => boolean;
  spark: (x: number, y: number, z: number, color: number, size?: number, life?: number) => void;
}

/** Something a technique can strike: the player - or, when a relic uses the technique, an enemy (relicCast.ts). */
export interface Mark {
  x: number;
  y: number;
  z: number;
  /** Half its width beyond a person's, and its height. */
  r: number;
  h: number;
  grounded: boolean;
}

export type Script = Generator<number, void, unknown>;

/** Gliding along a line (a dash, a jump, a hop aside). */
interface Glide {
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  t: number;
  dur: number;
  /** Height of the arc (m). */
  hop: number;
  /** Damage on contact (0 = none). */
  dmg: number;
}

/** Everything a script may read or change about its boss. */
export interface Boss {
  id: BossId;
  def: BossDef;
  mesh: THREE.Group;
  x: number;
  y: number;
  z: number;
  yaw: number;
  t: number;
  phase: number;
  script: Script | null;
  wait: number;
  rest: number;
  recent: string[];
  /** The technique under way, or null. */
  move: string | null;
  poseName: string;
  pose: Pose;
  poseRate: number;
  walk: number;
  speed: number;
  glide: Glide | null;
  /** Keeps turning toward the player during the script. */
  track: boolean;
  /** Orbiting / side-stepping direction and its timer. */
  side: number;
  sideT: number;
  still: number;
  far: number;
  px: number;
  pz: number;
  alpha: number;
  /** Fading out and in (the saint's veil). */
  ghost: number;
  flash: number;
  dying: number;
  /** Seconds left of its raised strength. */
  boost: number;
  /** Footwork (agile ones): dodges in hand, seconds left of the one under way, its pose, time until the next side-step. */
  wits: number;
  dodge: number;
  dodgePose: string;
  hopT: number;
  /** Seconds left of a body of gold: hardly anything hurts it. */
  guard: number;
  /** How often it has been wounded (for a stance that answers). */
  struck?: number;
  /** How it moved since the last frame, in its own frame (right, forward; m/s). */
  dir: [number, number];
  ox: number;
  oz: number;
  /** Its flying saucer (world position of the deck, where it is bound for, its speed), and whether it stands on it. */
  saucer: { mesh: THREE.Group; x: number; y: number; z: number; tx: number; ty: number; tz: number; v: number; /** 0 = in the middle of the deck, 1 = on the rim, towards you. */ rim: number } | null;
  riding: boolean;
  /** Acts this much faster (a relic's echo). */
  tempo?: number;
}

/** Dodges an agile boss has in hand, seconds to get one back, how long one lasts (it cannot be hit), and the pause after it. */
export const DODGE = { max: 3, regain: 1.3, time: 0.34, gap: 0.14, near: 3.5 };

export interface ZoneOpts extends ZoneShape {
  warn: number;
  dmg: number;
  knock?: number;
  up?: number;
  color?: number;
  /** An object that falls onto it, or rises out of it, as it strikes. */
  prop?: () => THREE.Object3D;
  motion?: 'fall' | 'rise' | 'lob';
  /** 'lob': grows here for the first `hold` (0..1) of the warning, then flies over and blows up. */
  from?: [number, number, number];
  hold?: number;
  /** 'lob': size of the thing in flight (1 = LOB_R). */
  fly?: number;
  /** Where its object stands (default: the zone's own point). */
  centre?: [number, number];
  /** Called when it strikes. */
  then?: () => void;
  snd?: EntityVoiceKind | null;
  /**
   * How high it reaches (m; SKY = all the way). Left out: what keeps to the
   * ground clears at LOW; with an object, as high as that is; 'lob' is a ball.
   */
  top?: number;
}
interface Zone extends ZoneOpts {
  /** Its object's height and half width; whom that has struck on its way; its height a frame ago. */
  objH: number;
  objR: number;
  hit: Set<unknown>;
  was: number;
  /** Faint walls that show how high it reaches. */
  wall: THREE.Mesh | null;
  t: number;
  g: THREE.Group;
  fill: THREE.Mesh;
  edge: THREE.Mesh;
  obj: THREE.Object3D | null;
  /** Thrown back in flight. */
  gone?: boolean;
  struck: boolean;
}

interface Wave {
  x: number;
  z: number;
  r: number;
  speed: number;
  max: number;
  dmg: number;
  /** Whom it has already passed. */
  hit: Set<unknown>;
  delay: number;
  mesh: THREE.Group;
}

export interface ShotOpts {
  x: number;
  y: number;
  z: number;
  /** Direction (yaw) and speed; `aim` = fly at the player when it leaves. */
  yaw?: number;
  aim?: boolean;
  /** With `aim`: this far to the side (rad). */
  off?: number;
  /** Stays this high over the ground (it rolls or walks). */
  low?: boolean;
  /** Can be shot down: hits it takes. */
  pop?: number;
  speed: number;
  dmg: number;
  r: number;
  life: number;
  mesh: THREE.Object3D;
  /** Waits in place first (s). */
  delay?: number;
  /** Turns toward the player (rad/s). */
  home?: number;
  /** Swerves from side to side (m, rad/s). */
  weave?: [number, number];
  color: number;
  /** Radius of the burst where it ends (0 = none). */
  burst?: number;
  spin?: number;
}
interface Shot extends ShotOpts {
  vx: number;
  vy: number;
  vz: number;
  t: number;
  gone: boolean;
}

export interface BeamOpts {
  yaw: number;
  /** Turning speed (rad/s) once it burns. */
  turn: number;
  warn: number;
  dur: number;
  len: number;
  w: number;
  y: number;
  dmg: number;
  color: number;
  /** Low enough to jump over. */
  low?: boolean;
}
interface Beam extends BeamOpts {
  /** How steeply it climbs (m per m along the ground): it follows how high you are, a little late. */
  slope: number;
  t: number;
  boss: Boss;
  mesh: THREE.Mesh;
}

/** Something that only fades: an after-image, a glowing trace on the ground. */
interface Fade {
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
  t: number;
  life: number;
  /** Stays whole until so many seconds are left. */
  last: number;
}

/** A closing ring of fire: burns whoever stands in the flames (they can be jumped). */
interface Ring {
  x: number;
  z: number;
  r: number;
  /** Closes this fast (m/s) once it burns. */
  speed: number;
  warn: number;
  dmg: number;
  color: number;
  t: number;
  mesh: THREE.Group;
}

/** A double of the boss, made of hair: scripts pose and turn it like the boss itself. */
export interface Double {
  id: BossId;
  mesh: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  /** The pose it goes to, and how fast. */
  want: string;
  rate: number;
  pose: Pose;
  t: number;
  life: number;
}

interface Spot {
  x: number;
  z: number;
  r: number;
  speed: number;
  t: number;
  life: number;
  tick: number;
  mesh: THREE.Group;
}

const WARN = 0xff3a1c;
/** After a boss's hit you cannot be hit again for a moment. */
const MERCY = 0.8;
const Y = 0.13;

/** Radius of the balls that are thrown ('lob'). */
export const LOB_R = 1.5;
/** Things that fall: this long before they land they come into sight, this fast (m/s) - from 20 m up. */
const FALL = { time: 0.45, speed: 45 };
/** How much of a zone's height is drawn (m). */
const WALL_TOP = 14;
/** The sides of a zone, paler toward the top. */
function zoneWall(o: ZoneOpts, top: number, color: number): THREE.Mesh {
  const at: Array<[number, number]> = [];
  if (o.shape === 'line') at.push([-o.w / 2, 0], [-o.w / 2, -o.r], [o.w / 2, -o.r], [o.w / 2, 0], [-o.w / 2, 0]);
  else {
    const w = o.shape === 'fan' ? o.w : Math.PI * 2;
    if (o.shape === 'fan') at.push([0, 0]);
    for (let i = 0; i <= 28; i++) at.push([-Math.sin((i / 28 - 0.5) * w) * o.r, -Math.cos((i / 28 - 0.5) * w) * o.r]);
    if (o.shape === 'fan') at.push([0, 0]);
  }
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color(color);
  const h = Math.min(WALL_TOP, top);
  for (let i = 1; i < at.length; i++) {
    const [[ax, az], [bx, bz]] = [at[i - 1], at[i]];
    for (const [x, y, z] of [[ax, 0, az], [bx, 0, bz], [bx, h, bz], [ax, 0, az], [bx, h, bz], [ax, h, az]]) {
      pos.push(x, y, z);
      col.push(c.r, c.g, c.b, y ? 0.15 : 1);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  return new THREE.Mesh(geo, basic(0xffffff, 0, { vertexColors: true }));
}
const fadeTree = (o: THREE.Object3D, k: number) =>
  o.traverse((c) => {
    const m = (c as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
    if (m) m.opacity = (m.userData.base ??= m.opacity) * k;
  });

const basic = (color: number, opacity: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, ...o });

export function disposeTree(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  o.removeFromParent();
}

const paceOf = (b: Boss) => (b.def.pace?.haste ?? HASTE)[b.phase];
const keepOf = (b: Boss) => b.def.pace?.keep[b.phase] ?? b.def.keep;
const hasteOf = (b: Boss) => (b.tempo ? HASTE[b.phase] : paceOf(b)) * (b.tempo ?? 1) * (b.boost > 0 ? BOOST.haste : 1);

/** The top of its body over its feet (m). */
const tallOf = (b: Boss) => Math.max(...b.def.hitboxes.map((h) => h.y1));

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

export class BossSystem {
  readonly zones: Zone[] = [];
  readonly waves: Wave[] = [];
  readonly shots: Shot[] = [];
  readonly beams: Beam[] = [];
  readonly spots: Spot[] = [];
  readonly fades: Fade[] = [];
  readonly rings: Ring[] = [];
  readonly doubles: Double[] = [];
  /** Pull toward a point: seconds left, strength (m/s). */
  private pulls: Array<{ boss: Boss | null; x: number; z: number; t: number; v: number }> = [];
  protected mercy = 0;
  /** The one that fights now. */
  private boss: Boss | null = null;
  /** Developer: use only this technique (null = choose by the situation). */
  only: string | null = null;
  /** What every hit is multiplied by now (a boss with raised strength). */
  protected power = 1;
  /** How much faster it acts now (its phase): warnings shorten with the scripts, so they stay together. */
  protected haste = 1;

  /** The boss itself, not an echo of it in your hand (relicCast.ts). */
  readonly real: boolean = true;

  constructor(readonly host: BossHost) {}

  private readonly you: Mark = { x: 0, y: 0, z: 0, r: 0, h: 1.8, grounded: true };

  /** Everyone the techniques can strike. */
  protected targets(): Mark[] {
    const { x, y, z, grounded } = this.host.player;
    return [Object.assign(this.you, { x, y, z, grounded })];
  }

  /** One of them is struck. */
  protected strike(_m: Mark, dmg: number, kx: number, kz: number, knock: number, up: number, from?: Side, ball?: Ball): void {
    this.hit(dmg, kx, kz, knock, up, from, ball);
  }

  /** One of them is drawn along (unit direction, m/s). */
  protected tug(_m: Mark, dx: number, dz: number, v: number, dt: number): void {
    // (Ground drag is 6/s: this settles at v.)
    this.host.player.kx += dx * v * 6 * dt;
    this.host.player.kz += dz * v * 6 * dt;
  }

  create(id: BossId, x: number, z: number): Boss {
    const def = bossDef(id);
    const mesh = buildBossMesh(id);
    this.host.fx.add(mesh);
    const p = this.host.player;
    const b: Boss = { id, def, mesh, x, y: 0, z, yaw: Math.atan2(-(p.x - x), -(p.z - z)), t: 0, phase: 0, script: null, wait: 0, rest: 1.6, recent: [], move: null, poseName: 'roar', pose: {}, poseRate: 5, walk: 0, speed: 0, glide: null, track: true, side: 1, sideT: 3, still: 0, far: 0, px: p.x, pz: p.z, alpha: 0, ghost: 1, flash: 0, dying: -1, boost: 0, wits: def.dodges ?? DODGE.max, dodge: 0, dodgePose: 'duck', hopT: 1.5, guard: 0, dir: [0, 0], ox: x, oz: z, saucer: null, riding: false };
    if (id === 'gunner') {
      const saucer = buildSaucer();
      mesh.add(saucer);
      b.saucer = { mesh: saucer, x, y: 16, z, tx: x, ty: 7, tz: z, v: 9, rim: 1 };
      this.begin(b, 'enter', enter(this, b));
    } else if (id === 'sage') this.begin(b, 'enter', enterSage(this, b));
    else if (id === 'shade') this.begin(b, 'enter', enterShade(this, b));
    else if (id === 'griffin') this.begin(b, 'enter', enterGriffin(this, b));
    else if (id === 'emperor') this.begin(b, 'enter', enterEmperor(this, b));
    else if (id === 'elder') {
      setForm(mesh, 0);
      this.begin(b, 'enter', enterElder(this, b));
    }
    return b;
  }

  clear(): void {
    for (const z of this.zones) disposeTree(z.g), z.obj && disposeTree(z.obj);
    for (const w of this.waves) disposeTree(w.mesh);
    for (const s of this.shots) disposeTree(s.mesh);
    for (const b of this.beams) disposeTree(b.mesh);
    for (const s of this.spots) disposeTree(s.mesh);
    for (const f of this.fades) disposeTree(f.mesh);
    for (const r of this.rings) disposeTree(r.mesh);
    for (const d of this.doubles) disposeTree(d.mesh);
    this.fades.length = this.rings.length = this.doubles.length = 0;
    this.zones.length = this.waves.length = this.shots.length = this.beams.length = this.spots.length = this.pulls.length = 0;
    this.mercy = 0;
    this.power = 1;
  }

  // ------------------------------------------------------------ the boss --

  /** One frame of a boss. `hp` = health left (0..1; 0 = beaten). Returns false once it is gone. */
  update(b: Boss, hp: number, dt: number, stopped = false): boolean {
    const p = this.host.player;
    this.boss = b;
    b.t += dt;
    if (hp <= 0) return this.die(b, dt);
    b.alpha = Math.min(1, b.alpha + dt * 0.8);
    const dx = p.x - b.x;
    const dz = p.z - b.z;
    const dist = Math.hypot(dx, dz) || 0.001;
    const face = Math.atan2(-dx, -dz);
    // How the player is moving about.
    if (Math.hypot(p.x - b.px, p.z - b.pz) > 3.5) {
      b.px = p.x;
      b.pz = p.z;
      b.still = 0;
    } else b.still += dt;
    b.far = dist > 16 ? b.far + dt : Math.max(0, b.far - dt * 2);
    b.speed = 0;
    if (!stopped) {
      b.boost = Math.max(0, b.boost - dt);
      b.guard = Math.max(0, b.guard - dt);
    }
    this.power = b.boost > 0 ? BOOST.power : 1;
    this.haste = hasteOf(b);
    if (b.boost > 0 && Math.random() < dt * 9) this.host.spark(b.x + (Math.random() - 0.5) * 3, b.y + 1 + Math.random() * 5, b.z + (Math.random() - 0.5) * 3, 0xffd34a, 2.5, 0.5);
    if (!stopped) {
      if (b.script) {
        b.wait -= dt * hasteOf(b);
        while (b.script && b.wait <= 0) {
          const r = b.script.next();
          if (r.done) this.endMove(b);
          else b.wait += r.value;
        }
        if (b.track && !b.glide) this.turn(b, face, b.def.agile ? 9 : 2.6, dt);
      } else {
        this.stroll(b, dist, face, dt);
        b.rest -= dt;
        if (b.rest <= 0 && b.alpha >= 1) this.choose(b, hp, dist, face);
      }
    }
    if (b.glide) this.moveGlide(b, dt);
    if (!stopped && b.def.agile) this.footwork(b, dt);
    if (b.saucer) this.flySaucer(b, stopped ? 0 : dt);
    this.keepInside(b);
    // In the air its body strikes whoever is up there with it.
    if (b.y > 1.2 && b.move && b.script && !b.riding && b.ghost > 0.5 && !stopped)
      for (const m of this.targets()) if (m.y > 0.8 && m.y < b.y + tallOf(b) && m.y + m.h > b.y && Math.hypot(m.x - b.x, m.z - b.z) < b.def.body * 0.7 + 0.3) this.strike(m, 16, m.x - b.x, m.z - b.z, 9, 3);
    // Never stand inside it.
    if (!b.glide && b.y < 1 && b.ghost > 0.5 && dist < b.def.body) {
      p.kx += (dx / dist) * 40 * dt;
      p.kz += (dz / dist) * 40 * dt;
    }
    this.render(b, dt);
    return true;
  }

  private choose(b: Boss, hp: number, dist: number, face: number): void {
    const next = phaseOf(hp, b.def.pace?.at);
    if (next > b.phase) {
      b.phase++;
      this.begin(b, 'roar', b.saucer ? regroup(this, b) : b.id === 'elder' && !formOf(b.mesh) ? turnElder(this, b) : b.id === 'shade' && next === 1 ? turnShade(this, b) : b.id === 'griffin' ? turnGriffin(this, b) : b.id === 'emperor' ? turnEmperor(this, b) : roar(this, b));
      return;
    }
    const p = this.host.player;
    const s: Situation = { dist, hp, edge: this.host.round() - Math.hypot(p.x, p.z), behind: Math.abs(wrap(face - b.yaw)) > 1.9, still: b.still, far: b.far, boosted: b.boost > 0 };
    const m = b.def.moves.find((q) => q.id === this.only) ?? pickMove(b.def, s, b.recent, Math.random);
    b.recent.push(m.id);
    if (b.recent.length > 4) b.recent.shift();
    this.begin(b, m.id, movesOf(b.id)[m.id](this, b));
  }

  /** Start a technique (also used by tests and the developer's lab). */
  begin(b: Boss, id: string, script: Script): void {
    b.move = id;
    b.script = script;
    b.wait = 0;
    b.track = true;
  }

  private endMove(b: Boss): void {
    b.script = null;
    b.move = null;
    b.rest = (b.def.pace?.rest ?? REST)[b.phase] * (0.8 + Math.random() * 0.4);
    b.track = true;
    this.pose(b, 'rest', 4);
    if (b.id === 'shade') shadeAtEase(this, b);
  }

  /** Between techniques: keep its favourite distance, circling. */
  private stroll(b: Boss, dist: number, face: number, dt: number): void {
    b.sideT -= dt;
    if (b.sideT <= 0) {
      b.side = -b.side;
      b.sideT = 3 + Math.random() * 4;
    }
    const v = b.def.walk * hasteOf(b);
    if (b.def.cruises) {
      // Always swimming: steer along a wide circle around the player.
      const want = face + b.side * (dist < keepOf(b) ? 1.9 : 1.15);
      const out = Math.hypot(b.x, b.z) > this.host.round() - 9;
      this.turn(b, out ? Math.atan2(b.x, b.z) + b.side * 0.7 : want, 1.5, dt);
      this.step(b, b.yaw, v, dt);
      return;
    }
    if (b.def.agile) return this.runAbout(b, dist, face, v, dt);
    this.turn(b, face, 2.4, dt);
    const gap = dist - keepOf(b);
    const f = Math.abs(gap) < 1.5 ? 0 : Math.sign(gap) * v;
    const dirF = b.yaw;
    if (f) this.step(b, f > 0 ? dirF : dirF + Math.PI, Math.abs(f) * (f > 0 ? 1 : 0.6), dt);
    this.step(b, b.yaw + (Math.PI / 2) * b.side, v * 0.4, dt);
  }

  /** On its toes: runs round you, in and out, with a quick hop now and then. */
  private runAbout(b: Boss, dist: number, face: number, v: number, dt: number): void {
    this.turn(b, face, 9, dt);
    if (b.glide) return;
    const gap = Math.max(-1, Math.min(1, (dist - keepOf(b)) / 3));
    this.step(b, face + b.side * (Math.PI / 2) * (1 - 0.75 * gap), v, dt);
    b.hopT -= dt;
    if (b.hopT <= 0) {
      b.hopT = 1.1 + Math.random() * 1.6;
      if (Math.random() < 0.5) b.side = -b.side;
      this.sidestep(b, face, b.side, 3);
    }
  }

  private sidestep(b: Boss, face: number, side: number, len: number): void {
    const a = face + (side * Math.PI) / 2;
    b.glide = null;
    this.glide(b, b.x - Math.sin(a) * len, b.z - Math.cos(a) * len, 0.24, 0.16);
    // (`side` +1 = to its left.)
    b.dodgePose = side > 0 ? 'dodgeL' : 'dodgeR';
  }

  /**
   * The player shoots along a ray. An agile boss slips aside if it can: it
   * needs a dodge in hand, its feet on the ground, and not to be in the middle
   * of something that holds it (scripts that stop `track`), nor right in front of you.
   */
  playerFires(o: [number, number, number], d: [number, number, number], b: Boss): void {
    this.shootDown(o, d, b);
    if (!b.def.agile || b.dying >= 0 || b.dodge > -DODGE.gap || b.wits < 1 || b.riding || b.y > 0.5 || b.ghost < 0.5 || (b.script && !b.track)) return;
    const [dx, dy, dz] = [b.x - o[0], b.y + 1 - o[1], b.z - o[2]];
    const along = dx * d[0] + dy * d[1] + dz * d[2];
    if (along < DODGE.near) return;
    if (Math.hypot(dx - d[0] * along, dy - d[1] * along, dz - d[2] * along) > 1.3) return;
    b.wits--;
    b.dodge = DODGE.time;
    this.afterimage(b, 0.35);
    const face = this.face(b);
    // Away from the wall, otherwise either way; now and then just under it.
    const a = face + Math.PI / 2;
    const edge = b.x * -Math.sin(a) + b.z * -Math.cos(a);
    const side = Math.hypot(b.x, b.z) > this.host.round() - 5 ? (edge > 0 ? -1 : 1) : Math.random() < 0.5 ? 1 : -1;
    if (Math.random() < 0.25) b.dodgePose = 'duck';
    else this.sidestep(b, face, side, 2.9);
    this.say(b, 'swish', 0.9);
  }

  /** Things of its that can be shot down (big bubbles). */
  private shootDown(o: [number, number, number], d: [number, number, number], b: Boss): void {
    const to = Math.hypot(b.x - o[0], b.z - o[2]);
    for (const s of this.shots) {
      if (!s.pop || s.gone || s.t < (s.delay ?? 0)) continue;
      const [dx, dy, dz] = [s.x - o[0], s.y - o[1], s.z - o[2]];
      const along = dx * d[0] + dy * d[1] + dz * d[2];
      if (along < 0 || Math.hypot(dx - d[0] * along, dy - d[1] * along, dz - d[2] * along) > s.r * 1.15) continue;
      if (along > to + 3 && Math.random() < 0.5) continue;
      if (--s.pop <= 0) {
        s.gone = true;
        this.host.spark(s.x, s.y, s.z, s.color, 18, 0.3);
        this.say(s, 'boom', 1.2);
        return;
      }
    }
  }

  private footwork(b: Boss, dt: number): void {
    b.dodge -= dt;
    b.wits = Math.min(b.def.dodges ?? DODGE.max, b.wits + (dt / DODGE.regain) * paceOf(b));
  }

  private flySaucer(b: Boss, dt: number): void {
    const s = b.saucer!;
    const d = Math.hypot(s.tx - s.x, s.ty - s.y, s.tz - s.z);
    const k = d < 1e-4 ? 1 : Math.min(1, (Math.min(s.v, d * 2.5 + 0.4) * dt) / d);
    s.x += (s.tx - s.x) * k;
    s.y += (s.ty - s.y) * k;
    s.z += (s.tz - s.z) * k;
    s.rim += ((b.riding ? 1 : 0) - s.rim) * Math.min(1, dt * 4);
    if (b.riding) {
      b.x = s.x - Math.sin(b.yaw) * 2.45 * s.rim;
      b.y = s.y + 0.03;
      b.z = s.z - Math.cos(b.yaw) * 2.45 * s.rim;
    }
  }

  private step(b: Boss, yaw: number, v: number, dt: number): void {
    b.x -= Math.sin(yaw) * v * dt;
    b.z -= Math.cos(yaw) * v * dt;
    b.speed = Math.max(b.speed, v);
    b.walk += v * dt * (b.id === 'sage' ? 1.05 : b.id === 'griffin' ? 0.9 : b.id === 'emperor' ? 1 : b.id === 'elder' ? 0.95 : b.def.agile ? 2.3 : b.id === 'clown' ? 1.5 : 1.15);
  }

  protected turn(b: Boss, to: number, rate: number, dt: number): void {
    const d = wrap(to - b.yaw);
    b.yaw = wrap(b.yaw + Math.sign(d) * Math.min(Math.abs(d), rate * hasteOf(b) * dt));
  }

  protected keepInside(b: Boss): void {
    if (b.saucer && b.y > 2) return; // (in the air, over the ring)
    const lim = this.host.round() - b.def.margin;
    const d = Math.hypot(b.x, b.z);
    if (d > lim) {
      b.x *= lim / d;
      b.z *= lim / d;
    }
  }

  protected moveGlide(b: Boss, dt: number): void {
    const g = b.glide!;
    g.t += dt * hasteOf(b);
    const k = Math.min(1, g.t / g.dur);
    b.x = g.x0 + (g.x1 - g.x0) * k;
    b.z = g.z0 + (g.z1 - g.z0) * k;
    b.y = g.hop * 4 * k * (1 - k);
    const v = Math.hypot(g.x1 - g.x0, g.z1 - g.z0) / g.dur;
    b.speed = v;
    b.walk += v * dt * 0.6;
    if (g.dmg > 0 && b.y < 1.2)
      for (const p of this.targets()) {
        if (p.y > b.y + tallOf(b)) continue; // right over it
        const dx = p.x - b.x;
        const dz = p.z - b.z;
        const f = -Math.sin(b.yaw) * dx - Math.cos(b.yaw) * dz;
        const s = Math.cos(b.yaw) * dx - Math.sin(b.yaw) * dz;
        const [front, back] = b.def.length ? b.def.length.map((l) => l * b.def.scale) : [b.def.body, b.def.body];
        if (f < front + p.r && f > -back - p.r && Math.abs(s) < b.def.body * 0.75 + 0.3 + p.r) this.strike(p, g.dmg, Math.cos(b.yaw) * Math.sign(s || 1) - Math.sin(b.yaw) * 0.6, -Math.sin(b.yaw) * Math.sign(s || 1) - Math.cos(b.yaw) * 0.6, 13, 5, [g.x0 - p.x, g.z0 - p.z]);
      }
    if (k >= 1) {
      b.glide = null;
      b.y = 0;
    }
  }

  private die(b: Boss, dt: number): boolean {
    if (b.dying < 0) {
      b.dying = 0;
      b.script = null;
      b.glide = null;
      b.riding = false;
      b.dodge = -1;
      b.guard = 0;
      if (b.saucer) Object.assign(b.saucer, { ty: 40, v: 14 });
      this.clear();
      this.pose(b, 'roar', 2.5);
      this.say(b, 'groan', 0.55);
      this.say(b, 'boom', 0.6);
    }
    b.dying += dt;
    if (b.saucer) this.flySaucer(b, dt);
    b.y = Math.max(0, b.y - dt * 6) - Math.max(0, b.dying - 1) * 0.5;
    b.alpha = Math.max(0, 1 - Math.max(0, b.dying - 0.8) / 2.2);
    if (Math.random() < dt * 14) this.host.spark(b.x + (Math.random() - 0.5) * 3, 0.5 + Math.random() * 4.5, b.z + (Math.random() - 0.5) * 3, Math.random() < 0.5 ? 0xffffff : 0xffd890, 5, 0.7);
    this.render(b, dt);
    return b.dying < 3.1;
  }

  protected render(b: Boss, dt: number): void {
    const want = posesOf(b.id)[b.def.agile && (b.dodge > 0 || (!b.script && b.glide)) ? b.dodgePose : b.poseName] ?? {};
    const k = 1 - Math.exp(-dt * (b.dodge > 0 ? 18 : b.poseRate));
    if (dt > 0) {
      const [vx, vz] = [(b.x - b.ox) / dt, (b.z - b.oz) / dt];
      const q = Math.min(1, dt * 14);
      b.dir[0] += (Math.cos(b.yaw) * vx - Math.sin(b.yaw) * vz - b.dir[0]) * q;
      b.dir[1] += (-Math.sin(b.yaw) * vx - Math.cos(b.yaw) * vz - b.dir[1]) * q;
      b.ox = b.x;
      b.oz = b.z;
    }
    for (const n of new Set([...Object.keys(want), ...Object.keys(b.pose)])) {
      const v = (b.pose[n] ?? 0) + ((want[n] ?? 0) - (b.pose[n] ?? 0)) * k;
      if (Math.abs(v) < 1e-4 && !want[n]) delete b.pose[n];
      else b.pose[n] = v;
    }
    applyPose(b.mesh, b.id, b.pose, b.t, b.walk, b.speed, b.boost > 0, b.dir);
    const [rx, rz] = this.host.toRender(b.x, b.z);
    b.mesh.position.set(rx, b.y, rz);
    b.mesh.rotation.y = b.yaw;
    if (b.saucer) {
      // (It hangs on the boss's own mesh: put it back where it is in the world.)
      const s = b.saucer;
      const [sx, sz] = [s.x - b.x, s.z - b.z];
      const c = b.def.scale;
      s.mesh.position.set((Math.cos(b.yaw) * sx - Math.sin(b.yaw) * sz) / c, (s.y - b.y) / c, (Math.sin(b.yaw) * sx + Math.cos(b.yaw) * sz) / c);
      s.mesh.rotation.y = b.t * 0.5 - b.yaw;
    }
    b.flash = Math.max(0, b.flash - dt * 6);
    const a = b.alpha * b.ghost;
    b.mesh.visible = b.saucer ? b.alpha > 0.01 : a > 0.01;
    b.mesh.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.MeshBasicMaterial;
      mat.userData.base ??= mat.opacity;
      mat.userData.col ??= mat.color.clone();
      mat.opacity = (mat.userData.base as number) * (o.parent?.userData.own ? b.alpha : a);
      mat.color.copy(mat.userData.col as THREE.Color).lerp(RED, b.flash * 0.55);
    });
  }

  // ------------------------------------------------- vocabulary of scripts --

  pose(b: Boss, name: string, rate = 7): void {
    b.poseName = name;
    b.poseRate = rate;
  }

  say(b: { x: number; z: number }, kind: EntityVoiceKind, pitch = 0.7): void {
    const p = this.host.player;
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    this.host.audio.entityVoice(kind, (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, Math.min(d, 22) * 0.6, { pitch });
  }

  /** A soft musical note (bell, flute, toy). */
  note(b: { x: number; z: number }, kind: 'bell' | 'flute' | 'toy' | 'whale', freq: number, dur = 0.5): void {
    const p = this.host.player;
    const dx = b.x - p.x;
    const dz = b.z - p.z;
    const d = Math.hypot(dx, dz) || 1;
    this.host.audio.bossNote(kind, freq, dur, (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, d);
  }

  face(b: Boss): number {
    const p = this.host.player;
    return Math.atan2(-(p.x - b.x), -(p.z - b.z));
  }

  dist(b: Boss): number {
    return Math.hypot(this.host.player.x - b.x, this.host.player.z - b.z);
  }

  /** Where the player will be in `s` seconds if they carry on (kept inside the ring). */
  lead(s: number): [number, number] {
    const p = this.host.player;
    return this.inside(p.x + this.vx * s, p.z + this.vz * s, 1);
  }

  inside(x: number, z: number, m: number): [number, number] {
    const lim = this.host.round() - m;
    const d = Math.hypot(x, z);
    return d > lim ? [(x * lim) / d, (z * lim) / d] : [x, z];
  }

  glide(b: Boss, x: number, z: number, dur: number, hop = 0, dmg = 0): number {
    const [x1, z1] = this.inside(x, z, b.def.margin);
    b.glide = { x0: b.x, z0: b.z, x1, z1, t: 0, dur, hop, dmg };
    return dur + 0.02;
  }

  /** A pale copy of the body left standing for a moment. */
  afterimage(b: Boss, life = 0.4, color = 0xff8a3a): void {
    const u = b.mesh.userData;
    const sm = b.saucer?.mesh;
    // (The joints are looked up through userData: keep them out of the copy.)
    b.mesh.userData = {};
    sm?.removeFromParent();
    const g = b.mesh.clone(true);
    if (sm) b.mesh.add(sm);
    b.mesh.userData = u;
    // (Smoke leaves no image.)
    g.getObjectByName('mist')?.removeFromParent();
    g.traverse((o) => {
      const q = o as THREE.Mesh;
      if (!q.isMesh) return;
      q.geometry = q.geometry.clone();
      q.material = basic(color, 0.4);
    });
    this.fade(g, b.x, b.y, b.z, life);
  }

  /** A glowing patch on the ground that dies away. */
  trace(x: number, z: number, r: number, color: number, life: number): void {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 18).rotateX(-Math.PI / 2), basic(color, 0.6)));
    this.fade(g, x, Y - 0.03 + Math.random() * 0.02, z, life);
  }

  fade(mesh: THREE.Object3D, x: number, y: number, z: number, life: number, last = life): void {
    this.host.fx.add(mesh);
    this.fades.push({ mesh, x, y, z, t: 0, life, last });
  }

  zone(o: ZoneOpts): void {
    const color = o.color ?? WARN;
    const g = new THREE.Group();
    const geo = () => {
      if (o.shape === 'line') return new THREE.PlaneGeometry(o.w, o.r).rotateX(-Math.PI / 2).translate(0, 0, -o.r / 2);
      return new THREE.CircleGeometry(o.r, 44, o.shape === 'fan' ? Math.PI / 2 - o.w / 2 : 0, o.shape === 'fan' ? o.w : Math.PI * 2).rotateX(-Math.PI / 2);
    };
    const base = new THREE.Mesh(geo(), basic(color, 0.2));
    const fill = new THREE.Mesh(geo(), basic(color, 0.38));
    fill.position.y = 0.01;
    const rim =
      o.shape === 'line'
        ? new THREE.Mesh(new THREE.PlaneGeometry(o.w + 0.14, o.r + 0.14).rotateX(-Math.PI / 2).translate(0, -0.01, -o.r / 2), basic(0xfff0c8, 0.35))
        : new THREE.Mesh(new THREE.RingGeometry(o.r - 0.09, o.r, 44, 1, o.shape === 'fan' ? Math.PI / 2 - o.w / 2 : 0, o.shape === 'fan' ? o.w : Math.PI * 2).rotateX(-Math.PI / 2).translate(0, 0.015, 0), basic(0xfff0c8, 0.8));
    g.add(base, fill, rim);
    g.rotation.y = o.yaw;
    const top = o.top ?? LOW;
    // (What only warns, and what brings an object to show it, needs no walls.)
    const wall = o.dmg > 0 && top > LOW && !o.prop ? zoneWall(o, top, color) : null;
    if (wall) g.add(wall);
    this.host.fx.add(g);
    const obj = o.prop?.() ?? null;
    let [objH, objR] = [0, 0];
    if (obj) {
      const box = new THREE.Box3().setFromObject(obj);
      objH = Math.max(0, box.max.y);
      objR = Math.max(box.max.x - box.min.x, box.max.z - box.min.z) / 2;
      obj.visible = false;
      this.host.fx.add(obj);
    }
    this.zones.push({ ...o, warn: o.warn / this.haste, t: 0, g, fill, edge: rim, obj, struck: false, objH, objR, hit: new Set(), was: Infinity, wall });
  }

  wave(x: number, z: number, o: { speed?: number; max?: number; dmg?: number; delay?: number; color?: number } = {}): void {
    const g = new THREE.Group();
    const c = o.color ?? 0xffb060;
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.55, 64, 1, true).translate(0, 0.28, 0), basic(c, 0.5)));
    g.add(new THREE.Mesh(new THREE.RingGeometry(0.9, 1, 64).rotateX(-Math.PI / 2), basic(c, 0.45)));
    g.visible = false;
    this.host.fx.add(g);
    this.waves.push({ x, z, r: 0.4, speed: o.speed ?? 9, max: o.max ?? 26, dmg: o.dmg ?? 18, hit: new Set(), delay: o.delay ?? 0, mesh: g });
  }

  shot(o: ShotOpts): void {
    this.host.fx.add(o.mesh);
    this.shots.push({ ...o, vx: 0, vy: 0, vz: 0, t: 0, gone: false });
  }

  beam(b: Boss, o: BeamOpts): void {
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0, -0.5), basic(o.color, 0.5, { blending: THREE.AdditiveBlending }));
    this.host.fx.add(mesh);
    this.beams.push({ ...o, t: 0, boss: b, mesh, slope: o.low ? 0 : this.slopeTo(b, o.y) });
  }

  /** The way from height `y` over the boss to your chest. */
  private slopeTo(b: Boss, y: number): number {
    const p = this.host.player;
    return Math.max(-3, Math.min(3, (p.y + 1 - y) / Math.max(1.5, Math.hypot(p.x - b.x, p.z - b.z))));
  }

  /** A ring of fire of radius `r` that closes on its middle. */
  ring(o: { x: number; z: number; r: number; speed: number; warn: number; dmg: number; color: number }): void {
    const g = new THREE.Group();
    // Tongues of flame along a circle of radius 1: two rows, one inside the other.
    for (const [n, h, q, a, b] of [[84, 1.25, 1, 0xff3a10, 0xffb030], [60, 0.75, 0.985, 0xff8a20, 0xfff0a0]]) {
      const pos: number[] = [];
      const col: number[] = [];
      const [top, low] = [new THREE.Color(a), new THREE.Color(b)];
      for (let i = 0; i < n; i++) {
        const at = (u: number, y: number, c: THREE.Color) => {
          const w = ((i + u) / n) * Math.PI * 2;
          pos.push(Math.cos(w) * q, y, Math.sin(w) * q);
          col.push(c.r, c.g, c.b);
        };
        at(-0.25, 0, low);
        at(1.25, 0, low);
        at(0.5 + (Math.random() - 0.5) * 0.9, h * (0.55 + Math.random() * 0.6), top);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      geo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
      g.add(new THREE.Mesh(geo, basic(0xffffff, 0.8, { vertexColors: true })));
    }
    g.add(new THREE.Mesh(new THREE.RingGeometry(0.94, 1.03, 72).rotateX(-Math.PI / 2), basic(o.color, 0.6)));
    this.host.fx.add(g);
    this.rings.push({ ...o, warn: o.warn / this.haste, t: 0, mesh: g });
  }

  /** A double of `b`, tinted; it stands there until its time is up. */
  double(b: Boss, x: number, z: number, life: number, color: number): Double {
    const u = b.mesh.userData;
    b.mesh.userData = {};
    const mesh = b.mesh.clone(true);
    b.mesh.userData = u;
    const joints: Record<string, THREE.Object3D> = {};
    mesh.traverse((o) => {
      if (o.name) joints[o.name] = o;
      const q = o as THREE.Mesh;
      if (!q.isMesh) return;
      const old = q.material as THREE.MeshBasicMaterial;
      q.geometry = q.geometry.clone();
      q.material = old.clone();
      const k = old.userData.base === undefined ? old.opacity : (old.userData.base as number);
      // (Its fading is worked out from this.)
      (q.material as THREE.MeshBasicMaterial).userData = { base: k * 0.78 * (b.tempo ? 0.7 : 1) };
      if (old.vertexColors) (q.material as THREE.MeshBasicMaterial).color.set(color).multiplyScalar(1.7);
    });
    mesh.userData = { joints };
    mesh.visible = true;
    this.host.fx.add(mesh);
    const d: Double = { id: b.id, mesh, x, z, yaw: b.yaw, want: 'rest', rate: 12, pose: {}, t: 0, life };
    this.doubles.push(d);
    return d;
  }

  spot(x: number, z: number, r: number, speed: number, life: number): void {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.CircleGeometry(r, 40).rotateX(-Math.PI / 2), basic(0xfff2a8, 0.4)));
    g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.3, r, 24, 30, 1, true).translate(0, 12, 0), basic(0xfff2a8, 0.11, { blending: THREE.AdditiveBlending })));
    this.host.fx.add(g);
    this.spots.push({ x, z, r, speed, t: 0, life, tick: 1, mesh: g });
  }

  /** Draw the player toward the boss (or a point) at `v` m/s. */
  pull(b: Boss | null, t: number, v: number, x = 0, z = 0): void {
    this.pulls.push({ boss: b, x, z, t, v });
  }

  /** Where the boss stands, seen from you. */
  private toBoss(): Side {
    const p = this.host.player;
    return this.boss && [this.boss.x - p.x, this.boss.z - p.z];
  }

  /** `from`: where it comes from (left out: against the way it throws you, or from the boss). */
  hit(dmg: number, kx = 0, kz = 0, knock = 0, up = 0, from: Side = kx || kz ? [-kx, -kz] : this.toBoss(), ball?: Ball): boolean {
    // (Of several balls at once, each can be thrown back.)
    if (this.mercy > 0 && !(ball && this.host.catches?.(from))) return false;
    this.mercy = MERCY;
    // (What is meant to do more than any other hit does just that.)
    const met = this.host.hurt(dmg > MAX_HIT ? dmg : Math.min(MAX_HIT, dmg * this.power), from, ball) === true;
    if (knock && !met) this.host.player.knock(kx || 0.01, kz, knock, up);
    return true;
  }

  /** Strikes you wherever you are, however soon after the last hit: only a guard helps. */
  smite(dmg: number, kx = 0, kz = 0, knock = 0, up = 0): void {
    this.mercy = 0;
    this.hit(dmg, kx, kz, knock, up);
  }

  /** How much faster than at the start its scripts run now. */
  pace(b: Boss): number {
    return hasteOf(b);
  }

  // ----------------------------------------------------------- everything --

  protected vx = 0;
  protected vz = 0;
  private lx = 0;
  private lz = 0;

  /** One frame of everything the techniques left in the arena. */
  updateHazards(dt: number): void {
    const p = this.host.player;
    this.mercy = Math.max(0, this.mercy - dt);
    if (dt > 0) {
      const [vx, vz] = [(p.x - this.lx) / dt, (p.z - this.lz) / dt];
      const ok = Math.hypot(vx, vz) < 12;
      const k = Math.min(1, dt * 6);
      this.vx += ((ok ? vx : 0) - this.vx) * k;
      this.vz += ((ok ? vz : 0) - this.vz) * k;
    }
    this.lx = p.x;
    this.lz = p.z;
    this.updateZones(dt);
    this.updateWaves(dt);
    this.updateShots(dt);
    this.updateBeams(dt);
    this.updateSpots(dt);
    this.updateRings(dt);
    this.updateDoubles(dt);
    for (let i = this.fades.length - 1; i >= 0; i--) {
      const f = this.fades[i];
      f.t += dt;
      const [rx, rz] = this.host.toRender(f.x, f.z);
      f.mesh.position.set(rx, f.y, rz);
      fadeTree(f.mesh, Math.max(0, Math.min(1, (f.life - f.t) / f.last)));
      if (f.t >= f.life) {
        disposeTree(f.mesh);
        this.fades.splice(i, 1);
      }
    }
    for (let i = this.pulls.length - 1; i >= 0; i--) {
      const q = this.pulls[i];
      q.t -= dt;
      const [x, z] = q.boss ? [q.boss.x, q.boss.z] : [q.x, q.z];
      for (const m of this.targets()) {
        const d = Math.hypot(x - m.x, z - m.z);
        if (d > 2.6 && m.grounded) this.tug(m, (x - m.x) / d, (z - m.z) / d, q.v, dt);
      }
      if (q.t <= 0) this.pulls.splice(i, 1);
    }
  }

  private updateZones(dt: number): void {
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.gone) {
        disposeTree(z.g);
        this.zones.splice(i, 1);
        continue;
      }
      const [rx, rz] = this.host.toRender(z.x, z.z);
      z.g.position.set(rx, Y, rz);
      const k = Math.min(1, z.t / z.warn);
      if (z.shape === 'line') z.fill.scale.set(1, 1, Math.max(0.01, k));
      else z.fill.scale.set(Math.max(0.01, k), 1, Math.max(0.01, k));
      const after = z.t - z.warn;
      if (z.obj) {
        const [ox, oz] = z.centre ? this.host.toRender(z.centre[0], z.centre[1]) : [rx, rz];
        z.obj.position.set(ox, 0, oz);
        if (z.motion === 'lob') {
          const u = Math.max(0, (k - (z.hold ?? 0)) / (1 - (z.hold ?? 0)));
          const [fx, fy, fz] = z.from!;
          const [lx, lz] = this.host.toRender(fx + (z.x - fx) * u, fz + (z.z - fz) * u);
          z.obj.visible = true;
          z.obj.rotation.y += dt * 3;
          if (after < 0) {
            const y = fy + (0.8 - fy) * u + Math.sin(u * Math.PI) * 4;
            z.obj.position.set(lx, y, lz);
            // In flight it strikes whoever is in its way.
            if (u > 0 && z.dmg > 0) for (const p of this.targets()) if (!z.hit.has(p) && touches(fx + (z.x - fx) * u, y, fz + (z.z - fz) * u, LOB_R * (z.fly ?? 1), p)) this.zoneHit(z, p, () => this.takeLob(z, u, y));
            if (z.gone) continue;
            z.obj.scale.setScalar((z.fly ?? 1) * Math.min(1, 0.1 + k / (z.hold || 1)) * (1 + 0.06 * Math.sin(z.t * 25)));
          } else {
            // The blast: swells to the size of the mark, then thins out.
            z.obj.position.set(rx, 0.8, rz);
            z.obj.scale.setScalar(1 + (z.r / LOB_R - 1) * (1 - Math.exp(-after * 12)));
            // (Small bombs come many at a time: theirs must not hide the arena.)
            fadeTree(z.obj, z.fly ? 0.55 * Math.max(0, 1 - after / 0.3) : Math.max(0, 1 - after / 0.8));
          }
        } else if (z.motion === 'fall') {
          z.obj.visible = after > -FALL.time;
          const y = (z.obj.position.y = Math.max(0, -after) * FALL.speed);
          // On its way down it strikes everything between where it was and where it is.
          if (z.obj.visible && after < 0 && z.dmg > 0) {
            const from = z.was === Infinity ? y : z.was;
            const way = { ...z, r: Math.min(z.r, Math.max(z.objR + 0.3, z.r * 0.7)) };
            for (const p of this.targets()) if (!z.hit.has(p) && p.y < from + z.objH && p.y + p.h > y && inZone(way, p.x, p.z, 0.2 + p.r)) this.zoneHit(z, p);
            z.was = y;
          }
        } else {
          z.obj.visible = after > -0.02;
          z.obj.position.y = after < 0.1 ? -2.6 * (1 - Math.max(0, after) / 0.1) : -Math.max(0, after - 0.5) * 7;
        }
      }
      if (after >= 0 && !z.struck) {
        z.struck = true;
        (z.fill.material as THREE.MeshBasicMaterial).color.set(0xfff4d8);
        if (z.snd !== null) this.say(z, z.snd ?? 'boom', 0.9);
        for (let n = 0; n < 5; n++) {
          const u = Math.random();
          const [sx, sz] = z.shape === 'line' ? [z.x - Math.sin(z.yaw) * z.r * u, z.z - Math.cos(z.yaw) * z.r * u] : [z.x + (Math.random() - 0.5) * z.r * (z.shape === 'fan' ? 0.6 : 1.2), z.z + (Math.random() - 0.5) * z.r * (z.shape === 'fan' ? 0.6 : 1.2)];
          this.host.spark(sx, 0.4 + Math.random(), sz, z.color ?? 0xffb060, 3 + Math.random() * 4, 0.35);
        }
        if (z.dmg > 0)
          for (const p of this.targets()) {
            if (!z.hit.has(p) && struckBy(z, p, Math.max(z.top ?? LOW, Math.min(z.was, 0) + z.objH), z.motion === 'lob')) this.zoneHit(z, p);
          }
        z.then?.();
      }
      if (z.wall) (z.wall.material as THREE.MeshBasicMaterial).opacity = after < 0 ? 0.07 + 0.12 * k * k : Math.max(0, 0.42 - after * 2);
      if (after > 0) for (const m of z.g.children as THREE.Mesh[]) if (m !== z.wall) (m.material as THREE.MeshBasicMaterial).opacity = Math.max(0, 0.75 - after * 3);
      if (after > (z.obj ? 0.85 : 0.26)) {
        disposeTree(z.g);
        if (z.obj) disposeTree(z.obj);
        this.zones.splice(i, 1);
      }
    }
  }

  private zoneHit(z: Zone, p: Mark, ball?: Ball): void {
    z.hit.add(p);
    const [kx, kz] = z.shape === 'circle' ? [p.x - z.x, p.z - z.z] : [-Math.sin(z.yaw), -Math.cos(z.yaw)];
    // (Right under you: it comes from whoever sent it.)
    const from: Side = z.motion === 'lob' && ball ? [z.from![0] - p.x, z.from![2] - p.z] : z.shape === 'circle' && Math.hypot(kx, kz) < 1.5 ? this.toBoss() : [-kx, -kz];
    this.strike(p, z.dmg, kx, kz, z.knock ?? 7, z.up ?? 3.5, from, ball);
  }

  /** The ball of a lob, caught in flight (it never lands). */
  private takeLob(z: Zone, u: number, y: number): Flung {
    const [fx, , fz] = z.from!;
    const mesh = z.obj!;
    const time = z.warn * (1 - (z.hold ?? 0));
    z.obj = null;
    z.gone = z.struck = true;
    return { mesh, x: fx + (z.x - fx) * u, y, z: fz + (z.z - fz) * u, vx: (z.x - fx) / time, vy: 0, vz: (z.z - fz) / time, r: LOB_R * (z.fly ?? 1) * 0.6, color: z.color ?? 0xffb060, burst: z.r * 0.6, by: this.boss ?? undefined, drop: disposeTree };
  }

  /** A shot, caught: it is nobody's now. */
  private takeShot(s: Shot): Flung {
    const mesh = s.mesh;
    const burst = s.burst;
    s.mesh = new THREE.Object3D();
    s.burst = 0;
    return { mesh, x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, r: s.r, color: s.color, burst, by: this.boss ?? undefined, drop: disposeTree };
  }

  private updateWaves(dt: number): void {
    for (let i = this.waves.length - 1; i >= 0; i--) {
      const w = this.waves[i];
      if (w.delay > 0) {
        w.delay -= dt;
        continue;
      }
      const r0 = w.r;
      w.r += w.speed * dt;
      const [rx, rz] = this.host.toRender(w.x, w.z);
      w.mesh.visible = true;
      w.mesh.position.set(rx, Y, rz);
      w.mesh.scale.set(w.r, 1, w.r);
      const fade = Math.min(1, (w.max - w.r) / 5);
      (w.mesh.children[0] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.5 * fade;
      (w.mesh.children[1] as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>).material.opacity = 0.45 * fade;
      for (const p of this.targets()) {
        if (w.hit.has(p)) continue;
        const d = Math.hypot(p.x - w.x, p.z - w.z);
        // Jump over it.
        if (d < r0 - 0.35 - p.r || d > w.r + 0.2 + p.r) continue;
        if (p.grounded || p.y < 0.35) {
          w.hit.add(p);
          this.strike(p, w.dmg, p.x - w.x, p.z - w.z, 6, 3);
        } else if (d < w.r - 0.1) w.hit.add(p);
      }
      if (w.r >= w.max) {
        disposeTree(w.mesh);
        this.waves.splice(i, 1);
      }
    }
  }

  private updateShots(dt: number): void {
    const p = this.host.player;
    for (let i = this.shots.length - 1; i >= 0; i--) {
      const s = this.shots[i];
      s.t += dt;
      if (s.gone) {
        // Shot down.
        disposeTree(s.mesh);
        this.shots.splice(i, 1);
        continue;
      }
      const wait = s.delay ?? 0;
      if (s.t >= wait) {
        if (!s.vx && !s.vz) {
          // Off it goes.
          if (s.aim) {
            const [tx, tz] = [p.x + this.vx * 0.12, p.z + this.vz * 0.12];
            const l = Math.hypot(tx - s.x, p.y + 1 - s.y, tz - s.z) || 1;
            s.vx = ((tx - s.x) / l) * s.speed || 0.001;
            s.vy = ((p.y + 1 - s.y) / l) * s.speed;
            s.vz = ((tz - s.z) / l) * s.speed;
            if (s.off) {
              const [c, n] = [Math.cos(s.off), Math.sin(s.off)];
              [s.vx, s.vz] = [s.vx * c - s.vz * n, s.vx * n + s.vz * c];
            }
          } else {
            s.vx = -Math.sin(s.yaw ?? 0) * s.speed || 0.001;
            s.vz = -Math.cos(s.yaw ?? 0) * s.speed;
            // Those of a fan or ring that go your way rise to meet you, however high you are.
            const [dx, dz] = [p.x - s.x, p.z - s.z];
            const d = Math.hypot(dx, dz) || 1;
            if (!s.low && !s.home && p.y > 1.4 && (s.vx * dx + s.vz * dz) / (d * s.speed) > 0.3) s.vy = Math.min(1.3, Math.max(0, p.y + 0.9 - s.y) / Math.max(1.5, d)) * s.speed;
          }
        }
        if (s.home) {
          const a = Math.atan2(-s.vx, -s.vz);
          const want = Math.atan2(-(p.x - s.x), -(p.z - s.z));
          const n = a + Math.max(-s.home * dt, Math.min(s.home * dt, wrap(want - a)));
          s.vx = -Math.sin(n) * s.speed;
          s.vz = -Math.cos(n) * s.speed;
          const climb = Math.max(2, s.speed * 0.75);
          s.vy = s.low ? 0 : Math.max(-climb, Math.min(climb, (p.y + 1.1 - s.y) * 1.5));
        }
        const wv = s.weave ? s.weave[0] * s.weave[1] * Math.cos(s.t * s.weave[1]) : 0;
        const h = Math.hypot(s.vx, s.vz) || 1;
        const mx = (s.vx + (-s.vz / h) * wv) * dt;
        const my = s.vy * dt;
        const mz = (s.vz + (s.vx / h) * wv) * dt;
        const len = Math.hypot(mx, my, mz) || 1e-6;
        const wall = this.host.rayWorld(s.x, s.y, s.z, mx / len, my / len, mz / len, len);
        const [x0, y0, z0] = [s.x, s.y, s.z];
        s.x += mx;
        s.y += my;
        s.z += mz;
        for (const m of this.targets()) {
          // Nearest point of this step to an upright body.
          const f = Math.max(0, Math.min(1, ((m.x - x0) * mx + (m.z - z0) * mz) / (mx * mx + mz * mz || 1)));
          const near = Math.hypot(x0 + mx * f - m.x, z0 + mz * f - m.z);
          const hy = y0 + my * f;
          if (near >= s.r + 0.32 + m.r || hy <= m.y - s.r || hy >= m.y + m.h + s.r) continue;
          this.strike(m, s.dmg, s.vx, s.vz, 4, 2, undefined, () => this.takeShot(s));
          s.gone = true;
          break;
        }
        // (What follows you and bursts would only circle someone in the air: near enough is enough.)
        const close = !!s.burst && !!s.home && !s.low && p.y > 1.4 && touches(s.x, s.y, s.z, s.burst * 0.55, { x: p.x, y: p.y, z: p.z, r: 0, h: 1.8 });
        if (!s.gone && (close || wall !== null || s.t > wait + s.life || s.y < 0)) {
          s.gone = true;
          if (s.burst) for (const m of this.targets()) if (touches(s.x, s.y, s.z, s.burst - 0.32, m)) this.strike(m, s.dmg * 0.7, m.x - s.x, m.z - s.z, 6, 3);
        }
        if (s.gone) {
          this.host.spark(s.x, Math.max(0.2, s.y), s.z, s.color, s.burst ? s.burst * 7 : 3 + s.r * 8, 0.3);
          if (s.burst) this.say(s, 'boom', 1.1);
          disposeTree(s.mesh);
          this.shots.splice(i, 1);
          continue;
        }
      }
      const [rx, rz] = this.host.toRender(s.x, s.z);
      s.mesh.position.set(rx, s.y + (s.t < wait ? Math.sin(s.t * 5) * 0.08 : 0), rz);
      if (s.vx || s.vz) s.mesh.rotation.y = Math.atan2(-s.vx, -s.vz);
      if (s.spin) s.mesh.rotation.z += s.spin * dt;
    }
  }

  private updateBeams(dt: number): void {
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const m = this.beams[i];
      m.t += dt;
      const burning = m.t >= m.warn;
      if (burning) m.yaw += m.turn * dt;
      const b = m.boss;
      const [fx, fz] = [-Math.sin(m.yaw), -Math.cos(m.yaw)];
      // It starts at the boss and slopes to the height of your chest, up as well as down (cover and the floor stop it).
      if (!m.low) m.slope += (this.slopeTo(b, m.y) - m.slope) * (1 - Math.exp(-dt * 3.5));
      const c = 1 / Math.hypot(1, m.slope);
      const wall = this.host.rayWorld(b.x, m.low ? 1.2 : m.y, b.z, fx * c, m.slope * c, fz * c, m.len);
      // (`len` is measured along the ground.)
      const len = Math.min((wall ?? m.len) * c, m.slope < 0 ? m.y / -m.slope : Infinity);
      const [rx, rz] = this.host.toRender(b.x, b.z);
      m.mesh.position.set(rx, m.y, rz);
      m.mesh.rotation.set(Math.atan(m.slope), m.yaw, 0, 'YXZ');
      const w = burning ? m.w * (0.85 + Math.random() * 0.3) : 0.05;
      m.mesh.scale.set(w, m.low ? 0.4 : w, len / c);
      (m.mesh.material as THREE.MeshBasicMaterial).opacity = burning ? 0.75 : 0.35 + 0.3 * Math.sin(m.t * 30);
      if (burning) {
        for (const p of this.targets()) {
          const dx = p.x - b.x;
          const dz = p.z - b.z;
          const f = dx * fx + dz * fz;
          const s = Math.abs(dx * fz - dz * fx);
          if (f > 0 && f < len + 0.3 + p.r && s < m.w / 2 + 0.3 + p.r && (m.low ? p.y <= 0.4 || p.grounded : Math.max(p.y - (m.y + m.slope * f), m.y + m.slope * f - p.y - p.h) * c < m.w / 2 + 0.3)) this.strike(p, m.dmg, dx, dz, 4, 2);
        }
        if (Math.random() < dt * 30) this.host.spark(b.x + fx * (len - 0.2), Math.max(0.3, m.y + m.slope * (len - 0.2)), b.z + fz * (len - 0.2), m.color, 5, 0.25);
      }
      if (m.t > m.warn + m.dur || b.dying >= 0) {
        disposeTree(m.mesh);
        this.beams.splice(i, 1);
      }
    }
  }

  private updateRings(dt: number): void {
    for (let i = this.rings.length - 1; i >= 0; i--) {
      const r = this.rings[i];
      r.t += dt;
      const lit = Math.min(1, r.t / r.warn);
      if (lit >= 1) r.r -= r.speed * dt;
      const [rx, rz] = this.host.toRender(r.x, r.z);
      r.mesh.position.set(rx, Y - 0.02, rz);
      const q = Math.max(0.05, r.r);
      r.mesh.children.forEach((m, k) => {
        // (Low and dim while it only warns.)
        m.scale.set(q, k > 1 ? 1 : (0.12 + 0.88 * (lit >= 1 ? 1 : lit * lit * 0.35)) * (1 + 0.16 * Math.sin(r.t * (17 + k * 6) + k * 2)), q);
        m.rotation.y = r.t * (k ? -0.5 : 0.35);
      });
      if (lit >= 1) {
        for (const m of this.targets()) if (Math.abs(Math.hypot(m.x - r.x, m.z - r.z) - r.r) < 0.4 + m.r && (m.grounded || m.y < 0.5)) this.strike(m, r.dmg, r.x - m.x, r.z - m.z, 3, 2);
        if (Math.random() < dt * 14) {
          const a = Math.random() * Math.PI * 2;
          this.host.spark(r.x + Math.cos(a) * r.r, 0.8 + Math.random(), r.z + Math.sin(a) * r.r, r.color, 3, 0.5);
        }
      }
      if (r.r < 0.3) {
        this.host.spark(r.x, 0.8, r.z, r.color, 16, 0.4);
        disposeTree(r.mesh);
        this.rings.splice(i, 1);
      }
    }
  }

  private updateDoubles(dt: number): void {
    for (let i = this.doubles.length - 1; i >= 0; i--) {
      const d = this.doubles[i];
      d.t += dt;
      const want = posesOf(d.id)[d.want] ?? {};
      const k = 1 - Math.exp(-dt * d.rate * this.haste);
      for (const n of new Set([...Object.keys(want), ...Object.keys(d.pose)])) d.pose[n] = (d.pose[n] ?? 0) + ((want[n] ?? 0) - (d.pose[n] ?? 0)) * k;
      applyPose(d.mesh, d.id, d.pose, d.t + i * 1.3, 0, 0);
      const [rx, rz] = this.host.toRender(d.x, d.z);
      d.mesh.position.set(rx, 0, rz);
      d.mesh.rotation.y = d.yaw;
      fadeTree(d.mesh, Math.min(1, d.t * 5, Math.max(0, (d.life - d.t) * 5)));
      if (d.t >= d.life) {
        disposeTree(d.mesh);
        this.doubles.splice(i, 1);
      }
    }
  }

  private updateSpots(dt: number): void {
    const p = this.host.player;
    for (let i = this.spots.length - 1; i >= 0; i--) {
      const s = this.spots[i];
      s.t += dt;
      const dx = p.x - s.x;
      const dz = p.z - s.z;
      const d = Math.hypot(dx, dz) || 1;
      const v = Math.min(s.speed, d * 3);
      s.x += (dx / d) * v * dt;
      s.z += (dz / d) * v * dt;
      const [rx, rz] = this.host.toRender(s.x, s.z);
      s.mesh.position.set(rx, Y, rz);
      s.tick -= dt;
      if (s.tick <= 0 && s.t > 0.9) {
        const caught = this.targets().filter((m) => Math.hypot(m.x - s.x, m.z - s.z) < s.r + m.r);
        if (caught.length) s.tick = 0.6;
        for (const m of caught) this.strike(m, 9, 0, 0, 0, 0);
      }
      if (s.t > s.life) {
        disposeTree(s.mesh);
        this.spots.splice(i, 1);
      }
    }
  }
}

const RED = new THREE.Color(0xff2020);

/** A change of phase: a roar that throws you back, then it is faster. */
function* roar(s: BossSystem, b: Boss): Script {
  s.pose(b, 'roar', 5);
  s.say(b, 'roar', 0.5);
  yield 0.7;
  s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, color: 0xff8060 });
  s.say(b, 'stomp', 0.6);
  yield 1.1;
}

/** Along an arc through the air, turning over `spin` times. */
export function* arc(b: Boss, x: number, y: number, z: number, dur: number, up: number, spin = 0): Script {
  const [x0, y0, z0] = [b.x, b.y, b.z];
  const n = Math.max(2, Math.round(dur * 60));
  for (let i = 1; i <= n; i++) {
    const k = i / n;
    b.x = x0 + (x - x0) * k;
    b.z = z0 + (z - z0) * k;
    b.y = y0 + (y - y0) * k + up * 4 * k * (1 - k);
    b.pose.spin = i === n ? 0 : (spin * k) % 1;
    yield dur / n;
  }
}

/** It comes on a flying saucer and jumps down. */
function* enter(s: BossSystem, b: Boss): Script {
  b.riding = true;
  s.pose(b, 'perch', 8);
  s.say(b, 'whirr', 0.6);
  yield 1.9;
  b.riding = false;
  s.pose(b, 'flip', 12);
  s.say(b, 'swish', 0.8);
  const p = s.host.player;
  const d = Math.hypot(p.x - b.x, p.z - b.z) || 1;
  const [x, z] = s.inside(b.x + ((p.x - b.x) / d) * Math.min(5, d * 0.4), b.z + ((p.z - b.z) / d) * Math.min(5, d * 0.4), 3);
  yield* arc(b, x, 0, z, 0.95, 1.6, 2);
  s.pose(b, 'land', 18);
  s.say(b, 'stomp', 0.9);
  s.trace(b.x, b.z, 1.6, 0xff8a3a, 0.7);
  if (b.saucer) Object.assign(b.saucer, { tx: 0, ty: 9, tz: 0, v: 3 });
  yield 0.55;
}

/** A change of phase: back up to the saucer for breath, a ring of force, then down on you. */
function* regroup(s: BossSystem, b: Boss): Script {
  b.track = true;
  s.pose(b, 'roar', 8);
  s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, delay: 0.55, color: 0xff8a3a });
  yield 0.6;
  yield* board(s, b);
  s.pose(b, 'signal', 8);
  s.say(b, 'roar', 1);
  yield 0.8;
  yield* dive(s, b, 1);
}

/** Up onto the saucer, which comes to meet it. */
export function* board(s: BossSystem, b: Boss): Script {
  const u = b.saucer!;
  const [x, z] = s.inside(b.x * 0.55, b.z * 0.55, 8);
  Object.assign(u, { tx: x, ty: 6.2, tz: z, v: 16 });
  s.pose(b, 'crouch', 12);
  s.say(b, 'whirr', 0.7);
  yield 0.55;
  s.pose(b, 'flip', 12);
  s.afterimage(b);
  yield* arc(b, x, 6.25, z, 0.6, 2.2, 1);
  Object.assign(u, { x, y: 6.2, z, rim: 0 });
  b.riding = true;
  s.pose(b, 'perch', 10);
}

/** Down again onto the ground, a little way off. */
export function* unboard(s: BossSystem, b: Boss): Script {
  const p = s.host.player;
  const a = Math.atan2(b.z - p.z, b.x - p.x) + (Math.random() - 0.5) * 1.6;
  const [x, z] = s.inside(p.x + Math.cos(a) * 9, p.z + Math.sin(a) * 9, 2);
  b.riding = false;
  s.pose(b, 'flip', 12);
  yield* arc(b, x, 0, z, 0.75, 1.2, 1);
  s.pose(b, 'land', 18);
  s.say(b, 'stomp', 1);
  Object.assign(b.saucer!, { tx: 0, ty: 9, tz: 0, v: 3 });
  yield 0.4;
}
