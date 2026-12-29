// Сторінка: сценарій на гортанні, калькулятор, графік оплати, форма.
// Одна модель будинку (house.js) дає і картинку, і всі цифри на сторінці.

import { makeHouse, STAGES, ST, laidAt } from './house.js?v=1';
import { World, pickQuality, TIERS } from './world.js?v=1';
import { makeTour } from './tour.js';
import { makeClock } from './clock.js';
import { FILM, filmCam, filmBurst, filmFar } from './film.js';
import { LAYER } from './winter.js';
import { drawPaper, makePdf } from './paper.js';
import { report, stageAt } from './report.js';
import { readBrand, paintBrand, signArt, linkFor, clean, readLogo, COLORS, OWN, AMBER } from './brand.js';

const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const nf = new Intl.NumberFormat('uk-UA', { maximumFractionDigits: 1 });
const num = (v) => nf.format(v).replace(/\s/g, '\u00a0'), uah = (v) => `${num(v)}\u00a0грн`;
const plural = (v, one, few, many) => { const a = v % 100, b = v % 10; return a > 10 && a < 20 ? many : b === 1 ? one : b > 1 && b < 5 ? few : many; };
const weeksText = (v) => `${v}\u00a0${plural(v, 'тиждень', 'тижні', 'тижнів')}`;
const reduced = matchMedia('(prefers-reduced-motion: reduce)').matches;
const narrow = matchMedia('(max-width: 960px)');

const NAMES = { site: 'Ділянка', slab: 'Плита', walls: 'Стіни', roof: 'Дах', warm: 'Тепло', inside: 'Усередині', keys: 'Ключі' };
const PACK = { box: { name: 'коробка', T: ST.roof[1] }, warm: { name: 'тепла коробка', T: ST.warm[1] - .001 }, full: { name: 'під ключ', T: 1 } };
const FAC = { larch: 'фасад із модрини', graphite: 'графітова дошка', white: 'біла штукатурка' };
// у двоповерхового низ обшитий іншим матеріалом, ніж верх (BASE в upper.js)
const FAC2 = { larch: 'модрина вгорі, графітова дошка внизу', graphite: 'графітова дошка вгорі, модрина внизу', white: 'біла штукатурка вгорі, графітова дошка внизу' };
const facText = (h) => (h.floors > 1 ? FAC2 : FAC)[h.fac];
const FLOORS = { 1: 'один поверх', 2: 'два поверхи' };
const FLOOR_OF = ['дубова підлога', 'горіхова підлога', 'ясенева підлога', 'плитка на підлозі'], WALL_OF = ['білі стіни', 'вершкові стіни', 'шавлієві стіни', 'теракотові стіни', 'графітові стіни'];

// ---------------------------------------------------------------- стан і цифри
const cfg = { area: 142, floors: 1, pack: 'full', fac: 'larch' }, trim = { floor: 0, wall: 0 };
const shared = /^(\d{2,3})-([12])-(box|warm|full)-(larch|graphite|white)(?:-([0-3])([0-4]))?$/.exec(new URLSearchParams(location.search).get('dim') || '');
let house = makeHouse(cfg), world = null, canvas = $('.scene'), live = false, dirty = true;

const story = $('#start'), calc = $('#calc'), stage = $('#stage'), plan = $('#plan');
const pad = $('#view'), acts = Object.fromEntries($$('[data-act]').map((e) => [e.dataset.act, e]));

function weekRange(name) {
  const w = house.est.weeks; let a = 1;
  for (const s of STAGES) { if (s === name) return [a, a + w[s] - 1]; a += w[s]; }
  return [1, 1];
}
const rangeText = (name) => { const [a, b] = weekRange(name); return a === b ? `тиждень ${a}` : `тижні ${a}–${b}`; };

/** Скільки тижнів минуло на момент T. */
function weeksAt(T) {
  const w = house.est.weeks; let a = 0;
  for (const s of STAGES) { const [t0, t1] = ST[s], f = clamp((T - t0) / (t1 - t0)); a += w[s] * f; if (f < 1) break; }
  return a;
}
const paidAt = (T) => STAGES.reduce((sum, s) => sum + (T >= ST[s][1] - .0015 ? house.est.sum[s] : 0), 0);

function buildLine() {
  const w = house.est.weeks;
  $('#line').innerHTML = STAGES.map((s) => `<li style="--w:${w[s]}"><button type="button" data-jump="${s}"><span class="cells">${'<i></i>'.repeat(w[s])}</span>${NAMES[s]}</button></li>`).join('');
  line.cells = $$('#line i'); line.btn = $$('#line button'); line.lit = -1; line.now = '';
}
const line = { cells: [], btn: [], lit: -1, now: '' };

function fillNumbers() {
  const { q, est, S, L } = house, full = est.pack.full;
  const f = {
    size: `${num(S)} × ${num(L)}\u00a0м`, slab: `${num(q.slab)}\u00a0м²`, concrete: `${num(q.concrete)}\u00a0м³`, blocks: num(q.blocks), rafters: `${num(q.rafters)}\u00a0шт.`,
    roof: `${num(q.roof)}\u00a0м²`, glass: `${num(q.glass)}\u00a0м²`, fac: `${num(q.fac + q.fac2)}\u00a0м²`, rooms: num(q.rooms), weeks: full.weeks, total: num(full.total),
  };
  for (const e of $$('[data-f]')) e.textContent = f[e.dataset.f];
  for (const e of $$('[data-two]')) e.hidden = house.floors < 2;
  for (const e of $$('[data-sum]')) e.textContent = uah(est.sum[e.dataset.sum]);
  for (const e of $$('[data-when]')) e.textContent = rangeText(e.dataset.when);
  for (const e of $$('[data-pack]')) e.textContent = `${num(est.pack[e.dataset.pack].m2)}\u00a0грн/м²`;
  for (const e of $$('[data-m2]')) e.textContent = `${num(est.pack[e.dataset.m2].m2)}\u00a0грн/м²`;
  $('[data-weeks-acc]').textContent = weeksText(full.weeks);
}

let pickText = '';
function fillCalc() {
  const p = house.est.pack[cfg.pack], area = $('#area');
  area.value = cfg.area; area.style.setProperty('--v', `${(cfg.area - 60) / 2.4}%`);
  $('#area-out').textContent = `${cfg.area}\u00a0м²`;
  area.setAttribute('aria-valuetext', `${cfg.area} квадратних метрів`);
  for (const k of ['floors', 'pack', 'fac']) for (const i of $$(`input[name=${k}]`)) i.checked = i.value === String(cfg[k]);
  const two = $('input[name=floors][value="2"]'); two.disabled = cfg.area < 100; $('#floors-note').hidden = !two.disabled;
  for (const i of $$('input[name=fac]')) i.disabled = cfg.pack === 'box';
  $('#sum').textContent = uah(p.total);
  $('#meta').textContent = `${weeksText(p.weeks)}, ${num(house.S)} × ${num(house.L)}\u00a0м${house.wing ? ' і крило' : ''}, ${num(house.q.blocks)}\u00a0${plural(house.q.blocks, 'блок', 'блоки', 'блоків')}`;
  const what = `${cfg.area}\u00a0м², ${FLOORS[cfg.floors]}, ${PACK[cfg.pack].name}${cfg.pack === 'box' ? '' : `, ${facText(cfg)}`}${cfg.pack === 'full' && trim.floor + trim.wall ? `, ${FLOOR_OF[trim.floor]}, ${WALL_OF[trim.wall]}` : ''}`;
  $('#pick').textContent = pickText = `${what}. ${uah(p.total)}, ${weeksText(p.weeks)}.`;

  // графік оплати
  const words = { 4: 'Чотири етапи, чотири платежі', 5: 'П\'ять етапів, п\'ять платежів', 7: 'Сім етапів, сім платежів' };
  $('#pay-h').textContent = words[p.stages.length];
  $('#pay-sub').textContent = `Порахували для дому, який зараз у калькуляторі: ${cfg.area}\u00a0м², ${PACK[cfg.pack].name}.`;
  $('#pay-total').textContent = uah(p.total);
  let x = 0;
  const rows = p.stages.map((s) => { const v = house.est.sum[s], r = { s, v, x: x / p.total * 100, w: v / p.total * 100 }; x += v; return r; });
  const list = $('#pay-list');
  if (list.children.length !== rows.length) list.innerHTML = rows.map(() => '<li><b></b><span></span><div class="bar" aria-hidden="true"><i></i></div><em></em></li>').join('');
  rows.forEach((r, i) => {
    const li = list.children[i];
    li.children[0].textContent = NAMES[r.s]; li.children[1].textContent = rangeText(r.s); li.children[3].textContent = uah(r.v);
    li.children[2].firstChild.style.cssText = `--x:${r.x.toFixed(2)}%;--s:${r.w.toFixed(2)}%`;
  });
}

function setConfig(patch) {
  const before = `${cfg.area}|${cfg.floors}|${cfg.fac}`;
  Object.assign(cfg, patch);
  if (cfg.area < 100) cfg.floors = 1;
  if (`${cfg.area}|${cfg.floors}|${cfg.fac}` !== before) {
    house = makeHouse(cfg); if (live) world.setHouse(house);
    fillNumbers(); buildLine(); drawSign(); marks = [];
  }
  fillCalc(); dirty = true; wake();
}

// ---------------------------------------------------------------- сценарій
// довжина у відсотках висоти екрана; T, час доби й вечірнє світло від і до
const SEG = [
  { id: 'hero', len: 50, T: [1, 1], day: [3, 3], night: [1, 1] },
  { id: 'rewind', len: 120, T: [1, 0], day: [3, 0], night: [1, 0] },
  { id: 'site', len: 80, day: [0, .2] },
  { id: 'slab', len: 110, day: [.2, .6] },
  { id: 'walls', len: 145, day: [.6, 1] },
  { id: 'roof', len: 120, day: [1, 1.45] },
  { id: 'warm', len: 120, day: [1.45, 1.95] },
  { id: 'inside', len: 110, day: [1.95, 2.25], night: [0, .4] },
  { id: 'keys', len: 85, day: [2.25, 3], night: [.4, 1] },
  { id: 'winter', len: 170, T: [1, 1], day: [3, 3], night: [1, 1] },
  { id: 'enter', len: 140, T: [1, 1], day: [3, 3], night: [1, 1] },
];
let at = 0;
for (const s of SEG) { s.from = at; at += s.len; if (ST[s.id]) s.T = ST[s.id]; s.night ||= [0, 0]; }
const LEN = at;
const seg = (id) => SEG.find((s) => s.id === id);
const key = (id, f, pos, tgt, fov, sx = .2, sy = 0, inn = 0) => ({ at: seg(id).from + seg(id).len * f, v: [...pos, ...tgt, fov, sx, sy, inn] });
const KEYS = [
  key('hero', 0, [15.6, 1.75, 27.4], [0, 3.6, 3], 32, .36, -.03),
  key('hero', 1, [16.4, 2, 28.4], [0, 3.5, 3], 32, .34, -.03),
  key('rewind', .55, [19.6, 7.8, 30.5], [0, 1.7, 0], 34, .2),
  key('rewind', 1, [18.4, 8.7, 28.6], [0, .2, 0], 34, .27),
  key('site', 1, [15.6, 5.6, 26.8], [0, .2, .8], 34, .29),
  key('slab', .5, [13.8, 4.5, 25.4], [0, .3, 1.5], 34, .3),
  key('slab', 1, [14.2, 3.6, 24.6], [0, .8, 1], 34, .3),
  key('walls', .5, [17, 2.6, 23], [.6, 1.8, .5], 35, .28),
  key('walls', 1, [15.6, 4.2, 25.8], [0, 2.4, 1], 34, .31),
  key('roof', .5, [19.4, 9.6, 23.6], [0, 3.1, 0], 34, .3),
  key('roof', 1, [19.6, 6.6, 25.4], [0, 3.1, 0], 34, .3),
  key('warm', .5, [21.4, 2.8, 19.4], [1, 2.9, .4], 34, .28),
  key('warm', 1, [17, 2.3, 24.6], [.3, 3, 2], 34, .31),
  key('inside', .5, [6.4, 2.3, 24.2], [0, 2.7, 4], 34, .31),
  key('inside', 1, [7.6, 2.1, 24], [0, 2.7, 4], 34, .31),
  key('keys', 1, [13.6, 1.9, 26.6], [0, 3.3, 3], 33, .33),
  key('winter', .5, [10.4, 3.1, 28.4], [0, 3.2, 3], 33, .30),
  key('winter', 1, [7.4, 2.1, 25.2], [0, 2.9, 4], 35, .24),
  key('enter', .38, [4.2, 1.85, 18.6], [0, 2, 6], 40, .08),
  key('enter', .72, [.5, 1.75, 11.2], [-.1, 1.8, 3], 50, 0, 0, 1),
  key('enter', 1, [.5, 1.68, 7], [-1, 1.5, 0], 60, 0, 0, 1),
];
/** Плавна траєкторія через усі ключі (Ермітів сплайн із нерівним кроком). */
function track(p) {
  let i = 0; while (i < KEYS.length - 2 && p > KEYS[i + 1].at) i++;
  const a = KEYS[i], b = KEYS[i + 1], h = b.at - a.at, t = clamp((p - a.at) / h), pr = KEYS[i - 1] || a, nx = KEYS[i + 2] || b;
  const t2 = t * t, t3 = t2 * t, h0 = 2 * t3 - 3 * t2 + 1, h1 = t3 - 2 * t2 + t, h2 = -2 * t3 + 3 * t2, h3 = t3 - t2;
  return a.v.map((v, k) => {
    const ma = pr === a ? 0 : (b.v[k] - pr.v[k]) / (b.at - pr.at), mb = nx === b ? 0 : (nx.v[k] - a.v[k]) / (nx.at - a.at);
    return h0 * v + h1 * h * ma + h2 * b.v[k] + h3 * h * mb;
  });
}
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], add = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);
/** Кути фундаменту, звиси й гребінь: усе, що має влізти в кадр. */
function corners(h, lift = 0, ex = 0) {
  const P = [];
  for (const v of h.vols) {
    const c = Math.cos(v.yaw), s = Math.sin(v.yaw), hx = v.S / 2 + .45 + 1.9 * ex, hz = v.L / 2 + .3 + 1.5 * ex, top = mix(v.ridge, v.Yt, lift) + 5.4 * ex;
    const put = (x, y, z) => P.push([v.x + x * c + z * s, y, v.z - x * s + z * c]);
    for (const z of [-hz, hz]) { put(0, top, z); for (const x of [-hx, hx]) { put(x, v.Yt, z); put(x, 0, z); } }
  }
  for (const x of [-1, 1]) P.push([x * h.S / 2, 0, h.L / 2 + 3]);
  return P;
}
/** Межі точок у кадрі для камери, що дивиться на o з напрямку dir: (відстань, tan(кут / 2)) → [x0, x1, y0, y1]. */
function shape(P, o, dir, asp) {
  const h = Math.hypot(dir[0], dir[2]) || 1e-6, R = [dir[2] / h, 0, -dir[0] / h], U = [-dir[1] * dir[0] / h, h, -dir[1] * dir[2] / h];
  const Q = P.map((p) => { const d = add(p, o, -1); return [dot(d, R) / asp, dot(d, U), dot(d, dir)]; });
  return (D, t) => { const b = [9, -9, 9, -9]; for (const [x, y, z] of Q) { const w = 1 / (Math.max(D - z, 1) * t), px = x * w, py = y * w; b[0] = Math.min(b[0], px); b[1] = Math.max(b[1], px); b[2] = Math.min(b[2], py); b[3] = Math.max(b[3], py); } return b; };
}
/** Відстань, за якої дім займає задане місце rect = [x0, x1, y0, y1]. Далі за far уже ростуть сосни: там ширшає кут. */
function place(P, o, dir, asp, t, rect, far) {
  const at = shape(P, o, dir, asp); let D = far;
  for (let i = 0; i < 12; i++) { const b = at(D, t); D *= Math.max((b[1] - b[0]) / (rect[1] - rect[0]), (b[3] - b[2]) / (rect[3] - rect[2])); if (D > far) { t *= D / far; D = far; } }
  return { D, t, b: at(D, t) };
}
const deg = (t) => Math.atan(t) * 360 / Math.PI, tan = (f) => Math.tan(f * Math.PI / 360);

const REF = house, REF_P = corners(REF);
/** Звідси камера летить усередину. Ближче кадр під дім уже не підганяємо, лише тримаємо знайдений масштаб: інакше камера смикається. */
const FLY = { at: seg('enter').from, D: Math.hypot(...[0, 1, 2].map((i) => { const { v } = KEYS.find((q) => q.at === seg('enter').from); return v[i] - v[i + 3]; })) };
/** Кадри поставлені для дому 142 м². Інший дім стає на те саме місце екрана. */
function frameCam(v, near = 0) {
  const pos = v.slice(0, 3), tgt = v.slice(3, 6), inn = clamp(v[9]), dz = house.zg - REF.zg;
  const k = Math.max(1, near / Math.hypot(...add(pos, tgt, -1))); // у скільки разів далі рахуємо кадр, ніж стоїть камера
  let a = { pos, tgt, fov: v[6], shift: [v[7], v[8]] };
  if (inn < 1 && (house.S !== REF.S || house.L !== REF.L || house.wing || house.floors > 1)) {
    const d = add(pos, tgt, -1), D0 = Math.hypot(...d), dir = d.map((q) => q / D0), asp = 16 / 9, r = shape(REF_P, tgt, dir, asp)(D0 * k, tan(v[6]));
    const o = [house.center[0] + tgt[0], tgt[1] * house.height / REF.height, tgt[2] + (house.L - REF.L) * .3], p = place(corners(house), o, dir, asp, tan(v[6]), r, 45);
    a = { pos: add(o, dir, p.D / k), tgt: o, fov: deg(p.t), shift: [v[7] + (r[0] + r[1] - p.b[0] - p.b[1]) / 2, v[8] + mix(r[2] - p.b[2], (r[2] + r[3] - p.b[2] - p.b[3]) / 2, .6)] };
    a.pos[1] = Math.max(1.2, a.pos[1]);
  }
  // екран, ближчий до квадрата: ширшає кут, щоб дім не ховався за карткою
  const asp = view.w / view.h;
  a.fov = mix(deg(tan(a.fov) * clamp(16 / 9 / asp, 1, 1.42)), a.fov, inn);
  // вузький екран: дім на всю ширину над карткою
  const up = clamp((1.25 - asp) / .7), lerp = (p, q, k) => p.map((x, i) => mix(x, q[i], k));
  if (up > 0 && inn < 1) {
    const d = add(a.pos, a.tgt, -1), D0 = Math.hypot(...d), dir = d.map((q) => q / D0), p = place(corners(house, 0, S.ex || 0), a.tgt, dir, asp, .5, [-1.03, 1.03, .04, .84], D0 * k);
    a = { pos: lerp(a.pos, add(a.tgt, dir, p.D / k), up), tgt: a.tgt, fov: mix(a.fov, deg(p.t), up), shift: lerp(a.shift, [-(p.b[0] + p.b[1]) / 2, .42 - (p.b[2] + p.b[3]) / 2], up) };
  }
  if (inn > 0) {
    const t = v[6] + (Math.min(68, deg(tan(v[6]) / Math.min(1, asp))) - v[6]) * up;
    pos[2] += dz; tgt[2] += dz;
    a = { pos: lerp(a.pos, pos, inn), tgt: lerp(a.tgt, tgt, inn), fov: mix(a.fov, t, inn), shift: lerp(a.shift, [v[7] * (1 - up), .4 * up], inn) };
  }
  return a;
}
/** Кадр ролика: на широкому екрані камера йде точно за ключами, на високому відстань рахується від ширини дому. */
function filmFrame(t) {
  S.ex = filmBurst(t); const c = frameCam(filmCam(t)); if (view.w / view.h > 1.2) return c;
  const far = 1 + (Math.max(1, filmFar(t)) - 1) * .42 * (1 - S.ex); return { ...c, pos: add(c.tgt, add(c.pos, c.tgt, -1), far) };
}

const view = { w: 1, h: 1, scale: 1, sharp: false };
const S = { T: 1, day: 3, night: 1, lift: 0, time: 0, cam: null, clear: false }; // clear: сховати дерева між камерою і домом
let sp = 0, shownPaid = -1, mode = '', last = 0, active = 0, on = 'hero';

function segAt(p) { let s = SEG[0]; for (const x of SEG) if (p >= x.from) s = x; return [s, clamp((p - s.from) / s.len)]; }

// ---------------------------------------------------------------- показ: будівництво йде саме, з нашою швидкістю
// Увесь показ знято цією ж сценою у відео (img/scene/film*.mp4): воно рушає одразу й іде рівно на будь-якому телефоні.
// Жива сцена вантажиться, коли показ скінчився або людина пішла далі, і грає той самий розклад для іншого дому чи без відео.
const PACE = { hero: .5, rewind: 1, site: .8, slab: 1.2, walls: 2.1, roof: 1.55, warm: 1.55, inside: 1.4, keys: 1.05, winter: 1.7, enter: 1.8 }; // секунд на розділ
const STOPS = [['site', .9, .45], ['slab', .9, .45], ['walls', .9, .45], ['roof', .9, .5], ['warm', .9, .5], ['inside', .9, .5], ['keys', .93, .5], ['winter', .8, .9], ['enter', 1, 0]].map(([id, f, rest]) => ({ id, p: seg(id).from + seg(id).len * f, rest }));
/** Крок показу: розгін, рівний хід, м'яка зупинка на етапі. Однаковий для відео й живої сцени. */
function stride(q, dt, go) {
  const next = STOPS.find((x) => x.p > q.p + .01); if (!next) { q.end = true; return; } let want = 0;
  if (go) { if (q.rest > 0) { q.rest -= dt; return; } const s = segAt(q.p)[0]; want = Math.min(s.len / PACE[s.id], (next.p - q.p) * 4.6 + 2); }
  q.v += (want - q.v) * (1 - Math.exp(-dt * (want ? 6.5 : 9))); if (!want && q.v < .3) { q.v = 0; return; }
  q.p = Math.min(next.p, q.p + q.v * dt); if (next.p - q.p < .3) { q.p = next.p; q.v = 0; q.rest = next.rest; if (next === STOPS[STOPS.length - 1]) q.end = true; }
}
// розклад відео: вступ (політ і розбір на шари), коротка мить тиші, далі показ. Число на кожен кадр
const OPEN = 6.2, CALM = .25, FPS = 30, ROLL = [0]; { const q = { p: 0, v: 0, rest: 0, end: false }; while (!q.end && ROLL.length < 3000) { stride(q, 1 / FPS, true); ROLL.push(q.p); } }
const rollLen = OPEN + CALM + (ROLL.length - 1) / FPS;
const rollAt = (t) => { const i = clamp((t - OPEN - CALM) * FPS, 0, ROLL.length - 1), k = Math.floor(i); return mix(ROLL[k], ROLL[Math.min(k + 1, ROLL.length - 1)], i - k); };
const rollTime = (p) => { const i = ROLL.findIndex((v) => v >= p); return OPEN + CALM + (i < 0 ? ROLL.length - 1 : i) / FPS; };

const show = { on: !reduced, p: 0, v: 0, rest: 0, end: false, go: false, hero: 0, hold: .35, dead: false, key: '' };
const reelEl = $('#film'), reel = { el: reelEl, on: !!reelEl, over: false, hand: 0, live: -1, board: 0, tall: innerWidth / innerHeight < .8, seen: false, lite: false, still: 0, drop: [0, 0, 0, 0], net: [0, 0, 0], last: 0, at: 0 };
const hookReel = (e) => { e.addEventListener('ended', () => { if (e !== reel.el) return; reel.over = true; ignite(); }); e.addEventListener('error', () => { if (e === reel.el) dropReel(); }, true); };
if (reelEl) hookReel(reelEl);
/** Мережа чи телефон не тягнуть чітке відео: завмираємо на поточному кадрі, і з того самого місця продовжує легше. */
function lighten() {
  const a = reel.el; if (reel.lite || !/-hd\./.test(a.currentSrc)) return; reel.lite = true;
  const n = a.cloneNode(), at = a.currentTime, src = a.currentSrc.replace('-hd.', '.'), hold = document.createElement('canvas');
  if (a.videoWidth && a.readyState > 1) { hold.className = 'film'; hold.width = a.videoWidth / 2; hold.height = a.videoHeight / 2; hold.getContext('2d').drawImage(a, 0, 0, hold.width, hold.height); a.after(hold); }
  a.removeAttribute('id'); n.muted = true; n.src = src; hookReel(n); a.before(n); reel.el = n; reel.at = at; a.removeAttribute('src'); a.load(); a.remove(); // чітке більше не качаємо: уся мережа легшому
  const go = () => { reel.at = 0; hold.remove(); };
  n.addEventListener('loadedmetadata', () => { if (at < .05) return go(); n.currentTime = at; n.addEventListener('seeked', go, { once: true }); }, { once: true });
}
/** Стежить, чи відео не стоїть, чи встигає качатись і чи не губить кадри. Ривок самої сторінки не рахується: беремо не більше 50 мс за крок. */
function guardReel(v, want) {
  const now = performance.now(), D = reel.drop, step = Math.min(50, now - (reel.last || now)); reel.last = now;
  if (!want || v.paused || v.seeking || v.readyState > 2) reel.still = 0; else if ((reel.still += step) > 900) return lighten();
  if (now - reel.net[0] > 500) { // запас попереду малий і росте повільніше, ніж грає
    const q = v.buffered, end = q.length ? q.end(q.length - 1) : 0, k = (end - reel.net[1]) / (now - reel.net[0]) * 1000; if (reel.net[0] && want && end < v.duration - .3 && end - v.currentTime < 2.5 && k < 1) { if (++reel.net[2] > 1) return lighten(); } else reel.net[2] = 0; reel.net[0] = now; reel.net[1] = end;
  }
  if (now < 4000 || now - D[0] < 2000) return; const q = v.getVideoPlaybackQuality?.(); if (!q) return; const all = q.totalVideoFrames - D[1], lost = q.droppedVideoFrames - D[2];
  const bad = D[0] && want && now - D[0] < 2600 && all > 40 && lost / all > .3 ? D[3] + 1 : 0; if (bad > 1) lighten(); reel.drop = [now, q.totalVideoFrames, q.droppedVideoFrames, bad];
}
/** Прибрати відео: його заступила жива сцена, або воно не завантажилось. */
function stopReel() { reel.live = -1; if (!reel.on) return; reel.on = false; const e = reel.el; e.classList.add('is-off'); tagsOff(); setTimeout(() => { e.pause(); e.remove(); }, 700); }
function dropReel() { if (reel.on) { stopReel(); ignite(); } }
/** Чи грає зараз відео: тоді відеокарту не займаємо. */
const reelBusy = () => reel.on && !reel.over && !reel.el.paused;
let lit = false;
/** Час вантажити живу сцену. */
function ignite() { if (lit) return; lit = true; boot(new URLSearchParams(location.search).get('q')); }

/** Жива сцена: чекаємо, доки вона готова, і граємо той самий розклад. */
function advance(dt, seen) {
  dt = Math.min(dt, .05); show.p = sp;
  if (!show.go) { if (show.on && seen && (show.dead || (live && S.live && reel.live < 0 && reel.hand <= 0))) { show.hero += dt; if (show.hero > show.hold) show.go = true; } if (!show.go) return; }
  if (show.end) return; if (live && !world.rich && sp >= STOPS[4].p - .02 && sp < STOPS[5].p) return; // кімнати ще готуються: чекаємо на тихому кадрі
  const was = sp; stride(show, dt, show.on && seen); sp = show.p; if (sp !== was) active = performance.now();
}
/** Відео: де ми за розкладом, туди й картки. */
function follow(seen) {
  const v = reel.el; if (!v.isConnected) return dropReel(); const want = show.on && seen && !document.hidden && !reel.over;
  if (want && v.paused) v.play()?.catch((e) => { if (e.name !== 'AbortError') dropReel(); }); else if (!want && !v.paused && !reel.over) v.pause(); if (!reel.lite) guardReel(v, want);
  if (v.currentTime > .05) reel.seen = true; else if (!reel.over && want && performance.now() > 7000) return dropReel(); // повільна мережа: не чекаємо
  const t = reel.over ? rollLen : reel.at || v.currentTime; reel.t = t; sp = rollAt(t); show.end = reel.over; show.go = t > OPEN; active = performance.now();
}
const playBtn = $('#play'), skipBtn = $('#skip');
function showUi() {
  const k = show.end ? 'end' : show.on ? 'on' : 'off'; if (k === show.key) return; show.key = k; playBtn.dataset.state = k; playBtn.setAttribute('aria-label', { end: 'Подивитись ще раз', on: 'Пауза', off: 'Продовжити' }[k]); skipBtn.textContent = show.end ? 'Далі' : 'Пропустити';
}
/** Монтажна склейка: коротке затемнення замість стрибка камери. */
function flashCut() { const e = $('#cut'); e.classList.remove('is-on'); void e.offsetWidth; e.classList.add('is-on'); }
const sameHome = () => cfg.area === 142 && cfg.floors === 1 && cfg.fac === 'larch';
/** Перейти до розділу й грати звідти. */
function seek(id, f = .02) {
  const s = seg(id), p = s.from + s.len * f, q = reel.on && reel.el.seekable, far = q && q.length ? q.end(q.length - 1) : 0;
  if (reel.on && (!sameHome() || far < rollTime(p))) { stopReel(); ignite(); } /* інший дім або відео не вміє перемотувати: граємо наживо */
  flashCut(); Object.assign(show, { on: true, v: 0, rest: 0, end: false, go: true }); shownPaid = -1; sp = p;
  if (reel.on) { reel.over = false; reel.el.currentTime = rollTime(p); reel.el.play()?.catch(() => {}); } else reel.live = -1; wake(); showUi();
  if (story.getBoundingClientRect().bottom < innerHeight * .9) scrollTo({ top: 0, behavior: reduced ? 'auto' : 'smooth' });
}
playBtn.addEventListener('click', () => { if (show.end) return seek('rewind'); show.on = !show.on; if (show.on && !show.go && live) show.hold = 0; wake(); showUi(); });
skipBtn.addEventListener('click', () => { $('#deal').scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); });

/** Затемнення під текстом: окремий шар, тож зміна прозорості нічого не перемальовує. */
const veilEl = $('.veil'); let veilAt = ''; function setVeil(v) { if (+v === 1) v = '.999'; if (v !== veilAt) veilEl.style.opacity = veilAt = v; }
/** Стан сцени в цю мить показу: етап, світло, сніг, камера. */
function pose(p) {
  const [s, f] = segAt(p), g = ST[s.id] ? clamp(f / .8) : s.id === 'rewind' ? smooth(.04, .96, f) : f;
  S.T = mix(s.T[0], s.T[1], g); S.day = mix(s.day[0], s.day[1], s.id === 'keys' ? smooth(0, .8, f) : g); S.night = mix(s.night[0], s.night[1], s.id === 'keys' ? smooth(.1, .8, f) : g); S.lift = 0;
  S.win = s.id === 'winter' ? smooth(0, .62, f) : s.id === 'enter' || s.id === 'hero' ? 1 : s.id === 'rewind' ? 1 - smooth(.04, .42, f) : 0; S.sunK = 0; S.ex = 0;
  S.clear = false; S.cam = frameCam(track(p), p > FLY.at ? FLY.D : 0); S.glow = s.id === 'enter' ? 1 - .72 * smooth(.5, .95, f) : 1; S.eye = s.id === 'enter' ? smooth(.5, .88, f) : 0; // заходимо: око звикає до кімнати
  return [s, f];
}
/** Кадр відео t секунд від початку: ним знімали, за ним же ставимо вивіски поверх. */
function rollPose(t) { const r = pose(rollAt(t)); if (t < OPEN) S.cam = filmFrame(t * FILM.len / OPEN); return r; }
function stepStory(dt) {
  const seen = story.getBoundingClientRect().bottom > innerHeight * .45 && !tour.on; if (reel.on) follow(seen); if (!reel.on) advance(dt, seen); showUi();
  const [s, f] = pose(sp), isStage = !!ST[s.id];
  setVeil((s.id === 'hero' ? 1 : s.id === 'rewind' ? mix(1, narrow.matches ? .5 : .35, smooth(0, .4, f)) : s.id === 'enter' ? smooth(.55, .8, f) * .75 : s.id === 'winter' ? smooth(.25, .4, f) * .55 : narrow.matches ? .35 : 0).toFixed(3));
  // яка картка на екрані
  const card = s.id === 'winter' ? (f > .30 && f < .93 ? 'winter' : '') : s.id === 'hero' ? (f < .7 ? 'hero' : '') : s.id === 'rewind' ? (f > .06 && f < .84 ? 'rewind' : '') : s.id === 'enter' ? (f > .6 ? 'enter' : '') : f > .03 && f < .975 ? s.id : '';
  if (card !== on) { acts[on]?.classList.remove('is-on'); acts[card]?.classList.add('is-on'); on = card; }
  if (isStage) acts[s.id].classList.toggle('is-done', f >= .8);
  if (reel.on) drawTags(s, f); else playReel(s, dt);
  S.board = brand.name === OWN ? 0 : s.id === 'hero' ? reel.board : 0;
  hud(s, dt, f);
  return [s, f];
}

// ---------------------------------------------------------------- відео очима живої камери
const FRAME = () => (reel.tall ? [720, 1560] : [1600, 900]);
/** Порахувати камеру так, ніби екран має пропорції відео. */
function inFrame(fn) { const W = view.w, H = view.h; [view.w, view.h] = FRAME(); const c = fn(); view.w = W; view.h = H; return c; }
/** Кадр відео заповнює екран з обрізкою: та сама обрізка кутом і зсувом живої камери. */
function cropCam(c) { const A = view.w / view.h, [w, h] = FRAME(), B = w / h; return A <= B ? { ...c, shift: [c.shift[0] * B / A, c.shift[1]] } : { ...c, fov: deg(tan(c.fov) * B / A), shift: [c.shift[0], c.shift[1] * A / B] }; }
const mixCam = (a, b, k) => ({ pos: a.pos.map((v, i) => mix(v, b.pos[i], k)), tgt: a.tgt.map((v, i) => mix(v, b.tgt[i], k)), fov: mix(a.fov, b.fov, k), shift: a.shift.map((v, i) => mix(v, b.shift[i], k)) });
function playReel(s, dt) {
  if (reel.hand > 0) { reel.hand = Math.max(0, reel.hand - dt / 1.5); const k = 1 - reel.hand, c = S.cam, v = cropCam(inFrame(() => frameCam(track(sp), sp > FLY.at ? FLY.D : 0))); S.cam = mixCam(v, c, k * k * (3 - 2 * k)); active = performance.now(); }
  if (s.id !== 'hero') { reel.live = -1; reel.board = Math.max(0, reel.board - dt * 2); return; }
  if (reel.live >= 0) { // відео не доїхало: вступ грає та сама сцена наживо
    if (scrollY > innerHeight * .5) reel.live = -1; else { reel.live += dt * FILM.len / OPEN; if (reel.live >= FILM.len) reel.live = -1; else { S.cam = filmFrame(reel.live); active = performance.now(); return; } }
  }
  if (live && S.live && reel.board < 1) { reel.board = Math.min(1, reel.board + dt / 1.1); active = performance.now(); }
}
// вивіски з назвою компанії лежать поверх відео: чотири кути щита рахуємо тією ж камерою
const tagEls = Object.fromEntries(['cabin', 'site', 'snow'].map((k) => [k, $(`#tag-${k}`)]));
function tagsOff() { for (const e of Object.values(tagEls)) e.hidden = true; }
function pin(e, c, b, g, y0) { // b: місце, поворот, розмір; g: наскільки виріс; y0: від землі чи від середини
  const f0 = c.tgt.map((v, i) => v - c.pos[i]), L = Math.hypot(...f0), F = f0.map((v) => v / L), rl = Math.hypot(F[0], F[2]), R = [-F[2] / rl, 0, F[0] / rl], U = [R[1] * F[2] - R[2] * F[1], R[2] * F[0] - R[0] * F[2], R[0] * F[1] - R[1] * F[0]], t = tan(c.fov), [fw, fh] = FRAME(), asp = fw / fh, k = Math.max(view.w / fw, view.h / fh), cs = Math.cos(b.yaw), sn = Math.sin(b.yaw), Q = [];
  for (const [u, v] of [[-.5, .5], [.5, .5], [.5, -.5], [-.5, -.5]]) {
    const x = u * b.s[0], y = y0 === undefined ? b.p[1] + v * b.s[1] * g : (v + .5) * y0 * g, d = [b.p[0] + x * cs + sn * .04 - c.pos[0], y - c.pos[1], b.p[2] - x * sn + cs * .04 - c.pos[2]], z = dot(d, F); if (z < .5) { e.hidden = true; return; }
    Q.push([view.w / 2 + (dot(d, R) / (z * t * asp) + c.shift[0]) * fw * k / 2, view.h / 2 - (dot(d, U) / (z * t) + c.shift[1]) * fh * k / 2]);
  }
  const [a, q, r, s] = Q, x1 = q[0] - r[0], x2 = s[0] - r[0], X = a[0] - q[0] + r[0] - s[0], y1 = q[1] - r[1], y2 = s[1] - r[1], Y = a[1] - q[1] + r[1] - s[1], D = x1 * y2 - x2 * y1, G = (X * y2 - x2 * Y) / D, H = (x1 * Y - X * y1) / D, w = e.width, h = e.height;
  const M = [(q[0] - a[0] + G * q[0]) / w, (q[1] - a[1] + G * q[1]) / w, 0, G / w, (s[0] - a[0] + H * s[0]) / h, (s[1] - a[1] + H * s[1]) / h, 0, H / h, 0, 0, 1, 0, a[0], a[1], 0, 1]; e.hidden = false; e.style.transform = `matrix3d(${M.map((v) => v.toFixed(6)).join()})`;
}
function drawTags(s, f) {
  const c = inFrame(() => (reel.t < OPEN ? filmFrame(reel.t * FILM.len / OPEN) : frameCam(track(sp), sp > FLY.at ? FLY.D : 0))); S.ex = 0; const T = S.T, [cab, gr] = house.signs, N = house.name;
  for (const [e, b] of [[tagEls.cabin, cab], [tagEls.site, gr]]) { const g = smooth(.029, .035, T) * (1 - smooth(b.out - .012, b.out, T)); if (g < .02 || s.id === 'hero' || (s.id === 'rewind' && f < .9)) e.hidden = true; else pin(e, c, b, g); }
  const snow = brand.name === OWN ? 0 : s.id === 'hero' ? smooth(OPEN - 1.1, OPEN - .35, reel.t) : s.id === 'rewind' ? 1 - smooth(.02, .14, f) : 0;
  if (snow < .02) tagEls.snow.hidden = true; else pin(tagEls.snow, c, N, snow, N.p[1] + N.s[1] / 2);
}

const liveEl = { blocks: $('[data-live=blocks]'), week: $('[data-live=week]'), word: $('[data-live=weekword]'), paid: $('[data-live=paid]') };
const put = (e, v) => { if (e.textContent !== v) e.textContent = v; };
function hud(s, dt, f) {
  const w = weeksAt(S.T), total = house.est.pack.full.weeks, lit = Math.floor(w + .5);
  put(liveEl.week, String(clamp(Math.ceil(w - .01), 1, total))); put(liveEl.word, `з\u00a0${total}`);
  if (s.id === 'walls') put(liveEl.blocks, num(laidAt(S.T, house.q.blocks)));
  if (lit !== line.lit && !(s.id === 'rewind' && f > .25 && f < .8 && lit)) { line.cells.forEach((c, i) => c.classList.toggle('is-lit', i < lit)); line.lit = lit; }
  const now = ST[s.id] ? s.id : S.T >= 1 ? 'keys' : '';
  if (now !== line.now) { line.btn.forEach((b) => { const y = b.dataset.jump === now; b.classList.toggle('is-now', y); y ? b.setAttribute('aria-current', 'step') : b.removeAttribute('aria-current'); }); line.now = now; }
  const paid = paidAt(S.T);
  if (shownPaid < 0 || reduced) shownPaid = paid;
  shownPaid += (paid - shownPaid) * (1 - Math.exp(-dt * 7)); if (Math.abs(paid - shownPaid) < 500) shownPaid = paid; else active = performance.now();
  put(liveEl.paid, uah(Math.round(shownPaid / 100) * 100));
}

// ---------------------------------------------------------------- калькулятор: камера навколо дому
const orb = { az: .6, el: .15, taz: .6, tel: .15, lift: 0, ex: 0, dusk: 0, keep: .15, D: 40, sx: 0, sy: 0, fov: 34 };
const calcBox = [0, 1, 0, 1]; // вільне місце для дому поруч із панеллю: [x0, x1, y0, y1] у координатах кадру

function fitHouse(az, el, lift, box = calcBox, ex = 0) {
  const asp = view.w / view.h, ce = Math.cos(el), dir = [Math.sin(az) * ce, Math.sin(el), Math.cos(az) * ce], o = [house.center[0], mix(house.height * .4, 1.4, lift) + 2.4 * ex, .6];
  const { D, t, b } = place(corners(house, lift, ex), o, dir, asp, tan(34), box, 37);
  return { D, o, dir, fov: deg(t), sx: (box[0] + box[1] - b[0] - b[1]) / 2, sy: (box[2] + box[3] - b[2] - b[3]) / 2 };
}
function measure() {
  const p = $('.calc__pin').getBoundingClientRect(), v = pad.getBoundingClientRect(), W = view.w, H = view.h, small = narrow.matches;
  const x0 = v.left + W * .025, x1 = v.right - W * (small ? .025 : .004), y0 = v.top - p.top + (small ? 62 : 18), y1 = v.bottom - p.top - (small ? 34 : 84);
  calcBox[0] = x0 / W * 2 - 1; calcBox[1] = x1 / W * 2 - 1; calcBox[2] = 1 - y1 / H * 2; calcBox[3] = 1 - y0 / H * 2;
}
let T2 = 1, ex2 = 0;
const clock = makeClock({ wake, reduced, onNight: () => { if (mode !== 'tour' && cfg.pack !== 'full') setConfig({ pack: 'full' }); } });
/** Година з панелі керування переходить у світло сцени. */
function hourOf(T) { S.day = clock.base; S.hour = clock.h; S.sunK = clock.k; S.win = clock.win; S.night = clock.night() * smooth(.9, .98, T); }
function stepCalc(dt, fresh) {
  const goal = PACK[cfg.pack].T, near = (a, b, k) => (fresh || reduced ? b : a + (b - a) * (1 - Math.exp(-dt * k)));
  if (fresh) T2 = goal; else if (reduced) T2 = goal; else T2 += clamp(goal - T2, -.17 * dt, .17 * dt);
  if (fresh) { if (S.win > .5 || clock.base > 2) clock.preset(1.62, 0, 0, 9); } if (clock.step(dt)) active = performance.now();
  orb.az = near(orb.az, orb.taz, 9); orb.el = near(orb.el, orb.tel, 7);
  S.lift = near(S.lift, orb.lift, 3.2); ex2 = fresh || reduced ? orb.ex : ex2 + clamp(orb.ex - ex2, -dt / 1.5, dt / 1.7); S.ex = ex2 * ex2 * (3 - 2 * ex2);
  if (Math.abs(goal - T2) + Math.abs(orb.az - orb.taz) + Math.abs(orb.el - orb.tel) + Math.abs(S.lift - orb.lift) + Math.abs(ex2 - orb.ex) > .004) active = performance.now();
  S.T = T2; hourOf(T2); S.clear = true;
  const g = fitHouse(orb.az, orb.el, S.lift, calcBox, S.ex);
  orb.D = near(orb.D, g.D, 8); orb.sx = near(orb.sx, g.sx, 8); orb.sy = near(orb.sy, g.sy, 8); orb.fov = near(orb.fov, g.fov, 8);
  if (Math.abs(orb.D - g.D) > .02) active = performance.now();
  S.cam = { pos: add(g.o, g.dir, orb.D), tgt: g.o, fov: orb.fov, shift: [orb.sx, orb.sy] }; S.glow = 1 - .55 * S.lift;
  setVeil('0');
}
/** Підписи шарів: точка на самому шарі, напис поруч. */
const marksEl = $('#marks'); let marks = [];
function layerList() {
  const v = house.vols[0], h = v.S / 2, z = v.L / 2 + .1, y = (x) => v.Yt + (h - Math.abs(x)) * v.tan + .2, x = h * .55, two = house.floors > 1, skin = { larch: 'Модрина', graphite: 'Графітова дошка', white: 'Штукатурка' }[cfg.fac], low = two ? 1.9 : 1.5;
  return [['Фальцевий метал', x, y(x) + LAYER.metal, z, 1], ['Мембрана', -x, y(x) + LAYER.memb, z, 0], ['Суцільний настил', x, y(x) + LAYER.osb, z, 1], ['Крокви', -x, y(x) + LAYER.rafter, z, 0],
    [skin, h + LAYER.skin + .1, two ? v.Yt - 1 : low + .4, v.L * .28, 1], ['Мінвата 150\u00a0мм', h + LAYER.wool + .1, two ? v.Yt - .4 : v.Yt - .5, v.L * .1, 1], [narrow.matches ? 'Газоблок' : 'Газоблок 300\u00a0мм', h, v.Yt - .1, -v.L * .12, 1], ['Вітраж', -h * .3, low + .9, house.zg + LAYER.glass, 0]];
}
function drawMarks(on) {
  const k = on ? smooth(.82, 1, S.ex) : 0; marksEl.style.opacity = k; if (k < .01) { if (marks.length) { marks = []; marksEl.textContent = ''; } return; }
  const L = layerList(); if (marks.length !== L.length) { marksEl.innerHTML = L.map(([n, , , , r]) => `<span class="mark${r ? '' : ' mark--l'}"><i></i><b>${n}</b></span>`).join(''); marks = [...marksEl.children]; }
  L.forEach(([n, x, y, z], i) => { const p = world.project([x, y, z]), e = marks[i], b = e.lastChild; if (b.textContent !== n) b.textContent = n; e.hidden = !p; if (p) e.style.transform = `translate(${(p[0] * view.w).toFixed(1)}px,${(p[1] * view.h).toFixed(1)}px)`; });
}

// ---------------------------------------------------------------- прогулянка домом
const tourEl = $('#tour'), hintEl = $('#tour-hint'), root = document.documentElement, coarse = matchMedia('(pointer: coarse)').matches;
const tour = makeTour({
  el: tourEl, ring: $('#ring'), view, reduced, wake, world: () => world, house: () => house, fit: fitHouse, bare: () => room.bare > 0,
  T: () => (tour.full ? 1 : PACK[cfg.pack].T),
  say: tourSay, used: () => hintEl.classList.add('is-off'),
  flash: () => { const e = $('#tour-flash'); e.classList.remove('is-on'); void e.offsetWidth; e.classList.add('is-on'); },
});
function tourSay() {
  const out = tour.mode === 'orbit', f = tour.path ? tour.path.goal.f : tour.f, two = house.floors > 1 && tour.upstairs();
  for (const b of $$('[data-go]')) b.setAttribute('aria-pressed', b.dataset.go === 'out' ? out : !out && +b.dataset.go === f);
  $('[data-go="1"]').hidden = !two; $('[data-go="0"]').textContent = two ? '1 поверх' : 'Усередині';
  const l = $('#tour-lift'), full = tour.full || cfg.pack === 'full';
  l.hidden = !out; l.setAttribute('aria-pressed', !!tour.tlift); l.textContent = tour.tlift ? 'Повернути дах' : 'Зняти дах';
  $('#tour-clock').hidden = !full; $('#tour-trim').hidden = !full || out; bareBtn.hidden = !full; if (out) openTrim(false);
}
let tourBack = null;
// меблі: 1 прибрали, 0 на місці. Світло порожніх кімнат рахується тихо, поки речі зникають
const room = { bare: 0, now: 0, lit: 0 }, bareBtn = $('#tour-bare');
function setBare(v) { room.bare = v; bareBtn.setAttribute('aria-pressed', !!v); bareBtn.textContent = v ? 'Повернути меблі' : 'Прибрати меблі'; hintEl.classList.add('is-off'); still.was = null; wake(); }
function stepRoom(dt) {
  if (room.now !== room.bare) { const d = dt / 1.1; room.now = reduced ? room.bare : room.bare ? Math.min(1, room.now + d) : Math.max(0, room.now - d); active = performance.now(); if (room.now === room.bare) still.was = null; }
  if (room.lit !== room.bare && world.furnish(room.bare)) room.lit = room.bare;
  S.bare = room.now;
}
function openTour(from, by) {
  if (!live || tour.on) return;
  tourBack = { y: scrollY, by }; tour.full = from === 'story';
  tourEl.hidden = false; root.classList.add('is-tour'); for (const e of [$('main'), $('footer'), $('#top'), plan]) e.inert = true;
  hintEl.textContent = coarse ? 'Ведіть пальцем, щоб роздивитись. Двома пальцями наближайте. Торкніться двічі там, куди хочете перейти.' : 'Тягніть мишкою, щоб роздивитись. Коліщатко наближає. Двічі клікніть там, куди хочете перейти.';
  hintEl.classList.remove('is-off');
  if (from === 'story') { clock.preset(3, 1, 1, 18); tour.open({ cam: S.cam, inside: true, day: S.day, night: S.night, eye: S.eye }); }
  else if (from === 'calc') tour.open({ cam: S.cam, az: orb.az, el: orb.el, day: S.day, night: S.night });
  else { clock.preset(1.62, 0, 0, 9); tour.open({ az: .6, el: .2, day: 1.62, night: 0 }); }
  if (from === 'calc') tour.place(0);
  history.pushState({ tour: 1 }, ''); tourEl.focus({ preventScroll: true }); wake();
}
function endTour() {
  if (!tour.on) return;
  tour.close(); openTrim(false); if (room.bare) { setBare(0); room.now = 0; } mode = ''; tourEl.hidden = true; root.classList.remove('is-tour'); for (const e of [$('main'), $('footer'), $('#top'), plan]) e.inert = false;
  const { y, by } = tourBack, back = () => scrollTo({ top: y, behavior: 'instant' }); back(); requestAnimationFrame(back); by?.focus({ preventScroll: true }); wake();
}
const leaveTour = () => { if (!tour.on) return; if (history.state?.tour) history.back(); else endTour(); };
addEventListener('popstate', endTour);
$('#tour-close').addEventListener('click', leaveTour);
$('#tour-lift').addEventListener('click', () => { tour.tlift = tour.tlift ? 0 : 1; if (tour.tlift) tour.tel = Math.max(tour.tel, .8); tourSay(); wake(); });
// підлога й стіни
const trimBox = $('#trim'), trimBtn = $('#tour-trim');
function openTrim(v) { trimBox.hidden = !v; trimBtn.setAttribute('aria-expanded', !!v); trimBtn.classList.toggle('is-open', !!v); }
trimBtn.addEventListener('click', () => { openTrim(trimBox.hidden); hintEl.classList.add('is-off'); });
trimBox.addEventListener('change', (e) => { trim[e.target.name] = +e.target.value; fillCalc(); wake(); dirty = true; still.was = null; });
for (const n of ['pointerdown', 'pointermove', 'wheel', 'dblclick', 'touchstart', 'keydown']) trimBox.addEventListener(n, (e) => { if (e.key !== 'Escape') e.stopPropagation(); }, { passive: true });
for (const e of $$('.clock')) clock.mount(e);
bareBtn.addEventListener('click', () => setBare(room.bare ? 0 : 1));
for (const b of $$('[data-go]')) b.addEventListener('click', () => { tour.place(b.dataset.go === 'out' ? 'out' : +b.dataset.go); wake(); });
for (const b of $$('[data-tour]')) b.addEventListener('click', () => (live && S.live ? openTour(b.dataset.tour, b) : waitTour(b)));
/** Натиснули «Походити по дому», а сцена ще вантажиться: кнопка каже про це, і двері відчиняються самі. */
let door = null;
function waitTour(b) { if (door || show.dead) return; door = { b, text: b.textContent, y: scrollY }; b.textContent = 'Відчиняємо двері'; b.classList.add('is-wait'); b.setAttribute('aria-busy', 'true'); ignite(); }
function openDoor(ok) { if (!door) return; const { b, text, y } = door; door = null; b.textContent = text; b.classList.remove('is-wait'); b.removeAttribute('aria-busy'); if (!ok || Math.abs(scrollY - y) > innerHeight * .4) return; stopReel(); reel.hand = 0; openTour(b.dataset.tour, b); }
const pill = $('#pill'), sceneEnds = [calc, $('#form')];
function pillShow() { const h = innerHeight, c = sceneEnds[0].getBoundingClientRect(); pill.classList.toggle('is-on', live && story.getBoundingClientRect().bottom < h * .3 && !(c.top < h * .8 && c.bottom > h * .2) && sceneEnds[1].getBoundingClientRect().top > h * .7); }

// ---------------------------------------------------------------- запасний варіант без 3D
const PICS = { open: 'open', site: 'site', slab: 'slab', walls: 'walls', roof: 'roof', warm: 'warm', inside: 'inside', keys: 'keys', hero: 'hero', winter: 'winter', enter: 'enter' };
const stills = { now: 'open', img: { open: $('.still') } };
function showStill(name) {
  if (name === stills.now) return;
  let i = stills.img[name];
  if (!i) { i = new Image(); i.className = 'still'; i.alt = ''; i.src = `img/scene/${name === 'hero' && innerWidth / innerHeight < .8 ? 'hero-m' : name}.jpg`; stage.insertBefore(i, $('.scene')); stills.img[name] = i; }
  const go = () => { if (stills.want !== name) return; stills.img[stills.now].classList.remove('is-on'); i.classList.add('is-on'); stills.now = name; };
  stills.want = name; i.decode ? i.decode().then(go, go) : go();
}
function drawStill(s, f) {
  if (mode === 'calc') return showStill({ box: 'roof', warm: 'warm', full: cfg.floors > 1 ? 'h-tower' : 'h-bir' }[cfg.pack]);
  if (reel.on) return;
  showStill(s.id === 'rewind' ? (f < .5 ? 'hero' : 'site') : s.id === 'enter' && f < .5 ? 'hero' : PICS[s.id]);
}

// ---------------------------------------------------------------- кадр за кадром
const parallax = { x: 0, y: 0, tx: 0, ty: 0 };
let lastDraw = 0;

// темп: коли пристрій не встигає, спершу зменшуємо роздільність, потім беремо простішу сцену
const pace = { gaps: [], rest: [], skip: 30, vs: 16.7, swap: false, n: 0, calm: false };
const FLOOR = { high: .85, mid: .8, low: .7 };
/** Показ і все інше мають різну роздільність: у показі рух рівний, тож картинка може бути чіткішою. */
function sizeFor(m) {
  const k = m === 'story' ? 'hi' : 'lo'; if (!live || world.q.post || !world.fit || view.kind === k) return; if (view.kind) view[view.kind] = view.scale; view.kind = k; const v = view[k] || (k === 'hi' ? world.hi : world.fit); if (Math.abs(v - view.scale) > .02) { view.scale = v; pace.gaps = []; pace.n = 0; size(); }
}
const pick = (a, k) => a.sort((x, y) => x - y)[Math.floor(a.length * k)];
function keepPace(gap) {
  if (!S.live || (world.rooms.jobs.length && !S.moving)) { pace.skip = 12; pace.gaps = []; return; } // поки рахується кімнатне світло, темп не міряємо
  if (pace.skip > 0) { pace.skip--; return; }
  const g = pace.gaps; g.push(gap);
  if (g.length < (pace.n < 3 ? 18 : 40) && !(g.length >= 8 && g.reduce((a, b) => a + b, 0) > 700)) return; // на початку вирішуємо швидше
  const ms = pick(g, .5); pace.gaps = []; pace.n++;
  if (ms < Math.max(22, pace.vs * 1.35)) return;
  const q = world.q, least = Math.min(devicePixelRatio || 1, q.dpr) * FLOOR[q.tier], next = TIERS[TIERS.indexOf(q.tier) + 1], tight = view.scale <= least + .01;
  // спершу роздільність, вона міняється миттєво; простішу сцену готуємо, лише якщо цього мало
  if (!tight) { view.scale = Math.max(least, view.scale * (ms > 42 ? .6 : ms > 28 ? .76 : .87)); size(); }
  else if (next && !pace.swap && ms > (q.tier === 'mid' ? 26 : 22)) boot(next);
  pace.skip = 14;
}
function wake() { active = performance.now(); }

// різкість: поки камера рухається, малюємо легше; зупинилась, домальовуємо в повній роздільності екрана
const SHARP = { high: 2, mid: 2.75, low: 2.25 }, still = { key: '', at: 0, finger: false, scroll: 0 };
for (const [n, v] of [['touchstart', true], ['touchend', false], ['touchcancel', false]]) addEventListener(n, (e) => { still.finger = v || e.touches.length > 0; }, { passive: true });
const fine = () => Math.min(devicePixelRatio || 1, SHARP[world.q.tier]);
/** На скільки пікселів зсунулась картинка за один кадр. Дрібніше за пів пікселя око не бачить, тож це вже спокій. */
function drift(now) {
  const c = S.cam, d = c.tgt.map((v, i) => v - c.pos[i]), D = Math.hypot(...d), v = { p: c.pos, d: d.map((x) => x / D), D, s: [c.fov * .02, ...c.shift, S.T * 3, S.lift, S.day, S.night, S.eye, (S.sunK || 0) * (S.hour || 0) * .5, S.win || 0, S.bare || 0, S.ex || 0, S.board || 0], t: now }, o = still.was; still.was = v; if (!o) return 99;
  const far = (a, b) => Math.hypot(...a.map((x, i) => x - b[i])), px = view.h * fine() / (c.fov * Math.PI / 180);
  return ((far(v.p, o.p) / Math.max(D, 3) + far(v.d, o.d)) * px + far(v.s, o.s) * view.h * fine() * .5) * 16.7 / clamp(now - o.t, 8, 100);
}
function rest(now) {
  const slow = world.q.post ? false : drift(now) < (view.sharp ? 1.4 : .5);
  const c = S.cam, key = slow ? still.key : [...c.pos, ...c.tgt, c.fov, ...c.shift, S.T, S.lift, S.day, S.night, S.eye, S.sunK || 0, S.hour || 0, S.win || 0, S.bare || 0, S.ex || 0, S.board || 0].map((v) => v.toFixed(3)).join();
  if (key !== still.key) { still.key = key; still.at = now; }
  // на телефоні між двома рухами пальця різкий кадр не починаємо: він дорогий і затримав би наступний рух
  const pc = world.q.post; S.rest = now - still.at; S.moving = !pc && S.rest < 140;
  const on = S.live && (!world.busy() || (!pc && (S.T < .86 || world.rich))) && now - still.at > (pc ? 300 : still.finger ? 520 : 240) && fine() > view.scale * 1.06 && !(pace.heavy && S.win > .02);
  if (on !== view.sharp) { view.sharp = on; pace.skip = Math.max(pace.skip, 4); world.resize(view.w * (on ? fine() : view.scale), view.h * (on ? fine() : view.scale)); return true; }
  return false;
}

function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(.1, (now - last) / 1000 || .016); last = now;
  const a = story.getBoundingClientRect(), b = calc.getBoundingClientRect(), h = innerHeight;
  const m = tour.on ? 'tour' : a.bottom > 0 ? 'story' : b.top < h && b.bottom > 0 ? 'calc' : '';
  togglePlan(a.bottom, h); if (reel.on && m !== 'story' && !reel.el.paused) reel.el.pause();
  // розділ без 3D: саме час тихо доготувати те, що знадобиться калькулятору
  if (!m) { mode = m; if (live && S.live && !world.q.post && now - still.scroll > 350 && world.rich && world.rooms.ready) world.lights(false); return; }
  const fresh = m !== mode; if (rep.hot) repCool();
  let cur = null;
  if (m === 'story') { if (fresh) { mode = 'x'; } cur = stepStory(dt); } else if (m === 'tour') { S.cam = tour.step(dt, now); S.T = tour.full ? 1 : PACK[cfg.pack].T; if (clock.step(dt)) active = now; hourOf(S.T); S.lift = tour.lift; S.clear = true; S.eye = tour.eye; S.glow = tour.mode === 'walk' ? .4 : 1 - .55 * tour.lift; } else stepCalc(dt, fresh);
  if (m === 'calc') S.eye = 0; else if (m === 'tour') { S.ex = 0; ex2 = 0; if (orb.ex) setLayers(0); }
  S.floor = trim.floor; S.wall = trim.wall; if (live) stepRoom(dt);
  mode = m; sizeFor(m);
  if (!live) { if (dt < .1 && pace.rest.length < 120) pace.rest.push(dt * 1000); drawStill(...(cur || [{ id: 'calc' }, 0])); return; }
  S.near = tour.on; S.show = m === 'story' && show.on && !show.end; world.prep(S); if (!S.live) return; if (world.busy()) active = now;
  // поки все готувалось, темп міг просісти: коли готово, пробуємо повну роздільність іще раз
  else if (!pace.calm) { pace.calm = true; const full = (view.kind === 'hi' && world.hi) || world.fit || Math.min(devicePixelRatio || 1, world.q.dpr); if (view.scale < full) { view.scale = full; pace.n = 0; pace.gaps = []; size(); } }
  // коли нічого не рухається, вистачає тридцяти кадрів: лише вітер у кронах
  const snow = S.win > .02 && !reduced, idle = !snow && now - active > 1800, swap = rest(now); // поки падає сніг, сцена не засинає
  if (idle && now - lastDraw < 32 && !fresh && !swap) return;
  if (reduced && idle && !dirty && !fresh && !swap) return;
  // повний кадр дорогий: наступний починаємо, коли відеокарта впоралась із попереднім і трохи відпочила
  const pc = world.q.post, gone = now - lastDraw;
  if (view.sharp && !swap) { const ms = world.cost(); if (snow && !pc && ms > 38) pace.heavy = true; /* слабший телефон: хай краще сніг падає плавно */ if (!pc && ms > 60 && now - still.at > 700 && !world.busy()) { if (m === 'tour') tour.after(now); return; } if (ms === null || gone < (pc ? Math.max(idle ? 56 : 28, ms * (idle ? 2.4 : 1.7)) : Math.max(idle ? 70 : snow ? 30 : 40, ms * (idle ? 4 : snow ? 1.4 : 2)))) { if (m === 'tour') tour.after(now); return; } } // телефон у спокої відпочиває, щоб не грітись
  if (!pc && !fresh && !swap && gone < 10) return; // екран на 120 Гц: телефону досить шістдесяти кадрів
  const gap = now - lastDraw; lastDraw = now; dirty = false;
  if (idle || fresh || view.sharp || gap > 900) pace.skip = Math.max(pace.skip, 2); else keepPace(gap);
  S.time = reduced ? 2 : (S.time + (pc ? dt : Math.min(.12, gone / 1000))) % 3600; // на телефоні кадрів у спокої менше, але вогонь і крони рухаються з тою самою швидкістю
  const e = 1 - Math.exp(-dt * 3); parallax.x += (parallax.tx - parallax.x) * e; parallax.y += (parallax.ty - parallax.y) * e;
  const c = S.cam; if (m !== 'tour') c.pos = [c.pos[0] + parallax.x * .5, Math.max(.7, c.pos[1] - parallax.y * .22), c.pos[2] - parallax.x * .3];
  S.sharp = view.sharp; world.render(S); if (view.sharp) world.mark(); drawMarks(m === 'calc' && S.ex > .02);
  if (m === 'tour') tour.after(now);
}

const togglePlan = (bottom, h) => plan.classList.toggle('is-off', bottom < h * .92);
function size() {
  view.w = stage.clientWidth; view.h = stage.clientHeight;
  measure();
  if (live) { view.sharp = false; still.at = performance.now(); world.resize(view.w * view.scale, view.h * view.scale); dirty = true; }
}

function fail() {
  show.dead = true; root.classList.add('no-3d'); openDoor(false);
  live = false; leaveTour(); root.classList.remove('has-3d'); pillShow(); for (const c of $$('.scene')) c.hidden = true;
  $('.tools').hidden = true; $('.hint').hidden = true;
  pad.removeAttribute('tabindex'); pad.removeAttribute('role'); pad.removeAttribute('aria-label');
}
/** Запускає сцену. Удруге викликається з простішим рівнем: нова готується поруч, поки стара ще працює, і плавно її заступає. */
function boot(tier) {
  const old = world, was = canvas, cv = old ? was.cloneNode() : was; let w, since = 0, tuned = 0, tries = 0, best = 1e9, one = 0;
  // телефон: поки на екрані ще картинка, малюємо кілька пробних кадрів і одразу беремо роздільність, яку він тягне в русі
  const tune = (w) => {
    const top = Math.min(devicePixelRatio || 1, w.q.dpr), ms = tries ? w.cost() : 0; if (ms === null && performance.now() - w.t1 < 900) return false;
    const shots = [1, 1, 3, 1, 3][tries]; // один кадр і три поспіль: різниця без затримки самого вимірювання
    if (tries === 2 || tries === 4) one = ms ?? 900; else if (tries > 2) best = Math.min(best, Math.max(1, ((ms ?? 900) - one) / 2));
    if (shots && S.cam && !(tries > 2 && one > 250)) { tries++; if (tries === 1) w.resize(view.w * top, view.h * top); const t = performance.now(); for (let k = 0; k < shots; k++) w.render(S); w.t1 = t; w.mark(); return false; }
    tuned = w.fit = clamp(top * Math.sqrt(18 / best), top * .87, top); w.hi = clamp(top * Math.sqrt(15 / best), tuned, Math.min(devicePixelRatio || 1, w.q.tier === 'mid' ? 2.2 : 1.7)); w.best = best; root.dataset.pace = `${w.q.tier} ${best.toFixed(1)} ${tuned.toFixed(2)} ${w.hi.toFixed(2)}`; return true;
  };
  const giveUp = () => { if (old) cv.remove(); else fail(); };
  if (old) { pace.swap = true; cv.classList.remove('is-live'); was.after(cv); }
  try { w = new World(cv, pickQuality(tier, cv), reelBusy); w.props.set(house.props, house.spaces); } catch { giveUp(); return; }
  cv.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (cv === canvas) fail(); });
  const wait = () => {
    try {
      if (!w.ready()) { w.props.step(16); setTimeout(wait, 24); return; }
      if (!old && !w.q.post && w.quiet()) { setTimeout(wait, 50); return; } // телефон: прогрів і вимірювання лише після ролика
      if (w.house !== house) w.setHouse(house);
      if (!old && !w.q.post && !tuned) { if (w.cold.length && !w.hot) { w.heat(); w.hot = !w.cold.some((n) => !/^mesh|^clear|^decal/.test(n)); setTimeout(wait, 0); return; } if (!tune(w)) { setTimeout(wait, 6); return; } }
      if (old) { since ||= performance.now(); w.prep(S); if (!w.shown && performance.now() - since < 15000) { setTimeout(wait, 16); return; } }
    } catch (e) { console.warn(e); giveUp(); return; }
    if (pace.rest.length > 12) pace.vs = clamp(pick(pace.rest, .3), 6, 34);
    world = w; canvas = cv; view.kind = ''; view.hi = view.lo = 0; view.scale = tuned || Math.min(devicePixelRatio || 1, w.q.dpr); tuned = 0; pace.gaps = []; pace.skip = 30; pace.swap = false; pace.n = 0; pace.calm = !!old;
    live = true; drawSign(); root.classList.add('has-3d'); size(); wake(); pillShow();
    // перший показ кожного етапу для відеокарти найдорожчий: проганяємо їх, поки на екрані ще ролик чи картинка
    const on = () => { if (!old && S.cam) try { for (const T of [.995, .9, .75, .45]) w.render({ ...S, T, win: 0 }); w.render(S); } catch {} S.live = true; pace.skip = 30; requestAnimationFrame(() => requestAnimationFrame(() => cv.classList.add('is-live'))); setTimeout(() => openDoor(true), 350); if (reel.on) { reel.hand = reel.t > OPEN ? 1 : 0; S.time = FILM.time + reel.el.currentTime; Object.assign(show, { v: 0, rest: 0 }); setTimeout(stopReel, 1000); } else if (!old && !reel.seen && !reduced && !show.go && scrollY < innerHeight * .5 && !shared && !location.hash && !tour.on) reel.live = 0; };
    if (old) { on(); setTimeout(() => { was.remove(); old.dispose(); }, 1200); return; }
    // дім уже можна показати, меблі ще в роботі. Поки людина не гортає, лишаємо картинку: на ній усе вже на місці
    S.live = false; const t0 = performance.now(), reveal = () => { const wait = reelBusy(); if (wait || (!w.shown && scrollY < innerHeight * .5 && !tour.on && performance.now() - t0 < 9000)) requestAnimationFrame(reveal); else on(); };
    reveal();
    mode = ''; pad.tabIndex = 0; pad.setAttribute('role', 'application'); pad.setAttribute('aria-label', 'Модель дому. Стрілки обертають її.');
  };
  wait();
}

// ---------------------------------------------------------------- події
addEventListener('resize', () => { size(); wake(); });
addEventListener('scroll', () => { still.scroll = performance.now(); wake(); tone(); pillShow(); }, { passive: true });
if (matchMedia('(pointer: fine)').matches && !reduced) addEventListener('pointermove', (e) => { parallax.tx = e.clientX / innerWidth * 2 - 1; parallax.ty = e.clientY / innerHeight * 2 - 1; wake(); }, { passive: true });

const top = $('#top'), TONES = [[story, 'scene'], [$('#deal'), 'light'], [calc, 'scene'], [$('#pay'), 'light'], [$('#projects'), 'light'], [$('#report'), 'light'], [$('#faq'), 'light'], [$('#form'), 'dark'], [$('#own'), 'dark'], [$('#contacts'), 'dark']];
function tone() { let t = 'scene'; for (const [e, v] of TONES) if (e.getBoundingClientRect().top <= 36) t = v; if (top.dataset.tone !== t) top.dataset.tone = t; }

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-build]'); if (b) { e.preventDefault(); seek('rewind'); }
  const j = e.target.closest('[data-jump]'); if (j) { e.preventDefault(); seek(j.dataset.jump); }
  const d = e.target.closest('[data-doc]'); if (d) $(`#${d.dataset.doc}`).showModal();
  const p = e.target.closest('[data-home]');
  if (p) { const h = HOMES[p.dataset.home]; setConfig({ area: h.area, floors: h.floors, fac: h.fac, pack: 'full' }); setLift(0); orb.taz = .6; calc.scrollIntoView({ behavior: reduced ? 'auto' : 'smooth' }); $('#area').focus({ preventScroll: true }); }
  if (e.target.closest('.menu a')) menu(false);
});
const burger = $('.burger'), menu = (v) => { $('#menu').classList.toggle('is-open', v); top.classList.toggle('is-open', v); burger.setAttribute('aria-expanded', v); };
burger.addEventListener('click', () => menu(burger.getAttribute('aria-expanded') !== 'true'));
addEventListener('keydown', (e) => { if (e.key === 'Escape') { menu(false); leaveTour(); } });
for (const d of $$('dialog')) d.addEventListener('click', (e) => { if (e.target === d) d.close(); });

const panel = $('#panel'); let queued = null;
panel.addEventListener('input', (e) => {
  const t = e.target, patch = t.id === 'area' ? { area: +t.value } : { [t.name]: t.name === 'floors' ? +t.value : t.value };
  if (!queued) requestAnimationFrame(() => { const p = queued; queued = null; setConfig(p); });
  queued = { ...queued, ...patch };
  if (patch.pack && patch.pack !== 'full' && clock.night() > .3) clock.set(12);
});
const tabs = $$('[role=tab]');
const pickTab = (t) => { tabs.forEach((x) => { const y = x === t; x.setAttribute('aria-selected', y); x.tabIndex = y ? 0 : -1; }); $$('.field').forEach((f) => f.classList.toggle('is-on', f.dataset.field === t.dataset.tab)); };
tabs.forEach((t, i) => { t.tabIndex = i ? -1 : 0; t.addEventListener('click', () => pickTab(t)); t.addEventListener('keydown', (e) => { const d = { ArrowRight: 1, ArrowLeft: -1 }[e.key]; if (d) { const n = tabs[(i + d + 3) % 3]; pickTab(n); n.focus(); } }); });

const liftBtn = $('#lift');
function setLift(v) { orb.lift = v; if (v) { orb.keep = orb.tel; orb.tel = .92; } else if (liftBtn.getAttribute('aria-pressed') === 'true') orb.tel = orb.keep; liftBtn.setAttribute('aria-pressed', !!v); liftBtn.textContent = v ? 'Повернути дах' : 'Зняти дах'; wake(); }
liftBtn.addEventListener('click', () => { if (orb.ex) setLayers(0); setLift(orb.lift ? 0 : 1); });
const layersBtn = $('#layers');
function setLayers(v) { if (v === orb.ex) return; orb.ex = v; if (v) { if (orb.lift) setLift(0); orb.keep = orb.tel; orb.tel = Math.max(orb.tel, .3); } else orb.tel = orb.keep; layersBtn.setAttribute('aria-pressed', !!v); layersBtn.textContent = v ? 'Скласти назад' : 'Розібрати на шари'; wake(); }
layersBtn.addEventListener('click', () => { if (!orb.ex && cfg.pack !== 'full') setConfig({ pack: 'full' }); setLayers(orb.ex ? 0 : 1); $('#hint').classList.add('is-off'); });

let drag = null;
const turn = (dx, dy) => { orb.taz = clamp(orb.taz + dx, -.42, 1.5); orb.tel = clamp(orb.tel + dy, .03, orb.lift ? 1.25 : .75); wake(); };
pad.addEventListener('pointerdown', (e) => { if (e.target.closest('button') || !live) return; drag = [e.clientX, e.clientY]; pad.setPointerCapture(e.pointerId); pad.classList.add('is-drag'); $('#hint').classList.add('is-off'); });
pad.addEventListener('pointermove', (e) => { if (!drag) return; turn(-(e.clientX - drag[0]) * .0058, e.pointerType === 'mouse' ? (e.clientY - drag[1]) * .004 : 0); drag = [e.clientX, e.clientY]; });
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) pad.addEventListener(n, () => { drag = null; pad.classList.remove('is-drag'); });
pad.addEventListener('keydown', (e) => { const d = { ArrowLeft: [-.14, 0], ArrowRight: [.14, 0], ArrowUp: [0, .09], ArrowDown: [0, -.09] }[e.key]; if (d && e.target === pad) { e.preventDefault(); turn(...d); } });
$('#watch').addEventListener('click', () => seek('site'));

// готові проєкти: ціни рахує та сама модель. Картки стоять одразу, а числа дораховуємо по одному, коли сторінка вільна
const HOMES = {
  hut: { name: 'Хатина', area: 72, floors: 1, fac: 'graphite' }, bir: { name: 'Бір', area: 142, floors: 1, fac: 'larch' },
  tower: { name: 'Вежа', area: 184, floors: 2, fac: 'graphite' }, manor: { name: 'Садиба', area: 240, floors: 1, fac: 'white' },
};
$('#projects-list').innerHTML = Object.entries(HOMES).map(([id, h]) => `<li><button class="home" type="button" data-home="${id}"><span class="home__pic"><img src="img/scene/h-${id}.jpg" alt="Дім «${h.name}», ${h.area} м², ${facText(h)}" width="1200" height="750" loading="lazy"></span><span class="home__row"><b>${h.name} ${h.area}</b><i data-price>\u00a0</i></span><span class="home__meta">${h.area}\u00a0м², ${FLOORS[h.floors]}, ${facText(h)}. <span data-weeks>28\u00a0тижнів</span> до ключів.</span><span class="home__go">Відкрити в калькуляторі</span></button></li>`).join('');
const spare = window.requestIdleCallback ? (f) => requestIdleCallback(f, { timeout: 2500 }) : (f) => setTimeout(f, 200);
function priceHomes([id, ...rest] = Object.keys(HOMES)) {
  const e = makeHouse(HOMES[id]).est.pack.full, b = $(`[data-home="${id}"]`);
  b.querySelector('[data-price]').textContent = uah(e.total); b.querySelector('[data-weeks]').textContent = weeksText(e.weeks);
  if (rest.length) spare(() => priceHomes(rest));
}

// форма
const form = $('#lead'), who = $('#name'), phone = $('#phone'), done = $('#done');
const digits = () => phone.value.replace(/\D/g, '').replace(/^38(?=0)/, '');
const mark = (e, ok) => { e.setAttribute('aria-invalid', !ok); $(`#${e.id}-err`).hidden = ok; return ok; };
const checks = [[who, () => mark(who, who.value.trim().length > 1)], [phone, () => mark(phone, /^0\d{9}$/.test(digits()))]];
for (const [e, test] of checks) e.addEventListener('input', () => { if (e.getAttribute('aria-invalid') === 'true') test(); });
form.addEventListener('submit', (e) => {
  e.preventDefault(); const bad = checks.filter(([, test]) => !test()); if (bad.length) return bad[0][0].focus();
  $('#got-name').textContent = who.value.trim(); $('#got-phone').textContent = phone.value.trim(); $('#got-pick').textContent = pickText; const m = $('#msg').value.trim(); $('#got-msg').textContent = m; $('#got-msg').hidden = !m;
  $('#got-time').textContent = new Date().toLocaleTimeString('uk-UA', { hour: '2-digit', minute: '2-digit' }); form.hidden = true; done.hidden = false; done.focus({ preventScroll: innerWidth > 960 });
});
$('#again').addEventListener('click', () => { form.reset(); form.hidden = false; done.hidden = true; who.focus(); });

// ---------------------------------------------------------------- назва й колір компанії
let brand = readBrand();
let tagsReady = false; setTimeout(() => { tagsReady = true; drawTagArt(); }, 3200); // вивіски з'являються на п'ятій секунді відео
function drawTagArt() {
  if (!reel.on || !tagsReady) return; const art = signArt(brand, { area: 142, floors: 1, weeks: weeksText(28) }), put2 = (e, w, h, y, sh) => { e.width = w; e.height = h; e.getContext('2d', { willReadFrequently: true }).drawImage(art, 0, y, 1024, sh, 0, 0, w, h); };
  put2(tagEls.cabin, 768, 192, 0, 256); put2(tagEls.site, 640, 480, 256, 768); const N = house.name, H = N.p[1] + N.s[1] / 2, e = tagEls.snow, g = (e.width = 780, e.height = Math.round(780 * H / N.s[0]), e.getContext('2d', { willReadFrequently: true })), bh = 780 * N.s[1] / N.s[0]; g.fillStyle = '#17130f'; for (const x of [.12, .855]) g.fillRect(780 * x, bh * .8, 20, e.height); g.drawImage(art, 0, 0, 1024, 256, 0, 0, 780, bh); g.fillStyle = 'rgba(12,18,32,.16)'; g.fillRect(0, 0, 780, bh);
}
function drawSign() { try { drawTagArt(); world?.poster(signArt(brand, { area: cfg.area, floors: cfg.floors, weeks: weeksText(house.est.pack.full.weeks) })); dirty = true; } catch {} }
function setBrand(b) { brand = { ...brand, ...b }; paintBrand(brand); fitLogo(); drawSign(); $('#own-link').value = linkFor(brand); wake(); }
$('#own-colors').innerHTML = COLORS.map(([c, n]) => `<label><input type="radio" name="kolir" value="${c}"${c === brand.color ? ' checked' : ''}><span style="--c:#${c}"><em class="sr">${n}</em></span></label>`).join('');
$('#own').addEventListener('input', (e) => { if (e.target.id === 'own-name') setBrand({ name: clean(e.target.value) || OWN }); else if (e.target.name === 'kolir') setBrand({ color: e.target.value }); ownAfter(); });
function ownAfter() { $('#own-after').hidden = brand.name === OWN && brand.color === AMBER && !brand.logo; for (const i of $$('#own-colors input')) i.checked = i.value === brand.color; }
const logoNote = $('#own-logo-note'), logoSaid = logoNote.textContent;
$('#own-logo').addEventListener('change', async (e) => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  try { const logo = await readLogo(f); setBrand({ logo, ...(logo.color && { color: logo.color }) }); logoNote.textContent = 'Готово: логотип уже в шапці, на вивісці та в кошторисі. Файл лишається у вашому браузері.'; $('#own-logo-text').textContent = 'Замінити логотип'; $('#own-logo-off').hidden = false; }
  catch { logoNote.textContent = 'Цей файл не відкрився. Спробуйте PNG, JPG або SVG до 8 МБ.'; } ownAfter();
});
$('#own-logo-off').addEventListener('click', () => { setBrand({ logo: null, color: readBrand().color }); logoNote.textContent = logoSaid; $('#own-logo-text').textContent = 'Додати логотип'; $('#own-logo-off').hidden = true; ownAfter(); $('#own-logo').focus(); });
$('#own-form').addEventListener('submit', (e) => { e.preventDefault(); seek('site', .3); });
if (brand.name !== OWN) { $('#own-name').value = brand.name; $('#own-after').hidden = false; }
/** Довга назва компанії в шапці: зменшуємо літери, а якщо й цього мало, ставимо у два рядки. Обрізаної назви клієнт бачити не має. */
function fitLogo() {
  const e = $('.logo span'); e.style.fontSize = ''; e.classList.remove('is-two'); if (!e.clientWidth) return; let s = parseFloat(getComputedStyle(e).fontSize); const cut = () => e.scrollWidth > e.clientWidth + 1 || (e.classList.contains('is-two') && e.offsetHeight > s * 2.3 + 2);
  if (brand.name.includes(' ') && brand.name.length > 14) while (cut() && s > 17) e.style.fontSize = `${--s}px`; else while (cut() && s > 12) e.style.fontSize = `${s -= .5}px`;
  if (cut()) { e.classList.add('is-two'); while (cut() && s > 12) e.style.fontSize = `${s -= .5}px`; }
}
addEventListener('resize', fitLogo); setBrand({}); document.fonts?.ready.then(() => { fitLogo(); if (live) drawSign(); });

// посилання на свій дім
const say = (e, t) => { const was = e.textContent; e.textContent = t; setTimeout(() => (e.textContent = was), 2200); };
$('#share').addEventListener('click', async (e) => {
  const u = new URL(linkFor(brand)); u.searchParams.set('dim', `${cfg.area}-${cfg.floors}-${cfg.pack}-${cfg.fac}${trim.floor + trim.wall ? `-${trim.floor}${trim.wall}` : ''}`); u.hash = 'calc';
  try { if (coarse && navigator.share) await navigator.share({ title: document.title, text: pickText, url: u.href }); else { await navigator.clipboard.writeText(u.href); say(e.target, 'Посилання скопійовано'); } } catch {}
});

// ---------------------------------------------------------------- лист щоп'ятниці: будь-який тиждень
// Фото знімає та сама сцена, поки її полотна не видно за розділом. Немає 3D: лишається готове фото етапу.
const rep = { el: $('#rep'), week: 8, hot: false, wait: 0, key: '', idle: 0, later: 0, tries: 0, shots: $$('#rep-photos figure') };
function repPack() { const p = house.est.pack[cfg.pack]; return { p, last: p.weeks }; }
/** Стан будівництва на кінець тижня. */
function timeAt(week) { const [s, f] = stageAt(week, repPack().p.stages, house.est.weeks), [a, b] = ST[s]; return a + (b - a) * f; }
function repText() {
  const { p, last } = repPack(), T = timeAt(rep.week), paid = p.stages.reduce((sum, s) => sum + (T >= ST[s][1] - .0015 ? house.est.sum[s] : 0), 0);
  const r = report({ week: rep.week, stages: p.stages, weeks: house.est.weeks, last, q: house.q, laid: laidAt(T, house.q.blocks), paid, total: p.total, sums: house.est.sum, pack: cfg.pack, uah, num, plural, weeksText });
  $('#rep-week').textContent = rep.week; $('#rep-stage').textContent = r.stage; for (const k of ['done', 'next', 'plan', 'money']) $('#rep-' + k).textContent = r[k]; rep.el.setAttribute('aria-valuetext', `Тиждень ${rep.week}, ${r.stage}`);
  rep.el.style.setProperty('--v', `${(rep.week - 1) / (last - 1) * 100}%`);
}
function repHouse() { const { last } = repPack(), was = +rep.el.max; rep.el.max = last; if (was !== last) rep.week = clamp(Math.round(rep.week * last / was), 1, last); rep.el.value = rep.week; $('#rep-last').textContent = last; $('#rep-area').textContent = `${cfg.area}\u00a0м²`; repText(); }
const repSame = () => rep.week === 8 && brand.name === OWN && !brand.logo && sameHome() && cfg.pack === 'full' && trim.floor + trim.wall === 0;
function repStill(i) { const im = rep.shots[0].querySelector('img'), [s] = stageAt(rep.week, repPack().p.stages, house.est.weeks), src = rep.week === 8 && sameHome() ? 'r1' : s; if (!im.src.endsWith(`/${src}.jpg`)) im.src = `img/scene/${src}.jpg`; $('#rep-photos').classList.toggle('is-one', !repSame()); }
/** Три знімки: загальний, згори, зблизька або вже з кімнати. */
function repShoot(all) {
  if (!live || !S.live || !world.deep) { // сцена ще готується: стоїть готове фото етапу, а щойно зможемо, знімаємо своє
    repStill(); clearTimeout(rep.later); if (!show.dead && rep.tries++ < 200) rep.later = setTimeout(() => { if (live && S.live && !mode && !world.deep) world.prep(S); repShoot(true); }, 90); return;
  }
  if (mode) return; clearTimeout(rep.later); const N = world.q.post ? 1200 : 900, T = timeAt(rep.week), was = [view.w, view.h], inside = T > ST.warm[1] + .004;
  try {
    if (!rep.hot) { rep.hot = true; rep.key = ''; } view.w = view.h = N; world.resize(N, N);
    const base = { ...S, T, day: T > ST.roof[1] ? 1.5 : .8, night: 0, hour: 0, sunK: 0, win: 0, lift: 0, ex: 0, bare: 0, eye: 0, board: 0, glow: 1, clear: true, moving: false, calm: true, live: true, sharp: true }, fit = (az, el, box, k = 1) => { const f = fitHouse(az, el, 0, box); return { pos: add(f.o, f.dir, f.D * k), tgt: f.o, fov: f.fov, shift: [f.sx, f.sy] }; };
    const cams = [() => fit(.68, .1, [-.9, .9, -.52, .5]), () => fit(.36, 1.02, [-.9, .9, -.9, .9])];
    cams.push(inside ? () => frameCam(track(LEN), 0) : () => { const x = house.S / 2, z = house.L / 2, d = [.82, .1, .56]; return { pos: [x + d[0] * 9.5, 1.75, z + d[2] * 9.5], tgt: [x - 1.2, 1.7, z - 2.4], fov: 46, shift: [0, 0] }; });
    rep.shots.forEach((fig, i) => {
      if (i && !all) return; const c = fig.lastElementChild, w = N, h = i ? N : Math.round(N * 2 / 3), s = { ...base, cam: cams[i](), eye: i === 2 && inside ? 1 : 0 }; if (inside && i === 2) s.day = 1.62; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
      world.prep(s); world.render(s); if (all) world.render(s); c.getContext('2d').drawImage(world.cv, 0, (N - h) / 2, w, h, 0, 0, w, h); fig.classList.add('is-on');
    });
    $('#rep-photos').classList.remove('is-one');
  } catch (e) { console.warn(e); }
  [view.w, view.h] = was;
}
/** Полотно знову потрібне головній сцені. */
function repCool() { if (!rep.hot) return; rep.hot = false; clearTimeout(rep.idle); S.moving = false; size(); }
function repDraw(all) {
  if (!all) { if (rep.wait) return; rep.wait = requestAnimationFrame(() => { rep.wait = 0; repShoot(false); }); }
  clearTimeout(rep.idle); rep.tries = 0; rep.idle = setTimeout(() => { repShoot(true); rep.idle = setTimeout(() => { if (!mode && world?.deep) repShoot(true); }, 600); }, all ? 0 : 140);
}
rep.el.addEventListener('input', () => { rep.week = +rep.el.value; repText(); repDraw(false); });
new IntersectionObserver((e) => { if (!e.at(-1).isIntersecting) return; repHouse(); const key = `${pickText}|${brand.name}|${brand.color}|${!!brand.logo}|${rep.week}`; if (key === rep.key || (repSame() && !rep.shots[0].classList.contains('is-on'))) return; rep.key = key; repDraw(true); }, { rootMargin: '-80px 0px' }).observe($('#report'));
new IntersectionObserver((e) => root.classList.toggle('in-report', e.at(-1).isIntersecting), { rootMargin: '-45% 0px -10%' }).observe($('#report'));

// ---------------------------------------------------------------- кошторис у PDF
/** Знімок дому з калькулятора: окремий кадр під розмір аркуша, екран цього не бачить. */
async function houseShot() {
  if (live && S.live && !world.busy?.()) try {
    const was = [view.w, view.h, world.w, world.h], c = document.createElement('canvas'), W = c.width = 1654, H = c.height = 800; view.w = W; view.h = H;
    const f = fitHouse(.52, .13, 0, [-.86, .86, -.80, .74]); world.resize(W, H); const s = { ...S, T: PACK[cfg.pack].T, lift: 0, ex: 0, bare: 0, eye: 0, board: 0, moving: false, calm: true, cam: { pos: add(f.o, f.dir, f.D), tgt: f.o, fov: f.fov, shift: [f.sx, f.sy] } };
    if (mode !== 'calc') Object.assign(s, { day: 1.62, night: 0, win: 0, sunK: 0, glow: 1, clear: true }); world.render(s); world.render(s); c.getContext('2d').drawImage(world.cv, 0, 0); [view.w, view.h] = was; world.resize(was[2], was[3]); world.render(S); dirty = true; return c;
  } catch (e) { console.warn(e); size(); }
  return houseStill();
}
/** Готове фото схожого дому: коли живої сцени ще немає. */
async function houseStill() {
  const i = new Image(); i.src = `img/scene/${cfg.pack === 'box' ? 'roof' : cfg.pack === 'warm' ? 'warm' : 'h-' + (cfg.floors > 1 ? 'tower' : cfg.area > 200 ? 'manor' : cfg.area < 100 ? 'hut' : 'bir')}.jpg`; try { await i.decode(); return i; } catch { return null; }
}
const paperEl = $('#paper'); let paperFile = null;
async function paperOf(take) {
  const p = house.est.pack[cfg.pack], q = house.q, box = cfg.pack === 'box', full = cfg.pack === 'full', shot = await take(); try { await Promise.all([400, 600, 700].map((w) => document.fonts.load(`${w} 40px Finlandica`, 'Дім 142'))); } catch {}
  const title = `Дім ${cfg.area}\u00a0м², ${PACK[cfg.pack].name}`, sub = [FLOORS[cfg.floors], box ? '' : facText(cfg), `${num(house.S)} × ${num(house.L)}\u00a0м по осях${house.wing ? ' і крило' : ''}`].filter(Boolean).join(', ');
  const volumes = [['Плита', `${num(q.slab)}\u00a0м²`], ['Бетон', `${num(q.concrete)}\u00a0м³`], ['Газоблок', `${num(q.blocks)}\u00a0шт.`], ['Крокви', `${num(q.rafters)}\u00a0шт.`], ['Покрівля', `${num(q.roof)}\u00a0м²`]];
  if (!box) volumes.push(['Вікна й вітраж', `${num(q.glass)}\u00a0м²`], ['Фасад', `${num(q.fac + q.fac2)}\u00a0м²`]); if (full) volumes.push(['Кімнат', num(q.rooms)]);
  return Object.assign(drawPaper({ brand, shot, title, sub, facts: [[uah(p.total), 'разом'], [weeksText(p.weeks), box || !full ? 'будівництва' : 'до ключів'], [`${num(p.m2)}\u00a0грн`, 'за квадратний метр']],
    stages: p.stages.map((s) => ({ name: NAMES[s], when: rangeText(s), v: house.est.sum[s], sum: uah(house.est.sum[s]) })), volumes,
    notes: ['Земля, меблі, благоустрій і зовнішні мережі в розрахунок не входять. Остаточну суму фіксуємо в договорі після виїзду на ділянку.', 'Це демонстрація: компанія вигадана або підставлена для прикладу, ціни умовні.'], link: location.host + location.pathname.replace(/index\.html$/, '') }), { heading: `${title}. ${brand.name}` });
}
async function openPaper() {
  const sheet = await paperOf(houseShot);
  sheet.setAttribute('role', 'img'); sheet.setAttribute('aria-label', `Кошторис: ${pickText}`); $('#paper-page').replaceChildren(sheet); paperEl.showModal(); $('#paper-page').scrollTop = 0;
  const name = `Кошторис, дім ${cfg.area} м².pdf`; paperFile = new File([await makePdf(sheet, sheet.heading)], name, { type: 'application/pdf' });
  let can = false; try { can = coarse && navigator.canShare?.({ files: [paperFile] }); } catch {} $('#paper-send').hidden = !can;
}
// у розділі про договір лежить той самий кошторис, зменшений: малюємо, коли до нього доходять, і щоразу як змінився дім чи назва
let paperKey = '';
async function thumb() {
  const key = `${pickText}|${brand.name}|${brand.color}|${!!brand.logo}`; if (key === paperKey) return; paperKey = key; const s = await paperOf(houseStill), c = $('#deal-paper canvas'), g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(s, 0, 0, c.width, c.height); $('#deal-paper').classList.add('is-on');
}
new IntersectionObserver((e) => { if (e.at(-1).isIntersecting) spare(() => thumb().catch(console.warn)); }, { rootMargin: '500px 0px' }).observe($('#deal-paper'));
for (const b of $$('[data-paper]')) b.addEventListener('click', () => { if (b.disabled) return; b.disabled = true; openPaper().catch(console.warn).finally(() => (b.disabled = false)); });
$('#paper-close').addEventListener('click', () => paperEl.close()); paperEl.addEventListener('close', () => { $('#paper-page').textContent = ''; paperFile = null; });
$('#paper-get').addEventListener('click', () => { if (!paperFile) return; const a = document.createElement('a'), u = URL.createObjectURL(paperFile); a.href = u; a.download = paperFile.name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 60000); say($('#paper-get'), 'Збережено'); });
$('#paper-send').addEventListener('click', async () => { try { await navigator.share({ files: [paperFile], title: paperFile.name }); } catch {} });

$('#own-copy').addEventListener('click', async (e) => { try { await navigator.clipboard.writeText($('#own-link').value); say(e.target, 'Скопійовано'); } catch { $('#own-link').select(); } });
if (shared) { trim.floor = +(shared[5] || 0); trim.wall = +(shared[6] || 0); for (const k of ['floor', 'wall']) { const i = $(`#trim input[name=${k}][value="${trim[k]}"]`); if (i) i.checked = true; } Object.assign(cfg, { area: clamp(+shared[1], 60, 300), floors: +shared[2], pack: shared[3], fac: shared[4] }); if (cfg.area < 100) cfg.floors = 1; house = makeHouse(cfg); T2 = PACK[cfg.pack].T; }

// ---------------------------------------------------------------- старт
// після оновлення сторінка починається спочатку, зі вступу, а не з місця, де її лишили
if (!location.hash) { history.scrollRestoration = 'manual'; if (scrollY) scrollTo({ top: 0, behavior: 'instant' }); }
addEventListener('scroll', () => { if (scrollY > innerHeight * .35) ignite(); }, { passive: true });
buildLine(); fillNumbers(); fillCalc(); tone(); size(); stepStory(0); togglePlan(story.getBoundingClientRect().bottom, innerHeight);
requestAnimationFrame(frame);
// поки йде відео, сцену не чіпаємо: вона почне вантажитись у кінці або щойно людина піде далі
const begin = () => { if (!reel.on) ignite(); setTimeout(() => spare(() => priceHomes()), reel.on ? 3600 : 900); };
requestAnimationFrame(() => setTimeout(begin, 30));
