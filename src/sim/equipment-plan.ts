/** In-game field engineering. Physical inventory, game-clock recovery and per-vessel fuel earmarks. */
import type {Vessel} from './vessel.ts';
import type {World} from './world.ts';
import {DAY} from './bodies.ts';
import {availableFuel,capacity,pump,owned} from './town.ts';
import {pack,unpack} from './fleet.ts';
import {LINK,reachTo,gap,rates,members,memberOf,fuelIn,fuelRoom,pour,type Base} from './outpost.ts';
import {packs,holds,storePack,canOffloadHeavy,type PackageId,type FieldItem} from './payload.ts';

const pos=(n:number)=>Number.isFinite(n)?Math.max(0,n):0;
type Direction=[number,number,number];
type LoadList=Partial<Record<PackageId,number>>;
export interface FieldOrder {id:number;site:string;body:string;target:Direction|null;name:string;legs:number;delivered:LoadList}
type Recovery={tag:string;state:'queued'|'out'|'back'|'waiting';point:Direction;distance:number;issued:number;due:number;cargo:FieldItem[];project?:number;};
declare module './world.ts' {interface World{fieldOrders?:FieldOrder[];fieldSerial?:number}}
declare module './outpost.ts' {interface Base{pickup?:Recovery;pickupSerial?:number;pickupNote?:string}}
type FuelFloor={home:number;next:number};
declare module './vessel.ts' {interface Vessel{fieldFuelPlans?:Record<number,FuelFloor>}}
const fuelTag='field:fuel:';
/** Named quantity rather than a filled fraction: staging/refuelling never silently releases the floor. */
function legacyPolicy(v:Vessel){let home=0,next=0,custom=false;for(const s of v.feats)if(s.startsWith(fuelTag)){
 const a=s.slice(fuelTag.length).split(':').map(Number);if(a.length===2&&a.every(n=>Number.isFinite(n)&&n>=0)){home=Math.max(home,a[0]);next=Math.max(next,a[1]);custom=true;}}
 return {home,next,custom};}
/** Map onto the physical command module, not the design name: docking renumbers parts.
 * A saved joined ship counts all actual cores; detaching a section counts only its own cores. */
export function partFuelPolicy(v:Vessel,k:number):FuelFloor|undefined{
 if(v.fieldFuelPlans!==undefined){const r=v.fieldFuelPlans[k];return r&&[r.home,r.next].every(n=>Number.isFinite(n)&&n>=0)?r:undefined;}
 if(v.cmd?.k!==k)return undefined;const old=legacyPolicy(v);return old.custom?{home:old.home,next:old.next}:undefined;
}
export function fuelPolicy(v:Vessel){if(v.fieldFuelPlans===undefined)return legacyPolicy(v);let home=0,next=0,custom=false;
 for(const i of v.aero.insts){const r=partFuelPolicy(v,i.k);if(r){home+=r.home;next+=r.next;custom=true;}}return {home,next,custom};}
export function setFuelPolicy(v:Vessel,home:number,next:number){if(![home,next].every(n=>Number.isFinite(n)&&n>=0&&n<=1e9)||home+next>1e9)return false;
 if(!v.cmd)return false;const prior=v.fieldFuelPlans??{},plans={...prior};for(const i of v.aero.insts)delete plans[i.k];
 // Setting a combined vessel assigns the new absolute floor to its active command core.
 // Merely joining two vessels, in contrast, preserves both independent floors.
 plans[v.cmd.k]={home:Math.ceil(home),next:Math.ceil(next)};v.fieldFuelPlans=plans;
 for(const s of v.feats)if(s.startsWith(fuelTag))v.feats.delete(s);return true;}
export function protectedFuel(v:Vessel){const p=fuelPolicy(v);return p.home+p.next;}
export function exportableFuel(v:Vessel){return [...v.feats].some(f=>f.startsWith('freight:carrier:'))?0:Math.max(0,fuelIn(v)-protectedFuel(v));}
export function fuelQuote(b:Base,M:Vessel[],v:Vessel){const cap=fuelIn(v)+fuelRoom(v),p=fuelPolicy(v),home=p.home,pending=home+p.next;
 const source=b.town?Math.max(0,Math.min(5000-(b.town.pumped??0),availableFuel(b.town))):0;
 const others=[...new Set(M)].filter(u=>u!==v&&memberOf(b,u));let donors=0;for(const u of others)donors+=exportableFuel(u);
 return {cap,fuel:fuelIn(v),home,next:p.next,spare:exportableFuel(v),gap:Math.max(0,pending-fuelIn(v)),oversize:Math.max(0,pending-cap),source,donors};}
/** Liquid tanks only: never changes solid cartridges, monopropellant, batteries, or an empty unbuilt tank.
 * localOnly uses connected settlement production/storage and cannot drain other craft. */
export function fillFromStation(b:Base,M:Vessel[],v:Vessel,kg:number,localOnly=false){
 if(!Number.isFinite(kg)||kg<=0||v.phase==='dead'||v.body.id!==b.body||(!b.air&&(v.phase!=='landed'||reachTo(b,v)>LINK))||(b.air&&!memberOf(b,v)))return 0;
 const want=Math.min(kg,fuelRoom(v));if(want<=0)return 0;
 let n=b.town?pump(b.town,want):0;if(!localOnly)for(const u of new Set(M))if(u!==v&&memberOf(b,u)&&n<want){const spare=exportableFuel(u);if(spare)n+=pour(u,-Math.min(want-n,spare));}
 if(n>0){pour(v,n);b.gave+=n;}return n;
}
export function openOrder(w:World,v:Vessel,b:Base|null,body:string){
 const site=b?.id??'',orders=w.fieldOrders??=[],active=orders.find(o=>o.body===body&&o.site===site);
 if(!active&&(!body||body.length>100||b&&b.body!==body))throw Error('工程目的地無效');
 const order=active??{id:Math.max(w.fieldSerial??0,...orders.map(o=>o.id),0)+1,site,body,target:b?[...b.dir] as Direction:null,name:'燃料站工程',legs:0,delivered:{}};
 if(!active){orders.push(order);w.fieldOrders=orders;w.fieldSerial=order.id;}for(const f of v.feats)if(f.startsWith('field:order:'))v.feats.delete(f);v.feats.add('field:order:'+order.id);return order;
}
export function assignedOrder(w:World,v:Vessel){return (w.fieldOrders??[]).find(o=>v.feats.has('field:order:'+o.id));}
export function accountDelivery(o:FieldOrder|undefined,b:Base,items:FieldItem[]){
 if(!o||!items.length||o.body!==b.body||o.site&&o.site!==b.id)return;o.site=b.id;o.target=[...b.dir];o.legs++;
 for(const i of items)if(Object.hasOwn(packs,i.code)){const k=i.code as PackageId;o.delivered[k]=(o.delivered[k]??0)+1;}
}
/** Count parts distinct from kits previously delivered. Registry is history; only inventory still on site counts. */
export function packingPlan(v:Vessel,b:Base|null,M:Vessel[]){
 const q=holds(v),aboard=q.flatMap(h=>h.load),fleet=b?[...new Set(M)].filter(u=>u!==v&&memberOf(b,u)):[];
 const count=(k:PackageId,inst:(v:Vessel)=>boolean,needed=1)=>{
  const onboard=aboard.filter(e=>e.code===k).length+Number(inst(v)),shared=fleet.filter(inst).length;
  const idx=packs[k].k,local=!b?0:idx>0?(b.town?.lots.filter(l=>l.k===idx&&!l.left).length??0)+(b.town?.prefabs?.[idx]??0):k==='network'&&b.town?Math.floor(Math.min(...(['pipes','cables','fuelLines'] as const).map(kind=>owned(b.town!,kind)))/8):(b.fieldTools?.[k]??0);
  return {key:k,name:packs[k].name,needed,onboard,shared,local,missing:Math.max(0,needed-onboard-shared-local)};
 };
 const any=(u:Vessel,p:(d:Vessel['aero']['insts'][0]['def'])=>boolean)=>u.aero.insts.some(i=>p(i.def));
 const rows=[count('sun',u=>any(u,d=>!!(d.gen||d.sun))),count('well',u=>any(u,d=>!!d.mine)),count('electrolyser',u=>any(u,d=>!!d.mine)),
 count('tank',u=>fuelIn(u)+fuelRoom(u)>0),count('pumpArm',()=>false),count('network',()=>false),count('rack',()=>false),count('sling',u=>any(u,d=>!!(d.rope||d.arm)))];
 const ramp=count('ramp',()=>false);if(rows.at(-1)!.missing&&!ramp.missing)rows[rows.length-1]=ramp;
 const kg=aboard.reduce((n,e)=>n+e.kg,0),m3=aboard.reduce((n,e)=>n+e.m3,0),tools=rows.some(r=>(r.key==='sling'||r.key==='ramp')&&!r.missing);
 const dx=v.com.x,dz=v.com.z,power=v.aero.insts.reduce((n,i)=>n+(i.def.gen??0)+(i.def.sun??0),0);
 const issues:string[]=[];if(!q.length)issues.push('無標準貨櫃，只能帶船體設備');if(!tools)issues.push('無卸載坡道、吊索或機械臂');if(q.some(h=>v.aero.covered.has(h.id)))issues.push('抵達後先開覆住該貨櫃的艙門／整流罩');
 const podReports=q.map(h=>{const inst=v.aero.insts.find(i=>i.k===h.id)!;const door=2*Math.min(inst.r0,inst.r1);const width=Math.max(0,...h.load.map(e=>Math.cbrt(e.m3)));
 return {id:h.id,door,width,clear:width<=door,direction:inst.ax.y<-.3?'反向':inst.ax.y>.3?'側卸':'橫向',kg:h.kg,m3:h.m3};});
 if(podReports.some(h=>!h.clear))issues.push('貨物外廓大於艙門，請拆包');if(v.capE<=0&&power<=0)issues.push('落地未帶可用電源');if(fuelPolicy(v).custom&&fuelIn(v)<protectedFuel(v))issues.push('船上燃料未達指定返航與任務用量');
 return {rows,kg,m3,podReports,power,charge:v.charge,cg:Math.hypot(dx,dz),issues,ready:rows.every(r=>!r.missing)&&!issues.some(x=>x.startsWith('貨物外廓'))};
}
export function departureWarnings(b:Base,M:Vessel[],v:Vessel){if(!memberOf(b,v))return [];
 const fleet=[...new Set([...M,v])].filter(u=>memberOf(b,u)),rest=fleet.filter(u=>u!==v);
 return compareSupply(b,fleet,rest);
}
function compareSupply(b:Base,fleet:Vessel[],rest:Vessel[]){const r=rates(b,fleet),s=rates(b,rest),warnings:string[]=[];
 if(r.cap>s.cap)warnings.push('船載蓄電離站，容量 '+Math.round(r.cap)+' → '+Math.round(s.cap));
 if(r.fuelCap>s.fuelCap)warnings.push('船載油槽 '+Math.round(r.fuelCap)+' → '+Math.round(s.fuelCap)+' kg；船上燃料隨船帶走');
 if(!b.off.includes('lab')&&r.labs&&(s.labs===0||s.crew===0))warnings.push('研究停機：剩餘實驗艙 '+s.labs+'、組員 '+s.crew);
 if(!b.off.includes('mine')&&r.mine>0&&(s.mine<=0||s.gen+s.sun<=0&&s.cap<=0))warnings.push('船載採冰設備或供電離站，採冰將暫停');
 if(s.crew>0&&s.gen+s.sun<=0&&s.cap<=0)warnings.push('留站組員失去維生供電');if(r.crew>s.crew)warnings.push('在站船員 '+r.crew+' → '+s.crew);
 if(!rest.length)warnings.push('最後一艘接入船離站，船載工序停止；已卸下的建物、倉庫與工程所有權留在地面');
 return warnings;
}
/** Simulate the actual split on a serialized copy including the player's selected seats.
 * Orbital station ownership uses the exact same post-split selection as the live station. */
export function undockWarnings(b:Base,M:Vessel[],v:Vessel){if(!memberOf(b,v)||!v.joints.length)return [];
 const before=[...new Set([...M,v])].filter(u=>memberOf(b,u)),sim=unpack(structuredClone(pack(v.design.name,v.design,v)));if(!sim.undock())return [];
 const parts=[sim,...sim.forks],rest=before.filter(u=>u!==v);
 const kept=b.air?members(b,parts):[sim],lost=parts.filter(u=>!kept.includes(u));
 const warnings=compareSupply(b,before,[...rest,...kept]);
 return ['預演：'+(b.air?'實際對接分段後，原站名留在主站段':'若解聯後副船離開本站')+'；'+lost.reduce((n,u)=>n+u.crew,0)+' 名組員隨分出段。',...warnings];
}
const fixed=(v:Vessel)=>v.toFixed(v.r).normalize().toArray() as Direction;
const readyRover=(b:Base,ships:Vessel[])=>!!b.town?.lots.some(l=>l.k===14&&!l.left&&!l.hold)||ships.some(v=>memberOf(b,v)&&v.phase==='landed'&&v.aero.insts.some(i=>i.def.id==='rover')&&v.wheels>=2&&v.charge>0);
export function dispatchRecovery(b:Base,v:Vessel,ships:Vessel[],now:number,online:boolean,project?:number){
 if(!Number.isFinite(now)||b.pickup)return '已有接貨或待送指令';if(b.air||v.phase!=='landed'||v.body.id!==b.body||v.body.home)return '只接受同一外星地面的已著陸貨物';
 const distance=reachTo(b,v);if(!Number.isFinite(distance)||distance<=LINK||distance>1500)return '派車範圍為站外 300 至 1500 公尺';if(!readyRover(b,ships))return '先接入可行駛探測車，或建成機動工程庫';
 if(!holds(v).some(h=>h.load.length))return '船上沒有可接貨件';
 if(!v.aero.insts.some(i=>i.def.beat||i.def.rope||i.def.arm)&&!holds(v).some(h=>h.load.some(i=>['marker','sling','ramp'].includes(i.code)))&&!b.fieldTools?.marker)return '需要定位信標、吊索或拖救接點';
 const tag='field:pickup:'+b.id+':'+((b.pickupSerial??0)+1);b.pickupSerial=(b.pickupSerial??0)+1;v.feats.add(tag);
 b.pickup={tag,state:online?'out':'queued',point:fixed(v),distance,issued:now,due:online?now+distance/2:now+DAY,cargo:[],project};b.pickupNote=online?'車隊正前往定位點':'待訊號恢復才發車；一天後指令失效';return '';
}
export function cancelRecovery(b:Base,ships:Vessel[]){if(!b.pickup||b.pickup.cargo.length)return false;for(const v of ships)v.feats.delete(b.pickup.tag);
 delete b.pickup;b.pickupNote='已撤回未取貨指令；貨物仍在原船';return true;}
/** Game seconds, maximum 2 m/s over ground. One rover load at a time. No throughput from opening the panel. */
export function advanceRecovery(b:Base,ships:Vessel[],now:number,online:boolean,w?:World,townFactory?:()=>NonNullable<Base['town']>){
 const p=b.pickup;if(!p||!Number.isFinite(now)||now<p.issued)return false;
 const ship=ships.find(v=>v.feats.has(p.tag)&&v.phase==='landed'&&v.body.id===b.body&&gap(v.body,fixed(v),p.point)<5);
 if(p.state==='queued'){if(now>=p.due){cancelRecovery(b,ships);b.pickupNote='指令已過期，未搬動貨物';return true;}if(!online)return false;p.state='out';p.due=now+p.distance/2;b.pickupNote='連線恢復，已派車';return true;}
 if(now<p.due)return false;let changed=false;
 if(p.state==='out'){
  if(!ship||!readyRover(b,ships)){cancelRecovery(b,ships);b.pickupNote='未找到原船或接貨車不可用，未搬動貨物';return true;}
  if(holds(ship).filter(h=>h.load.length).every(h=>ship.aero.covered.has(h.id))){cancelRecovery(b,ships);b.pickupNote='外艙門未開，貨物留在原船';return true;}
  const rack=!!b.fieldTools?.rack||holds(ship).some(h=>!ship.aero.covered.has(h.id)&&h.load.some(i=>i.code==='rack')),heavy=canOffloadHeavy(ship,b),maxKg=rack?1400:700,maxVol=rack?2.2:1.25;let kg=0,vol=0;for(const h of holds(ship))if(!ship.aero.covered.has(h.id))ship.fieldLoads[h.id]=h.load.filter(i=>{
   if(!Object.hasOwn(packs,i.code)||i.kg!==packs[i.code as PackageId].kg||i.m3!==packs[i.code as PackageId].m3||i.kg>600&&!heavy||kg+i.kg>maxKg||vol+i.m3>maxVol+1e-8)return true;
   kg+=i.kg;vol+=i.m3;p.cargo.push(i);return false;});
  if(!p.cargo.length){cancelRecovery(b,ships);b.pickupNote='未裝得下或缺坡道／吊機；大型件需標準貨架，原貨仍在船上';return true;}
  ship.feats.delete(p.tag);ship.rebuild();p.state='back';p.due+=p.distance/2;b.pickupNote='已在現場取貨，正載回地面站';changed=true;
 }
 if((p.state==='back'||p.state==='waiting')&&now>=p.due){
  const delivered:FieldItem[]=[];p.cargo=p.cargo.filter(item=>{if(!storePack(item,b,townFactory))return true;delivered.push(item);return false;});
  accountDelivery(w?.fieldOrders?.find(x=>x.id===p.project),b,delivered);
  if(!p.cargo.length){delete b.pickup;b.pickupNote='車隊已返站，卸貨完成';return true;}
  const first=p.state!=='waiting';p.state='waiting';b.pickupNote='專用倉已滿，餘貨封存車內，騰空後再卸';return changed||first||delivered.length>0;
 }
 return changed;
}
export function groundPower(b:Base){return b.town?pos(capacity(b.town).gen):0;}

import {unloadPacks} from './payload.ts';
/** The original direct unload action can keep its interface; only its optional engineering ledger is extra. */
export function unloadForOrder(w:World,v:Vessel,b:Base,townFactory?:()=>NonNullable<Base['town']>){
 const original=holds(v).flatMap(h=>h.load),err=unloadPacks(v,b,townFactory),left=new Set(holds(v).flatMap(h=>h.load));
 if(!err)accountDelivery(assignedOrder(w,v),b,original.filter(i=>!left.has(i)));return err;
}
