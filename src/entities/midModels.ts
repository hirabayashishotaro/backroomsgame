/** The mid-bosses' bodies (they face -z): sculpted joints, moved by poses. */
import * as THREE from 'three';
import { mix, noise, Sculpt, sphere, lathe } from './bossSculpt';
import type { MidId } from './midDefs';

const basic = (color: number, o: THREE.MeshBasicMaterialParameters = {}) => new THREE.MeshBasicMaterial({ color, transparent: true, ...o });
type P3 = [number, number, number];

/** A joint with its parts, hung on `on`. */
function hang(on: THREE.Object3D, name: string, at: P3, make: (s: Sculpt) => void, ambient = 0.62): THREE.Group {
  const s = new Sculpt(ambient);
  make(s);
  const j = s.joint(name, at);
  j.userData.home = at;
  on.add(j);
  return j;
}

function doctor(g: THREE.Group): void {
  const COAT = 0xe9e6da;
  const body = hang(g, 'body', [0, 0, 0], (s) => {
    // The coat, open over a waistcoat, its tails hanging below.
    s.add(lathe([[0.36, 0.42], [0.3, 0.75], [0.25, 1.0], [0.29, 1.3], [0.2, 1.46], [0.07, 1.5]], 22), (x, y, z) => (z < -0.1 && Math.abs(x) < 0.05 + (y - 0.4) * 0.1 ? (y > 0.9 ? 0x5a2c34 : 0x2c2c34) : mix(COAT, 0xbfb9a6, noise(x, y, z) * 0.35)), undefined, undefined, [1, 1, 0.72]);
    for (let i = 0; i < 4; i++) s.add(sphere(0.02, 8, 6), 0xd8b050, [0, 0.98 + i * 0.09, -0.2]);
    s.tube([[-0.13, 1.42, -0.1], [-0.12, 1.2, -0.22], [0, 1.1, -0.24], [0.12, 1.2, -0.22], [0.13, 1.42, -0.1]], 0.014, 0x30343a, 16, 6);
    s.add(new THREE.CylinderGeometry(0.045, 0.045, 0.02, 14), 0xc8ccd0, [0, 1.09, -0.25], [Math.PI / 2, 0, 0]);
    s.limb([0, 1.46, 0], [0, 1.62, 0], 0.06, 0.05, 0x8a6a2c);
  });
  for (const sx of [-1, 1])
    hang(body, sx < 0 ? 'legL' : 'legR', [sx * 0.12, 0.62, 0], (s) => {
      s.limb([0, 0, 0], [sx * 0.02, -0.34, 0.05], 0.095, 0.075, 0x2c2c34).limb([sx * 0.02, -0.34, 0.05], [sx * 0.02, -0.6, 0.16], 0.075, 0.055, 0x26262e);
      s.add(sphere(0.08, 12, 8), 0x15120f, [sx * 0.02, -0.65, 0.12], [0.7, 0, 0], [0.8, 0.7, 1.7]);
    });
  for (const sx of [-1, 1])
    hang(body, sx < 0 ? 'armL' : 'armR', [sx * 0.27, 1.34, 0], (s) => {
      s.add(sphere(0.1, 12, 9), COAT);
      s.limb([0, 0, 0], [sx * 0.05, -0.3, -0.02], 0.09, 0.08, COAT).limb([sx * 0.05, -0.3, -0.02], [sx * 0.03, -0.56, -0.12], 0.085, 0.1, COAT);
      s.add(sphere(0.1, 12, 10), 0xc9a06a, [sx * 0.03, -0.64, -0.15], undefined, [1, 0.95, 1.05]);
      for (let i = 0; i < 4; i++) s.add(sphere(0.034, 8, 6), 0xb98e58, [sx * 0.03 - 0.06 + i * 0.04, -0.69, -0.23]);
    });
  // The clock that is its head.
  const head = hang(body, 'head', [0, 1.86, 0], (s) => {
    s.add(new THREE.CylinderGeometry(0.37, 0.37, 0.2, 36), 0x8a6424, undefined, [Math.PI / 2, 0, 0]);
    s.add(new THREE.TorusGeometry(0.36, 0.045, 10, 40), 0xe0b04c, [0, 0, -0.1]);
    s.add(new THREE.CylinderGeometry(0.325, 0.325, 0.02, 36), 0xf6eed6, [0, 0, -0.105], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s.add(new THREE.BoxGeometry(i % 3 ? 0.014 : 0.03, i % 3 ? 0.04 : 0.075, 0.012), 0x2a2018, [Math.sin(a) * 0.27, Math.cos(a) * 0.27, -0.122], [0, 0, -a]);
    }
    // Two bells and their hammer on top.
    for (const sx of [-1, 1]) s.add(sphere(0.12, 16, 8), 0xe8bc58, [sx * 0.2, 0.4, 0], [0, 0, -sx * 0.5], [1, 0.75, 1]);
    s.limb([0, 0.34, 0], [0, 0.5, 0], 0.016, 0.016, 0x5a4220).add(sphere(0.035, 8, 6), 0x5a4220, [0, 0.5, 0]);
  });
  hang(head, 'hour', [0, 0, -0.135], (s) => void s.add(new THREE.BoxGeometry(0.034, 0.17, 0.012), 0x201814, [0, 0.07, 0]), 1);
  hang(head, 'minute', [0, 0, -0.15], (s) => void s.add(new THREE.BoxGeometry(0.02, 0.25, 0.01), 0x7a1c1c, [0, 0.11, 0]).add(sphere(0.026, 10, 8), 0x7a1c1c), 1);
}

function wheel(g: THREE.Group): void {
  const body = hang(g, 'body', [0, 1.2, 0], () => {});
  const rim = hang(body, 'rim', [0, 0, 0], (s) => {
    s.add(new THREE.TorusGeometry(1.0, 0.13, 12, 44), (x, y, z) => mix(0x4a2a18, 0xd8582a, Math.pow(noise(x, y, z), 3) * 0.9), undefined, [0, Math.PI / 2, 0], [1.35, 1, 1]);
    for (const sx of [-1, 1]) s.add(new THREE.TorusGeometry(0.94, 0.035, 8, 44), 0x2a2220, [sx * 0.13, 0, 0], [0, Math.PI / 2, 0]);
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      s.limb([0, Math.cos(a) * 0.24, Math.sin(a) * 0.24], [0, Math.cos(a) * 0.92, Math.sin(a) * 0.92], 0.05, 0.04, 0x6a3c22, 7);
      const b = a + 0.26;
      s.add(sphere(0.045, 8, 6), 0x1c1816, [0.17, Math.cos(b) * 1.0, Math.sin(b) * 1.0]).add(sphere(0.045, 8, 6), 0x1c1816, [-0.17, Math.cos(b) * 1.0, Math.sin(b) * 1.0]);
    }
  });
  void rim;
  // The hub does not turn: an ember that watches you, on both sides and ahead.
  const hub = hang(body, 'hub', [0, 0, 0], (s) => {
    s.add(sphere(0.3, 22, 16), (x, y, z) => mix(0x3a1c12, 0x7a3418, noise(x, y, z)), undefined, undefined, [1.15, 1, 1]);
    for (const sx of [-1, 1]) {
      s.add(sphere(0.17, 16, 12), 0xffd070, [sx * 0.25, 0, -0.03], undefined, [0.6, 1, 1]);
      s.add(sphere(0.08, 12, 8), 0x3a0c04, [sx * 0.34, 0, -0.07], undefined, [0.4, 1.5, 0.7]);
    }
  }, 0.85);
  void hub;
  const fire = new THREE.Group();
  fire.name = 'fire';
  // (Drop-shaped tongues, laid over one another so that they glow where they meet.)
  const cone = lathe([[0.0, -0.14], [0.13, -0.05], [0.16, 0.08], [0.11, 0.3], [0.05, 0.55], [0, 0.8]], 9);
  for (let i = 0; i < 54; i++) {
    const a = (i / 54) * Math.PI * 2;
    const f = new THREE.Mesh(cone, basic([0xff5a18, 0xff8a24, 0xffc850][i % 3], { opacity: [0.42, 0.36, 0.3][i % 3], depthWrite: false, blending: THREE.AdditiveBlending }));
    f.position.set((i % 3) * 0.1 - 0.1, Math.cos(a) * 1.05, Math.sin(a) * 1.05);
    f.userData.a = a;
    fire.add(f);
  }
  body.add(fire);
}

function ghost(g: THREE.Group): void {
  const CLOTH = (x: number, y: number, z: number) => mix(0x15141b, 0x2e2b3a, noise(x, y, z, 3) * 0.6 + Math.max(0, Math.sin(Math.atan2(z, x) * 9)) * 0.35);
  const body = hang(g, 'body', [0, 0, 0], (s) => {
    s.add(lathe([[0.66, 0.62], [0.52, 1.0], [0.42, 1.4], [0.4, 1.7], [0.24, 1.88], [0.1, 1.92]], 40), CLOTH, undefined, undefined, [1, 1, 0.78]);
    // It ends in rags: nothing underneath.
    for (let i = 0; i < 22; i++) {
      const a = (i / 22) * Math.PI * 2;
      const len = 0.28 + noise(i, 3, 5) * 0.42;
      s.add(new THREE.ConeGeometry(0.12, len, 4), i % 2 ? 0x15141b : 0x232130, [Math.cos(a) * 0.62, 0.66 - len / 2, Math.sin(a) * 0.48], [Math.PI, 0, 0], [1, 1, 0.5]);
    }
    s.add(new THREE.TorusGeometry(0.27, 0.07, 8, 26), 0x2c2838, [0, 1.84, 0], [Math.PI / 2, 0, 0], [1.1, 0.85, 1]);
    s.add(sphere(0.055, 10, 8), 0x8a8296, [0, 1.76, -0.27]);
  }, 0.55);
  hang(body, 'head', [0, 1.95, 0], (s) => {
    s.add(new THREE.SphereGeometry(0.3, 22, 16, 0, Math.PI * 2, 0, Math.PI * 0.78), CLOTH, [0, 0.2, 0.03], [-0.35, 0, 0], [0.92, 1.12, 1.1]);
    s.add(new THREE.ConeGeometry(0.16, 0.4, 12), CLOTH, [0, 0.42, 0.24], [1.15, 0, 0]);
    // Inside the hood: dark, and two pale lights.
    s.add(sphere(0.22, 18, 12), 0x040406, [0, 0.16, -0.12], undefined, [0.9, 1.15, 0.75]);
  }, 0.6).add(
    ...[-1, 1].map((sx) => {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.036, 10, 8).scale(1.3, 0.75, 0.6), basic(0xcfe8ff));
      e.position.set(sx * 0.085, 0.2, -0.285);
      e.rotation.z = sx * 0.3;
      return e;
    }),
  );
  for (const sx of [-1, 1])
    hang(body, sx < 0 ? 'armL' : 'armR', [sx * 0.38, 1.64, 0], (s) => {
      s.limb([0, 0, 0], [sx * 0.12, -0.5, -0.05], 0.13, 0.17, CLOTH, 12).limb([sx * 0.12, -0.5, -0.05], [sx * 0.12, -0.86, -0.12], 0.18, 0.27, CLOTH, 12);
      for (let i = 0; i < 4; i++) {
        const x = sx * 0.12 - 0.12 + i * 0.08;
        s.tube([[x, -0.8, -0.14], [x * 1.1, -1.05, -0.2], [x * 1.15, -1.28, -0.1 - (i % 2) * 0.05]], 0.022, 0xd8d4e2, 7, 6);
        s.add(new THREE.ConeGeometry(0.024, 0.2, 6), 0xf2f0fa, [x * 1.15, -1.36, -0.09 - (i % 2) * 0.05], [Math.PI, 0, 0]);
      }
    }, 0.55);
}

function dashman(g: THREE.Group): void {
  const SKIN = 0xd99a68;
  const skin = (x: number, y: number, z: number) => mix(SKIN, 0xbf7f50, noise(x, y, z) * 0.3);
  const body = hang(g, 'body', [0, 0.92, 0], (s) => {
    s.add(lathe([[0.13, 0], [0.155, 0.1], [0.14, 0.2], [0.2, 0.42], [0.2, 0.5], [0.07, 0.56]], 20), skin, undefined, undefined, [1.2, 1, 0.78]);
    for (const sx of [-1, 1]) {
      s.add(sphere(0.105, 14, 10), skin, [sx * 0.095, 0.4, -0.09], undefined, [1.05, 0.72, 0.6]);
      for (let i = 0; i < 3; i++) s.add(sphere(0.045, 8, 6), skin, [sx * 0.045, 0.27 - i * 0.075, -0.115], undefined, [1, 0.75, 0.6]);
      // The trunks: cut high at the sides.
      s.add(sphere(0.13, 14, 10), 0xd42a34, [sx * 0.06, -0.01, 0.045], undefined, [0.95, 0.72, 0.9]);
    }
    s.add(new THREE.CylinderGeometry(0.17, 0.17, 0.05, 20), 0xf4f0e4, [0, 0.055, 0], undefined, [1.14, 1, 0.8]);
    s.add(new THREE.ConeGeometry(0.17, 0.2, 14), 0xd42a34, [0, -0.06, -0.03], [Math.PI, 0, 0], [1.1, 1, 0.75]);
    s.limb([0, 0.5, 0], [0, 0.64, 0], 0.065, 0.06, skin);
  });
  // The running shoe that is its head, toe forward.
  hang(body, 'head', [0, 0.62, 0], (s) => {
    s.add(new THREE.BoxGeometry(0.24, 0.07, 0.66, 2, 1, 8), (_x, y) => (y < -0.005 ? 0xe85a20 : 0xf6f4ec), [0, 0.03, -0.09]);
    s.add(sphere(0.12, 16, 10), 0xf6f4ec, [0, 0.05, -0.41], undefined, [1, 0.35, 0.6]);
    s.add(sphere(0.13, 20, 14), (_x, _y, z) => (z < -0.4 ? 0xe85a20 : 0x2a6ad8), [0, 0.09, -0.32], undefined, [0.9, 0.75, 1.15]);
    s.add(sphere(0.15, 20, 14), 0x2a6ad8, [0, 0.13, -0.1], undefined, [0.8, 0.95, 1.35]);
    s.add(sphere(0.15, 20, 14), 0x2458b8, [0, 0.18, 0.1], undefined, [0.8, 1.25, 0.95]);
    s.add(new THREE.TorusGeometry(0.1, 0.028, 8, 22), 0xf6f4ec, [0, 0.32, 0.09], [Math.PI / 2 - 0.12, 0, 0], [1, 1.15, 1]);
    s.add(new THREE.CylinderGeometry(0.09, 0.09, 0.01, 18), 0x14161c, [0, 0.322, 0.09], undefined, [1, 1, 1.15]);
    s.add(new THREE.BoxGeometry(0.11, 0.025, 0.24), 0xe85a20, [0, 0.285, -0.08], [-0.62, 0, 0]);
    for (let i = 0; i < 4; i++) s.add(new THREE.BoxGeometry(0.17, 0.018, 0.028), 0xf6f4ec, [0, 0.185 + i * 0.034, -0.25 + i * 0.05], [-0.6, 0, i % 2 ? 0.14 : -0.14]);
    for (const sx of [-1, 1]) {
      s.tube([[0, 0.31, -0.07], [sx * 0.08, 0.37, -0.12], [sx * 0.12, 0.28, -0.14], [sx * 0.02, 0.31, -0.08]], 0.009, 0xf6f4ec, 12, 5);
      for (const k of [0, 1, 2]) s.add(new THREE.BoxGeometry(0.012, 0.16, 0.026), 0xf6f4ec, [sx * 0.118, 0.13, -0.02 + k * 0.055 - 0.05], [0.45, 0, 0]);
    }
  });
  for (const sx of [-1, 1]) {
    const thigh = hang(body, sx < 0 ? 'legL' : 'legR', [sx * 0.105, -0.03, 0], (s) => void s.limb([0, 0, 0], [0, -0.42, 0], 0.105, 0.068, skin, 12).add(sphere(0.07, 10, 8), skin, [0, -0.42, 0]));
    hang(thigh, 'shin', [0, -0.42, 0], (s) => {
      s.limb([0, 0, 0], [0, -0.4, 0], 0.072, 0.042, skin, 12).add(sphere(0.065, 10, 8), skin, [0, -0.13, 0.03], undefined, [0.9, 1.5, 0.9]);
      s.limb([0, -0.27, 0], [0, -0.42, 0], 0.056, 0.05, (_x, y) => (y > -0.33 && y < -0.3 ? 0xd42a34 : 0xf4f0e4), 12).add(sphere(0.055, 12, 8), 0xf4f0e4, [0, -0.44, -0.06], undefined, [0.9, 0.7, 2]);
    });
    const arm = hang(body, sx < 0 ? 'armL' : 'armR', [sx * 0.265, 0.45, 0], (s) => void s.add(sphere(0.082, 12, 9), skin).limb([0, 0, 0], [sx * 0.02, -0.28, 0], 0.07, 0.05, skin, 10));
    hang(arm, 'fore', [sx * 0.02, -0.28, 0], (s) => void s.limb([0, 0, 0], [0, 0, -0.25], 0.052, 0.036, skin, 10).add(sphere(0.056, 10, 8), skin, [0, 0, -0.29]).add(new THREE.CylinderGeometry(0.047, 0.047, 0.05, 12), 0xf4f0e4, [0, 0, -0.2], [Math.PI / 2, 0, 0]));
  }
}

/** Long and pale, stretched out level as it swims: the mantle goes first (-z), the arms stream behind. */
function octopus(g: THREE.Group): void {
  const skin = (x: number, y: number, z: number) => {
    const wrinkle = noise(x * 1.6, y * 1.6, z * 0.5, 5) * 0.4 + Math.max(0, Math.sin(y * 34 + Math.sin(z * 9) * 1.5)) * 0.22;
    return mix(mix(0xe2cdbc, 0xb7988a, wrinkle), 0xf2ead2, Math.max(0, Math.min(1, -y * 3.4 - 0.25)));
  };
  // Along an arm: the same skin, creamier and more golden towards the tip.
  const arm = (k: number) => (x: number, y: number, z: number) => mix(mix(0xdcc3aa, 0xb4917a, noise(x * 2, y * 2, z * 0.4, 9) * 0.5), 0xe6c48c, k * 0.2 + z * 0.2);
  const body = hang(g, 'body', [0, 0.75, 0], (s) => {
    // The mantle: a smooth, blunt sack, a little heavier below.
    s.add(sphere(0.42, 46, 32), skin, [0, -0.06, -0.8], [0.13, 0, 0], [0.84, 0.9, 1.75]);
    // The narrow neck and the head, then the web that holds the arms together.
    s.add(sphere(0.3, 30, 22), skin, [0, 0, -0.14], undefined, [0.94, 1, 1.75]);
    s.add(new THREE.CylinderGeometry(0.2, 0.3, 1.75, 30, 18, true).rotateX(Math.PI / 2), skin, [0, -0.01, 0.86], undefined, [0.86, 1, 1]);
    for (const sx of [-1, 1]) {
      // Eyes on the sides, high up: gold, with a black bar.
      s.add(sphere(0.1, 18, 12), 0xc8aa98, [sx * 0.2, 0.2, -0.16], undefined, [0.9, 0.9, 1.25]);
      s.add(sphere(0.068, 18, 12), 0xf4cc1c, [sx * 0.262, 0.215, -0.165], undefined, [0.6, 0.85, 1.15]);
      s.add(sphere(0.034, 12, 8), 0x0c0a08, [sx * 0.297, 0.217, -0.165], undefined, [0.45, 0.42, 1.35]);
      // The slit of the mantle behind the head.
      s.tube([[sx * 0.23, 0.02, -0.3], [sx * 0.27, -0.12, -0.27], [sx * 0.2, -0.27, -0.24]], 0.022, 0xa8643a, 10, 6);
    }
    // The spout under the head, orange.
    s.limb([0, -0.2, -0.26], [0, -0.38, -0.08], 0.13, 0.105, 0xe0a050, 16).limb([0, -0.38, -0.08], [0, -0.44, 0.1], 0.105, 0.085, 0xeab25c, 16);
    s.add(new THREE.CircleGeometry(0.07, 16), 0x5a2c18, [0, -0.442, 0.106], [0.32, 0, 0]);
  }, 0.68);
  for (let i = 0; i < 8; i++) {
    const a = ((i + 0.5) / 8) * Math.PI * 2;
    // In its own frame each arm runs along +z, with +y away from the bundle.
    const root = new THREE.Group();
    root.position.set(-Math.sin(a) * 0.15, Math.cos(a) * 0.15, 0.2);
    root.rotation.z = a;
    body.add(root);
    const len = 0.52 + ((i * 5) % 8) * 0.022;
    let on: THREE.Object3D = root;
    for (let k = 0; k < 5; k++) {
      const [ra, rb] = [0.125 - k * 0.023, k === 4 ? 0.006 : 0.102 - k * 0.023];
      on = hang(on, `t${i}_${k}`, k ? [0, 0, len] : [0, 0, 0], (s) => {
        s.add(sphere(ra, 12, 8), arm(k)).limb([0, 0, 0], [0, 0, len], ra, rb, arm(k), 12);
        const n = 6;
        for (let q = 0; q < n; q++) {
          const u = (q + 0.5) / n;
          const r = ra + (rb - ra) * u;
          for (const sx of [-1, 1]) s.add(sphere(Math.max(0.006, r * 0.26), 7, 5), 0xf6dfc4, [sx * r * 0.42, -r * 0.88, u * len], undefined, [1, 0.55, 1]);
        }
      }, 0.68);
    }
  }
}

function wings(on: THREE.Object3D, size: number, at: P3): void {
  for (const sx of [-1, 1]) {
    const w = new THREE.Group();
    w.name = sx < 0 ? 'wingL' : 'wingR';
    w.position.set(sx * at[0], at[1], at[2]);
    for (const [k, b] of [[1, 0.3], [0.68, 0.75]]) {
      const sh = new THREE.Shape().absellipse(size * 0.55 * k, 0, size * 0.56 * k, size * 0.2 * k, 0, Math.PI * 2);
      const m = new THREE.Mesh(new THREE.ShapeGeometry(sh, 14).rotateX(-Math.PI / 2).rotateY(sx < 0 ? Math.PI + b : -b), basic(0xdff2ff, { opacity: 0.42, side: THREE.DoubleSide, depthWrite: false }));
      w.add(m);
    }
    on.add(w);
  }
}

function bee(g: THREE.Group): void {
  const body = hang(g, 'body', [0, 0.38, 0], (s) => {
    s.add(sphere(0.27, 26, 18), (_x, _y, z) => (Math.floor((z + 2) * 8.2) % 2 ? 0x2a2018 : 0xf0b428), [0, -0.02, 0.32], [-0.18, 0, 0], [0.85, 0.85, 1.4]);
    s.add(sphere(0.19, 20, 14), (x, y, z) => mix(0xe8b040, 0xf8dc90, noise(x, y, z, 2)), [0, 0.03, -0.08]);
    for (const sx of [-1, 1]) for (let i = 0; i < 3; i++) s.tube([[sx * 0.1, -0.1, -0.14 + i * 0.09], [sx * 0.24, -0.2, -0.16 + i * 0.12], [sx * 0.2, -0.34, -0.1 + i * 0.15]], 0.016, 0x201810, 7, 5);
  });
  // The syringe: collar, plunger, barrel with its marks, and far too long a needle.
  const head = hang(body, 'head', [0, 0.05, -0.24], (s) => {
    s.add(new THREE.CylinderGeometry(0.2, 0.2, 0.035, 22), 0xe6eaee, [0, 0, 0.02], [Math.PI / 2, 0, 0]);
    s.add(new THREE.CylinderGeometry(0.135, 0.135, 0.05, 22), 0x30343a, [0, 0, -0.1], [Math.PI / 2, 0, 0]);
    s.limb([0, 0, 0], [0, 0, -0.1], 0.04, 0.04, 0xc8ced4);
    s.add(new THREE.CylinderGeometry(0.128, 0.128, 0.24, 22), 0x58d89a, [0, 0, -0.245], [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 6; i++) s.add(new THREE.BoxGeometry(i % 2 ? 0.05 : 0.09, 0.008, 0.008), 0x203040, [0.03, 0.143, -0.12 - i * 0.045], [0, 0, 0]);
    s.add(new THREE.ConeGeometry(0.145, 0.1, 22), 0xd8dee4, [0, 0, -0.44], [-Math.PI / 2, 0, 0]);
    s.limb([0, 0, -0.46], [0, 0, -0.56], 0.05, 0.036, 0xb8c0c8).limb([0, 0, -0.56], [0, 0, -1.18], 0.016, 0.01, 0xf0f4f8, 8);
    for (const sx of [-1, 1]) s.add(sphere(0.058, 12, 8), 0x180e0c, [sx * 0.15, 0.1, -0.06]).add(sphere(0.018, 8, 6), 0xffffff, [sx * 0.175, 0.125, -0.1]);
  }, 0.75);
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(0.145, 0.145, 0.34, 22, 1, true).rotateX(Math.PI / 2).translate(0, 0, -0.22), basic(0xd8f4ff, { opacity: 0.3, side: THREE.DoubleSide, depthWrite: false }));
  head.add(glass);
  wings(body, 0.62, [0.08, 0.17, -0.02]);
}

function fly(g: THREE.Group): void {
  const body = hang(g, 'body', [0, 0.18, 0], (s) => {
    s.add(sphere(0.16, 18, 12), (_x, _y, z) => (Math.floor((z + 2) * 16) % 2 ? 0x34343c : 0x4a4c58), [0, 0, 0.16], undefined, [0.85, 0.8, 1.2]);
    s.add(sphere(0.13, 16, 12), 0x3a3c46, [0, 0.03, -0.04]);
    s.add(sphere(0.1, 14, 10), 0x2a2a32, [0, 0.02, -0.17]);
    for (const sx of [-1, 1]) {
      s.add(sphere(0.092, 14, 10), (x, y, z) => mix(0xc02a2a, 0xe8584a, noise(x, y, z, 6)), [sx * 0.085, 0.06, -0.2], undefined, [0.85, 1.05, 0.95]);
      s.add(sphere(0.02, 6, 5), 0xffffff, [sx * 0.1, 0.12, -0.27]);
      for (let i = 0; i < 3; i++) s.tube([[sx * 0.06, -0.06, -0.1 + i * 0.09], [sx * 0.17, -0.1, -0.14 + i * 0.13], [sx * 0.2, -0.2, -0.14 + i * 0.16]], 0.01, 0x18181e, 6, 4);
    }
    s.limb([0, -0.03, -0.24], [0, -0.12, -0.28], 0.022, 0.03, 0x1c1c22, 7);
  });
  wings(body, 0.42, [0.05, 0.11, 0.0]);
}

/** A little old swordsman: moss green, a hooked nose and tusks, a jacket tied with a rope; his sabre is light. */
function goblin(g: THREE.Group): void {
  const skin = (x: number, y: number, z: number) => mix(mix(0x82a040, 0x648438, noise(x * 0.5, y * 0.5, z * 0.5, 4) * 0.6), 0xaeb866, Math.max(0, -y * 1.2));
  const cloth = (x: number, y: number, z: number) => mix(0x8c8c8a, 0x70706f, noise(x * 0.6, y * 0.6, z * 0.6, 6) * 0.8);
  const jacket = (x: number, y: number, z: number) => (z < -0.06 && Math.abs(x + (y - 0.2) * 0.35) < 0.022 ? 0xd8b46a : cloth(x, y, z));
  const trousers = (x: number, y: number, z: number) => mix(0x555556, 0x404042, noise(x * 2, y * 2, z * 2, 7) * 0.8);
  const body = hang(g, 'body', [0, 0.42, 0], (s) => {
    s.add(lathe([[0.2, -0.13], [0.19, -0.02], [0.15, 0.06], [0.2, 0.2], [0.19, 0.3], [0.08, 0.37]], 24), jacket, undefined, undefined, [1.08, 1, 0.86]);
    // The rope round his waist, its ends hanging; a gourd at his hip.
    for (const y of [0.03, 0.065]) s.add(new THREE.TorusGeometry(0.165, 0.021, 8, 28), 0xc8a45a, [0, y, 0], [Math.PI / 2, 0, 0], [1.05, 0.86, 1]);
    for (const sx of [-1, 1]) s.tube([[0.03, 0.04, -0.15], [0.03 + sx * 0.03, -0.05, -0.19], [0.03 + sx * 0.045, -0.17, -0.18]], 0.013, 0xc8a45a, 8, 6);
    s.add(sphere(0.075, 16, 12), 0xa8602c, [-0.2, -0.04, 0.05]).add(sphere(0.048, 14, 10), 0xb8702e, [-0.2, 0.06, 0.05]).add(new THREE.CylinderGeometry(0.014, 0.018, 0.04, 8), 0x3a2414, [-0.2, 0.115, 0.05]);
    // The hood's cape about his shoulders.
    s.add(lathe([[0.245, 0.2], [0.225, 0.27], [0.16, 0.36], [0.1, 0.4]], 26), cloth, undefined, undefined, [1.1, 1, 0.9]);
    // Big wooden beads.
    for (let i = 0; i < 15; i++) {
      const a = (i / 15) * Math.PI * 2;
      s.add(sphere(0.026, 10, 8), i % 5 ? 0x7a3a20 : 0xd8d0b8, [Math.sin(a) * 0.135, 0.3 - Math.max(0, Math.cos(a)) * 0.09, -Math.cos(a) * (0.11 + Math.max(0, Math.cos(a)) * 0.06)]);
    }
    s.limb([0, 0.33, 0], [0, 0.42, -0.02], 0.07, 0.065, skin);
  });
  hang(body, 'head', [0, 0.52, -0.03], (s) => {
    s.add(sphere(0.21, 32, 24), skin, [0, 0.06, 0], undefined, [1.02, 0.92, 1]);
    // Jaw, cheeks, a heavy brow.
    s.add(sphere(0.14, 22, 16), skin, [0, -0.06, -0.07], undefined, [1.15, 0.75, 1]);
    for (const sx of [-1, 1]) {
      s.add(sphere(0.07, 14, 10), skin, [sx * 0.11, 0.0, -0.13]);
      s.limb([sx * 0.03, 0.105, -0.2], [sx * 0.155, 0.145, -0.13], 0.034, 0.024, skin, 10);
      for (let i = 0; i < 4; i++) s.limb([sx * (0.05 + i * 0.03), 0.125 + i * 0.008, -0.215 + i * 0.018], [sx * (0.075 + i * 0.045), 0.17 + i * 0.012, -0.22 + i * 0.03], 0.012, 0.003, 0xe4e0d0, 6);
      s.add(sphere(0.04, 16, 12), 0xffc428, [sx * 0.08, 0.065, -0.172], undefined, [1.15, 0.8, 0.8]);
      s.add(sphere(0.017, 10, 8), 0x1a0c04, [sx * 0.078, 0.062, -0.2], undefined, [0.5, 1.4, 0.6]);
      // Long torn ears, straight out and drooping, with a ring in each.
      s.add(new THREE.ConeGeometry(0.075, 0.34, 14), skin, [sx * 0.34, 0.03, 0.03], [0, 0, -sx * 1.78], [1, 1, 0.38]);
      s.add(new THREE.ConeGeometry(0.045, 0.24, 12), 0xa86a4c, [sx * 0.31, 0.034, 0.005], [0, 0, -sx * 1.78], [1, 1, 0.3]);
      s.add(new THREE.TorusGeometry(0.03, 0.008, 6, 16), 0xe8bc4c, [sx * 0.39, -0.045, 0.02]);
      // Tusks.
      s.add(new THREE.ConeGeometry(0.017, 0.085, 8), 0xf0e8cc, [sx * 0.07, -0.055, -0.195], [-0.15, 0, sx * 0.18]);
    }
    // The nose: long and hooked, with a wart.
    s.tube([[0, 0.06, -0.19], [0, 0.03, -0.28], [0, -0.02, -0.33], [0, -0.065, -0.315]], 0.036, skin, 14, 10);
    s.add(sphere(0.045, 14, 10), skin, [0, -0.02, -0.315], undefined, [1.05, 1, 0.85]).add(sphere(0.013, 8, 6), 0x9a8a3c, [0.035, 0.0, -0.33]);
    s.tube([[-0.1, -0.075, -0.17], [-0.03, -0.092, -0.212], [0.03, -0.092, -0.212], [0.1, -0.075, -0.17]], 0.009, 0x2c2c14, 12, 6);
    // A deep hood, its edge bound with cord, its tip hanging down behind; a wisp of beard.
    s.add(new THREE.SphereGeometry(0.255, 34, 22, 0, Math.PI * 2, 0, Math.PI * 0.68), cloth, [0, 0.07, 0.015], [1.22, 0, 0], [1.02, 1, 1.02]);
    s.add(new THREE.TorusGeometry(0.217, 0.017, 10, 44), 0xc8a45a, [0, 0.025, -0.115], [-0.35, 0, 0], [1.02, 1.02, 1]);
    s.tube([[0, 0.2, 0.13], [0, 0.27, 0.24], [0, 0.22, 0.36], [0, 0.1, 0.42]], 0.055, cloth, 14, 12);
    s.add(sphere(0.058, 12, 10), cloth, [0, 0.09, 0.425]).add(sphere(0.026, 10, 8), 0xc8a45a, [0, 0.03, 0.435]);
    for (let i = -2; i <= 2; i++) s.tube([[i * 0.02, -0.14, -0.15], [i * 0.025, -0.2, -0.17], [i * 0.014, -0.28 + Math.abs(i) * 0.03, -0.15]], 0.009, 0xe4e0d0, 7, 5);
  });
  for (const sx of [-1, 1]) {
    const leg = hang(body, sx < 0 ? 'legL' : 'legR', [sx * 0.095, -0.08, 0], (s) => void s.add(sphere(0.1, 14, 10), trousers).limb([0, 0, 0], [sx * 0.02, -0.16, -0.02], 0.1, 0.085, trousers, 12));
    hang(leg, 'shin', [sx * 0.02, -0.16, -0.02], (s) => {
      s.limb([0, 0.01, 0], [0, -0.11, 0.01], 0.075, 0.045, trousers, 12);
      for (let i = 0; i < 3; i++) s.add(new THREE.TorusGeometry(0.044, 0.012, 6, 14), 0xd0c4a4, [0, -0.085 - i * 0.02, 0.01], [Math.PI / 2 + (i - 1) * 0.2, 0, 0]);
      s.add(sphere(0.055, 14, 10), skin, [0, -0.15, -0.035], undefined, [1, 0.62, 1.5]);
      for (let i = -1; i <= 1; i++) s.add(sphere(0.027, 10, 8), skin, [i * 0.036, -0.158, -0.115], undefined, [0.9, 0.8, 1.4]).add(new THREE.ConeGeometry(0.012, 0.035, 6), 0xe4d8b0, [i * 0.038, -0.16, -0.16], [-Math.PI / 2, 0, 0]);
    });
    const arm = hang(body, sx < 0 ? 'armL' : 'armR', [sx * 0.2, 0.26, 0], (s) => void s.add(sphere(0.078, 14, 10), cloth).limb([0, 0, 0], [sx * 0.03, -0.15, -0.01], 0.078, 0.095, cloth, 12));
    const fore = hang(arm, 'fore', [sx * 0.03, -0.15, -0.01], (s) => {
      s.limb([0, 0.02, 0], [0, 0, -0.17], 0.042, 0.034, skin, 10).add(sphere(0.046, 12, 9), skin, [0, 0, -0.2]);
      for (let i = 0; i < 3; i++) s.limb([-0.03 + i * 0.03, 0.02, -0.225], [-0.03 + i * 0.03, -0.03, -0.235], 0.015, 0.012, skin, 7);
    });
    if (sx > 0) {
      const sword = new THREE.Group();
      sword.name = 'sword';
      sword.position.set(0, 0, -0.21);
      const hilt = new Sculpt(0.7);
      hilt.limb([0, -0.13, 0], [0, 0.09, 0], 0.02, 0.022, 0x2a1c14, 10).add(new THREE.CylinderGeometry(0.05, 0.05, 0.014, 16), 0xe0b04c, [0, 0.1, 0]).add(sphere(0.026, 10, 8), 0xe0b04c, [0, -0.14, 0]);
      sword.add(hilt.joint('hilt', [0, 0, 0]));
      // A curved blade of light: a white core, green round it.
      const curve = new THREE.CatmullRomCurve3([[0, 0.11, 0], [0, 0.4, -0.015], [0, 0.7, 0.02], [0, 0.98, 0.11]].map((q) => new THREE.Vector3(...(q as P3))));
      for (const [r, color, o] of [[0.017, 0xeaffea, 1], [0.036, 0x3cff58, 0.55], [0.07, 0x10e83a, 0.24]] as const) {
        const q = new THREE.Mesh(new THREE.TubeGeometry(curve, 16, r, 10), basic(color, { opacity: o, depthWrite: o === 1 }));
        const tip = new THREE.Mesh(sphere(r, 10, 8), q.material);
        tip.position.set(0, 0.98, 0.11);
        sword.add(q, tip);
      }
      fore.add(sword);
    }
  }
  // What the eye sees of the blade when he strikes.
  const arc = new THREE.Group();
  arc.name = 'arc';
  arc.position.y = 0.2;
  for (const [a, b, color, o] of [[0.75, 1.32, 0x20f040, 0.3], [1.12, 1.3, 0xd8ffd8, 0.75]] as const) arc.add(new THREE.Mesh(new THREE.RingGeometry(a, b, 40, 1, 0, Math.PI * 1.15).rotateX(-Math.PI / 2), basic(color, { opacity: o, depthWrite: false, side: THREE.DoubleSide })));
  arc.visible = false;
  body.add(arc);
}

const BUILD: Record<MidId, (g: THREE.Group) => void> = { doctor, wheel, ghost, dashman, octopus, bee, flies: fly, goblin };

/** Copy of a built body (the flies are eight alike). */
export function buildMidMesh(id: MidId): THREE.Group {
  const g = new THREE.Group();
  BUILD[id](g);
  const joints: Record<string, THREE.Object3D> = {};
  g.traverse((o) => {
    if (o.name) joints[o.name === 'shin' || o.name === 'fore' ? o.parent!.name + '_' + o.name : o.name] = o;
  });
  g.userData.joints = joints;
  return g;
}

export type MidPose = 'rest' | 'ready' | 'strike' | 'low' | 'spin' | 'dart' | 'kick' | 'guard' | 'dizzy' | 'down';

/** Turn joint `n` towards angles at a rate (1/s). */
export function animateMid(g: THREE.Group, id: MidId, pose: MidPose, t: number, walk: number, speed: number, dt: number): void {
  const J = g.userData.joints as Record<string, THREE.Object3D>;
  const k = 1 - Math.exp(-dt * (pose === 'strike' ? 22 : 9));
  const to = (n: string, x: number, y = 0, z = 0) => {
    const j = J[n];
    if (!j) return;
    j.rotation.x += (x - j.rotation.x) * k;
    j.rotation.y += (y - j.rotation.y) * k;
    j.rotation.z += (z - j.rotation.z) * k;
  };
  const lift = (n: string, dy: number) => {
    const j = J[n];
    if (j) j.position.y += ((j.userData.home as P3)[1] + dy - j.position.y) * k;
  };
  const s = Math.sin;
  const dizzy = pose === 'dizzy' ? 1 : 0;
  if (id === 'doctor') {
    to('body', pose === 'strike' ? 1.0 : pose === 'ready' ? -0.25 : 0.08 + speed * 0.04, 0, s(t * 1.3) * 0.05 + dizzy * s(t * 6) * 0.3);
    to('armR', pose === 'strike' ? 2.7 : pose === 'ready' ? -2.5 : pose === 'spin' ? 2.6 : 0.25 + s(t * 1.7) * 0.1, 0, pose === 'spin' ? 0.3 : 0.1);
    to('armL', pose === 'strike' ? -0.7 : pose === 'spin' ? 2.6 : 0.2 - s(t * 1.7) * 0.1, 0, pose === 'spin' ? -0.3 : -0.1);
    to('legL', 0.25 + s(t * 1.5) * 0.14);
    to('legR', 0.1 - s(t * 1.5) * 0.14);
    to('head', pose === 'strike' ? -0.7 : 0, 0, s(t * 2) * 0.06);
    const rate = pose === 'spin' ? 9 : dizzy ? -14 : 1;
    J.minute.rotation.z -= dt * rate;
    J.hour.rotation.z -= (dt * rate) / 6;
  } else if (id === 'wheel') {
    J.rim.rotation.x -= dt * (pose === 'ready' ? 17 : pose === 'spin' ? 13 : speed / 1.15);
    to('body', 0, 0, pose === 'spin' ? s(t * 9) * 0.3 : pose === 'ready' ? s(t * 34) * 0.05 : dizzy ? s(t * 4) * 0.5 : s(t * 2) * 0.05);
    J.fire.children.forEach((f, i) => {
      const a = f.userData.a as number;
      // Flames always lick upwards, and back from where it goes.
      const up = Math.cos(a);
      f.rotation.x = a + Math.sin(a) * -0.75 + s(t * 11 + i * 1.7) * 0.25 + Math.min(1, speed / 14) * 0.5;
      f.scale.set(1, (dizzy ? 0.35 : 0.75 + up * 0.35 + (pose === 'ready' || pose === 'strike' ? 0.5 : 0)) * (0.8 + 0.35 * s(t * 15 + i * 2.3)), 1);
    });
  } else if (id === 'ghost') {
    lift('body', s(t * 1.4) * 0.09 + (pose === 'ready' ? 0.25 : 0));
    to('body', pose === 'strike' ? 0.55 : pose === 'ready' ? -0.2 : 0.06 + speed * 0.05, 0, s(t * 0.9) * 0.05 + dizzy * s(t * 5) * 0.25);
    const arm = pose === 'ready' ? 2.75 : pose === 'strike' ? 0.75 : pose === 'spin' ? 1.4 : 0.3 + s(t * 1.2) * 0.12;
    to('armL', arm, 0, pose === 'spin' ? -1.1 : -0.12);
    to('armR', arm, 0, pose === 'spin' ? 1.1 : 0.12);
    to('head', pose === 'ready' ? 0.35 : pose === 'spin' ? -0.4 : 0.1, s(t * 0.7) * 0.15);
  } else if (id === 'dashman') {
    // Always running, on the spot if it must.
    const w = walk * 2.1;
    const run = dizzy ? 0.12 : pose === 'low' ? 0.2 : 1;
    to('body', pose === 'low' ? -0.95 : dizzy ? 0.2 : 0.12 + Math.min(0.35, speed * 0.028), dizzy ? s(t * 5) * 0.4 : s(w) * 0.12, dizzy * s(t * 4) * 0.35);
    lift('body', pose === 'low' ? -0.5 : Math.abs(s(w)) * 0.09 * run - dizzy * 0.12);
    const snap = 1 - Math.exp(-dt * 30);
    for (const [L, A, f] of [['legL', 'armR', 0], ['legR', 'armL', Math.PI]] as const) {
      const q = s(w + f);
      const set = (n: string, x: number) => J[n] && (J[n].rotation.x += (x - J[n].rotation.x) * snap);
      set(L, pose === 'low' ? (f ? 1.35 : 0.9) : q * 1.05 * run + 0.25 * run);
      set(L + '_shin', pose === 'low' ? (f ? 0 : -1.4) : -(0.35 + Math.max(0, Math.cos(w + f)) * 1.5) * run);
      set(A, pose === 'strike' ? 1.7 : q * 1.0 * run + dizzy * 0.4);
      set(A + '_fore', dizzy ? -1 : 0.25);
    }
    to('head', pose === 'low' ? 0.8 : dizzy ? 0.3 : 0, dizzy * s(t * 7) * 0.9);
  } else if (id === 'goblin') {
    const body = J.body;
    const run = Math.min(1, speed / 5);
    const w = walk * 3.2;
    const fast = 1 - Math.exp(-dt * 34);
    const set = (n: string, x: number, y = 0, z = 0) => {
      const r = J[n].rotation;
      r.x += (x - r.x) * fast;
      r.y += (y - r.y) * fast;
      r.z += (z - r.z) * fast;
    };
    J.arc.visible = pose === 'strike' || pose === 'spin' || pose === 'guard';
    // (Arms out straight when he holds the blade before him: never across his own face.)
    const held = pose === 'rest' || pose === 'guard';
    set('armR_fore', held ? -0.75 : 0);
    set('armL_fore', held ? -0.6 : 0);
    J.arc.position.x = pose === 'spin' ? 0.17 : 0;
    if (pose === 'spin') {
      // Head over heels.
      body.rotation.x -= dt * 34;
      body.rotation.y += -body.rotation.y * fast;
      J.arc.rotation.set(0, 0, Math.PI / 2 - 0.3);
    } else if (pose === 'dart' || pose === 'kick') {
      // Stretched out along his flight; gathered against the wall behind him.
      set('body', pose === 'dart' ? -1.15 : -0.95);
    } else {
      // (Turns over are forgotten.)
      body.rotation.x = Math.atan2(s(body.rotation.x), Math.cos(body.rotation.x));
      body.rotation.y = Math.atan2(s(body.rotation.y), Math.cos(body.rotation.y));
      const cut = Math.floor(t * 9) % 2 ? 1 : -1;
      set('body', pose === 'strike' ? -0.35 : pose === 'ready' ? -0.3 : pose === 'down' ? -0.5 : -0.1 - run * 0.25, pose === 'strike' ? cut * 0.8 : pose === 'guard' ? cut * 0.3 : pose === 'ready' ? 0.7 : dizzy * s(t * 5) * 0.4, dizzy * s(t * 4) * 0.35);
      J.arc.rotation.set(cut * 0.35, cut * 0.8 - 0.3, cut * 0.4);
    }
    const low = pose === 'ready' ? 0.09 : pose === 'down' ? 0.06 + s(t * 8) * 0.02 : 0;
    lift('body', Math.abs(s(w)) * 0.05 * run - low - dizzy * 0.05);
    for (const [L, f] of [['legL', 0], ['legR', Math.PI]] as const) {
      const q = s(w + f) * run;
      set(L, pose === 'spin' ? 1.5 : pose === 'dart' ? (f ? -0.5 : 0.5) : pose === 'kick' ? (f ? 0.9 : 0.35) : low ? 0.75 : q * 0.95, 0, (f ? 1 : -1) * (low ? 0.25 : 0.06));
      set(L + '_shin', pose === 'spin' ? -1.8 : pose === 'dart' ? (f ? -0.2 : -1.3) : pose === 'kick' ? (f ? -1.5 : -0.9) : low ? -1.0 : -0.15 - Math.max(0, Math.cos(w + f)) * 1.1 * run);
    }
    if (pose === 'strike') {
      const c = Math.floor(t * 9) % 2 ? 1 : -1;
      set('armR', 1.5, c * 0.9, 0);
      set('sword', -1.35, 0, c * 0.5);
    } else if (pose === 'dart' || pose === 'kick') {
      // The blade trails.
      set('armR', -0.5, 0, 0.35);
      set('sword', -1.9, 0, 0);
    } else if (pose === 'spin') {
      set('armR', 1.5, 0, 0);
      set('sword', -1.5, 0, 0);
    } else {
      // Held out before him, or whipped across a shot; drawn back over the shoulder; hanging.
      set('armR', pose === 'ready' ? 1.9 : pose === 'down' ? 0.1 : 1.05 + s(t * 2) * 0.05, pose === 'ready' ? -0.7 : 0, 0);
      set('sword', pose === 'ready' ? 0.7 : pose === 'down' ? -1.9 : -1.15 + s(t * 2) * 0.05, 0, pose === 'guard' ? (Math.floor(t * 9) % 2 ? 0.95 : -0.95) : pose === 'rest' ? -0.4 : 0);
    }
    set('armL', held ? 0.7 : pose === 'ready' ? 1.2 : pose === 'down' ? 0.5 : pose === 'spin' ? 1.4 : -0.6, held ? -0.35 : 0, 0);
    to('head', pose === 'spin' ? -0.4 : pose === 'dart' || pose === 'kick' ? 0.8 : pose === 'ready' ? 0.3 : pose === 'down' ? 0.25 + s(t * 8) * 0.06 : run * 0.2, dizzy * s(t * 6) * 0.6, 0);
  } else if (id === 'octopus') {
    // Swimming in pulses: the arms part a little, then close and drive it on.
    const beat = s(t * 2.4);
    lift('body', s(t * 1.7) * 0.1);
    to('body', pose === 'strike' ? 0.5 : pose === 'ready' ? 0.22 : beat * 0.05, 0, dizzy * s(t * 5) * 0.8);
    const b = J.body;
    const full = pose === 'ready' ? 1.14 : 1 - beat * 0.02;
    b.scale.x += (full - b.scale.x) * k;
    b.scale.y += (full - b.scale.y) * k;
    for (let i = 0; i < 8; i++)
      for (let q = 0; q < 5; q++) {
        const wave = s(t * 2.4 - q * 0.75 + i * 0.35) * (0.03 + q * 0.028);
        // (Less than zero: away from the bundle.)
        const open = pose === 'spin' ? (q ? -0.05 : -0.42) : pose === 'strike' ? (q ? 0.13 : -0.62) : pose === 'ready' ? 0.02 : q === 0 ? -0.05 - Math.max(0, beat) * 0.08 : q === 4 ? -0.07 : 0.012;
        to(`t${i}_${q}`, open + wave * (pose === 'spin' ? 0.3 : 1), wave * 0.5);
      }
  } else {
    // Bee and fly: the wings never rest.
    const flap = s(t * 70) * 0.75 + 0.2;
    if (J.wingL) J.wingL.rotation.z = -flap;
    if (J.wingR) J.wingR.rotation.z = flap;
    lift('body', s(t * 5) * 0.05);
    to('body', pose === 'ready' ? 0.35 : pose === 'strike' ? 0 : pose === 'spin' ? 0.9 : -0.12, 0, s(t * 3) * 0.1 + dizzy * s(t * 9) * 0.6);
    to('head', pose === 'ready' ? -0.35 : pose === 'spin' ? -0.2 : pose === 'strike' ? 0 : 0.12);
  }
}
