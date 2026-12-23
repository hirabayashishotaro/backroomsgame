/** Sky presets (pure data, shared by level definitions and the sky dome). */

export type SkyKind = 'day' | 'dusk' | 'night' | 'dawn' | 'void' | 'overcast' | 'synth' | 'vapor' | 'clear' | 'aurora' | 'ember' | 'haze';

export interface SkyDef {
  kind: SkyKind;
  /** Draw a sea of clouds below the horizon (groundless levels). */
  cloudSea?: boolean;
}

export interface SkyColors {
  top: number;
  horizon: number;
  bottom: number;
  sun: number;
  sunDir: [number, number, number];
  sunSize: number;
  stars: number;
  clouds: number;
  cloudColor: number;
  /** Optional: sun colour at its bottom edge, horizontal stripes cut through its lower half (retro sun). */
  sun2?: number;
  stripes?: number;
  /** Optional second disc (a pale moon beside the sun). */
  moon?: { dir: [number, number, number]; size: number; color: number };
}

export const SKY_PRESETS: Record<SkyKind, SkyColors> = {
  day: { top: 0x3f86d8, horizon: 0xbfe2f6, bottom: 0x9fc4d8, sun: 0xfff8e0, sunDir: [0.3, 0.75, -0.6], sunSize: 0.02, stars: 0, clouds: 0.55, cloudColor: 0xffffff },
  dusk: { top: 0x2a3166, horizon: 0xf09a5a, bottom: 0x5a3a4a, sun: 0xffb070, sunDir: [-0.7, 0.08, -0.7], sunSize: 0.03, stars: 0.15, clouds: 0.5, cloudColor: 0xf3a27a },
  night: { top: 0x040818, horizon: 0x1a2440, bottom: 0x080a14, sun: 0xe8eeff, sunDir: [0.4, 0.55, -0.7], sunSize: 0.012, stars: 1, clouds: 0.2, cloudColor: 0x2a3550 },
  dawn: { top: 0x2b3f6e, horizon: 0xf2a782, bottom: 0x8a94a8, sun: 0xffd2a0, sunDir: [0.2, 0.06, -1], sunSize: 0.035, stars: 0.25, clouds: 0.7, cloudColor: 0xd8c0c8 },
  void: { top: 0x000000, horizon: 0x05060a, bottom: 0x000000, sun: 0x000000, sunDir: [0, 1, 0], sunSize: 0, stars: 0.35, clouds: 0, cloudColor: 0x000000 },
  synth: { top: 0x02010c, horizon: 0x3a0a5a, bottom: 0x05020f, sun: 0xff7af4, sun2: 0xe010c8, stripes: 1, sunDir: [0, 0.11, -1], sunSize: 0.075, stars: 0.5, clouds: 0, cloudColor: 0x000000 },
  vapor: { top: 0x4a8af0, horizon: 0xe2b4f4, bottom: 0xb49ae8, sun: 0xffc4f4, sunDir: [0.18, 0.32, -1], sunSize: 0.05, stars: 0, clouds: 0.45, cloudColor: 0xf0c8f8, moon: { dir: [-0.12, 0.38, -1], size: 0.045, color: 0xe8f8d8 } },
  // For the boss arenas (and any random level): a clear blue noon, a green polar night, a sky over a fire.
  clear: { top: 0x2f7ed2, horizon: 0xcfe6f4, bottom: 0xa8c4d4, sun: 0xfffaea, sunDir: [0.62, 0.8, -0.35], sunSize: 0.012, stars: 0, clouds: 0.22, cloudColor: 0xffffff },
  aurora: { top: 0x061428, horizon: 0x1f6a6a, bottom: 0x0a1c28, sun: 0xdff4ff, sunDir: [-0.45, 0.6, -0.6], sunSize: 0.008, stars: 1, clouds: 0.62, cloudColor: 0x2fc49a },
  ember: { top: 0x1a0a10, horizon: 0xb8431c, bottom: 0x2a0c08, sun: 0xff8a40, sunDir: [-0.6, 0.3, -0.7], sunSize: 0.02, stars: 0.1, clouds: 0.75, cloudColor: 0x5a2420 },
  // Late afternoon in the safe town: warm light through a soft haze.
  haze: { top: 0x9cc4dc, horizon: 0xf6e6c4, bottom: 0xc8b890, sun: 0xfff2cc, sunDir: [-0.62, 0.6, 0.42], sunSize: 0.03, stars: 0, clouds: 0.38, cloudColor: 0xfffaec },
  overcast: { top: 0x7a8492, horizon: 0xb4bcc4, bottom: 0x8a929a, sun: 0xffffff, sunDir: [0, 1, 0], sunSize: 0, stars: 0, clouds: 0.9, cloudColor: 0xd0d6dc },
};

