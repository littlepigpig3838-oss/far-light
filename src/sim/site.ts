import {Vector3} from 'three'
import {sunAt} from './outpost.ts'
import {DAY,BODY,floor} from './bodies.ts'
import type {Base} from './outpost.ts'
import type {Vessel} from './vessel.ts'
import {radiusOf,createTown,type Lot} from './town.ts'

// Use the permanent survey marker, independent of which vessel is closest today.
export function siteFrame(b:Base){
 const body=BODY[b.body],c=new Vector3(...b.dir).normalize()
 const east=new Vector3().crossVectors(new Vector3(0,1,0),c)
 if(east.lengthSq()<1e-6)east.set(1,0,0)
 east.normalize()
 const north=new Vector3().crossVectors(c,east).normalize()
 const dir=(x:number,z:number)=>c.clone().addScaledVector(east,(75+3*x)/body.radius).addScaledVector(north,-3*z/body.radius).normalize()
 return {east,north,c,body,dir}
}

export function daylight(b:Base,start:number){
 const body=BODY[b.body]
 let sum=0
 for(let i=0;i<12;i++)sum+=Math.max(0,Math.min(1,5*sunAt(body,b.dir,start+DAY*(i+.5)/12)))
 return Math.round(14*sum/12)
}
export function groundSurvey(b:Base){
 const {body,dir}=siteFrame(b),zero=floor(body,dir(0,0));
 return (x:number,z:number)=>Math.round((floor(body,dir(x,z))-zero)*100)/300;
}
export function surveySite(b:Base,start?:number){
 const {body,dir}=siteFrame(b)
 const t=createTown(),origin=floor(body,dir(0,0))
 const heights:number[]=[]
 for(let z=-16;z<=16;z++)for(let x=-16;x<=16;x++){
  const metres=floor(body,dir(x,z))-origin
  heights.push(Math.round(metres*100)/300)
 }
 if(start!==undefined)t.sun=daylight(b,start)
 t.heights=heights
 return t
}

// Quantize body-fixed survey coordinates, so rebuilding a camp never refreshes its seam.
const fields=new WeakMap<Base,string[]>()
export function syncOre(b:Base,ledger:Record<string,number>){
 const t=b.town
 if(!t)return
 let zones=fields.get(b)
 if(!zones){
  const {body,dir}=siteFrame(b)
  zones=Array.from({length:9},(_,i)=>{
   const pos=dir((i%3-1)*9,(Math.floor(i/3)-1)*9).multiplyScalar(body.radius/16)
   return 'seam/'+body.id+'/'+pos.toArray().map(Math.round).join('/')
  })
  fields.set(b,zones)
 }
 for(let i=0;i<9;i++){
  const key=zones[i],used=Math.max(t.dug?.[i]??0,ledger[key]??0)
  if(!used)continue
  ledger[key]=used;(t.dug??={})[i]=used
 }
}
export function landingZones(b:Base,ships:Vessel[]){
 const {body,east,north,c}=siteFrame(b)
 const zones:{x:number,z:number,r:number}[]=[]
 for(const v of ships){
  if(v.body!==body||v.phase!=='landed')continue
  const p=v.toFixed(v.r).normalize(),cos=p.dot(c)
  if(cos<=0)continue
  const x=(p.dot(east)*body.radius/cos-75)/3,z=-p.dot(north)*body.radius/cos/3
  if(Math.max(Math.abs(x),Math.abs(z))>Math.max(80,(b.town?radiusOf(b.town):16)+24))continue
  let radius=1
  for(const point of v.agg.pts){
   const w=point.p.clone().sub(v.com).applyQuaternion(v.q)
   radius=Math.max(radius,w.addScaledVector(v.r,-w.dot(v.r)/v.r.lengthSq()).length())
  }
  zones.push({x,z,r:(radius+1.5)/3})
 }
 return zones
}
export function obstructed(zones:ReturnType<typeof landingZones>,l:Lot){
 return zones.some(p=>Math.hypot(Math.max(0,Math.abs(p.x-l.x)-1.5),Math.max(0,Math.abs(p.z-l.z)-1.5))<=p.r)
}
