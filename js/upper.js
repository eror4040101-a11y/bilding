// Двоповерховий «ОСНОВА». Низ темний і скляний, верхній поверх стоїть на ньому окремим
// об'ємом: виходить уперед над терасою, має рамку, балкон на всю ширину і вікна в одну вісь
// з нижніми. Стіни, дах і фасад кладе volume() з house.js, тут усе, чого немає в одноповерхового.

import { M, G, ST, DROP, GROWX, GROWY, GROWZ, BH, Y0, TH, TP, WOOL_T, snap, clamp, solids, rects, splitRow, onWall, dimWall } from './kit.js';

export const UP = Y0 + 3;       // підлога другого поверху
export const YS = Y0 + 2.68;    // низ верхнього об'єму
export const BELT = 11;         // ряд кладки, замість якого йде залізобетонний пояс
export const TWO = { Hw: 5.25, tan: .8, R: 1.8, corner: 3 };
export const SKIN = { larch: M.LARCH, graphite: M.CHAR, white: M.RENDER };
export const BASE = { larch: 'graphite', graphite: 'larch', white: 'graphite' };

const CEIL = Y0 + 2.735;        // стеля першого поверху і підшивка над терасою

/** Обидва поверхи займають усю довжину, мінус проріз під сходи. */
export function dimsTwo(area) {
  const R = TWO.R, S = area < 118 ? 7.2 : area < 170 ? 8.4 : 9.6;
  const L = +snap((area + 6.5) / (2 * (S - 2 * TH) * .88) + TH + R).toFixed(2);
  return { S, L, R, Lz: +snap(clamp((L - R - TH) * .42, 4.2, 6.6)).toFixed(2), floors: 2, wing: null };
}

// ---------------------------------------------------------------- план

/** Унизу вітальня зі скляним кутом, передпокій зі сходами й ванна; угорі спальня з балконом і кімнати. */
export function planTwo({ inner, back, z1, zg, zf, zb, under, tn }) {
  const cw = .66, low = Y0 + 2.5, high = UP + 2, Lb = z1 - back;
  const hR = [], hL = [], hB = [], hF = [], walls = [], rooms = [];
  const at = (v) => zb + Math.round((v - zb) / .3) * .3;
  const win = (list, c, w, y0, y1, extra = {}) => list.push({ a: +(c - w / 2).toFixed(3), b: +(c + w / 2).toFixed(3), y0, y1, win: true, trim: .045, ...extra });
  const hall = Lb < 6.2 ? Lb : 3.6, nR = hall < Lb ? Math.max(1, Math.round((Lb - hall) / 3.6)) : 0, nL = Math.max(2, Math.round(Lb / 3.2));
  const cR = [z1, ...Array.from({ length: nR + 1 }, (_, i) => z1 - hall - (nR ? (Lb - hall) * i / nR : 0))];
  const cL = Array.from({ length: nL + 1 }, (_, i) => z1 - Lb * i / nL), mid = (c, i) => (c[i] + c[i + 1]) / 2;

  // під виносом стін немає: там тераса, тож блоки починаються лише за склом
  const open = (a) => ({ a, b: zf + 1, y0: Y0, y1: UP - BH, pass: true, noLintel: true }), axis = zg - TWO.corner / 2;
  hR.push(open(zg - TWO.corner)); win(hR, axis, 2.4, UP, high, { rail: true });
  win(hR, at(z1 - .9), 1.2, Y0, low, { entry: true }); win(hR, at(z1 - .9), 1.2, UP, high, { rail: true });
  win(hR, at(z1 - 2.6), 1.2, Y0, high, { tall: true, bars: [low, UP] });
  for (let i = 1; i <= nR; i++) { const c = at(mid(cR, i)); win(hR, c, 1.8, Y0, low); win(hR, c, 1.8, UP, high, { rail: true }); }
  if (!nR && Lb > 4.8) { const c = at((back + z1 - 3.6) / 2); win(hR, c, .9, Y0, low); win(hR, c, .9, UP, high, { rail: true }); }
  hL.push(open(zg + .12)); win(hL, axis, 2.4, Y0, low, { slider: true }); win(hL, axis, 2.4, UP, high, { rail: true });
  for (let i = 0; i < nL; i++) {
    const c = at(mid(cL, i));
    if (i) { win(hL, c, 1.8, Y0, low); win(hL, c, 1.8, UP, high, { rail: true }); } else { win(hL, c, .9, Y0 + 1.25, low); win(hL, c, .9, UP + 1, high); }
  }
  win(hB, 0, 1.2, Y0, low); win(hB, 0, 1.2, UP, high, { rail: true });

  for (let f = 0; f < 2; f++) {
    const y = f ? UP : Y0, n = f ? 9 : BELT, o = { y, n, part: true, f }, door = (c) => ({ a: c - .45, b: c + .45, y0: y, y1: y + (f ? 2 : 2.25), door: true });
    walls.push(f
      ? { ax: 'x', at: z1, a: -inner, b: inner, th: TP * 1.5, holes: [door(0)], gable: { half: inner, y: under(inner) - .02, tan: tn }, tall: true, ...o }
      : { ax: 'x', at: z1, a: -inner, b: inner, th: TP * 1.5, holes: [{ a: -cw, b: cw, y0: y, y1: low }], ...o });
    walls.push({ ax: 'z', at: -cw - TP / 2, a: back, b: z1 - TP * .75, th: TP, holes: Array.from({ length: nL }, (_, i) => door(mid(cL, i))), ...o });
    for (let i = 1; i < nL; i++) walls.push({ ax: 'x', at: cL[i], a: -inner, b: -cw - TP, th: TP, holes: [], ...o });
    if (nR) walls.push({ ax: 'z', at: cw + TP / 2, a: back, b: cR[1] + TP / 2, th: TP, holes: Array.from({ length: nR }, (_, i) => door(mid(cR, i + 1))), cap: true, ...o });
    for (let i = 1; i <= nR; i++) walls.push({ ax: 'x', at: cR[i], a: cw + TP, b: inner, th: TP, holes: [], ...o });
    for (let i = 0; i < nL; i++) rooms.push({ s: -1, f, kind: !i ? 'bath' : f ? 'bed' : 'work', x0: -inner, x1: -cw - TP, z0: cL[i + 1] + TP / 2, z1: cL[i] - TP / 2, y });
    for (let i = 1; i <= nR; i++) rooms.push({ s: 1, f, kind: f ? 'kid' : 'bed', x0: cw + TP, x1: inner, z0: cR[i + 1] + TP / 2, z1: cR[i] - TP / 2, y });
  }

  // сходи на два марші біля правої стіни, перед ними скло на обидва поверхи
  const go = Math.min(.27, (inner - cw - TP - .92) / 7), z0 = z1 - 3.54;
  const stair = { go, x0: inner - .92 - 7 * go, x1: inner, z0, z9: z0 + 1.86, zB: z0 + .46, zA: z0 + 1.4 };
  return { walls, rooms, hR, hL, hB, hF, stair };
}

// ---------------------------------------------------------------- каркас

/** Стійки під виносом, пояс по стінах, плита з прорізом і балконом. Пояс і плита лягають, коли кладка дійде до них. */
export function frameTwo(k, e, ctx) {
  const { half, inner, zf, zg, back, stair: st, outer } = e, yb = UP - BH, o = { type: GROWY, g: G.wall };
  for (const [x, z] of [[-half + .15, zf - .15], [half - .15, zf - .15], [half - .1, zg]]) k.box(x, (Y0 + yb) / 2, z, .13, yb - Y0, .13, M.FRAME, .256, .268, o);
  ctx.late.push((t) => {
    for (const w of outer) {
      const tall = w.holes.filter((h) => h.tall).map((h) => [h.a, h.b]);
      for (const [a, b] of solids(w.a, w.b, tall)) for (const [p, q] of splitRow(a, b, 3, 0)) k.box(...onWall(w, (p + q) / 2, UP - BH / 2, 0), ...dimWall(w, q - p, BH, TH), M.CONC, t + .002, t + .014, o);
    }
    k.box(0, UP - BH / 2, zf - TH / 2, 2 * inner, BH, TH, M.CONC, t + .004, t + .016, o);
    const cut = [{ a: st.z0, b: st.z9, y0: st.x0, y1: inner }];
    for (const [za, zc, xa, xb] of rects(back, zf - TH, -inner, inner, cut)) for (const [p, q] of splitRow(za, zc, 2.4, 0)) {
      const f = (p - back) / (zf - back);
      ctx.q.deck += (q - p) * (xb - xa);
      k.box((xa + xb) / 2, UP - .1, (p + q) / 2, xb - xa, .2, q - p, M.CONC, t + .006 + f * .008, t + .018 + f * .008, { type: DROP, from: [0, 3, 0], g: G.wall });
    }
  });
}

// ---------------------------------------------------------------- скло, рамка, балкон

/** Скляна стіна вздовж осі: стійки, верхній і нижній профіль, полотна. open: яке полотно відсунуте. */
function glassRun(k, w, a, b, n, y0, y1, t0, ctx, open = -1) {
  const s = (b - a) / n, o = { type: DROP, from: w.ax === 'x' ? [0, 1.2, 3 * w.out] : [3 * w.out, 1.2, 0], g: G.fac }, nrm = w.ax === 'x' ? [0, 0, w.out] : [w.out, 0, 0];
  const bar = (u, y, du, dy, t) => k.box(...onWall(w, u, y, 0), ...dimWall(w, du, dy, .11), M.FRAME, t, t + .022, o);
  for (let i = 0; i <= n; i++) bar(clamp(a + i * s, a + .035, b - .035), (y0 + y1) / 2, .07, y1 - y0, t0 + i * .0015);
  bar((a + b) / 2, y1 - .06, b - a, .12, t0 + .006); bar((a + b) / 2, y0 + .03, b - a, .06, t0);
  for (let i = 0; i < n; i++) {
    const d = i === open ? s * .96 : 0, off = i === open ? -.09 * w.out : 0, u0 = a + i * s + .03 + d, u1 = u0 + s - .06;
    k.pane([onWall(w, u0, y0 + .06, off), onWall(w, u1, y0 + .06, off), onWall(w, u1, y1 - .12, off), onWall(w, u0, y1 - .12, off)], nrm, t0 + .016 + i * .001);
  }
  ctx.q.glass += (b - a) * (y1 - y0);
}

export function skinTwo(k, e, ctx) {
  const { half, inner, R, zg, zf, z1, Yt, under, outer, wR } = e, wA = ST.warm[0], cor = TWO.corner, base = SKIN[BASE[ctx.fac]], out = WOOL_T + .037;
  const fac = (type) => ({ type, g: G.fac });

  // нижнє скло: увесь фронт вітальні й правий кут
  const xg = half - .1, n = Math.max(3, Math.round((xg + inner) / 1.7) | 1);
  glassRun(k, { ax: 'x', at: zg, out: 1 }, -inner, xg, n, Y0, YS + .04, wA + .012, ctx, (n - 1) / 2);
  glassRun(k, { ax: 'z', at: xg, out: 1 }, zg - cor, zg, 2, Y0, YS + .04, wA + .018, ctx);
  k.panes.push({ p: k.p(0, Y0 + 1.5, zg + .3), n: k.v(0, 0, 1), a: 5.4 * inner, big: true }, { p: k.p(half + .2, Y0 + 1.4, zg - cor / 2), n: k.v(1, 0, 0), a: cor * 2.6 });
  k.box(half - .05, Y0 + .0115, zg - cor / 2 + .03, .5, .083, cor + .06, M.STONE, wA + .02, wA + .034, fac(GROWZ));
  // торці нижніх стін, до самої підшивки
  const yt = CEIL - .012;
  k.box(half - .06, (Y0 + yt) / 2, zg - cor - .008, .52, yt - Y0, .076, M.ROOF, wA + .116, wA + .13, fac(GROWY));
  k.box(-half + .07, (.1 + yt) / 2, zg + .142, .53, yt - .1, .044, base, wA + .116, wA + .13, fac(GROWY));

  // підшивка над терасою і над скляним кутом
  const nx = 6, sw = (2 * half + .34) / nx;
  for (let i = 0; i < nx; i++) k.box(-half - .17 + (i + .5) * sw, CEIL, (zg + .06 + zf) / 2, sw + .004, .024, zf - zg - .06, M.CEIL, wA + .112 + i * .001, wA + .128 + i * .001, fac(GROWZ));
  k.box((inner + half + .17) / 2, CEIL, zg - cor / 2 + .03, half + .17 - inner, .024, cor + .06, M.CEIL, wA + .114, wA + .13, fac(GROWZ));
  for (let i = 0; i < 4; i++) k.box(-inner + (i + .5) * inner / 2, CEIL - .015, zg + R * .55, .11, .012, .11, M.LAMP, .955, .965, { g: G.fac });

  // відлив по низу верхнього об'єму: відбиває низ від верху чіткою лінією
  for (const w of outer) {
    const x = w.ax === 'x', a = x ? -half - out : w.a - out, b = x ? half + out : w.b;
    for (const [p, q] of solids(a, b, w.holes.filter((h) => h.tall).map((h) => [h.a - .02, h.b + .02]))) k.box(...onWall(w, (p + q) / 2, YS + .03, w.out * (TH / 2 + .12)), ...dimWall(w, q - p, .1, .27), M.ROOF, wA + .118, wA + .134, fac(x ? GROWX : GROWZ));
  }

  // рамка верхнього об'єму: низ і боки, верх дає дах
  const fw = TH + WOOL_T * 2 + .09, ft = .34;
  k.box(0, YS + ft / 2, zf + .05, 2 * half + .04 - fw, ft, .1, M.ROOF, wA + .132, wA + .146, fac(GROWX));
  for (const s of [-1, 1]) k.box(s * (half + .02), (YS + Yt + .05) / 2, zf + .05, fw, Yt + .05 - YS, .1, M.ROOF, wA + .136, wA + .15, fac(GROWY));

  // балкон: обшиті боки, дошка на підлозі, скляна огорожа
  const nb = Math.round(R / .15), bx = half - TH - .031, top = under(inner) - .01;
  for (let i = 0; i < nb; i++) {
    const z = zg + (i + .5) * R / nb, t = wA + .118 + i / nb * .012;
    for (const s of [-1, 1]) k.box(s * (half - TH - .016), (UP + top) / 2, z, .03, top - UP, R / nb - .01, M.LARCH, t, t + .014, { type: DROP, from: [-s * .8, 0, 0], g: G.fac });
    if (z > zg + .08) k.box(0, UP + .014, z, 2 * bx, .036, R / nb + .0004, M.DECK, t + .01, t + .022, { type: DROP, from: [0, .8, .6], g: G.fac });
  }
  const rz = zf - .07, np = Math.max(3, Math.round(2 * bx / 2)), pw = 2 * bx / np;
  k.box(0, UP + .1, rz, 2 * bx, .1, .06, M.FRAME, wA + .144, wA + .154, fac(GROWX)); k.box(0, UP + 1.08, rz, 2 * bx, .035, .05, M.FRAME, wA + .146, wA + .156, fac(GROWX));
  for (let i = 0; i < np; i++) { const x0 = -bx + i * pw + .012, x1 = x0 + pw - .024; k.pane([[x0, UP + .14, rz], [x1, UP + .14, rz], [x1, UP + 1.07, rz], [x0, UP + 1.07, rz]], [0, 0, 1], wA + .148 + i * .001); }

  // козирок над входом
  const d = wR.holes.find((h) => h.entry), dz = (d.a + d.b) / 2;
  k.box(half + out + .5, YS + .02, dz, 1.16, .09, 2, M.ROOF, wA + .14, wA + .152, { type: DROP, from: [1.2, .4, 0], g: G.fac });
  k.box(half + out + .5, YS - .03, dz, .5, .014, .07, M.LAMP, .955, .965, { g: G.fac });

  // димар каміна біля гребеня
  const cx = 1.05, cz = z1 + .3, y0 = under(cx) + .05, y1 = under(0) + .6;
  k.box(cx, (y0 + y1) / 2, cz, .46, y1 - y0, .6, M.ROOF, .686, .697, { type: GROWY, g: G.roof });
  k.box(cx, y1 + .035, cz, .34, .07, .48, M.STEEL, .69, .698, { g: G.roof }); k.box(cx, y1 + .085, cz, .56, .035, .7, M.ROOF, .691, .699, { type: DROP, from: [0, .6, 0], g: G.roof });
}

// ---------------------------------------------------------------- усередині

/** Лутки дверей і порталу: закривають торець кладки в отворі. */
export function casings(k, w, rnd) {
  for (const h of w.holes) {
    const d = w.th + .05, t0 = ST.inside[0] + .03, o = { type: GROWY, g: w.f ? G.room : G.wall, rnd }, m = h.door ? M.OAK : M.DARK;
    for (const [u, k0] of [[h.a, 1], [h.b, -1]]) k.box(...onWall(w, u + k0 * .012, (h.y0 + h.y1) / 2, 0), ...dimWall(w, .026, h.y1 - h.y0, d), m, t0, t0 + .02, o);
    k.box(...onWall(w, (h.a + h.b) / 2, h.y1 - .012, 0), ...dimWall(w, h.b - h.a, .026, d), m, t0, t0 + .02, o);
  }
}

export function insideTwo(k, e, ctx) {
  const { half, inner, zg, z1, back, Lz, Yt, under, stair: st, rooms, walls } = e, g = G.room, iA = ST.inside[0];

  // стеля першого поверху біла: дерево лишається знадвору, над терасою
  const cut = [{ a: st.z0, b: st.z9, y0: st.x0, y1: inner }];
  for (const [za, zc, xa, xb] of [[z1, zg, -inner, inner], ...rects(back, z1, -inner, inner, cut)]) k.box((xa + xb) / 2, CEIL, (za + zc) / 2, xb - xa, .024, zc - za, M.PLASTER, iA + .006, iA + .03, { type: GROWZ, g });
  for (let i = 0; i < 6; i++) k.box((i % 3 - 1) * inner * .62, CEIL - .015, z1 + Lz * (i < 3 ? .34 : .74), .1, .012, .1, M.LAMP, .945, .955, { g });
  // стіна під самою стелею, лутки дверей і порталу
  for (const s of [-1, 1]) k.box(s * (inner - .011), (Yt + under(inner)) / 2, (back + zg) / 2, .02, under(inner) - Yt, zg - back, M.PLASTER, iA + .012, iA + .034, { type: GROWZ, g: G.roof });
  for (const w of walls) casings(k, w);
  // торець перегородки, що виходить у передпокій
  for (const w of walls) if (w.cap) k.box(w.at - .0105, w.y + w.n * BH / 2, w.b + .012, w.th + .021, w.n * BH, .022, M.PLASTER, iA + .02, iA + .04, { type: GROWY, g: w.f ? g : G.wall });
  // підлога другого поверху
  const fr = Math.round(2 * inner / .6), fw = 2 * inner / fr;
  for (let i = 0; i < fr; i++) {
    const x = -inner + (i + .5) * fw;
    for (const [p, q] of solids(back, zg - .04, x > st.x0 ? [[st.z0, st.z9]] : [])) k.box(x, UP + .028, (p + q) / 2, fw, .05, q - p, M.OAK, iA + .024 + i / fr * .016, iA + .044 + i / fr * .016, { type: GROWZ, g });
  }

  // край плити й пояс у прорізі сходів під штукатуркою
  const rim = (x, z, sx, sz) => k.box(x, UP - .1, z, sx, .32, sz, M.PLASTER, iA + .03, iA + .05, { g: G.wall });
  rim(inner - .011, (st.z0 + st.z9) / 2, .022, st.z9 - st.z0); rim((st.x0 + inner) / 2, st.z9 - .005, inner - st.x0, .024); rim((st.x0 + inner) / 2, st.z0 + .005, inner - st.x0, .024); rim(st.x0 + .005, (st.z0 + st.z9) / 2, .024, st.z9 - st.z0);

  // сходи: два марші по сім східців і майданчик біля скла
  const ry = 3 / 16, ts = (i) => [.9 + i * .0012, .922 + i * .0012], so = { type: DROP, from: [0, .6, 0], g };
  for (let i = 0; i < 7; i++) {
    k.box(st.x0 + (i + .5) * st.go, Y0 + (i + 1) * ry + .03, st.zA, st.go + .03, .05, .9, M.OAK, ...ts(i), so);
    k.box(st.x0 + (6.5 - i) * st.go, Y0 + (i + 9) * ry + .03, st.zB, st.go + .03, .05, .9, M.OAK, ...ts(i + 8), so);
  }
  const lx = st.x0 + 7 * st.go, run = Math.hypot(7 * st.go, 7 * ry), slope = Math.atan(ry / st.go);
  k.box((lx + inner) / 2, Y0 + 8 * ry + .015, (st.z0 + st.z9) / 2, inner - lx, .08, 1.84, M.OAK, ...ts(7), so);
  for (const [z, y, s] of [[st.zA, Y0 + 4 * ry, 1], [st.zB, Y0 + 12 * ry, -1]]) k.box(st.x0 + 3.5 * st.go, y - .1, z, run, .2, .06, M.STEEL, .895, .91, { ...so, tilt: s * slope });
  // рейки між маршами йдуть крізь обидва поверхи
  for (let x = st.x0 + .05, i = 0; x < lx; x += .14, i++) k.box(x, (Y0 + UP + 1.1) / 2 + .03, (st.zA + st.zB) / 2, .035, UP + 1.04 - Y0, .06, M.OAK, .915 + i * .0008, .93 + i * .0008, { type: GROWY, g });
  k.box((st.x0 + inner) / 2, UP + 1, st.z9 + .03, inner - st.x0, .05, .05, M.OAK, .93, .94, { type: GROWX, g });
  for (let x = st.x0 + .05; x < inner; x += .14) k.box(x, UP + .5, st.z9 + .03, .025, 1, .025, M.STEEL, .925, .938, { type: GROWY, g });

  const y = Y0 + .055, t = (f) => .9 + f * .05, o = { type: DROP, from: [0, .7, 0], g };
  const put = (y0) => (x, yy, z, sx, sy, sz, m, f, ex = {}) => k.box(x, y0 + yy + sy / 2, z, sx, sy, sz, m, t(f), t(f) + .014, { ...o, ...ex });
  const B = put(y), U = put(UP + .055);
  const cx = (.8 + inner) / 2, kw = inner - .82; // середина й ширина боку, ліворуч і праворуч від проходу
  const cord = (x, z, y0, y1, gg = g) => k.box(x, (y0 + y1) / 2, z, .012, y1 - y0, .012, M.STEEL, t(.5), t(.5) + .01, { g: gg });

  // кухня ліворуч, стіл ближче до скла
  const kz = z1 + .42, tz = Math.max(z1 + 2.7, zg - 1.25);
  B(-cx, 0, kz, kw, .86, .62, M.DARK, .05); B(-cx, .86, kz, kw + .02, .04, .65, M.STONE, .08);
  B(-cx, 1.45, kz - .13, kw, .75, .36, M.OAK, .1); B(-cx, 1.43, kz - .05, kw - .1, .012, .05, M.LAMP, .4); B(-inner + .32, 0, kz, .62, 2.35, .64, M.DARK, .12);
  if (Lz > 4.6) {
    const iz = z1 + 1.95, iw = Math.min(2.4, kw - .4);
    B(-cx, 0, iz, iw, .86, .85, M.OAK, .16); B(-cx, .86, iz, iw + .1, .05, .98, M.STONE, .2);
    if (Lz > 5.3) for (let i = -1; i <= 1; i++) {
      B(-cx + i * iw * .3, .62, iz + .72, .38, .05, .38, M.OAK, .26);
      for (const [dx, dz] of [[-.15, -.15], [.15, -.15], [-.15, .15], [.15, .15]]) B(-cx + i * iw * .3 + dx, 0, iz + .72 + dz, .025, .62, .025, M.STEEL, .25);
    }
    for (const d of [-1, 0, 1]) { B(-cx + d * iw * .3, 1.62, iz, .2, .2, .2, M.LAMP, .5, { bev: 3 }); cord(-cx + d * iw * .3, iz, y + 1.82, CEIL); }
  }
  B(-cx, .72, tz, 2, .05, .92, M.OAK, .3);
  for (const dx of [-.8, .8]) B(-cx + dx, 0, tz, .05, .72, .66, M.STEEL, .28);
  for (const s of [-1, 1]) for (const dx of [-.62, 0, .62]) {
    B(-cx + dx, .42, tz + s * .66, .42, .05, .42, M.FABRIC, .34, { bev: 1 }); B(-cx + dx, .46, tz + s * .85, .4, .42, .04, M.OAK, .35);
    for (const [ax, az] of [[-.17, -.17], [.17, -.17], [-.17, .17], [.17, .17]]) B(-cx + dx + ax, 0, tz + s * .66 + az, .025, .42, .025, M.STEEL, .33);
  }
  for (const dx of [-.5, .5]) { B(-cx + dx, 1.5, tz, .34, .16, .34, M.LAMP, .52, { bev: 2 }); cord(-cx + dx, tz, y + 1.65, CEIL); }
  B(-cx, .77, tz, .2, .24, .2, M.WHITE, .5, { bev: 2 });
  k.lamps.push({ p: k.p(-cx, y + 1.6, (z1 + 1.9 + tz) / 2), c: 1.25 });

  // камін на всю висоту, навпроти диван
  const fw2 = Math.min(2.2, kw - .3), fz = z1 + .36, sz = z1 + Math.min(3.5, Lz - 1.25);
  B(cx, 0, fz, fw2, 2.67, .5, M.STONE, .08); B(cx - .2, .42, fz + .03, 1.15, .66, .47, M.STEEL, .12); B(cx - .2, .45, fz + .27, .012, .34, .86, M.FIRE, .5, { yaw: Math.PI / 2 });
  B(cx + fw2 / 2 - .22, .42, fz + .03, .3, 1.5, .47, M.DARK, .12);
  for (let i = 0; i < 14; i++) B(cx + fw2 / 2 - .29 + (i % 2) * .14, .45 + (i >> 1) * .135, fz + .06, .12, .12, .45, M.PINE, .4 + i * .004);
  B(cx, 0, sz - 1, 2.7, .02, 2, M.LINEN, .3);
  B(cx, .1, sz, 2.4, .32, .95, M.FABRIC, .36, { bev: 1 }); B(cx, .1, sz + .37, 2.4, .72, .24, M.FABRIC, .38, { bev: 1 }); B(cx + .78, .1, sz - .8, .84, .32, .9, M.FABRIC, .37, { bev: 1 });
  B(cx - .75, .42, sz + .1, .5, .16, .5, M.LINEN, .46, { bev: 2, yaw: .3 }); B(cx + .8, .42, sz + .05, .5, .16, .5, M.BOOK, .47, { bev: 2, yaw: -.2 });
  B(cx - .35, 0, sz - 1.15, 1, .3, .62, M.OAK, .42); B(cx - .2, .3, sz - 1.1, .3, .04, .22, M.BOOK, .5); B(cx - .6, .3, sz - 1.2, .1, .2, .1, M.WHITE, .5, { bev: 2 });
  B(inner - .3, 0, zg - .45, .05, 1.65, .05, M.STEEL, .44); B(inner - .3, 1.55, zg - .45, .34, .3, .34, M.LAMP, .5, { bev: 2 });
  k.lamps.push({ p: k.p(cx + .3, y + 1.6, sz - .2), c: 1.05 }, { p: k.p(cx - .2, y + .7, fz + .9), c: .5, fire: true });

  // тераса під виносом: два крісла зі столиком
  for (const s of [-1, 1]) {
    const ax = cx - .1 + s * .85, az = zg + 1.5;
    B(ax, .22, az, .72, .13, .7, M.LINEN, .72, { bev: 1, yaw: -s * .22 }); B(ax, .3, az - .33, .72, .52, .11, M.LINEN, .73, { bev: 1, yaw: -s * .22 });
    for (const dx of [-.39, .39]) B(ax + dx, 0, az, .05, .48, .68, M.OAK, .71, { yaw: -s * .22 });
  }
  B(cx - .1, 0, zg + 1.6, .46, .36, .46, M.OAK, .74);

  // передпокій: шафа й лава
  B(1.75, 0, z1 - .34, 1.7, 2.3, .44, M.OAK, .22); B(inner - .3, .4, z1 - .34, .4, .06, .4, M.OAK, .25);

  // спальня з балконом
  const bz = z1 + 1.35;
  U(-cx, .06, bz, 1.95, .26, 2.15, M.OAK, .2); U(-cx, .32, bz + .02, 1.8, .2, 2.05, M.LINEN, .25, { bev: 1 }); U(-cx, .5, bz + .4, 1.88, .07, 1.35, M.FABRIC, .3, { bev: 1 });
  U(-cx, 0, z1 + .16, kw, 1.15, .08, M.OAK, .18);
  for (const d of [-1, 1]) { U(-cx + d * .45, .52, z1 + .55, .66, .15, .4, M.LINEN, .35, { bev: 2 }); U(-cx + d * 1.22, .15, z1 + .42, .42, .32, .38, M.OAK, .3); U(-cx + d * 1.22, .47, z1 + .42, .15, .22, .15, M.LAMP, .4, { bev: 2 }); }
  U(-cx, 0, bz + 1.1, 2.9, .02, 1.7, M.LINEN, .16);
  const wn = Math.round((inner - .7) / .75), ww = (inner - .7) / wn;
  for (let i = 0; i < wn; i++) U(.66 + (i + .5) * ww, .06, z1 + .42, ww - .008, 2.14, .62, M.WHITE, .22 + i * .01);
  U(.66 + (inner - .7) / 2, 0, z1 + .4, inner - .74, .06, .56, M.DARK, .21);
  k.box(1.05, (UP + 2.2 + under(1.05)) / 2, z1 + .26, .44, under(1.05) - UP - 2.2, .34, M.PLASTER, iA + .02, iA + .04, { type: GROWY, g: G.roof });
  for (const s of [-1, 1]) {
    const ax = cx + s * .62, az = zg - 1.05;
    U(ax, .22, az, .72, .14, .7, M.FABRIC, .5, { bev: 1, yaw: -s * .25 }); U(ax, .3, az - .32, .72, .55, .12, M.FABRIC, .51, { bev: 1, yaw: -s * .25 });
    for (const dx of [-.38, .38]) U(ax + dx, 0, az, .05, .5, .66, M.OAK, .49, { yaw: -s * .25 });
  }
  U(cx, 0, zg - .95, .4, .42, .4, M.OAK, .52);
  for (const [dx, dz, h] of [[-.28, .1, 2.5], [.05, -.22, 2.95], [.3, .16, 2.2]]) { const z = (z1 + zg) / 2 + .3 + dz; U(dx, h, z, .3, .3, .3, M.LAMP, .52, { bev: 3, g: G.roof }); cord(dx, z, UP + .055 + h + .29, under(dx), G.roof); }
  k.lamps.push({ p: k.p(0, UP + 2.5, (z1 + zg) / 2 + .3), c: 1.1 });

  // світло між поверхами дістає і до нижньої, і до верхньої кімнати; коли дах знято, піднімається до верхньої
  k.lamps.push({ p: k.p((st.x0 + inner) / 2, UP - .4, st.z9 + .1), c: 1.1, up: 1.9 });
  for (const s of [1, -1]) for (const r of rooms) if (!r.f && r.s === s && r.kind !== 'bath') k.lamps.push({ p: k.p((r.x0 + r.x1) / 2, UP - .3, (r.z0 + r.z1) / 2), c: 1, up: 1.8 });
}
