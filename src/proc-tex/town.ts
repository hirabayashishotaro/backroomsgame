/**
 * Pictures for the overgrown town (the safe level): cracked asphalt, streaked
 * concrete, old facades, ivy and leaves as cut-outs, rusty cars, signboards
 * with names made up for this game. Canvas only.
 */
import { Rng } from '../core/rng';

type Ctx = CanvasRenderingContext2D;

function make(w: number, h = w): [HTMLCanvasElement, Ctx] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return [c, c.getContext('2d')!];
}

/** Fine grain over everything already painted (transparent pixels stay so). */
function grain(g: Ctx, rng: Rng, w: number, h: number, amp: number): void {
  const img = g.getImageData(0, 0, w, h);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (rng.float() - 0.5) * amp;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
}

/** Paint something at (x, y) and again across the borders, so the picture tiles. */
function wrap(g: Ctx, S: number, x: number, y: number, r: number, draw: () => void): void {
  for (const ox of [-S, 0, S])
    for (const oy of [-S, 0, S]) {
      if (x + ox + r < 0 || x + ox - r > S || y + oy + r < 0 || y + oy - r > S) continue;
      g.save();
      g.translate(x + ox, y + oy);
      draw();
      g.restore();
    }
}

function blotch(g: Ctx, S: number, rng: Rng, n: number, rgb: string, a: number, r0: number, r1: number): void {
  for (let i = 0; i < n; i++) {
    const r = rng.range(r0, r1);
    const k = a * rng.range(0.4, 1);
    wrap(g, S, rng.float() * S, rng.float() * S, r, () => {
      const q = g.createRadialGradient(0, 0, 0, 0, 0, r);
      q.addColorStop(0, `rgba(${rgb},${k})`);
      q.addColorStop(1, `rgba(${rgb},0)`);
      g.fillStyle = q;
      g.fillRect(-r, -r, r * 2, r * 2);
    });
  }
}

/** A wandering crack. */
function crack(g: Ctx, S: number, rng: Rng, len: number, width: number, color: string): void {
  const [x0, y0] = [rng.float() * S, rng.float() * S];
  const pts: Array<[number, number]> = [[0, 0]];
  let a = rng.float() * 6.28;
  for (let i = 0; i < len; i++) {
    a += rng.range(-0.7, 0.7);
    const [x, y] = pts[pts.length - 1];
    pts.push([x + Math.cos(a) * 9, y + Math.sin(a) * 9]);
  }
  wrap(g, S, x0, y0, len * 9, () => {
    g.strokeStyle = color;
    g.lineWidth = width;
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    g.stroke();
  });
}

const GREENS = ['#3f5f26', '#4f7430', '#64893a', '#78993f', '#35501f', '#8aa64a', '#5a7f35'];
const GOLDS = ['#a88a34', '#c0a03c', '#8f9a3c', '#d0b04a', '#7f8a34', '#b87e30'];

/** One pointed leaf. */
function leaf(g: Ctx, x: number, y: number, r: number, a: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.rotate(a);
  g.fillStyle = color;
  g.beginPath();
  g.moveTo(0, -r);
  g.quadraticCurveTo(r * 0.95, -r * 0.35, r * 0.5, r * 0.35);
  g.lineTo(0, r * 0.8);
  g.lineTo(-r * 0.5, r * 0.35);
  g.quadraticCurveTo(-r * 0.95, -r * 0.35, 0, -r);
  g.fill();
  g.strokeStyle = 'rgba(255,255,220,0.16)';
  g.lineWidth = Math.max(0.6, r * 0.1);
  g.beginPath();
  g.moveTo(0, -r * 0.7);
  g.lineTo(0, r * 0.7);
  g.stroke();
  g.restore();
}

function asphalt(): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(40101);
  g.fillStyle = '#6d6c66';
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 14, '40,40,38', 0.3, 40, 130);
  blotch(g, S, rng, 10, '150,146,130', 0.22, 40, 120);
  blotch(g, S, rng, 9, '92,110,58', 0.35, 20, 70);
  grain(g, rng, S, S, 34);
  for (let i = 0; i < 16; i++) crack(g, S, rng, rng.int(8, 26), rng.range(1, 3), 'rgba(30,30,26,0.75)');
  // Moss along some of the cracks.
  for (let i = 0; i < 7; i++) crack(g, S, rng, rng.int(8, 20), rng.range(3, 7), 'rgba(88,112,48,0.5)');
  return c;
}

function concrete(): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(40102);
  g.fillStyle = '#a9a496';
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 16, '70,66,56', 0.25, 30, 120);
  blotch(g, S, rng, 12, '214,206,186', 0.3, 30, 100);
  blotch(g, S, rng, 10, '96,116,66', 0.3, 20, 80);
  // Dirt washed down by the rain.
  for (let i = 0; i < 46; i++) {
    const [x, y, h] = [rng.float() * S, rng.float() * S, rng.range(40, 200)];
    const w = rng.range(2, 12);
    wrap(g, S, x, y, h, () => {
      const q = g.createLinearGradient(0, 0, 0, h);
      q.addColorStop(0, `rgba(46,44,36,${rng.range(0.1, 0.3)})`);
      q.addColorStop(1, 'rgba(46,44,36,0)');
      g.fillStyle = q;
      g.fillRect(0, 0, w, h);
    });
  }
  grain(g, rng, S, S, 20);
  for (let i = 0; i < 6; i++) crack(g, S, rng, rng.int(6, 22), 1.4, 'rgba(50,46,38,0.7)');
  return c;
}

/** An old apartment front: two storeys by two bays (6.4 m a repeat); windows dark, some broken, some boarded. */
function facade(wall: string, seed: number): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(seed);
  g.fillStyle = wall;
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 14, '60,56,46', 0.24, 30, 120);
  blotch(g, S, rng, 8, '225,216,196', 0.25, 30, 90);
  const C = S / 2;
  for (let i = 0; i < 2; i++)
    for (let j = 0; j < 2; j++) {
      // (Windows start 0.9 m above each floor; the picture's bottom is a floor line.)
      const [x, y, w, h] = [i * C + 34, j * C + 52, C - 68, 128];
      g.fillStyle = '#c4bdab';
      g.fillRect(x - 7, y - 7, w + 14, h + 14);
      const q = g.createLinearGradient(x, y, x + w * 0.5, y + h);
      q.addColorStop(0, '#8fa3a0');
      q.addColorStop(0.35, '#4d5d5a');
      q.addColorStop(1, '#232b29');
      g.fillStyle = q;
      g.fillRect(x, y, w, h);
      const kind = rng.float();
      if (kind < 0.4) {
        // Curtains, long faded.
        g.fillStyle = 'rgba(196,186,158,0.55)';
        g.fillRect(x, y, w * 0.24, h);
        g.fillRect(x + w * 0.8, y, w * 0.2, h);
      } else if (kind < 0.75) {
        g.fillStyle = '#10140f';
        g.beginPath();
        g.moveTo(x + w * 0.55, y + h * 0.1);
        for (let k = 0; k < 9; k++) g.lineTo(x + w * (0.76 + Math.cos(k * 0.75) * rng.range(0.08, 0.22)), y + h * (0.5 + Math.sin(k * 0.75) * rng.range(0.2, 0.44)));
        g.fill();
      }
      g.fillStyle = '#7d8078';
      g.fillRect(x + w / 2 - 3, y, 6, h);
      g.fillRect(x, y + h - 5, w, 5);
      g.strokeStyle = 'rgba(40,38,32,0.7)';
      g.lineWidth = 2;
      g.strokeRect(x, y, w, h);
      g.fillStyle = '#b4ad9b';
      g.fillRect(x - 12, y + h + 7, w + 24, 7);
      g.fillStyle = 'rgba(30,28,22,0.35)';
      g.fillRect(x - 12, y + h + 14, w + 24, 5);
      for (let k = 0; k < 6; k++) {
        const u = x - 8 + rng.float() * (w + 16);
        const l = rng.range(20, 74);
        const d = g.createLinearGradient(0, y + h + 14, 0, y + h + 14 + l);
        d.addColorStop(0, 'rgba(44,40,30,0.4)');
        d.addColorStop(1, 'rgba(44,40,30,0)');
        g.fillStyle = d;
        g.fillRect(u, y + h + 14, rng.range(3, 9), l);
      }
    }
  g.fillStyle = 'rgba(60,56,46,0.3)';
  for (const y of [C - 3, S - 3]) g.fillRect(0, y, S, 3);
  grain(g, rng, S, S, 16);
  return c;
}

/** Ivy: dense at the top, thinning into separate tendrils at the bottom; tiles sideways. */
function ivyTex(): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(40105);
  const put = (x: number, y: number, r: number, a: number, col: string) => {
    for (const ox of [-S, 0, S]) if (x + ox > -r && x + ox < S + r) leaf(g, x + ox, y, r, a, col);
  };
  // Each tendril hangs to its own length.
  const strands = 26;
  for (let s = 0; s < strands; s++) {
    let x = ((s + rng.float()) / strands) * S;
    const len = S * (0.3 + 0.7 * Math.pow(rng.float(), 0.8));
    g.strokeStyle = '#4a4024';
    g.lineWidth = 2.4;
    for (let y = 0; y < len; y += 7) {
      const nx = x + rng.range(-3, 3);
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, y + 7);
      g.stroke();
      x = nx;
      const thin = 1 - y / len;
      const n = 1 + Math.floor(thin * 3);
      for (let k = 0; k < n; k++) {
        const dark = rng.float() < 0.45;
        put(x + rng.range(-16, 16) * (0.6 + thin), y + rng.range(-5, 5), rng.range(7, 13), Math.PI + rng.range(-0.9, 0.9), dark ? rng.pick(['#2c431a', '#35501f', '#3f5f26']) : rng.pick(GREENS));
      }
    }
  }
  for (let i = 0; i < 520; i++) {
    const y = Math.pow(rng.float(), 2.2) * S * 0.6;
    put(rng.float() * S, y, rng.range(7, 13), Math.PI + rng.range(-1, 1), rng.pick(GREENS));
  }
  for (let i = 0; i < 26; i++) put(rng.float() * S, rng.float() * S * 0.5, rng.range(7, 11), rng.float() * 6, rng.pick(GOLDS));
  return c;
}

/** A clump of foliage seen from outside: leaves with gaps, a ragged outline. */
function leafCard(cols: string[], seed: number): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(seed);
  g.strokeStyle = '#5a4a30';
  g.lineWidth = 2;
  for (let i = 0; i < 9; i++) {
    const a = rng.float() * 6.28;
    g.beginPath();
    g.moveTo(S / 2, S / 2);
    g.lineTo(S / 2 + Math.cos(a) * 105, S / 2 + Math.sin(a) * 105);
    g.stroke();
  }
  for (let i = 0; i < 560; i++) {
    const a = rng.float() * 6.28;
    const r = Math.sqrt(rng.float()) * 116 * (0.86 + 0.14 * Math.sin(a * 5 + seed));
    const [x, y] = [S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r];
    const col = i < 200 ? cols[(i % 2) * 4] : rng.pick(cols);
    leaf(g, x, y, rng.range(5, 9.5), rng.float() * 6.28, col);
  }
  return c;
}

function fernTex(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40108);
  for (let f = 0; f < 17; f++) {
    const lean = ((f - 8) / 8) * 1.15 + rng.range(-0.1, 0.1);
    const len = rng.range(140, 236) * (1 - Math.abs(lean) * 0.22);
    let [x, y, a] = [S / 2 + lean * 14, S, -Math.PI / 2 + lean * 0.5];
    const col = rng.pick(GREENS);
    for (let k = 0; k < 22; k++) {
      a += lean * 0.045;
      const [nx, ny] = [x + (Math.cos(a) * len) / 22, y + (Math.sin(a) * len) / 22];
      g.strokeStyle = col;
      g.lineWidth = 2;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(nx, ny);
      g.stroke();
      const w = Math.sin((k / 22) * Math.PI * 0.9 + 0.25) * 21;
      for (const s of [-1, 1]) {
        g.fillStyle = col;
        g.beginPath();
        const b = a + s * 1.15;
        g.moveTo(nx + Math.cos(a) * 4, ny + Math.sin(a) * 4);
        g.lineTo(nx + Math.cos(b) * w, ny + Math.sin(b) * w);
        g.lineTo(nx - Math.cos(a) * 4, ny - Math.sin(a) * 4);
        g.fill();
      }
      [x, y] = [nx, ny];
    }
  }
  return c;
}

function pampasTex(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40109);
  for (let i = 0; i < 90; i++) {
    const x = S / 2 + rng.range(-34, 34);
    const lean = rng.range(-1, 1);
    const h = rng.range(80, 170);
    g.strokeStyle = rng.pick(['#8a9048', '#a8a458', '#6f7d38', '#b8ae68']);
    g.lineWidth = rng.range(1.5, 3);
    g.beginPath();
    g.moveTo(x, S);
    g.quadraticCurveTo(x + lean * 12, S - h * 0.8, x + lean * 88, S - h * 0.72);
    g.stroke();
  }
  for (let i = 0; i < 11; i++) {
    const x = S / 2 + rng.range(-40, 40);
    const [tx, ty] = [x + rng.range(-62, 62), rng.range(14, 70)];
    g.strokeStyle = '#b8ac70';
    g.lineWidth = 2;
    g.beginPath();
    g.moveTo(x, S);
    g.quadraticCurveTo(x, S * 0.5, tx, ty);
    g.stroke();
    // The plume.
    for (let k = 0; k < 90; k++) {
      const t = k / 90;
      const w = Math.sin(t * Math.PI) * 10 + 1.5;
      g.fillStyle = rng.pick(['#f0e6c6', '#e6d8ae', '#fbf4dc', '#d8c894']);
      const px = tx + (x - tx) * t * 0.32 + rng.range(-w, w);
      g.fillRect(px, ty + t * 72, 3, 7);
    }
  }
  return c;
}

function flowersTex(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40110);
  for (let i = 0; i < 90; i++) {
    const x = rng.range(20, S - 20);
    const h = rng.range(50, 150);
    g.strokeStyle = rng.pick(GREENS);
    g.lineWidth = 2.6;
    g.beginPath();
    g.moveTo(x, S);
    const tx = x + rng.range(-18, 18);
    g.quadraticCurveTo(x, S - h * 0.6, tx, S - h);
    g.stroke();
    leaf(g, x + rng.range(-9, 9), S - h * rng.range(0.2, 0.6), 8, rng.float() * 6, rng.pick(GREENS));
  }
  for (let i = 0; i < 38; i++) {
    const [x, y] = [rng.range(18, S - 18), rng.range(70, 190)];
    const col = rng.pick(['#9a78cc', '#b496dc', '#f6f2e8', '#8064b8', '#f6f2e8', '#e8c850']);
    const r = rng.range(4, 6.5);
    for (let k = 0; k < 5; k++) {
      g.fillStyle = col;
      g.beginPath();
      g.arc(x + Math.cos(k * 1.257) * r, y + Math.sin(k * 1.257) * r, r * 0.78, 0, 7);
      g.fill();
    }
    g.fillStyle = '#f0d060';
    g.beginPath();
    g.arc(x, y, r * 0.5, 0, 7);
    g.fill();
  }
  return c;
}

function mossPatch(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40111);
  for (let i = 0; i < 2600; i++) {
    const a = rng.float() * 6.28;
    const r = Math.pow(rng.float(), 0.7) * 118 * (0.72 + 0.28 * Math.sin(a * 3 + 1) * Math.cos(a * 5));
    g.fillStyle = rng.pick(['#5c6f30', '#6c8038', '#7c9044', '#4c5e28', '#8a8a48']);
    g.beginPath();
    g.arc(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, rng.range(1.5, 4.5), 0, 7);
    g.fill();
  }
  return c;
}

function mossGround(): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(40112);
  g.fillStyle = '#77804a';
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 16, '64,84,36', 0.5, 30, 110);
  blotch(g, S, rng, 10, '150,134,92', 0.4, 20, 70);
  grain(g, rng, S, S, 26);
  for (let i = 0; i < 2600; i++) {
    const [x, y] = [rng.float() * S, rng.float() * S];
    g.strokeStyle = rng.pick(['#5a6e30', '#8c9a50', '#6e8440', '#4a5c28', '#a49c5c']);
    g.lineWidth = 1.4;
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(x + rng.range(-4, 4), y - rng.range(3, 9));
    g.stroke();
  }
  for (let i = 0; i < 60; i++) wrap(g, S, rng.float() * S, rng.float() * S, 8, () => leaf(g, 0, 0, 5, i, rng.pick(GOLDS)));
  return c;
}

function paving(): HTMLCanvasElement {
  const S = 512;
  const [c, g] = make(S);
  const rng = new Rng(40113);
  g.fillStyle = '#6c7a42';
  g.fillRect(0, 0, S, S);
  const n = 8;
  const q = S / n;
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const v = rng.range(0.84, 1.08);
      g.fillStyle = `rgb(${168 * v},${160 * v},${142 * v})`;
      const m = rng.range(1.5, 4);
      g.fillRect(i * q + m, j * q + m, q - m * 2, q - m * 2);
    }
  blotch(g, S, rng, 12, '70,86,40', 0.4, 20, 70);
  blotch(g, S, rng, 10, '60,56,46', 0.25, 30, 100);
  grain(g, rng, S, S, 22);
  for (let i = 0; i < 9; i++) crack(g, S, rng, rng.int(5, 14), 1.5, 'rgba(50,48,38,0.6)');
  return c;
}

function boards(wall: string, seed: number, line: string): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(seed);
  g.fillStyle = wall;
  g.fillRect(0, 0, S, S);
  for (let i = 0; i < 8; i++) {
    g.fillStyle = `rgba(${rng.chance(0.5) ? '30,20,10' : '240,220,180'},${rng.range(0.04, 0.16)})`;
    g.fillRect(0, i * 32, S, 32);
    for (let k = 0; k < 7; k++) {
      g.fillStyle = 'rgba(40,26,12,0.14)';
      g.fillRect(rng.float() * S, i * 32 + rng.range(3, 28), rng.range(30, 160), 1);
    }
    g.fillStyle = line;
    g.fillRect(0, i * 32, S, 2);
    g.fillRect((i * 97) % S, i * 32, 2, 32);
  }
  grain(g, rng, S, S, 12);
  return c;
}

/** Tinted plain surface with stains (walls, steel). */
function plain(color: string, seed: number, stain = '70,60,44', k = 0.16, amp = 10): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(seed);
  g.fillStyle = color;
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 10, stain, k, 20, 80);
  grain(g, rng, S, S, amp);
  return c;
}

function carPaint(color: string, seed: number): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(seed);
  g.fillStyle = color;
  g.fillRect(0, 0, S, S);
  blotch(g, S, rng, 8, '235,228,210', 0.25, 20, 80);
  for (let i = 0; i < 26; i++) {
    const r = rng.range(4, 26);
    wrap(g, S, rng.float() * S, rng.float() * S, r, () => {
      g.fillStyle = rng.pick(['#7a4424', '#8c5228', '#5c3420']);
      g.beginPath();
      for (let k = 0; k < 9; k++) g.lineTo(Math.cos(k * 0.7) * r * rng.range(0.5, 1), Math.sin(k * 0.7) * r * rng.range(0.5, 1));
      g.fill();
    });
  }
  blotch(g, S, rng, 8, '90,106,50', 0.45, 14, 44);
  grain(g, rng, S, S, 22);
  return c;
}

function rust(): HTMLCanvasElement {
  const c = plain('#7a5638', 40130, '50,30,18', 0.5, 30);
  const g = c.getContext('2d')!;
  const rng = new Rng(40131);
  blotch(g, 256, rng, 12, '140,156,140', 0.4, 8, 30);
  return c;
}

function glassTex(): HTMLCanvasElement {
  const S = 128;
  const [c, g] = make(S);
  const q = g.createLinearGradient(0, 0, S, S);
  q.addColorStop(0, '#a8b8ae');
  q.addColorStop(0.3, '#5c6e68');
  q.addColorStop(0.34, '#7c8c84');
  q.addColorStop(1, '#2c3634');
  g.fillStyle = q;
  g.fillRect(0, 0, S, S);
  const rng = new Rng(40132);
  g.strokeStyle = 'rgba(220,230,220,0.5)';
  for (let i = 0; i < 9; i++) {
    const a = rng.float() * 6.28;
    g.beginPath();
    g.moveTo(84, 48);
    g.lineTo(84 + Math.cos(a) * rng.range(14, 60), 48 + Math.sin(a) * rng.range(14, 60));
    g.stroke();
  }
  return c;
}

function railing(): HTMLCanvasElement {
  const S = 128;
  const [c, g] = make(S);
  g.fillStyle = '#8a8674';
  for (let x = 4; x < S; x += 16) g.fillRect(x, 0, 5, S);
  g.fillRect(0, 0, S, 9);
  g.fillRect(0, S - 10, S, 8);
  g.fillStyle = 'rgba(110,60,30,0.6)';
  const rng = new Rng(40133);
  g.globalCompositeOperation = 'source-atop';
  for (let i = 0; i < 30; i++) g.fillRect(rng.float() * S, rng.float() * S, rng.range(3, 12), rng.range(4, 20));
  return c;
}

function wornPaint(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40134);
  g.fillStyle = '#d8d4c4';
  g.fillRect(0, 0, S, S);
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 420; i++) {
    const r = rng.range(1, 9);
    g.beginPath();
    g.ellipse(rng.float() * S, rng.float() * S, r, r * rng.range(0.4, 1), rng.float() * 3, 0, 7);
    g.fill();
  }
  g.globalCompositeOperation = 'source-atop';
  grain(g, rng, S, S, 20);
  return c;
}

function bamboo(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40135);
  for (let i = 0; i < 16; i++) {
    const v = rng.range(0.82, 1.1);
    const q = g.createLinearGradient(i * 16, 0, i * 16 + 16, 0);
    q.addColorStop(0, `rgb(${96 * v},${84 * v},${44 * v})`);
    q.addColorStop(0.4, `rgb(${206 * v},${184 * v},${116 * v})`);
    q.addColorStop(1, `rgb(${104 * v},${90 * v},${50 * v})`);
    g.fillStyle = q;
    g.fillRect(i * 16, 0, 16, S);
    g.fillStyle = 'rgba(70,56,26,0.7)';
    for (let y = rng.range(0, 60); y < S; y += rng.range(70, 100)) g.fillRect(i * 16, y, 16, 3);
  }
  g.fillStyle = 'rgba(50,36,20,0.85)';
  for (const y of [44, 200]) g.fillRect(0, y, S, 5);
  return c;
}

function corrugated(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40136);
  for (let x = 0; x < S; x++) {
    const v = 120 + Math.sin((x / S) * Math.PI * 24) * 34;
    g.fillStyle = `rgb(${v},${v * 1.02},${v * 0.94})`;
    g.fillRect(x, 0, 1, S);
  }
  blotch(g, S, rng, 14, '132,76,40', 0.55, 12, 60);
  grain(g, rng, S, S, 16);
  return c;
}

/** A floor of store tiles, many cracked or gone. */
function storeFloor(): HTMLCanvasElement {
  const S = 256;
  const [c, g] = make(S);
  const rng = new Rng(40137);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 8; j++) {
      const v = rng.range(0.86, 1.04);
      const gone = rng.chance(0.08);
      g.fillStyle = gone ? '#7c7866' : (i + j) % 2 ? `rgb(${212 * v},${204 * v},${184 * v})` : `rgb(${150 * v},${132 * v},${112 * v})`;
      g.fillRect(i * 32, j * 32, 32, 32);
      g.strokeStyle = 'rgba(70,64,50,0.5)';
      g.strokeRect(i * 32, j * 32, 32, 32);
    }
  blotch(g, S, rng, 9, '76,92,44', 0.4, 16, 50);
  grain(g, rng, S, S, 14);
  for (let i = 0; i < 5; i++) crack(g, S, rng, 10, 1.2, 'rgba(50,46,38,0.6)');
  return c;
}

/** Pictures instead of words (user wish: hardly any writing on signs). Drawn in a box of 100 units around (0, 0). */
const ICONS: Record<string, (g: Ctx) => void> = {
  leaf(g) {
    for (const a of [-0.75, 0, 0.75]) {
      g.save();
      g.rotate(a);
      g.beginPath();
      g.moveTo(0, 34);
      g.bezierCurveTo(-26, 4, -16, -30, 0, -46);
      g.bezierCurveTo(16, -30, 26, 4, 0, 34);
      g.fill();
      g.restore();
    }
    g.fillRect(-3, 26, 6, 22);
  },
  bowl(g) {
    g.beginPath();
    g.arc(0, 2, 38, 0, Math.PI);
    g.fill();
    g.fillRect(-18, 38, 36, 7);
    for (const x of [-16, 0, 16]) {
      g.beginPath();
      g.moveTo(x, -8);
      g.bezierCurveTo(x - 12, -20, x + 12, -30, x, -42);
      g.stroke();
    }
  },
  guns(g) {
    // A rifle, side on.
    g.fillRect(-48, -14, 58, 8);
    g.fillRect(-46, -20, 6, 8);
    g.fillRect(-14, -18, 36, 18);
    g.beginPath();
    g.moveTo(20, -16);
    g.lineTo(48, -8);
    g.lineTo(48, 14);
    g.lineTo(20, 0);
    g.fill();
    g.fillRect(-8, 0, 13, 24);
    g.beginPath();
    g.moveTo(11, 0);
    g.lineTo(21, 0);
    g.lineTo(26, 18);
    g.lineTo(16, 18);
    g.fill();
  },
  clock(g) {
    g.beginPath();
    g.arc(0, 0, 38, 0, 7);
    g.stroke();
    g.beginPath();
    g.moveTo(0, -24);
    g.lineTo(0, 0);
    g.lineTo(18, 10);
    g.stroke();
  },
  glasses(g) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(s * 22, 0, 17, 0, 7);
      g.stroke();
    }
    g.fillRect(-6, -4, 12, 6);
  },
  note(g) {
    g.beginPath();
    g.ellipse(-18, 30, 14, 10, -0.4, 0, 7);
    g.ellipse(24, 22, 14, 10, -0.4, 0, 7);
    g.fill();
    g.fillRect(-9, -34, 6, 64);
    g.fillRect(33, -42, 6, 64);
    g.fillRect(-9, -42, 48, 14);
  },
  book(g) {
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, -20);
      g.quadraticCurveTo(s * 20, -36, s * 42, -24);
      g.lineTo(s * 42, 26);
      g.quadraticCurveTo(s * 20, 14, 0, 30);
      g.stroke();
    }
  },
  key(g) {
    g.beginPath();
    g.arc(-22, 0, 17, 0, 7);
    g.stroke();
    g.fillRect(-6, -4, 50, 8);
    g.fillRect(24, 0, 7, 18);
    g.fillRect(36, 0, 7, 14);
  },
  door(g) {
    g.strokeRect(-22, -42, 44, 84);
    g.beginPath();
    g.arc(12, 4, 4, 0, 7);
    g.fill();
  },
  spring(g) {
    g.beginPath();
    g.ellipse(0, 22, 42, 19, 0, -0.5, Math.PI + 0.5);
    g.stroke();
    for (const x of [-18, 0, 18]) {
      g.beginPath();
      g.moveTo(x, 20);
      g.bezierCurveTo(x - 15, 2, x + 15, -14, x, x ? -30 : -44);
      g.stroke();
    }
  },
  target(g) {
    for (const r of [40, 25]) {
      g.beginPath();
      g.arc(0, 0, r, 0, 7);
      g.stroke();
    }
    g.beginPath();
    g.arc(0, 0, 10, 0, 7);
    g.fill();
  },
  exit(g) {
    g.strokeRect(2, -40, 40, 80);
    g.beginPath();
    g.moveTo(-46, -8);
    g.lineTo(-14, -8);
    g.lineTo(-14, -24);
    g.lineTo(14, 0);
    g.lineTo(-14, 24);
    g.lineTo(-14, 8);
    g.lineTo(-46, 8);
    g.fill();
  },
  bed(g) {
    g.fillRect(-44, -26, 7, 58);
    g.fillRect(-44, 8, 88, 12);
    g.fillRect(37, 0, 7, 32);
    g.beginPath();
    g.arc(-24, -5, 10, 0, 7);
    g.fill();
    g.fillRect(-10, -8, 46, 14);
  },
  play(g) {
    g.beginPath();
    g.moveTo(-24, -36);
    g.lineTo(38, 0);
    g.lineTo(-24, 36);
    g.fill();
  },
  cross(g) {
    g.fillRect(-13, -42, 26, 84);
    g.fillRect(-42, -13, 84, 26);
  },
  flask(g) {
    g.beginPath();
    g.moveTo(-10, -42);
    g.lineTo(-10, -12);
    g.lineTo(-36, 36);
    g.lineTo(36, 36);
    g.lineTo(10, -12);
    g.lineTo(10, -42);
    g.stroke();
    g.beginPath();
    g.moveTo(-24, 12);
    g.lineTo(24, 12);
    g.lineTo(34, 34);
    g.lineTo(-34, 34);
    g.fill();
    g.fillRect(-17, -46, 34, 7);
  },
  tent(g) {
    g.beginPath();
    g.moveTo(-46, 34);
    g.lineTo(0, -38);
    g.lineTo(46, 34);
    g.lineTo(14, 34);
    g.lineTo(0, 2);
    g.lineTo(-14, 34);
    g.fill();
  },
  fountain(g) {
    g.beginPath();
    g.ellipse(0, 28, 42, 12, 0, 0, 7);
    g.stroke();
    for (const s of [-1, 1]) {
      g.beginPath();
      g.moveTo(0, 26);
      g.bezierCurveTo(0, -50, s * 30, -50, s * 30, 18);
      g.stroke();
    }
  },
};

function icon(g: Ctx, name: string, x: number, y: number, size: number, color: string): void {
  g.save();
  g.translate(x, y);
  g.scale(size / 100, size / 100);
  g.fillStyle = g.strokeStyle = color;
  g.lineWidth = 7;
  g.lineCap = g.lineJoin = 'round';
  ICONS[name](g);
  g.restore();
}

interface SignOpt {
  w: number;
  h: number;
  bg: string;
  fg: string;
  /** Pictures along the board (down it, when it is tall). */
  icons?: string[];
  /** A few Latin letters at most. */
  text?: string;
  size?: number;
  border?: string;
}

/** Flakes of paint gone, rust from the edges. */
function weather(g: Ctx, rng: Rng, w: number, h: number): void {
  for (let i = 0; i < 60; i++) {
    const edge = rng.chance(0.7);
    const x = edge && rng.chance(0.5) ? rng.pick([0, w]) + rng.range(-14, 14) : rng.float() * w;
    const y = edge ? rng.pick([0, h]) + rng.range(-10, 10) : rng.float() * h;
    g.fillStyle = `rgba(${rng.pick(['122,72,38', '96,58,34', '150,140,116'])},${rng.range(0.25, 0.8)})`;
    g.beginPath();
    g.ellipse(x, y, rng.range(2, 12), rng.range(2, 8), rng.float() * 3, 0, 7);
    g.fill();
  }
  grain(g, rng, w, h, 18);
}

/** A painted signboard, faded and rusty at the rims. */
function signTex(o: SignOpt, seed: number): HTMLCanvasElement {
  const [c, g] = make(o.w, o.h);
  const rng = new Rng(seed);
  g.fillStyle = o.bg;
  g.fillRect(0, 0, o.w, o.h);
  if (o.border) {
    g.strokeStyle = o.border;
    g.lineWidth = Math.min(o.w, o.h) * 0.05;
    const m = g.lineWidth * 1.2;
    g.strokeRect(m, m, o.w - m * 2, o.h - m * 2);
  }
  g.fillStyle = o.fg;
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.font = `bold ${o.size ?? 60}px "Arial Narrow", Arial, sans-serif`;
  const icons = o.icons ?? [];
  if (o.h > o.w) icons.forEach((n, i) => icon(g, n, o.w / 2, (o.h * (i + 0.5)) / icons.length, o.w * 0.74, o.fg));
  else if (o.text) {
    g.fillText(o.text, o.w / 2, o.h * 0.54);
    const tw = g.measureText(o.text).width / 2 + o.h * 0.62;
    icons.forEach((n, i) => icon(g, n, o.w / 2 + (i % 2 ? 1 : -1) * tw, o.h / 2, o.h * 0.74, o.fg));
  } else icons.forEach((n, i) => icon(g, n, (o.w * (i + 0.5)) / icons.length, o.h / 2, o.h * 0.76, o.fg));
  weather(g, rng, o.w, o.h);
  return c;
}

function roadSign(): HTMLCanvasElement {
  const [c, g] = make(512, 260);
  g.fillStyle = '#2a5a8c';
  g.fillRect(0, 0, 512, 260);
  g.strokeStyle = g.fillStyle = '#e8ecea';
  g.lineWidth = 6;
  g.strokeRect(10, 10, 492, 240);
  g.lineWidth = 16;
  g.beginPath();
  g.moveTo(256, 240);
  g.lineTo(256, 104);
  g.moveTo(166, 176);
  g.lineTo(346, 176);
  g.stroke();
  for (const [x, y, a] of [[256, 88, 0], [146, 176, -Math.PI / 2], [366, 176, Math.PI / 2]]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    g.beginPath();
    g.moveTo(0, -14);
    g.lineTo(24, 22);
    g.lineTo(-24, 22);
    g.fill();
    g.restore();
  }
  icon(g, 'fountain', 206, 58, 74, '#e8ecea');
  icon(g, 'flask', 310, 58, 70, '#e8ecea');
  icon(g, 'target', 76, 176, 84, '#e8ecea');
  icon(g, 'spring', 436, 176, 88, '#e8ecea');
  weather(g, new Rng(40150), 512, 260);
  return c;
}

/** Wavy pretend handwriting. */
function scribble(g: Ctx, rng: Rng, x: number, y: number, w: number, lines: number, step = 9): void {
  for (let i = 0; i < lines; i++) {
    g.beginPath();
    const l = w * rng.range(0.5, 1);
    for (let t = 0; t <= l; t += 3) g.lineTo(x + t, y + i * step + Math.sin(t * 1.3 + i) * rng.range(0.5, 2.4));
    g.stroke();
  }
}

/** Cork, photographs of things in corridors, notes, red string from pin to pin. */
function corkBoard(): HTMLCanvasElement {
  const [c, g] = make(512, 460);
  const rng = new Rng(40170);
  g.fillStyle = '#a87c4c';
  g.fillRect(0, 0, 512, 460);
  grain(g, rng, 512, 460, 46);
  const pins: Array<[number, number]> = [];
  for (let i = 0; i < 24; i++) {
    const [x, y] = [30 + (i % 6) * 84 + rng.range(-14, 14), 46 + Math.floor(i / 6) * 108 + rng.range(-18, 18)];
    g.save();
    g.translate(x, y);
    g.rotate(rng.range(-0.22, 0.22));
    const photo = i % 3 !== 1;
    g.fillStyle = photo ? '#efeadc' : rng.pick(['#f2e27a', '#f0ece0', '#c8e0ec', '#f0b8a0']);
    g.fillRect(-34, -32, 68, photo ? 78 : 60);
    if (photo) {
      g.fillStyle = rng.pick(['#4a4428', '#1c2024', '#3a4a50', '#5a5230']);
      g.fillRect(-28, -26, 56, 52);
      // A corridor running away, a shape in it.
      g.strokeStyle = 'rgba(230,220,170,0.5)';
      g.lineWidth = 1.5;
      for (const [a, b] of [[-28, -26], [28, -26], [28, 26], [-28, 26]]) {
        g.beginPath();
        g.moveTo(a, b);
        g.lineTo(a * 0.2, b * 0.2);
        g.stroke();
      }
      g.fillStyle = 'rgba(6,6,8,0.92)';
      const k = rng.range(0.6, 1.3);
      g.beginPath();
      g.ellipse(rng.range(-8, 8), 8, 6 * k, 14 * k, 0, 0, 7);
      g.fill();
    } else {
      g.strokeStyle = '#4a4a50';
      g.lineWidth = 1.6;
      scribble(g, rng, -28, -20, 54, 5, 9);
    }
    g.restore();
    pins.push([x, y - 26]);
  }
  g.strokeStyle = '#c02a22';
  g.lineWidth = 2.4;
  g.beginPath();
  for (let i = 0; i < 13; i++) g.lineTo(...pins[(i * 7) % 24]);
  g.stroke();
  for (const [x, y] of pins) {
    g.fillStyle = '#c8281e';
    g.beginPath();
    g.arc(x, y, 5, 0, 7);
    g.fill();
  }
  return c;
}

/** A plan of rooms that do not add up, marked in red. */
function floorPlan(): HTMLCanvasElement {
  const [c, g] = make(512, 320);
  const rng = new Rng(40171);
  g.fillStyle = '#d9cda4';
  g.fillRect(0, 0, 512, 320);
  g.strokeStyle = 'rgba(60,90,130,0.25)';
  g.lineWidth = 1;
  for (let i = 0; i < 512; i += 16) g.strokeRect(i, -1, 16, 330), g.strokeRect(-1, i, 520, 16);
  g.strokeStyle = '#2c3c5a';
  g.lineWidth = 3;
  const room = (x: number, y: number, w: number, h: number, d: number) => {
    if (d === 0 || w < 44 || h < 44) {
      g.strokeRect(x, y, w, h);
      g.fillStyle = '#d9cda4';
      if (rng.chance(0.8)) g.fillRect(x + w * 0.35, y - 3, 14, 6);
      if (rng.chance(0.6)) g.fillRect(x - 3, y + h * 0.4, 6, 14);
      return;
    }
    const k = rng.range(0.32, 0.68);
    if (w > h) room(x, y, w * k, h, d - 1), room(x + w * k, y, w * (1 - k), h, d - 1);
    else room(x, y, w, h * k, d - 1), room(x, y + h * k, w, h * (1 - k), d - 1);
  };
  room(24, 20, 464, 280, 6);
  g.strokeStyle = g.fillStyle = '#c0322a';
  g.lineWidth = 3.4;
  g.beginPath();
  g.moveTo(40, 280);
  for (let i = 0; i < 9; i++) g.lineTo(60 + i * 48, rng.range(40, 280));
  g.stroke();
  for (let i = 0; i < 6; i++) {
    const [x, y] = [rng.range(50, 460), rng.range(40, 280)];
    g.beginPath();
    g.moveTo(x - 9, y - 9);
    g.lineTo(x + 9, y + 9);
    g.moveTo(x + 9, y - 9);
    g.lineTo(x - 9, y + 9);
    g.stroke();
  }
  g.beginPath();
  g.arc(370, 110, 34, 0, 7);
  g.stroke();
  blotch(g, 512, rng, 4, '110,70,30', 0.35, 20, 60);
  return c;
}

function whiteBoard(): HTMLCanvasElement {
  const [c, g] = make(512, 400);
  const rng = new Rng(40172);
  g.fillStyle = '#eef0ec';
  g.fillRect(0, 0, 512, 400);
  blotch(g, 512, rng, 14, '90,110,140', 0.16, 30, 110);
  const pen = ['#22407a', '#b02a24', '#1e2024', '#2a6a3a'];
  for (let i = 0; i < 6; i++) {
    g.strokeStyle = pen[i % 4];
    g.lineWidth = 2.4;
    scribble(g, rng, 24 + (i % 3) * 165, 34 + Math.floor(i / 3) * 210, 140, 6, 13);
  }
  // Boxes and arrows, a curve on axes, something with too many legs.
  g.strokeStyle = pen[1];
  g.lineWidth = 4;
  g.strokeRect(40, 140, 90, 50);
  g.strokeRect(200, 130, 90, 50);
  g.beginPath();
  g.moveTo(132, 165);
  g.lineTo(196, 155);
  g.lineTo(182, 146);
  g.moveTo(196, 155);
  g.lineTo(184, 168);
  g.stroke();
  g.strokeStyle = pen[2];
  g.beginPath();
  g.moveTo(350, 110);
  g.lineTo(350, 210);
  g.lineTo(480, 210);
  g.stroke();
  g.strokeStyle = pen[0];
  g.beginPath();
  for (let x = 0; x < 120; x += 4) g.lineTo(355 + x, 205 - 88 * Math.exp(-((x - 50) ** 2) / 700));
  g.stroke();
  g.strokeStyle = pen[2];
  g.beginPath();
  g.arc(240, 330, 20, 0, 7);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * 6.28;
    g.moveTo(240 + Math.cos(a) * 20, 330 + Math.sin(a) * 20);
    g.lineTo(240 + Math.cos(a + 0.2) * 46, 330 + Math.sin(a + 0.2) * 34);
  }
  g.stroke();
  g.strokeStyle = pen[1];
  g.beginPath();
  g.ellipse(240, 330, 72, 54, 0, 0, 7);
  g.stroke();
  return c;
}

/** A chart of something that ought not to have a chart. */
function anatomy(): HTMLCanvasElement {
  const [c, g] = make(320, 440);
  const rng = new Rng(40173);
  g.fillStyle = '#e6dcc0';
  g.fillRect(0, 0, 320, 440);
  g.strokeStyle = g.fillStyle = '#2a2622';
  g.lineWidth = 3;
  g.beginPath();
  g.ellipse(160, 84, 34, 44, 0, 0, 7);
  g.fill();
  g.beginPath();
  g.moveTo(160, 120);
  g.quadraticCurveTo(110, 190, 138, 290);
  g.lineTo(184, 290);
  g.quadraticCurveTo(210, 190, 160, 120);
  g.fill();
  g.lineWidth = 9;
  for (const s of [-1, 1]) {
    g.beginPath();
    g.moveTo(160 + s * 16, 160);
    g.quadraticCurveTo(160 + s * 84, 210, 160 + s * 70, 330);
    g.stroke();
    g.beginPath();
    g.moveTo(160 + s * 12, 280);
    g.lineTo(160 + s * 24, 410);
    g.stroke();
  }
  g.fillStyle = '#e6dcc0';
  for (const s of [-1, 1]) {
    g.beginPath();
    g.arc(160 + s * 14, 76, 6, 0, 7);
    g.fill();
  }
  for (let i = -3; i <= 3; i++) g.fillRect(158 + i * 7, 102 - Math.abs(i) * 2, 5, 7);
  g.strokeStyle = '#a03a2a';
  g.lineWidth = 1.8;
  for (const [x, y, u] of [[180, 74, 1], [128, 200, -1], [196, 230, 1], [92, 300, -1], [184, 380, 1]] as const) {
    g.beginPath();
    g.moveTo(x, y);
    g.lineTo(160 + u * 100, y - 16);
    g.stroke();
    scribble(g, rng, u > 0 ? 262 : 14, y - 26, 44, 3, 7);
  }
  blotch(g, 440, rng, 5, '120,80,30', 0.25, 20, 60);
  return c;
}

/** The bottle, taken apart in drawings and curves. */
function waterChart(): HTMLCanvasElement {
  const [c, g] = make(320, 400);
  const rng = new Rng(40174);
  g.fillStyle = '#eeeade';
  g.fillRect(0, 0, 320, 400);
  g.fillStyle = '#d8e6ea';
  g.strokeStyle = '#3a4a5a';
  g.lineWidth = 3;
  g.beginPath();
  g.roundRect(34, 90, 74, 200, 14);
  g.fill();
  g.stroke();
  g.fillStyle = '#e0c060';
  g.fillRect(36, 150, 70, 70);
  g.fillStyle = '#3a6ab0';
  g.fillRect(56, 62, 30, 28);
  g.lineWidth = 1.8;
  for (let i = 0; i < 5; i++) {
    g.beginPath();
    g.moveTo(110, 110 + i * 40);
    g.lineTo(150, 100 + i * 42);
    g.stroke();
    scribble(g, rng, 154, 94 + i * 42, 140, 2, 10);
  }
  g.strokeStyle = '#b0482a';
  g.lineWidth = 3;
  g.beginPath();
  for (let x = 0; x < 260; x += 4) g.lineTo(30 + x, 370 - 46 * Math.abs(Math.sin(x * 0.05)) * Math.exp(-x / 160));
  g.stroke();
  return c;
}

/** What is on the monitors. */
function screen(kind: number): HTMLCanvasElement {
  const [c, g] = make(256, 192);
  const rng = new Rng(40180 + kind);
  g.fillStyle = ['#06140c', '#08101c', '#0c0e12', '#140a0a'][kind];
  g.fillRect(0, 0, 256, 192);
  if (kind === 0) {
    g.strokeStyle = '#4ce08a';
    g.lineWidth = 2;
    for (let i = 0; i < 26; i++) g.strokeRect(Math.floor(rng.float() * 14) * 17 + 6, Math.floor(rng.float() * 10) * 17 + 8, rng.pick([17, 34, 51]), rng.pick([17, 34]));
    for (let i = 0; i < 5; i++) {
      g.fillStyle = i ? '#f0c040' : '#ff4a3a';
      g.beginPath();
      g.arc(rng.range(20, 236), rng.range(20, 172), 5, 0, 7);
      g.fill();
    }
  } else if (kind === 1) {
    for (let k = 0; k < 4; k++) {
      g.strokeStyle = ['#5ac8ff', '#6cff9a', '#ffc24a', '#ff6a6a'][k];
      g.lineWidth = 2;
      g.beginPath();
      for (let x = 0; x < 256; x += 2) g.lineTo(x, 28 + k * 44 + Math.sin(x * (0.05 + k * 0.06)) * 9 * (0.4 + rng.float() * 0.7) - (x % 64 < 6 ? 14 : 0));
      g.stroke();
    }
  } else if (kind === 2) {
    for (let y = 10; y < 186; y += 9)
      for (let x = 8, n = rng.int(3, 9); n-- > 0; ) {
        const w = rng.range(8, 34);
        g.fillStyle = rng.pick(['#9adfae', '#9adfae', '#d8dcc8', '#e8b05a']);
        g.fillRect(x, y, w, 4);
        x += w + 6;
      }
  } else {
    // Something looking back at the camera.
    blotch(g, 256, rng, 12, '150,140,110', 0.3, 20, 70);
    g.fillStyle = '#050505';
    g.beginPath();
    g.ellipse(140, 120, 34, 74, 0, 0, 7);
    g.fill();
    g.fillStyle = '#f4f0d8';
    for (const s of [-1, 1]) {
      g.beginPath();
      g.arc(140 + s * 12, 74, 5, 0, 7);
      g.fill();
    }
    g.strokeStyle = '#ff5040';
    g.lineWidth = 3;
    g.strokeRect(92, 34, 98, 150);
  }
  g.fillStyle = 'rgba(0,0,0,0.22)';
  for (let y = 0; y < 192; y += 3) g.fillRect(0, y, 256, 1);
  return c;
}

const S = (o: SignOpt, seed: number) => () => signTex(o, seed);

/** Every picture of the town, by texture key. */
export const TOWN_TEXTURES: Record<string, () => HTMLCanvasElement> = {
  'asphalt-old': asphalt,
  'concrete-old': concrete,
  'facade-grey': () => facade('#b5b1a2', 40103),
  'facade-cream': () => facade('#cdbf9f', 40104),
  ivy: ivyTex,
  'leaf-card': () => leafCard(GREENS, 40106),
  'leaf-card-gold': () => leafCard([...GOLDS, '#8aa64a'], 40107),
  fern: fernTex,
  pampas: pampasTex,
  wildflowers: flowersTex,
  'moss-patch': mossPatch,
  'moss-ground': mossGround,
  'old-paving': paving,
  'old-boards': () => boards('#8a6a48', 40114, 'rgba(40,26,14,0.6)'),
  'my-floor': () => boards('#a87c50', 40115, 'rgba(70,44,22,0.5)'),
  'my-wall': () => plain('#dccfae', 40116, '150,120,70', 0.14, 7),
  'plaster-old': () => plain('#c8b890', 40117, '90,76,50', 0.3, 12),
  'apt-wall': () => plain('#cfc6ae', 40118, '88,84,60', 0.3, 14),
  'store-tile': () => plain('#c9b496', 40119, '80,66,46', 0.3, 14),
  'store-floor': storeFloor,
  'floor-old': () => plain('#8e897c', 40120, '50,48,40', 0.35, 22),
  'fountain-stone': () => plain('#bcb6a4', 40121, '92,104,66', 0.35, 22),
  'vault-steel': () => plain('#4c5a58', 40122, '20,24,24', 0.3, 10),
  sandbag: () => plain('#a8966c', 40123, '80,66,40', 0.35, 26),
  'my-quilt': () => plain('#5a7a5c', 40124, '220,220,180', 0.3, 12),
  rust,
  'car-red': () => carPaint('#a04c3c', 40140),
  'car-white': () => carPaint('#cfcabb', 40141),
  'car-blue': () => carPaint('#6d8c98', 40142),
  'car-glass': glassTex,
  railing,
  'worn-paint': wornPaint,
  bamboo,
  corrugated,
  'sg-arch': S({ w: 1024, h: 128, bg: '#e6dcbc', fg: '#3c5a34', icons: ['leaf', 'leaf'], text: 'SAFE ZONE', size: 88, border: '#5a7a4a' }, 40151),
  'sg-clock': S({ w: 128, h: 512, bg: '#3a4a5c', fg: '#ece4cc', icons: ['clock', 'glasses', 'clock'], border: '#b8a878' }, 40152),
  'sg-records': S({ w: 128, h: 768, bg: '#8c3c34', fg: '#f2e6c8', icons: ['note', 'book', 'note', 'book'], border: '#e0c890' }, 40153),
  'sg-canteen': S({ w: 1024, h: 100, bg: '#7a2f28', fg: '#f4e8cc', icons: ['bowl', 'bowl', 'bowl'] }, 40154),
  'sg-armour': S({ w: 1024, h: 108, bg: '#4a5548', fg: '#efe6c8', icons: ['guns', 'guns', 'guns'] }, 40155),
  'sg-store': S({ w: 1024, h: 148, bg: '#3f5a48', fg: '#f0e4bc', icons: ['leaf', 'tent', 'bed', 'leaf'], border: '#c8b070' }, 40156),
  'sg-store-v': S({ w: 128, h: 480, bg: '#d8ccaa', fg: '#4a6a44', icons: ['leaf', 'leaf', 'leaf'] }, 40157),
  'sg-apt': S({ w: 128, h: 512, bg: '#dcd2b4', fg: '#3a5a44', icons: ['key', 'door', 'door'] }, 40158),
  'sg-apt-plate': S({ w: 256, h: 220, bg: '#46564a', fg: '#ece4cc', icons: ['key'], border: '#c8bc90' }, 40159),
  'sg-spring': S({ w: 1024, h: 104, bg: '#6a4a30', fg: '#f4e6c4', icons: ['spring', 'spring', 'spring'] }, 40160),
  'sg-range': S({ w: 1024, h: 104, bg: '#3c4a3c', fg: '#ecdfb8', icons: ['target', 'target', 'target'] }, 40161),
  'sg-out': S({ w: 512, h: 128, bg: '#2f6a4a', fg: '#f4f2e4', icons: ['exit'], text: 'EXIT', size: 84, border: '#f4f2e4' }, 40162),
  'sg-myroom': S({ w: 512, h: 144, bg: '#8a6a44', fg: '#f8eed0', icons: ['key', 'bed'], border: '#5c4428' }, 40163),
  'sg-start': S({ w: 256, h: 200, bg: '#2a3430', fg: '#8cf0a0', icons: ['play'] }, 40164),
  'sg-8m': S({ w: 256, h: 128, bg: '#e4dcc0', fg: '#3a3a34', text: '8 m', size: 88 }, 40165),
  'sg-15m': S({ w: 256, h: 128, bg: '#e4dcc0', fg: '#3a3a34', text: '15 m', size: 88 }, 40166),
  'sg-22m': S({ w: 256, h: 128, bg: '#e4dcc0', fg: '#3a3a34', text: '22 m', size: 88 }, 40167),
  'sg-yard': S({ w: 512, h: 140, bg: '#4a5a4a', fg: '#efe6c8', icons: ['flask', 'cross', 'tent'], border: '#c8bc90' }, 40168),
  'sg-lab': S({ w: 512, h: 186, bg: '#dfe6e0', fg: '#2f5a5a', icons: ['flask'], text: 'LAB', size: 120, border: '#2f5a5a' }, 40169),
  'sg-cross': S({ w: 512, h: 224, bg: '#f2efe4', fg: '#c03a34', icons: ['cross', 'bed'], border: '#c03a34' }, 40175),
  'sg-board': corkBoard,
  'sg-plan': floorPlan,
  'sg-wboard': whiteBoard,
  'sg-anatomy': anatomy,
  'sg-water': waterChart,
  'sg-scr-map': () => screen(0),
  'sg-scr-wave': () => screen(1),
  'sg-scr-data': () => screen(2),
  'sg-scr-eye': () => screen(3),
  'sg-road': roadSign,
};
