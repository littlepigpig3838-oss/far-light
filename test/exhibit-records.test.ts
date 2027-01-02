import {Vector3,Quaternion} from 'three'
import {fixedObserver,surfaceOffset} from '../src/sim/exhibit.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {newWorld,loadWorld} from '../src/sim/world.ts'
import {Vessel} from '../src/sim/vessel.ts'
import {make} from '../src/sim/design.ts'
import {cleanHull,observedHull,direction,exhibits,rememberExhibit,traceRover,saveAngle,readAngle,type GalleryWorld} from '../src/sim/exhibit.ts'
const sample={body:'near',name:'月影號',source:'flight3',at:52,dir:[1,0,0]}
test('loading older worlds never invents a location, mission time or representative vessel',()=>{const w=newWorld();assert.deepEqual(exhibits(w),[]);assert.deepEqual(exhibits(w,[{name:'舊旗',d:[1,0,0]}]),[]);const list=exhibits(w,[{b:'near',name:'舊旗',d:[2,0,0]}]);assert.equal(list[0].at,undefined);assert.deepEqual(list[0].dir,[1,0,0]);assert.equal((w as GalleryWorld).exhibitBook,undefined)})
test('an actual flag does not duplicate the corresponding dated record; crash/ship evidence is independent',()=>{const w=newWorld(),f={b:'near',name:'月影號',d:[1,0,0]};assert.equal(rememberExhibit(w,{...sample,kind:'flag'}),true);assert.equal(rememberExhibit(w,{...sample,kind:'flag'}),false);rememberExhibit(w,{...sample,kind:'ship'});rememberExhibit(w,{...sample,kind:'wreck'});const rows=exhibits(w,[f]);assert.equal(rows.length,3);assert.equal(rows.find(e=>e.kind==='flag')!.at,52);assert.deepEqual(exhibits(loadWorld(JSON.parse(JSON.stringify(w))),[f]),rows)})
test('invalid observations are rejected with no save mutation',()=>{const w=newWorld();for(const dir of [[0,0,0],[NaN,0,1],[1,0],[Infinity,0,1]])assert.equal(rememberExhibit(w,{...sample,kind:'ship',dir}),false);assert.equal(rememberExhibit(w,{...sample,source:'',kind:'ship'}),false);assert.equal(rememberExhibit(w,{...sample,at:-1,kind:'ship'}),false);assert.equal((w as GalleryWorld).exhibitBook,undefined);assert.equal(direction(null),undefined)})
test('tracks require actual displacement; restart after jump, bounded checkpoints and replay',()=>{const w=newWorld();traceRover(w,sample,10000);assert.equal(exhibits(w).length,0);assert.equal(traceRover(w,{...sample,dir:[1,0,.00001]},10000),false);
 for(let i=1;i<90;i++)traceRover(w,{...sample,at:52+i,dir:[Math.cos(i*.001),0,Math.sin(i*.001)]},10000);assert.equal(exhibits(w)[0].points?.length,64);assert.deepEqual(exhibits(loadWorld(JSON.parse(JSON.stringify(w)))),exhibits(w));
 traceRover(w,{...sample,at:250,dir:[0,0,1]},10000);assert.equal(exhibits(w).length,1);traceRover(w,{...sample,at:252,dir:[.001,0,1]},10000);assert.equal(exhibits(w).length,2);assert.equal(exhibits(w)[1].points?.length,2)})
test('exhibit camera saves are per object, limited and survive reload without touching economy',()=>{const w=newWorld();rememberExhibit(w,{...sample,kind:'wreck'});const id=exhibits(w)[0].id;assert.equal(saveAngle(w,id,{pitch:9,yaw:1,distance:0}),true);assert.deepEqual(readAngle(loadWorld(JSON.parse(JSON.stringify(w))),id),{pitch:1.5,yaw:1,distance:3});assert.equal(readAngle(w,'unseen'),undefined);assert.equal(saveAngle(w,id,{pitch:NaN,yaw:1,distance:6}),false);assert.equal(w.sent,0);assert.deepEqual(w.done,{})})

test('offworld surface marks match a rotated translated body before and after floating-origin refreshes',()=>{
 const center=new Vector3(6.2e8,-2600,1.4e8),dir=new Vector3(.6,0,.8),spot=dir.clone().multiplyScalar(1737100),camLocal=spot.clone().add(new Vector3(100,30,-17)),origin=camLocal.clone();
 for(const radians of [.71,2.1,4.2]){const q=new Quaternion().setFromAxisAngle(new Vector3(0,1,0),radians),cam=camLocal.clone().applyQuaternion(q).add(center);
  const obs=fixedObserver(cam,center,q,new Vector3(),new Quaternion());assert.ok(obs.distanceTo(camLocal)<1e-6);
  const output=spot.clone().sub(origin).applyQuaternion(q).add(surfaceOffset(origin,obs,q,new Vector3()));const actual=spot.clone().applyQuaternion(q).add(center).sub(cam);assert.ok(output.distanceTo(actual)<1e-6);camLocal.add(new Vector3(3,1,-5))
 }
})

test('a recovered ship can exhibit the flight layout, not a fabricated template',()=>{const w=newWorld(),v=new Vessel(make('回收樣本',[],['probe','tank4','rtg'])),hull=observedHull(v);assert.ok(hull.parts.length>1);assert.equal(hull.total,v.L.insts.filter(i=>v.on(i)).length);assert.equal(rememberExhibit(w,{...sample,kind:'ship',hull}),true);const got=exhibits(loadWorld(JSON.parse(JSON.stringify(w))))[0].hull!;assert.deepEqual(got,hull);assert.equal(cleanHull({parts:[],total:0}),undefined);assert.equal(cleanHull({parts:[{...hull.parts[0],x:NaN}],total:1}),undefined)})
