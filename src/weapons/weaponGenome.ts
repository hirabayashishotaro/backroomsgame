/**
 * Random weapons (pure, deterministic): everything about `gun:<n>` follows
 * from its number - the family it belongs to, an element, up to three
 * peculiarities, how rare it is, its numbers, its name and its looks.
 *
 * The damage is worked out backwards from what a weapon should do per second
 * including reloading, so odd combinations stay useful without running away.
 */
import { hashInts, Rng } from '../core/rng';
import type { AmmoType, GunId, WeaponDef } from './weaponDefs';

/** One piece of a model: x right, y up, -z forward (m). `glow` = lit by itself. */
export interface Part {
  s: 'box' | 'cyl' | 'cone' | 'ball' | 'ring';
  /** box: w,h,d; cyl/cone: radius, length (along z); ball: radius; ring: radius, thickness (faces forward). */
  a: number[];
  p: [number, number, number];
  /** Rotation about x, y, z. */
  r?: [number, number, number];
  c: number;
  glow?: boolean;
}

export type Hold = 'gun' | 'long' | 'tube' | 'staff' | 'blade' | 'disc';
export type FamilyId = keyof typeof FAMILIES;
export type Element = 'none' | 'fire' | 'ice' | 'bolt' | 'venom' | 'dark';
export type Quirk = 'pierce' | 'bounce' | 'home' | 'split' | 'quick' | 'big' | 'heavy' | 'swift' | 'far' | 'twin' | 'push' | 'eager';
export type Rarity = 0 | 1 | 2 | 3;

export interface WeaponGenome {
  id: GunId;
  seed: number;
  family: FamilyId;
  element: Element;
  quirks: Quirk[];
  rarity: Rarity;
  def: WeaponDef;
  desc: string;
  hold: Hold;
  parts: Part[];
  muzzle: [number, number, number];
}

interface Family {
  names: string[];
  /** How often it turns up. */
  w: number;
  hold: Hold;
  what: string;
  ammo?: AmmoType;
  /** Damage per second it should reach against one target, reloads included (x the common budget). */
  k: number;
  quirks: Quirk[];
  base: Omit<WeaponDef, 'id' | 'name' | 'damage' | 'ammo'>;
}

const gun = (o: Partial<WeaponDef>): Family['base'] => ({ kind: 'hitscan', mag: 12, interval: 0.2, reloadTime: 1.6, hipSpread: 0.015, adsSpread: 0.001, adsZoom: 0.75, headMultiplier: 2, range: 200, ...o });
const blade = (o: Partial<WeaponDef>): Family['base'] => ({ kind: 'melee', mag: 0, interval: 0.6, reloadTime: 0, hipSpread: 0, adsSpread: 0, adsZoom: 1, headMultiplier: 1.5, range: 2.4, reach: 2.4, ...o });

const FIREARM: Quirk[] = ['pierce', 'quick', 'big', 'heavy', 'swift', 'far', 'twin', 'push'];
const FLYING: Quirk[] = ['pierce', 'bounce', 'home', 'split', 'quick', 'big', 'heavy', 'swift', 'twin', 'push'];

export const FAMILIES = {
  handgun: { names: ['拳銃', '短銃', '護身銃'], w: 7, hold: 'gun', what: '軽くて素直な銃', ammo: 'pistol', k: 0.95, quirks: FIREARM, base: gun({ mag: 14, interval: 0.15, reloadTime: 1.3, falloff: { near: 14, far: 60, minFactor: 0.45 }, sound: { kind: 'light', pitch: 1 } }) },
  machine_pistol: { names: ['機関拳銃', '小型連射銃'], w: 7, hold: 'gun', what: '押しっぱなしで撃ち続ける小さな銃', ammo: 'pistol', k: 1, quirks: FIREARM, base: gun({ auto: true, mag: 30, interval: 0.075, reloadTime: 1.7, hipSpread: 0.03, adsSpread: 0.01, falloff: { near: 9, far: 40, minFactor: 0.35 }, sound: { kind: 'light', pitch: 1.15 } }) },
  carbine: { names: ['三点銃', '小銃', '騎兵銃'], w: 7, hold: 'long', what: '引き金ひとつで3発続けて出る銃', ammo: 'pistol', k: 1.1, quirks: FIREARM, base: gun({ mag: 24, interval: 0.42, burst: { n: 3, gap: 0.06 }, reloadTime: 1.9, hipSpread: 0.02, adsSpread: 0.002, adsZoom: 0.6, falloff: { near: 25, far: 90, minFactor: 0.5 }, sound: { kind: 'light', pitch: 0.85 } }) },
  machine_gun: { names: ['機関銃', '掃射銃', '回転銃'], w: 5, hold: 'long', what: '弾の続くかぎり撃ちまくる重い銃', ammo: 'pistol', k: 1.15, quirks: FIREARM, base: gun({ auto: true, mag: 80, interval: 0.09, reloadTime: 3.6, hipSpread: 0.035, adsSpread: 0.014, falloff: { near: 18, far: 80, minFactor: 0.45 }, sound: { kind: 'light', pitch: 0.7 } }) },
  sniper: { names: ['狙撃銃', '長距離銃', '猟銃'], w: 5, hold: 'long', what: '遠くまで届き、体を突き抜ける一撃', ammo: 'magnum', k: 1, quirks: ['quick', 'big', 'heavy', 'swift', 'push'], base: gun({ mag: 5, interval: 1.1, reloadTime: 2.6, hipSpread: 0.05, adsSpread: 0, adsZoom: 0.28, headMultiplier: 3, pierce: 3, range: 400, kick: 0.05, sound: { kind: 'heavy', pitch: 0.85 } }) },
  hand_cannon: { names: ['大口径銃', '回転拳銃', '手持ち砲'], w: 6, hold: 'gun', what: '重い弾を飛ばす。偏差撃ちが必要', ammo: 'magnum', k: 1.05, quirks: FLYING, base: gun({ kind: 'projectile', mag: 6, interval: 0.5, reloadTime: 2.2, speed: 150, kick: 0.055, fx: { color: 0, second: 0, shape: 'tracer' }, range: 300, sound: { kind: 'heavy', pitch: 1 } }) },
  scatter: { names: ['散弾銃', '霰弾銃', 'ばらまき銃'], w: 7, hold: 'long', what: '散弾を一度に撒く。近いほど強い', ammo: 'shotgun', k: 1.55, quirks: ['pierce', 'quick', 'big', 'heavy', 'swift', 'far', 'push'], base: gun({ mag: 6, pellets: 9, interval: 0.75, reloadTime: 2.3, hipSpread: 0.075, adsSpread: 0.05, adsZoom: 0.85, headMultiplier: 1.5, falloff: { near: 6, far: 26, minFactor: 0.15 }, range: 60, sound: { kind: 'heavy', pitch: 1.1 } }) },
  sawn_off: { names: ['短散弾銃', '二連銃'], w: 5, hold: 'gun', what: '2発だけの短い散弾銃。目の前なら無類', ammo: 'shotgun', k: 1.7, quirks: ['quick', 'heavy', 'swift', 'push', 'big'], base: gun({ mag: 2, pellets: 14, interval: 0.28, reloadTime: 1.6, hipSpread: 0.12, adsSpread: 0.1, adsZoom: 0.9, headMultiplier: 1.3, falloff: { near: 4, far: 16, minFactor: 0.1 }, range: 40, push: 6, sound: { kind: 'heavy', pitch: 0.9 } }) },
  crossbow: { names: ['弩', '機械弓', '石弓'], w: 6, hold: 'long', what: '矢を放つ。体を貫いて飛ぶ', ammo: 'magnum', k: 1.1, quirks: FLYING, base: gun({ kind: 'projectile', mag: 1, interval: 0.3, reloadTime: 0.95, speed: 85, gravity: 3, pierce: 2, size: 0.1, adsZoom: 0.55, headMultiplier: 2.5, fx: { color: 0, second: 0, shape: 'arrow' }, sound: { kind: 'throw', pitch: 0.8 } }) },
  nailer: { names: ['釘打ち機', '鋲打ち銃', '針銃'], w: 6, hold: 'gun', what: '釘を雨のように打ち出す', ammo: 'pistol', k: 1.1, quirks: FLYING, base: gun({ kind: 'projectile', auto: true, mag: 45, interval: 0.09, reloadTime: 2, speed: 70, gravity: 1.5, hipSpread: 0.028, adsSpread: 0.012, size: 0.07, headMultiplier: 1.6, range: 120, fx: { color: 0, second: 0, shape: 'nail' }, sound: { kind: 'throw', pitch: 1.2 } }) },
  ricochet: { names: ['跳弾銃', '跳ね玉銃'], w: 5, hold: 'gun', what: '壁で何度も跳ね返る玉を撃つ', ammo: 'pistol', k: 1.05, quirks: ['pierce', 'home', 'split', 'quick', 'big', 'heavy', 'twin'], base: gun({ kind: 'projectile', mag: 16, interval: 0.2, reloadTime: 1.6, speed: 48, bounce: 5, size: 0.14, headMultiplier: 1.5, range: 140, fx: { color: 0, second: 0, shape: 'orb' }, sound: { kind: 'light', pitch: 1.2 } }) },
  swarm: { names: ['追尾銃', '羽虫銃', '群れ撃ち銃'], w: 5, hold: 'long', what: '獲物を追って曲がる弾を撃つ', k: 0.85, quirks: ['pierce', 'split', 'quick', 'big', 'heavy', 'twin'], base: gun({ kind: 'projectile', auto: true, charge: true, mag: 18, interval: 0.16, reloadTime: 2.4, speed: 26, home: 3.6, size: 0.16, hipSpread: 0.09, adsSpread: 0.04, headMultiplier: 1.2, range: 70, fx: { color: 0, second: 0, shape: 'orb' }, sound: { kind: 'zap', pitch: 0.8 } }) },
  grenade: { names: ['擲弾銃', '投弾筒', '壺撃ち'], w: 5, hold: 'tube', what: '弧を描いて跳ね、爆発する弾', ammo: 'rocket', k: 0.8, quirks: ['bounce', 'split', 'quick', 'big', 'heavy', 'swift', 'twin'], base: gun({ kind: 'projectile', mag: 4, interval: 0.6, reloadTime: 2.4, speed: 26, gravity: 12, bounce: 1, size: 0.12, headMultiplier: 1, range: 120, explosive: { radius: 3.8, knock: 12, selfKnock: 8 }, fx: { color: 0, second: 0, shape: 'grenade' }, sound: { kind: 'rocket', pitch: 1.2 } }) },
  rocket: { names: ['噴進砲', '火矢筒', '肩撃ち砲'], w: 3, hold: 'tube', what: '爆発する噴進弾。自分も吹き飛ぶ', ammo: 'rocket', k: 0.9, quirks: ['home', 'split', 'quick', 'big', 'heavy', 'swift', 'twin'], base: gun({ kind: 'projectile', mag: 2, interval: 0.8, reloadTime: 2, speed: 34, size: 0.1, headMultiplier: 1, range: 200, explosive: { radius: 4.6, knock: 18, selfKnock: 17 }, fx: { color: 0, second: 0, shape: 'rocket' }, sound: { kind: 'rocket', pitch: 1 } }) },
  gravity: { names: ['引力銃', '渦の砲', '吸い込み砲'], w: 4, hold: 'tube', what: '当たった所へまわりの敵を引き寄せる玉', k: 0.62, quirks: ['home', 'bounce', 'big', 'heavy', 'quick', 'swift'], base: gun({ kind: 'projectile', charge: true, mag: 3, interval: 0.9, reloadTime: 3, speed: 22, size: 0.3, headMultiplier: 1, range: 90, explosive: { radius: 7, knock: -15, selfKnock: 0 }, fx: { color: 0, second: 0, shape: 'orb' }, sound: { kind: 'rocket', pitch: 0.6 } }) },
  arc: { names: ['放電銃', '雷撃銃', '電弧銃'], w: 5, hold: 'long', what: '近くの敵へ次々と飛び移る電撃', k: 0.8, quirks: ['quick', 'big', 'heavy', 'swift', 'far'], base: gun({ auto: true, charge: true, mag: 20, interval: 0.24, reloadTime: 2, hipSpread: 0.01, headMultiplier: 1.2, range: 28, chain: { n: 3, range: 8, share: 0.6 }, fx: { color: 0, second: 0, shape: 'bolt' }, sound: { kind: 'zap', pitch: 0.7 } }) },
  ray: { names: ['光線銃', '照射器', '灯火銃'], w: 4, hold: 'long', what: '燃料で光線を照らし続ける。燃料はひとりでに戻る', k: 1, quirks: ['swift', 'big', 'far'], base: gun({ kind: 'beam', mag: 0, interval: 0, reloadTime: 0, hipSpread: 0, adsSpread: 0, adsZoom: 1, headMultiplier: 1.4, range: 45, beam: { fuel: 3.4, recharge: 4, delay: 0.5 }, fx: { color: 0, second: 0, shape: 'bolt' } }) },
  sprayer: { names: ['噴射器', '放射器', '霧吹き砲'], w: 5, hold: 'tube', what: '短い距離に浴びせかけ、群れごと包む', k: 1.05, quirks: ['quick', 'big', 'heavy', 'far', 'push'], base: gun({ kind: 'projectile', auto: true, charge: true, mag: 60, interval: 0.06, reloadTime: 3.2, speed: 17, size: 0.45, pierce: 4, hipSpread: 0.09, adsSpread: 0.06, adsZoom: 0.95, headMultiplier: 1, range: 11, fx: { color: 0, second: 0, shape: 'flame' }, sound: { kind: 'flame', pitch: 1 } }) },
  disc: { names: ['円刃', '戻り輪', '飛び鋸'], w: 5, hold: 'disc', what: '投げると敵を切り抜けて手元へ戻る', k: 0.6, quirks: ['bounce', 'home', 'big', 'heavy', 'swift', 'far', 'twin'], base: gun({ kind: 'projectile', charge: true, mag: 2, interval: 0.35, reloadTime: 1.2, speed: 30, pierce: 99, returns: true, size: 0.4, hipSpread: 0.004, adsZoom: 0.85, headMultiplier: 1.5, range: 20, fx: { color: 0, second: 0, shape: 'disc' }, sound: { kind: 'throw', pitch: 1 } }) },
  wand: { names: ['杖', '呪い杖', '祈り杖'], w: 5, hold: 'staff', what: '弾の要らない魔法の玉', k: 0.8, quirks: FLYING, base: gun({ kind: 'projectile', auto: true, charge: true, mag: 12, interval: 0.32, reloadTime: 1.8, speed: 42, size: 0.2, hipSpread: 0.006, adsZoom: 0.9, headMultiplier: 1.5, range: 90, fx: { color: 0, second: 0, shape: 'orb' }, sound: { kind: 'zap', pitch: 0.9 } }) },
  sword: { names: ['剣', '太刀', '曲刀'], w: 6, hold: 'blade', what: '目の前をまとめて斬る', k: 0.95, quirks: ['quick', 'heavy', 'far', 'push', 'eager'], base: blade({ interval: 0.5, reach: 2.6, sweep: 1.9 }) },
  hammer: { names: ['大槌', '鉄塊', '戦槌'], w: 4, hold: 'blade', what: '遅いが重く、敵を吹き飛ばす', k: 1.15, quirks: ['quick', 'heavy', 'far', 'eager'], base: blade({ interval: 1.05, reach: 2.7, sweep: 1.5, push: 16, headMultiplier: 1.3 }) },
  spear: { names: ['槍', '長柄', '銛'], w: 4, hold: 'blade', what: '遠くまで突き、体を貫く', k: 1.05, quirks: ['quick', 'heavy', 'far', 'push', 'eager'], base: blade({ interval: 0.55, reach: 4.2, sweep: 0.45, headMultiplier: 2 }) },
  scythe: { names: ['大鎌', '草刈り鎌', '首刈り'], w: 4, hold: 'blade', what: '広く刈り取り、体力を少し奪う', k: 0.95, quirks: ['quick', 'heavy', 'far', 'eager'], base: blade({ interval: 0.8, reach: 3, sweep: 2.8, leech: 0.015 }) },
} satisfies Record<string, Family>;

export const FAMILY_IDS = Object.keys(FAMILIES) as FamilyId[];

export const ELEMENTS: Record<Element, { prefix: string[]; hue: [number, number]; w: number; k: number; what: string }> = {
  none: { prefix: [''], hue: [0, 1], w: 42, k: 1, what: '' },
  fire: { prefix: ['燃える', '熾火の', '焼けつく'], hue: [0.02, 0.09], w: 14, k: 0.9, what: '当てた相手を燃やし続ける' },
  ice: { prefix: ['凍てつく', '霜の', '冬の'], hue: [0.5, 0.58], w: 14, k: 0.88, what: '当てた相手の動きを鈍らせる' },
  bolt: { prefix: ['痺れる', '稲妻の', '帯電した'], hue: [0.14, 0.19], w: 12, k: 0.85, what: '近くの敵にも飛び移る' },
  venom: { prefix: ['蝕む', '毒の', '腐った'], hue: [0.25, 0.36], w: 10, k: 0.85, what: '長く続く毒を残す' },
  dark: { prefix: ['渇いた', '影の', '飢えた'], hue: [0.74, 0.84], w: 8, k: 0.92, what: '与えた傷から体力を奪う' },
};

export const QUIRKS: Record<Quirk, { prefix: string; what: string }> = {
  pierce: { prefix: '貫く', what: '敵を貫く' },
  bounce: { prefix: '跳ねる', what: '壁で跳ね返る' },
  home: { prefix: '追いすがる', what: '敵を追って曲がる' },
  split: { prefix: '弾ける', what: '当たると飛び散る' },
  quick: { prefix: 'せっかちな', what: '連射が速い' },
  big: { prefix: '大食いの', what: '一度にたくさん撃てる' },
  heavy: { prefix: '重い', what: '一撃が重いが遅い' },
  swift: { prefix: '手早い', what: '次の準備が早い' },
  far: { prefix: '長い', what: '遠くまで届く' },
  twin: { prefix: '双子の', what: '2発ずつ出る' },
  push: { prefix: '突き飛ばす', what: '敵を押し返す' },
  eager: { prefix: '風を斬る', what: '振ると斬撃が飛ぶ' },
};

export const RARITIES = [
  { name: '並', k: 1, w: 50, quirks: [0, 1] },
  { name: '良', k: 1.18, w: 30, quirks: [1, 1] },
  { name: '希', k: 1.4, w: 15, quirks: [1, 2] },
  { name: '極', k: 1.7, w: 5, quirks: [2, 3] },
] as const;

/** Damage per second (reloads included) an ordinary weapon reaches against one target. */
export const BUDGET = 125;

/** Rounds spent and time taken by one magazine; what one pull of the trigger costs. */
export function perSecond(d: WeaponDef): number {
  if (d.kind === 'beam') return (d.damage * d.beam!.fuel) / (d.beam!.fuel + d.beam!.delay + d.beam!.recharge * 0.6);
  const n = d.burst?.n ?? 1;
  const shot = d.damage * (d.pellets ?? 1);
  if (!d.mag) return shot / d.interval;
  const pulls = Math.ceil(d.mag / n);
  return (shot * d.mag) / (Math.max(0, pulls - 1) * d.interval + (n - 1) * (d.burst?.gap ?? 0) + Math.max(d.interval, d.reloadTime));
}

const weighted = <T,>(r: Rng, list: T[], w: (t: T) => number): T => {
  let x = r.float() * list.reduce((s, t) => s + w(t), 0);
  for (const t of list) if ((x -= w(t)) < 0) return t;
  return list[list.length - 1];
};

export function hsl(h: number, s: number, l: number): number {
  const f = (n: number) => {
    const k = (n + (h - Math.floor(h)) * 12) % 12;
    return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return (f(0) << 16) | (f(8) << 8) | f(4);
}

const cache = new Map<string, WeaponGenome>();

export function weaponGenome(id: GunId): WeaponGenome {
  const hit = cache.get(id);
  if (hit) return hit;
  const seed = hashInts(Number(id.slice(4)) | 0, 0x6e47);
  const r = new Rng(seed);
  const family = weighted(r, FAMILY_IDS, (f) => FAMILIES[f].w);
  const F: Family = FAMILIES[family];
  const element = weighted(r, Object.keys(ELEMENTS) as Element[], (e) => (family === 'sprayer' && e === 'none' ? 0 : ELEMENTS[e].w));
  const rarity = weighted(r, [0, 1, 2, 3] as Rarity[], (q) => RARITIES[q].w);
  const R = RARITIES[rarity];
  const E = ELEMENTS[element];
  const quirks: Quirk[] = [];
  const pool = [...F.quirks];
  for (let n = r.int(R.quirks[0], R.quirks[1]); n > 0; n--) quirks.push(pool.splice(r.int(0, pool.length - 1), 1)[0]);

  // --- numbers ---
  const v = (a: number) => 1 + (r.float() * 2 - 1) * a;
  const b = F.base;
  const def: WeaponDef = { ...b, id, name: '', damage: 0 };
  if (F.ammo && !b.charge) def.ammo = F.ammo;
  def.interval = b.interval * v(0.22);
  def.reloadTime = b.reloadTime * v(0.18);
  if (b.mag > 2) def.mag = Math.max(2, Math.round(b.mag * v(0.3)));
  if (b.speed) def.speed = b.speed * v(0.15);
  if (b.pellets) def.pellets = Math.round(b.pellets * v(0.25));
  if (b.burst) def.burst = { n: r.int(2, 4), gap: b.burst.gap };
  if (b.reach) def.reach = b.reach * v(0.12);
  if (b.beam) def.beam = { ...b.beam, fuel: b.beam.fuel * v(0.25) };
  if (b.explosive) def.explosive = { ...b.explosive, radius: b.explosive.radius * v(0.12) };
  let k = F.k * R.k * E.k * v(0.06);
  for (const q of quirks) {
    if (q === 'pierce') (def.pierce = (def.pierce ?? 0) + 3), (k *= 0.95);
    if (q === 'bounce') (def.bounce = (def.bounce ?? 0) + 3), (k *= 0.97);
    if (q === 'home') (def.home = 2.6), (k *= 0.88);
    if (q === 'split') (def.split = r.int(4, 6)), (k *= 0.72);
    if (q === 'quick') {
      def.interval *= 0.72;
      k *= 1.05;
    }
    if (q === 'big') {
      def.mag = Math.round(def.mag * 1.7);
      if (def.beam) def.beam.fuel *= 1.5;
      k *= 1.05;
    }
    if (q === 'heavy') {
      def.interval *= 1.35;
      k *= 1.16;
    }
    if (q === 'swift') {
      def.reloadTime *= 0.6;
      if (def.beam) def.beam.recharge *= 0.6;
      if (def.speed) def.speed *= 1.25;
      k *= 1.04;
    }
    if (q === 'far') {
      def.range *= 1.45;
      if (def.reach) def.reach *= 1.35;
      if (def.falloff) def.falloff = { ...def.falloff, near: def.falloff.near * 1.7, far: def.falloff.far * 1.6 };
      if (def.chain) def.chain = { ...def.chain, range: def.chain.range * 1.4 };
    }
    if (q === 'twin') {
      def.pellets = (def.pellets ?? 1) * 2;
      def.hipSpread += 0.012;
      if (def.kind === 'projectile') def.adsSpread += 0.012;
    }
    if (q === 'push') (def.push = (def.push ?? 0) + 9), (k *= 0.98);
    if (q === 'eager') (def.slash = { share: 0.6, range: 16 }), (k *= 0.92);
  }
  if (def.range && def.kind === 'melee') def.range = def.reach!;
  if (element === 'fire') def.burn = { share: 0.45, time: 2.5 };
  if (element === 'venom') def.burn = { share: 0.7, time: 6 };
  if (element === 'ice') def.chill = 1.8;
  if (element === 'bolt') def.chain = def.chain ? { ...def.chain, n: def.chain.n + 2 } : { n: 2, range: 6, share: 0.4 };
  if (element === 'dark') def.leech = (def.leech ?? 0) + 0.015;
  if (F.ammo === 'rocket') def.bundle = def.mag;

  // --- damage: backwards from what it should do per second ---
  def.damage = 1;
  const dmg = (BUDGET * k) / (perSecond(def) * (1 + (def.burn?.share ?? 0)));
  def.damage = dmg >= 10 ? Math.round(dmg) : Math.round(dmg * 10) / 10;

  // --- colours ---
  const hue = E.hue[0] + r.float() * (E.hue[1] - E.hue[0]);
  const light = hsl(hue, 0.95, 0.62);
  const second = hsl(hue + r.pick([0.08, -0.08, 0.5]), 0.85, 0.72);
  if (def.fx) def.fx = { ...def.fx, color: light, second };
  else if (element !== 'none' || def.slash) def.fx = { color: light, second, shape: 'tracer' };
  if (def.sound) def.sound = { ...def.sound, pitch: def.sound.pitch * v(0.14) };

  // --- name and note ---
  const first = E.prefix.length > 1 ? r.pick(E.prefix) : '';
  const noun = r.pick(F.names);
  def.name = `${first}${quirks.length && (first.length < 5 || rarity > 1) ? QUIRKS[quirks[0]].prefix : ''}${noun}`;
  const desc = `【${R.name}】${[F.what, E.what, ...quirks.map((q) => QUIRKS[q].what)].filter(Boolean).join('。')}。${def.charge || def.kind === 'beam' ? '弾は要らない。' : ''}`;

  const look = build(F.hold, family, def, r, { hue, light, second, rarity, element });
  const g: WeaponGenome = { id, seed, family, element, quirks, rarity, def, desc, hold: F.hold, ...look };
  cache.set(id, g);
  if (cache.size > 400) cache.delete(cache.keys().next().value!);
  return g;
}

// ------------------------------------------------------------------- looks --

interface Paint {
  hue: number;
  light: number;
  second: number;
  rarity: Rarity;
  element: Element;
}

function build(hold: Hold, family: FamilyId, def: WeaponDef, r: Rng, c: Paint): { parts: Part[]; muzzle: [number, number, number] } {
  const parts: Part[] = [];
  const put = (s: Part['s'], a: number[], p: Part['p'], col: number, o: { r?: Part['r']; glow?: boolean } = {}) => parts.push({ s, a, p, c: col, ...o });
  // Body colours: gunmetal, wood, bone, brass, painted - and one of its own.
  const own = r.float();
  const metal = r.pick([0x2a2c30, 0x4a4e54, 0x6e7378, 0x3a3228, 0xb08a48, hsl(own, 0.25, 0.3), hsl(own, 0.45, 0.42), 0xd8d2c0]);
  const dark = r.pick([0x1a1b1d, 0x241d18, hsl(own + 0.5, 0.25, 0.18)]);
  const grip = r.pick([0x5a3a24, 0x7a5432, 0x1e1f22, 0xc8bfa8, hsl(own + r.pick([0.5, 0.1]), 0.4, 0.3)]);
  const trim = c.rarity >= 2 ? r.pick([0xe8b83a, 0xf0ece0]) : r.pick([0x8a8f94, 0xb8bcc0, hsl(own + 0.5, 0.5, 0.5)]);
  const lit = (s: Part['s'], a: number[], p: Part['p'], rr?: Part['r']) => put(s, a, p, r.chance(0.7) ? c.light : c.second, { glow: true, r: rr });
  /** Odd growths: this is still the Backrooms. */
  const oddity = (y: number, z0: number, z1: number, half: number) => {
    const n = c.rarity + (r.chance(0.45) ? 1 : 0);
    for (let q = 0; q < n; q++) {
      const z = z0 + r.float() * (z1 - z0);
      const side = r.chance(0.5) ? 1 : -1;
      switch (r.int(0, 5)) {
        case 0: // an eye
          put('ball', [0.017], [side * half, y, z], 0xf0ece0);
          put('ball', [0.009], [side * (half + 0.011), y, z], c.light, { glow: true });
          break;
        case 1: // teeth
          for (let i = 0; i < 5; i++) put('cone', [0.005, 0.02], [side * half * 0.5, y - 0.03, z + i * 0.012], 0xf0e8d0, { r: [-Math.PI / 2, 0, 0] });
          break;
        case 2: // spikes along the back
          for (let i = 0; i < 4; i++) put('cone', [0.008, 0.035], [0, y + 0.045, z + i * 0.03], trim, { r: [Math.PI / 2, 0, 0] });
          break;
        case 3: // wrapped cloth
          for (let i = 0; i < 3; i++) put('cyl', [half * 1.25, 0.012], [0, y, z + i * 0.018], hsl(own + 0.3, 0.35, 0.45));
          break;
        case 4: // a glowing vial
          put('cyl', [0.011, 0.05], [side * (half + 0.008), y, z], c.light, { glow: true });
          put('cyl', [0.013, 0.008], [side * (half + 0.008), y, z + 0.028], dark);
          break;
        default: // a small horn
          put('cone', [0.011, 0.06], [side * half, y + 0.02, z], 0xe0d6bc, { r: [0.7, side * 0.7, 0] });
      }
    }
  };
  const barrels = (n: number, rad: number, len: number, y: number, z: number, col: number) => {
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (n === 2 ? 0 : Math.PI / 2);
      const q = n === 1 ? 0 : rad * (n > 3 ? 1.7 : 1.1);
      put('cyl', [rad, len], [Math.cos(a) * q, y + Math.sin(a) * q, z - len / 2], col);
    }
  };

  if (hold === 'gun' || hold === 'long') {
    const long = hold === 'long';
    const w = 0.03 + r.float() * 0.022;
    const h = 0.04 + r.float() * 0.035;
    const body = (long ? 0.24 : 0.16) + r.float() * 0.08;
    const y = 0.035;
    put('box', [0.03, 0.105, 0.045], [0, -0.045, 0.02], grip, { r: [0.2 + r.float() * 0.2, 0, 0] });
    put('box', [w, h, body], [0, y, 0.03 - body / 2], metal);
    put('box', [w * 0.85, 0.016, body * 0.92], [0, y - h / 2 - 0.006, 0.03 - body / 2], dark);
    put('box', [0.007, 0.02, 0.035], [0, -0.018, -0.015], dark);
    let z = 0.03 - body;
    const len = family === 'sniper' ? 0.5 + r.float() * 0.15 : family === 'sawn_off' ? 0.12 + r.float() * 0.05 : long ? 0.26 + r.float() * 0.16 : 0.06 + r.float() * 0.1;
    if (family === 'crossbow') {
      // Stock, two limbs of three pieces each, string and arrow.
      put('box', [0.028, 0.03, 0.4], [0, y - 0.01, z - 0.05], grip);
      for (const s of [-1, 1]) {
        put('box', [0.14, 0.014, 0.03], [s * 0.07, y, z - 0.16], metal, { r: [0, s * 0.25, 0] });
        put('box', [0.13, 0.012, 0.024], [s * 0.18, y, z - 0.11], metal, { r: [0, s * 0.65, 0] });
        lit('ball', [0.011], [s * 0.232, y, z - 0.07]);
        put('box', [0.235, 0.003, 0.003], [s * 0.116, y + 0.004, z - 0.02], 0xe8e0c8, { r: [0, s * 0.42, 0] });
      }
      put('cyl', [0.006, 0.34], [0, y + 0.018, z - 0.08], 0xd8c8a0);
      put('cone', [0.013, 0.045], [0, y + 0.018, z - 0.27], c.light, { glow: true });
      z -= 0.3;
    } else if (family === 'nailer') {
      put('box', [w * 1.5, h * 1.4, 0.09], [0, y, z - 0.03], hsl(own, 0.7, 0.5));
      put('cyl', [0.014, 0.08], [0, y - 0.005, z - 0.1], trim);
      put('ring', [0.055, 0.02], [0, y - 0.09, z + 0.03], dark, { r: [0, Math.PI / 2, 0] });
      z -= 0.15;
    } else if (family === 'ricochet' || family === 'swarm') {
      // A round chamber with something moving in it.
      put('ball', [0.05 + r.float() * 0.015], [0, y, z - 0.02], dark);
      lit('ball', [0.036], [0, y + 0.018, z - 0.035]);
      barrels(family === 'swarm' ? r.int(3, 6) : 1, 0.014, len, y, z - 0.05, metal);
      z -= 0.05 + len;
      put('ring', [0.03, 0.007], [0, y, z], trim);
    } else if (family === 'arc') {
      put('cyl', [0.017, len], [0, y, z - len / 2], dark);
      for (let i = 0; i < 5; i++) put('ring', [0.03 + 0.004 * i, 0.006], [0, y, z - (i + 0.7) * (len / 5.5)], i % 2 ? trim : 0xb87038);
      z -= len;
      for (const s of [-1, 1]) put('cone', [0.008, 0.08], [s * 0.028, y, z - 0.02], trim, { r: [0, s * 0.2, 0] });
      lit('ball', [0.02], [0, y, z - 0.03]);
      z -= 0.05;
    } else if (family === 'ray') {
      put('cyl', [0.022, len], [0, y, z - len / 2], metal);
      lit('cyl', [0.009, len * 0.9], [0, y + 0.026, z - len / 2]);
      z -= len;
      put('cone', [0.045, 0.06], [0, y, z], trim, { r: [0, Math.PI, 0] });
      lit('ball', [0.026], [0, y, z - 0.03]);
      z -= 0.05;
    } else {
      const n = family === 'machine_gun' ? r.pick([1, 3, 6]) : family === 'sawn_off' ? 2 : family === 'scatter' ? r.pick([1, 2]) : r.chance(0.15) ? 2 : 1;
      const rad = (family === 'scatter' || family === 'sawn_off' ? 0.017 : family === 'hand_cannon' ? 0.018 : 0.011) * (n > 3 ? 0.8 : 1);
      if (family === 'hand_cannon') {
        put('cyl', [0.036, 0.07], [0, y, z + 0.01], trim);
        for (let i = 0; i < 6; i++) put('cyl', [0.007, 0.073], [Math.cos(i * 1.05) * 0.026, y + Math.sin(i * 1.05) * 0.026, z + 0.009], dark);
      }
      barrels(n, rad, len, y + 0.004, z, r.chance(0.5) ? metal : dark);
      if (r.chance(0.5)) put('box', [0.02, 0.012, len * 0.8], [0, y + 0.03, z - len * 0.42], metal);
      if (family === 'scatter') put('box', [0.05, 0.045, 0.12], [0, y - 0.022, z - len * 0.45], grip);
      z -= len;
      switch (r.int(0, 3)) {
        case 0:
          put('cyl', [rad * 1.9, 0.04], [0, y + 0.004, z + 0.01], trim);
          break;
        case 1:
          put('cyl', [rad * 2.1, 0.11], [0, y + 0.004, z - 0.04], dark);
          z -= 0.09;
          break;
        case 2:
          put('cone', [rad * 3, 0.06], [0, y + 0.004, z], trim, { r: [0, Math.PI, 0] });
          z -= 0.03;
          break;
      }
    }
    // Magazine, stock, sight.
    if (family === 'machine_gun' || r.chance(0.2)) put('cyl', [0.05, 0.045], [0, y - h / 2 - 0.05, -0.08], dark, { r: [0, Math.PI / 2, 0] });
    else if (family === 'machine_pistol' || family === 'carbine' || r.chance(0.35)) put('box', [0.022, 0.1 + r.float() * 0.05, 0.04], [0, y - h / 2 - 0.05, -0.075], dark, { r: [-0.15, 0, 0] });
    if (def.charge || def.kind === 'beam') lit('box', [w + 0.004, 0.018, 0.08], [0, y, -0.05]);
    if (long) {
      const st = r.int(0, 2);
      if (st === 0) put('box', [0.034, 0.075, 0.17], [0, y - 0.03, 0.12], grip, { r: [0.12, 0, 0] });
      else if (st === 1) {
        put('box', [0.012, 0.012, 0.16], [0, y + 0.01, 0.11], dark);
        put('box', [0.03, 0.095, 0.018], [0, y - 0.025, 0.19], dark);
      } else {
        put('cyl', [0.016, 0.13], [0, y, 0.1], dark);
        put('ball', [0.028], [0, y, 0.17], grip);
      }
    }
    if (family === 'sniper') {
      put('cyl', [0.019, 0.17], [0, y + h / 2 + 0.03, -0.08], dark);
      put('cyl', [0.025, 0.03], [0, y + h / 2 + 0.03, -0.175], dark);
      lit('cyl', [0.02, 0.004], [0, y + h / 2 + 0.03, -0.192]);
    } else if (r.chance(0.5)) {
      put('box', [0.024, 0.024, 0.03], [0, y + h / 2 + 0.014, -0.03], dark);
      lit('box', [0.012, 0.012, 0.004], [0, y + h / 2 + 0.017, -0.046]);
    } else put('box', [0.006, 0.013, 0.006], [0, y + h / 2 + 0.008, 0.03 - body + 0.012], 0xe8e0c0);
    oddity(y, -body * 0.8, 0, w / 2);
    return { parts, muzzle: [0, y, z - 0.015] };
  }

  if (hold === 'tube') {
    const rad = (family === 'grenade' ? 0.042 : 0.052) + r.float() * 0.018;
    const len = (family === 'grenade' ? 0.36 : 0.62) + r.float() * 0.16;
    const y = 0.07;
    const back = family === 'rocket' ? 0.2 : 0.08;
    put('cyl', [rad, len], [0, y, back - len / 2], metal);
    for (let i = 0, n = r.int(2, 4); i < n; i++) put('cyl', [rad * 1.14, 0.03], [0, y, back - 0.03 - (i / (n - 1)) * (len - 0.05)], i % 2 ? dark : trim);
    put('box', [0.03, 0.1, 0.045], [0, -0.02, 0], grip);
    put('box', [0.028, 0.075, 0.035], [0, -0.005, -0.18], grip);
    const front = back - len;
    if (family === 'grenade') {
      put('cyl', [rad * 1.5, 0.12], [0, y - 0.01, -0.05], dark);
      for (let i = 0; i < 6; i++) put('ball', [rad * 0.4], [Math.cos(i * 1.05) * rad, y - 0.01 + Math.sin(i * 1.05) * rad, -0.115], trim);
    } else if (family === 'gravity') {
      for (let i = 0; i < 3; i++) put('ring', [rad * (1.5 + i * 0.35), 0.009], [0, y, front - 0.03 - i * 0.045], trim);
      lit('ball', [rad * 0.85], [0, y, front - 0.07]);
    } else if (family === 'sprayer') {
      put('cyl', [rad * 1.2, 0.2], [0, y - 0.13, 0.02], hsl(own, 0.5, 0.4), { r: [Math.PI / 2, 0, 0] });
      put('cone', [rad * 1.3, 0.09], [0, y, front], dark, { r: [0, Math.PI, 0] });
      lit('ball', [0.018], [0, y - rad * 0.9, front - 0.04]);
    } else {
      put('cone', [rad * 0.85, 0.11], [0, y, front - 0.03], c.light, { glow: true });
      put('box', [0.018, 0.055, 0.07], [-rad - 0.012, y + 0.05, -0.12], dark);
      for (const s of [-1, 1]) if (r.chance(0.6)) put('box', [0.05, 0.004, 0.08], [s * (rad + 0.02), y, back - 0.05], trim, { r: [0, 0, s * 0.4] });
    }
    lit('cyl', [0.012, len * 0.4], [0, y + rad, back - len * 0.45]);
    oddity(y, front + 0.1, 0, rad);
    return { parts, muzzle: [0, y, front - 0.09] };
  }

  if (hold === 'staff') {
    const len = 0.62 + r.float() * 0.18;
    const top = 0.13 - len;
    const n = 5;
    // A crooked shaft.
    let x = 0;
    for (let i = 0; i < n; i++) {
      const nx = i === n - 1 ? 0 : (r.float() - 0.5) * 0.022;
      put('cyl', [0.013 + 0.002 * (i % 2), len / n + 0.008], [(x + nx) / 2, 0, 0.13 - (i + 0.5) * (len / n)], grip, { r: [0, Math.atan2(x - nx, len / n), 0] });
      x = nx;
    }
    for (let i = 0; i < 2; i++) put('ring', [0.022, 0.005], [0, 0, top + 0.06 + i * 0.03], trim);
    switch (r.int(0, 4)) {
      case 0: // an orb held by claws
        lit('ball', [0.042], [0, 0, top - 0.05]);
        for (let i = 0; i < 4; i++) put('cone', [0.007, 0.09], [Math.cos(i * 1.571) * 0.04, Math.sin(i * 1.571) * 0.04, top - 0.03], trim, { r: [Math.sin(i * 1.571) * 0.25, -Math.cos(i * 1.571) * 0.25, 0] });
        break;
      case 1: // rings within rings
        put('ring', [0.07, 0.007], [0, 0, top - 0.06], trim, { r: [0, Math.PI / 2, 0] });
        put('ring', [0.05, 0.006], [0, 0, top - 0.06], trim, { r: [Math.PI / 2, 0, 0] });
        lit('ball', [0.024], [0, 0, top - 0.06]);
        break;
      case 2: // a crystal
        lit('cone', [0.03, 0.12], [0, 0, top - 0.08]);
        lit('cone', [0.03, 0.05], [0, 0, top - 0.005], [0, Math.PI, 0]);
        for (const s of [-1, 1]) lit('cone', [0.014, 0.07], [s * 0.028, 0, top - 0.03], [0, -s * 0.5, 0]);
        break;
      case 3: // a small lantern
        put('box', [0.06, 0.06, 0.008], [0, 0, top - 0.01], trim);
        put('box', [0.06, 0.06, 0.008], [0, 0, top - 0.1], trim);
        lit('box', [0.038, 0.038, 0.075], [0, 0, top - 0.055]);
        for (const sx of [-1, 1]) for (const sy of [-1, 1]) put('box', [0.006, 0.006, 0.09], [sx * 0.026, sy * 0.026, top - 0.055], trim);
        break;
      default: // a skull
        put('ball', [0.042], [0, 0.01, top - 0.04], 0xe8e0c8);
        put('box', [0.036, 0.03, 0.03], [0, -0.028, top - 0.055], 0xe0d8c0);
        for (const s of [-1, 1]) lit('ball', [0.011], [s * 0.017, 0.012, top - 0.074]);
        for (const s of [-1, 1]) put('cone', [0.012, 0.08], [s * 0.04, 0.045, top - 0.03], trim, { r: [Math.PI / 2 - 0.3, 0, -s * 0.5] });
    }
    return { parts, muzzle: [0, 0, top - 0.13] };
  }

  if (hold === 'disc') {
    const R = 0.12 + r.float() * 0.04;
    const z = -0.14;
    put('ring', [R, 0.013], [0, 0, z], metal, { r: [Math.PI / 2, 0, 0] });
    lit('ring', [R * 0.72, 0.005], [0, 0, z], [Math.PI / 2, 0, 0]);
    const n = r.int(3, 9);
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2;
      put('cone', [0.022, 0.07], [Math.sin(a) * (R + 0.03), 0, z - Math.cos(a) * (R + 0.03)], trim, { r: [0, -a - 0.7, 0] });
    }
    for (let i = 0; i < 3; i++) put('box', [0.016, 0.009, R * 2], [0, 0, z], dark, { r: [0, (i / 3) * Math.PI, 0] });
    return { parts, muzzle: [0, 0, z - R - 0.05] };
  }

  // Blades: a handle along -z, the head at its end, its edge downward-forward (it chops down).
  const reach = def.reach ?? 2.5;
  const handle = family === 'spear' ? 0.95 : family === 'sword' ? 0.17 : 0.6 + r.float() * 0.08;
  put('cyl', [family === 'hammer' ? 0.019 : 0.014, handle], [0, 0, 0.12 - handle / 2], grip);
  for (let i = 0; i < 3; i++) put('cyl', [0.02, 0.01], [0, 0, 0.09 - i * 0.035], dark);
  put('ball', [0.02], [0, 0, 0.125], trim);
  const end = 0.12 - handle;
  const steel = c.element === 'none' ? r.pick([0xb8bcc0, 0x8a9096, 0xd8d2c0, 0x3a3c44]) : hsl(c.hue, 0.35, 0.6);
  if (family === 'sword') {
    const L = 0.42 + reach * 0.07;
    const w = 0.035 + r.float() * 0.035;
    const curve = r.pick([0, 0, 0.12, 0.2]);
    put('box', [0.02, 0.1 + r.float() * 0.05, 0.02], [0, 0, end], trim);
    const n = 6;
    let y = 0;
    for (let i = 0; i < n; i++) {
      const a = curve * (i - 1) * 0.35;
      const l = L / n;
      put('box', [0.009, w * (1 - i * 0.07), l * 1.08], [0, y + Math.sin(a) * l * 0.5, end - (i + 0.5) * l], steel, { r: [a, 0, 0] });
      lit('box', [0.011, 0.006, l * 1.02], [0, y + Math.sin(a) * l * 0.5 - (w * (1 - i * 0.07)) / 2, end - (i + 0.5) * l], [a, 0, 0]);
      y += Math.sin(a) * l;
    }
    put('cone', [w * 0.4, 0.07], [0, y, end - L - 0.02], steel, { r: [curve, 0, 0] });
    return { parts, muzzle: [0, y, end - L - 0.05] };
  }
  if (family === 'hammer') {
    const s = 0.075 + r.float() * 0.03;
    if (r.chance(0.5)) put('box', [s, s * 2.6, s * 1.1], [0, 0, end - s * 0.4], steel);
    else put('cyl', [s * 0.62, s * 2.6], [0, 0, end - s * 0.4], steel, { r: [Math.PI / 2, 0, 0] });
    for (const q of [-1, 1]) {
      put('box', [s * 1.15, 0.022, s * 1.25], [0, q * s * 1.05, end - s * 0.4], trim);
      if (r.chance(0.6)) put('cone', [0.02, 0.07], [0, q * (s * 1.3 + 0.03), end - s * 0.4], trim, { r: [(-q * Math.PI) / 2, 0, 0] });
    }
    lit('ring', [s * 0.45, 0.008], [s * 0.6, 0, end - s * 0.4], [0, Math.PI / 2, 0]);
    lit('ring', [s * 0.45, 0.008], [-s * 0.6, 0, end - s * 0.4], [0, Math.PI / 2, 0]);
    return { parts, muzzle: [0, 0, end - s] };
  }
  if (family === 'spear') {
    put('ring', [0.025, 0.008], [0, 0, end + 0.02], trim);
    put('cone', [0.034, 0.2], [0, 0, end - 0.1], steel);
    lit('box', [0.006, 0.006, 0.14], [0, 0.02, end - 0.07]);
    const n = r.int(0, 2);
    for (let i = 0; i < n; i++) for (const s of [-1, 1]) put('cone', [0.013, 0.11], [0, s * 0.045, end - 0.03 + i * 0.06], steel, { r: [s * (0.5 + i * 0.3), 0, 0] });
    if (r.chance(0.5)) for (let i = 0; i < 4; i++) put('box', [0.008, 0.07, 0.02], [0, -0.045, end + 0.06 + i * 0.022], hsl(own, 0.6, 0.45), { r: [0.2 * i, 0, 0] });
    return { parts, muzzle: [0, 0, end - 0.22] };
  }
  // Scythe: a blade of pieces curving down.
  const n = 7;
  let y = 0.04;
  let z = end;
  put('box', [0.03, 0.06, 0.05], [0, 0.01, end], trim);
  for (let i = 0; i < n; i++) {
    const a = -0.55 - i * 0.2;
    const l = 0.075;
    const w = 0.055 * (1 - i / (n + 1));
    const [ny, nz] = [y + Math.sin(a) * l, z - Math.cos(a) * l];
    put('box', [0.008, w, l * 1.2], [0, (y + ny) / 2, (z + nz) / 2], steel, { r: [a, 0, 0] });
    lit('box', [0.01, 0.006, l * 1.1], [0, (y + ny) / 2 - (Math.cos(a) * w) / 2, (z + nz) / 2 - (Math.sin(a) * w) / 2], [a, 0, 0]);
    [y, z] = [ny, nz];
  }
  return { parts, muzzle: [0, y, z] };
}

/** How often a random weapon takes the place of a fixed one where weapons lie about. */
export const GUN_SHARE = 0.55;
/** A random weapon from a hash. */
export const gunFrom = (h: number): GunId => `gun:${1 + (hashInts(h, 0x91a3) >>> 0) % 9999999}`;
