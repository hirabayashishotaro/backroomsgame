/**
 * What a defeated boss leaves behind (pure): a weapon that uses one of that
 * boss's own techniques. `relic:<boss>:<technique>` - named bosses and random
 * ones alike. The technique itself runs in entities/relicCast.ts.
 */
import { hashInts, hashString, Rng } from '../core/rng';
import { bossDef, BOSS_IDS, isRandomBoss, type BossId, type NamedBoss } from '../entities/bossDefs';
import { bossGenome } from '../entities/bossGenome';
import type { RelicId, WeaponDef } from './weaponDefs';
import { hsl, type Part } from './weaponGenome';

/** Techniques that make no sense away from the boss: raising its own strength, riding its saucer. */
const NOT_THESE = new Set(['boost', 'frenzy', 'saucer', 'strafe']);

/** The techniques of a boss that can end up in a weapon. */
export const relicMoves = (boss: BossId) => bossDef(boss).moves.filter((m) => !NOT_THESE.has(m.id));

/** Seconds between uses, and what one use should do to a single enemy that stays in it. */
const COOLDOWN = 8;
export const WORTH = 1500;
/** What each technique does to one enemy before that is evened out (measured by running every one of them). */
const RAW: Record<string, number> = {
  'clown:juggle': 830, 'clown:bounce': 780, 'clown:hammer': 930, 'clown:cards': 270, 'clown:boxes': 760, 'clown:roll': 780, 'clown:balloons': 1130, 'clown:spotlight': 520,
  'drifter:charge': 1140, 'drifter:breach': 350, 'drifter:sonar': 480, 'drifter:ribs': 330, 'drifter:tail': 290, 'drifter:boneyard': 830, 'drifter:whirl': 420, 'drifter:shoal': 490,
  'gunner:burst': 440, 'gunner:suppress': 240, 'gunner:skim': 210, 'gunner:chasers': 720, 'gunner:bubbles': 580, 'gunner:flank': 500, 'gunner:flip': 320, 'gunner:dive': 750,
  'piper:notes': 570, 'piper:stamp': 680, 'piper:spiral': 420, 'piper:kick': 540, 'piper:lure': 350, 'piper:mosaic': 460, 'piper:vault': 720, 'piper:horn': 220,
  'saint:stars': 720, 'saint:sweep': 580, 'saint:thrust': 330, 'saint:rain': 760, 'saint:gaze': 240, 'saint:veil': 580, 'saint:starfall': 290, 'saint:judgement': 660,
  'sage:chain': 840, 'sage:slam': 630, 'sage:thrust': 800, 'sage:sweep': 540, 'sage:flash': 960, 'sage:pillar': 970, 'sage:ring': 380, 'sage:cloud': 690, 'sage:doubles': 1180, 'sage:golden': 810,
  'elder:gallop': 920, 'elder:trample': 860, 'elder:buck': 800, 'elder:skyrun': 970, 'elder:iai': 770, 'elder:afterglow': 280, 'elder:frost': 430, 'elder:dice': 260, 'elder:cleave': 620, 'elder:thousand': 1020,
  'shade:pistol': 380, 'shade:shotgun': 720, 'shade:rocket': 950, 'shade:staff': 1150, 'shade:dashcut': 660, 'shade:blink': 600, 'shade:skystep': 310, 'shade:combo': 790, 'shade:blades': 720, 'shade:onslaught': 1030,
  'griffin:fireball': 650, 'griffin:sun': 710, 'griffin:talons': 830, 'griffin:rake': 510, 'griffin:breath': 360, 'griffin:feathers': 450, 'griffin:skyfire': 940, 'griffin:stoop': 790, 'griffin:flyby': 1120, 'griffin:coronation': 1430,
  'emperor:spear': 560, 'emperor:counter': 380, 'emperor:fist': 840, 'emperor:palms': 790, 'emperor:gates': 960, 'emperor:blackbolt': 310, 'emperor:sleeves': 590, 'emperor:beads': 640, 'emperor:fret': 260, 'emperor:mandate': 1130,
  'surfer:abyss': 790, 'surfer:carve': 540, 'surfer:spray': 640, 'surfer:cutback': 390, 'surfer:cutter': 530, 'surfer:aerial': 330, 'surfer:tsunami': 290, 'surfer:orbs': 720,
  'rnd:volley': 680, 'rnd:bloom': 290, 'rnd:tiles': 460, 'rnd:sweep': 560, 'rnd:leap': 580, 'rnd:charge': 800, 'rnd:vortex': 510, 'rnd:beam': 220, 'rnd:wall': 280, 'rnd:star': 650, 'rnd:fan': 410, 'rnd:lanes': 720, 'rnd:spikes': 830, 'rnd:pulses': 480, 'rnd:seekers': 830, 'rnd:storm': 1200, 'rnd:spin': 390, 'rnd:slam': 670, 'rnd:lob': 710, 'rnd:blink': 390, 'rnd:spiral': 300, 'rnd:rain': 820,
};

/** Fought at arm's length: the echo steps up to the enemy first. */
const CLOSE = new Set(['tail', 'hammer', 'sweep', 'spin', 'slam', 'kick', 'cutback', 'flank', 'vortex', 'stamp', 'chain', 'iai', 'buck', 'trample', 'shotgun', 'combo', 'talons', 'palms', 'sleeves']);

/** Two colours of each hand-made boss: its light, and its metal. */
const COLORS: Record<NamedBoss, [number, number, number]> = {
  saint: [0xffe08a, 0xe8d8b0, 0x8a1c34],
  drifter: [0x7fd4ff, 0xe8e0cc, 0x2a4a66],
  clown: [0xffd23a, 0xd8303a, 0x2a6ad8],
  piper: [0x6ae0c0, 0xc8863a, 0x7a3aa8],
  surfer: [0xffd34a, 0xc89a28, 0x1a0a30],
  gunner: [0xffa040, 0xf07a1e, 0x2e3440],
  sage: [0xffc850, 0xd8a03a, 0x3a1812],
  elder: [0x8fe8ff, 0xe6e0d0, 0x5a1f1a],
  shade: [0xb07cff, 0x4a4458, 0x14101c],
  griffin: [0xff8a2c, 0xf0b840, 0x8a2414],
  emperor: [0xffd84a, 0xe0b43a, 0x3a1c78],
};

export interface RelicInfo {
  id: RelicId;
  boss: BossId;
  move: string;
  def: WeaponDef;
  desc: string;
  /** Multiplies every strike; steps up to the enemy first. */
  power: number;
  close: boolean;
  /** Its light. */
  glow: number;
  parts: Part[];
  muzzle: [number, number, number];
}

const cache = new Map<string, RelicInfo | null>();

export function relicInfo(id: RelicId): RelicInfo | null {
  const known = cache.get(id);
  if (known !== undefined) return known;
  const [, boss, move] = id.split(':') as [string, BossId, string];
  let info: RelicInfo | null = null;
  if (boss && (BOSS_IDS.includes(boss as NamedBoss) || isRandomBoss(boss))) {
    const m = relicMoves(boss).find((q) => q.id === move);
    if (m) {
      const b = bossDef(boss);
      const raw = RAW[(isRandomBoss(boss) ? 'rnd' : boss) + ':' + move] ?? 500;
      const cooldown = COOLDOWN;
      const def: WeaponDef = { id, name: `${b.name}の「${m.name}」`, kind: 'relic', mag: 0, interval: cooldown, reloadTime: 0, damage: 0, hipSpread: 0, adsSpread: 0, adsZoom: 1, headMultiplier: 1, range: 40, infinite: true, relic: { boss, move, cooldown } };
      info = { id, boss, move, power: Math.max(1, Math.min(5, WORTH / raw)), close: CLOSE.has(move), def, desc: `${b.name}が遺した武器。左クリックで、その技「${m.name}」を敵に放つ。使うと${cooldown}秒休む。`, ...look(boss, move) };
    }
  }
  if (cache.size > 300) cache.clear();
  cache.set(id, info);
  return info;
}

/** Which of its techniques it leaves behind (always the same for the same `h`). */
export function relicOf(boss: BossId, h: number): RelicId {
  const ms = relicMoves(boss);
  return `relic:${boss}:${ms[(hashInts(h, hashString(boss), 0x51c) >>> 0) % ms.length].id}`;
}

/** Each boss's keepsake has a form of its own; the technique changes its ornaments. */
function look(boss: BossId, move: string): { glow: number; parts: Part[]; muzzle: [number, number, number] } {
  const parts: Part[] = [];
  const r = new Rng(hashString(`${boss}:${move}`));
  const put = (s: Part['s'], a: number[], p: Part['p'], c: number, rr?: Part['r'], glow = false) => parts.push({ s, a, p, c, r: rr, glow });
  const g = isRandomBoss(boss) ? bossGenome(boss) : null;
  const [light, main, dark] = g ? [g.fx, g.accent, g.second] : COLORS[boss as NamedBoss];
  const bead = hsl(r.float(), 0.9, 0.62);
  const rod = (z0: number, z1: number, rad: number, c: number) => put('cyl', [rad, z0 - z1], [0, 0, (z0 + z1) / 2], c);
  const beads = (z: number, rad: number) => {
    const n = r.int(3, 6);
    for (let i = 0; i < n; i++) put('ball', [0.009], [Math.cos((i / n) * 6.283) * rad, Math.sin((i / n) * 6.283) * rad, z], bead, undefined, true);
  };
  let tip = -0.5;
  if (boss === 'saint') {
    // A reliquary: an eye in a halo, a long red blade for a tongue.
    rod(0.12, -0.14, 0.014, main);
    put('ring', [0.085, 0.008], [0, 0.02, -0.18], light, undefined, true);
    for (let i = 0; i < 8; i++) put('cone', [0.008, 0.05], [Math.cos(i * 0.785) * 0.115, 0.02 + Math.sin(i * 0.785) * 0.115, -0.18], main, [Math.sin(i * 0.785) * 1.57, -Math.cos(i * 0.785) * 1.57, 0]);
    put('ball', [0.05], [0, 0.02, -0.18], 0xf4eee0);
    put('ball', [0.022], [0, 0.02, -0.215], dark);
    for (let i = 0; i < 5; i++) put('box', [0.034 - i * 0.004, 0.01, 0.075], [0, -0.03 + Math.sin(i * 0.9) * 0.012, -0.24 - i * 0.07], dark, [Math.cos(i * 0.9) * 0.2, 0, 0]);
    tip = -0.6;
    beads(-0.13, 0.03);
  } else if (boss === 'drifter') {
    // A harpoon of whale bone: ribs around a cold light.
    rod(0.14, -0.34, 0.016, main);
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) {
      put('box', [0.075, 0.012, 0.014], [s * 0.045, 0.03, -0.1 - i * 0.065], main, [0, 0, s * 0.5]);
      put('box', [0.012, 0.06, 0.012], [s * 0.085, 0.015, -0.1 - i * 0.065], main, [0, 0, s * -0.25]);
    }
    put('ball', [0.028], [0, 0.03, -0.2], light, undefined, true);
    put('cone', [0.035, 0.18], [0, 0, -0.43], main);
    put('cone', [0.014, 0.08], [0, -0.04, -0.37], main, [2.6, 0, 0]);
    beads(-0.34, 0.03);
  } else if (boss === 'clown') {
    // A toy mallet in stripes, with a bell and a frill.
    for (let i = 0; i < 6; i++) put('cyl', [0.016, 0.06], [0, 0, 0.1 - i * 0.06], i % 2 ? main : 0xf4f0e8);
    put('cyl', [0.075, 0.2], [0, 0, -0.33], main, [Math.PI / 2, 0, 0]);
    for (const s of [-1, 1]) put('cyl', [0.08, 0.02], [0, s * 0.1, -0.33], light, [Math.PI / 2, 0, 0]);
    for (let i = 0; i < 8; i++) put('cone', [0.02, 0.04], [Math.cos(i * 0.785) * 0.035, Math.sin(i * 0.785) * 0.035, -0.23], i % 2 ? dark : light, [0, Math.PI, 0]);
    put('ball', [0.022], [0, -0.15, -0.33], light, undefined, true);
    tip = -0.45;
  } else if (boss === 'piper') {
    // A horn-ended pipe set with coloured tiles.
    rod(0.16, -0.36, 0.017, main);
    for (let i = 0; i < 6; i++) put('ball', [0.007], [0, 0.017, 0.06 - i * 0.055], 0x1a1010);
    for (let i = 0; i < 9; i++) put('box', [0.02, 0.02, 0.022], [Math.cos(i * 2.4) * 0.018, Math.sin(i * 2.4) * 0.018, -0.02 - i * 0.034], [light, dark, 0xe85a3a, 0xf0c840][i % 4], [0, 0, i * 2.4]);
    put('cone', [0.07, 0.13], [0, 0, -0.4], main, [0, Math.PI, 0]);
    put('ring', [0.066, 0.008], [0, 0, -0.465], light, undefined, true);
    beads(-0.3, 0.032);
  } else if (boss === 'surfer') {
    // A small golden board with a ball of darkness at its nose, coins along the deck.
    put('box', [0.09, 0.012, 0.4], [0, 0.02, -0.16], main);
    put('cone', [0.045, 0.12], [0, 0.02, -0.41], main);
    put('cone', [0.03, 0.07], [0, -0.02, 0.0], dark, [Math.PI / 2 + 0.6, 0, 0]);
    put('box', [0.028, 0.09, 0.04], [0, -0.04, 0.02], dark, [0.2, 0, 0]);
    for (let i = 0; i < 5; i++) put('cyl', [0.017, 0.006], [(i % 2 ? 1 : -1) * 0.018, 0.031, 0.0 - i * 0.06], light, [Math.PI / 2, 0, 0]);
    put('ball', [0.045], [0, 0.06, -0.47], dark);
    put('ring', [0.06, 0.005], [0, 0.06, -0.47], light, [0.6, 0.4, 0], true);
    tip = -0.55;
  } else if (boss === 'gunner') {
    // A stubby orange blaster with a bubble tank.
    put('box', [0.032, 0.1, 0.045], [0, -0.045, 0.02], dark, [0.25, 0, 0]);
    put('box', [0.055, 0.07, 0.2], [0, 0.035, -0.07], main);
    put('ball', [0.045], [0, 0.095, -0.05], light, undefined, true);
    put('ring', [0.046, 0.006], [0, 0.085, -0.05], dark, [Math.PI / 2, 0, 0]);
    put('cyl', [0.026, 0.16], [0, 0.035, -0.24], dark);
    put('cyl', [0.036, 0.04], [0, 0.035, -0.33], main);
    put('box', [0.06, 0.02, 0.1], [0, 0.03, 0.08], dark);
    tip = -0.37;
    beads(-0.31, 0.04);
  } else if (boss === 'sage') {
    // A short length of his staff: gold ends, a red tassel, a curl of cloud.
    rod(0.2, -0.44, 0.016, dark);
    for (const [a, b] of [[0.24, 0.12], [-0.38, -0.54]]) {
      rod(a, b, 0.023, main);
      for (const z of [a, b, (a + b) / 2]) put('ring', [0.024, 0.006], [0, 0, z], light, undefined, true);
    }
    put('ball', [0.022], [0, 0, -0.55], light, undefined, true);
    for (let i = 0; i < 3; i++) put('ring', [0.034 - i * 0.009, 0.005], [0.03, 0.028, -0.33 - i * 0.004], main, [0, 0.3, i * 0.9]);
    for (let i = 0; i < 5; i++) put('cone', [0.006, 0.09], [Math.cos(i * 1.26) * 0.01, -0.06, 0.1 + Math.sin(i * 1.26) * 0.01], 0xc83020, [Math.PI / 2, 0, 0]);
    tip = -0.57;
    beads(-0.36, 0.024);
  } else if (boss === 'elder') {
    // His short sword: a cold blade, a guard of bone, a lock of the mane.
    for (let i = 0; i < 5; i++) rod(0.17 - i * 0.045, 0.13 - i * 0.045, 0.017 - (i % 2) * 0.002, i % 2 ? main : 0x241c28);
    put('cyl', [0.045, 0.012], [0, 0, -0.06], main);
    for (let i = 0; i < 7; i++) put('box', [0.008, 0.032 - (i > 5 ? 0.014 : 0), 0.078], [0, 0.0014 * i * i, -0.1 - i * 0.073], i % 2 ? 0xdfeaf2 : 0xd2e0ea, [0.036 * i, 0, 0]);
    put('box', [0.003, 0.012, 0.5], [0, -0.004, -0.32], light, [0.1, 0, 0], true);
    for (let i = 0; i < 6; i++) put('cone', [0.006, 0.1], [Math.cos(i) * 0.01, -0.05, 0.16 + Math.sin(i) * 0.01], i % 2 ? 0xd03a1c : 0x1b1420, [Math.PI / 2, 0, 0]);
    tip = -0.6;
    beads(-0.045, 0.03);
  } else if (boss === 'shade') {
    // The basic weapons, all in one piece of darkness: a sword's blade under a gun barrel, the staff's orb in the guard.
    put('box', [0.032, 0.11, 0.045], [0, -0.05, 0.03], dark, [0.25, 0, 0]);
    put('box', [0.045, 0.06, 0.18], [0, 0.03, -0.05], main);
    put('cyl', [0.02, 0.3], [0, 0.05, -0.26], dark);
    put('cyl', [0.028, 0.03], [0, 0.05, -0.41], main);
    put('ball', [0.03], [0, 0.085, -0.05], light, undefined, true);
    put('ring', [0.036, 0.005], [0, 0.085, -0.05], main, [Math.PI / 2, 0, 0]);
    put('box', [0.01, 0.055, 0.46], [0, -0.005, -0.36], 0x2a2438);
    put('box', [0.004, 0.008, 0.46], [0, -0.034, -0.36], light, undefined, true);
    put('cone', [0.022, 0.09], [0, -0.005, -0.63], 0x2a2438);
    tip = -0.6;
    beads(-0.16, 0.036);
  } else if (boss === 'griffin') {
    // His sceptre: gold, two red wings under a ball of fire held by four talons, a green stone.
    rod(0.2, -0.3, 0.015, dark);
    for (const z of [0.2, 0.06, -0.08, -0.28]) put('ring', [0.02, 0.006], [0, 0, z], main);
    put('ball', [0.024], [0, 0, 0.215], main);
    put('ball', [0.017], [0, 0.026, -0.2], 0x2fd89a, undefined, true);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put('cone', [0.016, 0.15 - i * 0.022], [s * (0.05 + i * 0.006), 0.006, -0.27 + i * 0.034], i ? 0xb02a18 : 0xd8481e, [0.0, 0, s * -(1.15 + i * 0.16)]);
    for (let i = 0; i < 4; i++) {
      const a = i * 1.571 + 0.785;
      put('cone', [0.012, 0.13], [Math.cos(a) * 0.044, Math.sin(a) * 0.044, -0.36], i % 2 ? main : 0xd89a28, [-Math.PI / 2 - Math.sin(a) * 0.2, Math.cos(a) * -0.2, 0]);
    }
    put('ball', [0.046], [0, 0, -0.4], light, undefined, true);
    put('ball', [0.03], [0, 0, -0.43], 0xfff0b0, undefined, true);
    tip = -0.46;
    beads(-0.12, 0.026);
  } else if (boss === 'emperor') {
    // His sceptre: a jade rod with a thunder fret for a head, strings of beads on both sides, a tassel.
    rod(0.2, -0.28, 0.014, 0x3f9a78);
    for (const z of [0.2, 0.05, -0.1, -0.27]) put('ring', [0.018, 0.006], [0, 0, z], main);
    for (const [x, y, w, h] of [[0, 0.075, 0.17, 0.018], [0, -0.075, 0.17, 0.018], [-0.076, 0, 0.018, 0.15], [0.076, 0.012, 0.018, 0.12], [0.02, -0.036, 0.11, 0.016], [-0.03, 0.002, 0.016, 0.09], [0.005, 0.04, 0.08, 0.016]]) put('box', [w, h, 0.03], [x, y, -0.36], main);
    put('ball', [0.026], [0.012, 0, -0.36], light, undefined, true);
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) put('ball', [0.009], [s * 0.088, -0.095 - i * 0.022, -0.36], i % 2 ? 0xf4efe0 : 0x5fe0b0);
    put('cone', [0.02, 0.09], [0, -0.05, 0.2], dark, [Math.PI, 0, 0]);
    tip = -0.4;
    beads(-0.16, 0.024);
  } else if (g) {
    // Put together from the boss: its colours, its horns, what it throws.
    rod(0.13, -0.24, 0.015, g.color);
    for (let i = 0; i < 4; i++) put('cyl', [0.02, 0.012], [0, 0, 0.08 - i * 0.05], dark);
    const z = -0.32;
    const claw = r.int(3, 5);
    for (let i = 0; i < claw; i++) {
      const a = (i / claw) * 6.283 + 0.5;
      put('cone', [0.013, 0.17], [Math.cos(a) * 0.06, Math.sin(a) * 0.06, z + 0.01], main, [-Math.sin(a) * 0.25, Math.cos(a) * 0.25, 0]);
    }
    const n = g.shape;
    if (n === 'star') for (let i = 0; i < 5; i++) put('cone', [0.017, 0.07], [Math.cos(i * 1.257) * 0.035, Math.sin(i * 1.257) * 0.035, z], light, [Math.sin(i * 1.257) * 1.57, -Math.cos(i * 1.257) * 1.57, 0], true);
    else if (n === 'cube') put('box', [0.06, 0.06, 0.06], [0, 0, z], light, [0.6, 0.6, 0], true);
    else if (n === 'ring') put('ring', [0.045, 0.012], [0, 0, z], light, [0.4, 0.5, 0], true);
    else if (n === 'eye') {
      put('ball', [0.045], [0, 0, z], 0xf4eee0);
      put('ball', [0.024], [0, 0, z - 0.03], light, undefined, true);
    } else if (n === 'orb') put('ball', [0.046], [0, 0, z], light, undefined, true);
    else {
      put('cone', [0.032, 0.13], [0, 0, z - 0.03], light, undefined, true);
      put('cone', [0.032, 0.05], [0, 0, z + 0.06], light, [0, Math.PI, 0], true);
    }
    for (let i = 0; i < g.horns; i++) for (const s of [-1, 1]) put('cone', [0.012, 0.08], [s * 0.05, 0.03, -0.2 + i * 0.04], main, [0.9, s * -0.9, 0]);
    beads(-0.22, 0.032);
  }
  return { glow: light, parts, muzzle: [0, 0.02, tip] };
}
