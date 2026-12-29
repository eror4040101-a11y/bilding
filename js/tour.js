// Вільна прогулянка: знадвору дім крутиться навколо своєї осі й наближається, усередині
// дивимось очима людини. Подвійний клік веде туди, куди показали, крізь двері та сходами.

import { Nav } from './nav.js';

const clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const wrap = (a) => a - Math.round(a / (2 * Math.PI)) * 2 * Math.PI;
const EYE = 1.6, PI = Math.PI;

/** env: { el, ring, view, world(), house(), T(), fit(az, el, lift, box), say(), reduced } */
export function makeTour(env) {
  const { el, view } = env;
  const t = {
    on: false, mode: 'orbit', f: 0, lift: 0, tlift: 0, day: 1.62, night: 0, dusk: 0, fov: 40, cam: null,
    az: .6, el: .2, taz: .6, tel: .2, zoom: 1, tzoom: 1, piv: null, tpiv: null, // знадвору
    pos: [0, EYE, 0], yaw: PI, pitch: 0, tyaw: PI, tpitch: 0, push: 0, side: 0, // усередині
    path: null, from: null, edge: 0, eye: 0,
  };
  let nav = null, key = '', keys = new Set();

  const map = () => {
    const h = env.house(), T = env.T(), k = [h.area, h.floors, h.fac, T, !!env.bare?.()].join();
    if (k !== key) { nav = new Nav(h, T, env.world().trees, env.bare?.()); key = k; }
    return nav;
  };
  const dirOf = (yaw, pitch) => [Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)];
  const walkFov = () => clamp(2 * Math.atan(Math.tan(.62) / Math.min(1, view.w / view.h * .8)) * 180 / PI, 58, 78);
  const blend = (len = .9) => { t.from = t.cam && !env.reduced ? { ...t.cam, k: 0, len } : null; };

  // ---- знадвору
  const small = () => view.w < 700;
  const frameBox = () => (small() ? [-.98, .98, -.5, .62] : [-.8, .8, -.66, .8]);
  function outside(h, p) { // чи камера не всередині стін чи даху
    if (p[1] < .45) return false;
    return !h.vols.some((v) => {
      const c = Math.cos(v.yaw), s = Math.sin(v.yaw), dx = p[0] - v.x, dz = p[2] - v.z, x = Math.abs(dx * c - dz * s), z = Math.abs(dx * s + dz * c), m = .7;
      return x < v.S / 2 + m && z < v.L / 2 + m && p[1] < v.Yt + (t.lift > .5 ? 0 : Math.max(0, v.S / 2 - x) * v.tan) + m;
    });
  }
  function orbitCam() {
    const h = env.house(), g = env.fit(t.az, t.el, t.lift, frameBox()), piv = t.piv || g.o, dir = g.dir;
    let D = g.D / t.zoom; const at = (d) => piv.map((v, i) => v + dir[i] * d);
    t.edge = 0;
    while (D < 80 && !outside(h, at(D))) { D += .15; t.edge = 1; }
    const p = at(D); p[1] = Math.max(.5, p[1]);
    const k = 1 / Math.max(1, t.zoom); // зблизька центр кадру там, куди наближаємо
    return { pos: p, tgt: piv, fov: g.fov, shift: [g.sx * k, g.sy * k] };
  }

  // ---- усередині
  const walkCam = () => ({ pos: t.pos, tgt: t.pos.map((v, i) => v + dirOf(t.yaw, t.pitch)[i]), fov: t.path?.drop ? mix(t.path.fov, walkFov(), smooth(.1, 1, t.path.s / t.path.drop)) : walkFov(), shift: [0, 0] });
  /** Точка на ламаній на відстані s, трохи згладжена на поворотах. */
  function along(P, s) {
    const one = (q) => { q = clamp(q, 0, P.len); let i = 1; while (i < P.pts.length - 1 && P.at[i] < q) i++; return mix3(P.pts[i - 1], P.pts[i], clamp((q - P.at[i - 1]) / Math.max(1e-5, P.at[i] - P.at[i - 1]), 0, 1)); };
    const r = Math.min(.35, s, P.len - s), o = [0, 0, 0];
    for (const d of [-1, -.5, 0, .5, 1]) one(s + d * r).forEach((v, i) => { o[i] += v / 5; });
    return o;
  }
  function measure(pts) { const at = [0]; for (let i = 1; i < pts.length; i++) at.push(at[i - 1] + Math.hypot(...pts[i].map((v, k) => v - pts[i - 1][k]))); return { pts, at, len: at[at.length - 1] }; }

  /** Іти до місця. look: на що дивитись наприкінці. */
  function go(goal, look) {
    if (!goal) return false;
    const n = map(), was = t.mode; let start, head = [];
    if (was === 'orbit') { const c = t.cam.pos; start = n.free(0, c[0], c[2], 14); head = [c]; } else start = n.free(t.f, t.pos[0], t.pos[2], 1.5);
    const way = start && n.route(start, goal); if (!way) return false;
    const pts = way.map(([x, y, z]) => [x, y + EYE, z]);
    if (was === 'walk') pts[0] = [...t.pos];
    const P = measure([...head, ...pts]);
    if (head.length) { P.drop = P.at[1] + Math.min(5, P.len - P.at[1]) * .6; P.y0 = head[0][1]; P.fov = t.cam.fov; }
    if (P.len < .25 && !look) return false;
    const c = t.cam, d = c.tgt.map((v, i) => v - c.pos[i]), L = Math.hypot(...d);
    if (was === 'orbit') { t.yaw = t.tyaw = Math.atan2(d[0], d[2]); t.pitch = t.tpitch = Math.asin(d[1] / L); t.pos = [...c.pos]; blend(.7); }
    Object.assign(P, { s: 0, t: 0, dur: clamp(P.len / (head.length ? 8 : 2.6), .5, head.length ? 5.5 : 7), look, goal, free: false });
    t.mode = 'walk'; t.path = P; t.push = t.side = 0; t.tlift = 0;
    if (env.reduced) { P.t = P.dur; }
    env.say(); return true;
  }
  function stepPath(dt) {
    const P = t.path; P.t += dt;
    const k = clamp(P.t / P.dur, 0, 1), a = .28, e = k < a ? k * k / (2 * a * (1 - a)) : k > 1 - a ? 1 - (1 - k) ** 2 / (2 * a * (1 - a)) : (k - a / 2) / (1 - a); // розгін, рівний крок, гальмування
    P.s = e * P.len; t.pos = along(P, P.s);
    if (P.drop) t.pos[1] = mix(P.y0, Math.min(t.pos[1], P.pts[P.pts.length - 1][1]), smooth(0, P.drop, P.s));
    if (!P.free) { // дивимось уперед по дорозі, наприкінці на ціль
      const ahead = along(P, Math.min(P.len, P.s + 1.6)), left = P.len - P.s, to = P.look && left < 1.8 ? P.look : left > .5 ? ahead : null;
      if (to) { const d = to.map((v, i) => v - t.pos[i]), h = Math.hypot(d[0], d[2]); if (h > .15) { t.tyaw = t.yaw + wrap(Math.atan2(d[0], d[2]) - t.yaw); t.tpitch = clamp(Math.atan2(d[1], h), -.35, .3); } }
      if (P.drop && P.s < P.at[1]) { const q = env.house().center, d = [q[0] - t.pos[0], 2.6 - t.pos[1], q[2] - t.pos[2]]; t.tyaw = t.yaw + wrap(Math.atan2(d[0], d[2]) - t.yaw); t.tpitch = Math.atan2(d[1], Math.hypot(d[0], d[2])); }
    }
    if (!P.drop || P.s > P.drop) t.f = t.pos[1] - EYE > 1.9 ? 1 : 0;
    if (k >= 1) { t.f = P.goal.f; t.path = null; env.say(); }
  }
  function stroll(dt) {
    let f = t.push * (1 - Math.exp(-dt * 7)); t.push -= f;
    const v = 2.3 * dt; let s = 0;
    if (keys.has('KeyW')) f += v; if (keys.has('KeyS')) f -= v; if (keys.has('KeyD')) s += v; if (keys.has('KeyA')) s -= v;
    if (Math.abs(f) + Math.abs(s) < 1e-4) { t.push = 0; return; }
    const n = map(), sn = Math.sin(t.yaw), cs = Math.cos(t.yaw), dx = sn * f - cs * s, dz = cs * f + sn * s, m = Math.ceil(Math.hypot(dx, dz) / .08); let [x, , z] = t.pos;
    // двері вузькі: якщо впираємось кутом, трохи зсуваємось убік
    for (let i = 0; i < m; i++) {
      const ax = dx / m, az = dz / m, L = Math.hypot(ax, az), sx = -az / L * .06, sz = ax / L * .06;
      const step = [[ax, az], [ax + sx, az + sz], [ax - sx, az - sz], [ax, 0], [0, az]].find(([p, q]) => Math.abs(p) + Math.abs(q) > 1e-6 && n.can(t.f, x + p, z + q));
      if (!step) { t.push = 0; break; } x += step[0]; z += step[1];
    }
    t.pos[0] = x; t.pos[2] = z;
    // ступили на сходи
    const c = n.climb; if (!c) return;
    const st = n.stair, zz = t.f ? st.zB : st.zA;
    if (dx > 0 && sn * Math.sign(f || 1) > .55 && x > st.x0 - .42 && x < st.x0 + .3 && Math.abs(z - zz) < .55) { const to = t.f ? c.foot : c.top; go(n.free(to.f, to.x - .5, to.z + (to.f ? .4 : -.2), 1.5) || to, [0, to.y + EYE, env.house().zg]); }
  }

  // ---- миша, пальці, клавіші
  const rayAt = (x, y) => {
    const m = env.world().ivp; if (!m) return null;
    const X = x / view.w * 2 - 1, Y = 1 - y / view.h * 2, q = (z) => { const o = [0, 1, 2, 3].map((r) => m[r] * X + m[4 + r] * Y + m[8 + r] * z + m[12 + r]); return [o[0] / o[3], o[1] / o[3], o[2] / o[3]]; };
    const a = t.cam.pos, b = q(.9), d = b.map((v, i) => v - a[i]), L = Math.hypot(...d);
    return map().ray(a, d.map((v) => v / L), t.lift > .4);
  };
  const climbing = () => { const s = t.path && map().stair; return !!s && t.pos[0] > s.x0 - .3 && t.pos[2] > s.z0 && t.pos[2] < s.z9 && t.pos[1] > 2.2; };
  function goTo(x, y) {
    if (climbing()) return; // на сходах не розвертаємось
    const hit = rayAt(x, y); if (!hit) return;
    if (t.mode === 'orbit' && hit.roof) { t.tpiv = hit.p; t.piv ||= env.fit(t.az, t.el, t.lift, frameBox()).o; t.tzoom = clamp(t.tzoom * 1.7, 1, 6); return; }
    const spot = map().stand(hit); if (!spot) return;
    // у вузькому коридорі не розвертаємось носом у стіну, а дивимось далі по дорозі
    const tight = hit.wall && Math.abs(hit.n[1]) < .6 && Math.hypot(hit.p[0] - spot.x, hit.p[2] - spot.z) < 1.1;
    ping(spot); go(spot, tight || (hit.n[1] > .6 && hit.p[1] < spot.y + .25) ? null : hit.p);
  }
  function zoom(k, x, y) { // k > 0 ближче
    if (t.mode === 'walk') { if (t.path) t.path.free = true; else t.push = clamp(t.push + k * 1.5, -4, 4); return; }
    if (k > 0 && (t.edge || t.tzoom > 6.9)) { t.hold = (t.hold || 0) + k; if (t.hold > 1.2) { t.hold = 0; const hit = rayAt(x, y), s = map().stand(hit); if (s && !hit.roof) go(s); } return; }
    t.hold = 0;
    const z = clamp(t.tzoom * Math.exp(k * .28), .78, 7);
    if (z > t.tzoom && z > 1) { // тягнемось до того, що під курсором
      const hit = rayAt(x, y), o = t.tpiv || t.piv || env.fit(t.az, t.el, t.lift, frameBox()).o;
      if (hit && hit.t < 60) { t.piv ||= [...o]; t.tpiv = mix3(o, hit.p, 1 - t.tzoom / z); }
    } else if (z <= 1) { if (t.piv) t.tpiv = env.fit(t.az, t.el, t.lift, frameBox()).o; } else if (t.piv) t.tpiv = mix3(env.fit(t.az, t.el, t.lift, frameBox()).o, t.tpiv || t.piv, (z - 1) / (t.tzoom - 1 || 1));
    t.tzoom = z;
  }
  /** touch: ведуть пальцем. Екран телефона вузький, тож той самий рух повертає втричі далі, ніж мишка. */
  function look(dx, dy, touch) {
    if (t.mode === 'orbit') { t.taz -= dx * .0052; t.tel = clamp(t.tel + dy * .0042, .02, 1.4); return; }
    if (t.path) t.path.free = true;
    const k = t.cam.fov * PI / 180 / view.h * 1.15; t.tyaw += dx * k * (touch ? 3.2 : 1); t.tpitch = clamp(t.tpitch + dy * k * (touch ? 1.8 : 1), -1.35, 1.35);
  }
  const pts = new Map(); let gap = 0, moved = 0, tap = null, hover = null;
  const lens = () => { const [a, b] = [...pts.values()]; return Math.hypot(a[0] - b[0], a[1] - b[1]); };
  el.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button') || e.button > 0) return;
    el.focus({ preventScroll: true }); el.setPointerCapture(e.pointerId); pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 1) moved = 0; if (pts.size === 2) gap = lens(); el.classList.add('is-drag'); env.wake();
  });
  el.addEventListener('pointermove', (e) => {
    const p = pts.get(e.pointerId); env.wake();
    if (!p) { hover = e.pointerType === 'mouse' && !e.target.closest('button') ? [e.clientX, e.clientY] : null; return; }
    const dx = e.clientX - p[0], dy = e.clientY - p[1]; p[0] = e.clientX; p[1] = e.clientY; moved += Math.abs(dx) + Math.abs(dy); hover = null;
    if (pts.size === 1) { if (moved > 5) look(dx, dy, e.pointerType !== 'mouse'); } else if (pts.size === 2) { const g = lens(), v = [...pts.values()]; zoom(Math.log(g / gap) * (t.mode === 'walk' ? 2 : 3.4), (v[0][0] + v[1][0]) / 2, (v[0][1] + v[1][1]) / 2); gap = g; moved = 99; }
  });
  const lift = (e) => {
    if (!pts.delete(e.pointerId)) return; if (!pts.size) el.classList.remove('is-drag'); env.wake();
    if (e.type !== 'pointerup' || pts.size || moved > 12) { if (pts.size) moved = 99; tap = null; return; }
    const n = performance.now();
    if (tap && n - tap[2] < 420 && Math.hypot(tap[0] - e.clientX, tap[1] - e.clientY) < 34) { tap = null; goTo(e.clientX, e.clientY); env.used(); } else tap = [e.clientX, e.clientY, n];
  };
  el.addEventListener('pointerup', lift); el.addEventListener('pointercancel', lift);
  el.addEventListener('pointerleave', () => { hover = null; });
  el.addEventListener('wheel', (e) => { e.preventDefault(); const d = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1); zoom(clamp(-d / 100, -2, 2) * (e.ctrlKey ? 4 : 1), e.clientX, e.clientY); env.wake(); }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.target !== el || e.ctrlKey || e.metaKey || e.altKey) return;
    const a = { ArrowLeft: [-34, 0], ArrowRight: [34, 0], ArrowUp: [0, 24], ArrowDown: [0, -24] }[e.key], z = { '+': 1, '=': 1, '-': -1 }[e.key];
    if (a) look(-a[0], a[1]); else if (z) zoom(z, view.w / 2, view.h / 2);
    else if (/^Key[WASD]$/.test(e.code)) { if (t.mode === 'orbit') { const m = { KeyW: () => zoom(.6, view.w / 2, view.h / 2), KeyS: () => zoom(-.6), KeyA: () => look(24, 0), KeyD: () => look(-24, 0) }; m[e.code](); } else { if (t.path) t.path.free = true; keys.add(e.code); } }
    else return;
    e.preventDefault(); env.wake();
  });
  addEventListener('keyup', (e) => keys.delete(e.code)); addEventListener('blur', () => keys.clear());

  // ---- кільце там, де опинимось
  let shown = null, until = 0;
  const ping = (s) => { shown = s; until = performance.now() + 900; };
  function drawRing(now) {
    const busy = t.path || pts.size; let s = now < until ? shown : null;
    if (!s && hover && !busy) { const hit = rayAt(...hover); s = hit && !(t.mode === 'orbit' && hit.roof) ? map().stand(hit) : null; }
    const w = env.world(); let d = '';
    if (s) for (const r of [.3, .2]) {
      const P = []; for (let i = 0; i < 28; i++) { const a = i / 28 * 2 * PI, q = w.project([s.x + Math.cos(a) * r, s.y + .02, s.z + Math.sin(a) * r]); if (!q) { P.length = 0; break; } P.push(`${(q[0] * view.w).toFixed(1)} ${(q[1] * view.h).toFixed(1)}`); }
      if (P.length) d += `M${P.join('L')}Z`;
    }
    if (env.ring.getAttribute('d') !== d) env.ring.setAttribute('d', d);
  }

  return Object.assign(t, {
    /** start: з якої камери починаємо. inside: одразу очима людини. */
    open({ cam, inside, az, el: up, day, night, eye = 0 }) {
      const n = map(); keys.clear(); pts.clear(); el.classList.remove('is-drag');
      Object.assign(t, { on: true, cam: cam && { pos: [...cam.pos], tgt: [...cam.tgt], fov: cam.fov, shift: [...cam.shift] }, day, night, dusk: night > .5 ? 1 : 0, lift: 0, tlift: 0, path: null, push: 0, piv: null, tpiv: null, zoom: 1, tzoom: 1, hold: 0 });
      t.az = t.taz = az ?? .6; t.el = t.tel = Math.max(.12, up ?? .2);
      const s = inside && n.free(0, cam.pos[0], cam.pos[2], 4);
      if (s) { const d = cam.tgt.map((v, i) => v - cam.pos[i]); t.mode = 'walk'; t.f = 0; t.pos = [s.x, s.y + EYE, s.z]; t.yaw = t.tyaw = Math.atan2(d[0], d[2]); t.pitch = t.tpitch = -.06; } else t.mode = 'orbit';
      t.eye = eye; blend(); if (!t.from) t.cam = t.mode === 'walk' ? walkCam() : orbitCam();
      env.say();
    },
    close() { t.on = false; t.path = null; keys.clear(); env.ring.setAttribute('d', ''); },
    /** Кнопки: 'out', 0 або 1 (поверх). */
    place(v) {
      if (climbing()) return;
      const h = env.house(), n = map();
      if (v === 'out') {
        if (t.mode === 'orbit') { t.tzoom = 1; if (t.piv) t.tpiv = env.fit(t.taz, t.tel, t.tlift, frameBox()).o; return; }
        const y = t.yaw + PI; Object.assign(t, { mode: 'orbit', path: null, piv: null, tpiv: null, zoom: 1.35, tzoom: 1, az: y, taz: y, el: .22, tel: .22 }); t.from = null; t.cam = orbitCam(); env.flash(); env.say(); return;
      }
      if (t.mode === 'walk' && t.f === v && !t.path && n.inside(t.pos)) return;
      go(n.free(v, v ? .9 : .6, h.zg - (v ? 2.2 : 1.5), 4), v ? [-h.inner * .5, 4, h.z1] : [-h.inner * .3, 1.6, h.z1]);
    },
    upstairs: () => !!map().climb,
    step(dt, now) {
      const k = (r) => (env.reduced ? 1 : 1 - Math.exp(-dt * r)); let c;
      t.lift = mix(t.lift, t.tlift, k(3.2)); t.night = mix(t.night, t.dusk, k(2.6)); t.day = mix(t.day, t.dusk ? 3 : 1.62, k(2.6));
      if (t.mode === 'orbit') {
        t.az = mix(t.az, t.taz, k(9)); t.el = mix(t.el, t.tel, k(9)); t.zoom = mix(t.zoom, t.tzoom, k(8)); if (t.piv && t.tpiv) t.piv = mix3(t.piv, t.tpiv, k(8));
        if (t.edge && t.tzoom > t.zoom) t.tzoom = t.zoom;
        c = orbitCam();
      } else {
        if (t.path) stepPath(dt); else { stroll(dt); if (!t.path) t.pos[1] = mix(t.pos[1], map().floor(t.f, t.pos[0], t.pos[2]) + EYE, k(8)); }
        t.yaw = mix(t.yaw, t.tyaw, k(t.path && !t.path.free ? 3.2 : 16)); t.pitch = mix(t.pitch, t.tpitch, k(t.path && !t.path.free ? 3 : 16));
        c = walkCam();
      }
      if (t.from) { const f = t.from; f.k += dt / f.len; const e = smooth(0, 1, f.k), D = Math.hypot(...f.tgt.map((v, i) => v - f.pos[i])), L = Math.hypot(...c.tgt.map((v, i) => v - c.pos[i])), far = c.pos.map((v, i) => v + (c.tgt[i] - v) * D / L); c = { pos: mix3(f.pos, c.pos, e), tgt: mix3(f.tgt, far, e), fov: mix(f.fov, c.fov, e), shift: [0, 1].map((i) => mix(f.shift[i], c.shift[i], e)) }; if (f.k >= 1) t.from = null; }
      const busy = t.from || t.path || keys.size || Math.abs(t.lift - t.tlift) + Math.abs(t.night - t.dusk) + Math.abs(t.az - t.taz) + Math.abs(t.zoom - t.tzoom) + Math.abs(t.yaw - t.tyaw) + Math.abs(t.push) > .004;
      const inn = c.pos[1] < env.house().height && map().inside(c.pos) ? 1 : 0; t.eye = mix(t.eye, inn, k(2.6));
      t.cam = c; if (busy || Math.abs(t.eye - inn) > .01) env.wake(); return c;
    },
    after: drawRing,
  });
}
