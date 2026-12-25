/**
 * Mid-bosses (pure): stronger than anything that merely wanders about, met
 * now and then where a level opens out. Each has three motions of its own,
 * a bar of health, and gives its passive (abilities/passiveDefs.ts) when it
 * falls. Fliers are the only ones found over an abyss.
 */
import { airyAt, wideAt, type SpotWorld } from './midSpots';

export type MidId = 'doctor' | 'wheel' | 'ghost' | 'dashman' | 'octopus' | 'bee' | 'flies' | 'goblin';

export interface MidBox {
  f: number;
  y0: number;
  y1: number;
  r: number;
  d?: number;
  head: boolean;
}

export interface MidDef {
  id: MidId;
  name: string;
  hint: string;
  hp: number;
  flier: boolean;
  /** Its body among the walls: radius and height; how high over the ground a flier likes to be. */
  r: number;
  h: number;
  alt: number;
  speed: number;
  /** How far away it likes to be. */
  near: number;
  moves: string[];
  /** Seconds between its motions. */
  rest: number;
  hitboxes: MidBox[];
}

export const MIDS: Record<MidId, MidDef> = {
  doctor: {
    id: 'doctor', name: '時計頭の往診医', hp: 3200, flier: true, r: 0.45, h: 2.1, alt: 2.8, speed: 4.2, near: 8, rest: 1.3,
    moves: ['tick', 'dive', 'hands'],
    hint: '頭が大きな時計になった医者。宙に浮いたまま、針を鳴らしてこちらの動きを遅くする。真上から拳で降ってきて、また浮かび上がる。床に降りた直後が狙い目。',
    hitboxes: [
      { f: 0, y0: 0, y1: 1.5, r: 0.36, d: 0.26, head: false },
      { f: 0, y0: 1.5, y1: 2.2, r: 0.38, d: 0.2, head: true },
    ],
  },
  wheel: {
    id: 'wheel', name: '火だるま車輪', hp: 3600, flier: false, r: 0.8, h: 2.4, alt: 0, speed: 5.5, near: 9, rest: 1.2,
    moves: ['charge', 'orbit', 'flare'],
    hint: '炎をまとった、背より高い車輪。その場で空回りを始めたら突進の合図。壁にぶつかると、しばらく目を回す。通った跡は少しの間燃えている。',
    hitboxes: [
      { f: 0, y0: 0, y1: 2.4, r: 0.35, d: 1.15, head: false },
      { f: 0, y0: 0.9, y1: 1.5, r: 0.5, d: 0.3, head: true },
    ],
  },
  ghost: {
    id: 'ghost', name: '足のない黒衣', hp: 3600, flier: false, r: 0.5, h: 2.5, alt: 0, speed: 2.5, near: 2.4, rest: 1.5,
    moves: ['reap', 'sink', 'wail'],
    hint: '足のない、黒いマントの影。動きも攻撃も遅いが、一撃がとても重い。まともに受けると、与えた傷がすべて治ってしまう。避けるか、守ること。',
    hitboxes: [
      { f: 0, y0: 0.2, y1: 1.85, r: 0.5, d: 0.36, head: false },
      { f: -0.05, y0: 1.85, y1: 2.5, r: 0.28, head: true },
    ],
  },
  dashman: {
    id: 'dashman', name: 'ダッシュマン', hp: 2400, flier: false, r: 0.35, h: 1.9, alt: 0, speed: 8.5, near: 7, rest: 0.67,
    moves: ['behind', 'pass', 'slide'],
    hint: '頭が運動靴の、止まることを知らない男。とても恥ずかしがりで、後ろからしか傷つかない。回り込んで背中を狙ってくるが、振り向いて正面で受け止めると、自分のほうが目を回す。',
    hitboxes: [
      { f: 0, y0: 0, y1: 1.45, r: 0.32, d: 0.24, head: false },
      { f: -0.08, y0: 1.45, y1: 1.95, r: 0.2, d: 0.36, head: true },
    ],
  },
  octopus: {
    id: 'octopus', name: '空中ダコ', hp: 3000, flier: true, r: 0.8, h: 1.8, alt: 3.6, speed: 3.4, near: 9, rest: 1.3,
    moves: ['ink', 'stab', 'whirl'],
    hint: '長い体をまっすぐ伸ばして、空中を泳ぐ大ダコ。すみを吐いて目をふさぎ、その間に触手を上から突き刺してくる。床の印から離れれば、見えなくても避けられる。',
    hitboxes: [
      { f: -0.72, y0: 0.32, y1: 1.15, r: 0.38, d: 0.72, head: true }, // mantle, going first
      { f: 0.75, y0: 0.4, y1: 1.1, r: 0.36, d: 0.8, head: false }, // head and web
      { f: 2.25, y0: 0.45, y1: 1.05, r: 0.3, d: 0.75, head: false }, // arms
    ],
  },
  bee: {
    id: 'bee', name: '注射バチ', hp: 1900, flier: true, r: 0.35, h: 0.8, alt: 2.2, speed: 6.5, near: 9, rest: 1.0,
    moves: ['squirt', 'sting', 'shower'],
    hint: '体は小さいのに、頭が大きな注射器になったハチ。薬液を飛ばし、針を向けてまっすぐ刺しに来る。針の向きが決まってから避けること。',
    hitboxes: [
      { f: 0.15, y0: 0.1, y1: 0.75, r: 0.32, d: 0.45, head: false },
      { f: -0.65, y0: 0.15, y1: 0.6, r: 0.2, d: 0.5, head: true },
    ],
  },
  flies: {
    id: 'flies', name: '集団バエ', hp: 8, flier: true, r: 0.18, h: 0.4, alt: 1.6, speed: 7, near: 4.5, rest: 0.9,
    moves: ['bite', 'close', 'stream'],
    hint: '8匹で飛び回る大きなハエ。小さくて当てづらいが、どれも一発当てれば落ちる。狙いをつけると横へ逃げるが、襲ってくる時は逃げない。残りの数が、そのまま体力になる。',
    hitboxes: [{ f: 0, y0: -0.05, y1: 0.42, r: 0.26, d: 0.3, head: false }],
  },
  goblin: {
    id: 'goblin', name: 'マスターゴブリン', hp: 6000, flier: false, r: 0.3, h: 1.3, alt: 0, speed: 8, near: 5.5, rest: 0.5,
    moves: ['flurry', 'shunpo', 'whirl', 'crescents'],
    hint: 'フードをかぶり、緑に光る剣を持った、小柄な緑色の老剣士。めったに会えないが、桁違いに強い。目で追えない速さで斬り抜け、壁を蹴って空中から斬り込んでくる。正面から撃った弾は、剣ではじき返してくる。技を出し切って息をつく間か、背中を狙うこと。はじかれた弾をジャストガードで返せば、よろける。',
    hitboxes: [
      { f: 0, y0: 0, y1: 0.78, r: 0.3, d: 0.26, head: false },
      { f: -0.03, y0: 0.78, y1: 1.32, r: 0.27, d: 0.26, head: true },
    ],
  },
};

/** The master hardly ever comes: his share of all meetings. */
export const MASTER_P = 0.04;

export const MID_IDS = Object.keys(MIDS) as MidId[];
export const SWARM = 8;
export const isMid = (x: unknown): x is MidId => typeof x === 'string' && Object.prototype.hasOwnProperty.call(MIDS, x);

export const midKey = (id: MidId) => 'mid:' + id;
export function midFromKey(key: string): MidId | null {
  const id = key.startsWith('mid:') ? key.slice(4) : null;
  return isMid(id) ? id : null;
}

/** Seconds until the first one after you arrive, between two, and how long it keeps looking for you. */
export const MID_TIME = { first: [45, 100], again: [150, 240], lost: 12, bored: 90 } as const;

/** Is a blow struck from (px, pz) at the back of something at (x, z) facing `yaw`? */
export const atBack = (yaw: number, x: number, z: number, px: number, pz: number): boolean => -Math.sin(yaw) * (px - x) - Math.cos(yaw) * (pz - z) < -0.15 * Math.hypot(px - x, pz - z);

/** Which one may come: over an abyss, and where nothing is wide enough, only those that fly. */
export function pickMid(rng: () => number, abyss: boolean, last: MidId | null = null): MidId {
  const pool = MID_IDS.filter((id) => (!abyss || MIDS[id].flier) && id !== last && id !== 'goblin');
  const u = rng() / (1 - MASTER_P);
  if (u >= 1 && !abyss && last !== 'goblin') return 'goblin';
  return pool[Math.floor(u * pool.length) % pool.length];
}

/**
 * A place for it 13 to 40 m from (x, y, z): a wide one, or clear air over an
 * abyss. `seen` tells whether you could see it from where you are (preferred).
 * `shaft`: closer by, where there is only the hollow of a stairwell.
 */
export function findSpot(w: SpotWorld, at: { x: number; y: number; z: number }, abyss: boolean, rng: () => number, ok: (x: number, y: number, z: number) => boolean, tries = 20, shaft = false): { x: number; y: number; z: number } | null {
  for (let i = 0; i < tries; i++) {
    const a = rng() * Math.PI * 2;
    const d = shaft ? 4.5 + rng() * 12 : 13 + rng() * 25;
    const [x, z] = [at.x + Math.cos(a) * d, at.z + Math.sin(a) * d];
    const y = abyss ? at.y + (shaft ? rng() * 5 - 2 : 1.5) : wideAt(w, x, z, at.y + 2.5);
    if (y === null || Math.abs(y - at.y) > 4 || (abyss && !airyAt(w, x, y, z, shaft ? 1.6 : undefined))) continue;
    if (ok(x, y, z)) return { x, y, z };
  }
  return null;
}
