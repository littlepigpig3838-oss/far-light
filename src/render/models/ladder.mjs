// 索連結構的爬梯：兩根鋁管、踏桿、固定腳座與磚紅色的抓握標記。y 往上、z 朝外。
const mat = (T, n) => { const m = new T.MeshStandardMaterial(); m.name = n; return m; };
function ladder(T, d) {
  const g = new T.Group(), M = {}, use = n => M[n] ??= mat(T, n), H = d.h, z = d.depth - .035, W = .19, add = (geo, m, x, y, zz) => { const o = new T.Mesh(geo, use(m)); o.position.set(x, y, zz); g.add(o); return o; };
  for (const s of [-1, 1]) { add(new T.CylinderGeometry(.019, .019, H - .04, 18), 'bare_alu', s * W, H / 2, z); for (const y of [.02, H - .02]) add(new T.SphereGeometry(.021, 16, 10), 'dark_metal', s * W, y, z); }
  const n = Math.round(H / .3); for (let i = 0; i < n; i++) { const y = (i + .5) * H / n; add(new T.CylinderGeometry(.014, .014, W * 2, 14).rotateZ(Math.PI / 2), i === n - 1 || i === 0 ? 'paint_b' : 'steel', 0, y, z); for (const s of [-1, 1]) add(new T.CylinderGeometry(.018, .018, .03, 14).rotateZ(Math.PI / 2), 'cast_alu', s * (W - .03), y, z); }
  const f = Math.max(2, Math.round(H / 1)); for (let i = 0; i < f; i++) { const y = .14 + i * (H - .28) / (f - 1); for (const s of [-1, 1]) { add(new T.CylinderGeometry(.012, .012, z, 12).rotateX(Math.PI / 2), 'cast_alu', s * W, y, z / 2); add(new T.BoxGeometry(.075, .09, .012), 'cast_alu', s * W, y, .006); for (const q of [-1, 1]) add(new T.CylinderGeometry(.007, .007, .008, 6).rotateX(Math.PI / 2), 'steel', s * W, y + q * .031, .015); } }
  return g;
}
export const parts = { ladder, ladderL: ladder };
