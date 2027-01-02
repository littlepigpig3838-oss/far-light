/** Tethered surveying at the mapped lunar cave and ocean buoy. Operations settle
 * against the game's monotonic clock, not clicks. A sample remains on the probe
 * until physically retrieved; all electrical work is charged to the connected fleet. */
import {DAY} from './bodies.ts';
import {fieldDistance,fieldRadius,gearOf} from './frontier.ts';
import type {Base} from './outpost.ts';
import type {Vessel} from './vessel.ts';
type Mode='cave'|'ocean';
type Operation='lower'|'scan'|'recover'|'raise';
export interface Sounding {mode:Mode;paid:boolean;depth:number;sample?:string;results:string[];pending?:{kind:Operation;from:number;due:number;depth:number;paid:number;manual?:boolean};log:[number,string][];trip:number}
type SoundBase=Base&{sounding?:Sounding};
export const soundingModes={cave:{name:'近月洞穴纜索探頭',step:30,max:120,need:60,result:'玄冰洞壁深層冰樣',cost:[60,15,20],desc:'洞底以下 60 米才可採取受遮蔽冰層；使用現有地下雷達定位。'},ocean:{name:'海洋繫索無人潛標',step:40,max:160,need:80,result:'甲烷湖底分層液樣',cost:[80,25,35],desc:'潛至至少 80 米才可測到深水分層；返航回收取回液樣。'}} as const;
export const soundingMode=(b:Base):Mode|null=>b.air?null:b.body==='near'?'cave':b.body==='veil'?'ocean':null;
export function soundingGear(b:Base,M:Vessel[]){const mode=soundingMode(b);return mode==='cave'?M.some(v=>gearOf([v]).has('radar')):mode==='ocean'?M.some(v=>{const g=gearOf([v]);return g.has('probe')&&g.has('sensor')}):false}
export function soundingCharge(M:Vessel[]){return M.reduce((a,v)=>a+Math.max(0,v.charge),0)}
const say=(s:Sounding,t:number,msg:string)=>{s.log.push([t,msg]);if(s.log.length>40)s.log.splice(0,s.log.length-40)};
function debit(b:Base,M:Vessel[],n:number){const all=soundingCharge(M),cap=M.reduce((a,v)=>a+v.capE,0);if(n>all+1e-9)return false;const remaining=Math.max(0,all-n);b.e=cap?remaining/cap:0;for(const v of M)v.charge=v.capE*b.e;return true}
export function soundingStart(b:SoundBase,M:Vessel[],t:number){const mode=soundingMode(b);if(!mode||fieldDistance(b)>fieldRadius(b.body))return '需在已標示的洞口／海湖考察範圍內建立地面站';
 if(!soundingGear(b,M))return mode==='cave'?'接入船需真實地下雷達':'同一艘無人船需有科學感測器';
 if(b.sounding?.paid)return '探頭已架設';
 const p=b.plant,cost=soundingModes[mode].cost;if(!p||cost.some((n,i)=>p.kg[i]<n||!Number.isFinite(p.kg[i])))return '未備妥探頭材料';
 cost.forEach((n,i)=>p.kg[i]-=n);b.sounding={mode,paid:true,depth:0,results:[],log:[[t,'探頭支架架設，待下放']],trip:1};return '';
}
export function soundingQuote(b:SoundBase,M:Vessel[],kind:Operation,t:number){const s=b.sounding;if(!s||!s.paid)return {why:'先架設探頭',due:t,depth:0,energy:0};const f=soundingModes[s.mode],g=soundingGear(b,M);
 let why='',depth=s.depth,time=0,energy=0,manual=false;
 if(s.pending)why='上一項作業仍在進行';
 else if(kind==='lower'){if(!g)why='測量儀器未接入';if(s.depth>=f.max)why='已到安全纜長上限';depth=Math.min(f.max,s.depth+f.step);time=DAY/32*(1+depth/f.max);energy=70+depth*.6;}
 else if(kind==='scan'){if(!g)why='測量儀器未接入';else if(s.depth<f.need)why='深度不足：表層樣本不等於深層資料';else if(s.sample||s.results.includes(f.result))why='已有該地深層樣本，不重複領取';time=DAY/24;energy=100;}
 else if(kind==='raise'||kind==='recover'){if(!s.depth)why='探頭已在地表';depth=kind==='recover'?0:Math.max(0,s.depth-f.step);time=DAY/32*(s.depth-depth)/f.step;energy=35+(s.depth-depth)*.5;
  if(soundingCharge(M)<energy||!g){if(M.some(v=>v.crew>0)){manual=true;time*=3;energy=0}else why='儲電不足或無遙控器；接入有電的儀器船，或請有人船操作手搖絞盤'}}
 else why='未知探測作業';
 if(!why&&soundingCharge(M)+1e-9<energy)why='剩餘電量不足，先補電；可選較短回升或手搖回收';
 return {why,due:t+time,depth,energy,manual};
}
export function soundingRequest(b:SoundBase,M:Vessel[],kind:Operation,t:number){const q=soundingQuote(b,M,kind,t);if(q.why)return q.why;
 if(!debit(b,M,q.energy))return '電量不足';const s=b.sounding!;s.pending={kind,from:t,due:q.due,depth:q.depth,paid:q.energy,...(q.manual?{manual:true}:{})};say(s,t,'開始'+({lower:'下放',raise:'回升',scan:'深層採樣',recover:'全纜回收'})[kind]+'；已使用 '+q.energy.toFixed(1)+' 電量');return '';
}
export function soundingAbort(b:SoundBase,t:number){const s=b.sounding;if(!s?.pending)return '沒有待取消作業';delete s.pending;say(s,t,'停止作業，探頭保持上次已確認位置；已耗電量不返還');return ''}
export function advanceSounding(b:SoundBase,M:Vessel[],t:number){
 const s=b.sounding,p=s?.pending;if(!s||!p||t<p.due)return false;
 if(p.kind==='scan'||p.kind==='lower'){if(!soundingGear(b,M))return false}
 if((p.kind==='raise'||p.kind==='recover')&&!soundingGear(b,M)&&!M.some(v=>v.crew>0))return false;
 const f=soundingModes[s.mode];s.depth=p.depth;delete s.pending;
 if(p.kind==='scan'){s.sample=f.result;say(s,t,'深層探頭取得樣本，須實際回收到站');}
 else say(s,t,'探頭位於 '+s.depth+' 公尺');
 if(s.depth===0&&s.sample){const v=M.find(a=>soundingMode(b)==='cave'?gearOf([a]).has('radar'):gearOf([a]).has('sensor'))??M.find(a=>a.crew>0);
  if(!v){say(s,t,'樣本已回地表，待有設備船接收');return true}
  if(!s.results.includes(s.sample)){v.samples.push(s.sample);s.results.push(s.sample);say(s,t,'已交接實物 '+s.sample);b.log.push([t,'野外探查：'+s.sample]);}
  delete s.sample;s.trip++;
 }return true
}
export function retrieveSurfaceSample(b:SoundBase,M:Vessel[],t:number){const s=b.sounding;if(!s||s.depth||s.pending||!s.sample)return '探頭未回到可接收位置';const v=M.find(a=>soundingGear(b,[a])||a.crew>0);if(!v)return '缺接收船';
 if(!s.results.includes(s.sample)){v.samples.push(s.sample);s.results.push(s.sample);b.log.push([t,'野外探查：'+s.sample]);}delete s.sample;s.trip++;return ''
}
