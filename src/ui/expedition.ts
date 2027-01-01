import { assignment,alertOf,relics } from '../sim/expedition.ts';
import { materials } from '../sim/industry.ts';
import type { Knowledge } from '../sim/knowledge.ts';
import type { World } from '../sim/world.ts';
import { dateOf,type Career } from '../sim/career.ts';
const esc=(s:string)=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';');
export function expeditions(w:World,k:Knowledge,c:Career|null){
 const a=alertOf(w,k.t), finds=relics(w);
 return `<section class="wide mill"><h3>遠方來信　<small>地表發現 ${finds.length} 件</small></h3>
 ${c&&c.mine.sat!==undefined?`<p>${a.who} · ${a.event}</p>
 ${a.action!==undefined?`<p>${['','物資已送到，彼此的關係更近了一步。','聯合研究完成，增加 4 點知識。','這次沒有參與。'][a.action]}</p>`:
 `<small>還有約 ${a.left} 天。可以略過，不會扣信心。</small><p>
 <button data-h="yard" data-v="aidEvent:${a.season}:supply" ${c.works.bins[a.bin]<25?'disabled':''}>捐 ${materials[a.bin]} 25 份 · 改善關係</button>
 <button data-h="yard" data-v="aidEvent:${a.season}:study" ${c.funds<70?'disabled':''}>聯合研究 70 萬銖 · 知識 +4</button>
 <button data-h="yard" data-v="aidEvent:${a.season}:skip">婉拒</button></p>`}`:''}
 <details><summary>星球考察 · 每站首次完成${c?'可得 6 點知識':''}</summary>
 <p>近月與跳石需要 1 秒，其他天體需要 60 秒。用電正常才累積，超過十倍速暫停。降落後在據點選單測量，有機會發現過去的痕跡。</p>
 ${k.bodies().map(({body:b,level})=>{
 const [name,how]=assignment(b),key='survey:'+b.id,visited=level==='explored'||b.id==='near'||key in w.done;
 return `<p>${esc(b.name)}　${visited?name:'尚待飛掠'}　${key in w.done?'✓ 完成':visited?Math.floor(w.done[key+':duration']??0)+' 秒':''}<br><small>${visited?how:'抵達引力圈後揭露任務。'}</small></p>`;}).join('')}</details>
 ${finds.length?`<details><summary>野外發現簿</summary>${finds.map(f=>`<p>${dateOf(f.t)}　${esc(f.body)} · ${f.name}</p>`).join('')}</details>`:''}</section>`;
}