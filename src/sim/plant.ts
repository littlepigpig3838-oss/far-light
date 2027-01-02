import {railStatus,pulse} from './port-rail.ts';
import {refineryGoods} from './raw-goods.ts';
import {refineryMass,isRefineryGood,refineryGoodsRoom,refineryGoodsStock,moveRefineryGoods} from './refinery.ts';
import {exportableFuel} from './equipment-plan.ts';
import {capacity as townCapacity,population,availableFuel,pump,tanksOnline} from './town.ts';
import { localHop,options,topOf } from './depart.ts';
import { Vector3 } from 'three';
import { BODY, DAY, eastOf } from './bodies.ts';
import type { Design } from './design.ts';
import { Vessel } from './vessel.ts';
import { flat, fuelIn, fuelRoom, pour, type Base } from './outpost.ts';

export type Stock=[number,number,number];
export interface Freight { target:Stock; reserve:Stock; first:number; limit:number }
export function shipment(stock:Stock,here:Stock,room:number,f?:Freight):Stock{
 if(!f){const mass=total(stock);return mass?stock.map(n=>n*Math.min(1,Math.max(0,room)/mass)) as Stock:[0,0,0]}
 let left=Math.min(room,f.limit)
 const result:Stock=[0,0,0]
 for(let j=0;j<3;j++){
  const i=(j+f.first)%3
  result[i]=Math.max(0,Math.min(left,stock[i]-f.reserve[i],f.target[i]-here[i]))
  left-=result[i]
 }
 return result
}
type Segment={from:string,to:string,due:number,depart:number,fuel:number,cap:number,kind:string}
export const GOODS={...refineryGoods,food:'密封口糧（份，每份 2 kg）',ice:'封裝水冰（kg）',fuel:'成品推進油（kg）'} as const;
export type Goods={kind:keyof typeof GOODS;n:number};
type RouteQuote={goods?:Goods;kg:Stock,fuel:number,due:number,depart:number,legs:Segment[],racks:{base:Base,until:number}[]}
export interface Plant {
 goodsReceipts?:Record<string,{food:number;ice:number;fuel:number;at:number;foodAt?:number}>;
 receivedFrom?:Record<string,{n:number;kg:number;at:number}>;
 rack?:{until:number,kg:number,dest:string,booking?:string};
 departure?:{booking:string;until:number};
 auto?:{partial?:boolean;backup?:{id:string;body:string};freight?:Freight;to:string;body:string;min:number;keep:number;every:number;next:number;why:string};fac?:number[]; mode:number; kg:Stock; made:number;
 job?:{d:Design; left:number; total:number;receipt?:{id:string;kg:Stock;fuel:number}};
 yardLedger?:{paid:string[];disputed:NonNullable<Plant['job']>[]};
 refund?:{kg:Stock,fuel:number};cargo?:{receiptSite?:string;goods?:Goods;origin?:string;originBody?:string;booking?:string;paidFuel?:number;legs?:Segment[],from:string; kg:Stock; due:number; depart:number};
}
export const newPlant=():Plant=>({mode:0,kg:[0,0,0],made:0});
export const bins=['金屬','合金','電子'];
export const cap=60000;
export const warehouseLimit=(b:Base)=>Math.max(0,cap-(b.town?refineryMass(b.town):0));
export const upgrades=[
 {name:'真空精煉爐',kg:[1200,240,120],desc:'金屬、合金和電子產量提高 35%。'},
 {name:'氣體分離塔',kg:[800,500,200],desc:'有大氣的地面可收集原料製造燃料，使用採冰模式。'},
 {name:'同位素供電站',kg:[1800,1200,600],desc:'從稀有礦提取同位素。需接有同位素電池的載具，持續發電 +1。'},
 {name:'生態循環艙',kg:[450,150,500],desc:'溫室回收有機物，每份補給耗冰降至 70 kg。'},
 {name:'貨運吊機',kg:[3000,1800,700],desc:'裝卸時節省 20 kg 固定航耗。舊船塢沿用。'},
 {name:'貨運加速軌',kg:[3500,2000,1200],desc:'低重力地面用電磁軌道運貨，運往軌道的燃料少 40%。'}
];
export const installed=(b:Base,i:number)=>!!b.plant?.fac?.includes(i)||!!b.town&&(i===4||i===1||i===5)&&b.town.lots.some(l=>l.k===(i===4?21:i===1?23:22)&&!l.left)&&!!townCapacity(b.town).at(i===4?21:i===1?23:22).length;
export function canExpand(b:Base,M:Vessel[],i:number){
 const p=b.plant, u=upgrades[i],B=BODY[b.body];
 if(!u||!M.length||!p)return '先接入載具並取得材料';
 if(installed(b,i))return '已建成';
 if(b.air&&[0,1,3,5].includes(i))return '只適用地面';
 if(i===1&&!B.atm)return '當地沒有大氣';
 if(i===2&&!M.some(v=>v.aero.insts.some(x=>x.def.gen)))return '需要同位素電池作為技術樣本';
 if(i===3&&!M.some(v=>v.aero.insts.some(x=>x.def.green)))return '先接入溫室';
 if(i===5&&B.g>3)return '重力太高';
 return p.kg.some((n,k)=>n<u.kg[k])?'材料不足':'';
}
export function expand(b:Base,M:Vessel[],i:number){
 if(canExpand(b,M,i))return false;
 const p=b.plant!;upgrades[i].kg.forEach((n,k)=>p.kg[k]-=n);(p.fac??=[]).push(i);return true;
}
export const total=(kg:Stock)=>kg[0]+kg[1]+kg[2];
/** 球面上的寬礦帶，同一存檔在重讀、縮放後都有相同的成分。 */
export function strata(body:string,d:number[],seed:number):Stock{
 const B=BODY[body], k=[...body].reduce((a,x)=>a*1.03+x.charCodeAt(0),seed%997);
 const band=(i:number)=>.4+.6*(.5+.5*Math.sin(d[0]*13+d[1]*(17+i)+d[2]*33+k*(1+i)));
 return [band(0)*(B.id==='rust'?1.6:1),band(1)*(B.g<2?1.5:1),band(2)*(B.atm?1.4:1)];
}
export function production(b:Base,seed:number,rig:number){
 const p=b.plant;
 if(!p||p.job||!p.mode||b.air||!rig||total(p.kg)+(p.cargo?total(p.cargo.kg):0)>=warehouseLimit(b)) return 0;
 const i=p.mode-1;
 return rig*(installed(b,0)?1.35:1)*strata(b.body,b.dir,seed)[i]*[.14,.055,.035][i];
}
export function processPlant(b:Base,h:number,rate:number){
 const p=b.plant;if(!p)return;
 if(p.job)return;
 if(rate>0 && p.mode)p.kg[p.mode-1]+=Math.min(rate*h,Math.max(0,warehouseLimit(b)-total(p.kg)-(p.cargo?total(p.cargo.kg):0)));
}
export function manifest(d:Design){
 const v=new Vessel(d);v.board([]);v.food=0;v.rebuild();
 const fuel=fuelIn(v), dry=Math.ceil(v.mass-fuel);
 const kg:Stock=[Math.ceil(dry*.75),Math.ceil(dry*.35),Math.ceil(dry*.15)];
 return {kg,fuel,seconds:Math.ceil(2+dry/600)*DAY,v};
}
/** 舊船塢未完工的訂單只沖回一次；已完工者仍可領船。 */
export function retireYard(b:Base,M:Vessel[]=[]){
 const p=b.plant
 if(!p)return
 if(p.job&&p.job.left>0){
  const j=p.job,rec=j.receipt,ledger=p.yardLedger??={paid:[],disputed:[]};
  if(!rec||typeof rec.id!=='string'||!rec.id||!Array.isArray(rec.kg)||rec.kg.length!==3||rec.kg.some(x=>!Number.isFinite(x)||x<0)||!Number.isFinite(rec.fuel)||rec.fuel<0){
   if(!ledger.disputed.some(q=>JSON.stringify(q)===JSON.stringify(j)))ledger.disputed.push(j);
   delete p.job;
  }else if(ledger.paid.includes(rec.id))delete p.job;
  // A valid receipt stays intact until the player authorizes the preview.
 }
 const r=p.refund
 if(!r)return
 let room=Math.max(0,warehouseLimit(b)-total(p.kg)-(p.cargo?total(p.cargo.kg):0))
 for(let i=0;i<3;i++){
  const n=Math.min(room,r.kg[i]);room-=n;r.kg[i]-=n;p.kg[i]+=n
 }
 for(const v of M)if(r.fuel>0)r.fuel=Math.max(0,r.fuel-pour(v,r.fuel))
 if(total(r.kg)===0&&r.fuel<1e-6)delete p.refund
}
export function confirmYard(b:Base){
 retireYard(b);const p=b.plant,j=p?.job,r=j?.receipt;
 if(!p||!j||!(j.left>0)||!r||p.yardLedger?.paid.includes(r.id))return false;
 const refund=p.refund??={kg:[0,0,0],fuel:0};r.kg.forEach((n,i)=>refund.kg[i]+=n);refund.fuel+=r.fuel;p.yardLedger!.paid.push(r.id);delete p.job;retireYard(b);return true;
}
/** 一班運送同天體的材料。先拆帳，再裝船。飛行中目的地不得拆除。 */
function segment(a:Base,b:Base,t:number,kg:Stock):Segment|null{
 const B=BODY[a.body],T=BODY[b.body]
 let due=t+(b.air?3:1)*DAY, depart=t;
 let factor=b.air?Math.max(.5,B.g/2):.15;
 if(B!==T){
  if(!a.air||!b.air)return null;
  const P=topOf(B), Q=topOf(T);
  if(P===Q){const f=localHop(B,T,t);if(!f)return null;due=f.due;depart=f.depart;factor=Math.expm1((f.dv+f.cap+100)/4400);}
  else {
   const flight=options(Q,t,P).sort((x,y)=>x.dv+x.cap-y.dv-y.cap)[0];
   if(!flight)return null;
   due=flight.t1;depart=flight.t0;
   factor=Math.expm1((flight.dv+flight.cap+600)/4400);
  }
 }else if(a.air)factor=.35;
 const magnetic=!a.air&&b.air&&(a.plant?.fac?.includes(5)||a.town?.lots.some(l=>l.k===22))&&!railStatus(a,b);if(magnetic)factor*=.6;
 const fuel=Math.ceil(total(kg)*factor+(installed(a,4)?30:50));
 if(!Number.isFinite(fuel)||due<=t)return null;
 if(depart<t||due<=depart)return null
 return {from:a.name,to:b.name,due,depart,fuel,cap:a.air?3000:1000,kind:B!==T?'跨星貨船':a.air?b.air?'軌道接駁':'下行貨船':b.air?magnetic?'電磁上行':'上行貨船':'地面貨運'}
}
export function cargoQuote(a:Base,b:Base,t:number,f?:Freight,bases:Base[]=[]):RouteQuote|null{
 const p=a.plant,dest=b.plant??newPlant()
 if(a===b||!p||dest.cargo)return null
 const kg=shipment(p.kg,dest.kg,Math.min(a.air?3000:1000,warehouseLimit(b)-total(dest.kg)),f)
 return planCargoPath(a,b,t,kg,bases)
}
function planCargoPath(a:Base,b:Base,t:number,kg:Stock,bases:Base[]):RouteQuote|null{
 if(!(total(kg)>0))return null
 const path=[a],racks:RouteQuote['racks']=[]
 if(a.body!==b.body){
  for(const end of [a,b])if(!end.air){
   const port=bases.find(x=>x.air&&x.body===end.body&&(x.plant?.rack?.until??0)<=t)
   if(!port)return null
   path.push(port)
  }
 }
 path.push(b)
 const legs:Segment[]=[]
 let at=t,fuel=0
 for(let i=1;i<path.length;i++){
  const s=segment(path[i-1],path[i],at,kg)
  if(!s)return null
  legs.push(s);fuel+=s.fuel;at=s.due
  if(i>1)racks.push({base:path[i-1],until:s.depart})
 }
 return {kg,due:at,depart:legs[0].depart,fuel,legs,racks}
}
const massOf=(g:Goods)=>g.n*(g.kind==='food'?2:1);
function goodsStock(b:Base,k:Goods['kind']){if(isRefineryGood(k))return Math.max(0,Math.floor(refineryGoodsStock(b,k)));const t=b.town;if(!t)return 0;return k==='food'?Math.max(0,Math.floor(t.food-3*population(t))):k==='ice'?Math.floor(t.water):Math.min(availableFuel(t),Math.max(0,5000-(t.pumped??0)));}
export function goodsRoom(b:Base,k:Goods['kind']){if(isRefineryGood(k))return Math.max(0,Math.floor(refineryGoodsRoom(b,k)));const t=b.town;if(!t)return 0;
 return k==='food'?Math.floor(Math.max(0,townCapacity(t).store-t.food-(t.flight?.kind===2||t.incoming?.kind===2?20:0))):k==='ice'?Math.floor(Math.max(0,townCapacity(t).waterCap-t.water)):Math.floor(tanksOnline(t).reduce((a,l)=>a+Math.max(0,5000-(l.fuel??0)),0));}
function unloadGoods(b:Base,g:Goods){if(isRefineryGood(g.kind))return moveRefineryGoods(b,g.kind,g.n);
 const t=b.town;if(!t)return 0;const n=Math.min(g.n,goodsRoom(b,g.kind));if(g.kind==='food')t.food+=n;else if(g.kind==='ice')t.water+=n;else{let left=n;for(const l of tanksOnline(t)){const a=Math.min(left,5000-(l.fuel??0));l.fuel=(l.fuel??0)+a;left-=a;}}
 return n;
}
export function goodsQuote(a:Base,b:Base,t:number,kind:string,n:number,bases:Base[]=[]):RouteQuote|null{
 if(a===b||!a.plant||b.plant?.cargo||!a.town||!b.town||!Object.hasOwn(GOODS,kind)||!Number.isSafeInteger(n)||n<=0)return null;
 const g:Goods={kind:kind as Goods['kind'],n};if(n>goodsStock(a,g.kind)||n>goodsRoom(b,g.kind)||massOf(g)>(a.air?3000:1000))return null;
 const q=planCargoPath(a,b,t,[massOf(g),0,0],bases);return q?{...q,goods:g,kg:[0,0,0]}:null;
}
export function transfer(a:Base,b:Base,M:Vessel[],t:number,quote=cargoQuote(a,b,t)){
 if(!quote)return '需要有庫存的起站、空倉位及可用的航線';
 const {kg,fuel,due,depart}=quote,p=a.plant!,dest=b.plant??=newPlant();
 if(!p||a===b||dest.cargo||!Number.isFinite(fuel)||fuel<0||!Number.isFinite(depart)||!Number.isFinite(due)||depart<t||due<=depart||kg.length!==3||(!quote.goods&&total(kg)<=0)||kg.some((n,i)=>!Number.isFinite(n)||n<0||n>p.kg[i]+1e-6)||total(dest.kg)+total(kg)>warehouseLimit(b)+1e-6)return '庫存或收貨位已變動，請重新試算';
 const goods=quote.goods;if(goods&&(!Object.hasOwn(GOODS,goods.kind)||total(kg)!==0||!Number.isSafeInteger(goods.n)||goods.n<=0||goods.n>goodsStock(a,goods.kind)||goods.n>goodsRoom(b,goods.kind)||quote.legs.some(l=>massOf(goods)>l.cap)))return '來源、專用倉或輸送量已變動，請重新試算';
 if((p.departure?.until??0)>t)return '來源泊位已有裝載或排隊中的班次';
 if(quote.racks.some(r=>(r.base.plant?.rack?.until??0)>t))return '中轉泊位已被使用'
 if(M.reduce((a,u)=>a+exportableFuel(u),0)<fuel)return '運輸需要 '+fuel+' kg 燃料';
 if(quote.legs[0]?.kind==='電磁上行'&&(railStatus(a,quote.racks[0]?.base??b)||!pulse(a)))return '預留脈衝已使用，請重新取得常規貨船報價';
 let left=fuel;for(const u of M)if(left>0)left-=pour(u,-Math.min(left,exportableFuel(u)));
 const booking=JSON.stringify([a.body,a.id,b.body,b.id,t,due]);
 p.departure={booking,until:Math.min(due,depart+DAY)};
 if(goods){const town=a.town!;if(isRefineryGood(goods.kind))moveRefineryGoods(a,goods.kind,-goods.n);else if(goods.kind==='food')town.food-=goods.n;else if(goods.kind==='ice')town.water-=goods.n;else pump(town,goods.n);}
 kg.forEach((n,i)=>p.kg[i]=Math.max(0,p.kg[i]-n));dest.cargo={...(goods?{goods:{...goods}}:{}),origin:a.id,originBody:a.body,booking,paidFuel:fuel,from:a.name,kg:[...kg],due,depart,legs:quote.legs};
 for(const r of quote.racks)(r.base.plant??=newPlant()).rack={booking,until:r.until,kg:goods?massOf(goods):total(kg),dest:b.name}
 return '';
}
/** 每日由世界結算，跨行星報價失敗後等一個月再找窗口。 */
export function dispatch(b:Base,bases:Base[],M:Vessel[],t:number,book:(a:Base,b:Base,m:Vessel[],at:number,q:RouteQuote)=>string=transfer){
 const p=b.plant, a=p?.auto;if(!p||!a||t<a.next)return;
 const dest=bases.find(d=>d.id===a.to && d.body===a.body)??bases.find(d=>a.backup&&d.id===a.backup.id&&d.body===a.backup.body);
 if((p.departure?.until??0)>t){a.why='來源泊位仍在裝貨或等待已預約的出發';return;}
 if(!dest){a.why='目的地已撤站';return;}
 if(dest.plant?.cargo){a.why='對方有貨在途';return;}
 if(total(p.kg)<a.min){a.why='尚未達起運量';return;}
 const stock=M.reduce((n,v)=>n+exportableFuel(v),0);
 if(stock<a.keep+(installed(b,4)?30:50)){a.why='保留返航燃料';return;}
 const q=cargoQuote(b,dest,t,a.freight,bases);
 if(a.freight){
  if(!q){a.why='目標已滿、缺料或等待軌道泊位';a.next=t+DAY;return}

 }
 if(q&&a.partial!==true){const full=Math.min(b.air?3000:1000,a.freight?.limit??Infinity);
 const floor=a.partial===false?full:a.freight?Math.min(a.min,full):0;
 if(total(q.kg)+1e-8<floor){a.why='尾單不足 '+floor+' kg；可開啟分批運送';a.next=t+DAY;return;}}
 if(!q||stock-q.fuel<a.keep){
   a.why=q?'保留返航燃料':'對方滿倉或沒有窗口';
   a.next=t+(b.body===dest.body?1:30)*DAY;return;
 }
 const why=book(b,dest,M,t,q);
 a.why=why||'貨物已裝船';a.next=t+a.every*DAY;
}
export function cancelFreight(dest:Base,bases:Base[],M:Vessel[],t:number){
 const c=dest.plant?.cargo;
 if(!c||!c.booking||t>=c.depart)return '首段已出發或沒有原始貨單，不能撤單';
 const src=bases.find(b=>b.id===c.origin&&b.body===c.originBody),p=src?.plant;
 if(!p)return '原站已撤銷，請改送';
 if(total(p.kg)+total(c.kg)+(p.cargo?total(p.cargo.kg):0)>warehouseLimit(src!))return '原站倉位不足，先騰出空間';
 if(c.goods&&goodsRoom(src!,c.goods.kind)<c.goods.n)return '原站專用倉不足，請先騰出空間';
 const fuel=c.paidFuel;if(fuel===undefined||!Number.isFinite(fuel)||fuel<0)return '缺少原始航耗收據';
 if(M.reduce((n,v)=>n+fuelRoom(v),0)+1e-8<fuel)return '原站油槽不足，不能退回已付航耗';
 let left=fuel;for(const v of M)if(left>0)left-=pour(v,left);
 c.kg.forEach((n,i)=>p.kg[i]+=n);if(c.goods)unloadGoods(src!,c.goods);
 for(const b of bases)if(b.plant?.rack?.booking===c.booking)delete b.plant.rack;
 if(p.departure?.booking===c.booking)delete p.departure;delete dest.plant!.cargo;return '';
}
export function divert(src:Base,to:Base,t:number){
 const cargo=src.plant?.cargo;
 if(src===to||!src.plant||!cargo||src.body!==to.body||src.air!==to.air||to.plant?.cargo)return false;
 const p=to.plant??=newPlant();if(cargo.goods&&goodsRoom(to,cargo.goods.kind)<cargo.goods.n||total(p.kg)+total(cargo.kg)>warehouseLimit(to))return false;
 const legs=cargo.legs?.slice(),from=Math.max(t,cargo.due)
 if(legs?.length)legs.push({from:src.name,to:to.name,kind:'改送',depart:from,due:from+DAY,cap:3000,fuel:0})
 p.cargo={...cargo,legs,due:from+DAY};delete src.plant.cargo;return true;
}
export function receive(b:Base,t:number){
 const p=b.plant;if(!p?.cargo||p.cargo.due>t)return;
 const c=p.cargo,amount=total(c.kg);
 if(c.goods){const got=unloadGoods(b,c.goods);c.goods.n-=got;
 if(got>0&&c.origin&&c.originBody&&!isRefineryGood(c.goods.kind)){const key=JSON.stringify([c.originBody,c.origin]),book=p.goodsReceipts??={},row=book[key]??={food:0,ice:0,fuel:0,at:0};row[c.goods.kind]+=got;row.at=t;if(c.goods.kind==='food')row.foodAt=t;}if(c.goods.n>0)return;}
 let free=Math.max(0,warehouseLimit(b)-total(p.kg)),got=0;for(let i=0;i<3;i++){const n=Math.min(free,c.kg[i]);p.kg[i]+=n;c.kg[i]-=n;free-=n;got+=n;}
 if(c.origin&&c.originBody&&got>0){const key=JSON.stringify([c.originBody,c.origin]),log=p.receivedFrom??={},prev=log[key];log[key]={n:(prev?.n??0)+Number(c.receiptSite!==b.id),kg:(prev?.kg??0)+got,at:t};c.receiptSite=b.id;}
 if(got+1e-6<amount)return;
 delete p.cargo;
}
export function rollOut(b:Base,M:Vessel[],all:Vessel[],t:number) {
 const p=b.plant;if(!p?.job||p.job.left>0||!M.length)return;
 const {v}=manifest(p.job.d), B=v.body=BODY[b.body];v.t=t;v.throttle=0;v.feats.add('localBuild');
 const pilot=!v.aero.insts.some(i=>i.def.command&&!i.def.crew)?M.find(u=>u.aboard?.length):undefined;
 if(!pilot&&!v.aero.insts.some(i=>i.def.command&&!i.def.crew))return;
 if(pilot)v.board([pilot.aboard![0]]);
 if(b.air){
   const station=M[0];if(!station.inOrbit)return;
   const axis=station.r.clone().cross(station.v).normalize();
   v.phase='fly';v.r.copy(station.r);v.v.copy(station.v);
   const angle=(250+v.agg.size)/station.r.length();
   v.r.applyAxisAngle(axis,angle);v.v.applyAxisAngle(axis,angle);
   if(all.some(x=>x.body===B&&x.r.distanceTo(v.r)<v.agg.size+25))return;
   v.orbited=true;
 }else{
   const hub=new Vector3(...b.dir), east=eastOf(hub), north=hub.clone().cross(east);
   let placed=false;
   for(let i=0;i<32;i++){
    const angle=i*Math.PI/16, r=(140+v.agg.size)/B.radius;
    const u=hub.clone().addScaledVector(east,r*Math.cos(angle)).addScaledVector(north,r*Math.sin(angle)).normalize();
    if((B.sea&&B.height(u)<=0)||B.height(u)<(B.lava??-Infinity)||flat(B,u)>.15)continue;
    if(all.some(x=>x.body===B && x.toFixed(x.r).normalize().distanceTo(u)*B.radius<45+v.agg.size+x.agg.size))continue;
    v.feats.add('localGround');v.restDir.copy(u);v.restQ.setFromUnitVectors(new Vector3(0,1,0),u);
    v.phase='landed';v.restR=B.radius+B.height(u)+v.com.y-v.agg.minY+.08;
    v.advance(.000001);placed=true;break;
   }
   if(!placed)return;
 }
 if(pilot)pilot.board(pilot.aboard!.slice(1));v.setSas('hold');p.made++;delete p.job;return v;
}
