/** HUD (SPEC §17): health + dash bars, 4-slot item bar, level title card, prompts, fades. */
import { abilityIcon } from '../abilities/abilityIcons';
import type { AbilityId } from '../abilities/abilityDefs';
import { itemOf } from '../items/itemDefs';
import { SLOTS, type Inventory } from '../player/inventory';
import type { Stats } from '../player/stats';
import { itemIcon } from '../proc-tex/icons';
import { t } from './i18n';

const CSS = `
.hud { position: fixed; inset: 0; pointer-events: none; z-index: 20; color: #efe6bf; text-shadow: 0 1px 2px #000; }
.hud-bars { position: absolute; left: 20px; bottom: 20px; width: 240px; }
.hud-bar-row { margin: 6px 0; }
.hud-bar-row span { font-size: 12px; letter-spacing: 0.15em; opacity: 0.85; }
.hud-bar { height: 9px; margin-top: 3px; background: rgba(0,0,0,0.55); border: 1px solid rgba(255,255,255,0.18); }
.hud-bar > i { display: block; height: 100%; transition: width 0.15s linear; }
.hud-bar.tired { position: relative; }
.hud-bar.tired > i { opacity: 0.45; }
.hud-bar.tired::after { content: ''; position: absolute; left: 50%; top: -2px; bottom: -2px; width: 2px; background: #fff3b0; }
.hud-bar.low > i { animation: hudpulse 1s ease-in-out infinite; }
@keyframes hudpulse { 50% { opacity: 0.4; } }
.hud-slots { position: absolute; left: 50%; bottom: 18px; transform: translateX(-50%); display: flex; gap: 6px; }
.hud-slot { width: 62px; height: 62px; background: rgba(10,9,4,0.6); border: 2px solid rgba(255,240,180,0.15);
  border-radius: 6px; position: relative; display: flex; align-items: center; justify-content: center; }
.hud-slot.sel { border-color: #f3dc7a; box-shadow: 0 0 10px rgba(243,220,122,0.45); }
.hud-slot .k { position: absolute; left: 5px; top: 2px; font-size: 11px; opacity: 0.55; }
.hud-slot img { width: 52px; height: 52px; image-rendering: auto; }
.hud-held { position: absolute; left: 50%; bottom: 90px; transform: translateX(-50%); font-size: 14px; opacity: 0.9; }
.hud-msg { white-space: pre-line; position: absolute; left: 50%; top: 64%; transform: translateX(-50%); text-align: center; transition: opacity 0.5s;
  font-size: 15px; }
.hud-prompt { position: absolute; left: 50%; top: 55%; transform: translateX(-50%); font-size: 15px;
  background: rgba(0,0,0,0.45); padding: 4px 12px; border-radius: 4px; }
/* The telescope: black all around a disc, fine lines with a light edge, marks for the drop. */
.hud-scope { position: fixed; inset: 0; display: none; pointer-events: none; --r: 43vmin;
  background: radial-gradient(circle at center, rgba(0,0,0,0) 0, rgba(0,0,0,0) calc(var(--r) * 0.86), rgba(0,0,0,0.55) calc(var(--r) * 0.97), #000 var(--r)); }
.hud-scope i { position: absolute; background: #0a0a0a; box-shadow: 0 0 0 0.5px rgba(255,255,255,0.4); }
.hud-scope b { position: absolute; left: 50%; top: 50%; width: 4px; height: 4px; margin: -2px; border-radius: 50%; background: #ff3a2a; box-shadow: 0 0 4px #ff3a2a; }
.hud-scope span { position: absolute; left: calc(50% + 24vmin); top: calc(50% + 24vmin); color: #ffb8a0; font-size: 15px; letter-spacing: 0.08em; text-shadow: 0 0 3px #000, 0 0 2px #000; }
.hud-cross { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
.hud-cross i { position: absolute; background: var(--xc, #fff); box-shadow: 0 0 0 1px rgba(0,0,0,0.7), 0 0 3px rgba(0,0,0,0.8); }
.hud-cross .ring { background: none; border: 1.5px solid var(--xc, #fff); border-radius: 50%; box-shadow: 0 0 0 1px rgba(0,0,0,0.55), inset 0 0 0 1px rgba(0,0,0,0.55); }
.hud-cross .dot { width: 3px; height: 3px; left: -1.5px; top: -1.5px; border-radius: 50%; }
.hud-cool { position: absolute; left: 50%; top: 50%; width: 46px; height: 46px; margin: -23px 0 0 -23px; border-radius: 50%; display: none; pointer-events: none;
  -webkit-mask: radial-gradient(circle, transparent 17px, #000 18px, #000 21px, transparent 22px); mask: radial-gradient(circle, transparent 17px, #000 18px, #000 21px, transparent 22px); }
.hud-ab { position: absolute; right: 22px; bottom: 18px; display: flex; gap: 10px; }
.hud-ab > div { position: relative; width: 58px; height: 58px; border-radius: 50%; }
.hud-ab .ring { position: absolute; inset: 0; border-radius: 50%; -webkit-mask: radial-gradient(circle, transparent 25px, #000 26px); mask: radial-gradient(circle, transparent 25px, #000 26px); }
.hud-ab .g { position: absolute; inset: 5px; border-radius: 50%; background: rgba(10,9,4,0.65); display: flex; align-items: center; justify-content: center; font-size: 21px; padding: 6px; box-sizing: border-box; }
.hud-ab .g b { position: absolute; font-weight: 400; color: #fff; text-shadow: 0 0 4px #000; }
.hud-ab .key { position: absolute; left: 50%; top: -15px; transform: translateX(-50%); font-size: 11px; opacity: 0.75; white-space: nowrap; }
.hud-veil { position: absolute; inset: 0; pointer-events: none; opacity: 0; }
.hud-veil.ink { background:
  radial-gradient(ellipse 34% 40% at 46% 44%, #07050a 62%, rgba(7,5,10,0) 100%), radial-gradient(ellipse 30% 34% at 20% 24%, #0a070e 60%, rgba(10,7,14,0) 100%),
  radial-gradient(ellipse 30% 36% at 80% 30%, #08060c 58%, rgba(8,6,12,0) 100%), radial-gradient(ellipse 36% 30% at 70% 78%, #0a070e 60%, rgba(10,7,14,0) 100%),
  radial-gradient(ellipse 30% 30% at 24% 78%, #07050a 58%, rgba(7,5,10,0) 100%), rgba(8,6,12,0.72); }
.hud-veil.slow { background: radial-gradient(ellipse at center, rgba(236,206,120,0) 42%, rgba(196,152,60,0.5) 100%); }
.hud-boss { position: absolute; left: 50%; top: 26px; transform: translateX(-50%); width: min(620px, 60vw); display: none; text-align: center; }
.hud-boss span { font-size: 15px; letter-spacing: 0.4em; }
.hud-boss div { height: 7px; margin-top: 6px; background: rgba(0,0,0,0.6); border: 1px solid rgba(255,255,255,0.22); }
.hud-boss i { display: block; height: 100%; background: linear-gradient(90deg, #7a1420, #d8323c); transition: width 0.12s linear; }
.hud-hit { position: absolute; left: 50%; top: 50%; width: 0; height: 0; opacity: 0; transition: opacity 0.12s; }
.hud-hit i { position: absolute; width: 10px; height: 2px; background: #fff; box-shadow: 0 0 2px #000; }
.hud-ammo { position: absolute; right: 22px; bottom: 104px; text-align: right; font-variant-numeric: tabular-nums; }
.hud-ammo .n { font-size: 34px; font-weight: 300; letter-spacing: 0.04em; }
.hud-ammo .r { font-size: 16px; opacity: 0.7; }
.hud-ammo .w { font-size: 12px; opacity: 0.7; letter-spacing: 0.15em; }
.hud-scare { position: fixed; inset: 0; z-index: 27; pointer-events: none; opacity: 0; display: flex; align-items: center; justify-content: center; }
.hud-hint { position: absolute; right: 20px; bottom: 182px; text-align: right; opacity: 0.6; line-height: 1.8; font-size: 12px;
  white-space: pre-line; transition: opacity 2s; }
.hud-title { position: fixed; inset: 0; z-index: 25; pointer-events: none; display: flex; flex-direction: column;
  align-items: center; justify-content: center; opacity: 0; color: #f4ecd0; text-shadow: 0 0 24px rgba(0,0,0,0.9), 0 2px 4px #000; }
.hud-title .lv { font-size: clamp(48px, 9vw, 120px); letter-spacing: 0.18em; font-weight: 300; line-height: 1.1;
  font-family: "Segoe UI", "Yu Gothic UI", sans-serif; }
.hud-title .nm { margin-top: 10px; font-size: clamp(16px, 2.2vw, 26px); letter-spacing: 0.35em; opacity: 0.85; }
.hud-title .cls { margin-top: 8px; font-size: 13px; letter-spacing: 0.3em; opacity: 0.55; }
.hud-overlay { position: fixed; inset: 0; z-index: 30; display: none; align-items: center; justify-content: center;
  flex-direction: column; background: rgba(0,0,0,0.92); color: #efe6bf; font-size: 24px; letter-spacing: 0.15em; }
.hud-overlay small { margin-top: 12px; font-size: 13px; opacity: 0.6; letter-spacing: 0.05em; }
.hud-fade { position: fixed; inset: 0; z-index: 28; pointer-events: none; background: #000; opacity: 0; }
.hud-objective { position: absolute; left: 20px; top: 16px; font-size: 13px; opacity: 0.8; letter-spacing: 0.05em; }
.hud-credits { position: fixed; inset: 0; z-index: 35; display: none; overflow: hidden; pointer-events: none;
  background: linear-gradient(rgba(0,0,0,0.0), rgba(0,0,0,0.75) 30%, rgba(0,0,0,0.75) 70%, rgba(0,0,0,0)); color: #f4ecd0; }
.hud-credits div { position: absolute; left: 0; right: 0; top: 100%; text-align: center; line-height: 2.4; font-size: 17px;
  letter-spacing: 0.12em; white-space: pre-line; animation: credits-roll 26s linear forwards; }
@keyframes credits-roll { to { transform: translateY(-260%); } }
.hud-subs { position: fixed; left: 50%; bottom: 120px; transform: translateX(-50%); z-index: 21; pointer-events: none;
  font-size: 15px; background: rgba(0,0,0,0.55); padding: 3px 12px; border-radius: 3px; color: #f4ecd0; transition: opacity 0.4s; opacity: 0; }
.hud-click { position: fixed; inset: 0; z-index: 27; display: none; align-items: center; justify-content: center; pointer-events: none; background: rgba(0,0,0,0.35);
  color: #efe6bf; font-size: 20px; letter-spacing: 0.1em; text-shadow: 0 0 6px #000, 0 0 2px #000; }
.hud-caption { position: fixed; left: 50%; bottom: 9%; transform: translateX(-50%); z-index: 36; pointer-events: none; width: max-content; max-width: 86vw;
  text-align: center; font-size: 19px; line-height: 1.6; letter-spacing: 0.06em; color: #f4f0e4; text-shadow: 0 0 6px #000, 0 0 2px #000;
  transition: opacity 0.6s; opacity: 0; white-space: pre-line; }
.hud-vignette { position: fixed; inset: 0; pointer-events: none; z-index: 10;
  background: radial-gradient(ellipse at center, rgba(0,0,0,0) 55%, rgba(0,0,0,0.75) 100%); opacity: 0.45; }
.hud-hurt { position: fixed; inset: 0; pointer-events: none; z-index: 11;
  background: radial-gradient(ellipse at center, rgba(120,0,0,0) 50%, rgba(120,0,0,0.55) 100%); opacity: 0; }
`;

/** Mojibake: replace a fraction of characters with garbled ones and stack combining marks. */
const MOJI = '縺繧譁蟄怜喧縺代€ｱ鬮倥＠縺ｯ繝ｬ繝吶Ν蜷榊燕驕主悉竊鍋ｴ逍ｲ譛ｪ遏･□■◆¿ÿØ¤§¶';
const MARKS = ['\u0336', '\u0337', '\u0338', '\u0334', '\u0315', '\u0322', '\u0327', '\u0361', '\u0489'];
export function garble(s: string, amount: number): string {
  let out = '';
  for (const ch of s) {
    const r = Math.random();
    if (r < amount * 0.6) out += MOJI[Math.floor(Math.random() * MOJI.length)];
    else out += ch;
    if (Math.random() < amount * 0.5) out += MARKS[Math.floor(Math.random() * MARKS.length)];
  }
  return out;
}

export class Hud {
  readonly root: HTMLDivElement;
  private healthBar: HTMLElement;
  private dashBar: HTMLElement;
  private guardBar: HTMLElement;
  private slots: HTMLDivElement[] = [];
  private held: HTMLDivElement;
  private msg: HTMLDivElement;
  private prompt: HTMLDivElement;
  private hint: HTMLDivElement;
  private title: HTMLDivElement;
  private fade: HTMLDivElement;
  private hurt: HTMLDivElement;
  private deadOverlay: HTMLDivElement;
  private cross!: HTMLDivElement;
  private scope!: HTMLDivElement;
  private hit!: HTMLDivElement;
  private cool!: HTMLDivElement;
  private ammo!: HTMLDivElement;
  private hitT = 0;
  private scare!: HTMLDivElement;
  private scareT = 0;
  private subs: HTMLDivElement;
  private objective: HTMLDivElement;
  private credits: HTMLDivElement;
  private captionEl: HTMLDivElement;
  private subTimer = 0;
  private msgTimer = 0;
  private titleTime = -1;
  private lastInvKey = '';
  /** Current fade opacity target and speed (per second). */
  private fadeValue = 0;
  private fadeTarget = 0;
  private fadeSpeed = 2;
  private fadeColor = '#000';

  constructor(parent: HTMLElement, private inv: Inventory) {
    const style = document.createElement('style');
    style.textContent = CSS;
    document.head.appendChild(style);
    const vignette = this.div('hud-vignette');
    this.hurt = this.div('hud-hurt');
    this.root = this.div('hud');

    const bars = this.div('hud-bars');
    const mkBar = (label: string, color: string) => {
      const row = this.div('hud-bar-row');
      const l = document.createElement('span');
      l.textContent = label;
      const bar = this.div('hud-bar');
      const fill = document.createElement('i');
      fill.style.background = color;
      bar.appendChild(fill);
      row.append(l, bar);
      bars.appendChild(row);
      return bar;
    };
    this.healthBar = mkBar(t('stat.health'), 'linear-gradient(90deg,#b8323a,#e0565c)');
    this.dashBar = mkBar(t('stat.dash'), 'linear-gradient(90deg,#c9b23a,#f0dc6a)');
    this.guardBar = mkBar(t('stat.guard'), 'linear-gradient(90deg,#4a86b8,#9fd4f4)');
    this.setGuard(null, false);

    const slotRow = this.div('hud-slots');
    for (let i = 0; i < SLOTS; i++) {
      const s = this.div('hud-slot');
      slotRow.appendChild(s);
      this.slots.push(s);
    }
    this.held = this.div('hud-held');
    this.msg = this.div('hud-msg');
    this.prompt = this.div('hud-prompt');
    this.prompt.style.display = 'none';
    this.hint = this.div('hud-hint');
    this.hint.textContent = t('hud.hint');
    this.scope = this.div('hud-scope');
    const line = (x: string, y: string, w: string, h: string) => {
      const i = document.createElement('i');
      Object.assign(i.style, { left: `calc(50% + ${x})`, top: `calc(50% + ${y})`, width: w, height: h });
      this.scope.appendChild(i);
    };
    // Four arms, thick outside and thin near the middle, and small marks along them.
    for (const e of [-1, 1]) {
      line(e < 0 ? '-43vmin' : '22vmin', '-1.5px', '21vmin', '3px');
      line('-1.5px', e < 0 ? '-43vmin' : '22vmin', '3px', '21vmin');
      line(e < 0 ? '-22vmin' : '1.2vmin', '-0.5px', '20.8vmin', '1px');
      line('-0.5px', e < 0 ? '-22vmin' : '1.2vmin', '1px', '20.8vmin');
      for (let k = 1; k < 5; k++) {
        line(`${e * k * 4.4}vmin`, '-0.6vmin', '1px', '1.2vmin');
        line('-0.6vmin', `${e * k * 4.4}vmin`, '1.2vmin', '1px');
      }
    }
    this.scope.append(document.createElement('b'), document.createElement('span'));
    this.cross = this.div('hud-cross');
    for (let i = 0; i < 6; i++) this.cross.appendChild(document.createElement('i'));
    (this.cross.children[4] as HTMLElement).className = 'dot';
    (this.cross.children[5] as HTMLElement).className = 'ring';
    this.cool = this.div('hud-cool');
    this.hit = this.div('hud-hit');
    for (let i = 0; i < 4; i++) {
      const l = document.createElement('i');
      const a = 45 + i * 90;
      l.style.transform = `rotate(${a}deg) translateX(7px)`;
      l.style.transformOrigin = '0 50%';
      this.hit.appendChild(l);
    }
    this.ammo = this.div('hud-ammo');
    this.root.append(this.scope, bars, slotRow, this.held, this.msg, this.prompt, this.hint, this.cross, this.cool, this.hit, this.ammo);

    this.title = this.div('hud-title');
    this.fade = this.div('hud-fade');
    this.deadOverlay = this.div('hud-overlay');
    this.subs = this.div('hud-subs');
    this.objective = this.div('hud-objective');
    this.root.appendChild(this.objective);
    this.credits = this.div('hud-credits');
    this.captionEl = this.div('hud-caption');
    this.scare = this.div('hud-scare');
    parent.append(this.scare, vignette, this.hurt, this.root, this.title, this.fade, this.deadOverlay, this.subs, this.credits, this.captionEl);
    setTimeout(() => (this.hint.style.opacity = '0'), 45000);
  }

  private div(cls: string): HTMLDivElement {
    const d = document.createElement('div');
    d.className = cls;
    return d;
  }

  setVisible(v: boolean): void {
    this.root.style.display = v ? '' : 'none';
  }

  /** HUD size (SPEC §10.4). Scales the bars and item bar around their corners. */
  setScale(k: number): void {
    const bars = this.root.querySelector('.hud-bars') as HTMLElement;
    const slots = this.root.querySelector('.hud-slots') as HTMLElement;
    bars.style.transformOrigin = 'left bottom';
    bars.style.transform = `scale(${k})`;
    slots.style.transform = `translateX(-50%) scale(${k})`;
    slots.style.transformOrigin = 'center bottom';
    this.held.style.bottom = `${Math.round(26 + 66 * k)}px`;
  }

  private click: HTMLDivElement | null = null;
  /** The game waits for a key or a click to take the mouse back. */
  askClick(on: boolean): void {
    if (!on && !this.click) return;
    if (!this.click) {
      this.click = this.div('hud-click');
      this.click.textContent = t('hud.goOn');
      this.root.append(this.click);
    }
    this.click.style.display = on ? 'flex' : 'none';
  }

  /** Eye at a telescope that magnifies `mag` times (null: not). */
  setScope(mag: number | null): void {
    this.scope.style.display = mag ? 'block' : 'none';
    if (mag) this.scope.lastElementChild!.textContent = `×${mag}`;
  }

  /**
   * Reticle: four lines whose gap follows the current spread (pixels), an
   * optional centre dot. Hidden for melee or empty hands.
   */
  setCrosshair(gapPx: number, visible: boolean, size: number, color: string, dot: boolean, ads: number): void {
    this.cross.style.display = visible ? '' : 'none';
    if (!visible) return;
    this.cross.style.setProperty('--xc', { white: '#ffffff', green: '#5cff7a', yellow: '#ffe25c', cyan: '#5cf0ff', red: '#ff5c5c' }[color] ?? '#fff');
    // Aiming down sights: the reticle stays fully visible, gets a ring and a dot.
    const len = 7 * size * (1 - ads * 0.25);
    const th = Math.max(1.5, 2 * size);
    const g = gapPx + 3 * size;
    const lines = this.cross.children;
    const set = (el: Element, x: number, y: number, w: number, h: number, op = 1) =>
      Object.assign((el as HTMLElement).style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px`, opacity: String(op) });
    set(lines[0], -th / 2, -g - len, th, len);
    set(lines[1], -th / 2, g, th, len);
    set(lines[2], -g - len, -th / 2, len, th);
    set(lines[3], g, -th / 2, len, th);
    const dotOn = dot || ads > 0.3;
    const ds = 3 + ads * 1.5 * size;
    (lines[4] as HTMLElement).style.display = dotOn ? '' : 'none';
    if (dotOn) set(lines[4], -ds / 2, -ds / 2, ds, ds);
    const ring = lines[5] as HTMLElement;
    ring.style.display = ads > 0.05 ? '' : 'none';
    if (ads > 0.05) {
      const rr = g + len + 4 * size;
      set(ring, -rr, -rr, rr * 2, rr * 2, Math.min(1, ads * 1.4));
      ring.style.boxSizing = 'border-box';
    }
  }

  /**
   * Cooldown ring around the reticle (the staff): `ready` 0..1 fills clockwise;
   * at 1 it glows faintly to show it can be used. null hides it.
   */
  setCooldown(ready: number | null, rgb = '216,168,255'): void {
    if (ready === null) {
      if (this.cool.style.display !== 'none') this.cool.style.display = 'none';
      return;
    }
    this.cool.style.display = 'block';
    const deg = Math.round(Math.min(1, Math.max(0, ready)) * 360);
    const full = deg >= 360;
    this.cool.style.background = full
      ? `rgba(${rgb},0.55)`
      : `conic-gradient(rgba(${rgb},0.75) ${deg}deg, rgba(255,255,255,0.16) ${deg}deg)`;
  }

  private abil: HTMLElement[] = [];
  /** The two abilities: emblem, key, and the ring that fills until each is ready (`lit`: at work now). */
  setAbilities(list: Array<{ id: AbilityId; color: string; key: string; left: number; cd: number; lit: boolean } | null>): void {
    if (!this.abil.length) {
      const row = this.div('hud-ab');
      for (let i = 0; i < 2; i++) {
        const d = document.createElement('div');
        d.append(this.div('ring'), this.div('g'), this.div('key'));
        row.appendChild(d);
        this.abil.push(d);
      }
      this.root.appendChild(row);
    }
    list.forEach((a, i) => {
      const [ring, g, key] = [...this.abil[i].children] as HTMLElement[];
      this.abil[i].style.display = a ? '' : 'none';
      if (!a) return;
      const deg = Math.round((1 - a.left / a.cd) * 360);
      ring.style.background = a.left <= 0 ? a.color : `conic-gradient(${a.color} ${deg}deg, rgba(255,255,255,0.18) ${deg}deg)`;
      this.abil[i].style.filter = a.lit ? `drop-shadow(0 0 9px ${a.color}) brightness(1.4)` : '';
      // The drawing stays, dimmed, under the seconds left.
      if (g.dataset.id !== a.id) {
        g.dataset.id = a.id;
        g.innerHTML = abilityIcon(a.id) + '<b></b>';
      }
      const b = g.lastElementChild as HTMLElement;
      const txt = a.left > 0 ? String(Math.ceil(a.left)) : '';
      if (b.textContent !== txt) b.textContent = txt;
      g.style.color = a.color;
      (g.firstElementChild as HTMLElement).style.opacity = a.left > 0 ? '0.28' : '1';
      if (key.textContent !== a.key) key.textContent = a.key;
    });
  }

  private veils: Partial<Record<'ink' | 'slow', HTMLElement>> = {};
  /** Ink over your eyes, or time running thick about you (0..1). */
  veil(kind: 'ink' | 'slow', k: number): void {
    let d = this.veils[kind];
    if (!d) {
      if (k <= 0) return;
      d = this.veils[kind] = document.createElement('div');
      d.className = 'hud-veil ' + kind;
      this.root.prepend(d);
    }
    d.style.opacity = Math.max(0, Math.min(1, k)).toFixed(2);
  }

  private boss: HTMLElement | null = null;
  /** The boss's name and health along the top (null hides it). */
  bossBar(name: string | null, k = 1): void {
    if (name === null) {
      if (this.boss) this.boss.style.display = 'none';
      return;
    }
    if (!this.boss) {
      this.boss = document.createElement('div');
      this.boss.className = 'hud-boss';
      this.boss.append(document.createElement('span'), document.createElement('div'));
      this.boss.children[1].appendChild(document.createElement('i'));
      this.root.appendChild(this.boss);
    }
    this.boss.style.display = 'block';
    this.boss.children[0].textContent = name;
    (this.boss.children[1].firstChild as HTMLElement).style.width = Math.max(0, Math.min(1, k)) * 100 + '%';
  }

  /** Hit marker: white = body, red = head, larger = kill. */
  hitMarker(head: boolean, kill: boolean): void {
    this.hitT = kill ? 0.45 : 0.22;
    this.hit.style.opacity = '1';
    for (const l of [...this.hit.children]) (l as HTMLElement).style.background = head || kill ? '#ff3a3a' : '#ffffff';
    this.hit.style.transform = `scale(${kill ? 1.6 : 1})`;
  }

  /** Ammo: loaded / size of the magazine and weapon name (null hides). */
  setAmmo(name: string | null, loaded: string, full: string, reloading: boolean): void {
    this.ammo.style.display = name ? '' : 'none';
    if (!name) return;
    this.ammo.innerHTML = '';
    const w = document.createElement('div');
    w.className = 'w';
    w.textContent = reloading ? t('msg.reload') : name;
    const n = document.createElement('span');
    n.className = 'n';
    n.textContent = loaded;
    const r = document.createElement('span');
    r.className = 'r';
    r.textContent = full ? ' / ' + full : '';
    this.ammo.append(w, n, r);
  }

  /** Jump scare overlay: a face rushing at the screen, then a red fade. */
  /** Brief red edge flash when hit by a bullet or spell. */
  hurtFlash(): void {
    this.scareT = 0.2;
    this.scare.style.background = 'radial-gradient(ellipse at center, rgba(150,0,0,0) 40%, rgba(150,0,0,0.55) 100%)';
    this.scare.innerHTML = '';
  }

  /** Caught by an entity: a red flash (no face - user request), stronger with the setting. */
  jumpscare(strength: 'off' | 'mild' | 'full', _color: string): void {
    this.scare.innerHTML = '';
    this.scareT = strength === 'full' ? 0.7 : strength === 'mild' ? 0.5 : 0.35;
    this.scare.style.background = strength === 'full' ? 'rgba(90,0,0,0.85)' : strength === 'mild' ? 'rgba(120,0,0,0.6)' : 'rgba(120,0,0,0.5)';
  }


  /** Escape-mode objective line (empty string hides it). */
  setObjective(text: string): void {
    this.objective.textContent = text;
  }

  /** Scrolling staff roll for the ending (SPEC §12). */
  showCredits(text: string): void {
    this.credits.innerHTML = '';
    const d = document.createElement('div');
    d.textContent = text;
    this.credits.appendChild(d);
    this.credits.style.display = 'block';
    this.rootDisplay = this.root.style.display;
    this.root.style.display = 'none';
  }

  hideCredits(): void {
    if (this.credits.style.display === 'none') return;
    this.credits.style.display = 'none';
    this.root.style.display = this.rootDisplay;
  }
  private rootDisplay = '';

  /** A film caption (the lecture ending's lines): above the fades; null hides it. */
  caption(text: string | null): void {
    if (text) this.captionEl.textContent = text;
    this.captionEl.style.opacity = text ? '1' : '0';
  }

  /** Subtitle for sounds (SPEC §11 字幕). */
  subtitle(text: string, seconds = 3): void {
    this.subs.textContent = text;
    this.subs.style.opacity = '1';
    this.subTimer = seconds;
  }

  message(text: string, seconds = 2.5): void {
    this.msg.textContent = text;
    this.msg.style.opacity = '1';
    this.msgTimer = seconds;
  }

  setPrompt(text: string | null): void {
    if (text) {
      this.prompt.textContent = text;
      this.prompt.style.display = '';
    } else this.prompt.style.display = 'none';
  }

  /** Big level title that fades in, holds, then slowly fades out. Bug levels garble it. */
  showTitle(level: string, name: string, threat: number, glitch = false): void {
    this.title.innerHTML = '';
    const a = this.div('lv');
    const b = this.div('nm');
    const c = this.div('cls');
    this.title.append(a, b, c);
    this.titleTime = 0;
    this.glitchText = glitch ? [level, name, t('title.threat', { n: threat })] : null;
    a.textContent = glitch ? garble(level, 0.5) : level;
    b.textContent = glitch ? garble(name, 0.6) : name;
    c.textContent = glitch ? garble(t('title.threat', { n: threat }), 0.8) : t('title.threat', { n: threat });
  }
  private glitchText: string[] | null = null;
  private glitchTick = 0;

  /** Large banner using the title-card style (journal milestones etc.). */
  showBanner(big: string, sub: string): void {
    this.title.innerHTML = '';
    const a = this.div('lv');
    a.style.fontSize = 'clamp(30px, 5vw, 64px)';
    a.textContent = big;
    const b = this.div('nm');
    b.textContent = sub;
    this.title.append(a, b);
    this.titleTime = 0;
  }

  /** Fade the screen to `opacity` (0..1) at `speed` per second. */
  fadeTo(opacity: number, speed = 2, color = '#000'): void {
    this.fadeTarget = opacity;
    this.fadeSpeed = speed;
    if (color !== this.fadeColor) {
      this.fadeColor = color;
      this.fade.style.background = color;
    }
  }

  get fadeDone(): boolean {
    return Math.abs(this.fadeValue - this.fadeTarget) < 0.01;
  }

  /** The guard's gauge (null: nothing in hand to guard with). */
  setGuard(v: number | null, up: boolean): void {
    const row = this.guardBar.parentElement!;
    row.style.display = v === null ? 'none' : '';
    if (v === null) return;
    (this.guardBar.firstChild as HTMLElement).style.width = v.toFixed(1) + '%';
    this.guardBar.style.borderColor = up ? '#ffe8a0' : '';
    this.guardBar.classList.toggle('low', v < 15);
  }

  /** Too little in the dash gauge for that. */
  dashShort(): void {
    this.dashBar.animate?.([{ boxShadow: '0 0 0 2px #ff6a50' }, { boxShadow: '0 0 0 2px transparent' }], { duration: 450 });
  }

  update(dt: number, stats: Stats): void {
    (this.healthBar.firstChild as HTMLElement).style.width = stats.health.toFixed(1) + '%';
    (this.dashBar.firstChild as HTMLElement).style.width = stats.stamina.toFixed(1) + '%';
    // Out of breath: dim, with a mark where running comes back.
    this.dashBar.classList.toggle('tired', !stats.canRun);
    this.healthBar.classList.toggle('low', stats.health < 25);

    const key = this.inv.slots.join(',');
    if (key !== this.lastInvKey) {
      this.lastInvKey = key;
      this.slots.forEach((el, i) => {
        el.innerHTML = '';
        const k = document.createElement('span');
        k.className = 'k';
        k.textContent = String(i + 1);
        el.appendChild(k);
        const id = this.inv.slots[i];
        if (id) {
          const img = document.createElement('img');
          img.src = itemIcon(id, 104);
          img.alt = itemOf(id).name;
          el.appendChild(img);
        }
      });
    }
    this.slots.forEach((el, i) => el.classList.toggle('sel', i === this.inv.selected));
    const h = this.inv.held;
    this.held.textContent = h ? itemOf(h).name : '';

    if (this.hitT > 0) {
      this.hitT -= dt;
      if (this.hitT <= 0) this.hit.style.opacity = '0';
    }
    if (this.scareT > 0) {
      this.scareT -= dt;
      this.scare.style.opacity = String(Math.max(0, Math.min(1, this.scareT * 3)));
      const img = this.scare.firstChild as HTMLElement | null;
      if (img) img.style.transform = `scale(${1 + (1 - this.scareT) * 0.4}) translate(${(Math.random() - 0.5) * 12}px, ${(Math.random() - 0.5) * 12}px)`;
    }
    if (this.subTimer > 0) {
      this.subTimer -= dt;
      if (this.subTimer <= 0) this.subs.style.opacity = '0';
    }
    if (this.msgTimer > 0) {
      this.msgTimer -= dt;
      if (this.msgTimer <= 0) this.msg.style.opacity = '0';
    }

    // Garbled titles keep re-garbling while they are visible.
    if (this.glitchText && this.titleTime >= 0) {
      this.glitchTick += dt;
      if (this.glitchTick > 0.12) {
        this.glitchTick = 0;
        const els = this.title.children;
        this.glitchText.forEach((txt, i) => ((els[i] as HTMLElement).textContent = garble(txt, 0.35 + Math.random() * 0.5)));
        this.title.style.filter = Math.random() < 0.3 ? `hue-rotate(${Math.floor(Math.random() * 360)}deg)` : '';
        this.title.style.translate = `${(Math.random() - 0.5) * 12}px ${(Math.random() - 0.5) * 6}px`;
      }
    } else if (this.title.style.filter) {
      this.title.style.filter = '';
      this.title.style.translate = '';
    }
    // Title card: 0.8s fade in, 2.2s hold, 3s fade out.
    if (this.titleTime >= 0) {
      this.titleTime += dt;
      const tt = this.titleTime;
      const o = tt < 0.8 ? tt / 0.8 : tt < 3 ? 1 : Math.max(0, 1 - (tt - 3) / 3);
      this.title.style.opacity = o.toFixed(3);
      this.title.style.transform = `scale(${1 + tt * 0.012})`;
      if (tt > 6.2) this.titleTime = -1;
    }

    // Screen fade
    if (this.fadeValue !== this.fadeTarget) {
      const step = this.fadeSpeed * dt;
      this.fadeValue =
        this.fadeValue < this.fadeTarget ? Math.min(this.fadeTarget, this.fadeValue + step) : Math.max(this.fadeTarget, this.fadeValue - step);
      this.fade.style.opacity = this.fadeValue.toFixed(3);
    }

    this.hurt.style.opacity = stats.health < 30 ? String((1 - stats.health / 30) * 0.8) : '0';
  }

  showDeath(text: string, sub: string): void {
    this.deadOverlay.innerHTML = '';
    const a = document.createElement('div');
    a.textContent = text;
    const b = document.createElement('small');
    b.textContent = sub;
    this.deadOverlay.append(a, b);
    this.deadOverlay.style.display = 'flex';
  }

  hideDeath(): void {
    this.deadOverlay.style.display = 'none';
  }
}
