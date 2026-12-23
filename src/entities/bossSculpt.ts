/** Sculpting tools for the bosses: shapes merged into vertex-coloured joints, light baked in. */
import * as THREE from 'three';
import { hash01 } from '../core/rng';

export type Paint = number | ((x: number, y: number, z: number) => number);

const L = new THREE.Vector3(0.38, 0.8, -0.46).normalize();
export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Collects shapes into one mesh; colours are chosen per triangle, light per corner. */
export class Sculpt {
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

export const sphere = (r = 1, a = 20, b = 14) => new THREE.SphereGeometry(r, a, b);
/** A turned shape; its profile is cut into short steps so that painted patterns stay crisp. */
export const lathe = (pts: Array<[number, number]>, seg = 32, from = 0, len = Math.PI * 2) => {
  const p: THREE.Vector2[] = [];
  pts.forEach(([r, y], i) => {
    const q = pts[i - 1];
    const n = q ? Math.max(1, Math.ceil(Math.hypot(r - q[0], y - q[1]) / 0.12)) : 1;
    for (let k = q ? 1 : n; k <= n; k++) p.push(q ? new THREE.Vector2(q[0] + ((r - q[0]) * k) / n, q[1] + ((y - q[1]) * k) / n) : new THREE.Vector2(r, y));
  });
  return new THREE.LatheGeometry(p, seg, from, len);
};
export const noise = (x: number, y: number, z: number, s = 1) => hash01(s, Math.round(x * 30), Math.round(y * 30), Math.round(z * 30));
export const mix = (a: number, b: number, k: number) => new THREE.Color(a).lerp(new THREE.Color(b), Math.max(0, Math.min(1, k))).getHex();
