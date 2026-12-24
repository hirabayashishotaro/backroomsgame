/** The techniques of 橙の遊撃兵: gunfire on the run, bombs that follow, big bubbles, dives from the sky, her saucer. */
import * as THREE from 'three';
import { SKY } from './bossDefs';
import { arc, board, LOB_R, unboard, type Boss, type BossSystem, type Script } from './bossSystem';
import type { MoveFn } from './bossMoves';

type S = BossSystem;
const TAU = Math.PI * 2;
const ORANGE = 0xff7a1e;
const HOT = 0xffc060;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];

const tracer = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.06, 0.8), m(0xfff0c0)), new THREE.Mesh(new THREE.BoxGeometry(0.17, 0.17, 1.2), m(ORANGE, { opacity: 0.45, depthWrite: false })));
  return g;
};
/** One round from the gun. */
const fire = (s: S, b: Boss, o: { yaw?: number; off?: number; speed?: number; dmg?: number }) => {
  b.pose.fire = 1;
  const [dx, dz] = fwd(b.yaw, 1.25);
  const y = b.y + (b.riding || b.y > 0.5 ? 1.2 : 1.32);
  const x = b.x + dx + Math.cos(b.yaw) * 0.13;
  const z = b.z + dz - Math.sin(b.yaw) * 0.13;
  s.shot({ x, y, z, aim: o.yaw === undefined, yaw: o.yaw, off: o.off, speed: o.speed ?? 30, dmg: o.dmg ?? 7, r: 0.16, life: 2.5, mesh: tracer(), color: HOT });
  s.say(b, 'shot', 1.05 + Math.random() * 0.15);
};
/** Sets a line of sight on you: the sign that shots are coming. */
const sight = (s: S, b: Boss, yaw: number, warn: number, w = 0.14) => s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: Math.min(40, s.dist(b) + 8), w, warn, dmg: 0, color: ORANGE, snd: null });

/** A bomb on short legs. */
const walker = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.3, 16, 12), m(ORANGE)));
  g.add(new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.05, 6, 20).rotateX(Math.PI / 2), m(0x2a2c30)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8).translate(0, 0.08, -0.26), m(0xe8ff4a)));
  for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.34, 5).translate(0, -0.25, 0).rotateZ(i % 2 ? 0.7 : -0.7).rotateY(i < 2 ? 0.5 : -0.5), m(0x2a2c30)));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(0.46, 14, 10), m(HOT, { opacity: 0.2, depthWrite: false })));
  return g;
};
const bubble = (r: number) => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r, 30, 20), m(ORANGE, { opacity: 0.42, depthWrite: false })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.97, 30, 20), m(0xffd0a0, { opacity: 0.35, side: THREE.BackSide, depthWrite: false })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(r * 0.13, 12, 8).scale(1, 1.5, 0.4).translate(-r * 0.42, r * 0.5, -r * 0.7), m(0xffffff, { opacity: 0.35, depthWrite: false })));
  return g;
};
const shell = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.SphereGeometry(LOB_R, 20, 14), m(ORANGE, { opacity: 0.85 })), new THREE.Mesh(new THREE.SphereGeometry(LOB_R * 0.7, 16, 12), m(0xfff0b0)));
  return g;
};
/** The arrow that hangs over the mark. */
const arrow = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.55, 0.9, 4).rotateX(Math.PI).translate(0, 2.6, 0), m(0xffe03a)), new THREE.Mesh(new THREE.BoxGeometry(0.36, 1.0, 0.36).translate(0, 3.5, 0), m(0xffe03a)));
  return g;
};

const sink = (s: S, b: Boss) => {
  b.ghost = 0;
  s.trace(b.x, b.z, 0.9, ORANGE, 0.5);
  s.say(b, 'whoosh', 1);
};

/** `times` dives from out of sight, each onto a mark. */
export function* dive(s: S, b: Boss, times: number): Script {
  if (b.riding) {
    b.riding = false;
    Object.assign(b.saucer!, { tx: 0, ty: 9, tz: 0, v: 3 });
  } else {
    s.pose(b, 'crouch', 12);
    s.trace(b.x, b.z, 1.4, HOT, 0.6);
    s.say(b, 'aim', 0.6);
    yield 0.5;
  }
  for (let k = 0; k < times; k++) {
    s.pose(b, 'soar', 18);
    s.afterimage(b, 0.5);
    s.say(b, 'whoosh', 0.8);
    yield* arc(b, b.x, 26, b.z, 0.42, 0);
    b.ghost = 0;
    // The arrow runs after you; then it stays where it is.
    const mark = arrow();
    const p = s.host.player;
    let [mx, mz] = s.inside(p.x, p.z, 1.5);
    const hunt = k ? 0.65 : 1.2;
    s.fade(mark, mx, 0, mz, 3);
    const f = s.fades[s.fades.length - 1];
    for (let i = 0; i < hunt * 30; i++) {
      const [tx, tz] = s.lead(0.25);
      mx += (tx - mx) * 0.2;
      mz += (tz - mz) * 0.2;
      Object.assign(f, { x: mx, y: 0.25 * Math.sin(i * 0.5), z: mz, t: 0 });
      yield 1 / 30;
    }
    f.life = 1.12;
    const [x, z] = [mx, mz];
    s.zone({ shape: 'circle', x, z, yaw: 0, r: 5.6, w: 0, top: SKY, warn: 1.12, dmg: 36, knock: 15, up: 7, color: ORANGE, snd: 'boom', then: () => {
      s.wave(x, z, { speed: 11, max: 17, dmg: 14, color: HOT });
      s.trace(x, z, 5.4, ORANGE, 0.8);
      s.host.spark(x, 1.5, z, HOT, 60, 0.35);
      for (let i = 0; i < 14; i++) s.host.spark(x + (Math.random() - 0.5) * 9, 0.4 + Math.random() * 4, z + (Math.random() - 0.5) * 9, i % 2 ? ORANGE : HOT, 6, 0.6);
    } });
    yield 0.77;
    b.x = x;
    b.z = z;
    b.y = 22;
    b.yaw = s.face(b);
    b.ghost = 1;
    s.pose(b, 'dive', 20);
    yield* arc(b, x, 0, z, 0.33, 0);
    s.pose(b, 'land', 22);
    yield k < times - 1 ? 0.45 : 1.0;
  }
}

export const gunner: Record<string, MoveFn> = {
  // Short bursts, never from the same place twice.
  *burst(s, b) {
    for (let k = 0; k < 3 + Math.min(1, b.phase); k++) {
      s.pose(b, 'aim', 14);
      sight(s, b, s.face(b), 0.42);
      yield k ? 0.36 : 0.45;
      const side = k % 2 ? 1 : -1;
      const a = s.face(b) + (side * Math.PI) / 2 - side * 0.3;
      // Runs sideways while it fires.
      s.glide(b, b.x - Math.sin(a) * 3.6, b.z - Math.cos(a) * 3.6, 0.62);
      for (let i = 0; i < 6; i++) {
        fire(s, b, { off: (Math.random() - 0.5) * 0.05 });
        yield 0.1;
      }
      yield 0.12;
    }
    yield 0.2;
  },
  // Down on one knee, sweeping the whole field. She cannot dodge while she does.
  *suppress(s, b) {
    b.track = false;
    const yaw = s.face(b);
    b.yaw = yaw;
    s.pose(b, 'kneel', 12);
    s.say(b, 'aim', 0.7);
    const dir = Math.random() < 0.5 ? 1 : -1;
    s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 26, w: 1.7, warn: 0.75, dmg: 0, color: ORANGE, snd: null });
    yield 0.75;
    for (let p = 0; p < 2 + Math.min(1, b.phase); p++)
      for (let i = 0; i < 22; i++) {
        const u = i / 21;
        b.yaw = yaw + dir * (p % 2 ? 1 : -1) * (0.85 - u * 1.7);
        fire(s, b, { yaw: b.yaw + (Math.random() - 0.5) * 0.03, speed: 23, dmg: 8 });
        yield 0.055;
      }
    yield 0.75;
  },
  // Sinks into a streak of orange light, races across the floor, and comes up shooting.
  *skim(s, b) {
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      s.pose(b, 'land', 16);
      yield 0.28;
      sink(s, b);
      const p = s.host.player;
      const a = Math.atan2(b.z - p.z, b.x - p.x) + (Math.random() < 0.5 ? 1 : -1) * (1.2 + Math.random() * 0.9);
      const [x, z] = s.inside(p.x + Math.cos(a) * 6.5, p.z + Math.sin(a) * 6.5, 2);
      const [x0, z0] = [b.x, b.z];
      const n = Math.max(8, Math.round(Math.hypot(x - x0, z - z0) / 0.55));
      const [nx, nz] = [-(z - z0) / (n * 0.55), (x - x0) / (n * 0.55)];
      for (let i = 1; i <= n; i++) {
        const w = Math.sin((i / n) * Math.PI * 2) * 1.6;
        b.x = x0 + ((x - x0) * i) / n + nx * w;
        b.z = z0 + ((z - z0) * i) / n + nz * w;
        s.trace(b.x, b.z, 0.75, ORANGE, 0.8);
        yield 0.022;
      }
      // Up again, with a splash of light.
      b.yaw = s.face(b);
      s.pose(b, 'aim', 20);
      b.ghost = 1;
      s.host.spark(b.x, 0.8, b.z, ORANGE, 14, 0.3);
      s.say(b, 'swish', 1.1);
      sight(s, b, b.yaw, 0.34, 0.5);
      yield 0.36;
      for (let i = 0; i < 7; i++) {
        fire(s, b, { off: (i - 3) * 0.075, speed: 26 });
        if (i % 2) yield 0.05;
      }
      yield 0.25;
    }
    yield 0.2;
  },
  // Small bombs that walk after you, then go off.
  *chasers(s, b) {
    for (let i = 0; i < 3 + b.phase; i++) {
      s.pose(b, 'throw', 16);
      yield 0.2;
      s.pose(b, 'toss', 20);
      const yaw = s.face(b) + (i - 1 - b.phase / 2) * 0.55;
      const [dx, dz] = fwd(yaw, 0.9);
      s.shot({ x: b.x + dx, y: 0.45, z: b.z + dz, yaw, speed: 5.6, dmg: 24, r: 0.4, life: 3.6 + i * 0.3, home: 2.1, low: true, pop: 2, burst: 3.2, mesh: walker(), color: ORANGE, delay: 0.25 });
      s.say(b, 'swish', 1);
      yield 0.22;
    }
    s.pose(b, 'aim', 10);
    yield 0.5;
  },
  // Great bubbles drift after you: shoot them down, or keep away.
  *bubbles(s, b) {
    s.pose(b, 'signal', 8);
    s.note(b, 'whale', 165, 1);
    yield 0.35;
    for (let i = 0; i < 3 + Math.min(1, b.phase); i++) {
      const yaw = s.face(b) + (i - 1) * 0.75;
      const [dx, dz] = fwd(yaw, 2);
      s.shot({ x: b.x + dx, y: 1.5, z: b.z + dz, yaw, speed: 3.4 + i * 0.25, dmg: 28, r: 1.25, life: 6, home: 0.9, pop: 4, burst: 4.4, mesh: bubble(1.3), color: ORANGE, delay: 0.35, weave: [0.3, 1.6] });
      s.note(b, 'whale', 196 + i * 30, 0.5);
      yield 0.3;
    }
    yield 0.3;
  },
  // A blur of quick steps, and she is behind you with the butt of the gun.
  *flank(s, b) {
    for (let n = 0; n <= Math.min(1, b.phase); n++) {
      s.pose(b, 'run', 14);
      yield 0.12;
      const p = s.host.player;
      let a = Math.atan2(b.z - p.z, b.x - p.x);
      const dir = Math.random() < 0.5 ? 1 : -1;
      for (let i = 0; i < 3; i++) {
        s.afterimage(b, 0.35);
        a += dir * 1.0;
        yield s.glide(b, p.x + Math.cos(a) * (i < 2 ? 4 : 2.2), p.z + Math.sin(a) * (i < 2 ? 4 : 2.2), 0.17);
      }
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      s.pose(b, 'wind', 18);
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 3.8, w: 2.4, top: 2.6, warn: 0.5, dmg: 24, knock: 10, up: 4, color: ORANGE, snd: 'spaan' });
      yield 0.44;
      s.pose(b, 'strike', 24);
      yield 0.4;
      b.track = true;
    }
    yield 0.35;
  },
  // Over your head, turning, shooting all the way.
  *flip(s, b) {
    s.pose(b, 'crouch', 14);
    sight(s, b, s.face(b), 0.4, 0.5);
    yield 0.42;
    const p = s.host.player;
    const [dx, dz] = [p.x - b.x, p.z - b.z];
    const d = Math.hypot(dx, dz) || 1;
    const [x, z] = s.inside(p.x + (dx / d) * 6, p.z + (dz / d) * 6, 2);
    s.pose(b, 'flip', 16);
    s.afterimage(b);
    s.say(b, 'swish', 0.9);
    const leap = arc(b, x, 0, z, 0.95, 3.6, 1);
    let i = 0;
    for (let r = leap.next(); !r.done; r = leap.next()) {
      if (i++ % 6 === 2) fire(s, b, { off: (Math.random() - 0.5) * 0.12, speed: 24 });
      yield r.value;
    }
    s.pose(b, 'land', 18);
    s.wave(b.x, b.z, { speed: 9, max: 12, dmg: 14, color: ORANGE });
    s.say(b, 'stomp', 1);
    yield 0.6;
  },
  // Up out of sight. A mark follows you, stops - and down she comes.
  *dive(s, b) {
    yield* dive(s, b, 1 + b.phase);
  },
  // From the deck of the saucer: circles all around you, one salvo after another.
  *saucer(s, b) {
    yield* board(s, b);
    yield 0.35;
    s.note(b, 'whale', 220, 1.2);
    s.pose(b, 'signal', 9);
    for (let k = 0; k < 4 + b.phase; k++) {
      const p = s.host.player;
      const a0 = Math.random() * TAU;
      for (let i = 0; i < 6; i++) {
        const [x, z] = i === 0 ? s.lead(1) : s.inside(p.x + Math.cos(a0 + i * 1.26) * (3.6 + (i % 2) * 2.6), p.z + Math.sin(a0 + i * 1.26) * (3.6 + (i % 2) * 2.6), 1);
        s.zone({ shape: 'circle', x, z, yaw: 0, r: 2.3, w: 0, warn: 1.25 + i * 0.07, dmg: 20, knock: 8, color: ORANGE, prop: shell, motion: 'lob', from: [b.x, b.y + 1.6, b.z], hold: 0.12, fly: 0.24, snd: i % 3 ? null : 'boom' });
      }
      s.say(b, 'whoosh', 1.1);
      s.pose(b, k % 2 ? 'signal' : 'perch', 12);
      yield 0.85;
    }
    yield 0.4;
    yield* unboard(s, b);
  },
  // The saucer flies right across the ring with her shooting from its rim. She finishes with a dive.
  *strafe(s, b) {
    yield* board(s, b);
    for (let k = 0; k < 2; k++) {
      s.pose(b, 'perch', 10);
      const p = s.host.player;
      const u = b.saucer!;
      const a = Math.atan2(p.z - u.z, p.x - u.x);
      const R = s.host.round() - 8;
      const [x, z] = [Math.cos(a) * R, Math.sin(a) * R];
      const yaw = Math.atan2(-(x - u.x), -(z - u.z));
      // Its path, marked: shells fall all along it.
      const len = Math.hypot(x - u.x, z - u.z);
      const [x0, z0] = [u.x, u.z];
      for (let i = 1; i <= len / 3; i++) s.zone({ shape: 'circle', x: x0 - Math.sin(yaw) * i * 3, z: z0 - Math.cos(yaw) * i * 3, yaw: 0, r: 2.6, w: 0, top: 5.5, warn: 1.0 + (i * 3) / 13, dmg: 20, knock: 8, color: ORANGE, snd: i % 2 ? 'boom' : null });
      s.say(b, 'whirr', 0.6);
      yield 0.9;
      Object.assign(u, { tx: x, ty: 5.4, tz: z, v: 13 });
      const n = Math.round(((len / 13) + 0.4) / 0.11);
      for (let i = 0; i < n; i++) {
        fire(s, b, { off: (Math.random() - 0.5) * 0.14, speed: 25 });
        yield 0.11;
      }
      yield 0.35;
    }
    yield* dive(s, b, 1);
  },
};
