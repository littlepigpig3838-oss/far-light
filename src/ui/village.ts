import {civicMenu,civicChoose} from './civic-uses.ts'
import {captureDistrict,previewDistrict} from '../sim/district-plan.ts'
function portState(t:Town,l:Lot,layer:Network,online:Set<number>,present:Set<number>){
 const p=door(l),k=cell(p);if(!t[layer]&&(layer==='pipes'||layer==='cables'))return '✓已通（自動）';
 if(online.has(k))return '✓已通';if(present.has(k))return '×斷線';return '⌛待接';
}

import {pinWork,workQueue,applyTownPolicy,dispatchLocal,redirectLocal,paveRoad,terminals} from '../sim/traffic.ts'
import {prefabList} from '../sim/payload.ts';
import {groundSurvey} from '../sim/site.ts';
import {habitable} from '../render/habitat.ts'
import {constructionInfo,impact} from '../sim/construction.ts'
function buildReadout(l:Lot){if(!l.left&&!l.build)return '';const d=constructionInfo(l);return '<p>施工：'+d.label+' · 已安裝 '+d.installed+'% · 工地實收 '+d.sent+' / '+d.mass+' kg</p>'+(d.reason?'<p class="bad">'+d.reason+'</p>':'')+(d.history?'<small>'+d.history+'</small>':'')}
import {residentPage,annex,annexCost,radiusOf,kitQuote,paidOrder, compareSupply,roomReport,outlook,oreBonus,demolition,queue,prioritize,jobInfo,sampleReady,family,minor,adultDays,connected,availableFuel,revisit,milestones,progress,enroll,pauseLesson,inClass,safeDays,prices,owned,equip,conveyor,key as cell,capacity,deposit,tours,excursion,delivery,survey,autoLines,link,linePath,needsLine,type Network,door,type Point,projects,supply,recall,population,catalog,createTown,check,place,removeLot,step,fares,roles,log,type Town,type Lot } from '../sim/town.ts'
import {obstructed,type landingZones} from '../sim/site.ts'
import {panorama,type ViewPose} from '../render/panorama.ts'
import './village.css'
type Wallet={works?:{credit?:[number,number,number]},funds:number,returnReserve?:number,lifeReserve?:number,tech:Set<string>}
import {relayFee,dispatchRelay,relayQuote} from '../sim/relay.ts'
import type {Base} from '../sim/outpost.ts'
type Env={seed?:number,origin?:Base,others?:Base[],clock?:number,forecast?:number[],reserved?:number,paid?:(n:number)=>boolean,zones?:ReturnType<typeof landingZones>,name:string,t:Town,kg:number[],wallet?:Wallet|null,practice:boolean,save:()=>void,wait:(n:number)=>void}
const esc=(s:string)=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';')
const btn=(k:string,n:string,c='')=>`<button type="button" data-vc="${k}" class="${c}">${n}</button>`
const resumeView=new WeakMap<Town,{pose:ViewPose,layer:Network,tab:number,y:number,sel:number,fine:boolean}>()
let demo:Town|undefined,box:number[]=[]
export function practice(){
 if(!demo){
  demo=createTown(42);box=[17000,6500,4300]
  for(const [k,x,z] of [[1,-4,-4],[2,-4,0],[3,0,-4],[4,4,-4],[6,4,0]]){
   place(demo,box,{k,x,z,id:-1,r:0,left:0})
   demo.lots.at(-1)!.left=0
  }
  demo.food=21;demo.cats=[{id:31,name:'栗子',role:0},{id:32,name:'星禾',role:1}]
 }
 openVillage({name:'近月 · 風鈴灣',t:demo,kg:box,practice:true,save:()=>{},wait:()=>{}})
}
export function openVillage(env:Env){
 if(document.getElementById('village'))return
 const {t,kg,wallet}=env
 const d=document.createElement('dialog');d.id='village'
 d.innerHTML=`<header><strong>${esc(env.name)}${env.practice?' · 練習':''}</strong><div class="vs"></div>${btn('day1','過一天','main')}${btn('day7','七天')}${btn('close','離開')}</header>
 <div class="mapv"><div class="toolbar">${btn('home','全景')}${btn('in','＋')}${btn('out','－')}${btn('turn','轉視角')}${btn('rot','旋轉 R')}${btn('cancel','取消')}</div><div class="caption" role="status" aria-live="polite"></div></div><aside></aside>`
 document.body.append(d);d.showModal()
 const q=(s:string)=>d.querySelector<HTMLElement>(s)!,side=q('aside'),caption=q('.caption')
 let roleFilter=-1,rosterPage=0;
 let tool=0,rotation=0,tab=0,moving=-1,sel=-1,x=0,z=0,error='',msg='',confirm=0,dead=false
 // Only geometry is reversible. A construction edit or a new day ends the edit session.
 const undo:Record<Network,(Point[]|undefined)[]>={pipes:[],cables:[],belts:[],fuelLines:[]}
 function remember(previous:Point[]|undefined){
  const stack=undo[layer]
  stack.push(previous)
  if(stack.length>16)stack.shift()
 }
 function commitLines(){undo.fuelLines.length=undo.pipes.length=undo.cables.length=undo.belts.length=0}
 let layer:Network='pipes'
 let markingRoad=false,roadStart:Point|undefined,showTraffic=true,undoRoad:{day:number,added:Point[],count:number}|undefined
 let fine=false,pipe=0,from:Point|undefined
 function socket(x:number,z:number){
  const l=t.lots.find(l=>Math.abs(l.x-x)<1.5&&Math.abs(l.z-z)<1.5)
  return l?door(l):{x,z}
 }
 const forecast=(n=7)=>env.forecast?.slice(0,n)??Array.from({length:n},(_,i)=>[14,14,12,5,0,0,0][(t.age+i)%7])
 const room=()=>60000-(env.reserved??0)-kg.reduce((a,b)=>a+b,0)
 const view=panorama(q('.mapv'),t,tap,hover,env.zones,room)
 function exit(){if(dead)return;dead=true;view.close();d.close();d.remove();env.save()}
 d.oncancel=e=>{e.preventDefault();if(d.querySelector('.letter'))d.querySelector('.letter')?.remove();else if(tool||pipe||markingRoad)reset();else exit()}
 d.onkeydown=e=>{e.stopPropagation();if(e.key.toLowerCase()==='r'&&tool){rotation=(rotation+1)%4;hover(x,z)}}
 const draft=():Lot=>({k:tool,r:rotation,x,z,id:moving,left:0})
 function hover(a:number,b:number){
  if(markingRoad){const p=socket(Math.round(a),Math.round(b));view.layout(roadStart?linePath(t,roadStart,p):[p]);caption.textContent=roadStart?'選道路終點（每格 2 kg 金屬）':'選道路起點，可點建物接到氣閘';return}
  if(pipe){
   if(x===a&&z===b&&lastK===-pipe)return
   x=a;z=b;lastK=-pipe
   const p=socket(a,b),path=linePath(t,from??p,p)
   const count=pipe===1?Math.max(0,new Set([...(t[layer]??[]),...path].map(cell)).size-owned(t,layer)):0
   view.layout(path,layer==='cables')
   const need=prices[layer].map((v,i)=>Math.max(0,v*count-kg[i]));caption.textContent=path.length?(need.some(n=>n>0)?'× 材料不足，仍缺 '+need.join('/')+' kg · ':'✓ 可選路徑 · ')+(pipe===2?'拆除':'鋪設')+' · '+(from?'點選終點，共 '+path.length+' 格'+(count?' · 新增 '+count+' 節 · '+prices[layer].map(v=>v*count).join('/')+' kg':''):'點選起點，可直接點設施') :'× 無法通過，請換個位置'
   return
  }
  if(!tool||a===x&&b===z&&rotation===lastR&&lastK===tool)return
  x=a;z=b;lastR=rotation;lastK=tool
  const l=draft();error=obstructed(env.zones??[],l)?'請避開著陸載具與緩衝區':check(t,l)
  const prepaid=(t.prefabs?.[tool]??0)>0,orderCost=catalog[tool].slice(1,4).map((n,i)=>moving>=0||prepaid?0:i===0&&t.findings?.includes(7)?Math.ceil(Number(n)*.9):Number(n))
  if(!error&&moving<0){
   const lack=kg.map((n,i)=>Math.ceil(orderCost[i]-n))
   error=lack.map((n,i)=>n>0?['金屬','合金','電子'][i]+'缺 '+n+' kg':'').filter(Boolean).join('，')
  }
  view.ghost(l,!!error)
  const d=deposit(t,l)
  const seam=tool===3?d.label+' 冰層 · '+(200+(t.lots.some(a=>a.k===3&&a.id!==moving&&deposit(t,a).id===d.id)?0:d.bonusIce))+' kg／日（同區首井享加成）　':tool===11?d.label+' 礦區 · 餘 '+d.left+' 批'+(t.lots.some(a=>a.id!==moving&&a.k===11&&deposit(t,a).id===d.id)?' · 已有回收場':'')+'　':''
  const ground=survey(t,l),port=door(l),links=(['cables','pipes','fuelLines'] as const).filter(n=>needsLine(l,n)).map(n=>({cables:'電',pipes:'水',fuelLines:'油'}[n])+(!t[n]&&n!=='fuelLines'?'✓自動':t[n]&&connected(t,n).has(cell(port))?'✓已通':'⌛待接')).join('、')
  caption.textContent=(error?'× 不可放置：'+error+' · ':'✓ 可放置 · ')+catalog[tool][0]+' ('+x+', '+z+') · 坡 '+ground.slope.toFixed(1)+'°／地基 '+(ground.base*3).toFixed(1)+' m · '+seam+'日照 '+(t.sun??'平均')+' · 入口 '+port.x+','+port.z+' '+links+' · '+(prepaid?'預製套件':orderCost.join('/')+' kg')+(error?'':' · 點地面確認，R 旋轉')
 }
 let lastR=-1,lastK=-1
 function tap(a:number,b:number){
  if(markingRoad){const p=socket(Math.round(a),Math.round(b));if(!roadStart){roadStart=p;hover(a,b);return}const before=t.traffic?.roads.length??0;const err=paveRoad(t,kg,roadStart,p);if(err){caption.textContent=err;return}undoRoad={day:t.age,added:t.traffic!.roads.slice(before),count:t.traffic!.roads.length};msg='道路已鋪設，新貨單沿鋪面行駛';reset(true);return}
  if(pipe){
   const p=socket(a,b)
   if(!from){
    if(!linePath(t,p,p).length){caption.textContent='請點選範圍內的空地或設施';return}
    from=p;lastK=0;hover(a,b);return
   }
   const previous=t[layer]
   const err=link(t,from,p,pipe===2,layer,kg)
   if(err){caption.textContent=err;return}
   remember(previous)
   msg=pipe===2?'已拆除所選路段':'線路已鋪好'
   from=undefined;lastK=0;view.layout([]);view.refresh();env.save();draw();return
  }
  if(tool){
   hover(a,b)
   const problem=error||place(t,kg,draft())
   if(problem){caption.textContent=problem;return}
   commitLines()
   msg=moving<0?'工地已排入施工。推進日期查看進度。':'搬遷完成'
   reset(true)
  }else{
   const l=t.lots.find(l=>Math.abs(l.x-a)<1.5&&Math.abs(l.z-b)<1.5)
   if(l){sel=l.id;tab=0;confirm=0;draw();side.scrollTop=0}
  }
 }
 function reset(update=false){markingRoad=false;roadStart=undefined;view.inspect(-1);view.fine(false);pipe=0;from=undefined;view.layout();sel=moving=-1;tool=lastK=confirm=0;view.ghost();if(update){env.save();view.refresh()}draw()}
 function story(){
  const letter=document.createElement('div');letter.className='letter'
  letter.innerHTML=`<div>暖汐來信　／　第 ${t.ending} 日<h3>我們看見那一盞燈</h3>
  <p>今天破曉前，學校裡的孩子輪流趴在望遠鏡前。最小的那一隻說，遠方的星星，怎麼每隔幾秒就眨一次眼？</p>
  <p>我照你寄回的地層圖，在教室的牆上畫出了${esc(env.name)}。我畫了你們吃飯的地方，還有那座連著七日都收成的農場。</p>
  <p>明天輪到我們開燈。要是你們也看見了，就讓信標再眨兩下吧。</p>
  <p>—— 暖汐，海岬小學</p>${btn('continue','點亮信標，繼續生活')}</div>`
  d.append(letter)
 }
 let tutor=-1,dest=-1
 let quote:ReturnType<typeof relayQuote>=null
 function draw(){
  const roster=residentPage(t,roleFilter,rosterPage),browse=`<details${t.cats.length>24?' open':''}><summary>按職務與年齡瀏覽 · ${roster.n} 位</summary>${[[-1,'全部',t.cats.length],[-2,'幼兒',roster.kids],[-3,'成年待訓',roster.trainees],...roles.map((n,i)=>[i,n,roster.groups[i]])].filter(x=>x[2]||x[0]===-1).map(([i,n,total])=>btn('filter:'+i,n+' '+total,roleFilter===i?'on':'')).join('')}${roster.pages>1?`<p>${btn('prevPeople','上一頁')} ${roster.at+1}／${roster.pages} ${btn('nextPeople','下一頁')}</p>`:''}</details>`;
  const teacher=t.cats.find(c=>c.id===(t.lesson?.teacher??tutor)),student=t.cats.find(c=>c.id===t.lesson?.student)
  const c=capacity(t),n=population(t),job=workQueue(t)[0]
  const trip=job&&delivery(t,job),plan=conveyor(t,room())
  const fuel=layer==='fuelLines',online=connected(t,layer),present=new Set(t[layer]?.map(cell))
  const belt=layer==='belts',stock=owned(t,layer)
  const newParts=tab===4&&(fuel||belt||!t[layer])?Math.max(0,autoLines(t,layer).length-stock):0
  const second=workQueue(t)[1]
  const byBelt=plan.loads.some(m=>m.lot===job)
  const done=(k:number)=>c.at(k).length>0,has=(k:number)=>t.lots.some(l=>l.k===k)
  const goals=[
   [has(1)||has(13),'先放展翼電站。拖曳平移、滾輪縮放、右鍵拖曳改視角。'],
   [has(2),'留出氣閘和回站路線，建一座居住艙。'],
   [has(3)&&has(4),'放置融冰井和水耕溫室，接駁站會自動鋪設通路。'],
   [done(2)&&done(4)&&done(3),'按「過一天」推進工程。若缺電，再加一座電站。'],
   [n>0,'在「接駁」邀居民搭船入住。每隻貓每天吃一份口糧。'],
   [c.grown>=Math.max(2,n)||t.streak>=7,'蓋第二座溫室並補足供電。每座井可供兩座溫室，檢查水量。'],
   [n>=2,'在接駁站迎接第二位住民。'],
   [done(5)&&done(9),'建造地質觀測室和信標塔，檢查供電。'],
   [!!t.study,'在「居民」安排研究員收集五筆，將地層圖寄回暖汐。'],
   [done(8)&&t.streak>=7,'建觀景食堂，兩人一起連續自給七日。信標要有電。']
  ] as const
  const power=layer==='cables'
  const tour=tours[t.visits]
  const drawPower=c.gen-c.spare+Number(plan.total>0)
  const forecastLoad=drawPower+c.off.reduce((s,a)=>s+catalog[a.k][5],0)
  let reserve=c.stored
  const warning=t.sun===undefined?-1:forecast().findIndex(v=>{
   reserve=Math.min(c.storage,reserve+v*(c.at(1).length+c.at(20).length/6+10*c.at(31).length)+3*c.at(13).length-forecastLoad)
   return reserve<0
  })
  const next=!t.lots.some(a=>a.k===1)&&kg[0]<180?t.flight?'推進日期等待建材包到站。':'先到「接駁」訂建材包，三日後到貨。':c.dry.length?'到「工程」把橘色管線連回接駁站，或恢復自動配管。':''
  const goal=goals.findIndex(v=>!v[0])
  const l=t.lots.find(l=>l.id===sel)
  q('.vs').textContent='第 '+t.age+' 日　'+n+'/'+c.beds+' 在站　電 '+drawPower+'/'+c.current+(t.sun!==undefined?'　儲 '+c.stored+'/'+c.storage:'')+'　糧 '+t.food+'/'+c.store+(t.packed?'　備 '+t.packed:'')+'　水 '+Math.round(t.water)+' kg'+(wallet?'　'+Math.floor(wallet.funds)+' 萬銖':'')
  caption.innerHTML='拖曳平移 · 右鍵轉向 · 滾輪縮放 · 點貓名跟隨<small>'+ (pipe?'點選兩端 · 取消退出':job?catalog[job.k][0]+' · 到料 '+trip!.sent+'/'+trip!.mass+' kg':c.dry.length?'管網未接通':c.unwired.length?'電纜未接通':c.off.length?'供電不足':t.blackout?'應急避難':c.grown<n?'收成不足':'運作正常')+'　每日收成 '+c.grown+' ／ 消耗 '+n+'</small>'
  const y=side.scrollTop
  const tabs=['建造','居民','接駁','來信','工程']
  side.innerHTML='<nav>'+tabs.map((v,i)=>btn('tab'+i,v,i===tab?'on':'')).join('')+'</nav>'+
  (t.seen&&!t.ending?'':`<div class="guide">${t.ending?btn('ending','重讀結局 · 遠方有光')+'<small>來信 · 紀念章 '+Object.keys(t.awards??{}).length+' / 5</small>':'<small>燈塔計畫　'+(goal<0?10:goal+1)+' / 10</small>'+(next||goals[goal]?.[1]||'再過一天，等候來信。')}</div>`)+
  (n>c.grown?'<p class="bad">按目前收成每日缺 '+(n-c.grown)+' 份，含備糧還能供應 '+Math.floor((t.food+(t.packed??0))/(n-c.grown))+' 日，未計接駁。</p>':'')+
  (t.blackout?'<p class="bad">應急避難中 · 請補糧並恢復居住供電</p>':'')+
  (warning>=0?'<p class="bad">按目前負載，第 '+(t.age+1+warning)+' 日可能缺電。可加儲能櫃、同位素電源，或為工業設定夜停。</p>':'')+
  (c.paused.some(a=>a.nightStop&&t.sun===0)?'<p>夜停 · '+c.paused.filter(a=>a.nightStop&&t.sun===0).map(a=>catalog[a.k][0]).join('、')+'</p>':'')+
  (c.unwired.length?'<p class="bad">電纜未接　'+c.unwired.map(l=>catalog[l.k][0]).join('、')+' · 到工程頁切換電網</p>':'')+
  (c.idle.length?'<p class="bad">回收場待命 · '+c.idle.map(a=>deposit(t,a).label+(deposit(t,a).left?' 同區共用':' 已採完')).join('、')+'，可搬遷至新區。</p>':'')+
  (c.dry.length?'<p class="bad">未接水管　'+c.dry.map(l=>catalog[l.k][0]).join('、')+' · 到工程頁連回接駁站</p>':'')+
  (c.off.length?'<p class="bad">停電　'+c.off.map(l=>catalog[l.k][0]).join('、')+'</p>':'')+
  (msg?'<p class="note">'+esc(msg)+'</p>':'')+
  (t.incoming?'<p>轉運 · '+esc(t.incoming.origin)+' → '+esc(t.incoming.passenger?.name??'20 份糧')+' · '+(t.incoming.left?'還有 '+t.incoming.left+' 日':'等候泊位或空倉')+'</p>':'')+
  (t.waiting?'<p class="bad">'+esc(t.waiting.passenger.name)+' 正在接駁站等待。恢復空床、供電和口糧後自動入住，仍可訂購建材和糧食。</p>':'')+
  (t.flight?'<p>接駁船 · '+(t.flight.kind===0?'材料':t.flight.kind===1?'入住':t.flight.kind===2?'口糧':t.flight.kind===4?'旅客':'返程')+' · '+t.flight.left+' 日後到站</p>':'')+
  (tab===4?`
  <details><summary>站內貨車與道路</summary><p>接駁站和通電的冷藏分倉可裝卸口糧。每車 10 份，每日走 12 格；裝車立即扣庫，抵達後才入庫。未鋪路時越野，鋪路後須接通兩端氣閘。</p>${btn('roadPlan','鋪設道路')} ${undoRoad?.day===t.age&&!t.traffic?.run?btn('roadUndo','撤銷新路'):''} ${t.traffic?.roads.length?btn('roadReset','撤除鋪面'):''} ${btn('vehicles',showTraffic?'關閉車流動畫':'顯示車流動畫')}<small>道路 ${t.traffic?.roads.length??0} 格 · 已卸 ${t.traffic?.delivered??0} 份</small>${(()=>{const all=terminals(t),opt=(id:number)=>all.map(a=>'<option value="'+a.id+'"'+(a.id===id?' selected':'')+'>'+catalog[a.k][0]+' #'+a.id+'（'+(a.k===0?t.food:a.rations??0)+' 份）</option>').join('');const run=t.traffic?.run;if(run)return '<p>貨車 #'+run.id+'：'+(run.note||'運送中')+' · 車載 '+run.loaded+' 份，剩 '+(run.path.length-1-run.at)*3+' m</p><label>改送至 <select id="vt-to">'+opt(run.to)+'</select></label>'+btn('localRedirect','確認改送');return all.length<2?'<small>建成冷藏分倉即可開站內班車。</small>':'<label>取貨 <select id="vt-from">'+opt(all[0].id)+'</select></label><label> 卸貨 <select id="vt-to">'+opt(all[1].id)+'</select></label><label> 份數 <input id="vt-count" type="number" min="1" max="10" value="5" style="width:4em"></label>'+btn('localSend','裝車出發')})()}</details>
  ${t.sun!==undefined?'<details open><summary>下一日每座展翼電站供 '+t.sun+' · 儲電 '+c.stored+' / '+c.storage+'</summary><small>未來七日每座電站發電量</small><p>'+forecast().join('　')+'</p><small>表頭為用電／發電。電池補足缺口，餘電自動入庫。供電預警假設負載固定，未計即將完工的設施。</small></details>':env.practice?btn('sun','練習長夜供電'):'<small>舊站保留平均供電。</small>'}
  <div class="foot">${btn('belt','輸送帶',belt?'on':'')}${btn('water','水網',!fuel&&!power&&!belt?'on':'')}${btn('power','電網',power?'on':'')}${btn('gas','燃料',fuel?'on':'')}</div>
  ${fuel?`<h3>燃料管 · 連通 ${Math.floor(availableFuel(t))} kg</h3>
  <p>預計製造 ${c.product} kg／日 · 已鋪 ${t.fuelLines?.length??0} 節 · 備用 ${stock-(t.fuelLines?.length??0)} 節</p>
  <small>完成地層圖後建造冰水電解站和低溫燃料槽，三者須與接駁站連通。每批耗電 4、用水 ${t.projects?.includes(4)?180:200} kg，灌溉後保留 400 kg。飛船靠站 300 公尺內可加油，儲槽每日共用 5 噸泵量。</small>
  <article>${btn('network','自動佈管 · 新增 '+newParts+' 節')}${btn('pack','收起全線')}<small>每節金屬／合金／電子 4／2／1 kg。橘色通油，紅色斷線。</small>`:belt?`<h3>輸送帶預排 · ${plan.total} / 2,000 kg</h3>
  <p>已鋪 ${t.belts?.length??0} 節 · 備用 ${(t.sections??0)-(t.belts?.length??0)} 節</p>
  <small>每節金屬 6、合金 2、電子 1 kg。拆除或復原回收成備用節，不退原料。自動佈線會重排所有輸送帶。</small>
  <article>${btn('network','自動佈線 · 新增 '+newParts+' 節')} ${btn('pack','收起全線')}
  <p>${!c.spare?'無餘電 · 工程車接手':plan.total?'使用 1 單位餘電':'待命 · 檢查線路、倉位與礦量'}</p>
  <small>從接駁站接往工地，可提前配送已預留建材。再送收成，每份 2 kg。日糧留足四天且至少四份，多餘收成封存備援（最多${t.projects?.includes(5)?10:6}份，缺糧自動取用）。剩餘運量支援回收場每日多採一批，消耗同區礦量。綠燈接通、紅燈斷線。</small>
  ${t.manifest?.length?'<details><summary>第 '+t.age+' 日實收 · '+t.manifest.length+' 箱</summary>'+t.manifest.map((m,i)=>'<small>'+(i+1)+' · '+({save:'存糧 → ',fetch:'取糧 ← ',rover:'工程車 01 → ',helper:'工程車 02 → ',belt:'輸送帶 → ',food:'收成 ← ',ore:'礦材 ← '})[m.mode]+catalog[m.k][0]+' #'+m.id+' · '+m.kg+' kg</small>').join('')+'</details>':''}
  <small>下一日預排僅供操作 · 同一段先出後回。場景箱件只回放本日實收，每箱最多 250 kg，跨日才結算。</small>
  ${plan.loads.map(m=>'<small>'+(m.inbound?'回站 ← ':'送往 → ')+catalog[m.lot.k][0]+' #'+m.lot.id+' · '+m.kg+' kg</small>').join('')}`:`<h3>${power?'電網':'水網'} · ${t[layer]?'手動':'自動'}</h3>
  <small>${power?'電站和耗電設施都要接回接駁站。金色表示接通，紅色斷線。可拆除工廠支線，優先保住生活區。':'接駁站蓄水。融冰井、溫室、垂直農場、循環艙需連回站內。藍色已連通，橘色斷線。'}</small>
  <p>手動專用節段 · 每節金屬／合金／電子 ${prices[layer].join('／')} kg</p>
  <small>自動基礎管線隨設施附贈。手動已鋪 ${t[layer]?.length??0} 節，備用 ${stock-(t[layer]?.length??0)} 節。拆除、復原、回自動均保留節段。${!t[layer]?'接手需補 '+newParts+' 節，共 '+prices[layer].map(v=>v*newParts).join('／')+' kg。':''}</small>
  <article>${btn('network',power?(t.cables?'恢復自動配電':'接手現有電網'):(t.pipes?'恢復自動配管':'接手現有管網'))}`}
  ${undo[layer].length?btn('undo','復原上一步')+'<small>本層可復原 '+undo[layer].length+' 步，施工、跨日或退出後結束。</small>':''}
  <small>${fuel?'點接駁站及油槽或電解站鋪設。':belt?'可點接駁站再點工地、溫室、農場或回收場，也能在地表逐段規劃。':power?'電纜可與水管共用走廊。':'手動保溫管節水 10%。'}手動模式新建或搬遷後需自行接通。恢復自動將重排本層。</small>
  ${fuel||belt||t[layer]?'<div class="foot">'+btn('lay',belt?'鋪帶':power?'鋪線':'鋪管',pipe===1?'on':'')+btn('cut',belt?'拆帶':power?'拆線':'拆管',pipe===2?'on':'')+btn('cancel','完成')+'</div><small>點起點與終點，沿途自動繞開地基。可分段接支線。點設施會選取氣閘。</small>':''}</article>
  <p>✓已通　×斷線（已有節段未通本站）　⌛待接（未鋪至端點）</p>
  <div class="foot">${t.lots.filter(a=>needsLine(a,layer)||!a.k).map(a=>btn('port'+a.id,catalog[a.k][0]+' #'+a.id+' · '+portState(t,a,layer,online,present)+' ('+door(a).x+','+door(a).z+')')).join('')}</div>
  <details><summary>分區測量 · 礦量與冰層</summary><small>依地圖座標，東西與南北皆以 ±4.5 格為界。每區只供一座回收場，搬遷與拆除不會補礦。每區第一座運轉的井可獲取額外冰水。</small><div class="lots">${Array.from({length:9},(_,i)=>{const d=deposit(t,{x:(i%3-1)*9,z:(Math.floor(i/3)-1)*9});return btn('zone'+i,d.label+' · '+d.left+' 批／冰 +'+d.bonusIce)}).join('')}</div></details>
  ${t.lots.some(l=>l.k===14)?'<h3>工程車 02</h3>'+(c.at(14).length&&second?btn('helper','跟車查看')+'<p>'+catalog[second.k][0]+' #'+second.id+' · '+(plan.loads.some(m=>m.lot===second)?'輸送帶到料':delivery(t,second).sent+' / '+delivery(t,second).mass+' kg')+' · 剩餘 '+second.left+' 日</p>':'<small>待命 · 需完工通電且有兩處工地</small>'):'<small>傳回地層圖後，可建機動工程庫，並行施工。</small>'}
  <h3>港口實際作業</h3><p>${t.portVisit?.day===t.age?['工程補給','住民接駁','糧食補給','返程接駁','旅客接駁'][t.portVisit.kind]+' · 實收 '+t.portVisit.cargoKg+' kg · 停靠 #'+(t.portVisit.dock??0)+' · 本日靠港回放':'本日無接駁交收，碼頭待命'}</p>${t.surfaceMelter?'<small>實地勘測設備：回收式表層融冰器 · '+(t.surfaceMelter.enabled?'已啟用':'已停用')+'</small>':''}
  <h3>工程車 01</h3>${btn('rover','跟車查看')}
  <p>${byBelt?'輸送帶配送，車輛待命':job?catalog[job.k][0]+' · 已運 '+trip!.sent+' / '+trip!.mass+' kg<br>單程 '+trip!.distance*3+' m · 每日最多 '+trip!.perDay+' 趟<br>'+(trip!.load?'下一車 '+trip!.load+' kg':'已卸完，組裝中')+' · 剩餘工量 '+job.left+' 日':'接駁站待命'}</p>
  <small>每趟 250 kg，建材在下單時全數預留。兩車輪流通過接駁站，按日並行施工。下方工量為預估；全景只回放本日實際交收的車次，推進日期才會結算。坡度超過 13° 無法設置支腳。</small>`:
  tab===0?`
  ${l?`<article><b>${catalog[l.k][0]}</b> · ${l.left?'剩餘工量 '+l.left+' 日':l.build?.pending?'等待通電試車':c.paused.includes(l)?l.k===14||l.k===15?'待命':'夜停':c.unwired.includes(l)?'電纜斷線':c.dry.includes(l)?'斷水':c.off.includes(l)?'斷電':'已完工'}<small>${catalog[l.k][6]}</small>${buildReadout(l)}${civicMenu(t,l,btn,c)}${!l.left&&!l.build?.pending&&l.k===17?'<p>密封糧 '+(l.rations??0)+' / 40 份</p>'+btn('drain',l.drain?'恢復自動調度':'送回接駁站')+'<small>接通輸送帶後，主倉保留四日且至少四份，多餘入庫，不足自動回送。主倉滿時等待空位。</small>':''}
  ${!l.left&&l.k===16?'<p>燃料 '+(l.fuel??0).toFixed(1)+' / 5000 kg · '+(c.tanks.includes(l)?'已接通':'未接通')+'</p>'+(l.fuel?btn('vent',confirm===-100-l.id?'確認排空燃料':'排空燃料'):''):''}
  ${l.k===3?'<small>'+deposit(t,l).label+' 區取水加成 +'+deposit(t,l).bonusIce+' kg／日，同區僅一次。全站可取 '+c.flow+' kg／日。先供灌溉，再儲存餘水，水箱上限 800 kg。</small>':''}${l.k===11?'<small>'+deposit(t,l).label+' 礦區 · 餘 '+deposit(t,l).left+' 批 · '+(c.idle.includes(l)?'待命':kg.reduce((a,b)=>a+b,0)+(env.reserved??0)+(32*oreBonus(t))>60000?'倉位不足':[24,6,2].map(v=>v*oreBonus(t)).join('／')+' kg')+'</small>':''}${t.sun!==undefined&&[5,9,11].includes(l.k)?btn('night',l.nightStop?'恢復全日運作':'無日照時停機'):''}${habitable(l)?btn('inside','艙內生活')+'<small>掀開上蓋，觀察實際值勤與換班。按全景返回。</small>':''}${l.id?'<div class="foot">'+(l.left?btn('hold',l.hold?'復工':'暫停工程')+btn('first','全站優先施工')+btn('pin0',t.traffic?.pins?.[0]===l.id?'取消 01 專車':'指定工程車 01')+(c.at(14).length?btn('pin1',t.traffic?.pins?.[1]===l.id?'取消 02 專車':'指定工程車 02'):''):'')+btn('move','移動')+btn('remove',confirm===l.id?'確認拆除':'拆除')+'</div>':''}</article>`:''}
  <p>金屬 ／ 合金 ／ 電子 <small>${kg.map(Math.floor).join('　／　')} kg</small></p>
  ${prefabList(t)?'<article><b>實際卸載的預製設施</b><p>'+prefabList(t)+'</p><small>選同類建築時優先用完整套件，不再扣一次原料。</small></article>':''}
  <article><b>工區範圍 · ${radiusOf(t)*6} m 見方</b><p>${radiusOf(t)<96?`擴至 ${(radiusOf(t)+16)*6} m，原有配置不移動。需 ${annexCost(t).join('／')} kg。${btn('annex','勘測並擴區')}`:'已完成六期擴區。'}</p><small>${(t.landYears??[]).map(e=>'第 '+e.day+' 日擴至 '+(e.radius*6)+' m').join('；')}</small></article>
  ${btn('snap',fine?'精細定位 · 0.3 m':'格線吸附 · 3 m')}
  ${tool?'<article>'+catalog[tool][0]+' · '+catalog[tool][6]+'<small>點地面放置，紅色表示無法施工。</small></article>':''}
  <div class="lots">${catalog.map((a,k)=>k&&(k!==14||t.study)&&(k!==12||t.sun!==undefined)?btn('put'+k,a[0]+'<small>'+a.slice(1,4).join(' / ')+'</small><small>'+a[4]+' 日 · '+(k===1&&t.sun!==undefined?'供電 '+t.sun:k===12?'儲能 36':a[5]<0?'供電 '+(-a[5]):'耗電 '+a[5])+'</small>',tool===k?'on':''):'').join('')}</div>
  <h3>艙內生活</h3><div class="foot">${t.lots.filter(habitable).map(l=>btn('inside'+l.id,catalog[l.k][0]+' #'+l.id)).join('')||'先完成居住艙或工作艙。'}</div>
  <h3>廠區藍圖</h3><small>以接駁站為原點，保留現有管網，自動補線與派車。藍圖存於本機，重存會覆蓋同一格。</small>
  <div class="foot">${[1,2,3].map(i=>btn('record'+i,confirm===-200-i?'確認覆寫 '+i:'儲存 '+i)+btn('apply'+i,confirm===-300-i?'確認開工 '+i:'試算 '+i)).join('')}</div>
  <h3>位置與施工順序</h3><div class="foot">${[...queue(t),...t.lots.filter(a=>!a.left||a.hold)].map(l=>btn('lot'+l.id,catalog[l.k][0]+(l.left?(l.hold?' · 暫停 ':' · ')+constructionInfo(l).label:l.build?.pending?' · 待試車':''))).join('')}</div>`:
  tab===1?`<details><summary>全站營運政策</summary><small>一次設定全站，不必逐人指派。0 表示不再擴張；不會遣返既有居民或取消在途航班。</small>
  <p><label>自然成長目標 <input id="vp-grow" type="number" min="0" max="1000" value="${t.target??0}" style="width:5em" ${t.study?'':'disabled'}></label> <label>移民目標 <input id="vp-invite" type="number" min="0" max="1000" value="${t.settlers??0}" style="width:5em"></label></p>
  <p><label>安全糧（日） <input id="vp-food" type="number" min="1" max="90" value="${t.foodDays??7}" style="width:4em"></label> <label>優先職務 <select id="vp-job"><option value="-1">依需求</option>${roles.slice(0,t.study?roles.length:3).map((v,i)=>'<option value="'+i+'"'+(t.priorityRole===i?' selected':'')+'>'+v+'</option>').join('')}</select></label></p>
  <p><label><input type="checkbox" id="vp-jobs" ${t.roster?'checked':''}> 自動派工</label> <label><input type="checkbox" id="vp-supply" ${t.auto?'checked':''}> 缺糧時依預算叫貨</label></p>
  ${btn('applyPolicy','套用全站政策')}<small>接駁、座位、床位及預算仍逐班檢查。已鎖定的職務和師生不改派。</small></details><details open><summary>本站承載與供應</summary><p>${outlook(t,forecast())}</p>${(()=>{const c=roomReport(t,forecast()),q=compareSupply(t,30); return `<p>未計外援的七日保守試算：可用床 ${c.beds}、最差維生供電 ${c.worstBeds} 床、水源可供 ${c.worstWater} 人、最少日產糧 ${c.worstFood}。瓶頸：${c.limits.join("、")}。預報連續無日照最長 ${c.longestDark} 日，夜間保守可用電量 ${c.darkEnergy.toFixed(1)} 單位日。可先增加最小項的設施；短住可預訂到期前實際送達的補給，不必強求自給。在站 ${c.occupants}、預約／在途 ${c.committed}，可再接 ${c.remaining} 人。</p><details><summary>比較同一批 ${q.n} 人未來 30 日供應</summary>${q.cases.map(x=>`<p>${x.label}：進口總重 ${x.kg} kg（含新增建材），${x.flights} 班糧、預估接駁與採購費 ${x.fee} 萬銖，新增用電 ${x.power}。</p>`).join('')}<small>假設光照、供水與現有設備維持目前條件，新增建材全進口，不計施工工期、建材運價及當地替代材料。${q.short?'仍缺 '+q.short+' 份／日，先改善水電或減少常駐。':''}${q.breakEven?'相同運量下約 '+q.breakEven+' 天抵回新增建材質量。':'在此期間無可驗證的運量回本。'}</small></details>`})()}<small>按當前供電估算。溫室需 400／100／50 kg、電 2，日增一份。循環艙需 450／150／500 kg、電 2，最多節水 120 kg／日。每位返程日減一份消耗，接駁費 ${fares[3]} 萬銖。運糧每 20 份 ${fares[2]} 萬銖，需三日。</small></details><h3>聚落研究</h3>
  <p>${projects[t.topic??0][0]} · ${Math.min(t.notes,5)} / 5</p>
  <small>每座通電的觀測室配一位研究員，滿五筆資料由信標傳回。首份地層圖完成後可選進階研究。</small>
  ${t.topic&&!sampleReady(t,t.topic,c)?'<p class="bad">缺少課題指定人員、研究前置或樣本來源。</p>':''}
  ${t.topic?btn('cancelstudy','放棄本題進度') :''}
  ${t.study?projects.slice(1).map(([a,b],j)=>'<article>'+(t.projects?.includes(j+1)?'✓ '+a:t.topic===j+1?'研究中 · '+a:t.backlog?.includes(j+1)?btn('unqueue'+(j+1),'移除排程 '+a):t.topic?btn('enqueue'+(j+1),'排入 '+a):btn('study'+(j+1),a))+'<small>'+b+'</small></article>').join(''):''}
  ${t.study?`<h3>在站實習</h3>
  <small>指定導師，再選學員。兩人離開原職，優先使用學院，無學院時占用一座觀測室。供餐、住宿和教室正常才累計課時，五日後轉任導師職務。改派或返航會停課。</small>
  <small>持證值勤時，農藝節水從 10% 提高至 15%，研究每題首日多一筆，工程車日行程從 36 增至 45 格。各項不疊加。</small>
  ${t.lesson&&teacher&&student?'<article>'+teacher.name+' → '+student.name+' · '+roles[t.lesson.role]+' '+(student.training?.[t.lesson.role]??0)+' / 5 日'+((c.at(5).length||c.at(18).length)&&!t.blackout?'':' · 暫停中')+btn('pause','暫停課程')+'</article>':teacher?'<p>'+teacher.name+' · 選擇學員</p>'+btn('pause','取消選擇'):''}`:''}
  ${t.study?`<h3>家庭計畫</h3>
  <small>幼貓 ${t.cats.filter(a=>minor(t,a)).length} · 成年待訓 ${t.cats.filter(a=>a.role<0&&!minor(t,a)).length} · 受訓可工作 ${t.cats.filter(a=>a.role>=0).length}</small>
  <p>${t.target?'目標 '+t.target+' 人 · '+(t.nursery??0)+' / 90 日':'自然成長關閉'}</p>
  <small>${family(t,c)||'生活條件足夠，家庭計畫進行中'}。每名幼貓占一床，次日起每日吃一份。兩年後須實習才可任職。條件不足保留進度，關閉不減人口。</small>
  <div class="foot">${btn('limitup',t.target?'目標 +1':'開啟 · 增加一人')}${t.target?btn('limitdown','目標 −1')+btn('limitoff','關閉'):''}</div>
  ${btn('day30','推進 30 日')}<small>與七日推進共用接駁頁預警設定。</small>`:''}
  <h3>自動移民與派工</h3>
  <article>移民目標 ${t.settlers??'關閉'}<div class="foot">${btn('inviteup','＋1')}${t.settlers?btn('invitedown','−1')+btn('inviteoff','停止邀請'):''}${btn('safefood','安全口糧 '+(t.foodDays??7)+' 日')}</div><small>空床、常態收成與安全存糧足夠才邀請，每班一位，費用 ${fares[1]} 萬銖。降低目標不會驅離居民。</small></article>
  ${btn('roster',t.roster?'自動派工中 · 切回手動':'啟用自動派工')}
  ${t.roster?'<details><summary>優先職務 · '+(roles[t.priorityRole??-1]??'依需求')+'</summary><small>訪客與家庭優先，再補指定職務、研究、農業與施工。鎖定者與師生不改派。</small><div class="lots">'+roles.slice(0,t.study?roles.length:3).map((v,i)=>btn('pref'+i,v,t.priorityRole===i?'on':'')).join('')+'</div></details>':''}
  <h3>今日值勤</h3><details><summary>職務手冊</summary>${roles.map((v,j)=>'<p>'+v+' · '+jobInfo[j]+'</p>').join('')}</details><p>自給 ${t.streak} 日 · 累計收成 ${t.yield} 份</p>
  <small>農藝師節水 10%，研究員採集樣本，工程師各負責一處工地加速 50%。同處不疊加。接駁居民與船上組員分開計算。</small>
  ${browse}${t.cats.length?roster.items.map(({a,i})=>'<article>'+btn('cat'+a.id,esc(a.name)+' ↗')+'　'+(inClass(t,a.id)?t.lesson?.teacher===a.id?'導師':'學員':a.role<0?minor(t,a)?'幼貓 · '+(adultDays-t.age+a.born!)+' 日後成年':'成年待訓':roles[a.role])+
   (a.role>=0?btn('pinjob'+i,a.locked?'解除鎖定':'鎖定職務'):'')+(t.study&&!t.lesson?(teacher?teacher!==a&&!minor(t,a)&&!a.diploma?.[teacher.role]?btn('student'+a.id,'跟班 '+(a.training?.[teacher.role]??0)+'/5'):'' :a.role<0?'':btn('tutor'+a.id,'擔任導師')):'')+
   roles.map((v,j)=>{const d=a.diploma?.[j];return d?'<small>✓ '+v+' · 第 '+d.day+' 日 · 導師 '+esc(d.mentor)+'</small>':''}).join('')+(a.role<0?'':'<details><summary>改派 · '+roles[a.role]+'</summary><div class="lots">'+roles.slice(0,t.study?roles.length:3).map((v,j)=>btn('role'+i+'-'+j,v,a.role===j?'on':'')).join('')+'</div></details>')+'</article>').join(''):'先建造居住艙，再安排接駁。'}`:
  tab===2?`<h3>暖汐委託接駁</h3>${t.flight&&t.flight.origin===undefined?btn('recall','取消航班並退費'):''}<p>三日抵達，一次一班。每趟由承運方提供船舶。</p>${['建材包 · 1400／450／250 kg','邀請一位居民','二十份乾糧','最後入住的在職居民返航',...(t.projects?.includes(3)&&tour?['接待 · '+tour[0]]:[])].map((n,i)=>'<article>'+btn('flight'+i,n)+'<small>'+ (wallet?(!i?kitQuote(wallet).cash+' 萬銖（已先用舊建材折抵，含運費）':fares[i]+' 萬銖'):'免收費')+'</small></article>').join('')}
  ${t.flight?.origin!==undefined?'<p>來自 '+esc(t.flight.origin)+' · '+esc(t.flight.passenger?.name??'20 份糧')+' · 已出發，不可撤回</p>':''}
  ${env.origin?`<h3>站間轉運</h3><small>委託承運方轉運，燃料由本站低溫槽提供。航程含候窗，出發後不可撤銷。目的站保留移民床位，貨物到站後等倉位。航程中仍可叫貨。</small>
  ${t.outbound?'運輸中 · '+t.outbound+' 日':env.others?.length?env.others.map((b,j)=>btn('dest'+j,esc(b.name),j===dest?'on':'')).join(''):'需先在另一地面據點開啟聚落。'}
  ${!t.outbound&&dest>=0?(quote?'<article>'+quote.days+' 日 · 燃料 '+quote.fuel+' kg · '+relayFee(t,quote.fee)+' 萬銖 · 運糧 '+relayFee(t,quote.fee,true)+' 萬銖<br>本站可用燃料 '+Math.floor(availableFuel(t))+' kg<br>'+btn('sendfood','送 20 份主倉糧')+browse+roster.items.filter(({a})=>a.role>=0).map(({a})=>btn('sendcat'+a.id,'遷居 · '+esc(a.name))).join('')+'</article>':'<p>目前找不到可用航線。</p>'):''}`:''}
  <article>${btn('guard',t.ignoreRisk?'啟用七日預警停表':'停用七日預警停表')}<small>只影響本站七日與 30 日推進，按現有收成、日照和接駁預算推算，在避難前停下。仍可逐日推進。</small>${btn('auto',t.auto?'停用自動補糧':'啟用自動補糧')}
  <small>每日結算若有缺口且庫存不足 ${t.foodDays??7} 日，預留 ${wallet?.returnReserve??100} 萬銖後自動訂購 20 份。需可用航班及倉位，急缺時請手動安排。</small></article>
  ${t.projects?.includes(3)?tour?'<article><b>'+tour[0]+' · '+(t.visits+1)+' / 3</b>'+(env.paid?.(t.visits+1)?'<p class="bad">本天體已請款，本次為交流訪問，無報酬。</p>':'')+'<p>一張空床、七份存糧。供餐七日後返程，基本報酬 95 萬銖。</p>'+tour[1]+(tour[2]?'<small>至少五次活動加 '+tour[2]+' 萬銖。今日'+(excursion(t,c)?'可安排':'條件不足')+'，不影響返程。</small>':'')+(t.visitor?'<p>餘 '+t.visitor+' 日 · 已完成 '+(t.activities??0)+' 次活動</p>':'')+'</article>':'<h3>交流回訪</h3><small>三團已返航。可補齊紀念品，仍須供餐七日，不另給付報酬。</small>'+tours.map((v,j)=>t.souvenirs?.includes(j)?'<p>✓ '+v[0]+'</p>':'<article>'+(t.replay===j?'回訪中 · '+v[0]+' · 有效活動 '+(t.activities??0)+' / 5 日':btn('again'+j,v[0]))+'<small>'+v[1]+'</small></article>').join(''):''}
  <small>飛行器與零件由母星採購。建材共用外站倉庫。食物與水由地面生活區管理。</small>`:
  `<h3>致第一批拓荒者</h3><p>海岬小學問，能不能在遠方種出一頓晚餐？如果可以，請讓兩位夥伴在窗前開飯，再用信標向我們招手。</p><p>地層圖 ${t.study?5:Math.min(t.notes,5)} / 5　${t.study?'已寄出':'待傳送'}<br>自給 ${t.streak} / 7 日</p>
  <h3>聚落紀念章</h3><small>紀念章陳列在觀景食堂，僅作紀念。旅客活動需達成行程要求，三團結束後可在接駁頁邀請缺件團體回訪。</small>
  ${milestones.map(([name,goal,letter],i)=>{
   const a=t.awards?.[i]
   return '<article>'+(a?'✓ ':'')+name+'<small>'+goal+' · '+(a?'第 '+a.day+' 日 '+esc(a.who):progress(t)[i])+'</small>'+(a?'<p>'+letter+'</p>':'')+'</article>'
  }).join('')}
  ${t.visits?'<h3>旅行剪貼簿</h3>'+tours.slice(0,t.visits).map((v,i)=>'<article>'+v[0]+'<small>'+(t.souvenirs?.includes(i)||!i?v[3]:'食宿行程完成，未取得活動紀念品。')+'</small></article>').join(''):''}
  ${btn('guide',t.seen?'顯示教學':'收起教學')}${env.practice?' '+btn('restart','重新練習'):''}<h3>生活日誌</h3>${t.history.map(a=>'<p>'+esc(a)+'</p>').join('')}`)
  side.scrollTop=y;msg=''
 }
 d.onclick=e=>{
  const k=(e.target as Element).closest('button')?.dataset.vc
  if(!k)return
  const i=Number(k.match(/\d+/)?.[0]??0)
  const l=t.lots.find(l=>l.id===sel)
  if(k.startsWith('filter:')){roleFilter=Number(k.slice(7));rosterPage=0;draw();return}
  if(k==='prevPeople'||k==='nextPeople'){rosterPage=residentPage(t,roleFilter,rosterPage+(k==='prevPeople'?-1:1)).at;draw();return}
  if(k==='annex'){const error=annex(t,kg,env.origin?groundSurvey(env.origin):undefined);if(error){msg=error;draw();return;}exit();openVillage(env);return}
  if(k==='close'){exit();return}
  if(k==='restart'){exit();demo=undefined;practice();return}
  if(k==='ending'){story();return}
  if(k==='continue'){d.querySelector('.letter')?.remove();view.signal();return}
  if(k==='sun'&&env.practice){t.sun=forecast()[0];msg='啟用七日循環，重新練習可重設。';reset(true);return}
  if(k==='drain'&&l?.k===17){l.drain=!l.drain;reset(true);return}
  if(k==='vent'&&l?.k===16){
   if(confirm!==-100-l.id){confirm=-100-l.id;msg='燃料將永久排放，再按一次確認。';draw();return}
   l.fuel=0;reset(true);return
  }
  if(k==='night'&&l&&[5,9,11].includes(l.k)){l.nightStop=!l.nightStop;env.save();view.refresh();draw();return}
  if(k==='snap'){fine=!fine;view.fine(fine&&!!tool);lastK=0;draw();hover(x,z);return}
  if(k.startsWith('inside')){
   const target=i||sel
   if(!t.lots.some(a=>a.id===target&&habitable(a)))return
   reset();sel=target;tab=0;view.inspect(sel);draw();side.scrollTop=0
   const roomLot=t.lots.find(a=>a.id===target)!,status=capacity(t)
   const notice=status.unwired.includes(roomLot)?'電纜斷線':status.dry.includes(roomLot)?'缺水管':!status.active.includes(roomLot)?'停電，暫停使用':t.blackout?'居民正在避難':!t.cats.length?'尚無住民':roomLot.k===2?'換班回艙休息':roomLot.k===8?'工作結束後分批用餐':roomLot.k===18?'上課與實習':roomLot.k===19?'家庭健康檢查':roomLot.k===5?t.lesson?'師生實作與研究值勤':'研究員在課題進行時入艙':'農藝師在收成時巡檢'
   caption.textContent=catalog[roomLot.k][0]+' · '+notice+' · 全景返回'
   return
  }
  if(k==='gas'){layer='fuelLines';reset();return}
  if(k==='belt'){layer='belts';reset();return}
  if(k==='power'||k==='water'){layer=k==='power'?'cables':'pipes';reset();return}
  if(k==='undo'&&undo[layer].length){const old=undo[layer].pop();if(old)t[layer]=old;else delete t[layer];msg='已復原本層上一步';reset(true);return}
  if((layer==='belts'||layer==='fuelLines')&&(k==='network'||k==='pack')){
   const before=t[layer]
   msg=equip(t,kg,k==='pack'?[]:autoLines(t,layer),layer)
   if(!msg){remember(before);msg=layer==='belts'?'輸送帶已更新':'燃料管已更新'}
   reset(true);return
  }
  if(k==='network'){
   const prev=t[layer]
   msg=equip(t,kg,prev?[]:autoLines(t,layer),layer)
   if(!msg){remember(prev);if(prev)delete t[layer]}
   reset(true);return
  }
  if(k==='lay'||k==='cut'){if(layer==='belts'||layer==='fuelLines')t[layer]??=[];pipe=k==='lay'?1:2;from=undefined;lastK=0;view.track(0);view.layout([]);draw();return}
  if(k.startsWith('zone')){view.track(0);view.focus({x:(i%3-1)*9,z:(Math.floor(i/3)-1)*9});return}
  if(k==='rover'||k==='helper'){reset();view.track(k==='helper'?-3:-2);return}
  if(k.startsWith('port')){
   const target=t.lots.find(a=>a.id===i)!
   if(pipe){const p=door(target);tap(p.x,p.z)}else{view.track(0);view.focus(target)}
   return
  }
  if(k==='roadPlan'){reset();markingRoad=true;view.track(0);caption.textContent='點道路起點，再點終點（每格金屬 2 kg）';return}
  if(k==='roadUndo'&&undoRoad&&undoRoad.day===t.age&&t.traffic&&!t.traffic.run&&t.traffic.roads.length===undoRoad.count){const n=undoRoad.added.length,hasSpace=room()>=n*2;if(!hasSpace){msg='主倉空間不足，請先騰出金屬倉位';draw();return}t.traffic.roads.splice(undoRoad.count-n,n);kg[0]+=n*2;undoRoad=undefined;msg='已撤銷本次鋪路並退還金屬';reset(true);return}
  if(k==='roadReset'&&t.traffic){if(t.traffic.run){msg='請先完成這趟貨運，再拆除已用道路';draw();return}if(confirm!==-4991){confirm=-4991;msg='再按一次撤除全站鋪面（不退已用金屬），恢復越野';draw();return}t.traffic.roads=[];undoRoad=undefined;msg='已恢復越野調度';reset(true);return}
  if(k==='vehicles'){showTraffic=!showTraffic;view.traffic(showTraffic);draw();return}
  if(k==='localSend'||k==='localRedirect'){const num=(s:string)=>Number((d.querySelector(s) as HTMLInputElement|null)?.value);msg=k==='localSend'?dispatchLocal(t,num('#vt-from'),num('#vt-to'),num('#vt-count')):redirectLocal(t,num('#vt-to'));if(!msg)undoRoad=undefined;msg||=k==='localSend'?'已裝車，過一天後按路程結算':'餘貨已改送';reset(true);return}
  if(k==='cancel'){reset();return}
  if(k==='home')return view.home()
  if(k==='turn')return view.turn()
  if(k==='in'||k==='out')return view.wheel(k==='in'?.7:1.4)
  if(k==='rot'){rotation=(rotation+1)%4;hover(x,z);return}
  if(k.startsWith('cat'))return view.track(i)
  if(k.startsWith('tab')){tab=i;side.scrollTop=0;reset();return}
  if(k==='guide'){t.seen=!t.seen;env.save();draw();return}
  if(k.startsWith('lot')){sel=i;tool=0;moving=-1;view.fine(false);view.ghost();view.track(0);view.focus(t.lots.find(a=>a.id===i)!);draw();side.scrollTop=0;return}
  if(k.startsWith('put')||k==='move'&&l){
   moving=k==='move'?l!.id:-1;tool=k==='move'?l!.k:i;sel=-1
   view.fine(fine);view.track(0);draw();lastK=-1;hover(x,z);side.scrollTop=0;return
  }
  if(k.startsWith('record')||k.startsWith('apply')){
   const key='far-light.layout.'+i
   try{
    const raw=localStorage.getItem(key)
    if(k.startsWith('record')){
     if(t.lots.length<2&&!t.refinery?.machines.length)msg='請先規劃設施'
     else if(raw&&confirm!==-200-i){confirm=-200-i;msg='再按一次覆寫藍圖 '+i}
     else{localStorage.setItem(key,JSON.stringify(captureDistrict(t)));msg='已儲存藍圖 '+i;confirm=0}
    }else{
     const p=previewDistrict(t,kg,JSON.parse(raw??'[]'),a=>obstructed(env.zones??[],a),env.origin&&env.seed!==undefined?{body:env.origin.body,dir:env.origin.dir,seed:env.seed}:undefined)
     if(p.error||!p.copy)msg=p.error
     else if(confirm!==-300-i){confirm=-300-i;msg='新增 '+p.added+' 座，含佈線 '+p.cost.join('／')+' kg。'+(p.notes.length?p.notes.join('；')+'。':'')+'再按一次開工。'}
     else{
      Object.assign(t,p.copy);p.cost.forEach((n,i)=>kg[i]-=n)
      msg='已加入 '+p.added+' 座工程。'+p.notes.join('；');commitLines();reset(true);side.scrollTop=0;return
     }
    }
   }catch{msg='本機藍圖無法讀寫'}
   draw();side.scrollTop=0;return
  }
  if(l&&(k==='civicClear'||k.startsWith('civic:'))){msg=civicChoose(t,kg,l,k)||'用途已更新';reset(true);return}
  if(l?.left&&(k==='pin0'||k==='pin1')){const slot=k==='pin0'?0:1;msg=pinWork(t,slot,t.traffic?.pins?.[slot]===l.id?null:l.id)||'已更新工程車指派';reset(true);return}
  if(l?.left&&(k==='hold'||k==='first')){
   if(k==='first')prioritize(t,l);else l.hold=!l.hold
   msg=l.hold?'已暫停，保留工地與到料':'已排入施工';reset(true);return
  }
  if(k==='remove'&&l){
   if(confirm!==l.id){confirm=l.id;msg=[demolition(t,kg,l,env.reserved),impact(t,l)].filter(Boolean).join('；');draw();return}
   msg=removeLot(t,kg,l,env.reserved)
   if(!msg){commitLines();msg='建材已回收'}
  }
  if(k==='recall'){recall(t,wallet);msg='已取消接駁'}
  if(k.startsWith('dest')&&env.origin&&env.others?.[i]){
   dest=i;quote=relayQuote(env.origin,env.others[i],env.clock??0)
   draw();return
  }
  if((k==='sendfood'||k.startsWith('sendcat'))&&env.origin&&env.others?.[dest]&&quote){
   msg=dispatchRelay(env.origin,env.others[dest],quote,k==='sendfood'?0:i,wallet)||'已交付承運方'
   if(t.outbound){dest=-1;quote=null}
   reset(true);side.scrollTop=0;return
  }
  if(k==='guard')t.ignoreRisk=!t.ignoreRisk
  if(k==='auto'){t.auto=!t.auto;log(t,t.auto?'開始監測糧食':'自動補給已停用')}
  if(k.startsWith('enqueue')&&i>0&&projects[i]&&t.topic!==i&&!t.backlog?.includes(i)&&!t.projects?.includes(i))(t.backlog??=[]).push(i)
  if(k.startsWith('unqueue'))t.backlog=t.backlog?.filter(n=>n!==i)
  if(k==='roster')t.roster=!t.roster
  if(k.startsWith('pinjob')){const a=t.cats[i];if(a)a.locked=!a.locked}
  if(k.startsWith('pref'))t.priorityRole=t.priorityRole===i?undefined:i
  if(k==='inviteup')t.settlers=Math.min(1000,(t.settlers??t.cats.length)+1)
  if(k==='invitedown')t.settlers=Math.max(0,(t.settlers??0)-1)||undefined
  if(k==='inviteoff')t.settlers=undefined
  if(k==='applyPolicy'){const field=(id:string)=>d.querySelector<HTMLInputElement>('#vp-'+id)!;const err=applyTownPolicy(t,{grow:field('grow').valueAsNumber,invite:field('invite').valueAsNumber,foodDays:field('food').valueAsNumber,job:Number(field('job').value),dispatch:field('jobs').checked,supply:field('supply').checked});msg=err||'已套用全站政策，現有居民與物資不變';reset(!err);return}
  if(k==='safefood')t.foodDays=t.foodDays===14?4:t.foodDays===4?7:14
  if(k==='cancelstudy'&&t.topic){
   if(t.notes&&confirm!==-99){confirm=-99;msg='放棄會清除本題樣本，再按一次確認。';draw();return}
   t.topic=0;t.notes=0
  }
  if(k.startsWith('study')&&t.study&&!t.topic&&i>0&&i<projects.length&&!t.projects?.includes(i)){
   t.backlog=t.backlog?.filter(n=>n!==i);t.notes=0;t.topic=i;log(t,'開始研究'+projects[i][0])
  }
  if(k==='limitup')t.target=Math.max(t.cats.length,t.target??0)+1
  if(k==='limitdown')t.target=Math.max(t.cats.length,(t.target??0)-1)
  if(k==='limitoff')delete t.target
  if(k.startsWith('tutor')){tutor=i;draw();return}
  if(k.startsWith('student')){msg=enroll(t,tutor,i);tutor=-1}
  if(k==='pause'){tutor=-1;pauseLesson(t)}
  if(k.startsWith('role')&&t.cats[i]?.role>=0){
   if(inClass(t,t.cats[i].id))pauseLesson(t)
   if(t.roster)t.cats[i].locked=true;t.cats[i].role=Number(k.split('-')[1]);log(t,t.cats[i].name+' 改任'+roles[t.cats[i].role])
  }
  if(k.startsWith('again'))msg=revisit(t,i)||'已安排交流回訪'
  if(k.startsWith('flight')){
   msg=paidOrder(t,i,wallet)||'已排定接駁'
  }
  if(k.startsWith('day')){
   const days=i>1?safeDays(t,kg,forecast(i),env.reserved,wallet):i
   if(days<i){
    msg='第 '+(t.age+days+1)+' 日預計需避難，請檢查口糧、床位及供電。可用「過一天」繼續。'
    if(!days){draw();side.scrollTop=0;return}
    log(t,msg)
   }
   commitLines()
   if(!env.practice){
    resumeView.set(t,{pose:view.pose(),layer,tab,y:side.scrollTop,sel,fine})
    exit();env.wait(days);return
   }
   for(let j=0;j<days;j++){step(t,kg);if(t.sun!==undefined)t.sun=forecast()[0];supply(t)}
  }
  reset(true)
  if(t.ending&&!t.chapter){t.chapter=1;story();env.save()}
 }
 const back=resumeView.get(t)
 if(back){
  resumeView.delete(t);tab=back.tab;layer=back.layer;sel=back.sel;fine=back.fine
  view.restore(back.pose)
 }
 draw()
 if(back)side.scrollTop=back.y
 if(t.ending&&!t.chapter){t.chapter=1;story();env.save()}
}
