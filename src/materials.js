// All shaders. Every surface writes two targets: colour (alpha = how much
// haze lies in front of it) and normal + view depth. The composite pass turns
// those into an inked, hand-tinted plate.
import * as THREE from 'three';

export const NPL = 8;
export const NSP = 3;
export const FAR = 30000;

const NOISE = /* glsl */ `
float hash21(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float vnoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash21(i),hash21(i+vec2(1.,0.)),f.x), mix(hash21(i+vec2(0.,1.)),hash21(i+vec2(1.,1.)),f.x), f.y); }
float fbm(vec2 p){ float a=.5, s=0.; for(int i=0;i<5;i++){ s+=a*vnoise(p); p=p*2.03+vec2(17.1,9.2); a*=.5; } return s; }
`;

const LIGHT_UNIFORMS = /* glsl */ `
uniform vec3 uCam; uniform vec4 uFog; uniform vec3 uAmbS; uniform vec3 uAmbG; uniform vec3 uKeyDir; uniform vec3 uKeyCol;
uniform vec4 uPL[${NPL}]; uniform vec3 uPLc[${NPL}];
uniform vec4 uSpA[${NSP}]; uniform vec4 uSpD[${NSP}]; uniform vec3 uSpC[${NSP}];
uniform float uTime; uniform float uSeed; uniform vec3 uFogUp; uniform vec3 uFogDn; uniform vec2 uSea; uniform vec3 uSeaCol;
`;

const LIGHT_FN = /* glsl */ `
vec3 fogColor(vec3 P){ float dh=(P.y-uCam.y)/1100.; return uFog.rgb*mix(mix(vec3(1.),uFogUp,smoothstep(0.,1.,dh)),uFogDn,smoothstep(0.,1.,-dh)); }
vec4 haze(vec3 P, vec3 col){
  float dist=length(P-uCam);
  float fog=1.-exp(-dist*uFog.w);
  vec3 fc=fogColor(P);
  float sea=uSea.y*(1.-smoothstep(uSea.x-320.,uSea.x+120.,P.y));
  fc=mix(fc,uSeaCol,sea); fog=max(fog,sea);
  return vec4(mix(col,fc,fog),fog);
}
vec3 lighting(vec3 P, vec3 N){
  vec3 light = mix(uAmbG,uAmbS,N.y*.5+.5);
  light += uKeyCol*max(dot(N,uKeyDir),0.);
  for(int i=0;i<${NPL};i++){
    float r=uPL[i].w;
    if(r>0.){ vec3 L=uPL[i].xyz-P; float d2=dot(L,L); float att=max(0.,1.-d2/(r*r)); att*=att;
      float nl=dot(N,L)*inversesqrt(d2+1e-4); light+=uPLc[i]*att*(max(nl,0.)*.8+.2); }
  }
  for(int i=0;i<${NSP};i++){
    if(uSpD[i].w>0.){ vec3 rel=P-uSpA[i].xyz; float h=dot(rel,uSpD[i].xyz); float rr=length(rel-h*uSpD[i].xyz);
      float R=uSpA[i].w+h*uSpD[i].w; float inb=(1.-smoothstep(R*.65,R,rr))*step(0.,h);
      light+=uSpC[i]*inb*(max(dot(N,-uSpD[i].xyz),0.)*.85+.15); }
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
    p.x+=k*.12; p.z+=k*.08;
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

void main(){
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
    alb*=1.-wall*.28*smoothstep(.5,.9,vnoise(vec2(vUv.x*.5, vUv.y*.025)));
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
    rec=mix(rec, alb*.16, deep);
    alb=mix(alb, rec, inside*fadeA);
    alb*=mix(1., .84, (1.-fadeA)*open);
    float lit=step(.9,h)*step(0.,uSeed);
    float flick=.75+.25*sin(uTime*(1.5+h*3.)+h*40.);
    emis+=vec3(1.,.58,.22)*1.5*lit*deep*inside*fadeA*flick*smoothstep(spring+hw, sill, pp.y);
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
      float lit=step(.6,h);
      alb=mix(alb, alb*.22, win*fadeB);
      emis+=vec3(1.,.6,.26)*(1.+.8*h)*lit*win*mix(.5,1.,fadeB)*(.82+.18*sin(uTime*2.+h*50.));
    }
    alb*=.82+.36*vnoise(vUv*.45);
  }
  if(m==3){
    float pw=.32; float pid=floor(vUv.y/pw); float pf=fract(vUv.y/pw);
    float fd=1.-smoothstep(.2,.6,fw.y/pw);
    alb*=mix(1., .78+.4*hash21(vec2(pid,1.)), fd);
    alb*=1.-.45*(1.-smoothstep(0.,.1+fw.y/pw,min(pf,1.-pf)))*fd;
  }
  if(m==4){ alb*=.62+.76*vnoise(vP.xz*.9+vP.y*.7); }
  if(m==6){ emis=vC*vM.y; alb=vec3(0.); }
  if(m==7){
    float fd=1.-smoothstep(.2,.6,fw.y/.7);
    alb*=mix(1., .72+.34*fract(vUv.y/.7), fd);
  }
  if(m==9){
    float sw=vM.y; float fd=1.-smoothstep(.2,.6,fw.y/sw);
    alb*=mix(.9, .68+.44*smoothstep(0.,.6,fract(vUv.y/sw)), fd);
  }

  vec3 col=alb*lighting(vP,N)+emis;
  if(m==8){
    vec3 V=normalize(uCam-vP);
    float rip=vnoise(vP.xz*.35+uTime*.12)+.5*vnoise(vP.xz*1.3-uTime*.2);
    float fres=pow(1.-max(V.y,0.),3.);
    col=vC*(uAmbS+uAmbG)*.5+(uAmbS*1.6+uKeyCol*.4)*fres*(.7+.4*rip);
    for(int i=0;i<${NPL};i++){ if(uPL[i].w>0.){ vec3 L=uPL[i].xyz-vP; vec3 R=reflect(-V,normalize(vec3((rip-.75)*.25,1.,(rip-.75)*.2)));
      float s=pow(max(dot(R,normalize(L)),0.),40.); float d2=dot(L,L); float att=max(0.,1.-d2/(uPL[i].w*uPL[i].w*6.)); col+=uPLc[i]*s*att*.6; } }
  }
  o0=haze(vP,col);
  o1=vec4(N,vZ);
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
    uSpA: { value: Array.from({ length: NSP }, () => new THREE.Vector4(0, 0, 0, 0)) },
    uSpD: { value: Array.from({ length: NSP }, () => new THREE.Vector4(0, -1, 0, 0)) },
    uSpC: { value: Array.from({ length: NSP }, () => new THREE.Vector3()) },
    uTime: shared.uTime,
    uSeed: { value: 0 },
    uFogUp: { value: new THREE.Vector3(1, 1, 1) },
    uFogDn: { value: new THREE.Vector3(1, 1, 1) },
    uSea: { value: new THREE.Vector2(0, 0) },
    uSeaCol: { value: new THREE.Vector3(1, 1, 1) },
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

// ---------------------------------------------------------------- people
const PEOPLE_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in float aPart;
in vec3 iA; in vec3 iB; in vec3 iUp; in vec4 iPar;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
uniform float uTime;
out vec3 vP; out vec3 vN; out vec3 vC; out float vZ; out float vE;
void main(){
  vec3 ab=iB-iA; float len=max(length(ab),.01);
  float T=len/max(iPar.y,.01);
  float ph=uTime/T*.5+iPar.x; float f=fract(ph); float tri=1.-abs(f*2.-1.);
  float dirS = f<.5 ? 1. : -1.;
  if(iPar.y<.02){ tri=fract(iPar.x*7.); dirS=1.; }
  vec3 fwd=ab/len*dirS; vec3 up=iUp; vec3 rt=normalize(cross(fwd,up)); vec3 f2=cross(up,rt);
  vec3 base=iA+ab*tri;
  float lantern=step(.5,aPart);
  float has=step(.78,fract(iPar.w*13.7));
  vec3 lp=position*iPar.z*mix(1.,has,lantern);
  float stride=uTime*iPar.y*2.4+iPar.x*30.;
  lp.y+=abs(sin(stride))*.05*step(.02,iPar.y);
  vec3 p=base+rt*lp.x+up*lp.y-f2*lp.z;
  vP=p; vN=rt*normal.x+up*normal.y-f2*normal.z;
  float t=fract(iPar.w*5.3);
  vec3 cloak=mix(vec3(.09,.075,.06), vec3(.3,.1,.07), step(.82,t));
  cloak=mix(cloak, vec3(.12,.15,.2), step(.6,t)*(1.-step(.82,t)));
  cloak=mix(cloak, vec3(.36,.3,.2), step(.93,t));
  vC=mix(cloak, vec3(1.,.62,.25), lantern); vE=lantern;
  vec4 mv=viewMatrix*modelMatrix*vec4(p,1.);
  vZ=-mv.z;
  gl_Position=projectionMatrix*mv;
}
`;
const PEOPLE_FRAG = /* glsl */ `
precision highp float;
in vec3 vP; in vec3 vN; in vec3 vC; in float vZ; in float vE;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
${LIGHT_UNIFORMS}
${LIGHT_FN}
void main(){
  vec3 N=normalize(vN);
  vec3 col=mix(vC*lighting(vP,N), vC*2.5, vE);
  o0=haze(vP,col); o1=vec4(N,vZ);
}
`;
export function peopleMaterial(uniforms) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: PEOPLE_VERT,
    fragmentShader: PEOPLE_FRAG,
    uniforms,
  });
}

// ---------------------------------------------------------------- birds
const BIRD_VERT = /* glsl */ `
precision highp float;
in vec3 position;
in vec4 iC; in vec4 iPar;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
uniform float uTime;
out vec3 vP; out float vZ;
void main(){
  float a=uTime*iPar.y+iPar.x;
  float r=iC.w*(1.+.25*sin(a*.37+iPar.z));
  vec3 c=iC.xyz+vec3(cos(a)*r, sin(a*.53+iPar.z)*iPar.w, sin(a)*r);
  vec3 fwd=normalize(vec3(-sin(a),0.,cos(a)))*sign(iPar.y);
  vec3 rt=vec3(fwd.z,0.,-fwd.x);
  float flap=sin(uTime*9.+iPar.x*20.)*.7;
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

// ---------------------------------------------------------------- glows
const GLOW_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec4 color;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
uniform vec3 uCam; uniform vec4 uFog; uniform float uProj; uniform float uTime;
out vec3 vCol;
void main(){
  vec4 mv=viewMatrix*modelMatrix*vec4(position,1.);
  mv.z+=min(.6,-mv.z*.02);
  float d=-mv.z; float s=color.a*uProj/max(d,.1);
  float k=1.; if(s<2.5){ k=s*s/6.25; s=2.5; }
  gl_PointSize=min(s,300.);
  float tw=.78+.22*sin(uTime*(1.7+fract(position.x*7.3)*3.)+position.z*13.+position.y*5.);
  vCol=color.rgb*k*tw*exp(-length(position-uCam)*uFog.w*.6);
  gl_Position=projectionMatrix*mv;
}
`;
const GLOW_FRAG = /* glsl */ `
precision highp float;
in vec3 vCol;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  vec2 q=gl_PointCoord*2.-1.; float r=dot(q,q);
  float a=(exp(-r*6.)*.55+exp(-r*60.)*1.6)*(1.-smoothstep(.7,1.,r));
  o0=vec4(vCol*a,0.); o1=vec4(0.);
}
`;
const ADDITIVE = {
  blending: THREE.CustomBlending,
  blendEquation: THREE.AddEquation,
  blendSrc: THREE.OneFactor,
  blendDst: THREE.OneFactor,
  blendSrcAlpha: THREE.ZeroFactor,
  blendDstAlpha: THREE.OneFactor,
  depthWrite: false,
  transparent: true,
};
export function glowMaterial(uniforms, shared) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: GLOW_VERT,
    fragmentShader: GLOW_FRAG,
    uniforms: { uCam: uniforms.uCam, uFog: uniforms.uFog, uProj: shared.uProj, uTime: shared.uTime },
    ...ADDITIVE,
  });
}

// ---------------------------------------------------------------- light shafts
const BEAM_VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec3 normal; in vec4 color;
uniform mat4 modelMatrix; uniform mat4 viewMatrix; uniform mat4 projectionMatrix;
out vec3 vP; out vec3 vN; out vec4 vC;
void main(){ vP=position; vN=normal; vC=color; gl_Position=projectionMatrix*viewMatrix*modelMatrix*vec4(position,1.); }
`;
const BEAM_FRAG = /* glsl */ `
precision highp float;
in vec3 vP; in vec3 vN; in vec4 vC;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
uniform vec3 uCam; uniform vec4 uFog;
void main(){
  vec3 V=normalize(uCam-vP);
  float f=abs(dot(normalize(vN),V));
  float a=f*f*vC.a*exp(-length(vP-uCam)*uFog.w*.5);
  o0=vec4(vC.rgb*a,0.); o1=vec4(0.);
}
`;
export function beamMaterial(uniforms) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: BEAM_VERT,
    fragmentShader: BEAM_FRAG,
    uniforms: { uCam: uniforms.uCam, uFog: uniforms.uFog },
    side: THREE.DoubleSide,
    ...ADDITIVE,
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
${NOISE}
void main(){
  if(uOn<.5){ o0=vec4(.03,.025,.02,1.); o1=vec4(0.,0.,0.,1e5); return; }
  vec3 dir=normalize(vDir); float h=dir.y;
  vec3 col=mix(uHor,uZen,pow(max(h,0.),.5));
  float sd=max(dot(dir,uSunDir),0.);
  col+=uSunCol*(pow(sd,400.)*5.+pow(sd,10.)*.3);
  if(h>.0){
    vec2 p=dir.xz/(h+.12)*1.3+vec2(uTime*.004,uTime*.0017)+uCamXZ*.00002;
    float c=fbm(p); float c2=fbm(p*2.7+3.);
    float cov=smoothstep(uCover,uCover+.28,c*.75+c2*.25);
    vec3 cc=mix(uCloudSh,uCloud,smoothstep(.35,.8,c2+sd*.3));
    col=mix(col,cc,cov*smoothstep(0.,.12,h)*.9);
  } else {
    float tt=uSeaH/(-h+.0005);
    vec2 p=(uCamXZ+dir.xz*tt)/2600.+vec2(uTime*.0015,0.);
    float c=fbm(p); float c2=fbm(p*3.1+9.);
    vec3 sea=mix(uCloudSh,uCloud,smoothstep(.3,.72,c*.7+c2*.3));
    sea+=uSunCol*.12*smoothstep(.55,.8,c2);
    float fk=1.-exp(-tt/14000.);
    col=mix(sea,uHor,fk);
  }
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
      uTime: shared.uTime,
    },
    side: THREE.BackSide,
    depthTest: false,
    depthWrite: false,
  });
}

// ---------------------------------------------------------------- composite
const COMP_VERT = /* glsl */ `
precision highp float;
in vec3 position;
out vec2 vUv;
void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }
`;
const COMP_FRAG = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform sampler2D tC; uniform sampler2D tN;
uniform vec2 uRes; uniform float uTime; uniform float uProj; uniform vec2 uTan; uniform mat3 uViewRot;
uniform float uScale; uniform float uInk; uniform float uFade;
${NOISE}
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 vpos(vec2 uv,float z){ return vec3((uv*2.-1.)*uTan*z,-z); }
float hatch(vec2 p,float ang,float period,float width,float aa){
  vec2 d=vec2(cos(ang),sin(ang));
  float x=dot(p,vec2(-d.y,d.x))/period;
  float f=abs(fract(x)-.5)*2.;
  float w2=width-aa+aa*smoothstep(0.,.12,width);
  return smoothstep(w2-aa,w2+aa,f);
}
void main(){
  vec2 px=1./uRes;
  vec4 nd=texture(tN,vUv); float d=nd.a; vec3 n=nd.xyz;
  vec4 cf=texture(tC,vUv); vec3 c=cf.rgb; float fog=clamp(cf.a,0.,1.);
  bool sky=d>9e4;

  // contour lines from depth and normal breaks
  vec2 o1=px*uScale*1.1;
  vec4 a=texture(tN,vUv+vec2(o1.x,0.)), b=texture(tN,vUv-vec2(o1.x,0.));
  vec4 u=texture(tN,vUv+vec2(0.,o1.y)), w=texture(tN,vUv-vec2(0.,o1.y));
  float dmin=min(min(a.a,b.a),min(u.a,w.a)); dmin=min(dmin,d);
  float dd=abs(a.a+b.a-2.*d)+abs(u.a+w.a-2.*d);
  float ed=smoothstep(.012,.05,dd/max(dmin,.5));
  float en=(1.-dot(a.xyz,b.xyz))+(1.-dot(u.xyz,w.xyz));
  en=smoothstep(.15,.7,en);
  float nearFog=fog;
  if(sky){ en=0.; nearFog=0.; }
  float edge=max(ed,en);

  // ambient occlusion, screen-constant radius so it reads at every scale
  float ao=1.;
  if(!sky){
    vec3 P=vpos(vUv,d); vec3 Nv=uViewRot*n;
    float R=clamp(d*.07,1.,60.);
    float rpx=R*uProj/d;
    float ang=hash21(gl_FragCoord.xy)*6.2831;
    float occ=0.;
    for(int i=0;i<10;i++){
      float fi=float(i)+.5; float rr=sqrt(fi/10.)*rpx; float an=ang+fi*2.399963;
      vec2 uv2=vUv+vec2(cos(an),sin(an))*rr*px;
      float ds=texture(tN,uv2).a;
      vec3 S=vpos(uv2,ds)-P; float l=length(S)+1e-3;
      occ+=max(dot(Nv,S)/l-.15,0.)/(1.+l*l/(R*R)*2.);
    }
    ao=clamp(1.-occ/10.*2.2,0.,1.);
    ao=mix(ao,1.,fog);
  }
  c*=mix(.35,1.,ao);

  vec3 tm=1.-exp(-c*2.1);
  float l=lum(tm);

  // hatching: direction follows the plane the surface lies in
  vec2 fc=gl_FragCoord.xy/uScale;
  fc+=1.6*vec2(vnoise(fc*.045),vnoise(fc*.045+9.3));
  float ang0=.12*n.y*n.y+.85*n.x*n.x-.6*n.z*n.z;
  if(sky) ang0=.25;
  float D=1.-l;
  float wob=.85+.3*vnoise(fc*.12);
  float aa=.22;
  float h1=hatch(fc,ang0,5.,smoothstep(.45,.95,D)*.4*wob,aa);
  float h2=hatch(fc,ang0+1.15,5.,smoothstep(.72,1.,D)*.4*wob,aa);
  float paperMask=min(h1,h2);
  float inkAmt=(1.-paperMask)*(1.-.92*nearFog)*.62;
  if(sky) inkAmt*=.3;
  inkAmt=max(inkAmt, edge*(1.-nearFog*.85)*.9);
  inkAmt*=uInk;

  // tinted wash under the ink
  vec3 paper=vec3(.945,.91,.83);
  float grain=fbm(gl_FragCoord.xy/uScale*.35)*.5+vnoise(gl_FragCoord.xy/uScale*1.7)*.5;
  paper*=.93+.1*grain;
  vec3 wash=mix(vec3(l),tm,.78);
  wash=pow(wash,vec3(mix(1.,.58,uInk)));
  wash=mix(vec3(.07,.06,.055),vec3(1.),wash);
  vec3 inkCol=vec3(.085,.065,.05);
  vec3 col=mix(wash*paper*1.06,inkCol,inkAmt);

  vec2 q=vUv-.5; col*=1.-dot(q,q)*.55;
  col=pow(col,vec3(1./1.05));
  col*=uFade;
  o=vec4(col,1.);
}
`;
export function compositeMaterial(shared) {
  return new THREE.RawShaderMaterial({
    glslVersion: THREE.GLSL3,
    vertexShader: COMP_VERT,
    fragmentShader: COMP_FRAG,
    uniforms: {
      tC: { value: null },
      tN: { value: null },
      uRes: { value: new THREE.Vector2(1, 1) },
      uTime: shared.uTime,
      uProj: shared.uProj,
      uTan: { value: new THREE.Vector2(1, 1) },
      uViewRot: { value: new THREE.Matrix3() },
      uScale: { value: 1 },
      uInk: { value: 1 },
      uFade: { value: 1 },
    },
    depthTest: false,
    depthWrite: false,
  });
}
