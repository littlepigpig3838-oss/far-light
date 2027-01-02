/** Only observed surface events produce exhibits. Coordinates are body-fixed unit vectors; missing historical dates stay missing. */
import type {Vector3,Quaternion} from 'three'
/** Keep positions small after rebasing on a rotating planet, including when its world/display center is astronomical. */
export function fixedObserver(camera:Vector3,center:Vector3,frame:Quaternion,out:Vector3,scratch:Quaternion){return out.copy(camera).sub(center).applyQuaternion(scratch.copy(frame).invert())}
export function surfaceOffset(origin:Vector3,observer:Vector3,frame:Quaternion,out:Vector3){return out.copy(origin).sub(observer).applyQuaternion(frame)}

import type {Vessel} from './vessel.ts'
import type {World} from './world.ts'
export type HullPart={key:string;r0:number;r1:number;x:number;y:number;z:number;q:[number,number,number,number]}
export type HullEvidence={parts:HullPart[];total:number}
export function observedHull(v:Pick<Vessel,'L'|'on'>):HullEvidence{
 const list=v.L.insts.filter(i=>v.on(i));
 return {total:list.length,parts:list.slice(0,80).map(i=>({key:i.def.id,r0:i.r0,r1:i.r1,x:i.x,y:i.y,z:i.z,q:[i.q.x,i.q.y,i.q.z,i.q.w]}))}
}
export type Dir=[number,number,number]
export type ExhibitKind='wreck'|'ship'|'flag'|'trail'|'site'|'landing'
export type Exhibit={id:string;kind:ExhibitKind;body:string;name:string;dir:Dir;at?:number;points?:Dir[];journey?:string;hull?:HullEvidence;detail?:string}
export type Angle={yaw:number;pitch:number;distance:number}
type Book={seen:Exhibit[];views?:Record<string,Angle>;selected?:string}
export type GalleryWorld=World&{exhibitBook?:Book}
export type Observation={body:string;name:string;dir:number[];at:number;source:string}
export type FlagEvidence={b?:string;name:string;d:number[]}
const label=(x:unknown)=>typeof x==='string'?x.trim().slice(0,120):''
export function direction(p:unknown):Dir|undefined{if(!Array.isArray(p)||p.length!==3||!p.every(v=>typeof v==='number'&&Number.isFinite(v)))return
 const r=Math.hypot(...p);if(r<.00001||!Number.isFinite(r))return;return [p[0]/r,p[1]/r,p[2]/r]}
const book=(w:GalleryWorld):Book=>w.exhibitBook??={seen:[]}
function event(input:Observation,kind:ExhibitKind){const d=direction(input.dir),name=label(input.name),body=label(input.body),source=label(input.source)
 if(!d||!body||!source||!name||!Number.isFinite(input.at)||input.at<0)return
 return {id:JSON.stringify([kind,body,source]),kind,body,name,dir:d,at:input.at} satisfies Exhibit}
export function rememberExhibit(w:GalleryWorld,input:Observation&{kind:'ship'|'wreck'|'flag';hull?:HullEvidence}):boolean{
 const row=event(input,input.kind);if(!row)return false;const b=book(w);if(b.seen.some(i=>i.id===row.id))return false
 // Keep the earliest observation and the latest 63 of each kind; never infer older rows.
 const group=b.seen.filter(e=>e.kind===row.kind);if(group.length>=64)b.seen=b.seen.filter(e=>e.id!==group[1].id)
 const hull=input.hull&&input.kind==='ship'?cleanHull(input.hull):undefined;b.seen.push({...row,...(hull?{hull}:{})});return true
}
export function traceRover(w:GalleryWorld,input:Observation,radius:number):boolean{
 const obs=event(input,'trail');if(!obs||!Number.isFinite(radius)||radius<1)return false
 const b=book(w);let trail:Exhibit|undefined;for(let i=b.seen.length-1;i>=0;i--){const e=b.seen[i];if(e.id===obs.id||e.journey===obs.id){trail=e;break}}
 if(!trail){const records=b.seen.filter(e=>e.kind==='trail');if(records.length>=32)b.seen=b.seen.filter(q=>q.id!==records[1].id)
  b.seen.push({...obs,points:[obs.dir]});return true}
 const p=trail.points??=[trail.dir],last=p[p.length-1],m=Math.hypot(obs.dir[0]-last[0],obs.dir[1]-last[1],obs.dir[2]-last[2])*radius
 if(m<2)return false
 // A warp, rebase or reload jump is not a driven segment. Start a new continuous strip.
 if(m>200){if(p.length===1){trail.dir=obs.dir;trail.at=obs.at;trail.points=[obs.dir]}else{const group=b.seen.filter(q=>q.kind==='trail');if(group.length>=32)b.seen=b.seen.filter(q=>q.id!==group[1].id);b.seen.push({...obs,id:obs.id+':'+obs.at+':'+obs.dir.join(','),journey:obs.id,points:[obs.dir]})}return true}
 p.push(obs.dir);if(p.length>64)p.shift();trail.dir=p[0];return true
}
export function cleanHull(h:HullEvidence){if(!h||!Array.isArray(h.parts)||!Number.isSafeInteger(h.total)||h.total<h.parts.length)return;const parts=h.parts.slice(0,80).filter(p=>p&&typeof p.key==='string'&&Array.isArray(p.q)&&p.q.length===4&&[p.r0,p.r1,p.x,p.y,p.z,...p.q].every(Number.isFinite)&&p.r0>=0&&p.r1>=0&&p.r0<1000&&p.r1<1000&&Math.hypot(...p.q)>.5);return parts.length?{total:h.total,parts}:undefined}
export const exhibitNames:Record<ExhibitKind,string>={flag:'實地旗幟',wreck:'撞擊殘骸',ship:'舊船留影',trail:'車跡',site:'舊站紀念碑',landing:'首次登陸'}
export function exhibits(w:GalleryWorld,flags:FlagEvidence[]=[]):Exhibit[]{
 const out:Exhibit[]=[],ids=new Set<string>(),add=(e:Exhibit)=>{const dir=direction(e.dir);if(!dir||!label(e.body)||!label(e.name)||!Object.hasOwn(exhibitNames,e.kind)||ids.has(e.id))return;ids.add(e.id);out.push({...e,dir})}
 for(const e of Array.isArray(w.exhibitBook?.seen)?w.exhibitBook.seen:[])if(e&&(e.kind!=='trail'||(e.points?.length??0)>1))add(e)
 if(w.first)add({id:'first-landing',kind:'landing',name:w.first.ship,body:w.first.body,dir:w.first.d,at:w.first.t})
 for(const f of flags){const d=direction(f.d);if(!d||!label(f.b)||out.some(e=>e.kind==='flag'&&e.body===f.b&&Math.hypot(...d.map((v,i)=>v-e.dir[i]))<1e-8))continue
 add({id:'flag:'+f.b+':'+d.map(n=>n.toFixed(8)).join(','),kind:'flag',body:f.b!,dir:d,name:f.name,detail:'來自存檔中的實地插旗；未記時間不補造。'})}
 for(const h of w.heritage??[])if(!h.site.air)add({id:'site:'+h.site.id,kind:'site',body:h.site.body,dir:h.site.dir,name:h.site.name,at:h.at,detail:h.state==='cold'?'原址封存':'撤站留念'})
 return out
}
export function saveAngle(w:GalleryWorld,id:string,a:Angle){if(!id||id.length>250||![a.yaw,a.pitch,a.distance].every(Number.isFinite))return false
 const b=book(w);const v=b.views??={};if(!Object.hasOwn(v,id)&&Object.keys(v).length>=256)return false
 Object.defineProperty(v,id,{enumerable:true,configurable:true,writable:true,value:{yaw:a.yaw%(Math.PI*2),pitch:Math.max(.06,Math.min(1.5,a.pitch)),distance:Math.max(3,Math.min(18,a.distance))}});return true}
export function readAngle(w:GalleryWorld,id:string){const a=w.exhibitBook?.views?.[id];return a&&[a.yaw,a.pitch,a.distance].every(Number.isFinite)?{...a}:undefined}
