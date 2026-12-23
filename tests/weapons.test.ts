import { describe, expect, it } from 'vitest';
import { Arsenal, stepProjectile } from '../src/weapons/weaponLogic';
import { WEAPONS, falloffFactor } from '../src/weapons/weaponDefs';

describe('weapons', () => {
  it('pistol: 12-round magazine, reloaded as often as you like, no recoil', () => {
    const a = new Arsenal();
    a.gainWeapon('pistol');
    let shots = 0;
    for (let i = 0; i < 20; i++) {
      const r = a.fire('pistol');
      if (r && r !== 'empty') {
        shots++;
        expect(r.kick).toBe(0);
        expect(r.returnPitch).toBe(0);
      }
      a.update(0.2);
    }
    expect(shots).toBe(12);
    expect(a.fire('pistol')).toBe('empty');
    expect(a.startReload('pistol')).toBe(true);
    expect(a.fire('pistol')).toBeNull(); // cannot fire while reloading
    a.update(1.5);
    expect(a.loaded('pistol')).toBe(12);
    expect(a.canReload('pistol')).toBe(false); // full
    // Never runs dry, however many magazines you go through.
    for (let m = 0; m < 50; m++) {
      for (let i = 0; i < 12; i++) {
        expect(a.fire('pistol')).not.toBe('empty');
        a.update(0.2);
      }
      expect(a.startReload('pistol')).toBe(true);
      a.update(1.5);
      expect(a.loaded('pistol')).toBe(12);
    }
  });

  it('pistol damage falls off with distance', () => {
    const p = WEAPONS.pistol;
    expect(falloffFactor(p, 5)).toBe(1);
    expect(falloffFactor(p, 36)).toBeCloseTo(0.7);
    expect(falloffFactor(p, 200)).toBeCloseTo(0.4);
    expect(falloffFactor(WEAPONS.magnum, 200)).toBe(1); // no falloff
  });

  it('magnum: 6 rounds; each shot kicks up and the next shot returns the reticle', () => {
    const a = new Arsenal();
    a.gainWeapon('magnum');
    const r1 = a.fire('magnum');
    expect(r1 && r1 !== 'empty' && r1.returnPitch).toBe(0);
    expect(r1 && r1 !== 'empty' && r1.kick).toBeGreaterThan(0);
    a.update(1);
    const r2 = a.fire('magnum');
    expect(r2 && r2 !== 'empty' && r2.returnPitch).toBeCloseTo(WEAPONS.magnum.kick!);
    // If the player already pulled down, the return is smaller.
    a.update(1);
    a.aimedDown(0.04);
    const r3 = a.fire('magnum');
    expect(r3 && r3 !== 'empty' && r3.returnPitch).toBeCloseTo(WEAPONS.magnum.kick! - 0.04);
    a.update(1);
    for (let i = 0; i < 3; i++) {
      a.fire('magnum');
      a.update(1);
    }
    expect(a.fire('magnum')).toBe('empty');
  });

  it('kunai: no magazine, never runs out', () => {
    const a = new Arsenal();
    a.gainWeapon('kunai');
    for (let i = 0; i < 100; i++) {
      const r = a.fire('kunai');
      expect(r && r !== 'empty').toBeTruthy();
      a.update(1);
    }
    expect(a.canReload('kunai')).toBe(false);
  });

  it('axe never runs out', () => {
    const a = new Arsenal();
    for (let i = 0; i < 50; i++) {
      expect(a.fire('axe')).not.toBe('empty');
      a.update(1);
    }
  });

  it('kunai: two per second while the button is held', () => {
    expect(WEAPONS.kunai.auto).toBe(true);
    expect(WEAPONS.kunai.interval).toBeCloseTo(0.5);
    const a = new Arsenal();
    a.gainWeapon('kunai');
    let thrown = 0;
    for (let t = 0; t < 2; t += 1 / 60) {
      a.update(1 / 60);
      const r = a.fire('kunai');
      if (r && r !== 'empty') thrown++;
    }
    expect(thrown).toBeGreaterThanOrEqual(4);
    expect(thrown).toBeLessThanOrEqual(5);
  });

  it('rocket launcher: 150 damage, 0.8x kunai speed, explosive, one at a time', () => {
    const r = WEAPONS.rocket;
    expect(r.damage).toBe(150);
    expect(r.speed).toBeCloseTo(WEAPONS.kunai.speed! * 0.8);
    expect(r.explosive!.selfKnock).toBeGreaterThan(15);
    const a = new Arsenal();
    a.gainWeapon('rocket');
    expect(a.loaded('rocket')).toBe(1);
    a.fire('rocket');
    expect(a.startReload('rocket')).toBe(true);
  });

  it('shotgun: 8 pellets of 25 = 200 up close, much less far away', () => {
    const sg = WEAPONS.shotgun;
    expect(sg.pellets! * sg.damage).toBe(200);
    expect(sg.pellets! * sg.damage * falloffFactor(sg, 3)).toBe(200);
    expect(sg.pellets! * sg.damage * falloffFactor(sg, 30)).toBeLessThan(40);
  });

  it('staff: left click = instant 30-damage bolt every 0.4 s (no ammo); right click = 100-damage lightning on a 3 s cooldown', () => {
    const a = new Arsenal();
    const st = WEAPONS.staff;
    expect(st.damage).toBe(30);
    expect(st.interval).toBeCloseTo(0.4);
    expect(st.auto).toBe(true);
    expect(st.spell!.damage).toBe(100);
    expect(st.spell!.delay).toBeCloseTo(0.3);
    expect(st.spell!.stun).toBe(1);
    expect(st.spell!.cooldown).toBe(3);
    expect(a.loaded('staff')).toBe(Infinity);
    let bolts = 0;
    for (let t = 0; t < 2; t += 1 / 60) {
      a.update(1 / 60);
      const r = a.fire('staff');
      if (r && r !== 'empty') bolts++;
    }
    expect(bolts).toBe(5);
  });

  it('magnum and kunai fly straight (no gravity)', () => {
    expect(WEAPONS.kunai.gravity).toBe(0);
    expect(WEAPONS.magnum.gravity ?? 0).toBe(0);
  });

  it('projectiles fly straight without gravity and arc with it', () => {
    const m = { x: 0, y: 1, z: 0, vx: 180, vy: 0, vz: 0 };
    for (let i = 0; i < 60; i++) stepProjectile(m, 0, 1 / 60);
    expect(m.x).toBeCloseTo(180);
    expect(m.y).toBeCloseTo(1);
    const k = { x: 0, y: 1, z: 0, vx: 38, vy: 0, vz: 0 };
    for (let i = 0; i < 30; i++) stepProjectile(k, 9.8, 1 / 60);
    expect(k.y).toBeLessThan(0);
  });

  it('round-trips through JSON', () => {
    const a = new Arsenal();
    a.gainWeapon('pistol');
    a.fire('pistol');
    const b = new Arsenal();
    b.load(JSON.parse(JSON.stringify(a.toJSON())));
    expect(b.loaded('pistol')).toBe(11);
    // Older saves still carry spare rounds: they are ignored.
    b.load({ mags: { magnum: 2 }, reserve: { magnum: 0 } } as never);
    expect(b.loaded('magnum')).toBe(2);
    expect(b.canReload('magnum')).toBe(true);
  });

  it('bare hands punch like a lighter, quicker axe (20 damage)', () => {
    const f = WEAPONS.fist;
    expect(f.kind).toBe('melee');
    expect(f.damage).toBe(20);
    expect(f.interval).toBeLessThan(WEAPONS.axe.interval);
    expect(f.reach).toBeGreaterThan(1.2);
    expect(f.mag).toBe(0);
  });

  it('laser gun: a continuous beam of 100/s with 3 s of fuel, refilling in 5 s after a 0.5 s pause', () => {
    const l = WEAPONS.laser;
    expect(l.kind).toBe('beam');
    expect(l.damage).toBe(100);
    expect(l.beam).toEqual({ fuel: 3, recharge: 5, delay: 0.5 });
  });
});
