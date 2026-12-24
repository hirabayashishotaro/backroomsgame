/**
 * The sound of a perfect guard: one short "tan", modelled on a hit measured in
 * a recording the user supplied. Three layers: a low thump, a round tone that
 * rises and falls (odd overtones), and a dry rasp that stops dead after 0.3 s.
 * Pure (samples only), so it can be tested.
 */
import { Rng } from '../core/rng';

export const PARRY_LEN = 0.36;
/** The tone's pitch over time (s, Hz) and its loudness. */
const PITCH: Array<[number, number]> = [[0, 360], [0.04, 388], [0.055, 425], [0.07, 451], [0.085, 454], [0.1, 446], [0.115, 432], [0.13, 401], [0.15, 350]];
const SWELL: Array<[number, number]> = [[0, 0.1], [0.025, 0.2], [0.04, 0.5], [0.055, 0.8], [0.07, 1], [0.085, 0.98], [0.1, 0.83], [0.115, 0.8], [0.13, 0.5], [0.15, 0.15], [0.18, 0]];
const THUMP: Array<[number, number]> = [[0, 0], [0.006, 1], [0.045, 0.95], [0.07, 0.6], [0.12, 0.5], [0.16, 0.22], [0.27, 0.16], [0.34, 0]];
/** The rasp: band centre (Hz), Q, loudness at the start and at the end. */
const RASP: Array<[number, number, number, number]> = [
  [480, 1.2, 0.36, 0.16],
  [850, 1.2, 0.45, 0.22],
  [1500, 2, 0.26, 0.15],
  [2350, 2.4, 0.4, 0.4],
  [2900, 4, 0.22, 0.62],
  [4200, 2, 0.27, 0.2],
  [6900, 2.2, 0.1, 0.06],
];

function at(line: Array<[number, number]>, t: number): number {
  if (t <= line[0][0]) return line[0][1];
  for (let i = 1; i < line.length; i++) {
    const [b, w] = line[i];
    if (t < b) {
      const [a, v] = line[i - 1];
      return v + ((w - v) * (t - a)) / (b - a);
    }
  }
  return line[line.length - 1][1];
}

/** One hit, peak 1. */
export function parrySamples(rate: number): Float32Array {
  const n = Math.ceil(PARRY_LEN * rate);
  const out = new Float32Array(n);
  const rng = new Rng(0x7a9);
  const bands = RASP.map(([f, q, g0, g1]) => {
    // Band-pass biquad, evened out so that each band's loudness is its own number.
    const w = (2 * Math.PI * f) / rate;
    const al = Math.sin(w) / (2 * q);
    const even = 1 / Math.sqrt(((f / q) * Math.PI) / rate);
    return { b: (al / (1 + al)) * even, a1: (-2 * Math.cos(w)) / (1 + al), a2: (1 - al) / (1 + al), g0, g1, x1: 0, x2: 0, y1: 0, y2: 0 };
  });
  let low = 0;
  let mid = 0;
  let soft = 0; // a gentle low-pass over the rasp: nothing shrill
  const lp = 1 - Math.exp((-2 * Math.PI * 5000) / rate);
  for (let i = -Math.round(0.02 * rate); i < n; i++) {
    const t = i / rate;
    const x = (rng.float() * 2 - 1) * 1.73; // rms 1
    const gate = t < 0 ? 0 : Math.min(1, t / 0.003) * (t < 0.28 ? 1 : Math.exp(-(t - 0.28) / 0.012));
    let rasp = 0;
    for (const b of bands) {
      const y = b.b * (x - b.x2) - b.a1 * b.y1 - b.a2 * b.y2;
      b.x2 = b.x1;
      b.x1 = x;
      b.y2 = b.y1;
      b.y1 = y;
      rasp += y * (b.g0 + (b.g1 - b.g0) * Math.max(0, Math.min(1, t / 0.25)));
    }
    soft += lp * (rasp - soft);
    if (t < 0) continue;
    low += (2 * Math.PI * (138 + 62 * Math.exp(-t / 0.045))) / rate;
    mid += (2 * Math.PI * at(PITCH, t)) / rate;
    const tone = Math.sin(mid) + Math.sin(3 * mid) * 0.17 + Math.sin(5 * mid) * 0.09;
    out[i] = Math.sin(low) * at(THUMP, t) * 1.7 + tone * at(SWELL, t) * 1.85 + soft * gate * 0.6;
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}
