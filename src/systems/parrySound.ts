/**
 * The sound of a perfect guard. Built from hundreds of short grains (windowed
 * sine waves) whose pitch, time, length and loudness were measured from one hit
 * in a recording the user supplied, with the music and the voice over it taken
 * out. The recorded hit is cut off after 0.29 s; here the metal in its last
 * moments (its own strongest grains) rings on and dies away. Pure (samples only), so it can be tested.
 */
import { GRAINS, LENGTHS } from './parryGrains';

/** Everything this much higher than measured (user design), and this much quicker. */
export const PARRY_PITCH = 1.4;
const PACE = 0.8;
export const PARRY_LEN = 0.85;
/** The ring takes over between these times (s). */
const RING_IN = 0.23 * PACE;
const RING_FULL = 0.295 * PACE;
/** How many partials ring, above which pitch (Hz), how loud. */
const RING_COUNT = 70;
const RING_FROM = 900;
const RING_GAIN = 0.95;

/** cos(phase), cos(phase + step), ... without calling cos each time. */
function turning(step: number, phase: number): () => number {
  const k = 2 * Math.cos(step);
  let a = Math.cos(phase - step);
  let b = Math.cos(phase - 2 * step);
  return () => {
    const c = k * a - b;
    b = a;
    a = c;
    return c;
  };
}

/** One hit, peak 1. */
export function parrySamples(rate: number): Float32Array {
  const n = Math.ceil(PARRY_LEN * rate);
  const out = new Float32Array(n);
  const num = (at: number, len: number) => parseInt(GRAINS.slice(at, at + len), 36);
  const ring: Array<{ w: number; start: number; phase: number; amp: number }> = [];
  for (let k = 0; k < GRAINS.length; k += 11) {
    const w = 2 * Math.PI * num(k, 3) * PARRY_PITCH;
    const start = (num(k + 3, 3) / 10000) * PACE;
    const len = LENGTHS[num(k + 6, 1)] * PACE;
    // (The very top is held back: higher, but not shrill.)
    const amp = 10 ** ((num(k + 7, 2) / 1295 - 1) * 3) / (1 + (w / (2 * Math.PI * 9000)) ** 4);
    const phase = (num(k + 9, 2) / 1295) * 2 * Math.PI;
    if (w > Math.PI * rate * 0.95) continue; // above what this rate can hold
    // Long grains sounding near the end carry the metal's own pitches.
    if (w > 2 * Math.PI * RING_FROM * PARRY_PITCH && len >= 0.05 * PACE && start + len / 2 > 0.15 * PACE && start + len / 2 < 0.29 * PACE) ring.push({ w, start, phase, amp });
    const end = Math.min(n, Math.floor((start + len) * rate));
    const i0 = Math.ceil(start * rate);
    const tone = turning(w / rate, w * (i0 / rate - start) + phase);
    const bell = turning((2 * Math.PI) / len / rate, (2 * Math.PI * (i0 / rate - start)) / len);
    for (let i = i0; i < end; i++) out[i] += amp * (0.5 - 0.5 * bell()) * tone();
  }
  ring.sort((a, b) => b.amp - a.amp);
  for (const { w, start, phase, amp } of ring.slice(0, RING_COUNT)) {
    // The higher, the sooner gone: it ends round, not hissing.
    const fade = 0.2 / (1 + w / (2 * Math.PI * 5000 * PARRY_PITCH));
    const i0 = Math.ceil(RING_IN * rate);
    const tone = turning(w / rate, w * (i0 / rate - start) + phase);
    const less = Math.exp(-1 / rate / fade);
    let g = amp * RING_GAIN;
    for (let i = i0; i < n; i++) {
      const t = i / rate;
      const u = Math.min(1, (t - RING_IN) / (RING_FULL - RING_IN));
      if (u === 1) g *= less;
      out[i] += g * u * u * (3 - 2 * u) * Math.min(1, (PARRY_LEN - t) / 0.2) * tone();
    }
  }
  const top = out.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
  for (let i = 0; i < n; i++) out[i] /= top;
  return out;
}
