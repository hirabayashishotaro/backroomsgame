/**
 * Abilities (user design): techniques learnt by watching what entities and
 * bosses do, or read from scrolls found in the levels. Two can be ready at a
 * time. Pure data; cast.ts carries them out.
 */
import { BOSS_IDS, bossDef, type BossId } from '../entities/bossDefs';
import type { EntityKind } from '../entities/entityDefs';
import { relicInfo, relicMoves } from '../weapons/relicDefs';
import { hash01, hashInts } from '../core/rng';

export type BaseAbility =
  | 'dashcut' | 'bomb' | 'lightning' | 'quickshot' | 'snipe' | 'gale' | 'cyclone' | 'quake' | 'boulder' | 'blast' | 'pounce' | 'grin' | 'veil' | 'thread' | 'siphon'
  | 'blink' | 'might' | 'haste' | 'ward' | 'mend' | 'stasis' | 'skystep' | 'starfall';
/** A boss's technique: `boss:<boss>:<technique>`. */
export type AbilityId = BaseAbility | `boss:${string}`;

export interface AbilityDef {
  id: AbilityId;
  name: string;
  desc: string;
  /** Seconds until it can be used again. */
  cd: number;
  /** One character and a colour: its emblem. */
  glyph: string;
  color: number;
  from: 'entity' | 'scroll' | 'boss';
}

const e = (name: string, glyph: string, color: number, cd: number, desc: string, from: AbilityDef['from'] = 'entity') => ({ name, glyph, color, cd, desc, from });

const BASE: Record<BaseAbility, Omit<AbilityDef, 'id'>> = {
  dashcut: e('風切り', '斬', 0xd8f0f4, 5, '小刀を抜き、向いている方へ風のように斬り抜けて、その先へ風の刃も飛ばす。上にも飛べる。その間は傷つかない。'),
  bomb: e('爆弾投げ', '爆', 0xff8a4a, 6, '爆弾を放り投げる。当たった所で爆発する(自分は傷つかない)。'),
  lightning: e('落雷', '雷', 0xa8d8ff, 6, '見ている地面に雷を落とし、1秒しびれさせる。'),
  quickshot: e('早撃ち', '撃', 0xffd080, 5, '拳銃を抜いて、6発を一気に撃つ。'),
  snipe: e('狙撃', '狙', 0xff6a6a, 7, '長い銃で、体を貫く重い一発を撃つ。頭なら2倍。'),
  gale: e('風玉', '風', 0xd8f4ff, 5, '風の玉を飛ばし、敵の群れを遠くへ吹き飛ばす。'),
  cyclone: e('つむじ風', '旋', 0xb8f0e0, 7, 'まわりの敵をまとめて吹き上げる。'),
  quake: e('地鳴らし', '震', 0xc8b088, 8, '足を踏み鳴らし、まわりの地面を大きく揺らす。'),
  boulder: e('大岩投げ', '岩', 0xa89880, 9, '大岩を頭上から投げつける。遅いが、とても重い。'),
  blast: e('はじけ花', '裂', 0xc8e070, 10, '自分を中心に大きな爆発を起こす(自分は傷つかない)。'),
  pounce: e('跳びかかり', '跳', 0xd8b070, 5, '前へ大きく跳び、着地した所の敵に噛みつく。'),
  grin: e('すくみ笑い', '笑', 0xf4f0c0, 9, '目の前の敵を2.5秒すくませる(ボスには傷だけ)。'),
  veil: e('気配断ち', '隠', 0x9898b8, 16, '5秒間、敵に見つからない。攻撃すると解ける(ボスには効かない)。'),
  thread: e('糸の跳躍', '糸', 0xe8e8e8, 5, '糸を飛ばし、見ている所まで一気に飛んでいく(25mまで)。'),
  siphon: e('吸い取り', '吸', 0xc878a8, 9, 'ねらった敵の力を吸い、体力を25回復する。'),
  blink: e('瞬歩', '瞬', 0xb8a0ff, 5, '見ている方へ8m、一瞬で移動する。壁は抜けられない。', 'scroll'),
  might: e('剛力', '力', 0xff7050, 20, '8秒間、すべての攻撃の威力が1.6倍になる。', 'scroll'),
  haste: e('韋駄天', '速', 0x80e8a0, 16, '7秒間、1.5倍の速さで動ける。', 'scroll'),
  ward: e('光の殻', '守', 0xffe890, 18, '3秒間、エンティティの攻撃をすべて防ぐ。', 'scroll'),
  mend: e('手当て', '癒', 0x90f0a0, 30, '体力を40回復する。', 'scroll'),
  stasis: e('淀み', '淀', 0x90c0e8, 18, 'まわり30mの敵の時間を5秒間遅くする。', 'scroll'),
  skystep: e('天駆け', '翔', 0xa0e0ff, 6, '真上へ5mほど跳び上がる。空中でも使え、落ちても傷つかない。', 'scroll'),
  starfall: e('星降り', '星', 0xffc8f0, 14, '見ている所のまわりに、七つの光を次々に落とす。', 'scroll'),
};

export const BASE_ABILITIES = Object.keys(BASE) as BaseAbility[];
export const SCROLL_ABILITIES = BASE_ABILITIES.filter((id) => BASE[id].from === 'scroll');

/** How much weaker a borrowed boss technique is than its keepsake weapon, and its wait. */
export const BOSS_POWER = 0.6;
const BOSS_CD = 11;

export function bossPart(id: AbilityId): { boss: BossId; move: string; relic: `relic:${string}` } | null {
  const m = /^boss:([^:]+):([^:]+)$/.exec(id);
  if (!m) return null;
  const relic = `relic:${m[1]}:${m[2]}` as const;
  return relicInfo(relic) ? { boss: m[1] as BossId, move: m[2], relic } : null;
}

export function abilityOf(id: AbilityId): AbilityDef | null {
  if (Object.hasOwn(BASE, id)) return { id, ...BASE[id as BaseAbility] };
  const b = bossPart(id);
  if (!b) return null;
  const def = bossDef(b.boss);
  const name = def.moves.find((m) => m.id === b.move)?.name ?? b.move;
  // The first character that says something.
  const glyph = [...name].find((c) => /[\u4e00-\u9fff]/.test(c)) ?? [...name][0];
  return { id, name, glyph, color: relicInfo(b.relic)!.glow, cd: BOSS_CD, from: 'boss', desc: `${def.name}の幻を呼び、「${name}」をまねさせる。` };
}

export const isAbility = (id: unknown): id is AbilityId => typeof id === 'string' && abilityOf(id as AbilityId) !== null;

let every: AbilityId[] | null = null;
/** Everything there is (for the developer): each boss's techniques, and each a random boss can have, once. */
export function allAbilities(): AbilityId[] {
  if (every) return every;
  const of = (b: BossId) => relicMoves(b).map((m) => ({ id: m.id, ability: `boss:${b}:${m.id}` as AbilityId }));
  const random = new Map<string, AbilityId>();
  for (let n = 1; n <= 150; n++) for (const m of of(`rnd${n}`)) if (!random.has(m.id)) random.set(m.id, m.ability);
  return (every = [...BASE_ABILITIES, ...BOSS_IDS.flatMap((b) => of(b).map((m) => m.ability)), ...random.values()]);
}

/** What an entity was seen doing. */
export type Deed = 'dash' | 'slash' | 'toss' | 'cast' | 'fire' | 'snipe' | 'blow' | 'gust' | 'stomp' | 'hurl' | 'explode' | 'hop' | 'chase';

const DEEDS: Record<Exclude<Deed, 'chase'>, BaseAbility> = {
  dash: 'dashcut', slash: 'dashcut', toss: 'bomb', cast: 'lightning', fire: 'quickshot', snipe: 'snipe', blow: 'gale', gust: 'cyclone', stomp: 'quake', hurl: 'boulder', explode: 'blast', hop: 'pounce',
};
const CHASERS: Partial<Record<EntityKind, BaseAbility>> = { smiler: 'grin', skinstealer: 'veil', faceling: 'veil', spider: 'thread', duller: 'siphon', hound: 'pounce' };

/** The ability behind what was seen (null: nothing to learn from it). */
export const seenAbility = (deed: Deed, kind: EntityKind): BaseAbility | null => (deed === 'chase' ? (CHASERS[kind] ?? null) : DEEDS[deed]);

/** Chance to learn from one thing seen: entities, bosses (who show theirs again and again). */
export const LEARN_P = { entity: 0.15, boss: 0.08 };

/** What a scroll teaches: something you do not know yet, mostly what no entity can show you. Null: nothing left. */
export function scrollAbility(seed: number, known: readonly string[]): BaseAbility | null {
  const left = (l: BaseAbility[]) => l.filter((id) => !known.includes(id));
  const rare = left(SCROLL_ABILITIES);
  const rest = left(BASE_ABILITIES.filter((id) => BASE[id].from === 'entity'));
  const pool = rare.length && (!rest.length || hash01(seed, 771) < 0.75) ? rare : rest;
  return pool.length ? pool[hashInts(seed, 772) % pool.length] : null;
}
