/** Shared carrier, berth, and retained-cargo ledger for real freight contracts. */
import type {World} from './world.ts';
import type {Vessel} from './vessel.ts';
import {DAY} from './bodies.ts';
import {memberOf,reachTo,LINK,type Base} from './outpost.ts';
import {holds} from './payload.ts';
import {exportableFuel} from './equipment-plan.ts';
import {cargoQuote,cancelFreight,divert,transfer,total,warehouseLimit,goodsRoom,newPlant,type Plant} from './plant.ts';
import {cash,type Books} from './treasury.ts';
type Quote=NonNullable<ReturnType<typeof cargoQuote>>;
type Cargo=NonNullable<Plant['cargo']>;
type Site={id:string;body:string;air:boolean;name:string};
type Wallet={funds:number;books?:Books;returnReserve?:number;lifeReserve?:number;lau?:Record<string,{loan?:boolean}>};
export type CarrierChoice='auto'|'contract'|number;
export type PortRun={id:string;from:Site;to:Site;backup?:Site;carrier?:string;carrierName:string;fee:number;extraFees:number;fuel:number;returnAt:number;state:'shipping'|'held'|'returning'|'done';cargo?:Cargo;why?:string};
declare module './world.ts' {interface World{portRuns?:PortRun[];portSerial?:number}}
declare module './plant.ts' {interface Plant {carrier?:CarrierChoice}}
const site=(b:Base):Site=>({id:b.id,body:b.body,air:b.air,name:b.name});
const same=(a:Site,b:Base)=>a.id===b.id&&a.body===b.body;
const live=(w:World,a:Site)=>w.bases.find(b=>same(a,b));
const money=(w?:Wallet|null)=>w?Math.max(0,w.funds-(w.returnReserve??0)-(w.lifeReserve??0)):Infinity;
const tag='freight:carrier:';
export const portCarrierBusy=(v:Vessel,_t?:number)=>[...v.feats].some(f=>f.startsWith(tag));
export function portBusy(b:Base,t:number){const p=b.plant,s=b.town;return !!(p?.cargo||(p?.departure?.until??0)>t||(p?.rack?.until??0)>t||s?.flight||s?.incoming||s?.outbound||s?.waiting)}
const purchased=(v:Vessel,w?:Wallet|null)=>{const id=[...v.feats].find(f=>f.startsWith('lau:'))?.slice(4);return !!id&&(!w?.lau||!!w.lau[id]&&!w.lau[id].loan);};
const mass=(q:Quote)=>q.goods?q.goods.n*(q.goods.kind==='food'?2:1):total(q.kg);
export function ownedFreight(a:Base,b:Base,M:Vessel[],q:Quote,w?:Wallet|null){
 return M.filter(v=>purchased(v,w)&&memberOf(a,v)&&!portCarrierBusy(v)&&!v.crew&&!v.guests&&v.body.id===a.body&&
 (a.air?v.inOrbit:v.phase==='landed'&&reachTo(a,v)<=LINK)&&a.body===b.body&&a.air===b.air&&
 v.aero.insts.some(i=>i.def.command&&!i.def.crew)&&v.aero.insts.some(i=>i.def.engine&&!i.def.solid)&&
 holds(v).filter(h=>!v.aero.covered.has(h.id)).reduce((s,h)=>s+Math.min(1400-h.kg,Math.max(0,2.2-h.m3)*500),0)+1e-6>=mass(q)&&exportableFuel(v)>=q.fuel*2-1e-6);
}
export const charterFee=(q:Quote)=>Math.max(1,Math.ceil(5+mass(q)/200+q.fuel/150+(q.due-q.depart)/DAY));
export function freightChoices(a:Base,b:Base,M:Vessel[],q:Quote,w?:Wallet|null){return {own:ownedFreight(a,b,M,q,w),fee:charterFee(q),cash:money(w),kilograms:mass(q),roundTrip:q.fuel*2,commission:q.due+(q.due-q.depart)};}
export function bookFreight(w:World,a:Base,b:Base,M:Vessel[],t:number,q:Quote|null,wallet?:Wallet|null,choice:CarrierChoice='auto',backup?:Site,keep=0){
 if(!q)return '沒有可承運的貨物或窗口';if(!w.bases.includes(a)||!w.bases.includes(b)||portBusy(a,t)||portBusy(b,t)||q.racks.some(r=>portBusy(r.base,t)))return '共用裝卸／轉運泊位已被占用';
 const eligible=ownedFreight(a,b,M,q,wallet),own=typeof choice==='number'?M[choice]:choice==='auto'?eligible[0]:undefined;
 if(typeof choice==='number'&&(!own||!eligible.includes(own)))return '指定自有船已離站、載不下、油不足或有班次';
 const fee=own?0:charterFee(q),fuel=own?q.fuel*2:q.fuel,donors=own?[own]:M.filter(v=>memberOf(a,v)&&!portCarrierBusy(v));
 if(donors.reduce((s,v)=>s+exportableFuel(v),0)<fuel+Math.max(0,keep)-1e-6)return '燃料不足或須保留返航用量';
 if(money(wallet)<fee)return '委外運費不足（保留生活及返航經費）';
 const reason=transfer(a,b,donors,t,{...q,fuel});if(reason)return reason;
 if(wallet&&fee)cash(wallet,'貨運委外',-fee);
 const id=b.plant!.cargo!.booking!,returnAt=q.due+(own?q.due-q.depart:0);
 const r:PortRun={id,from:site(a),to:site(b),backup,carrierName:own?.design.name??'付費委外',fee,extraFees:0,fuel,returnAt,state:'shipping'};
 if(own){w.portSerial=(w.portSerial??0)+1;r.carrier=tag+w.portSerial;own.feats.add(r.carrier);}
 (w.portRuns??=[]).push(r);
 return '';
}
/** Before deleting a destination the single in-transit inventory becomes a retained consignment. */
export function retainPortCargo(w:World,b:Base){const c=b.plant?.cargo;if(!c)return false;const r=w.portRuns?.find(r=>r.id===c.booking&&r.state==='shipping');if(!r)return false;
 r.cargo=c;delete b.plant!.cargo;r.state='held';r.to=site(b);r.why='目的站撤離；原貨權完整保留，等待改送或返航';return true;
}
export function redirectPort(w:World,id:string,dest:Base,t:number,wallet?:Wallet|null){
 const r=w.portRuns?.find(r=>r.id===id&&r.state==='held'),c=r?.cargo;if(!r||!c||!w.bases.includes(dest)||portBusy(dest,t))return '貨單不存在、泊位已占用或還未可改送';
 const p=dest.plant??=newPlant();if(total(p.kg)+total(c.kg)>warehouseLimit(dest)+1e-6)return '備站空間不足，仍保留實物';
 if(c.goods&&goodsRoom(dest,c.goods.kind)<c.goods.n)return '備站專用收貨端容量不足，原貨權仍保留';
 const local=r.to.body===dest.body&&r.to.air===dest.air,home=same(r.from,dest);
 if(!local&&!home)return '跨星球改送需合法同路備站或回原站';
 const fee=Math.max(2,Math.ceil(total(c.kg)/300+(c.goods?.n??0)/200+(!local?10:3))),depart=Math.max(t,c.due),days=local?1:Math.max(1,Math.ceil((r.returnAt-c.depart)/DAY));
 if(money(wallet)<fee)return '改送／返航運費不足；貨權保留';
 if(wallet)cash(wallet,'滯留貨單改送／返航',-fee);r.extraFees+=fee;const from=r.to.name;r.to=site(dest);r.why=undefined;
 p.cargo={...c,depart,due:depart+days*DAY,legs:[...(c.legs??[]),{kind:home?'付費返航':'付費改送',from,to:dest.name,depart,due:depart+days*DAY,fuel:0,cap:Math.ceil(total(c.kg)+(c.goods?.n??0)*2)}]};
 r.returnAt=Math.max(r.returnAt,p.cargo.due+(r.carrier?days*DAY:0));delete r.cargo;r.state='shipping';return '';
}
export function advancePortOps(w:World,ships:Vessel[],t:number,wallet?:Wallet|null){
 let changed=false;for(const r of w.portRuns??[]){
  if(r.state==='held'){const b=r.backup&&live(w,r.backup);if(b&&t>=(r.cargo?.due??Infinity)&&!redirectPort(w,r.id,b,t,wallet))changed=true;continue;}
  if(r.state==='shipping'){
   const dest=w.bases.find(b=>b.plant?.cargo?.booking===r.id);if(dest){r.to=site(dest);continue;}
   // If a station vanished without retaining escrow, never fabricate delivered inventory.
   if(!live(w,r.to)){r.state='held';r.why='目的站缺少貨單交接紀錄；需查帳';changed=true;continue;}
   r.state='returning';r.returnAt=Math.max(t,r.returnAt);changed=true;
  }
  if(r.state==='returning'&&t>=r.returnAt){for(const v of ships)if(r.carrier)v.feats.delete(r.carrier);r.state='done';changed=true;}
 }
 return changed;
}


/** Only the original source may receive a pre-departure refund, once. */
export function cancelPortFreight(w:World,dest:Base,ships:Vessel[],t:number,wallet?:Wallet|null){
 const c=dest.plant?.cargo;if(!c)return '沒有待出發的貨物';
 const r=w.portRuns?.find(x=>x.id===c.booking&&x.state==='shipping'),origin=w.bases.find(b=>b.id===c.origin&&b.body===c.originBody);
 if(!origin)return '原站已撤離，不可撤單，請改送';
 if(r?.extraFees)return '改送後不能用原始貨單撤單';
 const members=ships.filter(v=>memberOf(origin,v)),donors=r?.carrier?members.filter(v=>v.feats.has(r.carrier!)):members.filter(v=>!portCarrierBusy(v));
 const error=cancelFreight(dest,w.bases,donors,t);if(error)return error;
 if(r){if(r.fee&&wallet)cash(wallet,'未出發委外撤單退款',r.fee);r.state='done';r.why='未出發，已一次退回原站貨物與航耗';for(const v of members)if(r.carrier)v.feats.delete(r.carrier);}
 return '';
}


/** Existing manual redirect shares the retained-cargo ledger, and rollback is exact if a new berth or fare cannot be paid. */
export function divertPortFreight(w:World,src:Base,dest:Base,t:number,wallet?:Wallet|null){
 const c=src.plant?.cargo;if(!c)return '目前沒有在途貨單';
 const r=w.portRuns?.find(r=>r.id===c.booking&&r.state==='shipping');
 if(!r)return divert(src,dest,t)?'':'備站不可收貨';
 if(src===dest)return '請選擇另一站';const before={...r};if(!retainPortCargo(w,src))return '找不到原貨權';
 const error=redirectPort(w,r.id,dest,t,wallet);if(error){Object.assign(r,before);delete r.cargo;src.plant!.cargo=c;}return error;
}

