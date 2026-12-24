// From lit stone to a printed plate. In order: sunlight is marched through the
// air of the room, half size, against the room's own shadow map; the result is
// spread into a glow; the eye gets used to how bright it all is; then the plate
// is drawn, with ink strokes that lie on the stone and stay there.
import * as THREE from 'three';
import { NOISE } from './materials.js';

const VERT = /* glsl */ `
precision highp float;
in vec3 position; out vec2 vUv;
void main(){ vUv=position.xy*.5+.5; gl_Position=vec4(position.xy,0.,1.); }`;
const HEAD = /* glsl */ `
precision highp float;
in vec2 vUv; out vec4 o;
uniform vec2 uRes; uniform vec2 uTan; uniform mat3 uToWorld;
vec3 ray(vec2 uv){ return uToWorld*vec3((uv*2.-1.)*uTan,-1.); }
`;

// Whether the sun reaches a point given from the eye. Two rooms are in hand: the
// one the walker is in, and the one that begins behind the plane z = uSplit.
export const SUN = /* glsl */ `
uniform mat4 uSunM[2]; uniform vec4 uSunP[2]; uniform vec3 uSunCam[2]; uniform vec3 uSunC[2]; uniform vec3 uSunD[2];
uniform highp sampler2DShadow uSunA; uniform highp sampler2DShadow uSunB; uniform float uSplit;
float sunAt(vec3 rel, out int k){
  k=rel.z>uSplit ? 0 : 1;
  if(uSunP[k].x<.5) return uSunP[k].w;
  vec3 q=(uSunM[k]*vec4(rel+uSunCam[k],1.)).xyz;
  if(min(min(q.x,q.y),min(1.-q.x,1.-q.y))<.001 || q.z>1. || q.z<0.) return uSunP[k].w;
  return k==0 ? texture(uSunA,q) : texture(uSunB,q);
}`;
export function sunUniforms() {
  return {
    uSunM: { value: [new THREE.Matrix4(), new THREE.Matrix4()] }, uSunP: { value: [new THREE.Vector4(), new THREE.Vector4()] },
    uSunCam: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uSunC: { value: [new THREE.Vector3(), new THREE.Vector3()] }, uSunD: { value: [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 1, 0)] },
    uSunA: { value: null }, uSunB: { value: null }, uSplit: { value: -1e9 },
  };
}

const SHAFTS = /* glsl */ `${HEAD}${SUN}${NOISE}
uniform sampler2D tN; uniform float uTime; uniform float uDust; uniform float uFlash; uniform vec3 uEye;
float bayer(vec2 p){ ivec2 q=ivec2(p)&3; int i=q.x+q.y*4;
  int m[16]=int[16](0,8,2,10,12,4,14,6,3,11,1,9,15,7,13,5); return (float(m[i])+.5)/16.; }
void main(){
  float d=min(texture(tN,vUv).a,170.); vec3 r=ray(vUv); float len=length(r); vec3 rd=r/len; float T=d*len;
  const int N=30; float j=bayer(gl_FragCoord.xy); vec3 sum=vec3(0.); float was=0.;
  for(int i=0;i<N;i++){
    // steps lengthen with distance: what is near is looked at more closely
    float t=(float(i)+j)/float(N); t=T*t*t; float dt=t-was; was=t;
    vec3 P=rd*t; int k; float s=sunAt(P,k);
    if(s>0.){
      vec3 W=P+uEye; // smoke and dust drift through it, so it is never even
      float hang=.45+1.1*vnoise(vec2(W.x*.16+W.y*.09+uTime*.05,W.z*.16-W.y*.12+uTime*.03));
      float g=dot(rd,uSunD[k]), ph=.55+1.5*pow(max(g,0.),5.);
      sum+=(uSunC[k]+vec3(1.4,1.7,2.2)*uFlash*uSunP[k].x)*s*hang*ph*dt*exp(-t*.007)*uSunP[k].z;
    }
  }
  o=vec4(sum*.0185*(1.+uDust*1.6),d);
}`;
// exactly one tile of the pattern above, so its grain averages out; depth keeps it off the edges
const SOFTEN = /* glsl */ `${HEAD} uniform sampler2D tA; uniform vec2 uPx;
void main(){ float d=texture(tA,vUv).a; vec4 s=vec4(0.);
  for(int y=0;y<4;y++) for(int x=0;x<4;x++){ vec4 c=texture(tA,vUv+(vec2(float(x),float(y))-1.5)*uPx); float w=1./(1.+abs(c.a-d)/(.04*d+.05)); s+=vec4(c.rgb,1.)*w; }
  o=vec4(s.rgb/s.a,d); }`;
const DOWN = /* glsl */ `${HEAD} uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uPx; uniform float uFirst;
vec3 at(vec2 u){ vec3 c=texture(tA,u).rgb; if(uFirst>.5) c+=texture(tB,u).rgb; return min(max(c,0.),24.); }
void main(){ vec3 c=at(vUv)*.25; c+=(at(vUv+uPx*vec2(1.,1.))+at(vUv+uPx*vec2(-1.,1.))+at(vUv+uPx*vec2(1.,-1.))+at(vUv+uPx*vec2(-1.,-1.)))*.1875; o=vec4(c,1.); }`;
const UP = /* glsl */ `${HEAD} uniform sampler2D tA; uniform sampler2D tB; uniform vec2 uPx; uniform float uMix;
void main(){ vec3 c=texture(tA,vUv).rgb*.25;
  c+=(texture(tA,vUv+uPx*vec2(1.,0.)).rgb+texture(tA,vUv-uPx*vec2(1.,0.)).rgb+texture(tA,vUv+uPx*vec2(0.,1.)).rgb+texture(tA,vUv-uPx*vec2(0.,1.)).rgb)*.125;
  c+=(texture(tA,vUv+uPx).rgb+texture(tA,vUv-uPx).rgb+texture(tA,vUv+uPx*vec2(1.,-1.)).rgb+texture(tA,vUv-uPx*vec2(1.,-1.)).rgb)*.0625;
  o=vec4(mix(texture(tB,vUv).rgb,c,uMix),1.); }`;
// How bright it is, the middle of the view counting for more; r: what the eye is used to
const ADAPT = /* glsl */ `${HEAD} uniform sampler2D tA; uniform sampler2D tB; uniform float uDt;
void main(){ float s=0., w=0.;
  for(int y=0;y<9;y++) for(int x=0;x<12;x++){ vec2 u=(vec2(float(x),float(y))+.5)/vec2(12.,9.), q=u-.5; float k=1.-1.2*dot(q,q); s+=k*log(max(dot(texture(tA,u).rgb,vec3(.3,.59,.11)),1e-3)); w+=k; }
  float now=s/w, was=texture(tB,vec2(.5)).r;
  o=vec4(mix(was,now,1.-exp(-uDt*(now>was?1.5:.55))),0.,0.,1.); }`;

const PLATE = /* glsl */ `${HEAD}${NOISE}
uniform sampler2D tC; uniform sampler2D tN; uniform sampler2D tV; uniform sampler2D tG; uniform sampler2D tE;
uniform float uTime; uniform float uProj; uniform mat3 uViewRot; uniform vec3 uEye; uniform float uNight;
uniform float uScale; uniform float uInk; uniform float uFade; uniform float uAwe; uniform float uDim;
float lum(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
vec3 vpos(vec2 uv,float z){ return vec3((uv*2.-1.)*uTan*z,-z); }

// One family of strokes: the stone cut by parallel planes, as an engraver runs
// lines round a form. Their spacing on the plate stays between one and two times
// period; as the walker comes nearer every second line grows in between the rest.
float strokes(vec3 P, vec3 r, vec3 n, float d, vec3 a, float period, float w){
  float nr=dot(n,r); nr=nr<0.?min(nr,-.04):max(nr,.04);
  vec3 rx=uToWorld[0]*2.*uTan.x/uRes.x, ry=uToWorld[1]*2.*uTan.y/uRes.y;
  vec3 dx=d*(rx-r*dot(n,rx)/nr), dy=d*(ry-r*dot(n,ry)/nr);
  float g=max(length(vec2(dot(a,dx),dot(a,dy))),1e-5);
  float L=log2(g*period), s=exp2(floor(L)), fr=fract(L);
  float x=dot(P,a)/s, id=floor(x+.5), f=abs(x+.5-floor(x+.5)-.5)*2.; // 0 on the line
  float odd=mod(id,2.);
  float px=2.*g/s; // one pixel, in units of f
  float ww=w*(1.-odd*smoothstep(.25,.95,fr))*mix(1.,1.9,fr);
  float broken=.7+.55*vnoise(vec2(dot(P,vec3(.7,.31,-.64))/s*.045,id*7.3)); // the hand lifts
  ww*=broken;
  return smoothstep(ww+px*.7,ww-px*.7,f)*smoothstep(0.,.08,ww);
}
void main(){
  vec2 px=1./uRes;
  vec4 nd=texture(tN,vUv); float d=nd.a; float soft=length(nd.xyz); vec3 n=nd.xyz/max(soft,1.);
  vec4 cf=texture(tC,vUv); vec3 c=cf.rgb; float fog=clamp(cf.a,0.,1.);
  bool sky=d>9e4;

  // contours, heavy close by and a hair in the distance
  vec2 o1=px*uScale*mix(1.15,.7,smoothstep(4.,70.,d));
  vec4 a=texture(tN,vUv+vec2(o1.x,0.)), b=texture(tN,vUv-vec2(o1.x,0.));
  vec4 u=texture(tN,vUv+vec2(0.,o1.y)), w=texture(tN,vUv-vec2(0.,o1.y));
  // what grew or hangs is drawn with a lighter hand than what was built (see materials.js)
  vec4 ls=vec4(length(a.xyz),length(b.xyz),length(u.xyz),length(w.xyz));
  a.xyz/=max(ls.x,1.); b.xyz/=max(ls.y,1.); u.xyz/=max(ls.z,1.); w.xyz/=max(ls.w,1.);
  float grown=max(soft,max(max(ls.x,ls.y),max(ls.z,ls.w))), within=min(soft,min(min(ls.x,ls.y),min(ls.z,ls.w)));
  float leafy=smoothstep(1.5,1.9,grown), inside=smoothstep(1.5,1.9,within), hand=grown<2. ? 1.5-.5*max(grown,1.) : mix(.5,.08,smoothstep(2.,2.7,grown));
  float dmin=min(min(min(a.a,b.a),min(u.a,w.a)),d);
  float ed=smoothstep(.014,.06,(abs(a.a+b.a-2.*d)+abs(u.a+w.a-2.*d))/max(dmin,.5));
  float en=smoothstep(.18,.8,(1.-dot(a.xyz,b.xyz))+(1.-dot(u.xyz,w.xyz)));
  if(sky) en=0.;
  en*=1.-leafy*mix(1.,.55,inside*(1.-smoothstep(8.,40.,d))); // leaf from leaf, close by only
  ed*=1.-.8*inside*smoothstep(6.,30.,d);
  float edge=max(ed,en*.85);

  // where stone meets stone
  float ao=1.;
  if(!sky){
    vec3 P=vpos(vUv,d); vec3 Nv=uViewRot*n;
    float R=clamp(d*.09,.8,60.), rpx=R*uProj/d, ang=hash21(gl_FragCoord.xy)*6.2831, occ=0.;
    for(int i=0;i<12;i++){
      float fi=float(i)+.5, rr=sqrt(fi/12.)*rpx, an=ang+fi*2.399963;
      vec2 uv2=vUv+vec2(cos(an),sin(an))*rr*px; float ds=texture(tN,uv2).a;
      vec3 S=vpos(uv2,ds)-P; float l=length(S)+1e-3;
      occ+=max(dot(Nv,S)/l-.12,0.)/(1.+l*l/(R*R)*2.);
    }
    ao=mix(clamp(1.-occ/12.*2.3,0.,1.),1.,fog);
  }
  ao=mix(ao,1.,.45*smoothstep(1.5,1.9,soft));
  c*=mix(vec3(.13,.15,.21),vec3(1.),ao);

  vec3 shaft=texture(tV,vUv).rgb; shaft/=1.+.45*lum(shaft); vec3 glow=texture(tG,vUv).rgb;
  c+=shaft; c=mix(c,glow,.13+.05*uAwe);
  // the eye: slow to open in the dark, dazzled on the way out
  float used=exp(texture(tE,vec2(.5)).r);
  float ex=clamp(pow(.2/max(used,1e-3),.62),.62,mix(2.3,1.3,uNight))*uDim;
  c*=ex;

  vec3 tm=1.-exp(-c*1.9);
  float l0=lum(tm), s0=pow(l0,1.45), l=s0/(s0+pow(.36,1.45)*(1.-l0*.94));
  tm*=l/max(l0,1e-3);
  tm=max(mix(vec3(l),tm,1.22),0.);
  float veil=clamp(lum(shaft)*ex*1.6,0.,1.); // lines do not carry through lit air

  float inkAmt=0., D=1.-l;
  if(!sky){
    vec3 r=ray(vUv), P=r*d+uEye;
    float quiet=(1.-.94*smoothstep(.0,.75,fog))*(1.-veil*.75);
    float h1=strokes(P,r,n,d,vec3(.38,.83,.41),4.6*uScale,smoothstep(.42,.94,D)*.5);
    float h2=strokes(P,r,n,d,vec3(-.66,.42,.62),4.6*uScale,smoothstep(.68,1.,D)*.46);
    inkAmt=max(h1*.52,h2*.44)*quiet*(1.-.85*smoothstep(1.5,1.9,soft)); // no ruled lines on leaves
    float el=edge*(1.-fog*.93)*mix(.92,.34,smoothstep(12.,260.,d))*mix(1.,.6,smoothstep(.55,.95,l))*(1.-veil*.5)*hand;
    inkAmt=max(inkAmt,el);
  } else {
    // the sky is ruled in long level lines that thicken under the clouds
    vec3 r=normalize(ray(vUv)); float y=asin(clamp(r.y,-1.,1.))*uProj/(5.*uScale);
    y+=.8*vnoise(vec2(atan(r.z,r.x)*26.,y*.07));
    float f=abs(fract(y)-.5)*2.; inkAmt=smoothstep(.0,.34,smoothstep(.3,.95,D)*.62-f)*.3*(1.-uNight*.6);
    inkAmt=max(inkAmt,edge*.7*hand);
  }
  inkAmt*=uInk;

  // tinted wash under the ink: warm where it is lit, cold where it is not
  vec2 gp=gl_FragCoord.xy/uScale;
  float grain=fbm(gp*.35)*.5+vnoise(gp*1.7)*.5;
  vec3 paper=mix(vec3(.985,.962,.905),vec3(.9,.94,1.),uNight*.7)*(.94+.1*grain);
  vec3 wash=pow(tm,vec3(.9));
  wash*=mix(vec3(.84,.95,1.17),vec3(1.025,1.,.965),smoothstep(.06,.62,l));
  wash+=vec3(.012,.013,.019)*(1.-l);
  // pigment gathers where the brush stopped
  wash*=1.-.09*(vnoise(gp*.021+uEye.xy*.0)-.5)*(1.-l);
  vec3 inkCol=mix(vec3(.034,.024,.021),vec3(.014,.018,.034),uNight);
  vec3 col=mix(wash*paper*1.07,inkCol,inkAmt);

  vec2 q=vUv-.5; q.x*=.86; col*=1.-smoothstep(.12,.66,dot(q,q)*1.3)*mix(.6,.4,uAwe);
  col+=(hash21(gl_FragCoord.xy+fract(uTime)*61.)-.5)*.012;
  o=vec4(col*uFade,1.);
}`;

const LEVELS = 6;
export class Plate {
  constructor(renderer, shared) {
    this.renderer = renderer;
    this.scene = new THREE.Scene();
    this.cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.tri = new THREE.Mesh(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)));
    this.tri.frustumCulled = false;
    this.scene.add(this.tri);
    const view = (this.view = { uRes: { value: new THREE.Vector2(1, 1) }, uTan: { value: new THREE.Vector2(1, 1) }, uToWorld: { value: new THREE.Matrix3() }, uEye: { value: new THREE.Vector3() }, uTime: shared.uTime, uProj: shared.uProj, uFlash: shared.uFlash });
    this.sun = sunUniforms();
    const tex = () => ({ value: null }), num = (value) => ({ value }), px = () => ({ value: new THREE.Vector2() });
    const mk = (fragmentShader, uniforms) => new THREE.RawShaderMaterial({ glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader, uniforms: { ...view, ...uniforms }, depthTest: false, depthWrite: false });
    this.shafts = mk(SHAFTS, { ...this.sun, tN: tex(), uDust: num(0) });
    this.soften = mk(SOFTEN, { tA: tex(), uPx: px() });
    this.down = mk(DOWN, { tA: tex(), tB: tex(), uPx: px(), uFirst: num(0) });
    this.up = mk(UP, { tA: tex(), tB: tex(), uPx: px(), uMix: num(0.6) });
    this.adapt = mk(ADAPT, { tA: tex(), tB: tex(), uDt: num(1) });
    this.out = mk(PLATE, { tC: tex(), tN: tex(), tV: tex(), tG: tex(), tE: tex(), uViewRot: { value: new THREE.Matrix3() }, uScale: num(1), uInk: num(1), uFade: num(1), uDim: num(1), uNight: num(0), uAwe: num(0) });
    const one = () => new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    this.eye = [one(), one()];
    this.fresh = true; // nothing seen yet: the eye takes the first picture as it comes
    this.rt = null;
    this.half = [];
    this.chain = [];
    this._m = new THREE.Matrix4();
  }

  size(w, h, samples) {
    for (const t of [this.rt, ...this.half, ...this.chain.flat()]) if (t) t.dispose();
    const flat = (a, b) => new THREE.WebGLRenderTarget(Math.max(1, a), Math.max(1, b), { type: THREE.HalfFloatType, depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.rt = new THREE.WebGLRenderTarget(w, h, { count: 2, type: THREE.HalfFloatType, depthBuffer: true, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter, samples });
    this.rt.textures[0].minFilter = this.rt.textures[0].magFilter = THREE.LinearFilter;
    this.half = [flat(w >> 1, h >> 1), flat(w >> 1, h >> 1)];
    this.chain = Array.from({ length: LEVELS }, (_, k) => [flat(w >> (k + 1), h >> (k + 1)), flat(w >> (k + 1), h >> (k + 1))]);
    this.view.uRes.value.set(w, h);
    this.out.uniforms.uScale.value = Math.max(1, h / 1000);
  }

  _pass(material, target) {
    this.tri.material = material;
    this.renderer.setRenderTarget(target);
    this.renderer.render(this.scene, this.cam);
  }

  // rooms: the one the walker is in and the one after it; eye: where the walker is
  light(world, room, next, eye) {
    const S = this.sun;
    [room, next].forEach((r, k) => {
      if (!r || !r.ready) { S.uSunP.value[k].set(0, 0, 0, 0); return; }
      const on = r.shadow ? 1 : 0, open = r.tone.open;
      // z: how much the air shows the light; w: what to assume beyond the map's edge
      S.uSunP.value[k].set(on, 0, (open ? (r.climate.air === 'clear' ? 0.12 : 0.03) : 1) * (1 + 0.35 * r.tone.night), open ? 1 : 0);
      if (on) { S.uSunM.value[k].copy(r.shadow.matrix); S[k ? 'uSunB' : 'uSunA'].value = r.shadow.depth; }
      S.uSunCam.value[k].set(eye.x - r.origin.x, eye.y - r.origin.y, eye.z - r.origin.z);
      S.uSunC.value[k].fromArray(r.keyCol);
      S.uSunD.value[k].copy(r.uniforms.uKeyDir.value);
    });
    // a sampler must have something bound, whichever room is missing
    if (!S.uSunB.value) S.uSunB.value = S.uSunA.value;
    if (!S.uSunA.value) S.uSunA.value = S.uSunB.value;
    S.uSplit.value = next ? next.origin.z - eye.z : -1e9;
    this.view.uEye.value.set(eye.x % 1024, eye.y % 1024, eye.z % 1024);
  }

  aim(camera) {
    const th = Math.tan((camera.fov * Math.PI) / 360);
    this.view.uTan.value.set(th * camera.aspect, th);
    this.view.uProj.value = this.rt.height / (2 * th);
    this.view.uToWorld.value.setFromMatrix4(camera.matrixWorld);
    this.out.uniforms.uViewRot.value.setFromMatrix4(this._m.copy(camera.matrixWorld).invert());
  }

  draw(scene, camera, dt) {
    const r = this.renderer, [A, B] = this.half, C = this.chain, D = this.down.uniforms, U = this.up.uniforms;
    this.aim(camera);
    r.setRenderTarget(this.rt);
    r.render(scene, camera);
    const [tc, tn] = this.rt.textures;
    this.shafts.uniforms.tN.value = tn;
    this._pass(this.shafts, A);
    this.soften.uniforms.tA.value = A.texture; this.soften.uniforms.uPx.value.set(1 / A.width, 1 / A.height);
    this._pass(this.soften, B);
    for (let k = 0; k < LEVELS; k++) {
      const src = k ? C[k - 1][0] : this.rt;
      D.tA.value = k ? src.texture : tc; D.tB.value = B.texture; D.uFirst.value = k ? 0 : 1; D.uPx.value.set(1 / src.width, 1 / src.height);
      this._pass(this.down, C[k][0]);
    }
    let last = C[LEVELS - 1][0];
    for (let k = LEVELS - 2; k >= 0; k--) {
      U.tA.value = last.texture; U.tB.value = C[k][0].texture; U.uPx.value.set(1 / last.width, 1 / last.height);
      this._pass(this.up, C[k][1]);
      last = C[k][1];
    }
    const E = this.adapt.uniforms;
    E.tA.value = C[Math.min(3, LEVELS - 1)][0].texture; E.tB.value = this.eye[0].texture; E.uDt.value = this.fresh ? 1e3 : dt;
    this._pass(this.adapt, this.eye[1]);
    this.eye.reverse();
    this.fresh = false;
    const O = this.out.uniforms;
    O.tC.value = tc; O.tN.value = tn; O.tV.value = B.texture; O.tG.value = last.texture; O.tE.value = this.eye[0].texture;
    this._pass(this.out, null);
  }
}
