import { isBaseLevel, makeBaseLevel } from './hand/surveyBase';
import { isBossLevel, makeBossArena, randomArenaId } from './hand/bossArena';
import { hashString, hashInts } from '../core/rng';
import type { ExitRule, GenContext, LevelDefinition } from './levelDefinition';
import { level0 } from './hand/level0';
import { level1 } from './hand/level1';
import { level2 } from './hand/level2';
import { makeGeneratedLevel } from './procedural/generated';
import { levelU1, levelU2, levelU3, levelVoid } from './hand/special';
import { level13, level139, level14, level27, level37, level4_3, level7_5 } from './hand/wikiLevels';
import { levelFrontrooms } from './hand/frontrooms';
import { levelArena } from './hand/arena';
import { levelEnding } from './hand/ending';
import { levelSafeTown } from './hand/safeTown';
import { SAFE_LEVEL } from '../systems/escape';
import { levelLecture } from './hand/lecture';
import { levelMemphis, levelVaporwave } from './hand/aesthetic';
import { levelSento } from './hand/sento';
import { SHAPE_LEVELS } from './hand/shapeLevels';
import { setLevelResolver } from './resolverHook';

const HAND_LEVELS: Record<string, LevelDefinition> = {
  [levelLecture.id]: levelLecture,
  [level0.id]: level0,
  [level1.id]: level1,
  [level2.id]: level2,
  [levelU1.id]: levelU1,
  [levelU2.id]: levelU2,
  [levelU3.id]: levelU3,
  [levelVoid.id]: levelVoid,
  [level4_3.id]: level4_3,
  [level7_5.id]: level7_5,
  [level13.id]: level13,
  [level14.id]: level14,
  [level27.id]: level27,
  [level37.id]: level37,
  [level139.id]: level139,
  [levelFrontrooms.id]: levelFrontrooms,
  [levelArena.id]: levelArena,
  [levelEnding.id]: levelEnding,
  [levelVaporwave.id]: levelVaporwave,
  [levelMemphis.id]: levelMemphis,
  [levelSento.id]: levelSento,
  [levelSafeTown.id]: levelSafeTown,
};

/** Hand-made levels in display order (developer level select). */
export const HAND_LEVEL_IDS = [
  '0', '1', '2', '4.3', '7.5', '13', '14', '27', '37', '139', 'u1', 'u2', 'u3', 'void',
  '111', '222', '303', '666', '1000', '808', '120', '512', '77', '451', '313', '900', 'null', '212', '9999', '37.2', '186', 'chaos',
  'vaporwave', 'memphis', 'sento',
  'frontrooms',
];

const shapeCache = new Map<string, LevelDefinition>();

export function hasHandLevel(id: string): boolean {
  return id in HAND_LEVELS || id in SHAPE_LEVELS;
}

/** Resolve a level id: hand-made if available, otherwise generated from the id (SPEC §5.1). */
export function resolveLevel(id: string): LevelDefinition {
  // Behind a bunker door: a survey base (each one its own level).
  if (isBaseLevel(id)) return makeBaseLevel(id);
  if (isBossLevel(id)) return makeBossArena(id);
  const hand = HAND_LEVELS[id];
  if (hand) return hand;
  if (id in SHAPE_LEVELS) {
    let L = shapeCache.get(id);
    if (!L) shapeCache.set(id, (L = SHAPE_LEVELS[id]()));
    return L;
  }
  return makeGeneratedLevel(id);
}

export function makeGenContext(worldSeed: number, level: LevelDefinition): GenContext {
  return { worldSeed, levelSeed: hashInts(worldSeed, hashString('level:' + level.id)), level };
}

/** Convert a user-entered seed string into a 32-bit world seed. */
export function parseWorldSeed(s: string): number {
  const t = s.trim();
  if (/^-?\d+$/.test(t)) return Number(BigInt.asUintN(32, BigInt(t)));
  return hashString(t);
}

/**
 * Deterministic destination for an exit (SPEC §5.4.3): the same exit always
 * leads to the same level; different exits may lead to different ones.
 */
export function resolveExitTarget(worldSeed: number, levelId: string, rule: ExitRule, exitKey: string): string {
  // About a third of exits (never the long walk, which follows the Wiki graph)
  // lead into the endless sea of generated levels instead of a named one.
  const roll = hashInts(worldSeed, hashString(levelId), hashString('wild:' + rule.kind + ':' + exitKey)) / 4294967296;
  if (rule.kind !== 'walk' && roll < RANDOM_EXIT_SHARE) return randomLevelId(hashInts(worldSeed, hashString(levelId), hashString('pick:' + exitKey)));
  return namedTarget(worldSeed, levelId, rule, exitKey);
}

/** Share of ordinary doors that open onto a boss arena (none in Level 0, where a run begins). */
export const ARENA_DOOR_SHARE = 0.045;

/** The boss arena behind a door, or null if it is an ordinary one. Each such door has its own arena. */
export function arenaBehind(worldSeed: number, levelId: string, rule: ExitRule, exitKey: string): string | null {
  if (rule.kind !== 'door' || levelId === '0' || levelId === SAFE_LEVEL || isBossLevel(levelId)) return null;
  const h = hashInts(worldSeed, hashString(levelId), hashString('arena:' + exitKey));
  return h / 4294967296 < ARENA_DOOR_SHARE ? randomArenaId(hashInts(h, 0xa7e4a)) : null;
}

/** One of the exit's own targets, by weight. */
function namedTarget(worldSeed: number, levelId: string, rule: ExitRule, exitKey: string): string {
  const total = rule.targets.reduce((s, t) => s + t.weight, 0);
  let x = (hashInts(worldSeed, hashString(levelId), hashString(rule.kind + ':' + exitKey)) / 4294967296) * total;
  for (const t of rule.targets) {
    x -= t.weight;
    if (x < 0) return t.levelId;
  }
  return rule.targets[rule.targets.length - 1].levelId;
}

/** Share of exits that lead to generated levels. */
export const RANDOM_EXIT_SHARE = 0.35;

/** A generated level id from a hash: mostly integers, sometimes decimals or negatives. */
export function randomLevelId(h: number): string {
  const u = (h >>> 0) / 4294967296;
  const v = (Math.imul(h ^ 0x9e3779b9, 0x85ebca6b) >>> 0) / 4294967296;
  let id: string;
  // Now and then a random exit opens onto one of the two aesthetic worlds.
  if (v >= 0.18 && v < 0.2) return 'vaporwave';
  if (v >= 0.2 && v < 0.22) return 'memphis';
  if (v >= 0.22 && v < 0.24) return 'sento';
  if (v < 0.12) id = (Math.floor(u * 400) + 3 + Math.floor(v * 80) / 10).toFixed(1); // e.g. 33.7
  else if (v < 0.18) id = String(-1 - Math.floor(u * 99)); // e.g. -12
  else id = String(Math.floor(u * 1990) + 10); // 10 .. 1999
  // Generated, not one of the hand-made levels (those are reached through named exits).
  return id in HAND_LEVELS || id in SHAPE_LEVELS ? String(Number(id) + 2000) : id;
}

/** Where you wake after collapsing: a generated level you have never seen. */
export function wakeLevel(worldSeed: number, deaths: number, seen: readonly string[]): string {
  for (let k = 0; ; k++) {
    const id = randomLevelId(hashInts(worldSeed, 0xdead, deaths, k));
    if (!seen.includes(id) || k > 200) return id;
  }
}

/** Entry hash: arriving via different exits lands in different places. */
export function entryHash(fromLevel: string, exitKey: string): number {
  return hashInts(hashString(fromLevel), hashString(exitKey));
}

setLevelResolver(resolveLevel, makeGenContext);
