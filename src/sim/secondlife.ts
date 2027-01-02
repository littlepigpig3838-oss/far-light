import {Vector3} from 'three';import {BODY,DAY} from './bodies.ts';import {dayOf,flat,memberOf,pour,sunAt,type Base} from './outpost.ts';import type {World} from './world.ts';import type {Career} from './career.ts';import type {Vessel} from './vessel.ts';import {admit,shortlist} from './migration.ts';import {capacity,availableFuel,population,pump} from './town.ts';
export const purposes={rescue:'救援補給點',observe:'區域觀測站',handover:'下一班人的接班站'} as const;type Kind=keyof typeof purposes;
export type Legacy={kind:Kind;start:number;complete?:number;fuel?:number;food?:number;days?:number;last?:number;light?:number;passenger?:string};
export function secondLife(w:World,b:Base,c:Career,key:string,day:number,sun:number[]){const t=b.town;if(!t||b.air||!Object.hasOwn(purposes,key))return '需原有地面聚落';
 if(b.legacy)return '舊站已選方案；可選其他站或保留現況';const kind=key as Kind;
 if(kind==='rescue'){if(t.food<20+population(t)*3||Math.min(availableFuel(t),5000-(t.pumped??0))<200)return '本站須留足三日口糧，再提供 20 份口糧與 200 kg 已接通的成品燃料';
 const mass=pump(t,200);if(mass<200)return '供油不足';t.food-=20;b.legacy={kind,start:day,complete:day,food:20,fuel:mass};}
 if(kind==='observe'){if(!capacity(t).at(5).length||t.blackout)return '需要已供電的地質觀測室';b.legacy={kind,start:day,days:0,light:0};}
 if(kind==='handover'){const role=[2,1,0,4,3,5,8].find(i=>shortlist(w,b,i).length);if(role===undefined)return '目前沒有符合本站工作缺額的申請人';const p=shortlist(w,b,role)[0];
 const err=admit(w,b,c,role,1,true,day,sun);if(err)return err;b.legacy={kind,start:day,passenger:p.id};}
 b.log.push([day*DAY,'沿用現有建物，改造為'+purposes[kind]]);return '';
}
export function progressLegacy(w:World,b:Base,day:number){const f=b.legacy,t=b.town;if(!f||!t||f.complete!==undefined||f.last===day)return;f.last=day;
 if(f.kind==='observe'&&capacity(t).at(5).length&&!t.blackout){const body=BODY[b.body],now=day*DAY,span=dayOf(body);let lit=0;
 for(let i=0;i<24;i++)if(sunAt(body,b.dir,now+span*i/24)>0)lit++;f.light=(f.light??0)+lit/24;f.days=(f.days??0)+1;if(f.days>=5){const m={b:b.body,d:[...b.dir] as [number,number,number],ice:b.ore,slope:flat(body,new Vector3(...b.dir)),sun:f.light/f.days,t:now};w.surveys.push(m);b.planned=m;f.complete=day;}}
 if(f.kind==='handover'&&t.cats.some(a=>a.applicant===f.passenger))f.complete=day;
 if(f.complete!==undefined)b.log.push([day*DAY,purposes[f.kind]+'已啟用']);
}
export function takeCache(b:Base,v:Vessel){const f=b.legacy;if(!f||f.kind!=='rescue'||!memberOf(b,v)||v.body.id!==b.body||v.phase!=='landed')return {food:0,fuel:0};
 const food=Math.max(0,Math.min(f.food??0,v.larder()-v.food)),fuel=pour(v,f.fuel??0);v.food+=food;f.food=(f.food??0)-food;f.fuel=(f.fuel??0)-fuel;return {food,fuel};}
