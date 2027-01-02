/** Optional exploration decisions and qualified job selection. Existing rewards and
 * legacy save history remain unchanged. All new rewards are earned once per physical site. */
import {Vector3} from 'three';
import {BODY} from './bodies.ts';
import {relic,type Dig} from './extras.ts';
import {JOBS,JOB,isAuto,type Career,type Job} from './career.ts';
import type {Vessel} from './vessel.ts';
import type {World} from './world.ts';

export type RelicMethod='excavate'|'survey'|'retrieve';
export type RelicRecord={id:string;body:string;title:string;method:RelicMethod;at:number;ship:string;info:string;reward:number;pending?:number;sample?:string}
export type RelicProbe={d:[number,number,number];at:number;instrument:string}
export interface EngagementState {records:Record<string,RelicRecord>;probes:Record<string,RelicProbe>}
type EW=World&{engagement?:EngagementState};
const get=(w:EW)=>w.engagement??={records:{},probes:{}};
export const relicId=(q:Dig)=>[q.b,...q.d.map(v=>Math.round(v*1e7))].join('/');
const currentDir=(v:Vessel)=>v.toFixed(v.r,new Vector3()).normalize();
const surface=(v:Vessel)=>v.phase==='landed'||v.phase==='pad'||v.phase==='fly'&&v.wheels>1&&v.radar()<6;
const geology=(v:Vessel)=>v.aero.insts.find(i=>i.def.sci&&['ice','spec','mag','quake','uv'].includes(i.def.sci))?.def.name;
const distance=(v:Vessel,q:Dig)=>currentDir(v).angleTo(new Vector3(...q.d).normalize())*v.body.radius;
const past=(w:EW,digs:Dig[],q:Dig)=>{
 const title=relic(q),records=Object.values(w.engagement?.records??{}),same=digs.filter(d=>d!==q&&d.got&&relic(d)===title),local=same.some(d=>d.b===q.b)||records.some(r=>r.body===q.b&&r.title===title);
 return {global:!!same.length||records.some(r=>r.title===title),local,records};
}
function value(w:EW,digs:Dig[],q:Dig,method:RelicMethod){const seen=past(w,digs,q),home=BODY[q.b].home;
 const firstMethod=!seen.records.some(r=>r.body===q.b&&r.method===method);
 if(method!=='excavate'&&firstMethod)return home?6:method==='survey'?16:20;
 return home?(seen.local?1:seen.global?2:4):(seen.local?3:seen.global?7:12);}
export function relicOptions(w:EW,v:Vessel,q:Dig,digs:Dig[]){
 const found=q.got||!!w.engagement?.records[relicId(q)],body=q.b===v.body.id&&surface(v),d=body?distance(v,q):Infinity,stop=body&&v.airVel().length()<=.5,instrument=geology(v),prior=w.engagement?.probes[relicId(q)],moved=prior?currentDir(v).angleTo(new Vector3(...prior.d))*v.body.radius:0;
 const common=found?'此物已處理':!body?'先回到同一地表':!v.seeks?'需接入地下回音儀才可追蹤此物':!stop?'需先停穩':'';
 return {d,prior,moved,instrument,methods:[
 {method:'excavate' as const,name:'近距挖掘',why:common||(d>9?'靠近至9m範圍':'') ,gain:value(w,digs,q,'excavate')},
 {method:'survey' as const,name:prior?'第二位置交叉測量':'從此位置記一筆交叉測量',why:common||(!instrument?'需探冰雷達／光譜／磁場等儀器':d>90?'需進入90m測區':prior&&moved<12?'移至另一位置，與前一點至少相距12m':v.charge<18?'每筆測量需18電力':''),gain:value(w,digs,q,'survey')},
 {method:'retrieve' as const,name:'機械臂拾取，帶回母星再分析',why:common||(!v.hasArm?'需裝機械臂':d>9?'靠近至9m範圍':v.charge<24?'需24電力':BODY[q.b].home?'母星不需要跨星返航方案':''),gain:value(w,digs,q,'retrieve')}
 ]};
}
const data=(v:Vessel,q:Dig,kind:RelicMethod,probe?:RelicProbe)=>{const b=BODY[q.b],dir=currentDir(v),h=b.height(dir),lat=Math.asin(dir.y)*180/Math.PI,ice=v.ice;
 return [b.name+' '+lat.toFixed(2)+'° 緯度，海拔 '+h.toFixed(1)+' m；當地含冰相對讀數 '+ice.toFixed(2),kind==='survey'&&probe?'兩處測量相距 '+(dir.angleTo(new Vector3(...probe.d))*b.radius).toFixed(1)+' m，儀器 '+probe.instrument:kind==='retrieve'?'已裝船實物，待安全返抵暖汐':'實地挖出收藏'].join('。')};
export type RelicResult={ok:boolean;done:boolean;reward:number;title:string;detail:string;sample?:string};
const fail=(why:string):RelicResult=>({ok:false,done:false,reward:0,title:'',detail:why});
export function inspectRelic(w:EW,v:Vessel,q:Dig,digs:Dig[],method:RelicMethod,ship:string):RelicResult{
 const opt=relicOptions(w,v,q,digs),choice=opt.methods.find(m=>m.method===method);if(!choice)return fail('未知採樣操作');if(choice.why)return fail(choice.why);
 const state=get(w),id=relicId(q),title=relic(q),at=v.t;
 if(method==='survey'){v.charge=Math.max(0,v.charge-18);if(!opt.prior){state.probes[id]={d:currentDir(v).toArray() as [number,number,number],at,instrument:opt.instrument!};return {ok:true,done:false,reward:0,title:'第一點測量完成',detail:'實際耗電18。向另一安全測點移動至少12m，再停穩測量；不用貼近遺物。'}}
 }
 if(method==='retrieve')v.charge=Math.max(0,v.charge-24);
 const info=data(v,q,method,opt.prior);const gain=choice.gain;const rec:RelicRecord={id,body:q.b,title,method,at,ship,info,reward:method==='retrieve'?0:gain};
 if(method==='retrieve'){rec.sample='外星遺物實物：'+title+'（'+id+'）';rec.pending=gain;v.samples.push(rec.sample)}
 state.records[id]=rec;delete state.probes[id];q.got=true;q.foundAt=at;q.ship=ship;
 return {ok:true,done:true,reward:rec.reward,title:method==='survey'?'交叉測量：'+title:title,detail:info+(rec.sample?'。只有暖汐地表交付才給知識。':''),sample:rec.sample}
}
/** Must only be invoked with samples actually unloaded at the home surface. */
export function settleRelics(w:EW,v:Vessel,returned:string[]){
 if(!v.body.home||v.phase!=='landed'&&v.phase!=='splashed')return {reward:0,titles:[] as string[]};
 let reward=0;const titles:string[]=[];for(const r of Object.values(w.engagement?.records??{})){
  if(r.sample&&r.pending!==undefined&&returned.includes(r.sample)){reward+=r.pending;r.reward=r.pending;delete r.pending;titles.push(r.title)}
 }return {reward,titles};
}
/** Same finite commissioned-work pool as Career.deal; no rewards, no calendar or spending. */
export function eligibleWork(c:Career){const did=(k:string)=>(c.best['job:'+k]??0)>0;
 return JOBS.filter(j=>!isAuto(j.k)&&j.need.every(n=>c.tech.has(n))&&!(c.best['job:'+j.k]>=(j.once?1:2))&&(!j.after||did(j.after))&&!c.jobs.some(x=>x.k===j.k))
}
export function chooseWork(c:Career,k:string,replacement?:string){
 const j=eligibleWork(c).find(x=>x.k===k);if(!j)return '此工作未解鎖、已列出或已完成到上限';
 const active=c.jobs.filter(x=>!x.done&&!isAuto(x.k)),old=replacement?active.find(x=>x.id===replacement&&!x.on):undefined;
 if(replacement&&!old)return '不可移除已接、已完成或自動進度';
 if(active.length>=6&&!old)return '六張展示已滿，請指定一張未接委託替換';
 while(c.jobs.some(x=>x.id==='j'+c.jobN))c.jobN++;
 const fresh:Job={id:'j'+c.jobN++,k:j.k,name:j.name,text:j.text,rp:Math.round(j.rp*((c.best['job:'+k]??0)>.0?.5:1)),fund:j.fund,trust:j.trust};
 if(old)c.jobs[c.jobs.indexOf(old)]=fresh;else c.jobs.push(fresh);
 c.jobs.sort((a,b)=>(JOB[a.k].lv??3)-(JOB[b.k].lv??3));return '';
}
export const workKind=(k:string)=>k.startsWith('pax')||k==='tour'||k.startsWith('air')?'航空／客運':k.startsWith('st-')||k.includes('resupply')?'空間站與輪替':k.includes('drive')||k.includes('land')||k.includes('moon')||k.includes('sample')?'地表探測':k.includes('resc')?'救援':k.includes('orbit')||k.includes('sat')||k.includes('orb')?'軌道工程':'工程與觀測';

export function engagementRecord(w:EW,q:Dig){return w.engagement?.records[relicId(q)]}
export function engagementRecordCaption(w:EW,q:Dig){const r=engagementRecord(w,q);if(!r)return '舊紀錄：已挖掘';return r.method==='survey'?'雙點實測':r.method==='retrieve'?(r.pending!==undefined?'已裝船，未返抵暖汐':'已安全返抵暖汐交付'):'近距挖掘'}

/** One current-world destination cue, based only on actual saved craft (not a new quest). */
export function worldFieldCue(w:World,fleet:{name:string;v:Vessel}[]){
 const candidates=fleet.filter(({v})=>!v.body.home&&v.body.id!=='sun'&&v.phase!=='dead'&&v.phase!=='pad'&&!v.feats.has('sos')&&![...v.feats].some(f=>f.startsWith('of:'))&&!Object.hasOwn(w.done,'survey:'+v.body.id));
 const next=candidates.map(({name,v})=>{const target=v.body.id==='near'||v.body.id==='skip'?1:60;return {name,body:v.body.id,target,progress:Math.min(target,Math.max(0,w.done['survey:'+v.body.id+':duration']??0))}})
 .sort((a,b)=>b.progress/b.target-a.progress/a.target||a.body.localeCompare(b.body)||a.name.localeCompare(b.name))[0];
 return next??null
}
