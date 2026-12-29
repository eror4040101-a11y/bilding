// Світло в кімнатах. Дім перетворюється на грубу сітку кубиків, і відеокарта пускає крізь неї промені:
// небо й газон світять у вікна, лампи навколо себе, а стіни, підлога й меблі відбивають це далі.
// Результат лежить у двох об'ємних сітках (день і вечір), шейдер лише читає їх. Рахується частинами між кадрами.

import { M } from './kit.js';
import { SURF, albedo } from './surfaces.js';

const c3 = (r, g, b) => [r ** 2.2, g ** 2.2, b ** 2.2];
// як поверхня відбиває світло. Чого тут немає, те світла не затримує (рами, лампи, дрібний метал)
const ALB = {
  [M.SLAB]: c3(.57, .57, .55), [M.BLOCK]: c3(.84, .83, .8), [M.CONC]: c3(.55, .55, .53), [M.PINE]: c3(.7, .53, .35), [M.LARCH]: c3(.5, .35, .24), [M.ROOF]: c3(.23, .23, .24), [M.EPS]: c3(.86, .88, .9), [M.WOOL]: c3(.63, .54, .36), [M.MEMB]: c3(.76, .78, .8),
  [M.PLASTER]: c3(.9, .885, .86), [M.OAK]: c3(.66, .49, .33), [M.CEIL]: c3(.56, .4, .26), [M.OSB]: c3(.65, .5, .34), [M.DECK]: c3(.48, .36, .27), [M.CHAR]: c3(.2, .2, .21), [M.RENDER]: c3(.88, .87, .84), [M.DARK]: c3(.17, .18, .19), [M.STONE]: c3(.43, .42, .41), [M.WHITE]: c3(.9, .9, .88),
};
const ROUGHIN = new Set([M.SLAB, M.BLOCK, M.CONC, M.PINE, M.EPS, M.WOOL, M.MEMB, M.OSB, M.ROOF]); // це ховається під оздобленням
const NAMES = Object.keys(SURF);

function voxels(h) {
  let x0 = 1e9, x1 = -1e9, z0 = 1e9, z1 = -1e9; for (const v of h.vols) { const c = Math.abs(Math.cos(v.yaw)), s = Math.abs(Math.sin(v.yaw)), hx = (v.S * c + v.L * s) / 2, hz = (v.S * s + v.L * c) / 2; x0 = Math.min(x0, v.x - hx); x1 = Math.max(x1, v.x + hx); z0 = Math.min(z0, v.z - hz); z1 = Math.max(z1, v.z + hz); }
  x0 -= .45; x1 += .45; z0 -= .45; z1 += .45; const y0 = .05, y1 = h.height + .15, s = .15, D = [Math.ceil((x1 - x0) / s), Math.ceil((y1 - y0) / s), Math.ceil((z1 - z0) / s)], O = [x0, y0, z0], px = new Uint8Array(D[0] * D[1] * D[2] * 4), pr = new Uint8Array(D[0] * D[1] * D[2]);
  const [D0, D1, D2] = D, W = [0, 0, 0, 0, 0, 0];
  const span = (a, b, k) => { let i = Math.floor((a - O[k]) / s + .35), j = Math.ceil((b - O[k]) / s - .35) - 1; if (j < i) i = j = Math.floor(((a + b) / 2 - O[k]) / s); W[k * 2] = Math.max(0, i); W[k * 2 + 1] = Math.min(D[k] - 1, j); };
  const box = (cx, cy, cz, hx, hy, hz, qx, qy, qz, qw, c, p) => {
    const r = c[0] * 255, g = c[1] * 255, b = c[2] * 255, tilt = Math.abs(qx) + Math.abs(qz) > 1e-4;
    if (!tilt) { const cs = Math.abs(1 - 2 * qy * qy), sn = Math.abs(2 * qy * qw), ex = hx * cs + hz * sn, ez = hx * sn + hz * cs; span(cx - ex, cx + ex, 0); span(cy - hy, cy + hy, 1); span(cz - ez, cz + ez, 2); }
    else {
      const R = (x, y, z) => { const tx = 2 * (qy * z - qz * y), ty = 2 * (qz * x - qx * z), tz = 2 * (qx * y - qy * x); return [x + qw * tx + qy * tz - qz * ty, y + qw * ty + qz * tx - qx * tz, z + qw * tz + qx * ty - qy * tx]; }, X = R(hx, 0, 0), Y = R(0, hy, 0), Z = R(0, 0, hz), C = [cx, cy, cz];
      for (let k = 0; k < 3; k++) { const e = Math.abs(X[k]) + Math.abs(Y[k]) + Math.abs(Z[k]); W[k * 2] = Math.max(0, Math.floor((C[k] - e - O[k]) / s)); W[k * 2 + 1] = Math.min(D[k] - 1, Math.floor((C[k] + e - O[k]) / s)); }
    }
    const [i0, i1, j0, j1, k0, k1] = W;
    for (let k = k0; k <= k1; k++) for (let j = j0; j <= j1; j++) for (let i = i0, n = (k * D1 + j) * D0 + i0; i <= i1; i++, n++) {
      if (pr[n] > p) continue;
      if (tilt) { const x = O[0] + (i + .5) * s - cx, y = O[1] + (j + .5) * s - cy, z = O[2] + (k + .5) * s - cz, a = -qx, b = -qy, g = -qz, tx = 2 * (b * z - g * y), ty = 2 * (g * x - a * z), tz = 2 * (a * y - b * x); if (Math.abs(x + qw * tx + b * tz - g * ty) > hx + s * .3 || Math.abs(y + qw * ty + g * tx - a * tz) > hy + s * .42 || Math.abs(z + qw * tz + a * ty - b * tx) > hz + s * .3) continue; }
      pr[n] = p; const o = n * 4; px[o] = r; px[o + 1] = g; px[o + 2] = b; px[o + 3] = 255;
    }
  };
  const hue = {}; // колір поверхні рахуємо раз на матеріал
  const b = h.boxes; for (let i = 0; i < h.count; i++) { const o = i * 20, m = b[o + 16], out = b[o + 19]; if (out > 0) continue; const c = m >= 40 ? (hue[m] ||= albedo(NAMES[m - 40])) : ALB[m]; if (!c) continue; const hx = b[o + 4] / 2, hy = b[o + 5] / 2, hz = b[o + 6] / 2; if ((hx < .05) + (hy < .05) + (hz < .05) > 1) continue; box(b[o], b[o + 1], b[o + 2], hx, hy, hz, b[o + 8], b[o + 9], b[o + 10], b[o + 11], c, ROUGHIN.has(m) ? 1 : 3); }
  const p = h.proxy; for (let i = 0; i < p.length; i += 20) { const c = hue[p[i + 16]] ||= albedo(NAMES[p[i + 16] - 40]), hx = p[i + 4] / 2 - .13, hy = p[i + 5] / 2 - .06, hz = p[i + 6] / 2 - .13; if (hx < .10 || hz < .10 || hy < .12) continue; box(p[i], p[i + 1] - .06, p[i + 2], hx, hy, hz, p[i + 8], p[i + 9], p[i + 10], p[i + 11], c, 4); }
  return { D, O, s, px, size: [D[0] * s, D[1] * s, D[2] * s] };
}

const TRACE = `
uniform sampler3D uP0,uP1; uniform vec4 uVo; uniform vec3 uVd; uniform vec4 uPo; uniform vec3 uPd; uniform float uY; uniform vec4 uRot; uniform sampler2D uDat; uniform float uN,uGain,uDay;
bool trace(vec3 o,vec3 d,float far,out vec3 hp,out vec3 hn,out vec3 ha){
  vec3 p=(o-uVo.xyz)/uVo.w,s=vec3(d.x<0.?-1.:1.,d.y<0.?-1.:1.,d.z<0.?-1.:1.),inv=1./max(abs(d),1e-5),c=floor(p),tm=(s*(c-p)+max(s,0.))*inv,m=vec3(0.);float t=0.;
  for(int k=0;k<220;k++){
    m=tm.x<tm.y?(tm.x<tm.z?vec3(1.,0.,0.):vec3(0.,0.,1.)):(tm.y<tm.z?vec3(0.,1.,0.):vec3(0.,0.,1.));
    t=dot(m,tm);tm+=m*inv;c+=m*s;
    if(t*uVo.w>far||any(lessThan(c,vec3(0.)))||any(greaterThanEqual(c,uVd))) return false;
    vec4 v=texelFetch(uVox,ivec3(c),0);
    if(v.a>.5){hp=o+d*t*uVo.w;hn=-m*s;ha=v.rgb;return true;}
  }
  return false;
}
bool solid(vec3 P){return texelFetch(uVox,ivec3((P-uVo.xyz)/uVo.w),0).a>.5;}
// проба впритул до стіни теж не рахується: інакше крізь тонку перегородку протікало б світло сусідньої кімнати
bool shut(vec3 P){float e=max(uPo.w-.14,.03);return solid(P)||solid(P+vec3(e,0.,0.))||solid(P-vec3(e,0.,0.))||solid(P+vec3(0.,0.,e))||solid(P-vec3(0.,0.,e));}
// що видно у вікно: небо, стіна лісу, газон
vec3 outL(vec3 d){
  vec3 c=skyCol(normalize(vec3(d.x,max(d.y,.03),d.z))),w=vec3(.115,.125,.080)*(uAmb.g*1.9+uSunC.g*.11),g=vec3(.150,.155,.105)*(uSunC.rgb*vec3(.9,1.,1.25)*max(uSun.y,0.)*.7+uAmb.rgb);
  c=mix(mix(c,w*1.5,smoothstep(.34,.08,d.y)*.66),g,smoothstep(.03,-.09,d.y));float l=dot(c,vec3(.3,.6,.1));return mix(vec3(l)*vec3(1.02,1.,.97),c,.38); // стіни не мають зеленіти від газону
}
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
const vec3 LU=vec3(.3,.6,.1);
`;
const DIRECT_FS = `
void main(){
  vec3 P=uPo.xyz+vec3(gl_FragCoord.x,uY+.5,gl_FragCoord.y)*uPo.w;if(shut(P)){o0=vec4(0.);o1=vec4(0.);return;}
  vec3 s=vec3(0.),t=vec3(0.),a,b,e;int n=int(uN);
  for(int i=0;i<n;i++){
    vec4 A=texelFetch(uDat,ivec2(i,0),0),B=texelFetch(uDat,ivec2(i,1),0);vec3 v=A.xyz-P;float d2=dot(v,v),d=sqrt(d2);v/=max(d,1e-3);
    if(uDay>.5&&B.w<.5){ // портал: A центр і площа, B напрям назовні
      float co=dot(v,B.xyz);if(co<=.02) continue;float w=A.w*co/(d2+A.w*.32);if(w<.0006) continue;if(trace(P,v,d-.12,a,b,e)) continue;
      vec3 L=outL(v)*uGain*w/12.566;s+=L;t+=dot(L,LU)*v;
    }else{ // лампа: A місце й куди світить (1 донизу), B колір
      if(d2>90.) continue;float w=1./(d2+.10)*.25;if(A.w>.01) w*=mix(1.,smoothstep(-.35,.45,v.y)*1.5+.05,A.w);if(w<.0008) continue;if(d>.32&&trace(P,v,d-.30,a,b,e)) continue;
      vec3 L=B.rgb*w;s+=L;t+=dot(L,LU)*v;
    }
  }
  o0=vec4(s,1.);o1=vec4(t,1.);
}`;
const BOUNCE_FS = `
uniform sampler3D uD0,uD1;
void main(){
  vec3 P=uPo.xyz+vec3(gl_FragCoord.x,uY+.5,gl_FragCoord.y)*uPo.w;if(shut(P)){o0=vec4(0.);o1=vec4(0.);return;}
  ivec3 g=ivec3(gl_FragCoord.x,gl_FragCoord.y,uY);vec4 a=texelFetch(uD0,g,0),b=texelFetch(uD1,g,0);vec3 s=vec3(0.),t=vec3(0.);float k0=dot(vec3(g),vec3(1.,57.3,113.7))+uRot.x*91.7;vec4 rq=normalize(vec4(h11(k0),h11(k0+17.1),h11(k0+31.7),h11(k0+47.9))*2.-.999);
  for(int i=0;i<RAYS;i++){
    float z=1.-(2.*float(i)+1.)/float(RAYS),an=float(i)*2.399963,r=sqrt(max(0.,1.-z*z));vec3 d=normalize(qr(rq,vec3(r*cos(an),z,r*sin(an)))),hp,hn,ha,x,y,w;
    if(!trace(P,d,60.,hp,hn,ha)) continue;
    vec3 q=((hp+hn*uPo.w*.95-uPo.xyz)/(uPd*uPo.w)).xzy;vec4 e0=textureLod(uP0,q,0.),e1=textureLod(uP1,q,0.);vec3 E=e0.w>.02?shE(e0,e1,hn):vec3(0.);
    if(uDay>.5){float nl=dot(hn,uSun.xyz);if(nl>.01&&!trace(hp+hn*.08,uSun.xyz,40.,x,y,w)) E+=mix(uSunC.rgb,vec3(dot(uSunC.rgb,LU)),.45)*nl*.72;}
    ha=mix(vec3(dot(ha,LU)),ha,.68);vec3 L=ha*E;s+=L;t+=dot(L,LU)*d; // дубова підлога не має фарбувати стіни в коричневе
  }
  o0=vec4(a.rgb+s/float(RAYS),1.);o1=vec4(b.rgb+t/float(RAYS),1.);
}`;
// згладжування: сусідні проби тієї ж кімнати, стіни не пропускають (у них вага нуль)
const SMOOTH_FS = `
void main(){
  ivec3 g=ivec3(gl_FragCoord.x,gl_FragCoord.y,uY),m=ivec3(uPd.x,uPd.z,uPd.y)-1;vec4 a=texelFetch(uP0,g,0),b=texelFetch(uP1,g,0);if(a.w<.5){o0=a;o1=b;return;}
  float w=2.;vec4 s=a*w,t=b*w;for(int i=0;i<6;i++){ivec3 e=i==0?ivec3(1,0,0):i==1?ivec3(-1,0,0):i==2?ivec3(0,1,0):i==3?ivec3(0,-1,0):i==4?ivec3(0,0,1):ivec3(0,0,-1);ivec3 q=clamp(g+e,ivec3(0),m);vec4 c=texelFetch(uP0,q,0);s+=c;t+=texelFetch(uP1,q,0);}
  o0=vec4(s.rgb/s.w,1.);o1=vec4(t.rgb/s.w,1.);
}`;
export const giSources = (H, LIGHT, FULL, rays) => ({ giS: [H + FULL, H + LIGHT + TRACE + SMOOTH_FS], giD: [H + FULL, H + LIGHT + TRACE + DIRECT_FS], giB: [H + FULL, H + LIGHT + `#define RAYS ${rays}\n` + TRACE + BOUNCE_FS] });

/** Дім, з якого починається сторінка, завжди той самий, тож його світло пораховане наперед (256 променів на пробу) і лежить у файлі. */
const FIRST_HOME = (h) => h.area === 142 && h.floors === 1 && h.fac === 'larch';
async function litFile() {
  const r = await fetch('img/scene/light.bin'); if (!r.ok) throw new Error('light ' + r.status); let b = await r.arrayBuffer(); const z = new Uint8Array(b, 0, 2);
  if (z[0] === 31 && z[1] === 139) b = await new Response(new Blob([b]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer();
  // заголовок: точність, розмір сітки, крок, початок, скільки кімнат і їхня яскравість; тоді маска живих проб і числа половинної точності
  const f = new Float32Array(b, 0, 9), M = f[0], n = [f[1], f[2], f[3]], N = n[0] * n[1] * n[2], ns = f[8], L = new Float32Array(b, 36, ns * 2), at = 36 + ns * 8, bits = new Uint8Array(b, at, Math.ceil(N / 8)), live = []; for (let i = 0; i < N; i++) if (bits[i >> 3] >> (i & 7) & 1) live.push(i);
  const K = live.length, lo = new Uint8Array(b, at + bits.length, K * 12), hi = new Uint8Array(b, at + bits.length + K * 12, K * 12), vol = [0, 1, 2, 3].map(() => new Uint16Array(N * 4));
  for (let c = 0, o = 0; c < 12; c++) { const v = vol[c / 3 | 0], k = c % 3; let p = 0; for (let i = 0; i < K; i++, o++) { const x = lo[o] | hi[o] << 8; p = (p + ((x >> 1) ^ -(x & 1))) & 0xffff; const j = live[i] * 4; v[j + k] = p << (10 - M); if (!k) v[j + 3] = 0x3c00; } }
  return { n, s: f[4], O: [f[5], f[6], f[7]], L, vol };
}

export class RoomLight {
  constructor(world) { this.w = world; this.fade = 0; this.jobs = []; this.key = null; this.on = world.half; const gl = world.gl; if (!this.on) return; this.fb = gl.createFramebuffer(); this.dat = gl.createTexture(); this.vox = gl.createTexture(); this.vol = {}; this.empty3D(); }
  empty3D() { const gl = this.w.gl; this.t0 = gl.createTexture(); gl.activeTexture(gl.TEXTURE10); gl.bindTexture(gl.TEXTURE_3D, this.t0); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, 1, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const u of [10, 11, 12, 13]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_3D, this.t0); } }
  tex(n) { const gl = this.w.gl, t = gl.createTexture(); gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, t); gl.texStorage3D(gl.TEXTURE_3D, 1, gl.RGBA16F, n[0], n[2], n[1]); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_R, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_3D, p, v); return t; }
  /** Дім змінився. Поки тягнуть повзунок, світло не рахуємо: чекаємо, доки зміни вщухнуть. */
  ask4(h) { if (!this.on) return; if (!this.house) return this.set(h); this.next = h; this.when = performance.now() + 220; this.ready = false; this.fade = 0; this.jobs = []; }
  wake() { if (this.next && performance.now() > this.when) { const h = this.next; this.next = null; this.set(h); } }
  /** Новий дім. На телефоні світло першого дому беремо готовим; не вийшло, рахуємо. */
  set(h) {
    if (!this.on) return; if (this.w.q.post || this.file === false || !FIRST_HOME(h)) { this.pend = false; return this.trace(h); }
    this.house = h; this.ready = false; this.fade = 0; this.jobs = []; this.pend = true; const mine = () => this.house === h && !this.next && this.pend;
    (this.file ||= litFile()).then((d) => { if (mine()) this.pour(h, d); }).catch(() => { this.file = false; if (mine()) { this.pend = false; this.trace(h); } });
  }
  pour(h, d) {
    const gl = this.w.gl; this.drop(); this.jobs = []; for (const k in this.vol) this.vol[k].forEach((t) => gl.deleteTexture(t)); this.key = 'file'; this.n = d.n; this.s = d.s; this.V = { O: d.O }; this.vol = { A: [this.tex(d.n), this.tex(d.n)], B: [this.tex(d.n), this.tex(d.n)] };
    [...this.vol.A, ...this.vol.B].forEach((t, i) => { gl.activeTexture(gl.TEXTURE10 + i); gl.bindTexture(gl.TEXTURE_3D, t); gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, d.n[0], d.n[2], d.n[1], gl.RGBA, gl.HALF_FLOAT, d.vol[i]); });
    h.spaces.forEach((r, i) => { r.L = [d.L[i * 2], d.L[i * 2 + 1]]; }); this.pend = false; this.ready = true;
  }
  /** Меблі прибрали чи повернули: нове світло рахуємо потай, а доки воно не готове, лишається старе. */
  swap(h) { if (!this.on || !this.ready || this.next || this.pend || !this.house) return false; if (this.house === h) return true; if (!this.w.q.post && this.file && !h.bare && FIRST_HOME(h)) { this.house = h; this.file.then((d) => { if (this.house === h && !this.next) this.pour(h, d); }); return true; } this.trace(h, true); return true; }
  drop() { const gl = this.w.gl; if (this.old) for (const k in this.old.vol) this.old.vol[k].forEach((t) => gl.deleteTexture(t)); this.old = null; }
  /** Будуємо сітку дому й ставимо проходи в чергу. */
  trace(h, quiet) {
    const w = this.w; const gl = this.w.gl, V = voxels(h), s = this.w.q.probe, n = V.size.map((v) => Math.max(4, Math.ceil(v / s)));
    if (quiet) { if (this.old) { for (const k in this.vol) this.vol[k].forEach((t) => gl.deleteTexture(t)); } else this.old = { vol: this.vol, n: this.n, s: this.s, V: this.V }; this.vol = {}; this.key = null; } else { this.drop(); this.fade = 0; this.ready = false; } this.house = h; this.V = V; this.n = n; this.s = s;
    gl.activeTexture(gl.TEXTURE15); gl.bindTexture(gl.TEXTURE_3D, this.vox); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage3D(gl.TEXTURE_3D, 0, gl.RGBA8, ...V.D, 0, gl.RGBA, gl.UNSIGNED_BYTE, V.px); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_3D, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R]) gl.texParameteri(gl.TEXTURE_3D, p, gl.CLAMP_TO_EDGE);
    const key = n.join(); if (key !== this.key) { this.key = key; for (const k in this.vol) this.vol[k].forEach((t) => gl.deleteTexture(t)); this.vol = {}; for (const k of ['D', 'T', 'A', 'B']) this.vol[k] = [this.tex(n), this.tex(n)]; }
    if (!quiet) for (const u of [10, 11, 12, 13]) { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_3D, this.t0); }
    // день: небо у вікна, три відбиття; вечір: лампи й сутінки, три відбиття
    this.jobs = []; for (const [day, F] of [[1, 'A'], [0, 'B']]) { this.jobs.push({ p: 'giD', to: 'D', day }); this.jobs.push({ p: 'giB', from: 'D', to: F, day }); this.jobs.push({ p: 'giB', from: F, to: 'T', day }); for (let i = 0; i < w.q.avg; i++) this.jobs.push({ p: 'giB', from: 'T', to: F, day, mix: 1 / (i + 1) }); for (let i = 0; i < 2; i++) { this.jobs.push({ p: 'giS', from: F, to: 'T', day }); this.jobs.push({ p: 'giS', from: 'T', to: F, day }); } } this.y = 0; this.wait = 2;
  }
  data(day) { const gl = this.w.gl, W = this.house.windows, D = this.house.lights.filter((l) => l.day), L = day ? [...W, ...D] : this.house.lights, n = Math.max(1, L.length), d = new Float32Array(n * 8); L.forEach((l, i) => { if (day && i < W.length) { d.set([...l.c, l.a], i * 4); d.set([...l.n, 0], (n + i) * 4); } else { const k = day ? 1.25 : 1; d.set([...l.p, l.d || 0], i * 4); d.set([...l.c.map((v, j) => v * k * (day ? [1, 1.12, 1.5][j] : 1)), 1], (n + i) * 4); } }); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.dat); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, n, 2, 0, gl.RGBA, gl.FLOAT, d); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); return L.length; }
  /** Кілька горизонтальних зрізів сітки за кадр. sky(день): заповнює спільні дані потрібним часом доби. */
  step(slices, sky) {
    if (!this.on || !this.jobs.length) return false; if (this.wait-- > 0) return true; const gl = this.w.gl, w = this.w, n = this.n, V = this.V; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.viewport(0, 0, n[0], n[2]); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.bindVertexArray(w.empty);
    const bind = (u, t) => { gl.activeTexture(gl.TEXTURE0 + u); gl.bindTexture(gl.TEXTURE_3D, t); }; let left = slices;
    while (left > 0 && this.jobs.length) {
      const j = this.jobs[0], P = w.use(j.p), T = this.vol[j.to]; if (this.y === 0 || this.last !== j) { this.last = j; if (j.p === 'giD') j.n = this.data(j.day); const a = Math.random() * 6.28, b = Math.random() * 6.28, c = Math.sqrt(Math.random()), e = Math.sqrt(1 - c * c); j.rot = [e * Math.sin(a), e * Math.cos(a), c * Math.sin(b), c * Math.cos(b)]; }
      sky(j.day); gl.useProgram(P.p); gl.activeTexture(gl.TEXTURE4); gl.bindTexture(gl.TEXTURE_2D, this.dat); bind(15, this.vox); if (j.from) { bind(10, this.vol[j.from][0]); bind(11, this.vol[j.from][1]); bind(12, this.vol.D[0]); bind(13, this.vol.D[1]); } else for (const u of [10, 11, 12, 13]) bind(u, this.t0);
      gl.uniform4f(P.u('uVo'), ...V.O, V.s); gl.uniform3f(P.u('uVd'), ...V.D); gl.uniform4f(P.u('uPo'), ...V.O, this.s); gl.uniform3f(P.u('uPd'), ...n); gl.uniform4f(P.u('uRot'), ...(j.rot || [0, 0, 0, 1])); gl.uniform1f(P.u('uN'), j.n || 0); gl.uniform1f(P.u('uGain'), w.q.gain ?? 2.4); gl.uniform1f(P.u('uDay'), j.day);
      gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]); if (j.mix < 1) { gl.enable(gl.BLEND); gl.blendColor(0, 0, 0, j.mix); gl.blendFunc(gl.CONSTANT_ALPHA, gl.ONE_MINUS_CONSTANT_ALPHA); } else gl.disable(gl.BLEND);
      for (; left > 0 && this.y < n[1]; this.y++, left--) { gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, T[0], 0, this.y); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT1, T[1], 0, this.y); gl.uniform1f(P.u('uY'), this.y); gl.drawArrays(gl.TRIANGLES, 0, 3); }
      if (this.y >= n[1]) { this.y = 0; this.jobs.shift(); }
    }
    gl.disable(gl.BLEND); for (const a of [gl.COLOR_ATTACHMENT0, gl.COLOR_ATTACHMENT1]) gl.framebufferTextureLayer(gl.FRAMEBUFFER, a, null, 0, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    const done = !this.jobs.length, R = done ? this.vol : this.old?.vol; [R?.A[0], R?.A[1], R?.B[0], R?.B[1]].forEach((t, i) => bind(10 + i, t || this.t0)); if (done) this.drop(); bind(15, this.vox); if (done) this.measure(); return true;
  }
  /** Середня яскравість кожної кімнати вдень і ввечері: за нею підлаштовується експозиція, як звикає око.
      Числа складаються в буфер відеокарти й забираються, коли готові, тож сторінка на них не чекає. */
  measure() {
    const gl = this.w.gl, V = this.V, n = this.n; let o = 0; const at = []; gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.drawBuffers([gl.COLOR_ATTACHMENT0, gl.NONE]);
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo ||= gl.createBuffer()); gl.bufferData(gl.PIXEL_PACK_BUFFER, this.house.spaces.length * 2 * 5 * 144, gl.STREAM_READ);
    for (const r of this.house.spaces) for (const k of ['A', 'B']) for (const [fx, fz] of [[.5, .5], [.3, .3], [.7, .3], [.3, .7], [.7, .7]]) { const x = r.a[0] + (r.b[0] - r.a[0]) * fx, z = r.a[2] + (r.b[2] - r.a[2]) * fz, i = Math.min(n[0] - 3, Math.max(0, Math.floor((x - V.O[0]) / this.s) - 1)), j = Math.min(n[2] - 3, Math.max(0, Math.floor((z - V.O[2]) / this.s) - 1)), l = Math.min(n[1] - 1, Math.max(0, Math.floor((r.a[1] + 1.35 - V.O[1]) / this.s))); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, this.vol[k][0], 0, l); gl.readPixels(i, j, 3, 3, gl.RGBA, gl.FLOAT, o); o += 144; }
    gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, null, 0, 0); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (this.ask) gl.deleteSync(this.ask.sync); this.ask = { sync: gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0), h: this.house, size: o / 4 }; gl.flush();
  }
  /** Чи прийшли числа: з цієї миті світло кімнат вважаємо готовим. */
  read() {
    const a = this.ask, gl = this.w.gl; if (!a || gl.getSyncParameter(a.sync, gl.SYNC_STATUS) !== gl.SIGNALED) return; gl.deleteSync(a.sync); this.ask = null; if (a.h !== this.house) return;
    const px = new Float32Array(a.size); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, this.pbo); gl.getBufferSubData(gl.PIXEL_PACK_BUFFER, 0, px); gl.bindBuffer(gl.PIXEL_PACK_BUFFER, null); let o = 0;
    for (const r of this.house.spaces) r.L = [0, 1].map(() => { let s = 0, w = 0; for (let q = 0; q < 45; q++, o += 4) { const m = px[o + 3]; s += (px[o] * .3 + px[o + 1] * .6 + px[o + 2] * .1) * m; w += m; } return w > .5 ? s / w : .1; });
    this.ready = true;
  }
}

/** Відбиття: куб 6 × розмір, знятий із середини кімнати, де зараз глядач. Перемальовується лише коли змінилась кімната чи світло. */
export class RoomEnv {
  constructor(world) {
    this.w = world; const gl = world.gl; this.size = world.half ? world.q.env : 0; this.ok = false; this.face = 6; this.key = '';
    const mk = (n) => { const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); if (n > 1) gl.texStorage2D(gl.TEXTURE_CUBE_MAP, Math.log2(n) + 1, gl.RGBA16F, n, n); else for (let i = 0; i < 6; i++) gl.texImage2D(gl.TEXTURE_CUBE_MAP_POSITIVE_X + i, 0, gl.RGBA8, 1, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4)); for (const [p, v] of [[gl.TEXTURE_MIN_FILTER, n > 1 ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_CUBE_MAP, p, v); return t; };
    this.none = mk(1); if (this.size) { this.cube = [mk(this.size), mk(this.size)]; this.i = 0; this.fb = gl.createFramebuffer(); this.rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, this.rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, this.size, this.size); }
    this.bind(this.none);
  }
  bind(t) { const gl = this.w.gl; gl.activeTexture(gl.TEXTURE9); gl.bindTexture(gl.TEXTURE_CUBE_MAP, t); }
  room(p) { const L = this.w.house.spaces; return L.find((r) => p[0] > r.a[0] - .05 && p[0] < r.b[0] + .05 && p[1] > r.a[1] - .3 && p[1] < r.b[1] + .3 && p[2] > r.a[2] - .05 && p[2] < r.b[2] + .05) || null; }
  reset() { this.key = ''; this.ok = false; this.face = 6; this.cur = null; this.now = null; }
  /** Одна грань за кадр. s: стан сцени. */
  step(s) {
    if (!this.size || !this.w.rich || !this.w.rooms.ready || s.T < .99) return false; const p = s.cam.pos, r = this.room(p) || (this.now && this.face > 5 ? this.now : this.w.house.spaces.reduce((a, b) => ((b.b[0] - b.a[0]) * (b.b[2] - b.a[2]) > (a.b[0] - a.a[0]) * (a.b[2] - a.a[2]) ? b : a))), night = s.night > .5 ? 1 : 0; if (this.face > 5 && Math.abs(s.night - night) > .02) return false;
    const key = this.w.house.spaces.indexOf(r) + '|' + night + '|' + (this.w.props.ready ? 1 : 0) + (this.w.bare > .5 ? 'п' : '') + (this.w.rooms.old ? 'с' : ''); if (this.face > 5) { if (key === this.key) return false; this.key = key; this.face = 0; this.cur = r; }
    if (!this.w.q.post && (this.odd = !this.odd)) return false; // телефону досить однієї грані за два кадри
    const gl = this.w.gl, t = this.cube[1 - this.i], f = this.face, D = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]][f], U = [[0, -1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1], [0, -1, 0], [0, -1, 0]][f], c = this.cur.c;
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fb); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_CUBE_MAP_POSITIVE_X + f, t, 0); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, this.rb); this.w.cubeFace(s, c, D, U, this.size, this.fb);
    if (++this.face > 5) { this.bind(t); gl.generateMipmap(gl.TEXTURE_CUBE_MAP); this.i = 1 - this.i; this.now = this.cur; this.ok = true; } return true;
  }
}
