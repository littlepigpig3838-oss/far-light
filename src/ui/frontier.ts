import type {Base} from '../sim/outpost.ts';
import type {Vessel} from '../sim/vessel.ts';
import type {World} from '../sim/world.ts';
import {DAY} from '../sim/bodies.ts';
import {fieldFor,missingGear,fieldDirection,fieldRadius,fieldDistance,gearName,frontierForecast,fitReason,fitFrontier,availableJobs,jobInfo,startFrontierJob,skipFrontier,checkFrontierJob,type FrontierState} from '../sim/frontier.ts';

type Station=Base&{frontier?:FrontierState};
const esc=(s:string)=>s.replace(/[&<>"']/g,v=>'&#'+v.charCodeAt(0)+';');
const freight=(w:World|undefined,b:Base)=>!!w?.bases.some(other=>other!==b&&!!other.plant?.auto&&other.plant.auto.to===b.id);
export function frontierSite(body:string,dir:[number,number,number],t:number,seed:number){
 const f=fieldFor(body);if(!f)return '';
 const q=frontierForecast(body,dir,t,seed),d=fieldDirection(f);
 const latitude=Math.asin(d[1])*180/Math.PI,longitude=Math.atan2(-d[2],d[0])*180/Math.PI;
 return '<p>環境考察：'+f.site+'。'+(f.region==='radiation'?'軌道站':('測區中心 '+latitude.toFixed(1)+'° 緯、'+longitude.toFixed(1)+'° 經，半徑 '+(fieldRadius(body)/1000).toFixed(1)+' km'))+'。'+f.limit+'</p><p>本站／候選地預報（遊戲時間）：'+q.map(({day,c})=>c?'+'+day+' 日 '+c.detail+'（風險指數 '+Math.round(c.risk*100)+'/100）':'').join('；')+'。對策：'+f.strategies.map(a=>a.name).join('／')+'。</p>';
}
export function frontierPanel(b:Station,M:Vessel[],t:number,seed:number,w?:World){
 const f=fieldFor(b.body);if(!f)return '';
 const st=b.frontier,distance=fieldDistance(b),btn=(act:string,k:string,n:string,why='')=>'<button data-h="yard" data-v="'+act+':'+esc(b.id)+':'+k+'" '+(why?'disabled title="'+esc(why)+'"':'')+'>'+esc(n)+'</button>'+(why?' <small>'+esc(why)+'</small>':'');
 const tasks=availableJobs(b,M,w?.cases??[],{freight:freight(w,b)}),n=tasks.length,o=(st?.skip??0)%Math.max(1,n),shown=[...tasks.slice(o),...tasks.slice(0,o)];
 return '<details><summary>環境工程與考察 · '+f.site+'</summary>'+frontierSite(b.body,b.dir,t,seed)+'<p>'+(!Number.isFinite(distance)?'位置類型不合':(distance<=fieldRadius(b.body)?'位於考察範圍':'距測區中心 '+(distance/1000).toFixed(1)+' km'))+'。需'+gearName(f.instrument)+'，完成 1 個有效通訊工作日；成果：'+f.result+'，提高本站研究效率 6%。'+(st?.discovery?'已取得（第 '+Math.floor(st.discovery.at/DAY)+' 日）':'已累積 '+Math.floor((st?.research??0)/DAY*100)+'%')+'</p>'+
 f.strategies.map(p=>'<p>'+p.name+'：'+p.detail+' 建材（金屬／合金／電子 kg）'+p.cost.join('／')+'；先接入'+gearName(p.gear)+'。 '+btn('frontierFit',p.id,st?.selected===p.id?'使用中':st?.owned.includes(p.id)?'切換（已購）':'就地建造',st?.selected===p.id?'已啟用':fitReason(b,M,p.id))+'</p>').join('')+
 '<h4>本站可選委託</h4><p>僅列已到站、現有裝備或航線可行的操作。略過或放棄不扣款、不扣聲望。</p>'+
 (st?.job?'<p>進行中：'+jobInfo[st.job.k][0]+'。'+jobInfo[st.job.k][1]+(st.job.nextGear?' 指定：'+gearName(st.job.nextGear)+'。':'')+' '+btn('frontierSkip','','放棄本案')+'</p>':shown.slice(0,2).map(k=>'<p><b>'+jobInfo[k][0]+'</b> · '+jobInfo[k][1]+' '+jobInfo[k][2]+(k==='refit'&&missingGear(M)?' 指定：'+gearName(missingGear(M)!)+'。':'')+' '+btn('frontierJob',k,'接案')+'</p>').join('')+(n>2?btn('frontierSkip','','看看其他方案'):'')+(!n?'尚無可承接委託。可先勘查此地、接通外站貨運、補充裝備或協助其他據點。':''))+
 (st&&Object.keys(st.receipts).length?'<p>已驗收：'+Object.keys(st.receipts).map(k=>jobInfo[k as keyof typeof jobInfo]?.[0]).filter(Boolean).join('、')+'。</p>':'')+'</details>';
}
/** yardDo should save on success. Empty string means action applied. */
export function frontierAction(b:Station,M:Vessel[],action:string,arg:string,t:number,seed:number,w?:World):string{
 void seed;
 if(action==='frontierFit')return fitFrontier(b,M,arg,t);
 if(action==='frontierSkip'){skipFrontier(b);return ''}
 if(action==='frontierJob'){checkFrontierJob(b,t,w?.cases);return startFrontierJob(b,M,w?.cases??[],arg,t,freight(w,b))}
 return '不支援的環境操作'
}
