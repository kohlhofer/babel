// The surfaces, the birds and the sky. Every surface writes two targets: colour
// (alpha = how much haze lies in front of it) and normal + view depth. plate.js
// turns those into an inked, hand-tinted plate.
import * as THREE from 'three';

export const NPL = 8;
export const FAR = 30000;

export const NOISE = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x), mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
`;

const LIGHT_UNIFORMS = /* glsl */ `
uniform vec3 uCam; uniform vec4 uFog; uniform vec3 uAmbS; uniform vec3 uAmbG; uniform vec3 uKeyDir; uniform vec3 uKeyCol;
uniform vec4 uPL[${NPL}]; uniform vec3 uPLc[${NPL}];
uniform mat4 uShM; uniform vec4 uShP; uniform float uMir; uniform highp sampler2DShadow uSh;
uniform float uTime; uniform float uSeed; uniform vec3 uFogUp; uniform vec3 uFogDn; uniform vec3 uSea; uniform vec3 uSeaCol; uniform float uFogH;
uniform vec4 uLamp[2]; uniform vec3 uLampC[2]; uniform vec3 uDay; uniform float uWet; uniform float uSnow; uniform float uFlash; uniform vec3 uGateIn; uniform vec3 uGateOut;
`;

const LIGHT_FN = /* glsl */ `
vec3 fogColor(vec3 P){ float dh=(P.y-uCam.y)/uFogH; return uFog.rgb*mix(mix(vec3(1.),uFogUp,smoothstep(0.,1.,dh)),uFogDn,smoothstep(0.,1.,-dh)); }
vec4 haze(vec3 P, vec3 col){
  float dist=length(P-uCam);
  float fog=1.-exp(-dist*uFog.w);
  vec3 fc=fogColor(P);
  float sea=uSea.y*(1.-smoothstep(uSea.x-uSea.z,uSea.x+uSea.z*.375,P.y));
  fc=mix(fc,uSeaCol,sea); fog=max(fog,sea);
  return vec4(mix(col,fc,fog),fog);
}
// the sun, stopped by whatever stands in its way (uShP: on, texel in metres, texel in uv)
float sunlit(vec3 P, vec3 N){
  float nl=dot(N,uKeyDir);
  if(nl<=0.) return 0.;
  if(uShP.x<.5) return nl;
  // what faces the sun is lifted straight toward it: lifted along N, the foot of a wall comes out on its far side
  float up=smoothstep(.6,.85,nl);
  vec3 q=(uShM*vec4(P+N*uShP.y*(1.2+1.6*(1.-nl))*(1.-up)+uKeyDir*uShP.y*mix(.6,2.,up),1.)).xyz;
  if(min(min(q.x,q.y),min(1.-q.x,1.-q.y))<.002 || q.z>1.) return nl;
  float t=uShP.z*.75, s=0.;
  s+=texture(uSh,vec3(q.xy+vec2(-t,-t),q.z)); s+=texture(uSh,vec3(q.xy+vec2(t,-t),q.z));
  s+=texture(uSh,vec3(q.xy+vec2(-t,t),q.z)); s+=texture(uSh,vec3(q.xy+vec2(t,t),q.z));
  // in doubt it is dark: at the foot of a wall half of what is asked lies outside it, in the sun
  return nl*smoothstep(.55,1.,s*.25);
}
vec3 lighting(vec3 P, vec3 N){
  // what lies under still water is lit like the thing it mirrors
  if(P.y<uMir){ P.y=2.*uMir-P.y; N.y=-N.y; }
  vec3 light = mix(uAmbG,uAmbS,N.y*.5+.5);
  light += (uKeyCol+vec3(1.5,1.8,2.3)*uFlash)*sunlit(P,N)+vec3(.13,.16,.22)*uFlash;
  // a lamp carried by hand: close, warm, and soon used up
  for(int i=0;i<2;i++){ vec3 L=uLamp[i].xyz-P; float d2=dot(L,L), q=max(0.,1.-d2/(uLamp[i].w*uLamp[i].w));
    if(q>0.) light+=uLampC[i]*q*q/(1.+d2*.11)*(max(dot(N,L)*inversesqrt(d2+1e-3),0.)*.88+.12); }
  for(int i=0;i<${NPL};i++){
    float r=uPL[i].w;
    if(r>0.){ vec3 L=uPL[i].xyz-P; float d2=dot(L,L); float att=max(0.,1.-d2/(r*r)); att*=att;
      float nl=dot(N,L)*inversesqrt(d2+1e-4); light+=uPLc[i]*att*(max(nl,0.)*.8+.2); }
  }
  return light;
}
`;

const STONE_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec2 uv; in vec3 color; in vec2 aMat;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
uniform float uTime;
out vec3 vP; out vec3 vN; out vec2 vUv; out vec3 vC; flat out vec2 vM; out float vZ;
void main(){
  vec3 p=position;
  if(aMat.x>3.5 && aMat.x<4.5){
    float k=sin(uTime*.6+p.z*.21+p.y*.13)+sin(uTime*.37+p.x*.17);
    // uv.x: how freely it moves here; a rooted end stays where it is
    k+=.5*sin(uTime*2.3+p.x*1.7+p.z*1.3+uv.y*1.5);
    float free=aMat.y>.5 ? uv.x : 0.;
    p.x+=k*.1*free; p.z+=k*.07*free;
  }
  vP=p; vN=normal; vUv=uv; vC=color; vM=aMat;
  vec4 mv=viewMatrix*modelMatrix*vec4(p,1.);
  vZ=-mv.z;
  gl_Position=projectionMatrix*mv;
}
`;

const STONE_FRAG = /* glsl */ `
precision highp float;
in vec3 vP; in vec3 vN; in vec2 vUv; in vec3 vC; flat in vec2 vM; in float vZ;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
${LIGHT_UNIFORMS}
${NOISE}
${LIGHT_FN}

float masonry(vec2 uv, vec2 cs, float jw, out float tone){
  vec2 q=uv/cs; float row=floor(q.y);
  q.x+=.5*mod(row,2.)+hash21(vec2(row,3.7))*.35;
  vec2 f=fract(q); vec2 id=floor(q);
  vec2 w=fwidth(uv)/cs;
  vec2 dj=min(f,1.-f);
  vec2 j=1.-smoothstep(vec2(0.), vec2(jw*cs.y/cs.x, jw)+w, dj);
  float fade=1.-smoothstep(.2,.6,max(w.x,w.y));
  tone=mix(1., .8+.4*hash21(id), fade);
  return max(j.x,j.y)*fade;
}

// A surface broken into angular pieces of about s metres. x: metres to the nearest
// open crack, y: metres to the edge of what has fallen, z: 1 where the piece still
// holds. keep 0..1 is how much holds; above 1 nothing falls.
float kink(vec2 p){ vec2 i=floor(p), f=p-i;
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x), mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x), f.y); }
float holds(vec2 c, float keep){ return keep>1. ? 1. : step(vnoise(c*.33+13.)*.62+hash21(c+4.7)*.38, keep*.72); }
vec3 fracture(vec2 uv, float s, float keep, float whole){
  vec2 p=uv/s;
  // the breaks kink every hand's breadth or so; they never curve
  p+=(.3*(vec2(kink(uv*1.9),kink(uv*1.9+31.))-.5)+.11*(vec2(kink(uv*6.),kink(uv*6.+17.))-.5))/s;
  vec2 n=floor(p), f=p-n, mg=vec2(0.), mr=vec2(0.); float md=9.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g=vec2(float(i),float(j)), c=n+g, r=g+.12+.76*vec2(hash21(c),hash21(c+57.3))-f; float d=dot(r,r);
    if(d<md){ md=d; mr=r; mg=g; }
  }
  vec2 a=n+mg; float ha=holds(a,keep), ck=9., ed=9.;
  for(int j=-1;j<=1;j++) for(int i=-1;i<=1;i++){
    vec2 g=mg+vec2(float(i),float(j)), c=n+g;
    if(i==0 && j==0) continue;
    vec2 r=g+.12+.76*vec2(hash21(c),hash21(c+57.3))-f, e=r-mr;
    float d=dot(.5*(mr+r),e*inversesqrt(dot(e,e)));
    if(holds(c,keep)!=ha) ed=min(ed,d);
    else if(hash21((a+c)*.5+91.)>whole) ck=min(ck,d);
  }
  return vec3(ck*s,ed*s,ha);
}

// A room is seen from another only through the door between them: where the line
// of sight crosses the plane of the door it has to be inside the opening, and what
// a room built past its own door is nobody else's business.
bool shut(vec3 gate, float side){
  float a=(uCam.z-gate.z)*side, b=(vP.z-gate.z)*side;
  if(a<=.02) return false;
  if(b>=0.) return b>.6;
  vec3 q=mix(uCam,vP,a/(a-b))-gate; return abs(q.x)>6.6 || q.y>18.8 || q.y<-1.;
}
void main(){
  if(shut(uGateIn,1.) || shut(uGateOut,-1.)) discard;
  int m=int(vM.x+.5);
  vec3 alb=vC; vec3 emis=vec3(0.);
  vec3 N=normalize(vN);
  float wall=1.-abs(N.y);
  vec2 fw=fwidth(vUv);
  float mpp=max(fw.x,fw.y);

  if(m==0 || m==5){
    float t1,t2;
    float ms = (m==0 && vM.y>0.) ? vM.y : 1.;
    float j1=masonry(vUv, vec2(2.6,1.1)*ms, .06, t1);
    float j2=masonry(vUv+17., vec2(15.,6.6), .025, t2);
    alb*=t1*mix(1.,t2,.5);
    alb*=1.-.5*j1; alb*=1.-.4*j2;
    float wth=vnoise(vUv*.03)*.6+vnoise(vUv*.19)*.4;
    alb*=.74+.5*wth;
    // rain has run down it for a very long time
    alb*=1.-wall*.42*smoothstep(.48,.85,vnoise(vec2(vUv.x*.5, vUv.y*.025)));
    float near=1.-smoothstep(.07,.3,mpp);
    // what is left of the plaster: it let go piece by piece along its own cracks
    float zone=smoothstep(.44,.6,vnoise(vUv*vec2(.042,.055)+uSeed*3.1+31.))*wall;
    if(wall>.6 && zone>.02){
      // too far off to see an edge, only roughly where it holds
      vec3 fr=near>.01 ? fracture(vUv,1.7,zone,.5) : vec3(9.,9.,1.-smoothstep(-.12,.12,vnoise(vUv*.194+13.)*.62+.19-zone*.72));
      float ed=mpp*.9+.004;
      vec3 pc=mix(vC,vec3(dot(vC,vec3(.34))),.35)*1.12+.045;
      pc*=.8+.3*vnoise(vUv*.22+9.)+.08*vnoise(vUv*2.3);
      pc*=1.-.34*smoothstep(.5,.85,vnoise(vec2(vUv.x*.6, vUv.y*.03)+5.));
      // hairlines in what still holds, and the broken lip round it
      pc*=1.-.5*near*(1.-smoothstep(.006,.012+ed,fr.x));
      pc=mix(pc,pc*1.22,near*(1.-smoothstep(.05,.06+ed,fr.y)));
      // the stone behind sits back in the shade of that lip
      vec3 st=alb*(1.-.42*(1.-smoothstep(.02,.2,fr.y))*near);
      alb=mix(st,pc,fr.z);
      alb*=1.-.8*near*(1.-smoothstep(.008,.014+ed,fr.y));
    }
    // the building has settled: long breaks, straight from corner to corner
    float cz=smoothstep(.5,.62,vnoise(vUv*.04+60.+uSeed));
    if(cz>.01 && near>.01){
      vec3 bk=fracture(vUv+vec2(3.,11.),5.5,2.,.64);
      float cwid=.05*cz*vnoise(vUv*.9+70.);
      alb*=1.-.82*near*smoothstep(0.,.012,cwid)*(1.-smoothstep(cwid*.6,cwid+mpp*.9,bk.x));
    }
    // moss where water stands
    float ms2=smoothstep(.55,.8,vnoise(vP.xz*.16+3.)*.6+vnoise(vP.xz*.9)*.4)*smoothstep(.5,.9,N.y);
    alb=mix(alb,vec3(.17,.2,.1),ms2*.6);
  }
  if(m==5){
    float B=vM.y; vec2 cs=vec2(B,B*1.6);
    vec2 q=vUv/cs; vec2 id=floor(q); vec2 f=fract(q);
    vec2 pp=vec2((f.x-.5)*cs.x, f.y*cs.y);
    float hw=.3*cs.x, sill=.16*cs.y, spring=.56*cs.y;
    float d = pp.y<spring ? max(abs(pp.x)-hw, sill-pp.y) : length(vec2(pp.x,pp.y-spring))-hw;
    float aa=mpp*1.2+.001;
    float h=hash21(id+uSeed);
    float open=step(.14,h);
    float inside=(1.-smoothstep(-aa,aa,d))*open;
    float fadeA=1.-smoothstep(.08,.28,aa/cs.x);
    float rev=smoothstep(hw*.5,hw,pp.x);
    float inner = pp.y<spring ? max(abs(pp.x)-hw*.62, sill+cs.y*.02-pp.y) : length(vec2(pp.x,pp.y-spring))-hw*.62;
    float deep=1.-smoothstep(-aa,aa,inner);
    vec3 rec=alb*mix(.5,.8,rev);
    rec=mix(rec, alb*.07, deep);
    alb=mix(alb, rec, inside*fadeA);
    alb*=mix(1., .84, (1.-fadeA)*open);
    float cb=1.-smoothstep(0., .035+aa/cs.y, f.y);
    alb*=1.-.4*cb*fadeA;
    float cb2=smoothstep(.035,.04+aa/cs.y,f.y)*(1.-smoothstep(.06,.065+aa/cs.y,f.y));
    alb*=1.+.18*cb2*fadeA;
    float pl=1.-smoothstep(.05,.055+aa/cs.x, min(f.x,1.-f.x));
    alb*=1.+.14*pl*fadeA;
    vec2 G=q/vec2(4.,3.); vec2 F=fract(G); vec2 gw=fwidth(vUv)/(cs*vec2(4.,3.));
    float fadeG=1.-smoothstep(.1,.3,max(gw.x,gw.y));
    vec2 gd=min(F,1.-F);
    float gl=1.-smoothstep(.012,.014+gw.x,gd.x);
    float gh=1.-smoothstep(.014,.016+gw.y,gd.y);
    alb*=1.-.3*max(gl,gh)*fadeG;
  }
  if(m==2){
    if(wall>.5){
      vec2 cs=vec2(2.4,3.1); vec2 q=vUv/cs; vec2 id=floor(q), f=fract(q);
      float ax=fw.x/cs.x, ay=fw.y/cs.y;
      float wx=smoothstep(.3-ax,.3+ax,f.x)*(1.-smoothstep(.7-ax,.7+ax,f.x));
      float wy=smoothstep(.32-ay,.32+ay,f.y)*(1.-smoothstep(.74-ay,.74+ay,f.y));
      float win=wx*wy; float h=hash21(id+vM.y*17.3);
      float fadeB=1.-smoothstep(.3,.9,max(ax,ay));
      alb=mix(alb, alb*mix(.06,.5,step(.86,h)), win*fadeB);
    }
    alb*=.82+.36*vnoise(vUv*.45);
  }
  if(m==3){
    float pw=.32; float pid=floor(vUv.y/pw); float pf=fract(vUv.y/pw);
    float fd=1.-smoothstep(.2,.6,fw.y/pw);
    alb*=mix(1., .78+.4*hash21(vec2(pid,1.)), fd);
    alb*=1.-.45*(1.-smoothstep(0.,.1+fw.y/pw,min(pf,1.-pf)))*fd;
  }
  if(m==4){ alb*=.74+.52*vnoise(vP.xz*.9+vP.y*.7); }
  if(m==10){
    // bark: furrows that run up the limb and wander
    float fd=1.-smoothstep(.03,.12,mpp), b=vnoise(vec2(vUv.x*13.+1.6*vnoise(vUv*vec2(2.,1.3)),vUv.y*1.5));
    alb*=mix(.92,1.12-.5*smoothstep(.5,.78,b),fd);
    alb=mix(alb,vec3(.2,.23,.12),.4*smoothstep(.5,.8,vnoise(vP.xz*.8+vP.y*.45)));
  }
  if(m==11){
    // cloth: bleached above, stained from the hem up
    alb*=.86+.26*vnoise(vP.xz*.7+vP.y*.5);
    alb*=1.-.34*smoothstep(.35,1.,vUv.y+.35*(vnoise(vec2(vUv.x*1.6,vUv.y*2.))-.5));
  }
  if(m==6){ emis=vC*vM.y*(uDay+vec3(.8,.95,1.2)*uFlash); alb=vec3(0.); }
  if(m==7){
    float fd=1.-smoothstep(.2,.6,fw.y/.7);
    alb*=mix(1., .72+.34*fract(vUv.y/.7), fd);
  }
  if(m==9){
    float sw=vM.y; float fd=1.-smoothstep(.2,.6,fw.y/sw);
    alb*=mix(.9, .68+.44*smoothstep(0.,.6,fract(vUv.y/sw)), fd);
  }

  // rain lies in the hollows of whatever faces up
  float pool=0.;
  if(uWet>0. && m!=8 && m!=4 && N.y>.6){
    pool=uWet*smoothstep(.36,.62,vnoise(vP.xz*.55+uSeed)*.65+vnoise(vP.xz*2.1)*.35);
    pool*=smoothstep(0.,.3,sunlit(vP,vec3(0.,1.,0.))); // only where it can get in
    alb*=1.-.3*uWet-.35*pool;
  }
  // snow lies wherever it was let in
  if(uSnow>0. && m!=8 && N.y>.35){
    float in0=smoothstep(.0,.25,sunlit(vP,vec3(0.,1.,0.)));
    float deep=smoothstep(.3,.62,vnoise(vP.xz*.31+uSeed)*.6+vnoise(vP.xz*1.7)*.4+.25*(N.y-.6)+.22*in0);
    alb=mix(alb,vec3(.86,.9,.96),deep*in0*smoothstep(.35,.7,N.y)*uSnow*.92);
  }
  vec3 col=alb*lighting(vP,N)+emis;
  // leaves, blades and thin cloth let some of the sun through
  if((m==4 && vM.y>.5) || m==11) col+=alb*uKeyCol*sunlit(vP,-N)*(m==4 ? vec3(.5,.55,.2) : vec3(.36,.32,.26));
  if(pool>0.){
    vec3 V=normalize(uCam-vP); vec2 rp=vec2(vnoise(vP.xz*9.+uTime*2.3),vnoise(vP.xz*9.-uTime*2.1))-.5;
    vec3 Nw=normalize(vec3(rp.x*.14,1.,rp.y*.14)), Rf=reflect(-V,Nw);
    float fr=.04+.96*pow(1.-max(dot(V,Nw),0.),4.);
    col=mix(col,uAmbS*.7+uFog.rgb*.45*smoothstep(-.1,.8,1.-Rf.y),fr*pool*.75);
    col+=uKeyCol*pow(max(dot(Rf,uKeyDir),0.),90.)*pool*1.4;
    for(int i=0;i<2;i++){ vec3 L=uLamp[i].xyz-vP; float d2=dot(L,L); col+=uLampC[i]*pow(max(dot(Rf,L*inversesqrt(d2+1e-3)),0.),60.)*pool*2.2/(1.+d2*.06); }
  }
  if(m==8){
    vec3 V=normalize(uCam-vP);
    float rip=vnoise(vP.xz*.35+uTime*.12)+.5*vnoise(vP.xz*1.3-uTime*.2);
    float fres=pow(1.-max(V.y,0.),3.);
    col=vC*(uAmbS+uAmbG)*.5+(uAmbS*1.1+uKeyCol*.07)*fres*(.5+.6*rip);
    for(int i=0;i<${NPL};i++){ if(uPL[i].w>0.){ vec3 L=uPL[i].xyz-vP; vec3 R=reflect(-V,normalize(vec3((rip-.75)*.25,1.,(rip-.75)*.2)));
      float s=pow(max(dot(R,normalize(L)),0.),40.); float d2=dot(L,L); float att=max(0.,1.-d2/(uPL[i].w*uPL[i].w*6.)); col+=uPLc[i]*s*att*.6; } }
    { vec3 R=reflect(-V,normalize(vec3((rip-.75)*.3,1.,(rip-.62)*.3)));
      for(int i=0;i<2;i++){ vec3 L=uLamp[i].xyz-vP; float d2=dot(L,L); col+=uLampC[i]*pow(max(dot(R,L*inversesqrt(d2+1e-3)),0.),70.)*1.6/(1.+d2*.01); }
      col+=uKeyCol*pow(max(dot(R,uKeyDir),0.),120.)*sunlit(vP,vec3(0.,1.,0.))*2.; }
#ifndef WATER
    col*=.35; // a puddle has only the walls to show
#endif
  }
  o0=haze(vP,col);
  // the length of the normal tells the plate how to draw this: 1 stone, 1.5 bark and
  // cloth, 2 leaves in a mass, 7 single blades and tendrils: so far up that
  // a pixel they only graze still counts as theirs
  o1=vec4(N*(m>=10 ? 1.5 : m==4 ? (vM.y>1.5 ? 7. : 1.+vM.y) : 1.),vZ);
#ifdef WATER
  o0.a=.56; o1=vec4(0.,1.,0.,vZ);
#endif
}
`;

export function lightUniforms(shared) {
  const u = {
    uCam: { value: new THREE.Vector3() },
    uFog: { value: new THREE.Vector4(0.5, 0.5, 0.5, 0.001) },
    uAmbS: { value: new THREE.Vector3(0.3, 0.3, 0.3) },
    uAmbG: { value: new THREE.Vector3(0.1, 0.1, 0.1) },
    uKeyDir: { value: new THREE.Vector3(0, 1, 0) },
    uKeyCol: { value: new THREE.Vector3(0, 0, 0) },
    uPL: { value: Array.from({ length: NPL }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uPLc: { value: Array.from({ length: NPL }, () => new THREE.Vector3()) },
    uShM: { value: new THREE.Matrix4() },
    uShP: { value: new THREE.Vector4(0, 1, 0, 0) },
    uSh: { value: null },
    uMir: { value: -1e9 },
    uTime: shared.uTime,
    uSeed: { value: 0 },
    uFogUp: { value: new THREE.Vector3(1, 1, 1) },
    uFogDn: { value: new THREE.Vector3(1, 1, 1) },
    uSea: { value: new THREE.Vector3(0, 0, 320) },
    uFogH: { value: 1100 },
    uSeaCol: { value: new THREE.Vector3(1, 1, 1) },
    uLamp: { value: [0, 1].map(() => new THREE.Vector4(0, 0, 0, 1)) },
    uLampC: { value: [0, 1].map(() => new THREE.Vector3()) },
    uDay: { value: new THREE.Vector3(1, 1, 1) },
    uWet: { value: 0 },
    uSnow: { value: 0 },
    uGateIn: { value: new THREE.Vector3(0, 0, 0) },
    uGateOut: { value: new THREE.Vector3(0, 0, -1e6) },
    uFlash: shared.uFlash || { value: 0 },
  };
  return u;
}

export function stoneMaterial(uniforms, water = false) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: STONE_VERT,
    fragmentShader: STONE_FRAG,
    uniforms,
    defines: water ? { WATER: 1 } : {},
    alphaToCoverage: water,
  });
}

// ---------------------------------------------------------------- birds
const BIRD_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 iC; in vec4 iPar;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
uniform float uTime; uniform float uStartle;
out vec3 vP; out float vZ;
void main(){
  float a=uTime*iPar.y+iPar.x;
  float r=iC.w*(1.+.25*sin(a*.37+iPar.z))*(1.+uStartle*(.5+.8*fract(iPar.z*7.3)));
  vec3 c=iC.xyz+vec3(cos(a)*r, sin(a*.53+iPar.z)*iPar.w+uStartle*(5.+9.*fract(iPar.x*3.7)), sin(a)*r);
  vec3 fwd=normalize(vec3(-sin(a),0.,cos(a)))*sign(iPar.y);
  vec3 rt=vec3(fwd.z,0.,-fwd.x);
  float flap=sin(uTime*(9.+fract(iPar.x*5.1)*3.)+iPar.x*20.)*(.7+.35*uStartle);
  vec3 lp=position;
  lp.y+=abs(lp.x)*flap;
  vec3 p=c+rt*lp.x+vec3(0.,1.,0.)*lp.y+fwd*lp.z;
  vP=p;
  vec4 mv=viewMatrix*modelMatrix*vec4(p,1.);
  vZ=-mv.z;
  gl_Position=projectionMatrix*mv;
}
`;
const BIRD_FRAG = /* glsl */ `
precision highp float;
in vec3 vP; in float vZ;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec3 uCam; uniform vec4 uFog;
void main(){
  float dist=length(vP-uCam);
  float fog=1.-exp(-dist*uFog.w);
  o0=vec4(mix(vec3(.05,.045,.04),uFog.rgb,fog),fog); o1=vec4(0.,1.,0.,vZ);
}
`;
export function birdMaterial(uniforms) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BIRD_VERT,
    fragmentShader: BIRD_FRAG,
    uniforms,
    side: THREE.DoubleSide,
  });
}

// ---------------------------------------------------------------- sky
const SKY_VERT = /* glsl */ `
precision highp float;
in vec3 position;
uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
out vec3 vDir;
void main(){ vDir=position; vec4 p=projectionMatrix*vec4(mat3(viewMatrix)*position,1.); gl_Position=p.xyww; }
`;
const SKY_FRAG = /* glsl */ `
precision highp float;
in vec3 vDir;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec3 uZen; uniform vec3 uHor; uniform vec3 uSunDir; uniform vec3 uSunCol;
uniform float uOn; uniform vec3 uCloud; uniform vec3 uCloudSh; uniform float uSeaH; uniform vec2 uCamXZ; uniform float uTime; uniform float uCover;
uniform vec3 uTint; uniform float uNight; uniform float uFlash; uniform float uLevel; uniform float uWetSky;
${NOISE}
void main(){
  if(uOn<.5){ o0=vec4(.03,.025,.02,1.); o1=vec4(0.,0.,0.,1e5); return; }
  vec3 dir=normalize(vDir); float h=dir.y;
  vec3 col=mix(uHor,uZen,pow(max(h,0.),.42));
  float sd=max(dot(dir,uSunDir),0.), day=1.-uNight;
  // the sun is the brightest thing there is; at night the same place holds the moon
  vec3 disc=mix(vec3(.75,.85,1.)*9.,uSunCol*16.,day);
  float glow=pow(sd,9.)*.2+pow(sd,60.)*.55+pow(sd,700.)*2.6, bare=1.-uWetSky;
  col*=uTint;
  if(uNight>.01 && h>0.){
    // stars, each in its own small cell of the dome
    vec2 g=vec2(atan(dir.z,dir.x)*70.,h*150.); vec2 c=floor(g), f=fract(g)-.5; float r=hash21(c);
    vec2 o=vec2(hash21(c+3.1),hash21(c+7.7))*.6-.3; float tw=.7+.3*sin(uTime*(1.+r*3.)+r*40.);
    col+=vec3(.8,.88,1.)*smoothstep(.16,.0,length(f-o))*step(.8,r)*(.25+2.2*pow(fract(r*57.),6.))*tw*uNight*smoothstep(.02,.3,h);
  }
  float dm=smoothstep(mix(.99985,.99955,uNight),mix(.99995,.9997,uNight),dot(dir,uSunDir));
  col+=(uSunCol*glow*mix(.25,1.,day)+disc*dm)*mix(vec3(.5,.65,1.),vec3(1.),day)*bare;
  if(h>.0){
    vec2 p=dir.xz/(h+.12)*1.3+vec2(uTime*.006,uTime*.0025)+uCamXZ*.00002;
    vec2 wq=vec2(fbm(p*.7),fbm(p*.7+5.2)); p+=wq*.9;
    float c=fbm(p)*.72+fbm(p*2.7+3.)*.28;
    // the side of a cloud that is turned to the sun
    float to=fbm(p+normalize(uSunDir.xz/(uSunDir.y+.25)-dir.xz/(h+.12)+1e-3)*.22);
    float cov=smoothstep(uCover,uCover+.2,c), lit=clamp(.5+(c-to)*5.5,0.,1.);
    vec3 cc=mix(uCloudSh*.55,uCloud*1.4,lit*(1.-.55*smoothstep(uCover+.1,uCover+.42,c)))*uTint;
    cc+=uSunCol*(pow(sd,6.)*.55*(1.-smoothstep(uCover,uCover+.3,c)))*mix(vec3(.12,.16,.26),vec3(1.),day);
    col=mix(col,cc,cov*smoothstep(0.,.1,h)*.94);
  } else {
    float tt=uSeaH/(-h+.0005);
    vec2 p=(uCamXZ+dir.xz*tt)/2600.+vec2(uTime*.0015,0.);
    float c=fbm(p), c2=fbm(p*3.1+9.), to=fbm(p+normalize(uSunDir.xz+1e-3)*.12);
    vec3 sea=mix(uCloudSh*.7,uCloud*1.15,clamp(.45+(c-to)*3.+(c2-.5)*.7,0.,1.))*uTint;
    sea+=uSunCol*.3*pow(max(dot(normalize(dir.xz),normalize(uSunDir.xz)),0.),6.)*smoothstep(.45,.75,c2)*day;
    col=mix(sea,uHor*uTint,1.-exp(-tt/14000.));
  }
  col=col*uLevel+vec3(.5,.6,.85)*uFlash*(.4+.6*smoothstep(-.1,.7,h));
  o0=vec4(col,1.); o1=vec4(0.,0.,0.,1e5);
}
`;
export function skyMaterial(shared) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: SKY_VERT,
    fragmentShader: SKY_FRAG,
    uniforms: {
      uZen: { value: new THREE.Vector3(0.25, 0.4, 0.62) },
      uHor: { value: new THREE.Vector3(0.82, 0.8, 0.72) },
      uSunDir: { value: new THREE.Vector3(0.6, 0.4, -0.3).normalize() },
      uSunCol: { value: new THREE.Vector3(1.0, 0.85, 0.6) },
      uCloud: { value: new THREE.Vector3(0.95, 0.92, 0.85) },
      uCloudSh: { value: new THREE.Vector3(0.6, 0.62, 0.66) },
      uSeaH: { value: 1500 },
      uCamXZ: { value: new THREE.Vector2() },
      uCover: { value: 0.45 },
      uTint: { value: new THREE.Vector3(1, 1, 1) },
      uNight: { value: 0 },
      uLevel: { value: 0.62 },
      uWetSky: { value: 0 },
      uFlash: shared.uFlash || { value: 0 },
      uTime: shared.uTime,
    },
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
}

