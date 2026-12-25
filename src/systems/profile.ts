/**
 * The player's profile, shared by every run: the outfit in use and the
 * outfits won (cosplays, trophies, random ones), and how many clears.
 * Stored on its own key. Pure data.
 */
import { getStore, type KeyValueStore } from '../core/storage';
import { isItemId, isWeapon, type ItemId } from '../items/itemDefs';
import { isAbility, type AbilityId } from '../abilities/abilityDefs';
import { isPassive, type PassiveId } from '../abilities/passiveDefs';
import { COSPLAYS, GOLD, randomSkinId, SILVER, SKINS, type Skin } from '../player/skins';

export interface ProfileData {
  skin: Skin;
  /** Won outfits (cosplays, trophies, random 'rand:<seed>' ones), in the order won. */
  won: Skin[];
  clears: number;
  /** Weapons kept in the vault of your room in the safe town (shared by every run). */
  vault: ItemId[];
  /** Best round on the shooting range. */
  rangeBest: number;
  /** Named bosses ever fought (their doors stand at the fountain of the safe town). */
  bosses: string[];
  /** Abilities learnt (every run), and the two that are ready. */
  abilities: AbilityId[];
  equip: [AbilityId | null, AbilityId | null];
  /** Passives taken from mid-bosses, and the two worn. */
  passives: PassiveId[];
  worn: [PassiveId | null, PassiveId | null];
}

export const VAULT_SIZE = 48;

const KEY = 'profile';

const blank = (): ProfileData => ({ skin: 'suit', won: [], clears: 0, vault: [], rangeBest: 0, bosses: [], abilities: [], equip: [null, null], passives: [], worn: [null, null] });

export class Profile {
  data: ProfileData = blank();

  constructor(private store: KeyValueStore | null = null) {}

  private get kv(): KeyValueStore {
    return this.store ?? getStore();
  }

  load(fallbackSkin?: string): void {
    try {
      const raw = this.kv.get(KEY);
      const d = raw ? JSON.parse(raw) : null;
      this.data = {
        skin: typeof d?.skin === 'string' ? d.skin : fallbackSkin && typeof fallbackSkin === 'string' ? fallbackSkin : 'suit',
        won: Array.isArray(d?.won) ? d.won.filter((x: unknown) => typeof x === 'string') : [],
        clears: Number.isFinite(d?.clears) ? d.clears : 0,
        vault: Array.isArray(d?.vault) ? d.vault.filter((x: unknown) => isItemId(x) && isWeapon(x)).slice(0, VAULT_SIZE) : [],
        rangeBest: Number.isFinite(d?.rangeBest) ? d.rangeBest : 0,
        bosses: Array.isArray(d?.bosses) ? d.bosses.filter((x: unknown) => typeof x === 'string') : [],
        abilities: Array.isArray(d?.abilities) ? d.abilities.filter(isAbility) : [],
        equip: [0, 1].map((i) => (isAbility(d?.equip?.[i]) ? d.equip[i] : null)) as ProfileData['equip'],
        passives: Array.isArray(d?.passives) ? d.passives.filter(isPassive) : [],
        worn: [0, 1].map((i) => (isPassive(d?.worn?.[i]) ? d.worn[i] : null)) as ProfileData['worn'],
      };
    } catch {
      this.data = blank();
    }
  }

  save(): void {
    this.kv.set(KEY, JSON.stringify(this.data));
  }

  /** May this skin be worn? (Everyday outfits always; the rest once won; everything with the developer passphrase.) */
  owns(skin: Skin, dev = false): boolean {
    return dev || SKINS.some(([id]) => id === skin) || this.data.won.includes(skin);
  }

  /** Put a weapon into the vault. False when it is full or holds one already. */
  keep(id: ItemId): boolean {
    if (!isWeapon(id) || this.data.vault.length >= VAULT_SIZE || this.data.vault.includes(id)) return false;
    this.data.vault.push(id);
    this.save();
    return true;
  }

  release(id: ItemId): boolean {
    const k = this.data.vault.indexOf(id);
    if (k < 0) return false;
    this.data.vault.splice(k, 1);
    this.save();
    return true;
  }

  /** Fought this boss: remembered for good. */
  challenged(id: string): void {
    if (this.data.bosses.includes(id)) return;
    this.data.bosses.push(id);
    this.save();
  }

  /** A new ability (false: known already). It goes straight into an empty slot. */
  learn(id: AbilityId): boolean {
    if (this.data.abilities.includes(id)) return false;
    this.data.abilities.push(id);
    const free = this.data.equip.indexOf(null);
    if (free >= 0) this.data.equip[free] = id;
    this.save();
    return true;
  }

  /** Put an ability into slot 0 or 1 (the one there trades places if this was in the other). */
  ready(slot: 0 | 1, id: AbilityId | null): void {
    const q = this.data.equip;
    if (id && q[1 - slot] === id) q[1 - slot] = q[slot];
    q[slot] = id;
    this.save();
  }

  /** A new passive (false: had already). Worn at once if there is room. */
  gain(id: PassiveId): boolean {
    if (this.data.passives.includes(id)) return false;
    this.data.passives.push(id);
    const free = this.data.worn.indexOf(null);
    if (free >= 0 && !this.data.worn.includes(id)) this.data.worn[free] = id;
    this.save();
    return true;
  }

  /** Wear a passive in place 0 or 1 (null: none; worn in the other place: they trade). */
  wear(slot: 0 | 1, id: PassiveId | null): void {
    const w = this.data.worn;
    if (id && w[1 - slot] === id) w[1 - slot] = w[slot];
    w[slot] = id;
    this.save();
  }

  setSkin(skin: Skin): void {
    this.data.skin = skin;
    this.save();
  }

  give(skin: Skin): boolean {
    if (this.data.won.includes(skin)) return false;
    this.data.won.push(skin);
    this.save();
    return true;
  }
}

export interface RunRecord {
  deaths: number;
  /** Times hurt by an entity (contact, shots, spells, blasts...). */
  hurt: number;
}

/**
 * What a clear wins (and records): one cosplay not yet owned (or, sometimes /
 * once they are all owned, a brand-new random outfit); the silver trophy for
 * a clear without dying; the gold trophy for a clear without being hurt by
 * an entity. Returns the new skins.
 */
export function grantClearRewards(p: Profile, run: RunRecord, rng: () => number): Skin[] {
  const out: Skin[] = [];
  p.data.clears++;
  const missing = COSPLAYS.map(([id]) => id).filter((id) => !p.data.won.includes(id));
  let reward: Skin;
  if (missing.length && rng() < 0.65) reward = missing[Math.floor(rng() * missing.length)];
  else {
    let seed = Math.floor(rng() * 0x7fffffff);
    while (p.data.won.includes(randomSkinId(seed))) seed = (seed + 1) >>> 0;
    reward = randomSkinId(seed);
  }
  if (p.give(reward)) out.push(reward);
  if (run.deaths === 0 && p.give(SILVER)) out.push(SILVER);
  if (run.hurt === 0 && p.give(GOLD)) out.push(GOLD);
  p.save();
  return out;
}
