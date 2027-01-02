import {BoxGeometry,Matrix4,Quaternion,Vector3,type Object3D} from 'three'
import {addSolid,dropSolid} from './solid.ts'
import type {Town} from './town.ts'

// The flight camp is in metres relative to a moving reference marker. Physics
// queries use planet-fixed metres. Do not register decorative bolts or cables.
const box=new BoxGeometry(1,1,1)
const src={pos:box.attributes.position.array,index:box.index!.array}
let serial=0
export function registerStation(body:string,t:Town,origin:Vector3,orientation:Quaternion,models:Object3D[],extra:Object3D[]=[]){
 const key='station:'+serial++
 const frame=new Matrix4().compose(origin,orientation,new Vector3(1,1,1))
 for(const [i,l] of t.lots.entries()){
  const model=models[i]
  model.updateMatrix()
  const base=frame.clone().multiply(model.matrix)
  const block=(x:number,y:number,z:number,w:number,h:number,d:number,tilt=0)=>{
   const m=new Matrix4().makeRotationX(tilt).scale(new Vector3(w,h,d)).setPosition(x,y,z)
   addSolid(body,key,src,m.premultiply(base))
  }
  block(0,.245,0,2.27,.35,1.9)
  if(l.left){
   if(l.sent||l.left<1)block(0,1,0,2,1.2,1.72)
   continue
  }
  if(l.k===1){
   block(0,1.25,0,2.78,.075,2.62,-.42)
   for(const side of [-1,1])block(side*.715,.61,.57,.69,.38,.48)
  }else if(l.k===9){
   block(0,1.61,0,.38,2.42,.38)
   block(0,3.2,0,1.45,1,1.45)
  }else if(l.k===14){
   block(0,1.7,0,2.18,.14,1.92)
   for(const side of [-1,1])block(side*.9,1,0,.36,1.28,1.72)
  }else if([3,7,11,12,13,15,16,17].includes(l.k)){
   block(0,1.11,-.1,2.04,1.38,1.35)
  }else{
   block(0,1.12,-.14,2.36,1.4,1.38)
   block(0,.91,.8,.76,.76,.56)
   if(l.k===10)block(0,2.41,-.14,2.36,1.4,1.38)
   if(!l.k||l.k===5)block(-.54,2.19,-.14,.72,.73,.72)
   if(l.k===8)block(0,1.98,-.16,.94,.51,.94)
  }
 }
 for(const [i,model] of extra.entries()){const machine=t.refinery?.machines[i];if(!machine)continue;model.updateMatrix();const h=machine.left?.5:machine.kind==='drill'?3.3:machine.kind==='store'?1.5:2;
 const block=new Matrix4().makeScale(machine.kind==='kit'?3.25:1.7,h,machine.kind==='kit'?2.6:1.7).setPosition(0,h/2,0);
 addSolid(body,key,src,block.premultiply(frame.clone().multiply(model.matrix)));}
 return ()=>dropSolid(body,key)
}