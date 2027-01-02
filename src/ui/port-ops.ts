import type {ask as dialog,Choice} from './ask.ts';
import type {World} from '../sim/world.ts';import type {Vessel} from '../sim/vessel.ts';import type {Base} from '../sim/outpost.ts';
import {cargoQuote} from '../sim/plant.ts';import {freightChoices,bookFreight,redirectPort,portBusy,type CarrierChoice} from '../sim/port-ops.ts';
const esc=(s:string)=>s.replace(/[<>&"']/g,c=>'&#'+c.charCodeAt(0)+';');
type Quote=NonNullable<ReturnType<typeof cargoQuote>>;
type Wallet=Parameters<typeof bookFreight>[6];
type Desk={world:World;ships:Vessel[];t:number;wallet:Wallet;ask:typeof dialog;done:(message:string)=>void;back:()=>void};
export function chooseFreight(c:Desk,a:Base,b:Base,q:Quote,M:Vessel[],backup?:Base){
 const z=freightChoices(a,b,M,q,c.wallet),opts:Choice[]=z.own.map(v=>({id:String(M.indexOf(v)),t:esc(v.design.name)+' · 自有船往返 '+z.roundTrip+' kg'}));
 opts.push({id:'contract',t:'付費委外 '+z.fee+'｜貨運航耗 '+q.fuel+' kg',...(z.fee>z.cash?{off:true}:{})},{id:'no',t:'取消'});
 return c.ask('選擇實際承運船','<p>貨量 '+Math.round(z.kilograms)+' kg。自有船必須是已購仍在起站的無人貨船，且貨櫃、往返油與原先預留均足夠；班次完成返航前不可操作或再接貨。委外不生成免費玩家船，另扣實際運費。</p><p>可支配現金 '+Math.round(z.cash)+'；生活及返航經費不動用。</p>',opts,id=>{
  if(id==='no')return c.back();const choice:CarrierChoice=id==='contract'?id:Number(id);const error=bookFreight(c.world,a,b,M,c.t,q,c.wallet,choice,backup);return c.done(error||'貨物已預約裝船，承運與泊位已鎖定');
 });
}
export function portLedger(c:Desk){
 const runs=(c.world.portRuns??[]).filter(r=>r.state!=='done').map(r=>({r,label:esc(r.carrierName)+' · '+esc(r.from.name)+' → '+esc(r.to.name)+' · '+({shipping:'已預約／運輸',held:'保留原貨權',returning:'回程',done:'完成'}[r.state])+'；實付 '+(r.fee+r.extraFees)}));
 return c.ask('共同港口航班與滯留貨物','<p>沒有免費承運。每批貨權只記一份，原件不刪除、不重新購料。</p>'+runs.map(({r,label})=>'<p>'+label+(r.why?' · '+esc(r.why):'')+'</p>').join(''),[...runs.filter(x=>x.r.state==='held'&&x.r.cargo).map((x,i)=>({id:'held:'+i,t:x.label})),{id:'no',t:'返回'}],id=>{
  if(id==='no')return c.back();const r=runs.filter(x=>x.r.state==='held'&&x.r.cargo)[Number(id.slice(5))]?.r;if(!r)return c.back();
  const sites=c.world.bases.filter(b=>!portBusy(b,c.t)&&(b.body===r.to.body&&b.air===r.to.air||b.id===r.from.id&&b.body===r.from.body));
  return c.ask('滯留貨物：指定備站或付費返航','<p>貨尚未入庫，未到站不得重複計算原料。費用不足或倉位不足會保留這筆貨權。</p>',[...sites.map((b,i)=>({id:String(i),t:esc(b.name)+(b.id===r.from.id?' · 原站返航':' · 備站')})),{id:'no',t:'返回'}],pick=>{
   if(pick==='no')return portLedger(c);return c.done(redirectPort(c.world,r.id,sites[Number(pick)],c.t,c.wallet)||'已保留原貨權並安排運送');
  });
 });
}

