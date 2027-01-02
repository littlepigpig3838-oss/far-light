import test from 'node:test'
import assert from 'node:assert/strict'
import {advanceStudies,type Project} from '../src/sim/studies.ts'

test('研究完成後空出工作位，仍未回傳的成果不阻塞後續研究',()=>{
 const p:Project[]=[{id:0,work:30},{id:1,work:30,sent:true},{id:2,work:29.5},{id:3,work:0}]
 advanceStudies(p,2,1,2)
 assert.deepEqual(p.map(q=>q.work),[30,30,30,1.5])
})

test('兩間研究室完成時重新分配人力，快轉與逐日結算一致',()=>{
 const p:Project[]=[{id:0,work:29},{id:1,work:28},{id:2,work:0},{id:3,work:0}]
 const daily=structuredClone(p)
 advanceStudies(p,4,2,4)
 for(let i=0;i<4;i++)advanceStudies(daily,1,2,4)
 assert.deepEqual(p,daily)
 assert.deepEqual(p.map(q=>q.work),[30,30,3,2])
})

import {Career} from '../src/sim/career.ts';import {createTown,place,removeLot,capacity} from '../src/sim/town.ts';
import {propose,transmit} from '../src/sim/studies.ts';import {NEAR} from '../src/sim/bodies.ts';import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import type {Base} from '../src/sim/outpost.ts';
test('不同站不能賣同一研究；樣本只扣一件，交付醫學後才可買外購客艙，存讀不重複收費',()=>{
 const c=new Career(),v=new Vessel(make('外站地質',[],[['probe',{p:'gpr'}]])),b={body:NEAR.id,dir:[0,1,0],id:'b1',air:false,town:createTown(),studies:[],log:[],t:0} as unknown as Base;
 v.samples=['晶層'];assert.equal(propose(b,[v],8),'');assert.equal(v.samples.length,0);assert.match(propose(b,[v],8),/已排/);b.studies![0].work=30;
 const p:string[]=[];assert.equal(transmit(b,false,p),0);assert.equal(transmit(b,true,p),1);const m={rp:6,fund:110,papers:p};assert.deepEqual(c.report(NEAR,false,m),{rp:6,fund:110});assert.ok(c.fieldFindings.includes(8));assert.deepEqual(Career.load(c.save()).report(NEAR,false,m),{rp:0,fund:0});
 assert.ok(!c.has('medCab'));b.town!.cats.push({name:'醫',role:3,id:2});assert.equal(propose(b,[v],9),'');b.studies![1].work=30;const q:string[]=[];transmit(b,true,q);c.report(NEAR,false,{rp:5,fund:80,papers:q});assert.ok(c.has('medCab'));
 assert.deepEqual(c.report(NEAR,false,{rp:4,fund:70,papers:['near/surface/99/notValid','home/surface/1/']}),{rp:0,fund:0});
});
test('節省的施工材料既不再扣也不能拆出，地下床與極夜補光按真實設備生效',()=>{
 const t=createTown(),kg=[7000,7000,7000];t.findings=[6,7,8,10];const before=[...kg];assert.equal(place(t,kg,{k:2,id:-1,x:4,z:0,r:0,left:0}),'');const l=t.lots.at(-1)!;
 assert.equal(before[0]-kg[0],360);assert.equal(removeLot(t,kg,l),'');assert.deepEqual(kg,before);
 const add=(k:number)=>t.lots.push({k,id:t.serial++,x:4*t.lots.length,z:0,r:0,left:0});add(13);add(13);add(2);add(3);add(4);t.sun=0;t.lots.find(l=>l.k===2)!.chambers=true;
 const after=capacity(t);assert.equal(after.beds,3);const old=capacity({...t,findings:[]});assert.ok(after.spare>old.spare);assert.ok(after.waterPerCrop<old.waterPerCrop);
});
