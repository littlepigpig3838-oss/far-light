import test from 'node:test';import assert from 'node:assert/strict';import {catalog,createTown,place,step} from '../src/sim/town.ts';import {buildRefinery} from '../src/sim/refinery.ts';import {captureDistrict,previewDistrict} from '../src/sim/district-plan.ts';import {pinWork,workQueue} from '../src/sim/traffic.ts';
const env={body:'near',dir:[1,0,0] as [number,number,number],seed:73},fund=()=>[55000,40000,30000] as [number,number,number];
function origin(){const t=createTown(),kg=fund();for(const [k,x,z] of [[1,0,5],[2,5,5]]){assert.equal(place(t,kg,{id:-1,left:0,k,x,z,r:0}),'');}assert.equal(pinWork(t,0,t.lots[2].id),'');
 assert.equal(buildRefinery(t,kg,'store',{x:-7,z:0},env),'');assert.equal(buildRefinery(t,kg,'smelt',{x:-7,z:6},env),'');t.refinery!.ore=[220,17,30,0];t.refinery!.machines[1].daylight=true;t.refinery!.machines[1].produced=700;return t;}
test('full district preview funds all machines and wiring, remaps engineering vehicle to the destination ID; no source ore or output is cloned',()=>{
 const source=origin(),d=captureDistrict(source),dest=createTown(),budget=fund();dest.serial=40;dest.cables=[];const before=JSON.stringify(dest);
 const p=previewDistrict(dest,budget,d,()=>false,{...env,seed:211});assert.equal(p.error,'');assert.equal(JSON.stringify(dest),before);const t=p.copy!;assert.equal(p.added,4);assert.ok(p.cost.every(x=>x>0));assert.equal(t.refinery!.env!.seed,211);assert.deepEqual(t.refinery!.ore,[0,0,0,0]);assert.ok(t.refinery!.machines.every(m=>m.left>0&&m.produced===0));assert.ok(t.refinery!.machines[1].daylight);assert.equal(workQueue(t)[0].id,t.lots[2].id);assert.ok(t.cables?.length&&t.belts?.length);assert.equal(p.notes.length,1);
 assert.match(previewDistrict(t,budget,d,()=>false,env).error,/皆已就位/);assert.equal(JSON.stringify(dest),before);
});
test('old layout remains compatible, and shortages or steep terrain cannot half-build, double-charge or assign a vehicle',()=>{
 const src=origin(),d=captureDistrict(src),t=createTown();assert.equal(previewDistrict(t,fund(),d.lots).error,'');assert.match(previewDistrict(t,[0,0,0],d,()=>false,env).error,/金屬／合金／電子缺/);
 const early=JSON.stringify(t);assert.match(previewDistrict(t,fund(),d,lot=>lot.x<0,env).error,/降落區/);assert.equal(JSON.stringify(t),early);
 t.heights=Array.from({length:33*33},(_,i)=>4*(i%33));const before=JSON.stringify(t);assert.match(previewDistrict(t,fund(),d,()=>false,env).error,/高差|坡度/);assert.equal(JSON.stringify(t),before);
 const bad=structuredClone(d);bad.rigs[1].kind='not-existing' as any;assert.match(previewDistrict(createTown(),fund(),bad,()=>false,env).error,/無效/);
});
test('no machinery factory or second unpaid vehicle magically appears when facilities are absent',()=>{
 const b=captureDistrict(origin());b.pins=[null,b.lots[0]];const r=previewDistrict(createTown(),fund(),b,()=>false,env);assert.equal(r.error,'');assert.match(r.notes.join(''),/第二輛工程車尚未通電/);assert.ok(!r.copy!.traffic?.pins?.[1]);assert.ok(r.copy!.refinery!.machines.every(m=>m.why==='等待施工'));
});