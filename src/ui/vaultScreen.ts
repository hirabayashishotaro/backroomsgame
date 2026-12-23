/** The weapon vault in your room: what you carry on the left, what is kept on the right; a click moves a weapon across. */
import { itemIcon } from '../proc-tex/icons';
import { isWeapon, itemOf, type ItemId } from '../items/itemDefs';
import type { Inventory } from '../player/inventory';
import { VAULT_SIZE, type Profile } from '../systems/profile';
import { t } from './i18n';

const CSS = `
.vt { position: fixed; inset: 0; z-index: 44; display: none; align-items: center; justify-content: center; background: rgba(12,16,12,0.9); color: #e9e2c4; }
.vt-panel { width: min(960px, calc(100vw - 24px)); max-height: calc(100vh - 24px); display: flex; flex-direction: column; padding: 20px; box-sizing: border-box; }
.vt h2 { margin: 0 0 4px; font-weight: 300; letter-spacing: 0.14em; }
.vt-note { font-size: 13px; opacity: 0.75; margin-bottom: 12px; }
.vt-cols { display: grid; grid-template-columns: 1fr 1.6fr; gap: 18px; overflow: auto; }
.vt h3 { margin: 0 0 8px; font-size: 14px; font-weight: 400; opacity: 0.8; }
.vt-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(112px, 1fr)); gap: 8px; }
.vt-it { background: rgba(30,40,30,0.7); border: 1px solid #4a5a44; color: inherit; font: inherit; cursor: pointer; padding: 6px; text-align: center; }
.vt-it:hover, .vt-it:focus-visible { border-color: #c8d08c; background: #33442f; }
.vt-it img { width: 72px; height: 72px; display: block; margin: 0 auto; object-fit: contain; }
.vt-it span { font-size: 12px; line-height: 1.35; display: block; margin-top: 3px; }
.vt-empty { font-size: 13px; opacity: 0.55; padding: 12px 0; }
.vt-close { margin-top: 14px; align-self: flex-start; padding: 9px 18px; background: #a8b86c; color: #14180c; border: none; cursor: pointer; }
@media (max-width: 640px) { .vt-cols { grid-template-columns: 1fr; } }
`;

export class VaultScreen {
  private root = document.createElement('div');
  private cols = document.createElement('div');
  private note = document.createElement('div');
  private onClose: () => void = () => {};

  constructor(parent: HTMLElement, private inv: Inventory, private profile: Profile, private moved: (id: ItemId, taken: boolean) => void) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    this.root.className = 'vt';
    const panel = document.createElement('div');
    panel.className = 'vt-panel';
    const h = document.createElement('h2');
    h.textContent = t('vault.title');
    this.note.className = 'vt-note';
    this.cols.className = 'vt-cols';
    const close = document.createElement('button');
    close.className = 'vt-close';
    close.textContent = t('settings.close');
    close.onclick = () => this.hide();
    panel.append(h, this.note, this.cols, close);
    this.root.appendChild(panel);
    parent.appendChild(this.root);
    window.addEventListener('keydown', (e) => {
      if (this.visible && (e.code === 'Escape' || (e.code === 'KeyE' && !e.repeat))) this.hide();
    });
  }

  get visible(): boolean {
    return this.root.style.display === 'flex';
  }

  show(onClose: () => void): void {
    this.onClose = onClose;
    this.root.style.display = 'flex';
    this.render(t('vault.note'));
  }

  hide(): void {
    if (!this.visible) return;
    this.root.style.display = 'none';
    this.onClose();
  }

  private render(note: string): void {
    this.note.textContent = note;
    this.cols.innerHTML = '';
    const col = (title: string, ids: ItemId[], empty: string, click: (id: ItemId) => string) => {
      const c = document.createElement('div');
      const h = document.createElement('h3');
      h.textContent = title;
      const g = document.createElement('div');
      g.className = 'vt-grid';
      for (const id of ids) {
        const b = document.createElement('button');
        b.className = 'vt-it';
        b.title = itemOf(id).desc;
        const img = document.createElement('img');
        img.src = itemIcon(id, 104);
        img.alt = '';
        const s = document.createElement('span');
        s.textContent = itemOf(id).name;
        b.append(img, s);
        b.onclick = () => this.render(click(id));
        g.appendChild(b);
      }
      c.append(h, g);
      if (!ids.length) {
        const e = document.createElement('div');
        e.className = 'vt-empty';
        e.textContent = empty;
        c.appendChild(e);
      }
      this.cols.appendChild(c);
    };
    const { inv, profile } = this;
    col(t('vault.carried'), inv.slots.filter((s): s is ItemId => isWeapon(s)), t('vault.noneCarried'), (id) => {
      if (profile.data.vault.includes(id)) return t('vault.dup');
      if (!profile.keep(id)) return t('vault.full');
      inv.take(inv.slots.indexOf(id));
      this.moved(id, false);
      return t('vault.stored', { name: itemOf(id).name });
    });
    col(t('vault.kept', { n: profile.data.vault.length, max: VAULT_SIZE }), [...profile.data.vault], t('vault.noneKept'), (id) => {
      if (inv.has(id)) return t('msg.haveIt', { name: itemOf(id).name });
      if (inv.full) return t('msg.full');
      profile.release(id);
      inv.add(id);
      this.moved(id, true);
      return t('vault.taken', { name: itemOf(id).name });
    });
  }
}
