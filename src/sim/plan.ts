import { Vector3 } from 'three';
import { HOMEB, NEAR, SUN, type Body } from './bodies.ts';
import { elements, propagate } from './orbit.ts'; import { afterBurn, patches, type Burn, type Patch } from './patch.ts';
import type { Vessel } from './vessel.ts';
/** 航線計算：幫玩家或電腦代飛算出機動點 */
export const PE_MOON = 15_000, PE_HOME = 33_000;
const TAU = Math.PI * 2, mod = (x: number) => ((x % TAU) + TAU) % TAU, ang = (r: Vector3) => Math.atan2(-r.z, r.x);
/** Nelder–Mead 極小化 */
export function simplex(f: (x: number[]) => number, x0: number[], step: number[], n = 90) {
  const S = [x0, ...x0.map((_, i) => x0.map((v, j) => v + (i === j ? step[i] : 0)))].map(x => ({ x, y: f(x) }));
  for (let k = 0; k < n; k++) {
    S.sort((a, b) => a.y - b.y); const W = S[S.length - 1], c = x0.map((_, j) => S.slice(0, -1).reduce((a, s) => a + s.x[j], 0) / (S.length - 1)), at = (t: number) => { const x = c.map((v, j) => v + t * (W.x[j] - v)); return { x, y: f(x) }; };
    const r = at(-1); if (r.y < S[0].y) { const e = at(-2); S[S.length - 1] = e.y < r.y ? e : r; } else if (r.y < S[S.length - 2].y) S[S.length - 1] = r; else { const q = at(r.y < W.y ? -.5 : .5); if (q.y < Math.min(W.y, r.y)) S[S.length - 1] = q; else for (let i = 1; i < S.length; i++) { const x = S[i].x.map((v, j) => (v + S[0].x[j]) / 2); S[i] = { x, y: f(x) }; } }
  }
  S.sort((a, b) => a.y - b.y); return S[0];
}
/** 蘭伯特問題：從 r1 出發、經過 dt 秒到達 r2 需要的起訖速度。N 是繞行方向，rev 是中途先多繞幾圈（這時有兩個解，high 挑另一個） */
export function lambert(r1: Vector3, r2: Vector3, dt: number, mu: number, N: Vector3, rev = 0, high = false): { v1: Vector3; v2: Vector3 } | null {
  const a = r1.length(), b = r2.length(), c = r1.clone().cross(r2); let th = Math.acos(Math.min(1, Math.max(-1, r1.dot(r2) / a / b))); if (c.dot(N) < 0) th = TAU - th; const A = Math.sin(th) * Math.sqrt(a * b / (1 - Math.cos(th))); if (Math.abs(A) < 1e-3 * Math.sqrt(a * b)) {   // 正好在對面：兩點連線定不出轉移平面，改用 N 定平面，拿兩旁的解內插
    const R = r1.clone().divideScalar(a), W = N.clone().addScaledVector(R, -N.dot(R)); if (W.lengthSq() < 1e-6 * N.lengthSq()) return null; W.normalize(); const X = W.clone().cross(R), d = 2e-3, P: number[][] = [];
    for (const q of [Math.PI - d, Math.PI + d]) { const u = R.clone().multiplyScalar(Math.cos(q)).addScaledVector(X, Math.sin(q)), L = lambert(r1, u.clone().multiplyScalar(b), dt, mu, W, rev, high); if (!L) return null; P.push([L.v1.dot(R), L.v1.dot(X), L.v2.dot(u), L.v2.dot(W.clone().cross(u))]); }
    const k = Math.min(1, Math.max(0, (th - Math.PI + d) / (2 * d))), [p, s, x, y] = P[0].map((v, i) => v + (P[1][i] - v) * k), u = r2.clone().divideScalar(b); return { v1: R.clone().multiplyScalar(p).addScaledVector(X, s), v2: u.clone().multiplyScalar(x).addScaledVector(W.clone().cross(u), y) };
  }
  const S = (z: number): [number, number] => { if (z > 1e-4) { const s = Math.sqrt(z); return [(1 - Math.cos(s)) / z, (s - Math.sin(s)) / (s * z)]; } if (z < -1e-4) { const s = Math.sqrt(-z); return [(1 - Math.cosh(s)) / z, (Math.sinh(s) - s) / (s * -z)]; } return [.5 - z / 24, 1 / 6 - z / 120]; };
  const y = (z: number) => { const [C, Q] = S(z); return a + b + A * (z * Q - 1) / Math.sqrt(C); }, F = (z: number) => { const Y = y(z); if (Y < 0) return -1; const [C, Q] = S(z); return ((Y / C) ** 1.5 * Q + A * Math.sqrt(Y)) / Math.sqrt(mu) - dt; };
  let lo = -60, hi = TAU * TAU * .9999; if (rev) { lo = (TAU * rev) ** 2 * 1.0001; hi = (TAU * (rev + 1)) ** 2 * .9999; let p = lo, q = hi; for (let i = 0; i < 36; i++) { const u = p + (q - p) / 3, w = q - (q - p) / 3; F(u) < F(w) ? q = w : p = u; } const m = (p + q) / 2; if (F(m) > 0) return null; if (high) lo = m; else { hi = lo; lo = m; } } if (F(hi) < 0) return null; for (let i = 0; i < 70; i++) { const m = (lo + hi) / 2; F(m) > 0 ? hi = m : lo = m; } const z = (lo + hi) / 2, Y = y(z); if (!(Y > 0) || Math.abs(F(z)) > dt * 1e-3) return null; const f = 1 - Y / a, g = A * Math.sqrt(Y / mu), gd = 1 - Y / b;
  return { v1: r2.clone().addScaledVector(r1, -f).divideScalar(g), v2: r2.clone().multiplyScalar(gd).sub(r1).divideScalar(g) };
}
/** 把慣性座標的速度差拆成順行／法向／徑向 */
export function asBurn(t: number, r: Vector3, v: Vector3, dv: Vector3): Burn { const P = v.clone().normalize(), N = r.clone().cross(v).normalize(), O = P.clone().cross(N); return { t, pro: dv.dot(P), nor: dv.dot(N), rad: dv.dot(O), rem: null }; }
/** 在遠地點或近地點點火，把軌道的另一側改到半徑 R 那麼高 */
export function apsis(s: Vessel, at: 'ap' | 'pe', R: number): Burn | null {
  const o = s.orbit, mu = s.body.mu, r = at === 'ap' ? o.ap : o.pe, T = at === 'ap' ? o.tAp : o.tPe; if (!isFinite(r) || !isFinite(T) || r < s.body.radius || r > s.body.soi) return null; const v0 = Math.sqrt(Math.max(0, mu * (2 / r - (o.e < 1 ? 2 / (o.ap + o.pe) : (o.e - 1) / -o.pe))));
  return { t: s.t + (T < 20 && o.e < 1 ? T + o.period : T), pro: Math.sqrt(mu * (2 / r - 2 / (r + R))) - v0, nor: 0, rad: 0, rem: null };
}
/** 會合：找一個省燃料的時機飛去另一艘船那裡 */
export function meet(s: Vessel): Burn | null {
  const m = s.mate; if (!m || m.body !== s.body || s.orbit.e >= 1 || m.orbit.e >= 1) return null; const mu = s.body.mu, T = Math.max(s.orbit.period, m.orbit.period), N = s.r.clone().cross(s.v).normalize(), low = s.body.radius + s.body.railAlt + 1500, st = (v: Vessel, t: number) => { const r = v.r.clone(), w = v.v.clone(); propagate(r, w, mu, t - v.t); return { r, v: w }; };
  const cost = (t0: number, tof: number, rev = 0, high = false) => { if (t0 < s.t + 40 || tof < 200) return null; const a = st(s, t0), b = st(m, t0 + tof), L = lambert(a.r, b.r, tof, mu, N, rev, high); if (!L) return null; const o = elements(a.r, L.v1, mu); if (o.pe < low) return null; const d1 = L.v1.clone().sub(a.v); const sum = d1.length() + L.v2.distanceTo(b.v); return { a, d1, sum, y: sum + (t0 + tof - s.t) / T * 4 }; };
  let b = { x: [0, 0], y: 1e9 }; for (let i = 0; i < 90; i++) for (let j = 0; j < 22; j++) { const x = [s.t + 45 + T * 5 * i / 90, T * (.12 + .82 * j / 22)], c = cost(x[0], x[1]); if (c && c.y < b.y) b = { x, y: c.y }; }
  // 高度差不多時，兩艘船的距離幾乎不變，直接飛過去不是撞進大氣就是很貴：先換到快一點或慢一點的軌道多繞幾圈，等它靠過來
  let rev = 0, high = false; if (b.y > 120) for (let n = 1; n <= 12; n++) for (const h of [false, true]) for (let i = 0; i < 8; i++) for (let j = 0; j < 24; j++) { const x = [s.t + 60 + T * i / 8, T * (n + .02 + 1.3 * (j / 24 - .4))], c = cost(x[0], x[1], n, h), y = c ? c.y + n * 8 : 1e9; if (y < b.y) { b = { x, y }; rev = n; high = h; } }
  if (b.y > 1e8) return null; const q = simplex(x => cost(x[0], x[1], rev, high)?.y ?? 1e9, b.x, [T / 60, T / 60], 60), c = cost(q.x[0], q.x[1], rev, high)!; if (c.sum > s.deltaV) return null; return asBurn(q.x[0], c.a.r, c.a.v, c.d1);
}
/** 接下來十幾圈內，離目標最近的時刻與距離。軌道沒變就不重算 */
const near = new WeakMap<Vessel, { h: Vector3; a: number; e: number; m: Vessel; b: number; t: number; d: number }>();
export function closest(s: Vessel, m: Vessel) {
  const o = s.orbit, c = near.get(s); if (c && c.m === m && Math.abs(c.a - o.a) < 5 && Math.abs(c.e - o.e) < 1e-5 && Math.abs(c.b - m.orbit.a) < 5 && c.h.angleTo(o.h) < 1e-4 && c.t > s.t) return { d: c.d, dt: c.t - s.t };
  const P = Math.min(o.period, 1e5); let d = 1e18, dt = 0; for (let k = 1; k <= 120 * 14; k++) { const t = P * k / 120, x = s.at(t).distanceTo(m.at(t)); if (x < d) { d = x; dt = t; } if (d < 12_000 && x > d * 2 && x > 20_000) break; }
  near.set(s, { h: o.h.clone(), a: o.a, e: o.e, m, b: m.orbit.a, t: s.t + dt, d }); return { d, dt };
}
const mk = (t: number, pro: number, nor = 0, rad = 0): Burn => ({ t, pro, nor, rad, rem: null });
/** 繞巨行星的方向和它的衛星差多少：1 同向、-1 逆向。逆向的話，追衛星時相對速度會大到停不下來 */
export const along = (B: Body, r: Vector3, v: Vector3) => { const k = B.gas ? B.kids[0] : null; if (B === NEAR) return r.clone().cross(v).normalize().y; /* 近月固定順著同一個方向繞，才追得上那裡的船 */ return k ? r.clone().cross(v).normalize().dot(k.rel(0, new Vector3()).cross(k.relV(0, new Vector3())).normalize()) : 1; };
const miss = (ps: Patch[], alt: number, B: Body) => { const i = ps.findIndex(p => p.body === B); if (i < 0) return Math.max(B.soi, Math.min(...ps.map(p => p.near[B.id]?.d ?? 1e12))) - B.radius; const pe = ps[i].o.pe, g = B.radius + alt; return B.gas || B === NEAR ? Math.abs(pe - g) * .5 + Math.abs(pe * Math.min(1, along(B, ps[i].r, ps[i].v) / .75) - g) : Math.abs(pe - g); };
/** 抵達時近點要多高：沒有空氣的低一點省燃料，有空氣的先留在大氣外 */
export const peOf = (b: Body) => b === HOMEB ? PE_HOME : b.gas ? b.railAlt + 2e5 : b.atm ? b.atm.top + 9000 : PE_MOON;
/** 繞母星 → 近月 */
export function transfer(s: Vessel, B: Body = NEAR, alt = peOf(B)): Burn | null {
  const P = s.body, moonMiss = (ps: Patch[], a: number) => miss(ps, a, B), sc = P === HOMEB ? 1 : 4; if (B.parent !== P) return null; const o = s.orbit; if (o.e < 1 && o.ap >= B.a * .7 || P !== HOMEB && o.e >= .3) return intercept(s, B); if (o.e >= .5) return o.e < 1 ? intercept(s, B) : null; const ps = s.path(), r1 = o.a, at = (r1 + B.a) / 2, tof = Math.PI * Math.sqrt(at ** 3 / P.mu), dv = Math.sqrt(P.mu * (2 / r1 - 1 / at)) - Math.sqrt(P.mu / r1), dir = s.r.clone().cross(s.v).y >= 0 ? 1 : -1;
  const moonAt = ang(B.rel(s.t, new Vector3())) + B.n * tof, wait = mod(dir * (moonAt - Math.PI - ang(s.r))) / (o.n - dir * B.n), t0 = s.t + (wait < 90 ? wait + TAU / (o.n - dir * B.n) : wait);
  let best = { x: [t0, dv], y: 1e12 }; for (const a of [-60, 0, 60]) for (const b of [-6 * sc, 4 * sc, 14 * sc]) { const y = moonMiss(afterBurn(ps, mk(t0 + a, dv + b), 2, B.id), alt); if (y < best.y) best = { x: [t0 + a, dv + b], y }; }
  const q = simplex(x => x[0] < s.t + 30 ? 1e12 : moonMiss(afterBurn(ps, mk(x[0], x[1]), 2, B.id), alt) + Math.abs(x[1] - dv) * 20, best.x, [20, 3], 70); if (P !== HOMEB && Math.abs(q.x[1] - dv) > dv * .25 + 20) return intercept(s, B); return mk(q.x[0], q.x[1]);
}
/** 軌道已經很扁或很高：直接找一條追上衛星的航線，挑出發加抵達最省燃料的 */
export function intercept(s: Vessel, B: Body): Burn | null {
  const P = s.body, o = s.orbit; if (o.e >= 1) return null; const mu = P.mu, N = s.r.clone().cross(s.v).normalize(), T = o.period, H = Math.PI * Math.sqrt(B.a ** 3 / mu), low = P.radius + P.railAlt + 60_000;
  const cost = (t0: number, tof: number) => { if (t0 < s.t + 60 || tof < H * .15) return null; const r = s.r.clone(), v = s.v.clone(); propagate(r, v, mu, t0 - s.t); const L = lambert(r, B.rel(t0 + tof, new Vector3()), tof, mu, N); if (!L) return null; if (elements(r, L.v1, mu).pe < low) return null; const d = L.v1.clone().sub(v), va = L.v2.distanceTo(B.relV(t0 + tof, new Vector3())), cap = Math.sqrt(va * va + 2 * B.mu / (B.radius * 1.15)) - Math.sqrt(B.mu / (B.radius * 1.15)); return { r, v, d, y: d.length() + cap + (t0 - s.t) / T * 3 }; };
  let b = { x: [0, 0], y: 1e9 }; for (let i = 0; i < 70; i++) for (let j = 0; j < 26; j++) { const x = [s.t + 65 + T * 2 * i / 70, H * (.2 + 1.5 * j / 26)], c = cost(x[0], x[1]); if (c && c.y < b.y) b = { x, y: c.y }; } if (b.y > 1e8) return null;
  const q = simplex(x => cost(x[0], x[1])?.y ?? 1e9, b.x, [T / 80, H / 40], 60), c = cost(q.x[0], q.x[1])!; return asBurn(q.x[0], c.r, c.v, c.d);
}
/** 途中小幅修正：讓下一站的近點（或返航近地點）落在目標高度 */
export function correct(s: Vessel, B: Body = NEAR, delay = 90): Burn {
  const ps = s.path(), alt = peOf(B), t = s.t + delay, far = s.body === SUN, w = far ? 2000 : 60, cost = (x: number[]) => { const q = afterBurn(ps, mk(t, x[0], x[2], x[1]), 4, B.id), P = s.body, p0 = q[0], bad = P.parent && p0.o.e < 1 && B !== P && P !== HOMEB && !(p0.end === 'in' && p0.o.tPe > p0.t1 - t) ? Math.max(0, P.radius + P.railAlt + 20_000 - p0.o.pe) * 6 : 0; return miss(q, alt, B) + bad + Math.hypot(x[0], x[1], x[2]) * w; };
  let q = simplex(cost, [0, 0, 0], [4, 4, 2], 130);
  // 從錯的一側掠過巨行星時，小步試不出來：往各方向跨大步再找一次
  if (B.gas && q.y > (B.radius + alt) * .3 || !far && q.y > B.soi * .8 - B.radius) for (const k of [12, 40, 120]) for (const a of [[k, 0, 0], [-k, 0, 0], [0, k, 0], [0, -k, 0], [0, 0, k], [0, 0, -k]]) { const z = simplex(cost, a, [k * .4, k * .4, k * .4], 70); if (z.y < q.y) q = z; } if (far) q = simplex(cost, q.x, [1, 1, 1], 130);
  // 修正不該花這麼多：表示現在的位置不對，改成重新挑一條追上它的航線
  if (!far && B.parent === s.body && s.orbit.e < .98 && Math.hypot(...q.x) > 260) { const i = intercept(s, B); if (i && Math.hypot(i.pro, i.nor, i.rad) < Math.hypot(...q.x)) return i; } return mk(t, q.x[0], q.x[2], q.x[1]);
}
/** 已經繞著轉，只是軌道又高又圓：要先把近點降下來 */
export const highRound = (s: Vessel) => !s.body.gas && s.orbit.e < .2 && s.orbit.pe - s.body.radius > peOf(s.body) * 1.7;
/** 在下一個近點（或遠點）改成圓軌道 */
/** 前面那顆衛星的引力圈小到一下就飛穿：回傳它的那段路，煞車要在進去之前就排好 */
export function brief(s: Vessel): Patch | null {
  if (!s.body.gas || s.orbit.e >= 1) return null; const m = s.path().find(p => p.body.parent === s.body); if (!m || m.o.e < 1 || !(m.o.tPe > 0)) return null;
  const dv = Math.sqrt(m.body.mu * (2 / m.o.pe - 1 / m.o.a)) - Math.sqrt(m.body.mu / m.o.pe), acc = s.maxThrust() / s.mass; return m.o.tPe < (acc > 0 ? dv / acc / 2 : 60) + 90 ? m : null;
}
export function circular(s: Vessel, atAp = false): Burn {
  const m = atAp ? null : brief(s); if (m) return mk(m.t0 + m.o.tPe, Math.sqrt(m.body.mu / m.o.pe) - Math.sqrt(m.body.mu * (2 / m.o.pe - 1 / m.o.a)));
  const o = s.orbit; if (o.e >= 1 && s.body.gas) { const v = Math.sqrt(s.body.mu * (2 / o.pe - 1 / o.a)), a = (o.pe + Math.min(s.body.soi * .3, 6e7)) / 2; return mk(s.t + o.tPe, Math.sqrt(s.body.mu * (2 / o.pe - 1 / a)) - v); }
  const low = s.body.radius + peOf(s.body); if (!atAp && highRound(s)) { const r = o.ap, mu = s.body.mu; return mk(s.t + (o.tAp > 90 ? o.tAp : o.tAp + o.period), Math.sqrt(mu * (2 / r - 2 / (r + low))) - Math.sqrt(mu * (2 / r - 1 / o.a))); }
  const R = atAp ? o.ap : o.pe, v = Math.sqrt(Math.max(0, s.body.mu * (2 / R - 1 / o.a))); return mk(s.t + (atAp ? o.tAp : o.tPe), Math.sqrt(s.body.mu / R) - v);
}
/** 繞近月 → 回母星：找一個往後甩的出發點，讓近地點落進大氣層 */
export function comeHome(s: Vessel, alt = PE_HOME): Burn | null {
  const M = s.body, P = M.parent; if (!P || P === SUN) return null; if (P !== HOMEB) alt = P.radius * .6; const ps = s.path(), o = s.orbit, u = Math.sqrt(M.mu / o.a) / 591; if (o.e >= 1) return null;
  const f = (x: number[]) => { if (x[0] < s.t + 30) return 1e12; const q = afterBurn(ps, mk(x[0], x[1]), 2, 'home'), e = q[1]; if (!e) return 1e8 + Math.max(0, M.soi - (isFinite(q[0].o.ap) ? q[0].o.ap : 0)); return (e.body !== P ? 1e8 : 0) + Math.abs(e.o.pe - P.radius - alt) + x[1] * 300; };
  let b = { x: [0, 0], y: 1e12 }; for (let i = 0; i < 48; i++) for (const dv of (P === HOMEB ? [230, 260, 290, 320, 360] : [230, 260, 290, 320, 360, 420, 500, 600, 720, 860, 1020]).map(k => k * u)) { const x = [s.t + 60 + o.period * i / 48, dv], y = f(x); if (y < b.y) b = { x, y }; }
  const q = simplex(f, b.x, [o.period / 60, 8], 110); return mk(q.x[0], q.x[1]);
}
export { patches };
