import {test} from 'node:test';import assert from 'node:assert/strict'
import {createTown,step,place,removeLot,capacity,door,autoLines,type Lot} from '../src/sim/town.ts'
import {actualCrates,dockReceipts,impact,buildPhase,commission,constructionInfo,recordBuild,salvage} from '../src/sim/construction.ts'
const lot=(k:number,x:number,z:number):Lot=>({k,x,z,r:0,id:-1,left:0})
test('all mechanical phases observed, test gate persists through save, first generator unlocks hut',()=>{
 const t=createTown(),kg=[10000,5000,2000];assert.equal(place(t,kg,lot(2,12,12)),'');const h=t.lots.at(-1)!;
 for(let i=0;i<4;i++)step(t,kg);assert.equal(h.sent,550);assert.equal(h.left,0);assert.equal(h.build?.pending,true);assert.equal(buildPhase(h),4);assert.equal(capacity(t).at(2).length,0);assert.match(constructionInfo(h).reason,/電/)
 const s=structuredClone(t);assert.equal(place(s,kg,lot(1,-4,0)),'');for(let i=0;i<3;i++)step(s,kg);
 assert.equal(capacity(s).at(2).length,1);assert.equal(s.lots[1].build?.pending,false);assert.deepEqual(s.lots[1].build?.marks.map(m=>m.stage),[0,1,2,3,4,5]);
 const before=JSON.stringify(s.lots[1].build);commission(s);assert.equal(JSON.stringify(s.lots[1].build),before)
})
test('a disconnected power port blocks certification only for its own consumer, reconnect resumes',()=>{
 const t=createTown(),kg=[10000,5000,2000];t.cables=[];place(t,kg,lot(1,-4,0));place(t,kg,lot(3,4,0));
 for(const l of t.lots.slice(1)){l.left=0;l.sent=999;recordBuild(t,l)}commission(t);assert.equal(t.lots[1].build?.pending,false);assert.equal(t.lots[2].build?.pending,true);assert.match(constructionInfo(t.lots[2]).reason,/電纜/)
 t.cables=autoLines(t,'cables');assert.ok(t.cables.some(p=>p.x===door(t.lots[2]).x));commission(t);assert.equal(t.lots[2].build?.pending,false)
})
test('prework reservations refund in full; partly delivered job loses only the site-bound share; no second refund',()=>{
 const t=createTown(),kg=[10000,5000,2000],before=kg.slice();place(t,kg,lot(2,12,12));const job=t.lots[1];
 assert.deepEqual(salvage(job),[400,100,50]);step(t,kg);assert.equal(job.sent,250);const refund=salvage(job);assert.ok(refund[0]>260&&refund[0]<400);
 const old=kg.slice();assert.equal(removeLot(t,kg,job),'');assert.deepEqual(kg,old.map((x,i)=>x+refund[i]));assert.notEqual(removeLot(t,kg,job),'');assert.ok(kg.every((n,i)=>n<=before[i]))
})

test('delivery visuals have no waybill before dispatch; a blocked truck or an old receipt cannot animate unload',()=>{
 const t=createTown(),kg=[10000,5000,2000];place(t,kg,lot(2,12,12));const h=t.lots[1];assert.deepEqual(actualCrates(t,'rover'),[]);step(t,kg);assert.equal(actualCrates(t,'rover').length,1);assert.equal(dockReceipts(t,h.id),1);assert.equal(dockReceipts(t,0),0);assert.equal(actualCrates(t,'helper').length,0)
 t.manifest=[];t.traffic={roads:[],serial:2,delivered:8,lastDrop:{day:t.age,to:0,n:8,run:1}};assert.equal(dockReceipts(t,0),1);t.age++;assert.equal(dockReceipts(t,0),0)
})
test('demolition preview lists specific downstream modules and consignment, without changing the save',()=>{
 const t=createTown();t.lots.push({...lot(1,-4,0),id:1},{...lot(2,4,0),id:2});t.traffic={roads:[],serial:3,delivered:0,run:{id:2,from:0,to:1,n:8,path:[],at:0,loaded:8,state:'held',note:''}};const json=JSON.stringify(t);assert.match(impact(t,t.lots[1]),/#2/);assert.match(impact(t,t.lots[1]),/8 份/);assert.equal(JSON.stringify(t),json)
})


test('a blocked supply flight never becomes a port receipt; capacity frees, cargo credits exactly once on arrival',()=>{
 const t=createTown(),kg=[59600,300,100];t.flight={kind:0,left:1};step(t,kg);assert.equal(t.portVisit,undefined);assert.equal(dockReceipts(t,0),0);assert.equal(t.flight?.left,1);assert.deepEqual(kg,[59600,300,100]);
 kg[0]-=3000;step(t,kg);assert.deepEqual(t.portVisit,{day:t.age,kind:0,cargoKg:2100});assert.equal(dockReceipts(t,0),9);assert.deepEqual(kg,[58000,750,350]);step(t,kg);assert.equal(dockReceipts(t,0),0);assert.deepEqual(kg,[58000,750,350]);
})

test('heavy cargo apron receives the unique dock assignment; hub does not replay same cargo',()=>{
 const t=createTown(),kg=[12000,6000,3000];t.lots.push({...lot(13,8,0),id:1},{...lot(21,-8,0),id:2});t.flight={kind:0,left:1};step(t,kg);
 assert.equal(t.portVisit?.dock,2);assert.equal(dockReceipts(t,0),0);assert.equal(dockReceipts(t,2),9)
})

test('legacy completed sites keep original capacity with no invented construction history',()=>{
 const t=createTown();t.lots.push({...lot(1,-4,0),id:1},{...lot(2,4,0),id:2});assert.equal(capacity(t).beds,2);step(t,[0,0,0]);assert.equal(t.lots[2].build,undefined);assert.equal(buildPhase(t.lots[2]),5)
})
