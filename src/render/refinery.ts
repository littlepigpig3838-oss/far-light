/** Instanced industrial equipment in settlement grid units (3 m per unit).
 * Four shared primitives, no per-machine mesh trees or image allocations on refresh. */
import * as T from 'three';import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {machines,type Refinery,type RefineryMachine} from '../sim/refinery.ts';
import {relief,type Town,type Point} from '../sim/town.ts';
type TownWithFactory=Town&{refinery?:Refinery};
const colors:Record<RefineryMachine['kind'],number>={store:0xb7a68a,drill:0xe1a14e,sort:0xd9b66f,smelt:0xb75c44,alloy:0x965843,silicon:0x78a6b4,electronics:0x679d89,kit:0x738ca6};
export function refineryVisuals(){
 const group=new T.Group();group.name='實體礦業與工廠';
 const combine=(a:T.BufferGeometry[])=>{const g=mergeGeometries(a)!;for(const p of a)p.dispose();return g};
 const shell=combine([new T.BoxGeometry(1,1,1),new T.BoxGeometry(.86,.20,.07).translate(0,.22,.51),new T.BoxGeometry(.11,.57,.095).translate(-.42,-.04,.53),new T.BoxGeometry(.11,.57,.095).translate(.42,-.04,.53)]);
 const rotor=combine([new T.CylinderGeometry(.46,.50,1,8),new T.CylinderGeometry(.51,.51,.13,8).translate(0,.38,0),new T.BoxGeometry(1.03,.15,.17).translate(0,.49,0)]);
 const shape=[new T.BoxGeometry(1,1,1),shell,rotor,new T.BoxGeometry(1,1,1)];
 const paint=[new T.MeshStandardMaterial({color:0xffffff,roughness:.92}),new T.MeshStandardMaterial({color:0xffffff,roughness:.72,metalness:.15}),new T.MeshStandardMaterial({color:0xffffff,roughness:.59,metalness:.42}),new T.MeshBasicMaterial({color:0xffffff})];
 let meshes:T.InstancedMesh[]=[],limit=0,prev='';const drivers:{i:number;x:number;y:number;z:number;s:number;h:number}[]=[];let lastTick=-1;
 const tmp=new T.Object3D(),c=new T.Color();
 function ensure(n:number){if(n<=limit)return;limit=Math.max(8,2**Math.ceil(Math.log2(n)));for(const x of meshes){group.remove(x);x.dispose()}meshes=shape.map((g,i)=>{const m=new T.InstancedMesh(g,paint[i],limit);m.count=0;m.castShadow=i!==3;m.receiveShadow=i!==3;m.frustumCulled=false;m.instanceMatrix.setUsage(T.DynamicDrawUsage);group.add(m);return m})}
 function at(j:number,i:number,x:number,y:number,z:number,w:number,h:number,d:number,color:number){tmp.position.set(x,y,z);tmp.scale.set(w,h,d);tmp.rotation.set(0,0,0);tmp.updateMatrix();meshes[j].setMatrixAt(i,tmp.matrix);meshes[j].setColorAt(i,c.setHex(color))}
 function sync(t:TownWithFactory,focus?:Point,range=Infinity){
  const defs=(t.refinery?.machines??[]).filter(m=>!focus||Math.hypot(m.x-focus.x,m.z-focus.z)<=range);
  const stamp=defs.map(m=>[m.id,m.kind,m.x,m.z,m.left,m.hold,m.why,m.last,relief(t,m.x,m.z)].join('/')).join('|');if(stamp===prev&&meshes.length)return;prev=stamp;
  ensure(defs.length);if(!meshes.length)return;
  drivers.length=0;defs.forEach((m,i)=>{const d=machines[m.kind],size=d.size,base=relief(t,m.x,m.z),x=m.x,z=m.z,h=m.left?.18:m.kind==='drill'?1.9:m.kind==='smelt'||m.kind==='alloy'?1.32:.86;
   at(0,i,x,base+.09,z,size*2+.7,.18,size*2+.7,0x555b61);
   at(1,i,x,base+.18+h/2,z,size*1.6,h,size*1.55,m.left?0x99744f:colors[m.kind]);
   const tower=m.left?.2:m.kind==='drill'?1.4:m.kind==='smelt'||m.kind==='alloy'?.9:.32;
   at(2,i,x+size*.42,base+.18+h+tower/2,z-size*.25,size*.45,tower,size*.45,0x879199);
   at(3,i,x-size*.45,base+.18+h*.8,z+size*.78,size*.25,.13,.09,m.left?0xe7a553:m.last>0?0xb2efdb:m.hold?0x737b87:0x76766c);
   // The detailed top mechanism is baked into the original four instance layers. Only measured real machinery moves.
   if(!m.left&&!m.hold&&m.last>0&&['drill','sort','smelt','alloy'].includes(m.kind))drivers.push({i,x:x+size*.42,y:base+.18+h+tower/2,z:z-size*.25,s:size*.45,h:tower});
  });
  for(const m of meshes){m.count=defs.length;m.instanceMatrix.needsUpdate=true;if(m.instanceColor)m.instanceColor.needsUpdate=true}
 }
 function tick(now:number,near:boolean){if(!near||!drivers.length||!meshes.length||now-lastTick<85)return;lastTick=now;for(const d of drivers){tmp.position.set(d.x,d.y,d.z);tmp.scale.set(d.s,d.h,d.s);tmp.rotation.set(0,now*.0016+d.i*.4,0);tmp.updateMatrix();meshes[2].setMatrixAt(d.i,tmp.matrix)}meshes[2].instanceMatrix.needsUpdate=true}
 function dispose(){for(const m of meshes){group.remove(m);m.dispose()}meshes=[];shape.forEach(x=>x.dispose());paint.forEach(x=>x.dispose());limit=0;prev=''}
 return {group,sync,tick,dispose,get count(){return meshes[0]?.count??0},get drawCalls(){return meshes.length}};
}
