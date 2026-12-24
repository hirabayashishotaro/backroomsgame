/**
 * The sound of a perfect guard. Built from hundreds of short grains (windowed
 * sine waves) whose pitch, time, length and loudness were measured from one hit
 * in a recording the user supplied, with the music and the voice over it taken
 * out. Pure (samples only), so it can be tested.
 */
import { GRAINS, LENGTHS } from './parryGrains';

export const PARRY_LEN = 0.36;

/** One hit, peak 1. */
export function parrySamples(rate: number): Float32Array {
  const n = Math.ceil(PARRY_LEN * rate);
  const out = new Float32Array(n);
  const num = (at: number, len: number) => parseInt(GRAINS.slice(at, at + len), 36);
  for (let k = 0; k < GRAINS.length; k += 11) {
    const w = 2 * Math.PI * num(k, 3);
    const start = num(k + 3, 3) / 10000;
    const len = LENGTHS[num(k + 6, 1)];
    const amp = 10 ** ((num(k + 7, 2) / 1295 - 1) * 3);
    const phase = (num(k + 9, 2) / 1295) * 2 * Math.PI;
    if (w > Math.PI * rate * 0.95) continue; // above what this rate can hold
    const end = Math.min(n, Math.floor((start + len) * rate));
    for (let i = Math.ceil(start * rate); i < end; i++) {
      const t = i / rate - start;
      out[i] += amp * (0.5 - 0.5 * Math.cos((2 * Math.PI * t) / len)) * Math.cos(w * t + phase);
    }
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}
