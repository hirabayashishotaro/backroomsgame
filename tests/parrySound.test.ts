import { expect, it } from 'vitest';
import { PARRY_LEN, PARRY_RING, parrySamples } from '../src/systems/parrySound';

it('the perfect guard: a strike, a second one, and a ring that dies away', () => {
  const rate = 24000;
  const s = parrySamples(rate);
  const rms = (a: number, b: number) => Math.sqrt(s.slice(a * rate, b * rate).reduce((m, v) => m + v * v, 0) / ((b - a) * rate));
  expect(s.length).toBe(Math.ceil(PARRY_LEN * rate));
  expect(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
  expect(rms(0, 0.03)).toBeGreaterThan(0.1); // at once
  expect(rms(PARRY_RING, PARRY_RING + 0.05)).toBeGreaterThan(rms(PARRY_RING - 0.05, PARRY_RING) * 1.2); // the second strike
  expect(rms(0.7, 0.8)).toBeGreaterThan(0.03); // still ringing
  expect(rms(PARRY_LEN - 0.05, PARRY_LEN)).toBeLessThan(0.01);
  expect(parrySamples(rate)).toEqual(s);
});
