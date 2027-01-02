import {engagementRecord,engagementRecordCaption} from '../sim/engagement.ts';
import {frontierSite} from './frontier.ts';
import {purposes} from '../sim/secondlife.ts';
import {evaluatePin} from '../sim/landingbook.ts';
import {relic,type Dig} from '../sim/extras.ts';
import {BODY} from '../sim/bodies.ts';
import {strata} from '../sim/plant.ts';
import { assignment,alertOf,relics } from '../sim/expedition.ts';
import { materials } from '../sim/industry.ts';
import type { Knowledge } from '../sim/knowledge.ts';
import type { World } from '../sim/world.ts';
import { dateOf,type Career } from '../sim/career.ts';
const esc=(s:string)=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';');
export function expeditions(w:World,k:Knowledge,c:Career|null,digs:Dig[]=[]){
 const a=alertOf(w,k.t), finds=relics(w);
 return `<section class="wide mill"><h3>遠方來信　<small>地表發現 ${finds.length} 件</small></h3>
 ${c&&c.mine.sat!==undefined?`<p>${a.who} · ${a.event}</p><small>距截止 ${a.left} 天，下一季預告：${a.next}。不參加沒有隱性損失。</small>
 ${a.action!==undefined?`<p>${['','物資已送到，彼此的關係更近了一步。','聯合研究完成，增加 4 點知識。','這次沒有參與。','已接現場工作：'+a.task+'，需持續 15 秒。','實測已交付；保存合作紀錄，同類結果不重複領取經費。'][a.action]}</p>`:
 `<small>還有約 ${a.left} 天。可以略過，不會扣信心。</small><p>
 <button data-h="yard" data-v="aidEvent:${a.season}:supply" ${c.works.bins[a.bin]<25?'disabled':''}>捐 ${materials[a.bin]} 25 份 · 改善關係</button>
 <button data-h="yard" data-v="aidEvent:${a.season}:study" ${c.spendable()<70||('event:study:'+a.k) in w.done?'disabled':''}>聯合研究 70 萬銖 · 知識 +4</button>
 <button data-h="yard" data-v="aidEvent:${a.season}:field">親自承接：${a.task}</button>
 <button data-h="yard" data-v="aidEvent:${a.season}:skip">婉拒</button></p>`}`:''}
 ${w.bases.filter(b=>b.legacy).map(b=>'<p>星圖標記 · '+esc(BODY[b.body].name)+'／'+esc(b.name)+'：'+purposes[b.legacy!.kind]+(b.legacy!.complete!==undefined?'（已啟用）':'（進行中）')+'</p>').join('')}
 <details><summary>星圖選址 · 比較兩處候選地</summary><p>每一欄可指定未勘測候選地或真實測點，換位置不移動現有站。照明、暖汐直視空窗按一個自轉週期抽樣，不含中繼。脫離速度僅為理想引力井估算，不含大氣及跨星轉移。</p>${[0,1].map(i=>{const p=w.pins?.[i],r=p?evaluatePin(w,p,k,k.t):null;return `<div><label>候選 ${i+1} <select id="pin_${i}">${k.bodies().filter(q=>!q.body.gas).flatMap(({body:b})=>[...['equator','polar'].map((v,j)=>'<option value="'+b.id+':'+v+'">'+esc(b.name)+' · '+['赤道','北緯70°'][j]+'</option>'),...w.surveys.flatMap((m,n)=>m.b===b.id?['<option value="'+b.id+':s'+n+'">'+esc(b.name)+' · 已測區 '+(n+1)+'</option>']:[])]).join('')}</select></label> <button data-h="yard" data-v="pinPlace:${i}">釘選</button>${p&&r?`<p><b>${esc(BODY[p.body].name)} · ${p.label}</b>：日照約 ${r.sun}%，最長黑夜 ${r.dark.toFixed(1)} 遊戲日，暖汐直視空窗最多 ${r.comms.toFixed(1)} 日。坡度 ${r.slope}；礦訊 ${r.resources}；從地面脫離至少約 ${r.escape} m/s。實際降落後在測點 500 m 內建站，會自動沿用該測點到施工圖。</p>${frontierSite(p.body,p.dir,k.t,w.seed)}`:''}</div>`;}).join('')}</details>
 <details><summary>星球考察 · 每站首次完成${c?'可得 6 點知識':''}</summary>
 <p>近月與跳石需要 1 秒，其他天體需要 60 秒。用電正常才累積，超過十倍速暫停。降落後在據點選單測量，有機會發現過去的痕跡。</p>
 ${k.bodies().map(({body:b,level})=>{
 const bits=k.evidence[b.id]??0,scan=w.surveys.filter(m=>m.b===b.id).at(-1);
 const intelligence=[bits&1?'飛掠觀測：'+(b.gas?'雲頂下方沒有可著陸固面':b.sea?'能辨認大片液面':b.atm?'可辨認有大氣圈':'未見大氣層'):'',
 bits&2?'軌道圖集：已實測覆蓋 '+(k.of(b.id).percent.toFixed(1))+'%，未掃描處仍留白。':'',
 bits&4&&scan?'最近一次地面實測，金屬／合金／電子相對訊號 '+strata(b.id,scan.d,w.seed).map(n=>Math.round(n*100)+'%').join('／')+'。':'',
 bits&8?'著陸手記：已有載具在當地安全接觸地面或液面。':''].filter(Boolean).join('　');
 const [name,how]=assignment(b),key='survey:'+b.id,visited=level==='explored'||b.id==='near'||key in w.done;
 return `<p>${esc(b.name)}　<small>${k.report(b.id)}</small>　${visited?name:'尚待飛掠'}　${key in w.done?'✓ 完成':visited?Math.floor(w.done[key+':duration']??0)+' 秒':''}<br><small>${visited?how:'抵達引力圈後揭露任務。'}${intelligence?'<br>'+intelligence:''}</small></p>`;}).join('')}</details>
 ${digs.some(q=>q.got)?`<details><summary>地下尋獲物 · 重訪手記</summary>${digs.filter(q=>q.got).map(q=>'<p>'+esc(BODY[q.b]?.name??q.b)+' · '+esc(relic(q))+'<br><small>'+esc(engagementRecordCaption(w,q))+'　緯 '+(Math.asin(q.d[1])*180/Math.PI).toFixed(3)+'°　經 '+(Math.atan2(-q.d[2],q.d[0])*180/Math.PI).toFixed(3)+'°　'+(q.foundAt!==undefined?dateOf(q.foundAt):'早期紀錄無日期')+(q.ship?' · '+esc(q.ship):'')+(engagementRecord(w,q)?.info?'<br>'+esc(engagementRecord(w,q)!.info):'')+'</small></p>').join('')}</details>`:''}
 ${finds.length?`<details><summary>野外發現簿</summary>${finds.map(f=>`<p>${dateOf(f.t)}　${esc(f.body)} · ${f.name}</p>`).join('')}</details>`:''}</section>`;
}