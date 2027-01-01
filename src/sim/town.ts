/** 地表聚落。與飛船共用建材，居民另有獨立的床位、糧倉和工作紀錄。 */
export type Point={x:number,z:number}
export const catalog=[
 ['接駁站',0,0,0,0,0,'貨箱、30 份口糧與集合點'],
 ['展翼電站',180,30,20,1,-6,'每日平均供電 6，含蓄電櫃'],
 ['居住艙',400,100,50,2,1,'提供 2 張床，優先供電'],
 ['融冰井',200,65,30,1,1,'每日淨水 200 kg，內建過濾'],
 ['水耕溫室',400,100,50,2,2,'每天用水 100 kg，收成 1 份'],
 ['地質觀測室',500,200,100,3,2,'每位研究員每天 1 筆樣本'],
 ['穀倉',100,20,10,1,0,'增加 60 份庫容'],
 ['循環艙',450,150,500,3,2,'供四座溫室，耗水降至 70 kg'],
 ['觀景食堂',320,90,50,2,1,'居民共餐、接待遠方來客'],
 ['信標塔',180,100,90,2,1,'向暖汐寄出研究成果'],
 ['垂直農場',1400,450,300,4,6,'每日 4 份，佔用四格循環額度'],
 ['材料回收場',650,220,100,3,3,'每區每日一批 24／6／2 kg，同區共用礦量'],
] as const
export type Lot=Point&{k:number,r:number,id:number,left:number,sent?:number}
export type Cat={name:string,role:number,id:number}
export type Town={
 dug?:Record<number,number>,heights?:number[],seed?:number,pipes?:Point[],cables?:Point[],lots:Lot[],cats:Cat[],serial:number,age:number,food:number,water:number,
 notes:number,streak:number,yield:number,ending:number,chapter:number,
 flight?:{left:number,kind:number,deposit?:number},history:string[],focus:number,
 study:number,projects?:number[],topic?:number,auto?:boolean,visitor?:number,souvenirs?:number[],activities?:number,seen?:boolean,visits:number,blackout:number
}
export const roles=['農藝師','研究員','工程師']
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
export function relief(t:Town,x:number,z:number){
 if(t.heights){
  const u=Math.max(0,Math.min(32,x+16)),v=Math.max(0,Math.min(32,z+16))
  const i=Math.min(31,Math.floor(u)),j=Math.min(31,Math.floor(v))
  const at=(n:number)=>t.heights![n]*(1-u+i)+t.heights![n+1]*(u-i)
  return at(j*33+i)*(1-v+j)+at((j+1)*33+i)*(v-j)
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
 return {id,label:'ABC'[x]+(z+1),initial,left:Math.max(0,initial-(t.dug?.[id]??0))}
}
export function mining(t:Town,sites:Lot[],room:number){
 const used=new Set<number>(),working:Lot[]=[]
 const bonus=t.projects?.includes(2)?1.25:1
 for(const site of sites){
  const d=deposit(t,site)
  if(!d.left||used.has(d.id)||room<32*bonus)continue
  room-=32*bonus;used.add(d.id);working.push(site)
 }
 return {working,bonus}
}
export const wet=(l:Lot)=>[3,4,7,10].includes(l.k)
export type Network='pipes'|'cables'
export const needsLine=(l:Lot,kind:Network)=>kind==='pipes'?wet(l):catalog[l.k][5]!==0
export function autoLines(t:Town,kind:Network='pipes'){
 const cells=new Map<number,Point>()
 for(const l of t.lots)if(needsLine(l,kind))for(const p of route(t.lots,door(t.lots[0]),door(l)))cells.set(key(p),p)
 return [...cells.values()]
}
export function linePath(t:Town,a:Point,b:Point){
 if([a,b].some(p=>!inside(p)||!Number.isInteger(p.x)||!Number.isInteger(p.z)||t.lots.some(l=>covers(l,p))))return []
 return route(t.lots,a,b)
}
export function link(t:Town,a:Point,b:Point,erase=false,kind:Network='pipes'){
 const current=t[kind]
 if(!current)return '請先啟用手動配置'
 const path=linePath(t,a,b)
 if(!path.length)return '請選站區內空地或氣閘外的接頭'
 const map=new Map(current.map(p=>[key(p),p]))
 for(const p of path)if(erase)map.delete(key(p));else map.set(key(p),{x:p.x,z:p.z})
 t[kind]=[...map.values()]
 return ''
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
 const d=catalog[l.k],mass=d[1]+d[2]+d[3]
 const distance=route(t.lots,door(t.lots[0]),door(l)).length-1
 const perDay=distance<1?0:Math.max(1,Math.min(4,Math.floor(36/distance)))
 const sent=l.sent??(l.left===d[4]?0:mass)
 return {mass,distance,perDay,sent,load:Math.min(250,mass-sent)}
}

export const key=(p:Point)=>(p.x+16)*33+p.z+16
const inside=(p:Point)=>Math.max(Math.abs(p.x),Math.abs(p.z))<=15
export function route(lots:Lot[],a:Point,b:Point){
 const blocked=footprint(lots)
 if(!inside(a)||!inside(b)||![a.x,a.z,b.x,b.z].every(Number.isInteger)||blocked.has(key(a))||blocked.has(key(b)))return []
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
   if(!inside(w)||blocked.has(k)||prev.has(k))continue
   q.push(w);prev.set(k,p)
  }
 }
 return []
}
export function check(t:Town,l:Lot){
 if(!catalog[l.k]||!l.k||![l.x,l.z].every(Number.isFinite)||!Number.isInteger(l.r)||!inside(door(l))||l.r<0||l.r>3||Math.max(Math.abs(l.x),Math.abs(l.z))>13)return '超出整地範圍'
 if(survey(t,l).slope>13)return '高差過大，支腳極限 13°'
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
 const q=[start];blocked.add(key(start))
 for(let i=0;i<q.length;i++){
  const p=q[i]
  for(const d of [1,-1])for(const w of [{x:p.x+d,z:p.z},{x:p.x,z:p.z+d}]){
   if(!inside(w)||blocked.has(key(w)))continue
   blocked.add(key(w));q.push(w)
  }
 }
 if(lots.some(m=>!blocked.has(key(door(m)))))return '這會封住回站的路'
 return ''
}
export function place(t:Town,kg:number[],l:Lot){
 const reason=check(t,l);if(reason)return reason
 const old=t.lots.find(m=>m.id===l.id)
 if(old){if(old.sent&&old.left)return '工程車已送達部分材料，請完工後再搬遷'
 if(old.k!==l.k)return '無法更換類型';Object.assign(old,{x:l.x,z:l.z,r:l.r});return ''}
 const d=catalog[l.k]
 if(kg.some((v,i)=>v<Number(d[i+1])))return '建材不足，可叫貨或從外站調料'
 kg.forEach((_,i)=>kg[i]-=Number(d[i+1]))
 t.lots.push({...l,id:t.serial++,left:d[4]})
 return ''
}
export function capacity(t:Town){
 const network=t.pipes?connected(t):undefined
 const power=t.cables?connected(t,'cables'):undefined
 const dry:Lot[]=[],unwired:Lot[]=[]
 const seams=new Set<number>(),idle:Lot[]=[]
 const ready=t.lots.filter(l=>{
  if(l.left)return false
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
 const gen=active.filter(l=>l.k===1).length*6
 let spare=gen
 const off:Lot[]=[]
 for(const k of [2,3,4,10,7,9,5,8,11])for(const l of ready)if(l.k===k){
  const load=catalog[k][5]
  if(spare>=load){spare-=load;active.push(l)}else off.push(l)
 }
 const at=(k:number)=>active.filter(l=>l.k===k)
 const beds=at(2).length*2,store=30+at(6).length*60
 const reservedFood=t.flight?.kind===2?20:0
 const ice=Math.min(200*at(3).length,800-t.water)
 let water=t.water+ice, grown=0
 const farms:Lot[]=[]
 const slots=at(7).length*4
 const cost=(network?.9:1)*(t.cats.some(c=>c.role===0)?.9:1)*(t.projects?.includes(1)?.9:1)
 for(const l of [...at(4),...at(10)])for(let i=0;i<(l.k===10?4:1);i++){
  const need=(grown<slots?70:100)*cost
  if(water>=need&&grown<store-reservedFood-t.food+population(t)){grown++;water-=need;farms.push(l)}
 }
 return {active,unwired,idle,dry,off,at,gen,spare,beds,store,water,ice,grown,farms}
}
export function removeLot(t:Town,kg:number[],l:Lot,reserved=0){
 if(!l.id||!t.lots.includes(l))return '保留接駁站'
 if(l.k===8&&(t.visitor||t.flight?.kind===4)&&capacity(t).at(8).length<=1)return '旅客返程前請保留食堂'
 const list=t.lots.filter(m=>m!==l),s=capacity({...t,lots:list})
 if(s.beds<population(t)+Number(t.flight?.kind===1||t.flight?.kind===4)||t.food+(t.flight?.kind===2?20:0)>s.store)return '先安排返程或清空多出的庫存'
 const d=catalog[l.k],refund=kg.map((_,i)=>Math.floor(Number(d[i+1])*(l.left===d[4]&&!l.sent?1:.65)))
 if(reserved+[...kg,...refund].reduce((a,b)=>a+b,0)>60000)return '材料倉位不足'
 kg.forEach((_,i)=>kg[i]+=refund[i]);t.lots=list
 return ''
}
export const projects=[
 ['地層圖','傳回第一批樣本，取得研究經費與知識。'],
 ['低壓育苗','改良所有溫室水耗，額外節水 10%。'],
 ['再生建材','篩礦設備日產量提高 25%。'],
 ['長夜測繪','讓第一個家庭在遠方度假，開放觀光委託。']
] as const
export const tours=[
 ['海岬小學的晚餐','一起在觀景食堂吃七頓晚餐。',0,'他們把菜單畫成了星圖，帶回教室。'],
 ['岩芯交換日記','研究員帶隊，在通電的觀測室與信標間校對岩芯。',35,'我們的岩石切片，和他們帶來的海沙一樣閃亮。'],
 ['一滴水的旅行','用循環艙供應溫室，日收成至少三份，當天融冰補水。',55,'訪客把第一片新葉夾進了返程船票。']
] as const
export function excursion(t:Town,r=capacity(t)){
 if(t.visits===1)return !!(r.at(5).length&&r.at(9).length&&t.cats.some(c=>c.role===1))
 if(t.visits===2)return !!(r.at(7).length&&r.grown>=3&&r.ice)
 return true
}
export const fares=[100,65,24,0,0]
export const population=(t:Town)=>t.cats.length+Number(!!t.visitor)
export function supply(t:Town,wallet?:{funds:number}|null){
 const n=population(t),c=capacity(t)
 if(!t.auto||!n||t.flight||t.food+20>c.store||t.food>Math.max(1,n-c.grown)*6||c.grown>=n)return
 if(wallet&&wallet.funds<fares[2]+100)return
 if(!order(t,2)){if(wallet){wallet.funds-=fares[2];t.flight!.deposit=fares[2]}log(t,'自動補給已啟程')}
}
export function recall(t:Town,w?:{funds:number}|null){
 if(!t.flight)return
 if(w&&t.flight.deposit)w.funds+=t.flight.deposit
 delete t.flight
 log(t,'接駁取消，已退還預付費')
}
export function order(t:Town,k:number){
 const c=capacity(t)
 if(t.flight)return '接駁航班尚未抵達'
 if(k===4&&(!t.projects?.includes(3)||t.visitor||t.visits>=3||!t.cats.length||!c.at(8).length||t.food<7))return '需長夜測繪、食堂、住民與七份存糧，每站限三團'
 if((k===1||k===4)&&(c.beds<=population(t)||t.food+c.grown*3<(population(t)+1)*3))return '入住前需空床和至少三日食物'
 if(k===2&&t.food+20>c.store)return '糧倉需空出 20 份'
 if(k===3&&t.visitor&&t.cats.length<=1)return '請等旅客返航後再撤離最後一位住民'
 if(k===3&&!t.cats.length)return '沒有待返航的居民'
 if(fares[k]===undefined)return '未知航班'
 t.flight={kind:k,left:3};return ''
}
export const names=['栗子','星禾','琥珀','米糕','小滿','夜雨','銀杏','雲尾','山葵','冬至','墨墨','小麥']
export function log(t:Town,line:string){t.history.unshift('第 '+t.age+' 日　'+line);t.history.length=Math.min(12,t.history.length)}
export function step(t:Town,kg:number[],reserved=0){
 t.age++
 const news={cash:0,rp:0}
 const job=t.lots.find(l=>l.left>0)
 if(job){
  const trip=delivery(t,job)
  job.sent=Math.min(trip.mass,trip.sent+trip.perDay*250)
  if(job.sent===trip.mass){
   const speed=t.cats.some(c=>c.role===2)&&t.food>0&&!t.blackout?1.5:1
   job.left=Math.max(0,job.left-speed)
  }else if(trip.perDay){
   // Work may proceed on unloaded sections only.
   job.left=Math.max(Math.ceil(catalog[job.k][4]*(1-job.sent/trip.mass)*2)/2,job.left-1)
  }
  if(!job.left)log(t,catalog[job.k][0]+' 完工')
 }
 const c=capacity(t)
 const f=t.flight
 if(f&&--f.left<=0){
  const k=f.kind
  if(k===0&&kg.reduce((a,b)=>a+b,0)+reserved+2100>60000||(k===1||k===4)&&(c.beds<=population(t)||t.food+c.grown<population(t)+1||k===4&&!c.at(8).length)||k===2&&t.food+20>c.store){
   f.left=1
   if(!t.history[0]?.includes('等待卸載'))log(t,'等待卸載，請檢查床位與倉位')
  }else{
   if(!k)kg.forEach((_,i)=>kg[i]+=[1400,450,250][i])
   if(k===1){
    const id=t.serial++,n=names[(id-1)%names.length]
    t.cats.push({name:n+(id>names.length?'·'+id:''),role:t.cats.length%3,id})
   }
   if(k===2){t.food+=20;t.streak=0}
   if(k===3)t.cats.pop()
   if(k===4){t.visitor=7;t.activities=0}
   log(t,['工程物資抵達','新住民報到','二十份乾糧入庫','住民平安返航','訪客抵達觀景食堂'][k]);delete t.flight
  }
 }
 const r=capacity(t),n=population(t)
 t.water=r.water;t.yield+=r.grown
 const fed=t.food+r.grown>=n
 t.food=Math.max(0,Math.min(r.store,t.food+r.grown-n))
 const ok=fed&&r.beds>=n&&n>0
 if(n&&!ok){if(!t.blackout)log(t,'啟用應急避難艙，暫停研究'); t.blackout++}else t.blackout=0
 t.streak=ok&&r.grown>=n&&t.cats.length>=2?t.streak+1:0
 if(t.visitor&&ok&&r.at(8).length){
  if(excursion(t,r))t.activities=(t.activities??0)+1
  if(!--t.visitor){
   const tour=tours[t.visits++],award=(t.activities??0)>=5?tour[2]:0
   if(award||!tour[2])(t.souvenirs??=[]).push(t.visits-1)
   news.cash+=95+award
   log(t,tour[0]+' · '+(award||!tour[2]?tour[3]:'完成食宿，未達五次活動。')+' 報酬 '+(95+award)+' 萬銖')
   delete t.activities
  }
 }
 const topic=t.topic??0
 if(ok&&(!t.study||topic))t.notes=Math.min(5,t.notes+Math.min(r.at(5).length,t.cats.filter(x=>x.role===1).length))
 if(ok&&t.notes>=5&&r.at(9).length&&(!t.study||topic)){
   if(!topic){t.study=1;news.rp=12;news.cash+=60}
   else{(t.projects??=[]).push(topic);t.topic=0}
   log(t,projects[topic][0]+' · 研究完成')
 }
 const room=60000-reserved-kg.reduce((a,b)=>a+b,0)
 const {working,bonus}=mining(t,r.at(11),room)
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
 return news
}
