/** The techniques of 雲踏みの猿王: the staff that grows, leaps, rings of fire, steps upon clouds, doubles made of hair, a body of gold. */
import * as THREE from 'three';
import { stretch } from './bossSage';
import { arc, type Boss, type BossSystem, type Script } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const GOLD = 0xffc040;
const HOT = 0xff4a1a;
const PALE = 0xffe8a0;
const EMBER = 0xe0401a;
const SMOKE = 0x08060c;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];

/** The staff as a thing of its own, standing on y = 0, 1 m tall (stretch it). */
const pole = (r: number, lit = true) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 18).translate(0, 0.5, 0), m(0x3a1812)));
  for (const [y, h] of [[0.09, 0.18], [0.91, 0.18]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.25, r * 1.25, h, 20).translate(0, y, 0), m(0xe0a83c)));
  for (const y of [0.17, 0.83, 0.02, 0.98]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.42, r * 1.42, 0.02, 20).translate(0, y, 0), m(0xffe08a)));
  // (Not those that come down on you: you would stand in the glow.)
  if (lit) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 1.7, r * 1.7, 1, 18, 1, true).translate(0, 0.5, 0), m(GOLD, { opacity: 0.18, depthWrite: false, side: THREE.DoubleSide })));
  return g;
};
const smallPole = (h: number) => () => {
  const o = new THREE.Group();
  const g = pole(0.2, false);
  g.scale.y = h;
  return o.add(g);
};

/** The crescent a sweep of the staff leaves in the air. `from` -> `to`: angles from straight ahead (+ = left); `rise` tips it upright. */
export function crescent(r: number, from: number, to: number, color: number): THREE.Mesh {
  const n = 36;
  const pos: number[] = [];
  const col: number[] = [];
  const c = new THREE.Color(color);
  const pt = (i: number, q: number) => {
    const u = i / n;
    const a = from + (to - from) * u;
    const width = 0.5 * Math.sin(Math.PI * Math.min(1, 0.12 + u * 0.95));
    const d = r * (1 - width * (1 - q));
    pos.push(-Math.sin(a) * d, 0, -Math.cos(a) * d);
    const k = u * u * (q ? 1 : 0.12);
    col.push(c.r * k, c.g * k, c.b * k);
  };
  for (let i = 0; i < n; i++) for (const [a, q] of [[0, 0], [0, 1], [1, 0], [1, 0], [0, 1], [1, 1]]) pt(i + a, q);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending }));
}
function swish(s: S, o: { x: number; y: number; z: number; yaw: number }, r: number, side: number, y: number, color = EMBER, life = 0.4): void {
  const g = new THREE.Group();
  for (const [q, c] of [[1, color], [0.93, 0xffb060]] as const) {
    const a = crescent(r * q, side * -1.7, side * 1.5, c);
    a.rotation.z = side * 0.1;
    g.add(a);
  }
  g.rotation.y = o.yaw;
  s.fade(g, o.x, o.y + y, o.z, life);
}
/** The same, straight down in front of him. */
function chop(s: S, b: Boss, r: number, color = GOLD): void {
  const g = new THREE.Group();
  const a = crescent(r, -1.5, 1.5, color);
  a.rotation.z = Math.PI / 2;
  g.add(a);
  g.rotation.y = b.yaw;
  s.fade(g, b.x, b.y + 1.2, b.z, 0.4);
}
/** A cloud that comes apart. */
function puff(s: S, x: number, y: number, z: number, size = 1, color = SMOKE): void {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = i * 2.4;
    g.add(new THREE.Mesh(new THREE.SphereGeometry((0.5 + 0.4 * Math.random()) * size, 12, 9).translate(Math.cos(a) * 0.9 * size * Math.random() * 1.4, (i / 9) * 2.6 * size, Math.sin(a) * 0.9 * size * Math.random() * 1.4), m(i % 3 ? color : 0x3a0c06, { opacity: 0.5, depthWrite: false })));
  }
  s.fade(g, x, y + 0.2, z, 0.7);
}
/** Fire and light where he comes down. */
function blast(s: S, x: number, z: number, r: number): void {
  const g = new THREE.Group();
  for (const [q, h, c, o] of [[1, 1.5, HOT, 0.3], [0.7, 3, GOLD, 0.25], [0.35, 5, PALE, 0.2]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * q, r * q * 0.75, h, 34, 1, true).translate(0, h / 2, 0), m(c, { opacity: o, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending })));
  s.fade(g, x, 0, z, 0.55);
  s.trace(x, z, r * 0.9, HOT, 0.9);
  for (let i = 0; i < 12; i++) s.host.spark(x + (Math.random() - 0.5) * r * 1.6, 0.4 + Math.random() * 3, z + (Math.random() - 0.5) * r * 1.6, i % 2 ? HOT : GOLD, 5, 0.6);
}

/** The staff stands upright on the ground and grows (or shrinks) with him on top. */
function* ride(s: S, b: Boss, h: number, dur: number): Script {
  const g = pole(0.36);
  g.scale.y = 0.1;
  s.fade(g, b.x, 0, b.z, 3);
  const f = s.fades[s.fades.length - 1];
  const n = Math.max(2, Math.round(dur * 60));
  for (let i = 1; i <= n; i++) {
    const k = 1 - Math.pow(1 - i / n, 3);
    b.y = h * k;
    g.scale.y = Math.max(0.1, h * k);
    f.t = 0;
    yield dur / n;
  }
}
/** Stays up there, whoever else is acting, for `t` seconds (the staff under him stays whole). */
function* stay(s: S, b: Boss, t: number): Script {
  const f = s.fades.find((q) => q.x === b.x && q.z === b.z && q.life === 3);
  for (let left = t; left > 0; left -= 0.1) {
    if (f) f.t = 0;
    yield Math.min(0.1, left);
  }
}
const drop = (s: S, b: Boss) => {
  for (const f of s.fades) if (f.life === 3 && f.x === b.x && f.z === b.z) Object.assign(f, { t: 0, life: 0.5 });
};

/** Up, over, and down on a mark that was shown before. */
function* fall(s: S, b: Boss, o: { r: number; dmg: number; dur: number; up: number; warn: number; spin?: number }): Script {
  const [x, z] = s.lead(0.45);
  s.zone({ shape: 'circle', x, z, yaw: 0, r: o.r, w: 0, top: 7, warn: o.warn, dmg: o.dmg, knock: 13, up: 6, color: HOT, snd: 'boom', then: () => {
    blast(s, x, z, o.r);
    s.wave(x, z, { speed: 11, max: 18, dmg: 14, color: GOLD });
  } });
  yield o.warn - o.dur;
  s.pose(b, 'flip', 16);
  s.afterimage(b, 0.4, GOLD);
  s.say(b, 'whoosh', 0.8);
  const p = s.host.player;
  b.yaw = s.face(b);
  // (Comes down just short of the middle, so that the staff strikes it.)
  const d = Math.hypot(x - b.x, z - b.z) || 1;
  const k = Math.max(0, d - 2.2) / d;
  const leap = arc(b, b.x + (x - b.x) * k, 0, b.z + (z - b.z) * k, o.dur, o.up, o.spin ?? 1);
  let t = 0;
  for (let r = leap.next(); !r.done; r = leap.next()) {
    t += r.value;
    if (t > o.dur * 0.55) {
      s.pose(b, 'plunge', 14);
      b.yaw = Math.atan2(-(p.x - b.x), -(p.z - b.z));
    }
    yield r.value;
  }
  s.pose(b, 'smash', 26);
  chop(s, b, 6, HOT);
  s.say(b, 'stomp', 0.8);
}

/** He waits on top of his own staff, tall as a tower, looks about, and leaps down head over heels. */
export function* enterSage(s: S, b: Boss): Script {
  s.pose(b, 'atop', 30);
  yield* ride(s, b, 8.5, 0.05);
  s.note(b, 'bell', 131, 2.2);
  yield* stay(s, b, 2.1);
  s.pose(b, 'crouch', 9);
  yield* stay(s, b, 0.4);
  drop(s, b);
  s.pose(b, 'flip', 12);
  s.say(b, 'whoosh', 0.7);
  const p = s.host.player;
  const d = Math.hypot(p.x - b.x, p.z - b.z) || 1;
  const [x, z] = s.inside(b.x + ((p.x - b.x) / d) * Math.min(6, d * 0.4), b.z + ((p.z - b.z) / d) * Math.min(6, d * 0.4), 3);
  yield* arc(b, x, 0, z, 1.05, 2.4, 2);
  s.pose(b, 'land', 20);
  s.say(b, 'stomp', 0.7);
  puff(s, b.x, 0, b.z, 1.4);
  s.trace(b.x, b.z, 3, GOLD, 0.8);
  yield 0.8;
  s.pose(b, 'point', 9);
  s.note(b, 'bell', 196, 1.4);
  yield 0.9;
}

export const sage: Record<string, MoveFn> = {
  // Left, right, left - a step with every blow - and one from overhead.
  *chain(s, b) {
    const n = 3 + b.phase;
    for (let k = 0; k < n; k++) {
      const left = k % 2 === 0;
      s.pose(b, left ? 'windR' : 'windL', k ? 16 : 11);
      b.track = false;
      b.yaw = s.face(b);
      const d = s.dist(b);
      const go = Math.min(4.5, Math.max(0, d - 3.4));
      const [dx, dz] = fwd(b.yaw, go);
      const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
      const warn = k ? 0.42 : 0.62;
      s.zone({ shape: 'fan', x, z, yaw: b.yaw, r: 6.4, w: 2.6, top: 4.5, warn, dmg: 18, knock: 5, up: 2, color: GOLD, snd: null });
      if (go > 0.3) s.glide(b, x, z, warn * 0.8);
      yield warn - 0.07;
      s.pose(b, left ? 'cutL' : 'cutR', 24);
      s.say(b, 'swish', 0.75 + 0.06 * k);
      yield 0.07;
      swish(s, b, 6.4, left ? 1 : -1, 2.3);
      yield 0.14;
    }
    s.pose(b, 'lift', 13);
    b.yaw = s.face(b);
    s.zone({ shape: 'line', x: b.x, z: b.z, yaw: b.yaw, r: 11, w: 2.6, top: 6, warn: 0.66, dmg: 28, knock: 10, up: 5, color: HOT, snd: 'boom', then: () => {
      const [dx, dz] = fwd(b.yaw, 5);
      s.wave(b.x + dx, b.z + dz, { speed: 9, max: 9, dmg: 12, color: GOLD });
    } });
    yield 0.58;
    s.pose(b, 'smash', 28);
    chop(s, b, 9);
    yield 0.95;
  },
  // Head over heels through the air, onto a mark.
  *slam(s, b) {
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      b.track = false;
      s.pose(b, 'crouch', 13);
      s.say(b, 'aim', 0.5);
      yield* fall(s, b, { r: 5.2, dmg: 30, dur: 0.95, up: 6.5, warn: k ? 1.15 : 1.35 });
      yield 0.55;
    }
    yield 0.45;
  },
  // Drawn back to the hip - and it is suddenly as long as the arena.
  *thrust(s, b) {
    const n = 2 + Math.min(1, b.phase);
    for (let k = 0; k < n; k++) {
      b.track = true;
      s.pose(b, 'draw', 13);
      yield k ? 0.16 : 0.3;
      b.track = false;
      b.yaw = s.face(b);
      const last = k === n - 1;
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw: b.yaw, r: 28, w: 2, top: 4, warn: 0.62, dmg: 27, knock: 12, up: 3, color: HOT, snd: null });
      if (last && b.phase) for (const q of [-0.42, 0.42]) s.zone({ shape: 'line', x: b.x, z: b.z, yaw: b.yaw + q, r: 26, w: 1.8, top: 4, warn: 0.95, dmg: 24, knock: 12, up: 3, color: HOT, snd: null });
      stretch(b.mesh, 28);
      yield 0.55;
      s.pose(b, 'lunge', 34);
      s.say(b, 'spaan', 0.8);
      s.note(b, 'bell', 147, 0.5);
      yield 0.25;
      if (last && b.phase) {
        // A flick to either side.
        const yaw = b.yaw;
        b.yaw = yaw - 0.42;
        yield 0.09;
        b.yaw = yaw + 0.42;
        s.say(b, 'swish', 0.7);
        yield 0.16;
      }
    }
    yield 0.6;
  },
  // Grown from wall to wall, all the way round and low: jump.
  *sweep(s, b) {
    b.track = false;
    const dir = Math.random() < 0.5 ? 1 : -1;
    s.pose(b, 'twirl', 10);
    s.say(b, 'whoosh', 0.6);
    yield 0.75;
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      const side = k ? -dir : dir;
      const turn = (2.1 + 0.25 * b.phase) * side;
      s.pose(b, 'span', 12);
      s.beam(b, { yaw: s.face(b) - side * 1.5, turn, warn: k ? 0.6 : 0.85, dur: (TAU + 0.4) / Math.abs(turn), len: 24, w: 1.1, y: 0.8, dmg: 26, color: GOLD, low: true });
      const m = s.beams[s.beams.length - 1];
      s.note(b, 'bell', 110, 1.4);
      let heard = 0;
      while (s.beams.includes(m)) {
        // He turns with it; it stops where cover stops it.
        b.yaw = m.yaw;
        stretch(b.mesh, m.mesh.scale.z);
        if (m.t > m.warn && (heard += 1 / 60) > 0.36) {
          heard = 0;
          s.say(b, 'whoosh', 0.7);
        }
        yield 1 / 60;
      }
    }
    s.pose(b, 'guard', 8);
    yield 0.6;
  },
  // The staff glows red behind him. Then he is past you.
  *flash(s, b) {
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      b.track = true;
      s.pose(b, 'charge', 10);
      s.say(b, 'aim', 0.45);
      for (let i = 0; i < (k ? 3 : 7); i++) {
        s.host.spark(b.x + (Math.random() - 0.5) * 4, 0.5 + Math.random() * 3, b.z + (Math.random() - 0.5) * 4, HOT, 4, 0.3);
        yield 0.1;
      }
      b.track = false;
      const yaw = (b.yaw = s.face(b));
      const len = Math.min(26, s.dist(b) + 7);
      const [x0, z0] = [b.x, b.z];
      s.zone({ shape: 'line', x: x0, z: z0, yaw, r: len, w: 3.4, top: 4.5, warn: 0.62, dmg: 34, knock: 12, up: 5, color: HOT, snd: null });
      yield 0.57;
      s.afterimage(b, 0.5, HOT);
      s.pose(b, 'flash', 30);
      const [dx, dz] = fwd(yaw, len - 1.5);
      s.say(b, 'spaan', 0.9);
      yield s.glide(b, x0 + dx, z0 + dz, 0.15);
      // Red streaks hang in the air along his way.
      const g = new THREE.Group();
      for (let i = 0; i < 9; i++) g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.05 + 0.09 * Math.random(), len * (0.5 + 0.5 * Math.random())).rotateX(-Math.PI / 2).translate((Math.random() - 0.5) * 2.6, 0.5 + Math.random() * 2.8, -len / 2), m(i % 3 ? HOT : PALE, { opacity: 0.8, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending })));
      g.rotation.y = yaw;
      s.fade(g, x0, 0, z0, 0.7);
      swish(s, b, 5.5, 1, 2.2, HOT, 0.5);
      // The ground remembers a moment later.
      for (let i = 0; i * 3.4 < len - 2; i++) {
        const [ax, az] = fwd(yaw, 2 + i * 3.4);
        s.zone({ shape: 'circle', x: x0 + ax, z: z0 + az, yaw: 0, r: 2.1, w: 0, top: 4, warn: 0.75 + i * 0.05, dmg: 16, knock: 6, color: HOT, snd: i % 3 ? null : 'boom' });
      }
      yield k < Math.min(1, b.phase) ? 0.5 : 0.9;
    }
  },
  // Up on his own staff; staffs rain down; then so does he.
  *pillar(s, b) {
    b.track = false;
    s.pose(b, 'planted', 12);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 3.4, w: 0, top: 8.5, warn: 0.6, dmg: 20, knock: 11, up: 5, color: GOLD, snd: 'stomp' });
    yield 0.6;
    s.pose(b, 'atop', 16);
    yield* ride(s, b, 7.5, 0.5);
    b.track = true;
    for (let k = 0; k < 3 + b.phase; k++) {
      const p = s.host.player;
      const a0 = Math.random() * TAU;
      for (let i = 0; i < 4; i++) {
        const [x, z] = i ? s.inside(p.x + Math.cos(a0 + i * 2.1) * 4.6, p.z + Math.sin(a0 + i * 2.1) * 4.6, 1) : s.lead(0.7);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.9, w: 0, warn: 0.95 + i * 0.09, dmg: 18, knock: 7, color: GOLD, prop: smallPole(4.4), motion: 'fall', snd: i % 2 ? null : 'stomp' });
      }
      s.say(b, 'whoosh', 1);
      yield* stay(s, b, 0.55);
    }
    s.pose(b, 'crouch', 12);
    b.track = false;
    const f = s.fades.find((q) => q.x === b.x && q.z === b.z && q.life === 3);
    if (f) f.t = 0;
    const leap = fall(s, b, { r: 6, dmg: 34, dur: 0.85, up: 4, warn: 1.15 });
    let t = 0;
    for (let r = leap.next(); !r.done; r = leap.next()) {
      if (t === 0) drop(s, b);
      t += r.value;
      yield r.value;
    }
    yield 1.0;
  },
  // A ring of fire around you, closing. Out over the flames.
  *ring(s, b) {
    s.pose(b, 'heaven', 9);
    s.say(b, 'whoosh', 0.5);
    yield 0.45;
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      const [x, z] = s.lead(0.3);
      s.ring({ x, z, r: 9.5, speed: 1.9 + 0.25 * b.phase, warn: 0.9, dmg: 18, color: HOT });
      s.pose(b, 'twirl', 10);
      yield 0.5;
      s.pose(b, 'heaven', 14);
      s.say(b, 'boom', 0.7);
      yield 1.0;
    }
    s.pose(b, 'point', 10);
    yield 0.35;
  },
  // A step onto a cloud, and he is somewhere else: behind you.
  *cloud(s, b) {
    const n = 2 + b.phase;
    const p = s.host.player;
    let a = Math.atan2(b.z - p.z, b.x - p.x);
    for (let k = 0; k < n; k++) {
      s.pose(b, 'crouch', 16);
      yield k ? 0.1 : 0.3;
      puff(s, b.x, 0, b.z);
      s.say(b, 'whoosh', 1.1);
      b.ghost = 0;
      yield 0.3;
      a += Math.PI + (Math.random() - 0.5) * 1.4;
      const [x, z] = s.inside(p.x + Math.cos(a) * 4, p.z + Math.sin(a) * 4, b.def.margin);
      Object.assign(b, { x, z, y: 0 });
      a = Math.atan2(z - p.z, x - p.x);
      b.yaw = s.face(b);
      b.track = false;
      const left = k % 2 === 0;
      s.pose(b, left ? 'windR' : 'windL', 30);
      puff(s, x, 0, z, 0.8);
      b.ghost = 1;
      s.zone({ shape: 'fan', x, z, yaw: b.yaw, r: 6.4, w: 2.5, top: 4.5, warn: 0.6, dmg: 23, knock: 9, up: 3, color: GOLD, snd: null });
      s.note(b, 'bell', 196 + k * 24, 0.5);
      yield 0.53;
      s.pose(b, left ? 'cutL' : 'cutR', 26);
      s.say(b, 'swish', 0.7);
      yield 0.07;
      swish(s, b, 6.4, left ? 1 : -1, 2.3);
      yield 0.28;
    }
    yield 0.6;
  },
  // He blows on a tuft of his own hair, and there are four of him.
  *doubles(s, b) {
    s.pose(b, 'pluck', 9);
    s.note(b, 'flute', 294, 0.8);
    yield 0.75;
    s.say(b, 'whoosh', 1.2);
    const p = s.host.player;
    const a0 = Math.atan2(b.z - p.z, b.x - p.x);
    const n = 3;
    const all = Array.from({ length: n }, (_, i) => {
      const a = a0 + ((i + 1) / (n + 1)) * TAU;
      const [x, z] = s.inside(p.x + Math.cos(a) * 9, p.z + Math.sin(a) * 9, 1.5);
      puff(s, x, 0, z);
      const d = s.double(b, x, z, 9, 0x8a7ab0);
      d.want = 'guard';
      return d;
    });
    yield 0.35;
    const aim = (o: { x: number; z: number; yaw: number }) => (o.yaw = Math.atan2(-(p.x - o.x), -(p.z - o.z)));
    // One after another; then all together, he with them.
    for (let r = 0; r <= Math.min(1, b.phase); r++) {
      for (const d of all) {
        aim(d);
        d.want = 'draw';
        s.zone({ shape: 'line', x: d.x, z: d.z, yaw: d.yaw, r: 16, w: 1.7, top: 3.5, warn: 0.7, dmg: 20, knock: 8, up: 3, color: GOLD, snd: null, then: () => {
          d.want = 'lunge';
          d.rate = 30;
          s.say(d, 'spaan', 1);
        } });
        stretch(d.mesh, 16);
        yield 0.42;
      }
      yield 0.55;
    }
    const four = [...all, b];
    b.track = false;
    s.pose(b, 'lift', 12);
    for (const d of four) {
      aim(d);
      if (d !== b) Object.assign(d, { want: 'lift', rate: 12 });
      s.zone({ shape: 'line', x: d.x, z: d.z, yaw: d.yaw, r: 13, w: 2.4, top: 5, warn: 0.95, dmg: 26, knock: 9, up: 5, color: HOT, snd: d === b ? 'boom' : null });
    }
    yield 0.87;
    s.pose(b, 'smash', 26);
    chop(s, b, 9);
    for (const d of all) Object.assign(d, { want: 'smash', rate: 26 });
    yield 0.6;
    for (const d of all) {
      puff(s, d.x, 0, d.z);
      d.t = d.life;
    }
    yield 0.6;
  },
  // Turns to gold: blows glance off him while he walks at you behind the whirling staff. Then it all bursts out.
  *golden(s, b) {
    s.pose(b, 'planted', 8);
    s.note(b, 'bell', 98, 2.4);
    yield 0.45;
    b.guard = 3.2;
    s.trace(b.x, b.z, 3, GOLD, 1);
    yield 0.4;
    s.pose(b, 'wheel', 12);
    for (let i = 0; i < 5; i++) {
      const d = s.dist(b);
      const go = Math.min(2.6, Math.max(0, d - 3));
      const a = s.face(b);
      s.glide(b, b.x - Math.sin(a) * go, b.z - Math.cos(a) * go, 0.44);
      s.say(b, 'swish', 0.6 + 0.04 * i);
      // Sparks off the wheel: seen coming, slow.
      const [dx, dz] = fwd(a, 1.6);
      for (const q of [-0.3, 0, 0.3]) s.shot({ x: b.x + dx, y: 1.5, z: b.z + dz, aim: true, off: q + (Math.random() - 0.5) * 0.1, speed: 11, dmg: 12, r: 0.3, life: 3, color: GOLD, mesh: new THREE.Group().add(new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8), m(PALE)), new THREE.Mesh(new THREE.SphereGeometry(0.38, 12, 8), m(GOLD, { opacity: 0.45, depthWrite: false }))) });
      yield 0.46;
    }
    b.track = false;
    s.pose(b, 'planted', 14);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 7, w: 0, top: 7, warn: 0.95, dmg: 26, knock: 13, up: 6, color: GOLD, snd: 'boom', then: () => {
      blast(s, b.x, b.z, 7);
      for (let i = 0; i < 3; i++) s.wave(b.x, b.z, { speed: 12, max: 30, dmg: 14, delay: i * 0.62, color: GOLD });
    } });
    // Staffs shoot out of the ground around, one circle after another.
    for (const [r, k] of [[10.5, 7], [15, 10], [20, 13]]) for (let i = 0; i < k; i++) {
      const a = (i / k) * TAU + r;
      const [x, z] = [b.x + Math.cos(a) * r, b.z + Math.sin(a) * r];
      if (Math.hypot(x, z) < s.host.round() - 1) s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.7, w: 0, warn: 1.2 + (r - 10) * 0.07, dmg: 18, knock: 7, up: 5, color: GOLD, prop: smallPole(3.2), motion: 'rise', snd: i ? null : 'stomp' });
    }
    yield 0.95;
    s.pose(b, 'burst', 18);
    s.say(b, 'roar', 0.6);
    b.guard = 0;
    // The gold stays in his staff for a while.
    b.boost = 8;
    yield 1.5;
  },
};
