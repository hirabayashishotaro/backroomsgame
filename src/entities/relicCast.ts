/**
 * A boss's keepsake at work (weapons/relicDefs.ts): a small, pale echo of the
 * boss appears beside you and performs its technique - the very script the
 * boss used - with an enemy in the player's part. One RelicCast is one use.
 *
 * It lives in a frame of its own whose origin is where you stood on the floor,
 * so that scripts written for a ring around (0, 0) work anywhere.
 */
import * as THREE from 'three';
import type { PlayerController } from '../player/controller';
import type { AudioSystem, EntityVoiceKind } from '../systems/audio';
import { bossDef, type BossId } from './bossDefs';
import { buildBossMesh } from './bossModels';
import { movesOf } from './bossMoves';
import { BossSystem, type BeamOpts, type Boss, type BossHost, type Mark, type ShotOpts } from './bossSystem';

/** Height of the echo (m), how much faster it acts than the boss, how far the technique may reach, how solid it looks. */
export const ECHO = { tall: 1.5, tempo: 1.6, round: 24, alpha: 0.5 };

/** The echo's body, small. Building one takes a moment, so whoever holds the weapon keeps one ready (EntitySystem). */
export function buildEcho(boss: BossId): THREE.Group {
  const mesh = buildBossMesh(boss);
  const { hitboxes, body } = bossDef(boss);
  // (Wide ones are smaller still.)
  mesh.scale.multiplyScalar(ECHO.tall / Math.max(...hitboxes.map((h) => h.y1), body * 2.2, ...hitboxes.map((h) => Math.max(Math.abs(h.f) + (h.d ?? h.r), h.r) * 1.8)));
  return mesh;
}
/** What a boss's hit on you (about 10-40) becomes when it strikes an enemy. */
export const RELIC_POWER = 11;
/** An enemy cannot be struck again for a moment, and each further strike of the same use does a little less. */
const AGAIN = 0.2;
const TIRE = 0.9;

/** An enemy as the cast sees it (world position). */
export interface Foe {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
  grounded: boolean;
}

export interface CastHost<F extends object> {
  fx: THREE.Object3D;
  audio: AudioSystem;
  toRender: (x: number, z: number) => [number, number];
  rayWorld: (ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) => number | null;
  spark: (x: number, y: number, z: number, color: number, size?: number, life?: number) => void;
  player: PlayerController;
  /** Living enemies about, and where each is now. */
  foes: () => F[];
  see: (f: F) => Foe;
  hurt: (f: F, damage: number, at: [number, number, number], kx: number, kz: number, knock: number, up: number) => void;
  tug: (f: F, dx: number, dz: number, v: number, dt: number) => void;
}

interface Aimed<F> extends Mark {
  foe: F;
  /** Seconds until it can be struck again; strikes so far. */
  again: number;
  n: number;
  seen: boolean;
}

export class RelicCast<F extends object> extends BossSystem {
  readonly echo: Boss;
  override readonly real = false;
  /** What it has done in all (tests). */
  dealt = 0;
  private marks = new Map<F, Aimed<F>>();
  private prime: Aimed<F> | null = null;
  private group: THREE.Group;
  private life = 0;
  private ending = 0;
  private lookT = 0;
  /** Height of the ceiling over the caster (for what would start above it). */
  private roof: number;

  constructor(
    private readonly c: CastHost<F>,
    boss: BossId,
    move: string,
    /** Where you stand (floor), and what you aim at. */
    private readonly at: [number, number, number],
    aim: [number, number, number],
    target: F | null,
    /** Multiplies every strike; steps up to the target first (weapons/relicDefs.ts). */
    private readonly o: { power: number; close: boolean } = { power: 1, close: false },
    mesh = buildEcho(boss),
  ) {
    const [ox, oy, oz] = at;
    const group = new THREE.Group();
    group.position.y = oy;
    c.fx.add(group);
    // The script's "player" is whatever it is aimed at.
    const dummy = { x: aim[0] - ox, y: Math.max(0, aim[1] - oy), z: aim[2] - oz, yaw: 0, pitch: 0, eye: 1.6, speed: 0, kx: 0, kz: 0, vy: 0, grounded: true, knock() {} } as unknown as PlayerController;
    super({
      fx: group,
      player: dummy,
      audio: c.audio,
      toRender: (x, z) => c.toRender(x + ox, z + oz),
      rayWorld: (x, y, z, dx, dy, dz, max) => c.rayWorld(x + ox, y + oy, z + oz, dx, dy, dz, max),
      round: () => ECHO.round,
      hurt: () => {},
      spark: (x, y, z, color, size, life) => c.spark(x + ox, y + oy, z + oz, color, size, life),
    } satisfies BossHost);
    this.group = group;
    const up = c.rayWorld(ox, oy + 1, oz, 0, 1, 0, 20);
    this.roof = up === null ? 20 : up + 1;

    // Beside and a little ahead of you, never inside a wall.
    const yaw = Math.atan2(-(aim[0] - ox), -(aim[2] - oz));
    const side = yaw - 0.62;
    const [sx, sz] = [-Math.sin(side), -Math.cos(side)];
    const far = Math.max(0, Math.min(2.9, (c.rayWorld(ox, oy + 1, oz, sx, 0, sz, 3.4) ?? 9) - 0.5));
    const def = bossDef(boss);
    group.add(mesh);
    const [x, z] = [sx * far, sz * far];
    this.echo = { id: boss, def: { ...def, margin: 1.5, agile: false }, mesh, x, y: 0, z, yaw, t: 0, phase: 1, script: null, wait: 0, rest: 0, recent: [], move: null, poseName: 'rest', pose: {}, poseRate: 9, walk: 0, speed: 0, glide: null, track: true, side: 1, sideT: 9, still: 0, far: 0, px: 0, pz: 0, alpha: 0.05, ghost: 1, flash: 0, dying: -1, boost: 0, wits: 0, dodge: 0, dodgePose: 'duck', hopT: 9, guard: 0, dir: [0, 0], ox: x, oz: z, saucer: null, riding: false, tempo: ECHO.tempo };
    // (Its colours let the light through, so it never hides what you fight.)
    this.look();
    if (target) this.prime = this.marks.get(target) ?? null;
    this.pick();
    this.begin(this.echo, move, movesOf(boss)[move](this, this.echo));
    if (o.close && this.prime?.seen) {
      const p = this.host.player;
      const d = this.dist(this.echo);
      const stop = 3 + this.prime.r;
      if (d > stop + 1) {
        const k = (d - stop) / d;
        this.glide(this.echo, x + (p.x - x) * k, z + (p.z - z) * k, 0.4);
        this.echo.wait = 0.42;
      }
    }
  }

  /** Who is about, where they are, and who can be reached. */
  private look(): void {
    const [ox, oy, oz] = this.at;
    const alive = new Set(this.c.foes());
    for (const f of this.marks.keys()) if (!alive.has(f)) this.marks.delete(f);
    for (const f of alive) {
      const s = this.c.see(f);
      let m = this.marks.get(f);
      if (!m) this.marks.set(f, (m = { foe: f, again: 0, n: 0, seen: false, x: 0, y: 0, z: 0, r: 0, h: 1.8, grounded: true }));
      Object.assign(m, { x: s.x - ox, y: s.y - oy, z: s.z - oz, r: s.r, h: s.h, grounded: s.grounded });
    }
    if (this.prime && this.marks.get(this.prime.foe) !== this.prime) this.prime = null;
  }

  /** Walls protect them: only those you, or the echo, have a clear line to. */
  private sight(): void {
    const e = this.echo;
    for (const m of this.marks.values()) {
      const clear = ([x, z]: [number, number]) => {
        const h = Math.min(1.4, m.h * 0.7);
        const [dx, dy, dz] = [m.x - x, m.y + h - 1.4, m.z - z];
        const d = Math.hypot(dx, dy, dz) || 1;
        const w = this.host.rayWorld(x, 1.4, z, dx / d, dy / d, dz / d, d);
        return w === null || w > d - 0.5 - m.r;
      };
      m.seen = Math.hypot(m.x, m.z) < 45 && Math.abs(m.y) < 6 && (clear([0, 0]) || clear([e.x, e.z]));
    }
  }

  /** Its target: kept while it lives, otherwise the nearest one in reach. */
  private pick(): void {
    if (!this.prime?.seen) {
      this.sight();
      if (!this.prime?.seen) this.prime = [...this.marks.values()].filter((m) => m.seen).sort((a, b) => Math.hypot(a.x, a.z) - Math.hypot(b.x, b.z))[0] ?? this.prime;
    }
    if (this.prime) {
      const { x, y, z, grounded } = this.prime;
      Object.assign(this.host.player, { x, y: Math.max(0, y), z, grounded });
    }
  }

  protected override targets(): Mark[] {
    return [...this.marks.values()].filter((m) => m.seen);
  }

  protected override strike(mark: Mark, dmg: number, kx: number, kz: number, knock: number, up: number): void {
    const m = mark as Aimed<F>;
    if (m.again > 0) return;
    m.again = AGAIN;
    const d = Math.min(dmg, 80) * RELIC_POWER * this.o.power * Math.max(0.3, Math.pow(TIRE, m.n++));
    this.dealt += d;
    const [ox, oy, oz] = this.at;
    this.c.hurt(m.foe, d, [m.x + ox, m.y + oy + Math.min(1.1, m.h * 0.6), m.z + oz], kx, kz, Math.min(12, knock), Math.min(5, up));
  }

  /** (Scripts that strike "the player" themselves.) */
  override hit(dmg: number, kx = 0, kz = 0, knock = 0, up = 0): boolean {
    if (this.prime?.seen) this.strike(this.prime, dmg, kx, kz, knock, up);
    return true;
  }

  protected override tug(mark: Mark, dx: number, dz: number, v: number, dt: number): void {
    this.c.tug((mark as Aimed<F>).foe, dx, dz, v * 1.6, dt);
  }

  /** What starts at a giant's height starts lower here, and always under the ceiling. */
  private low(y: number): number {
    return Math.min(y <= 1.5 ? y : 1.5 + (y - 1.5) * 0.3, this.roof - 0.4);
  }
  override shot(o: ShotOpts): void {
    // (What seeks its own way strikes less hard.)
    super.shot({ ...o, dmg: o.dmg * (o.home ? 0.65 : 1), y: this.low(o.y), speed: o.speed * 1.7, delay: o.delay && o.delay / ECHO.tempo, home: o.home && o.home * 2 });
  }
  override beam(b: Boss, o: BeamOpts): void {
    super.beam(b, { ...o, y: Math.min(1.3, this.low(o.y)), warn: o.warn / ECHO.tempo, dur: o.dur / ECHO.tempo, turn: o.turn * ECHO.tempo });
  }

  // (You hear it from where you stand, not from where the enemy does.)
  override say(b: { x: number; z: number }, kind: EntityVoiceKind, pitch = 0.7): void {
    const [pan, d] = this.from(b);
    this.c.audio.entityVoice(kind, pan, 4 + Math.min(d, 22) * 0.6, { pitch: pitch * 1.15 });
  }
  override note(b: { x: number; z: number }, kind: 'bell' | 'flute' | 'toy' | 'whale', freq: number, dur = 0.5): void {
    const [pan, d] = this.from(b);
    this.c.audio.bossNote(kind, freq, dur, pan, 4 + d);
  }
  private from(b: { x: number; z: number }): [number, number] {
    const p = this.c.player;
    const dx = b.x + this.at[0] - p.x;
    const dz = b.z + this.at[2] - p.z;
    const d = Math.hypot(dx, dz) || 1;
    return [(dx * Math.cos(p.yaw) - dz * Math.sin(p.yaw)) / d, d];
  }

  /** One frame. Returns false once everything it made is gone. */
  tick(dt: number): boolean {
    const b = this.echo;
    this.life += dt;
    b.t += dt;
    this.look();
    this.lookT -= dt;
    if (this.lookT <= 0) {
      this.lookT = 0.12;
      this.sight();
    }
    for (const m of this.marks.values()) m.again -= dt;
    this.pick();
    this.haste = ECHO.tempo;
    b.speed = 0;
    if (b.script) {
      b.wait -= dt * ECHO.tempo;
      while (b.script && b.wait <= 0) {
        const r = b.script.next();
        if (r.done) b.script = null;
        else b.wait += r.value;
      }
      if (b.track && !b.glide) this.turn(b, this.face(b), 9, dt);
      if (this.life > 14) b.script = null;
    } else this.ending += dt;
    b.boost = 0;
    if (b.glide) this.moveGlide(b, dt);
    this.keepInside(b);
    b.alpha = Math.min(ECHO.alpha, b.alpha + dt * 5) * Math.max(0, 1 - this.ending / 0.35);
    // It never stands in your eyes: it thins out where it comes close.
    const near = Math.hypot(b.x + this.at[0] - this.c.player.x, b.z + this.at[2] - this.c.player.z);
    const ghost = b.ghost;
    b.ghost *= Math.max(0, Math.min(1, (near - 1.1) / 1.4));
    this.render(b, dt);
    b.ghost = ghost;
    this.updateHazards(dt);
    const left = this.zones.length + this.waves.length + this.shots.length + this.beams.length + this.spots.length + this.fades.length + this.rings.length + this.doubles.length;
    return b.script !== null || this.ending < 0.4 || (left > 0 && this.life < 20);
  }

  /** Clears everything away; the echo's body is handed back for the next use. */
  end(): THREE.Group {
    this.clear();
    this.echo.mesh.removeFromParent();
    this.group.removeFromParent();
    return this.echo.mesh;
  }
}
