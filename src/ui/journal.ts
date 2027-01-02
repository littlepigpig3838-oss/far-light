import {PLANS,type Ending} from '../sim/personal.ts';
import {firstTrip,MEDAL2} from '../sim/people.ts';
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
 return `<details><summary>${a?'電腦協助':'親手飛行'} · 最近一次「${esc(L[0].name)}」</summary><p>最近一趟：本次現付 ${L[0].cost} 萬銖；整船重購價 ${L[0].replacement===undefined?'未記錄':L[0].replacement+' 萬銖'}。</p>${(['cost','parts','seconds','mass'] as const).map((k,i)=>{
 const r=L.reduce((x,y)=>(k==='mass'?x[k]>=y[k]:x[k]<=y[k])?x:y);
 return `<p>${['最低實付','最少零件','最快入軌','最大入軌質量'][i]}　<b class="num">${r[k].toFixed(k==='seconds'?1:0)} ${['萬銖','件','秒','kg'][i]}</b>　${esc(r.name)} · ${dateOf(r.t)}</p>`;}).join('')}</details>`;}).join('')}
 <details><summary>長期目標 · ${milestones(c,w).filter(([,a,b])=>a>=b).length}／8</summary>
 ${milestones(c,w).map(([n,a,b])=>`<p>${a>=b?'✓':'○'}　${n}　${a}／${b}</p>`).join('')}</details></section>`;
}
import { CARGO,feats,parseChallenge } from '../sim/campaign.ts';
import { BODIES,BODY } from '../sim/bodies.ts';
function epilogue(e:Ending){
 const changes=(l:string[],r:string[])=>{const pool=[...l],plus=r.filter(x=>{const i=pool.indexOf(x);if(i<0)return true;pool.splice(i,1);return false;});return [plus.length?'新增 '+plus.map(esc).join('、'):'',pool.length?'離開 '+pool.map(esc).join('、'):''].filter(Boolean).join('；')||'沒有變動';};
 return `<details><summary>紀念頁 · ${PLANS[e.id][0]} · ${dateOf(e.end)}</summary><p>${dateOf(e.start)} 至 ${dateOf(e.end)}。${e.ship?'參與船艦：'+esc(e.ship)+'。':''}${e.seen.map(x=>esc(BODY[x]?.name??x)).join('、')}。</p><p>經費 ${e.before.funds} → ${e.after.funds} 萬銖（差額 ${e.after.funds-e.before.funds}）。</p><p>航線：${changes(e.before.routes,e.after.routes)}。<br>倉庫舊船：${changes(e.before.ships,e.after.ships)}。<br>在職人員：${changes(e.before.people,e.after.people)}。</p><small>可留在此處，也可用同一存檔繼續。科技、經費和世界照常保留。</small></details>`;
}
export function personalShortcut(c:Career){const p=c.journal.personal;return '<section class="mill wide"><b>你自己的航天計畫</b><p>'+(p?esc(PLANS[p.id][0])+' · '+esc(PLANS[p.id][1]):'想讓下一趟不同？選一次採樣返航、一張圖飛三處，或兩座城市互助。也可以不選。')+'</p><button data-h="yard" data-v="desk:personal">'+(p?'看進度或換方向':'看看三個自選方向')+'</button></section>';}
export function personalPanel(c:Career){
 const j=c.journal,p=j.personal;
 return `<section class="mill wide"><h3>自己的航天計畫</h3><p>任選一條路，也可以不選。沒有時限、每日任務或收入倍率。</p>${p?
 `<h4>${PLANS[p.id][0]}</h4><p>${PLANS[p.id][1]}</p><p>${p.id==='atlas'?'已抵達 '+p.seen.length+'／3：'+p.seen.map(x=>esc(BODY[x]?.name??x)).join('、')+(p.ship?'；原圖：'+esc(p.ship):'；首度抵達時登記船圖'):p.id==='sample'?'待完成：外星機械臂採樣、無人船帶樣本返航並結算。':'待完成：'+(p.seen.length?esc(p.seen[0])+' 已收貨，仍需反向送達。':'兩座有居民的城市互送並實收建材。')}</p><button data-h="yard" data-v="personal:stop">停止本次計畫（保留生涯）</button>`:
 Object.entries(PLANS).map(([id,[n,how]])=>`<details><summary>${n}</summary><p>${how}</p><button data-h="yard" data-v="personal:${id}">選這項計畫</button></details>`).join('')}
 ${(j.endings??[]).map(epilogue).join('')}</section>`;
}
export function league(c:Career){
 const j=c.journal, code=j.challenge&&parseChallenge(j.challenge)?j.challenge:'FL1:near:land:500:500:30',q=parseChallenge(code)!;
 const name={land:'降落',orbit:'入軌',return:'造訪後返航'};
 return `<section class="mill wide"><h3>飛行遠征 · ${Object.keys(j.awards).length}／${feats.length}</h3>
 <details><summary>遠征手冊</summary>${feats.map(([id,n,line])=>{
 const f=j.awards[id];return `<p>${f?'✓':'○'}　${n}　${f?dateOf(f.t)+' · '+esc(f.name):''}<br><small>${line}</small></p>`}).join('')}</details>
 <details><summary>自訂遠征 · ${esc(BODY[q.body].name)} · ${name[q.mode]}　${j.badges[code]!==undefined?'✓ 已完成':''}</summary>
 <p>從暖汐發射台或跑道出發，以原船完成。預算依選定欄位判定；指定貨物抵達時仍須在船上，科技限制計發射時全船，質量計抵達時整船含剩餘燃料。降落不能選暖汐或氣體行星。</p>
 <div class="targets"><label>目的地<select id="flBody">${BODIES.filter(b=>b.id!=='sun').map(b=>`<option value="${b.id}" ${b.id===q.body?'selected':''}>${esc(b.name)}</option>`).join('')}</select></label>
 <label>目標<select id="flType">${Object.entries(name).map(([k,n])=>`<option value="${k}" ${k===q.mode?'selected':''}>${n}</option>`).join('')}</select></label>
 ${['預算上限','最低質量 kg','零件上限'].map((n,i)=>`<label>${n}<input type="number" min="1" id="fl${i}" value="${[q.money,q.kg,q.parts][i]}"></label>`).join('')}</div>
 <div class="targets">${([['Origin','出發地',{any:'不限',pad:'暖汐發射台',run:'暖汐跑道'},q.origin??'any'],['Cargo','抵達時貨物',CARGO,q.cargo??'any'],['Budget','預算計價',{paid:'本次現付',new:'整船重購價'},q.budget??'paid']] as const).map(([id,label,opts,val])=>`<label>${label}<select id="fl${id}">${Object.entries(opts).map(([k,v])=>`<option value="${k}" ${k===val?'selected':''}>${v}</option>`).join('')}</select></label>`).join('')}
 <label>科技欄上限（留白不限）<input type="number" min="0" max="19" id="flTier" value="${q.tier??''}"></label></div>
 <button data-h="yard" data-v="setTrip">啟用遠征</button> <small>${j.challenge?'目前代碼':'範例'}　${esc(code)}</small>
 <p><input id="flCode" aria-label="遠征代碼" maxlength="75" placeholder="FL1:near:land:500:500:30"><button data-h="yard" data-v="readTrip">套用遠征代碼</button></p></details></section>`+personalPanel(c);
}
export function historyPage(c:Career,w:World,t:number){
 const j=c.journal, people=w.people.filter(p=>p.trips.length).sort((a,b)=>b.launches-a.launches);
 return `<section class="mill wide"><h3>穗灣航天誌 · 第 ${Math.floor(t/YEAR)+1} 年</h3>
 <p>${j.first?'第一次發射的是「'+esc(j.first)+'」。':''}累計發射 ${c.launches} 次，採購處交付 ${c.works.built} 枚，向各國交付材料 ${j.exports} 次。</p>
 <p>現有 ${w.bases.length} 處據點、${w.routes.length} 條航線。救援行動中已有 ${w.cases.filter(q=>q.state==='safe').length} 組全員平安。</p>
 ${(w.heritage??[]).map(h=>'<p>舊址紀念牌 · '+esc(h.site.name)+' · '+dateOf(h.at)+' · '+(h.state==='cold'?'封存中':'已撤站')+'</p>').join('')}${(w.siteHistory??[]).map(h=>'<p>原址再啟 · '+esc(h.name)+' · '+dateOf(h.back)+'</p>').join('')}
 ${people.map(p=>{
 const first=firstTrip(p), a=first||p.trips.reduce((x,y)=>x.t<y.t?x:y);
 const friends=people.filter(other=>other!==p && [other.firstTrip,...other.trips].some(u=>u?.t===a.t && u.ship===a.ship));
 return `<details><summary>${esc(p.name)}　${p.launches} 次出發 · ${Math.floor(p.days)} 天${p.retired?' · 已退休':''}</summary><p>${first?'首航紀念章：':'首航已無完整記錄。現存最早航次為'} ${dateOf(a.t)} 的「${esc(a.ship)}」。${friends.length?'同行有 '+friends.map(x=>esc(x.name)).join('、')+'。':''}</p><p>${a.days.toFixed(1)} 日 · ${a.far?esc(BODY[a.far]?.name??a.far):'未記錄遠方目的地'} · ${{home:'安全回家',left:'離隊',lost:'失聯'}[a.end]}</p>
 <small>${a.what.map(w=>esc(({orbit:'入軌',land:'登陸',dock:'對接',sci:'研究',repair:'維修',rescue:'救援',station:'駐站',far:'遠航'} as Record<string,string>)[w]??w)).join('、')||'沒有記錄額外事蹟'}</small>
 ${Object.entries(p.medals).filter(([id])=>Object.hasOwn(MEDAL2,id)).map(([id,time])=>`<p>紀念章 · ${MEDAL2[id]} · ${dateOf(time)}</p>`).join('')}</details>`;}).join('')}</section>`;
}