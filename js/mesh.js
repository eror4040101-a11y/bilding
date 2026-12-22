// Ліплення моделей: заокруглені бруски, точені й гнуті деталі, подушки, драпірування.
// Розміри в метрах, текстура теж лягає в метрах, тож нитка тканини всюди однакової товщини.
// q задає густоту сітки: 1 зблизька, менше для далекого плану й телефона.

const { sin, cos, tan, PI, hypot, sqrt, abs, min, max, floor, ceil, round, atan2, pow, sign } = Math;
const clamp = (v, a = 0, b = 1) => min(b, max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export { clamp, mix, smooth };

// ---------------------------------------------------------------- шум для складок і неідеальностей
const hash = (x, y, z) => { let h = Math.imul(x, 374761393) ^ Math.imul(y, 668265263) ^ Math.imul(z, 1274126177); h = Math.imul(h ^ (h >>> 13), 1103515245); return ((h ^ (h >>> 16)) >>> 0) / 4294967296; };
export function noise(x, y = 0, z = 0) {
  const i = floor(x), j = floor(y), k = floor(z), f = x - i, g = y - j, h = z - k, u = f * f * (3 - 2 * f), v = g * g * (3 - 2 * g), w = h * h * (3 - 2 * h);
  const L = (a, b, t) => a + (b - a) * t;
  return L(L(L(hash(i, j, k), hash(i + 1, j, k), u), L(hash(i, j + 1, k), hash(i + 1, j + 1, k), u), v), L(L(hash(i, j, k + 1), hash(i + 1, j, k + 1), u), L(hash(i, j + 1, k + 1), hash(i + 1, j + 1, k + 1), u), v), w) * 2 - 1;
}
export const fbm = (x, y = 0, z = 0, n = 3) => { let s = 0, a = .55; for (let i = 0; i < n; i++) { s += noise(x, y, z) * a; x = x * 2.03 + 7.1; y = y * 2.03 + 3.7; z = z * 2.03 + 1.9; a *= .5; } return s; };

export function rng(seed) { let s = (seed * 2654435761) >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }

class Buf {
  constructor(T, n) { this.a = new T(n); this.n = 0; }
  room(k) { if (this.n + k > this.a.length) { const b = new this.a.constructor(max(this.a.length * 2, this.n + k)); b.set(this.a); this.a = b; } }
}

// ---------------------------------------------------------------- криві й контури
/** Гладка крива через точки. n: скільки проміжних на кожен відрізок. */
export function spline(P, n = 8, closed = false) {
  const N = P.length, out = [], at = (i) => (closed ? P[(i + N) % N] : P[clamp(i, 0, N - 1)]), m = closed ? N : N - 1, D = P[0].length;
  for (let i = 0; i < m; i++) for (let k = 0; k < n; k++) {
    const t = k / n, a = at(i - 1), b = at(i), c = at(i + 1), d = at(i + 2), o = [];
    for (let j = 0; j < D; j++) o.push(.5 * (2 * b[j] + (c[j] - a[j]) * t + (2 * a[j] - 5 * b[j] + 4 * c[j] - d[j]) * t * t + (3 * b[j] - a[j] - 3 * c[j] + d[j]) * t * t * t));
    out.push(o);
  }
  if (!closed) out.push([...P[N - 1]]);
  return out;
}
/** Прямокутник із заокругленими кутами, проти годинникової стрілки. */
export function rrect(w, d, r, n = 6) {
  const o = []; r = min(r, w / 2 - 1e-4, d / 2 - 1e-4);
  for (const [cx, cy, a0] of [[w / 2 - r, d / 2 - r, 0], [-w / 2 + r, d / 2 - r, PI / 2], [-w / 2 + r, -d / 2 + r, PI], [w / 2 - r, -d / 2 + r, PI * 1.5]]) for (let i = 0; i <= n; i++) { const a = a0 + i / n * PI / 2; o.push([cx + cos(a) * r, cy + sin(a) * r]); }
  return o;
}
export const oval = (a, b, n = 40, p = 2) => Array.from({ length: n }, (_, i) => { const t = i / n * 2 * PI, c = cos(t), s = sin(t); return [sign(c) * pow(abs(c), 2 / p) * a, sign(s) * pow(abs(s), 2 / p) * b]; });

const ident = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0];
const mulM = (a, b) => { const o = []; for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o.push(a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0)); return o; };

export class Mesh {
  constructor(q = 1) {
    this.q = q; this.nv = 0; this.pos = new Buf(Float32Array, 6000); this.nrm = new Buf(Float32Array, 6000); this.uv = new Buf(Float32Array, 4000); this.col = new Buf(Uint8Array, 8000); this.mat = new Buf(Uint8Array, 2000); this.idx = new Buf(Uint32Array, 12000); this.clear = new Buf(Uint32Array, 600); this.glass = 0; // clear: трикутники прозорого скла
    this.M = ident(); this.m = 0; this.c = [1, 1, 1]; this.a = 1; this.rand = rng(7);
  }
  /** Матеріал наступних деталей і, за потреби, їхній відтінок. */
  use(m, c = [1, 1, 1]) { this.m = m; this.c = c; return this; }
  /** Деталі всередині fn зсунуті й повернуті: спершу масштаб, тоді rz, rx, ry, тоді зсув. */
  at(x, y, z, o, fn) {
    if (typeof o === 'function') { fn = o; o = {}; }
    const { ry = 0, rx = 0, rz = 0, s = 1 } = o, S = Array.isArray(s) ? s : [s, s, s], old = this.M;
    const cy = cos(ry), sy = sin(ry), cx = cos(rx), sx = sin(rx), cz = cos(rz), sz = sin(rz);
    let R = [cy, 0, sy, 0, 0, 1, 0, 0, -sy, 0, cy, 0]; R = mulM(R, [1, 0, 0, 0, 0, cx, -sx, 0, 0, sx, cx, 0]); R = mulM(R, [cz, -sz, 0, 0, sz, cz, 0, 0, 0, 0, 1, 0]);
    R = mulM(R, [S[0], 0, 0, 0, 0, S[1], 0, 0, 0, 0, S[2], 0]); R[3] = x; R[7] = y; R[11] = z;
    this.M = mulM(old, R); fn(this); this.M = old; return this;
  }
  /** Повторити деталь n разів по колу. */
  ring(n, fn, a0 = 0) { for (let i = 0; i < n; i++) this.at(0, 0, 0, { ry: a0 + i / n * 2 * PI }, () => fn(i)); return this; }
  seg(n, lo = 3) { return max(lo, round(n * this.q)); }
  /** Відрізки по колу: гранчастий обрис видно першим, тому тут густоту зменшуємо повільніше. */
  segR(n, lo = 6) { return max(lo, round(n * pow(this.q, .5))); }

  v(x, y, z, nx, ny, nz, u, v, ao = 1) {
    const M = this.M, i = this.nv++;
    this.pos.room(3); this.nrm.room(3); this.uv.room(2); this.col.room(4); this.mat.room(1);
    const p = this.pos, n = this.nrm, t = this.uv, c = this.col;
    p.a[p.n++] = M[0] * x + M[1] * y + M[2] * z + M[3]; p.a[p.n++] = M[4] * x + M[5] * y + M[6] * z + M[7]; p.a[p.n++] = M[8] * x + M[9] * y + M[10] * z + M[11];
    // нормаль через алгебраїчні доповнення: правильна й за нерівномірного масштабу
    const A = (M[5] * M[10] - M[6] * M[9]) * nx - (M[4] * M[10] - M[6] * M[8]) * ny + (M[4] * M[9] - M[5] * M[8]) * nz, B = -(M[1] * M[10] - M[2] * M[9]) * nx + (M[0] * M[10] - M[2] * M[8]) * ny - (M[0] * M[9] - M[1] * M[8]) * nz, C = (M[1] * M[6] - M[2] * M[5]) * nx - (M[0] * M[6] - M[2] * M[4]) * ny + (M[0] * M[5] - M[1] * M[4]) * nz;
    const l = 1 / (hypot(A, B, C) || 1); n.a[n.n++] = A * l; n.a[n.n++] = B * l; n.a[n.n++] = C * l;
    t.a[t.n++] = u; t.a[t.n++] = v;
    c.a[c.n++] = clamp(this.c[0] / 2) * 255; c.a[c.n++] = clamp(this.c[1] / 2) * 255; c.a[c.n++] = clamp(this.c[2] / 2) * 255; c.a[c.n++] = clamp(ao * this.a) * 255;
    this.mat.a[this.mat.n++] = this.m;
    return i;
  }
  tri(a, b, c) { const i = this.glass ? this.clear : this.idx; i.room(3); i.a[i.n++] = a; i.a[i.n++] = b; i.a[i.n++] = c; }
  quad(a, b, c, d) { this.tri(a, b, c); this.tri(a, c, d); }

  /** Поверхня з формули f(u, v) → [x, y, z]. Нормаль: v × u; flip вивертає. wu: замкнена по u. */
  surf(f, nu, nv, o = {}) {
    if (!o.exact) { nu = this.seg(nu, o.lu || 2); nv = this.seg(nv, o.lv || 1); }
    const W = nu + 1, H = nv + 1, P = new Float64Array(W * H * 3), N = new Float64Array(W * H * 3), base = this.nv, fl = o.flip ? -1 : 1;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) { const p = f(i / nu, j / nv), k = (j * W + i) * 3; P[k] = p[0]; P[k + 1] = p[1]; P[k + 2] = p[2]; }
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const l = i ? i - 1 : (o.wu ? nu - 1 : 0), r = i < nu ? i + 1 : (o.wu ? 1 : nu), d = j ? j - 1 : (o.wv ? nv - 1 : 0), t = j < nv ? j + 1 : (o.wv ? 1 : nv);
      const a = (j * W + r) * 3, b = (j * W + l) * 3, c = (t * W + i) * 3, e = (d * W + i) * 3;
      const ux = P[a] - P[b], uy = P[a + 1] - P[b + 1], uz = P[a + 2] - P[b + 2], vx = P[c] - P[e], vy = P[c + 1] - P[e + 1], vz = P[c + 2] - P[e + 2];
      let x = (vy * uz - vz * uy) * fl, y = (vz * ux - vx * uz) * fl, z = (vx * uy - vy * ux) * fl; const q = hypot(x, y, z), k = (j * W + i) * 3;
      if (q > 1e-14) { N[k] = x / q; N[k + 1] = y / q; N[k + 2] = z / q; }
    }
    // у полюсі нормаль беремо з сусіднього ряду
    for (const [j, s] of [[0, 1], [nv, nv - 1]]) if (nv > 0 && hypot(N[j * W * 3], N[j * W * 3 + 1], N[j * W * 3 + 2]) < .5) {
      let x = 0, y = 0, z = 0; for (let i = 0; i < W; i++) { const k = (s * W + i) * 3; x += N[k]; y += N[k + 1]; z += N[k + 2]; } const q = hypot(x, y, z) || 1;
      for (let i = 0; i < W; i++) { const k = (j * W + i) * 3; N[k] = x / q; N[k + 1] = y / q; N[k + 2] = z / q; }
    }
    // довжина вздовж поверхні для текстури
    const uv = o.uv; let su = o.su, sv = o.sv;
    if (!uv && su === undefined) { su = 0; const j = nv >> 1; for (let i = 0; i < nu; i++) { const a = (j * W + i) * 3; su += hypot(P[a + 3] - P[a], P[a + 4] - P[a + 1], P[a + 5] - P[a + 2]); } }
    if (!uv && sv === undefined) { sv = 0; const i = nu >> 1; for (let j = 0; j < nv; j++) { const a = (j * W + i) * 3, b = a + W * 3; sv += hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]); } }
    const ou = o.ou ?? this.rand() * 3, ov = o.ov ?? this.rand() * 3;
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      const k = (j * W + i) * 3, u = i / nu, v = j / nv, t = uv ? uv(u, v) : o.turn ? [ou + v * sv, ov + u * su] : [ou + u * su, ov + v * sv];
      this.v(P[k], P[k + 1], P[k + 2], N[k], N[k + 1], N[k + 2], t[0], t[1], o.ao ? o.ao(u, v) : 1);
    }
    for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = base + j * W + i; this.quad(a, a + 1, a + W + 1, a + W); }
    return this;
  }

  /** Брусок зі справжньою фаскою-заокругленням. grain: вздовж якої осі йдуть волокна (0 x, 1 y, 2 z). */
  box(cx, cy, cz, sx, sy, sz, o = {}) {
    const S = [sx, sy, sz], r = min(o.r ?? .003, sx / 2, sy / 2, sz / 2), n = o.n ?? (r > .012 ? this.seg(4, 1) : r > .004 ? this.seg(2, 1) : 1), g = o.grain ?? S.indexOf(max(...S)), sub = (o.sub || 0) / max(this.q, .2);
    const line = (H) => { const L = []; for (let i = n; i >= 0; i--) L.push(-(H - r) - r * tan(i / n * PI / 4)); const flat = 2 * (H - r); if (sub && flat > sub) { const k = ceil(flat / sub); for (let i = 1; i < k; i++) L.push(-(H - r) + flat * i / k); } if (flat > 1e-6) for (let i = 0; i <= n; i++) L.push((H - r) + r * tan(i / n * PI / 4)); else for (let i = 1; i <= n; i++) L.push(r * tan(i / n * PI / 4)); return L; };
    const L = S.map((s) => line(s / 2)), C = [cx, cy, cz], ru = this.rand() * 5, rv = this.rand() * 5; // abs: малюнок спільний для сусідніх брусків
    for (let a = 0; a < 3; a++) {
      if (o.skip?.includes(a)) continue;
      const b = (a + 1) % 3, c = (a + 2) % 3;
      for (const s of o.only ? [o.only] : [-1, 1]) {
        const A = L[b], B = L[c], base = this.nv, ou = o.abs ? C[b === g ? c : b] : ru, ov = o.abs ? C[b === g ? b : c] : rv;
        for (const y of B) for (const x of A) {
          const p = [0, 0, 0], k = [0, 0, 0]; p[a] = s * S[a] / 2; p[b] = x; p[c] = y;
          for (let i = 0; i < 3; i++) k[i] = clamp(p[i], -(S[i] / 2 - r), S[i] / 2 - r);
          let nx = p[0] - k[0], ny = p[1] - k[1], nz = p[2] - k[2]; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          const u = b === g ? y : c === g ? x : x, v = b === g ? x : c === g ? y : y * .12;
          this.v(cx + k[0] + nx * r, cy + k[1] + ny * r, cz + k[2] + nz * r, nx, ny, nz, o.flat ? o.flat[0] : ou + u + a * .37, o.flat ? o.flat[1] : ov + v, o.ao);
        }
        const W = A.length; for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const q = base + j * W + i; this.quad(q, q + 1, q + W + 1, q + W); }
      }
    }
    return this;
  }

  /** Точена деталь. Профіль [[радіус, висота], …] знизу: зовні вгору, через край, усередині вниз. p: квадратність перерізу. */
  lathe(prof, o = {}) {
    const R = max(...prof.map((p) => p[0])) * max(o.sx || 1, o.sz || 1), nu = R > .012 ? this.segR(o.n || clamp(round(R * 200 + 8), 14, 72), o.lo || 8) : this.seg(o.n || 14, 5), arc = o.arc || 2 * PI, a0 = o.a0 || 0, X = o.sx || 1, Z = o.sz || 1, p = o.p || 2, ou = this.rand() * 3; let len = this.rand() * 3;
    // гострі кути профілю діляться на окремі поверхні
    const lim = cos((o.crease ?? 34) * PI / 180); let run = [prof[0]];
    const flush = () => {
      if (run.length < 2) return; const r = run, m = r.length - 1, L = [0]; for (let i = 0; i < m; i++) L.push(L[i] + hypot(r[i + 1][0] - r[i][0], r[i + 1][1] - r[i][1])); const l0 = len;
      this.surf((u, v) => { const k = round(v * m), t = a0 + u * arc, c = cos(t), s = sin(t), q = p === 2 ? 1 : 1 / pow(pow(abs(c), p) + pow(abs(s), p), 1 / p), d = r[k][0] * q; return [c * d * X, r[k][1], s * d * Z]; }, nu, m, { exact: 1, wu: arc > 6.28, flip: o.flip, uv: o.uv || ((u, v) => [ou + u * arc * R, l0 + L[round(v * m)]]), ao: o.ao });
      len += L[m];
    };
    for (let i = 1; i < prof.length; i++) {
      run.push(prof[i]);
      if (i < prof.length - 1) { const ax = prof[i][0] - prof[i - 1][0], ay = prof[i][1] - prof[i - 1][1], bx = prof[i + 1][0] - prof[i][0], by = prof[i + 1][1] - prof[i][1], c = (ax * bx + ay * by) / ((hypot(ax, ay) || 1) * (hypot(bx, by) || 1)); if (c < lim) { flush(); run = [prof[i]]; } }
    }
    flush(); return this;
  }

  /** Трубка вздовж точок. r: число, [a, b] для сплюснутої або функція від 0…1. up: куди дивиться ширша вісь. */
  tube(pts, r, o = {}) {
    let P = o.raw ? pts : spline(pts, o.k ? this.seg(o.k, 2) : this.seg(pts.length < 3 ? 1 : 8, pts.length < 3 ? 1 : 2), o.closed);
    if (o.closed) P = [...P, P[0]];
    const m = P.length - 1, D = [0]; for (let i = 0; i < m; i++) D.push(D[i] + hypot(P[i + 1][0] - P[i][0], P[i + 1][1] - P[i][1], P[i + 1][2] - P[i][2]));
    const len = D[m] || 1, rad = typeof r === 'function' ? r : () => r, r0 = rad(.5), big = Array.isArray(r0) ? max(...r0) : r0, nu = o.n ? this.seg(o.n, 4) : (big > .02 ? this.segR(clamp(round(8 + big * 260), 8, 36), 8) : this.seg(clamp(round(8 + big * 260), 8, 36), 5)), p = o.p || 2;
    const T = P.map((_, i) => { const a = P[o.closed && i === 0 ? m - 1 : max(0, i - 1)], b = P[o.closed && i === m ? 1 : min(m, i + 1)], v = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], l = hypot(...v) || 1; return v.map((x) => x / l); });
    let N = o.up || (abs(T[0][1]) < .9 ? [0, 1, 0] : [1, 0, 0]); const F = [];
    for (let i = 0; i <= m; i++) { const t = T[i], d = N[0] * t[0] + N[1] * t[1] + N[2] * t[2]; N = [N[0] - t[0] * d, N[1] - t[1] * d, N[2] - t[2] * d]; const l = hypot(...N) || 1; N = N.map((x) => x / l); F.push([N, [t[1] * N[2] - t[2] * N[1], t[2] * N[0] - t[0] * N[2], t[0] * N[1] - t[1] * N[0]]]); if (o.up && !o.free) N = o.up; }
    // заокруглені кінці: додаткові кільця, що звужуються
    const rows = []; const cap = o.cap ?? 'round', cn = this.seg(4, 2);
    if (!o.closed && cap === 'round') for (let k = 0; k < cn; k++) { const a = k / cn * PI / 2; rows.push([0, -cos(a), sin(a)]); }
    for (let i = 0; i <= m; i++) rows.push([i, 0, 1]);
    if (!o.closed && cap === 'round') for (let k = cn - 1; k >= 0; k--) { const a = k / cn * PI / 2; rows.push([m, cos(a), sin(a)]); }
    const size = (i) => { const q = rad(D[i] / len); return Array.isArray(q) ? q : [q, q]; }, ou = this.rand() * 3, ov = this.rand() * 3, tw = o.twist || 0;
    this.surf((u, v) => {
      const [i, off, k] = rows[round(v * (rows.length - 1))], [a, b] = size(i), an = -u * 2 * PI + tw * D[i] / len, c = cos(an), s = sin(an), e = p === 2 ? 1 : 1 / pow(pow(abs(c), p) + pow(abs(s), p), 1 / p), x = c * a * k * e, y = s * b * k * e, z = off * min(a, b), [n, bn] = F[i], t = T[i], q = P[i];
      return [q[0] + n[0] * x + bn[0] * y + t[0] * z, q[1] + n[1] * x + bn[1] * y + t[1] * z, q[2] + n[2] * x + bn[2] * y + t[2] * z];
    }, nu, rows.length - 1, { exact: 1, wu: 1, uv: o.uv || ((u, v) => { const i = rows[round(v * (rows.length - 1))]; return [ou + u * 2 * PI * big, ov + D[i[0]] + i[1] * big]; }), ao: o.ao });
    if (cap === 'flat' && !o.closed) for (const [i, sg] of [[0, -1], [m, 1]]) {
      const [a, b] = size(i), [n, bn] = F[i], t = T[i], q = P[i], c = this.v(...q, t[0] * sg, t[1] * sg, t[2] * sg, ou, ov); let last = -1, first = -1;
      for (let k = 0; k < nu; k++) { const an = k / nu * 2 * PI, co = cos(an), s = sin(an), e = p === 2 ? 1 : 1 / pow(pow(abs(co), p) + pow(abs(s), p), 1 / p), x = co * a * e, y = s * b * e, w = this.v(q[0] + n[0] * x + bn[0] * y, q[1] + n[1] * x + bn[1] * y, q[2] + n[2] * x + bn[2] * y, t[0] * sg, t[1] * sg, t[2] * sg, ou + x, ov + y); if (last >= 0) this.tri(c, last, w); else first = w; last = w; }
      this.tri(c, last, first);
    }
    return this;
  }

  /** Плита за контуром [[x, z], …], від y до y + h, з заокругленими ребрами r. */
  plate(out, y, h, o = {}) {
    let A = 0; const n = out.length; for (let i = 0; i < n; i++) { const a = out[i], b = out[(i + 1) % n]; A += a[0] * b[1] - b[0] * a[1]; } if (A < 0) out = [...out].reverse();
    const N = out.map((p, i) => { const a = out[(i + n - 1) % n], b = out[(i + 1) % n]; let e = [p[1] - a[1], a[0] - p[0]], f = [b[1] - p[1], p[0] - b[0]]; const le = hypot(...e) || 1, lf = hypot(...f) || 1; e = e.map((v) => v / le); f = f.map((v) => v / lf); let x = e[0] + f[0], z = e[1] + f[1]; const l = hypot(x, z) || 1; x /= l; z /= l; const c = max(.35, x * e[0] + z * e[1]); return [x, z, 1 / c]; });
    const r0 = o.r0 ?? o.r ?? .003, r1 = o.r1 ?? o.r ?? .003, k = this.seg(max(r0, r1) > .008 ? 4 : 2, 1), rows = []; // [відступ всередину, висота, нахил нормалі]
    for (let i = 0; i <= k; i++) { const a = (1 - i / k) * PI / 2; rows.push([r0 * (1 - cos(a)), y + r0 * (1 - sin(a)), -a]); }
    for (let i = 0; i <= k; i++) { const a = i / k * PI / 2; rows.push([r1 * (1 - cos(a)) + (o.lean || 0) * h, y + h - r1 * (1 - sin(a)), a]); }
    const base = this.nv, W = n + 1, D = [0]; for (let i = 0; i < n; i++) D.push(D[i] + hypot(out[(i + 1) % n][0] - out[i][0], out[(i + 1) % n][1] - out[i][1])); const ou = this.rand() * 3, ov = this.rand() * 3, g = o.grain ?? 0;
    for (const [ins, yy, a] of rows) for (let i = 0; i <= n; i++) { const p = out[i % n], q = N[i % n], c = cos(a); this.v(p[0] - q[0] * ins * q[2], yy, p[1] - q[1] * ins * q[2], q[0] * c, sin(a), q[1] * c, ou + (yy - y), ov + D[i]); }
    for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * W + i; this.quad(a, a + 1, a + W + 1, a + W); }
    for (const [j, s] of o.open ? [] : [[0, -1], [rows.length - 1, 1]]) {
      const pts = out.map((p, i) => [p[0] - N[i][0] * rows[j][0] * N[i][2], p[1] - N[i][1] * rows[j][0] * N[i][2]]), b = this.nv;
      if (o.sub && s > 0) { this.fillGrid(pts, rows[j][1], o.sub / max(this.q, .2), ou, ov, g); continue; }
      for (const p of pts) this.v(p[0], rows[j][1], p[1], 0, s, 0, g ? ou + p[0] : ou + p[1], g ? ov + p[1] : ov + p[0]);
      for (const [x, yq, z] of earcut(pts)) this.tri(b + x, b + yq, b + z);
    }
    return this;
  }
  /** Верх плити дрібною сіткою: на ній видно тінь від речей, що стоять зверху. */
  fillGrid(pts, y, c, ou, ov, g) {
    const xs = pts.map((p) => p[0]), zs = pts.map((p) => p[1]), x0 = min(...xs), x1 = max(...xs), z0 = min(...zs), z1 = max(...zs), nx = max(2, ceil((x1 - x0) / c)), nz = max(2, ceil((z1 - z0) / c)), b = this.nv, mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
    // точки за контуром притягуємо до нього вздовж променя з центра
    const fit = (x, z) => { const dx = x - mx, dz = z - mz; let best = 1; for (let i = 0; i < pts.length; i++) { const a = pts[i], q = pts[(i + 1) % pts.length], ex = q[0] - a[0], ez = q[1] - a[1], d = dx * ez - dz * ex; if (abs(d) < 1e-12) continue; const t = ((a[0] - mx) * ez - (a[1] - mz) * ex) / d, s = ((a[0] - mx) * dz - (a[1] - mz) * dx) / d; if (t > 0 && s >= -1e-6 && s <= 1 + 1e-6 && t < best) best = t; } return [mx + dx * best, mz + dz * best]; };
    for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const [x, z] = fit(mix(x0, x1, i / nx), mix(z0, z1, j / nz)); this.v(x, y, z, 0, 1, 0, g ? ou + x : ou + z, g ? ov + z : ov + x); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = b + j * (nx + 1) + i; this.quad(a, a + 1, a + nx + 2, a + nx + 1); }
  }

  /** М'яка подушка сидіння: заокруглена, з випуклістю, швом і легкими складками біля шва. Центр у (x, y, z). */
  cushion(x, y, z, sx, sy, sz, o = {}) {
    const r = min(o.r ?? .045, sy / 2 - .001, sx / 2.2, sz / 2.2), c = o.crown ?? .025, side = o.side ?? .012, wr = o.wr ?? .0035, sd = o.seed ?? this.rand() * 99, hx = sx / 2, hy = sy / 2, hz = sz / 2;
    const cell = (o.cell || .035) / max(this.q, .12), n = this.seg(4, 2), S = [hx, hy, hz];
    const line = (H) => { const L = []; for (let i = n; i > 0; i--) L.push(-(H - r) - r * tan(i / n * PI / 4)); const f = 2 * (H - r), k = max(1, ceil(f / cell)); for (let i = 0; i <= k; i++) L.push(-(H - r) + f * i / k); for (let i = 1; i <= n; i++) L.push(H - r + r * tan(i / n * PI / 4)); return L; };
    const L = S.map(line);
    const warp = (px, py, pz, nx, ny, nz) => {
      const a = clamp(px / hx, -1, 1), b = clamp(pz / hz, -1, 1), t = clamp(py / hy, -1, 1), dome = pow(max(0, 1 - a * a), .7) * pow(max(0, 1 - b * b), .7);
      let X = px, Y = py, Z = pz;
      Y += t > 0 ? c * dome * smooth(-.2, 1, t) : -(o.under ?? c * .25) * dome * smooth(-.2, 1, -t);
      const bulge = side * (1 - t * t); X += sign(px) * bulge * (1 - b * b) * smooth(.3, 1, abs(a)); Z += sign(pz) * bulge * (1 - a * a) * smooth(.3, 1, abs(b));
      // загальна м'якість і зморшки, що сходяться до шва
      const w = fbm(px * 5 + sd, py * 5, pz * 5 + sd, 3) * wr * 1.6, edge = smooth(.55, 1, max(abs(a), abs(b))) * smooth(-.1, .9, abs(t)), al = abs(a) > abs(b) ? pz : px, pk = sin(al * 95 + 5 * noise(al * 9 + sd, t * 3)) * edge * wr * .55 * (.4 + .6 * noise(al * 7, sd, 3));
      return [X + nx * (w + pk), Y + ny * (w + pk), Z + nz * (w + pk)];
    };
    const map = new Map(), P = [], tris = [], own = [];
    for (let a = 0; a < 3; a++) {
      const b = (a + 1) % 3, e = (a + 2) % 3;
      for (const s of [-1, 1]) {
        const A = L[b], B = L[e], W = A.length, ids = [];
        for (const v of B) for (const u of A) {
          const p = [0, 0, 0], k = [0, 0, 0]; p[a] = s * S[a]; p[b] = u; p[e] = v; for (let i = 0; i < 3; i++) k[i] = clamp(p[i], -(S[i] - r), S[i] - r);
          let nx = p[0] - k[0], ny = p[1] - k[1], nz = p[2] - k[2]; const l = hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
          const qx = k[0] + nx * r, qy = k[1] + ny * r, qz = k[2] + nz * r, key = `${round(qx * 5e3)},${round(qy * 5e3)},${round(qz * 5e3)}`;
          let w = map.get(key); if (w === undefined) { w = P.length; map.set(key, w); P.push({ p: warp(qx, qy, qz, nx, ny, nz), n: [0, 0, 0] }); }
          ids.push(own.length); own.push([w, a === 1 ? [p[0], p[2]] : a === 0 ? [p[2], p[1] + 2] : [p[0], p[1] + 4]]);
        }
        for (let j = 0; j < B.length - 1; j++) for (let i = 0; i < W - 1; i++) { const q = j * W + i, f = [ids[q], ids[q + 1], ids[q + W + 1], ids[q + W]]; if (s < 0) f.reverse(); tris.push(f); }
      }
    }
    for (const f of tris) { const [A, B, C, D] = f.map((i) => P[own[i][0]].p), ux = C[0] - A[0], uy = C[1] - A[1], uz = C[2] - A[2], vx = D[0] - B[0], vy = D[1] - B[1], vz = D[2] - B[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const i of f) { const m = P[own[i][0]].n; m[0] += nx; m[1] += ny; m[2] += nz; } }
    const base = this.nv, ou = this.rand() * 3, ov = this.rand() * 3; for (const [w, t] of own) { const { p, n: m } = P[w], l = hypot(...m) || 1; this.v(x + p[0], y + p[1], z + p[2], m[0] / l, m[1] / l, m[2] / l, ou + t[0], ov + t[1]); }
    for (const f of tris) this.quad(...f.map((i) => base + i));
    if (o.pipe) for (const s of o.pipe === 'top' ? [1] : [-1, 1]) { // кант по шву
      const k = .7071, d = r * (1 - k), O = rrect(sx - 2 * d, sz - 2 * d, max(.01, r * .8), this.seg(5, 2)), pts = []; for (let i = 0; i < O.length; i++) { const a = O[i], b = O[(i + 1) % O.length], m = max(1, ceil(hypot(b[0] - a[0], b[1] - a[1]) / (cell * 1.4))); for (let j = 0; j < m; j++) pts.push([mix(a[0], b[0], j / m), mix(a[1], b[1], j / m)]); }
      const line3 = pts.map(([u, v]) => { const a = u / hx, b = v / hz, q = warp(u, s * (hy - d), v, abs(a) > abs(b) ? sign(a) * k : 0, s * k, abs(a) > abs(b) ? 0 : sign(b) * k); return [x + q[0], y + q[1] + s * .001, z + q[2]]; });
      this.tube(line3, o.pr || .0045, { raw: 1, closed: 1, n: 7 });
    }
    return this;
  }

  /** Декоративна подушка: тонші краї, повні щоки, «вушка» в кутах, складки. Лежить у площині XY, товщина по Z. */
  pillow(w, h, t, o = {}) {
    const sd = o.seed ?? this.rand() * 99, chop = o.chop || 0, wr = o.wr ?? .006, N = o.n || 26;
    const edge = (u, v) => { const a = 1 - v * v, b = 1 - u * u, k = o.pinch ?? .07; let x = w / 2 * u * (1 - k * a * u * u), y = h / 2 * v * (1 - k * b * v * v); if (chop && v > 0) y -= chop * h * v * v * pow(max(0, 1 - abs(u) * 1.5), 1.4); return [x, y]; };
    const side = (s) => (uu, vv) => {
      const u = sin((uu * 2 - 1) * PI / 2), v = sin((vv * 2 - 1) * PI / 2), [x, y] = edge(u, v), f = pow(max(0, 1 - pow(abs(u), 2.4)), .55) * pow(max(0, 1 - pow(abs(v), 2.4)), .55);
      let z = t / 2 * f; if (chop && v > -.2) z *= 1 - .55 * exp2(-u * u * 26) * smooth(-.2, .9, v);
      // складки розходяться з кутів і тягнуться від середини країв
      let q = 0; for (const [cu, cv] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const du = u - cu, dv = v - cv, d = hypot(du, dv), an = atan2(dv, du); q += sin(an * 11 + sd + cu * 3 + cv * 5 + 2 * noise(d * 3, sd)) * Math.exp(-d * 2.3) * smooth(0, .3, d); }
      z += (q * wr * 1.5 + fbm(x * 9 + sd, y * 9, s * 3, 3) * wr * 1.3) * pow(f, .5); return [x, y, s * (z + .0015)];
    };
    const uv = (u, v) => [u * w, v * h];
    this.surf(side(1), N, N, { uv, flip: 1 }); this.surf(side(-1), N, N, { uv: (u, v) => [u * w + 1.7, v * h] });
    if (o.pipe !== 0) { const pts = [], m = this.seg(14, 4); for (let k = 0; k < 4; k++) for (let i = 0; i < m; i++) { const a = sin((i / m * 2 - 1) * PI / 2), [u, v] = k === 0 ? [a, -1] : k === 1 ? [1, a] : k === 2 ? [-a, 1] : [-1, -a], [x, y] = edge(u, v); pts.push([x, y, 0]); } this.tube(pts, o.pipe || .0035, { raw: 1, closed: 1, n: 6 }); }
    return this;
  }

  /** Диск або кільце. */
  disc(x, y, z, r, o = {}) { return this.at(x, y, z, () => this.lathe([[o.r0 || 0, 0], [r, 0]], { flip: 1, n: o.n, ...o })); }
  ball(x, y, z, r, o = {}) { const n = r > .03 ? this.segR(o.m || 14, 6) : this.seg(o.m || 14, 5), P = []; for (let i = 0; i <= n; i++) { const a = (i / n - .5) * PI; P.push([cos(a) * r, sin(a) * r * (o.sy || 1)]); } P[0][0] = P[n][0] = 0; return this.at(x, y, z, () => this.lathe(P, { crease: 90, n: o.n || clamp(r * 420, 14, 48), lo: r > .04 ? 16 : 6, ...o })); }
  cyl(x, y, z, r, h, o = {}) { const b = min(o.b ?? .0025, r / 3, h / 3), t = o.r1 ?? r; return this.at(x, y, z, () => this.lathe([[0, 0], [r - b, 0], [r - b * .3, b * .3], [r, b], [t, h - b], [t - b * .3, h - b * .3], [t - b, h], [0, h]], { crease: 60, ...o })); }

  /** Затінення в кожній вершині: променями крізь грубу сітку зайнятих клітинок. floor: модель стоїть на підлозі. */
  bake(o = {}) {
    const P = this.pos.a, N = this.nrm.a, n = this.nv, I = this.idx.a, m = this.idx.n; if (!n) return this;
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9]; for (let i = 0; i < n; i++) for (let k = 0; k < 3; k++) { const v = P[i * 3 + k]; if (v < lo[k]) lo[k] = v; if (v > hi[k]) hi[k] = v; }
    this.lo = lo; this.hi = hi; if (o.skip) return this;
    const ext = max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]), c = clamp(ext / (o.res || 64), .006, .05), D = lo.map((v, k) => ceil((hi[k] - v) / c) + 3), O = lo.map((v) => v - c * 1.5), occ = new Uint8Array(D[0] * D[1] * D[2]), at = (x, y, z) => { const i = floor((x - O[0]) / c), j = floor((y - O[1]) / c), k = floor((z - O[2]) / c); return i < 0 || j < 0 || k < 0 || i >= D[0] || j >= D[1] || k >= D[2] ? 0 : occ[(k * D[1] + j) * D[0] + i]; };
    for (let t = 0; t < m; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3, l = max(hypot(P[b] - P[a], P[b + 1] - P[a + 1], P[b + 2] - P[a + 2]), hypot(P[e] - P[a], P[e + 1] - P[a + 1], P[e + 2] - P[a + 2]), hypot(P[e] - P[b], P[e + 1] - P[b + 1], P[e + 2] - P[b + 2])), s = min(60, ceil(l / c / .8));
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, w = 1 - u - v, x = P[a] * w + P[b] * u + P[e] * v, y = P[a + 1] * w + P[b + 1] * u + P[e + 1] * v, z = P[a + 2] * w + P[b + 2] * u + P[e + 2] * v; occ[(floor((z - O[2]) / c) * D[1] + floor((y - O[1]) / c)) * D[0] + floor((x - O[0]) / c)] = 1; }
    }
    this.occ = { at, c, O, D };
    const steps = [1.2, 2.4, 3.8, 5.6, 8, 11.5, 16.5], K = steps.length, far = steps[K - 1] * c, fl = o.floor ?? 1, ao = new Float32Array(n), str = o.k ?? .92;
    for (let i = 0; i < n; i++) {
      const x = P[i * 3], y = P[i * 3 + 1], z = P[i * 3 + 2], nx = N[i * 3], ny = N[i * 3 + 1], nz = N[i * 3 + 2], sx = x + nx * c * 1.25, sy = y + ny * c * 1.25, sz = z + nz * c * 1.25; let w = 0, h = 0;
      for (let d = 0; d < DIRS.length; d += 3) {
        const dx = DIRS[d], dy = DIRS[d + 1], dz = DIRS[d + 2], q = dx * nx + dy * ny + dz * nz; if (q < .12) continue; w += q;
        for (let k = 0; k < K; k++) { const t = steps[k] * c, py = sy + dy * t; if (fl && py < 0) { h += q * .75 * (1 - t / (far * 1.6)); break; } if (at(sx + dx * t, py, sz + dz * t)) { h += q * (1 - .75 * t / far); break; } }
      }
      ao[i] = 1 - str * h / (w || 1);
    }
    // згладжування між сусідами по трикутнику
    const s = new Float32Array(n), k = new Float32Array(n); for (let t = 0; t < m; t += 3) { const a = I[t], b = I[t + 1], e = I[t + 2], v = ao[a] + ao[b] + ao[e]; s[a] += v; s[b] += v; s[e] += v; k[a] += 3; k[b] += 3; k[e] += 3; }
    const C = this.col.a; for (let i = 0; i < n; i++) C[i * 4 + 3] = C[i * 4 + 3] * clamp(k[i] ? (ao[i] * .45 + s[i] / k[i] * .55) : ao[i], .06, 1);
    return this;
  }
  /** Тінь на підлозі, карта size × size з полем pad: широка м'яка від усієї речі й точний слід там, де вона торкається підлоги. */
  ground(size = 96, pad = .28) {
    const { at, c } = this.occ, lo = this.lo, hi = this.hi, x0 = lo[0] - pad, z0 = lo[2] - pad, w = hi[0] - lo[0] + 2 * pad, d = hi[2] - lo[2] + 2 * pad, st = [1, 2.1, 3.5, 5.5, 8, 11.5, 16, 22], G = size >> 1, soft = new Float32Array(G * G);
    for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
      const x = x0 + (i + .5) / G * w, z = z0 + (j + .5) / G * d; let s = 0, n = 0;
      for (let k = 0; k < DIRS.length; k += 3) { const dy = DIRS[k + 1]; if (dy < .08) continue; n += dy; for (const t of st) if (at(x + DIRS[k] * t * c, lo[1] + c * .6 + dy * t * c, z + DIRS[k + 2] * t * c)) { s += dy * (1 - .6 * t / 22); break; } }
      soft[j * G + i] = s / n;
    }
    let foot = new Float32Array(size * size); const P = this.pos.a, I = this.idx.a, m = this.idx.n, top = lo[1] + .025, cell = min(w, d) / size;
    for (let t = 0; t < m; t += 3) {
      const a = I[t] * 3, b = I[t + 1] * 3, e = I[t + 2] * 3; if (min(P[a + 1], P[b + 1], P[e + 1]) > top) continue; const l = max(hypot(P[b] - P[a], P[b + 2] - P[a + 2]), hypot(P[e] - P[a], P[e + 2] - P[a + 2]), hypot(P[e] - P[b], P[e + 2] - P[b + 2])), s = min(120, ceil(l / cell / .8) || 1);
      for (let i = 0; i <= s; i++) for (let j = 0; j <= s - i; j++) { const u = i / s, v = j / s, q = 1 - u - v; if (P[a + 1] * q + P[b + 1] * u + P[e + 1] * v > top) continue; const x = floor((P[a] * q + P[b] * u + P[e] * v - x0) / w * size), z = floor((P[a + 2] * q + P[b + 2] * u + P[e + 2] * v - z0) / d * size); if (x >= 0 && z >= 0 && x < size && z < size) foot[z * size + x] = 1; }
    }
    for (let r = 0; r < 3; r++) { const o = new Float32Array(size * size); for (let j = 1; j < size - 1; j++) for (let i = 1; i < size - 1; i++) { const q = j * size + i; o[q] = foot[q] * .25 + (foot[q - 1] + foot[q + 1] + foot[q - size] + foot[q + size]) * .125 + (foot[q - size - 1] + foot[q - size + 1] + foot[q + size - 1] + foot[q + size + 1]) * .0625; } foot = o; }
    const o = new Uint8Array(size * size), pow1 = clamp(max(hi[0] - lo[0], hi[2] - lo[2]) / .8, .42, 1); // дрібні речі на столі дають легку тінь
    for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
      const u = clamp((i + .5) / 2 - .5, 0, G - 1), v = clamp((j + .5) / 2 - .5, 0, G - 1), a = floor(u), b = floor(v), p = u - a, q = v - b, a1 = min(G - 1, a + 1), b1 = min(G - 1, b + 1), s = mix(mix(soft[b * G + a], soft[b * G + a1], p), mix(soft[b1 * G + a], soft[b1 * G + a1], p), q), e = min(i, j, size - 1 - i, size - 1 - j) / (size * .12);
      o[j * size + i] = 255 * clamp(s * 1.05 + foot[j * size + i] * .6) * clamp(e) * pow1;
    }
    return { px: o, x: x0, z: z0, w, d };
  }
  /** Готові масиви: 32 байти на вершину. */
  pack() {
    const n = this.nv, b = new ArrayBuffer(n * 32), f = new Float32Array(b), i8 = new Int8Array(b), u8 = new Uint8Array(b), P = this.pos.a, N = this.nrm.a, T = this.uv.a, C = this.col.a, M = this.mat.a;
    for (let i = 0; i < n; i++) { const o = i * 8, q = i * 32; f[o] = P[i * 3]; f[o + 1] = P[i * 3 + 1]; f[o + 2] = P[i * 3 + 2]; i8[q + 12] = N[i * 3] * 127; i8[q + 13] = N[i * 3 + 1] * 127; i8[q + 14] = N[i * 3 + 2] * 127; f[o + 4] = T[i * 2]; f[o + 5] = T[i * 2 + 1]; u8.set(C.subarray(i * 4, i * 4 + 4), q + 24); u8[q + 28] = M[i]; }
    const I = new (n < 65536 ? Uint16Array : Uint32Array)(this.idx.n + this.clear.n); I.set(this.idx.a.subarray(0, this.idx.n)); I.set(this.clear.a.subarray(0, this.clear.n), this.idx.n);
    return { v: b, i: I, n: this.idx.n, k: this.clear.n, lo: this.lo, hi: this.hi };
  }
}
const exp2 = (x) => Math.exp(x);
// 42 рівномірні напрямки по сфері
const DIRS = (() => { const o = [], n = 42; for (let i = 0; i < n; i++) { const y = 1 - (2 * i + 1) / n, r = sqrt(1 - y * y), a = i * 2.399963; o.push(cos(a) * r, y, sin(a) * r); } return new Float32Array(o); })();

/** Трикутники для довільного контуру (відрізання вух). */
function earcut(P) {
  const n = P.length, V = [...Array(n).keys()], T = [], cr = (a, b, c) => (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]); let guard = 0;
  while (V.length > 3 && guard++ < n * n) {
    let cut = false;
    for (let i = 0; i < V.length; i++) {
      const a = V[(i + V.length - 1) % V.length], b = V[i], c = V[(i + 1) % V.length]; if (cr(P[a], P[b], P[c]) <= 1e-12) continue;
      if (V.some((k) => k !== a && k !== b && k !== c && cr(P[a], P[b], P[k]) > -1e-12 && cr(P[b], P[c], P[k]) > -1e-12 && cr(P[c], P[a], P[k]) > -1e-12)) continue;
      T.push([a, b, c]); V.splice(i, 1); cut = true; break;
    }
    if (!cut) break;
  }
  if (V.length >= 3) for (let i = 1; i < V.length - 1; i++) T.push([V[0], V[i], V[i + 1]]);
  return T;
}
