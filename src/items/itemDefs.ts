/**
 * Items: almond water (heals), weapons and ammunition. Weapons occupy item
 * slots; ammunition goes straight into the reserve.
 */
import type { AmmoType, GunId, RelicId, WeaponId } from '../weapons/weaponDefs';
import { weaponGenome } from '../weapons/weaponGenome';
import { relicInfo } from '../weapons/relicDefs';
import { isGun, isRelic, weaponOf } from '../weapons/weaponIndex';

export type BaseItemId = 'almond_water' | 'pistol' | 'magnum' | 'kunai' | 'axe' | 'rocket' | 'shotgun' | 'staff' | 'laser' | 'silver_pistol' | 'gold_pistol' | 'ammo_pistol' | 'ammo_magnum' | 'ammo_rocket' | 'ammo_shotgun';

export type ItemId = BaseItemId | GunId | RelicId;

export interface ItemDef {
  id: ItemId;
  name: string;
  desc: string;
  kind: 'consumable' | 'weapon' | 'ammo';
  /** Health restored when used (consumables). */
  heal: number;
  weapon?: WeaponId;
  ammo?: AmmoType;
}

export const ITEMS: Record<BaseItemId, ItemDef> = {
  almond_water: { id: 'almond_water', name: 'アーモンドウォーター', desc: '甘い香りの水。飲むと体力が回復し、ダッシュが満タンになる。', kind: 'consumable', heal: 35 },
  pistol: { id: 'pistol', name: 'ピストル', desc: '調査隊の標準装備。即着弾、遠いほど威力が落ちる。12発。', kind: 'weapon', heal: 0, weapon: 'pistol' },
  magnum: { id: 'magnum', name: 'マグナム', desc: '重い一撃。弾は飛んでいくので偏差撃ちが必要。6発。', kind: 'weapon', heal: 0, weapon: 'magnum' },
  kunai: { id: 'kunai', name: 'クナイ', desc: '投げて使う。まっすぐ飛び、押しっぱなしで毎秒2本。拾い直せる。', kind: 'weapon', heal: 0, weapon: 'kunai' },
  rocket: { id: 'rocket', name: 'ロケットランチャー', desc: '滅多に見つからない。遅い弾が爆発し、何もかも吹き飛ばす。足元に撃てば大ジャンプ(自分は傷つかない)。5発。', kind: 'weapon', heal: 0, weapon: 'rocket' },
  shotgun: { id: 'shotgun', name: 'ショットガン', desc: '8粒の散弾。近距離で全部当てれば200。離れるほど散って弱くなる。6発。', kind: 'weapon', heal: 0, weapon: 'shotgun' },
  staff: { id: 'staff', name: '魔法の杖', desc: 'ウィッチャーが落とした杖。弾は要らない。左クリックで魔法弾(30・連射可)、右クリック長押しで地面に魔法陣、離すと雷(100・1秒スタン、3秒ごと)。', kind: 'weapon', heal: 0, weapon: 'staff' },
  laser: { id: 'laser', name: 'レーザーガン', desc: '弾の代わりに燃料で撃つ。押している間、水色のレーザーが出続ける(毎秒100)。燃料は3秒分、やめて0.5秒たつと5秒で満タンまで戻る。', kind: 'weapon', heal: 0, weapon: 'laser' },
  silver_pistol: { id: 'silver_pistol', name: 'シルバーピストル', desc: 'シルバートロフィーの証。弾が尽きない、銀色のピストル。', kind: 'weapon', heal: 0, weapon: 'silver_pistol' },
  gold_pistol: { id: 'gold_pistol', name: 'ゴールドピストル', desc: 'ゴールドトロフィーの証。弾が尽きず、威力1.5倍、頭への一撃はさらに2倍。', kind: 'weapon', heal: 0, weapon: 'gold_pistol' },
  axe: { id: 'axe', name: '斧', desc: '近接武器。壊れない。', kind: 'weapon', heal: 0, weapon: 'axe' },
  ammo_pistol: { id: 'ammo_pistol', name: 'ピストルの弾', desc: '9mm弾。12発。', kind: 'ammo', heal: 0, ammo: 'pistol' },
  ammo_rocket: { id: 'ammo_rocket', name: 'ロケット弾', desc: 'ロケットランチャーの弾。5発。', kind: 'ammo', heal: 0, ammo: 'rocket' },
  ammo_shotgun: { id: 'ammo_shotgun', name: 'ショットガンの弾', desc: '散弾。8発。', kind: 'ammo', heal: 0, ammo: 'shotgun' },
  ammo_magnum: { id: 'ammo_magnum', name: 'マグナムの弾', desc: '大口径の弾。6発。', kind: 'ammo', heal: 0, ammo: 'magnum' },
};

/** Any item, the ones put together from a number included. */
export function itemOf(id: ItemId): ItemDef {
  if (isGun(id)) {
    const g = weaponGenome(id);
    return { id, name: g.def.name, desc: g.desc, kind: 'weapon', heal: 0, weapon: id };
  }
  if (isRelic(id)) {
    const r = relicInfo(id);
    return { id, name: r?.def.name ?? '', desc: r?.desc ?? '', kind: 'weapon', heal: 0, weapon: id };
  }
  return ITEMS[id];
}

const AMMO_BOX: Partial<Record<AmmoType, ItemId>> = { pistol: 'ammo_pistol', magnum: 'ammo_magnum', shotgun: 'ammo_shotgun', rocket: 'ammo_rocket' };
/** The ammunition box that feeds a weapon, or null. */
export function ammoBoxOf(id: ItemId): ItemId | null {
  const w = itemOf(id).weapon;
  const ammo = w && weaponOf(w).ammo;
  return (ammo && AMMO_BOX[ammo]) ?? null;
}

/** Is this something the game knows (saves are checked with it)? */
export const isItemId = (id: unknown): id is ItemId => typeof id === 'string' && (Object.hasOwn(ITEMS, id) || isGun(id) || (isRelic(id) && !!relicInfo(id)));

export function isWeapon(id: ItemId | null | undefined): id is Extract<ItemId, WeaponId> {
  return !!id && itemOf(id).kind === 'weapon';
}
