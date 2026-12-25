/**
 * The mid-bosses at work: how they move about, their motions (scripts that
 * yield seconds, like the bosses' own) and what those leave in the world.
 * Everything that hurts is announced first.
 */
import * as THREE from 'three';
import type { PlayerController, WorldQuery } from '../player/controller';
import { resolveCylinder } from '../world/collision';
import type { AudioSystem, EntityVoiceKind } from '../systems/audio';
import type { Ball, Side } from './bossSystem';
import { atBack, MID_TIME, MIDS, SWARM, type MidDef, type MidId } from './midDefs';
import { animateMid, buildMidMesh, type MidPose } from './midModels';
import { groundOf, headroom } from './midSpots';

export interface MidHost {
  fx: THREE.Object3D;
  player: PlayerController;
  audio: AudioSystem;
  world: WorldQuery;
  toRender: (x: number, z: number) => [number, number];
  rayWorld: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) => number | null;
  isSafe: (x: number, z: number) => boolean;
  /** You are struck: 'full' (it got through), 'met' (thrown back), null (held off, or nothing can hurt you now). */
  hit: (dmg: number, from: Side, name: string, ball?: Ball) => 'full' | 'met' | null;
  /** Your movements are slowed, your sight is taken, for so many seconds. */
  slow: (t: number) => void;
  ink: (t: number) => void;
  /** It is hurt by its own doing, or healed (shares of its whole health). */
  own: (m: Mid, share: number) => void;
  spark: (x: number, y: number, z: number, color: number, size: number, life: number) => void;
}

type Drive =
  | { k: 'hover' }
  | { k: 'stay' }
  | { k: 'to'; x: number; y: number; z: number; speed: number }
  | { k: 'dash'; vx: number; vy: number; vz: number; t: number };

/** Those that fight as one (the flies; anyone else is alone in it). */
interface Pack {
  id: MidId;
  all: Mid[];
  script: Generator<number, void> | null;
  wait: number;
  move: string | null;
  last: string | null;
  /** It has noticed you; seconds since it last saw you, since it came. */
  awake: boolean;
  lost: number;
  age: number;
  leaving: boolean;
  /** Which way round you it goes. */
  side: number;
  sideT: number;
}

export interface Mid {
  id: MidId;
  def: MidDef;
  body: PlayerController;
  mesh: THREE.Group;
  pack: Pack;
  n: number;
  yaw: number;
  drive: Drive;
  pose: MidPose;
  /** Turns to face you. */
  track: boolean;
  t: number;
  walk: number;
  speed: number;
  v: [number, number, number];
  /** Ran into something on its last dash. */
  bumped: boolean;
  alpha: number;
  /** Half gone into the floor (the ghost); below 0: so high in the air (the goblin). */
  sunk: number;
  stun: number;
  flash: number;
  dying: number;
  home: [number, number, number];
  /** The flies: slipping out of your aim (see `evade`). */
  slip: { v: P; t: number; cool: number; aimed: number; turn: number };
  /** The goblin: a flick of the blade at a shot, seconds left; until the next one goes back at you. */
  flick: number;
  back: number;
}

interface Mark {
  g: THREE.Group;
  fill: THREE.Mesh;
  shape: 'circle' | 'line';
  x: number;
  y: number;
  z: number;
  yaw: number;
  r: number;
  w: number;
  t: number;
  warn: number;
  dmg: number;
  by: Mid;
  prop: THREE.Object3D | null;
  done: boolean;
  color: number;
}

interface Shot {
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  g: number;
  r: number;
  dmg: number;
  life: number;
  mesh: THREE.Object3D;
  color: number;
  by: Mid;
  ink: boolean;
}

interface Wave {
  x: number;
  y: number;
  z: number;
  r: number;
  max: number;
  speed: number;
  mesh: THREE.Group;
  by: Mid;
  dmg: number;
  slow: number;
  hit: boolean;
}

const TAU = Math.PI * 2;
const WARN = 0xff5038;
const basic = (color: number, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, side: THREE.DoubleSide, depthWrite: opacity >= 1 });
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const fwd = (yaw: number): [number, number] => [-Math.sin(yaw), -Math.cos(yaw)];

function drop(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  o.removeFromParent();
}

const orb = (color: number, r: number, core = 0xffffff) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 12, 8), basic(core)), new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), basic(color, 0.6)));
  return g;
};
/** A clock's hand, flying point first (-z). */
const clockHand = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.03, 0.8), basic(0x2a2018)), new THREE.Mesh(new THREE.ConeGeometry(0.13, 0.36, 4).rotateX(-Math.PI / 2).translate(0, 0, -0.55), basic(0xe0b04c)), new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.03, 6, 16).rotateX(Math.PI / 2).translate(0, 0, 0.45), basic(0xe0b04c)));
  return g;
};
/** One tentacle straight down, its tip at the ground. */
const tentacle = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.34, 4.4, 12).rotateX(Math.PI).translate(0, 2.2, 0), basic(0xd8bca4)));
  for (let i = 0; i < 9; i++) g.add(new THREE.Mesh(new THREE.SphereGeometry(0.03 + i * 0.009, 8, 6), basic(0xf6e4cc)).translateX(-0.04 - i * 0.034).translateY(0.35 + i * 0.44));
  return g;
};
/** A flying cut (it goes toward -z), leaning by `tilt`. */
const crescent = (tilt: number) => {
  const g = new THREE.Group();
  const c = new THREE.Group();
  for (const [r, w, color, o] of [[0.75, 0.3, 0x2cf04a, 0.4], [0.75, 0.13, 0xe4ffe4, 0.95]] as const) {
    const arc = new THREE.Shape();
    arc.absarc(0, 0, r, 0.35, Math.PI - 0.35, false);
    arc.absarc(0, -w * 0.9, r, Math.PI - 0.35, 0.35, true);
    c.add(new THREE.Mesh(new THREE.ShapeGeometry(arc, 16).rotateX(-Math.PI / 2).translate(0, 0, r), basic(color, o)));
  }
  // (Raised as well, so that it is no mere line to whoever it flies at.)
  c.rotation.set(0.7, 0, tilt, 'ZXY');
  return g.add(c);
};
const drip = () => {
  const g = orb(0x58d89a, 0.2, 0xd8ffe8);
  return new THREE.Group().add(g);
};

export class MidSystem {
  private marks: Mark[] = [];
  private shots: Shot[] = [];
  private waves: Wave[] = [];
  private fires: Array<{ x: number; y: number; z: number; t: number; mesh: THREE.Group }> = [];
  private shades: { mesh: THREE.Object3D; mat: THREE.MeshBasicMaterial; x: number; y: number; z: number; t: number }[] = [];
  private burnT = 0;
  /** Only this motion (tests, pictures). */
  only: string | null = null;

  constructor(readonly host: MidHost) {}

  create(id: MidId, x: number, y: number, z: number, make: () => PlayerController): Mid[] {
    const def = MIDS[id];
    const pack: Pack = { id, all: [], script: null, wait: 1, move: null, last: null, awake: false, lost: 0, age: 0, leaving: false, side: Math.random() < 0.5 ? -1 : 1, sideT: 4 };
    for (let n = 0; n < (id === 'flies' ? SWARM : 1); n++) {
      const body = make();
      const a = (n / SWARM) * TAU;
      body.x = x + (id === 'flies' ? Math.cos(a) * 1.4 : 0);
      body.z = z + (id === 'flies' ? Math.sin(a) * 1.4 : 0);
      body.y = y + (def.flier ? def.alt : 0);
      const mesh = buildMidMesh(id);
      this.host.fx.add(mesh);
      pack.all.push({ id, def, body, mesh, pack, n, yaw: this.angleTo(body.x, body.z), drive: { k: 'hover' }, pose: 'rest', track: true, t: n * 1.7, walk: 0, speed: 0, v: [0, 0, 0], bumped: false, alpha: 0, sunk: 0, stun: 0, flash: 0, dying: -1, home: [x, y, z], slip: { v: [0, 0, 0], t: 0, cool: 0, aimed: 0, turn: 0 }, flick: 0, back: 0 });
    }
    return pack.all;
  }

  /** (Its shapes are the goblin's own: only the paint goes.) */
  private fade(q: { mesh: THREE.Object3D; mat: THREE.Material }): void {
    q.mesh.removeFromParent();
    q.mat.dispose();
  }

  clear(): void {
    for (const q of this.shades) this.fade(q);
    this.shades = [];
    for (const l of [this.marks.map((q) => q.g), this.marks.flatMap((q) => (q.prop ? [q.prop] : [])), this.shots.map((q) => q.mesh), this.waves.map((q) => q.mesh), this.fires.map((q) => q.mesh)]) l.forEach(drop);
    this.marks = [];
    this.shots = [];
    this.waves = [];
    this.fires = [];
  }

  // --- where you are ---

  private angleTo(x: number, z: number): number {
    const p = this.host.player;
    return Math.atan2(-(p.x - x), -(p.z - z));
  }
  dist(m: Mid): number {
    const p = this.host.player;
    return Math.hypot(p.x - m.body.x, p.z - m.body.z);
  }
  sees(m: Mid): boolean {
    const p = this.host.player;
    const [ox, oy, oz] = [m.body.x, m.body.y + m.def.h * 0.7, m.body.z];
    const d = [p.x - ox, p.y + 1.2 - oy, p.z - oz];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    if (l > 45) return false;
    const w = this.host.rayWorld(ox, oy, oz, d[0] / l, d[1] / l, d[2] / l, l);
    return w === null || w > l - 0.4;
  }
  private get ground(): number {
    // The floor under you (over an abyss: where you stand or stood).
    const p = this.host.player;
    const g = groundOf(this.host.world, p.x, p.z, p.y + 0.5);
    return Number.isFinite(g) && p.y - g < 4 ? g : p.y;
  }
  private floorAt(x: number, z: number, y: number): number {
    const g = groundOf(this.host.world, x, z, y + 1.2);
    return Number.isFinite(g) && y - g < 5 ? g : y;
  }

  // --- what scripts do ---

  say(m: Mid, v: EntityVoiceKind): void {
    this.host.audio.entityVoice(v, this.pan(m.body.x, m.body.z), this.dist(m));
  }
  note(m: Mid, kind: 'bell' | 'whale' | 'toy' | 'flute', f: number, dur: number): void {
    this.host.audio.bossNote(kind, f, dur, this.pan(m.body.x, m.body.z), this.dist(m));
  }
  private pan(x: number, z: number): number {
    const p = this.host.player;
    const [dx, dz] = [x - p.x, z - p.z];
    return (dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / (Math.hypot(dx, dz) || 1);
  }

  touches(m: Mid, r: number): boolean {
    const p = this.host.player;
    const y = m.body.y + Math.max(0, -m.sunk);
    return this.dist(m) < r + 0.3 && p.y < y + m.def.h + 0.25 && p.y + 1.75 > y - 0.25;
  }

  strike(m: Mid, dmg: number, knock = 0, up = 0): 'full' | 'met' | null {
    const p = this.host.player;
    const [dx, dz] = [m.body.x - p.x, m.body.z - p.z];
    const r = this.host.hit(dmg, Math.hypot(dx, dz) < 0.25 ? null : [dx, dz], m.def.name);
    if (r === 'full' && knock) p.knock(-dx || 0.01, -dz, knock, up);
    return r;
  }

  /** Does the goblin strike a shot out of the air now? From the front, between his blows - or from anywhere while he whirls. */
  parries(m: Mid): boolean {
    if (m.id !== 'goblin' || m.stun > 0 || m.dying >= 0 || !m.pack.awake) return false;
    const p = this.host.player;
    return m.pose === 'spin' || ((m.pose === 'rest' || m.pose === 'ready') && !atBack(m.yaw, m.body.x, m.body.z, p.x, p.z));
  }

  /** ... and sends it back: a ball you can guard against, or return once more. */
  deflect(m: Mid, at: P, color: number, gap: number): void {
    m.flick = 0.16;
    for (let i = 0; i < 4; i++) this.host.spark(at[0], at[1], at[2], i % 2 ? 0xb8ffb8 : color, 4, 0.25);
    if (m.back > 0) return;
    m.back = gap;
    this.say(m, 'swish');
    this.note(m, 'toy', 523, 0.25);
    const c = chest(this);
    const l = Math.hypot(c[0] - at[0], c[1] - at[1], c[2] - at[2]) || 1;
    // (Never quite the same way.)
    const off = () => (Math.random() - 0.5) * 0.05 * l;
    this.shoot(m, [at[0] + ((c[0] - at[0]) / l) * 0.4, at[1], at[2] + ((c[2] - at[2]) / l) * 0.4], [c[0] + off(), c[1] + off() * 0.5, c[2] + off()], 32, { dmg: 11, r: 0.2, mesh: orb(color, 0.17, 0xfffbe0), color });
  }

  facing(m: Mid): number {
    return this.angleTo(m.body.x, m.body.z);
  }

  /** Where the goblin's feet go next: a way (x, z) of length d to a wall, h above his floor; without one, a spot in the air beside you. */
  foothold(m: Mid): { x: number; z: number; d: number; h: number; wall: boolean } {
    const { x, y, z } = m.body;
    const p = this.host.player;
    const ray = this.host.rayWorld;
    const up = ray(x, y + 0.6, z, 0, 1, 0, 6);
    const h = Math.max(0.5, Math.min(2.5, up === null ? 2.5 : up + 0.6 - m.def.h - 0.2));
    let best = { x: 0, z: 0, d: 0, h: 0, wall: false };
    let top = -Infinity;
    const a0 = Math.random() * Math.PI;
    for (let i = 0; i < 20; i++) {
      const a = a0 + (i / 20) * Math.PI * 2;
      const [dx, dz] = [Math.sin(a), Math.cos(a)];
      // (Clear along the floor and up high; a wall only if it stands behind both.)
      const low = ray(x, y + 0.55, z, dx, 0, dz, 14);
      const high = ray(x, y + h + 0.5, z, dx, 0, dz, 14);
      const wall = low !== null && high !== null && Math.abs(low - high) < 0.5;
      const d = wall ? Math.min(low, high) - m.def.r - 0.08 : Math.min(3 + Math.random() * 3, (low ?? 11) - 0.8, (high ?? 11) - 0.8);
      if (d < 1.6) continue;
      const [ex, ez] = [x + dx * d, z + dz * d];
      const g = groundOf(this.host.world, ex, ez, y + 1);
      if (!Number.isFinite(g) || Math.abs(g - y) > 1.2 || this.host.isSafe(ex, ez)) continue;
      const off = Math.hypot(ex - p.x, ez - p.z);
      const score = (wall ? 9 : 0) - Math.abs(off - 4.5) * 0.8 + Math.random() * 2;
      if (score > top) [top, best] = [score, { x: dx, z: dz, d, h, wall }];
    }
    // (Shut in on every side: straight up.)
    return top > -Infinity ? best : { x: Math.sin(m.yaw), z: Math.cos(m.yaw), d: 0.05, h, wall: false };
  }

  /** His kick: dust off the wall, or a ring of light in the empty air. */
  kick(m: Mid, q: { x: number; z: number; wall: boolean }): void {
    this.say(m, 'step');
    const y = m.body.y - m.sunk + 0.3;
    const [x, z] = [m.body.x + q.x * 0.35, m.body.z + q.z * 0.35];
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      this.host.spark(x - q.z * Math.cos(a) * 0.45, y + Math.sin(a) * 0.45, z + q.x * Math.cos(a) * 0.45, q.wall ? 0xd8d0c0 : 0x8cff98, q.wall ? 5 : 3, 0.3);
    }
  }

  /** What the eye keeps of him for a moment, where he was. */
  shade(m: Mid): void {
    // (Not in your face: it would hide what comes next.)
    if (this.dist(m) < 2.4) return;
    const mat = basic(0x58ff6c, 0.34);
    // (Only the shapes, where they are now: cloning him whole would copy all his data as well.)
    const mesh = new THREE.Group();
    m.mesh.updateMatrixWorld(true);
    const back = m.mesh.matrixWorld.clone().invert();
    m.mesh.traverse((o) => {
      const q = o as THREE.Mesh;
      if (!q.isMesh || q.parent?.name === 'arc') return;
      const c = new THREE.Mesh(q.geometry, mat);
      c.matrixAutoUpdate = false;
      c.matrix.multiplyMatrices(back, q.matrixWorld);
      mesh.add(c);
    });
    mesh.rotation.copy(m.mesh.rotation);
    this.host.fx.add(mesh);
    this.shades.push({ mesh, mat, x: m.body.x, y: m.body.y - m.sunk, z: m.body.z, t: 0.28 });
  }

  /** Rush along a direction; the script watches for the touch. */
  dash(m: Mid, dir: [number, number, number], speed: number, t: number): void {
    const l = Math.hypot(...dir) || 1;
    m.bumped = false;
    m.track = false;
    m.drive = { k: 'dash', vx: (dir[0] / l) * speed, vy: (dir[1] / l) * speed, vz: (dir[2] / l) * speed, t };
  }

  mark(by: Mid, o: { shape?: 'circle' | 'line'; x: number; y?: number; z: number; yaw?: number; r: number; w?: number; warn: number; dmg?: number; prop?: () => THREE.Object3D; color?: number }): void {
    const line = o.shape === 'line';
    const color = o.color ?? WARN;
    const w = o.w ?? 0;
    const y = o.y ?? this.floorAt(o.x, o.z, this.host.player.y);
    const geo = () => (line ? new THREE.PlaneGeometry(w, o.r).rotateX(-Math.PI / 2).translate(0, 0, -o.r / 2) : new THREE.CircleGeometry(o.r, 40).rotateX(-Math.PI / 2));
    const g = new THREE.Group();
    const fill = new THREE.Mesh(geo(), basic(color, 0.4));
    fill.position.y = 0.012;
    g.add(new THREE.Mesh(geo(), basic(color, 0.2)), fill);
    if (!line) g.add(new THREE.Mesh(new THREE.RingGeometry(o.r - 0.07, o.r, 40).rotateX(-Math.PI / 2).translate(0, 0.02, 0), basic(0xfff0c8, 0.85)));
    g.rotation.y = o.yaw ?? 0;
    this.host.fx.add(g);
    const prop = o.prop?.() ?? null;
    if (prop) {
      prop.visible = false;
      this.host.fx.add(prop);
    }
    this.marks.push({ g, fill, shape: o.shape ?? 'circle', x: o.x, y: y + 0.04, z: o.z, yaw: o.yaw ?? 0, r: o.r, w, t: 0, warn: o.warn, dmg: o.dmg ?? 0, by, prop, done: false, color });
  }

  shoot(by: Mid, from: P, to: P, speed: number, o: { dmg: number; r?: number; mesh: THREE.Object3D; color: number; g?: number; ink?: boolean; life?: number }): void {
    const d = [to[0] - from[0], to[1] - from[1], to[2] - from[2]];
    const l = Math.hypot(d[0], d[1], d[2]) || 1;
    const g = o.g ?? 0;
    // (Lobbed ones are thrown so that they come down on the spot.)
    this.host.fx.add(o.mesh);
    this.shots.push({ x: from[0], y: from[1], z: from[2], vx: (d[0] / l) * speed, vy: (d[1] / l) * speed + (g * l) / speed / 2, vz: (d[2] / l) * speed, g, r: o.r ?? 0.25, dmg: o.dmg, life: o.life ?? 4, mesh: o.mesh, color: o.color, by, ink: !!o.ink });
  }

  wave(by: Mid, o: { max: number; speed: number; dmg?: number; slow?: number; color: number }): void {
    const g = new THREE.Group();
    for (const [k, op] of [[1, 0.8], [0.93, 0.35]] as const) g.add(new THREE.Mesh(new THREE.RingGeometry(0.965 * k, k, 72).rotateX(-Math.PI / 2), basic(o.color, op)));
    // (What nothing but a wall stops stands upright as well.)
    if (o.slow) g.add(new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 2.6, 60, 1, true).translate(0, 1.3, 0), basic(o.color, 0.16)));
    this.host.fx.add(g);
    this.waves.push({ x: by.body.x, y: this.floorAt(by.body.x, by.body.z, by.body.y) + 0.1, z: by.body.z, r: 0.5, max: o.max, speed: o.speed, mesh: g, by, dmg: o.dmg ?? 0, slow: o.slow ?? 0, hit: false });
  }

  fire(x: number, y: number, z: number, t: number): void {
    const g = new THREE.Group();
    for (let i = 0; i < 5; i++) {
      const f = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.8, 6).translate(0, 0.4, 0), basic([0xff5a18, 0xff8a24, 0xffc850][i % 3], 0.65));
      f.position.set(Math.cos(i * 2.4) * 0.32, 0, Math.sin(i * 2.4) * 0.32);
      g.add(f);
    }
    this.host.fx.add(g);
    this.fires.push({ x, y, z, t, mesh: g });
  }

  // --- each frame ---

  /** Returns false once it is gone. `hp`: whether it still lives. */
  update(m: Mid, hp: number, dt: number, frozen: boolean): boolean {
    m.t += dt;
    m.flash = Math.max(0, m.flash - dt * 5);
    m.flick -= dt;
    m.back -= dt;
    const { pack } = m;
    if (hp <= 0 && m.dying < 0) {
      m.dying = 0;
      m.drive = { k: 'stay' };
      if (pack.all.every((q) => q.dying >= 0)) this.quit(pack);
    }
    if (m.dying >= 0) {
      m.dying += dt;
      const len = m.id === 'flies' ? 0.5 : 1.3;
      m.pose = 'dizzy';
      m.mesh.rotation.z += dt * 2.2 * (m.n % 2 ? 1 : -1);
      if (m.def.flier) m.body.y -= dt * (1 + m.dying * 5);
      else m.sunk += dt * 0.7;
      m.alpha = Math.max(0, 1 - m.dying / len);
      this.show(m, dt);
      return m.dying < len;
    }
    const lead = pack.all.find((q) => q.dying < 0) === m;
    if (lead && !frozen) this.think(m, dt);
    m.alpha = pack.leaving ? m.alpha - dt / 1.5 : Math.min(1, m.alpha + dt / 1.2);
    if (m.alpha <= 0 && pack.leaving) return false;
    if (m.stun > 0) {
      m.stun -= dt;
      m.pose = 'dizzy';
      m.drive = m.def.flier ? { k: 'to', x: m.body.x, y: this.floorAt(m.body.x, m.body.z, m.body.y) + 0.3, z: m.body.z, speed: 4 } : { k: 'stay' };
      if (m.stun <= 0) this.settle(m);
    }
    if (!frozen && dt > 0) this.go(m, dt);
    if (m.track && m.stun <= 0 && !frozen) {
      const want = m.id === 'octopus' ? this.swimYaw(m) : this.angleTo(m.body.x, m.body.z);
      m.yaw = wrap(m.yaw + wrap(want - m.yaw) * Math.min(1, dt * (m.id === 'ghost' ? 3 : m.id === 'goblin' ? 14 : 7)));
    } else if (m.id === 'octopus' && m.pose === 'spin' && !frozen) m.yaw = wrap(m.yaw + dt * 13);
    this.show(m, dt);
    return true;
  }

  /** The octopus goes mantle first; it turns its side to you to spout, its arms to stab. */
  private swimYaw(m: Mid): number {
    const at = this.angleTo(m.body.x, m.body.z);
    if (m.pose === 'ready') return at + (Math.PI / 2) * m.pack.side;
    if (m.pose === 'strike') return at + Math.PI;
    return Math.hypot(m.v[0], m.v[2]) > 0.4 ? Math.atan2(-m.v[0], -m.v[2]) : m.yaw;
  }

  /** Dazed: whatever it was doing is over. */
  daze(m: Mid, t: number): void {
    m.stun = Math.max(m.stun, t);
    if (m.id === 'goblin') m.sunk = 0;
    if (m.pack.all.length === 1) this.quit(m.pack);
    m.track = true;
  }

  private quit(pack: Pack): void {
    pack.script = null;
    pack.move = null;
    pack.wait = 0.7;
    for (const q of this.marks) if (q.by.pack === pack && !q.done) q.t = Infinity;
    for (const q of this.waves) if (q.by.pack === pack) q.hit = true;
  }

  private settle(m: Mid): void {
    m.pose = 'rest';
    m.drive = { k: 'hover' };
    m.track = true;
    m.sunk = 0;
  }

  private think(m: Mid, dt: number): void {
    const { pack } = m;
    pack.age += dt;
    const all = pack.all.filter((q) => q.dying < 0);
    const seen = all.some((q) => this.sees(q));
    pack.lost = seen ? 0 : pack.lost + dt;
    if (!pack.awake) {
      if ((seen && this.dist(m) < 38) || m.flash > 0) {
        pack.awake = true;
        pack.wait = 1.2;
      } else if (pack.age > MID_TIME.bored) pack.leaving = true;
      return;
    }
    if (pack.lost > MID_TIME.lost) pack.leaving = true;
    if (pack.leaving) return;
    if ((pack.sideT -= dt) < 0) {
      pack.sideT = 3 + Math.random() * 4;
      pack.side = -pack.side;
    }
    if (m.stun > 0) return;
    pack.wait -= dt;
    if (pack.wait > 0) return;
    if (pack.script) {
      const r = pack.script.next();
      if (r.done) {
        pack.script = null;
        pack.move = null;
        pack.wait = m.def.rest * (0.8 + Math.random() * 0.5);
        for (const q of all) if (q.stun <= 0) this.settle(q);
      } else pack.wait = r.value;
      return;
    }
    // (Nothing to start while it cannot see you.)
    if (!seen || this.dist(m) > (m.def.flier || m.id !== 'ghost' ? 26 : 16)) return;
    const pool = m.def.moves.filter((q) => q !== pack.last);
    pack.move = this.only ?? (pack.last === 'ink' ? 'stab' : pool[Math.floor(Math.random() * pool.length)]);
    pack.last = pack.move;
    pack.script = MOVES[m.id][pack.move](this, m);
  }

  private go(m: Mid, dt: number): void {
    const b = m.body;
    const p = this.host.player;
    const [ox, oy, oz] = [b.x, b.y, b.z];
    b.kx = b.kz = 0;
    let want: [number, number, number] = [0, 0, 0];
    let snap = 6;
    const d = m.drive;
    if (d.k === 'dash') {
      want = [d.vx, d.vy, d.vz];
      snap = 60;
      d.t -= dt;
      if (d.t <= 0) m.drive = { k: 'stay' };
    } else if (d.k === 'to') {
      const q = [d.x - b.x, d.y - b.y, d.z - b.z];
      const l = Math.hypot(q[0], q[1], q[2]);
      const s = Math.min(d.speed, l * 6);
      if (l > 0.01) want = [(q[0] / l) * s, (q[1] / l) * s, (q[2] / l) * s];
      snap = 14;
    } else if (d.k === 'hover') {
      want = this.hover(m);
      if (m.id === 'flies' && m.pack.awake && this.evade(m, dt)) {
        want = m.slip.v;
        snap = 26;
      }
    }
    const k = 1 - Math.exp(-dt * snap);
    for (let i = 0; i < 3; i++) m.v[i] += (want[i] - m.v[i]) * k;
    const flat = Math.hypot(m.v[0], m.v[2]);
    if (m.def.flier) {
      const n = Math.max(1, Math.ceil((Math.hypot(...m.v) * dt) / 0.2));
      for (let i = 0; i < n; i++) {
        const [nx, nz] = [b.x + (m.v[0] * dt) / n, b.z + (m.v[2] * dt) / n];
        const r = resolveCylinder(nx, b.y, nz, m.def.r, m.def.h, this.host.world.boxes(nx, nz));
        b.x = r.x;
        b.z = r.z;
        let y = b.y + (m.v[1] * dt) / n;
        const top = b.y + headroom(this.host.world, b.x, b.y, b.z);
        y = Math.min(y, top - m.def.h - 0.1);
        const g = groundOf(this.host.world, b.x, b.z, b.y + 0.7);
        b.y = Math.max(y, g + 0.12);
      }
    } else {
      // On its feet: never off a ledge, never through a doorway home.
      const l = flat || 1;
      const ahead = 0.6 + flat * 0.12;
      const [ax, az] = [b.x + (m.v[0] / l) * ahead, b.z + (m.v[2] / l) * ahead];
      const g = groundOf(this.host.world, ax, az, b.y + 1);
      const stop = flat < 0.05 || !Number.isFinite(g) || g < b.y - 1.6 || this.host.isSafe(ax, az);
      b.yaw = Math.atan2(-m.v[0], -m.v[2]);
      b.step(dt, { forward: stop ? 0 : 1, strafe: 0, sprint: false, crouch: false, jump: false, speed: flat }, this.host.world);
      if (m.def.r > 0.32) {
        const r = resolveCylinder(b.x, b.y, b.z, m.def.r, m.def.h, this.host.world.boxes(b.x, b.z), 0.45);
        b.x = r.x;
        b.z = r.z;
      }
      if (stop) m.v[0] = m.v[2] = 0;
    }
    const round = this.host.world.round?.();
    if (round) {
      const l = Math.hypot(b.x, b.z);
      const lim = round - m.def.r;
      if (l > lim) (b.x *= lim / l), (b.z *= lim / l);
    }
    const moved = Math.hypot(b.x - ox, b.y - oy, b.z - oz) / dt;
    if (d.k === 'dash' && moved < Math.hypot(d.vx, d.vy, d.vz) * 0.35) {
      m.bumped = true;
      m.drive = { k: 'stay' };
    }
    m.speed = Math.hypot(b.x - ox, b.z - oz) / dt;
    m.walk += Math.max(m.speed, m.id === 'dashman' ? 4 : 0) * dt;
    // (Gone off the world after you, or the other way round: back to where it can be.)
    if (b.y < p.y - 25) m.pack.leaving = true;
  }

  /**
   * A fly you take aim at darts aside, square to your aim, after a moment's
   * notice; then it needs a breath before it can do so again. Not while it
   * attacks, nor within arm's reach: that is when to hit it.
   */
  private evade(m: Mid, dt: number): boolean {
    const p = this.host.player;
    const b = m.body;
    const q = m.slip;
    q.cool -= dt;
    if (q.t > 0) {
      q.t -= dt;
      // It goes on round you from where it has got to.
      if (q.t <= 0) q.turn += wrap(Math.atan2(b.z - p.z, b.x - p.x) - this.orbit(m));
      return true;
    }
    const cp = Math.cos(p.pitch);
    const d: P = [p.dirX * cp, Math.sin(p.pitch), p.dirZ * cp];
    const to: P = [b.x - p.x, b.y + 0.2 - (p.y + p.eye), b.z - p.z];
    const along = to[0] * d[0] + to[1] * d[1] + to[2] * d[2];
    const off: P = [to[0] - d[0] * along, to[1] - d[1] * along, to[2] - d[2] * along];
    const l = Math.hypot(...off);
    if (along < 2.6 || along > 40 || l > 0.45 + along * 0.02) {
      q.aimed = 0;
      return false;
    }
    q.aimed += dt;
    if (q.aimed < 0.16 || q.cool > 0) return false;
    // Away from the line of aim, mostly sideways, now up and now down.
    const side = Math.sign(off[0] * -d[2] + off[2] * d[0]) || (m.n % 2 ? 1 : -1);
    const n = Math.hypot(d[0], d[2]) || 1;
    q.v = [(-d[2] / n) * side * 11, (b.y - this.ground > 2.2 ? -1 : 1) * (1 + Math.random() * 4), (d[0] / n) * side * 11];
    q.t = 0.2;
    q.cool = 0.7 + Math.random() * 0.5;
    q.aimed = 0;
    return true;
  }

  /** Where on its round about you a fly means to be. */
  private orbit(m: Mid): number {
    return m.t * 1.5 * (m.n % 2 ? 1 : -1) + (m.n / SWARM) * TAU + m.slip.turn;
  }

  /** Between motions: at its favourite distance, going round you. */
  private hover(m: Mid): [number, number, number] {
    const p = this.host.player;
    const b = m.body;
    const { pack, def } = m;
    if (!pack.awake) {
      // Not aware of you yet: about its place.
      const a = m.t * 0.5 + m.n;
      const [tx, tz] = [m.home[0] + Math.cos(a) * 2.2, m.home[2] + Math.sin(a) * 2.2];
      const ty = m.home[1] + def.alt;
      return [(tx - b.x) * 0.9, def.flier ? ty - b.y : 0, (tz - b.z) * 0.9];
    }
    if (m.id === 'flies') {
      const a = this.orbit(m);
      const r = def.near + Math.sin(m.t * 2.1 + m.n * 2) * 1.4;
      const q = [p.x + Math.cos(a) * r - b.x, this.ground + def.alt + Math.sin(m.t * 3.3 + m.n) * 0.7 - b.y, p.z + Math.sin(a) * r - b.z];
      const l = Math.hypot(q[0], q[1], q[2]) || 1;
      const s = Math.min(def.speed, l * 4);
      return [(q[0] / l) * s, (q[1] / l) * s, (q[2] / l) * s];
    }
    const [dx, dz] = [p.x - b.x, p.z - b.z];
    const l = Math.hypot(dx, dz) || 1;
    const gap = l - def.near;
    const go = Math.max(-1, Math.min(1, gap / 2.5));
    const round = Math.abs(gap) < 5 && m.id !== 'ghost' ? pack.side * (m.id === 'dashman' ? 1 : 0.6) : 0;
    let [vx, vz] = [(dx / l) * go - (dz / l) * round, (dz / l) * go + (dx / l) * round];
    const n = Math.hypot(vx, vz);
    const s = def.speed / Math.max(1, n);
    [vx, vz] = [vx * s, vz * s];
    return [vx, def.flier ? (this.ground + def.alt + Math.sin(m.t * 1.6) * 0.3 - b.y) * 1.6 : 0, vz];
  }

  private show(m: Mid, dt: number): void {
    const [rx, rz] = this.host.toRender(m.body.x, m.body.z);
    m.mesh.position.set(rx, m.body.y - m.sunk, rz);
    m.mesh.rotation.y = m.yaw;
    animateMid(m.mesh, m.id, m.flick > 0 && m.pose !== 'spin' ? 'strike' : m.pose, m.t, m.walk, m.speed, dt);
    const red = 1 - m.flash * 0.6;
    m.mesh.traverse((o) => {
      const mat = (o as THREE.Mesh).material as THREE.MeshBasicMaterial | undefined;
      if (!mat) return;
      mat.userData.base ??= mat.opacity;
      mat.userData.color ??= mat.color.clone();
      mat.opacity = Math.max(0, m.alpha) * (mat.userData.base as number);
      const c = mat.userData.color as THREE.Color;
      mat.color.setRGB(c.r, c.g * red, c.b * red);
    });
  }

  // --- what is under way in the world ---

  updateHazards(dt: number): void {
    this.shades = this.shades.filter((q) => {
      q.t -= dt;
      const [rx, rz] = this.host.toRender(q.x, q.z);
      q.mesh.position.set(rx, q.y, rz);
      q.mat.opacity = Math.max(0, q.t / 0.28) * 0.34;
      q.mesh.visible = Math.hypot(q.x - this.host.player.x, q.z - this.host.player.z) > 1.8;
      if (q.t <= 0) this.fade(q);
      return q.t > 0;
    });
    const p = this.host.player;
    const place = (o: THREE.Object3D, x: number, y: number, z: number) => {
      const [rx, rz] = this.host.toRender(x, z);
      o.position.set(rx, y, rz);
    };
    this.marks = this.marks.filter((q) => {
      q.t += dt;
      const u = q.t / q.warn;
      place(q.g, q.x, q.y, q.z);
      if (q.shape === 'line') q.fill.scale.set(1, 1, Math.min(1, u));
      else q.fill.scale.set(Math.min(1, u), 1, Math.min(1, u));
      if (q.prop) {
        // It hangs above, then stabs, stays a moment and is drawn up again.
        q.prop.visible = true;
        const h = u < 1 ? 5 - Math.pow(Math.max(0, u - 0.82) / 0.18, 2) * 5 : Math.max(0, (q.t - q.warn - 0.35) * 14);
        place(q.prop, q.x, q.y + h, q.z);
      }
      if (u >= 1 && !q.done && Number.isFinite(q.t)) {
        q.done = true;
        q.g.visible = false;
        if (q.dmg) {
          const [dx, dz] = [p.x - q.x, p.z - q.z];
          let inside = Math.hypot(dx, dz) < q.r + 0.15;
          if (q.shape === 'line') {
            const [fx, fz] = fwd(q.yaw);
            const a = dx * fx + dz * fz;
            inside = a > -0.3 && a < q.r + 0.3 && Math.abs(dx * fz - dz * fx) < q.w / 2 + 0.2;
          }
          if (inside && p.y < q.y + 2.6 && p.y > q.y - 1.5 && this.host.hit(q.dmg, q.prop ? null : [-dx, -dz], q.by.def.name) === 'full') p.knock(dx || 0.01, dz, 3, 2);
          for (let i = 0; i < 6; i++) this.host.spark(q.x + Math.cos(i) * q.r * 0.6, q.y + 0.2, q.z + Math.sin(i) * q.r * 0.6, q.color, 4, 0.3);
          this.host.audio.entityVoice('step', this.pan(q.x, q.z), Math.hypot(p.x - q.x, p.z - q.z));
        }
      }
      const keep = q.t < q.warn + (q.prop ? 0.75 : 0.02);
      if (!keep) {
        drop(q.g);
        if (q.prop) drop(q.prop);
      }
      return keep;
    });

    this.shots = this.shots.filter((q) => {
      q.life -= dt;
      const l = Math.hypot(q.vx, q.vy, q.vz) || 1;
      const w = this.host.rayWorld(q.x, q.y, q.z, q.vx / l, q.vy / l, q.vz / l, l * dt + q.r * 0.5);
      // Nearest point of this frame's path to you.
      const cy = Math.max(p.y + 0.2, Math.min(p.y + 1.6, q.y));
      const u = Math.max(0, Math.min(1, dt > 0 ? ((p.x - q.x) * q.vx + (cy - q.y) * q.vy + (p.z - q.z) * q.vz) / (l * l * dt) : 0));
      const [ex, ey, ez] = [q.x + q.vx * dt * u - p.x, q.y + q.vy * dt * u - cy, q.z + q.vz * dt * u - p.z];
      let gone = q.life <= 0;
      if (Math.hypot(ex, ey, ez) < q.r + 0.32) {
        gone = true;
        const r = this.host.hit(q.dmg, [q.x - p.x || -q.vx, q.z - p.z || -q.vz], q.by.def.name, () => {
          const mesh = q.mesh;
          q.mesh = new THREE.Object3D();
          return { mesh, x: q.x, y: q.y, z: q.z, vx: q.vx, vy: q.vy, vz: q.vz, r: q.r, color: q.color, by: q.by.body, drop };
        });
        if (q.ink && r === 'full') this.host.ink(4.5);
      } else if (w !== null) gone = true;
      q.vy -= q.g * dt;
      q.x += q.vx * dt;
      q.y += q.vy * dt;
      q.z += q.vz * dt;
      place(q.mesh, q.x, q.y, q.z);
      q.mesh.rotation.set(Math.atan2(q.vy, Math.hypot(q.vx, q.vz)), Math.atan2(-q.vx, -q.vz), 0, 'YXZ');
      if (gone) {
        for (let i = 0; i < 5; i++) this.host.spark(q.x + (Math.random() - 0.5) * 0.5, q.y + (Math.random() - 0.5) * 0.5, q.z + (Math.random() - 0.5) * 0.5, q.color, q.ink ? 7 : 3, 0.3);
        drop(q.mesh);
      }
      return !gone;
    });

    this.waves = this.waves.filter((q) => {
      const was = q.r;
      q.r += q.speed * dt;
      place(q.mesh, q.x, q.y, q.z);
      q.mesh.scale.set(q.r, 1, q.r);
      const fade = Math.min(1, (q.max - q.r) / 3);
      for (const c of q.mesh.children) {
        const mat = (c as THREE.Mesh).material as THREE.MeshBasicMaterial;
        mat.userData.base ??= mat.opacity;
        mat.opacity = (mat.userData.base as number) * Math.max(0, fade);
      }
      const d = Math.hypot(p.x - q.x, p.z - q.z);
      if (!q.hit && d >= was - 0.3 && d <= q.r + 0.3) {
        // A low ring can be leapt over; the other kind needs a wall in between.
        if (q.slow ? Math.abs(p.y - q.y) < 5 && this.sees(q.by) : p.y < q.y + 0.55 && p.y > q.y - 1.5) {
          q.hit = true;
          if (q.slow) this.host.slow(q.slow);
          if (q.dmg) this.host.hit(q.dmg, [q.x - p.x, q.z - p.z], q.by.def.name);
        }
      }
      if (q.r >= q.max) drop(q.mesh);
      return q.r < q.max;
    });

    this.burnT -= dt;
    this.fires = this.fires.filter((q) => {
      q.t -= dt;
      place(q.mesh, q.x, q.y, q.z);
      q.mesh.children.forEach((c, i) => c.scale.setScalar(Math.min(1, q.t * 1.5) * (0.8 + 0.3 * Math.sin(q.t * 14 + i * 2))));
      if (this.burnT <= 0 && Math.hypot(p.x - q.x, p.z - q.z) < 0.85 && p.y < q.y + 0.7 && p.y > q.y - 1) {
        this.burnT = 0.6;
        this.host.hit(5, null, MIDS.wheel.name);
      }
      if (q.t <= 0) drop(q.mesh);
      return q.t > 0;
    });
  }
}

type P = [number, number, number];
type Move = (s: MidSystem, m: Mid) => Generator<number, void>;

const chest = (s: MidSystem): P => [s.host.player.x, s.host.player.y + 1.1, s.host.player.z];
/** Until its dash is over (or at most `max` s), striking once on the way. */
function* sweep(s: MidSystem, m: Mid, r: number, dmg: number, knock: number, each?: () => void): Generator<number, 'full' | 'met' | null | undefined> {
  let done: 'full' | 'met' | null | undefined;
  while (m.drive.k === 'dash') {
    if (done === undefined && s.touches(m, r)) done = s.strike(m, dmg, knock, 3);
    each?.();
    yield 0;
  }
  return done;
}

/** The runner's blow: into your back it lands; into your face it is the runner who sees stars. */
export function* tackle(s: MidSystem, m: Mid): Generator<number, void> {
  const p = s.host.player;
  while (m.drive.k === 'dash') {
    if (s.touches(m, 0.55)) {
      if (!atBack(p.yaw, p.x, p.z, m.body.x, m.body.z) && p.dirX * (m.body.x - p.x) + p.dirZ * (m.body.z - p.z) > 0.45 * s.dist(m)) {
        s.say(m, 'stomp');
        s.note(m, 'toy', 330, 0.7);
        for (let i = 0; i < 6; i++) s.host.spark(m.body.x + Math.cos(i) * 0.4, m.body.y + 1.9, m.body.z + Math.sin(i) * 0.4, 0xffe070, 3, 0.7);
        m.body.x += (m.body.x - p.x) * 0.6;
        m.body.z += (m.body.z - p.z) * 0.6;
        s.host.own(m, -0.12);
        s.daze(m, 2.8);
        return;
      }
      s.strike(m, 24, 7, 3);
      m.drive = { k: 'stay' };
      break;
    }
    yield 0;
  }
  yield 0.35;
}

const MOVES: Record<MidId, Record<string, Move>> = {
  doctor: {
    // Its hands race round, then time thickens about you.
    *tick(s, m) {
      m.pose = 'spin';
      m.drive = { k: 'stay' };
      for (let i = 0; i < 4; i++) {
        s.note(m, 'toy', i % 2 ? 294 : 392, 0.16);
        yield 0.28;
      }
      s.note(m, 'bell', 196, 2.2);
      s.wave(m, { max: 17, speed: 15, slow: 5, color: 0xf0d480 });
      yield 0.9;
    },
    // Straight down on you, fist first; then up again.
    *dive(s, m) {
      m.pose = 'ready';
      s.note(m, 'bell', 262, 0.6);
      m.drive = { k: 'to', x: m.body.x, y: m.body.y + 1, z: m.body.z, speed: 3 };
      yield 0.45;
      const p = s.host.player;
      const [x, y, z] = [p.x, p.y, p.z];
      s.mark(m, { x, z, r: 1.5, warn: 0.62 });
      yield 0.34;
      m.pose = 'strike';
      s.say(m, 'swish');
      const d: P = [x - m.body.x, y + 0.2 - m.body.y, z - m.body.z];
      const l = Math.hypot(...d);
      s.dash(m, d, Math.max(18, l / 0.4), Math.min(0.42, l / 18));
      yield* sweep(s, m, 0.95, 22, 6);
      s.say(m, 'stomp');
      m.drive = { k: 'stay' };
      // It needs a moment to gather itself: your chance.
      yield 1.0;
      m.pose = 'rest';
      m.track = true;
      m.drive = { k: 'hover' };
      yield 0.5;
    },
    // Clock hands thrown like knives.
    *hands(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'bell', 330, 0.5);
      yield 0.6;
      m.pose = 'strike';
      for (let i = -1; i <= 1; i++) {
        const c = chest(s);
        const a = i * 0.16;
        const [dx, dz] = [c[0] - m.body.x, c[2] - m.body.z];
        s.shoot(m, [m.body.x, m.body.y + 1.3, m.body.z], [m.body.x + dx * Math.cos(a) - dz * Math.sin(a), c[1], m.body.z + dz * Math.cos(a) + dx * Math.sin(a)], 15, { dmg: 13, mesh: clockHand(), color: 0xe0b04c });
        s.say(m, 'whoosh');
        yield 0.16;
      }
      yield 0.4;
    },
  },
  wheel: {
    *charge(s, m) {
      for (let n = 0; n < 2; n++) {
        m.pose = 'ready';
        m.track = true;
        m.drive = { k: 'stay' };
        s.say(m, 'growl');
        yield 0.55;
        const yaw = Math.atan2(-(s.host.player.x - m.body.x), -(s.host.player.z - m.body.z));
        m.yaw = yaw;
        m.track = false;
        s.mark(m, { shape: 'line', x: m.body.x, z: m.body.z, y: m.body.y, yaw, r: 17, w: 1.7, warn: 0.5 });
        yield 0.45;
        m.pose = 'strike';
        s.say(m, 'whoosh');
        const [dx, dz] = fwd(yaw);
        s.dash(m, [dx, 0, dz], 20, 0.85);
        let [lx, lz] = [m.body.x, m.body.z];
        yield* sweep(s, m, 0.75, 26, 9, () => {
          if (Math.hypot(m.body.x - lx, m.body.z - lz) < 1.5) return;
          s.fire(lx, m.body.y, lz, 3);
          [lx, lz] = [m.body.x, m.body.z];
        });
        if (m.bumped) {
          s.say(m, 'boom');
          s.daze(m, 1.9);
          return;
        }
        yield 0.35;
      }
    },
    // Round you, leaving a ring of fire, then through the middle.
    *orbit(s, m) {
      const p = s.host.player;
      m.pose = 'strike';
      m.track = false;
      s.say(m, 'growl');
      let a = Math.atan2(m.body.z - p.z, m.body.x - p.x);
      const [cx, cz] = [p.x, p.z];
      let left = 0;
      for (let t = 0; t < 1.9; t += 0.05) {
        a += 0.05 * 2.6 * m.pack.side;
        const [x, z] = [cx + Math.cos(a) * 5.5, cz + Math.sin(a) * 5.5];
        m.yaw = Math.atan2(-(x - m.body.x), -(z - m.body.z));
        m.drive = { k: 'to', x, y: m.body.y, z, speed: 16 };
        if ((left -= 0.05) <= 0 && t > 0.3) {
          left = 0.12;
          s.fire(m.body.x, m.body.y, m.body.z, 3.6);
        }
        if (s.touches(m, 0.75) && s.strike(m, 16, 7, 3)) break;
        yield 0.05;
      }
      yield* MOVES.wheel.charge(s, m);
    },
    // Wobbling where it stands, it throws its flames all round.
    *flare(s, m) {
      m.pose = 'spin';
      m.drive = { k: 'stay' };
      s.say(m, 'hiss');
      yield 0.8;
      for (let k = 0; k < 2; k++) {
        const base = m.yaw + k * 0.26;
        for (let i = 0; i < 12; i++) {
          const [dx, dz] = fwd(base + (i / 12) * TAU);
          s.shoot(m, [m.body.x + dx, m.body.y + 0.9, m.body.z + dz], [m.body.x + dx * 9, m.body.y + 0.9, m.body.z + dz * 9], 9, { dmg: 12, r: 0.32, mesh: orb(0xff7a28, 0.36, 0xfff0a0), color: 0xff8a30, life: 2.6 });
        }
        s.say(m, 'whoosh');
        yield 0.7;
      }
    },
  },
  ghost: {
    // Slow, and terrible: the claws go up, and come down where you were.
    *reap(s, m) {
      for (let t = 0; t < 2.5 && s.dist(m) > 3; t += 0.05) {
        m.drive = { k: 'to', x: s.host.player.x, y: m.body.y, z: s.host.player.z, speed: 4.4 };
        yield 0.05;
      }
      yield* claws(s, m);
    },
    // Into the floor - and out of it again behind you.
    *sink(s, m) {
      m.drive = { k: 'stay' };
      s.note(m, 'whale', 110, 1.4);
      for (let i = 0; i < 12; i++) {
        m.sunk = (i / 11) * 2.8;
        yield 0.05;
      }
      const p = s.host.player;
      const w = s.host.rayWorld(p.x, p.y + 1, p.z, -p.dirX, 0, -p.dirZ, 3.4);
      const back = Math.max(0, (w ?? 3.4) - 0.7);
      const [x, z] = [p.x - p.dirX * back, p.z - p.dirZ * back];
      const g = groundOf(s.host.world, x, z, p.y + 0.6);
      if (Number.isFinite(g) && Math.abs(g - p.y) < 1.5 && !s.host.isSafe(x, z)) {
        m.body.x = x;
        m.body.y = g;
        m.body.z = z;
      }
      s.mark(m, { x: m.body.x, z: m.body.z, r: 0.9, warn: 0.7, color: 0x9080d0 });
      yield 0.45;
      s.say(m, 'groan');
      for (let i = 11; i >= 0; i--) {
        m.sunk = (i / 11) * 2.8;
        yield 0.04;
      }
      yield* claws(s, m);
    },
    // Its arms open: three slow rings along the floor. Leap over them.
    *wail(s, m) {
      m.pose = 'spin';
      m.drive = { k: 'stay' };
      s.note(m, 'whale', 165, 2.2);
      yield 0.8;
      for (let i = 0; i < 3; i++) {
        s.wave(m, { max: 16, speed: 7.5, dmg: 16, color: 0xb8a8f0 });
        s.note(m, 'whale', 131 - i * 12, 1);
        yield 0.85;
      }
      yield 0.4;
    },
  },
  dashman: {
    // Round behind you, a crouch, and at your back.
    *behind(s, m) {
      const p = s.host.player;
      let a = Math.atan2(m.body.z - p.z, m.body.x - p.x);
      for (let t = 0; t < 2.4; t += 0.03) {
        const back = Math.atan2(-p.dirZ, -p.dirX);
        const off = wrap(back - a);
        if (Math.abs(off) < 0.3 && s.dist(m) < 6) break;
        a += Math.sign(off) * Math.min(Math.abs(off), 0.03 * 5.4);
        m.drive = { k: 'to', x: p.x + Math.cos(a) * 4.6, y: m.body.y, z: p.z + Math.sin(a) * 4.6, speed: 22 };
        yield 0.03;
      }
      yield* spring(s, m, 0.42);
    },
    // Straight past you and back again.
    *pass(s, m) {
      yield* spring(s, m, 0.4);
      if (m.stun > 0) return;
      yield* spring(s, m, 0.34);
    },
    // One way, the other way, then low along the ground.
    *slide(s, m) {
      const p = s.host.player;
      for (const k of [1, -1]) {
        const [dx, dz] = [p.x - m.body.x, p.z - m.body.z];
        const l = Math.hypot(dx, dz) || 1;
        s.dash(m, [(-dz / l) * k * m.pack.side + (dx / l) * 0.3, 0, (dx / l) * k * m.pack.side + (dz / l) * 0.3], 21, 0.19);
        m.track = true;
        s.say(m, 'swish');
        yield 0.24;
      }
      yield* spring(s, m, 0.34);
    },
  },
  octopus: {
    // It swells, and your sight goes black.
    *ink(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'whale', 147, 0.8);
      yield 0.85;
      for (let i = 0; i < 3; i++) {
        s.shoot(m, [m.body.x, m.body.y + 0.35, m.body.z], chest(s), 13, { dmg: 4, r: 0.4, mesh: orb(0x181020, 0.45, 0x050308), color: 0x14101c, ink: true });
        s.say(m, 'whoosh');
        yield 0.22;
      }
      yield 0.3;
    },
    // Tentacles from above, one after another: the last ring of light is where.
    *stab(s, m) {
      m.pose = 'strike';
      m.drive = { k: 'hover' };
      s.say(m, 'groan');
      const p = s.host.player;
      for (let i = 0; i < 6; i++) {
        s.mark(m, { x: p.x, z: p.z, r: 1.25, warn: 0.85, dmg: 18, prop: tentacle });
        if (i % 2) {
          const a = Math.random() * TAU;
          s.mark(m, { x: p.x + Math.cos(a) * 2.8, z: p.z + Math.sin(a) * 2.8, r: 1.25, warn: 1.0, dmg: 18, prop: tentacle });
        }
        yield 0.42;
      }
      yield 0.7;
    },
    // Down beside you, arms out, round and round.
    *whirl(s, m) {
      const p = s.host.player;
      s.note(m, 'whale', 196, 0.8);
      m.pose = 'ready';
      const [x, y, z] = [p.x, p.y + 0.7, p.z];
      s.mark(m, { x, z, r: 3, warn: 1.05 });
      m.drive = { k: 'to', x, y: y + 1.6, z, speed: 13 };
      yield 1.0;
      m.pose = 'spin';
      m.track = false;
      m.drive = { k: 'to', x, y: y - 0.3, z, speed: 13 };
      s.say(m, 'whirr');
      for (let t = 0; t < 1.1; t += 0.05) {
        if (t > 0.08 && s.touches(m, 2.6)) {
          s.strike(m, 22, 9, 4);
          yield 0.6;
          break;
        }
        yield 0.05;
      }
      yield 0.6;
    },
  },
  bee: {
    *squirt(s, m) {
      m.pose = 'ready';
      s.say(m, 'whirr');
      yield 0.5;
      for (let i = 0; i < 4; i++) {
        const [fx, fz] = fwd(m.yaw);
        m.pose = i % 2 ? 'ready' : 'strike';
        s.shoot(m, [m.body.x + fx * 1.3, m.body.y + 0.4, m.body.z + fz * 1.3], chest(s), 17, { dmg: 10, r: 0.2, mesh: drip(), color: 0x58d89a });
        s.say(m, 'whoosh');
        yield 0.26;
      }
      yield 0.3;
    },
    // The needle settles on a line, then the bee is at the end of it.
    *sting(s, m) {
      m.pose = 'ready';
      s.say(m, 'whirr');
      const p = s.host.player;
      m.drive = { k: 'to', x: m.body.x, y: p.y + 0.9, z: m.body.z, speed: 7 };
      yield 0.55;
      m.pose = 'strike';
      const c = chest(s);
      m.yaw = Math.atan2(-(c[0] - m.body.x), -(c[2] - m.body.z));
      m.track = false;
      s.mark(m, { shape: 'line', x: m.body.x, z: m.body.z, yaw: m.yaw, r: 16, w: 0.8, warn: 0.45 });
      m.drive = { k: 'stay' };
      yield 0.42;
      s.say(m, 'swish');
      s.dash(m, [c[0] - m.body.x, c[1] - 0.4 - m.body.y, c[2] - m.body.z], 24, 0.62);
      yield* sweep(s, m, 0.75, 20, 5);
      if (m.bumped) {
        // Stuck in the wall by its needle.
        s.daze(m, 1.8);
        return;
      }
      yield 0.5;
    },
    // Up to the ceiling, and a shower from there.
    *shower(s, m) {
      m.pose = 'spin';
      s.say(m, 'whirr');
      m.drive = { k: 'to', x: m.body.x, y: m.body.y + 2, z: m.body.z, speed: 6 };
      yield 0.6;
      const p = s.host.player;
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4;
        const r = i % 3 ? 1.2 + i * 0.32 : 0;
        s.mark(m, { x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, r: 1.05, warn: 0.9, dmg: 12, prop: () => orb(0x58d89a, 0.32, 0xd8ffe8), color: 0x48c888 });
        yield 0.17;
      }
      yield 0.9;
    },
  },
  goblin: {
    // Through you and through you again, each time from another side.
    *flurry(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'toy', 392, 0.35);
      yield 0.3;
      for (let i = 0; i < 6; i++) {
        m.pose = 'ready';
        m.track = true;
        yield i ? 0.09 : 0.02;
        const p = s.host.player;
        const [dx, dz] = [p.x - m.body.x, p.z - m.body.z];
        const l = Math.hypot(dx, dz) || 1;
        const far = l + 2.6;
        // (Passing a little to one side, he comes round to a new one.)
        const k = (i % 2 ? 1 : -1) * m.pack.side * 0.45;
        const to: P = [dx - (dz / l) * k, 0, dz + (dx / l) * k];
        const yaw = Math.atan2(-to[0], -to[2]);
        s.mark(m, { shape: 'line', x: m.body.x, z: m.body.z, y: m.body.y, yaw, r: far, w: 0.6, warn: 0.16, color: 0xffd860 });
        yield 0.13;
        m.yaw = yaw;
        m.pose = 'strike';
        s.say(m, 'swish');
        s.dash(m, to, 34, Math.min(0.5, far / 34));
        yield* sweep(s, m, 0.95, 13, 2);
      }
      yield* breathe(s, m, 0.95);
    },
    // The flash step: up a wall, off it to another, and down on you. Where there is no wall he kicks the air.
    *shunpo(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'toy', 440, 0.2);
      yield 0.28;
      for (let i = 0; i < 3; i++) {
        for (let j = 0; j < 2; j++) {
          const q = s.foothold(m);
          const h = Math.max(0, -m.sunk);
          const T = Math.max(0.1, q.d / 36);
          m.yaw = Math.atan2(-q.x, -q.z);
          m.pose = 'dart';
          s.say(m, 'whoosh');
          s.shade(m);
          s.dash(m, [q.x, 0, q.z], q.d / T, T);
          let gap = 0;
          for (let d = m.drive as Drive; d.k === 'dash'; d = m.drive as Drive) {
            m.sunk = -(h + (q.h - h) * Math.min(1, Math.max(0, 1 - d.t / T)));
            if (++gap % 3 === 0) s.shade(m);
            yield 0;
          }
          m.sunk = -q.h;
          // Feet against it, facing you.
          m.pose = 'kick';
          m.track = true;
          m.yaw = s.facing(m);
          s.kick(m, q);
          yield j ? 0.16 : 0.09;
        }
        const p = s.host.player;
        const [dx, dz] = [p.x - m.body.x, p.z - m.body.z];
        const l = Math.hypot(dx, dz) || 1;
        const far = l + 1.4;
        s.mark(m, { x: p.x, z: p.z, r: 1.25, warn: 0.2 + l / 32, color: 0xffd860 });
        yield 0.2;
        const h = -m.sunk;
        m.yaw = Math.atan2(-dx, -dz);
        m.pose = 'strike';
        s.say(m, 'swish');
        s.shade(m);
        const T = Math.max(0.08, far / 32);
        s.dash(m, [dx, 0, dz], far / T, T);
        let gap = 0;
        yield* sweep(s, m, 1.0, 17, 5, () => {
          // (Down to your feet by the time he is there.)
          const u = m.drive.k === 'dash' ? 1 - m.drive.t / T : 1;
          m.sunk = -h * Math.max(0, 1 - (u * far) / l);
          if (++gap % 3 === 0) s.shade(m);
        });
        m.sunk = 0;
        yield 0.12;
      }
      yield* breathe(s, m, 1.0);
    },
    // A wheel of light: head over heels through the air, through you and back again; nothing gets past the blade.
    *whirl(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'toy', 330, 0.3);
      yield 0.26;
      for (let i = 0; i < 3; i++) {
        const p = s.host.player;
        const [dx, dz] = [p.x - m.body.x, p.z - m.body.z];
        const l = Math.hypot(dx, dz) || 1;
        const far = l + 3;
        m.pose = 'spin';
        m.track = false;
        m.yaw = Math.atan2(-dx, -dz);
        s.mark(m, { shape: 'line', x: m.body.x, z: m.body.z, y: m.body.y, yaw: m.yaw, r: far, w: 0.7, warn: 0.14, color: 0xffd860 });
        yield 0.11;
        const h = Math.max(0, -m.sunk);
        const T = far / 27;
        s.say(m, 'swish');
        s.dash(m, [dx, 0, dz], 27, T);
        let gap = 0;
        yield* sweep(s, m, 1.1, 14, 4, () => {
          const u = m.drive.k === 'dash' ? Math.min(1, 1 - m.drive.t / T) : 1;
          // (He does not touch the ground until the last.)
          m.sunk = -(h + ((i < 2 ? 0.8 : 0) - h) * u + Math.sin(Math.PI * u) * 0.8);
          if (++gap % 3 === 0) s.shade(m);
        });
        m.sunk = i < 2 ? Math.min(m.sunk, -0.6) : 0;
      }
      yield* breathe(s, m, 1.2);
    },
    // Cuts at the empty air, and the cuts fly.
    *crescents(s, m) {
      m.pose = 'ready';
      m.drive = { k: 'stay' };
      s.note(m, 'toy', 494, 0.3);
      yield 0.32;
      for (let i = 0; i < 7; i++) {
        m.pose = 'strike';
        const c = chest(s);
        const [fx, fz] = fwd(m.yaw);
        const from: P = [m.body.x + fx * 0.6, m.body.y + 0.8, m.body.z + fz * 0.6];
        // (Every third one is ahead of you.)
        const lead = i % 3 === 2 ? 0.35 : 0;
        const b = s.host.player;
        s.shoot(m, from, [c[0] - fz * lead * m.pack.side * Math.min(5, b.speed), c[1], c[2] + fx * lead * m.pack.side * Math.min(5, b.speed)], 25, { dmg: 11, r: 0.45, mesh: crescent(i % 2 ? 0.95 : -0.95), color: 0x7dff88 });
        s.say(m, 'swish');
        yield 0.1;
        m.pose = 'ready';
        yield 0.07;
      }
      yield* breathe(s, m, 0.8);
    },
  },
  flies: {
    // One after another they dart in.
    *bite(s, m) {
      const all = m.pack.all.filter((q) => q.dying < 0);
      for (const q of all) {
        if (q.dying >= 0) continue;
        q.pose = 'ready';
        q.drive = { k: 'stay' };
        s.say(q, 'whirr');
        yield 0.3;
        yield* dart([q], s, 15, 0.55);
        calm(q);
        yield 0.1;
      }
    },
    // A ring closes in from every side: leap, or break through it.
    *close(s, m) {
      const all = m.pack.all.filter((q) => q.dying < 0);
      const p = s.host.player;
      const [x, y, z] = [p.x, p.y, p.z];
      all.forEach((q, i) => {
        const a = (i / all.length) * TAU;
        q.drive = { k: 'to', x: x + Math.cos(a) * 5, y: y + 0.9, z: z + Math.sin(a) * 5, speed: 12 };
      });
      yield 0.9;
      s.mark(m, { x, z, r: 1.3, warn: 0.6 });
      for (const q of all) q.pose = 'ready';
      s.say(m, 'whirr');
      yield 0.55;
      yield* dart(all, s, 13, 0.75, [x, y + 0.9, z]);
    },
    // In single file, through you.
    *stream(s, m) {
      const all = m.pack.all.filter((q) => q.dying < 0);
      const p = s.host.player;
      const [bx, bz] = [m.body.x, m.body.z];
      const yaw = Math.atan2(-(p.x - bx), -(p.z - bz));
      const [fx, fz] = fwd(yaw);
      all.forEach((q, i) => (q.drive = { k: 'to', x: p.x - fx * (6 + i * 0.7), y: p.y + 1.1, z: p.z - fz * (6 + i * 0.7), speed: 13 }));
      yield 0.85;
      s.mark(m, { shape: 'line', x: p.x - fx * 6, z: p.z - fz * 6, yaw: Math.atan2(-fx, -fz), r: 13, w: 0.8, warn: 0.5 });
      for (const q of all) q.pose = 'ready';
      s.say(m, 'whirr');
      yield 0.5;
      yield* dart(all, s, 17, 0.8, [p.x, p.y + 0.95, p.z]);
    },
  },
};

/** The goblin, out of breath: the moment to shoot. */
function* breathe(s: MidSystem, m: Mid, t: number): Generator<number, void> {
  m.pose = 'down';
  m.track = true;
  m.drive = { k: 'stay' };
  s.note(m, 'flute', 196, 0.3);
  yield t;
}

const calm = (q: Mid) => {
  q.pose = 'rest';
  q.track = true;
  q.drive = { k: 'hover' };
};

/** Flies darting at a point together; each bites once at most. */
function* dart(all: Mid[], s: MidSystem, speed: number, t: number, at?: P): Generator<number, void> {
  const bit = new Set<Mid>();
  for (const q of all) {
    if (q.dying >= 0) continue;
    const c = at ?? chest(s);
    q.pose = 'strike';
    q.yaw = Math.atan2(-(c[0] - q.body.x), -(c[2] - q.body.z));
    s.dash(q, [c[0] - q.body.x, c[1] - 0.2 - q.body.y, c[2] - q.body.z], speed, t);
  }
  while (all.some((q) => q.drive.k === 'dash' && q.dying < 0)) {
    for (const q of all)
      if (q.drive.k === 'dash' && q.dying < 0 && !bit.has(q) && s.touches(q, 0.35)) {
        bit.add(q);
        s.strike(q, 6);
      }
    yield 0;
  }
}

function* claws(s: MidSystem, m: Mid): Generator<number, void> {
  m.pose = 'ready';
  m.sunk = 0;
  m.drive = { k: 'stay' };
  s.say(m, 'groan');
  yield 0.45;
  const yaw = Math.atan2(-(s.host.player.x - m.body.x), -(s.host.player.z - m.body.z));
  m.yaw = yaw;
  m.track = false;
  const [fx, fz] = fwd(yaw);
  const [x, z] = [m.body.x + fx * 1.7, m.body.z + fz * 1.7];
  s.mark(m, { x, z, y: m.body.y, r: 2.3, warn: 0.85 });
  yield 0.83;
  m.pose = 'strike';
  s.say(m, 'swish');
  yield 0.06;
  s.say(m, 'stomp');
  const p = s.host.player;
  if (Math.hypot(p.x - x, p.z - z) < 2.4 && p.y < m.body.y + 2.4 && p.y > m.body.y - 1.5 && s.strike(m, 58, 9, 4) === 'full') {
    // What it tore out of you makes it whole again.
    s.host.own(m, 1);
    s.note(m, 'whale', 220, 1.6);
    for (let i = 0; i < 14; i++) s.host.spark(m.body.x + Math.cos(i * 2.4) * 0.8, m.body.y + 0.4 + i * 0.15, m.body.z + Math.sin(i * 2.4) * 0.8, 0xa890ff, 6, 0.9);
  }
  yield 1.3;
}

/** The runner crouches (a squeak of soles), then he is upon you. */
function* spring(s: MidSystem, m: Mid, warn: number): Generator<number, void> {
  m.pose = 'low';
  m.drive = { k: 'stay' };
  m.track = true;
  s.note(m, 'toy', 494, 0.2);
  yield warn - 0.15;
  const p = s.host.player;
  const [dx, dz] = [p.x - m.body.x, p.z - m.body.z];
  m.yaw = Math.atan2(-dx, -dz);
  s.mark(m, { shape: 'line', x: m.body.x, z: m.body.z, y: m.body.y, yaw: m.yaw, r: Math.hypot(dx, dz) + 3, w: 0.9, warn: 0.17 });
  s.note(m, 'toy', 587, 0.2);
  yield 0.15;
  m.pose = 'strike';
  s.say(m, 'swish');
  s.dash(m, [dx, 0, dz], 27, Math.min(0.75, (Math.hypot(dx, dz) + 3) / 27));
  yield* tackle(s, m);
}
