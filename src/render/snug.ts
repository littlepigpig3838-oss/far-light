import * as T from 'three';
import type { Inst } from '../sim/design.ts';
/** 側掛零件貼緊船身：模型的實際表面常比碰撞外形瘦一點，這裡用射線量出真正的空隙，只移動畫面、不動物理。 */
const cache = new Map<string, number>(), ray = new T.Raycaster(), o = new T.Vector3(), d = new T.Vector3(), q = new T.Quaternion();
const solid = (g: T.Object3D) => { const a: T.Object3D[] = []; g.traverse(x => { if ((x as T.Mesh).isMesh && x.visible && !x.userData.ghost) a.push(x); }); return a; };
const hit = (list: T.Object3D[], from: T.Vector3, dir: T.Vector3) => { ray.set(from, dir); ray.near = 0; ray.far = 12; return ray.intersectObjects(list, false)[0]?.distance ?? null; };
export function gapOf(i: Inst, me: T.Group, dad: T.Group): number {
  const p = i.parent!, key = [i.def.id, p.def.id, i.r0, p.r0.toFixed(2), p.r1.toFixed(2), (i.node.y ?? 0).toFixed(2), (i.x - p.x).toFixed(2), (i.y - p.y).toFixed(2), (i.z - p.z).toFixed(2), i.q.toArray().map(v => v.toFixed(2))].join('|'), c = cache.get(key); if (c !== undefined) return c;
  inward(i, d); const A = solid(me), B = solid(dad); let g = Infinity; const side = new T.Vector3(0, 1, 0).applyQuaternion(p.q).cross(d).normalize();
  for (const f of [.08, .25, .5, .75, .92]) for (const w of [-.12, 0, .12]) {
    o.set(0, i.def.h * f, 0).applyQuaternion(i.q).add(me.position).addScaledVector(side, w * Math.max(.3, i.r0)).addScaledVector(d, -4); const a = hit(B, o, d); if (a === null) continue;
    // 從船身中心往外看，找零件最靠內的表面
    const back = d.clone().negate(), from = o.clone().addScaledVector(d, 6), b = hit(A, from, back); if (b === null) continue; g = Math.min(g, a - (6 - b));
  }
  // 量到的 g 是零件內緣到船身表面的距離；正值才需要往內推
  const v = Number.isFinite(g) ? Math.max(0, Math.min(1.5, g + .012)) : 0, r = v > .013 ? v : 0; cache.set(key, r); return r;
}
/** 從零件指向母件中心軸的方向（船體座標） */
export function inward(i: Inst, out: T.Vector3) { const p = i.parent!; out.set(i.c.x - p.x, i.c.y - p.y, i.c.z - p.z).applyQuaternion(q.copy(p.q).invert()); out.y = 0; if (p.def.box) { Math.abs(out.x) / p.def.box[0] > Math.abs(out.z) / p.def.box[1] ? out.z = 0 : out.x = 0; } if (out.lengthSq() < 1e-6) out.set(0, 0, 1); return out.normalize().negate().applyQuaternion(p.q); }
