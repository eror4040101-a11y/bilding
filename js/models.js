// Меблі вітальні, кухні та їдальні. Кожна функція ліпить одну модель навколо початку координат:
// низ на y = 0, лицем до +Z. Розміри справжні, у метрах.

import { Mesh, spline, rrect, oval, noise, fbm, mix, smooth, clamp, rng } from './mesh.js';
import { SURF as S } from './surfaces.js';
import { RECT, artUV } from './art.js';

const { sin, cos, PI, abs, min, max, round, hypot, pow, sqrt, floor, atan2, sign } = Math;
export const LAY = -PI / 2; // лежма: лицева площина XY дивиться вгору

/** Картинка з аркуша на площині XY, лицем до +Z. */
export const pic = (m, r, x, y, z, w, h, pad) => m.surf((u, v) => [x + (u - .5) * w, y + (.5 - v) * h, z], 1, 1, { exact: 1, uv: artUV(r, pad) });
/** Ніжка від низу (x, z) до верху, звужена донизу. */
export const leg = (m, x0, z0, x1, z1, h, r0, r1, o = {}) => m.tube([[x0, o.y || 0, z0], [x1, h, z1]], (t) => mix(r0, r1, t), { cap: 'flat', k: 1, n: 14, ...o });

/** Полотно, що лягає вздовж ламаної [[y, z], …]: з легкими хвилями і бахромою на кінцях. */
export function drape(m, path, w, o = {}) {
  const P = spline(path, 6), D = [0]; for (let i = 1; i < P.length; i++) D.push(D[i - 1] + hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  const L = D[D.length - 1], sd = o.seed || 0, at = (s) => { let i = 1; while (i < P.length - 1 && D[i] < s) i++; const t = clamp((s - D[i - 1]) / (D[i] - D[i - 1] || 1)), a = P[i - 1], b = P[i], l = hypot(b[0] - a[0], b[1] - a[1]) || 1; return [mix(a[0], b[0], t), mix(a[1], b[1], t), (b[1] - a[1]) / l, -(b[0] - a[0]) / l]; };
  const f = (u, v) => { const [y, z, ny, nz] = at(v * L), hang = o.hang ? o.hang(v) : 0, x = (u - .5) * w * (1 - .10 * hang) + (o.skew || 0) * v, e = .006 + .008 * (fbm(x * 7 + sd, v * L * 5, sd, 3) + .5) + hang * .020 * (1 + sin(x * 34 + sd + 2 * noise(x * 4, v * 3, sd))); return [x, y + ny * e, z + nz * e]; };
  m.surf(f, o.nu || 26, max(8, round(L / .035)), { uv: (u, v) => [u * w, v * L], flip: o.flip });
  if (o.fringe) { const n = m.seg(o.fringe), end = (v) => { const [y, z] = at(v * L), [y2, z2] = at(clamp(v + (v ? -.02 : .02)) * L), l = hypot(y - y2, z - z2) || 1; return [y, z, (y - y2) / l, (z - z2) / l]; }; for (const v of [0, 1]) { const [, , dy, dz] = end(v); for (let i = 0; i < n; i++) { const p = f((i + .5) / n, v), k = noise(i * 3.3, v * 9, sd) * .012, q = o.flat && !v ? 0 : 1; m.tube([p, [p[0] + k, p[1] + dy * .03 - .004 * q, p[2] + dz * .03], [p[0] + k * 1.6, p[1] + dy * .055 - .010 * q, p[2] + dz * .055]], (t) => .0022 * (1 - .4 * t), { n: 5, k: 1, cap: 'flat' }); } } }
  return m;
}

/** Листок уздовж +Z, лицем угору. form: контур ширини від 0…1. */
export function leaf(m, L, W, o = {}) {
  const form = o.form || ((v) => pow(sin(PI * pow(v, .8)), .8)), b = o.bend ?? .25, fo = o.fold ?? .18, wv = o.wave ?? .03, sd = m.rand() * 9;
  m.surf((u, v) => { const x = (u - .5) * 2, w = form(v) * W / 2, a = b * v * 1.6; return [x * w, abs(x) * w * fo * (1 - v * .3) + (b ? -(1 - cos(a)) / (b * 1.6) * L : 0) + sin(v * 9 + sd + x * 2) * wv * W * x * x, L * (b ? sin(a) / (b * 1.6) : v)]; }, o.nu || 4, o.nv || 7, { uv: (u, v) => [.5 + (u - .5) * (o.uw || .94), v], lu: 2, lv: 3 });
}

/** Поліно: клин із корою на дузі. Лежить уздовж Z, довжина L. */
export function log(m, r, L, kind = 0, sd = 0) {
  const pts = []; const arc = kind === 0 ? 2 * PI : kind === 1 ? PI : PI * .55, n = m.seg(kind ? 9 : 16, 5), R = (a) => r * (1 + .08 * noise(cos(a) * 1.7 + sd, sin(a) * 1.7, sd));
  for (let i = 0; i <= n - (kind ? 0 : 1); i++) { const a = i / n * arc - arc / 2 + PI / 2; pts.push([cos(a) * R(a), sin(a) * R(a)]); }
  const c = kind ? [0, kind === 1 ? 0 : -.02 * r] : null, N = pts.length;
  m.use(S.bark); m.surf((u, v) => { const k = u * (kind ? N - 1 : N), i = min(floor(k), N - 1), t = k - i, a = pts[i % N], b = pts[(i + 1) % N] || a; return [mix(a[0], b[0], t), mix(a[1], b[1], t), (v - .5) * L]; }, N * 1 - (kind ? 1 : 0), 2, { exact: 1, flip: 1, wu: !kind, uv: (u, v) => [u * arc * r + sd, v * L + sd] });
  m.use(S.split); if (kind) for (const [a, b] of [[pts[N - 1], c], [c, pts[0]]]) m.surf((u, v) => [mix(a[0], b[0], u), mix(a[1], b[1], u), (v - .5) * L], 1, 1, { exact: 1, flip: 1, uv: (u, v) => [u * r + sd, v * L * .8 + sd] });
  for (const s of [-1, 1]) { const o = kind ? [(pts[0][0] + pts[N - 1][0] + c[0]) / 3, (max(...pts.map((p) => p[1])) + c[1]) / 2] : [0, 0], q = m.v(o[0], o[1], s * L / 2, 0, 0, s, sd, sd); let last = -1, first = -1; const all = kind ? [...pts, c] : pts; for (const p of all) { const w = m.v(p[0], p[1], s * L / 2, 0, 0, s, sd + p[0], sd + p[1] * .2); if (last >= 0) m.tri(q, last, w); else first = w; last = w; } m.tri(q, last, first); }
}

/** Пляшка чи ваза за профілем із товщиною стінки t. */
const vessel = (pr, t = .004) => { const o = [[0, pr[0][1]], ...pr], n = pr.length; for (let i = n - 1; i >= 0; i--) o.push([max(.0005, pr[i][0] - t), pr[i][1] + (i === n - 1 ? 0 : i === 0 ? t * 1.6 : 0)]); o.push([0, pr[0][1] + t * 1.6]); return o; };
const curve = (p, n = 7) => spline(p, n);

export const MODELS = {
  // ================================================================ вітальня
  /** Кутовий диван: довга частина вздовж X, спинка на −Z, кут праворуч. */
  sofaL(m, { w = 2.6, l = 1.95 }) {
    const d = .96, X0 = -w / 2, X1 = w / 2, Zb = -d / 2, th = .18, ar = .17, F = S.linen;
    m.use(S.black); for (const [x, z] of [[X0 + .1, Zb + .1], [X0 + .1, d / 2 - .1], [0, d / 2 - .1], [0, Zb + .1], [X1 - .1, Zb + .1], [X1 - .1, Zb + l - .1], [X1 - d + .1, Zb + l - .1]]) m.cyl(x, 0, z, .012, .105, { r1: .019 });
    m.use(F);
    m.cushion(0, .19, 0, w, .19, d, { r: .035, crown: 0, side: .003, wr: .002, cell: .08 }); m.cushion(X1 - d / 2, .19, Zb + d + (l - d) / 2 - .02, d, .19, l - d + .04, { r: .035, crown: 0, side: .003, wr: .002, cell: .08 });
    // спинки й підлокітник: м'які валики на каркасі
    m.cushion(0, .40, Zb + th / 2, w, .56, th, { r: .06, crown: .008, side: .010, wr: .003, cell: .05, pipe: 'top' }); m.cushion(X1 - th / 2, .40, Zb + l / 2 + .02, th, .56, l - .04, { r: .06, crown: .008, side: .010, wr: .003, cell: .05, pipe: 'top' });
    m.cushion(X0 + ar / 2, .345, .012, ar, .45, d - .02, { r: .06, crown: .010, side: .010, wr: .003, cell: .05, pipe: 'top' });
    const z0 = Zb + th, sz = d / 2 - z0 + .015, run = X1 - d - (X0 + ar), n = max(1, round(run / .78)), cw = run / n;
    for (let i = 0; i < n; i++) m.cushion(X0 + ar + (i + .5) * cw, .365, z0 + sz / 2, cw - .006, .17, sz, { crown: .028, r: .05, pipe: 1, seed: i * 7 + 1 });
    const cx = X1 - th - (d - th) / 2; m.cushion(cx, .365, z0 + (d - th) / 2, d - th - .006, .17, d - th - .006, { crown: .026, r: .05, pipe: 1, seed: 31 }); m.cushion(cx, .365, (Zb + d + Zb + l) / 2, d - th - .006, .17, l - d - .004, { crown: .028, r: .05, pipe: 1, seed: 44 });
    // подушки під спину
    const bl = X1 - th - (X0 + ar), bn = max(2, round(bl / .78)), bw = bl / bn;
    for (let i = 0; i < bn; i++) m.at(X0 + ar + (i + .5) * bw, .665, z0 + .095, { rx: PI / 2 - .19 }, () => m.cushion(0, 0, 0, bw - .012, .17, .43, { crown: .045, under: .02, r: .06, side: .014, wr: .006, pipe: 1, seed: i * 5 + 3 }));
    const rl = l - th - .10, rn = max(1, round(rl / .85)); for (let i = 0; i < rn; i++) m.at(X1 - th - .095, .665, z0 + .19 + (i + .5) * (rl - .12) / rn, { ry: -PI / 2, rx: PI / 2 - .19 }, () => m.cushion(0, 0, 0, (rl - .12) / rn - .012, .17, .43, { crown: .045, under: .02, r: .06, side: .014, wr: .006, pipe: 1, seed: i * 9 + 60 }));
    // подушки-думки
    m.use(S.boucle); m.at(X0 + .47, .665, z0 + .27, { rx: -.36, ry: .32, rz: .06 }, () => m.pillow(.50, .50, .19, { chop: .10, seed: 2 }));
    m.use(S.linen, [.62, .68, .56]); m.at(X0 + .80, .640, z0 + .33, { rx: -.44, ry: -.10, rz: -.10 }, () => m.pillow(.46, .46, .18, { chop: .12, seed: 5 }));
    m.use(S.wool, [.66, .42, .30]); m.at(X1 - th - .32, .655, z0 + .33, { rx: -.36, ry: -.80, rz: .08 }, () => m.pillow(.48, .48, .19, { chop: .08, seed: 9 }));
    m.use(S.cotton); m.at(X1 - th - .27, .60, Zb + l - .52, { rx: -.40, ry: -1.42, rz: 0 }, () => m.pillow(.58, .36, .16, { seed: 12 }));
    // плед на краю
    const e = Zb + l + .006; m.use(S.wool, [.70, .46, .33]); m.at(cx - .06, 0, 0, () => drape(m, [[.475, e - .72], [.486, e - .50], [.487, e - .28], [.482, e - .10], [.462, e - .012], [.40, e + .010], [.28, e + .014], [.16, e + .018]], .52, { hang: (v) => smooth(.62, 1, v), fringe: 34, skew: .06, seed: 4 }));
  },
  /** Прямий диван на w метрів. */
  sofa(m, { w = 2.4 }) {
    const d = .94, th = .19, ar = .16, X = w / 2, Zb = -d / 2, z0 = Zb + th, F = S.linen;
    m.use(S.black); for (const x of [-X + .12, X - .12]) for (const z of [Zb + .1, d / 2 - .1]) m.cyl(x, 0, z, .012, .12, { r1: .019 });
    m.use(F); m.cushion(0, .205, 0, w, .19, d, { r: .035, crown: 0, side: .003, wr: .002, cell: .08 }); m.cushion(0, .42, Zb + th / 2, w, .58, th, { r: .06, crown: .008, side: .010, wr: .003, cell: .05, pipe: 'top' });
    for (const s of [-1, 1]) m.cushion(s * (X - ar / 2), .365, .012, ar, .47, d - .02, { r: .06, crown: .010, side: .010, wr: .003, cell: .05, pipe: 'top' });
    const run = w - 2 * ar, n = max(2, round(run / .85)), cw = run / n, sz = d / 2 - z0 + .015;
    for (let i = 0; i < n; i++) { const x = -X + ar + (i + .5) * cw; m.cushion(x, .38, z0 + sz / 2, cw - .006, .17, sz, { crown: .028, r: .05, pipe: 1, seed: i * 7 + 1 }); m.at(x, .68, z0 + .095, { rx: PI / 2 - .19 }, () => m.cushion(0, 0, 0, cw - .014, .17, .43, { crown: .045, under: .02, r: .06, side: .014, wr: .006, pipe: 1, seed: i * 5 + 3 })); }
    m.use(S.linen, [.62, .68, .56]); m.at(-X + ar + .26, .665, z0 + .30, { rx: -.40, ry: .34, rz: .08 }, () => m.pillow(.48, .48, .19, { chop: .11, seed: 5 })); m.use(S.boucle); m.at(X - ar - .28, .67, z0 + .29, { rx: -.38, ry: -.30, rz: -.05 }, () => m.pillow(.50, .50, .19, { chop: .10, seed: 2 })); m.use(S.wool, [.66, .42, .30]); m.at(X - ar - .60, .625, z0 + .35, { rx: -.46, ry: .06, rz: .10 }, () => m.pillow(.44, .44, .17, { chop: .10, seed: 8 }));
    m.use(S.wool, [.70, .46, .33]); m.at(-X + ar / 2, 0, .10, { ry: PI / 2 }, () => drape(m, [[.30, -.115], [.46, -.102], [.565, -.085], [.600, -.04], [.602, .03], [.575, .085], [.500, .10], [.482, .14], [.488, .24], [.487, .40]], .46, { hang: (v) => 1 - smooth(0, .4, v), fringe: 28, seed: 3 }));
  },
  /** Крісло-мушля з букле на дубових ніжках. */
  armchair(m, { mat = 'boucle' }) {
    m.use(S.oak); for (const [x, z] of [[-.27, .24], [.27, .24], [-.24, -.25], [.24, -.25]]) leg(m, x * 1.14, z * 1.14, x, z, .20, .013, .021);
    m.use(S[mat]); m.at(0, .29, .02, () => m.lathe(curve([[0, -.09], [.30, -.09], [.335, -.06], [.340, .02], [.325, .07], [.29, .09], [0, .092]], 4), { p: 2.7, crease: 90, sz: .98 }));
    // спинка й підлокітники одним вигином
    const A = 2.02, top = (a) => mix(.80, .60, smooth(.35, 1, abs(a) / A)) - .02 * smooth(.9, 1, abs(a) / A), th = (a) => .115 - .02 * abs(a) / A, loop = (t, a) => { const w = th(a) / 2, h0 = .21, h1 = top(a), H = (h1 - h0) / 2, c = cos(t), s = sin(t), p = 4.2, q = 1 / pow(pow(abs(c), p) + pow(abs(s), p), 1 / p); return [c * w * q * (1 + .16 * (1 - abs(s))), (h0 + h1) / 2 + s * H * q]; };
    m.surf((u, v) => { const a = (u * 2 - 1) * A, k = min(1, (1 - abs(u * 2 - 1)) * 26), e = sqrt(1 - (1 - k) * (1 - k)), t = -v * 2 * PI, [r, y] = loop(t, a), R = .355 + r * e + .05 * (y - .45), my = (.21 + top(a)) / 2; return [sin(a) * R, my + (y - my) * (.72 + .28 * e), .02 - cos(a) * R * 1.0 + .01]; }, 64, 30, { wv: 1, flip: 1, uv: (u, v) => [u * 1.5, v * 1.3] });
    m.cushion(0, .425, .055, .55, .13, .56, { r: .055, crown: .035, pipe: 1, side: .02, seed: 3 });
    m.use(S.wool, [.84, .64, .34]); m.at(.02, .62, -.12, { rx: -.30, rz: .05 }, () => m.pillow(.44, .30, .14, { seed: 6 }));
  },
  /** Журнальний стіл: масивна стільниця, рейкова полиця знизу. */
  coffee(m, { w = 1.15, d = .68 }) {
    m.use(S.oak); m.plate(rrect(w, d, .09, 7), .335, .032, { r: .005, r0: .016, sub: .05 });
    for (const x of [-1, 1]) for (const z of [-1, 1]) leg(m, x * (w / 2 - .075), z * (d / 2 - .075), x * (w / 2 - .11), z * (d / 2 - .105), .34, .0135, .021);
    for (const z of [-1, 1]) m.tube([[-w / 2 + .10, .125, z * (d / 2 - .09)], [w / 2 - .10, .125, z * (d / 2 - .09)]], .009, { cap: 'flat' });
    const n = 13; for (let i = 0; i < n; i++) m.box(mix(-w / 2 + .14, w / 2 - .14, i / (n - 1)), .139, 0, .026, .010, d - .15, { r: .003 });
  },
  /** Круглий столик на рифленій тумбі. */
  drum(m, { r = .24, h = .5, mat = 'oak' }) {
    m.use(S[mat]); const n = 40; m.surf((u, v) => { const a = u * 2 * PI, k = r * .82 + .007 * abs(cos(a * n / 2)); return [cos(a) * k, .012 + v * (h - .04), sin(a) * k]; }, n * 6, 1, { exact: m.q > .5, wu: 1, lu: 60, uv: (u, v) => [u * 2 * PI * r, v * h] }); m.plate(oval(r, r, 48), h - .03, .028, { r: .006, sub: .05 }); m.plate(oval(r * .80, r * .80, 40), 0, .014, { r: .002 });
  },
  /** Килим w × l з ворсом, ромбовим малюнком і китицями. */
  rug(m, { w = 3, l = 2.4, mat = 'rug' }) {
    m.use(S[mat]); const X = w / 2, Z = l / 2; m.surf((u, v) => { const x = (u - .5) * w, z = (v - .5) * l, e = min(X - abs(x), Z - abs(z)); return [x + .006 * noise(z * 3, 5), .004 + .013 * smooth(0, .02, e) + .0025 * noise(x * 4, z * 4, 2), z + .006 * noise(x * 3, 9)]; }, round(w / .09), round(l / .09), { uv: (u, v) => [(u - .5) * w, (v - .5) * l] });
    m.surf((u, v) => { const o = rrect(w, l, .01, 1), k = floor(u * o.length) % o.length, a = o[k]; return [a[0], .001 + v * .008, a[1]]; }, rrect(w, l, .01, 1).length, 1, { exact: 1, wu: 1 });
    m.use(S.boucle, [.97, .94, .88]); const n = m.seg(round(w / .035), 10); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = (i + .5) / n * w - X, k = noise(i * 2.1, s * 4) * .018; m.tube([[x, .010, s * (Z - .004)], [x + k * .5, .009, s * (Z + .03)], [x + k, .004, s * (Z + .075)]], (t) => .0036 * (1 - .25 * t), { n: 5, k: 1, cap: 'flat' }); }
  },
  /** Торшер: мармурова основа, дуга, льняний абажур. */
  floorLamp(m) {
    m.use(S.marble); m.lathe([[0, 0], [.135, 0], [.14, .004], [.14, .026], [.134, .032], [0, .032]], { crease: 50 });
    m.use(S.black); m.tube([[0, .03, 0], [0, .7, 0], [0, 1.28, .005], [0, 1.50, .06], [0, 1.60, .20], [0, 1.60, .33]], .0085); m.cyl(0, 1.545, .33, .013, .06); m.cyl(0, .032, 0, .02, .02);
    m.at(0, 1.27, .33, () => { m.use(S.shade); const p = [[.205, 0], [.155, .27]]; m.lathe(p, { n: 48, uv: (u, v) => [u, v] }); m.lathe(p.map(([r, y]) => [r - .003, y]), { flip: 1, n: 48, uv: (u, v) => [u, v] }); m.use(S.brass); for (const [r, y] of p) m.tube(oval(r - .001, r - .001, 40).map(([x, z]) => [x, y, z]), .0028, { raw: 1, closed: 1, n: 6 }); m.use(S.black); for (let i = 0; i < 3; i++) { const a = i * 2.094; m.tube([[0, .262, 0], [cos(a) * .154, .262, sin(a) * .154]], .002, { n: 5, k: 1 }); } m.use(S.opal); m.ball(0, .15, 0, .045); m.use(S.brass); m.cyl(0, .19, 0, .018, .08); });
  },
  /** Циліндрична піч зі скляними дверцятами, димар окремо. */
  stove(m) {
    m.use(S.glassK); m.plate(rrect(1.05, .92, .20, 8), 0, .006, { r: .002 });
    const r = .245, H = 1.12, A = .72, y0 = .455, y1 = 1.035, a0 = PI / 2 + A, arc0 = 2 * PI - 2 * A, R = r + .012, bar = .026; m.use(S.iron);
    m.lathe([[0, .006], [.20, .006], [.205, .012], [.205, .06], [.235, .075], [r, .085], [r, .40], [r - .006, .404], [r - .006, .410], [r, .414], [r, y0]], { crease: 30, n: 64 }); m.lathe([[r, y1], [r, H - .03], [r - .008, H - .012], [r + .010, H - .008], [r + .012, H + .008], [r + .006, H + .014], [0, H + .014]], { crease: 30, n: 64 }); m.lathe([[r, y0], [r, y1]], { a0, arc: arc0, n: 64 });
    // топка: світла цегла всередині, колосник, скляні дверцята
    m.use(S.cement, [.86, .80, .70]); m.lathe([[r - .035, y0 + .01], [r - .035, y1 - .02]], { flip: 1, n: 40, a0, arc: arc0, uv: (u, v) => [u * 1.3, v * .55] }); m.use(S.iron); m.disc(0, y0 + .012, 0, r - .034); m.at(0, y1 - .02, 0, { rx: PI }, () => m.disc(0, 0, 0, r - .034)); for (let i = -3; i <= 3; i++) m.box(i * .045, y0 + .022, 0, .012, .012, .32, { r: .003 });
    const arc = (y, h) => m.tube(Array.from({ length: 25 }, (_, i) => { const a = PI / 2 + mix(-A, A, i / 24); return [cos(a) * R, y, sin(a) * R]; }), [h, .010], { raw: 1, p: 5, up: [0, 1, 0], cap: 'flat', n: 12 }); arc(y0, bar); arc(y1, bar); for (const s of [-1, 1]) { const a = PI / 2 + s * A; m.at(cos(a) * R, (y0 + y1) / 2, sin(a) * R, { ry: PI / 2 - a }, () => m.box(0, 0, 0, bar * 1.7, y1 - y0 + bar * 1.6, .020, { r: .004 })); }
    m.glass = 1; m.use(S.chrome); m.surf((u, v) => { const a = PI / 2 + mix(-A, A, u); return [cos(a) * (R - .004), mix(y0, y1, v), sin(a) * (R - .004)]; }, 20, 1); m.glass = 0;
    m.use(S.steel); { const a = PI / 2 + A * .90, x = cos(a) * (R + .035), z = sin(a) * (R + .035); m.tube([[x, .60, z], [x, .90, z]], .0085); for (const y of [.63, .87]) m.tube([[x, y, z], [cos(a) * R, y, sin(a) * R]], .005, { k: 1 }); }
    m.at(0, .255, r + .003, () => { m.use(S.steel); m.at(0, 0, 0, { rx: PI / 2 }, () => m.cyl(0, 0, 0, .022, .018)); }); m.use(S.iron); m.lathe([[.088, H + .012], [.094, H + .016], [.094, H + .05], [.080, H + .054], [.078, H + .30]], { crease: 30 });
  },
  /** Язики полум'я: кілька площин, малює їх шейдер. */
  flames(m, { w = .4, h = .4 }) { m.glass = 1; m.use(S.flame); for (const [x, z, a, s, o] of [[0, 0, 0, 1, 0], [-w * .20, .04, .5, .72, 3], [w * .22, -.03, -.5, .78, 7], [0, .03, 1.5, .5, 11]]) m.at(x, 0, z, { ry: a }, () => m.surf((u, v) => [(u - .5) * w * s, v * h * s, 0], 1, 1, { exact: 1, uv: (u, v) => [u + o * 2, v] })); m.glass = 0; },
  /** Камін: кам'яна площина на всю висоту, топка зі склом, ніша з дровами, лава. */
  hearth(m, { w = 2, h = 2.66, d = .5 }) {
    const o0 = -.78, o1 = .42, y0 = .42, y1 = 1.08, n0 = w / 2 - .38, n1 = w / 2 - .08, m1 = 1.96, X = w / 2, q = { r: .004, abs: 1, grain: 1 }; m.use(S.cement, [.80, .78, .75]); const B = (xa, xb, ya, yb, za = 0, zb = d) => m.box((xa + xb) / 2, (ya + yb) / 2, (za + zb) / 2, xb - xa, yb - ya, zb - za, { ...q, r: .003 }); B(-X, X, 0, y0); B(-X, o0, y0, y1); B(o1, n0, y0, y1); B(-X, n0, y1, m1); B(n1, X, y0, m1); B(-X, X, m1, h); B(-X, X, y0, y1, 0, .06); B(n0, n1, y0, m1, 0, .06);
    m.box(0, .30, d / 2 + .06, w + .02, .085, d + .14, { ...q, r: .006 });
    m.use(S.iron); const bx = (a, b, p, t, z0, z1) => m.box((a + b) / 2, (p + t) / 2, (z0 + z1) / 2, b - a, t - p, z1 - z0, { r: .002 }); bx(o0, o1, y0, y0 + .02, .05, d - .01); bx(o0, o1, y1 - .02, y1, .05, d - .01); bx(o0, o0 + .015, y0, y1, .05, d - .01); bx(o1 - .015, o1, y0, y1, .05, d - .01); m.use(S.cement, [.52, .48, .43]); bx(o0 + .015, o1 - .015, y0 + .02, y1 - .02, .055, .075); m.use(S.black); const f = .022; for (const y of [y0 + f / 2, y1 - f / 2]) m.box((o0 + o1) / 2, y, d + .002, o1 - o0, f, .016, { r: .002 }); for (const x of [o0 + f / 2, o1 - f / 2]) m.box(x, (y0 + y1) / 2, d + .002, f, y1 - y0, .016, { r: .002 }); m.box((o0 + o1) / 2, y0 + .034, .26, .82, .012, .26, { r: .003 });
    m.at((n0 + n1) / 2, y0, .24, () => { const W = n1 - n0; let y = .004, r = 0; while (y < m1 - y0 - .11) { let x = -W / 2 + .004; const hh = .088 + .014 * m.rand(); while (x < W / 2 - .06) { const R = .044 + .018 * m.rand(), kd = m.rand() < .3 ? 0 : 1, ww = R * 1.92; if (x + ww > W / 2) break; const fl = kd && (r + round(x * 20)) % 2; m.at(x + ww / 2, y + (kd ? (fl ? .072 : .006) : R * .96), (m.rand() - .5) * .03, { rz: (fl ? PI : 0) + (m.rand() - .5) * .2 }, () => log(m, R, .34, kd, m.rand() * 9)); x += ww + .003; } y += hh; r++; } });
    m.glass = 1; m.use(S.chrome); m.surf((u, v) => [mix(o0 + f, o1 - f, u), mix(y0 + f, y1 - f, v), d - .004], 1, 1, { exact: 1, flip: 1 }); m.glass = 0;
  },
  /** Труба димаря одиничної висоти: розтягується масштабом. */
  flue(m, { h = 2 }) { m.use(S.iron); m.lathe([[.077, 0], [.077, h]], { n: 36 }); for (let y = .5; y < h - .1; y += .95) m.lathe([[.0775, y - .012], [.081, y - .010], [.081, y + .010], [.0775, y + .012]], { n: 36, crease: 30 }); },
  /** Поліна у вогні: обгорілі, зі жаром. */
  fireLogs(m, { w = .5 }) { m.use(S.ember); for (const [x, y, z, r, a, t] of [[-.10, .05, .02, .045, 1.35, 0], [.11, .048, -.03, .042, 1.75, .05], [.0, .12, 0, .040, 1.0, .12]]) m.at(x * w * 2, y, z, { ry: a, rx: t }, () => { const k = m.m; log(m, r, w * .72, 0, x * 9); void k; }); for (let i = 0; i < 26; i++) { m.use(S.ember); m.ball((m.rand() - .5) * w * .9, .008 + m.rand() * .012, (m.rand() - .5) * .16, .010 + m.rand() * .012, { m: 5, n: 7 }); } },
  /** Дрова: стос у сталевій рамі w × h. */
  woodpile(m, { w = .5, h = .7, d = .32, frame = 1 }) {
    if (frame) { m.use(S.black); m.tube([[-w / 2, .012, 0], [w / 2, .012, 0], [w / 2, h, 0], [-w / 2, h, 0]], .01, { closed: 1, raw: 1, k: 1 }); for (const s of [-1, 1]) for (const z of [-d * .34, d * .34]) { m.box(s * w / 2, h / 2, z, .012, h, .022, { r: .002 }); m.box(0, s > 0 ? h : .012, z, w, .012, .022, { r: .002 }); } }
    let y = .03, row = 0; while (y < h - .08) { let x = -w / 2 + .02; const hh = .086 + .016 * m.rand(); while (x < w / 2 - .05) { const r = .046 + .022 * m.rand(), kd = m.rand() < .25 ? 0 : m.rand() < .5 ? 1 : 2, ww = kd === 2 ? r * 1.5 : r * 1.9; if (x + ww > w / 2) break; const fl = kd && (row + round(x * 20)) % 2; m.at(x + ww / 2, y + (kd ? (fl ? .072 : .006) : r * .96), (m.rand() - .5) * .025, { rz: (fl ? PI : 0) + (m.rand() - .5) * .25 }, () => log(m, r * (kd === 2 ? 1.32 : 1), d * (.93 + .1 * m.rand()), kd, m.rand() * 9)); x += ww + .003; } y += hh; row++; }
  },
  /** Книжка: товщина 1, висота 1, глибина 1, корінцем до +Z. Розмір і номер корінця задає екземпляр. */
  book(m) {
    const t = artUV(RECT.spine(0), 2), c = .055; m.use(S.cover);
    m.surf((u, v) => { const a = (u - .5) * 2; return [a * .5, 1 - v, .5 + .035 * (1 - a * a)]; }, 6, 1, { uv: (u, v) => t(u, v), lu: 2 });
    for (const s of [-1, 1]) { m.surf((u, v) => [s * .5, 1 - v, mix(.5, -.5, s > 0 ? u : 1 - u)], 1, 1, { exact: 1, uv: () => t(.10, .30) }); m.surf((u, v) => [s * (.5 - c), 1 - v, mix(-.5, .5, s > 0 ? u : 1 - u)], 1, 1, { exact: 1, uv: () => t(.10, .30) }); for (const [y, n] of [[1, 1], [0, -1]]) m.surf((u, v) => [s * (.5 - v * c), y, (u - .5) * (s * n > 0 ? 1 : -1)], 1, 1, { exact: 1, uv: () => t(.10, .30) }); m.surf((u, v) => [s * .5 - s * c * v, u * (s > 0 ? 1 : 1), -.5], 1, 1, { exact: 1, uv: () => t(.10, .30), flip: s < 0 }); }
    m.use(S.paper); const k = .5 - c; m.surf((u, v) => [mix(-k, k, u), .965, mix(.47, -.47, v)], 1, 1, { exact: 1, flip: 1, uv: (u, v) => [v * .15, u * .035] }); m.surf((u, v) => [mix(-k, k, u), v * .965, -.47], 1, 1, { exact: 1, flip: 0, uv: (u, v) => [v * .22, u * .035] }); m.surf((u, v) => [mix(-k, k, u), .02, mix(-.47, .47, v)], 1, 1, { exact: 1, flip: 1, uv: (u, v) => [v * .15, u * .035] });
  },
  /** Стосик книжок лежма з обкладинкою зверху. */
  bookStack(m, { n = 3, i = 0 }) {
    let y = 0; for (let k = 0; k < n; k++) { const t = .022 + .014 * m.rand(), w = .26 - k * .022, d = .19 - k * .014, a = (m.rand() - .5) * .5, id = (i + k * 5) % 32, uv = artUV(RECT.spine(id), 2), last = k === n - 1, cv = (i + k) % 6; m.at(0, y, 0, { ry: a }, () => { m.use(S.cover); for (const yy of [.0015, t - .0015]) m.box(0, yy, 0, w, .003, d, { r: .001, flat: uv(.10, .3) }); m.use(S.paper); m.box(.002, t / 2, -.002, w - .010, t - .006, d - .010, { r: .001, grain: 0 }); m.use(S.cover); m.surf((u, v) => [mix(w / 2, -w / 2, v), mix(t, 0, u), d / 2 + .004 * sin(PI * u)], 4, 1, { uv: (u, v) => uv(u, v) }); if (last) m.at(0, t + .0007, 0, { rx: LAY, rz: PI / 2 }, () => pic(m, RECT.cover(cv), 0, 0, 0, d, w)); }); y += t + .0005; }
  },
  /** Розгорнута книжка чи журнал. */
  openBook(m, { i = 2 }) { m.use(S.paper); for (const s of [-1, 1]) { m.surf((u, v) => { const x = u * .165; return [s * x, .006 + .020 * sin(PI * pow(u, .55)) * (1 - u * .55), (v - .5) * .24]; }, 9, 1, { flip: s < 0, uv: (u, v) => [u * .1 + 9, v * .001 + 9] }); m.box(s * .083, .003, 0, .166, .006, .24, { r: .001 }); } m.use(S.art); m.at(.083, .0235, -.02, { rx: LAY }, () => pic(m, RECT.print((i + 3) % 6), 0, .02, 0, .10, .13)); },

  // ---------------------------------------------------------------- декор
  /** Ваза з гілками: v = 0 евкаліпт, 1 сухоцвіт. */
  branches(m, { v = 0, h = .62, mat = 'clayW' }) {
    m.use(S[mat]); m.lathe(vessel(curve([[.045, 0], [.078, .03], [.092, .09], [.080, .15], [.046, .195], [.034, .215], [.038, .235]], 5), .005), { crease: 45 });
    const n = v ? 11 : 7; for (let i = 0; i < n; i++) { const a = i * 2.4 + v, t = .16 + .30 * m.rand(), H = h * (.72 + .36 * m.rand()), P = [[cos(a) * .012, .10, sin(a) * .012], [cos(a) * .024, .23, sin(a) * .024], [cos(a) * t * .5, .23 + H * .5, sin(a) * t * .5], [cos(a + .2) * t, .23 + H, sin(a + .2) * t]], C = spline(P, 8);
      m.use(S.stem, v ? [1.4, 1.2, .9] : [1, 1, .9]); m.tube(C, (k) => .0028 * (1 - .6 * k), { raw: 1, n: 5 });
      if (!v) { const N = 15; for (let k = 3; k < N; k++) { const f = k / N, q = C[min(C.length - 1, round((.35 + .65 * f) * (C.length - 1)))]; for (const s of [-1, 1]) { m.use(S.leafO, [.92 + .16 * m.rand(), .96 + .1 * m.rand(), .95]); m.at(q[0], q[1], q[2], { ry: -a + PI / 2 + s * 1.25 + k * .9, rx: -.35 - .4 * m.rand() }, () => m.at(0, 0, .004, () => leaf(m, .046 * (1.15 - .45 * f), .040 * (1.1 - .4 * f), { nu: 3, nv: 7, bend: .3, form: (x) => sqrt(max(0, 1 - pow(2 * x - 1, 2))), wave: 0, fold: .12 }))); } } } else { const q = C[C.length - 1]; m.use(S.boucle, [.93, .84, .68]); for (let k = 0; k < 9; k++) { const f = k / 9, c = C[round((.62 + .38 * f) * (C.length - 1))]; for (let e = 0; e < 4; e++) { if (m.q < .3 && (e + k) % 2) continue; const b = e * 1.57 + k * .8; m.tube([c, [c[0] + cos(b) * .010, c[1] + .012, c[2] + sin(b) * .010], [c[0] + cos(b) * .018 * (1.2 - f), c[1] + .034, c[2] + sin(b) * .018 * (1.2 - f)]], (x) => .0042 * (1 - .65 * x), { n: 5, k: 2, cap: m.q < .3 ? 'flat' : 'round' }); } } void q; } }
  },
  vase(m, { v = 0, mat = 'clay', s = 1 }) { m.use(S[mat]); const p = [[[.05, 0], [.075, .03], [.085, .10], [.07, .17], [.035, .22], [.026, .27], [.032, .30]], [[.055, 0], [.10, .05], [.105, .10], [.075, .145], [.03, .16], [.034, .172]], [[.04, 0], [.044, .08], [.060, .20], [.052, .27], [.044, .29]], [[.06, 0], [.10, .03], [.13, .075], [.135, .09]]][v]; m.lathe(vessel(curve(p, 6), .005).map(([r, y]) => [r * s, y * s]), { crease: 45 }); },
  /** Миска з лимонами та яблуками. */
  fruit(m) { m.use(S.clayW); m.lathe(vessel(curve([[.055, 0], [.06, .012], [.11, .035], [.155, .075], [.165, .095]], 6), .006), { crease: 45 }); const F = [[0, .045, 0], [.075, .062, .02], [-.07, .062, .035], [.02, .062, -.078], [-.02, .064, .085], [.0, .115, .012], [-.075, .068, -.045], [.055, .112, -.035]]; F.forEach(([x, y, z], i) => { const lemon = i % 3 !== 1; m.use(S.fruit, lemon ? [.96, .78, .20] : [.70 + .1 * m.rand(), .20, .13]); m.at(x, y, z, { ry: i * 2.1, rz: i * 1.3 }, () => { const P = [], n = m.seg(12, 5); for (let k = 0; k <= n; k++) { const a = (k / n - .5) * PI, c = cos(a), s = sin(a); P.push(lemon ? [.032 * pow(c, .9), .038 * s + sign(s) * .009 * pow(abs(s), 14)] : [.037 * pow(c, .72) * (1 + .03 * s), .034 * s - .012 * pow(abs(s), 9) * sign(s)]); } P[0][0] = P[n][0] = 0; m.lathe(P, { crease: 90, n: 22 }); if (!lemon) { m.use(S.stem); m.tube([[0, .020, 0], [.004, .040, 0]], .0013, { n: 5, k: 1 }); } }); }); },
  bowl(m, { r = .12, h = .07, mat = 'clayK' }) { m.use(S[mat]); m.lathe(vessel(curve([[r * .4, 0], [r * .46, .008], [r * .8, h * .45], [r, h]], 6), .005), { crease: 45 }); },
  tray(m, { w = .42, d = .26 }) { m.use(S.walnut); m.plate(rrect(w, d, .05), 0, .010, { r: .003, sub: .05 }); const o = rrect(w - .008, d - .008, .048, 6).map(([x, z]) => [x, .016, z]); m.tube(o, [.013, .004], { raw: 1, closed: 1, up: [0, 1, 0], p: 4, n: 8 }); },
  /** Свічки у латунних свічниках. */
  candles(m, { n = 3 }) { for (let i = 0; i < n; i++) { const x = (i - (n - 1) / 2) * .085, z = (i % 2) * .05 - .02, h = [.17, .10, .24][i % 3]; m.use(S.brass); m.at(x, 0, z, () => m.lathe([[0, 0], [.034, 0], [.036, .003], [.034, .007], [.010, .012], [.0055, .02], [.0055, h - .03], [.012, h - .024], [.0135, h], [.0115, h], [.0110, h - .012], [0, h - .012]], { crease: 40 })); m.use(S.wax); m.cyl(x, h - .012, z, .0105, .20 - i * .022, { r1: .0092, b: .002 }); m.use(S.black); m.tube([[x, h + .186 - i * .022, z], [x + .001, h + .20 - i * .022, z]], .0009, { n: 4, k: 1 }); } },
  /** Свічка-стовпчик у склянці. */
  jar(m) { m.use(S.clayK); m.lathe(vessel([[.036, 0], [.040, .004], [.040, .085], [.038, .088]], .004), { crease: 40 }); m.use(S.wax); m.disc(0, .068, 0, .036); m.use(S.black); m.tube([[0, .066, 0], [.002, .080, 0]], .001, { n: 4, k: 1 }); },
  /** Картина в рамі: w × h, номер p. Висить на стіні, спиною до −Z. */
  frame(m, { w = .6, h = .8, p = 0, mat = 'oak', kid = 0, map = 0 }) {
    const f = .018, t = .028, mt = p < 0 ? 0 : min(w, h) * .10; m.use(S[mat]); for (const s of [-1, 1]) { m.box(0, s * (h / 2 - f / 2), t / 2, w, f, t, { r: .0015, grain: 0 }); m.box(s * (w / 2 - f / 2), 0, t / 2, f, h - 2 * f, t, { r: .0015, grain: 1 }); }
    m.use(S.plaster, [1.02, 1.02, 1.0]); m.surf((u, v) => [(u - .5) * (w - 2 * f), (.5 - v) * (h - 2 * f), .012], 1, 1, { exact: 1 }); m.use(S.artG); const r = map ? RECT.map : kid ? RECT.kid : RECT.print(p), W = w - 2 * f - 2 * mt, H = h - 2 * f - 2 * mt; pic(m, r, 0, 0, .0132, W, H, 3);
  },
  clock(m) { m.use(S.black); m.at(0, 0, 0, { rx: PI / 2 }, () => m.lathe([[0, 0], [.155, 0], [.16, .004], [.16, .036], [.150, .040], [.148, .034], [0, .034]], { crease: 40 })); m.use(S.artG); m.at(0, 0, .035, () => { const t = artUV(RECT.clock, 2); m.surf((u, v) => { const a = u * 2 * PI; return [cos(a) * v * .148, sin(a) * v * .148, 0]; }, 48, 1, { flip: 0, uv: (u, v) => { const a = u * 2 * PI; return t(.5 + cos(a) * v * .5, .5 - sin(a) * v * .5); } }); }); },
  /** Штора: розтягується по висоті h, ширина w, складки донизу ширші. */
  curtain(m, { w = .7, h = 2.5, seed = 1 }) {
    m.use(S.curtain); const n = max(3, round(w / .105)); m.surf((u, v) => { const y = h * (1 - v), k = .55 + .45 * smooth(0, .5, v), a = u * n * 2 * PI + .7 * noise(u * 5, seed, v * 1.3) * smooth(.05, .7, v), x = (u - .5) * w * (1 + .05 * smooth(.3, 1, v)) + sin(a * 2) * .010 * k, z = cos(a) * (.034 + .012 * noise(u * 6, seed)) * k + .012 * noise(u * 3, v * 2.5, seed); return [x, y + (v > .999 ? .002 * noise(u * 30, seed) : 0), z]; }, n * 14, 16, { lu: n * 4, uv: (u, v) => [u * w * 1.9, v * h] });
    m.use(S.black); m.tube([[-w / 2 - .02, h + .012, 0], [w / 2 + .02, h + .012, 0]], .008, { k: 1 });
  },
  /** Плоский карниз на стелі чи над склом. */
  rail(m, { w = 2 }) { m.use(S.black); m.tube([[-w / 2, 0, 0], [w / 2, 0, 0]], .010, { k: 1 }); for (const s of [-1, 1]) m.cyl(s * w / 2 - (s > 0 ? .0 : .03), -.012, 0, .001, .001); },

  // ================================================================ їдальня
  table(m, { l = 2.2, w = .95 }) {
    m.use(S.oak); m.plate(rrect(l, w, .06, 7), .712, .034, { r: .005, r0: .015, sub: .06 }); for (const s of [-1, 1]) { m.box(0, .672, s * (w / 2 - .115), l - .30, .080, .022, { r: .003 }); m.box(s * (l / 2 - .135), .672, 0, .022, .080, w - .22, { r: .003, grain: 2 }); }
    for (const x of [-1, 1]) for (const z of [-1, 1]) leg(m, x * (l / 2 - .070), z * (w / 2 - .060), x * (l / 2 - .125), z * (w / 2 - .108), .714, .0175, .031, { n: 20 });
  },
  /** Стілець: гнута спинка, плетене сидіння з мотузки. */
  chair(m, { wood = 'oak' }) {
    const h = .452; m.use(S[wood]);
    for (const s of [-1, 1]) { m.tube([[s * .228, 0, .222], [s * .216, .22, .206], [s * .206, h - .012, .196]], (t) => .0118 + .0068 * smooth(0, .8, t), { cap: 'flat' }); m.tube([[s * .214, 0, -.262], [s * .200, .20, -.222], [s * .194, h - .02, -.200], [s * .206, .60, -.226], [s * .226, .735, -.268]], (t) => .0115 + .0072 * sin(PI * clamp(t * 1.05)), { cap: 'round' }); m.tube([[s * .206, h - .022, .196], [s * .194, h - .026, -.200]], [.014, .0095], { k: 1, up: [0, 1, 0], p: 3 }); m.tube([[s * .218, .235, .206], [s * .201, .225, -.222]], .0078, { k: 1 }); }
    m.tube([[-.206, h - .022, .196], [.206, h - .022, .196]], [.014, .0095], { k: 1, up: [0, 1, 0], p: 3 }); m.tube([[-.194, h - .026, -.200], [.194, h - .026, -.200]], [.014, .0095], { k: 1, up: [0, 1, 0], p: 3 }); m.tube([[-.21, .235, -.01], [.21, .235, -.01]], .0072, { k: 1 });
    // спинка: дошка, зігнута по дузі
    const arc = (y, R, a, r, dz) => m.tube(Array.from({ length: 19 }, (_, i) => { const t = (i / 18 * 2 - 1) * a; return [sin(t) * R, y + .012 * cos(t * 1.6), dz - cos(t) * R + R]; }), r, { raw: 1, up: [0, 1, .12], p: 3, n: 16 }); m.at(0, 0, 0, () => { arc(.715, .36, .74, (t) => [.050 * (1 - .38 * pow(abs(2 * t - 1), 3)), .0095], -.356); arc(.585, .34, .66, (t) => [.017, .0078], -.292); });
    // сидіння: чотири клини з мотузки, що сходяться до середини
    m.use(S.rope); const fw = .222, bw = .208, zf = .212, zb = -.214, C = [0, h - .012, -.002], E = [[[-fw, zf], [fw, zf]], [[fw, zf], [bw, zb]], [[bw, zb], [-bw, zb]], [[-bw, zb], [-fw, zf]]];
    for (const [a, b] of E) { const L = hypot(b[0] - a[0], b[1] - a[1]); m.surf((u, v) => { const x = mix(a[0], b[0], u), z = mix(a[1], b[1], u), k = pow(v, .9); return [mix(x, C[0], v), h + .004 - .016 * sin(k * PI / 2) + .004 * sin(u * PI) * (1 - v), mix(z, C[2], v)]; }, 6, 6, { flip: 1, uv: (u, v) => [(u - .5) * L * (1 - v) + 3, v * .22] }); m.tube([[a[0], h - .010, a[1]], [b[0], h - .010, b[1]]], .0148, { k: 1, uv: (u, v) => [u * .09, v * L], n: 12 }); }
  },
  /** Барний стілець: сталеві ноги, дубове сідло. */
  stool(m) {
    const h = .655; m.use(S.black); for (const x of [-1, 1]) for (const z of [-1, 1]) m.tube([[x * .205, .004, z * .185], [x * .135, h - .012, z * .120]], .0088, { k: 1 }); const f = .60; m.tube(rrect(2 * mix(.205, .135, .40), 2 * mix(.185, .120, .40), .03, 4).map(([x, z]) => [x, h * .40, z]), .0072, { raw: 1, closed: 1 }); m.tube(rrect(.275, .245, .03, 4).map(([x, z]) => [x, h - .010, z]), .0085, { raw: 1, closed: 1 }); void f; m.use(S.rubber); for (const x of [-1, 1]) for (const z of [-1, 1]) m.cyl(x * .206, 0, z * .186, .012, .014);
    m.use(S.oak); m.cushion(0, h + .016, 0, .40, .038, .36, { r: .017, crown: -.013, under: 0, side: .006, wr: 0, cell: .03 }); m.use(S.black); for (const s of [-1, 1]) m.tube([[s * .165, h, -.125], [s * .172, h + .09, -.168], [s * .160, h + .17, -.185]], .007); m.use(S.oak); m.tube(Array.from({ length: 15 }, (_, i) => { const t = (i / 14 * 2 - 1) * .62; return [sin(t) * .32, h + .172, .118 - cos(t) * .32]; }), [.034, .0085], { raw: 1, up: [0, 1, .1], p: 3, n: 16 });
  },
  /** Сервірування: тарілки, прибори, серветка, келих. */
  setting(m) {
    m.use(S.clayW); const plate = (r, y) => m.at(0, y, 0, () => m.lathe([[0, .003], [r * .55, .002], [r * .60, .0], [r * .64, .001], [r * .72, .006], [r, .0165], [r + .001, .0185], [r - .002, .0195], [r * .72, .0095], [r * .66, .0065], [0, .006]], { crease: 60, n: 48 })); plate(.138, 0); m.use(S.clayK); m.at(0, .006, 0, () => plate(.100, .004));
    m.use(S.cotton, [.86, .80, .70]); m.at(-.004, .0165, .0, { ry: .12 }, () => { for (let i = 0; i < 3; i++) m.surf((u, v) => [(u - .5) * .085, .004 + i * .0035 + .0025 * noise(u * 5, v * 8, i), (v - .5) * .165], 5, 9); });
    m.use(S.steel); const F = (x, parts) => m.at(x, .0, .0, () => parts()); F(-.175, () => { m.tube([[0, .003, .095], [0, .004, .03], [0, .006, -.03]], (t) => [.0035 - .001 * t, .0012], { up: [1, 0, 0] }); m.tube([[0, .006, -.03], [0, .004, -.048]], [.0095, .0012], { up: [1, 0, 0] }); for (const k of [-1.5, -.5, .5, 1.5]) m.tube([[k * .0052, .004, -.046], [k * .0050, .005, -.092]], .0013, { n: 5, k: 1 }); }); F(.172, () => { m.tube([[0, .003, .095], [0, .004, .01]], [.0038, .002], { up: [1, 0, 0] }); m.tube([[0, .004, .01], [.001, .003, -.05], [.002, .003, -.098]], (t) => [.0088 * (1 - .55 * pow(t, 3)), .0009], { up: [1, 0, 0] }); }); F(.198, () => { m.tube([[0, .003, .09], [0, .004, -.02]], (t) => [.0032, .0013], { up: [1, 0, 0] }); m.at(0, .005, -.045, () => m.lathe([[0, .0], [.012, .001], [.0145, .004]], { sz: 1.55, flip: 1, n: 20 })); });
    m.glass = 1; m.use(S.chrome); m.at(.125, 0, -.155, () => m.lathe([[0, .001], [.034, .001], [.035, .003], [.010, .007], [.0036, .014], [.0033, .085], [.010, .094], [.030, .118], [.040, .150], [.037, .192], [.0355, .205], [.0345, .205], [.0385, .150], [.028, .119], [.008, .097], [0, .095]], { crease: 60, n: 32 })); m.glass = 0;
  },
  glass(m) { m.glass = 1; m.use(S.chrome); m.lathe([[0, .001], [.032, .001], [.034, .004], [.037, .10], [.0355, .10], [.0325, .012], [0, .011]], { crease: 50, n: 30 }); m.glass = 0; },
  carafe(m) { m.glass = 1; m.use(S.chrome); m.lathe(curve([[.052, 0], [.060, .03], [.058, .10], [.030, .18], [.026, .22], [.034, .26]], 6), { n: 36 }); m.glass = 0; },
  /** Підвісний світильник: k = dome металевий купол, globe опалова куля, paper паперовий. Низ на y = 0. */
  pendant(m, { k = 'dome', r = .2 }) {
    if (k === 'dome') { const p = curve([[r, 0], [r * .97, r * .20], [r * .80, r * .52], [r * .45, r * .78], [r * .16, r * .88]], 7); m.use(S.black); m.lathe(p); m.use(S.plaster, [1.06, 1.0, .9]); m.lathe(p.map(([x, y]) => [x - .003, y - .001]), { flip: 1 }); m.use(S.brass); m.tube(oval(r, r, 48).map(([x, z]) => [x, 0, z]), .0026, { raw: 1, closed: 1, n: 6 }); m.lathe([[r * .17, r * .87], [r * .17, r * .98], [r * .10, r * 1.05], [.007, r * 1.12], [0, r * 1.12]], { crease: 30 }); m.use(S.opal); m.ball(0, r * .42, 0, r * .30); }
    else if (k === 'globe') { m.use(S.opal); m.ball(0, r, 0, r, { m: 22, n: 44 }); m.use(S.brass); m.lathe([[r * .30, r * 1.955], [r * .31, r * 1.96], [r * .31, r * 2.10], [r * .22, r * 2.16], [.006, r * 2.22], [0, r * 2.22]], { crease: 30 }); }
    else { m.use(S.shade); const n = 22; m.surf((u, v) => { const a = u * 2 * PI, y = v * r * 1.02, q = sin(PI * (.16 + v * .70)), R = r * q * (1 + .035 * abs(cos(a * n / 2))) + .002; return [cos(a) * R, y, sin(a) * R]; }, n * 6, 14, { wu: 1, lu: 44, uv: (u, v) => [u, v] }); m.use(S.brass); m.cyl(0, r * 1.0, 0, .03, .02); m.use(S.opal); m.ball(0, r * .5, 0, r * .16); }
  },
  /** Шнур одиничної довжини й розетка на стелі. */
  cord(m) { m.use(S.black); m.tube([[0, 0, 0], [0, 1, 0]], .0028, { n: 6, k: 1, cap: 'flat' }); },
  canopy(m) { m.use(S.black); m.lathe([[0, -.022], [.045, -.022], [.05, -.018], [.05, 0]], { crease: 40 }); },

  // ================================================================ кухня
  /** Нижня тумба .6 м: k = d3 три шухляди, door дверцята, dish під мийку. */
  kBase(m, { k = 'd3', mat = 'lacquer' }) {
    const w = .6, f = .588; m.use(S.black); m.box(0, .05, .27, w, .10, .50, { r: .001 }); m.box(0, .485, .285, w, .77, .565, { r: .001 }); m.box(0, .855, .565, w, .03, .02, { r: .001 });
    m.use(S[mat]); const F = (y0, y1) => m.box(0, (y0 + y1) / 2, f, w - .004, y1 - y0 - .004, .020, { r: .0016, grain: 1 }); if (k === 'd3') { F(.10, .385); F(.385, .67); F(.67, .838); } else F(.10, .838);
  },
  /** Висока шафа: oven духовка й мікрохвильовка, fridge вбудований холодильник. */
  kTall(m, { k = 'oven', h = 2.35, mat = 'lacquer' }) {
    const w = .6, f = .600; m.use(S.black); m.box(0, .05, .28, w, .10, .52, { r: .001 }); m.box(0, .10 + (h - .10) / 2, .29, w, h - .10, .585, { r: .001 }); m.use(S[mat]); const F = (y0, y1, x = 0, ww = w) => m.box(x, (y0 + y1) / 2, f, ww - .004, y1 - y0 - .004, .020, { r: .0016, grain: 1 });
    if (k === 'fridge') { F(.10, .92); F(.92, h); m.use(S.brass); for (const [y0, y1] of [[.62, .88], [.96, 1.40]]) { m.tube([[.255, y0, f + .040], [.255, y1, f + .040]], .006, { k: 1 }); for (const y of [y0 + .03, y1 - .03]) m.tube([[.255, y, f + .008], [.255, y, f + .040]], .0045, { k: 1 }); } return; }
    F(.10, .50); F(1.48, h); const box = (y0, y1, disp) => { m.use(S.steel); m.box(0, (y0 + y1) / 2, f - .002, w - .004, y1 - y0 - .004, .016, { r: .002, grain: 0 }); m.use(S.glassK); m.box(0, (y0 + y1) / 2, f + .006, w - .016, y1 - y0 - .016, .010, { r: .002 }); m.use(S.screen); pic(m, RECT.oven, 0, y1 - .040, f + .0118, .20, .050); m.use(S.steel); const hy = y1 - .095; m.tube([[-.235, hy, f + .048], [.235, hy, f + .048]], .0078, { k: 1 }); for (const x of [-.20, .20]) m.tube([[x, hy, f + .010], [x, hy, f + .048]], .006, { k: 1 }); if (disp) { m.use(S.glow, [1, .62, .30]); m.box(0, (y0 + y1) / 2 - .05, f + .0105, .34, .004, .001, { r: .0004 }); } }; box(.50, 1.09, 0); box(1.09, 1.48, 0);
    m.use(S.cotton, [.72, .76, .74]); m.at(-.09, 0, f + .049, () => drape(m, [[.72, -.012], [.86, -.012], [.985, -.012], [1.004, 0], [.985, .012], [.84, .013], [.70, .014]], .17, { nu: 14, seed: 6, hang: () => .35 }));
  },
  /** Навісна шафа w × .75, дубовий фасад, підсвітка знизу. */
  kWall(m, { w = .6, h = .75, mat = 'oak' }) { m.use(S.black); m.box(0, h / 2, .17, w, h - .004, .335, { r: .001 }); m.use(S[mat]); m.box(0, h / 2 - .008, .350, w - .004, h + .012, .020, { r: .0016, grain: 0 }); m.use(S.black); m.box(0, -.004, .20, w, .008, .03, { r: .001 }); m.use(S.glow); m.box(0, -.0085, .20, w - .02, .003, .016, { r: .0008 }); },
  /** Стільниця w з вирізом під мийку, центр вирізу в sx (або без нього). */
  kTop(m, { w = 3, sx = null, d = .625, mat = 'marble', h = .030, hob = null }) {
    m.use(S[mat]); const y1 = .87 + h, y0 = .87, r = .004, pts = [[y1, .02], [y1, d - r], [y1 - r * .3, d - r * .3], [y1 - r, d], [y0 + .002, d], [y0, d - .002], [y0, d - .06]], ux = m.rand() * 2;
    // верх: сітка навколо отвору, передня крайка одним профілем
    const T = (x0, x1, z0, z1) => m.surf((u, v) => [mix(x0, x1, u), y1, mix(z0, z1, v)], max(1, round((x1 - x0) / .07)), max(1, round((z1 - z0) / .07)), { uv: (u, v) => [mix(x0, x1, u) + ux, mix(z0, z1, v)] }), X = w / 2, bw = .50, bz0 = .115, bz1 = .515;
    if (sx === null) T(-X, X, 0, d - r); else { const a = sx - bw / 2, b = sx + bw / 2; T(-X, a, 0, d - r); T(b, X, 0, d - r); T(a, b, 0, bz0); T(a, b, bz1, d - r); }
    m.surf((u, v) => { const k = round(v * (pts.length - 2)) + 1, p = pts[k]; return [mix(-X, X, u), p[0], p[1]]; }, 1, pts.length - 2, { exact: 1, uv: (u, v) => [mix(-X, X, u) + ux, d + v * .05] }); for (const s of [-1, 1]) m.surf((u, v) => [s * X, mix(y0, y1, v), mix(0, d - .002, s > 0 ? 1 - u : u)], 1, 1, { exact: 1, uv: (u, v) => [u * d + ux, v * h], flip: 1 });
    if (sx !== null) { m.use(S.steel); const D = .19, O = (k, y) => rrect(bw - k * 2, bz1 - bz0 - k * 2, max(.012, .055 - k), 5).map(([x, z]) => [sx + x, y, (bz0 + bz1) / 2 + z]), R = [[-.002, y1 - .001], [.001, y0 - .003], [.004, y0 - D * .5], [.012, y0 - D + .02], [.030, y0 - D + .004], [.10, y0 - D], [.17, y0 - D - .003]].map(([k, y]) => O(k, y)); m.surf((u, v) => { const a = R[round(v * (R.length - 1))]; return a[round(u * a.length) % a.length]; }, R[0].length, R.length - 1, { exact: 1, wu: 1, uv: (u, v) => [u * 1.6, v * .3], flip: 0 }); m.at(sx, y0 - D - .004, (bz0 + bz1) / 2, () => { m.disc(0, 0, 0, .06); m.use(S.chrome); m.lathe([[0, .004], [.022, .003], [.040, .001], [.045, 0]], { flip: 1 }); }); }
    if (hob !== null) { m.use(S.steel); m.box(hob, y1 + .002, .305, .59, .004, .52, { r: .0015 }); m.use(S.artG); m.at(hob, y1 + .0045, .305, { rx: LAY }, () => pic(m, RECT.hob, 0, 0, 0, .584, .514, 2)); }
  },
  /** Острів: дубові рейки зсередини вітальні, шухляди з боку кухні, кам'яна стільниця. */
  island(m, { w = 2.6, d = .98 }) {
    const X = w / 2, bz = d - .30, h = .87; m.use(S.black); m.box(0, .045, -d / 2 + .06 + (bz - .10) / 2, w - .10, .09, bz - .12, { r: .001 }); m.box(0, .484, -d / 2 + bz / 2 + .012, w - .012, .783, bz - .045, { r: .001 });
    m.use(S.oak); const z1 = -d / 2 + bz, n = round(w / .036); m.box(0, .48, z1 - .012, w - .004, .775, .012, { r: .001, grain: 1 }); for (let i = 0; i < n; i++) m.box(mix(-X + .016, X - .016, i / (n - 1)), .484, z1 + .004, .021, .783, .022, { r: .0045, grain: 1 }); for (const s of [-1, 1]) m.box(s * (X - .009), .48, -d / 2 + bz / 2, .020, .775, bz, { r: .002, grain: 1 });
    m.use(S.lacquer); const k = round((w - .04) / .62), cw = (w - .04) / k; for (let i = 0; i < k; i++) { const x = -X + .02 + (i + .5) * cw; for (const [a, b] of i === 1 ? [[.09, .84]] : [[.09, .375], [.375, .66], [.66, .84]]) m.box(x, (a + b) / 2, -d / 2 + .008, cw - .004, b - a - .004, .020, { r: .0016, grain: 1 }); }
    m.use(S.marble); m.plate(rrect(w + .02, d, .012, 3), h, .034, { r0: .0008, r1: .004, sub: .06 }); m.use(S.black); m.box(0, h - .006, .10, w - .3, .010, .05, { r: .002 });
  },
  /** Змішувач: висока дуга. */
  tap(m, { mat = 'black', h = .34 }) { m.use(S[mat]); m.cyl(0, 0, 0, .026, .006); m.cyl(0, .006, 0, .021, .07, { r1: .018 }); m.tube([[0, .07, 0], [0, h * .62, 0], [0, h * .90, .025], [0, h, .10], [0, h * .92, .175], [0, h * .74, .195]], .0105); m.cyl(0, h * .69, .1955, .0125, .03); m.tube([[.018, .045, 0], [.040, .05, 0], [.075, .066, .004]], (t) => .0062 - .0012 * t); },
  kettle(m) { m.use(S.black); m.lathe(curve([[.080, 0], [.092, .012], [.090, .06], [.070, .14], [.048, .185]], 6)); m.lathe([[.092, 0], [0, 0]]); m.use(S.steel); m.lathe([[.050, .183], [.050, .190], [.030, .197], [0, .199]], { crease: 30 }); m.use(S.walnut); m.ball(0, .212, 0, .013); m.use(S.black); m.tube([[.074, .055, 0], [.105, .085, 0], [.115, .15, 0], [.150, .195, 0], [.172, .198, 0]], (t) => .0095 - .0045 * t); m.use(S.walnut); m.tube([[-.054, .175, 0], [-.105, .180, 0], [-.128, .130, 0], [-.118, .070, 0]], [.0105, .0075], { up: [0, 0, 1] }); m.use(S.steel); m.cyl(0, -.0, 0, .098, .010); },
  /** Кавоварка. */
  coffeeMachine(m) { m.use(S.steel); m.box(0, .165, -.01, .20, .33, .26, { r: .014, n: 3 }); m.use(S.black); m.box(0, .15, .100, .176, .20, .04, { r: .006 }); m.use(S.steel); m.box(0, .285, .11, .196, .075, .09, { r: .012 }); m.box(0, .022, .150, .19, .030, .16, { r: .005 }); m.use(S.black); m.at(0, .235, .160, () => { m.cyl(0, -.022, 0, .031, .030); m.tube([[0, -.008, .02], [0, -.006, .11]], [.010, .008], { up: [1, 0, 0] }); m.tube([[-.012, -.02, 0], [-.012, -.04, 0]], .005, { k: 1 }); m.tube([[.012, -.02, 0], [.012, -.04, 0]], .005, { k: 1 }); }); m.use(S.steel); m.tube([[.075, .26, .13], [.090, .20, .16], [.092, .11, .165]], .0042); for (const x of [-.055, 0, .055]) m.at(x, .292, .155, { rx: PI / 2 }, () => m.cyl(0, 0, 0, .013, .012)); m.use(S.clayW); m.at(0, .038, .168, () => { m.lathe(vessel([[.018, 0], [.025, .008], [.030, .042]], .003)); m.tube([[.028, .034, 0], [.043, .032, 0], [.040, .014, 0], [.024, .012, 0]], .003, { n: 7 }); }); },
  /** Дошки, притулені до стіни. */
  boards(m) { const B = [[.30, .40, .018, S.walnut, 0], [.23, .33, .016, S.ash, .06], [.17, .26, .014, S.oak, -.05]]; let z = 0; B.forEach(([w, h, t, mt, x], i) => { m.use(mt); m.at(x, .0, z + .06 + i * .012, { rx: PI / 2 - .13 - i * .01 }, () => { m.at(0, 0, -h / 2 - .003, () => { m.plate(rrect(w, h, i === 1 ? w / 2.2 : .035, 7), -t / 2, t, { r: .004, grain: 1 }); }); }); z += t + .004; }); },
  knives(m) { m.use(S.walnut); m.at(0, 0, 0, { rx: -.22 }, () => { m.box(0, .115, .03, .10, .22, .085, { r: .006, grain: 1 }); m.use(S.black); for (let i = 0; i < 5; i++) { const x = -.032 + (i % 3) * .032, z = .012 + floor(i / 3) * .032; m.box(x, .265 - i * .006, z, .013, .095, .021, { r: .004 }); m.use(S.steel); m.box(x, .222, z, .012, .008, .020, { r: .001 }); m.use(S.black); } }); },
  utensils(m) { m.use(S.clay); m.lathe(vessel(curve([[.050, 0], [.056, .01], [.054, .10], [.058, .15]], 5), .005), { crease: 45 }); for (let i = 0; i < 6; i++) { const a = i * 1.05, t = .14 + .05 * m.rand(), P = [[cos(a) * .015, .02, sin(a) * .015], [cos(a) * t * .28, .16, sin(a) * t * .28], [cos(a) * t * .62, .29 + .03 * (i % 3), sin(a) * t * .62]]; m.use(i % 3 === 2 ? S.black : i % 2 ? S.walnut : S.ash); m.tube(P, .0052, { n: 7 }); const e = P[2]; m.at(e[0], e[1], e[2], { ry: -a, rz: -.35 }, () => { if (i % 2) m.lathe(curve([[0, -.012], [.014, .002], [.021, .030], [.016, .058], [0, .068]], 4), { sz: .28, crease: 90, n: 16 }); else m.box(0, .032, 0, .044, .075, .006, { r: .0028, n: 2 }); }); } },
  /** Пляшки й баночки з етикетками. */
  jars(m) { const J = [[-.12, .038, .21, 'oil'], [-.03, .042, .13, 1], [.07, .042, .16, 4], [.16, .036, .10, 2]]; J.forEach(([x, r, h, k], i) => m.at(x, 0, (i % 2) * .03, () => { if (k === 'oil') { m.use(S.bottle); m.lathe(curve([[r * .8, 0], [r, .008], [r, h * .62], [r * .55, h * .78], [r * .32, h * .88], [r * .34, h]], 5)); m.use(S.black); m.cyl(0, h - .002, 0, r * .30, .018); m.use(S.steel); m.tube([[0, h + .014, 0], [0, h + .034, .004], [0, h + .044, .018]], .0032); } else { m.use(k === 1 ? S.clayK : S.clayW); m.lathe([[0, 0], [r - .004, 0], [r, .005], [r, h - .012], [r - .006, h], [0, h]], { crease: 40 }); m.use(S.walnut); m.cyl(0, h - .001, 0, r - .002, .018, { b: .003 }); } const n = k === 'oil' ? 0 : k; m.use(S.art); const t = artUV(RECT.label(n), 2), A = .62; m.surf((u, v) => { const a = PI / 2 + (.5 - u) * 2 * A; return [cos(a) * (r + .0009), h * (k === 'oil' ? .10 : .22) + (1 - v) * r * 1.65, sin(a) * (r + .0009)]; }, 8, 1, { uv: t }); })); },
  breadBasket(m) { m.use(S.wicker); m.lathe(vessel(curve([[.10, 0], [.12, .01], [.15, .07]], 5), .008), { sx: 1.35, crease: 45, uv: (u, v) => [u * 1.1, v * .22] }); m.use(S.bread); for (const [x, z, a] of [[-.06, 0, .3], [.05, .02, -.2], [0, -.03, .1]]) m.at(x, .075, z, { ry: a, rz: PI / 2 }, () => m.lathe(curve([[0, -.12], [.034, -.095], [.044, -.03], [.044, .03], [.034, .095], [0, .12]], 4), { crease: 90, sx: .86 })); },
};

