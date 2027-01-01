import type { Career } from '../sim/career.ts';
import { DAY } from '../sim/bodies.ts';
import type { Design } from '../sim/design.ts';
import { materials, nextReady, pending, quote } from '../sim/industry.ts';
export interface Mill { c: Career; t: number }
const esc = (s: string) => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');
export const matText = (a: number[]) => materials.map((m, i) => m + ' ' + a[i]).join('　');
export function board({c,t}: Mill, yard = false) {
  const w = c.works;
  return `<section class="mill wide"><h3>暖汐製造所 <small class="num">排程 ${pending(w)}／10　已交付 ${w.built} 枚</small></h3>
  <div class="bins">${materials.map((m,i)=>`<span>${m}<b class="num">${w.bins[i]}</b></span>`).join('')}</div>
  <small>材料以萬銖計，拆解可補庫。缺料隨單採購，已列入報價。</small>
  ${w.queue.map((q,i)=>{
    const at=nextReady(q), pct=Math.min(100,Math.max(0,100*(1-(at-t)/q.step)));
    return `<div class="batch"><strong>${esc(q.unit.name)}</strong>　${q.total-q.left}／${q.total} 枚入庫
    <div class="track"><i style="width:${pct}%"></i></div>
    ${at<=t?'已完工，請先騰出倉位':t<q.start?'排隊中，約 '+Math.ceil((q.start-t)/DAY)+' 天後動工':'下一枚還要 '+Math.ceil((at-t)/DAY)+' 天'}
    ${yard && !i && at>t?'<button data-h="yard" data-v="waitWorks">等下一枚</button>':''}
    ${yard && i===w.queue.length-1 && q.start>t?`<button data-h="yard" data-v="undoWorks:${q.unit.id}">撤單，退 ${q.cash} 萬銖與材料</button>`:''}</div>`;
  }).join('')}
  ${yard?`<details><summary>每月補庫 · ${w.plan?esc(w.plan.d.name)+' ／ '+w.plan.state:'關閉'}</summary>
 <p>每月只補一枚，手動排程優先。使用組裝大樓的目前設計，只計相同構造的整枚庫存。</p>
 <div class="targets">${['目標枚數','保留經費','每月上限'].map((n,i)=>`<label>${n}<input id="reorder${i}" type="number" min="1" value="${[w.plan?.goal??2,w.plan?.keep??500,w.plan?.limit??400][i]}"></label>`).join('')}</div>
 <button data-h="yard" data-v="stockOn">確認設計與預算</button> ${w.plan?'<button data-h="yard" data-v="stockOff">停止補庫</button>':''}</details>`:''}
  <small>${yard?'從組裝大樓或機庫的「開啟 → 倉庫」排產。':'到管制中心可等待交貨、撤回未動工的最後一單。'}</small></section>`;
}
export function offer({c,t}: Mill,d: Design,n: number) {
  const q=quote(c,d,n,t);
  return `<div class="pay"><span>${q.reason || `每枚 ${q.days} 天，整批約 ${Math.ceil((q.start-t)/DAY)+q.days*n} 天後完工。省 ${q.retail-q.cash} 萬銖`}</span>
  <button data-a="make"${q.reason?' disabled':''}>製造 ${n} 枚　${q.cash} 萬銖</button></div>
  <small>本批抵用　${matText(q.used)}　／　動工後不能撤單</small>`;
}