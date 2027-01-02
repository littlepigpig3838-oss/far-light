import type { retryTerms } from './tutorial-ux.ts';
import { Vessel } from '../sim/vessel.ts';
import { ask } from './ask.ts';
interface Frame { t:number; h:number; rate:number; speed:number; gas:number; fuel:number; snap:ReturnType<Vessel['snap']> }
let target:Vessel|undefined;
let frames:Frame[]=[];
export function forgetFlight(){ target=undefined; frames=[]; }
export function capture(v:Vessel){
 if(target!==v || v.met < (frames.at(-1)?.t??0)) {target=v;frames=[];}
 if(v.phase!=='fly'||v.met-(frames.at(-1)?.t??-2)<.98) return;
 const h=v.radar();
 if(h>50000 && v.alt>100000){frames=[];return;}
 frames.push({t:v.met,h,rate:v.r.dot(v.v)/v.r.length(),speed:v.airVel().length(),gas:v.throttle,fuel:v.fuel.reduce((a,n,i)=>a+(v.attached[i]?n:0),0),snap:v.snap()});
 while(frames.length>16||frames[0].t<v.met-15) frames.shift();
}
/** Raw samples only. Never imply that a lost telemetry gap was an observed trajectory. */
export function altitudeTrace(samples:readonly Pick<Frame,'t'|'h'>[]){
 const data=samples.filter(f=>Number.isFinite(f.h)&&Number.isFinite(f.t));
 if(data.length<2 || data.some((f,i)=>i>0&&f.t<=data[i-1].t))return '';
 const first=data[0],last=data[data.length-1],dur=last.t-first.t;if(dur<=0)return '';
 const low=Math.min(...data.map(f=>f.h)),high=Math.max(...data.map(f=>f.h)),span=Math.max(1,high-low);
 const coords=data.map(f=>({x:4+292*(f.t-first.t)/dur,y:44-36*(f.h-low)/span}));
 // Draw each received point, and leave a break when acceleration skipped a sample interval.
 const line=coords.map((p,i)=>(!i||data[i].t-data[i-1].t>2?'M':'L')+p.x.toFixed(1)+','+p.y.toFixed(1)).join(' ');
 const dots=coords.map(p=>`<circle cx="${p.x.toFixed(1)}" cy="${p.y.toFixed(1)}" r="1.5" fill="#f2c27f"/>`).join('');
 return `<figure class="fd-recorder"><figcaption><b>末段雷達高度</b><span>${dur.toFixed(1)} 秒 · ${data.length} 筆 · ${Math.round(low)}–${Math.round(high)} m</span></figcaption><svg viewBox="0 0 300 50" preserveAspectRatio="none" role="img" aria-label="離地高度取樣，起點 ${Math.round(first.h)} 公尺，末點 ${Math.round(last.h)} 公尺"><path d="M0 8H300M0 26H300M0 44H300" stroke="#b4d0d2" stroke-opacity=".15" fill="none"/><path d="${line}" stroke="#e9bc76" stroke-width="1.6" vector-effect="non-scaling-stroke" fill="none"/>${dots}</svg></figure>`;
}
export function debrief(v:Vessel, terms?:ReturnType<typeof retryTerms>) {
 const root=document.querySelector<HTMLElement>('#flightTrace')!;
 root.replaceChildren();
 const tail=v===target?frames.filter(f=>f.t>=v.met-15 && f.t<=v.met):[], chart=altitudeTrace(tail);
 if(v.phase!=='dead'){root.innerHTML=chart;return;}
 const recovery=()=>{if(!terms)return;const card=document.createElement('section'),title=document.createElement('h3'),money=document.createElement('p'),aid=document.createElement('p');title.textContent='下一趟怎麼飛';money.textContent='現金 '+terms.funds+' 萬銖；原圖重造需 '+terms.same+' 萬銖。入門船「'+terms.starter+'」需 '+terms.min+' 萬銖。'+(terms.loan?'已符合免費借用教學氣球的條件，請到管制中心。':'可從管制中心選擇氣球任務。');aid.textContent='下一次專款核撥：'+terms.next+'（約 '+terms.until+' 天後）。專款不是可提領的自由現金。';card.append(title,money,aid);root.append(card);};
 if(v!==target){recovery();return;}
 const L=tail, last=L.at(-1);
 if(!last){recovery();return;}
 const hint=last.fuel<.1?'末次取樣時，仍連在船上的液體燃料已用盡。這不代表它一定是事故原因。':
 last.rate < -10 && last.h<3000?'末次取樣顯示船仍在快速下降；可用下表比較開始減速的時間。':'單憑這些取樣不能確定原因。比較高度、垂直速度與油門的變化。';
 const change=v.hasLift?'保留原船圖，先讓降落傘待命，再收起氣球；比較觸地速度。':
 v.L.insts.some(i=>i.def.chute)&&v.chute==='packed'?'先只改開傘時機，讓傘在進場前待命；其他條件不變。':
 last.fuel<.1?'先只改一項：在進場前多保留一段燃料，重跑同一段並比較最後下降率。':
 last.rate< -10?'先只改減速時機：同一高度開始的練習提早減速，對照兩次最後下降率。':'先保留同一設計，在末段複本只改一個油門檔位，對照最後速度。';
 root.innerHTML=`${chart}<details><summary>飛行資料 · 最後 ${Math.ceil(v.met-L[0].t)} 秒</summary>
 <p>${hint}</p><p><b>下一次只改一件事：</b>${change}</p><table class="diff"><thead><tr><th>事發前</th><th>離地 m</th><th>垂直 m/s</th><th>空速</th><th>油門</th><th>燃料 kg</th></tr></thead><tbody>
 ${L.map(f=>`<tr><td>${(v.met-f.t).toFixed(1)}s</td><td>${Math.round(f.h)}</td><td>${f.rate.toFixed(1)}</td><td>${f.speed.toFixed(1)}</td><td>${Math.round(f.gas*100)}%</td><td>${Math.round(f.fuel)}</td></tr>`).join('')}</tbody></table></details>
 <button>末段練習 · 儀表模擬</button>`;
 root.querySelector('button')!.onclick=()=>practice(v,L[0].snap);recovery();
}
function practice(source:Vessel,snap:Frame['snap']){
 const sim=new Vessel(structuredClone(source.design));
 sim.restore(snap);sim.order=null;sim.mate=null;
 ask('末段練習',`<p>只模擬這艘船。每次推進一段時間，基地與正式飛行紀錄都不變。</p>
 <div id="trainingRead" role="status"></div><div id="practiceKeys">
 <p>油門　${[0,25,50,75,100].map(n=>`<button data-sim="${n}">${n}%</button>`).join(' ')}</p>
 <p><button data-sim="retrograde">逆行</button> <button data-sim="up">朝上</button> <button data-sim="hold">保持</button> <button data-sim="gear">腳架</button> <button data-sim="stage">下一節</button></p>
 <p>${[.2,1,3].map(n=>`<button class="green" data-sim="step${n}">前進 ${n} 秒</button>`).join(' ')}</p></div>`,[{id:'again',t:'重新練習'},{id:'no',t:'回飛行紀錄'}],k=>{if(k==='again') practice(source,snap);});
 const keys=document.querySelector<HTMLElement>('#practiceKeys')!;
 function render(){
  const end=sim.phase!=='fly';
  document.querySelector('#trainingRead')!.textContent=`${end?sim.phase==='dead'?'失事': '已落地':'飛行中'}　離地 ${sim.radar().toFixed(1)} m　垂直 ${(sim.r.dot(sim.v)/sim.r.length()).toFixed(1)} m/s　空速 ${sim.airVel().length().toFixed(1)} m/s　油門 ${Math.round(sim.throttle*100)}%　分節 ${sim.stage}　${sim.gear?'腳架放下':'腳架收起'}　${sim.chute==='open'?'已開傘':''}`;
  keys.hidden=end;
  keys.querySelectorAll('button').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.sim===sim.sas || b.dataset.sim===String(sim.throttle*100))));
 }
 keys.onclick=e=>{
  const k=(e.target as HTMLElement).closest('button')?.dataset.sim;
  if(!k||sim.phase!=='fly')return;
  if(k==='up'||k==='retrograde'||k==='hold')sim.setSas(k);
  else if(k==='stage')sim.next();
  else if(k==='gear')sim.setGear(!sim.gear);
  else if(k.startsWith('step')){for(let i=0;i<Number(k.slice(4))*50&&sim.phase==='fly';i++)sim.advance(.02);}
  else sim.throttle=Number(k)/100;
  render();
 };render();
}