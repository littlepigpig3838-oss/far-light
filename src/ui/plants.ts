import { upgrades, installed, canExpand, production, bins, newPlant, strata, total } from '../sim/plant.ts';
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
  <button data-h="yard" data-v="industryWait:1">推進一天</button> <button data-h="yard" data-v="industryWait:10">推進十天</button>
 <p>飛行器請在母星採購。外站建材可在「聚落」中建造住宅、農場與研究設施。</p>
 ${w.bases.map(b=>{
 const p=b.plant??newPlant(), m=members(b,all), r=rates(b,m), job=p.job, g=strata(b.body,b.dir,w.seed);
 const btn=(k:string,n:string,x='')=>`<button data-h="yard" data-v="${k}:${b.id}:${x}">${n}</button>`;
 return `<details data-mail="plant-${esc(b.id)}"><summary>${esc(b.name)} · ${job?job.left?'組裝中':'等待出廠':b.air?'軌道站':bins[p.mode-1]??'採冰'} · ${(total(p.kg)/1000).toFixed(1)} 噸　電力 ${Math.round(b.e*100)}%</summary>
 <p>${list(p.kg)} kg　設站 ${Math.max(0,Math.floor((t-(b.log[0]?.[0]??t))/DAY))} 天</p>
 <div class="bins">${bins.map((n,i)=>`<span>${n}<b>${(p.kg[i]/1000).toFixed(2)} t</b></span>`).join('')}</div>
 ${p.mode&&!job?`<p>滿功率日產 ${(production(b,w.seed,r.oreCap/3000)*DAY).toFixed(1)} kg　倉位餘 ${Math.max(0,Math.floor(60000-total(p.kg)-(p.cargo?total(p.cargo.kg):0)))} kg</p>`:''}
 <details><summary>增建設施 · ${p.fac?.length??0} 座</summary>${upgrades.map((u,i)=>{if(i===4)return "";
 const why=canExpand(b,m,i);return `<p>${installed(b,i)?'✓ ':''}${u.name}　${why||btn('expand','建造',String(i))}<br><small>${u.desc}　${list(u.kg)} kg</small></p>`;}).join('')}</details>
 ${p.cargo?`<p>自 ${esc(p.cargo.from)} 運入 ${Math.round(total(p.cargo.kg))} kg，約 ${Math.max(0,Math.ceil((p.cargo.due-t)/DAY))} 天後抵達 ${btn('receiveAt','等貨到')}${w.bases.filter(x=>x!==b&&x.body===b.body&&x.air===b.air&&!x.plant?.cargo).map(x=>btn('divert','改送'+esc(x.name)+'（加一天）',x.id)).join(' ')}</p>`:''}
 ${!b.air?`<p>礦帶品質　${list(g.map(n=>n*100))} %</p>${r.oreCap?['採冰',...bins].map((n,i)=>btn('extract',(p.mode===i?'✓ ':'')+n,String(i))).join(' '):'<small>接上採冰機後可切換鑽頭開採礦物。</small>'}
 `:''}
 <p>${b.air?'軌道貨船每次最多三噸。跨行星須兩端都有軌道站，自動選較省油的窗口。':'地面每次最多運一噸，使用當地燃料。'}</p>
 ${w.bases.filter(x=>x!==b&&(x.body===b.body||(b.air&&x.air))).map(x=>btn('cargoTo','運往'+esc(x.name),x.id)).join(' ')}
 ${w.bases.length>1||p.auto?`<details data-mail="freight-${esc(b.id)}"><summary>自動調料 · ${esc(p.auto?.why??'關閉')}</summary>
 <p>起運量只決定何時發貨，會按比例裝載三種材料，優先保留指定燃料。每天檢查，交貨前可改送同天體同類型站點。</p>
 <div class="targets"><label>目的地<select id="dest${esc(b.id)}">${w.bases.filter(x=>x!==b&&(x.body===b.body||x.air&&b.air)).map(x=>`<option value="${esc(x.id)}" ${p.auto?.to===x.id?'selected':''}>${esc(x.name)}</option>`).join('')}</select></label>
 ${['起運 kg','留油 kg','間隔天數'].map((label,i)=>`<label>${label}<input type="number" id="auto${esc(b.id)}-${i}" min="1" value="${[p.auto?.min??2000,p.auto?.keep??3000,p.auto?.every??15][i]}"></label>`).join('')}</div>
 ${btn('schedule','設定自動調料')} ${p.auto?btn('endSchedule','停止調料'):''}</details>`:''}
 ${job?`<p>${esc(job.d.name)}　剩 ${(job.left/DAY/(installed(b,4)?1.5:1)).toFixed(1)} 工作日</p><div class="track"><i style="width:${100*(1-job.left/job.total)}%"></i></div>${!job.left?btn('roll','移出船塢'):''}`:''}
 <p>${!m.length?'沒有接入的船':b.off.includes('mine')?'採礦用電已關閉':!r.labs?'尚缺實驗艙':b.e<.25?'電力不足時自動待機':'供電優先順序沿用採礦設定'}</p></details>`;
 }).join('')}</section>`;
}