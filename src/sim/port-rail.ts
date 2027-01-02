import type {Base} from './outpost.ts';import {BODY} from './bodies.ts';import {capacity,door,connected,key,type Lot,type Town} from './town.ts';
export const pulseCost=8;
export function corridor(t:Town,l:Lot){const dir=[[0,1],[1,0],[0,-1],[-1,0]][l.r]??[0,1];const [x,z]=dir;return ![...t.lots,...(t.refinery?.machines??[])].some(o=>o!==l&&((o.x-l.x)*x+(o.z-l.z)*z)>0&&((o.x-l.x)*x+(o.z-l.z)*z)<=15&&Math.abs((o.x-l.x)*z-(o.z-l.z)*x)<3);}
function banks(t:Town){const net=t.cables?connected(t,'cables'):null;return t.lots.filter(l=>!l.left&&!l.build?.pending&&[1,12,31,32].includes(l.k)&&(!net||net.has(key(door(l)))));}
export function railStatus(a:Base,b:Base){const t=a.town;if(!t||a.air||!b.air||a.body!==b.body||BODY[a.body]?.g>3)return '僅限同天體、低重力地面上行';
 if(!b.plant?.fac?.includes(4))return '軌道接收端沒有已安裝的貨運碼頭';const r=capacity(t),l=r.at(22).find(x=>corridor(t,x));if(!l&&!a.plant?.fac?.includes(5))return '軌道未供電、方向前方受阻或未完工';if(!l&&t.lots.length>1&&!corridor(t,t.lots[0]))return '原有軌道淨空受阻';if(banks(t).reduce((n,x)=>n+(x.charge??0),0)<pulseCost)return '脈衝儲能尚缺，照原貨船運送';return '';}
export function pulse(a:Base){const t=a.town;if(!t)return false;const lots=banks(t);if(lots.reduce((n,x)=>n+(x.charge??0),0)<pulseCost)return false;let left=pulseCost;for(const x of lots){const n=Math.min(left,x.charge??0);if(n){x.charge!-=n;left-=n;}}return true;}
