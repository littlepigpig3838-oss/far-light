/** Network dashboard: never opens a contract, touches a shipment, or advances the live clock. */
import type {World} from './world.ts';import {DAY} from './bodies.ts';import type {Base} from './outpost.ts';
import {rates,nightNeed} from './outpost.ts';import {capacity,catalog,queue,population,serviceHeld,availableFuel,step,hasDuty,type Town} from './town.ts';
import type {Vessel} from './vessel.ts';import {landPassengers} from './migration.ts';import {prepareService,settleService,terms,tourOffer} from './services.ts';import type {Career} from './career.ts';
type Fleet={name:string;v:Vessel}[];type Area='town'|'power'|'works'|'route'|'supply'|'base';
type Issue={label:string;area:Area;after:number;severe:boolean};
const food=(t:Town)=>t.food+(t.packed??0)+t.lots.filter(l=>l.k===17&&!l.left).reduce((a,l)=>a+(l.rations??0),0);
const tank=(t:Town)=>t.lots.filter(l=>l.k===16&&!l.left).reduce((a,l)=>a+(l.fuel??0),0);
const stock=(b:Base)=>[...(b.plant?.kg??[0,0,0])];
function directions(w:World,b:Base,t:Town,c:ReturnType<typeof capacity>,net:number){
 const out:{name:string;state:string}[]=[],want=(name:string,state:string)=>out.push({name,state});
 if(t.refinery?.machines.length||c.at(11).length)want('無人礦冶',t.refinery?.machines.some(m=>m.last>0)||c.at(11).length?'有設備；核對原礦、電力及尾料空間，不需先增加居民。':'已有機組，待接電／料源。');
 if(c.at(5).length||b.studies?.length)want('科學考察',(!t.study||t.topic)&&hasDuty(t,1)&&c.at(5).length?'現有研究員與觀測室可工作；首次成果才結算。':'查看未完成課題與必要研究員；同一資料不重複獲利。');
 const o=tourOffer(w,b);if(c.at(o.route.kit).length||t.service?.kind==='tour')want('特色旅遊',t.service?.kind==='tour'?'已簽 '+t.service.n+' 席，不再把他們列作新客。':!o.seats?'同類行程無剩餘需求。':!o.ready?'缺該行程的在職專業人員。':'有設備及專業；此行程市場剩 '+o.seats+' 位，仍須審核食宿與回程。');
 if(c.at(4).length||c.at(10).length)want('農業外銷',net>0?'本日可產生 '+net+' 份口糧盈餘；預約需求與出貨庫位須另外保留。':'現有收成先供本地，沒有本日可承諾的盈餘。');
 if(w.routes.some(r=>r.to===b.id&&r.n>0)||b.plant?.receivedFrom||t.service?.kind==='rescue')want('轉運與救援','可按已驗證路線調度；醫護、返航座位與未滿的救援需求仍要核對。');
 if(c.at(18).length||t.ending)want('自給與培訓',c.at(18).length?'使用現有學院、導師和學員；調出前檢查已承諾崗位。':'可先維持食宿，無需招募下一批住民。');
 return out;
}
export function stationBoard(w:World,b:Base,fleet:Fleet,now:number,light:number[]){
 const t=b.town,ships=fleet.filter(o=>o.v.phase!=='dead'&&o.v.feats.has('base:'+b.id)).map(o=>o.v),r=rates(b,ships);
 const receipts=(w.runs??[]).filter(f=>f.to===b.id&&(!f.body||f.body===b.body)&&(f.state==='way'||f.state==='wait')).map(f=>({name:f.name,eta:f.t1,food:Math.max(0,f.food-f.gotFood),fuel:Math.max(0,f.fuel-f.gotFuel),kg:[0,0,0],hold:f.state==='wait'}));
 if(b.plant?.cargo){const f=b.plant.cargo;receipts.push({name:f.from,eta:f.due,food:f.goods?.kind==='food'?f.goods.n:0,fuel:f.goods?.kind==='fuel'?f.goods.n:0,kg:[...f.kg],hold:false});}
 const issues:Issue[]=[];const warn=(area:Area,label:string,after:number,severe:boolean)=>{if(!issues.some(x=>x.area===area&&x.label===label))issues.push({area,label,after,severe});};
 if(!t){if(r.crew&&r.food<=0)warn('supply','組員口糧已耗盡',0,true);if(r.crew&&b.dark>0)warn('power','維生正在使用緊急照明',0,true);}
 const shipEats=r.crew*(ships.some(v=>v.aero.insts.some(i=>i.def.green))?.5:1);
 const orbit={eats:shipEats,days:shipEats?r.food/shipEats:null,crew:r.crew,seats:r.seats,food:r.food,cap:r.foodCap,fuel:r.fuel,charge:b.e*r.cap,power:r.gen,solar:r.sun,night:nightNeed(b,r),ships:ships.length};
 const head=t?queue(t)[0]:undefined;
 const works=head?{name:catalog[head.k][0],left:head.left,total:catalog[head.k][4],sent:head.sent??0,hold:false}:undefined;
 const issuesSorted=()=>issues.sort((a,b)=>+b.severe-+a.severe||a.after-b.after);
 if(!t)return {id:b.id,name:b.name,body:b.body,issues:issuesSorted(),receipts,orbit,works,town:null,directions:[]};
 const c=capacity(t),pop=population(t),netToday=c.grown-pop,held=serviceHeld(t),horizon=Math.min(light.length||1,7),day=Math.max(0,Math.floor(now/DAY));const choices=directions(w,b,t,c,netToday);
 const grouped=new Map<string,{status:string;symbol:string;names:string[];count:number}>();
 for(const l of t.lots){const state=l.left&&l.hold?['Ⅱ','暫停施工']:l.left?['⌛','施工中']:l.build?.pending?['◇','等待驗收']:c.unwired.includes(l)?['×','電纜斷線']:c.dry.includes(l)?['×','水管斷線']:c.off.includes(l)?['×','供電不足']:c.paused.includes(l)?['Ⅱ','排程待命']:['✓','已完工'];
  const row=grouped.get(state[1])??{status:state[1],symbol:state[0],names:[],count:0};row.count++;const name=catalog[l.k][0];if(!row.names.includes(name)&&row.names.length<5)row.names.push(name);grouped.set(state[1],row);}
 
 // Simulate a station's existing orders and already booked people on private ledgers.
 // Fleet freight is deliberately left separate: ETA is not a receipt. No speculative sales or automatic purchases.
 const twin=structuredClone(t),cash={funds:0} as Career,shadow={...w,done:{...w.done},people:[...w.people],refineryLedger:structuredClone(w.refineryLedger??{})},copy={...b,town:twin},kg=stock(b);
 const todayStock=stock(b),days:{food:number;water:number;fuel:number;materials:number[]}[]=[];
 let firstFood:number|null=null,firstPower:number|null=null,firstWork:number|null=null;
 const initialLeft=head?.left??0;
 for(let i=1;i<=horizon;i++){
  if(twin.sun!==undefined)twin.sun=light[i-1]??twin.sun;
  landPassengers(shadow,copy,day+i);prepareService(twin,day+i);const prevF=food(twin),prevW=twin.water,prevFuel=tank(twin),prevKg=kg.slice(),oldPop=population(twin);
  const before=capacity(twin),possible=twin.food+(twin.packed??0)+before.grown;
  step(twin,kg,b.plant?.cargo?.kg.reduce((s,x)=>s+x,0)??0,{ledger:shadow.refineryLedger,day:day+i,stationId:b.id});settleService(twin,cash,day+i,shadow);
  if(firstFood===null&&oldPop&&twin.blackout&&possible<oldPop)firstFood=i;
  if(firstPower===null&&oldPop&&twin.blackout&&before.off.some(l=>l.k===2))firstPower=i;
  if(head&&!firstWork){const item=twin.lots.find(l=>l.id===head.id);if(!item||item.left<initialLeft||(!item.build?.pending&&!item.left)||(item.sent??0)>(head.sent??0))firstWork=i;}
  days.push({food:food(twin)-prevF,water:twin.water-prevW,fuel:tank(twin)-prevFuel,materials:kg.map((x,j)=>x-prevKg[j])});
 }
 if(t.blackout&&pop)warn('town','目前使用應急避難艙',0,true);
 if(firstFood!==null)warn('supply','在已確認食宿下將斷糧',firstFood,true);
 if(firstPower!==null)warn('power','維生床位預計因供電不足而中斷',firstPower,true);
 if(head&&!firstWork&&horizon>=7)warn('works','預測連續七日工程無進展',7,true);
 if(c.unwired.length)warn('power',c.unwired.length+' 座未接電纜',0,false);
 if(c.dry.length)warn('town',c.dry.length+' 座未接水管',0,false);
 if(pop>c.beds)warn('town','現有通電床位不足',0,true);
 if(receipts.some(f=>f.hold))warn('route','航班已到站，等待卸貨',0,false);
 if(b.plant?.auto?.why)warn('route',b.plant.auto.why,0,false);
 const first=days[0];return {id:b.id,name:b.name,body:b.body,orbit,works,issues:issuesSorted(),receipts,directions:choices,town:{
  projectStates:[...grouped.values()],population:pop,held,food:food(t),loose:t.food,water:t.water,fuel:tank(t),accessible:availableFuel(t),materials:todayStock,source:c.current,load:c.gen-c.spare,storage:c.stored,
  crop:c.grown,net:netToday,days:firstFood===null?horizon:Math.max(0,firstFood-1),firstFood,firstPower,horizon,tomorrow:first,
  pending:t.lots.filter(l=>l.left>0||l.build?.pending).length,paused:t.lots.filter(l=>l.hold&&l.left).length,service:t.service?terms[t.service.kind].name+' '+t.service.n+' 位 · '+t.service.phase:'',visitors:Number(!!t.visitor)+(t.service?.phase==='stay'?t.service.n:0)
 }};
}
export const networkBoard=(w:World,f:Fleet,now:number,lights:(b:Base)=>number[])=>w.bases.map(b=>stationBoard(w,b,f,now,b.town?lights(b):[])).sort((a,b)=>Number(!!b.issues[0]?.severe)-Number(!!a.issues[0]?.severe)||(a.issues[0]?.after??Infinity)-(b.issues[0]?.after??Infinity)||a.name.localeCompare(b.name));
