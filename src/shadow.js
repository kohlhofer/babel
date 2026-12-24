// The sun does not move and neither does the building, so each room's shadows
// are drawn once, while the room is brought in: depth as seen from the sun over
// the stretch of the room the traveller will see from close by.
import * as THREE from 'three';

const SIZE = 3072;
const VERT = /* glsl */ `
precision highp float;
in vec3 position; in vec2 aMat;
uniform mat4 uM;
void main(){
  // panels of daylight and sheets of water stop nothing
  bool open=(aMat.x>5.5&&aMat.x<6.5)||(aMat.x>7.5&&aMat.x<8.5);
  gl_Position=open?vec4(2.,2.,2.,1.):uM*vec4(position,1.);
}`;
const FRAG = /* glsl */ `
precision highp float;
layout(location=0) out vec4 o;
void main(){ o=vec4(1.); }`;

const material = new THREE.RawShaderMaterial({
  glslVersion: THREE.GLSL3, vertexShader: VERT, fragmentShader: FRAG,
  uniforms: { uM: { value: new THREE.Matrix4() } },
  // no offset by slope: it sinks the foot of a wall below the floor it stands on, and the
  // sun gets in under it. What is lit is moved off its surface instead, see sunlit()
  side: THREE.DoubleSide,
});
const scene = new THREE.Scene(), camera = new THREE.Camera();
const spare = [];

export class SunShadow {
  // Targets are tens of megabytes: a room that is forgotten hands its own on.
  static take() { return spare.pop() || new SunShadow(); }
  give() { spare.push(this); }

  constructor() {
    this.depth = new THREE.DepthTexture(SIZE, SIZE, THREE.FloatType);
    this.depth.minFilter = this.depth.magFilter = THREE.LinearFilter;
    this.depth.compareFunction = THREE.LessEqualCompare;
    this.rt = new THREE.WebGLRenderTarget(SIZE, SIZE, { format: THREE.RedFormat, type: THREE.UnsignedByteType, depthTexture: this.depth, depthBuffer: true, generateMipmaps: false });
    this.M = new THREE.Matrix4();
    this.matrix = new THREE.Matrix4();
    this.uv = 1 / SIZE;
    this.texel = 1;
  }

  // box: [x0,y0,z0,x1,y1,z1] in room space; above: how far toward the sun
  // things may stand and still throw a shadow.
  begin(renderer, dir, box, above) {
    const d = new THREE.Vector3().fromArray(dir).normalize();
    const u = new THREE.Vector3(0, 0, 1);
    if (Math.abs(d.z) > 0.9) u.set(1, 0, 0);
    const r = new THREE.Vector3().crossVectors(u, d).normalize(), t = new THREE.Vector3().crossVectors(d, r);
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], p = new THREE.Vector3();
    for (let k = 0; k < 8; k++) {
      p.set(box[k & 1 ? 3 : 0], box[k & 2 ? 4 : 1], box[k & 4 ? 5 : 2]);
      [r, t, d].forEach((a, i) => { const v = p.dot(a); lo[i] = Math.min(lo[i], v); hi[i] = Math.max(hi[i], v); });
    }
    const n = hi[2] + above, f = lo[2] - 5; // measured toward the sun: near is high
    const row = (a, l, h) => { const s = 2 / (h - l); return [a.x * s, a.y * s, a.z * s, -(h + l) / (h - l)]; };
    this.M.set(...row(r, lo[0], hi[0]), ...row(t, lo[1], hi[1]), ...row(d, n, f), 0, 0, 0, 1);
    this.matrix.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(this.M);
    this.texel = Math.max(hi[0] - lo[0], hi[1] - lo[1]) / SIZE;
    const was = renderer.getRenderTarget();
    renderer.setRenderTarget(this.rt);
    renderer.clear();
    renderer.setRenderTarget(was);
  }

  draw(renderer, geometry) {
    material.uniforms.uM.value.copy(this.M);
    const mesh = new THREE.Mesh(geometry, material), was = renderer.getRenderTarget(), auto = renderer.autoClear;
    mesh.frustumCulled = false;
    scene.add(mesh);
    renderer.autoClear = false;
    renderer.setRenderTarget(this.rt);
    renderer.render(scene, camera);
    renderer.setRenderTarget(was);
    renderer.autoClear = auto;
    scene.remove(mesh);
  }
}
