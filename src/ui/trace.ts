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
export function debrief(v:Vessel) {
 const root=document.querySelector<HTMLElement>('#flightTrace')!;
 root.replaceChildren();
 if(v!==target || v.phase!=='dead') return;
 const L=frames.filter(f=>f.t>=v.met-15 && f.t<=v.met), last=L.at(-1);
 if(!last) return;
 const hint=last.fuel<.1?'最後取樣時船上已沒有可計量的液體燃料。可先檢查分節和返航餘量。':
 last.rate < -10 && last.h<3000?'接地前仍在快速下降。重練時試著提早減速，留意下降率。':'對照觸地速度、垂直速度和油門，試一次不同的操作。';
 root.innerHTML=`<details><summary>飛行資料 · 最後 ${Math.ceil(v.met-L[0].t)} 秒</summary>
 <p>${hint}</p><table class="diff"><thead><tr><th>事發前</th><th>離地 m</th><th>垂直 m/s</th><th>空速</th><th>油門</th><th>燃料 kg</th></tr></thead><tbody>
 ${L.map(f=>`<tr><td>${(v.met-f.t).toFixed(1)}s</td><td>${Math.round(f.h)}</td><td>${f.rate.toFixed(1)}</td><td>${f.speed.toFixed(1)}</td><td>${Math.round(f.gas*100)}%</td><td>${Math.round(f.fuel)}</td></tr>`).join('')}</tbody></table></details>
 <button>末段練習 · 儀表模擬</button>`;
 root.querySelector('button')!.onclick=()=>practice(v,L[0].snap);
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