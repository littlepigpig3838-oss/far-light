/** 通訊：直接看得到家，或靠別的衛星一段一段轉送。天體會擋住訊號 */
import { Vector3 } from 'three'; import { BODIES, HOMEB, SUN, type Body } from './bodies.ts'; import { propagate } from './orbit.ts'; import type { Vessel } from './vessel.ts'; import { homeDist } from './science.ts';
export interface Sat { name: string; v: Vessel }
export interface Path { ok: boolean; hops: Sat[]; why: string; block?: string }
export const relayOk = (v: Vessel) => v.phase !== 'dead' && v.phase !== 'pad' && v.reach > 3e6 && v.charge > 0;
/** 之後某一刻的位置（相對母星） */
export function posAt(v: Vessel, t: number, out = new Vector3()): Vector3 { const p = v.body.pos(t, new Vector3()); if (v.phase !== 'fly' || v.alt < Math.min(v.body.railAlt, 9000)) return out.copy(v.r).applyAxisAngle(new Vector3(0, 1, 0), v.body.spin * (t - v.t)).add(p); const r = v.r.clone(), w = v.v.clone(); if (Math.abs(t - v.t) > .5) propagate(r, w, v.body.mu, t - v.t); if (r.length() < v.body.radius) r.setLength(v.body.radius);   /* 會撞地的軌道，撞上以後就停在地表 */ return out.copy(r).add(p); }
/** 兩點之間被哪顆擋住 */
export function hidden(a: Vector3, b: Vector3, t: number, skipHome = false): Body | null { const d = b.clone().sub(a), L = d.length(); d.multiplyScalar(1 / Math.max(1, L)); const c = new Vector3(); for (const B of BODIES) { if (skipHome && B === HOMEB || B === SUN && L < 1e9) continue; B.pos(t, c).sub(a); const k = c.dot(d); if (k <= 0 || k >= L) continue; if (c.addScaledVector(d, -k).length() < B.radius * .996) return B; } return null; }
const O = new Vector3();
export function path(v: Vessel, sats: Sat[], t = v.t): Path {
  if (v.charge <= 0) return { ok: false, hops: [], why: '這艘船沒電了' }; const P = posAt(v, t), d0 = P.length() - HOMEB.radius; if (d0 < 2e5 && v.body.home) return { ok: true, hops: [], why: '' }; const wall = hidden(P, O, t, true); if (!wall && d0 < v.reach * v.amp) return { ok: true, hops: [], why: '' };
  const N = sats.filter(x => x.v !== v && relayOk(x.v)).map(x => ({ s: x, p: posAt(x.v, t) })), from = new Map<number, number>(), q = [-1], seen = new Set<number>(); while (q.length) { const k = q.shift()!, p = k < 0 ? P : N[k].p, R = k < 0 ? v.reach * v.amp : N[k].s.v.reach * N[k].s.v.amp; if (k >= 0 && p.length() - HOMEB.radius < R && !hidden(p, O, t, true)) { const hops: Sat[] = []; for (let x = k; x >= 0; x = from.get(x)!) hops.unshift(N[x].s); return { ok: true, hops, why: '' }; } for (let i = 0; i < N.length; i++) if (!seen.has(i) && N[i].p.distanceTo(p) < Math.max(R, N[i].s.v.reach * N[i].s.v.amp) && !hidden(p, N[i].p, t)) { seen.add(i); from.set(i, k); q.push(i); } }
  return { ok: false, hops: [], why: wall ? `${wall.name}擋住了` : '天線傳不到這麼遠', block: wall?.id };
}
/** 往後多久會通（或會斷）；算 span 秒內 */
export function nextTurn(v: Vessel, sats: Sat[], span: number, n = 96): number | null { const now = path(v, sats).ok; for (let i = 1; i <= n; i++) if (path(v, sats, v.t + span * i / n).ok !== now) return span * i / n; return null; }
/** 這段時間有幾成通得了 */
export function cover(v: Vessel, sats: Sat[], span: number, n = 48, t0 = v.t): number { let k = 0; for (let i = 0; i < n; i++) if (path(v, sats, t0 + span * i / n).ok) k++; return k / n; }
export const linked = (v: Vessel, sats: Sat[]) => path(v, sats).ok; export { homeDist };
export const DATA = 24;
