/**
 * 骨駒の剣翁: an old swordsman whose lower half is the skeleton of a horse -
 * and who is, at first, nothing but the horse. One group holds both shapes:
 * the bones, legs and tail are shared; the neck and skull belong to the horse
 * (form 0), the trunk, robe and sword to the man (form 1); see `setForm`.
 * Feet are solved from where they should be (bossGunner.ts, `reach`).
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { reach } from './bossGunner';
import { lathe, mix, noise, Sculpt, sphere, V } from './bossSculpt';

type Pose = Record<string, number>;
type P3 = [number, number, number];

const BONE = 0xe9e4d6;
const HIDE = 0x3a3442;
const HOOF = 0x2b211d;
const ROBE = 0xe4e2e6;
const SASH = 0xb4501f;
const SKIN = 0xb98d6c;
const HAIR = 0xf2f0ec;
const STEEL = 0xdfeaf2;

/** Where the legs hang from, their three lengths, and where the feet rest (x is mirrored). */
const LEGS = {
  f: { root: V(0.17, 1.3, -0.42), a: 0.36, b: 0.44, c: 0.42, z: -0.46, pole: V(0.1, 0, 1), fold: 1 },
  h: { root: V(0.16, 1.42, 0.62), a: 0.44, b: 0.5, c: 0.47, z: 0.86, pole: V(0.12, 0, -1), fold: 0.55 },
} as const;
const ANKLE = 0.1;
/** About where it rears up, and where it bucks. */
const HAUNCH = V(0, 1.0, 0.68);
const WITHERS = V(0, 1.0, -0.42);
const [UPPER, FORE] = [0.31, 0.3];
const NECK = 3;
const TAIL = 7;
const BEARD = 4;
const FLAMES = 15;
const BLADE = 1.15;

/**
 * Both shapes: up = higher off the ground, pitch (+ = rears, - = bucks), tilt = leans,
 * f*, h* = the fore and hind feet moved (y, z) and folded (c), volt = lightning
 * plays about it, glow = it shines violet all over (the change).
 * The horse: nx = neck (+ = lowered), jaw.
 * The man: bx = bows, by = turns (+ = left), r* / l* = his hands (in the trunk's frame),
 * out = the blade is drawn, az / el = where it points, ice = it shines cold,
 * eyes = they shine, 'head.x' = lifts his chin.
 */
export const ELDER_POSES: Record<string, Pose> = {
  rest: { bx: 0.14, nx: 0.1 },
  roar: { pitch: 0.5, fy: 0.38, fz: -0.05, fc: 1.1, nx: -0.25, jaw: 0.6, volt: 1, bx: -0.1, out: 1, rx: 0.42, ry: 0.75, rz: -0.1, el: 1.1, eyes: 1, 'head.x': 0.2 },
  rear: { pitch: 0.85, fy: 0.42, fz: 0.02, fc: 1.25, nx: 0.2, jaw: 0.45, volt: 0.6 },
  slam: { pitch: -0.12, up: -0.12, fz: -0.25, nx: 0.5, jaw: 0.3, volt: 1 },
  // Head down, one hoof scraping the ground.
  scrape: { up: -0.08, pitch: -0.05, nx: 0.75, jaw: 0.1, volt: 0.8, bx: 0.7, eyes: 1 },
  gallop: { up: 0.05, nx: 0.55, jaw: 0.35, volt: 1, stretch: 1 },
  sky: { nx: 0.35, jaw: 0.5, volt: 1, stretch: 1, air: 1 },
  gather: { pitch: 0.06, up: -0.16, hz: -0.25, nx: 0.6 },
  buck: { pitch: -0.55, hy: 0.55, hz: 0.75, hc: -1.25, nx: 0.4, jaw: 0.4 },
  // It goes down on its knees, and shines.
  sink: { up: -0.62, pitch: -0.04, fz: -0.1, hz: -0.3, nx: 0.95, volt: 1, glow: 0.55, bx: 0.8, by: 0 },
  blaze: { up: -0.3, nx: -0.2, jaw: 0.7, volt: 1, glow: 1, bx: 0.2 },
  // Hand on the hilt, bowed low.
  hilt: { up: -0.12, bx: 0.62, by: 0.42, grip: 1, eyes: 1, 'head.x': 0.35 },
  dash: { up: -0.04, bx: 0.95, by: 0.3, grip: 1, eyes: 1, volt: 1, stretch: 1, 'head.x': 0.6 },
  cutR: { up: -0.06, bx: 0.5, by: -0.75, out: 1, rx: 0.52, ry: 0.3, rz: -0.3, az: -1.5, el: 0.1, ice: 1, eyes: 1 },
  cutL: { up: -0.06, bx: 0.5, by: 0.75, out: 1, rx: -0.3, ry: 0.26, rz: -0.42, az: 1.6, el: 0.05, ice: 1, eyes: 1 },
  windL: { up: -0.02, bx: 0.3, by: 0.7, out: 1, rx: -0.22, ry: 0.5, rz: -0.2, az: 2.1, el: 0.5, eyes: 1 },
  windR: { up: -0.02, bx: 0.3, by: -0.7, out: 1, rx: 0.5, ry: 0.46, rz: 0.05, az: -2.1, el: 0.5, eyes: 1 },
  // Both hands overhead; the horse stands up under him.
  high: { pitch: 0.55, fy: 0.38, fz: -0.05, fc: 1.1, bx: -0.12, out: 1, two: 1, rx: 0.08, ry: 0.92, rz: 0.06, el: 2.2, ice: 1, eyes: 1, volt: 0.5 },
  cleave: { pitch: -0.1, up: -0.14, bx: 0.9, out: 1, two: 1, rx: 0.05, ry: 0.22, rz: -0.52, el: -0.25, ice: 1, eyes: 1, volt: 0.5 },
  // The point set to the ground.
  plant: { bx: 0.45, out: 1, two: 1, rx: 0.05, ry: 0.42, rz: -0.44, el: -1.5, ice: 1, eyes: 1, volt: 0.3 },
  // The blade held up beside his face, then slid home.
  calm: { bx: 0.05, by: 0.25, out: 1, rx: 0.1, ry: 0.5, rz: -0.36, az: 1.5, el: 0.5, ice: 0.6, eyes: 1 },
  sheathe: { bx: 0.3, by: 0.3, grip: 1, 'head.x': -0.1, eyes: 0.6 },
};

const cyl = (a: number, b: number, h: number, n = 12) => new THREE.CylinderGeometry(a, b, h, n);
const bone = (x: number, y: number, z: number) => mix(BONE, 0x8d8474, 0.55 * noise(x, y * 0.5, z, 91) * noise(z, x, y, 92) + 0.06);
const hide = (x: number, y: number, z: number) => mix(HIDE, 0x7a5a66, 0.5 * noise(x * 0.6, y * 0.6, z * 0.6, 93));
const hoof = (x: number, y: number, z: number) => mix(HOOF, 0x594438, 0.6 * noise(0, y, x + z, 94));
/** Pale cloth in long folds, ash-dark toward the torn hem. */
const cloth = (hem: number, h: number) => (x: number, y: number, z: number) => {
  const a = Math.atan2(x, z);
  const f = 0.5 + 0.5 * Math.sin(a * 11 + Math.sin(y * 5 + a) * 0.9);
  return mix(ROBE, 0x3e3a4c, (f > 0.7 ? 0.34 : 0.04) + 0.8 * Math.pow(Math.max(0, 1 - (y - hem) / h), 2.2) + 0.06 * noise(x, y, z, 95));
};
const flame = (color: number, opacity: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending });

/** A long bone along -Y with knobs at both ends. */
function shank(s: Sculpt, len: number, r: number, knob = 1.7): Sculpt {
  s.limb([0, 0, 0], [0, -len / 2, 0], r * 1.2, r * 0.82, bone, 10).limb([0, -len / 2, 0], [0, -len, 0], r * 0.82, r * 1.15, bone, 10);
  for (const x of [-1, 1]) s.add(sphere(1, 10, 8), bone, [x * r * 0.62, -0.01, 0], [0, 0, 0], [r * knob * 0.72, r * knob * 0.85, r * knob]).add(sphere(1, 10, 8), bone, [x * r * 0.55, -len + 0.01, 0], [0, 0, 0], [r * knob * 0.66, r * knob * 0.78, r * knob * 0.9]);
  return s;
}

/** A torn sheet: a lathe whose lower edge is ragged and which can be pushed about by `f`. */
function torn(pts: Array<[number, number]>, seg: number, seed: number, rag: number, from = 0, len = Math.PI * 2, f?: (v: THREE.Vector3, u: number) => void): THREE.BufferGeometry {
  const g = lathe(pts, seg, from, len);
  const p = g.getAttribute('position');
  const ys = pts.map((q) => q[1]);
  const [lo, hi] = [Math.min(...ys), Math.max(...ys)];
  const v = V(0, 0, 0);
  for (let i = 0; i < p.count; i++) {
    v.fromBufferAttribute(p, i);
    const u = 1 - (v.y - lo) / (hi - lo);
    const a = Math.atan2(v.x, v.z);
    const k = Math.round(((a + Math.PI) / (Math.PI * 2)) * seg) % seg;
    // Folds deepen downward; at the hem the threads end at different lengths.
    const r = 1 + 0.05 * u * Math.sin(a * 11);
    v.set(v.x * r, v.y + rag * u * u * u * (hash01(96, seed, k) - 0.35) * 2, v.z * r);
    f?.(v, u);
    p.setXYZ(i, v.x, v.y, v.z);
  }
  g.computeVertexNormals();
  return g;
}

function legs(rig: THREE.Object3D): void {
  for (const e of ['f', 'h'] as const)
    for (const [n, s] of [['L', -1], ['R', 1]] as const) {
      const L = LEGS[e];
      const a = shank(new Sculpt(0.6), L.a, 0.046);
      // Shreds of hide still cling to the top of the leg.
      for (let i = 0; i < 9; i++) {
        const l = 0.14 + 0.16 * hash01(107, i, s + 2);
        a.add(new THREE.ConeGeometry(0.038, l, 4).rotateX(Math.PI).translate(0, -l / 2, 0), hide, [s * 0.05, 0.05 - 0.02 * Math.abs(i - 4), (i - 4) * 0.021], [(i - 4) * 0.06, 0, s * 0.1], [0.5, 1, 1.2]);
      }
      const b = shank(new Sculpt(0.6), L.b, 0.036, 1.6);
      if (e === 'f') b.add(sphere(1, 10, 8), bone, [0, 0.03, 0.05], [0, 0, 0], [0.03, 0.06, 0.035]);
      const cn = L.c - 0.13;
      const c = shank(new Sculpt(0.6), cn, 0.028, 1.6);
      if (e === 'h') c.add(sphere(1, 10, 8), bone, [0, 0.05, 0.055], [0.5, 0, 0], [0.026, 0.07, 0.034]);
      c.limb([0, -cn, 0], [0, -L.c + 0.02, -0.05], 0.034, 0.038, bone, 10);
      const h = new Sculpt(0.6).add(cyl(0.055, 0.092, 0.115, 16), hoof, [0, -0.045, -0.035], [0.12, 0, 0], [1, 1, 1.12]).add(cyl(0.05, 0.057, 0.025, 14), bone, [0, 0.02, -0.03]);
      rig.add(a.joint(`${e}a${n}`), b.joint(`${e}b${n}`), c.joint(`${e}c${n}`), h.joint(`${e}d${n}`));
    }
}

/** Spine, ribs, shoulder blades, pelvis - and the hide that has not rotted away. */
function trunk(): THREE.Group {
  const s = new Sculpt(0.56);
  const back = (z: number) => 1.52 + 0.05 * Math.cos((z - 0.1) * 3.4) - 0.05 * Math.max(0, 0.2 - Math.abs(z - 0.2));
  for (let i = 0; i < 17; i++) {
    const z = -0.52 + i * 0.076;
    s.add(sphere(1, 10, 8), bone, [0, back(z), z], [0, 0, 0], [0.05, 0.043, 0.04]);
    s.limb([0, back(z) + 0.02, z], [0, back(z) + (i < 6 ? 0.13 : 0.08), z + 0.035], 0.02, 0.011, bone, 6);
    if (i > 10) for (const q of [-1, 1]) s.limb([0, back(z), z], [q * 0.12, back(z) - 0.01, z], 0.016, 0.01, bone, 6);
  }
  for (let i = 0; i < 11; i++) {
    const z = -0.46 + i * 0.078;
    const w = 0.155 + 0.1 * Math.sin(((i + 1.6) / 12) * Math.PI);
    const d = 0.55 - 0.02 * Math.abs(i - 4) - (i > 7 ? (i - 7) * 0.055 : 0);
    const y = back(z);
    for (const q of [-1, 1]) {
      const pts: P3[] = [[q * 0.03, y, z], [q * w * 0.78, y - 0.05, z + 0.02], [q * w, y - d * 0.45, z + 0.055], [q * w * 0.8, y - d * 0.82, z + 0.05], [q * 0.035, y - d, z - 0.01]];
      s.tube(pts, 0.0175, bone, 16, 6);
    }
  }
  s.limb([0, 1.02, -0.5], [0, 0.96, 0.1], 0.036, 0.024, bone, 8);
  for (const q of [-1, 1]) {
    // Shoulder blade and hip bone.
    s.add(sphere(1, 14, 10), bone, [q * 0.185, 1.44, -0.35], [0.45, 0, q * 0.18], [0.022, 0.19, 0.085]);
    s.add(sphere(1, 14, 10), bone, [q * 0.13, 1.5, 0.6], [-0.5, q * 0.2, q * 0.35], [0.03, 0.1, 0.17]);
    s.limb([q * 0.1, 1.47, 0.6], [q * 0.09, 1.38, 0.86], 0.034, 0.026, bone, 8);
  }
  // The hide: over the back and flanks, eaten away below.
  const g = new THREE.SphereGeometry(1, 60, 30, 0, Math.PI * 2, 0, Math.PI * 0.55).toNonIndexed();
  const p = g.getAttribute('position');
  const keep: number[] = [];
  for (let i = 0; i < p.count; i += 3) {
    const c = [0, 1, 2].map((k) => V(p.getX(i + k), p.getY(i + k), p.getZ(i + k)));
    const m = c[0].clone().add(c[1]).add(c[2]).divideScalar(3);
    const a = Math.atan2(m.x, m.z);
    if (m.y < 0.48 + 0.24 * Math.sin(m.z * 7 + Math.sign(m.x)) + 0.14 * Math.sin(m.z * 17 + a)) continue;
    for (const q of c) keep.push(q.x * 0.235, q.y * 0.3 + 1.345, q.z * 0.72 + 0.17);
  }
  const h = new THREE.BufferGeometry();
  h.setAttribute('position', new THREE.Float32BufferAttribute(keep, 3));
  h.computeVertexNormals();
  s.add(h, hide);
  // Deep inside, something still burns.
  const j = s.joint('trunk');
  for (const [r, o] of [[0.07, 0.5], [0.16, 0.2]]) {
    const m = new THREE.Mesh(sphere(r, 14, 10), flame(0x7a4cff, o));
    m.position.set(0, 1.24, -0.12);
    m.scale.z = 1.5;
    j.add(m);
  }
  return j;
}

/** Locks of mane or tail: black, their ends the red of embers. */
const lock = (k: number) => (_x: number, y: number) => mix(0x1b1420, 0xd03a1c, Math.max(0, Math.min(1, (-y - k * 0.35) / (k * 0.65))));

/** The horse's neck in three pieces, its skull and jaw. */
function neck(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'horse';
  let on: THREE.Object3D = root;
  for (let i = 0; i < NECK; i++) {
    const s = new Sculpt(0.58);
    for (let k = 0; k < 2; k++) {
      const y = 0.05 + k * 0.1;
      s.add(sphere(1, 12, 8), bone, [0, y, 0], [0, 0, 0], [0.066 - i * 0.006, 0.058, 0.074 - i * 0.004]).limb([0, y, 0.03], [0, y + 0.04, 0.125], 0.022, 0.01, bone, 6);
      for (const q of [-1, 1]) s.limb([0, y, 0], [q * 0.105, y - 0.045, 0.01], 0.022, 0.01, bone, 6);
    }
    s.add(new THREE.CylinderGeometry(0.085 - i * 0.008, 0.11 - i * 0.01, 0.23, 14, 5, true, -1.0, 2.0), hide, [0, 0.1, 0.01], [0, 0, 0], [1, 1, 1.25]);
    const j = s.joint('n' + i, i ? [0, 0.2, 0] : [0, 1.5, -0.5]);
    if (!i) j.scale.setScalar(1.12);
    on.add(j);
    on = j;
    for (let k = 0; k < 3; k++) {
      const m = new Sculpt(0.75);
      for (let q = 0; q < 5; q++) {
        const [x, l] = [(q - 2) * 0.018, 0.26 + 0.16 * hash01(97, i * 3 + k, q)];
        m.add(new THREE.ConeGeometry(0.024, l, 5, 6).rotateX(Math.PI).translate(0, -l / 2, 0), lock(l), [x, 0, 0], [-0.2 * hash01(98, i * 3 + k, q), 0, (q - 2) * 0.16]);
      }
      on.add(m.joint(`mane${i}${k}`, [0, 0.03 + k * 0.07, 0.11 - i * 0.006]));
    }
  }
  // The skull (its long axis along -Z).
  const s = new Sculpt(0.6)
    .add(sphere(1, 18, 14), bone, [0, 0.03, -0.02], [0, 0, 0], [0.088, 0.09, 0.13])
    .limb([0, 0.028, -0.08], [0, -0.012, -0.42], 0.074, 0.042, bone, 14)
    .add(sphere(1, 14, 10), bone, [0, -0.012, -0.42], [0, 0, 0], [0.046, 0.036, 0.05])
    .add(sphere(1, 10, 8), 0x120c14, [0, 0.022, -0.44], [0.25, 0, 0], [0.024, 0.014, 0.034]);
  for (const q of [-1, 1]) {
    s.add(sphere(1, 14, 10), bone, [q * 0.07, 0.04, -0.1], [0, q * 0.3, 0], [0.03, 0.052, 0.062])
      .add(sphere(1, 12, 10), 0x0d0810, [q * 0.088, 0.04, -0.115], [0, q * 0.25, 0], [0.018, 0.035, 0.042])
      .limb([q * 0.075, -0.005, -0.08], [q * 0.05, -0.03, -0.27], 0.018, 0.012, bone, 6)
      .add(new THREE.ConeGeometry(0.032, 0.14, 7), hide, [q * 0.062, 0.145, 0.045], [0.25, 0, q * -0.32], [1, 1, 0.55]);
    for (let i = 0; i < 6; i++) s.add(new THREE.BoxGeometry(0.013, 0.03, 0.019), 0xd8caa4, [q * (0.034 - (i > 3 ? (i - 3) * 0.006 : 0)), -0.055, -0.23 - i * 0.023 - (i > 3 ? 0.055 : 0)]);
  }
  // Half a face of hide.
  s.add(new THREE.SphereGeometry(1, 24, 12, Math.PI * 0.42, Math.PI * 1.15, 0.15, 1.35), hide, [0, 0.03, -0.075], [0.25, 0, 0], [0.093, 0.098, 0.17]);
  const skull = s.joint('skull', [0, 0.2, -0.01]);
  const jaw = new Sculpt(0.6);
  for (const q of [-1, 1]) {
    jaw.add(sphere(1, 12, 8), bone, [q * 0.062, -0.05, 0.0], [0, 0, 0], [0.014, 0.07, 0.055]).limb([q * 0.06, -0.09, -0.02], [q * 0.022, -0.06, -0.4], 0.022, 0.014, bone, 8);
    for (let i = 0; i < 6; i++) jaw.add(new THREE.BoxGeometry(0.012, 0.026, 0.018), 0xd8caa4, [q * (0.034 - i * 0.002), -0.048 - 0.0 * i, -0.22 - i * 0.03]);
  }
  skull.add(jaw.joint('jaw', [0, -0.03, 0.02]));
  const eyes = new THREE.Group();
  eyes.name = 'skullEyes';
  for (const q of [-1, 1]) for (const [r, c, o] of [[0.017, 0xfff0a0, 1], [0.034, 0xffa020, 0.5], [0.06, 0x8a4cff, 0.22]]) {
    const m = new THREE.Mesh(sphere(r, 10, 8), flame(c, o));
    m.position.set(q * 0.099, 0.04, -0.12);
    eyes.add(m);
  }
  skull.add(eyes);
  skull.scale.setScalar(1.3);
  on.add(skull);
  return root;
}

/** The sword along -Z from its guard (the hilt behind it); nothing but the scabbard shares its line. */
function sword(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'sword';
  const s = new Sculpt(0.72);
  const n = 16;
  for (let i = 0; i < n; i++) {
    // A shallow curve, the edge below.
    const [u, v] = [i / n, (i + 1) / n];
    const c = (k: number) => 0.075 * k * k;
    const w = i === n - 1 ? 0.004 : 0.017;
    s.limb([0, c(u), -u * BLADE], [0, c(v), -v * BLADE], 0.017, w, (_x, y) => (y - c(u) < -0.004 ? 0xffffff : mix(STEEL, 0x8fa4b8, 0.5)), 4);
  }
  s.limb([0, 0, 0.02], [0, -0.012, 0.3], 0.021, 0.019, (x, _y, z) => (Math.sin(z * 120 + Math.sign(x) * 1.5) > 0.1 ? 0x241c28 : 0xe8dcc0), 10);
  s.add(cyl(0.06, 0.06, 0.012, 20).rotateX(Math.PI / 2), 0x4a3a2a, [0, 0, 0.01]).add(sphere(0.024, 10, 8), 0xc08a3a, [0, -0.012, 0.31]);
  g.add(s.joint('steel'));
  for (const [r, o] of [[0.03, 0.55], [0.075, 0.2]]) {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.4, r, BLADE * 1.02, 10, 1), flame(0x8fe8ff, o));
    m.rotation.x = -Math.PI / 2 + 0.065;
    m.position.set(0, 0.03, -BLADE / 2);
    m.name = 'chill' + (r > 0.05 ? 1 : 0);
    g.add(m);
  }
  return g;
}

/** The old man, from the waist up, and the robe that covers where he and the horse are one. */
function man(): THREE.Group {
  const root = new THREE.Group();
  root.name = 'man';
  const skirt = new Sculpt(0.6).add(
    torn([[0.15, 0.02], [0.19, -0.1], [0.27, -0.3], [0.33, -0.62]], 72, 1, 0.12, 0, Math.PI * 2, (v, u) => {
      // Longer behind: it lies over the horse's back.
      if (v.z > 0) {
        v.z *= 1 + u * 1.9;
        v.y += u * 0.27 * Math.min(1, v.z * 2.2);
      }
      v.x *= 1 + 0.1 * u;
    }),
    cloth(-0.7, 0.6),
  );
  root.add(skirt.joint('skirt', [0, 1.6, -0.44]));
  const t = new Sculpt(0.58);
  t.add(cyl(0.125, 0.14, 0.22, 24), cloth(-0.6, 0.6), [0, 0.1, 0], [0, 0, 0], [1.05, 1, 0.8])
    .add(torn([[0.135, 0.16], [0.18, 0.3], [0.205, 0.42], [0.15, 0.53], [0.07, 0.56]], 44, 2, 0), cloth(-0.6, 0.7), [0, 0, 0], [0, 0, 0], [1.12, 1, 0.76])
    // Bare breastbone and ribs in the open collar.
    .add(sphere(1, 18, 12), (x, y) => (Math.sin(y * 95) > 0.72 && Math.abs(x) > 0.014 ? 0x8a6248 : SKIN), [0, 0.4, -0.068], [0, 0, 0], [0.098, 0.19, 0.106])
    .limb([0, 0.5, 0.0], [0, 0.63, -0.045], 0.052, 0.046, SKIN, 12);
  for (const q of [-1, 1]) {
    // Collar, collar bones, cords of the neck.
    t.limb([q * 0.1, 0.55, 0.0], [q * 0.012, 0.18, -0.135], 0.03, 0.022, mix(ROBE, 0x8a879a, 0.35), 8).limb([q * 0.02, 0.5, -0.115], [q * 0.11, 0.525, -0.06], 0.012, 0.01, SKIN, 6).limb([q * 0.034, 0.62, -0.06], [q * 0.012, 0.5, -0.095], 0.011, 0.01, SKIN, 6);
  }
  // The sash: wound many times, knotted at the back.
  for (let i = 0; i < 5; i++) t.add(new THREE.TorusGeometry(0.147 + 0.004 * (i % 2), 0.02, 8, 36).rotateX(Math.PI / 2), mix(SASH, 0xe0922c, 0.25 + 0.5 * hash01(99, i)), [0, 0.005 + i * 0.027, 0], [0.05 * (hash01(100, i) - 0.5), 0, 0.09 * (hash01(101, i) - 0.5)], [1.06, 1, 0.84]);
  t.add(sphere(1, 12, 8), SASH, [0, 0.06, 0.14], [0, 0, 0], [0.06, 0.05, 0.035]);
  const chest = t.joint('chest', [0, 1.6, -0.44]);
  root.add(chest);
  const ends = new Sculpt(0.62);
  for (const q of [-1, 1]) ends.add(new THREE.PlaneGeometry(0.075, 0.62, 2, 12).translate(q * 0.05, -0.31, 0), (_x, y) => mix(SASH, 0x4a1c14, -y * 1.3), [0, 0, 0], [0, 0, q * 0.12]);
  chest.add(ends.joint('ends', [0, 0.05, 0.16]));

  // The head: gaunt, bald above, a fringe tied into a thin queue, brows and beard like threads of snow.
  const h = new Sculpt(0.62)
    .add(sphere(1, 28, 20), (x, y, z) => (z < -0.05 && y > 0.14 && Math.sin(y * 210) > 0.78 && Math.abs(x) < 0.055 ? 0x8a6248 : SKIN), [0, 0.12, 0.005], [0, 0, 0], [0.08, 0.105, 0.1])
    .add(sphere(1, 18, 12), SKIN, [0, 0.055, -0.045], [0, 0, 0], [0.057, 0.075, 0.058])
    .add(sphere(1, 10, 8), SKIN, [0, 0.0, -0.08], [0, 0, 0], [0.026, 0.024, 0.024])
    .limb([0, 0.12, -0.096], [0, 0.066, -0.13], 0.011, 0.018, SKIN, 8)
    .add(new THREE.BoxGeometry(0.05, 0.004, 0.01), 0x4a2a22, [0, 0.028, -0.1]);
  for (const q of [-1, 1]) {
    h.add(sphere(1, 12, 8), 0x5e4034, [q * 0.034, 0.108, -0.082], [0, 0, q * 0.1], [0.025, 0.014, 0.013])
      .add(sphere(1, 12, 8), SKIN, [q * 0.046, 0.076, -0.07], [0, 0, 0], [0.022, 0.017, 0.022])
      .add(sphere(1, 12, 8), 0x7e5a46, [q * 0.044, 0.045, -0.066], [0, 0, q * 0.3], [0.014, 0.024, 0.018])
      .add(sphere(1, 12, 8), SKIN, [q * 0.083, 0.09, 0.01], [0, q * 0.4, 0], [0.011, 0.034, 0.022])
      // Brows that hang past the cheeks.
      .tube([[q * 0.012, 0.128, -0.104], [q * 0.042, 0.142, -0.1], [q * 0.078, 0.122, -0.078], [q * 0.095, 0.06, -0.068], [q * 0.098, 0.0, -0.072]], 0.0065, HAIR, 16, 5)
      // Moustache.
      .tube([[q * 0.006, 0.044, -0.122], [q * 0.032, 0.034, -0.112], [q * 0.05, -0.02, -0.096], [q * 0.052, -0.09, -0.095]], 0.006, HAIR, 14, 5)
      .add(sphere(1, 12, 10), HAIR, [q * 0.07, 0.085, 0.042], [0, 0, 0], [0.02, 0.05, 0.045]);
  }
  h.add(sphere(1, 16, 10), HAIR, [0, 0.085, 0.075], [0, 0, 0], [0.07, 0.055, 0.036]).add(cyl(0.012, 0.016, 0.05, 8), SASH, [0, 0.13, 0.115], [0.9, 0, 0]).tube([[0, 0.14, 0.13], [0, 0.17, 0.17], [0, 0.12, 0.215], [0, 0.0, 0.225]], 0.014, HAIR, 14, 6);
  const head = h.joint('head', [0, 0.62, -0.04]);
  chest.add(head);
  let on: THREE.Object3D = head;
  for (let i = 0; i < BEARD; i++) {
    const [w, l] = [0.03 * (1 - i / (BEARD + 0.6)), 0.095];
    const b = new Sculpt(0.72);
    for (let q = -2; q <= 2; q++) b.limb([q * w * 0.45, 0.01, 0], [q * w * 0.36, -l, 0.004 * q], w * 0.42, w * 0.33, q % 2 ? HAIR : 0xcfccd0, 5);
    const j = b.joint('bd' + i, i ? [0, -l, 0] : [0, -0.008, -0.098]);
    on.add(j);
    on = j;
  }
  const eyes = new THREE.Group();
  eyes.name = 'eyes';
  for (const q of [-1, 1]) for (const [w, hh, c, o] of [[0.017, 0.0045, 0xffffff, 1], [0.026, 0.012, 0xbfe8ff, 0.55], [0.05, 0.02, 0x6a5cff, 0.18]]) {
    const m = new THREE.Mesh(sphere(1, 12, 8), flame(c, o));
    m.scale.set(w, hh, 0.006);
    m.position.set(q * 0.034, 0.107, -0.096);
    m.rotation.z = q * 0.12;
    eyes.add(m);
  }
  head.add(eyes);

  for (const [n, q] of [['L', -1], ['R', 1]] as const) {
    const up = new Sculpt(0.6).add(sphere(0.066, 14, 10), cloth(-1, 1)).limb([0, 0, 0], [0, -UPPER, 0], 0.034, 0.028, SKIN, 10);
    up.add(torn([[0.062, 0.02], [0.085, -0.14], [0.115, -UPPER - 0.02]], 26, 3 + q, 0.03), cloth(-0.75, 0.6));
    const lo = new Sculpt(0.62).add(sphere(0.031, 10, 8), SKIN).limb([0, 0, 0], [0, -FORE + 0.03, 0], 0.029, 0.021, SKIN, 10);
    // The sleeve hangs open from the forearm, eaten away at the end.
    lo.add(torn([[0.1, 0.05], [0.12, -0.06], [0.14, -0.17]], 26, 6 + q, 0.07, 0, Math.PI * 2, (v, u) => (v.z += u * 0.07)), cloth(-0.2, 0.26));
    lo.add(sphere(1, 12, 8), SKIN, [0, -FORE + 0.005, 0], [0, 0, 0], [0.026, 0.038, 0.032]);
    for (let i = 0; i < 4; i++) lo.tube([[(i - 1.5) * 0.014, -FORE - 0.02, -0.018], [(i - 1.5) * 0.014, -FORE - 0.055, -0.028], [(i - 1.5) * 0.013, -FORE - 0.062, 0.008]], 0.0085, SKIN, 6, 5);
    chest.add(up.joint('up' + n), lo.joint('lo' + n));
  }
  const sc = new Sculpt(0.62);
  for (let i = 0; i < 12; i++) {
    const c = (k: number) => 0.075 * k * k;
    const [u, v] = [i / 12, (i + 1) / 12];
    sc.limb([0, c(u), -u * (BLADE + 0.04)], [0, c(v), -v * (BLADE + 0.04)], 0.029, 0.028, i % 4 === 3 ? 0xc08a3a : 0x5a1f1a, 10);
  }
  sc.add(sphere(0.032, 10, 8), 0xc08a3a, [0, 0.075, -BLADE - 0.04]);
  chest.add(sc.joint('sheath'), sword());

  // Ghost fire drifting round his shoulders.
  const ring = new THREE.Group();
  ring.name = 'ghosts';
  for (let i = 0; i < FLAMES; i++) {
    const f = new THREE.Group();
    f.name = 'gh' + i;
    for (const [r, l, c, o] of [[0.066, 0.28, 0x5a28a8, 0.5], [0.053, 0.24, 0x130820, 0.88], [0.018, 0.09, 0x9a3ab8, 0.7]]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 10).applyMatrix4(new THREE.Matrix4().makeScale(1, l / r / 2, 1)), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, depthWrite: false }));
      m.renderOrder = f.children.length + 1;
      const p = m.geometry.getAttribute('position');
      // (Drawn out into a tongue above.)
      for (let k = 0; k < p.count; k++) {
        const y = p.getY(k);
        const w = y > 0 ? 1 - (y / (l / 2)) * 0.85 : 1;
        p.setXYZ(k, p.getX(k) * w, y > 0 ? y * 1.7 : y, p.getZ(k) * w);
      }
      f.add(m);
    }
    ring.add(f);
  }
  root.add(ring);
  return root;
}

/** Black lightning crawling over it: jagged strips that jump to a new place many times a second. */
function volts(): THREE.Group {
  const g = new THREE.Group();
  g.name = 'volts';
  for (let i = 0; i < 6; i++) {
    const b = new THREE.Group();
    b.name = 'vt' + i;
    b.add(jag(1, 0.075, 0x5a40ff, true, i), jag(1, 0.026, 0x0a0620, false, i));
    g.add(b);
  }
  return g;
}

/** A jagged strip from the origin along -Z, `len` long (two crossed ribbons). */
export function jag(len: number, w: number, color: number, lit: boolean, seed: number, swing = 0.13): THREE.Mesh {
  const n = Math.max(5, Math.round(len / 1.1));
  const at = (i: number): P3 => (i === 0 || i === n ? [0, 0, (-len * i) / n] : [(hash01(102, seed, i) - 0.5) * swing * 2, (hash01(103, seed, i) - 0.5) * swing * 2, (-len * (i + (hash01(104, seed, i) - 0.5) * 0.6)) / n]);
  const pos: number[] = [];
  for (let i = 0; i < n; i++) {
    const [a, b] = [at(i), at(i + 1)];
    const wide = (k: number) => w * (0.35 + 0.65 * Math.sin((Math.PI * (k + 0.4)) / (n + 0.8)));
    for (const [ux, uy] of [[1, 0], [0, 1]]) {
      const p = (q: P3, k: number, s: number): P3 => [q[0] + ux * s * wide(k), q[1] + uy * s * wide(k), q[2]];
      for (const v of [p(a, i, -1), p(a, i, 1), p(b, i + 1, 1), p(a, i, -1), p(b, i + 1, 1), p(b, i + 1, -1)]) pos.push(...v);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  return new THREE.Mesh(g, lit ? flame(color, 0.6) : new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95, side: THREE.DoubleSide, depthWrite: false }));
}

export function buildElder(): THREE.Group {
  const root = new THREE.Group();
  const rig = new THREE.Group();
  rig.name = 'rig';
  root.add(rig);
  const hull = new THREE.Group();
  hull.name = 'hull';
  rig.add(hull);
  legs(rig);
  hull.add(trunk(), neck(), man());
  let on: THREE.Object3D = hull;
  for (let i = 0; i < TAIL; i++) {
    const m = new Sculpt(0.72);
    const w = 0.03 + 0.028 * Math.sin(((i + 0.6) / TAIL) * Math.PI);
    for (let q = 0; q < 7; q++) {
      const a = (q / 7) * Math.PI * 2;
      const l = 0.19 + (i === TAIL - 1 ? 0.12 * hash01(105, q) : 0.02);
      m.limb([Math.cos(a) * w * 0.6, Math.sin(a) * w * 0.6, 0], [Math.cos(a) * w * 0.7, Math.sin(a) * w * 0.7, l], w * 0.55, i === TAIL - 1 ? 0.002 : w * 0.6, mix(q % 2 ? 0x1b1420 : 0x2e1a24, q % 2 ? 0xd03a1c : 0x9a2418, Math.max(0, (i - 1) / (TAIL - 2))), 5);
    }
    const j = m.joint('tl' + i, i ? [0, 0, 0.175] : [0, 1.5, 0.78]);
    on.add(j);
    on = j;
  }
  hull.add(volts());
  const glow = new THREE.Group();
  glow.name = 'glow';
  for (const [r, o] of [[0.75, 0.5], [1.05, 0.28], [1.5, 0.14]]) {
    const m = new THREE.Mesh(sphere(r, 24, 16), flame(0xb050ff, o));
    m.scale.set(0.75, 0.85, 1.1);
    m.position.y = 1.35;
    glow.add(m);
  }
  hull.add(glow);
  rig.userData.form = 1;
  return root;
}

/** 0 = nothing but the horse, 1 = the old man. */
export function setForm(mesh: THREE.Group, form: 0 | 1): void {
  (mesh.userData.joints as Record<string, THREE.Object3D>).rig.userData.form = form;
}
export const formOf = (mesh: THREE.Group): number => (mesh.userData.joints as Record<string, THREE.Object3D>).rig.userData.form as number;

const AHEAD = V(0, 0, -1);
/** Shoulders, and where the scabbard hangs (in the trunk's frame): its mouth at his left hip, its end behind him. */
const SHOULDER = V(0.175, 0.48, 0);
const MOUTH = V(-0.13, 0.08, -0.13);
const SHEATH = new THREE.Quaternion().setFromUnitVectors(AHEAD, V(-0.34, -0.42, 1).normalize());

export function poseElder(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number): void {
  const v = (n: string) => p[n] ?? 0;
  const form = j.rig.userData.form as number;
  j.horse.visible = !form;
  j.man.visible = !!form;
  const air = Math.min(1, v('air'));
  const go = Math.max(air, Math.min(1, speed / 5));
  const run = Math.max(air, Math.min(1, speed / 14), v('stretch') * go);
  // (In the air it gallops on nothing.)
  const w = air > 0.5 ? t * 11 : walk;
  const pitch = v('pitch') + go * (0.035 + 0.05 * run) * Math.sin(w + 0.9);
  const up = v('up') + go * (0.02 + 0.06 * run) * Math.sin(w * 1 + 2.4) + 0.008 * Math.sin(t * 1.7);
  const pivot = v('pitch') >= 0 ? HAUNCH : WITHERS;
  // The hull turns about its haunches (or withers, when it bucks).
  const R = new THREE.Quaternion().setFromEuler(new THREE.Euler(pitch, 0, v('tilt')));
  const move = (q: THREE.Vector3, lift = 1) => q.clone().sub(pivot).applyQuaternion(R).add(pivot).add(V(0, up * lift, 0));
  j.hull.quaternion.copy(R);
  j.hull.position.copy(move(V(0, 0, 0)));

  const swing = 0.17 + 0.42 * run;
  for (const e of ['f', 'h'] as const)
    for (const [n, s] of [['L', -1], ['R', 1]] as const) {
      const L = LEGS[e];
      const ph = w + (e === 'f' ? 2.7 : 0) + (s > 0 ? 0.75 + 1.4 * (1 - run) : 0);
      const lift = go * Math.max(0, Math.cos(ph));
      const off = e === 'f' ? v('pitch') > 0 : v('pitch') < 0;
      let foot = V(s * (L.root.x - 0.01), ANKLE, L.z);
      // The pair that has left the ground goes with the body.
      if (off) foot = move(foot, 0);
      // One front hoof scrapes while the head is down.
      const paw = e === 'f' && s > 0 && !form && go < 0.2 ? Math.min(1, v('nx') * 1.6) * Math.max(0, Math.sin(t * 6)) : 0;
      foot.y += v(e + 'y') + lift * (0.16 + 0.2 * run) + paw * 0.16 + (off ? 0 : Math.max(0, up) * 0.4);
      foot.z += v(e + 'z') - go * swing * Math.sin(ph) - paw * 0.1;
      foot.y = Math.max(ANKLE, foot.y);
      const fold = v(e + 'c') + (lift * (0.7 + 0.5 * run) + paw * 0.7) * L.fold + go * 0.35 * Math.sin(ph) * -0.6;
      const knee = foot.clone().add(V(0, Math.cos(fold) * L.c, -Math.sin(fold) * L.c));
      const root = move(V(s * L.root.x, L.root.y, L.root.z));
      const end = reach(j[`${e}a${n}`], j[`${e}b${n}`], root, knee, L.a, L.b, V(L.pole.x * s, 0, L.pole.z));
      const c = j[`${e}c${n}`];
      c.position.copy(end);
      c.rotation.set(-fold, 0, 0);
      const h = j[`${e}d${n}`];
      h.position.copy(end).add(V(0, -Math.cos(fold) * (L.c - 0.015), Math.sin(fold) * (L.c - 0.015)));
      h.rotation.set(-fold * 1.35, 0, 0);
    }

  for (let i = 0; i < TAIL; i++) j['tl' + i].rotation.set((i ? 0.16 : 0.75) * (1 - 0.75 * run) + Math.sin(t * 2.1 - i * 0.6) * 0.06 + go * 0.08 * Math.sin(w - i * 0.7), Math.sin(t * 1.4 - i * 0.5) * 0.09, 0);

  // The horse's neck: raised and arched; lowered and stretched out when it runs.
  const nx = v('nx') + go * 0.12 * Math.sin(w + 1.2) + 0.03 * Math.sin(t * 1.3);
  if (!form) {
    for (let i = 0; i < NECK; i++) {
      j['n' + i].rotation.set((i === 0 ? -0.42 : i === 1 ? 0.06 : -0.16) - nx * 0.4 - pitch * (i ? 0 : 0.5), 0, 0);
      for (let k = 0; k < 3; k++) j[`mane${i}${k}`].rotation.set(-0.75 - 0.55 * run - nx * 0.2 + Math.sin(t * 3 - i - k * 0.8) * 0.12, 0, Math.sin(t * 2.2 - i * 2 - k) * 0.1);
    }
    j.skull.rotation.set(-0.12 + nx * 0.95 + pitch * 0.15, 0.08 * Math.sin(t * 0.8), 0);
    j.jaw.rotation.x = -v('jaw') * 0.7;
  } else {
    const lean = v('bx') + run * 0.14;
    const chest = j.chest;
    chest.rotation.set(-lean - pitch * 0.6 + 0.012 * Math.sin(t * 1.7), v('by'), 0, 'YXZ');
    j.skirt.rotation.x = -pitch * 0.4 + 0.05 * run;
    j.ends.rotation.x = -0.35 - run * 0.8 + Math.sin(t * 2.3) * 0.08;
    j.head.rotation.set(lean * 0.72 + v('head.x') * 0.6, -v('by') * 0.85 + 0.05 * Math.sin(t * 0.6), 0, 'YXZ');
    for (let i = 0; i < BEARD; i++) j['bd' + i].rotation.set((i ? 0.04 : -0.1 + lean * 0.35) + run * 0.2 + Math.sin(t * 1.9 - i * 0.7) * 0.06, 0, Math.sin(t * 1.3 - i * 0.6) * 0.05);
    const drawn = v('out') > 0.4;
    // Drawn, the blade follows his hand; otherwise it lies in the scabbard.
    const sw = j.sword;
    const hand = drawn ? V(v('rx'), v('ry'), v('rz')) : v('grip') > 0.3 ? MOUTH.clone().add(V(0.035, 0.05, -0.17)) : V(0.27, 0.0, -0.13 + 0.02 * Math.sin(t * 1.7));
    j.sheath.position.copy(MOUTH);
    j.sheath.quaternion.copy(SHEATH);
    if (drawn) {
      sw.quaternion.setFromEuler(new THREE.Euler(v('el') + lean * 0.75, v('az') - v('by') * 0.6, 0, 'YXZ'));
      sw.position.copy(hand).add(V(0, 0, -0.1).applyQuaternion(sw.quaternion));
    } else {
      sw.quaternion.copy(SHEATH);
      sw.position.copy(MOUTH);
    }
    const left = drawn && v('two') > 0.5 ? hand.clone().add(V(0, 0, 0.12).applyQuaternion(sw.quaternion)) : drawn ? MOUTH.clone().add(V(-0.03, 0.03, 0.05)) : MOUTH.clone().add(V(-0.02, 0.0, 0.07));
    for (const [n, s, to] of [['L', -1, left], ['R', 1, hand]] as const) {
      const a = V(SHOULDER.x * s, SHOULDER.y, SHOULDER.z);
      reach(j['up' + n], j['lo' + n], a, to.clone(), UPPER, FORE, V(s * 1, -0.6, 0.7));
    }
    const ice = drawn ? v('ice') : 0;
    for (const k of [0, 1]) {
      j['chill' + k].visible = ice > 0.05;
      const q = 0.6 + 0.4 * ice + 0.12 * Math.sin(t * 31 + k);
      j['chill' + k].scale.set(q, 1, q);
    }
    const e = Math.max(0.001, 0.25 + 0.95 * Math.min(1, v('eyes')));
    j.eyes.scale.set(1, 1, 1);
    j.eyes.children.forEach((m, i) => {
      const [bw, bh] = [[0.017, 0.0045], [0.026, 0.012], [0.05, 0.02]][i % 3];
      m.scale.set(bw * (i % 3 ? e : 1), bh * e, 0.006);
    });
    for (let i = 0; i < FLAMES; i++) {
      const a = (i / FLAMES) * Math.PI * 2 + t * 0.55;
      const f = j['gh' + i];
      const fl = 0.85 + 0.3 * Math.sin(t * 7 + i * 2.1);
      f.position.set(Math.cos(a) * 0.47, 2.06 + 0.13 * Math.sin(a) + 0.07 * Math.sin(t * 1.6 + i * 1.7) - lean * 0.15, -0.42 - lean * 0.2 + Math.sin(a) * 0.4);
      f.scale.set(0.8 + 0.35 * Math.sin(i * 2.7), fl * (0.8 + 0.3 * Math.sin(i * 1.9)), 1);
      f.rotation.set(0.35 + run * 0.9, 0, -Math.cos(a) * 0.5);
    }
  }

  const volt = v('volt');
  for (let i = 0; i < 6; i++) {
    const b = j['vt' + i];
    const beat = Math.floor(t * 11 + i * 0.37);
    const h = (k: number) => hash01(106, i, beat, k);
    b.visible = volt > 0.1 && h(0) < volt * 0.75;
    if (!b.visible) continue;
    b.position.set((h(1) - 0.5) * 0.5, 0.5 + h(2) * 1.2, -0.7 + h(3) * 1.5);
    b.rotation.set((h(4) - 0.5) * 2.4, h(5) * 6.3, 0);
    b.scale.setScalar(0.5 + h(6) * 0.8);
  }
  const g = v('glow');
  j.glow.visible = g > 0.02;
  j.glow.scale.setScalar(Math.max(0.01, g * (0.92 + 0.08 * Math.sin(t * 23))));
}
