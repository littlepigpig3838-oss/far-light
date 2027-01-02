import test from 'node:test';
import assert from 'node:assert/strict';
import {parseChallenge,achieved,backOnGround,takeHomeSamples} from '../src/sim/campaign.ts';
import {make} from '../src/sim/design.ts';
import {Career,costOf,TECHS,type Flight} from '../src/sim/career.ts';
import {Vessel} from '../src/sim/vessel.ts';
import {NEAR,DAY} from '../src/sim/bodies.ts';
import {Knowledge} from '../src/sim/knowledge.ts';
import {fresh,comeHome,firstTrip,lose} from '../src/sim/people.ts';
import {historyPage,league,workGoals} from '../src/ui/journal.ts';
import {orbitRecord} from '../src/sim/journal.ts';
import {newWorld} from '../src/sim/world.ts';

test('自訂遠征保留 FL1；FL2 核對首發地、原船科技及到站貨物',()=>{
 const d=make('科考',[],[['probe',{p:'cam',y:0,a:0}]]), s=new Vessel(d);s.body=NEAR;s.phase='landed';
 const f={s} as Flight,q=parseChallenge('FL2:near:land:9999:1:10:run:cam:19:paid')!;
 assert.ok(q);assert.ok(achieved(q,f,d,1,'run'));assert.ok(!achieved(q,f,d,1,'pad'));
 assert.ok(!achieved({...q,cargo:'gpr'},f,d,1,'run'));assert.ok(!achieved({...q,tier:0},f,d,1,'run'));
 assert.ok(!achieved({...q,budget:'new',money:costOf(d)-1},f,d,0,'run'));
 assert.ok(achieved(parseChallenge('FL1:near:land:1:1:10')!,f,d,0));
 for(const code of ['FL2:near:land:1:1:1:moon:cam:2:paid','FL2:near:land:1:1:1:run:toString:2:paid','FL1:near:land:1:1:1:extra','FL2:near:land:1:1:1:run:cam:-1:paid'])assert.equal(parseChallenge(code),null);
});
test('工程紀錄保存重購價，不補造舊價格，壞的遠征碼不會讓選單當機',()=>{
 const c=new Career(),w=newWorld(),d=make('科考',[],['probe']);orbitRecord(c,d,1,0,34,false,130);
 assert.equal(c.journal.runs[0].replacement,costOf(d));c.journal.challenge='broken';assert.match(league(c),/FL1:near/);
 delete c.journal.runs[0].replacement;assert.match(workGoals(c,w,1),/整船重購價 未記錄/);
});
test('飛掠、入軌、現地測量及著陸各有證據，回溯不殘留',()=>{
 const k=new Knowledge();assert.ok(k.known('rust'));assert.equal(k.report('rust'),'軌道觀測');
 k.explore('rust');k.record('rust','orbited');const before=k.save();k.record('rust','landed');k.record('rust','surveyed');
 assert.match(k.report('rust'),/已測量.*已登陸/);k.rewind(before);assert.equal(k.report('rust'),'軌道觀測 · 已飛掠 · 已繞行');
 const old=JSON.parse(before);delete old.evidence; const loaded=new Knowledge();loaded.load(JSON.stringify(old));assert.equal(loaded.report('rust'),'軌道觀測 · 已飛掠');
});
test('四十次後首航保留，舊履歷缺頁不能補造首航；失聯也保存時間',()=>{
 const w=newWorld(),p=fresh('test','員甲','pilot',5),s=new Vessel(make('測試',[],['probe']));
 w.people=[p];for(let i=0;i<43;i++){p.out={ship:'航次'+i,t:i*DAY};comeHome(p,s,p.out.ship,(i+1)*DAY);}
 assert.equal(p.trips.length,40);assert.equal(firstTrip(p)?.ship,'航次0');
 assert.match(historyPage(new Career(),w,80*DAY),/首航紀念章：.*航次0/);
 delete p.firstTrip;assert.ok(!firstTrip(p));assert.match(historyPage(new Career(),w,80*DAY),/首航已無完整記錄/);
 const lost=fresh('q','員乙','pilot',6);lost.out={t:DAY,ship:'首航'};lose(lost,'接駁', '',3*DAY);assert.ok(Math.abs(firstTrip(lost)!.days-2)<1e-9);assert.equal(firstTrip(lost)?.ship,'首航');
});
import {applyLegacy,submit} from '../src/sim/industry.ts';
test('遷移只認帳本：重複工單不重退，無收據不刪也不依現價補錢',()=>{
 const c=new Career(),v=new Vessel(make('測試',[],['probe']));assert.equal(submit(c,v,1,0),'');
 const q=c.works.queue[0];delete q.purchase;
 const serialized=JSON.parse(c.save());serialized.works.queue.push(structuredClone(q));
 const valid=Career.load(JSON.stringify(serialized));assert.equal(valid.funds,c.funds);assert.ok(applyLegacy(valid));assert.ok(!applyLegacy(valid));assert.equal(valid.funds,c.funds+q.cash);assert.equal(valid.works.legacy?.closed.length,1);
 const conflict=structuredClone(serialized);conflict.works.queue[1].cash++;
 const held=Career.load(JSON.stringify(conflict));assert.equal(held.funds,c.funds);assert.equal(held.works.legacy?.disputed.length,2);
 delete serialized.works.queue[0].used;serialized.works.queue.length=1;
 const missing=Career.load(JSON.stringify(serialized));assert.equal(missing.funds,c.funds);assert.equal(Career.load(missing.save()).works.legacy?.disputed.length,1);
});

import {createTown,roomReport,compareSupply} from '../src/sim/town.ts';
test('供應比較使用整批貨運成本，容量預測不借用未到站貨，也不消耗實際電池',()=>{
 const t=createTown();t.sun=0;t.food=0;t.cats.push({id:1,name:'居民',role:1});t.flight={left:2,kind:1};
 t.lots.push({id:1,k:12,x:4,z:0,r:0,left:0,charge:2},{id:2,k:2,x:8,z:0,r:0,left:0});
 const save=JSON.stringify(t),r=roomReport(t,[0,0,0]);assert.equal(r.committed,1);assert.equal(r.worstBeds,0);
 assert.equal(r.remaining,0);assert.equal(JSON.stringify(t),save);
 const q=compareSupply(t,30,2);assert.equal(q.cases[0].flights,3);assert.equal(q.cases[0].kg,120);assert.equal(q.breakEven,null);
 assert.equal(JSON.stringify(t),save);
});

import {cancelFreight,newPlant,transfer,cargoQuote} from '../src/sim/plant.ts';
import {fuelIn,type Base} from '../src/sim/outpost.ts';
test('等窗口可撤單，讀檔後按起站退還貨與航耗；出發後不退第二次',()=>{
 const head=(id:string)=>({id,name:id,body:'near',air:true,dir:[1,0,0],plant:newPlant()} as Base);
 const src=head('a'),dst=head('b'),relay=head('r'),v=new Vessel(make('運油',[],['probe','tank4']));src.plant!.kg=[600,0,0];
 const q=cargoQuote(src,dst,0)!;q.depart=DAY;q.due=2*DAY;q.racks=[{base:relay,until:DAY}];
 const fuel=fuelIn(v);assert.ok(q.fuel>0);assert.equal(transfer(src,dst,[v],0,q),'');
 dst.plant=JSON.parse(JSON.stringify(dst.plant));
 assert.match(cancelFreight(dst,[src,dst],[],DAY/2),/油槽/);
 assert.ok(dst.plant!.cargo);assert.match(cancelFreight(dst,[src,dst],[v],DAY),/已出發/);
 assert.equal(cancelFreight(dst,[src,dst,relay],[v],DAY/2),'');assert.deepEqual(src.plant!.kg,[600,0,0]);
 assert.equal(relay.plant!.rack,undefined);assert.ok(Math.abs(fuelIn(v)-fuel)<1e-6);
 assert.ok(cancelFreight(dst,[src,dst,relay],[v],DAY/2));assert.equal(src.plant!.kg[0],600);
});

import {prove,adoptRevision,revisionGaps,measureEnvelope,type Route} from '../src/sim/route.ts';
test('補給證明忽略更名與流水號，但不把不同分節誤當舊資格',()=>{
 const d=make('原船',[],['probe','tank2','night']),routes:Route[]=[];
 const r=prove(routes,'b1',d,10,20,3,null),copy=structuredClone(d);
 copy.name='換名';copy.root!.nm='部件新名';assert.equal(adoptRevision(r,copy),true);
 assert.equal(prove(routes,'b1',copy,5,8,3,null).n,2);
 const changed=structuredClone(copy);changed.auto=!changed.auto;assert.ok(revisionGaps(r,changed).length);assert.equal(adoptRevision(r,changed),false);
 assert.equal(prove(routes,'b1',changed,8,9,3,null).n,1);assert.equal(routes.length,2);
});

test('只有母星安全著陸或濺落才能卸樣，入館前清艙且不會重複領取',()=>{
 const v=new Vessel(make('返航',[],['probe'])); v.samples=['遠方岩樣']; v.phase='fly';
 assert.equal(backOnGround(v),false); assert.deepEqual(takeHomeSamples(v),[]); assert.deepEqual(v.samples,['遠方岩樣']);
 const home=v.body; v.body=NEAR;v.phase='landed';assert.deepEqual(takeHomeSamples(v),[]);
 v.body=home;v.phase='dead';assert.deepEqual(takeHomeSamples(v),[]);v.phase='splashed';
 assert.deepEqual(takeHomeSamples(v),['遠方岩樣']); assert.deepEqual(takeHomeSamples(v),[]);assert.deepEqual(v.samples,[]);
});

import {beginPlan,endPlan,visitPlan,robotSpec,samplePlan,twinPlan} from '../src/sim/personal.ts';
import {receive} from '../src/sim/plant.ts';
import {personalPanel} from '../src/ui/journal.ts';
test('個人計畫：真實外星標本，不可拿分析資料或別的岩樣交付',()=>{
 const c=new Career(),w=newWorld(),v=new Vessel(make('無人船',[],['probe']));
 const home=v.body;assert.ok(beginPlan(c,w,'sample',1));assert.equal(beginPlan(c,w,'atlas',1),false);v.body=NEAR;v.phase='landed';robotSpec(v,'岩石');v.body=home;v.phase='fly';
 assert.equal(samplePlan(c,w,v,['岩石']),undefined);v.phase='splashed';assert.equal(samplePlan(c,w,v,['岩石（分析紀錄）']),undefined);
 const cc=Career.load(c.save());assert.ok(samplePlan(cc,w,v,['岩石']));assert.equal(cc.journal.endings!.length,1);assert.equal(samplePlan(cc,w,v,['岩石']),undefined);
 assert.match(personalPanel(cc),/紀念頁/);assert.equal(cc.funds,c.funds);assert.ok(beginPlan(cc,w,'atlas',3));assert.ok(endPlan(cc));
});
test('三站星路以船圖而非船名核算，重複抵達和改船不灌水',()=>{
 const c=new Career(),w=newWorld(),d=make('甲',[],['probe']),other=make('甲',[],['probe','tank2']);assert.ok(beginPlan(c,w,'atlas',2));
 visitPlan(c,w,3,d,'near');visitPlan(c,w,4,d,'near');visitPlan(c,w,5,other,'rust');assert.equal(c.journal.personal!.seen.length,1);
 const renamed={...d,name:'新名字'};visitPlan(c,w,6,renamed,'rust');assert.ok(visitPlan(c,w,7,d,'skip'));assert.equal(c.journal.endings![0].seen.length,3);
});
test('城市互助只認本期兩座有人城市實收的雙向件，未到及重讀不算',()=>{
 const c=new Career(),w=newWorld(),mk=(id:string)=>({id,name:id,body:'near',plant:newPlant(),town:createTown()} as Base);
 const a=mk('甲'),b=mk('乙');w.bases.push(a,b);for(const s of [a,b])s.town!.cats.push({id:1,role:1,name:'居民'});
 const send=(from:Base,to:Base,t:number)=>{to.plant!.cargo={origin:from.id,originBody:from.body,from:from.name,kg:[1,0,0],due:t,depart:t-1};};
 send(a,b,1);receive(b,1);assert.ok(beginPlan(c,w,'twins',2));send(b,a,3);receive(a,3);assert.equal(twinPlan(c,w,3),undefined);
 send(a,b,6);receive(b,5);assert.equal(twinPlan(c,w,5),undefined);receive(b,6);receive(b,6);
 assert.ok(twinPlan(c,w,6));assert.equal(c.journal.endings!.length,1);assert.equal(b.plant!.kg[0],2);assert.equal(twinPlan(c,w,7),undefined);
});

import {kitQuote,paidOrder,recall,step} from '../src/sim/town.ts';
import {shipOrder} from '../src/sim/journal.ts';
import {confirmYard,retireYard} from '../src/sim/plant.ts';
test('舊折抵不能外銷；建材包抵實際材料，運費現付，撤單還原付款來源',()=>{
 const c=new Career(),w=newWorld();const raw=JSON.parse(c.save());delete raw.works.credit;raw.works.bins=[300,200,100];const old=Career.load(JSON.stringify(raw));old.mine.sat=1;
 assert.deepEqual(old.works.bins,[0,0,0]);assert.deepEqual(old.works.credit,[300,200,100]);assert.equal(shipOrder(old,w,0,0),false);
 const t=createTown(),cash=old.funds,saved=[...old.works.credit!];assert.equal(kitQuote(old).cash,20);assert.equal(paidOrder(t,0,old),'');assert.equal(old.funds,cash-20);
 recall(t,old);assert.equal(old.funds,cash);assert.deepEqual(old.works.credit,saved);recall(t,old);assert.deepEqual(old.works.credit,saved);
 assert.equal(paidOrder(t,0,old),'');const kg=[0,0,0];step(t,kg);step(t,kg);assert.deepEqual(kg,[0,0,0]);step(t,kg);assert.deepEqual(kg,[1400,450,250]);recall(t,old);assert.equal(old.funds,cash-20);
});
test('外站不按現價補造舊憑據；爭議原圖保留，已核付過的收據不重發',()=>{
 const b={id:'a',plant:newPlant()} as Base,d=make('舊船',[],['probe']);b.plant!.job={d,left:1,total:30};retireYard(b);assert.equal(b.plant!.job,undefined);assert.equal(b.plant!.yardLedger!.disputed[0].d.name,'舊船');assert.deepEqual(b.plant!.kg,[0,0,0]);assert.ok(!confirmYard(b));
 const paid={d,left:1,total:30,receipt:{id:'a1',kg:[10,4,3] as [number,number,number],fuel:1}};b.plant!.job=structuredClone(paid);retireYard(b);
 assert.deepEqual(b.plant!.kg,[0,0,0]);assert.ok(confirmYard(b));assert.deepEqual(b.plant!.kg,[10,4,3]);
 b.plant!.job=structuredClone(paid);retireYard(b);assert.equal(confirmYard(b),false);assert.deepEqual(b.plant!.kg,[10,4,3]);
});

import {Vector3} from 'three';
import {digCell} from '../src/sim/extras.ts';
test('未標記發現取決於世界與地區，不因進場座標微調或讀檔而重抽',()=>{
 const d=new Vector3(0.6,0.5,0.7).normalize(),a=digCell(NEAR,d,101,[]);assert.equal(a.length,3);
 assert.deepEqual(digCell(NEAR,d.clone().addScalar(1e-9).normalize(),101,[]),a);
 assert.notDeepEqual(digCell(NEAR,d,102,[]),a);const again=JSON.parse(JSON.stringify(a));again[0].got=true;
 assert.deepEqual(digCell(NEAR,d,101,again),[]);const original={b:'near',d:[...a[0].d],n:0,got:true};
 assert.equal(digCell(NEAR,d,101,[original as typeof a[number]]).length,2);assert.equal(original.got,true);
});

import {goodsQuote,divert} from '../src/sim/plant.ts';
import {foodHorizon} from '../src/sim/town.ts';
test('生活貨物只在實際交付時入專用倉；滿倉時保留餘貨可改送，不能重領',()=>{
 const mk=(id:string)=>({id,name:id,body:'near',air:false,plant:newPlant(),town:createTown()} as Base);
 const a=mk('a'),b=mk('b'),c=mk('c');a.town!.food=28;b.town!.food=5;c.town!.food=0;
 const ship=new Vessel(make('運油',[],['probe','tank4']));const q=goodsQuote(a,b,0,'food',20)!;assert.ok(q);
 const prop=fuelIn(ship);assert.equal(transfer(a,b,[ship],0,q),'');assert.equal(a.town!.food,8);assert.equal(b.town!.food,5);assert.equal(Math.round(prop-fuelIn(ship)),q.fuel);
 b.town!.food=25;receive(b,q.due);assert.equal(b.town!.food,30);assert.equal(b.plant!.cargo?.goods?.n,15);receive(b,q.due);assert.equal(b.plant!.cargo?.goods?.n,15);
 assert.ok(divert(b,c,q.due+DAY));receive(c,q.due+DAY);assert.equal(c.town!.food,0);receive(c,q.due+2*DAY);receive(c,q.due+2*DAY);assert.equal(c.town!.food,15);
});
test('水冰專倉：吃水量與船用油分開，未出發取消後各自原額退還',()=>{
 const mk=(id:string)=>({id,name:id,body:'near',air:false,plant:newPlant(),town:createTown()} as Base);
 const a=mk('a'),b=mk('b');a.town!.water=350;b.town!.water=700;assert.equal(goodsQuote(a,b,0,'ice',101),null);const q=goodsQuote(a,b,0,'ice',100)!;
 q.depart=DAY;q.due=DAY*2;const v=new Vessel(make('運油',[],['probe','tank4']));const prop=fuelIn(v);
 assert.equal(transfer(a,b,[v],0,q),'');assert.equal(a.town!.water,250);assert.equal(b.town!.water,700);
 assert.equal(cancelFreight(b,[a,b],[v],10),'');assert.equal(a.town!.water,350);assert.equal(b.town!.water,700);assert.equal(fuelIn(v),prop);
 assert.equal(goodsQuote(a,b,0,'fuel',10),null);
});
test('等船預測揭露斷糧日，不動用尚未抵達的貨物',()=>{const t=createTown();t.food=2;t.cats=[{name:'甲',id:5,role:4}];const raw=JSON.stringify(t);
 assert.deepEqual(foodHorizon(t,[0,0,0],5,()=>0),{first:3,span:5,complete:true});assert.equal(JSON.stringify(t),raw);
});

import {annex,place,route,relief,door,link,radiusOf} from '../src/sim/town.ts';
test('擴區先檢查建材與地形，舊區不移動、新區可建造並鋪線，存讀後仍相通',()=>{
 const t=createTown(),kg=[20000,10000,5000];t.heights=Array(33*33).fill(.2);const pos={id:-1,k:2,x:21,z:0,r:0,left:0};
 assert.match(place(t,kg,pos),/範圍/);const before=JSON.stringify(t),wallet=kg.slice();
 assert.ok(annex(t,kg));assert.ok(annex(t,[0,0,0],()=>0));assert.equal(JSON.stringify(t),before);assert.deepEqual(kg,wallet);
 assert.equal(annex(t,kg,()=>.3),'');assert.equal(radiusOf(t),32);assert.equal(relief(t,0,0),.2);assert.equal(relief(t,22,0),.3);
 assert.equal(place(t,kg,pos),'');const base=t.lots[0],dest=t.lots[1];assert.ok(route(t.lots,door(base),door(dest),radiusOf(t)).length>20);
 t.cables=[];assert.equal(link(t,door(base),door(dest),false,'cables',kg),'');const after=JSON.parse(JSON.stringify(t));assert.equal(after.landYears.length,1);assert.ok(after.cables.length>20);assert.equal(relief(after,22,0),.3);
});

import {BODY,HOMEB} from '../src/sim/bodies.ts';import {localHop} from '../src/sim/depart.ts';
test('同系運輸用實際主星、軌道半徑與相位，不套固定八日',()=>{const h=localHop(HOMEB,NEAR,0)!;
 assert.ok(h.due>h.depart&&h.dv>0&&h.cap>0);assert.ok(Math.abs((h.due-h.depart)/DAY-8)>0.01);
 const moon=HOMEB.kids.find(b=>b!==NEAR)!;const a=localHop(NEAR,moon,0)!,b=localHop(NEAR,moon,2*DAY)!;
 assert.ok(a.depart>=0&&b.depart>=2*DAY);assert.ok(a.due>a.depart&&b.due>b.depart);assert.equal(localHop(NEAR,BODY.rust,0),null);
});

import {markAirDrop,assess} from '../src/sim/campaign.ts';
import {orbit as putOrbit} from '../src/sim/school.ts';
test('獨立驗收：母機須從跑道起飛、離地空投，子火箭自行點火才完成；對接解開不算',()=>{
 const carrier=new Vessel(make('母機',[],[['cock',{p:'gearN',y:0,a:1}]]),'run'),child=new Vessel(make('探空子船',[],['probe','tank2','night']));
 carrier.phase=child.phase='fly';carrier.r.copy(carrier.r.clone().normalize().multiplyScalar(HOMEB.radius+12000));assert.ok(carrier.plane);assert.equal(markAirDrop(carrier,child,true),false);assert.ok(markAirDrop(carrier,child));
 const c=new Career(),w=newWorld(),f={s:child} as Flight;assert.ok(!assess(c,w,f,child.design,0,false,false).includes('空中接力'));child.thrustNow=100;
 assert.ok(assess(c,w,f,child.design,0,false,false).includes('空中接力'));assert.ok(!assess(c,w,f,child.design,0,false,false).includes('空中接力'));
});
test('獨立驗收：指定軌道需雙端誤差、母星、關機與原船；預算救援需平安返航且不超支',()=>{
 const c=new Career(),w=newWorld(),v=new Vessel(make('救援',[],['probe'])),f={s:v} as Flight;
 putOrbit(v,HOMEB,160000,100000);v.thrustNow=10;assert.ok(!assess(c,w,f,v.design,400,true,false).includes('精準交班'));v.thrustNow=0;
 assert.ok(assess(c,w,f,v.design,400,true,false).includes('精準交班'));v.feats.add('saved');assert.ok(!assess(c,w,f,v.design,400,true,false).includes('預算有限'));v.phase='splashed';
 assert.ok(!assess(c,w,f,v.design,401,true,false).includes('預算有限'));assert.ok(assess(c,w,f,v.design,400,true,false).includes('預算有限'));assert.ok(!assess(c,w,f,v.design,400,true,false).includes('預算有限'));
});

import {purchaseItems} from '../src/sim/depot.ts';
test('母星明細與扣帳採同一配對：全新、部分庫存、整套庫存、重購原價各自守恆',()=>{
 const c=new Career();c.funds=50000;
 const d=make('清單',[],['probe','tank1']), p=make('核心',[],[['probe']]);
 const initial=purchaseItems(d,c.depot);assert.equal(initial.fresh,costOf(d));
 c.tech=new Set(TECHS.map(t=>t.id));assert.equal(c.buy(new Vessel(p),1),'');
 let q=purchaseItems(d,c.depot);assert.equal(q.units.length,1);assert.ok(q.rows.some(r=>r.missing>0));assert.ok(q.rows.some(r=>r.stock>0));
 assert.equal(q.fresh+q.refit,c.gross(d));const n=c.funds,amount=c.bill(d);c.pay(d);assert.equal(n-c.funds,amount);assert.equal(c.depot.length,0);
 assert.equal(c.buy(new Vessel(d),1),'');q=purchaseItems(d,c.depot);assert.equal(q.fresh,0);assert.equal(c.gross(d),q.refit);assert.ok(costOf(d)>q.refit);
});

import {recordCard,keepCard,differences,type FlightCard} from '../src/sim/flightbook.ts';import {cardShelf} from '../src/ui/flightbook.ts';
test('任務卡只複製已飛到的真實船圖、同成果不重發，儲存底線後改目標不偷改母卡',()=>{
 const c=new Career(),w=newWorld(),ship=make('試行',[],['probe','tank1']);
 const v:FlightCard={id:'test1',ship,body:'near',origin:'pad',when:1,food:2,cargo:['raw'],reserve:100,steps:['離開','著陸'],kind:'land'};
 assert.ok(recordCard(c.journal,v));ship.name='修改後';assert.equal(recordCard(c.journal,v),false);assert.equal(keepCard(c.journal,v.id,-1),false);assert.ok(keepCard(c.journal,v.id,175));assert.equal(keepCard(c.journal,v.id,180),false);
 const card=c.journal.cards![0];assert.equal(card.ship.name,'試行');assert.equal(card.reserve,175);assert.deepEqual(differences(card,'near',w),[]);const diff=differences(card,'home',w);assert.ok(diff.length&&diff.length<=3);
 assert.equal(card.body,'near');assert.match(cardShelf(c.journal),/複製船圖/);assert.match(cardShelf(c.journal),/建材包/);
});

import {alertOf,eventWatch,respond} from '../src/sim/expedition.ts';
test('六種預告可拒絕；接受才有現地工作，錯誤天體或設備不通過，同類實測不重複領款',()=>{
 const w=newWorld(),c=new Career();w.seed=6;c.mine.sat=0;const v=new Vessel(make('測候',[],['probe','baro','rtg']));v.body=BODY.rust;v.phase='landed';v.charge=100;v.t=0;
 assert.ok(new Set(Array.from({length:6},(_,i)=>alertOf(w,i*90*DAY).event)).size===6);assert.equal(eventWatch(w,c,v,2),'');assert.ok(respond(c,w,0,0,'field'));
 const n=c.funds;v.body=NEAR;for(let i=0;i<10;i++)eventWatch(w,c,v,2);assert.equal(c.funds,n);
 v.body=BODY.rust;for(let i=0;i<10;i++)eventWatch(w,c,v,2);assert.equal(c.funds,n+35);assert.equal(alertOf(w,0).action,5);v.t=540*DAY;
 assert.ok(respond(c,w,v.t,6,'field'));for(let i=0;i<10;i++)eventWatch(w,c,v,2);assert.equal(c.funds,n+35);
 assert.ok(respond(c,w,630*DAY,7,'skip'));assert.equal(c.funds,n+35);
});

test('只接受實飛剩餘油量範圍內的減載，不把一張船圖的資格變成未知減油放行',()=>{
 const d=make('運補',[],['probe','tank1']),r=prove([],'a',d,20,0,3,0);
 const half=structuredClone(d);half.root!.kids[0].fl=.5;assert.ok(revisionGaps(r,half).length);
 const v=new Vessel(d);measureEnvelope(r,d,v.mass,v.fuel.reduce((a,n)=>a+n,0)*.4);assert.match(revisionGaps(r,half).join(),/燃料/);
 half.root!.kids[0].fl=.9;assert.equal(revisionGaps(r,half).length,0);assert.ok(adoptRevision(r,half));assert.equal(r.n,1);
});
