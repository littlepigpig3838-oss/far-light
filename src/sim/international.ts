/** International commissions are another finite assignment on the existing service ledger.
 * No new political allegiance, daily stipend, duplicated passenger seats or award multiplier. */
import {DAY} from './bodies.ts';
import type {Nid} from './nation.ts';
import {capacity,catalog,minor,inClass,population,type Town} from './town.ts';
import {cash} from './treasury.ts';
import type {Career} from './career.ts';
import type {World} from './world.ts';
import type {Base} from './outpost.ts';
import type {Vessel} from './vessel.ts';

export const commissions={
 research:{nation:'north',name:'北礁異地樣本聯研',role:1,kits:[5],work:8,window:45,fee:45,cap:260,limit:2,detail:'實際接入船上的未兌現樣本一份＋通電觀測室＋駐站研究員八個有效工作日。'},
 build:{nation:'iron',name:'鐵潮跨站聯合施工',role:2,kits:[9],work:6,window:90,fee:65,cap:350,limit:2,detail:'由不同站實付航耗運抵至少 400 kg 建材，再完成一座新設施，工程師工作六日。'},
 supply:{nation:'sand',name:'白沙糧食支援與轉運',role:4,kits:[9],work:5,window:60,fee:30,cap:160,limit:2,detail:'物流員在通訊站實際協調至少一個別站累計接收 30 份口糧，工作五日。'}
} as const satisfies Record<string,{nation:Nid;name:string;role:number;kits:readonly number[];work:number;window:number;fee:number;cap:number;limit:number;detail:string}>;
export type Commission=keyof typeof commissions;
type SupplyBase={food:Record<string,number>;materials:number;lots:number[]};
export type IntlOrder={uid:string;kind:Commission;nation:Nid;station:string;body:string;phase:'active'|'done'|'cancel'|'expired';opened:number;due:number;work:number;paid:number;fee:number;last?:number;sample?:string;baseline:SupplyBase;reason?:string;closed?:number;worker?:number}
export interface InternationalBook {orders:IntlOrder[]}
type IWorld=World&{international?:InternationalBook};
type ITown=Town&{intlDuty?:number[]};
const orders=(w:IWorld)=>w.international?.orders??[];
const stockKey=(k:Commission)=>'service:reserved:joint:'+k;
const marketSite=(b:Base,k:Commission)=>'service:joint:site:'+k+':'+b.body;
const sampleKey=(body:string,sample:string)=>'service:joint:sample:'+JSON.stringify([body,sample]);
const payKey=(id:string)=>'service:paid:'+id;
const sourceKey=(b:Base)=>JSON.stringify([b.body,b.id]);
function receiveKg(b:Base){return Object.values(b.plant?.receivedFrom??{}).reduce((s,v)=>s+Math.max(0,v.kg||0),0)}
function foodSent(w:World,b:Base){const key=sourceKey(b);return Object.fromEntries(w.bases.filter(a=>a!==b).map(a=>[sourceKey(a),a.plant?.goodsReceipts?.[key]?.food??0]))}
function readyLots(b:Base){return b.town?.lots.filter(l=>l.k>0&&!l.left&&!l.build?.pending).map(l=>l.id)??[]}
function baseline(w:World,b:Base):SupplyBase{return {materials:receiveKg(b),lots:readyLots(b),food:foodSent(w,b)}}
export function jointOrders(w:IWorld,b?:Base){return orders(w).filter(o=>!b||o.station===b.id&&o.body===b.body)}
function tiesReady(w:World,n:Nid){const tie=w.ties[n];return !!tie&&tie.n>0&&(tie.deal.includes('share')||tie.deal.includes('swap'))}
function qualifiedWorkers(t:Town,role:number){const crew=t.cats.filter(c=>c.role===role&&!minor(t,c)&&!inClass(t,c.id)).map(c=>c.id).sort((a,b)=>a-b);
 // Existing passenger contracts have first call on a discrete worker per relevant role.
 if(t.service&&t.service.phase!=='back'&&t.service.roles.includes(role))crew.shift();return crew;}
function activeOrder(w:IWorld,b:Base,k:Commission){return orders(w).some(o=>o.station===b.id&&o.body===b.body&&o.kind===k&&o.phase==='active')}
function sampleCandidate(w:IWorld,c:Career,b:Base,M:Vessel[]){for(const v of M)for(const text of v.samples){if(!text||Object.hasOwn(w.done,sampleKey(b.body,text)))continue;
 // The established physical sample research path cannot also cash in this same type of result.
 if(c.papers.some(p=>p.startsWith(b.body+'/')&&p.split('/').slice(3).join('/')===text)||b.studies?.some(s=>s.sample===text))continue;return {v,text}}}
export function quoteInternational(w:IWorld,b:Base,c:Career,M:Vessel[],key:string){
 if(!Object.hasOwn(commissions,key)||!b.town||b.air)return null;
 const k=key as Commission,def=commissions[k],t=b.town,market=Math.max(0,def.limit-(w.done[stockKey(k)]??0)),sample=k==='research'?sampleCandidate(w,c,b,M):undefined;
 const kits=def.kits.every(id=>capacity(t).at(id).length>0),workers=qualifiedWorkers(t,def.role).length;
 const error=!tiesReady(w,def.nation)?'需先完成此國既有交流或技術交換':activeOrder(w,b,k)?'本站已有同類合約':!market?'該國外部名額已用完':Object.hasOwn(w.done,marketSite(b,k))?'此天體同類訂單已接過':!kits?'缺通電設備：'+def.kits.map(i=>catalog[i][0]).join('、'):!workers?'欠未被既有合約佔用的成年專業人員':k==='research'&&!sample?'需未兌現的新實物樣本':k==='build'&&!w.bases.some(a=>a!==b&&!!a.plant)?'需可供貨的另一座據點':k==='supply'&&!w.bases.some(a=>a!==b&&!!a.town)?'需另一座可接受口糧的據點':c.spendable()<def.fee?'保留安全金後的可用款不足':'';
 return {k,def,market,sample:sample?.text,kits,workers,error,maxNet:def.cap-def.fee};
}
export function bookInternational(w:IWorld,b:Base,c:Career,M:Vessel[],k:string,day:number){
 const q=quoteInternational(w,b,c,M,k);if(!q||!Number.isSafeInteger(day))return '無效合約';if(q.error)return q.error;
 const sample=q.k==='research'?sampleCandidate(w,c,b,M):undefined;if(q.k==='research'&&!sample)return '樣本已不在庫';
 const serial=w.done['service:serial']=(w.done['service:serial']??0)+1,uid='I'+serial;
 w.done[stockKey(q.k)]=(w.done[stockKey(q.k)]??0)+1;w.done[marketSite(b,q.k)]=day;
 if(sample){sample.v.samples.splice(sample.v.samples.indexOf(sample.text),1);w.done[sampleKey(b.body,sample.text)]=day}
 cash(c,'國際委託實付準備金',-q.def.fee);
 const o: IntlOrder={uid,kind:q.k,nation:q.def.nation,station:b.id,body:b.body,phase:'active',opened:day,due:day+q.def.window,work:0,paid:0,fee:q.def.fee,baseline:baseline(w,b),...(sample?{sample:sample.text}:{})};
 (w.international??={orders:[]}).orders.push(o);assignInternational(w,b);return '';
}
/** Explicit staffing reservation, after the existing passenger service/teaching has first priority. */
export function assignInternational(w:IWorld,b:Base){
 const t=b.town as ITown|undefined;if(!t)return [] as number[];
 const active=jointOrders(w,b).filter(o=>o.phase==='active');const used:number[]=[];
 for(const o of active){delete o.worker;const d=commissions[o.kind];
  if(!d.kits.every(k=>capacity(t).at(k).length)||t.blackout)continue;
  const id=qualifiedWorkers(t,d.role).find(i=>!used.includes(i));if(id===undefined)continue;o.worker=id;used.push(id);}
 if(used.length)t.intlDuty=used;else delete t.intlDuty;
 return used;
}
export function stopInternational(w:IWorld,b:Base,id:string,day:number){const o=jointOrders(w,b).find(o=>o.uid===id&&o.phase==='active');if(!o)return '無進行中的委託';o.phase='cancel';o.closed=day;o.reason='提前結束，不多領尾款，不刷新市場';assignInternational(w,b);return ''}
export function proofInternational(w:IWorld,b:Base,o:IntlOrder){
 if(o.kind==='research')return {portion:o.sample?1:0,text:o.sample?'已移交唯一實物樣本 '+o.sample:'尚無實物'};
 if(o.kind==='build'){const n=Math.max(0,receiveKg(b)-o.baseline.materials),finished=readyLots(b).filter(id=>!o.baseline.lots.includes(id));return {portion:n>=400&&finished.length?1:n>=400?.5:0,text:'新實收 '+Math.floor(n)+'/400 kg；新完工 '+finished.length+' 座'}}
 const qty=Object.entries(foodSent(w,b)).reduce((n,[id,food])=>n+Math.max(0,food-(o.baseline.food[id]??0)),0);return {portion:Math.min(1,qty/30),text:'其他站實收 '+Math.floor(qty)+'/30 份'};
}
function pay(w:IWorld,c:Career,o:IntlOrder,target:number){const d=commissions[o.kind],already=Math.max(o.paid,w.done[payKey(o.uid)]??0);
 const amount=Math.max(0,Math.min(d.cap,target)-already);w.done[payKey(o.uid)]=o.paid=already+amount;if(amount){cash(c,'按日履約實收款',amount);c.lastCompleted=(o.last??o.opened)*DAY;}return amount}
export function settleInternational(w:IWorld,c:Career,day:number){
 if(!Number.isSafeInteger(day))return 0;let paid=0;

 for(const o of orders(w)){if(o.phase!=='active'||day<=o.opened||o.last!==undefined&&day<=o.last)continue;
  o.last=day;if(day>o.due){o.phase='expired';o.closed=o.due;o.reason='期限已過；不結算逾期交付';delete o.worker;continue}const b=w.bases.find(x=>x.id===o.station&&x.body===o.body);if(!b?.town){o.phase='cancel';o.closed=day;o.reason='據點撤站，保留已付紀錄';continue}
  const t=b.town,d=commissions[o.kind],p=proofInternational(w,b,o);
  const working=o.worker!==undefined&&!t.blackout&&qualifiedWorkers(t,d.role).includes(o.worker)&&d.kits.every(id=>capacity(t).at(id).length);
  if(working)o.work=Math.min(d.work,o.work+1);
  o.reason=working?p.text:'缺可用人員、能源或設備；不計工作日';
  // Milestone pay comes from the same finite service payment ledger. No proof = no cash.
  if(o.work>=Math.ceil(d.work/2)&&p.portion>=.5)paid+=pay(w,c,o,Math.floor(d.cap*.35));
  if(o.work>=d.work&&p.portion>=1){paid+=pay(w,c,o,d.cap);o.phase='done';o.closed=day;b.log.push([day*DAY,'國際結案 '+d.name+' '+o.uid]);delete o.worker}
  else if(day>=o.due){o.phase='expired';o.closed=day;o.reason='期滿，僅保留合格已收款';delete o.worker}
 }
 for(const b of w.bases)assignInternational(w,b);
 return paid
}
/** Real prerequisites/parallel jobs, not a population-based income multiplier. */
export function citySpecialties(w:IWorld,b:Base){const t=b.town;if(!t)return [];
 const p=capacity(t),worker=(r:number)=>qualifiedWorkers(t,r).length,anyFood=Object.values(foodSent(w,b)).some(v=>v>0);
 return [{name:'採礦與加工',ready:!!b.plant?.mode||!!t.refinery?.machines.some(m=>m.kind==='drill'&&!m.left),why:'需實際礦場與庫位'},
 {name:'科考',ready:!!p.at(5).length&&!!worker(1),why:'觀測室與空閒研究人員'},
 {name:'旅遊',ready:!!p.at(8).length&&!!worker(8),why:'餐飲接待與有限旅客名額'},
 {name:'農業外銷',ready:p.grown>population(t)&&anyFood,why:'餘糧和外站實收'},
 {name:'交通及救援港',ready:!!p.at(9).length&&!!worker(4)&&w.routes.some(r=>r.to===b.id&&r.body===b.body&&r.n>=2),why:'通訊、物流與已驗證航線'},
 {name:'培養遠征人員',ready:!!p.at(18).length&&!!worker(5),why:'有電學院與教師'}];
}
