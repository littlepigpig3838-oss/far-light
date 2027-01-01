import * as T from 'three'; import { Crew } from './crew.ts';
/** 太空人中心：四位組員即時畫在各自的小窗裡，離開頁面就釋放 */
export class Roster {
  private r: T.WebGLRenderer | null = null; private list: { c: Crew; s: T.Scene; g: CanvasRenderingContext2D; mood: number }[] = []; private id = 0; private last = 0; private cam = new T.PerspectiveCamera(24, 1, .05, 10); private down = new T.Vector3(0, -9.8, 0);
  start(cv: HTMLCanvasElement[]) {
    this.stop(); if (!cv.length) return; const W = cv[0].width, H = cv[0].height, r = this.r = new T.WebGLRenderer({ antialias: true, alpha: false }); r.setSize(W, H, false); r.toneMapping = T.ACESFilmicToneMapping; r.toneMappingExposure = .95; this.cam.aspect = W / H; this.cam.updateProjectionMatrix(); this.cam.position.set(.05, -.02, 1.28); this.cam.lookAt(0, -.115, 0);
    cv.forEach((e, k) => { const s = new T.Scene(), c = new Crew(k), L = (h: number, i: number, x: number, y: number, z: number) => { const l = new T.DirectionalLight(h, i); l.position.set(x, y, z); s.add(l); }; s.background = new T.Color(0x23292b); L(0xffe6c8, 2.2, -1.2, 1.4, 2); L(0xffe9d2, 1, .5, -1.3, 2); L(0x9fbccb, 2.2, 1.5, .8, -1.4); s.add(c.root, new T.HemisphereLight(0xb9c4c8, 0x3a342c, .8)); const q = { c, s, g: e.getContext('2d')!, mood: .5 + k * .08 }; e.addEventListener('pointerenter', () => { q.mood = 1; c.greet(); }); e.addEventListener('pointerleave', () => q.mood = .5 + k * .08); this.list.push(q); });
    this.last = 0; const step = (t: number) => { this.id = requestAnimationFrame(step); if (t - this.last < 30) return; const dt = Math.min(.05, (t - this.last) / 1000); this.last = t; if (!cv[0].isConnected) return this.stop(); for (const q of this.list) { q.c.update(dt, this.down, q.mood, 0); r.render(q.s, this.cam); q.g.drawImage(r.domElement, 0, 0); } }; this.id = requestAnimationFrame(step);
  }
  stop() { cancelAnimationFrame(this.id); for (const q of this.list) q.s.traverse(o => { const m = o as T.Mesh; m.geometry?.dispose?.(); (m.material as T.Material | undefined)?.dispose?.(); }); this.list = []; this.r?.dispose(); this.r?.forceContextLoss(); this.r = null; }
}
