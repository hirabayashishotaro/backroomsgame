/** Entities (SPEC §7). Behaviour is original; Wiki descriptions are not copied. */
export type EntityKind = 'smiler' | 'hound' | 'duller' | 'faceling' | 'skinstealer' | 'bloater' | 'giant' | 'gunman' | 'witch' | 'bomber' | 'peeker' | 'spider' | 'namahage' | 'fanman' | 'chimera' | 'bug' | 'boss' | 'mid' | 'bot';

export interface EntityDef {
  kind: EntityKind;
  name: string;
  hp: number;
  /** Damage on contact. */
  damage: number;
  walk: number;
  run: number;
  /** Seconds the entity lives before fading away if nothing happens. */
  life: number;
  /** Hint shown in the journal / when first seen (self-written). */
  hint: string;
  /** Prefers dark places. */
  dark?: boolean;
  /** Needs open sky or a very high ceiling. */
  tall?: boolean;
}

/** Entity health multiplier (user request: entities were too weak). */
export const HP_SCALE = 5;

export const ENTITIES: Record<EntityKind, EntityDef> = {
  smiler: {
    kind: 'smiler',
    name: 'スマイラー',
    hp: 90 * HP_SCALE,
    damage: 30,
    walk: 1.2,
    run: 6.6,
    life: 80,
    dark: true,
    hint: '暗がりに浮かぶ笑顔。目を逸らさずに後ずさると消えていく。背を向けて走ると追ってくる。',
  },
  hound: {
    kind: 'hound',
    name: 'ハウンド',
    hp: 70 * HP_SCALE,
    damage: 20,
    walk: 2.2,
    run: 7.0,
    life: 90,
    hint: '四つ足の影。走る足音を聞きつけて追ってくる。しゃがんで静かに歩けば見失う。撃たれると怯む。',
  },
  duller: {
    kind: 'duller',
    name: 'ダラー',
    hp: 120 * HP_SCALE,
    damage: 25,
    walk: 2.0,
    run: 2.6,
    life: 100,
    hint: '動かない灰色の人影。見つめ続けていると、少しずつこちらへ近づいてくる。',
  },
  faceling: {
    kind: 'faceling',
    name: 'フェイスリング',
    hp: 100 * HP_SCALE,
    damage: 25,
    walk: 3.6,
    run: 4.4,
    life: 100,
    hint: '顔のない人影。見ている間は動かない。目を離すと距離を詰めてくる。',
  },
  skinstealer: {
    kind: 'skinstealer',
    name: 'スキンスティーラー',
    hp: 150 * HP_SCALE,
    damage: 35,
    walk: 1.6,
    run: 7.4,
    life: 90,
    hint: '「助けて」と言いながら近づく人。足音がしない。近づかれる前に見分けること。',
  },
  bloater: {
    kind: 'bloater',
    name: 'フクレ',
    hp: 40 * HP_SCALE,
    damage: 180, // three times the original burst (user request)
    walk: 2.4,
    run: 3.4,
    life: 90,
    hint: '膨れた袋のような人影。音もなく寄ってきて、すぐそばで膨らみ、破裂する。シューという音がしたら離れること。',
  },
  giant: {
    kind: 'giant',
    name: 'ダイダラ',
    hp: 600 * HP_SCALE,
    damage: 40,
    walk: 1.5,
    run: 3.2,
    life: 160,
    tall: true,
    hint: '見上げるほど大きな人影。歩みは遅いが、足元に近づくと踏みつけてくる。離れていると大岩を投げてくる。地面に赤い輪が出たら、そこから出ること。',
  },
  gunman: {
    kind: 'gunman',
    name: 'ガンマン',
    hp: 110 * HP_SCALE,
    damage: 12,
    walk: 3.0,
    run: 4.8,
    life: 120,
    hint: 'つば広帽の人影。距離を保って横に動きながら、マグナムを6連射してくる。弾は見て避けられる。撃ち尽くした後の装填が狙い目。',
  },
  witch: {
    kind: 'witch',
    name: 'ウィッチャー',
    hp: 90 * HP_SCALE,
    damage: 35,
    walk: 2.6,
    run: 3.8,
    life: 120,
    hint: '杖を持つ黒衣の人影。遠くから、足元に光る輪を描き、そこへ雷を落とす。輪が見えたらすぐ外へ出ること。近づきすぎると、杖を掲げて周りに突風を放ち、吹き飛ばしてくる。',
  },
  bomber: {
    kind: 'bomber',
    name: 'ボマー',
    hp: 100 * HP_SCALE,
    damage: 30,
    walk: 2.8,
    run: 4.2,
    life: 120,
    hint: '背中に袋を背負った人影。山なりに爆弾を投げてくる。爆弾は落ちてから少しして爆発し、周りのものを吹き飛ばす。赤い点滅から離れること。',
  },
  peeker: {
    kind: 'peeker',
    name: 'ピーカー',
    hp: 80 * HP_SCALE,
    damage: 50,
    walk: 2.2,
    run: 4.0,
    life: 140,
    hint: '頭が狙撃銃になっている人影。遠くの物陰から顔を出し、赤い光をこちらに向ける。光が止まった直後に撃ってくる。止まった瞬間に横へ動くこと。',
  },
  spider: {
    kind: 'spider',
    name: 'スパイダー',
    hp: 15 * HP_SCALE,
    damage: 15,
    walk: 5.5,
    run: 10.5,
    life: 90,
    hint: '人より大きな蜘蛛。床を這う乾いた音とともに、ありえない速さで右へ左へ跳ねながら迫る。体はもろい。',
  },
  namahage: {
    kind: 'namahage',
    name: 'なまはげ',
    hp: 160 * HP_SCALE,
    damage: 30,
    walk: 2.4,
    run: 4.6,
    life: 130,
    hint: '赤い鬼の面に藁の蓑、大きな刃物を持った人影。足を踏み鳴らして迫り、間合いに入ると刃を振り上げる。振り上げたら下がること。',
  },
  fanman: {
    kind: 'fanman',
    name: 'ファンマン',
    hp: 90 * HP_SCALE,
    damage: 10,
    walk: 2.6,
    run: 4.0,
    life: 120,
    hint: '頭が扇風機になっている人影。羽根の唸りとともに、ゆっくり飛ぶ風の玉を撃ってくる。当たると大きく吹き飛ばされる。崖の近くでは特に危ない。',
  },
  chimera: {
    // Random entities: every instance carries its own genome (chimera.ts); these are fallbacks.
    kind: 'chimera',
    name: 'ランダムエンティティ',
    hp: 80 * HP_SCALE,
    damage: 20,
    walk: 2,
    run: 5,
    life: 130,
    hint: 'どこにも記録のない、その場限りの存在。姿も技も、出会うたびに違う。',
  },
  bug: {
    kind: 'bug',
    name: 'バグ',
    hp: 60 * HP_SCALE,
    damage: 0,
    walk: 2.2,
    run: 4.6,
    life: 100000,
    hint: '黒と紫の格子模様の人型。テクスチャが読み込めなかったような姿で、ときどき跳ぶように位置がずれる。襲ってはこない。世界のほつれそのもの。',
  },
  bot: {
    // A practice target on the safe town's shooting range: no enemy, no record.
    kind: 'bot',
    name: '訓練用BOT',
    hp: 60 * HP_SCALE,
    damage: 0,
    walk: 0,
    run: 0,
    life: 1e9,
    hint: '',
  },
  boss: {
    // Boss-class entities live only in the boss arenas; each has its own body, health and techniques (bossDefs.ts).
    kind: 'boss',
    name: 'ボス',
    hp: 1000 * HP_SCALE,
    damage: 35,
    walk: 2,
    run: 4,
    life: Infinity,
    hint: '閉ざされた円の真ん中で待っている、大きな影。',
  },
  mid: {
    // Mid-bosses turn up where a level opens out; each has its own body, health and motions (midDefs.ts).
    kind: 'mid',
    name: '中ボス',
    hp: 600 * HP_SCALE,
    damage: 25,
    walk: 3,
    run: 6,
    life: Infinity,
    hint: '広い場所に、ときどき現れる強い影。',
  },
};

/** Every ordinary kind (the escape condition counts these; the Bug, random entities and bosses are separate). */
export const ALL_ENTITIES: EntityKind[] = ['smiler', 'hound', 'duller', 'faceling', 'skinstealer', 'bloater', 'giant', 'gunman', 'witch', 'bomber', 'peeker', 'spider', 'namahage', 'fanman'];
