// Матеріали для меблів і оздоблення. Кожна мікротекстура (деревина, полотно, мармур, шкіра…)
// рахується відеокартою один раз під час запуску: жодного файлу-картинки, а зблизька все чітко.

/** Шари масиву мікротекстур. */
export const LAYERS = ['plain', 'oak', 'weave', 'boucle', 'knit', 'leather', 'marble', 'cement', 'brush', 'pile', 'speck', 'cane', 'crease', 'leaf', 'wicker', 'cord', 'terry', 'bark', 'plaster', 'pages', 'zellige', 'soil', 'twill', 'tile'];
const L = Object.fromEntries(LAYERS.map((n, i) => [n, i]));

// назва: [світлий колір, темний колір, шар, плитка в метрах (упоперек, уздовж), шорсткість, рельєф, додаткове]
// додаткове: metal, f0, sheen (ворс), cav (темні заглибини), trans (просвічує), emit (світить увечері), l2/s2/k2 (другий, ширший рельєф), two (двобічний), cut (з отворами)
const T = {
  oak: ['#cfae84', '#98714c', 'oak', [.36, 1.44], .46, 1, { cav: .25 }],
  walnut: ['#7d5a3f', '#452f20', 'oak', [.36, 1.44], .42, 1, { cav: .3 }],
  ash: ['#dcc7a6', '#b3946c', 'oak', [.36, 1.44], .5, 1, { cav: .2 }],
  smoked: ['#3a302a', '#1c1714', 'oak', [.36, 1.44], .5, 1, { cav: .2 }],
  linen: ['#b7ab9b', '#8d8171', 'weave', [.115, .115], .95, 1, { sheen: .35, cav: .5, l2: 'crease', s2: 1.1, k2: .35 }],
  linenD: ['#6f6a64', '#4a4641', 'weave', [.115, .115], .95, 1, { sheen: .4, cav: .5, l2: 'crease', s2: 1.1, k2: .35 }],
  boucle: ['#e6dfd3', '#bdb3a2', 'boucle', [.14, .14], 1, 1, { sheen: .45, cav: .6 }],
  velvet: ['#5d6b4a', '#36422b', 'twill', [.05, .05], .8, .5, { sheen: .55, l2: 'crease', s2: .9, k2: .5 }],
  wool: ['#ece2cf', '#b7a78b', 'knit', [.16, .16], 1, 1, { sheen: .5, cav: .6 }],
  cotton: ['#f0ece5', '#d9d3c8', 'twill', [.05, .05], .92, .4, { sheen: .25, l2: 'crease', s2: .85, k2: .8 }],
  duvet: ['#c9c4ba', '#a9a397', 'weave', [.06, .06], .95, .7, { sheen: .3, cav: .35, l2: 'crease', s2: .75, k2: .9 }],
  towel: ['#ece7dd', '#cfc8ba', 'terry', [.06, .06], 1, 1, { sheen: .5, cav: .5 }],
  leather: ['#9a6238', '#6d4022', 'leather', [.13, .13], .48, 1, { cav: .4, f0: .045 }],
  leatherK: ['#2b2927', '#171615', 'leather', [.13, .13], .5, 1, { cav: .3 }],
  marble: ['#ebe8e2', '#8f8b85', 'marble', [1.5, 1.5], .16, .1, { f0: .05 }],
  stoneK: ['#4a4845', '#2b2a29', 'marble', [1.3, 1.3], .3, .3, { f0: .045 }],
  slate: ['#6b6762', '#4b4844', 'cement', [1, 1], .62, .8, {}],
  cement: ['#b9b3aa', '#99938a', 'cement', [1.1, 1.1], .7, .7, {}],
  zellige: ['#e9e6de', '#c9c6bc', 'zellige', [.4, .4], .12, 1, { cav: .5, f0: .05 }],
  zelligeG: ['#7f9187', '#53665b', 'zellige', [.4, .4], .12, 1, { cav: .5, f0: .05 }],
  tileF: ['#b4aea3', '#847e74', 'tile', [1.2, 1.2], .30, 1, { cav: .3, f0: .045 }],
  flame: ['#ffffff', '#ffffff', 'plain', [1, 1], 1, 0, {}],
  lacquer: ['#33363a', '#2b2e31', 'plain', [.12, .12], .42, .25, {}],
  lacquerW: ['#eeece7', '#e6e3dd', 'plain', [.12, .12], .4, .25, {}],
  black: ['#1b1c1e', '#151617', 'plain', [.08, .08], .46, .6, { f0: .05 }],
  steel: ['#b9bbbd', '#9c9ea1', 'brush', [.18, .18], .3, .5, { metal: 1 }],
  chrome: ['#dfe2e5', '#d6d9dc', 'plain', [.2, .2], .06, 0, { metal: 1 }],
  brass: ['#c9a262', '#a9824a', 'brush', [.18, .18], .28, .35, { metal: 1 }],
  iron: ['#25262a', '#1a1b1d', 'cement', [.3, .3], .55, .6, { f0: .06 }],
  porcelain: ['#f4f3ef', '#eeede8', 'plain', [.3, .3], .07, 0, { f0: .05 }],
  clay: ['#cdbfa9', '#a5937a', 'speck', [.16, .16], .6, .7, {}],
  clayW: ['#e8e2d6', '#b9ae9c', 'speck', [.16, .16], .45, .5, {}],
  clayK: ['#3b3835', '#24211f', 'speck', [.16, .16], .5, .7, {}],
  terra: ['#b8694a', '#8e4b32', 'cement', [.35, .35], .85, .7, {}],
  glassK: ['#0b0c0e', '#08090a', 'plain', [.2, .2], .05, 0, { f0: .055 }],
  amber: ['#7a3d12', '#4d240a', 'plain', [.2, .2], .06, 0, { f0: .055 }],
  bottle: ['#2f4a26', '#1b2f17', 'plain', [.2, .2], .06, 0, { f0: .055 }],
  mirror: ['#e9edf0', '#e9edf0', 'plain', [.2, .2], .02, 0, { metal: 1 }],
  shade: ['#efe6d6', '#ddd0b9', 'weave', [.05, .05], .95, .7, { trans: .55, emit: .85, two: 1 }],
  opal: ['#f6f1e7', '#f1eadb', 'plain', [.2, .2], .3, 0, { trans: .5, emit: 1.8 }],
  glow: ['#fff3df', '#fff3df', 'plain', [.2, .2], .5, 0, { emit: 2.6 }],
  paper: ['#efe9dc', '#ddd5c4', 'pages', [.03, .03], .95, .7, { cav: .4 }],
  art: ['#ffffff', '#ffffff', 'art', [1, 1], .7, 0, {}],
  artG: ['#ffffff', '#ffffff', 'art', [1, 1], .12, 0, { f0: .05 }],
  cover: ['#ffffff', '#ffffff', 'art', [1, 1], .55, 0, {}],
  screen: ['#ffffff', '#ffffff', 'art', [1, 1], .1, 0, { f0: .05, lit: .85 }],
  leaf: ['#86a553', '#44682c', 'leaf', [1, 1], .36, 1, { trans: .6, two: 1, cav: .25, f0: .05 }],
  leafO: ['#93a07a', '#5d6e4b', 'leaf', [1, 1], .6, .6, { trans: .45, two: 1 }],
  leafS: ['#8fa06a', '#2f4a2c', 'leaf', [1, 1], .42, .4, { trans: .2, two: 1 }],
  stem: ['#7c6244', '#4f3c28', 'bark', [.08, .16], .9, 1, { cav: .5 }],
  soil: ['#4a382a', '#231a13', 'soil', [.12, .12], 1, 1, { cav: .7 }],
  bark: ['#7a614a', '#3b2c20', 'bark', [.14, .3], .95, 1.4, { cav: .7 }],
  split: ['#d9b181', '#a97644', 'oak', [.2, .9], .8, 1.6, { cav: .5 }],
  rug: ['#e4dccd', '#bfb3a0', 'pile', [.12, .12], 1, 1, { sheen: .5, cav: .6 }],
  rugG: ['#8c8a80', '#5f5e57', 'pile', [.12, .12], 1, 1, { sheen: .5, cav: .6 }],
  rope: ['#d8c39a', '#a88d5f', 'cord', [.06, .06], .9, 1, { cav: .6 }],
  cane: ['#d9bd8d', '#a98350', 'cane', [.05, .05], .7, 1, { cut: 1, two: 1 }],
  wicker: ['#b98f5e', '#7a5633', 'wicker', [.11, .11], .75, 1.2, { cav: .7 }],
  plastic: ['#e9e7e2', '#e2e0da', 'plain', [.1, .1], .35, .3, {}],
  plasticK: ['#1f2022', '#191a1b', 'plain', [.05, .05], .5, .6, {}],
  rubber: ['#17181a', '#111213', 'plain', [.05, .05], .8, .5, {}],
  mesh: ['#26282b', '#101112', 'weave', [.03, .03], .8, 1, { cav: .7, two: 1 }],
  curtain: ['#e6dfd2', '#cfc6b5', 'weave', [.06, .06], .97, .8, { trans: .75, sheen: .2, two: 1, cav: .25 }],
  wax: ['#f0e8d6', '#e6dcc6', 'plain', [.1, .1], .45, .2, { trans: .35 }],
  fruit: ['#ffffff', '#d8d0c0', 'leather', [.05, .05], .42, .35, {}],
  bread: ['#c48b4e', '#8a5526', 'cement', [.1, .1], .85, 1, {}],
  plush: ['#b48a5e', '#8a6540', 'boucle', [.07, .07], 1, 1, { sheen: .7, cav: .6 }],
  ember: ['#ff8a3c', '#5a1a08', 'bark', [.12, .2], .9, 1, { glowA: 1 }],
  canvas: ['#e9e2d2', '#d6ccb6', 'weave', [.05, .05], .97, .8, { trans: .5, two: 1, cav: .3, l2: 'crease', s2: .8, k2: .6 }],
  plaster: ['#eeebe5', '#e4e0d8', 'plaster', [.55, .55], .92, .8, {}],
};
export const SURF = Object.fromEntries(Object.keys(T).map((n, i) => [n, i]));
export const NMAT = 96, MSTRIDE = 5;
/** Матеріали, крізь які може бути видно (плетиво, вирізане листя): їх малюємо окремо від суцільних. */
export const HOLES = new Set(Object.values(T).flatMap(([, , layer, , , , x], i) => (layer === 'art' || x.cut ? [i] : [])));

const lin = (h) => [1, 3, 5].map((i) => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2);
/** Середній колір поверхні: потрібен, щоб світло правильно відбивалося від меблів на стіни. */
export const albedo = (n) => { const a = lin(T[n][0]), b = lin(T[n][1]); return a.map((v, i) => v * .6 + b[i] * .4); };
/** Таблиця для шейдера: п'ять vec4 на матеріал. */
export function matTable() {
  const o = new Float32Array(NMAT * MSTRIDE * 4);
  Object.values(T).forEach(([a, b, layer, tile, rough, k, x], i) => {
    const flags = (x.two ? 1 : 0) + (x.cut ? 2 : 0) + (x.glowA ? 4 : 0) + (x.lit ? 8 : 0);
    o.set([...lin(a), layer === 'art' ? -1 : L[layer], ...lin(b), 1 / tile[0],
      rough, x.metal || 0, x.f0 ?? .04, k, x.sheen || 0, x.cav || 0, x.trans || 0, x.emit || x.lit || 0,
      x.l2 ? L[x.l2] : -1, 1 / (x.s2 || 1), x.k2 || 0, 1 / tile[1] + flags * 1000], i * MSTRIDE * 4);
  });
  return o;
}

// ---------------------------------------------------------------- малюнок мікротекстур
// pat() повертає висоту (у частках плитки), заглибину (1 зверху, 0 у щілині) і тон (0 світлий, 1 темний)

const PAT_HEAD = `#version 300 es
precision highp float; precision highp int;
in vec2 vU; out vec4 o;
float h1(ivec2 p){uvec2 q=uvec2(p)*uvec2(1597334673u,3812015801u);uint n=(q.x^q.y)*1597334673u;n^=n>>15;n*=2246822519u;n^=n>>13;return float(n)*(1./4294967295.);}
vec2 h2(ivec2 p){return vec2(h1(p),h1(p+ivec2(57,131)));}
ivec2 wr(ivec2 i,ivec2 p){return ((i%p)+p)%p;}
float vn(vec2 p,ivec2 per){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i);f=f*f*f*(f*(f*6.-15.)+10.);ivec2 a=wr(i,per),b=wr(i+1,per);
  return mix(mix(h1(a),h1(ivec2(b.x,a.y)),f.x),mix(h1(ivec2(a.x,b.y)),h1(b),f.x),f.y);}
float gn(vec2 p,ivec2 per){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i),w=f*f*f*(f*(f*6.-15.)+10.);float v[4];
  for(int k=0;k<4;k++){ivec2 e=ivec2(k&1,k>>1);float a=h1(wr(i+e,per))*6.2831853;v[k]=dot(vec2(cos(a),sin(a)),f-vec2(e));}
  return .5+.7*mix(mix(v[0],v[1],w.x),mix(v[2],v[3],w.x),w.y);}
float fbm(vec2 p,ivec2 per,int n){float s=0.,a=.5,t=0.;for(int i=0;i<n;i++){s+=a*gn(p,per);t+=a;p*=2.;per*=2;a*=.5;}return s/t;}
// найближчі центри: F1, F2, випадкове число комірки, кут
vec4 vor(vec2 p,ivec2 per){ivec2 i=ivec2(floor(p));vec2 f=p-vec2(i);vec4 r=vec4(9.,9.,0.,0.);
  for(int y=-1;y<=1;y++)for(int x=-1;x<=1;x++){ivec2 g=ivec2(x,y),c=wr(i+g,per);vec2 q=vec2(g)+.12+.76*h2(c)-f;float d=dot(q,q);if(d<r.x){r.y=r.x;r.x=d;r.z=h1(c+77);r.w=atan(q.y,q.x);}else if(d<r.y)r.y=d;}
  r.xy=sqrt(r.xy);return r;}
float sq(float x){return x*x;}
float sat(float x){return clamp(x,0.,1.);}
`;
const PAT = {
  oak: `vec3 oak(vec2 u){ // упоперек 0,36 м, уздовж 1,44 м
  float x=u.x+.07*(fbm(vec2(u.x*2.,u.y*3.),ivec2(2,3),3)-.5)+.012*(fbm(vec2(u.x*9.,u.y*7.),ivec2(9,7),3)-.5);
  float c=.30+.24*sin(6.28318*(u.y+.13*sin(6.28318*u.y+1.3)))+.13*(vn(vec2(u.y*5.,3.),ivec2(5,9))-.5);
  float s=sin(3.14159*x),R=sqrt(s*s*1.9+c*c),ph=R*19.+.35*(fbm(vec2(u.x*26.,u.y*3.),ivec2(26,3),2)-.5),f=fract(ph),id=h1(ivec2(int(floor(ph)),5));
  float early=smoothstep(0.,.05,f)*(1.-smoothstep(.12+.16*id,.5+.2*id,f));
  // волокна й пори: тонкі темні риски вздовж
  float fib=fbm(vec2(u.x*150.,u.y*5.),ivec2(150,5),3),fin=vn(vec2(u.x*420.,u.y*16.),ivec2(420,16));
  float po=0.;
  for(int k=0;k<2;k++){vec2 q=vec2(u.x*(k==0?460.:300.),u.y*(k==0?170.:110.));ivec2 n=k==0?ivec2(460,170):ivec2(300,110);int cx=int(floor(q.x));q.y+=h1(ivec2(cx%n.x,k+11))*float(n.y);
    ivec2 i=ivec2(cx,int(floor(q.y)));vec2 g=fract(q)-.5;float r=h1(wr(i,n)+k*31);
    po=max(po,step(1.-(.05+.50*early),r)*smoothstep(.46,.12,abs(g.x))*smoothstep(.5,.30,abs(g.y))*(.55+.45*fract(r*37.)));}
  float ray=smoothstep(.80,.93,vn(vec2(u.x*46.,u.y*60.),ivec2(46,60)))*.35*(1.-early);
  float tone=.26*early+.46*(fib-.32)+.14*(fin-.5)+.42*po-.22*ray+.30*(fbm(u*vec2(3.,2.),ivec2(3,2),3)-.35)+.13;
  return vec3(-.00055*po-.00012*early+.00010*fib,1.-.85*po-.15*early,sat(.10+tone*.86));
}`,
  weave: `vec3 weave(vec2 u,int N,float rib){ // полотно: нитки по черзі одна над одною
  float n=float(N);vec2 p=u*n+.16*vec2(vn(vec2(u.x*n,u.y*22.),ivec2(N,22))-.5,vn(vec2(u.x*22.,u.y*n),ivec2(22,N))-.5)*2.;
  ivec2 i=ivec2(floor(p)),w=wr(i,ivec2(N));vec2 f=fract(p)-.5;float a=h1(ivec2(w.x,3)),b=h1(ivec2(w.y,911)),wa=.40+.10*a,wb=.40+.10*b,od=((i.x+i.y)&1)==1?1.:-1.;
  float ha=sqrt(max(0.,1.-sq(f.x/wa))),hb=sqrt(max(0.,1.-sq(f.y/wb))),za=ha*.62+cos(3.14159*f.y)*od*.5,zb=hb*.62-cos(3.14159*f.x)*od*.5;
  if(ha<=0.) za=-.5; if(hb<=0.) zb=-.5;
  bool top=za>zb;float z=max(za,zb),tw=top?sin((f.y*2.2+f.x*3.)*6.28):sin((f.x*2.2+f.y*3.)*6.28);
  float t=top?a:b,sl=top?vn(vec2(float(w.x)*7.+.5,u.y*9.),ivec2(N*7,9)):vn(vec2(u.x*9.,float(w.y)*7.+.5),ivec2(9,N*7));
  return vec3((z+.10*tw)*.42/n,sat(z*.8+.35),sat(.5+(t-.5)*.75*rib+(sl-.5)*.7*rib-.10*tw));
}`,
  twill: `vec3 twill(vec2 u,int N){float n=float(N);vec2 p=u*n;ivec2 i=ivec2(floor(p));vec2 f=fract(p)-.5;float d=fract((float(i.x)+float(i.y)*1.)/4.),h=sqrt(max(0.,1.-sq(f.x/.48)))*(.6+.4*cos(6.28*(d+f.y*.25)));
  return vec3(h*.35/n,h,sat(.5+.5*(h1(wr(ivec2(i.x,7),ivec2(N,99)))-.5)));}`,
  boucle: `vec3 boucle(vec2 u){ // букле: кучеряві петлі пряжі, лінії рівня шуму
  float h=0.,t=.5;for(int k=0;k<4;k++){int N=k==0?13:k==1?19:k==2?25:31;float n=float(N);vec2 q=u*n+.55*vec2(gn(u*n*2.+3.,ivec2(N*2)),gn(u*n*2.+17.,ivec2(N*2)));float g=gn(q+float(k)*5.,ivec2(N)),e=gn(q+vec2(9.,4.),ivec2(N)),d=min(abs(g-.5),abs(e-.42))/.085;
    float z=sqrt(max(0.,1.-d*d))*(.62+.55*vn(u*n*.7+float(k)*3.,ivec2(N)))+.05*sin((g*30.+e*24.)*3.);if(z>h){h=z;t=fract(float(k)*.37+e);}}
  float fz=vn(u*230.,ivec2(230));return vec3((h+.12*fz)*.020,sat(.15+h),sat(.80-.62*h+.30*(t-.5)+.22*(fz-.5)));
}`,
  knit: `vec3 knit(vec2 u){ // лицьова гладь: рядки галочок
  float nx=12.,ny=15.,z=0.,t=.5;
  for(int dy=-1;dy<=1;dy++){vec2 p=vec2(u.x*nx,u.y*ny);ivec2 i=ivec2(int(floor(p.x)),int(floor(p.y))+dy);vec2 f=vec2(fract(p.x)-.5,p.y-float(i.y)-.5);
    for(int s=-1;s<=1;s+=2){float sx=float(s),cx=sx*(.13+.20*clamp(f.y+.55,0.,1.2)),d=(f.x-cx)/.245,yy=clamp(abs(f.y)-.42,0.,9.)/.32,r2=d*d+yy*yy;float h=sqrt(max(0.,1.-r2));float tw=sin((f.y*3.4+sx*f.x*4.)*6.28);h*=1.+.10*tw;h-=.18*max(0.,-f.y);if(h>z){z=h;t=h1(wr(i,ivec2(12,15))+s)+.18*tw;}}}
  float fz=vn(u*220.,ivec2(220));return vec3((z+.10*fz)*.034,sat(z),sat(.72-.55*z+.30*(t-.5)+.18*(fz-.5)));
}`,
  leather: `vec3 leather(vec2 u){vec2 q=u+.012*vec2(gn(u*9.,ivec2(9)),gn(u*9.+4.,ivec2(9)));vec4 a=vor(q*54.,ivec2(54)),b=vor(q*113.,ivec2(113));float e=smoothstep(.0,.30,a.y-a.x),g=smoothstep(0.,.30,b.y-b.x),c=fbm(u*4.,ivec2(4),4);
  return vec3((e*.8+g*.28*e)*.0020,.25+.75*e*(.7+.3*g),sat(.55-.25*e+.7*(c-.5)+.15*(a.z-.5)));}`,
  marble: `vec3 marble(vec2 u){
  vec2 w=vec2(fbm(u*3.,ivec2(3),5),fbm(u*3.+7.3,ivec2(3),5))-.5,q=u+.28*w;
  float m=smoothstep(.40,.66,fbm(u*2.+3.,ivec2(2),4)),c=fbm(q*4.,ivec2(4),6);
  float v1=pow(1.-abs(2.*fbm(q*2.+1.7,ivec2(2),6)-1.),26.),v2=pow(1.-abs(2.*fbm(q*4.+5.1,ivec2(4),6)-1.),40.),v3=pow(1.-abs(2.*fbm((q+.1*w)*9.,ivec2(9),5)-1.),30.);
  float t=.16*c*m+1.15*v1*(.2+.8*m)+.60*v2*(.15+.85*m)+.20*v3*m+.10*smoothstep(.45,.75,m);
  return vec3(0.,1.,sat(t));
}`,
  cement: `vec3 cement(vec2 u){float a=fbm(u*3.,ivec2(3),6),b=fbm(u*vec2(7.,11.)+a*1.5,ivec2(7,11),5),g=vn(u*330.,ivec2(330)),p=smoothstep(.10,.03,vor(u*38.,ivec2(38)).x)*step(.72,vor(u*38.,ivec2(38)).z);
  return vec3(.0016*b+.00035*g-.0022*p,1.-.7*p,sat(.5+1.1*(a-.5)+.55*(b-.5)+.12*(g-.5)+.4*p));}`,
  brush: `vec3 brush(vec2 u){float a=vn(vec2(u.x*512.,u.y*3.),ivec2(512,3)),b=vn(vec2(u.x*190.,u.y*2.),ivec2(190,2)),c=vn(vec2(u.x*61.,u.y*1.),ivec2(61,1));float s=a*.5+b*.3+c*.2;return vec3(s*.0009,1.,sat(.5+1.4*(s-.5)));}`,
  pile: `vec3 pile(vec2 u){ // ворс килима: ряди пучків, кожен трохи нахилений
  float h=0.,t=.5;for(int k=0;k<2;k++){int N=k==0?34:46;vec4 v=vor(u*float(N),ivec2(N));float z=(1.-smoothstep(.0,.72,v.x))*(.7+.5*v.z);if(z>h){h=z;t=v.z;}}
  float f=vn(u*260.,ivec2(260)),f2=vn(u*vec2(120.,150.),ivec2(120,150));return vec3((h*.8+f*.22+f2*.2)*.017,sat(h*.8+.2*f),sat(.62-.42*h+.5*(t-.5)+.3*(f-.5)));}`,
  speck: `vec3 speck(vec2 u){float t=.18+.35*(fbm(u*5.,ivec2(5),4)-.4);for(int k=0;k<3;k++){int N=k==0?26:k==1?48:90;vec4 v=vor(u*float(N)+3.,ivec2(N));float r=.05+.17*v.z*v.z;t=max(t,step(.55,fract(v.z*7.3))*smoothstep(r,r*.55,v.x)*(.55+.45*fract(v.z*13.)));}
  float w=fbm(u*vec2(2.,26.),ivec2(2,26),3);return vec3(.003*w,1.,sat(t));}`,
  cane: `vec3 cane(vec2 u){ // віденське плетиво: у тоні лежить маска отворів
  vec2 p=u*4.,f=fract(p);float z=0.,m=0.;ivec2 c=ivec2(floor(p));
  for(int k=0;k<2;k++){float s=k==0?.085:-.085;float d=min(abs(f.x-s),abs(f.x-1.-s));float a=smoothstep(.075,.055,d);float o=sin(6.28318*(p.y*.5+float(k)*.5));float h=a*(.62+.3*sqrt(max(0.,1.-sq(d/.08)))+.18*o);z=max(z,h);m=max(m,a);
    d=min(abs(f.y-s),abs(f.y-1.-s));a=smoothstep(.075,.055,d);o=-sin(6.28318*(p.x*.5+float(k)*.5));h=a*(.62+.3*sqrt(max(0.,1.-sq(d/.08)))+.18*o);z=max(z,h);m=max(m,a);}
  for(int k=0;k<2;k++){float q=k==0?p.x+p.y:p.x-p.y;float d=abs(fract(q)-.5)*.7071,a=smoothstep(.066,.048,d);z=max(z,a*(.5+.42*sqrt(max(0.,1.-sq(d/.07)))));m=max(m,a);}
  return vec3(z*.05,sat(z),m);
}`,
  crease: `vec3 crease(vec2 u){ // м'які складки тканини
  vec2 w=vec2(fbm(u*3.,ivec2(3),3),fbm(u*3.+9.,ivec2(3),3))-.5;float a=1.-abs(2.*fbm(u*3.+w*1.6,ivec2(3),3)-1.),b=1.-abs(2.*fbm(u*vec2(7.,6.)+w*2.4+4.,ivec2(7,6),3)-1.),c=fbm(u*14.+w,ivec2(14),3);
  float h=.62*smoothstep(.55,1.,a)+.30*smoothstep(.5,1.,b)+.10*c;return vec3(h*.017,.7+.3*h,sat(.5+.4*(fbm(u*4.+2.,ivec2(4),4)-.5)));}`,
  leaf: `vec3 leaf(vec2 u){ // u.x упоперек, u.y уздовж середньої жилки
  float x=abs(u.x-.5)*2.,mid=smoothstep(.050,.0,x),q=u.y*11.-x*2.6-.5*x*x,d=abs(fract(q)-.5),sv=smoothstep(.40,.5,d)*(1.-x*.55);vec4 v=vor(u*vec2(46.,60.),ivec2(46,60));float net=1.-smoothstep(0.,.14,v.y-v.x);
  float h=-.9*mid-.45*sv-.10*net;return vec3(h*.010+.004*sin(q*6.28),1.-.4*mid-.2*sv,sat(.78-.55*mid-.34*sv-.14*net+.35*(fbm(u*5.,ivec2(5),4)-.5)));}`,
  wicker: `vec3 wicker(vec2 u){float ny=16.,nx=6.;vec2 p=vec2(u.x*nx,u.y*ny);ivec2 i=ivec2(floor(p));vec2 f=fract(p)-.5;float od=((i.x+i.y)&1)==1?1.:-1.,b=sqrt(max(0.,1.-sq(f.y/.49))),z=b*.5+.5*cos(3.14159*f.x)*od,s=sqrt(max(0.,1.-sq(f.x/.20)))*.62-.30;
  z=max(z,s);float r=h1(ivec2(wr(i,ivec2(6,16)).y,3)),g=vn(vec2(u.x*26.,u.y*300.),ivec2(26,300));return vec3((z+.10*g)*.026,sat(z*.7+.35),sat(.55-.3*z+.5*(r-.5)+.5*(g-.5)));}`,
  cord: `vec3 cord(vec2 u){float n=13.;float y=u.y*n;int i=int(floor(y));float f=fract(y)-.5,h=sqrt(max(0.,1.-sq(f/.5))),tw=sin((u.x*17.+f*.9)*6.28318+float(i%13)*1.7);float g=vn(vec2(u.x*60.,u.y*200.),ivec2(60,200));return vec3((h+.14*tw*h)*.032,sat(h),sat(.62-.4*h-.16*tw+.4*(h1(ivec2(i%13,4))-.5)+.25*(g-.5)));}`,
  terry: `vec3 terry(vec2 u){float h=0.,t=.5;for(int k=0;k<2;k++){int N=k==0?26:35;vec4 v=vor(u*float(N)+float(k)*.5,ivec2(N));float z=1.-smoothstep(.30,.0,abs(v.x-.24))*0.-smoothstep(.1,.6,v.x);z+=.25*sin(v.w*2.+v.z*20.);if(z>h){h=z;t=v.z;}}return vec3(h*.018,sat(h),sat(.55-.3*h+.3*(t-.5)));}`,
  bark: `vec3 bark(vec2 u){vec2 q=vec2(u.x*9.+.9*fbm(u*vec2(4.,6.),ivec2(4,6),4),u.y*4.);vec4 v=vor(q,ivec2(9,4));float e=smoothstep(.0,.34,v.y-v.x),f=fbm(u*vec2(40.,12.),ivec2(40,12),4);return vec3((e*.7+f*.35)*.05,.15+.85*e,sat(.85-.6*e+.8*(f-.5)));}`,
  plaster: `vec3 plaster(vec2 u){float a=fbm(u*90.,ivec2(90),4),b=fbm(u*26.,ivec2(26),4);return vec3((a*.6+b*.7)*.0016,1.,sat(.5+.7*(fbm(u*5.,ivec2(5),5)-.5)+.3*(a-.5)));}`,
  plain: `vec3 plain(vec2 u){float a=fbm(u*46.,ivec2(46),4),b=vn(u*300.,ivec2(300));return vec3((a*.8+b*.12)*.0035,1.,sat(.5+.5*(fbm(u*4.,ivec2(4),4)-.5)));}`,
  pages: `vec3 pages(vec2 u){float y=u.y*64.;int i=int(floor(y));float f=fract(y)-.5,r=h1(ivec2(i%64,2));return vec3((sqrt(max(0.,1.-f*f*4.))*.5+r*.8)*.012,.4+.6*sqrt(max(0.,1.-f*f*4.)),sat(.2+.6*r+.3*(vn(vec2(u.x*12.,float(i%64)+.5),ivec2(12,64))-.5)));}`,
  zellige: `vec3 zellige(vec2 u){ // глазурована плитка ручної роботи: кожна трохи інша
  vec2 p=u*4.;ivec2 i=ivec2(floor(p));vec2 f=fract(p);vec2 r=h2(i),q=min(f,1.-f)-.006*vec2(vn(vec2(p.y*9.,1.),ivec2(36,4)),vn(vec2(p.x*9.,2.),ivec2(36,4)));float d=min(q.x,q.y),e=smoothstep(.008,.026,d);
  float w=fbm(u*9.+r.x*3.,ivec2(9),4),g=fbm(u*34.,ivec2(34),3);float h=(sqrt(sat(d/.05))*.0040+(f.x-.5)*(r.x-.5)*.010+(f.y-.5)*(r.y-.5)*.010+.0050*w)*e;
  return vec3(h+.0,.25+.75*e,sat(e<.5?.9:.10+.62*h1(i+9)*.8+.75*(w-.45)+.12*(g-.5)));}`,
  soil: `vec3 soil(vec2 u){vec4 a=vor(u*14.,ivec2(14)),b=vor(u*33.,ivec2(33));float h=max(1.-a.x*1.5,.65-b.x);return vec3(h*.05,sat(h+.2),sat(.75-.5*h+.4*(b.z-.5)));}`,
  tile: `vec3 tile(vec2 u){ // керамограніт 60 × 60: рівний шов три міліметри, малюнок каменю в кожної плитки свій
  vec2 p=u*2.;ivec2 i=ivec2(floor(p));vec2 f=fract(p),q=min(f,1.-f);float d=min(q.x,q.y),e=smoothstep(.0020,.0048,d),r=h1(i+3),s=h1(i+41);
  vec2 v=(r<.5?f:f.yx)+vec2(r*7.,s*5.);float a=fbm(v*3.,ivec2(64),6),b=fbm(v*vec2(2.,7.)+a*1.4,ivec2(64),5),g=vn(u*420.,ivec2(420)),ve=pow(1.-abs(2.*fbm(v*2.4+a*.5,ivec2(64),5)-1.),18.);
  return vec3((e*.0009+.00012*b+.00003*g),.35+.65*e,sat(mix(.95,.26+.75*(a-.5)+.55*(b-.5)+.10*(g-.5)+.22*ve+.10*(s-.5),e)));}`,
};
const CALL = { weave: 'weave(vU,96,.42)', twill: 'twill(vU,96)' };
/** Окрема маленька програма на кожен матеріал: так вони компілюються паралельно й швидко. Висоту пакуємо у два байти. */
export const patternFS = (n) => PAT_HEAD + PAT[n] + `
void main(){vec3 c=${CALL[n] || n + '(vU)'};float h=clamp((c.x+.02)*10.,0.,.99999)*255.;o=vec4(floor(h)/255.,fract(h),c.yz);}`;
/** Другий прохід: нормаль із різниці висот. uE: крок, uA: у скільки разів плитка довша, ніж ширша. */
export const NORMAL_FS = `#version 300 es
precision highp float; in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform float uE,uA;
float H(vec2 u){vec2 t=textureLod(uTex,fract(u),0.).xy;return (t.x*255.+t.y)/2550.;}
void main(){vec2 g=vec2(H(vU+vec2(uE,0.))-H(vU-vec2(uE,0.)),(H(vU+vec2(0.,uE))-H(vU-vec2(0.,uE)))/uA)/(2.*uE);vec3 n=normalize(vec3(-g,1.));o=vec4(n.xy*.5+.5,textureLod(uTex,vU,0.).zw);}`;
export const PATTERN_VS = `#version 300 es
out vec2 vU;void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vU=p*.5+.5;gl_Position=vec4(p,0.,1.);}`;

// ---------------------------------------------------------------- шейдер: читання матеріалу

/** Структура поверхні й функція, що збирає її з таблиці та мікротекстур. */
export const SURF_GLSL = `
layout(std140) uniform Mats{vec4 uM[${NMAT * MSTRIDE}];};
uniform sampler2DArray uDet; uniform sampler2D uArt;
struct Sf{vec3 a;vec3 n;float rough;float metal;float f0;float sheen;float trans;float emit;float cav;float al;};
// базис текстури з похідних: дотичні у вершинах не потрібні
vec3 bump(vec3 N,vec3 P,vec2 u1,vec2 u2,vec2 t){
  vec3 p1=dFdx(P),p2=dFdy(P);vec3 a=cross(p2,N),b=cross(N,p1),T=a*u1.x+b*u2.x,B=a*u1.y+b*u2.y;
  float m=max(dot(T,T),dot(B,B));if(m<1e-20) return N;float im=inversesqrt(m);
  return normalize(N*sqrt(max(1.-dot(t,t),.05))+(T*t.x+B*t.y)*im);
}
#ifndef TEXG
#define TEXG(s,c,x,y) texture(s,c)
#endif
Sf surf(int id,vec2 uv,vec2 dx,vec2 dy,vec3 P,vec3 N,vec3 V,vec3 tint,float seed){
  int k=id*${MSTRIDE};vec4 a=uM[k],b=uM[k+1],c=uM[k+2],d=uM[k+3],e=uM[k+4];Sf s;
  float fl=floor(e.w*.001),sv=e.w-fl*1000.;int f=int(fl);
  if((f&1)==1&&dot(N,V)<0.) N=-N;
  s.metal=c.y;s.f0=c.z;s.sheen=d.x;s.trans=d.z;s.emit=d.w;s.al=1.;s.cav=1.;s.rough=c.x;s.n=N;
  if(a.w<-.5){vec4 t=TEXG(uArt,uv,dx,dy);s.a=pow(t.rgb,vec3(2.2))*tint;s.al=t.a;if((f&8)==0) s.emit=0.;return s;}
  bool one=int(a.w+.5)==${L.leaf};
  vec2 sc=one?vec2(1.):vec2(b.w,sv),q=uv*sc+(one?0.:seed)*vec2(3.71,5.13);vec4 t=TEXG(uDet,vec3(q,a.w),dx*sc,dy*sc);
  vec2 n=(t.xy*2.-1.)*c.w;float tn=t.w;
  if((f&2)==2){s.al=smoothstep(.3,.6,t.w);tn=1.-t.z;}
  if(e.x>-.5){vec4 w=TEXG(uDet,vec3(uv*e.y+seed*vec2(1.7,2.9),e.x),dx*e.y,dy*e.y);n+=(w.xy*2.-1.)*e.z;s.cav*=mix(1.,w.z,.35*min(e.z,1.));tn+=.25*(w.w-.5);}
  s.a=mix(a.rgb,b.rgb,clamp(tn,0.,1.))*tint;s.cav*=1.-d.y*(1.-t.z);
  float sl=dot(n,n);if(sl>1e-6) s.n=bump(N,P,dx,dy,n*min(1.,.95/sqrt(max(sl,1e-4))));
  s.rough=clamp(c.x*(1.+.35*(t.w-.5)),.02,1.);
  if((f&4)==4) s.emit=1.6*pow(t.z,2.)*(.6+.5*sin(uCam.w*2.3+P.x*9.+P.y*7.));
  return s;
}
`;
