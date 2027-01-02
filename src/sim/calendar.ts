import {DAY} from './bodies.ts';import {windowIn} from './route.ts';import type {World} from './world.ts';import type {Career} from './career.ts';import {nextReady} from './industry.ts';
export type TimeEntry={id:string;t:number;label:string;kind:'hands'|'delegate'|'notice';run?:string};
export function ahead(w:World,c:Career|undefined,now:number){const list:TimeEntry[]=[],add=(id:string,t:number,label:string,kind:TimeEntry['kind'],run?:string)=>{if(Number.isFinite(t)&&t>now+.01)list.push({id,t,label,kind,run});};
 for(const cs of w.cases)if(cs.until&&!['safe','half','lost','closed'].includes(cs.state))add('rescue_'+cs.id,cs.until,'救援截止 · '+cs.ship,'hands');
 for(const u of w.runs)if(u.state==='way')add('run_'+u.id, u.t1,u.name+' · 到站',u.hand?'hands':'delegate',u.id);
 for(const b of w.bases){const f=b.plant?.cargo;if(f)add('cargo_'+b.id,f.due,b.name+' · 貨到卸載','notice');const s=b.town?.service;if(s)add('service_'+b.id,s.due*DAY,b.name+' · 已包車的服務交接','delegate');
 const l=b.town?.lots.filter(l=>l.left>0&&!l.hold).sort((a,b)=>(b.priority??0)-(a.priority??0))[0];if(l)add('work_'+b.id+'_'+l.id,now+Math.max(1,l.left)*DAY,b.name+' · 施工預估（需按時供料）','notice');}
 for(const r of w.routes){const b=w.bases.find(b=>b.id===r.to);if(!b)continue;const lag=windowIn(r,b.body,now);if(lag>60)add('window_'+r.id,now+lag,r.name+' · 轉移窗口','notice');}
 const q=c?.works.queue[0];if(q)add('order_'+q.unit.id,nextReady(q),'供應商交付','notice');return list.sort((a,b)=>a.t-b.t||a.id.localeCompare(b.id));}
export function pinTime(w:World,e:TimeEntry,now:number){if(e.t<=now||!Number.isFinite(e.t)||e.t>now+4000*DAY||!e.id||!e.label)return false;
 const a=w.clocks??=[];const old=a.find(x=>x.id===e.id);if(old){Object.assign(old,e);return true;}if(a.length>=24)return false;a.push({...e});return true;}
export function firstClock(w:World,now:number,end:number){return (w.clocks??[]).filter(e=>e.t>=now-.001&&e.t<=end).sort((a,b)=>a.t-b.t)[0];}
export function ring(w:World,t:number){const z=(w.clocks??[]).filter(e=>e.t<=t+.001);if(z.length)w.clocks=(w.clocks??[]).filter(e=>e.t>t+.001);return z;}
