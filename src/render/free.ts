import * as T from 'three';
/** 場景用完後釋放顯示卡資源。整個遊戲共用的（零件外形、材質快取）不能放掉，不然飛行中的船要重新上傳一次。
 *  共用的有兩種認法：登記在 KEEP 裡，或是在場景搭起來以前就存在（編號比 since 小）。 */
const KEEP = new WeakSet<object>();
export const keep = <X extends object>(x: X): X => { KEEP.add(x); return x; };
/** 有自己釋放方式的模型（整艘船）：交給它自己收 */
export const owners = new WeakMap<T.Object3D, { dispose(): void }>();
export interface Since { g: number; m: number; t: number }
export const mark = (): Since => ({ g: new T.BufferGeometry().id, m: new T.Material().id, t: new T.Texture().id });
export function wipe(root: T.Object3D, since: Since) {
  const own: { dispose(): void }[] = [], done = new Set<object>();
  const walk = (o: T.Object3D) => {
    const c = owners.get(o); if (c) { own.push(c); return; }
    const m = o as T.Mesh, g = m.geometry; if (g && g.id > since.g && !KEEP.has(g) && !done.has(g)) { done.add(g); g.dispose(); }
    for (const q of (Array.isArray(m.material) ? m.material : m.material ? [m.material] : []) as T.Material[]) { if (q.id <= since.m || KEEP.has(q) || done.has(q)) continue; done.add(q); for (const x of Object.values(q)) if (x instanceof T.Texture && x.id > since.t && !KEEP.has(x) && !done.has(x)) { done.add(x); x.dispose(); } q.dispose(); }
    if ((o as T.InstancedMesh).isInstancedMesh) (o as T.InstancedMesh).dispose(); if ((o as T.Light).isLight) (o as T.Light).dispose();
    o.children.forEach(walk);
  };
  walk(root); for (const c of own) c.dispose();
}
