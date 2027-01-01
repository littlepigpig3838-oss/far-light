import { Vector3 } from 'three';
import { elements, propagate, type Orbit } from './orbit.ts';
import { SUN, type Body } from './bodies.ts';
/** 軌道預測：一段段圓錐曲線接起來，穿過引力圈就換中心天體 */
export interface Patch { body: Body; r: Vector3; v: Vector3; t0: number; t1: number; o: Orbit; end: 'loop' | 'in' | 'out' | 'impact'; /** 接著進入哪個天體 */ to: Body | null; /** 離各個天體最近多少公尺、在什麼時候 */ near: Record<string, { d: number; t: number }> }
const mean = (o: Orbit, nu: number) => { if (o.e < 1) { const E = 2 * Math.atan2(Math.sqrt(1 - o.e) * Math.sin(nu / 2), Math.sqrt(1 + o.e) * Math.cos(nu / 2)); return E - o.e * Math.sin(E); } const H = 2 * Math.atanh(Math.min(.9999999, Math.max(-.9999999, Math.sqrt(Math.max(0, o.e - 1) / (o.e + 1)) * Math.tan(nu / 2)))); return o.e * Math.sinh(H) - H; };
/** 從現在到真近點角 nu 還要多久 */
export function timeTo(o: Orbit, nu: number) { let d = (mean(o, nu) - o.M) / o.n; if (o.e < 1) { d %= o.period; if (d < 0) d += o.period; } return d; }
/** 軌道在半徑 R 處的真近點角（向外那一側為正） */
export const nuAt = (o: Orbit, R: number) => o.e < 1e-12 ? 0 : Math.acos(Math.min(1, Math.max(-1, (o.p / R - 1) / o.e)));
export function stateOf(p: Patch, t: number) { const r = p.r.clone(), v = p.v.clone(); propagate(r, v, p.body.mu, t - p.t0); return { r, v }; }
const m = new Vector3();
export function patches(body: Body, r0: Vector3, v0: Vector3, t: number, max = 4, only = ''): Patch[] {
  const out: Patch[] = []; let b = body, r = r0.clone(), v = v0.clone();
  for (let k = 0; k < max; k++) {
    const o = elements(r, v, b.mu), p: Patch = { body: b, r, v, t0: t, t1: Infinity, o, end: 'loop', to: null, near: {} }; out.push(p);
    if (o.pe < b.radius && (o.e < 1 || r.dot(v) < 0)) { p.t1 = t + timeTo(o, -nuAt(o, b.radius)); p.end = 'impact'; } else if (o.e < 1) p.t1 = t + o.period;
    if (b.parent && o.ap > b.soi) { const out = t + timeTo(o, nuAt(o, b.soi)); if (p.end !== 'impact' || out < p.t1) { p.t1 = out; p.end = 'out'; p.to = b.parent; } }   // 會掉回來撞地的，也可能先飛出引力圈
    // 找第一次進入下層引力圈的時刻
    const T1 = Math.min(p.t1, t + (b === SUN ? 1.6e8 : b.kids.length && b.kids[0].a > 2e7 ? 3e6 : 5e5)); let first = Infinity, who: Body | null = null;
    for (const c of b.kids) {
      if (only && c.id !== only && c.id !== 'home') continue; if (o.ap < c.a - c.soi || o.pe > c.a + c.soi) { p.near[c.id] = { d: Math.abs(c.a - Math.min(o.ap < c.a ? o.ap : o.pe, 1e12)), t: T1 }; continue; }
      const N = b === SUN ? Math.min(800, Math.max(200, Math.ceil((T1 - t) / 2e5))) : 200, dist = (x: number) => { const s = stateOf(p, x); return s.r.distanceTo(c.rel(x, m)); }; let hit = 0, d0 = dist(t), d1 = d0, x0 = t, x1 = t, bd = Infinity, bt = t; const S = c.soi;
      for (let i = 1; i <= N; i++) {
        const x2 = t + (T1 - t) * i / N, d2 = dist(x2); if (d2 < bd && i > 1) { bd = d2; bt = x2; } if (d2 < S && d1 >= S) { hit = x2; x0 = x1; break; }
        if (i > 1 && d1 < d0 && d1 <= d2) { let a = x0, z = x2; for (let j = 0; j < 26; j++) { const u = a + (z - a) * .382, w = a + (z - a) * .618; dist(u) < dist(w) ? z = w : a = u; } const x = (a + z) / 2, dm = dist(x); if (dm < bd) { bd = dm; bt = x; } if (dm < S && d0 >= S) { hit = x; break; } }
        d0 = d1; d1 = d2; x0 = x1; x1 = x2;
      }
      p.near[c.id] = { d: bd, t: bt }; if (!hit) continue; let a = x0, z = hit; for (let j = 0; j < 40; j++) { const u = (a + z) / 2; dist(u) > S ? a = u : z = u; } if (z < first) { first = z; who = c; }
    }
    if (who) { p.t1 = first; p.end = 'in'; p.to = who; const q = stateOf(p, first); t = first; r = q.r.sub(who.rel(t, m)); v = q.v.sub(who.relV(t, m)); b = who; continue; }
    if (p.end !== 'out') break; const q = stateOf(p, p.t1), c = b; t = p.t1; r = q.r.add(c.rel(t, m)); v = q.v.add(c.relV(t, m)); b = c.parent!;
  }
  return out;
}
/** 機動點：在時刻 t 往順行／法向／徑向加速多少 */
export interface Burn { t: number; pro: number; nor: number; rad: number; rem: Vector3 | null; /** 這次點火在做什麼；沒寫就用導引的說法 */ why?: string }
export const burnVec = (r: Vector3, v: Vector3, n: { pro: number; nor: number; rad: number }) => { const P = v.clone().normalize(), N = r.clone().cross(v).normalize(), O = P.clone().cross(N); return P.multiplyScalar(n.pro).addScaledVector(N, n.nor).addScaledVector(O, n.rad); };
/** 某時刻在預測路徑上的狀態 */
export function onPath(ps: Patch[], t: number) { const p = ps.find((q, i) => t <= q.t1 || i === ps.length - 1)!; return { p, ...stateOf(p, t) }; }
export function afterBurn(ps: Patch[], n: Burn, max = 4, only = '') { const { p, r, v } = onPath(ps, n.t); return patches(p.body, r, v.clone().add(burnVec(r, v, n)), n.t, max, only); }
