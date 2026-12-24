/**
 * The library of techniques for bosses put together at random. Every boss
 * uses them with its own colours, its own thing to throw, and its own measure
 * (how many, how wide, how fast), all fixed by its number.
 */
import * as THREE from 'three';
import { hash01, hashString } from '../core/rng';
import { BOOST, SKY } from './bossDefs';
import type { BossGenome, BossShape } from './bossGenome';
import { starGeometry } from './bossModels';
import { LOB_R, type Boss, type BossSystem } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];

function geometry(shape: BossShape, r: number): THREE.BufferGeometry {
  switch (shape) {
    case 'shard':
      return new THREE.OctahedronGeometry(r).scale(0.55, 0.55, 1.5);
    case 'needle':
      return new THREE.ConeGeometry(r * 0.35, r * 3.4, 6).rotateX(-Math.PI / 2);
    case 'cube':
      return new THREE.BoxGeometry(r * 1.4, r * 1.4, r * 1.4);
    case 'ring':
      return new THREE.TorusGeometry(r, r * 0.28, 8, 20);
    case 'star':
      return starGeometry(r * 1.2);
    case 'feather':
      return new THREE.SphereGeometry(r, 10, 6).scale(0.4, 0.12, 1.9);
    default:
      return new THREE.SphereGeometry(r, 14, 10);
  }
}

/** The thing it throws: bright heart, paler shell. */
const thing = (g: BossGenome, r: number, i = 0) => {
  const o = new THREE.Group();
  o.add(new THREE.Mesh(geometry(g.shape, r), m(i % 2 ? g.fx2 : g.fx)));
  if (g.shape === 'eye') o.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.5, 10, 8).translate(0, 0, -r * 0.7), m(0x100c10)));
  o.add(new THREE.Mesh(new THREE.SphereGeometry(r * 1.35, 12, 8), m(g.fx2, { opacity: 0.22, depthWrite: false })));
  return o;
};

const cache = new Map<string, Record<string, MoveFn>>();

export function randomMoves(g: BossGenome): Record<string, MoveFn> {
  const hit = cache.get(g.id);
  if (hit) return hit;
  /** This boss's own measure for a technique: a number in [a, b]. */
  const v = (tech: string, i: number, a: number, b: number) => a + hash01(g.seed, hashString(tech), i) * (b - a);
  const vi = (tech: string, i: number, a: number, b: number) => Math.round(v(tech, i, a - 0.49, b + 0.49));
  const k = g.def.scale;
  const SC = [0, 3, 5, 7, 10, 12, 15];
  const play = (s: S, b: Boss, i: number, dur = 0.4) => s.note(b, g.note, g.root * Math.pow(2, SC[((i % 7) + 7) % 7] / 12), dur);
  const reach = 6.2 + k * 2.6;
  /** How high its own blows reach. */
  const high = Math.max(3.5, g.topY * k);
  const falling = () => {
    const o = thing(g, 0.8);
    for (const c of o.children) c.position.y = 0.9;
    o.rotation.y = Math.random() * TAU;
    return new THREE.Group().add(o);
  };
  const rising = () => {
    const o = new THREE.Group();
    for (let i = 0; i < 4; i++) {
      const h = 2.6 * (i ? 0.55 + Math.random() * 0.3 : 1);
      const c = new THREE.Mesh(new THREE.ConeGeometry(0.24, h, 6).translate(0, h / 2, 0), m(i % 2 ? g.fx2 : g.fx));
      c.position.set(i ? Math.cos(i * 2.1) * 0.55 : 0, 0, i ? Math.sin(i * 2.1) * 0.55 : 0);
      c.rotation.set((Math.random() - 0.5) * 0.4, 0, (Math.random() - 0.5) * 0.4);
      o.add(c);
    }
    return o;
  };
  const sun = () => {
    const o = new THREE.Group();
    o.add(new THREE.Mesh(new THREE.SphereGeometry(LOB_R * 0.8, 24, 16), m(g.fx)), new THREE.Mesh(new THREE.SphereGeometry(LOB_R, 24, 16), m(g.fx2, { opacity: 0.35, depthWrite: false })));
    for (let i = 0; i < 2; i++) o.add(new THREE.Mesh(new THREE.TorusGeometry(LOB_R * (1.1 + i * 0.15), 0.05, 6, 36).rotateX(1 + i), m(g.accent)));
    return o;
  };
  const room = (s: S, b: Boss, yaw: number) => {
    const r = s.host.round() - b.def.margin;
    const [dx, dz] = fwd(yaw, 1);
    const pr = b.x * dx + b.z * dz;
    return Math.max(4, -pr + Math.sqrt(Math.max(0, pr * pr - (b.x * b.x + b.z * b.z - r * r))));
  };

  const T: Record<string, MoveFn> = {
    *volley(s, b) {
      const n = vi('volley', 0, 5, 9) + b.phase;
      const weave: [number, number] | undefined = v('volley', 1, 0, 1) < 0.4 ? [0.5, 5] : undefined;
      s.pose(b, 'raise', 7);
      yield 0.35;
      for (let i = 0; i < n; i++) {
        const a = b.yaw + ((i / (n - 1)) * 2 - 1) * 1.3 + Math.PI;
        const [dx, dz] = fwd(a, -2.2 * k);
        s.shot({ x: b.x + dx, y: g.shoulderY * k * 0.75, z: b.z + dz, aim: true, speed: v('volley', 2, 14, 19), dmg: 14, r: 0.36, life: 5, mesh: thing(g, 0.36, i), delay: 0.8 + i * v('volley', 3, 0.2, 0.36), color: g.fx, spin: 4, weave });
        play(s, b, i);
        yield 0.08;
      }
      s.pose(b, 'aim');
      yield 0.6 + n * 0.24;
    },
    *fan(s, b) {
      const n = vi('fan', 0, 5, 9);
      const gap = v('fan', 1, 0.15, 0.24);
      for (let w = 0; w < vi('fan', 2, 2, 3) + Math.min(1, b.phase); w++) {
        s.pose(b, w % 2 ? 'cast' : 'aim', 12);
        yield 0.32;
        const yaw = s.face(b);
        for (let i = 0; i < n; i++) s.shot({ x: b.x, y: 1.3, z: b.z, yaw: yaw + (i - (n - 1) / 2 + (w % 2) * 0.5) * gap, speed: v('fan', 3, 12, 16), dmg: 14, r: 0.4, life: 4, mesh: thing(g, 0.4, i), color: g.fx, delay: 0.35, spin: 5 });
        play(s, b, w * 2);
        s.say(b, 'swish', 0.8);
        yield 0.5;
      }
      yield 0.4;
    },
    *spiral(s, b) {
      s.pose(b, 'cast', 7);
      b.track = false;
      yield 0.5;
      const arms = vi('spiral', 0, 2, 3) + (b.phase > 1 ? 1 : 0);
      const turn = v('spiral', 1, 0.15, 0.24) * (v('spiral', 2, 0, 1) < 0.5 ? 1 : -1);
      const flips = v('spiral', 3, 0, 1) < 0.5;
      let a = b.yaw;
      for (let i = 0; i < 30; i++) {
        a += flips && i > 15 ? -turn * 1.12 : turn;
        for (let q = 0; q < arms; q++) s.shot({ x: b.x, y: 1.25, z: b.z, yaw: a + (q / arms) * TAU, speed: v('spiral', 4, 9, 11), dmg: 12, r: 0.34, life: 5, mesh: thing(g, 0.34, i), color: g.fx, spin: 3 });
        if (i % 4 === 0) play(s, b, i / 4);
        b.yaw = a;
        yield 0.12;
      }
      yield 0.3;
    },
    *bloom(s, b) {
      s.pose(b, 'raise', 7);
      yield 0.45;
      const n = vi('bloom', 0, 12, 16);
      for (let w = 0; w < 3 + Math.min(1, b.phase); w++) {
        play(s, b, w * 2, 0.8);
        for (let i = 0; i < n; i++) s.shot({ x: b.x, y: 1.2, z: b.z, yaw: b.yaw + ((i + w * 0.5) / n) * TAU, speed: v('bloom', 1, 8, 11), dmg: 14, r: 0.38, life: 6, mesh: thing(g, 0.38, i), color: g.fx, delay: 0.25, spin: 4 });
        s.pose(b, w % 2 ? 'raise' : 'cast', 12);
        yield v('bloom', 2, 0.6, 0.85);
      }
      yield 0.4;
    },
    *rain(s, b) {
      s.pose(b, 'raise');
      s.note(b, g.note, g.root / 1.5, 1.4);
      yield 0.4;
      const r = v('rain', 0, 1.6, 2.5);
      for (let i = 0; i < vi('rain', 1, 9, 13) + b.phase * 3; i++) {
        const p = s.host.player;
        const [x, z] = i % 3 === 0 ? s.lead(0.9) : s.inside(p.x + (Math.random() - 0.5) * 13, p.z + (Math.random() - 0.5) * 13, 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r, w: 0, warn: 1.05, dmg: 19, color: g.fx, prop: falling, motion: 'fall', snd: i % 2 ? null : 'step' });
        yield v('rain', 2, 0.16, 0.24);
      }
      yield 0.7;
    },
    *spikes(s, b) {
      s.pose(b, 'slam', 8);
      s.say(b, 'groan', 0.5);
      yield 0.4;
      const lines = vi('spikes', 0, 1, 2) + b.phase;
      const bend = v('spikes', 1, -0.05, 0.05);
      const yaw = s.face(b);
      for (let i = 1; i <= 10; i++) {
        for (let l = 0; l < lines; l++) {
          const [dx, dz] = fwd(yaw + (l - (lines - 1) / 2) * 0.42 + bend * (i - 4) * (lines > 1 ? 1 : 0.3), 2.5 + i * 2.6);
          const [x, z] = [b.x + dx, b.z + dz];
          if (Math.hypot(x, z) < s.host.round() - 1) s.zone({ shape: 'circle', x, z, yaw: 0, r: 1.8, w: 0, warn: 0.8, dmg: 22, up: 6, color: g.fx, prop: rising, motion: 'rise', snd: l ? null : 'step' });
        }
        yield 0.12;
      }
      for (let i = 0; i < 3; i++) {
        const [x, z] = s.lead(0.5);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.1, w: 0, warn: 0.8, dmg: 22, up: 6, color: g.fx, prop: rising, motion: 'rise', snd: 'step' });
        yield 0.45;
      }
      yield 0.5;
    },
    *tiles(s, b) {
      s.pose(b, 'cast', 7);
      const p = s.host.player;
      const q = v('tiles', 0, 3, 4);
      const turn = v('tiles', 1, 0, 0.8);
      const [ox, oz] = [p.x, p.z];
      for (let w = 0; w < 2 + Math.min(1, b.phase); w++) {
        play(s, b, w * 2, 0.7);
        let first = true;
        for (let i = -3; i <= 3; i++)
          for (let j = -3; j <= 3; j++) {
            if (((i + j + 8) % 2 === 0) !== (w % 2 === 0)) continue;
            const [u, d] = [i * q, j * q + q / 2];
            const [x, z] = [ox + Math.cos(turn) * u + Math.sin(turn) * d, oz - Math.sin(turn) * u + Math.cos(turn) * d];
            if (Math.hypot(x, z) > s.host.round() - 0.5) continue;
            s.zone({ shape: 'line', x, z, yaw: turn, r: q, w: q, top: 6, warn: 1.1, dmg: 22, up: 5, color: i % 2 ? g.fx : g.fx2, snd: first ? 'boom' : null });
            first = false;
          }
        yield 1.15;
      }
      yield 0.4;
    },
    *lanes(s, b) {
      s.pose(b, 'raise', 7);
      yield 0.3;
      const n = vi('lanes', 0, 3, 4);
      const w = v('lanes', 1, 2.2, 3);
      for (let q = 0; q < 2 + Math.min(1, b.phase); q++) {
        const p = s.host.player;
        const yaw = s.face(b) + (q % 2 ? Math.PI / 2 : 0);
        const [sx, sz] = [Math.cos(yaw), -Math.sin(yaw)];
        const [dx, dz] = fwd(yaw, 30);
        for (let i = -n; i <= n; i++) {
          const o = i * w * 2;
          s.zone({ shape: 'line', x: p.x + sx * o - dx, z: p.z + sz * o - dz, yaw, r: 60, w, top: SKY, warn: 1.1, dmg: 24, color: i % 2 ? g.fx : g.fx2, snd: i ? null : 'thunder' });
        }
        play(s, b, q * 3, 0.8);
        yield 1.0;
      }
      yield 0.5;
    },
    *sweep(s, b) {
      for (let n = 0; n <= Math.min(1, b.phase); n++) {
        s.pose(b, 'wind', 6);
        b.track = false;
        const yaw = s.face(b);
        b.yaw = yaw;
        s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: reach, w: v('sweep', 0, 2.4, 3.4), top: high, warn: 1.05 - n * 0.2, dmg: 27, knock: 12, color: g.fx, snd: 'spaan' });
        yield 0.95 - n * 0.2;
        s.pose(b, 'cut', 16);
        yield 0.5;
      }
      yield 0.2;
    },
    *slam(s, b) {
      for (let n = 0; n <= Math.min(1, b.phase); n++) {
        s.pose(b, 'lift', 7);
        yield 0.3;
        const yaw = s.face(b);
        b.track = false;
        b.yaw = yaw;
        const [dx, dz] = fwd(yaw, 3 + k * 1.6);
        const [x, z] = [b.x + dx, b.z + dz];
        s.zone({ shape: 'circle', x, z, yaw: 0, r: v('slam', 0, 4.8, 6), w: 0, top: high, warn: 0.95, dmg: 32, knock: 13, up: 6, color: g.fx, snd: 'stomp', then: () => s.wave(x, z, { speed: 10, max: 22, dmg: 14, color: g.fx2 }) });
        yield 0.83;
        s.pose(b, 'slam', 20);
        yield 0.75;
        b.track = true;
      }
      yield 0.3;
    },
    *spin(s, b) {
      b.track = false;
      s.pose(b, 'coil', 8);
      s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: reach * 0.92, w: 0, top: high * 0.7, warn: 1.0, dmg: 25, knock: 14, up: 5, color: g.fx, snd: 'spaan' });
      yield 0.85;
      s.pose(b, 'fly', 16);
      const y0 = b.yaw;
      for (let i = 0; i < 14; i++) {
        b.yaw = y0 + ((i + 1) / 14) * TAU;
        yield 0.028;
      }
      b.yaw = y0;
      if (b.phase > 0) for (let i = 0; i < 10; i++) s.shot({ x: b.x, y: 1.2, z: b.z, yaw: y0 + (i / 10) * TAU, speed: 11, dmg: 12, r: 0.38, life: 4, mesh: thing(g, 0.38, i), color: g.fx, delay: 0.15 });
      yield 0.5;
    },
    *charge(s, b) {
      for (let n = 0; n < vi('charge', 0, 1, 2) + b.phase; n++) {
        s.pose(b, 'coil', 8);
        yield 0.4;
        const yaw = s.face(b);
        b.track = false;
        b.yaw = yaw;
        const len = Math.min(room(s, b, yaw), s.dist(b) + 9);
        s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len + 3, w: b.def.body * 2, warn: 0.75, dmg: 0, color: g.fx, snd: null });
        yield 0.72;
        s.pose(b, 'dash', 14);
        s.say(b, 'whoosh', 0.6);
        const [dx, dz] = fwd(yaw, len);
        yield s.glide(b, b.x + dx, b.z + dz, len / v('charge', 1, 19, 25), 0, 27);
        b.track = true;
        yield 0.25;
      }
      yield 0.3;
    },
    *leap(s, b) {
      for (let n = 0; n < 1 + Math.min(2, b.phase + vi('leap', 0, 0, 1)); n++) {
        s.pose(b, 'coil', 10);
        yield 0.42;
        const [x, z] = s.lead(0.5);
        b.track = false;
        b.yaw = s.face(b);
        s.pose(b, 'fly', 10);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: v('leap', 1, 4.6, 5.8), w: 0, top: high, warn: 1.0, dmg: 28, knock: 12, up: 6, color: g.fx, snd: 'stomp', then: () => s.wave(x, z, { speed: 10, max: 20, dmg: 14, color: g.fx2 }) });
        s.glide(b, x, z, 1.0, 5.5);
        yield 1.04;
        s.pose(b, 'slam', 16);
        yield 0.3;
        b.track = true;
      }
      yield 0.45;
    },
    *blink(s, b) {
      s.pose(b, 'cast');
      s.say(b, 'whoosh', 0.6);
      for (let i = 0; i < 8; i++) {
        b.ghost = 1 - (i + 1) / 8;
        yield 0.05;
      }
      yield 0.3;
      const p = s.host.player;
      const a = p.yaw + v('blink', 0, -0.9, 0.9);
      const [x, z] = s.inside(p.x + Math.sin(a) * 6.5, p.z + Math.cos(a) * 6.5, b.def.margin);
      b.x = x;
      b.z = z;
      b.yaw = s.face(b);
      play(s, b, 5, 0.8);
      for (let i = 0; i < 6; i++) {
        b.ghost = (i + 1) / 6;
        yield 0.05;
      }
      yield* T[v('blink', 1, 0, 1) < 0.5 ? 'spin' : 'sweep'](s, b);
    },
    *beam(s, b) {
      s.pose(b, 'aim', 7);
      s.note(b, g.note, g.root / 2, 2.4);
      b.track = false;
      const yaw = s.face(b);
      b.yaw = yaw;
      const dir = Math.random() < 0.5 ? 1 : -1;
      const low = v('beam', 0, 0, 1) < 0.45;
      const arms = low ? vi('beam', 1, 1, 2) + (b.phase > 1 ? 1 : 0) : 1;
      for (let i = 0; i < arms; i++) s.beam(b, { yaw: yaw - dir * 1.1 + (i / arms) * TAU, turn: dir * (low ? 1.3 : 0.72), warn: 1.0, dur: 3, len: 60, w: 0.6, y: low ? 0.45 : g.shoulderY * k, dmg: 20, color: g.fx, low });
      if (!low && b.phase > 0) s.beam(b, { yaw: yaw + dir * 1.5, turn: -dir * 0.36, warn: 1.0, dur: 3, len: 60, w: 0.45, y: g.shoulderY * k, dmg: 17, color: g.fx2 });
      yield 1.0;
      s.say(b, 'hum', 0.5);
      for (let i = 0; i < 30; i++) {
        b.yaw = s.beams[0]?.yaw ?? b.yaw;
        yield 0.1;
      }
      yield 0.3;
    },
    *vortex(s, b) {
      s.pose(b, 'cast', 5);
      s.note(b, g.note, g.root / 2, 2.6);
      s.pull(b, 2.8, v('vortex', 0, 3.9, 4.5));
      s.zone({ shape: 'circle', x: b.x, z: b.z, yaw: 0, r: 8, w: 0, top: 5, warn: 2.9, dmg: 34, knock: 14, up: 7, color: g.fx, snd: 'stomp' });
      for (let i = 0; i < 44; i++) {
        const a = Math.random() * TAU;
        const r = 6 + Math.random() * 14;
        s.host.spark(b.x + Math.cos(a) * r, 0.3 + Math.random(), b.z + Math.sin(a) * r, g.fx, 3, 0.4);
        yield 0.06;
      }
      s.pose(b, 'roar', 14);
      s.wave(b.x, b.z, { speed: 11, max: 24, dmg: 14, color: g.fx2, delay: 0.35 });
      yield 0.9;
    },
    *pulses(s, b) {
      for (let i = 0; i < vi('pulses', 0, 3, 4) + (b.phase > 1 ? 1 : 0); i++) {
        s.pose(b, 'lift', 10);
        play(s, b, i, 0.3);
        yield i % 2 ? v('pulses', 1, 0.35, 0.55) : 0.6;
        s.pose(b, 'slam', 18);
        s.say(b, 'stomp', 0.8);
        s.wave(b.x, b.z, { speed: v('pulses', 2, 9, 11), max: 30, dmg: 16, color: i % 2 ? g.fx : g.fx2 });
        yield 0.35;
      }
      yield 0.4;
    },
    *lob(s, b) {
      for (let n = 0; n <= Math.min(1, b.phase); n++) {
        s.pose(b, 'raise', 6);
        s.note(b, g.note, g.root / 2, 1.5);
        yield 0.2;
        const [x, z] = s.lead(0.5);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: v('lob', 0, 6.8, 8.2), w: 0, warn: 2.1, dmg: 34, knock: 15, up: 7, color: g.fx, prop: sun, motion: 'lob', from: [b.x, g.topY * k + 1.6, b.z], hold: 0.5, snd: 'thunder', then: () => s.wave(x, z, { speed: 11, max: 19, dmg: 14, color: g.fx2 }) });
        yield 1.05;
        s.pose(b, 'slam', 14);
        s.say(b, 'whoosh', 0.5);
        yield n < Math.min(1, b.phase) ? 0.7 : 1.4;
      }
    },
    *frenzy(s, b) {
      s.pose(b, 'coil', 6);
      s.say(b, 'hum', 0.6);
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * TAU;
        s.host.spark(b.x + Math.cos(a) * 3, 0.5 + i * 0.5, b.z + Math.sin(a) * 3, g.fx, 4, 0.5);
        play(s, b, i, 0.2);
        yield 0.11;
      }
      b.boost = BOOST.time;
      s.pose(b, 'roar', 12);
      s.say(b, 'roar', 0.7);
      s.wave(b.x, b.z, { speed: 12, max: 30, dmg: 12, color: g.fx });
      yield 0.9;
    },
    *seekers(s, b) {
      s.pose(b, 'raise', 7);
      const n = vi('seekers', 0, 5, 7) + (b.phase > 1 ? 1 : 0);
      const burst = v('seekers', 1, 0, 1) < 0.55;
      for (let i = 0; i < n; i++) {
        const a = b.yaw + (i / n) * TAU;
        s.shot({ x: b.x + Math.cos(a) * 2.2 * k, y: 2, z: b.z + Math.sin(a) * 2.2 * k, yaw: a, speed: burst ? 5.6 : 6.9, dmg: burst ? 20 : 14, r: 0.45, life: 5.5, home: 1.35, burst: burst ? 3 : 0, mesh: thing(g, 0.45, i), color: g.fx, delay: 0.5 + i * 0.14, weave: [0.3, 4] });
        play(s, b, i, 0.25);
        yield 0.13;
      }
      yield 1.0;
    },
    *wall(s, b) {
      s.pose(b, 'lift', 6);
      s.note(b, g.note, g.root / 2, 2);
      const p = s.host.player;
      const yaw = s.face(b);
      const R = s.host.round();
      const [fx, fz] = fwd(yaw, 1);
      const [sx, sz] = [Math.cos(yaw), -Math.sin(yaw)];
      const at = p.x * sx + p.z * sz;
      // One gap, a short run to one side of you.
      const gap = at + (at > 0 ? -1 : 1) * (5 + Math.random() * 3);
      for (let i = 0; i * 4 < 2 * R; i++) {
        const f = -R + 2 + i * 4;
        const half = Math.sqrt(Math.max(0, R * R - f * f));
        for (const [a, e] of [[-half, Math.min(half, gap - 2.7)], [Math.max(-half, gap + 2.7), half]]) {
          if (e - a < 1) continue;
          s.zone({ shape: 'line', x: fx * f + sx * a, z: fz * f + sz * a, yaw: yaw - Math.PI / 2, r: e - a, w: 4, top: 4, warn: 1.5, dmg: 25, knock: 11, up: 5, color: i % 2 ? g.fx : g.fx2, snd: i % 3 ? null : 'whoosh' });
        }
        if (i === 3) s.pose(b, 'slam', 8);
        yield 0.2;
      }
      yield 1.5;
    },
    *star(s, b) {
      s.pose(b, 'fly', 10);
      yield s.glide(b, 0, 0, 0.8, 2.5);
      s.pose(b, 'slam', 14);
      s.wave(b.x, b.z, { speed: 10, dmg: 15, color: g.fx });
      const base = s.face(b);
      const n = vi('star', 0, 4, 6);
      for (let q = 0; q < 3; q++) {
        play(s, b, q * 2, 1.4);
        const c = q === 2 ? n + 3 : n;
        for (let i = 0; i < c; i++) s.zone({ shape: 'line', x: b.x, z: b.z, yaw: base + (q % 2 ? Math.PI / n : 0) + (i * TAU) / c, r: 44, w: q === 2 ? 2.4 : 3.2, top: SKY, warn: 1.05, dmg: 26, color: q % 2 ? g.fx2 : g.fx, snd: i ? null : 'thunder' });
        s.pose(b, q % 2 ? 'raise' : 'slam', 12);
        yield 1.15;
      }
      yield 0.6;
    },
    *storm(s, b) {
      s.pose(b, 'roar', 7);
      s.say(b, 'roar', 0.6);
      yield 0.6;
      for (let i = 0; i < 16; i++) {
        const [x, z] = i % 2 ? s.lead(0.8) : s.inside(s.host.player.x + (Math.random() - 0.5) * 15, s.host.player.z + (Math.random() - 0.5) * 15, 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.1, w: 0, warn: 1.1, dmg: 20, color: g.fx, prop: falling, motion: 'fall', snd: i % 3 ? null : 'boom' });
        if (i % 4 === 3) {
          const yaw = s.face(b);
          for (let q = 0; q < 10; q++) s.shot({ x: b.x, y: 1.25, z: b.z, yaw: yaw + (q / 10) * TAU + i, speed: 9.5, dmg: 13, r: 0.38, life: 5, mesh: thing(g, 0.38, q), color: g.fx, delay: 0.25 });
          s.pose(b, i % 8 === 3 ? 'raise' : 'cast', 12);
          play(s, b, i);
        }
        yield 0.24;
      }
      yield 0.9;
    },
  };
  const out = Object.fromEntries(g.def.moves.map((q) => [q.id, T[q.id]]));
  cache.set(g.id, out);
  if (cache.size > 60) cache.delete(cache.keys().next().value!);
  return out;
}
