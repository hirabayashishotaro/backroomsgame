/**
 * Everything that lives in the safe town: the survey members (standing,
 * sitting, walking about), birds on the square and in the sky, steam over
 * the hot springs. Visual only; the game asks `folk` whom the player can
 * talk to. Coordinates are world coordinates under one shifted root.
 */
import * as THREE from 'three';
import { hash01 } from '../core/rng';
import { ACE, type Folk } from '../levels/hand/townFolk';
import { levelSafeTown, SPRINGS, townPeople } from '../levels/hand/safeTown';
import type { GenContext } from '../levels/levelDefinition';
import { buildFolk, compactAvatar, holdInHand, poseAvatar, type FolkRole } from '../player/avatar';
import { kodachi } from '../abilities/cast';
import { buildWeaponModel } from '../weapons/weaponModels';
import type { Prop } from './chunkData';

interface Person {
  def: Folk;
  body: THREE.Group;
  yaw: number;
  phase: number;
  leg: number;
  /** Circle walkers: where on the circle. */
  a: number;
  prop: Prop & { key: string };
}

interface Bird {
  root: THREE.Group;
  wingL: THREE.Object3D;
  wingR: THREE.Object3D;
  mode: 'sky' | 'ground' | 'fly';
  t: number;
  phase: number;
  /** Sky: circle; ground and in flight: from, to. */
  c: [number, number, number, number];
  from: THREE.Vector3;
  to: THREE.Vector3;
}

function birdMesh(color: number, size: number): { root: THREE.Group; wingL: THREE.Object3D; wingR: THREE.Object3D } {
  const root = new THREE.Group();
  const m = new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide });
  const pale = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).lerp(new THREE.Color(0xffffff), 0.4) });
  const body = new THREE.Mesh(new THREE.ConeGeometry(0.05, 0.24, 6).rotateX(-Math.PI / 2), m);
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.036, 6, 5), pale);
  head.position.set(0, 0.03, -0.12);
  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.01, 0.04, 4).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xc89a40 }));
  beak.position.set(0, 0.026, -0.165);
  root.add(body, head, beak);
  const wing = (s: number) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, -0.06, s * 0.3, 0, 0.02, 0, 0, 0.07], 3));
    const w = new THREE.Mesh(g, m);
    root.add(w);
    return w;
  };
  const wingL = wing(-1);
  const wingR = wing(1);
  root.scale.setScalar(size);
  return { root, wingL, wingR };
}

/** Work clothes by what they do. */
const ROLES: Record<string, FolkRole> = { nurse: 'medic', doctor: 'medic', medic: 'medic', water: 'lab', entity: 'lab', keeper: 'lab', tankwatch: 'lab', labdesk: 'lab', patient: 'patient', soup: 'cook', cook: 'cook' };
/** How much lower than standing each pose sits. */
const DROP: Partial<Record<NonNullable<Folk['pose']>, number>> = { sit: 0.38, floor: 0.78, kneel: 0.42 };

export class TownLife {
  readonly root = new THREE.Group();
  readonly people: Person[] = [];
  private birds: Bird[] = [];
  private steam: Array<{ s: THREE.Sprite; x: number; z: number; t: number; life: number }> = [];
  private time = 0;
  /** The ace waves until she has been spoken to. */
  waving = true;

  constructor() {
    const ctx = { level: levelSafeTown } as GenContext;
    townPeople().forEach((def, i) => {
      const body = buildFolk(i * 37 + 5, def.id === ACE, ROLES[def.who]);
      // As bright as the place they are in (whoever walks about: full daylight).
      const [cx, cz] = [Math.floor(def.x / 32), Math.floor(def.z / 32)];
      const light = def.route || def.circle ? 1 : Math.max(0.55, Math.min(1.05, levelSafeTown.lightSampler!(ctx, cx, cz)(def.x, def.y + 1.2, def.z, 0, 0.5, 0.8)));
      compactAvatar(body, def.pose === 'lie', light);
      const yaw = Math.atan2(-(def.look[0] - def.x), -(def.look[1] - def.z));
      if (def.pose === 'aim') holdInHand(body, buildWeaponModel(i % 2 ? 'shotgun' : 'magnum'), 1.4);
      if (def.who === 'blade') holdInHand(body, kodachi(), 0.5);
      const p: Person = { def, body, yaw, phase: i, leg: 1, a: i * 2.1, prop: { uid: 'npc:' + def.id, kind: 'npc', x: def.x, y: def.y, z: def.z, rotY: yaw + Math.PI, key: '' } };
      this.people.push(p);
      this.root.add(body);
    });
    for (let i = 0; i < 24; i++) {
      const sky = i < 13;
      const b = birdMesh(sky ? 0x3a3c40 : [0x7a8088, 0x9a9488, 0x5a6470][i % 3], sky ? 2.4 : 1);
      this.root.add(b.root);
      const home = this.perch(i, 0);
      this.birds.push({ ...b, mode: sky ? 'sky' : 'ground', t: i, phase: i * 1.7, c: [-10 + hash01(i, 1) * 24, 24 + hash01(i, 2) * 22, -20 + hash01(i, 3) * 40, 14 + hash01(i, 4) * 26], from: home.clone(), to: home });
      b.root.position.copy(home);
    }
    const c = document.createElement('canvas');
    c.width = c.height = 64;
    const g = c.getContext('2d')!;
    const q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    q.addColorStop(0, 'rgba(255,252,240,0.6)');
    q.addColorStop(1, 'rgba(255,252,240,0)');
    g.fillStyle = q;
    g.fillRect(0, 0, 64, 64);
    const map = new THREE.CanvasTexture(c);
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map, transparent: true, depthWrite: false, opacity: 0 }));
      this.root.add(s);
      this.steam.push({ s, x: 0, z: 0, t: i * 0.27, life: 7 });
    }
  }

  /** A place on the square for a bird to land. */
  private perch(i: number, n: number): THREE.Vector3 {
    const a = 3.4 + hash01(i, n, 7) * 1.6; // the west side, near whoever feeds them
    const r = 13 + hash01(i, n, 8) * 6;
    return new THREE.Vector3(Math.sin(a) * r, 0.06, -44 + Math.cos(a) * r * 0.9 + 6);
  }

  update(dt: number, player: { x: number; y: number; z: number }, toRender: (x: number, z: number) => [number, number]): void {
    this.time += dt;
    const [ox, oz] = toRender(0, 0);
    this.root.position.set(ox, 0, oz);
    for (const p of this.people) this.person(p, dt, player);
    this.birds.forEach((b, i) => this.bird(b, i, dt, player));
    this.steam.forEach((q, i) => {
      q.t += dt;
      if (q.t > q.life || q.x === 0) {
        const s = SPRINGS[i % 3 === 0 ? 1 : 0];
        const [a, r] = [Math.random() * 6.28, Math.sqrt(Math.random()) * 0.8];
        if (q.x !== 0) q.t = 0;
        q.x = s.x + Math.cos(a) * s.rx * r;
        q.z = s.z + Math.sin(a) * s.rz * r;
        q.life = 5 + Math.random() * 4;
      }
      const k = q.t / q.life;
      q.s.position.set(q.x + k * 1.2, 0.5 + k * 3, q.z + k * 0.5);
      q.s.scale.setScalar(1.6 + k * 3.4);
      q.s.material.opacity = Math.sin(Math.PI * Math.min(1, k)) * 0.34;
    });
  }

  private person(p: Person, dt: number, player: { x: number; y: number; z: number }): void {
    const { def, prop } = p;
    const dx = player.x - prop.x;
    const dz = player.z - prop.z;
    const d = Math.hypot(dx, dz);
    const crowd = /^c\d/.test(def.id);
    const near = d < 2.6 && Math.abs(player.y - prop.y) < 1.5;
    let want = p.yaw;
    let speed = 0;
    if ((def.route || def.circle) && !(d < 1.5 && Math.abs(player.y - prop.y) < 1.5)) {
      speed = Math.abs(def.speed ?? 1.1);
      if (def.circle) {
        const c = def.circle;
        p.a += ((def.speed ?? 1) / c.r) * dt;
        prop.x = c.x + Math.sin(p.a) * c.r;
        prop.z = c.z + Math.cos(p.a) * c.r;
        want = p.yaw = p.a + (def.speed! > 0 ? -Math.PI / 2 : Math.PI / 2);
      } else {
        const r = def.route!;
        const [tx, tz] = r[p.leg % r.length];
        const [ex, ez] = [tx - prop.x, tz - prop.z];
        const l = Math.hypot(ex, ez);
        if (l < 0.2) p.leg = (p.leg + 1) % r.length;
        else {
          prop.x += (ex / l) * speed * dt;
          prop.z += (ez / l) * speed * dt;
          want = p.yaw = Math.atan2(-ex, -ez);
        }
      }
    } else if (near && (!def.pose || def.pose === 'stand')) want = Math.atan2(-dx, -dz); // turns to you
    const b = p.body;
    // (Far down the street, in the haze, or indoors on another floor: not drawn.)
    b.visible = d < (def.pose === 'lie' || Math.abs(player.y - def.y) > 3 ? 24 : crowd ? 42 : 62);
    if (!b.visible) return;
    if (def.pose === 'lie') {
      // On the back, the head towards where they `look`; breathing slowly.
      const a = p.yaw + Math.PI;
      b.rotation.set(Math.PI / 2, a, 0, 'YXZ');
      b.position.set(prop.x - Math.sin(a) * 0.88, prop.y + 0.14 + Math.sin(this.time * 1.1 + def.x) * 0.008, prop.z - Math.cos(a) * 0.88);
      return;
    }
    let turn = want - b.rotation.y;
    turn = Math.atan2(Math.sin(turn), Math.cos(turn));
    b.rotation.y += turn * Math.min(1, dt * 6 + (this.time < 0.1 ? 1 : 0));
    p.phase += dt * (speed ? speed * 4.4 : 1);
    poseAvatar(b, p.phase, speed * 1.6, 0, def.pose === 'aim' ? 1.4 : null, false);
    const breathe = Math.sin(this.time * 1.6 + p.def.x) * 0.006;
    b.position.set(prop.x, prop.y + -(DROP[def.pose!] ?? 0) + breathe, prop.z);
    const limb = (n: string) => b.children.find((c) => c.name === n);
    if (def.pose === 'kneel') {
      limb('legL')!.rotation.x = 1.5;
      limb('legR')!.rotation.x = -1.35;
      limb('armL')!.rotation.x = 0.9 + Math.sin(this.time * 1.9 + def.x) * 0.15;
      limb('armR')!.rotation.x = 1.0 + Math.cos(this.time * 2.3 + def.z) * 0.15;
    } else if (def.pose === 'sit' || def.pose === 'floor') {
      limb('legL')!.rotation.x = limb('legR')!.rotation.x = 1.45;
      limb('armL')!.rotation.x = 0.8 + Math.sin(this.time * 0.7 + p.def.z) * 0.12;
      limb('armR')!.rotation.x = 0.9 + Math.max(0, Math.sin(this.time * 0.5 + p.def.x)) * 0.5;
    } else if (def.pose === 'lean') {
      limb('armL')!.rotation.x = 1.1 + Math.sin(this.time * 3) * 0.12;
      limb('armR')!.rotation.x = 1.15 + Math.cos(this.time * 3) * 0.12;
    } else if (!speed && def.pose !== 'aim') {
      const arm = limb('armR')!;
      if (def.id === ACE && this.waving && d > 2.4) {
        arm.rotation.x = 2.75;
        arm.rotation.z = Math.sin(this.time * 6) * 0.3;
      } else {
        arm.rotation.z = 0;
        arm.rotation.x = Math.sin(this.time * 0.8 + p.def.x) * 0.06 + (near ? 0.35 + Math.sin(this.time * 2.4) * 0.12 : 0);
      }
    }
    const head = limb('head');
    if (head) head.rotation.y = (def.pose === 'sit' || def.pose === 'floor') && near ? Math.max(-1, Math.min(1, Math.atan2(Math.sin(Math.atan2(-dx, -dz) - b.rotation.y), Math.cos(Math.atan2(-dx, -dz) - b.rotation.y)))) : Math.sin(this.time * 0.4 + p.def.z) * 0.2;
  }

  /** People do not let you walk through them: how far to step aside. */
  push(x: number, y: number, z: number): [number, number] {
    let [px, pz] = [0, 0];
    for (const { prop, def } of this.people) {
      if (def.pose === 'lie') continue; // (their bed is in the way already)
      if (Math.abs(prop.y - y) > 1.5) continue;
      const dx = x - prop.x;
      const dz = z - prop.z;
      const d = Math.hypot(dx, dz);
      if (d < 0.5 && d > 0.001) (px += (dx / d) * (0.5 - d)), (pz += (dz / d) * (0.5 - d));
    }
    return [px, pz];
  }

  private bird(b: Bird, i: number, dt: number, player: { x: number; z: number }): void {
    b.t += dt;
    const r = b.root;
    const flap = (k: number) => {
      b.wingL.rotation.z = -k;
      b.wingR.rotation.z = k;
    };
    if (b.mode === 'sky') {
      const [cx, cy, cz, rad] = b.c;
      const dir = i % 3 ? 1 : -1;
      const a = b.phase + (this.time * 4.5 * dir) / rad;
      r.position.set(cx + Math.cos(a) * rad, cy + Math.sin(a * 1.7) * 1.6, cz + Math.sin(a) * rad * 0.8);
      r.rotation.set(0, Math.atan2(Math.sin(a) * dir, -Math.cos(a) * 0.8 * dir), -0.25 * dir);
      // Beats its wings, then glides.
      const beat = Math.sin(this.time * 0.6 + i * 2) > -0.1;
      flap(beat ? Math.sin(this.time * 9 + i) * 0.7 : 0.16);
      return;
    }
    if (b.mode === 'ground') {
      const away = Math.hypot(r.position.x - player.x, r.position.z - player.z) < 3.2;
      flap(-0.25);
      b.wingL.scale.x = b.wingR.scale.x = 0.35;
      // Pecks, hops, looks around.
      const c = (b.t * 0.9 + i) % 3;
      r.rotation.x = c < 0.5 ? -Math.sin((c / 0.5) * Math.PI) * 0.9 : 0;
      r.position.y = 0.09 + (c > 2.4 ? Math.sin(((c - 2.4) / 0.6) * Math.PI) * 0.05 : 0);
      if (c > 2.4) r.translateZ(-dt * 0.35);
      else if (c > 1.4 && c < 1.7) r.rotation.y += dt * (i % 2 ? 3 : -3);
      if (away || (b.t > 25 + i * 3 && Math.random() < dt * 0.1)) {
        b.mode = 'fly';
        b.t = 0;
        b.from.copy(r.position);
        b.to = this.perch(i, Math.floor(this.time * 3) + 1);
        if (Math.hypot(b.to.x - player.x, b.to.z - player.z) < 6) b.to.x += b.to.x > player.x ? 6 : -6;
        b.to.x = Math.max(-21, Math.min(21, b.to.x));
        r.rotation.x = 0;
        b.wingL.scale.x = b.wingR.scale.x = 1;
      }
      return;
    }
    const T = 3.6;
    const k = Math.min(1, b.t / T);
    r.position.lerpVectors(b.from, b.to, k * k * (3 - 2 * k));
    r.position.y = 0.09 + Math.sin(k * Math.PI) * 6.5;
    r.position.x += Math.sin(k * Math.PI) * Math.sin(i) * 4;
    r.rotation.set(Math.cos(k * Math.PI) * 0.5, Math.atan2(-(b.to.x - b.from.x), -(b.to.z - b.from.z)), 0);
    flap(Math.sin(b.t * 26 + i) * 1.0);
    if (k >= 1) {
      b.mode = 'ground';
      b.t = 0;
    }
  }

  dispose(): void {
    this.root.removeFromParent();
    this.root.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || m.userData.sharedGeo) return;
      m.geometry.dispose();
      (Array.isArray(m.material) ? m.material : [m.material]).forEach((x) => x.dispose()); // (a shared one is simply compiled again)
    });
    for (const q of this.steam) q.s.material.dispose();
  }
}
