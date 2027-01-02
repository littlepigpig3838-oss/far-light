/** Town freight ledger. Only the town's day step transfers inventory; rendering is read-only. */
import {capacity,door,queue,route,radiusOf,type Town,type Point,type Lot} from './town.ts'
export type LocalRun={id:number,from:number,to:number,n:number,path:Point[],at:number,loaded:number,waited?:number,state:'driving'|'held',note:string}
export type TrafficState={roads:Point[],serial:number,pins?:[number|null,number|null],run?:LocalRun,delivered:number,lastDay?:number,lastDrop?:{day:number,to:number,n:number,run:number}}
type Site=Town&{traffic?:TrafficState}
export const roadKey=(p:Point)=>p.x+':'+p.z
const cap=10,dayRange=12
export const trafficState=(t:Site):TrafficState=>t.traffic??={roads:[],serial:1,delivered:0}
export function tier(zoom:number):'near'|'mid'|'far'{return zoom<17?'near':zoom<33?'mid':'far'}
/** One compact flood fill per origin, shared by every destination. Geometry in service cells. */
export function roadTree(lots:Lot[],origin:Point,r:number,paved?:Point[]){
 const side=2*r+1,prev=new Int32Array(side*side);prev.fill(-1)
 const blocked=new Uint8Array(side*side),inside=(p:Point)=>Number.isInteger(p.x)&&Number.isInteger(p.z)&&Math.abs(p.x)<r&&Math.abs(p.z)<r
 const index=(x:number,z:number)=>(z+r)*side+x+r
 if(paved){blocked.fill(1);for(const p of paved)if(inside(p))blocked[index(p.x,p.z)]=0}
 for(const l of lots)for(let z=Math.ceil(l.z-1.8);z<=l.z+1.8;z++)for(let x=Math.ceil(l.x-1.8);x<=l.x+1.8;x++)
  if(Math.abs(l.x-x)<1.79999&&Math.abs(l.z-z)<1.79999&&inside({x,z}))blocked[index(x,z)]=1
 const start=index(origin.x,origin.z),q=new Int32Array(prev.length);let tail=0
 if(inside(origin)&&!blocked[start]){q[tail++]=start;prev[start]=start}
 for(let h=0;h<tail;h++){const k=q[h];for(const d of [1,side,-1,-side]){const n=k+d,x=n%side,z=Math.floor(n/side);
  if(x<=0||z<=0||x>=side-1||z>=side-1||blocked[n]||prev[n]!==-1)continue;prev[n]=k;q[tail++]=n}}
 return (dest:Point):Point[]=>{if(!inside(dest))return [];let at=index(dest.x,dest.z);if(prev[at]===-1)return [];const a:Point[]=[];
  for(;;){a.push({x:at%side-r,z:Math.floor(at/side)-r});if(at===start)break;at=prev[at]}return a.reverse()}
}
export function terminals(t:Site){return t.lots.filter(l=>!l.left&&!l.build?.pending&&(l.k===0||l.k===17))}
function source(t:Site,id:number){return terminals(t).find(l=>l.id===id)}
function stock(t:Site,l:Lot){return l.k===0?t.food:l.rations??0}
function setStock(t:Site,l:Lot,n:number){if(l.k===0)t.food=n;else l.rations=n}
export function freightPath(t:Site,a:Point,b:Point){const roads=t.traffic?.roads;return roadTree(t.lots,a,radiusOf(t),roads?.length?roads:undefined)(b)}
export function paveRoad(t:Site,kg:number[],from:Point,to:Point){
 const path=roadTree(t.lots,from,radiusOf(t))(to);if(!path.length)return '無通路：請在站區內選可通行地面或氣閘'
 const seen=new Set(t.traffic?.roads.map(roadKey)),add=path.filter(p=>!seen.has(roadKey(p)))
 if(!add.length)return '已鋪設';if(!Number.isFinite(kg[0])||kg[0]<add.length*2)return '每格需金屬 2 kg，現有建材不足'
 kg[0]-=add.length*2;trafficState(t).roads.push(...add);return ''
}
export function dispatchLocal(t:Site,from:number,to:number,n:number){
 if(t.traffic?.run)return '本站貨車正在執行前一張單';const a=source(t,from),b=source(t,to);
 if(!a||!b||a===b)return '請選兩座不同的已完工裝卸點'
 if(!Number.isSafeInteger(n)||n<1||n>cap)return '每車可載 1–10 份密封口糧'
 if(stock(t,a)<n)return '來源不足，未裝貨'
 if(a.k!==0&&!capacity(t).active.includes(a))return '來源分倉未供電，不能裝車'
 const path=freightPath(t,door(a),door(b));if(!path.length)return '道路未連通：請鋪到兩座設施的出入口'
 const state=trafficState(t);setStock(t,a,stock(t,a)-n);state.run={id:state.serial++,from,to,n,loaded:n,path,at:0,state:'driving',note:''};return ''
}
export function redirectLocal(t:Site,to:number){
 const run=t.traffic?.run,b=source(t,to);if(!run||!b)return '找不到貨車或裝卸點'
 const here=run.path[run.at];const path=freightPath(t,here,door(b));if(!path.length)return '沒有可通行的改送路線'
 run.to=to;run.path=path;run.at=0;run.note='';run.state='driving';return ''
}

// Applying policy changes automation limits, never the population, funds, inventory or existing bookings.
export function applyTownPolicy(t:Town,p:{grow:number,invite:number,foodDays:number,job:number,dispatch:boolean,supply:boolean}){
 if(![p.grow,p.invite].every(n=>Number.isSafeInteger(n)&&n>=0&&n<=1000)||!Number.isSafeInteger(p.foodDays)||p.foodDays<1||p.foodDays>90||
    !Number.isInteger(p.job)||p.job< -1||p.job>(t.study?9:2))return '請填人口 0–1000、安全糧 1–90 日及已開放職務'
 if(p.grow&&!t.study)return '自然成長需先傳回地層圖'
 if(p.grow)t.target=p.grow;else delete t.target;if(p.invite)t.settlers=p.invite;else delete t.settlers
 t.foodDays=p.foodDays;t.roster=p.dispatch;t.auto=p.supply;if(p.job<0)delete t.priorityRole;else t.priorityRole=p.job;return ''
}
/** A vehicle preference is not a global order priority. Select the fixed jobs first, then fill remaining seats in normal queue order. */
export function pinWork(t:Site,slot:0|1,id:number|null){
 if(id===null){if(t.traffic?.pins)t.traffic.pins[slot]=null;return ''}
 const jobs=queue(t);if(!jobs.some(l=>l.id===id))return '工地已結束或暫停'
 if(slot===1&&!capacity(t).at(14).length)return '第二輛工程車尚未通電'
 const pins=trafficState(t).pins??=[null,null];if(pins[1-slot]===id)pins[1-slot]=null;pins[slot]=id;return ''
}
export function workQueue(t:Site,prune=false){
 const jobs=queue(t),p=t.traffic?.pins;if(!p)return jobs;
 const dual=jobs.length>1&&capacity(t).at(14).length>0,a=jobs.find(l=>l.id===p[0]),b=dual?jobs.find(l=>l.id===p[1]&&l!==a):undefined
 if(prune){if(!a)p[0]=null;if(!b&&(!jobs.some(l=>l.id===p[1])||!capacity(t).at(14).length))p[1]=null}
 const left=jobs.filter(l=>l!==a&&l!==b),order:Lot[]=[];const lead=a??left.shift();if(lead)order.push(lead);if(b)order.push(b);return [...order,...left]
}
/** Day is divided into driving slots. Construction vehicles at the hub depart sequentially and reserve the exact corridors on their completed receipts; a local truck waits in a turnout, never destroys or credits a payload while waiting. */
export function serviceWindows(t:Site,limit=dayRange){
 const cells=Array.from({length:limit+1},()=>new Set<string>()),edges=Array.from({length:limit+1},()=>new Set<string>()),start=door(t.lots[0]);let tick=0;
 const stamp=(p:Point,prev?:Point)=>{if(tick>limit)return;cells[tick].add(roadKey(p));if(prev)edges[tick].add(roadKey(prev)+'>'+roadKey(p));tick++};
 const jobs=new Map(t.lots.map(l=>[l.id,l]));const paths=new Map<number,Point[]>();
 for(const mode of ['rover','helper'])for(const rec of t.manifest??[]){if(tick>limit)return {cells,edges};if(rec.mode!==mode||rec.kg<=0)continue;const l=jobs.get(rec.id);if(!l)continue;
  let p=paths.get(l.id);if(!p){p=route(t.lots,start,door(l),radiusOf(t));paths.set(l.id,p)}if(p.length<2)continue;
  for(let i=0;i<p.length;i++)stamp(p[i],p[i-1]);stamp(p.at(-1)!);for(let i=p.length-2;i>=0;i--)stamp(p[i],p[i+1]);stamp(start)
 }return {cells,edges}
}

export function advanceTraffic(t:Site){
 const s=t.traffic;if(!s||s.lastDay===t.age)return;s.lastDay=t.age;const run=s.run;if(!run)return
 const b=source(t,run.to);if(!b){run.state='held';run.note='目的地已拆除，請改送';return}
 const here=run.path[run.at],path=freightPath(t,here,door(b))
 if(!path.length){run.state='held';run.note='路段受阻，等待改道';return}
 run.path=path;run.at=0;run.state='driving';run.note='';let waits=0;
 const traffic=t.manifest?.some(m=>(m.mode==='rover'||m.mode==='helper')&&m.kg>0)?serviceWindows(t):undefined
 for(let tick=1;tick<=dayRange&&run.at<path.length-1;tick++){const here=roadKey(path[run.at]),next=roadKey(path[run.at+1]);
  if(traffic&&(traffic.cells[tick].has(next)||traffic.edges[tick].has(next+'>'+here))){waits++;continue}run.at++}
 if(waits){run.waited=(run.waited??0)+waits;run.note='共道讓工程車先行 '+waits+' 個時段'}

 if(run.at<path.length-1)return
 const c=capacity(t);if(b.k!==0&&!c.active.includes(b)){run.state='held';run.note='到站等候恢復供電';return}
 const unload=Math.min(run.loaded,Math.max(0,(b.k===0?c.store:40)-stock(t,b)));setStock(t,b,stock(t,b)+unload)
 if(unload>0)s.lastDrop={day:t.age,to:b.id,n:unload,run:run.id};run.loaded-=unload;s.delivered+=unload;if(!run.loaded){delete s.run;return}
 run.state='held';run.note='分倉已滿，餘貨仍在車上，可改送'
}
