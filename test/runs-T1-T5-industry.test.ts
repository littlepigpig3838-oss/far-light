import {test} from 'node:test';import assert from 'node:assert/strict';
import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {NEAR} from '../src/sim/bodies.ts';
import {createTown,place,step,autoLines,equip,door,type Point} from '../src/sim/town.ts';
import {newPlant} from '../src/sim/plant.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';import {found,link} from '../src/sim/outpost.ts';
import {loadPack,unloadPacks} from '../src/sim/payload.ts';import {buildRefinery,refineryMass} from '../src/sim/refinery.ts';

test('08-H 3 同站同檔：進口電子 vs 本地鑽採到裝配；切電、拆輸送帶、滿倉和復工的實帳',()=>{
 const station=new Vessel(make('工業倉',[],['probe']));station.body=NEAR;station.phase='landed';
 const world=newWorld(),b=found(world.bases,station,0);b.town=createTown();b.plant=newPlant();b.town.study=1;b.town.sun=14;
 b.plant.kg=[21000,15000,9000];const kg=b.plant.kg,t=b.town;
 // Construct two power plants with actual payment, then let the physical construction steps finish.
 for(const x of [-5,5])assert.equal(place(t,kg,{k:1,x,z:-5,id:-1,left:0,r:0}),'');
 for(let i=0;i<10;i++)step(t,kg);assert.ok(t.lots.filter(l=>l.k===1&&!l.left).length===2);
 const snapshot=JSON.stringify(world),imported=loadWorld(JSON.parse(snapshot)).bases[0],local=loadWorld(JSON.parse(snapshot)).bases[0];
 // Import branch: paid crate departs the origin and is accepted only at actual safe landing/connection,
 // identical station checkpoint to the domestic branch, not free resource edits.
 const v=new Vessel(make('進口電子航班',[],['probe','fieldPod'])),wallet={funds:1000};assert.equal(loadPack(v,'raw',wallet),'');assert.equal(wallet.funds,958);
 assert.ok(unloadPacks(v,imported));v.body=NEAR;v.phase='landed';v.r.copy(station.r);v.t=station.t;link(imported,[],v);
 const importBefore=imported.plant!.kg[2];assert.equal(unloadPacks(v,imported),'');assert.equal(imported.plant!.kg[2]-importBefore,50);assert.ok(unloadPacks(v,imported));
 // Domestic branch: independently construct a complete line off the same stock rather than declaring finished machines.
 const lt=local.town!,lk=local.plant!.kg,parts=['store','drill','sort','smelt','alloy','silicon','electronics'];const points=parts.map((_,i)=>({x:-12+i*4,z:9}));
 for(let i=0;i<parts.length;i++)assert.equal(buildRefinery(lt,lk,parts[i],points[i],{body:b.body,dir:b.dir,seed:world.seed}),'');
 lt.belts=[];lt.cables=[];for(let i=0;i<25;i++)step(lt,lk);assert.ok(lt.refinery!.machines.every(m=>m.left===0));
 const start=door(lt.lots[0]),line:Point[]=[];for(let z=start.z;z<=7;z++)line.push({x:0,z});for(let x=-12;x<=12;x++)line.push({x,z:7});
 const wire=[...autoLines(lt,'cables'),...line];assert.equal(equip(lt,lk,wire,'cables'),'');assert.equal(equip(lt,lk,line,'belts'),'');
 const stock=()=>lk.reduce((a,b)=>a+b,0)+refineryMass(lt),get=(kind:string)=>lt.refinery!.machines.find(m=>m.kind===kind)!;
 const st=stock(),e0=lk[2];for(let i=0;i<3;i++)step(lt,lk);
 assert.ok(get('electronics').produced>0);assert.ok(lk[2]>e0);assert.ok(Math.abs(stock()-st-get('drill').produced)<1e-6);
 for(const k of ['belts','cables'] as const){const arr=lt[k]!,old=JSON.stringify(lk),dug=get('drill').produced,ore=JSON.stringify(lt.refinery!.ore),mass=stock();lt[k]=[];
  step(lt,lk);assert.equal(get('drill').produced,dug);assert.equal(JSON.stringify(lk),old);assert.equal(JSON.stringify(lt.refinery!.ore),ore);assert.equal(stock(),mass);
  assert.match(get('electronics').why,k==='belts'?/輸送帶/:/電纜/);lt[k]=arr;step(lt,lk);assert.ok(get('drill').produced>dug);
 }
 const full=60000-stock(),before=get('drill').produced;assert.ok(full>0);step(lt,lk,full);assert.ok(Math.abs(get('drill').produced-before)<1e-6,'incoming reserved space counts toward capacity');
 step(lt,lk);assert.ok(get('drill').produced>before);assert.ok(lt.refinery!.tailings>0);assert.ok(!imported.town!.refinery);
});
