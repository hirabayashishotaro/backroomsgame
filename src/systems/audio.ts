/**
 * Procedural audio via Web Audio. No audio files, except two the user
 * supplied: the lecture hall audience (crowdTalk) and the safe town's music. Phase 3: electrical hum +
 * room noise + footsteps.
 */
import { parrySamples } from './parrySound';
import type { AmbienceDef } from '../levels/levelDefinition';
import type { Settings } from '../core/settings';

import crowdUrl from '../assets/audio/crowd.mp3?inline';
import townMusicUrl from '../assets/audio/town.mp3?inline';

export type EntityVoiceKind = 'growl' | 'giggle' | 'help' | 'hum' | 'step' | 'hiss' | 'boom' | 'stomp' | 'groan' | 'shot' | 'zap' | 'thunder' | 'glitch' | 'aim' | 'snipe' | 'skitter' | 'roar' | 'swish' | 'stamp' | 'whirr' | 'whoosh' | 'spaan' | 'neigh';

/** Random entities' sounds: highest tone, highest noise band and the low-pass on everything (Hz). */
export const MOD_TONE_MAX = 1200;
export const MOD_NOISE_MAX = 2200;
export const MOD_LOWPASS = 2600;

export class AudioSystem {
  ctx: AudioContext | null = null;
  private master!: GainNode;
  private ambienceBus!: GainNode;
  private sfxBus!: GainNode;
  private entityBus!: GainNode;
  private musicBus!: GainNode;
  private humGain!: GainNode;
  private noiseGain!: GainNode;
  private noiseFilter!: BiquadFilterNode;
  private humOscs: OscillatorNode[] = [];
  private lfo!: OscillatorNode;
  private noiseBuffer!: AudioBuffer;
  private ambience: AmbienceDef | null = null;

  /** Must be called from a user gesture. */
  start(): void {
    if (this.ctx) {
      void this.ctx.resume();
      return;
    }
    const ctx = new AudioContext();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.connect(ctx.destination);
    this.ambienceBus = ctx.createGain();
    this.ambienceBus.connect(this.master);
    this.sfxBus = ctx.createGain();
    this.sfxBus.connect(this.master);
    this.entityBus = ctx.createGain();
    this.entityBus.connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.connect(this.master);

    // Worked out now, not in the middle of a fight.
    const clash = parrySamples(ctx.sampleRate);
    this.parryBuffer = ctx.createBuffer(1, clash.length, ctx.sampleRate);
    this.parryBuffer.getChannelData(0).set(clash);

    // Noise buffer (seeded LCG; audio is not world generation but keep it deterministic).
    const len = ctx.sampleRate * 2;
    this.noiseBuffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuffer.getChannelData(0);
    let s = 12345;
    for (let i = 0; i < len; i++) {
      s = (s * 1664525 + 1013904223) >>> 0;
      d[i] = s / 2147483648 - 1;
    }

    this.humGain = ctx.createGain();
    this.humGain.gain.value = 0;
    const humFilter = ctx.createBiquadFilter();
    humFilter.type = 'lowpass';
    humFilter.frequency.value = 700;
    this.humGain.connect(humFilter).connect(this.ambienceBus);
    // Slow wobble on the hum level.
    this.lfo = ctx.createOscillator();
    this.lfo.frequency.value = 0.13;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.02;
    this.lfo.connect(lfoGain).connect(this.humGain.gain);
    this.lfo.start();

    const noise = ctx.createBufferSource();
    noise.buffer = this.noiseBuffer;
    noise.loop = true;
    this.noiseFilter = ctx.createBiquadFilter();
    this.noiseFilter.type = 'lowpass';
    this.noiseGain = ctx.createGain();
    this.noiseGain.gain.value = 0;
    noise.connect(this.noiseFilter).connect(this.noiseGain).connect(this.ambienceBus);
    noise.start();

    if (this.ambience) this.setAmbience(this.ambience);
    if (this.soundscape) this.setSoundscape(this.soundscape);
  }

  applySettings(s: Settings): void {
    if (!this.ctx) return;
    this.master.gain.value = s.masterVolume;
    this.ambienceBus.gain.value = s.ambienceVolume;
    this.musicBus.gain.value = s.musicVolume * 0.33; // (kept behind the birds and voices)
    this.sfxBus.gain.value = s.sfxVolume;
    this.entityBus.gain.value = s.entityVolume;
    this.humStrength = s.humStrength;
    if (this.ambience) this.setAmbience(this.ambience);
  }

  private humStrength = 0.6;

  setAmbience(a: AmbienceDef): void {
    this.ambience = a;
    const ctx = this.ctx;
    if (!ctx) return;
    for (const o of this.humOscs) o.stop();
    this.humOscs = [];
    const t = ctx.currentTime;
    if (a.humFreq > 0) {
      // Fundamental + harmonics, slightly detuned for a buzzy fluorescent hum.
      const partials: Array<[number, number, OscillatorType]> = [
        [1, 0.5, 'sine'],
        [2, 0.35, 'sawtooth'],
        [3, 0.12, 'square'],
        [4.01, 0.08, 'sine'],
      ];
      for (const [mul, g, type] of partials) {
        const o = ctx.createOscillator();
        o.type = type;
        o.frequency.value = a.humFreq * mul;
        const og = ctx.createGain();
        og.gain.value = g * 0.25;
        o.connect(og).connect(this.humGain);
        o.start();
        this.humOscs.push(o);
      }
    }
    this.humGain.gain.setTargetAtTime(a.humGain * this.humStrength, t, 0.5);
    this.noiseGain.gain.setTargetAtTime(a.noiseGain, t, 0.5);
    this.noiseFilter.frequency.value = a.noiseCutoff;
  }

  // --- The real world leaking in (escape mode) -------------------------------

  private realityGain: GainNode | null = null;
  private realityLevel = 0;
  private carT = 4;
  private chirpT = 9;
  private stepT = 1;
  private chatT = 2;

  /**
   * Sounds of a city: crowd murmur, footsteps, cars passing, the chirp of a
   * pedestrian crossing. 0 = off, ~0.4 = faint (heard through Level 0), 1 = the street.
   */
  setReality(level: number): void {
    const ctx = this.ctx;
    this.realityLevel = level;
    if (!ctx) return;
    if (!this.realityGain) {
      this.realityGain = ctx.createGain();
      this.realityGain.gain.value = 0;
      this.realityGain.connect(this.ambienceBus);
      // Crowd murmur: a few band-passed noise layers, each swelling slowly.
      for (const [f, rate] of [
        [420, 0.23],
        [780, 0.31],
        [1250, 0.17],
        [2100, 0.41],
      ]) {
        const src = ctx.createBufferSource();
        src.buffer = this.noiseBuffer;
        src.loop = true;
        src.playbackRate.value = 0.9 + Math.random() * 0.2;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.value = f;
        bp.Q.value = 1.4;
        const g = ctx.createGain();
        g.gain.value = 0.06;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = rate;
        const lg = ctx.createGain();
        lg.gain.value = 0.035;
        lfo.connect(lg).connect(g.gain);
        src.connect(bp).connect(g).connect(this.realityGain);
        src.start();
        lfo.start();
      }
    }
    this.realityGain.gain.setTargetAtTime(level * 0.9, ctx.currentTime, 1.5);
  }

  // --- Soundscapes of particular worlds -------------------------------------

  private soundscape: 'sento' | 'town' | null = null;
  private scapeGain: GainNode | null = null;
  private bathVerb: ConvolverNode | null = null;
  private okeT = 3;
  private dripT = 1;

  /** A big tiled room's echo: a convolver fed with a generated, slowly dying noise impulse. */
  private bathReverb(): ConvolverNode {
    const ctx = this.ctx!;
    if (this.bathVerb) return this.bathVerb;
    const len = Math.floor(ctx.sampleRate * 2.6);
    const ir = ctx.createBuffer(2, len, ctx.sampleRate);
    let seed = 777;
    for (let ch = 0; ch < 2; ch++) {
      const d = ir.getChannelData(ch);
      for (let i = 0; i < len; i++) {
        seed = (seed * 1664525 + 1013904223) >>> 0;
        const n = seed / 2147483648 - 1;
        d[i] = n * Math.pow(1 - i / len, 3.2) * (i < 200 ? i / 200 : 1);
      }
    }
    const conv = ctx.createConvolver();
    conv.buffer = ir;
    const wet = ctx.createGain();
    wet.gain.value = 0.55;
    conv.connect(wet).connect(this.ambienceBus);
    this.bathVerb = conv;
    return conv;
  }

  /** Background sounds of a particular world ('sento': the bathhouse), or none. */
  setSoundscape(kind: 'sento' | 'town' | null): void {
    this.soundscape = kind;
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.scapeGain) {
      this.scapeGain = ctx.createGain();
      this.scapeGain.gain.value = 0;
      this.scapeGain.connect(this.ambienceBus);
      // Water running into the bath: a soft, high trickle.
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = 2400;
      bp.Q.value = 0.7;
      const g = ctx.createGain();
      g.gain.value = 0.05;
      src.connect(bp).connect(g).connect(this.scapeGain);
      g.connect(this.bathReverb());
      src.start();
    }
    this.scapeGain.gain.setTargetAtTime(kind === 'sento' ? 1 : 0, ctx.currentTime, 0.8);
  }

  /**
   * The bucket: a hollow "ka-poon" as a washbowl is set down on the tiles,
   * ringing through the room. Two pitched partials, a knock, and the echo.
   */
  oke(pan = 0, gain = 0.5): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.ambienceBus);
    p.connect(this.bathReverb());
    const base = 380 + Math.random() * 120;
    // "ka": the rim knock
    this.noise(t, 0.03, 'bandpass', 2600, 2.5, p, this.env(t, gain * 0.6, 0.001, 0.03));
    // "poon": the hollow body ringing, pitch sagging a little
    this.tone(t + 0.005, 'sine', base, base * 0.94, 0.42, this.env(t + 0.005, gain, 0.003, 0.4), p);
    this.tone(t + 0.005, 'sine', base * 2.76, base * 2.6, 0.22, this.env(t + 0.005, gain * 0.35, 0.002, 0.2), p);
    this.tone(t + 0.005, 'triangle', base * 0.5, base * 0.48, 0.3, this.env(t + 0.005, gain * 0.25, 0.004, 0.28), p);
  }

  private birdT = 1.5;
  /** One bird's phrase: a few soft, rounded whistles (kept well below the piercing range). */
  private birdsong(): void {
    const ctx = this.ctx!;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.random() * 1.8 - 0.9;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2600;
    p.connect(lp).connect(this.ambienceBus);
    const loud = 0.02 + Math.random() * 0.035;
    const kind = Math.floor(Math.random() * 3);
    let t = ctx.currentTime + 0.02;
    if (kind === 0) {
      // A dove: low, two long notes and a short one.
      for (const [d, f] of [[0.34, 520], [0.5, 470], [0.24, 500]]) {
        this.tone(t, 'sine', f, f * 0.94, d, this.env(t, loud * 1.5, 0.06, d), p);
        t += d + 0.1;
      }
      return;
    }
    const base = 1150 + Math.random() * 650;
    const n = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < n; i++) {
      const f = base * [1, 1.12, 1.25, 0.94, 1.33][Math.floor(Math.random() * 5)];
      const d = kind === 1 ? 0.13 : 0.07;
      this.tone(t, 'sine', f, f * (Math.random() < 0.5 ? 1.12 : 0.88), d, this.env(t, loud, 0.02, d), p);
      t += d + 0.04 + Math.random() * 0.07;
    }
  }

  private updateSoundscape(dt: number): void {
    if (this.soundscape === 'town' && this.ctx) {
      this.birdT -= dt;
      if (this.birdT <= 0) {
        this.birdT = 1.2 + Math.random() * 4;
        this.birdsong();
      }
      return;
    }
    if (this.soundscape !== 'sento' || !this.ctx) return;
    this.okeT -= dt;
    if (this.okeT <= 0) {
      this.okeT = 3.5 + Math.random() * 8;
      this.oke(Math.random() * 1.6 - 0.8, 0.25 + Math.random() * 0.3);
      // Sometimes it rocks and taps again.
      if (Math.random() < 0.3) setTimeout(() => this.oke(Math.random() * 1.6 - 0.8, 0.15), 180 + Math.random() * 120);
    }
    this.dripT -= dt;
    if (this.dripT <= 0) {
      this.dripT = 0.8 + Math.random() * 3;
      const t = this.ctx.currentTime;
      const f = 1400 + Math.random() * 1600;
      const p = this.ctx.createStereoPanner();
      p.pan.value = Math.random() * 2 - 1;
      p.connect(this.ambienceBus);
      p.connect(this.bathReverb());
      this.tone(t, 'sine', f, f * 1.6, 0.06, this.env(t, 0.05, 0.001, 0.05), p);
    }
  }

  /** Schedule the one-off city sounds; call every frame. */
  updateReality(dt: number): void {
    this.updateSoundscape(dt);
    const ctx = this.ctx;
    const L = this.realityLevel;
    if (!ctx || L <= 0 || !this.realityGain) return;
    const t = ctx.currentTime;
    const out = this.realityGain;
    const pan = () => {
      const p = ctx.createStereoPanner();
      p.pan.value = Math.random() * 2 - 1;
      p.connect(out);
      return p;
    };
    // A car passing: a low swell that sweeps across.
    this.carT -= dt;
    if (this.carT <= 0) {
      this.carT = (L > 0.7 ? 4 : 7) + Math.random() * 8;
      const p = ctx.createStereoPanner();
      const dir = Math.random() < 0.5 ? -1 : 1;
      p.pan.setValueAtTime(-dir, t);
      p.pan.linearRampToValueAtTime(dir, t + 3.2);
      p.connect(out);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.5, t + 1.6);
      g.gain.linearRampToValueAtTime(0, t + 3.2);
      const src = ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      src.loop = true;
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.setValueAtTime(300, t);
      lp.frequency.linearRampToValueAtTime(900, t + 1.6);
      lp.frequency.linearRampToValueAtTime(260, t + 3.2);
      src.connect(lp).connect(g).connect(p);
      src.start(t);
      src.stop(t + 3.3);
      // Engine note with a doppler drop
      const o = ctx.createOscillator();
      o.type = 'sawtooth';
      o.frequency.setValueAtTime(92, t);
      o.frequency.linearRampToValueAtTime(78, t + 3.2);
      const og = ctx.createGain();
      og.gain.setValueAtTime(0, t);
      og.gain.linearRampToValueAtTime(0.05, t + 1.6);
      og.gain.linearRampToValueAtTime(0, t + 3.2);
      const olp = ctx.createBiquadFilter();
      olp.type = 'lowpass';
      olp.frequency.value = 400;
      o.connect(olp).connect(og).connect(p);
      o.start(t);
      o.stop(t + 3.3);
    }
    // The pedestrian crossing's two-tone chirp.
    this.chirpT -= dt;
    if (this.chirpT <= 0) {
      this.chirpT = 14 + Math.random() * 12;
      const p = pan();
      for (let i = 0; i < 8; i++) {
        const tt = t + i * 0.42;
        this.tone(tt, 'sine', 2400, 2900, 0.07, this.env(tt, 0.06, 0.005, 0.07), p);
        this.tone(tt + 0.14, 'sine', 2900, 2200, 0.08, this.env(tt + 0.14, 0.05, 0.005, 0.08), p);
      }
    }
    // Footsteps of passers-by
    this.stepT -= dt;
    if (this.stepT <= 0) {
      this.stepT = 0.18 + Math.random() * 0.35;
      this.noise(t, 0.06, 'bandpass', 900 + Math.random() * 1500, 2, pan(), this.env(t, 0.07 + Math.random() * 0.05, 0.003, 0.06));
    }
    // Snatches of voices (formant-like blips)
    this.chatT -= dt;
    if (this.chatT <= 0) {
      this.chatT = 0.6 + Math.random() * 1.8;
      const p = pan();
      const n = 2 + Math.floor(Math.random() * 4);
      for (let i = 0; i < n; i++) {
        const tt = t + i * 0.13;
        this.noise(tt, 0.11, 'bandpass', 700 + Math.random() * 1600, 6, p, this.env(tt, 0.05, 0.02, 0.09));
      }
    }
  }

  /** Short tonal blip (UI / pickup). */
  blip(freq = 880, dur = 0.08, gain = 0.12): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'triangle';
    o.frequency.value = freq;
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(gain, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + dur + 0.02);
  }

  pickup(): void {
    this.blip(660, 0.06, 0.08);
    setTimeout(() => this.blip(990, 0.08, 0.06), 60);
  }

  click(): void {
    this.noiseBurst(2500, 0.03, 0.15, 'highpass');
  }

  // ---------------------------------------------------------------- weapons --

  private env(t: number, peak: number, attack: number, decay: number): GainNode {
    const g = this.ctx!.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.linearRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    return g;
  }

  private noise(t: number, dur: number, type: BiquadFilterType, freq: number, q: number, out: AudioNode, gain: GainNode): void {
    const src = this.ctx!.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = this.ctx!.createBiquadFilter();
    // A random entity's sound: shifted, never above MOD_NOISE_MAX, and no thin high-pass hiss.
    if (this.vp) {
      freq = Math.min(MOD_NOISE_MAX, freq * this.vp);
      if (type === 'highpass') type = 'bandpass';
    }
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    src.connect(f).connect(gain).connect(out);
    src.start(t, (t * 0.71) % 1.4, dur + 0.05);
  }

  private tone(t: number, type: OscillatorType, f0: number, f1: number, dur: number, gain: GainNode, out: AudioNode): void {
    const o = this.ctx!.createOscillator();
    if (this.vp) {
      f0 = Math.min(MOD_TONE_MAX, f0 * this.vp);
      f1 = Math.min(MOD_TONE_MAX, f1 * this.vp);
      if (type === 'square' || type === 'sawtooth') type = 'triangle'; // softer
    }
    o.type = type;
    o.frequency.setValueAtTime(f0, t);
    o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    o.connect(gain).connect(out);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  /** The bosses' musical notes: a bell, a wooden flute, a toy organ, a whale's call. Soft, no piercing overtones. */
  bossNote(kind: 'bell' | 'flute' | 'toy' | 'whale', freq: number, dur: number, pan: number, dist: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const v = 0.16 / (1 + dist * 0.03);
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan)) * 0.7;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 1500;
    p.connect(lp).connect(this.entityBus);
    if (kind === 'bell') {
      for (const [k, g] of [[1, 1], [2.01, 0.35], [2.76, 0.16]]) this.tone(t, 'sine', freq * k, freq * k, dur, this.env(t, v * g, 0.008, dur * (k > 1 ? 0.6 : 1)), p);
    } else if (kind === 'toy') {
      this.tone(t, 'triangle', freq, freq * 0.99, dur, this.env(t, v * 0.8, 0.01, dur), p);
      this.tone(t, 'sine', freq * 2, freq * 2, dur * 0.5, this.env(t, v * 0.25, 0.005, dur * 0.5), p);
    } else if (kind === 'whale') {
      this.tone(t, 'sine', freq * 0.7, freq, dur, this.env(t, v * 1.2, dur * 0.35, dur * 0.65), p);
      this.tone(t, 'triangle', freq * 0.35, freq * 0.5, dur, this.env(t, v * 0.7, dur * 0.3, dur * 0.7), p);
    } else {
      this.tone(t, 'triangle', freq * 0.985, freq, dur, this.env(t, v, 0.05, dur), p);
      this.noise(t, dur * 0.6, 'bandpass', Math.min(1400, freq * 2), 2, p, this.env(t, v * 0.18, 0.03, dur * 0.6));
    }
  }

  /** Gunshot: crack + body + room tail. */
  gunshot(kind: 'pistol' | 'magnum'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const big = kind === 'magnum';
    this.noise(t, 0.05, 'highpass', 1800, 0.7, this.sfxBus, this.env(t, big ? 0.9 : 0.6, 0.002, 0.05));
    this.noise(t, big ? 0.35 : 0.18, 'lowpass', big ? 900 : 1500, 0.8, this.sfxBus, this.env(t, big ? 1.0 : 0.6, 0.003, big ? 0.35 : 0.18));
    this.tone(t, 'sine', big ? 120 : 180, 40, big ? 0.25 : 0.12, this.env(t, big ? 0.8 : 0.4, 0.002, big ? 0.25 : 0.12), this.sfxBus);
    // Reverberant tail (the empty rooms answer)
    this.noise(t + 0.03, big ? 1.2 : 0.7, 'bandpass', 600, 0.6, this.sfxBus, this.env(t + 0.03, big ? 0.18 : 0.1, 0.05, big ? 1.1 : 0.6));
  }

  /** A random weapon's own shot: its kind, a little higher or lower (nothing shrill). */
  weaponShot(kind: 'light' | 'heavy' | 'rocket' | 'zap' | 'throw' | 'flame', pitch: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = pitch;
    if (kind === 'light' || kind === 'heavy') {
      const big = kind === 'heavy';
      const len = (big ? 0.32 : 0.14) / p;
      this.noise(t, 0.04, 'bandpass', 1900 * p, 0.7, this.sfxBus, this.env(t, big ? 0.7 : 0.45, 0.002, 0.04));
      this.noise(t, len, 'lowpass', (big ? 950 : 1500) * p, 0.8, this.sfxBus, this.env(t, big ? 0.9 : 0.5, 0.003, len));
      this.tone(t, 'sine', (big ? 125 : 190) * p, 42, big ? 0.24 : 0.1, this.env(t, big ? 0.75 : 0.35, 0.002, big ? 0.24 : 0.1), this.sfxBus);
      this.noise(t + 0.03, big ? 0.9 : 0.4, 'bandpass', 580 * p, 0.6, this.sfxBus, this.env(t + 0.03, big ? 0.14 : 0.06, 0.05, big ? 0.8 : 0.35));
    } else if (kind === 'rocket') {
      this.tone(t, 'sine', 120 * p, 48, 0.28, this.env(t, 0.8, 0.003, 0.28), this.sfxBus);
      this.noise(t, 0.6, 'bandpass', 1300 * p, 0.6, this.sfxBus, this.env(t, 0.35, 0.01, 0.55));
    } else if (kind === 'zap') {
      this.tone(t, 'triangle', 760 * p, 240 * p, 0.14, this.env(t, 0.22, 0.003, 0.13), this.sfxBus);
      this.noise(t, 0.08, 'bandpass', 1500 * p, 0.9, this.sfxBus, this.env(t, 0.16, 0.002, 0.07));
    } else if (kind === 'throw') {
      this.tone(t, 'triangle', 210 * p, 130 * p, 0.07, this.env(t, 0.25, 0.002, 0.06), this.sfxBus);
      this.noise(t, 0.16, 'bandpass', 1100 * p, 1.2, this.sfxBus, this.env(t, 0.2, 0.02, 0.13));
    } else this.noise(t, 0.16, 'lowpass', 900 * p, 0.6, this.sfxBus, this.env(t, 0.22, 0.03, 0.13));
  }

  /** Rocket launch: a thump and a hissing whoosh. */
  rocketLaunch(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 'sine', 110, 45, 0.3, this.env(t, 0.9, 0.003, 0.3), this.sfxBus);
    this.noise(t, 0.9, 'bandpass', 1800, 0.6, this.sfxBus, this.env(t, 0.5, 0.01, 0.85));
  }

  /** The staff's bolt: a bright zip. */
  staffBolt(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 'sawtooth', 1600, 420, 0.12, this.env(t, 0.12, 0.002, 0.11), this.sfxBus);
    this.noise(t, 0.08, 'highpass', 3500, 0.7, this.sfxBus, this.env(t, 0.18, 0.001, 0.07));
  }

  /**
   * The trophy pistols' shot: a softened crack and a short bell chord that
   * rings out (silver bright, gold warmer). Nothing above ~1.6 kHz.
   */
  trophyShot(gold: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.noise(t, 0.12, 'lowpass', 1600, 0.7, this.sfxBus, this.env(t, 0.45, 0.002, 0.11));
    this.tone(t, 'sine', 150, 60, 0.16, this.env(t, 0.4, 0.002, 0.15), this.sfxBus);
    const chord = gold ? [523, 659, 784, 1046] : [587, 880, 1175, 1568];
    chord.forEach((f, i) => this.tone(t + i * 0.025, 'sine', f, f, 0.6, this.env(t + i * 0.025, 0.07, 0.004, 0.55), this.sfxBus));
  }

  /**
   * A hall full of applause for `seconds`: many single claps scattered in
   * time and across the stereo field, swelling and dying away, with a soft
   * wash under them. Kept below ~3 kHz.
   */
  applause(seconds = 4.5): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t0 = ctx.currentTime;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 2200; // mild applause
    lp.connect(this.sfxBus);
    const n = Math.round(seconds * 70);
    for (let i = 0; i < n; i++) {
      const u = i / n;
      const t = t0 + u * seconds + Math.random() * 0.05;
      const swell = Math.sin(Math.min(1, u * 1.4) * Math.PI * 0.5) * (u > 0.7 ? 1 - (u - 0.7) / 0.3 : 1);
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 1.6 - 0.8;
      pan.connect(lp);
      this.noise(t, 0.035, 'bandpass', 900 + Math.random() * 1400, 1.2, pan, this.env(t, 0.16 * swell * (0.5 + Math.random() * 0.5), 0.003, 0.03));
    }
    this.noise(t0, seconds, 'bandpass', 1300, 0.5, lp, this.env(t0, 0.08, 0.6, seconds - 0.6));
  }

  // ---------------------------------------------------------- crowd talk --

  private crowdNodes: { out: GainNode; src: AudioBufferSourceNode } | null = null;
  private crowdBuf: AudioBuffer | null = null;
  private crowdLoading = false;

  /**
   * People talking among themselves (the lecture hall's audience): a recording
   * the user supplied, used almost as it is - 32 s of it, its end cross-faded
   * into its start so it loops, normalised to a modest level (the one recorded
   * sound in the game, at the user's request). Call every frame with the level
   * (0..1); crowdStop() ends it. Loaded and decoded on first use.
   */
  crowdTalk(level: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.crowdBuf) {
      if (!this.crowdLoading) {
        this.crowdLoading = true;
        fetch(crowdUrl)
          .then((r) => r.arrayBuffer())
          .then((a) => ctx.decodeAudioData(a))
          .then((b) => (this.crowdBuf = b))
          .catch(() => {
            /* no crowd then */
          });
      }
      return;
    }
    const now = ctx.currentTime;
    if (!this.crowdNodes) {
      if (level <= 0) return;
      const out = ctx.createGain();
      out.gain.value = 0;
      out.connect(this.sfxBus);
      const src = ctx.createBufferSource();
      src.buffer = this.crowdBuf;
      src.loop = true;
      src.connect(out);
      src.start(now, Math.random() * this.crowdBuf.duration);
      this.crowdNodes = { out, src };
    }
    this.crowdNodes.out.gain.setTargetAtTime(Math.max(0, level) * 0.8, now, 0.5);
  }

  crowdStop(): void {
    const ctx = this.ctx;
    const c = this.crowdNodes;
    if (!ctx || !c) return;
    this.crowdNodes = null;
    const now = ctx.currentTime;
    c.out.gain.setTargetAtTime(0, now, 0.15);
    c.src.stop(now + 0.8);
    setTimeout(() => c.out.disconnect(), 1000);
  }

  // ---------------------------------------------------------- town music --

  private music: { el: HTMLAudioElement; out: GainNode } | null = null;
  private musicLoading = false;
  private musicLevel = 0;
  private musicQuiet = 0;

  /**
   * The safe town's music (a piece the user supplied; no other level has any).
   * Call every frame with the wanted level (0..1): it fades in and out, and
   * once silent it stops where it is and goes on from there the next time.
   * Streamed from memory: decoded whole it would take some 60 MB.
   */
  townMusic(level: number, dt: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    if (!this.music) {
      if (level > 0 && !this.musicLoading) {
        this.musicLoading = true;
        fetch(townMusicUrl)
          .then((r) => r.blob())
          .then((b) => {
            const el = new Audio(URL.createObjectURL(b));
            el.loop = true;
            const out = ctx.createGain();
            out.gain.value = 0;
            ctx.createMediaElementSource(el).connect(out).connect(this.musicBus);
            // No frames run in a hidden tab, so nothing would fade it out there.
            document.addEventListener('visibilitychange', () => document.hidden && el.pause());
            this.music = { el, out };
          })
          .catch(() => {
            /* no music then */
          });
      }
      return;
    }
    const { el, out } = this.music;
    if (level !== this.musicLevel) {
      this.musicLevel = level;
      out.gain.setTargetAtTime(level, ctx.currentTime, level > 0 ? 1.2 : 0.35);
    }
    this.musicQuiet = level > 0 ? 0 : this.musicQuiet + dt;
    if (level > 0) {
      if (el.paused && !document.hidden) el.play().catch(() => {});
    } else if (!el.paused && this.musicQuiet > 2) el.pause();
  }

  private laserNodes: { osc: OscillatorNode[]; gain: GainNode } | null = null;

  /**
   * The laser gun's steady hum while it fires: two low triangle tones through
   * a low-pass (no shrill whine), fading in and out.
   */
  laser(on: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    if (on && !this.laserNodes) {
      const gain = ctx.createGain();
      gain.gain.setValueAtTime(0, t);
      gain.gain.linearRampToValueAtTime(0.09, t + 0.06);
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = 900;
      gain.connect(lp).connect(this.sfxBus);
      const osc = [150, 226, 301].map((f, i) => {
        const o = ctx.createOscillator();
        o.type = 'triangle';
        o.frequency.value = f;
        o.detune.value = i * 7;
        o.connect(gain);
        o.start(t);
        return o;
      });
      this.laserNodes = { osc, gain };
    } else if (!on && this.laserNodes) {
      const { osc, gain } = this.laserNodes;
      gain.gain.cancelScheduledValues(t);
      gain.gain.setValueAtTime(gain.gain.value, t);
      gain.gain.linearRampToValueAtTime(0, t + 0.08);
      for (const o of osc) o.stop(t + 0.1);
      this.laserNodes = null;
    }
  }

  dryFire(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.noise(t, 0.03, 'bandpass', 3500, 4, this.sfxBus, this.env(t, 0.25, 0.001, 0.03));
  }

  /** Magazine out / in / slide. */
  reloadSound(kind: 'pistol' | 'magnum', duration: number): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const marks = kind === 'magnum' ? [0.15, 0.5, 0.75, 1.0, 1.25, 1.5, 1.75, duration - 0.2] : [0.2, duration * 0.6, duration - 0.15];
    marks.forEach((m, i) => {
      const f = kind === 'magnum' && i > 0 && i < marks.length - 1 ? 2600 : 1600 + i * 300;
      this.noise(t + m, 0.04, 'bandpass', f, 5, this.sfxBus, this.env(t + m, 0.3, 0.002, 0.05));
    });
  }

  throwWhoosh(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.noise(t, 0.25, 'bandpass', 1400, 1.5, this.sfxBus, this.env(t, 0.2, 0.05, 0.2));
  }

  swing(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.noise(t + 0.1, 0.2, 'bandpass', 900, 1.2, this.sfxBus, this.env(t + 0.1, 0.28, 0.06, 0.15));
  }

  private parryBuffer: AudioBuffer | null = null;

  /** A perfect guard: one clash. */
  parry(): void {
    const ctx = this.ctx;
    if (!ctx || !this.parryBuffer) return;
    const src = ctx.createBufferSource();
    src.buffer = this.parryBuffer;
    const g = ctx.createGain();
    g.gain.value = 0.48;
    src.connect(g).connect(this.sfxBus);
    src.start();
  }

  /** Impact on a surface or a body. */
  impact(onFlesh: boolean, pan = 0, dist = 5): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    p.connect(this.sfxBus);
    const v = Math.min(1, 6 / (dist + 1));
    if (onFlesh) this.noise(t, 0.12, 'lowpass', 500, 1, p, this.env(t, 0.5 * v, 0.003, 0.12));
    else this.noise(t, 0.06, 'bandpass', 2400, 2, p, this.env(t, 0.35 * v, 0.002, 0.06));
  }

  /** Hit marker tick (head = higher). */
  hitTick(head: boolean, kill: boolean): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 'square', head ? 2200 : 1500, head ? 2100 : 1400, 0.04, this.env(t, 0.08, 0.001, 0.04), this.sfxBus);
    if (kill) this.tone(t + 0.05, 'triangle', 900, 500, 0.18, this.env(t + 0.05, 0.12, 0.005, 0.18), this.sfxBus);
  }

  /** Positional entity voice: growl, giggle, whisper "help", hum. */
  /**
   * An entity's sound. `mod` (random entities): shift every pitch and filter
   * by `pitch`, and keep it soft - frequencies are capped and a low-pass
   * takes the edge off, so no piercing high tones.
   */
  entityVoice(kind: EntityVoiceKind, pan: number, dist: number, mod?: { pitch: number }): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const p = ctx.createStereoPanner();
    p.pan.value = Math.max(-1, Math.min(1, pan));
    if (mod) {
      const lp = ctx.createBiquadFilter();
      lp.type = 'lowpass';
      lp.frequency.value = MOD_LOWPASS;
      p.connect(lp).connect(this.entityBus);
      this.vp = mod.pitch;
    } else p.connect(this.entityBus);
    try {
      this.voiceBody(kind, t, p, dist);
    } finally {
      this.vp = 0;
    }
  }

  /** Pitch shift for the random entities' sounds (0 = off). */
  private vp = 0;

  private voiceBody(kind: EntityVoiceKind, t: number, p: StereoPannerNode, dist: number): void {
    const ctx = this.ctx!;
    void ctx;
    const v = Math.min(1, 10 / (dist + 2));
    switch (kind) {
      case 'growl': {
        const g = this.env(t, 0.35 * v, 0.1, 0.9);
        const o = ctx.createOscillator();
        o.type = 'sawtooth';
        o.frequency.value = 55;
        const lfo = ctx.createOscillator();
        lfo.frequency.value = 23;
        const lg = ctx.createGain();
        lg.gain.value = 18;
        lfo.connect(lg).connect(o.frequency);
        const f = ctx.createBiquadFilter();
        f.type = 'lowpass';
        f.frequency.value = 400;
        o.connect(f).connect(g).connect(p);
        o.start(t);
        lfo.start(t);
        o.stop(t + 1.1);
        lfo.stop(t + 1.1);
        break;
      }
      case 'giggle':
        for (let i = 0; i < 4; i++) this.tone(t + i * 0.13, 'triangle', 700 - i * 40, 560 - i * 40, 0.09, this.env(t + i * 0.13, 0.12 * v, 0.01, 0.09), p);
        break;
      case 'help':
        // Two formant "syllables": ta-su-ke-te
        for (let i = 0; i < 4; i++) this.noise(t + i * 0.18, 0.14, 'bandpass', [900, 1400, 1100, 1300][i], 8, p, this.env(t + i * 0.18, 0.28 * v, 0.02, 0.13));
        break;
      case 'hum':
        this.tone(t, 'sine', 70, 66, 1.5, this.env(t, 0.25 * v, 0.4, 1.0), p);
        break;
      case 'step':
        this.noise(t, 0.08, 'lowpass', 300, 1, p, this.env(t, 0.25 * v, 0.004, 0.08));
        break;
      case 'hiss':
        // Rising hiss of something about to burst.
        this.noise(t, 1.4, 'bandpass', 3200, 2, p, this.env(t, 0.35 * v, 1.1, 0.3));
        this.tone(t, 'sine', 180, 520, 1.4, this.env(t, 0.12 * v, 1.2, 0.2), p);
        break;
      case 'boom': {
        const vv = Math.min(1, 20 / (dist + 4));
        this.noise(t, 1.2, 'lowpass', 900, 0.7, p, this.env(t, 0.9 * vv, 0.003, 1.1));
        this.tone(t, 'sine', 90, 28, 0.9, this.env(t, 0.8 * vv, 0.003, 0.9), p);
        break;
      }
      case 'stomp': {
        const vv = Math.min(1, 30 / (dist + 6));
        this.tone(t, 'sine', 55, 24, 0.5, this.env(t, 0.7 * vv, 0.004, 0.5), p);
        this.noise(t, 0.3, 'lowpass', 220, 1, p, this.env(t, 0.5 * vv, 0.004, 0.3));
        break;
      }
      case 'shot': {
        // Distant revolver crack.
        const vv = Math.min(1, 25 / (dist + 5));
        this.noise(t, 0.25, 'bandpass', 1400, 0.8, p, this.env(t, 0.55 * vv, 0.002, 0.22));
        this.tone(t, 'sine', 140, 50, 0.2, this.env(t, 0.45 * vv, 0.002, 0.2), p);
        break;
      }
      case 'aim':
        // A thin rising whine as the sniper's laser finds you.
        this.tone(t, 'sine', 1800, 2600, 1.6, this.env(t, 0.06, 0.3, 0.2), p);
        break;
      case 'snipe': {
        // A heavy rifle report that rolls away.
        const vv = Math.min(1, 40 / (dist + 8));
        this.noise(t, 0.08, 'highpass', 2500, 0.7, p, this.env(t, 0.9 * vv, 0.001, 0.08));
        this.noise(t, 1.4, 'lowpass', 700, 0.7, p, this.env(t, 0.7 * vv, 0.004, 1.3));
        this.tone(t, 'sine', 110, 35, 0.6, this.env(t, 0.6 * vv, 0.002, 0.55), p);
        break;
      }
      case 'spaan': {
        // Modelled on a reference clip (user supplied, ~1 s): a bright air-cut first,
        // a short low thump under it, then a blade's metallic ring that swells
        // (the edge scraping out) and dies away - main partial ~3.6 kHz with weaker
        // inharmonic ones, the upper ones fading sooner.
        const vv = Math.min(1, 30 / (dist + 5));
        // 1. The cut: a hard, bright burst, then a fainter hiss that follows the ring.
        this.noise(t, 0.14, 'bandpass', 7000, 0.45, p, this.env(t, 0.6 * vv, 0.003, 0.12));
        this.noise(t + 0.04, 0.4, 'bandpass', 6500, 0.9, p, this.env(t + 0.04, 0.3 * vv, 0.08, 0.3));
        // 2. The thump (the dash landing on the cut).
        this.tone(t + 0.065, 'sine', 95, 45, 0.1, this.env(t + 0.065, 0.3 * vv, 0.004, 0.08), p);
        // 3. The ring. Random entities (pitch-shifted) ring far lower, under the soft cap.
        const base = this.vp ? 600 : 3613;
        const partials: Array<[number, number, number, number]> = [
          // [ratio, gain, swell (s), decay (s)]
          [1, 0.2, 0.12, 1.1],
          [4200 / 3613, 0.07, 0.1, 0.45],
          [2818 / 3613, 0.04, 0.08, 0.4],
          [4927 / 3613, 0.045, 0.08, 0.3],
          [5618 / 3613, 0.03, 0.06, 0.25],
          [6362 / 3613, 0.025, 0.06, 0.22],
          [1847 / 3613, 0.025, 0.08, 0.45],
        ];
        for (const [r, g, sw, dc] of partials) {
          const f = base * r;
          this.tone(t + 0.1, 'sine', f, f * 0.998, sw + dc, this.env(t + 0.1, g * vv, sw, dc), p);
        }
        break;
      }
      case 'roar': {
        // A low, growling shout as the blade goes up.
        const vv = Math.min(1, 20 / (dist + 4));
        this.tone(t, 'sawtooth', 120, 85, 0.7, this.env(t, 0.22 * vv, 0.05, 0.5), p);
        this.noise(t, 0.7, 'bandpass', 500, 1.5, p, this.env(t, 0.25 * vv, 0.05, 0.5));
        break;
      }
      case 'neigh': {
        // A hollow, trembling whinny that falls away (kept low: no shrillness).
        const vv = Math.min(1, 24 / (dist + 4));
        const f = [430, 560, 520, 470, 430, 380, 330, 270, 210];
        for (let i = 0; i + 1 < f.length; i++) this.tone(t + i * 0.12, 'triangle', f[i], f[i + 1], 0.14, this.env(t + i * 0.12, 0.2 * vv * (1 - i * 0.07), 0.03, 0.1), p);
        this.noise(t, 1.1, 'bandpass', 620, 1.6, p, this.env(t, 0.3 * vv, 0.08, 0.95));
        break;
      }
      case 'swish': {
        const vv = Math.min(1, 15 / (dist + 3));
        this.noise(t, 0.3, 'bandpass', 1800, 2, p, this.env(t, 0.5 * vv, 0.08, 0.2));
        break;
      }
      case 'stamp': {
        // Heavy straw-booted stamping.
        const vv = Math.min(1, 15 / (dist + 3));
        for (let i = 0; i < 2; i++) this.tone(t + i * 0.22, 'sine', 90, 45, 0.15, this.env(t + i * 0.22, 0.4 * vv, 0.003, 0.14), p);
        break;
      }
      case 'whirr': {
        // An electric fan's hum.
        const vv = Math.min(1, 12 / (dist + 3));
        this.tone(t, 'triangle', 100, 100, 1.2, this.env(t, 0.06 * vv, 0.2, 0.6), p);
        this.noise(t, 1.2, 'bandpass', 900, 1, p, this.env(t, 0.08 * vv, 0.2, 0.6));
        break;
      }
      case 'whoosh': {
        const vv = Math.min(1, 18 / (dist + 3));
        this.noise(t, 0.9, 'lowpass', 1200, 0.6, p, this.env(t, 0.5 * vv, 0.15, 0.6));
        break;
      }
      case 'skitter': {
        // Dry, fast scratching of many legs.
        const vv = Math.min(1, 14 / (dist + 3));
        for (let i = 0; i < 9; i++) this.noise(t + i * 0.045, 0.025, 'bandpass', 2400 + (i % 3) * 700, 3, p, this.env(t + i * 0.045, 0.22 * vv, 0.002, 0.02));
        break;
      }
      case 'zap':
        // Crackle as the spell is cast.
        for (let i = 0; i < 6; i++) this.noise(t + i * 0.07, 0.05, 'highpass', 3000 + i * 300, 1, p, this.env(t + i * 0.07, 0.18, 0.003, 0.05));
        this.tone(t, 'sawtooth', 220, 880, 0.9, this.env(t, 0.08, 0.6, 0.3), p);
        break;
      case 'thunder': {
        const vv = Math.min(1, 25 / (dist + 3));
        this.noise(t, 0.15, 'highpass', 2000, 0.5, p, this.env(t, 0.9 * vv, 0.001, 0.15));
        this.noise(t + 0.03, 1.6, 'lowpass', 500, 0.7, p, this.env(t + 0.03, 0.8 * vv, 0.01, 1.5));
        this.tone(t, 'sine', 70, 30, 1.2, this.env(t, 0.6 * vv, 0.005, 1.1), p);
        break;
      }
      case 'glitch':
        // Broken, stuttering digital chirps.
        for (let i = 0; i < 7; i++) {
          const f = [180, 2400, 620, 3100, 90, 1400, 4100][i];
          this.tone(t + i * 0.045, 'square', f, f * (0.5 + Math.random()), 0.04, this.env(t + i * 0.045, 0.1 * v, 0.001, 0.035), p);
        }
        break;
      case 'groan':
        this.tone(t, 'sawtooth', 48, 40, 2.2, this.env(t, 0.22 * Math.min(1, 30 / (dist + 6)), 0.5, 1.6), p);
        this.tone(t, 'sine', 72, 60, 2.2, this.env(t, 0.2 * Math.min(1, 30 / (dist + 6)), 0.5, 1.6), p);
        break;
    }
  }

  /** Jump-scare sting (0..1 strength). */
  sting(strength: number): void {
    const ctx = this.ctx;
    if (!ctx || strength <= 0) return;
    const t = ctx.currentTime;
    for (const f of [311, 330, 466, 622]) this.tone(t, 'sawtooth', f, f * 0.97, 0.9, this.env(t, 0.12 * strength, 0.005, 0.9), this.sfxBus);
    this.noise(t, 0.6, 'highpass', 1200, 0.5, this.sfxBus, this.env(t, 0.4 * strength, 0.003, 0.6));
  }

  /** Low thud when the player is hurt. */
  hurt(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    this.tone(t, 'sine', 90, 40, 0.3, this.env(t, 0.6, 0.005, 0.3), this.sfxBus);
  }

  /** Low whoosh for level transitions. */
  whoosh(): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const g = ctx.createGain();
    const t = ctx.currentTime;
    f.frequency.setValueAtTime(200, t);
    f.frequency.exponentialRampToValueAtTime(1800, t + 0.8);
    f.frequency.exponentialRampToValueAtTime(120, t + 1.6);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.35, t + 0.6);
    g.gain.exponentialRampToValueAtTime(0.001, t + 1.7);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, 0, 1.8);
  }

  /** Door handle and creak. */
  door(): void {
    this.noiseBurst(1800, 0.05, 0.2, 'bandpass');
    const ctx = this.ctx;
    if (!ctx) return;
    const o = ctx.createOscillator();
    o.type = 'sawtooth';
    const g = ctx.createGain();
    const f = ctx.createBiquadFilter();
    f.type = 'bandpass';
    f.frequency.value = 900;
    f.Q.value = 6;
    const t = ctx.currentTime + 0.08;
    o.frequency.setValueAtTime(140, t);
    o.frequency.linearRampToValueAtTime(95, t + 0.7);
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.05, t + 0.1);
    g.gain.linearRampToValueAtTime(0, t + 0.75);
    o.connect(f).connect(g).connect(this.sfxBus);
    o.start(t);
    o.stop(t + 0.8);
  }

  /** Chalk scratching on a wall. */
  noiseScratch(): void {
    for (let i = 0; i < 4; i++) setTimeout(() => this.noiseBurst(3200 + i * 300, 0.07, 0.06, 'bandpass'), i * 70);
  }

  /** A few low gulps. */
  drink(): void {
    for (let i = 0; i < 3; i++) setTimeout(() => this.noiseBurst(300 + i * 40, 0.12, 0.25, 'lowpass'), i * 260);
  }

  private noiseBurst(freq: number, dur: number, gain: number, type: BiquadFilterType, pan = 0): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    const g = ctx.createGain();
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(gain, t + 0.008);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    src.connect(f).connect(g).connect(p).connect(this.sfxBus);
    src.start(t, (t * 0.37) % 1.5, dur + 0.05);
  }

  /** Hallucinated whisper: breathy formant noise with syllable-like modulation. */
  whisper(pan: number, gain = 0.06): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const dur = 1.2 + (t % 1);
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const out = ctx.createGain();
    out.gain.value = 0;
    const p = ctx.createStereoPanner();
    p.pan.value = pan;
    for (const [f, q] of [[700, 6], [1200, 8], [2600, 10]]) {
      const bp = ctx.createBiquadFilter();
      bp.type = 'bandpass';
      bp.frequency.value = f;
      bp.Q.value = q;
      src.connect(bp).connect(out);
    }
    // Syllables
    const syll = 5 + Math.floor((t * 7) % 4);
    for (let i = 0; i < syll; i++) {
      const st = t + (i / syll) * dur;
      out.gain.setValueAtTime(0, st);
      out.gain.linearRampToValueAtTime(gain, st + 0.04);
      out.gain.linearRampToValueAtTime(0, st + (dur / syll) * 0.8);
    }
    out.connect(p).connect(this.entityBus);
    src.start(t);
    src.stop(t + dur + 0.1);
  }

  /** Distant footsteps that are not yours. */
  distantSteps(pan: number, count = 5): void {
    for (let i = 0; i < count; i++) setTimeout(() => this.noiseBurst(260, 0.12, 0.07 * (1 - i * 0.1), 'lowpass', pan), i * 520);
  }

  /** Brief dip of the hum (used as an omen / hallucination). */
  humDip(seconds = 1.5): void {
    const ctx = this.ctx;
    if (!ctx || !this.ambience) return;
    const t = ctx.currentTime;
    const g = this.humGain.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(0.0, t, 0.05);
    g.setTargetAtTime(this.ambience.humGain * this.humStrength, t + seconds, 0.3);
  }

  /** Footstep; the surface changes the filter (carpet is soft, concrete clicks). */
  footstep(intensity = 1, surface: 'carpet' | 'concrete' | 'tile' | 'water' | 'metal' = 'carpet'): void {
    const ctx = this.ctx;
    if (!ctx) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    const base = surface === 'carpet' ? 380 : surface === 'concrete' ? 1100 : surface === 'tile' ? 1600 : 700;
    f.frequency.value = base + Math.random() * 120; // cosmetic only, not world gen
    const g = ctx.createGain();
    const t = ctx.currentTime;
    g.gain.setValueAtTime(0, t);
    g.gain.linearRampToValueAtTime(0.22 * intensity, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.001, t + (surface === 'carpet' ? 0.16 : 0.09));
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(t, Math.random() * 1.5, 0.2);
  }
}
