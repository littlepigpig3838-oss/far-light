import {cash} from './treasury.ts';
import type {World} from './world.ts';import type {Base} from './outpost.ts';import type {Career} from './career.ts';import {fresh,type Job} from './people.ts';import {capacity,inClass,minor,population,roles,roomReport,type Cat} from './town.ts';
export interface PassengerTrip {kind:'in'|'home'|'cadet';id:string;due:number;fare:number;pax:Cat[]}
const stations=[4,5,1,19,0,18,5,0,8,9],jobs:Job[]=['sci','sci','eng','med','eng','sci','sci','pilot','med','pilot'];
export function shortlist(w:World,b:Base,role:number){
 const t=b.town;if(!t||b.air||!Number.isSafeInteger(role)||!roles[role]||t.blackout)return [];const c=capacity(t),equipment=c.at(stations[role]).length;
 if(!equipment)return [];const prestige=Math.min(3,Math.floor((b.log?.length??0)/3)),links=w.routes.filter(r=>r.to===b.id&&r.n>0).length,staff=t.cats.filter(a=>a.role===role).length;
 const n=Math.max(0,Math.min(30,2+2*equipment+prestige+links+Math.min(2,c.at(19).length)-staff));const out:{id:string;name:string;role:number}[]=[];
 for(let i=0;i<n;i++){const key='M'+role+'_'+i;if(('applicant:'+key) in w.done||('declined:'+b.id+':'+key) in w.done)continue;
 const names=['禾','照','岑','澄','岩','翎','葵','沐','泉','晴','樺','澤'],first=['星','遠','初','青','雲','小','朝','明'];out.push({id:key,name:first[(w.seed+i+role)%first.length]+names[(Math.floor(w.seed/17)+i*7+role)%names.length]+'·'+key,role});}return out;
}
export function decline(w:World,b:Base,role:number){const x=shortlist(w,b,role)[0];if(!x)return false;w.done['declined:'+b.id+':'+x.id]=1;return true;}
export function admit(w:World,b:Base,c:Career,role:number,count:number,round:boolean,day:number,light:number[]){
 const t=b.town;if(!t||!Number.isSafeInteger(day)||!Number.isSafeInteger(count)||count<1||count>20)return '每次 1 至 20 人';const pool=shortlist(w,b,role);
 if(pool.length<count)return '目前申請人不足';const free=roomReport(t,light).remaining;if(count>free)return '常駐容量不足，已扣除預約及在途';
 const fare=12+count*(round?16:8);if(c.spendable()<fare)return '返航和生活預留不可動用';const picked=pool.slice(0,count);const serial=w.done['passenger:N']=(w.done['passenger:N']??0)+1;
 const pax=picked.map(p=>({id:0,name:p.name,role,applicant:p.id,returnTicket:round}));for(const p of picked)w.done['applicant:'+p.id]=serial;cash(c,'移民與人員接駁',-fare);
 (t.transfers??=[]).push({id:'P'+serial,kind:'in',pax,fare,due:day+3});return '';
}
export function departure(w:World,b:Base,c:Career,id:number,kind:'home'|'cadet',day:number){
 const t=b.town,p=t?.cats.find(x=>x.id===id);if(!t||!p||minor(t,p)||inClass(t,id)||p.role<0)return '只能安排未在課堂的成年居民';
 if(t.service&&t.service.phase!=='back'&&t.service.roles.includes(p.role)&&t.cats.filter(a=>a.role===p.role&&!inClass(t,a.id)).length<=1)return '這是合約中最後一位必要職員，請先安排替補或結束服務';
 if((t.visitor||t.cats.some(a=>minor(t,a)))&&t.cats.filter(a=>!minor(t,a)&&a.role>=0).length<=1)return '需先安排照護替補';
 const fare=(p.returnTicket?0:20)+(kind==='cadet'?15:0);if(c.spendable()<fare)return '可用現金不足';const serial=w.done['passenger:N']=(w.done['passenger:N']??0)+1;cash(c,'移民與人員接駁',-fare);t.cats.splice(t.cats.indexOf(p),1);
 (t.transfers??=[]).push({id:'P'+serial,kind,pax:[p],fare,due:day+3});return '';
}
export function landPassengers(w:World,b:Base,day:number){const t=b.town;if(!t?.transfers?.length)return;
 for(const f of [...t.transfers]){if(day<f.due)continue;const k='passenger:arrived:'+f.id;if(!(k in w.done)){
 if(f.kind==='in'){const c=capacity(t),n=f.pax.length;if(t.blackout||c.beds<population(t)+n||t.food+c.grown<population(t)+n)continue;
 for(const p of f.pax){while(t.cats.some(x=>x.id===t.serial))t.serial++;t.cats.push({...p,id:t.serial++});}}
 else if(f.kind==='cadet')for(const p of f.pax){const id='local:'+f.id;if(w.people.some(x=>x.id===id))continue;const person=fresh(id,p.name,jobs[p.role]??'eng',w.people.length);person.worlds=[b.body];person.xp=['local'];w.people.push(person);}
 w.done[k]=day;}t.transfers.splice(t.transfers.indexOf(f),1);
 }if(!t.transfers.length)delete t.transfers;
}
