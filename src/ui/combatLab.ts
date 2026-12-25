/**
 * Developer mode 2 (combat lab): pick entities and weapons from the pause
 * menu and fight them in a closed test hall. Also shows a live readout of
 * every entity's state while in the hall.
 */
import { ALL_ENTITIES, ENTITIES, type EntityKind } from '../entities/entityDefs';
import { BOSSES, BOSS_IDS, bossDef, isRandomBoss, type BossId } from '../entities/bossDefs';
import { MID_IDS, MIDS, type MidId } from '../entities/midDefs';
import { ARENA_THEMES, type ArenaTheme } from '../levels/hand/bossArena';
import { relicMoves } from '../weapons/relicDefs';
import type { RelicId } from '../weapons/weaponDefs';
import { t } from './i18n';

export interface LabOptions {
  god: boolean;
  aiStopped: boolean;
  /** Spawn distance in front of the player (m). */
  distance: number;
  /** Keep this many entities alive forever (0 = off). */
  endless: number;
  /** Which kind the endless mode spawns (null = random). */
  endlessKind: EntityKind | null;
  /** Boss fights: which one, where (null = any), its health at the start (0..1), only one technique (null = all). */
  boss: BossId;
  bossTheme: ArenaTheme | null;
  bossHealth: number;
  bossMove: string | null;
  bossGod: boolean;
  /** It comes back a few seconds after it falls. */
  bossAgain: boolean;
}

export interface LabCallbacks {
  inArena: () => boolean;
  /** In one of the developer's boss fights. */
  inBossTest: () => boolean;
  startBoss: () => void;
  enterArena: () => void;
  spawn: (kind: EntityKind) => void;
  spawnMid: (id: MidId) => void;
  clearEntities: () => void;
  refillWeapons: () => void;
  /** Eight new random weapons; one boss's keepsake. */
  randomGuns: () => void;
  give: (id: RelicId) => void;
  /** Choose the two abilities (every one of them). */
  abilities: () => void;
  resume: () => void;
  optionsChanged: (o: LabOptions) => void;
}

export interface LabEntityInfo {
  kind: EntityKind;
  /** A random entity's own name. */
  name?: string;
  /** What it is doing, when that is not one of the common modes. */
  mode: string;
  hp: number;
  maxHp: number;
  dist: number;
  alpha: number;
}

const CSS = `
.lab { position: fixed; inset: 0; z-index: 45; display: none; align-items: center; justify-content: center;
  background: rgba(8,7,3,0.97); color: #e9dfae; }
.lab-panel { width: min(760px, calc(100vw - 32px)); max-height: calc(100vh - 40px); overflow: auto; padding: 24px; }
.lab h2 { margin: 0 0 4px; font-weight: 400; letter-spacing: 0.12em; }
.lab h3 { margin: 18px 0 8px; font-size: 14px; opacity: 0.7; font-weight: 400; letter-spacing: 0.1em; }
.lab-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 6px; }
.lab-btn { text-align: left; padding: 8px 10px; background: #1d1a0c; color: #e9dfae; border: 1px solid #4d4420; cursor: pointer; font: inherit; }
.lab-btn:hover { background: #2e2912; border-color: #c8b35c; }
.lab-btn.on { border-color: #c8b35c; background: #3a3315; }
.lab-btn small { display: block; opacity: 0.6; font-size: 11px; margin-top: 2px; line-height: 1.5; }
.lab-row { display: flex; flex-wrap: wrap; gap: 6px; }
.lab-note { font-size: 12px; opacity: 0.6; line-height: 1.6; }
.lab-info { position: fixed; top: 12px; right: 12px; z-index: 30; display: none; pointer-events: none;
  font: 12px/1.6 monospace; color: #f2e9bf; background: rgba(0,0,0,0.55); padding: 8px 10px; white-space: pre; }
`;

const MODE_LABEL: Record<string, string> = {
  idle: '待機',
  dash: 'ダッシュ斬り',
  stalk: '忍び寄り',
  chase: '追跡',
  frozen: '静止',
  fade: '消えかけ',
  flee: '退散',
  stagger: 'ひるみ',
  fuse: '膨張中!',
  attack: '攻撃態勢',
};

export class CombatLab {
  readonly options: LabOptions = { god: true, aiStopped: false, distance: 20, endless: 3, endlessKind: null, boss: 'saint', bossTheme: null, bossHealth: 1, bossMove: null, bossGod: false, bossAgain: true };
  private root: HTMLDivElement;
  private panel: HTMLDivElement;
  private info: HTMLDivElement;

  constructor(parent: HTMLElement, private cb: LabCallbacks) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root = document.createElement('div');
    this.root.className = 'lab';
    this.panel = document.createElement('div');
    this.panel.className = 'lab-panel';
    this.root.appendChild(this.panel);
    parent.appendChild(this.root);
    this.info = document.createElement('div');
    this.info.className = 'lab-info';
    parent.appendChild(this.info);
  }

  private btn(parent: HTMLElement, label: string, sub: string, onClick: () => void, on = false): HTMLButtonElement {
    const b = document.createElement('button');
    b.className = 'lab-btn' + (on ? ' on' : '');
    b.textContent = label;
    if (sub) {
      const sm = document.createElement('small');
      sm.textContent = sub;
      b.appendChild(sm);
    }
    b.onclick = onClick;
    parent.appendChild(b);
    return b;
  }

  private heading(text: string): void {
    const h3 = document.createElement('h3');
    h3.textContent = text;
    this.panel.appendChild(h3);
  }

  private render(): void {
    const p = this.panel;
    p.innerHTML = '';
    const h = document.createElement('h2');
    h.textContent = t('lab.title');
    const note = document.createElement('div');
    note.className = 'lab-note';
    note.textContent = t('lab.help');
    p.append(h, note);
    const ab = document.createElement('div');
    ab.className = 'lab-row';
    ab.style.marginTop = '10px';
    this.btn(ab, t('lab.abilities'), t('lab.abilitiesSub'), () => this.cb.abilities());
    p.appendChild(ab);

    const inArena = this.cb.inArena();
    {
      this.heading(t('lab.start'));
      const row = document.createElement('div');
      row.className = 'lab-row';
      // Enter, or re-enter with a clean slate (current settings, fresh enemies, full weapons).
      this.btn(row, inArena ? t('lab.reenter') : t('lab.enter'), inArena ? t('lab.reenterSub') : t('lab.enterSub'), () => {
        this.hide();
        this.cb.enterArena();
      });
      if (inArena)
        this.btn(row, t('lab.resume'), t('lab.resumeSub'), () => {
          this.hide();
          this.cb.resume();
        });
      p.appendChild(row);
    }

    this.renderBoss();

    this.heading(t('lab.endless'));
    const erow = document.createElement('div');
    erow.className = 'lab-row';
    for (const n of [0, 1, 3, 5]) {
      this.btn(erow, n === 0 ? 'OFF' : t('lab.endlessN', { n }), '', () => {
        this.options.endless = n;
        this.changed();
      }, this.options.endless === n);
    }
    p.appendChild(erow);
    const krow = document.createElement('div');
    krow.className = 'lab-row';
    krow.style.marginTop = '6px';
    this.btn(krow, t('lab.random'), '', () => {
      this.options.endlessKind = null;
      this.changed();
    }, this.options.endlessKind === null);
    for (const kind of [...ALL_ENTITIES, 'chimera'] as EntityKind[])
      this.btn(krow, ENTITIES[kind].name, '', () => {
        this.options.endlessKind = kind;
        this.changed();
      }, this.options.endlessKind === kind);
    p.appendChild(krow);

    this.heading(t('lab.spawn'));
    const grid = document.createElement('div');
    grid.className = 'lab-grid';
    for (const kind of [...ALL_ENTITIES, 'chimera'] as EntityKind[]) {
      this.btn(grid, ENTITIES[kind].name, ENTITIES[kind].hint, () => {
        this.hide();
        if (!this.cb.inArena()) this.cb.enterArena();
        this.cb.spawn(kind);
        this.cb.resume();
      });
    }
    p.appendChild(grid);

    this.heading(t('lab.mid'));
    const mids = document.createElement('div');
    mids.className = 'lab-grid';
    for (const id of MID_IDS)
      this.btn(mids, MIDS[id].name, MIDS[id].hint, () => {
        this.hide();
        if (!this.cb.inArena()) this.cb.enterArena();
        // (On its own, not in the crowd.)
        this.options.endless = 0;
        this.changed();
        this.cb.clearEntities();
        this.cb.spawnMid(id);
        this.cb.resume();
      });
    p.appendChild(mids);

    this.heading(t('lab.distance'));
    const drow = document.createElement('div');
    drow.className = 'lab-row';
    for (const d of [6, 12, 20, 35]) {
      this.btn(drow, `${d} m`, '', () => {
        this.options.distance = d;
        this.changed();
      }, this.options.distance === d);
    }
    p.appendChild(drow);

    this.heading(t('lab.tools'));
    const trow = document.createElement('div');
    trow.className = 'lab-grid';
    this.btn(trow, t('lab.refill'), t('lab.refillSub'), () => {
      this.hide();
      if (!this.cb.inArena()) this.cb.enterArena();
      this.cb.refillWeapons();
      this.cb.resume();
    });
    this.btn(trow, t('lab.guns'), t('lab.gunsSub'), () => {
      this.hide();
      if (!this.cb.inArena() && !this.cb.inBossTest()) this.cb.enterArena();
      this.cb.randomGuns();
      this.cb.resume();
    });
    this.btn(trow, t('lab.clear'), '', () => {
      this.cb.clearEntities();
      this.render();
    });
    const toggle = (key: 'god' | 'aiStopped', label: string, sub: string) =>
      this.btn(trow, `${label}: ${this.options[key] ? 'ON' : 'OFF'}`, sub, () => {
        this.options[key] = !this.options[key];
        this.changed();
      }, this.options[key]);
    toggle('god', t('lab.god'), t('lab.godSub'));
    toggle('aiStopped', t('lab.stop'), t('lab.stopSub'));
    p.appendChild(trow);

    const close = document.createElement('div');
    close.className = 'lab-row';
    close.style.marginTop = '18px';
    this.btn(close, t('lab.close'), '', () => this.hide());
    if (inArena || this.cb.inBossTest())
      this.btn(close, t('lab.resume'), '', () => {
        this.hide();
        this.cb.resume();
      });
    p.appendChild(close);
  }

  /** Boss fights: pick one and start; the choices below also change a fight under way. */
  private renderBoss(): void {
    const o = this.options;
    const row = (label: string): HTMLDivElement => {
      const wrap = document.createElement('div');
      wrap.className = 'lab-row';
      wrap.style.cssText = 'margin-top:8px;align-items:center';
      const s = document.createElement('span');
      s.className = 'lab-note';
      s.style.minWidth = '92px';
      s.textContent = label;
      wrap.appendChild(s);
      this.panel.appendChild(wrap);
      return wrap;
    };
    const start = () => {
      this.hide();
      this.cb.startBoss();
    };
    this.heading(t('lab.boss'));
    const grid = document.createElement('div');
    grid.className = 'lab-grid';
    for (const id of BOSS_IDS)
      this.btn(grid, BOSSES[id].name, t('lab.bossSub', { hp: BOSSES[id].hp }), () => {
        if (o.boss !== id) o.bossMove = null;
        o.boss = id;
        this.changed();
      }, o.boss === id);
    // Another one every time it is pressed.
    const rnd = isRandomBoss(o.boss) ? bossDef(o.boss) : null;
    this.btn(grid, rnd ? rnd.name : t('lab.bossRandom'), rnd ? t('lab.bossRandomSub', { hp: rnd.hp }) : t('lab.bossRandomNew'), () => {
      o.boss = `rnd${1 + Math.floor(Math.random() * 999999)}`;
      o.bossMove = null;
      this.changed();
    }, !!rnd);
    this.panel.appendChild(grid);

    const go = document.createElement('div');
    go.className = 'lab-row';
    go.style.marginTop = '8px';
    this.panel.appendChild(go);
    this.btn(go, t('lab.bossGo', { name: bossDef(o.boss).name }), t('lab.bossGoSub'), start, true);
    if (this.cb.inBossTest())
      this.btn(go, t('lab.resume'), t('lab.bossResumeSub'), () => {
        this.hide();
        this.cb.resume();
      });

    const moves = row(t('lab.bossMove'));
    const pick = (parent: HTMLElement, label: string, on: boolean, set: () => void) =>
      this.btn(parent, label, '', () => {
        set();
        this.changed();
      }, on);
    pick(moves, t('lab.bossAll'), o.bossMove === null, () => (o.bossMove = null));
    for (const m of bossDef(o.boss).moves) pick(moves, m.name, o.bossMove === m.id, () => (o.bossMove = m.id));
    // What it leaves behind: take one in your hand right away.
    const relics = row(t('lab.relic'));
    for (const m of relicMoves(o.boss))
      this.btn(relics, m.name, '', () => {
        this.hide();
        if (!this.cb.inArena() && !this.cb.inBossTest()) this.cb.enterArena();
        this.cb.give(`relic:${o.boss}:${m.id}`);
        this.cb.resume();
      });
    const hp = row(t('lab.bossHealth'));
    // (Just past each point where this boss changes.)
    const at = bossDef(o.boss).pace?.at ?? [0.65, 0.35];
    for (const [k, n] of [[1, 1], [at[0] - 0.05, 2], [at[1] - 0.05, 3]]) pick(hp, t('lab.bossPhase', { p: Math.round(k * 100), n }), o.bossHealth === k, () => (o.bossHealth = k));
    const where = row(t('lab.bossWhere'));
    pick(where, t('lab.random'), o.bossTheme === null, () => (o.bossTheme = null));
    for (const th of ARENA_THEMES) pick(where, t('lab.arena.' + th), o.bossTheme === th, () => (o.bossTheme = th));
    const opt = row(t('lab.bossOpt'));
    pick(opt, `${t('lab.god')}: ${o.bossGod ? 'ON' : 'OFF'}`, o.bossGod, () => (o.bossGod = !o.bossGod));
    pick(opt, `${t('lab.bossAgain')}: ${o.bossAgain ? 'ON' : 'OFF'}`, o.bossAgain, () => (o.bossAgain = !o.bossAgain));
  }

  private changed(): void {
    this.cb.optionsChanged(this.options);
    const y = this.panel.scrollTop;
    this.render();
    this.panel.scrollTop = y;
  }

  get visible(): boolean {
    return this.root.style.display !== 'none' && this.root.style.display !== '';
  }

  show(): void {
    this.render();
    this.root.style.display = 'flex';
  }

  hide(): void {
    this.root.style.display = 'none';
  }

  /** Live readout (call every frame; pass null outside the arena). */
  updateInfo(list: LabEntityInfo[] | null, boss = false): void {
    if (!list) {
      if (this.info.style.display !== 'none') this.info.style.display = 'none';
      return;
    }
    this.info.style.display = 'block';
    this.info.style.top = boss ? '72px' : '12px'; // below the boss's health bar
    const lines = [t(boss ? 'lab.bossInfo' : 'lab.infoHead')];
    if (!list.length) lines.push(t('lab.none'));
    for (const e of list) {
      const name = (e.name ?? ENTITIES[e.kind].name).padEnd(9, '　').slice(0, e.name && e.name.length > 9 ? 16 : 9);
      lines.push(`${name} ${(MODE_LABEL[e.mode] ?? e.mode).padEnd(5, '　')} HP ${String(Math.max(0, Math.round(e.hp))).padStart(3)}/${e.maxHp}  ${e.dist.toFixed(1).padStart(5)}m  ${Math.round(e.alpha * 100)}%`);
    }
    const opts = [
      !boss && this.options.endless > 0 ? t('lab.endlessN', { n: this.options.endless }) + '(' + (this.options.endlessKind ? ENTITIES[this.options.endlessKind].name : t('lab.random')) + ')' : '',
      (boss ? this.options.bossGod : this.options.god) ? t('lab.god') : '', this.options.aiStopped ? t('lab.stop') : ''].filter(Boolean);
    if (opts.length) lines.push('[' + opts.join(' / ') + ']');
    const text = lines.join('\n');
    if (this.info.textContent !== text) this.info.textContent = text;
  }
}
