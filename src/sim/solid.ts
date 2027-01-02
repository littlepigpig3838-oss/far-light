import { Matrix4, Vector3 } from 'three';
/** 地面上的實體：外星大岩石、石塊、舊燈塔。座標都是天體的地表座標（公尺）。
 *  畫面種下石頭時登記，移除時取消；船與太空人拿自己的點來問「有沒有陷進去」。 */
export interface Tri { pos: ArrayLike<number>; index: ArrayLike<number> | null }
export interface Solid { inverse?:Matrix4;key: string; c: Vector3; r: number; src: Tri; m: Matrix4; /** 用到時才展開：相對中心的三角形與格子 */ t?: Float64Array; cell?: Map<number, number[]>; s?: number }
const all = new Map<string, Map<string, Solid[]>>(), v = new Vector3(), a = new Vector3(), b = new Vector3(), c = new Vector3(), q = new Vector3(), n = new Vector3(), e1 = new Vector3(), e2 = new Vector3();
/** 登記一個物件。m 把模型座標轉到地表座標 */
export function addSolid(body: string, key: string, src: Tri, m: Matrix4) {
  const P = src.pos; let R = 0; const o = new Vector3(), B0 = new Vector3(1e9, 1e9, 1e9), B1 = new Vector3(-1e9, -1e9, -1e9); for (let i = 0; i < P.length; i += 3) { v.set(P[i], P[i + 1], P[i + 2]); B0.min(v); B1.max(v); } o.copy(B0).add(B1).multiplyScalar(.5); const mid = o.clone().applyMatrix4(m); for (let i = 0; i < P.length; i += 3) R = Math.max(R, v.set(P[i], P[i + 1], P[i + 2]).applyMatrix4(m).distanceTo(mid));
  let M = all.get(body); if (!M) all.set(body, M = new Map()); const L = M.get(key) ?? []; L.push({ key, c: mid, r: R, src, m: m.clone() }); M.set(key, L);
}
export function dropSolid(body: string, key: string) { all.get(body)?.delete(key); }
/** p 附近 R 公尺內的物件 */
export function solidsNear(body: string, p: Vector3, R: number): Solid[] { const o: Solid[] = [], M = all.get(body); if (M) for (const L of M.values()) for (const s of L) if (s.c.distanceTo(p) < s.r + R) o.push(s); return o; }
const id = (x: number, y: number, z: number) => (x + 512) * 1048576 + (y + 512) * 1024 + (z + 512);
function open(s: Solid) {
  const P = s.src.pos, I = s.src.index, N = I ? I.length : P.length / 3, t = s.t = new Float64Array(N * 3), S = s.s = Math.max(.6, s.r / 9), C = s.cell = new Map(), pad = 1.2; for (let i = 0; i < N; i++) { const k = I ? I[i] : i; v.set(P[k * 3], P[k * 3 + 1], P[k * 3 + 2]).applyMatrix4(s.m).sub(s.c); t[i * 3] = v.x; t[i * 3 + 1] = v.y; t[i * 3 + 2] = v.z; }
  for (let i = 0; i < N / 3; i++) { const o = i * 9, lo = [0, 1, 2].map(k => Math.floor((Math.min(t[o + k], t[o + 3 + k], t[o + 6 + k]) - pad) / S)), hi = [0, 1, 2].map(k => Math.floor((Math.max(t[o + k], t[o + 3 + k], t[o + 6 + k]) + pad) / S)); for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) { const k = id(x, y, z), L = C.get(k); if (L) L.push(o); else C.set(k, [o]); } }
}
/** 三角形上離 p 最近的點 */
function closest(p: Vector3, out: Vector3) {
  e1.subVectors(b, a); e2.subVectors(c, a); const ap = v.subVectors(p, a), d1 = e1.dot(ap), d2 = e2.dot(ap); if (d1 <= 0 && d2 <= 0) return out.copy(a); const bp = v.subVectors(p, b), d3 = e1.dot(bp), d4 = e2.dot(bp); if (d3 >= 0 && d4 <= d3) return out.copy(b); const vc = d1 * d4 - d3 * d2; if (vc <= 0 && d1 >= 0 && d3 <= 0) return out.copy(a).addScaledVector(e1, d1 / (d1 - d3));
  const cp = v.subVectors(p, c), d5 = e1.dot(cp), d6 = e2.dot(cp); if (d6 >= 0 && d5 <= d6) return out.copy(c); const vb = d5 * d2 - d1 * d6; if (vb <= 0 && d2 >= 0 && d6 <= 0) return out.copy(a).addScaledVector(e2, d2 / (d2 - d6)); const va = d3 * d6 - d5 * d4; if (va <= 0 && d4 - d3 >= 0 && d5 - d6 >= 0) return out.copy(b).addScaledVector(v.subVectors(c, b), (d4 - d3) / (d4 - d3 + d5 - d6));
  const k = 1 / (va + vb + vc); return out.copy(a).addScaledVector(e1, vb * k).addScaledVector(e2, vc * k);
}
export interface Touch { /** 朝外的法線 */ n: Vector3; /** 陷進去多深（含半徑） */ pen: number }
/** 半徑 rad 的小球在 p：碰到就回傳推開的方向與深度。薄石片也不會穿過去，因為只看 1.2 公尺內的表面 */
/** 在每個站體的局部座標裁切線段。保留最先穿入的表面，從內往外不再碰撞。 */
export function sweepStation(list:Solid[],start:Vector3,end:Vector3,radius=0):Touch|null{
 let closest=Infinity,result:Touch|null=null
 const from=new Vector3(),to=new Vector3(),normal=new Vector3()
 for(const s of list){
  if(!s.key.startsWith('station:'))continue
  const m=s.inverse??=s.m.clone().invert()
  from.copy(start).applyMatrix4(m);to.copy(end).applyMatrix4(m)
  let enter=0,exit=1,axis=-1,side=0
  for(let i=0;i<3;i++){
   const h=.5+radius/normal.setFromMatrixColumn(s.m,i).length()
   const p=from.getComponent(i),d=to.getComponent(i)-p
   if(Math.abs(d)<1e-12){if(Math.abs(p)>h){exit=-1;break}continue}
   const sign=d>0?-1:1
   const a=(sign*h-p)/d,b=(-sign*h-p)/d
   if(a>=enter){enter=a;axis=i;side=sign}
   exit=Math.min(exit,b)
   if(enter>exit)break
  }
  if(axis<0||enter>exit||enter>=closest)continue
  closest=enter
  const n=normal.setFromMatrixColumn(s.m,axis).normalize().multiplyScalar(side).clone()
  result={n,pen:Math.max(.001,(1-enter)*(start.dot(n)-end.dot(n)))}
 }
 return result
}
export function touch(L: Solid[], p: Vector3, rad = 0): Touch | null {
  let best: Touch | null = null; for (const s of L) {
    if (p.distanceTo(s.c) > s.r + rad) continue; if (!s.t) open(s); const S = s.s!, l = q.subVectors(p, s.c).clone(), T = s.cell!.get(id(Math.floor(l.x / S), Math.floor(l.y / S), Math.floor(l.z / S))); if (!T) continue; let bd = 1.2, side = 0; const near = new Vector3(), bn = new Vector3(), t = s.t!;
    for (const o of T) { a.set(t[o], t[o + 1], t[o + 2]); b.set(t[o + 3], t[o + 4], t[o + 5]); c.set(t[o + 6], t[o + 7], t[o + 8]); closest(l, q); const d = q.distanceTo(l); if (d > bd + 1e-6) continue; n.crossVectors(e1.subVectors(b, a), e2.subVectors(c, a)); if (n.lengthSq() < 1e-12) continue; n.normalize(); const w = v.subVectors(l, q).dot(n); if (d < bd - 1e-6 || Math.abs(w) > Math.abs(side)) { bd = Math.min(bd, d); side = w; near.copy(q); bn.copy(n); } }
    if (bd >= 1.2) continue; const pen = side < 0 ? bd + rad : rad - bd; if (pen <= 0 || best && pen <= best.pen) continue; const out = bd > 1e-4 ? near.sub(l).multiplyScalar((side < 0 ? 1 : -1) / bd) : bn; best = { n: out.clone(), pen };
  } return best;
}
