import {advanceCivicFits,planCivic,settleCivic,trainingBonus,researchBonus,shelterDiscount,type CivicFit} from './civic-uses.ts';
import {router,type Gate} from './belt-control.ts';
import {applyBackups} from './crew-duty.ts';
import {recordBuild,commission,salvage} from './construction.ts';
import {surfaceWater} from './icecamp.ts';import {advanceRefinery,refineryMass,refineryCollision,type Refinery,type RefineryContext} from './refinery.ts';
import {advanceTraffic,workQueue} from './traffic.ts';
/** 地表聚落。與飛船共用建材，居民另有獨立的床位、糧倉和工作紀錄。 */
export type Point={x:number,z:number}
export const catalog=[
 ['接駁站',0,0,0,0,0,'貨箱、30 份口糧與集合點'],
 ['展翼電站',180,30,20,1,-6,'依日照供 0 至 14，內建儲能 21。平均模式固定供 6'],
 ['居住艙',400,100,50,2,1,'提供 2 張床，優先供電'],
 ['融冰井',200,65,30,1,1,'每日淨水 200 kg，富冰區第一座運轉井額外取水'],
 ['水耕溫室',400,100,50,2,2,'每天用水 100 kg，收成 1 份'],
 ['地質觀測室',500,200,100,3,2,'每位研究員每天 1 筆樣本'],
 ['穀倉',100,20,10,1,0,'增加 60 份庫容'],
 ['循環艙',450,150,500,3,2,'供四座溫室，耗水降至 70 kg'],
 ['觀景食堂',320,90,50,2,1,'居民共餐、接待遠方來客'],
 ['信標塔',180,100,90,2,1,'向暖汐寄出研究成果'],
 ['垂直農場',1400,450,300,4,6,'每日 4 份，佔用四格循環額度'],
 ['材料回收場',650,220,100,3,3,'每區每日一批 24／6／2 kg，同區共用礦量'],
 ['儲能櫃',240,85,65,2,0,'充電後最多保留 36 單位日，停電時自動放電'],
 ['同位素電源',670,240,180,3,-3,'無日照仍穩定供電 3，含散熱器'],
 ['機動工程庫',580,190,125,3,2,'供第二輛車並行施工。每站限一座，第二工地才耗電'],
 ['冰水電解站',620,240,160,3,4,'每日以 200 kg 餘水製 150 kg 推進劑，優先保留灌溉及 400 kg 備水'],
 ['低溫燃料槽',460,120,60,2,0,'容量 5 噸。燃料管接通接駁站後可供外站飛船加油'],
 ['冷藏分倉',260,80,45,2,1,'存放 40 份密封糧。輸送帶每日可雙向調度最多 10 份，斷電封存'],
 ['太空學院',520,170,120,3,2,'優先承接師生實習，釋出觀測室。當地幼貓在此上課'],
 ['聚落診所',470,160,105,3,2,'家庭健康檢查，成熟聚落可選擇自然成長'],
 ['摺疊微電站',100,20,10,1,-1,'小型一車日。每份正午日照供 1，夜間零；請另外接儲能'],
 ['重型貨運坪',1200,400,200,7,2,'七工程車日，運作時貨車裝卸節省固定航耗，但不增加載重'],
 ['電磁貨運軌',3500,2000,1200,7,2,'低重力地面出站限定。前方淨空、有儲能脈衝及軌道收貨碼頭才可節省上行航耗'],
 ['大氣分離塔',400,100,50,3,2,'標準三工程車日。分離有大氣天體的原料，接入採集器及製油設備後可製推進劑；深空與無大氣地點無效'],
 ['集體宿舍',1400,360,180,7,4,'八床、四單位維生負載；實際接人前不增加人口'],
 ['公寓模組',4200,1080,540,12,12,'二十四床、十二單位維生。可維持空置或邀請居民'],
 ['十人循環農區',4500,1500,900,12,19,'十份／日：農場 15 電＋回收 4 電。先注水 1000 kg、每份補 20 kg，接通大淨水組；縮減規模可退回實際循環水'],
 ['十井採冰群',2000,650,300,10,20,'同一區額定冰源最多供一井群；滿載每日 2000 kg 冰，需管線通水'],
 ['大型淨水組',1200,400,200,7,5,'每日處理 2000 kg 給已連接大型農區；無電時不將未處理的冰計為灌溉水'],
 ['中央糧庫',5000,1000,500,12,0,'封閉儲糧 3000 份，不增加食物或住民'],
 ['大型調節水槽',1500,450,180,7,0,'額外 10000 kg 的實物水緩衝；拆除前先清出超出部分'],
 ['十聯展翼電陣',1800,300,200,10,-60,'十套展翼電站合併操作；同日照總發電、儲能與總價均為單機十倍'],
 ['十聯儲能陣',2400,850,650,12,0,'十套儲能櫃合併，僅以實際剩餘發電充電，儲能 360'],
] as const
export type Lot=Point&{civic?:CivicFit;build?:import('./construction.ts').BuildState;paid?:number[];chambers?:boolean;prefab?:boolean;k:number,r:number,id:number,left:number,hold?:boolean,priority?:number,fuel?:number,rations?:number,drain?:boolean,loopWater?:number;charge?:number,nightStop?:boolean,sent?:number}
export type Cat={applicant?:string;returnTicket?:boolean;locked?:boolean,born?:number,name:string,role:number,id:number,training?:number[],diploma?:Record<number,{day:number,mentor:string}>}
export type Passage={id:string,from:string,to:string};
export type Shipment={id:number,k:number,kg:number,mode:'rover'|'helper'|'save'|'fetch'|'belt'|'food'|'ore'}
export function crates(amount:number){
 return Array.from({length:Math.ceil(amount/250)},(_,i)=>Math.min(250,amount-i*250))
}
export type Town={
 pantry?:import('./pantry-network.ts').Pantry;
 intlDuty?:number[];siteG?:number;airFeed?:boolean;
 beltGates?:Record<number,Gate>;
 portVisit?:{day:number;kind:number;cargoKg:number;dock?:number};
 fieldPump?:number;
 dutyBackups?:Record<number,number>;
 refinery?:Refinery;surfaceMelter?:{sample:[number,number,number];enabled:boolean};
 tourPlan?:{id:import('./services.ts').Itinerary;tier:number};
 traffic?:import('./traffic.ts').TrafficState;
 transfers?:import('./migration.ts').PassengerTrip[];
 findings?:number[];crop?:boolean;
 prefabs?:Record<number,number>;
 radius?:number; landYears?:{radius:number;day:number}[];
 service?:import('./services.ts').Service; serviceHistory?:import('./services.ts').Receipt[];
 centuryDays?:number;migration?:{id:string;from:string;to:string;who:string;day:number};
 awards?:Record<number,{day:number,who:string}>,darkDays?:number,villageDays?:number,
 manifest?:Shipment[],
 lesson?:{teacher:number,student:number,role:number},target?:number,nursery?:number,pumped?:number,ignoreRisk?:boolean,sun?:number,dug?:Record<number,number>,heights?:number[],seed?:number,fuelLines?:Point[],pipes?:Point[],cables?:Point[],belts?:Point[],sections?:number,kits?:{fuelLines?:number,pipes?:number,cables?:number},packed?:number,lots:Lot[],cats:Cat[],serial:number,age:number,food:number,water:number,
 notes:number,streak:number,yield:number,ending:number,chapter:number,
 roster?:boolean,priorityRole?:number,settlers?:number,foodDays?:number,backlog?:number[],upgrades?:string[],waiting?:{origin:string,passenger:Cat,passage?:Passage},incoming?:{passage?:Passage,left:number,kind:number,origin:string,passenger?:Cat},outbound?:number,flight?:{passage?:Passage,left:number,kind:number,creditUsed?:number[],deposit?:number,origin?:string,passenger?:Cat},history:string[],focus:number,
 study:number,projects?:number[],topic?:number,auto?:boolean,visitor?:number,replay?:number,souvenirs?:number[],activities?:number,seen?:boolean,visits:number,blackout:number
}
export const milestones=[
 ['第一張證書','培訓一名住民','今天帶回來的不是礦石。證書右下角有兩個爪印，一個是老師的，另一個把日期蓋住了。'],
 ['無日出的早晨','連續三個零日照日，兩名住民仍能自給','第三個早晨，窗外還是黑的。廚房把今天的第一片新葉放在窗邊，讓它代替太陽。'],
 ['第十把椅子','至少十名住民連續自給 30 日','我們把晚餐分成了三輪。等最後一桌吃完，第一桌的孩子寄來一幅畫，十雙耳朵都擠在同一扇窗裡。'],
 ['一整年的餐桌','至少兩人連續自給 382 日','去年的今天，我們拆開最後一包種子。今天，我們把下一年的種子交給剛到的鄰居。'],
 ['回程郵袋','收齊三團訪客的紀念品','日記本裡夾了一張菜單、一張岩芯拓片，還有一滴在玻璃片間結成星形的冰。'],
 ['第五年的晚餐','百位住民連續自給五年','第五次收完年末的穀物，他們換下了第一張已經褪色的收成表。'],
 ['一千扇亮窗','千名實際居民同日在站，食宿與收成充足','從軌道上看，這次已經不能把燈火數完。'],
 ['異鄉的第一把鑰匙','首位跨天體移民實際抵達並入住','他從另一顆星球帶來的行李很輕，裡面有一把用不到的舊鑰匙。']
] as const
export function progress(t:Town){
 return [Math.max(0,...t.cats.flatMap(a=>a.training??[]))+'/5 課日',(t.darkDays??0)+'/3 日',(t.villageDays??0)+'/30 日',t.streak+'/382 日',(t.souvenirs?.length??0)+'/3 件',(t.centuryDays??0)+'/1910 日',t.cats.length+'/1000 人',t.migration?'已入住':'等待抵達']
}
function award(t:Town,i:number,who=''){
 const list=t.awards??={}
 if(list[i])return
 list[i]={day:t.age,who}
 log(t,'收到紀念章「'+milestones[i][0]+'」 · 到來信頁閱讀')
}
export const roles=['農藝師','研究員','工程師','醫師','物流員','教師','地質師','飛行員','接待員','探險家']
export const jobInfo=['灌溉節水 10%','在觀測室記錄樣本','每人加速一處工程 50%','診所正常時家庭計畫每三日多一天進度','冷藏倉調度增至每天 15 份','學院輔導每三日多一課時','回收場運作時可協助研究岩芯','站間轉運節省 10% 委託費','有活動時每三日可加辦一次導覽','融冰井運作時可協助研究冰樣']
export const hasDuty=(t:Town,role:number)=>t.cats.some(c=>c.role===role&&!inClass(t,c.id))
export const adultDays=764
export const minor=(t:Town,a:{born?:number})=>a.born!==undefined&&t.age-a.born<adultDays
export function family(t:Town,c=capacity(t)){
 const n=t.cats.length
 if(!t.target)return '尚未啟用'
 if(n>=t.target)return '已達人口目標'
 if(!t.ending||t.streak<30||t.cats.filter(a=>a.role>=0&&!inClass(t,a.id)).length<2)return '需收到回信、兩名在職居民和連續自給 30 日'
 if(!c.at(19).length||!c.at(18).length)return '需學院和診所正常供電'
 if(t.flight||t.waiting||t.incoming?.passenger||t.visitor)return '等候接駁或旅客返程'
 if(c.beds<=n)return '需再一張通電床位'
 if(t.food<7*(n+1))return '需主倉存糧 '+(7*(n+1))+' 份'
 if(capacity({...t,food:0}).grown<n+1)return '需每日可供 '+(n+1)+' 份糧食'
 return ''
}
export const inClass=(t:Town,id:number)=>t.lesson?.teacher===id||t.lesson?.student===id
const staff=(t:Town,role:number)=>t.cats.filter(c=>!inClass(t,c.id)&&!t.intlDuty?.includes(c.id)&&c.role===role)
const specialist=(t:Town,role:number)=>staff(t,role).some(c=>c.diploma?.[role])
export function enroll(t:Town,teacher:number,student:number){
 if(t.lesson)return '請先暫停本期課程'
 const c=capacity(t)
 if(!t.study||!c.at(5).length&&!c.at(18).length)return '需完成地層圖並有運作中的學院或觀測室'
 const a=t.cats.find(c=>c.id===teacher),b=t.cats.find(c=>c.id===student)
 if(!a||!b||a.role<0||minor(t,b)||a===b||b.diploma?.[a.role])return '請選另一名尚未取得此證書的住民'
 t.lesson={teacher,student,role:a.role}
 log(t,a.name+' 指導 '+b.name+' · '+roles[a.role])
 return ''
}
export function pauseLesson(t:Town){
 if(t.lesson){delete t.lesson;log(t,'停課，已完成的課時保留在學員名下')}
}
export const createTown=(seed?:number):Town=>({...(seed===undefined?{}:{seed}),lots:[{k:0,id:0,x:0,z:0,r:0,left:0}],cats:[],serial:1,age:0,food:0,water:0,notes:0,streak:0,yield:0,ending:0,chapter:0,history:[],focus:0,study:0,visits:0,blackout:0})
export const door=(l:Lot)=>{
 const dx=[0,1,0,-1][l.r],dz=[1,0,-1,0][l.r]
 const edge=(v:number,d:number)=>d?d*Math.ceil(d*v+1.8-1e-8):Math.round(v)
 return {x:edge(l.x,dx),z:edge(l.z,dz)}
}
const covers=(l:Lot,p:Point)=>Math.abs(l.x-p.x)<1.79999&&Math.abs(l.z-p.z)<1.79999
function footprint(lots:Lot[]){
 const blocked=new Set<number>()
 for(const l of lots)for(let x=Math.ceil(l.x-1.8);x<=l.x+1.8;x++)for(let z=Math.ceil(l.z-1.8);z<=l.z+1.8;z++)
  if(covers(l,{x,z}))blocked.add(key({x,z}))
 return blocked
}

// 3 m service cells. Old towns retain a level pad. Survey relief is local to this site.
export const radiusOf=(t:Town)=>[16,32,48,64,80,96].includes(t.radius??0)?t.radius!:16;
export function annexCost(t:Town){const n=radiusOf(t)/16;return [600*n,180*n,75*n];}
export function annex(t:Town,kg:number[],terrain?:(x:number,z:number)=>number){
 const r=radiusOf(t),next=r+16;if(r>=96)return '已達本站勘測範圍';const cost=annexCost(t);
 if(kg.length!==3||kg.some((n,i)=>!Number.isFinite(n)||n<cost[i]))return '擴建建材不足';
 if(t.heights&&!terrain)return '需要原站現地地形測量';
 if(t.heights&&terrain){const h:number[]=[];for(let z=-next;z<=next;z++)for(let x=-next;x<=next;x++)h.push(Math.abs(x)<=r&&Math.abs(z)<=r?t.heights[(z+r)*(r*2+1)+x+r]:terrain(x,z));if(!h.every(Number.isFinite))return '測量資料不完整';t.heights=h;}
 cost.forEach((v,i)=>kg[i]-=v);t.radius=next;(t.landYears??=[]).push({radius:next,day:t.age});return '';
}
export function relief(t:Town,x:number,z:number){
 if(t.heights){
  const r=radiusOf(t),w=r*2+1,u=Math.max(0,Math.min(w-1,x+r)),v=Math.max(0,Math.min(w-1,z+r))
  const i=Math.min(w-2,Math.floor(u)),j=Math.min(w-2,Math.floor(v))
  const at=(n:number)=>t.heights![n]*(1-u+i)+t.heights![n+1]*(u-i)
  return at(j*w+i)*(1-v+j)+at((j+1)*w+i)*(v-j)
 }
 if(t.seed===undefined)return 0
 const f=Math.min(1,Math.max(0,(Math.max(Math.abs(x),Math.abs(z))-6)/4))
 const a=t.seed%997
 return f*f*(3-2*f)*(.54*Math.sin(.49*x+a)*Math.cos(.36*z-a)+.28*Math.sin(.66*z+.23*x+a))
}
export function survey(t:Town,l:Lot){
 let low=Infinity,high=-Infinity
 for(const dx of [-1.25,0,1.25])for(const dz of [-1.25,0,1.25]){
  const h=relief(t,l.x+dx,l.z+dz)
  low=Math.min(low,h);high=Math.max(high,h)
 }
 return {base:high,slope:Math.atan((high-low)/2.5)*180/Math.PI}
}
// A site has nine independently surveyed seams. Moving a plant cannot refill one.
export function deposit(t:Town,p:Point){
 const zone=(n:number)=>n< -4.5?0:n>4.5?2:1
 const x=zone(p.x),z=zone(p.z),id=x+z*3
 const n=(t.seed??0)+Math.round(relief(t,(x-1)*9,(z-1)*9)*300)+id*43
 const initial=56+Math.abs(n%41)
 const bonusIce=t.sun===undefined?0:Math.abs(n%3)*50
 return {bonusIce,id,label:'ABC'[x]+(z+1),initial,left:Math.max(0,initial-(t.dug?.[id]??0))}
}
export const oreBonus=(t:Town)=>1+(t.projects?.includes(2)?.25:0)+(['metalT','plantT'].filter(x=>t.upgrades?.includes(x)).length*.125)
export function mining(t:Town,sites:Lot[],room:number){
 const used=new Set<number>(),working:Lot[]=[]
 const bonus=oreBonus(t)
 for(const site of sites){
  const d=deposit(t,site)
  if(!d.left||used.has(d.id)||room<32*bonus)continue
  room-=32*bonus;used.add(d.id);working.push(site)
 }
 return {working,bonus}
}
export const wet=(l:Lot)=>[3,4,7,10,15,26,27,28,30].includes(l.k)
export type Network='pipes'|'cables'|'belts'|'fuelLines'
export const needsLine=(l:Lot,kind:Network)=>kind==='fuelLines'?l.k===15||l.k===16:kind==='belts'?!!l.left||[4,10,11,17].includes(l.k):kind==='pipes'?wet(l):l.k===12||l.k===32||catalog[l.k][5]!==0
export function autoLines(t:Town,kind:Network='pipes'){
 const cells=new Map<number,Point>()
 for(const l of t.lots)if(needsLine(l,kind))for(const p of route(t.lots,door(t.lots[0]),door(l),radiusOf(t)))cells.set(key(p),p)
 return [...cells.values()]
}
export const beltPrice=[6,2,1] as const
export const prices={fuelLines:[4,2,1],belts:beltPrice,pipes:[3,1,0],cables:[2,0,1]} as const
export const owned=(t:Town,kind:Network)=>Math.max(t[kind]?.length??0,(kind==='belts'?t.sections:t.kits?.[kind])??0)
export function equip(t:Town,kg:number[],cells:Point[],kind:Network='belts'){
 const next=[...new Map(cells.map(p=>[key(p),p])).values()]
 if(next.some(p=>!inside(p,radiusOf(t))||![p.x,p.z].every(Number.isInteger)||t.lots.some(l=>covers(l,p))))return '線路不得穿過地基或站界'
 const stock=owned(t,kind),add=Math.max(0,next.length-stock),price=prices[kind]
 if(add&&price.some((v,i)=>v&&!(kg[i]>=v*add)))return '尚需 '+add+' 節，金屬／合金／電子 '+price.map(v=>v*add).join('／')+' kg'
 if(add)price.forEach((v,i)=>{if(v)kg[i]-=v*add})
 if(kind==='belts')t.sections=stock+add
 else (t.kits??={})[kind]=stock+add
 t[kind]=next
 return ''
}
export const cargoMass=(l:Lot)=>{const d=catalog[l.k];return l.paid?.reduce((a,n)=>a+n,0)??(d[1]+d[2]+d[3])}
export const queue=(t:Town)=>t.lots.filter(l=>l.left>0&&!l.hold).sort((a,b)=>(b.priority??0)-(a.priority??0))
export function prioritize(t:Town,l:Lot){
 if(!l.left||!t.lots.includes(l))return
 l.priority=1+Math.max(0,...t.lots.map(x=>x.priority??0))
 l.hold=false
}
export function conveyor(t:Town,room=60000){
 const parent=new Map<number,Point>(),paths=new Map<number,Point[]>()
 const loads:{lot:Lot,kg:number,inbound:boolean}[]=[]
 let left=2000;const ctl=router(t);
 if(t.belts?.length){
  const nodes=new Set(t.belts.map(key)),head=door(t.lots[0]),q:Point[]=[]
  if(nodes.has(key(head))){q.push(head);parent.set(key(head),head)}
  for(let i=0;i<q.length;i++){
   const p=q[i],{x,z}=p
   for(const n of [{x:x+1,z},{x:x-1,z},{x,z:z+1},{x,z:z-1}]){
    const id=key(n)
    if(nodes.has(id)&&!parent.has(id)){parent.set(id,p);q.push(n)}
   }
  }
  const c=capacity(t)
  for(const l of [...queue(t),...t.lots.filter(a=>!a.left)]){
   if(!needsLine(l,'belts'))continue
   const p=door(l)
   if(!parent.has(key(p)))continue
   const path=[p]
   while(key(path[0])!==key(head))path.unshift(parent.get(key(path[0]))!)
   paths.set(l.id,path)
   if(c.spare>0&&l.left&&left){
    const amount=Math.min(left,ctl.max(path,false),cargoMass(l)-(l.sent??(l.left===catalog[l.k][4]?0:cargoMass(l))))
    if(amount>0){left-=amount;ctl.add(path,amount);loads.push({lot:l,kg:amount,inbound:false})}
   }
  }
  // Package only real crops. The station has six dedicated emergency canisters.
  if(c.spare>0)for(const l of new Set(c.farms)){
   if(!paths.has(l.id))continue
   const kg=Math.min(Math.floor(Math.min(left,ctl.max(paths.get(l.id),true))/2),c.farms.filter(a=>a===l).length)*2
   if(kg){loads.push({lot:l,kg,inbound:true});ctl.add(paths.get(l.id),kg);left-=kg}
  }
  // Last-mile transfers use the same daily throughput as construction.
  let stock=t.food,free=c.store-(t.flight?.kind===2||t.incoming?.kind===2&&t.incoming.left<=1?20:0)-stock
  const target=Math.max(4,population(t)*4)
  let mode=0
  if(c.spare>0)for(const l of c.at(17)){
   if(!paths.has(l.id))continue
   const stored=l.rations??0,inbound=!!l.drain||stock<target
   if(mode&&mode!==(inbound?1:-1))continue
   const count=Math.min(hasDuty(t,4)?15:10,Math.floor(Math.min(left,ctl.max(paths.get(l.id),inbound))/2),inbound?Math.min(stored,Math.max(0,free),l.drain?40:target-stock):Math.min(stock-target,40-stored))
   if(count<=0)continue
   mode=inbound?1:-1
   loads.push({lot:l,kg:count*2,inbound});ctl.add(paths.get(l.id),count*2);left-=count*2
   stock+=mode*count;free-=mode*count
  }
  // Each powered line can clear a second shift of ore, charged against the same seam.
  const plan=mining(t,c.at(11),room),mass=32*plan.bonus
  room-=plan.working.length*mass
  if(c.spare>0)for(const l of plan.working){
   if(!paths.has(l.id)||deposit(t,l).left<2||room<mass||left<mass||ctl.max(paths.get(l.id),true)<mass)continue
   loads.push({lot:l,kg:mass,inbound:true});ctl.add(paths.get(l.id),mass);left-=mass;room-=mass
  }
 }
 return {parent,paths,loads,total:2000-left}
}

export function linePath(t:Town,a:Point,b:Point){
 if([a,b].some(p=>!inside(p,radiusOf(t))||!Number.isInteger(p.x)||!Number.isInteger(p.z)||t.lots.some(l=>covers(l,p))))return []
 return route(t.lots,a,b,radiusOf(t))
}
export function link(t:Town,a:Point,b:Point,erase=false,kind:Network='pipes',kg:number[]=[]){
 const current=t[kind]
 if(!current)return '請先啟用手動配置'
 const path=linePath(t,a,b)
 if(!path.length)return '請選站區內空地或氣閘外的接頭'
 const map=new Map(current.map(p=>[key(p),p]))
 for(const p of path)if(erase)map.delete(key(p));else map.set(key(p),{x:p.x,z:p.z})
 return equip(t,kg,[...map.values()],kind)
}
export function connected(t:Town,kind:Network='pipes'){
 const start=door(t.lots[0]),q=[start],seen=new Set<number>()
 const lines=new Set(t[kind]?.map(key))
 if(lines.has(key(start)))seen.add(key(start));else return seen
 for(let i=0;i<q.length;i++){
  const {x,z}=q[i]
  for(const p of [{x:x+1,z},{x:x-1,z},{x,z:z+1},{x,z:z-1}]){
   const k=key(p)
   if(lines.has(k)&&!seen.has(k)){seen.add(k);q.push(p)}
  }
 }
 return seen
}
export function delivery(t:Town,l:Lot){
 const d=catalog[l.k],mass=cargoMass(l)
 const distance=route(t.lots,door(t.lots[0]),door(l),radiusOf(t)).length-1
 const perDay=distance<1?0:Math.max(1,Math.min(4,Math.floor((specialist(t,2)?45:36)/distance)))
 const sent=l.sent??(l.left===d[4]?0:mass)
 return {mass,distance,perDay,sent,load:Math.min(250,mass-sent)}
}

export const key=(p:Point)=>(p.x+128)*257+p.z+128
const inside=(p:Point,r=16)=>Math.max(Math.abs(p.x),Math.abs(p.z))<r
export function route(lots:Lot[],a:Point,b:Point,r=16){
 const blocked=footprint(lots)
 if(!inside(a,r)||!inside(b,r)||![a.x,a.z,b.x,b.z].every(Number.isInteger)||blocked.has(key(a))||blocked.has(key(b)))return []
 const q=[a],prev=new Map<number,Point>();prev.set(key(a),a)
 for(let n=0;n<q.length;n++){
  const p=q[n]
  if(p.x===b.x&&p.z===b.z){
   const path=[p]
   while(path[0]!==a)path.unshift(prev.get(key(path[0]))!)
   return path
  }
  for(const d of [1,-1])for(const w of [{x:p.x+d,z:p.z},{z:p.z+d,x:p.x}]){
   const k=key(w)
   if(!inside(w,r)||blocked.has(k)||prev.has(k))continue
   q.push(w);prev.set(k,p)
  }
 }
 return []
}
export function check(t:Town,l:Lot){
 if(!catalog[l.k]||!l.k||![l.x,l.z].every(Number.isFinite)||!Number.isInteger(l.r)||!inside(door(l),radiusOf(t))||l.r<0||l.r>3||Math.max(Math.abs(l.x),Math.abs(l.z))>radiusOf(t)-3)return '超出整地範圍'
 if(l.k>=24&&t.upgrades&&!t.upgrades.includes('cityT'))return '集中設施需城市生命維持科技；既有小型聚落仍可運作';
 if(l.k===23&&(t.airFeed===false||t.upgrades&&!t.upgrades.includes('mineT')))return '分離塔需要有大氣的地表與資源採集科技';
 if(l.k===21&&t.upgrades&&!t.upgrades.includes('land2'))return '重型裝卸坪需要貨物著陸';
 if(l.k===22&&((t.siteG??0)>3||t.upgrades&&!t.upgrades.includes('massT')))return '電磁軌僅限低重力與已研究電磁貨運';
 if(refineryCollision(t,l,2))return '地基與原礦工區機位重疊';
 if(l.k===15&&t.upgrades&&!t.upgrades.includes('mineT'))return '電解設備需要就地煉油科技';
 if([15,16,18,19].includes(l.k)&&!t.study&&!([15,16].includes(l.k)&&(t.upgrades?.includes('mineT')||(t.prefabs?.[l.k]??0)>0||l.prefab)))return '請先傳回地層圖，或將無人燃料設施預製件運到本站'
 if(l.k===14&&(!t.study||t.lots.some(a=>a.k===14&&a.id!==l.id)))return '地層圖完成後可建一座機動工程庫'
 if(survey(t,l).slope>13)return '高差過大，支腳極限 13°'
 if(t.fuelLines?.some(p=>covers(l,p)))return '地基壓到燃料管，請先改道'
 if(t.belts?.some(p=>covers(l,p)))return '請先移開地基下的輸送帶'
 if(t.cables?.some(p=>covers(l,p)))return '地基壓到電纜，請先拆線改道'
 if(t.pipes?.some(p=>covers(l,p)))return '地基壓到管線，請先拆管改道'
 const lots=[...t.lots.filter(m=>m.id!==l.id),l]
 for(const m of lots)if(m!==l){
  const hit=(a:Point,b:Point,n:number)=>Math.abs(a.x-b.x)<=n&&Math.abs(a.z-b.z)<=n
  if(hit(m,l,2.99999))return '與'+catalog[m.k][0]+'重疊'
  if(covers(l,door(m))||covers(m,door(l))||hit(door(l),door(m),0))return '請保留氣閘出口'
 }
 const start=door(lots[0])
 // One flood fill is enough for every building.
 const blocked=footprint(lots)
 const need=new Set(lots.map(m=>key(door(m))));need.delete(key(start));const q=[start];blocked.add(key(start))
 for(let i=0;i<q.length&&need.size;i++){
  const p=q[i]
  for(const d of [1,-1])for(const w of [{x:p.x+d,z:p.z},{x:p.x,z:p.z+d}]){
   if(!inside(w,radiusOf(t))||blocked.has(key(w)))continue
   need.delete(key(w));blocked.add(key(w));q.push(w)
  }
 }
 if(need.size)return '這會封住回站的路'
 return ''
}
export function place(t:Town,kg:number[],l:Lot){
 const reason=check(t,l);if(reason)return reason
 const old=t.lots.find(m=>m.id===l.id)
 if(old){if(old.loopWater)return '請先拆解回收循環水或在原地繼續運作';if(old.fuel||old.rations)return '請先清空庫存再搬遷'
 if(old.sent&&old.left)return '工地已有到料，請完工後再搬遷'
 if(old.k!==l.k)return '無法更換類型';Object.assign(old,{x:l.x,z:l.z,r:l.r});return ''}
 const d=catalog[l.k]
 if((t.prefabs?.[l.k]??0)>0){t.prefabs![l.k]--;t.lots.push({...l,id:t.serial++,left:d[4],prefab:true});return '';}
 const paid=[d[1],d[2],d[3]].map((n,i)=>i===0&&t.findings?.includes(7)?Math.ceil(n*.9):n);
 if(kg.some((v,i)=>v<paid[i]))return '建材不足，可叫貨或從外站調料'
 kg.forEach((_,i)=>kg[i]-=paid[i])
 t.lots.push({...l,id:t.serial++,left:d[4],...(t.findings?.includes(7)?{paid}:{})})
 return ''
}
export const cellSize=(l:Lot)=>l.k===1?21:l.k===12?36:l.k===31?210:l.k===32?360:0
export function tanksOnline(t:Town){
 const net=connected(t,'fuelLines')
 return t.lots.filter(l=>l.k===16&&!l.left&&net.has(key(door(l))))
}
export function availableFuel(t?:Town){if(t?.fieldPump===0)return 0;
 return t?.fuelLines?.length?tanksOnline(t).reduce((sum,l)=>sum+(l.fuel??0),0):0
}
export function pump(t:Town,amount:number){
 let left=Math.min(Math.max(0,5000-(t.pumped??0)),Math.max(0,amount),availableFuel(t))
 const start=left
 for(const l of tanksOnline(t)){
  const n=Math.min(left,l.fuel??0)
  l.fuel=(l.fuel??0)-n;left-=n
 }
 t.pumped=(t.pumped??0)+start-left
 return start-left
}
export function capacity(t:Town,transit=0,dispatched=false){
 const network=t.pipes?connected(t):undefined
 const power=t.cables?connected(t,'cables'):undefined
 const dry:Lot[]=[],unwired:Lot[]=[],paused:Lot[]=[]
 const seams=new Set<number>(),idle:Lot[]=[]
 const ready=t.lots.filter(l=>{
  if(l.left||l.build?.pending)return false
  if(l.k===14&&(dispatched||queue(t).length<2)){paused.push(l);return false}
  if(t.sun===0&&l.nightStop){paused.push(l);return false}
  if(power&&needsLine(l,'cables')&&!power.has(key(door(l)))){unwired.push(l);return false}
  if(l.k===11){
   const d=deposit(t,l)
   if(!d.left||seams.has(d.id)){idle.push(l);return false}
   seams.add(d.id)
  }
  if(network&&wet(l)&&!network.has(key(door(l)))){dry.push(l);return false}
  return true
 })
 const active=ready.filter(l=>catalog[l.k][5]<=0)
 const solar=(active.filter(l=>l.k===1).length+active.filter(l=>l.k===20).length/6+active.filter(l=>l.k===31).length*10)*(t.sun??6)
 const current=solar+3*active.filter(l=>l.k===13).length
 const batteries=t.sun===undefined?[]:active.filter(l=>cellSize(l))
 const stored=batteries.reduce((s,l)=>s+(l.charge??0),0)
 const storage=batteries.reduce((s,l)=>s+cellSize(l),0)
 const gen=current+stored
 let spare=gen-transit
 const off:Lot[]=[]
 for(const k of [2,24,25,3,4,10,7,27,28,26,9,5,8,17,19,18,11,14,21,22,23])for(const l of ready)if(l.k===k){
  const load=catalog[k][5]-(l.civic?shelterDiscount(t,l):0)-(k===4&&t.sun===0&&t.findings?.includes(6)?1:0)
  if(spare>=load){spare-=load;active.push(l)}else off.push(l)
 }
 const at=(k:number)=>active.filter(l=>l.k===k)
 const beds=at(2).reduce((n,l)=>n+2+Number(!!l.chambers),0)+8*at(24).length+24*at(25).length,store=30+3000*at(29).length+at(6).length*(t.upgrades?.includes('cityT')?90:60)
 const reservedFood=t.flight?.kind===2||t.incoming?.kind===2&&t.incoming.left<=1?20:0
 const aquifers=new Set<number>()
 let flow=0
 for(const well of at(3)){
  const d=deposit(t,well)
  flow+=200+(aquifers.has(d.id)?0:d.bonusIce)
  aquifers.add(d.id)
 }
 // Grouped wells share a physical extraction zone; duplicate arrays do not duplicate the aquifer.
 const grouped=new Set<string>();for(const well of at(27)){const zone=Math.floor(well.x/6)+','+Math.floor(well.z/6);if(!grouped.has(zone)){grouped.add(zone);flow+=2000;}}
 // Irrigation can draw directly from running wells. Only overnight surplus needs a tank.
 let water=t.water+flow, grown=0;const surface=surfaceWater(t,spare);let melt=surface
 const farms:Lot[]=[]
 const slots=at(7).length*4
 const agronomists=staff(t,0).length;const largeSites=at(26),groups=Math.ceil(largeSites.length/10),limit=groups*3,special=Math.min(limit,agronomists),regular=agronomists-special;
 const cost=(t.findings?.includes(10)?.9:1)*(t.findings?.includes(5)&&t.crop? .93:1)*(network?.9:1)*(regular>0&&specialist(t,0)?.85:regular>0?.9:1)*(t.projects?.includes(1)?.9:1)
 for(const l of [...at(4),...at(10)])for(let i=0;i<(l.k===10?4:1);i++){
  const need=(grown<slots?70:100)*cost
  if(water+melt>=need&&grown<store-reservedFood-t.food+population(t)){grown++;const use=Math.min(melt,need);melt-=use;water-=need-use;farms.push(l)}
 }
 const loopFill:{l:Lot,n:number}[]=[];let clean=2000*at(28).length;
 let closedHarvest=0,closedWater=0;for(const [pos,l] of largeSites.entries()){if(!clean||!water)break;const current=Math.max(0,Math.min(1000,l.loopWater??0));if(current<1000){const n=Math.min(1000-current,clean,water);loopFill.push({l,n});clean-=n;water-=n;continue;}
  const allocated=Math.max(0,Math.min(3,special-Math.floor(pos/10)*3)),unit=20*(1-[0,.1,.16,.2][allocated]);const servings=Math.max(0,Math.min(10,Math.floor((clean+1e-8)/unit),Math.floor((water+1e-8)/unit),Math.floor(store-reservedFood-t.food+population(t)-grown)));grown+=servings;clean-=unit*servings;water-=unit*servings;closedHarvest+=servings;closedWater+=unit*servings;for(let i=0;i<servings;i++)farms.push(l);}
 if(melt<surface)spare-=1;
 const tanks=t.fuelLines?.length?tanksOnline(t):[]
 const fuelNet=tanks.length?connected(t,'fuelLines'):new Set<number>()
 let product=0
 const split=t.projects?.includes(4)?180:200
 const room=tanks.reduce((sum,l)=>sum+5000-(l.fuel??0),0)
 for(const l of ready)if(l.k===15){
  if(!fuelNet.has(key(door(l)))||room-product<150||water<400+split){paused.push(l);continue}
  if(spare<4){off.push(l);continue}
  spare-=4;water-=split;product+=150;active.push(l)
 }
 const civic=planCivic(t,active,spare,Math.max(0,water),Math.max(0,store-reservedFood-t.food+population(t)-grown));spare-=civic.used;water-=civic.water;grown+=civic.food;
 const waterCap=800+at(30).length*10000;const ice=flow-Math.max(0,water-waterCap)
 water=Math.min(waterCap,water)
 return {civic,closedHarvest,closedWater,waterCap,loopFill,surfaceUsed:surface-melt,waterPerCrop:100*cost,cycleSlots:slots,tanks,product,active,paused,current,batteries,stored,storage,unwired,idle,dry,off,at,gen,spare,beds,store,water,ice,flow,grown,farms}
}
export type Layout=Pick<Lot,'x'|'z'|'k'|'r'>[]
export function layout(t:Town):Layout{return t.lots.slice(1).map(({x,z,k,r})=>({x,z,k,r}))}
export function planLayout(t:Town,kg:number[],blueprint:Layout,blocked:(l:Lot)=>boolean=()=>false){
 const copy:Town={...t,prefabs:{...t.prefabs},lots:t.lots.slice(),kits:{...t.kits}},pool=[1e8,1e8,1e8]
 if(!Array.isArray(blueprint)||!blueprint.length||blueprint.length>100)return {error:'無可用藍圖'}
 for(const p of blueprint){
  if(!p||!Number.isInteger(p.k)||!catalog[p.k]||!p.k)return {error:'圖面無效'}
  const {x,z,k,r}=p
  if(t.lots.some(a=>a.x===x&&a.z===z&&a.r===r&&a.k===k))continue
  const lot={x,z,k,r,id:-1,left:0}
  const err=blocked(lot)?'需避開降落區':place(copy,pool,lot)
  if(err)return {error:catalog[k][0]+' ('+x+', '+z+') · '+err}
 }
 const added=copy.lots.length-t.lots.length
 if(!added)return {error:'設施皆已就位'}
 for(const kind of ['pipes','cables','belts','fuelLines'] as const){
  if(!copy[kind]&&(kind==='pipes'||kind==='cables'))continue
  if(kind==='fuelLines'&&!copy.lots.some(l=>needsLine(l,kind)))continue
  const err=equip(copy,pool,[...(copy[kind]??[]),...autoLines(copy,kind)],kind)
  if(err)return {error:err}
 }
 const cost=pool.map(n=>1e8-n),lack=cost.map((n,i)=>Math.max(0,Math.ceil(n-kg[i])))
 return {added,cost,copy,error:lack.some(Boolean)?'金屬／合金／電子缺 '+lack.join('／')+' kg':''}
}
export function demolition(t:Town,kg:number[],l:Lot,reserved=0){
 const copy={...t,prefabs:{...t.prefabs}},pool=kg.slice(),err=removeLot(copy,pool,l,reserved)
 if(err)return err
 const a=capacity(t),b=capacity(copy)
 return '回收 '+pool.map((v,i)=>Math.round(v-kg[i])).join('／')+' kg · 餘電 '+a.spare+' → '+b.spare+' · 床位 '+a.beds+' → '+b.beds+' · 糧倉 '+a.store+' → '+b.store+' · 輸送 '+conveyor(t).total+' → '+conveyor(copy).total+' kg／日'
}
export function removeLot(t:Town,kg:number[],l:Lot,reserved=0){
 if(!l.id||!t.lots.includes(l))return '保留接駁站'
 if(l.fuel||l.rations)return '請先清空庫存再拆除'
 if(l.k===8&&(t.visitor||t.flight?.kind===4)&&capacity(t).at(8).length<=1)return '旅客返程前請保留食堂'
 const list=t.lots.filter(m=>m!==l),s=capacity({...t,lots:list})
 if(t.water+(l.loopWater??0)>s.waterCap)return '請先騰出調節槽，讓封閉循環水完整回收';
 if(s.beds<population(t)+serviceHeld(t)+Number(!!t.waiting)+Number(!!t.incoming?.passenger)+Number(t.flight?.kind===1||t.flight?.kind===4)||t.food+(t.flight?.kind===2?20:0)>s.store)return '先安排返程或清空多出的庫存'
 const d=catalog[l.k];if(l.prefab&&l.left===d[4]&&!l.sent){const p=t.prefabs??={};p[l.k]=(p[l.k]??0)+1;t.lots=list;return '';}const refund=salvage(l)
 if(reserved+[...kg,...refund].reduce((a,b)=>a+b,0)>60000)return '材料倉位不足'
 kg.forEach((_,i)=>kg[i]+=refund[i]);t.water+=l.loopWater??0;t.lots=list
 return ''
}
export const projects=[
 ['地層圖','傳回第一批樣本，取得研究經費與知識。'],
 ['低壓育苗','改良所有溫室水耗，額外節水 10%。'],
 ['再生建材','篩礦設備日產量提高 25%。'],
 ['長夜測繪','讓第一個家庭在遠方度假，開放觀光委託。'],
 ['低溫分離','需低壓育苗、運轉中的融冰井、探險家與研究員。電解每批用水降至 180 kg。'],
 ['耐寒封裝','需再生建材、運轉中的材料回收場、地質師與研究員。密封備糧上限增至 10 份。']
] as const
export function sampleReady(t:Town,i:number,c=capacity(t)){
 if(i===4)return !!(t.projects?.includes(1)&&c.at(3).length&&hasDuty(t,9))
 if(i===5)return !!(t.projects?.includes(2)&&c.at(11).length&&hasDuty(t,6))
 return true
}
export const tours=[
 ['海岬小學的晚餐','一起在觀景食堂吃七頓晚餐。',0,'他們把菜單畫成了星圖，帶回教室。'],
 ['岩芯交換日記','研究員帶隊，在通電的觀測室與信標間校對岩芯。',35,'我們的岩石切片，和他們帶來的海沙一樣閃亮。'],
 ['一滴水的旅行','用循環艙供應溫室，日收成至少三份，當天融冰補水。',55,'訪客把第一片新葉夾進了返程船票。']
] as const
export function revisit(t:Town,index:number){
 if(t.visits!==3||!tours[index]||t.souvenirs?.includes(index)||t.flight||t.visitor)return '只能回訪缺少紀念品的團體'
 t.replay=index
 const err=order(t,4)
 if(err)delete t.replay
 return err
}
export function excursion(t:Town,r=capacity(t)){
 if((t.replay??t.visits)===1)return !!(r.at(5).length&&r.at(9).length&&staff(t,1).length>0)
 if((t.replay??t.visits)===2)return !!(r.at(7).length&&r.grown>=3&&r.ice)
 return true
}
export const fares=[100,65,24,0,0]
export const serviceHeld=(t:Town)=>(t.service?.phase==='way'?t.service.n:0)+(t.transfers??[]).filter(q=>q.kind==='in').reduce((a,q)=>a+q.pax.length,0);
export const population=(t:Town)=>t.cats.length+Number(!!t.visitor)+(t.service?.phase==='stay'?t.service.n:0)
type Budget={funds:number,returnReserve?:number,lifeReserve?:number,works?:{credit?:[number,number,number]}}
export function kitQuote(w?:Budget|null){
 const used=[0,0,0];const caps=[45,22,13];for(let i=0;i<3;i++)used[i]=Math.max(0,Math.min(caps[i],Math.floor(w?.works?.credit?.[i]??0)));
 return {used,cash:fares[0]-used.reduce((a,n)=>a+n,0)};
}
export function paidOrder(t:Town,k:number,w?:Budget|null){
 const q=kitQuote(w),fee=k===0?q.cash:fares[k];if(w&&w.funds<fee)return '經費不足';
 const err=order(t,k);if(err)return err;
 if(w){w.funds-=fee;t.flight!.deposit=fee;if(k===0&&w.works?.credit){q.used.forEach((n,i)=>w.works!.credit![i]-=n);t.flight!.creditUsed=q.used;}}
 return '';
}
export function assign(t:Town){
 if(!t.roster)return
 const protectedIds=applyBackups(t);
 const pool=t.cats.filter(a=>a.role>=0&&!minor(t,a)&&!inClass(t,a.id)&&!t.intlDuty?.includes(a.id))
 const rolesNeeded:number[]=[]
 const add=(role:number)=>{if(!rolesNeeded.includes(role))rolesNeeded.push(role)}
 if(t.service&&t.service.phase!=='back')for(const r of t.service.roles)add(r);
 if(t.visitor||t.flight?.kind===4){add(8);if(t.visits===1)add(1)}
 if(t.target&&t.study){add(3);add(5)}
 if(t.priorityRole!==undefined)add(t.priorityRole)
 if(t.lots.some(l=>l.k===5&&!l.left)&&(!t.study||t.topic)){add(1);if(t.topic===4)add(9);if(t.topic===5)add(6)}
 if(t.lots.some(l=>!l.left&&(l.k===4||l.k===10)))add(0)
 if(queue(t).length)add(2)
 if(t.study&&t.belts?.length)add(4)
 const free=pool.filter(a=>!a.locked&&!protectedIds.has(a.id))
 for(const role of rolesNeeded){
  if(pool.some(a=>(a.locked||protectedIds.has(a.id))&&a.role===role))continue
  const who=free.find(a=>a.diploma?.[role])??free.find(a=>a.role===role)??free.find(a=>!rolesNeeded.includes(a.role))??free[0]
  if(!who)break
  free.splice(free.indexOf(who),1);who.role=role
 }
}
export function nextResearch(t:Town){
 if(!t.study||t.topic||!t.backlog?.length)return
 const c=capacity(t),i=t.backlog.findIndex(k=>!!projects[k]&&!t.projects?.includes(k)&&
  (k!==4||t.projects?.includes(1)&&c.at(3).length)&&(k!==5||t.projects?.includes(2)&&c.at(11).length))
 if(i<0)return
 t.topic=t.backlog.splice(i,1)[0];t.notes=0
 log(t,'接續研究'+projects[t.topic][0])
}
export function supply(t:Town,wallet?:Budget|null){
 const n=population(t),c=capacity(t)
 const keep=wallet?.returnReserve??100
 if(!t.flight&&t.settlers&&t.cats.length<t.settlers&&c.beds>n&&!t.blackout&&!t.visitor&&!t.waiting&&!t.incoming&&
    t.food>=(n+1)*(t.foodDays??7)&&capacity({...t,food:0,water:0}).grown>n&&
    (!wallet||wallet.funds>=keep+(wallet.lifeReserve??0)+fares[1])&&!order(t,1)){
   if(wallet){wallet.funds-=fares[1];t.flight!.deposit=fares[1]}
   log(t,'安排新住民接駁');return
 }
 if(!t.auto||!n||t.flight||t.food+20>c.store||t.food>Math.max(1,n-c.grown)*((t.foodDays??7)-1)||c.grown>=n)return
 if(wallet&&wallet.funds<fares[2]+keep)return
 if(!order(t,2)){if(wallet){wallet.funds-=fares[2];t.flight!.deposit=fares[2]}log(t,'自動補給已啟程')}
}
export function recall(t:Town,w?:Budget|null){
 if(!t.flight||t.flight.origin!==undefined)return
 if(w&&t.flight.deposit)w.funds+=t.flight.deposit
 if(w?.works?.credit&&t.flight.creditUsed)t.flight.creditUsed.forEach((n,i)=>w.works!.credit![i]+=n)
 delete t.flight;delete t.replay
 log(t,'接駁取消，已退還預付費')
}
export function order(t:Town,k:number){
 const c=capacity(t)
 if((t.waiting||t.incoming?.passenger)&&(k===1||k===4))return '請先安置候船住民'
 if(t.flight)return '接駁航班尚未抵達'
 if(k===4&&(!t.projects?.includes(3)||t.visitor||t.visits>=3&&t.replay===undefined||!t.cats.length||!c.at(8).length||t.food<7))return '需長夜測繪、食堂、住民與七份存糧，每站限三團'
 if((k===1||k===4)&&(c.beds<=population(t)+serviceHeld(t)||t.food+c.grown*3<(population(t)+serviceHeld(t)+1)*3))return '入住前需空床和至少三日食物'
 if(k===2&&t.food+20>c.store)return '糧倉需空出 20 份'
 if(k===3&&t.visitor&&t.cats.length<=1)return '請等旅客返航後再撤離最後一位住民'
 if(k===1&&t.target&&t.cats.length>=t.target)return '已達人口目標，請先調高目標或停用家庭計畫'
 if(k===3&&!t.cats.length)return '沒有待返航的居民'
 if(k===3&&t.cats.some(a=>a.role<0)&&t.cats.filter(a=>a.role>=0).length<=1)return '請先讓新一代完成培訓，並保留導師'
 if(fares[k]===undefined)return '未知航班'
 t.flight={kind:k,left:3};return ''
}
export const names=['栗子','星禾','琥珀','米糕','小滿','夜雨','銀杏','雲尾','山葵','冬至','墨墨','小麥']
export function log(t:Town,line:string){t.history.unshift('第 '+t.age+' 日　'+line);t.history.length=Math.min(12,t.history.length)}
// Forecast only when the player requests a skip. Never advance the live save here.
export interface SupplyCase {label:string;kg:number;flights:number;fee:number;power:number;missing:number}
/** Same period and residents in each scenario. Shipping is in whole 20-ration packs.
 * Existing food is counted once; unconfirmed orders and emergency rationing aren't income. */
export function compareSupply(t:Town,days=30,residents=population(t)){
 const horizon=Math.max(1,Math.floor(days)),n=Math.max(0,Math.floor(residents));
 const c=capacity({...t,food:0,water:0}),stock=Math.max(0,t.food+(t.packed??0)),perKg=2;
 const need=Math.max(0,horizon*n-stock),base=c.grown,waterCost=100;
 const row=(label:string,daily:number,kg:number,power:number):SupplyCase=>{
   const missing=Math.max(0,Math.ceil(need-horizon*daily)),flights=Math.ceil(missing/20);
   return {label,kg:kg+flights*20*perKg,flights,fee:flights*fares[2],power,missing};
 };
 const costs=catalog[4],material=costs[1]+costs[2]+costs[3],needExtra=Math.max(0,n-base);
 // A new greenhouse is useful only with surplus power and sustainable water.
 const waterLeft=Math.max(0,c.water),added=Math.min(needExtra,Math.floor(waterLeft/waterCost),Math.max(0,Math.floor(c.spare/costs[5])));
 const cases=[row('全靠進口',0,0,0),row('現有農業＋補足缺口',base,0,0),row('增建可供電灌溉的溫室',base+added,added*material,added*costs[5])];
 const recycle=catalog[7],under=c.at(4).length+4*c.at(10).length,slots=Math.min(4,Math.max(0,under-c.cycleSlots)),waterSaved=slots*c.waterPerCrop*.3;
 // A recycler saves water, not crop slots. It can only restart already installed, powered, water-starved farms.
 const extra=c.spare>=recycle[5]?Math.min(Math.max(0,under-base),Math.floor((c.water+waterSaved)/c.waterPerCrop)):0;
 if(c.spare>=recycle[5])cases.push(row('新增一座循環艙（現有農場）',base+extra,recycle[1]+recycle[2]+recycle[3],recycle[5]));
 else cases.push(row('循環艙需先補電：暫不施工',base,0,0));
 const leave=Math.min(Math.max(0,n-base),Math.max(0,t.cats.filter(a=>a.role>=0).length-((t.visitor||t.cats.some(a=>minor(t,a)))?1:0)));
 const after=Math.max(0,n-leave),missing=Math.max(0,Math.ceil(horizon*(after-base)-stock)),flights=Math.ceil(missing/20);
 cases.push({label:'接回 '+leave+' 位、留站 '+after+' 位（另案）',kg:flights*20*perKg,flights,fee:flights*fares[2]+20*leave,power:0,missing});
 const savedFlights=cases[1].flights-cases[2].flights;
 return {cases,horizon,n,added,short:needExtra-added,savedFlights,breakEven:added&&savedFlights?Math.ceil((added*material)/(savedFlights*20*perKg)*horizon):null};
}
/** Renewable capacity and actually reserved slots, not an immigration permit.
 * Model the forecast on a private copy of batteries; never borrow tomorrow's charge. */
export function roomReport(t:Town,sun:number[]){
 const tmp:Town={...t,food:0,water:0,lots:t.lots.map(l=>({...l}))};
 const days=t.sun===undefined?[undefined]:sun.length?sun:[t.sun];
 let worstBeds=Infinity,worstFood=Infinity,worstWater=Infinity,worstPowerDay=0,dark=0,darkSupply=0,minDark=Infinity,longestDark=0;
 for(let i=0;i<days.length;i++){
  tmp.sun=days[i];const c=capacity(tmp);if(c.beds<worstBeds){worstBeds=c.beds;worstPowerDay=i+1;}
  const closed=Math.min(c.at(26).filter(l=>(l.loopWater??0)>=1000).length*10,c.at(28).length*100,Math.floor(c.flow/(c.closedHarvest?c.closedWater/c.closedHarvest:20))),openFlow=Math.max(0,c.flow-closed*(c.closedHarvest?c.closedWater/c.closedHarvest:20));
  const discounted=Math.min(c.cycleSlots,Math.floor(openFlow/(c.waterPerCrop*.7)));
  worstWater=Math.min(worstWater,closed+discounted+Math.floor((openFlow-discounted*c.waterPerCrop*.7)/c.waterPerCrop));
  if(tmp.sun===0){if(!dark)darkSupply=c.stored;dark++;darkSupply+=c.current;longestDark=Math.max(longestDark,dark);minDark=Math.min(minDark,darkSupply);}else{dark=0;}
  worstFood=Math.min(worstFood,c.grown);let balance=c.current-(c.gen-c.spare);
  for(const l of c.batteries){const charge=l.charge??0,delta=Math.max(-charge,Math.min(cellSize(l)-charge,balance));l.charge=charge+delta;balance-=delta;}
 }
 const beds=t.lots.filter(l=>[2,24,25].includes(l.k)&&!l.left&&!l.build?.pending).reduce((n,l)=>n+(l.k===24?8:l.k===25?24:2+Number(!!l.chambers)),0),committed=Number(!!t.waiting)+Number(!!t.incoming?.passenger)+Number(t.flight?.kind===1||t.flight?.kind===4)+serviceHeld(t);
 const support=Math.min(beds,worstBeds,worstFood,worstWater),occupants=population(t),remaining=Math.max(0,support-occupants-committed);
 const capacities=[['床位',beds],['維生供電',worstBeds],['水源',worstWater],['日糧',worstFood]] as const;
 const limits=capacities.filter(([,n])=>n===support).map(([name])=>name);
 return {beds,worstBeds,worstFood,worstWater,committed,occupants,remaining,worstPowerDay,support,limits,longestDark,darkEnergy:Number.isFinite(minDark)?minDark:0};

}
export function outlook(t:Town,sun:number[]){
 const c=capacity(t),n=population(t),net=c.grown-n
 const base=capacity({...t,food:0,water:0})
 const days=net<0?Math.floor((t.food+(t.packed??0))/-net):null
 let reserve=c.stored,warning=0,dark=0,peak=0,run=0
 if(t.sun!==undefined)for(let i=0;i<sun.length;i++){
  const p=capacity({...t,sun:sun[i]})
  const demand=p.gen-p.spare+p.off.reduce((s,a)=>s+catalog[a.k][5],0)
  peak=Math.max(peak,demand)
  run=sun[i]===0?run+Math.max(0,demand-p.current):0
  dark=Math.max(dark,run)
  reserve=Math.min(p.storage,reserve+p.current-demand)
  if(!warning&&reserve<0)warning=i+1
 }
 const jobs=queue(t),head=jobs[0]
 const risk=c.unwired.length?'電纜斷線':c.dry.length?'水管斷線':c.off.length?'供電不足':n>c.beds?'床位不足':net<0?'供糧不足':base.grown<base.at(4).length+4*base.at(10).length?'灌溉受限':''
 return n+' 位在站 · 床位 '+c.beds+' · 當前可持續供養 '+Math.min(base.beds,base.grown)+' 位（不計水糧存量）'+
  '<br>口糧 '+t.food+'/'+c.store+' · 密封 '+(t.packed??0)+' · 日淨量 '+(net>=0?'+':'')+net+(days===null?'':' · 約剩 '+days+' 日')+
  '<br>取水 '+c.flow+' kg／日 · 發電 '+c.current+' · 用電 '+(c.gen-c.spare)+(t.sun===undefined?'':' · 七日峰值 '+peak+' · 連夜需電 '+dark+' · 已儲 '+c.stored+'/'+c.storage+(warning?' · 預計第 '+warning+' 日缺電':''))+
  '<br>工程 '+jobs.length+' · 暫停 '+t.lots.filter(a=>a.hold&&a.left).length+(head?' · '+catalog[head.k][0]+' 尚需 '+head.left+' 工作日':'')+(risk?' · '+risk:'')
}
export function schedule(t:Town,kg:number[],days:number,light:(i:number)=>number,reserved=0,wallet?:Budget|null){
 const events:{day:number,text:string,stop:boolean}[]=[]
 if(!t.cats.length&&!t.service&&!t.flight&&!t.incoming&&!t.waiting&&!t.settlers&&!queue(t).length)return events
 const copy=structuredClone(t),stock=kg.slice(),cash=wallet?{funds:wallet.funds,returnReserve:wallet.returnReserve,lifeReserve:wallet.lifeReserve}:null
 const job=queue(copy)[0]
 let completed=false,flight=false
 for(let i=0;i<days;i++){
  if(copy.sun!==undefined)copy.sun=light(i)
  const arriving=copy.flight,previous=copy.blackout
  step(copy,stock,reserved)
  if(copy.blackout&&!previous&&!copy.ignoreRisk){
    events.push({day:i,text:'隔日將啟用避難艙，檢查電力、床位與存糧',stop:true})
    break
  }
  if(!flight&&arriving&&!copy.flight){flight=true;events.push({day:i+1,text:'接駁完成',stop:false})}
  if(job&&!job.left&&!job.build?.pending&&!completed){completed=true;events.push({day:i+1,text:catalog[job.k][0]+' 完工',stop:false})}
  if(copy.sun!==undefined)copy.sun=light(i+1)
  supply(copy,cash)
  if(!copy.cats.length&&!copy.flight&&!copy.incoming&&!copy.waiting&&!copy.settlers&&(!job||completed))break
 }
 return events
}
export function safeDays(t:Town,kg:number[],sun:number[],reserved=0,wallet?:Budget|null){
 if(t.ignoreRisk||t.blackout||!population(t)&&!t.flight&&!t.waiting&&!t.incoming)return sun.length
 const copy=structuredClone(t),stock=kg.slice(),pay=wallet?{funds:wallet.funds,returnReserve:wallet.returnReserve,lifeReserve:wallet.lifeReserve}:null
 for(let i=0;i<sun.length;i++){
  if(t.sun!==undefined)copy.sun=sun[i]
  step(copy,stock,reserved)
  if(copy.blackout)return i
  if(t.sun!==undefined)copy.sun=sun[i+1]??sun[i]
  supply(copy,pay)
 }
 return sun.length
}
export function step(t:Town,kg:number[],reserved=0,ctx?:RefineryContext){
 t.age++;t.pumped=0
 if(t.outbound&&!--t.outbound)delete t.outbound
 nextResearch(t);assign(t)
 const news={cash:0,rp:0}
 const dispatch=conveyor(t,60000-reserved-refineryMass(t)-kg.reduce((a,b)=>a+b,0))
 const manifest:Shipment[]=t.manifest=[]
 function unload(l:Lot,amount:number,mode:Shipment['mode']){
  for(const kg of crates(amount))manifest.push({id:l.id,k:l.k,kg,mode})
 }
 for(const m of dispatch.loads)if(m.lot.k===17&&!m.lot.left){
  const delta=(m.inbound?1:-1)*m.kg/2
  t.food+=delta;m.lot.rations=(m.lot.rations??0)-delta
  unload(m.lot,m.kg,m.inbound?'fetch':'save')
 }else if(!m.inbound){
  unload(m.lot,m.kg,'belt')
  m.lot.sent=(m.lot.sent??0)+m.kg
 }
 const jobs=workQueue(t,true)
 const helper=jobs.length>1&&t.lots.some(l=>l.k===14&&!l.left)&&capacity(t).at(14).length>0
 const engineers=staff(t,2).length
 for(const [slot,job] of jobs.slice(0,helper?2:1).entries()){
  const trip=delivery(t,job)
  const byBelt=dispatch.loads.some(m=>m.lot===job)
  job.sent=Math.min(trip.mass,trip.sent+(byBelt?0:trip.perDay*250))
  if(!byBelt)unload(job,job.sent-trip.sent,slot?'helper':'rover')
  if(job.sent===trip.mass){
   const speed=engineers>slot&&t.food>0&&!t.blackout?1.5:1
   job.left=Math.max(0,job.left-speed)
  }else if(trip.perDay){
   // Work may proceed on unloaded sections only.
   job.left=Math.max(Math.ceil(catalog[job.k][4]*(1-job.sent/trip.mass)*2)/2,job.left-1)
  }
  recordBuild(t,job)
 }
 advanceTraffic(t);const transit=Number(dispatch.total>0)+(helper?2:0);for(const l of commission(t,transit))log(t,catalog[l.k][0]+' 完工（試車驗收）')
 const c=capacity(t,transit,true)
 if(t.incoming){
  t.incoming.left=Math.max(0,t.incoming.left-1)
  if(!t.incoming.left&&!t.flight&&(t.incoming.kind!==2||t.food+20<=c.store)){
   t.flight={...t.incoming,left:1}
   delete t.incoming
  }
 }
 if(t.waiting&&!t.flight&&c.beds>population(t)&&t.food+c.grown>population(t)){
  t.flight={...t.waiting,kind:1,left:1}
  delete t.waiting
 }
 const f=t.flight
 if(f&&--f.left<=0){
  const k=f.kind
  if(k===0&&kg.reduce((a,b)=>a+b,0)+reserved+refineryMass(t)+2100>60000||(k===1||k===4)&&(c.beds<=population(t)+serviceHeld(t)||t.food+c.grown<population(t)+serviceHeld(t)+1||k===4&&!c.at(8).length)||k===2&&t.food+20>c.store){
   if(f.passenger){
    t.waiting={passenger:f.passenger,origin:f.origin??'',passage:f.passage}
    delete t.flight
   }else f.left=1
   if(!t.history[0]?.includes('等待卸載'))log(t,'等待卸載，請檢查床位與倉位')
  }else{
   if(!k)kg.forEach((_,i)=>kg[i]+=[1400,450,250][i])
   if(k===1){
    while(t.cats.some(a=>a.id===t.serial))t.serial++
    const id=t.serial++,n=names[(id-1)%names.length]
    if(f.passenger){t.cats.push({...f.passenger,id});if(!t.migration&&f.passage&&f.passage.from!==f.passage.to){t.migration={...f.passage,who:f.passenger.name,day:t.age};award(t,7,f.passenger.name);}}
    else t.cats.push({name:n+(id>names.length?'·'+id:''),role:t.cats.length%3,id})
   }
   if(k===2){t.food+=20;t.streak=0}
   if(k===3){
    const departing=t.cats.filter(a=>a.role>=0).at(-1)
    if(departing){
     if(inClass(t,departing.id))pauseLesson(t)
     t.cats.splice(t.cats.indexOf(departing),1)
    }
   }
   if(k===4){t.visitor=7;t.activities=0}
   t.portVisit={day:t.age,kind:k,...(c.at(21)[0]?{dock:c.at(21)[0].id}:{}),cargoKg:k===0?2100:k===2?40:0};log(t,['工程物資抵達','新住民報到','二十份乾糧入庫','住民平安返航','訪客抵達觀景食堂'][k]);delete t.flight
  }
 }
 const r=f&&!t.flight?capacity(t,transit,true):c,n=population(t)
 const refUsed=advanceRefinery(t,kg as [number,number,number],Math.max(0,r.spare),reserved,jobs.length===0,ctx);
 let balance=r.current-(r.gen-r.spare+refUsed)
 for(const l of r.batteries){
  if(!balance)break
  const charge=l.charge??0,delta=Math.max(-charge,Math.min(cellSize(l)-charge,balance))
  l.charge=charge+delta;balance-=delta
 }
 let fill=r.product
 for(const l of r.tanks){
  const n=Math.min(fill,5000-(l.fuel??0))
  l.fuel=(l.fuel??0)+n;fill-=n
 }
 for(const v of r.loopFill)v.l.loopWater=(v.l.loopWater??0)+v.n;
 t.water=r.water;t.yield+=r.grown
 const shortage=Math.max(0,n-t.food-r.grown)
 const used=Math.min(shortage,t.packed??0)
 if(used){t.packed!-=used;log(t,'動用密封備糧 '+used+' 份')}
 const fed=used===shortage
 const surplus=Math.max(0,r.grown-n)
 let shipped=0
 for(const m of dispatch.loads)if(m.inbound&&m.lot.k!==11&&m.lot.k!==17){
  const servings=Math.min(m.kg/2,r.farms.filter(f=>f===m.lot).length)
  unload(m.lot,servings*2,'food')
  shipped+=servings
 }
 const packed=Math.max(0,Math.min((t.projects?.includes(5)?10:6)-(t.packed??0),surplus,shipped,t.food+surplus-Math.max(4,n*4)))
 if(packed)t.packed=(t.packed??0)+packed
 t.food=Math.max(0,Math.min(r.store,t.food+r.grown-n-packed))
 settleCivic(t,r.civic);const ok=fed&&r.beds>=n&&n>0
 if(n&&!ok){if(!t.blackout)log(t,'啟用應急避難艙，暫停研究'); t.blackout++}else t.blackout=0
 t.streak=ok&&r.grown>=n&&t.cats.length>=2?t.streak+1:0
 if(t.visitor&&ok&&r.at(8).length){
  if(excursion(t,r))t.activities=(t.activities??0)+1+Number(hasDuty(t,8)&&t.age%3===0)
  if(!--t.visitor){
   const index=t.replay??t.visits++,tour=tours[index],award=(t.activities??0)>=5?tour[2]:0
   if(award||!tour[2])(t.souvenirs??=[]).push(index)
   const pay=t.replay===undefined?95+award:0
   delete t.replay
   news.cash+=pay
   log(t,tour[0]+' · '+(award||!tour[2]?tour[3]:'完成食宿，未達五次活動。')+' 報酬 '+pay+' 萬銖')
   delete t.activities
  }
 }
 const topic=t.topic??0
 const labs=Math.max(0,r.at(5).length-Number(!!t.lesson&&!r.at(18).length))
 if(ok&&(!t.study||topic)&&sampleReady(t,topic,r)){
  const count=Math.min(labs,staff(t,1).length)
  t.notes=Math.min(5,t.notes+count+researchBonus(r.civic,topic,count)+Number(count>0&&specialist(t,1)&&t.notes===0))
 }
 if(ok&&t.notes>=5&&r.at(9).length&&(!t.study||topic)){
   if(!topic){t.study=1;news.rp=12;news.cash+=60}
   else{(t.projects??=[]).push(topic);t.topic=0}
   log(t,projects[topic][0]+' · 研究完成')
 }
 const room=60000-reserved-refineryMass(t)-kg.reduce((a,b)=>a+b,0)
 const {working,bonus}=mining(t,r.at(11),room)
 let available=room-32*bonus*working.length
 for(const m of dispatch.loads)if(m.inbound&&working.includes(m.lot)&&available>=32*bonus&&deposit(t,m.lot).left>=2){
  working.push(m.lot);available-=32*bonus
  unload(m.lot,32*bonus,'ore')
 }
 if(working.length){
  kg.forEach((_,i)=>kg[i]+=[24,6,2][i]*bonus*working.length)
  for(const l of working){
   const d=deposit(t,l)
   ;(t.dug??={})[d.id]=d.initial-d.left+1
   if(d.left===1)log(t,d.label+' 礦區已採完，回收場停機。可移至其他礦區。')
  }
 }
 if(!t.ending&&ok&&t.study&&t.streak>=7&&t.cats.length>=2&&r.at(8).length&&r.at(9).length){
  t.ending=t.age;log(t,'收到來自暖汐的回信。')
 }
 if(t.lesson&&ok&&(r.at(5).length||r.at(18).length)){
  const {teacher,student,role}=t.lesson
  const a=t.cats.find(c=>c.id===teacher),b=t.cats.find(c=>c.id===student)
  if(!a||!b||a.role!==role)pauseLesson(t)
  else{
   const hours=b.training??=Array(roles.length).fill(0)
   while(hours.length<roles.length)hours.push(0)
   hours[role]=Math.min(5,(hours[role]??0)+1+trainingBonus(r.civic,role)+Number(hasDuty(t,5)&&r.at(18).length>0&&t.age%3===0))
   if(hours[role]>=5){
    const records=b.diploma??={}
    records[role]={day:t.age,mentor:a.name}
    b.role=role;delete t.lesson
    award(t,0,b.name+' · 導師 '+a.name)
    log(t,b.name+' 通過'+roles[role]+'考核。'+a.name+' 將證書收進返航郵袋。')
   }
  }
 }
 for(const a of t.cats)if(a.born!==undefined&&t.age-a.born===adultDays)log(t,a.name+' 已成年，到居民頁安排導師')
 if(t.target&&!family(t)){
  t.nursery=(t.nursery??0)+1+Number(hasDuty(t,3)&&t.age%3===0)
  if(t.nursery>=90){
   while(t.cats.some(a=>a.id===t.serial))t.serial++
   const id=t.serial++,name=names[(id-1)%names.length]+'·'+id
   t.cats.push({name,id,role:-1,born:t.age})
   t.nursery=0
   log(t,'新生幼貓 '+name+' 到家，明日起每日多備一份口糧')
  }
 }
 t.darkDays=t.streak&&t.sun===0?(t.darkDays??0)+1:0
 t.villageDays=t.streak&&t.cats.length>=10?(t.villageDays??0)+1:0
 if(t.darkDays>=3)award(t,1)
 if(t.villageDays>=30)award(t,2)
 if(t.streak>=382)award(t,3)
 if(t.souvenirs?.length===3)award(t,4)
 t.centuryDays=t.streak&&t.cats.length>=100?(t.centuryDays??0)+1:0
 if(t.centuryDays>=1910)award(t,5)
 if(t.streak&&t.cats.length>=1000)award(t,6);if(t.lots.some(l=>l.civic))advanceCivicFits(t,r.active)
 return news
}

/** Forecast to the booked arrival without adding any freight that has not landed. */
export function foodHorizon(t:Town,kg:number[],days:number,light:(i:number)=>number){
 const sim=structuredClone(t),stock=[...kg],span=Math.min(90,Math.max(0,Math.ceil(days)));let first:number|null=null;
 for(let i=0;i<span;i++){if(sim.sun!==undefined)sim.sun=light(i);const c=capacity(sim);
 if(population(sim)>sim.food+(sim.packed??0)+c.grown){first=i+1;break;}step(sim,stock);}
 return {first,span,complete:days<=span};
}

export function residentPage(t:Town,role:number,page:number){
 const groups=Array.from({length:roles.length},()=>0);let kids=0,trainees=0;
 const all=t.cats.map((a,i)=>{if(a.role>=0)groups[a.role]=(groups[a.role]??0)+1;else if(minor(t,a))kids++;else trainees++;return {a,i};});
 const list=all.filter(({a})=>role===-1||role===-2&&a.role<0&&minor(t,a)||role===-3&&a.role<0&&!minor(t,a)||role>=0&&a.role===role);
 const pages=Math.max(1,Math.ceil(list.length/24)),at=Math.max(0,Math.min(pages-1,Math.floor(page)||0));
 return {groups,kids,trainees,pages,at,n:list.length,items:list.slice(at*24,at*24+24)};
}

/** Finite visits are not permanent residents. Count actual prepaid imports on their scheduled day, never hypothetical flights. */
export function shortStayRoom(t:Town,max:number,days:number,lights:number[]){
 if(t.service||!Number.isInteger(days)||days<1||days>90)return 0;
 const bound=Math.max(0,Math.min(50,Math.floor(max),t.lots.filter(l=>!l.left&&[2,24,25].includes(l.k)).reduce((n,l)=>n+(l.k===24?8:l.k===25?24:2+Number(!!l.chambers)),0)-population(t)-serviceHeld(t)));
 const ok=(n:number)=>{const sim=structuredClone(t),kg=[0,0,0];for(let i=0;i<days+3;i++){
 if(sim.sun!==undefined)sim.sun=lights[Math.min(i,lights.length-1)]??sim.sun;
 if(i===3)sim.service={kind:'tour',n,uid:'preview',roles:[],phase:'stay',due:0,start:0,days:0,streak:0,longest:0,fed:0,paid:0,held:0,max:0};
 step(sim,kg);if(sim.blackout)return false;}return true;};
 let lo=0,hi=bound;while(lo<hi){const mid=Math.ceil((lo+hi)/2);if(ok(mid))lo=mid;else hi=mid-1;}return lo;
}
