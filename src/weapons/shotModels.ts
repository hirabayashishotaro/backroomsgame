/** What random weapons fire, in flight (each points along +Z as lookAt turns it). Geometries are shared; materials belong to the shot. */
import * as THREE from 'three';
import type { WeaponDef } from './weaponDefs';

const cache = new Map<string, THREE.BufferGeometry>();
const geo = (key: string, make: () => THREE.BufferGeometry) => {
  let g = cache.get(key);
  if (!g) cache.set(key, (g = make()));
  return g;
};

export function buildShotMesh(def: WeaponDef, scale = 1): THREE.Group {
  const g = new THREE.Group();
  const { color, second, shape } = def.fx!;
  const m = (c: number, opacity = 1, add = false) => new THREE.MeshBasicMaterial({ color: c, transparent: opacity < 1 || add, opacity, depthWrite: opacity >= 1, side: THREE.DoubleSide, ...(add ? { blending: THREE.AdditiveBlending } : {}) });
  const put = (key: string, make: () => THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D = g) => {
    const q = new THREE.Mesh(geo(key, make), mat);
    parent.add(q);
    return q;
  };
  const r = def.size ?? 0.1;
  switch (shape) {
    case 'arrow':
      put('arrow', () => new THREE.CylinderGeometry(0.012, 0.012, 0.8, 6).rotateX(Math.PI / 2), m(0xd8c8a0));
      put('arrow-head', () => new THREE.ConeGeometry(0.035, 0.13, 5).rotateX(Math.PI / 2).translate(0, 0, 0.44), m(color));
      put('arrow-tail', () => new THREE.BoxGeometry(0.1, 0.006, 0.12).translate(0, 0, -0.36), m(second));
      break;
    case 'nail':
      put('nail', () => new THREE.CylinderGeometry(0.004, 0.012, 0.3, 5).rotateX(Math.PI / 2), m(color));
      break;
    case 'grenade':
      put('grenade', () => new THREE.IcosahedronGeometry(0.1, 1), m(0x33362e));
      put('grenade-band', () => new THREE.TorusGeometry(0.1, 0.022, 6, 14), m(color));
      break;
    case 'rocket':
      put('rk-body', () => new THREE.CylinderGeometry(0.045, 0.055, 0.42, 8).rotateX(Math.PI / 2), m(0x5a5e58));
      put('rk-nose', () => new THREE.ConeGeometry(0.055, 0.14, 8).rotateX(Math.PI / 2).translate(0, 0, 0.28), m(color));
      put('rk-fire', () => new THREE.ConeGeometry(0.05, 0.3, 8).rotateX(-Math.PI / 2).translate(0, 0, -0.36), m(second, 0.8, true));
      break;
    case 'flame':
      put('flame', () => new THREE.IcosahedronGeometry(0.4, 1), m(Math.random() < 0.6 ? color : second, 0.5));
      break;
    case 'disc': {
      const spin = new THREE.Group();
      g.add(spin);
      put('disc', () => new THREE.TorusGeometry(0.26, 0.03, 6, 22).rotateX(Math.PI / 2), m(0xb8bcc0), spin);
      put('disc-in', () => new THREE.TorusGeometry(0.18, 0.018, 5, 18).rotateX(Math.PI / 2), m(color, 0.95), spin);
      for (let i = 0; i < 5; i++) {
        const c = put('disc-tooth', () => new THREE.ConeGeometry(0.05, 0.16, 4).rotateX(-Math.PI / 2 + 0.0).rotateY(-0.8), m(second), spin);
        c.position.set(Math.sin((i / 5) * 6.283) * 0.31, 0, -Math.cos((i / 5) * 6.283) * 0.31);
        c.rotation.y = -(i / 5) * 6.283;
      }
      break;
    }
    case 'slash':
      put('slash', () => new THREE.RingGeometry(0.62, 0.95, 20, 1, 0.35, Math.PI - 0.7).rotateX(Math.PI / 2), m(color, 0.75, true));
      put('slash-in', () => new THREE.RingGeometry(0.78, 0.9, 20, 1, 0.5, Math.PI - 1).rotateX(Math.PI / 2).translate(0, 0.01, 0), m(0xffffff, 0.8, true));
      break;
    case 'orb': {
      const s = Math.max(0.09, r);
      put('orb', () => new THREE.IcosahedronGeometry(1, 2), m(color, 0.95)).scale.setScalar(s * 0.62);
      put('orb', () => new THREE.IcosahedronGeometry(1, 2), m(second, 0.35, true)).scale.setScalar(s * 1.15);
      break;
    }
    default:
      put('tracer', () => new THREE.BoxGeometry(0.03, 0.03, 1.2), m(color, 0.9));
  }
  g.scale.setScalar(scale);
  return g;
}
