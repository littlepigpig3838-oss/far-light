/** 出發時機：現在走、等省油的窗口、早點到，三種並排比較。數字都從實際軌道算，但沒算中途修正，所以是估計 */
import { Vector3 } from 'three'; import { DAY, HOMEB, SUN, ECL, type Body } from './bodies.ts'; import { lambert } from './plan.ts'; import { windowTo } from './voyage.ts';
export interface Opt { k: 'now' | 'cheap' | 'fast'; n: string; t0: number; t1: number; /** 從低軌道離開要多少 */ dv: number; /** 到了以後煞進軌道 */ cap: number }
const a = new Vector3(), b = new Vector3(), va = new Vector3(), vb = new Vector3();
export const topOf = (T: Body): Body => { let x = T; while (x.parent && x.parent !== SUN) x = x.parent; return x; };
export function go(P: Body, T: Body, t0: number, tof: number, rp = P.radius + 1e5): { dv: number; cap: number } | null { const L = lambert(P.rel(t0, a), T.rel(t0 + tof, b), tof, SUN.mu, ECL); if (!L) return null; const vi = L.v1.clone().sub(P.relV(t0, va)).lengthSq(), ar = L.v2.clone().sub(T.relV(t0 + tof, vb)).lengthSq(), R = T.radius * 1.15, dv = Math.sqrt(vi + 2 * P.mu / rp) - Math.sqrt(P.mu / rp), cap = T.atm && !T.gas ? 60 : Math.sqrt(ar + 2 * T.mu / R) - Math.sqrt(T.gas ? 2 * T.mu / R * .96 : T.mu / R); return isFinite(dv + cap) ? { dv, cap } : null; }
export function options(T0: Body, t: number, P: Body = HOMEB): Opt[] {
  const T = topOf(T0); if (T === P || T === SUN || T.parent !== SUN) return []; const H = Math.PI * Math.sqrt(((P.a + T.a) / 2) ** 3 / SUN.mu), out: Opt[] = [], best = (t0: number) => { let r: Opt | null = null; for (let j = 0; j < 60; j++) { const tof = H * (.35 + j * .025), g = go(P, T, t0, tof); if (g && (!r || g.dv + g.cap < r.dv + r.cap)) r = { k: 'now', n: '現在出發', t0, t1: t0 + tof, ...g }; } return r; };
  const now = best(t + 600), w = windowTo(P, T, t, P.radius + 1e5), sum = (o: Opt) => o.dv + o.cap; let cheap: Opt | null = null, fast: Opt | null = null;
  if (w) {
    const g = go(P, T, w.t0, w.t1 - w.t0); if (g) cheap = { k: 'cheap', n: '最省燃料', t0: w.t0, t1: w.t1, ...g };
    for (let i = -3; i <= 3; i++) { const t0 = w.t0 + i * 6 * DAY; if (t0 < t + 600) continue; const b = best(t0); if (b && (!cheap || sum(b) < sum(cheap))) cheap = { ...b, k: 'cheap', n: '最省燃料' }; }   // 窗口是估的，前後幾天再找一次
    // 「較早抵達」要真的比另外兩個都早到，不然只是又慢又貴
    const base = cheap ? sum(cheap) : 1e9; let by = Math.min(now ? now.t1 : Infinity, cheap ? cheap.t1 : w.t1) - DAY; for (let i = 0; i < 60; i++) { const t0 = t + 600 + (Math.max(w.t0 - t, 20 * DAY) * 1.15) * i / 60; for (let j = 0; j < 40; j++) { const tof = H * (.2 + j * .03), t1 = t0 + tof; if (t1 >= by) continue; const q = go(P, T, t0, tof); if (q && q.dv + q.cap < base * 1.6 + 300) { fast = { k: 'fast', n: '較早抵達', t0, t1, ...q }; by = t1; } } }
  }
  if (cheap && now && sum(now) <= sum(cheap)) { cheap = null; now.n = '現在出發，也最省'; } if (cheap && fast && sum(fast) < sum(cheap)) { cheap = { ...fast, k: 'cheap', n: '最省，也最早到' }; fast = null; }
  for (const o of [now, cheap, fast]) if (o) out.push(o);
  return out;
}
