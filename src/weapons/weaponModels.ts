/**
 * Procedural weapon models (replaceable by models/weapon_<id>.glb).
 * Origin at the grip, barrel pointing -Z, a child named 'muzzle' marks the muzzle.
 */
import * as THREE from 'three';
import type { WeaponId } from './weaponDefs';
import { relicInfo } from './relicDefs';
import { isGun, isRelic } from './weaponIndex';
import { weaponGenome, type Part } from './weaponGenome';
import { swapInGLB } from '../world/glbModels';
import { chromeMaterial } from '../proc-tex/chrome';

const mat = (c: number) => new THREE.MeshBasicMaterial({ color: c });

function b(g: THREE.Group, w: number, h: number, d: number, x: number, y: number, z: number, color: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat(color));
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

function cyl(g: THREE.Group, r: number, len: number, x: number, y: number, z: number, color: number, seg = 10): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), mat(color));
  m.rotation.x = Math.PI / 2;
  m.position.set(x, y, z);
  g.add(m);
  return m;
}

/** A model from a list of pieces (random weapons, bosses' keepsakes). Lit pieces ignore the shade. */
function fromParts(parts: Part[], muzzleAt: [number, number, number], shade: number): THREE.Group {
  const g = new THREE.Group();
  const mats = new Map<string, THREE.MeshBasicMaterial>();
  for (const p of parts) {
    // A little darker or lighter by the kind of piece, so that unlit shapes read.
    const k = p.glow ? 1 : shade * (p.s === 'cyl' ? 0.92 : p.s === 'cone' ? 1.06 : 1);
    const key = `${p.c}:${k}`;
    let m = mats.get(key);
    if (!m) mats.set(key, (m = new THREE.MeshBasicMaterial({ color: new THREE.Color(p.c).multiplyScalar(k) })));
    const [a, b, c] = p.a;
    const geo =
      p.s === 'box' ? new THREE.BoxGeometry(a, b, c)
      : p.s === 'cyl' ? new THREE.CylinderGeometry(a, a, b, 12).rotateX(Math.PI / 2)
      : p.s === 'cone' ? new THREE.ConeGeometry(a, b, 8).rotateX(-Math.PI / 2)
      : p.s === 'ball' ? new THREE.SphereGeometry(a, 12, 9)
      : new THREE.TorusGeometry(a, b, 6, 20);
    if (!p.glow) facets(geo);
    const mesh = new THREE.Mesh(geo, m);
    if (!p.glow) m.vertexColors = true;
    mesh.position.set(...p.p);
    if (p.r) mesh.rotation.set(...p.r);
    g.add(mesh);
  }
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  muzzle.position.set(...muzzleAt);
  g.add(muzzle);
  return g;
}

/** Shading baked into the corners: lighter on top, darker below and at the sides. */
function facets(g: THREE.BufferGeometry): void {
  const n = g.attributes.normal;
  const c = new Float32Array(n.count * 3);
  for (let i = 0; i < n.count; i++) c.fill(0.78 + 0.24 * n.getY(i) + 0.07 * n.getX(i) + 0.05 * n.getZ(i), i * 3, i * 3 + 3);
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
}

export function buildWeaponModel(id: WeaponId, shade = 1): THREE.Group {
  if (isGun(id)) {
    const w = weaponGenome(id);
    return fromParts(w.parts, w.muzzle, shade);
  }
  if (isRelic(id)) {
    const w = relicInfo(id);
    if (w) return fromParts(w.parts, w.muzzle, shade);
  }
  const g = new THREE.Group();
  const k = (c: number) => new THREE.Color(c).multiplyScalar(shade).getHex();
  const muzzle = new THREE.Object3D();
  muzzle.name = 'muzzle';
  switch (id) {
    case 'pistol':
    case 'silver_pistol':
    case 'gold_pistol':
      b(g, 0.032, 0.11, 0.05, 0, -0.04, 0.01, k(0x1e1f22)); // grip
      b(g, 0.036, 0.04, 0.2, 0, 0.035, -0.05, k(0x2a2c30)); // slide
      b(g, 0.03, 0.025, 0.17, 0, 0.005, -0.04, k(0x1a1b1d)); // frame
      b(g, 0.006, 0.012, 0.006, 0, 0.062, -0.14, k(0xd8d8d0)); // front sight
      b(g, 0.02, 0.012, 0.006, 0, 0.062, 0.035, k(0xd8d8d0)); // rear sight
      b(g, 0.008, 0.02, 0.03, 0, -0.012, -0.005, k(0x111111)); // trigger guard
      muzzle.position.set(0, 0.035, -0.155);
      break;
    case 'magnum':
      b(g, 0.036, 0.12, 0.055, 0, -0.045, 0.02, k(0x5a3a24)); // wooden grip
      cyl(g, 0.034, 0.06, 0, 0.03, -0.02, k(0x6e7378), 12); // cylinder
      cyl(g, 0.014, 0.24, 0, 0.045, -0.17, k(0x8a8f94)); // barrel
      b(g, 0.03, 0.02, 0.24, 0, 0.065, -0.15, k(0x7a7f84)); // rib
      b(g, 0.006, 0.014, 0.008, 0, 0.082, -0.27, k(0xe8a030)); // front sight
      b(g, 0.022, 0.012, 0.008, 0, 0.078, -0.03, k(0x2a2a2a)); // rear notch
      muzzle.position.set(0, 0.045, -0.29);
      break;
    case 'kunai': {
      b(g, 0.018, 0.018, 0.11, 0, 0, 0.04, k(0x2a1c14)); // wrapped handle
      const blade = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.16, 4), mat(k(0xb8bcc0)));
      blade.rotation.x = -Math.PI / 2;
      blade.position.set(0, 0, -0.095);
      g.add(blade);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.018, 0.005, 6, 12), mat(k(0x6a6e72)));
      ring.position.set(0, 0, 0.105);
      g.add(ring);
      muzzle.position.set(0, 0, -0.18);
      break;
    }
    case 'rocket': {
      // Olive tube on the shoulder, grip and sight below/left, warhead peeking out.
      cyl(g, 0.055, 0.78, 0, 0.07, -0.2, k(0x4f5a3a), 14); // tube
      cyl(g, 0.062, 0.06, 0, 0.07, -0.58, k(0x3a4230), 14); // muzzle ring
      cyl(g, 0.062, 0.06, 0, 0.07, 0.18, k(0x3a4230), 14); // rear ring
      b(g, 0.03, 0.1, 0.045, 0, -0.02, -0.08, k(0x1e1f22)); // grip
      b(g, 0.03, 0.08, 0.04, 0, -0.01, -0.3, k(0x1e1f22)); // front grip
      b(g, 0.02, 0.05, 0.08, -0.07, 0.12, -0.2, k(0x22262a)); // sight
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.1, 10), mat(k(0x9a3a26)));
      tip.rotation.x = -Math.PI / 2;
      tip.position.set(0, 0.07, -0.62);
      g.add(tip);
      muzzle.position.set(0, 0.07, -0.66);
      break;
    }
    case 'shotgun':
      // Pump-action: wooden stock and fore-end, two barrels' worth of steel.
      b(g, 0.04, 0.09, 0.2, 0, -0.02, 0.15, k(0x6a4628)); // stock
      b(g, 0.042, 0.05, 0.16, 0, 0.02, -0.02, k(0x2a2c30)); // receiver
      cyl(g, 0.016, 0.5, 0, 0.04, -0.33, k(0x3a3c40)); // barrel
      cyl(g, 0.013, 0.42, 0, 0.012, -0.3, k(0x2a2c30)); // magazine tube
      b(g, 0.05, 0.045, 0.13, 0, 0.012, -0.24, k(0x7a5432)); // pump
      b(g, 0.006, 0.01, 0.006, 0, 0.062, -0.56, k(0xe8e0c0)); // bead sight
      b(g, 0.008, 0.03, 0.04, 0, -0.03, 0.03, k(0x111111)); // trigger guard
      muzzle.position.set(0, 0.04, -0.59);
      break;
    case 'staff': {
      // A dark wooden staff with a glowing pale-blue orb at the tip.
      cyl(g, 0.015, 0.7, 0, 0, -0.22, k(0x5a4632));
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.045, 12, 10), new THREE.MeshBasicMaterial({ color: 0x9ad8ff }));
      orb.position.set(0, 0, -0.6);
      orb.name = 'orb';
      g.add(orb);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.03, 0.006, 6, 14), mat(k(0x8a7a5a)));
      ring.position.set(0, 0, -0.55);
      g.add(ring);
      muzzle.position.set(0, 0, -0.62);
      break;
    }
    case 'laser': {
      // A white, rounded sci-fi gun: a ribbed emitter ending in a cyan lens, a glowing fuel cell on the side.
      b(g, 0.045, 0.1, 0.05, 0, -0.04, 0.02, k(0x2a2e34)); // grip
      b(g, 0.06, 0.07, 0.26, 0, 0.03, -0.06, k(0xe8ecf0)); // body
      b(g, 0.062, 0.02, 0.2, 0, 0.075, -0.05, k(0xb8c4cc)); // top rail
      cyl(g, 0.024, 0.18, 0, 0.03, -0.27, k(0xd0d8de), 12); // emitter barrel
      for (const z of [-0.21, -0.25, -0.29]) cyl(g, 0.03, 0.012, 0, 0.03, z, k(0x7a8a94), 12); // fins
      const lens = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), new THREE.MeshBasicMaterial({ color: 0x7ff0ff }));
      lens.position.set(0, 0.03, -0.365);
      g.add(lens);
      const cell = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.035, 0.12), new THREE.MeshBasicMaterial({ color: 0x5ce8ff }));
      cell.position.set(0.034, 0.03, -0.04);
      cell.name = 'cell';
      g.add(cell);
      muzzle.position.set(0, 0.03, -0.38);
      break;
    }
    case 'axe':
      cyl(g, 0.016, 0.62, 0, 0, -0.2, k(0x6a4628)); // handle along -z
      b(g, 0.02, 0.17, 0.12, 0, 0.06, -0.47, k(0x9aa0a6)); // head
      b(g, 0.021, 0.04, 0.12, 0, -0.04, -0.47, k(0x8a9096));
      b(g, 0.012, 0.2, 0.02, 0, 0.04, -0.54, k(0xd8dce0)); // edge
      muzzle.position.set(0, 0.05, -0.55);
      break;
  }
  g.add(muzzle);
  muzzle.userData.keep = true;
  if (id === 'silver_pistol' || id === 'gold_pistol') {
    // Polished all over: silver or gold.
    const tint = id === 'gold_pistol' ? 0xffc84a : 0xe4e8ee;
    g.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      (m.material as THREE.Material).dispose();
      m.material = chromeMaterial(tint, shade);
    });
  }
  swapInGLB(g, 'weapon_' + id);
  return g;
}
