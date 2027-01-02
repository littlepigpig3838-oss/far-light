import {cash} from './treasury.ts';
/** 暖汐一條裝配線。材料以等值萬銖計，缺料隨單採買。已付款的成品等空位，不佔回收保留格。 */
import { DAY } from './bodies.ts';
import { ROOM, salvage, worth, type Unit } from './depot.ts';
import { layout, type Design } from './design.ts';
import { PART } from './parts.ts';
import { price, type Career } from './career.ts';
import { shapeOf } from './route.ts';
import { Vessel } from './vessel.ts';

export const materials = ['金屬', '合金', '電子'] as const;
type Bin = [number, number, number];
export interface Batch { purchase?:boolean; unit: Unit; total: number; left: number; start: number; step: number; cash: number; used: Bin }
export interface Works { credit?:Bin; legacy?:{pending?:{id:number;cash:number;bins:Bin;q:Batch}[];closed:number[];disputed:unknown[];lastCash:number;lastBins:Bin}; plan?:{purchase?:boolean;d:Design; goal:number; keep:number; limit:number; month:number; state:string}; bins: Bin; queue: Batch[]; built: number; recycled: number }
export const newWorks = (): Works => ({ credit:[0,0,0], bins: [0, 0, 0], queue: [], built: 0, recycled: 0 });
export const lineLimit = 10;
export const pending = (w: Works) => w.queue.reduce((s, q) => s + q.left, 0);
export const nextReady = (q: Batch) => q.start + q.step * (q.total - q.left + 1);
const finish = (q: Batch) => q.start + q.step * q.total;
function recipe(count: Unit['count'], budget: number): Bin {
  const weights: Bin = [0, 0, 0];
  for (const [id, n] of Object.entries(count)) {
    const p = PART[id]; if (!p) continue;
    weights[p.engine ? 1 : p.command || p.sun || p.gen ? 2 : 0] += price(p) * n;
  }
  const total = weights.reduce((a, b) => a + b, 0);
  if (!total) return [0,0,0];
  const a = Math.floor(weights[0] * budget / total), b = Math.floor((weights[0] + weights[1]) * budget / total);
  return [a, b - a, budget - b];
}
export function scrapYield(u: Unit) {
  return recipe(u.count, Math.floor(worth(u) * 1.15));
}
export function recycle(c: Career, id: number) {
  const u = c.depot.find(x => x.id === id);
  if (!u) return false;
  const add = scrapYield(u);
  if (!add.some(Boolean)) return false;
  add.forEach((n, i) => c.works.bins[i] += n);
  c.depot.splice(c.depot.indexOf(u), 1); c.works.recycled++; return true;
}
export function quote(c: Career, d: Design, n: number, t: number) {
  const w = c.works, last = w.queue.at(-1), count: Unit['count'] = {};
  if (d.root) for (const i of layout(d.root).insts) count[i.def.id] = (count[i.def.id] ?? 0) + 1;
  const retail = c.lotCost(d, n), base = Math.ceil(retail * .86);
  const need = recipe(count, Math.floor(base * .35)), used: Bin = [0,0,0];
  // Only cash is accepted by the supplier.
  const cash = base - used.reduce((a, b) => a + b, 0);
  const days = Math.max(3, Math.ceil((3 + c.lotCost(d, 1) / 24) * ('hall' in c.perk ? .8 : 1)));
  const start = Math.max(t, last ? finish(last) : t);
  const reason = !Number.isInteger(n) || n < 1 || n + pending(w) > lineLimit ? '排程最多十枚，含待入庫成品' :
    !d.root || base < 2 ? '請先完成設計' : c.locked(d).length ? '尚有未研究的零件' :
    cash > c.funds ? '經費還差 ' + Math.ceil(cash - c.funds) + ' 萬銖' : '';
  return { cash, start, days, need, used, reason, retail };
}
export function submit(c: Career, v: Vessel, n: number, t: number) {
  const q = quote(c, v.design, n, t);
  if (q.reason) return q.reason;
  const g = salvage(v);
  if (!g || g.value < 2 || g.value !== c.lotCost(v.design, 1)) return '請使用完整的新設計';
  const lot = c.unitN + 1;
  const unit: Unit = { id: lot, src: 'works' + lot, lot, name: v.design.name || '未命名',
    node: structuredClone(g.node), count: g.count, value: g.value, share: q.cash / (n * g.value),
    uses: 0, wet: false, plane: v.plane, plan: structuredClone(v.design) };
  c.unitN += n; cash(c,'供應商採購',-q.cash);
  q.used.forEach((m, i) => c.works.bins[i] -= m);
  c.works.queue.push({ purchase:true,unit, total: n, left: n, start: q.start, step: q.days * DAY, cash: q.cash, used: q.used });
  return '';
}
/** 只可撤回尚未動工的末單，材料與經費原額退還。 */
export function withdraw(c: Career, id: number, t: number) {
  const q = c.works.queue.at(-1);
  if (!q || q.unit.id !== id || q.start <= t || q.left !== q.total) return false;
  c.works.queue.pop(); cash(c,'撤單原額退回',q.cash);
  q.used.forEach((m, i) => c.works.bins[i] += m);
  return true;
}
/** 每月結帳時最多補一枚，只用空閒產線，不撤玩家的排程。 */
export function maintain(c:Career,t:number){
 const w=c.works, p=w.plan;
 if(!p || p.month>=c.month)return;
 p.month=c.month;
 if(c.depot.length>=ROOM || w.queue.length){p.state='倉位或產線已滿';return;}
 const key=shapeOf(p.d);
 if(c.depot.filter(u=>u.lot && shapeOf(u.plan)===key).length>=p.goal){p.state='庫存足夠';return;}
 const q=quote(c,p.d,1,t);
 if(q.reason || q.cash>p.limit || c.funds-q.cash<Math.max(p.keep,c.returnReserve+c.lifeReserve)){p.state=q.reason||'保留經費或每月上限不足';return;}
 p.state=submit(c,new Vessel(p.d),1,t)||'已安排一枚';
}
export function deliver(c: Career, t: number) {
  const w = c.works;
  while (w.queue.length && c.depot.length < ROOM) {
    const q = w.queue[0];
    if (t < nextReady(q)) break;
    const id = q.unit.id + q.total - q.left;
    c.depot.push({ ...structuredClone(q.unit), id, src: 'works' + id });
    w.built++;
    if (!--q.left) w.queue.shift();
  }
}
/** Reconcile only paid, identifiable old batches. Unverifiable records stay available, never manufactured/refunded. */
export function migrateOrders(c:Career){
 const w=c.works,old=w.queue.filter(q=>!q?.purchase);if(!old.length)return;
 const ledger=w.legacy??={closed:[],disputed:[],lastCash:0,lastBins:[0,0,0]};
 const closed=new Set(ledger.closed),groups=new Map<number,Batch[]>();
 const dispute=(q:unknown)=>{if(!ledger.disputed.some(x=>JSON.stringify(x)===JSON.stringify(q)))ledger.disputed.push(q)};
 for(const q of old){
  if(!Number.isSafeInteger(q?.unit?.id)||q.unit.id<1){dispute(q);continue;}
  const list=groups.get(q.unit.id)??[];list.push(q);groups.set(q.unit.id,list);
 }
 w.queue=w.queue.filter(q=>q?.purchase);
 for(const [id,items] of groups){
  if(closed.has(id)||ledger.pending?.some(p=>p.id===id))continue;
  const q=items[0];
  if(items.some(x=>JSON.stringify(x)!==JSON.stringify(q))||q.unit.src!=='works'+id||!Number.isInteger(q.total)||q.total<1||q.total>lineLimit||
    !Number.isInteger(q.left)||q.left<0||q.left>q.total||!Number.isFinite(q.cash)||q.cash<0||!Array.isArray(q.used)||q.used.length!==3||q.used.some(v=>!Number.isFinite(v)||v<0)){
   for(const item of items)dispute(item);continue;
  }
  let remaining=q.left;
  for(let n=q.total-q.left;n<q.total;n++)if(c.depot.some(u=>u.id===id+n&&u.src==='works'+(id+n)))remaining--;
  const share=remaining/q.total,cash=Math.round(q.cash*share);
  (ledger.pending??=[]).push({id,cash,bins:q.used.map(v=>Math.floor(v*share)) as Bin,q});
 }
}

export function applyLegacy(c:Career){
 const w=c.works,l=w.legacy;if(!l?.pending?.length)return false;
 const credit=w.credit??=[0,0,0];for(const p of l.pending){if(l.closed.includes(p.id))continue;
 cash(c,'舊帳沖回（非營運利潤）',p.cash);l.lastCash+=p.cash;p.bins.forEach((v,i)=>{credit[i]+=v;l.lastBins[i]+=v;});l.closed.push(p.id);}
 l.pending=[];return true;
}
