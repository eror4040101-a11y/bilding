// Параметричний будинок «ОСНОВА».
// Площа, поверхи й фасад на вході; на виході кожна деталь будинку (блок, кроква,
// дошка, вікно, стілець) з місцем, розміром і моментом монтажу, а також відомість обсягів.
// Одиниці: метри. Вісь Z уздовж гребеня, головний фронтон дивиться на +Z.

export const M = {
  SLAB: 1, BLOCK: 2, CONC: 3, PINE: 4, LARCH: 5, ROOF: 6, EPS: 7, WOOL: 8, MEMB: 9, REBAR: 10,
  FRAME: 11, PLASTER: 12, OAK: 13, CEIL: 14, FABRIC: 15, DARK: 16, STONE: 17, LAMP: 18, CORD: 19,
  OSB: 20, DECK: 21, GRAVEL: 22, BOOK: 23, WHITE: 24, STEEL: 25, FIRE: 26, LINEN: 27, PAVER: 28,
  LEAF: 29, CABIN: 30, PEG: 31, CHAR: 32, RENDER: 33,
};

// Етапи на шкалі будівництва T (0 = порожня ділянка, 1 = ключі)
export const ST = {
  site: [0, .06], slab: [.06, .24], walls: [.24, .5], roof: [.5, .7], warm: [.7, .86], inside: [.86, .97], keys: [.97, 1],
};
export const STAGES = ['site', 'slab', 'walls', 'roof', 'warm', 'inside', 'keys'];

const POP = 0, FLY = 1, DROP = 2, GROWX = 3, GROWY = 4, GROWZ = 5;
const G = { base: 0, wall: 1, roof: 2, fac: 3, room: 4 };
const MOD = .6, BH = .25, Y0 = .36, TH = .3, TP = .12, WOOL_T = .15, TAN = .74;
const PALLET_T = .238;

// Детермінований випадок: однакові параметри завжди дають однаковий будинок
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
const snap = (v) => Math.round(v / MOD) * MOD;
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

function qmul(a, b) {
  return [
    a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
    a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
    a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
    a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
  ];
}

class Kit {
  constructor() { this.d = []; this.b = []; this.glass = []; this.lamps = []; this.panes = []; this.rects = []; this.rand = rng(7); this.at(0, 0, 0); }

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
      mat, type + 8 * (o.g ?? G.base), this.rand() * .98 + 2 * bev, o.out ?? 0,
    );
  }

  /** Скляна панель: опуклий многокутник у локальних координатах. */
  pane(pts, n, t0, g = G.fac) {
    const P = pts.map((q) => this.p(...q)), N = this.v(...n);
    for (let i = 1; i < P.length - 1; i++) for (const q of [P[0], P[i], P[i + 1]]) this.glass.push(...q, ...N, t0, g);
  }
}

/** Вільні проміжки на відрізку [a,b] без отворів. */
function solids(a, b, holes) {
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
function rects(a, b, y0, y1, holes) {
  const cuts = [...new Set([a, b, ...holes.flatMap((h) => [clamp(h.a, a, b), clamp(h.b, a, b)])])].sort((p, q) => p - q);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const s = cuts[i], e = cuts[i + 1], mid = (s + e) / 2;
    const hs = holes.filter((h) => h.a < mid && h.b > mid).map((h) => [h.y0, h.y1]);
    for (const [v0, v1] of solids(y0, y1, hs)) out.push([s, e, v0, v1]);
  }
  return out;
}

const onWall = (w, u, y, off) => (w.ax === 'z' ? [w.at + off, y, u] : [u, y, w.at + off]);
const dimWall = (w, du, dy, dd) => (w.ax === 'z' ? [dd, dy, du] : [du, dy, dd]);

// ---------------------------------------------------------------- розміри за площею

function netArea(S, L, R, floors, Lz) {
  const inner = S - 2 * TH;
  const down = inner * (L - R - 2 * TH) * .93;
  return floors === 1 ? down : down + inner * (L - R - 2 * TH - Lz) * .9;
}

export function dimsFor(area, floors) {
  const R = 2.4;
  const S = floors === 1
    ? (area < 78 ? 7.2 : area < 104 ? 8.4 : 9.6)
    : (area < 110 ? 7.2 : area < 170 ? 8.4 : 9.6);
  const mainArea = floors === 1 && area > 172 ? Math.max(150, area * .64) : area;
  const living = (L) => snap(clamp((L - R) * .42, 4.2, 7.8));
  let best = 9, diff = 1e9;
  for (let L = 9; L <= 30; L += MOD) {
    const d = Math.abs(netArea(S, L, R, floors, living(L)) - mainArea);
    if (d < diff) { diff = d; best = L; }
  }
  const L = +best.toFixed(2);
  let wing = null;
  if (mainArea < area) {
    const S2 = 7.2;
    wing = { S: S2, L: snap((area - mainArea) / ((S2 - 2 * TH) * .93) + TH) };
  }
  return { S, L, R, Lz: living(L), floors, wing };
}

// ---------------------------------------------------------------- кладка

function wallBlocks(list, wall, k) {
  const top = wall.n + (wall.gable ? 40 : 0);
  for (let c = 0; c < top; c++) {
    const y = wall.y + c * BH, row = Math.round((y - Y0) / BH);
    let a = wall.a, b = wall.b;
    if (wall.ring && c === wall.n) continue;
    if (c > wall.n || (!wall.ring && c >= wall.n)) {
      if (!wall.gable) continue;
      const half = wall.gable.half - (y + BH * .55 - wall.gable.y) / TAN;
      if (half < .22) break;
      a = Math.max(a, -half); b = Math.min(b, half);
    }
    const holes = [];
    for (const h of wall.holes) {
      if (h.y0 < y + BH - .01 && h.y1 > y + .01) holes.push([h.a, h.b]);
      else if (Math.abs(h.y1 - y) < .02 && !h.noLintel) {
        holes.push([h.a - .3, h.b + .3]);
        list.push({ c: row, lintel: true, k: [k.fx, k.fz, k.yaw], pos: onWall(wall, (h.a + h.b) / 2, y + BH / 2, 0), dim: dimWall(wall, h.b - h.a + .6, BH, wall.th), wall });
      }
    }
    const shift = c % 2 ? MOD / 2 : 0;
    for (const [s, e] of solids(a, b, holes)) {
      let u = s;
      while (u < e - .03) {
        const j = Math.floor((u - wall.a - shift) / MOD + 1.001) * MOD + wall.a + shift;
        let v = Math.min(j, e);
        if (e - v < .11) v = e;
        if (v - u < .11 && v < e) v = Math.min(j + MOD, e);
        list.push({ c: row, top: c > wall.n || (!wall.ring && c >= wall.n), k: [k.fx, k.fz, k.yaw], pos: onWall(wall, (u + v) / 2, y + BH / 2, 0), dim: dimWall(wall, v - u - .006, BH - .006, wall.th), wall });
        u = v;
      }
    }
  }
}

// ---------------------------------------------------------------- один об'єм під двосхилим дахом

function volume(k, v, ctx) {
  const { S, L, R, Lz, floors } = v;
  const Hw = floors === 1 ? 3 : 5.75;
  const nC = Math.round((Hw - BH) / BH);
  const Yt = Y0 + Hw, half = S / 2, zf = L / 2, zb = -L / 2, zg = zf - R;
  const a = Math.atan(TAN), ca = Math.cos(a), sa = Math.sin(a);
  const z1 = v.glazed ? zg - Lz : null;
  const under = (x) => Yt + (half - Math.abs(x)) * TAN;
  const T = (st, f) => ST[st][0] + (ST[st][1] - ST[st][0]) * f;
  const UP = Y0 + 2.95; // підлога другого поверху

  // ---- кімнати й перегородки
  const inner = half - TH, cw = .66;
  const walls = [], rooms = [];
  const back = zb + TH;
  const deepZ = v.glazed ? z1 : zf - TH;
  const Lback = deepZ - back;
  const nr = Math.max(1, Math.round(Lback / 3.7));
  const rl = Lback / nr;
  const win = (list, c, w, y0, y1, extra = {}) => list.push({ a: +(c - w / 2).toFixed(3), b: +(c + w / 2).toFixed(3), y0, y1, win: true, ...extra });
  const hR = [], hL = [], hB = [], hF = [];

  for (let f = 0; f < floors; f++) {
    const y = f ? UP : Y0, head = y + 2.5;
    if (v.glazed) {
      if (!f) {
        win(hR, snap((zg - Lz * .46) / 1) , 2.4, y, head, { slider: true });
        win(hL, snap(zg - Lz * .3), 1.2, y, head);
        win(hL, snap(zg - Lz * .3) - 1.8, 1.2, y, head);
      } else if (floors > 1) {
        win(hR, snap(zg - Lz * .46), 2.4, UP + .5, UP + 2.25);
      }
      const corridor = { a: -cw, b: cw, y0: y, y1: head };
      if (!f) walls.push({ ax: 'x', at: z1, a: -inner, b: inner, th: TP * 1.5, y: Y0, n: nC + 1, holes: [corridor], gable: { half: inner, y: under(inner) - .02 }, part: true, tall: true });
      else walls[0].holes.push({ a: -cw, b: cw, y0: UP, y1: head, noLintel: true });
      const cy = f ? UP : Y0;
      const cn = f ? Math.round((Hw - 2.95) / BH) : (floors > 1 ? 11 : nC + 1);
      for (const s of [-1, 1]) {
        const doors = [];
        for (let i = 0; i < nr; i++) doors.push({ a: deepZ - rl * (i + .5) - .45, b: deepZ - rl * (i + .5) + .45, y0: cy, y1: cy + 2.25, door: true });
        walls.push({ ax: 'z', at: s * (cw + TP / 2), a: back, b: z1 - TP * .75, th: TP, y: cy, n: cn, holes: doors, part: true, f });
        for (let i = 1; i < nr; i++) {
          const [q0, q1] = s > 0 ? [cw + TP, inner] : [-inner, -cw - TP];
          walls.push({ ax: 'x', at: deepZ - rl * i, a: q0, b: q1, th: TP, y: cy, n: cn, holes: [], part: true, f });
        }
        for (let i = 0; i < nr; i++) {
          const zc = deepZ - rl * (i + .5);
          const kind = !f && i === 0 ? (s > 0 ? 'hall' : 'bath') : (i === nr - 1 ? 'bed' : (s > 0 ? 'kid' : 'work'));
          rooms.push({ s, f, kind, x0: s > 0 ? cw + TP : -inner, x1: s > 0 ? inner : -cw - TP, z0: zc - rl / 2 + TP / 2, z1: zc + rl / 2 - TP / 2, y: cy });
          const H = s > 0 ? hR : hL;
          if (v.skipR && s > 0 && zc < v.skipR) continue;
          if (kind === 'hall') win(H, snap(zc), 1.2, y, head, { entry: true });
          else if (kind === 'bath') win(H, snap(zc), .6, y + 1.25, head);
          else win(H, snap(zc), s > 0 || f ? 1.2 : 1.8, s > 0 ? y : y + .75, head);
        }
      }
      if (nr) win(hB, 0, 1.2, y, head);
    } else {
      // крило: кімнати одна за одною, вікна у двір
      for (let i = 0; i < nr; i++) {
        const zc = deepZ - rl * (i + .5);
        rooms.push({ s: 1, f, kind: i === 0 ? 'bed' : i % 2 ? 'work' : 'bed', x0: -inner, x1: inner, z0: zc - rl / 2 + TP / 2, z1: zc + rl / 2 - TP / 2, y: Y0, wide: true });
        win(hL, snap(zc), 1.8, Y0, head);
        win(hR, snap(zc), 1.2, Y0 + .75, head);
        if (i) walls.push({ ax: 'x', at: deepZ - rl * i, a: -inner, b: inner, th: TP, y: Y0, n: nC + 1, holes: [{ a: -inner + .4, b: -inner + 1.3, y0: Y0, y1: Y0 + 2.25, door: true }], part: true });
      }
      win(hF, 0, 2.4, Y0, head);
    }
  }

  if (v.skipR) hR.push({ a: v.passZ - .6, b: v.passZ + .6, y0: Y0, y1: Y0 + 2.25, pass: true });
  const sideTop = nC;
  const wR = { ax: 'z', at: half - TH / 2, a: zb, b: zf, th: TH, y: Y0, n: sideTop, ring: true, holes: hR, out: 1, side: 'R' };
  const wL = { ax: 'z', at: -half + TH / 2, a: zb, b: zf, th: TH, y: Y0, n: sideTop, ring: true, holes: hL, out: -1, side: 'L' };
  const outer = [wR, wL];
  if (!v.noBack) outer.push({ ax: 'x', at: zb + TH / 2, a: -inner, b: inner, th: TH, y: Y0, n: sideTop, ring: true, holes: hB, out: -1, gable: { half, y: Yt }, side: 'B' });
  if (!v.glazed) outer.push({ ax: 'x', at: zf - TH / 2, a: -inner, b: inner, th: TH, y: Y0, n: sideTop, ring: true, holes: hF, out: 1, gable: { half, y: Yt }, side: 'F' });
  for (const w of [...outer, ...walls]) wallBlocks(ctx.blocks, w, k);

  // ---- армопояс
  const rt = .478, rt1 = .5;
  for (const s of [-1, 1]) {
    const n = Math.ceil(L / 3);
    for (let i = 0; i < n; i++) k.box(s * (half - TH / 2), Yt - BH / 2, zb + (i + .5) * L / n, TH, BH, L / n, M.CONC, rt + i / n * .014, rt1, { type: GROWY, g: G.wall });
  }
  for (const w of outer) if (w.ax === 'x') k.box(0, Yt - BH / 2, w.at, S - 2 * TH, BH, TH, M.CONC, rt + .004, rt1, { type: GROWY, g: G.wall });
  if (v.glazed) k.box(0, Yt - BH / 2, zg - .02, S - 2 * TH, BH * .8, .16, M.CONC, rt + .006, rt1, { type: GROWY, g: G.wall });

  // ---- перекриття другого поверху
  if (floors > 1) {
    const zc = (back + z1) / 2, len = z1 - back, n = Math.ceil(len / 2.4);
    for (let i = 0; i < n; i++) k.box(0, UP - .1, back + (i + .5) * len / n, S - 2 * TH, .2, len / n, M.CONC, .37 + i / n * .012, .385 + i / n * .012, { type: DROP, from: [0, 3, 0], g: G.wall });
    // сходи у вітальні
    const steps = 16;
    for (let i = 0; i < steps; i++) k.box(-inner + .62, Y0 + .1 + i * 2.85 / steps, z1 + .4 + (steps - i) * .27, 1.05, .07, .3, M.OAK, .9 + i * .0012, .925 + i * .0012, { type: DROP, from: [0, .6, 0], g: G.room });
    void zc;
  }

  // ---- дах: крокви, OSB, мембрана, фальц
  const ov = .3, Ls = (half + ov) / ca, xc = (half + ov) / 2, zr0 = zb - (v.noBack ? v.dive : .22), zr1 = zf + (v.glazed ? .06 : .22);
  const Lr = zr1 - zr0, zrc = (zr0 + zr1) / 2;
  const onRoof = (s, along, off) => { // along: від гребеня вниз по схилу, off: від низу крокви назовні
    const x = along * ca, y = Yt + half * TAN - along * sa;
    return [s * (x + off * sa), y + off * ca];
  };
  const rA = T('roof', 0), rB = T('roof', 1);
  k.box(0, Yt + half * TAN - .06, zrc, .14, .3, Lr - .3, M.PINE, rA + .002, rA + .018, { type: GROWZ, g: G.roof });
  const nR = Math.round(Lr / MOD);
  ctx.q.rafters += 2 * (nR + 1);
  for (let i = 0; i <= nR; i++) {
    const z = clamp(zr0 + .1 + i * (Lr - .2) / nR, zr0, zr1), t0 = rA + .012 + i / nR * .05;
    for (const s of [-1, 1]) {
      const [x, y] = onRoof(s, Ls / 2, .1);
      k.box(x, y, z, Ls, .2, .055, M.PINE, t0, t0 + .02, { type: FLY, from: ctx.timber(i * 2 + (s > 0 ? 1 : 0)), arc: 2.6, tilt: -s * a, g: G.roof, out: -(rA - .03) });
    }
  }
  if (v.glazed) for (let i = 0; i < Math.floor(Lz / 2.1); i++) k.box(0, Yt + .12, zg - 1.1 - i * 2.1, S - 2 * TH, .22, .1, M.PINE, rA + .055 + i * .003, rA + .075 + i * .003, { type: DROP, from: [0, 2, 0], g: G.roof });

  const rows = Math.ceil(Ls / 1.25), rw = Ls / rows, cols = Math.ceil(Lr / 2.5);
  for (const s of [-1, 1]) for (let r = 0; r < rows; r++) {
    const al = Ls - (r + .5) * rw, [x, y] = onRoof(s, al, .216), sh = r % 2 ? 1.25 : 0;
    for (const [q0, q1] of splitRow(zr0, zr1, 2.5, sh)) {
      const t0 = rA + .07 + (r + (q0 - zr0) / Lr) / rows * .038;
      k.box(x, y, (q0 + q1) / 2, rw - .008, .025, q1 - q0 - .008, M.OSB, t0, t0 + .014, { type: DROP, from: [s * sa * 2.4, ca * 2.4, 0], tilt: -s * a, g: G.roof });
    }
    const [mx, my] = onRoof(s, al, .236);
    k.box(mx, my, zrc, rw + .06, .008, Lr, M.MEMB, rA + .114 + r / rows * .014, rA + .134 + r / rows * .014, { type: GROWZ, tilt: -s * a, g: G.roof });
  }
  const np = Math.round(Lr / .5), pw = Lr / np;
  for (const s of [-1, 1]) for (let i = 0; i < np; i++) {
    const z = zr0 + (i + .5) * pw, t0 = rA + .142 + i / np * .036, [x, y] = onRoof(s, Ls / 2 + .02, .254);
    const o = { type: DROP, from: [s * ca * 3.4, -sa * 3.4 + .9, 0], tilt: -s * a, g: G.roof };
    k.box(x, y, z, Ls + .1, .02, pw - .002, M.ROOF, t0, t0 + .02, o);
    const [rx, ry] = onRoof(s, Ls / 2 + .02, .279);
    k.box(rx, ry, z - pw / 2 + .012, Ls + .1, .034, .022, M.ROOF, t0, t0 + .02, o);
  }
  const eT = rB - .02;
  k.box(0, Yt + half * TAN + .34, zrc, .34, .035, Lr + .02, M.ROOF, eT, eT + .012, { type: GROWZ, g: G.roof });
  for (const s of [-1, 1]) {
    const [gx, gy] = onRoof(s, Ls + .05, .12);
    k.box(gx + s * .03, gy - .02, zrc, .12, .11, Lr, M.ROOF, eT + .003, eT + .015, { type: GROWZ, g: G.roof });
    const [bx, by] = onRoof(s, Ls + .02, .1);
    k.box(bx, by, zrc, .03, .25, Lr, M.ROOF, eT + .002, eT + .014, { type: GROWZ, tilt: -s * a, g: G.roof });
    // торцеві планки: чітка рамка фронтону
    for (const [z, w] of [[zr1 + .02, .1], ...(v.noBack ? [] : [[zr0 - .02, .06]])]) {
      const [x, y] = onRoof(s, Ls / 2 + .02, .13);
      k.box(x, y, z, Ls + .12, .36, w, M.ROOF, eT + .004, eT + .018, { type: DROP, from: [0, 1.6, .8], tilt: -s * a, g: G.roof });
    }
  }

  // ---- тепло: вікна, вата, дошки
  const wA = ST.warm[0];
  let wi = 0;
  const allHoles = outer.reduce((n, w) => n + w.holes.length, 0) + 4;
  for (const w of outer) for (const h of w.holes) {
    if (h.pass) continue;
    const t0 = wA + .004 + wi++ / allHoles * .032;
    windowUnit(k, w, h, t0, ctx, v);
  }
  if (v.glazed) k.box(0, Yt - BH / 2, zg - .02, S - 2 * TH, BH * .8 + .03, .2, M.FRAME, wA + .03, wA + .044, { type: GROWX, g: G.fac });
  if (v.glazed) glazedGable(k, { zg, inner, under, floors, UP }, wA + .012, ctx);

  const skins = [];
  for (const w of outer) {
    const holes = [...w.holes];
    if (v.skipR && w.side === 'R') holes.push({ a: zb - 1, b: v.skipR, y0: 0, y1: 99 });
    skins.push({ ...w, holes });
  }
  const facMat = { larch: M.LARCH, graphite: M.CHAR, white: M.RENDER }[ctx.fac];
  for (const w of skins) {
    const off = w.out * (TH / 2 + WOOL_T / 2);
    const cor = WOOL_T + .037; // обшивка заходить за ріг і закриває торець утеплювача
    const u0 = w.ax === 'x' ? -half - WOOL_T : w.a - (v.noBack ? 0 : cor), u1 = w.ax === 'x' ? half + WOOL_T : w.b + (v.glazed ? 0 : cor);
    const topAt = (u) => (w.gable ? Yt + (half - Math.abs(u)) * TAN + .02 : Yt + .02);
    const yMax = w.gable ? Yt + half * TAN : Yt;
    const yb = .1;
    // мінвата, плитами в перев'язку
    let r = 0;
    for (let y = yb; y < yMax - .05; y += .6, r++) {
      const h = Math.min(.6, yMax - y);
      let q0 = u0, q1 = u1;
      if (w.gable && y + h * .5 > Yt) { const hw = half - (y + h * .5 - Yt) / TAN; if (hw < .15) break; q0 = -hw; q1 = hw; }
      const hs = w.holes.filter((o) => o.y0 < y + h - .02 && o.y1 > y + .02).map((o) => [o.a, o.b]);
      for (const [s0, s1] of solids(q0, q1, hs)) for (const [p0, p1] of splitRow(s0, s1, 1.2, r % 2 ? .6 : 0)) {
        const t0 = wA + .042 + (y / yMax * .5 + (p0 - u0) / (u1 - u0) * .5) * .034;
        k.box(...onWall(w, (p0 + p1) / 2, y + h / 2, off), ...dimWall(w, p1 - p0 - .006, h - .006, WOOL_T), M.WOOL, t0, t0 + .012, { type: DROP, from: w.ax === 'z' ? [w.out * 1.8, .3, 0] : [0, .3, w.out * 1.8], g: y + h * .5 > Yt ? G.roof : G.fac });
      }
    }
    const off2 = w.out * (TH / 2 + WOOL_T + .022), top0 = Math.min(Yt + .02, yMax), fly = w.ax === 'z' ? [w.out * 1.3, -.6, 0] : [0, -.6, w.out * 1.3];
    const skin = (a, b, y0, y1, gap, g) => {
      if (y1 - y0 < .04) return;
      const f = clamp((( a + b) / 2 - u0) / (u1 - u0), 0, 1), t0 = wA + .084 + f * .05;
      k.box(...onWall(w, (a + b) / 2, (y0 + y1) / 2, off2), ...dimWall(w, b - a - gap, y1 - y0, .03), facMat, t0, t0 + .014, { type: DROP, from: fly, g });
      ctx.q.fac += (b - a) * (y1 - y0);
    };
    if (ctx.fac === 'white') {
      const hs = w.holes.map((o) => ({ ...o, y0: o.y0 - .02, y1: o.y1 + .02 }));
      for (const [a, b, y0, y1] of rects(u0, u1, yb, top0, hs)) skin(a, b, y0, y1, 0, G.fac);
      if (w.gable) { const n = Math.round(S / .3), bw = S / n; for (let i = 0; i < n; i++) { const a = -half + i * bw; skin(a, a + bw, top0, topAt(Math.max(Math.abs(a), Math.abs(a + bw))), 0, G.roof); } }
    } else {
      const bw = .15, n = Math.round((u1 - u0) / bw);
      for (let i = 0; i < n; i++) {
        const u = u0 + (i + .5) * bw, top = topAt(Math.abs(u) + (w.gable ? bw / 2 : 0));
        const hs = w.holes.filter((o) => o.a < u && o.b > u).map((o) => [o.y0 - .02, o.y1 + .02]);
        for (const [y0, y1] of solids(yb, Math.min(top, top0), hs)) skin(u - bw / 2, u + bw / 2, y0, y1, .012, G.fac);
        if (w.gable && top > top0) skin(u - bw / 2, u + bw / 2, top0, top, .012, G.roof);
      }
    }
  }
  if (v.glazed) {
    // ґанок під дахом: обшивка бічних стін і рамка
    for (const s of [-1, 1]) {
      const n = Math.round(R / .15);
      for (let i = 0; i < n; i++) k.box(s * (half - TH - .016), (Y0 + Yt) / 2, zg + (i + .5) * R / n, .03, Hw, R / n - .01, M.LARCH, wA + .118 + i / n * .014, wA + .132 + i / n * .014, { type: DROP, from: [-s * .8, 0, 0], g: G.fac });
      k.box(s * (half + .02), (Yt + .12) / 2 + .02, zf + .05, TH + WOOL_T * 2 + .09, Yt - .06, .1, M.ROOF, wA + .136, wA + .15, { type: GROWY, g: G.fac });
    }
  }

  // ---- оздоблення
  const iA = ST.inside[0];
  for (const w of [...outer, ...walls]) {
    const faces = w.part ? [-1, 1] : [-w.out];
    for (const f of faces) {
      const off = f * (w.th / 2 + .011);
      const [a0, b0] = !w.part && w.ax === 'z' ? [zb + TH, v.glazed ? zg : zf - TH] : [w.a, w.b];
      const yTop = w.part ? (w.tall ? under(inner) : w.y + w.n * BH) : Yt;
      const o = { type: GROWY, g: w.part && w.f ? G.room : G.wall };
      for (const [s, e2, y0, y1] of rects(a0, b0, w.y, yTop, w.holes)) {
        const t0 = iA + .002 + (s - a0) / (b0 - a0) * .02;
        k.box(...onWall(w, (s + e2) / 2, (y0 + y1) / 2, off), ...dimWall(w, e2 - s, y1 - y0, .02), M.PLASTER, t0, t0 + .02, o);
      }
      if (w.gable) {
        const st = .2, hw = Math.min(inner, w.gable.half), go = { ...o, g: G.roof };
        for (let x = -hw + st / 2; x < hw; x += st) {
          const y1 = under(Math.max(0, Math.abs(x) - st / 2)) + .02;
          if (y1 > yTop + .03) k.box(...onWall(w, x, (yTop + y1) / 2, off), ...dimWall(w, st, y1 - yTop, .02), M.PLASTER, iA + .012, iA + .034, go);
        }
      }
    }
  }
  if (v.noBack) for (const [s, e, y0, y1] of rects(-inner, inner, Y0, Yt, [{ a: -.6, b: .6, y0: Y0, y1: Y0 + 2.25 }])) k.box((s + e) / 2, (y0 + y1) / 2, zb + .012, e - s, y1 - y0, .02, M.PLASTER, iA + .004, iA + .024, { type: GROWY, g: G.wall });
  // стеля по кроквах
  const cz0 = v.noBack ? zb : back, cn = Math.ceil(Ls / .6), cwid = (half - TH) / ca / cn;
  for (const s of [-1, 1]) for (let i = 0; i < cn; i++) {
    const [x, y] = onRoof(s, (i + .5) * cwid + .02, -.014);
    const o = { type: GROWZ, tilt: -s * a, g: G.roof };
    if (v.glazed) {
      k.box(x, y, (z1 + zf) / 2, cwid + .004, .024, zf - z1, M.CEIL, iA + .004 + i * .002, iA + .03 + i * .002, o);
      k.box(x, y, (cz0 + z1) / 2, cwid + .004, .024, z1 - cz0, M.PLASTER, iA + .004 + i * .002, iA + .03 + i * .002, o);
    } else k.box(x, y, (cz0 + zf - TH) / 2, cwid + .004, .024, zf - TH - cz0, M.PLASTER, iA + .004 + i * .002, iA + .03 + i * .002, o);
  }
  // підлога
  const fz1 = v.glazed ? zg - .04 : zf - TH, fr = Math.round(2 * inner / .6), fw = 2 * inner / fr;
  for (let f = 0; f < floors; f++) {
    const z0 = cz0, z2 = f ? z1 - .1 : fz1, y = f ? UP : Y0;
    for (let i = 0; i < fr; i++) k.box(-inner + (i + .5) * fw, y + .028, (z0 + z2) / 2, fw, .05, z2 - z0, M.OAK, iA + .024 + i / fr * .016, iA + .044 + i / fr * .016, { type: GROWZ, g: G.room });
  }
  for (const r of rooms) furnish(k, r, ctx);
  ctx.q.rooms += rooms.length + (v.glazed ? 1 : 0);
  if (v.glazed) livingRoom(k, { S, inner, z1, zg, Lz, Yt, under, floors, UP }, ctx);

  ctx.q.roof += 2 * (Ls + .1) * Lr;
  return { S, L, zg, z1, Hw, Yt, half, zf, zb, inner, under, ridge: Yt + half * TAN + .36, rooms, wR, wL, nr, rl };
}

/** Ряд плит довжиною m зі зсувом. */
function splitRow(a, b, m, shift) {
  const out = [];
  let u = a, j = a + (shift || m);
  while (u < b - .02) {
    let v = Math.min(j, b);
    if (b - v < .14) v = b;
    out.push([u, v]); u = v; j = v + m;
  }
  return out;
}

// ---------------------------------------------------------------- вікна

function windowUnit(k, w, h, t0, ctx, vol) {
  const off = w.out * (TH / 2 + .05), W = h.b - h.a, H = h.y1 - h.y0, fr = .07, dp = .1;
  const from = w.ax === 'z' ? [w.out * 2.6, .5, 0] : [0, .5, w.out * 2.6];
  const o = { type: DROP, from, g: G.fac };
  const bar = (u, y, du, dy, m = M.FRAME, dd = dp, of = off) => k.box(...onWall(w, u, y, of), ...dimWall(w, du, dy, dd), m, t0, t0 + .02, o);
  const uc = (h.a + h.b) / 2, yc = (h.y0 + h.y1) / 2;
  bar(h.a + fr / 2, yc, fr, H); bar(h.b - fr / 2, yc, fr, H);
  bar(uc, h.y1 - fr / 2, W - 2 * fr, fr); bar(uc, h.y0 + fr / 2, W - 2 * fr, fr);
  // відкоси: темна рамка навколо отвору в товщі утеплювача
  const rv = w.out * (TH / 2 + WOOL_T / 2 + .012), rd = WOOL_T + .06;
  bar(h.a - .012, yc, .024, H + .05, M.ROOF, rd, rv); bar(h.b + .012, yc, .024, H + .05, M.ROOF, rd, rv);
  bar(uc, h.y1 + .012, W, .024, M.ROOF, rd, rv); bar(uc, h.y0 - .012, W + .04, .024, M.ROOF, rd + .04, rv);
  // внутрішні укоси й підвіконня
  const iw = -w.out * .01, it = .872, io = { type: GROWY, g: G.fac }, lin = (u, y, du, dy, m) => k.box(...onWall(w, u, y, iw), ...dimWall(w, du, dy, TH + .03), m, it, it + .02, io);
  lin(h.a + .009, yc, .018, H, M.PLASTER); lin(h.b - .009, yc, .018, H, M.PLASTER); lin(uc, h.y1 - .009, W, .018, M.PLASTER); lin(uc, h.y0 + .012, W, .024, M.OAK);
  const cuts = [h.a + fr];
  if (h.slider) { bar(uc, yc, .08, H - 2 * fr); cuts.push(uc); }
  else if (W > 1.5) { bar(uc, yc, fr, H - 2 * fr); cuts.push(uc); }
  if (h.entry) {
    const d0 = h.a + fr + .82;
    bar(d0, yc, fr, H - 2 * fr);
    bar((h.a + fr + d0) / 2, yc, d0 - h.a - fr, H - 2 * fr, M.DARK, .06);
    bar(d0 - .12, h.y0 + 1.15, .03, 1.1, M.STEEL, .1, off + w.out * .06);
    cuts[0] = d0;
    ctx.entry = { p: k.p(...onWall(w, uc, Y0, w.out * .9)), u: uc, w };
    k.box(...onWall(w, h.b + .32, h.y0 + 1.75, w.out * (TH / 2 + WOOL_T + .09)), .1, .22, .1, M.STEEL, .955, .965, { g: G.fac });
    k.box(...onWall(w, h.b + .32, h.y0 + 1.63, w.out * (TH / 2 + WOOL_T + .09)), .07, .03, .07, M.LAMP, .955, .965, { g: G.fac });
  }
  cuts.push(h.b - fr);
  const n = w.ax === 'z' ? [w.out, 0, 0] : [0, 0, w.out];
  for (let i = 0; i < cuts.length - 1; i++) {
    const u0 = cuts[i], u1 = cuts[i + 1], y0 = h.y0 + fr, y1 = h.y1 - fr;
    k.pane([onWall(w, u0, y0, off), onWall(w, u1, y0, off), onWall(w, u1, y1, off), onWall(w, u0, y1, off)], n, t0 + .012);
  }
  ctx.q.glass += W * H;
  k.panes.push({ p: k.p(...onWall(w, uc, yc, w.out * (TH / 2 + .2))), n: k.v(...n), a: W * H, side: w.side });
  void vol;
}

/** Скляний фронтон від підлоги до гребеня. */
function glazedGable(k, { zg, inner, under, floors, UP }, t0, ctx) {
  const n = Math.max(3, Math.round(2 * inner / 1.7) | 1), w = 2 * inner / n, o = { type: DROP, from: [0, 1.2, 3], g: G.fac };
  const top = (x) => under(x) - .1;
  const tr = [Y0 + 2.5]; if (floors > 1) tr.push(UP + 2.3);
  const a = Math.atan(TAN), Lsl = inner / Math.cos(a);
  for (let i = 0; i <= n; i++) {
    const x = -inner + i * w, xx = clamp(x, -inner + .04, inner - .04), h = top(Math.abs(xx)) - Y0;
    k.box(xx, Y0 + h / 2, zg, .075, h, .12, M.FRAME, t0 + i * .0015, t0 + .022 + i * .0015, o);
  }
  for (const s of [-1, 1]) {
    k.box(s * inner / 2, under(inner / 2) - .1, zg, Lsl, .1, .12, M.FRAME, t0 + .008, t0 + .03, { ...o, tilt: -s * a });
  }
  for (const y of tr) k.box(0, y + .05, zg, 2 * inner, .1, .12, M.FRAME, t0 + .006, t0 + .028, o);
  k.box(0, Y0 + .03, zg, 2 * inner, .06, .12, M.FRAME, t0, t0 + .02, o);
  const door = (n - 1) / 2;
  for (let i = 0; i < n; i++) {
    const x0 = -inner + i * w + .03, x1 = x0 + w - .06;
    if (i !== door) k.pane([[x0, Y0 + .06, zg], [x1, Y0 + .06, zg], [x1, tr[0], zg], [x0, tr[0], zg]], [0, 0, 1], t0 + .016 + i * .001);
    else k.pane([[x0 + w * .96, Y0 + .06, zg - .09], [x1 + w * .96, Y0 + .06, zg - .09], [x1 + w * .96, tr[0], zg - .09], [x0 + w * .96, tr[0], zg - .09]], [0, 0, 1], t0 + .02);
    if (tr[1]) k.pane([[x0, tr[0] + .1, zg], [x1, tr[0] + .1, zg], [x1, tr[1], zg], [x0, tr[1], zg]], [0, 0, 1], t0 + .018);
    const yb = tr[tr.length - 1] + .1, pts = [[x0, yb, zg], [x1, yb, zg]];
    const yR = top(Math.abs(x1)), yL = top(Math.abs(x0));
    if (yR > yb) pts.push([x1, yR, zg]);
    if (x0 < 0 && x1 > 0) pts.push([0, top(0), zg]);
    if (yL > yb) pts.push([x0, yL, zg]);
    if (pts.length > 2) k.pane(pts, [0, 0, 1], t0 + .02);
  }
  const area = 2 * inner * (under(inner) - Y0) + inner * inner * TAN;
  ctx.q.glass += area;
  k.panes.unshift({ p: k.p(0, Y0 + 1.9, zg + .3), n: k.v(0, 0, 1), a: area * 1.1, big: true });
}

// ---------------------------------------------------------------- меблі

function livingRoom(k, r, ctx) {
  const { inner, z1, zg, Lz, under } = r, g = G.room, y = Y0 + .055;
  const t = (f) => .9 + f * .05;
  const o = { type: DROP, from: [0, .7, 0], g };
  const B = (x, yy, z, sx, sy, sz, m, f, e = {}) => k.box(x, y + yy + sy / 2, z, sx, sy, sz, m, t(f), t(f) + .014, { ...o, ...e });
  const q = clamp(inner / 4.5, .72, 1);

  // кухня вздовж перегородки, по обидва боки від проходу
  const kz = z1 + .42, kw = inner - .82;
  for (const s of [-1, 1]) {
    const x0 = s * (.78 + kw / 2);
    if (r.floors > 1 && s < 0) continue;
    B(x0, 0, kz, kw, .86, .62, M.DARK, .05); B(x0, .86, kz, kw + .02, .04, .65, M.STONE, .08);
    B(x0, 1.45, kz - .13, kw, .75, .36, M.OAK, .1); B(x0, 1.43, kz - .05, kw - .1, .012, .05, M.LAMP, .4);
    if (s > 0) B(s * (inner - .32), 0, kz, .62, 2.35, .64, M.DARK, .12);
  }
  // острів
  const iz = z1 + 2.15, iw = Math.min(2.6, inner * 1.1);
  B(0, 0, iz, iw, .86, .85, M.OAK, .16); B(0, .86, iz, iw + .1, .05, .98, M.STONE, .2);
  for (let i = -1; i <= 1; i++) {
    B(i * iw * .3, .62, iz + .78, .38, .05, .38, M.OAK, .26);
    for (const [dx, dz] of [[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]]) B(i * iw * .3 + dx, 0, iz + .78 + dz, .025, .62, .025, M.STEEL, .25);
    const lx = i * iw * .32;
    B(lx, 1.62, iz, .2, .2, .2, M.LAMP, .5, { bev: 3 });
    k.box(lx, (y + 1.82 + under(lx)) / 2, iz, .012, under(lx) - y - 1.82, .012, M.STEEL, t(.5), t(.5) + .01, { g: G.roof });
  }
  k.lamps.push({ p: k.p(0, y + 1.75, iz), c: 1.15 });

  // вітальня: диван, килим, столик, камін
  const front = zg - .9, sx = -inner * .42, sz = front - 1.6;
  B(sx + .1, 0, sz - .1, 3 * q, .02, 2.5, M.LINEN, .3);
  B(sx - 1.15 * q, .1, sz, .95, .32, 2.5, M.FABRIC, .36, { bev: 1 }); B(sx - 1.52 * q, .1, sz, .24, .72, 2.5, M.FABRIC, .38, { bev: 1 });
  B(sx - .2 * q, .1, sz - 1.0, 1.7 * q, .32, .95, M.FABRIC, .37, { bev: 1 }); B(sx - .2 * q, .1, sz - 1.38, 1.7 * q, .72, .24, M.FABRIC, .39, { bev: 1 });
  B(sx - 1.1 * q, .42, sz + .75, .5, .16, .5, M.LINEN, .46, { bev: 2, yaw: .3 }); B(sx - 1.1 * q, .42, sz - .2, .5, .16, .5, M.BOOK, .47, { bev: 2, yaw: -.2 });
  B(sx + .55 * q, 0, sz + .25, .95, .3, .7, M.OAK, .42);
  B(sx + .5 * q, .3, sz + .2, .3, .04, .22, M.BOOK, .5); B(sx + .7 * q, .3, sz + .35, .1, .2, .1, M.WHITE, .5, { bev: 2 });
  B(-inner + .35, 0, sz + 1.6, .05, 1.65, .05, M.STEEL, .44); B(-inner + .35, 1.55, sz + 1.6, .34, .3, .34, M.LAMP, .5, { bev: 2 });
  k.lamps.push({ p: k.p(-inner + .7, y + 1.6, sz + 1.3), c: .8 });

  // стіл
  const tx = inner * .5, tz = Math.min(front - 1.3, iz + 3.2);
  B(tx, .72, tz, 1 * q, .05, 2.1, M.OAK, .3);
  for (const dz of [-.8, .8]) B(tx, 0, tz + dz, .7 * q, .72, .05, M.STEEL, .28);
  for (const s of [-1, 1]) for (const dz of [-.62, 0, .62]) {
    B(tx + s * .72 * q, .42, tz + dz, .42, .05, .42, M.FABRIC, .34, { bev: 1 }); B(tx + s * .92 * q, .46, tz + dz, .04, .42, .4, M.OAK, .35);
    for (const [ax, az] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) B(tx + s * .72 * q + ax, 0, tz + dz + az, .025, .42, .025, M.STEEL, .33);
  }
  for (const dz of [-.5, .5]) {
    B(tx, 1.55, tz + dz, .34, .16, .34, M.LAMP, .52, { bev: 2 });
    k.box(tx, (y + 1.7 + under(tx)) / 2, tz + dz, .012, under(tx) - y - 1.7, .012, M.STEEL, t(.52), t(.52) + .01, { g: G.roof });
  }
  B(tx, .77, tz, .2, .24, .2, M.WHITE, .5, { bev: 2 });
  k.lamps.push({ p: k.p(tx, y + 1.5, tz), c: 1.05 });

  // піч і димар
  const fx = -inner + .55, fz = z1 + (r.floors > 1 ? 5.1 : 2.4);
  if (fz < zg - 1) {
    B(fx, 0, fz, .62, .1, .62, M.STEEL, .3); B(fx, .1, fz, .56, 1.15, .56, M.STEEL, .32, { bev: 1 });
    B(fx + .285, .45, fz, .012, .5, .36, M.FIRE, .5);
    k.box(fx, (y + 1.25 + under(fx) + .2) / 2, fz, .16, under(fx) + .2 - y - 1.25, .16, M.STEEL, t(.34), t(.34) + .012, { g, bev: 1 });
    k.box(fx, under(fx) + .75, fz, .2, 1.25, .2, M.STEEL, .69, .698, { type: GROWY, g: G.roof, bev: 1 });
    k.lamps.push({ p: k.p(fx + .8, y + .8, fz), c: .55, fire: true });
  }
  // полиця з книжками
  const bz = z1 + 1.1;
  if (r.floors === 1) for (let i = 0; i < 4; i++) {
    B(-inner + .18, 1.0 + i * .36, bz + .45, .28, .03, 1.1, M.OAK, .3 + i * .01);
    for (let j = 0; j < 9; j++) if (k.rand() > .22) B(-inner + .17, 1.03 + i * .36, bz + j * .105, .2, .2 + k.rand() * .09, .03 + k.rand() * .035, M.BOOK, .5 + j * .004);
  }
  // ґанок: два крісла
  for (const s of [-1, 1]) {
    const cx = s * .95 + inner * .58, cz = zg + 1.25;
    B(cx, .22, cz, .66, .12, .66, M.LINEN, .72, { bev: 1, yaw: -s * .22 }); B(cx, .3, cz - .32, .66, .5, .1, M.LINEN, .73, { bev: 1, yaw: -s * .22 });
    for (const dx of [-.36, .36]) B(cx + dx, 0, cz, .05, .46, .66, M.OAK, .71, { yaw: -s * .22 });
  }
  B(inner * .58, 0, zg + 1.35, .42, .36, .42, M.OAK, .74);
  void ctx; void Lz;
}

function furnish(k, r, ctx) {
  const g = G.room, y = r.y + .055, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, W = r.x1 - r.x0, D = r.z1 - r.z0, s = r.s;
  const o = { type: DROP, from: [0, .7, 0], g };
  const B = (x, yy, z, sx, sy, sz, m, f, e = {}) => k.box(x, y + yy + sy / 2, z, sx, sy, sz, m, .895 + f * .05, .909 + f * .05, { ...o, ...e });
  if (r.kind === 'bed' || r.kind === 'kid') {
    const bw = r.kind === 'bed' ? Math.min(1.7, W * .5) : 1, x = r.wide ? cx - W * .15 : cx + s * .25, z = r.z0 + 1.1;
    B(x, .06, z, bw + .1, .26, 2.05, M.OAK, .2); B(x, .32, z + .02, bw, .2, 1.98, M.LINEN, .25, { bev: 1 });
    B(x, .5, z + .35, bw + .05, .07, 1.3, r.kind === 'bed' ? M.FABRIC : M.BOOK, .3, { bev: 1 });
    B(x, 0, r.z0 + .06, bw + .5, 1.05, .07, M.OAK, .18);
    for (const d of r.kind === 'bed' ? [-1, 1] : [0]) B(x + d * bw * .24, .52, r.z0 + .38, .6, .14, .38, M.LINEN, .35, { bev: 2 });
    for (const d of [-1, 1]) {
      const nx = x + d * (bw / 2 + .3);
      if (nx > r.x0 + .25 && nx < r.x1 - .25) { B(nx, .15, r.z0 + .28, .42, .32, .38, M.OAK, .3); B(nx, .47, r.z0 + .28, .15, .22, .15, M.LAMP, .4, { bev: 2 }); }
    }
    const wl = Math.min(D - .5, 2);
    B(s > 0 ? r.x0 + .32 : r.x1 - .32, 0, r.z1 - wl / 2 - .05, .6, 2.3, wl, M.WHITE, .22);
    if (r.kind === 'bed') k.lamps.push({ p: k.p(x, y + 1.7, z + .4), c: .62, room: true });
  } else if (r.kind === 'work') {
    B(s > 0 ? r.x1 - .4 : r.x0 + .4, .7, cz, .7, .04, 1.6, M.OAK, .25);
    for (const d of [-.7, .7]) B(s > 0 ? r.x1 - .4 : r.x0 + .4, 0, cz + d, .6, .7, .04, M.STEEL, .24);
    B((s > 0 ? r.x1 - .4 : r.x0 + .4) - s * .1, .74, cz, .05, .36, .62, M.STEEL, .4);
    B(cx + s * .15, .1, cz, .5, .36, .5, M.FABRIC, .3, { bev: 1 }); B(cx - s * .1, .4, cz, .08, .5, .48, M.FABRIC, .32, { bev: 1 });
    for (let i = 0; i < 5; i++) { B(cx, .3 + i * .42, r.z0 + .17, W * .6, .03, .3, M.OAK, .2 + i * .01); for (let j = 0; j < 12; j++) if (k.rand() > .35) B(cx - W * .27 + j * W * .048, .33 + i * .42, r.z0 + .17, .035 + k.rand() * .03, .22 + k.rand() * .1, .2, M.BOOK, .35); }
    k.lamps.push({ p: k.p(cx, y + 1.7, cz), c: .5, room: true });
  } else if (r.kind === 'bath') {
    B(cx, 0, cz, W - .02, .014, D - .02, M.STONE, .1);
    B(r.x0 + .5, .01, cz + .1, .8, .56, 1.7, M.WHITE, .25, { bev: 1 }); B(r.x0 + .5, .5, cz + .1, .6, .075, 1.5, M.STONE, .27, { bev: 1 });
    B(cx + .4, .35, r.z0 + .28, 1.2, .42, .48, M.OAK, .25); B(cx + .4, .77, r.z0 + .28, 1.24, .05, .5, M.WHITE, .28); B(cx + .4, 1.05, r.z0 + .04, 1.1, .8, .03, M.STEEL, .3);
    B(r.x1 - .45, .05, r.z1 - .5, .4, .36, .55, M.WHITE, .3, { bev: 1 });
    k.lamps.push({ p: k.p(cx, y + 1.9, cz), c: .45, room: true });
  } else if (r.kind === 'hall') {
    B(r.x0 + .32, 0, r.z0 + .9, .6, 2.3, 1.6, M.OAK, .22); B(cx + .4, .4, r.z0 + .25, 1.2, .06, .38, M.OAK, .25);
    for (const d of [-.5, .5]) B(cx + .4 + d, 0, r.z0 + .25, .04, .4, .34, M.STEEL, .24);
    k.lamps.push({ p: k.p(cx, y + 1.9, cz), c: .55, room: true });
  }
}

// ---------------------------------------------------------------- увесь будинок

export function makeHouse(opts = {}) {
  const area = opts.area ?? 142, floors = opts.floors ?? 1, fac = opts.fac ?? 'larch';
  const d = dimsFor(area, floors);
  const { S, L, R } = d;
  const k = new Kit();
  const q = { slab: 0, blocks: 0, roof: 0, glass: 0, fac: 0, rafters: 0, rooms: 0, floor: area };

  // штабель крокв поряд із будинком
  const timber = (i) => { const p = k.p(-S / 2 - 4.1 + (i % 6) * .07, .3 + Math.floor((i % 60) / 6) * .21, L * .18); return p; };
  const ctx = { blocks: [], q, fac, timber, entry: null };

  const main = { S, L, R, Lz: d.Lz, floors, glazed: true };
  const vols = [];
  if (d.wing) { main.skipR = -L / 2 + d.wing.S + .15; main.passZ = -L / 2 + d.wing.S / 2; }
  k.at(0, 0, 0);
  const mv = volume(k, main, ctx);
  vols.push({ x: 0, z: 0, yaw: 0, S, L, zg: mv.zg, Yt: mv.Yt, ridge: mv.ridge });
  k.rects.push([0, 0, S / 2, L / 2]);
  if (d.wing) {
    const w = d.wing, x = S / 2 + w.L / 2, z = -L / 2 + w.S / 2;
    k.at(x, z, Math.PI / 2);
    const wv = volume(k, { S: w.S, L: w.L, R: 0, Lz: 0, floors: 1, glazed: false, noBack: true, dive: w.S / 2 - .3 }, ctx);
    vols.push({ x, z, yaw: Math.PI / 2, S: w.S, L: w.L, zg: w.L / 2, Yt: wv.Yt, ridge: wv.ridge });
    k.rects.push([x, z, w.L / 2, w.S / 2]);
    k.at(0, 0, 0);
  }

  // ---- кладка: ряд за рядом, блоки летять із палет
  const list = ctx.blocks.sort((p, r) => p.c - r.c);
  const only = list.filter((b) => !b.lintel);
  q.blocks = only.length;
  const palX = d.wing ? S / 2 + 3.4 : S / 2 + 3.6, pals = [];
  for (let i = 0; i < 7; i++) pals.push([palX + (i % 2) * 1.75, (i >> 1) * 1.7 - (d.wing ? -1 : L * .12)]);
  if (d.wing) for (const p of pals) p[1] += L / 2 - 6.2;
  const per = 30, slots = pals.length * per, n = only.length;
  let i = 0;
  const w0 = ST.walls[0] + .014, w1 = .474;
  for (const b of list) {
    const f = i / n, t0 = w0 + f * (w1 - w0 - .02);
    k.at(...b.k);
    if (b.lintel) { k.box(...b.pos, ...b.dim, M.CONC, t0, t0 + .018, { type: DROP, from: [0, 3, 0], g: G.wall }); continue; }
    const s = i % slots, pl = pals[Math.floor(s / per)], c = s % per;
    const from = [pl[0] - .3 + (c % 2) * .61, .29 + Math.floor(c / 6) * .255, pl[1] - .31 + (Math.floor(c / 2) % 3) * .31];
    // довга сторона блока вздовж X до польоту, далі обертається на місце
    const along = b.wall.ax === 'z';
    const [sx, sy, sz] = b.dim;
    k.box(...b.pos, along ? sz : sx, sy, along ? sx : sz, M.BLOCK, t0, t0 + .02, { type: FLY, from, arc: 1.5 + k.rand() * 1.2, g: b.top ? G.roof : G.wall, out: -PALLET_T, yaw: along ? Math.PI / 2 : 0 });
    i++;
  }
  k.at(0, 0, 0);
  for (const [px, pz] of pals) {
    for (const dz of [-.42, 0, .42]) k.box(px, .06, pz + dz, 1.24, .1, .1, M.PINE, PALLET_T - .004, PALLET_T + .004, { out: ST.walls[1] - .01 });
    for (let j = 0; j < 5; j++) k.box(px - .5 + j * .25, .135, pz, .16, .03, 1, M.PINE, PALLET_T - .004, PALLET_T + .004, { out: ST.walls[1] - .01 });
  }

  siteWorks(k, { S, L, d, q });
  outside(k, { S, L, R, d, mv, ctx });

  // ---- відомість і гроші
  q.concrete = Math.round(q.slab * .3);
  const est = estimate({ area, floors, fac, q, S, L, wing: d.wing });

  const lamps = [...k.lamps.filter((l) => !l.room), ...k.lamps.filter((l) => l.room)].slice(0, 8);
  const panes = k.panes.sort((p, r) => (r.big ? 1 : 0) - (p.big ? 1 : 0) || (r.n[0] > .5 || r.n[2] > .5 ? 1 : 0) - (p.n[0] > .5 || p.n[2] > .5 ? 1 : 0) || r.a - p.a).slice(0, 8);
  const ex = d.wing ? S / 2 + d.wing.L : S / 2;
  return {
    area, floors, fac, S, L, R, wing: d.wing, q, est, vols, rects: k.rects, lamps, panes,
    boxes: new Float32Array(k.d), glass: new Float32Array(k.glass), count: k.d.length / 20, balls: new Float32Array(k.b),
    height: mv.ridge, zg: mv.zg, z1: mv.z1, Yt: mv.Yt, inner: mv.inner,
    center: [(ex - S / 2) / 2, 0, 0], radius: Math.hypot((ex + S / 2) / 2, L / 2 + 1.4),
    plot: [(ex - S / 2) / 2, .6, (ex + S / 2) / 2 + 5.4, L / 2 + 5.6], y0: Y0,
  };
}

// ---------------------------------------------------------------- розмітка й плита

function siteWorks(k, { S, L, d, q }) {
  const foot = [[-S / 2, -L / 2, S / 2, L / 2]];
  if (d.wing) foot.push([S / 2, -L / 2, S / 2 + d.wing.L, -L / 2 + d.wing.S]);
  const x1 = d.wing ? S / 2 + d.wing.L : S / 2, m = 1.25;
  // обноска: кілочки, дошки, шнур по осях
  const cornersX = [-S / 2, x1], cornersZ = [-L / 2, L / 2];
  let t = .006;
  for (const cx of cornersX) for (const cz of cornersZ) {
    const ox = Math.sign(cx) || 1, oz = Math.sign(cz), X = cx === x1 && d.wing && oz > 0 ? S / 2 : cx;
    const px = X + ox * m, pz = cz + oz * m;
    for (const [ax, az] of [[0, 0], [-ox * 1.5, 0], [0, -oz * 1.5]]) k.box(px + ax, .32, pz + az, .055, .85, .055, M.PEG, t, t + .008, { type: DROP, from: [0, 1.4, 0], out: .118 });
    k.box(px - ox * .75, .58, pz, 1.7, .11, .028, M.PINE, t + .004, t + .012, { type: DROP, from: [0, 1, 0], out: .118 });
    k.box(px, .58, pz - oz * .75, .028, .11, 1.7, M.PINE, t + .004, t + .012, { type: DROP, from: [0, 1, 0], out: .118 });
    t += .004;
  }
  const cord = (ax, az, bx, bz, i) => {
    const len = Math.hypot(bx - ax, bz - az), alongX = Math.abs(bx - ax) > Math.abs(bz - az);
    k.box((ax + bx) / 2, .645, (az + bz) / 2, alongX ? len : .022, .022, alongX ? .022 : len, M.CORD, .024 + i * .004, .036 + i * .004, { type: alongX ? GROWX : GROWZ, out: .1 });
  };
  let i = 0;
  for (const z of cornersZ) cord(-S / 2 - m - .2, z, (z > 0 ? S / 2 : x1) + m + .2, z, i++);
  for (const x of [-S / 2, S / 2]) cord(x, -L / 2 - m - .2, x, L / 2 + m + .2, i++);
  if (d.wing) { cord(-S / 2 - m, -L / 2 + d.wing.S, x1 + m + .2, -L / 2 + d.wing.S, i++); cord(x1, -L / 2 - m, x1, -L / 2 + d.wing.S + m, i++); }
  // нівелір на тринозі
  const tx = S / 2 + 2.9, tz = L / 2 + 1.7;
  for (let j = 0; j < 3; j++) { const a = j * 2.094 + .4; k.box(tx + Math.cos(a) * .24, .68, tz - Math.sin(a) * .24, .05, 1.42, .035, M.PINE, .012, .02, { type: DROP, from: [0, .8, 0], yaw: a, tilt: .34, out: .128 }); }
  k.box(tx, 1.4, tz, .16, .06, .16, M.STEEL, .016, .023, { out: .128 }); k.box(tx, 1.53, tz, .16, .17, .26, M.CORD, .018, .025, { out: .128 });

  for (const [ax, az, bx, bz] of foot) {
    const w = bx - ax, l = bz - az, cx = (ax + bx) / 2, cz = (az + bz) / 2;
    q.slab += w * l;
    k.box(cx, .05, cz, w + 1.3, .12, l + 1.3, M.GRAVEL, .066, .084, { type: GROWY });
    // утеплювач під плитою
    let r = 0;
    for (let z = az; z < bz - .05; z += .6, r++) for (const [p0, p1] of splitRow(ax, bx, 1.2, r % 2 ? .6 : 0)) {
      const h = Math.min(.6, bz - z), tt = .092 + ((z - az) / l * .75 + (p0 - ax) / w * .25) * .022;
      k.box((p0 + p1) / 2, .15, z + h / 2, p1 - p0 - .012, .09, h - .012, M.EPS, tt, tt + .012, { type: DROP, from: [0, 1.6, 0] });
    }
    // опалубка
    const bl = 2.4;
    for (const z of [az, bz]) for (const [p0, p1] of splitRow(ax, bx, bl, 0)) k.box((p0 + p1) / 2, .24, z + (z === az ? -.02 : .02), p1 - p0 - .01, .36, .035, M.PINE, .116 + (p0 - ax) / w * .008, .127 + (p0 - ax) / w * .008, { type: DROP, from: [0, .9, 0], out: .205 });
    for (const x of [ax, bx]) for (const [p0, p1] of splitRow(az, bz, bl, 0)) k.box(x + (x === ax ? -.02 : .02), .24, (p0 + p1) / 2, .035, .36, p1 - p0 - .01, M.PINE, .118 + (p0 - az) / l * .012, .13 + (p0 - az) / l * .012, { type: DROP, from: [0, .9, 0], out: .205 });
    for (let z = az + .6; z < bz; z += 1.2) for (const s of [-1, 1]) { const x = s < 0 ? ax - .07 : bx + .07; k.box(x, .2, z, .05, .52, .05, M.PEG, .124, .131, { type: DROP, from: [0, .8, 0], out: .206 }); k.box(x + s * .24, .16, z, .5, .04, .04, M.PEG, .126, .133, { tilt: -s * .62, out: .206 }); }
    for (let x = ax + .6; x < bx; x += 1.2) for (const z of [az - .07, bz + .07]) k.box(x, .2, z, .05, .52, .05, M.PEG, .124, .131, { type: DROP, from: [0, .8, 0], out: .206 });
    // арматура
    const nx = Math.round(l / .3), nz = Math.round(w / .3);
    for (let j = 1; j < nx; j++) k.box(cx, .235, az + j * l / nx, w - .1, .016, .016, M.REBAR, .134 + j / nx * .016, .144 + j / nx * .016, { type: GROWX });
    for (let j = 1; j < nz; j++) k.box(ax + j * w / nz, .252, cz, .016, .016, l - .1, M.REBAR, .15 + j / nz * .012, .162 + j / nz * .012, { type: GROWZ });
    // бетон: заливаємо смугами
    const ns = Math.max(6, Math.round(l / 1.2));
    for (let j = 0; j < ns; j++) k.box(cx, .19, az + (j + .5) * l / ns, w, .34, l / ns, M.SLAB, .172 + j / ns * .02, .184 + j / ns * .02, { type: GROWY });
  }
  // побутівка й штабель дощок
  const bx = -S / 2 - 6.6, bz = -L * .12;
  k.box(bx, 1.5, bz, 2.4, 2.5, 6, M.CABIN, .012, .03, { type: DROP, from: [0, 4, 0], out: .905 });
  k.box(bx + 1.215, 1.35, bz + 1.7, .03, 2, .85, M.DARK, .02, .034, { out: .905 }); k.box(bx + 1.215, 1.85, bz - .8, .03, .9, 1.3, M.STEEL, .02, .034, { out: .905 });
  for (const z of [-2.4, 2.4]) k.box(bx, .13, bz + z, 2.2, .26, .3, M.CONC, .008, .016, { out: .905 });
}

// ---------------------------------------------------------------- тераса, доріжка, риштування

function outside(k, { S, L, R, d, mv, ctx }) {
  const zg = mv.zg, z2 = L / 2 + 2.7, w = S - .02;
  // тераса
  const len = z2 - zg, nb = Math.round(len / .15);
  for (let i = 0; i < nb; i++) k.box(0, Y0 + .012, zg + .06 + (i + .5) * (len - .06) / nb, i * .15 < R ? w - .64 : w, .035, (len - .06) / nb + .0004, M.DECK, .832 + i / nb * .02, .842 + i / nb * .02, { type: DROP, from: [0, .8, .6], g: G.fac });
  for (const x of [-w / 2 + .1, 0, w / 2 - .1]) k.box(x, .18, (L / 2 + z2) / 2, .12, .3, 2.6, M.PINE, .824, .834, { type: GROWY });
  k.box(0, .204, z2 - .02, w, .312, .04, M.DECK, .845, .852, { type: GROWX });
  k.box(-w / 2 + .02, .204, (L / 2 + z2) / 2, .04, .312, 2.7, M.DECK, .845, .852, { type: GROWZ }); k.box(w / 2 - .02, .204, (L / 2 + z2) / 2, .04, .312, 2.7, M.DECK, .845, .852, { type: GROWZ });
  k.box(0, .1, z2 + .22, 3, .18, .42, M.DECK, .848, .856);
  k.rects.push([0, (L / 2 + z2) / 2 + .2, w / 2, (z2 - L / 2) / 2 + .3]);
  // світильники на обшивці ґанку
  for (const s of [-1, 1]) { k.box(s * (S / 2 - TH - .08), Y0 + 2, zg + 1.2, .09, .24, .1, M.STEEL, .955, .965, { g: G.fac }); k.box(s * (S / 2 - TH - .08), Y0 + 1.87, zg + 1.2, .06, .02, .07, M.LAMP, .955, .965, { g: G.fac }); }
  // доріжка до дверей
  if (ctx.entry) {
    const ez = ctx.entry.p[2], ex = S / 2 + 1.5;
    k.box(S / 2 + .85, .14, ez, 1, .2, 1.7, M.PAVER, .905, .913);
    let i = 0;
    for (let z = ez; z < z2 - .4; z += .78) k.box(ex + .35, .045, z, 1.15, .07, .7, M.PAVER, .908 + i * .0015, .916 + i++ * .0015, { type: DROP, from: [0, .5, 0] });
    k.rects.push([ex + .1, (ez + z2) / 2 - .3, .95, (z2 - ez) / 2 + .1]);
  }
  // риштування вздовж фасаду
  const z0 = d.wing ? -L / 2 + d.wing.S + .6 : -L / 2 + .3, z1 = L / 2 - .3, x0 = S / 2 + .55, x1 = S / 2 + 1.5, H = mv.Yt, out = .846, nz = Math.max(2, Math.round((z1 - z0) / 2.4));
  for (let i = 0; i <= nz; i++) {
    const z = z0 + i * (z1 - z0) / nz, t = .704 + i / nz * .008;
    for (const x of [x0, x1]) k.box(x, H / 2 + .1, z, .045, H + .2, .045, M.STEEL, t, t + .01, { type: GROWY, out: out + i / nz * .006 });
    for (let y = 1.9; y < H; y += 1.95) k.box((x0 + x1) / 2, y, z, x1 - x0, .04, .04, M.STEEL, t + .004, t + .012, { out });
  }
  for (let y = 1.95; y < H + .1; y += 1.95) for (let i = 0; i < nz; i++) {
    const z = z0 + (i + .5) * (z1 - z0) / nz, l = (z1 - z0) / nz;
    for (const x of [.24, .7]) k.box(x0 + x, y + .03, z, .4, .04, l - .04, M.PINE, .714 + i / nz * .006, .722 + i / nz * .006, { type: DROP, from: [0, 1, 0], out: out + i / nz * .005 });
    k.box(x1, y + 1, z, .035, .035, l, M.STEEL, .716, .724, { out }); k.box(x1, y + .5, z, .035, .035, l, M.STEEL, .716, .724, { out });
  }
  // тимчасові підпірки під гребеневий брус: стоять, доки крокви не зв'язано затяжками
  const rA = ST.roof[0], h = mv.Yt + mv.half * TAN - .21 - Y0, off = { out: rA + .098 };
  for (const z of [mv.zf - .45, zg - 2.15]) {
    k.box(0, Y0 + h / 2, z, .12, h, .12, M.PINE, rA + .001, rA + .011, { ...off, type: GROWY });
    for (const s of [-1, 1]) k.box(s * .45, Y0 + .76, z, 1.72, .1, .045, M.PINE, rA + .006, rA + .014, { ...off, type: DROP, from: [0, .8, 0], tilt: -s * 1.03 });
  }
}

// ---------------------------------------------------------------- кошторис із моделі

export const laidAt = (T, n) => Math.round(n * clamp((T - ST.walls[0] - .034) / (.474 - ST.walls[0] - .034), 0, 1));

export const RATE = {
  site: 62000, siteM2: 260, slab: 3250, block: 430, roof: 2950, glass: 8200, fac: { larch: 3180, graphite: 2950, white: 2100 }, inside: 11300, keys: 1000,
};

export function estimate({ area, floors, fac, q }) {
  const r = (v) => Math.round(v / 100) * 100;
  const sum = {
    site: r(RATE.site + RATE.siteM2 * area),
    slab: r(RATE.slab * q.slab),
    walls: r(RATE.block * q.blocks * (floors > 1 ? 1.08 : 1)),
    roof: r(RATE.roof * q.roof),
    warm: r(RATE.glass * q.glass + RATE.fac[fac] * q.fac),
    inside: r(RATE.inside * area),
    keys: r(RATE.keys * area),
  };
  // тривалість росте повільніше за обсяг: на більший дім виходить більша бригада
  const wk = (base, k, min) => Math.max(min, Math.round(base * Math.pow(k, .66)));
  const weeks = {
    site: 1,
    slab: wk(3, q.slab / 190, 2),
    walls: wk(6, q.blocks / 1797, 3),
    roof: wk(3, q.roof / 259, 2),
    warm: wk(4, (q.fac + q.glass) / 221, 3),
    inside: wk(10, area / 142, 6),
    keys: 1,
  };
  const upto = { box: ['site', 'slab', 'walls', 'roof'], warm: ['site', 'slab', 'walls', 'roof', 'warm'], full: STAGES };
  const pack = {};
  for (const [name, list] of Object.entries(upto)) {
    const total = list.reduce((s, i) => s + sum[i], 0);
    pack[name] = { total, weeks: list.reduce((s, i) => s + weeks[i], 0), m2: Math.round(total / area / 10) * 10, stages: list };
  }
  return { sum, weeks, pack };
}
