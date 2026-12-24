/**
 * Meshes for items and props. Geometries are shared (never disposed);
 * materials are per-object so they can carry the baked brightness of their
 * location, and are disposed with the chunk (userData.ownMat).
 */
import * as THREE from 'three';
import { itemOf, type ItemId } from '../items/itemDefs';
import { buildWeaponModel } from '../weapons/weaponModels';
import { relicInfo } from '../weapons/relicDefs';
import { weaponGenome } from '../weapons/weaponGenome';
import { isGun, isRelic } from '../weapons/weaponIndex';
import type { Prop } from './chunkData';
import { getTexture } from '../proc-tex/textures';
import { patchMaterial } from '../systems/lighting';
import { buildAvatar } from '../player/avatar';

const geoCache = new Map<string, THREE.BufferGeometry>();
function geo(key: string, make: () => THREE.BufferGeometry): THREE.BufferGeometry {
  let g = geoCache.get(key);
  if (!g) geoCache.set(key, (g = make()));
  return g;
}

function mat(color: number | THREE.Color, brightness: number, map?: THREE.Texture, opts: Partial<THREE.MeshBasicMaterialParameters> = {}) {
  const c = new THREE.Color(color).multiplyScalar(brightness);
  return patchMaterial(new THREE.MeshBasicMaterial({ color: c, ...(map ? { map } : {}), ...opts }));
}

function part(g: THREE.BufferGeometry, m: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(g, m);
  mesh.position.set(x, y, z);
  mesh.userData.sharedGeo = true;
  mesh.userData.ownMat = true;
  return mesh;
}

/** PET bottle profile (radius, height) for a LatheGeometry, ~0.26m tall. */
function bottleGeometry(): THREE.BufferGeometry {
  const pts: Array<[number, number]> = [
    [0.0, 0.0],
    [0.03, 0.0],
    [0.036, 0.006],
    [0.037, 0.02],
    [0.036, 0.03],
    [0.037, 0.04],
    [0.037, 0.15],
    [0.036, 0.165],
    [0.03, 0.19],
    [0.02, 0.205],
    [0.0135, 0.215],
    [0.0135, 0.225],
    [0.0, 0.225],
  ];
  return new THREE.LatheGeometry(
    pts.map(([r, y]) => new THREE.Vector2(r, y)),
    20,
  );
}

/** Build a small world model for an item. `light` is the baked brightness at its spot. */
export function buildItemMesh(id: ItemId, light: number): THREE.Group {
  const b = Math.min(1.3, 0.45 + light * 0.9);
  const def = itemOf(id);
  if (def.kind === 'weapon') {
    // Lying on its side on the ground.
    const w = buildWeaponModel(def.weapon!, Math.max(0.5, b));
    w.rotation.set(0, 0, Math.PI / 2);
    w.position.y = id === 'axe' ? 0.03 : id === 'rocket' ? 0.065 : 0.025;
    const g = new THREE.Group();
    g.add(w);
    const relic = isRelic(id) ? relicInfo(id) : null;
    const gun = isGun(id) ? weaponGenome(id) : null;
    if (relic || gun) w.position.y = 0.05;
    if (relic) {
      // It floats upright in a shaft of its boss's light.
      w.rotation.set(Math.PI / 2 - 0.35, 0, 0);
      w.position.y = 0.75;
      w.scale.setScalar(1.5);
    }
    if (relic || (gun && gun.rarity >= 2)) {
      const c = relic ? relic.glow : (gun!.def.fx?.color ?? 0xffe08a);
      const h = relic ? 2.4 : 0.9;
      const shaft = part(geo('shine', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0)), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: relic ? 0.12 : 0.1, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
      shaft.scale.set(relic ? 0.5 : 0.35, h, relic ? 0.5 : 0.35);
      const disc = part(geo('shine-disc', () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: 0.35, depthWrite: false }), 0, 0.02, 0);
      disc.scale.setScalar(relic ? 0.5 : 0.35);
      g.add(shaft, disc);
    }
    if (id === 'kunai')
      for (let k = 1; k < 4; k++) {
        const c = buildWeaponModel('kunai', Math.max(0.5, b));
        c.rotation.set(0, k * 0.3, Math.PI / 2);
        c.position.set(k * 0.03, 0.025, k * 0.02);
        g.add(c);
      }
    return g;
  }
  if (def.kind === 'scroll') {
    // A half-open roll of old paper standing in a faint light, its rods capped in red.
    const g = new THREE.Group();
    const roll = new THREE.Group();
    const paper = mat(0xe8d8a8, Math.max(0.75, b));
    const add = (key: string, make: () => THREE.BufferGeometry, m: THREE.Material, x: number, y: number) => roll.add(part(geo(key, make), m, x, y, 0));
    add('scroll-sheet', () => new THREE.BoxGeometry(0.2, 0.3, 0.006), paper, 0, 0);
    for (const s of [1, -1]) {
      add('scroll-roll', () => new THREE.CylinderGeometry(0.026, 0.026, 0.21, 12).rotateZ(Math.PI / 2), mat(0xcdb880, Math.max(0.75, b)), 0, s * 0.16);
      for (const e of [1, -1]) add('scroll-cap', () => new THREE.CylinderGeometry(0.017, 0.017, 0.035, 10).rotateZ(Math.PI / 2), mat(0x9a2c24, Math.max(0.8, b)), e * 0.12, s * 0.16);
    }
    for (let i = 0; i < 4; i++) roll.add(part(geo('scroll-ink', () => new THREE.BoxGeometry(0.012, 1, 0.009)), mat(0x4a3428, 1), -0.06 + i * 0.04, 0.02 - (i % 2) * 0.02, 0));
    roll.children.slice(-4).forEach((m, i) => (m.scale.y = 0.16 + (i % 3) * 0.02));
    roll.position.y = 0.3;
    roll.scale.setScalar(1.5);
    roll.rotation.set(-1.2, 0, 0.25);
    const shaft = part(geo('shine', () => new THREE.CylinderGeometry(1, 1, 1, 20, 1, true).translate(0, 0.5, 0)), new THREE.MeshBasicMaterial({ color: 0xffe0a0, transparent: true, opacity: 0.14, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending }));
    shaft.scale.set(0.34, 1.1, 0.34);
    const disc = part(geo('shine-disc', () => new THREE.CircleGeometry(1, 24).rotateX(-Math.PI / 2)), new THREE.MeshBasicMaterial({ color: 0xffd080, transparent: true, opacity: 0.4, depthWrite: false }), 0, 0.02, 0);
    disc.scale.setScalar(0.34);
    g.add(roll, shaft, disc);
    return g;
  }
  const g = new THREE.Group();
  // Clear plastic body with a faint tint.
  const body = part(
    geo('pet-body', bottleGeometry),
    mat(0xd8ecf2, b, undefined, { transparent: true, opacity: 0.55, depthWrite: false }),
  );
  // Water inside, slightly smaller.
  const water = part(
    geo('pet-water', () => new THREE.CylinderGeometry(0.034, 0.034, 0.15, 16)),
    mat(0xf0ecd8, b * 0.95, undefined, { transparent: true, opacity: 0.6, depthWrite: false }),
    0,
    0.083,
    0,
  );
  const label = part(
    geo('pet-label', () => new THREE.CylinderGeometry(0.0385, 0.0385, 0.07, 20, 1, true)),
    mat(0xffffff, b, getTexture('label-almond').texture),
    0,
    0.095,
    0,
  );
  const cap = part(geo('pet-cap', () => new THREE.CylinderGeometry(0.016, 0.016, 0.022, 14)), mat(0x2f78c8, b), 0, 0.236, 0);
  g.add(water, label, body, cap);
  // Lay some bottles on their side? Keep upright: easier to spot.
  return g;
}

function doorMesh(color: number, b: number, window: boolean): THREE.Group {
  const g = new THREE.Group();
  const hex = color.toString(16).padStart(6, '0');
  const tex = getTexture(`door:${hex}:${window ? 1 : 0}`).texture;
  g.add(part(geo('door-frame', () => new THREE.BoxGeometry(1.12, 2.16, 0.04)), mat(new THREE.Color(color).multiplyScalar(0.55), b), 0, 1.08, 0.015));
  g.add(part(geo('door-slab', () => new THREE.BoxGeometry(0.96, 2.05, 0.05)), mat(0xffffff, b, tex), 0, 1.03, 0.04));
  g.add(part(geo('door-knob', () => new THREE.SphereGeometry(0.035, 10, 8)), mat(0xc8c0a0, b), 0.36, 1.0, 0.09));
  return g;
}

const texCache = new Map<string, THREE.CanvasTexture>();
function canvasTex(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  let t = texCache.get(key);
  if (!t) {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    draw(c.getContext('2d')!);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    texCache.set(key, t);
  }
  return t;
}

/**
 * The survey base's reinforced door (outside and inside): a heavy steel
 * slab with rivets and a wheel lock in a yellow-and-black frame, a green
 * lamp and a stencilled plate. Unlike the doors that lead to other levels.
 */
function baseDoorMesh(b: number, inside: boolean): THREE.Group {
  const g = new THREE.Group();
  const stripes = canvasTex('hazard', 64, 64, (x) => {
    x.fillStyle = '#e0b818';
    x.fillRect(0, 0, 64, 64);
    x.fillStyle = '#1a1a1a';
    for (let i = -64; i < 128; i += 22) {
      x.beginPath();
      x.moveTo(i, 0);
      x.lineTo(i + 11, 0);
      x.lineTo(i - 53, 64);
      x.lineTo(i - 64, 64);
      x.closePath();
      x.fill();
    }
  });
  const plate = canvasTex(inside ? 'base-plate-exit' : 'base-plate', 256, 64, (x) => {
    x.fillStyle = '#2c3a2c';
    x.fillRect(0, 0, 256, 64);
    x.fillStyle = '#e8e4c8';
    x.font = inside ? 'bold 36px sans-serif' : 'bold 30px sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(inside ? 'EXIT' : 'SURVEY BASE', 128, 34);
  });
  const frame = mat(0xffffff, b, stripes);
  g.add(part(geo('bd-top', () => new THREE.BoxGeometry(1.5, 0.16, 0.08)), frame, 0, 2.3, 0.03));
  g.add(part(geo('bd-side', () => new THREE.BoxGeometry(0.16, 2.38, 0.08)), frame, -0.67, 1.15, 0.03));
  g.add(part(geo('bd-side', () => new THREE.BoxGeometry(0.16, 2.38, 0.08)), mat(0xffffff, b, stripes), 0.67, 1.15, 0.03));
  g.add(part(geo('bd-slab', () => new THREE.BoxGeometry(1.18, 2.2, 0.09)), mat(0x5a6260, b), 0, 1.1, 0.05));
  for (const y of [0.25, 1.1, 1.95]) for (const x of [-0.5, 0.5]) g.add(part(geo('bd-rivet', () => new THREE.SphereGeometry(0.022, 6, 5)), mat(0x8a928e, b), x, y, 0.1));
  const wheel = part(geo('bd-wheel', () => new THREE.TorusGeometry(0.15, 0.022, 6, 18)), mat(0xa8302a, b), 0, 1.15, 0.12);
  g.add(wheel);
  g.add(part(geo('bd-hub', () => new THREE.CylinderGeometry(0.035, 0.035, 0.05, 10).rotateX(Math.PI / 2)), mat(0x8a928e, b), 0, 1.15, 0.12));
  g.add(part(geo('bd-plate', () => new THREE.BoxGeometry(0.62, 0.16, 0.02)), mat(0xffffff, Math.max(0.8, b), plate), 0, 1.78, 0.11));
  g.add(part(geo('bd-lamp', () => new THREE.SphereGeometry(0.06, 10, 8)), mat(0x5cff7a, 1.2), 0, 2.48, 0.06));
  return g;
}

/** A living survey member: an orange jumpsuit, a hard hat with a lamp. */
function surveyorMesh(): THREE.Group {
  const body = buildAvatar('researcher');
  body.traverse((o) => {
    if ((o as THREE.Mesh).isMesh) o.userData.ownMat = true;
  });
  // The body faces -Z; props face +Z.
  body.rotation.y = Math.PI;
  const g = new THREE.Group();
  g.add(body);
  return g;
}

/** Build a prop. The prop's front faces +Z before rotation. */
export function buildPropMesh(p: Prop, light: number): THREE.Group {
  let g = new THREE.Group();
  const b = Math.min(1.1, 0.3 + light);
  if (p.kind === 'spot' || p.kind === 'npc') {
    // (Drawn by the level, or by the town's people.)
  } else if (p.kind === 'exit-door') {
    const door = part(geo('door', () => new THREE.BoxGeometry(1.0, 2.1, 0.05)), mat(0xffffff, b, getTexture('metal-door').texture), 0, 1.05, 0.025);
    const frame = part(geo('doorframe', () => new THREE.BoxGeometry(1.14, 2.18, 0.03)), mat(0x3b443e, b), 0, 1.09, 0.012);
    const bar = part(geo('pushbar', () => new THREE.BoxGeometry(0.7, 0.05, 0.05)), mat(0xb8bcb8, b), 0, 1.0, 0.07);
    const sign = part(geo('exitsign', () => new THREE.BoxGeometry(0.46, 0.22, 0.04)), mat(0xffffff, 1.1, getTexture('exit-sign').texture), 0, 2.4, 0.03);
    g.add(frame, door, bar, sign);
  } else if (p.kind === 'glass-door') {
    const fm = () => mat(0xa8b0b4, b);
    const frameTop = part(geo('gf-top', () => new THREE.BoxGeometry(1.9, 0.08, 0.08)), fm(), 0, 2.24, 0.04);
    const frameL = part(geo('gf-side', () => new THREE.BoxGeometry(0.08, 2.28, 0.08)), fm(), -0.95, 1.14, 0.04);
    const frameR = part(geo('gf-side', () => new THREE.BoxGeometry(0.08, 2.28, 0.08)), fm(), 0.95, 1.14, 0.04);
    const frameM = part(geo('gf-mid', () => new THREE.BoxGeometry(0.05, 2.2, 0.1)), fm(), 0.05, 1.1, 0.05);
    const glassTex = getTexture('frosted-green').texture;
    const pane = () => mat(0xffffff, 0.95, glassTex);
    const l = part(geo('gpane', () => new THREE.BoxGeometry(0.88, 2.16, 0.02)), pane(), -0.46, 1.1, 0.03);
    const r = part(geo('gpane', () => new THREE.BoxGeometry(0.88, 2.16, 0.02)), pane(), 0.46, 1.1, 0.06);
    const handle = part(geo('ghandle', () => new THREE.BoxGeometry(0.03, 0.3, 0.03)), fm(), -0.1, 1.05, 0.06);
    g.add(frameTop, frameL, frameR, frameM, l, r, handle);
  } else if (p.kind === 'base-door' || p.kind === 'base-exit') {
    g = baseDoorMesh(b, p.kind === 'base-exit');
  } else if (p.kind === 'surveyor') {
    g = surveyorMesh();
  } else if (p.kind === 'metal-door') {
    g = doorMesh(p.color ?? 0x5d6b62, b, true);
  } else if (p.kind === 'white-door') {
    // Unnaturally white and slightly self-lit.
    g = doorMesh(0xffffff, 1.15, false);
  } else {
    g = doorMesh(p.color ?? 0x8a8f94, b, false);
  }
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.rotY;
  g.userData.propUid = p.uid;
  return g;
}

/** An apartment door in the safe town: its number, the level behind it once it is open, a lamp (green / red). */
export function buildAptDoor(p: Prop, light: number, number: string, label: string | null): THREE.Group {
  const b = Math.min(1.1, 0.4 + light);
  const g = doorMesh(p.color ?? 0x4a6a62, b, false);
  const plate = part(geo('apt-plate', () => new THREE.PlaneGeometry(0.62, 0.24)), mat(0xffffff, 1.05, canvasTex('apt:' + number + ':' + (label ?? ''), 256, 100, (c) => {
    c.fillStyle = label ? '#f2ead0' : '#8a867a';
    c.fillRect(0, 0, 256, 100);
    c.strokeStyle = '#5a5444';
    c.lineWidth = 6;
    c.strokeRect(3, 3, 250, 94);
    c.fillStyle = '#2a2a22';
    c.textAlign = 'center';
    c.font = 'bold 34px sans-serif';
    c.fillText(number, 128, label ? 40 : 62);
    if (label) {
      let size = 30;
      do c.font = `bold ${size--}px sans-serif`;
      while (c.measureText(label).width > 236 && size > 12);
      c.fillText(label, 128, 80);
    }
  })), 0, 1.62, 0.072);
  const lamp = part(geo('apt-lamp', () => new THREE.SphereGeometry(0.05, 10, 8)), mat(label ? 0x6cff8a : 0xd83a30, 1.1), 0, 2.26, 0.06);
  g.add(plate, lamp);
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.rotY;
  g.userData.propUid = p.uid;
  return g;
}

/** What stands for each named boss, drawn in gold in a box of 100 units around (0, 0). */
const EMBLEMS: Record<string, (c: CanvasRenderingContext2D) => void> = {
  // Seven stars about a long sword.
  saint(c) {
    c.fillRect(-3, -14, 6, 56);
    c.fillRect(-13, -18, 26, 6);
    c.beginPath();
    c.arc(0, -26, 8, 0, 7);
    c.fill();
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI / 2 + ((i - 3) * Math.PI) / 4.2;
      const [x, y] = [Math.cos(a) * 38, 6 + Math.sin(a) * 40];
      c.beginPath();
      for (let k = 0; k < 10; k++) c.lineTo(x + Math.cos(k * 0.628 - 1.57) * (k % 2 ? 3 : 7.5), y + Math.sin(k * 0.628 - 1.57) * (k % 2 ? 3 : 7.5));
      c.fill();
    }
  },
  // The bones of a great fish.
  drifter(c) {
    c.beginPath();
    c.moveTo(-42, 0);
    c.quadraticCurveTo(-34, -20, -14, -16);
    c.lineTo(-14, 14);
    c.quadraticCurveTo(-30, 14, -42, 0);
    c.fill();
    c.beginPath();
    c.moveTo(-14, 0);
    c.quadraticCurveTo(14, -8, 34, 0);
    for (let i = 0; i < 5; i++) {
      const x = -7 + i * 9;
      c.moveTo(x, -20 + i * 2.6);
      c.quadraticCurveTo(x + 7, 0, x, 19 - i * 2.6);
    }
    c.moveTo(45, -20);
    c.lineTo(33, 0);
    c.lineTo(45, 20);
    c.stroke();
    c.fillStyle = '#2a0c10';
    c.beginPath();
    c.arc(-27, -3, 4.5, 0, 7);
    c.fill();
  },
  // A cracked mask with crescent eyes.
  clown(c) {
    c.beginPath();
    c.ellipse(0, 4, 31, 38, 0, 0, 7);
    c.fill();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 32, -28, 11, 0, 7);
      c.fill();
    }
    c.strokeStyle = c.fillStyle = '#2a0c10';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.arc(s * 13, 0, 8, Math.PI, 0);
      c.stroke();
    }
    c.beginPath();
    c.arc(0, 10, 5, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(0, 12, 18, 0.35, Math.PI - 0.35);
    c.stroke();
    c.lineWidth = 2.5;
    c.beginPath();
    c.moveTo(8, -34);
    c.lineTo(2, -22);
    c.lineTo(10, -14);
    c.stroke();
  },
  // Horns over a long flute.
  piper(c) {
    c.beginPath();
    c.moveTo(-15, -16);
    c.lineTo(15, -16);
    c.lineTo(9, 18);
    c.lineTo(0, 27);
    c.lineTo(-9, 18);
    c.fill();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 11, -16);
      c.bezierCurveTo(s * 20, -40, s * 42, -34, s * 34, -6);
      c.stroke();
    }
    c.save();
    c.translate(4, 32);
    c.rotate(-0.2);
    c.fillRect(-42, -4, 84, 8);
    c.fillStyle = '#2a0c10';
    for (let i = 0; i < 6; i++) c.fillRect(-14 + i * 9, -1.5, 3.5, 3.5);
    for (const s of [-1, 1]) c.fillRect(s * 6 - 3, -42, 6, 3);
    c.restore();
  },
  // A board on a wave, a coin above.
  surfer(c) {
    c.beginPath();
    c.arc(12, -26, 15, 0, 7);
    c.stroke();
    c.fillRect(9, -34, 6, 16);
    c.save();
    c.translate(-4, 6);
    c.rotate(-0.3);
    c.beginPath();
    c.ellipse(0, 0, 37, 6, 0, 0, 7);
    c.fill();
    c.restore();
    c.beginPath();
    c.moveTo(-44, 32);
    c.bezierCurveTo(-28, 12, -14, 40, 4, 28);
    c.bezierCurveTo(18, 14, 26, 8, 40, 12);
    c.bezierCurveTo(28, 16, 30, 30, 44, 34);
    c.stroke();
  },
  // A saucer in the cross hairs.
  gunner(c) {
    c.beginPath();
    c.arc(0, 0, 36, 0, 7);
    c.stroke();
    for (let i = 0; i < 4; i++) {
      c.save();
      c.rotate((i * Math.PI) / 2);
      c.fillRect(-2.5, -46, 5, 18);
      c.restore();
    }
    c.beginPath();
    c.ellipse(0, 5, 27, 8, 0, 0, 7);
    c.fill();
    c.beginPath();
    c.arc(0, 1, 13, Math.PI, 0);
    c.fill();
  },
  // A circlet with two long feathers, a staff, a cloud.
  sage(c) {
    c.beginPath();
    c.ellipse(0, -2, 22, 9, 0, 0, 7);
    c.stroke();
    for (const s of [-1, 1]) {
      c.beginPath();
      c.moveTo(s * 9, -10);
      c.bezierCurveTo(s * 14, -44, s * 40, -48, s * 44, -22);
      c.stroke();
    }
    c.fillRect(-44, 12, 88, 6);
    c.fillRect(-46, 9, 12, 12);
    c.fillRect(34, 9, 12, 12);
    c.beginPath();
    for (const [x, y, r] of [[-18, 34, 9], [-4, 30, 12], [12, 32, 10], [24, 36, 7]]) c.moveTo(x + r, y), c.arc(x, y, r, 0, 7);
    c.fill();
  },
  // A flat crown with strings of beads, and the cloth with its thunder fret.
  emperor(c) {
    c.fillRect(-42, -38, 84, 8);
    c.fillRect(-15, -30, 30, 8);
    for (const x of [-37, -28, 28, 37]) for (let i = 0; i < 4; i++) {
      c.beginPath();
      c.arc(x, -23 + i * 9, 3.2, 0, 7);
      c.fill();
    }
    c.fillRect(-19, -20, 38, 60);
    c.lineWidth = 4;
    c.strokeStyle = '#2a0c10';
    c.beginPath();
    for (const [x, y] of [[11, 30], [-12, 30], [-12, -10], [12, -10], [12, 20], [-3, 20], [-3, 0], [4, 0], [4, 11]]) c.lineTo(x, y);
    c.stroke();
  },
  // An eagle's crowned head between two raised wings, a flame over it.
  griffin(c) {
    for (const s of [-1, 1]) for (let i = 0; i < 5; i++) {
      c.save();
      c.translate(s * 13, 22);
      c.rotate(s * (0.32 + i * 0.3));
      c.beginPath();
      c.ellipse(0, -28 + i * 3, 5, 25 - i * 3, 0, 0, 7);
      c.fill();
      c.restore();
    }
    c.fillStyle = '#2a0c10';
    c.beginPath();
    c.ellipse(0, 8, 21, 31, 0, 0, 7);
    c.fill();
    c.fillStyle = '#ffd060';
    // (In profile, looking left.)
    c.beginPath();
    c.moveTo(-9, -8);
    c.quadraticCurveTo(-27, -7, -26, 12);
    c.quadraticCurveTo(-18, 5, -9, 9);
    c.quadraticCurveTo(-6, 22, -17, 38);
    c.lineTo(19, 38);
    c.quadraticCurveTo(21, 6, 11, -8);
    c.closePath();
    c.fill();
    c.beginPath();
    for (const [x, y] of [[-11, -11], [-14, -28], [-6, -20], [1, -34], [7, -20], [15, -28], [13, -11]]) c.lineTo(x, y);
    c.closePath();
    c.fill();
    c.fillStyle = '#2a0c10';
    c.beginPath();
    c.ellipse(-4, 1, 4.5, 3, 0.4, 0, 7);
    c.fill();
  },
  // One and the same person, half in light and half dark, over crossed blades.
  shade(c) {
    for (const s of [-1, 1]) {
      c.save();
      c.rotate(s * 0.75);
      c.fillRect(-3, -52, 6, 104);
      c.fillRect(-11, 28, 22, 5);
      c.restore();
    }
    const figure = (grow: number) => {
      c.beginPath();
      c.arc(0, -17, 17 + grow, 0, 7);
      c.fill();
      c.beginPath();
      c.moveTo(-30 - grow, 40 + grow);
      c.bezierCurveTo(-30 - grow, 10 - grow, -16, 4 - grow, 0, 4 - grow);
      c.bezierCurveTo(16, 4 - grow, 30 + grow, 10 - grow, 30 + grow, 40 + grow);
      c.fill();
    };
    c.fillStyle = '#2a0c10';
    figure(5);
    c.fillStyle = '#ffd060';
    figure(0);
    c.save();
    c.beginPath();
    c.rect(0, -60, 60, 120);
    c.clip();
    c.fillStyle = '#2a0c10';
    figure(-4.5);
    c.restore();
    c.fillStyle = '#2a0c10';
    c.fillRect(-11, -20, 6, 5);
    c.fillStyle = '#ffd060';
    c.fillRect(5, -20, 6, 5);
  },
  // A horse's skull before a sword.
  elder(c) {
    c.save();
    c.rotate(-0.7);
    c.fillRect(-48, -3, 96, 6);
    c.fillRect(20, -12, 6, 24);
    c.restore();
    c.fillStyle = '#2a0c10';
    for (const k of [1, 0]) {
      c.beginPath();
      c.moveTo(-9 - k * 6, -44 - k * 6);
      c.lineTo(-17 - k * 6, -20);
      c.lineTo(-10 - k * 6, 8);
      c.lineTo(-11 - k * 5, 36 + k * 6);
      c.lineTo(11 + k * 5, 36 + k * 6);
      c.lineTo(10 + k * 6, 8);
      c.lineTo(17 + k * 6, -20);
      c.lineTo(9 + k * 6, -44 - k * 6);
      c.lineTo(0, -28);
      c.fill();
      c.fillStyle = '#ffd060';
    }
    c.fillStyle = '#2a0c10';
    for (const s of [-1, 1]) {
      c.beginPath();
      c.ellipse(s * 9, -12, 4.5, 7, s * -0.3, 0, 7);
      c.ellipse(s * 4.5, 27, 2, 5, s * 0.2, 0, 7);
      c.fill();
    }
  },
};

/** Over a named boss's door: a medallion with its sign, no words. */
export function bossEmblem(id: string): THREE.Object3D {
  const g = new THREE.Group();
  const tex = canvasTex('emblem:' + id, 256, 256, (c) => {
    c.fillStyle = '#2a0c10';
    c.fillRect(0, 0, 256, 256);
    c.strokeStyle = c.fillStyle = '#ffd060';
    c.lineWidth = 9;
    c.beginPath();
    c.arc(128, 128, 116, 0, 7);
    c.stroke();
    c.translate(128, 128);
    c.scale(1.75, 1.75);
    c.lineWidth = 5.5;
    c.lineCap = c.lineJoin = 'round';
    EMBLEMS[id]?.(c);
  });
  g.add(part(geo('emblem', () => new THREE.CircleGeometry(0.68, 32)), mat(0xffffff, 1.1, tex), 0, 0, 0.052));
  g.add(part(geo('emblem-rim', () => new THREE.CylinderGeometry(0.76, 0.76, 0.09, 32).rotateX(Math.PI / 2)), mat(0xd8a83a, 1), 0, 0, 0));
  g.position.set(0, 3.42, 0.47);
  return g;
}

/** The door to a boss arena: crimson and gold, lit by itself, a glow around it - it can be told from far away. */
export function buildBossDoor(p: Prop): THREE.Group {
  const g = doorMesh(0xd01830, 1.15, false);
  const gold = () => mat(0xffc83a, 1.1);
  g.add(part(geo('bd-side', () => new THREE.BoxGeometry(0.09, 2.3, 0.09)), gold(), -0.6, 1.15, 0.045));
  g.add(part(geo('bd-side', () => new THREE.BoxGeometry(0.09, 2.3, 0.09)), gold(), 0.6, 1.15, 0.045));
  g.add(part(geo('bd-top', () => new THREE.BoxGeometry(1.4, 0.12, 0.11)), gold(), 0, 2.3, 0.05));
  g.add(part(geo('bd-gem', () => new THREE.OctahedronGeometry(0.15)), mat(0xff4a5a, 1.2), 0, 2.5, 0.06));
  g.add(part(geo('bd-ring', () => new THREE.TorusGeometry(0.2, 0.025, 6, 28)), gold(), 0, 1.45, 0.075));
  const glow = new THREE.Mesh(
    new THREE.PlaneGeometry(2.6, 3.4),
    new THREE.MeshBasicMaterial({ map: canvasTex('boss-door-glow', 64, 64, (c) => {
      const r = c.createRadialGradient(32, 32, 4, 32, 32, 32);
      r.addColorStop(0, 'rgba(255,60,70,0.75)');
      r.addColorStop(1, 'rgba(255,40,60,0)');
      c.fillStyle = r;
      c.fillRect(0, 0, 64, 64);
    }), transparent: true, depthWrite: false }),
  );
  glow.userData.ownMat = true;
  glow.position.set(0, 1.25, 0.1);
  g.add(glow);
  g.position.set(p.x, p.y, p.z);
  g.rotation.y = p.rotY;
  g.userData.propUid = p.uid;
  return g;
}

/** The "return anchor" (SPEC §5.4.4): a softly glowing doorway back to where you came from. */
export function buildReturnAnchor(): THREE.Group {
  const g = new THREE.Group();
  const frameMat = new THREE.MeshBasicMaterial({ color: 0xd8d4c4 });
  const glowMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc, transparent: true, opacity: 0.55, side: THREE.DoubleSide, depthWrite: false });
  const top = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.08, 0.08), frameMat);
  top.position.y = 2.2;
  const l = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.2, 0.08), frameMat);
  l.position.set(-0.6, 1.1, 0);
  const r = l.clone();
  r.position.x = 0.6;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.12, 2.16), glowMat);
  glow.position.y = 1.08;
  glow.userData.glow = true;
  g.add(top, l, r, glow);
  return g;
}

export function disposeObject(o: THREE.Object3D): void {
  o.traverse((c) => {
    const m = c as THREE.Mesh;
    if (!m.isMesh) return;
    if (!m.userData.sharedGeo) m.geometry.dispose();
    (m.material as THREE.Material).dispose();
  });
  o.removeFromParent();
}

/** A fallen survey-team member: lying body, backpack, helmet lamp. Origin at the feet. */
export function buildCorpse(light: number): THREE.Group {
  const b = Math.min(1.1, 0.35 + light * 0.9);
  const g = new THREE.Group();
  const suit = mat(0xb87a28, b); // orange coverall
  const dark = mat(0x2a2a2e, b);
  g.add(part(geo('c-torso', () => new THREE.BoxGeometry(0.46, 0.22, 0.7)), suit, 0, 0.11, -0.55));
  g.add(part(geo('c-leg', () => new THREE.BoxGeometry(0.17, 0.16, 0.85)), suit, -0.12, 0.08, 0.25));
  g.add(part(geo('c-leg', () => new THREE.BoxGeometry(0.17, 0.16, 0.85)), suit, 0.13, 0.08, 0.22));
  g.add(part(geo('c-arm', () => new THREE.BoxGeometry(0.14, 0.13, 0.6)), suit, -0.4, 0.07, -0.6));
  g.add(part(geo('c-head', () => new THREE.SphereGeometry(0.14, 10, 8)), mat(0xd8d0b8, b), 0, 0.14, -1.05));
  g.add(part(geo('c-helmet', () => new THREE.SphereGeometry(0.16, 10, 8, 0, Math.PI * 2, 0, Math.PI / 2)), mat(0xe8d040, b), 0, 0.16, -1.07));
  g.add(part(geo('c-pack', () => new THREE.BoxGeometry(0.38, 0.18, 0.45)), dark, 0.05, 0.3, -0.5));
  g.add(part(geo('c-lamp', () => new THREE.BoxGeometry(0.06, 0.04, 0.04)), new THREE.MeshBasicMaterial({ color: 0xfff0c0 }), 0, 0.24, -1.2));
  return g;
}
