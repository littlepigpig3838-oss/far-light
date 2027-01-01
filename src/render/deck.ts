import * as T from 'three'; import { canvas } from './textures.ts'; import { DECK } from '../sim/bodies.ts';
/** 海上回收船：平台甲板畫著標靶，四角有浮筒與燈 */
export class DeckShip {
  root = new T.Group(); private lamps: T.MeshStandardMaterial;
  constructor() {
    const top = canvas(1024, 1024, (g, W) => { g.fillStyle = '#3b4045'; g.fillRect(0, 0, W, W); for (let i = 0; i < 9000; i++) { g.fillStyle = `rgba(${Math.random() < .5 ? '20,22,24' : '120,118,110'},${Math.random() * .12})`; g.fillRect(Math.random() * W, Math.random() * W, 2 + Math.random() * 22, 2); } g.strokeStyle = '#dcd8cc'; g.lineWidth = 14; for (const r of [400, 210]) { g.beginPath(); g.arc(512, 512, r, 0, 7); g.stroke(); } g.lineWidth = 34; g.strokeStyle = '#d2692a'; g.beginPath(); g.moveTo(420, 420); g.lineTo(604, 604); g.moveTo(604, 420); g.lineTo(420, 604); g.stroke(); const q = g.createRadialGradient(512, 512, 20, 512, 512, 330); q.addColorStop(0, 'rgba(12,12,12,.55)'); q.addColorStop(1, 'rgba(12,12,12,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); });
    const M = (c: number, o = {}) => new T.MeshStandardMaterial({ color: c, roughness: .75, metalness: .2, ...o }), steel = M(0x5b6167), hull = M(0x7a2f22), pale = M(0xc9c6bd); this.lamps = M(0xffd9a0, { emissive: 0xffb050, emissiveIntensity: 2 });
    const add = (m: T.Mesh, x: number, y: number, z: number) => { m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; this.root.add(m); return m; }, B = (w: number, h: number, d: number, m: T.Material) => new T.Mesh(new T.BoxGeometry(w, h, d), m), S = DECK.r * 2, H = DECK.h;
    add(new T.Mesh(new T.PlaneGeometry(S, S), M(0xb0b0b0, { map: top, roughness: .9 })), 0, H + .02, 0).rotation.x = -Math.PI / 2; add(B(S, 1.2, S, steel), 0, H - .6, 0); add(B(S - 5, 5, S - 5, hull), 0, H - 3.4, 0);
    for (const x of [-1, 1]) for (const z of [-1, 1]) { add(B(5, 4.4, 5, steel), x * (DECK.r - 1), H - 1, z * (DECK.r - 1)); add(new T.Mesh(new T.CylinderGeometry(.12, .16, 5, 10), pale), x * (DECK.r + .5), H + 3, z * (DECK.r + .5)); add(new T.Mesh(new T.SphereGeometry(.28, 12, 8), this.lamps), x * (DECK.r + .5), H + 5.6, z * (DECK.r + .5)); }
    add(B(4, 3, 9, pale), -DECK.r + 1, H + 2.6, 0); add(B(3, 2.2, 5, pale), -DECK.r + 1, H + 5, 0); this.root.visible = false;
  }
}
