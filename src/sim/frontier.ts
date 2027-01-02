/** Frontier field stations. The forecast and the station tick use the same body-fixed
 * coordinates, seed and clock. Installation and job acceptance are explicit player actions. */
import {Vector3} from 'three';
import {BODY, DAY, SUN} from './bodies.ts';
import {airAt} from './weather.ts';
import type {Base} from './outpost.ts';
import type {Stock} from './plant.ts';
import type {Vessel} from './vessel.ts';
import type {Case} from './rescue.ts';

export type Region='polar'|'dust'|'heat'|'rock'|'pressure'|'ice'|'ocean'|'radiation'|'terminator'|'deep';
type Gear='solar'|'isotope'|'radar'|'cell'|'sensor'|'balloon'|'probe'|'dock'|'lab'|'drill';
interface Strategy{id:string;name:string;gear:Gear;cost:Stock;detail:string}
const s=(id:string,name:string,gear:Gear,cost:Stock,detail:string):Strategy=>({id,name,gear,cost,detail});
interface Field {body:string;region:Region;site:string;lat:number;lon:number;limit:string;instrument:Gear;result:string;strategies:[Strategy,Strategy]}
export const fields:Field[]=[
 {body:'near',region:'polar',site:'夜壁坑・玄冰洞口',lat:83,lon:32,limit:'在極地地面站，以地下雷達找出洞壁水冰。',instrument:'radar',result:'洞壁揮發物剖面',strategies:[s('ridge','長纜接高地板','solar',[220,35,20],'已有太陽能板才可用；相鄰高地向陽時把電送回洞口。'),s('isotope','同位素供電','isotope',[95,110,65],'須運抵同位素樣本；增設不依賴光照的 0.28 固定電源。')]},
 {body:'rust',region:'dust',site:'赤岬風蝕盆地',lat:11,lon:-64,limit:'須在地面接入科學感測器，不能以單純飛過代替。',instrument:'sensor',result:'沙暴沉降曲線',strategies:[s('cover','防塵罩陣列','solar',[180,60,40],'揚沙期間保住受光面，並維持採掘。'),s('reserve','儲能避暴停工','cell',[80,35,65],'壞天氣優先停工保電；平靜時開加速班。')]},
 {body:'ember',region:'heat',site:'赤晝熔崖',lat:4,lon:88,limit:'須在地面以科學感測器量測受熱岩盤。',instrument:'sensor',result:'熱循環岩層圖',strategies:[s('radiator','展開散熱器','sensor',[145,105,45],'白日散熱，維持全天正常採掘。'),s('night','轉夜班','cell',[55,25,35],'白晝停工，夜間加速採掘，保留電池給住艙。')]},
 {body:'skip',region:'rock',site:'碎脊雙峰鞍部',lat:20,lon:138,limit:'微重力實地測繪須有地下雷達與地面站。',instrument:'radar',result:'微重力錨定剪力表',strategies:[s('anchor','鑽入式地錨','drill',[155,95,22],'貼地作業改善微重力採冰及加工量。'),s('tow','軌道拖運纜車','dock',[95,60,65],'運抵對接口後設置纜車，擴大有效供料範圍。')]},
 {body:'mist',region:'pressure',site:'霧海高壓勘測柱',lat:-18,lon:47,limit:'需接入氣球或具指令艙的無人裝備，不能用單純載人壓力艙代替。',instrument:'probe',result:'高壓垂直氣柱',strategies:[s('float','浮空平台','balloon',[160,55,74],'用浮吊與採集線抵消濃霧中的產能損失。'),s('remote','無人採集','probe',[85,40,105],'無人艙遙控採集；不必把住艙送入高壓層。')]},
 {body:'rime',region:'ice',site:'霜月藍裂谷',lat:42,lon:-38,limit:'帶採冰機到冰層上的地面站。',instrument:'drill',result:'深層冰芯年表',strategies:[s('auger','冰芯鑽套','drill',[190,55,30],'以實際採冰機支撐連續採掘。'),s('pulse','雷達分段採樣','radar',[70,45,80],'以地質雷達避開硬冰，採量較小、研究較快。')]},
 {body:'veil',region:'ocean',site:'紗月潮岸潛標',lat:-10,lon:-10,limit:'需有科學儀器、接近實際湖面的地面站，使用繫索潛標。',instrument:'sensor',result:'湖底甲烷分層圖',strategies:[s('sonde','繫纜潛標','sensor',[95,50,80],'從岸站放下潛標，加快研究。'),s('sub','無人潛航艙','probe',[195,90,55],'從站點回收水下資源，提高採掘。')]},
 {body:'ring',region:'radiation',site:'環冠內輻射帶軌道站',lat:0,lon:0,limit:'巨行星無地表，必須在軌道站以磁場等科學儀器觀測。',instrument:'sensor',result:'輻射帶暴露譜',strategies:[s('shield','屏蔽實驗艙','lab',[160,90,45],'輻射峰值時仍能維持研究。'),s('robot','無人輻射探針','probe',[95,35,75],'以可交換探針取代直曝人員，提升研究效率。')]},
 {body:'dusk',region:'terminator',site:'陰晴晨昏稜脊',lat:32,lon:89,limit:'在稜脊附近的地面站備妥太陽能板，記錄跨日照度。',instrument:'solar',result:'晨昏供電走廊',strategies:[s('ridge','長纜接高地板','solar',[220,35,20],'向高地板輸電取光。'),s('buffer','緩衝電力排班','cell',[90,35,45],'低日照時採掘停工，晴窗加速。')]},
 {body:'lamp',region:'deep',site:'遠燈星際靜聽場',lat:25,lon:124,limit:'遠日站不能只帶一般住艙；需非太陽電源。',instrument:'isotope',result:'深空背景能譜',strategies:[s('isotope','同位素供電','isotope',[95,110,65],'增加 0.28 固定電源，長夜持續工作。'),s('sleep','休眠遙測','probe',[55,30,65],'弱光時降低採集負載，以間歇遙測加快研究。')]}
];
const gname:Record<Gear,string>={solar:'太陽能板',isotope:'同位素發電機',radar:'地下雷達',cell:'蓄電池',sensor:'科學感測器',balloon:'浮空氣球',probe:'無人指令艙',dock:'對接口',lab:'實驗艙',drill:'採冰機'};
export const gearName=(g:Gear)=>gname[g];
export function gearOf(M:Vessel[]){const g=new Set<Gear>();
 for(const v of M)for(const {def:d} of v.aero.insts){
  if(d.sun)g.add('solar');if(d.gen)g.add('isotope');if(d.id==='gpr')g.add('radar');if(d.bat)g.add('cell');
  if(d.sci||d.id==='cam')g.add('sensor');if(d.lift)g.add('balloon');if(d.command&&!d.crew)g.add('probe');if(d.dock)g.add('dock');if(d.lab)g.add('lab');if(d.mine)g.add('drill');
 }return g}
type Dir=[number,number,number];
function unit(lat:number,lon:number):Dir{const y=lat*Math.PI/180,a=lon*Math.PI/180;return [Math.cos(y)*Math.cos(a),Math.sin(y),Math.cos(y)*Math.sin(a)]}
const fixed=new Map<string,Dir>();
export function fieldDirection(f:Field):Dir{
 if(!fixed.has(f.body)){let v=unit(f.lat,f.lon);
  // Pick a real lake, not a text label on a hill. The radius around the buoy includes shore.
  if(f.region==='ocean'){const B=BODY[f.body];outer:for(let a=-78;a<=78;a+=4)for(let k=-178;k<180;k+=4){const q=unit(a,k);if(B.height(new Vector3(...q))<-3){v=q;break outer}}}
  fixed.set(f.body,v)}
 return [...fixed.get(f.body)!]
}
export function fieldFor(body:string){return fields.find(f=>f.body===body)}
function solar(body:string,dir:Dir,t:number){const B=BODY[body];const u=new Vector3(...dir).applyAxisAngle(new Vector3(0,1,0),B.spin*t+B.phase);return u.dot(SUN.pos(t,new Vector3()).sub(B.pos(t,new Vector3())).normalize())}
export function siteConditions(body:string,dir:Dir,t:number,seed:number){
 const f=fieldFor(body),B=BODY[body];if(!f||!B)return null;
 const air=airAt(B,new Vector3(...dir),t,seed),up=solar(body,dir,t);
 const q=f.region==='dust'?air.dust:f.region==='heat'?Math.max(0,up):f.region==='polar'||f.region==='terminator'?(up<=0?1:.2):f.region==='radiation'?.5+.5*Math.sin(2*Math.PI*t/(3*DAY)+seed%23):f.region==='rock'?.68:f.region==='pressure'?.78:f.region==='ice'?.62:f.region==='deep'?.85:.55;
 return {risk:q,up,air:air.name,detail:f.region==='dust'?air.name:f.region==='heat'?(up>0?'烈日':'夜間冷卻'):f.region==='polar'||f.region==='terminator'?(up>0?'有日照':'地平線下'):f.region==='radiation'?(q>.65?'輻射峰值':'輻射低谷'):f.region==='rock'?'低重力錨定':f.region==='ice'?'深冰層':f.region==='pressure'?'高壓氣層':f.region==='deep'?'微弱日照':'湖底作業'};
}
export function frontierForecast(body:string,dir:Dir,t:number,seed:number){return [0,1,2,3].map(day=>({day,c:siteConditions(body,dir,t+day*DAY,seed)}))}
export type JobKind='light'|'blackout'|'reroute'|'rescue'|'build'|'follow'|'refit';
type Job={k:JobKind;from:number;progress:number;shipments:Record<string,[number,number]>;existing:number[];cases:string[];nextGear?:Gear};
export interface FrontierState{owned:string[];selected?:string;installedAt?:number;research:number;discovery?:{at:number;result:string};job?:Job;receipts:Partial<Record<JobKind,number>>;skip?:number}
type Station=Base&{frontier?:FrontierState};
const state=(b:Station)=>b.frontier??={owned:[],research:0,receipts:{}};
export function fieldDistance(b:Pick<Base,'body'|'dir'|'air'>){const f=fieldFor(b.body);if(!f)return Infinity;if(f.region==='radiation')return b.air?0:Infinity;
 return b.air?Infinity:new Vector3(...fieldDirection(f)).angleTo(new Vector3(...b.dir))*BODY[b.body].radius}
export function fieldRadius(body:string){return Math.max(800,Math.min(18000,BODY[body].radius*.055))}
export function fitReason(b:Station,M:Vessel[],id:string){const f=fieldFor(b.body),p=f?.strategies.find(x=>x.id===id);
 if(!p)return '不適用此環境';if(b.air!== (f!.region==='radiation'))return b.air?'此方案需設於地表站':'巨行星方案需要軌道站';
 if(b.frontier?.owned.includes(id))return '';
 if(!gearOf(M).has(p.gear))return '接入載具須有'+gearName(p.gear);
 if(!b.plant||p.cost.some((v,i)=>!Number.isFinite(b.plant!.kg[i])||b.plant!.kg[i]<v))return '本站建材不足';return ''}
export function fitFrontier(b:Station,M:Vessel[],id:string,t=b.t||0){const why=fitReason(b,M,id);if(why)return why;
 const st=state(b),p=fieldFor(b.body)!.strategies.find(x=>x.id===id)!;
 if(!st.owned.includes(id)){p.cost.forEach((n,i)=>b.plant!.kg[i]-=n);st.owned.push(id)}if(st.selected!==id||st.installedAt===undefined)st.installedAt=t;st.selected=id;return ''}
/** No retroactive penalty for an untouched old outpost. Unfunded plans never alter the tick. */
export function frontierRates(b:Station,t:number,seed:number){const base={solarFloor:0,generator:0,extraction:1,labRate:1};
 const st=b.frontier,id=st?.selected;if(!st||!id||t<(st.installedAt??0)||!st.owned.includes(id)||!fieldFor(b.body)?.strategies.some(x=>x.id===id))return base;
 const c=siteConditions(b.body,b.dir,t,seed)!;
 switch(id){case 'ridge':{const a=.08,co=Math.cos(a),si=Math.sin(a),[x,y,z]=b.dir;const slopeUp=solar(b.body,[co*x-si*z,y,si*x+co*z],t);base.solarFloor=.82*Math.max(0,slopeUp);break}
 case 'isotope':base.generator=.28;break;
 case 'cover':base.solarFloor=c.up>0?Math.max(0,Math.min(1,c.up*2+.2))*(1-.22*c.risk):0;base.extraction=1.1;break;
 case 'reserve':case 'buffer':base.extraction=c.risk>.55?0:1.5;break;case 'night':base.extraction=c.up>0?0:2;break;
 case 'radiator':base.extraction=1.18;break;case 'anchor':base.extraction=1.42;break;case 'tow':base.extraction=1.25;base.labRate=1.08;break;
 case 'float':base.extraction=1.24;base.labRate=1.15;break;case 'remote':base.extraction=1.33;break;
 case 'auger':case 'sub':base.extraction=1.38;break;case 'pulse':base.extraction=1.12;base.labRate=1.27;break;case 'sonde':case 'robot':base.labRate=1.36;break;
 case 'shield':base.labRate=1.18+.18*c.risk;break;case 'sleep':base.extraction=c.up<0?0:1.15;base.labRate=1.28;break}
 if(st.discovery)base.labRate+=.06;
 return base
}
export const jobInfo:Record<JobKind,[string,string,string]>={light:['限重補給','單一來源的一班實收 1–250 kg 建材。','設定少量貨物而非清空庫存。'],blackout:['極夜保電','在暗側維持通訊與供電達半個遊戲日。','選擇獨立電源或排班保留電池。'],reroute:['缺料改線','讓不同於既有主線的另一個來源實際交貨。','改送一班次，或改派來源站。'],rescue:['救援接應','接案後將本天體的一宗遇險船員實際救回。','改帶救援席位或會合接駁。'],build:['聯合建站','在有外來建材實收的本站，驗收一幢新建完工建物。','派工並調運建材，不把預約視為落成。'],follow:['沿用本站設備做校準','不換現有設備，通訊與工作電源維持六個遊戲小時。','沿用已驗收的設計，記錄第二段測線。'],refit:['改裝異構儀器','接案後將預告的缺件裝到接入船，再保持通訊觀測半個遊戲日。','另帶指定儀器、改裝或接入第二艘船。']};
export const missingGear=(M:Vessel[]):Gear|undefined=>{const have=gearOf(M);return (['radar','isotope','drill','lab','sensor','balloon','dock','solar','probe','cell'] as Gear[]).find(g=>!have.has(g))};
const delivered=(b:Base):Record<string,[number,number]>=>Object.fromEntries(Object.entries(b.plant?.receivedFrom??{}).map(([id,r])=>[id,[r.n,r.kg]]));
const finished=(b:Base)=>b.town?.lots.filter(l=>!l.left&&l.k!==0).map(l=>l.id)??[];
export function availableJobs(b:Station,M:Vessel[],cases:Case[],opts:{freight?:boolean}={}):JobKind[]{if(!M.length||!fieldFor(b.body))return [];
 const f=fieldFor(b.body)!,g=gearOf(M),freight=!!opts.freight||!!Object.keys(delivered(b)).length;
 const eligible:JobKind[]=[];if(Object.keys(b.frontier?.receipts??{}).length){eligible.push('follow');if(missingGear(M))eligible.push('refit')}if(freight)eligible.push('light');if(['polar','terminator','deep'].includes(f.region)&&(g.has('isotope')||g.has('cell')))eligible.push('blackout');
 if(freight&&Object.keys(delivered(b)).length)eligible.push('reroute');if(M.some(v=>v.seats>0)&&cases.some(c=>c.body===b.body&&['help','found','part','aboard'].includes(c.state)))eligible.push('rescue');
 if(b.town&&freight)eligible.push('build');return eligible.filter(k=>b.frontier?.receipts[k]===undefined)}
export function startFrontierJob(b:Station,M:Vessel[],cases:Case[],k:string,t:number,freight=false){if(!availableJobs(b,M,cases,{freight}).includes(k as JobKind))return '未發現可達目標、缺少設備或已交付';const st=state(b);if(st.job)return '已有進行中的委託';st.job={k:k as JobKind,from:t,progress:0,...(k==='refit'?{nextGear:missingGear(M)}:{}),shipments:delivered(b),existing:finished(b),cases:cases.filter(c=>c.body===b.body&&['help','found','part','aboard'].includes(c.state)).map(c=>c.id)};return ''}
export function skipFrontier(b:Station){const st=state(b);delete st.job;st.skip=(st.skip??0)+1}
export function checkFrontierJob(b:Station,t:number,cases:Case[]=[]){const st=b.frontier,j=st?.job;if(!st||!j||t<j.from)return false;
 const entries=Object.entries(delivered(b)),deltas=entries.map(([id,[n,kg]])=>({id,n:n-(j.shipments[id]?.[0]??0),kg:kg-(j.shipments[id]?.[1]??0)}));
 const deliveredAny=deltas.some(q=>q.n>0&&q.kg>0),primary=Object.entries(j.shipments).sort((a,c)=>c[1][1]-a[1][1]||a[0].localeCompare(c[0]))[0]?.[0];
 const ok=j.k==='follow'?j.progress>=DAY/4-1e-6:j.k==='refit'?j.progress>=DAY/2-1e-6:j.k==='light'?deltas.some(q=>q.n===1&&q.kg>0&&q.kg<=250):j.k==='blackout'?j.progress>=DAY*.5-1e-6:j.k==='reroute'?!!primary&&deltas.some(q=>q.id!==primary&&q.n>0&&q.kg>0):j.k==='build'?deliveredAny&&finished(b).some(id=>!j.existing.includes(id)):cases.some(c=>j.cases.includes(c.id)&&c.state==='safe'&&!!c.back?.length);
 if(!ok)return false;st.receipts[j.k]=t;b.log.push([t,'完成環境委託：'+jobInfo[j.k][0]]);delete st.job;return true}
/** Call once per monotonic station interval with its actual power/communication result. */
export function advanceFrontier(b:Station,M:Vessel[],h:number,online:boolean,mid:number,seed:number,cases:Case[]=[]){const st=b.frontier;if(!st||!(h>0)||!Number.isFinite(h))return;const f=fieldFor(b.body);if(!f)return;
 const after=(start:number)=>Math.max(0, Math.min(h,mid+h/2-start));
 if(online&&(st.job?.k==='follow'||(st.job?.k==='refit'&&st.job.nextGear&&gearOf(M).has(st.job.nextGear))))st.job.progress+=after(st.job.from);
 if(online&&st.job?.k==='blackout'&&solar(b.body,b.dir,mid)<=0)st.job.progress+=after(st.job.from);
 if(online&&!st.discovery&&st.selected&&st.owned.includes(st.selected)&&fieldDistance(b)<=fieldRadius(b.body)){
 const g=gearOf(M);if(g.has(f.instrument)||(f.region==='pressure'&&g.has('balloon'))){st.research=Math.min(DAY,st.research+after(st.installedAt??0)*frontierRates(b,mid,seed).labRate);if(st.research>=DAY-1e-6){st.discovery={at:mid+h/2,result:f.result};b.log.push([st.discovery.at,'取得野外研究成果：'+f.result])}}}
 checkFrontierJob(b,mid+h/2,cases)
}
