import {Vessel} from './vessel.ts';
/** 補給航線：親手送到兩次，才能交給排班的船 */
import { Vector3 } from 'three'; import { DAY, BODY, HOMEB, ECL } from './bodies.ts'; import type { Design, Node } from './design.ts';
export interface Route { envelope?:{maxMass:number;minFuel:number;seats:number;legs:number;chute:number}; trial?: boolean; id: string; to: string; name: string; design: Design; rev: string; n: number; food: number; fuel: number; days: number; /** 出發時目的地領先多少角度；同一個星系內不用等窗口 */ lead: number | null; /** 目的地在哪顆星球、是不是軌道站。據點撤掉以後還要認得 */ body?: string; air?: boolean; plan: Plan; /** 到站時的船，接手時用 */ snap?: unknown }
export interface Plan { on: boolean; mode: 'once' | 'every' | 'below'; every: number; target: number; min: number; keep: number; cap: number; next: number; why: string }
export interface Run { id: string; route: string; to: string; body?: string; name: string; t0: number; t1: number; food: number; fuel: number; cost: number; state: 'way' | 'wait' | 'done' | 'back'; hand: boolean; gotFood: number; gotFuel: number }
export const PROVE = 2; export const newPlan = (): Plan => ({ on: false, mode: 'below', every: 60, target: 200, min: 1, keep: 200, cap: 2000, next: 0, why: '' });
export const shapeOf = (d: Design) => JSON.stringify(d.root).replace(/"u":\d+,?/g, '');
// Navigation proof belongs to the flight configuration, not a paint/name/serial.
function routeProfile(d:Design,allowFill=false){
 const ids=new Map<number,number>();
 function node(n:Node):unknown{
  ids.set(n.u,ids.size);
  const {u,nm,kids,...props}=n;void u;void nm;
  if(allowFill)delete props.fl;return [Object.entries(props).sort(([a],[b])=>a.localeCompare(b)),kids.map(node)];
 }
 const hardware=d.root?node(d.root):null;
 return {hardware,staging:[d.auto,d.stages.map(g=>g.map(id=>ids.get(id)??-1)),d.core===undefined?null:ids.get(d.core)??-1]};
}
export const profileKey=(d:Design)=>JSON.stringify(routeProfile(d));
function metrics(v:Vessel){return {mass:v.mass,fuel:v.fuel.reduce((a,n)=>a+n,0),seats:v.seats,legs:v.aero.insts.filter(i=>i.def.leg).length,chute:v.aero.insts.reduce((a,i)=>a+(i.def.chute??0),0)};}
/** A conservative envelope from a single completed run; never take maxima from unrelated flights. */
export function measureEnvelope(r:Route,d:Design,startMass:number,leftAfterDelivery:number){
 if(!d.root||!Number.isFinite(startMass)||!Number.isFinite(leftAfterDelivery)||leftAfterDelivery<0)return;
 const q=metrics(new Vessel(d));r.envelope={maxMass:Math.max(q.mass,startMass),minFuel:Math.max(0,Math.ceil(q.fuel-Math.max(0,leftAfterDelivery*.8))),seats:q.seats,legs:q.legs,chute:q.chute};
}
export function revisionGaps(r:Route,d:Design){
 const old=routeProfile(r.design,!!r.envelope),now=routeProfile(d,!!r.envelope),out:string[]=[];
 if(JSON.stringify(old.hardware)!==JSON.stringify(now.hardware))out.push('起飛／到站：硬體外形、安裝或推力限制不同，舊驗證沒有涵蓋');
 if(JSON.stringify(old.staging)!==JSON.stringify(now.staging))out.push('起飛／轉移：分節、主控艙或點火順序已改動');
 if(r.envelope&&d.root){const q=metrics(new Vessel(d)),e=r.envelope;
 if(q.mass>e.maxMass+.1)out.push('起飛質量超過實飛上限 '+Math.ceil(q.mass-e.maxMass)+' kg');
 if(q.fuel+.01<e.minFuel)out.push('轉移段燃料少於驗證底線 '+Math.ceil(e.minFuel-q.fuel)+' kg');
 if(q.seats<e.seats)out.push('乘員段少 '+(e.seats-q.seats)+' 席');
 if(q.legs<e.legs||q.chute<e.chute)out.push('下降段腳架或降落傘能力低於實飛配置');}
 return out;
}
export function adoptRevision(r:Route,d:Design){
 if(revisionGaps(r,d).length)return false;
 r.design=structuredClone(d);r.name=d.name;r.rev=shapeOf(d);return true;
}
/** 記一次親手送到。改過設計就重新算 */
export function prove(L: Route[], to: string, d: Design, food: number, fuel: number, days: number, lead: number | null): Route { const rev = shapeOf(d); let r = L.find(x => x.to === to && profileKey(x.design)===profileKey(d)); if (!r) { r = { id: 'v' + (L.reduce((a, x) => Math.max(a, +x.id.slice(1) || 0), 0) + 1), to, name: d.name, design: JSON.parse(JSON.stringify(d)), rev, n: 0, food, fuel, days, lead, plan: newPlan() }; L.push(r); } r.n++; /* 一班能載多少，要看同一趟實際送到的，不能把兩趟各自最多的湊在一起 */ if (food >= r.food && fuel >= r.fuel || (food < r.food || fuel < r.fuel) && food * 10 + fuel > r.food * 10 + r.fuel) { r.food = food; r.fuel = fuel; } r.days = Math.max(1, days); r.lead = lead; return r; }
/** 目的地現在領先母星多少角度 */
export function phaseOf(body: string, t: number): number | null { let B = BODY[body]; while (B?.parent && B.parent.id !== 'sun') B = B.parent; if (!B || B === HOMEB || !B.parent) return null; const a = B.rel(t, new Vector3()), h = HOMEB.rel(t, new Vector3()); return Math.atan2(h.clone().cross(a).dot(ECL), h.dot(a)); }
/** 下一次角度和親手飛那趟一樣，要等多久 */
export function windowIn(r: { to?: string; lead: number | null }, body: string, t: number): number { if (r.lead === null) return 0; const now = phaseOf(body, t); if (now === null) return 0; const rate = (phaseOf(body, t + DAY)! - now + Math.PI * 5) % (Math.PI * 2) - Math.PI, d = r.lead - now, T = Math.PI * 2; if (Math.abs(((d + Math.PI * 3) % T) - Math.PI) < .06) return 0; return Math.abs(rate) < 1e-9 ? 0 : (rate > 0 ? ((d % T) + T) % T / rate : ((-d % T) + T) % T / -rate) * DAY; }
/** 這一班該裝多少：補到指定量，扣掉已經在路上的 */
export const loadFor = (target: number, have: number, way: number, trip: number, room: number) => Math.max(0, Math.min(trip, target - have - way, room - way));
export const auto = (r: Route) => r.n >= PROVE || (r.n === 1 && !!r.trial);
export const extraFee = (r: Route, cost: number) => r.n===1 && r.trial ? Math.ceil(cost*.25) : 0;

export interface Stock { body: string; food: number; foodCap: number; fuel: number; fuelCap: number }
/** 外面的世界：查庫存、付錢、卸貨。都由呼叫的一方實際執行 */
export interface World3 { stock(id: string): Stock | null; bill(d: Design): number; funds(): number; pay(d: Design, fee: number): boolean; put(id: string, food: number, fuel: number): { food: number; fuel: number }; say(text: string, good?: boolean): void; /** 整班的貨都送到了 */ sent?(): void }
/** 過一天：先到站卸貨，再看要不要派下一班。照先後順序，一班一班來 */
export function haul(R: Route[], U: Run[], t: number, w: World3): void {
  const at = (id: string, body?: string) => { const st = w.stock(id); return st && body && st.body !== body ? null : st; };   // 編號一樣、星球不同，就不是原來那個據點
  for (const u of U.filter(u => u.state !== 'done').sort((a, b) => a.t1 - b.t1)) { if (u.t1 > t) continue; if (u.state === 'back') { u.state = 'done'; continue; } if (u.hand) { u.state = 'wait'; continue; } const st = at(u.to, u.body); if (!st) { if (u.state !== 'wait') w.say(`${u.name}到了，可是據點不在了，貨先留在船上。`); u.state = 'wait'; continue; } const g = w.put(u.to, u.food - u.gotFood, u.fuel - u.gotFuel); u.gotFood += g.food; u.gotFuel += g.fuel; if (u.food - u.gotFood < .5 && u.fuel - u.gotFuel < 5) { u.state = 'done'; w.sent?.(); w.say(`${u.name}送到了：補給 ${Math.round(u.gotFood)}、燃料 ${(u.gotFuel / 1000).toFixed(1)} 噸。`, true); } else { if (u.state !== 'wait') w.say(`${u.name}到了，倉庫滿了，剩下的貨等有空位再卸。`); u.state = 'wait'; } }
  for (const r of R) { const p = r.plan; if (!p.on || !auto(r)) { p.why = ''; continue; } const live = U.filter(u => u.route === r.id && u.state !== 'done'); if (live.length) { p.why = live[0].state === 'wait' ? '上一班還在等著卸貨' : live[0].state === 'back' ? '上一班正在回航' : '上一班還在路上'; continue; } if (p.mode === 'every' && t < p.next) { p.why = `下一班 ${Math.ceil((p.next - t) / DAY)} 天後`; continue; }
    const st = r.body ? at(r.to, r.body) : null; /* 不知道原本在哪顆星球，就不亂送 */ if (!st) { p.why = '找不到目的地'; p.on = false; w.say(`${r.name}的航線暫停：據點不在了。`); continue; } const wait = windowIn(r, st.body, t); if (wait > DAY) { p.why = `等出發窗口，還有 ${Math.ceil(wait / DAY)} 天`; continue; } const way = U.filter(u => u.to === r.to && (!u.body || u.body === st.body) && (u.state === 'way' || u.state === 'wait')), wf = way.reduce((a, u) => a + u.food - u.gotFood, 0), wo = way.reduce((a, u) => a + u.fuel - u.gotFuel, 0); /* 別條航線已經在路上的也要算 */
    const roomF = Math.max(0, st.foodCap - st.food - wf), food = p.mode === 'below' ? loadFor(p.target, st.food, wf, r.food, st.foodCap - st.food) : Math.min(r.food, roomF), fuel = Math.max(0, Math.min(r.fuel, st.fuelCap - st.fuel - wo)), few = r.food >= .5 && r.food < p.min - .5, okF = !few && food >= Math.max(.5, p.min), okO = fuel >= Math.max(5, r.fuel * .3); if (few) { p.why = `這艘船一趟只載 ${Math.round(r.food)} 份，達不到「一趟至少 ${p.min} 份」。把它調低，或換大一點的船`; continue; } if (!okF && !((p.mode !== 'below' || r.food < .5) && okO)) { p.why = p.mode === 'below' && r.food >= .5 ? '庫存還夠' : '倉庫快滿了，先不出發'; continue; }
    const normal = w.bill(r.design), fee = extraFee(r,normal), c = normal + fee; if (c > p.cap) { p.why = `這一班要 ${c} 萬銖，超過上限`; continue; } if (w.funds() - c < p.keep) { p.why = `經費不夠，要留 ${p.keep} 萬銖`; continue; } if (!w.pay(r.design, fee)) { p.why = '經費不夠'; continue; } const id = 'u' + (U.reduce((a, x) => Math.max(a, +x.id.slice(1) || 0), 0) + 1); U.push({ id, route: r.id, to: r.to, body: r.body ?? st.body, name: `${r.name}補給 ${id.slice(1)}`, t0: t, t1: t + r.days * DAY, food, fuel, cost: c, state: 'way', hand: false, gotFood: 0, gotFuel: 0 }); p.next = t + (p.mode === 'every' ? p.every * DAY : 0); if (p.mode === 'once') p.on = false; p.why = '剛出發'; }
  const old = U.filter(u => u.state === 'done'); if (old.length > 20) for (const u of old.slice(0, old.length - 20)) U.splice(U.indexOf(u), 1);
}
/** 舊存檔補上目的地在哪顆星球：先看親手送到時的船在哪裡，再看現在的據點 */
export function heal(R: Route[], U: Run[], B: { id: string; body: string; air: boolean }[]) { for (const r of R) { const b = B.find(x => x.id === r.to), q = (r.snap as { o?: { body?: { $b?: string } } } | undefined)?.o?.body?.$b; r.body ??= q && BODY[q] ? q : b?.body; if (b && b.body === r.body) r.air ??= b.air; } for (const u of U) u.body ??= R.find(r => r.id === u.route)?.body ?? B.find(x => x.id === u.to)?.body; }
/** 撤掉據點：去那裡的航線都停，記下原本的地點，好改送到同一顆星球的別處 */
export function orphan(R: Route[], U: Run[], b: { id: string; body: string; air: boolean }) { for (const r of R) if (r.to === b.id && (r.body ?? b.body) === b.body) { r.body = b.body; r.air = b.air; r.plan.on = false; } for (const u of U) if (u.to === b.id) u.body ??= b.body; }
/** 掉頭：來得及就花同樣時間飛回來，貨不會到站 */
export const turnBack = (u: Run, t: number) => { if (u.state === 'way' || u.state === 'wait') { u.t1 = t + Math.min(u.t1, t) - u.t0;   /* 等卸貨的時間不算在路上 */ u.state = 'back'; } };
