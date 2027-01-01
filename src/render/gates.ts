import * as T from 'three'; import type { Gate } from '../sim/school.ts';
/** 飛行學校的環與旗門：位置是天體固定座標，過了會變綠淡出，下一個最亮 */
export class Gates {
  root = new T.Group(); private it: { o: T.Group; g: Gate; m: T.MeshBasicMaterial; h: T.MeshBasicMaterial; k: number; fade: number }[] = [];
  constructor() { this.root.visible = false; }
  set(gs: Gate[], ground: boolean, radius: number, center: T.Vector3) {
    this.clear(); const steel = new T.MeshStandardMaterial({ color: 0xc9c3b4, metalness: .7, roughness: .42 }), dark = new T.MeshStandardMaterial({ color: 0x2c3034, roughness: .7 }); void center; void radius;
    for (const g of gs) {
      const o = new T.Group(), m = new T.MeshBasicMaterial({ color: 0xffa24a, transparent: true, depthWrite: false, side: T.DoubleSide }), h = new T.MeshBasicMaterial({ color: 0xffa24a, transparent: true, opacity: .05, depthWrite: false, side: T.DoubleSide, blending: T.AdditiveBlending }), up = g.p.clone().normalize(), d = g.d.clone().addScaledVector(up, ground ? -g.d.dot(up) : 0).normalize(), x = up.clone().cross(d).normalize(), y = d.clone().cross(x); o.quaternion.setFromRotationMatrix(new T.Matrix4().makeBasis(x, y, d));
      const add = (geo: T.BufferGeometry, mat: T.Material, f?: (q: T.Mesh) => void) => { const q = new T.Mesh(geo, mat); f?.(q); o.add(q); return q; };
      if (ground) { for (const s of [-1, 1]) { add(new T.CylinderGeometry(.09, .12, 4.4, 12), steel, q => q.position.set(s * g.r, 2, 0)); add(new T.CylinderGeometry(.5, .6, .3, 20), dark, q => q.position.set(s * g.r, .05, 0)); add(new T.CylinderGeometry(.17, .17, .55, 16), m, q => q.position.set(s * g.r, 4.4, 0)); } add(new T.BoxGeometry(g.r * 2, .5, .05), m, q => q.position.set(0, 3.8, 0)); add(new T.BoxGeometry(g.r * 2, .06, .1), steel, q => q.position.set(0, 4.1, 0)); }
      else { add(new T.TorusGeometry(g.r, g.r * .03, 12, 96), steel); add(new T.TorusGeometry(g.r * .955, g.r * .022, 10, 96), m); for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2; add(new T.BoxGeometry(g.r * .13, g.r * .07, g.r * .075), m, q => { q.position.set(Math.cos(a) * g.r, Math.sin(a) * g.r, 0); q.rotation.z = a; }); } add(new T.CircleGeometry(g.r * .96, 64), h); }
      const beam = new T.Mesh(new T.CylinderGeometry(ground ? .5 : g.r * .07, ground ? .5 : g.r * .07, ground ? 60 : g.r * 8, 12, 1, true).translate(0, ground ? 30 : g.r * 5, 0), new T.ShaderMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending, side: T.DoubleSide, vertexShader: '#include <common>\n#include <logdepthbuf_pars_vertex>\nvarying float h; void main() { h = uv.y; vec4 mvPosition = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * mvPosition;\n#include <logdepthbuf_vertex>\n}', fragmentShader: '#include <common>\n#include <logdepthbuf_pars_fragment>\nvarying float h; void main() {\n#include <logdepthbuf_fragment>\ngl_FragColor = vec4(vec3(1.3, .62, .2) * pow(1. - h, 1.4) * .55, 1.); }' })); beam.name = 'beam'; o.add(beam);
      this.it.push({ o, g, m, h, k: 1, fade: 1 }); this.root.add(o);
    } this.root.visible = true;
  }
  clear() { for (const q of this.it) q.o.traverse(m => { if (m instanceof T.Mesh) { m.geometry.dispose(); (m.material as T.Material).dispose(); } }); this.root.clear(); this.it = []; this.root.visible = false; }
  /** i 是下一個要過的 */
  update(i: number, t: number, dt: number, W: (p: T.Vector3, o: T.Vector3) => T.Vector3) {
    this.it.forEach((q, k) => { W(q.g.p, q.o.position); if (k < i) { q.fade = Math.max(0, q.fade - dt * .7); q.m.color.setRGB(.25, 1.9, .7); q.h.color.setRGB(.2, 1.2, .5); q.o.visible = q.fade > .01; q.o.getObjectByName('beam')!.visible = false; q.m.opacity = q.fade; q.h.opacity = q.fade * .2; } else { q.fade = 1; q.o.visible = k < i + 4; const now = k === i; q.o.getObjectByName('beam')!.visible = now; const p = now ? 1.7 + Math.sin(t * 4) * .5 : .5; q.m.color.setRGB(1.1 * p, .52 * p, .16 * p); q.m.opacity = now ? 1 : .55; q.h.color.setRGB(1, .55, .2); q.h.opacity = now ? .05 + .02 * Math.sin(t * 4) : 0; } });
  }
}
