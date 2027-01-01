import type { Vessel } from './vessel.ts'; import { DAY, SUN } from './bodies.ts'; import { on as has, serve } from './people.ts';
/** 太空站：有人、有補給的載具會自己過日子。補給夠就做研究，每月寄一次成果；補給用完只是停工，不會出人命 */
const sum = (v: Vessel, f: (d: Vessel['aero']['insts'][0]['def']) => number | undefined) => v.aero.insts.reduce((a, i) => a + (f(i.def) ?? 0), 0);
export const foodCap = (v: Vessel) => sum(v, d => d.supply), labs = (v: Vessel) => sum(v, d => d.lab);
/** 每天吃掉幾份。有溫室就減半 */
export const eats = (v: Vessel) => v.crew * (sum(v, d => d.green) ? .5 : 1);
/** 有人、有補給艙，而且離開了母星地面：會吃東西 */
const living = (v: Vessel) => v.crew > 0 && foodCap(v) > 0 && (v.phase === 'landed' || v.phase === 'splashed' ? !v.body.home : v.phase === 'fly' && v.alt > v.body.railAlt && (v.body.home ? v.orbit.pe - v.body.radius > v.body.railAlt : true));
/** 住得了人的地方：停在別的星球上，或繞著某顆星球。飛往別顆星球的路上只算趕路，不算駐站 */
export const isBase = (v: Vessel) => living(v) && (v.phase !== 'fly' || v.body !== SUN && v.orbit.e < 1);
/** 剩不到這麼多天時，醫官會重新分配，吃得慢兩成 */
export const LOW = 10, SPARE = 1.2;
/** 這些補給能撐幾天。eat：每天幾份 */
export const lasts = (food: number, eat: number, med: boolean) => { const d = food / Math.max(.01, eat); return med ? Math.max(0, d - LOW) + Math.min(LOW, d) * SPARE : d; };
/** 過了 days 天還剩多少。分幾次算結果都一樣 */
export const after = (food: number, eat: number, days: number, med: boolean) => { if (!med) return Math.max(0, food - eat * days); const n = Math.min(days, Math.max(0, food / Math.max(1e-9, eat) - LOW)); return Math.max(0, food - eat * (n + (days - n) / SPARE)); };
export const daysLeft = (v: Vessel) => lasts(v.food, eats(v), has(v, 'med'));
const far = (v: Vessel) => v.body.home ? 1 : v.body.id === 'near' ? 1.6 : 2.6;
/** 還能吃多久，寫給玩家看 */
export const leftSay = (d: number) => d < 1 ? '不到 1 天' : `${Math.round(d)} 天`;
/** 每月研究成果：每個實驗艙要兩個人才開得滿 */
export const yields = (v: Vessel) => { const L = labs(v), k = L * Math.min(1, v.crew / Math.max(1, L * 2)) * far(v); return { rp: k * 4, fund: k * 70 }; };
export const REPORT = 30;
export interface Mail { rp: number; fund: number; low: boolean; dry: boolean }
/** 把時間結算到 t。沒什麼可說的就回傳 null */
export function settle(v: Vessel, t: number): Mail | null {
  if (!living(v)) { v.foodT = t; if (!v.crew) v.stay = 0; /* 人都走了，連續入住就斷了 */ return null; } if (v.foodT < 0 || v.foodT > t) v.foodT = t; const days = (t - v.foodT) / DAY; if (days < .01) return null; v.foodT = t;
  const eat = eats(v), med = has(v, 'med'), before = v.food, on = eat ? Math.min(days, lasts(before, eat, med)) : days; v.food = on < days ? 0 : after(before, eat, days, med); const at = isBase(v); if (at) serve(v, on, t); if (on < days - 1e-6) v.stay = 0; else if (at) v.stay += on;
  const y = yields(v), m: Mail = { rp: 0, fund: 0, low: false, dry: before > 0 && v.food <= 0 }; if (y.rp && at && v.charge > 0) { /* 實驗室沒電就停工 */ v.work += on; /* 滿一個月寄一次，零頭留到下個月：分幾次算總數都一樣 */ const n = Math.floor((v.work + 1e-6) / REPORT); if (n) { m.rp = Math.max(1, Math.round(y.rp)) * n; m.fund = Math.round(y.fund) * n; v.work = Math.max(0, v.work - n * REPORT); } }
  const d = daysLeft(v); if (d > 12) v.warned = false; else if (!v.warned && !m.dry && v.food > 0) { v.warned = true; m.low = true; } return m.rp || m.low || m.dry ? m : null;
}
