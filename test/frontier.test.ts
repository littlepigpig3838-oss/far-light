import test from 'node:test';
import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {BODY,DAY} from '../src/sim/bodies.ts';
import {Vessel} from '../src/sim/vessel.ts';
import {make} from '../src/sim/design.ts';
import {newPlant} from '../src/sim/plant.ts';
import {createTown} from '../src/sim/town.ts';
import type {Base} from '../src/sim/outpost.ts';
import type {Case} from '../src/sim/rescue.ts';
import {fields,fieldFor,fieldDirection,fieldDistance,fieldRadius,frontierForecast,frontierRates,fitFrontier,advanceFrontier,gearOf,availableJobs,startFrontierJob,skipFrontier,checkFrontierJob,type FrontierState} from '../src/sim/frontier.ts';
import {frontierPanel,frontierAction,frontierSite} from '../src/ui/frontier.ts';
const craft=(...ids:string[])=>new Vessel(make('實驗載具',[],['probe',...ids]));
const site=(body='near')=>{const f=fieldFor(body)!,b={id:'B<1',name:'舊科考站',body,dir:fieldDirection(f),air:f.region==='radiation',plant:newPlant(),log:[],town:createTown()} as unknown as Base&{frontier?:FrontierState};b.plant!.kg=[800,700,600];return b};
test('10 個測區都有兩個不同操作，湖標是實際水面、巨行星不要求地面降落',()=>{
 assert.equal(fields.length,10);for(const f of fields){assert.equal(new Set(f.strategies.map(s=>s.id)).size,2);assert.ok(fieldDistance(site(f.body))<1);assert.ok(f.result.length>0)}
 const lake=fieldDirection(fieldFor('veil')!);assert.ok(BODY.veil.height(new Vector3(...lake))<0);
 const gas=site('ring');assert.equal(fieldDistance(gas),0);gas.air=false;assert.equal(fieldDistance(gas),Infinity);
});
test('預報讀檔不重抽，受光與沙塵決定真實停工／加班時段',()=>{
 const M=[craft('bat','temp')],b=site('ember');const original=structuredClone(b);
 const a=frontierForecast(b.body,b.dir,0,17);assert.deepEqual(a,frontierForecast(original.body,original.dir,0,17));assert.equal(a.length,4);
 assert.equal(fitFrontier(b,M,'night'),'');const times=Array.from({length:36},(_,i)=>i*DAY);assert.ok(times.some(t=>frontierRates(b,t,17).extraction===0));assert.ok(times.some(t=>frontierRates(b,t,17).extraction===2));
 const dust=site('rust');assert.equal(fitFrontier(dust,M,'reserve'),'');const activity=Array.from({length:160},(_,i)=>frontierRates(dust,i*DAY,17).extraction);assert.ok(activity.includes(0)&&activity.includes(1.5));
});
test('新方案不影響舊檔，拒絕錯誤環境／缺件／缺料，切換再買不重扣',()=>{
 const b=site(),M=[craft('gpr','skinP','rtg')];const stock=structuredClone(b.plant!.kg);assert.equal(frontierRates(b,0,4).generator,0);assert.equal(b.frontier,undefined);
 assert.match(fitFrontier(b,[craft()],'ridge'),/太陽能板/);assert.match(fitFrontier(b,M,'nope'),/不適用/);assert.deepEqual(b.plant!.kg,stock);
 assert.equal(fitFrontier(b,M,'isotope'),'');assert.deepEqual(b.plant!.kg,[705,590,535]);assert.equal(frontierRates(b,0,4).generator,.28);
 assert.equal(fitFrontier(b,M,'ridge'),'');const paid=[...b.plant!.kg];assert.equal(fitFrontier(b,[],'isotope'),'');assert.deepEqual(b.plant!.kg,paid);
 const poor=site();poor.plant!.kg=[4,4,4];assert.match(fitFrontier(poor,M,'ridge'),/不足/);assert.equal(poor.frontier,undefined);
});
test('工作須有供電、實際勘測儀器與測區；分段存讀與完整一天同一結果，成果不重複',()=>{
 const b=site(),M=[craft('gpr','rtg')];assert.equal(fitFrontier(b,M,'isotope'),'');
 assert.ok(gearOf(M).has('radar'));const orig=structuredClone(b);
 advanceFrontier(b,M,DAY,false,DAY/2,77);advanceFrontier(b,[craft()],DAY,true,DAY/2,77);assert.equal(b.frontier?.research,0);
 b.dir=[1,0,0];assert.ok(fieldDistance(b)>fieldRadius(b.body));advanceFrontier(b,M,DAY,true,DAY/2,77);assert.equal(b.frontier?.research,0);b.dir=fieldDirection(fieldFor(b.body)!);
 advanceFrontier(b,M,DAY,true,DAY/2,77);advanceFrontier(orig,M,DAY/2,true,DAY/4,77);const reload=structuredClone(orig);advanceFrontier(reload,M,DAY/2,true,DAY*3/4,77);
 assert.deepEqual(b.frontier,reload.frontier);assert.deepEqual(b.log,reload.log);assert.equal(b.frontier?.discovery?.at,DAY);
 advanceFrontier(b,M,DAY,true,DAY*1.5,77);assert.equal(b.log.length,1);assert.ok(frontierRates(b,DAY,77).labRate>1);
});
test('限重補給只接受實際到站單班重量，簽約時既有物資不算；取消不扣錢，可另選',()=>{
 const b=site(),M=[craft('rtg')],p=b.plant!;assert.ok(!availableJobs(b,M,[]).includes('light'));p.receivedFrom={A:{n:2,kg:500,at:0}};
 assert.equal(startFrontierJob(b,M,[],'light',10),'');assert.equal(checkFrontierJob(b,12),false);p.receivedFrom.A={n:3,kg:799,at:16};assert.equal(checkFrontierJob(b,16),false);
 p.receivedFrom.B={n:1,kg:240,at:20};assert.equal(checkFrontierJob(b,20),true);const copy=structuredClone(b);assert.equal(checkFrontierJob(copy,21),false);assert.ok(!availableJobs(copy,M,[]).includes('light'));
 assert.equal(startFrontierJob(copy,M,[],'reroute',30),'');copy.plant!.receivedFrom!.A={n:4,kg:850,at:40};assert.equal(checkFrontierJob(copy,40),false);
 copy.plant!.receivedFrom!.B={n:2,kg:245,at:50};assert.equal(checkFrontierJob(copy,50),true);const stock=[...copy.plant!.kg];skipFrontier(copy);assert.deepEqual(stock,copy.plant!.kg);
});
test('聯合施工要有新完工建物與接受後的新實收材料，救援案必須本天體且實際回家',()=>{
 const b=site(),M=[new Vessel(make('救援',[],['pod']))];b.plant!.receivedFrom={A:{n:1,kg:2,at:0}};
 assert.equal(startFrontierJob(b,M,[],'build',5),'');b.town!.lots.push({id:9,k:2,x:4,z:4,r:0,left:3});b.plant!.receivedFrom.A={n:2,kg:9,at:7};assert.equal(checkFrontierJob(b,7),false);
 b.town!.lots.at(-1)!.left=0;assert.equal(checkFrontierJob(b,9),true);
 const c={id:'R1',body:'near',state:'help',back:[]} as unknown as Case;assert.equal(startFrontierJob(b,M,[c],'rescue',10),'');assert.equal(checkFrontierJob(b,12,[c]),false);c.state='safe';c.back=['rescued'];assert.equal(checkFrontierJob(b,13,[c]),true);
});
test('介面可實際購買方案、顯示四日預警與下個測區，站名不注入 DOM',()=>{
 const b=site('rust'),M=[craft('skinP','temp')];const html=frontierPanel(b,M,0,93);assert.match(html,/frontierFit:B&#60;1:cover/);assert.match(frontierSite(b.body,b.dir,0,93),/\+3 日/);assert.equal(frontierAction(b,M,'frontierFit','cover',0,93),'');assert.match(frontierPanel(b,M,0,93),/使用中/);
});

test('後續委託有沿用與改裝兩條：接案前時間不計，增裝指定實體後才接受資料',()=>{
 const b=site(),M=[craft('rtg')];fitFrontier(b,M,'isotope');b.frontier!.receipts.build=DAY;
 assert.deepEqual(availableJobs(b,M,[]).slice(0,2),['follow','refit']);assert.equal(startFrontierJob(b,M,[],'refit',4*DAY),'');assert.equal(b.frontier!.job!.nextGear,'radar');
 advanceFrontier(b,[craft('gpr')],DAY,true,3*DAY,5);assert.equal(b.frontier!.job!.progress,0);
 advanceFrontier(b,M,DAY,true,5*DAY,5);assert.equal(b.frontier!.job!.progress,0);
 advanceFrontier(b,[craft('gpr')],DAY/2,true,6*DAY,5);assert.ok(b.frontier!.receipts.refit);assert.equal(startFrontierJob(b,M,[],'follow',7*DAY),'');
 advanceFrontier(b,M,DAY/4,true,7*DAY+DAY/8,5);assert.ok(b.frontier!.receipts.follow);
});
test('站點未先購買時段不回溯入帳，舊檔重開不重領',()=>{
 const b=site(),M=[craft('rtg','gpr')];fitFrontier(b,M,'isotope',2*DAY);
 assert.equal(frontierRates(b,DAY,0).generator,0);advanceFrontier(b,M,DAY,true,DAY/2,0);assert.equal(b.frontier!.research,0);
 advanceFrontier(b,M,DAY,true,2*DAY,0);assert.ok(Math.abs(b.frontier!.research-DAY/2)<1e-6);
});
import {found, run as runStation} from '../src/sim/outpost.ts';
test('實際外站入口：同船與同時段改裝冰芯套後，多採相應質量且逐秒入庫，不預發資源',()=>{
 function run(fitted:boolean){
 const v=craft('mine','batL','rtg');v.body=BODY.rime;v.phase='landed';v.r.set(v.body.radius,0,0);
 const b=found([],v,0);b.dir=fieldDirection(fieldFor(b.body)!);b.plant=newPlant();b.plant.kg=[400,400,400];b.e=1;
 if(fitted)assert.equal(fitFrontier(b,[v],'auger',0),'');assert.equal(b.ore,0);runStation(b,[v],10,4);return b}
 const bare=run(false),fit=run(true);assert.ok((bare.mined??0)>0);assert.ok(Math.abs(fit.mined! / bare.mined!-1.38)<1e-7);assert.ok(Math.abs(fit.ore-fit.mined!)<1e-7);
});
