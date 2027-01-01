import * as T from 'three'; import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
/** 把固定不動的零碎模型依材質合成一塊，畫面一樣但繪製次數少很多。
 *  movers 是之後會自己移動、旋轉或縮放的群組，各自合併，不和外面混在一起；skip 整組不碰。 */
/** 整枚火箭固定的外殼依材質合成幾大塊，原本的零件先藏起來；要拆開時呼叫 undo 就變回一件一件 */
export function pack(root: T.Object3D, skip: Set<T.Object3D>) {
  root.updateMatrixWorld(true); const bags = new Map<string, T.Mesh[]>(), hid: T.Mesh[] = [], made: T.Mesh[] = [];
  const walk = (o: T.Object3D) => { for (const c of o.children) { if (skip.has(c) || !c.visible) continue; const m = c as T.Mesh, mt = m.material as T.Material;
    if (m.isMesh && !(m as T.InstancedMesh).isInstancedMesh && !Array.isArray(mt) && !mt.transparent && m.renderOrder === 0 && !m.userData.own && m.matrixWorld.determinant() > 0 && Object.keys(m.geometry.attributes).sort().join() === 'normal,position,uv') { const k = `${mt.uuid}|${m.castShadow}|${m.receiveShadow}`, b = bags.get(k); b ? b.push(m) : bags.set(k, [m]); if (m.children.length) continue; }
    walk(c); } }; walk(root);
  const inv = root.matrixWorld.clone().invert(), M = new T.Matrix4();
  for (const list of bags.values()) { const L = list.filter(m => !m.children.length); if (L.length < 2) continue; const all = L.every(m => m.geometry.index), g = mergeGeometries(L.map(x => { let q = x.geometry.clone(); if (q.index && !all) q = q.toNonIndexed(); return q.applyMatrix4(M.multiplyMatrices(inv, x.matrixWorld)); })); if (!g) continue; const o = new T.Mesh(g, L[0].material); o.castShadow = L[0].castShadow; o.receiveShadow = L[0].receiveShadow; for (const x of L) { x.visible = false; hid.push(x); } root.add(o); made.push(o); }
  return () => { for (const x of hid) x.visible = true; for (const o of made) { o.removeFromParent(); o.geometry.dispose(); } hid.length = made.length = 0; };
}
export function fuse(root: T.Object3D, movers = new Set<T.Object3D>(), skip = new Set<T.Object3D>()) {
  root.updateMatrixWorld(true); const bags = new Map<string, { m: T.Mesh; list: T.Mesh[] }>(), later: T.Object3D[] = [];
  const walk = (o: T.Object3D) => { for (const c of o.children) { if (skip.has(c) || !c.visible) continue; if (movers.has(c)) { later.push(c); continue; }
    const m = c as T.Mesh, mt = m.material as T.Material; if (m.isMesh && !(m as T.InstancedMesh).isInstancedMesh && !Array.isArray(mt) && !mt.transparent && !m.children.length && m.renderOrder === 0 && !(m.geometry as T.InstancedBufferGeometry).isInstancedBufferGeometry && Object.keys(m.geometry.attributes).sort().join() === 'normal,position,uv') { const k = `${mt.uuid}|${m.castShadow}|${m.receiveShadow}`, b = bags.get(k); b ? b.list.push(m) : bags.set(k, { m, list: [m] }); }
    walk(c); } }; walk(root);
  const inv = root.matrixWorld.clone().invert(), M = new T.Matrix4();
  for (const { m, list } of bags.values()) { if (list.length < 2) continue; const g = mergeGeometries(list.map(x => { M.multiplyMatrices(inv, x.matrixWorld); let q = x.geometry.clone(); if (q.index) q = q.toNonIndexed(); q.applyMatrix4(M); return q; })); if (!g) continue; const o = new T.Mesh(g, m.material); o.castShadow = m.castShadow; o.receiveShadow = m.receiveShadow; for (const x of list) x.removeFromParent(); root.add(o); }
  for (const c of later) fuse(c, movers, skip);
}
