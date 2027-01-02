import {assay} from './follow-on.ts';
import {Vector3} from 'three';import {BODY,DAY,HOMEB,SUN} from './bodies.ts';import {dayOf,sunAt,type Survey,type Base} from './outpost.ts';import {strata} from './plant.ts';import type {World} from './world.ts';import type {Knowledge} from './knowledge.ts';
export type Pin={body:string;dir:[number,number,number];label:string;sample?:Survey};
export function pinPlace(w:World,body:string,site:string,slot:number){const b=BODY[body];if(!b||b.gas||b===SUN||!([0,1].includes(slot)))return false;
 const m=site.startsWith('s')?w.surveys[Number(site.substring(1))]:undefined;
 if(site.startsWith('s')&&(!m||m.b!==body))return false;if(!m&&!['equator','polar'].includes(site))return false;
 const d:[number,number,number]=m?[...m.d]:site==='equator'?[1,0,0]:[.3420201433,.9396926208,0];
 (w.pins??={})[slot]={body,dir:d,label:m?'實地勘測點':site==='equator'?'赤道候選地':'北緯 70° 候選地',...(m?{sample:structuredClone(m)}:{})};return true;}
export function evaluatePin(w:World,p:Pin,k:Knowledge,t:number){const b=BODY[p.body],v=new Vector3(...p.dir),span=dayOf(b),N=72,dt=span/N;
 let lit=0,dark=0,longest=0,no=0,maxNo=0;for(let i=0;i<N*2;i++){const time=t+i*dt,up=v.clone().applyAxisAngle(new Vector3(0,1,0),b.spin*time+b.phase);
 const home=HOMEB.pos(time,new Vector3()).sub(b.pos(time,new Vector3())).normalize();if(sunAt(b,p.dir,time)>0){if(i<N)lit++;dark=0;}else longest=Math.max(longest,++dark);
 if(home.dot(up)<=0)maxNo=Math.max(maxNo,++no);else no=0;}
 const tested=assay(w,b.id,p.dir),scanned=k.of(b.id).has(v),g=p.sample?strata(b.id,p.dir,w.seed):null;
 return {sun:Math.round(lit/N*100),dark:Math.min(N,longest)*dt/DAY,comms:Math.min(N,maxNo)*dt/DAY,scanned,
 slope:p.sample?(Math.atan(p.sample.slope)*180/Math.PI).toFixed(1)+'°（實測）':scanned?'已軌道測繪，近地坡度待測':'尚無地面數據（0–90°）',
 resources:tested?tested.map(q=>Math.round(q*100)+'%').join('／')+'（距離 500 m 內回收樣本化驗）':g?g.map(q=>Math.round(q*100)+'%').join('／')+'（實測區）':scanned?'已縮小至掃描格；礦層待實採':'未勘測：相對訊號 0–100%',
 escape:Math.round(Math.sqrt(2*b.mu/b.radius)),aboveOrbit:Math.round(Math.sqrt(b.mu/b.radius))};}
export function attachSurvey(w:World,b:Base){if(b.air)return false;const d=new Vector3(...b.dir),p=Object.values(w.pins??{}).filter(p=>p?.body===b.body&&p.sample).map(p=>({p,g:new Vector3(...p.dir).angleTo(d)*BODY[b.body].radius})).filter(q=>q.g<=500).sort((a,b)=>a.g-b.g)[0]?.p;
 if(!p?.sample)return false;b.planned=structuredClone(p.sample);return true;}
