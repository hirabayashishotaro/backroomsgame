/** Player stats (SPEC §17): health and dash stamina only. Pure logic, unit-tested. */

export type Difficulty = 'easy' | 'normal' | 'hard';

export const DIFFICULTY: Record<Difficulty, { drain: number; entity: number }> = {
  easy: { drain: 0.6, entity: 0.6 },
  normal: { drain: 1.0, entity: 1.0 },
  hard: { drain: 1.6, entity: 1.4 },
};

export interface StatEnv {
  running: boolean;
  /** Per-level multiplier on how fast health drains (e.g. hostile levels). */
  drainMul: number;
  difficulty: Difficulty;
}

export type DeathCause = 'exhaustion' | 'entity' | 'fall';

/** Health drained per second on Normal: 100 -> 0 in about 9 minutes. */
export const BASE_DRAIN = 0.185;

/**
 * You run whenever you go forward (user design), until the gauge is empty; then
 * you walk until it is back at RUN_AGAIN, or until you insist (push).
 */
export const RUN_DRAIN = 12;
export const RUN_AGAIN = 50;
/** The least there must be to insist. */
export const RUN_PUSH = 5;

export class Stats {
  health = 100;
  stamina = 100;
  private sinceRun = 10;
  private winded = false;

  get canRun(): boolean {
    return !this.winded;
  }

  /** Pay for a move out of the dash gauge. False (and nothing paid) if there is too little. */
  spend(n: number): boolean {
    if (n <= 0) return true;
    if (this.stamina < n) return false;
    this.stamina -= n;
    this.sinceRun = 0;
    this.breath();
    return true;
  }

  /** Forward tapped twice: run on, with whatever there is. */
  push(): void {
    if (this.stamina >= RUN_PUSH) this.winded = false;
  }

  private breath(): void {
    if (this.stamina <= 0) this.winded = true;
    else if (this.stamina >= RUN_AGAIN) this.winded = false;
  }

  /** Advance stats. Returns a death cause if the player died this step. */
  update(dt: number, env: StatEnv): DeathCause | null {
    this.health -= dt * BASE_DRAIN * DIFFICULTY[env.difficulty].drain * env.drainMul;
    if (env.running) {
      this.stamina -= dt * RUN_DRAIN;
      this.sinceRun = 0;
    } else {
      this.sinceRun += dt;
      if (this.sinceRun > 0.8) this.stamina += dt * 25;
    }
    this.clamp();
    this.breath();
    return this.health <= 0 ? 'exhaustion' : null;
  }

  heal(n: number): void {
    this.health += n;
    this.clamp();
  }

  damage(n: number): void {
    this.health -= n;
    this.clamp();
  }

  clamp(): void {
    this.health = Math.min(100, Math.max(0, this.health));
    this.stamina = Math.min(100, Math.max(0, this.stamina));
  }

  respawn(health = 70): void {
    this.health = health;
    this.stamina = 100;
  }

  toJSON() {
    return { health: this.health, stamina: this.stamina };
  }

  load(d: Partial<ReturnType<Stats['toJSON']>>): void {
    Object.assign(this, d);
    this.clamp();
  }
}
