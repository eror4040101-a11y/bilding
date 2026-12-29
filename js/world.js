// Рушій сцени на чистому WebGL2: без бібліотек і без файлів-моделей.
// Увесь будинок малюється одним інстансованим викликом. Запуск поетапний: спершу сам дім, кімнати доготовуються у фоні.

import { sources, FIELDS } from './shaders.js?v=1';
import { Props, Sight } from './props.js';
import { RoomLight, RoomEnv } from './light.js';
import { emptied } from './house.js';
import { blendSky, sunAt, frost, snowMesh } from './winter.js';

// ---------------------------------------------------------------- математика
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const norm = (a) => { const l = Math.hypot(...a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix = (a, b, t) => a + (b - a) * t;

function mul(a, b) {
  const o = new Float32Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function invert(m) {
  const o = new Float32Array(16), a = m;
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5];
  const b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12];
  const b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  const d = 1 / (b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06);
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d;
  o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d;
  o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d;
  o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d;
  o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
  return o;
}
function look(e, t, up = [0, 1, 0]) {
  const z = norm(sub(e, t)), x = norm(cross(up, z)), y = cross(z, x);
  return { m: new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -dot(x, e), -dot(y, e), -dot(z, e), 1]), x, y, z };
}
function persp(f, asp, n, fr, sx, sy) {
  const t = 1 / Math.tan(f / 2), nf = 1 / (n - fr);
  return new Float32Array([t / asp, 0, 0, 0, 0, t, 0, 0, -sx, -sy, (fr + n) * nf, -1, 0, 0, 2 * fr * n * nf, 0]);
}
const ortho = (e, n, f) => new Float32Array([1 / e, 0, 0, 0, 0, 1 / e, 0, 0, 0, 0, 2 / (n - f), 0, 0, 0, (f + n) / (n - f), 1]);
const BIAS = new Float32Array([.5, 0, 0, 0, 0, .5, 0, 0, 0, 0, .5, 0, .5, .5, .5, 1]);
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

// ---------------------------------------------------------------- світло протягом дня
// ранок → день → золота година → синя година
const DAY = [
  { az: 104, el: 21, sun: [3.5, 2.6, 1.7], zen: [.15, .32, .62], hor: [.80, .79, .74], glow: [.95, .66, .36], amb: [.42, .51, .64], gnd: [.26, .22, .17], fog: .0135, exp: .80, cloud: .55, tight: 1 },
  { az: 62, el: 44, sun: [4.5, 4.0, 3.3], zen: [.075, .235, .62], hor: [.52, .70, .90], glow: [.36, .38, .34], amb: [.46, .58, .78], gnd: [.34, .29, .22], fog: .0052, exp: .68, cloud: .95, tight: 1 },
  { az: 38, el: 15, sun: [4.7, 2.55, 1.02], zen: [.13, .24, .50], hor: [.86, .66, .48], glow: [1.15, .52, .17], amb: [.38, .43, .56], gnd: [.33, .24, .16], fog: .0078, exp: .78, cloud: .85, tight: 1.2 },
  { az: -170, el: 5, sun: [.03, .034, .052], zen: [.0085, .030, .088], hor: [.070, .125, .205], glow: [1.35, .48, .11], amb: [.045, .082, .165], gnd: [.022, .028, .042], fog: .0092, exp: 1.5, cloud: .5, tight: 3 },
];
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];
function dayAt(d) {
  const i = clamp(Math.floor(d), 0, 2), t = clamp(d - i), a = DAY[i], b = DAY[i + 1], o = {};
  for (const k of ['sun', 'zen', 'hor', 'glow', 'amb', 'gnd']) o[k] = mix3(a[k], b[k], t);
  for (const k of ['az', 'el', 'fog', 'exp', 'cloud', 'tight']) o[k] = mix(a[k], b[k], t);
  // коли сонце переходить за будинок, напрям змінюється непомітно: прямого світла вже немає
  if (i === 2) { const f = Math.sin(t * Math.PI); o.sun = o.sun.map((v) => v * (1 - .35 * f)); }
  return o;
}

// ---------------------------------------------------------------- геометрія
/** Куб із фасками: 24 вершини, нормалі плавно переходять через фаску. */
function chamferBox() {
  const v = [], idx = [], flat = [];
  const id = (a, s, b, c) => (a * 2 + (s > 0 ? 1 : 0)) * 4 + (b > 0 ? 2 : 0) + (c > 0 ? 1 : 0);
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) for (const b of [-1, 1]) for (const c of [-1, 1]) {
    const p = [0, 0, 0], n = [0, 0, 0]; p[a] = s; p[(a + 1) % 3] = b; p[(a + 2) % 3] = c; n[a] = s; v.push(...p, ...n);
  }
  const P = (i) => { const o = [0, 0, 0]; for (let k = 0; k < 3; k++) o[k] = v[i * 6 + k] * (v[i * 6 + 3 + k] ? 1 : .8); return o; };
  const tri = (a, b, c, out) => {
    const A = P(a), n = cross(sub(P(b), A), sub(P(c), A)), m = [0, 1, 2].map((k) => A[k] + P(b)[k] + P(c)[k]);
    if (dot(n, m) < 0) out.push(a, c, b); else out.push(a, b, c);
  };
  for (let a = 0; a < 3; a++) for (const s of [-1, 1]) {
    const q = [id(a, s, -1, -1), id(a, s, 1, -1), id(a, s, 1, 1), id(a, s, -1, 1)];
    tri(q[0], q[1], q[2], flat); tri(q[0], q[2], q[3], flat);
  }
  const vert = (a, p) => id(a, p[a], p[(a + 1) % 3], p[(a + 2) % 3]);
  for (let a = 0; a < 3; a++) { // ребро між гранями b і c уздовж осі a
    const b = (a + 1) % 3, c = (a + 2) % 3;
    for (const sb of [-1, 1]) for (const sc of [-1, 1]) {
      const p0 = [0, 0, 0], p1 = [0, 0, 0]; p0[a] = -1; p1[a] = 1; p0[b] = p1[b] = sb; p0[c] = p1[c] = sc;
      tri(vert(b, p0), vert(b, p1), vert(c, p1), idx); tri(vert(b, p0), vert(c, p1), vert(c, p0), idx);
    }
  }
  for (const x of [-1, 1]) for (const y of [-1, 1]) for (const z of [-1, 1]) tri(vert(0, [x, y, z]), vert(1, [x, y, z]), vert(2, [x, y, z]), idx);
  return { v: new Float32Array(v), i: new Uint16Array([...flat, ...idx]), nFlat: flat.length };
}

function noiseTexture(n = 256) {
  // сходинки сітки й вага для кожного стовпця й рядка рахуються раз, а не для кожного пікселя
  const line = (f) => { const i0 = new Int32Array(n), i1 = new Int32Array(n), w = new Float64Array(n); for (let x = 0; x < n; x++) { const u = x / n * f, k = Math.floor(u), a = u - k; i0[x] = k % f; i1[x] = (k + 1) % f; w[x] = a * a * (3 - 2 * a); } return [i0, i1, w]; };
  const R = rng(91), lat = (fx, fy) => ({ fx, g: Float32Array.from({ length: fx * fy }, R), X: line(fx), Y: line(fy) });
  const add = (sum, { fx, g, X: [x0, x1, sx], Y: [y0, y1, sy] }, w) => { for (let y = 0, i = 0; y < n; y++) { const a = y0[y] * fx, b = y1[y] * fx, t = sy[y]; for (let x = 0; x < n; x++, i++) { const s = sx[x], p = g[a + x0[x]], q = g[b + x0[x]], u = p + (g[a + x1[x]] - p) * s, v = q + (g[b + x1[x]] - q) * s; sum[i] += (u + (v - u) * t) * w; } } };
  const L = { r: [[lat(4, 4), .46], [lat(8, 8), .27], [lat(17, 17), .16], [lat(40, 40), .11]], g: [[lat(64, 64), .45], [lat(128, 128), .55]], b: [[lat(3, 40), .4], [lat(5, 90), .35], [lat(2, 18), .25]] };
  const C = 13, pts = Array.from({ length: C * C }, () => [R(), R(), R()]), near = new Float64Array(27);
  const ch = [new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n), new Float32Array(n * n)];
  [L.r, L.g, L.b].forEach((l, k) => { const sum = new Float64Array(n * n); for (const [f, w] of l) add(sum, f, w); ch[k].set(sum); });
  // камінці: у кожній клітинці сітки дев'ять сусідів ті самі, збираємо їх раз
  for (let y = 0; y < n; y++) {
    const v = y / n * C, cy = Math.floor(v); let was = -1;
    for (let x = 0; x < n; x++) {
      const u = x / n * C, cx = Math.floor(u); let d1 = 9, d2 = 9, val = 0;
      if (cx !== was) { was = cx; let q = 0; for (let j = -1; j <= 1; j++) for (let k = -1; k <= 1; k++) { const p = pts[((cy + j + C) % C) * C + ((cx + k + C) % C)]; near[q++] = cx + k + p[0]; near[q++] = (cy + j + p[1] - v) * 1.7; near[q++] = p[2]; } }
      for (let q = 0; q < 27; q += 3) { const dx = near[q] - u, dy = near[q + 1], d = dx * dx + dy * dy; if (d < d1) { d2 = d1; d1 = d; val = near[q + 2]; } else if (d < d2) d2 = d; }
      ch[3][y * n + x] = val * .82 + .18 * Math.min(1, Math.sqrt(d2) - Math.sqrt(d1));
    }
  }
  const px = new Uint8Array(n * n * 4);
  ch.forEach((c, k) => { let a = 9, b = -9; for (const v of c) { if (v < a) a = v; if (v > b) b = v; } for (let i = 0; i < n * n; i++) px[i * 4 + k] = 255 * (c[i] - a) / (b - a); });
  return { n, px };
}

/** Соснова гілка: віяла гострих голок. R: глибина, G: відтінок, A: форма. Голки клином: їх видно й здалеку, коли картинка зменшена. */
function tuftTexture(n = 512) {
  const c = document.createElement('canvas'); c.width = c.height = n;
  const g = c.getContext('2d', { willReadFrequently: true }), R = rng(12), B = 27;
  for (let b = 0; b < B; b++) {
    const f = b / B, a0 = R() * 6.2832, rr = Math.sqrt(R()) * n * .33, bx = n / 2 + Math.cos(a0) * rr, by = n / 2 + Math.sin(a0) * rr * .92, hue = R(), dir = rr > n * .06 ? Math.atan2(by - n / 2, bx - n / 2) : -1.57, N = 13 + R() * 5 | 0;
    for (const deep of [1, 0]) for (let i = 0; i < N; i++) { // спершу темна тінь віяла, поверх світлі голки
      const a = dir + ((i + R() * .8) / N - .5) * 5.2, len = n * (.092 + R() * .066) * (deep ? 1.04 : 1), w = n * (.0066 + R() * .0034) * (deep ? 2.1 : 1), ex = bx + Math.cos(a) * len, ey = by + Math.sin(a) * len - len * .16, px = -Math.sin(a) * w, py = Math.cos(a) * w;
      const v = clamp(.12 + f * .42 + R() * .42 + (n / 2 - by) / n * .36), hex = (k) => `rgb(${255 * clamp(v * k) | 0},${255 * hue | 0},0)`; if (deep) g.fillStyle = hex(.22); else { const q = g.createLinearGradient(bx, by, ex, ey); q.addColorStop(0, hex(.35)); q.addColorStop(.45, hex(1)); q.addColorStop(1, hex(1.35)); g.fillStyle = q; } g.beginPath(); g.moveTo(bx + px, by + py); g.quadraticCurveTo((bx + ex) / 2 + px * .9, (by + ey) / 2 + py * .9 - len * .05, ex, ey); g.quadraticCurveTo((bx + ex) / 2 - px * .9, (by + ey) / 2 - py * .9 - len * .05, bx - px, by - py); g.fill();
    }
  }
  const px = g.getImageData(0, 0, n, n).data, out = new Uint8Array(px.length);
  for (let i = 0; i < px.length; i += 4) { const a = px[i + 3]; out[i] = a ? px[i] : 88; out[i + 1] = a ? px[i + 1] : 128; out[i + 3] = a; }
  return { n, px: out };
}

/** Далекий ліс: смуга сосен, що стикується сама із собою. R: світлість, G: стовбур, A: форма. Крони зібрані з тієї самої хвої. */
function* paintWoods(tf, W = 2048) { // порціями, щоб сторінка не завмирала
  const H = W / 4, R = rng(77), c = document.createElement('canvas'); c.width = W; c.height = H; const g = c.getContext('2d', { willReadFrequently: true });
  const src = document.createElement('canvas'); src.width = src.height = tf.n; src.getContext('2d').putImageData(new ImageData(new Uint8ClampedArray(tf.px), tf.n, tf.n), 0, 0);
  const stamps = [.42, .62, .82, 1.05].map((k) => { const s = document.createElement('canvas'), n = s.width = s.height = 96, q = s.getContext('2d', { willReadFrequently: true }); q.imageSmoothingQuality = 'high'; q.drawImage(src, 0, 0, n, n); const d = q.getImageData(0, 0, n, n); for (let i = 0; i < d.data.length; i += 4) { d.data[i] = Math.min(255, (40 + d.data[i] * .84) * k); d.data[i + 1] = 0; d.data[i + 2] = 0; } q.putImageData(d, 0, 0); return s; });
  const stamp = (x, y, s, k, sq = .72) => { const t = stamps[Math.max(0, Math.min(3, Math.round(k * 3)))]; for (const o of [-W, 0, W]) if (x + o > -s && x + o < W + s) g.drawImage(t, x + o - s / 2, y - s * sq / 2, s, s * sq); };
  const trunk = (x, y0, y1, w, lean, v) => { for (const o of [-W, 0, W]) { if (x + o < -40 || x + o > W + 40) continue; g.fillStyle = `rgb(${v},255,0)`; g.beginPath(); g.moveTo(x + o - w, y0); g.quadraticCurveTo(x + o - w * .8 + lean * .3, (y0 + y1) / 2, x + o + lean - w * .35, y1); g.lineTo(x + o + lean + w * .35, y1); g.quadraticCurveTo(x + o + w * .8 + lean * .3, (y0 + y1) / 2, x + o + w, y0); g.fill(); } };
  const n = 34, trees = Array.from({ length: n }, (_, i) => ({ x: (i + R() * .9) / n * W, h: H * (.62 + .34 * R()), k: R(), d: R() })).sort((a, b) => a.d - b.d);
  for (const { x, h, k } of trees) {
    const lean = (R() - .5) * H * .05, w = H * (.0075 + .006 * R()), top = H - h, low = .50 + .14 * R(), side = R() < .5 ? -1 : 1; trunk(x, H, top + h * .06, w, lean, 60 + 110 * k | 0);
    const m = 11 + R() * 7 | 0; for (let i = 0; i < m; i++) { const t = i / (m - 1), y = H - h * (low + (1 - low) * t), wide = H * (.115 * Math.pow(1 - t, .7) + .035) * (.7 + .6 * R()), at = x + lean * (.4 + .6 * t), s = i % 2 ? side : -side, cx = at + s * wide * (.25 + .75 * R()), lit = .2 + .5 * t + .3 * k;
      if (t < .8) { g.strokeStyle = 'rgb(70,255,0)'; g.lineWidth = Math.max(1, w * .45); for (const o of [-W, 0, W]) { g.beginPath(); g.moveTo(at + o, y + H * .03); g.quadraticCurveTo((at + cx) / 2 + o, y + H * .012, cx + o, y); g.stroke(); } }
      stamp(cx, y + H * .012, wide * 1.5, lit - .35, .62); stamp(cx + (R() - .5) * wide * .5, y - H * .008, wide * 1.25, lit, .6); if (R() < .6) stamp(at + (R() - .5) * wide * .6, y - H * .02, wide * 1.05, lit + .15, .7); }
    stamp(x + lean, top + H * .03, H * .10, .5 + .5 * k, .9); yield;
  }
  // підлісок: молоді сосни й кущі закривають низ
  for (let i = 0; i < 150; i++) { const x = R() * W, h = H * (.035 + .13 * R() * R() * R()), k = R(); for (let j = 0; j < 4; j++) stamp(x + (R() - .5) * h * .5, H - h * (.15 + .25 * j), h * (1.05 - .2 * j), .1 + .16 * j + .3 * k, .75); if (i % 8 === 7) yield; }
  { const q = g.createLinearGradient(0, H * .955, 0, H); q.addColorStop(0, 'rgba(58,0,0,0)'); q.addColorStop(.6, 'rgba(58,0,0,1)'); q.addColorStop(1, 'rgba(58,0,0,1)'); g.fillStyle = q; g.fillRect(0, H * .955, W, H * .045); } // низ суцільний, щоб край не тягнувся смужками
  return c;
}

const heightAt = (x, z) => {
  const r = Math.hypot(x - 4, z);
  return smooth(26, 52, r) * (Math.sin(x * .07 + 1.3) * Math.cos(z * .06) * .8 + Math.sin(x * .19 + z * .13) * .3) + smooth(55, 120, r) * 1.6 - .015;
};

// без цих програм дім не показати; решта (меблі, кімнатне світло) компілюється слідом, поки людина вже гортає
const FIRST = ['box0', 'boxZ', 'boxS', 'sky', 'ground', 'grass', 'trunk', 'trunkS', 'tuft', 'tuftS', 'glass'], POST = ['ao', 'blur', 'bright', 'gauss', 'comp'];
const LATER = ['mesh', 'box', 'meshZ', 'meshS', 'decal', 'cell', 'giD', 'giB', 'giS', 'boxW', 'clear'], SEASON = ['sign', 'snow', 'flake', 'smoke'];

export class World {
  constructor(canvas, q, quiet) {
    this.cv = canvas; this.q = q; this.quiet = quiet || (() => false); // quiet: на екрані йде ролик, відеокарту не займаємо
    const gl = this.gl = canvas.getContext('webgl2', LOOK(!q.post, q.keep));
    if (!gl) throw new Error('webgl2');
    this.half = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    if (!this.half) q.ao = false;
    this.par = gl.getExtension('KHR_parallel_shader_compile');
    this.off = {}; let o = 0; for (const [n, k] of FIELDS) { this.off[n] = o * 4; o += k; }
    this.ub = new Float32Array(o * 4);
    this.ubo = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferData(gl.UNIFORM_BUFFER, this.ub.byteLength, gl.DYNAMIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.ubo);
    this.P = {}; this.fly = []; this.deep = false; const src = sources(q);
    this.line = (q.post ? [...FIRST, ...POST] : [...FIRST]).map((n) => () => (this.P[n] = this.program(n, ...src[n]))); if (!this.quiet()) this.queueAll(); // під час ролика програми замовляємо по одній
    this.buildStatic(); this.props = new Props(this); this.sight = q.post ? null : new Sight(this); this.rooms = new RoomLight(this); this.env = new RoomEnv(this);
    const own = q.post ? LATER : LATER.filter((n) => !n.startsWith('gi')); this.spare = q.post ? null : LATER.filter((n) => n.startsWith('gi')).map((n) => [n, src[n]]);
    const job = (n) => ({ big: true, make: () => this.program(n, ...src[n]), ok() { w.P[n] = this.P; w.plug(this.P); if (!q.post) w.cold.push(n); } }), w = this;
    this.core = own; this.todo = [job('sign'), ...own.map(job), ...this.props.tasks(), ...SEASON.filter((n) => n !== 'sign').map(job)]; // вивіска перша: на майданчику її видно одразу
    // найважчі програми комп'ютер починає збирати разом із першими: поки видно картинку, ніхто не помітить
    if (q.post && !this.quiet()) for (let i = 0; i < 2; i++) { const j = this.todo.shift(); j.P = j.make(); this.fly.push(j); }
    this.time = 0; this.w = this.h = 0; this.cold = q.post ? [] : [...FIRST]; // що телефон ще жодного разу не малював
    this.maxSamples = q.post ? Math.min(4, gl.getParameter(gl.MAX_SAMPLES)) : 0;
    this.a2c = q.post ? this.maxSamples > 1 : gl.getParameter(gl.SAMPLES) > 1;
  }

  program(name, vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    const sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; });
    gl.linkProgram(p);
    return { p, sh, name, u: null };
  }
  built(P) { return !this.par || this.gl.getProgramParameter(P.p, this.par.COMPLETION_STATUS_KHR); }
  /** Програма скомпільована: перевіряємо й підключаємо текстури. */
  plug(P) {
    const gl = this.gl;
    if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error(`${P.name}: ${P.sh.map((s) => gl.getShaderInfoLog(s)).join('\n')} ${gl.getProgramInfoLog(P.p)}`);
    for (const [n, i] of [['Frame', 0], ['Mats', 1]]) { const b = gl.getUniformBlockIndex(P.p, n); if (b !== gl.INVALID_INDEX) gl.uniformBlockBinding(P.p, b, i); }
    gl.useProgram(P.p);
    P.u = (n) => (P.c ||= {})[n] ?? (P.c[n] = gl.getUniformLocation(P.p, n));
    const unit = { uNoise: 0, uShadow: 1, uTuft: 2, uDepth: 3, uTex: 4, uAO: 5, uGl: 6, uDet: 7, uArt: 8, uEnv: 9, uG0: 10, uG1: 11, uG2: 12, uG3: 13, uP0: 10, uP1: 11, uD0: 12, uD1: 13, uDec: 14, uVox: 15, uDat: 4, uRefl: 6, uTop: 5 };
    for (const n in unit) { const l = gl.getUniformLocation(P.p, n); if (l) gl.uniform1i(l, unit[n]); }
  }
  queueAll() { while (this.line.length) this.line.shift()(); }
  /** Чи готові програми, без яких дім не показати. */
  /** Далекий ліс малюємо шматочками, поки чекаємо на програми. */
  brush() {
    const gl = this.gl, t = performance.now(); let r; do { r = this.paint.next(); } while (!r.done && performance.now() - t < 7); if (!r.done) return; this.paint = null;
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tWoods); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, r.value); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.generateMipmap(gl.TEXTURE_2D);
  }
  ready() {
    if (this.ok) return true; if (this.paint) this.brush();
    if (this.line.length) { if (!this.quiet()) this.queueAll(); else if (performance.now() - (this.lt || 0) > 90) { this.line.shift()(); this.lt = performance.now(); } return false; }
    for (const k in this.P) if (!this.P[k].u && !this.built(this.P[k])) return false;
    for (const k in this.P) if (!this.P[k].u) { this.plug(this.P[k]); if (this.quiet()) return false; }
    return (this.ok = !this.paint);
  }
  /** Кімнатні програми й мікротекстури: по кілька за раз, щоб не забирати в телефона всі ядра. */
  later(big) {
    if (this.deep || this.quiet() || (big && !this.fly.some((j) => j.big) && !this.todo[0]?.big)) return; const t = performance.now();
    for (;;) { const i = this.fly.findIndex((j) => (!big || j.big) && (!j.when || j.when()) && this.built(j.P)); if (i < 0) break; this.fly.splice(i, 1)[0].ok(); if (performance.now() - t > 5) break; }
    while (this.fly.length < (big ? 1 : this.q.fly) && this.todo.length && (!big || this.todo[0].big)) { const j = this.todo.shift(); j.P = j.make(); this.fly.push(j); }
    if (!this.fly.length && !this.todo.length) this.deep = true;
  }

  /** Прогрів: відеокарта вперше малює матеріал довго, тож робимо це наперед, по одному й у невидимий буфер. Повертає, чи все прогріто. */
  heat() {
    const gl = this.gl, P = this.props; if (!this.cold.length) return true;
    const x = P.cells.find((c) => c.e.lod[1] || c.e.lod[0]), i = this.cold.findIndex((n) => x || !/^mesh|^clear|^decal/.test(n)); if (i < 0) return false;
    const n = this.cold.splice(i, 1)[0], sh = /S$/.test(n), k = (this.stove ||= this.oven());
    gl.bindFramebuffer(gl.FRAMEBUFFER, sh ? this.fShadow : k); gl.viewport(0, 0, 4, 4); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(!/glass|clear|decal|cell/.test(n)); if (sh) { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, 1, 1); this.key = null; }
    if (/glass|clear/.test(n)) { gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); } else if (n === 'decal') { gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); } if (/Z$|W$|^cell/.test(n)) gl.colorMask(false, false, false, false); if (n === 'tuft' && this.a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.use(n); const el = (v, c, one = 1) => { gl.bindVertexArray(v); gl.drawElementsInstanced(gl.TRIANGLES, c, gl.UNSIGNED_SHORT, 0, one); };
    if (n.startsWith('box')) el(this.box.vao, this.box.flat); else if (/^mesh|^clear/.test(n)) { const l = x.e.lod[1] ? 1 : 0; gl.bindVertexArray(P.vao(x, l)); gl.drawElementsInstanced(gl.TRIANGLES, 3, x.e.lod[l].type, 0, 1); }
    else if (n.startsWith('trunk')) el(this.trunk.vao, this.trunk.n); else if (n === 'grass') el(this.grass.vao, this.grass.n); else if (n === 'ground') { gl.bindVertexArray(this.ground.vao); gl.drawElements(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0); }
    else if (n.startsWith('tuft')) { gl.bindVertexArray(this.tuft.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 1); } else if (n === 'glass') { gl.bindVertexArray(this.glass.vao); gl.drawArrays(gl.TRIANGLES, 0, 3); }
    else if (n === 'decal') P.drawDecals(null, false); else { gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, n === 'cell' ? 36 : 3); }
    gl.disable(gl.SCISSOR_TEST); gl.disable(gl.BLEND); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.colorMask(true, true, true, true); gl.depthMask(true); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.flush();
    return !this.cold.length;
  }
  /** Програми, що рахують світло нового дому. Телефону вони потрібні, лише коли дім змінили, тож готуємо їх, поки ніхто нічого не чіпає. now: треба вже. */
  lights(now) {
    const gl = this.gl; if (!this.spare) return; if (!this.kits) { this.kits = this.spare.map(([n, s]) => this.program(n, ...s)); return; }
    const K = this.kits.find((k) => !k.u); if (K) { if (!this.built(K)) return; this.plug(K); if (now) { this.P[K.name] = K; return; }
      const f = gl.createFramebuffer(), T = [0, 1].map((i) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, 1, 1); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0 + i, gl.TEXTURE_2D, t, 0); return t; });
      gl.bindTexture(gl.TEXTURE_2D, null); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); gl.viewport(0, 0, 1, 1); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.empty); gl.useProgram(K.p); gl.drawArrays(gl.TRIANGLES, 0, 3); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f); T.forEach((t) => gl.deleteTexture(t)); gl.flush(); this.P[K.name] = K; }
    else this.spare = null;
  }
  /** Маленький буфер із тим самим згладжуванням, що й екран. */
  oven() {
    const gl = this.gl, f = gl.createFramebuffer(), s = gl.getParameter(gl.SAMPLES); gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    for (const [fmt, at] of [[gl.RGBA8, gl.COLOR_ATTACHMENT0], [gl.DEPTH_COMPONENT24, gl.DEPTH_ATTACHMENT]]) { const r = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, s, fmt, 4, 4); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, at, gl.RENDERBUFFER, r); }
    return f;
  }

  buf(data, target = this.gl.ARRAY_BUFFER, usage = this.gl.STATIC_DRAW) { const b = this.gl.createBuffer(); this.gl.bindBuffer(target, b); this.gl.bufferData(target, data, usage); return b; }
  attr(loc, n, stride, off, div = 0) { const gl = this.gl; gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, gl.FLOAT, false, stride * 4, off * 4); gl.vertexAttribDivisor(loc, div); }

  buildStatic() {
    const gl = this.gl, q = this.q, R = rng(5);
    // текстури
    const nz = noiseTexture(256), an = gl.getExtension('EXT_texture_filter_anisotropic');
    const tex = (unit, set) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); set(); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); return t; };
    this.tNoise = tex(0, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, nz.n, nz.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, nz.px));
    this.aniso = an?.TEXTURE_MAX_ANISOTROPY_EXT; if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, q.hq ? 8 : 3);
    const tf = tuftTexture(q.hq ? 512 : 256);
    this.tTuft = tex(2, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, tf.n, tf.n, 0, gl.RGBA, gl.UNSIGNED_BYTE, tf.px));
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    this.tWoods = tex(4, () => gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4))); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); this.paint = paintWoods(tf, q.hq ? 2048 : 1024);

    // бруси
    const box = chamferBox();
    this.box = { vao: gl.createVertexArray(), n: 0, all: box.i.length, flat: box.nFlat }; gl.bindVertexArray(this.box.vao);
    this.buf(box.v); this.attr(0, 3, 6, 0); this.attr(1, 3, 6, 3); this.buf(box.i, gl.ELEMENT_ARRAY_BUFFER);
    this.box.inst = this.buf(new Float32Array(20), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); for (let i = 0; i < 5; i++) this.attr(2 + i, 4, 20, i * 4, 1);
    // скло
    this.glass = { vao: gl.createVertexArray(), n: 0 }; gl.bindVertexArray(this.glass.vao);
    this.glass.b = this.buf(new Float32Array(8), gl.ARRAY_BUFFER, gl.DYNAMIC_DRAW); this.attr(0, 3, 8, 0); this.attr(1, 3, 8, 3); this.attr(2, 2, 8, 6);

    // земля
    const N = 96, S = 156, gv = [], gi = [];
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) {
      const f = (t) => { const s = t * 2 - 1; return S / 2 * s * (Math.abs(s) * .75 + .25); }, x = f(i / N), z = f(j / N), e = .6;
      gv.push(x, heightAt(x, z), z, ...norm([heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)]));
      if (i < N && j < N) { const a = j * (N + 1) + i; gi.push(a, a + N + 1, a + 1, a + 1, a + N + 1, a + N + 2); }
    }
    this.ground = { vao: gl.createVertexArray(), n: gi.length }; gl.bindVertexArray(this.ground.vao);
    this.buf(new Float32Array(gv)); this.attr(0, 3, 6, 0); this.attr(1, 3, 6, 3); this.buf(new Uint16Array(gi), gl.ELEMENT_ARRAY_BUFFER);

    // дерева
    const trees = [], tufts = [];
    const far = (x, z, d) => trees.every((t) => Math.hypot(t[0] - x, t[1] - z) > d);
    let guard = 0;
    while (trees.length < q.trees && guard++ < 9000) {
      const near = trees.length < q.trees * .45, a = R() * 6.2832 - 3.1416, r = near ? 17 + R() * 13 : 28 + R() * 40, x = Math.sin(a) * r + 2, z = Math.cos(a) * r - 1;
      // коридор для камери: спереду праворуч місце вільне
      if (a > -.42 && a < 1.75 && r < 47) continue;
      if (Math.abs(x) < 9 && z > -14 && z < 16) continue;
      if (!far(x, z, near ? 3.4 : 4.4)) continue;
      trees.push([x, z, r]);
    }
    this.trees = trees;
    const tr = [];
    for (const [x, z, r] of trees) {
      const y = heightAt(x, z), H = 14.5 + R() * 7.5, rd = .13 + H * .0062 + R() * .05, s = R() * .98, lx = (R() - .5) * 1.6, lz = (R() - .5) * 1.6;
      tr.push(x, y - .1, z, s, H, rd, lx, lz, x, z);
      const close = r < 36, clouds = close ? 11 + (R() * 5 | 0) : 8, per = close ? q.tuftsNear : q.tuftsFar, c0 = .46 + R() * .14, wide = 1.7 + H * .095;
      for (let c = 0; c < clouds; c++) {
        const f = c / (clouds - 1), py = c0 + (1 - c0) * f, a = c * 2.4 + s * 6 + (R() - .5), prof = Math.sin(Math.min(1, (1 - f) * .9 + .16) * 1.75), rr = wide * prof * (.4 + R() * .62) * (c === clouds - 1 ? .08 : 1);
        const cx = x + lx * py * py + Math.cos(a) * rr, cz = z + lz * py * py + Math.sin(a) * rr, cy = y + H * py + .35, cs = (close ? .95 : 1.35) * (.7 + R() * .75) * (1 - f * .3);
        if (close && q.hq && c < clouds - 1) { const pb = py - .045 - R() * .03, bx = x + lx * pb * pb, bz = z + lz * pb * pb, by = y - .1 + H * pb; tr.push(bx, by, bz, 1.001 + s, cy - by - .1, .035 + rd * .16 * (1 - f * .6), cx - bx, cz - bz, x, z); }
        for (let k = 0; k < per; k++) {
          const u = R() * 2 - 1, th = R() * 6.2832, m = Math.sqrt(1 - u * u), w = Math.cbrt(R()), nx = m * Math.cos(th), nz2 = m * Math.sin(th);
          const n = norm([nx, u * .8 + .5, nz2]), ao = clamp(.3 + .42 * w + .26 * u, .22, 1);
          tufts.push(cx + nx * w * cs * 1.6, cy + u * w * cs * .62, cz + nz2 * w * cs * 1.6, (close ? .74 : 1.2) * (.7 + R() * .6), n[0] * ao, n[1] * ao, n[2] * ao, R(), x, z);
        }
      }
    }
    // підлісок
    for (let i = 0; i < q.bushes; i++) {
      const a = R() * 6.2832 - 3.1416, r = 17 + R() * 32, x = Math.sin(a) * r + 2, z = Math.cos(a) * r;
      if (a > -.3 && a < 1.7 && r < 40) continue;
      const y = heightAt(x, z), h = .5 + R() * 1.5, n = 5 + (h * 6 | 0);
      for (let k = 0; k < n; k++) { const f = k / n, w = (1 - f) * h * .42, th = R() * 6.28, nn = norm([Math.cos(th), .9, Math.sin(th)]), ao = .4 + .6 * f; tufts.push(x + Math.cos(th) * w, y + .12 + f * h, z + Math.sin(th) * w, .3 + h * .17, nn[0] * ao, nn[1] * ao, nn[2] * ao, R(), x, z); }
    }
    const sides = 7, rings = 7, tv = [], ti = [];
    for (let j = 0; j <= rings; j++) for (let i = 0; i < sides; i++) { const a = i / sides * 6.2832; tv.push(Math.cos(a), Math.pow(j / rings, 1.5), Math.sin(a)); if (j < rings) { const p = j * sides + i, p2 = j * sides + (i + 1) % sides; ti.push(p, p + sides, p2, p2, p + sides, p2 + sides); } }
    this.trunk = { vao: gl.createVertexArray(), n: ti.length, k: tr.length / 10 }; gl.bindVertexArray(this.trunk.vao);
    this.buf(new Float32Array(tv)); this.attr(0, 3, 3, 0); this.buf(new Uint16Array(ti), gl.ELEMENT_ARRAY_BUFFER);
    this.buf(new Float32Array(tr)); this.attr(1, 4, 10, 0, 1); this.attr(2, 4, 10, 4, 1); this.attr(3, 2, 10, 8, 1);
    this.tuft = { vao: gl.createVertexArray(), k: tufts.length / 10 }; gl.bindVertexArray(this.tuft.vao);
    this.buf(new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1])); this.attr(0, 2, 2, 0);
    this.buf(new Float32Array(tufts)); this.attr(1, 4, 10, 0, 1); this.attr(2, 4, 10, 4, 1); this.attr(3, 2, 10, 8, 1);

    // трава: жмуток із кількох вигнутих травинок
    const bl = [], bi = [], B = q.blades;
    for (let b = 0; b < B; b++) {
      const a = R() * 6.28, d = Math.sqrt(R()) * .2, ang = R() * 6.28, h = .055 + R() * .075, bend = .25 + R() * .9, sh = R(), o = bl.length / 8;
      for (const t of [0, .5]) for (const s of [-1, 1]) bl.push(Math.cos(a) * d, Math.sin(a) * d, t, s, ang, h, bend, sh);
      bl.push(Math.cos(a) * d, Math.sin(a) * d, 1, 0, ang, h, bend, sh);
      bi.push(o, o + 1, o + 2, o + 2, o + 1, o + 3, o + 2, o + 3, o + 4);
    }
    const gr = [];
    for (let i = 0; i < q.grass; i++) {
      // густіше там, куди дивиться камера
      const w = i % 9 < 7, front = R() < .82, a = front ? -.75 + R() * 2.55 : R() * 6.2832, r = w ? 4 + Math.sqrt(R()) * 18.5 : 17 + Math.sqrt(R()) * 20, x = Math.sin(a) * r + (w ? 1.5 : 4), z = Math.cos(a) * r;
      gr.push(x, heightAt(x, z), z, R(), .7 + R() * .6, R() * 6.2832);
    }
    this.grass = { vao: gl.createVertexArray(), n: bi.length, k: q.grass }; gl.bindVertexArray(this.grass.vao);
    this.buf(new Float32Array(bl)); this.attr(0, 4, 8, 0); this.attr(1, 4, 8, 4); this.buf(new Uint16Array(bi), gl.ELEMENT_ARRAY_BUFFER);
    this.buf(new Float32Array(gr)); this.attr(2, 4, 6, 0, 1); this.attr(3, 2, 6, 4, 1);
    this.empty = gl.createVertexArray();
    gl.bindVertexArray(null);

    // карта тіней
    const n = q.shadow;
    this.tShadow = gl.createTexture(); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.tShadow);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT24, n, n);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.fShadow = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShadow);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tShadow, 0); gl.drawBuffers([gl.NONE]);
    // карта висот згори: за нею видно, куди падає сніг. До першої зими вона порожня
    this.topN = q.post ? 1024 : 512; this.tTop = gl.createTexture(); gl.activeTexture(gl.TEXTURE5); gl.bindTexture(gl.TEXTURE_2D, this.tTop); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.DEPTH_COMPONENT16, this.topN, this.topN);
    for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE], [gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.fTop = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.fTop); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, this.tTop, 0); gl.drawBuffers([gl.NONE]); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.drift = { vao: gl.createVertexArray(), n: 0 }; gl.bindVertexArray(this.drift.vao); this.drift.b = this.buf(new Float32Array(10)); this.attr(0, 4, 10, 0); this.attr(1, 3, 10, 4); this.attr(2, 3, 10, 7); this.drift.i = this.buf(new Uint16Array(3), gl.ELEMENT_ARRAY_BUFFER); gl.bindVertexArray(null);
  }

  setHouse(h) {
    const gl = this.gl; this.house = h;
    gl.bindVertexArray(null);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.box.inst); gl.bufferData(gl.ARRAY_BUFFER, h.boxes, gl.STATIC_DRAW); this.box.n = h.count;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.glass.b); gl.bufferData(gl.ARRAY_BUFFER, h.glass, gl.STATIC_DRAW); this.glass.n = h.glass.length / 8;
    const u = this.ub, O = this.off;
    u.fill(0, O.uV0, O.uRect + 24);
    h.vols.forEach((v, i) => {
      u.set([v.x, v.z, Math.cos(v.yaw), Math.sin(v.yaw)], O.uV0 + i * 4); u.set([v.S / 2, v.L / 2, v.Yt, v.tan], O.uV1 + i * 4); u.set([v.zg, 0, 0, 1], O.uV2 + i * 4);
    });
    h.panes.forEach((p, i) => { u.set([...p.p, p.big ? 30 : 2.2 * p.a], O.uWp + i * 4); u.set([...p.n, p.big ? 11 : 1.8], O.uWn + i * 4); });
    const nv = h.vols.length, rc = [h.rects[0], nv > 1 ? h.rects[1] : [0, 0, 0, 0], ...h.rects.slice(nv)];
    rc.slice(0, 6).forEach((r, i) => u.set(r, O.uRect + i * 4));
    u.set(h.plot, O.uPlot); this.props.set(h.props, h.spaces); this.sight?.set(h.spaces); this.rooms.ask4(h); this.env.reset(); this.key = this.topKey = null; this.drift.of = null;
  }
  /** Прибрати чи повернути меблі: перелаштовує світло. Поки попереднє ще рахується, повертає false. */
  furnish(bare) { if (!this.q.post && this.spare) return false; /* телефон збирає програми світла лише в паузі, без завмирань */ return this.rooms.swap(bare ? emptied(this.house) : this.house); }
  /** Малюнок для вивісок на майданчику. */
  poster(cv) { const gl = this.gl; this.tSign ||= gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tSign); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, cv); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso, 8); gl.bindTexture(gl.TEXTURE_2D, null); }
  /** Зима: пласт снігу під цей дім і карта висот. Рахуються, лише коли сніг справді потрібен. */
  winter(s) {
    const gl = this.gl, u = this.ub, O = this.off, H = this.house, E = H.radius + 9.5;
    if (this.drift.of !== H) { this.drift.of = H; const m = snowMesh(H); gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.drift.b); gl.bufferData(gl.ARRAY_BUFFER, m.v, gl.STATIC_DRAW); gl.bindVertexArray(this.drift.vao); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.drift.i); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, m.i, gl.STATIC_DRAW); gl.bindVertexArray(null); this.drift.n = m.i.length; }
    const k = [s.T, this.rich && this.props.ready, (s.bare || 0) === 1].join(); if (this.topKey === k) return; this.topKey = k;
    const keep = [u.slice(O.uSVP, O.uSVP + 16), u.slice(O.uAnim, O.uAnim + 4)], e = 1 / (2 * E);
    u.fill(0, O.uSVP, O.uSVP + 16); u[O.uSVP] = e; u[O.uSVP + 9] = e; u[O.uSVP + 6] = -.05; u[O.uSVP + 12] = .5 - H.center[0] * e; u[O.uSVP + 13] = .5 - H.center[2] * e; u[O.uSVP + 14] = .9; u[O.uSVP + 15] = 1; u[O.uAnim + 1] = 0; const ex = u[O.uEx]; u[O.uEx] = 0; this.sendUbo(); u[O.uEx] = ex;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fTop); gl.viewport(0, 0, this.topN, this.topN); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    this.use('boxS'); gl.bindVertexArray(this.box.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.box.flat, gl.UNSIGNED_SHORT, 0, s.T >= 1 ? H.core : this.box.n);
    if (this.rich && s.T > .9) { this.use('meshS'); this.props.drawShadow(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); u.set(keep[0], O.uSVP); u.set(keep[1], O.uAnim); u.set([H.center[0], H.center[2], e], O.uTopo);
  }
  /** Чи є вже все для кімнат: програми, мікротекстури й меблі. */
  get rich() { return this.q.post ? this.deep && this.props.once : this.props.once && !this.cold.length && this.core.every((n) => this.P[n]?.u); } // телефон не чекає дрібного малюнка тканин і дерева: він доходить у паузах
  /** Чи ще щось готується (програми, моделі, світло). */
  busy() { return !this.deep || !!this.cold.length || !this.props.ready || !!this.rooms.pend || !!this.rooms.jobs.length || !!this.rooms.next; }
  /** Чи виглядає сцена так, як має: тоді нею можна заступити картинку. */
  get shown() { return this.rich && this.deep && this.props.ready && (!this.rooms.on || this.rooms.ready); }

  resize(w, h) {
    w = Math.max(2, Math.round(w)); h = Math.max(2, Math.round(h));
    if (w === this.w && h === this.h) return;
    this.w = w; this.h = h; this.cv.width = w; this.cv.height = h;
    if (!this.q.post) return;
    const gl = this.gl, S = this.maxSamples;
    for (const k of this.fbo || []) { gl.deleteFramebuffer(k.f); k.t && gl.deleteTexture(k.t); k.d && gl.deleteTexture(k.d); k.rc && gl.deleteRenderbuffer(k.rc); k.rd && gl.deleteRenderbuffer(k.rd); }
    this.fbo = [];
    const T = (fmt, bf, type, ww, hh, filt) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, ww, hh, 0, bf, type, null); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, filt); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); return t; };
    const mk = () => { const k = { f: gl.createFramebuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, k.f); this.fbo.push(k); return k; };
    const ms = this.ms = mk();
    ms.rc = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, ms.rc); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, gl.RGBA8, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.rc);
    ms.rd = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, ms.rd); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, S, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ms.rd);
    const rs = this.rs = mk();
    rs.t = T(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, w, h, gl.LINEAR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, rs.t, 0);
    rs.d = T(gl.DEPTH_COMPONENT24, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, w, h, gl.NEAREST); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, rs.d, 0);
    const small = (ww, hh, hf) => { const k = mk(); k.w = Math.max(1, ww | 0); k.h = Math.max(1, hh | 0); k.t = hf ? T(gl.RGBA16F, gl.RGBA, gl.HALF_FLOAT, k.w, k.h, gl.LINEAR) : T(gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, k.w, k.h, gl.LINEAR); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, k.t, 0); return k; };
    if (this.q.ao) { this.a1 = small(w / 2, h / 2, true); this.a2 = small(w / 2, h / 2, true); }
    this.g1 = small(w / 4, h / 4); this.g2 = small(w / 4, h / 4); this.g3 = small(w / 10, h / 10); this.g4 = small(w / 10, h / 10);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /** Позначка в черзі відеокарти: за нею видно, скільки малювався кадр. */
  mark() { const gl = this.gl; if (this.sync) gl.deleteSync(this.sync); this.sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0); gl.flush(); }
  /** Мілісекунди на останній позначений кадр; null, поки він ще малюється. */
  cost() { const gl = this.gl; if (this.sync) { if (gl.getSyncParameter(this.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return null; gl.deleteSync(this.sync); this.sync = null; this.took = performance.now() - this.t1; } return this.took || 0; }
  use(n) { this.gl.useProgram(this.P[n].p); return this.P[n]; }
  sendUbo() { const gl = this.gl; gl.bindBuffer(gl.UNIFORM_BUFFER, this.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, this.ub); }

  /** Екранна точка для підпису: [x, y] у частках екрана або null, якщо позаду. */
  project(p) {
    const m = this.vp; if (!m) return null;
    const w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; if (w < .2) return null;
    return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * .5 + .5, .5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * .5, w];
  }

  /** Час доби: сонце, небо, туман. */
  sky(day, night, eye = 0, s = null) {
    const u = this.ub, O = this.off; let d = dayAt(day); if (s?.sunK > 0) d = blendSky(d, sunAt(DAY, s.hour, s.win || 0), s.sunK); if (s?.win > 0) d = frost(d, s.win);
    const az = d.az * Math.PI / 180, el = d.el * Math.PI / 180, sun = [Math.sin(az) * Math.cos(el), Math.sin(el), Math.cos(az) * Math.cos(el)];
    u.set([...sun, 2.1 / this.q.shadow], O.uSun); u.set([...d.sun, d.exp * mix(1, this.ex || 1, eye)], O.uSunC); u.set([...d.zen, night], O.uZen); u.set([...d.hor, d.fog * mix(1, .6, eye * (1 - night))], O.uHor); u.set([...d.glow, d.cloud], O.uGlow); u.set([...d.amb, d.tight], O.uAmb); u.set([...d.gnd, eye], O.uGnd);
    return { sun, d };
  }
  /** Звідки дивимось. */
  view(pos, V, PM, w, h) { const u = this.ub, O = this.off, vp = mul(PM, V.m); u.set(vp, O.uVP); u.set(invert(vp), O.uIVP); u.set(pos, O.uCam); u.set([w, h, 1 / w, 1 / h], O.uScr); u.set([...V.x, 0], O.uRight); u.set([...V.y, this.wane || 0], O.uUp); return vp; }
  /** Межі кімнати для відбиттів. */
  envUbo(on) { const u = this.ub, O = this.off, e = this.env, r = e.ok && on ? e.now : null; if (r) { u.set([...r.a, 1], O.uE0); u.set([...r.b, Math.log2(e.size) - 1.2], O.uE1); u.set([...r.c, 0], O.uEc); } else u.set([0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], O.uE0); }

  /** Підготовка між кадрами: програми, меблі, кімнатне світло. Іде й тоді, коли сцени ще не видно. */
  prep(s) {
    const u = this.ub, O = this.off, H = this.house, q = this.q, G = this.rooms, early = !s.live, now = performance.now(), dt = Math.min(.1, (now - (this.t0 || now)) / 1000); this.t0 = now;
    // поки палець веде сторінку, відеокарта потрібна кадрам: готуємо лише потроху, а в паузах наздоганяємо
    const hold = !q.post && s.live && s.moving, need = s.T > .86 || s.eye > 0 || s.near;
    if (!hold) { this.later(); if (this.ok) this.heat(); this.props.step(early ? 24 : s.rush ? 9 : s.eye > 0 || s.near ? 7 : 4); }
    else if (now - (this.tick || 0) > (need ? 60 : 160)) { this.tick = now; if (this.cold.length && this.turn & 1) this.heat(); else this.later(true); this.props.step(need ? 3 : 1); } else this.props.order();
    G.wake?.(); this.common(s); if (!G.on || !G.V) return; const P = this.P;
    if (this.spare && (G.jobs.length || (this.rich && G.ready && s.rest > 2500 && !s.show))) this.lights(!!G.jobs.length);
    if (!hold && G.jobs.length && P.giS?.u && P.giD?.u && P.giB?.u) { u.set([0, 0, 0, 0], O.uE0); G.step(early ? q.gi * 3 : s.rush ? q.gi * 2 : q.gi, (day) => { this.sky(day ? 1.62 : 3, day ? 0 : 1); this.sendUbo(); }); }
    if (this.wane === undefined && this.rich) this.wane = early || s.T < .9 ? 0 : 1; else if (this.wane > 0) this.wane = Math.max(0, this.wane - dt / .8);
    G.read(); if (G.ready && (q.post ? this.deep : this.rich)) G.fade = Math.min(1, G.fade + (early ? 1 : dt * 2.2));
  }
  /** Спільне для всіх проходів: момент будівництва, дах, ліс перед домом. */
  common(s) { const u = this.ub, O = this.off, H = this.house; u.set([s.T, s.lift || 0, s.grow ?? smooth(.905, .985, s.T), smooth(.6, .68, s.T) * (1 - smooth(0, .5, s.lift || 0)) * (1 - smooth(0, .5, s.ex || 0))], O.uAnim); u.set([s.calm ? 1 : 0, s.clear ? H.radius : 0, H.center[0], H.center[2]], O.uMisc); u[O.uCam + 3] = s.time; u.set([s.win || 0, s.win > 0 ? smooth(.02, .3, s.win) * (s.fall ?? 1) : 0, s.floor || 0, s.wall || 0], O.uWin); this.bare = u[O.uTopo + 3] = s.bare || 0; u[O.uEx] = s.ex || 0; }

  render(s) {
    const gl = this.gl, u = this.ub, O = this.off, H = this.house, q = this.q, G = this.rooms, dt = Math.min(.1, (performance.now() - (this.t1 || 0)) / 1000); this.t1 = performance.now(); this.common(s);
    if (G.on && G.V) { const g = G.old || G, n = g.n, k = g.s; u.set([...g.V.O, k * 1.02], O.uGo); u.set([1 / (n[0] * k), 1 / (n[1] * k), 1 / (n[2] * k), G.ready ? G.fade * smooth(.9, .955, s.T) : 0], O.uGs); }
    // око звикає до кімнати: темніша кімната здається світлішою, перехід плавний
    { const p = s.cam.pos, q = this.at || p, jump = Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) > 1.2; this.at = [...p]; let want = 1.75; if (G.ready && s.eye > 0) { const r = this.env.room(p) || H.spaces.reduce((a, b) => (Math.hypot(a.c[0] - p[0], a.c[2] - p[2]) < Math.hypot(b.c[0] - p[0], b.c[2] - p[2]) ? a : b)); if (r.L) { const f = (l, t, a, b) => clamp(Math.pow(t / Math.max(l, .004), .82), a, b); want = mix(f(r.L[0], .62, .9, 7), f(r.L[1], .175, .30, 1.5), s.night); } } this.ex = jump || !this.ex ? want : this.ex + (want - this.ex) * (1 - Math.exp(-dt * 1.9)); if (G.ready && G.fade < 1) this.ex = mix(1.75, want, G.fade); }
    const { sun, d } = this.sky(s.day, s.night, s.eye || 0, s);
    const cam = s.cam, asp = this.w / this.h, fov = cam.fov * Math.PI / 180, near = s.eye > 0 ? .05 : .12, farZ = 340, sx = cam.shift?.[0] || 0, sy = cam.shift?.[1] || 0;
    const V = look(cam.pos, cam.tgt), PM = persp(fov, asp, near, farZ, sx, sy);
    // тінь: ортокамера сонця навколо будинку
    const E = H.radius + 9.5, c = [H.center[0], 2, H.center[2]], LV = look([c[0] + sun[0] * 70, c[1] + sun[1] * 70, c[2] + sun[2] * 70], c), svp = mul(BIAS, mul(ortho(E, 8, 135), LV.m));
    u.set(svp, O.uSVP);
    const lamps = this.lamps(cam.pos); lamps.forEach((l, i) => { u.set([l.p[0], l.p[1] + (l.up || 0) * (s.lift || 0), l.p[2], l.c], O.uLp + i * 4); u.set(l.fire ? [1, .34, .1, 0] : [1, .62, .32, 0], O.uLc + i * 4); });

    gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.depthMask(true); gl.disable(gl.CULL_FACE);
    if (s.win > 0) this.winter(s);
    // --- прохід тіней. Коли дім і сонце на місці, у карті рухається лише листя, тож щокадру її не перемальовуємо
    const k = this.key, still = k && k[0] === s.T && k[1] === s.lift && k[2] === s.day && k[3] === H && k[4] === s.calm && k[5] === (s.sunK || 0) * 100 + (s.hour || 0) && k[6] === (s.win || 0) && k[7] === (s.bare || 0) && k[8] === (s.ex || 0) && !(this.props.fresh && this.rich);
    this.turn = (this.turn || 0) + 1;
    // телефон у русі оновлює тіні через кадр, а з меблями раз на чотири; щойно рух спиниться, малює точно
    if (!still && !q.post && s.moving && k && k[3] === H && Math.abs(s.T - k[0]) < .02 && Math.abs(s.day - k[2]) < .08 && this.turn % (s.T > .9 ? 4 : 2)) u.set(this.svp, O.uSVP);
    else if (!still || (q.post && this.turn % 3 === 0)) {
      this.key = [s.T, s.lift, s.day, H, s.calm, (s.sunK || 0) * 100 + (s.hour || 0), s.win || 0, s.bare || 0, s.ex || 0]; this.svp = svp;
      u.set([...LV.x, 0], O.uRight); u.set([...LV.y, 0], O.uUp); this.sendUbo();
      this.shadows(d.sun[0] > .2);
    }
    // --- відбиття кімнати: одна грань за кадр
    if (this.env.step(s)) this.sky(s.day, s.night, s.eye || 0, s);

    // --- основний прохід
    const seen = s.T > .99 && this.half && this.rich ? this.mirror(s, cam.pos, V, PM, fov) : false;
    this.envUbo(1); const vp = this.vp = this.view(cam.pos, V, PM, this.w, this.h); this.ivp = invert(vp); this.sendUbo();
    this.scene(s, q.post ? this.ms.f : null, this.w, this.h, cam.pos, vp, fov, this.a2c);
    if (seen) { gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null); u.fill(0, O.uMir, O.uMir + 4); }
    if (q.post) this.post(near, farZ, fov, asp, sx, sy, s);
  }

  /** Дзеркало поруч: малюємо кімнату з відбитого місця ока, лише в межах скла. Повертає, чи є що показати. */
  mirror(s, eye, V, PM, fov) {
    const gl = this.gl, u = this.ub, O = this.off, vp = mul(PM, V.m), here = this.env.room(eye); let best = null;
    for (const p of this.house.props) {
      if (p.m !== 'mirror') continue; const n = [2 * p.q[1] * p.q[3], 0, 1 - 2 * p.q[1] * p.q[1]], c = p.p.map((v, i) => v + n[i] * .0352), d = dot(n, c), far = Math.hypot(...sub(eye, c)); if (dot(n, eye) - d < .03 || far > 7 || (best && far > best.far)) continue;
      const r = this.env.room(c.map((v, i) => v + n[i] * .3)); if (r !== here && far > 4) continue;
      const w = (p.a?.w || .9) / 2, h = (p.a?.h || .8) / 2, b = [1, -1, 1, -1]; let cut = false;
      for (const [x, y] of [[-w, -h], [w, -h], [-w, h], [w, h]]) { const P = [c[0] + n[2] * x, c[1] + y, c[2] - n[0] * x], q = vp[3] * P[0] + vp[7] * P[1] + vp[11] * P[2] + vp[15]; if (q < .05) { cut = true; break; } const X = (vp[0] * P[0] + vp[4] * P[1] + vp[8] * P[2] + vp[12]) / q, Y = (vp[1] * P[0] + vp[5] * P[1] + vp[9] * P[2] + vp[13]) / q; b[0] = Math.min(b[0], X); b[1] = Math.max(b[1], X); b[2] = Math.min(b[2], Y); b[3] = Math.max(b[3], Y); }
      if (cut) b.splice(0, 4, -1, 1, -1, 1); for (let i = 0; i < 4; i++) b[i] = clamp(b[i], -1, 1); if (b[1] - b[0] < .004 || b[3] - b[2] < .004) continue; best = { n, d, far, b };
    }
    if (!best) return false; const { n, d, b } = best, k = this.q.post ? 1 : s.sharp ? .7 : .6, W = Math.max(2, Math.round(this.w * k)), H = Math.max(2, Math.round(this.h * k)), slot = this.q.post || !s.sharp ? 0 : 1, m = (this.mir ||= [])[slot] ||= { f: gl.createFramebuffer(), rb: gl.createRenderbuffer() };
    gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, null);
    if (m.w !== W || m.h !== H) { if (m.t) gl.deleteTexture(m.t); m.t = gl.createTexture(); m.w = W; m.h = H; gl.bindTexture(gl.TEXTURE_2D, m.t); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, W, H); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v); gl.bindTexture(gl.TEXTURE_2D, null); gl.bindRenderbuffer(gl.RENDERBUFFER, m.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, W, H); gl.bindFramebuffer(gl.FRAMEBUFFER, m.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, m.t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, m.rb); }
    // віддзеркалений огляд; ближня площина лежить на самому склі, тож стіна за ним не заважає
    const R = new Float32Array([1 - 2 * n[0] * n[0], 0, -2 * n[0] * n[2], 0, 0, 1, 0, 0, -2 * n[0] * n[2], 0, 1 - 2 * n[2] * n[2], 0, 2 * d * n[0], 0, 2 * d * n[2], 1]), A = mul(V.m, R), flip = (v) => { const q = 2 * dot(n, v); return v.map((x, i) => x - q * n[i]); }, e2 = eye.map((v, i) => v - 2 * (dot(n, eye) - d) * n[i]);
    const C = [0, 1, 2].map((r) => A[r] * n[0] + A[4 + r] * n[1] + A[8 + r] * n[2]); C.push(-dot(C, [A[12], A[13], A[14]]) - d - .003); const Q = PM.slice(), q = [(Math.sign(C[0]) + Q[8]) / Q[0], (Math.sign(C[1]) + Q[9]) / Q[5], -1, (1 + Q[10]) / Q[14]], t = 2 / (C[0] * q[0] + C[1] * q[1] + C[2] * q[2] + C[3] * q[3]); Q[2] = C[0] * t; Q[6] = C[1] * t; Q[10] = C[2] * t + 1; Q[14] = C[3] * t;
    this.envUbo(1); const vp2 = this.view(e2, { m: A, x: flip(V.x), y: flip(V.y) }, Q, W, H); u[O.uEc + 3] = 1; this.sendUbo();
    const x0 = Math.floor((b[0] * .5 + .5) * W) - 1, y0 = Math.floor((b[2] * .5 + .5) * H) - 1; gl.enable(gl.SCISSOR_TEST); gl.scissor(Math.max(0, x0), Math.max(0, y0), Math.ceil((b[1] - b[0]) * .5 * W) + 3, Math.ceil((b[3] - b[2]) * .5 * H) + 3);
    this.scene(s, m.f, W, H, e2, vp2, fov, false, 2); gl.disable(gl.SCISSOR_TEST); u[O.uEc + 3] = 0; u.set([...n, d], O.uMir); gl.activeTexture(gl.TEXTURE6); gl.bindTexture(gl.TEXTURE_2D, m.t); return true;
  }

  /** Вісім ламп, найближчих до глядача: лише для відблисків і запасного світла. */
  lamps(p) { const L = this.bare > .5 ? emptied(this.house).lamps : this.house.lamps; if (L.length <= 8) return L; const D = (l) => Math.hypot(l.p[0] - p[0], l.p[1] - p[1], l.p[2] - p[2]); return [...L].sort((a, b) => D(a) - D(b)).slice(0, 8); }

  /** Грань куба відбиттів: та сама сцена з центра кімнати, у чесній яскравості без тонування. */
  cubeFace(s, c, D, U, n, fb) {
    const u = this.ub, O = this.off, V = look(c, [c[0] + D[0], c[1] + D[1], c[2] + D[2]], U), PM = persp(Math.PI / 2, 1, .05, 340, 0, 0), vp = this.view(c, V, PM, n, n); this.envUbo(0); u[O.uEc + 3] = 1; this.sendUbo(); this.scene(s, fb, n, n, c, vp, Math.PI / 2, false, true); u[O.uEc + 3] = 0;
  }

  /** Усе, що видно, у вказаний буфер. lite: для відбиттів, без трави й дрібниць. */
  scene(s, fb, w, h, eye, vp, fov, a2c, lite) {
    const gl = this.gl, P = this.props, q = this.q, H = this.house; gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.viewport(0, 0, w, h); gl.disable(gl.BLEND); gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    // спершу дешевий прохід глибини для стін і меблів, і аж потім важкі шейдери там, де поверхню справді видно
    const wing = this.house.wing, pre = lite !== true && (!wing || !!this.P.boxW?.u), rich = this.rich && s.T > .9, n = s.T >= 1 && !(s.lift > 0) && !(s.ex > 0) ? this.house.core : this.box.n;
    const go = () => { if (!lite) gl.enable(gl.CULL_FACE); gl.bindVertexArray(this.box.vao); gl.drawElementsInstanced(gl.TRIANGLES, lite ? this.box.flat : this.box.all, gl.UNSIGNED_SHORT, 0, n); gl.disable(gl.CULL_FACE); };
    if (rich) {
      const R = (i, g) => { const v = [0, 1, 2, 3].map((k) => vp[k * 4 + 3] + g * vp[k * 4 + i]), l = Math.hypot(v[0], v[1], v[2]) || 1; return v.map((x) => x / l); };
      // телефон: закриті кімнати, дрібниці вдалині й сусідні кімнати у відбиттях не малюємо
      const seen = !this.sight ? null : lite === 2 ? null : lite ? H.spaces.map((r) => r === this.env.cur) : this.sight.read(eye);
      P.collect(eye, [R(0, 1), R(0, -1), R(1, 1), R(1, -1)], Math.tan(fov / 2), { lod: lite === 2 ? q.lod * .8 : lite ? .001 : q.lod, seen, min: q.post ? 0 : .0036 });
    }
    if (pre) { gl.colorMask(false, false, false, false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(0, 2); this.use(wing ? 'boxW' : 'boxZ'); go(); if (rich) { if (this.sight && !lite) this.sight.ask(); this.use('meshZ'); P.draw(); } gl.disable(gl.POLYGON_OFFSET_FILL); gl.colorMask(true, true, true, true); }
    if (rich) { this.use('mesh'); if (pre) gl.depthMask(false); P.draw(0); gl.depthMask(true); if (a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); P.draw(1); if (a2c) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); }
    if (pre) gl.depthMask(false); this.use(this.rich ? 'box' : 'box0'); go(); gl.depthMask(true);
    if (rich) { gl.enable(gl.BLEND); gl.blendFunc(gl.ZERO, gl.SRC_COLOR); gl.depthMask(false); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-1, -2); this.use('decal'); P.drawDecals(this.sight && !lite ? this.sight.list : null, !q.post && !(s.eye > .02) && !(s.lift > 0)); gl.disable(gl.POLYGON_OFFSET_FILL); gl.disable(gl.BLEND); gl.depthMask(true); }
    this.use('trunk'); gl.bindVertexArray(this.trunk.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.trunk.n, gl.UNSIGNED_SHORT, 0, this.trunk.k);
    this.use('ground'); gl.bindVertexArray(this.ground.vao); gl.drawElements(gl.TRIANGLES, this.ground.n, gl.UNSIGNED_SHORT, 0);
    if (!lite && this.tSign && s.T > .03 && s.T < .905 && this.P.sign?.u) { const Q = this.use('sign'); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tSign); gl.bindVertexArray(this.empty); for (const b of H.signs) { gl.uniform4f(Q.u('uL'), -1, b.out, 0, 0); gl.uniform4f(Q.u('uB'), ...b.p, b.yaw); gl.uniform4f(Q.u('uC'), ...b.s, ...b.v); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.bindTexture(gl.TEXTURE_2D, null); }
    if (!lite && this.tSign && s.board > .01 && s.T > .97 && this.P.sign?.u) { // вивіска компанії на снігу
      const Q = this.use('sign'), b = H.name; gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tSign); gl.bindVertexArray(this.empty); gl.uniform4f(Q.u('uB'), ...b.p, b.yaw);
      const top = b.p[1] + b.s[1] * .4; for (const [w, h, v0, v1, x, l, y, d] of [[.07, top, .988, .994, -b.s[0] * .38, 0, top / 2, -.07], [.07, top, .988, .994, b.s[0] * .38, 0, top / 2, -.07], [b.s[0], b.s[1], ...b.v, 0, .42, b.p[1], 0]]) { gl.uniform4f(Q.u('uB'), b.p[0], y, b.p[2], b.yaw); gl.uniform4f(Q.u('uL'), s.board, l, x, d); gl.uniform4f(Q.u('uC'), w, h, v0, v1); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); } gl.bindTexture(gl.TEXTURE_2D, null);
    }
    const snow = s.win > .12 && this.P.snow?.u && this.drift.n; if (snow) { this.use('snow'); gl.bindVertexArray(this.drift.vao); gl.drawElements(gl.TRIANGLES, this.drift.n, gl.UNSIGNED_SHORT, 0); }
    if (!lite) { this.use('grass'); gl.bindVertexArray(this.grass.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.grass.n, gl.UNSIGNED_SHORT, 0, Math.round(this.grass.k * (q.post ? 1 : 1 - .6 * smooth(.3, 1, s.eye || 0)) * (s.win > .95 ? .45 : 1))); }
    this.use('sky'); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tWoods); gl.bindVertexArray(this.empty); gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (a2c) gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    this.use('tuft'); gl.bindVertexArray(this.tuft.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.tuft.k);
    if (a2c) gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE);
    if (this.glass.n && !lite) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false);
      this.use('glass'); gl.bindVertexArray(this.glass.vao); gl.drawArrays(gl.TRIANGLES, 0, this.glass.n);
      if (rich && P.hasClear) { this.use('clear'); P.drawClear(); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
    // дим із димаря й сніг у повітрі
    const fl = H.flue, smoke = !lite && fl && s.T >= .999 && !(s.lift > .02) && !(s.ex > .02) && this.P.smoke?.u ? smooth(.25, 1, s.night) * .55 + .6 * (s.win || 0) : 0, air = !lite && s.win > .02 && this.P.flake?.u;
    if (smoke > .01 || air) {
      gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ZERO, gl.ONE); gl.depthMask(false); gl.bindVertexArray(this.empty);
      if (smoke > .01) { const Q = this.use('smoke'); gl.uniform4f(Q.u('uS'), ...fl, Math.min(1, smoke)); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, 18); }
      if (air) { const Q = this.use('flake'); gl.uniform4f(Q.u('uF'), 2 * Math.tan(fov / 2) / h, q.post ? 17 : 14, q.post ? .0115 : .013, 0); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, q.flakes); }
      gl.disable(gl.BLEND); gl.depthMask(true);
    }
  }

  /** Карта тіней. Уночі прямого світла майже немає, тому дерева пропускаємо. */
  shadows(trees) {
    const gl = this.gl, n = this.q.shadow;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fShadow); gl.viewport(0, 0, n, n); gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.5, 2);
    this.use('boxS'); gl.bindVertexArray(this.box.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.box.flat, gl.UNSIGNED_SHORT, 0, this.key[0] >= 1 && !(this.key[1] > 0) && !(this.key[8] > 0) ? this.house.core : this.box.n);
    if (this.rich && this.key[0] > .9) { this.use('meshS'); this.props.drawShadow(); }
    if (trees) {
      this.use('trunkS'); gl.bindVertexArray(this.trunk.vao); gl.drawElementsInstanced(gl.TRIANGLES, this.trunk.n, gl.UNSIGNED_SHORT, 0, this.trunk.k);
      this.use('tuftS'); gl.bindVertexArray(this.tuft.vao); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.tuft.k);
    }
    gl.disable(gl.POLYGON_OFFSET_FILL);
  }

  /** Звільняє відеопам'ять, коли сцену заступила простіша. */
  dispose() { this.props.dispose(); this.gl.getExtension('WEBGL_lose_context')?.loseContext(); }

  post(near, farZ, fov, asp, sx, sy, s) {
    const gl = this.gl, q = this.q, w = this.w, h = this.h;
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rs.f);
    gl.blitFramebuffer(0, 0, w, h, 0, 0, w, h, gl.COLOR_BUFFER_BIT | (q.ao ? gl.DEPTH_BUFFER_BIT : 0), gl.NEAREST);
    gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.empty);
    const bind = (unit, t) => { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(gl.TEXTURE_2D, t); };
    const pass = (n, to, fn) => { const P = this.use(n); gl.bindFramebuffer(gl.FRAMEBUFFER, to ? to.f : null); gl.viewport(0, 0, to ? to.w : w, to ? to.h : h); fn?.(P); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    if (q.ao) {
      const t = Math.tan(fov / 2);
      bind(3, this.rs.d);
      pass('ao', this.a1, (P) => { gl.uniform4f(P.u('uP'), near, farZ, t * asp, t); gl.uniform2f(P.u('uShift'), sx, sy); });
      bind(4, this.a1.t); pass('blur', this.a2, (P) => gl.uniform2f(P.u('uD'), 1.4 / this.a1.w, 0));
      bind(4, this.a2.t); pass('blur', this.a1, (P) => gl.uniform2f(P.u('uD'), 0, 1.4 / this.a1.h));
      bind(3, null);
    }
    const glow = .16 + .95 * s.night * (s.glow ?? 1);
    bind(4, this.rs.t); pass('bright', this.g1);
    bind(4, this.g1.t); pass('gauss', this.g2, (P) => gl.uniform2f(P.u('uD'), 1.3 / this.g1.w, 0));
    bind(4, this.g2.t); pass('gauss', this.g1, (P) => gl.uniform2f(P.u('uD'), 0, 1.3 / this.g1.h));
    bind(4, this.g1.t); pass('gauss', this.g3, (P) => gl.uniform2f(P.u('uD'), 1.5 / this.g3.w, 0));
    bind(4, this.g3.t); pass('gauss', this.g4, (P) => gl.uniform2f(P.u('uD'), 0, 1.5 / this.g3.h));
    bind(4, this.rs.t); if (q.ao) bind(5, this.a1.t); bind(6, this.g4.t);
    pass('comp', null, (P) => gl.uniform4f(P.u('uK'), q.ao ? 1 - .30 * (s.eye || 0) : 0, glow, .5, q.grain ?? .018));
    bind(4, null); bind(5, this.tTop); bind(6, null);
  }
}

const LOOK = (antialias, keep) => ({ antialias, alpha: false, depth: true, stencil: false, powerPreference: 'high-performance', failIfMajorPerformanceCaveat: !keep, preserveDrawingBuffer: !!keep });
/** Назва відеокарти, якщо браузер її каже. own: полотно самої сцени, щоб телефон не створював відеоконтекст двічі. */
function gpuName(own) {
  try {
    const gl = own ? own.getContext('webgl2', LOOK(true)) : document.createElement('canvas').getContext('webgl2', { powerPreference: 'high-performance' });
    const e = gl.getExtension('WEBGL_debug_renderer_info'), name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
    if (!own) gl.getExtension('WEBGL_lose_context')?.loseContext();
    return name;
  } catch { return ''; }
}
// вбудована графіка тягне середній рівень, стара й бюджетна лише найпростіший
const SHARED = /Intel(?!.*Arc)|Iris|UHD|Radeon\(TM\) (Vega|Graphics|R\d)|AMD Radeon Graphics|Qualcomm/i;
const WEAK = /HD Graphics [2-5]\d{3}|PowerVR|Mali-(4|T|G3|G5[12])|Adreno \(TM\) ([2-5]|6[01])\d|SwiftShader|llvmpipe|Basic Render/i;

export const TIERS = ['high', 'mid', 'low'];
/** Рівень якості за пристроєм. Якщо він усе одно не встигає, сторінка сама спускається нижче. */
export function pickQuality(force, cv) {
  let t = force;
  if (!TIERS.includes(t)) {
    // телефон завжди малює без проміжних буферів, тож його відеоконтекст відомий наперед
    const hand = Math.min(screen.width, screen.height) < 820 || matchMedia('(pointer: coarse)').matches, gpu = gpuName(hand ? cv : null);
    if (WEAK.test(gpu)) t = 'low';
    else if (hand) t = /Apple/.test(gpu) || (navigator.hardwareConcurrency || 4) >= 6 ? 'mid' : 'low';
    else t = SHARED.test(gpu) ? 'mid' : 'high';
  }
  const cores = navigator.hardwareConcurrency || 4, crew = (max) => clamp(Math.floor(cores / 3), 1, max);
  return {
    high: { tier: 'high', hq: true, post: true, ao: true, taps: 9, shadow: 2560, trees: 84, tuftsNear: 13, tuftsFar: 7, bushes: 120, blades: 8, grass: 34000, dpr: 1.75, tex: 1024, art: 2048, mesh: [1, .36], lod: 1, probe: .22, rays: 72, avg: 6, gain: 4.2, gi: 5, env: 256, fly: 8, crew: crew(4), flakes: 7000 },
    mid: { tier: 'mid', hq: true, post: false, ao: false, taps: 6, shadow: 1536, trees: 54, tuftsNear: 8, tuftsFar: 5, bushes: 60, blades: 7, grass: 11000, dpr: 1.5, tex: 512, art: 1024, mesh: [.58, .24], lod: .6, probe: .30, rays: 44, avg: 3, gain: 4.2, gi: 3, env: 128, fly: 3, crew: crew(2), flakes: 2200 },
    low: { tier: 'low', hq: false, post: false, ao: false, taps: 4, shadow: 1024, trees: 36, tuftsNear: 6, tuftsFar: 4, bushes: 36, blades: 5, grass: 5000, dpr: 1.25, tex: 256, art: 1024, mesh: [.36, .18], lod: .5, probe: .31, rays: 32, avg: 2, gain: 4.2, gi: 3, env: 0, fly: 2, crew: crew(2), flakes: 1200 },
  }[t];
}
