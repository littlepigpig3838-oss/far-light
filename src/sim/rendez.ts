import { Vector3 } from 'three';
import { pair } from './dock.ts'; import { fmtT, type Advice } from './guide.ts'; import { closest, meet } from './plan.ts'; import type { Vessel } from './vessel.ts';
/** 會合與對接的導引：遠的時候靠機動點，近了改用相對速度，最後用姿態噴嘴慢慢貼上去 */
const A = (text: string, x: Partial<Advice> = {}): Advice => ({ text, dir: null, sas: 'hold', throttle: 0, stage: false, warp: 1, ...x });
const braking = new WeakSet<Vessel>();
export function dockAdvise(s: Vessel): Advice | null {
  const m = s.mate; if (!m || m.phase !== 'fly' || s.phase !== 'fly' || m.body !== s.body || !s.canGuide) return null; const p = pair(s, m), to = m.r.clone().sub(s.r), D = to.length(), vr = s.v.clone().sub(m.v), V = vr.length(), am = s.maxThrust() / s.mass;
  // 兩條軌道的方向差太多：要把整個速度轉過去，燃料不夠就別開始，免得煞到掉進大氣
  if (!s.node && D > 300) { const h = (x: Vessel) => x.r.clone().cross(x.v).normalize(), a = h(s).angleTo(h(m)), need = Math.max(D < 30_000 ? V : 0, 2 * Math.min(s.v.length(), m.v.length()) * Math.sin(a / 2)); if (a > .1 && need > s.deltaV * .95 && need > 60) return A(a > 2.6 ? `「${m.design.name}」是反方向繞的，追不上。要朝同一個方向重新發射` : `兩條軌道斜了 ${(a * 57.3).toFixed(0)}°，轉過去要 ${need.toFixed(0)} m/s，燃料只剩 ${s.deltaV.toFixed(0)}。先留在軌道上，下次多帶燃料`, { no: true }); }
  if (s.node) { const n = s.node, v = s.nodeVec(new Vector3()), L = v.length(); if (L < .03) { s.node = null; s.cutoff = true; return A('變軌完成'); } if (n.rem && (L < .05 || L < 2 && s.nose().dot(v) < 0)) { s.node = null; return A('變軌完成'); } if (am <= 0) return s.thrustLater ? A('先啟動下一節引擎', { stage: true, sas: 'node' }) : null; const w = n.t - L / am / 2 - s.t; if (w > 0 && !n.rem) return A(`會合變軌：${fmtT(w)}後朝機動標記點火`, { sas: 'node', warp: w > 45 ? Math.min(100, Math.max(1, (w - 30) / 2)) : 1 }); return A(`會合變軌：還差 ${L.toFixed(0)} m/s`, { sas: 'node', throttle: s.nose().dot(v) / L > .985 ? Math.min(1, Math.max(.01, L / am / 1.5)) : 0 }); }
  // 相對速度很快時（軌道斜很多）要提早煞車，等靠近才煞就衝過頭了
  const brake = () => { const u = vr.clone().divideScalar(-V); return A(`對齊速度：還差 ${V.toFixed(0)} m/s`, { dir: u, sas: 'guide', throttle: s.nose().dot(u) > .97 ? Math.min(1, V / Math.max(.1, am) / 1.5) : 0 }); };
  if (braking.has(s)) { if (V > 25 && am > 0) return brake(); braking.delete(s); }
  const half = V / Math.max(.2, am) / 2; if (V > 60 && half > 12 && am > 0) { const { d: best, dt: bt } = closest(s, m); if (best < 12_000 && bt < half + 8 || D < 12_000) { braking.add(s); return brake(); } if (best < 12_000) return A(`正在接近 ${m.design.name}，${fmtT(bt)}後最靠近`, { sas: 'relretro', warp: Math.min(100, Math.max(1, (bt - half - 60) / 3)) }); }
  if (D > 30_000) { const { d: best, dt: bt } = closest(s, m); if (best < 12_000) return A(`正在接近 ${m.design.name}，${fmtT(bt)}後最靠近`, { sas: 'prograde', warp: Math.min(bt > 6000 ? 1000 : 100, Math.max(1, (bt - 120) / 3)) }); return A(`按 P 讓電腦算出飛去「${m.design.name}」的航線`, { plan: 'meet', sas: 'prograde' }); }
  // 還在互相靠近就先滑行到最近的地方，再煞車。太早朝它衝，會把自己的軌道壓進地面
  if (D > 4000 && V > 9 && !(s.throttle > 0)) { let best = D, bt = 0; const P = Math.min(s.orbit.period, 1e5) * .3; for (let k = 1; k <= 60; k++) { const t = P * k / 60, d = s.at(t).distanceTo(m.at(t)); if (d < best) { best = d; bt = t; } } const stop = V / Math.max(.2, am) + 25; if (best < Math.min(12_000, D * .6) && bt > stop) return A(`正在接近 ${m.design.name}，${fmtT(bt)}後最靠近`, { sas: 'relretro', warp: Math.min(20, Math.max(1, (bt - stop) / 3)) }); }
  if (D > 6000 && s.orbit.pe - s.body.radius < s.body.railAlt * .6) return A(`近點太低了，按 P 重新算飛去「${m.design.name}」的航線`, { plan: 'meet', sas: 'prograde' });
  const dry = !s.rcsPush || s.mono <= 0, sos = !p && m.feats.has('sos');
  if (sos && D <= 220 && V <= 9) { const L = to.clone().normalize(), want = L.multiplyScalar(D > 26 ? Math.min(3, Math.max(.3, (D - 24) * .05)) : D < 12 ? -.3 : 0); return A(dry ? '沒有姿態噴嘴，用小推力慢慢靠近，相距 40 公尺內就能接人' : D < 40 && V < 1 ? '夠近了，按 E 接人' : `慢慢靠近：相距 ${D.toFixed(0)} 公尺，速度差 ${V.toFixed(1)} m/s`, { sas: 'hold', trans: want.sub(vr) }); }
  if (!p && !sos && D <= 300 && V <= 9) return V > 1.5 && am > 0 ? brake() : A('已經會合。兩艘船要有同口徑的空對接口才能對接', { sas: 'relretro', throttle: 0 });
  const los = to.clone().normalize();
  if (D > 220 || V > 9) {
    const ab = Math.max(.15, am * .5), want = los.clone().multiplyScalar(Math.min(120, Math.sqrt(2 * ab * Math.max(0, D - 90)) * .8, Math.max(2.5, D / 25))), e = want.sub(vr), L = e.length(); if (am > 0 && L > (s.throttle > 0 ? .35 : Math.max(1.5, D / 250))) { const d = e.divideScalar(L); return A(`靠近中：相距 ${D > 1000 ? (D / 1000).toFixed(1) + ' km' : D.toFixed(0) + ' m'}`, { dir: d, sas: 'guide', throttle: s.nose().dot(d) > .985 ? Math.min(1, Math.max(.01, L / am / 1.5)) : 0 }); }
    if (am <= 0 && L > 1 && !dry) return A('用姿態噴嘴修正靠近', { trans: e.multiplyScalar(.6), sas: 'hold' }); return A(`靠近中：相距 ${D > 1000 ? (D / 1000).toFixed(1) + ' km' : D.toFixed(0) + ' m'}`, { dir: los, sas: 'guide', warp: Math.min(4, Math.max(1, D / Math.max(1, V) / 30)), trans: new Vector3() });
  }
  if (!p) return null;
  // 近距離：對正對接口，先到正前方 12 公尺，再慢慢推進去
  const up = p.da.dot(s.nose()) > .5, dir = p.db.clone().multiplyScalar(up ? -1 : 1); if (Math.abs(p.da.dot(s.nose())) < .5) return A('對接口裝在側面，請手動對正', { sas: 'relretro' });
  const ahead = -p.gap.dot(p.db), lat = p.gap.clone().addScaledVector(p.db, ahead), line = p.side < .6 + Math.max(0, ahead) * .06 && ahead > -.5, goal = p.gap.clone(); if (!line) goal.addScaledVector(p.db, 14); if (!line && ahead < 6 && p.side < 9) goal.copy(p.db).multiplyScalar(18).addScaledVector(lat, lat.lengthSq() > .01 ? -9 / lat.length() : 0);     // 繞到對接口前面
  const gl = goal.length(), v = goal.multiplyScalar(gl ? Math.min(line ? Math.max(.25, ahead * .08) : 2.5, gl * .15 + .05) / gl : 0); if (line) v.addScaledVector(lat, .25); if (p.ang > .12 && line) v.addScaledVector(p.db, Math.max(0, Math.min(.5, ahead * .1))); const e = v.sub(vr);
  return A(dry ? '要有姿態噴嘴和單推進劑才能精準靠泊' : p.ang > .15 ? `轉向對正，還差 ${(p.ang * 57.3).toFixed(0)}°` : `靠泊中：${Math.max(0, p.dist).toFixed(1)} m，偏移 ${p.side.toFixed(1)} m，接觸速度要低於 1.5 m/s`, { dir, sas: 'guide', trans: e.multiplyScalar(1.4) });
}
const latch = [0, 0, 0];
/** 手動平移：靠近別的船時放輕力道；照提示按住的方向，推夠了會自己停，放開再按就能繼續推 */
export function nudge(s: Vessel, a: Advice | null, x: number, y: number, z: number) {
  const m = s.mate, near = m && m.body === s.body && s.r.distanceTo(m.r) < 500, k = near ? Math.min(1, .4 * s.mass / Math.max(1, s.rcsPush)) : 1, d = near && a?.trans ? a.trans.clone().applyQuaternion(s.q.clone().invert()).toArray() : null;
  const o = [x, y, z].map((v, i) => { if (!v) { latch[i] = 0; return 0; } const need = d ? d[i] * v : 0; if (!latch[i]) latch[i] = need > .05 ? 1 : 2; if (latch[i] === 1 && d && need <= .03) latch[i] = 3; return latch[i] === 3 ? 0 : v * k; }); s.trans.set(o[0], o[1], o[2]);
}
export { meet };
