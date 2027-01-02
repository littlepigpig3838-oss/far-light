import * as T from 'three'; import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; import { ARMS, arms } from '../sim/terrain.ts';
/** 托臂塔：兩支長臂沿著塔身升降，等火箭降到兩臂中間再合攏，把它抱住。原點在火箭落下的正下方，塔在 -X 側 */
const D = 15, HALF = 4.4, TOP = 66;
export class ArmTower {
  root = new T.Group(); private car = new T.Group(); private arm: T.Group[] = []; private y = 30; private k = 0; private lamp: T.MeshBasicMaterial;
  constructor(at: (x: number, z: number) => number) {
    const M = (c: number, r = .55, m = .45) => new T.MeshStandardMaterial({ color: c, roughness: r, metalness: m }), steel=M(0xb9bfc1),dark=M(0x203748,.74),red=M(0xac7844,.75,.2), pad = M(0x202324, .95, 0); this.lamp = new T.MeshBasicMaterial({ color: 0xffd9a0 });
    const bag = new Map<T.Material, T.BufferGeometry[]>(), put = (m: T.Material, g: T.BufferGeometry) => { const l = bag.get(m) ?? []; l.push(g.toNonIndexed()); bag.set(m, l); }, flush = (o: T.Object3D) => { for (const [m, l] of bag) { const q = new T.Mesh(mergeGeometries(l), m); q.castShadow = q.receiveShadow = m !== this.lamp; o.add(q); } bag.clear(); };
    const box = (m: T.Material, w: number, h: number, d: number, x: number, y: number, z: number) => put(m, new T.BoxGeometry(w, h, d).translate(x, y, z)), rod = (m: T.Material, r: number, a: number[], b: number[]) => { const A = new T.Vector3(...a as [number, number, number]), B = new T.Vector3(...b as [number, number, number]), v = B.clone().sub(A), g = new T.CylinderGeometry(r, r, v.length(), 8); g.applyQuaternion(new T.Quaternion().setFromUnitVectors(new T.Vector3(0, 1, 0), v.normalize())); const c = A.add(B).multiplyScalar(.5); put(m, g.translate(c.x, c.y, c.z)); };
    // 塔身：四根主柱、斜撐、樓層、塔頂機房
    const x0 = -D - 3.2, s = 3; box(dark, 11, 2.4, 11, x0, .2, 0); for (const a of [-1, 1]) for (const b of [-1, 1]) box(steel, .7, TOP, .7, x0 + a * s, TOP / 2, b * s);
    for (let y = 1.4, i = 0; y < TOP - 4; y += 6, i++) { for (const b of [-1, 1]) { rod(steel, .16, [x0 - s, y, b * s], [x0 + s, y + 6, b * s]); rod(steel, .16, [x0 + s, y, b * s], [x0 - s, y + 6, b * s]); rod(steel, .16, [x0 - s, y, -s * b], [x0 - s, y + 6, s * b]); box(i % 2 ? steel : red, s * 2, .3, .3, x0, y + 6, b * s); } box(steel, .3, .3, s * 2, x0 - s, y + 6, 0); box(dark, s * 2 - .8, .1, s * 2 - .8, x0, y + 6, 0); box(this.lamp, .5, .18, .18, x0, y + 5.6, s + .3); }
    box(dark, 8, 4, 8, x0, TOP + 1.8, 0); box(red, 8.3, .5, 8.3, x0, TOP + 4, 0); rod(steel, .12, [x0, TOP + 4, 0], [x0, TOP + 16, 0]); box(this.lamp, .6, .6, .6, x0, TOP + 16.2, 0); for (const b of [-1, 1]) box(dark, .5, TOP, .5, x0 + s + .5, TOP / 2, b * 1.9); flush(this.root);
    // 滑車和兩支桁架臂
    box(dark, 1.8, 5.4, 9.4, -D + 1, 0, 0); box(red,2,.5,9.8,-D+1,2.7,0);for(let s=-3;s<=3;s++)box(pad,.07,.34,.48,-D+2.02,2.71,s*1.3); for (const b of [-1, 1]) box(steel, 1.4, 6.4, 1.4, -D + 2.2, 0, b * HALF); flush(this.car);
    for (const b of [-1, 1]) { const g = new T.Group(), L = 21; g.position.set(-D + 2.2, 0, b * HALF); for (const y of [-1.7, 1.7]) for (const z of [0, .9]) box(steel, L, .34, .34, L / 2, y * (z ? .8 : 1), b * z); for (let i = 0; i < 9; i++) { const x = i * L / 9, w = L / 9; rod(steel, .12, [x, -1.7, 0], [x + w, 1.7, 0]); rod(steel, .12, [x, 1.4, b * .9], [x + w, -1.4, b * .9]); rod(steel, .1, [x + w, 1.7, 0], [x + w, 1.4, b * .9]); rod(steel, .1, [x + w, -1.7, 0], [x + w, -1.4, b * .9]); } box(pad, 10, .7, .36, D - 2.2, 1.9, -b * .12); box(red, 1.2, 3.8, 1.3, L - .4, 0, b * .4); box(this.lamp, .4, .3, .4, L + .3, 1.6, b * .4); flush(g); this.arm.push(g); this.car.add(g); }
    this.root.add(this.car); this.root.position.set(ARMS.e, at(ARMS.e, -ARMS.n), -ARMS.n);
  }
  /** low：火箭底部離地；len、r：船身長度和半徑；held：已經抱住。沒有火箭要來就給 null */
  update(dt: number, dusk: number, q: { low: number; len: number; r: number; held: boolean } | null) {
    this.root.visible = arms.on; if (!arms.on) return; const want = q ? Math.min(TOP - 5, Math.max(9, arms.perch + q.len * .7)) : 34, near = q ? q.held ? 1 : 1 - Math.min(1, Math.max(0, (q.low - arms.perch - 2) / 34)) : 0;
    this.y += Math.max(-9 * dt, Math.min(9 * dt, want - this.y)); if (q?.held) this.y = want; this.k += Math.max(-.5 * dt, Math.min(.5 * dt, near - this.k)); if (q?.held) this.k = Math.max(this.k, .97);
    this.car.position.y = this.y; const e = this.k * this.k * (3 - 2 * this.k), shut = Math.atan2(HALF - (q?.r ?? 2) - .3, D - 2.2), a = -.62 + (shut + .62) * e; this.arm[0].rotation.y = -a; this.arm[1].rotation.y = a; this.lamp.color.setRGB(.86+2.45*dusk,.67+1.7*dusk,.43+.94*dusk);
  }
}
