// Розставляння меблів: яка модель де стоїть у кожній кімнаті, залежно від її розміру.
// Координати локальні для об'єму будинку, y рахується від чистої підлоги.

import { M, G, Y0, TH, TP, clamp, solids, onWall, dimWall } from './kit.js';
import { SURF } from './surfaces.js';

export const FL = .055;            // товщина чистої підлоги
const H = Math.PI / 2, S = (n) => 40 + SURF[n];
const WALL = .022;                 // штукатурка на стіні

/** Дрібний повторюваний випадок для книжок і декору, не чіпає основний генератор будинку. */
const dice = (seed) => { let s = seed * 9301 + 49297; return () => ((s = (s * 9301 + 49297) % 233280) / 233280); };

/** Ставить моделі відносно точки (x, z), поверненої на yaw: зручно для стін і столів. */
const frame = (k, x, y, z, yaw = 0) => {
  const c = Math.cos(yaw), s = Math.sin(yaw);
  return { put: (m, u, h, w, o = {}) => k.prop(m, x + u * c + w * s, y + h, z - u * s + w * c, { ...o, yaw: yaw + (o.yaw || 0) }), light: (u, h, w, i, o) => k.light(x + u * c + w * s, y + h, z - u * s + w * c, i, { own: 1, ...o }), x, y, z, yaw };
};

/** Ряд книжок від u0 до u1 на полиці. P: рамка, h: висота полиці, d: відступ корінців від стіни. */
function books(P, u0, u1, h, d, seed, o = {}) {
  const R = dice(seed); let u = u0, i = Math.floor(R() * 32), lean = 0;
  while (u < u1 - .02) {
    const t = .018 + R() * .026, ht = Math.min(o.max || .30, .175 + R() * .095), dp = .135 + R() * .055; if (u + t > u1) break;
    P.put('book', u + t / 2, h, d - dp / 2, { s: [t, ht, dp], art: i % 32, f: (o.f ?? .5) + R() * .1, drop: .25, dec: 0, wall: 1, tilt: lean }); i += 1 + Math.floor(R() * 3); u += t + .0012; void lean;
    if (R() < (o.gap ?? .10)) u += .05 + R() * .10;
  }
}
const cordUp = (k, x, y, z, top, g = G.roof, f = .5) => { k.prop('cord', x, y, z, { s: [1, Math.max(.05, top - y), 1], g, f, drop: 0, dec: 0, wall: 1 }); k.prop('canopy', x, top - .004, z, { g, f, drop: 0, dec: 0, wall: 1 }); };
/** Підвісна лампа: низ плафона на висоті y, шнур до стелі top. */
function pendant(k, x, y, z, top, o = {}) { const r = o.r ?? .17, kind = o.k || 'dome', hgt = kind === 'dome' ? r * 1.12 : kind === 'globe' ? r * 2.2 : r * 1.02; k.prop('pendant', x, y, z, { a: { k: kind, r }, g: o.g ?? G.roof, f: .5, drop: 0, dec: 0, wall: 1, on: o.on }); cordUp(k, x, y + hgt, z, top, o.g ?? G.roof); k.light(x, y + (kind === 'dome' ? -.02 : r), z, o.i ?? 1, { d: kind === 'dome' ? .8 : .1, day: o.on }); }

/** Ряд кухні вздовж стіни від x0 до x1. tall: скільки високих шаф і з якого боку, sink і hob: частка ряду. */
function kitchen(k, x0, x1, y, z, o = {}) {
  const P = frame(k, (x0 + x1) / 2, y, z), W = x1 - x0, T = (o.tall || []).length * .6, side = o.side || 1, a = side > 0 ? -W / 2 : -W / 2 + T, b = side > 0 ? W / 2 - T : W / 2, L = b - a, n = Math.max(1, Math.round(L / .6)), s = L / (n * .6), kinds = o.kinds || ['d3', 'door', 'd3', 'door'];
  for (let i = 0; i < n; i++) P.put('kBase', a + (i + .5) * L / n, 0, 0, { a: { k: kinds[i % kinds.length] }, s: [s, 1, 1], f: .05 + i * .01, hull: [[0, .45, .31, .6, .9, .62, 'lacquer']] });
  (o.tall || []).forEach((t, i) => P.put('kTall', side > 0 ? b + .3 + i * .6 : a - .3 - i * .6, 0, 0, { a: { k: t }, f: .10 + i * .02, hull: [[0, 1.17, .30, .6, 2.35, .60, 'lacquer']] }));
  const w = +L.toFixed(2), at = (f) => +(a + (Math.floor(f * n) + .5) * L / n - (a + b) / 2).toFixed(3), sx = o.sink === undefined ? null : at(o.sink), hob = o.hob === undefined ? null : at(o.hob); P.put('kTop', (a + b) / 2, 0, 0, { a: { w, sx, hob }, f: .14, dec: 0 });
  // фартух із плитки ручної роботи
  k.box(P.x + (a + b) / 2, y + 1.175, z + .006, L, .55, .012, S('zellige'), .905, .92, { g: G.room, bev: 0 });
  const C = (u) => (a + b) / 2 + u; if (sx !== null) { P.put('tap', C(sx), .90, .075, { f: .3 }); }
  // навісні шафи
  const wn = o.wall === undefined ? n : o.wall, wb = o.wallFrom ?? 0; for (let i = 0; i < wn; i++) { P.put('kWall', a + (wb + i + .5) * L / n, 1.45, 0, { s: [s, 1, 1], f: .18 + i * .01, dec: 0, wall: 1, hull: [[0, .375, .17, .6, .75, .34, 'oak']] }); } for (let i = 0; i < wn; i += 2) P.light(a + (wb + i + .8) * L / n, 1.40, .24, .22, { d: 1 });
  return { P, a, b, L, n, C, y: .90 };
}

/** Стелаж із книжками, вазами й глобусом. Q: рамка по осі стелажа. */
function library(Q, bw, bh = 2.05, rows = 5, sd = 0) {
  const st = .06 + .022; Q.put('bookcase', 0, 0, 0, { a: { w: bw, h: bh, n: rows }, f: .20, hull: [[0, bh / 2, 0, bw, bh, .30, 'oak']] });
  for (let i = 0; i < rows; i++) { const h = st + (bh - .082) * i / rows, c = bw > 1.3 ? [[-bw / 2 + .035, -.02], [.02, bw / 2 - .035]] : [[-bw / 2 + .035, bw / 2 - .035]]; c.forEach(([a, b], j) => { const t = (i * 2 + j + sd) % 5, w = b - a; if (t === 1) { books(Q, a, a + w * .55, h, .115, i * 7 + j + 3 + sd); Q.put('vase', b - .14, h, .0, { a: { v: 0, mat: 'clay', s: .85 }, f: .56 }); } else if (t === 3) { Q.put('globe', a + .20, h, 0, { f: .56, yaw: .4 }); books(Q, a + .42, b, h, .115, i * 5 + j + 9 + sd); } else if (t === 4 && i > 1) { Q.put('bookStack', a + .17, h, 0, { a: { n: 4, i: i * 3 }, f: .55 }); Q.put('bowl', b - .16, h, 0, { f: .56, a: { r: .11, mat: 'clayW' } }); if (w > 1.1) books(Q, a + .40, b - .36, h, .115, i * 3 + sd); } else books(Q, a, b, h, .115, i * 9 + j * 4 + 1 + sd); }); }
  Q.put('pothos', bw / 2 - .20, bh + .002, .0, { a: { drop: .75 }, f: .58 });
}

/** Штори обабіч вікна. x: стіна, out: куди вікно дивиться (±1), z: середина, w: ширина вікна. */
function drapes(k, x, out, z, w, y, h, o = {}) { const cw = o.w || .40, q = +(h).toFixed(2); for (const s of [-1, 1]) { if (o.only && s !== o.only) continue; k.prop('curtain', x - out * .085, y, z + s * (w / 2 + cw * .36), { a: { w: cw, h: q, seed: s > 0 ? 1 : 2 }, yaw: H, f: .35, drop: .3, g: o.g, dec: .5, pad: .1 }); } }

/** Декор на столах і полицях. */
const decor = { a: (P, u, h, w, o) => P.put('branches', u, h, w, { a: { v: 0 }, ...o }), b: (P, u, h, w, o) => P.put('branches', u, h, w, { a: { v: 1, h: .55, mat: 'clayK' }, ...o }) };

// ================================================================ вітальня одноповерхового
export function livingRoom(k, e) {
  const { inner, z1, zg, under, Lz } = e, y = Y0 + FL, wz = z1 + TP * .75 + WALL, big = Lz > 5.6;
  // ---- кухня обабіч проходу
  const L = kitchen(k, -inner + WALL, -.80, y, wz, { sink: .45, kinds: ['d3', 'door', 'door', 'd3', 'd3', 'door'], wall: Math.max(2, Math.round((inner - .8) / .6) - 2), wallFrom: 0 });
  const R = kitchen(k, .80, inner - WALL, y, wz, { hob: .55, tall: inner > 3.6 ? ['oven', 'fridge'] : ['oven'], side: 1, kinds: ['door', 'd3', 'd3', 'd3'] });
  // відкрита полиця біля проходу
  const sl = L.b - (L.a + (L.n - 2) * L.L / L.n) - .06, su = L.b - sl / 2 - .02; for (const h of [1.42, 1.78]) L.P.put('shelf', su, h, .012, { a: { w: +sl.toFixed(2), d: .22 }, wall: 1, dec: 0, f: .2 });
  L.P.put('bowl', su - sl * .28, 1.446, .13, { f: .5, a: { mat: 'clayW' } }); L.P.put('bowl', su - sl * .28, 1.468, .13, { f: .52, a: { r: .105, mat: 'clayK' } }); L.P.put('mug', su + .02, 1.446, .14, { f: .5, yaw: .6 }); L.P.put('mug', su + .13, 1.446, .12, { f: .5, yaw: -.4, a: { mat: 'clayK' } }); L.P.put('pothos', su + sl * .28, 1.806, .125, { a: { drop: .55 }, f: .55 }); L.P.put('vase', su - sl * .24, 1.806, .12, { a: { v: 3, mat: 'clay', s: .8 }, f: .55 }); L.P.put('jars', su - .02, 1.806, .11, { f: .55, s: .9 });
  // стільниці
  L.P.put('boards', L.a + .30, L.y, .014, { f: .4 }); L.P.put('knives', L.a + .62, L.y, .14, { f: .42 }); L.P.put('soaps', L.C(L.L * .5 * 0) + .02, L.y, .08, { f: .45, s: .85 }); L.P.put('breadBasket', L.b - .36, L.y, .30, { f: .45, yaw: .2 });
  R.P.put('kettle', R.a + R.L * .55 - .02, .905, .24, { f: .45, yaw: 2.6 }); R.P.put('utensils', R.b - .16, R.y, .16, { f: .42 }); R.P.put('coffeeMachine', R.a + .20, R.y, .20, { f: .4 }); R.P.put('jars', R.b - .42, R.y, .11, { f: .42 });
  // ---- острів і барні стільці
  const iz = z1 + 2.15, iw = +Math.min(2.6, inner * 1.1).toFixed(2); if (Lz > 4.6) {
    k.prop('island', 0, y, iz, { a: { w: iw }, f: .16, hull: [[0, .45, -.15, iw, .9, .68, 'oak']] });
    for (const i of [-1, 0, 1]) k.prop('stool', i * iw * .31, y, iz + .60, { yaw: Math.PI + i * .12, f: .26 + i * .01, hull: [[0, .42, 0, .42, .84, .40, 'oak']] });
    k.prop('fruit', -iw * .28, y + .904, iz - .08, { f: .5 }); k.prop('herb', iw * .38, y + .904, iz - .22, { f: .5 }); k.prop('bookStack', iw * .14, y + .904, iz - .20, { a: { n: 2, i: 12 }, yaw: .5, f: .5 }); k.prop('carafe', -iw * .05, y + .904, iz - .24, { f: .5 }); for (const d of [0, .10]) k.prop('glass', -iw * .05 + .12 + d, y + .904, iz - .20 - d * .4, { f: .5 });
    for (const i of [-1, 0, 1]) pendant(k, i * iw * .32, y + 1.62, iz, under(i * iw * .32), { r: .13, k: 'globe', i: .42 });
  }
  // ---- стіл на шістьох, накритий до вечері
  const tw = inner > 3.6 ? .98 : .86, tl = 2.1, tx = inner * .5, front = zg - .9, tz = Math.min(front - 1.3, iz + 3.2), T = frame(k, tx, y, tz, H);
  T.put('table', 0, 0, 0, { a: { l: tl, w: tw }, f: .30, hull: [[0, .70, 0, tl, .10, tw, 'oak'], [0, .37, 0, tl - .3, .7, .12, 'oak']] });
  for (const s of [-1, 1]) for (const i of [-1, 0, 1]) { T.put('chair', i * .63, 0, s * (tw / 2 + .16 + (i === 0 && s > 0 ? .10 : 0)), { yaw: s > 0 ? Math.PI : 0, f: .34, hull: [[0, .39, 0, .46, .78, .50, 'oak']] }); T.put('setting', i * .63, .7462, s * (tw / 2 - .175), { yaw: s > 0 ? 0 : Math.PI, f: .52, dec: .7 }); }
  decor.a(T, .02, .7462, 0, { f: .5 }); T.put('candles', -.36, .7462, .02, { f: .5 }); T.put('bowl', .36, .7462, 0, { f: .5, a: { r: .11 } });
  for (const d of [-.5, .5]) pendant(k, tx, y + 1.50, tz + d, under(tx), { r: .21, i: .72 });
  // ---- диванна група
  const lx = -inner + .10 + .48;
  if (big) {
    const sw = +clamp(Lz * .37, 2.3, 2.7).toFixed(1), sr = +clamp(inner * .44, 1.7, 2.0).toFixed(1), sz = zg - .95 - sw / 2;
    k.prop('sofaL', lx, y, sz, { a: { w: sw, l: sr }, yaw: H, f: .36, hull: [[0, .22, 0, sw, .45, .96, 'linen'], [0, .5, -.39, sw, .4, .2, 'linen'], [sw / 2 - .48, .22, sr / 2 - .48, .96, .45, sr, 'linen'], [sw / 2 - .09, .5, sr / 2 - .48, .18, .4, sr, 'linen']] });
    k.prop('rug', lx + 1.36, y, sz + .52, { a: { w: 2.5, l: 2.3 }, f: .28, dec: 0, drop: .1 });
    const cx = lx + 1.30, cz = sz + .34; k.prop('coffee', cx, y, cz, { a: { w: 1.15, d: .66 }, yaw: H, f: .42, hull: [[0, .18, 0, 1.15, .36, .66, 'oak']] }); k.prop('tray', cx, y + .368, cz + .20, { yaw: H, f: .5 }); k.prop('jar', cx + .05, y + .378, cz + .30, { f: .52 }); k.prop('vase', cx - .04, y + .378, cz + .14, { a: { v: 0, mat: 'clayK', s: .72 }, f: .52 }); k.prop('bookStack', cx - .02, y + .368, cz - .30, { a: { n: 3, i: 7 }, yaw: .3, f: .5 }); k.prop('mug', cx + .16, y + .368, cz - .06, { yaw: 1, f: .5 });
    if (inner > 4.2) { k.prop('armchair', lx + 2.62, y, sz + .62, { yaw: -H - .30, f: .40, hull: [[0, .4, 0, .78, .8, .78, 'boucle']] }); k.prop('drum', lx + 2.50, y, sz + 1.36, { f: .42, hull: [[0, .25, 0, .46, .5, .46, 'oak']] }); k.prop('openBook', lx + 2.50, y + .5, sz + 1.36, { yaw: -1.2, f: .52 }); }
    k.prop('floorLamp', -inner + .28, y, zg - .52, { yaw: H * .8, f: .44, hull: [[0, .8, 0, .2, 1.6, .2, 'black']] }); k.light(-inner + .52, y + 1.38, zg - .42, .65, { own: 1, d: .2 });
  } else {
    const sw = +Math.min(2.0, Lz - 2.3).toFixed(1), sz = zg - .35 - sw / 2; k.prop('sofa', lx, y, sz, { a: { w: sw }, yaw: H, f: .36, hull: [[0, .22, 0, sw, .45, .94, 'linen'], [0, .5, -.38, sw, .4, .2, 'linen']] }); k.prop('rug', lx + 1.0, y, sz, { a: { w: 1.7, l: 2.2 }, f: .28, dec: 0, drop: .1 }); k.prop('drum', lx + .98, y, sz + .1, { a: { r: .30, h: .36 }, f: .42, hull: [[0, .18, 0, .6, .36, .6, 'oak']] }); k.prop('bookStack', lx + .98, y + .36, sz + .06, { a: { n: 2, i: 7 }, f: .5 });
    k.light(-inner + .7, y + 1.5, zg - 1.1, .5);
  }
  // ---- піч, дрова, полиці з книжками
  const fx = -inner + .62, fz = big ? z1 + 2.36 : z1 + 1.36, ch = under(fx) - y; k.prop('stove', fx, y, fz, { yaw: H, f: .30, hull: [[0, .6, 0, .54, 1.2, .54, 'iron']] }); k.prop('fireLogs', fx, y + .49, fz, { a: { w: .30 }, yaw: H, f: .5, dec: 0 }); k.prop('flames', fx + .02, y + .52, fz, { a: { w: .30, h: .36 }, yaw: H, f: .5, dec: 0, wall: 1 }); k.prop('flue', fx, y + 1.42, fz, { a: { h: +(ch - 1.42 + .1).toFixed(1) }, f: .34, dec: 0, wall: 1 }); k.lamp(fx + .55, y + .75, fz, .5, { fire: true });
  k.box(fx, under(fx) + .75, fz, .2, 1.25, .2, M.STEEL, .69, .698, { type: 4, g: G.roof, bev: 1 }); k.flue = k.p(fx, under(fx) + 1.42, fz);
  if (big) {
    k.prop('woodpile', -inner + .24, y, fz + .74, { a: { w: .42, h: .72 }, yaw: H, f: .40, hull: [[0, .36, 0, .42, .72, .32, 'bark']] });
    const Q = frame(k, -inner + WALL, y, z1 + 1.42, H); for (const [i, h] of [[0, 1.10], [1, 1.46], [2, 1.82]]) { Q.put('shelf', 0, h, 0, { a: { w: 1.0, d: .22 }, wall: 1, dec: 0, f: .3 + i * .02, hull: [[0, .013, .11, 1.0, .03, .22, 'oak']] }); if (i === 0) { books(Q, -.46, .20, h + .026, .19, 11); Q.put('vase', .35, h + .026, .11, { a: { v: 1, mat: 'clayW', s: .85 }, f: .56 }); } else if (i === 1) { books(Q, -.16, .46, h + .026, .19, 23); Q.put('succulent', -.30, h + .026, .11, { f: .56 }); } else { books(Q, -.46, -.06, h + .026, .19, 37); Q.put('pothos', .24, h + .026, .11, { a: { drop: .6 }, f: .56 }); } }
  }
  // ---- права стіна біля скла: комод, картини, фікус у кутку
  const B = frame(k, inner - WALL, y, zg - 1.62, -H); if (big && inner > 3.6) { B.put('sideboard', 0, 0, .215, { a: { w: 1.2, d: .40 }, f: .36, hull: [[0, .36, 0, 1.2, .72, .40, 'oak']] }); B.put('tableLamp', -.40, .72, .20, { f: .5, a: { mat: 'clayK' } }); B.light(-.40, 1.05, .24, .35); B.put('bookStack', .06, .72, .21, { a: { n: 2, i: 20 }, f: .5, yaw: -.2 }); decor.b(B, .40, .72, .19, { f: .5 }); B.put('frame', -.27, 1.62, 0, { a: { w: .50, h: .70, p: 0 }, wall: 1, dec: 0, f: .5 }); B.put('frame', .29, 1.62, 0, { a: { w: .50, h: .70, p: 2 }, wall: 1, dec: 0, f: .5 }); }
  k.prop('fig', inner - .46, y, zg - .50, { f: .46, yaw: 2, hull: [[0, .2, 0, .4, .4, .4, 'clay']] });
  // штори обабіч скляного фронтону
  for (const s of [-1, 1]) k.prop('curtain', s * (inner - .36), y, zg - .15, { a: { w: .62, h: 2.42, seed: s > 0 ? 3 : 4 }, f: .35, drop: .3, dec: .5, pad: .1 });
  k.prop('clock', inner - WALL, y + 1.72, zg - Lz * .46 - 1.62 > z1 + 1.0 ? zg - Lz * .46 - 1.62 : z1 + 1.2, { yaw: -H, wall: 1, dec: 0, f: .5 });
  // ---- тераса
  for (const s of [-1, 1]) k.prop('lounge', s * .92 + inner * .56, y - .02, zg + 1.25, { yaw: -s * .24, f: .72, hull: [[0, .3, 0, .74, .6, .78, 'canvas']] }); k.prop('slatTable', inner * .56, y - .02, zg + 1.42, { f: .74, hull: [[0, .2, 0, .5, .4, .5, 'oak']] }); k.prop('lantern', inner * .56 + .06, y + .38, zg + 1.40, { f: .8 }); k.prop('mug', inner * .56 - .12, y + .38, zg + 1.50, { f: .8 }); k.prop('grasses', -inner + .42, y - .02, zg + .55, { f: .76, hull: [[0, .3, 0, .42, .6, .42, 'cement']] }); k.prop('lantern', -inner + .42, y - .02, zg + 1.05, { a: { h: .52, w: .24 }, f: .8, hull: [[0, .25, 0, .24, .5, .24, 'black']] });
  k.light(inner * .56, y + .62, zg + 1.4, .10, { own: 1 }); k.space(-inner, z1 + .1, inner, zg, y - FL, Y0 + 2.5 + inner * .74 * .55);
}

// ================================================================ кімнати
export function furnish(k, r) {
  const y = r.y + FL, cx = (r.x0 + r.x1) / 2, cz = (r.z0 + r.z1) / 2, W = r.x1 - r.x0, D = r.z1 - r.z0, s = r.s, xo = s > 0 ? r.x1 - WALL : r.x0 + WALL, xi = s > 0 ? r.x0 + WALL : r.x1 - WALL, z0 = r.e0, z9 = r.e1, out = s > 0 ? H : -H, top = r.top ? r.top(cx) : y + 2.6, g = r.lift ? G.roof : G.room;
  const n = (r.n = (r.n || 0)), var2 = r.v || 0; void n;
  if (r.kind !== 'bath') k.space(r.x0, r.z0, r.x1, r.z1, y - FL, y + 2.6); else k.space(r.x0, r.z0, r.x1, r.z1, y - FL, y + 2.5);
  if (r.kind === 'bed') {
    const bw = W > 3.3 ? 1.6 : 1.4, x = r.wide ? cx + W * .27 : cx + s * Math.min(.25, W / 2 - bw / 2 - .62), z = z0 + 1.08, head = ['soft', 'cane', 'slat'][var2 % 3];
    k.prop('rug', x, y, z + .52, { a: { w: +Math.min(W - .7, bw + 1.1).toFixed(1), l: 1.7, mat: var2 % 2 ? 'rugG' : 'rug' }, f: .16, dec: 0, drop: .1 });
    k.prop('bed', x, y, z, { a: { w: bw, head, c: var2 }, f: .22, hull: [[0, .28, .03, bw + .1, .56, 2.12, 'duvet'], [0, .58, -1.03, bw + .12, 1.12, .08, 'oak']] });
    for (const d of [-1, 1]) { const nx = x + d * (bw / 2 + .30); if (nx < r.x0 + .25 || nx > r.x1 - .25) continue; k.prop('nightstand', nx, y, z0 + .23, { f: .30, hull: [[0, .26, 0, .46, .52, .38, 'oak']] }); k.prop('tableLamp', nx + d * .06, y + .52, z0 + .20, { f: .42, a: { mat: var2 % 2 ? 'clayW' : 'clay' } }); k.light(nx + d * .06, y + .86, z0 + .26, .17, { own: 1 }); if (d * s > 0) k.prop('bookStack', nx - d * .10, y + .52, z0 + .30, { a: { n: 2, i: 3 + var2 * 5 }, yaw: .4, s: .8, f: .44 }); else k.prop('glass', nx - d * .12, y + .52, z0 + .32, { f: .44 }); }
    const wl = +Math.min(D / 2 - .6, 2).toFixed(2), wx = r.wide ? r.x1 - .33 : xi + s * .32; k.prop('wardrobe', wx, y, z9 - wl / 2 - .03, { a: { l: wl, k: ['white', 'oak', 'cane'][var2 % 3] }, yaw: r.wide ? -H : out, f: .22, hull: [[0, 1.15, 0, wl, 2.3, .62, 'lacquerW']] });
    const aw = bw > 1.5 ? .46 : .40; for (const d of [-1, 1]) k.prop('frame', x + d * aw * .62, y + 1.62, z0, { a: { w: aw, h: aw * 1.42, p: (var2 * 2 + (d > 0 ? 1 : 3)) % 6, mat: var2 % 2 ? 'black' : 'oak' }, wall: 1, dec: 0, f: .5 });
    if (!r.wide) k.prop('frame', cx + s * .42, y + 1.55, z9, { a: { w: .74, h: 1.05, p: [4, 0, 2, 5][var2 % 4], mat: var2 % 2 ? 'oak' : 'black' }, yaw: Math.PI, wall: 1, dec: 0, f: .5 });
    if (!r.wide) drapes(k, xo, s, r.wz ?? cz, r.ww || 1.2, y, 2.55, { w: .36 }); pendant(k, r.wide ? cx : x, y + 1.95, cz + .1, top, { r: .24, k: 'paper', g, i: .52 }); if (D > 3.3 && !r.wide) k.prop('snake', xo - s * .26, y, z9 - .28, { f: .4, hull: [[0, .3, 0, .26, .6, .26, 'terra']] });
    if (r.wide) { k.prop('armchair', r.x0 + 2.05, y, z9 - .70, { yaw: 2.6, f: .4, hull: [[0, .4, 0, .78, .8, .78, 'linen']], a: { mat: 'linen' } }); k.prop('fig', r.x0 + 1.92, y, z0 + .42, { f: .45, hull: [[0, .2, 0, .4, .4, .4, 'clay']] }); }
  } else if (r.kind === 'kid') {
    const bw = .9, x = xo - s * (bw / 2 + .12), z = z0 + 1.08; k.prop('bed', x, y, z, { a: { w: bw, head: 'slat', c: 3 }, f: .22, hull: [[0, .28, .03, bw + .1, .56, 2.12, 'duvet'], [0, .58, -1.03, bw + .12, 1.12, .08, 'oak']] }); k.prop('teddy', x + s * .10, y + .56, z + .06, { yaw: -.3, f: .5 });
    k.prop('nightstand', x - s * .80, y, z0 + .23, { f: .30, hull: [[0, .26, 0, .46, .52, .38, 'oak']] }); k.prop('tableLamp', x - s * .80, y + .52, z0 + .20, { f: .42, a: { mat: 'clayW' } }); k.light(x - s * .80, y + .86, z0 + .26, .17, { own: 1 });
    const wl = +Math.min(D / 2 - .6, 1.5).toFixed(2); if (r.wide) { k.prop('wardrobe', cx + .35, y, z9 - .32, { a: { l: 1.5, k: 'white' }, yaw: Math.PI, f: .22, hull: [[0, 1.15, 0, 1.5, 2.3, .62, 'lacquerW']] }); k.prop('armchair', cx - .9, y, z0 + .60, { yaw: .5, f: .4, hull: [[0, .4, 0, .78, .8, .78, 'boucle']] }); } else k.prop('wardrobe', xi + s * .32, y, z9 - wl / 2 - .03, { a: { l: wl, k: 'white' }, yaw: out, f: .22, hull: [[0, 1.15, 0, wl, 2.3, .62, 'lacquerW']] });
    k.prop('mat', cx - s * .1, y, cz + .35, { a: { w: 1.7, l: 1.3, mat: 'boucle' }, f: .18, dec: .4 }); k.prop('toys', cx - s * .15, y + .018, cz + .25, { yaw: .4, f: .5 }); k.prop('ballToy', cx + s * .55, y, cz + .62, { f: .5 }); if (W > 2.9) k.prop('teepee', xo - s * .66, y, z9 - .62, { yaw: s > 0 ? Math.PI + .5 : Math.PI - .5, f: .40, s: .92, hull: [[0, .5, 0, .8, 1, .8, 'canvas']] });
    k.prop('bunting', cx + s * .2, y + 2.05, z0, { a: { w: +Math.min(2.2, W - .8).toFixed(1) }, wall: 1, dec: 0, f: .5 }); k.prop('frame', x - s * .82, y + 1.55, z0, { a: { w: .42, h: .58, kid: 1 }, wall: 1, dec: 0, f: .5 }); drapes(k, xo, s, r.wz ?? cz, r.ww || 1.2, y, 2.55, { w: .32, only: 1 }); pendant(k, cx, y + 1.95, cz, top, { r: .22, k: 'paper', g, i: .52 });
    const Q = frame(k, cx + s * .15, y, z0); Q.put('shelf', 0, 1.35, 0, { a: { w: .9, d: .20 }, wall: 1, dec: 0, f: .3 }); books(Q, -.40, .02, 1.376, .175, 5, { f: .5, max: .24 }); Q.put('succulent', .16, 1.376, .1, { f: .55 }); Q.put('vase', .32, 1.376, .1, { a: { v: 2, mat: 'clayW', s: .6 }, f: .55 });
  } else if (r.kind === 'work') {
    const dl = 1.6, P = frame(k, xo - s * .37, y, cz, -out); P.put('desk', 0, 0, 0, { a: { w: dl, d: .70 }, f: .25, hull: [[0, .37, -.05, dl, .75, .60, 'oak']] }); P.put('monitor', -.12, .742, -.12, { f: .40, yaw: .06 }); P.put('keyboard', -.10, .742, .15, { f: .42 }); P.put('mouse', .20, .742, .16, { f: .42, yaw: -.1 }); P.put('deskLamp', .56, .742, -.14, { yaw: 2.6, f: .42 }); P.light(.44, 1.26, -.02, .35, { d: .5 }); P.put('penCup', -.58, .742, -.18, { f: .44 }); P.put('notepad', -.52, .742, .10, { yaw: .2, f: .44 }); P.put('mug', .42, .742, .14, { yaw: 2.2, f: .44 }); P.put('succulent', -.70, .742, -.20, { f: .44 });
    k.prop('officeChair', xo - s * 1.18, y, cz + .12, { yaw: out + .22, f: .3, hull: [[0, .5, 0, .56, 1, .56, 'linenD']] });
    let bx = r.wide ? cx + W * .27 : cx, bw = r.wide ? Math.min(2.2, W * .36) : Math.min(1.9, W - 1.5); if (r.hole) { const a = r.hole[1] + .18, b = r.x1 - .12; bw = Math.min(2.2, b - a); bx = (a + b) / 2; }
    library(frame(k, bx, y, z0 + .155), +bw.toFixed(1)); k.prop('rug', cx, y, cz + .25, { a: { w: +Math.min(2.2, W - 1).toFixed(1), l: 1.5, mat: 'rugG' }, f: .16, dec: 0, drop: .1 });
    if (r.wide || (D > 2.9 && W > 2.9)) k.prop('armchair', r.wide ? r.x0 + 2.05 : xi + s * .62, y, z9 - .62, { a: { mat: 'leather' }, yaw: s > 0 ? 2.35 : -2.35, f: .34, hull: [[0, .4, 0, .78, .8, .78, 'leather']] }); k.prop('frame', cx + s * .35, y + 1.55, z9, { a: { w: .95, h: .72, map: 1 }, yaw: Math.PI, wall: 1, dec: 0, f: .5 }); if (W > 2.6) k.prop('fig', xo - s * .42, y, z9 - .42, { a: { h: 1.55 }, f: .4, hull: [[0, .2, 0, .4, .4, .4, 'clay']] });
    pendant(k, cx, y + 1.95, cz + .1, top, { r: .20, g, i: .7 });
  } else if (r.kind === 'bath') {
    // плитка: підлога, стіна за ванною й умивальником
    k.box(cx, y + .004, cz, W - .02, .012, D - .02, S('tileF'), .9, .914, { g: G.room, bev: 0 }); k.box(cx, y + 1.20, z0 + .012, W - .04, 2.40, .024, S('zelligeG'), .9, .914, { g: G.room, bev: 0 }); k.box(xo - s * .012, y + .62, cz, .024, 1.24, D - .06, S('zelligeG'), .9, .914, { g: G.room, bev: 0 });
    const tl = +Math.min(1.68, D - .5).toFixed(2), tx = xo - s * .47, tz = cz + Math.min(.25, (D - tl) / 2 - .12); k.prop('tub', tx, y + .01, tz, { a: { l: tl }, yaw: H, f: .25, hull: [[0, .3, 0, tl, .6, .76, 'porcelain']] }); k.prop('tubTap', tx - s * .50, y + .01, tz + tl * .32, { yaw: out, f: .32, hull: [[0, .5, 0, .16, 1, .16, 'black']] });
    const vw = +clamp(W - 1.35, .8, 1.3).toFixed(1), vx = xi + s * (vw / 2 + .14), V = frame(k, vx, y + .01, z0 + .024); V.put('vanity', 0, 0, 0, { a: { w: vw }, f: .25, dec: .6, hull: [[0, .58, .24, vw, .5, .48, 'oak']] }); V.put('mirror', -.02, 1.52, 0, { a: { w: +(vw - .15).toFixed(2), h: .82 }, wall: 1, dec: 0, f: .4, on: 1 }); V.light(0, 1.52, .26, .36, { own: 0, day: 1 }); V.put('soaps', vw * .26, .828, .13, { f: .45 }); V.put('brushCup', vw * .40, .828, .15, { f: .45 }); V.put('succulent', -vw * .42, .828, .12, { f: .45 }); V.put('basket', vw * .28, 0, .24, { a: { r: .155, h: .30 }, f: .4 });
    k.prop('toilet', xi + s * .46, y + .01, z9, { yaw: Math.PI, f: .28, hull: [[0, .3, .26, .38, .6, .54, 'porcelain']] }); k.prop('paperRoll', xi + s * .88, y + .66, z9, { yaw: Math.PI, wall: 1, dec: 0, f: .4 }); k.prop('towelRail', xi + s * 1.42, y + .55, z9, { a: { h: 1.15, w: .46 }, yaw: Math.PI, wall: 1, dec: 0, f: .34, hull: [[0, .6, .06, .46, 1.2, .12, 'black']] });
    k.prop('mat', tx - s * .66, y + .01, tz - .25, { a: { w: .50, l: .80 }, f: .36, dec: .5 }); k.prop('drum', tx, y + .01, tz - tl / 2 - .20, { a: { r: .15, h: .44 }, f: .34, s: D - tl > .75 ? 1 : .001, hull: D - tl > .75 ? [[0, .22, 0, .3, .44, .3, 'oak']] : [] }); if (D - tl > .75) k.prop('towels', tx, y + .45, tz - tl / 2 - .20, { a: { n: 2 }, s: .82, yaw: H, f: .42 });
    if (W > 3) k.prop('frame', xi + s * 2.12, y + 1.60, z9, { a: { w: .46, h: .64, p: 3, mat: 'black' }, yaw: Math.PI, wall: 1, dec: 0, f: .5 });
    k.prop('sconce', xi + s * (vw + .30), y + 1.72, z0 + .024, { wall: 1, dec: 0, f: .4, on: 1 }); k.light(xi + s * (vw + .30), y + 1.85, z0 + .20, .22, { day: 1 }); k.light(cx, y + 2.35, cz + .3, .42, { d: .6, day: 1 }); for (const [a, b] of [[-.6, .3], [.6, .3], [0, -.8]]) k.prop('spot', cx + a, r.top(cx + a) - .012, cz + b, { wall: 1, dec: 0, f: .4, on: 1, g, drop: 0 });
  } else if (r.kind === 'closet') { // гардеробна: вікна немає, світло ввімкнене завжди
    const L = +(W - .24).toFixed(1); k.prop('closet', cx + s * .05, y, z0 + .27, { a: { w: L }, f: .22, hull: [[0, 1.08, 0, L, 2.16, .50, 'oak']] }); k.prop('closet', cx + s * .05, y, z9 - .27, { a: { w: L, v: 1 }, yaw: Math.PI, f: .24, hull: [[0, 1.08, 0, L, 2.16, .50, 'oak']] });
    k.prop('rug', cx, y, cz, { a: { w: 2.0, l: 1.3 }, f: .16, dec: 0, drop: .1 }); k.prop('pouf', cx - s * .1, y, cz, { f: .34, hull: [[0, .2, 0, .56, .4, .56, 'boucle']] }); k.prop('mirror', xo, y + 1.04, cz, { a: { w: .78, h: 1.8, r: .38, led: 0 }, yaw: -out, wall: 1, dec: 0, f: .35 });
    pendant(k, cx, y + 2.02, cz, top, { r: .17, k: 'globe', g, i: .85, on: 1 }); k.light(cx, y + 2.45, cz, .55, { d: .5, day: 1 });
  } else if (r.kind === 'den') { // бібліотека на переході в крило
    library(frame(k, cx - s * .10, y, z9 - .155, Math.PI), +(W - .95).toFixed(1), 2.05, 5, 2); k.prop('rug', cx, y, z0 + 1.10, { a: { w: 2.5, l: 1.7 }, f: .16, dec: 0, drop: .1 });
    for (const d of [-1, 1]) k.prop('armchair', cx + d * .84, y, z0 + .66, { a: { mat: 'leather' }, yaw: -d * .42, f: .34, hull: [[0, .4, 0, .78, .8, .78, 'leather']] }); k.prop('drum', cx, y, z0 + .50, { a: { r: .22, h: .48 }, f: .36, hull: [[0, .24, 0, .44, .48, .44, 'oak']] }); k.prop('tableLamp', cx - .02, y + .48, z0 + .46, { a: { mat: 'clayK' }, f: .46, s: .92, on: 1 }); k.light(cx, y + .82, z0 + .50, .24, { own: 1, day: 1 }); k.prop('mug', cx + .12, y + .48, z0 + .60, { yaw: .7, f: .5 });
    for (const [d, p] of [[-1, 1], [0, 3], [1, 4]]) k.prop('frame', cx + d * .64, y + 1.66, z0, { a: { w: .50, h: .70, p }, wall: 1, dec: 0, f: .5 }); k.prop('fig', xo - s * .42, y, z0 + .42, { a: { h: 1.7 }, f: .4, hull: [[0, .2, 0, .4, .4, .4, 'clay']] });
    pendant(k, cx, y + 1.95, cz + .1, top, { r: .26, k: 'paper', g, i: .95, on: 1 }); for (const d of [-1, 1]) { k.prop('sconce', cx + d * 1.42, y + 1.86, z0, { wall: 1, dec: 0, f: .4, on: 1 }); k.light(cx + d * 1.42, y + 1.96, z0 + .20, .20, { day: 1 }); }
  } else if (r.kind === 'hall') {
    const hw = +Math.min(1.6, D / 2 - .65).toFixed(2); k.prop('wardrobe', xi + s * .32, y, z0 + .08 + hw / 2, { a: { l: hw, k: 'oak' }, yaw: out, f: .22, hull: [[0, 1.15, 0, hw, 2.3, .62, 'oak']] }); const bx = cx + s * .42, bw = +Math.min(1.25, W - 1.1).toFixed(2), Q = frame(k, bx, y, z0); Q.put('bench', 0, 0, .20, { a: { w: bw }, f: .25, hull: [[0, .25, 0, bw, .5, .36, 'oak']] }); Q.put('hooks', 0, 0, 0, { a: { w: bw }, wall: 1, dec: 0, f: .3 }); Q.put('shoes', -.28, .147, .20, { f: .4 }); Q.put('shoes', .10, .147, .20, { f: .4, a: { mat: 'leatherK', boot: 1 } });
    k.prop('umbrella', xo - s * .16, y, cz - .92, { f: .4, hull: [[0, .4, 0, .2, .8, .2, 'black']] }); k.prop('mat', xo - s * .42, y, cz, { a: { w: .55, l: .95, mat: 'rugG' }, f: .2, dec: .5 }); k.prop('mirror', cx + s * .35, y + 1.02, z9, { a: { w: .62, h: 1.75, r: .30, led: 0 }, yaw: Math.PI, wall: 1, dec: 0, f: .35 }); k.prop('olive', xo - s * .40, y, z9 - .40, { a: { h: 1.6 }, f: .4, hull: [[0, .2, 0, .4, .4, .4, 'clayW']] }); k.prop('frame', xi + s * .001, y + 1.55, z9 - .55, { a: { w: .46, h: .64, p: 3 }, yaw: out, wall: 1, dec: 0, f: .5 });
    pendant(k, cx + s * .2, y + 1.98, cz, top, { r: .15, k: 'globe', g, i: .62, on: 1 });
  }
}

/** Стіни після ремонту: плінтус, вимикачі біля дверей, розетки, відчинені двері. */
export function trims(k, e) {
  const { outer, walls, rooms, zg, back, zf, Lback } = e, w0 = .905, o = { type: 0, g: G.room, bev: 0 }; void Lback;
  const line = (w, side, a, b, f) => { const y = (w.f ? w.y : Y0) + FL + .036, off = side * (w.th / 2 + .027); if (b - a > .06) k.box(...onWall(w, (a + b) / 2, y, off), ...dimWall(w, b - a, .072, .012), S('lacquerW'), w0 + f * .01, w0 + .014 + f * .01, { ...o, rnd: .5 }); };
  for (const w of walls) { const hs = w.holes.filter((h) => h.y0 < w.y + .05).map((h) => [h.a - .012, h.b + .012]); for (const [a, b] of solids(w.a, w.b, hs)) for (const s of [-1, 1]) line(w, s, a, b, .5); }
  for (const w of outer) for (const f of e.two ? [0, 1] : [0]) { const y = f ? e.UP : Y0, hs = w.holes.filter((h) => h.y0 < y + .05 && h.y1 > y + .3).map((h) => [h.a, h.b]), [a, b] = w.ax === 'z' ? [back, e.glazed ? zg - .06 : zf - TH] : [-e.inner, e.inner]; for (const [p, q] of solids(a, b, hs)) line({ ...w, f, y }, -w.out, p, q, .4); }
  if (e.lining) for (const [p, q] of solids(-e.inner, e.inner, [[e.lining.a, e.lining.b]])) k.box((p + q) / 2, Y0 + FL + .036, e.lining.z + .006, q - p, .072, .012, S('lacquerW'), w0, w0 + .014, { ...o, rnd: .5 });
  // двері в кімнати з коридору, вимикачі
  for (const w of walls) for (const h of w.holes) {
    if (!h.door || w.ax !== 'z') continue; const s = Math.sign(w.at), zc = (h.a + h.b) / 2, r = rooms.find((q) => q.s === s && (q.f || 0) === (w.f || 0) && zc > q.z0 && zc < q.z1), y = w.y + FL; if (!r) continue;
    const x = w.at + s * (w.th / 2 + WALL); k.prop('switch', w.at - s * (w.th / 2 + WALL), y + 1.02, h.b + .16, { yaw: s > 0 ? -H : H, wall: 1, dec: 0, f: .5 }); if (r.kind === 'hall') continue;
    // полотно відчинене й лежить уздовж стіни кімнати
    const up = r.kind === 'bath' ? 1 : -1, hinge = up > 0 ? h.b - .01 : h.a + .01, room = up > 0 ? r.z1 - hinge : hinge - r.z0; if (room > .90) k.prop('door', x + s * .035, y, hinge, { a: { h: +(h.y1 - h.y0 - .06).toFixed(2) }, yaw: (up > 0 ? -H : H) - s * up * .06, f: .12, dec: .5, wall: 1, hull: [[.42, 1.1, 0, .84, 2.2, .05, 'lacquerW']] });
  }
}

// ================================================================ двоповерховий: вітальня внизу, спальня з балконом угорі
export function livingTwo(k, e) {
  const { inner, zg, z1, Lz, under, zf } = e, y = Y0 + FL, wz = z1 + TP * .75 + WALL, ceil = Y0 + 2.722, UP = e.UP, u = UP + FL, cx = (.8 + inner) / 2, kw = inner - .82;
  // ---- кухня ліворуч
  const L = kitchen(k, -inner + WALL, -.80, y, wz, { sink: .72, hob: .25, tall: kw > 3.2 ? ['oven', 'fridge'] : ['oven'], side: -1, kinds: ['d3', 'door', 'door', 'd3'] });
  L.P.put('kettle', L.a + L.L * .25 - .02, .905, .24, { f: .45, yaw: 2.6 }); L.P.put('utensils', L.a + .12, L.y, .16, { f: .42 }); L.P.put('boards', L.b - .26, L.y, .014, { f: .4 }); L.P.put('jars', (L.a + L.b) / 2 - .04, L.y, .11, { f: .42, s: .9 });
  if (Lz > 4.6) {
    const iz = z1 + 1.95, iw = +Math.min(2.4, kw - .4).toFixed(1), I = frame(k, -cx, y, iz); I.put('island', 0, 0, 0, { a: { w: iw, d: .90 }, f: .16, hull: [[0, .45, -.15, iw, .9, .60, 'oak']] }); if (Lz > 5.3) for (const i of [-1, 0, 1]) I.put('stool', i * iw * .31, 0, .58, { yaw: Math.PI + i * .14, f: .26, hull: [[0, .42, 0, .42, .84, .40, 'oak']] });
    I.put('fruit', -iw * .26, .904, -.06, { f: .5 }); I.put('herb', iw * .36, .904, -.20, { f: .5 }); I.put('bookStack', iw * .12, .904, -.18, { a: { n: 2, i: 12 }, yaw: .5, f: .5 }); for (const d of [-1, 0, 1]) pendant(k, -cx + d * iw * .3, y + 1.56, iz, ceil, { r: .12, k: 'globe', i: .34, g: G.room });
  }
  const tz = Math.max(z1 + 2.7, zg - 1.25), T = frame(k, -cx, y, tz), tl = +Math.min(2.1, kw - .35).toFixed(1), nx = tl > 1.7 ? [-1, 0, 1] : [-.5, .5]; T.put('table', 0, 0, 0, { a: { l: tl, w: .92 }, f: .30, hull: [[0, .70, 0, tl, .10, .92, 'oak'], [0, .37, 0, tl - .3, .7, .12, 'oak']] });
  for (const s of [-1, 1]) for (const i of nx) { T.put('chair', i * .63, 0, s * .62, { yaw: s > 0 ? Math.PI : 0, f: .34, hull: [[0, .39, 0, .46, .78, .50, 'oak']] }); T.put('setting', i * .63, .7462, s * .285, { yaw: s > 0 ? 0 : Math.PI, f: .52, dec: .7 }); }
  decor.a(T, .02, .7462, 0, { f: .5 }); T.put('candles', -.36, .7462, 0, { f: .5 }); for (const d of tl > 1.7 ? [-.5, .5] : [0]) pendant(k, -cx + d, y + 1.48, tz, ceil, { r: .19, i: .55, g: G.room });
  // ---- камін на всю висоту й диван навпроти
  const fw = +Math.min(2.2, kw - .3).toFixed(1), F = frame(k, cx, y, z1 + .111), sz = z1 + Math.min(3.6, Lz - 1.15); F.put('hearth', 0, 0, 0, { a: { w: fw }, f: .08, hull: [[0, 1.33, .25, fw, 2.66, .5, 'cement'], [0, .3, .3, fw, .2, .62, 'cement']] }); F.put('fireLogs', -.18, .475, .30, { a: { w: .5 }, f: .5, dec: 0 }); F.put('flames', -.18, .50, .30, { a: { w: .52, h: .40 }, f: .5, dec: 0, wall: 1 }); k.lamp(cx - .18, y + .75, z1 + 1.0, .5, { fire: true });
  k.prop('rug', cx, y, sz - 1.15, { a: { w: +Math.min(2.8, kw - .1).toFixed(1), l: 2.1 }, f: .28, dec: 0, drop: .1 }); const sw = +clamp(kw - .55, 1.9, 2.5).toFixed(1); k.prop('sofa', cx, y, sz, { a: { w: sw }, yaw: Math.PI, f: .36, hull: [[0, .22, 0, sw, .45, .94, 'linen'], [0, .5, -.38, sw, .4, .2, 'linen']] });
  const tx = cx - .1, cz = sz - 1.12; k.prop('coffee', tx, y, cz, { a: { w: 1.05, d: .60 }, f: .42, hull: [[0, .18, 0, 1.05, .36, .60, 'oak']] }); k.prop('tray', tx + .20, y + .368, cz, { f: .5 }); k.prop('jar', tx + .28, y + .378, cz + .03, { f: .52 }); k.prop('vase', tx + .13, y + .378, cz - .02, { a: { v: 0, mat: 'clayK', s: .72 }, f: .52 }); k.prop('bookStack', tx - .28, y + .368, cz, { a: { n: 3, i: 7 }, yaw: .4, f: .5 });
  k.prop('floorLamp', inner - .26, y, sz + .30, { yaw: Math.PI + .5, f: .44, hull: [[0, .8, 0, .2, 1.6, .2, 'black']] }); k.light(inner - .42, y + 1.38, sz + .02, .65, { own: 1, d: .2 }); if (zg - sz > 1.0) k.prop('fig', inner - .48, y, zg - .42, { a: { h: 1.7 }, f: .46, yaw: 1, hull: [[0, .2, 0, .4, .4, .4, 'clay']] }); else k.prop('snake', .92, y, zg - .32, { f: .46, hull: [[0, .3, 0, .26, .6, .26, 'terra']] });
  k.prop('curtain', -inner + .34, y, zg - .16, { a: { w: .58, h: 2.58, seed: 4 }, f: .35, drop: .3, dec: .5, pad: .1 });
  // тераса під виносом
  for (const s of [-1, 1]) k.prop('lounge', cx - .1 + s * .90, y - .02, zg + 1.42, { yaw: -s * .24, f: .72, hull: [[0, .3, 0, .74, .6, .78, 'canvas']] }); k.prop('slatTable', cx - .1, y - .02, zg + 1.62, { f: .74, hull: [[0, .2, 0, .5, .4, .5, 'oak']] }); k.prop('lantern', cx - .04, y + .38, zg + 1.60, { f: .8 }); k.prop('grasses', -inner + .45, y - .02, zg + .62, { f: .76, hull: [[0, .3, 0, .42, .6, .42, 'cement']] }); k.prop('lantern', -inner + .45, y - .02, zg + 1.12, { a: { h: .52, w: .24 }, f: .8, hull: [[0, .25, 0, .24, .5, .24, 'black']] });
  // передпокій: шафа, лава з гачками
  k.prop('wardrobe', 1.70, y, z1 - .111 - .31, { a: { l: 1.6, k: 'oak' }, yaw: Math.PI, f: .22, hull: [[0, 1.15, 0, 1.6, 2.3, .62, 'oak']] }); k.prop('basket', inner - .26, y, z1 - .36, { a: { r: .16, h: .34 }, f: .4, hull: [[0, .2, 0, .3, .4, .3, 'wicker']] });
  k.space(-inner, z1 + .1, inner, zg, Y0, Y0 + 2.72); k.space(-.66, e.back, e.stair ? inner : .66, z1 - .1, Y0, Y0 + 2.72); k.space(-.66, e.back, .66, z1 - .1, UP, UP + 2.8);
  // ---- спальня з балконом
  const bw = kw > 2.9 ? 1.8 : 1.6, B = frame(k, -cx, u, z1 + .111); B.put('rug', 0, 0, 1.70, { a: { w: +Math.min(2.9, kw).toFixed(1), l: 1.8 }, f: .16, dec: 0, drop: .1 }); B.put('bed', 0, 0, 1.085, { a: { w: bw, head: 'soft', c: 0 }, f: .22, hull: [[0, .28, .03, bw + .1, .56, 2.12, 'duvet'], [0, .58, -1.03, bw + .12, 1.12, .08, 'linen']] });
  for (const d of [-1, 1]) { const q = d * (bw / 2 + .30); if (Math.abs(-cx + q) > inner - .24 || -cx + q > -.70) continue; B.put('nightstand', q, 0, .21, { f: .3, hull: [[0, .26, 0, .46, .52, .38, 'oak']] }); B.put('tableLamp', q + d * .04, .52, .19, { f: .42 }); B.light(q, .86, .27, .18); if (d < 0) B.put('bookStack', q + .12, .52, .28, { a: { n: 2, i: 14 }, s: .8, yaw: .4, f: .44 }); else B.put('glass', q - .12, .52, .30, { f: .44 }); }
  for (const d of [-1, 1]) B.put('frame', d * .29, 1.68, 0, { a: { w: .50, h: .70, p: d > 0 ? 4 : 1 }, wall: 1, dec: 0, f: .5 });
  const wl = +(inner - .72).toFixed(1); k.prop('wardrobe', .68 + wl / 2, u, z1 + .111 + .31, { a: { l: wl, h: 2.2, k: 'cane' }, f: .22, hull: [[0, 1.1, 0, wl, 2.2, .62, 'oak']] });
  for (const s of [-1, 1]) k.prop('armchair', cx + s * .66, u, zg - 1.10, { yaw: -s * .42, f: .4, hull: [[0, .4, 0, .78, .8, .78, 'boucle']] }); k.prop('drum', cx, u, zg - .92, { a: { r: .20, h: .46 }, f: .42, hull: [[0, .23, 0, .4, .46, .4, 'oak']] }); k.prop('openBook', cx, u + .46, zg - .92, { yaw: .3, f: .5 }); k.prop('snake', .92, u, zg - .34, { f: .44, hull: [[0, .3, 0, .26, .6, .26, 'terra']] });
  for (const [dx, dz, h] of [[-.30, .10, 2.42], [.05, -.24, 2.85], [.32, .16, 2.12]]) pendant(k, dx, u + h, (z1 + zg) / 2 + .3 + dz, under(dx), { r: .15, k: 'globe', i: .45 }); for (const s of [-1, 1]) k.prop('curtain', s * (inner - .34), u, zg - .16, { a: { w: .58, h: 2.0, seed: s > 0 ? 5 : 6 }, f: .35, drop: .3, dec: .5, pad: .1 }); k.space(-inner, z1 + .1, inner, zg, UP, UP + 2.25 + inner * .8 * .55);
  k.prop('lounge', inner * .45, UP + .032, zf - .82, { yaw: .3, f: .8, s: .92 });
}
