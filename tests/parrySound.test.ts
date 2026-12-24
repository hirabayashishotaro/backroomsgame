import { expect, it } from 'vitest';
import { PARRY_LEN, parrySamples } from '../src/systems/parrySound';

it('the perfect guard is one short hit: loud at once, over after 0.3 s, never clipping', () => {
  const rate = 24000;
  const s = parrySamples(rate);
  const rms = (a: number, b: number) => Math.sqrt(s.slice(a * rate, b * rate).reduce((m, v) => m + v * v, 0) / ((b - a) * rate));
  expect(s.length).toBe(Math.ceil(PARRY_LEN * rate));
  expect(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
  expect(rms(0.01, 0.1)).toBeGreaterThan(rms(0.18, 0.26) * 1.8);
  expect(rms(0.34, 0.36)).toBeLessThan(0.02);
  expect(parrySamples(rate)).toEqual(s);
});
