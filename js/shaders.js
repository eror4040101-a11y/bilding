// Шейдери сцени. Один спільний блок даних кадру (UBO), одна модель освітлення
// для всіх матеріалів, процедурні текстури без жодного файлу-картинки.

export const FIELDS = [
  ['uVP', 4], ['uSVP', 4], ['uIVP', 4],
  ['uCam', 1], ['uSun', 1], ['uSunC', 1], ['uZen', 1], ['uHor', 1], ['uGlow', 1], ['uAmb', 1], ['uGnd', 1],
  ['uAnim', 1], ['uScr', 1], ['uPlot', 1], ['uMisc', 1], ['uRight', 1], ['uUp', 1],
  ['uV0', 2], ['uV1', 2], ['uV2', 2],
  ['uLp', 8], ['uLc', 8], ['uWp', 8], ['uWn', 8], ['uRect', 6],
];
const MATS = new Set(['uVP', 'uSVP', 'uIVP']);
const UBO = `layout(std140) uniform Frame {\n${FIELDS.map(([n, k]) => (MATS.has(n) ? `  mat4 ${n};` : k === 1 ? `  vec4 ${n};` : `  vec4 ${n}[${k}];`)).join('\n')}\n};`;

const HEAD = (q) => `#version 300 es
precision highp float; precision highp int; precision highp sampler2D; precision highp sampler2DShadow;
#define TAPS ${q.taps}
#define HQ ${q.hq ? 1 : 0}
${UBO}
uniform sampler2D uNoise;
#define C3(r,g,b) pow(vec3(r,g,b),vec3(2.2))
#define T_ uAnim.x
#define NIGHT uZen.w
float sat(float x){return clamp(x,0.,1.);}
float ign(vec2 p){return fract(52.9829189*fract(dot(p,vec2(.06711056,.00583715))));}
float h11(float p){p=fract(p*.1031);p*=p+33.33;p*=p+p;return fract(p);}
vec3 qr(vec4 q,vec3 v){vec3 t=2.*cross(q.xyz,v);return v+q.w*t+cross(q.xyz,t);}
`;

const LIGHT = `
uniform sampler2DShadow uShadow;

vec3 skyCol(vec3 d){
  float h=max(d.y,0.);
  vec3 c=mix(uHor.rgb,uZen.rgb,1.-exp(-h*3.4));
  float sd=max(dot(d,normalize(vec3(uSun.x,max(uSun.y,.02),uSun.z))),0.);
  float g=pow(sd,4.*uAmb.w)*exp(-h*1.6*uAmb.w);c*=1.-g*vec3(0.,.25,.72)*sat(uAmb.w-1.);
  c+=uGlow.rgb*(g*.32+pow(sd,28.)*.5*exp(-h*1.6*uAmb.w));
  if(d.y<0.) c=mix(c,uGnd.rgb,sat(-d.y*3.));
  return c;
}
// стіна лісу на обрії: x щільність, y світлість крони. K: тайлів шуму на коло
vec2 woods(float az,float el,float K,float N,float h,float seed){
  float hv=texture(uNoise,vec2(az*floor(K*.2),seed)).r,top=h*(.55+.95*hv),y=el/top;
  if(y>1.35) return vec2(0.);
  vec2 p=vec2(az*K,el*K/6.2832);
  vec4 n=texture(uNoise,p+seed*3.1),n2=texture(uNoise,p*vec2(3.,2.)+seed);
  float f=smoothstep(.2,.8,n.r*.5+n2.r*.5),yy=max(y,0.);
  float D=yy<.13?mix(1.1,.2,yy/.13):mix(.2,1.02,smoothstep(.22,.52,yy))*(1.-smoothstep(.78,1.3,yy));
  float m=smoothstep(-.13,.13,D-1.+f);
  float u=az*N,id=floor(u),r=h11(id+seed*7.),x=abs(fract(u)-.5-(r-.5)*.7),w=.06+.09*h11(id*3.+seed),fw=fwidth(u)+.004;
  m=max(m,smoothstep(fw,-fw,x-w)*step(yy,.86));
  return vec2(m,smoothstep(.35,.95,yy)*(.35+.65*smoothstep(.35,.7,n2.r)));
}
vec3 fogC(vec3 v){float sd=max(dot(v,normalize(vec3(uSun.x,.05,uSun.z))),0.);float g=pow(sd,4.*uAmb.w);return uHor.rgb*.94*(1.-g*vec3(0.,.25,.72)*sat(uAmb.w-1.))+uGlow.rgb*g*.3;}
vec3 applyFog(vec3 c,vec3 P){vec3 v=P-uCam.xyz;float d=length(v);float f=1.-exp(-pow(d*uHor.w,1.5)*(.62+.8*exp(-max(P.y,0.)*.3)));return mix(c,fogC(v/d),f*.96);}
vec3 tone(vec3 x){x*=uSunC.w;x=(x*(2.51*x+.03))/(x*(2.43*x+.59)+.14);x=pow(clamp(x,0.,1.),vec3(1./2.2));x=mix(vec3(dot(x,vec3(.3,.6,.1))),x,1.1);return clamp(mix(x,x*x*(3.-2.*x),.26),0.,1.);}

float shadow(vec3 P,vec3 N,float nl){
  vec3 p=(uSVP*vec4(P+N*(.035+.09*(1.-nl)),1.)).xyz;
  if(p.x<.002||p.y<.002||p.x>.998||p.y>.998||p.z>1.) return 1.;
  float a=ign(gl_FragCoord.xy)*6.2832,s=0.,r=uSun.w;
  for(int i=0;i<TAPS;i++){
    float f=(float(i)+.5)/float(TAPS),t=float(i)*2.39996+a;
    s+=texture(uShadow,vec3(p.xy+vec2(cos(t),sin(t))*sqrt(f)*r,p.z-.0006));
  }
  return s/float(TAPS);
}
// x: усередині; y: до скляного фронтону; z: до стіни; w: до даху
vec4 inHouse(vec3 P){
  vec4 r=vec4(0.,99.,9.,9.);
  for(int i=0;i<2;i++){
    if(uV2[i].w<.5) continue;
    vec2 d=P.xz-uV0[i].xy;vec3 l=vec3(d.x*uV0[i].z-d.y*uV0[i].w,P.y,d.x*uV0[i].w+d.y*uV0[i].z);
    float wx=uV1[i].x-abs(l.x),roof=uV1[i].z+wx*uV1[i].w-l.y,front=uV2[i].x-l.z,back=l.z+uV1[i].y;
    float k=smoothstep(.02,.1,wx)*smoothstep(-.01,.08,roof)*smoothstep(-.02,.06,front)*smoothstep(.02,.1,back)*step(.2,l.y);
    if(k>r.x) r=vec4(k,front,min(wx,back)-.3,roof);
  }
  return r;
}
const vec3 LAMP=vec3(1.,.53,.21);
vec3 lamps(vec3 P,vec3 N,float k){
  vec3 c=vec3(0.);
  if(NIGHT<.01) return c;
  if(k>.02){
    vec3 s=vec3(0.);
    for(int i=0;i<8;i++){
      if(uLp[i].w<=0.) continue;
      vec3 d=uLp[i].xyz-P;float d2=dot(d,d);
      s+=uLc[i].rgb*max(dot(N,d)*inversesqrt(d2)*.62+.38,0.)*uLp[i].w/(d2*.5+.9);
    }
    c+=(s*1.45+vec3(.06,.034,.016))*k;
  }
  if(k<.98){
    float s=0.;
    for(int i=0;i<8;i++){
      if(uWp[i].w<=0.) continue;
      vec3 d=uWp[i].xyz-P;float d2=dot(d,d),iv=inversesqrt(d2);
      s+=uWp[i].w*max(dot(-d,uWn[i].xyz)*iv,0.)*max(dot(N,d)*iv*.75+.25,0.)/(d2+uWn[i].w);
    }
    c+=LAMP*s*(1.-k);
  }
  return c*NIGHT;
}
vec3 lit(vec3 alb,vec3 P,vec3 N,vec3 V,float rough,float f0,float ao,float refl){
  vec4 h=inHouse(P+N*.09);
  float k=h.x*uAnim.w,nl=dot(N,uSun.xyz),sh=nl>0.?shadow(P,N,nl):0.;
  vec3 amb=mix(uGnd.rgb,uAmb.rgb,N.y*.5+.5);
  amb+=uGlow.rgb*.12*max(dot(N,normalize(vec3(uSun.x,.12,uSun.z))),0.);
  float eye=uGnd.w*(1.-NIGHT),day=mix(exp(-max(h.y,0.)*.17),1.,eye*.72); // eye: ми всередині, очі звикли
  vec3 ain=(uAmb.rgb*(.8*day+.13)+uSunC.rgb*(.045+.05*eye)*day)*vec3(1.06,1.,.93)*(.74+.26*N.y);
  float cor=(1.-(.34-.16*uGnd.w)*exp(-max(h.z,0.)*3.2))*(1.-.2*exp(-max(h.w,0.)*2.2));
  amb=mix(amb,ain,k);
  vec3 c=alb*(uSunC.rgb*max(nl,0.)*sh+amb*ao*mix(1.,cor,k)+lamps(P,N,h.x)*mix(1.,cor*ao,h.x));
  float nv=max(dot(N,V),.03),F=f0+(1.-f0)*pow(1.-nv,5.);
  if(nl>0.){
    vec3 H=normalize(uSun.xyz+V);float nh=max(dot(N,H),0.),a2=rough*rough;a2*=a2;float dn=nh*nh*(a2-1.)+1.;
    c+=uSunC.rgb*sh*nl*min(a2/(3.1416*dn*dn)*.3,6.)*F;
  }
  if(refl>.01){vec3 R=reflect(-V,N);c+=skyCol(R)*F*refl*(1.-k)*ao;}
  return c;
}
float rectD(vec4 r,vec2 p){vec2 q=abs(p-r.xy)-r.zw;return length(max(q,0.))+min(max(q.x,q.y),0.);}
`;

// ------------------------------------------------------------------ бруси

const BOX_VS = `
layout(location=0) in vec3 aC; layout(location=1) in vec3 aN;
layout(location=2) in vec4 i0; layout(location=3) in vec4 i1; layout(location=4) in vec4 i2; layout(location=5) in vec4 i3; layout(location=6) in vec4 i4;
#ifndef SHADOW
out vec3 vW; out vec3 vN; out vec3 vL; out vec3 vNl; flat out vec3 vS; flat out vec3 vM;
#endif
void main(){
  float T=T_,ty=i4.y,grp=floor(ty/8.);ty-=grp*8.;
  float bc=floor(i4.z*.5),rnd=i4.z-bc*2.;
  float k=clamp((T-i0.w)/max(i1.w-i0.w,1e-4),0.,1.);if(uMisc.x>.5) k=step(.999,k); // застиглий кадр: нічого не летить
  float e=1.-pow(1.-k,3.),vis=step(1e-4,k);
  vec3 p=i0.xyz,s=i1.xyz;vec4 q=i2;
  if(ty<.5){s*=e;p.y-=(1.-e)*i1.y*.5;}
  else if(ty<1.5){
    e=k*k*(3.-2.*k);vis=smoothstep(-i4.w,-i4.w+.005,T);
    p=mix(i3.xyz,p,e);p.y+=i3.w*4.*e*(1.-e);
    q=normalize(mix(vec4(0.,0.,0.,1.),q,smoothstep(.1,.92,k)));s*=vis;
  }
  else if(ty<2.5){p+=i3.xyz*(1.-e);s*=smoothstep(0.,.3,k);}
  else if(ty<3.5){float d=s.x*(1.-e);p-=qr(q,vec3(d*.5,0.,0.));s.x*=e;}
  else if(ty<4.5){float d=s.y*(1.-e);p-=qr(q,vec3(0.,d*.5,0.));s.y*=e;}
  else {float d=s.z*(1.-e);p-=qr(q,vec3(0.,0.,d*.5));s.z*=e;}
  if(i4.w>0.){float x=clamp((T-i4.w)/.016,0.,1.);p.y+=x*x*1.8;s*=1.-x;vis*=step(x,.999);}
  if(grp>1.5&&grp<2.5){float l=uAnim.y;p.y+=l*l*6.5+l*rnd*1.2;s*=1.-smoothstep(.62,.98,l);vis*=step(l,.97);}
  if(vis<.001){gl_Position=vec4(2.,2.,2.,1.);return;}
  float mn=min(s.x,min(s.y,s.z));
#ifdef SHADOW
  float bev=0.;
#else
  float bev=bc<.5?.007:bc<1.5?.045:bc<2.5?.11:9.;
  if(i4.x<1.5||abs(i4.x-12.)<.5) bev=0.; // на штукатурці фаска малювала б шви
#ifdef BALL
  bev=0.;bc=0.;
#endif
  if(bc<.5) bev*=1.-smoothstep(9.,19.,distance(uCam.xyz,i0.xyz));
#endif
  bev=min(bev,mn*(bc>2.5?.29:.46));
  vec3 l=aC*max(.5*s-(1.-abs(aN))*bev,0.);
#ifdef SHADOW
  gl_Position=uSVP*vec4(p+qr(q,l),1.);gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
  vW=p+qr(q,l);vN=qr(q,aN);vNl=aN;vL=l;vS=s;vM=vec3(i4.x,rnd,k);
  gl_Position=uVP*vec4(vW,1.);
#endif
}`;

const BOX_FS = `
in vec3 vW; in vec3 vN; in vec3 vL; in vec3 vNl; flat in vec3 vS; flat in vec3 vM;
out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uCam.xyz-vW),an=abs(vNl);
  int m=int(vM.x+.5);float r=vM.y;
  // дах крила заходить під дах будинку: усередині кімнат його не видно
  if(uV2[1].w>.5&&T_>.88&&(m==4||m==6||m==9||m==20)&&vW.x>1.&&vW.x<uV1[0].x-.3&&abs(vW.z-uV0[1].y)<uV1[1].x+.7&&vW.y>uV1[0].z-.4&&vW.y<uV1[0].z+(uV1[0].x-vW.x)*uV1[0].w) discard;
  vec2 uv,hs;
  if(an.x>an.y&&an.x>an.z){uv=vL.zy;hs=vS.zy*.5;}else if(an.y>an.z){uv=vL.xz;hs=vS.xz*.5;}else{uv=vL.xy;hs=vS.xy*.5;}
  vec2 g=hs.x>=hs.y?uv:uv.yx;
  vec2 ed=hs-abs(uv);float e1=min(ed.x,ed.y),fw=fwidth(e1)+1e-4;
  vec4 nA=texture(uNoise,uv*.42+r*vec2(3.7,9.1)),nC=texture(uNoise,uv*2.3+r*vec2(7.7,1.3));
  float far=smoothstep(.22,.8,fw/min(hs.x,hs.y));r=mix(r,.5,far);
  float grain=texture(uNoise,vec2(g.x*.11,g.y*1.35)+vM.y*vec2(17.3,5.9)).b;grain=mix(grain,.5,far);
  vec3 a=vec3(.5);float rough=.85,f0=.03,refl=0.,em=0.;
  float seam=mix(smoothstep(0.,.011+fw,e1),.8,far);
  if(m==1){ // плита
    float wet=1.-smoothstep(.2,.29,T_);
    vec4 nw=texture(uNoise,vW.xz*.13),nx=texture(uNoise,vW.xz*.9);
    a=mix(C3(.62,.62,.60),C3(.52,.52,.50),nw.r)*(.86+.28*nx.g);a*=mix(1.,.55,wet);rough=mix(.8,.22,wet);refl=wet;f0=mix(.03,.05,wet);
  }
  else if(m==2){ // газоблок
    a=mix(C3(.88,.87,.84),C3(.79,.78,.75),nA.r)*(.95+.1*r);
    float pore=smoothstep(.62,.8,nC.g);a*=1.-.16*pore;a*=mix(.62,1.,seam);
  }
  else if(m==3){a=mix(C3(.60,.60,.58),C3(.48,.48,.47),nA.r)*(.86+.28*nC.g)*mix(.8,1.,seam);}
  else if(m==4||m==31){ // сосна
    a=mix(C3(.77,.61,.42),C3(.62,.455,.29),grain)*(.88+.24*r);a*=1.-.35*smoothstep(.72,.8,nA.a)*smoothstep(.5,.7,nA.r);a*=mix(.78,1.,seam);
    if(m==31) a*=vec3(.95,.92,.9);
  }
  else if(m==5){ // модрина на фасаді
    a=mix(C3(.60,.425,.295),C3(.42,.285,.19),grain*.7+.3*r)*(.8+.4*mix(h11(vM.y*91.),.5,far));a*=mix(.42,1.,seam);rough=.7;refl=.12;
  }
  else if(m==6){ // фальцевий метал
    a=C3(.225,.228,.235)*(.94+.12*nA.r);rough=.46;f0=.06;refl=.42;
  }
  else if(m==7){a=C3(.86,.88,.90)*(.94+.1*nC.g)*mix(.8,1.,seam);}
  else if(m==8){a=mix(C3(.70,.61,.41),C3(.56,.475,.31),nC.r)*(.8+.4*nC.g)*mix(.7,1.,seam);}
  else if(m==9){a=C3(.76,.78,.80);float st=smoothstep(.46,.5,abs(fract(vL.z*.5)-.5));a*=1.-.12*st;rough=.6;}
  else if(m==10){a=C3(.42,.26,.18)*(.8+.4*nC.g);rough=.55;f0=.1;}
  else if(m==11){a=C3(.13,.135,.14);rough=.38;f0=.05;refl=.5;}
  else if(m==12){a=C3(.90,.885,.86)*(.985+.03*nA.r);}
  else if(m==13){ // дуб: підлога й меблі
    bool fl=vS.y<.052&&vS.z>2.;
    float pw=.2,id=0.;vec2 q=g;
    if(fl){vec2 w=vW.xz;float cx=floor(w.x/pw);id=h11(cx*3.1+7.);float cz=floor((w.y+id*7.)/1.9);id=h11(cz*1.7+cx*13.);
      vec2 f=vec2(abs(fract(w.x/pw)-.5)*pw,abs(fract((w.y+h11(cx*3.1+7.)*7.)/1.9)-.5)*1.9);
      float d=min(pw*.5-f.x,.95-f.y);seam=smoothstep(0.,.004+fwidth(d),d);grain=texture(uNoise,vec2(w.y*.09,w.x*1.2)+id*9.).b;}
    else id=r;
    a=mix(C3(.72,.55,.38),C3(.56,.40,.26),grain*.7+id*.3);a*=mix(fl?.6:.8,1.,seam);rough=.5;f0=.04;refl=.1;
  }
  else if(m==14){ // дерев'яна стеля
    float w=.12,x=vL.x+vS.x*.5;float id=h11(floor(x/w)+r*37.);float d=(.5-abs(fract(x/w)-.5))*w;
    seam=smoothstep(.001,.006+fwidth(x),d);grain=texture(uNoise,vec2(vL.z*.1,x*1.3)+id*7.).b;
    a=mix(C3(.63,.455,.305),C3(.475,.33,.21),grain*.6+id*.4)*mix(.5,1.,seam);rough=.65;
  }
  else if(m==15){a=mix(C3(.62,.60,.56),C3(.52,.50,.47),nC.r)*(.9+.2*nC.g);rough=1.;}
  else if(m==16){a=C3(.17,.18,.185)*(.95+.1*nA.r);rough=.5;f0=.04;}
  else if(m==17){a=mix(C3(.52,.51,.49),C3(.34,.335,.33),nA.r)*(.92+.16*nC.r);rough=.35;f0=.05;refl=.2;}
  else if(m==18){a=C3(.95,.88,.76);em=1.;}
  else if(m==19){a=C3(1.,.36,.16);em=.0;rough=.6;}
  else if(m==20){vec4 c1=texture(uNoise,uv*.85+r*3.);a=mix(C3(.75,.60,.42),C3(.54,.405,.26),c1.a)*(.9+.2*nC.g)*mix(.72,1.,seam);}
  else if(m==21){a=mix(C3(.55,.42,.32),C3(.40,.30,.225),grain*.7+r*.3)*mix(.45,1.,seam);rough=.6;refl=.1+.25*NIGHT;f0=.04;}
  else if(m==22){vec2 gp=an.y>.5?vW.xz:vec2(vW.x+vW.z,vW.y*1.3);vec4 n=texture(uNoise,gp*1.7),n2=texture(uNoise,vW.xz*.4);float gx=n.a-texture(uNoise,gp*1.7+vec2(.011,0.)).a,gy=n.a-texture(uNoise,gp*1.7+vec2(0.,.011)).a;
    a=mix(C3(.64,.63,.61),C3(.42,.415,.41),n.a)*(.75+.5*n2.r)*(1.-.62*smoothstep(.03,.16,abs(gx)+abs(gy)));N=normalize(N+vec3(gx,0.,gy)*.9);}
  else if(m==23){float h=h11(r*71.);a=h<.2?C3(.70,.30,.18):h<.4?C3(.20,.32,.36):h<.6?C3(.82,.76,.62):h<.8?C3(.28,.30,.24):C3(.62,.48,.22);a*=.9;}
  else if(m==24){a=C3(.93,.925,.91);rough=.35;f0=.04;}
  else if(m==25){a=C3(.12,.12,.125);rough=.4;f0=.12;refl=.25;}
  else if(m==26){ // вогонь: язики від низу, угорі темна топка
    float v=vL.y/vS.y+.5,n=texture(uNoise,vec2(vL.z*1.5+r*3.,vL.y*.8-uCam.w*.34)).r*.6+texture(uNoise,vec2(vL.z*4.1,vL.y*1.9-uCam.w*.6)).g*.4,w=1.-pow(abs(vL.z/vS.z)*2.,3.);
    float fl=smoothstep(.02,.34,n*w-v*.62);a=mix(C3(.10,.095,.09),mix(C3(.95,.30,.08),C3(1.,.72,.34),fl*fl),fl);em=2.4*fl*fl*(.8+.2*sin(uCam.w*9.+vL.z*5.));}
  else if(m==27){a=C3(.90,.885,.86)*(.95+.08*nC.r);rough=1.;}
  else if(m==28){a=mix(C3(.66,.66,.64),C3(.52,.52,.51),nA.r)*(.9+.2*nC.g)*mix(.75,1.,seam);}
  else if(m==30){float rb=abs(fract(vL.z*3.3+vL.x*3.3)-.5);a=C3(.62,.66,.68)*(.82+.3*smoothstep(.1,.3,rb));rough=.55;f0=.06;refl=.15;}
  else if(m==32){a=mix(C3(.25,.255,.26),C3(.15,.155,.16),grain*.7+r*.3)*mix(.5,1.,seam);rough=.62;refl=.14;}
  else if(m==34){a=C3(.66,.71,.74)*(.9+.12*smoothstep(-.1,.1,vL.x*.6+vL.y));rough=.2;f0=.08;}
  else if(m==33){vec4 n=texture(uNoise,vW.zy*.9+vW.xy*.31);a=C3(.88,.87,.845)*(.95+.08*n.g);}
  // контакт із землею: унизу стін темніше
  float ao=1.;
  if(m!=19&&m!=18) ao=mix(.5,1.,smoothstep(-.1,1.,vW.y+max(N.y,0.)*2.));
  // підшиття даху й ніші отримують менше неба
  if(N.y<-.3) ao*=.62;
  vec3 c=lit(a,vW,N,V,rough,f0,ao,refl);
  if(em>0.) c=m==26?c+vec3(1.,.36,.08)*max(em,0.)*(.25+NIGHT):mix(c,vec3(1.,.66,.36)*2.5*(.45+.55*max(dot(N,V),0.)),NIGHT*.96);
  if(m==19) c+=a*.35*(uSunC.r*.25+.05);
  o=vec4(tone(applyFog(c,vW)),1.);
}`;

// ------------------------------------------------------------------ плафони й вази
// Куб лише обмежує форму: сам еліпсоїд рахується променем для кожного пікселя.
const BALL_FS = `
in vec3 vW; in vec3 vN; in vec3 vL; in vec3 vNl; flat in vec3 vS; flat in vec3 vM; out vec4 o;
void main(){
  vec3 V=normalize(uCam.xyz-vW),h=vS*.5,ro=vL/h,rd=-V/h;
  float A=dot(rd,rd),B=dot(ro,rd),D=B*B-A*(dot(ro,ro)-1.),cov=sat(D/max(fwidth(D),1e-6)+.5);
  if(cov<.06) discard;
  float t=(-B-sqrt(max(D,0.)))/A;vec3 N=normalize((ro+rd*t)/h),P=vW-V*t;
  bool lamp=int(vM.x+.5)==18;
  vec3 c=lit(lamp?C3(.95,.88,.76):C3(.93,.925,.91),P,N,V,.4,.04,1.,.1);
  if(lamp) c=mix(c,vec3(1.,.68,.38)*(.9+1.9*max(dot(N,V),0.)),NIGHT*.96);
  o=vec4(tone(applyFog(c,P)),cov);
}`;

// ------------------------------------------------------------------ скло

const GLASS_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; layout(location=2) in vec2 aT;
out vec3 vW; out vec3 vN; out float vK;
void main(){
  float k=clamp((T_-aT.x)/.012,0.,1.);vK=k;
  if(aT.y>1.5&&aT.y<2.5) vK*=1.-uAnim.y;
  vW=aP+aN*(1.-k)*1.2;vN=aN;
  gl_Position=vK<.01?vec4(2.,2.,2.,1.):uVP*vec4(vW,1.);
}`;
const GLASS_FS = `
in vec3 vW; in vec3 vN; in float vK; out vec4 o;
void main(){
  vec3 V=normalize(uCam.xyz-vW),N=normalize(vN);if(dot(N,V)<0.) N=-N;
  float nv=max(dot(N,V),0.),F=.06+.94*pow(1.-nv,5.);
  vec4 h=inHouse(uCam.xyz);h.x*=uAnim.w;
  vec3 R=reflect(-V,N);R.y+=.012*(texture(uNoise,vW.xy*.35+vW.zy*.35).r-.5);R=normalize(R);
  vec3 c=skyCol(R);
  vec2 t=woods(atan(R.x,R.z)/6.2831853+.5,R.y-.01,26.,150.,.26,.3);
  c=mix(c,mix(C3(.12,.155,.11)*(.2+uAmb.g*1.5)*(.7+t.y),fogC(R),.3),t.x*.95);
  vec3 H=normalize(uSun.xyz+V);c+=uSunC.rgb*pow(max(dot(N,H),0.),900.)*9.*step(.02,uSun.y);
  float inside=h.x;
  F*=mix(1.,.55,inside);
  c=tone(c*1.05);
  float al=F*(1.-.35*NIGHT)+.05*(1.-NIGHT)*(1.-inside);
  o=vec4(c*F*(1.-.35*NIGHT),al)*vK;
}`;

// ------------------------------------------------------------------ небо

const FULL_VS = `
out vec2 vU;
void main(){vec2 p=vec2(gl_VertexID==1?3.:-1.,gl_VertexID==2?3.:-1.);vU=p*.5+.5;gl_Position=vec4(p,.99999,1.);}`;
const SKY_FS = `
in vec2 vU; out vec4 o;
void main(){
  vec4 w=uIVP*vec4(vU*2.-1.,1.,1.);vec3 d=normalize(w.xyz/w.w-uCam.xyz);
  vec3 c=skyCol(d);
  if(d.y>0.){
    vec2 cu=d.xz/(d.y+.16)*.05+uCam.w*.0006;
    float n=texture(uNoise,cu).r*.62+texture(uNoise,cu*2.7+.37).r*.38;
    float cv=smoothstep(.5,.78,n)*smoothstep(.02,.22,d.y)*uGlow.w;
    vec3 lc=mix(uHor.rgb*1.05+uGlow.rgb*.35,uSunC.rgb*.34+uAmb.rgb*.55,sat(d.y*1.6));
    c=mix(c,lc,cv*.75);
  }
  vec3 fc=fogC(normalize(vec3(d.x,0.,d.z)));
  float az=atan(-d.x,-d.z)/6.2831853+.5,e1=1.-exp(-pow(95.*uHor.w,1.5)),e2=1.-exp(-pow(190.*uHor.w,1.5));
  vec3 dk=C3(.13,.165,.12)*(.16+uAmb.g*1.45)+uSunC.rgb*.012,li=C3(.33,.39,.21)*(uAmb.g*1.1+uSunC.g*.1);
  vec2 w2=woods(az,d.y+.012,72.,420.,.15,.61);
  c=mix(c,mix(mix(dk,li,w2.y*.6),fc,clamp(e2,.3,.93)),w2.x);
  vec2 w1=woods(az,d.y+.022,42.,230.,.215,.17);
  c=mix(c,mix(mix(dk,li,w1.y*.8),fc,clamp(e1,.12,.9)),w1.x);
  o=vec4(tone(c),1.);
}`;

// ------------------------------------------------------------------ земля

const GROUND_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec3 aN; out vec3 vW; out vec3 vN;
void main(){vW=aP;vN=aN;gl_Position=uVP*vec4(aP,1.);}`;
const LAWN = `
vec3 lawnCol(vec2 p,vec4 n0,vec4 n1){
  float st=smoothstep(-.12,.12,sin(p.x*2.7+.6));
  return mix(C3(.255,.335,.15),C3(.385,.44,.215),n0.r*.45+n1.r*.55)*(.9+.17*st);
}`;
const GROUND_FS = `
in vec3 vW; in vec3 vN; out vec4 o;
void main(){
  vec2 p=vW.xz;vec3 V=normalize(uCam.xyz-vW);
  vec2 pa=mat2(.819,.574,-.574,.819)*p,pb=mat2(.454,.891,-.891,.454)*p;
  vec4 n0=texture(uNoise,p*.029),n1=texture(uNoise,p*.16),n2=texture(uNoise,pa*.71),n3=texture(uNoise,pb*1.63),n4=texture(uNoise,pb*.31+n1.rg*.15);
  float sd=rectD(uPlot,p)-1.6,z=smoothstep(1.5,-.6,sd+(n0.r-.5)*5.+(n4.r-.5)*3.);
  // лісова підстилка: хвоя, мох плямами, гілочки
  vec3 moss=mix(C3(.43,.33,.225),C3(.31,.235,.165),n2.r);
  moss=mix(moss,mix(C3(.27,.32,.13),C3(.39,.42,.20),n2.g),smoothstep(.46,.60,n4.r*.6+n0.r*.4)*.9);
  moss*=.66+.3*n3.g+.4*n2.g;moss*=1.-.3*smoothstep(.72,.86,n2.b);
  // пісок: зерно, вологі плями, камінці
  vec3 sand=mix(C3(.685,.585,.45),C3(.60,.495,.365),n0.r*.5+n1.r*.5);
  float damp=smoothstep(.50,.57,n4.r*.62+n1.r*.38);sand*=mix(1.,.80,damp);
  sand*=.74+.36*n3.g+.18*n2.g;
  float st=smoothstep(.80,.84,n3.a)*smoothstep(.45,.6,n2.r);sand=mix(sand,C3(.66,.64,.60)*(.55+.6*n2.g),st*.7);
  // колії від вантажівок
  float tx=p.x-(uPlot.x+uPlot.z-2.3)+sin(p.y*.15)*.7,s2=sign(tx),tw=abs(abs(tx)-.95),tb=smoothstep(.27,.2,tw);
  float tread=smoothstep(.32,.5,abs(fract(p.y*4.2+tw*2.6*s2)-.5)*1.7);
  float tr=tb*smoothstep(.25,.55,n1.g*.5+n4.g*.5);
  sand*=1.-tr*(.16+.26*tread);
  vec3 lawn=lawnCol(p,n0,n1)*(.6+.44*n3.g+.4*n2.g);
  float gr=sat(uAnim.z*2.2-1.2*sat(1.+sd*.13)-.4*n1.r);
  moss*=mix(1.,.42,smoothstep(26.,46.,length(p-uPlot.xy)));
  vec3 a=mix(moss,mix(sand,lawn,gr),z);
  float ao=1.,b=smoothstep(.17,.42,T_);
  for(int i=0;i<2;i++) if(uRect[i].z>0.) ao*=mix(1.,mix(.4,1.,smoothstep(-.2,2.4,rectD(uRect[i],p))),b);
  vec3 N=normalize(vN+vec3((n2.g-.5)*.55+(n3.g-.5)*.4,0.,(n2.a-.5)*.25+(n3.r-.5)*.3)*mix(.8,1.,z)*(1.-.5*gr*z));
  vec3 c=applyFog(lit(a,vW,N,V,.95,.02,ao,0.),vW);
  float far=smoothstep(30.,58.,length(p-uPlot.xy));
  if(far>0.){vec3 dk=C3(.13,.165,.12)*(.16+uAmb.g*1.45)+uSunC.rgb*.012;c=mix(c,mix(dk,fogC(-V),clamp(1.-exp(-pow(95.*uHor.w,1.5)),.12,.9)),far);}
  o=vec4(tone(c),1.);
}`;

// ------------------------------------------------------------------ трава

const GRASS_VS = `
layout(location=0) in vec4 aB; layout(location=1) in vec4 aD;
layout(location=2) in vec4 iG; layout(location=3) in vec2 iH;
out vec3 vC; out vec3 vW;
uniform sampler2DShadow uShadow;
void main(){
  float t=aB.z,r=iG.w;vec2 b=iG.xz;
  float sd=rectD(uPlot,b)-1.6;
  float gr=sd>.4?smoothstep(.4,2.4,sd)*.75:sat(uAnim.z*2.4-1.3*sat(1.+sd*.13)-.35*r);
  float keep=1.;
  for(int i=0;i<4;i++) if(uRect[i].z>0.&&rectD(uRect[i],b)<.22) keep=0.;
  float s=iH.x*gr*keep;
  if(s<.03){gl_Position=vec4(2.,2.,2.,1.);return;}
  float cr=cos(iH.y),sr=sin(iH.y);
  vec2 ofs=vec2(aB.x*cr-aB.y*sr,aB.x*sr+aB.y*cr)*(.6+.6*s);
  float ang=aD.x+iH.y;vec2 dir=vec2(cos(ang),sin(ang)),sd2=vec2(-dir.y,dir.x);
  float h=aD.y*s*(sd>.4?1.7:1.);
  float w=sin(uCam.w*1.5+b.x*.35+b.y*.22+r*2.)*.5+sin(uCam.w*2.9+b.x*.9+r*6.)*.22;
  vec2 xz=b+ofs+dir*(aD.z*h*t*t)+vec2(.75,.4)*w*.22*h*t*t+sd2*aB.w*.0085*(1.25-t)*(1.+.045*length(uCam.xz-b));
  vW=vec3(xz.x,iG.y+h*(t-.12*aD.z*t*t),xz.y);
  vec3 sp=(uSVP*vec4(vW+vec3(0.,.12,0.),1.)).xyz;
  float sh=(sp.x>.002&&sp.y>.002&&sp.x<.998&&sp.y<.998)?texture(uShadow,vec3(sp.xy,sp.z-.001)):1.;
  vec4 n0=textureLod(uNoise,b*.029,0.),n1=textureLod(uNoise,b*.16,0.);
  vec3 base=lawnCol(b,n0,n1);
  if(sd>.4) base=mix(base,C3(.44,.40,.21),.35+.4*r);
  vec3 a=base*mix(.5,1.42,t*t*.4+t*.6)*(.8+.4*fract(r*7.+aD.w*3.));a=mix(a,a*vec3(1.25,1.12,.8),aD.w*t*.5);
  vec3 V=normalize(uCam.xyz-vW);
  float nl=max(uSun.y*.75+.25,0.)*step(0.,uSun.y+.05),tl=pow(max(dot(-V,uSun.xyz),0.),3.)*t;
  float ao=mix(.5,1.,t);
  for(int i=0;i<2;i++) if(uRect[i].z>0.) ao*=mix(.45,1.,smoothstep(0.,2.2,rectD(uRect[i],b)));
  vec3 c=a*(uSunC.rgb*sh*(nl*.92*mix(.7,1.,t)+tl*1.1)+mix(uGnd.rgb,uAmb.rgb,.85)*ao+lampSpill(vW)*(.5+.5*t));
  vC=c;
  gl_Position=uVP*vec4(vW,1.);
}`;
const SPILL = `
float rectD(vec4 r,vec2 p){vec2 q=abs(p-r.xy)-r.zw;return length(max(q,0.))+min(max(q.x,q.y),0.);}
vec3 lampSpill(vec3 P){
  if(NIGHT<.01) return vec3(0.);
  float s=0.;
  for(int i=0;i<8;i++){if(uWp[i].w<=0.) continue;vec3 d=uWp[i].xyz-P;float d2=dot(d,d),iv=inversesqrt(d2);s+=uWp[i].w*max(dot(-d,uWn[i].xyz)*iv,0.)*.6/(d2+uWn[i].w);}
  return vec3(1.,.56,.24)*s*NIGHT;
}`;
const GRASS_FS = `
in vec3 vC; in vec3 vW; out vec4 o;
void main(){o=vec4(tone(applyFog(vC,vW)),1.);}`;

// ------------------------------------------------------------------ сосни

// дерево між камерою і домом: 0 лишається, 1 зникає (uMisc: y радіус дому або 0, zw його центр)
const WAY = `float inWay(vec2 p){
  if(uMisc.y<.5) return 0.;
  vec2 d=uMisc.zw-uCam.xz,q=p-uCam.xz;float L=length(d);d/=L;
  float z=dot(q,d),x=abs(q.x*d.y-q.y*d.x);
  return (1.-smoothstep(0.,1.6,x-2.4-uMisc.y*max(z,0.)/L))*smoothstep(-5.,-3.,z)*(1.-smoothstep(L-6.,L-4.,z));
}
`;
const TRUNK_VS = `
layout(location=0) in vec3 aP; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; layout(location=3) in vec2 iC;
#ifndef SHADOW
out vec3 vW; out vec3 vN; out vec3 vT;
#endif
void main(){
  float hide=step(1.5,rectD(uPlot,iC));
  float br=step(1.,iA.w),y=aP.y,H=iB.x,R=iB.y*(1.-.72*y)+.05*exp(-y*22.)*(1.-br);
#ifndef SHADOW
  float k=1.-inWay(iC);R*=k;hide*=step(.01,k);
#endif
  vec3 c=iA.xyz+mix(vec3(iB.z*y*y,H*y,iB.w*y*y),vec3(iB.z*y,H*y*y,iB.w*y),br)+vec3(sin(iA.w*40.+y*5.),0.,cos(iA.w*23.+y*4.))*.12*y;
  c.xz+=sin(uCam.w*.7+iA.w*9.)*.05*y*y;
  vec3 w=c+vec3(aP.x*R,0.,aP.z*R);
#ifdef SHADOW
  gl_Position=hide<.5?vec4(2.,2.,2.,1.):uSVP*vec4(w,1.);gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
  vW=w;vN=normalize(vec3(aP.x,.05,aP.z));vT=vec3(mix(y,.8,br),iA.w,atan(aP.x,aP.z));
  gl_Position=hide<.5?vec4(2.,2.,2.,1.):uVP*vec4(w,1.);
#endif
}`;
const TRUNK_FS = `
in vec3 vW; in vec3 vN; in vec3 vT; out vec4 o;
void main(){
  vec3 N=normalize(vN),V=normalize(uCam.xyz-vW);
  vec4 n=texture(uNoise,vec2(vT.z*.32+vT.y*3.,vW.y*.16)),n2=texture(uNoise,vec2(vT.z*.9,vW.y*.55+vT.y));
  vec3 lo=mix(C3(.40,.33,.27),C3(.24,.195,.16),n.r),hi=mix(C3(.76,.47,.27),C3(.55,.32,.18),n.r);
  vec4 pl=texture(uNoise,vec2(vT.z*.32+vT.y*5.,vW.y*.42));
  vec3 a=mix(lo,hi,smoothstep(.2,.5,vT.x+(n.r-.5)*.3))*(.5+.55*n2.g+.35*pl.a);a*=mix(1.,.72,smoothstep(.6,.4,vT.x)*smoothstep(.6,.3,pl.a));
  N=normalize(N+vec3((n2.r-.5),0.,(n2.g-.5))*.7);
  float ao=mix(.55,1.,smoothstep(0.,1.4,vW.y))*mix(1.,.55,smoothstep(.55,.9,vT.x));
  vec3 c=lit(a,vW,N,V,.95,.02,ao,0.);
  o=vec4(tone(applyFog(c,vW)),1.);
}`;
const TUFT_VS = `
layout(location=0) in vec2 aQ; layout(location=1) in vec4 iA; layout(location=2) in vec4 iB; layout(location=3) in vec2 iC;
out vec2 vU;
#ifndef SHADOW
out vec3 vW; out vec3 vN; flat out vec2 vR; out float vS;
uniform sampler2DShadow uShadow;
#endif
void main(){
  float hide=step(1.5,rectD(uPlot,iC));
  float r=iB.w,an=r*6.2832,c=cos(an),s=sin(an);
  vec2 q=vec2(aQ.x*c-aQ.y*s,aQ.x*s+aQ.y*c)*iA.w;
  vec3 b=iA.xyz;float sw=sin(uCam.w*.8+iC.x+r*3.)*.05+sin(uCam.w*1.7+r*12.)*.018;
  b.x+=sw*b.y*.12;b.z+=sw*b.y*.07;
  vU=aQ*.5+.5;
#ifdef SHADOW
  vec3 w=b+uRight.xyz*q.x*.9+uUp.xyz*q.y*.9;
  gl_Position=hide<.5?vec4(2.,2.,2.,1.):uSVP*vec4(w,1.);gl_Position.xyz=gl_Position.xyz*2.-1.;
#else
  if(b.y>3.){float k=1.-inWay(iC);q*=k;hide*=step(.01,k);} // підлісок низький, він не заважає
  vec3 w=b+uRight.xyz*q.x+uUp.xyz*q.y*.86;
  vW=w;vN=iB.xyz;vR=vec2(r,b.y);
  vec3 sp=(uSVP*vec4(b+iB.xyz*.5,1.)).xyz;
  vS=(sp.x>.002&&sp.y>.002&&sp.x<.998&&sp.y<.998)?texture(uShadow,vec3(sp.xy,sp.z-.004)):1.;
  gl_Position=hide<.5?vec4(2.,2.,2.,1.):uVP*vec4(w,1.);
#endif
}`;
const TUFT_FS = `
in vec2 vU;
uniform sampler2D uTuft;
#ifdef SHADOW
void main(){if(texture(uTuft,vU).a<.42) discard;}
#else
in vec3 vW; in vec3 vN; flat in vec2 vR; in float vS; out vec4 o;
void main(){
  vec4 t=texture(uTuft,vU);
  float a=sat((t.a-.36)/max(fwidth(t.a),.1)+.5);
  if(a<.1) discard;
  float ao=length(vN);vec3 V=normalize(uCam.xyz-vW),N=normalize(vN/ao+(uRight.xyz*(vU.x-.5)+uUp.xyz*(vU.y-.5))*1.5);
  vec3 al=mix(C3(.15,.215,.115),mix(C3(.37,.46,.22),C3(.46,.47,.235),t.g),t.r*t.r*.8+t.r*.2)*(.78+.4*vR.x);
  float nl=sat(dot(N,uSun.xyz)*.6+.4),tl=pow(max(dot(-V,uSun.xyz),0.),4.);
  vec3 amb=mix(uGnd.rgb*.6,uAmb.rgb,sat(N.y*.5+.55));
  vec3 c=al*(uSunC.rgb*(nl*.8+tl*.9)*mix(.2,1.,vS)*(.35+.65*ao)+amb*ao*(.4+.6*t.r));
  o=vec4(tone(applyFog(c,vW)),a);
}
#endif`;

// ------------------------------------------------------------------ постобробка (ПК)

const AO_FS = `
in vec2 vU; out vec4 o; uniform sampler2D uDepth; uniform vec4 uP; // near, far, tan(fov/2)*aspect, tan(fov/2)
uniform vec2 uShift;
float lz(vec2 u){float z=textureLod(uDepth,u,0.).r*2.-1.;return 2.*uP.x*uP.y/(uP.y+uP.x-z*(uP.y-uP.x));}
vec3 vp(vec2 u){float z=lz(u);return vec3(((u*2.-1.)-uShift)*uP.zw*z,-z);}
void main(){
  vec3 p=vp(vU);if(-p.z>70.){o=vec4(1.);return;}
  vec2 px=uScr.zw*2.;
  vec3 r=vp(vU+vec2(px.x,0.)),l=vp(vU-vec2(px.x,0.)),t=vp(vU+vec2(0.,px.y)),b=vp(vU-vec2(0.,px.y));
  vec3 dx=abs(r.z-p.z)<abs(p.z-l.z)?r-p:p-l,dy=abs(t.z-p.z)<abs(p.z-b.z)?t-p:p-b;
  vec3 n=normalize(cross(dx,dy));
  float R=.75,s=0.,a0=ign(gl_FragCoord.xy)*6.2832,rs=R/(-p.z)/uP.w*.5;
  rs=min(rs,.16);
  for(int i=0;i<12;i++){
    float f=(float(i)+.5)/12.,an=a0+float(i)*2.39996;
    vec2 u=vU+vec2(cos(an)*uP.w/uP.z,sin(an))*sqrt(f)*rs;
    vec3 v=vp(u)-p;float d2=dot(v,v),vn=dot(v,n);
    s+=max(0.,vn-.02-.0012*-p.z)/(d2+.03)*step(d2,R*R*2.2);
  }
  float ao=max(0.,1.-s*.105);
  o=vec4(mix(ao,1.,smoothstep(40.,70.,-p.z)),lz(vU)/200.,0.,1.);
}`;
const BLUR_FS = `
in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec2 uD;
void main(){
  vec4 c=texture(uTex,vU);float s=c.r*1.5,w=1.5;
  for(int i=-3;i<=3;i++){if(i==0) continue;vec4 t=texture(uTex,vU+uD*float(i));float k=exp(-abs(t.g-c.g)*320.);s+=t.r*k;w+=k;}
  o=vec4(s/w,c.g,0.,1.);
}`;
const BRIGHT_FS = `
in vec2 vU; out vec4 o; uniform sampler2D uTex;
void main(){vec3 c=texture(uTex,vU).rgb;float l=max(c.r,max(c.g,c.b));float w=smoothstep(.62,1.,l)*smoothstep(-.02,.2,c.r-c.b);o=vec4(c*w,1.);}`;
const GAUSS_FS = `
in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform vec2 uD;
void main(){vec3 s=texture(uTex,vU).rgb*.2;for(int i=1;i<=5;i++){float w=.16*exp(-float(i*i)*.09);s+=(texture(uTex,vU+uD*float(i)).rgb+texture(uTex,vU-uD*float(i)).rgb)*w;}o=vec4(s*1.02,1.);}`;
const COMP_FS = `
in vec2 vU; out vec4 o; uniform sampler2D uTex; uniform sampler2D uAO; uniform sampler2D uGl; uniform vec4 uK; // ao, glow, vignette, grain
void main(){
  vec3 c=texture(uTex,vU).rgb;
  if(uK.x>0.){float a=texture(uAO,vU).r;c*=mix(1.,a,uK.x*(1.-.45*smoothstep(.75,1.,max(c.r,c.g))));}
  if(uK.y>0.) c+=texture(uGl,vU).rgb*uK.y*(1.-c*.7);
  vec2 q=vU-.5;c*=1.-uK.z*dot(q,q)*1.1;
  c+=(ign(gl_FragCoord.xy+fract(uCam.w)*61.)-.5)*uK.w;
  o=vec4(c,1.);
}`;

export function sources(q) {
  const H = HEAD(q), sh = '#define SHADOW\n', RD = 'float rectD(vec4 r,vec2 p){vec2 q=abs(p-r.xy)-r.zw;return length(max(q,0.))+min(max(q.x,q.y),0.);}\n' + WAY;
  const EMPTY = 'void main(){}';
  return {
    box: [H + BOX_VS, H + LIGHT + BOX_FS],
    boxS: [H + sh + BOX_VS, H + EMPTY],
    ball: [H + '#define BALL\n' + BOX_VS, H + LIGHT + BALL_FS],
    glass: [H + GLASS_VS, H + LIGHT + GLASS_FS],
    sky: [H + FULL_VS, H + LIGHT + SKY_FS],
    ground: [H + GROUND_VS, H + LIGHT + LAWN + GROUND_FS],
    grass: [H + SPILL + LAWN + GRASS_VS, H + LIGHT + GRASS_FS],
    trunk: [H + RD + TRUNK_VS, H + LIGHT + TRUNK_FS],
    trunkS: [H + sh + RD + TRUNK_VS, H + EMPTY],
    tuft: [H + RD + TUFT_VS, H + LIGHT + TUFT_FS],
    tuftS: [H + sh + RD + TUFT_VS, H + sh + TUFT_FS],
    ao: [H + FULL_VS, H + AO_FS],
    blur: [H + FULL_VS, H + BLUR_FS],
    bright: [H + FULL_VS, H + BRIGHT_FS],
    gauss: [H + FULL_VS, H + GAUSS_FS],
    comp: [H + FULL_VS, H + COMP_FS],
  };
}
