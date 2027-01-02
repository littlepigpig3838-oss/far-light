import {applyLegacy} from '../src/sim/industry.ts';
import {confirmYard} from '../src/sim/plant.ts';
import test from 'node:test';
import assert from 'node:assert/strict';
import { Career, TECHS } from '../src/sim/career.ts';
import { SAMPLES } from '../src/sim/design.ts';
import { Vessel } from '../src/sim/vessel.ts';
import { DAY } from '../src/sim/bodies.ts';
import { ROOM, worth } from '../src/sim/depot.ts';
import { deliver, submit, recycle, withdraw, quote } from '../src/sim/industry.ts';
import { auto, haul, prove, type Route, type Run } from '../src/sim/route.ts';
import { found,run } from '../src/sim/outpost.ts';
import { make } from '../src/sim/design.ts';
import { NEAR } from '../src/sim/bodies.ts';
import { Vector3 } from 'three';
import { newWorld } from '../src/sim/world.ts';
import { order, shipOrder, setGoal, orbitRecord } from '../src/sim/journal.ts';
test('委外加價列入班次上限及保留額，第二次親送免收',()=>{
 const routes:Route[]=[], runs:Run[]=[], d=SAMPLES[0];
 const r=prove(routes,'b1',d,10,0,5,null); r.body='near';
 assert.ok(!auto(r));r.trial=true;assert.ok(auto(r));r.plan.on=true;r.plan.cap=124;r.plan.keep=100;
 let funds=224;
 const env={stock:()=>({body:'near',food:0,foodCap:99,fuel:0,fuelCap:0}),bill:()=>100,funds:()=>funds,
 pay:(_:unknown,fee:number)=>{funds-=100+fee;return true;},put:()=>({food:0,fuel:0}),say:()=>{}};
 haul(routes,runs,0,env);assert.equal(runs.length,0);r.plan.cap=125;haul(routes,runs,0,env);assert.equal(runs.length,0);
 funds=225;haul(routes,runs,0,env);assert.equal(runs[0].cost,125);assert.equal(funds,100);
 prove(routes,'b1',d,10,0,5,null);r.trial=false;assert.ok(auto(r));
});
test('溫室消耗採冰量，停機無產出，長短快轉一致',()=>{
 function build(){
 const v=new Vessel(make('農場',[],['labG','store','batL','batL','tank4',['core',{p:'rtg',y:0,a:0,n:4},{p:'mineS',y:0,a:1.6,n:2}]] as never));
 const dir=new Vector3(Math.sqrt(1-.97**2),.97,0);v.body=NEAR;v.phase='landed';v.restDir.copy(dir);v.restR=NEAR.radius+NEAR.height(dir)+3;
 v.restQ.setFromUnitVectors(new Vector3(0,1,0),dir);v.board([]);v.advance(.000001);v.food=0;
 const b=found([],v,0);b.farm='food';return {b,v};}
 const a=build(),b=build();run(a.b,[a.v],5*DAY);for(let i=1;i<=20;i++)run(b.b,[b.v],i*DAY/4);
 assert.ok(a.v.food>0);assert.ok(a.v.food<=5.001);assert.ok(Math.abs(a.v.food-b.v.food)<.001);
 assert.ok((a.b.mined??0)>=a.v.food*100-.01);a.b.off=['mine'];const f=a.v.food;run(a.b,[a.v],10*DAY);assert.equal(a.v.food,f);
});
test('挑戰區分代飛，月度外銷不能重複領',()=>{
 const {c,v}=setup(),w=newWorld();assert.ok(!setGoal(c,'<script>'));assert.ok(setGoal(c,'500-50-600'));
 orbitRecord(c,v.design,600,350,500,true,1800);assert.equal(Object.keys(c.journal.badges).length,0);
 orbitRecord(c,v.design,600,350,500,false,1800);assert.equal(Object.keys(c.journal.badges).length,1);
 c.mine.sat=1;const q=order(c,w,0);c.works.bins[q.bin]=q.amount*2;
 assert.ok(shipOrder(c,w,0,0));assert.ok(!shipOrder(c,w,0,0));assert.equal(c.works.bins[q.bin],q.amount);
});
import { retireYard,manifest,newPlant,rollOut,transfer,receive,total } from '../src/sim/plant.ts';
import { pack,unpack,keeps } from '../src/sim/fleet.ts';
import { fuelIn } from '../src/sim/outpost.ts';
function lab(){
 const v=new Vessel(make('實驗站',[],['probe','labM','tank4','tankL','batL',['core',{p:'rtg',y:0,a:0,n:4},{p:'mineS',y:0,a:1.6,n:2}]] as never));
 const dir=new Vector3(Math.sqrt(1-.97**2),.97,0);v.body=NEAR;v.phase='landed';v.restDir.copy(dir);v.restR=NEAR.radius+NEAR.height(dir)+3;
 v.restQ.setFromUnitVectors(new Vector3(0,1,0),dir);v.board([]);v.advance(.000001);
 const b=found([],v,0);b.plant=newPlant();return {b,v};
}
test('外站只採礦，舊未完工工單退款一次，已完工可領取與起飛',()=>{
 const {b,v}=lab(),p=b.plant!,d=make('近月無人船',[],['probe','tank2','night']),q=manifest(d)
 for(let i=1;i<=3;i++){p.mode=i;run(b,[v],i*6*DAY,2);assert.ok(p.kg[i-1]>0)}
 const before=total(p.kg)
 p.job={d,left:1,total:q.seconds,receipt:{id:'舊帳 1',kg:[...q.kg],fuel:q.fuel}}
 retireYard(b);assert.equal(total(p.kg),before);assert.ok(confirmYard(b));retireYard(b);assert.ok(!confirmYard(b))
 assert.equal(p.job,undefined)
 assert.ok(Math.abs(total(p.kg)-before-total(q.kg))<.01)
 assert.equal(p.refund?.fuel,q.fuel)
 p.job={d,left:0,total:q.seconds}
 const a=rollOut(b,[v],[v],b.t)!;assert.ok(a);assert.ok(!rollOut(b,[v],[v],b.t));assert.ok(keeps(a));
 const s=unpack(pack('船',d,a));assert.equal(s.body,NEAR);assert.equal(s.crew,0);assert.ok(Math.abs(s.radar())<1);
 s.next();s.throttle=1;s.advance(.5);assert.equal(s.phase,'fly');
});
test('軌道站收貨、重複結算與軌道下水',()=>{
 const {b,v}=lab(),a=lab();a.b.air=true;a.v.phase='fly';a.v.r.set(NEAR.radius+50000,0,0);
 a.v.v.set(0,0,-Math.sqrt(NEAR.mu/a.v.r.length()));a.v.orbited=true;
 b.plant!.kg=[700,400,200];const before=total(b.plant!.kg);
 assert.equal(transfer(b,a.b,[v],0),'');assert.ok(transfer(b,a.b,[v],0));
 receive(a.b,DAY);assert.equal(total(a.b.plant!.kg),0);receive(a.b,4*DAY);receive(a.b,4*DAY);
 assert.ok(Math.abs(total(b.plant!.kg)+total(a.b.plant!.kg)-before)<.01);
 const d=make('軌道探測器',[],['probe']);a.b.plant!.job={d,left:0,total:1};run(a.b,[a.v],10*DAY);
 const s=rollOut(a.b,[a.v],[a.v],10*DAY)!;assert.ok(s?.inOrbit);assert.ok(keeps(s));
});
import { field,inspect,respond,alertOf,relics } from '../src/sim/expedition.ts';
import { cargoQuote } from '../src/sim/plant.ts';
import { MONTH } from '../src/sim/career.ts';
test('十年產線不超量、補庫受經費及月份限制',()=>{
 const {c,v}=setup();
 c.works.plan={d:v.design,goal:2,keep:500,limit:1,month:0,state:''};
 c.tick(MONTH+1);assert.equal(c.works.queue.length,0);
 c.works.plan.limit=400;c.tick(MONTH+2);assert.equal(c.works.queue.length,0);
 c.tick(2*MONTH+1);assert.equal(c.works.queue.length,1);
 c.tick(120*MONTH+1);assert.equal(c.works.built,2);
 c.works.plan.keep=1e9;c.sell(1);c.tick(121*MONTH+1);assert.equal(c.works.queue.length,0);
});
test('跨行星貨船須有兩端軌道站、預留倉位，結算只到貨一次',()=>{
 const a=lab(),b=lab();a.b.plant!.kg=[100,20,4];b.b.body='rust';
 assert.equal(cargoQuote(a.b,b.b,0),null);
 a.b.air=b.b.air=true;const q=cargoQuote(a.b,b.b,0)!;assert.ok(q.due>q.depart && q.fuel>0);
 assert.equal(transfer(a.b,b.b,[a.v],0),'');receive(b.b,q.due-1);assert.equal(total(b.b.plant!.kg),0);
 receive(b.b,q.due);receive(b.b,q.due+1);assert.equal(total(b.b.plant!.kg),124);
});
test('考察、線索與國際來信只計一次',()=>{
 const {v}=lab(),{c}=setup(),w=newWorld(); w.seed=3321;c.mine.sat=1;
 const e=alertOf(w,0);c.works.bins[e.bin]=25;
 assert.ok(respond(c,w,0,e.season,'supply'));assert.ok(!respond(c,w,0,e.season,'study'));
 assert.equal(c.works.bins[e.bin],0);
 const m={b:'near',d:[0,1,0] as [number,number,number],ice:1,slope:0,sun:.5,t:0};
 for(let i=0;i<30&&!relics(w).length;i++){m.d=[Math.cos(i),0,Math.sin(i)];inspect(w,m,c);}
 assert.ok(relics(w).length);const rp=c.rp;inspect(w,m,c);assert.equal(c.rp,rp);
 assert.ok(field(w,v,c,1));assert.equal(field(w,v,c,1),'');assert.equal(c.rp,rp+6);
});
import {canExpand,expand} from '../src/sim/plant.ts';
import {parseChallenge,achieved,assess} from '../src/sim/campaign.ts';
import {assignment} from '../src/sim/expedition.ts';
import {BODIES} from '../src/sim/bodies.ts';
test('22 個天體的考察不同，遠征代碼檢查且遠征只能計一次',()=>{
 const names=BODIES.filter(b=>!b.home&&b.id!=='sun').map(b=>assignment(b)[0]);
 assert.equal(new Set(names).size,names.length);
 assert.equal(parseChallenge('FL1:ring:land:20:1:2'),null);
 assert.equal(parseChallenge('FL1:home:orbit:-20:1:2'),null);
 assert.equal(parseChallenge('FL1:constructor:land:20:1:2'),null);
 const q=parseChallenge('FL1:near:land:500:1:50')!,{v}=lab(),{c}=setup(),w=newWorld();
 const f={s:v,fresh:5,solidOnly:false} as never;
 assert.ok(achieved(q,f,v.design,500));assert.ok(!achieved(q,f,v.design,501));
 assert.equal(assess(c,w,f,v.design,300,true,false).length,1);
 assert.equal(assess(c,w,f,v.design,300,true,false).length,0);
});
test('外站增建扣料、產量與載人出廠人數守恆',()=>{
 const {b,v}=lab(),p=b.plant!;
 p.kg=[20000,15000,10000];assert.ok(canExpand(b,[v],1));
 assert.ok(expand(b,[v],0));assert.ok(!expand(b,[v],0));assert.equal(p.kg[0],18800);
 assert.ok(expand(b,[v],4));const d=make('載人',[],['pod','tank2','night']);
 const a=new Vessel(make('有人',[],['pod']));a.board(['p0']);a.body=NEAR;
 const M=[v,a];p.job={d,left:0,total:1};run(b,M,DAY);
 assert.equal(p.job!.left,0);
 const ship=rollOut(b,M,M,b.t)!;assert.deepEqual(ship.aboard,['p0']);assert.equal(a.crew,0);
 assert.equal(ship.crew,1);assert.equal(p.made,1);
});
import {dispatch,divert} from '../src/sim/plant.ts';
test('自動調運保留燃料，撤站改送只收一次',()=>{
 const a=lab(),b=lab(),c=lab();b.b.id='b2';c.b.id='b3';const p=a.b.plant!;
 p.kg=[2000,0,0];p.auto={to:'b2',body:'near',min:1000,keep:1e8,every:10,next:0,why:''};
 dispatch(a.b,[a.b,b.b],[a.v],DAY);assert.equal(total(p.kg),2000);
 p.auto.keep=1;dispatch(a.b,[a.b,b.b],[a.v],2*DAY);assert.equal(total(p.kg),1000);
 assert.ok(divert(b.b,c.b,2*DAY));assert.ok(!b.b.plant?.cargo);
 receive(c.b,6*DAY);receive(c.b,7*DAY);assert.equal(total(c.b.plant!.kg),1000);
});
import {syncOre} from '../src/sim/site.ts'
import {createTown} from '../src/sim/town.ts'
test('同區撤站重建沿用開採紀錄，不串到另一顆星球',()=>{
 const a=lab().b,b=lab().b,ledger={}
 a.town=createTown();a.town.dug={4:52};syncOre(a,ledger)
 b.town=createTown();syncOre(b,ledger);assert.equal(b.town.dug?.[4],52)
 const c=lab().b;c.body='home';c.town=createTown();syncOre(c,ledger)
 assert.equal(c.town.dug,undefined)
})
test('地面到異星地面只扣一筆航耗，中轉無重複貨權，等泊與存讀一致',()=>{
 const {b:a,v}=lab(),b=lab().b,up=lab().b,down=lab().b
 b.body=down.body='home';up.air=down.air=true
 a.plant!.kg=[9000,0,1000]
 const rule={target:[0,0,800] as [number,number,number],reserve:[0,0,0] as [number,number,number],first:2,limit:1000}
 assert.equal(cargoQuote(a,b,0,rule,[up]),null)
 const q=cargoQuote(a,b,0,rule,[up,down])!
 assert.deepEqual(q.legs.map(l=>l.kind),['上行貨船','跨星貨船','下行貨船'])
 const oil=fuelIn(v)
 assert.equal(transfer(a,b,[v],0,q),'')
 assert.ok(transfer(a,b,[v],0,q))
 assert.equal(Math.round(oil-fuelIn(v)),q.fuel)
 assert.deepEqual(a.plant!.kg,[9000,0,200])
 assert.equal(total(up.plant!.kg)+total(down.plant!.kg),0)
 b.plant=JSON.parse(JSON.stringify(b.plant))
 receive(b,q.due-1);assert.equal(total(b.plant!.kg),0)
 receive(b,q.due);receive(b,q.due+1);assert.deepEqual(b.plant!.kg,[0,0,800])
 assert.equal(cargoQuote(a,b,q.due,rule,[up,down]),null)
})
import {studies,advanceStudies,transmit,propose} from '../src/sim/studies.ts'
import {registered,syncStations} from '../src/sim/stationRegistry.ts'
import {solidsNear} from '../src/sim/solid.ts'
import {siteFrame} from '../src/sim/site.ts'
test('兩個地面站不開渲染也能查到碰撞，撤站清除',()=>{
 const a=lab().b,b=lab().b
 a.town=createTown();b.town=createTown();b.dir=[1,0,0]
 const at=siteFrame(a).dir(0,0);at.multiplyScalar(NEAR.radius+NEAR.height(at))
 syncStations([a,b])
 assert.ok(registered(a)&&registered(b))
 assert.ok(solidsNear('near',at,12).length)
 syncStations([b]);assert.equal(solidsNear('near',at,12).length,0)
 syncStations([]);assert.ok(!registered(b))
})
test('外站單一樣本只消耗一次，兩間實驗艙平行、停訊與舊工時轉移',()=>{
 const {b,v}=lab();b.work=12
 const p=studies(b)
 assert.equal(p[0].work,12)
 assert.ok(propose(b,[v],1))
 assert.ok(propose(b,[v],4))
 v.samples.push('玄武岩')
 assert.equal(propose(b,[v],4),'')
 assert.equal(v.samples.length,0)
 assert.ok(propose(b,[v],4))
 advanceStudies(p,18,2,4)
 assert.deepEqual(p.map(q=>q.work),[30,18])
 assert.equal(transmit(b,false),0)
 assert.equal(transmit(b,true),1)
 assert.equal(transmit(b,true),0)
 const copy=structuredClone(b)
 advanceStudies(studies(copy).filter(q=>!q.sent),12,1,2)
 assert.equal(transmit(copy,true),1)
 assert.equal(transmit(copy,true),0)
})
function setup() {
 const c = new Career(); c.tech = new Set(TECHS.map(t=>t.id)); c.funds=100000;
 const v = new Vessel(structuredClone(SAMPLES[0])), q=quote(c,v.design,2,0);
 return {c,v,q};
}
test('舊訂單改為採購後保留已交貨、只退未交付餘額一次',()=>{
 const {c,v,q}=setup(); assert.equal(submit(c,v,2,0),''); v.design.name='改名';
 c.tick(q.days*DAY-1); assert.equal(c.depot.length,0); c.tick(q.days*DAY);
 assert.equal(c.depot.length,1); assert.notEqual(c.depot[0].plan.name,v.design.name);
 const pending=Career.load(c.save())
 assert.equal(pending.funds,c.funds);assert.equal(pending.works.queue[0].left,1)
 delete c.works.queue[0].purchase
 const a=Career.load(c.save());
 assert.equal(a.funds,c.funds);assert.ok(applyLegacy(a));assert.equal(applyLegacy(a),false);
 assert.equal(a.funds,c.funds+Math.round(q.cash/2));assert.equal(a.works.queue.length,0);
 const again=Career.load(a.save()); assert.equal(again.funds,a.funds);
 assert.deepEqual(again.works.bins,a.works.bins);
 a.tick(365*DAY); a.tick(365*DAY);
 assert.equal(a.depot.length,1);assert.equal(a.depot[0].id,c.depot[0].id);
 assert.equal(a.works.built,1); assert.ok(a.depot.every(u=>worth(u)<q.cash/2));
});
test('舊檔、經費、科技、批量與撤單',()=>{
 const {c,v}=setup(), o=JSON.parse(c.save()); delete o.works;
 assert.equal(Career.load(JSON.stringify(o)).works.built,0);
 assert.ok(submit(new Career(),v,1,0)); assert.ok(submit(c,v,11,0)); c.funds=0;
 assert.ok(submit(c,v,1,0)); assert.equal(c.unitN,0); c.funds=10000;
 assert.equal(submit(c,v,1,0),''); const funds=c.funds;
 assert.equal(submit(c,v,2,0),''); assert.ok(withdraw(c,2,0)); assert.equal(c.funds,funds);
 assert.ok(!withdraw(c,1,0)); assert.ok(!withdraw(c,2,0));
});
test('滿倉保留、拆料只領一次、未動工撤單退料',()=>{
 const {c,v}=setup(); assert.equal(c.buy(v,ROOM),''); assert.equal(submit(c,v,1,0),'');
 deliver(c,90*DAY); assert.equal(c.works.built,0); assert.ok(recycle(c,1)); assert.ok(!recycle(c,1));
 deliver(c,90*DAY); assert.equal(c.works.built,1); assert.equal(c.depot.length,ROOM);
 assert.equal(submit(c,v,1,90*DAY),''); assert.ok(recycle(c,2)); const bins=[...c.works.bins];
 assert.equal(submit(c,v,1,90*DAY),''); assert.deepEqual(c.works.bins,bins);
 assert.ok(withdraw(c,c.unitN,90*DAY)); assert.deepEqual(c.works.bins,bins);
});