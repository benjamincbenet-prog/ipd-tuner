import * as THREE from 'three';

const INK = '#f4f1ea', PAPER = '#f4f1ea', BLACK = '#111';
const FONT = '"Helvetica Neue", Arial, sans-serif';

/** A plane with a canvas texture; w,h in metres. */
export class Panel {
  constructor(w, h, px, anisotropy) {
    this.w = w; this.h = h;
    this.canvas = document.createElement('canvas');
    this.canvas.width = Math.round(w * px); this.canvas.height = Math.round(h * px);
    this.g = this.canvas.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.canvas);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = anisotropy;
    this.tex.minFilter = THREE.LinearMipmapLinearFilter;
    this.mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h),
      new THREE.MeshBasicMaterial({ map: this.tex, transparent: true, toneMapped: false }));
  }
  done() { this.tex.needsUpdate = true; }
}

function wrap(g, text, max) {
  const out = []; let line = '';
  for (const word of text.split(' ')) {
    const t = line ? line + ' ' + word : word;
    if (line && g.measureText(t).width > max) { out.push(line); line = word; } else line = t;
  }
  return out.concat(line);
}

/** Instruction card. Returns button rects in 0..1 UV space (v up). */
export function drawCard(p, { title, body = '', buttons = [], gauge }, hover) {
  const { g, canvas: c } = p, W = c.width, H = c.height, m = W * 0.06;
  g.clearRect(0, 0, W, H);
  g.fillStyle = '#1d2b2a'; g.beginPath(); g.roundRect(0, 0, W, H, W * 0.03); g.fill();
  g.fillStyle = INK; g.textAlign = 'left'; g.textBaseline = 'alphabetic';
  g.font = `700 ${W * 0.052}px ${FONT}`;
  let y = m + W * 0.035;
  g.fillText(title, m, y, W - 2 * m);
  g.font = `400 ${W * 0.034}px ${FONT}`; y += W * 0.058;
  for (const line of wrap(g, body, W - 2 * m)) { g.fillText(line, m, y); y += W * 0.045; }
  if (gauge) drawGauge(g, m, y + W * 0.03, W - 2 * m, W * 0.05, gauge);

  const bh = W * 0.085, by = H - m * 0.7 - bh, gap = W * 0.025;
  const bw = (W - 2 * m - gap * (buttons.length - 1)) / (buttons.length || 1);
  const rects = buttons.map((b, i) => {
    const x = m + i * (bw + gap);
    g.fillStyle = i === hover ? '#ffd35c' : i === 0 ? INK : '#3b5250';
    g.beginPath(); g.roundRect(x, by, bw, bh, bh * 0.25); g.fill();
    g.fillStyle = i === hover || i === 0 ? BLACK : INK;
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = `600 ${W * 0.034}px ${FONT}`;
    g.fillText(b.label, x + bw / 2, by + bh / 2, bw * 0.92);
    return { u0: x / W, u1: (x + bw) / W, v0: 1 - (by + bh) / H, v1: 1 - by / H };
  });
  p.done();
  return rects;
}

function drawGauge(g, x, y, w, h, { live, target }) {
  const lo = 53, hi = 75, at = mm => x + w * (Math.min(hi, Math.max(lo, mm)) - lo) / (hi - lo);
  g.fillStyle = '#3b5250'; g.fillRect(x, y + h * 0.4, w, h * 0.2);
  g.fillStyle = '#ffd35c'; g.fillRect(at(target - 0.5), y, at(target + 0.5) - at(target - 0.5), h);
  if (live != null) { g.fillStyle = INK; g.fillRect(at(live) - h * 0.06, y - h * 0.25, h * 0.12, h * 1.5); }
}

/** High-contrast sharpness target. `deg` = canvas px per degree at viewing distance. */
export function drawTarget(p, deg) {
  const { g, canvas: c } = p, W = c.width, H = c.height, cx = W / 2, cy = H / 2;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.fillStyle = BLACK;

  // Siemens star: the grey blur at its hub shrinks as focus improves.
  const R = 3.6 * deg, n = 24;
  for (let i = 0; i < n; i++) {
    const a = (i * 2 * Math.PI) / n;
    g.beginPath(); g.moveTo(cx, cy); g.arc(cx, cy, R, a, a + Math.PI / n); g.fill();
  }
  g.fillStyle = PAPER; g.beginPath(); g.arc(cx, cy, 0.9 * deg, 0, 7); g.fill(); g.fillStyle = BLACK;

  // Letter rows, cap height in degrees. The smallest sits near the headset's limit.
  const rows = [['H N K Z R', 0.9], ['V D O S C E', 0.6], ['R K N H Z V D', 0.42], ['S C O E K R N H', 0.3]];
  const text = (x, y0, dir) => {
    let y = y0; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (const [s, d] of rows) {
      g.font = `700 ${(d * deg) / 0.72}px ${FONT}`; g.fillText(s, x, y); y += dir * (d * deg * 1.1 + 0.55 * deg);
    }
  };
  text(cx, cy - 8 * deg, 1); text(cx, cy + 8 * deg, -1);

  // Gratings either side at 3, 5 and 7 cycles per degree, both orientations.
  [3, 5, 7].forEach((cpd, i) => {
    const s = 2.2 * deg, y = cy + (i - 1) * 3 * deg - s / 2, step = deg / cpd;
    for (let k = 0; k * step < s; k++) {
      g.fillRect(cx - 7.6 * deg + k * step, y, step / 2, s);
      g.fillRect(cx + 5.4 * deg, y + k * step, s, step / 2);
    }
  });

  // Outer text shows whether clarity holds away from the centre.
  for (const x of [cx - 12 * deg, cx + 12 * deg]) text(x, cy - 1.8 * deg, 1);
  p.done();
}

/** Fine grid with a centre dot: shows distortion and softness toward the edges. */
export function drawGrid(p, deg) {
  const { g, canvas: c } = p, W = c.width, H = c.height, cx = W / 2, cy = H / 2, t = 0.09 * deg;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.fillStyle = BLACK;
  for (let d = 0; d * deg < W / 2; d++) for (const s of [-1, 1]) {
    g.fillRect(cx + s * d * deg - t / 2, 0, t, H);
    if (d * deg < H / 2) g.fillRect(0, cy + s * d * deg - t / 2, W, t);
  }
  g.beginPath(); g.arc(cx, cy, 0.35 * deg, 0, 7); g.fill();
  p.done();
}

/** Two thin vertical lines: extra or ghosted lines mean the eyes are not fusing. */
export function drawLines(p, deg) {
  const { g, canvas: c } = p, W = c.width, H = c.height, t = 0.12 * deg;
  g.fillStyle = PAPER; g.fillRect(0, 0, W, H); g.fillStyle = BLACK;
  for (const s of [-1, 1]) g.fillRect(W / 2 + s * 0.75 * deg - t / 2, H * 0.12, t, H * 0.76);
  p.done();
}
