import { capacity,deposit,tours,excursion,delivery,survey,autoLines,link,linePath,needsLine,type Network,door,type Point,projects,supply,recall,population,catalog,createTown,check,place,removeLot,order,step,fares,roles,log,type Town,type Lot } from '../sim/town.ts'
import {obstructed,type landingZones} from '../sim/site.ts'
import {panorama,type ViewPose} from '../render/panorama.ts'
import './village.css'
type Wallet={funds:number,tech:Set<string>}
type Env={reserved?:number,paid?:(n:number)=>boolean,zones?:ReturnType<typeof landingZones>,name:string,t:Town,kg:number[],wallet?:Wallet|null,practice:boolean,save:()=>void,wait:(n:number)=>void}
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
 <div class="mapv"><div class="toolbar">${btn('home','全景')}${btn('in','＋')}${btn('out','－')}${btn('turn','轉視角')}${btn('rot','旋轉 R')}${btn('cancel','取消')}</div><div class="caption"></div></div><aside></aside>`
 document.body.append(d);d.showModal()
 const q=(s:string)=>d.querySelector<HTMLElement>(s)!,side=q('aside'),caption=q('.caption')
 let tool=0,rotation=0,tab=0,moving=-1,sel=-1,x=0,z=0,error='',msg='',confirm=0,dead=false
 // Only geometry is reversible. A construction edit or a new day ends the edit session.
 const undo:Record<Network,(Point[]|undefined)[]>={pipes:[],cables:[]}
 function remember(previous:Point[]|undefined){
  const stack=undo[layer]
  stack.push(previous)
  if(stack.length>16)stack.shift()
 }
 function commitLines(){undo.pipes.length=undo.cables.length=0}
 let layer:Network='pipes'
 let fine=false,pipe=0,from:Point|undefined
 function socket(x:number,z:number){
  const l=t.lots.find(l=>Math.abs(l.x-x)<=1&&Math.abs(l.z-z)<=1)
  return l?door(l):{x,z}
 }
 const view=panorama(q('.mapv'),t,tap,hover,env.zones)
 function exit(){if(dead)return;dead=true;view.close();d.close();d.remove();env.save()}
 d.oncancel=e=>{e.preventDefault();if(d.querySelector('.letter'))d.querySelector('.letter')?.remove();else if(tool||pipe)reset();else exit()}
 d.onkeydown=e=>{e.stopPropagation();if(e.key.toLowerCase()==='r'&&tool){rotation=(rotation+1)%4;hover(x,z)}}
 const draft=():Lot=>({k:tool,r:rotation,x,z,id:moving,left:0})
 function hover(a:number,b:number){
  if(pipe){
   if(x===a&&z===b&&lastK===-pipe)return
   x=a;z=b;lastK=-pipe
   const p=socket(a,b),path=linePath(t,from??p,p)
   view.layout(path,layer==='cables')
   caption.textContent=path.length?(pipe===2?'拆除':'鋪設')+' · '+(from?'點選終點，共 '+path.length+' 格':'點選起點，可直接點設施'):'無法通過，請換個位置'
   return
  }
  if(!tool||a===x&&b===z&&rotation===lastR&&lastK===tool)return
  x=a;z=b;lastR=rotation;lastK=tool
  const l=draft();error=obstructed(env.zones??[],l)?'請避開著陸載具與緩衝區':check(t,l)
  if(!error&&moving<0){
   const lack=kg.map((n,i)=>Math.ceil(Number(catalog[tool][i+1])-n))
   error=lack.map((n,i)=>n>0?['金屬','合金','電子'][i]+'缺 '+n+' kg':'').filter(Boolean).join('，')
  }
  view.ghost(l,!!error)
  const d=deposit(t,l)
  const seam=tool===11?d.label+' 礦區 · 餘 '+d.left+' 批'+(t.lots.some(a=>a.id!==moving&&a.k===11&&deposit(t,a).id===d.id)?' · 已有回收場':'')+'　':''
  caption.textContent=seam+catalog[tool][0]+'　'+x+' / '+z+'　'+'坡度 '+survey(t,l).slope.toFixed(1)+'°　'+(error||'點地面確認 · R 旋轉入口')
 }
 let lastR=-1,lastK=-1
 function tap(a:number,b:number){
  if(pipe){
   const p=socket(a,b)
   if(!from){
    if(!linePath(t,p,p).length){caption.textContent='請點選範圍內的空地或設施';return}
    from=p;lastK=0;hover(a,b);return
   }
   const previous=t[layer]
   const err=link(t,from,p,pipe===2,layer)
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
 function reset(update=false){view.fine(false);pipe=0;from=undefined;view.layout();sel=moving=-1;tool=lastK=confirm=0;view.ghost();if(update){env.save();view.refresh()}draw()}
 function story(){
  const letter=document.createElement('div');letter.className='letter'
  letter.innerHTML=`<div>暖汐來信　／　第 ${t.ending} 日<h3>我們看見那一盞燈</h3>
  <p>今天破曉前，學校裡的孩子輪流趴在望遠鏡前。最小的那一隻說，遠方的星星，怎麼每隔幾秒就眨一次眼？</p>
  <p>我照你寄回的地層圖，在教室的牆上畫出了${esc(env.name)}。我畫了你們吃飯的地方，還有那座連著七日都收成的農場。</p>
  <p>明天輪到我們開燈。要是你們也看見了，就讓信標再眨兩下吧。</p>
  <p>—— 暖汐，海岬小學</p>${btn('continue','點亮信標，繼續生活')}</div>`
  d.append(letter)
 }
 function draw(){
  const c=capacity(t),n=population(t),job=t.lots.find(l=>l.left>0)
  const trip=job&&delivery(t,job)
  const done=(k:number)=>c.at(k).length>0,has=(k:number)=>t.lots.some(l=>l.k===k)
  const goals=[
   [has(1),'先放展翼電站。拖曳平移、滾輪縮放、右鍵拖曳改視角。'],
   [has(2),'留出氣閘和回站路線，建一座居住艙。'],
   [has(3)&&has(4),'放置融冰井和水耕溫室，接駁站會自動鋪設通路。'],
   [done(2)&&done(4)&&done(3),'按「過一天」推進工程。若缺電，再加一座電站。'],
   [n>0,'在「接駁」邀居民搭船入住。每隻貓每天吃一份口糧。'],
   [c.grown>=Math.max(2,n)||t.streak>=7,'蓋第二座溫室並補足供電。每座井可供兩座溫室，檢查水量。'],
   [n>=2,'在接駁站迎接第二位住民。'],
   [done(5)&&done(9),'建造地質觀測室和信標塔，檢查供電。'],
   [!!t.study,'在「居民」安排研究員工作五日，將地層圖寄回暖汐。'],
   [done(8)&&t.streak>=7,'建觀景食堂，兩人一起連續自給七日。信標要有電。']
  ] as const
  const power=layer==='cables'
  const tour=tours[t.visits]
  const next=!t.lots.some(a=>a.k===1)&&kg[0]<180?t.flight?'推進日期等待建材包到站。':'先到「接駁」訂建材包，三日後到貨。':c.dry.length?'到「工程」把橘色管線連回接駁站，或恢復自動配管。':''
  const goal=goals.findIndex(v=>!v[0])
  const l=t.lots.find(l=>l.id===sel)
  q('.vs').textContent='第 '+t.age+' 日　'+n+'/'+c.beds+' 在站　電 '+(c.gen-c.spare)+'/'+c.gen+'　糧 '+t.food+'/'+c.store+'　水 '+Math.round(t.water)+' kg'+(wallet?'　'+Math.floor(wallet.funds)+' 萬銖':'')
  caption.innerHTML='拖曳平移 · 右鍵轉向 · 滾輪縮放 · 點貓名跟隨<small>'+ (pipe?'點選兩端 · 取消退出':job?catalog[job.k][0]+' · 到料 '+trip!.sent+'/'+trip!.mass+' kg':c.dry.length?'管網未接通':c.off.length?'供電不足':'運作正常')+'　每日收成 '+c.grown+' ／ 消耗 '+n+'</small>'
  const y=side.scrollTop
  const tabs=['建造','居民','接駁','來信','工程']
  side.innerHTML='<nav>'+tabs.map((v,i)=>btn('tab'+i,v,i===tab?'on':'')).join('')+'</nav>'+
  (t.seen&&!t.ending?'':`<div class="guide">${t.ending?btn('ending','重讀結局 · 遠方有光'):'<small>燈塔計畫　'+(goal<0?10:goal+1)+' / 10</small>'+(next||goals[goal]?.[1]||'再過一天，等候來信。')}</div>`)+
  (t.blackout?'<p class="bad">應急避難中 · 請補糧並恢復居住供電</p>':'')+
  (c.unwired.length?'<p class="bad">電纜未接　'+c.unwired.map(l=>catalog[l.k][0]).join('、')+' · 到工程頁切換電網</p>':'')+
  (c.idle.length?'<p class="bad">回收場待命 · '+c.idle.map(a=>deposit(t,a).label+(deposit(t,a).left?' 同區共用':' 已採完')).join('、')+'，可搬遷至新區。</p>':'')+
  (c.dry.length?'<p class="bad">未接水管　'+c.dry.map(l=>catalog[l.k][0]).join('、')+' · 到工程頁連回接駁站</p>':'')+
  (c.off.length?'<p class="bad">停電　'+c.off.map(l=>catalog[l.k][0]).join('、')+'</p>':'')+
  (msg?'<p class="note">'+esc(msg)+'</p>':'')+
  (t.flight?'<p>接駁船 · '+(t.flight.kind===0?'材料':t.flight.kind===1?'入住':t.flight.kind===2?'口糧':t.flight.kind===4?'旅客':'返程')+' · '+t.flight.left+' 日後到站</p>':'')+
  (tab===4?`
  <div class="foot">${btn('water','水網',!power?'on':'')}${btn('power','電網',power?'on':'')}</div>
  <h3>${power?'電網':'水網'} · ${t[layer]?'手動':'自動'}</h3>
  <small>${power?'電站和耗電設施都要接回接駁站。金色表示接通，紅色斷線。可拆除工廠支線，優先保住生活區。':'接駁站蓄水。融冰井、溫室、垂直農場、循環艙需連回站內。藍色已連通，橘色斷線。'}</small>
  <article>${btn('network',power?(t.cables?'恢復自動配電':'接手現有電網'):(t.pipes?'恢復自動配管':'接手現有管網'))}
  ${undo[layer].length?btn('undo','復原上一步')+'<small>本層可復原 '+undo[layer].length+' 步，施工、跨日或退出後結束。</small>':''}
  <small>${power?'電纜可與水管共用走廊。':'手動保溫管節水 10%。'}手動模式新建或搬遷後需自行接通。恢復自動將重排本層。</small>
  ${t[layer]?'<div class="foot">'+btn('lay',power?'鋪線':'鋪管',pipe===1?'on':'')+btn('cut',power?'拆線':'拆管',pipe===2?'on':'')+btn('cancel','完成')+'</div><small>點起點與終點，沿途自動繞開地基。可分段接支線。點設施會選取氣閘。</small>':''}</article>
  <div class="foot">${t.lots.filter(a=>needsLine(a,layer)||!a.k).map(a=>btn('port'+a.id,catalog[a.k][0]+' #'+a.id+(power?(c.unwired.includes(a)?' 斷線':''):c.dry.includes(a)?' 斷水':''))).join('')}</div>
  <details><summary>礦區測量 · 剩餘批次</summary><small>依地圖座標，東西與南北皆以 ±4.5 格為界。每區只供一座回收場，搬遷與拆除不會補礦。</small><div class="lots">${Array.from({length:9},(_,i)=>{const d=deposit(t,{x:(i%3-1)*9,z:(Math.floor(i/3)-1)*9});return btn('zone'+i,d.label+' · '+d.left)}).join('')}</div></details>
  <h3>工程車 01</h3>${btn('rover','跟車查看')}
  <p>${job?catalog[job.k][0]+' · 已運 '+trip!.sent+' / '+trip!.mass+' kg<br>單程 '+trip!.distance*3+' m · 每日最多 '+trip!.perDay+' 趟<br>'+(trip!.load?'下一車 '+trip!.load+' kg':'已卸完，組裝中')+' · 剩餘工量 '+job.left+' 日':'接駁站待命'}</p>
  <small>每趟 250 kg，建材在下單時全數預留。車輛按施工順序派遣，推進日期才會結算。坡度超過 13° 無法設置支腳。</small>`:
  tab===0?`
  ${l?`<article><b>${catalog[l.k][0]}</b> · ${l.left?'尚需 '+l.left+' 日':c.unwired.includes(l)?'電纜斷線':c.dry.includes(l)?'斷水':c.off.includes(l)?'斷電':'已完工'}<small>${catalog[l.k][6]}</small>${l.k===11?'<small>'+deposit(t,l).label+' 礦區 · 餘 '+deposit(t,l).left+' 批 · '+(c.idle.includes(l)?'待命':kg.reduce((a,b)=>a+b,0)+(env.reserved??0)+(t.projects?.includes(2)?40:32)>60000?'倉位不足':t.projects?.includes(2)?'30／7.5／2.5 kg':'24／6／2 kg')+'</small>':''}${l.id?'<div class="foot">'+btn('move','移動')+btn('remove',confirm===l.id?'確認拆除':'拆除')+'</div>':''}</article>`:''}
  <p>金屬 ／ 合金 ／ 電子 <small>${kg.map(Math.floor).join('　／　')} kg</small></p>
  ${btn('snap',fine?'精細定位 · 0.3 m':'格線吸附 · 3 m')}
  ${tool?'<article>'+catalog[tool][0]+' · '+catalog[tool][6]+'<small>點地面放置，紅色表示無法施工。</small></article>':''}
  <div class="lots">${catalog.map((a,k)=>k?btn('put'+k,a[0]+'<small>'+a.slice(1,4).join(' / ')+'</small><small>'+a[4]+' 日 · '+(a[5]<0?'供電 '+(-a[5]):'耗電 '+a[5])+'</small>',tool===k?'on':''):'').join('')}</div>
  <h3>位置與施工順序</h3><div class="foot">${t.lots.map(l=>btn('lot'+l.id,catalog[l.k][0]+(l.left?' · '+l.left+' 日':''))).join('')}</div>`:
  tab===1?`<h3>聚落研究</h3>
  <p>${projects[t.topic??0][0]} · ${Math.min(t.notes,5)} / 5</p>
  <small>每座通電的觀測室配一位研究員，滿五筆資料由信標傳回。首份地層圖完成後可選進階研究。</small>
  ${t.study?projects.slice(1).map(([a,b],j)=>'<article>'+(t.projects?.includes(j+1)?'✓ '+a:t.topic?(t.topic===j+1?'研究中 · ':'未排入 · ')+a:btn('study'+(j+1),a))+'<small>'+b+'</small></article>').join(''):''}
  <h3>今日值勤</h3><p>自給 ${t.streak} 日 · 累計收成 ${t.yield} 份</p>
  <small>農藝師節水 10%，研究員採集樣本，工程師施工加速 50%。同類增益不疊加。接駁居民與船上組員分開計算。</small>
  ${t.cats.length?t.cats.map((a,i)=>'<article>'+btn('cat'+a.id,a.name+' ↗')+'　'+roles[a.role]+'<div class="foot">'+roles.map((v,j)=>btn('role'+i+'-'+j,v,a.role===j?'on':'')).join('')+'</div></article>').join(''):'先建造居住艙，再安排接駁。'}`:
  tab===2?`<h3>暖汐委託接駁</h3>${t.flight?btn('recall','取消航班並退費'):''}<p>三日抵達，一次一班。每趟由承運方提供船舶。</p>${['建材包 · 1400／450／250 kg','邀請一位居民','二十份乾糧','最後入住者返航',...(t.projects?.includes(3)&&tour?['接待 · '+tour[0]]:[])].map((n,i)=>'<article>'+btn('flight'+i,n)+'<small>'+ (wallet?fares[i]+' 萬銖':'免收費')+'</small></article>').join('')}
  <article>${btn('auto',t.auto?'停用自動補糧':'啟用自動補糧')}
  <small>每日結算若有缺口且庫存不足七日，預留 100 萬銖後自動訂購 20 份。需可用航班及倉位，急缺時請手動安排。</small></article>
  ${t.projects?.includes(3)?tour?'<article><b>'+tour[0]+' · '+(t.visits+1)+' / 3</b>'+(env.paid?.(t.visits+1)?'<p class="bad">本天體已請款，本次為交流訪問，無報酬。</p>':'')+'<p>一張空床、七份存糧。供餐七日後返程，基本報酬 95 萬銖。</p>'+tour[1]+(tour[2]?'<small>至少五次活動加 '+tour[2]+' 萬銖。今日'+(excursion(t,c)?'可安排':'條件不足')+'，不影響返程。</small>':'')+(t.visitor?'<p>餘 '+t.visitor+' 日 · 已完成 '+(t.activities??0)+' 次活動</p>':'')+'</article>':'<p>三團訪客都已返航，海岬小學寄來了一本旅行剪貼簿。</p>':''}
  <small>飛行器與零件由母星採購。建材共用外站倉庫。食物與水由地面生活區管理。</small>`:
  `<h3>致第一批拓荒者</h3><p>海岬小學問，能不能在遠方種出一頓晚餐？如果可以，請讓兩位夥伴在窗前開飯，再用信標向我們招手。</p><p>地層圖 ${t.study?5:Math.min(t.notes,5)} / 5　${t.study?'已寄出':'待傳送'}<br>自給 ${t.streak} / 7 日</p>
  ${t.visits?'<h3>旅行剪貼簿</h3>'+tours.slice(0,t.visits).map((v,i)=>'<article>'+v[0]+'<small>'+(t.souvenirs?.includes(i)||!i?v[3]:'食宿行程完成，未取得活動紀念品。')+'</small></article>').join(''):''}
  ${btn('guide',t.seen?'顯示教學':'收起教學')}${env.practice?' '+btn('restart','重新練習'):''}<h3>生活日誌</h3>${t.history.map(a=>'<p>'+esc(a)+'</p>').join('')}`)
  side.scrollTop=y;msg=''
 }
 d.onclick=e=>{
  const k=(e.target as Element).closest('button')?.dataset.vc
  if(!k)return
  const i=Number(k.match(/\d+/)?.[0]??0)
  const l=t.lots.find(l=>l.id===sel)
  if(k==='close'){exit();return}
  if(k==='restart'){exit();demo=undefined;practice();return}
  if(k==='ending'){story();return}
  if(k==='continue'){d.querySelector('.letter')?.remove();view.signal();return}
  if(k==='snap'){fine=!fine;view.fine(fine&&!!tool);lastK=0;draw();hover(x,z);return}
  if(k==='power'||k==='water'){layer=k==='power'?'cables':'pipes';reset();return}
  if(k==='undo'&&undo[layer].length){const old=undo[layer].pop();if(old)t[layer]=old;else delete t[layer];msg='已復原本層上一步';reset(true);return}
  if(k==='network'){remember(t[layer]);if(t[layer])delete t[layer];else t[layer]=autoLines(t,layer);reset(true);return}
  if(k==='lay'||k==='cut'){pipe=k==='lay'?1:2;from=undefined;lastK=0;view.track(0);view.layout([]);draw();return}
  if(k.startsWith('zone')){view.track(0);view.focus({x:(i%3-1)*9,z:(Math.floor(i/3)-1)*9});return}
  if(k==='rover'){reset();view.track(-2);return}
  if(k.startsWith('port')){
   const target=t.lots.find(a=>a.id===i)!
   if(pipe){const p=door(target);tap(p.x,p.z)}else{view.track(0);view.focus(target)}
   return
  }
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
  if(k==='remove'&&l){
   if(confirm!==l.id){confirm=l.id;msg='拆除退還 65% 建材，未動工全退。';draw();return}
   msg=removeLot(t,kg,l,env.reserved)
   if(!msg){commitLines();msg='建材已回收'}
  }
  if(k==='recall'){recall(t,wallet);msg='已取消接駁'}
  if(k==='auto'){t.auto=!t.auto;log(t,t.auto?'開始監測糧食':'自動補給已停用')}
  if(k.startsWith('study')&&t.study&&!t.topic&&i>0&&i<projects.length&&!t.projects?.includes(i)){
   t.notes=0;t.topic=i;log(t,'開始研究'+projects[i][0])
  }
  if(k.startsWith('role')){
   t.cats[i].role=Number(k.split('-')[1]);log(t,t.cats[i].name+' 改任'+roles[t.cats[i].role])
  }
  if(k.startsWith('flight')){
   msg=wallet&&wallet.funds<fares[i]?'經費不足':order(t,i)
   if(!msg){if(wallet){wallet.funds-=fares[i];t.flight!.deposit=fares[i]}msg='已排定接駁'}
  }
  if(k.startsWith('day')){
   commitLines()
   if(!env.practice){
    resumeView.set(t,{pose:view.pose(),layer,tab,y:side.scrollTop,sel,fine})
    exit();env.wait(i);return
   }
   for(let j=0;j<i;j++){step(t,kg);supply(t)}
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
