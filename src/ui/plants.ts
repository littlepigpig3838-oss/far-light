import {railStatus} from '../sim/port-rail.ts';
import {pantryPanel} from './pantry-network.ts';
import {gatePage} from '../sim/belt-control.ts';
import {soundingPanel} from './sounding.ts';
import {refineryPanel} from './refinery.ts';
import {frontierPanel} from './frontier.ts';
import {purposes} from '../sim/secondlife.ts';
import {frontierRates} from '../sim/frontier.ts'
import {questions,qualified,studyPreview} from '../sim/studies.ts'
import { GOODS,upgrades, installed, canExpand, production, bins, newPlant, strata, total } from '../sim/plant.ts';
import { DAY } from '../sim/bodies.ts';
import type { World } from '../sim/world.ts';
import type { Design } from '../sim/design.ts';
import { members,rates } from '../sim/outpost.ts';
import type { Vessel } from '../sim/vessel.ts';
const esc=(s:string)=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';');
const list=(a:number[])=>bins.map((m,i)=>m+' '+Math.floor(a[i])).join('　');
export function plants(w:World,all:Vessel[],_d:Design,t:number){
 if(!w.bases.length)return '';

 return `<section class="mill wide"><h3>外站工業　<small>每站共用一條加工線 · 容量 60 噸</small></h3>
  <button data-h="yard" data-v="portLedger">共同港口 · 查承運與滯留貨物</button> <button data-h="yard" data-v="industryWait:1">推進一天</button> <button data-h="yard" data-v="industryWait:10">推進十天</button>
 <p>飛行器請在母星採購。外站建材可在「聚落」中建造住宅、農場與研究設施。</p>
 ${w.bases.map(b=>{
 const p=b.plant??newPlant(), m=members(b,all), r=rates(b,m), job=p.job, g=strata(b.body,b.dir,w.seed);
 const btn=(k:string,n:string,x='')=>`<button data-h="yard" data-v="${k}:${b.id}:${x}">${n}</button>`;
 return `<details data-mail="plant-${esc(b.id)}"><summary>${esc(b.name)} · ${job?job.left?'待沖帳':'領取舊成品':b.air?'軌道站':bins[p.mode-1]??'採冰'} · ${(total(p.kg)/1000).toFixed(1)} 噸　電力 ${Math.round(b.e*100)}%</summary>
 ${!b.air&&b.town?`<details><summary>沿用本站的新任務：${b.legacy?purposes[b.legacy.kind]:'救援、觀測或交班'}</summary>${b.legacy?`<p>${b.legacy.complete!==undefined?'已啟用':'進行中'}。 ${b.legacy.kind==='rescue'?'預留 '+b.legacy.food+' 份糧／'+b.legacy.fuel+' kg 油，著陸接入後可從船上取用。':b.legacy.kind==='observe'?'有效觀測 '+b.legacy.days+'／5 日，完成會保留選址實測。':'人必須實際搭乘接駁抵達才算交班。'}</p>`:`<p>挑一項或略過。救援站分出 20 糧與 200 kg 真實燃油供降落船取用；觀測站用現有觀測室收集五天資料；接班站按現價購買一位常駐接班人的來回票。沒有每日罰款。</p>${Object.entries(purposes).map(([k,n])=>btn('repurpose',n,k)).join(' ')}`}</details>`:''}
 ${b.planned?`<p>施工圖已匯入原址勘測：坡度 ${(Math.atan(b.planned.slope)*180/Math.PI).toFixed(1)}°，日照 ${Math.round(b.planned.sun*100)}%，含冰讀數 ${b.planned.ice.toFixed(2)}。</p>`:''}
 ${b.town?.findings?.length?`<p>已應用研究成果：${b.town.findings.map(i=>questions[i]?.[0]).filter(Boolean).join('、')}。${b.town.findings.includes(5)?btn('useCrop',b.town.crop?'改回普通品種':'試種低重力品種（節水 7%）'):''} ${b.town.findings.includes(8)?btn('digHab','擴建地下住宅：220／70／40 kg 加一床'):''}</p>`:''}
 <p>停泊船：${m.map(v=>esc(v.design.name)).join('、')||'無'}。生命、貨物及航線都清點後可停站。 ${btn('seal','封存本站')} ${btn('drop','撤站留念')}</p>
 ${!b.air&&(p.fac?.includes(5)||b.town?.lots.some(l=>l.k===22))?'<p>電磁上行 · '+(w.bases.filter(site=>site.air&&site.body===b.body).map(site=>esc(site.name)+'：'+(railStatus(b,site)||'✓ 可用，8 儲能／班、變動航耗減 40%')).join('；')||'尚無同天體軌道接收站')+'</p>':''}${pantryPanel(b,w.bases)}${b.town?gatePage(b.town,b.id):''}${frontierPanel(b,m,t,w.seed,w)}${soundingPanel(b,m,t)}${b.town?refineryPanel(b.town,p.kg,b,w.refineryLedger):''}
 ${p.yardLedger?.disputed.length?`<p>已保留 ${p.yardLedger.disputed.length} 份無付款憑據的舊造船單。不按今天的配方補造或退款；原設計仍在存檔中。</p>`:''}
 ${p.refund?`<p>舊船塢待退 ${list(p.refund.kg)} kg 材料與 ${Math.ceil(p.refund.fuel)} kg 燃料，騰出倉位與油槽後自動入庫。</p>`:''}
 <details><summary>實驗艙 · ${r.labs} 間 · ${r.crew} 位組員</summary>
 <p>每題需 30 個實驗室工作日，一間配兩人為滿速，一人半速。有電、食物和適合的儀器才開工，通訊恢復才交付。同天體地面與軌道各有三份標準報酬額度，額滿仍保留紀錄。</p>
 ${questions.map(([name,desc],i)=>{
  const q=b.studies?.find(q=>q.id===i)??(!i&&!b.studies?{work:b.work,sent:false,sample:''}:undefined)
  const forecast=studyPreview(b,m,i,r.labs,r.crew,frontierRates(b,b.t,w.seed).labRate),dayText=(n:number)=>Number.isFinite(n)?n.toFixed(1)+' 日':'待有實驗艙與組員';
  const schedule=forecast?'<br><small>順位 '+forecast.rank+'／'+forecast.total+' · 原排 '+dayText(forecast.before)+'　→ 改派 '+dayText(forecast.after)+'（有電、有糧有效工日，當前儀器及組員不變）</small>'+(forecast.rank>1?btn('questionFirst','改派至第一順位',String(i)):'<small> · 已優先</small>'):'';
  return '<p>'+name+' · '+(q?(q.sent?'已交付':q.work>=30-1e-6?'待通訊':q.work.toFixed(1)+' / 30 日'+(qualified(b,m,i)?'':' · 缺儀器'))+(q.sample?' · '+esc(q.sample):''):btn('question',i===4?'消耗一份樣本並排入':'排入研究',String(i)))+'<br><small>'+desc+'</small>'+schedule+'</p>'
 }).join('')}</details>
 <p>能源：固定發電 ${r.gen.toFixed(2)} · 光照峰值 ${r.sun.toFixed(2)} · 儲能 ${Math.round(b.e*r.cap)}／${Math.round(r.cap)}。水冰：${Math.floor(b.ore)}／${Math.floor(r.oreCap)} kg。船上口糧：${Math.floor(r.food)}／${Math.floor(r.foodCap)} 份。</p>
 <p>${list(p.kg)} kg　設站 ${Math.max(0,Math.floor((t-(b.log[0]?.[0]??t))/DAY))} 天</p>
 <div class="bins">${bins.map((n,i)=>`<span>${n}<b>${(p.kg[i]/1000).toFixed(2)} t</b></span>`).join('')}</div>
 ${p.mode&&!job?`<p>滿功率日產 ${(production(b,w.seed,r.oreCap/3000)*DAY).toFixed(1)} kg　倉位餘 ${Math.max(0,Math.floor(60000-total(p.kg)-(p.cargo?total(p.cargo.kg):0)))} kg</p>`:''}
 <details><summary>增建設施 · ${p.fac?.length??0} 座</summary>${upgrades.map((u,i)=>{
 const why=canExpand(b,m,i);return `<p>${installed(b,i)?'✓ ':''}${u.name}　${why||btn('expand','建造',String(i))}<br><small>${u.desc}　${list(u.kg)} kg</small></p>`;}).join('')}</details>
 ${p.cargo?`<p>自 ${esc(p.cargo.from)} 運入 ${p.cargo.goods?GOODS[p.cargo.goods.kind]+" "+p.cargo.goods.n:Math.round(total(p.cargo.kg))+" kg"}${p.cargo.due<=t?"（已到，剩餘貨物留船待倉位，可改送）":""}，約 ${Math.max(0,Math.ceil((p.cargo.due-t)/DAY))} 天後抵達 ${btn('receiveAt','等貨到')}${w.bases.filter(x=>x!==b&&x.body===b.body&&x.air===b.air&&!x.plant?.cargo).map(x=>btn('divert','改送'+esc(x.name)+'（加一天）',x.id)).join(' ')}</p>`:''}
 ${p.cargo?.booking&&p.cargo.depart>t?btn('cancelFreight','首段未出發 · 撤單退回材料與航耗'):''}
 ${!b.air?`<p>礦帶品質　${list(g.map(n=>n*100))} %</p>${r.oreCap?['採冰',...bins].map((n,i)=>btn('extract',(p.mode===i?'✓ ':'')+n,String(i))).join(' '):'<small>接上採冰機後可切換鑽頭開採礦物。</small>'}
 `:''}
 ${p.rack&&p.rack.until>t?`<p>中轉貨架 · ${Math.ceil(p.rack.kg)}／3000 kg → ${esc(p.rack.dest)} · ${Math.ceil((p.rack.until-t)/DAY)} 日後釋出</p>`:''}
 ${p.cargo?.legs?.filter(l=>l.due>t).map(l=>`<small>${l.depart>t?'待發':'運送中'} · ${l.kind} · ${esc(l.from)} → ${esc(l.to)} · ${Math.ceil((l.due-t)/DAY)} 日後到達 · 容量 ${l.cap} kg，航耗 ${l.fuel} kg</small>`).join('<br>')??''}
 <p>跨天體可直接選最終目的地，兩端需軌道站。每站一個 3 噸中轉貨架，起站一次預付全程燃料。</p>
 <p>${b.air?'軌道貨船每次最多三噸。跨行星須兩端都有軌道站，自動選較省油的窗口。':'地面每次最多運一噸，使用當地燃料。'}</p>
 ${w.bases.filter(x=>x!==b).map(x=>btn('cargoTo','混裝運往'+esc(x.name),x.id)).join(' ')}
 ${b.town&&w.bases.some(x=>x!==b&&x.town)?`<details><summary>生活物資與礦料 · 專用貨單</summary><p>口糧每份 2 kg，起站至少留三日糧。水冰從水庫、成品油從接通管線的油槽出庫；鐵、稀有、矽礦、同位素礦和矽材從實際料倉進出。承運船另備航耗。到站才可動用，滿倉時留在船上。</p><label>目的地<select id="goodsDest${esc(b.id)}">${w.bases.filter(x=>x!==b&&x.town).map(x=>'<option value="'+esc(x.id)+'">'+esc(x.name)+'</option>').join('')}</select></label><label>種類<select id="goodsType${esc(b.id)}">${Object.entries(GOODS).map(([k,v])=>'<option value="'+k+'">'+v+'</option>').join('')}</select></label><label>數量<input id="goodsN${esc(b.id)}" type="number" min="1" value="20"></label>${btn('goods','試算這批貨')}</details>`:''}
 ${w.bases.length>1||p.auto?`<details data-mail="freight-${esc(b.id)}"><summary>自動調料 · ${esc(p.auto?.why??'關閉')}</summary>
 <p>按缺口補貨可設定每種目的庫存與本站保留量。目標為 0 表示不運。優先材料裝完後依金屬、合金、電子循環裝載。自動調料等待最低批量，手動可立即補尾單。舊比例混裝僅按總庫存觸發。</p>
 <div class="targets"><label>目的地<select id="dest${esc(b.id)}">${w.bases.filter(x=>x!==b).map(x=>`<option value="${esc(x.id)}" ${p.auto?.to===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
 ${['起運 kg','留油 kg','間隔天數'].map((label,i)=>`<label>${label}<input type="number" id="auto${esc(b.id)}-${i}" min="1" value="${[p.auto?.min??100,p.auto?.keep??3000,p.auto?.every??15][i]}"></label>`).join('')}</div>
 <div class="targets"><label>裝載<select id="mix${esc(b.id)}"><option value="gap">按缺口</option><option value="mix" ${p.auto&&!p.auto.freight?'selected':''}>比例混裝</option></select></label>
 <label>優先<select id="first${esc(b.id)}">${bins.map((n,i)=>`<option value="${i}" ${p.auto?.freight?.first===i?'selected':''}>${n}</option>`).join('')}</select></label>
 <label>單趟上限 kg<input type="number" min="1" id="limit${esc(b.id)}" value="${p.auto?.freight?.limit??(b.air?3000:1000)}"></label></div>
 ${['目標','保留'].map((s,j)=>`<div class="targets">${bins.map((n,i)=>`<label>${s}${n} kg<input type="number" min="0" max="60000" id="freight${esc(b.id)}-${j*3+i}" value="${j?p.auto?.freight?.reserve[i]??0:p.auto?.freight?.target[i]??[2000,800,400][i]}"></label>`).join('')}</div>`).join('')}
 <label><input type="checkbox" id="partial${esc(b.id)}" ${p.auto?.partial?'checked':''}>允許不足一整船的尾單（仍需達來源起運量）</label><label>授權備站<select id="backup${esc(b.id)}"><option value="">無；等待指示</option>${w.bases.filter(o=>o!==b).map(o=>'<option value="'+esc(o.id)+'" '+(p.auto?.backup?.id===o.id?'selected':'')+'>'+esc(o.name)+'</option>').join('')}</select></label> ${btn('batch','單次試算')} ${btn('schedule','設定自動調料')} ${p.auto?btn('endSchedule','停止調料'):''}</details>`:''}
 ${job?.left&&job.receipt?`<p>舊單補償預覽 · ${esc(job.d.name)} · ${list(job.receipt.kg)} kg、推進油 ${job.receipt.fuel} kg。${btn('legacyYard','同意按憑據退還')}</p>`:job?`<p>${esc(job.d.name)}　剩 ${(job.left/DAY/(installed(b,4)?1.5:1)).toFixed(1)} 工作日</p><div class="track"><i style="width:${100*(1-job.left/job.total)}%"></i></div>${!job.left?btn('roll','移出船塢'):''}`:''}
 <p>${!m.length?'沒有接入的船':b.off.includes('mine')?'採礦用電已關閉':!r.labs?'尚缺實驗艙':b.e<.25?'電力不足時自動待機':'供電優先順序沿用採礦設定'}</p></details>`;
 }).join('')}</section>`;
}
export function heritagePage(w:World){const h=w.heritage??[];return h.length?'<section class="mill wide"><h3>封存站與原址紀念牌</h3>'+h.map(h=>`<p><b>${esc(h.site.name)}</b> · ${h.state==='cold'?'封存':'舊址'} · ${h.ships.map(esc).join('、')||'無留駐船舶'} · ${esc(h.reason)}。 <button data-h="yard" data-v="reopen:${esc(h.site.id)}">重新啟用原址</button></p>`).join('')+'</section>':'';}
