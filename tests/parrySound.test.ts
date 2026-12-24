import { expect, it } from 'vitest';
import { PARRY_LEN, parrySamples } from '../src/systems/parrySound';

it('the perfect guard is one clash: loud at once, over after 0.3 s, without the voice that was over it', () => {
  const rate = 24000;
  const s = parrySamples(rate);
  const rms = (a: number, b: number) => Math.sqrt(s.slice(a * rate, b * rate).reduce((m, v) => m + v * v, 0) / ((b - a) * rate));
  const level = (f: number, a: number, b: number) => {
    let x = 0;
    let y = 0;
    for (let i = Math.round(a * rate); i < b * rate; i++) (x += s[i] * Math.cos((2 * Math.PI * f * i) / rate)), (y += s[i] * Math.sin((2 * Math.PI * f * i) / rate));
    return Math.hypot(x, y);
  };
  expect(s.length).toBe(Math.ceil(PARRY_LEN * rate));
  expect(s.every((v) => Number.isFinite(v) && Math.abs(v) <= 1)).toBe(true);
  expect(rms(0, 0.05)).toBeGreaterThan(0.15);
  expect(rms(0.34, 0.36)).toBeLessThan(0.03);
  expect(level(447, 0.06, 0.12)).toBeLessThan(level(200, 0, 0.06) * 0.35);
  expect(parrySamples(rate)).toEqual(s);
});
