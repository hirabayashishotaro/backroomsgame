/** First-person movement with collision, stepping, jumping and falling (renderer-independent). */
import { PASSIVE } from '../abilities/passiveDefs';
import { ceilingHeight, groundHeight, rectCeiling, resolveCylinder, type FloorRect, type WBox } from '../world/collision';

export interface MoveInput {
  forward: number; // -1..1
  strafe: number; // -1..1
  sprint: boolean;
  crouch: boolean;
  jump: boolean;
  /** The jump key is held down (passives: hovering). */
  hold?: boolean;
  /** Exact speed (m/s) instead of walk/run/crouch (used by entities). */
  speed?: number;
}

export interface WorldQuery {
  boxes: (x: number, z: number) => WBox[];
  floors: (x: number, z: number) => FloorRect[];
  /** Smooth terrain height at a point (null = none there). */
  terrain?: (x: number, z: number) => number | null;
  /** Ceiling rectangles near a point: solid from below (you bump your head). */
  ceilings?: (x: number, z: number) => FloorRect[];
  /** Radius of a round arena around the origin (nobody leaves it), or null. */
  round?: () => number | null;
}

/** Steepest walkable terrain slope (rise / run): about 47 degrees. */
export const MAX_SLOPE = 1.05;

export const PLAYER_RADIUS = 0.3;
export const BODY_HEIGHT = 1.8;
export const EYE_HEIGHT = 1.65;
export const CROUCH_EYE = 1.0;
export const STEP_HEIGHT = 0.45;
export const JUMP_SPEED = 6.0; // ~1.1m jump
export const GRAVITY = 16;
export const WALK = 3.84; // 1.2x the first design (user request)
const RUN = 6.0;
const CROUCH = 1.6;

export class PlayerController {
  x = 0;
  y = 0;
  z = 0;
  vy = 0;
  yaw = 0; // radians, 0 = facing -Z
  pitch = 0;
  eye = EYE_HEIGHT;
  grounded = true;
  /** Vertical speed at the last landing (negative = downward), consumed by the game. */
  landingSpeed = 0;
  /** Horizontal distance walked in the current level (for walk exits). */
  distanceWalked = 0;
  bobPhase = 0;
  speed = 0;
  /** Knockback velocity (m/s), decays quickly on the ground. */
  kx = 0;
  kz = 0;

  /** How much faster you move for now (an ability). */
  haste = 1;
  /** The same from passives and from what slows you. */
  pace = 1;
  /** Passives at work: hanging in the air, climbing and leaping off walls. */
  gift = { hover: false, wall: false };
  /** What is left of them on this leap (whole again on the ground). */
  air = { hover: PASSIVE.hover, climb: PASSIVE.climbTime, kicks: PASSIVE.kicks };
  /** What they are doing now. */
  aloft: 'hover' | 'climb' | null = null;

  /** The way out of a wall within reach of the body, or null (towards (dx, dz) only, if given). */
  private touchWall(world: WorldQuery, dx = 0, dz = 0): [number, number] | null {
    let best: [number, number] | null = null;
    let near = PLAYER_RADIUS + 0.22;
    for (const b of world.boxes(this.x, this.z) as Array<WBox & { invisible?: boolean }>) {
      if (b.invisible || b.maxY < this.y + 0.1 || b.minY > this.y + 1.2 || b.maxY - b.minY < 0.3) continue;
      const ex = this.x - Math.max(b.minX, Math.min(this.x, b.maxX));
      const ez = this.z - Math.max(b.minZ, Math.min(this.z, b.maxZ));
      const d = Math.hypot(ex, ez);
      if (d < 0.01 || d >= near || ((dx || dz) && (ex * dx + ez * dz) / d > -0.5)) continue;
      near = d;
      best = [ex / d, ez / d];
    }
    return best;
  }

  /** In the air: climb the wall you push against, leap off one, or hang there while jump is held. */
  private gifts(dt: number, input: MoveInput, world: WorldQuery, mx: number, mz: number): void {
    this.aloft = null;
    if (this.grounded) {
      this.air = { hover: PASSIVE.hover, climb: PASSIVE.climbTime, kicks: PASSIVE.kicks };
      return;
    }
    if (this.rush.t > 0) return;
    const { air, gift } = this;
    if (gift.wall && input.jump && air.kicks > 0) {
      const n = this.touchWall(world);
      if (n) {
        air.kicks--;
        this.kx = n[0] * 5;
        this.kz = n[1] * 5;
        this.vy = JUMP_SPEED;
        return;
      }
    }
    const l = Math.hypot(mx, mz);
    if (gift.wall && air.climb > 0 && l > 1e-4 && this.vy < PASSIVE.climb + 0.01 && Math.hypot(this.kx, this.kz) < 2 && this.touchWall(world, mx / l, mz / l)) {
      air.climb -= dt;
      this.vy = PASSIVE.climb + GRAVITY * dt;
      this.aloft = 'climb';
      return;
    }
    if (gift.hover && input.hold && air.hover > 0 && this.vy < 0.6) {
      air.hover -= dt;
      this.vy += -this.vy * Math.min(1, dt * 9) + GRAVITY * dt;
      this.aloft = 'hover';
    }
  }
  /** Thrown along at a steady speed (a lunge): walking has no say until it ends. */
  private rush = { x: 0, y: 0, z: 0, t: 0 };

  /** Lunge along (dx, dz) at `speed` for `time` seconds, rising at `up` m/s if given; walls still stop you. */
  lunge(dx: number, dz: number, speed: number, time: number, up = 0): void {
    const l = Math.hypot(dx, dz) || 1;
    this.rush = { x: (dx / l) * speed, y: up, z: (dz / l) * speed, t: time };
  }
  get lunging(): boolean {
    return this.rush.t > 0;
  }
  stopLunge(): void {
    this.rush.t = 0;
  }

  /** Push away horizontally along (dx, dz) at `horiz` m/s and pop up at `up` m/s. */
  knock(dx: number, dz: number, horiz: number, up: number): void {
    const l = Math.hypot(dx, dz) || 1;
    this.kx += (dx / l) * horiz;
    this.kz += (dz / l) * horiz;
    if (up > 0) {
      this.vy = Math.max(this.vy, up);
      this.grounded = false;
    }
  }

  get dirX(): number {
    return -Math.sin(this.yaw);
  }
  get dirZ(): number {
    return -Math.cos(this.yaw);
  }

  look(dx: number, dy: number): void {
    this.yaw -= dx;
    this.pitch = Math.max(-1.55, Math.min(1.55, this.pitch - dy));
  }

  step(dt: number, input: MoveInput, world: WorldQuery): void {
    const targetEye = input.crouch ? CROUCH_EYE : EYE_HEIGHT;
    this.eye += (targetEye - this.eye) * Math.min(1, dt * 10);

    let fx = input.forward;
    let sx = input.strafe;
    const len = Math.hypot(fx, sx);
    if (len > 1) {
      fx /= len;
      sx /= len;
    }
    const spd = input.speed ?? (input.crouch ? CROUCH : input.sprint && fx > 0 ? RUN : WALK) * this.haste * this.pace;
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let mx = (-sin * fx + cos * sx) * spd * dt + this.kx * dt;
    let mz = (-cos * fx - sin * sx) * spd * dt + this.kz * dt;
    if (this.rush.t > 0) {
      const t = Math.min(dt, this.rush.t);
      mx = this.rush.x * t;
      mz = this.rush.z * t;
      this.rush.t -= dt;
      if (this.rush.y) {
        if (this.rush.y > 0) this.grounded = false;
        this.vy = this.rush.y + GRAVITY * dt; // (gravity has no say either)
      }
    } else if (this.rush.y) {
      this.vy *= 0.2;
      this.rush.y = 0;
    }
    if (this.kx !== 0 || this.kz !== 0) {
      const decay = Math.exp(-dt * (this.grounded ? 6 : 1.2));
      this.kx *= decay;
      this.kz *= decay;
      if (Math.hypot(this.kx, this.kz) < 0.05) this.kx = this.kz = 0;
    }

    // Horizontal: sub-step so fast movement never tunnels through thin walls.
    const dist = Math.hypot(mx, mz);
    const steps = Math.max(1, Math.ceil(dist / 0.1));
    const px = this.x;
    const pz = this.z;
    const step = this.grounded ? STEP_HEIGHT : 0.05;
    const subLen = dist / steps;
    // Height we are walking from on smooth terrain (updated as we climb).
    let ref = this.y;
    for (let i = 0; i < steps; i++) {
      const nx = this.x + mx / steps;
      const nz = this.z + mz / steps;
      const r = resolveCylinder(nx, this.y, nz, PLAYER_RADIUS, BODY_HEIGHT, world.boxes(nx, nz), step);
      if (world.terrain) {
        // Terrain too steep to climb acts like a wall; slide along it if possible.
        const lim = ref + (this.grounded ? Math.max(0.04, subLen * MAX_SLOPE) : 0.03);
        const ok = (x: number, z: number) => {
          const th = world.terrain!(x, z);
          return th === null || th <= lim;
        };
        if (ok(r.x, r.z)) {
          this.x = r.x;
          this.z = r.z;
        } else if (ok(r.x, this.z)) this.x = r.x;
        else if (ok(this.x, r.z)) this.z = r.z;
        const th = world.terrain(this.x, this.z);
        if (this.grounded && th !== null && th > ref) ref = th;
        continue;
      }
      this.x = r.x;
      this.z = r.z;
    }
    const round = world.round?.();
    if (round) {
      // Slide along the smooth circular wall.
      const d = Math.hypot(this.x, this.z);
      const lim = round - PLAYER_RADIUS;
      if (d > lim) {
        this.x *= lim / d;
        this.z *= lim / d;
      }
    }
    const moved = Math.hypot(this.x - px, this.z - pz);
    this.distanceWalked += moved;
    this.speed = dt > 0 ? moved / dt : 0;
    if (this.grounded) this.bobPhase += moved * 2.2;

    // Vertical
    if (this.gift.hover || this.gift.wall) this.gifts(dt, input, world, -sin * fx + cos * sx, -cos * fx - sin * sx);
    const boxes = world.boxes(this.x, this.z);
    const terrainH = world.terrain ? world.terrain(this.x, this.z) : null;
    const withTerrain = (g: number, maxY: number) => (terrainH !== null && terrainH <= maxY && terrainH > g ? terrainH : g);
    const ground = withTerrain(groundHeight(this.x, this.z, PLAYER_RADIUS * 0.8, this.y + STEP_HEIGHT, world.floors(this.x, this.z), boxes), this.y + STEP_HEIGHT);
    if (this.grounded && input.jump) {
      this.vy = JUMP_SPEED;
      this.grounded = false;
    }
    if (this.grounded) {
      if (ground >= this.y - STEP_HEIGHT && ground > -Infinity) {
        this.y = ground; // follow steps up and down
        this.vy = 0;
      } else {
        this.grounded = false; // walked off an edge
      }
    }
    if (!this.grounded) {
      this.vy -= GRAVITY * dt;
      let ny = this.y + this.vy * dt;
      if (this.vy > 0) {
        const head = this.y + BODY_HEIGHT - 0.05;
        let ceil = ceilingHeight(this.x, this.z, PLAYER_RADIUS * 0.9, head, boxes);
        // Ceilings, and floors of the storey above, are solid from below.
        ceil = Math.min(ceil, rectCeiling(this.x, this.z, head, world.ceilings?.(this.x, this.z) ?? []), rectCeiling(this.x, this.z, head, world.floors(this.x, this.z)));
        if (ny + BODY_HEIGHT > ceil) {
          ny = ceil - BODY_HEIGHT;
          this.vy = 0;
        }
      }
      const top = Math.max(this.y, ny) + 0.01;
      const g = withTerrain(groundHeight(this.x, this.z, PLAYER_RADIUS * 0.8, top, world.floors(this.x, this.z), boxes), top + 0.05);
      if (this.vy <= 0 && ny <= g) {
        this.landingSpeed = this.vy;
        this.y = g;
        this.vy = 0;
        this.grounded = true;
      } else this.y = ny;
    }
  }
}
