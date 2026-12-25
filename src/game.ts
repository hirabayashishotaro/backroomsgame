/** Game: wires renderer, world streaming, player, items, level transitions, audio and UI. */
import * as THREE from 'three';
import { codeLabel, Input } from './core/input';
import { legacySkin, loadSettings, saveSettings, type Action, type Settings } from './core/settings';
import { getNative } from './core/storage';
import { hash01, hashString, Rng, hashInts } from './core/rng';
import { arenaBehind, entryHash, makeGenContext, parseWorldSeed, resolveExitTarget, resolveLevel, wakeLevel } from './levels/registry';
import type { ExitRule, GenContext, LevelDefinition, LightSampler, SpawnPoint } from './levels/levelDefinition';
import { ChunkManager } from './world/chunkManager';
import { arraysToGroup, buildChunkMesh, disposeChunkMesh, LevelMaterials } from './world/chunkMesher';
import { ChunkWorkerPool, type ChunkResult } from './world/chunkWorkerPool';
import type { ChunkArrays } from './world/chunkGeometry';
import { FloatingOrigin } from './world/floatingOrigin';
import { groundHeight, rayBox, toWorldBox, type FloorRect, type WBox } from './world/collision';
import { chunkKey, type ChunkData, type Prop, type PropKind, type ZoneKind } from './world/chunkData';
import { WorldDeltas } from './world/deltas';
import { sampleTerrain, type TerrainGrid } from './world/terrain';
import { bossEmblem, buildAptDoor, buildItemMesh, buildBossDoor, buildPropMesh, buildReturnAnchor, disposeObject } from './world/objectMeshes';
import { CROUCH_EYE, EYE_HEIGHT, PlayerController } from './player/controller';
import { Inventory } from './player/inventory';
import { Stats, type DeathCause } from './player/stats';
import { itemOf, type ItemId } from './items/itemDefs';
import { AudioSystem } from './systems/audio';
import { Hallucinations } from './systems/hallucination';
import { SkyDome } from './systems/sky';
import { waterTime } from './systems/water';
import { ENDING_LEVEL, EscapeProgress, LECTURE_LEVEL, SAFE_LEVEL, isEndingLevel, type EscapeStage } from './systems/escape';
import { LECTURE_T, LectureEnding, type Slide } from './world/lectureEnding';
import { ModelViewer } from './ui/modelViewer';
import { shadeLook } from './entities/bossShade';
import { BOSS_IDS, bossDef, DEADLY, bossKey, bossOf, type BossId } from './entities/bossDefs';
import { findSpot, MID_TIME, midKey, pickMid, type MidId } from './entities/midDefs';
import { MIDS } from './entities/midDefs';
import { PASSIVE, PASSIVE_IDS, PASSIVE_P, PASSIVES, passiveOf, type PassiveId } from './abilities/passiveDefs';
import type { Ball, Boss, Side } from './entities/bossSystem';
import { creatureMesh } from './entities/creature';
import { disposeEntityMesh } from './entities/models';
import { Crowd } from './world/crowd';
import { TownLife } from './world/townLife';
import { ACE } from './levels/hand/townFolk';
import { APT, APT_LEVELS, bossDoorArena, BOTS, SPRINGS, townPeople } from './levels/hand/safeTown';
import { VaultScreen } from './ui/vaultScreen';
import { missingMat } from './entities/models';
import { Journal } from './systems/journal';
import { JournalScreen } from './ui/journalScreen';
import { DebugOverlay } from './ui/debugOverlay';
import { Arsenal } from './weapons/weaponLogic';
import { WEAPONS, type RelicId, type WeaponDef, type WeaponId } from './weapons/weaponDefs';
import { isGun, isRelic, weaponOf } from './weapons/weaponIndex';
import { gunFrom } from './weapons/weaponGenome';
import { relicOf } from './weapons/relicDefs';
import { buildSurge, SCOPE_FROM, ViewModel } from './weapons/viewmodel';
import { EntitySystem } from './entities/entitySystem';
import { CHIMERA_HAND_WEIGHT, Director, entityTableFor, giantAllowed, isHandTable } from './entities/director';
import { chimeraGenome, chimeraSpecies, type ChimeraGenome } from './entities/chimera';
import { ALL_ENTITIES, ENTITIES, type EntityKind } from './entities/entityDefs';
import { ARENA_THEMES, arenaSlots, bossTestArena, isBossLevel, isBossTest } from './levels/hand/bossArena';
import { Abilities } from './abilities/cast';
import { abilityOf, allAbilities, bossPart, isAbility, LEARN_P, scrollAbility, seenAbility, type AbilityId } from './abilities/abilityDefs';
import { guards, bladeOf, Command, fingerOf, Fighter, GUARD, JUST, meetsGuard, meleeClass, STYLES, volleyOf, type Act, type Volley } from './weapons/meleeMoves';
import { StatusScreen, hex } from './ui/statusScreen';
import { augmentLoot } from './items/weaponLoot';
import { isWeapon } from './items/itemDefs';
import { buildAvatar, handMaterials, holdAngleFor, holdInHand, poseAvatar, type Skin } from './player/avatar';
import { buildWeaponModel } from './weapons/weaponModels';
import { Bestiary } from './systems/bestiary';
import { layoutGraph } from './systems/journal';
import { Profile, grantClearRewards } from './systems/profile';
import { GOLD, SILVER } from './player/skins';
import { isDevUnlocked } from './core/devUnlock';
import { baseSiteFor, bunkerBox, bunkerDoor } from './world/surveyBase';
import { BASE_ARRIVAL, isBaseLevel } from './levels/hand/surveyBase';
import { buildCorpse } from './world/objectMeshes';
import { DIFFICULTY } from './player/stats';
import { Hud } from './ui/hud';
import { Screens } from './ui/screens';
import { SettingsScreen } from './ui/settingsScreen';
import { PostFX } from './systems/postfx';
import { readSlot, writeSlot, SAVE_VERSION, type SaveData, type TownData } from './core/save';
import { LevelSelect } from './ui/levelSelect';
import { CombatLab } from './ui/combatLab';
import { ARENA_HALF, ARENA_ID, arenaBlocked } from './levels/hand/arena';
import { t } from './ui/i18n';

interface WorldItem {
  uid: string;
  id: ItemId;
  mesh: THREE.Object3D;
  x: number;
  y: number;
  z: number;
}

interface WorldProp {
  uid: string;
  kind: PropKind;
  x: number;
  y: number;
  z: number;
  rotY: number;
  key: string;
}

interface WorldZone {
  kind: ZoneKind;
  name?: string;
  x0: number;
  z0: number;
  x1: number;
  z1: number;
  /** Only at or above this height (upper floors). */
  y0?: number;
}

interface ChunkHandle {
  group: THREE.Group;
  boxes: WBox[];
  floors: FloorRect[];
  ceilings: FloorRect[];
  terrain?: TerrainGrid;
  ox: number;
  oz: number;
  items: Map<string, WorldItem>;
  props: WorldProp[];
  zones: WorldZone[];
  sampler: LightSampler;
  key: string;
}

/**
 * A free-standing door on open floor in this chunk (local coordinates), clear of
 * walls, chosen deterministically - or null if the chunk has no room for one.
 */
function homeDoorFor(data: ChunkData, seed: number): Prop | null {
  const S = data.size;
  for (let k = 0; k < 24; k++) {
    const x = 2 + hash01(seed, 9101, data.cx, data.cz, k) * (S - 4);
    const z = 2 + hash01(seed, 9102, data.cx, data.cz, k) * (S - 4);
    const onFloor = data.floors.some((f) => f.y === 0 && x > f.x0 + 1 && x < f.x1 - 1 && z > f.z0 + 1 && z < f.z1 - 1);
    if (!onFloor) continue;
    const clear = data.solids.every((b) => b.minY > 2.3 || b.maxY < 0.05 || x < b.minX - 1.3 || x > b.maxX + 1.3 || z < b.minZ - 1.3 || z > b.maxZ + 1.3);
    if (!clear) continue;
    return { uid: 'home-door', kind: 'plain-door', x, y: 0, z, rotY: Math.floor(hash01(seed, 9103, data.cx, data.cz) * 4) * (Math.PI / 2) };
  }
  return null;
}

/** Something drifting ashore on the eternal island: a door on a raft or a wormhole. */
interface Drifter {
  kind: 'door' | 'wormhole';
  angle: number;
  age: number;
  x: number;
  z: number;
  mesh: THREE.Object3D;
  prop?: WorldProp;
  n: number;
}

/** A glowing doorway back to where the player came from (SPEC §5.4.4). */
interface Anchor {
  x: number;
  y: number;
  z: number;
  rotY: number;
  back: { levelId: string } & SpawnPoint;
  mesh?: THREE.Object3D;
}

type Target = { type: 'item'; item: WorldItem } | { type: 'prop'; prop: WorldProp } | { type: 'anchor'; anchor: Anchor };

/** The safe town turns up at this transition of a run at the latest (user design: about the fifth). */
const TOWN_HOP = 5;
/** Level changes between two gifts of the armourer (the cook). */
const GUN_EVERY = 3;
const FOOD_EVERY = 2;
const newTown = (): TownData => ({ hops: 0, seen: false, bell: false, gun: -99, food: -99, wins: 0 });

interface Transition {
  levelId: string;
  /** Explicit arrival (returning) or computed from the entry hash. */
  at?: SpawnPoint;
  entry?: number;
  /** Where the anchor in the new level leads back to. Undefined = one-way. */
  back?: { levelId: string } & SpawnPoint;
  color: string;
  /** Into or out of a survey base: no title card, no journal entry, no anchor. */
  quiet?: boolean;
  /** Goes exactly where it says, whatever stage the escape is at. */
  force?: boolean;
  /** You collapsed, and wake up there. */
  woke?: boolean;
}

export interface LaunchOptions {
  debug: boolean;
  levelId: string;
  seed?: string;
}

export function readLaunchOptions(): LaunchOptions {
  const q = new URLSearchParams(location.search);
  const args = getNative()?.args ?? [];
  const arg = (name: string) => args.find((a) => a.startsWith(`--${name}=`))?.split('=')[1];
  return {
    debug: q.get('debug') === '1' || args.includes('--dev'),
    levelId: q.get('level') ?? arg('level') ?? '0',
    seed: q.get('seed') ?? arg('seed') ?? undefined,
  };
}


/** Chance that a defeated witch drops its staff. */
const STAFF_DROP_P = 0.3;
/** Boss arenas: seconds between things being laid out again along the edge. */
const SUPPLY_EVERY = 15;
/** The first one comes sooner; and no more than this many lie waiting. */
const SUPPLY_FIRST = 8;
const SUPPLY_MAX = 3;
const SLOT_ACTIONS: Action[] = ['slot1', 'slot2', 'slot3', 'slot4', 'slot5', 'slot6', 'slot7', 'slot8'];

/** How fast you act while a clock-headed doctor has hold of your time. */
const SLOWED = 0.55;

export class Game {
  readonly settings: Settings;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private worldRoot = new THREE.Group();
  private fxRoot = new THREE.Group();
  private input: Input;
  private audio = new AudioSystem();
  readonly player = new PlayerController();
  readonly inventory = new Inventory();
  readonly stats = new Stats();
  readonly deltas = new WorldDeltas();
  readonly journal = new Journal();
  private journalScreen!: JournalScreen;
  private origin = new FloatingOrigin(32);
  private chunks!: ChunkManager<ChunkHandle>;
  level!: LevelDefinition;
  private ctx!: GenContext;
  private mats!: LevelMaterials;
  private screens: Screens;
  private settingsScreen: SettingsScreen;
  private levelSelect: LevelSelect;
  private lab: CombatLab;
  private post = new PostFX();
  /** Save slot of the current run (null = not saving, e.g. developer jump from the title). */
  private slot: number | null = null;
  private playTime = 0;
  private autosaveTimer = 0;
  private paused = false;
  private journalOpen = false;
  private crouchLatched = false;
  private lastFrameAt = 0;
  private launchLevel: string;
  /** Game mode (SPEC §1.1) and escape-mode progress. */
  private mode: 'endless' | 'escape' = 'endless';
  /** Escape-mode progress (conditions, the Bug, the way home). */
  private escape = new EscapeProgress();
  private bugT = 5;
  /** Failed attempts to place the Bug, and how long it has been out of reach (s). */
  private bugFails = 0;
  private bugLostT = 0;
  /** The staff's circle while the button is held. */
  private staffTarget: [number, number, number] | null = null;
  private arrivedStage: EscapeStage | null = null;
  private crowd: Crowd | null = null;
  private townLife: TownLife | null = null;
  /** The safe town in this run. */
  private town = newTown();
  private vaultScreen: VaultScreen;
  private endingTimer = -1;
  private creditsShown = false;
  private hud: Hud;
  private halluc: Hallucinations;
  private sky = new SkyDome();
  private drifters: Drifter[] = [];
  readonly arsenal = new Arsenal();
  private viewmodel!: ViewModel;
  readonly ents!: EntitySystem;
  private director!: Director;
  private entityTable: EntityKind[] = [];
  /** 0 = hip, 1 = aimed (smoothed). */
  private adsT = 0;
  /** Blade, axe and fist work: the moves, and who the one under way has struck. */
  private fighter = new Fighter();
  private command = new Command();
  private struck = new Set<object>();
  /** Seconds during which nothing an entity does can hurt you (the middle of a lunge). */
  private unhurtT = 0;
  private abilities!: Abilities;
  private statusScreen!: StatusScreen;
  /** Forward tapped twice (until you let go): the next blow is a charge. */
  private dashing = false;
  private tapT = -9;
  private heldPrev: string | null | undefined = undefined; // undefined: nothing shown yet (so empty hands show the fist)
  private lastLookDY = 0;
  private lastLookDX = 0;
  private flickerT = 0;
  private drifterClock = 30;
  private drifterCount = 0;
  private pool = new URLSearchParams(location.search).get('noworker') === '1' ? null : ChunkWorkerPool.create();
  private debug: DebugOverlay | null = null;
  private worldSeed: number;
  private rng: Rng;
  private started = false;
  private titleShown = false;
  private target: Target | null = null;
  private anchors: Record<string, Anchor[]> = {};
  /** Where the player entered the current level (respawn point). */
  private entryPoint!: SpawnPoint;
  private transition: Transition | null = null;
  private zoneKey = '';
  private zoneTime = 0;
  private pushTime = 0;
  private walkWarned = false;
  private sinkTime = 0;
  /** Smoothed view height (feet). */
  private camY = 0;
  private safeTimer = 0;
  private lastSafe: SpawnPoint = { x: 0, y: 0, z: 0, yaw: 0 };
  private gateTime = 0;
  private lastWarp = 0;
  private deadTimer = 0;
  /** The lecture ending's caption on screen (ja.json key). */
  private lectureCaption: string | null = null;
  private lastStep = 0;
  private time = 0;
  private last = performance.now();
  readonly history: string[] = [];

  constructor(container: HTMLElement, opts: LaunchOptions) {
    shadeLook.skin = () => this.profile.data.skin;
    this.settings = loadSettings();
    const seedStr = opts.seed ?? this.settings.worldSeed;
    // A random world seed is allowed here (it is not world generation itself).
    this.worldSeed = seedStr ? parseWorldSeed(seedStr) : hashString(String(Date.now()));
    this.rng = new Rng(this.worldSeed ^ 0x5eed);

    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
    this.renderer.setSize(window.innerWidth, window.innerHeight);
    container.appendChild(this.renderer.domElement);
    this.camera = new THREE.PerspectiveCamera(this.settings.fov, window.innerWidth / window.innerHeight, 0.05, 400);
    this.camera.rotation.order = 'YXZ';
    this.scene.add(this.worldRoot, this.fxRoot, this.camera);

    this.input = new Input(this.renderer.domElement, () => this.settings);
    this.hud = new Hud(container, this.inventory);
    this.hud.setVisible(this.settings.showHud);
    this.halluc = new Hallucinations(this.fxRoot, this.audio);
    this.viewmodel = new ViewModel(this.camera);
    this.director = new Director(this.worldSeed);
    (this as { ents: EntitySystem }).ents = new EntitySystem({
      fx: this.fxRoot,
      toRender: (x, z) => [this.origin.toRenderX(x), this.origin.toRenderZ(z)],
      world: this.world,
      rayWorld: (ox, oy, oz, dx, dy, dz, max) => this.rayWorld(ox, oy, oz, dx, dy, dz, max),
      player: this.player,
      audio: this.audio,
      isSafe: (x, z) => this.isSafeSpot(x, z),
      spawnRange: () => (this.level.topology === 'closed' ? [9, 22] : [30, 55]),
      isHazard: (gy) => !!this.level.lava && gy <= this.level.lava.y + 0.05,
      onDeed: (deed, kind) => {
        const id = seenAbility(deed, kind);
        if (id) this.watch(id, LEARN_P.entity);
      },
      onBossMove: (boss, move) => {
        const id: AbilityId = `boss:${boss}:${move}`;
        if (bossPart(id)) this.watch(id, LEARN_P.boss);
      },
      onPlayerHit: (kind, dmg, from, name) => this.onEntityHit(kind, dmg, from, name),
      catches: (from) => this.fighter.open && meetsGuard(from, this.player.dirX, this.player.dirZ),
      onSelfBlast: () => {
        this.blastAirborne = true;
        this.blastT = 0;
      },
      onLeech: (hp) => this.stats.heal(hp),
      onRangedHit: (_kind, dmg, from, ball) => {
        if (this.level.id === SAFE_LEVEL) return false; // nothing hurts here, not even your own rocket
        const felt = this.takeBlow(dmg, from, ball);
        if (felt === 'full') {
          this.audio.hurt();
          this.hud.hurtFlash();
        }
        return felt === 'met';
      },
      onMidHit: (dmg, from, name, ball) => {
        const felt = this.takeBlow(dmg, from, ball);
        if (felt === 'full') {
          this.audio.hurt();
          this.hud.hurtFlash();
          if (dmg >= 20) this.hud.message(t('msg.caught', { name }), 2);
        }
        return felt;
      },
      onSlow: (s) => {
        if (this.unhurtT > 0 || this.abilities.on.ward > 0) return;
        this.slowT = s;
        this.audio.bossNote('whale', 98, 1.6, 0, 2);
      },
      onInk: (s) => (this.inkT = s),
      onSeen: (kind, name, genome, boss, mid) => {
        if (this.bossTest) return; // a developer's fight leaves no record
        // The journal remembers it for this level, and the bestiary keeps its model.
        const key = boss ? bossKey(boss) : mid ? midKey(mid) : genome ? 'chimera:' + genome.seed : kind;
        const c = { key, kind, name: name ?? ENTITIES[kind].name, genome };
        this.bestiary.meet({ id: this.level.id, title: this.level.title }, c);
        if (this.journal.meet(this.level.id, c)) this.hud.message(t('entity.seen', { name: c.name }), 2.5);
      },
      onKilled: (kind, at, name, genome, boss, mid) => {
        if (kind === 'bot') return this.onBotDown();
        this.hud.message(t('entity.killed', { name: name ?? ENTITIES[kind].name }), 2);
        if (kind === 'boss') this.onBossDown(name ?? ENTITIES.boss.name, boss);
        if (this.bossTest) return;
        if (mid) this.onMidDown(mid);
        // Defeated without having been looked at: it still goes into the bestiary.
        const key = boss ? bossKey(boss) : mid ? midKey(mid) : genome ? 'chimera:' + genome.seed : kind;
        const c = { key, kind, name: name ?? ENTITIES[kind].name, genome };
        this.journal.meet(this.level.id, c);
        this.journal.defeat(key);
        this.bestiary.meet({ id: this.level.id, title: this.level.title }, c);
        this.bestiary.defeat(key);
        // Often a witch leaves its staff behind (30%).
        if (kind === 'witch' && this.rng.float() < STAFF_DROP_P) this.spawnItemAt('staff', at.x, at.y, at.z);
        if (this.mode === 'escape') {
          if (this.escape.recordKill(kind) === 'return') {
            // A door appears where the Bug fell: the first way home.
            this.spawnDoorAt(at.x, at.y, at.z, Math.atan2(this.player.x - at.x, this.player.z - at.z));
            this.hud.showBanner(t('escape.returnBanner'), t('escape.returnSub'));
            this.updateRealityAudio();
          } else if (this.escape.check(this.journal.reached) === 'bug') this.onBugStage();
          this.updateObjective();
        }
        this.director.encounterOver({ rate: DIFFICULTY[this.settings.difficulty].entity, maxActive: 1 });
      },
      onHit: (head, kill) => {
        this.hud.hitMarker(head, kill);
        this.audio.hitTick(head, kill);
      },
    });
    this.abilities = new Abilities({
      ents: this.ents,
      player: this.player,
      stats: this.stats,
      audio: this.audio,
      view: this.viewmodel,
      aim: (s) => this.aimDir(s),
      ground: (range) => this.spellTarget(range),
      ray: (ox, oy, oz, dx, dy, dz, max) => this.rayWorld(ox, oy, oz, dx, dy, dz, max),
      soften: () => this.softLanding(),
    });
    this.halluc.onSound = (k) => {
      if (this.settings.subtitles) this.hud.subtitle(t('sub.' + k));
    };
    if (opts.debug) {
      this.debug = new DebugOverlay(container);
      (window as unknown as { __game: Game }).__game = this; // debug/test hook
    }

    this.levelSelect = new LevelSelect(container, (id) => this.devJump(id));
    this.lab = new CombatLab(container, {
      inArena: () => this.started && this.level.id === ARENA_ID,
      inBossTest: () => this.started && this.bossTest,
      startBoss: () => this.startBossTest(),
      enterArena: () => this.enterArena(),
      spawn: (kind) => this.labSpawn(kind),
      spawnMid: (id) => {
        const [x, z] = this.labSpot();
        this.ents.spawnMid(id, x, 0, z);
      },
      clearEntities: () => this.ents.clear(),
      refillWeapons: () => this.labRefill(),
      randomGuns: () => this.labRandomGuns(),
      give: (id) => this.labGive(id),
      abilities: () => this.statusScreen.show(() => this.readyAbilities()),
      resume: () => this.start(),
      optionsChanged: (o) => {
        // A new endless setup replaces the current enemies right away.
        const key = o.endless + ':' + (o.endlessKind ?? '');
        if (key !== this.labEndlessKey) {
          this.labEndlessKey = key;
          if (this.inArena) {
            this.ents.clear();
            this.labRefillT = 0;
          }
        }
        this.ents.aiStopped = this.started && (this.inArena || this.bossTest) && o.aiStopped;
        if (this.labGod) this.stats.health = 100;
      },
    });
    this.bestiary.load();
    this.profile.load(legacySkin());
    this.profile.save();
    this.journalScreen = new JournalScreen(container, this.journal, this.bestiary);
    this.statusScreen = new StatusScreen(container, this.profile, () => ({
      lines: [
        [t('stat.health'), `${Math.ceil(this.stats.health)} / 100`],
        [t('stat.dash'), `${Math.round(this.stats.stamina)} / 100`],
        [t('status.held'), this.inventory.held ? itemOf(this.inventory.held).name : t('status.bare')],
        [t('status.level'), this.level.title],
        [t('status.levels'), String(this.journal.count)],
        [t('status.deaths'), String(this.run.deaths)],
      ],
      keys: [this.keyOf('ability1'), this.keyOf('ability2')],
      owned: this.ownedAbilities(),
      passives: isDevUnlocked() || this.inArena || this.bossTest ? PASSIVE_IDS : this.profile.data.passives,
    }), (before, now) => this.abilities.swapped(before, now));
    this.vaultScreen = new VaultScreen(container, this.inventory, this.profile, (id, taken) => {
      if (taken) this.arsenal.gainWeapon(id as Extract<ItemId, WeaponId>);
      this.audio.pickup();
      this.saveNow();
    });
    this.settingsScreen = new SettingsScreen(container, this.settings, this.input, (st) => this.applySettings(st));
    this.screens = new Screens(container, {
      onNewGame: (slot, mode) => this.newGame(slot, mode),
      onLoad: (slot) => this.loadGame(slot),
      onResume: () => this.resume(),
      onToTitle: () => this.toTitle(),
      onSettings: () => this.settingsScreen.show(() => this.screens.refresh()),
      onLevelSelect: () => this.levelSelect.show(),
      onCombatLab: () => this.lab.show(),
      onEndingTest: () => this.startEndingTest(),
      onLectureTest: () => {
        // Developer: the lecture ending at once (no save, no rewards).
        this.slot = null;
        this.mode = 'endless';
        this.devJump(LECTURE_LEVEL);
        this.endingTimer = 0;
      },
      onJournal: () => this.journalScreen.show(() => {}),
      onStatus: () => this.statusScreen.show(() => this.screens.refresh()),
      statusLine: () => this.profile.data.equip.map((id, i) => `${this.keyOf(i ? 'ability2' : 'ability1')}: ${id ? abilityOf(id)!.name : t('status.empty')}`).join(' / '),
      onBestiary: () => this.journalScreen.show(() => {}, { bestiaryOnly: true }),
      getSkin: () => this.profile.data.skin,
      setSkin: (skin) => this.profile.setSkin(skin),
      ownsSkin: (skin) => this.profile.owns(skin, isDevUnlocked()),
      wonSkins: () => this.profile.data.won,
      giveSkin: (skin) => void this.profile.give(skin),
      onQuit: () => {
        this.saveNow();
        getNative()?.quit?.();
      },
    });

    window.addEventListener('keydown', (e) => {
      this.onEscape(e);
      if (this.waiting && e.code !== 'Escape') this.input.requestLock();
    });
    window.addEventListener('mousedown', () => this.waiting && this.input.requestLock());
    document.addEventListener('pointerlockchange', () => {
      if (document.pointerLockElement === this.renderer.domElement) {
        this.endWait();
        // (Handed over late, with a menu already up again: give it back.)
        if (this.paused || this.journalOpen) document.exitPointerLock();
        return;
      }
      if (this.deadTimer > 0 || !this.started || this.paused || this.journalOpen) return;
      this.pause();
    });
    window.addEventListener('resize', () => this.onResize());
    window.addEventListener('beforeunload', () => this.saveNow());

    // The title screen shows Level 0 in the background.
    this.launchLevel = opts.levelId;
    this.enterLevel(opts.levelId);
    this.applySettings(this.settings, false);
    this.screens.show('title');
    this.paused = true;
    this.renderer.setAnimationLoop(() => this.frame());
  }

  // ---------------------------------------------------------------------------
  // Runs, saving and loading (SPEC §10.5)
  // ---------------------------------------------------------------------------

  /** Reset everything that belongs to a run. */
  private resetRun(seed: number): void {
    this.abilities.clear(true);
    this.fighter = new Fighter();
    this.worldSeed = seed;
    this.rng = new Rng(seed ^ 0x5eed);
    this.inventory.load({ slots: [], selected: 0 });
    this.arsenal.load(undefined);
    this.ents?.clear();
    this.inventory.add('almond_water');
    this.stats.load({ health: 100, stamina: 100 });
    this.deltas.load({});
    for (const a of Object.values(this.anchors).flat()) if (a.mesh) disposeObject(a.mesh);
    this.anchors = {};
    this.history.length = 0;
    this.journal.load(null);
    this.mode = 'endless';
    this.escape.reset();
    this.usedDoors.clear();
    this.arenaWon = null;
    this.endingTimer = -1;
    this.hud.hideCredits();
    this.playTime = 0;
    this.autosaveTimer = 0;
    this.run = { deaths: 0, hurt: 0 };
    this.town = newTown();
    this.round = null;
  }

  /**
   * Starting or resuming a run in a trophy outfit: its pistol goes into an
   * empty slot (or where the almond water is), once.
   */
  private giveTrophyPistol(): void {
    const skin = this.profile.data.skin;
    const id = skin === GOLD ? 'gold_pistol' : skin === SILVER ? 'silver_pistol' : null;
    if (!id || this.inventory.has(id)) return;
    if (this.inventory.full) {
      const aw = this.inventory.slots.indexOf('almond_water');
      if (aw < 0) return;
      this.inventory.take(aw);
    }
    this.inventory.add(id);
    this.arsenal.gainWeapon(id);
    setTimeout(() => this.hud.message(t('msg.trophyPistol', { name: itemOf(id).name }), 4), 1500);
  }

  /** The end of a cleared run: the rewards, back to the title. */
  private finishRun(): void {
    // Clear rewards: a new outfit, and the trophies for a clean run.
    const won = this.mode === 'escape' ? grantClearRewards(this.profile, this.run, () => Math.random()) : [];
    this.toTitle();
    this.hud.fadeTo(0, 0.8, '#000');
    if (won.length) this.screens.showRewards(won, { deaths: this.run.deaths, hurt: this.run.hurt });
  }

  private lecture: LectureEnding | null = null;

  /**
   * The talk's slides, from this run: a title with the numbers, the levels
   * gone through, the entities met (with their pictures), thanks.
   */
  private lectureSlides(): Slide[] {
    const j = this.journal.data;
    const slides: Slide[] = [];
    // The route through the levels (from the journal's map).
    const ids = j.order.filter((id) => !['arena', 'frontrooms'].includes(id));
    if (ids.length) {
      const pos = layoutGraph(j, 1, 1);
      const idx = new Map(ids.map((id, i) => [id, i]));
      const xs = ids.map((id) => pos[id]?.x ?? 0.5);
      const ys = ids.map((id) => pos[id]?.y ?? 0.5);
      const nx = (v: number) => (Math.max(...xs) - Math.min(...xs) > 1e-6 ? (v - Math.min(...xs)) / (Math.max(...xs) - Math.min(...xs)) : 0.5);
      const ny = (v: number) => (Math.max(...ys) - Math.min(...ys) > 1e-6 ? (v - Math.min(...ys)) / (Math.max(...ys) - Math.min(...ys)) : 0.5);
      slides.push({
        kind: 'map',
        // (All on one spot - a short journal - then laid out in a row.)
        points: ids.map((_, i) => {
          const flat = Math.max(...xs) - Math.min(...xs) < 1e-6 && Math.max(...ys) - Math.min(...ys) < 1e-6;
          return (flat ? [0.1 + (ids.length > 1 ? i / (ids.length - 1) : 0.4) * 0.8, 0.5] : [0.05 + nx(xs[i]) * 0.9, 0.05 + ny(ys[i]) * 0.9]) as [number, number];
        }),
        edges: (() => {
          const e = j.edges.map((e) => [idx.get(e.from) ?? -1, idx.get(e.to) ?? -1] as [number, number]).filter(([a, b]) => a >= 0 && b >= 0);
          return e.length ? e : ids.slice(1).map((_, i) => [i, i + 1] as [number, number]); // the order visited
        })(),
      });
    }
    // How many of each were defeated.
    const creatures = (j.creatures ?? []).filter((c) => c.kind !== 'bug');
    const top = Math.max(1, ...creatures.map((c) => c.defeated));
    const colors = ['#a8302a', '#2e5a8a', '#c8a018', '#2e7a4a', '#7a3a8a', '#c86a2a', '#3a8a8a', '#8a8a3a'];
    if (creatures.length) slides.push({ kind: 'chart', bars: creatures.slice(0, 10).map((c, i) => ({ v: c.defeated / top, color: colors[i % colors.length] })) });
    // The entities met, most defeated first: their pictures.
    const thumbs = new ModelViewer(320, 320);
    for (const c of [...creatures].sort((a, b) => b.defeated - a.defeated).slice(0, 3)) {
      let model: THREE.Group;
      try {
        model = creatureMesh(c);
      } catch {
        continue;
      }
      slides.push({ kind: 'image', image: thumbs.snapshot(model, (o) => disposeEntityMesh(o as THREE.Group)) });
    }
    slides.push({ kind: 'end' });
    return slides;
  }

  /** This run's deaths and times hurt by entities (for the clear rewards). */
  private run = { deaths: 0, hurt: 0 };

  private newGame(slot: number, mode: 'endless' | 'escape' = 'endless'): void {
    const seedStr = this.settings.worldSeed.trim();
    this.resetRun(seedStr ? parseWorldSeed(seedStr) : hashString(String(Date.now())));
    this.slot = slot;
    this.mode = mode;
    this.escape.reset();
    this.enterLevel(this.launchLevel);
    this.giveTrophyPistol();
    this.titleShown = false;
    this.start();
    this.saveNow();
  }

  private loadGame(slot: number): void {
    const d = readSlot(slot);
    if (!d) return;
    this.resetRun(d.worldSeed);
    this.slot = slot;
    this.mode = d.mode ?? 'endless';
    this.escape.load(d.escape);
    for (const k of d.arenas?.doors ?? []) this.usedDoors.add(k);
    this.arenaWon = d.arenas?.won[0] ?? null;
    this.town = d.town ?? newTown();
    this.run = { deaths: d.run?.deaths ?? 0, hurt: d.run?.hurt ?? 0 };
    this.inventory.load(d.inventory);
    this.arsenal.load(d.arsenal);
    this.giveTrophyPistol();
    this.stats.load(d.stats);
    this.deltas.load(d.deltas);
    this.playTime = d.playTime;
    this.history.push(...d.history);
    this.journal.load(d.journal, (k) => ENTITIES[k as EntityKind]?.name ?? k);
    // (Saves once lost their kill counts when a run was continued: the journal still has them.)
    if (this.mode === 'escape') this.escape.recover(this.journal.data.creatures ?? []);
    // Runs from before the shared bestiary: bring what they met into it.
    this.bestiary.merge(this.journal.data.creatures ?? [], (id) => this.journal.data.levels[id]?.title ?? 'Level ' + id);
    for (const [lid, list] of Object.entries(d.anchors)) this.anchors[lid] = list.map((a) => ({ ...a, back: { ...a.back } }));
    this.enterLevel(d.levelId, d.player);
    this.player.pitch = d.player.pitch;
    this.entryPoint = { ...d.entry };
    this.titleShown = false;
    this.start();
  }

  /** Snapshot of the current run. */
  snapshot(): SaveData {
    const anchors: SaveData['anchors'] = {};
    for (const [lid, list] of Object.entries(this.anchors))
      anchors[lid] = list.map((a) => ({ x: a.x, y: a.y, z: a.z, rotY: a.rotY, back: { ...a.back } }));
    // Saved inside a survey base: the save keeps you standing outside its door.
    const inBase = isBaseLevel(this.level.id);
    const outside = inBase ? resolveLevel(this.baseReturn.levelId) : this.level;
    const r = this.baseReturn;
    return {
      version: SAVE_VERSION,
      savedAt: Date.now(),
      playTime: Math.round(this.playTime),
      worldSeed: this.worldSeed,
      levelId: outside.id,
      levelTitle: outside.title,
      levelName: outside.subtitle ?? outside.name,
      player: inBase ? { x: r.x, y: r.y, z: r.z, yaw: r.yaw, pitch: 0 } : { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw, pitch: this.player.pitch },
      entry: inBase ? { x: r.x, y: r.y, z: r.z, yaw: r.yaw } : { ...this.entryPoint },
      stats: this.stats.toJSON(),
      inventory: this.inventory.toJSON(),
      deltas: this.deltas.toJSON(),
      anchors,
      history: this.history.slice(-50),
      journal: this.journal.toJSON(),
      mode: this.mode,
      arsenal: this.arsenal.toJSON(),
      escape: this.mode === 'escape' ? this.escape.toJSON() : undefined,
      run: { ...this.run },
      town: { ...this.town },
      arenas: { doors: [...this.usedDoors], won: this.arenaWon ? [this.arenaWon] : [] },
    };
  }

  /** Write the current run to its slot (autosave). */
  saveNow(showMessage = false): void {
    if (this.slot === null || this.inArena || this.bossTest || !this.started || this.deadTimer > 0 || this.transition) return;
    writeSlot(this.slot, this.snapshot());
    this.autosaveTimer = 0;
    if (showMessage) this.hud.message(t('menu.saved'), 1.5);
    this.screens.refresh();
  }

  private start(): void {
    this.started = true;
    this.readyAbilities();
    this.paused = false;
    this.screens.hide();
    this.audio.start();
    this.audio.applySettings(this.settings);
    this.audio.setAmbience(this.level.ambience);
    this.input.requestLock();
    if (!this.titleShown) this.showLevelTitle();
    this.recordVisit();
    this.onArrive();
  }

  /** Island drifters (Level 808): spawn, drift in, wait, drift away. */
  private updateDrifters(dt: number): void {
    const cfg = this.level.drifters;
    if (!cfg) return;
    this.drifterClock -= dt;
    if (this.drifterClock <= 0) {
      this.drifterClock = 40;
      const n = this.drifterCount++;
      const kind: Drifter['kind'] = n % 2 === 0 ? 'door' : 'wormhole';
      const angle = this.rng.float() * Math.PI * 2;
      const g = new THREE.Group();
      if (kind === 'door') {
        const raft = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.3, 2.4), new THREE.MeshBasicMaterial({ color: 0x5a4028 }));
        raft.position.y = 0.1;
        g.add(raft, buildPropMesh({ uid: 'drift', kind: 'plain-door', x: 0, y: 0.25, z: 0, rotY: 0, color: 0x8a6a4a }, 1));
      } else {
        const ring = new THREE.Mesh(new THREE.TorusGeometry(1.1, 0.14, 8, 24), new THREE.MeshBasicMaterial({ color: 0xc87aff }));
        const disc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 24), new THREE.MeshBasicMaterial({ color: 0x1a0830, side: THREE.DoubleSide }));
        ring.position.y = disc.position.y = 1.3;
        g.add(ring, disc);
      }
      this.fxRoot.add(g);
      this.drifters.push({ kind, angle, age: 0, x: 0, z: 0, mesh: g, n });
      this.hud.message(t('msg.drifter'), 3);
    }
    for (let i = this.drifters.length - 1; i >= 0; i--) {
      const d = this.drifters[i];
      d.age += dt;
      // 0-18s drift in, 18-55s wait near the shore, 55-73s drift away
      const far = 70;
      const near = cfg.radius;
      const r = d.age < 18 ? far + (near - far) * (d.age / 18) : d.age < 55 ? near : near + (far - near) * ((d.age - 55) / 18);
      const a = d.angle + Math.sin(d.age * 0.3) * 0.02;
      d.x = Math.cos(a) * r;
      d.z = Math.sin(a) * r;
      d.mesh.position.set(this.origin.toRenderX(d.x), Math.sin(d.age * 1.4) * 0.08, this.origin.toRenderZ(d.z));
      d.mesh.rotation.y = -a + Math.PI / 2;
      if (d.kind === 'wormhole') d.mesh.children[0].rotation.z += dt;
      d.prop = d.kind === 'door' ? { uid: 'drift' + d.n, kind: 'plain-door', x: d.x, y: 0.25, z: d.z, rotY: -a + Math.PI / 2, key: 'drift' } : undefined;
      if (d.kind === 'wormhole' && Math.hypot(this.player.x - d.x, this.player.z - d.z) < 1.4 && !this.transition) {
        const rule = this.findExit('special', (r) => r.zone === 'gate');
        if (rule) this.takeExit(rule, 'wormhole' + d.n, { ...this.entryPoint }, '#fff');
      }
      if (d.age > 73) {
        disposeObject(d.mesh);
        this.drifters.splice(i, 1);
      }
    }
  }

  /** Escape-mode bookkeeping and the ending trigger. */
  private onArrive(): void {
    if (this.mode === 'escape') {
      const changed = this.arrivedStage ?? this.escape.arrive(this.level.id);
      this.arrivedStage = null;
      if (changed === 'home') setTimeout(() => this.hud.message(t('escape.home'), 6), 2500);
      if (this.escape.check(this.journal.reached) === 'bug') this.onBugStage();
    }
    this.updateObjective();
    this.updateRealityAudio();
    if (isEndingLevel(this.level.id) && this.endingTimer < 0) {
      this.endingTimer = 0;
      this.creditsShown = false;
    }
  }

  /** No objective text: the player is not told what the goal is (user design). */
  private updateObjective(): void {
    this.hud.setObjective('');
  }

  /** The conditions are met: the Bug starts to appear. */
  private onBugStage(): void {
    this.bugT = 4;
    this.hud.showBanner(t('escape.bugBanner'), t('escape.bugSub'));
    this.updateObjective();
  }

  private updateRealityAudio(): void {
    const level = this.level.id === ENDING_LEVEL ? 1 : this.mode === 'escape' && this.escape.realityLeaking(this.level.id) ? 0.4 : 0;
    this.audio.setReality(level);
  }

  /** Journal: note arriving in the current level, and celebrate milestones (SPEC §12). */
  private recordVisit(woke = false): void {
    const L = this.level;
    if (L.id === ARENA_ID || this.bossTest) return;
    const isNew = this.journal.visit({ id: L.id, title: L.title, name: L.subtitle ?? L.name, threat: L.threatClass, kind: L.kindLabel ?? '' }, undefined, woke);
    if (!isNew) return;
    const m = this.journal.milestone();
    if (m) setTimeout(() => this.hud.showBanner(t('journal.milestone', { n: m }), t('journal.milestoneSub')), 6500);
  }

  private openJournal(): void {
    if (document.pointerLockElement) document.exitPointerLock();
    this.journalOpen = true;
    this.journalScreen.show(() => {
      this.journalOpen = false;
      this.awaitMouse();
    });
  }

  private pause(): void {
    this.paused = true;
    this.pausedAt = performance.now();
    this.endWait();
    if (document.pointerLockElement) document.exitPointerLock();
    this.saveNow();
    this.screens.show('pause');
  }

  private toTitle(): void {
    this.saveNow();
    this.audio.crowdStop();
    this.hud.caption(null);
    this.lectureCaption = null;
    this.started = false;
    this.paused = true;
    this.endWait();
    // Give the cursor back (after an ending the mouse is still captured).
    if (document.pointerLockElement) document.exitPointerLock();
    this.input.locked = false;
    this.screens.show('title');
  }

  // ---------------------------------------------------------------------------
  // Setup
  // ---------------------------------------------------------------------------

  private resume(): void {
    this.start();
    this.awaitMouse();
  }

  /**
   * Back in the game, but the browser may not hand the mouse over yet (not on
   * ESC itself, nor right after it): the world waits, and the next key or
   * click goes on.
   */
  private waiting = false;
  private awaitMouse(): void {
    if (this.waiting || !this.started || this.paused || this.journalOpen || this.input.locked || this.input.padConnected) return;
    this.waiting = true;
    this.input.requestLock();
    setTimeout(() => this.waiting && this.hud.askClick(true), 200);
    setTimeout(() => this.waiting && this.input.requestLock(), 1400);
  }
  private endWait(): void {
    this.waiting = false;
    this.hud.askClick(false);
  }

  /** When the pause menu came up (the ESC that brought it must not close it). */
  private pausedAt = 0;
  /** ESC closes whatever is on top, one step at a time; in the game it pauses. */
  private onEscape(e: KeyboardEvent): void {
    // (Taken already: a key being assigned in the settings.)
    if (e.code !== 'Escape' || e.repeat || e.defaultPrevented || this.input.locked) return;
    if (performance.now() - this.pausedAt < 250) return this.input.swallow('Escape');
    const top = [this.statusScreen, this.settingsScreen, this.journalScreen, this.vaultScreen, this.levelSelect, this.lab].find((s) => s.visible);
    if (top) {
      if (top !== this.journalScreen || !this.journalScreen.stepBack()) top.hide();
      this.awaitMouse();
    } else if (!this.screens.escape()) {
      if (!this.waiting) return;
      this.pause();
    }
    this.input.swallow('Escape');
  }

  /** Developer level select: start (or jump) directly into a level. */
  private devJump(id: string): void {
    if (!this.started && this.slot === null) this.resetRun(this.worldSeed);
    const L = resolveLevel(id);
    this.enterLevel(id, L.arrival(makeGenContext(this.worldSeed, L), 1));
    if (L.topology !== 'closed') this.player.yaw = this.pickOpenYaw(this.player.yaw);
    this.entryPoint = { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw };
    this.titleShown = false;
    this.start();
  }

  // ---------------------------------------------------------------------------
  // Developer mode 2: combat lab
  // ---------------------------------------------------------------------------

  private get inArena(): boolean {
    return this.level.id === ARENA_ID;
  }

  /** Drop an item into the world (e.g. a witch's staff). */
  private spawnItemAt(id: ItemId, x: number, y: number, z: number, announce = true): string | null {
    const S = this.level.chunkSize;
    const c = this.chunks.column(Math.floor(x / S), Math.floor(z / S), this.chunks.slabCoord(y)).map((h) => h.handle)[0];
    if (!c) return null;
    const uid = 'drop' + this.dropCount++;
    const mesh = buildItemMesh(id, c.sampler(x, y + 0.3, z, 0, 1, 0));
    mesh.position.set(x - c.ox, y, z - c.oz);
    c.group.add(mesh);
    c.items.set(uid, { uid, id, mesh, x, y, z });
    if (announce) this.hud.message(t('msg.dropped', { name: itemOf(id).name }), 3);
    return uid;
  }
  private dropCount = 0;

  /** Stand a door in the world at (x, y, z), its front facing `rotY` (added to the chunk there). */
  private spawnDoorAt(x: number, y: number, z: number, rotY: number, uid = 'bug-door', quiet = false): void {
    const S = this.level.chunkSize;
    const cx = Math.floor(x / S);
    const cz = Math.floor(z / S);
    const c = this.chunks.column(cx, cz, this.chunks.slabCoord(y)).map((h) => h.handle)[0];
    if (!c) return;
    const prop: Prop = { uid, kind: 'plain-door', x: x - c.ox, y, z: z - c.oz, rotY, color: 0x8a8f94 };
    const mesh = buildPropMesh(prop, c.sampler(x, y + 1.5, z, 0, 1, 0));
    c.group.add(mesh);
    c.props.push({ uid: prop.uid, kind: prop.kind, x, y, z, rotY, key: c.key });
    if (!quiet) this.audio.door();
  }

  /** Developer mode 3: an escape run already at the Bug stage, in Level 0, armed. */
  private startEndingTest(): void {
    this.resetRun(this.worldSeed || hashString(String(Date.now())));
    this.slot = null;
    this.mode = 'escape';
    this.escape.reset('bug');
    this.enterLevel('0');
    this.labRefill();
    this.bugT = 3;
    this.titleShown = false;
    this.start();
    this.hud.showBanner(t('escape.bugBanner'), t('escape.bugSub'));
  }

  /** In a developer's boss fight: no saves, no records, no way on. */
  private get bossTest(): boolean {
    return isBossTest(this.level.id);
  }

  private get labGod(): boolean {
    return (this.inArena && this.lab.options.god) || (this.bossTest && this.lab.options.bossGod);
  }

  /** The boss of the developer's fight under way. */
  private testBoss: BossId = 'saint';

  /** Developer: fight the chosen boss at once, armed. */
  private startBossTest(): void {
    const o = this.lab.options;
    const theme = o.bossTheme ?? this.rng.pick(ARENA_THEMES);
    this.arenaWon = null;
    this.deadTimer = 0;
    this.hud.hideDeath();
    this.testBoss = o.boss;
    this.devJump(bossTestArena(theme, this.rng.int(0, 99999), () => true));
    this.bossTestReady();
  }

  /** Full health, every weapon, and almond water in the last slot. */
  private bossTestReady(): void {
    this.labRefill();
    if (!this.inventory.has('almond_water')) this.inventory.add('almond_water');
    this.stats.health = 100;
    this.stats.stamina = 100;
    this.player.kx = this.player.kz = 0;
  }

  private enterArena(): void {
    this.devJump(ARENA_ID);
    this.ents.clear();
    this.labRefill();
    this.labRefillT = 0;
    this.stats.health = 100;
    this.stats.stamina = 100;
    this.player.kx = this.player.kz = 0;
  }

  /** Every weapon with a full magazine; hold the pistol. */
  private labRefill(): void {
    for (const id of ['pistol', 'magnum', 'shotgun', 'rocket', 'staff', 'laser', 'axe'] as const) {
      if (!this.inventory.has(id)) {
        // No room: put the almond water away.
        if (this.inventory.full && this.inventory.has('almond_water')) this.inventory.take(this.inventory.slots.indexOf('almond_water'));
        if (!this.inventory.add(id)) continue;
        this.arsenal.gainWeapon(id);
      }
      const def = weaponOf(id);
      if (def.mag > 0) this.arsenal.mags[id] = def.mag;
    }
    this.arsenal.cancelReload();
    const i = this.inventory.slots.indexOf('pistol');
    if (i >= 0) this.inventory.select(i);
  }

  /** Developer: hold this weapon, loaded (in the held slot when there is no room). */
  private labGive(id: Extract<ItemId, WeaponId>): void {
    if (!this.inventory.has(id) && !this.inventory.add(id)) {
      this.inventory.take(this.inventory.selected);
      this.inventory.add(id);
    }
    this.arsenal.gainWeapon(id);
    this.relicCd.delete(id);
    this.inventory.select(this.inventory.slots.indexOf(id));
  }

  /** Developer: eight new random weapons in place of what you carry. */
  private labRandomGuns(): void {
    this.inventory.slots.fill(null);
    for (let k = 0; k < this.inventory.slots.length; k++) this.labGive(gunFrom(Math.floor(Math.random() * 1e9)));
    this.arsenal.cancelReload();
    this.inventory.select(0);
  }

  /** Spawn an entity the chosen distance ahead (kept inside the hall). */
  private labSpot(): [number, number] {
    const d = this.lab.options.distance;
    const lim = ARENA_HALF - 1.5;
    const x = Math.max(-lim, Math.min(lim, this.player.x + this.player.dirX * d));
    const z = Math.max(-lim, Math.min(lim, this.player.z + this.player.dirZ * d));
    return [x, z];
  }

  private labSpawn(kind: EntityKind): void {
    const [x, z] = this.labSpot();
    this.ents.spawnAt(kind, x, 0, z, kind === 'chimera' ? this.labChimera() : undefined);
  }

  /** Developer combat lab: a brand-new random entity each time. */
  private labChimera(): ChimeraGenome {
    return chimeraGenome(Math.floor(this.rng.float() * 0x7fffffff), { giant: true });
  }

  /** Thrown by your own rocket: no fall damage until you land. */
  private blastAirborne = false;
  private blastT = 0;
  private labRefillT = 0;
  private labEndlessKey = '3:';

  /** Endless mode: keep N entities alive, topping up one at a time. */
  private labEndless(dt: number): void {
    const want = this.lab.options.endless;
    if (want <= 0 || this.deadTimer > 0) return;
    const alive = this.ents.entities.filter((e) => e.brain.hp > 0 && e.brain.mode !== 'flee' && e.brain.mode !== 'fade').length;
    if (alive >= want) {
      this.labRefillT = Math.min(this.labRefillT, 1);
      return;
    }
    this.labRefillT -= dt;
    if (this.labRefillT > 0) return;
    this.labRefillT = 0.6;
    const kind = this.lab.options.endlessKind ?? ALL_ENTITIES[Math.floor(this.rng.float() * ALL_ENTITIES.length)];
    // Somewhere in the hall 12-30 m away, clear of pillars and walls.
    for (let k = 0; k < 40; k++) {
      const a = this.rng.float() * Math.PI * 2;
      const d = 12 + this.rng.float() * 18;
      const x = this.player.x + Math.cos(a) * d;
      const z = this.player.z + Math.sin(a) * d;
      if (arenaBlocked(x, z, kind === 'giant' ? 2 : 1)) continue;
      this.ents.spawnAt(kind, x, 0, z, kind === 'chimera' ? this.labChimera() : undefined);
      return;
    }
  }

  private updateLab(dt: number): void {
    const boss = this.started && this.bossTest;
    const on = this.started && (this.inArena || boss);
    if (on && !boss && !this.paused) this.labEndless(dt);
    this.ents.bosses.only = boss && this.lab.options.boss === this.testBoss ? this.lab.options.bossMove : null;
    this.ents.aiStopped = on && this.lab.options.aiStopped;
    this.lab.updateInfo(
      on
        ? this.ents.entities.map((e) => ({
            kind: e.kind,
            name: e.name,
            mode: e.mid ? (e.mid.stun > 0 ? 'stagger' : e.mid.pack.move ? 'attack' : e.mid.pack.awake ? 'chase' : 'idle') : e.boss ? this.bossDoing(e.boss) : e.brain.mode,
            hp: e.brain.hp,
            maxHp: e.maxHp,
            dist: Math.hypot(e.body.x - this.player.x, e.body.z - this.player.z),
            alpha: e.brain.alpha,
          }))
        : null,
      boss,
    );
  }

  /** The boss's phase and technique, for the developer's readout. */
  private bossDoing(b: Boss): string {
    return `${b.phase + 1}/3 ` + (b.move === 'roar' ? '咆哮' : (b.def.moves.find((m) => m.id === b.move)?.name ?? t('lab.bossWaiting'))) + (b.boost > 0 ? ` 強化${Math.ceil(b.boost)}秒` : '');
  }

  private showLevelTitle(): void {
    this.titleShown = true;
    this.hud.showTitle(this.level.title, this.level.subtitle ?? this.level.name, this.level.threatClass, !!this.level.glitch);
  }

  private setFullscreen(on: boolean): void {
    const native = getNative();
    if (native?.setFullscreen) native.setFullscreen(on);
    else if (on) void document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) void document.exitFullscreen();
  }

  private appliedDisplay = '';
  private applySettings(s: Settings, persist = true): void {
    if (persist) saveSettings(s);
    this.camera.fov = s.fov;
    this.camera.updateProjectionMatrix();
    if (this.chunks && this.chunks.radius !== this.horizontalRadius()) this.chunks.radius = this.horizontalRadius();
    this.audio.applySettings(s);
    this.hud.setVisible(s.showHud);
    this.hud.setScale(s.hudScale);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5) * s.resolutionScale);
    this.post.configure({ ...s, multisample: s.quality !== 'low' });
    if (s.displayMode !== this.appliedDisplay) {
      // Leaving fullscreen is always allowed; entering needs a user gesture (settings change or start).
      if (this.appliedDisplay || s.displayMode !== 'window') this.setFullscreen(s.displayMode !== 'window');
      this.appliedDisplay = s.displayMode;
    }
  }

  private onResize(): void {
    this.camera.aspect = window.innerWidth / window.innerHeight;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(window.innerWidth, window.innerHeight);
  }

  /** Horizontal load radius: vertical levels are narrow, so they load fewer columns. */
  private horizontalRadius(): number {
    const v = this.level?.vertical;
    return v ? Math.min(this.settings.renderDistance, v.hRadius) : this.settings.renderDistance;
  }

  /** Load a level and place the player (default spawn, or `at`). */
  enterLevel(id: string, at?: SpawnPoint): void {
    this.abilities.clear();
    this.player.stopLunge();
    if (this.chunks) this.chunks.clear();
    this.mats?.dispose();
    this.halluc.clear();
    this.ents?.clear();
    for (const d of this.drifters) disposeObject(d.mesh);
    this.drifters = [];
    this.drifterClock = 25;
    for (const a of Object.values(this.anchors).flat()) if (a.mesh) disposeObject(a.mesh), (a.mesh = undefined);
    this.level = resolveLevel(id);
    // A fight always starts over from the beginning: the boss whole, everything back along the edge.
    if (isBossLevel(id) && this.arenaWon !== id) delete this.deltas.data[id];
    this.hud.bossBar(null);
    this.bossT = 2.5;
    this.supplyT = SUPPLY_FIRST;
    for (const s of this.springs) disposeObject(s.light);
    this.springs = [];
    this.ctx = makeGenContext(this.worldSeed, this.level);
    this.crowd?.dispose();
    this.crowd = null;
    this.townLife?.dispose();
    this.townLife = null;
    this.round = null;
    this.hud?.setObjective('');
    if (id === SAFE_LEVEL) {
      this.ctx.doors = this.bossesFought();
      this.townLife = new TownLife();
      this.townLife.waving = !this.town.bell;
      this.scene.add(this.townLife.root);
      this.town.seen = true;
      // Targets on their rails, facing the firing line.
      for (const b of BOTS) this.ents.spawnBot(b.x, 0.02, b.z, b.slide, b.speed, -Math.PI / 2);
    }
    if (id === ENDING_LEVEL) {
      this.crowd = new Crowd();
      this.scene.add(this.crowd.root);
    }
    this.lecture?.dispose();
    this.lecture = null;
    this.audio.crowdStop();
    this.lectureCaption = null;
    this.hud.caption(null);
    // The ending is a quiet walk: no weapon in hand, no gauges.
    this.thirdPerson = false; // a new level starts in first person
    this.viewmodel.root.visible = !isEndingLevel(id);
    this.hud.setVisible(!isEndingLevel(id) && this.settings.showHud);
    // Nothing follows you into an ending (and nothing spawns there: the world is stopped).
    if (isEndingLevel(id)) this.ents.clear();
    this.audio.setSoundscape(this.level.soundscape ?? null);
    this.mats = new LevelMaterials(this.ctx);
    this.origin.reset(this.level.chunkSize);
    const p = this.level.palette;
    this.scene.background = new THREE.Color(p.fogColor);
    this.scene.fog = new THREE.FogExp2(p.fogColor, p.fogDensity);
    if (this.level.sky) {
      this.sky.set(this.level.sky);
      this.scene.add(this.sky.mesh);
    } else this.sky.mesh.removeFromParent();

    const ctx = this.ctx;
    this.chunks = new ChunkManager<ChunkHandle>({
      chunkSize: this.level.chunkSize,
      radius: this.horizontalRadius(),
      budgetMs: 4,
      vRadius: this.level.vertical?.radius ?? 0,
      slab: this.level.vertical?.slab,
      generate: (cx, cz, cy) => this.level.generator(ctx, cx, cz, cy),
      build: (data) => this.buildChunk(data),
      dispose: (h) => disposeChunkMesh(h.group),
      // Off-thread generation + geometry (Phase 10); the first chunks still load synchronously.
      async: this.pool
        ? {
            maxInFlight: this.pool.size * 2,
            request: (cx, cz, cy) => this.pool!.request({ levelId: this.level.id, worldSeed: this.worldSeed, epoch: this.ctx.epoch ?? 0, doors: this.ctx.doors, cx, cz, cy }),
            build: (r) => {
              const res = r as ChunkResult;
              return { data: res.data, handle: this.buildChunk(res.data, res.arrays) };
            },
          }
        : undefined,
    });

    const s = at ?? this.level.spawn;
    this.player.x = s.x;
    this.player.y = s.y;
    this.player.z = s.z;
    this.player.vy = 0;
    this.player.distanceWalked = 0;
    this.origin.update(s.x, s.z);
    this.chunks.loadAllSync(s.x, s.z, 1, s.y);
    this.player.yaw = at ? s.yaw : this.pickOpenYaw(s.yaw);
    this.entryPoint = { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw };
    this.lastSafe = { ...this.entryPoint };
    this.zoneKey = '';
    this.zoneTime = 0;
    this.pushTime = 0;
    this.sinkTime = 0;
    this.player.grounded = true;
    this.walkWarned = false;
    for (const a of this.anchors[this.level.id] ?? []) this.showAnchor(a);
    this.relicT = null;
    if (this.arenaWon === id) {
      this.spawnDoorAt(0, 0, 0, Math.atan2(s.x, s.z), 'boss-exit', true);
      // (Saved before it was picked up: it is still there.)
      const relic = this.relicHere(bossOf(id));
      if (!this.bossTest && !this.inventory.has(relic)) this.relicT = { t: 0.5, id: relic };
    }
    const open = this.level.environment === 'open-sky' || this.level.ceilingHeight >= 9;
    this.entityTable = entityTableFor(this.level.id, { dark: this.level.palette.ambient < 0.12, safe: this.level.id === 'frontrooms' || id === SAFE_LEVEL, open });
    // Big random entities only where the giant can go; they borrow the traits of entities that do not live here.
    this.chimeras = chimeraSpecies(this.level.id, { giant: giantAllowed(this.level.id, open), exclude: this.entityTable.filter((k) => k !== 'chimera') });
    this.director?.reset(this.entityTable.length > 0);
    this.midWait(MID_TIME.first);
    this.slowT = this.inkT = 0;
    if (this.history[this.history.length - 1] !== this.level.id) this.history.push(this.level.id);
    if (this.started) this.audio.setAmbience(this.level.ambience);
    // The second ending: the hall, its audience, you at the lectern (built once the origin is set).
    if (id === LECTURE_LEVEL) {
      this.lecture = new LectureEnding(this.profile.data.skin, this.lectureSlides(), (x, z) => [this.origin.toRenderX(x), this.origin.toRenderZ(z)]);
      this.lecture.baseFov = this.settings.fov;
      this.scene.add(this.lecture.root);
    }
  }

  private buildChunk(data: ChunkData, arrays?: ChunkArrays): ChunkHandle {
    const ctx = this.ctx;
    const sampler = this.level.lightSampler(ctx, data.cx, data.cz, data.cy ?? 0);
    const group = arrays ? arraysToGroup(data, arrays, this.mats) : buildChunkMesh(data, this.mats, sampler);
    const ox = data.cx * data.size;
    const oz = data.cz * data.size;
    const key = chunkKey(data.cx, data.cz, data.cy ?? 0);
    const delta = this.deltas.get(this.level.id, key);
    const items = new Map<string, WorldItem>();
    // Rare weapons with fallen survey-team members, and loose ammunition.
    const corpses = augmentLoot(data, ctx.levelSeed, this.level.id === 'frontrooms' || this.level.id === SAFE_LEVEL || isBossLevel(this.level.id));
    for (const c of corpses) {
      const m = buildCorpse(sampler(c.x + ox, 0.3, c.z + oz, 0, 1, 0));
      m.position.set(c.x - Math.cos(c.rot) * 0.55, c.y, c.z - Math.sin(c.rot) * 0.55);
      m.rotation.y = -c.rot;
      group.add(m);
    }
    for (const it of data.items) {
      if (delta?.taken.includes(it.uid)) continue;
      const mesh = buildItemMesh(it.id, sampler(it.x + ox, 0.3, it.z + oz, 0, 1, 0));
      mesh.position.set(it.x, it.y, it.z);
      mesh.rotation.y = it.rot;
      group.add(mesh);
      items.set(it.uid, { uid: it.uid, id: it.id, mesh, x: it.x + ox, y: it.y, z: it.z + oz });
    }
    // A survey base's bunker in indoor levels.
    if (this.basesHere()) {
      const site = baseSiteFor(data, ctx.levelSeed);
      if (site) {
        const box = bunkerBox(site);
        data.solids = [...data.solids, box];
        data.props = [...data.props, bunkerDoor(site)];
        group.add(this.buildBunker(box, sampler(site.x + ox, 1.2, site.z + oz, 0, 1, 0)));
      }
    }
    const props: WorldProp[] = [];
    const glitchDoors = this.mode === 'escape' && this.escape.realityLeaking(this.level.id);
    // Home again: Level 0 has doors everywhere now, standing in the open (one per chunk).
    if (glitchDoors) {
      const extra = homeDoorFor(data, ctx.levelSeed);
      if (extra) data.props = [...data.props, extra];
    }
    for (const p of data.props) {
      // A door to a boss arena shows itself by its colour.
      const pm = p.kind === 'apt-door' || p.kind === 'boss-door' ? this.townDoorMesh(p, sampler(p.x + ox, p.y + 1.5, p.z + oz, 0, 0, 0)) : this.leadsToBoss(p, key) ? buildBossDoor(p) : buildPropMesh(p, sampler(p.x + ox, 1.5, p.z + oz, 0, 1, 0));
      // Home again: every door in Level 0 shows the missing-texture checkerboard.
      if (glitchDoors) pm.traverse((o) => ((o as THREE.Mesh).isMesh ? ((o as THREE.Mesh).material = missingMat(3)) : undefined));
      group.add(pm);
      props.push({ uid: p.uid, kind: p.kind, x: p.x + ox, y: p.y, z: p.z + oz, rotY: p.rotY, key });
    }
    this.placeChunk(group);
    this.worldRoot.add(group);
    return {
      group,
      boxes: data.solids.map((b) => Object.assign(toWorldBox(b, ox, oz), { thin: b.thin, invisible: b.mat === 'invisible' || undefined })),
      floors: data.floors.map((f) => ({ x0: f.x0 + ox, z0: f.z0 + oz, x1: f.x1 + ox, z1: f.z1 + oz, y: f.y })),
      ceilings: data.ceilings.map((f) => ({ x0: f.x0 + ox, z0: f.z0 + oz, x1: f.x1 + ox, z1: f.z1 + oz, y: f.y })),
      terrain: data.terrain,
      ox,
      oz,
      items,
      props,
      zones: data.zones.map((z) => ({ kind: z.kind, name: z.name, y0: z.y0, x0: z.x0 + ox, z0: z.z0 + oz, x1: z.x1 + ox, z1: z.z1 + oz })),
      sampler,
      key,
    };
  }

  /** Face the most open of the four cardinal directions. */
  private pickOpenYaw(preferred: number): number {
    let best = preferred;
    let bestDist = -1;
    for (let k = 0; k < 4; k++) {
      const yaw = preferred + (k * Math.PI) / 2;
      const hit = this.rayWall(this.player.x, this.player.z, -Math.sin(yaw), -Math.cos(yaw), 24);
      const d = hit ? hit.t : 24;
      if (d > bestDist) {
        bestDist = d;
        best = yaw;
      }
    }
    return best;
  }

  private placeChunk(group: THREE.Group): void {
    const S = this.level.chunkSize;
    group.position.set(group.userData.cx * S - this.origin.offsetX, 0, group.userData.cz * S - this.origin.offsetZ);
  }

  // ---------------------------------------------------------------------------
  // World queries
  // ---------------------------------------------------------------------------

  /** The chunk containing a point (vertical levels pick the slab by height). */
  private chunkAt(x: number, z: number, y = this.player.y): ChunkHandle | undefined {
    const S = this.level.chunkSize;
    const cy = this.chunks.slabCoord(y);
    return this.chunks.get(Math.floor(x / S), Math.floor(z / S), cy)?.handle;
  }

  /** All loaded chunks of the column containing (x, z). */
  private columnAt(x: number, z: number): ChunkHandle[] {
    const S = this.level.chunkSize;
    return this.chunks.column(Math.floor(x / S), Math.floor(z / S), this.chunks.slabCoord(this.player.y)).map((c) => c.handle);
  }

  private boxesNear = (x: number, z: number, r = 1): Array<WBox & { thin?: boolean }> => {
    const S = this.level.chunkSize;
    const out: Array<WBox & { thin?: boolean }> = [];
    for (let cx = Math.floor((x - r) / S); cx <= Math.floor((x + r) / S); cx++)
      for (let cz = Math.floor((z - r) / S); cz <= Math.floor((z + r) / S); cz++)
        for (const c of this.chunks.column(cx, cz, this.chunks.slabCoord(this.player.y)))
          for (const b of c.handle.boxes) {
            if (b.maxX < x - r || b.minX > x + r || b.maxZ < z - r || b.minZ > z + r) continue;
            out.push(b);
          }
    return out;
  };

  private floorsNear = (x: number, z: number): FloorRect[] => {
    const col = this.columnAt(x, z);
    return col.length === 1 ? col[0].floors : col.flatMap((c) => c.floors);
  };

  private ceilingsNear = (x: number, z: number): FloorRect[] => {
    const col = this.columnAt(x, z);
    return col.length === 1 ? col[0].ceilings : col.flatMap((c) => c.ceilings);
  };

  /** Smooth terrain height at a world point (flat-topology levels only). */
  private terrainAt = (x: number, z: number): number | null => {
    const S = this.level.chunkSize;
    const c = this.chunks.get(Math.floor(x / S), Math.floor(z / S))?.handle;
    return c?.terrain ? sampleTerrain(c.terrain, x - c.ox, z - c.oz) : null;
  };

  private world = {
    boxes: (x: number, z: number) => this.boxesNear(x, z),
    floors: (x: number, z: number) => this.floorsNear(x, z),
    terrain: (x: number, z: number) => this.terrainAt(x, z),
    ceilings: (x: number, z: number) => this.ceilingsNear(x, z),
    round: () => this.level.arena?.radius ?? null,
  };

  /**
   * Keep the ground under and just ahead of the player generated
   * synchronously (vertical levels also the slabs above and below), so a
   * chunk still waiting in the background never becomes a hole.
   */
  private ensureGround(): void {
    const S = this.level.chunkSize;
    const p = this.player;
    const pts: Array<[number, number]> = [
      [p.x, p.z],
      [p.x + p.dirX * 3, p.z + p.dirZ * 3],
      [p.x + 1.5, p.z],
      [p.x - 1.5, p.z],
      [p.x, p.z + 1.5],
      [p.x, p.z - 1.5],
    ];
    const vertical = !!this.level.vertical;
    const cy = this.chunks.slabCoord(p.y);
    const done = new Set<string>();
    for (const [x, z] of pts) {
      const cx = Math.floor(x / S);
      const cz = Math.floor(z / S);
      for (const dy of vertical ? [0, -1, 1] : [0]) {
        const k = cx + ',' + cz + ',' + (cy + dy);
        if (done.has(k)) continue;
        done.add(k);
        this.chunks.ensure(cx, cz, vertical ? cy + dy : 0);
      }
    }
  }

  /** Horizontal ray against walls at chest height. */
  private rayWall = (x: number, z: number, dx: number, dz: number, max: number) => {
    let best: { t: number; nx: number; nz: number; box: WBox & { thin?: boolean } } | null = null;
    for (const b of this.boxesNear(x + (dx * max) / 2, z + (dz * max) / 2, max / 2 + 1)) {
      const h = rayBox(x, this.player.y + 1.2, z, dx, 0, dz, b, max);
      if (h && (!best || h.t < best.t)) best = { t: h.t, nx: h.nx, nz: h.nz, box: b };
    }
    return best;
  };

  /** Full 3D ray against walls and the floor. */
  private ray3(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number) {
    let best: { t: number } | null = null;
    for (const b of this.boxesNear(ox + (dx * max) / 2, oz + (dz * max) / 2, max / 2 + 1)) {
      const h = rayBox(ox, oy, oz, dx, dy, dz, b, max);
      if (h && (!best || h.t < best.t)) best = h;
    }
    return best;
  }

  private zoneAt(x: number, z: number, kind?: ZoneKind): WorldZone | null {
    const c = this.chunkAt(x, z);
    if (!c) return null;
    for (const zn of c.zones)
      if ((!kind || zn.kind === kind) && x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) return zn;
    return null;
  }

  /** Zones other than floor traps (rooms and set pieces). */
  private roomZoneAt(x: number, z: number): WorldZone | null {
    const c = this.chunkAt(x, z);
    if (!c) return null;
    let hit: WorldZone | null = null;
    for (const zn of c.zones)
      if (zn.kind !== 'thin-floor' && zn.kind !== 'gate' && x >= zn.x0 && x <= zn.x1 && z >= zn.z0 && z <= zn.z1) {
        if (zn.y0 === undefined) hit ??= zn;
        else if (this.player.y >= zn.y0) return zn; // upstairs, over whatever lies below
      }
    return hit;
  }

  private eyeDir(): [number, number, number] {
    const cp = Math.cos(this.player.pitch);
    return [-Math.sin(this.player.yaw) * cp, Math.sin(this.player.pitch), -Math.cos(this.player.yaw) * cp];
  }

  /** Is the point within reach and roughly under the crosshair? Returns a score or -Infinity. */
  private aimScore(x: number, y: number, z: number, reach: number, cone: number): number {
    const ex = this.player.x;
    const ey = this.player.y + this.player.eye;
    const ez = this.player.z;
    const [dx, dy, dz] = this.eyeDir();
    const vx = x - ex;
    const vy = y - ey;
    const vz = z - ez;
    const d = Math.hypot(vx, vy, vz);
    if (d > reach || d < 1e-3) return -Infinity;
    const dot = (vx * dx + vy * dy + vz * dz) / d;
    if (dot < (d < 1.3 ? cone - 0.07 : cone)) return -Infinity;
    const wall = this.ray3(ex, ey, ez, vx / d, vy / d, vz / d, d);
    if (wall && wall.t < d - 0.2) return -Infinity;
    return dot * 2 - d * 0.2;
  }

  private findTarget(): Target | null {
    let best: Target | null = null;
    let bestScore = -Infinity;
    const S = this.level.chunkSize;
    const px = this.player.x;
    const pz = this.player.z;
    for (let cx = Math.floor((px - 3) / S); cx <= Math.floor((px + 3) / S); cx++)
      for (let cz = Math.floor((pz - 3) / S); cz <= Math.floor((pz + 3) / S); cz++)
        for (const c of this.chunks.column(cx, cz, this.chunks.slabCoord(this.player.y))) {
        for (const it of c.handle.items.values()) {
          const sc = this.aimScore(it.x, it.y + 0.12, it.z, 2.4, 0.95);
          if (sc > bestScore) (bestScore = sc), (best = { type: 'item', item: it });
        }
        for (const p of c.handle.props) {
          // Aim at the door's centre, slightly in front of the wall.
          const fx = Math.sin(p.rotY) * 0.15;
          const fz = Math.cos(p.rotY) * 0.15;
          const sc = this.aimScore(p.x + fx, p.y + 1.1, p.z + fz, 2.6, 0.82);
          if (sc > bestScore) (bestScore = sc), (best = { type: 'prop', prop: p });
        }
      }
    for (const d of this.drifters) {
      if (!d.prop) continue;
      const sc = this.aimScore(d.prop.x, 1.3, d.prop.z, 3.2, 0.75);
      if (sc > bestScore) (bestScore = sc), (best = { type: 'prop', prop: d.prop });
    }
    for (const { prop } of this.townLife?.people ?? []) {
      const sc = this.aimScore(prop.x, prop.y + 1.2, prop.z, 2.8, 0.8);
      if (sc > bestScore) (bestScore = sc), (best = { type: 'prop', prop });
    }
    for (const a of this.anchors[this.level.id] ?? []) {
      const sc = this.aimScore(a.x, a.y + 1.1, a.z, 2.8, 0.8);
      if (sc > bestScore) (bestScore = sc), (best = { type: 'anchor', anchor: a });
    }
    return best;
  }

  // ---------------------------------------------------------------------------
  // Items
  // ---------------------------------------------------------------------------

  // --- Abilities (abilities/abilityDefs.ts) ---

  private keyOf(a: Action): string {
    return this.settings.bindings[a].map(codeLabel)[0] ?? '-';
  }

  /** What may be put at the ready: everything learnt (with the developer passphrase: everything there is). */
  private ownedAbilities(): AbilityId[] {
    const mine = this.profile.data.abilities;
    if (!isDevUnlocked() && !this.inArena && !this.bossTest) return mine;
    const all = allAbilities();
    return [...all, ...mine.filter((id) => !all.includes(id))];
  }

  /** The passives worn, at work. */
  private updatePassives(dt: number): void {
    const on = (id: PassiveId) => this.profile.data.worn.includes(id);
    const p = this.player;
    this.slowT = Math.max(0, this.slowT - dt);
    this.inkT = Math.max(0, this.inkT - dt);
    p.gift.hover = on('hover');
    p.gift.wall = on('wallwalk');
    p.pace = (on('swift') ? PASSIVE.swift : 1) * (this.slowT > 0 ? SLOWED : 1);
    this.fighter.frames = JUST.open + (on('insight') ? PASSIVE.insight : 0);
    this.ents.drink = on('siphon') ? PASSIVE.siphon : 0;
    this.hud.veil('slow', Math.min(1, this.slowT * 2));
    this.hud.veil('ink', Math.min(0.94, this.inkT / 1.2));
  }

  /** A mid-boss fell: now and then, what it could do is yours. */
  private onMidDown(mid: MidId): void {
    if (this.inArena) return;
    const id = passiveOf(mid);
    if (this.profile.data.passives.includes(id)) return;
    if (Math.random() >= PASSIVE_P) return void this.hud.message(t('passive.none', { name: MIDS[mid].name }), 4);
    if (!this.profile.gain(id)) return;
    this.audio.bossNote('bell', 440, 1.4, 0, 4);
    this.audio.bossNote('bell', 659, 1.8, 0, 4);
    this.hud.showBanner(t('passive.got', { name: PASSIVES[id].name }), PASSIVES[id].desc);
    this.hud.message(t(this.profile.data.worn.includes(id) ? 'passive.worn' : 'passive.swap'), 6);
  }

  /** Echoes of bosses take a moment to build: before they are needed. */
  private readyAbilities(): void {
    for (const id of this.profile.data.equip) {
      const b = id && bossPart(id);
      if (b) this.ents.readyRelic(b.relic);
    }
  }

  /** You saw it done: now and then you can do it too. (Not from the developer's fights.) */
  private watch(id: AbilityId, p: number): void {
    if (this.bossTest || this.inArena || this.profile.data.abilities.includes(id) || Math.random() >= p) return;
    this.learn(id, 'ability.seen');
  }

  private learn(id: AbilityId, how: string): void {
    if (!isAbility(id) || !this.profile.learn(id)) return;
    const slot = this.profile.data.equip.indexOf(id);
    const a = abilityOf(id)!;
    this.audio.bossNote('bell', 523, 1.4, 0, 4);
    this.audio.bossNote('bell', 784, 1.6, 0, 4);
    this.hud.message(t(how, { name: a.name }) + '\n' + (slot >= 0 ? t('ability.ready', { key: this.keyOf(slot ? 'ability2' : 'ability1') }) : t('ability.swap')), 6);
    this.readyAbilities();
  }

  private useAbility(slot: 0 | 1): void {
    const id = this.profile.data.equip[slot];
    if (!id || isEndingLevel(this.level.id) || this.thirdPerson) return;
    if (this.abilities.use(id)) return;
    if (this.abilities.left(id) <= 0) this.hud.message(t('ability.none'), 1.2);
  }

  /**
   * A blow lands on you, coming `from` there. A guard lets a fifth of what
   * comes from the front through (into the back of whoever guards: half as
   * much again); met at the right moment, nothing - and a ball goes back.
   */
  private takeBlow(dmg: number, from: Side, ball?: Ball): 'full' | 'met' | null {
    if (this.unhurtT > 0 || this.abilities.on.ward > 0) return null;
    const blow = dmg > 0 ? this.fighter.blow(dmg, meetsGuard(from, this.player.dirX, this.player.dirZ)) : null;
    if (blow === 'just') {
      if (ball) this.ents.throwBack(ball(), dmg);
      this.met = true;
      return 'met';
    }
    if (blow === 'behind') dmg *= GUARD.behind;
    const held = blow === 'guard';
    if (dmg > 0) this.run.hurt++;
    const k = this.settings.difficulty === 'easy' ? 0.7 : this.settings.difficulty === 'hard' ? 1.3 : 1;
    // (A blow that kills leaves whoever guards with half of what they had.)
    const loss = held && dmg >= DEADLY ? this.stats.health / 2 : Math.min(this.stats.health, dmg * k * (held ? GUARD.share : 1));
    this.stats.damage(loss);
    if (!held) return 'full';
    this.audio.bossNote('bell', 330, 0.3, 0, 2);
    const p = this.player;
    for (let i = -2; i <= 2; i++) this.ents.puff(p.x + p.dirX * 1.1 - p.dirZ * i * 0.16, p.y + p.eye - 0.2 + (i % 2) * 0.12, p.z + p.dirZ * 1.1 + p.dirX * i * 0.16, 0xffe8a0, 1.4, 0.2);
    return null;
  }

  /** However high you leap, landing does not hurt. */
  private softLanding(): void {
    this.blastAirborne = true;
    this.blastT = 0;
  }

  private pickUp(it: WorldItem): void {
    const def = itemOf(it.id);
    let msg: string;
    if (def.kind === 'scroll') {
      // Read where it lies: something you do not know yet.
      const id = scrollAbility(Number(it.id.slice(7)), this.profile.data.abilities);
      this.removeItem(it);
      this.audio.pickup();
      if (id) return this.learn(id, 'ability.read');
      this.stats.heal(30);
      this.stats.stamina = 100;
      this.hud.message(t('ability.all'), 4);
      return;
    }
    if (def.kind === 'weapon') {
      // A second one of a weapon you carry: nothing to gain, leave it.
      if (this.inventory.has(it.id)) {
        this.hud.message(t('msg.haveIt', { name: def.name }));
        return;
      }
      if (!this.inventory.add(it.id)) {
        this.hud.message(t('msg.full'));
        return;
      }
      if (!this.discarded.has(it.uid)) this.arsenal.gainWeapon(def.weapon!);
      msg = t('msg.pickWeapon', { name: def.name }) + (isGun(it.id) || isRelic(it.id) ? '\n' + def.desc : '');
      // Switch to a newly found weapon.
      this.inventory.select(this.inventory.slots.indexOf(it.id));
    } else {
      if (!this.inventory.add(it.id)) {
        this.hud.message(t('msg.full'));
        return;
      }
      msg = t('msg.pickup', { name: def.name });
    }
    this.removeItem(it);
    this.audio.pickup();
    this.hud.message(msg, isGun(it.id) || isRelic(it.id) ? 6 : undefined);
  }

  /** Taken: gone from the world for good. */
  private removeItem(it: WorldItem): void {
    const c = this.chunkAt(it.x, it.z, it.y);
    if (c) {
      this.deltas.take(this.level.id, c.key, it.uid);
      c.items.delete(it.uid);
      it.mesh.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh && m.userData.ownMat) (m.material as THREE.Material).dispose();
      });
      it.mesh.removeFromParent();
    }
  }

  /** G: put the held item down at your feet (it can be picked up again). */
  private dropHeld(): void {
    const id = this.inventory.held;
    if (!id) {
      this.hud.message(t('msg.nothingHeld'));
      return;
    }
    const p = this.player;
    const x = p.x - Math.sin(p.yaw) * 0.8;
    const z = p.z - Math.cos(p.yaw) * 0.8;
    // At the feet if something blocks the spot in front.
    const free = !this.boxesNear(x, z, 0.4).some((b) => b.maxY > p.y + 0.3 && b.minY < p.y + 1.6 && x > b.minX - 0.2 && x < b.maxX + 0.2 && z > b.minZ - 0.2 && z < b.maxZ + 0.2);
    const uid = this.spawnItemAt(id, free ? x : p.x, p.y, free ? z : p.z, false);
    if (!uid) return;
    this.inventory.take(this.inventory.selected);
    this.discarded.add(uid);
    this.audio.pickup();
    this.hud.message(t('msg.discard', { name: itemOf(id).name }));
  }
  /** Items the player put down: picking a weapon back up gives no fresh magazine. */
  private discarded = new Set<string>();

  /** Q: drink almond water (the held bottle, or the first one in the bar). */
  private useHeld(): void {
    const slot = this.inventory.held === 'almond_water' ? this.inventory.selected : this.inventory.slots.indexOf('almond_water');
    if (slot < 0) {
      this.hud.message(t('msg.nothingHeld'));
      return;
    }
    if (this.stats.health >= 99 && this.stats.stamina >= 99) {
      this.hud.message(t('msg.fullHealth'));
      return;
    }
    const id = this.inventory.take(slot)!;
    this.stats.heal(itemOf(id).heal);
    this.stats.stamina = 100; // also refills the dash gauge
    this.audio.drink();
    this.hud.message(t('msg.drink', { name: itemOf(id).name }));
  }

  // ---------------------------------------------------------------------------
  // Weapons
  // ---------------------------------------------------------------------------

  /** World ray (walls, floors, terrain), marching in short segments so long rays stay cheap. */
  private rayWorld(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    // The round wall of a boss arena (up to its height; above it, shots fly on into the seats).
    const ring = this.level.arena;
    if (ring) {
      const a = dx * dx + dz * dz;
      const b = ox * dx + oz * dz;
      const c = ox * ox + oz * oz - ring.radius * ring.radius;
      if (a > 1e-9 && c < 0) {
        const hit = (-b + Math.sqrt(b * b - a * c)) / a;
        if (hit < max && oy + dy * hit < ring.wallH) {
          const first = this.rayBoxes(ox, oy, oz, dx, dy, dz, hit);
          return first ?? hit;
        }
      }
    }
    return this.rayBoxes(ox, oy, oz, dx, dy, dz, max);
  }

  /** Boxes, floors, ceilings and terrain along a ray. */
  private rayBoxes(ox: number, oy: number, oz: number, dx: number, dy: number, dz: number, max: number): number | null {
    const seg = 6;
    for (let s0 = 0; s0 < max; s0 += seg) {
      const len = Math.min(seg, max - s0);
      const sx = ox + dx * s0;
      const sy = oy + dy * s0;
      const sz = oz + dz * s0;
      let best = Infinity;
      for (const b of this.boxesNear(sx + (dx * len) / 2, sz + (dz * len) / 2, len / 2 + 0.6)) {
        const h = rayBox(sx, sy, sz, dx, dy, dz, b, len);
        if (h && h.t < best) best = h.t;
      }
      if (Math.abs(dy) > 1e-5)
        for (const f of [...this.floorsNear(sx + (dx * len) / 2, sz + (dz * len) / 2), ...this.ceilingsNear(sx + (dx * len) / 2, sz + (dz * len) / 2)]) {
          const tt = (f.y - sy) / dy;
          if (tt < 0 || tt > len || tt >= best) continue;
          const x = sx + dx * tt;
          const z = sz + dz * tt;
          if (x >= f.x0 && x <= f.x1 && z >= f.z0 && z <= f.z1) best = tt;
        }
      // Terrain: sample along the segment.
      if (this.level.chunkSize && best === Infinity)
        for (let u = 0.25; u <= len; u += 0.25) {
          const th = this.terrainAt(sx + dx * u, sz + dz * u);
          if (th !== null && sy + dy * u < th) {
            best = u;
            break;
          }
        }
      if (best < Infinity) return s0 + best;
    }
    return null;
  }

  private isSafeSpot(x: number, z: number): boolean {
    // (No hiding by the white door while a boss is alive.)
    if (this.inArena || (isBossLevel(this.level.id) && this.arenaWon !== this.level.id)) return false;
    for (const a of this.anchors[this.level.id] ?? []) if (Math.hypot(a.x - x, a.z - z) < 5) return true;
    return false;
  }

  /** Third-person view (V): the camera behind the shoulder, the player's body visible. */
  private handsSkin: string | null = null;
  /** Outfits won and worn (shared by every run). */
  private readonly profile = new Profile();
  /** The bestiary shared by every run. */
  private readonly bestiary = new Bestiary();
  private thirdPerson = false;
  /** Orbit of the camera around the body while looking at yourself (radians). */
  private orbitYaw = 0;
  private orbitPitch = 0.15;

  /**
   * V: stand still and look at yourself - the mouse turns the camera around
   * your body. No fighting; moving (or V again) returns to first person.
   */
  private setInspect(on: boolean): void {
    this.thirdPerson = on;
    if (on) {
      this.orbitYaw = this.player.yaw + Math.PI; // start in front of you
      this.orbitPitch = 0.15;
      this.arsenal.cancelReload();
      this.adsT = 0;
    }
    this.viewmodel.root.visible = !on && !isEndingLevel(this.level.id);
  }
  private avatar: THREE.Group | null = null;
  private avatarSkin: Skin | null = null;

  private updateThirdPerson(sink: number): void {
    const p = this.player;
    const show = this.thirdPerson && this.started && !isEndingLevel(this.level.id);
    if (this.avatar && (!show || this.avatarSkin !== this.profile.data.skin)) this.avatar.visible = false;
    if (!show) return;
    if (!this.avatar || this.avatarSkin !== this.profile.data.skin) {
      if (this.avatar) {
        this.avatar.traverse((o) => {
          const m = o as THREE.Mesh;
          if (!m.isMesh) return;
          m.geometry.dispose();
          const mt = m.material as THREE.MeshBasicMaterial;
          mt.map?.dispose();
          mt.dispose();
        });
        this.avatar.removeFromParent();
      }
      this.avatar = buildAvatar(this.profile.data.skin);
      this.avatarSkin = this.profile.data.skin;
      this.fxRoot.add(this.avatar);
    }
    const a = this.avatar;
    a.visible = true;
    a.position.set(this.origin.toRenderX(p.x), this.camY - sink, this.origin.toRenderZ(p.z));
    a.rotation.y = p.yaw;
    const crouch = Math.max(0, Math.min(1, (EYE_HEIGHT - p.eye) / (EYE_HEIGHT - CROUCH_EYE)));
    // What is in your hand shows in your hand.
    const held = this.inventory.held;
    const def = held ? itemOf(held) : null;
    const wk = def?.kind === 'weapon' ? weaponOf(def.weapon!).kind : null;
    const angle = held ? holdAngleFor(wk === 'hitscan' || wk === 'projectile' || (wk === 'beam' && held !== 'laser') ? 'gun' : 'other') : null;
    if (a.userData.held !== held) {
      a.userData.held = held;
      holdInHand(a, held ? (def?.kind === 'weapon' ? buildWeaponModel(def.weapon!, 1) : buildItemMesh(held, 1)) : null, angle ?? 0);
    }
    poseAvatar(a, p.bobPhase, p.speed, crouch, angle, !p.grounded);
    // Camera: orbiting the body at about 2.8 m, pulled in front of walls, looking at its middle.
    const cx = p.x;
    const cy = this.camY - sink + 1.05 * (1 - 0.3 * crouch);
    const cz = p.z;
    const cop = Math.cos(this.orbitPitch);
    const ux = Math.sin(this.orbitYaw) * cop;
    const uy = Math.sin(this.orbitPitch);
    const uz = Math.cos(this.orbitYaw) * cop;
    let d = 2.8;
    const hit = this.rayWorld(cx, cy, cz, ux, uy, uz, d);
    if (hit !== null) d = Math.max(0.6, hit - 0.25);
    this.camera.position.set(this.origin.toRenderX(cx + ux * d), cy + uy * d, this.origin.toRenderZ(cz + uz * d));
    this.camera.lookAt(this.origin.toRenderX(cx), cy, this.origin.toRenderZ(cz));
  }

  private heldWeapon(): WeaponId | null {
    const h = this.inventory.held;
    // Nothing in the selected slot: bare hands (punch).
    if (h === null) return 'fist';
    return isWeapon(h) ? itemOf(h).weapon! : null;
  }

  private aimDir(spread: number): [number, number, number] {
    let yaw = this.player.yaw;
    let pitch = this.player.pitch;
    if (spread > 0) {
      const a = Math.random() * Math.PI * 2;
      const r = Math.sqrt(Math.random()) * spread;
      yaw += Math.cos(a) * r;
      pitch += Math.sin(a) * r;
    }
    const cp = Math.cos(pitch);
    return [-Math.sin(yaw) * cp, Math.sin(pitch), -Math.cos(yaw) * cp];
  }

  /** Current spread (radians): hip vs aimed, worse while moving or airborne. */
  private currentSpread(id: WeaponId): number {
    const def = weaponOf(id);
    const base = def.hipSpread + (def.adsSpread - def.hipSpread) * this.adsT;
    const move = Math.min(1, this.player.speed / 6) * 0.003 * (1 - this.adsT) + (this.player.grounded ? 0 : 0.008);
    return base + (def.kind === 'melee' ? 0 : move);
  }

  private fireWeapon(id: WeaponId): void {
    const r = this.arsenal.fire(id);
    if (r === null) return;
    const def = weaponOf(id);
    if (r === 'empty') {
      if (!this.arsenal.reloading) this.audio.dryFire();
      if (this.arsenal.startReload(id)) this.beginReloadFx(id);
      return;
    }
    // Magnum: the reticle returns before this shot, then kicks up again.
    this.player.pitch -= r.returnPitch;
    const spread = this.currentSpread(id);
    const d = this.aimDir(spread);
    const o: [number, number, number] = [this.player.x, this.player.y + this.player.eye, this.player.z];
    if (isGun(id)) {
      this.shootGun(def);
      if (def.burst) this.burst = { id, left: def.burst.n - 1, t: def.burst.gap };
    } else if (def.kind === 'hitscan' && def.pellets) {
      // Shotgun: a cone of pellets, each its own hitscan ray.
      for (let k = 0; k < def.pellets; k++) this.ents.hitscan(def, o, k === 0 ? this.aimDir(spread * 0.3) : this.aimDir(spread));
      this.audio.gunshot('magnum');
      this.audio.gunshot('pistol');
    } else if (def.kind === 'hitscan') {
      this.ents.hitscan(def, o, d);
      if (def.trophy) this.audio.trophyShot(def.trophy === 'gold');
      else this.audio.gunshot('pistol');
    } else if (def.kind === 'projectile') {
      this.ents.launch(def, o, d, this.viewmodel.muzzleWorld);
      if (def.explosive) this.audio.rocketLaunch();
      else this.audio.gunshot('magnum');
    }
    this.player.pitch = Math.min(1.55, this.player.pitch + r.kick);
    this.viewmodel.fire(def.returns || def.kind === 'melee' ? 'thrown' : def.kind, def.fx?.shape === 'flame' ? 0.25 : isGun(id) ? Math.min(2.4, 0.35 + def.interval * 2.2) : def.explosive ? 2.4 : def.pellets ? 2 : def.kind === 'projectile' ? 1.6 : 0.6);
    // Auto-reload an emptied magazine.
    if (def.mag > 0 && this.arsenal.loaded(id) === 0 && this.arsenal.startReload(id)) this.beginReloadFx(id);
  }

  /** Blades, axes and fists: the buttons become moves (weapons/meleeMoves.ts), and the moves happen. */
  private updateMelee(dt: number, active: boolean, id: WeaponId | null): void {
    const f = this.fighter;
    let def = id ? weaponOf(id) : null;
    if (id === 'fist' && this.profile.data.worn.includes('fists')) def = { ...def!, damage: def!.damage * PASSIVE.fists };
    if (this.slowT > 0) dt *= SLOWED;
    const v = this.viewmodel;
    const cls = id && meleeClass(id);
    this.updateParry(dt);
    this.hud.setGuard(id && guards(id) ? f.gauge : null, f.guarding);
    if (id && !cls && guards(id)) {
      // A gun: the right button raises it to the eye, and it guards while there is gauge left. It fires all the same.
      const inp = this.input;
      for (const a of f.plain(dt, { guardPress: active && inp.wasPressed('aim'), guardHeld: active && inp.isDown('aim'), grounded: this.player.grounded })) this.carryOut(a, id, def!);
      v.stance = f.guarding ? 'block' : null;
      return;
    }
    if (!id || !cls) {
      if (f.guarding || f.charge > 0 || f.spin >= 0) f.reset();
      f.idle(dt, this.player.grounded);
      v.stance = null;
      return;
    }
    const inp = this.input;
    // Bare hands know a command: left + right together, then forward and attack.
    let press = active && inp.wasPressed('attack');
    let secret: 'go' | 'hot' | null = null;
    if (cls === 'fist' && active && !f.guarding) {
      const c = this.command.update(dt, { left: inp.isDown('left'), right: inp.isDown('right'), back: inp.isDown('back'), fwdPress: inp.wasPressed('forward'), press });
      secret = c === 'go' || c === 'hot' ? c : null;
      press = c === 'late' || (press && !c);
    } else this.command.reset();
    const acts = f.update(dt, cls, def!.interval, {
      press,
      secret,
      held: active && inp.isDown('attack'),
      guardPress: active && inp.wasPressed('aim'),
      guardHeld: active && inp.isDown('aim'),
      back: active && (inp.isDown('back') || inp.padMove.y > 0.5),
      dashing: this.dashing,
      grounded: this.player.grounded,
      breath: this.stats.stamina,
    });
    for (const a of acts) this.carryOut(a, id, def!);
    v.stance = f.guarding ? (cls === 'fist' ? 'cross' : 'guard') : f.spin >= 0 ? 'spin' : f.charge > 0 ? 'charge' : null;
  }

  private carryOut(a: Act, id: WeaponId, def: WeaponDef): void {
    const p = this.player;
    const cls = meleeClass(id)!;
    const magic = cls === 'wand' || cls === 'staff';
    const volley = (v: Volley, w: WeaponDef) => {
      for (let i = 0; i < v.n; i++) this.ents.shootFrom(w, v.scale, undefined, 0, v.n > 1 ? (0.5 - i / (v.n - 1)) * v.fan : 0);
    };
    if (a.k === 'start') {
      const m = a.move;
      if (m.fire) {
        this.arsenal.cooldown = 0; // (the moves keep the time)
        this.fireWeapon(id);
        return;
      }
      this.stats.spend(a.cost);
      this.struck.clear();
      const { go, hot } = STYLES.fist.secret!;
      if (m === go || m === hot) {
        this.viewmodel.surge(m.cuts[0].at, m === hot);
        this.audio.entityVoice('whirr', 0, 5);
        return;
      }
      this.viewmodel.play(m.motion, m.dur);
      this.audio.swing();
      if (m.dash) {
        const s = Math.sign(m.dash.speed);
        p.lunge(p.dirX * s, p.dirZ * s, Math.abs(m.dash.speed), m.dash.time);
        if (m.dash.speed > 24) this.audio.entityVoice('swish', 0, 4);
      }
      if (m.jump) {
        p.vy = m.jump;
        p.grounded = false;
        this.softLanding();
      }
      if (m.safe) this.unhurtT = Math.max(this.unhurtT, m.safe);
    } else if (a.k === 'cut') {
      const { cut, move } = a;
      const power = cut.power * a.scale;
      const hot = move === STYLES.fist.secret!.hot;
      if (hot || move === STYLES.fist.secret!.go) {
        this.ents.shootFrom(volleyOf(def, cut.shots!, power, hot ? 0xff5020 : 0x58b0ff), 1, buildSurge(hot ? 0.42 : 0.32, true, hot));
        this.audio.weaponShot('rocket', hot ? 0.65 : 0.9);
        this.audio.entityVoice('stomp', 0, 5);
        return;
      }
      if (cut.shots) {
        volley(cut.shots, volleyOf(def, cut.shots, power, 0xb8a0ff));
        if (magic) this.audio.staffBolt();
        else this.audio.throwWhoosh();
        return;
      }
      if (cut.quake) {
        const w = this.rayWorld(p.x, p.y + 1, p.z, p.dirX, 0, p.dirZ, 2.4) ?? 2.4;
        this.ents.quake(p.x + p.dirX * Math.max(0, w - 0.3), p.y, p.z + p.dirZ * Math.max(0, w - 0.3), cut.quake, def, def.damage * power, cut.push, cut.lift);
        this.audio.entityVoice('stomp', 0, 3);
        return;
      }
      const i = move.cuts.indexOf(cut);
      this.ents.cut(def, { ...cut, power, once: move.once ? this.struck : undefined, quiet: !!move.dash && i % 2 === 1 });
      // (A plain cut may send another flying.)
      if (!move.name) this.ents.airSlash(def);
    } else if (a.k === 'spin') {
      this.ents.cut(def, a.cut);
      this.audio.swing();
    } else if (a.k === 'blade') {
      const w = bladeOf(def, cls)!;
      this.viewmodel.play('blade', 0.45);
      volley(STYLES[cls].blade!, w);
      if (magic) this.audio.staffBolt();
      else this.audio.entityVoice('spaan', 0, 6);
    } else if (a.k === 'finger') {
      this.viewmodel.point();
      const end = this.ents.hitscan(fingerOf(def), [p.x, p.y + p.eye, p.z], this.aimDir(0));
      this.ents.beam(this.viewmodel.muzzleWorld, end, 0xfff0b0);
      this.audio.weaponShot('light', 1.1);
    } else if (a.k === 'short') {
      this.hud.dashShort();
    } else this.audio.throwWhoosh();
  }

  /** A blow has just been met perfectly. */
  private met = false;
  private parryT = 0;
  private updateParry(dt: number): void {
    this.parryT -= dt;
    if (!this.met) return;
    this.met = false;
    if (this.parryT > 0) return;
    this.parryT = 0.12;
    this.ents.clash();
    this.viewmodel.play('blade', 0.4);
    this.audio.parry();
    this.hud.message(t('guard.just'), 0.9);
  }

  /** One shot of a random weapon: its rays or projectiles, its sound. */
  private shootGun(def: WeaponDef): void {
    const spread = this.currentSpread(def.id);
    const o: [number, number, number] = [this.player.x, this.player.y + this.player.eye, this.player.z];
    const n = def.pellets ?? 1;
    const from = this.viewmodel.muzzleWorld;
    for (let k = 0; k < n; k++) {
      const d = this.aimDir(n > 1 && k === 0 ? spread * 0.3 : spread);
      if (def.kind === 'hitscan') {
        const end = this.ents.hitscan(def, o, d);
        if (def.fx) this.ents.beam(from, end, def.fx.color);
      } else this.ents.launch(def, o, d, from);
    }
    if (def.sound) this.audio.weaponShot(def.sound.kind, def.sound.pitch);
  }

  /** The rest of a burst under way. */
  private burst: { id: WeaponId; left: number; t: number } | null = null;
  private updateBurst(dt: number, id: WeaponId | null): void {
    const b = this.burst;
    if (!b) return;
    if (b.id !== id) return void (this.burst = null);
    b.t -= dt;
    while (b.t <= 0 && b.left > 0) {
      const def = weaponOf(b.id);
      if (!this.arsenal.spend(b.id)) b.left = 0;
      else {
        this.shootGun(def);
        this.viewmodel.fire('hitscan', 0.6);
        b.left--;
        b.t += def.burst!.gap;
      }
    }
    if (b.left <= 0) {
      this.burst = null;
      if (this.arsenal.loaded(b.id) === 0 && this.arsenal.startReload(b.id)) this.beginReloadFx(b.id);
    }
  }

  /** A boss's keepsake: seconds until each can be used again. */
  private relicCd = new Map<WeaponId, number>();
  private fireRelic(id: RelicId): void {
    if ((this.relicCd.get(id) ?? 0) > 0) return;
    const o: [number, number, number] = [this.player.x, this.player.y + this.player.eye, this.player.z];
    if (!this.ents.castRelic(id, o, this.aimDir(0))) return;
    this.relicCd.set(id, weaponOf(id).relic!.cooldown);
    this.viewmodel.fire('relic', 1);
  }

  private beginReloadFx(id: WeaponId): void {
    const def = weaponOf(id);
    if (def.charge) return this.viewmodel.reload(def.reloadTime);
    this.audio.reloadSound(id === 'magnum' ? 'magnum' : 'pistol', def.reloadTime);
    this.viewmodel.reload(def.reloadTime);
  }

  /**
   * The staff. Left click: an instant magic bolt every 0.4 s (hold to keep
   * firing). Right click: hold to steer a magic circle across the ground,
   * release to call the lightning down on it (its own 3 s cooldown).
   * No ammunition either way.
   */
  private updateStaff(def: (typeof WEAPONS)['staff']): void {
    const sp = def.spell!;
    if (this.input.isDown('attack')) {
      const r = this.arsenal.fire('staff');
      if (r && r !== 'empty') {
        const o: [number, number, number] = [this.player.x, this.player.y + this.player.eye, this.player.z];
        const end = this.ents.hitscan(def, o, this.aimDir(this.currentSpread('staff')));
        this.ents.beam(this.viewmodel.muzzleWorld, end);
        this.audio.staffBolt();
        this.viewmodel.fire('hitscan', 0.4);
      }
    }
    const down = this.input.isDown('aim');
    if (down && this.spellCd <= 0) {
      this.staffTarget = this.spellTarget(40);
      this.ents.showSpellCircle(this.staffTarget, sp.radius);
    } else if (!down && this.staffTarget) {
      const at = this.staffTarget;
      this.staffTarget = null;
      this.ents.showSpellCircle(null);
      if (this.spellCd <= 0) {
        this.spellCd = sp.cooldown;
        this.ents.castPlayerStrike(def, at);
        this.viewmodel.fire('spell', 1);
      }
    }
  }
  // ---------------------------------------------------------------------------
  // Survey bases
  // ---------------------------------------------------------------------------

  /** Where you were standing outside the base you are in (the way back, and what a save keeps). */
  private baseReturn: { levelId: string } & SpawnPoint = { levelId: '0', x: 0, y: 0, z: 0, yaw: 0 };
  private talkIdx = new Map<string, number>();

  /** Indoor levels get survey bases (not the special places). */
  private basesHere(): boolean {
    const id = this.level.id;
    return this.level.environment === 'enclosed' && !isBaseLevel(id) && !isBossLevel(id) && ![ENDING_LEVEL, LECTURE_LEVEL, ARENA_ID, 'frontrooms', 'void'].includes(id);
  }

  /** The bunker around a base door: steel walls, a flat roof, a few bolts. */
  private buildBunker(b: { minX: number; minY: number; minZ: number; maxX: number; maxY: number; maxZ: number }, light: number): THREE.Group {
    const g = new THREE.Group();
    const k = Math.min(1.1, 0.35 + light);
    const m = (c: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
    const w = b.maxX - b.minX;
    const h = b.maxY - b.minY;
    const d = b.maxZ - b.minZ;
    const body = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m(0x5f665e));
    body.position.set((b.minX + b.maxX) / 2, b.minY + h / 2, (b.minZ + b.maxZ) / 2);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(w + 0.2, 0.12, d + 0.2), m(0x454a44));
    roof.position.set(body.position.x, b.maxY + 0.06, body.position.z);
    const band = new THREE.Mesh(new THREE.BoxGeometry(w + 0.02, 0.22, d + 0.02), m(0xc8a018));
    band.position.set(body.position.x, b.minY + 0.11, body.position.z);
    g.add(body, roof, band);
    return g;
  }

  /** Through the bunker door: into the base. Whatever was chasing you stays outside. */
  private enterBase(p: WorldProp): void {
    if (this.transition) return;
    const fx = Math.sin(p.rotY);
    const fz = Math.cos(p.rotY);
    this.baseReturn = { levelId: this.level.id, x: p.x + fx * 1.1, y: p.y, z: p.z + fz * 1.1, yaw: p.rotY + Math.PI };
    this.audio.door();
    this.startTransition({ levelId: `base:${this.level.id}:${p.key}`, at: { ...BASE_ARRIVAL }, color: '#000', quiet: true });
  }

  /** Back out through the base door, standing in front of the bunker. */
  private leaveBase(): void {
    if (this.transition) return;
    this.audio.door();
    const r = this.baseReturn;
    this.startTransition({ levelId: r.levelId, at: { x: r.x, y: r.y, z: r.z, yaw: r.yaw }, color: '#000', quiet: true });
  }

  // ---------------------------------------------------------------------------
  // The safe town
  // ---------------------------------------------------------------------------

  /** An apartment door (open once its level has been visited) or a named boss's door at the fountain. */
  private townDoorMesh(p: Prop, light: number): THREE.Group {
    if (p.kind === 'boss-door') {
      const g = buildBossDoor(p);
      g.add(bossEmblem(p.uid.slice(5)));
      return g;
    }
    const id = p.uid.slice(4);
    const L = this.aptOpen(id) ? resolveLevel(id) : null;
    return buildAptDoor(p, light, this.aptNumber(id), L ? L.title : null);
  }

  /** The named bosses fought at least once, in any run (older records: whoever is in the bestiary). */
  private bossesFought(): BossId[] {
    return (BOSS_IDS as BossId[]).filter((id) => this.profile.data.bosses.includes(id) || this.bestiary.entries.some((e) => e.key === bossKey(id)));
  }

  /** Whose lines someone of the town speaks. */
  private folkWho(p: WorldProp): string {
    const id = p.uid.slice(4);
    return townPeople().find((f) => f.id === id)?.who ?? id;
  }

  private aptOpen(id: string): boolean {
    return !!this.journal.data.levels[id];
  }

  /** Room number: floor and door. */
  private aptNumber(id: string): string {
    const n = APT_LEVELS.indexOf(id);
    return `${Math.floor(n / APT.per) + 1}0${(n % APT.per) + 1}`;
  }

  private townDoor(p: WorldProp): void {
    if (this.transition) return;
    const boss = p.kind === 'boss-door';
    const id = boss ? bossDoorArena(this.worldSeed + this.town.wins, p.uid.slice(5) as BossId) : p.uid.slice(4);
    if (!boss && !this.aptOpen(id)) {
      this.audio.click();
      this.hud.message(t('town.aptLocked'));
      return;
    }
    this.audio.door();
    this.doorSubtitle();
    const back = { levelId: SAFE_LEVEL, x: p.x + Math.sin(p.rotY) * 1.1, y: p.y, z: p.z + Math.cos(p.rotY) * 1.1, yaw: p.rotY + Math.PI };
    this.journal.travel(this.level.id, id, 'door', t(boss ? 'town.bossDoor' : 'town.aptDoor'));
    this.startTransition({ levelId: id, entry: entryHash(SAFE_LEVEL, p.uid + this.town.hops), back, color: '#000', force: boss });
  }

  private townPrompt(p: WorldProp): string | null {
    if (p.kind === 'npc') return t('prompt.talkTo', { name: t(`folk.${this.folkWho(p)}.name`) });
    if (p.kind === 'spot') return t('prompt.' + p.uid);
    if (p.kind === 'boss-door') return t('prompt.bossDoor', { name: bossDef(p.uid.slice(5) as BossId).name });
    if (p.kind === 'apt-door') {
      const id = p.uid.slice(4);
      return this.aptOpen(id) ? t('prompt.apt', { name: resolveLevel(id).title }) : t('prompt.locked');
    }
    return null;
  }

  private recallKey(): string {
    return this.keyOf('recall');
  }

  /** Talk to someone of the town: some have something to give, everyone something to say. */
  private talkTown(p: WorldProp): void {
    const id = this.folkWho(p);
    const town = this.town;
    const say = (text: string, s = 6) => this.hud.message(t(`folk.${id}.name`) + '「' + text + '」', s);
    this.audio.click();
    if (id === ACE && !town.bell) {
      town.bell = true;
      if (this.townLife) this.townLife.waving = false;
      say(t('folk.ace.give'), 9);
      this.hud.showBanner(t('town.bell'), t('town.bellSub', { key: this.recallKey() }));
      this.audio.bossNote('bell', 523, 1.6, 0, 3);
      this.saveNow();
      return;
    }
    if (id === 'armour' && town.hops - town.gun >= GUN_EVERY) {
      if (this.inventory.full) return say(t('folk.armour.full'));
      const gun = gunFrom(hashInts(this.worldSeed, 0x9f7, town.hops, this.inventory.count));
      town.gun = town.hops;
      this.inventory.add(gun);
      this.arsenal.gainWeapon(gun);
      this.inventory.select(this.inventory.slots.indexOf(gun));
      this.audio.pickup();
      say(t('folk.armour.give') + '」\n' + t('msg.pickWeapon', { name: itemOf(gun).name }) + '「' + itemOf(gun).desc, 8);
      this.saveNow();
      return;
    }
    if (id === 'cook' && town.hops - town.food >= FOOD_EVERY && !this.inventory.full) {
      town.food = town.hops;
      this.inventory.add('almond_water');
      this.audio.pickup();
      say(t('folk.cook.give'));
      this.saveNow();
      return;
    }
    if (id === 'blade' && !this.profile.data.abilities.includes('dashcut')) {
      this.learn('dashcut', 'folk.blade.give');
      this.saveNow();
      return;
    }
    const lines = t(`folk.${id}`).split('|');
    const n = this.talkIdx.get(p.uid) ?? 0;
    this.talkIdx.set(p.uid, n + 1);
    say(lines[n % lines.length].replace('{key}', this.recallKey()));
  }

  /** The vault, the bed, the range's start button. */
  private useSpot(p: WorldProp): void {
    if (p.uid === 'vault') {
      this.audio.door();
      if (document.pointerLockElement) document.exitPointerLock();
      this.journalOpen = true;
      this.vaultScreen.show(() => {
        this.journalOpen = false;
        this.awaitMouse();
      });
    } else if (p.uid === 'bed') {
      this.stats.heal(100);
      this.stats.stamina = 100;
      this.hud.fadeTo(1, 1.2, '#000');
      setTimeout(() => {
        if (!this.transition) this.hud.fadeTo(0, 0.7, '#000');
        this.hud.message(t('town.slept'), 4);
        this.saveNow();
      }, 1500);
    } else if (p.uid === 'range') {
      this.round = { t: 30, n: 0, head: 0 };
      this.audio.bossNote('bell', 523, 0.6, 0, 3);
    }
  }

  /** The timed round on the shooting range. */
  private round: { t: number; n: number; head: number } | null = null;

  private onBotDown(): void {
    if (this.round) this.round.n++;
  }

  private springT = 0;
  private updateTown(dt: number): void {
    const p = this.player;
    // People stand their ground.
    const [px, pz] = this.townLife!.push(p.x, p.y, p.z);
    if (px || pz) {
      const free = (x: number, z: number) => !this.boxesNear(x, z, 0.4).some((b) => b.maxY > p.y + 0.45 && b.minY < p.y + 1.7 && x > b.minX - 0.3 && x < b.maxX + 0.3 && z > b.minZ - 0.3 && z < b.maxZ + 0.3);
      if (free(p.x + px, p.z + pz)) (p.x += px), (p.z += pz);
    }
    // The hot springs heal whoever sits in them.
    const bathing = p.y < 0.5 && SPRINGS.some((s) => ((p.x - s.x) / s.rx) ** 2 + ((p.z - s.z) / s.rz) ** 2 < 0.95);
    if (bathing) {
      const hurt = this.stats.health < 100;
      this.stats.heal(16 * dt);
      this.stats.stamina = Math.min(100, this.stats.stamina + 30 * dt);
      this.springT -= dt;
      if (this.springT <= 0 && hurt) {
        this.springT = 8;
        this.hud.message(t('town.spring'), 3);
      }
      if (hurt && this.stats.health >= 100) this.hud.message(t('town.springDone'), 3);
    } else this.springT = Math.min(this.springT, 1);
    if (this.round) {
      this.round.t -= dt;
      const r = this.round;
      this.hud.setObjective(t('town.round', { s: Math.max(0, Math.ceil(r.t)), n: r.n }));
      if (r.t <= 0) {
        this.round = null;
        this.hud.setObjective('');
        const best = this.profile.data.rangeBest;
        if (r.n > best) (this.profile.data.rangeBest = r.n), this.profile.save();
        this.audio.bossNote('bell', 392, 1.2, 0, 3);
        this.hud.showBanner(t('town.roundEnd', { n: r.n }), r.n > best ? t('town.roundBest') : t('town.roundRecord', { n: best }));
      }
    }
  }

  /** The bell: back to the safe town from anywhere, as long as nothing has noticed you. */
  private recall(): void {
    if (!this.town.bell || this.transition) return;
    const id = this.level.id;
    if (id === SAFE_LEVEL) return this.hud.message(t('town.here'), 2);
    if (this.inArena || this.bossTest || isEndingLevel(id) || isBaseLevel(id)) return this.hud.message(t('town.noBell'), 3);
    if (this.bossAlive || this.ents.noticed) {
      this.audio.click();
      this.hud.message(t('town.noticed'), 3);
      return;
    }
    const p = this.player;
    // (Rung in mid-air or on a floor giving way: back to the last firm footing.)
    const at: SpawnPoint = p.grounded ? { x: p.x, y: p.y, z: p.z, yaw: p.yaw } : { ...this.lastSafe };
    this.audio.bossNote('bell', 523, 1.8, 0, 3);
    this.audio.bossNote('bell', 784, 1.8, 0, 3);
    this.journal.travel(id, SAFE_LEVEL, 'special', t('town.bellTravel'));
    this.startTransition({ levelId: SAFE_LEVEL, back: isBossLevel(id) ? this.anchors[id]?.[0]?.back : { levelId: id, ...at }, color: '#fff', force: true });
  }

  /** Talk to a survey member: their lines in turn. */
  private talkTo(p: WorldProp): void {
    const lines = t('base.talk').split('|');
    const key = this.level.id + ':' + p.uid;
    const start = Math.floor(hash01(hashString(key), 7) * lines.length);
    const n = this.talkIdx.get(key) ?? 0;
    this.talkIdx.set(key, n + 1);
    this.hud.message(t('base.speaker') + '「' + lines[(start + n) % lines.length] + '」', 5);
    this.audio.click();
  }

  /** Seconds until the staff's lightning can be cast again. */
  private spellCd = 0;

  /** Beam weapons, each with its own tank: fuel 0..1, seconds since it last fired, and the lock after running dry (until released). */
  private tanks = new Map<WeaponId, { fuel: number; idle: number; lock: boolean }>();
  private tank(id: WeaponId): { fuel: number; idle: number; lock: boolean } {
    let k = this.tanks.get(id);
    if (!k) this.tanks.set(id, (k = { fuel: 1, idle: 99, lock: false }));
    return k;
  }

  /**
   * Laser gun (user design): hold to fire a continuous beam (100/s) while
   * there is fuel - 3 s from full. Stop (or run dry) and, after 0.5 s, it
   * refills from empty to full in 5 s. Running dry needs a release first.
   * Random ray guns work the same way with numbers of their own.
   */
  private updateLaserFuel(dt: number, held: WeaponId | null): void {
    const down = this.input.isDown('attack');
    let firing = false;
    if (held) this.tank(held);
    for (const [id, k] of this.tanks) {
      const def = weaponOf(id);
      const b = def.beam!;
      if (!down) k.lock = false;
      if (id === held && down && !k.lock && k.fuel > 0) {
        firing = true;
        k.fuel = Math.max(0, k.fuel - dt / b.fuel);
        k.idle = 0;
        const o: [number, number, number] = [this.player.x, this.player.y + this.player.eye, this.player.z];
        this.ents.laserBeam(def, o, this.aimDir(0), dt, this.viewmodel.muzzleWorld);
        this.viewmodel.fire('beam', 0.08);
        if (k.fuel <= 0) {
          k.lock = true;
          this.audio.dryFire();
        }
      } else {
        k.idle += dt;
        if (k.idle > b.delay) k.fuel = Math.min(1, k.fuel + dt / b.recharge);
      }
    }
    if (!firing) this.ents.laserOff();
    this.audio.laser(firing);
  }

  /** Where the aim meets the ground (up to `range` m), dropped to the floor below. */
  private spellTarget(range: number): [number, number, number] {
    const p = this.player;
    const d = this.aimDir(0);
    const ey = p.y + p.eye;
    const t = this.rayWorld(p.x, ey, p.z, d[0], d[1], d[2], range) ?? range;
    const x = p.x + d[0] * Math.max(0, t - 0.1);
    const z = p.z + d[2] * Math.max(0, t - 0.1);
    const y = ey + d[1] * t;
    let g = groundHeight(x, z, 0.2, y + 0.3, this.floorsNear(x, z), this.boxesNear(x, z));
    const th = this.terrainAt(x, z);
    if (th !== null && th <= y + 0.3 && th > g) g = th;
    return [x, Number.isFinite(g) ? g : p.y, z];
  }

  private updateWeapons(dt: number, active: boolean): void {
    const id = this.heldWeapon();
    const held = this.inventory.held;
    if ((!active || id !== 'staff') && this.staffTarget) {
      this.staffTarget = null;
      this.ents.showSpellCircle(null);
    }
    this.spellCd = Math.max(0, this.spellCd - dt);
    const held0 = id ? weaponOf(id) : null;
    const beam = id && held0?.kind === 'beam' ? id : null;
    const cls = id && meleeClass(id);
    this.updateLaserFuel(dt, active ? beam : null);
    for (const [k, v] of this.relicCd) this.relicCd.set(k, Math.max(0, v - dt));
    const rgb = (c: number) => `${(c >> 16) & 255},${(c >> 8) & 255},${c & 255}`;
    if (id === 'staff') this.hud.setCooldown(1 - this.spellCd / WEAPONS.staff.spell!.cooldown);
    else if (beam) this.hud.setCooldown(this.tank(beam).fuel, held0!.fx ? rgb(held0!.fx.color) : '110,235,255');
    else if (id && held0?.relic) this.hud.setCooldown(1 - (this.relicCd.get(id) ?? 0) / held0.relic.cooldown, '255,214,120');
    else if (id && guards(id)) {
      // The guard's gauge, while it is not full; a charge shows in its place.
      const f = this.fighter;
      if (f.guarding) this.hud.setCooldown(f.gauge / 100, f.gauge < 25 ? '255,110,90' : '255,244,190');
      else if (f.charge > 0) this.hud.setCooldown(f.charge, '255,150,70');
      else this.hud.setCooldown(f.gauge < 100 ? f.gauge / 100 : null, '150,210,255');
    } else this.hud.setCooldown(cls && this.fighter.charge > 0 ? this.fighter.charge : null, '255,150,70');
    this.unhurtT = Math.max(0, this.unhurtT - dt);
    this.abilities.update(dt);
    this.hud.setAbilities(
      this.profile.data.equip.map((aid, i) => {
        const a = aid && abilityOf(aid);
        if (!a) return null;
        const on = this.abilities.on;
        return { id: a.id, color: hex(a.color), key: this.keyOf(i ? 'ability2' : 'ability1'), left: this.abilities.left(aid), cd: this.abilities.full(aid), lit: aid === 'veil' ? this.ents.hidden > 0 : aid === 'might' || aid === 'haste' || aid === 'ward' ? on[aid] > 0 : false };
      }),
    );
    // The bare fist wears the outfit's hand and sleeve.
    if (this.handsSkin !== this.profile.data.skin) {
      this.handsSkin = this.profile.data.skin;
      this.viewmodel.setHands(handMaterials(this.handsSkin));
    }
    if (held !== this.heldPrev) {
      this.heldPrev = held;
      this.arsenal.cancelReload();
      this.viewmodel.set(held);
      if (held && isRelic(held)) this.ents.readyRelic(held);
      this.fighter.reset();
    }
    this.arsenal.update(this.slowT > 0 ? dt * SLOWED : dt);
    // (Raised to guard, any gun is aimed; a few have sights to look through even when the gauge is empty.)
    const aiming = active && !!id && !cls && (this.fighter.guarding || (!!(held0?.sights || held0?.scope) && this.input.isDown('aim')));
    this.adsT += ((aiming ? 1 : 0) - this.adsT) * Math.min(1, dt * 14);
    if (active) {
      if (id) {
        if (cls && cls !== 'staff') {
          /* the moves: updateMelee */
        }
        else if (weaponOf(id).kind === 'spell') {
          // (Back or in a dash, the press is a move of its own.)
          if (!this.fighter.busy && !(this.input.wasPressed('attack') && (this.input.isDown('back') || this.dashing))) this.updateStaff(weaponOf(id));
        }
        else if (weaponOf(id).kind === 'beam') {
          /* the laser fires in updateLaserFuel */
        }
        else if (isRelic(id)) {
          if (this.input.wasPressed('attack')) this.fireRelic(id);
        }
        // Automatic ones go on while the button is held.
        else if (this.input.wasPressed('attack') || (weaponOf(id).auto && this.input.isDown('attack') && this.arsenal.loaded(id) > 0)) this.fireWeapon(id);
        if (this.input.wasPressed('reload') && this.arsenal.startReload(id)) this.beginReloadFx(id);
      } else if (held === 'almond_water' && this.input.wasPressed('attack')) this.useHeld();
    }
    this.updateBurst(dt, active ? id : null);
    this.updateMelee(dt, active, id);
    this.viewmodel.update(dt, { aiming: this.adsT > 0.5 || aiming, bob: this.player.bobPhase, speed: this.player.speed, lookDX: this.lastLookDX, lookDY: this.lastLookDY });
    // HUD: reticle and ammo
    const s = this.settings;
    if (id) {
      const def = weaponOf(id);
      const spread = this.currentSpread(id);
      const gap = (Math.tan(spread) / Math.tan(((this.camera.fov * Math.PI) / 180) / 2)) * (window.innerHeight / 2);
      // (Blades: only a small mark, for the blade of light and for abilities.)
      const scoped = !!def.scope && this.adsT > SCOPE_FROM;
      this.hud.setScope(scoped ? def.scope! : null);
      if (scoped) {
        this.hud.setCrosshair(0, false, 1, s.crosshairColor, false, 0);
        this.hud.setCooldown(null);
      }
      else if (def.kind === 'melee') this.hud.setCrosshair(0, true, s.crosshairSize * 0.6, s.crosshairColor, s.crosshairDot, 0);
      else this.hud.setCrosshair(gap, true, s.crosshairSize, s.crosshairColor, s.crosshairDot, this.adsT);
      const loaded = this.arsenal.loaded(id);
      if (def.kind === 'beam') this.hud.setAmmo(def.name, Math.round(this.tank(id).fuel * 100) + '%', '', this.tank(id).lock);
      else if (def.relic) {
        const cd = this.relicCd.get(id) ?? 0;
        this.hud.setAmmo(def.name, cd > 0 ? cd.toFixed(1) + '秒' : '◆', '', false);
      }
      else if (def.infinite) this.hud.setAmmo(def.name, '∞', '', false);
      else if (def.kind === 'melee' || def.kind === 'spell') this.hud.setAmmo(def.name, '', '', false);
      else this.hud.setAmmo(def.name, String(loaded), String(def.mag), !!this.arsenal.reloading);
    } else {
      this.hud.setScope(null);
      this.hud.setCrosshair(0, true, s.crosshairSize * 0.6, s.crosshairColor, s.crosshairDot, 0);
      this.hud.setAmmo(null, '', '', false);
    }
    // Looking at yourself: no reticle.
    if (this.thirdPerson) this.hud.setCrosshair(0, false, 1, s.crosshairColor, false, 0);
  }

  // ---------------------------------------------------------------------------
  // Entities
  // ---------------------------------------------------------------------------

  /** The random entities that live in this level (1-3 species). */
  private chimeras: ChimeraGenome[] = [];
  private pickChimera(): ChimeraGenome {
    return this.chimeras[Math.floor(this.rng.float() * this.chimeras.length)] ?? chimeraGenome(1);
  }

  private onEntityHit(kind: EntityKind, dmg: number, from: Side, name?: string): boolean {
    if (this.level.id === SAFE_LEVEL) return false;
    const felt = this.takeBlow(dmg, from);
    if (felt !== 'full') return felt === 'met';
    this.hud.jumpscare(this.settings.jumpscare, kind === 'smiler' ? '#f0f0e8' : kind === 'faceling' ? '#d8cfc4' : '#c8b8a8');
    this.audio.sting(this.settings.jumpscare === 'full' ? 1 : this.settings.jumpscare === 'mild' ? 0.5 : 0);
    this.audio.hurt();
    this.hud.message(t('msg.caught', { name: name ?? ENTITIES[kind].name }), 2);
    this.flickerT = 1.2;
    this.director.encounterOver({ rate: DIFFICULTY[this.settings.difficulty].entity, maxActive: 1 });
    return false;
  }

  // --- Boss arenas ---

  /** Doors that have already led to an arena: they lead somewhere else now (user design: one try per door). */
  private usedDoors = new Set<string>();
  /** The arena you are in, once its boss is defeated. */
  private arenaWon: string | null = null;
  /** Seconds until the boss appears, and until something is laid out again along the edge. */
  private bossT = 0;
  private supplyT = SUPPLY_FIRST;
  private rematchT = 0;

  /** In an arena whose boss still stands (or is about to appear). */
  private get bossAlive(): boolean {
    return isBossLevel(this.level.id) && this.arenaWon !== this.level.id;
  }

  private updateBoss(dt: number): void {
    // A developer's fight: again, a few seconds after it fell.
    if (this.bossTest && !this.bossAlive && this.lab.options.bossAgain) {
      this.rematchT -= dt;
      if (this.rematchT <= 0) {
        this.arenaWon = null;
        this.bossT = 0;
        this.bossTestReady();
      }
    }
    if (!this.bossAlive) return;
    const boss = this.ents.entities.find((e) => e.kind === 'boss');
    if (!boss) {
      this.bossT -= dt;
      if (this.bossT > 0) return;
      this.bossT = 2.5;
      this.ents.spawnBoss(this.bossTest ? this.testBoss : bossOf(this.level.id), 0, 0, this.bossTest ? this.lab.options.bossHealth : 1);
      this.audio.entityVoice('roar', 0, 12);
      return;
    }
    this.hud.bossBar(boss.name, boss.brain.hp / boss.maxHp);
    // A long fight never leaves you without anything to drink.
    this.supplyT -= dt;
    if (this.supplyT <= 0) {
      this.supplyT = SUPPLY_EVERY;
      this.springWater();
    }
  }

  /** Bottles that have welled up during a fight, each under a pale shaft of light until it is taken. */
  private springs: Array<{ uid: string; x: number; y: number; z: number; light: THREE.Mesh; age: number }> = [];

  /** Almond water wells up in the open, a few steps from the player. */
  private springWater(): void {
    if (this.springs.length >= SUPPLY_MAX) return;
    const R = (this.level.arena?.radius ?? 20) - 2.5;
    const p = this.player;
    for (let k = 0; k < 60; k++) {
      const a = this.rng.float() * Math.PI * 2;
      const d = 5 + this.rng.float() * 7;
      const x = p.x + Math.cos(a) * d;
      const z = p.z + Math.sin(a) * d;
      if (Math.hypot(x, z) > R || this.springs.some((s) => Math.hypot(s.x - x, s.z - z) < 3)) continue;
      const g = groundHeight(x, z, 0.2, 0.6, this.floorsNear(x, z), this.boxesNear(x, z));
      if (!(g > -0.5)) continue;
      let clear = true;
      for (const b of this.boxesNear(x, z)) if (b.maxY > g + 0.1 && b.minY < g + 2 && x > b.minX - 0.6 && x < b.maxX + 0.6 && z > b.minZ - 0.6 && z < b.maxZ + 0.6) clear = false;
      if (!clear) continue;
      const y = g + 0.04;
      const uid = this.spawnItemAt('almond_water', x, y, z, false);
      if (!uid) continue;
      const light = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.3, 2.6, 16, 1, true).translate(0, 1.3, 0),
        new THREE.MeshBasicMaterial({ color: 0x9fdcff, transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
      );
      this.fxRoot.add(light);
      this.springs.push({ uid, x, y, z, light, age: 0 });
      this.audio.bossNote('bell', 523, 0.9, 0, 6);
      this.audio.bossNote('bell', 784, 0.7, 0, 12);
      return;
    }
    this.restockArena(1, false); // nowhere open: along the edge
  }

  private updateSprings(dt: number): void {
    if (!this.springs.length) return;
    const lying = new Set([...this.chunks.chunks.values()].flatMap((c) => [...c.handle.items.keys()]));
    this.springs = this.springs.filter((s) => {
      s.age += dt;
      if (!lying.has(s.uid)) {
        disposeObject(s.light);
        return false;
      }
      s.light.position.set(this.origin.toRenderX(s.x), s.y, this.origin.toRenderZ(s.z));
      // A bright rise, then a faint shaft you can find again.
      const rise = Math.min(1, s.age / 0.5);
      s.light.scale.set(1, rise, 1);
      (s.light.material as THREE.MeshBasicMaterial).opacity = rise * (0.12 + 0.2 * Math.exp(-s.age * 1.2) + 0.04 * Math.sin(s.age * 3));
      return true;
    });
  }

  /** Lay things out again in empty places along the edge (`all`: weapons too). */
  private restockArena(n: number, all: boolean): void {
    const lying = [...this.chunks.chunks.values()].flatMap((c) => [...c.handle.items.values()]);
    const free = arenaSlots(this.level.id).filter((s) => (all || s.kind !== 'weapon') && !lying.some((i) => Math.hypot(i.x - s.x, i.z - s.z) < 0.5));
    for (let k = 0; k < n && free.length; k++) {
      const s = free.splice(this.rng.int(0, free.length - 1), 1)[0];
      this.spawnItemAt(s.id, s.x, s.y, s.z, false);
    }
  }

  /** The boss fell: the way on opens in the middle of the ring. */
  private onBossDown(name: string, boss?: BossId): void {
    this.arenaWon = this.level.id;
    if (this.anchors[this.level.id]?.[0]?.back.levelId === SAFE_LEVEL) this.town.wins++;
    this.hud.bossBar(null);
    if (boss) this.relicT = { t: 2.4, id: this.relicHere(boss) };
    if (this.bossTest) {
      this.rematchT = 5;
      this.hud.showBanner(t('boss.down', { name }), this.lab.options.bossAgain ? t('lab.bossRematch') : '');
      return;
    }
    // Not on top of you.
    const p = this.player;
    const d = Math.hypot(p.x, p.z);
    const [x, z] = d < 2 ? [d > 0.01 ? (-p.x / d) * 2 : 2, d > 0.01 ? (-p.z / d) * 2 : 0] : [0, 0];
    this.spawnDoorAt(x, 0, z, Math.atan2(p.x - x, p.z - z), 'boss-exit');
    this.hud.showBanner(t('boss.down', { name }), '');
  }

  /** What this arena's boss leaves behind, and the moment it appears. */
  private relicT: { t: number; id: RelicId } | null = null;
  private relicHere(boss: BossId): RelicId {
    // (A developer's fights leave a different one each time.)
    return relicOf(boss, this.bossTest ? Math.floor(Math.random() * 1e9) : hashInts(this.worldSeed, hashString(this.level.id)));
  }
  private updateRelic(dt: number): void {
    if (!this.relicT || (this.relicT.t -= dt) > 0) return;
    const { id } = this.relicT;
    this.relicT = null;
    if (!isBossLevel(this.level.id)) return;
    // Beside the way out, on your side of it.
    const p = this.player;
    const a = Math.atan2(p.x, p.z) + 0.7;
    const [x, z] = [Math.sin(a) * 2.6, Math.cos(a) * 2.6];
    this.spawnItemAt(id, x, 0, z, false);
    this.audio.bossNote('bell', 392, 1.6, 0, 4);
    this.audio.bossNote('bell', 587, 1.8, 0, 4);
    this.hud.message(t('msg.relic', { name: itemOf(id).name }), 6);
  }

  /** Slowed, blinded by ink: seconds left. */
  private slowT = 0;
  private inkT = 0;
  /** Mid-bosses: seconds until one looks for a wide place, the one on its way, the last one, failed searches. */
  private midT = 60;
  private midNext: { id: MidId; x: number; y: number; z: number; t: number } | null = null;
  private midLast: MidId | null = null;
  private midTries = 0;
  private midBar = false;

  private midWait(span: readonly [number, number]): void {
    this.midT = (span[0] + this.rng.float() * (span[1] - span[0])) / DIFFICULTY[this.settings.difficulty].entity;
    this.midNext = null;
    this.midTries = 0;
  }

  /** Now and then a mid-boss, where there is room for one. */
  private updateMids(dt: number, quiet: boolean): void {
    const now = this.ents.midNow;
    const bar = !!now && now.awake && !now.leaving;
    if (bar) this.hud.bossBar(now.name, now.health);
    else if (this.midBar) {
      this.hud.bossBar(null);
      if (now?.leaving) this.hud.subtitle(t('mid.gone'), 3);
    }
    this.midBar = bar;
    if (now || !this.entityTable.length || this.inArena || this.bossTest) return;
    const p = this.player;
    if (this.midNext) {
      const n = this.midNext;
      if ((n.t -= dt) > 0) return;
      this.midNext = null;
      if (Math.hypot(n.x - p.x, n.z - p.z) > 45 || Math.hypot(n.x - p.x, n.z - p.z) < 3 || Math.abs(n.y - p.y) > 5) return void (this.midT = 4);
      this.ents.spawnMid(n.id, n.x, n.y, n.z);
      this.midLast = n.id;
      this.midWait(MID_TIME.again);
      return;
    }
    if ((this.midT -= dt) > 0 || quiet || this.ents.noticed) return;
    this.midT = 0.2;
    this.midTries++;
    const abyss = !!this.level.groundless;
    // (A shaft or a gallery with no wide floor anywhere: one that flies, in the open air of it.)
    const air = abyss || (this.midTries > 40 && this.midTries % 2 === 0);
    const id = pickMid(() => this.rng.float(), air, this.midLast);
    const spot = findSpot(this.world, p, air, () => this.rng.float(), (x, y, z) => {
      if (this.isSafeSpot(x, z) || (this.level.lava && y <= this.level.lava.y + 0.05)) return false;
      if (!air && !this.ents.walkable(x, y, z)) return false;
      // In sight of where you are, if it can be.
      if (!air && this.midTries > 25) return true;
      const [dx, dy, dz] = [x - p.x, y + 0.2 - p.y, z - p.z];
      const l = Math.hypot(dx, dy, dz);
      return this.rayWorld(p.x, p.y + 1.5, p.z, dx / l, dy / l, dz / l, l) === null;
    }, 20, air && !abyss);
    if (!spot) return;
    this.midNext = { id, ...spot, t: 3 };
    this.flickerT = 3;
    this.audio.humDip(2.5);
    this.audio.bossNote('whale', 110, 2.4, 0, 12);
    this.hud.subtitle(t('omen.mid.' + id), 3.5);
  }

  private updateEntities(dt: number): void {
    this.updateRelic(dt);
    const tune = { rate: DIFFICULTY[this.settings.difficulty].entity, maxActive: this.settings.difficulty === 'hard' ? 4 : this.settings.difficulty === 'easy' ? 2 : 3 };
    const safe = this.isSafeSpot(this.player.x, this.player.z) || !!this.transition;
    const ev = this.director.update(dt, this.entityTable, this.midNext || this.ents.midNow ? 99 : this.ents.active, { ...tune, chimeraWeight: isHandTable(this.level.id) ? CHIMERA_HAND_WEIGHT : 1 }, safe);
    this.updateMids(dt, safe);
    if (ev?.type === 'omen') {
      // Always a warning first (SPEC §7.1): a sound, flickering lights, the hum faltering.
      this.flickerT = 3;
      this.audio.humDip(2.5);
      const voice = ev.kind === 'hound' ? 'growl' : ev.kind === 'smiler' ? 'giggle' : ev.kind === 'skinstealer' ? 'help' : ev.kind === 'giant' ? 'stomp' : ev.kind === 'gunman' ? 'shot' : ev.kind === 'witch' ? 'zap' : ev.kind === 'bomber' ? 'hiss' : ev.kind === 'peeker' ? 'aim' : ev.kind === 'spider' ? 'skitter' : ev.kind === 'namahage' ? 'roar' : ev.kind === 'fanman' ? 'whirr' : ev.kind === 'chimera' ? 'groan' : 'hum';
      this.audio.entityVoice(voice, (this.rng.float() - 0.5) * 2, 40);
      this.hud.subtitle(t('omen.' + ev.kind), 3.5);
    } else if (ev?.type === 'spawn') {
      if (!this.ents.trySpawn(ev.kind, () => this.rng.float(), ev.kind === 'chimera' ? this.pickChimera() : undefined)) this.director.retrySoon();
    }
    // Escape mode: once the conditions are met, the Bug keeps turning up (one at a time).
    if (this.mode === 'escape' && this.escape.stage === 'bug' && !this.transition && !this.inArena && !this.bossTest && !isBaseLevel(this.level.id) && this.level.id !== SAFE_LEVEL && !this.bossAlive) {
      const bug = this.ents.entities.find((e) => e.kind === 'bug' && e.brain.hp > 0);
      if (bug) {
        // Stuck somewhere far off (a wall, another floor): it vanishes and turns up again close by.
        const far = Math.hypot(bug.body.x - this.player.x, bug.body.z - this.player.z) > 22 || Math.abs(bug.body.y - this.player.y) > 4;
        this.bugLostT = far ? this.bugLostT + dt : 0;
        if (this.bugLostT > 12) {
          bug.brain.mode = 'fade';
          this.bugLostT = 0;
          this.bugT = 0;
          this.bugFails = 3;
        }
      } else {
        this.bugT -= dt;
        if (this.bugT <= 0) {
          // After a few failed tries: anywhere it can stand, even in plain sight.
          if (this.ents.trySpawn('bug', () => this.rng.float(), undefined, this.bugFails >= 3)) {
            this.bugT = 10;
            this.bugFails = 0;
            this.bugLostT = 0;
            this.audio.entityVoice('glitch', 0, 20);
            this.hud.subtitle(t('escape.bugNear'), 3.5);
          } else {
            this.bugFails++;
            this.bugT = 2;
          }
        }
      }
    }
    this.updateBoss(dt);
    this.updateSprings(dt);
    this.ents.update(dt);
  }

  // ---------------------------------------------------------------------------
  // Exits & transitions (SPEC §5)
  // ---------------------------------------------------------------------------

  private findExit(kind: ExitRule['kind'], filter?: (r: ExitRule) => boolean): ExitRule | undefined {
    return this.level.exits.find((r) => r.kind === kind && (!filter || filter(r)));
  }

  /** Leave through an exit. `back` is where the return anchor in the new level leads. */
  private takeExit(rule: ExitRule, exitKey: string, back: SpawnPoint, color = '#000'): void {
    // (The same arena can be won again and again from the fountain: a different way on each time.)
    if (isBossLevel(this.level.id)) exitKey += ':' + this.town.hops;
    let levelId = resolveExitTarget(this.worldSeed, this.level.id, rule, exitKey);
    // Escape mode: after the Bug, every way out leads home; from home, a door leads out.
    const forced = this.mode === 'escape' ? this.escape.overrideTarget(this.level.id, rule.kind) : null;
    const arena = forced ? null : arenaBehind(this.worldSeed, this.level.id, rule, exitKey);
    const door = this.level.id + '|' + exitKey;
    if (forced) levelId = forced;
    else if (arena && !this.usedDoors.has(door)) {
      // One try: from now on this door leads to its ordinary destination.
      this.usedDoors.add(door);
      levelId = arena;
    }
    // About the fifth way out of a run leads to the safe town (a boss's door keeps its promise).
    if (!forced && !this.town.seen && this.town.hops >= TOWN_HOP - 1 && !isBossLevel(levelId)) levelId = SAFE_LEVEL;
    // Out of an arena there is no way back in: the white door ahead leads to where you were before it.
    const from = isBossLevel(this.level.id) ? this.anchors[this.level.id]?.[0]?.back : { levelId: this.level.id, ...back };
    this.journal.travel(this.level.id, levelId, rule.kind, rule.discovery);
    this.startTransition({
      levelId,
      entry: entryHash(this.level.id, rule.kind + ':' + exitKey),
      back: from && { ...from },
      color,
    });
  }

  /** Does this door open onto a boss arena (the same question `takeExit` asks when you go through)? */
  private leadsToBoss(p: Prop, key: string): boolean {
    if (this.mode === 'escape' && this.escape.doorTarget(this.level.id)) return false;
    const rule = this.findExit('door', (r) => r.prop === p.kind);
    const exitKey = `${key}:${p.uid}`;
    return !!rule && !!arenaBehind(this.worldSeed, this.level.id, rule, exitKey) && !this.usedDoors.has(this.level.id + '|' + exitKey);
  }

  private startTransition(tr: Transition): void {
    if (this.transition) return;
    // Falls, return doorways and the like also lead home once the Bug is gone (not the way into or out of a base).
    if (this.mode === 'escape' && tr.levelId !== ENDING_LEVEL && !tr.quiet && !tr.force) tr.levelId = this.escape.overrideTarget(this.level.id, 'other') ?? tr.levelId;
    // After the first clear, half the time the door opens onto the lecture hall instead.
    if (tr.levelId === ENDING_LEVEL && this.mode === 'escape' && this.profile.data.clears >= 1 && Math.random() < 0.5) tr.levelId = LECTURE_LEVEL;
    if (tr.levelId === ENDING_LEVEL) tr.color = '#fff';
    this.transition = tr;
    this.hud.fadeTo(1, 1.6, tr.color);
    this.audio.whoosh();
  }

  private finishTransition(): void {
    const tr = this.transition!;
    const next = resolveLevel(tr.levelId);
    const ctx = makeGenContext(this.worldSeed, next);
    // Advance the escape stage before the level is built, so Level 0 is built "home" (glitched doors).
    this.arrivedStage = this.mode === 'escape' && !tr.quiet ? this.escape.arrive(tr.levelId) : null;
    const at = tr.at ?? next.arrival(ctx, tr.entry ?? 0);
    const left = this.level.id;
    // Setting foot in there is enough: from now on the boss's door stands at the fountain.
    if (isBossLevel(tr.levelId)) this.profile.challenged(bossOf(tr.levelId));
    if (!tr.quiet && !tr.woke) this.town.hops++;
    this.enterLevel(tr.levelId, at);
    // An arena is gone once you leave it.
    if (isBossLevel(left)) {
      delete this.anchors[left];
      delete this.deltas.data[left];
      this.arenaWon = null;
    }
    if (!tr.at && next.topology !== 'closed') this.player.yaw = this.pickOpenYaw(at.yaw);
    this.entryPoint = { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw };
    const ending = isEndingLevel(tr.levelId);
    if (tr.back && !ending && !tr.quiet) this.placeAnchor(tr.back);
    this.transition = null;
    this.lastWarp = 0;
    this.hud.fadeTo(0, ending ? 2.5 : tr.quiet ? 0.4 : 0.7, tr.color);
    if (tr.quiet) {
      // A survey base (or back out of one): a quiet arrival.
      if (isBaseLevel(tr.levelId)) this.hud.message(t('base.inside'), 3.5);
      else this.hud.message(t('base.outside'), 3);
      this.updateObjective();
      this.saveNow();
      return;
    }
    if (!ending) this.showLevelTitle();
    if (tr.woke) {
      this.hud.fadeTo(0, 0.35, '#000'); // coming round slowly
      setTimeout(() => this.hud.message(t('death.woke'), 5), 3500);
    }
    this.recordVisit(tr.woke);
    this.onArrive();
    if (tr.back && !ending) setTimeout(() => this.hud.message(t('msg.returnHere'), 4), 4500);
    // Always autosave on level transitions (SPEC §10.5).
    this.saveNow();
  }

  /** Place a return anchor behind the arrival point, against a wall if one is close. */
  private placeAnchor(back: { levelId: string } & SpawnPoint): void {
    const yaw = this.player.yaw;
    const bx = Math.sin(yaw); // backwards = -forward
    const bz = Math.cos(yaw);
    const hit = this.rayWall(this.player.x, this.player.z, bx, bz, 1.8);
    const d = hit ? Math.max(0.6, hit.t - 0.12) : 1.8;
    const a: Anchor = { x: this.player.x + bx * d, y: this.player.y, z: this.player.z + bz * d, rotY: yaw, back };
    // (Only one stands in the town: back to where you last came from.)
    if (this.level.id === SAFE_LEVEL) for (const old of this.anchors[SAFE_LEVEL]?.splice(0) ?? []) if (old.mesh) disposeObject(old.mesh);
    (this.anchors[this.level.id] ??= []).push(a);
    this.showAnchor(a);
  }

  private showAnchor(a: Anchor): void {
    if (a.mesh) disposeObject(a.mesh);
    a.mesh = buildReturnAnchor();
    a.mesh.rotation.y = a.rotY;
    this.fxRoot.add(a.mesh);
  }

  private useAnchor(a: Anchor): void {
    this.journal.travel(this.level.id, a.back.levelId, 'return', t('journal.returned'));
    this.audio.door();
    this.startTransition({ levelId: a.back.levelId, at: { ...a.back }, color: '#000' });
  }

  private doorSubtitle(): void {
    if (this.settings.subtitles) this.hud.subtitle(t('sub.door'), 2);
  }

  private openProp(p: WorldProp): void {
    if (p.kind === 'surveyor') return this.talkTo(p);
    if (p.kind === 'base-door') return this.enterBase(p);
    if (p.kind === 'base-exit') return this.leaveBase();
    if (p.kind === 'npc') return this.talkTown(p);
    if (p.kind === 'spot') return this.useSpot(p);
    if (p.kind === 'apt-door' || p.kind === 'boss-door') return this.townDoor(p);
    // After the Bug every door opens: it leads home, and from home (Level 0) out into the real world.
    const forced = this.mode === 'escape' ? this.escape.doorTarget(this.level.id) : null;
    const rule: ExitRule | undefined = forced
      ? { kind: 'door', prop: p.kind, targets: [{ levelId: forced, weight: 1 }], discovery: forced === ENDING_LEVEL ? t('escape.discovery') : t('escape.doorHome') }
      : this.findExit('door', (r) => r.prop === p.kind);
    if (!rule) {
      this.audio.click();
      this.hud.message(t('msg.locked'));
      return;
    }
    this.audio.door();
    this.doorSubtitle();
    // Come back out standing in front of the door, facing away from it.
    const fx = Math.sin(p.rotY);
    const fz = Math.cos(p.rotY);
    const back: SpawnPoint = { x: p.x + fx * 1.0, y: p.y, z: p.z + fz * 1.0, yaw: p.rotY };
    // (The town's gate opens onto a different place each time.)
    this.takeExit(rule, `${p.key}:${p.uid}` + (this.level.id === SAFE_LEVEL ? ':' + this.town.hops : ''), back, p.kind === 'white-door' || p.kind === 'glass-door' ? '#fff' : '#000');
  }

  private updateExits(dt: number, moving: boolean, forward: number): void {
    if (this.transition) return;
    const here: SpawnPoint = { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw + Math.PI };

    // depth: climbing or descending far enough (vertical worlds).
    const depthRule = this.findExit('depth');
    if (depthRule?.depth && Math.abs(this.player.y - this.entryPoint.y) > depthRule.depth) {
      this.takeExit(depthRule, `${Math.round(this.player.y / 20)}`, here);
      return;
    }

    // lava: burns and puts you back on the last safe ground.
    const lava = this.level.lava;
    if (lava && this.player.y < lava.y + 0.15) {
      this.stats.damage(lava.damage);
      this.hud.message(t('msg.lava'), 2);
      this.audio.noiseScratch();
      this.player.x = this.lastSafe.x;
      this.player.y = this.lastSafe.y;
      this.player.z = this.lastSafe.z;
      this.player.vy = 0;
      return;
    }
    if (this.player.grounded && (!lava || this.player.y > lava.y + 0.3)) {
      this.safeTimer += dt;
      if (this.safeTimer > 0.4) {
        this.safeTimer = 0;
        this.lastSafe = { x: this.player.x, y: this.player.y, z: this.player.z, yaw: this.player.yaw };
      }
    }

    // walk: very long walks drift into the next level.
    const walk = this.findExit('walk');
    if (walk?.distance) {
      if (!this.walkWarned && this.player.distanceWalked > walk.distance * 0.85) {
        this.walkWarned = true;
        this.hud.message(t('msg.walkFar'), 4);
      }
      if (this.player.distanceWalked > walk.distance) {
        const key = `${Math.floor(this.player.x / 64)},${Math.floor(this.player.z / 64)}`;
        this.takeExit(walk, key, here);
        return;
      }
    }

    // floor: a patch that gives way, or falling into a pit.
    const floorRule = this.findExit('floor');
    const trap = this.player.grounded ? this.zoneAt(this.player.x, this.player.z, 'thin-floor') : null;
    if (trap) {
      this.sinkTime += dt;
      if (this.sinkTime > 0.25 && this.sinkTime - dt <= 0.25) {
        this.hud.message(t('msg.floorGives'), 2);
        this.audio.humDip(1);
      }
      if (this.sinkTime > 1.1 && floorRule) {
        this.takeExit(floorRule, `${Math.round(trap.x0 * 2)},${Math.round(trap.z0 * 2)}`, this.entryPoint);
        return;
      }
    } else this.sinkTime = 0;
    const killY = this.level.fall?.killY ?? (this.level.vertical || this.level.topology === 'diagonal' ? -Infinity : -4);
    if (this.player.y < killY) {
      if (floorRule) this.takeExit(floorRule, `fall:${Math.round(this.player.x / 8)},${Math.round(this.player.z / 8)}`, this.entryPoint);
      else this.respawnAfterFall();
      return;
    }

    // special: stepping into a gate of light (waterfall, stone circle, gantry).
    const gate = this.zoneAt(this.player.x, this.player.z, 'gate');
    if (gate) {
      this.gateTime += dt;
      const rule = this.findExit('special', (r) => r.zone === 'gate');
      if (rule && this.gateTime > (rule.seconds ?? 0.4)) {
        const back: SpawnPoint = { x: this.player.x - this.player.dirX * 2.5, y: this.player.y, z: this.player.z - this.player.dirZ * 2.5, yaw: this.player.yaw + Math.PI };
        this.takeExit(rule, `${Math.round(gate.x0)},${Math.round(gate.z0)}`, back, '#fff');
        return;
      }
    } else this.gateTime = 0;

    // special: staying in a zone (manila room).
    const zone = this.roomZoneAt(this.player.x, this.player.z);
    const zk = zone ? (this.level.id === SAFE_LEVEL ? `${zone.name}` : `${zone.kind}:${zone.x0},${zone.z0}`) : '';
    if (zk !== this.zoneKey) {
      this.zoneKey = zk;
      this.zoneTime = 0;
      const pid = zone ? (zone.kind === 'piece' ? zone.name : zone.kind) : undefined;
      const sp = pid ? this.level.setPieces.find((p) => p.id === pid) : undefined;
      if (sp) {
        const isNew = this.journal.seePiece(this.level.id, sp.id);
        if (zone?.kind === 'manila') this.hud.message(t('zone.manila'), 4);
        else this.hud.message(isNew ? t('journal.newPiece', { name: sp.name }) : sp.name, 3);
      }
    }
    if (zone) {
      this.zoneTime += dt;
      const rule = this.findExit('special', (r) => r.zone === zone.kind);
      if (rule && this.zoneTime > (rule.seconds ?? 10)) {
        // Leaving the manila room is one-way back into the maze outside it.
        this.takeExit(rule, zk, this.entryPoint);
        return;
      }
    }

    // wall: push into a thin wall to noclip through it.
    const wall = this.findExit('wall');
    let pushing = false;
    if (wall && moving && forward > 0) {
      const hit = this.rayWall(this.player.x, this.player.z, this.player.dirX, this.player.dirZ, 0.55);
      if (hit && hit.box.thin) {
        pushing = true;
        this.pushTime += dt;
        if (this.pushTime > 0.6 && this.pushTime - dt <= 0.6) this.hud.message(t('msg.noclip'), 2);
        if (this.pushTime > (wall.push ?? 2.5)) {
          const b = hit.box;
          const key = `${Math.round(b.minX * 2)},${Math.round(b.minZ * 2)}`;
          this.takeExit(wall, key, here, '#fff');
        }
      }
    }
    if (!pushing) this.pushTime = Math.max(0, this.pushTime - dt * 2);
  }

  // ---------------------------------------------------------------------------
  // Death
  // ---------------------------------------------------------------------------

  private die(cause: DeathCause): void {
    if (this.deadTimer > 0 || this.transition) return;
    this.deadTimer = 3.5;
    this.run.deaths++;
    if (this.thirdPerson) this.setInspect(false);
    this.hud.showDeath(t('death.title'), t('death.' + cause));
    this.audio.humDip(3);
  }

  /** Fell out of the world in a level without a floor exit: back to the entry point. */
  private respawnAfterFall(): void {
    this.stats.damage(20);
    this.player.vy = 0;
    const s = this.entryPoint;
    this.player.x = s.x;
    this.player.y = s.y;
    this.player.z = s.z;
  }

  private respawn(): void {
    // Nothing is taken from you but the place (user design): you come round somewhere you have never been.
    // A lost boss fight too. Only the developer's test fights start over where they are.
    if (!this.inArena && !this.bossTest) {
      const forced = this.mode === 'escape' ? this.escape.overrideTarget(this.level.id, 'other') : null;
      this.stats.respawn(50);
      this.ents.clear();
      this.startTransition({
        levelId: forced ?? wakeLevel(this.worldSeed, this.run.deaths, this.journal.data.order),
        entry: entryHash(this.level.id, 'woke:' + this.run.deaths),
        color: '#000',
        woke: true,
      });
      // Straight to black (it is dark already), so that the pause menu is never under the death text.
      this.hud.fadeTo(1, 60, '#000');
      this.hud.hideDeath();
      this.freeMouse();
      return;
    }
    const s = this.entryPoint;
    this.player.x = s.x;
    this.player.y = s.y;
    this.player.z = s.z;
    this.player.vy = 0;
    this.player.yaw = s.yaw;
    this.stats.respawn();
    this.halluc.clear();
    this.ents.clear();
    this.director.reset(this.entityTable.length > 0);
    this.chunks.loadAllSync(s.x, s.z, 1, s.y);
    if (this.bossAlive) {
      // The fight starts over, with everything back in its place.
      this.hud.bossBar(null);
      this.bossT = 2.5;
      this.restockArena(Infinity, true);
      if (this.bossTest) this.bossTestReady();
    }
    this.hud.hideDeath();
    this.freeMouse();
  }

  private freeMouse(): void {
    // ESC on the death screen released the mouse (and the pause menu was skipped then): show it now.
    if (document.pointerLockElement !== this.renderer.domElement && !this.input.padConnected && !this.paused) this.pause();
  }

  // ---------------------------------------------------------------------------
  // Frame
  // ---------------------------------------------------------------------------

  private handleActions(active: boolean): void {
    const inp = this.input;
    if (inp.wasPressed('journal')) {
      if (this.journalOpen) this.journalScreen.hide(), this.vaultScreen.hide();
      else if (active) this.openJournal();
      return;
    }
    if (inp.wasPressed('pause') && this.input.padConnected && !this.input.locked) {
      // Gamepad Start: toggle pause without a mouse.
      if (this.paused && this.started && !this.settingsScreen.visible) this.start();
      else if (!this.paused && this.started) this.pause();
      return;
    }
    if (!active) return;
    SLOT_ACTIONS.forEach((a, i) => {
      if (inp.wasPressed(a)) this.inventory.select(i);
    });
    if (inp.wasPressed('prevSlot')) this.inventory.select(this.inventory.selected - 1);
    if (inp.wasPressed('nextSlot')) this.inventory.select(this.inventory.selected + 1);
    const near = inp.wasPressed('interact') && !!this.target;
    if (inp.wasPressed('ability1')) this.useAbility(0);
    // (On the same key as picking up: what is in front of you comes first.)
    if (near ? inp.wasPressedApart('ability2', 'interact') : inp.wasPressed('ability2')) this.useAbility(1);
    if (inp.wasPressed('interact') && this.target) {
      const tg = this.target;
      if (tg.type === 'item') this.pickUp(tg.item);
      else if (tg.type === 'prop') this.openProp(tg.prop);
      else this.useAnchor(tg.anchor);
    }
    if (inp.wasPressed('use')) this.useHeld();
    if (inp.wasPressed('drop')) this.dropHeld();
    if (inp.wasPressed('recall')) this.recall();
    if (inp.wasPressed('view')) this.setInspect(!this.thirdPerson);
  }

  private frame(): void {
    const now = performance.now();
    const s = this.settings;
    // Frame-rate cap (SPEC §10.2): skip display refreshes until the budget is used up.
    if (s.fpsLimit > 0 && now - this.lastFrameAt < 1000 / s.fpsLimit - 1) return;
    this.lastFrameAt = now;
    const realDt = Math.min(0.5, (now - this.last) / 1000);
    const dt = Math.min(0.05, realDt);
    this.last = now;
    this.time += dt;
    this.input.pollGamepad();
    const overlay = this.paused || this.settingsScreen.visible || this.journalOpen || this.waiting;
    const active =
      this.started && !overlay && (this.input.locked || this.input.padConnected) && this.deadTimer <= 0 && !this.transition && !this.lecture;
    // The world stands still while paused (ESC, settings, journal) and during an ending:
    // no entities, no health drain, no hazards (worldDt = 0 freezes timers and effects).
    const ending = isEndingLevel(this.level.id) || !!this.lecture || this.endingTimer >= 0;
    const worldDt = overlay ? 0 : dt;

    if (this.endingTimer >= 0 && this.started && !overlay && this.lecture) {
      // The lecture-hall ending: a fixed film, then the rewards.
      this.endingTimer += realDt;
      const T = LECTURE_T;
      const tt = this.endingTimer;
      // The audience talking among themselves: while you come in, a hush during the talk,
      // a stir as it ends, then the applause takes over.
      const talk = tt < T.walk ? 1 : tt < T.cut + 1.2 ? 1 - ((tt - T.walk) / (T.cut + 1.2 - T.walk)) * 0.8 : tt < T.slidesEnd - 1 ? 0.2 : tt < T.applause ? 0.2 + ((tt - T.slidesEnd + 1) / (T.applause - T.slidesEnd + 1)) * 0.6 : Math.max(0, 0.8 - (tt - T.applause) * 0.4);
      this.audio.crowdTalk(talk);
      const cap = this.lecture.captionKey(tt);
      if (cap !== this.lectureCaption) {
        this.lectureCaption = cap;
        this.hud.caption(cap ? t(cap) : null);
      }
      if (tt > T.walk - 0.2 && tt < T.cut) this.hud.fadeTo(1, 0.35, '#000');
      if (tt >= T.cut && tt - realDt < T.cut) this.hud.fadeTo(0, 0.6, '#000');
      if (tt >= T.applause && !this.lecture.applauded) {
        this.lecture.applauded = true;
        this.audio.applause(4.5);
      }
      if (tt >= T.fadeOut && tt - realDt < T.fadeOut) this.hud.fadeTo(1, 1.4, '#000');
      if (tt > T.end) {
        this.endingTimer = -1;
        this.audio.crowdStop();
        this.lectureCaption = null;
        this.hud.caption(null);
        this.finishRun();
      }
    } else if (this.lecture && overlay) this.audio.crowdTalk(0); // paused: hush
    if (this.endingTimer >= 0 && this.started && !overlay && !this.lecture) {
      this.endingTimer += realDt;
      if (this.endingTimer > 12 && !this.creditsShown) {
        this.creditsShown = true;
        this.hud.showCredits(t('credits.roll'));
      }
      if (this.endingTimer > 44) {
        this.endingTimer = -1;
        this.hud.hideCredits();
        this.hud.message(t('escape.end'), 4);
        this.finishRun();
      }
    }
    if (this.started && !overlay) {
      this.playTime += realDt;
      this.autosaveTimer += realDt;
      if (s.autosaveMinutes > 0 && this.autosaveTimer > s.autosaveMinutes * 60) this.saveNow(true);
    }

    if (this.deadTimer > 0 && !overlay) {
      this.deadTimer -= realDt;
      if (this.deadTimer <= 0) this.respawn();
    }
    if (this.transition && this.hud.fadeDone) this.finishTransition();

    this.handleActions(active);

    let running = false;
    if (!active) this.dashing = false;
    let moving = false;
    let forward = 0;
    if (active) {
      const k = 0.0022;
      const inv = s.invertY ? -1 : 1;
      const pinv = s.padInvertY ? -1 : 1;
      const pk = s.padSensitivity * 1.1 * dt;
      // While aiming, sensitivity scales with the zoom (so the same flick covers the same on-screen distance)
      // times the player's ADS multiplier.
      const zoom = this.camera.fov / s.fov;
      const adsK = 1 + (s.adsSensitivity * zoom - 1) * this.adsT;
      const lookDX = (this.input.mouseDX * k * s.sensitivityX + this.input.padLook.x * pk) * adsK;
      const lookDY = (this.input.mouseDY * k * s.sensitivityY * inv + this.input.padLook.y * pk * pinv) * adsK;
      if (this.thirdPerson) {
        // Looking at yourself: the mouse turns the camera around your body.
        this.orbitYaw -= lookDX;
        this.orbitPitch = Math.max(-0.5, Math.min(1.2, this.orbitPitch + lookDY));
      } else {
        this.player.look(lookDX, lookDY);
        this.arsenal.aimedDown(lookDY); // pulling down pays off magnum kick
      }
      this.lastLookDX = this.input.mouseDX;
      this.lastLookDY = this.input.mouseDY;
      forward = (this.input.isDown('forward') ? 1 : 0) - (this.input.isDown('back') ? 1 : 0) - this.input.padMove.y;
      let r = (this.input.isDown('right') ? 1 : 0) - (this.input.isDown('left') ? 1 : 0) + this.input.padMove.x;
      forward = Math.max(-1, Math.min(1, forward));
      r = Math.max(-1, Math.min(1, r));
      moving = Math.abs(forward) > 0.05 || Math.abs(r) > 0.05;
      // Moving (or jumping, crouching) while looking at yourself: back to first person.
      if (this.thirdPerson && (moving || this.input.isDown('jump') || this.input.isDown('crouch'))) this.setInspect(false);
      // Hold or toggle (SPEC §10.1)
      if (s.crouchToggle && this.input.wasPressed('crouch')) this.crouchLatched = !this.crouchLatched;
      // Forward twice, quickly (or the key for it): ready to charge until you let go.
      if (this.input.wasPressed('forward')) {
        if (this.time - this.tapT < 0.35) {
          this.dashing = true;
          this.stats.push(); // out of breath or not
        }
        this.tapT = this.time;
      }
      if (this.input.wasPressed('sprint')) {
        this.dashing = true;
        this.stats.push();
      }
      if (forward <= 0.05) this.dashing = false;
      const crouch = s.crouchToggle ? this.crouchLatched : this.input.isDown('crouch');
      // You run whenever you go forward and have the breath for it (not crouched, guarding or aiming).
      running = forward > 0.6 && this.stats.canRun && !crouch && !this.fighter.guarding && this.adsT < 0.5;
      this.ensureGround();
      this.updatePassives(dt);
      this.player.step(dt, { forward, strafe: r, sprint: running, crouch, jump: this.input.wasPressed('jump'), hold: this.input.isDown('jump') }, this.world);
      // Hard landings hurt (water breaks the fall).
      const inWater = this.player.landingSpeed < -4 && this.zoneAt(this.player.x, this.player.z, 'water');
      if (inWater) {
        this.audio.drink();
        this.player.landingSpeed = 0;
      }
      this.blastT += dt;
      if (this.blastAirborne && this.player.landingSpeed < -4) this.player.landingSpeed = -4.01; // rocket jump: no fall damage
      if (this.blastAirborne && this.player.grounded && this.blastT > 0.25) this.blastAirborne = false;
      if (this.player.landingSpeed < -11) {
        this.stats.damage((-this.player.landingSpeed - 11) * 6 * (this.profile.data.worn.includes('softfall') ? PASSIVE.softfall : 1));
        this.audio.footstep(1.8, this.level.footstep);
        this.hud.message(t('msg.hardLanding'), 1.5);
      } else if (this.player.landingSpeed < -4) this.audio.footstep(1.2, this.level.footstep);
      this.player.landingSpeed = 0;
    }

    if (this.started && this.labGod) this.stats.health = 100;
    if (!overlay) this.updateLab(dt);
    if (this.started && !overlay && this.deadTimer <= 0 && !this.transition) this.updateExits(realDt, moving, forward);
    if (this.level.id === SAFE_LEVEL) this.stats.health = Math.max(5, this.stats.health); // nobody dies here
    if (this.started && !overlay && !ending && this.deadTimer <= 0 && !this.transition) {
      const cause = this.stats.update(dt, {
        running: running && this.player.speed > 1,
        drainMul: this.level.drainMul * (this.profile.data.worn.includes('calm') ? PASSIVE.calm : 1),
        difficulty: s.difficulty,
      });
      if (cause) this.die(cause);
      this.updateDrifters(realDt);
      this.updateEntities(dt);
      if (this.townLife) this.updateTown(dt);
    }

    // Level 0 slowly rearranges itself behind you (SPEC §3.4): chunks generated
    // after every ~350m of walking use a new epoch.
    if (this.level.id === '0') this.ctx.epoch = s.nonEuclidean ? Math.floor(this.player.distanceWalked / 350) : 0;
    this.chunks.update(this.player.x, this.player.z, this.player.dirX, this.player.dirZ, this.player.y);
    if (this.origin.update(this.player.x, this.player.z)) {
      for (const c of this.chunks.chunks.values()) this.placeChunk(c.handle.group);
    }
    for (const a of this.anchors[this.level.id] ?? []) {
      if (!a.mesh) continue;
      a.mesh.position.set(this.origin.toRenderX(a.x), a.y, this.origin.toRenderZ(a.z));
      const glow = a.mesh.children[3] as THREE.Mesh;
      (glow.material as THREE.MeshBasicMaterial).opacity = 0.45 + Math.sin(this.time * 2) * 0.12;
    }

    // No fighting while looking at yourself.
    this.updateWeapons(worldDt, active && !isEndingLevel(this.level.id) && !this.thirdPerson);

    // Interaction prompt
    this.target = active ? this.findTarget() : null;
    const tg = this.target;
    this.hud.setPrompt(
      !tg
        ? null
        : tg.type === 'item'
          ? t('prompt.pickup', { name: itemOf(tg.item.id).name })
          : tg.type === 'anchor'
            ? t('prompt.return')
            : this.townPrompt(tg.prop)
              ?? (tg.prop.kind === 'surveyor'
              ? t('prompt.talk')
              : tg.prop.kind === 'base-door'
                ? t('prompt.baseDoor')
                : tg.prop.kind === 'base-exit'
                  ? t('prompt.baseExit')
                  : tg.prop.kind === 'glass-door'
              ? t('prompt.glass')
              : tg.prop.kind === 'locked-door'
                ? t('prompt.locked')
                : t('prompt.door')),
    );

    // Footsteps every half bob cycle.
    const stepIdx = Math.floor(this.player.bobPhase / Math.PI);
    if (stepIdx !== this.lastStep) {
      this.lastStep = stepIdx;
      if (this.player.speed > 0.5 && this.player.grounded)
        this.audio.footstep(this.player.speed > 4 ? 1.3 : this.player.speed < 2 ? 0.45 : 0.8, this.level.footstep);
    }

    // Flickering tubes: bounded rate and depth (photosensitivity, SPEC §9.3).
    // "Reduce flicker" lowers both the rate and the depth.
    const slot = Math.floor(this.time * (s.reduceFlicker ? 2.5 : 7));
    const fl = (Math.sin(slot * 12.9898) * 43758.5453) % 1;
    this.mats.lightFlicker.color.setHex(this.level.palette.lightColor).multiplyScalar(Math.abs(fl) > 0.3 ? 1 : s.reduceFlicker ? 0.8 : 0.4);
    // An entity is near: every tube stutters for a moment.
    if (this.flickerT > 0) {
      this.flickerT -= realDt;
      const on = Math.sin(this.time * (s.reduceFlicker ? 6 : 22)) > -0.2;
      this.mats.lightOn.color.setHex(this.level.palette.lightColor).multiplyScalar(on ? 1 : s.reduceFlicker ? 0.7 : 0.25);
    } else this.mats.lightOn.color.setHex(this.level.palette.lightColor);

    // Noclippable walls and floors breathe slowly so attentive players can spot them.
    const pulse = 1 + Math.sin(this.time * 2.1) * (s.reduceFlicker ? 0.04 : 0.07);
    this.mats.thinMats.forEach((m, i) => m.color.copy(this.mats.thinBase[i]).multiplyScalar(pulse));
    // A floor patch that is giving way sinks under the player.
    const sink = Math.min(0.5, this.sinkTime * 0.45);

    // Camera: low health sways the view; pushing a thin wall warps it.
    const shakeK = s.reduceShake ? 0.25 : 1;
    const sway = (this.stats.health < 20 ? (20 - this.stats.health) * 0.0015 : 0) * shakeK;
    const warp = Math.min(1, this.pushTime / 2.5);
    const bob = Math.sin(this.player.bobPhase) * 0.035 * s.headBob;
    // Smooth the view height over steps and slopes; follow jumps and falls exactly.
    const dyCam = this.player.y - this.camY;
    if (!this.player.grounded || Math.abs(dyCam) > 1.5) this.camY = this.player.y;
    else {
      this.camY += dyCam * (1 - Math.exp(-realDt * 12));
      // Never lag far behind (keeps the eye out of the floor on fast climbs).
      this.camY = Math.max(this.player.y - 0.7, Math.min(this.player.y + 0.7, this.camY));
    }
    this.camera.position.set(
      this.origin.toRenderX(this.player.x),
      this.camY + this.player.eye + bob - sink,
      this.origin.toRenderZ(this.player.z),
    );
    this.camera.rotation.set(
      this.player.pitch + Math.sin(this.time * 1.3) * sway,
      this.player.yaw + Math.sin(this.time * 0.9) * sway,
      Math.sin(this.time * 0.7) * sway + Math.sin(this.time * 9) * warp * 0.03 * shakeK,
    );
    this.updateThirdPerson(sink);
    const wid = this.heldWeapon();
    const wd = wid && weaponOf(wid);
    // (A telescope makes things exactly so many times as large.)
    const near = !wd ? 1 : wd.scope ? (Math.atan(Math.tan((s.fov * Math.PI) / 360) / wd.scope) * 360) / Math.PI / s.fov : wd.adsZoom;
    const zoomK = 1 + (near - 1) * this.adsT;
    const fov = s.fov * zoomK + warp * 18 * shakeK;
    if (Math.abs(this.camera.fov - fov) > 0.05) {
      this.camera.fov = fov;
      this.camera.updateProjectionMatrix();
    }
    // The lecture-hall ending moves (and zooms) the camera itself.
    if (this.lecture && this.endingTimer >= 0) this.lecture.update(this.endingTimer, this.camera);
    if (!this.transition && (warp > 0.001 || this.lastWarp > 0.001)) this.hud.fadeTo(warp * 0.45, 4, '#fff');
    this.lastWarp = warp;

    // Hallucinations grow as health drops (SPEC §17).
    if (this.started && !overlay && !ending && this.deadTimer <= 0 && !this.transition) {
      this.halluc.update(dt, {
        sanity: Math.min(100, this.stats.health + 15),
        rate: this.level.hallucination,
        x: this.player.x,
        y: this.player.y,
        z: this.player.z,
        yaw: this.player.yaw,
        rayWall: this.rayWall,
        toRender: (x, z) => [this.origin.toRenderX(x), this.origin.toRenderZ(z)],
      });
    }

    this.hud.update(realDt, this.stats);
    this.townLife?.update(overlay ? 0 : realDt, this.player, (x, z) => [this.origin.toRenderX(x), this.origin.toRenderZ(z)]);
    this.crowd?.update(overlay ? 0 : realDt, this.player, (x, z) => [this.origin.toRenderX(x), this.origin.toRenderZ(z)]);
    // Music in the safe town only: silent in the pause menu (but not while its volume is being set), softer over the vault or journal.
    const music = !this.started || this.level.id !== SAFE_LEVEL ? 0 : this.settingsScreen.visible ? 1 : this.paused ? 0 : this.journalOpen ? 0.5 : 1;
    this.audio.townMusic(music, realDt);
    this.audio.updateReality(realDt);
    if (this.level.sky) this.sky.update(this.camera, this.time);
    waterTime.value = this.time;
    this.post.render(this.renderer, this.scene, this.camera, this.time);

    if (this.debug) {
      const S = this.level.chunkSize;
      this.debug.update(dt, {
        level: `${this.level.id} (${this.level.subtitle ?? this.level.name}) ${this.level.kindLabel ?? ''}`,
        seed: this.worldSeed,
        pos: `${this.player.x.toFixed(1)}, ${this.player.y.toFixed(1)}, ${this.player.z.toFixed(1)}`,
        chunk: `${Math.floor(this.player.x / S)}, ${Math.floor(this.player.z / S)}`,
        chunks: `${this.chunks.chunks.size} / max ${this.chunks.maxChunks} (queue ${this.chunks.pending})`,
        walked: `${this.player.distanceWalked.toFixed(0)} m`,
        zone: (() => {
          const z = this.roomZoneAt(this.player.x, this.player.z);
          return z ? z.name ?? z.kind : '-';
        })(),
        y: `${this.player.y.toFixed(2)} ${this.player.grounded ? 'ground' : 'air'}`,
        history: this.history.slice(-6).join(' → '),
        draws: this.renderer.info.render.calls,
        geos: this.renderer.info.memory.geometries,
      });
    }
    this.input.endFrame();
  }
}
