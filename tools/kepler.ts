// 高偏心率與長時間推進的誤差：和高精度積分、能量守恆、來回推進比較。node tools/kepler.ts
import { Vector3 } from 'three'; import { elements, propagate } from '../src/sim/orbit.ts'; import { HOME } from '../src/sim/universe.ts';
const mu = HOME.mu; let bad = 0; const rows: string[] = [];
for (const rp of [610e3, 700e3, 5e6]) for (const e of [0, .5, .9, .99, .999, .9999, .99999, .999999, 1, 1.000001, 1.0001, 1.01, 2, 20]) for (const f0 of [0, .6, 2.2, 3.0, -3.0, -1]) {
  const p = rp * (1 + e); if (1 + e * Math.cos(f0) < .02 * (1 + e) * (e >= 1 ? 1 : 0)) continue; const k = Math.sqrt(mu / p), R = p / (1 + e * Math.cos(f0)); if (!(R > 0) || R > 1e13) continue; const r0 = new Vector3(R * Math.cos(f0), 0, R * Math.sin(f0)), v0 = new Vector3(-k * Math.sin(f0), 0, k * (e + Math.cos(f0)));
  const a = rp / Math.abs(1 - e || 1e-9), T = 2 * Math.PI * Math.sqrt(a ** 3 / mu), E0 = v0.lengthSq() / 2 - mu / R, H0 = r0.clone().cross(v0).length();
  for (const dt of [60, 3600, 86400, 5e6, 3e8, -3600, ...(e < 1 ? [.5 * T, .999 * T, 7.3 * T] : [])]) {
    const r = r0.clone(), v = v0.clone(); propagate(r, v, mu, dt); const h = r.clone().cross(v).length(), pot = mu / r.length(), sc = Math.max(pot, v.lengthSq() / 2, Math.abs(E0)), dE = Math.abs(v.lengthSq() / 2 - pot - E0) / Math.max(sc, mu / R), dH = Math.abs(h - H0) / H0;
    const b = r.clone(), w = v.clone(); propagate(b, w, mu, -dt); const back = b.distanceTo(r0) / Math.max(R, r.length()); const lim = e < 1 && e > .99995 && dt > T / 3 ? 1e-3 : 1e-5; /* 週期幾千年以上的軌道，受限於數字精度 */ const ok = dE < 1e-6 && dH < lim && back < lim && Number.isFinite(back); if (!ok) { bad++; rows.push(`rp ${rp / 1e3}km e ${e} ν ${f0} dt ${dt.toExponential(1)}：能量 ${dE.toExponential(1)} 角動量 ${dH.toExponential(1)} 來回 ${back.toExponential(1)} r ${r.length().toExponential(2)}`); }
  }
  const o = elements(r0, v0, mu); if (e > 0 && Math.abs(o.pe - rp) / rp > 1e-6) { bad++; rows.push(`elements rp ${rp} e ${e} ν ${f0} pe ${o.pe}`); }
  if (e < 1 && e > .1) { const r = r0.clone(), v = v0.clone(); propagate(r, v, mu, o.tPe); const x = Math.abs(r.length() - rp) / rp; if (x > 1e-3) { bad++; rows.push(`tPe rp ${rp / 1e3}km e ${e} ν ${f0} 差 ${x.toExponential(1)}`); } }
  if (e > 1 && f0 < 0) { const r = r0.clone(), v = v0.clone(); propagate(r, v, mu, o.tPe); const x = Math.abs(r.length() - rp) / rp; if (x > 1e-3) { bad++; rows.push(`雙曲線 tPe rp ${rp / 1e3}km e ${e} ν ${f0} 差 ${x.toExponential(1)}`); } }
}
console.log(rows.slice(0, 40).join('\n')); console.log(`有問題 ${bad} 筆`); if (bad) process.exit(1);
