/**
 * The bosses (pure data and logic): body, health, techniques and how
 * the next technique is chosen from the situation. The techniques themselves
 * are scripts in bossMoves.ts; the shapes are in bossModels.ts.
 */
import { hashString } from '../core/rng';
import { bossGenome } from './bossGenome';

/** The bosses made by hand. */
export type NamedBoss = 'saint' | 'drifter' | 'clown' | 'piper' | 'surfer' | 'gunner' | 'sage' | 'elder' | 'shade' | 'griffin' | 'emperor';
/** ... and the ones put together from a number (bossGenome.ts). */
export type RandomBoss = `rnd${number}`;
export type BossId = NamedBoss | RandomBoss;
export const BOSS_IDS: NamedBoss[] = ['saint', 'drifter', 'clown', 'piper', 'surfer', 'gunner', 'sage', 'elder', 'shade', 'griffin', 'emperor'];
export const isRandomBoss = (id: string): id is RandomBoss => /^rnd\d+$/.test(id);

/** What the boss can tell about the fight right now. */
export interface Situation {
  /** Distance to the player (m). */
  dist: number;
  /** Health left, 0..1. */
  hp: number;
  /** Metres between the player and the ring's wall. */
  edge: number;
  /** The player is behind it. */
  behind: boolean;
  /** Seconds the player has stayed around the same place. */
  still: number;
  /** The player keeps their distance: seconds spent far away. */
  far: number;
  /** Its own strength is raised for the moment. */
  boosted?: boolean;
}

export interface MoveDef {
  id: string;
  /** Its Japanese name (documentation, tests). */
  name: string;
  /** How well it suits the situation (0 = not now). */
  fit: (s: Situation) => number;
}

/** Hit volume in the boss's own frame before scaling (it faces -Z); see HITBOXES in entitySystem.ts. */
export interface BossHitBox {
  f: number;
  y0: number;
  y1: number;
  r: number;
  d?: number;
  head: boolean;
}

export interface BossDef {
  id: BossId;
  name: string;
  hint: string;
  hp: number;
  /** Size of the sculpted body (1 = as modelled, about 5.5 m tall). */
  scale: number;
  /** Walking speed, and the distance it likes to keep. */
  walk: number;
  keep: number;
  /** How close to the ring's wall it goes, and how close you can get (m). */
  margin: number;
  body: number;
  /** Never stands still: circles the player at speed, facing the way it goes. */
  cruises?: boolean;
  /** Reach of its body in a dash, ahead and behind (before scaling; default: `body`). */
  length?: [number, number];
  /** Quick on its feet: runs, side-steps, and dodges what you shoot at it (bossSystem.ts, `evade`). */
  agile?: boolean;
  /** Dodges it has in hand, if not the usual number. */
  dodges?: number;
  /** Its own course of the fight: health at which it changes, and speed, pauses (s) and distance (m) in each part (default: PHASES, HASTE, REST, `keep`). */
  pace?: { at: [number, number]; haste: number[]; rest: number[]; keep: number[] };
  hitboxes: BossHitBox[];
  moves: MoveDef[];
}

/** Health at which a boss changes: it roars, speeds up and gets new techniques. */
export const PHASES = [0.65, 0.33];
export const phaseOf = (hp: number, at: readonly number[] = PHASES): number => at.filter((p) => hp <= p).length;
/** Pause between techniques (s) and speed-up, by phase. */
export const REST = [1.7, 1.2, 0.8];
export const HASTE = [1, 1.12, 1.25];
/** A boss that has raised its own strength: damage, speed, and for how long (s). */
export const BOOST = { power: 1.4, haste: 1.15, time: 14 };
/** No single hit does more than this. */
export const MAX_HIT = 48;
/** ... but for the few that are written as more than that; and a blow of this strength kills whoever does not guard. */
export const DEADLY = 999;
/** The emperor: how often a form of the open hand ends in the blow that kills. */
export const FATAL = 1 / 8;
/** His fist that takes two turns: more than any other hit. */
export const MIGHTY = 76;

/** 1 inside [a, b], falling to 0 over `soft` metres outside. */
export const band = (v: number, a: number, b: number, soft = 4) => Math.max(0, Math.min(1, 1 - Math.max(a - v, v - b, 0) / soft));

export const BOSSES: Record<NamedBoss, BossDef> = {
  saint: {
    id: 'saint',
    name: '七つ星の聖者',
    hint: '白いヴェールの大きな人影。口から一振りの長い剣が伸び、右手のまわりを七つの星が回っている。まばたきをしない。星が手を離れたら足を止めないこと。目が光ったら、何かの陰に入ること。',
    hp: 11200,
    scale: 1.4,
    walk: 2.8,
    keep: 10,
    margin: 4.5,
    body: 2.3,
    hitboxes: [
      { f: 0, y0: 0, y1: 3.9, r: 1.05, d: 0.95, head: false },
      { f: 0, y0: 3.9, y1: 5.5, r: 0.6, d: 0.6, head: true },
    ],
    moves: [
      { id: 'stars', name: '七つ星', fit: (s) => 1.2 * band(s.dist, 9, 40) + (s.far > 5 ? 0.8 : 0) },
      { id: 'sweep', name: '舌の剣・薙ぎ', fit: (s) => 2.4 * band(s.dist, 0, 10.5, 2) },
      { id: 'thrust', name: '舌の剣・突き', fit: (s) => 1.4 * band(s.dist, 9, 24) },
      { id: 'rain', name: '剣の雨', fit: (s) => 0.9 * band(s.dist, 6, 60) + (s.still > 3 ? 1.6 : 0) },
      { id: 'gaze', name: '凝視', fit: (s) => 1.2 * band(s.dist, 11, 60) },
      { id: 'veil', name: '帳(とばり)', fit: (s) => (s.behind ? 1.6 : 0.3) + (s.far > 6 ? 1.4 : 0) },
      { id: 'starfall', name: '星の輪', fit: (s) => (s.hp <= PHASES[0] ? 1.3 : 0) },
      { id: 'judgement', name: '十字の裁き', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
  drifter: {
    id: 'drifter',
    name: '白骨の回遊者',
    hint: '骨だけになって、なお泳ぎつづける海の獣。水のない場所を、水の中のように進む。胸の奥に青い灯がある。まっすぐ向きを変えたら突進の合図。床を走る波は、跳んでかわせる。',
    hp: 10400,
    scale: 1.25,
    walk: 7,
    keep: 14,
    margin: 5.5,
    body: 2.6,
    cruises: true,
    length: [6.2, 6],
    hitboxes: [
      { f: -5.0, y0: 1.5, y1: 3.4, r: 0.75, d: 1.5, head: true },
      { f: -1.0, y0: 0.5, y1: 3.7, r: 1.2, d: 2.6, head: false },
      { f: 4.6, y0: 1.7, y1: 3.4, r: 0.65, d: 3.2, head: false },
    ],
    moves: [
      { id: 'charge', name: '突進', fit: (s) => 1.6 * band(s.dist, 8, 60) },
      { id: 'breach', name: '跳躍', fit: (s) => 1.0 + (s.still > 3 ? 1.4 : 0) },
      { id: 'sonar', name: '反響', fit: (s) => 1.2 * band(s.dist, 0, 20) },
      { id: 'ribs', name: '肋骨の槍', fit: (s) => 1.3 * band(s.dist, 7, 40) },
      { id: 'tail', name: '尾びれ', fit: (s) => 2.6 * band(s.dist, 0, 9, 1.5) + (s.behind && s.dist < 12 ? 1 : 0) },
      { id: 'boneyard', name: '骨の林', fit: (s) => 1.0 * band(s.dist, 6, 40) + (s.still > 3 ? 0.8 : 0) },
      { id: 'whirl', name: '渦', fit: (s) => (s.edge < 7 ? 1.7 : 0.4) + (s.far > 6 ? 0.8 : 0) },
      { id: 'shoal', name: '骨魚の群れ', fit: (s) => (s.hp <= PHASES[0] ? 1.5 : 0) },
    ],
  },
  clown: {
    id: 'clown',
    name: '閉園後の道化',
    hint: 'ひび割れた陶器の顔に、三日月の目。客のいなくなった遊園地で、まだ出し物を続けている。丸い影が落ちてきたら離れること。照明に追われたら走りつづけること。',
    hp: 12000,
    scale: 1.4,
    walk: 3.2,
    keep: 10,
    margin: 4.5,
    body: 2.6,
    hitboxes: [
      { f: 0, y0: 0, y1: 3.0, r: 1.25, d: 1.05, head: false },
      { f: 0, y0: 3.0, y1: 5.3, r: 1.0, d: 0.95, head: true },
    ],
    moves: [
      { id: 'juggle', name: '爆弾のお手玉', fit: (s) => 1.3 * band(s.dist, 7, 40) },
      { id: 'bounce', name: '大跳び', fit: (s) => 1.1 * band(s.dist, 5, 40) + (s.far > 5 ? 0.9 : 0) },
      { id: 'hammer', name: '特大ハンマー', fit: (s) => 2.4 * band(s.dist, 0, 10.5, 2) },
      { id: 'cards', name: 'カードの渦', fit: (s) => 1.1 * band(s.dist, 5, 40) },
      { id: 'boxes', name: 'びっくり箱', fit: (s) => 0.9 + (s.still > 3 ? 1.4 : 0) },
      { id: 'roll', name: '玉乗り', fit: (s) => 1.3 * band(s.dist, 9, 60) },
      { id: 'balloons', name: '破裂する風船', fit: (s) => (s.hp <= PHASES[0] ? 1.3 : 0) },
      { id: 'spotlight', name: '追いかける照明', fit: (s) => (s.hp <= PHASES[1] ? 1.8 : 0) + (s.hp <= PHASES[0] && s.still > 3 ? 1.2 : 0) },
    ],
  },
  piper: {
    id: 'piper',
    name: '踊る笛吹き',
    hint: '角のある獣の面をつけ、長い笛を吹きながら踊る。体の輪郭だけが白く浮かび、まわりに絵の具のかけらが舞う。笛の音に引かれたら、背を向けて走ること。足踏みには、跳んで合わせること。',
    hp: 10000,
    scale: 1.35,
    walk: 4.4,
    keep: 10,
    margin: 4,
    body: 1.9,
    hitboxes: [
      { f: 0.1, y0: 0, y1: 2.6, r: 0.7, d: 0.7, head: false },
      { f: 0.1, y0: 2.6, y1: 4.7, r: 0.8, d: 0.7, head: false },
      { f: -0.45, y0: 4.7, y1: 5.9, r: 0.55, d: 1.15, head: true },
    ],
    moves: [
      { id: 'notes', name: '音の礫', fit: (s) => 1.3 * band(s.dist, 7, 40) },
      { id: 'stamp', name: '踏み鳴らし', fit: (s) => 1.4 * band(s.dist, 0, 16) },
      { id: 'spiral', name: '渦の調べ', fit: (s) => 1.0 * band(s.dist, 5, 40) },
      { id: 'kick', name: '回し蹴り', fit: (s) => 2.4 * band(s.dist, 0, 8.5, 2) + (s.behind && s.dist < 10 ? 1 : 0) },
      { id: 'lure', name: '誘いの笛', fit: (s) => 1.2 * band(s.dist, 12, 60) + (s.far > 5 ? 1.2 : 0) },
      { id: 'mosaic', name: '色のかけら', fit: (s) => 0.9 + (s.still > 3 ? 1.4 : 0) },
      { id: 'vault', name: '跳び舞', fit: (s) => 1.1 * band(s.dist, 6, 40) + (s.edge < 6 ? 0.5 : 0) },
      { id: 'horn', name: '笛の一閃', fit: (s) => (s.hp <= PHASES[0] ? 1.5 * band(s.dist, 4, 60) : 0) },
    ],
  },
  surfer: {
    id: 'surfer',
    name: '黄金の波乗り',
    hint: '体じゅうが金貨でできた波乗り。水のない場所でも、板の下にはいつも波がある。頭の上に黒い玉がふくらんだら、床の印からすぐに出ること。体が光っている間は、いつもより強く、速い。',
    hp: 11600,
    scale: 1.55,
    walk: 8.5,
    keep: 13,
    margin: 5,
    body: 2.3,
    cruises: true,
    length: [2.7, 2.7],
    hitboxes: [
      { f: 0, y0: 0.1, y1: 0.75, r: 0.7, d: 2.4, head: false },
      { f: 0, y0: 0.75, y1: 3.75, r: 0.8, d: 1.0, head: false },
      { f: -0.15, y0: 3.75, y1: 5.1, r: 0.6, d: 0.7, head: true },
    ],
    moves: [
      { id: 'abyss', name: '闇の大玉', fit: (s) => 1.3 * band(s.dist, 7, 60) + (s.still > 3 ? 1 : 0) },
      { id: 'carve', name: '高速ライド', fit: (s) => 1.5 * band(s.dist, 7, 60) },
      { id: 'spray', name: '金貨ばらまき', fit: (s) => 1.2 + (s.still > 3 ? 0.6 : 0) },
      { id: 'boost', name: '黄金の高揚', fit: (s) => (s.boosted ? 0 : 0.7 + 0.5 * band(s.dist, 12, 60) + (s.hp <= PHASES[0] ? 0.4 : 0)) },
      { id: 'cutback', name: '切り返し', fit: (s) => 2.4 * band(s.dist, 0, 8.5, 2) + (s.behind && s.dist < 11 ? 0.6 : 0) },
      { id: 'cutter', name: '金貨の刃', fit: (s) => 1.2 * band(s.dist, 6, 40) },
      { id: 'aerial', name: '宙返り', fit: (s) => 0.9 * band(s.dist, 5, 40) + (s.far > 5 ? 0.8 : 0) },
      { id: 'tsunami', name: '大波', fit: (s) => (s.hp <= PHASES[0] ? 1.5 : 0) },
      { id: 'orbs', name: '闇の小玉', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
  gunner: {
    id: 'gunner',
    name: '橙の遊撃兵',
    hint: '空飛ぶ円盤から飛び降りてくる、破れた外套の兵士。人と同じ大きさなのに、狙って撃っても足さばきでかわされる。続けて撃てば、いつか避けきれなくなる。膝をついて撃っている間は動けない。空へ消えたら、足元の印から走って離れること。',
    hp: 8400,
    scale: 1.06,
    walk: 5.6,
    keep: 9,
    margin: 1.2,
    body: 0.75,
    agile: true,
    hitboxes: [
      { f: 0, y0: 0, y1: 1.45, r: 0.33, d: 0.3, head: false },
      { f: 0, y0: 1.45, y1: 1.85, r: 0.2, d: 0.2, head: true },
    ],
    moves: [
      { id: 'burst', name: '走り撃ち', fit: (s) => 1.4 * band(s.dist, 5, 40) },
      { id: 'suppress', name: '制圧射撃', fit: (s) => 1.0 * band(s.dist, 8, 60) + (s.far > 5 ? 0.6 : 0) },
      { id: 'skim', name: '橙の走り', fit: (s) => 1.2 * band(s.dist, 6, 40) + (s.edge < 6 ? 0.4 : 0) },
      { id: 'chasers', name: '追いかける爆弾', fit: (s) => 1.0 * band(s.dist, 6, 40) + (s.still > 3 ? 1.0 : 0) },
      { id: 'bubbles', name: '漂う大玉', fit: (s) => 0.9 * band(s.dist, 5, 40) },
      { id: 'flank', name: '回り込み', fit: (s) => 2.4 * band(s.dist, 0, 8, 3) + (s.behind ? 0.6 : 0) },
      { id: 'flip', name: '宙返り撃ち', fit: (s) => 1.0 * band(s.dist, 3, 16) },
      { id: 'dive', name: '天からの急降下', fit: (s) => 1.0 + (s.still > 3 ? 0.8 : 0) + (s.far > 5 ? 0.6 : 0) },
      { id: 'saucer', name: '円盤からの爆撃', fit: (s) => (s.hp <= PHASES[0] ? 1.4 : 0) },
      { id: 'strafe', name: '円盤の掃射', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
  sage: {
    id: 'sage',
    name: '雲踏みの猿王',
    hint: '塔のように伸ばした棒の上から、闘技場を見わたしている猿の王の影。黒い煙をまとい、目だけが燃えている。頭には金の輪と二本の長い羽根。手にした棒は、どこまでも伸びる。床すれすれの大薙ぎと炎の輪は、跳んで越えること。棒が赤く光ったら、横へ。体が金色のあいだは、撃ってもほとんど通らない。',
    hp: 10800,
    scale: 2.35,
    walk: 4.2,
    keep: 8.5,
    margin: 2,
    body: 1.6,
    agile: true,
    dodges: 1,
    hitboxes: [
      { f: 0, y0: 0, y1: 1.5, r: 0.34, d: 0.32, head: false },
      { f: 0, y0: 1.5, y1: 1.95, r: 0.2, d: 0.2, head: true },
    ],
    moves: [
      { id: 'chain', name: '棒の連ね打ち', fit: (s) => 2.4 * band(s.dist, 0, 8, 3) + (s.behind && s.dist < 10 ? 0.5 : 0) },
      { id: 'slam', name: '宙返り打ち', fit: (s) => 1.2 * band(s.dist, 5, 22) + (s.still > 3 ? 0.8 : 0) },
      { id: 'thrust', name: '伸びる突き', fit: (s) => 1.3 * band(s.dist, 9, 60) + (s.far > 5 ? 0.8 : 0) },
      { id: 'sweep', name: '大薙ぎ', fit: (s) => 1.0 * band(s.dist, 4, 22) },
      { id: 'flash', name: '赤い一閃', fit: (s) => 1.2 * band(s.dist, 7, 30) },
      { id: 'pillar', name: '天の柱', fit: (s) => 0.9 * band(s.dist, 4, 40) + (s.still > 3 ? 0.8 : 0) },
      { id: 'ring', name: '炎の輪', fit: (s) => 1.0 * band(s.dist, 5, 40) },
      { id: 'cloud', name: '雲渡り', fit: (s) => 1.0 + (s.far > 5 ? 1.2 : 0) + (s.behind ? 0.5 : 0) },
      { id: 'doubles', name: '身の毛の分身', fit: (s) => (s.hp <= PHASES[0] ? 1.5 : 0) },
      { id: 'golden', name: '黄金の身', fit: (s) => (s.hp <= PHASES[1] && !s.boosted ? 1.9 : 0) },
    ],
  },
  // Two shapes: the horse until its first change, the old man after it (bossElder.ts).
  elder: {
    id: 'elder',
    name: '骨駒の剣翁',
    hint: '黒い雷をまとい、空を駆け下りてくる骨の馬。深手を負わせると紫に燃え上がり、腰から上が痩せた老剣士に変わる。駆け抜けたあとに刀を納めたら、少し遅れて、通った線がすべて斬れる。賽の目に区切られた地面は、先に光った升から離れ、二度目が光る前に移ること。',
    hp: 11000,
    scale: 2.1,
    walk: 8,
    keep: 11,
    margin: 3.5,
    body: 2,
    cruises: true,
    length: [1.3, 1.1],
    hitboxes: [
      { f: 0.15, y0: 0.05, y1: 1.7, r: 0.32, d: 0.85, head: false },
      { f: -0.5, y0: 1.7, y1: 2.2, r: 0.3, d: 0.35, head: false },
      { f: -0.72, y0: 2.2, y1: 2.62, r: 0.24, d: 0.48, head: true },
    ],
    moves: [
      { id: 'gallop', name: '黒雷の駆け抜け', fit: (s) => (s.hp > PHASES[0] ? 1.4 * band(s.dist, 7, 60) : 0) },
      { id: 'trample', name: '前脚落とし', fit: (s) => (s.hp > PHASES[0] ? 1.2 * band(s.dist, 3, 18) + (s.still > 3 ? 0.6 : 0) : 0) },
      { id: 'buck', name: '後ろ蹴り', fit: (s) => (s.hp > PHASES[0] ? 2.6 * band(s.dist, 0, 8, 3) : 0) },
      { id: 'skyrun', name: '空駆け', fit: (s) => (s.hp > PHASES[0] ? 1.1 + (s.far > 5 ? 0.6 : 0) : 0) },
      { id: 'iai', name: '居合の連ね', fit: (s) => (s.hp <= PHASES[0] ? 0.3 + 2.2 * band(s.dist, 0, 9, 3) : 0) },
      { id: 'afterglow', name: '遅れ斬り', fit: (s) => (s.hp <= PHASES[0] ? 1.5 * band(s.dist, 6, 60) : 0) },
      { id: 'frost', name: '氷の太刀筋', fit: (s) => (s.hp <= PHASES[0] ? 1.2 * band(s.dist, 6, 40) + (s.far > 5 ? 0.6 : 0) : 0) },
      { id: 'dice', name: '賽の目斬り', fit: (s) => (s.hp <= PHASES[0] ? 1.0 + (s.still > 3 ? 1.2 : 0) : 0) },
      { id: 'cleave', name: '兜割り', fit: (s) => (s.hp <= PHASES[0] ? 1.2 * band(s.dist, 5, 30) : 0) },
      { id: 'thousand', name: '千の太刀', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
  // You (bossShade.ts): guns and staff until half its health, then the sword.
  shade: {
    id: 'shade',
    name: '闇の自分',
    hint: '自分とまったく同じ姿で、足元に黒い靄をまとって立っている。拳銃・散弾銃・ロケット・杖を持ちかえて撃ち、風切り・瞬歩・天駆けも使う。深手を負うと剣を抜き、別人のような速さで間合いを詰めてくる。消えたら、背中に気をつけること。',
    hp: 8800,
    scale: 1,
    walk: 5.4,
    keep: 9,
    margin: 1.2,
    body: 0.7,
    agile: true,
    dodges: 2,
    pace: { at: [0.5, 0.25], haste: [1, 1.3, 1.42], rest: [1.4, 0.7, 0.5], keep: [9, 3.6, 3.2] },
    hitboxes: [
      { f: 0, y0: 0, y1: 1.5, r: 0.36, d: 0.3, head: false },
      { f: 0, y0: 1.5, y1: 1.88, r: 0.2, d: 0.2, head: true },
    ],
    moves: [
      { id: 'pistol', name: '拳銃の三点撃ち', fit: (s) => 1.3 * band(s.dist, 5, 40) * (s.hp > 0.5 ? 1 : 0.15) },
      { id: 'shotgun', name: '散弾', fit: (s) => 2.2 * band(s.dist, 0, 7, 4) * (s.hp > 0.5 ? 1 : 0.15) },
      { id: 'rocket', name: 'ロケット弾', fit: (s) => 1.2 * band(s.dist, 8, 60) * (s.hp > 0.5 ? 1 : 0.2) },
      { id: 'staff', name: '杖の落雷', fit: (s) => (1.0 + (s.still > 3 ? 1.0 : 0)) * (s.hp > 0.5 ? 1 : 0.25) },
      { id: 'dashcut', name: '風切り', fit: (s) => (s.hp > 0.5 ? 0.8 : 1.6) * band(s.dist, 4, 40) },
      { id: 'blink', name: '瞬歩', fit: (s) => (s.hp > 0.5 ? 0.7 : 1.3) + (s.far > 4 ? 1.2 : 0) },
      { id: 'skystep', name: '天駆け', fit: (s) => (s.hp > 0.5 ? 0.8 : 1.1) + (s.still > 3 ? 0.6 : 0) },
      { id: 'combo', name: '剣の連ね斬り', fit: (s) => (s.hp <= 0.5 ? 0.3 + 2.4 * band(s.dist, 0, 9, 4) : 0) },
      { id: 'blades', name: '光の刃', fit: (s) => (s.hp <= 0.5 ? 1.2 * band(s.dist, 6, 40) : 0) },
      { id: 'onslaught', name: '闇の乱舞', fit: (s) => (s.hp <= 0.25 ? 1.9 : 0) },
    ],
  },
  // A winged king of fire (bossGriffin.ts): the fastest of the large ones, as often in the air as on the ground.
  griffin: {
    id: 'griffin',
    name: '焔冠の鷲王',
    hint: '燃える冠をいただく、翼のある鷲の王。手の中に火の玉を育て、大きく振りかぶって投げつける。頭上に白い太陽を掲げたら、印から遠くへ。舞い上がって空から撃ち、急降下し、近づけば鉤爪で引き裂く。追いつめるほど炎は増え、速くなる。',
    hp: 10400,
    scale: 2.35,
    walk: 7.6,
    keep: 9,
    margin: 2,
    body: 1.6,
    agile: true,
    dodges: 2,
    pace: { at: [0.65, 0.33], haste: [1.15, 1.3, 1.45], rest: [1.1, 0.75, 0.45], keep: [10, 8, 7] },
    hitboxes: [
      { f: 0, y0: 0, y1: 0.95, r: 0.27, d: 0.24, head: false },
      { f: 0, y0: 0.95, y1: 1.6, r: 0.4, d: 0.3, head: false },
      { f: 0.05, y0: 1.6, y1: 2.05, r: 0.17, d: 0.2, head: true },
    ],
    moves: [
      { id: 'fireball', name: '火球投げ', fit: (s) => 1.5 * band(s.dist, 6, 60) },
      { id: 'sun', name: '白陽', fit: (s) => 0.9 + (s.still > 3 ? 1.2 : 0) + (s.far > 5 ? 0.6 : 0) },
      { id: 'talons', name: '鉤爪の連撃', fit: (s) => 0.15 + 2.6 * band(s.dist, 0, 8, 3) },
      { id: 'rake', name: '焔の爪痕', fit: (s) => 1.1 * band(s.dist, 5, 26) },
      { id: 'breath', name: '炎の息', fit: (s) => 1.2 * band(s.dist, 3, 16) },
      { id: 'feathers', name: '燃える羽ばたき', fit: (s) => 1.0 * band(s.dist, 5, 30) },
      { id: 'skyfire', name: '空中砲火', fit: (s) => 1.1 + (s.still > 3 ? 0.5 : 0) },
      { id: 'stoop', name: '急降下', fit: (s) => 1.0 + (s.far > 4 ? 1.0 : 0) },
      { id: 'flyby', name: '火の翼', fit: (s) => (s.hp <= PHASES[0] ? 1.4 : 0) },
      { id: 'coronation', name: '焔の戴冠', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
  // An emperor behind a cloth (bossEmperor.ts): fists, thunder, and a stance that answers whoever strikes it.
  emperor: {
    id: 'emperor',
    name: '面帛の雷帝',
    hint: '長い布で顔を隠した皇帝。その素顔を見た者はいない。両手を組んで雷をまとったら、決して攻撃しないこと。触れた者には、どこにいても雷が返ってくる。手に光か闇をためて歩いてきたら、逃げる支度を。拳法の途中で顔の布がめくれたら、その一打は命を奪う。',
    hp: 11600,
    scale: 2.42,
    walk: 4.8,
    keep: 8,
    margin: 2,
    body: 1.5,
    agile: true,
    dodges: 1,
    pace: { at: [0.65, 0.33], haste: [1.05, 1.18, 1.32], rest: [1.4, 1.0, 0.65], keep: [9, 8, 7] },
    hitboxes: [
      { f: 0, y0: 0, y1: 1.55, r: 0.36, d: 0.3, head: false },
      { f: 0, y0: 1.55, y1: 2.0, r: 0.18, d: 0.2, head: true },
    ],
    moves: [
      { id: 'spear', name: '槍脚', fit: (s) => 1.4 * band(s.dist, 6, 40) + (s.far > 4 ? 0.8 : 0) },
      { id: 'counter', name: '雷の構え', fit: () => 1.1 },
      { id: 'fist', name: '天地の一拳', fit: (s) => 1.0 + (s.hp <= PHASES[0] ? 0.4 : 0) },
      { id: 'palms', name: '影打ち掌', fit: (s) => 0.1 + 2.6 * band(s.dist, 0, 8, 3) },
      { id: 'gates', name: '八方歩', fit: (s) => 1.1 * band(s.dist, 4, 30) },
      { id: 'blackbolt', name: '黒雷落とし', fit: (s) => 1.1 * band(s.dist, 5, 40) + (s.still > 3 ? 0.6 : 0) },
      { id: 'sleeves', name: '大袖の舞', fit: (s) => 1.2 * band(s.dist, 0, 12) + (s.behind ? 0.5 : 0) },
      { id: 'beads', name: '珠すだれ', fit: (s) => 1.0 * band(s.dist, 6, 60) },
      { id: 'fret', name: '雷文陣', fit: (s) => (s.hp <= PHASES[0] ? 1.4 : 0) + (s.hp <= PHASES[0] && s.still > 3 ? 0.8 : 0) },
      { id: 'mandate', name: '玉座の裁き', fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
    ],
  },
};

/** Any boss's definition: made by hand, or from its number. */
export const bossDef = (id: BossId): BossDef => (isRandomBoss(id) ? bossGenome(id).def : BOSSES[id]);

/** Share of arenas that hold a boss put together at random. */
export const RANDOM_BOSS_SHARE = 0.35;

/** The boss that waits in an arena (always the same one for the same arena). */
export function bossOf(levelId: string): BossId {
  const h = hashString('boss-of:' + levelId);
  if ((h % 1000) / 1000 < RANDOM_BOSS_SHARE) return `rnd${1 + (hashString('boss-rnd:' + levelId) % 999999)}`;
  return BOSS_IDS[hashString('boss-who:' + levelId) % BOSS_IDS.length];
}

/** Key of a boss in the journal and the bestiary, and back. */
export const bossKey = (id: BossId) => 'boss:' + id;
export function bossFromKey(key: string): BossId | null {
  const id = key.startsWith('boss:') ? (key.slice(5) as BossId) : null;
  return id && (isRandomBoss(id) || (BOSS_IDS as BossId[]).includes(id)) ? id : null;
}

/**
 * The next technique: weighted by how well each suits the situation, never
 * the same twice in a row, and seldom the one before that.
 */
export function pickMove(def: BossDef, s: Situation, recent: readonly string[], rng: () => number): MoveDef {
  const w = def.moves.map((m) => {
    const ago = recent.lastIndexOf(m.id) < 0 ? 99 : recent.length - recent.lastIndexOf(m.id);
    return m.fit(s) * (ago === 1 ? 0 : ago === 2 ? 0.35 : ago === 3 ? 0.7 : 1);
  });
  let r = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    r -= w[i];
    if (w[i] > 0 && r <= 0) return def.moves[i];
  }
  return def.moves.find((m) => m.id !== recent[recent.length - 1])!;
}

// ---------------------------------------------------------------------------
// Shapes on the ground
// ---------------------------------------------------------------------------

export interface ZoneShape {
  shape: 'circle' | 'line' | 'fan';
  x: number;
  z: number;
  /** Direction (0 = -Z) of a line or fan. */
  yaw: number;
  /** Radius (circle, fan) or length (line). */
  r: number;
  /** Width of a line (m) or opening of a fan (rad). */
  w: number;
}

/** Is a point inside (with a little of the body's own width)? */
export function inZone(z: ZoneShape, px: number, pz: number, pad = 0.2): boolean {
  const dx = px - z.x;
  const dz = pz - z.z;
  const d = Math.hypot(dx, dz);
  if (z.shape === 'circle') return d < z.r + pad;
  const f = -Math.sin(z.yaw) * dx - Math.cos(z.yaw) * dz;
  const s = Math.cos(z.yaw) * dx - Math.sin(z.yaw) * dz;
  if (z.shape === 'line') return f > -pad && f < z.r + pad && Math.abs(s) < z.w / 2 + pad;
  return d < z.r + pad && Math.abs(Math.atan2(s, f)) < z.w / 2 + pad / Math.max(0.5, d);
}

/** For techniques that reach from the ground to the sky (lightning, pillars of light). */
export const SKY = 40;
/** What clears a blow that keeps to the ground. */
export const LOW = 2.2;

/** A body: its feet, and how tall it is. */
export interface Upright {
  x: number;
  y: number;
  z: number;
  r: number;
  h: number;
}

/** Is a body caught by a strike on this ground that reaches `top` m up? With `dome` it is a blast: a ball of the zone's own radius. */
export function struckBy(z: ZoneShape, m: Upright, top: number, dome = false): boolean {
  if (m.y < LOW && inZone(z, m.x, m.z, 0.2 + m.r)) return true;
  if (dome) return Math.hypot(m.x - z.x, Math.max(0, m.y - 0.8), m.z - z.z) < z.r + 0.2 + m.r;
  return m.y < top && inZone(z, m.x, m.z, 0.2 + m.r);
}

/** Is a body touched by a ball at (x, y, z)? */
export function touches(x: number, y: number, z: number, r: number, m: Upright): boolean {
  return Math.hypot(m.x - x, Math.max(m.y - y, 0, y - m.y - m.h), m.z - z) < r + 0.32 + m.r;
}
