/** 交給機組返航：和電腦代飛同一套導引、燃料與物理，只是算得比較快。快落地、出狀況時就停下來還給正常速度，絕不直接改成已著陸 */
import { advise, autopilot } from './guide.ts'; import { HOMEB, SUN, type Body } from './bodies.ts'; import { cannot, setOrder, type Order } from './order.ts'; import { ATMO } from './universe.ts'; import { HULL_MAX, type Vessel } from './vessel.ts';
/** 從哪裡回來：同一條路自己回來過一次，才能交給機組 */
export const routeOf = (s: Vessel) => s.body === HOMEB ? 'home' : s.body === SUN ? s.way || SUN.id : s.body.id;
export const orderOf = (s: Vessel): Order => ({ k: s.body === HOMEB ? 'round' : 'back', b: 'home' });
/** 回家大約還要多少 Δv 和時間（秒）。只給玩家參考，飛的時候照真的算 */
export function need(s: Vessel): { dv: number; t: number } {
  const cir = (b: Body, r: number) => Math.sqrt(b.mu / r), low = HOMEB.radius + 30_000;
  if (s.body === HOMEB && s.orbit.e >= 1) { const r = s.r.length(), v = Math.sqrt(2 * HOMEB.mu / r); return { dv: Math.max(0, s.v.length() - v) + 100, t: Math.PI * Math.sqrt(r ** 3 / HOMEB.mu) + 900 }; }
  if (s.body === HOMEB) { const r = s.r.length(), o = s.orbit, a = (o.ap + o.pe) / 2, v = Math.sqrt(HOMEB.mu * (2 / o.ap - 1 / a)), w = Math.sqrt(HOMEB.mu * (2 / o.ap - 2 / (o.ap + low))); return { dv: o.pe < HOMEB.radius + ATMO.top ? 0 : Math.max(0, v - w), t: Math.PI * Math.sqrt(((r + low) / 2) ** 3 / HOMEB.mu) + 900 }; }
  let dv = 0, t = 0, b = s.body, r = s.phase === 'landed' ? b.radius * 1.06 + (b.atm ? b.atm.top : 0) : s.r.length(); if (s.phase === 'landed') dv += cir(b, b.radius) * (b.atm ? 1.6 : 1.2);
  const out = (b: Body, r: number, inf: number) => Math.max(0, Math.sqrt(inf * inf + 2 * b.mu / r) - cir(b, r));
  while (b.parent && b.parent !== SUN && b.parent !== HOMEB) { const P = b.parent; dv += out(b, r, cir(P, b.a) * .41); t += Math.PI * Math.sqrt(b.a ** 3 / P.mu); r = b.a; b = P; }
  if (b === SUN) return { dv: 300, t: t + Math.PI * Math.sqrt(((r + HOMEB.a) / 2) ** 3 / SUN.mu) };
  if (b.parent === HOMEB) { const H = HOMEB.mu; dv += out(b, r, cir(HOMEB, b.a) - Math.sqrt(H * (2 / b.a - 2 / (b.a + low)))); t += Math.PI * Math.sqrt(((b.a + low) / 2) ** 3 / H); }
  else { const a = (b.a + HOMEB.a) / 2; dv += out(b, r, Math.abs(cir(SUN, b.a) - Math.sqrt(SUN.mu * (2 / b.a - 1 / a)))); t += Math.PI * Math.sqrt(a ** 3 / SUN.mu); }
  return { dv, t };
}
/** 現在能不能交給機組；空字串就是可以 */
export function blocked(s: Vessel): string {
  if (s.phase === 'pad' || s.body === HOMEB && (s.phase !== 'fly' || !s.orbited || s.orbit.pe - HOMEB.radius < 70_000)) return s.body === HOMEB && s.phase === 'fly' ? '要先進入穩定軌道' : '還沒出發'; if (s.phase !== 'fly' && s.phase !== 'landed') return '這趟已經結束了';
  if (s.body === HOMEB && s.phase === 'fly' && s.orbit.e >= 1) return '正在飛離母星，先逆行減速，進入環繞軌道'; if (!s.powered) return '沒有電，無法操控'; if (s.mate && s.r.distanceTo(s.mate.r) < 2500) return '旁邊還有另一艘船，先離開 2.5 公里'; const no = cannot(s, orderOf(s)); if (no) return no; if (s.crew && !s.homer && !s.L.insts.some(i => i.def.chute && s.on(i))) return '沒有降落傘，回到母星會撞毀'; const n = need(s); return s.deltaV < n.dv * .9 ? `燃料不夠：大約要 ${n.dv.toFixed(0)} m/s，只剩 ${s.deltaV.toFixed(0)} m/s` : '';
}
export type End = '' | 'near' | 'stop';
export class Homing {
  end: End = ''; why = ''; text = ''; readonly t0: number; readonly dv0: number; readonly route: string; readonly eta: number; private dry = 0;
  readonly s: Vessel; constructor(s: Vessel) { this.s = s; s.hand = false; this.t0 = s.t; this.dv0 = s.deltaV; this.route = routeOf(s); this.eta = need(s).t; setOrder(s, orderOf(s)); s.feats.delete('dropped'); }
  private stop(why: string) { this.end = 'stop'; this.why = why; }
  /** 算一小步。結束時 end 會變成 near（快落地，還給正常速度）或 stop（出狀況） */
  step(dt = .05, until = Infinity) {
    const s = this.s; if (this.end) return; s.hand = false; /* 機組在飛，不是玩家在飛 */ if (s.phase === 'dead') return this.stop(s.cause); if (!s.powered) return this.stop('沒有電，機組操控不了'); if (s.body.home && (s.phase === 'landed' || s.phase === 'splashed')) { this.end = 'near'; return; }
    const a = advise(s); this.text = a.text; if (/沒有燃料|飛不到|回不到|沒有降落傘/.test(a.text)) return this.stop(a.text); if (a.dir) s.guideDir.copy(a.dir);
    if (s.body.home && s.phase === 'fly') { const h = s.radar(); if (s.chute === 'open' && h < 300 || s.homer && h < 6000 || h < 2500 && s.chute !== 'open') { this.end = 'near'; this.why = '快到地面了'; return; } if (s.chute === 'gone' && !s.homer) return this.stop('降落傘壞了'); if (s.hull > HULL_MAX * .82) { this.end = 'near'; this.why = '船體很熱，恢復正常速度'; return; } }
    autopilot(s, a, dt); const h = Math.min(Math.max(0,until-s.t),dt * (s.canRail ? Math.max(1, a.warp) : 1)); s.advance(h); this.dry = s.throttle > 0 && s.thrustNow <= 0 && s.deltaV < 1 ? this.dry + h : 0; if (this.dry > 5) this.stop('燃料用完了');
  }
  /** 在一格畫面的時間裡盡量往前算；有事件要處理就先停下 */
  run(ms: number, cap = Infinity) { const T = performance.now(), t1 = this.s.t + cap; while (!this.end && this.s.t < t1 && performance.now() - T < ms) for (let k = 0; k < 8 && !this.end && this.s.t < t1; k++) { this.step(.05,t1); if (this.s.events.length || this.s.drops.length || this.s.forks.length) return; } }
}
