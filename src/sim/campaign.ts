import type { World } from './world.ts';
import { BODY, DAY, HOMEB } from './bodies.ts';
import { YEAR,type Career,type Flight } from './career.ts';
import type { Design } from './design.ts';
import { layout } from './design.ts';

export const feats=[
 ['cluster','一箭五星','同一趟在暖汐留下五個新的獨立軌道載具。'],
 ['solid','一去不回頭','只靠固態推進從暖汐降落近月。'],
 ['whole','整艘帶回家','進入暖汐軌道後帶回原船，所有分組仍連接且沒有損失零件。'],
 ['strip','回到跑道','從跑道出發、入軌後用飛機在機場降落。'],
 ['rescue','預算有限','本趟實付不超過 400 萬銖，接到求救者後平安回到暖汐。'],
 ['factory','第二個起點','在外星地面據點補給燃料，再起飛進入軌道。'],
 ['three','三地分工','在三個不同天體建立有建材庫存或聚落收成的工業站。'],
 ['year','自力生活','外星地面據點連續住滿一年，期間未接收補給航班並有溫室收成。'],
 ['far','寄自遠方','用外站加過油的船飛進晨爐引力圈並飛上逃逸軌道。']
] as const;
export function assess(c:Career,w:World,f:Flight,d:Design|undefined,cost:number,origin:boolean,atAirport:boolean){
 const v=f.s,t=v.t,home=v.body.home&&(v.phase==='landed'||v.phase==='splashed'),local=v.feats.has('localBuild')||v.feats.has('outpostOil');
 const ok=[
 f.fresh>=5,
 origin&&f.solidOnly&&v.body.id==='near'&&v.phase==='landed',
 origin&&home&&v.orbited&&v.attached.every(Boolean)&&!v.gone.some(Boolean)&&!!d?.root&&layout(d.root).insts.length===v.aero.insts.length,
 origin&&home&&v.orbited&&v.plane&&v.fromRun&&atAirport,
 origin&&home&&cost<=400&&v.feats.has('saved'),
 local&&(v.feats.has('localGround')||v.feats.has('groundOil:'+v.body.id))&&v.inOrbit,
 new Set(w.bases.filter(b=>b.town?.yield||b.plant?.made||b.plant?.kg.some(x=>x>0)).map(b=>b.body)).size>=3,
 w.bases.some(b=>!b.air&&b.body!==HOMEB.id&&b.stay*DAY>=YEAR&&(b.harvest??0)>0&&t-(b.lastImport??0)>=YEAR),
 local&&v.body.id==='sun'&&v.orbit.e>=1&&v.v.dot(v.r)>0
 ];
 const wins:string[]=[];
 feats.forEach(([id,n],i)=>{if(ok[i]&&!(id in c.journal.awards)){c.journal.awards[id]={t,name:v.design.name};wins.push(n);}});
 return wins;
}
export interface Challenge { body:string; mode:'land'|'orbit'|'return'; money:number; kg:number; parts:number }
export function parseChallenge(s:string):Challenge|null{
 const m=/^FL1:([a-z0-9-]{1,30}):(land|orbit|return):([1-9]\d{0,5}):([1-9]\d{0,6}):([1-9]\d{0,3})$/.exec(s);
 if(!m||!Object.hasOwn(BODY,m[1])||m[1]==='sun'||(m[2]==='land'&&BODY[m[1]].gas)||(m[1]==='home'&&m[2]==='land'))return null;
 return {body:m[1],mode:m[2] as Challenge['mode'],money:+m[3],kg:+m[4],parts:+m[5]};
}
export function achieved(q:Challenge,f:Flight,d:Design,cost:number){
 const s=f.s;if(cost>q.money||!d.root||s.mass<q.kg||layout(d.root).insts.length>q.parts)return false;
 if(q.mode==='return')return s.body.home&&(q.body==='home'?s.orbited:s.feats.has('been:'+q.body))&&(s.phase==='landed'||s.phase==='splashed');
 return s.body.id===q.body&&(q.mode==='orbit'?s.inOrbit&&s.phase==='fly':s.phase==='landed'||s.phase==='splashed');
}