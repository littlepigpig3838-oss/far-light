import test from 'node:test';import assert from 'node:assert/strict';
import {createTown,door,catalog,place,step} from '../src/sim/town.ts';
import {machines,kindList,makeRefinery,advanceRefinery,refineryMass,refinerySeam,buildRefinery,canBuildRefinery,refineryCollision,repairRefinery,discardWaste,retrofit,startKit,cancelKit,setMachine,intermediateMass,type Refinery} from '../src/sim/refinery.ts';
import {refineryPanel,refineryAction} from '../src/ui/refinery.ts';
import type {Base} from '../src/sim/outpost.ts';
type K=keyof typeof machines;type Stock=[number,number,number];type T=ReturnType<typeof createTown>&{refinery:Refinery};
const approx=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-6,a+' vs '+b);
const fresh=()=>{const t=createTown() as T;t.refinery=makeRefinery();return t};
function install(t:T,kind:K,x=8,z=8){const id=t.refinery.serial++;return t.refinery.machines[t.refinery.machines.push({id,kind,x,z,left:0,wear:0,produced:0,why:'',last:0})-1]}
const mass=(t:T,kg:Stock)=>kg.reduce((a,b)=>a+b,0)+refineryMass(t);
test('實體安裝材料、小中型價格、地基衝突及施工期',()=>{
 const t=fresh(),kg:Stock=[600,600,600];const p={x:8,z:8};
 assert.equal(canBuildRefinery(t,kg,'store',p),'');assert.equal(buildRefinery(t,kg,'store',p),'');assert.deepEqual(kg,[500,580,590]);assert.ok(refineryCollision(t,p));
 assert.match(canBuildRefinery(t,kg,'sort',p),/重疊/);assert.match(canBuildRefinery(t,kg,'drill',{x:200,z:0}),/整地/);
 const s=t.refinery.machines[0];assert.equal(s.left,1);advanceRefinery(t,kg,0,0,false);assert.equal(s.left,1);advanceRefinery(t,kg,0);assert.equal(s.left,0);
});
test('同井由種子及座標固定成分，共用 300 kg 日產；極低能量停止餘量',()=>{
 const t=fresh(),kg:Stock=[0,0,0];install(t,'store');const a=install(t,'drill',8,8),b=install(t,'drill',9,9);
 assert.deepEqual(refinerySeam(t,a),refinerySeam(structuredClone(t),b));
 assert.equal(advanceRefinery(t,kg,0),0);assert.equal(mass(t,kg),0);
 approx(advanceRefinery(t,kg,1),1);approx(mass(t,kg),150);assert.equal(b.last,0);
 approx(advanceRefinery(t,kg,10),2);approx(mass(t,kg),450);assert.equal(b.last,0);
 assert.match(b.why,/重疊/);assert.ok(refinerySeam(t,a).remaining<refinerySeam(t,a).reserve);
});
test('五段全線物質守恆，分選含四礦與尾料，電力不重算、快轉回讀一致',()=>{
 const t=fresh(),kg:Stock=[1000,100,100];kindList.filter(k=>k!=='kit').forEach(k=>install(t,k));
 const copy=structuredClone(t),a=[...kg] as Stock;const original=mass(t,kg);
 for(let i=0;i<5;i++){const p=advanceRefinery(t,kg,50);assert.ok(p<=50);advanceRefinery(copy,a,50);}
 assert.deepEqual(t,copy);assert.deepEqual(kg,a);assert.ok(kg[1]>100&&kg[2]>100);
 assert.ok(t.refinery.ore[3]>0);assert.ok(t.refinery.tailings>0);assert.ok(t.refinery.machines.find(m=>m.kind==='electronics')!.produced>0);
 approx(mass(t,kg),original+(t.refinery.machines.find(m=>m.kind==='drill')?.produced??0));assert.ok(intermediateMass(t.refinery)<=2000+1e-7);
});
test('個別配方比例與真空提速等比耗料耗電，尾料質量包含在倉',()=>{
 const t=fresh(),kg:Stock=[2000,500,500];install(t,'store');install(t,'smelt');t.refinery.ore[0]=600;
 const m0=mass(t,kg);approx(advanceRefinery(t,kg,2),2);approx(kg[0],2150);approx(t.refinery.tailings,50);approx(mass(t,kg),m0);
 assert.equal(retrofit(t,kg),'');const m1=mass(t,kg);approx(advanceRefinery(t,kg,2.7),2.7);approx(t.refinery.tailings,117.5);approx(t.refinery.ore[0],130);approx(mass(t,kg),m1);
});
test('倉位滿、原料不足、夜班、停機維修與自動尾料不偷跑',()=>{
 const t=fresh(),kg:Stock=[60000,0,0];install(t,'store');const drill=install(t,'drill');advanceRefinery(t,kg,6);assert.equal(drill.produced,0);
 kg[0]=30;drill.daylight=true;t.sun=0;advanceRefinery(t,kg,6);assert.equal(drill.produced,0);
 assert.equal(setMachine(t,drill.id,'day'),'');drill.wear=95;advanceRefinery(t,kg,6);assert.equal(drill.produced,0);
 kg[1]=kg[2]=30;assert.equal(repairRefinery(t,kg,drill.id),'');advanceRefinery(t,kg,6);assert.equal(drill.produced,300);
 const sorter=install(t,'sort');t.refinery.tailings=2000;advanceRefinery(t,kg,10);assert.equal(sorter.produced,0);assert.equal(discardWaste(t),2000);
 advanceRefinery(t,kg,10);assert.ok(sorter.produced>0);assert.ok(t.refinery.discarded>=2000);
});
test('預製工單先扣實材，未完成不能建，低電暫停、完成後可實際部署且不二次扣料',()=>{
 const t=fresh(),kg:Stock=[1000,800,500];install(t,'kit');assert.equal(startKit(t,kg,2),'');assert.deepEqual(kg,[600,700,450]);assert.equal(cancelKit(t,kg),'');assert.deepEqual(kg,[1000,800,500]);
 assert.equal(startKit(t,kg,2),'');assert.equal(advanceRefinery(t,kg,0),0);assert.equal(t.prefabs?.[2]??0,0);
 advanceRefinery(t,kg,1);assert.match(cancelKit(t,kg),/已施工/);advanceRefinery(t,kg,2);advanceRefinery(t,kg,2);assert.equal(t.prefabs?.[2],1);
 const before=[...kg];assert.equal(place(t,kg,{x:-8,z:-8,k:2,r:0,id:999,left:0}),'');assert.deepEqual(kg,before);assert.ok(t.lots.at(-1)?.prefab);
});
test('UI 操作可直接扣料建廠並預覽成本與實際原料，舊聚落無設備不改遊戲',()=>{
 const t=fresh(),kg:Stock=[1000,1000,1000],b={id:'b1',body:'near',dir:[1,0,0],town:t,plant:{kg}} as unknown as Base;
 assert.match(refineryPanel(t,kg,b),/實耗/);assert.equal(refineryAction(b,'refBuild','store',42,{x:10,z:9}),'');assert.match(refineryPanel(t,kg,b),/分倉/);
 const old=createTown();assert.equal(advanceRefinery(old,[0,0,0],9),0);assert.equal((old as any).refinery,undefined);
});
test('兩座同區外站共享同一世界深礦與每天 300 kg 限額，讀檔不重抽',()=>{
 const a=fresh(),b=fresh();for(const t of [a,b]){t.refinery.env={body:'near',dir:[1,0,0],seed:999};install(t,'store');install(t,'drill');}
 const ledger={},ka:Stock=[0,0,0],kb:Stock=[0,0,0];const p=a.refinery.machines[1],q=b.refinery.machines[1];
 assert.equal(refinerySeam(a,p).key,refinerySeam(b,q).key);
 advanceRefinery(a,ka,1,0,true,{ledger,day:1,stationId:'a'});advanceRefinery(b,kb,2,0,true,{ledger,day:1,stationId:'b'});
 approx(mass(a,ka),150);approx(mass(b,kb),150);
 const l=structuredClone(ledger);advanceRefinery(b,kb,2,0,true,{ledger:l,day:1,stationId:'b'});approx(mass(b,kb),150);
 advanceRefinery(b,kb,2,0,true,{ledger:l,day:2,stationId:'b'});approx(mass(b,kb),450);const s=refinerySeam(a,p,l);approx(s.reserve-s.remaining,600);
});
test('真實皮帶從接駁站到機台一側，切除中段後保持原礦；修復電纜與皮帶才復工',()=>{
 const t=fresh(),kg:Stock=[0,0,0];install(t,'store',-8,-8);const m=install(t,'drill',8,8);const start=door(t.lots[0]);const p={...start},line=[{...p}];while(p.x!==6){p.x+=Math.sign(6-p.x);line.push({...p})}while(p.z!==8){p.z+=Math.sign(8-p.z);line.push({...p})}
 t.cables=structuredClone(line);t.belts=structuredClone(line);
 advanceRefinery(t,kg,2);approx(m.produced,300);t.belts.splice(2,1);advanceRefinery(t,kg,2);approx(m.produced,300);assert.match(m.why,/輸送帶/);
 t.belts=structuredClone(line);t.cables.splice(2,1);advanceRefinery(t,kg,2);approx(m.produced,300);assert.match(m.why,/電纜/);
 t.cables=structuredClone(line);advanceRefinery(t,kg,2);approx(m.produced,600);
});
test('Town.step 真入口只使用剩餘電，倉滿停機並保有輸入物質',()=>{
 const t=fresh(),kg:Stock=[0,0,0];install(t,'store',-8,-8);const m=install(t,'drill',8,8);t.sun=0;step(t,kg);approx(m.produced,0);
 t.sun=10;t.lots.push({k:1,left:0,id:100,r:0,x:5,z:-8,charge:0});step(t,kg);
 assert.ok(m.produced>0&&m.produced<=300);assert.ok(t.refinery.lastPower<=2);kg[0]=60000;const p=m.produced;step(t,kg);approx(m.produced,p);
});
import {refineryGoodsRoom,refineryGoodsStock,moveRefineryGoods} from '../src/sim/refinery.ts';import {refineryVisuals} from '../src/render/refinery.ts';
test('進口五礦依實有專用庫容量收發；不可從舊空倉憑空提貨且計入材料總重',()=>{
 const t=fresh(),kg:Stock=[58000,0,0],b={town:t,plant:{kg}};assert.equal(refineryGoodsRoom(b,'rare'),0);assert.equal(moveRefineryGoods(b,'rare',300),0);
 install(t,'store');assert.equal(refineryGoodsRoom(b,'rare'),2000);assert.equal(moveRefineryGoods(b,'rare',1300),1300);assert.equal(refineryGoodsStock(b,'rare'),1300);
 assert.equal(moveRefineryGoods(b,'silicon',800),700);assert.equal(moveRefineryGoods(b,'iron',1),0);assert.equal(moveRefineryGoods(b,'rare',-1400),-1300);assert.equal(refineryGoodsStock(b,'rare'),0);approx(refineryMass(t),700);
});
test('3D 工業機台四個共用實例池；移動鏡頭或重讀不增加 mesh，位置實體存在',()=>{
 const t=fresh(),v=refineryVisuals();for(let i=0;i<96;i++)install(t,'drill',i,8);v.sync(t);assert.equal(v.count,96);assert.equal(v.drawCalls,4);v.sync(t,{x:5,z:8},20);assert.equal(v.count,26);assert.equal(v.drawCalls,4);v.sync(structuredClone(t));assert.equal(v.count,96);v.dispose();assert.equal(v.group.children.length,0);
});
import {goodsQuote,newPlant,transfer,receive,cancelFreight,divert} from '../src/sim/plant.ts';import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {fuelIn} from '../src/sim/outpost.ts';import {DAY} from '../src/sim/bodies.ts';
test('實際付費航空運輸兩站礦與矽材，起站扣貨扣航耗、到站前為零、滿倉保留與改送不重發',()=>{
 const mk=(id:string)=>{const town=fresh();install(town,'store');return {id,name:id,body:'near',air:false,dir:[1,0,0],town,plant:newPlant()} as unknown as Base};
 const a=mk('a'),b=mk('b'),c=mk('c'),ship=new Vessel(make('礦務貨運',[],['probe','tank4']));
 assert.equal(moveRefineryGoods(a,'rare',500),500);assert.equal(moveRefineryGoods(a,'silicon',200),200);
 const q=goodsQuote(a,b,0,'rare',300)!;assert.ok(q?.fuel>0);const prop=fuelIn(ship);
 assert.equal(transfer(a,b,[ship],0,q),'');assert.equal(refineryGoodsStock(a,'rare'),200);assert.equal(refineryGoodsStock(b,'rare'),0);approx(prop-fuelIn(ship),q.fuel);
 receive(b,q.due-1);assert.equal(refineryGoodsStock(b,'rare'),0);moveRefineryGoods(b,'iron',1950);
 receive(b,q.due);assert.equal(refineryGoodsStock(b,'rare'),50);assert.equal(b.plant!.cargo!.goods!.n,250);
 const delayed=q.due+DAY;assert.equal(divert(b,c,delayed),true);receive(c,c.plant!.cargo!.due);assert.equal(refineryGoodsStock(c,'rare'),250);receive(c,delayed+DAY*2);assert.equal(refineryGoodsStock(c,'rare'),250);
 const q2=goodsQuote(a,c,delayed+DAY*3,'silicon',100)!;assert.ok(q2);q2.depart+=DAY;q2.due+=DAY;assert.equal(transfer(a,c,[ship],delayed+DAY*3,q2),'');assert.equal(refineryGoodsStock(a,'silicon'),100);assert.equal(cancelFreight(c,[a,b,c],[ship],delayed+DAY*3),'');assert.equal(refineryGoodsStock(a,'silicon'),200);
});
