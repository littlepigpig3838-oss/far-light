import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Object3D,Quaternion,Vector3} from 'three'
import {registerStation} from '../src/sim/stationSolid.ts'
import {createTown} from '../src/sim/town.ts'
import {solidsNear,sweepStation,touch} from '../src/sim/solid.ts'
test('聚落碰撞採天體固定座標，屋頂與側向接觸、外側留空、卸載清除',()=>{
 const body='test-camp',origin=new Vector3(1e6,11,-500)
 const frame=new Quaternion().setFromAxisAngle(new Vector3(0,0,1),.67)
 const model=new Object3D()
 model.scale.setScalar(3);model.position.set(70,12,1);model.rotation.y=Math.PI/2
 const release=registerStation(body,createTown(),origin,frame,[model])
 const at=(x:number,y:number,z:number)=>new Vector3(x,y,z).applyMatrix4(model.matrix).applyQuaternion(frame).add(origin)
 const roof=at(0,1.81,-.14),near=solidsNear(body,roof,10)
 const fast=sweepStation(near,at(-7,1.12,-.14),at(7,1.12,-.14),.02)
 assert.ok(fast&&fast.n.dot(at(-1,0,0).sub(at(0,0,0)).normalize())>.99)
 assert.equal(sweepStation(near,at(-7,5,0),at(7,5,0),.02),null)
 assert.ok(touch(near,roof)!.n.dot(new Vector3(0,1,0).applyQuaternion(frame))>.99)
 assert.ok(touch(near,at(1.17,1.12,-.14)))
 assert.equal(touch(near,at(1.5,1.12,-.14)),null)
 release()
 assert.equal(solidsNear(body,roof,10).length,0)
})
import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {NEAR} from '../src/sim/bodies.ts';import {pack,unpack} from '../src/sim/fleet.ts';
test('完整飛行更新：高速載具及重讀後的背景船不會穿過站體，偏離站體則保持飛行',()=>{
 const hub=new Vector3(0,NEAR.radius+5000,0),model=new Object3D();model.scale.setScalar(3);
 const release=registerStation(NEAR.id,createTown(),hub,new Quaternion(),[model]);
 const launch=(offset:number)=>{const d=make('碰撞驗收',[],['probe']),v=new Vessel(d);v.body=NEAR;v.t=0;v.phase='fly';
 v.r.copy(v.toInertial(hub.clone().add(new Vector3(-8,3.4,offset))));v.v.copy(v.toInertial(new Vector3(450,0,0)));v.q.setFromAxisAngle(new Vector3(0,1,0),v.spinAngle);v.w.set(0,0,0);return v;};
 try {const v=launch(0),loaded=unpack(pack('背景',v.design,v)),clear=launch(50);
 for(const a of [v,loaded,clear])a.advance(.10);assert.equal(v.phase,'dead');assert.equal(loaded.phase,'dead');assert.equal(clear.phase,'fly');}
 finally{release();}
});
