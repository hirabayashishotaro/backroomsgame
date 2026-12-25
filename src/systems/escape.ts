/**
 * Escape mode (the run with an ending; user design, replaces the fixed route):
 *  1. Collect: see 50 levels and defeat 30 entities including at least one
 *     of every kind and at least one random entity, and defeat at least one
 *     boss (user design; the Void is no longer required). Bosses are not one
 *     of the kinds.
 *  2. Bug: a glitched, harmless figure ("バグ") starts appearing. Defeat one.
 *  3. Return: whatever way you leave the level, you come back to Level 0.
 *  4. Home: Level 0's doors are glitched and the sounds of the real world leak
 *     in. Open a door...
 *  5. Ending: a crowded side street in the city, then the credits.
 * Pure logic (no three.js), unit-tested.
 */
import { ALL_ENTITIES, type EntityKind } from '../entities/entityDefs';

export type EscapeStage = 'collect' | 'bug' | 'return' | 'home' | 'ending';

export const ESCAPE_GOALS = { levels: 50, kills: 30, randomKills: 1, bossKills: 1 };
/** The ending level. */
export const ENDING_LEVEL = 'shibuya';
/** The safe level: a town of survey members, never an enemy in it (see levels/hand/safeTown.ts). */
export const SAFE_LEVEL = 'safe';
/** The second ending (after the first clear, half the time): the lecture hall. */
export const LECTURE_LEVEL = 'lecture';
export const isEndingLevel = (id: string) => id === ENDING_LEVEL || id === LECTURE_LEVEL;
/** Levels that do not count as "seen" (test hall, the ending, the old break room). */
const NOT_COUNTED = new Set(['arena', ENDING_LEVEL, LECTURE_LEVEL, SAFE_LEVEL, 'frontrooms']);

export interface EscapeData {
  stage: EscapeStage;
  kills: Partial<Record<EntityKind, number>>;
}

export interface EscapeStatus {
  levels: number;
  /** Random entities defeated. */
  randomKills: number;
  /** Bosses defeated. */
  bossKills: number;
  kills: number;
  kinds: number;
  kindsTotal: number;
  done: boolean;
}

export class EscapeProgress {
  data: EscapeData = { stage: 'collect', kills: {} };

  get stage(): EscapeStage {
    return this.data.stage;
  }

  reset(stage: EscapeStage = 'collect'): void {
    this.data = { stage, kills: {} };
  }

  load(d: EscapeData | undefined): void {
    this.data = d ? { stage: d.stage, kills: { ...d.kills } } : { stage: 'collect', kills: {} };
  }

  /**
   * Kills the journal remembers but the progress does not (saves made while
   * loading a run forgot its kills): take the higher count of each kind.
   */
  recover(creatures: Iterable<{ kind: string; defeated: number }>): void {
    const sum: Partial<Record<EntityKind, number>> = {};
    for (const c of creatures) if (c.kind !== 'bug') sum[c.kind as EntityKind] = (sum[c.kind as EntityKind] ?? 0) + c.defeated;
    for (const [k, n] of Object.entries(sum) as Array<[EntityKind, number]>) this.data.kills[k] = Math.max(this.data.kills[k] ?? 0, n);
  }

  toJSON(): EscapeData {
    return { stage: this.data.stage, kills: { ...this.data.kills } };
  }

  /** Progress toward the conditions, given the ids of every level seen this run. */
  status(levelIds: Iterable<string>): EscapeStatus {
    let levels = 0;
    for (const id of levelIds) {
      if (NOT_COUNTED.has(id)) continue;
      levels++;
    }
    // Random entities, mid-bosses and bosses count toward the number of kills (not toward the kinds).
    const bossKills = this.data.kills.boss ?? 0;
    const kills = ALL_ENTITIES.reduce((s, k) => s + (this.data.kills[k] ?? 0), 0) + (this.data.kills.chimera ?? 0) + (this.data.kills.mid ?? 0) + bossKills;
    const kinds = ALL_ENTITIES.filter((k) => (this.data.kills[k] ?? 0) > 0).length;
    const randomKills = this.data.kills.chimera ?? 0;
    const done = levels >= ESCAPE_GOALS.levels && kills >= ESCAPE_GOALS.kills && kinds === ALL_ENTITIES.length && randomKills >= ESCAPE_GOALS.randomKills && bossKills >= ESCAPE_GOALS.bossKills;
    return { levels, randomKills, bossKills, kills, kinds, kindsTotal: ALL_ENTITIES.length, done };
  }

  /** An entity died. Returns the new stage if this changed it. */
  recordKill(kind: EntityKind): EscapeStage | null {
    if (kind === 'bug') {
      if (this.data.stage !== 'bug') return null;
      this.data.stage = 'return';
      return 'return';
    }
    this.data.kills[kind] = (this.data.kills[kind] ?? 0) + 1;
    return null;
  }

  /** Check the conditions (after a kill or arriving somewhere). Returns 'bug' when they were just met. */
  check(levelIds: Iterable<string>): EscapeStage | null {
    if (this.data.stage !== 'collect' || !this.status(levelIds).done) return null;
    this.data.stage = 'bug';
    return 'bug';
  }

  /** Where a transition really goes, or null to keep its own target. */
  overrideTarget(from: string, exitKind: string): string | null {
    const s = this.data.stage;
    if (s === 'return') return '0';
    if (s === 'home') return from === '0' && exitKind === 'door' ? ENDING_LEVEL : '0';
    return null;
  }

  /** Arrived in a level. Returns the new stage if this changed it. */
  arrive(levelId: string): EscapeStage | null {
    if (this.data.stage === 'return' && levelId === '0') {
      this.data.stage = 'home';
      return 'home';
    }
    if (this.data.stage === 'home' && isEndingLevel(levelId)) {
      this.data.stage = 'ending';
      return 'ending';
    }
    return null;
  }

  /** Level 0 shows glitched doors and the sounds of the city - once you are back home. */
  realityLeaking(levelId: string): boolean {
    return levelId === '0' && this.data.stage === 'home';
  }

  /** After the Bug, every door opens (even locked ones): they lead home, and from home, out. */
  doorTarget(from: string): string | null {
    if (this.data.stage === 'return') return '0';
    if (this.data.stage === 'home') return from === '0' ? ENDING_LEVEL : '0';
    return null;
  }
}
