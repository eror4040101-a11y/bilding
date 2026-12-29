// Пора року й година доби. Сніг тут справжній: пласт із товщиною лежить на даху й терасі, а куди він
// не дістає (під звисом, під балконом), видно з карти висот, знятої згори. Сонце ходить небом за годинником.

import { Y0, ST } from './kit.js';

const mix = (a, b, t) => a + (b - a) * t, clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
const mix3 = (a, b, t) => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)], rad = Math.PI / 180;
const VEC = ['sun', 'zen', 'hor', 'glow', 'amb', 'gnd'], NUM = ['fog', 'exp', 'cloud', 'tight'];
export const blendSky = (a, b, t) => {
  const o = {}; for (const k of VEC) o[k] = mix3(a[k], b[k], t); for (const k of NUM) o[k] = mix(a[k], b[k], t);
  o.el = mix(a.el, b.el, t); o.az = a.az + ((((b.az - a.az) % 360) + 540) % 360 - 180) * t; return o;
};

// ---------------------------------------------------------------- сонце за годинником
// колір неба залежить від висоти сонця, градуси
const LOW = { sun: [2.7, 1.12, .34], zen: [.11, .19, .42], hor: [.88, .58, .38], glow: [1.35, .54, .17], amb: [.29, .32, .44], gnd: [.24, .17, .12], fog: .0080, exp: .90, cloud: .85, tight: 1.4 };
const DUSK = { sun: [.22, .09, .05], zen: [.052, .10, .25], hor: [.58, .37, .29], glow: [1.5, .55, .16], amb: [.15, .18, .28], gnd: [.095, .08, .075], fog: .0088, exp: 1.14, cloud: .75, tight: 2 };
const DEEP = { sun: [.055, .070, .115], zen: [.0050, .016, .050], hor: [.036, .066, .118], glow: [.20, .12, .08], amb: [.036, .064, .130], gnd: [.018, .023, .036], fog: .0088, exp: 1.6, cloud: .4, tight: 3 };
const SOUTH = -15; // куди від тераси дивиться південь
export const RISE = [[6.3, 19.7], [7.7, 16.3]]; // схід і захід: літо, зима

/** Де сонце о цій годині й яке небо. day: чотири настрої зі сценарію, w: 0 літо, 1 зима. */
export function sunAt(day, h, w) {
  const dec = mix(10, -20, w) * rad, noon = mix(13, 12, w), H = (h - noon) * 15 * rad, la = 50 * rad;
  const e = Math.asin(Math.sin(la) * Math.sin(dec) + Math.cos(la) * Math.cos(dec) * Math.cos(H)) / rad, A = Math.atan2(Math.sin(H), Math.cos(H) * Math.sin(la) - Math.tan(dec) * Math.cos(la)) / rad;
  const gold = blendSky({ ...day[2], az: 0, el: 0 }, { ...day[0], az: 0, el: 0 }, h < noon ? .6 : 0), eve = { ...day[3], sun: [.012, .014, .022], glow: [.82, .33, .12] };
  const K = [[-17, DEEP], [-7, eve], [-1, DUSK], [4, LOW], [14, gold], [38, day[1]]].map(([a, d]) => [a, { ...d, az: 0, el: 0 }]);
  let i = 0; while (i < K.length - 2 && e > K[i + 1][0]) i++;
  const o = blendSky(K[i][1], K[i + 1][1], clamp((e - K[i][0]) / (K[i + 1][0] - K[i][0])));
  o.az = SOUTH - A; o.el = e < -4 ? mix(4, 34, smooth(-5, -16, e)) : Math.max(4, e); o.e = e; // уночі замість сонця світить місяць
  return o;
}
/** Наскільки вже потрібне світло в домі. */
export const lampsAt = (e) => 1 - smooth(-4, 6.5, e);

/** Те саме небо взимку: сонце блідіше, повітря біле, сніг підсвічує все знизу. */
export function frost(d, w) {
  if (w < .001) return d; const L = (d.amb[0] * .3 + d.amb[1] * .6 + d.amb[2] * .1) / .55, k = (c) => c.map((v) => v * L), o = { ...d };
  o.sun = d.sun.map((v, i) => v * mix(1, [.96, .97, 1.04][i], w)); o.zen = mix3(d.zen, k([.15, .30, .60]), .6 * w); o.hor = mix3(d.hor, k([.66, .80, 1]), .55 * w);
  const gray = d.amb[0] * .3 + d.amb[1] * .6 + d.amb[2] * .1; o.amb = d.amb.map((v, i) => mix(v, gray * [.90, 1.02, 1.34][i], .62 * w) * (1 + .1 * w)); o.gnd = mix3(d.gnd, o.amb.map((v, i) => v * mix(.72, .50, clamp(L)) + o.sun[i] * .03), .92 * w); o.glow = d.glow.map((v) => v * (1 - .42 * w));
  o.fog = d.fog * mix(1, mix(1.4, .8, clamp(L)), w); o.cloud = d.cloud + .2 * w; o.exp = d.exp * (1 - .26 * w * clamp(L)); return o;
}

// ---------------------------------------------------------------- розбір на шари
/** На скільки метрів від'їжджає шар. Дах угору, стіни назовні; верхні шари рушають першими. */
export const LAYER = { metal: 5.5, memb: 4.4, osb: 3.5, rafter: 2.6, ceil: 1.6, wool: 1.15, skin: 2.4, glass: 3.4 };
export const BURST = `
vec3 burst(vec3 c,float g,int m){
  float e=uEx.x;vec3 o=vec3(0.);if(e<=0.) return o;
  if(g>1.5&&g<2.5){float h=m==6||m==25?${LAYER.metal.toFixed(2)}:m==9?${LAYER.memb.toFixed(2)}:m==20?${LAYER.osb.toFixed(2)}:m==4?${LAYER.rafter.toFixed(2)}:m==2||m==3?0.:${LAYER.ceil.toFixed(2)},k=clamp(e*1.9-(1.-h/5.5)*.9,0.,1.);k=k*k*k*(k*(k*6.-15.)+10.);o.y=h*k;return o;}
  if(g>2.5&&g<3.5&&m!=21&&c.y>.42){
    vec4 r=uRect[0];if(uRect[1].z>0.){vec2 a=abs(c.xz-r.xy)-r.zw,b=abs(c.xz-uRect[1].xy)-uRect[1].zw;if(max(b.x,b.y)<max(a.x,a.y)) r=uRect[1];}
    vec2 d=c.xz-r.xy,q=abs(d)-r.zw,n=q.x>q.y?vec2(sign(d.x),0.):vec2(0.,sign(d.y));bool win=m==11;
    if(win&&c.z>uV2[0].x-.35&&abs(c.x-uRect[0].x)<uRect[0].z-.1) n=vec2(0.,1.);else if(max(q.x,q.y)<-.24&&!win) return o;
    float h=win?${LAYER.glass.toFixed(2)}:m==8?${LAYER.wool.toFixed(2)}:${LAYER.skin.toFixed(2)},k=clamp(e*1.9-(1.-h/3.4)*.9,0.,1.);k=k*k*k*(k*(k*6.-15.)+10.);o.xz=n*h*k;
  }
  return o;
}
`;

// ---------------------------------------------------------------- шейдери
/** Спільне для всіх поверхонь: чи відкрите місце небу і скільки там снігу. */
export const SNOW_GLSL = `
uniform sampler2DShadow uTop;
#define SNOWC vec3(.87,.88,.90)
float openSky(vec3 P){
  vec3 p=vec3((P.xz-uTopo.xy)*uTopo.z+.5,(18.-P.y)*.05);if(p.x<.004||p.y<.004||p.x>.996||p.y>.996) return 1.;
  float a=texture(uNoise,P.xz*1.7).g*6.2832,s=0.,r=.13*uTopo.z;
  for(int i=0;i<4;i++){float t=a+float(i)*2.4;s+=texture(uTop,vec3(p.xy+vec2(cos(t),sin(t))*r*sqrt((float(i)+.5)*.25),p.z-.0032));}
  return s*.25;
}
float cover(vec3 P,vec3 N){
  float w=uWin.x,n=texture(uNoise,P.xz*.23).r*.6+texture(uNoise,P.xz*1.9).g*.4,up=smoothstep(.28,.66,N.y+(n-.5)*.24);
  // намело під стіни
  if(P.y<.7&&abs(N.y)<.3){float m=texture(uNoise,vec2(P.x+P.z,P.y*2.)*.6).r;up=smoothstep(.34,.10,P.y+(m-.5)*.5)*.85;}
  if(up<.01) return 0.;return up*openSky(P)*smoothstep(n*.74,n*.74+.24,w);
}
vec3 snowN(vec3 P,vec3 N,float k){vec4 a=texture(uNoise,P.xz*.55),b=texture(uNoise,P.xz*2.6);return normalize(N+vec3((a.r-.5)*.30+(b.g-.5)*.16,0.,(a.a-.5)*.10+(b.r-.5)*.20)*k);}
// іскри: поодинокі кристали ловлять світло
float glint(vec3 P,vec3 V,float far){vec2 q=P.xz*46.;vec2 id=floor(q);float r=h11(id.x*.371+id.y*1.733);if(r<.982||far>13.) return 0.;return pow(fract(r*917.+dot(V,vec3(9.,6.,11.))),20.)*(1.-far/13.)*smoothstep(.5,.1,length(fract(q)-.5));}
`;

export const SNOW_VS = `
layout(location=0) in vec4 aP; layout(location=1) in vec3 aO; layout(location=2) in vec3 aN; out vec3 vW; out vec3 vN; // aP.w: 1 дах, 0 тераса
void main(){
  float g=smoothstep(.12,1.,uWin.x),vis=step(.12,uWin.x)*(aP.w>.5?step(.695,T_):step(.858,T_));vec3 p=aP.xyz+aO*g;
  if(aP.w>.5){float l=uAnim.y;p.y+=l*l*6.5+burst(p,2.,6).y;vis*=step(l,.9);}
  vW=p;vN=mix(aP.w>.5?vec3(0.,1.,0.):vec3(0.,1.,0.),aN,g);gl_Position=vis<.5?vec4(2.,2.,2.,1.):uVP*vec4(p,1.);
}`;
export const SNOW_FS = `
in vec3 vW; in vec3 vN; out vec4 o;
void main(){
  if(uV2[1].w>.5&&vW.x>1.&&vW.x<uV1[0].x-.3&&abs(vW.z-uV0[1].y)<uV1[1].x+.7&&vW.y>uV1[0].z-.4&&vW.y<uV1[0].z+(uV1[0].x-vW.x)*uV1[0].w) discard;
  vec3 V=normalize(uCam.xyz-vW),G=normalize(vN),N=snowN(vW,G,.8*G.y);vec4 h=vec4(0.,99.,9.,9.);
  vec3 c=lit(gather(vW,N,0.),h,SNOWC*(.95+.08*texture(uNoise,vW.xz*.8).g),vW,N,V,.85,.02,1.,0.);
#if FINE
  c+=(uSunC.rgb*shadow(vW,N,max(dot(N,uSun.xyz),0.))+vec3(1.,.7,.4)*NIGHT*.25)*glint(vW,V,distance(uCam.xyz,vW))*1.6;
#endif
  o=vec4(tone(applyFog(c,vW)),1.);
}`;

export const FLAKE_VS = `
uniform sampler2DShadow uTop; uniform vec4 uF; out vec2 vU; flat out vec4 vC; // uF: розмір пікселя на метрі, сторона куба, розмір пластівця
void main(){
  float i=float(gl_InstanceID),big=h11(i*1.17+.5),R=uF.y,t=uCam.w;vec3 h=vec3(h11(i*.137+1.3),h11(i*.731+7.7),h11(i*.359+3.1));
  vec3 o=uCam.xyz-R*.5+cross(uUp.xyz,uRight.xyz)*R*.34,p=h*R+vec3(.42,-(.62+.55*big),.20)*t;
  p.x+=sin(t*(.5+big)+i)*.32;p.z+=cos(t*(.42+.7*big)+i*1.7)*.28;p=mod(p-o,R)+o;
  vec3 e=min(p-o,o+R-p);float d=distance(p,uCam.xyz),a=smoothstep(0.,1.6,min(e.x,min(e.y,e.z)))*smoothstep(.45,1.5,d)*uWin.y;
  vec3 q=vec3((p.xz-uTopo.xy)*uTopo.z+.5,(18.-p.y)*.05);if(q.x>0.&&q.y>0.&&q.x<1.&&q.y<1.&&q.z>0.) a*=texture(uTop,vec3(q.xy,q.z));
  if(a<.01||p.y<.02){gl_Position=vec4(2.,2.,2.,1.);return;}
  float s=uF.z*(.6+.9*big),m=d*uF.x*.8;a*=min(1.,s/m*s/m+.25);s=max(s,m);
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;vU=k;
  vec3 c=uAmb.rgb*1.15+uGnd.rgb*.4+uSunC.rgb*.16+lampSpill(p)*1.5+uGlow.rgb*.05*NIGHT;
  vC=vec4(c,a*.9);gl_Position=uVP*vec4(p+(uRight.xyz*k.x+uUp.xyz*k.y)*s,1.);
}`;
export const FLAKE_FS = `
in vec2 vU; flat in vec4 vC; out vec4 o;
void main(){float a=smoothstep(1.,.25,length(vU))*vC.a;if(a<.01) discard;o=vec4(tone(vC.rgb)*a,a);}`;

export const SMOKE_VS = `
uniform vec4 uS; out vec2 vU; flat out vec4 vC; // uS: гирло димаря, сила
void main(){
  float i=float(gl_InstanceID),n=18.,t=fract(i/n+uCam.w*.045),r=h11(i*3.7+floor(i/n+uCam.w*.045)*1.9);
  vec3 p=uS.xyz+vec3(.9*t*t+.35*t,3.6*t-.9*t*t,.5*t*t)*1.5+vec3(sin(uCam.w*.5+i*2.1),0.,cos(uCam.w*.4+i))*t*.28;
  vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1)*2.-1.;float s=mix(.16,1.35,sqrt(t)),an=r*6.28+t*1.4,cs=cos(an),sn=sin(an);vU=k;vec2 q=vec2(k.x*cs-k.y*sn,k.x*sn+k.y*cs)*s;
  vC=vec4(uAmb.rgb*.95+uSunC.rgb*.16+uGlow.rgb*.10+vec3(.05,.03,.015)*NIGHT*(1.-t),smoothstep(0.,.08,t)*pow(1.-t,1.6)*.34*uS.w);
  gl_Position=vC.a<.004?vec4(2.,2.,2.,1.):uVP*vec4(p+uRight.xyz*q.x+uUp.xyz*q.y,1.);
}`;
export const SMOKE_FS = `
in vec2 vU; flat in vec4 vC; out vec4 o;
void main(){float n=texture(uNoise,vU*.23+vC.a*3.).r,a=smoothstep(1.,.05,length(vU)+(n-.5)*.7)*vC.a;o=vec4(tone(vC.rgb)*a,a);}`;

/** Вивіска: рівний прямокутник із малюнком. uB: місце й поворот, uC: розмір і частина малюнка. */
export const SIGN_VS = `
uniform vec4 uB,uC; uniform vec4 uL; out vec3 vW; out vec3 vN; out vec2 vU; // uL: x своя висота появи (або -1), y світіння, z зсув уздовж щита
void main(){vec2 k=vec2(gl_VertexID&1,gl_VertexID>>1);float c=cos(uB.w),s=sin(uB.w),x=(k.x-.5)*uC.x+uL.z,g=uL.x<0.?smoothstep(.030,.042,T_)*(1.-smoothstep(uL.y-.012,uL.y,T_)):step(.02,uL.x);
  vN=vec3(s,0.,c);vW=uB.xyz+vec3(x*c,(k.y-.5)*uC.y*g,-x*s)+vN*(.036+uL.w);if(uL.x>=0.) vW.y-=(1.-uL.x)*(1.-uL.x)*2.2;vU=vec2(k.x,mix(uC.w,uC.z,k.y));gl_Position=g<.02?vec4(2.,2.,2.,1.):uVP*vec4(vW,1.);}`;
export const SIGN_FS = `
in vec3 vW; in vec3 vN; in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec4 uL;
void main(){if(vW.y<.02) discard;vec3 a=pow(texture(uTex,vU).rgb,vec3(2.2)),V=normalize(uCam.xyz-vW),N=normalize(vN);if(dot(N,V)<0.) a=vec3(.35);vec4 h=vec4(0.,99.,9.,9.);
  o=vec4(tone(applyFog(lit(gather(vW,N,0.),h,a*.92,vW,N,V,.55,.04,1.,.12)+a*max(uL.y,0.)*step(0.,uL.x)*NIGHT,vW)),1.);}`;

// ---------------------------------------------------------------- пласт снігу
/** Сітка снігу для дому: x, y, z, до чого належить, зсув на повну товщину, нормаль. */
export function snowMesh(h) {
  const v = [], idx = [], fr = (x) => x - Math.floor(x), hash = (i, j) => fr(Math.sin(i * 127.1 + j * 311.7) * 43758.5453);
  const noise = (x, z) => { const i = Math.floor(x), j = Math.floor(z), a = x - i, b = z - j, s = a * a * (3 - 2 * a), t = b * b * (3 - 2 * b); return mix(mix(hash(i, j), hash(i + 1, j), s), mix(hash(i, j + 1), hash(i + 1, j + 1), s), t); };
  const lumps = (x, z) => (noise(x * .7 + 5, z * .55 + 3) - .5) * 1.3 + (noise(x * 2.1, z * 1.9) - .5) * .6;
  // рядок вузлів: на краях дуга, щоб пласт закруглювався й трохи звисав
  const nodes = (a, b, step, r, ea = true, eb = true) => {
    const arc = [0, .25, .5, .75, 1].map((k) => { const f = k * 1.9; return { out: r * Math.sin(Math.min(f, 1.5708)) + (f > 1.5708 ? -r * .12 * (f - 1.57) / .33 : 0), drop: r * (1 - Math.cos(f)) }; }), o = [], n = Math.max(2, Math.ceil((b - a - 2 * r) / step));
    if (ea) for (let i = 4; i > 0; i--) o.push([a + r - arc[i].out, arc[i].drop]); else o.push([a, 0]);
    for (let i = ea ? 0 : 1; i <= (eb ? n : n - 1); i++) o.push([a + (ea ? r : 0) + (b - a - (ea ? r : 0) - (eb ? r : 0)) * i / n, 0]);
    if (eb) for (let i = 1; i < 5; i++) o.push([b - r + arc[i].out, arc[i].drop]); else o.push([b, 0]); return o;
  };
  /** base(x, z): поверхня; top(x, z): верх снігу; put: у світ. */
  const sheet = (X, Z, base, top, put, kind, keep) => {
    const nx = X.length, nz = Z.length, P = [], B = [], o0 = v.length / 10;
    for (const [z, dz] of Z) for (const [x, dx] of X) { const y0 = base(x, z), y1 = top(x, z); P.push([x, Math.max(y1 - dx - dz, y0 - .1), z]); B.push([x, y0, z]); }
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) {
      const at = (a, b) => P[clamp(b, 0, nz - 1) * nx + clamp(a, 0, nx - 1)], q = at(i, j), l = at(i - 1, j), r = at(i + 1, j), d = at(i, j - 1), u = at(i, j + 1), e = [r[0] - l[0], r[1] - l[1], r[2] - l[2]], f = [u[0] - d[0], u[1] - d[1], u[2] - d[2]];
      const n = [f[1] * e[2] - f[2] * e[1], f[2] * e[0] - f[0] * e[2], f[0] * e[1] - f[1] * e[0]], m = Math.hypot(...n) || 1, b = B[j * nx + i], w = put(b, 1), O = put([q[0] - b[0], q[1] - b[1], q[2] - b[2]], 0), N = put(n.map((t) => t / m), 0);
      v.push(...w, kind, ...O, ...N);
      if (i < nx - 1 && j < nz - 1) { const a = j * nx + i, T = [a, a + 1, a + nx, a + nx + 1]; if (keep && !T.some((t) => keep(put(P[t], 1)))) continue; idx.push(o0 + T[0], o0 + T[2], o0 + T[1], o0 + T[1], o0 + T[2], o0 + T[3]); }
    }
  };
  h.vols.forEach((q, i) => {
    const half = q.S / 2, ca = Math.cos(Math.atan(q.tan)), c = Math.cos(q.yaw), s = Math.sin(q.yaw), xe = half + .42, glazed = i === 0, z0 = -q.L / 2 - (i ? Math.max(0, half - .6) : .3), z1 = q.L / 2 + (glazed ? .16 : .3);
    const face = (x) => q.Yt + (half - Math.abs(x)) * q.tan + .285 / ca, put = (p, w) => [(w ? q.x : 0) + p[0] * c + p[2] * s, p[1], (w ? q.z : 0) - p[0] * s + p[2] * c];
    const top = (x, z) => q.Yt + half * q.tan - q.tan * (Math.sqrt(x * x + .05) - .02) + .285 / ca + .235 + .05 * lumps(x + i * 9, z) + .07 * smooth(half * .35, half, Math.abs(x));
    // сніг крила, що заходить під головний дах, не потрібен
    const M = h.vols[0], main = i ? (p) => Math.abs(p[0]) > M.S / 2 + .35 || p[1] > M.Yt + (M.S / 2 - Math.abs(p[0])) * M.tan + .1 : null;
    sheet(nodes(-xe, xe, .42, .19), nodes(z0, z1, .55, .17, !i), face, top, put, 1, main);
  });
  // тераса: під дахом сухо, до сходів прокидано стежку
  const z2 = h.L / 2 + 2.7, w = (h.S - .02) / 2, path = (x, z) => smooth(.62, .92, Math.abs(x - .45 - .05 * Math.sin(z * 2.3)));
  sheet(nodes(-w - .03, w + .03, .16, .09), nodes(h.L / 2 + .12, z2 + .04, .17, .09, false), () => Y0 + .031, (x, z) => { const k = path(x, z), e = smooth(0, .8, z - h.L / 2 - .12); return Y0 + .031 + mix(-.09, (.15 + .05 * lumps(x * 1.6, z * 1.6) + .07 * Math.exp(-(((Math.abs(x - .45) - 1.05) / .22) ** 2))) * e + (e - 1) * .06, k); }, (p) => p, 0);
  return { v: new Float32Array(v), i: new Uint16Array(idx) };
}
/** Час, коли на терасі вже є на що лягти снігу. */
export const DECK_AT = ST.warm[1];
