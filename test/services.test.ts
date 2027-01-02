import test from 'node:test';
import assert from 'node:assert/strict';
import {bookService,quoteService,prepareService,settleService,stopService,terms} from '../src/sim/services.ts';
import {createTown,population,roomReport,step,type Town} from '../src/sim/town.ts';
import {Career} from '../src/sim/career.ts';
import {newWorld,loadWorld} from '../src/sim/world.ts';
import type {Base} from '../src/sim/outpost.ts';
import {servicesPage} from '../src/ui/services.ts';
function station(id:string){
 const t=createTown(),kg=[0,0,0];t.sun=6;t.food=30;
 t.cats=[{name:'醫師',role:3,id:1},{name:'研究員',role:1,id:2},{name:'教師',role:5,id:3},{name:'導覽員',role:8,id:4}];
 const add=(k:number,n:number)=>{for(let i=0;i<n;i++)t.lots.push({x:4*t.lots.length,z:0,r:0,k,left:0,id:t.lots.length});};
 add(13,64);add(2,20);add(3,15);add(10,8);add(5,1);add(8,1);add(18,1);add(19,1);
 return {b:{name:id,id,body:'near',air:false,town:t,dir:[1,0,0],plant:{kg,mode:0,made:0}} as Base,t,kg};
}
test('全球共用有限名額，同時拆約和讀檔不刷新；現金預留不動用',()=>{
 const w=newWorld(),c=new Career(),{b:a}=station('a'),{b}=station('b');w.bases=[a,b];c.funds=800;
 c.returnReserve=780;assert.match(bookService(w,a,c,'rescue',3,1),/現金/);assert.equal(c.funds,800);c.returnReserve=0;c.lifeReserve=0;
 assert.equal(bookService(w,a,c,'rescue',3,1),'');assert.equal(c.funds,760);assert.equal(roomReport(a.town!,[6]).committed,3);
 assert.match(bookService(w,a,c,'rescue',1,1),/已有/);assert.match(bookService(w,b,c,'rescue',4,1),/市場/);
 assert.equal(bookService(w,b,c,'rescue',3,1),'');const w2=loadWorld(JSON.parse(JSON.stringify(w)));assert.equal(quoteService(w2,w2.bases[0],'rescue',1)!.left,0);
 assert.match(servicesPage(w2,()=>[6]),/已收 0／合約最多/);
});
test('真實接送、供應、連續服務、期滿後不續約；重複呼叫不重收',()=>{
 const w=newWorld(),c=new Career(),{b,t,kg}=station('c');w.bases=[b];c.funds=1000;
 const start=c.funds,q=quoteService(w,b,'rescue',2)!;assert.equal(q.error,'');assert.equal(bookService(w,b,c,'rescue',2,0),'');
 const n=t.cats.length,foodBefore=t.yield;let total=0;
 for(let day=1;day<=13;day++){prepareService(t,day);if(day===3)assert.equal(population(t),n+2);
 step(t,kg);total+=settleService(t,c,day);assert.equal(settleService(t,c,day),0);}
 assert.equal(total,q.cap);assert.equal(c.funds,start-q.fare+q.cap);assert.equal(population(t),n);assert.equal(t.service,undefined);
 assert.equal(t.serviceHistory![0].served,7);assert.equal(t.serviceHistory!.length,1);assert.ok(t.yield>foodBefore);
 for(let i=14;i<32;i++)assert.equal(settleService(t,c,i),0);
});
test('停供會減少實收；可早退、不能領未做的工作或刷新名額',()=>{
 const w=newWorld(),c=new Career(),{b,t,kg}=station('d');w.bases=[b];c.funds=1000;
 assert.equal(bookService(w,b,c,'lab',1,0),'');prepareService(t,3);step(t,kg);const arrival=settleService(t,c,3);
 t.cats=t.cats.filter(a=>a.role!==1);for(let d=4;d<10;d++){step(t,kg);assert.equal(settleService(t,c,d),0);}
 assert.ok(stopService(t,10));assert.equal(stopService(t,10),false);settleService(t,c,13);
 assert.equal(t.serviceHistory![0].paid,arrival);assert.equal(t.serviceHistory![0].served,1);assert.ok(t.serviceHistory![0].early);
 assert.equal(quoteService(w,b,'lab',1)!.left,terms.lab.seats-1);assert.match(quoteService(w,b,'lab',1)!.error,/在職/);
});
test('失去床位的接駁留在航班，未入住不消耗口糧、不收訂金',()=>{
 const w=newWorld(),c=new Career(),{b,t}=station('e');c.funds=1000;assert.equal(bookService(w,b,c,'tour',2,0),'');
 t.lots=t.lots.filter(l=>l.k!==2);prepareService(t,4);assert.equal(t.service!.phase,'way');assert.equal(population(t),4);assert.equal(settleService(t,c,4),0);
});

import {shortStayRoom} from '../src/sim/town.ts';
test('短住可用已備糧，不當永久居民；確認到貨按日入庫，不把預約先當現糧',()=>{
 const t=createTown();t.lots.push({id:1,k:2,x:4,z:0,r:0,left:0},{id:2,k:13,x:-4,z:0,r:0,left:0});t.food=18;const raw=JSON.stringify(t);
 assert.equal(roomReport(t,[0]).remaining,0);assert.equal(shortStayRoom(t,20,10,[0]),1);assert.equal(JSON.stringify(t),raw);t.flight={kind:2,left:3};t.food=8;
 assert.equal(shortStayRoom(t,20,10,[0]),2);t.flight.left=15;assert.equal(shortStayRoom(t,20,10,[0]),0);
});

import {admit,departure,decline,landPassengers,shortlist} from '../src/sim/migration.ts';
test('常駐名額跨站唯一、部分錄取先保留床位、到達才加入人口及上工',()=>{
 const w=newWorld(),c=new Career(),{b:a,t}=station('first'),{b}=station('next');w.bases=[a,b];c.funds=800;const day=10,n=t.cats.length,free=roomReport(t,[6]).remaining;
 const first=shortlist(w,a,1)[0];assert.ok(first);assert.ok(shortlist(w,b,1).some(p=>p.id===first.id));
 assert.equal(admit(w,a,c,1,2,true,day,[6]),'');assert.equal(t.cats.length,n);assert.equal(roomReport(t,[6]).remaining,free-2);assert.equal(c.funds,756);assert.ok(!shortlist(w,b,1).some(p=>p.id===first.id));
 const id=shortlist(w,b,1)[0]?.id;if(id){assert.ok(decline(w,b,1));assert.ok(!shortlist(w,b,1).some(p=>p.id===id));}
 const saved=loadWorld(JSON.parse(JSON.stringify(w)));const base=saved.bases[0],town=base.town!;landPassengers(saved,base,12);assert.equal(town.cats.length,n);
 landPassengers(saved,base,13);landPassengers(saved,base,13);assert.equal(town.cats.length,n+2);assert.equal(town.cats.filter(a=>a.applicant===first.id).length,1);const person=town.cats.find(a=>a.applicant===first.id)!;
 const old=saved.people.length;assert.equal(departure(saved,base,c,person.id,'cadet',13),'');assert.equal(c.funds,741);assert.equal(town.cats.length,n+1);assert.equal(saved.people.length,old);
 landPassengers(saved,base,16);landPassengers(saved,base,20);assert.equal(saved.people.length,old+1);assert.equal(saved.people.at(-1)?.name,person.name);
});
test('容量不足可等、已購接駁不讓超額或動用返航款，沒有居民的舊站不自動報名',()=>{
 const w=newWorld(),c=new Career(),{b,t}=station('hold');w.bases=[b];c.funds=60;c.returnReserve=55;assert.match(admit(w,b,c,1,1,false,0,[6]),/預留/);assert.equal(t.transfers,undefined);
 c.funds=500;assert.equal(admit(w,b,c,1,1,false,0,[6]),'');const n=t.cats.length,homes=t.lots.filter(l=>l.k===2);t.lots=t.lots.filter(l=>l.k!==2);landPassengers(w,b,4);assert.equal(t.cats.length,n);assert.equal(t.transfers?.length,1);
 t.lots.push(...homes);landPassengers(w,b,5);assert.equal(t.cats.length,n+1);assert.equal(t.transfers,undefined);
});

import {stopReasons,preserve,reopen} from '../src/sim/preserve.ts';
test('撤站先撤人、改送貨物，封存不吞原料／設備，重新啟用不重發',()=>{
 const w=newWorld(),{b:a,t}=station('b4'),{b}=station('b7');a.log=[];b.log=[];w.bases=[a,b];
 assert.match(preserve(w,a,[],0,'cold'),/撤離/);t.cats=[];t.transfers=[{id:'P1',kind:'in',due:4,pax:[],fare:12}];assert.match(stopReasons(w,a,[],0).join(),/在途/);delete t.transfers;
 a.plant!.cargo={from:'舊站',kg:[50,0,0],depart:0,due:3};assert.match(preserve(w,a,[],0,'cold'),/貨物/);delete a.plant!.cargo;
 a.plant!.kg=[15,25,35];b.plant!.auto={to:a.id,body:a.body,keep:10,every:1,next:0,why:'運轉',min:1};const lots=t.lots.length;
 assert.equal(preserve(w,a,[],1,'retired'),'');assert.ok(!w.bases.includes(a));assert.equal(w.heritage![0].site.plant!.kg[1],25);assert.equal(b.plant!.auto,undefined);assert.equal(w.baseNo,4);
 const resume=loadWorld(JSON.parse(JSON.stringify(w)));assert.ok(reopen(resume,a.id,999));assert.equal(reopen(resume,a.id,999),false);const v=resume.bases.find(q=>q.id===a.id)!;assert.deepEqual(v.plant!.kg,[15,25,35]);assert.equal(v.town!.lots.length,lots);assert.equal(v.t,999);assert.equal(resume.siteHistory!.length,1);
});

import {secondLife,progressLegacy} from '../src/sim/secondlife.ts';import {pinPlace,evaluatePin,attachSurvey} from '../src/sim/landingbook.ts';import {Knowledge} from '../src/sim/knowledge.ts';
test('舊址觀測五日才匯出測點；交班需真實接駁到站，同日重跑不新增成果',()=>{
 const w=newWorld(),c=new Career(),{b:a}=station('obs'),{b}=station('handover');c.funds=1000;a.log=[];b.log=[];a.ore=.42;b.ore=.3;w.bases=[a,b];
 assert.equal(secondLife(w,a,c,'observe',0,[6]),'');for(let day=1;day<=4;day++){progressLegacy(w,a,day);progressLegacy(w,a,day);}assert.equal(w.surveys.length,0);progressLegacy(w,a,5);progressLegacy(w,a,5);assert.equal(w.surveys.length,1);assert.equal(a.legacy?.complete,5);
 assert.equal(secondLife(w,b,c,'handover',0,[6]),'');progressLegacy(w,b,2);assert.equal(b.legacy?.complete,undefined);landPassengers(w,b,3);progressLegacy(w,b,3);assert.equal(b.legacy?.complete,3);assert.match(secondLife(w,b,c,'observe',4,[6]),/已選/);
 const k=new Knowledge();assert.ok(pinPlace(w,'near','equator',0));assert.ok(pinPlace(w,'near','s0',1));assert.match(evaluatePin(w,w.pins![0],k,0).slope,/0–90/);assert.match(evaluatePin(w,w.pins![1],k,0).slope,/實測/);delete a.planned;assert.ok(attachSurvey(w,a));assert.equal(a.planned?.ice,.42);a.dir=[-1,0,0];assert.ok(!attachSurvey(w,a));assert.equal(w.surveys.length,1);
});

import {tourOffer,setTour,networkAwards} from '../src/sim/services.ts';
import {DAY} from '../src/sim/bodies.ts';
test('觀光價格、真實活動場所、有限同天體需求與出發成本；原條件不產生常態收入',()=>{
 const w=newWorld(),c=new Career(),{b,t}=station('itinerary');w.bases=[b];c.funds=1000;assert.ok(setTour(t,'archive',0));
 const cheap=tourOffer(w,b);assert.ok(setTour(t,'archive',2));const high=tourOffer(w,b);assert.ok(high.ticket>cheap.ticket&&high.seats<cheap.seats);
 const q=quoteService(w,b,'tour',2)!;const save=c.funds;assert.equal(bookService(w,b,c,'tour',2,0),'');assert.equal(c.funds,save-q.charter-q.activityFee);
 assert.equal(w.done[high.slot],2);assert.equal(t.service!.itinerary,'archive');assert.ok(!setTour(t,'garden',0));prepareService(t,3);t.cats=t.cats.filter(p=>p.role!==1);
 for(let d=3;d<=13;d++)settleService(t,c,d,w);assert.equal(t.service!.fed,0);
});
test('三站供糧以日期和實收量認證；重讀不重發、過期或只有在途不算',()=>{
 const w=newWorld(),src=JSON.stringify(['near','farm']);for(let i=0;i<3;i++){const {b}=station('dest'+i);b.body=['near','rust','ice'][i];b.plant!.goodsReceipts={[src]:{at:50*DAY,foodAt:(i?50:10)*DAY,food:10,ice:0,fuel:0}};w.bases.push(b);}
 assert.equal(networkAwards(w,50*DAY).three,false);w.bases[0].plant!.goodsReceipts![src].foodAt=50*DAY;assert.deepEqual(networkAwards(w,50*DAY),{three:true,mutual:true});assert.equal(networkAwards(w,100*DAY).three,true);assert.equal(w.done['network:three'],50*DAY);
});
