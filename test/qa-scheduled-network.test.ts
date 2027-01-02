import test from 'node:test';import assert from 'node:assert/strict';
import {fixture} from '../tools/late-fixture.mjs';
import {loadWorld} from '../src/sim/world.ts';
import {unpack} from '../src/sim/fleet.ts';
import {dispatch,receive} from '../src/sim/plant.ts';
import {step,schedule} from '../src/sim/town.ts';
import {DAY} from '../src/sim/bodies.ts';
import type {Base} from '../src/sim/outpost.ts';
test('十個供給充分的站點無須人工補單，五條缺額排程跑 30 天；讀檔不複製在途貨物',()=>{
 const f=fixture(),o=JSON.parse(f.slot),w=loadWorld(o.world),ships=JSON.parse(f.fleet),bases:Base[]=[];
 const prototype=w.bases[0];for(let i=0;i<10;i++){const b=structuredClone(prototype);b.id='qa'+i;b.name='qa station '+i;b.dir=[Math.cos(i*.1),0,Math.sin(i*.1)];
 b.plant!.kg=[500,500,i%2===0?1800:0];b.town!.sun=14;b.town!.water=100;b.town!.food=20;
 if(i%2===0)b.plant!.auto={to:'qa'+(i+1),body:b.body,min:1,keep:1,every:1,next:0,why:'',freight:{target:[0,0,800],reserve:[0,0,100],first:2,limit:800}};
 bases.push(b);}
 w.bases=bases;
 const vessels=bases.map(()=>unpack(ships[0])),startMetal=w.bases.reduce((s,b)=>s+b.plant!.kg[2],0);
 for(let d=1;d<=30;d++){
  for(const b of w.bases)receive(b,d*DAY);
  for(let i=0;i<10;i++){
   const b=w.bases[i],t=b.town!,kg=b.plant!.kg;
   if(d===1)assert.deepEqual(schedule(t,kg,30,()=>14).filter(e=>e.stop),[], 'adequate stock/power should not force a stop');
   step(t,kg);dispatch(b,w.bases,[vessels[i]],d*DAY);assert.equal(t.blackout,0);
  }
  const accounted=w.bases.reduce((s,b)=>s+b.plant!.kg[2]+(b.plant!.cargo?.kg[2]??0),0);assert.equal(accounted,startMetal);
  if(d===1||d===15){const saved=loadWorld(JSON.parse(JSON.stringify(w)));w.bases=saved.bases;}
 }
 for(const [i,b] of w.bases.entries())if(i%2===1){
  assert.equal(b.plant!.kg[2],800);assert.equal(b.plant!.cargo,undefined);
  assert.deepEqual(Object.values(b.plant!.receivedFrom!).map(v=>[v.n,v.kg]),[[1,800]]);}
});
import {cargoQuote,cap,total} from '../src/sim/plant.ts';
import {fuelIn,pour} from '../src/sim/outpost.ts';
test('3100 kg 來源、3000 kg 起運、1000 kg 每班、目的剩 600 kg：依拆單選項並嚴守 15t 返航量',()=>{
 function scenario(allow:boolean,margin:number){
  const f=fixture(),o=JSON.parse(f.slot),w=loadWorld(o.world),[a,b]=w.bases;
  a.plant!.kg=[3100,0,0];b.plant!.kg=[cap-600,0,0];
  a.plant!.auto={to:b.id,body:b.body,min:3000,keep:15000,every:1,next:0,why:'',partial:allow,freight:{target:[cap,0,0],reserve:[0,0,0],first:0,limit:1000}};
  const q=cargoQuote(a,b,DAY,a.plant!.auto.freight,w.bases)!;assert.deepEqual(q.kg,[600,0,0]);
  const serialized=JSON.parse(f.fleet)[0];const M=[unpack(serialized)];assert.ok(fuelIn(M[0])>0);
  const before=15000+q.fuel+margin;while(M.reduce((sum,v)=>sum+fuelIn(v),0)<before)M.push(unpack(serialized));
  let excess=M.reduce((sum,v)=>sum+fuelIn(v),0)-before;for(const v of M)excess-=pour(v,-excess);
  dispatch(a,w.bases,M,DAY);
  const after=M.reduce((sum,v)=>sum+fuelIn(v),0);
  if(!allow||margin<0){assert.equal(b.plant!.cargo,undefined);assert.equal(after,before);assert.deepEqual(a.plant!.kg,[3100,0,0]);return;}
  assert.deepEqual(b.plant!.cargo!.kg,[600,0,0]);assert.equal(after,15000+margin);assert.equal(a.plant!.kg[0],2500);
  // Destination filled during transit: store only what fits; redirect remaining 350 kg to a third station.
  const c=w.bases[2];b.plant!.kg[0]+=350;const due=b.plant!.cargo!.due;receive(b,due);
  assert.equal(total(b.plant!.kg),cap);assert.deepEqual(b.plant!.cargo!.kg,[350,0,0]);
  const at3=c.plant!.kg[0];assert.equal(divert(b,c,due),true);receive(c,c.plant!.cargo!.due);
  assert.equal(c.plant!.kg[0],at3+350);assert.equal(c.plant!.cargo,undefined);receive(c,due+30*DAY);assert.equal(c.plant!.kg[0],at3+350);
 }
 scenario(false,10);scenario(true,-1);scenario(true,0);scenario(true,11);
});
import {divert} from '../src/sim/plant.ts';
