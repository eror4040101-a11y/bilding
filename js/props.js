// Меблі на відеокарті: мікротекстури, картинки, моделі у двох густотах, відбір видимого й малювання.
// Самі моделі рахує майстерня (forge.js) в окремому потоці, тут їх лише переносимо у відеопам'ять.

import { movable } from './kit.js';
import { LAYERS, patternFS, NORMAL_FS, PATTERN_VS, matTable, NMAT, MSTRIDE } from './surfaces.js';

const F = 20, TILE = 96, ATW = 16, ATH = 8;
/** Плитка дуба вчетверо довша, ніж ширша: рельєф має це знати. */
const ASPECT = { oak: 4, bark: 2, split: 4 };

/** Майстри в окремих потоках. Кожен має щонайбільше два замовлення, готове складають у out. */
class Crew {
  constructor(n) { this.max = n; this.all = []; this.out = []; this.jobs = new Map(); this.id = 0; this.local = null; }
  get text() { return document.getElementById('forge')?.textContent.trim(); }
  hire() {
    const s = this.text, w = s ? new Worker(this.url ||= URL.createObjectURL(new Blob([s], { type: 'text/javascript' }))) : new Worker(new URL('./forge.js', import.meta.url), { type: 'module' });
    w.load = 0; w.onmessage = (e) => { const j = this.jobs.get(e.data.id); w.load--; this.jobs.delete(e.data.id); if (!e.data.fail) this.out.push([j, e.data]); else if (j.art) this.load(() => this.out.push([j, this.local(j)])); else this.fall(j); };
    // вище: старі айфони не малюють поза сторінкою, тож сам аркуш картинок робимо тут
    w.onerror = (e) => { e.preventDefault?.(); this.fall(); };
    this.all.push(w); return w;
  }
  /** Потоків немає або щось пішло не так: решту рахуємо на сторінці, по одній речі за кадр. */
  fall(j) {
    if (this.dead) return; const left = [...this.jobs.values()]; if (j) left.push(j); this.stop(); this.back = left; this.solo = true; this.load();
  }
  /** Код майстерні на самій сторінці. */
  load(then = () => {}) {
    if (this.local) return then(); const s = this.text; if (!s) { import(String(new URL('./forge.js', import.meta.url))).then((m) => { this.local = m.forge; then(); }); return; }
    const e = document.createElement('script'); e.textContent = s; document.head.append(e); e.remove(); this.local = self.__forge; then();
  }
  get free() { return this.solo ? !!this.local && !this.out.length : this.all.length < this.max || this.all.some((w) => w.load < 2); }
  give(j) {
    j.id = ++this.id; if (this.solo) { this.out.push([j, this.local(j)]); return; }
    clearTimeout(this.nap); this.nap = 0; let w = this.all.find((x) => !x.load); if (!w && this.all.length < this.max) try { w = this.hire(); } catch { this.jobs.set(j.id, j); this.fall(); return; } w ||= this.all.find((x) => x.load < 2);
    w.load++; this.jobs.set(j.id, j); w.postMessage(j);
  }
  /** Роботи немає: за пів хвилини відпускаємо потоки, вони тримають пам'ять. */
  rest() { if (!this.nap && !this.jobs.size && this.all.length) this.nap = setTimeout(() => { this.nap = 0; if (!this.jobs.size) this.stop(); }, 30000); }
  stop() { clearTimeout(this.nap); this.nap = 0; for (const w of this.all) { w.onmessage = w.onerror = null; w.terminate(); } this.all = []; this.jobs.clear(); }
}

export class Props {
  constructor(world) {
    this.w = world; const gl = this.gl = world.gl, q = world.q; this.models = new Map(); this.groups = []; this.queue = []; this.done = false; this.once = false; this.tiles = Array(ATW * ATH).fill(null); this.q = q.mesh; this.crew = new Crew(q.crew);
    // таблиця матеріалів
    this.mats = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.mats); gl.bufferData(gl.UNIFORM_BUFFER, matTable(), gl.STATIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.mats);
    this.size = NMAT * MSTRIDE;
    // мікротекстури: окрема маленька програма на матеріал, компілюються паралельно
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), n = this.n = q.tex;
    this.pat = LAYERS.map((name, i) => ({ name, i })); this.norm = {}; this.left = LAYERS.length;
    this.tDet = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tDet); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, LAYERS.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, q.hq ? (q.post ? 12 : 4) : 2);
    if (!q.post) { // поки малюнок не доїхав, поверхня просто гладенька
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.clearColor(.502, .502, 1, .45); for (let l = 0; l <= Math.log2(n); l++) for (let i = 0; i < LAYERS.length; i++) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tDet, l, i); gl.clear(gl.COLOR_BUFFER_BIT); } gl.clearColor(0, 0, 0, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(f);
    }
    // картинки: спершу сіра заглушка, потім аркуш
    this.tArt = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tArt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 195, 185, 255])); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, q.hq ? 8 : 2);
    // тіні на підлозі: аркуш із плиток
    this.tDec = gl.createTexture(); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.tDec); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, ATW * TILE, ATH * TILE); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.inst = gl.createBuffer(); this.spot = gl.createBuffer(); this.quad = world.buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); this.cells = []; this.spots = []; this.jobs = []; gl.bindVertexArray(null);
  }

  /** Чи вже можна показувати: мікротекстури готові й усі моделі дому мають хоч простий варіант. */
  get ready() { return (this.done || !this.w.q.post) && !this.queue.some((e) => !e.lod[1]); }

  // ---- підготовка
  make(fs) { const gl = this.gl, p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, PATTERN_VS], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p); return { p, sh }; }
  /** Мікротекстури як окремі завдання для загальної черги (world.later): спершу рельєф, тоді 24 малюнки. */
  tasks() { return [{ make: () => Object.assign(this.norm, this.make(NORMAL_FS)), ok: () => { this.check(this.norm); this.norm.ok = 1; } }, ...this.pat.map((P) => ({ make: () => Object.assign(P, this.make(patternFS(P.name))), when: () => this.norm.ok, ok: () => this.bakeOne(P) }))]; }
  bakeOne(P) {
    const gl = this.gl, n = this.n; this.check(P); if (!this.tmp) { this.tmp = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tmp); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); this.fb = gl.createFramebuffer(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.w.empty);
    gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tmp, 0); gl.useProgram(P.p); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tDet, 0, P.i); gl.bindTexture(gl.TEXTURE_2D, this.tmp); gl.useProgram(this.norm.p); const u = (s) => gl.getUniformLocation(this.norm.p, s); gl.uniform1i(u('uTex'), 4); gl.uniform1f(u('uE'), 1 / n); gl.uniform1f(u('uA'), ASPECT[P.name] || 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
    P.sh.forEach((s) => gl.deleteShader(s)); gl.deleteProgram(P.p); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null);
    if (!this.w.q.post && this.left > 1) { gl.activeTexture(gl.TEXTURE7); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); }
    if (!--this.left) { gl.activeTexture(gl.TEXTURE7); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.deleteTexture(this.tmp); gl.deleteFramebuffer(this.fb); this.done = true; }
  }
  check(P) { const gl = this.gl; if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error(`${P.name || 'normal'}: ${P.sh.map((s) => gl.getShaderInfoLog(s)).join(' ')}`); }
  /** Аркуш картинок приїхав із майстерні. */
  hang(r) { const gl = this.gl; gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tArt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, r.size, r.size, 0, gl.RGBA, gl.UNSIGNED_BYTE, r.art); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); }
  /** Пляма тіні займає плитку на спільному аркуші. Коли вільних немає, забираємо в речі, якої зараз у домі немає. */
  shade(e) {
    const g = e.g; if (!g || e.dec) return; let t = this.tiles.indexOf(null); if (t < 0) t = this.tiles.findIndex((x) => x.used !== this.now); if (t < 0) return; if (this.tiles[t]) this.tiles[t].dec = null; this.tiles[t] = e;
    const gl = this.gl, x = t % ATW, y = Math.floor(t / ATW), p = .5 / TILE; gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.tDec); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, x * TILE, y * TILE, TILE, TILE, gl.RED, gl.UNSIGNED_BYTE, g.px); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
    e.dec = { r: [g.x, g.z, g.w, g.d], t: [(x + p) / ATW, (y + p) / ATH, (1 - 2 * p) / ATW, (1 - 2 * p) / ATH] };
  }
  /** Готова модель: буфери у відеопам'яті. */
  take(e, l, r) {
    const gl = this.gl; if (r.none) { console.warn('немає моделі', r.none); this.cells = this.cells.filter((x) => x.e !== e); this.queue = this.queue.filter((x) => x !== e); return; } if (!e.lo) { e.lo = r.lo; e.hi = r.hi; } if (r.g) { e.g = r.g; this.shade(e); }
    gl.bindVertexArray(null); const wide = r.i.BYTES_PER_ELEMENT; e.lod[l] = { vb: this.w.buf(r.v), ib: this.w.buf(r.i, gl.ELEMENT_ARRAY_BUFFER), n: r.n, k: r.k, type: wide === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, b: wide, holes: r.holes ? 1 : 0 }; this.fresh = this.stale = true;
  }

  /** Розставляння цього дому. list: [{ m, a, p, s, q, t0, t1, drop, g, art, tint, wall, pad }], rooms: межі кімнат */
  set(list, rooms = []) {
    const gl = this.gl, by = new Map(), now = this.now = performance.now();
    for (const p of list) { const key = p.m + JSON.stringify(p.a || 0); let g = by.get(key); if (!g) { let e = this.models.get(key); if (!e) this.models.set(key, e = { name: p.m, args: p.a || {}, key, lod: [null, null], ask: [false, false], wall: !!p.wall, pad: p.pad, used: 0 }); by.set(key, g = { e, it: [], cell: new Map() }); } g.it.push(p); }
    this.groups = [...by.values()]; for (const g of this.groups) g.e.used = now;
    for (const x of this.cells) for (const v of x.v) if (v) gl.deleteVertexArray(v); this.cells = [];
    // пакет: однакові речі в одній кімнаті. Двері належать обом кімнатам, між якими стоять
    for (const g of this.groups) { this.shade(g.e); g.it.forEach((p, i) => { const r = this.where(p, rooms), k = r ? r.join() : 'о' + Math.round(p.p[0] / 7) + ',' + Math.round(p.p[2] / 7); let x = g.cell.get(k); if (!x) { g.cell.set(k, x = { e: g.e, k, own: movable(g.e.name), in: r, d: [], n: 0, v: [null, null], s: null }); this.cells.push(x); } x.n++; x.d.push(...p.p, p.t0, ...p.s, p.t1, ...p.q, p.drop, p.g, p.art || 0, p.seed ?? (i * .618 % 1), ...(p.tint || [1, 1, 1]), p.dec ?? 1); }); }
    const all = new Float32Array(this.cells.reduce((s, x) => s + x.d.length, 0)); let o = 0; for (const x of this.cells) { x.o = o * 4; all.set(x.d, o); o += x.d.length; } gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
    this.queue = this.groups.map((g) => g.e).filter((e) => !e.lod[1] || !e.lod[0]); this.fresh = this.stale = true;
    // давно не потрібні варіанти прибираємо
    if (this.models.size > 260) for (const [k, e] of this.models) if (e.used !== now && !e.ask.some((a, i) => a && !e.lod[i])) { if (e.dec) this.tiles[this.tiles.indexOf(e)] = null; for (const l of e.lod) if (l) { gl.deleteBuffer(l.vb); gl.deleteBuffer(l.ib); } this.models.delete(k); if (this.models.size < 180) break; }
  }
  /** У яких кімнатах стоїть річ. null: надворі. */
  where(p, rooms) {
    const at = (m) => { const o = []; rooms.forEach((r, i) => { if (p.p[0] > r.a[0] - m && p.p[0] < r.b[0] + m && p.p[2] > r.a[2] - m && p.p[2] < r.b[2] + m && p.p[1] > r.a[1] - .35 && p.p[1] < r.b[1] + .35) o.push(i); }); return o; };
    const o = at(p.m === 'door' ? .45 : .06); if (o.length) return o; const w = at(.45); return w.length ? w : null;
  }
  /** Порція роботи на кадр: забрати готове з майстерні (не довше ms мілісекунд) і замовити далі. */
  step(ms) {
    const c = this.crew, t = performance.now(); let did = false;
    while (c.out.length && (!did || performance.now() - t < ms)) { const [j, r] = c.out.shift(); if (r.art) this.hang(r); else this.take(j.e, j.l, r); did = true; }
    if (c.back) { for (const j of c.back) if (j.e) j.e.ask[j.l] = false; else this.asked = false; c.back = null; }
    if (did) this.queue = this.queue.filter((e) => !e.lod[0] || !e.lod[1]);
    this.order(); this.once ||= this.ready; return did;
  }
  /** Спершу прості варіанти всього дому, тоді картинки, тоді детальні. */
  order() {
    const c = this.crew, ask = (l) => { for (const e of this.queue) { if (e.lod[l] || e.ask[l]) continue; if (!c.free) return false; e.ask[l] = true; const j = { m: e.name, args: e.args, l, q: this.q[l], wall: e.wall, tile: l && !e.wall ? TILE : 0, pad: e.pad || .28 }; c.give(j); j.e = e; } return true; };
    if (!ask(1)) return; if (!this.asked) { if (!c.free) return; this.asked = true; c.give({ art: this.w.q.art }); } if (ask(0)) c.rest();
  }

  // ---- малювання
  /** Куля навколо пакета: середина, радіус; окремо розмір самої речі. Рахується, щойно відома модель. */
  bound(x) {
    const { lo, hi } = x.e, m = lo.map((v, i) => (v + hi[i]) / 2), r = Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, a = [1e9, 1e9, 1e9], b = [-1e9, -1e9, -1e9], C = []; let k = 0;
    for (let i = 0; i < x.n; i++) { const o = i * F, d = x.d, X = m[0] * d[o + 4], Y = m[1] * d[o + 5], Z = m[2] * d[o + 6], qx = d[o + 8], qy = d[o + 9], qz = d[o + 10], qw = d[o + 11], tx = 2 * (qy * Z - qz * Y), ty = 2 * (qz * X - qx * Z), tz = 2 * (qx * Y - qy * X), p = [d[o] + X + qw * tx + qy * tz - qz * ty, d[o + 1] + Y + qw * ty + qz * tx - qx * tz, d[o + 2] + Z + qw * tz + qx * ty - qy * tx]; C.push(p); k = Math.max(k, d[o + 4], d[o + 5], d[o + 6]); p.forEach((v, j) => { a[j] = Math.min(a[j], v); b[j] = Math.max(b[j], v); }); }
    const c = a.map((v, i) => (v + b[i]) / 2), wide = Math.max(...C.map((p) => Math.hypot(p[0] - c[0], p[1] - c[1], p[2] - c[2]))); x.s = { c, r, one: r * k, near: r * k + .75, wide };
  }
  /** Що потрапляє в кадр і з якою густотою. planes: площини піраміди видимості; seen: видимі кімнати (або null); min: дрібніше за цю частку екрана не малюємо. */
  collect(cam, planes, tan, { lod = 1, seen = null, min = 0 } = {}) {
    const J = this.jobs = []; let tris = 0;
    next: for (const x of this.cells) {
      const e = x.e; if (!e.lo || (x.own && this.w.bare === 1) || (seen && x.in && !x.in.some((i) => seen[i]))) continue; if (!x.s) this.bound(x); const { c, r, one, near, wide } = x.s;
      for (const p of planes) if (p[0] * c[0] + p[1] * c[1] + p[2] * c[2] + p[3] < -near - wide) continue next;
      const z = Math.hypot(c[0] - cam[0], c[1] - cam[1], c[2] - cam[2]) - wide - near * .6; if (min && one < min * tan * Math.max(z, .1)) continue;
      const l = z * tan * 1.8 < (3.2 + r * 3.4) * lod && e.lod[0] ? 0 : e.lod[1] ? 1 : 0, m = e.lod[l]; if (!m) continue; J.push({ x, m, l, z }); tris += m.n / 3 * x.n;
    }
    J.sort((a, b) => a.z - b.z); this.tris = tris;
  }
  /** Модель разом зі своїми місцями: далі малюється одним викликом. */
  vao(x, l) {
    if (x.v[l]) return x.v[l]; const gl = this.gl, m = x.e.lod[l], v = x.v[l] = gl.createVertexArray(), A = (loc, n, type, norm, off) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 32, off); }; gl.bindVertexArray(v);
    gl.bindBuffer(gl.ARRAY_BUFFER, m.vb); A(0, 3, gl.FLOAT, false, 0); A(1, 4, gl.BYTE, true, 12); A(2, 2, gl.FLOAT, false, 16); A(3, 4, gl.UNSIGNED_BYTE, true, 24); A(4, 4, gl.UNSIGNED_BYTE, false, 28); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, m.ib);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); for (let i = 0; i < 5; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, F * 4, x.o + i * 16); gl.vertexAttribDivisor(5 + i, 1); } return v;
  }
  /** part: 0 суцільні, 1 з прорізами, без нього всі. */
  draw(part) { const gl = this.gl; for (const { x, m, l } of this.jobs) { if (!m.n || (part !== undefined && m.holes !== part)) continue; gl.bindVertexArray(this.vao(x, l)); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.type, 0, x.n); } }
  drawClear() { const gl = this.gl; for (const { x, m, l } of this.jobs) { if (!m.k) continue; gl.bindVertexArray(this.vao(x, l)); gl.drawElementsInstanced(gl.TRIANGLES, m.k, m.type, m.n * m.b, x.n); } }
  get hasClear() { return this.jobs.some((j) => j.m.k); }
  /** Плями тіней: усі з однієї кімнати одним викликом. */
  drawDecals(seen, yard) {
    const gl = this.gl;
    if (this.stale) { // зʼявились нові моделі або інший дім
      this.stale = false; for (const s of this.spots) gl.deleteVertexArray(s.v); this.spots = []; const by = new Map(); for (const x of this.cells) if (x.e.dec) { let s = by.get(x.k); if (!s) by.set(x.k, s = { in: x.in, a: [] }); for (let i = 0; i < x.n; i++) s.a.push(...x.d.slice(i * F, i * F + F), ...x.e.dec.r, ...x.e.dec.t); }
      const L = [...by.values()], all = new Float32Array(L.reduce((n, s) => n + s.a.length, 0)); let o = 0; for (const s of L) { s.o = o * 4; s.n = s.a.length / 28; all.set(s.a, o); o += s.a.length; } gl.bindVertexArray(null); gl.bindBuffer(gl.ARRAY_BUFFER, this.spot); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW);
      for (const s of L) { s.v = gl.createVertexArray(); gl.bindVertexArray(s.v); gl.bindBuffer(gl.ARRAY_BUFFER, this.quad); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 8, 0); gl.bindBuffer(gl.ARRAY_BUFFER, this.spot); for (let i = 0; i < 7; i++) { gl.enableVertexAttribArray(5 + i); gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, 112, s.o + i * 16); gl.vertexAttribDivisor(5 + i, 1); } delete s.a; } this.spots = L;
    }
    for (const s of this.spots) { if (s.in && (yard || (seen && !s.in.some((i) => seen[i])))) continue; gl.bindVertexArray(s.v); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, s.n); }
  }
  /** Усі меблі для карти тіней, у простому варіанті. */
  drawShadow() { const gl = this.gl; for (const x of this.cells) { const l = x.e.lod[1] ? 1 : x.e.lod[0] ? 0 : -1; if (l < 0 || (x.own && this.w.bare === 1)) continue; const m = x.e.lod[l]; gl.bindVertexArray(this.vao(x, l)); gl.drawElementsInstanced(gl.TRIANGLES, m.n, m.type, 0, x.n); } this.fresh = false; }
  dispose() { this.crew.dead = true; this.crew.stop(); }
}

/** Які кімнати зараз видно: відеокарта каже, чи проглядає бодай піксель кімнати крізь двері й вікна. Меблі закритих кімнат телефон не малює. */
export class Sight {
  constructor(world) { this.w = world; this.r = []; this.list = null; }
  set(rooms) { const gl = this.w.gl; for (const r of this.r) if (r.q) gl.deleteQuery(r.q); this.r = rooms.map((s) => ({ s, q: null, miss: 0 })); this.list = null; }
  /** Відповіді на попередні запитання. eye: кімната, де стоїмо, видима завжди. */
  read(eye) {
    const gl = this.w.gl; for (const r of this.r) if (r.q && gl.getQueryParameter(r.q, gl.QUERY_RESULT_AVAILABLE)) { r.miss = gl.getQueryParameter(r.q, gl.QUERY_RESULT) ? 0 : r.miss + 1; gl.deleteQuery(r.q); r.q = null; }
    return (this.list = this.r.map((r) => r.miss < 2 || (eye[0] > r.s.a[0] - .5 && eye[0] < r.s.b[0] + .5 && eye[2] > r.s.a[2] - .5 && eye[2] < r.s.b[2] + .5 && eye[1] > r.s.a[1] - .6 && eye[1] < r.s.b[1] + .6)));
  }
  /** Після проходу глибини стін: коробка кожної кімнати, без кольору й без запису глибини. */
  ask() {
    const gl = this.w.gl, P = this.w.use('cell'); gl.bindVertexArray(this.w.empty); gl.depthMask(false);
    for (const r of this.r) { if (r.q) continue; const { a, b } = r.s, e = .04; gl.uniform3f(P.u('uA'), a[0] + e, a[1] + e, a[2] + e); gl.uniform3f(P.u('uB'), b[0] - e, b[1] - e, b[2] - e); r.q = gl.createQuery(); gl.beginQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE, r.q); gl.drawArrays(gl.TRIANGLES, 0, 36); gl.endQuery(gl.ANY_SAMPLES_PASSED_CONSERVATIVE); }
    gl.depthMask(true);
  }
}
