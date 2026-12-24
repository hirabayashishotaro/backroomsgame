import { expect, it } from 'vitest';
import { PARRY_LEN, PARRY_PITCH, parrySamples } from '../src/systems/parrySound';

it('the perfect guard is one clash that rings on and dies away smoothly, without the voice that was over it', () => {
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
  // No hole where the ring takes over, then steadily quieter to nothing.
  const steps = [0.22, 0.27, 0.32, 0.45, 0.6, 0.75, 0.9, 1.04].map((t) => rms(t, t + 0.05));
  expect(steps[2]).toBeGreaterThan(steps[0] * 0.5);
  for (let i = 3; i < steps.length; i++) expect(steps[i]).toBeLessThan(steps[i - 1]);
  expect(steps[3]).toBeGreaterThan(0.02);
  expect(steps[7]).toBeLessThan(0.01);
  expect(level(447 * PARRY_PITCH, 0.06, 0.12)).toBeLessThan(level(200 * PARRY_PITCH, 0, 0.06) * 0.35);
  expect(parrySamples(rate)).toEqual(s);
});
