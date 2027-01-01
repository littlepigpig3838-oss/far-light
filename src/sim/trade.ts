import { Vector3 } from 'three'; import type { Vessel } from './vessel.ts'; import { FIELDS, fieldNear, height, type Field } from './terrain.ts'; import { HOME } from './universe.ts';
/** 載客生意：純規則，不碰畫面。票價看距離，實收看坐起來舒不舒服 */
export const FIELD: Record<string, Field> = Object.fromEntries(FIELDS.map(f => [f.id, f]));
/** 船上還連著的乘客座位數 */
export const seats = (s: Vessel) => s.aero.insts.reduce((a, i) => a + (i.def.pax ?? 0), 0);
/** 兩座機場的地面距離（公尺） */
export const legOf = (a: Field, b: Field) => Math.acos(Math.min(1, a.up.dot(b.up))) * HOME.radius;
/** 每人票價（萬銖） */
export const fare = (m: number) => 2.5 + m / 1000 * .07;
/** 航線上該飛多高（相對目的地跑道）：越過沿途最高的山，再留一點餘裕 */
export function cruise(a: Field, b: Field) { let h = 0; const d = new Vector3(); for (let i = 0; i <= 60; i++) h = Math.max(h, height(d.copy(a.up).lerp(b.up, i / 60).normalize())); return Math.max(700, Math.round((h - b.ground + 600) / 100) * 100); }
/** 船停在哪一座機場；不在機場回傳 null */
export const parkedAt = (s: Vessel): Field | null => s.phase === 'landed' && s.body.home ? fieldNear(s.toFixed(s.r, new Vector3()).normalize()) : null;
export interface Leg { from: string; to: string; pax: number; /** 途中最大 G、最大傾斜、落地下沉速度 */ g: number; bank: number; sink: number; t: number; /** 離地過了嗎 */ up: boolean }
export const newLeg = (from: string, to: string, pax: number, t: number): Leg => ({ from, to, pax, g: 1, bank: 0, sink: 0, t, up: false });
const X = new Vector3(), U = new Vector3(), V = new Vector3();
/** 機身往旁邊傾斜幾度：背朝天是 0，倒飛是 180。機頭幾乎垂直時沒有左右可言 */
const tilt = (s: Vessel, u: Vector3) => { const x = X.set(1, 0, 0).applyQuaternion(s.q).dot(u), z = X.set(0, 0, 1).applyQuaternion(s.q).dot(u); return Math.hypot(x, z) < .2 ? 0 : Math.abs(Math.atan2(x, z)) * 57.2958; };
/** 飛行中每幀記錄：乘客感覺得到的事 */
export function feel(L: Leg, s: Vessel) {
  if (s.phase !== 'fly') return; const u = s.up(U); if (s.radar() > 15) { L.up = true; L.g = Math.max(L.g, s.g); L.bank = Math.max(L.bank, tilt(s, u)); }
  if (L.up && s.airborne > .1 && s.radar() < 12) L.sink = Math.max(0, -s.airVel(V).dot(u));
}
/** 滿意度 1～5 顆星，以及扣分的原因 */
export function rate(L: Leg): { stars: number; why: string[] } {
  const W: [number, string][] = [[Math.max(0, L.g - 1.9) * 1.1, `轉彎或拉升太猛（${L.g.toFixed(1)} G）`], [Math.max(0, L.bank - 48) / 14, `機身傾斜太多（${L.bank.toFixed(0)}°）`], [Math.max(0, L.sink - 2.2) * .7, `落地太重（下沉 ${L.sink.toFixed(1)} m/s）`]];
  const stars = Math.max(1, Math.min(5, Math.round(5 - W.reduce((a, w) => a + w[0], 0)))), why = W.filter(w => w[0] > .4); if (stars < 5 && !why.length) why.push(W.sort((a, b) => b[0] - a[0])[0]);   // 幾個小問題加起來扣星，也要說出最主要的那個
  return { stars, why: why.map(w => w[1]) };
}
export const income = (L: Leg, stars: number) => Math.round(L.pax * fare(legOf(FIELD[L.from], FIELD[L.to])) * [0, .35, .55, .75, .9, 1.1][stars]);
/** 太空旅客：看到天空變黑、繞行一圈，平安回家才收錢 */
export const tour = (s: Vessel) => { const n = seats(s); return !n || !s.body.home || s.maxAlt < 70_000 ? 0 : Math.round(n * (s.orbits >= .9 ? 46 : 18)); };
