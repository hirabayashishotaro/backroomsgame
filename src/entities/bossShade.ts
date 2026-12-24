/**
 * 闇の自分: the player, exactly as they look now (their own outfit, their own
 * size), holding the basic weapons. Only the dark mist about its feet tells
 * the two apart.
 */
import * as THREE from 'three';
import { buildAvatar, type Skin } from '../player/avatar';
import { buildWeaponModel } from '../weapons/weaponModels';
import type { Pose } from './bossModels';

export type ShadeArm = 'pistol' | 'shotgun' | 'rocket' | 'staff' | 'sword';
export const SHADE_ARMS: ShadeArm[] = ['pistol', 'shotgun', 'rocket', 'staff', 'sword'];

/** What the player wears (game.ts says; a boss is built from it when it appears). */
export const shadeLook: { skin: () => Skin } = { skin: () => 'suit' };

/** Middle of the body: it turns over about this. */
const MID = 0.95;
const HIP = 0.9;

function sword(): THREE.Group {
  const g = new THREE.Group();
  const box = (w: number, h: number, d: number, y: number, z: number, c: number) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), new THREE.MeshBasicMaterial({ color: c }));
    m.position.set(0, y, z);
    g.add(m);
  };
  box(0.03, 0.036, 0.2, 0, 0.03, 0x2a1c22);
  box(0.042, 0.042, 0.03, 0, 0.14, 0xb08a40);
  box(0.035, 0.2, 0.03, 0, -0.08, 0xb08a40);
  box(0.014, 0.06, 0.86, 0, -0.52, 0xb4bec8);
  box(0.016, 0.018, 0.84, 0, -0.52, 0x5c6670);
  box(0.006, 0.012, 0.88, -0.033, -0.53, 0xffffff);
  const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.12, 4).rotateY(Math.PI / 4).rotateX(-Math.PI / 2).scale(0.24, 1, 1), new THREE.MeshBasicMaterial({ color: 0xd4dce4 }));
  tip.position.z = -1.01;
  g.add(tip);
  return g;
}

export function buildShade(): THREE.Group {
  const root = new THREE.Group();
  const skin = shadeLook.skin();
  root.userData.skin = skin;
  const group = (name: string, parent: THREE.Object3D, y: number) => {
    const o = new THREE.Group();
    o.name = name;
    o.position.y = y;
    parent.add(o);
    return o;
  };
  const rig = group('rig', root, MID);
  const trunk = group('trunk', rig, HIP - MID);
  const body = buildAvatar(skin);
  for (const c of [...body.children]) {
    // The legs stay under the hips; everything else leans and turns with the trunk.
    const leg = c.name === 'legL' || c.name === 'legR';
    c.position.y -= leg ? MID : HIP;
    (leg ? rig : trunk).add(c);
  }
  const arm = trunk.getObjectByName('armR')!;
  const hold = group('hold', arm, -0.66);
  hold.position.z = -0.02;
  for (const k of SHADE_ARMS) {
    const w = k === 'sword' ? sword() : buildWeaponModel(k);
    w.name = 'arm:' + k;
    w.visible = false;
    hold.add(w);
  }
  // (The whole body can fade, so every material must let light through.)
  root.traverse((o) => {
    const m = (o as THREE.Mesh).material as THREE.Material | undefined;
    if (m) m.transparent = true;
  });
  const mist = group('mist', root, 0);
  // A pool of shadow, and threads of smoke rising out of it.
  for (let i = 0; i < 5; i++) {
    const d = new THREE.Mesh(new THREE.CircleGeometry(0.3 + i * 0.12, 28).rotateX(-Math.PI / 2).translate(0, 0.03 - i * 0.003, 0), new THREE.MeshBasicMaterial({ color: 0x0a0612, transparent: true, opacity: 0.2, depthWrite: false }));
    mist.add(d);
  }
  for (let i = 0; i < 9; i++) {
    const w = new THREE.Mesh(new THREE.SphereGeometry(1, 8, 6), new THREE.MeshBasicMaterial({ color: i % 3 ? 0x0a0612 : 0x241038, transparent: true, opacity: 0.32, depthWrite: false }));
    w.name = 'wisp' + i;
    mist.add(w);
  }
  return root;
}

/** Take one of the weapons in hand. */
export function wield(mesh: THREE.Group, arm: ShadeArm): void {
  const j = mesh.userData.joints as Record<string, THREE.Object3D>;
  for (const k of SHADE_ARMS) j['arm:' + k].visible = k === arm;
  mesh.userData.arm = arm;
}
export const wielded = (mesh: THREE.Group): ShadeArm => (mesh.userData.arm as ShadeArm) ?? 'pistol';

/**
 * Angles: armR.x / armL.x forward from hanging; bx = the trunk leans forward,
 * by = it turns to its left; lv 1 = the weapon points straight ahead, whatever
 * the arm does; wx = the weapon's own angle from the arm (-1.57 = in line with it);
 * sq = crouched; lgL / lgR = legs forward; spin 0..1 = head over heels.
 */
export const SHADE_POSES: Record<string, Pose> = {
  rest: { 'armR.x': 1.2, lv: 1, 'armL.x': 0.25 },
  aim: { 'armR.x': 1.45, lv: 1, 'armL.x': 1.35, 'armL.z': 0.5, bx: 0.08, by: 0.12, lgL: 0.2, lgR: -0.2 },
  shoulder: { 'armR.x': 1.5, lv: 1, 'armL.x': 1.5, 'armL.z': 0.55, bx: 0.02, sq: 0.35, lgL: 0.35, lgR: -0.3 },
  kick: { 'armR.x': 1.75, lv: 1, 'armL.x': 1.6, 'armL.z': 0.5, bx: -0.2, lgL: 0.25, lgR: -0.3 },
  low: { 'armR.x': 0.95, lv: 1, 'armL.x': 0.9, 'armL.z': 0.4, bx: 0.35, sq: 0.35, lgL: 0.4, lgR: -0.4 },
  cast: { 'armR.x': 2.7, wx: -1.45, 'armL.x': 0.5, 'armL.z': -0.7, bx: -0.12, 'head.x': 0.2 },
  strikeDown: { 'armR.x': 1.3, wx: -0.8, 'armL.z': -0.8, bx: 0.3, lgL: 0.3, lgR: -0.3 },
  // With the sword.
  stance: { 'armR.x': 0.75, wx: -0.5, 'armR.z': -0.12, 'armL.x': 0.3, 'armL.z': -0.3, bx: 0.16, sq: 0.15, lgL: 0.25, lgR: -0.25 },
  windR: { 'armR.x': 1.35, 'armR.z': 0.7, wx: -1.2, by: -1.0, bx: 0.12, 'armL.x': 0.6, lgL: 0.35, lgR: -0.3, sq: 0.2 },
  cutL: { 'armR.x': 1.45, 'armR.z': -0.5, wx: -1.45, by: 0.95, bx: 0.25, 'armL.x': -0.7, 'armL.z': -0.4, lgL: -0.35, lgR: 0.5, sq: 0.2 },
  windL: { 'armR.x': 1.35, 'armR.z': -0.7, wx: -1.0, by: 0.95, bx: 0.12, 'armL.x': -0.4, lgL: -0.3, lgR: 0.35, sq: 0.2 },
  cutR: { 'armR.x': 1.45, 'armR.z': 0.65, wx: -1.45, by: -1.0, bx: 0.25, 'armL.x': 0.7, lgL: 0.5, lgR: -0.35, sq: 0.2 },
  raise: { 'armR.x': 2.95, wx: -0.9, 'armL.x': 2.7, 'armL.z': 0.4, bx: -0.18, lgL: 0.25, lgR: -0.2 },
  chop: { 'armR.x': 0.95, wx: -1.2, 'armL.x': 0.9, 'armL.z': 0.4, bx: 0.55, lgL: 0.5, lgR: -0.45, sq: 0.3 },
  // Low, the blade behind: about to run through you.
  draw: { 'armR.x': -0.55, wx: -1.3, 'armL.x': 0.9, 'armL.z': 0.3, by: -0.5, bx: 0.5, sq: 0.45, lgL: 0.6, lgR: -0.5 },
  through: { 'armR.x': 1.5, 'armR.z': 0.95, wx: -1.45, 'armL.x': -1.0, by: -0.4, bx: 0.6, lgL: 0.8, lgR: -0.9, 'head.x': 0.4 },
  crouch: { sq: 0.8, bx: 0.5, 'armR.x': -0.3, 'armL.x': -0.4, lv: 1, lgL: 0.3, lgR: -0.2 },
  soar: { 'armR.x': 0.5, lv: 1, 'armL.x': 2.9, 'armL.z': -0.2, lgL: 0.25, lgR: -0.3, 'head.x': 0.5 },
  hover: { 'armR.x': 1.1, lv: 1, wx: -0.45, 'armL.x': 0.9, 'armL.z': -0.6, bx: 0.35, lgL: 0.5, lgR: -0.45 },
  plunge: { 'armR.x': 1.1, wx: -2.0, 'armL.x': 1.1, 'armL.z': 0.4, bx: 0.6, lgL: -0.4, lgR: -0.9 },
  land: { sq: 0.9, bx: 0.6, 'armR.x': 0.8, wx: -1.3, 'armL.z': -0.9, lgL: 0.5, lgR: -0.5 },
  dodgeL: { 'armR.x': 1.1, lv: 1, bz: 0.4, sq: 0.4, 'armL.z': -0.9, lgL: 0.3, lgR: -0.3 },
  dodgeR: { 'armR.x': 1.1, lv: 1, bz: -0.4, sq: 0.4, 'armL.z': -0.9, lgL: -0.3, lgR: 0.3 },
  duck: { 'armR.x': 0.9, lv: 1, sq: 1, bx: 0.7, 'armL.x': 0.6 },
  still: { 'head.x': -0.25 },
  roar: { 'armR.x': 0.4, 'armR.z': 0.9, wx: -1.3, 'armL.z': -0.9, bx: -0.22, 'head.x': 0.35, lgL: 0.2, lgR: -0.2 },
};

export function poseShade(j: Record<string, THREE.Object3D>, p: Pose, t: number, walk: number, speed: number, dir: [number, number]): void {
  const v = (n: string) => p[n] ?? 0;
  const h = Math.hypot(...dir) || 1;
  const go = Math.min(1, speed / 3) * (1 - 0.75 * Math.min(1, Math.abs(v('lgL'))));
  const [side, ahead] = [dir[0] / h, dir[1] / h];
  // The player's own walk (poseAvatar): stiff limbs swinging from the hip.
  const sw = Math.sin(walk) * go * 0.7;
  const squat = 1 - 0.3 * Math.min(1, v('sq'));
  j.rig.scale.y = squat;
  j.rig.position.y = MID * squat;
  j.rig.rotation.set(-v('spin') * Math.PI * 2, 0, v('bz'));
  j.legL.rotation.set(v('lgL') + sw * Math.max(0.35, Math.abs(ahead)), 0, sw * side * 0.4);
  j.legR.rotation.set(v('lgR') - sw * Math.max(0.35, Math.abs(ahead)), 0, -sw * side * 0.4);
  const lean = v('bx') + go * 0.08 * Math.max(0, ahead);
  j.trunk.rotation.set(-lean + Math.sin(t * 2) * 0.008, v('by'), 0, 'YXZ');
  j.head?.rotation.set(lean * 0.7 + v('head.x'), -v('by') * 0.85, 0, 'YXZ');
  j.armR.rotation.set(v('armR.x') + sw * 0.25, 0, v('armR.z'));
  j.armL.rotation.set(v('armL.x') - sw * 0.8, 0, v('armL.z'));
  j.hold.rotation.set(v('wx') - Math.min(1, v('lv')) * (v('armR.x') + sw * 0.25 - lean), -v('by') * v('lv'), 0);
  for (let i = 0; i < 9; i++) {
    const a = i * 0.7 + t * (i % 2 ? 0.5 : -0.35);
    const k = (t * 0.45 + i / 9) % 1;
    const w = j['wisp' + i];
    const q = Math.sin(k * Math.PI) * (0.05 + (i % 3) * 0.015);
    w.position.set(Math.cos(a) * (0.42 + k * 0.12), 0.05 + k * 0.7, Math.sin(a) * (0.42 + k * 0.12));
    w.scale.set(q + 0.001, q * 3 + 0.001, q + 0.001);
  }
}
