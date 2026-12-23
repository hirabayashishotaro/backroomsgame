/**
 * The bosses' bodies, sculpted in code. Each is a group of a few merged,
 * vertex-coloured joints (light baked in: the game's materials are unlit),
 * facing -Z with its feet at y = 0. `applyPose` turns named joints.
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { BOSSES, type BossId } from './bossDefs';

type Paint = number | ((x: number, y: number, z: number) => number);

const L = new THREE.Vector3(0.38, 0.8, -0.46).normalize();
const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Collects shapes into one mesh; colours are chosen per triangle, light per corner. */
class Sculpt {
  private pos: number[] = [];
  private col: number[] = [];
  private out: number[] = [];

  constructor(private ambient = 0.6, private outline = 0) {}

  add(geo: THREE.BufferGeometry, paint: Paint, at: [number, number, number] = [0, 0, 0], rot: [number, number, number] = [0, 0, 0], scale: [number, number, number] = [1, 1, 1], line = true): this {
    const g = geo.index ? geo.toNonIndexed() : geo;
    g.applyMatrix4(new THREE.Matrix4().compose(V(...at), new THREE.Quaternion().setFromEuler(new THREE.Euler(...rot)), V(...scale)));
    const p = g.getAttribute('position');
    const n = g.getAttribute('normal');
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i += 3) {
      const [cx, cy, cz] = [0, 1, 2].map((k) => (p.getComponent(i, k) + p.getComponent(i + 1, k) + p.getComponent(i + 2, k)) / 3);
      c.setHex(typeof paint === 'number' ? paint : paint(cx, cy, cz));
      for (let k = 0; k < 3; k++) {
        const j = i + k;
        const lit = this.ambient + (1 - this.ambient) * Math.max(0, n.getX(j) * L.x + n.getY(j) * L.y + n.getZ(j) * L.z) * 1.15;
        this.pos.push(p.getX(j), p.getY(j), p.getZ(j));
        this.col.push(Math.min(1, c.r * lit), Math.min(1, c.g * lit), Math.min(1, c.b * lit));
        if (this.outline && line) this.out.push(p.getX(j) + n.getX(j) * this.outline, p.getY(j) + n.getY(j) * this.outline, p.getZ(j) + n.getZ(j) * this.outline);
      }
    }
    if (g !== geo) g.dispose();
    geo.dispose();
    return this;
  }

  /** A round limb along points. */
  tube(pts: Array<[number, number, number]>, r: number, paint: Paint, seg = 10, sides = 7, line = true): this {
    return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((q) => V(...q))), seg, r, sides), paint, undefined, undefined, undefined, line);
  }

  /** A straight tapering limb from a to b. */
  limb(a: [number, number, number], b: [number, number, number], ra: number, rb: number, paint: Paint, sides = 8, line = true): this {
    const d = V(...b).sub(V(...a));
    const g = new THREE.CylinderGeometry(rb, ra, d.length(), sides, 3);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d.clone().normalize()));
    return this.add(g, paint, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2], undefined, undefined, line);
  }

  /** One coin lying on a surface: a bright face in a darker rim, tipped a little so that it catches the light. */
  coin(p: THREE.Vector3, n: THREE.Vector3, r: number, seed: number): void {
    const k = 8;
    const h = (i: number) => hash01(41, seed, i);
    const N = n.clone().add(V(h(0) - 0.5, h(1) - 0.5, h(2) - 0.5).multiplyScalar(0.55)).normalize();
    const U = V(0, 1, 0).cross(N);
    if (U.lengthSq() < 0.01) U.set(1, 0, 0);
    U.normalize();
    const W = N.clone().cross(U);
    const lit = this.ambient + (1 - this.ambient) * Math.max(0, N.dot(L)) * 1.15 + Math.pow(Math.max(0, N.dot(L)), 14) * 0.45;
    const c = new THREE.Color(mix(0xd9992a, 0xf7cf5e, h(3)));
    const at = (a: number, q: number, up: number) => p.clone().addScaledVector(U, Math.cos(a) * q).addScaledVector(W, Math.sin(a) * q).addScaledVector(N, up);
    const tri = (a: THREE.Vector3, b: THREE.Vector3, d: THREE.Vector3, s: number) => {
      for (const v of [a, b, d]) {
        this.pos.push(v.x, v.y, v.z);
        this.col.push(Math.min(1, c.r * s), Math.min(1, c.g * s), Math.min(1, c.b * s));
      }
    };
    const t = r * 0.16;
    const mid = at(0, 0, t);
    for (let i = 0; i < k; i++) {
      const [a, b] = [(i / k) * Math.PI * 2, ((i + 1) / k) * Math.PI * 2];
      const [i0, i1, o0, o1] = [at(a, r * 0.74, t), at(b, r * 0.74, t), at(a, r, t), at(b, r, t)];
      tri(mid, i0, i1, lit);
      tri(i0, o0, o1, lit * 0.74);
      tri(i0, o1, i1, lit * 0.74);
      const [d0, d1] = [at(a, r, -t), at(b, r, -t)];
      tri(o0, d0, d1, lit * 0.42);
      tri(o0, d1, o1, lit * 0.42);
    }
  }

  /** Cover a tapering limb with rows of coins laid like scales. */
  coinLimb(a: [number, number, number], b: [number, number, number], ra: number, rb: number, r = 0.1, base = 0x4a3210): this {
    this.limb(a, b, ra * 0.97, rb * 0.97, base, 10);
    const A = V(...a);
    const D = V(...b).sub(A);
    const len = D.length();
    const N = D.clone().normalize();
    const U = V(0.31, 0.2, 0.93).cross(N).normalize();
    const W = N.clone().cross(U);
    const rows = Math.max(2, Math.round(len / (r * 1.35)));
    for (let i = 0; i < rows; i++) {
      const u = (i + 0.5) / rows;
      const q = ra + (rb - ra) * u;
      const m = Math.max(4, Math.round((Math.PI * 2 * q) / (r * 1.6)));
      for (let j = 0; j < m; j++) {
        const t = ((j + (i % 2) * 0.5) / m) * Math.PI * 2;
        const n = U.clone().multiplyScalar(Math.cos(t)).addScaledVector(W, Math.sin(t));
        this.coin(A.clone().addScaledVector(D, u).addScaledVector(n, q), n, r, this.pos.length);
      }
    }
    return this;
  }

  /** The same for an ellipsoid. */
  coinBall(at: [number, number, number], s: [number, number, number], r = 0.1, base = 0x4a3210): this {
    this.add(new THREE.SphereGeometry(0.97, 16, 12), base, at, [0, 0, 0], s);
    const mean = (s[0] + s[1] + s[2]) / 3;
    const rows = Math.max(3, Math.round((Math.PI * mean) / (r * 1.35)));
    for (let i = 0; i <= rows; i++) {
      const f = (i / rows) * Math.PI;
      const m = Math.max(1, Math.round((Math.PI * 2 * Math.sin(f) * ((s[0] + s[2]) / 2)) / (r * 1.6)));
      for (let j = 0; j < m; j++) {
        const t = ((j + (i % 2) * 0.5) / m) * Math.PI * 2;
        const d = V(Math.sin(f) * Math.cos(t), Math.cos(f), Math.sin(f) * Math.sin(t));
        const n = V(d.x / s[0], d.y / s[1], d.z / s[2]).normalize();
        this.coin(V(at[0] + d.x * s[0], at[1] + d.y * s[1], at[2] + d.z * s[2]), n, r, this.pos.length);
      }
    }
    return this;
  }

  /** A roll of coins along a curve (its locks of hair, its fingers). */
  roll(pts: Array<[number, number, number]>, r: number, step = 0.075): this {
    const c = new THREE.CatmullRomCurve3(pts.map((q) => V(...q)));
    const n = Math.max(2, Math.round(c.getLength() / step));
    for (let i = 0; i < n; i++) {
      const p = c.getPointAt(i / n);
      const d = c.getTangentAt(i / n);
      const g = new THREE.CylinderGeometry(r * (i % 2 ? 1 : 0.93), r * (i % 2 ? 1 : 0.93), step * 0.98, 10);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), d));
      this.add(g, mix(0x9a6a1c, 0xf3c95a, (i % 2 ? 0.75 : 0.2) + 0.25 * hash01(43, i, n)), [p.x, p.y, p.z]);
    }
    return this;
  }

  joint(name: string, at: [number, number, number] = [0, 0, 0], lineColor = 0xf2e6c8): THREE.Group {
    const j = new THREE.Group();
    j.name = name;
    j.position.set(...at);
    if (this.pos.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.pos, 3));
      g.setAttribute('color', new THREE.Float32BufferAttribute(this.col, 3));
      j.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, side: THREE.DoubleSide })));
    }
    if (this.out.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(this.out, 3));
      j.add(new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: lineColor, transparent: true, side: THREE.BackSide })));
    }
    return j;
  }
}

const sphere = (r = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
/** A turned shape; its profile is cut into short steps so that painted patterns stay crisp. */
const lathe = (pts: Array<[number, number]>, seg = 32, from = 0, len = Math.PI * 2) => {
  const p: THREE.Vector2[] = [];
  pts.forEach(([r, y], i) => {
    const q = pts[i - 1];
    const n = q ? Math.max(1, Math.ceil(Math.hypot(r - q[0], y - q[1]) / 0.12)) : 1;
    for (let k = q ? 1 : n; k <= n; k++) p.push(q ? new THREE.Vector2(q[0] + ((r - q[0]) * k) / n, q[1] + ((y - q[1]) * k) / n) : new THREE.Vector2(r, y));
  });
  return new THREE.LatheGeometry(p, seg, from, len);
};
const noise = (x: number, y: number, z: number, s = 1) => hash01(s, Math.round(x * 30), Math.round(y * 30), Math.round(z * 30));
const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k))).getHex();

/** A flat five-pointed star. */
export function starGeometry(r = 0.3): THREE.BufferGeometry {
  const s = new THREE.Shape();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + Math.PI / 2;
    const q = i % 2 ? r * 0.42 : r;
    if (i) s.lineTo(Math.cos(a) * q, Math.sin(a) * q);
    else s.moveTo(Math.cos(a) * q, Math.sin(a) * q);
  }
  return new THREE.ExtrudeGeometry(s, { depth: r * 0.25, bevelEnabled: false }).translate(0, 0, -r * 0.125);
}

/** A long two-edged sword, hilt at the origin, pointing down. */
export function swordGeometry(len: number): Array<{ geo: THREE.BufferGeometry; color: number }> {
  const blade = new THREE.CylinderGeometry(0.15, 0.015, len, 4, 1).rotateY(Math.PI / 4).scale(1, 1, 0.32).translate(0, -0.75 - len / 2, 0);
  return [
    { geo: new THREE.CylinderGeometry(0.075, 0.09, 0.7, 8).translate(0, -0.3, 0), color: 0x6a645c },
    { geo: new THREE.BoxGeometry(1.15, 0.12, 0.14).translate(0, -0.7, 0), color: 0xb8b2a4 },
    { geo: new THREE.SphereGeometry(0.11, 10, 8).translate(-0.6, -0.7, 0), color: 0xd8d2c4 },
    { geo: new THREE.SphereGeometry(0.11, 10, 8).translate(0.6, -0.7, 0), color: 0xd8d2c4 },
    { geo: blade, color: 0xe6e4dc },
  ];
}

// --- 七つ星の聖者 (after a 19th-century lithograph) ---------------------------

function saint(): THREE.Group {
  const root = new THREE.Group();
  const IV = 0xf0ead8;
  const INK = 0x24211e;
  /** Charcoal strokes running down the cloth. */
  const cloth = (x: number, y: number, z: number) => {
    const a = Math.atan2(x, z);
    const fold = 0.5 + 0.5 * Math.sin(a * 17 + Math.sin(y * 1.3) * 0.8);
    return mix(IV, 0x5a544c, (fold > 0.72 ? 0.55 : 0.08) + 0.18 * noise(x, y, z) + 0.22 * Math.max(0, 1 - y / 2.4));
  };
  const lace = (x: number, y: number, z: number) => {
    const w = Math.sin(x * 13 + Math.sin(y * 9) * 1.6) * Math.sin(y * 11 + Math.cos(x * 8) * 1.4);
    return Math.abs(w) < 0.2 ? 0x9a9284 : mix(INK, 0x4a443e, noise(x, y, z, 2) * (y > 2.4 ? 1 : 0.6));
  };
  const front = Math.PI;
  const body = new Sculpt(0.62)
    .add(lathe([[1.0, 0], [0.92, 0.8], [0.76, 1.9], [0.66, 2.8], [0.6, 3.35], [0.34, 3.75]], 72), lace)
    // The cloak hangs open in front.
    .add(lathe([[1.42, 0.02], [1.3, 1.0], [1.12, 2.2], [1.12, 3.0], [0.95, 3.55], [0.42, 3.98]], 84, front + 0.62, Math.PI * 2 - 1.24), cloth)
    .add(sphere(1, 18, 10), 0xe6dfcc, [0, 3.45, -0.12], [0, 0, 0], [0.56, 0.42, 0.42])
    .joint('body');
  const head = new Sculpt(0.7);
  head
    .add(sphere(1, 26, 20), (x, y, z) => (y < -0.28 && z < 0 ? mix(0xd8ceb8, 0x5a5046, 0.35 + 0.5 * noise(x, y, z)) : mix(0xeee6d2, 0xb8ac96, 0.25 * noise(x, y, z))), [0, 0.5, 0], [0, 0, 0], [0.42, 0.6, 0.44])
    // The veil: a hood, open around the face, falling onto the shoulders.
    .add(lathe([[1.0, -0.95], [0.72, -0.4], [0.58, 0.25], [0.56, 0.7], [0.42, 1.08], [0.02, 1.26]], 60, front + 0.72, Math.PI * 2 - 1.44), (x, y, z) => mix(IV, 0x8a8272, (Math.sin(Math.atan2(x, z) * 15) > 0.75 ? 0.45 : 0.05) + 0.12 * noise(x, y, z)))
    .add(lathe([[0.555, 0.84], [0.43, 1.08], [0.02, 1.27]], 40, front - 0.74, 1.48), IV);
  for (const s of [-1, 1]) {
    // Wide, unblinking eyes under thin brows.
    head
      .add(sphere(0.14, 16, 12), 0xfaf6ea, [s * 0.17, 0.6, -0.37], [0, 0, 0], [1.15, 0.72, 0.5])
      .add(sphere(0.075, 14, 10), 0x120f0d, [s * 0.17, 0.6, -0.42], [0, 0, 0], [1, 1.05, 0.5])
      .add(new THREE.BoxGeometry(0.24, 0.022, 0.03), 0x4a4038, [s * 0.18, 0.755, -0.4], [0, 0, s * 0.1]);
    for (let i = 0; i < 6; i++) {
      const x = s * (0.36 + i * 0.035);
      head.tube([[x * 0.8, 0.95, -0.34 + i * 0.03], [x, 0.45, -0.4 + i * 0.04], [x * 1.12, -0.05, -0.44 + i * 0.05], [x * (1.2 + 0.1 * (i % 2)), -0.62, -0.5 + i * 0.05]], 0.026, i % 2 ? 0x6a5a48 : 0x3a322a, 12, 5);
    }
  }
  head
    .add(new THREE.ConeGeometry(0.06, 0.26, 6), 0xd8ccb4, [0, 0.45, -0.44], [0.12, 0, 0])
    .add(sphere(0.085, 10, 8), 0x1a1210, [0, 0.235, -0.385], [0, 0, 0], [1.1, 0.7, 0.6]);
  const hj = head.joint('head', [0, 4.08, 0]);
  body.add(hj);
  const sw = new Sculpt(0.72);
  for (const { geo, color } of swordGeometry(2.7)) sw.add(geo, color);
  hj.add(sw.joint('sword', [0, 0.26, -0.56]));
  // Thin rays around the head.
  const halo = new Sculpt(1);
  for (let i = 0; i < 40; i++) {
    const a = (i / 40) * Math.PI * 2;
    const l = 0.35 + hash01(5, i) * 0.75;
    halo.add(new THREE.BoxGeometry(l, 0.014, 0.014), 0xfff6dc, [Math.cos(a) * (0.95 + l / 2), Math.sin(a) * (0.95 + l / 2), 0], [0, 0, a]);
  }
  const hl = halo.joint('halo', [0, 0.5, 0.35]);
  ((hl.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.6;
  hj.add(hl);
  // The right arm: a dark sleeve, a pale open hand.
  const sleeve = (x: number, y: number, z: number) => mix(0x2e2a27, 0x7a7266, 0.4 * noise(x, y, z) + (y < -1.6 ? 0.4 : 0));
  const arm = new Sculpt(0.6).tube([[0, 0.1, 0], [0.02, -0.7, -0.05], [0, -1.5, -0.1], [0, -2.0, -0.35]], 0.21, sleeve, 14, 10).add(sphere(0.2, 12, 8), 0xe8dec8, [0, -2.1, -0.5], [0.4, 0, 0], [0.85, 0.45, 1.2]);
  for (let i = 0; i < 4; i++) arm.limb([-0.12 + i * 0.08, -2.1, -0.66], [-0.16 + i * 0.11, -2.06, -0.98 - (i === 1 || i === 2 ? 0.07 : 0)], 0.036, 0.024, 0xe8dec8, 6);
  const aj = arm.joint('armR', [0.86, 3.35, 0]);
  const stars = new THREE.Group();
  stars.name = 'stars';
  stars.position.set(0, -2.15, -0.7);
  for (let i = 0; i < 7; i++) {
    const st = new Sculpt(0.9).add(starGeometry(0.21), 0xfff4c8).joint('star' + i);
    const a = (i / 7) * Math.PI * 2;
    st.position.set(Math.cos(a) * 0.62, Math.sin(a * 2) * 0.12, Math.sin(a) * 0.62);
    stars.add(st);
  }
  aj.add(stars);
  body.add(aj);
  root.add(body);
  return root;
}

// --- 白骨の回遊者 (after a dolphin's skeleton) ---------------------------------

/** Body segments of the drifter, front to back. */
export const DRIFTER_SEGS = 15;
const segZ = (i: number) => -3.0 + i * 0.72;

function drifter(): THREE.Group {
  const root = new THREE.Group();
  const body = new THREE.Group();
  body.name = 'body';
  root.add(body);
  const bone = (x: number, y: number, z: number) => mix(0xf0e6cc, 0xa8906a, 0.45 * noise(x, y, z, 3) * noise(x * 0.3, y * 0.3, z * 0.3, 4) + (y < -1.4 ? 0.12 : 0));
  const Y = 2.75;
  // Skull: a high domed cranium, a long tapering beak, small even teeth.
  const skull = new Sculpt(0.56)
    .add(sphere(1, 22, 16), bone, [0, 0.12, -0.35], [0.15, 0, 0], [0.62, 0.68, 0.72])
    .add(new THREE.CylinderGeometry(0.15, 0.55, 2.3, 12, 6).rotateX(-Math.PI / 2), bone, [0, -0.22, -1.95], [0.1, 0, 0], [1, 0.5, 1])
    .add(sphere(0.3, 12, 8), bone, [0, 0.0, 0.3], [0, 0, 0], [1.3, 1.2, 0.8]);
  for (const s of [-1, 1]) {
    skull
      .add(sphere(0.26, 14, 10), 0x17130f, [s * 0.5, -0.12, -0.72], [0, 0, 0], [0.55, 0.9, 1.1])
      .add(new THREE.TorusGeometry(0.27, 0.06, 6, 16), bone, [s * 0.56, -0.12, -0.72], [0, Math.PI / 2, 0], [1.1, 0.95, 1])
      .add(sphere(0.07, 8, 6), 0x7ad8ff, [s * 0.6, -0.12, -0.75])
      .tube([[s * 0.5, -0.32, -0.3], [s * 0.6, -0.42, -0.75], [s * 0.42, -0.36, -1.15]], 0.06, bone, 8, 6);
    for (let i = 0; i < 17; i++) {
      const z = -1.2 - i * 0.108;
      const w = 0.4 - i * 0.0165;
      skull.add(new THREE.ConeGeometry(0.03, 0.15, 5), 0xfffaf0, [s * w * 0.92, -0.42 + i * 0.006, z], [Math.PI, 0, 0]);
    }
  }
  const sj = skull.joint('head', [0, Y + 0.05, -3.55]);
  const jaw = new Sculpt(0.56);
  for (const s of [-1, 1]) {
    jaw.limb([s * 0.5, 0, 0], [s * 0.17, -0.06, -1.5], 0.13, 0.09, bone, 7).limb([s * 0.17, -0.06, -1.5], [s * 0.035, -0.1, -2.6], 0.09, 0.055, bone, 7);
    for (let i = 0; i < 15; i++) jaw.add(new THREE.ConeGeometry(0.028, 0.14, 5), 0xfffaf0, [s * Math.max(0.045, 0.31 - i * 0.021), 0.05 - i * 0.006, -0.85 - i * 0.108]);
  }
  const jj = jaw.joint('jaw', [0, -0.42, -0.3]);
  sj.add(jj);
  jj.rotation.x = -0.16;
  body.add(sj);
  for (let i = 0; i < DRIFTER_SEGS; i++) {
    const k = i / (DRIFTER_SEGS - 1);
    const sg = new Sculpt(0.56);
    const r = 0.2 * (1 - k * 0.62);
    for (let v = 0; v < 2; v++) {
      const z = v * 0.36;
      const spine = (i < 2 ? 0.55 + i * 0.25 : 1.25 * Math.sin(Math.PI * (0.35 + 0.6 * k))) * (1 - k * 0.3);
      sg.add(new THREE.CylinderGeometry(r, r, 0.27, 9).rotateX(Math.PI / 2), bone, [0, 0, z]);
      if (spine > 0.1) sg.limb([0, r, z + 0.02], [0, r + spine, z + 0.3 * spine], 0.085, 0.06, bone, 5);
      if (i > 5 && k < 0.92) for (const s of [-1, 1]) sg.limb([0, 0, z], [s * (0.95 - k * 0.75), -0.12, z + 0.12], 0.07, 0.045, bone, 5);
      if (i > 8 && k < 0.95) sg.limb([0, -r, z], [0, -r - 0.45 * (1.3 - k), z + 0.22], 0.06, 0.03, bone, 5);
      if (i < 6) {
        const q = i * 2 + v;
        const drop = 1.55 + 0.75 * Math.sin((q / 11) * Math.PI);
        const out = 0.6 + 0.52 * Math.sin(((q + 1.5) / 13) * Math.PI);
        for (const s of [-1, 1]) sg.tube([[s * 0.15, 0, z], [s * out, -0.3, z + 0.06], [s * (out + 0.08), -drop * 0.6, z + 0.25], [s * out * 0.62, -drop, z + 0.55]], 0.06, bone, 12, 6);
      }
    }
    body.add(sg.joint('seg' + i, [0, Y, segZ(i)]));
  }
  // Shoulder blades and flippers: one strong bone, two, then rows of finger bones.
  for (const s of [-1, 1]) {
    const f = new Sculpt(0.56)
      .add(sphere(1, 14, 10), bone, [0, 0.35, 0.05], [0, 0, 0], [0.09, 0.55, 0.72])
      .add(sphere(0.17, 10, 8), bone, [0, -0.25, 0])
      .limb([0, -0.25, 0], [s * 0.2, -0.65, 0.15], 0.14, 0.17, bone)
      .limb([s * 0.2, -0.7, 0.02], [s * 0.45, -1.25, 0.25], 0.13, 0.12, bone)
      .limb([s * 0.2, -0.7, 0.3], [s * 0.45, -1.2, 0.55], 0.1, 0.09, bone);
    for (let n = 0; n < 5; n++)
      for (let p = 0; p < [2, 6, 7, 4, 2][n]; p++) {
        const t = 0.12 + p * 0.21;
        const sp = (n - 1.5) * 0.12;
        f.add(new THREE.BoxGeometry(0.1, 0.16, 0.1 - p * 0.006), bone, [s * (0.52 + t * 0.55), -1.32 - t * 0.72, 0.4 + sp * (1 + t * 0.3) + t * 0.62], [0.5, 0, s * 0.6]);
      }
    const fj = f.joint(s > 0 ? 'finR' : 'finL', [s * 1.12, Y - 1.05, -2.2]);
    fj.scale.setScalar(0.8);
    body.add(fj);
  }
  // Flukes: what is left of them, thin as paper.
  const fl = new Sculpt(0.75);
  for (const s of [-1, 1]) {
    const sh = new THREE.Shape();
    sh.moveTo(0, -0.1);
    sh.quadraticCurveTo(0.7, 0.1, 1.55, 0.85);
    sh.quadraticCurveTo(0.7, 0.65, 0, 0.5);
    fl.add(new THREE.ShapeGeometry(sh, 8).rotateX(Math.PI / 2).scale(s, 1, 1), (x, _y, z) => mix(0xcfe8f0, 0x5a8aa0, 0.6 * noise(x, 0, z)));
  }
  const fj = fl.joint('fluke', [0, 0, 0.55]);
  ((fj.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.8;
  body.getObjectByName('seg' + (DRIFTER_SEGS - 1))!.add(fj);
  // The blue light between the ribs.
  const core = new THREE.Group();
  core.name = 'core';
  core.position.set(0, Y - 0.95, -1.4);
  core.add(new THREE.Mesh(sphere(0.3), new THREE.MeshBasicMaterial({ color: 0x9fe6ff, transparent: true })));
  core.add(new THREE.Mesh(sphere(0.55), new THREE.MeshBasicMaterial({ color: 0x3aa8ff, transparent: true, opacity: 0.28, depthWrite: false })));
  body.add(core);
  return root;
}

// --- 閉園後の道化 ----------------------------------------------------------------

function clown(): THREE.Group {
  const root = new THREE.Group();
  const [MINT, VIO, CREAM, CORAL, NAVY] = [0x7fcfb8, 0x5b3a86, 0xf1e8d6, 0xe0605a, 0x28305a];
  /** Harlequin diamonds. */
  const harl = (a: number, b: number, n: number, h: number) => (x: number, y: number, z: number) => {
    const u = (Math.atan2(x, z) / (Math.PI * 2)) * n;
    const v = y / h;
    return (Math.floor(u + v) + Math.floor(u - v)) % 2 === 0 ? a : b;
  };
  const body = new Sculpt(0.62)
    .add(lathe([[0.02, 1.0], [0.75, 1.05], [1.15, 1.45], [1.25, 2.0], [1.02, 2.65], [0.6, 3.05], [0.02, 3.1]], 96), harl(VIO, MINT, 8, 0.85))
    .add(new THREE.TorusGeometry(1.2, 0.09, 8, 36).rotateX(Math.PI / 2), CORAL, [0, 1.72, 0]);
  for (let i = 0; i < 3; i++) body.add(sphere(0.13, 12, 8), CREAM, [0, 1.95 + i * 0.36, -1.24 + i * 0.13]);
  // Two layers of ruff.
  for (const [n, r, y, a] of [[16, 1.12, 3.02, CREAM], [14, 0.88, 3.2, CORAL]] as const)
    for (let i = 0; i < n; i++) {
      const t = (i / n) * Math.PI * 2;
      body.add(sphere(1, 10, 7), i % 2 && a === CREAM ? NAVY : a, [Math.cos(t) * r * 0.8, y, Math.sin(t) * r * 0.8], [0, -t, 0.25], [0.42, 0.13, 0.24]);
    }
  const bj = body.joint('body');
  const face = (x: number, y: number, z: number) => mix(0xf8f4ea, 0xd8d2c2, 0.3 * noise(x, y, z, 7));
  const head = new Sculpt(0.68).add(sphere(1, 48, 36), face, [0, 0.88, 0], [0, 0, 0], [0.92, 0.95, 0.88]);
  // Cracks in the porcelain, running from the brow down one cheek.
  const onFace = (x: number, y: number): [number, number, number] => [x, 0.88 + y, -0.885 * Math.sqrt(Math.max(0, 1 - (x / 0.92) ** 2 - (y / 0.95) ** 2))];
  for (const c of [
    [[0.12, 0.72], [0.18, 0.56], [0.08, 0.44], [0.14, 0.3], [0.05, 0.2]],
    [[0.08, 0.44], [-0.06, 0.36], [-0.1, 0.24]],
    [[0.66, 0.02], [0.56, -0.1], [0.62, -0.22], [0.52, -0.36]],
    [[0.56, -0.1], [0.44, -0.12]],
  ])
    for (let i = 1; i < c.length; i++) head.limb(onFace(c[i - 1][0], c[i - 1][1]), onFace(c[i][0], c[i][1]), 0.014, 0.01, 0x57504a, 4);
  for (const s of [-1, 1]) {
    head
      .add(sphere(0.24, 18, 12), 0x141218, [s * 0.36, 1.1, -0.72], [0, s * -0.38, 0], [0.95, 1.15, 0.5])
      // A crescent moon for a pupil.
      .add(new THREE.TorusGeometry(0.11, 0.035, 8, 14, Math.PI * 1.15), 0xfff0a0, [s * 0.385, 1.1, -0.85], [0, s * -0.38, s > 0 ? -1.9 : 1.2])
      .tube([[s * 0.2, 1.42, -0.72], [s * 0.4, 1.54, -0.66], [s * 0.6, 1.44, -0.55]], 0.04, NAVY, 8, 6)
      .add(sphere(0.14, 12, 8), 0xf0a8a0, [s * 0.6, 0.72, -0.6], [0, 0, 0], [1, 0.8, 0.5]);
    for (let i = 0; i < 7; i++) head.add(sphere(0.36 - (i % 3) * 0.05, 12, 9), i % 2 ? 0x2f8f8a : 0x256e78, [s * (0.88 + 0.16 * Math.sin(i * 2.2)), 0.55 + i * 0.13, 0.12 + 0.28 * Math.cos(i * 1.7)]);
  }
  head
    .add(sphere(0.21, 16, 12), CORAL, [0, 0.86, -0.98])
    // A grin that does not reach the eyes.
    .tube([[-0.56, 0.72, -0.63], [-0.36, 0.44, -0.79], [0, 0.32, -0.86], [0.36, 0.44, -0.79], [0.56, 0.72, -0.63]], 0.095, 0x3a1424, 18, 8)
    .add(new THREE.ConeGeometry(0.6, 1.45, 40, 22), (x, y) => (Math.floor((y + x * 0.35) * 4.2) % 2 ? VIO : CREAM), [0.18, 2.25, 0.05], [0, 0, -0.22])
    .add(new THREE.TorusGeometry(0.58, 0.1, 8, 26).rotateX(Math.PI / 2), MINT, [0.03, 1.62, 0.02], [0, 0, -0.22])
    .add(sphere(0.2, 14, 10), CORAL, [0.36, 3.0, 0.05]);
  for (let i = 0; i < 9; i++) {
    const t = (i - 4) / 4;
    head.add(new THREE.BoxGeometry(0.085, 0.11, 0.04), 0xf4ecd0, [t * 0.42, 0.35 + t * t * 0.17, -0.94 + t * t * 0.17], [0, -t * 0.5, t * 0.5]);
  }
  bj.add(head.joint('head', [0, 3.05, 0]));
  for (const s of [-1, 1]) {
    const a = new Sculpt(0.62)
      .add(sphere(0.4, 14, 10), s > 0 ? MINT : VIO, [0, -0.1, 0])
      .tube([[0, -0.1, 0], [s * 0.12, -0.7, 0], [0, -1.3, -0.12]], 0.27, s > 0 ? MINT : VIO, 12, 10)
      .add(new THREE.TorusGeometry(0.29, 0.1, 8, 18).rotateX(Math.PI / 2), CREAM, [0, -1.36, -0.12])
      .add(sphere(0.3, 14, 10), 0xfcfaf4, [0, -1.65, -0.14]);
    for (let i = 0; i < 4; i++) a.limb([-0.15 + i * 0.1, -1.78, -0.16], [-0.24 + i * 0.16, -2.12, -0.22], 0.085, 0.075, 0xfcfaf4, 7);
    const aj = a.joint(s > 0 ? 'armR' : 'armL', [s * 1.05, 2.7, 0]);
    if (s > 0) {
      // The mallet, brought out for one act.
      const h = new Sculpt(0.62)
        .limb([0, 0.3, 0], [0, -2.6, 0], 0.09, 0.09, CREAM, 8)
        .add(new THREE.CylinderGeometry(0.72, 0.72, 1.7, 20).rotateX(Math.PI / 2), (_x, _y, z) => (Math.abs(z) > 0.6 ? VIO : CORAL), [0, -2.9, 0]);
      const hj = h.joint('hammer', [0, -1.75, -0.1]);
      hj.scale.setScalar(0.001);
      aj.add(hj);
    }
    bj.add(aj);
    const l = new Sculpt(0.62)
      .tube([[0, 0, 0], [s * 0.08, -0.4, 0], [0, -0.8, 0]], 0.36, s > 0 ? VIO : MINT, 8, 12)
      .add(new THREE.TorusGeometry(0.32, 0.09, 8, 18).rotateX(Math.PI / 2), CREAM, [0, -0.78, 0])
      .add(sphere(1, 18, 12), CORAL, [0, -0.98, -0.42], [0, 0, 0], [0.42, 0.3, 0.88])
      .add(new THREE.BoxGeometry(0.72, 0.09, 1.55), 0x3a1a24, [0, -1.18, -0.4]);
    root.add(l.joint(s > 0 ? 'legR' : 'legL', [s * 0.55, 1.23, 0]));
  }
  root.add(bj);
  // The ball for its balancing act.
  const ball = new Sculpt(0.6).add(sphere(1.5, 32, 22), (x, y, z) => (Math.abs(y) < 0.28 ? CREAM : Math.floor((Math.atan2(x, z) / Math.PI) * 4) % 2 ? CORAL : NAVY)).joint('ball', [0, -1.45, 0]);
  ball.scale.setScalar(0.001);
  root.add(ball);
  return root;
}

// --- 踊る笛吹き --------------------------------------------------------------------

function piper(): THREE.Group {
  const root = new THREE.Group();
  const LINE = 0xf4ead0;
  const skin = (x: number, y: number, z: number) => mix(0x2c1a10, 0x6a3c1a, 0.55 * noise(x, y, z, 9) + 0.25 * (0.5 + 0.5 * Math.sin(y * 9 + Math.sin(x * 6))));
  const K = () => new Sculpt(0.6, 0.045);
  /** A painted spiral lying on the skin. */
  const spiral = (s: Sculpt, x: number, y: number, z: number, r: number, side: number) =>
    s.tube(Array.from({ length: 22 }, (_, i) => [x + side * 0.02, y + Math.sin(i * 0.62) * r * (i / 21), z + Math.cos(i * 0.62) * r * (i / 21)] as [number, number, number]), 0.022, LINE, 44, 4, false);
  const fringe = (s: Sculpt, x: number, y: number, z: number, r: number, len: number, n = 14) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      s.limb([x + Math.cos(a) * r, y, z + Math.sin(a) * r], [x + Math.cos(a) * (r + len * 0.55), y - len, z + Math.sin(a) * (r + len * 0.55)], 0.03, 0.012, i % 3 ? LINE : 0xe8a040, 4, false);
    }
  };
  // A long body bent back like a bow.
  const body = K();
  body
    .tube([[0, 2.35, 0.05], [0, 2.9, 0.2], [0, 3.6, 0.2], [0, 4.2, 0.02], [0, 4.7, -0.12]], 0.36, skin, 18, 12)
    .add(sphere(1, 16, 12), skin, [0, 2.5, 0.12], [0, 0, 0], [0.48, 0.42, 0.45])
    .add(sphere(1, 16, 12), skin, [0, 4.2, 0], [0, 0, 0], [0.62, 0.36, 0.38])
    .add(new THREE.TorusGeometry(0.43, 0.05, 6, 22).rotateX(Math.PI / 2), 0xe8a040, [0, 2.72, 0.15], undefined, undefined, false)
    .tube([[0, 2.45, 0.45], [0, 1.9, 1.05], [0, 1.25, 1.0], [0, 0.95, 1.35], [0, 1.25, 1.65]], 0.075, skin, 20, 7);
  fringe(body, 0, 1.25, 1.65, 0.04, 0.35, 8);
  for (const s of [-1, 1]) spiral(body, s * 0.5, 2.55, 0.1, 0.27, s);
  // Beads
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    body.add(sphere(0.055, 8, 6), i % 2 ? 0x2f8fb0 : 0xe8a040, [Math.sin(a) * 0.4, 4.5 - Math.cos(a) * 0.12 - 0.1, -0.12 - Math.cos(a) * 0.36], undefined, undefined, false);
  }
  const bj = body.joint('body', [0, 0, 0], LINE);
  // The mask: a long muzzle, swept-back horns, a mane.
  const head = K();
  head
    .add(sphere(1, 18, 14), skin, [0, 0.42, 0], [0, 0, 0], [0.36, 0.42, 0.44])
    .add(new THREE.CylinderGeometry(0.13, 0.31, 1.3, 14, 5).rotateX(-Math.PI / 2), (x, y, z) => (z < -1.15 ? 0xe8a040 : skin(x, z, y)), [0, 0.3, -0.85], [0.06, 0, 0], [1, 0.8, 1])
    .limb([-0.14, 0.62, -0.42], [0.0, 0.42, -1.45], 0.02, 0.012, LINE, 4, false)
    .limb([0.14, 0.62, -0.42], [0.0, 0.42, -1.45], 0.02, 0.012, LINE, 4, false);
  for (const s of [-1, 1]) {
    head
      .tube([[s * 0.18, 0.75, 0.05], [s * 0.35, 1.2, 0.2], [s * 0.42, 1.45, 0.62], [s * 0.3, 1.4, 1.05], [s * 0.2, 1.15, 1.3]], 0.062, (_x, _y, z) => (Math.floor(z * 9) % 2 ? 0xe8d8b0 : 0x6a4a28), 22, 8)
      .add(sphere(0.1, 12, 8), LINE, [s * 0.27, 0.52, -0.32], [0, 0, 0], [0.6, 1, 1.2], false)
      .add(sphere(0.05, 10, 8), 0xff7a1a, [s * 0.325, 0.52, -0.35], undefined, undefined, false)
      .add(new THREE.ConeGeometry(0.1, 0.42, 8), skin, [s * 0.4, 0.62, 0.12], [0.5, 0, s * -1.2]);
    for (let i = 0; i < 9; i++) {
      const o = i * 0.05;
      head.tube([[s * (0.08 + o * 0.6), 0.82 - o * 0.3, 0.12 + o * 0.3], [s * (0.18 + o), 0.35, 0.5], [s * (0.14 + o * 1.2), -0.45, 0.6 + 0.05 * (i % 3)], [s * (0.2 + o), -1.15 - 0.12 * (i % 4), 0.55]], 0.028, i % 4 === 1 ? 0xe8a040 : LINE, 14, 4, false);
    }
  }
  const hj = head.joint('head', [0, 4.78, -0.15], LINE);
  bj.add(hj);
  // The right arm holds the flute up to the muzzle.
  const arm = K()
    .tube([[0, 0, 0], [0.22, -0.6, -0.35], [0.14, -0.95, -0.95]], 0.12, skin, 12, 8)
    .tube([[0.14, -0.95, -0.95], [-0.15, -0.2, -1.35], [-0.48, 0.55, -1.55]], 0.095, skin, 12, 8)
    .add(sphere(0.14, 10, 8), skin, [-0.52, 0.62, -1.58]);
  arm.add(new THREE.TorusGeometry(0.13, 0.04, 6, 14).rotateX(1.1), 0xe8d8b0, [0.12, -0.9, -0.95], undefined, undefined, false);
  const aj = arm.joint('armR', [0.6, 4.25, -0.05], LINE);
  const fl = new Sculpt(0.62, 0.03).limb([0, 0.25, 0], [0, -2.1, -0.25], 0.07, 0.1, (_x, y) => (Math.floor(y * 5) % 3 === 0 ? 0xe8a040 : 0x8a5a2c), 10);
  for (let i = 0; i < 6; i++) fl.add(sphere(0.03, 6, 5), 0x140c08, [0, -0.35 - i * 0.24, -0.16 - i * 0.03], undefined, undefined, false);
  aj.add(fl.joint('flute', [-0.6, 0.85, -1.62], LINE));
  bj.add(aj);
  const al = K()
    .tube([[0, 0, 0], [-0.2, -0.8, 0.25], [-0.12, -1.5, 0.05]], 0.12, skin, 12, 8)
    .limb([-0.12, -1.5, 0.05], [-0.05, -2.05, -0.12], 0.095, 0.075, skin);
  fringe(al, -0.08, -1.85, -0.05, 0.1, 0.42, 12);
  bj.add(al.joint('armL', [-0.6, 4.25, 0], LINE));
  for (const s of [-1, 1]) {
    const l = K()
      .tube([[0, 0, 0], [s * 0.05, -0.6, -0.22], [0, -1.15, -0.28]], 0.19, skin, 10, 9)
      .limb([0, -1.15, -0.28], [0, -2.05, 0.05], 0.14, 0.09, skin)
      .add(sphere(1, 12, 8), skin, [0, -2.25, -0.18], [0, 0, 0], [0.14, 0.1, 0.36])
      .limb([0, -2.02, 0.04], [0, -2.24, 0.0], 0.09, 0.09, skin);
    fringe(l, 0, -1.72, -0.05, 0.13, 0.42, 16);
    root.add(l.joint(s > 0 ? 'legR' : 'legL', [s * 0.27, 2.36, 0.08], LINE));
  }
  root.add(bj);
  // Chips of paint drifting around it.
  const paint = new THREE.Group();
  paint.name = 'paint';
  const cols = [0xf08a1e, 0xf6d22c, 0xf8f4e8, 0x2a62b8, 0xc83a1c];
  for (let c = 0; c < cols.length; c++) {
    const s = new Sculpt(1);
    for (let i = 0; i < 7; i++) {
      const a = hash01(11, c, i) * Math.PI * 2;
      const r = 1.3 + hash01(12, c, i) * 1.1;
      s.add(new THREE.PlaneGeometry(0.16 + hash01(13, c, i) * 0.32, 0.14 + hash01(14, c, i) * 0.2), cols[c], [Math.cos(a) * r, 0.5 + hash01(15, c, i) * 5.2, Math.sin(a) * r], [hash01(16, c, i) * 3, hash01(17, c, i) * 3, 0]);
    }
    paint.add(s.joint('paint' + c));
  }
  root.add(paint);
  return root;
}

// --- 黄金の波乗り ------------------------------------------------------------------

/** Height of the rider's hips over the ground, and how far the trunk is turned from the board's line. */
const HIP = 2.0;
const STANCE = 0.95;

function surfer(): THREE.Group {
  const root = new THREE.Group();
  // Everything that rides: tilts and flips as one, about the board.
  const ride = new THREE.Group();
  ride.name = 'ride';
  root.add(ride);
  // The board: a pointed plank paved with coins, its nose lifted.
  const board = new Sculpt(0.62);
  const half = (z: number) => 0.74 * Math.pow(Math.max(0, Math.cos((z / 2.75) * (Math.PI / 2))), 0.55) * (z < 0 ? 1 : 0.94);
  const lift = (z: number) => 0.42 + (z < -0.8 ? 0.13 * (z + 0.8) ** 2 : 0);
  for (let i = 0; i < 22; i++) {
    const z = -2.62 + i * 0.25;
    const w = half(z);
    board.add(new THREE.BoxGeometry(w * 1.8, 0.1, 0.26), 0x8a6220, [0, lift(z), z]);
    const m = Math.max(1, Math.round((w * 2) / 0.25));
    for (let j = 0; j <= m; j++) {
      const x = -w + ((j + (i % 2) * 0.35) / m) * w * 2;
      if (x > w + 0.05) continue;
      board.coin(V(x, lift(z) + 0.07, z), V(0, 1, z < -0.8 ? -0.26 * (z + 0.8) : 0).normalize(), 0.16, i * 50 + j);
      board.coin(V(x, lift(z) - 0.07, z), V(0, -1, 0), 0.16, i * 50 + j + 25);
    }
    for (const s of [-1, 1]) board.coin(V(s * w, lift(z), z), V(s, 0.25, 0), 0.14, i * 7 + s);
  }
  for (let i = 0; i < 5; i++) board.coin(V((i - 2) * 0.07, lift(-2.7) + (i % 2) * 0.05, -2.74 + Math.abs(i - 2) * 0.05), V((i - 2) * 0.2, 0.7, -1), 0.15, 900 + i);
  board.add(new THREE.ConeGeometry(0.2, 0.5, 4), 0x8a5e1c, [0, 0.12, 2.1], [Math.PI, 0, 0], [0.25, 1, 1.3]);
  ride.add(board.joint('board'));
  // Legs, bent low over the board (they stay with it).
  for (const s of [-1, 1]) {
    const z = s * 0.95;
    const l = new Sculpt(0.56)
      .coinLimb([0, 0, 0], [-0.5, -0.32, z * 0.72], 0.33, 0.24, 0.105)
      .coinBall([-0.5, -0.34, z * 0.72], [0.25, 0.25, 0.25], 0.1)
      .coinLimb([-0.5, -0.36, z * 0.72], [0.02, -1.36, z], 0.22, 0.12, 0.09)
      .coinBall([-0.14, -1.45, z], [0.33, 0.1, 0.15], 0.07);
    for (let i = 0; i < 5; i++) l.roll([[-0.4, -1.47, z + (i - 2) * 0.062], [-0.56, -1.5, z + (i - 2) * 0.072]], 0.034, 0.03);
    ride.add(l.joint(s < 0 ? 'legF' : 'legB', [0, HIP, s * 0.12]));
  }
  // The trunk: a swimmer's V, leaning over the front foot.
  const body = new Sculpt(0.56)
    .coinBall([0, 0.02, 0], [0.42, 0.3, 0.33], 0.105)
    .coinLimb([0, 0.05, 0], [0, 0.75, -0.03], 0.36, 0.42, 0.105)
    .coinBall([0, 0.98, -0.03], [0.62, 0.48, 0.38], 0.115)
    .coinBall([-0.24, 1.05, -0.24], [0.3, 0.22, 0.17], 0.105)
    .coinBall([0.24, 1.05, -0.24], [0.3, 0.22, 0.17], 0.105)
    .coinLimb([0, 1.3, -0.04], [0, 1.62, -0.1], 0.21, 0.17, 0.085);
  const leather = (x: number, y: number, z: number) => mix(0x3a2014, 0x6a4028, noise(x, y, z, 21) * 0.6);
  body
    .add(new THREE.TorusGeometry(0.44, 0.075, 8, 30).rotateX(Math.PI / 2), leather, [0, 0.2, 0], [0.08, 0, 0.06], [1, 1.5, 0.86])
    .add(new THREE.CylinderGeometry(0.17, 0.17, 0.07, 20).rotateX(Math.PI / 2), 0xb8862c, [0.02, 0.2, -0.45])
    .add(new THREE.TorusGeometry(0.12, 0.016, 6, 18), 0xf6d272, [0.02, 0.2, -0.49])
    .add(new THREE.BoxGeometry(0.035, 0.12, 0.02), 0xf6d272, [0.02, 0.2, -0.495])
    .add(new THREE.BoxGeometry(0.16, 0.26, 0.3), leather, [0.5, 0.16, 0.02])
    .add(new THREE.BoxGeometry(0.18, 0.1, 0.32), 0x2c170e, [0.51, 0.27, 0.02]);
  const bj = body.joint('body', [0, HIP, 0]);
  ride.add(bj);
  // The head: long and smooth, round eyes made of rings, a small dark smile, hair in rolls of coins.
  const head = new Sculpt(0.6).coinBall([0, 0.38, 0], [0.31, 0.44, 0.34], 0.082);
  for (const s of [-1, 1])
    head
      .add(sphere(0.1, 14, 10), 0x2a1a08, [s * 0.14, 0.45, -0.285], [0, s * -0.4, 0], [1, 1, 0.45])
      .add(new THREE.TorusGeometry(0.105, 0.026, 8, 22), 0xffe08a, [s * 0.145, 0.45, -0.325], [0, s * -0.4, 0])
      .add(sphere(0.035, 8, 6), 0xffd34a, [s * 0.15, 0.45, -0.35]);
  head
    .add(sphere(0.12, 14, 8), 0x140a04, [0, 0.17, -0.285], [0.2, 0, 0], [1, 0.32, 0.5])
    .tube([[-0.13, 0.2, -0.29], [0, 0.135, -0.33], [0.13, 0.2, -0.29]], 0.022, 0xd9a03a, 10, 5);
  const hj = head.joint('head', [0, 1.6, -0.12]);
  bj.add(hj);
  const hair = new Sculpt(0.6);
  const LOCKS = 26;
  for (let i = 0; i < LOCKS; i++) {
    // Rooted all over the scalp (not the face), standing out from it and thrown back by the speed.
    const f = 0.12 + 1.25 * Math.sqrt((i + 0.5) / LOCKS);
    const a = i * 2.39996;
    const n = V(Math.sin(f) * Math.cos(a), Math.cos(f), Math.sin(f) * Math.sin(a));
    if (n.z < -0.5) continue;
    const l = 0.8 + hash01(47, i) * 0.6;
    const p = [V(n.x * 0.29, 0.38 + n.y * 0.42, n.z * 0.32)];
    const go = (out: number, up: number, back: number) => p.push(p[p.length - 1].clone().addScaledVector(n, out * l).add(V(0, up * l, back * l)));
    go(0.24, 0.04, 0.05);
    go(0.22, 0, 0.18);
    go(0.16, -0.14, 0.26);
    go(0.08, -0.2 + 0.25 * hash01(48, i), 0.24);
    hair.roll(p.map((q) => [q.x, q.y, q.z] as [number, number, number]), 0.068);
  }
  hj.add(hair.joint('hair'));
  for (const s of [-1, 1]) {
    const a = new Sculpt(0.56)
      .coinBall([0, 0, 0], [0.26, 0.25, 0.25], 0.1)
      .coinLimb([0, -0.05, 0], [s * 0.04, -0.72, -0.03], 0.2, 0.15, 0.09)
      .coinLimb([s * 0.04, -0.72, -0.03], [0, -1.38, -0.16], 0.155, 0.09, 0.08)
      .coinBall([0, -1.5, -0.18], [0.12, 0.15, 0.07], 0.055);
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * 0.062;
      a.roll([[x, -1.6, -0.18], [x * 1.7, -1.75, -0.22], [x * 2, -1.88, -0.3]], 0.034, 0.035);
    }
    a.roll([[s * -0.1, -1.46, -0.2], [s * -0.2, -1.58, -0.26], [s * -0.22, -1.68, -0.32]], 0.036, 0.035);
    bj.add(a.joint(s > 0 ? 'armR' : 'armL', [s * 0.66, 1.18, -0.02]));
  }
  // The wave that carries it: a curl of water behind the board, foam at its sides.
  const water = new Sculpt(0.8);
  for (const s of [-1, 1]) {
    // A sheet that rises from the nose to the tail and rolls over outward.
    const sheet = new THREE.PlaneGeometry(1, 1, 14, 30);
    const p = sheet.getAttribute('position');
    const at = (v: number, u: number): [number, number, number] => {
      const h = 0.15 + 1.75 * Math.sin(Math.PI * Math.min(1, u * 0.66 + 0.02)) + 0.1 * Math.sin(u * 19);
      const c = v * 3.7;
      return [s * (0.35 + u * 0.95 + (v * 0.55 + (v > 0.45 ? (1 - Math.cos((v - 0.45) * 4)) * 0.42 : 0)) * h), Math.max(0, h * Math.sin(Math.min(c, Math.PI * 0.78)) * (c > Math.PI / 2 ? 0.96 : 1)), -2.0 + u * 6 + v * 0.5];
    };
    for (let k = 0; k < p.count; k++) p.setXYZ(k, ...at(p.getX(k) + 0.5, p.getY(k) + 0.5));
    sheet.computeVertexNormals();
    water.add(sheet, (x, y, z) => mix(0x1f8578, 0x8fe0d0, y / 2 + 0.25 * Math.sin(z * 5 + x * 3)));
    for (let k = 0; k < 34; k++) {
      const u = k / 33;
      const [x, y, z] = at(0.42 + 0.35 * hash01(61, k), u);
      water.add(sphere(0.07 + 0.13 * hash01(62, k, s), 8, 6), 0xf6fcfa, [x + s * 0.05, y + 0.03, z], [0, 0, 0], [1, 0.8, 1.2]);
    }
  }
  const wj = water.joint('water');
  ((wj.children[0] as THREE.Mesh).material as THREE.MeshBasicMaterial).opacity = 0.62;
  root.add(wj);
  // Coins that never quite fall off.
  const loose = new THREE.Group();
  loose.name = 'loose';
  for (let c = 0; c < 3; c++) {
    const s = new Sculpt(0.75);
    for (let i = 0; i < 9; i++) {
      const a = hash01(51, c, i) * Math.PI * 2;
      const q = 1.1 + hash01(52, c, i) * 1.5;
      s.coin(V(Math.cos(a) * q, 0.7 + hash01(53, c, i) * 3.8, Math.sin(a) * q), V(hash01(54, c, i) - 0.5, 0.5, hash01(55, c, i) - 0.5).normalize(), 0.1, c * 20 + i);
    }
    loose.add(s.joint('loose' + c));
  }
  root.add(loose);
  // Its glow while its strength is raised.
  const aura = new THREE.Group();
  aura.name = 'aura';
  aura.position.y = 2.4;
  for (const [r, o] of [[1, 0.13], [0.8, 0.16]]) {
    const glow = new THREE.Mesh(sphere(1, 26, 18), new THREE.MeshBasicMaterial({ color: 0xffc83a, transparent: true, opacity: o, depthWrite: false, blending: THREE.AdditiveBlending }));
    glow.scale.set(1.9 * r, 2.9 * r, 1.9 * r);
    aura.add(glow);
  }
  root.add(aura);
  return root;
}

export function buildBossMesh(id: BossId): THREE.Group {
  const g = { saint, drifter, clown, piper, surfer }[id]();
  g.name = 'boss:' + id;
  g.scale.setScalar(BOSSES[id].scale);
  const j: Record<string, THREE.Object3D> = {};
  g.traverse((o) => {
    if (o.name) j[o.name] = o;
  });
  // (Kept outside userData's cloning paths: only used by the pose code.)
  g.userData.joints = j;
  applyPose(g, id, {}, 0, 0, 0);
  return g;
}

/** Joint angles: 'armR.x' etc. are added to the resting pose; other names are special (see below). */
export type Pose = Record<string, number>;

/** Named poses of each boss; the system eases from one to the next. */
export const POSES: Record<BossId, Record<string, Pose>> = {
  saint: {
    rest: { 'armR.z': 0.75, 'armR.x': 0.25 },
    raise: { 'armR.z': 2.3, 'armR.x': 0.3, 'head.x': 0.18 },
    aim: { 'armR.z': 0.5, 'armR.x': 1.5 },
    wind: { 'sword.x': 1.35, 'body.y': 1.25, 'armR.z': 1.1 },
    cut: { 'sword.x': 1.4, 'body.y': -1.35, 'armR.z': 1.4 },
    draw: { 'sword.x': 1.5, 'body.x': -0.25, 'head.x': -0.05, 'armR.z': 1.2 },
    lunge: { 'sword.x': 1.75, 'body.x': 0.32, 'armR.z': 1.6 },
    stare: { 'head.x': 0.12, 'armR.z': 0.9, 'body.x': -0.08 },
    roar: { 'head.x': -0.3, 'armR.z': 2.5, 'body.x': -0.12, 'sword.x': 0.6 },
  },
  drifter: {
    rest: {},
    coil: { 'body.x': 0.1, 'jaw.x': -0.12, lift: 0.4 },
    dive: { 'jaw.x': -0.35, 'finL.z': -0.6, 'finR.z': 0.6 },
    up: { 'body.x': -0.75, lift: 0.6 },
    call: { 'body.x': -0.35, 'jaw.x': -0.55, lift: 0.8 },
    shake: { 'body.z': 0.5, 'finL.z': -0.8, 'finR.z': 0.8 },
    curl: { 'body.x': -0.12, bend: 0.13 },
    whip: { 'body.x': 0.05, bend: -0.16 },
    roar: { 'body.x': -0.5, 'jaw.x': -0.75, lift: 1 },
  },
  clown: {
    rest: { 'armR.z': 0.45, 'armL.z': -0.45 },
    toss: { 'armR.x': 2.4, 'armL.x': 2.4, 'armR.z': 0.4, 'armL.z': -0.4, 'head.x': 0.15 },
    crouch: { squat: 0.55, 'armR.z': 1.0, 'armL.z': -1.0, 'body.x': 0.18 },
    fly: { 'armR.z': 2.4, 'armL.z': -2.4, 'legR.x': 0.5, 'legL.x': -0.4 },
    lift: { hammer: 1, 'armR.x': 3.1, 'body.x': -0.22, 'armL.z': -1.0 },
    smash: { hammer: 1, 'armR.x': 1.25, 'body.x': 0.42, 'armL.z': -1.4 },
    deal: { 'armR.x': 1.5, 'armL.x': 1.5, 'armR.z': 0.9, 'armL.z': -0.9 },
    bow: { 'body.x': 0.65, 'armR.z': 1.4, 'armL.z': -0.3, 'head.x': 0.2 },
    ride: { ball: 1, 'armR.z': 1.5, 'armL.z': -1.5, 'body.x': 0.1 },
    point: { 'armR.z': 2.7, 'armL.z': -0.7, 'head.x': 0.2 },
    roar: { 'armR.z': 2.5, 'armL.z': -2.5, 'head.x': 0.35, 'body.x': -0.2 },
  },
  piper: {
    rest: {},
    play: { 'head.x': 0.12, 'armR.x': 0.12, 'body.x': -0.12, 'legR.x': 0.7 },
    knee: { 'legR.x': 1.45, 'body.x': -0.2, 'armL.x': 1.2 },
    stomp: { 'legR.x': -0.1, 'body.x': 0.3, 'armL.x': -0.8, squat: 0.25 },
    twist: { 'body.y': 1.3, 'legR.x': 0.5, 'armL.z': -1.2, squat: 0.2 },
    kick: { 'body.y': -1.2, 'legR.x': 1.7, 'body.x': -0.35, 'armL.z': -1.6 },
    crouch: { squat: 0.6, 'body.x': 0.4, 'armL.x': -0.9 },
    fly: { 'legR.x': 1.2, 'legL.x': -0.9, 'body.x': 0.15, 'armL.z': -2.0 },
    point: { 'armR.x': 0.1, 'body.x': 0.22, 'head.x': 0.05, 'armL.z': -1.4 },
    roar: { 'body.x': -0.4, 'head.x': 0.5, 'armL.z': -2.4, 'legR.x': 1.1 },
  },
  surfer: {
    rest: { 'armR.z': 1.35, 'armL.z': -1.0, 'body.x': 0.25 },
    ride: { 'armR.z': 0.9, 'armL.z': -1.75, 'body.x': 0.6, 'armR.x': 0.5, pitch: -0.08 },
    tuck: { 'armR.z': 0.5, 'armL.z': -0.7, 'armR.x': 0.9, 'armL.x': 0.6, 'body.x': 0.75, squat: 0.3 },
    raise: { 'armR.z': 2.75, 'armL.z': -2.75, 'body.x': -0.12, 'head.x': -0.35 },
    throw: { 'armR.x': 1.6, 'armR.z': 0.5, 'armL.z': -1.3, 'body.x': 0.55, 'body.y': 0.3 },
    scatter: { 'armR.z': 1.9, 'armL.z': -1.9, 'body.x': 0.1, 'body.y': -0.5 },
    lean: { 'armR.z': 0.35, 'armL.z': -2.3, 'body.x': 0.4, roll: 0.5 },
    flex: { 'armR.z': 2.0, 'armL.z': -2.0, 'armR.x': 0.5, 'armL.x': 0.5, 'body.x': -0.25, 'head.x': -0.3 },
    flip: { flip: 6.6, 'armR.z': 2.2, 'armL.z': -2.2, 'body.x': 0.3 },
    roar: { 'armR.z': 2.3, 'armL.z': -2.3, 'body.x': -0.25, 'head.x': -0.4, pitch: 0.14 },
  },
};

/**
 * Put a boss into a pose. `t` = time (idle motion), `walk` = step phase,
 * `speed` = how fast it is moving (m/s).
 */
export function applyPose(g: THREE.Group, id: BossId, p: Pose, t: number, walk: number, speed: number, boosted = false): void {
  const j = g.userData.joints as Record<string, THREE.Object3D>;
  const v = (n: string) => p[n] ?? 0;
  const set = (n: string, x = 0, y = 0, z = 0) => j[n]?.rotation.set(x + v(n + '.x'), y + v(n + '.y'), z + v(n + '.z'));
  const sw = Math.sin(walk) * Math.min(1, speed / 3) * 0.55;
  // (Rotations that lean "forward": the models face -Z, so forward is negative x for the trunk.)
  const lean = (n: string, x: number, y = 0, z = 0) => j[n]?.rotation.set(x - v(n + '.x'), y + v(n + '.y'), z + v(n + '.z'));
  if (id === 'saint') {
    j.body.position.y = 0.12 + Math.sin(t * 1.1) * 0.08;
    lean('body', -0.04 * Math.min(1, speed / 3), Math.sin(t * 0.5) * 0.05);
    lean('head', 0, Math.sin(t * 0.37) * 0.08);
    set('sword', 0.24 + Math.sin(t * 0.9) * 0.03);
    set('armR', Math.sin(t * 0.8) * 0.05);
    j.stars.rotation.set(0.2, t * 0.9, 0.1);
    for (let i = 0; i < 7; i++) j['star' + i].rotation.y = t * 1.7 + i;
    j.halo.rotation.z = t * 0.06;
  } else if (id === 'drifter') {
    const amp = 0.05 + 0.03 * Math.min(1, speed / 8);
    j.body.position.y = v('lift') + Math.sin(t * 1.4) * 0.12;
    lean('body', 0);
    let y = 0;
    let x = 0;
    let turn = 0;
    // A wave running back along the spine; `bend` curls the tail sideways.
    for (let i = 0; i < DRIFTER_SEGS; i++) {
      const s = j['seg' + i];
      const wave = Math.sin(t * 3.2 - i * 0.42) * amp * (0.4 + (i / DRIFTER_SEGS) * 2.6);
      turn += v('bend') * (i / DRIFTER_SEGS) * 1.6;
      s.rotation.set(-wave, turn, 0);
      s.position.set(x, 2.75 + y, segZ(0) + (i ? (s.userData.z ?? 0) : 0));
      y += Math.sin(wave) * 0.72;
      x += Math.sin(turn) * 0.72;
      const next = j['seg' + (i + 1)];
      if (next) next.userData.z = (i ? (s.userData.z ?? 0) : 0) + Math.cos(turn) * 0.72;
    }
    lean('head', Math.sin(t * 3.2 + 0.6) * amp * 0.8);
    j.jaw.rotation.x = -0.16 + v('jaw.x') + Math.sin(t * 1.3) * 0.03;
    set('finL', Math.sin(t * 1.6) * 0.15, 0, -0.1);
    set('finR', Math.sin(t * 1.6) * 0.15, 0, 0.1);
    j.fluke.rotation.x = Math.sin(t * 3.2 - 6) * 0.35;
    j.core.scale.setScalar(1 + Math.sin(t * 2.6) * 0.12);
  } else if (id === 'clown') {
    const sq = v('squat');
    const bob = Math.abs(Math.sin(walk)) * Math.min(1, speed / 3) * 0.15;
    const ball = Math.max(0.001, v('ball'));
    const up = ball > 0.01 ? ball * 2.95 : 0;
    j.ball.scale.setScalar(ball);
    j.ball.position.y = 1.5 * ball;
    j.ball.rotation.x = -walk * 0.9;
    j.body.position.y = up + bob - sq * 0.75 + Math.sin(t * 1.7) * 0.03;
    lean('body', 0, 0, Math.sin(t * 1.7) * 0.05 + Math.sin(walk) * 0.06);
    lean('head', 0, Math.sin(t * 0.9) * 0.12, Math.sin(t * 1.2) * 0.12);
    set('armR', -sw);
    set('armL', sw);
    set('legL', ball > 0.5 ? Math.sin(walk * 1.5) * 0.5 : sw);
    set('legR', ball > 0.5 ? -Math.sin(walk * 1.5) * 0.5 : -sw);
    for (const n of ['legL', 'legR']) {
      j[n].position.y = 1.23 + up - sq * 0.55;
      j[n].scale.y = 1 - sq * 0.45;
    }
    j.hammer.scale.setScalar(Math.max(0.001, v('hammer')));
  } else if (id === 'surfer') {
    const go = Math.min(1, speed / 9);
    const sq = v('squat');
    // The board rides the swell, nose up at speed; a flip turns everything about the rider's middle.
    const f = Math.min(Math.PI * 2, v('flip'));
    const c = 2.2;
    j.ride.rotation.set(v('pitch') + Math.sin(t * 1.9) * 0.05 + go * 0.07 + f, 0, v('roll') + Math.sin(t * 1.3) * 0.07);
    j.ride.position.set(0, c - Math.cos(f) * c + 0.12 + Math.sin(t * 1.9 + 0.8) * 0.08, -Math.sin(f) * c);
    j.body.position.y = HIP - sq;
    for (const n of ['legF', 'legB']) {
      j[n].position.y = HIP - sq;
      j[n].scale.y = 1 - sq / 1.55;
    }
    lean('body', Math.sin(t * 1.9) * 0.05, STANCE);
    lean('head', 0.12, -STANCE + Math.sin(t * 0.8) * 0.1);
    set('armR', Math.sin(t * 1.6) * 0.08, 0, Math.sin(t * 1.9) * 0.1);
    set('armL', Math.sin(t * 1.4) * 0.08, 0, Math.sin(t * 1.9 + 1) * 0.1);
    j.hair.rotation.set(Math.sin(t * 4) * 0.05 - go * 0.1, 0, Math.sin(t * 2.7) * 0.06);
    j.water.scale.set(1 + 0.05 * Math.sin(t * 5), 0.45 + 0.55 * go + 0.08 * Math.sin(t * 7), 0.85 + 0.25 * go);
    j.water.position.y = f > 0.05 && f < 6.2 ? -30 : 0;
    for (let i = 0; i < 3; i++) {
      j['loose' + i].rotation.y = t * (0.5 + i * 0.25);
      j['loose' + i].position.y = Math.sin(t * 1.3 + i * 2) * 0.2;
    }
    j.aura.scale.setScalar(boosted ? 1 + 0.06 * Math.sin(t * 9) : 0.001);
  } else {
    const sq = v('squat');
    const beat = Math.sin(t * 3.4);
    j.body.position.y = Math.abs(beat) * 0.09 - sq * 0.9;
    lean('body', 0.04 * beat, 0.1 * Math.sin(t * 1.7), 0.05 * Math.sin(t * 1.7));
    lean('head', 0.06 * Math.sin(t * 3.4 + 0.5));
    set('armR', 0);
    set('armL', -sw + 0.12 * beat);
    set('legL', sw + 0.05 * beat);
    set('legR', -sw + 0.28 * Math.max(0, beat) * (speed > 0.5 ? 0.3 : 1));
    for (const n of ['legL', 'legR']) {
      j[n].position.y = 2.36 - sq * 0.8;
      j[n].scale.y = 1 - sq * 0.34;
    }
    for (let i = 0; i < 5; i++) j['paint' + i].rotation.y = t * (i % 2 ? 0.35 : -0.25) + i;
  }
}
