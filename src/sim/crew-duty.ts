/** Crew never become residents implicitly. These read-only reports use the actual fleet, town and booking ledgers. */
import type {World} from './world.ts';
import type {Vessel} from './vessel.ts';
import type {Base} from './outpost.ts';
import {DAY} from './bodies.ts';
import {need} from './homing.ts';
import {lasts} from './station.ts';
import {ready,careUntil,aboardOf,JOBN} from './people.ts';
import {capacity,roles,queue,minor,inClass,roomReport,type Town,type Cat} from './town.ts';
import type {Find} from './science.ts';
export type FleetEntry={name:string;v:Vessel};
export type BackupTown=Town&{dutyBackups?:Record<number,number>};
const adult=(t:Town,a:Cat)=>a.role>=0&&!minor(t,a);
const active=(t:Town,a:Cat)=>adult(t,a)&&!inClass(t,a.id);
export function setBackup(t:BackupTown,role:number,id:number|null):boolean{
 if(!Number.isSafeInteger(role)||role<0||role>=roles.length)return false;
 if(id===null){if(t.dutyBackups)delete t.dutyBackups[role];return true;}
 if(!Number.isSafeInteger(id)||!t.cats.some(a=>a.id===id&&adult(t,a)&&!a.locked))return false;
 (t.dutyBackups??={})[role]=id;return true;
}
export function promisedRoles(t:Town){const req=new Set<number>();if(t.service&&t.service.phase!=='back')for(const r of t.service.roles)req.add(r);
 if(t.visitor||t.flight?.kind===4){req.add(8);if((t.replay??t.visits)===1)req.add(1);}return req;}
/** Explicit substitutes do not pre-empt a primary, a locked job, a class, or another contract's last operator. */
export function applyBackups(t:BackupTown):Set<number>{
 const protectedIds=new Set<number>();if(!t.roster||!t.dutyBackups)return protectedIds;
 const wanted=promisedRoles(t),pool=t.cats.filter(a=>active(t,a));
 for(const r of wanted){const id=t.dutyBackups[r],p=pool.find(a=>a.id===id);if(!p||p.locked||protectedIds.has(p.id))continue;
 const prim=pool.filter(a=>a.role===r);
 if(prim.length){if(prim.some(a=>a.id===p.id)&&prim.length===1)protectedIds.add(p.id);continue;}
 if(wanted.has(p.role)&&pool.filter(a=>a.role===p.role).length<2)continue;
 p.role=r;protectedIds.add(p.id);
 }return protectedIds;
}
export function marginalDuties(t:Town){
 const c=capacity(t),req=promisedRoles(t),l=t.cats.filter(a=>active(t,a)),n=(role:number)=>l.filter(a=>a.role===role).length,out:{role:number;gain:string}[]=[];
 for(let role=0;role<roles.length;role++){
 let gain='';if(req.has(role)&&!n(role))gain='補足已承諾的服務崗位（其餘設備與食宿仍須到位）';
 else if(role===0&&!n(0)&&c.farms.length)gain='運作中的農場灌溉用水降低 10%';
 else if(role===1&&(!t.study||t.topic)&&c.at(5).length-Number(!!t.lesson&&!c.at(18).length)>n(1))gain='供電、糧食與題材充足時，每日多 1 筆樣本（上限 5 筆）';
 else if(role===2&&queue(t).length>n(2)&&n(2)<(c.at(14).length?2:1))gain='一處有物料的施工工地每日可多推進 0.5 日';
 else if(role===3&&t.nursery!==undefined&&t.target&&!n(3)&&c.at(19).length)gain='家庭計畫條件符合時每 3 日多 1 日進度';
 else if(role===4&&c.at(17).length&&t.belts?.length&&!n(4))gain='冷藏倉輸送上限由每日 10 份增至 15 份';
 else if(role===5&&t.lesson&&c.at(18).length&&!n(5))gain='進行中的學院課程每 3 日多 1 課時';
 else if(role===6&&t.topic===5&&c.at(11).length&&!n(6))gain='允許進行中的岩芯研究採樣';
 else if(role===8&&t.visitor&&!n(8))gain='能舉辦導覽時每 3 日多 1 場';
 else if(role===9&&t.topic===4&&c.at(3).length&&!n(9))gain='允許進行中的冰樣研究採樣';
 if(gain)out.push({role,gain});}return out;
}
/** A distinct first-hand observation; stored/transmitted by the normal science flow, not credited by this report. */
export function crewFieldFind(v:Vessel):Find|null{
 if(v.body.home||v.phase!=='landed'||v.crew<2||v.seats<2||v.food<=0||!v.aero.insts.some(i=>i.def.sci))return null;
 return {key:'crewfield:'+v.body.id+':land',name:v.body.name+'雙人現地校驗',text:'兩位組員用隨船儀器在著陸點交叉量測、核對著陸前後的讀數，簽署同一份紀錄。'};
}
export function lastCrewNotice(v:Vessel,all:Vessel[]){
 const markers=[...v.feats].filter(k=>k.startsWith('base:'));if(!markers.length||!v.crew)return '';
 const left=all.filter(o=>o!==v&&o.phase!=='dead'&&markers.some(k=>o.feats.has(k)));if(left.some(o=>o.crew))return '';
 const core=left.some(o=>o.aero.insts.some(i=>i.def.command&&!i.def.crew));
 return '這班會帶走最後一名組員，連續駐留與有人研究將中斷。'+(core?'留下的無人核心能繼續遙控，不能代做有人研究。':'可先補上無人核心維持遙控，或等接班人再走。');
}
export function shipStay(v:Vessel,n:number,w:World,now:number){
 const green=v.aero.insts.some(i=>i.def.green),eat=n*(green?.5:1),med=w.people.some(p=>p.job==='med'&&v.aboard?.slice(0,v.crew).includes(p.id));
 const regular=eat?v.food/eat:0,emergency=lasts(v.food,eat,med),route=need(v),trip=Number.isFinite(route.t)?Math.ceil(route.t/DAY):null;
 const deadline=trip===null?null:Math.floor(now/DAY+regular-trip);
 return {regular,emergency,med,trip,deadline,food:v.food,seats:v.seats,dv:route.dv,margin:v.deltaV-route.dv,kit:v.aero.insts.some(i=>i.def.sci),green};
}
export function stationDuty(w:World,b:Base,fleet:FleetEntry[],now:number,light:number[]){
 const ships=fleet.filter(o=>o.v.phase!=='dead'&&o.v.feats.has('base:'+b.id)),t=b.town,l=t?.cats??[];
 const residents=roles.map((_,role)=>l.filter(a=>a.role===role&&!minor(t!,a)).length),young=t?l.filter(a=>minor(t,a)).length:0,untrained=t?l.filter(a=>!minor(t,a)&&a.role<0).length:0;
 const service=t?.service,visitors=Number(!!t?.visitor)+(service?.phase==='stay'?service.n:0);
 const transit=(t?.transfers??[]).reduce((s,f)=>s+f.pax.length,0)+(service&&service.phase!=='stay'?service.n:0)+Number(!!t?.waiting?.passenger)+Number(!!t?.incoming?.passenger)+Number(!!t?.flight?.passenger||t?.flight?.kind===1||t?.flight?.kind===4);
 const relief=ready(w.people,fleet,now).map(p=>p.name+'（'+JOBN[p.job]+'）');
 return {ships,residents,young,untrained,visitors,transit,relief,vacancies:t?marginalDuties(t):[],room:t?roomReport(t,light):null};
}
export function crewStatus(w:World,fleet:FleetEntry[],now:number){return w.people.map(p=>{
 const ship=aboardOf(fleet,p.id);const status=p.gone?'失聯／殉職':p.retired?'退休':ship?'在船 · '+ship.name:p.out?'出勤中（未連到船位）':careUntil(p)>now?'休養至第 '+Math.ceil(careUntil(p)/DAY)+' 日':(p.train??0)>now?'訓練中':p.nation==='guest'?'訪客':'基地待命';
 return {p,status};});}
