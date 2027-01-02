import test from 'node:test';import assert from 'node:assert/strict';
import {newWorld,loadWorld} from '../src/sim/world.ts';import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {NEAR,DAY} from '../src/sim/bodies.ts';import {found,fuelIn} from '../src/sim/outpost.ts';
import {newPlant,cargoQuote,goodsQuote,receive,total} from '../src/sim/plant.ts';import {setFuelPolicy,exportableFuel} from '../src/sim/equipment-plan.ts';import {createTown} from '../src/sim/town.ts';
import {bookFreight,cancelPortFreight,divertPortFreight,portBusy,portCarrierBusy,ownedFreight,advancePortOps,retainPortCargo,redirectPort,charterFee} from '../src/sim/port-ops.ts';
function scenario(){
 const w=newWorld(),mk=(i:number)=>{const v=new Vessel(make('貨機'+i,[],['probe',['tank4',{p:'fieldPod',n:2,a:Math.PI/2}],'spike']));v.body=NEAR;v.phase='landed';v.r.set(1,0,0).applyAxisAngle(v.up(),i*.01).multiplyScalar(NEAR.radius);v.feats.add('lau:'+i);v.board([]);const b=found(w.bases,v,0);b.plant=newPlant();b.town=createTown();return {v,b}};
 const {v,b:a}=mk(1),{b}=mk(2),{b:c}=mk(3);a.plant!.kg=[3100,0,0];const wallet={funds:1000,returnReserve:100,lifeReserve:100,lau:{'1':{loan:false}}};return {w,a,b,c,v,wallet};
}
test('付費委外需要真實油、運費與空泊位；保留返航與生活經費，班次不能重扣',()=>{
 const {w,a,b,c,v,wallet}=scenario(),q=cargoQuote(a,b,0)!;assert.ok(q);assert.ok(q.fuel>0);setFuelPolicy(v,100,100);
 const fuel=fuelIn(v);wallet.funds=200;assert.ok(bookFreight(w,a,b,[v],0,q,wallet,'contract'));assert.equal(fuelIn(v),fuel);assert.equal(total(a.plant!.kg),3100);
 wallet.funds=1000;b.town!.outbound=2;assert.ok(portBusy(b,0));assert.ok(bookFreight(w,a,b,[v],0,q,wallet,'contract'));delete b.town!.outbound;
 assert.equal(bookFreight(w,a,b,[v],0,q,wallet,'contract'),'');assert.equal(wallet.funds,1000-charterFee(q));assert.equal(fuelIn(v),fuel-q.fuel);
 assert.ok(portBusy(a,0));assert.ok(bookFreight(w,a,c,[v],0,cargoQuote(a,c,0),wallet,'contract'));assert.equal(wallet.funds,1000-charterFee(q));
 assert.equal(total(a.plant!.kg),2100);receive(b,q.due);advancePortOps(w,[v],q.due,wallet);assert.equal(total(b.plant!.kg),1000);assert.equal(w.portRuns![0].state,'done');
});
test('真購已到站的自有貨船承運往返，實體同船保留至返航，載量與油底線守住',()=>{
 const {w,a,b,c,v,wallet}=scenario(),q=cargoQuote(a,b,100)!;assert.ok(q);assert.ok(ownedFreight(a,b,[v],q,wallet).includes(v));const start=fuelIn(v);
 assert.equal(bookFreight(w,a,b,[v],100,q,wallet,0),'');assert.ok(portCarrierBusy(v));assert.equal(exportableFuel(v),0);assert.equal(fuelIn(v),start-2*q.fuel);assert.equal(wallet.funds,1000);
 assert.equal(ownedFreight(a,c,[v],cargoQuote(a,c,q.due)!,wallet).length,0);receive(b,q.due);advancePortOps(w,[v],q.due,wallet);assert.ok(portCarrierBusy(v));const r=w.portRuns![0];
 advancePortOps(w,[v],r.returnAt,wallet);assert.equal(portCarrierBusy(v),false);assert.ok(exportableFuel(v)>0);assert.equal(r.state,'done');assert.equal(total(b.plant!.kg),1000);
});
test('撤站前保存唯一在途貨權；同檔讀回，自動備站 or 經費不足時保留至付費原站',()=>{
 const {w,a,b,c,v,wallet}=scenario(),q=cargoQuote(a,b,0)!;assert.equal(bookFreight(w,a,b,[v],0,q,wallet,'contract',c),'');assert.equal(retainPortCargo(w,b),true);assert.equal(retainPortCargo(w,b),false);
 w.bases=w.bases.filter(s=>s!==b);const saved=loadWorld(JSON.parse(JSON.stringify(w))),r=saved.portRuns![0],alt=saved.bases.find(s=>s.id===c.id)!,home=saved.bases.find(s=>s.id===a.id)!;
 assert.equal(total(r.cargo!.kg),1000);assert.equal(total(alt.plant!.kg),0);wallet.funds=200;
 advancePortOps(saved,[v],q.due,wallet);assert.equal(r.state,'held');assert.equal(total(r.cargo!.kg),1000);
 wallet.funds=500;advancePortOps(saved,[v],q.due,wallet);assert.equal(r.state,'shipping');assert.equal(r.cargo,undefined);assert.equal(total(alt.plant!.cargo!.kg),1000);
 const due=alt.plant!.cargo!.due;assert.ok(due>=q.due+DAY);assert.equal(retainPortCargo(saved,alt),true);saved.bases=saved.bases.filter(x=>x!==alt);
 const money=wallet.funds;assert.equal(redirectPort(saved,r.id,home,due,wallet),'');assert.ok(wallet.funds<money);receive(home,home.plant!.cargo!.due);advancePortOps(saved,[v],due+DAY,wallet);assert.equal(total(home.plant!.kg),3100);
});


test('窗口尚未開始：取消原單，原站真船油和材料、委外款各只退一次',()=>{
 for(const choice of ['contract',0] as const){const {w,a,b,v,wallet}=scenario(),q=cargoQuote(a,b,0)!;q.depart=DAY;q.due+=DAY;
 const fuel=fuelIn(v);assert.equal(bookFreight(w,a,b,[v],0,q,wallet,choice),'');assert.equal(cancelPortFreight(w,b,[v],1,wallet),'');assert.equal(total(a.plant!.kg),3100);assert.equal(fuelIn(v),fuel);assert.equal(wallet.funds,1000);assert.equal(portCarrierBusy(v),false);
 assert.ok(cancelPortFreight(w,b,[v],2,wallet));assert.equal(wallet.funds,1000);assert.equal(w.portRuns![0].state,'done');}
});


test('手動改送共用新班次帳：無餘款不丟原貨，合法改送延後返航且無重複貨權',()=>{
 const {w,a,b,c,v,wallet}=scenario(),q=cargoQuote(a,b,0)!;assert.equal(bookFreight(w,a,b,[v],0,q,wallet,0),'');
 const r=w.portRuns![0],old=JSON.stringify(b.plant!.cargo),ret=r.returnAt;wallet.funds=200;
 assert.ok(divertPortFreight(w,b,c,0,wallet));assert.equal(JSON.stringify(b.plant!.cargo),old);assert.equal(r.state,'shipping');assert.equal(r.cargo,undefined);
 wallet.funds=500;assert.equal(divertPortFreight(w,b,c,0,wallet),'');assert.equal(b.plant!.cargo,undefined);assert.equal(total(c.plant!.cargo!.kg),1000);assert.ok(r.extraFees>0);assert.ok(r.returnAt>ret);assert.ok(portCarrierBusy(v));
});


test('特殊貨單備站有城鎮但專用油／冰／糧庫滿時拒收，不扣改送費或複製',()=>{
 const {w,a,b,c,v,wallet}=scenario();a.town!.water=600;b.town!.water=0;c.town!.water=790;
 const q=goodsQuote(a,b,0,'ice',100,w.bases)!;assert.ok(q);assert.equal(bookFreight(w,a,b,[v],0,q,wallet,'contract',c),'');assert.equal(a.town!.water,500);
 assert.ok(retainPortCargo(w,b));const r=w.portRuns![0],fee=wallet.funds;
 assert.ok(redirectPort(w,r.id,c,q.due,wallet));assert.equal(wallet.funds,fee);assert.equal(c.plant!.cargo,undefined);assert.equal(r.cargo!.goods!.n,100);assert.equal(c.town!.water,790);
 c.town!.water=700;assert.equal(redirectPort(w,r.id,c,q.due,wallet),'');const at=c.plant!.cargo!.due;
 assert.equal(r.cargo,undefined);receive(c,at);assert.equal(c.town!.water,800);assert.equal(c.plant!.cargo,undefined);
});

