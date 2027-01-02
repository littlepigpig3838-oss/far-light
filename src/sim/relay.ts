import {portBusy} from './port-ops.ts';
import {BODY,DAY} from './bodies.ts'
import {localHop,options,topOf} from './depart.ts'
import type {Base} from './outpost.ts'
import {hasDuty,availableFuel,inClass,log,order,population,pump} from './town.ts'
type Quote={days:number,fuel:number,fee:number}
export function relayQuote(a:Base,b:Base,time:number):Quote|null{
 if(a===b||a.air||b.air||!a.town||!b.town)return null
 const A=BODY[a.body],B=BODY[b.body]
 if(A===B)return {days:1,fuel:90,fee:6}
 const P=topOf(A),Q=topOf(B)
 if(P===Q){const f=localHop(A,B,time);if(!f)return null;const days=Math.max(1,Math.ceil((f.due-time)/DAY))+2;
 const fuel=Math.ceil(180+(f.dv+f.cap)*.25);return fuel>5000?null:{days,fuel,fee:20+Math.ceil(days/4)};}
 const f=options(Q,time,P).sort((u,v)=>u.dv+u.cap-v.dv-v.cap)[0]
 if(!f||!Number.isFinite(f.t1)||f.t1<=time)return null
 const days=Math.ceil((f.t1-time)/DAY)+2
 const fuel=Math.ceil(750+(f.dv+f.cap)*.25)
 if(!Number.isFinite(fuel)||fuel>5000)return null
 return {days,fuel,fee:45+Math.ceil(days/10)}
}
export const relayFee=(t:NonNullable<Base["town"]>,fee:number,freight=false)=>Math.floor(fee*(hasDuty(t,7)?.9:1)*(freight&&t.upgrades?.includes('massT')?.8:1))
export function dispatchRelay(a:Base,b:Base,q:Quote,id:number,w?:{funds:number}|null){
 const src=a.town,dst=b.town
 const now=Math.max(a.t??0,b.t??0);if(!src||!dst||src===dst||portBusy(a,now)||portBusy(b,now))return '請檢查兩站航班與接駁席位'
 const fee=relayFee(src,q.fee,!id)
 if(w&&w.funds<fee)return '運費不足'
 if(Math.min(availableFuel(src),5000-(src.pumped??0))<q.fuel)return '請補足燃料並確認當日泵量'
 const cat=src.cats.find(c=>c.id===id)
 if(id){
  if(!cat||cat.role<0||inClass(src,id))return '請先完成培訓或暫停課程'
  if((src.visitor||src.cats.some(c=>c.role<0))&&src.cats.filter(c=>c.role>=0).length<=1)return '請保留一名照護者'
 }else if(src.food<20+3*population(src))return '運出後需留三日口糧'
 const reason=order(dst,id?1:2)
 if(reason)return reason
 if(w)w.funds-=fee
 pump(src,q.fuel)
 src.outbound=q.days
 const f:NonNullable<Base['town']>['incoming']={kind:dst.flight!.kind,origin:a.name,left:q.days}
 dst.incoming=f
 delete dst.flight
 if(id&&cat){
  src.cats.splice(src.cats.indexOf(cat),1)
  f.passage={id:[a.body,a.id,src.age,cat.id,b.body,b.id].join('/'),from:a.body,to:b.body};
  f.passenger={...cat}
  if(cat.born!==undefined)f.passenger.born=dst.age-(src.age-cat.born)
 }else src.food-=20
 const cargo=id?cat!.name:'20 份口糧'
 log(src,cargo+' 前往 '+b.name+'，預計 '+q.days+' 日')
 log(dst,'已為來自 '+a.name+' 的 '+cargo+' 保留席位')
 return ''
}