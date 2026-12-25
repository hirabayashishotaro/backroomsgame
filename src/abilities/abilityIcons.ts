/**
 * The emblem of every ability, drawn (user design: no writing). Pure SVG text
 * in a 48 x 48 box, all in `currentColor`; each shows what the technique does.
 */
import type { PassiveId } from './passiveDefs';
import { bossPart, type AbilityId, type BaseAbility } from './abilityDefs';

// --- strokes and shapes ---
const s = (d: string, w = 2.6, o = 1) => `<path d="${d}" stroke-width="${w}" opacity="${o}"/>`;
const f = (d: string, o = 1) => `<path d="${d}" fill="currentColor" stroke="none" opacity="${o}"/>`;
const dot = (x: number, y: number, r: number, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" fill="currentColor" stroke="none" opacity="${o}"/>`;
const ring = (x: number, y: number, r: number, w = 2.6, o = 1) => `<circle cx="${x}" cy="${y}" r="${r}" stroke-width="${w}" opacity="${o}"/>`;
const oval = (x: number, y: number, a: number, b: number, w = 2.4, o = 1) => `<ellipse cx="${x}" cy="${y}" rx="${a}" ry="${b}" stroke-width="${w}" opacity="${o}"/>`;
/** A part drawn around (0, 0), put somewhere. */
const at = (x: number, y: number, part: string, turn = 0, k = 1) => `<g transform="translate(${x} ${y}) rotate(${turn}) scale(${k})">${part}</g>`;
const n = (v: number) => +v.toFixed(1);
const polar = (count: number, fn: (deg: number, x: number, y: number, i: number) => string, r = 1, from = 0) =>
  Array.from({ length: count }, (_, i) => {
    const deg = from + (i * 360) / count;
    const a = (deg * Math.PI) / 180;
    return fn(deg, n(24 + Math.sin(a) * r), n(24 - Math.cos(a) * r), i);
  }).join('');
const starPath = (points: number, r: number, q: number) =>
  'M' + Array.from({ length: points * 2 }, (_, i) => {
    const a = (i * Math.PI) / points;
    const l = i % 2 ? r * q : r;
    return `${n(Math.sin(a) * l)} ${n(-Math.cos(a) * l)}`;
  }).join('L') + 'Z';

// --- things (around 0, 0; long ones point up) ---
const star = f(starPath(5, 7, 0.45));
const spark = f(starPath(4, 7, 0.3));
const boom = f(starPath(9, 15, 0.6));
const sword = f('M0 -17L3 -12V5H-3V-12Z') + s('M-6 6H6M0 6V13', 2.8);
const blade = f('M0 -17Q5 -4 2 6H-2Q-1 -6 0 -17Z') + s('M-4 7H4M0 7V13', 2.6);
const bolt = f('M3 -16L-8 3H-1L-4 16L8 -4H1Z');
const bomb = dot(0, 3, 8) + s('M4 -5Q6 -11 11 -9', 2.2) + at(12, -10, spark, 0, 0.55);
const arrow = s('M0 12V-9M-7 -3L0 -11L7 -3', 3);
const spike = f('M0 -12L5 8H-5Z');
const coin = ring(0, 0, 7, 2.6) + f('M0 -4L3 0L0 4L-3 0Z');
const note = dot(-3, 6, 4) + s('M1 6V-9Q3 -4 8 -3', 2.4);
const hammer = f('M-11 -13H11V-2H-11Z') + s('M0 -2V15', 3.4);
const eye = s('M-15 0Q0 -14 15 0Q0 14 -15 0Z', 2.6) + dot(0, 0, 5);
const staff = s('M0 -18V18', 3.6) + s('M-3.6 -14H3.6M-3.6 14H3.6', 3);
const flame = f('M0 -12Q8 -3 6 4Q4 10 0 10Q-6 10 -6 3Q-6 -1 -2 -4Q0 -7 0 -12Z');
const fish = f('M-9 0Q-2 -7 6 0Q-2 7 -9 0Z') + f('M5 0L11 -5V5Z');
const card = f('M-5 -8H5V8H-5Z', 0.35) + s('M-5 -8H5V8H-5Z', 2) + f('M0 -4L3 0L0 4L-3 0Z');
const balloon = f('M0 -11Q8 -11 7 -3Q6 4 0 6Q-6 4 -7 -3Q-8 -11 0 -11Z') + s('M0 7Q-3 11 1 15', 1.8);
const man = dot(0, -10, 4.4) + f('M-5 -4H5L3.5 6H-3.5Z') + s('M-2 6L-4 14M2 6L4 14', 3);
const runner = dot(5, -11, 4.2) + s('M3 -5L-1 4L5 8L3 15M-1 4L-6 9L-12 8M3 -4L10 0M2 -4L-5 -5L-8 0', 3);
const horse = f('M-9 10V-1L-4 -12L-1 -9Q9 -4 11 3L7 7L1 3Q2 7 5 10Z');
const hoof = s('M-6 -8Q-9 8 0 8Q9 8 6 -8', 3.6);
const saucer = f('M-15 1Q0 -8 15 1Q0 8 -15 1Z') + s('M-6 -4Q0 -13 6 -4', 2.4);
const gun = f('M-13 -6H12V0H-2L-4 9H-11L-9 0H-13Z');
const rock = f('M-10 6L-12 -2L-6 -10L4 -11L11 -4L10 6L2 10Z');
const leg = dot(-6, -13, 4) + s('M-5 -8L-4 2L-8 14M-4 2L14 -4M-5 -7L-13 -3', 3.4);
const snow = s('M0 -11V11M-9.5 -5.5L9.5 5.5M-9.5 5.5L9.5 -5.5', 2.6) + s('M-3 -9L0 -6L3 -9M-3 9L0 6L3 9', 1.8);
const cross = ring(0, 0, 9, 2.4) + s('M0 -14V-5M0 14V5M-14 0H-5M14 0H5', 2.4);
const cloud = f('M-13 6Q-17 -2 -9 -4Q-7 -11 1 -9Q8 -10 9 -3Q16 -2 13 6Z');
const lines = (y: number[], x0 = 3, x1 = 14) => y.map((v, i) => s(`M${x0 + (i % 2) * 3} ${v}H${x1 + (i % 2) * 2}`, 2, 0.7)).join('');
const ground = s('M5 42H43', 2.6);
const arcs = (x: number, y: number, r: number[], w = 2.6) => r.map((q, i) => s(`M${n(x - q)} ${y}A${q} ${n(q * 0.45)} 0 0 1 ${n(x + q)} ${y}`, w, 1 - i * 0.22)).join('');
const swirl = 'M24 24Q28 19 31 25Q32 34 22 34Q11 32 12 21Q15 9 28 10Q41 13 40 27Q38 37 31 41';
const bigArc = 'M6 30Q10 7 34 8Q43 9 44 18Q34 13 25 17Q14 22 13 36Q8 36 6 30Z';

const BASE: Record<BaseAbility, string> = {
  dashcut: f('M8 38Q30 34 42 6Q43 30 18 41Z') + s('M4 24Q14 25 22 18M6 14Q14 15 20 10', 2.2, 0.75),
  bomb: at(26, 28, bomb, 0, 1.15) + s('M5 14Q12 6 20 11', 2, 0.6),
  lightning: at(24, 20, bolt, 0, 1.1) + s('M9 41H18M30 41H39', 2.6),
  quickshot: at(20, 28, gun, 0, 1.1) + lines([14, 19, 24], 36, 44),
  snipe: at(24, 24, cross, 0, 1.35) + dot(24, 24, 3),
  gale: ring(33, 24, 8, 2.8) + dot(33, 24, 3) + s('M4 15H20M8 24H20M4 33H20', 2.8),
  cyclone: s('M8 9H40M12 17H36M16 25H33M19 32H29M22 39H26', 3.6),
  quake: at(24, 15, s('M-4 -11V4H8Q9 9 4 9H-9V-11', 2.8)) + s('M6 31L14 31L18 37L24 30L29 38L34 31H42', 2.8) + s('M12 41H20M29 42H37', 2, 0.6),
  boulder: at(28, 20, rock, 0, 1.15) + s('M10 24L6 32M17 32L13 40M26 35L23 43', 2.4, 0.7),
  blast: at(24, 24, boom, 0, 1.35) + '<circle cx="24" cy="24" r="6" fill="#0a0904" stroke="none"/>' + dot(24, 24, 2.6),
  pounce: s('M9 40Q14 10 38 28', 2.6, 0.6) + f('M14 6Q22 20 18 34Q8 22 14 6Z') + f('M25 5Q32 19 28 33Q19 21 25 5Z') + f('M36 6Q42 20 37 34Q29 22 36 6Z'),
  grin: f('M6 22Q24 32 42 22Q38 42 24 42Q10 42 6 22Z') + '<path d="M13 26V35M19 28V40M24 28V41M29 28V40M35 26V35" stroke="#0a0904" stroke-width="2"/>' + dot(15, 13, 3.6) + dot(33, 13, 3.6),
  veil: s('M4 24Q24 6 44 24Q24 42 4 24Z', 2.6, 0.7) + dot(24, 24, 5, 0.7) + s('M9 41L39 7', 3.6),
  thread: s('M8 40L38 10', 2.2) + ring(38, 10, 4, 2.6) + s('M24 8Q28 20 40 24M15 14Q24 26 34 33', 1.6, 0.7) + at(12, 36, man, 40, 0.72),
  siphon: f('M34 8Q43 20 34 26Q25 20 34 8Z') + s('M28 26Q14 26 14 38M8 33L14 40L20 33', 3) + dot(24, 14, 2, 0.6) + dot(19, 20, 2, 0.6),
  blink: at(12, 26, man, 0, 0.85).replace('<g ', '<g opacity="0.35" ') + at(36, 26, man, 0, 1.05) + s('M19 25H26M23 21L27 25L23 29', 2.4),
  might: f('M8 38Q8 26 14 24L13 12Q13 7 19 8L24 9Q26 14 21 15L22 22Q32 16 39 24Q44 34 34 39Q20 43 8 38Z'),
  haste: at(27, 24, runner, 0, 1.25) + lines([14, 22, 30], 2, 10),
  ward: s('M24 5L40 11Q41 32 24 43Q7 32 8 11Z', 3) + f('M24 12L34 16Q34 29 24 36Z', 0.7),
  mend: f('M24 41Q4 27 8 15Q13 5 24 14Q35 5 40 15Q44 27 24 41Z') + '<path d="M24 18V32M17 25H31" stroke="#0a0904" stroke-width="4"/>',
  stasis: s('M12 6H36M12 42H36M14 7Q14 17 24 24Q34 17 34 7M14 41Q14 31 24 24Q34 31 34 41', 2.8) + f('M18 40Q24 31 30 40Z') + f('M18 13H30L24 20Z', 0.8),
  skystep: at(24, 17, arrow, 0, 1.15) + s('M22 31Q10 28 6 34Q14 40 22 37M26 31Q38 28 42 34Q34 40 26 37', 2.6),
  starfall: at(33, 32, star, 0, 1.2) + at(15, 26, star, 0, 0.8) + at(29, 13, star, 0, 0.6) + s('M26 22L18 8M10 18L6 9M25 7L23 3', 2.2, 0.65),
};

/** The passives (no ring of time about them: always at work). */
const PASSIVE_ART: Record<PassiveId, string> = {
  hover: at(24, 17, man, 0, 1) + s('M10 38Q17 33 24 38T38 38', 2.6) + s('M15 44Q20 41 24 44T33 44', 2, 0.6) + ring(24, 7, 6.6, 1.8, 0.7),
  wallwalk: f('M38 4H46V44H38Z', 0.8) + at(24, 27, runner, -52, 0.95) + s('M34 10V22M34 28V38', 2, 0.6) + at(11, 11, arrow, 0, 0.55),
  siphon: f('M30 6Q41 20 30 27Q19 20 30 6Z') + s('M22 30Q13 32 13 41M7 35L13 42L19 35', 3) + s('M37 30V40M32 35H42', 3),
  swift: f('M8 30V19Q14 24 20 17L31 27Q42 28 43 34V36H8Z') + s('M8 41H43', 3) + s('M4 12H15M2 18H6', 2, 0.6) + '<path d="M20 22L24 26M25 20L29 24" stroke="#0a0904" stroke-width="2"/>',
  softfall: at(24, 12, man, 0, 0.8) + s('M24 27V33M20 30L24 34L28 30', 2.4) + f('M8 42Q8 35 15 36Q18 32 24 35Q30 32 33 36Q40 35 40 42Z'),
  insight: f('M4 24Q24 4 44 24Q24 44 4 24Z', 0.35) + s('M4 24Q24 4 44 24Q24 44 4 24Z', 2.6) + f('M24 16A8 8 0 1 0 24 32A8 8 0 1 0 24 16Z') + '<path d="M37 5L11 43" stroke="#0a0904" stroke-width="6"/>' + s('M37 5L11 43', 2.8),
  calm: f('M24 42Q5 28 8 16Q12 6 24 15Q36 6 40 16Q43 28 24 42Z', 0.4) + s('M4 26H15L19 20L24 32L28 26H44', 2.8),
  fists: at(15, 25, f('M-8 8Q-9 -3 -4 -5V-11Q0 -14 2 -9L6 -8Q9 -3 9 4Q5 11 -3 11Z'), -8, 1.05) + at(34, 25, f('M8 8Q9 -3 4 -5V-11Q0 -14 -2 -9L-6 -8Q-9 -3 -9 4Q-5 11 3 11Z'), 8, 1.05) + s('M24 4V10M16 5L18 10M32 5L30 10', 2.2, 0.7),
};
export const passiveIcon = (id: PassiveId): string => `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round">${PASSIVE_ART[id]}</svg>`;

/** The bosses' own techniques, then those random bosses share. */
const MOVES: Record<string, string> = {
  // saint
  'saint/stars': [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5].map((i) => at(n(24 + i * 7.2), n(14 + i * i * 2.6), star, 0, 0.62)).join('') + at(24, 34, star, 0, 1),
  'saint/sweep': f(bigArc) + at(33, 34, sword, 55, 0.7),
  'saint/thrust': at(27, 24, sword, 90, 1.15) + lines([13, 35], 8, 28),
  'saint/rain': at(12, 20, sword, 180, 0.8) + at(25, 28, sword, 180, 0.95) + at(38, 17, sword, 180, 0.75),
  'saint/gaze': at(24, 17, eye, 0, 1.05) + s('M20 26L10 43M28 26L38 43', 3) + s('M24 28V38', 2, 0.6),
  'saint/veil': s('M7 7H41', 3) + f('M9 9H22Q23 26 9 40Z') + f('M39 9H26Q25 26 39 40Z') + dot(24, 31, 2.6, 0.7),
  'saint/starfall': polar(8, (_, x, y) => at(x, y, star, 0, 0.6), 16) + ring(24, 24, 7, 2.2, 0.7),
  'saint/judgement': f('M20 4H28V16H42V24H28V44H20V24H6V16H20Z') + s('M9 7L13 11M39 7L35 11M9 35L13 31M39 35L35 31', 2.4, 0.7),
  // drifter
  'drifter/charge': at(28, 24, fish, 180, 1.55) + lines([12, 24, 36], 1, 9),
  'drifter/breach': at(24, 17, fish, 140, 1.2) + s('M5 38Q10 32 15 38T25 38T35 38T44 38', 2.8) + s('M14 29L10 24M34 30L38 25', 2, 0.7),
  'drifter/sonar': at(9, 24, fish, 180, 0.75) + s('M20 16Q25 24 20 32M28 11Q36 24 28 37M36 6Q47 24 36 42', 2.8),
  'drifter/ribs': [-40, -20, 0, 20, 40].map((a) => `<g transform="rotate(${a} 24 44)">${f('M24 5L26.5 14V32H21.5V14Z')}</g>`).join(''),
  'drifter/tail': s('M8 38Q22 38 26 25', 4) + f('M26 27Q18 14 24 5Q30 11 29 17Q36 13 43 17Q40 27 26 27Z') + s('M34 32Q32 40 24 43', 2.2, 0.7),
  'drifter/boneyard': ground + [[10, 1], [19, 1.5], [29, 1.15], [38, 1.6]].map(([x, k]) => at(x, n(42 - 8 * k), s('M0 8V-9', 3.6) + dot(-2.4, -10, 2.8) + dot(2.4, -10, 2.8), 0, k)).join(''),
  'drifter/whirl': s(swirl, 3.4),
  'drifter/shoal': at(15, 13, fish, 180, 0.85) + at(33, 19, fish, 180, 0.95) + at(14, 27, fish, 180, 0.8) + at(31, 36, fish, 180, 0.85),
  // clown
  'clown/juggle': at(10, 24, bomb, 0, 0.62) + at(24, 11, bomb, 0, 0.62) + at(37, 24, bomb, 0, 0.62) + s('M12 42Q16 36 20 41M28 41Q32 36 36 42', 3),
  'clown/bounce': s('M4 41Q10 12 18 41Q26 6 36 32', 2.4, 0.65) + dot(38, 34, 7) + s('M5 42H43', 2),
  'clown/hammer': at(26, 21, hammer, -35, 1.15) + s('M5 41H20M8 34L4 30M14 32L13 27', 2.4),
  'clown/cards': polar(5, (d, x, y) => at(x, y, card, d + 25, 0.85), 14),
  'clown/boxes': s('M10 27H38V43H10Z', 2.8) + s('M24 26L17 22L31 18L17 14L24 11', 2.4) + dot(24, 7, 5) + s('M24 31V39M20 35H28', 2, 0.7),
  'clown/roll': ring(24, 32, 11, 2.8) + s('M14 28Q24 34 34 28M24 21Q19 32 24 43', 2) + at(24, 12, man, 0, 0.62),
  'clown/balloons': at(14, 20, balloon, -8, 1) + at(31, 17, balloon, 8, 1.15) + s('M35 36L41 34M37 41L43 43M31 38L29 44', 2.2),
  'clown/spotlight': f('M19 4H29L31 11H17Z') + f('M18 12H30L43 39H5Z', 0.35) + oval(24, 39, 19, 4.4) + dot(24, 34, 3),
  // piper
  'piper/notes': at(12, 28, note) + at(25, 20, note, 0, 1.1) + at(38, 13, note, 0, 0.9) + s('M6 42Q18 36 28 39T44 32', 2, 0.6),
  'piper/stamp': f('M15 5H27V22L38 26V31H15Z') + arcs(24, 42, [12, 20], 2.6),
  'piper/spiral': s(swirl, 2.4, 0.7) + at(24, 24, note, 0, 1.3),
  'piper/kick': at(20, 25, leg, 0, 1.2) + s('M40 32Q36 42 24 43', 2.6, 0.75),
  'piper/lure': s('M8 9L28 21', 5) + s('M31 27Q44 27 42 38Q34 46 28 38Q29 33 34 35', 2.6) + dot(13, 12, 1.5) + at(12, 32, arrow, 45, 0.7),
  'piper/mosaic': [0, 1, 2].flatMap((i) => [0, 1, 2].map((j) => f(`M${7 + i * 12} ${7 + j * 12}h10v10h-10Z`, (i + j) % 2 ? 0.3 : 1))).join(''),
  'piper/vault': s('M5 40Q22 -8 42 34', 2.6, 0.65) + at(24, 19, runner, -12, 0.95) + s('M34 40H44', 2.8),
  'piper/horn': f('M4 21L30 12Q40 6 43 6V42Q40 42 30 36L4 27Z', 0.3) + s('M4 24L27 24', 4.5) + s('M33 15Q38 24 33 33M40 9Q47 24 40 39', 2.8),
  // surfer
  'surfer/abyss': dot(24, 24, 13) + oval(24, 24, 21, 6, 2.4) + '<circle cx="24" cy="24" r="6" fill="#0a0904" stroke="none"/>',
  'surfer/carve': f('M7 36Q24 28 43 31Q32 42 7 36Z') + s('M4 26L14 15L20 24L31 9L37 19', 3),
  'surfer/spray': at(12, 15, coin, 0, 0.85) + at(28, 10, coin, 0, 0.75) + at(38, 24, coin, 0, 0.9) + at(21, 27, coin) + s('M13 26V33M29 20V25M38 34V41M22 38V44', 2, 0.6),
  'surfer/boost': dot(24, 24, 9) + polar(8, (d, x, y) => at(x, y, s('M0 -4V4', 3.2), d), 17),
  'surfer/cutback': s('M8 14H27Q41 15 40 27Q38 38 24 38H16M22 31L14 38L22 45', 3.4),
  'surfer/cutter': at(31, 24, coin, 0, 1.5) + polar(8, (d) => `<g transform="translate(7 0)">${`<g transform="rotate(${d} 24 24)">${f('M22 11L24 6L27 11Z')}</g>`}</g>`, 1) + lines([16, 24, 32], 2, 13),
  'surfer/aerial': s('M12 36Q4 8 25 8Q43 10 38 26Q31 35 24 27', 2.8) + s('M18 29L24 26L27 33', 2.8) + f('M9 41Q24 34 41 40Q28 46 9 41Z'),
  'surfer/tsunami': f('M3 42Q8 9 30 8Q43 9 43 21Q36 13 29 19Q22 27 31 34Q38 38 45 38V42Z') + dot(38, 28, 2.2, 0.8),
  'surfer/orbs': [[14, 14, 6], [34, 12, 4.5], [30, 31, 7], [12, 34, 4.5]].map(([x, y, r]) => dot(x, y, r) + oval(x, y, r + 4, 2.4, 1.8, 0.8)).join(''),
  // gunner
  'gunner/burst': at(25, 24, runner, 0, 1.1) + s('M37 24H45M36 18L43 15M36 30L43 33', 2.4) + lines([15, 33], 2, 9),
  'gunner/suppress': at(11, 33, gun, 0, 0.8) + s('M22 28L44 6M23 31L45 18M23 34L45 32M22 37L41 44', 2.4),
  'gunner/skim': f('M6 38Q22 30 26 20Q30 8 44 8Q34 16 34 26Q30 40 6 38Z') + dot(40, 20, 2.4) + dot(37, 32, 2) + dot(10, 28, 2),
  'gunner/chasers': at(31, 23, bomb, 0, 1.1) + s('M26 34L22 41M35 34L38 41', 3) + s('M4 28H12M7 35H14', 2.2, 0.7),
  'gunner/bubbles': ring(17, 28, 12, 2.6) + ring(36, 15, 8, 2.4) + ring(37, 37, 5, 2.2) + s('M10 26Q11 20 17 19M31 13Q32 10 35 9', 2.2, 0.8),
  'gunner/flank': at(24, 20, man, 0, 0.9).replace('<g ', '<g opacity="0.45" ') + s('M6 14Q4 42 24 42Q42 42 41 20M34 25L41 17L46 26', 3),
  'gunner/flip': s('M8 36Q2 8 24 7Q45 8 41 32M34 26L41 34L46 24', 2.8) + at(23, 25, gun, 0, 0.9),
  'gunner/dive': at(24, 16, man, 180, 0.95) + at(24, 36, boom, 0, 0.45) + s('M12 5V18M36 5V18', 2.4, 0.7) + arcs(24, 43, [17]),
  'gunner/saucer': at(24, 14, saucer, 0, 1.15) + at(12, 33, bomb, 0, 0.55) + at(25, 38, bomb, 0, 0.55) + at(37, 32, bomb, 0, 0.55),
  'gunner/strafe': at(28, 14, saucer, 0, 1.05) + lines([10, 18], 1, 8) + s('M20 23L14 41M28 23L25 43M36 23L36 41', 2.6),
  // sage
  // shade
  'shade/pistol': at(20, 27, gun, 0, 1.15) + s('M36 13H45M36 20H45M36 27H45', 2.8),
  'shade/shotgun': f('M3 21H19V27H11L8 33H3Z') + s('M22 24H26M24 18L43 7M25 21L45 16M25 24H46M25 27L45 32M24 30L43 41', 2.6),
  'shade/rocket': at(17, 31, f('M-5 13V-6Q-4 -13 0 -17Q4 -13 5 -6V13Z') + f('M-5 5L-10 14H-5ZM5 5L10 14H5Z'), 45, 0.95) + at(37, 12, boom, 0, 0.55) + s('M4 36L9 31M12 44L17 39', 2.4, 0.7),
  'shade/staff': s('M7 43L21 17', 4) + ring(23, 12, 6, 2.6) + dot(23, 12, 2.6) + at(37, 29, bolt, 0, 0.95),
  'shade/dashcut': s('M4 40L44 8', 4) + f('M44 8L30 12L38 20Z') + at(17, 15, runner, 0, 0.72) + s('M24 42L40 28M34 43L44 34', 2.4, 0.7),
  'shade/blink': at(12, 25, man, 0, 0.85).replace('<g ', '<g opacity="0.35" ') + at(36, 25, man, 0, 0.95) + at(24, 24, spark, 0, 0.9) + s('M19 8H29M19 41H29', 2.2, 0.6),
  'shade/skystep': at(24, 17, man, 0, 0.9) + s('M15 43V34M24 46V35M33 43V34', 3) + s('M8 20L13 13L18 20M30 20L35 13L40 20', 2.6, 0.7),
  'shade/combo': at(24, 24, sword, 45, 1.1) + s('M6 14Q8 5 18 5M42 34Q40 43 30 43M5 24Q4 40 18 43', 2.8),
  'shade/blades': s('M10 7Q26 24 10 41', 4) + s('M23 10Q37 24 23 38', 3.2, 0.8) + s('M35 14Q46 24 35 34', 2.6, 0.6),
  // griffin
  'griffin/fireball': dot(31, 17, 8) + ring(31, 17, 11.5, 2, 0.5) + s('M23 25L8 40M20 15L5 24M33 28L25 43', 3, 0.85),
  'griffin/sun': dot(24, 15, 8) + polar(10, (d, x, y) => at(x, y - 9, s('M0 -2V2', 2.6), d), 13) + s('M14 44L19 32M34 44L29 32M19 32Q24 28 29 32', 3),
  'griffin/talons': f('M8 5Q22 18 17 43Q12 24 5 12Z') + f('M21 4Q35 18 29 45Q25 24 17 10Z') + f('M34 5Q47 19 41 42Q38 24 30 11Z'),
  'griffin/rake': [10, 24, 38].map((x, i) => at(x, 34 - (i % 2) * 4, flame, 0, 0.85)).join('') + s('M6 14L12 4M20 12L26 2M34 14L40 4', 3),
  'griffin/breath': f('M4 15Q12 8 18 16L15 24Q6 25 4 15Z') + f('M18 18Q32 4 45 8Q38 14 45 20Q37 23 44 31Q36 30 38 40Q24 34 16 23Z', 0.9),
  'griffin/feathers': [-42, 0, 42].map((d) => at(24, 42, f('M0 -40Q7 -28 3 -14H-3Q-7 -28 0 -40Z') + s('M0 -14V-6', 2.4), d)).join(''),
  'griffin/skyfire': f('M24 19Q14 4 3 8Q7 20 19 23L24 27L29 23Q41 20 45 8Q34 4 24 19Z') + dot(12, 36, 3.6) + dot(24, 41, 3.6) + dot(36, 36, 3.6),
  'griffin/stoop': f('M24 34L17 20L8 5Q19 8 24 18Q29 8 40 5L31 20Z') + s('M7 42Q24 32 41 42', 2.8) + s('M15 46L20 40M33 46L28 40', 2.2, 0.7),
  'griffin/flyby': f('M46 14L29 19Q22 7 9 5Q13 17 22 21L14 25L30 25Z') + [8, 20, 32].map((x) => at(x, 38, flame, 0, 0.62)).join(''),
  'griffin/coronation': f('M9 40L6 19L16 28L24 14L32 28L42 19L39 40Z') + [[6, 11], [24, 6], [42, 11]].map(([x, y]) => at(x, y, flame, 0, 0.42)).join(''),
  // emperor
  'emperor/spear': f('M4 44L15 23L25 33Z') + s('M18 30L31 17L41 21', 6) + dot(39, 8, 5) + s('M5 26L10 14M22 45L34 40', 2.4, 0.7),
  'emperor/counter': s('M12 40L30 14M36 40L18 14', 6) + s('M4 8L9 17L4 22L9 31M44 8L39 17L44 22L39 31', 2.8) + dot(24, 7, 3.6),
  'emperor/fist': f('M4 19Q4 12 11 12H24Q30 12 30 19V29Q30 35 24 35H11Q4 35 4 29Z') + s('M36 10Q46 23 36 37', 4) + s('M11 41H23', 3, 0.7) + dot(17, 5, 3),
  'emperor/palms': f('M9 24V10Q9 7 11.5 7Q14 7 14 10V6Q14 3 16.5 3Q19 3 19 6V9Q21 6 23.5 9V26Q23 36 16 36Q8 35 3 25Q4 21 9 24Z') + at(23, 11, f('M9 24V10Q9 7 11.5 7Q14 7 14 10V6Q14 3 16.5 3Q19 3 19 6V9Q21 6 23.5 9V26Q23 36 16 36Q8 35 3 25Q4 21 9 24Z', 0.55)),
  'emperor/gates': polar(8, (d, x, y) => at(x, y, f('M0 6L-4 -3H4Z'), d), 18) + dot(24, 24, 5),
  'emperor/blackbolt': ring(24, 13, 9, 3) + dot(24, 13, 4) + f('M27 24L16 37H23L20 47L33 32H26L30 24Z'),
  'emperor/sleeves': f('M22 10Q8 8 3 21Q8 19 10 26Q17 18 22 21Z') + f('M26 38Q40 40 45 27Q40 29 38 22Q31 30 26 27Z') + dot(24, 24, 4.5) + s('M33 8Q41 11 43 18M15 40Q7 37 5 30', 2.4, 0.7),
  'emperor/beads': s('M5 7H43', 4) + [10, 19.3, 28.6, 38].map((x, i) => [16, 25, 34, 42].slice(0, i % 2 ? 4 : 3).map((y) => dot(x, y, 3.1)).join('')).join(''),
  'emperor/fret': s('M42 42H6V6H42V32H16V16H32V23H24', 4),
  'emperor/mandate': f('M9 20H39V34H9Z') + s('M24 20V11', 5) + dot(24, 8, 5) + s('M5 42H43', 4) + s('M4 26V34M44 26V34', 2.6, 0.7),
  'shade/onslaught': at(24, 24, man, 0, 0.8) + s('M4 10L44 38M4 38L44 10M24 2V9M24 41V46', 2.8) + ring(24, 24, 20, 2, 0.5),
  'sage/chain': at(24, 24, staff, 45, 1) + at(24, 24, staff, -45, 1) + ring(24, 24, 19, 2, 0.6),
  'sage/slam': at(29, 20, staff, 40, 0.95) + s('M8 26Q6 8 22 6', 2.6, 0.7) + at(16, 38, boom, 0, 0.45) + s('M27 42H43', 2.6),
  'sage/thrust': s('M3 24H36', 5) + f('M35 15L46 24L35 33Z') + s('M8 15V33M15 17V31', 2.6),
  'sage/sweep': s('M4 31L44 17', 4.6) + oval(24, 24, 20, 9, 2.2, 0.6) + dot(24, 24, 5),
  'sage/flash': f('M3 27L45 5L22 26L45 23L4 43L20 31Z'),
  'sage/pillar': f('M19 6H29V42H19Z') + s('M15 6H33M15 42H33', 3.4) + s('M8 14V28M40 14V28M8 34V38M40 34V38', 2.4, 0.7),
  'sage/ring': polar(8, (d, x, y) => at(x, y, flame, 0, d % 90 ? 0.62 : 0.72), 16),
  'sage/cloud': at(24, 33, cloud, 0, 1.25) + at(25, 14, runner, 0, 0.8),
  'sage/doubles': at(11, 27, man, 0, 0.85).replace('<g ', '<g opacity="0.4" ') + at(37, 27, man, 0, 0.85).replace('<g ', '<g opacity="0.4" ') + at(24, 24, man, 0, 1.25),
  'sage/golden': at(24, 27, man, 0, 1.1) + polar(9, (d, x, y) => at(x, y, s('M0 -3.5V3.5', 2.6), d), 19),
  // elder
  'elder/gallop': at(30, 20, horse, 0, 1.15) + at(12, 34, bolt, 60, 0.72) + lines([10, 17], 3, 13),
  'elder/trample': at(15, 14, hoof, 0, 0.95) + at(33, 14, hoof, 0, 0.95) + s('M6 34L15 32L20 40L26 31L32 41L36 33L43 34', 2.8),
  'elder/buck': at(33, 15, hoof, 90, 0.9) + at(33, 34, hoof, 90, 0.9) + s('M5 12L20 15M3 24H18M5 36L20 34', 3),
  'elder/skyrun': at(25, 15, horse, 0, 0.95) + at(11, 35, bolt, 0, 0.65) + at(25, 37, bolt, 0, 0.6) + at(38, 34, bolt, 0, 0.65),
  'elder/iai': at(16, 32, blade, 40, 0.95) + s('M16 6Q38 6 43 26M22 14Q35 15 38 30', 2.6),
  'elder/afterglow': s('M6 38L40 8', 4) + s('M10 44L45 14M3 31L34 4', 2, 0.6) + ring(37, 37, 7, 2.2) + s('M37 33V37L40 39', 2),
  'elder/frost': at(16, 16, snow, 0, 0.95) + at(21, 38, spike, 0, 0.55) + at(30, 34, spike, 0, 0.8) + at(39, 29, spike, 0, 1.1) + s('M14 43H44', 2.4),
  'elder/dice': s('M7 7H41V41H7Z', 2.4, 0.7) + s('M18 3V45M30 3V45M3 18H45M3 30H45', 2.6) + f('M19 19H29V29H19Z'),
  'elder/cleave': at(24, 16, blade, 180, 1) + f('M6 43Q7 26 21 26L23 43Z') + f('M42 43Q41 26 27 26L25 43Z'),
  'elder/thousand': [[4, 12, 44, 30], [6, 34, 42, 8], [12, 44, 24, 3], [3, 24, 45, 22], [30, 44, 38, 5], [8, 6, 40, 42]].map(([a, b, c, d], i) => s(`M${a} ${b}L${c} ${d}`, i % 2 ? 1.8 : 2.8)).join(''),
  // shared by random bosses
  volley: [[8, 34], [19, 27], [30, 20], [41, 13]].map(([x, y], i) => dot(x, y, 3 + i * 0.8)).join('') + s('M5 44L14 38M16 42L27 34M29 38L39 29', 2, 0.6),
  fan: [-38, -19, 0, 19, 38].map((a) => `<g transform="rotate(${a} 24 42)">${dot(24, 10, 3.6)}${s('M24 18V29', 2.2, 0.65)}</g>`).join('') + dot(24, 41, 4),
  spiral: Array.from({ length: 11 }, (_, i) => dot(n(24 + Math.cos(i * 0.72) * (2 + i * 1.8)), n(24 + Math.sin(i * 0.72) * (2 + i * 1.8)), n(1.6 + i * 0.24))).join(''),
  bloom: polar(8, (d, x, y) => at(x, y, f('M0 -8Q5 0 0 7Q-5 0 0 -8Z'), d), 14) + dot(24, 24, 4),
  rain: [[10, 12], [24, 20], [38, 11], [15, 33], [33, 34]].map(([x, y]) => at(x, y, f('M0 -9Q6 1 4 4Q0 9 -4 4Q-6 1 0 -9Z'), 0, 0.95)).join(''),
  spikes: ground + at(9, 37, spike, 0, 0.6) + at(18, 34, spike, 0, 0.95) + at(29, 30, spike, 0, 1.4) + at(40, 34, spike, 0, 0.95),
  tiles: f('M24 26L42 34L24 43L6 34Z', 0.35) + s('M24 26L42 34L24 43L6 34Z', 2.2) + f('M24 8L37 14L24 21L11 14Z') + s('M11 19V25M37 19V25M24 25V31', 2.2, 0.75),
  lanes: f('M5 4H12V44H5ZM20.5 4H27.5V44H20.5ZM36 4H43V44H36Z') + s('M16 10V38M32 10V38', 1.6, 0.6),
  sweep: f(bigArc) + s('M20 42Q36 40 42 28M36 28L43 26L45 33', 2.6),
  slam: f('M13 6H35V22H13Z') + s('M8 14V22M40 14V22', 2.4, 0.7) + s('M6 34L14 32L20 39L25 30L31 40L35 32L42 34', 2.8),
  spin: s('M39 15A17 17 0 0 0 8 19M9 33A17 17 0 0 0 40 29', 3.6) + f('M42 6V18H31Z') + f('M6 42V30H17Z') + dot(24, 24, 5),
  charge: f('M22 9L45 24L22 39L27 24Z') + lines([14, 21, 28, 35], 2, 16),
  leap: s('M6 40Q18 -4 38 30', 3) + f('M31 27L44 24L40 38Z') + s('M6 43H16M32 43H44', 2.6),
  blink: ring(24, 24, 17, 2.4, 0.5).replace('/>', ' stroke-dasharray="4 6"/>') + at(24, 25, man, 0, 1.1).replace('<g ', '<g opacity="0.55" ') + s('M8 8L14 14M40 8L34 14M8 40L14 34M40 40L34 34', 2.6),
  beam: dot(10, 24, 7) + f('M14 20L45 11V37L14 28Z', 0.45) + s('M16 24H45', 3.6),
  vortex: ring(24, 24, 4, 3) + polar(4, (d, x, y) => at(x, y, s('M0 -5V5M-5 0L0 6L5 0', 2.8), d), 15),
  pulses: ring(24, 24, 5, 3) + ring(24, 24, 12, 2.6, 0.8) + ring(24, 24, 19, 2.2, 0.55),
  lob: dot(31, 17, 11) + s('M20 26L6 42M15 18L5 28M31 31L20 43', 2.6, 0.7),
  frenzy: at(24, 26, flame, 0, 1.7) + s('M8 18V30M40 18V30M8 36V37M40 36V37', 2.8, 0.75),
  seekers: ring(35, 14, 7, 2.4) + dot(35, 14, 2.4) + s('M6 40Q8 22 24 20M20 43Q20 32 29 26M5 25Q12 10 25 11', 2.2, 0.75) + dot(6, 40, 3.4) + dot(20, 43, 3.4) + dot(5, 25, 3.4),
  wall: f('M27 5H37V43H27Z') + s('M4 13H20M4 24H20M4 35H20M16 9L21 13L16 17M16 20L21 24L16 28M16 31L21 35L16 39', 2.4) + s('M42 9V39', 2.4, 0.6),
  star: polar(8, (d) => `<g transform="rotate(${d} 24 24)">${f(d % 90 ? 'M22.6 20L24 9L25.4 20Z' : 'M21.4 20L24 2L26.6 20Z')}</g>`) + dot(24, 24, 5),
  storm: at(24, 14, cloud, 0, 1.15) + at(24, 33, bolt, 0, 0.75) + s('M12 26L9 34M15 34L12 42M38 26L35 34M37 37L35 43', 2.6),
};
const PLAIN = 'saint drifter clown piper surfer gunner sage elder shade griffin emperor'.split(' ');

/** The drawing's inside, or null if there is none for it. */
export function iconArt(id: AbilityId): string | null {
  if (Object.hasOwn(BASE, id)) return BASE[id as BaseAbility];
  const b = bossPart(id);
  if (!b) return null;
  return MOVES[PLAIN.includes(b.boss) ? `${b.boss}/${b.move}` : b.move] ?? null;
}

/** The whole emblem as SVG (fills its box; coloured by the CSS colour around it). */
export const abilityIcon = (id: AbilityId): string =>
  `<svg viewBox="0 0 48 48" width="100%" height="100%" fill="none" stroke="currentColor" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconArt(id) ?? at(24, 24, spark, 0, 2)}</svg>`;
