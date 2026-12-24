/** The techniques of 骨駒の剣翁: as a horse, black lightning under its hooves; as a man, a sword whose cuts arrive late, and cold. */
import * as THREE from 'three';
import { SKY } from './bossDefs';
import { formOf, jag, setForm } from './bossElder';
import { crescent } from './bossSageMoves';
import { arc, type Boss, type BossSystem, type Script } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const VOLT = 0x5a40ff;
const VIOLET = 0xb050ff;
const ICE = 0x8fe8ff;
const COLD = 0xe8fbff;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const lit = (color: number, opacity: number) => m(color, { opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];
const toward = (x0: number, z0: number, x1: number, z1: number) => Math.atan2(-(x1 - x0), -(z1 - z0));
const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

// ------------------------------------------------------------ what is seen --

/** Black lightning with a bright edge, from one point to another. */
function bolt(s: S, a: [number, number, number], b: [number, number, number], life = 0.6, w = 0.3, swing = 0.5): void {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length() || 0.1;
  const seed = Math.floor(Math.random() * 1e6);
  const g = new THREE.Group();
  g.add(jag(len, w * 2.6, VOLT, true, seed, swing), jag(len, w * 1.3, 0x7ab0ff, true, seed, swing), jag(len, w * 0.75, 0x0a0626, false, seed, swing));
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d.normalize());
  s.fade(g, a[0], a[1], a[2], life);
}
/** It comes down from the sky (beside you, never through your eyes: you would see nothing else). */
function strike(s: S, x: number, z: number, h = 13): void {
  const p = s.host.player;
  const d = Math.hypot(x - p.x, z - p.z);
  if (d < 2.6) {
    const a = d > 0.4 ? Math.atan2(z - p.z, x - p.x) : Math.random() * TAU;
    [x, z] = [p.x + Math.cos(a) * 2.8, p.z + Math.sin(a) * 2.8];
  }
  const [ox, oz] = [x - p.x, z - p.z];
  const k = 1 / (Math.hypot(ox, oz) || 1);
  bolt(s, [x + ox * k * 2, h, z + oz * k * 2], [x, 0, z], 0.4, 0.15, 0.5);
}
/** The path it ran along, low over the ground. */
const trail = (s: S, a: [number, number], b: [number, number], life: number, w: number) => bolt(s, [a[0], 0.4, a[1]], [b[0], 0.4, b[1]], life, w, 0.3);

/** The cold edge a cut leaves in the air; `tip` = how far it leans. */
function slash(s: S, o: { x: number; y: number; z: number; yaw: number }, r: number, side: number, y: number, tip = 0.15): void {
  const g = new THREE.Group();
  for (const [q, c] of [[1, ICE], [0.94, 0xffffff], [0.86, VOLT]] as const) {
    const a = crescent(r * q, side * -1.5, side * 1.5, c);
    a.rotation.z = side * tip;
    g.add(a);
  }
  g.rotation.y = o.yaw;
  s.fade(g, o.x, o.y + y, o.z, 0.45);
}
/** The same, straight down. */
function chop(s: S, b: Boss, r: number): void {
  const g = new THREE.Group();
  for (const [q, c] of [[1, ICE], [0.93, 0xffffff]] as const) {
    const a = crescent(r * q, -1.5, 1.5, c);
    a.rotation.z = Math.PI / 2;
    g.add(a);
  }
  g.rotation.y = b.yaw;
  s.fade(g, b.x, b.y + 2.4, b.z, 0.5);
}

/** A cluster of ice, standing on y = 0. */
const spikes = (size: number) => () => {
  const g = new THREE.Group();
  for (let i = 0; i < 7; i++) {
    const a = i * 2.4;
    const h = size * (i ? 0.7 + 0.7 * Math.random() : 1.7);
    const c = new THREE.ConeGeometry(size * (i ? 0.17 : 0.26), h, 5).translate(0, h / 2 - 0.1, 0);
    const o = new THREE.Mesh(c, m(i % 3 ? 0x8fd8f0 : COLD, { opacity: 0.86 }));
    o.position.set(i ? Math.cos(a) * size * 0.3 : 0, 0, i ? Math.sin(a) * size * 0.3 : 0);
    o.rotation.set(i ? Math.sin(a) * 0.55 : 0, 0, i ? -Math.cos(a) * 0.55 : 0);
    g.add(o);
  }
  return g;
};
/** Ice that breaks out along a cut. */
function frostLine(s: S, x: number, z: number, yaw: number, len: number): void {
  const g = new THREE.Group();
  const n = Math.min(18, Math.round(len / 1.7));
  for (let i = 0; i < n; i++) {
    const h = 1.1 + Math.random() * 1.9;
    const c = new THREE.Mesh(new THREE.ConeGeometry(0.24 + 0.16 * Math.random(), h, 5).translate(0, h / 2 - 0.1, 0), m(i % 2 ? COLD : 0x8fd8f0, { opacity: 0.8 }));
    c.position.set((i % 2 ? 1 : -1) * (0.7 + Math.random() * 0.5), 0, (-len * (i + 0.5)) / n);
    c.rotation.set(-0.35 - Math.random() * 0.3, 0, (Math.random() - 0.5) * 0.9);
    g.add(c);
  }
  g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.16, len).rotateX(-Math.PI / 2).translate(0, 0.5, -len / 2), lit(0xffffff, 0.9)), new THREE.Mesh(new THREE.PlaneGeometry(1.5, len).rotateX(-Math.PI / 2).translate(0, 0.45, -len / 2), lit(ICE, 0.35)));
  g.rotation.y = yaw;
  s.fade(g, x, 0, z, 0.75);
}
/** Dust where hooves come down. */
function dust(s: S, x: number, z: number, size: number): void {
  const g = new THREE.Group();
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU;
    g.add(new THREE.Mesh(new THREE.SphereGeometry(size * (0.22 + 0.16 * Math.random()), 10, 8), m(0x8d8490, { opacity: 0.4, depthWrite: false })));
    g.children[i].position.set(Math.cos(a) * size * 0.75, size * 0.2, Math.sin(a) * size * 0.75);
  }
  s.fade(g, x, 0, z, 0.7);
}

// ------------------------------------------------------------- its two shapes --

/** Turn to face you (or `off` from it) within `dur`. */
function* face(s: S, b: Boss, dur: number, off = 0): Script {
  b.track = false;
  const n = Math.max(1, Math.round(dur * 60));
  for (let i = 0; i < n; i++) {
    b.yaw = wrap(b.yaw + wrap(s.face(b) + off - b.yaw) * Math.min(1, 2.2 / (n - i)));
    yield dur / n;
  }
}

/** It goes down, shines violet, and an old man rises where its neck was. */
export function* turnElder(s: S, b: Boss): Script {
  b.track = false;
  b.guard = 2.4;
  s.pose(b, 'sink', 5);
  s.say(b, 'groan', 0.6);
  s.note(b, 'whale', 98, 2.2);
  for (let i = 0; i < 4; i++) {
    strike(s, b.x + (Math.random() - 0.5) * 7, b.z + (Math.random() - 0.5) * 7);
    if (i % 2 === 0) s.say(b, 'thunder', 0.7);
    yield 0.27;
  }
  s.pose(b, 'blaze', 7);
  s.say(b, 'neigh', 0.75);
  yield 0.7;
  const g = new THREE.Group();
  for (const [r, h, o] of [[2.2, 16, 0.5], [3.4, 11, 0.3], [5, 6, 0.2]]) g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, h, 34, 1, true).translate(0, h / 2, 0), lit(VIOLET, o)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(4, 26, 18).translate(0, 2.8, 0), lit(0xd8a0ff, 0.4)));
  s.fade(g, b.x, 0, b.z, 1.1);
  setForm(b.mesh, 1);
  b.pose = {};
  s.pose(b, 'sheathe', 20);
  s.say(b, 'boom', 0.6);
  s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, color: VIOLET });
  for (let i = 0; i < 16; i++) s.host.spark(b.x + (Math.random() - 0.5) * 6, 0.5 + Math.random() * 6, b.z + (Math.random() - 0.5) * 6, i % 2 ? VIOLET : 0xffffff, 6, 0.8);
  yield 0.8;
  s.pose(b, 'calm', 7);
  yield* face(s, b, 0.5);
  s.note(b, 'bell', 165, 1.6);
  yield 0.3;
}

/** The shape a technique belongs to (they only differ from it in the developer's lab, or in an echo). */
function* be(s: S, b: Boss, form: 0 | 1): Script {
  if (formOf(b.mesh) === form) return;
  if (b.tempo) setForm(b.mesh, form);
  else if (form) yield* turnElder(s, b);
  else {
    dust(s, b.x, b.z, 3.5);
    setForm(b.mesh, 0);
    b.pose = {};
    yield 0.4;
  }
}
const horse = (f: MoveFn): MoveFn => function* (s, b) {
  yield* be(s, b, 0);
  yield* f(s, b);
};
const man = (f: MoveFn): MoveFn => function* (s, b) {
  yield* be(s, b, 1);
  yield* f(s, b);
};

/** It gallops down out of the sky on lightning. */
export function* enterElder(s: S, b: Boss): Script {
  b.track = false;
  const p = s.host.player;
  const yaw = toward(b.x, b.z, p.x, p.z);
  const [x1, z1] = [b.x, b.z];
  const [dx, dz] = fwd(yaw, -19);
  const [x0, z0] = s.inside(x1 + dx, z1 + dz, b.def.margin);
  Object.assign(b, { x: x0, y: 15, z: z0, yaw });
  s.pose(b, 'sky', 30);
  s.say(b, 'thunder', 0.6);
  let t = 0;
  let last: [number, number, number] = [b.x, b.y + 1, b.z];
  for (const w of arc(b, x1, 0, z1, 2.1, 1.2) as Iterable<number>) {
    if ((t += w) > 0.2) {
      t = 0;
      const at: [number, number, number] = [b.x, b.y + 0.4, b.z];
      bolt(s, last, at, 0.9, 0.32);
      last = at;
    }
    yield w;
  }
  s.pose(b, 'slam', 24);
  s.say(b, 'stomp', 0.55);
  s.say(b, 'thunder', 0.75);
  dust(s, b.x, b.z, 4);
  for (let i = 0; i < 4; i++) strike(s, b.x + Math.cos(i * 1.6) * 4, b.z + Math.sin(i * 1.6) * 4);
  yield 0.55;
  s.pose(b, 'roar', 7);
  s.say(b, 'neigh', 0.9);
  yield 1.3;
}

// ---------------------------------------------------------------- techniques --

export const elder: Record<string, MoveFn> = {
  // Head down, a hoof scraping; then it is through you, and the trail strikes after it.
  gallop: horse(function* (s, b) {
    const n = 2 + b.phase;
    for (let k = 0; k < n; k++) {
      s.pose(b, 'scrape', 9);
      if (!k) s.say(b, 'neigh', 0.95);
      yield* face(s, b, k ? 0.32 : 0.6);
      const [x0, z0] = [b.x, b.z];
      const [dx, dz] = fwd(b.yaw, s.dist(b) + 11);
      const [x1, z1] = s.inside(x0 + dx, z0 + dz, b.def.margin);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const yaw = (b.yaw = toward(x0, z0, x1, z1));
      s.zone({ shape: 'line', x: x0, z: z0, yaw, r: len + 2, w: 4.2, top: 3.5, warn: 0.75, dmg: 28, knock: 13, up: 5, color: VOLT, snd: null });
      yield 0.62;
      s.pose(b, 'gallop', 20);
      s.say(b, 'thunder', 0.8);
      s.afterimage(b, 0.5, VOLT);
      const wait = s.glide(b, x1, z1, Math.max(0.24, len / 62));
      yield wait;
      const [px, pz] = fwd(yaw + Math.PI / 2, 1);
      const mid = (q: number, o: number): [number, number] => [x0 + (x1 - x0) * q + px * o, z0 + (z1 - z0) * q + pz * o];
      const c = 1.6 + Math.random();
      trail(s, mid(0, 0), mid(0.35, c), 0.9, 0.24);
      trail(s, mid(0.35, c), mid(0.68, -c), 0.9, 0.2);
      trail(s, mid(0.68, -c), mid(1, 0), 0.9, 0.15);
      for (let i = 0; i * 5.2 < len - 3; i++) {
        const [ax, az] = fwd(yaw, 3 + i * 5.2);
        const o = i % 2 ? 1.6 : -1.6;
        const [x, z] = [x0 + ax + px * o, z0 + az + pz * o];
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.3, w: 0, top: SKY, warn: 0.8 + i * 0.07, dmg: 14, knock: 5, color: VOLT, snd: i % 3 ? null : 'thunder', then: () => strike(s, x, z) });
      }
      yield 0.3;
    }
    yield 0.5;
  }),
  // Up on its hind legs, and down with everything it weighs.
  trample: horse(function* (s, b) {
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      s.pose(b, 'rear', 8);
      s.say(b, 'neigh', 0.8);
      yield* face(s, b, 0.35);
      const [lx, lz] = s.lead(0.35);
      const d = Math.hypot(lx - b.x, lz - b.z) || 1;
      const go = Math.min(1, 13 / d);
      const [x, z] = [b.x + (lx - b.x) * go, b.z + (lz - b.z) * go];
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 4.8, w: 0, top: SKY, warn: 0.95, dmg: 29, knock: 11, up: 6, color: VOLT, snd: 'boom', then: () => {
        dust(s, x, z, 3.6);
        for (let i = 0; i < 3; i++) strike(s, x + Math.cos(i * 2.1) * 3, z + Math.sin(i * 2.1) * 3);
        s.wave(x, z, { speed: 10, max: 16, dmg: 14, color: VOLT });
      } });
      yield 0.55;
      // (Its front hooves come down in the middle.)
      const q = Math.max(0, Math.hypot(x - b.x, z - b.z) - 1.6);
      const [dx, dz] = fwd(toward(b.x, b.z, x, z), q);
      s.glide(b, b.x + dx, b.z + dz, 0.34, 0.5 + q * 0.09);
      yield 0.33;
      s.pose(b, 'slam', 30);
      yield 0.5;
    }
    yield 0.6;
  }),
  // It turns its back on you. That is worse.
  buck: horse(function* (s, b) {
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      s.pose(b, 'gather', 10);
      yield* face(s, b, k ? 0.3 : 0.42, Math.PI);
      const yaw = s.face(b);
      b.yaw = wrap(yaw + Math.PI);
      const go = Math.min(5, Math.max(0, s.dist(b) - 4));
      const [dx, dz] = fwd(yaw, go);
      const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
      s.zone({ shape: 'fan', x, z, yaw, r: 7.6, w: 1.9, top: 3.5, warn: 0.68, dmg: 27, knock: 15, up: 5, color: VOLT, snd: 'stomp' });
      if (go > 0.4) s.glide(b, x, z, 0.4, 0.25);
      yield 0.6;
      s.pose(b, 'buck', 26);
      s.say(b, 'whoosh', 0.9);
      yield 0.1;
      for (const q of [-0.5, 0, 0.5]) {
        const [ax, az] = fwd(yaw + q, 7);
        bolt(s, [x + ax * 0.3, 1.6, z + az * 0.3], [x + ax, 0.2, z + az], 0.35, 0.07, 0.3);
      }
      yield 0.26;
    }
    s.pose(b, 'rest', 6);
    yield* face(s, b, 0.5);
  }),
  // Up into the air, round about you, lightning falling from its hooves - and down.
  skyrun: horse(function* (s, b) {
    const p = s.host.player;
    s.pose(b, 'rear', 10);
    s.say(b, 'neigh', 1);
    yield* face(s, b, 0.45);
    s.pose(b, 'sky', 12);
    s.say(b, 'thunder', 0.7);
    const dir = Math.random() < 0.5 ? 1 : -1;
    const a0 = Math.atan2(b.z - p.z, b.x - p.x);
    const time = 2.5 + 0.35 * b.phase;
    let next = 0.25;
    let mark = 0;
    let last: [number, number, number] = [b.x, 1, b.z];
    for (let t = 0; t < time; t += 1 / 60) {
      const a = a0 + dir * (0.5 + t * 1.75);
      const [tx, tz] = s.inside(p.x + Math.cos(a) * 9.5, p.z + Math.sin(a) * 9.5, b.def.margin);
      const [ox, oz] = [b.x, b.z];
      b.x += (tx - b.x) * 0.075;
      b.z += (tz - b.z) * 0.075;
      b.y += (6.5 + Math.sin(t * 4) * 0.5 - b.y) * 0.05;
      b.yaw = wrap(b.yaw + wrap(toward(ox, oz, b.x, b.z) - b.yaw) * 0.14);
      if (t > mark) {
        mark = t + 0.16;
        const at: [number, number, number] = [b.x, b.y + 0.3, b.z];
        bolt(s, last, at, 0.7, 0.26);
        last = at;
      }
      if (t > next) {
        next = t + 0.36 - 0.04 * b.phase;
        for (const [x, z] of [s.lead(0.55), [b.x, b.z] as [number, number]]) s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.5, w: 0, top: SKY, warn: 0.9, dmg: 17, knock: 6, color: VOLT, snd: null, then: () => {
          strike(s, x, z);
          s.say({ x, z }, 'thunder', 0.95);
        } });
      }
      yield 1 / 60;
    }
    const [x, z] = s.lead(0.45);
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 5.4, w: 0, top: 6, warn: 1.1, dmg: 32, knock: 13, up: 6, color: VIOLET, snd: 'boom', then: () => {
      dust(s, x, z, 4.4);
      s.trace(x, z, 4.6, VOLT, 0.9);
      s.wave(x, z, { speed: 11, max: 20, dmg: 14, color: VOLT });
    } });
    b.yaw = toward(b.x, b.z, x, z);
    s.say(b, 'neigh', 0.9);
    yield 0.42;
    const from: [number, number, number] = [b.x, b.y, b.z];
    s.pose(b, 'gallop', 14);
    b.yaw = toward(b.x, b.z, x, z);
    const [ex, ez] = s.inside(x, z, b.def.margin);
    yield* arc(b, ex, 0, ez, 0.62, 0.7);
    bolt(s, from, [ex, 0.6, ez], 0.8, 0.24);
    s.pose(b, 'slam', 26);
    yield 1.1;
  }),

  // Hand on the hilt; a step and a cut, again and again. Then the sword goes home, and one more arrives.
  iai: man(function* (s, b) {
    const n = 2 + Math.max(1, b.phase);
    s.pose(b, 'hilt', 12);
    yield 0.18;
    let [x, z] = [b.x, b.z];
    for (let k = 0; k < n; k++) {
      const left = k % 2 === 0;
      if (k) s.pose(b, left ? 'windR' : 'windL', 18);
      yield* face(s, b, k ? 0.1 : 0.25);
      b.yaw = s.face(b);
      const go = Math.min(6, Math.max(0, s.dist(b) - 3.8));
      const [dx, dz] = fwd(b.yaw, go);
      [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
      const warn = k ? 0.42 : 0.6;
      s.zone({ shape: 'fan', x, z, yaw: b.yaw, r: 7.2, w: 2.5, top: 4.5, warn, dmg: 19, knock: 5, up: 2, color: ICE, snd: null });
      if (go > 0.3) s.glide(b, x, z, warn * 0.75);
      yield warn - 0.06;
      s.pose(b, left ? 'cutL' : 'cutR', 32);
      s.say(b, k ? 'swish' : 'spaan', 0.75);
      yield 0.06;
      slash(s, b, 7.2, left ? 1 : -1, 3.1, left ? 0.25 : -0.2);
      yield 0.12;
    }
    s.pose(b, 'sheathe', 9);
    const yaw = (b.yaw = s.face(b));
    [x, z] = [b.x, b.z];
    const w = 0.85;
    for (const q of [-0.3, 0.3]) s.zone({ shape: 'line', x, z, yaw: yaw + q, r: 15, w: 2.4, top: 4, warn: w, dmg: 25, knock: 9, up: 4, color: ICE, snd: null, then: () => frostLine(s, x, z, yaw + q, 15) });
    yield w - 0.12;
    s.note(b, 'bell', 262, 0.9);
    yield 0.12;
    s.say(b, 'spaan', 0.7);
    yield 0.7;
  }),
  // Black lightning runs through the arena, back and forth. He sheathes the blade. Then everything it touched is cut.
  afterglow: man(function* (s, b) {
    const n = 2 + Math.max(1, b.phase);
    s.pose(b, 'hilt', 10);
    s.note(b, 'whale', 110, 1.1);
    yield* face(s, b, 0.7);
    const [gap, hold] = [0.27, 0.95];
    const p = s.host.player;
    s.pose(b, 'dash', 30);
    for (let k = 0; k < n; k++) {
      const [x0, z0] = [b.x, b.z];
      const [px, pz] = s.lead(0.2);
      const yaw = (b.yaw = toward(x0, z0, px, pz) + (k ? (k % 2 ? 0.1 : -0.1) : 0));
      const [dx, dz] = fwd(yaw, Math.hypot(px - x0, pz - z0) + 8);
      const [x1, z1] = s.inside(x0 + dx, z0 + dz, b.def.margin);
      const len = Math.hypot(x1 - x0, z1 - z0);
      const way = toward(x0, z0, x1, z1);
      s.zone({ shape: 'line', x: x0, z: z0, yaw: way, r: len, w: 2.8, top: 4.5, warn: (n - k) * gap + hold + k * 0.05, dmg: 25, knock: 9, up: 4, color: ICE, snd: null, then: () => {
        frostLine(s, x0, z0, way, len);
        s.say(k % 2 ? { x: x1, z: z1 } : { x: p.x, z: p.z + 3 }, k ? 'swish' : 'spaan', 0.7);
      } });
      s.afterimage(b, 0.45, VOLT);
      if (k % 2 === 0) s.say(b, 'thunder', 0.95);
      yield s.glide(b, x1, z1, 0.14);
      trail(s, [x0, z0], [x1, z1], 1.0, 0.24);
      yield Math.max(0.01, gap - 0.16);
    }
    s.pose(b, 'calm', 14);
    yield 0.45;
    s.pose(b, 'sheathe', 8);
    yield hold - 0.5;
    s.note(b, 'bell', 262, 1);
    yield 0.95;
  }),
  // A cut along the ground that freezes as it goes.
  frost: man(function* (s, b) {
    for (let k = 0; k <= Math.min(1, b.phase); k++) {
      const left = k % 2 === 0;
      s.pose(b, left ? 'windR' : 'windL', 11);
      yield* face(s, b, k ? 0.3 : 0.55);
      const [x0, z0, yaw] = [b.x, b.z, (b.yaw = s.face(b))];
      const rays = b.phase > 1 ? [-0.62, -0.31, 0, 0.31, 0.62] : [-0.4, 0, 0.4];
      for (const q of rays) {
        const a = yaw + q + (k ? 0.18 : 0);
        for (let i = 0; i < 8; i++) {
          const [dx, dz] = fwd(a, 3.6 + i * 2.9);
          const [x, z] = [x0 + dx, z0 + dz];
          if (Math.hypot(x, z) > s.host.round() - 0.5) break;
          s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.45 + i * 0.05, w: 0, warn: 0.6 + i * 0.085, dmg: 21, knock: 7, up: 4, color: ICE, prop: spikes(1.5 + i * 0.06), motion: 'rise', snd: q === 0 && i % 3 === 0 ? 'stomp' : null });
        }
      }
      yield 0.5;
      s.pose(b, left ? 'cutL' : 'cutR', 30);
      s.say(b, 'spaan', 0.65);
      yield 0.05;
      slash(s, b, 7, left ? 1 : -1, 2.2, -0.5);
      yield 0.6;
    }
    yield 0.4;
  }),
  // The ground is cut like a board; the squares leap up, half of them, then the other half.
  dice: man(function* (s, b) {
    s.pose(b, 'high', 10);
    yield* face(s, b, 0.45);
    s.pose(b, 'plant', 24);
    s.say(b, 'stomp', 0.8);
    const C = 4.3;
    const [mx, mz] = s.lead(0.15);
    // The cuts show first.
    const g = new THREE.Group();
    for (let i = 0; i < 6; i++) {
      const o = (i - 2.5) * C;
      g.add(new THREE.Mesh(new THREE.PlaneGeometry(0.12, C * 5).rotateX(-Math.PI / 2).translate(o, 0.2, 0), lit(COLD, 0.95)), new THREE.Mesh(new THREE.PlaneGeometry(C * 5, 0.12).rotateX(-Math.PI / 2).translate(0, 0.2, o), lit(COLD, 0.95)));
    }
    s.fade(g, mx, 0, mz, 2.6);
    s.say(b, 'spaan', 0.7);
    yield 0.3;
    const cube = (h: number) => () => {
      const o = new THREE.Group();
      const q = new THREE.Group();
      q.add(new THREE.Mesh(new THREE.BoxGeometry(C * 0.72, h, C * 0.72), m(0x9fe0f4, { opacity: 0.5, depthWrite: false })), new THREE.Mesh(new THREE.BoxGeometry(C * 0.6, h * 0.8, C * 0.6), m(0x5a4a44, { opacity: 0.9 })));
      q.position.y = h * 0.5 + 0.3 + Math.random() * 1.2;
      q.rotation.set((Math.random() - 0.5) * 0.5, Math.random() * 0.5, (Math.random() - 0.5) * 0.5);
      return o.add(q);
    };
    const rounds = 2 + (b.phase > 1 ? 1 : 0);
    for (let k = 0; k < rounds; k++) {
      for (let i = -2; i <= 2; i++)
        for (let j = -2; j <= 2; j++) {
          if ((((i + j) % 2) + 2) % 2 !== k % 2) continue;
          const [x, z] = [mx + i * C, mz + j * C];
          if (Math.hypot(x, z) > s.host.round() + 1) continue;
          s.zone({ shape: 'line', x, z: z + C * 0.47, yaw: 0, r: C * 0.94, w: C * 0.94, top: 3.5, warn: 1.05, dmg: 24, knock: 3, up: 7, color: ICE, centre: [x, z], /* (Not the one under your feet: you would see nothing but it.) */ prop: i || j ? cube(1.3) : undefined, motion: 'rise', snd: i === 0 ? 'boom' : null });
        }
      yield 0.9;
    }
    yield 0.35;
    s.pose(b, 'sheathe', 9);
    yield 0.75;
  }),
  // A leap over your head, both hands on the hilt; the ground splits and freezes far behind you.
  cleave: man(function* (s, b) {
    for (let k = 0; k < Math.max(1, b.phase); k++) {
      s.pose(b, 'gather', 12);
      yield* face(s, b, 0.35);
      const [x, z] = s.lead(0.45);
      const yaw = (b.yaw = toward(b.x, b.z, x, z));
      const warn = 1.2;
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 4.4, w: 0, top: 6, warn, dmg: 35, knock: 12, up: 6, color: ICE, snd: 'boom', then: () => {
        dust(s, x, z, 3.4);
        const len = 20;
        s.zone({ shape: 'line', x, z, yaw, r: len, w: 3, top: 4, warn: 0.45, dmg: 24, knock: 10, up: 5, color: ICE, snd: 'stomp', then: () => frostLine(s, x, z, yaw, len) });
      } });
      s.pose(b, 'high', 12);
      s.say(b, 'roar', 0.6);
      yield warn - 0.82;
      s.afterimage(b, 0.4, VOLT);
      const d = Math.hypot(x - b.x, z - b.z) || 1;
      const q = Math.max(0, d - 2.8) / d;
      const [ex, ez] = s.inside(b.x + (x - b.x) * q, b.z + (z - b.z) * q, b.def.margin);
      yield* arc(b, ex, 0, ez, 0.74, 3.8);
      s.pose(b, 'cleave', 34);
      chop(s, b, 8);
      s.say(b, 'spaan', 0.6);
      yield 0.95;
    }
    yield 0.4;
  }),
  // He is gone. Line after line crosses the place where you are. Then he stands there again, and slides the blade home.
  thousand: man(function* (s, b) {
    const p = s.host.player;
    s.pose(b, 'hilt', 9);
    s.note(b, 'whale', 82, 1.6);
    yield* face(s, b, 0.95);
    s.afterimage(b, 0.7, VOLT);
    s.say(b, 'thunder', 0.7);
    b.ghost = 0;
    const n = 9 + b.phase;
    let a = Math.random() * TAU;
    for (let k = 0; k < n; k++) {
      a += 1.1 + Math.random() * 0.9;
      const [cx, cz] = s.lead(0.4);
      const [dx, dz] = fwd(a, 13);
      const [x, z] = [cx - dx, cz - dz];
      const yaw = a;
      s.zone({ shape: 'line', x, z, yaw, r: 26, w: 2.1, top: 5, warn: 0.85, dmg: 18, knock: 5, up: 2, color: k % 2 ? ICE : VOLT, snd: null, then: () => {
        trail(s, [x, z], [x + dx * 2, z + dz * 2], 0.5, 0.18);
        s.say({ x: cx, z: cz }, 'swish', 0.75);
      } });
      yield 0.23;
    }
    yield 0.45;
    const q = Math.random() * TAU;
    [b.x, b.z] = s.inside(p.x + Math.cos(q) * 9, p.z + Math.sin(q) * 9, b.def.margin);
    b.yaw = s.face(b);
    b.ghost = 1;
    s.pose(b, 'calm', 26);
    strike(s, b.x, b.z);
    const [cx, cz] = [p.x, p.z];
    for (let i = 0; i < 3; i++) {
      const yaw = b.yaw + (i * Math.PI) / 3;
      const [dx, dz] = fwd(yaw, 15);
      s.zone({ shape: 'line', x: cx - dx, z: cz - dz, yaw, r: 30, w: 3, top: 6, warn: 1.25, dmg: 32, knock: 10, up: 5, color: ICE, snd: i ? null : 'spaan', then: () => frostLine(s, cx - dx, cz - dz, yaw, 30) });
    }
    yield 0.6;
    s.pose(b, 'sheathe', 6);
    yield 0.55;
    s.note(b, 'bell', 262, 1.2);
    yield 1.3;
  }),
};
