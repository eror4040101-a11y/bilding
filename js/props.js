// Меблі на відеокарті: мікротекстури, картинки, моделі у двох густотах, відбір видимого й малювання.
// Усе готується частинами між кадрами, щоб сторінка не завмирала.

import { Mesh } from './mesh.js';
import { MODELS } from './models.js';
import { MODELS2 } from './models2.js';
import { LAYERS, patternFS, NORMAL_FS, PATTERN_VS, matTable, NMAT, MSTRIDE } from './surfaces.js';
import { drawArt } from './art.js';

const ALL = { ...MODELS, ...MODELS2 }, F = 20, TILE = 96, ATW = 16, ATH = 8;
/** Плитка дуба вчетверо довша, ніж ширша: рельєф має це знати. */
const ASPECT = { oak: 4, bark: 2, split: 4 };

export class Props {
  constructor(world) {
    this.w = world; const gl = this.gl = world.gl, q = world.q; this.models = new Map(); this.groups = []; this.queue = []; this.done = false; this.tile = 0; this.q = q.mesh;
    // таблиця матеріалів
    this.mats = gl.createBuffer(); gl.bindBuffer(gl.UNIFORM_BUFFER, this.mats); gl.bufferData(gl.UNIFORM_BUFFER, matTable(), gl.STATIC_DRAW); gl.bindBufferBase(gl.UNIFORM_BUFFER, 1, this.mats);
    this.size = NMAT * MSTRIDE;
    // мікротекстури: окрема маленька програма на матеріал, компілюються паралельно
    const an = gl.getExtension('EXT_texture_filter_anisotropic'), n = this.n = q.tex;
    const mk = (fs) => { const p = gl.createProgram(), sh = [[gl.VERTEX_SHADER, PATTERN_VS], [gl.FRAGMENT_SHADER, fs]].map(([t, s]) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); gl.attachShader(p, x); return x; }); gl.linkProgram(p); return { p, sh }; };
    this.pat = LAYERS.map((name, i) => ({ name, i, ...mk(patternFS(name)) })); this.norm = mk(NORMAL_FS);
    this.tDet = gl.createTexture(); gl.activeTexture(gl.TEXTURE7); gl.bindTexture(gl.TEXTURE_2D_ARRAY, this.tDet); gl.texStorage3D(gl.TEXTURE_2D_ARRAY, Math.log2(n) + 1, gl.RGBA8, n, n, LAYERS.length);
    gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR); if (an) gl.texParameterf(gl.TEXTURE_2D_ARRAY, an.TEXTURE_MAX_ANISOTROPY_EXT, q.hq ? (q.post ? 12 : 4) : 2);
    // картинки: спершу сіра заглушка, потім аркуш
    this.tArt = gl.createTexture(); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tArt); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array([200, 195, 185, 255])); if (an) gl.texParameterf(gl.TEXTURE_2D, an.TEXTURE_MAX_ANISOTROPY_EXT, q.hq ? 8 : 2);
    // тіні на підлозі: аркуш із плиток
    this.tDec = gl.createTexture(); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.tDec); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.R8, ATW * TILE, ATH * TILE); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, p, v);
    this.inst = gl.createBuffer(); this.sInst = gl.createBuffer(); this.data = new Float32Array(F * 512); this.jobs = [];
    this.dVao = gl.createVertexArray(); gl.bindVertexArray(this.dVao); world.buf(new Float32Array([0, 0, 1, 0, 0, 1, 1, 1])); world.attr(0, 2, 2, 0); for (let i = 5; i < 10; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
  }

  /** Чи вже можна показувати: мікротекстури готові й усі моделі дому мають хоч простий варіант. */
  get ready() { return this.done && !this.queue.some((e) => !e.lod[1]); }

  // ---- підготовка
  bakeStep() {
    const gl = this.gl, par = this.w.par, ok = (P) => !par || gl.getProgramParameter(P.p, par.COMPLETION_STATUS_KHR);
    if (this.done) return false; if (!this.norm.ok) { if (!ok(this.norm)) return true; this.check(this.norm); this.norm.ok = 1; }
    const n = this.n, t = performance.now(); if (!this.tmp) { this.tmp = gl.createTexture(); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.tmp); gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, n, n); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); this.fb = gl.createFramebuffer(); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, n, n); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(this.w.empty); let left = 0;
    for (const P of this.pat) {
      if (P.ok) continue; if (!ok(P) || performance.now() - t > 9) { left++; continue; } this.check(P); P.ok = 1;
      gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, this.tmp, 0); gl.useProgram(P.p); gl.drawArrays(gl.TRIANGLES, 0, 3);
      gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.tDet, 0, P.i); gl.bindTexture(gl.TEXTURE_2D, this.tmp); gl.useProgram(this.norm.p); const u = (s) => gl.getUniformLocation(this.norm.p, s); gl.uniform1i(u('uTex'), 4); gl.uniform1f(u('uE'), 1 / n); gl.uniform1f(u('uA'), ASPECT[P.name] || 1); gl.drawArrays(gl.TRIANGLES, 0, 3);
      P.sh.forEach((s) => gl.deleteShader(s)); gl.deleteProgram(P.p);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, null);
    if (!left) { gl.activeTexture(gl.TEXTURE7); gl.generateMipmap(gl.TEXTURE_2D_ARRAY); gl.deleteTexture(this.tmp); gl.deleteFramebuffer(this.fb); this.done = true; }
    return true;
  }
  check(P) { const gl = this.gl; if (!gl.getProgramParameter(P.p, gl.LINK_STATUS)) throw new Error(`${P.name || 'normal'}: ${P.sh.map((s) => gl.getShaderInfoLog(s)).join(' ')}`); }
  artStep() {
    const gl = this.gl, c = drawArt(this.w.q.art); gl.activeTexture(gl.TEXTURE8); gl.bindTexture(gl.TEXTURE_2D, this.tArt); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE); c.width = c.height = 1; this.art = true;
  }
  /** Одна модель в одній густоті: сітка, затінення, буфери. */
  build(e, l) {
    const gl = this.gl, m = new Mesh(this.q[l]); ALL[e.name](m, e.args); m.bake({ res: l ? 40 : 64, floor: e.wall ? 0 : 1 });
    if (!e.lod[0] && !e.lod[1]) { e.lo = m.lo; e.hi = m.hi; if (!e.wall && this.tile < ATW * ATH) { const g = m.ground(TILE, e.pad || .28), t = this.tile++, x = t % ATW, y = Math.floor(t / ATW); gl.activeTexture(gl.TEXTURE14); gl.bindTexture(gl.TEXTURE_2D, this.tDec); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texSubImage2D(gl.TEXTURE_2D, 0, x * TILE, y * TILE, TILE, TILE, gl.RED, gl.UNSIGNED_BYTE, g.px); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); const p = .5 / TILE; e.dec = { r: [g.x, g.z, g.w, g.d], t: [(x + p) / ATW, (y + p) / ATH, (1 - 2 * p) / ATW, (1 - 2 * p) / ATH] }; } }
    const d = m.pack(), vao = gl.createVertexArray(); gl.bindVertexArray(vao); const vb = this.w.buf(d.v), A = (loc, n, type, norm, off) => { gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, n, type, norm, 32, off); };
    A(0, 3, gl.FLOAT, false, 0); A(1, 4, gl.BYTE, true, 12); A(2, 2, gl.FLOAT, false, 16); A(3, 4, gl.UNSIGNED_BYTE, true, 24); A(4, 4, gl.UNSIGNED_BYTE, false, 28); const ib = this.w.buf(d.i, gl.ELEMENT_ARRAY_BUFFER); for (let i = 5; i < 10; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); } gl.bindVertexArray(null);
    e.lod[l] = { vao, vb, ib, n: d.n, k: d.k, type: d.i.BYTES_PER_ELEMENT === 2 ? gl.UNSIGNED_SHORT : gl.UNSIGNED_INT, b: d.i.BYTES_PER_ELEMENT }; this.fresh = true;
  }

  /** Розставляння цього дому. list: [{ m, a, p, s, q, t0, t1, drop, g, art, tint, wall, pad }] */
  set(list) {
    const by = new Map(); for (const p of list) { const key = p.m + JSON.stringify(p.a || 0); let g = by.get(key); if (!g) { let e = this.models.get(key); if (!e) { if (!ALL[p.m]) { console.warn('немає моделі', p.m); continue; } this.models.set(key, e = { name: p.m, args: p.a || {}, key, lod: [null, null], wall: !!p.wall, pad: p.pad, used: 0 }); } by.set(key, g = { e, it: [] }); } g.it.push(p); }
    this.groups = [...by.values()]; const now = performance.now();
    for (const g of this.groups) { g.e.used = now; g.d = new Float32Array(g.it.length * F); g.it.forEach((p, i) => g.d.set([...p.p, p.t0, ...p.s, p.t1, ...p.q, p.drop, p.g, p.art || 0, p.seed ?? (i * .618 % 1), ...(p.tint || [1, 1, 1]), p.dec ?? 1], i * F)); }
    this.queue = this.groups.map((g) => g.e).filter((e) => !e.lod[1] || !e.lod[0]); this.fresh = true;
    // давно не потрібні варіанти прибираємо
    if (this.models.size > 260) for (const [k, e] of this.models) if (e.used !== now) { for (const l of e.lod) if (l) { this.gl.deleteVertexArray(l.vao); this.gl.deleteBuffer(l.vb); this.gl.deleteBuffer(l.ib); } this.models.delete(k); if (this.models.size < 180) break; }
  }
  /** Порція роботи на кадр, ms мілісекунд. near: готувати й детальні варіанти. */
  step(ms, near) {
    if (!this.done) { this.bakeStep(); if (!this.done && !this.queue.length) return true; }
    const t = performance.now(); let did = false;
    for (const l of near ? [1, 0] : [1]) for (const e of this.queue) { if (e.lod[l]) continue; if (did && performance.now() - t > ms) return true; this.build(e, l); did = true; }
    if (!this.art && (!did || near)) { this.artStep(); return true; }
    this.queue = this.queue.filter((e) => !e.lod[0] || !e.lod[1]); return did;
  }

  // ---- малювання
  /** Що потрапляє в кадр і з якою густотою. planes: шість площин піраміди видимості. */
  collect(cam, planes, scale, lodK = 1) {
    this.jobs = []; let n = 0; const need = this.groups.reduce((s, g) => s + g.it.length, 0) * F * 2; if (this.data.length < need) this.data = new Float32Array(need); const D = this.data;
    for (const g of this.groups) {
      const e = g.e, lo = e.lo; if (!lo) continue; const cx = (lo[0] + e.hi[0]) / 2, cy = (lo[1] + e.hi[1]) / 2, cz = (lo[2] + e.hi[2]) / 2, r = Math.hypot(e.hi[0] - lo[0], e.hi[1] - lo[1], e.hi[2] - lo[2]) / 2, near = [], far = []; near.z = far.z = 1e9;
      for (let i = 0; i < g.it.length; i++) {
        const o = i * F, d = g.d, sx = d[o + 4], sy = d[o + 5], sz = d[o + 6], x = cx * sx, y = cy * sy, z = cz * sz, qx = d[o + 8], qy = d[o + 9], qz = d[o + 10], qw = d[o + 11], tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x), X = d[o] + x + qw * tx + qy * tz - qz * ty, Y = d[o + 1] + y + qw * ty + qz * tx - qx * tz, Z = d[o + 2] + z + qw * tz + qx * ty - qy * tx, R = r * Math.max(sx, sy, sz) + .75;
        let vis = true; if (planes) for (const p of planes) if (p[0] * X + p[1] * Y + p[2] * Z + p[3] < -R) { vis = false; break; } if (!vis) continue;
        const dist = Math.hypot(X - cam[0], Y - cam[1], Z - cam[2]) - R * .6; const L = dist * scale < (3.2 + r * 3.4) * lodK && e.lod[0] ? near : far; L.push(o); if (dist < L.z) L.z = dist;
      }
      const put = (L, l) => { if (!L.length) return; const m = e.lod[l] || e.lod[1] || e.lod[0]; if (!m) return; this.jobs.push({ e, m, o: n * 4, c: L.length, z: L.z }); for (const o of L) { D.set(g.d.subarray(o, o + F), n); n += F; } }; put(near, 0); put(far, 1);
    }
    this.jobs.sort((a, b) => a.z - b.z);
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, n), gl.DYNAMIC_DRAW); this.tris = this.jobs.reduce((s, j) => s + j.m.n / 3 * j.c, 0);
  }
  point(o) { const gl = this.gl; for (let i = 0; i < 5; i++) gl.vertexAttribPointer(5 + i, 4, gl.FLOAT, false, F * 4, o + i * 16); }
  draw(jobs = this.jobs, buf = this.inst) { const gl = this.gl; for (const j of jobs) { if (!j.m.n) continue; gl.bindVertexArray(j.m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, buf); this.point(j.o); gl.drawElementsInstanced(gl.TRIANGLES, j.m.n, j.m.type, 0, j.c); } }
  drawClear() { const gl = this.gl; for (const j of this.jobs) { if (!j.m.k) continue; gl.bindVertexArray(j.m.vao); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); this.point(j.o); gl.drawElementsInstanced(gl.TRIANGLES, j.m.k, j.m.type, j.m.n * j.m.b, j.c); } }
  get hasClear() { return this.jobs.some((j) => j.m.k); }
  drawDecals(P) { const gl = this.gl; gl.bindVertexArray(this.dVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.inst); for (const j of this.jobs) { const d = j.e.dec; if (!d) continue; gl.uniform4f(P.u('uR'), ...d.r); gl.uniform4f(P.u('uTile'), ...d.t); this.point(j.o); gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, j.c); } }
  /** Усі меблі для карти тіней, у простому варіанті. Список оновлюється лише тоді, коли щось змінилося. */
  drawShadow() {
    if (this.fresh || !this.sJobs) { let n = 0; this.sJobs = []; const all = new Float32Array(this.groups.reduce((s, g) => s + g.d.length, 0)); for (const g of this.groups) { const m = g.e.lod[1] || g.e.lod[0]; if (!m) continue; all.set(g.d, n); this.sJobs.push({ m, o: n * 4, c: g.it.length }); n += g.d.length; } const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.sInst); gl.bufferData(gl.ARRAY_BUFFER, all, gl.STATIC_DRAW); this.fresh = false; }
    this.draw(this.sJobs, this.sInst);
  }
}
