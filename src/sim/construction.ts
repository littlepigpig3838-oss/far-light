/** Material-gated ground works. ''left'' is assembly work; a physically assembled powered unit still has to pass commissioning. */
import {catalog,capacity,connected,door,key,type Lot,type Town} from './town.ts'
export type BuildState={phase:number;marks:{stage:number,day:number}[];pending?:boolean;reason?:string}
export const stages=['整地','打地基','搭骨架','安裝設備','通電試車','已驗收'] as const
type Job=Lot&{build?:BuildState}
const cost=(l:Job)=>l.paid??[catalog[l.k][1],catalog[l.k][2],catalog[l.k][3]]
export function materialProgress(l:Job){const d=catalog[l.k],kg=cost(l).reduce((a,b)=>a+b,0),work=Math.max(0,Math.min(1,1-l.left/Math.max(1,d[4]))),delivered=kg>0?Math.max(0,Math.min(1,(l.sent??(l.left===d[4]?0:kg))/kg)):1;
 return {work,delivered,installed:Math.min(work,delivered),kg}}
export function buildPhase(l:Job){if(!l.left)return l.build?.pending?4:5
 const p=materialProgress(l).installed;return p<.12?0:p<.32?1:p<.6?2:p<.92?3:4}
/** At a day boundary, record only phases evidenced by assembly work AND the fraction of material delivered. */
export function recordBuild(t:Town,l:Job){
 const b=l.build??={phase:0,marks:[]};if(!l.left){b.pending=true;b.reason='等待施工驗收'}
 const p=buildPhase(l);for(let i=0;i<=p;i++)if(!b.marks.some(m=>m.stage===i))b.marks.push({stage:i,day:t.age});b.phase=p
}
export function commission(t:Town,transit=0):Lot[]{
 const done:Lot[]=[];for(const l of (t.lots as Job[]).filter(l=>l.build?.pending).sort((a,b)=>Number(catalog[a.k][5]>0)-Number(catalog[b.k][5]>0))){const b=l.build;if(!b?.pending||l.left||l.hold)continue
  const draw=catalog[l.k][5],onNet=!t.cables||connected(t,'cables').has(key(door(l)))
  if(draw>0&&!onNet){b.reason='施工試車：電纜尚未接至氣閘';continue}
  if(draw>0){
   // Probe the operation of this exact candidate with the same physical connections and load priorities.
   const clone={...l,build:{...b,pending:false}},test={...t,lots:t.lots.map(a=>a===l?clone:a)},available=capacity(t,transit,true).spare;
   if(!capacity(test,transit,true).active.includes(clone)&&available<draw){b.reason='施工試車：至少需 '+draw+' 電，目前餘 '+Math.max(0,available);continue}
  }
  b.pending=false;delete b.reason;b.phase=5;if(!b.marks.some(m=>m.stage===5))b.marks.push({stage:5,day:t.age});done.push(l)
 }return done
}
/** Untouched reservations return in full; material already unpacked at the worksite incurs the dismantling loss (legacy rules also salvage fully delivered dedicated kits at 65%). */
export function salvage(l:Job):number[]{
 const p=l.left||l.build?.pending?materialProgress(l).delivered:1
 return cost(l).map(n=>Math.floor(n*(1-.35*p)+1e-8))
}

/** Read-only demolition preview: identify powered or productive facilities that would stop, and cargo still consigned here. */
/** Recorded physical drop-offs for today's ground replay. A planned route, paused work order or full receiver is never a delivery. */
export function actualCrates(t:Town,mode:'rover'|'helper'){return (t.manifest??[]).filter(m=>m.mode===mode&&m.kg>0&&t.lots.some(l=>l.id===m.id))}
export function dockReceipts(t:Town,lot:number){
 const ground=t.traffic?.lastDrop
 const inbound=(t.manifest??[]).filter(m=>m.kg>0&&((['ore','food','fetch'] as string[]).includes(m.mode)?lot===0:m.id===lot))
 return inbound.length+(t.portVisit?.day===t.age&&lot===(t.portVisit.dock??0)?Math.ceil(t.portVisit.cargoKg/250):0)+Number(!!ground&&ground.day===t.age&&ground.to===lot&&ground.n>0)
}

export function impact(t:Town,l:Lot){
 const rec=(m:Lot)=>catalog[m.k][0]+' #'+m.id
 const without={...t,lots:t.lots.filter(m=>m!==l)},before=capacity(t),after=capacity(without),off=before.active.filter(m=>m!==l&&!after.active.includes(m)).map(rec)
 const r=t.traffic?.run, consigned=r&&r.to===l.id?r.loaded:0
 const lines=[...(off.length?['將停機：'+off.join('、')]:[]),...(consigned?['在途口糧 '+consigned+' 份將留在貨車，需改送']:[])]
 if(l.left||l.build?.pending)lines.unshift('將撤銷 #'+l.id+' 的'+constructionInfo(l).label+'，已運 '+constructionInfo(l).sent+' kg')
 return lines.join('；')
}

export function constructionInfo(l:Job){const b=l.build,p=materialProgress(l),phase=buildPhase(l);return {
 phase,label:stages[phase],installed:Math.floor(p.installed*100),sent:Math.round(p.delivered*p.kg),mass:p.kg,reason:l.hold?'已暫停，保留材料與工量':b?.reason??(l.left&&p.delivered<p.work+.001&&p.delivered<1?'等待下一車材料':''),
 history:b?.marks.map(m=>stages[m.stage]+'：第 '+m.day+' 日').join(' ／ ')??''
}}
