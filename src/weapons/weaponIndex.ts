/** Any weapon by its id: the fixed ones, the random ones, and what bosses leave behind. */
import { relicInfo } from './relicDefs';
import { WEAPONS, type GunId, type RelicId, type WeaponDef, type WeaponId } from './weaponDefs';
import { weaponGenome } from './weaponGenome';

export const isGun = (id: string): id is GunId => /^gun:\d{1,10}$/.test(id);
export const isRelic = (id: string): id is RelicId => id.startsWith('relic:');

export function weaponOf(id: WeaponId): WeaponDef {
  if (isGun(id)) return weaponGenome(id).def;
  if (isRelic(id)) return relicInfo(id)?.def ?? WEAPONS.fist;
  return WEAPONS[id];
}
