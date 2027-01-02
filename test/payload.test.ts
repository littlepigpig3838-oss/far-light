import {test} from 'node:test';import assert from 'node:assert/strict';import {make} from '../src/sim/design.ts';import {Vessel} from '../src/sim/vessel.ts';import {NEAR} from '../src/sim/bodies.ts';import {pack,unpack} from '../src/sim/fleet.ts';import {createTown,place,removeLot,demolition} from '../src/sim/town.ts';import {newPlant} from '../src/sim/plant.ts';import type {Base} from '../src/sim/outpost.ts';import {holds,loadPack,returnPack,unloadPacks} from '../src/sim/payload.ts';
test('實際貨櫃受重量及體積限制，預製件靠登陸卸貨，不以原料冒充飛行器',()=>{
 const v=new Vessel(make('工地先遣',[],['probe','fieldPod'])),w={funds:1000},dry=v.mass;
 assert.equal(loadPack(v,'farm',w),'');assert.equal(v.mass,dry+550);assert.ok(loadPack(v,'home',w));assert.equal(w.funds,945);
 assert.equal(loadPack(v,'sun',w),'');assert.ok(returnPack(v,w));assert.equal(v.mass,dry+550);
 assert.equal(loadPack(v,'raw',w),'');assert.equal(loadPack(v,'food',w),'');
 const vv=unpack(pack('重讀',v.design,v));assert.equal(vv.mass,v.mass);assert.equal(holds(vv)[0].load.length,3);
 const b={id:'b0',body:'near',air:false,plant:newPlant(),town:createTown()} as Base;vv.body=NEAR;vv.phase='fly';assert.ok(unloadPacks(vv,b));vv.phase='landed';assert.ok(unloadPacks(vv,b));vv.feats.add('base:b0');assert.equal(unloadPacks(vv,b),'');
 assert.equal(vv.mass,dry);assert.deepEqual(b.plant!.kg,[400,100,50]);assert.equal(b.town!.food,20);assert.equal(b.town!.prefabs![4],1);assert.ok(unloadPacks(vv,b));
 const t=b.town!,kg=[0,0,0];assert.equal(place(t,kg,{k:4,id:-1,x:4,z:0,r:0,left:0}),'');assert.equal(t.prefabs![4],0);
 demolition(t,kg,t.lots[1]);assert.equal(t.prefabs![4],0);assert.equal(removeLot(t,kg,t.lots[1]),'');assert.equal(t.prefabs![4],1);assert.deepEqual(kg,[0,0,0]);
});
test('不能在軌道退貨，也不能用現金不足的採購變出貨物',()=>{const v=new Vessel(make('空船',[],['probe','fieldPod'])),w={funds:1};
 assert.ok(loadPack(v,'raw',w));assert.equal(w.funds,1);assert.equal(holds(v)[0].kg,0);w.funds=100;assert.equal(loadPack(v,'food',w),'');v.phase='fly';assert.equal(returnPack(v,w),false);assert.equal(w.funds,82);});

import {pair,join} from '../src/sim/dock.ts';
test('對稱貨櫃的每一實體各自記重，對接與分離不憑空複製、遺失或退款',()=>{
 const a=new Vessel(make('雙箱',['dock'],[['probe',{p:'fieldPod',n:2,a:0}]])),b=new Vessel(make('單箱',['dock'],['probe','fieldPod'])),wallet={funds:4000};
 const initial=a.mass;assert.equal(holds(a).length,2);assert.equal(loadPack(a,'raw',wallet),'');assert.ok(Math.abs(a.mass-initial-550)<.01);
 assert.deepEqual(holds(a).map(h=>h.kg),[550,0]);loadPack(b,'food',wallet);
 a.phase='fly';b.phase='fly';const link=pair(a,b);assert.ok(link);const j=join(a,b,link);assert.equal(holds(j).reduce((n,h)=>n+h.kg,0),590);
 j.undock();assert.equal(j.forks.length,1);const both=[j,...j.forks].flatMap(holds).flatMap(h=>h.load);assert.equal(both.length,2);assert.equal(both.reduce((n,p)=>n+p.kg,0),590);
 const old=a.snap();delete old.fieldLoadVersion;old.fieldLoads={[a.aero.insts.find(i=>i.def.id==='fieldPod')!.u]:[{code:'raw',kg:550,m3:.42,fee:42}]};const restored=new Vessel(a.design);restored.restore(old);
 assert.equal(holds(restored).reduce((n,h)=>n+h.kg,0),550);
});
