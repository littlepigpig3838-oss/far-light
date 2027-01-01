import { Vector3 } from 'three';
import { BODY, ECL, HOMEB, NEAR, SUN, type Body } from './bodies.ts';
import { elements } from './orbit.ts'; import { onPath, type Burn } from './patch.ts';
import { asBurn, lambert, simplex } from './plan.ts';
import type { Vessel } from './vessel.ts';
/** 星際航線：先挑出發與抵達的日子，再算怎麼從停泊軌道甩出去 */
const sub = (a: Vector3, b: Vector3) => a.clone().sub(b);
/** 最終目的地 */ export const goalOf = (s: Vessel): Body | null => s.target === 'orbit' ? null : BODY[s.target === 'moon' ? 'near' : s.target] ?? null;
/** 導引現在該帶船去哪裡：還沒到目的地就往前，登陸過就回家 */
export function destOf(s: Vessel): Body | null { const g = goalOf(s), B = s.body; if (s.guests > 0 && B !== HOMEB || s.order?.k === 'back') return HOMEB; if (!g) return B !== HOMEB ? B === SUN || B.parent && (s.feats.has('land:' + B.id) || s.feats.has('round:' + B.id)) ? HOMEB : B : [...s.feats].some(f => f === 'near' || f.startsWith('round:') || f.startsWith('land:') && f !== 'land:home') ? HOMEB : null; if (g === NEAR) return s.feats.has('near') && B !== NEAR || s.feats.has('land:near') || s.feats.has('round:near') ? HOMEB : NEAR; return s.feats.has('land:' + g.id) || s.feats.has('round:' + g.id) ? HOMEB : g; }
/** 從現在的引力圈出發，下一站該去哪個天體 */
export function legOf(s: Vessel, g = destOf(s)): Body | null { if (!g || g === s.body) return null; const up: Body[] = []; for (let b: Body | null = g; b; b = b.parent) up.push(b); const k = up.indexOf(s.body); if (k > 0) return up[k - 1]; if (s.body.parent === SUN) return up[up.length - 2]; return s.body.parent; }
export interface Window { t0: number; t1: number; vinf: Vector3; dv: number; arrive: number }
/** 出發窗口：掃過一整輪相對位置，挑最省燃料的 */
export function windowTo(P: Body, T: Body, t: number, rp: number, over = 1.05): Window | null {
  const mu = SUN.mu, H = Math.PI * Math.sqrt(((P.a + T.a) / 2) ** 3 / mu), syn = 2 * Math.PI / Math.abs(P.n - T.n) * over, a = new Vector3(), b = new Vector3(), va = new Vector3(), vb = new Vector3();
  const go = (t0: number, tof: number) => { if (t0 < t + 200 || tof < H * .25) return null; const L = lambert(P.rel(t0, a), T.rel(t0 + tof, b), tof, mu, ECL); if (!L) return null; const vinf = sub(L.v1, P.relV(t0, va)), arrive = sub(L.v2, T.relV(t0 + tof, vb)).length(), dv = Math.sqrt(vinf.lengthSq() + 2 * P.mu / rp) - Math.sqrt(P.mu / rp), cap = Math.sqrt(arrive ** 2 + 2 * T.mu / (T.radius * 1.15)) - Math.sqrt(2 * T.mu / (T.radius * 1.15)); return { t0, t1: t0 + tof, vinf, dv, arrive, y: dv + cap + Math.abs(vinf.clone().normalize().dot(ECL)) * 60 }; };
  let x = [0, 0], y = 1e12; for (let i = 0; i < 80; i++) for (let j = 0; j < 26; j++) { const q = [t + 1800 + syn * i / 80, H * (.5 + j * .045)], c = go(q[0], q[1]); if (c && c.y < y) { y = c.y; x = q; } } if (y > 1e11) return null;
  const q = simplex(z => go(z[0], z[1])?.y ?? 1e12, x, [syn / 120, H * .03], 70); return go(q.x[0], q.x[1]);
}
/** 從停泊軌道出發的機動點：讓離開引力圈時的速度剛好是想要的 */
export function eject(s: Vessel, T: Body | null): { burn: Burn; w: Window } | null {
  const P = s.body, o = s.orbit; if (P.parent !== SUN || o.e > .99) return null; const w = T ? windowTo(P, T, s.t, o.a) : outward(P, s.t, o.a); if (!w) return null; const ps = s.path(), mu = P.mu;
  const st = (x: number[]) => { const q = onPath(ps, x[0]), b = asVec(q.r, q.v, x[1], x[2]); return { q, v: b }; };
  const out = (r: Vector3, v: Vector3) => { const e = elements(r, v, mu); if (e.e <= 1.0001) return null; const nu = Math.acos(-1 / e.e); return e.P.clone().multiplyScalar(-Math.sin(nu)).addScaledVector(e.Q, e.e + Math.cos(nu)).normalize().multiplyScalar(Math.sqrt(v.lengthSq() - 2 * mu / r.length())); };
  const f = (x: number[]) => { if (x[0] < s.t + 60) return 1e9; const k = st(x), z = out(k.q.r, k.v); return z ? z.distanceTo(w.vinf) + Math.hypot(x[1], x[2]) * .02 : 1e7 + Math.max(0, 1e4 - x[1]); };
  // 離開引力圈還要走一段時間，所以提早這麼多出發
  const lead = P.soi / Math.max(50, w.vinf.length()) * .8, base = Math.max(s.t + 90, w.t0 - lead); let x = [0, 0, 0], y = 1e12; for (let i = 0; i < 72; i++) for (const n of [-.25, 0, .25]) for (const m of o.e > .3 ? [.3, .6, 1, 1.5] : [1]) { const c = [base + o.period * i / 72, w.dv * m, w.vinf.length() * n], z = f(c); if (z < y) { y = z; x = c; } }
  const q = simplex(f, x, [o.period / 90, 25, 40], 220); return { burn: { t: q.x[0], pro: q.x[1], nor: q.x[2], rad: 0, rem: null }, w };
}
function asVec(r: Vector3, v: Vector3, pro: number, nor: number) { const P = v.clone().normalize(); return v.clone().addScaledVector(P, pro).addScaledVector(r.clone().cross(v).normalize(), nor); }
/** 從巨行星的衛星回家：什麼時候離開衛星，掉到近點時剛好趕上星際窗口 */
export function leaveAt(s: Vessel): number { const M = s.body, P = M.parent!, w = windowTo(P, HOMEB, s.t, P.radius * 1.6); if (!w) return s.t; const fall = Math.PI * Math.sqrt(((M.a + P.radius * 1.6) / 2) ** 3 / P.mu), lead = P.soi / Math.max(50, w.vinf.length()) * .8; return Math.max(s.t, w.t0 - lead - fall - s.orbit.period * 1.5); }
/** 離開太陽系：順著行星繞太陽的方向甩出去，剛好比逃離太陽的速度再快一點 */
function outward(P: Body, t: number, rp: number): Window { const t0 = t + 90, V = P.relV(t0, new Vector3()), vc = V.length(), k = Math.sqrt(2 * SUN.mu / P.rel(t0, new Vector3()).length()) * 1.035 - vc, vinf = V.multiplyScalar(k / vc), lead = P.soi / Math.max(50, k) * .8; return { t0: t0 + lead, t1: t0 + 1e8, vinf, dv: Math.sqrt(k * k + 2 * P.mu / rp) - Math.sqrt(P.mu / rp), arrive: 0 }; }
export const leave = (s: Vessel): Burn | null => eject(s, null)?.burn ?? null;
export function depart(s: Vessel): Burn | null { const T = legOf(s); if (!T || T.parent !== SUN) return null; const e = eject(s, T); if (!e) return null; s.eta = e.w.t1; return e.burn; }
/** 在太陽軌道上修正航向：重新解一次蘭伯特，抵達時間可以小幅前後挪 */
export function reaim(s: Vessel, T: Body): Burn | null {
  const t = s.t + 600, ps = s.path(), q = onPath(ps, t); if (q.p.body !== SUN) return null; const H = Math.PI * Math.sqrt(((s.r.length() + T.a) / 2) ** 3 / SUN.mu), eta = s.eta > t + 1e4 ? s.eta : 0, b = new Vector3(), vb = new Vector3();
  const go = (t1: number) => { const L = t1 > t + 5e3 ? lambert(q.r, T.rel(t1, b), t1 - t, SUN.mu, ECL) : null; return L && { v: sub(L.v1, q.v), y: sub(L.v1, q.v).length() + sub(L.v2, T.relV(t1, vb)).length() * .25 }; };
  let x = eta, y = eta ? go(eta)?.y ?? 1e12 : 1e12; const from = eta ? eta - (eta - t) * .3 : t + H * .1, to = eta ? eta + (eta - t) * .3 : t + H * 3; for (let i = 0; i <= 160; i++) { const t1 = from + (to - from) * i / 160, c = go(t1); if (c && c.y < y) { y = c.y; x = t1; } } if (y > 1e11) return null; s.eta = x; return asBurn(t, q.r, q.v, go(x)!.v);
}
