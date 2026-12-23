/**
 * Save slots (SPEC §10.5): 3 slots, autosaved on level transitions and at an
 * interval. Electron writes userData/saves/save_N.json, browsers use
 * localStorage (both via the KeyValueStore).
 */
import { getStore } from './storage';
import type { ItemId } from '../items/itemDefs';
import type { DeltaData } from '../world/deltas';
import type { JournalData } from '../systems/journal';
import type { ArsenalData } from '../weapons/weaponLogic';
import type { EscapeData } from '../systems/escape';

export const SAVE_VERSION = 1;
export const SLOT_COUNT = 3;

export interface SavedPoint {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export interface SavedAnchor {
  x: number;
  y: number;
  z: number;
  rotY: number;
  back: { levelId: string } & SavedPoint;
}

export interface SaveData {
  version: number;
  savedAt: number;
  /** Seconds played in this save. */
  playTime: number;
  worldSeed: number;
  levelId: string;
  /** For the slot list. */
  levelTitle: string;
  levelName: string;
  player: SavedPoint & { pitch: number };
  entry: SavedPoint;
  stats: { health: number; stamina: number };
  inventory: { slots: Array<ItemId | null>; selected: number };
  deltas: DeltaData;
  anchors: Record<string, SavedAnchor[]>;
  /** Recent level history (debug, SPEC §10.5 遷移履歴の一部). */
  history: string[];
  /** Journal (SPEC §4.4). Optional for saves made before it existed. */
  journal?: JournalData;
  /** Game mode (SPEC §1.1). */
  mode?: 'endless' | 'escape';
  /** Magazines and ammunition. */
  arsenal?: ArsenalData;
  /** Escape-mode progress. */
  escape?: EscapeData;
  /** Deaths and times hurt by an entity this run (clear rewards). */
  run?: { deaths: number; hurt: number };
  /** Boss arenas: the doors already used up, and the arenas won. */
  arenas?: ArenaData;
  /** The safe town. */
  town?: TownData;
}

export interface TownData {
  /** Level transitions made this run (the fifth way out leads to the town). */
  hops: number;
  seen: boolean;
  /** Has the bell that brings you back. */
  bell: boolean;
  /** `hops` when the armourer / the cook last gave something. */
  gun: number;
  food: number;
  /** Named bosses beaten through the doors at the fountain. */
  wins: number;
}

export interface ArenaData {
  /** `level|exit key` of every door that has already led to a boss arena (it leads elsewhere now). */
  doors: string[];
  /** Arenas whose boss was defeated. */
  won: string[];
}

export interface SlotInfo {
  slot: number;
  data: SaveData | null;
}

const key = (slot: number) => `save:${slot}`;

const isNum = (v: unknown) => typeof v === 'number' && Number.isFinite(v);
const isPoint = (p: unknown): p is SavedPoint => !!p && typeof p === 'object' && ['x', 'y', 'z', 'yaw'].every((k) => isNum((p as Record<string, unknown>)[k]));

function pitchOf(p: unknown): number {
  const v = (p as { pitch?: unknown }).pitch;
  return typeof v === 'number' && Number.isFinite(v) ? v : 0;
}

const STAGES = ['collect', 'bug', 'return', 'home', 'ending'];

function escapeOf(v: unknown): EscapeData | undefined {
  if (!v || typeof v !== 'object') return undefined;
  const e = v as { stage?: unknown; kills?: unknown };
  if (typeof e.stage !== 'string' || !STAGES.includes(e.stage)) return undefined;
  const kills = Object.entries(e.kills && typeof e.kills === 'object' ? e.kills : {}).filter(([, n]) => isNum(n));
  return { stage: e.stage as EscapeData['stage'], kills: Object.fromEntries(kills) as EscapeData['kills'] };
}

function runOf(v: unknown): SaveData['run'] {
  const r = v as { deaths?: unknown; hurt?: unknown } | undefined;
  return r && isNum(r.deaths) && isNum(r.hurt) ? { deaths: r.deaths as number, hurt: r.hurt as number } : undefined;
}

function arenasOf(v: unknown): ArenaData | undefined {
  const a = v as { doors?: unknown; won?: unknown } | undefined;
  const strs = (x: unknown) => (Array.isArray(x) ? x.filter((s): s is string => typeof s === 'string') : []);
  return a && typeof a === 'object' ? { doors: strs(a.doors), won: strs(a.won) } : undefined;
}

function townOf(v: unknown): TownData | undefined {
  const o = v as Partial<Record<keyof TownData, unknown>> | undefined;
  if (!o || typeof o !== 'object') return undefined;
  const n = (x: unknown, d: number) => (isNum(x) ? (x as number) : d);
  return { hops: n(o.hops, 0), seen: o.seen === true, bell: o.bell === true, gun: n(o.gun, -99), food: n(o.food, -99), wins: n(o.wins, 0) };
}

/** Validate parsed JSON. Returns null for anything that is not a usable save. */
export function validateSave(raw: unknown): SaveData | null {
  if (!raw || typeof raw !== 'object') return null;
  const r = raw as Record<string, unknown>;
  if (r.version !== SAVE_VERSION) return null;
  if (!isNum(r.worldSeed) || typeof r.levelId !== 'string' || !isPoint(r.player) || !isPoint(r.entry)) return null;
  const stats = r.stats as Record<string, unknown> | undefined;
  if (!stats || !isNum(stats.health) || !isNum(stats.stamina)) return null;
  const inv = r.inventory as Record<string, unknown> | undefined;
  if (!inv || !Array.isArray(inv.slots)) return null;
  return {
    version: SAVE_VERSION,
    savedAt: isNum(r.savedAt) ? (r.savedAt as number) : 0,
    playTime: isNum(r.playTime) ? (r.playTime as number) : 0,
    worldSeed: r.worldSeed as number,
    levelId: r.levelId,
    levelTitle: typeof r.levelTitle === 'string' ? r.levelTitle : 'Level ' + r.levelId,
    levelName: typeof r.levelName === 'string' ? r.levelName : '',
    player: { ...(r.player as SavedPoint), pitch: pitchOf(r.player) },
    entry: r.entry as SavedPoint,
    stats: { health: stats.health as number, stamina: stats.stamina as number },
    inventory: { slots: inv.slots as Array<ItemId | null>, selected: isNum(inv.selected) ? (inv.selected as number) : 0 },
    deltas: r.deltas && typeof r.deltas === 'object' ? (r.deltas as DeltaData) : {},
    anchors: r.anchors && typeof r.anchors === 'object' ? (r.anchors as Record<string, SavedAnchor[]>) : {},
    history: Array.isArray(r.history) ? (r.history as unknown[]).filter((x): x is string => typeof x === 'string').slice(-50) : [],
    journal: r.journal && typeof r.journal === 'object' ? (r.journal as JournalData) : undefined,
    mode: r.mode === 'escape' ? 'escape' : 'endless',
    arsenal: r.arsenal && typeof r.arsenal === 'object' ? (r.arsenal as ArsenalData) : undefined,
    escape: escapeOf(r.escape),
    run: runOf(r.run),
    arenas: arenasOf(r.arenas),
    town: townOf(r.town),
  };
}

export function readSlot(slot: number): SaveData | null {
  const raw = getStore().get(key(slot));
  if (!raw) return null;
  try {
    return validateSave(JSON.parse(raw));
  } catch {
    return null;
  }
}

export function writeSlot(slot: number, data: SaveData): void {
  getStore().set(key(slot), JSON.stringify(data));
}

export function deleteSlot(slot: number): void {
  getStore().set(key(slot), '');
}

export function listSlots(): SlotInfo[] {
  return Array.from({ length: SLOT_COUNT }, (_, i) => ({ slot: i + 1, data: readSlot(i + 1) }));
}

/** The most recently saved slot, or null if there are no saves. */
export function latestSlot(): number | null {
  let best: SlotInfo | null = null;
  for (const s of listSlots()) if (s.data && (!best || s.data.savedAt > best.data!.savedAt)) best = s;
  return best?.slot ?? null;
}

export function formatPlayTime(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}時間${m}分` : `${m}分`;
}
