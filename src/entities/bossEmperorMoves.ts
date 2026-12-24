/**
 * The techniques of 面帛の雷帝 (after the user's pictures and film): a leg made
 * into a spear, a stance that answers whoever strikes it with lightning that
 * cannot be dodged, a fist that takes two turns, and quick forms of the open
 * hand - one in eight of which ends in a blow that kills.
 */
import * as THREE from 'three';
import { DEADLY, FATAL, MIGHTY, SKY } from './bossDefs';
import { jag } from './bossElder';
import { buildThrone, orb, setRobe, VOLT } from './bossEmperor';
import { crescent } from './bossSageMoves';
import { sphere } from './bossSculpt';
import { arc, type Boss, type BossSystem, type Script } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const NIGHT = 0x9a50ff;
const DOOM = 0xff2050;
const lit = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];
const toward = (x0: number, z0: number, x1: number, z1: number) => Math.atan2(-(x1 - x0), -(z1 - z0));

// ------------------------------------------------------------ what is seen --

/** A flash of lightning from the sky (y = 0 is the ground). */
function bolt(s: S, x: number, z: number, r = 1.6, color = VOLT, y = 0): void {
  const g = new THREE.Group();
  const seed = Math.floor(Math.random() * 1000);
  const v = new THREE.Group();
  v.add(jag(22, r * 0.3, color, true, seed, 0.9), jag(22, r * 0.09, 0xfffbe8, false, seed, 0.9));
  v.rotation.x = Math.PI / 2;
  v.position.y = 0;
  g.add(v, new THREE.Mesh(new THREE.CylinderGeometry(r * 0.8, r, 1.6, 20, 1, true).translate(0, 0.8, 0), lit(color, 0.35)));
  s.fade(g, x, y, z, 0.32);
  for (let i = 0; i < 4; i++) s.host.spark(x + (Math.random() - 0.5) * r * 2, y + 0.3 + Math.random() * 1.6, z + (Math.random() - 0.5) * r * 2, color, 4, 0.4);
}
/** Where lightning will strike: a thread of light, as high as it reaches (walls round so many marks would hide everything). */
const thread = () => new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 24, 5, 1, true).translate(0, 12, 0), lit(VOLT, 0.5));
/** Lightning from one point to another. */
function strand(s: S, a: [number, number, number], b: [number, number, number], w: number, color: number, life = 0.3): void {
  const g = new THREE.Group();
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const l = Math.max(0.5, d.length());
  for (let i = 0; i < 3; i++) {
    const seed = Math.floor(Math.random() * 1000);
    g.add(jag(l, w * (i ? 0.5 : 1), color, true, seed, i ? 1.1 : 0.5), jag(l, w * 0.25, 0xfffbe8, false, seed, i ? 1.1 : 0.5));
  }
  g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, -1), d.divideScalar(l));
  s.fade(g, ...a, life);
}
/** A blow that is felt at a distance: rings running out along a line. */
function blast(s: S, x: number, y: number, z: number, yaw: number, r: number, color: number, n = 4): void {
  for (let i = 0; i < n; i++) {
    const g = new THREE.Group();
    g.add(new THREE.Mesh(new THREE.TorusGeometry(r * (0.5 + i * 0.22), r * 0.05, 8, 36), lit(color, 0.5)));
    g.rotation.y = yaw;
    const [dx, dz] = fwd(yaw, i * r * 0.95);
    s.fade(g, x + dx, y, z + dz, 0.28 + i * 0.07);
  }
}
const wideSweep = (s: S, b: Boss, y: number, r: number, side: number, color: number) => {
  const g = new THREE.Group().add(crescent(r, side * -2.4, side * 2.4, color));
  g.rotation.y = b.yaw;
  s.fade(g, b.x, b.y + y, b.z, 0.3);
};
const bead = (i: number) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.OctahedronGeometry(0.3).scale(0.75, 0.75, 1.3), new THREE.MeshBasicMaterial({ color: i % 3 === 2 ? 0xffd860 : i % 2 ? 0xf6f2e2 : 0x5fe0b0, transparent: true })), new THREE.Mesh(sphere(0.36, 10, 7), lit(i % 2 ? 0xffe8a0 : 0x5fe0b0, 0.28)));
  return g;
};
/** The great seal: a block of gold with a thunder fret below. */
const seal = (w: number) => () => {
  const g = new THREE.Group();
  const add = (geo: THREE.BufferGeometry, color: number) => g.add(new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true })));
  add(new THREE.BoxGeometry(w, w * 0.45, w).translate(0, w * 0.225, 0), 0xc8981c);
  add(new THREE.BoxGeometry(w * 1.03, w * 0.06, w * 1.03).translate(0, w * 0.06, 0), 0xffe890);
  add(new THREE.BoxGeometry(w * 0.8, w * 0.1, w * 0.8).translate(0, w * 0.5, 0), 0x8a5c10);
  add(sphere(w * 0.24, 14, 10).translate(0, w * 0.72, 0), 0x4fc79a);
  return g;
};

// --------------------------------------------------------------- his body --

function by(b: Boss, right: number, up: number, ahead: number): [number, number, number] {
  const k = b.mesh.scale.x / b.def.scale;
  const [c, n] = [Math.cos(b.yaw), Math.sin(b.yaw)];
  return [b.x + (c * right - n * ahead) * k, b.y + up * k, b.z + (-n * right - c * ahead) * k];
}
const aim = (s: S, b: Boss) => {
  b.yaw = s.face(b);
};
/** What he gathers in his hand from now on: light or darkness. */
const gathers = (b: Boss, dark: boolean) => {
  b.mesh.userData.dark = dark;
};

/**
 * The cloth lifts, a deep bell, everything dark but the red mark: whoever is
 * still in it when the hand arrives dies. Long enough to walk out of; a guard
 * leaves you alive, barely; the right moment throws it back.
 */
function* fatal(s: S, b: Boss): Script {
  b.track = true;
  gathers(b, true);
  s.pose(b, 'doom', 12);
  s.note(b, 'bell', 65, 2.6);
  s.note(b, 'bell', 98, 2.2);
  yield 0.32;
  b.track = false;
  aim(s, b);
  const yaw = b.yaw;
  const r = Math.max(9, Math.min(16, s.dist(b) + 4));
  const warn = 1.15;
  s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r, w: 3.4, top: 6, warn, dmg: DEADLY, knock: 16, up: 6, color: DOOM, snd: 'thunder' });
  for (let t = 0; t < warn - 0.12; t += 0.08) {
    const [x, y, z] = by(b, (Math.random() - 0.5) * 5, Math.random() * 6, (Math.random() - 0.5) * 5);
    s.host.spark(x, y, z, Math.random() < 0.5 ? DOOM : 0x300838, 5, 0.4);
    yield 0.08;
  }
  s.pose(b, 'gone', 36);
  s.afterimage(b, 0.6, DOOM);
  const [dx, dz] = fwd(yaw, Math.max(0, Math.min(r - 5, s.dist(b) - 3)));
  s.glide(b, b.x + dx, b.z + dz, 0.1);
  yield 0.12;
  s.say(b, 'boom', 0.45);
  blast(s, ...by(b, 0, 3, 2), yaw, 1.8, DOOM, 5);
  yield 1.1;
}
/** Does this form end with it? (Only when he fights himself, not as an echo.) */
const dooms = (s: S) => s.real && Math.random() < FATAL;

/** His throne stands there: it rises, stays, and sinks away. */
function throne(s: S, b: Boss, stay: number): THREE.Group {
  const t = buildThrone();
  t.scale.setScalar(b.mesh.scale.x / b.def.scale);
  t.rotation.y = b.yaw;
  s.fade(t, b.x, 0, b.z, stay, 0.7);
  return t;
}
/** Height of the seat: his hips on the cushion. */
const SEAT = 0.95;

/** The throne is there before he is; the one on it rises. */
export function* enterEmperor(s: S, b: Boss): Script {
  setRobe(b.mesh, 0);
  aim(s, b);
  b.track = false;
  throne(s, b, 4.4);
  b.y = SEAT;
  s.pose(b, 'sit', 40);
  s.note(b, 'bell', 98, 2.6);
  yield 1.5;
  s.pose(b, 'command', 7);
  s.say(b, 'thunder', 0.8);
  for (let i = 0; i < 6; i++) {
    const a = b.yaw + (i / 6) * TAU + 0.5;
    bolt(s, b.x + Math.cos(a) * 7.5, b.z + Math.sin(a) * 7.5);
    yield 0.13;
  }
  yield 0.5;
  s.pose(b, 'soar', 12);
  s.say(b, 'whoosh', 0.7);
  const [dx, dz] = fwd(b.yaw, 5.5);
  yield* arc(b, b.x + dx, 0, b.z + dz, 0.55, 1.6);
  s.pose(b, 'land', 24);
  s.say(b, 'stomp', 0.7);
  yield 0.35;
  s.pose(b, 'roar', 8);
  s.note(b, 'bell', 147, 2);
  yield 0.8;
}

/** Hurt, he whirls - and stands there in another robe. */
export function* turnEmperor(s: S, b: Boss): Script {
  s.pose(b, 'crouch', 10);
  s.say(b, 'groan', 0.7);
  yield 0.4;
  s.pose(b, 'answer', 16);
  s.say(b, 'whirr', 0.7);
  for (let i = 0; i < 8; i++) {
    if (i === 4) {
      setRobe(b.mesh, b.phase);
      b.flash = 1;
      s.say(b, 'thunder', 0.6);
      s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, color: VOLT });
    }
    const a = i * 2.4;
    bolt(s, b.x + Math.cos(a) * 4, b.z + Math.sin(a) * 4, 1.4, b.phase > 1 ? NIGHT : VOLT);
    yield 0.09;
  }
  s.pose(b, 'roar', 14);
  s.note(b, 'bell', 73, 2.4);
  yield 1;
}

export const emperor: Record<string, MoveFn> = {
  // A leap; one leg becomes a spear; and he comes down it like lightning down a rod.
  *spear(s, b) {
    const n = 1 + b.phase;
    b.track = false;
    for (let k = 0; k < n; k++) {
      aim(s, b);
      s.pose(b, 'crouch', 16);
      yield k ? 0.16 : 0.26;
      s.pose(b, 'soar', 16);
      s.say(b, 'whoosh', 0.8);
      s.trace(b.x, b.z, 1.8, VOLT, 0.6);
      const back = Math.max(0, 9 - s.dist(b));
      const [ux, uz] = s.inside(b.x - fwd(b.yaw, back)[0], b.z - fwd(b.yaw, back)[1], 2);
      yield* arc(b, ux, 5.6, uz, 0.34, 0.8);
      const [x, z] = s.lead(0.4);
      const yaw = (b.yaw = toward(b.x, b.z, x, z));
      const len = Math.hypot(x - b.x, z - b.z);
      const warn = k ? 0.6 : 0.78;
      s.pose(b, 'spear', 13);
      s.say(b, 'aim', 0.5);
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len + 1, w: 2.6, top: 4, warn, dmg: 24, knock: 10, up: 5, color: VOLT, snd: null });
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 3.6, w: 0, top: 5, warn, dmg: 27, knock: 12, up: 6, color: VOLT, snd: 'thunder', then: () => {
        bolt(s, x, z, 2.6);
        s.wave(x, z, { speed: 12, max: 12 + 3 * b.phase, dmg: 12, color: VOLT });
      } });
      yield* arc(b, b.x, 6.2, b.z, warn - 0.24, 0);
      s.say(b, 'spaan', 0.8);
      s.afterimage(b, 0.4, VOLT);
      const [dx, dz] = fwd(yaw, Math.min(len, 2.7));
      const from = by(b, 0, 1.5, 0);
      yield* arc(b, x - dx, 0.7, z - dz, 0.22, 0);
      strand(s, from, [x, 0.3, z], 0.35, VOLT);
      yield 0.12;
      b.y = 0;
      s.pose(b, 'land', 26);
      yield k < n - 1 ? 0.24 : 0.75;
    }
  },
  // Palms crossed, lightning on his robe: whoever strikes him now is answered, wherever they stand.
  *counter(s, b) {
    b.track = true;
    s.pose(b, 'stance', 9);
    s.note(b, 'bell', 220, 1.6);
    s.say(b, 'zap', 0.5);
    b.guard = 9;
    // (What was already on its way when he took the stance does not count.)
    yield s.real ? 0.55 : 0.4;
    const before = b.struck ?? 0;
    let hit = !s.real;
    const wait = 2.6 + 0.4 * b.phase;
    for (let t = 0; t < wait && !hit; t += 0.05) {
      if (Math.floor(t * 20) % 5 === 0) {
        const [x, , z] = by(b, (Math.random() - 0.5) * 4, 0, (Math.random() - 0.5) * 4);
        s.host.spark(x, 0.2 + Math.random() * 4, z, VOLT, 4, 0.35);
      }
      if (Math.floor(t * 20) % 16 === 0) s.trace(b.x, b.z, 3, VOLT, 0.7);
      yield 0.05;
      hit = (b.struck ?? 0) > before;
    }
    b.track = false;
    if (!hit) {
      // Nobody dared. What he gathered has to go somewhere.
      b.guard = 0;
      s.pose(b, 'roar', 18);
      s.say(b, 'thunder', 0.9);
      s.wave(b.x, b.z, { speed: 12, max: 30, dmg: 13, color: VOLT });
      for (let i = 0; i < 6 + 3 * b.phase; i++) {
        const a = (i * 2.4) % TAU;
        const [px, pz] = i ? [b.x + Math.cos(a) * (3 + i), b.z + Math.sin(a) * (3 + i)] : s.lead(0.5);
        const [x, z] = s.inside(px, pz, 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.9, w: 0, prop: thread, motion: 'rise', warn: 0.9 + i * 0.05, dmg: 17, color: VOLT, snd: i % 3 ? null : 'thunder', then: () => bolt(s, x, z) });
      }
      yield 1.9;
      return;
    }
    // The answer: up, whirling so fast that he is only a blur - and down on whoever did it.
    s.say(b, 'thunder', 1.1);
    s.say(b, 'whirr', 1);
    s.note(b, 'bell', 440, 0.8);
    s.pose(b, 'answer', 24);
    b.flash = 1;
    yield* arc(b, b.x, 3.4, b.z, 0.34, 0);
    const p = s.host.player;
    const strikes = 3 + (b.phase > 1 ? 1 : 0);
    for (let i = 0; i < strikes; i++) {
      const last = i === strikes - 1;
      aim(s, b);
      s.afterimage(b, 0.35, VOLT);
      const go = Math.max(0, s.dist(b) - (last ? 2.8 : 5)) * (last ? 1 : 0.5);
      const [dx, dz] = fwd(b.yaw, go);
      const [x, z] = s.inside(b.x + dx, b.z + dz, 2);
      yield* arc(b, x, last ? 0 : 2.6 + p.y * 0.5, z, 0.24, 0);
      // (It ends a little before you, or it would fill the view.)
      const near = 1.6 / Math.max(1.6, s.dist(b));
      const you: [number, number, number] = [p.x + (b.x - p.x) * near, p.y + 0.7, p.z + (b.z - p.z) * near];
      strand(s, by(b, 0, 2.6, 0), you, last ? 0.26 : 0.16, i % 2 ? 0xffffff : VOLT, 0.35);
      bolt(s, p.x, p.z, last ? 3.4 : 2, VOLT, p.y);
      s.say(b, last ? 'thunder' : 'zap', last ? 0.6 : 0.9);
      if (last) s.trace(p.x, p.z, 3.4, VOLT, 1.4);
      s.smite(last ? 26 : 11, p.x - b.x, p.z - b.z, last ? 14 : 0, last ? 6 : 0);
      yield 0.08;
    }
    b.y = 0;
    b.guard = 0;
    s.pose(b, 'land', 20);
    yield 0.9;
  },
  // Two turns. The first: light, or darkness, gathers in his hand and nothing gets through to him. The second: the fist.
  *fist(s, b) {
    const dark = b.phase === 2 || (b.phase ? Math.random() < 0.5 : false) || (!b.phase && Math.random() < 0.35);
    const color = dark ? NIGHT : VOLT;
    gathers(b, dark);
    b.track = true;
    b.guard = 9;
    s.pose(b, 'gather', 7);
    s.note(b, 'bell', dark ? 82 : 165, 2.4);
    s.say(b, 'aim', dark ? 0.35 : 0.6);
    for (let i = 0; i < 12; i++) {
      const a = Math.random() * TAU;
      const [x, y, z] = by(b, 0.4 + Math.cos(a) * 2.4, 5.4 + Math.sin(a) * 2.4, 0.6);
      s.host.spark(x, y, z, color, 5, 0.3);
      yield 0.09;
    }
    // He has it: a pause in which he only walks, and it hums before his breast.
    s.pose(b, 'carry', 7);
    s.note(b, 'bell', dark ? 110 : 220, 2);
    const steps = 3;
    for (let i = 0; i < steps; i++) {
      const [dx, dz] = fwd(s.face(b), Math.max(-1, Math.min(2.6, s.dist(b) - 7)));
      s.glide(b, b.x + dx, b.z + dz, 0.5);
      s.trace(b.x, b.z, 2.2, color, 0.8);
      s.say(b, 'step', 0.5);
      yield 0.55;
    }
    // The second turn.
    aim(s, b);
    s.pose(b, 'cock', 9);
    s.say(b, 'roar', 0.55);
    s.note(b, 'bell', dark ? 55 : 330, 1.6);
    if (dark) s.pull(b, 0.75, 6.5);
    yield 0.42;
    b.track = false;
    aim(s, b);
    const yaw = b.yaw;
    const [x0, z0] = [b.x, b.z];
    const warn = 0.92;
    const go = Math.max(0, Math.min(9, s.dist(b) - 3.2));
    if (dark) {
      const [dx, dz] = fwd(yaw, go + 2.6);
      const [x, z] = [x0 + dx, z0 + dz];
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 7, w: 0, top: 8, warn, dmg: MIGHTY, knock: 24, up: 11, color, snd: 'boom', then: () => {
        s.fade(orb(5, true), x, 2, z, 0.7);
        s.wave(x, z, { speed: 13, max: 26, dmg: 14, color });
      } });
    } else s.zone({ shape: 'line', x: x0, z: z0, yaw, r: 27, w: 6, top: 8, warn, dmg: MIGHTY, knock: 26, up: 10, color, snd: 'boom', then: () => {
      for (let d = 4; d < 27; d += 4.2) {
        const [dx, dz] = fwd(yaw, d);
        // (Not in your eyes.)
        if (Math.hypot(x0 + dx - s.host.player.x, z0 + dz - s.host.player.z) > 5) s.fade(orb(2.2, false), x0 + dx, 2.4, z0 + dz, 0.35 + d * 0.016);
        s.trace(x0 + dx, z0 + dz, 2.8, color, 1.3);
      }
    } });
    yield warn - 0.18;
    s.pose(b, 'punch', 34);
    s.afterimage(b, 0.5, color);
    const [dx, dz] = fwd(yaw, go);
    s.glide(b, x0 + dx, z0 + dz, 0.16);
    yield 0.18;
    s.say(b, 'thunder', 0.45);
    blast(s, ...by(b, 0, 2.8, 2.4), yaw, 2.6, color, 6);
    b.guard = 0;
    // (Everything went into it: now is your time.)
    yield 2;
  },
  // Right palm, left palm, one step each; the last with both.
  *palms(s, b) {
    const n = 3 + b.phase;
    const doom = dooms(s);
    gathers(b, false);
    for (let k = 0; k < n; k++) {
      const r = k % 2 === 0;
      b.track = false;
      aim(s, b);
      s.pose(b, r ? 'drawR' : 'drawL', k ? 22 : 14);
      const go = Math.min(6.5, Math.max(0, s.dist(b) - 3.2));
      const [dx, dz] = fwd(b.yaw, go);
      const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
      const warn = k ? 0.42 : 0.7;
      s.zone({ shape: 'line', x, z, yaw: b.yaw, r: 6.2, w: 3.6, top: 5, warn, dmg: 16, knock: 5, up: 2, color: VOLT, snd: null });
      if (go > 0.4) {
        s.glide(b, x, z, warn * 0.7);
        if (go > 2) s.afterimage(b, 0.35, 0x6a50c0);
      }
      yield warn - 0.07;
      s.pose(b, r ? 'palmR' : 'palmL', 34);
      s.say(b, 'swish', 0.75 + 0.07 * k);
      yield 0.07;
      blast(s, ...by(b, 0, 3, 2), b.yaw, 0.9, VOLT, 3);
      yield 0.07;
    }
    if (doom) return yield* fatal(s, b);
    aim(s, b);
    s.pose(b, 'crouch', 18);
    s.zone({ shape: 'fan', x: b.x, z: b.z, yaw: b.yaw, r: 8, w: 1.7, top: 6, warn: 0.62, dmg: 25, knock: 12, up: 5, color: VOLT, snd: 'thunder' });
    yield 0.55;
    s.pose(b, 'toss', 34);
    yield 0.07;
    blast(s, ...by(b, 0, 2.8, 2), b.yaw, 1.7, VOLT, 5);
    yield 0.9;
  },
  // Eight steps round you, a palm from every side - and then from all of them at once.
  *gates(s, b) {
    const n = 4 + 2 * b.phase;
    const doom = dooms(s);
    gathers(b, true);
    b.track = false;
    const a0 = Math.random() * TAU;
    let [cx, cz] = s.lead(0);
    s.pose(b, 'stance', 12);
    s.note(b, 'bell', 196, 1.2);
    yield 0.3;
    for (let k = 0; k < n; k++) {
      [cx, cz] = s.lead(0.2);
      const a = a0 + k * (TAU / 8) * 3;
      const [x, z] = s.inside(cx + Math.cos(a) * 6, cz + Math.sin(a) * 6, 1.5);
      s.afterimage(b, 0.55, NIGHT);
      s.pose(b, k % 2 ? 'drawL' : 'drawR', 24);
      s.glide(b, x, z, 0.13);
      s.say(b, 'whoosh', 1.1);
      yield 0.15;
      const yaw = (b.yaw = toward(x, z, cx, cz));
      const warn = k ? 0.4 : 0.6;
      s.zone({ shape: 'line', x, z, yaw, r: 11, w: 2.4, top: 5, warn, dmg: 16, knock: 5, up: 2, color: NIGHT, snd: null });
      yield warn - 0.05;
      s.pose(b, k % 2 ? 'palmL' : 'palmR', 34);
      s.say(b, 'swish', 0.8);
      blast(s, ...by(b, 0, 3, 2), yaw, 0.9, NIGHT, 4);
      yield 0.12;
    }
    if (doom) return yield* fatal(s, b);
    // All eight.
    [cx, cz] = s.lead(0.2);
    s.note(b, 'bell', 98, 1.6);
    for (let i = 0; i < 8; i++) {
      const a = a0 + (i / 8) * TAU;
      const [x, z] = [cx + Math.cos(a) * 9, cz + Math.sin(a) * 9];
      s.zone({ shape: 'line', x, z, yaw: toward(x, z, cx, cz), r: 9, w: 1.7, top: 5, warn: 0.95, dmg: 23, knock: 9, up: 5, color: NIGHT, snd: i ? null : 'thunder', then: () => strand(s, [x, 2, z], [cx, 0.6, cz], 0.35, NIGHT) });
    }
    s.pose(b, 'roar', 10);
    yield 1.7;
  },
  // High over you, a ball of black lightning in his hand; then the hand comes down.
  *blackbolt(s, b) {
    const n = b.phase > 1 ? 2 : 1;
    const doom = dooms(s);
    gathers(b, true);
    b.track = false;
    for (let k = 0; k < n; k++) {
      const last = k === n - 1;
      const kill = doom && last;
      aim(s, b);
      s.pose(b, 'crouch', 16);
      yield 0.24;
      s.say(b, 'whoosh', 0.6);
      s.pose(b, 'hang', 12);
      const [hx, hz] = s.lead(0.3);
      const [fx, fz] = fwd(b.yaw, 6);
      const [ux, uz] = s.inside(hx - fx, hz - fz, 2);
      yield* arc(b, ux, 9.5, uz, 0.5, 1.5);
      if (kill) {
        s.pose(b, 'hang', 12);
        s.note(b, 'bell', 65, 2.6);
        s.note(b, 'bell', 98, 2.2);
      }
      const warn = kill ? 1.25 : 0.8;
      const [x, z] = s.lead(0.35);
      const r = kill ? 4.6 : 5.6;
      const color = kill ? DOOM : NIGHT;
      s.zone({ shape: 'circle', x, z, yaw: 0, r, w: 0, top: kill ? 7 : SKY, warn, dmg: kill ? DEADLY : 28, knock: 12, up: 7, color, snd: 'thunder', then: () => {
        s.fade(orb(r * 0.7, true), x, 1, z, 0.55);
        for (let i = 0; i < 5; i++) bolt(s, x + Math.cos(i * 1.26) * r * 0.7, z + Math.sin(i * 1.26) * r * 0.7, 1.2, color);
        s.wave(x, z, { speed: 12, max: 20, dmg: 13, color });
      } });
      yield* arc(b, ux, 10, uz, warn - 0.26, 0);
      b.yaw = toward(b.x, b.z, x, z);
      s.pose(b, 'dive', 26);
      s.afterimage(b, 0.4, color);
      const [dx, dz] = fwd(b.yaw, 2.4);
      yield* arc(b, x - dx, 0, z - dz, 0.26, 0);
      s.pose(b, 'land', 30);
      yield last ? 0.9 : 0.35;
    }
  },
  // Sleeves out, he turns and turns, and follows you; the last turn throws the edge of it off.
  *sleeves(s, b) {
    b.track = false;
    s.pose(b, 'sweepU', 12);
    s.say(b, 'whoosh', 0.55);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 5.4, w: 0, top: 5, warn: 0.68, dmg: 17, knock: 5, color: VOLT, snd: null });
    yield 0.6;
    s.pose(b, 'spin', 20);
    const n = 5 + 2 * b.phase;
    for (let k = 0; k < n; k++) {
      s.say(b, 'swish', 0.55 + 0.04 * k);
      wideSweep(s, b, 1.6 + (k % 3) * 1.1, 5.2, k % 2 ? 1 : -1, b.phase > 1 ? NIGHT : 0xe8c060);
      const [dx, dz] = fwd(s.face(b), Math.min(3.2, Math.max(0, s.dist(b) - 1.5)));
      const [x, z] = s.inside(b.x + dx, b.z + dz, 2);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 5.2, w: 0, top: 5, warn: 0.36, dmg: 15, knock: 5, up: 2, color: VOLT, snd: null });
      s.glide(b, x, z, 0.32);
      yield 0.33;
    }
    aim(s, b);
    s.pose(b, 'toss', 24);
    s.say(b, 'spaan', 0.6);
    for (const q of b.phase ? [-0.5, -0.25, 0, 0.25, 0.5] : [-0.3, 0, 0.3]) {
      const [x, y, z] = by(b, 0, 2.2, 1);
      const g = new THREE.Group().add(crescent(1.7, -1.3, 1.3, 0xffd860).translateZ(1.2), crescent(1.55, 1.2, -1.2, 0xffffff).translateZ(1.2));
      s.shot({ x, y, z, aim: true, off: q, speed: 23, dmg: 17, r: 0.7, life: 2, color: VOLT, mesh: g });
    }
    yield 1;
  },
  // The beads of his crown, thrown by the handful: curtains with gaps in them, and strings that rain.
  *beads(s, b) {
    const n = 3 + b.phase;
    for (let k = 0; k < n; k++) {
      b.track = true;
      s.pose(b, 'drawR', k ? 18 : 11);
      yield k ? 0.26 : 0.5;
      b.track = false;
      aim(s, b);
      s.pose(b, 'toss', 28);
      s.say(b, 'swish', 1);
      s.note(b, 'bell', 523 + 60 * k, 0.6);
      const w = 11 + 2 * b.phase;
      const gap = Math.floor(Math.random() * w);
      for (let i = 0; i < w; i++) {
        if (k % 2 && Math.abs(i - gap) < 2) continue;
        const q = (i - (w - 1) / 2) * 0.12;
        const [x, y, z] = by(b, q * 5, 4.2, 1.4);
        s.shot({ x, y, z, aim: true, off: q, speed: 20 + 2 * b.phase, dmg: 14, r: 0.34, life: 2.2, delay: (k % 2 ? 0.02 : 0.05) * Math.abs(i - (w - 1) / 2), color: 0x9ff0d0, mesh: bead(i) });
      }
      yield 0.3;
    }
    // Strings let down from the sky.
    s.pose(b, 'call', 12);
    const [lx, lz] = s.lead(0.5);
    for (let i = 0; i < 7 + 3 * b.phase; i++) {
      const a = i * 2.4;
      const [x, z] = s.inside(lx + Math.cos(a) * i * 0.95, lz + Math.sin(a) * i * 0.95, 1);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.5, w: 0, warn: 0.95 + i * 0.05, dmg: 17, color: 0x5fe0b0, motion: 'fall', snd: i % 3 ? null : 'stamp', prop: () => {
        const g = new THREE.Group();
        for (let q = 0; q < 6; q++) {
          const m = bead(q + i);
          m.position.y = 0.7 + q * 1.05;
          m.rotation.x = Math.PI / 2;
          m.scale.setScalar(1.7);
          g.add(m);
        }
        return g;
      } });
    }
    yield 1.9;
  },
  // A thunder fret written on the ground round you, stroke by stroke, inward.
  *fret(s, b) {
    b.track = false;
    for (let k = 0; k < 1 + (b.phase > 1 ? 1 : 0); k++) {
      aim(s, b);
      s.pose(b, 'call', 10);
      s.note(b, 'bell', k ? 262 : 196, 2);
      const [cx, cz] = s.lead(0.3);
      const t0 = Math.random() * TAU;
      const [c, n] = [Math.cos(t0), Math.sin(t0)];
      // Corners of a square spiral, 3.6 m from arm to arm.
      const at: Array<[number, number]> = [];
      let [x, z] = [9, 9];
      let [dx, dz, side] = [-1, 0, 18];
      for (let leg = 0; side > 1; leg++) {
        for (let d = 0; d < side; d += 2.2) at.push([x + dx * d, z + dz * d]);
        x += dx * side;
        z += dz * side;
        [dx, dz] = [-dz, dx];
        if (leg && leg % 2 === 0) side -= 3.6;
      }
      at.push([0, 0]);
      at.forEach(([u, v], i) => {
        const [qx, qz] = [cx + u * c - v * n, cz + u * n + v * c];
        if (Math.hypot(qx, qz) > s.host.round()) return;
        s.zone({ shape: 'circle', x: qx, z: qz, yaw: 0, r: 1.4, w: 0, prop: thread, motion: 'rise', warn: 0.85 + i * 0.035, dmg: 19, knock: 5, up: 3, color: VOLT, snd: i % 5 ? null : 'thunder', then: () => bolt(s, qx, qz, 1.3) });
      });
      yield 0.8;
      s.pose(b, 'roar', 16);
      yield at.length * 0.035 + 0.5;
    }
    yield 0.6;
  },
  // He sits down to judge: his seals come down on you, and at last the great one.
  *mandate(s, b) {
    b.track = false;
    const [tx, tz] = s.inside(b.x * 0.4, b.z * 0.4, 6);
    s.pose(b, 'soar', 14);
    s.say(b, 'whoosh', 0.6);
    yield* arc(b, tx, SEAT, tz, 0.55, 3);
    aim(s, b);
    throne(s, b, 8.6 / s.pace(b));
    s.pose(b, 'sit', 20);
    s.say(b, 'boom', 0.55);
    s.wave(b.x, b.z, { speed: 11, max: 14, dmg: 12, color: VOLT });
    s.note(b, 'bell', 65, 3);
    yield 0.8;
    for (let k = 0; k < 4; k++) {
      s.pose(b, 'command', 14);
      s.note(b, 'bell', 131 + 33 * k, 1);
      const [lx, lz] = s.lead(0.5);
      for (let i = 0; i < 6; i++) {
        const a = (i / 5) * TAU + k;
        const [x, z] = s.inside(lx + (i ? Math.cos(a) * 7 : 0), lz + (i ? Math.sin(a) * 7 : 0), 2);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.7, w: 0, warn: 0.9 + i * 0.06, dmg: 22, knock: 8, color: VOLT, prop: seal(3.4), motion: 'fall', snd: i % 2 ? null : 'stamp', then: () => s.trace(x, z, 2.7, VOLT, 0.8) });
      }
      // Between the seals a judgement in a straight line.
      const yaw = s.face(b);
      for (const q of [-0.5, 0.5]) s.zone({ shape: 'line', x: b.x, z: b.z, yaw: yaw + q * (k % 2 ? 1 : 0.55), r: 30, w: 2.2, top: SKY, warn: 1.25, dmg: 18, color: NIGHT, snd: null, then: () => {
        const [dx, dz] = fwd(yaw + q * (k % 2 ? 1 : 0.55), 28);
        strand(s, by(b, 0, 3, 0), [b.x + dx, 1, b.z + dz], 0.5, NIGHT);
      } });
      yield 0.7;
      s.pose(b, 'sit', 12);
      yield 0.5;
    }
    s.pose(b, 'command', 12);
    s.say(b, 'roar', 0.5);
    s.note(b, 'bell', 65, 3);
    const [x, z] = s.lead(0.4);
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 8.5, w: 0, warn: 1.7, dmg: 38, knock: 16, up: 8, color: DOOM, prop: seal(11), motion: 'fall', snd: 'boom', then: () => {
      s.wave(x, z, { speed: 13, max: 30, dmg: 14, color: VOLT });
      for (let i = 0; i < 6; i++) bolt(s, x + Math.cos(i * 1.05) * 8, z + Math.sin(i * 1.05) * 8, 1.6);
    } });
    yield 2;
    s.pose(b, 'soar', 14);
    const [dx, dz] = fwd(b.yaw, 5);
    yield* arc(b, b.x + dx, 0, b.z + dz, 0.45, 1.2);
    s.pose(b, 'land', 24);
    yield 0.6;
  },
};
