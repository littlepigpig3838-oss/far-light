import type {Base} from '../sim/outpost.ts';import type {World} from '../sim/world.ts';import type {Career} from '../sim/career.ts';import type {Vessel} from '../sim/vessel.ts';
import {NNAME} from '../sim/nation.ts';import {roles} from '../sim/town.ts';
import {commissions,quoteInternational,jointOrders,bookInternational,stopInternational,proofInternational,citySpecialties,type Commission,type InternationalBook} from '../sim/international.ts';
type W=World&{international?:InternationalBook};
const esc=(s:string)=>s.replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
export function internationalPage(w:W,c:Career,ships:(b:Base)=>Vessel[]){
 return '<section class="wide mill"><h3>國際聯研與跨站合作</h3><p>沿用北礁、鐵潮、白沙的既有關係與技術交換。這些是有明確外部名額的工作委託，不另發人口或每日補助。客運服務依原服務合約支付；此處不增加訪客床位，優先保留原客運職缺，再按實際專業人員、設備、供電和交付結算。</p>'+
 w.bases.filter(b=>!b.air&&!!b.town).map(b=>{const M=ships(b),id=esc(b.id);
 return '<details><summary>'+esc(b.name)+' · 複合城市專長</summary><p>'+citySpecialties(w,b).map(x=>x.name+'：'+(x.ready?'可營運':'缺 '+x.why)).join('；')+'。</p>'+
 (Object.keys(commissions) as Commission[]).map(k=>{const q=quoteInternational(w,b,c,M,k);if(!q)return '';const d=q.def;return '<details><summary>'+d.name+' · '+NNAME[d.nation]+'</summary><p>世界市場尚有 '+q.market+' 份。準備實付 '+d.fee+'、最高分期收款 '+d.cap+'、最高差額 '+q.maxNet+' 萬銖（未計建材、運輸、住宿、能源）。期限 '+d.window+' 日，'+d.work+' 個有效工作日；'+roles[d.role]+' 可用 '+q.workers+' 位。 '+d.detail+(q.sample?' 本案可移交 '+esc(q.sample)+'（接案即從實物庫移除）':'')+'</p>'+(q.error?'<p>'+esc(q.error)+'</p>':'<button data-h="yard" data-v="intlBook:'+id+':'+k+'">接案及支付成本</button>')+'</details>'}).join('')+
 jointOrders(w,b).map(o=>{const q=commissions[o.kind],p=proofInternational(w,b,o);return '<p>'+esc(o.uid)+' · '+q.name+' · '+({active:'履約中',done:'結案',cancel:'停止',expired:'已期滿'})[o.phase]+'：'+p.text+'；工作 '+o.work+'/'+q.work+' 日，已收 '+o.paid+'/'+q.cap+' 萬銖；'+(o.worker!==undefined?'專責員工 #'+o.worker+'；':'')+(o.reason?esc(o.reason):'')+' '+(o.phase==='active'?'<button data-h="yard" data-v="intlStop:'+id+':'+esc(o.uid)+'">終止（不刷新名額）</button>':'')+'</p>'}).join('')+'</details>'}).join('')+'</section>';
}
export function internationalAction(w:W,b:Base,c:Career,M:Vessel[],action:string,arg:string,day:number){return action==='intlBook'?bookInternational(w,b,c,M,arg,day):action==='intlStop'?stopInternational(w,b,arg,day):'未知國際合作操作'}

