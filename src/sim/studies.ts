import {on} from './people.ts';
import {BODY} from './bodies.ts';
import type {Base} from './outpost.ts'
import type {Vessel} from './vessel.ts'

export type Project={id:number,work:number,sample?:string,sent?:boolean}
export const questions=[
 ['駐站基線','記錄當地輻射與輪班變化，需實驗艙和至少一人。'],
 ['軌道熱像','在軌道站裝設相機，追蹤地表熱分布。'],
 ['土層含冰量','地面站接入地下雷達或採冰機，量測淺層冰。'],
 ['微重力發芽','以溫室和實驗艙記錄當地幼苗生長。'],
 ['實物分析','從接入船取走一份實物樣本，送入實驗艙切片。'],
 ['低重力栽培','低重力地面、溫室及實驗艙。解鎖低重力改良品種。'],
 ['極夜補光','緯度 60° 以上，帶發電設備、溫室及實驗艙。改善長夜溫室耗電。'],
 ['異星施工接縫','外星地面用地質雷達與工程師參與驗證，降低新固定建物金屬需求。'],
 ['地下住宅測繪','有地質雷達的地面站交一份實物，驗證後可付建材把住艙向地下擴建。'],
 ['長途乘員醫學','載有醫官或接入站鎮有醫師，實驗艙連線觀測。解鎖長途外購醫療客艙。'],
 ['封閉循環試驗','實驗艙、有人員、運作中的固定循環艙或飛行溫室，改善溫室水耗。']
] as const
export function studies(b:Base):Project[]{
 return b.studies??=[{id:0,work:Math.max(0,Math.min(30,b.work||0))}]
}
export function qualified(b:Base,M:Vessel[],id:number){
 if(id===1)return b.air&&M.some(v=>v.camK>0)
 if(id===2)return !b.air&&M.some(v=>v.aero.insts.some(i=>i.def.mine||i.def.id==='gpr'))
 if(id===3)return M.some(v=>v.aero.insts.some(i=>i.def.green))
 if(id===5)return !b.air&&BODY[b.body].g<4&&M.some(v=>v.aero.insts.some(i=>i.def.green));
 if(id===6)return !b.air&&Math.abs(b.dir[1])>=Math.sin(Math.PI/3)&&M.some(v=>v.aero.insts.some(i=>i.def.green))&&M.some(v=>v.aero.insts.some(i=>i.def.gen||i.def.sun));
 if(id===7||id===8)return !b.air&&!BODY[b.body].home&&M.some(v=>v.aero.insts.some(i=>i.def.id==='gpr'))&&(id===8||!!b.town?.cats.some(a=>a.role===2));
 if(id===9)return !!b.town?.cats.some(a=>a.role===3)||M.some(v=>on(v,'med'));
 if(id===10)return !!b.town?.lots.some(l=>l.k===7&&!l.left)||M.some(v=>v.aero.insts.some(i=>i.def.green));
 return id===0||id===4
}
export function propose(b:Base,M:Vessel[],id:number){
 if(!Number.isInteger(id)||!questions[id]||studies(b).some(q=>q.id===id))return '此課題已排入或已交付'
 if(!qualified(b,M,id))return '請檢查站點環境與儀器'
 const sample=id===4||id===8?M.find(v=>v.samples.length)?.samples.pop():undefined
 if((id===4||id===8)&&!sample)return '接入載具有實物樣本才能分析'
 studies(b).push({id,work:0,sample});return ''
}
/** Presentation and reprioritization both use today's exact eligible, unfinished jobs. No materials, sample reservations, or accumulated work are touched. */
export function studyQueue(b:Base,M:Vessel[]){
 const p=b.studies??[{id:0,work:Math.max(0,Math.min(30,b.work||0))}]
 return p.filter(q=>!q.sent&&q.work<30-1e-6&&qualified(b,M,q.id))
}
export function prioritizeStudy(b:Base,M:Vessel[],id:number){
 if(!Number.isSafeInteger(id)||!questions[id])return '不明研究課題'
 const q=studyQueue(b,M),i=q.findIndex(x=>x.id===id);if(i<0)return '課題未排入、已完成或缺少合格儀器'
 if(i===0)return '已是第一順位'
 const p=studies(b),at=p.indexOf(q[i]),first=p.indexOf(q[0]);
 if(at<0||first<0)return '研究紀錄已更新，請重選'
 const item=p.splice(at,1)[0];p.splice(first,0,item);return ''
}
function allocations(p:Project[],capacity:number){
 let staff=capacity;const active:{q:Project,share:number}[]=[]
 for(const q of p){if(q.sent||q.work>=30-1e-6)continue;if(staff<=0)break;const share=Math.min(1,staff);active.push({q,share});staff-=share}
 return active
}
/** Effective, supplied workdays under constant today's equipment, workforce and research multiplier; never a wall-clock promise. */
export function studyETA(p:Project[],id:number,labs:number,crew:number,rate=1){
 const capacity=Math.min(labs,crew/2);if(!Number.isFinite(capacity)||capacity<=0||!Number.isFinite(rate)||rate<=0)return Infinity
 const copy=p.map(x=>({...x})),q=copy.find(x=>x.id===id);if(!q||q.sent||q.work>=30-1e-6)return 0
 let days=0;for(let i=0;i<copy.length+1&&q.work<30-1e-6;i++){const active=allocations(copy,capacity);if(!active.length)return Infinity
  const span=Math.min(...active.map(a=>(30-a.q.work)/a.share));days+=span/rate;
  for(const a of active)a.q.work=Math.min(30,a.q.work+span*a.share)
 }return q.work>=30-1e-6?days:Infinity
}
export function studyPreview(b:Base,M:Vessel[],id:number,labs:number,crew:number,rate=1){
 const q=studyQueue(b,M),at=q.findIndex(x=>x.id===id);if(at===-1)return undefined
 const reordered=q.slice();reordered.unshift(reordered.splice(at,1)[0]);
 return {rank:at+1,before:studyETA(q,id,labs,crew,rate),after:studyETA(reordered,id,labs,crew,rate),total:q.length}
}

export function advanceStudies(p:Project[],days:number,labs:number,crew:number){
 let remaining=days
 const capacity=Math.min(labs,crew/2)
 while(remaining>1e-9&&capacity>0){
  let elapsed=remaining
  const active=allocations(p,capacity);for(const {q,share} of active)elapsed=Math.min(elapsed,(30-q.work)/share)
  if(!active.length)break
  for(const {q,share} of active)q.work=Math.min(30,q.work+elapsed*share)
  remaining-=elapsed
 }
}
export function transmit(b:Base,online:boolean,papers?:string[]){
 let count=0
 if(online)for(const q of studies(b))if(!q.sent&&q.work>=30-1e-6){
  q.sent=true;count++;papers?.push([b.body,b.air?'orbit':'surface',q.id,q.sample??''].join('/'));b.log.push([b.t,questions[q.id][0]+' · 資料已送出'])
 }
 return count
}