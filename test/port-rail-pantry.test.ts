import test from 'node:test';import assert from 'node:assert/strict';
import {createTown,capacity,catalog,equip,autoLines,step} from '../src/sim/town.ts';
import {planPantry,runPantry} from '../src/sim/pantry-network.ts';
import {corridor,railStatus} from '../src/sim/port-rail.ts';
import {cargoQuote,transfer,newPlant,installed} from '../src/sim/plant.ts';
import type {Base} from '../src/sim/outpost.ts';
import {fixture} from '../tools/late-fixture.mjs';
import {unpack} from '../src/sim/fleet.ts';
const lot=(k:number,id:number,x:number,z:number)=>({k,id,x,z,r:0,left:0,charge:0,fuel:0});
function base(id:string){return {id,name:id,body:'near',air:false,town:createTown(),plant:newPlant()} as Base;}
test('三種真實工料級距；泊位、儲能及淨空決定軌道上行是否節省燃料',()=>{
 assert.deepEqual(catalog[20].slice(1,5),[100,20,10,1]);assert.deepEqual(catalog[21].slice(1,5),[1200,400,200,7]);
 const a=base('地面'),b=base('軌道'),t=a.town!;b.air=true;b.plant!.fac=[4];a.plant!.kg=[900,0,0];
 t.sun=6;const solar=lot(20,1,-4,0),bank=lot(12,2,-8,0),r=lot(22,3,8,0),port=lot(21,4,-4,8);bank.charge=20;t.lots.push(solar,bank,r,port);
 assert.equal(capacity(t).current,1);assert.equal(installed(a,4),true);assert.equal(railStatus(a,b),'');const normal=b.plant!.fac;delete b.plant!.fac;const off=cargoQuote(a,b,0)!;assert.equal(off.legs[0].kind,'上行貨船');b.plant!.fac=normal;
 const q=cargoQuote(a,b,0)!;assert.ok(q.fuel<off.fuel);assert.equal(q.legs[0].kind,'電磁上行');const blocker=lot(6,5,8,6);t.lots.push(blocker);assert.equal(corridor(t,r),false);
 const v=unpack(JSON.parse(fixture().fleet)[0]);assert.match(transfer(a,b,[v],0,q),/脈衝/);assert.equal(bank.charge,20);t.lots.pop();assert.equal(transfer(a,b,[v],0,q),'');assert.equal(bank.charge,12);assert.equal(b.plant!.cargo!.kg[0],900);
 bank.charge=2;assert.match(railStatus(a,b),/儲能|未供電/);
});
test('糧運主站撤站，自動由備站實扣 20 份與 90 kg 油；抵達前零入庫、讀檔只領一次',()=>{
 const [a,b,c]=['主','備','村'].map(base),all=[a,b,c],t=b.town!,v=c.town!;const tank=lot(16,2,4,0);tank.fuel=500;t.lots.push(tank);equip(t,[100,100,100],autoLines(t,'fuelLines'),'fuelLines');t.food=30;v.cats.push({id:1,role:0,name:'桃'});v.food=3;
 assert.equal(planPantry(c,all,['主','備'],5,410),'');const cash={funds:12};assert.equal(runPantry(c,[b,c],0,cash),true);assert.equal(tank.fuel,410);assert.equal(t.food,10);assert.equal(v.food,3);assert.match(v.pantry!.why,/備援/);assert.equal(cash.funds,6);assert.equal(runPantry(c,[b,c],0,cash),false);
 c.town=JSON.parse(JSON.stringify(v));step(c.town!,[0,0,0]);assert.equal(c.town!.food,22);step(c.town!,[0,0,0]);assert.equal(c.town!.food,21);assert.equal(c.town!.pantry!.sent,1);
 c.town!.food=2;step(t,[0,0,0]);t.food=30;assert.equal(runPantry(c,[b,c],86400,cash),false);assert.equal(cash.funds,6);assert.equal(t.food,30);
});
