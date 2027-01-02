import { Vessel } from '../sim/vessel.ts';
import { ask } from './ask.ts';
import { Career, dateOf, nextMonth } from '../sim/career.ts';
import { DAY } from '../sim/bodies.ts';
import { STARTER, layout, type Design } from '../sim/design.ts';
import { match, type Unit } from '../sim/depot.ts';

/** Compare prices without consuming stock, issuing grants or altering the real save. */
export function launchAlternatives(c:Career,d:Design,t:number){
 const quote=(name:string,depot:Unit[],requireStock:boolean)=>{
  const probe:Career=Object.assign(Object.create(c),{depot});
  const used=match(d,depot),ok=!requireStock||used.length>0;
  return {name,available:ok,cash:probe.bill(d),prep:probe.prep(d),aid:probe.subsidy(d),pieces:used.length};
 };
 const rows=[quote('全新購買',[],false),quote('僅用未飛庫存',c.depot.filter(u=>!u.uses),true),quote('僅用回收件再飛',c.depot.filter(u=>u.uses>0),true)];
 return {rows,current:{cash:c.bill(d),prep:c.prep(d)},day:Math.floor(t/DAY),grant:Math.max(0,c.grant),paidDate:dateOf(t),move:nextFlightAction(d)};
}
export function nextFlightAction(d:Design){
 const a=layout(d.root).insts.map(i=>i.def),has=(f:(p:typeof a[number])=>unknown)=>a.some(f);
 if(has(p=>p.lift))return '升空測量 → 待命降落傘 → 分離氣球 → 回收儀器';
 if(has(p=>p.roll?.air)&&has(p=>p.engine))return '跑道起飛 → 測繪或投放載荷 → 跑道回收';
 if(has(p=>p.dec)&&has(p=>p.ant||p.cam))return '分節 → 圓化軌道 → 部署探測器 → 在通訊範圍內回傳';
 if(has(p=>p.dec))return '分節後觀察遠點；在遠點附近加速圓化';
 if(has(p=>p.roll))return '實地採樣或測繪；儀器、資料與樣本須隨車返回或回傳';
 return '確認動力與控制，先完成一趟可回收的試飛';
}
export function retryTerms(c:Career,d:Design,t:number){
 const b=STARTER[0];return {funds:c.funds,same:c.bill(d),starter:b.name,min:c.bill(b),loan:c.canBorrow(),next:dateOf(nextMonth(t)),until:Math.max(0,Math.ceil((nextMonth(t)-t)/DAY)),support:c.support()};
}
export function starterBrief(c:Career){
 const g=c.mine.high===undefined?c.goal():null;const first=!!(g&&c.first[g.id]);return {name:STARTER[0].name,cost:c.bill(STARTER[0]),loan:c.canBorrow(),goal:g?.name??'',fund:g?(first?Math.round(g.fund*.45):g.fund):0,rp:g?(first?Math.round(g.rp*.45):g.rp):0,rocket:c.researchPath(['rocket1']).gap,field:c.researchPath(['field']).gap};
}
/** A missed window is a scheduling warning, never a speculative orbital prediction. */
export function assessWindow(days:number,deadline:number|null){
 if(deadline===null||!Number.isFinite(deadline)||deadline<0)return '未指定窗口';
 return days>deadline?'整備會錯過窗口 '+(days-deadline)+' 天':days===deadline?'剛好趕上，沒有緩衝':'可提前 '+(deadline-days)+' 天就緒';
}

/** A short interactive preview uses the actual starter and never calls Career.pay or world.tick. */
export class WeatherDemo {
 readonly ship=new Vessel(structuredClone(STARTER[0]));
 step=0;
 act(){if(this.step===0){this.ship.next();this.step++;}else if(this.step===1&&this.ship.phase==='fly'){this.ship.next();this.step++;}else if(this.step===2){this.ship.setPanels(false);this.step++;}}
 tick(seconds:number){const v=this.ship;for(let i=0;i<Math.round(Math.max(0,Math.min(60,seconds))*10);i++){if(v.phase==='dead'||v.phase==='landed'||v.phase==='splashed')break;v.advance(.1);}}
}
export function showStarterDemo(){
 const demo=new WeatherDemo(),v=demo.ship,actions=['放飛氣球（空白）','讓降落傘待命（空白）','收起氣球（K）'];
 ask('晨霧 · 隔離試飛', '<p>這是晨霧的模擬副本：練習起飛、開傘和回收。不結算經費、知識或遊戲日期。</p><p id="wxReadout" role="status"></p><div id="wxControls"><button data-wx="go" class="green"></button> <button data-wx="wait">模擬 30 秒</button></div>',[{id:'no',t:'跳過或結束示範'}],()=>{});
 const row=document.querySelector<HTMLElement>('#wxControls')!,status=document.querySelector<HTMLElement>('#wxReadout')!,button=row.querySelector('button')!;
 const draw=()=>{const end=v.phase==='landed'||v.phase==='splashed'||v.phase==='dead';status.textContent='經過 '+Math.round(v.met)+' 秒 · 離地 '+Math.round(v.radar())+' m · 氣球'+(v.deployed?'展開':'收起')+' · 降落傘'+({packed:'收好',armed:'待命',open:'展開',gone:'已失去',down:'已落下'}[v.chute]??v.chute)+(end?' · '+(v.phase==='dead'?'失敗，正式進度未變。':'示範回收完成。'):'');row.hidden=end;button.textContent=actions[demo.step]??'等待著陸';button.disabled=demo.step>=3||(demo.step===1&&(v.phase!=='fly'||v.radar()<200));};
 row.onclick=e=>{const k=(e.target as HTMLElement).closest('button')?.dataset.wx;if(k==='go'){demo.act();demo.tick(12);}else if(k==='wait')demo.tick(30);draw();};draw();
}
