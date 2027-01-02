import type {World} from '../sim/world.ts';import {Career,TECH} from '../sim/career.ts';
import {blue,matchesBlueprint,goals,researchSlotCount,trackBlueprint,planUnion,materialsFor,branchCosts,knowledgeOptions,nextPlayableAction,routeBudget} from '../sim/tech-atlas.ts';
import {ask} from './ask.ts';
const esc=(s:string)=>s.replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
export function showTechAtlas(c:Career,save:()=>void,w?:World){
 ask('研究導航 · 從想做的事反查',`<label>找設備、用途、研究或分類 <input id="atlasQuery" type="search" placeholder="例如：溫室、短住、T3" style="max-width:100%"></label> <label>方向 <select id="atlasFilter"><option value="">全部</option><option value="T">工業／聚落</option><option value="R">選修成果</option></select></label><div id="atlasGoals"></div><div id="atlasRows" aria-label="符合設備"></div><div id="atlasDetail"></div><details><summary>第一座工地之後怎麼選？</summary><div id="atlasBranches"></div></details><details><summary>現在可做的知識來源</summary><div id="atlasEarnings"></div></details>`,[{id:'no',t:'回到研究院'}],()=>{});
 const host=document.querySelector<HTMLElement>('#ask')!,get=(id:string)=>host.querySelector<HTMLElement>('#'+id)!,query=get('atlasQuery') as HTMLInputElement,filter=get('atlasFilter') as HTMLSelectElement;
 let current=goals(c)[0]??'worksite';
 const chip=(s:string)=>'<b>'+esc(s)+'</b>', names=(ids:string[])=>ids.map(id=>esc(TECH[id].name)).join(' ＋ '),button=(id:string,name:string)=>'<button type="button" data-blue="'+esc(id)+'" aria-pressed="'+(id===current)+'">'+esc(name)+'</button>';
 function render(){
  const items=matchesBlueprint(query.value).filter(b=>b.group.startsWith(filter.value));if(!items.some(b=>b.id===current))current=items[0]?.id??'';
  const list=goals(c),all=planUnion(c,list),slot=researchSlotCount(c);get('atlasGoals').innerHTML=`<h3>我的目標 ${slot}/3</h3><p>只追蹤，不購買科技或扣點。共用前置只計一次。</p>${c.targets.map(id=>TECH[id]?chip(TECH[id].name):'').join('、')} ${list.map(id=>button(id,blue(id)!.title)).join(' ')}<p>剩餘總研究費 ${all.total}；現有 ${c.rp}，還差 ${all.gap} 知識。</p>`;
  get('atlasRows').innerHTML=items.map(b=>button(b.id,b.group+' '+b.title)).join(' ')||'<p role="status">沒有符合的設備；可換用用途或研究名稱。</p>';
  const b=blue(current),detail=get('atlasDetail');if(!b){detail.textContent='';return;}
  const path=planUnion(c,[b.id],[]),blocks=path.missing.map(t=>esc(t.name)+' '+t.rp),m=materialsFor(b),next=path.missing.find(t=>t.need.every(n=>c.tech.has(n))),tracked=list.includes(b.id);
  detail.innerHTML=`<h3>${esc(b.group+' '+b.title)}</h3><p>${esc(b.gear)}</p><p>研究路徑：${b.paths.map(names).join('　或　')}。用途編號不是額外等級。</p><p>按目前進度最低：${blocks.join(' → ')||'已具備研究'}；合計 ${path.total}，還差 ${path.gap} 知識。</p>
  ${next?'<p>可先研究「'+esc(next.name)+'」：'+next.rp+' 知識（'+(c.rp>=next.rp?'目前可負擔':'還缺 '+(next.rp-c.rp))+'）。</p>':''}
  <p>現在可以先做：${esc(nextPlayableAction(c,b))}</p><p>用途達成後：${esc(b.action)}</p><p>來源：${esc(b.source)}　替代：${esc(b.fallback)}</p>${b.evidence?'<p>另需實證（不另收分類費）：'+esc(b.evidence)+'</p>':''}
  ${m.length?'<details><summary>現行相關設施基本材料（kg）</summary><p>順序：金屬／合金／電子；預製件及已獲折減以工地實際報價為準。</p>'+m.map(v=>'<p>'+esc(v.name)+'：'+v.kg.join('／')+'</p>').join('')+'</details>':''}
  <button type="button" id="atlasTrack" ${!tracked&&slot>=3?'disabled':''}>${tracked?'取消此目標':'追蹤此用途'}</button>`;
  get('atlasTrack').onclick=()=>{if(trackBlueprint(c,b.id)){save();render();}};
 }
 get('atlasBranches').innerHTML=branchCosts(c).map(row=>`<p><b>${row.name}</b>：剩餘 ${row.total}；相對第一座工地再需 ${row.extra}。<br>與工地共用的未學項目：${row.common.map(t=>esc(t.name)).join('、')||'無'}。<br>目前可先做：${row.ready.map(t=>esc(t.name)+' '+t.rp).join('／')||'使用已開放的設備'}。</p>`).join('');
 const earn=knowledgeOptions(c);get('atlasEarnings').innerHTML='<p>已具研究前置、尚未完成的自動紀錄或已開放委託，按每項最多一次估計，合計 '+earn.reduce((n,e)=>n+e.rp,0)+' 基礎知識。這不是保證收入：載具、現場條件與實際履約仍須滿足；不把每月專款算作知識。</p><p>缺幾點也能繼續：帶開局溫度計在同一趟飛行的兩個高度帶分別按 O。從 0–250 m 升到 750–2,500 m 可做海岸剖面，再與 3,000–6,000 m、8,000–11,000 m 分層比對。三種剖面各只給一次新發現，仍需帶回或電傳。</p>'+earn.map(e=>'<p>'+chip(e.name)+' ＋'+e.rp+'（'+(e.auto?'自動紀錄':'需接委託')+'）<br>'+esc(e.how)+'</p>').join('');
 get('atlasEarnings').insertAdjacentHTML('beforeend',[false,true].map(settled=>{const b=routeBudget(c,settled,w);return '<details><summary>'+ (settled?'有人站營運':'無人探索')+'：'+b.total+' 點未領基礎知識</summary><p>以目前已有研究，保守估計具名里程碑、已開放工程和具備設備的已知地點考察。僅計一次；未確認位置的遺物和訂單不列入。這些點數仍未入帳。兩條路的獎勵有重疊，不可相加。</p>'+[...b.miles,...b.jobs,...b.expeditions].map(j=>'<p>'+chip(j.name)+' ＋'+j.rp+'：'+esc(j.how)+'</p>').join('')+'</details>';}).join(''));
 host.addEventListener('click',e=>{const id=(e.target as HTMLElement).closest<HTMLElement>('[data-blue]')?.dataset.blue;if(!id||!blue(id))return;if(!(e.target as HTMLElement).closest('#atlasRows')){query.value='';filter.value='';}current=id;render();});query.oninput=render;filter.onchange=render;render();
}
