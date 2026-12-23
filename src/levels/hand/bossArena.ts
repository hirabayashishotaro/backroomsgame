/**
 * Boss arenas: closed, round fighting grounds with a boss-class entity in the
 * middle. Six worlds (a white amphitheatre with a flower meadow, a frozen lake,
 * a crater, a round library, a flooded reservoir, an empty night stadium), and
 * every arena is put together from its number: the storeys of the ring, the
 * ground, the paths, the sky, the few things standing inside, the size and the
 * colours all vary, and now and then a part is borrowed from another world.
 *
 * The only way out at first is the white door you came through; another door
 * appears when the boss falls (game.ts). Weapons lie along the edge.
 * Ids: `boss:<theme>:<number>`. Pure (no three.js); deterministic from the id.
 */
import { hash01, hashInts, hashString, Rng } from '../../core/rng';
import { ALMOND_ONLY } from '../../items/lootTables';
import type { ItemId } from '../../items/itemDefs';
import { SKY_PRESETS, type SkyKind } from '../../systems/skyPresets';
import type { ChunkData, ItemSpawn } from '../../world/chunkData';
import type { LevelDefinition, LightSampler, SpawnPoint } from '../levelDefinition';
import { annulus, archBay, balustrade, block, bookBay, colonnadeBay, crag, flatQuad, face, organPipes, piece, PIECE_R, pillar, pipeMouth, prism, ribbon, ringFrame, seatsBay, wallQuad, windowBay, type BayMats, type PieceId } from '../shapes/arenaKit';
import { box, emptyOut, sampler, toChunk, type Light, type Out } from '../shapes/kit';

export const BOSS_PREFIX = 'boss:';
export const isBossLevel = (id: string) => id.startsWith(BOSS_PREFIX);

type World = 'colosseum' | 'glacier' | 'crater' | 'library' | 'reservoir' | 'stadium';
const WORLDS: World[] = ['colosseum', 'glacier', 'crater', 'library', 'reservoir', 'stadium'];
/** `mix`: put together freely from the parts of all of them, in colours of its own. */
export type ArenaTheme = World | 'mix';
export const ARENA_THEMES: ArenaTheme[] = [...WORLDS, 'mix'];
/** Share of arena doors that lead to such a free mixture. */
export const MIX_SHARE = 0.4;

/** Chunk size: the whole arena fits in the four chunks around the origin. */
export const ARENA_S = 64;
/** Nothing of the ring reaches further out than this. */
const OUTER = 62;

export type PathStyle = 'winding' | 'radial' | 'rings' | 'spiral' | 'cracks' | 'none';
type Storey =
  | { k: 'podium'; h: number; rail: boolean }
  | { k: 'moat'; mat: string; w: number }
  | { k: 'seats'; rows: number; mat: string }
  | { k: 'arcade'; h: number }
  | { k: 'windows'; h: number; lit: boolean }
  | { k: 'colonnade'; h: number }
  | { k: 'crag'; h: number; mat: string; layers: number }
  | { k: 'pipes'; h: number; rows: number }
  | { k: 'books'; h: number }
  | { k: 'ribs'; h: number; outfalls: number }
  | { k: 'catwalk' }
  | { k: 'led'; mat: string }
  | { k: 'canopy' }
  | { k: 'masts'; n: number };

export interface ArenaGenome {
  id: string;
  n: number;
  theme: ArenaTheme;
  name: string;
  /** Radius of the fighting ground (m) and bays around it. */
  R: number;
  bays: number;
  storeys: Storey[];
  /** The ring's stone and trim, and the ground (texture keys). */
  wall: string;
  trim: string;
  ground: string;
  /** Shallow water standing on the ground (material), or none. */
  wet: string | null;
  path: PathStyle;
  pathMat: string;
  /** Tufts of grass and flowers. */
  tufts: number;
  sky: SkyKind | null;
  props: PieceId[];
  propN: number;
  /** Banners hanging from the ring (material), or none. */
  banner: string | null;
  /** Direction (angle) of the entrance. */
  gate: number;
}

interface ThemeSpec {
  label: string;
  nouns: string[];
  walls: string[];
  trims: string[];
  grounds: string[];
  skies: Array<SkyKind | null>;
  paths: PathStyle[];
  pathMats: string[];
  props: PieceId[];
  storeys: (r: Rng) => Storey[];
  wet?: (r: Rng) => string | null;
  footstep: LevelDefinition['footstep'];
  ambience: LevelDefinition['ambience'];
  tint: [number, number, number];
}

const THEME: Record<World, ThemeSpec> = {
  colosseum: {
    label: '花野の円形闘技場',
    nouns: ['円形闘技場', '石の円環', '白亜の劇場', '花の競技場'],
    walls: ['gen:slabs:e9e6de:981', 'gen:slabs:e9e6de:981', 'gen:slabs:e4dac4:991', 'gen:slabs:e2d0c4:992', 'gen:slabs:c8c8ca:993'],
    trims: ['gen:marble:f4f2ec:982'],
    grounds: ['meadow', 'meadow', 'meadow', 'gen:sand:d8c690:205', 'gen:slabs:cdc6b6:983', 'gen:grass:7a9a4a:994'],
    skies: ['clear', 'clear', 'day', 'dawn', 'dusk', 'vapor'],
    paths: ['winding', 'winding', 'winding', 'radial', 'rings', 'spiral'],
    pathMats: ['flagstone', 'flagstone', 'path', 'stone'],
    props: ['cafe', 'cafe', 'lamp', 'cypress', 'column'],
    storeys: (r) => {
      const arcades = (n: number, h: number): Storey[] => Array.from({ length: n }, () => ({ k: 'arcade', h }) as Storey);
      const low = r.int(1, 2);
      return [
        { k: 'podium', h: 2.6 + r.float() * 1.2, rail: true },
        { k: 'seats', rows: r.int(4, 8), mat: 'wall' },
        ...arcades(low, 5 + r.float()),
        ...(r.chance(0.7) ? ([{ k: 'seats', rows: r.int(2, 4), mat: 'wall' }] as Storey[]) : []),
        ...arcades(r.int(1, 4 - low), 4.6 + r.float()),
        ...(r.chance(0.8) ? ([{ k: 'windows', h: 4, lit: false }] as Storey[]) : []),
        ...(r.chance(0.85) ? ([{ k: 'colonnade', h: 8 + r.float() * 2 }] as Storey[]) : arcades(1, 5)),
      ];
    },
    footstep: 'carpet',
    ambience: { humFreq: 0, humGain: 0, noiseGain: 0.05, noiseCutoff: 620 },
    tint: [1, 0.99, 0.96],
  },
  glacier: {
    label: '凍った湖',
    nouns: ['氷の円環', '凍った湖', '氷壁の底', '白い湖面'],
    walls: ['gen:ice:a8d4ec:984'],
    trims: ['gen:ice:d4ecf8:808', 'gen:snow:eef4fb:201'],
    grounds: ['gen:ice:a8d4ec:984', 'gen:ice:8cc4e4:995', 'gen:snow:eef4fb:201', 'gen:ice:5a94c0:985'],
    skies: ['aurora', 'aurora', 'dawn', 'night', 'clear', 'overcast'],
    paths: ['cracks', 'cracks', 'cracks', 'spiral', 'rings'],
    pathMats: ['ice-crack', 'ice-crack', 'snow'],
    props: ['icespire', 'icespire', 'lamp', 'column'],
    storeys: (r) => [
      ...(r.chance(0.4) ? ([{ k: 'podium', h: 1.4, rail: false }] as Storey[]) : []),
      { k: 'crag', h: 9 + r.float() * 7, mat: 'ice', layers: 1 },
      { k: 'crag', h: 20 + r.float() * 14, mat: r.pick(['ice-deep', 'ice-deep', 'snow', 'rock']), layers: r.int(1, 2) },
    ],
    footstep: 'tile',
    ambience: { humFreq: 0, humGain: 0, noiseGain: 0.075, noiseCutoff: 420 },
    tint: [0.92, 1, 1.08],
  },
  crater: {
    label: '火口の底',
    nouns: ['火口の底', '溶岩の環', '玄武岩の闘技場', '燃える窪地'],
    walls: ['gen:rock:5a504a:1024', 'gen:rock:4e4a50:1025', 'gen:rock:6a4a3e:1026'],
    trims: ['gen:rock:6e645e:1029', 'gen:rock:5a423a:1030'],
    grounds: ['gen:rock:6a605a:1027', 'gen:rock:5a524e:997', 'gen:sand:7a665a:998', 'gen:obsidian:2a1c3a:1028'],
    skies: ['ember', 'ember', 'dusk', 'night', 'overcast'],
    paths: ['cracks', 'cracks', 'cracks', 'rings', 'spiral'],
    pathMats: ['ember'],
    props: ['basalt', 'basalt', 'vent', 'column'],
    storeys: (r) => [
      ...(r.chance(0.8) ? ([{ k: 'moat', mat: 'lava', w: 3 + r.float() * 1.5 }] as Storey[]) : ([{ k: 'podium', h: 1.4, rail: false }] as Storey[])),
      ...(r.chance(0.7)
        ? ([{ k: 'pipes', h: 9 + r.float() * 7, rows: r.int(4, 6) }, { k: 'crag', h: 14 + r.float() * 10, mat: 'basalt', layers: 1 }] as Storey[])
        : ([{ k: 'crag', h: 10 + r.float() * 6, mat: 'basalt', layers: 1 }, { k: 'crag', h: 20 + r.float() * 10, mat: r.pick(['ash', 'rock']), layers: 1 }] as Storey[])),
    ],
    footstep: 'concrete',
    ambience: { humFreq: 30, humGain: 0.05, noiseGain: 0.07, noiseCutoff: 210 },
    tint: [1.08, 0.94, 0.86],
  },
  library: {
    label: '円形の大書庫',
    nouns: ['円形書庫', '本の井戸', '丸天井の書庫', '読む者のいない書庫'],
    walls: ['gen:wood:4a3420:81', 'gen:wood:5a2f1c:999', 'gen:marble:d8cdb8:1000', 'gen:wood:2e3a34:1001'],
    trims: ['gen:wood:6b4526:1002', 'gen:wood:7a5236:1003'],
    grounds: ['gen:parquet:7a4e2c:987', 'gen:parquet:7a4e2c:987', 'gen:parquet:4a3222:1004', 'vapor-check', 'gen:carpet:3a2a34:1005', 'gen:marble:c8bca8:1006'],
    skies: [null, null, null, null, 'night', 'dusk'],
    paths: ['rings', 'radial', 'radial', 'spiral', 'winding'],
    pathMats: ['red-carpet', 'red-carpet', 'fabric', 'marble'],
    props: ['desk', 'desk', 'bookpile', 'bookpile', 'lamp'],
    storeys: (r) => {
      const h = 4.6 + r.float() * 1.2;
      const n = r.int(4, 6);
      const out: Storey[] = Array.from({ length: n }, () => ({ k: 'books', h }) as Storey);
      if (r.chance(0.6)) out.splice(r.int(1, n - 1), 0, { k: 'arcade', h: 5 });
      if (r.chance(0.6)) out.push({ k: 'windows', h: 4, lit: true });
      return out;
    },
    footstep: 'carpet',
    ambience: { humFreq: 50, humGain: 0.012, noiseGain: 0.02, noiseCutoff: 260 },
    tint: [1.08, 0.93, 0.76],
  },
  reservoir: {
    label: '水の抜けた貯水槽',
    nouns: ['貯水槽', '排水の底', '水門の円筒', '沈んだ水槽'],
    walls: ['gen:concrete:8a8f8c:1007', 'gen:concrete:6f7a78:1008', 'gen:concrete:9a9484:1009', 'gen:tile:5fa8a8:1010'],
    trims: ['gen:metal:6a7470:1011', 'gen:concrete:5a605e:1012'],
    grounds: ['gen:floor-concrete:6a706c:1013', 'gen:floor-concrete:55605e:1014', 'gen:tile:4c7a7a:1015', 'gen:moss:3a5a2a:220'],
    skies: ['overcast', 'overcast', 'day', 'dawn', null, null],
    paths: ['radial', 'rings', 'none', 'spiral'],
    pathMats: ['grate', 'metal', 'stone'],
    props: ['pipe', 'pipe', 'lamp', 'barrier'],
    storeys: (r) => [
      { k: 'ribs', h: 7 + r.float() * 3, outfalls: r.int(4, 9) },
      { k: 'catwalk' },
      { k: 'ribs', h: 6 + r.float() * 4, outfalls: r.chance(0.5) ? r.int(3, 6) : 0 },
      { k: 'catwalk' },
      ...(r.chance(0.6) ? ([{ k: 'arcade', h: 6 }] as Storey[]) : ([{ k: 'windows', h: 5, lit: r.chance(0.4) }] as Storey[])),
      ...(r.chance(0.5) ? ([{ k: 'ribs', h: 6, outfalls: 0 }] as Storey[]) : []),
    ],
    wet: (r) => (r.chance(0.75) ? r.pick(['water-shallow', 'water-shallow', 'pool-water-mint']) : null),
    footstep: 'water',
    ambience: { humFreq: 40, humGain: 0.02, noiseGain: 0.085, noiseCutoff: 760 },
    tint: [0.94, 1.02, 1],
  },
  stadium: {
    label: '夜の無人競技場',
    nouns: ['無人競技場', '夜の観客席', '照明の環', '誰もいない試合場'],
    walls: ['gen:concrete:4a4e58:1016', 'gen:concrete:3a3e4c:1017', 'gen:panel:7b8fa8:1018'],
    trims: ['gen:metal:8a8e92:85', 'gen:metal:4a4e58:1019'],
    grounds: ['gen:grass:3f7a3a:1020', 'gen:grass:3f7a3a:1020', 'neon-grid', 'gen:floor-concrete:2c3038:1021', 'gen:carpet:6a2a30:1022'],
    skies: ['night', 'night', 'synth', 'dusk', 'aurora'],
    paths: ['rings', 'rings', 'radial', 'spiral'],
    pathMats: ['led-white', 'arena-trim', 'neon-cyan', 'neon-magenta'],
    props: ['barrier', 'barrier', 'barrier', 'lamp'],
    storeys: (r) => {
      const led = r.pick(['led-white', 'led-blue', 'led-red', 'neon-cyan', 'neon-magenta']);
      const seat = r.pick(['arena-seat', 'arena-seat', 'm-red', 'm-teal', 'm-blue']);
      return [
        { k: 'podium', h: 1.8, rail: false },
        { k: 'led', mat: led },
        { k: 'seats', rows: r.int(7, 10), mat: seat },
        { k: 'led', mat: led },
        ...(r.chance(0.6) ? ([{ k: 'windows', h: 4, lit: true }] as Storey[]) : []),
        { k: 'seats', rows: r.int(6, 9), mat: seat },
        ...(r.chance(0.65) ? ([{ k: 'canopy' }] as Storey[]) : []),
        { k: 'masts', n: r.int(4, 7) },
      ];
    },
    footstep: 'concrete',
    ambience: { humFreq: 100, humGain: 0.02, noiseGain: 0.035, noiseCutoff: 520 },
    tint: [0.98, 1, 1.05],
  },
};

function hue(h: number, s: number, l: number): string {
  const f = (n: number) => {
    const k = (n + (h - Math.floor(h)) * 12) % 12;
    return Math.round((l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255);
  };
  return [f(0), f(8), f(4)].map((q) => q.toString(16).padStart(2, '0')).join('');
}

/** A world of its own: a ring stacked from any of the parts, three related colours, any ground, sky and things. */
function mixSpec(n: number): ThemeSpec {
  const r = new Rng(hashString('arena-mix:' + n));
  const h = r.float();
  const sat = r.chance(0.25) ? 0.05 + r.float() * 0.1 : 0.18 + r.float() * 0.42;
  const pale = 0.32 + r.float() * 0.42;
  const tex = (kinds: string[], dh: number, l: number, s = sat) => `gen:${r.pick(kinds)}:${hue(h + dh, s, Math.max(0.16, Math.min(0.88, l)))}:${3000 + r.int(0, 5999)}`;
  const wall = tex(['slabs', 'slabs', 'marble', 'concrete', 'brick', 'tile', 'rock', 'wood', 'panel', 'metal', 'ice', 'stripes'], 0, pale);
  const trim = tex(['marble', 'metal', 'wood', 'slabs', 'concrete'], r.pick([0.08, 0.5, 0.33]), pale + (r.chance(0.5) ? 0.2 : -0.16), sat * 1.2);
  const from = () => THEME[r.pick(WORLDS)];
  const ground = r.chance(0.35) ? r.pick(from().grounds) : tex(['slabs', 'marble', 'tile', 'sand', 'parquet', 'carpet', 'floor-concrete', 'moss', 'obsidian', 'rock', 'grass', 'snow', 'ice'], r.pick([0, 0.12, 0.5]), 0.3 + r.float() * 0.4);
  const roofed = r.chance(0.18);
  const sky = r.pick<SkyKind>(['clear', 'day', 'dawn', 'dusk', 'night', 'overcast', 'synth', 'vapor', 'aurora', 'ember', 'void']);
  const looks = [from(), from()];
  const seats = r.pick(['wall', 'arena-seat', 'm-red', 'm-teal', 'm-blue', 'm-yellow']);
  const led = r.pick(['led-white', 'led-blue', 'led-red', 'neon-cyan', 'neon-magenta']);
  const crags = r.pick(['ice', 'ice-deep', 'snow', 'rock', 'basalt', 'ash']);
  const storeys = (): Storey[] => {
    const out: Storey[] = [];
    let deep = 0;
    const put = (s: Storey) => {
      out.push(s);
      deep += storeySize(s).d;
    };
    if (r.chance(0.2)) put({ k: 'moat', mat: r.pick(['lava', 'lava', 'water-shallow', 'pool-water-mint']), w: 2.5 + r.float() * 1.5 });
    // Something that closes the ring first, then anything on top of it.
    put(r.pick<() => Storey>([() => ({ k: 'podium', h: 1.8 + r.float() * 2, rail: r.chance(0.5) }), () => ({ k: 'arcade', h: 5 + r.float() * 1.5 }), () => ({ k: 'books', h: 4.6 + r.float() }), () => ({ k: 'ribs', h: 5 + r.float() * 4, outfalls: r.chance(0.5) ? r.int(3, 8) : 0 })])());
    const parts: Array<() => Storey> = [
      () => ({ k: 'seats', rows: r.int(3, 8), mat: seats }),
      () => ({ k: 'seats', rows: r.int(3, 6), mat: seats }),
      () => ({ k: 'arcade', h: 4.6 + r.float() * 1.4 }),
      () => ({ k: 'windows', h: 4, lit: r.chance(0.5) }),
      () => ({ k: 'colonnade', h: 6 + r.float() * 3 }),
      () => ({ k: 'books', h: 4.6 }),
      () => ({ k: 'ribs', h: 4 + r.float() * 3, outfalls: r.chance(0.3) ? r.int(2, 5) : 0 }),
      () => ({ k: 'led', mat: led }),
      () => ({ k: 'catwalk' }),
    ];
    let last = '';
    for (let i = 0, want = r.int(2, 6); i < want; i++) {
      const s = r.pick(parts)();
      if (deep + storeySize(s).d > 17 || (s.k === last && s.k !== 'arcade' && s.k !== 'books')) continue;
      put(s);
      last = s.k;
    }
    const top = out.reduce((s, q) => s + storeySize(q).h, 0);
    const end = r.float();
    // Behind it all: cliffs, a leaning roof, or light masts.
    if (roofed) return out;
    if (end < 0.35) put({ k: 'crag', h: top + 6 + r.float() * 10, mat: crags, layers: 1 });
    else if (end < 0.5) put({ k: 'canopy' });
    if (end > 0.42 && end < 0.75) put({ k: 'masts', n: r.int(4, 7) });
    return out;
  };
  return {
    label: '寄せ集めの闘技場',
    nouns: ['寄せ集めの円環', '継ぎはぎの闘技場', 'どこでもない円形', '混ざりあった舞台', '名のない円環', '拾い集めた競技場'],
    walls: [wall],
    trims: [trim],
    grounds: [ground],
    skies: [roofed ? null : sky],
    paths: ['winding', 'radial', 'rings', 'spiral', 'cracks', 'none'],
    pathMats: ['flagstone', 'path', 'stone', 'ice-crack', 'snow', 'ember', 'red-carpet', 'marble', 'grate', 'metal', 'led-white', 'arena-trim', 'neon-cyan', 'neon-magenta'],
    props: WORLDS.flatMap((w) => THEME[w].props),
    storeys,
    wet: (q) => (q.chance(0.15) ? q.pick(['water-shallow', 'pool-water-mint']) : null),
    footstep: looks[0].footstep === 'water' ? 'concrete' : looks[0].footstep,
    ambience: looks[1].ambience,
    tint: looks[0].tint,
  };
}

/** (Made afresh each time: a mixture's `storeys` goes on drawing from its own numbers.) */
const specOf = (theme: ArenaTheme, n: number): ThemeSpec => (theme === 'mix' ? mixSpec(n) : THEME[theme]);

const ADJ = ['静かな', '忘れられた', '待っている', '終わらない', '名前のない', '閉ざされた', '風の止まった', '誰かが見ている', '最後の', '遠い日の'];

/** Metres a storey reaches back, and its height. */
function storeySize(s: Storey): { d: number; h: number } {
  switch (s.k) {
    case 'podium':
      return { d: 0.9, h: s.h };
    case 'moat':
      return { d: s.w + 0.6, h: 0 };
    case 'seats':
      return { d: s.rows * 0.8 + 0.6, h: s.rows * 0.5 };
    case 'colonnade':
      return { d: 3.4, h: s.h };
    case 'crag':
      return { d: 3 + s.layers * 2, h: 0 };
    case 'pipes':
      return { d: s.rows * 1.45 + 1, h: s.h * 0.5 };
    case 'catwalk':
      return { d: 0.3, h: 0.3 };
    case 'led':
      return { d: 0.1, h: 0.9 };
    case 'canopy':
    case 'masts':
      return { d: 0, h: 0 };
    default:
      return { d: 0.5, h: s.h };
  }
}

const cache = new Map<string, ArenaGenome>();

/** Everything about an arena, from its id. */
export function arenaGenome(id: string): ArenaGenome {
  const hit = cache.get(id);
  if (hit) return hit;
  const [, t, num] = id.split(':');
  const theme = (ARENA_THEMES as string[]).includes(t) ? (t as ArenaTheme) : WORLDS[hashString(id) % WORLDS.length];
  const n = Number(num) || 0;
  const r = new Rng(hashString('arena:' + theme + ':' + n));
  const T = specOf(theme, n);
  /** Now and then a part comes from another of these worlds. */
  const other = () => THEME[r.pick(WORLDS)];
  const storeys = T.storeys(r);
  const deep = storeys.reduce((s, q) => s + storeySize(q).d, 0) + (storeys.some((q) => q.k === 'colonnade') ? 1 : 0);
  const R = Math.min(34 + r.float() * 8, OUTER - 1 - deep);
  const groundFrom = theme !== 'mix' && r.chance(0.22) ? other() : T;
  const ground = r.pick(groundFrom.grounds);
  const skyFrom = theme !== 'mix' && T.skies.every((s) => s) && r.chance(0.2) ? other() : T;
  const sky = r.pick(skyFrom.skies) ?? (T.skies.includes(null) ? null : r.pick(T.skies));
  const propsFrom = r.chance(0.2) ? other() : T;
  const g: ArenaGenome = {
    id,
    n,
    theme,
    name: r.pick(ADJ) + r.pick(T.nouns),
    R,
    bays: Math.round((2 * Math.PI * R) / (3.8 + r.float() * 1.2) / 2) * 2,
    storeys,
    wall: r.pick(T.walls),
    trim: r.pick(T.trims),
    ground,
    wet: T.wet?.(r) ?? null,
    path: r.pick(T.paths),
    pathMat: r.pick(T.pathMats),
    tufts: ground === 'meadow' ? 900 : ground.startsWith('gen:grass') || ground.startsWith('gen:moss') ? 260 : 0,
    sky,
    props: [r.pick(propsFrom.props), r.pick(T.props), r.pick(T.props)],
    propN: r.int(4, 9),
    banner: r.chance(theme === 'colosseum' || theme === 'stadium' || theme === 'mix' ? 0.35 : 0.08) ? r.pick(['m-red', 'm-blue', 'm-yellow', 'fabric']) : null,
    gate: r.float() * Math.PI * 2,
  };
  cache.set(id, g);
  if (cache.size > 200) cache.delete(cache.keys().next().value!);
  return g;
}

/** Arenas for the developer's boss fights: numbers no door ever leads to (see randomArenaId). */
const TEST_FROM = 100000;
export const isBossTest = (id: string) => isBossLevel(id) && Number(id.split(':')[2]) >= TEST_FROM;
/** The first such arena from `start` on that satisfies `ok` (e.g. holds a certain boss). */
export function bossTestArena(theme: ArenaTheme, start: number, ok: (id: string) => boolean): string {
  let n = TEST_FROM + start;
  while (!ok(`${BOSS_PREFIX}${theme}:${n}`)) n++;
  return `${BOSS_PREFIX}${theme}:${n}`;
}

/** A random arena for a door, from a hash. */
export function randomArenaId(h: number): string {
  const theme = hash01(h, 772) < MIX_SHARE ? 'mix' : WORLDS[(h >>> 0) % WORLDS.length];
  return BOSS_PREFIX + theme + ':' + (1 + (hashInts(h, 771) >>> 0) % 99999);
}

// ---------------------------------------------------------------------------
// Building
// ---------------------------------------------------------------------------

interface Built {
  out: Out;
  /** Highest point and radius of the ring (for its shadow). */
  topY: number;
  topR: number;
  wallH: number;
  slots: Slot[];
}

export interface Slot {
  x: number;
  z: number;
  y: number;
  kind: 'weapon' | 'ammo' | 'water';
  id: ItemId;
  rot: number;
}

const M: BayMats = { wall: 'wall', trim: 'ceiling' };

function buildRing(g: ArenaGenome, seed: number, o: Out): { topY: number; topR: number; wallH: number } {
  const P = o.polys;
  const R = g.R;
  const F = ringFrame(R);
  const W = (2 * Math.PI * R) / g.bays;
  const bay = (fn: (u0: number, u1: number, i: number) => void) => {
    for (let i = 0; i < g.bays; i++) fn(i * W, (i + 1) * W, i);
  };
  let d = 0;
  let y = 0;
  let wallH = 0;
  g.storeys.forEach((s, si) => {
    const salt = 3000 + si * 40;
    const first = si === 0;
    switch (s.k) {
      case 'podium': {
        const every = Math.max(6, Math.round(g.bays / 6));
        bay((u0, u1, i) => {
          if (s.h > 2.4 && i % every === 0) archBay(P, F, u0, u1, 0, s.h, d, M, { depth: 2.2, pier: 0.3, pilaster: false, cornice: false });
          else {
            wallQuad(P, F, u0, 0, u1, s.h, d, 'wall');
            if (s.h > 2) block(P, F, u0 - 0.2, 0, d - 0.1, u0 + 0.2, s.h, d, 'ceiling', { sides: true });
          }
          block(P, F, u0, 0, d - 0.18, u1, 0.28, d, 'ceiling');
          block(P, F, u0, s.h, d - 0.14, u1, s.h + 0.2, d + 0.9, 'ceiling', { under: true });
          if (s.rail) balustrade(P, F, u0, u1, s.h + 0.2, d, 'ceiling', 5);
        });
        if (first) wallH = s.h;
        y = s.h + 0.2;
        d += 0.9;
        break;
      }
      case 'moat': {
        // A low parapet, and behind it a channel of something glowing (or flowing).
        bay((u0, u1) => block(P, F, u0, 0, 0, u1, 1, 0.6, 'ceiling', { back: true }));
        annulus(P, R + 0.6, R + 0.6 + s.w + 1.2, 0.55, 72, s.mat);
        for (let i = 0; i < 24; i++) o.lights.push({ x: Math.cos((i / 24) * Math.PI * 2) * (R + 2), y: 2.2, z: Math.sin((i / 24) * Math.PI * 2) * (R + 2), I: 3.2 });
        // Falls feeding it.
        for (let i = 0; i < 5; i++) {
          const u = ((i + hash01(seed, salt, i) * 0.7) / 5) * 2 * Math.PI * R;
          const w = 0.7 + hash01(seed, salt + 1, i) * 1.4;
          wallQuad(P, F, u - w, 0.5, u + w, 11 + hash01(seed, salt + 2, i) * 6, s.w - 0.25, s.mat);
        }
        wallH = 1;
        d += s.w + 0.6;
        break;
      }
      case 'seats': {
        bay((u0, u1, i) => {
          const aisle = i % 6 === 0;
          const mat = aisle ? 'ceiling' : s.mat;
          seatsBay(P, F, u0, u1, y, d, s.rows, 0.5, 0.8, mat, s.mat === 'wall' ? mat : aisle ? 'ceiling' : 'wall');
          // Coloured seats: a row of backs on every step.
          if (s.mat !== 'wall' && !aisle)
            for (let r = 0; r < s.rows; r++) block(P, F, u0 + 0.12, y + (r + 1) * 0.5, d + r * 0.8 + 0.42, u1 - 0.12, y + (r + 1) * 0.5 + 0.46, d + r * 0.8 + 0.54, s.mat, { shade: 0.95 });
          flatQuad(P, F, u0, u1, d + s.rows * 0.8, d + s.rows * 0.8 + 0.8, y + s.rows * 0.5, 'wall');
        });
        d += s.rows * 0.8 + 0.6;
        y += s.rows * 0.5;
        break;
      }
      case 'arcade':
        bay((u0, u1) => archBay(P, F, u0, u1, y, y + s.h, d, M, { back: g.theme === 'library' ? 'lantern' : undefined }));
        if (first) wallH = s.h;
        y += s.h;
        d += 0.5;
        break;
      case 'windows':
        bay((u0, u1) => windowBay(P, F, u0, u1, y, y + s.h, d, M, s.lit ? 'lantern' : 'wall'));
        y += s.h;
        d += 0.5;
        break;
      case 'colonnade':
        bay((u0, u1) => colonnadeBay(P, F, u0, u1, y, y + s.h, d, M));
        y += s.h;
        d += 3.4;
        break;
      case 'crag':
        crag(P, R, d, 0, s.h, seed, salt, s.mat, { wide: 3.2 + si, rows: 6, rough: 2.2, lean: 2.4, jag: 0.8 });
        if (s.layers > 1) crag(P, R, d + 3, 0, s.h * 1.35, seed, salt + 9, s.mat, { wide: 7, rows: 5, rough: 2.4, lean: 1.5, jag: 0.9 });
        if (first) wallH = s.h * 0.5;
        y = Math.max(y, s.h);
        d += 3 + s.layers * 2;
        break;
      case 'pipes':
        organPipes(P, R, d, 0, s.h, s.rows, seed, salt, 'wall');
        if (first) wallH = 3;
        y = Math.max(y, s.h * 0.5);
        d += s.rows * 1.45 + 1;
        break;
      case 'books':
        bay((u0, u1) => bookBay(P, F, u0, u1, y, y + s.h, d, M));
        if (first) wallH = s.h;
        y += s.h;
        d += 0.5;
        break;
      case 'ribs': {
        bay((u0, u1, i) => {
          wallQuad(P, F, u0, y, u1, y + s.h, d, 'wall');
          if (i % 2 === 0) block(P, F, u0 - 0.35, y, d - 0.5, u0 + 0.35, y + s.h, d, 'wall', { sides: true });
          block(P, F, u0, y + s.h * 0.62, d - 0.12, u1, y + s.h * 0.62 + 0.3, d, 'ceiling', { under: true });
        });
        for (let i = 0; i < s.outfalls; i++) {
          // A pipe mouth with water falling to the floor.
          const b = Math.floor(((i + 0.2 + hash01(seed, salt, i) * 0.5) / s.outfalls) * g.bays);
          const u = (b + 0.5 + (b % 2 ? 0 : 0.35)) * W;
          const py = y + s.h * (0.35 + hash01(seed, salt + 1, i) * 0.2);
          pipeMouth(P, F, u, py, d);
          const run = hash01(seed, salt + 2, i) < 0.75;
          if (run) {
            wallQuad(P, F, u - 0.55, 0.1, u + 0.55, py - 0.1, d - 0.95, 'falling-water');
            const [x, , z] = F(u, 0, d - 0.95);
            prism(P, x, z, 1.1, 1.1, 0.1, 0.15, 12, 'falling-water');
          }
        }
        if (first) wallH = s.h;
        y += s.h;
        d += 0.5;
        break;
      }
      case 'catwalk':
        bay((u0, u1) => {
          block(P, F, u0, y, d - 1.7, u1, y + 0.12, d + 0.3, 'grate', { under: true });
          block(P, F, u0, y + 1.0, d - 1.7, u1, y + 1.07, d - 1.62, 'hazard', { under: true, back: true });
          block(P, F, u0 - 0.03, y + 0.1, d - 1.68, u0 + 0.03, y + 1.0, d - 1.62, 'metal', { sides: true, back: true });
        });
        y += 0.3;
        break;
      case 'led':
        bay((u0, u1) => {
          block(P, F, u0, y, d - 0.05, u1, y + 0.9, d + 0.8, 'dark');
          wallQuad(P, F, u0, y + 0.12, u1, y + 0.78, d - 0.09, s.mat);
        });
        for (let i = 0; i < 16; i++) o.lights.push({ x: Math.cos((i / 16) * Math.PI * 2) * (R + d - 2), y: y + 1, z: Math.sin((i / 16) * Math.PI * 2) * (R + d - 2), I: 0.9 });
        y += 0.9;
        break;
      case 'canopy': {
        // A roof ring leaning in over the upper seats, lights along its lip.
        const yy = y + 7;
        bay((u0, u1, i) => {
          face(P, F, [[u0, yy, d + 1.5], [u1, yy, d + 1.5], [u1, yy + 2.4, d - 9], [u0, yy + 2.4, d - 9]], [[u0, 0], [u1, 0], [u1, 10], [u0, 10]], 'metal', 0.55);
          block(P, F, u0, yy + 2.3, d - 9.3, u1, yy + 2.9, d - 9, 'ceiling', { under: true });
          block(P, F, u0 + W * 0.2, yy + 2.1, d - 9.2, u1 - W * 0.2, yy + 2.3, d - 8.9, 'led-white', { under: true, shade: 1 });
          wallQuad(P, F, u0, y, u1, yy, d + 1.4, 'wall', 0.5);
          if (i % 4 === 0) pillar(P, F, u0, y, yy, d + 0.8, 0.25, 'ceiling', 6);
        });
        for (let i = 0; i < 20; i++) o.lights.push({ x: Math.cos((i / 20) * Math.PI * 2) * (R + d - 9), y: yy + 1.5, z: Math.sin((i / 20) * Math.PI * 2) * (R + d - 9), I: 2.4 });
        break;
      }
      case 'masts':
        for (let i = 0; i < s.n; i++) {
          const a = ((i + 0.5) / s.n) * Math.PI * 2;
          const r = Math.min(OUTER - 1.5, R + d + 0.6);
          // (Outside the seats: seen, never reached.)
          const t = { polys: P, solids: [] };
          piece(t, 'mast', Math.cos(a) * r, y, Math.sin(a) * r, Math.atan2(-Math.cos(a), -Math.sin(a)), 1.7, 0.5);
          for (const q of [0.35, 0.7]) o.lights.push({ x: Math.cos(a) * R * q, y: 11, z: Math.sin(a) * R * q, I: 7 });
        }
        break;
    }
  });
  if (g.banner) {
    const every = Math.max(4, Math.round(g.bays / 12));
    const h0 = Math.max(wallH + 3, y * 0.42);
    const mat = g.banner;
    const back = g.storeys.slice(0, 3).reduce((s, q) => s + storeySize(q).d, 0) - 0.6;
    bay((u0, u1, i) => {
      if (i % every === 2) block(P, F, u0 + W * 0.24, h0, back - 0.6, u1 - W * 0.24, h0 + 7, back - 0.5, mat, { sides: true, back: true, under: true });
    });
  }
  const topR = R + d;
  if (!g.sky) buildDome(g, o, topR, y);
  return { topY: y, topR, wallH };
}

/** A domed roof with a round opening at the top. */
function buildDome(g: ArenaGenome, o: Out, r: number, y0: number): void {
  const P = o.polys;
  const rows = 9;
  const H = r * 0.42;
  const eye = 6;
  const n = g.bays;
  const at = (i: number, k: number): [number, number, number] => {
    const t = (k / rows) * (Math.PI / 2);
    const q = eye + (r + 0.6 - eye) * Math.cos(t);
    const a = (i / n) * Math.PI * 2;
    return [Math.cos(a) * q, y0 + Math.sin(t) * H, Math.sin(a) * q];
  };
  const mat = g.theme === 'library' ? 'arena-coffer' : 'wall';
  for (let i = 0; i < n; i++)
    for (let k = 0; k < rows; k++) {
      // One coffer per pair of bays and row.
      const u = i * 2;
      P.push({ mat, p: [...at(i, k), ...at(i + 1, k), ...at(i + 1, k + 1), ...at(i, k + 1)], uv: [u, k * 4, u + 2, k * 4, u + 2, k * 4 + 4, u, k * 4 + 4], shade: 0.95 - k * 0.02 });
    }
  // Ribs
  for (let i = 0; i < n; i += Math.max(2, Math.round(n / 12)))
    for (let k = 0; k < rows; k++) {
      const [a, b] = [at(i - 0.14, k), at(i + 0.14, k)];
      const [c, e] = [at(i + 0.14, k + 1), at(i - 0.14, k + 1)];
      const inn = (v: number[]) => [v[0] * 0.985, v[1] - 0.3, v[2] * 0.985];
      P.push({ mat: 'ceiling', p: [...inn(a), ...inn(b), ...inn(c), ...inn(e)], uv: [0, k * 3, 1, k * 3, 1, k * 3 + 3, 0, k * 3 + 3] });
    }
  // The eye: pale daylight.
  for (let i = 0; i < 24; i++) {
    const [a, b] = [(i / 24) * Math.PI * 2, ((i + 1) / 24) * Math.PI * 2];
    P.push({ mat: 'daylight', p: [0, y0 + H, 0, Math.cos(a) * eye, y0 + H, Math.sin(a) * eye, Math.cos(b) * eye, y0 + H, Math.sin(b) * eye], uv: [0, 0, 1, 0, 1, 1] });
  }
}

/** Paths, cracks or painted lines on the ground. */
function buildGround(g: ArenaGenome, seed: number, o: Out): void {
  const P = o.polys;
  const { R } = g;
  let layer = 0;
  const lift = () => 0.02 + layer++ * 0.004;
  const thin = g.path === 'cracks' || g.theme === 'stadium';
  const polar = (a: number, r: number): [number, number] => [Math.cos(a) * r, Math.sin(a) * r];
  // The rim, where things lie.
  if (g.theme !== 'glacier' && g.theme !== 'crater') annulus(P, R - 3, R + 0.1, 0.015, 96, g.theme === 'library' ? 'ceiling' : g.theme === 'colosseum' ? g.pathMat : 'stone', 0.95, 2);
  switch (g.path) {
    case 'winding': {
      // Gates around the edge, a ring of crossings, a clearing in the middle; everything joined by curving paths.
      const gates = 6 + (seed % 3);
      const cross = 5 + ((seed >>> 3) % 3);
      const nodes = Array.from({ length: cross }, (_, i) => polar(g.gate + ((i + 0.5 + (hash01(seed, 3101, i) - 0.5) * 0.6) / cross) * Math.PI * 2, R * (0.42 + hash01(seed, 3102, i) * 0.2)));
      const curve = (a: [number, number], b: [number, number], k: number, w: number) => {
        const L = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
        const amp = (hash01(seed, 3103, k) < 0.5 ? -1 : 1) * L * (0.08 + hash01(seed, 3104, k) * 0.1);
        const waves = L > 16 ? 2 : 1;
        const n = Math.max(10, Math.round(L / 0.9));
        const pts = Array.from({ length: n + 1 }, (_, i) => {
          const t = i / n;
          const s = Math.sin(t * Math.PI * waves) * amp;
          return [a[0] + (b[0] - a[0]) * t - ((b[1] - a[1]) / L) * s, a[1] + (b[1] - a[1]) * t + ((b[0] - a[0]) / L) * s] as [number, number];
        });
        // Slightly wider where paths meet.
        ribbon(P, pts, (t) => w * (1 + 0.5 * Math.pow(Math.abs(t * 2 - 1), 6)), lift(), g.pathMat);
      };
      for (let i = 0; i < gates; i++) {
        const a = g.gate + (i / gates) * Math.PI * 2;
        const from = polar(a, R - 2.2);
        const near = nodes.map((q, k) => ({ k, d: Math.hypot(q[0] - from[0], q[1] - from[1]) })).sort((p, q) => p.d - q.d);
        curve(from, nodes[near[0].k], i, 1.9);
      }
      nodes.forEach((q, i) => {
        curve(q, nodes[(i + 1) % cross], 20 + i, 1.6);
        if (i % 2 === 0) curve(q, polar(Math.atan2(q[1], q[0]), 5), 40 + i, 1.9);
      });
      annulus(P, 0, 6, lift(), 40, g.pathMat);
      break;
    }
    case 'radial': {
      const n = 4 + (seed % 5);
      for (let i = 0; i < n; i++) ribbon(P, Array.from({ length: 22 }, (_, k) => polar(g.gate + (i / n) * Math.PI * 2, 5 + ((R - 7.5) * k) / 21)), () => (thin ? 0.16 : 2), lift(), g.pathMat);
      annulus(P, thin ? 5.85 : 0, 6, lift(), 48, g.pathMat);
      break;
    }
    case 'rings': {
      const n = 2 + (seed % 3);
      for (let i = 0; i < n; i++) {
        const r = 6 + ((R - 12) * i) / Math.max(1, n - 1);
        annulus(P, r, r + (thin ? 0.16 : 1.5), lift(), 72, g.pathMat);
      }
      if (thin) for (let i = 0; i < 2; i++) ribbon(P, Array.from({ length: 20 }, (_, k) => polar(g.gate + i * Math.PI, 6 + ((R - 12) * k) / 19)), () => 0.16, lift(), g.pathMat);
      break;
    }
    case 'spiral': {
      const turns = 1.6 + hash01(seed, 3110) * 1.2;
      const arms = 1 + (seed % 3);
      for (let q = 0; q < arms; q++) ribbon(P, Array.from({ length: 110 }, (_, k) => polar(g.gate + (q / arms) * Math.PI * 2 + (k / 109) * turns * Math.PI * 2, 5 + ((R - 8) * k) / 109)), () => (thin ? 0.18 : 1.6), lift(), g.pathMat);
      break;
    }
    case 'cracks': {
      // Forking fissures running out from the middle.
      const n = 7 + (seed % 5);
      const crack = (a: number, r0: number, r1: number, w: number, k: number) => {
        let ang = a;
        const pts: Array<[number, number]> = [];
        const steps = Math.max(3, Math.round((r1 - r0) / 1.7));
        for (let i = 0; i <= steps; i++) {
          pts.push(polar(ang, r0 + ((r1 - r0) * i) / steps));
          ang += (hash01(seed, 3120, k, i) - 0.5) * (2.6 / (4 + i));
          if (w > 0.08 && i > 2 && i < steps - 2 && hash01(seed, 3121, k, i) < 0.3) crack(ang + (hash01(seed, 3122, k, i) - 0.5) * 0.3, r0 + ((r1 - r0) * i) / steps, Math.min(R - 1, r0 + ((r1 - r0) * i) / steps + 4 + hash01(seed, 3123, k, i) * 9), w * 0.45, k * 31 + i + 100);
        }
        ribbon(P, pts, (t) => w * (1 - t * 0.85), 0.02 + ((layer++ % 12) * 0.003), g.pathMat);
      };
      const w = g.pathMat === 'ember' ? 0.42 : 0.3;
      for (let i = 0; i < n; i++) crack(g.gate + ((i + hash01(seed, 3124, i) * 0.7) / n) * Math.PI * 2, 2.5, R - 0.5 - hash01(seed, 3125, i) * 9, w, i + 1);
      if (g.pathMat === 'ember') for (let i = 0; i < 6; i++) o.lights.push({ x: Math.cos(i) * 9, y: 1.5, z: Math.sin(i) * 9, I: 0.7 });
      break;
    }
  }
}

/** Distance from a point to the nearest path is not tracked: tufts simply keep off the clearing and the rim. */
function buildTufts(g: ArenaGenome, seed: number, o: Out): void {
  if (!g.tufts) return;
  const paths = o.polys.filter((p) => p.mat === g.pathMat && p.p[1] < 0.3);
  // Coarse occupancy of the paths (0.5 m cells).
  const taken = new Set<string>();
  for (const p of paths) {
    const xs = [0, 3, 6, 9].filter((i) => i < p.p.length).map((i) => p.p[i]);
    const zs = [2, 5, 8, 11].filter((i) => i < p.p.length).map((i) => p.p[i]);
    for (let x = Math.floor(Math.min(...xs) * 2 - 0.4); x <= Math.max(...xs) * 2 + 0.4; x++) for (let z = Math.floor(Math.min(...zs) * 2 - 0.4); z <= Math.max(...zs) * 2 + 0.4; z++) taken.add(x + ',' + z);
  }
  for (let i = 0; i < g.tufts; i++) {
    const a = hash01(seed, 3201, i) * Math.PI * 2;
    const r = Math.sqrt(hash01(seed, 3202, i)) * (g.R - 3.6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (r < 6.5 || taken.has(Math.floor(x * 2) + ',' + Math.floor(z * 2))) continue;
    const s = 0.4 + hash01(seed, 3203, i) * 0.55;
    const h = 0.22 + hash01(seed, 3204, i) * 0.3;
    const t = hash01(seed, 3205, i) * Math.PI;
    for (const q of [t, t + Math.PI / 2]) {
      const [cx, cz] = [Math.cos(q) * s, Math.sin(q) * s];
      o.polys.push({ mat: 'grass-tuft', p: [x - cx, 0, z - cz, x + cx, 0, z + cz, x + cx, h, z + cz, x - cx, h, z - cz], uv: [0, 0, 1, 0, 1, 0.98, 0, 0.98], shade: 1.05 });
    }
  }
}

/** The few things standing inside: never in the middle, never by the entrance. */
function buildProps(g: ArenaGenome, seed: number, o: Out): void {
  const spots: Array<[number, number]> = [];
  const e: [number, number] = [Math.cos(g.gate) * (g.R - 4.5), Math.sin(g.gate) * (g.R - 4.5)];
  for (let k = 0; k < 200 && spots.length < g.propN; k++) {
    const id = g.props[spots.length % g.props.length];
    const s = id === 'icespire' || id === 'basalt' ? 0.9 + hash01(seed, 3301, k) * 0.7 : 1;
    const a = hash01(seed, 3302, k) * Math.PI * 2;
    const r = 13 + hash01(seed, 3303, k) * (g.R - 13 - 6);
    const x = Math.cos(a) * r;
    const z = Math.sin(a) * r;
    if (Math.hypot(x - e[0], z - e[1]) < 7 + PIECE_R[id] || spots.some(([px, pz]) => Math.hypot(px - x, pz - z) < 8)) continue;
    spots.push([x, z]);
    piece(o, id, x, 0, z, Math.floor(hash01(seed, 3304, k) * 4) * (Math.PI / 2), s, hash01(seed, 3305, k));
    if (id === 'lamp' || id === 'vent' || id === 'desk') o.lights.push({ x, y: id === 'lamp' ? 2.8 : 1.6, z, I: 1.6 });
  }
}

const AMMO_FOR: Partial<Record<ItemId, ItemId>> = { pistol: 'ammo_pistol', shotgun: 'ammo_shotgun', magnum: 'ammo_magnum', rocket: 'ammo_rocket' };

/** Weapons on low plinths, ammunition and almond water, all along the edge. */
function buildItems(g: ArenaGenome, seed: number, o: Out): Slot[] {
  const r = new Rng(hashInts(seed, 3401));
  // Always something that never runs out (the axe), and something for every kind of player.
  const weapons: ItemId[] = ['axe', 'pistol', 'shotgun', 'magnum', 'kunai', r.pick<ItemId>(['laser', 'rocket']), r.pick<ItemId>(['shotgun', 'magnum', 'kunai', 'laser'])];
  const ammo = weapons.map((w) => AMMO_FOR[w]).filter((a): a is ItemId => !!a);
  ammo.push('ammo_pistol', 'ammo_shotgun', 'ammo_magnum', r.pick<ItemId>(['ammo_rocket', 'ammo_shotgun', 'ammo_magnum']));
  const list: Array<{ id: ItemId; kind: Slot['kind'] }> = [...weapons.map((id) => ({ id, kind: 'weapon' as const })), ...ammo.map((id) => ({ id, kind: 'ammo' as const })), ...Array.from({ length: 4 }, () => ({ id: 'almond_water' as ItemId, kind: 'water' as const }))];
  for (let i = list.length - 1; i > 0; i--) {
    const j = r.int(0, i);
    [list[i], list[j]] = [list[j], list[i]];
  }
  const slots: Slot[] = [];
  // Even spacing around the whole rim except the few metres at the entrance.
  const gap = 5 / g.R;
  list.forEach((it, i) => {
    const a = g.gate + gap + ((i + 0.5 + (r.float() - 0.5) * 0.5) / list.length) * (Math.PI * 2 - 2 * gap);
    const q = g.R - 1.5 - r.float() * 0.8;
    const x = Math.cos(a) * q;
    const z = Math.sin(a) * q;
    const y = it.kind === 'weapon' ? 0.4 : g.wet ? 0.1 : 0.02;
    if (it.kind === 'weapon') {
      prism(o.polys, x, z, 0.62, 0.55, 0, 0.4, 10, 'ceiling');
      o.solids.push({ minX: x - 0.45, maxX: x + 0.45, minY: 0, maxY: 0.4, minZ: z - 0.45, maxZ: z + 0.45, mat: 'hidden' });
    }
    slots.push({ x, z, y, kind: it.kind, id: it.id, rot: r.float() * 6.28 });
  });
  return slots;
}

const built = new Map<string, Built>();

function build(id: string): Built {
  const hit = built.get(id);
  if (hit) return hit;
  const g = arenaGenome(id);
  // From the id alone, so an arena looks the same however you reach it.
  const seed = hashString('arena-build:' + id);
  const o = emptyOut();
  const ring = buildRing(g, seed, o);
  buildGround(g, seed, o);
  buildTufts(g, seed, o);
  buildProps(g, seed, o);
  const slots = buildItems(g, seed, o);
  const b: Built = { out: o, ...ring, slots };
  built.set(id, b);
  if (built.size > 3) built.delete(built.keys().next().value!);
  return b;
}

function chunkOf(ctx: Parameters<LevelDefinition['generator']>[0], id: string, cx: number, cz: number): ChunkData {
  const S = ARENA_S;
  const o = emptyOut();
  if (cx < -1 || cx > 0 || cz < -1 || cz > 0) return toChunk(ctx, cx, cz, 0, S, o);
  const g = arenaGenome(id);
  const b = build(id);
  const ox = cx * S;
  const oz = cz * S;
  const mine = (x: number, z: number) => x >= ox && x < ox + S && z >= oz && z < oz + S;
  // Each polygon belongs to the chunk its middle is in.
  for (const p of b.out.polys) {
    const n = p.p.length / 3;
    let mx = 0;
    let mz = 0;
    for (let i = 0; i < n; i++) (mx += p.p[i * 3] / n), (mz += p.p[i * 3 + 2] / n);
    if (!mine(mx, mz)) continue;
    o.polys.push({ ...p, p: p.p.map((v, i) => (i % 3 === 0 ? v - ox : i % 3 === 2 ? v - oz : v)) });
  }
  // Collision may straddle a border: it goes into the chunk of its middle (queries look 1 m around).
  for (const s of b.out.solids) {
    const hx = Math.max(s.minX, ox);
    const hz = Math.max(s.minZ, oz);
    const lx = Math.min(s.maxX, ox + S);
    const lz = Math.min(s.maxZ, oz + S);
    if (lx > hx && lz > hz) o.solids.push({ ...s, minX: hx - ox, maxX: lx - ox, minZ: hz - oz, maxZ: lz - oz });
  }
  o.floors.push({ x0: 0, z0: 0, x1: S, z1: S, y: 0 });
  if (g.wet) box(o.decor, 0, 0.02, 0, S, 0.1, S, g.wet);
  b.slots.forEach((s, i) => {
    if (mine(s.x, s.z)) o.items.push({ uid: 'arena' + i, id: s.id, x: s.x - ox, y: s.y, z: s.z - oz, rot: s.rot } as ItemSpawn);
  });
  return toChunk(ctx, cx, cz, 0, S, o);
}

/** Where the weapons, ammunition and water lie (world coordinates); the game lays them out again there. */
export function arenaSlots(id: string): Slot[] {
  return build(id).slots;
}

const LIGHT: Record<SkyKind, number> = { clear: 1, day: 0.98, dawn: 0.8, dusk: 0.76, night: 0.46, void: 0.34, overcast: 0.82, synth: 0.42, vapor: 0.95, aurora: 0.5, ember: 0.85 };

/** Daylight with the shadow the ring itself throws across the ground, plus lamps. */
function arenaLight(id: string): LightSampler {
  const g = arenaGenome(id);
  const b = build(id);
  if (!g.sky) {
    const lamps: Light[] = [...b.out.lights, { x: 0, y: 9, z: 0, I: 5 }];
    const inner = sampler(g.theme === 'library' ? 0.5 : 0.42, null, lamps);
    const H = b.topY;
    // Brighter towards the roof's eye, darker low down by the walls.
    return (x, y, z, nx, ny, nz) => Math.min(1.15, inner(x, y, z, nx, ny, nz) + 0.16 * Math.max(0, ny) + 0.12 * (y / H));
  }
  const base = LIGHT[g.sky];
  const sun = SKY_PRESETS[g.sky].sunDir;
  const hl = Math.hypot(sun[0], sun[2]) || 1e-6;
  const sl = Math.hypot(...sun);
  const [sx, sy, sz] = sun.map((v) => v / sl);
  const [hx, hz] = [sun[0] / hl, sun[2] / hl];
  const climb = sun[1] / hl;
  const sunK = SKY_PRESETS[g.sky].sunSize > 0 ? 0.62 : 0.2;
  const lamp = sampler(0, null, b.out.lights);
  const hasLamps = b.out.lights.length > 0;
  const { topR, topY } = b;
  return (x, y, z, nx, ny, nz) => {
    const facing = nx * sx + ny * sy + nz * sz;
    let lit = 0;
    if (facing > 0) {
      // Follow the sunbeam back to the ring: does it pass over the top?
      const q = x * hx + z * hz;
      const c = x * x + z * z - topR * topR;
      const t = c < 0 ? -q + Math.sqrt(q * q - c) : 0;
      lit = Math.min(1, Math.max(0, (y + t * climb - topY + 1.5) / 3)) * facing;
    }
    const v = base * (0.66 + 0.1 * ny + sunK * lit) + (hasLamps ? lamp(x, y, z, nx, ny, nz) - 0.02 : 0);
    return Math.min(1.25, Math.max(0.03, v));
  };
}

const defs = new Map<string, LevelDefinition>();

export function makeBossArena(id: string): LevelDefinition {
  const hit = defs.get(id);
  if (hit) return hit;
  const g = arenaGenome(id);
  const T = specOf(g.theme, g.n);
  const fog = g.sky ? SKY_PRESETS[g.sky].horizon : g.theme === 'library' ? 0x1c1008 : 0x1a2422;
  const h = hashString('arena-exits:' + id);
  const gate = (): SpawnPoint => {
    // Just inside the edge, looking at the middle.
    const x = Math.cos(g.gate) * (g.R - 4.5);
    const z = Math.sin(g.gate) * (g.R - 4.5);
    return { x, y: 0, z, yaw: Math.atan2(x, z) };
  };
  const def: LevelDefinition = {
    id,
    title: 'ARENA ' + g.n,
    name: g.name,
    subtitle: g.name,
    threatClass: 5,
    chunkSize: ARENA_S,
    ceilingHeight: 60,
    meshDetail: 1,
    palette: {
      wallTex: g.wall,
      floorTex: g.ground,
      ceilingTex: g.trim,
      lightColor: 0xfff4e0,
      fogColor: fog,
      fogDensity: g.sky ? (g.sky === 'clear' || g.sky === 'day' ? 0.0022 : 0.0045) : 0.004,
      ambient: g.sky ? LIGHT[g.sky] : 0.5,
      lightTint: T.tint,
    },
    generator: (ctx, cx, cz) => chunkOf(ctx, id, cx, cz),
    lightSampler: () => arenaLight(id),
    setPieces: [],
    lootTable: { perCell: 0, rules: ALMOND_ONLY },
    // Only the door that appears when the boss falls uses this.
    exits: [{ kind: 'door', prop: 'plain-door', targets: Array.from({ length: 8 }, (_, k) => ({ levelId: String(10 + (hashInts(h, k) >>> 0) % 1990), weight: 1 })), discovery: '主のいなくなった円の真ん中で、扉がひとつ開いた。' }],
    drainMul: 0.5,
    hallucination: 0,
    footstep: g.wet ? 'water' : g.ground === 'meadow' || g.ground.startsWith('gen:grass') || g.ground.startsWith('gen:carpet') ? 'carpet' : T.footstep === 'water' ? 'concrete' : T.footstep,
    ambience: T.ambience,
    environment: g.sky ? 'open-sky' : 'enclosed',
    sky: g.sky ? { kind: g.sky } : undefined,
    topology: 'closed',
    arena: { radius: g.R, wallH: build(id).wallH },
    kindLabel: 'ボスの闘技場・' + T.label,
    spawn: gate(),
    arrival: () => gate(),
  };
  defs.set(id, def);
  if (defs.size > 60) defs.delete(defs.keys().next().value!);
  return def;
}
