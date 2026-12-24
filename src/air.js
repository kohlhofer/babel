// What hangs in the air and what comes down through it: dust that shows only
// where the sun finds it, rain and snow that fall only where the roof has gone.
// One box of points travels with the walker; the shadow map does the rest.
import * as THREE from 'three';
import { SUN } from './plate.js';

const COUNT = 9000;
const VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec4 iSeed;
uniform mat4 viewMatrix; uniform mat4 projectionMatrix; uniform mat3 uToWorld; uniform vec3 uEye; uniform float uTime; uniform float uProj;
uniform float uDust; uniform float uWind; uniform float uFlash; uniform vec3 uKind[2]; uniform vec3 uGlow[2]; uniform vec4 uLampA[2]; uniform vec3 uLampAC[2];
${SUN}
out vec2 vQ; out vec4 vC; out float vSoft;
void main(){
  // rain has the box deeper than wide: it is seen from further off
  int k=uSplit>-14. && fract(iSeed.w*91.7)>.5 ? 1 : 0; // near a door, half of them belong to the room beyond
  float rain=uKind[k].x, snow=uKind[k].y, open=uKind[k].z, r=iSeed.w;
  bool falls=r<max(rain*.8,snow*.62);
  vec3 S=falls ? vec3(30.,22.,30.) : vec3(17.,12.,17.);
  vec3 dir=open>.5 ? normalize(vec3(.16*uWind,-1.,.1*uWind)) : -uSunD[k]; // indoors it comes the way the light does
  vec3 mv;
  if(falls && rain>.5) mv=dir*uTime*(9.5+2.*iSeed.x);
  else if(falls) mv=dir*uTime*(.9+.5*iSeed.x)+vec3(sin(uTime*.7+r*90.),0.,cos(uTime*.6+r*70.))*.35;
  else mv=vec3(.09*uTime+.4*sin(uTime*.21+r*50.),-.035*uTime+.3*sin(uTime*.17+r*80.),.05*uTime+.4*cos(uTime*.19+r*60.));
  if(!falls && uDust>0. && r>.8) mv.y-=uDust*3.; // shaken out of the vault
  vec3 p=mod(iSeed.xyz*S+mv-uEye,S)-S*.5;
  int room; float sun=sunAt(p,room);
  float d=length(p), rim=1.-smoothstep(.7,1.,max(max(abs(p.x)/S.x,abs(p.y)/S.y),abs(p.z)/S.z)*2.);
  vec3 lamp=vec3(0.); for(int i=0;i<2;i++){ vec3 L=uLampA[i].xyz-p; lamp+=uLampAC[i]/(1.+dot(L,L)*.35); }
  vec3 light=(uSunC[room]+vec3(1.4,1.7,2.2)*uFlash)*sun+lamp*.55;
  vec3 X=uToWorld[0], Y=uToWorld[1]; float size, a, len=1.;
  if(falls){
    if(rain>.5){ size=.0075; a=.75; vec3 side=normalize(cross(dir,p)); X=side; Y=dir; len=.42+.3*iSeed.y; }
    else { size=.013+.016*iSeed.y; a=1.; }
    light=light*.5+uGlow[room]*1.1; a*=sun*smoothstep(.5,2.,d);
  } else {
    float tw=.5+.5*sin(uTime*(.6+iSeed.x*1.6)+r*120.); // turning over, catching it and losing it
    size=.0028+.0042*iSeed.y*iSeed.y; a=.9*tw; light=light*2.1+uGlow[room]*uDust*.8;
    a*=smoothstep(.35,1.2,d)*(1.+uDust);
    size*=1.+uDust*.8;
  }
  float px=d/uProj, grow=max(1.,1.15*px/size); size*=grow; a/=mix(1.,grow*grow,falls&&rain>.5?.35:.6); // never less than a dot, only fainter
  vQ=position.xy; vSoft=falls&&rain>.5?1.:0.; vC=vec4(light*a*rim,falls?a*rim*.55:0.);
  if(a*rim*max(light.r+light.g+light.b,.0)<.004){ gl_Position=vec4(2.,2.,2.,1.); return; }
  gl_Position=projectionMatrix*viewMatrix*vec4(p+X*position.x*size+Y*position.y*size*(len>.99?1.:0.)+(len<.99||rain>.5&&falls?Y*position.y*len*.5:vec3(0.)),1.);
}`;
const FRAG = /* glsl */ `
precision highp float;
in vec2 vQ; in vec4 vC; in float vSoft;
layout(location=0) out vec4 o0; layout(location=1) out vec4 o1;
void main(){
  float f=vSoft>.5 ? (1.-abs(vQ.x))*(1.-vQ.y*vQ.y) : smoothstep(1.,.2,length(vQ));
  o0=vC*f; o1=vec4(0.);
}`;
const FLAME_VERT = /* glsl */ `
precision highp float;
in vec3 position; uniform mat4 viewMatrix; uniform mat4 projectionMatrix; uniform mat3 uToWorld; uniform vec3 uAt; uniform float uSize;
out vec2 vQ;
void main(){ vQ=position.xy; gl_Position=projectionMatrix*viewMatrix*vec4(uAt+(uToWorld[0]*position.x+uToWorld[1]*position.y)*uSize,1.); }`;
const FLAME_FRAG = /* glsl */ `
precision highp float;
in vec2 vQ; layout(location=0) out vec4 o0; layout(location=1) out vec4 o1; uniform vec3 uCol;
void main(){ float r=length(vQ); float g=max(0.,1.-r); o0=vec4(uCol*(g*g*g*.35+pow(g,14.)*9.)+vec3(1.,.8,.5)*pow(g,40.)*uCol.r*8.,0.); o1=vec4(0.); }`;

// light added, or laid over: decided by each fragment's own alpha, so the depth target is left alone
const OVER = { transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendEquation: THREE.AddEquation, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };
const quad = (g) => { g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]); return g; };

export class Air {
  constructor(scene, plate, shared) {
    this.plate = plate;
    const g = quad(new THREE.InstancedBufferGeometry()), seed = new Float32Array(COUNT * 4);
    for (let k = 0; k < seed.length; k++) seed[k] = Math.random();
    g.setAttribute('iSeed', new THREE.InstancedBufferAttribute(seed, 4));
    g.instanceCount = COUNT;
    const pair = (T) => ({ value: [new T(), new T()] }), V = plate.view;
    this.uniforms = { ...plate.sun, uToWorld: V.uToWorld, uEye: V.uEye, uTime: shared.uTime, uProj: V.uProj, uFlash: shared.uFlash, uDust: { value: 0 }, uWind: { value: 1 }, uKind: pair(THREE.Vector3), uGlow: pair(THREE.Vector3), uLampA: pair(THREE.Vector4), uLampAC: pair(THREE.Vector3) };
    this.mesh = new THREE.Mesh(g, new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG, uniforms: this.uniforms, ...OVER }));
    this.flame = new THREE.Mesh(quad(new THREE.BufferGeometry()), new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: FLAME_VERT, fragmentShader: FLAME_FRAG, uniforms: { uToWorld: V.uToWorld, uAt: { value: new THREE.Vector3() }, uSize: { value: 1 }, uCol: { value: new THREE.Vector3() } }, ...OVER }));
    for (const m of [this.mesh, this.flame]) { m.frustumCulled = false; m.renderOrder = 20; scene.add(m); }
  }
  update(world, room, next, eye) {
    const U = this.uniforms;
    [room, next || room].forEach((r, k) => {
      const a = r.climate.air, f = r.uniforms.uFog.value, s = r.uniforms.uAmbS.value;
      U.uKind.value[k].set(a === 'rain' ? 1 : 0, a === 'snow' ? 1 : 0, r.tone.open ? 1 : 0);
      U.uGlow.value[k].set(s.x * 0.8 + f.x * 0.3, s.y * 0.8 + f.y * 0.3, s.z * 0.8 + f.z * 0.3);
    });
    world.lamps.forEach((l, k) => { U.uLampA.value[k].set(l.x - eye.x, l.y - eye.y, l.z - eye.z, 0); U.uLampAC.value[k].set(l.c[0] * l.on, l.c[1] * l.on, l.c[2] * l.on); });
    const o = world.lamps[1], F = this.flame.material.uniforms, dx = o.x - eye.x, dy = o.y - eye.y, dz = o.z - eye.z;
    this.flame.visible = o.on > 0.01;
    F.uAt.value.set(dx, dy, dz);
    F.uSize.value = 0.5 + Math.hypot(dx, dy, dz) * 0.035;
    F.uCol.value.set(o.c[0], o.c[1], o.c[2]).multiplyScalar(Math.min(1.4, o.on * 0.35));
  }
}
