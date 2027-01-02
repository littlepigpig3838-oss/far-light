import type { Career } from './career.ts';
import type { World } from './world.ts';
import type { Design } from './design.ts';
import type { Vessel } from './vessel.ts';
import { BODY } from './bodies.ts';
import { profileKey } from './route.ts';

export const PLANS={
 sample:['把遠方帶回家','無人船用機械臂在外星採樣，再把同一份樣本實際送回暖汐。可從近月開始，亦可選更遠的地面。'],
 atlas:['一張圖，三段星路','以同一船圖造出的船抵達三個不同的外星天體。飛越、入軌或登陸都算；船名可以換，不需一次完成。'],
 twins:['城市彼此照應','兩座住著居民的不同聚落，在本計畫內各自實收對方一批建材。可直接運送，也可經中繼。']
} as const;
export type PlanId=keyof typeof PLANS;
type Snapshot={funds:number;ships:string[];people:string[];routes:string[]};
export type PersonalPlan={id:PlanId;start:number;before:Snapshot; seen:string[];sign?:string;ship?:string;baseline?:Record<string,number>};
export type Ending={id:PlanId;start:number;end:number;before:Snapshot;after:Snapshot;seen:string[];ship?:string};
const snap=(c:Career,w:World):Snapshot=>({funds:c.funds,ships:c.depot.map(u=>u.name),people:w.people.filter(p=>!p.gone&&!p.retired).map(p=>p.name),routes:w.routes.map(r=>r.name)});
function deliveries(w:World){const out:Record<string,number>={};for(const b of w.bases)for(const [from,rec] of Object.entries(b.plant?.receivedFrom??{}))out[JSON.stringify([from,b.body,b.id])]=rec.n;return out;}
export function beginPlan(c:Career,w:World,id:string,t:number){
 if(c.journal.personal||!Object.hasOwn(PLANS,id)||!Number.isFinite(t))return false;
 c.journal.personal={id:id as PlanId,start:t,before:snap(c,w),seen:[],...(id==='twins'?{baseline:deliveries(w)}:{})};return true;
}
export function endPlan(c:Career){if(!c.journal.personal)return false;delete c.journal.personal;return true;}
function finish(c:Career,w:World,p:PersonalPlan,t:number){const e:Ending={id:p.id,start:p.start,end:t,before:p.before,after:snap(c,w),seen:[...p.seen],ship:p.ship};
 (c.journal.endings??=[]).unshift(e);c.journal.endings.length=Math.min(30,c.journal.endings.length);delete c.journal.personal;return PLANS[e.id][0];}
export function visitPlan(c:Career,w:World,t:number,d:Design,body:string){
 const p=c.journal.personal;if(p?.id!=='atlas'||!Object.hasOwn(BODY,body)||body==='sun'||BODY[body].home||p.seen.includes(body))return;
 const sig=profileKey(d);if(p.sign&&p.sign!==sig)return;p.sign=sig;p.ship??=d.name;p.seen.push(body);
 if(p.seen.length>=3)return finish(c,w,p,t);
}
export function robotSpec(v:Vessel,n:string){if(!v.crew&&!v.body.home&&v.phase==='landed')v.feats.add('robotSpec:'+JSON.stringify([v.body.id,n]));}
export function samplePlan(c:Career,w:World,v:Vessel,names:string[]){
 const p=c.journal.personal;if(p?.id!=='sample'||v.crew||!v.body.home||!(v.phase==='landed'||v.phase==='splashed'))return;
 for(const f of v.feats){if(!f.startsWith('robotSpec:'))continue;let o;try{o=JSON.parse(f.slice(10));}catch{continue;}
 if(!Array.isArray(o)||o.length!==2||!Object.hasOwn(BODY,o[0])||BODY[o[0]].home||!names.includes(o[1]))continue;
 p.seen=[BODY[o[0]].name+'：'+o[1]];p.ship=v.design.name;return finish(c,w,p,v.t);}
}
export function twinPlan(c:Career,w:World,t:number){
 const p=c.journal.personal;if(p?.id!=='twins')return;const towns=w.bases.filter(b=>b.town?.cats.length);
 const key=(a:typeof towns[number],b:typeof towns[number])=>JSON.stringify([JSON.stringify([a.body,a.id]),b.body,b.id]);
 const dir=(a:typeof towns[number],b:typeof towns[number])=>(b.plant?.receivedFrom?.[JSON.stringify([a.body,a.id])]?.n??0)>(p.baseline?.[key(a,b)]??0);
 for(const a of towns)for(const b of towns){if(a.id===b.id||!dir(a,b))continue;if(dir(b,a)){p.seen=[a.name+' → '+b.name,b.name+' → '+a.name];return finish(c,w,p,t);}p.seen=[a.name+' → '+b.name];}
}
