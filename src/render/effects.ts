import * as T from 'three';
import { NOISE_GLSL } from './sky.ts';
const VS = '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying vec2 u; varying vec3 vN, vV; void main() { u = uv; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); vN = normalMatrix * normal; vV = -mvPosition.xyz; gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}';
const FS = (b: string, un = '') => `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 u; varying vec3 vN, vV; uniform float uT, uK, uVac; ${un} ${NOISE_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\n${b}\n}`;
const add = (fs: string) => new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, uniforms: { uT: { value: 0 }, uK: { value: 0 }, uVac: { value: 0 }, uW: { value: 0 } }, vertexShader: VS, fragmentShader: fs });
/** 引擎火焰：外層羽流 + 內焰，真空中會大幅擴散 */
export class Flame {
  group = new T.Group(); private outer: T.Mesh; private core: T.Mesh; private r: number; private fade=0;private last=-Infinity;
  constructor(r: number) {
    this.r=r;const silhouette:T.Vector2[]=[];for(let i=0;i<=24;i++){const u=1-i/24;silhouette.push(new T.Vector2(Math.max(.008,(.91+.21*Math.sin(Math.PI*u))*Math.sqrt(Math.max(0,1-u*u))),-u))}const g=new T.LatheGeometry(silhouette,40);
    this.outer = new T.Mesh(g, add(FS('float y=clamp(1.-u.y,0.,1.);float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); float n=fb(vec3(u.x*8.,y*8.-uT*9.,uT*.8),3); float edge=pow(f,mix(1.65,2.5,uVac)),tail=(1.-smoothstep(.12,1.,y))*pow(1.-y,.65); float base=smoothstep(0.,.07,y)*.78+.22; vec3 hot=mix(vec3(1.,.78,.47),vec3(1.,.27,.075),smoothstep(0.,.78,y)); vec3 cool=mix(vec3(.74,.84,1.),vec3(.25,.45,.82),y); float a=edge*tail*base*(.35+.65*n)*uK; gl_FragColor=vec4(mix(hot,cool,uVac*.86)*a*mix(2.4,.66,uVac),1.);')));
    this.core = new T.Mesh(g, add(FS('float y=clamp(1.-u.y,0.,1.);float f=clamp(abs(dot(normalize(vN),normalize(vV))),0.,1.); float band=pow(.5+.5*cos(y*29.-uT*.55),5.)*exp(-4.*y)*(1.-uVac); float sheath=pow(f,1.4+uVac)*pow(1.-y,1.8)*(1.+.42*band); vec3 c=mix(vec3(1.,.92,.78),vec3(.72,.85,1.),uVac); gl_FragColor=vec4(c*sheath*uK*mix(4.5,1.9,uVac),1.);')));
    this.group.add(this.outer, this.core); this.group.visible = false;
  }
  dispose() { this.outer.geometry.dispose(); for (const m of [this.outer, this.core]) (m.material as T.Material).dispose(); }
  update(k: number, vac: number, t: number) {
    // Art-only tail. The current real engine power drives ignition; after cutoff the visible residual decays within ~150ms. Never feeds physics.
    const dt=Math.max(0,Math.min(.1,t-this.last));this.last=t;k=Math.max(0,Math.min(1,k));vac=Math.max(0,Math.min(1,vac));this.fade=k>0?k:this.fade*Math.exp(-dt*29);if(this.fade<.009)this.fade=0;this.group.visible=this.fade>.009;
    const r=this.r,j=1+.018*Math.sin(t*39)+.009*Math.sin(t*61),L=(7.1+8.2*vac)*r*2*(.3+.7*this.fade)*j,w=r*(.94+vac*1.36);
    this.outer.scale.set(w, L, w); this.core.scale.set(r*.58,L*.54,r*.58);
    for (const m of [this.outer, this.core]) { const u = (m.material as T.ShaderMaterial).uniforms; u.uT.value = t % 100; u.uK.value = this.fade; u.uVac.value = vac; }
  }
}
/** 重返大氣的電漿：沿氣流方向 -Y 為迎風面 */
export class Plasma {
  mesh: T.Group = new T.Group(); private mats: T.ShaderMaterial[] = [];
  constructor() {
    const p: T.Vector2[] = []; for (let i = 0; i <= 30; i++) { const t = i / 30; p.push(new T.Vector2(t < .2 ? Math.sin(t / .2 * 1.4) * 1.45 : 1.43 + (t - .2) * 1.3, t < .2 ? -Math.cos(t / .2 * 1.4) * .7 : -.12 + (t - .2) * 11)); }
    const g = new T.LatheGeometry(p, 48); for (const [s, b] of [[1, 1], [.82, 1.5]]) { const m = add(FS(`float y = clamp(u.y, 0., 1.); float f = clamp(abs(dot(normalize(vN), normalize(vV))), .0001, .9999); float n = fb(vec3(u.x * 14., y * 5. - uT * 9., uT), 4); float a = mix(pow(1. - f, 1.5) + .35, 1., smoothstep(.0, .3, y) * .4) * exp(-y * 4.6) * (.35 + n * 1.3) * (1.-smoothstep(.7,1.,y)); vec3 c = mix(vec3(1., .64, .37), vec3(.95, .22, .075), smoothstep(.1, .6, y)); c = mix(c, vec3(.15, .175, .2), uW); a *= mix(1., smoothstep(.38, .8, n) * smoothstep(0., .22, y) * 1.5, uW); gl_FragColor = vec4(c * a * uK * ${(b * 1.42).toFixed(2)}, 1.);`, 'uniform float uW;')); this.mats.push(m); const o = new T.Mesh(g, m); o.scale.setScalar(s); this.mesh.add(o); }
  }
  update(k: number, t: number, white = 0) { this.mesh.visible = k > .01; for (const m of this.mats) { m.uniforms.uT.value = t % 100; m.uniforms.uK.value = k; m.uniforms.uW.value = white; } }
}
/** 煙霧粒子：位置相對錨點（固定座標），避免大座標抖動 */
const MAX = 1400;
export class Smoke {
  mesh: T.Mesh; private geo = new T.InstancedBufferGeometry(); private p = new Float32Array(MAX * 3); private a = new Float32Array(MAX * 4); private vel = new Float32Array(MAX * 3); private life = new Float32Array(MAX); private max = new Float32Array(MAX).fill(1); private s0 = new Float32Array(MAX); private s1 = new Float32Array(MAX); private al = new Float32Array(MAX); private age=new Float32Array(MAX); private i = 0; mat: T.ShaderMaterial;
  constructor() {
    const q = new T.PlaneGeometry(1, 1); this.geo.index = q.index; this.geo.attributes.position = q.attributes.position; this.geo.attributes.uv = q.attributes.uv; this.geo.setAttribute('iP', new T.InstancedBufferAttribute(this.p, 3).setUsage(T.DynamicDrawUsage)); this.geo.setAttribute('iA', new T.InstancedBufferAttribute(this.a, 4).setUsage(T.DynamicDrawUsage)); this.geo.setAttribute('iAge',new T.InstancedBufferAttribute(this.age,1).setUsage(T.DynamicDrawUsage));this.geo.instanceCount = MAX;
    this.mat = new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uL: { value: new T.Color() }, uAmb: { value: new T.Color() }, uSunV: { value: new T.Vector3() } }, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute vec3 iP; attribute vec4 iA; attribute float iAge; varying vec2 u; varying vec3 vA; varying float yr; void main() { u = position.xy * 2.; vA = iA.yzw;yr=iAge; vec4 mvPosition = modelViewMatrix * vec4(iP, 1.); mvPosition.xy += position.xy * iA.x; gl_Position = iA.y <= 0. ? vec4(0., 0., -9., 1.) : projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}',
      fragmentShader: `#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying vec2 u; varying vec3 vA; varying float yr; uniform vec3 uL, uAmb, uSunV; ${NOISE_GLSL}\nvoid main() {\n#include <logdepthbuf_fragment>\nfloat r = length(u); if (r > 1.) discard; float n=fb(vec3(u*(1.45+yr*.65)+vA.y*40.,vA.y*17.+yr*.85),3);float a=(1.-smoothstep(.12,1.,r+(n-.45)*.84))*vA.x; vec3 N = normalize(vec3(u + (n - .5) * .9, sqrt(max(.05, 1. - r * r)))); float l = .35 + .65 * max(0., dot(N, uSunV) * .6 + .4); vec3 tn = vec3(1.); if (vA.z < -.5) { float q = floor(-vA.z + .5); tn = q < 1.5 ? vec3(.95, .2, .12) : q < 2.5 ? vec3(1., .62, .1) : vec3(.12, .42, .8); } gl_FragColor = vec4((uL*l+uAmb)*mix(.72,.65,yr)*tn + vec3(4.4,1.85,.55)*max(0.,vA.z), a); }` });
    this.mesh = new T.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5;
  }
  emit(p: T.Vector3, v: T.Vector3, life: number, s0: number, s1: number, alpha: number, hot = 0) {
    const i = this.i = (this.i + 1) % MAX; p.toArray(this.p, i * 3); v.toArray(this.vel, i * 3); this.life[i] = this.max[i] = life; this.s0[i] = s0; this.s1[i] = s1; this.al[i] = alpha; this.age[i]=0;this.a[i * 4 + 2] = Math.random(); this.a[i * 4 + 3] = hot;
  }
  clear() { this.life.fill(0); this.a.fill(0);this.age.fill(0); }
  update(dt: number, drag = 1.5, g?: T.Vector3) {
    const decay=Math.exp(-dt*drag),cool=Math.exp(-dt*6);for (let i = 0; i < MAX; i++) { if (this.life[i] <= 0) { this.a[i * 4 + 1] = 0; continue; } this.life[i] -= dt; const t = Math.min(1, 1 - this.life[i] / this.max[i]), k = decay;this.age[i]=t;if (g) { this.vel[i * 3] += g.x * dt; this.vel[i * 3 + 1] += g.y * dt; this.vel[i * 3 + 2] += g.z * dt; } for (let q = 0; q < 3; q++) { this.p[i * 3 + q] += this.vel[i * 3 + q] * dt; this.vel[i * 3 + q] *= k; } this.a[i * 4] = this.s0[i] + (this.s1[i] - this.s0[i]) * (1 - (1 - t) ** 2); this.a[i * 4 + 1] = this.al[i] * Math.min(1, t * 12) * (1 - t) ** 1.2; if (this.a[i * 4 + 3] > 0) this.a[i * 4 + 3] *= cool; }
    this.geo.attributes.iP.needsUpdate = true; this.geo.attributes.iA.needsUpdate = true;this.geo.attributes.iAge.needsUpdate=true;
  }
}
