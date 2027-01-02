import type { Career } from '../sim/career.ts';
import { DAY } from '../sim/bodies.ts';
import type { Design } from '../sim/design.ts';
import { materials, nextReady, pending, quote } from '../sim/industry.ts';
export interface Mill { c: Career; t: number }
const esc = (s: string) => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
export const matText = (a: number[]) => materials.map((m, i) => m + ' ' + a[i]).join('　');
export function board({c,t}: Mill, yard = false) {
  const w = c.works;
  return `<section class="mill wide"><h3>暖汐採購處 <small class="num">排程 ${pending(w)}／10　已交付 ${w.built} 枚</small></h3>
  ${w.legacy?`<details><summary>舊訂單對帳 · 已核對 ${w.legacy.closed.length} 批</summary><p>累計入帳 ${w.legacy.lastCash} 萬銖、${matText(w.legacy.lastBins)}。${w.legacy.disputed.length?'另有 '+w.legacy.disputed.length+' 筆帳目無法核對，已原樣保存在存檔，不按現價退款。':'沒有爭議工單。'}</p></details>`:''}
  ${w.legacy?.pending?.length?`<details open><summary>舊工單補償預覽（尚未入帳）</summary>${w.legacy.pending.map(p=>'<p>單號 '+p.id+' · '+esc(p.q.unit.name)+' · 現金 '+p.cash+' 萬銖，建材折抵 '+matText(p.bins)+'</p>').join('')}${yard?'<button data-h="yard" data-v="settleLegacy">核對並一次入帳</button>':'到管制中心採購頁核對。'}</details>`:''}
  ${w.credit?.some(n=>n>0)?'<p>舊建材折抵：'+matText(w.credit)+'。只可抵外站建材包；不可變現、買火箭或折抵旅費。</p>':''}
  <div class="bins">${materials.map((m,i)=>`<span>${m}<b class="num">${w.bins[i]}</b></span>`).join('')}</div>
  <small>飛行器在組裝大樓現購或向供應商批購；野外貨櫃裝上船後，在暖汐發射台分開採購預製設施、建材包或口糧。回收材料不能折抵飛行器。批購採現金結帳，交付後可由倉庫領取。</small>
  ${w.queue.map((q,i)=>{
    const at=nextReady(q), pct=Math.min(100,Math.max(0,100*(1-(at-t)/q.step)));
    return `<div class="batch"><strong>${esc(q.unit.name)}</strong>　${q.total-q.left}／${q.total} 枚入庫
    <div class="track"><i style="width:${pct}%"></i></div>
    ${at<=t?'供應商已備貨，請先騰出倉位':t<q.start?'排隊中，約 '+Math.ceil((q.start-t)/DAY)+' 天後受理':'下一枚還要 '+Math.ceil((at-t)/DAY)+' 天'}
    ${yard && !i && at>t?'<button data-h="yard" data-v="waitWorks">等下一枚</button>':''}
    ${yard && i===w.queue.length-1 && q.start>t?`<button data-h="yard" data-v="undoWorks:${q.unit.id}">撤單，退 ${q.cash} 萬銖</button>`:''}</div>`;
  }).join('')}
  ${yard?`<details><summary>每月補庫 · ${w.plan?esc(w.plan.d.name)+' ／ '+w.plan.state:'關閉'}</summary>
 <p>每月只補一枚，手動排程優先。使用組裝大樓的目前設計，只計相同構造的整枚庫存。</p>
 <div class="targets">${['目標枚數','保留經費','每月上限'].map((n,i)=>`<label>${n}<input id="reorder${i}" type="number" min="1" value="${[w.plan?.goal??2,w.plan?.keep??500,w.plan?.limit??400][i]}"></label>`).join('')}</div>
 <button data-h="yard" data-v="stockOn">確認設計與預算</button> ${w.plan?'<button data-h="yard" data-v="stockOff">停止補庫</button>':''}</details>`:''}
  <small>${yard?'採用上次出發的設計，立即訂購或設定每月補庫。':'到管制中心可等待交貨、撤回未受理的最後一單。'}</small></section>`;
}
export function offer({c,t}: Mill,d: Design,n: number) {
  const q=quote(c,d,n,t);
  return `<div class="pay"><span>${q.reason || `每枚 ${q.days} 天，整批約 ${Math.ceil((q.start-t)/DAY)+q.days*n} 天後交付。省 ${q.retail-q.cash} 萬銖`}</span>
  <button data-h="yard" data-v="batchBuy:${n}"${q.reason?' disabled':''}>訂購 ${n} 枚　${q.cash} 萬銖</button></div>
  <small>排程開始後不能撤單。訂單不消耗原料或發射專款。</small>`;
}