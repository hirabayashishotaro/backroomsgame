/** Your state and your abilities (from the ESC menu): pick one of the two places, then what goes into it. */
import { abilityOf, BASE_ABILITIES, type AbilityId } from '../abilities/abilityDefs';
import { abilityIcon, passiveIcon } from '../abilities/abilityIcons';
import { PASSIVE_IDS, PASSIVES, type PassiveId } from '../abilities/passiveDefs';
import type { Profile } from '../systems/profile';
import { t } from './i18n';

const CSS = `
.sx { position: fixed; inset: 0; z-index: 46; display: none; align-items: center; justify-content: center; background: rgba(10,9,4,0.96); color: #e9dfae; }
.sx-panel { width: min(980px, calc(100vw - 24px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column; padding: 20px; box-sizing: border-box; }
.sx h2 { margin: 0 0 10px; font-weight: 300; letter-spacing: 0.14em; }
.sx h3 { margin: 16px 0 6px; font-size: 13px; font-weight: 400; opacity: 0.7; letter-spacing: 0.1em; }
.sx-top { display: grid; grid-template-columns: minmax(200px, 0.8fr) 1fr 1fr; gap: 12px; }
.sx-stat { font-size: 13px; line-height: 1.9; border: 1px solid rgba(255,240,180,0.12); padding: 8px 14px; background: rgba(30,27,12,0.5); }
.sx-stat div { display: flex; justify-content: space-between; gap: 12px; }
.sx-stat span { opacity: 0.65; }
.sx button { font: inherit; color: inherit; cursor: pointer; }
.sx-slot { display: flex; gap: 12px; align-items: center; text-align: left; background: rgba(30,27,12,0.5); border: 2px solid #4d4420; padding: 10px 14px; }
.sx-slot.on { border-color: #f3dc7a; background: #2e2912; }
.sx-slot small { display: block; font-size: 12px; opacity: 0.7; line-height: 1.6; }
.sx-list { overflow: auto; flex: 1; min-height: 120px; padding-right: 4px; }
.sx-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(270px, 1fr)); gap: 6px; }
.sx-ab { display: flex; gap: 10px; align-items: center; text-align: left; padding: 7px 10px; background: #1d1a0c; border: 1px solid #4d4420; }
.sx-ab:hover:not(:disabled), .sx-ab:focus-visible { background: #2e2912; border-color: #c8b35c; }
.sx-ab.on { border-color: #f3dc7a; }
.sx-ab:disabled { opacity: 0.4; cursor: default; }
.sx-ab b { font-weight: 400; font-size: 14px; }
.sx-ab small { display: block; font-size: 11px; opacity: 0.65; line-height: 1.5; margin-top: 1px; }
.sx-em { flex: none; width: 46px; height: 46px; border-radius: 50%; border: 2px solid; display: flex; align-items: center; justify-content: center; font-size: 20px; background: rgba(0,0,0,0.5); padding: 5px; box-sizing: border-box; }
.sx-tabs { display: flex; gap: 6px; margin: 0 0 10px; }
.sx-tabs button { padding: 7px 20px; background: #1d1a0c; border: 1px solid #4d4420; }
.sx-tabs button.on { background: #3a3315; border-color: #f3dc7a; }
.sx-foot { display: flex; gap: 8px; margin-top: 12px; }
.sx-foot button { padding: 9px 18px; background: #c8b35c; color: #1a1606; border: none; }
.sx-foot button.quiet { background: #1d1a0c; color: #e9dfae; border: 1px solid #4d4420; }
@media (max-width: 720px) { .sx-top { grid-template-columns: 1fr 1fr; } .sx-stat { grid-column: 1 / 3; } }
`;

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export interface StatusInfo {
  /** Label and value of each line. */
  lines: Array<[string, string]>;
  /** The keys of the two places. */
  keys: [string, string];
  /** Everything you may choose. */
  owned: AbilityId[];
  passives: PassiveId[];
}

export class StatusScreen {
  private root = document.createElement('div');
  private panel = document.createElement('div');
  private slot: 0 | 1 = 0;
  private tab: 'ability' | 'passive' = 'ability';
  private onClose: () => void = () => {};
  /** What was at the ready when this was opened (trying things out and putting them back costs nothing). */
  private before: Array<AbilityId | null> = [];

  constructor(parent: HTMLElement, private profile: Profile, private info: () => StatusInfo, private onSwap: (before: Array<AbilityId | null>, now: Array<AbilityId | null>) => void) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root.className = 'sx';
    this.panel.className = 'sx-panel';
    this.root.appendChild(this.panel);
    parent.appendChild(this.root);
  }

  get visible(): boolean {
    return this.root.style.display === 'flex';
  }
  show(onClose: () => void): void {
    this.onClose = onClose;
    this.before = [...this.profile.data.equip];
    this.slot = this.profile.data.equip[0] && !this.profile.data.equip[1] ? 1 : 0;
    this.root.style.display = 'flex';
    this.render();
  }
  hide(): void {
    if (!this.visible) return;
    this.root.style.display = 'none';
    this.onSwap(this.before, this.profile.data.equip);
    this.onClose();
  }

  private el(tag: string, cls: string, text = ''): HTMLElement {
    const e = document.createElement(tag);
    e.className = cls;
    e.textContent = text;
    return e;
  }

  private emblem(id: AbilityId | null): HTMLElement {
    const a = id && abilityOf(id);
    const e = this.el('div', 'sx-em', a || id === null ? '' : '?');
    if (a) e.innerHTML = abilityIcon(id!);
    e.style.borderColor = e.style.color = a ? hex(a.color) : '#5a5030';
    return e;
  }

  private render(): void {
    const { lines, keys, owned, passives } = this.info();
    const wearing = this.tab === 'passive';
    const equip = this.profile.data.equip;
    const scroll = this.panel.querySelector('.sx-list')?.scrollTop ?? 0;
    this.panel.innerHTML = '';
    this.panel.appendChild(this.el('h2', '', t('status.title')));
    const tabs = this.el('div', 'sx-tabs');
    for (const id of ['ability', 'passive'] as const) {
      const b = this.el('button', this.tab === id ? 'on' : '', t('status.tab.' + id)) as HTMLButtonElement;
      b.onclick = () => {
        this.tab = id;
        this.slot = 0;
        this.panel.querySelector('.sx-list')?.scrollTo(0, 0);
        this.render();
      };
      tabs.appendChild(b);
    }
    this.panel.appendChild(tabs);
    const top = this.el('div', 'sx-top');
    const stat = this.el('div', 'sx-stat');
    for (const [k, v] of lines) {
      const row = document.createElement('div');
      row.append(this.el('span', '', k), this.el('b', '', v));
      stat.appendChild(row);
    }
    top.appendChild(stat);
    if (wearing) return this.renderPassives(top, passives);
    for (const i of [0, 1] as const) {
      const a = equip[i] && abilityOf(equip[i]!);
      const b = this.el('button', 'sx-slot' + (this.slot === i ? ' on' : '')) as HTMLButtonElement;
      const tx = document.createElement('div');
      tx.append(this.el('small', '', t('status.slot', { n: i + 1, key: keys[i] })), this.el('div', '', a ? a.name : t('status.empty')), this.el('small', '', a ? `${a.desc}(${t('status.cd', { n: a.cd })})` : ''));
      b.append(this.emblem(equip[i]), tx);
      b.onclick = () => {
        this.slot = i;
        this.render();
      };
      top.appendChild(b);
    }
    this.panel.append(top, this.el('h3', '', t('status.pick', { n: this.slot + 1 })), this.el('small', '', t('status.swap')));

    const list = this.el('div', 'sx-list');
    const section = (title: string, ids: AbilityId[]) => {
      if (!ids.length) return;
      list.appendChild(this.el('h3', '', title));
      const grid = this.el('div', 'sx-grid');
      for (const id of ids) {
        const have = owned.includes(id);
        const a = abilityOf(id)!;
        const b = this.el('button', 'sx-ab' + (equip.includes(id) ? ' on' : '')) as HTMLButtonElement;
        b.disabled = !have;
        const tx = document.createElement('div');
        const at = equip.indexOf(id);
        tx.append(this.el('b', '', have ? a.name + (at >= 0 ? `  [${at + 1}]` : '') : '？？？'), this.el('small', '', have ? `${a.desc}(${t('status.cd', { n: a.cd })})` : t(id === 'dashcut' ? 'status.from.town' : 'status.from.' + a.from)));
        b.append(have ? this.emblem(id) : this.emblem(null), tx);
        b.onclick = () => {
          this.profile.ready(this.slot, id);
          this.render();
        };
        grid.appendChild(b);
      }
      list.appendChild(grid);
    };
    section(t('status.sect.entity'), BASE_ABILITIES.filter((id) => abilityOf(id)!.from === 'entity'));
    section(t('status.sect.scroll'), BASE_ABILITIES.filter((id) => abilityOf(id)!.from === 'scroll'));
    const bosses = owned.filter((id) => id.startsWith('boss:'));
    section(t('status.sect.boss', { n: bosses.length }), bosses);
    if (!bosses.length) list.append(this.el('h3', '', t('status.sect.boss', { n: 0 })), this.el('small', '', t('status.from.boss')));
    this.panel.appendChild(list);
    list.scrollTop = scroll;
    this.foot(t('status.clear', { n: this.slot + 1 }), () => this.profile.ready(this.slot, null));
  }

  private foot(off: string, take: () => void): void {
    const foot = this.el('div', 'sx-foot');
    const close = this.el('button', '', t('settings.close')) as HTMLButtonElement;
    close.onclick = () => this.hide();
    const clear = this.el('button', 'quiet', off) as HTMLButtonElement;
    clear.onclick = () => {
      take();
      this.render();
    };
    foot.append(close, clear);
    this.panel.appendChild(foot);
  }

  /** Passives: two places as well, always at work, changed at will. */
  private renderPassives(top: HTMLElement, owned: PassiveId[]): void {
    const { worn } = this.profile.data;
    const badge = (id: PassiveId | null, known = true) => {
      const e = this.el('div', 'sx-em', known ? '' : '?');
      if (id && known) e.innerHTML = passiveIcon(id);
      e.style.borderRadius = '10px';
      e.style.borderColor = e.style.color = id && known ? hex(PASSIVES[id].color) : '#5a5030';
      return e;
    };
    for (const i of [0, 1] as const) {
      const a = worn[i] && PASSIVES[worn[i]!];
      const b = this.el('button', 'sx-slot' + (this.slot === i ? ' on' : '')) as HTMLButtonElement;
      const tx = document.createElement('div');
      tx.append(this.el('small', '', t('status.wear', { n: i + 1 })), this.el('div', '', a ? a.name : t('status.empty')), this.el('small', '', a ? a.desc : ''));
      b.append(badge(worn[i]), tx);
      b.onclick = () => {
        this.slot = i;
        this.render();
      };
      top.appendChild(b);
    }
    this.panel.append(top, this.el('h3', '', t('status.pickPassive', { n: this.slot + 1 })), this.el('small', '', t('status.passiveNote')));
    const list = this.el('div', 'sx-list');
    list.style.marginTop = '12px';
    const grid = this.el('div', 'sx-grid');
    for (const id of PASSIVE_IDS) {
      const have = owned.includes(id);
      const at = worn.indexOf(id);
      const b = this.el('button', 'sx-ab' + (at >= 0 ? ' on' : '')) as HTMLButtonElement;
      b.disabled = !have;
      const tx = document.createElement('div');
      tx.append(this.el('b', '', have ? PASSIVES[id].name + (at >= 0 ? `  [${at + 1}]` : '') : '？？？'), this.el('small', '', have ? PASSIVES[id].desc : t('status.from.mid')));
      b.append(badge(id, have), tx);
      b.onclick = () => {
        this.profile.wear(this.slot, id);
        this.render();
      };
      grid.appendChild(b);
    }
    list.appendChild(grid);
    this.panel.appendChild(list);
    this.foot(t('status.clearPassive', { n: this.slot + 1 }), () => this.profile.wear(this.slot, null));
  }
}
