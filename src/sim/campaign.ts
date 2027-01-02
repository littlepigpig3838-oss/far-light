import type { World } from './world.ts';
import { BODY, DAY, HOMEB } from './bodies.ts';
import { YEAR,costOf,techOf,type Career,type Flight } from './career.ts';
import type { Design } from './design.ts';
import {onAim} from './extras.ts';
import type { Vessel } from './vessel.ts';
export const backOnGround=(s:Pick<Vessel,'body'|'phase'>)=>!!s.body.home&&(s.phase==='landed'||s.phase==='splashed');
export function takeHomeSamples(s:Pick<Vessel,'body'|'phase'|'samples'>){
 return backOnGround(s)?s.samples.splice(0):[];
}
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
 ['far','寄自遠方','用外站加過油的船飛進晨爐引力圈並飛上逃逸軌道。'],
 ['airlaunch','空中接力','從暖汐跑道起飛的母機在大氣中離地至少 500 公尺釋放獨立火箭，切到子船並以它自己的引擎加速。'],
 ['targetOrbit','精準交班','在暖汐以關機滑行穩定維持遠點 160 km、近點 100 km，兩者誤差各小於 5 km。']
] as const;
export function markAirDrop(carrier:Vessel,child:Vessel,undock=false){
 if(undock||!carrier.fromRun||!carrier.plane||!carrier.body.home||carrier.phase!=='fly'||!carrier.body.atm||carrier.alt>=carrier.body.atm.top||carrier.radar()<500||child.phase!=='fly'||child.body!==carrier.body)return false;
 const I=child.aero.insts;if(!I.some(i=>i.def.command)||!I.some(i=>i.def.engine&&!i.def.engine.jet&&!i.def.engine.rotor&&!i.def.engine.prop))return false;
 child.feats.add('airReleased');return true;
}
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
 local&&v.body.id==='sun'&&v.orbit.e>=1&&v.v.dot(v.r)>0,
 v.feats.has('airReleased')&&v.phase==='fly'&&v.thrustNow>0,
 origin&&onAim(v,{ap:160000,pe:100000,tol:5000})
 ];
 const wins:string[]=[];
 feats.forEach(([id,n],i)=>{if(ok[i]&&!(id in c.journal.awards)){c.journal.awards[id]={t,name:v.design.name};wins.push(n);}});
 return wins;
}
export const CARGO={any:'不限',cam:'測繪相機',spec:'光譜儀',gpr:'探冰雷達',store:'物資艙'} as const;
export interface Challenge { body:string; mode:'land'|'orbit'|'return'; money:number; kg:number; parts:number;
 origin?:'any'|'pad'|'run'; cargo?:keyof typeof CARGO; tier?:number; budget?:'paid'|'new' }
export function parseChallenge(s:string):Challenge|null{
 const fields=s.split(':'),[version,body,mode,money,kg,parts,origin,cargo,tier,budget]=fields;
 if(!(version==='FL1'&&fields.length===6||version==='FL2'&&fields.length===10)||!Object.hasOwn(BODY,body)||body==='sun'
 ||!(mode==='land'||mode==='orbit'||mode==='return')||mode==='land'&&(body==='home'||BODY[body].gas)
 ||!/^([1-9]\d{0,5})$/.test(money)||!/^([1-9]\d{0,6})$/.test(kg)||!/^([1-9]\d{0,3})$/.test(parts))return null;
 const q:Challenge={body,mode,money:+money,kg:+kg,parts:+parts};
 if(version==='FL1')return q;
 if(!(origin==='any'||origin==='pad'||origin==='run')||!Object.hasOwn(CARGO,cargo)||!/^(-|[0-9]|1[0-9])$/.test(tier)||!(budget==='paid'||budget==='new'))return null;
 return {...q,origin,cargo:cargo as keyof typeof CARGO,tier:tier==='-'?undefined:+tier,budget};
}
export function achieved(q:Challenge,f:Flight,d:Design,cost:number,from:'pad'|'run'=f.s.fromRun?'run':'pad'){
 const s=f.s;
 if(!d.root||(q.budget==='new'?costOf(d):cost)>q.money||s.mass<q.kg||q.origin&&q.origin!=='any'&&q.origin!==from)return false;
 const initial=layout(d.root).insts;
 if(initial.length>q.parts||q.tier!==undefined&&initial.some(i=>(techOf(i.def.id)?.x??Infinity)>q.tier!))return false;
 if(q.cargo&&q.cargo!=='any'&&!s.aero.insts.some(i=>i.def.id===q.cargo||i.def.like===q.cargo))return false;
 if(q.mode==='return')return s.body.home&&(q.body==='home'?s.orbited:s.feats.has('been:'+q.body))&&(s.phase==='landed'||s.phase==='splashed');
 return s.body.id===q.body&&(q.mode==='orbit'?s.inOrbit&&s.phase==='fly':s.phase==='landed'||s.phase==='splashed');
}
