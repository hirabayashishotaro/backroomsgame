/** The techniques of 焔冠の鷲王: balls of fire thrown with the whole arm, a white sun, talons, burning feathers, and everything a pair of wings can do. */
import * as THREE from 'three';
import { SKY } from './bossDefs';
import { blaze, fireball, setHeat, tongue } from './bossGriffin';
import { crescent } from './bossSageMoves';
import { arc, type Boss, type BossSystem, type Script } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const FIRE = 0xff6a1c;
const HOT = 0xffb040;
const SUN = 0xffe2b0;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const lit = (color: number, opacity: number) => m(color, { opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];
const toward = (x0: number, z0: number, x1: number, z1: number) => Math.atan2(-(x1 - x0), -(z1 - z0));

// ------------------------------------------------------------ what is seen --

/** Tongues of flame of about this height, standing on y = 0 within `r`. */
const flames = (h: number, r: number, n = 5) => (): THREE.Object3D =>
  new THREE.Group().add(blaze(Array.from({ length: n }, (_, i) => {
    const a = i * 2.4;
    const q = r * (i ? 0.62 : 0);
    return { at: [Math.cos(a) * q, 0, Math.sin(a) * q], dir: [(Math.random() - 0.5) * 0.35, 1, (Math.random() - 0.5) * 0.35], h: h * (i ? 0.45 + 0.4 * Math.random() : 1), w: r * (i ? 0.3 : 0.42) };
  })));
/** A puff of the fire he breathes. */
const puff = (r: number) => {
  const g = new THREE.Group();
  for (const [k, c, o] of [[1, 0xff5a14, 0.4], [0.72, 0xff9a28, 0.55], [0.42, 0xfff0a0, 0.8]]) g.add(new THREE.Mesh(new THREE.IcosahedronGeometry(r * k, 1), m(c, { opacity: o, depthWrite: false })));
  return g;
};
/** Where something burning lands: a bloom of fire that is gone at once. */
function bloom(s: S, x: number, z: number, r: number, y = 0): void {
  const g = new THREE.Group();
  for (const [q, h, c, o] of [[1, 1.2, 0xff4a10, 0.3], [0.7, 2.6, FIRE, 0.3], [0.35, 4.4, HOT, 0.25]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * q, r * q * 0.7, h, 30, 1, true).translate(0, h / 2, 0), lit(c, o)));
  s.fade(g, x, y, z, 0.5);
  if (y < 1) s.trace(x, z, r * 0.9, FIRE, 1);
  for (let i = 0; i < 8; i++) s.host.spark(x + (Math.random() - 0.5) * r * 1.6, y + 0.4 + Math.random() * 3, z + (Math.random() - 0.5) * r * 1.6, i % 2 ? FIRE : HOT, 5, 0.6);
}
/** Three claw marks, side by side, burning in the air. */
function gash(s: S, b: Boss, side: number, r: number, y = 2.3): void {
  const g = new THREE.Group();
  for (let i = -1; i <= 1; i++) for (const [q, c] of [[1, 0xd84a10], [0.95, 0xe09040]] as const) {
    const a = crescent(r * q * (1 - Math.abs(i) * 0.08), side * -1.5, side * 1.4, c);
    a.rotation.z = side * -0.42;
    a.position.y = i * 0.55;
    g.add(a);
  }
  g.rotation.y = b.yaw;
  s.fade(g, b.x, b.y + y, b.z, 0.36);
}
/** A burning feather, point first (toward -Z). */
const quill = () => {
  const g = new THREE.Group();
  for (const [w, l, c, o] of [[0.2, 1.3, 0xd8321a, 1], [0.1, 1.45, 0xffc050, 1]] as const) g.add(new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6).scale(w, 0.05, l / 2), m(c, { opacity: o })));
  const f = tongue(1.1, 0.16);
  f.rotation.x = Math.PI / 2;
  f.position.z = 0.35;
  return g.add(f);
};

// --------------------------------------------------------------- his body --

/** A point beside him: to his right, up, ahead (m; he may be smaller as an echo). */
function by(b: Boss, right: number, up: number, ahead: number): [number, number, number] {
  const k = b.mesh.scale.x / b.def.scale;
  const [c, n] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  return [b.x + (c * right - n * ahead) * k, b.y + up * k, b.z + (-n * right - c * ahead) * k];
}
/** From the hand at you: a ball of fire that bursts. */
function hurl(s: S, b: Boss, o: { off?: number; speed?: number; r?: number; dmg?: number; burst?: number; home?: number } = {}): void {
  const [x, y, z] = by(b, -0.2, 2.9, 1.6);
  s.shot({ x, y, z, aim: true, off: o.off, speed: o.speed ?? 27, dmg: o.dmg ?? 20, r: o.r ?? 0.62, life: 3, burst: o.burst ?? 2.6, home: o.home, color: FIRE, mesh: fireball(o.r ?? 0.62) });
}
/** Turns to where you are going, quickly. */
const aim = (s: S, b: Boss) => {
  b.yaw = s.face(b);
};
/** Down to the ground from wherever he is. */
function* settle(s: S, b: Boss, dur = 0.45): Script {
  if (b.y > 0.05) {
    const [x, z] = s.inside(b.x, b.z, 3);
    s.pose(b, 'soar', 10);
    yield* arc(b, x, 0, z, dur, 0);
  }
  b.y = 0;
  s.pose(b, 'land', 18);
  s.say(b, 'stomp', 0.9);
}
/** Up on his wings. */
function* rise(s: S, b: Boss, x: number, z: number, h: number, dur: number): Script {
  s.pose(b, 'crouch', 16);
  yield 0.18;
  s.pose(b, 'soar', 14);
  s.say(b, 'whoosh', 0.6);
  s.trace(b.x, b.z, 2.6, FIRE, 0.7);
  yield* arc(b, x, h, z, dur, 0);
}

/** He circles far overhead, a spark in the sky, and comes down like one. */
export function* enterGriffin(s: S, b: Boss): Script {
  b.track = false;
  const [x0, z0] = [b.x, b.z];
  s.pose(b, 'soar', 30);
  s.say(b, 'roar', 1.15);
  for (let t = 0; t < 1.7; t += 1 / 60) {
    const a = t * 2.6;
    const r = 7 + t * 2;
    const [x, z] = s.inside(x0 + Math.cos(a) * r, z0 + Math.sin(a) * r, 2);
    b.yaw = Math.atan2(Math.sin(a), -Math.cos(a));
    b.x = x;
    b.z = z;
    b.y = 13 + t * 2.5;
    if (Math.floor(t * 60) % 26 === 0) s.say(b, 'whoosh', 0.5);
    yield 1 / 60;
  }
  s.pose(b, 'stoop', 14);
  b.yaw = toward(b.x, b.z, x0, z0);
  s.say(b, 'whoosh', 1);
  yield* arc(b, x0, 0, z0, 0.5, 0);
  s.pose(b, 'land', 24);
  s.say(b, 'boom', 0.6);
  bloom(s, b.x, b.z, 6);
  yield 0.6;
  aim(s, b);
  s.pose(b, 'roar', 8);
  s.say(b, 'roar', 0.9);
  yield 1.1;
}

/** Hurt, he burns higher. */
export function* turnGriffin(s: S, b: Boss): Script {
  s.pose(b, 'crouch', 9);
  s.say(b, 'groan', 0.8);
  yield 0.45;
  setHeat(b.mesh, b.phase / 2);
  s.pose(b, 'roar', 14);
  s.say(b, 'roar', 0.8);
  s.say(b, 'boom', 0.6);
  bloom(s, b.x, b.z, 7);
  s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, color: FIRE });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    s.fade(flames(4.5, 1.1, 4)(), b.x + Math.cos(a) * 4, 0, b.z + Math.sin(a) * 4, 0.9);
  }
  yield 1.2;
}

export const griffin: Record<string, MoveFn> = {
  // The ball grows in his hand; a stride, the arm far back - and through. Quicker every time.
  *fireball(s, b) {
    const n = 2 + b.phase;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1;
      b.track = true;
      s.pose(b, 'hold', 14);
      if (!k) s.say(b, 'whoosh', 0.55);
      yield k ? 0.2 : 0.42;
      s.pose(b, 'wind', 16);
      const [dx, dz] = fwd(s.face(b) + (k % 2 ? 0.7 : -0.7), Math.min(3.5, Math.max(0, s.dist(b) - 7)));
      s.glide(b, b.x + dx, b.z + dz, 0.28);
      yield 0.3;
      aim(s, b);
      s.pose(b, 'hurl', 32);
      s.say(b, 'swish', 0.6);
      yield 0.06;
      hurl(s, b, { speed: 28 + 3 * b.phase, r: last ? 0.85 : 0.62, dmg: last ? 26 : 20, burst: last ? 3.8 : 2.6 });
      if (last && b.phase) for (const q of [-0.22, 0.22]) hurl(s, b, { off: q });
      yield 0.24;
    }
    yield 0.4;
  },
  // One arm raised, and over it a white sun that will not stop growing. Be somewhere else.
  *sun(s, b) {
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      b.track = false;
      aim(s, b);
      s.pose(b, 'lift', 9);
      s.note(b, 'bell', k ? 196 : 147, 1.8);
      s.say(b, 'aim', 0.4);
      const warn = k ? 1.6 : 2.2;
      const r = k ? 5.5 : 7.5;
      const hold = 0.66;
      const from = by(b, 1.2, 7.6, 0);
      const [x, z] = s.lead(0.5);
      s.zone({
        shape: 'circle', x, z, yaw: 0, r, w: 0, warn, dmg: 34, knock: 14, up: 7, color: SUN, snd: 'boom', motion: 'lob', from, hold, fly: k ? 0.85 : 1.2, prop: () => fireball(1.5, true),
        then: () => {
          bloom(s, x, z, r);
          s.wave(x, z, { speed: 12, max: 22, dmg: 13, color: HOT });
          if (b.phase) for (let i = 0; i < 7; i++) {
            const a = (i / 7) * TAU + 0.3;
            const [fx, fz] = s.inside(x + Math.cos(a) * (r + 2.4), z + Math.sin(a) * (r + 2.4), 1);
            s.zone({ shape: 'circle', x: fx, z: fz, yaw: 0, r: 1.7, w: 0, warn: 0.7, dmg: 16, color: FIRE, prop: flames(4.2, 1.3), motion: 'rise', snd: i ? null : 'whoosh' });
          }
        },
      });
      // (He keeps an eye on you while it grows.)
      for (let t = 0; t < warn * hold; t += 0.1) {
        s.host.spark(from[0] + (Math.random() - 0.5) * 4, from[1] + (Math.random() - 0.5) * 4, from[2] + (Math.random() - 0.5) * 4, SUN, 4, 0.35);
        yield 0.1;
      }
      b.yaw = toward(b.x, b.z, x, z);
      s.pose(b, 'cast', 26);
      s.say(b, 'swish', 0.45);
      yield warn * (1 - hold) + 0.2;
    }
    yield 0.45;
  },
  // Right, left, right - closer each time - then both at once, and the ground burns in three lines.
  *talons(s, b) {
    const n = 3 + b.phase;
    for (let k = 0; k < n; k++) {
      const right = k % 2 === 0;
      s.pose(b, right ? 'clawR' : 'clawL', k ? 22 : 14);
      b.track = false;
      aim(s, b);
      const go = Math.min(6, Math.max(0, s.dist(b) - 3));
      const [dx, dz] = fwd(b.yaw, go);
      const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
      const warn = k ? 0.38 : 0.68;
      s.zone({ shape: 'fan', x, z, yaw: b.yaw, r: 5.8, w: 2.3, top: 5, warn, dmg: 17, knock: 4, up: 2, color: FIRE, snd: null });
      if (go > 0.3) {
        s.glide(b, x, z, warn * 0.75);
        if (go > 3) s.afterimage(b, 0.3, FIRE);
      }
      yield warn - 0.06;
      s.pose(b, right ? 'tearR' : 'tearL', 32);
      s.say(b, 'swish', 0.95 + 0.06 * k);
      yield 0.06;
      gash(s, b, right ? 1 : -1, 4.5);
      yield 0.08;
    }
    s.pose(b, 'both', 16);
    aim(s, b);
    const yaw = b.yaw;
    s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 6.5, w: 1.9, top: 6, warn: 0.6, dmg: 26, knock: 11, up: 5, color: FIRE, snd: 'boom' });
    for (const q of [-0.3, 0, 0.3]) s.zone({ shape: 'line', x: b.x, z: b.z, yaw: yaw + q, r: 17, w: 1.3, warn: 0.85, dmg: 18, knock: 7, up: 4, color: FIRE, snd: null, then: () => {
      for (let d = 5; d < 17; d += 2.4) s.fade(flames(2.3, 0.8, 3)(), b.x + fwd(yaw + q, d)[0], 0, b.z + fwd(yaw + q, d)[1], 0.55);
    } });
    yield 0.54;
    s.pose(b, 'rend', 34);
    s.say(b, 'spaan', 0.7);
    gash(s, b, 1, 4.8);
    gash(s, b, -1, 4.8);
    yield 0.95;
  },
  // Clawed at from afar: three burning furrows run toward you.
  *rake(s, b) {
    for (let k = 0; k < 2 + b.phase; k++) {
      const right = k % 2 === 0;
      b.track = false;
      aim(s, b);
      s.pose(b, right ? 'clawR' : 'clawL', k ? 20 : 13);
      const p = s.lead(0.35);
      const yaw = (b.yaw = toward(b.x, b.z, p[0], p[1]));
      const [x0, z0] = [b.x, b.z];
      const warn = k ? 0.5 : 0.7;
      for (const q of [-1, 0, 1]) {
        const ox = Math.cos(yaw) * q * 1.9;
        const oz = -Math.sin(yaw) * q * 1.9;
        for (let i = 0; i < 6; i++) {
          const [dx, dz] = fwd(yaw + q * 0.06, 3.2 + i * 3.3);
          s.zone({ shape: 'line', x: x0 + ox + dx, z: z0 + oz + dz, yaw: yaw + q * 0.06, r: 3.2, w: 1.35, warn: warn + i * 0.055, dmg: 17, knock: 6, up: 4, color: FIRE, snd: i % 3 || q ? null : 'whoosh', then: () => s.fade(flames(2.3, 0.9, 3)(), x0 + ox + dx * 1.12, 0, z0 + oz + dz * 1.12, 0.5) });
        }
      }
      yield warn - 0.08;
      s.pose(b, right ? 'tearR' : 'tearL', 32);
      s.say(b, 'spaan', 0.55);
      gash(s, b, right ? 1 : -1, 5);
      yield 0.42;
    }
    yield 0.4;
  },
  // A deep breath, and out comes the fire, swept from one side to the other - and back.
  *breath(s, b) {
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      const side = (Math.random() < 0.5 ? 1 : -1) as number;
      b.track = true;
      s.pose(b, 'breathe', 9);
      s.say(b, 'whoosh', 0.4);
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw: s.face(b), r: 15, w: 1.5, warn: k ? 0.55 : 0.8, dmg: 0, color: FIRE, snd: null });
      yield k ? 0.5 : 0.75;
      b.track = false;
      s.pose(b, 'blaze', 20);
      s.say(b, 'roar', 0.55);
      const n = 34;
      for (let i = 0; i < n; i++) {
        const u = i / (n - 1);
        const off = side * (0.75 - 1.5 * u);
        b.yaw = s.face(b) - off * -0.6;
        const [x, y, z] = by(b, 0, 4.0, 1.5);
        const r = 0.5 + 0.18 * Math.random();
        s.shot({ x, y, z, aim: true, off: -off, speed: 19, dmg: 17, r, life: 0.85, color: FIRE, mesh: puff(r * 1.5) });
        if (i % 8 === 0) s.say(b, 'whoosh', 0.7);
        yield 0.042;
      }
      yield 0.2;
    }
    yield 0.45;
  },
  // Every beat of the wings looses a fan of burning feathers; the wind itself pushes.
  *feathers(s, b) {
    const n = 3 + b.phase;
    for (let k = 0; k < n; k++) {
      b.track = true;
      s.pose(b, 'spread', k ? 17 : 11);
      yield k ? 0.24 : 0.5;
      b.track = false;
      aim(s, b);
      s.pose(b, 'beat', 26);
      s.say(b, 'whoosh', 0.75);
      yield 0.08;
      const m9 = 9 + (k % 2) + 2 * b.phase;
      for (let i = 0; i < m9; i++) {
        const q = (i - (m9 - 1) / 2) * 0.15;
        const [x, y, z] = by(b, q * 3.4, 2.1 + Math.abs(q) * 0.9, 0.9);
        s.shot({ x, y, z, aim: true, off: q, speed: 21, dmg: 15, r: 0.3, life: 1.9, color: HOT, mesh: quill() });
      }
      const p = s.host.player;
      if (s.dist(b) < 16) s.pull(null, 0.25, 6, p.x + fwd(b.yaw, 9)[0], p.z + fwd(b.yaw, 9)[1]);
      yield 0.16;
    }
    // The last ones come round and look for you.
    if (b.phase) {
      s.pose(b, 'spread', 14);
      for (let i = 0; i < 4 + 2 * b.phase; i++) {
        const q = i - (3 + 2 * b.phase) / 2;
        const [x, y, z] = by(b, q * 1.1, 4.6, 0);
        s.shot({ x, y, z, yaw: b.yaw - q * 0.35, delay: 0.55 + i * 0.05, speed: 13, home: 1.7, dmg: 15, r: 0.35, life: 2.6, color: HOT, mesh: quill() });
      }
      yield 0.7;
    }
    yield 0.4;
  },
  // In the air, circling, throwing all the while.
  *skyfire(s, b) {
    const p = s.host.player;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const a0 = Math.atan2(b.z - p.z, b.x - p.x);
    b.track = false;
    yield* rise(s, b, b.x, b.z, 6.5, 0.4);
    let a = a0;
    const n = 4 + 2 * b.phase;
    for (let k = 0; k < n; k++) {
      const [x0, z0, y0] = [b.x, b.z, b.y];
      a += dir * (0.55 + 0.1 * b.phase);
      const [x, z] = s.inside(p.x + Math.cos(a) * 10.5, p.z + Math.sin(a) * 10.5, 2);
      s.pose(b, 'hover', 16);
      for (let i = 1; i <= 24; i++) {
        const u = i / 24;
        b.x = x0 + (x - x0) * u;
        b.z = z0 + (z - z0) * u;
        b.y = y0 + (6.6 + Math.sin(k * 1.7) - y0) * u;
        aim(s, b);
        if (i === 17) {
          s.pose(b, 'toss', 30);
          s.say(b, 'swish', 0.6);
        }
        if (i === 19) {
          const three = b.phase && k % 2;
          for (const q of three ? [-0.2, 0, 0.2] : [0]) hurl(s, b, { off: q, speed: 25, dmg: 18 });
        }
        yield 0.019;
      }
    }
    yield 0.15;
    yield* settle(s, b);
    s.wave(b.x, b.z, { speed: 11, max: 12, dmg: 12, color: FIRE });
    yield 0.6;
  },
  // Out of sight, straight up - and down again on the mark, burning.
  *stoop(s, b) {
    b.track = false;
    const n = 1 + Math.min(2, b.phase);
    yield* rise(s, b, b.x, b.z, 17, 0.55);
    for (let k = 0; k < n; k++) {
      const p = s.host.player;
      const [x, z] = s.lead(0.35);
      const warn = k ? 0.8 : 1.05;
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 4.6, w: 0, top: SKY, warn, dmg: 30, knock: 12, up: 6, color: FIRE, snd: 'boom', then: () => {
        bloom(s, x, z, 4.6);
        s.wave(x, z, { speed: 12, max: 19, dmg: 13, color: FIRE });
      } });
      // (He comes in at a slant, from the far side.)
      const a = Math.atan2(z - p.z, x - p.x) + (Math.random() - 0.5) * 2.4;
      const from = s.inside(x + Math.cos(a) * 9, z + Math.sin(a) * 9, 2);
      s.pose(b, 'soar', 10);
      const up = warn - 0.32;
      yield* arc(b, from[0], 16, from[1], up, 0);
      b.yaw = toward(b.x, b.z, x, z);
      s.pose(b, 'stoop', 26);
      s.say(b, 'whoosh', 1.1);
      s.afterimage(b, 0.4, FIRE);
      // (Down just short of the middle: his talons strike it, not his chest.)
      const [dx, dz] = fwd(b.yaw, 2.6);
      yield* arc(b, x - dx, 0, z - dz, 0.32, 0);
      s.pose(b, 'land', 30);
      yield k < n - 1 ? 0.22 : 0.5;
      if (k < n - 1) yield* rise(s, b, b.x, b.z, 14, 0.3);
    }
    // Whoever stayed close gets the claws as well.
    aim(s, b);
    if (s.dist(b) < 9) {
      s.pose(b, 'clawL', 18);
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw: b.yaw, r: 6, w: 2.4, top: 5, warn: 0.5, dmg: 18, knock: 6, color: FIRE, snd: null });
      yield 0.44;
      s.pose(b, 'tearL', 32);
      s.say(b, 'swish', 0.9);
      gash(s, b, -1, 6);
    }
    yield 0.7;
  },
  // From wall to wall on wings of fire, just over the ground; where he passed, it burns.
  *flyby(s, b) {
    b.track = false;
    const n = 2 + b.phase;
    yield* rise(s, b, b.x, b.z, 5, 0.3);
    for (let k = 0; k < n; k++) {
      const [px, pz] = s.lead(0.3);
      const yaw = (b.yaw = toward(b.x, b.z, px, pz));
      const [x0, z0] = [b.x, b.z];
      const len = Math.min(34, Math.hypot(px - x0, pz - z0) + 13);
      s.pose(b, 'stoop', 12);
      const warn = k ? 0.62 : 0.85;
      s.zone({ shape: 'line', x: x0, z: z0, yaw, r: len, w: 5, top: 6, warn, dmg: 27, knock: 11, up: 5, color: FIRE, snd: null });
      s.say(b, 'aim', 0.5);
      yield* arc(b, x0, 1.4, z0, warn - 0.1, 0);
      s.say(b, 'whoosh', 1.1);
      s.afterimage(b, 0.45, FIRE);
      const [dx, dz] = fwd(yaw, len);
      const [x1, z1] = s.inside(x0 + dx, z0 + dz, 2.2);
      yield* arc(b, x1, 1.4, z1, 0.3, 0);
      const l = Math.hypot(x1 - x0, z1 - z0);
      // (The fire comes a breath later, in a wall two rows thick.)
      for (let d = 1.5, i = 0; d < l; d += 2.7, i++) {
        const q = (i % 2 ? 1 : -1) * 1.2;
        const [fx, fz] = fwd(yaw, d);
        s.zone({ shape: 'circle', x: x0 + fx + Math.cos(yaw) * q, z: z0 + fz - Math.sin(yaw) * q, yaw: 0, r: 1.7, w: 0, warn: 0.42 + i * 0.025, dmg: 16, color: FIRE, prop: flames(3.6, 1.2, 4), motion: 'rise', snd: i % 4 ? null : 'whoosh' });
      }
      s.pose(b, 'soar', 14);
      yield* arc(b, x1, 4.5, z1, 0.24, 0);
    }
    yield* settle(s, b, 0.3);
    yield 0.7;
  },
  // Over the middle of the ring he crowns the whole place with fire.
  *coronation(s, b) {
    b.track = false;
    yield* rise(s, b, 0, 0, 7.5, 0.6);
    s.pose(b, 'lift', 10);
    s.say(b, 'roar', 1.1);
    s.note(b, 'bell', 98, 2.4);
    const p = s.host.player;
    for (let k = 0; k < 2; k++) s.ring({ x: 0, z: 0, r: s.host.round() - 1 + k * 7, speed: 5.4, warn: 1.1, dmg: 17, color: FIRE });
    yield 0.8;
    for (let k = 0; k < 9; k++) {
      aim(s, b);
      for (let i = 0; i < 3; i++) {
        const a = Math.random() * TAU;
        const d = i ? 4 + Math.random() * 7 : 0;
        const [lx, lz] = s.lead(0.6);
        const [x, z] = s.inside(lx + Math.cos(a) * d, lz + Math.sin(a) * d, 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.1, w: 0, warn: 0.95 + i * 0.07, dmg: 19, knock: 7, color: FIRE, prop: () => new THREE.Group().add(fireball(0.95).rotateX(-Math.PI / 2).translateZ(-0.9)), motion: 'fall', snd: i ? null : 'boom', then: () => bloom(s, x, z, 2.1) });
      }
      if (k % 3 === 2) {
        s.pose(b, 'toss', 24);
        for (const q of [-0.16, 0.16]) hurl(s, b, { off: q, speed: 24, dmg: 18 });
      } else s.pose(b, 'lift', 14);
      yield 0.36;
    }
    // And the sun itself.
    s.pose(b, 'lift', 14);
    s.say(b, 'aim', 0.35);
    const [x, z] = s.inside(p.x, p.z, 1);
    const from = by(b, 1.2, 7.4, 0);
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 9, w: 0, warn: 1.9, dmg: 38, knock: 15, up: 8, color: SUN, snd: 'boom', motion: 'lob', from, hold: 0.7, fly: 1.7, prop: () => fireball(1.5, true), then: () => {
      bloom(s, x, z, 9);
      s.wave(x, z, { speed: 13, max: 30, dmg: 14, color: HOT });
    } });
    yield 1.33;
    s.pose(b, 'cast', 26);
    s.say(b, 'swish', 0.45);
    yield 0.75;
    yield* settle(s, b, 0.5);
    yield 1.1;
  },
};
