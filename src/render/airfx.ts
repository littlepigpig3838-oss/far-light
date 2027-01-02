/** 天氣的樣子：雨絲與沙粒順著同一份風走，遠處被一層層的水氣或沙塵蓋住 */
import * as T from 'three'; import {getVisualQuality,visualPreset,reducedMotion} from './visual-quality.ts'; import type { Air } from '../sim/weather.ts';
const BOX=52,N=1875;
export class AirFx {
  root = new T.Group(); private u = { off: { value: new T.Vector3() }, dir: { value: new T.Vector3() }, col: { value: new T.Color() }, a: { value: 0 } }; private lines: T.LineSegments; private shells: { m: T.Mesh; mat: T.MeshBasicMaterial; r: number }[] = []; private dimK = 0; private last = new T.Vector3(); k = 0;
  constructor() {
    const P = new Float32Array(N * 6), E = new Float32Array(N * 2); let q = 7; const r = () => (q = (q * 16807) % 2147483647) / 2147483647; for (let i = 0; i < N; i++) { const p = [r() * BOX, r() * BOX, r() * BOX]; P.set([...p, ...p], i * 6); E[i * 2 + 1] = 1; } const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(P, 3)); g.setAttribute('e', new T.BufferAttribute(E, 1));
    this.lines = new T.LineSegments(g, new T.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: this.u, vertexShader: `#include <common>\n#include <logdepthbuf_pars_vertex>\nattribute float e; uniform vec3 off, dir; varying float f; void main() { vec3 p = mod(position + off, ${BOX}.) - ${BOX / 2}.; f=(1.-e*.8)*(1.-smoothstep(${BOX / 4}.,${BOX / 2}.,length(p))); gl_Position = projectionMatrix * viewMatrix * vec4(p + cameraPosition - dir * e, 1.);\n#include <logdepthbuf_vertex>\n}`, fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nuniform vec3 col; uniform float a; varying float f; void main() {\n#include <logdepthbuf_fragment>\ngl_FragColor = vec4(col, a * f); }' })); this.lines.frustumCulled = false; this.lines.renderOrder = 6; this.root.add(this.lines);
    for (const r of [18_000, 9000, 4500, 2200, 1100, 550, 280, 140]) { const mat = new T.MeshBasicMaterial({ side: T.BackSide, transparent: true, depthWrite: false, opacity: 0 }), m = new T.Mesh(new T.SphereGeometry(r, 32, 20), mat); m.renderOrder = 5; m.frustumCulled = false; this.root.add(m); this.shells.push({ m, mat, r }); } this.root.visible = false;
  }
  /** up：畫面座標的正上方；wind：畫面座標的風；fade：離地越高越淡 */
  update(air: Air | null, dt: number, up: T.Vector3, wind: T.Vector3, move: T.Vector3, light: number, fade: number) {
    const to = air && fade > 0 ? Math.max(air.rain, air.dust) * fade : 0; this.dimK += (to - this.dimK) * Math.min(1, dt * 1.5); this.k = this.dimK; if (this.dimK < .004 || !air) { this.root.visible = false; return; } this.root.visible=true;this.lines.geometry.setDrawRange(0,Math.floor(Math.min(N,1500*visualPreset(getVisualQuality()).particle))*2); const sand = air.dust > air.rain, L = .05 + .95 * light, c = sand?[.64,.43,.28]:[.52,.63,.72];
    const v = wind.clone().multiplyScalar(sand ? 1.6 : 1).addScaledVector(up, sand ? -.6 : -8.5).sub(move); this.u.off.value.addScaledVector(v, dt); for (const k of ['x', 'y', 'z'] as const) this.u.off.value[k] = ((this.u.off.value[k] % BOX) + BOX) % BOX; this.u.dir.value.copy(v).multiplyScalar(sand ? .02 : .045).clampLength(0, 3); this.u.col.value.setRGB(c[0] * L * 1.3, c[1] * L * 1.3, c[2] * L * 1.3); this.u.a.value=Math.min(.43,this.dimK*(sand?.43:.48))*(reducedMotion()?.68:1); this.lines.visible = true; void this.last;
    // 每層蓋住它後面的東西；穿過越多層，累積得越濃
    for (const s of this.shells) { const seg = s.r * .5, a = 1 - Math.exp(-seg * 2.2 / Math.max(120, air.view)); s.mat.opacity = Math.min(.92, a) * Math.min(1, this.dimK * 1.6); s.mat.color.setRGB(c[0] * L * .8, c[1] * L * .8, c[2] * L * .8); }
  }
}
