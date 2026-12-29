// Де в домі можна ходити. З тих самих деталей, що й картинка, будує карту проходів
// (по сітці на кожен поверх), шукає шлях крізь двері та сходи й каже, у що влучив промінь.

import { M, G, Y0 } from './kit.js';
import { UP } from './upper.js';

const C = .15, R = .2, SOFT = .45, PAD = 12; // клітинка, півширина людини, бажаний відступ, скільки двору навколо
const dist = Math.hypot;

export class Nav {
  /** T: скільки вже збудовано. trees: [[x, z, …]] стовбури навколо. */
  constructor(house, T, trees = [], bare = false) {
    this.house = house; this.T = T;
    const b = this.b = new Float32Array(house.boxes.length + house.proxy.length); b.set(house.boxes); b.set(house.proxy, house.boxes.length); const n = this.n = b.length / 20, vis = this.vis = new Uint8Array(n);
    let x0 = -house.S / 2, x1 = house.S / 2 + (house.wing ? house.wing.L : 0), z0 = -house.L / 2, z1 = house.L / 2;
    this.x0 = x0 - PAD; this.z0 = z0 - PAD; this.w = Math.ceil((x1 - x0 + 2 * PAD) / C); this.h = Math.ceil((z1 - z0 + 2 * PAD) / C);
    const N = this.w * this.h, floors = house.floors;
    this.lv = Array.from({ length: floors }, (_, f) => ({ y: new Float32Array(N).fill(f ? -1 : 0), hard: new Uint8Array(N), soft: new Uint8Array(N), ok: new Uint8Array(N) }));
    for (let i = 0; i < n; i++) {
      const o = i * 20, t0 = b[o + 3], t1 = b[o + 7], out = b[o + 19];
      if (T < t0 + (t1 - t0) * .5 || (out > 0 && T > out) || (bare && i >= house.boxes.length / 20 && house.proxyOwn[i - house.boxes.length / 20])) continue;
      vis[i] = 1;
      const qx = b[o + 8], qy = b[o + 9], qz = b[o + 10], qw = b[o + 11];
      if (Math.abs(qx) + Math.abs(qz) > 1e-4) continue; // похилі деталі лише в даху та під сходами
      const c = Math.abs(1 - 2 * qy * qy), s = Math.abs(2 * qy * qw), hx = (b[o + 4] * c + b[o + 6] * s) / 2, hz = (b[o + 4] * s + b[o + 6] * c) / 2;
      this.put(b[o], b[o + 1], b[o + 2], hx, b[o + 5] / 2, hz);
    }
    // скло теж не пускає
    const g = house.glass;
    for (let i = 0; i < g.length; i += 24) {
      if (g[i + 6] > T) continue;
      const xs = [g[i], g[i + 8], g[i + 16]], ys = [g[i + 1], g[i + 9], g[i + 17]], zs = [g[i + 2], g[i + 10], g[i + 18]];
      const a = (v) => (Math.min(...v) + Math.max(...v)) / 2, e = (v) => (Math.max(...v) - Math.min(...v)) / 2;
      this.put(a(xs), a(ys), a(zs), e(xs), e(ys), e(zs));
    }
    for (const [x, z] of trees) this.block(this.lv[0], x - .3, x + .3, z - .3, z + .3);
    const st = this.stair = floors > 1 && T > .95 ? house.stair : null;
    if (house.stair) for (const l of this.lv) this.block(l, house.stair.x0 - .02, house.stair.x1, house.stair.z0, house.stair.z9, 0);
    if (floors > 1) { const l = this.lv[1]; for (let i = 0; i < N; i++) if (l.y[i] < 0) l.hard[i] = 1; }
    // лишаємо тільки те, куди можна дійти знадвору
    this.flood(0, this.free(0, 0, z1 + 5, 6, true));
    if (st) {
      const foot = this.free(0, st.x0 - .35, st.zA, .8), top = this.free(1, st.x0 - .35, st.zB, .8, true);
      if (foot && top) {
        const xm = st.x0 + 7 * st.go + .42, eye = (UP - Y0) / 2 + Y0;
        this.climb = { foot, top, run: [[st.x0, Y0 + .1, st.zA], [xm - .3, eye, st.zA], [xm, eye + .03, (st.zA + st.zB) / 2], [xm - .3, eye + .06, st.zB], [st.x0, UP, st.zB]] };
        this.flood(1, top);
      }
    }
  }

  /** Брус на сітку: або підлога під ногами, або перешкода на висоті людини. */
  put(x, y, z, hx, hy, hz) {
    const lo = y - hy, hi = y + hy;
    this.lv.forEach((l, f) => {
      const base = f ? UP : 0;
      if (hi > base - .16 && hi < (f ? UP + .1 : .5)) return this.each(x - hx, x + hx, z - hz, z + hz, (i) => { l.y[i] = Math.max(l.y[i], hi); });
      if (hi > (f ? UP + .2 : .56) && lo < (f ? UP + 1.8 : 2.1)) this.block(l, x - hx, x + hx, z - hz, z + hz);
    });
  }
  block(l, x0, x1, z0, z1, r = R) {
    this.each(x0 - r, x1 + r, z0 - r, z1 + r, (i) => { l.hard[i] = 1; });
    this.each(x0 - SOFT, x1 + SOFT, z0 - SOFT, z1 + SOFT, (i) => { l.soft[i] = 1; });
  }
  each(x0, x1, z0, z1, fn) {
    const a = Math.max(0, Math.ceil((x0 - this.x0) / C - .5)), b = Math.min(this.w - 1, Math.floor((x1 - this.x0) / C - .5));
    const c = Math.max(0, Math.ceil((z0 - this.z0) / C - .5)), d = Math.min(this.h - 1, Math.floor((z1 - this.z0) / C - .5));
    for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) fn(j * this.w + i);
  }
  cell(x, z) {
    const i = Math.floor((x - this.x0) / C), j = Math.floor((z - this.z0) / C);
    return i < 0 || j < 0 || i >= this.w || j >= this.h ? -1 : j * this.w + i;
  }
  at(i) { return [this.x0 + (i % this.w + .5) * C, this.z0 + (Math.floor(i / this.w) + .5) * C]; }
  can(f, x, z) { const i = this.cell(x, z); return i >= 0 && !!this.lv[f]?.ok[i]; }
  floor(f, x, z) { const i = this.cell(x, z); return i < 0 ? 0 : Math.max(0, this.lv[f].y[i]); }

  flood(f, from) {
    if (!from) return;
    const l = this.lv[f], w = this.w, q = [this.cell(from.x, from.z)]; l.ok[q[0]] = 1;
    while (q.length) {
      const i = q.pop(), x = i % w;
      for (const k of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (k >= 0 && k < l.ok.length && !l.ok[k] && !l.hard[k]) { l.ok[k] = 1; q.push(k); }
    }
  }
  /** Найближче місце, де можна стати. raw: до того, як відомо, куди є прохід. */
  free(f, x, z, r = 3, raw = false) {
    const l = this.lv[f]; if (!l) return null;
    x = Math.min(this.x0 + (this.w - 1) * C, Math.max(this.x0 + C, x)); z = Math.min(this.z0 + (this.h - 1) * C, Math.max(this.z0 + C, z));
    let best = -1, bd = r;
    this.each(x - r, x + r, z - r, z + r, (i) => { if (raw ? l.hard[i] : !l.ok[i]) return; const [a, b] = this.at(i), d = dist(a - x, b - z); if (d < bd) { bd = d; best = i; } });
    if (best < 0) return null;
    const [a, b] = this.at(best);
    return { f, x: a, z: b, y: Math.max(0, l.y[best]) };
  }

  /** Шлях по одному поверху: A*, потім зайві злами прибрані. */
  walk(f, a, b) {
    const l = this.lv[f], w = this.w, N = l.ok.length, s = this.cell(a.x, a.z), e = this.cell(b.x, b.z);
    if (s < 0 || e < 0 || !l.ok[s] || !l.ok[e]) return null;
    const g = new Float32Array(N).fill(1e9), prev = new Int32Array(N).fill(-1), done = new Uint8Array(N), ex = e % w, ez = (e / w) | 0;
    const H = [], K = [], push = (i, k) => { let p = H.length; H.push(i); K.push(k); while (p) { const u = (p - 1) >> 1; if (K[u] <= k) break; H[p] = H[u]; K[p] = K[u]; p = u; } H[p] = i; K[p] = k; };
    const pop = () => { const r = H[0], i = H.pop(), k = K.pop(); if (H.length) { let p = 0; for (;;) { let c = 2 * p + 1; if (c >= H.length) break; if (c + 1 < H.length && K[c + 1] < K[c]) c++; if (K[c] >= k) break; H[p] = H[c]; K[p] = K[c]; p = c; } H[p] = i; K[p] = k; } return r; };
    g[s] = 0; push(s, 0);
    while (H.length) {
      const i = pop(); if (done[i]) continue; done[i] = 1; if (i === e) break;
      const x = i % w, z = (i / w) | 0;
      for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dz) continue;
        const u = x + dx, v = z + dz; if (u < 0 || v < 0 || u >= w || v >= this.h) continue;
        const k = v * w + u; if (!l.ok[k] || done[k] || (dx && dz && (!l.ok[i + dx] || !l.ok[i + dz * w]))) continue;
        const c = g[i] + (dx && dz ? 1.414 : 1) * (l.soft[k] ? 2.6 : 1);
        if (c < g[k]) { g[k] = c; prev[k] = i; push(k, c + dist(u - ex, v - ez)); }
      }
    }
    if (!done[e]) return null;
    const P = []; for (let i = e; i >= 0; i = prev[i]) P.push(i);
    P.reverse();
    const line = (p, q) => { // ціна прямої, 1e9 якщо вона впирається
      const [ax, az] = this.at(p), [bx, bz] = this.at(q), n = Math.ceil(dist(bx - ax, bz - az) / (C * .5)); let c = 0;
      for (let k = 1; k <= n; k++) { const i = this.cell(ax + (bx - ax) * k / n, az + (bz - az) * k / n); if (!l.ok[i]) return 1e9; c += l.soft[i] ? 2.6 : 1; }
      return c / Math.max(1, n) * dist(bx - ax, bz - az) / C;
    };
    const out = [P[0]];
    for (let i = 0; i < P.length - 1;) {
      let j = i + 1;
      for (let step = P.length - 1 - i; step > 1; step = Math.floor(step * .7)) if (line(P[i], P[i + step]) <= (g[P[i + step]] - g[P[i]]) * 1.03 + .5) { j = i + step; break; }
      out.push(P[j]); i = j;
    }
    return out.map((i) => { const [x, z] = this.at(i); return [x, Math.max(0, l.y[i]), z]; });
  }
  /** Шлях між двома місцями, за потреби сходами. */
  route(a, b) {
    if (a.f === b.f) return this.walk(a.f, a, b);
    const c = this.climb; if (!c) return null;
    const up = b.f > a.f, one = this.walk(a.f, a, up ? c.foot : c.top), two = this.walk(b.f, up ? c.top : c.foot, b);
    return one && two && [...one, ...(up ? c.run : [...c.run].reverse()), ...two];
  }

  /** Чи точка в межах стін. */
  inside([x, , z]) {
    return this.house.vols.some((v) => { const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = x - v.x, dz = z - v.z; return Math.abs(dx * c - dz * s) < v.S / 2 && Math.abs(dx * s + dz * c) < v.L / 2; });
  }
  /** Промінь від камери: перша деталь або земля. open: дах знято. */
  ray(o, d, open = false) {
    const b = this.b, n = this.n; let t = 1e9, id = -1, nx = 0, ny = 1, nz = 0;
    if (d[1] < -1e-4) { const k = -o[1] / d[1]; if (k < 70) t = k; }
    for (let i = 0; i < n; i++) {
      if (!this.vis[i]) continue;
      const p = i * 20, grp = Math.floor(b[p + 17] / 8), m = b[p + 16]; if ((open && grp === G.roof) || m === M.FRAME || m === M.LAMP) continue; // рама вікна й плафон не ціль: ідемо до того, що за ними
      const rx = b[p] - o[0], ry = b[p + 1] - o[1], rz = b[p + 2] - o[2], sx = b[p + 4] / 2, sy = b[p + 5] / 2, sz = b[p + 6] / 2;
      const q = rx * d[0] + ry * d[1] + rz * d[2], r2 = sx * sx + sy * sy + sz * sz;
      if (rx * rx + ry * ry + rz * rz - q * q > r2 || q < -Math.sqrt(r2)) continue;
      const x = -b[p + 8], y = -b[p + 9], z = -b[p + 10], w = b[p + 11];
      const rot = (a, e, c) => { const tx = 2 * (y * c - z * e), ty = 2 * (z * a - x * c), tz = 2 * (x * e - y * a); return [a + w * tx + y * tz - z * ty, e + w * ty + z * tx - x * tz, c + w * tz + x * ty - y * tx]; };
      const L = rot(rx, ry, rz), D = rot(d[0], d[1], d[2]), S = [sx, sy, sz]; let lo = 0, hi = t, ax = -1;
      for (let k = 0; k < 3 && lo <= hi; k++) {
        if (Math.abs(D[k]) < 1e-7) { if (Math.abs(L[k]) > S[k]) lo = 1e9; continue; }
        const a = (L[k] - S[k]) / D[k], e = (L[k] + S[k]) / D[k], q = Math.min(a, e); if (q > lo) { lo = q; ax = k; } hi = Math.min(hi, Math.max(a, e));
      }
      if (lo > hi || ax < 0 || lo >= t) continue;
      t = lo; id = i;
      const e = [0, 0, 0]; e[ax] = -Math.sign(D[ax]);
      const X = b[p + 8], Y = b[p + 9], Z = b[p + 10], tx = 2 * (Y * e[2] - Z * e[1]), ty = 2 * (Z * e[0] - X * e[2]), tz = 2 * (X * e[1] - Y * e[0]);
      nx = e[0] + w * tx + Y * tz - Z * ty; ny = e[1] + w * ty + Z * tx - X * tz; nz = e[2] + w * tz + X * ty - Y * tx;
    }
    if (t > 1e8) return null;
    const p = [o[0] + d[0] * t, o[1] + d[1] * t, o[2] + d[2] * t], grp = id < 0 ? -1 : Math.floor(b[id * 20 + 17] / 8);
    return { t, p, n: [nx, ny, nz], roof: grp === G.roof && b[id * 20 + 16] === M.ROOF, wall: id >= 0 && b[id * 20 + 16] === M.PLASTER };
  }
  /** Куди стати, щоб опинитися біля місця, в яке влучив промінь. */
  stand(hit) {
    if (!hit) return null;
    const { p, n } = hit, flat = n[1] > .6; let q = p;
    if (!flat) { // до стіни чи меблів не впритул, але й не в сусідню кімнату
      const h = Math.hypot(n[0], n[2]) || 1, d = [n[0] / h, 0, n[2] / h], back = this.ray([p[0] + d[0] * .05, p[1], p[2] + d[2] * .05], d), s = Math.min(1.7, Math.max(.6, (back ? back.t : 9) - .5));
      q = [p[0] + d[0] * s, p[1], p[2] + d[2] * s];
    }
    const f = this.house.floors > 1 && p[1] > UP - .2 && this.inside([p[0] + n[0] * .3, 0, p[2] + n[2] * .3]) ? 1 : 0;
    return this.free(f, q[0], q[2]) || this.free(f, q[0], q[2], 9);
  }
}
