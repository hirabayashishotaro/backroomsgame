/**
 * The sound of a perfect guard: "pa-kiiin". Two strikes of metal, modelled on
 * one measured in a recording the user supplied: a dense clang around
 * 1.4-1.9 kHz, and 0.2 s later a clear one whose partials ring on for a
 * second. Only steady partials (a gliding tone sounds like a voice).
 * Pure (samples only), so it can be tested.
 */
import { Rng } from '../core/rng';

export const PARRY_LEN = 1.7;
/** When the second strike lands. */
export const PARRY_RING = 0.2;
/** Frequency (Hz), loudness, time to fall to a third (s). */
type Partial = [number, number, number];
const CLANG: Partial[] = [
  [715, 0.6, 0.12], [1046, 0.55, 0.16], [1429, 1, 0.28], [1498, 0.8, 0.22], [1669, 0.65, 0.26], [1814, 0.8, 0.26], [1889, 0.95, 0.28], [2155, 0.5, 0.2],
  [2494, 0.45, 0.22], [2744, 0.7, 0.24], [3300, 0.55, 0.2], [4920, 0.45, 0.2], [6700, 0.35, 0.18],
];
const RING: Partial[] = [
  [1046, 0.45, 0.2], [1390, 0.55, 0.22], [2025, 1, 0.42], [2031, 0.45, 0.5], [2448, 0.7, 0.4], [3265, 0.95, 0.5], [3344, 0.5, 0.32], [4141, 0.42, 0.42],
  [4807, 0.35, 0.4], [4910, 0.42, 0.5], [5006, 0.5, 0.36], [6636, 0.3, 0.36], [6748, 0.3, 0.3], [8376, 0.1, 0.15],
];

/** Both strikes, peak 1. */
export function parrySamples(rate: number): Float32Array {
  const n = Math.ceil(PARRY_LEN * rate);
  const out = new Float32Array(n);
  const rng = new Rng(0x7a9);
  const strike = (from: number, partials: Partial[], gain: number, tick: number): void => {
    const i0 = Math.round(from * rate);
    for (const [f, a, tau] of partials) {
      const ph = rng.float() * Math.PI * 2;
      for (let i = i0; i < n; i++) {
        const t = (i - i0) / rate;
        out[i] += Math.sin(2 * Math.PI * f * t + ph) * a * gain * Math.min(1, t / 0.0012) * Math.exp(-t / tau);
      }
    }
    // The contact itself: a few milliseconds of dull noise.
    let y = 0;
    const lp = 1 - Math.exp((-2 * Math.PI * 3200) / rate);
    for (let i = i0; i < Math.min(n, i0 + Math.round(0.03 * rate)); i++) {
      y += lp * (rng.float() * 2 - 1 - y);
      out[i] += y * tick * Math.exp(-(i - i0) / rate / 0.005);
    }
  };
  strike(0, CLANG, 0.75, 5);
  strike(PARRY_RING, RING, 0.75, 4);
  const tail = Math.round(0.15 * rate);
  for (let i = 0; i < tail; i++) out[n - 1 - i] *= i / tail;
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}
