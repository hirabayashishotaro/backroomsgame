/** Canvas-drawn item icons and labels (no image files). */
import type { ItemId } from '../items/itemDefs';
import { relicInfo } from '../weapons/relicDefs';
import { weaponGenome, type Part } from '../weapons/weaponGenome';
import { isGun, isRelic } from '../weapons/weaponIndex';

const iconCache = new Map<string, string>();

/** Draws the almond water bottle label (used by the icon and the 3D model). */
export function drawAlmondLabel(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number): void {
  // Cream label with a darker band
  ctx.fillStyle = '#f4ecd2';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#c99a4f';
  ctx.fillRect(x, y + h * 0.62, w, h * 0.16);
  // Almond (a brown teardrop) with a small leaf
  const cx = x + w * 0.5;
  const cy = y + h * 0.36;
  const r = Math.min(w, h) * 0.2;
  ctx.fillStyle = '#9a5f2c';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 1.25);
  ctx.bezierCurveTo(cx + r * 1.05, cy - r * 0.4, cx + r * 0.85, cy + r * 0.95, cx, cy + r);
  ctx.bezierCurveTo(cx - r * 0.85, cy + r * 0.95, cx - r * 1.05, cy - r * 0.4, cx, cy - r * 1.25);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,230,190,0.6)';
  ctx.lineWidth = Math.max(1, r * 0.12);
  ctx.beginPath();
  ctx.moveTo(cx, cy - r * 0.9);
  ctx.quadraticCurveTo(cx - r * 0.2, cy, cx, cy + r * 0.7);
  ctx.stroke();
  ctx.fillStyle = '#5f8f3a';
  ctx.beginPath();
  ctx.ellipse(cx + r * 0.75, cy - r * 1.05, r * 0.45, r * 0.2, -0.6, 0, Math.PI * 2);
  ctx.fill();
  // Unreadable "text" lines
  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.fillRect(x + w * 0.2, y + h * 0.66, w * 0.6, Math.max(1, h * 0.04));
  ctx.fillStyle = 'rgba(90,60,30,0.6)';
  ctx.fillRect(x + w * 0.25, y + h * 0.85, w * 0.5, Math.max(1, h * 0.035));
}

function almondWaterIcon(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d')!;
  const s = size / 64;
  ctx.scale(s, s);
  // PET bottle silhouette (centre x=32): cap, neck ring, shoulders, body, petaloid base.
  const body = new Path2D();
  body.moveTo(26, 13);
  body.lineTo(38, 13);
  body.bezierCurveTo(38, 18, 45, 20, 45, 27); // shoulder
  body.lineTo(45, 54);
  body.quadraticCurveTo(45, 59, 40, 59);
  body.lineTo(24, 59);
  body.quadraticCurveTo(19, 59, 19, 54);
  body.lineTo(19, 27);
  body.bezierCurveTo(19, 20, 26, 18, 26, 13);
  body.closePath();
  // Soft shadow
  ctx.save();
  ctx.shadowColor = 'rgba(0,0,0,0.6)';
  ctx.shadowBlur = 4;
  ctx.shadowOffsetY = 1.5;
  ctx.fillStyle = 'rgba(190,220,235,0.35)';
  ctx.fill(body);
  ctx.restore();
  // Water inside (slightly yellowish, filled to the shoulder)
  ctx.save();
  ctx.clip(body);
  const water = ctx.createLinearGradient(19, 0, 45, 0);
  water.addColorStop(0, 'rgba(225,235,215,0.55)');
  water.addColorStop(0.5, 'rgba(250,250,235,0.35)');
  water.addColorStop(1, 'rgba(200,215,200,0.6)');
  ctx.fillStyle = water;
  ctx.fillRect(0, 24, 64, 40);
  // Ribs on the body
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 0.8;
  for (const y of [28, 51, 54]) {
    ctx.beginPath();
    ctx.moveTo(19, y);
    ctx.lineTo(45, y);
    ctx.stroke();
  }
  ctx.restore();
  // Label
  drawAlmondLabel(ctx, 19, 32, 26, 17);
  // Outline and highlight
  ctx.strokeStyle = 'rgba(230,245,255,0.9)';
  ctx.lineWidth = 1.2;
  ctx.stroke(body);
  ctx.fillStyle = 'rgba(255,255,255,0.55)';
  ctx.fillRect(22, 25, 2, 6);
  ctx.fillRect(22, 50, 2, 6);
  // Neck ring and cap
  ctx.fillStyle = '#2f6fb5';
  ctx.fillRect(25.5, 11, 13, 2.5);
  const cap = ctx.createLinearGradient(26, 0, 38, 0);
  cap.addColorStop(0, '#1e5aa0');
  cap.addColorStop(0.45, '#4f95e0');
  cap.addColorStop(1, '#1b4e8c');
  ctx.fillStyle = cap;
  ctx.beginPath();
  ctx.roundRect(26.5, 4, 11, 7.5, 1.5);
  ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,0.25)';
  ctx.lineWidth = 0.6;
  for (let x = 28; x < 37; x += 1.6) {
    ctx.beginPath();
    ctx.moveTo(x, 5);
    ctx.lineTo(x, 10.5);
    ctx.stroke();
  }
  return c;
}

/** Simple side-view silhouettes for weapons and ammo boxes. */
function shapeIcon(id: ItemId, size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.scale(size / 64, size / 64);
  g.shadowColor = 'rgba(0,0,0,0.7)';
  g.shadowBlur = 3;
  const fill = (col: string, path: () => void) => {
    g.fillStyle = col;
    g.beginPath();
    path();
    g.fill();
  };
  switch (id) {
    case 'silver_pistol':
    case 'gold_pistol': {
      const gold = id === 'gold_pistol';
      const sl = g.createLinearGradient(0, 18, 0, 32);
      sl.addColorStop(0, gold ? '#fff2b0' : '#ffffff');
      sl.addColorStop(0.5, gold ? '#e0a628' : '#b8c0c8');
      sl.addColorStop(1, gold ? '#8a5a10' : '#6a7078');
      fill(sl as unknown as string, () => g.rect(10, 20, 42, 10));
      fill(gold ? '#c08a1a' : '#9aa2aa', () => {
        g.moveTo(34, 30);
        g.lineTo(46, 30);
        g.lineTo(50, 50);
        g.lineTo(38, 50);
        g.closePath();
      });
      fill('#ffffff', () => g.rect(14, 21, 30, 2)); // shine
      break;
    }
    case 'pistol':
      fill('#2a2c30', () => g.rect(10, 20, 42, 10)); // slide
      fill('#1e1f22', () => {
        g.moveTo(34, 30);
        g.lineTo(46, 30);
        g.lineTo(50, 50);
        g.lineTo(38, 50);
        g.closePath();
      }); // grip
      fill('#555', () => g.rect(12, 18, 3, 3));
      g.strokeStyle = '#1e1f22';
      g.lineWidth = 2;
      g.beginPath();
      g.arc(32, 33, 4, 0, Math.PI);
      g.stroke();
      break;
    case 'magnum':
      fill('#8a8f94', () => g.rect(4, 22, 36, 6)); // barrel
      fill('#6e7378', () => g.rect(36, 19, 12, 13)); // cylinder
      fill('#5a3a24', () => {
        g.moveTo(44, 31);
        g.lineTo(52, 31);
        g.lineTo(58, 52);
        g.lineTo(47, 52);
        g.closePath();
      });
      fill('#e8a030', () => g.rect(5, 19, 3, 3));
      break;
    case 'kunai':
      for (const [dx, dy] of [
        [0, 0],
        [4, 6],
        [8, 12],
      ]) {
        fill('#b8bcc0', () => {
          g.moveTo(10 + dx, 30 + dy);
          g.lineTo(32 + dx, 24 + dy);
          g.lineTo(32 + dx, 34 + dy);
          g.closePath();
        });
        fill('#2a1c14', () => g.rect(32 + dx, 27 + dy, 16, 4));
        g.strokeStyle = '#6a6e72';
        g.lineWidth = 2;
        g.beginPath();
        g.arc(51 + dx, 29 + dy, 3, 0, Math.PI * 2);
        g.stroke();
      }
      break;
    case 'axe':
      fill('#6a4628', () => {
        g.moveTo(18, 54);
        g.lineTo(22, 56);
        g.lineTo(44, 14);
        g.lineTo(40, 12);
        g.closePath();
      });
      fill('#9aa0a6', () => {
        g.moveTo(36, 8);
        g.lineTo(54, 14);
        g.lineTo(52, 30);
        g.lineTo(40, 22);
        g.closePath();
      });
      fill('#d8dce0', () => g.rect(51, 14, 3, 16));
      break;
    case 'rocket':
      fill('#4f5a3a', () => g.rect(4, 22, 52, 12)); // tube
      fill('#9a3a26', () => {
        g.moveTo(4, 22);
        g.lineTo(-4, 28);
        g.lineTo(4, 34);
        g.closePath();
      }); // warhead
      fill('#3a4230', () => g.rect(52, 20, 6, 16));
      fill('#1e1f22', () => g.rect(26, 34, 6, 12)); // grip
      fill('#22262a', () => g.rect(18, 15, 10, 7)); // sight
      break;
    case 'shotgun':
      fill('#6a4628', () => {
        g.moveTo(44, 26);
        g.lineTo(62, 30);
        g.lineTo(62, 40);
        g.lineTo(44, 34);
        g.closePath();
      }); // stock
      fill('#2a2c30', () => g.rect(30, 25, 16, 9)); // receiver
      fill('#3a3c40', () => g.rect(2, 26, 30, 4)); // barrel
      fill('#7a5432', () => g.rect(12, 31, 12, 5)); // pump
      break;
    case 'staff':
      fill('#5a4632', () => {
        g.moveTo(10, 58);
        g.lineTo(14, 60);
        g.lineTo(48, 14);
        g.lineTo(44, 12);
        g.closePath();
      });
      fill('#9ad8ff', () => g.arc(48, 12, 6, 0, Math.PI * 2));
      break;
    case 'laser':
      fill('#e8ecf0', () => g.rect(24, 22, 26, 12)); // body
      fill('#b8c4cc', () => g.rect(26, 19, 22, 4)); // top rail
      fill('#d0d8de', () => g.rect(8, 25, 18, 6)); // emitter
      for (const x of [12, 17, 22]) fill('#7a8a94', () => g.rect(x, 23, 2, 10)); // fins
      fill('#7ff0ff', () => g.arc(7, 28, 4, 0, Math.PI * 2)); // lens
      fill('#5ce8ff', () => g.rect(30, 26, 14, 3)); // fuel cell
      fill('#2a2e34', () => g.rect(40, 34, 7, 14)); // grip
      break;
    case 'ammo_shotgun':
      for (const dx of [0, 10, 20, 30]) {
        fill('#b8302a', () => g.rect(12 + dx, 20, 8, 22));
        fill('#c8a050', () => g.rect(12 + dx, 42, 8, 6));
      }
      break;
    case 'ammo_rocket':
      for (const dx of [0, 14, 28]) {
        fill('#5a6448', () => g.rect(12 + dx, 22, 10, 30));
        fill('#9a3a26', () => {
          g.moveTo(12 + dx, 22);
          g.lineTo(17 + dx, 10);
          g.lineTo(22 + dx, 22);
          g.closePath();
        });
      }
      break;
    default: {
      // ammo box
      fill(id === 'ammo_magnum' ? '#6a3a24' : '#3a5a3a', () => g.rect(12, 24, 40, 24));
      fill('#d8b040', () => g.rect(16, 28, 32, 6));
      for (let k = 0; k < 4; k++) fill('#c8a050', () => g.rect(18 + k * 8, 14, 5, 12));
    }
  }
  return c;
}

/** The model itself seen from its right side, a little from above, fitted into the square (random weapons, keepsakes). */
function partsIcon(parts: Part[], size: number, back: string | null): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  if (back) {
    const q = g.createRadialGradient(size / 2, size / 2, size * 0.05, size / 2, size / 2, size * 0.5);
    q.addColorStop(0, back + '70');
    q.addColorStop(1, back + '00');
    g.fillStyle = q;
    g.fillRect(0, 0, size, size);
  }
  type P3 = [number, number, number];
  const ring = (r: number, z: number, n = 10): P3[] => Array.from({ length: n }, (_, i) => [Math.cos((i / n) * 6.283) * r, Math.sin((i / n) * 6.283) * r, z]);
  const shapes = parts.map((p) => {
    const [a, b, d] = p.a;
    const pts: P3[] =
      p.s === 'box' ? [-1, 1].flatMap((x) => [-1, 1].flatMap((y) => [-1, 1].map((z): P3 => [(x * a) / 2, (y * b) / 2, (z * d) / 2])))
      : p.s === 'cyl' ? [...ring(a, -b / 2), ...ring(a, b / 2)]
      : p.s === 'cone' ? [...ring(a, b / 2), [0, 0, -b / 2]]
      : p.s === 'ball' ? [...ring(a, 0), ...ring(a, 0).map(([x, y]): P3 => [0, x, y]), ...ring(a, 0).map(([x, y]): P3 => [x, 0, y])]
      : [...ring(a + b, 0, 16)];
    const [rx, ry, rz] = p.r ?? [0, 0, 0];
    let deep = 0;
    const flat = pts.map(([x, y, z]): [number, number] => {
      // three.js order XYZ: about z first, then y, then x.
      [x, y] = [x * Math.cos(rz) - y * Math.sin(rz), x * Math.sin(rz) + y * Math.cos(rz)];
      [x, z] = [x * Math.cos(ry) + z * Math.sin(ry), -x * Math.sin(ry) + z * Math.cos(ry)];
      [y, z] = [y * Math.cos(rx) - z * Math.sin(rx), y * Math.sin(rx) + z * Math.cos(rx)];
      [x, y, z] = [x + p.p[0], y + p.p[1], z + p.p[2]];
      deep += x / pts.length;
      // (Muzzle to the right and up, on a slant; canvas y points down.)
      const [u, v] = [-z * 0.94 + x * 0.34, y - x * 0.3];
      return [u * 0.82 - v * 0.57, -u * 0.57 - v * 0.82];
    });
    return { p, flat: hull(flat), deep };
  });
  const all = shapes.flatMap((s) => s.flat);
  const [x0, x1] = [Math.min(...all.map((q) => q[0])), Math.max(...all.map((q) => q[0]))];
  const [y0, y1] = [Math.min(...all.map((q) => q[1])), Math.max(...all.map((q) => q[1]))];
  const k = (size * 0.86) / Math.max(x1 - x0, y1 - y0);
  const [ox, oy] = [size / 2 - (k * (x0 + x1)) / 2, size / 2 - (k * (y0 + y1)) / 2];
  g.lineJoin = 'round';
  // A dark edge round the whole, so it reads on any background.
  for (const pass of [0, 1])
    for (const { p, flat } of shapes.sort((a, b) => a.deep - b.deep)) {
      g.beginPath();
      flat.forEach(([x, y], i) => (i ? g.lineTo(ox + x * k, oy + y * k) : g.moveTo(ox + x * k, oy + y * k)));
      g.closePath();
      const [r, gr, b] = [(p.c >> 16) & 255, (p.c >> 8) & 255, p.c & 255];
      g.strokeStyle = pass ? `rgb(${(r * 0.55) | 0},${(gr * 0.55) | 0},${(b * 0.55) | 0})` : 'rgba(0,0,0,0.75)';
      g.lineWidth = pass ? size / 90 : size / 16;
      if (pass) {
        // (A ring is hollow.)
        if (p.s === 'ring') {
          g.strokeStyle = `rgb(${r},${gr},${b})`;
          g.lineWidth = Math.max(1, p.a[1] * 1.8 * k);
        } else {
          const up = p.glow ? 1 : 1.12;
          g.fillStyle = `rgb(${Math.min(255, r * up + 14) | 0},${Math.min(255, gr * up + 14) | 0},${Math.min(255, b * up + 14) | 0})`;
          g.fill();
        }
      }
      g.stroke();
    }
  return c;
}

/** Convex hull (gift of Andrew's monotone chain). */
function hull(pts: Array<[number, number]>): Array<[number, number]> {
  const s = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const half = (list: Array<[number, number]>) => {
    const h: Array<[number, number]> = [];
    for (const q of list) {
      while (h.length > 1) {
        const [a, b] = [h[h.length - 2], h[h.length - 1]];
        if ((b[0] - a[0]) * (q[1] - a[1]) - (b[1] - a[1]) * (q[0] - a[0]) > 0) break;
        h.pop();
      }
      h.push(q);
    }
    h.pop();
    return h;
  };
  return [...half(s), ...half(s.reverse())];
}

/** The picture of a weapon that was put together from pieces, or null. */
function builtIcon(id: ItemId, size: number): HTMLCanvasElement | null {
  const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');
  if (isGun(id)) {
    const w = weaponGenome(id);
    return partsIcon(w.parts, size, w.rarity ? ['', '#6ab4ff', '#c884ff', '#ffc040'][w.rarity] : null);
  }
  const r = isRelic(id) ? relicInfo(id) : null;
  return r && partsIcon(r.parts, size, hex(r.glow));
}

/** Data URL for an item icon (cached). */
export function itemIcon(id: ItemId, size = 64): string {
  const key = id + ':' + size;
  let url = iconCache.get(key);
  if (!url) {
    const c = id === 'almond_water' ? almondWaterIcon(size) : (builtIcon(id, size) ?? shapeIcon(id, size));
    url = c.toDataURL();
    iconCache.set(key, url);
  }
  return url;
}
