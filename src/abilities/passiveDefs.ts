/**
 * Passives (pure): traits taken from the mid-bosses (entities/midDefs.ts),
 * one each. Two can be worn at a time and changed freely; they are always at
 * work - no key, no waiting.
 */
import type { MidId } from '../entities/midDefs';

export type PassiveId = 'hover' | 'wallwalk' | 'siphon' | 'swift' | 'softfall' | 'calm' | 'fists' | 'insight';

export interface PassiveDef {
  id: PassiveId;
  name: string;
  desc: string;
  from: MidId;
  color: number;
}

/** What each does, in numbers. */
export const PASSIVE = {
  /** Seconds in the air on one leap. */
  hover: 5,
  /** Climbing: speed (m/s), seconds on one leap; leaps off a wall on one leap. */
  climb: 2.8,
  climbTime: 1.4,
  kicks: 3,
  /** Share of the damage you deal that comes back as health. */
  siphon: 0.012,
  swift: 1.08,
  /** What is left of the damage from a fall, and of the steady loss of health. */
  softfall: 0.4,
  calm: 0.7,
  fists: 2,
  /** Frames more in which a blow is met perfectly. */
  insight: 4,
};
/** How often a mid-boss leaves its passive behind when it falls. */
export const PASSIVE_P = 0.2;

const P = (id: PassiveId, from: MidId, color: number, name: string, desc: string): PassiveDef => ({ id, from, color, name, desc });

export const PASSIVES: Record<PassiveId, PassiveDef> = {
  hover: P('hover', 'doctor', 0xe8d08a, '宙吊りの時間', 'ジャンプを長押しすると、宙に5秒ほど浮いていられる'),
  wallwalk: P('wallwalk', 'wheel', 0xff9a4a, '壁走り', '空中で壁に向かって進むと少し登れる。壁のそばでジャンプすると壁を蹴って跳べる'),
  siphon: P('siphon', 'ghost', 0xa890e0, '黒衣の渇き', '与えたダメージの一部を、少しだけ体力として吸収する'),
  swift: P('swift', 'dashman', 0x8ad8ff, '軽い靴', '足がほんの少しだけ速くなる'),
  softfall: P('softfall', 'octopus', 0xff9ab0, 'やわらかい足', '高い所から落ちたときのダメージを大きく減らす'),
  calm: P('calm', 'bee', 0x9ae8c0, '鎮静', '何もしなくても減っていく体力(SAN値)の減りが、少しゆっくりになる'),
  fists: P('fists', 'flies', 0xd8e070, '群れの拳', '素手(何も持っていないとき)の攻撃力が2倍になる'),
  insight: P('insight', 'goblin', 0xffe28a, '達人の見切り', 'ジャストガードの受付時間が、2倍近く長くなる'),
};

export const PASSIVE_IDS = Object.keys(PASSIVES) as PassiveId[];
export const isPassive = (x: unknown): x is PassiveId => typeof x === 'string' && Object.prototype.hasOwnProperty.call(PASSIVES, x);
export const passiveOf = (mid: MidId): PassiveId => PASSIVE_IDS.find((id) => PASSIVES[id].from === mid)!;
