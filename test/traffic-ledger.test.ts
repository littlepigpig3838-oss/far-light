import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTown,door,route,step,place,queue,type Town} from '../src/sim/town.ts'
import {pinWork,workQueue,serviceWindows,applyTownPolicy,roadTree,roadKey,tier,paveRoad,dispatchLocal,advanceTraffic,redirectLocal} from '../src/sim/traffic.ts'
const make=()=>{const t=createTown();t.food=20;t.lots.push({k:13,id:1,x:-5,z:0,r:0,left:0},{k:17,id:2,x:6,z:0,r:0,left:0},{k:17,id:3,x:0,z:8,r:0,left:0});t.serial=4;return t}
const total=(t:Town)=>t.food+t.lots.reduce((s,l)=>s+(l.rations??0),0)+(t.traffic?.run?.loaded??0)

test('each work truck obeys an independent pin; pausing, power loss or removal falls back without changing global priority',()=>{
 const t=make();t.study=1;t.lots.push({k:1,id:40,x:-10,z:0,r:0,left:0},{k:1,id:41,x:0,z:13,r:0,left:0},{k:14,id:4,x:0,z:-6,r:0,left:0});const kg=[15000,6000,3000];for(const [x,z] of [[10,10],[-10,-10],[10,-8]])assert.equal(place(t,kg,{k:2,id:-1,x,z,r:0,left:0}),'')
 const [a,b,c]=queue(t);assert.equal(pinWork(t,0,c.id),'');assert.equal(pinWork(t,1,b.id),'');assert.deepEqual(workQueue(t).map(x=>x.id),[c.id,b.id,a.id]);assert.deepEqual(queue(t).map(x=>x.id),[a.id,b.id,c.id]);step(t,kg)
 assert.equal(t.manifest?.find(m=>m.mode==='rover')?.id,c.id);assert.equal(t.manifest?.find(m=>m.mode==='helper')?.id,b.id)
 c.hold=true;assert.equal(workQueue(t,true)[0],a);assert.equal(t.traffic!.pins![0],null);assert.equal(pinWork(t,0,b.id),'');assert.equal(t.traffic!.pins![1],null)
 assert.equal(pinWork(t,0,null),'');assert.deepEqual(workQueue(t),queue(t));assert.equal(pinWork(t,1,a.id),'');t.lots=t.lots.filter(l=>l.k!==14);assert.deepEqual(workQueue(t,true),queue(t));assert.equal(t.traffic!.pins![1],null)
})
test('loaded freight yields real shared service cells and head-on edges only, never a nonexistent, zero-kg or belt order',()=>{
 const t=make();assert.equal(dispatchLocal(t,0,2,7),'');t.manifest=[{id:2,k:17,kg:250,mode:'rover'}];const w=serviceWindows(t);assert.ok(w.cells[1].size&&w.edges[1].size);const b=structuredClone(t);b.manifest=[{id:2,k:17,kg:0,mode:'rover'},{id:2,k:17,kg:250,mode:'belt'}];assert.ok(serviceWindows(b).cells.every(s=>!s.size))
 const long={...t.lots[2],x:12};t.lots[2]=long;const original=total(t);advanceTraffic(t);assert.ok((t.traffic!.run?.waited??0)>0);assert.equal(total(t),original);assert.equal(t.traffic!.run?.loaded,7);t.age++;t.manifest=[];advanceTraffic(t);assert.equal(total(t),original);assert.equal(t.traffic!.run,undefined);assert.equal(t.traffic!.lastDrop?.n,7)
})

test('road index finds shortest paths to all buildings and refuses overlaps',()=>{const t=make(),src=door(t.lots[0]),tree=roadTree(t.lots,src,16)
 for(const lot of t.lots){const p=door(lot);assert.equal(tree(p).length,route(t.lots,src,p).length)}
 assert.deepEqual(tree({x:0,z:0}),[]);assert.deepEqual(tree({x:16,z:0}),[]);assert.notEqual(roadKey({x:90,z:0}),roadKey({x:-10,z:1}))
})
test('paved roads are continuous, cost materials once, never teleport freight',()=>{const t=make(),kg=[100,0,0],a=door(t.lots[0]),b=door(t.lots[2]);assert.equal(paveRoad(t,kg,a,{x:2,z:a.z}),'')
 assert.match(dispatchLocal(t,0,2,8),/未連通/);assert.equal(t.food,20)
 assert.equal(paveRoad(t,kg,a,b),'');const paid=100-kg[0];assert.equal(paid,t.traffic!.roads.length*2);assert.match(paveRoad(t,kg,a,b),/已鋪/);assert.equal(kg[0],100-paid);
 assert.equal(dispatchLocal(t,0,2,8),'');assert.equal(t.food,12);assert.equal(t.lots[2].rations,undefined);assert.match(dispatchLocal(t,0,2,1),/前一張/);assert.equal(total(t),20)
 const saved=JSON.parse(JSON.stringify(t)) as Town;step(saved,[0,0,0]);assert.equal(saved.lots[2].rations,8);assert.equal(saved.traffic?.delivered,8);assert.equal(total(saved),20);advanceTraffic(saved);assert.equal(total(saved),20)
})
test('full or demolished destination holds only remainder; redirect intact after reload',()=>{const t=make();t.lots[2].rations=37;assert.equal(dispatchLocal(t,0,2,8),'');t.age++;advanceTraffic(t);assert.equal(t.lots[2].rations,40);assert.equal(t.traffic!.run!.loaded,5);assert.equal(t.traffic!.run!.state,'held')
 const copy=JSON.parse(JSON.stringify(t)) as Town;copy.lots[2].k=6;copy.age++;advanceTraffic(copy);assert.match(copy.traffic!.run!.note,/拆除/);assert.equal(redirectLocal(copy,3),'')
 for(let d=0;d<5;d++){copy.age++;advanceTraffic(copy)}assert.equal(copy.lots[3].rations,5);assert.equal(copy.traffic!.run,undefined);assert.equal(total(copy),57)
})
test('day stepping in close view, background and reload agree; presentation never advances inventory',()=>{const t=make();assert.equal(dispatchLocal(t,0,3,7),'');const a=structuredClone(t),b=structuredClone(t);
 for(let d=0;d<5;d++){for(const z of [3,20,52]){tier(z);roadTree(a.lots,door(a.lots[0]),16)(door(a.lots[3]))}
 step(a,[0,0,0]);step(b,[0,0,0]);if(d===2)Object.assign(b,JSON.parse(JSON.stringify(b)))}assert.deepEqual(a,b);assert.equal(a.traffic!.delivered,7)
})
test('zero/invalid cargo, no power, duplicate dispatch never debit',()=>{const t=make();for(const n of [0,-1,NaN,1.2,11])assert.notEqual(dispatchLocal(t,0,2,n),'');assert.equal(t.food,20);
 t.lots[2].rations=8;t.lots[1].left=1;assert.match(dispatchLocal(t,2,0,1),/供電/);assert.equal(t.lots[2].rations,8)
})
test('city policy edits limits without creating residents, loans or tickets',()=>{const t=make(),heads=t.cats.length,food=t.food;const p={grow:0,invite:1000,foodDays:21,job:2,dispatch:true,supply:true};assert.equal(applyTownPolicy(t,p),'');assert.equal(t.cats.length,heads);assert.equal(t.food,food);assert.equal(t.flight,undefined);assert.equal(t.settlers,1000);assert.equal(t.foodDays,21);assert.equal(t.priorityRole,2);const prev=structuredClone(t);assert.notEqual(applyTownPolicy(t,{...p,foodDays:Infinity}), '');assert.deepEqual(t,prev);assert.notEqual(applyTownPolicy(t,{...p,grow:100}),'');assert.deepEqual(t,prev)})
