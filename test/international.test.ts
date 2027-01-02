import test from 'node:test';import assert from 'node:assert/strict';
import {Career} from '../src/sim/career.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';import {createTown,population,step} from '../src/sim/town.ts';import {newPlant} from '../src/sim/plant.ts';
import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';
import {bookInternational,quoteInternational,assignInternational,settleInternational,stopInternational,jointOrders,citySpecialties,commissions,type InternationalBook} from '../src/sim/international.ts';
import {internationalPage,internationalAction} from '../src/ui/international.ts';
import type {Base} from '../src/sim/outpost.ts';import type {World} from '../src/sim/world.ts';
type W=World&{international?:InternationalBook};
const base=(id:string,body='near')=>{const t=createTown();t.sun=14;t.food=100;t.cats=[{id:1,name:'研究',role:1},{id:2,name:'工程',role:2},{id:3,name:'物流',role:4},{id:4,name:'接待',role:8},{id:5,name:'教師',role:5}];
 for(const k of [13,13,13,13,13,13,13,13,2,2,2,2,5,9,18,8,3,3,4,4])t.lots.push({id:t.lots.length,k,left:0,x:4*t.lots.length,z:0,r:0});
 return {id,name:id,body,air:false,dir:[1,0,0],town:t,plant:newPlant(),log:[]} as unknown as Base}
const world=()=>{const w=newWorld() as W,c=new Career();c.funds=2000;c.returnReserve=c.lifeReserve=0;return {w,c}}
const trust=(w:World)=>{for(const n of ['north','iron','sand'] as const){w.ties[n].n=1;w.ties[n].deal=['share'];}}
const run=(w:W,c:Career,day:number)=>{for(const b of w.bases)assignInternational(w,b);return settleInternational(w,c,day)};
test('只能沿用既有國際關係；付準備金、唯一新樣本、既有客運名額不增加，存讀不能重領',()=>{
 const {w,c}=world(),a=base('a'),other=base('b','rust'),v=new Vessel(make('樣本',[],['probe']));w.bases=[a,other];v.samples=['礦層A','礦層B'];
 assert.match(quoteInternational(w,a,c,[v],'research')!.error,/交流/);trust(w);c.papers=['near/surface/4/礦層A'];const before=c.funds;
 assert.equal(bookInternational(w,a,c,[v],'research',0),'');assert.deepEqual(v.samples,['礦層A']);assert.equal(c.funds,before-45);assert.equal(w.done['service:serial'],1);assert.equal(jointOrders(w)[0].uid,'I1');assert.equal(population(a.town!),5);
 assert.equal(run(w,c,0),0);for(let i=1;i<=8;i++)run(w,c,i);assert.equal(c.funds,before-45+260);assert.equal(jointOrders(w)[0].phase,'done');
 const r=loadWorld(JSON.parse(JSON.stringify(w))) as W,s=Career.load(c.save());assert.equal(run(r,s,8),0);assert.equal(run(r,s,100),0);assert.equal(s.funds,c.funds);
 assert.match(quoteInternational(r,r.bases[0],s,[v],'research')!.error,/天體/);
});
test('服務與研究專責席不重複；現有單服務占一名研究員，再招聘一名才可混合',()=>{
 const {w,c}=world(),a=base('a'),v=new Vessel(make('樣本',[],['probe']));w.bases=[a,base('z')];trust(w);v.samples=['甲'];
 a.town!.service={kind:'lab',uid:'I9',n:1,roles:[1],phase:'stay',due:70,start:0,days:0,streak:0,longest:0,fed:0,paid:0,held:26,max:190};
 assert.match(quoteInternational(w,a,c,[v],'research')!.error,/人員/);
 a.town!.cats.push({id:6,name:'研究員二',role:1});assert.equal(bookInternational(w,a,c,[v],'research',0),'');assert.deepEqual(assignInternational(w,a),[6]);
 a.town!.cats.splice(5,1);assert.deepEqual(assignInternational(w,a),[]);assert.equal(run(w,c,1),0);assert.equal(jointOrders(w)[0].work,0);
});
test('施工付款需接案後實物運抵與新完工；舊房、在途、重複日程與移除地點不能兌現',()=>{
 const {w,c}=world(),a=base('a'),b=base('b','rust');w.bases=[a,b];trust(w);a.plant!.receivedFrom={old:{n:1,kg:900,at:0}};
 const start=c.funds;assert.equal(bookInternational(w,a,c,[],'build',0),'');for(let i=1;i<=6;i++)run(w,c,i);assert.equal(c.funds,start-65);
 a.plant!.receivedFrom.old={n:2,kg:1300,at:7};assert.equal(run(w,c,7),Math.floor(350*.35));assert.equal(run(w,c,7),0);
 a.town!.lots.push({id:900,k:2,left:2,x:30,z:20,r:0});assert.equal(run(w,c,8),0);a.town!.lots.at(-1)!.left=0;run(w,c,9);assert.equal(c.funds,start-65+350);
 assert.equal(jointOrders(w)[0].phase,'done');assert.equal(run(w,c,10),0);
});
test('糧運只計別站接受，三種職缺不共享工日，停止不刷新外部名額',()=>{
 const {w,c}=world(),a=base('a'),b=base('b','rust'),v=new Vessel(make('樣本',[],['probe']));w.bases=[a,b];trust(w);v.samples=['未曾聯研'];
 for(const k of ['research','build','supply'])assert.equal(bookInternational(w,a,c,[v],k,0),'');assert.deepEqual(assignInternational(w,a),[1,2,3]);assert.equal(w.done['service:serial'],3);
 for(let i=1;i<=5;i++)run(w,c,i);const o=jointOrders(w,a).find(x=>x.kind==='supply')!,key=JSON.stringify([a.body,a.id]);assert.equal(o.paid,0);
 b.plant!.goodsReceipts={ [key]:{food:30,ice:0,fuel:0,at:6}};run(w,c,6);assert.equal(o.paid,160);assert.equal(o.phase,'done');assert.equal(stopInternational(w,a,jointOrders(w,a).find(x=>x.kind==='build')!.uid,6),'');
 assert.match(quoteInternational(w,a,c,[],'build')!.error,/天體/);assert.equal(w.done['service:reserved:joint:build'],1);assert.equal(assignInternational(w,a).length,1);
 assert.ok(citySpecialties(w,a).length===6);
});
test('逾期/撤站不自動續約；缺電不給工作天，介面呼叫和實際帳戶一樣',()=>{
 const {w,c}=world(),a=base('a'),b=base('b','rust');w.bases=[a,b];trust(w);assert.match(internationalPage(w,c,()=>[]),/intlBook:a:build/);
 assert.equal(internationalAction(w,a,c,[],'intlBook','build',0),'');a.town!.blackout=5;const funds=c.funds;
 assert.equal(run(w,c,1),0);assert.equal(jointOrders(w)[0].work,0);run(w,c,commissions.build.window);assert.equal(jointOrders(w)[0].phase,'expired');assert.equal(c.funds,funds);
 assert.match(internationalPage(w,c,()=>[]),/已期滿/);assert.equal(run(w,c,1000),0);
});
import {cargoQuote,goodsQuote,transfer,receive} from '../src/sim/plant.ts';import {place} from '../src/sim/town.ts';import {fuelIn} from '../src/sim/outpost.ts';import {DAY} from '../src/sim/bodies.ts';
test('真實游戲入口：付航耗建材送到聯合工地，實際施工完成才結案；同時另一村實收口糧才支付白沙',()=>{
 const {w,c}=world(),a=base('a'),b=base('b');w.bases=[a,b];trust(w);const rocket=new Vessel(make('合作班次',[],['probe','tank4']));
 b.plant!.kg=[900,180,120];a.plant!.kg=[0,0,0];assert.equal(bookInternational(w,a,c,[],'build',0),'');
 const q=cargoQuote(b,a,0)!;assert.ok(q);const before=fuelIn(rocket);assert.equal(transfer(b,a,[rocket],0,q),'');assert.ok(fuelIn(rocket)<before);
 receive(a,q.due-1);assert.equal(a.plant!.kg[0],0);receive(a,q.due);assert.ok(a.plant!.kg[0]>=400);
 a.town!.radius=96;a.town!.serial=100;const site={x:-8,z:-8,k:2,r:0,id:999,left:0};assert.equal(place(a.town!,a.plant!.kg,site),'');
 const funds=c.funds;for(let day=1;day<=9;day++){assignInternational(w,a);step(a.town!,a.plant!.kg);settleInternational(w,c,day);}
 assert.equal(jointOrders(w,a)[0].phase,'done',JSON.stringify({order:jointOrders(w,a)[0],blackout:a.town!.blackout,lot:a.town!.lots.at(-1),food:a.town!.food}));assert.equal(c.funds,funds+350);
 const start=11*DAY;b.town!.food=0;a.town!.food=100;a.town!.blackout=0;assert.equal(bookInternational(w,a,c,[],'supply',11),'');const goods=goodsQuote(a,b,start,'food',30)!;assert.ok(goods);assert.equal(transfer(a,b,[rocket],start,goods),'');
 receive(b,goods.due);const cash=c.funds;for(let day=12;day<=17;day++){assignInternational(w,a);step(a.town!,a.plant!.kg);settleInternational(w,c,day);}
 assert.equal(jointOrders(w,a).find(o=>o.kind==='supply')!.phase,'done');assert.equal(c.funds,cash+160);
});
