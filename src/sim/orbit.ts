import { Vector3 } from 'three';

export interface Orbit {
  a: number; e: number; ap: number; pe: number; period: number; n: number; M: number;
  tAp: number; tPe: number; P: Vector3; Q: Vector3; h: Vector3; nu: number; p: number;
}
/** 由位置速度求軌道要素。ap、pe 是到星球中心的距離；雙曲線的 ap 為 Infinity。 */
export function elements(r: Vector3, v0: Vector3, mu: number): Orbit {
  // 筆直往上或往下沒有軌道平面，近點角算不出來：當成帶一點點橫向速度（圓軌道速度的千分之一）
  let v = v0; const pMin = 1e-6 * r.length(); if (r.clone().cross(v0).lengthSq() / mu < pMin * .99) { const s = r.clone().cross(Math.abs(r.y) < .9 * r.length() ? new Vector3(0, 1, 0) : new Vector3(1, 0, 0)).cross(r).normalize(), R0 = r.length(); v = r.clone().multiplyScalar(v0.dot(r) / (R0 * R0)).addScaledVector(s, Math.sqrt(pMin * mu) / R0); }
  const R = r.length(), h = r.clone().cross(v), hl = h.length();
  const ev = v.clone().cross(h).divideScalar(mu).addScaledVector(r, -1 / R);
  let e = ev.length(), a = 1 / (2 / R - v.lengthSq() / mu); const p = hl * hl / mu;
  // 剛好（或幾乎剛好）逃得掉：拋物線沒有週期，當成極接近拋物線的雙曲線來算
  if (Math.abs(R / a) < 1e-6) a = -R * 1e6; if (a < 0) e = Math.max(1 + 1e-13, Math.sqrt(1 + p / -a));
  const P = e > 1e-9 ? ev.clone().divideScalar(e) : r.clone().divideScalar(R);
  const W = h.clone().divideScalar(hl || 1), Q = W.clone().cross(P);
  const nu = Math.atan2(r.dot(Q), r.dot(P)), pe = p / (1 + e);
  if (e >= 1 - 1e-12 && a > 0) {   // 筆直往上或往下，但逃不掉：會有最高點，再掉回來
    const n = Math.sqrt(mu / a ** 3), T = 2 * Math.PI / n, E0 = Math.acos(Math.max(-1, Math.min(1, 1 - R / a))), E = r.dot(v) < 0 ? 2 * Math.PI - E0 : E0, M = E - Math.sin(E);
    return { a, e, ap: 2 * a, pe, period: T, n, M, tAp: ((Math.PI - M + 2 * Math.PI) % (2 * Math.PI)) / n, tPe: (2 * Math.PI - M) / n, P, Q, h, nu, p };
  }
  if (e >= 1 || a <= 0) {
    const n = Math.sqrt(mu / Math.abs(a) ** 3);
    const H = 2 * Math.atanh(Math.max(-.9999999, Math.min(.9999999, Math.sqrt(Math.max(0, e - 1) / (e + 1)) * Math.tan(nu / 2))));
    const M = e * Math.sinh(H) - H;
    return { a, e, ap: Infinity, pe, period: Infinity, n, M, tAp: Infinity, tPe: M < 0 ? -M / n : Infinity, P, Q, h, nu, p };
  }
  const n = Math.sqrt(mu / a ** 3), E = 2 * Math.atan2(Math.sqrt(1 - e) * Math.sin(nu / 2), Math.sqrt(1 + e) * Math.cos(nu / 2));
  const T = 2 * Math.PI / n, M = ((E - e * Math.sin(E)) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI);
  return { a, e, ap: a * (1 + e), pe, period: T, n, M, tAp: ((Math.PI - M + 2 * Math.PI) % (2 * Math.PI)) / n, tPe: (2 * Math.PI - M) / n, P, Q, h, nu, p };
}
export function pointAt(o: Orbit, nu: number, out = new Vector3()) {
  const r = o.p / (1 + o.e * Math.cos(nu));
  return out.set(0, 0, 0).addScaledVector(o.P, r * Math.cos(nu)).addScaledVector(o.Q, r * Math.sin(nu));
}
function stumpff(z: number): [number, number] {
  if (z > 1e-3) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]; }
  if (z < -1e-3) { const s = Math.sqrt(-z); return [(1 - Math.cosh(s)) / z, (Math.sinh(s) - s) / (s * -z)]; }
  return [1 / 2 - z / 24 + z * z / 720, 1 / 6 - z / 120 + z * z / 5040];
}
/** 克卜勒解析推進（universal variable），直接改寫 r、v */
export function propagate(r: Vector3, v: Vector3, mu: number, dt: number) {
  const r0 = r.length(), vr = r.dot(v) / r0, al = 2 / r0 - v.lengthSq() / mu, sm = Math.sqrt(mu);
  if (al > 0) { const T = 2 * Math.PI / (sm * al ** 1.5); if (Math.abs(dt) > T / 2) dt -= Math.round(dt / T) * T; }
  let x = 0, C = 0, S = 0;
  if (dt !== 0) {   // 時間對 x 單調遞增：先夾住答案再逼近。橢圓多扁、飛多久都不會發散
    const g = Math.sign(dt), T = (y: number) => { const X = g * y; [C, S] = stumpff(al * X * X); const F = g * (r0 * vr / sm * X * X * C + (1 - al * r0) * X ** 3 * S + r0 * X - sm * dt); return Number.isNaN(F) ? Infinity : F; };
    let lo = 0, hi = al > 1e-12 ? 2 * Math.PI / Math.sqrt(al) : Math.min(sm * Math.abs(dt) / r0, al < 0 ? 1 / Math.sqrt(-al) : Infinity, Math.sqrt(r0)); if (al <= 1e-12) for (let i = 0; i < 200 && T(hi) < 0; i++) { lo = hi; hi *= 2; }
    let y = al > 1e-12 ? Math.min(hi, sm * al * Math.abs(dt)) : (lo + hi) / 2; for (let i = 0; i < 100; i++) { const F = T(y); if (F > 0) hi = y; else lo = y; const X = g * y, d = r0 * vr / sm * X * (1 - al * X * X * S) + (1 - al * r0) * X * X * C + r0; let z = y - F / d, k = 1e-9; if (!(z > lo && z < hi)) { z = (lo + hi) / 2; k = 1e-13; } const e = Math.abs(z - y); y = z; if (e < k * y) break; /* 牛頓法每次有效位數加倍，差到十億分之一就夠了 */ }
    x = g * y;
  }
  [C, S] = stumpff(al * x * x);
  const f = 1 - x * x / r0 * C, g = dt - x ** 3 / sm * S;
  const nr = r.clone().multiplyScalar(f).addScaledVector(v, g), R = nr.length();
  const fd = sm / (R * r0) * (al * x ** 3 * S - x), gd = 1 - x * x / R * C;
  v.multiplyScalar(gd).addScaledVector(r, fd); r.copy(nr);
}
