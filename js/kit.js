import { SURF } from './surfaces.js';

// Інструменти моделі: матеріали, етапи, набір деталей і дрібна геометрія стін.
// На них стоять house.js (будинок і кошторис) та upper.js (другий поверх).

export const M = {
  SLAB: 1, BLOCK: 2, CONC: 3, PINE: 4, LARCH: 5, ROOF: 6, EPS: 7, WOOL: 8, MEMB: 9, REBAR: 10,
  FRAME: 11, PLASTER: 12, OAK: 13, CEIL: 14, FABRIC: 15, DARK: 16, STONE: 17, LAMP: 18, CORD: 19,
  OSB: 20, DECK: 21, GRAVEL: 22, BOOK: 23, WHITE: 24, STEEL: 25, FIRE: 26, LINEN: 27, PAVER: 28,
  LEAF: 29, CABIN: 30, PEG: 31, CHAR: 32, RENDER: 33, MIRROR: 34,
};

// Етапи на шкалі будівництва T (0 = порожня ділянка, 1 = ключі)
export const ST = {
  site: [0, .06], slab: [.06, .24], walls: [.24, .5], roof: [.5, .7], warm: [.7, .86], inside: [.86, .97], keys: [.97, 1],
};
export const STAGES = ['site', 'slab', 'walls', 'roof', 'warm', 'inside', 'keys'];

export const POP = 0, FLY = 1, DROP = 2, GROWX = 3, GROWY = 4, GROWZ = 5;
export const G = { base: 0, wall: 1, roof: 2, fac: 3, room: 4 };
export const MOD = .6, BH = .25, Y0 = .36, TH = .3, TP = .12, WOOL_T = .15, TAN = .74;
export const PALLET_T = .238;

/** Що лишається, коли меблі прибрали: кухня, сантехніка, двері, піч і світло, яке кріпиться до стін і стелі. */
const FIXED = new Set(['tub', 'tubTap', 'vanity', 'mirror', 'toilet', 'paperRoll', 'towelRail', 'sconce', 'spot', 'pendant', 'cord', 'canopy', 'switch', 'door', 'kBase', 'kTop', 'tap', 'kWall', 'kTall', 'island', 'stove', 'fireLogs', 'flames', 'flue', 'hearth']);
export const movable = (m) => !FIXED.has(m);

// Детермінований випадок: однакові параметри завжди дають однаковий будинок
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
export const snap = (v) => Math.round(v / MOD) * MOD;
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

export class Kit {
  constructor() { this.d = []; this.b = []; this.glass = []; this.lamps = []; this.panes = []; this.rects = []; this.props = []; this.h = []; this.wins = []; this.lights = []; this.spaces = []; this.hm = []; this.rand = rng(7); this.at(0, 0, 0); }

  at(x, z, yaw) {
    this.fx = x; this.fz = z; this.fc = Math.cos(yaw); this.fs = Math.sin(yaw); this.yaw = yaw;
    return this;
  }
  p(x, y, z) { return [this.fx + x * this.fc + z * this.fs, y, this.fz - x * this.fs + z * this.fc]; }
  v(x, y, z) { return [x * this.fc + z * this.fs, y, -x * this.fs + z * this.fc]; }

  /** Брус: центр, розмір, матеріал, час монтажу, спосіб появи. */
  box(x, y, z, sx, sy, sz, mat, t0, t1, o = {}) {
    if (sx < .004 || sy < .004 || sz < .004) return;
    const w = this.p(x, y, z);
    const ya = this.yaw + (o.yaw || 0);
    let q = [0, Math.sin(ya / 2), 0, Math.cos(ya / 2)];
    if (o.tilt) q = qmul(q, [0, 0, Math.sin(o.tilt / 2), Math.cos(o.tilt / 2)]);
    if (o.pitch) q = qmul(q, [Math.sin(o.pitch / 2), 0, 0, Math.cos(o.pitch / 2)]);
    const type = o.type ?? POP;
    let from = [0, 0, 0];
    if (type === FLY) from = o.from;
    else if (type === DROP) from = this.v(...(o.from || [0, 2.5, 0]));
    const bev = o.bev || 0; // 0 звичайна фаска, 1 м'яка, 2 подушка, 3 куля
    // плафони й вази округлі: їх домальовує окремий шейдер
    (bev > 1 && (mat === M.LAMP || mat === M.WHITE) ? this.b : this.d).push(
      w[0], w[1], w[2], t0,
      sx, sy, sz, t1,
      q[0], q[1], q[2], q[3],
      from[0], from[1], from[2], o.arc || 0,
      mat, type + 8 * (o.g ?? G.base), (o.rnd ?? this.rand()) * .98 + 2 * bev, o.out ?? 0,
    );
  }

  /** Модель меблів. o: a параметри, yaw/pitch/tilt поворот, s масштаб, f черга появи 0…1, g група, art номер картинки, tint відтінок,
   *  hull [[x, y, z, розміри x, y, z, матеріал], …] межі для ходьби й світла в координатах моделі. */
  prop(m, x, y, z, o = {}) {
    const ya = this.yaw + (o.yaw || 0), t0 = o.t0 ?? .9 + (o.f ?? .3) * .05, t1 = t0 + .014, g = o.g ?? G.room; let q = [0, Math.sin(ya / 2), 0, Math.cos(ya / 2)];
    if (o.pitch) q = qmul(q, [Math.sin(o.pitch / 2), 0, 0, Math.cos(o.pitch / 2)]); if (o.tilt) q = qmul(q, [0, 0, Math.sin(o.tilt / 2), Math.cos(o.tilt / 2)]);
    const p = this.p(x, y, z), s = Array.isArray(o.s) ? o.s : [o.s ?? 1, o.s ?? 1, o.s ?? 1]; this.props.push({ m, a: o.a, p, s, q, t0, t1, drop: o.drop ?? .7, g: g + (o.on ? 8 : 0) + (movable(m) ? 16 : 0), art: o.art || 0, tint: o.tint, wall: o.wall, pad: o.pad, seed: o.seed, dec: o.dec });
    const c = Math.cos(ya), n = Math.sin(ya); for (const [hx, hy, hz, sx, sy, sz, mat = 'oak'] of o.hull || []) { const X = hx * s[0], Z = hz * s[2]; this.hm.push(movable(m) ? 1 : 0); this.h.push(p[0] + X * c + Z * n, p[1] + hy * s[1], p[2] - X * n + Z * c, t0, sx * s[0], sy * s[1], sz * s[2], t1, ...[0, Math.sin(ya / 2), 0, Math.cos(ya / 2)], 0, 0, 0, 0, 40 + SURF[mat], 8 * g, .5, 0); }
  }
  /** Світло для кімнатної сітки й відблисків. i: сила, d: 1 світить донизу. */
  light(x, y, z, i = 1, o = {}) { const c = o.c || [1, .70, .42]; this.lights.push({ p: this.p(x, y, z), c: c.map((v) => v * i), d: o.d || 0, i, fire: o.fire, day: o.day, own: o.own }); }
  /** Вогонь у печі чи каміні. */
  lamp(x, y, z, i, o = {}) { this.light(x, y, z, i, { c: [1.3, .46, .14], ...o }); }
  /** Кімната: межі для відбиттів, у координатах об'єму. */
  space(x0, z0, x1, z1, y0, y1) { const P = [[x0, z0], [x1, z0], [x0, z1], [x1, z1]].map(([x, z]) => this.p(x, 0, z)), xs = P.map((p) => p[0]), zs = P.map((p) => p[2]), a = [Math.min(...xs), y0, Math.min(...zs)], b = [Math.max(...xs), y1, Math.max(...zs)]; this.spaces.push({ a, b, c: [(a[0] + b[0]) / 2, y0 + 1.5, (a[2] + b[2]) / 2] }); }
  /** Прорізи, крізь які заходить денне світло: ділимо на шматки до 0,95 м. n: напрям назовні. */
  window(w, a, b, y0, y1, off = 0) { const nx = Math.max(1, Math.ceil((b - a) / .95)), ny = Math.max(1, Math.ceil((y1 - y0) / .95)), A = (b - a) * (y1 - y0) / nx / ny, n = w.ax === 'z' ? [w.out, 0, 0] : [0, 0, w.out]; for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) this.wins.push({ c: this.p(...onWall(w, a + (i + .5) * (b - a) / nx, y0 + (j + .5) * (y1 - y0) / ny, off)), a: A, n: this.v(...n) }); }

  /** Скляна панель: опуклий многокутник у локальних координатах. */
  pane(pts, n, t0, g = G.fac) {
    const P = pts.map((q) => this.p(...q)), N = this.v(...n);
    for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) this.glass.push(...q, ...N, t0, g);
  }
}

/** Вільні проміжки на відрізку [a,b] без отворів. */
export function solids(a, b, holes) {
  let out = [[a, b]];
  for (const [h0, h1] of holes) {
    const n = [];
    for (const [s, e] of out) {
      if (h1 <= s + 1e-4 || h0 >= e - 1e-4) { n.push([s, e]); continue; }
      if (h0 > s + 1e-4) n.push([s, h0]);
      if (h1 < e - 1e-4) n.push([h1, e]);
    }
    out = n;
  }
  return out;
}

/** Стіна з отворами як набір прямокутників (для штукатурки). */
export function rects(a, b, y0, y1, holes) {
  const cuts = [...new Set([a, b, ...holes.flatMap((h) => [clamp(h.a, a, b), clamp(h.b, a, b)])])].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i], e = cuts[i + 1], mid = (s + e) / 2;
    const hs = holes.filter((h) => h.a < mid && h.b > mid).map((h) => [h.y0, h.y1]);
    for (const [v0, v1] of solids(y0, y1, hs)) out.push([s, e, v0, v1]);
  }
  return out;
}

export const onWall = (w, u, y, off) => (w.ax === 'z' ? [w.at + off, y, u] : [u, y, w.at + off]);
export const dimWall = (w, du, dy, dd) => (w.ax === 'z' ? [dd, dy, du] : [du, dy, dd]);

/** Ряд плит довжиною m зі зсувом. */
export function splitRow(a, b, m, shift) {
  const out = [];
  let u = a, j = a + (shift || m);
  while (u < b - .02) {
    let v = Math.min(j, b);
    if (b - v < .14) v = b;
    out.push([u, v]); u = v; j = v + m;
  }
  return out;
}
