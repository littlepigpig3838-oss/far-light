import { PLACES, loads, nameOf, thick } from './missions.ts';
import { ATMO } from './universe.ts'; import { apsis } from './plan.ts'; import { BODY, HOMEB, NEAR, SUN, type Body } from './bodies.ts'; import type { Vessel } from './vessel.ts'; import type { Advice } from './guide.ts';
/** 電腦代飛的任務：去哪裡、做什麼。只有電腦在飛時才算數，手動飛照平常的提示 */
export type Todo = 'orbit' | 'drop' | 'land' | 'rover' | 'round' | 'back' | 'away';
export interface Order { k: Todo; b: string; /** 要繞多高（公尺）；沒填就用最省油的低軌道 */ h?: number; /** 做完要不要回母星 */ ret?: boolean; /** 已經到了選好的高度，或試過上不去 */ up?: boolean; /** 燃料不夠，沒有上到選好的高度 */ short?: boolean }
export const TODO: Record<Todo, string> = { orbit: '繞行', drop: '繞行並投放', land: '落地', rover: '車落地', round: '落地再回家', back: '回母星', away: '飛出太陽系' };
export const bodyOf = (id: string): Body => BODY[id] ?? HOMEB;
export const targetOf = (o: Order) => o.k === 'away' ? 'beyond' : o.b === 'home' ? 'orbit' : o.b === SUN.id ? 'ember' : o.b === NEAR.id ? 'moon' : o.b;
export function setOrder(s: Vessel, o: Order) { s.order = o; s.mate = null; s.target = targetOf(o) as never; s.feats.delete('dropped'); if (o.k === 'back' && !s.body.home && s.body !== SUN) s.feats.add('round:' + s.body.id); }
/** 可以選的軌道高度（公尺）；巨行星和太陽由電腦挑最省油的。sync：和自轉同步的高度 */
export function heights(B: Body): { min: number; max: number; mid: number; high: number; sync: number } | null {
  if (B.gas || B === SUN) return null; const up = (x: number) => Math.ceil(x / 5000) * 5000, min = B.home ? 80_000 : up(Math.max(B.low, (B.atm?.top ?? 0) + 8000) + 3000), kid = B.kids.length ? Math.min(...B.kids.map(k => k.a - k.soi)) * .6 - B.radius : 1e12, max = Math.floor(Math.min(B.soi * .3 - B.radius, kid, 5e6) / 5000) * 5000;
  if (max < min + 10_000) return null; const c = (x: number) => Math.max(min, Math.min(max, up(x))), sync = B.spin ? Math.round(((B.mu / B.spin ** 2) ** (1 / 3) - B.radius) / 1000) * 1000 : 0; return { min, max, mid: c(Math.max(B.radius * .5, min * 2)), high: c(Math.max(B.radius * 1.6, min * 4)), sync: sync > min && sync < max ? sync : 0 };
}
/** 從低軌道換到 h 高的圓軌道，大約要多少 Δv */
export const climbDv = (B: Body, h: number, from = heights(B)?.min ?? B.low) => { const a = B.radius + from, b = B.radius + h, v = (r: number, s: number) => Math.sqrt(B.mu * (2 / r - 2 / s)), c = (r: number) => Math.sqrt(B.mu / r); return Math.abs(v(a, a + b) - c(a)) + Math.abs(c(b) - v(b, a + b)); };
/** 從母星 h 高的圓軌道減速回家要多少 */
export const downDv = (h: number) => { const R = HOMEB.radius + h, r = HOMEB.radius + 12_000; return Math.sqrt(HOMEB.mu / R) - Math.sqrt(HOMEB.mu * (2 / R - 2 / (R + r))); };
/** 換到選好的高度：先把軌道的另一邊拉到那麼高，飛到那裡再變圓。回 null 表示不用再換 */
function climb(s: Vessel, q: Order, B: Body): Advice | null {
  if (!q.h || q.up || s.phase !== 'fly' || s.node || s.throttle > 0) return null; const o = s.orbit, thin = B.atm?.top ?? 0, pe = o.pe - B.radius, ap = o.ap - B.radius, h = q.h, tol = Math.max(1500, h * .02), at = (x: number) => Math.abs(x - h) < tol;
  if (o.e >= 1 || pe < Math.max(thin, B.low * .6) || s.alt < thin + 1000 || o.ap > B.soi * .8) return null; if (at(pe) && at(ap)) { q.up = true; return null; }
  if (s.shouldStage || s.maxThrust() <= 0 && s.thrustLater) return A('這一節燒完了，換下一節', { stage: true }); const lift = !at(ap) && !at(pe), side = lift ? h > pe ? 'pe' : 'ap' : at(ap) ? 'ap' : 'pe', n = apsis(s, side, B.radius + h), H = B.radius + h, side2 = B.radius + (side === 'pe' ? pe : ap), cost = Math.abs(n?.pro ?? 0) + (lift ? Math.abs(Math.sqrt(B.mu / H) - Math.sqrt(Math.max(0, B.mu * (2 / H - 2 / (H + side2))))) : 0);   /* 兩次點火分開算，軌道橫跨目標高度時才不會變成零 */
  if (!n || s.maxThrust() <= 0 || s.deltaV < cost + 5 + (B.home && (q.ret || q.k === 'round' || s.crew) ? downDv(h) + 40 : 0)) { q.up = q.short = true; return null; }
  if (n.t - s.t < 40) n.t += o.period; n.why = `${lift ? h > pe ? '把軌道拉到' : '把軌道降到' : '在'} ${(h / 1000).toFixed(0)} 公里${lift ? '' : '高變成圓軌道'}`; s.node = n; return A(n.why, { sas: 'node' });
}
/** 後面第幾節會放出有電腦的載具 */
export function cargo(s: Vessel, want: (q: number) => boolean = () => true) { for (let k = s.stage; k < s.stages.length; k++) if (s.peek(k).dec.some(g => s.under(g).some(q => want(q) && s.L.insts.some(i => i.group === q && i.def.command && s.on(i))))) return k - s.stage; return -1; }
/** 會放出來的載具裡有沒有車 */
export const carAboard = (s: Vessel) => cargo(s, q => s.L.insts.filter(i => i.group === q && (i.def.roll?.f ?? 0) > 0 && s.on(i)).length > 1) >= 0;
/** 這艘船做不做得到；空字串就是可以 */
export function cannot(s: Vessel, o: Order): string {
  const B = bodyOf(o.b), here = s.body, down = s.phase === 'landed', kid = B.parent === here;
  if (s.phase === 'dead' || s.phase === 'splashed') return '這趟已經結束了'; if (!s.aero.insts.some(i => i.def.command)) return '船上沒有電腦或組員可以操控'; if (o.k === 'round' && B.home && here.home && (s.hasLift || s.copter)) return ''; if (!s.aero.engines.length && !s.thrustLater) return '這艘船沒有引擎';
  if (s.phase === 'pad' && B.home && o.k !== 'round' && s.deltaV < 3400) return '燃料只夠往上跳一下，進不了軌道'; if (s.phase === 'pad' && !B.home && s.deltaV < (B.parent?.home ? 5300 : 5600)) return '燃料不夠離開母星';
  if (o.h && B.home && here.home && (s.phase === 'pad' || s.orbited)) { const d = climbDv(B, o.h, s.phase === 'pad' ? undefined : (s.orbit.pe + s.orbit.ap) / 2 - B.radius) + (s.phase === 'pad' ? 3500 : 0) + (o.ret || o.k === 'round' || s.crew ? downDv(o.h) + 40 : 0); if (s.deltaV < d) return `燃料不夠上到 ${(o.h / 1000).toFixed(0)} 公里：要 ${d.toFixed(0)} m/s，只有 ${s.deltaV.toFixed(0)}`; }
  if (o.k === 'away') return here === HOMEB || here === SUN ? s.crew ? '會載著組員一去不回，請用無人船' : '' : '要從母星出發';
  if (o.k === 'back') return here.home ? '已經在母星了' : '';
  if (down && !here.home) return B === here ? '已經在這裡落地了' : '先選「回母星」，再去別的地方';
  if (here !== B && here !== HOMEB && here !== SUN && !kid) return '先回母星，再從那裡出發'; if (B.home && here !== HOMEB) return '要回去請選「回母星」';
  if (B.gas && (o.k === 'land' || o.k === 'rover' || o.k === 'round')) return `${B.name}沒有地面，只能繞行`;
  if (o.k === 'drop' && cargo(s) < 0) return '船上沒有可以投放的載具'; if (o.k === 'rover' && !carAboard(s) && !s.L.insts.some(i => i.group === 0 && i.def.roll && s.on(i))) return '船上沒有可以放下的車';
  const chute = s.homer || s.L.insts.some(i => i.def.chute && s.on(i)) || s.L.insts.some(i => i.def.shield && i.def.engine) && s.L.insts.some(i => i.def.leg); if (B.atm && B.atm.rho(0) > 1 && !chute && /land|rover|round/.test(o.k)) return `${B.name}的空氣很濃，要有降落傘`; if ((o.k === 'round' || o.ret) && !chute) return '沒有降落傘，回到母星會撞毀'; return '';
}
const A = (text: string, x: Partial<Advice> = {}): Advice => ({ text, dir: null, sas: 'prograde', throttle: 0, stage: false, warp: 1, ...x });
/** 選了代飛任務時的特別步驟；回 null 表示照一般導引飛 */
export function orderAdvise(s: Vessel): Advice | null {
  const q = s.order!, cut = s.body.home && s.phase === 'fly' && !s.node && s.throttle > 0 && s.orbited && s.orbit.pe - s.body.radius > ATMO.top ? A('已經在軌道上了，先關引擎') : null, home = () => { s.feats.add('round:' + q.b); s.feats.delete('dropped'); s.order = q.b === 'home' ? { k: 'round', b: 'home', up: true } : { k: 'back', b: 'home' }; return null; };
  if (q.k === 'round' && s.body.home && q.b === 'home' && s.orbited) return q.h && !q.up && cut || climb(s, q, s.body); if (q.b === SUN.id && s.body === SUN) return s.hasPanels && !s.deployed ? A('打開太陽能板', { unfold: true }) : A(`正在繞著${SUN.name}飛，近日點在燼石附近`, { done: true, sas: 'prograde' }); if (q.k === 'away') return s.feats.has('edge') ? A('已經離開太陽系，會一直往前飛', { done: true }) : null; if (q.k === 'round' && !s.body.home && s.body.id === q.b && s.phase === 'landed' && !s.crew && s.still0 > 5) return home(); if (q.k === 'round' || q.k === 'back') return null;
  const B = bodyOf(q.b); if (s.body !== B) return null;
  // 整艘可回收的船：事情做完就回家
  if (s.homer && q.ret !== false && !B.home && s.feats.has('dropped') && cargo(s) < 0 && s.cool <= 0) { s.feats.add('round:' + B.id); s.order = { k: 'back', b: 'home' }; return null; }
  if (q.k === 'land' || q.k === 'rover') {
    if (s.phase === 'splashed' && !B.home) return A(`在${B.name}平安落地了`, { sas: 'off', done: true });
    if (s.phase !== 'landed' || s.met < 60) return null; const wait = s.still0 < 5; if (q.k === 'rover' && cargo(s) >= 0) return A('平安著陸。正在放下車子', { sas: 'off', drop: !wait });
    if (q.ret && !s.rope && !wait) return home(); if (s.rope) return A('車子放到地面了，按 Y 切斷吊索，再按 ] 切過去開', { sas: 'off', done: true }); return A(`在${B.name}平安落地了`, { sas: 'off', done: !wait });
  }
  if (s.phase !== 'fly' || s.node) return null; const o = s.orbit, pe = o.pe - B.radius, ap = o.ap - B.radius, thin = B.atm?.top ?? 0;
  // 煞車煞過頭，軌道會碰到地面：不降落，順著軌道方向補回來
  if (!B.home && !B.gas && o.e < 1 && s.alt > thin && ap < B.low + 60_000 && pe < Math.max(thin, B.low) + (s.throttle > 0 ? 1500 : -B.low * .4) && (s.maxThrust() > 0 || s.thrustLater)) { if (s.shouldStage || s.maxThrust() <= 0) return A('這一節燒完了，換下一節', { stage: true }); const u = s.up(), vs = s.v.dot(u), d = s.v.clone().addScaledVector(u, -vs).normalize().addScaledVector(u, Math.max(-.2, Math.min(.5, -vs / 150))).normalize(); return A(`軌道太低了，加速把${B.name}軌道撐高`, { dir: d, sas: 'guide', throttle: s.nose().dot(d) > .97 ? .6 : 0 }); }
  if (s.throttle > 0) return cut;
  { const c = climb(s, q, B); if (c) return c; }
  if (o.e >= 1 || (B.home ? !s.orbited || pe < ATMO.top : B.gas ? !s.orbited : pe < Math.max(thin, B.low * .6) || ap > B.low + 51_000 && !q.up)) return null;
  if (s.peek().fair && !s.peek().dec.length) return A('拋開整流罩', { stage: true });
  if (q.k === 'drop' || s.homer && !B.home) { const c = cargo(s); if (c >= 0) return A(c ? `已進入${B.name}軌道，準備投放` : '放出載具', { drop: true }); }
  const fold = s.hasPanels && !s.deployed; if (q.ret && s.cool <= 0) return home(); return A(q.k === 'drop' ? `載具都放到${B.name}軌道上了，按 ] 切過去` : q.short ? `燃料不夠再往上，留在 ${(pe / 1000).toFixed(0)} 公里高的${B.name}軌道` : `正在環繞${B.name}`, { unfold: fold, done: !fold && s.cool <= 0 });
}
/** 用電腦整趟試飛過、確定做得到的範例船（tools/orders.ts）。改導引或範例後要重飛 */
const REST = ['hidden-1', 'ember', 'rust', 'skip', 'glow', 'rime', 'hoar', 'lamp', 'salt', 'plume', 'comb', 'glass', 'moss', 'herd', 'dusk', 'tide', 'reef'], NEARS = ['near'];
export const FLOWN: { n: string; k: Todo; b: string[] }[] = [
  { n: '遠方一號', k: 'orbit', b: ['home'] }, { n: '遠方一號', k: 'round', b: ['home'] }, { n: '織星', k: 'drop', b: ['home'] },
  { n: '望月', k: 'orbit', b: NEARS }, { n: '望月', k: 'land', b: NEARS }, { n: '望月', k: 'round', b: NEARS }, { n: '三葉草', k: 'drop', b: ['home', ...NEARS] }, { n: '播種者', k: 'drop', b: NEARS }, { n: '拓荒者', k: 'rover', b: NEARS }, { n: '垂釣者', k: 'rover', b: NEARS },
  { n: '遠行', k: 'orbit', b: [...REST, 'mist', 'veil', 'ring', 'deep'] }, { n: '遠行', k: 'land', b: [...REST, 'mist', 'veil'] }, { n: '遠行', k: 'round', b: ['hidden-1', 'rust', 'skip', 'comb', 'hoar', 'glass', 'salt', 'plume', 'tide', 'reef'] },
  { n: '遠播', k: 'drop', b: [...NEARS, ...REST, 'mist', 'veil', 'ring', 'deep'] }, { n: '遠耕', k: 'rover', b: [...NEARS, ...REST] }, { n: '漂流瓶', k: 'orbit', b: ['rust'] }, { n: '漂流瓶', k: 'away', b: ['home'] },
];
/** 繞行完再回母星，也試飛成功過的 */
const BACK: { n: string; b: string[] }[] = [{ n: '望月', b: NEARS }, { n: '遠行', b: [...REST.filter(x => x !== 'ember'), 'mist', 'veil', 'ring', 'deep'] }];
/** 做完要回家，而且不是一般的來回 */ const extra = (o: Order) => !!o.ret && /orbit|drop|rover/.test(o.k);
const reuseShip = (o: Order) => { const n = shipFor(o); return n && (o.b === 'near' || o.b === 'hidden-1') ? n : ''; };
/** 星球任務火箭：這件事該載什麼 */
const shipFor = (o: Order) => { const b = PLACES.find(x => x.id === o.b), k = o.k === 'orbit' ? 'sat' : o.k === 'rover' ? 'rover' : o.k === 'land' || o.k === 'round' && b && !thick(b) ? 'land' : null; return b && k && loads(b).includes(k) ? nameOf(b, k) : ''; };
export const flown = (n: string, o: Order) => extra(o) ? !!n && reuseShip(o) === n || o.k === 'orbit' && BACK.some(f => f.n === n && f.b.includes(o.b)) : !!n && shipFor(o) === n || FLOWN.some(f => f.n === n && f.k === o.k && f.b.includes(o.b));
export const pickShip = (o: Order) => extra(o) ? reuseShip(o) || (o.k === 'orbit' ? BACK.find(f => f.b.includes(o.b))?.n ?? '' : '') : shipFor(o) || (FLOWN.find(f => f.k === o.k && f.b.includes(o.b))?.n ?? '');
