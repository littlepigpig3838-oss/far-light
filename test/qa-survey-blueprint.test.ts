import test from 'node:test';import assert from 'node:assert/strict';
import {Vector3} from 'three';import {BODY} from '../src/sim/bodies.ts';import {loadWorld} from '../src/sim/world.ts';import {pinPlace,attachSurvey} from '../src/sim/landingbook.ts';import type {Survey} from '../src/sim/outpost.ts';import {fixture} from '../tools/late-fixture.mjs';
test('施工圖採用最接近著陸點的實測記錄，兩個 500 m 圈重疊時不因候選欄順序選錯',()=>{
 const w=loadWorld(JSON.parse(fixture().slot).world),b=w.bases[0],body=b.body;
 const dir=(d:number):[number,number,number]=>{const p=new Vector3(...b.dir).applyAxisAngle(new Vector3(0,1,0),d/BODY[body].radius);return [p.x,p.y,p.z];};
 const sample=(dist:number,ice:number):Survey=>({b:body,d:dir(dist),ice,sun:.5,slope:.07,t:2});
 w.surveys=[sample(420,.13),sample(0,.83)];assert.ok(pinPlace(w,body,'s0',0));assert.ok(pinPlace(w,body,'s1',1));
 assert.ok(attachSurvey(w,b));assert.deepEqual(b.planned,w.surveys[1],'should use sample under new facility instead of first candidate 420 metres away');
 assert.ok(pinPlace(w,body,'s1',0));assert.ok(pinPlace(w,body,'s0',1));delete b.planned;assert.ok(attachSurvey(w,b));assert.deepEqual(b.planned,w.surveys[1]);
 assert.notEqual(b.planned,w.surveys[1]);b.planned!.ice=.5;assert.equal(w.surveys[1].ice,.83);
});
test('未加入候選的遠方測區、空中基地與跨星站點不可冒用實測資料；500m 前後留界線',()=>{
 const w=loadWorld(JSON.parse(fixture().slot).world),b=w.bases[0],body=b.body;
 const d=(m:number):[number,number,number]=>new Vector3(...b.dir).applyAxisAngle(new Vector3(0,1,0),m/BODY[body].radius).toArray() as [number,number,number];
 w.surveys=[{b:body,d:d(500.1),ice:.4,slope:.2,sun:.4,t:3}];assert.ok(pinPlace(w,body,'s0',0));assert.equal(attachSurvey(w,b),false);assert.equal(b.planned,undefined);
 w.surveys[0].d=d(499.9);assert.ok(pinPlace(w,body,'s0',0));assert.equal(attachSurvey(w,{...b,air:true}),false);assert.equal(attachSurvey(w,{...b,body:'home'}),false);
 assert.ok(attachSurvey(w,b));assert.equal(b.planned?.ice,.4);
});
