import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from '../tools/late-fixture.mjs';import {loadWorld} from '../src/sim/world.ts';import {DAY} from '../src/sim/bodies.ts';import {stationBoard,networkBoard} from '../src/sim/network-board.ts';import {networkBoardPage} from '../src/ui/network-board.ts';import {createTown} from '../src/sim/town.ts';
const setup=()=>loadWorld(JSON.parse(fixture().slot).world),light=()=>Array(7).fill(6);
test('mixed city directions are independent; board never spends, staffs, certifies, or advances live save',()=>{
 const w=setup(),b=w.bases[0],t=b.town!;const before=JSON.stringify(w);const out=stationBoard(w,b,[],20*DAY,light());assert.ok(out.town);assert.equal(out.town.population,2);assert.equal(out.town.food,t.food);assert.equal(out.town.horizon,7);assert.deepEqual(out.town.materials,b.plant!.kg);assert.ok(out.directions.some(x=>x.name==='農業外銷'));assert.ok(out.directions.some(x=>x.name==='特色旅遊'));assert.equal(JSON.stringify(w),before);
 const h=networkBoardPage(w,[],20*DAY,light);assert.match(h,/全站監控/);assert.match(h,/boardLocate:/);assert.match(h,/正常收成/);assert.equal(JSON.stringify(w),before);
});
test('seven-day flow forecast distinguishes on-hand from partially unloaded freight; crisis rows come first',()=>{
 const w=setup(),b=w.bases[2];b.town=createTown();b.town.cats=[{id:1,name:'一',role:1},{id:2,name:'二',role:1}];b.town.food=2;b.town.lots.push({id:1,k:13,r:0,x:5,z:0,left:0},{id:2,k:2,r:0,x:9,z:0,left:0});
 w.runs.push({id:'r',to:b.id,route:'R',name:'送糧',state:'wait',food:100,gotFood:40,fuel:90,gotFuel:30,body:b.body,t0:0,t1:22*DAY,cost:5,hand:false});const pre=JSON.stringify(w);
 const a=networkBoard(w,[],20*DAY,light);assert.equal(a[0].id,b.id);assert.equal(a[0].town?.firstFood,2);assert.equal(a[0].town?.days,1);assert.equal(a[0].town?.food,2);assert.equal(a[0].receipts[0].food,60);assert.equal(a[0].receipts[0].fuel,60);assert.ok(a[0].issues.some(i=>i.severe&&i.area==='supply'));assert.ok(a[0].issues.some(i=>!i.severe&&i.area==='route'));assert.equal(JSON.stringify(w),pre);
});
test('forecast includes arriving contract guests and reserves seats without counting them as residents early',()=>{
 const w=setup(),b=w.bases[0],t=b.town!;t.service={uid:'A',kind:'tour',n:2,roles:[8],phase:'way',due:21,start:0,days:0,streak:0,longest:0,fed:0,paid:0,held:32,max:120};const old=JSON.stringify(t);const v=stationBoard(w,b,[],20*DAY,light()).town!;assert.equal(v.population,2);assert.equal(v.held,2);assert.equal(v.visitors,0);assert.equal(JSON.stringify(t),old);assert.ok(v.tomorrow);
});
test('remote uncrewed site is not a food emergency and requires no daily action',()=>{
 const w=setup(),b=w.bases[0];delete b.town;b.e=0;b.dark=0;const q=stationBoard(w,b,[],20*DAY,[]);assert.equal(q.town,null);assert.equal(q.issues.length,0);assert.equal(q.orbit.crew,0);
});

test('one staffed mixed town really operates a rescue service and a local visitor group concurrently while farming; neither client nor receipt is duplicated',async()=>{
 const {Career}=await import('../src/sim/career.ts'),{order,step,population}=await import('../src/sim/town.ts'),{bookService,prepareService,settleService}=await import('../src/sim/services.ts');
 const w=setup(),b=w.bases[0],t=b.town!,c=new Career();c.funds=4000;t.projects=[3];const history=t.visits,startYield=t.yield;assert.equal(bookService(w,b,c,'rescue',1,20),'');assert.equal(order(t,4),'');
 let simultaneous=0,pay=0;for(let d=21;d<=33;d++){prepareService(t,d);step(t,b.plant!.kg);pay+=settleService(t,c,d,w);
  if(t.visitor&&t.service?.phase==='stay'){simultaneous++;assert.equal(population(t),4);assert.equal(t.cats.length,2);}
 }
 assert.ok(simultaneous>=3);assert.ok(t.yield>startYield);assert.equal(t.visits,history+1);assert.equal(t.serviceHistory!.length,1);assert.equal(pay,70);
});
