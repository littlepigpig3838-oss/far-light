import { addSolid } from '../sim/solid.ts';
import * as T from 'three';
import { CLUES, spotOf, type Clue } from '../sim/clue.ts'; import { BODY, floor, type Body } from '../sim/bodies.ts'; import { canvas } from './textures.ts';
/** 燈塔的共用零件；過場動畫也用同一座 */
export function towerKit() {
    const pts = [[2.6, -1.5], [2.6, 0], [2.35, .25], [1.55, 1.2], [1.12, 4], [.92, 8], [.9, 10.4], [1.35, 11], [1.4, 11.25], [1.05, 11.35]].map(([x, y]) => new T.Vector2(x, y)), body = new T.LatheGeometry(pts, 12), cap = new T.LatheGeometry([[1.3, 12.9], [1.34, 13.05], [.7, 13.7], [.06, 14.5], [0, 14.6]].map(([x, y]) => new T.Vector2(x, y)), 12), lamp = new T.CylinderGeometry(.62, .62, 1.55, 24, 1, true).translate(0, 12.12, 0), post = new T.CylinderGeometry(.045, .045, 1.6, 6), door = new T.BoxGeometry(.9, 2, .3).translate(0, 1, 1.72).rotateX(-.05), step = new T.CylinderGeometry(3.6, 3.9, 1.8, 12).translate(0, -.75, 0), band = new T.TorusGeometry(1, .05, 6, 36).rotateX(Math.PI / 2);
    const porc = new T.MeshPhysicalMaterial({ color: 0xe6e4dc, roughness: .34, clearcoat: .5, clearcoatRoughness: .3, flatShading: true, envMapIntensity: .7 }), brass = new T.MeshStandardMaterial({ color: 0x8c6a34, metalness: .9, roughness: .35 }), dark = new T.MeshStandardMaterial({ color: 0x14191d, roughness: .6 });
    const tex = canvas(128, 128, (g, W) => { const q = g.createRadialGradient(W / 2, W / 2, 0, W / 2, W / 2, W / 2); q.addColorStop(0, 'rgba(255,244,214,1)'); q.addColorStop(.12, 'rgba(255,220,150,.75)'); q.addColorStop(.4, 'rgba(255,190,100,.16)'); q.addColorStop(1, 'rgba(255,180,90,0)'); g.fillStyle = q; g.fillRect(0, 0, W, W); });
    return { solid: [body, step, cap], build() { const g = new T.Group(), ring = new T.MeshBasicMaterial({ color: 0xffdf9a, side: T.DoubleSide }); g.add(new T.Mesh(step, porc), new T.Mesh(body, porc), new T.Mesh(cap, brass), new T.Mesh(door, dark), new T.Mesh(lamp, ring)); for (let i = 0; i < 8; i++) { const p = new T.Mesh(post, brass); p.position.set(Math.cos(i * Math.PI / 4) * 1.02, 12.1, Math.sin(i * Math.PI / 4) * 1.02); g.add(p); } for (const [y, r] of [[1.3, 1.53], [4, 1.13], [8, .95]]) { const m = new T.Mesh(band, brass); m.position.y = y; m.scale.set(r, 1, r); g.add(m); }
      const glow = new T.Sprite(new T.SpriteMaterial({ map: tex, blending: T.AdditiveBlending, depthWrite: false, transparent: true })); glow.position.y = 12.1; g.add(glow); g.traverse(o => { if ((o as T.Mesh).isMesh) o.castShadow = o.receiveShadow = true; }); return { g, glow, ring }; } };
}
/** 舊燈塔：十四公尺高的白瓷塔，每 11 秒亮一次，很遠就看得到那一點光 */
export class Towers {
  root = new T.Group(); private list: { c: Clue; g: T.Group; glow: T.Sprite; ring: T.MeshBasicMaterial; p: T.Vector3 }[] = [];
  constructor() {
    const kit = towerKit(); for (const c of CLUES) {
      const B = BODY[c.body], d = spotOf(c), { g, glow, ring } = kit.build(); g.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), d); if (c.id === 'rust') g.quaternion.multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1, 0, .3).normalize(), .16)); g.visible = false; this.root.add(g); const p = d.clone().multiplyScalar(B.radius + floor(B, d) - .2); for (const geo of kit.solid) addSolid(B.id, 'tower', { pos: geo.attributes.position.array, index: geo.index!.array }, new T.Matrix4().compose(p, g.quaternion, new T.Vector3(1, 1, 1))); this.list.push({ c, g, glow, ring, p });
    }
  }
  update(at: (b: Body) => { p: T.Vector3; q: T.Quaternion }, t: number) {
    const k = t % 11, pulse = Math.exp(-((k - 1) ** 2) / .16) + .07; for (const x of this.list) { const { p, q } = at(BODY[x.c.body]); if (!x.g.userData.q) x.g.userData.q = x.g.quaternion.clone(); x.g.position.copy(x.p).applyQuaternion(q).add(p); const L = x.g.position.length(); x.g.visible = L < 180_000; if (!x.g.visible) continue; x.g.quaternion.copy(q).multiply(x.g.userData.q as T.Quaternion); x.glow.scale.setScalar(Math.max(9, L * .035) * (.35 + pulse)); (x.glow.material as T.SpriteMaterial).opacity = Math.min(1, pulse); x.ring.color.setRGB(.9 + 9 * pulse, .7 + 7 * pulse, .4 + 4 * pulse); for (const o of x.g.children) if (o !== x.glow) o.visible = L < 20_000; }
  }
}
