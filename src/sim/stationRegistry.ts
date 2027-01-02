import {Matrix4,Object3D,Quaternion,Vector3} from 'three'
import {registerStation} from './stationSolid.ts'
import {siteFrame} from './site.ts'
import {survey,relief} from './town.ts'
import {floor} from './bodies.ts'
import type {Base} from './outpost.ts'

const active=new Map<Base,{key:string,release:()=>void}>()
export const registered=(b:Base)=>active.has(b)
export function syncStations(bases:Base[]){
 for(const [b,r] of active)if(!bases.includes(b)||!b.town||b.air){r.release();active.delete(b)}
 for(const b of bases){
  const t=b.town
  if(!t||b.air)continue
  const key=t.lots.map(l=>[l.k,l.x,l.z,l.r,l.left>0,!!l.sent||l.left<1].join(',')).join(';')+'|'+(t.refinery?.machines??[]).map(m=>[m.kind,m.x,m.z,m.left>0].join(',')).join(';')
  const r=active.get(b)
  if(r?.key===key)continue
  r?.release()
  const {body,c,dir,east,north}=siteFrame(b)
  const q=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(east,c,north.negate()))
  const models=t.lots.map(l=>{
   const model=new Object3D(),v=dir(l.x,l.z)
   model.position.copy(v).multiplyScalar(body.radius+floor(body,v)+.06+3*(survey(t,l).base-relief(t,l.x,l.z)))
   model.scale.setScalar(3);model.rotation.y=l.r*Math.PI/2;model.quaternion.premultiply(q)
   return model
  })
  const extra=(t.refinery?.machines??[]).map(m=>{const d=dir(m.x,m.z),model=new Object3D();model.position.copy(d).multiplyScalar(body.radius+floor(body,d)+.1);model.quaternion.copy(q);model.scale.setScalar(3);return model;});
  active.set(b,{key,release:registerStation(b.body,t,new Vector3(),new Quaternion(),models,extra)})
 }
}