/**
 * The bosses' techniques: small scripts that pose the body, mark the ground
 * and wait (`yield seconds`). Eight per boss; which one comes next is chosen
 * from the situation (bossDefs.ts).
 */
import * as THREE from 'three';
import { BOOST, isRandomBoss, SKY, type BossId, type NamedBoss } from './bossDefs';
import { bossGenome } from './bossGenome';
import { gunner } from './bossGunnerMoves';
import { elder } from './bossElderMoves';
import { shade } from './bossShadeMoves';
import { emperor } from './bossEmperorMoves';
import { griffin } from './bossGriffinMoves';
import { sage } from './bossSageMoves';
import { randomMoves } from './bossRandomMoves';
import { LOB_R } from './bossSystem';
import type { Boss, BossSystem, Script } from './bossSystem';
import { starGeometry, swordGeometry } from './bossModels';

type S = BossSystem;
export type MoveFn = (s: S, b: Boss) => Script;

const TAU = Math.PI * 2;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const glow = (color: number, r: number) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.6, 12, 8), m(0xffffff)), new THREE.Mesh(new THREE.SphereGeometry(r, 14, 10), m(color, { opacity: 0.5, depthWrite: false })));
  return g;
};
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];

// --- 七つ星の聖者 ------------------------------------------------------------------

const star = () => new THREE.Group().add(new THREE.Mesh(starGeometry(0.42), m(0xfff0b0)), new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 8), m(0xffe080, { opacity: 0.22, depthWrite: false })));
const fallingSword = () => {
  const g = new THREE.Group();
  for (const { geo, color } of swordGeometry(3)) g.add(new THREE.Mesh(geo.scale(1.25, 1.25, 1.25).translate(0, 4.2, 0), m(color)));
  g.rotation.y = Math.random() * TAU;
  return g;
};

const saint: Record<string, MoveFn> = {
  // Seven stars rise from the hand and fly at you one after another.
  *stars(s, b) {
    s.pose(b, 'raise');
    yield 0.35;
    for (let i = 0; i < 7; i++) {
      const a = b.yaw + Math.PI / 2 + ((i - 3) / 3) * 1.25;
      s.shot({ x: b.x - Math.cos(b.yaw) * Math.cos(a - b.yaw) * 3.6, y: 6.6 + Math.sin(((i + 0.5) / 7) * Math.PI) * 1.8, z: b.z + Math.sin(b.yaw) * Math.cos(a - b.yaw) * 3.6, aim: true, speed: 17, dmg: 14, r: 0.35, life: 5, mesh: star(), delay: 1.0 + i * 0.32, color: 0xfff0b0, spin: 6 });
      s.note(b, 'bell', 330 * Math.pow(2, [0, 2, 4, 7, 9, 12, 14][i] / 12), 0.9);
      yield 0.09;
    }
    yield 0.4;
    s.pose(b, 'aim');
    yield 2.2;
  },
  // The sword sweeps all the way across (and back again, once angered).
  *sweep(s, b) {
    for (let n = 0; n <= Math.min(1, b.phase); n++) {
      s.pose(b, 'wind', 6);
      b.track = false;
      const yaw = s.face(b);
      b.yaw = yaw;
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 11, w: 2.9, top: 5, warn: 1.1 - n * 0.2, dmg: 28, knock: 11, snd: 'spaan' });
      s.say(b, 'aim', 0.6);
      yield 1.0 - n * 0.2;
      s.pose(b, 'cut', 16);
      yield 0.5;
    }
  },
  // A long thrust along a line, sliding after it.
  *thrust(s, b) {
    s.pose(b, 'draw', 6);
    yield 0.45;
    const yaw = s.face(b);
    b.track = false;
    b.yaw = yaw;
    s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: 25, w: 2.6, top: 4, warn: 0.8, dmg: 30, knock: 12, snd: 'spaan' });
    yield 0.75;
    s.pose(b, 'lunge', 18);
    const [dx, dz] = fwd(yaw, 9);
    yield s.glide(b, b.x + dx, b.z + dz, 0.28);
    yield 0.6;
  },
  // Swords fall: on you, ahead of you and around you.
  *rain(s, b) {
    s.pose(b, 'raise');
    s.note(b, 'bell', 220, 1.6);
    yield 0.4;
    for (let i = 0; i < 9 + b.phase * 3; i++) {
      const [x, z] = i % 3 === 0 ? s.lead(0.9) : s.inside(s.host.player.x + (Math.random() - 0.5) * 13, s.host.player.z + (Math.random() - 0.5) * 13, 1);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.7, w: 0, warn: 1.0, dmg: 20, prop: fallingSword, motion: 'fall', snd: 'snipe' });
      yield 0.2;
    }
    yield 0.7;
  },
  // Its eyes open wide: two slow beams close in from both sides. Anything solid is cover.
  *gaze(s, b) {
    s.pose(b, 'stare');
    s.note(b, 'bell', 165, 2.4);
    b.track = false;
    const yaw = s.face(b);
    b.yaw = yaw;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const both = b.phase > 0;
    s.beam(b, { yaw: yaw - dir * 1.15, turn: dir * 0.75, warn: 1.1, dur: 2.7, len: 60, w: 0.7, y: 6.5, dmg: 22, color: 0xfff2c0 });
    if (both) s.beam(b, { yaw: yaw + dir * 1.5, turn: -dir * 0.38, warn: 1.1, dur: 2.7, len: 60, w: 0.5, y: 6.5, dmg: 18, color: 0xffd890 });
    yield 1.1;
    s.say(b, 'hum', 0.5);
    yield 2.8;
  },
  // Gone behind its veil - and out again close behind you.
  *veil(s, b) {
    s.pose(b, 'raise');
    s.say(b, 'whoosh', 0.6);
    for (let i = 0; i < 8; i++) {
      b.ghost = 1 - (i + 1) / 8;
      yield 0.05;
    }
    yield 0.35;
    const p = s.host.player;
    const [x, z] = s.inside(p.x + Math.sin(p.yaw) * 7, p.z + Math.cos(p.yaw) * 7, b.def.margin);
    b.x = x;
    b.z = z;
    b.yaw = s.face(b);
    s.note(b, 'bell', 440, 0.8);
    for (let i = 0; i < 6; i++) {
      b.ghost = (i + 1) / 6;
      yield 0.05;
    }
    yield* saint.sweep(s, b);
  },
  // Rings of stars, each turned a little from the last.
  *starfall(s, b) {
    s.pose(b, 'raise');
    yield 0.5;
    for (let k = 0; k < 3; k++) {
      s.note(b, 'bell', [262, 330, 392][k], 1);
      for (let i = 0; i < 14; i++) s.shot({ x: b.x, y: 1.2, z: b.z, yaw: b.yaw + ((i + k * 0.5) / 14) * TAU, speed: 9, dmg: 14, r: 0.35, life: 6, mesh: star(), color: 0xfff0b0, spin: 5, delay: 0.25 });
      yield 0.75;
    }
    yield 0.4;
  },
  // A cross of light on the ground, then the same cross turned.
  *judgement(s, b) {
    s.pose(b, 'roar');
    const [x, z] = [0, 0];
    yield s.glide(b, x, z, 0.8, 2.5);
    s.wave(b.x, b.z, { speed: 10, dmg: 16 });
    const base = s.face(b);
    for (let k = 0; k < 3; k++) {
      s.note(b, 'bell', [196, 247, 294][k], 1.6);
      for (let i = 0; i < 4 + (k === 2 ? 4 : 0); i++) s.zone({ shape: 'line', x: b.x, z: b.z, yaw: base + (k % 2 ? Math.PI / 4 : 0) + (i * TAU) / (k === 2 ? 8 : 4), r: 44, w: k === 2 ? 2.4 : 3.6, top: SKY, warn: 1.05, dmg: 26, snd: i ? null : 'thunder' });
      yield 1.15;
    }
    yield 0.6;
  },
};

// --- 白骨の回遊者 ------------------------------------------------------------------

const spike = (h: number, r = 0.16) => () => {
  const g = new THREE.Group();
  for (let i = 0; i < 4; i++) {
    const k = i ? 0.55 + Math.random() * 0.35 : 1;
    const c = new THREE.Mesh(new THREE.ConeGeometry(r * (i ? 0.8 : 1.2), h * k, 6).translate(0, (h * k) / 2, 0), m([0xf0e6cc, 0xd8c8a4, 0xe6dabc, 0xc8b68e][i]));
    c.position.set(i ? Math.cos(i * 2.1) * 0.5 : 0, 0, i ? Math.sin(i * 2.1) * 0.5 : 0);
    c.rotation.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4);
    g.add(c);
  }
  return g;
};
const rib = () => new THREE.Group().add(new THREE.Mesh(new THREE.TorusGeometry(0.75, 0.07, 6, 14, 2).rotateZ(0.6).rotateX(Math.PI / 2).translate(0, 0, 0.6), m(0xf4ead0)));
const fishBones = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8).scale(0.7, 0.9, 1.4).translate(0, 0, -0.35), m(0xf4ead0)));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.9).translate(0, 0, 0.15), m(0xe0d2ac)));
  for (let i = 0; i < 5; i++) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.36 - i * 0.05, 0.03).translate(0, 0, i * 0.13), m(0xf4ead0)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 10, 8), m(0x4ab8ff, { opacity: 0.2, depthWrite: false })));
  return g;
};

const drifter: Record<string, MoveFn> = {
  // It turns its nose at you, draws back, and swims straight through.
  *charge(s, b) {
    for (let n = 0; n <= b.phase; n++) {
      s.pose(b, 'coil', 6);
      s.note(b, 'whale', 220, 0.9);
      yield 0.5;
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      const r = s.host.round() - b.def.margin;
      // To the far side of the ring along this line.
      const [dx, dz] = fwd(yaw, 1);
      const pr = b.x * dx + b.z * dz;
      const len = Math.max(8, Math.min(34, -pr + Math.sqrt(Math.max(0, pr * pr - (b.x * b.x + b.z * b.z - r * r)))));
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len + 7, w: 4.4, warn: 0.75, dmg: 0, snd: null });
      yield 0.72;
      s.pose(b, 'dive', 12);
      s.say(b, 'whoosh', 0.5);
      yield s.glide(b, b.x + dx * len, b.z + dz * len, len / 24, 0, 30);
      b.track = true;
      yield 0.35;
    }
    yield 0.3;
  },
  // Out of an invisible sea and down on top of you.
  *breach(s, b) {
    s.pose(b, 'up', 6);
    s.note(b, 'whale', 294, 0.8);
    yield 0.55;
    const [x, z] = s.lead(0.6);
    b.track = false;
    b.yaw = s.face(b);
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 6, w: 0, top: 6, warn: 1.15, dmg: 32, knock: 13, up: 6, snd: 'stomp', then: () => s.wave(x, z, { speed: 10, dmg: 16, color: 0x7ad0ff }) });
    const T = 1.15;
    s.glide(b, x, z, T, 9);
    yield 0.6;
    s.pose(b, 'dive', 8);
    yield 1.0;
  },
  // Three calls, three rings running over the ground. Jump.
  *sonar(s, b) {
    s.pose(b, 'call', 6);
    yield 0.6;
    for (let i = 0; i < 3 + (b.phase > 1 ? 1 : 0); i++) {
      s.note(b, 'whale', 330 - i * 40, 0.6);
      s.wave(b.x, b.z, { speed: 9 + b.phase, max: 32, dmg: 16, color: 0x7ad0ff });
      yield 0.85;
    }
    yield 0.3;
  },
  // It shakes itself and its ribs fly out in a fan.
  *ribs(s, b) {
    s.pose(b, 'shake', 9);
    s.say(b, 'skitter', 0.6);
    yield 0.6;
    for (let k = 0; k < 2 + (b.phase > 1 ? 1 : 0); k++) {
      const yaw = s.face(b);
      for (let i = 0; i < 9; i++) s.shot({ x: b.x, y: 1.3, z: b.z, yaw: yaw + (i - 4 + (k % 2) * 0.5) * 0.17, speed: 15, dmg: 16, r: 0.38, life: 4, mesh: rib(), color: 0xf4ead0, delay: 0.35 });
      s.say(b, 'swish', 0.8);
      yield 0.75;
    }
    yield 0.3;
  },
  // A turn on the spot: the tail clears everything around it.
  *tail(s, b) {
    b.track = false;
    s.pose(b, 'curl', 7);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 9.5, w: 0, top: 3.6, warn: 1.05, dmg: 26, knock: 15, up: 5, snd: 'spaan' });
    yield 0.9;
    s.pose(b, 'whip', 12);
    const y0 = b.yaw;
    for (let i = 0; i < 14; i++) {
      b.yaw = y0 + ((i + 1) / 14) * TAU;
      yield 0.03;
    }
    b.yaw = y0;
    yield 0.4;
  },
  // Bones burst out of the ground in a row that runs toward you.
  *boneyard(s, b) {
    s.pose(b, 'coil', 6);
    s.say(b, 'groan', 0.5);
    yield 0.4;
    const lines = 1 + b.phase;
    const yaw = s.face(b);
    for (let i = 1; i <= 9; i++) {
      for (let l = 0; l < lines; l++) {
        const [dx, dz] = fwd(yaw + (l - (lines - 1) / 2) * 0.42, 3 + i * 2.7);
        const [x, z] = [b.x + dx, b.z + dz];
        if (Math.hypot(x, z) < s.host.round() - 1) s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.75, w: 0, warn: 0.8, dmg: 22, up: 6, prop: spike(2.4), motion: 'rise', snd: l ? null : 'step' });
      }
      yield 0.13;
    }
    for (let i = 0; i < 4; i++) {
      const [x, z] = s.lead(0.5);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.1, w: 0, warn: 0.8, dmg: 22, up: 6, prop: spike(2.8), motion: 'rise', snd: 'step' });
      yield 0.45;
    }
    yield 0.5;
  },
  // It circles faster and faster in the middle; the floor drains toward it; then its jaws close.
  *whirl(s, b) {
    yield s.glide(b, 0, 0, 0.9, 1.5);
    b.track = false;
    s.pose(b, 'curl', 5);
    s.note(b, 'whale', 147, 2.8);
    s.pull(b, 3, 4.3);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 7.5, w: 0, top: 6, warn: 3.1, dmg: 38, knock: 14, up: 7, snd: 'stomp' });
    for (let i = 0; i < 50; i++) {
      b.yaw += 0.09 + i * 0.006;
      const a = Math.random() * TAU;
      const r = 6 + Math.random() * 14;
      s.host.spark(b.x + Math.cos(a) * r, 0.3, b.z + Math.sin(a) * r, 0x9adcff, 3, 0.4);
      yield 0.06;
    }
    s.pose(b, 'roar', 14);
    yield 0.8;
  },
  // A shoal of small dead fish that will not let you go.
  *shoal(s, b) {
    s.pose(b, 'call', 6);
    s.note(b, 'whale', 392, 0.8);
    for (let i = 0; i < 6 + b.phase; i++) {
      const a = b.yaw + (i / (6 + b.phase)) * TAU;
      s.shot({ x: b.x + Math.cos(a) * 2.6, y: 1.5, z: b.z + Math.sin(a) * 2.6, yaw: a, speed: 6.8, dmg: 13, r: 0.32, life: 5.5, home: 1.5, mesh: fishBones(), color: 0x9adcff, delay: 0.5 + i * 0.12, weave: [0.35, 6] });
      yield 0.1;
    }
    yield 1.0;
  },
};

// --- 閉園後の道化 ------------------------------------------------------------------

const HUES = [0x7fcfb8, 0x5b3a86, 0xe0605a, 0xf0c84a, 0x28305a];
const ball = () => {
  const c = HUES[Math.floor(Math.random() * 4)];
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.55, 16, 12).translate(0, 0.55, 0), m(c)), new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.07, 6, 20).rotateX(Math.PI / 2).translate(0, 0.55, 0), m(0xf1e8d6)));
  return g;
};
const jackBox = () => {
  const g = new THREE.Group();
  const c = HUES[Math.floor(Math.random() * 3)];
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1, 0.9, 1).translate(0, 0.45, 0), m(c)));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.1, 1.06).translate(0, 0.9, 0), m(0xf0c84a)));
  for (let i = 0; i < 5; i++) g.add(new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.035, 5, 14).rotateX(Math.PI / 2).translate(0, 1.1 + i * 0.17, 0), m(0xb8b8c0)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.34, 14, 10).translate(0, 2.15, 0), m(0xf8f4ea)));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.55, 12).translate(0, 2.65, 0), m(0x5b3a86)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 6).translate(0, 2.15, -0.34), m(0xe0605a)));
  g.rotation.y = Math.random() * TAU;
  return g;
};
const card = (i: number) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.03, 0.9), m(0xf8f4ea)), new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.05, 0.3).rotateY(Math.PI / 4), m(i % 2 ? 0xe0605a : 0x28305a)));
  return g;
};
const balloon = () => {
  const c = HUES[Math.floor(Math.random() * 4)];
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.62, 18, 14).scale(1, 1.18, 1), m(c, { opacity: 0.9 })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 6).translate(-0.24, 0.3, -0.42), m(0xffffff, { opacity: 0.7 })));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.0, 4).translate(0, -1.2, 0), m(0xe8e0d0)));
  return g;
};
/** A few bars of a tune that has gone slightly wrong. */
const tune = (s: S, b: Boss, i: number) => s.note(b, 'toy', 262 * Math.pow(2, [0, 4, 7, 4, 9, 7, 6, 3][i % 8] / 12), 0.22);

const clown: Record<string, MoveFn> = {
  // Juggled bombs come down one after another where you are heading.
  *juggle(s, b) {
    s.pose(b, 'toss', 8);
    yield 0.4;
    for (let i = 0; i < 6 + b.phase * 2; i++) {
      tune(s, b, i);
      const [x, z] = i % 2 ? s.lead(1.0) : s.inside(s.host.player.x + (Math.random() - 0.5) * 7, s.host.player.z + (Math.random() - 0.5) * 7, 1);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.7, w: 0, warn: 1.1, dmg: 22, knock: 9, prop: ball, motion: 'fall' });
      s.pose(b, i % 2 ? 'toss' : 'deal', 12);
      yield 0.3;
    }
    yield 0.7;
  },
  // Three great hops, each landing on your spot and shaking the floor.
  *bounce(s, b) {
    for (let i = 0; i < 2 + Math.min(2, b.phase + 1) - 1; i++) {
      s.pose(b, 'crouch', 10);
      yield 0.4;
      const [x, z] = s.lead(0.45);
      b.track = false;
      b.yaw = s.face(b);
      s.pose(b, 'fly', 10);
      s.note(b, 'toy', 392, 0.3);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 4.8, w: 0, top: 5, warn: 0.95, dmg: 26, knock: 11, up: 5, snd: 'stomp', then: () => s.wave(x, z, { speed: 9.5, max: 18, dmg: 14 }) });
      s.glide(b, x, z, 0.95, 6);
      yield 1.0;
      b.track = true;
    }
    s.pose(b, 'crouch', 10);
    yield 0.6;
  },
  // Out comes the enormous mallet.
  *hammer(s, b) {
    for (let n = 0; n <= Math.min(1, b.phase); n++) {
      s.pose(b, 'lift', 7);
      s.note(b, 'toy', 196, 0.5);
      yield 0.35;
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      const [dx, dz] = fwd(yaw, 6);
      const [x, z] = [b.x + dx, b.z + dz];
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 5.3, w: 0, top: 6, warn: 0.95, dmg: 34, knock: 13, up: 6, snd: 'stomp', then: () => s.wave(x, z, { speed: 10, max: 22, dmg: 14 }) });
      yield 0.83;
      s.pose(b, 'smash', 20);
      yield 0.75;
      b.track = true;
    }
    yield 0.4;
  },
  // Cards dealt in a turning spiral.
  *cards(s, b) {
    s.pose(b, 'deal', 8);
    b.track = false;
    yield 0.45;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const arms = 3 + (b.phase > 1 ? 1 : 0);
    for (let i = 0; i < 26; i++) {
      for (let a = 0; a < arms; a++) s.shot({ x: b.x, y: 1.15, z: b.z, yaw: b.yaw + dir * i * 0.17 + (a / arms) * TAU, speed: 10.5, dmg: 13, r: 0.3, life: 5, mesh: card(i), color: 0xf8f4ea });
      if (i % 3 === 0) tune(s, b, i / 3);
      yield 0.12;
    }
    yield 0.3;
  },
  // Boxes pop open around you.
  *boxes(s, b) {
    s.pose(b, 'bow', 7);
    yield 0.4;
    for (let k = 0; k < 3 + b.phase; k++) {
      const p = s.host.player;
      const a0 = Math.random() * TAU;
      const [cx, cz] = s.lead(0.35);
      s.zone({ shape: 'circle', x: cx, z: cz, yaw: 0, r: 2.2, w: 0, warn: 0.95, dmg: 20, up: 6, prop: jackBox, motion: 'rise', snd: 'hiss' });
      for (let i = 0; i < 4; i++) {
        const [x, z] = s.inside(p.x + Math.cos(a0 + (i / 4) * TAU) * 5, p.z + Math.sin(a0 + (i / 4) * TAU) * 5, 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.9, w: 0, warn: 1.1, dmg: 20, up: 6, prop: jackBox, motion: 'rise', snd: null });
      }
      s.note(b, 'toy', 262 + k * 60, 0.25);
      yield 0.8;
    }
    yield 0.6;
  },
  // Up on its ball, rolling back and forth across the ring.
  *roll(s, b) {
    s.pose(b, 'ride', 6);
    s.note(b, 'toy', 330, 0.6);
    yield 0.8;
    for (let n = 0; n < 2 + b.phase; n++) {
      b.track = true;
      yield 0.35;
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      const len = Math.min(30, s.dist(b) + 9);
      const [dx, dz] = fwd(yaw, len);
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len, w: 4.4, warn: 0.7, dmg: 0, snd: null });
      yield 0.68;
      s.say(b, 'whirr', 0.6);
      yield s.glide(b, b.x + dx, b.z + dz, len / 19, 0, 26);
    }
    yield 0.4;
  },
  // Balloons drift after you and burst.
  *balloons(s, b) {
    s.pose(b, 'point', 7);
    for (let i = 0; i < 6 + b.phase * 2; i++) {
      const a = (i / (6 + b.phase * 2)) * TAU;
      s.shot({ x: b.x + Math.cos(a) * 1.8, y: 2.6, z: b.z + Math.sin(a) * 1.8, yaw: a, speed: 4.4, dmg: 22, r: 0.6, life: 6 + Math.random() * 2, home: 1.1, burst: 2.8, mesh: balloon(), color: HUES[i % 4], delay: 0.4 + i * 0.15, weave: [0.3, 2.2] });
      tune(s, b, i);
      yield 0.18;
    }
    yield 0.8;
  },
  // The lights find you. Keep running until they go out.
  *spotlight(s, b) {
    s.pose(b, 'point', 7);
    s.say(b, 'aim', 0.5);
    const p = s.host.player;
    for (let i = 0; i < 2 + (b.phase > 1 ? 1 : 0); i++) {
      const a = Math.random() * TAU;
      const [x, z] = s.inside(p.x + Math.cos(a) * 12, p.z + Math.sin(a) * 12, 2);
      s.spot(x, z, 2.6, 4.2 + i * 0.35, 6);
      yield 0.5;
    }
    for (let i = 0; i < 4; i++) {
      s.pose(b, i % 2 ? 'point' : 'bow', 6);
      tune(s, b, i);
      yield 0.7;
    }
  },
};

// --- 踊る笛吹き --------------------------------------------------------------------

const PAINT = [0xf08a1e, 0xf6d22c, 0xf8f4e8, 0x2a62b8, 0xc83a1c];
const chip = (i: number) => {
  const g = glow(PAINT[i % 5], 0.36);
  const q = new THREE.Mesh(new THREE.PlaneGeometry(0.75, 0.5), m(PAINT[(i + 2) % 5], { side: THREE.DoubleSide }));
  q.rotation.set(0.3, 0.2, 0.4);
  g.add(q);
  return g;
};
/** The scale its flute plays (soft, low). */
const SCALE = [0, 3, 5, 7, 10, 12, 10, 7];
const pipe = (s: S, b: Boss, i: number, dur = 0.4) => s.note(b, 'flute', 294 * Math.pow(2, SCALE[((i % 8) + 8) % 8] / 12), dur);

const piper: Record<string, MoveFn> = {
  // Notes you can see, swaying from side to side.
  *notes(s, b) {
    s.pose(b, 'play', 7);
    yield 0.4;
    for (let i = 0; i < 9 + b.phase * 3; i++) {
      const yaw = s.face(b);
      pipe(s, b, i, 0.3);
      for (const o of i % 3 === 2 ? [-0.3, 0, 0.3] : [0]) {
        const [dx, dz] = fwd(yaw, 1.8);
        s.shot({ x: b.x + dx, y: 1.6, z: b.z + dz, yaw: yaw + o, speed: 13, dmg: 11, r: 0.34, life: 5, weave: [i % 2 ? 0.7 : -0.7, 5], mesh: chip(i), color: PAINT[i % 5], spin: 4 });
      }
      yield 0.27;
    }
    yield 0.4;
  },
  // Stamping in time: each foot sends out a ring.
  *stamp(s, b) {
    const beat = [0.55, 0.55, 0.32, 0.55][b.phase] ?? 0.55;
    for (let i = 0; i < 4 + b.phase; i++) {
      s.pose(b, 'knee', 12);
      pipe(s, b, i * 2, 0.25);
      yield beat;
      s.pose(b, 'stomp', 20);
      s.say(b, 'stomp', 0.9);
      s.wave(b.x, b.z, { speed: 9.5, max: 28, dmg: 15, color: PAINT[i % 5] });
      if (s.dist(b) < 2.8 && s.host.player.y < 2.2) s.hit(18, s.host.player.x - b.x, s.host.player.z - b.z, 8, 4);
      yield 0.4;
    }
    yield 0.4;
  },
  // Two arms of sound turning about it; halfway through they turn the other way.
  *spiral(s, b) {
    s.pose(b, 'play', 7);
    b.track = false;
    yield 0.5;
    let a = b.yaw;
    const arms = 2 + (b.phase > 0 ? 1 : 0);
    for (let i = 0; i < 34; i++) {
      a += i < 17 ? 0.2 : -0.23;
      for (let k = 0; k < arms; k++) s.shot({ x: b.x, y: 1.3, z: b.z, yaw: a + (k / arms) * TAU, speed: 9.5, dmg: 11, r: 0.32, life: 5, mesh: chip(i), color: PAINT[i % 5] });
      if (i % 4 === 0) pipe(s, b, i / 4);
      b.yaw = a;
      yield 0.11;
    }
    yield 0.3;
  },
  // A full turn with the leg out.
  *kick(s, b) {
    for (let n = 0; n <= Math.min(1, b.phase); n++) {
      s.pose(b, 'twist', 9);
      b.track = false;
      const yaw = s.face(b);
      b.yaw = yaw;
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 9, w: 3.8, top: 4, warn: 0.95, dmg: 26, knock: 14, up: 5, snd: 'spaan' });
      yield 0.85;
      s.pose(b, 'kick', 18);
      yield 0.45;
      if (n < Math.min(1, b.phase)) yield s.glide(b, s.lead(0.2)[0], s.lead(0.2)[1], 0.35, 1.2);
    }
    yield 0.3;
  },
  // A tune that walks your feet toward it. Turn your back and run.
  *lure(s, b) {
    s.pose(b, 'play', 6);
    s.pull(b, 3, 4.4);
    for (let i = 0; i < 10; i++) {
      pipe(s, b, 7 - i, 0.5);
      const p = s.host.player;
      const k = 0.2 + Math.random() * 0.6;
      s.host.spark(p.x + (b.x - p.x) * k, 0.8 + Math.random(), p.z + (b.z - p.z) * k, PAINT[i % 5], 5, 0.5);
      yield 0.22;
    }
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 9, w: 0, top: 3, warn: 0.95, dmg: 32, knock: 14, up: 6, snd: 'stomp' });
    s.pose(b, 'crouch', 8);
    yield 0.9;
    s.pose(b, 'stomp', 18);
    s.wave(b.x, b.z, { speed: 11, dmg: 14, color: PAINT[1] });
    yield 0.7;
  },
  // The floor breaks into coloured squares; half of them burst, then the other half.
  *mosaic(s, b) {
    s.pose(b, 'play', 7);
    const p = s.host.player;
    const q = 3.4;
    const [ox, oz] = [p.x, p.z];
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      pipe(s, b, k * 2, 0.7);
      let first = true;
      for (let i = -3; i <= 3; i++)
        for (let j = -3; j <= 3; j++) {
          if (((i + j + 8) % 2 === 0) !== (k % 2 === 0)) continue;
          const [x, z] = [ox + i * q, oz + j * q + q / 2];
          if (Math.hypot(x, z - q / 2) > s.host.round() - 0.5) continue;
          s.zone({ shape: 'line', x, z, yaw: 0, r: q, w: q, top: 6, warn: 1.05, dmg: 22, up: 5, color: PAINT[(i * 3 + j + 21) % 5], snd: first ? 'boom' : null });
          first = false;
        }
      yield 1.1;
    }
    yield 0.4;
  },
  // It dances around you in great leaps, kicking as it lands.
  *vault(s, b) {
    for (let i = 0; i < 2 + b.phase; i++) {
      s.pose(b, 'crouch', 11);
      yield 0.25;
      const p = s.host.player;
      const a = Math.atan2(b.z - p.z, b.x - p.x) + (Math.random() < 0.5 ? 1 : -1) * (1.3 + Math.random() * 0.8);
      s.pose(b, 'fly', 11);
      pipe(s, b, i * 3, 0.4);
      yield s.glide(b, p.x + Math.cos(a) * 5, p.z + Math.sin(a) * 5, 0.6, 3.5);
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      s.pose(b, 'twist', 14);
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: 12, w: 2.4, top: 4, warn: 0.6, dmg: 24, knock: 11, snd: 'swish' });
      yield 0.55;
      s.pose(b, 'kick', 18);
      yield 0.35;
      b.track = true;
    }
    yield 0.3;
  },
  // One long note, held low, swung all the way round. Jump it.
  *horn(s, b) {
    s.pose(b, 'point', 7);
    b.track = false;
    const dir = Math.random() < 0.5 ? 1 : -1;
    const a = b.yaw - dir * 1.2;
    const n = 1 + (b.phase > 1 ? 1 : 0);
    for (let i = 0; i < n; i++) s.beam(b, { yaw: a + i * Math.PI, turn: dir * 1.55, warn: 0.9, dur: 4.0, len: 60, w: 0.55, y: 0.45, dmg: 20, color: 0xffb040, low: true });
    s.note(b, 'flute', 147, 4.6);
    yield 0.9;
    for (let i = 0; i < 40; i++) {
      b.yaw = s.beams[0]?.yaw ?? b.yaw;
      yield 0.1;
    }
    yield 0.3;
  },
};

// --- 黄金の波乗り ------------------------------------------------------------------

const GOLD = [0xf2c23e, 0xd99a24, 0xffdf7a, 0xb87a1a];
const DARK = 0x7a3ae0;
const coin = (r: number) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r, r, r * 0.16, 20), m(GOLD[1])));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(r * 0.78, r * 0.78, r * 0.2, 20), m(GOLD[2])));
  g.add(new THREE.Mesh(new THREE.BoxGeometry(r * 0.16, r * 0.24, r * 0.8), m(GOLD[3])));
  return g;
};
/** A coin that comes down on its edge, with some small change around it. */
const coinDrop = () => {
  const g = new THREE.Group();
  const big = coin(1.15);
  big.rotation.set(Math.PI / 2 - 0.25, 0, Math.random() * TAU);
  big.position.y = 1;
  g.add(big);
  for (let i = 0; i < 4; i++) {
    const c = coin(0.32);
    const a = Math.random() * TAU;
    c.position.set(Math.cos(a) * 1.2, 0.2 + Math.random() * 1.2, Math.sin(a) * 1.2);
    c.rotation.set(Math.random() * 3, 0, Math.random() * 3);
    g.add(c);
  }
  g.rotation.y = Math.random() * TAU;
  return g;
};
const blade = () => {
  const c = coin(0.62);
  return new THREE.Group().add(c);
};
/** A ball of darkness: black heart, violet shells, sparks of gold falling in. */
const darkBall = (r: number) => () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.78, 24, 16), m(0x050208)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.9, 24, 16), m(0x3a1080, { opacity: 0.45, depthWrite: false, side: THREE.DoubleSide })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 24, 16), m(DARK, { opacity: 0.25, depthWrite: false, side: THREE.DoubleSide })));
  for (let i = 0; i < 3; i++) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(r * (1.05 + i * 0.12), r * 0.025, 6, 40), m(i === 1 ? 0xffd34a : 0xb48aff, { opacity: 0.8 }));
    ring.rotation.set(1 + i * 0.9, i * 1.3, 0);
    g.add(ring);
  }
  return g;
};
/** One stretch of the great wave: a curling wall of water with coins in it. */
const crest = (len: number, yaw: number) => () => {
  const g = new THREE.Group();
  const prof: Array<[number, number]> = [[1.5, 0], [1.1, 1.2], [0.9, 2.4], [0.4, 3.4], [-0.5, 3.9], [-1.2, 3.5], [-0.7, 3.3], [-0.2, 2.6], [-0.3, 1.2], [-0.6, 0]];
  const sh = new THREE.Shape();
  prof.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  const w = new THREE.Mesh(new THREE.ExtrudeGeometry(sh, { depth: len, bevelEnabled: false }).translate(0, 0, -len / 2), m(0x2f9a8c, { opacity: 0.72 }));
  const foam = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.34, len, 8).rotateX(Math.PI / 2).translate(-0.8, 3.75, 0), m(0xf2fbf8, { opacity: 0.9 }));
  g.add(w, foam);
  for (let i = 0; i < len / 2.5; i++) {
    const c = coin(0.35);
    c.position.set(-0.6, 0.6 + Math.random() * 2.8, (Math.random() - 0.5) * len);
    c.rotation.set(Math.random() * 3, 0, Math.random() * 3);
    g.add(c);
  }
  // Modelled running toward -X with its length along Z.
  g.rotation.y = yaw - Math.PI / 2;
  return new THREE.Group().add(g);
};
const chink = (s: S, b: Boss, i: number) => s.note(b, 'bell', 440 * Math.pow(2, [0, 4, 7, 12, 9, 7][i % 6] / 12), 0.25);
/** Farthest it can go from where it stands along a line, staying in the ring. */
const room = (s: S, b: Boss, yaw: number) => {
  const r = s.host.round() - b.def.margin;
  const [dx, dz] = fwd(yaw, 1);
  const pr = b.x * dx + b.z * dz;
  return Math.max(4, -pr + Math.sqrt(Math.max(0, pr * pr - (b.x * b.x + b.z * b.z - r * r))));
};

const surfer: Record<string, MoveFn> = {
  // A ball of darkness swells over its head, sails across and blows up. Get right out of the ring.
  *abyss(s, b) {
    for (let n = 0; n <= Math.min(1, b.phase); n++) {
      s.pose(b, 'raise', 6);
      s.note(b, 'whale', 110, 1.6);
      yield 0.2;
      const [x, z] = s.lead(0.5);
      s.zone({ shape: 'circle', x, z, yaw: 0, r: 8.5, w: 0, warn: 2.3, dmg: 38, knock: 16, up: 7, color: DARK, prop: darkBall(LOB_R), motion: 'lob', from: [b.x, b.y + 5.6 * b.def.scale, b.z], hold: 0.55, snd: 'thunder', then: () => {
        s.wave(x, z, { speed: 11, max: 20, dmg: 14, color: DARK });
        s.host.spark(x, 2, z, DARK, 80, 0.55);
        s.host.spark(x, 2, z, 0xf0e0ff, 40, 0.25);
        for (let i = 0; i < 16; i++) s.host.spark(x + (Math.random() - 0.5) * 12, 0.5 + Math.random() * 6, z + (Math.random() - 0.5) * 12, i % 3 ? 0x1a0a30 : 0xffd34a, 6, 0.9);
        s.say({ x, z }, 'boom', 0.5);
      } });
      yield 1.2;
      s.pose(b, 'throw', 16);
      s.say(b, 'whoosh', 0.5);
      yield n < Math.min(1, b.phase) ? 0.7 : 1.5;
    }
  },
  // Fast zigzag runs, one line after another.
  *carve(s, b) {
    for (let n = 0; n < 3 + b.phase; n++) {
      const aim = s.face(b);
      // Alternately wide of you and straight at you.
      const yaw = aim + (n % 2 ? 0 : (Math.random() < 0.5 ? 1 : -1) * 0.45);
      b.track = false;
      b.yaw = yaw;
      s.pose(b, 'tuck', 12);
      const len = Math.min(room(s, b, yaw), n % 2 ? s.dist(b) + 9 : s.dist(b) * 0.9 + 3);
      s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len + 3, w: 4, warn: n ? 0.55 : 0.75, dmg: 0, color: 0xffc83a, snd: null });
      yield n ? 0.52 : 0.72;
      s.pose(b, 'ride', 14);
      s.say(b, 'whoosh', 0.8);
      const [dx, dz] = fwd(yaw, len);
      yield s.glide(b, b.x + dx, b.z + dz, len / 27, 0, 26);
      yield 0.08;
    }
    yield 0.4;
  },
  // Handfuls of money thrown up; it all comes down over a wide area.
  *spray(s, b) {
    s.pose(b, 'raise', 9);
    yield 0.4;
    for (let k = 0; k < 3 + b.phase; k++) {
      s.pose(b, k % 2 ? 'raise' : 'scatter', 14);
      chink(s, b, k * 2);
      const p = s.host.player;
      const a0 = Math.random() * TAU;
      const spots: Array<[number, number]> = [s.lead(0.6)];
      for (let i = 0; i < 9; i++) {
        const a = a0 + i * 2.4;
        const r = 3.4 + Math.sqrt(i) * 3.2;
        spots.push([p.x + Math.cos(a) * r, p.z + Math.sin(a) * r]);
      }
      spots.forEach(([x, z], i) => {
        if (Math.hypot(x, z) < s.host.round() - 0.8) s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.8, w: 0, warn: 1.0 + (i % 3) * 0.12, dmg: 17, knock: 5, color: 0xffc83a, prop: coinDrop, motion: 'fall', snd: i % 4 ? null : 'step' });
      });
      yield 0.75;
    }
    yield 0.7;
  },
  // It shines: for a while everything it does hits harder and comes faster.
  *boost(s, b) {
    s.pose(b, 'flex', 6);
    s.say(b, 'hum', 0.6);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      s.host.spark(b.x + Math.cos(a) * 3, 0.5 + i * 0.5, b.z + Math.sin(a) * 3, GOLD[i % 3], 4, 0.5);
      if (i % 2 === 0) chink(s, b, i / 2);
      yield 0.1;
    }
    b.boost = BOOST.time;
    s.say(b, 'roar', 0.7);
    s.wave(b.x, b.z, { speed: 12, max: 30, dmg: 12, color: 0xffd34a });
    yield 0.9;
  },
  // A hard turn on the spot: the board sweeps round, throwing up coins.
  *cutback(s, b) {
    b.track = false;
    s.pose(b, 'tuck', 10);
    s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 8, w: 0, top: 3, warn: 0.95, dmg: 25, knock: 14, up: 4, color: 0xffc83a, snd: 'spaan' });
    yield 0.75;
    s.pose(b, 'lean', 16);
    const y0 = b.yaw;
    for (let i = 0; i < 14; i++) {
      b.yaw = y0 + ((i + 1) / 14) * TAU;
      yield 0.026;
    }
    b.yaw = y0;
    if (b.phase > 0) for (let i = 0; i < 12; i++) s.shot({ x: b.x, y: 1.2, z: b.z, yaw: y0 + (i / 12) * TAU, speed: 11, dmg: 12, r: 0.45, life: 4, mesh: blade(), color: GOLD[0], delay: 0.15 });
    yield 0.5;
  },
  // Spinning coins skimmed over the ground in fans.
  *cutter(s, b) {
    for (let k = 0; k < 3 + Math.min(1, b.phase); k++) {
      s.pose(b, k % 2 ? 'scatter' : 'throw', 14);
      yield 0.3;
      const yaw = s.face(b);
      for (let i = 0; i < 7; i++) s.shot({ x: b.x, y: 1.2, z: b.z, yaw: yaw + (i - 3 + (k % 2) * 0.5) * 0.2, speed: 15, dmg: 14, r: 0.45, life: 4, mesh: blade(), color: GOLD[0], delay: 0.3, weave: [0.25 * (i % 2 ? 1 : -1), 4] });
      chink(s, b, k);
      yield 0.42;
    }
    yield 0.4;
  },
  // Up off the lip, right over, and down on you.
  *aerial(s, b) {
    s.pose(b, 'tuck', 10);
    yield 0.45;
    const [x, z] = s.lead(0.6);
    b.track = false;
    b.yaw = s.face(b);
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 5.5, w: 0, top: 5.5, warn: 1.1, dmg: 30, knock: 12, up: 6, color: 0xffc83a, snd: 'stomp', then: () => s.wave(x, z, { speed: 10, max: 24, dmg: 14, color: 0x6ad8c4 }) });
    s.glide(b, x, z, 1.1, 8);
    b.pose.flip = 0;
    s.pose(b, 'flip', 3.2);
    yield 1.1;
    b.pose.flip = 0;
    s.pose(b, 'tuck', 12);
    yield 0.7;
  },
  // A great wave crosses the whole ring. There is one gap in it.
  *tsunami(s, b) {
    s.pose(b, 'raise', 6);
    s.note(b, 'whale', 131, 2);
    const p = s.host.player;
    const yaw = s.face(b);
    const R = s.host.round();
    const [fx, fz] = fwd(yaw, 1);
    const [sx, sz] = [Math.cos(yaw), -Math.sin(yaw)];
    // The gap: a short run to one side of you.
    const at = p.x * sx + p.z * sz;
    const gap = at + (at > 0 ? -1 : 1) * (5 + Math.random() * 3);
    const rows = Math.ceil((2 * R) / 4);
    for (let i = 0; i < rows; i++) {
      const f = -R + 2 + i * 4;
      const half = Math.sqrt(Math.max(0, R * R - f * f));
      for (const [a, e] of [[-half, Math.min(half, gap - 2.6)], [Math.max(-half, gap + 2.6), half]]) {
        if (e - a < 1) continue;
        const mid = (a + e) / 2;
        const len = e - a;
        // A strip lying across the wave's path (drawn from one end to the other).
        const [cx, cz] = [fx * f + sx * mid, fz * f + sz * mid];
        s.zone({ shape: 'line', x: cx - sx * (len / 2), z: cz - sz * (len / 2), yaw: yaw - Math.PI / 2, r: len, w: 4, warn: 1.5, dmg: 26, knock: 12, up: 5, color: 0x3ac0b0, snd: i % 3 ? null : 'whoosh' , prop: crest(len, yaw), motion: 'rise', centre: [cx, cz] });
      }
      if (i === 3) s.pose(b, 'throw', 8);
      yield 0.2;
    }
    yield 1.5;
  },
  // Small dark balls that come after you and burst.
  *orbs(s, b) {
    s.pose(b, 'raise', 7);
    s.note(b, 'whale', 147, 1.4);
    for (let i = 0; i < 7; i++) {
      const a = b.yaw + ((i - 3) / 7) * 4;
      s.shot({ x: b.x - Math.sin(a) * 3, y: 2.4, z: b.z - Math.cos(a) * 3, yaw: a, speed: 7.2, dmg: 22, r: 0.6, life: 4.5, home: 1.25, burst: 3.4, mesh: darkBall(0.6)(), color: DARK, delay: 0.6 + i * 0.22 });
      yield 0.14;
    }
    s.pose(b, 'throw', 10);
    yield 1.4;
  },
};

export const MOVES: Record<NamedBoss, Record<string, MoveFn>> = { saint, drifter, clown, piper, surfer, gunner, sage, elder, shade, griffin, emperor };

export const movesOf = (id: BossId): Record<string, MoveFn> => (isRandomBoss(id) ? randomMoves(bossGenome(id)) : MOVES[id]);
