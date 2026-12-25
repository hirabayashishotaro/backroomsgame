/**
 * The techniques of 闇の自分: what you can do yourself, turned on you. The four
 * guns and the staff while it is well; from half its health the sword, faster,
 * always closing in. Its three abilities run through both: 風切り, 瞬歩, 天駆け.
 */
import * as THREE from 'three';
import { SKY } from './bossDefs';
import type { MoveFn } from './bossMoves';
import { wield, type ShadeArm } from './bossShade';
import { arc, type Boss, type BossSystem, type Script } from './bossSystem';

type S = BossSystem;
const TAU = Math.PI * 2;
const DARK = 0x9a5cff;
const PALE = 0xe0ccff;
const FIRE = 0xffc060;
const m = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
const fwd = (yaw: number, d: number): [number, number] => [-Math.sin(yaw) * d, -Math.cos(yaw) * d];

const bullet = (k = 1) => () => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(0.05 * k, 0.05 * k, 0.6 * k), m(0xfff4d0)), new THREE.Mesh(new THREE.BoxGeometry(0.15 * k, 0.15 * k, 0.9 * k), m(DARK, { opacity: 0.45, depthWrite: false })));
const rocketMesh = () => {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.55, 12).rotateX(Math.PI / 2), m(0x4f5a3a)), new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.24, 12).rotateX(-Math.PI / 2).translate(0, 0, -0.39), m(0x9a3a26)));
  for (let i = 0; i < 4; i++) g.add(new THREE.Mesh(new THREE.BoxGeometry(0.02, 0.16, 0.16).translate(0, 0.14, 0.24).rotateZ((i * Math.PI) / 2), m(0x3a4230)));
  g.add(new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.6, 10).rotateX(Math.PI / 2).translate(0, 0, 0.58), m(FIRE, { opacity: 0.8, depthWrite: false })));
  return g;
};
/** A blade of light: a flat crescent, its belly forward (-Z). */
const crescent = (r: number, thick: number, open: number) => {
  const shape = (a: number, b: number, c: number, o: number) => new THREE.Mesh(new THREE.RingGeometry(r - a, r + b, 28, 1, Math.PI / 2 - open / 2, open).rotateX(-Math.PI / 2), m(c, { opacity: o, side: THREE.DoubleSide, depthWrite: false }));
  return new THREE.Group().add(shape(thick, 0, DARK, 0.5), shape(thick * 0.35, 0, 0xffffff, 0.85));
};
const bolt = (h: number) => {
  const g = new THREE.Group();
  let [x, z] = [0, 0];
  for (let y = 0; y < h; y += 1.6) {
    const [nx, nz] = [(Math.random() - 0.5) * 0.9, (Math.random() - 0.5) * 0.9];
    const a = new THREE.Vector3(x, y, z);
    const d = new THREE.Vector3(nx, y + 1.6, nz).sub(a);
    for (const [w, c, o] of [[0.07, 0xffffff, 1], [0.2, DARK, 0.4]] as const) {
      const q = new THREE.Mesh(new THREE.BoxGeometry(w, d.length() + w, w), m(c, { opacity: o, depthWrite: false }));
      q.position.copy(a).addScaledVector(d, 0.5);
      q.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.clone().normalize());
      g.add(q);
    }
    [x, z] = [nx, nz];
  }
  return g;
};

/** Where its weapon ends. */
const tip = (b: Boss, d = 1): [number, number, number] => {
  const [dx, dz] = fwd(b.yaw, d);
  return [b.x + dx + Math.cos(b.yaw) * 0.28, b.y + 1.4, b.z + dz - Math.sin(b.yaw) * 0.28];
};
const take = (s: S, b: Boss, arm: ShadeArm, pose: string, rate = 16) => {
  wield(b.mesh, arm);
  s.pose(b, pose, rate);
};
const sight = (s: S, b: Boss, warn: number, w = 0.14) => s.zone({ shape: 'line', x: b.x, z: b.z, yaw: s.face(b), r: Math.min(40, s.dist(b) + 6), w, warn, dmg: 0, color: DARK, snd: null });
const puff = (s: S, b: Boss) => {
  for (let i = 0; i < 7; i++) s.host.spark(b.x + (Math.random() - 0.5) * 0.7, b.y + 0.2 + i * 0.25, b.z + (Math.random() - 0.5) * 0.7, i % 3 ? 0x2a1040 : DARK, 2.5, 0.4);
};

/** 瞬歩: gone here, there at once. */
function* blinkTo(s: S, b: Boss, x: number, z: number): Script {
  s.afterimage(b, 0.35, DARK);
  puff(s, b);
  s.say(b, 'zap', 0.7);
  b.glide = null;
  b.ghost = 0;
  yield 0.16;
  [b.x, b.z] = s.inside(x, z, b.def.margin);
  b.y = 0;
  b.yaw = s.face(b);
  b.ghost = 1;
  puff(s, b);
}
/** A cut with the sword. `way`: 1 = from its right to its left, -1 = back, 0 = straight down. */
function* cut(s: S, b: Boss, way: number, o: { r?: number; warn: number; dmg?: number; step?: number; after?: number }): Script {
  const r = o.r ?? 4.2;
  take(s, b, 'sword', way > 0 ? 'windR' : way < 0 ? 'windL' : 'raise', 20);
  const yaw = s.face(b);
  b.track = false;
  b.yaw = yaw;
  if (o.step) {
    // Closes in while the blade is drawn back; the mark lies where it will stand.
    const d = Math.max(0, Math.min(o.step, s.dist(b) - 1.7));
    const [dx, dz] = fwd(yaw, d);
    if (d > 0.3) s.glide(b, b.x + dx, b.z + dz, o.warn * 0.55);
    const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
    s.zone({ shape: way ? 'fan' : 'line', x, z, yaw, r: way ? r : r + 1.4, w: way ? 2.5 : 1.7, warn: o.warn, dmg: o.dmg ?? 17, knock: 5, up: 2, color: DARK, snd: 'swish' });
  } else s.zone({ shape: way ? 'fan' : 'line', x: b.x, z: b.z, yaw, r: way ? r : r + 1.4, w: way ? 2.5 : 1.7, warn: o.warn, dmg: o.dmg ?? 17, knock: 5, up: 2, color: DARK, snd: 'swish' });
  yield o.warn - 0.05;
  s.pose(b, way > 0 ? 'cutL' : way < 0 ? 'cutR' : 'chop', 30);
  const c = crescent(r * 0.85, 0.9, way ? 2.5 : 1.7);
  c.rotation.set(0, yaw, way ? way * 0.22 : Math.PI / 2, 'YXZ');
  s.fade(c, b.x, b.y + 1.15, b.z, 0.22);
  yield o.after ?? 0.16;
  b.track = true;
}
/** 風切り: runs through you, the wind of it flying on. */
function* dash(s: S, b: Boss, warn: number): Script {
  take(s, b, 'sword', 'draw', 18);
  const p = s.host.player;
  const yaw = s.face(b);
  b.track = false;
  b.yaw = yaw;
  const len = Math.min(24, s.dist(b) + (b.phase ? 4 : 5.5));
  // (Whoever is up in the air is dashed at up there.)
  const up = p.y > 1.8 ? p.y : 0;
  s.zone({ shape: 'line', x: b.x, z: b.z, yaw, r: len, w: 2, top: up ? up + 1.5 : 2.8, warn, dmg: 22, knock: 7, up: 3, color: DARK, snd: 'spaan' });
  s.say(b, 'aim', 0.7);
  yield warn - 0.07;
  s.pose(b, 'through', 40);
  s.afterimage(b, 0.4, DARK);
  const [dx, dz] = fwd(yaw, len);
  const [x, z] = s.inside(b.x + dx, b.z + dz, b.def.margin);
  if (up) {
    yield* arc(b, x, up, z, 0.24, 0);
    s.afterimage(b, 0.35, DARK);
    yield* arc(b, x, 0, z, 0.3, 0);
  } else yield s.glide(b, x, z, 0.22);
  s.afterimage(b, 0.3, DARK);
  if (s.real) slashWave(s, b, yaw, 26, 0.7); // (the player's echo only cuts)
  yield 0.2;
  b.track = true;
}
const slashWave = (s: S, b: Boss, yaw: number | null, speed: number, life: number, off = 0, dmg = 16) => {
  const g = crescent(1.15, 0.5, 2.3);
  g.children.forEach((c) => c.rotateZ((Math.random() - 0.5) * 0.9));
  const [dx, dz] = fwd(b.yaw, 0.8);
  s.shot({ x: b.x + dx, y: b.y + 1.15, z: b.z + dz, yaw: yaw ?? undefined, aim: yaw === null, off, speed, dmg, r: 0.75, life, mesh: g, color: PALE });
};
/** 天駆け: straight up. */
function* rise(s: S, b: Boss, h: number): Script {
  s.pose(b, 'crouch', 18);
  s.trace(b.x, b.z, 1.1, DARK, 0.6);
  yield 0.38;
  s.pose(b, 'soar', 20);
  s.afterimage(b, 0.4, DARK);
  s.say(b, 'whoosh', 0.9);
  yield* arc(b, b.x, h, b.z, 0.34, 0);
}
/** ... and down on you, blade first. */
function* plunge(s: S, b: Boss, hunt: number, warn: number): Script {
  take(s, b, 'sword', 'raise', 16);
  yield hunt;
  const [x, z] = s.lead(0.25);
  s.zone({ shape: 'circle', x, z, yaw: 0, r: 4.2, w: 0, top: SKY, warn, dmg: 28, knock: 10, up: 5, color: DARK, snd: 'boom', then: () => {
    s.wave(x, z, { speed: 11, max: 13, dmg: 12, color: DARK });
    s.host.spark(x, 0.8, z, PALE, 24, 0.3);
  } });
  yield warn - 0.24;
  s.pose(b, 'plunge', 26);
  s.afterimage(b, 0.35, DARK);
  yield* arc(b, x, 0, z, 0.22, 0);
  s.pose(b, 'land', 26);
  yield 0.45;
}

const steady = (b: Boss) => (b.phase ? 'stance' : 'rest');
/** Between techniques: gun raised, or - from half its health - sword in hand. */
export function shadeAtEase(s: S, b: Boss): void {
  if (b.phase) wield(b.mesh, 'sword');
  s.pose(b, steady(b), 9);
}

/** Your shadow on the ground gets up. */
export function* enterShade(s: S, b: Boss): Script {
  b.ghost = 0;
  wield(b.mesh, b.phase ? 'sword' : 'pistol');
  s.pose(b, 'still', 30);
  s.say(b, 'whoosh', 0.5);
  for (let i = 0; i < 8; i++) {
    s.trace(b.x, b.z, 0.4 + i * 0.16, i % 2 ? 0x1a0a28 : 0x3a1a60, 1.3);
    yield 0.09;
  }
  s.pose(b, 'land', 30);
  for (let i = 1; i <= 12; i++) {
    b.ghost = i / 12;
    yield 0.05;
  }
  s.pose(b, 'still', 4);
  yield 0.9;
  shadeAtEase(s, b);
  s.say(b, 'aim', 0.8);
  yield 0.5;
}

/** Half its health gone: the gun falls, the sword comes out. */
export function* turnShade(s: S, b: Boss): Script {
  b.guard = 1.6;
  s.pose(b, 'crouch', 10);
  for (let i = 0; i < 6; i++) {
    s.trace(b.x, b.z, 0.8 + i * 0.45, i % 2 ? 0x1a0a28 : 0x4a2080, 0.9);
    puff(s, b);
    yield 0.1;
  }
  wield(b.mesh, 'sword');
  s.pose(b, 'raise', 12);
  s.say(b, 'spaan', 0.8);
  s.wave(b.x, b.z, { speed: 13, max: 30, dmg: 12, delay: 0.55, color: DARK });
  for (let i = 0; i < 3; i++) s.fade(bolt(9), b.x + Math.cos(i * 2.1) * 1.4, 0, b.z + Math.sin(i * 2.1) * 1.4, 0.4);
  yield 0.75;
  s.pose(b, 'chop', 26);
  s.say(b, 'stomp', 0.8);
  yield 0.45;
  s.pose(b, 'stance', 10);
  yield 0.3;
}

export const shade: Record<string, MoveFn> = {
  // Three rounds at a time, never standing still.
  *pistol(s, b) {
    take(s, b, 'pistol', 'aim');
    for (let k = 0; k < 4; k++) {
      s.pose(b, 'aim', 16);
      sight(s, b, k ? 0.32 : 0.55);
      yield k ? 0.32 : 0.55;
      const side = k % 2 ? 1 : -1;
      const a = s.face(b) + side * 1.35;
      s.glide(b, b.x - Math.sin(a) * 2.8, b.z - Math.cos(a) * 2.8, 0.5);
      for (let i = 0; i < 3; i++) {
        s.pose(b, 'kick', 40);
        const [x, y, z] = tip(b, 0.9);
        s.shot({ x, y, z, aim: true, off: (Math.random() - 0.5) * 0.04, speed: 34, dmg: 10, r: 0.15, life: 2, mesh: bullet()(), color: FIRE });
        s.host.spark(x, y, z, FIRE, 3, 0.1);
        s.say(b, 'shot', 1);
        yield 0.07;
        s.pose(b, 'aim', 24);
        yield 0.08;
      }
    }
    yield 0.3;
  },
  // Runs up to you and fires at arm's length; then once more.
  *shotgun(s, b) {
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      take(s, b, 'shotgun', 'low');
      const [dx, dz] = fwd(s.face(b), Math.max(0, Math.min(9, s.dist(b) - 4.2)));
      if (Math.hypot(dx, dz) > 0.5) s.glide(b, b.x + dx, b.z + dz, 0.4);
      yield 0.42;
      const yaw = s.face(b);
      b.track = false;
      b.yaw = yaw;
      s.pose(b, 'aim', 20);
      s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 9, w: 0.62, warn: 0.5, dmg: 0, color: DARK, snd: null });
      yield 0.5;
      const [x, y, z] = tip(b, 1);
      // All in the marked wedge (those in the middle climb after whoever is in the air).
      for (let i = 0; i < 9; i++) s.shot({ x, y, z, yaw: yaw + (i - 4) * 0.07, speed: 30 + (i % 3) * 2, dmg: 24, r: 0.16, life: 0.32, mesh: bullet(0.7)(), color: FIRE });
      s.pose(b, 'kick', 40);
      s.host.spark(x, y, z, FIRE, 12, 0.14);
      s.say(b, 'shot', 0.55);
      const [bx, bz] = fwd(yaw, -1.2);
      s.glide(b, b.x + bx, b.z + bz, 0.25);
      yield 0.42;
      b.track = true;
    }
    yield 0.35;
  },
  // Each goes off as it comes level with you: not a step aside, but well away.
  *rocket(s, b) {
    take(s, b, 'rocket', 'shoulder', 10);
    for (let k = 0; k < 2 + Math.min(1, b.phase); k++) {
      s.pose(b, 'shoulder', 14);
      sight(s, b, k ? 0.55 : 0.8, 0.5);
      s.say(b, 'aim', 0.6);
      yield k ? 0.55 : 0.8;
      const [x, y, z] = tip(b, 0.8);
      const p = s.host.player;
      const far = Math.hypot(p.x - x, p.y + 1 - y, p.z - z);
      s.shot({ x, y, z, aim: true, speed: 20, dmg: 32, r: 0.25, life: far / 20 + 0.03, burst: 4.2, mesh: rocketMesh(), color: FIRE });
      s.pose(b, 'kick', 40);
      s.host.spark(x, y, z, FIRE, 10, 0.2);
      s.say(b, 'whoosh', 1.1);
      yield 0.4;
    }
    yield 0.4;
  },
  // The staff: lightning where you are going, then a circle of it with a way out in between.
  *staff(s, b) {
    take(s, b, 'staff', 'cast', 10);
    s.note(b, 'bell', 262, 1.2);
    yield 0.35;
    const strike = (x: number, z: number, warn: number, r = 2.5) => s.zone({ shape: 'circle', x, z, yaw: 0, r, w: 0, top: SKY, warn, dmg: 20, knock: 5, color: DARK, snd: 'thunder', then: () => s.fade(bolt(13), x, 0, z, 0.32) });
    for (let i = 0; i < 5 + b.phase; i++) {
      const [x, z] = i % 2 ? s.lead(0.8) : s.lead(0);
      strike(x, z, 0.85);
      s.pose(b, i % 2 ? 'cast' : 'strikeDown', 14);
      s.note(b, 'bell', 262 * Math.pow(2, [0, 3, 5, 7, 10, 12, 15][i] / 12), 0.6);
      yield 0.42;
    }
    s.pose(b, 'cast', 14);
    yield 0.35;
    const p = s.host.player;
    const a0 = Math.random() * TAU;
    const [cx, cz] = [p.x, p.z];
    strike(cx, cz, 1.05, 2.8);
    for (let i = 0; i < 5; i++) {
      const [x, z] = s.inside(cx + Math.cos(a0 + (i * TAU) / 5) * 6, cz + Math.sin(a0 + (i * TAU) / 5) * 6, 1);
      strike(x, z, 1.05);
    }
    yield 0.95;
    s.pose(b, 'strikeDown', 24);
    yield 0.6;
  },
  // 風切り, again and again once it has drawn its sword for good.
  *dashcut(s, b) {
    for (let k = 0; k < 1 + (b.phase ? 1 + b.phase : 1); k++) {
      yield* dash(s, b, k ? 0.5 : 0.75);
      yield 0.16;
    }
    yield 0.4;
  },
  // 瞬歩: beside you, behind you - and there it strikes.
  *blink(s, b) {
    take(s, b, b.phase ? 'sword' : 'shotgun', 'crouch', 14);
    yield 0.3;
    for (let k = 0; k < 2 + b.phase; k++) {
      const p = s.host.player;
      const a = p.yaw + (k % 2 ? 0 : (Math.random() < 0.5 ? 1 : -1) * 1.5);
      const r = b.phase ? 2.7 : 4.4;
      // (Behind you: you look along -Z at yaw 0.)
      yield* blinkTo(s, b, p.x + Math.sin(a) * r, p.z + Math.cos(a) * r);
      if (b.phase) yield* cut(s, b, k % 2 ? -1 : 1, { warn: 0.5, dmg: 20, after: 0.2 });
      else {
        const yaw = s.face(b);
        b.track = false;
        b.yaw = yaw;
        s.pose(b, 'aim', 30);
        s.zone({ shape: 'fan', x: b.x, z: b.z, yaw, r: 9, w: 0.62, warn: 0.55, dmg: 0, color: DARK, snd: 'aim' });
        yield 0.55;
        const [x, y, z] = tip(b, 1);
        for (let i = 0; i < 9; i++) s.shot({ x, y, z, yaw: yaw + (i - 4) * 0.07, speed: 30, dmg: 22, r: 0.16, life: 0.32, mesh: bullet(0.7)(), color: FIRE });
        s.pose(b, 'kick', 40);
        s.say(b, 'shot', 0.55);
        yield 0.4;
        b.track = true;
      }
    }
    yield 0.4;
  },
  // 天駆け: up, rockets from above; with the sword, down on your head instead.
  *skystep(s, b) {
    if (b.phase) {
      for (let k = 0; k < b.phase; k++) {
        wield(b.mesh, 'sword');
        yield* rise(s, b, 7.5);
        yield* plunge(s, b, 0.3, 0.85);
      }
      yield 0.2;
      return;
    }
    wield(b.mesh, 'rocket');
    yield* rise(s, b, 6.5);
    s.pose(b, 'hover', 12);
    for (let k = 0; k < 3; k++) {
      sight(s, b, 0.45, 0.5);
      yield 0.45;
      const [x, y, z] = tip(b, 0.8);
      const [px, pz] = k % 2 ? s.lead(0.35) : s.lead(0);
      // Into the ground at your feet - or into you, wherever you are.
      const p = s.host.player;
      const far = Math.hypot(px - x, p.y + 1 - y, pz - z);
      s.shot({ x, y, z, aim: true, speed: 19, dmg: 28, r: 0.25, life: far / 19 + 0.03, burst: 3.8, mesh: rocketMesh(), color: FIRE });
      s.host.spark(x, y, z, FIRE, 10, 0.2);
      s.say(b, 'whoosh', 1.1);
      yield 0.25;
    }
    yield* arc(b, b.x, 0, b.z, 0.4, 0);
    s.pose(b, 'land', 22);
    s.say(b, 'stomp', 1);
    yield 0.5;
  },
  // Cut after cut, a step closer with each.
  *combo(s, b) {
    const n = 4 + b.phase;
    for (let k = 0; k < n; k++) yield* cut(s, b, k === n - 1 ? 0 : k % 2 ? -1 : 1, { warn: k ? (k === n - 1 ? 0.6 : 0.4) : 0.7, step: k ? 3.4 : 9, dmg: k === n - 1 ? 26 : 16 });
    yield 0.55;
  },
  // Blades of light off the edge of the sword.
  *blades(s, b) {
    for (let k = 0; k < 4 + b.phase; k++) {
      const way = k % 2 ? -1 : 1;
      take(s, b, 'sword', way > 0 ? 'windR' : 'windL', 20);
      sight(s, b, k ? 0.3 : 0.55, 1.4);
      yield k ? 0.3 : 0.55;
      s.pose(b, way > 0 ? 'cutL' : 'cutR', 32);
      s.say(b, 'swish', 0.85);
      if (k % 3 === 2) for (const o of [-0.3, 0, 0.3]) slashWave(s, b, null, 21, 2, o);
      else slashWave(s, b, null, 25, 2);
      // Forward with every one.
      const [dx, dz] = fwd(s.face(b), Math.max(0, Math.min(1.8, s.dist(b) - 4)));
      s.glide(b, b.x + dx, b.z + dz, 0.2);
      yield 0.24;
    }
    yield 0.4;
  },
  // Near its end: everything at once - gone, through you, gone, through you, and down from the sky.
  *onslaught(s, b) {
    take(s, b, 'sword', 'raise', 10);
    s.say(b, 'groan', 0.8);
    for (let i = 0; i < 4; i++) {
      s.trace(b.x, b.z, 0.8 + i * 0.6, i % 2 ? 0x1a0a28 : 0x4a2080, 0.8);
      yield 0.12;
    }
    let a = Math.random() * TAU;
    for (let k = 0; k < 4; k++) {
      const p = s.host.player;
      a += 2.1 + Math.random() * 0.8;
      yield* blinkTo(s, b, p.x + Math.cos(a) * 7, p.z + Math.sin(a) * 7);
      yield* dash(s, b, 0.5);
    }
    yield* rise(s, b, 8);
    yield* plunge(s, b, 0.25, 0.9);
    yield 0.6;
  },
};
