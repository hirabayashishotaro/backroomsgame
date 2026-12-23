/**
 * Bosses put together at random (pure, deterministic from the number in the
 * id `rnd<n>`): a body from parts, its colours, and a set of techniques drawn
 * from a library (bossRandomMoves.ts), each with its own measure. The body is
 * built in bossRandomModel.ts.
 */
import { Rng } from '../core/rng';
import { band, PHASES, type BossDef, type BossHitBox, type MoveDef, type RandomBoss, type Situation } from './bossDefs';

export type BossLower = 'biped' | 'quad' | 'spider' | 'gown' | 'serpent' | 'wheel';
export type BossTorso = 'barrel' | 'ribs' | 'box' | 'orb' | 'tower' | 'bell';
export type BossHead = 'skull' | 'eye' | 'mask' | 'screen' | 'lantern' | 'beak' | 'bloom' | 'helm';
export type BossHand = 'claw' | 'blade' | 'hammer' | 'orb' | 'lash';
export type BossBack = 'none' | 'wings' | 'spikes' | 'halo' | 'banners' | 'crystals';
export type BossPattern = 'flat' | 'stripes' | 'spots' | 'scales' | 'veins' | 'patch' | 'gradient';
export type BossShape = 'orb' | 'shard' | 'needle' | 'cube' | 'ring' | 'star' | 'feather' | 'eye';

export interface BossGenome {
  id: RandomBoss;
  seed: number;
  lower: BossLower;
  torso: BossTorso;
  head: BossHead;
  heads: 1 | 2 | 3;
  horns: 0 | 1 | 2 | 3;
  arms: 0 | 2 | 4;
  hand: BossHand;
  back: BossBack;
  pattern: BossPattern;
  /** Skin, second colour of the pattern, trim, light; and the attacks' two colours. */
  color: number;
  second: number;
  accent: number;
  glow: number;
  fx: number;
  fx2: number;
  /** What it throws. */
  shape: BossShape;
  /** Its body before scaling (m). */
  hipY: number;
  shoulderY: number;
  topY: number;
  half: number;
  note: 'bell' | 'flute' | 'toy' | 'whale';
  /** Root of its little tune (Hz). */
  root: number;
  def: BossDef;
}

/** Every technique of the library: its names, when it suits, and its kind. */
type Kind = 'ranged' | 'ground' | 'melee' | 'mobile' | 'special' | 'late' | 'last';
interface Tech {
  kind: Kind;
  names: string[];
  fit: (s: Situation) => number;
}
const still = (s: Situation, v: number) => (s.still > 3 ? v : 0);
const far = (s: Situation, v: number) => (s.far > 5 ? v : 0);
export const TECHS: Record<string, Tech> = {
  volley: { kind: 'ranged', names: ['連ね撃ち', '追い撃ち'], fit: (s) => 1.3 * band(s.dist, 7, 40) },
  fan: { kind: 'ranged', names: ['扇撃ち', '広げ撃ち'], fit: (s) => 1.2 * band(s.dist, 6, 36) },
  spiral: { kind: 'ranged', names: ['渦巻き', 'らせん撃ち'], fit: (s) => band(s.dist, 5, 40) },
  bloom: { kind: 'ranged', names: ['花開き', '輪の撃ち出し'], fit: (s) => band(s.dist, 4, 40) },
  rain: { kind: 'ground', names: ['の雨', 'の夕立'], fit: (s) => 0.9 + still(s, 1.4) },
  spikes: { kind: 'ground', names: ['走る棘', '地を裂く棘'], fit: (s) => 1.1 * band(s.dist, 5, 40) + still(s, 0.6) },
  tiles: { kind: 'ground', names: ['市松割り', '床返し'], fit: (s) => 0.9 + still(s, 1) },
  lanes: { kind: 'ground', names: ['光の筋', '縞の裁き'], fit: (s) => 1.1 * band(s.dist, 6, 60) },
  sweep: { kind: 'melee', names: ['大薙ぎ', 'なぎ払い'], fit: (s) => 2.4 * band(s.dist, 0, 9.5, 2) },
  slam: { kind: 'melee', names: ['叩きつけ', '地響き'], fit: (s) => 2.3 * band(s.dist, 0, 9.5, 2) },
  spin: { kind: 'melee', names: ['大回転', 'つむじ'], fit: (s) => 2.3 * band(s.dist, 0, 9, 2) + (s.behind && s.dist < 12 ? 1 : 0) },
  charge: { kind: 'mobile', names: ['突進', '体当たり'], fit: (s) => 1.4 * band(s.dist, 8, 60) },
  leap: { kind: 'mobile', names: ['飛びかかり', '大跳躍'], fit: (s) => 1.1 * band(s.dist, 5, 40) + far(s, 0.8) },
  blink: { kind: 'mobile', names: ['かき消え', '影渡り'], fit: (s) => 0.6 + (s.behind ? 1 : 0) + far(s, 1.2) },
  beam: { kind: 'special', names: ['なぎ払う光', '回る光'], fit: (s) => 1.2 * band(s.dist, 8, 60) },
  vortex: { kind: 'special', names: ['引き寄せ', '大渦'], fit: (s) => 0.6 + (s.edge < 7 ? 0.9 : 0) + far(s, 0.9) },
  pulses: { kind: 'special', names: ['波紋', '脈打つ輪'], fit: (s) => 1.2 * band(s.dist, 0, 20) },
  lob: { kind: 'special', names: ['大玉', '落ちる太陽'], fit: (s) => 1.1 * band(s.dist, 7, 60) + still(s, 0.8) },
  frenzy: { kind: 'special', names: ['昂ぶり', '目覚め'], fit: (s) => (s.boosted ? 0 : 0.8 + (s.hp <= PHASES[0] ? 0.4 : 0)) },
  seekers: { kind: 'late', names: ['追いすがる群れ', '付きまとい'], fit: (s) => (s.hp <= PHASES[0] ? 1.5 : 0) },
  wall: { kind: 'late', names: ['迫る壁', '押し寄せ'], fit: (s) => (s.hp <= PHASES[0] ? 1.4 : 0) },
  star: { kind: 'last', names: ['八方の裁き', '砕ける十字'], fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
  storm: { kind: 'last', names: ['嵐', '終わりの騒ぎ'], fit: (s) => (s.hp <= PHASES[1] ? 1.9 : 0) },
};
/** Those whose name begins with what it throws (…の連ね撃ち). */
const THROWN = new Set(['volley', 'fan', 'spiral', 'bloom', 'rain', 'seekers', 'storm']);

const SHAPE_WORD: Record<BossShape, string> = { orb: '光玉', shard: '破片', needle: '針', cube: '石塊', ring: '輪', star: '星', feather: '羽根', eye: '目玉' };
const HEAD_WORD: Record<BossHead, string[]> = {
  skull: ['髑髏', 'されこうべ'],
  eye: ['一つ目', '大目玉'],
  mask: ['仮面', '面なし'],
  screen: ['砂嵐の顔', '映らない顔'],
  lantern: ['灯籠', '提灯首'],
  beak: ['嘴', '鳥面'],
  bloom: ['花首', '開いた花'],
  helm: ['兜', '空の兜'],
};
const LOWER_WORD: Record<BossLower, string> = { biped: '巨人', quad: '四つ足', spider: '多脚', gown: '裾を引く者', serpent: '大蛇', wheel: '車輪' };
const BACK_WORD: Record<BossBack, string> = { none: '', wings: '翼ある', spikes: '棘を負う', halo: '光背の', banners: '旗を負う', crystals: '結晶の' };
const ADJ = ['眠らない', '名を失くした', '錆びついた', '歌わない', '数えられない', '置き去りの', '底なしの', '遅れてきた', '誰も呼ばない', '夜明けを知らない', '捨てられた', '笑わない'];

function hsl(h: number, s: number, l: number): number {
  const f = (n: number) => {
    const k = (n + h * 12) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return (Math.round(f(0) * 255) << 16) | (Math.round(f(8) * 255) << 8) | Math.round(f(4) * 255);
}

const HIP: Record<BossLower, number> = { biped: 2.1, quad: 1.7, spider: 1.6, gown: 1.9, serpent: 1.3, wheel: 2.0 };
const TALL: Record<BossTorso, number> = { barrel: 1.7, ribs: 1.8, box: 1.6, orb: 1.7, tower: 2.4, bell: 1.8 };
const HALF: Record<BossTorso, number> = { barrel: 0.95, ribs: 0.75, box: 0.95, orb: 1.0, tower: 0.62, bell: 0.95 };
const HEAD_H = 1.15;

const cache = new Map<string, BossGenome>();

export function bossGenome(id: RandomBoss): BossGenome {
  const hit = cache.get(id);
  if (hit) return hit;
  const seed = Number(id.slice(3)) >>> 0;
  const r = new Rng(seed ^ 0x3b05517);
  const lower = r.pick<BossLower>(['biped', 'biped', 'quad', 'spider', 'gown', 'serpent', 'wheel']);
  const torso = r.pick<BossTorso>(['barrel', 'ribs', 'box', 'orb', 'tower', 'bell']);
  const head = r.pick<BossHead>(['skull', 'eye', 'mask', 'screen', 'lantern', 'beak', 'bloom', 'helm']);
  const heads = r.chance(0.7) ? 1 : r.chance(0.6) ? 3 : 2;
  const arms = r.pick<0 | 2 | 4>([2, 2, 2, 4, 4, 0]);
  const hand = r.pick<BossHand>(['claw', 'blade', 'hammer', 'orb', 'lash']);
  const back = r.pick<BossBack>(['none', 'wings', 'spikes', 'halo', 'banners', 'crystals']);
  const horns = r.pick<0 | 1 | 2 | 3>([0, 1, 2, 2, 3]);
  const pattern = r.pick<BossPattern>(['flat', 'stripes', 'spots', 'scales', 'veins', 'patch', 'gradient']);
  const shape = r.pick<BossShape>(['orb', 'shard', 'needle', 'cube', 'ring', 'star', 'feather', 'eye']);
  const hue = r.float();
  const sat = r.chance(0.25) ? 0.06 + r.float() * 0.12 : 0.35 + r.float() * 0.45;
  const lig = r.chance(0.25) ? 0.16 + r.float() * 0.08 : r.chance(0.25) ? 0.74 + r.float() * 0.12 : 0.34 + r.float() * 0.24;
  const color = hsl(hue, sat, lig);
  const second = hsl((hue + 0.04 + r.float() * 0.12) % 1, sat * 0.9, lig > 0.5 ? lig - 0.3 : lig + 0.24);
  const accent = hsl((hue + 0.35 + r.float() * 0.3) % 1, 0.5 + r.float() * 0.4, 0.45 + r.float() * 0.2);
  const gh = r.float();
  const glow = hsl(gh, 0.95, 0.66);
  const fx = hsl(gh, 0.85, 0.58);
  const fx2 = hsl((gh + 0.12 + r.float() * 0.3) % 1, 0.8, 0.7);
  // Its body.
  const k = 0.9 + r.float() * 0.2;
  const hipY = HIP[lower] * k;
  const shoulderY = hipY + TALL[torso] * (0.92 + r.float() * 0.2);
  const topY = shoulderY + HEAD_H;
  const half = HALF[torso] * (0.9 + r.float() * 0.2);
  // From about 6 to 9.5 m tall.
  const scale = (6 + Math.pow(r.float(), 1.3) * 3.5) / topY;
  const long = lower === 'quad' || lower === 'spider' || lower === 'serpent';
  const hitboxes: BossHitBox[] = [
    { f: long ? 0.3 : 0, y0: 0, y1: hipY, r: lower === 'biped' ? 0.6 : 0.95, d: long ? 1.3 : lower === 'biped' ? 0.5 : 0.9, head: false },
    { f: 0, y0: hipY, y1: shoulderY, r: half, d: half * 0.85, head: false },
    { f: -0.1, y0: shoulderY, y1: topY, r: heads === 1 ? 0.5 : 1.0, d: 0.55, head: true },
  ];
  // Its techniques: some of every kind, and two kept for later.
  const draw = (kind: Kind, n: number, not: string[] = []) => {
    const pool = Object.keys(TECHS).filter((t) => TECHS[t].kind === kind && !not.includes(t));
    const out: string[] = [];
    while (out.length < n && pool.length) out.push(pool.splice(r.int(0, pool.length - 1), 1)[0]);
    return out;
  };
  const ids = [...draw('ranged', r.int(1, 2)), ...draw('ground', r.int(1, 2)), ...draw('melee', r.int(1, 2)), ...draw('mobile', r.int(1, 2)), ...draw('special', r.int(1, 2)), ...draw('late', 1), ...draw('last', 1)];
  while (ids.length < 7) ids.push(...draw(r.pick<Kind>(['ranged', 'ground', 'special']), 1, ids));
  // Never more than ten, and always one of every kind.
  while (ids.length > 10) {
    const spare = ids.filter((t) => ids.filter((q) => TECHS[q].kind === TECHS[t].kind).length > 1);
    ids.splice(ids.indexOf(r.pick(spare)), 1);
  }
  const moves: MoveDef[] = ids.map((t) => {
    const w = 0.8 + r.float() * 0.5;
    const name = r.pick(TECHS[t].names);
    return { id: t, name: THROWN.has(t) ? SHAPE_WORD[shape] + (name.startsWith('の') ? '' : 'の') + name : name, fit: (s) => TECHS[t].fit(s) * w };
  });
  const big = scale * topY;
  const what = r.chance(0.55) ? r.pick(HEAD_WORD[head]) : LOWER_WORD[lower];
  const name = r.pick(ADJ) + (r.chance(0.45) ? BACK_WORD[back] : heads === 3 ? '三つ首の' : heads === 2 ? '双つ首の' : '') + what;
  const def: BossDef = {
    id,
    name,
    hint: `どの記録とも合わない、寄せ集めの大きな体(約${Math.round(big)}m)。${SHAPE_WORD[shape]}を操り、「${moves[0].name}」や「${moves.find((m) => TECHS[m.id].kind === 'melee')!.name}」を使う。床の印を見て動くこと。傷つくほど、技が増える。`,
    hp: Math.round((11500 + r.float() * 3000 + (big - 6) * 500) / 100) * 100,
    scale,
    walk: (lower === 'wheel' || lower === 'spider' ? 4.6 : 3.4) * (0.85 + r.float() * 0.35),
    keep: 8 + r.float() * 5,
    margin: Math.min(5.5, 2.6 * scale),
    body: Math.max(1.6, 1.25 * scale),
    hitboxes,
    moves,
  };
  const g: BossGenome = { id, seed, lower, torso, head, heads, horns, arms, hand, back, pattern, color, second, accent, glow, fx, fx2, shape, hipY, shoulderY, topY, half, note: r.pick(['bell', 'flute', 'toy', 'whale'] as const), root: 165 * Math.pow(2, r.int(0, 11) / 12), def };
  cache.set(id, g);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return g;
}
