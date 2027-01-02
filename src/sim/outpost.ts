import {frontierRates,advanceFrontier,type FrontierState} from './frontier.ts';
/** 據點：停在一起的船接上同一套電、水、燃料。船還是船，可以拆開飛走，所以東西不會憑空多出或不見 */
import {pump} from './town.ts'
import { Vector3 } from 'three'; import { BODY, SUN, eastOf, DAY, type Body } from './bodies.ts'; import type { Vessel } from './vessel.ts'; import { foodCap, labs, LOW, SPARE } from './station.ts'; import { on as has, serve } from './people.ts'; import { airAt } from './weather.ts';
export type Load = 'life' | 'comm' | 'lab' | 'mine'; export const LOADN: Record<Load, string> = { life: '居住', comm: '通訊', lab: '研究', mine: '採礦' };
import { type Plant, installed, production, processPlant, retireYard, receive } from './plant.ts';
import {studies,qualified,advanceStudies,transmit,type Project} from './studies.ts'
export interface Base {sounding?:import('./sounding.ts').Sounding; frontier?:FrontierState;legacy?:import('./secondlife.ts').Legacy;planned?:Survey;studies?:Project[]; town?:import('./town.ts').Town; plant?:Plant; lastImport?:number; id: string; name: string; body: string; /** 天體固定方向 */ dir: [number, number, number]; /** 在軌道上的站 */ air: boolean; t: number; /** 電池剩幾成 */ e: number; ore: number; off: Load[]; order: Load[]; /** 累積研究天數、連續有人住的天數 */ work: number; stay: number; /** 停電多久（秒）、跨過幾次夜 */ dark: number; nights: number; done: Record<string, number>; log: [number, string][]; /** 送出去過多少油 */ gave: number; /** 採冰機真的挖出過多少冰 */ mined?: number; farm?: 'fuel'|'food'|'reserve'; harvest?: number }
export interface Survey { b: string; d: [number, number, number]; ice: number; slope: number; sun: number; t: number }
export const STEPS: [string, string, string][] = [['find', '找水', '開探測車到兩個地方測量，至少相距 500 公尺，比較哪裡的冰多。'], ['power', '通電', '送太陽能板或同位素電池、蓄電池和一盞燈過來，接上據點。'], ['live', '有地方住', '送有座位的艙和補給艙。先看能住幾個人、撐幾天。'], ['mine', '開始採礦', '把採冰機停在冰層上接好，自動採冰煉油。'], ['stay', '留下來', '讓組員住滿 10 天，再安排輪替。'], ['fuel', '建燃料站', '替旁邊的船加一次油，從這裡出發去更遠的地方。']];
export const memberOf = (b: Base, v: Vessel) => v.feats.has('base:' + b.id) && v.phase !== 'dead', baseOf = (L: Base[], v: Vessel) => L.find(b => memberOf(b, v)) ?? null;
/** 軌道站分開時只有一邊留著站名 */
export function members(b: Base, all: Vessel[]): Vessel[] { const M = all.filter(v => memberOf(b, v)&&![...v.feats].some(f=>f.startsWith('freight:carrier:'))); if (!b.air || M.length < 2) return M; const w = (v: Vessel) => foodCap(v) * 1e4 + labs(v) * 1e6 + v.mass, k = M.reduce((a, v) => w(v) > w(a) ? v : a); for (const v of M) if (v !== k) v.feats.delete('base:' + b.id); return [k]; }
const sum = (V: Vessel[], f: (i: Vessel['aero']['insts'][0], v: Vessel) => number) => V.reduce((a, v) => a + v.aero.insts.reduce((x, i) => x + f(i, v), 0), 0);
export interface Rate { gen: number; sun: number; cap: number; crew: number; seats: number; labs: number; mine: number; ice: number; food: number; foodCap: number; fuel: number; fuelCap: number; need: Record<Load, number>; oreCap: number }
const tanks = (v: Vessel) => v.fuel.map((_, g) => g).filter(g => v.attached[g] && v.cap[g] > 0);
export const fuelIn = (v: Vessel) => tanks(v).reduce((a, g) => a + v.fuel[g], 0), fuelRoom = (v: Vessel) => tanks(v).reduce((a, g) => a + v.cap[g] - v.fuel[g], 0);
/** 給正數是加油，負數是抽油；回傳實際移動的量 */
export function pour(v: Vessel, kg: number): number { let left = Math.abs(kg); for (const g of tanks(v)) { const a = Math.min(left, kg > 0 ? v.cap[g] - v.fuel[g] : v.fuel[g]); v.fuel[g] += kg > 0 ? a : -a; left -= a; } const n = Math.abs(kg) - left; if (n > 0) v.rebuild(); return n; }
export function rates(b: Base, M: Vessel[]): Rate {
  const labN = labs2(M), mine = sum(M, (i, v) => (i.def.mine ?? 0) * Math.max(v.ice,installed(b,1)&&BODY[b.body].atm?.rho(0)? .18:0)), crew = M.reduce((a, v) => a + v.crew, 0);
  return { gen: (installed(b,2)?1:0)+sum(M, i => i.def.gen ?? 0), sun: sum(M, i => (i.def.sun ?? 0) * (i.def.track ? 1 : i.def.command ? .6 : .5)), cap: M.reduce((a, v) => a + v.capE, 0), crew, seats: M.reduce((a, v) => a + v.seats, 0), labs: labN, mine, ice: Math.max(0, ...M.map(v => v.ice)), food: M.reduce((a, v) => a + v.food, 0), foodCap: M.reduce((a, v) => a + v.larder(), 0), fuel: M.reduce((a, v) => a + fuelIn(v), 0), fuelCap: M.reduce((a, v) => a + fuelIn(v) + fuelRoom(v), 0), need: { life: crew * .04, comm: .01, lab: labN * .15, mine: mine * 5 }, oreCap: sum(M, i => (i.def.mine ?? 0) * 3000) };
}
const labs2 = (M: Vessel[]) => M.reduce((a, v) => a + labs(v), 0);
const A = new Vector3(), B1 = new Vector3(), Y = new Vector3(0, 1, 0);
/** 這時候那裡有沒有太陽；高度角的正弦 */
export function sunAt(B: Body, dir: [number, number, number], t: number) { const up = A.set(...dir).applyAxisAngle(Y, B.spin * t + B.phase); return up.dot(SUN.pos(t, B1).sub(B.pos(t, new Vector3())).normalize()); }
export const dayOf = (B: Body) => Math.min(60 * DAY, 2 * Math.PI / Math.max(1e-7, Math.abs(B.spin - (B.parent === SUN ? B.n : B.parent?.n ?? 0))));
/** 撐過一次黑夜要多少電 */
export const nightNeed = (b: Base, r: Rate) => b.air ? 0 : Math.max(0, (r.need.life + r.need.comm - r.gen) * dayOf(BODY[b.body]) * .5);
export interface Report { papers?:string[];rp: number; fund: number; why: string[]; dry: boolean }
/** 把據點算到 t。固定時間格，分幾次算結果都一樣。滿倉、停電、斷糧就停，不會出人命 */
export function run(b: Base, M: Vessel[], t: number, seed = 0): Report {
  retireYard(b,M)
  const out: Report = { rp: 0, fund: 0, why: [], dry: false, papers:[] }; if (!M.length || t <= b.t) { b.t = Math.max(b.t, t); return out; } const r = rates(b, M), B = BODY[b.body], H = Math.max(600, dayOf(B) / 48), far = B.home ? 1 : B.id === 'near' ? 1.6 : 2.6, order: Load[] = b.order.length ? b.order : ['life', 'comm', 'lab', 'mine'], greenCount = sum(M, i => i.def.green ? 1 : 0), green = greenCount > 0;
  receive(b,t);
  const rig=sum(M,i=>i.def.mine??0);
  const med = M.some(v => has(v, 'med')); let e = b.e * r.cap, food = r.food, fuel = r.fuel, ore = Math.min(b.ore, r.oreCap), was = b.air || sunAt(B, b.dir, b.t) > 0, rounds = 0; const food0 = food, /** 留著過夜的電，採礦和研究不能動 */ spare = r.cap * Math.max(.25, Math.min(.9, nightNeed(b, r) / Math.max(1, r.cap)));
  const experiments=studies(b).filter(q=>!q.sent&&qualified(b,M,q.id))
  let online=false
  let lived = 0; while (b.t < t - 1e-6 && rounds++ < 40000) {
    let h = Math.min(t, (Math.floor(b.t / H + 1e-9) + 1) * H) - b.t; const up = b.air ? .6 : Math.max(0, sunAt(B, b.dir, (Math.floor(b.t / H + 1e-9) + .5) * H)), lit = up > 0; if (was && !lit) b.nights++; was = lit; const mid=(Math.floor(b.t/H+1e-9)+.5)*H,fx=frontierRates(b,mid,seed),gen=r.gen+fx.generator+r.sun*Math.max(fx.solarFloor,lit?(B.atm&&!b.air?airAt(B,A.set(...b.dir),mid,seed).sun:1)*(b.air?.6:Math.min(1,up*2+.2)):0);
    const want = { ...r.need }; for (const k of b.off) want[k] = 0; const jobs=experiments.filter(q=>q.work<30-1e-6)
    if (food <= 0||!jobs.length) want.lab = 0;
    else if(r.labs>jobs.length)want.lab*=jobs.length/r.labs; if (r.crew < 1) { want.lab = 0; want.life = 0; } const crops = green && (b.farm === 'food' || (b.farm === 'reserve' && fuel >= .6*r.fuelCap)) && r.foodCap>0;
    const full = !(crops && food < r.foodCap) && fuel >= r.fuelCap - .5 && ore >= r.oreCap - .5; if (full || !r.mine) want.mine = 0;
    const plant=b.plant, making=!!plant?.job, milling=making||!!plant?.mode, rateKg=production(b,seed,rig)*fx.extraction;
    if(milling) want.mine=b.off.includes('mine')?0:making?(r.labs&&plant!.job!.left>0? .4:0):rateKg>0?rig*5:0;
    if(fx.extraction===0&&!making)want.mine=0;let net = gen; const on = {} as Record<Load, boolean>; for (const k of order) { const n = want[k]; on[k] = n > 0 && (net >= n || e > (k === 'mine' ? spare : k === 'lab' ? spare * .8 : 0)); if (on[k]) net -= n; } if (want.life > 0 && !on.life) net = Math.max(net, 0);
    // 停在下一件事發生的那一刻：沒電、斷糧、倉滿
    const eat0 = r.crew * (green ? .5 : 1) / DAY, low = med ? eat0 * DAY * LOW : 0, thin = med && food <= low * (1 + 1e-9), eat = thin ? eat0 / SPARE : eat0, dig = on.mine && !milling ? r.mine*fx.extraction : 0; if (net < 0) { h = Math.min(h, Math.max(1, e / -net)); for (const [k, line] of [['mine', spare], ['lab', spare * .8]] as const) if (on[k] && e > line) h = Math.min(h, Math.max(1, (e - line) / -net)); } if (food > 0 && eat > 0) h = Math.min(h, Math.max(1, (thin ? food : food - low) / eat)); // 每座溫室每日最多補一份，只分走正在開採的冰。滿倉後餘量仍煉油。
    const per=installed(b,3)?70:100;
    const rate = crops && dig > 0 && r.ice>0 ? Math.min(dig/per, greenCount/DAY) : 0;
    const melt = r.fuelCap - fuel > .5 ? dig * 2 : 0;
    if (dig > 0 && r.oreCap - ore > .5 && !melt) h = Math.min(h, Math.max(1, (r.oreCap - ore) / dig)); if (melt) h = Math.min(h, Math.max(1, (r.fuelCap - fuel) / melt));
    e = Math.max(0, Math.min(r.cap, e + net * h)); if (milling && on.mine) processPlant(b,h,rateKg);
    const grown = Math.min(rate * h, Math.max(0, r.foodCap - food + eat*h));
    food = Math.max(0, food + grown - eat*h);
    if (grown) b.harvest = (b.harvest ?? 0) + grown;
    if (dig) { b.mined = (b.mined ?? 0) + dig * h; ore = Math.min(r.oreCap + dig * h, Math.max(0,ore + dig * h - grown*per)); const m = Math.min(ore, melt * h, Math.max(0, r.fuelCap - fuel)); ore = Math.min(r.oreCap, ore - m); fuel += m; }
    if (want.life > 0 && !on.life) b.dark += h; else b.dark = 0; if (r.crew && food > 0 && b.dark < DAY) { b.stay += h / DAY; lived += h / DAY; if (on.lab) advanceStudies(jobs,h/DAY*fx.labRate,r.labs,r.crew); /* 單位是「實驗室・天」，中途增減實驗室也不會多算少算 */ } else b.stay = 0; b.t += h;online=!b.off.includes('comm')&&(on.comm||(!r.need.comm&&e>0));
    advanceFrontier(b,M,h,online,b.t-h/2,seed);if(online){const n=transmit(b,true,out.papers);out.rp+=Math.round(4*far)*n;out.fund+=Math.round(70*far)*n}
  }
  for (const v of M) serve(v, lived, t);
  b.e = r.cap ? e / r.cap : 0; b.ore = ore; const dF = fuel - r.fuel; let left = dF; for (const v of M) if (left > .01) left -= pour(v, Math.min(left, fuelRoom(v))); const kf = food0 > 0 ? Math.min(1,food / food0) : 0;
  let extra = Math.max(0,food-food0);
  for (const v of M) { v.food *= kf;
    const add = Math.min(extra, Math.max(0,v.larder()-v.food)); v.food+=add; extra-=add; v.foodT = t; v.stay = b.stay; v.charge = v.capE * b.e; }
  b.work=experiments.find(q=>!q.sent)?.work??0; out.dry = food0 > 0 && food <= 0; const r2 = rates(b, M); out.why = stops(b, r2, t); for (const s of stepsDone(b, r2)) if (!(s in b.done)) { b.done[s] = t; b.log.push([t, STEPS.find(x => x[0] === s)![1]]); } return out;
}
/** 現在什麼停著、為什麼 */
export function stops(b: Base, r: Rate, t: number): string[] { const L: string[] = [], lit = b.air || sunAt(BODY[b.body], b.dir, t) > 0; if (b.dark > 0) L.push(lit ? '電不夠，居住艙只剩緊急照明' : '夜裡沒電了，居住艙只剩緊急照明'); if (r.mine > 0 && !b.off.includes('mine')) { if (r.fuel >= r.fuelCap - .5 && b.ore >= r.oreCap - .5 && (!(b.farm && b.farm!=='fuel') || r.food>=r.foodCap)) L.push('油箱和原料倉都滿了，採礦停機'); else if (b.e < .35 && r.gen + (lit ? r.sun : 0) < r.need.mine) L.push('電不夠，採礦停機'); } if (r.crew && r.food <= 0) L.push('補給吃完了，研究停擺'); if (!lit && nightNeed(b, r) > r.cap) L.push(`撐過黑夜要 ${Math.round(nightNeed(b, r))} 單位的電，蓄電池只裝得下 ${Math.round(r.cap)}`); return L; }
export function stepsDone(b: Base, r: Rate): string[] { const L: string[] = []; if ((r.gen > .05 || r.sun > .5) && r.cap >= 400) L.push('power'); if (r.seats > 0 && r.foodCap > 0) L.push('live'); if (r.mine > 0 && ((b.mined ?? 0) > 1 || b.ore > 1)) L.push('mine'); /* 原料只有採冰機挖得出來；船上本來的油不算 */ if (b.stay >= 10) L.push('stay'); if (b.gave > 0) L.push('fuel'); return L; }
export const flat = (B: Body, d: Vector3) => { const e = eastOf(d), n = d.clone().cross(e), h = B.height(d); let s = 0; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s = Math.max(s, Math.abs(B.height(d.clone().addScaledVector(e, x * 25 / B.radius).addScaledVector(n, y * 25 / B.radius).normalize()) - h) / 25); return s; };
/** 在這裡量一次：冰、坡度、一天有多少太陽 */
export function measure(v: Vessel): Survey { const d = v.toFixed(v.r).normalize(), k = d.toArray() as [number, number, number], T = dayOf(v.body); let n = 0; for (let i = 0; i < 24; i++) if (sunAt(v.body, k, v.t + T * i / 24) > 0) n++; return { b: v.body.id, d: k, ice: v.ice, slope: flat(v.body, d), sun: n / 24, t: v.t }; }
export const gap = (B: Body, a: [number, number, number], b: [number, number, number]) => Math.acos(Math.max(-1, Math.min(1, a[0] * b[0] + a[1] * b[1] + a[2] * b[2]))) * B.radius;
/** 離據點多遠、接不接得上 */
export function reachTo(b: Base, v: Vessel): number { return b.air ? memberOf(b, v) ? 0 : 1e9 : v.body.id !== b.body ? 1e9 : gap(v.body, b.dir, v.toFixed(v.r).normalize().toArray() as [number, number, number]); }
export const LINK = 300;
export const canFound = (v: Vessel) => v.body.home ? v.phase === 'fly' && v.inOrbit && v.larder() > 0 : v.phase === 'landed' && !v.body.gas || v.phase === 'fly' && v.inOrbit && v.larder() > 0;
export function found(L: Base[], v: Vessel, t: number, no = nextId(L)): Base { const air = v.phase === 'fly', base = `${v.body.name}${air ? '站' : '據點'}`, call = (k: number) => base + (k ? ['二號', '三號', '四號', '五號'][k - 1] ?? k + 1 : ''); let n = 0; while (L.some(x => x.name === call(n))) n++; const b: Base = { id: 'b' + no, name: call(n), body: v.body.id, dir: v.toFixed(v.r).normalize().toArray() as [number, number, number], air, t, e: v.capE ? v.charge / v.capE : 0, ore: 0, off: [], order: ['life', 'comm', 'lab', 'mine'], work: v.work * Math.min(labs(v), v.crew / 2), /* 船上記的是天數，據點記的是「實驗室・天」 */ stay: v.stay, dark: 0, nights: 0, done: {}, log: [[t, '選定位置']], gave: 0 }; L.push(b); v.feats.add('base:' + b.id); return b; }
/** 接上：把每艘船電池裡實際的電加起來，照容量平均分回去，總量不變 */
export function link(b: Base, M: Vessel[], v: Vessel) { if (memberOf(b, v)) return; const A = [...M.filter(x => x !== v), v], c = A.reduce((a, x) => a + x.capE, 0), q = A.reduce((a, x) => a + x.charge, 0); v.feats.add('base:' + b.id); b.e = c ? q / c : 0; for (const x of A) x.charge = x.capE * b.e; v.mining = false; }
/** 拆下來：各自帶走自己電池裡的電 */
export function unlink(b: Base, v: Vessel) { v.feats.delete('base:' + b.id); }
/** 新據點的編號：用過的不再用，撤掉的據點留下的航線和船才不會認錯地方 */
export const nextId = (L: { id: string }[], used: string[] = [], last = 0) => Math.max(last, ...[...L.map(x => x.id), ...used].map(x => +x.slice(1) || 0)) + 1;
/** 從據點的油槽抽給這艘船 */
export function refuel(b: Base, M: Vessel[], v: Vessel, kg: number): number { const want = Math.max(0,Math.min(kg, fuelRoom(v))); let n = b.town&&want?pump(b.town,want):0; for (const x of M) if (x !== v && n < want) n += pour(x, -(want - n)); pour(v, n); b.gave += n; return n; }
/** 把船上的補給和多的油卸到據點 */
export function unload(M: Vessel[], v: Vessel, food: number, fuel: number): { food: number; fuel: number } { let f = 0, g = 0; for (const x of M) if (x !== v) { const a = Math.min(food - f, v.food, x.larder() - x.food); if (a > 0) { x.food += a; v.food -= a; f += a; } const k = Math.min(fuel - g, fuelIn(v), fuelRoom(x)); if (k > 0) { pour(v, -k); pour(x, k); g += k; } } return { food: f, fuel: g }; }
