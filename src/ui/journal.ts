import type { Career } from '../sim/career.ts';
import { dateOf, YEAR } from '../sim/career.ts';
import type { World } from '../sim/world.ts';
import { milestones,order } from '../sim/journal.ts';
const esc=(s:string)=>s.replace(/[&<>"]/g,x=>'&#'+x.charCodeAt(0)+';');
export function workGoals(c:Career,w:World,t:number) {
 const j=c.journal, g=j.goals??[320,18,480], q=order(c,w,t);
 return `<section class="mill wide"><h3>工程手冊　<small>軌道紀錄與材料委託</small></h3>
 ${c.mine.sat===undefined?'<p>第一顆衛星入軌後，各國每月會提出一張材料訂單。</p>':
 `<p>${q.buyer} ‧ ${q.material} ${q.amount} 份　庫存 ${q.stock}　${q.days} 天後換單</p>
 <button data-h="yard" data-v="export:${q.month}" ${q.filled||q.stock<q.amount?'disabled':''}>${q.filled?'本月已交貨':q.stock<q.amount?'還缺 '+(q.amount-q.stock)+' 份':'交付換 '+q.reward+' 萬銖'}</button> <small>材料來自倉庫拆解，每月限一單，錯過不扣款。</small>`}
 <details><summary>自訂入軌挑戰 · ${g[0]} 萬銖／${g[1]} 件／${g[2]} 秒　${g.join('-') in j.badges?'已達成':'未達成'}</summary>
 <p>從暖汐親手飛到穩定軌道，三項都不能超標。實付含本次整備，不含已購庫存。代飛另列紀錄。</p>
 <div class="targets">${['預算（萬銖）','零件上限','時間（秒）'].map((x,i)=>`<label>${x}<input type="number" id="target${i}" value="${g[i]}" min="1" max="${i===1?999:99999}"></label>`).join('')}</div>
 <button data-h="yard" data-v="goal">設定挑戰</button> <small>分享代碼　${g.join('-')}</small>
 <p><input id="targetCode" aria-label="挑戰代碼" placeholder="320-18-480" maxlength="15"> <button data-h="yard" data-v="importGoal">套用代碼</button></p></details>
 ${[false,true].map(a=>{
 const L=j.runs.filter(r=>r.assist===a);
 if(!L.length) return '';
 return `<details><summary>${a?'電腦協助':'親手飛行'} · 最近一次「${esc(L[0].name)}」</summary>${(['cost','parts','seconds','mass'] as const).map((k,i)=>{
 const r=L.reduce((x,y)=>(k==='mass'?x[k]>=y[k]:x[k]<=y[k])?x:y);
 return `<p>${['最低實付','最少零件','最快入軌','最大入軌質量'][i]}　<b class="num">${r[k].toFixed(k==='seconds'?1:0)} ${['萬銖','件','秒','kg'][i]}</b>　${esc(r.name)} · ${dateOf(r.t)}</p>`;}).join('')}</details>`;}).join('')}
 <details><summary>長期目標 · ${milestones(c,w).filter(([,a,b])=>a>=b).length}／8</summary>
 ${milestones(c,w).map(([n,a,b])=>`<p>${a>=b?'✓':'○'}　${n}　${a}／${b}</p>`).join('')}</details></section>`;
}
import { feats,parseChallenge } from '../sim/campaign.ts';
import { BODIES,BODY } from '../sim/bodies.ts';
export function league(c:Career){
 const j=c.journal, code=j.challenge??'FL1:near:land:500:500:30',q=parseChallenge(code)!;
 const name={land:'降落',orbit:'入軌',return:'造訪後返航'};
 return `<section class="mill wide"><h3>飛行遠征 · ${Object.keys(j.awards).length}／${feats.length}</h3>
 <details><summary>遠征手冊</summary>${feats.map(([id,n,line])=>{
 const f=j.awards[id];return `<p>${f?'✓':'○'}　${n}　${f?dateOf(f.t)+' · '+esc(f.name):''}<br><small>${line}</small></p>`}).join('')}</details>
 <details><summary>自訂遠征 · ${esc(BODY[q.body].name)} · ${name[q.mode]}　${j.badges[code]!==undefined?'✓ 已完成':''}</summary>
 <p>從暖汐出發，以原船完成。預算計本次發射實付，質量計抵達時整船含剩餘燃料。降落不能選暖汐或氣體行星。</p>
 <div class="targets"><label>目的地<select id="flBody">${BODIES.filter(b=>b.id!=='sun').map(b=>`<option value="${b.id}" ${b.id===q.body?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label>
 <label>目標<select id="flType">${Object.entries(name).map(([k,n])=>`<option value="${k}" ${k===q.mode?'selected':''}>${n}</option>`).join('')}</select></label>
 ${['預算上限','最低質量 kg','零件上限'].map((n,i)=>`<label>${n}<input type="number" min="1" id="fl${i}" value="${[q.money,q.kg,q.parts][i]}"></label>`).join('')}</div>
 <button data-h="yard" data-v="setTrip">啟用遠征</button> <small>${j.challenge?'目前代碼':'範例'}　${esc(code)}</small>
 <p><input id="flCode" aria-label="遠征代碼" maxlength="75" placeholder="FL1:near:land:500:500:30"><button data-h="yard" data-v="readTrip">套用遠征代碼</button></p></details></section>`;
}
export function historyPage(c:Career,w:World,t:number){
 const j=c.journal, people=w.people.filter(p=>p.trips.length).sort((a,b)=>b.launches-a.launches);
 return `<section class="mill wide"><h3>穗灣航天誌 · 第 ${Math.floor(t/YEAR)+1} 年</h3>
 <p>${j.first?'第一次發射的是「'+esc(j.first)+'」。':''}累計發射 ${c.launches} 次，製造所交付 ${c.works.built} 枚，向各國交付材料 ${j.exports} 次。</p>
 <p>現有 ${w.bases.length} 處據點、${w.routes.length} 條航線。救援行動中已有 ${w.cases.filter(q=>q.state==='safe').length} 組全員平安。</p>
 ${people.map(p=>{
 const a=p.trips.reduce((x,y)=>x.t<y.t?x:y);
 const friends=people.filter(other=>other!==p && other.trips.some(u=>u.t===a.t && u.ship===a.ship));
 return `<details><summary>${esc(p.name)}　${p.launches} 次出發 · ${Math.floor(p.days)} 天${p.retired?' · 已退休':''}</summary><p>現存最早紀錄為 ${dateOf(a.t)} 的「${esc(a.ship)}」。${friends.length?'同行有 '+friends.map(x=>esc(x.name)).join('、')+'。':''}</p></details>`;}).join('')}</section>`;
}