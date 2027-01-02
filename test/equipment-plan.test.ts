import {makeRefinery} from '../src/sim/refinery.ts';
import {test} from 'node:test';import assert from 'node:assert/strict';
import {Vector3} from 'three';
import {make} from '../src/sim/design.ts';import {Vessel} from '../src/sim/vessel.ts';
import {NEAR,DAY} from '../src/sim/bodies.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';
import {found,link,fuelIn,pour,reachTo} from '../src/sim/outpost.ts';import {createTown,door} from '../src/sim/town.ts';
import {holds,loadPack,unloadPacks} from '../src/sim/payload.ts';import {pack,unpack} from '../src/sim/fleet.ts';
import {assignedOrder,openOrder,unloadForOrder,dispatchRecovery,cancelRecovery,advanceRecovery,packingPlan,departureWarnings,setFuelPolicy,protectedFuel,exportableFuel,fillFromStation,fuelQuote} from '../src/sim/equipment-plan.ts';
const ship=(name:string,parts:string[]=['probe','fieldPod'])=>new Vessel(make(name,[],parts));
const position=(v:Vessel,metres=0)=>{v.body=NEAR;v.phase='landed';v.r.set(1,0,0).applyAxisAngle(new Vector3(0,1,0),v.spinAngle+metres/NEAR.radius).multiplyScalar(NEAR.radius);return v;};
const site=()=>{const w=newWorld(),rv=position(ship('地面車庫',['probe','tank2'])),b=found(w.bases,rv,0);b.town=createTown();b.town.lots.push({id:1,k:14,x:3,z:0,r:0,left:0});return {w,b,rv};};
const clone=(v:Vessel)=>unpack(pack(v.design.name,v.design,v));
test('分班工程只登記真正卸下貨物；重讀不重複，已用掉之物不冒充現存庫存',()=>{
 const {w,b,rv}=site(),v=ship('第一班');const o=openOrder(w,v,b,b.body);assert.equal(loadPack(v,'tank'), '');assert.equal(loadPack(v,'ramp'),'');position(v);
 assert.ok(unloadForOrder(w,v,b));link(b,[rv],v);assert.equal(unloadForOrder(w,v,b),'');assert.equal(o.legs,1);assert.equal(o.delivered.tank,1);
 const w2=loadWorld(JSON.parse(JSON.stringify(w))),q=ship('第二班');assert.equal(openOrder(w2,q,w2.bases[0],b.body).id,o.id);loadPack(q,'well');position(q);link(w2.bases[0],[],q);
 assert.equal(unloadForOrder(w2,q,w2.bases[0]),'');assert.ok(unloadForOrder(w2,q,w2.bases[0]));assert.deepEqual(assignedOrder(w2,clone(q))!.delivered,{tank:1,ramp:1,well:1});
 const v2=ship('第三班');assert.equal(packingPlan(v2,w2.bases[0],[]).rows.find(x=>x.key==='tank')!.local,1);
 w2.bases[0].town!.prefabs![16]=0;assert.equal(packingPlan(v2,w2.bases[0],[]).rows.find(x=>x.key==='tank')!.missing,1);
});
test('500 公尺落偏：不准瞬間卸貨，實際車往返兩腿、在途存讀、滿倉等待都不複製',()=>{
 const {w,b,rv}=site(),v=ship('落偏'),o=openOrder(w,v,b,b.body);
 loadPack(v,'raw');loadPack(v,'marker');position(v,500);assert.ok(Math.abs(reachTo(b,v)-500)<1e-4);
 v.feats.add('base:'+b.id);assert.ok(unloadPacks(v,b));assert.equal(dispatchRecovery(b,v,[rv,v],0,true,o.id),'');assert.ok(dispatchRecovery(b,v,[rv],1,true));
 assert.equal(advanceRecovery(b,[v,rv],249,false,w),false);assert.equal(holds(v)[0].kg,566);
 assert.equal(advanceRecovery(b,[v,rv],251,false,w),true);assert.equal(holds(v)[0].kg,0);assert.equal(b.pickup!.cargo.length,2);assert.equal(b.plant,undefined);
 const w2=loadWorld(JSON.parse(JSON.stringify(w))),bb=w2.bases[0];bb.plant={mode:0,kg:[60000,0,0],made:0};
 assert.equal(cancelRecovery(bb,[v,rv]),false);advanceRecovery(bb,[clone(v),rv],501,false,w2);
 assert.equal(bb.pickup!.state,'waiting');assert.equal(bb.fieldTools?.marker,1);assert.deepEqual(bb.plant.kg,[60000,0,0]);
 bb.plant.kg=[0,0,0];assert.equal(advanceRecovery(bb,[v,rv],550,false,w2),true);assert.equal(bb.pickup,undefined);assert.deepEqual(bb.plant.kg,[400,100,50]);assert.equal(advanceRecovery(bb,[v,rv],650,true,w2),false);assert.deepEqual(w2.fieldOrders![0].delivered,{marker:1,raw:1});
});
test('斷訊新調度不會偷跑：可取消、可過期；現場已移位不跨距離拉貨',()=>{
 const {b,rv}=site(),v=ship('落偏');loadPack(v,'raw');loadPack(v,'sling');position(v,500);
 assert.equal(dispatchRecovery(b,v,[rv],10,false),'');advanceRecovery(b,[v,rv],500,false);assert.equal(b.pickup!.state,'queued');assert.equal(cancelRecovery(b,[v]),true);
 assert.equal(dispatchRecovery(b,v,[rv],1000,false),'');advanceRecovery(b,[v,rv],1000+DAY+10,true);assert.equal(b.pickup,undefined);assert.equal(holds(v)[0].kg,578);
 dispatchRecovery(b,v,[rv],2*DAY,false);advanceRecovery(b,[v,rv],2*DAY+150,true);assert.equal(b.pickup!.state,'out');position(v,900);
 advanceRecovery(b,[v,rv],2*DAY+1000,true);assert.equal(b.pickup,undefined);assert.equal(holds(v)[0].kg,578);
});
test('本船返航與任務保留額合併計算，不動用別船底線、不替固態與單推進劑加油',()=>{
 const {b,rv}=site(),v=position(ship('受油船',['probe','tank2','mono']));link(b,[rv],v);pour(v,-800);const mono=v.mono;
 assert.ok(setFuelPolicy(rv,500,100));assert.equal(exportableFuel(rv),200);assert.equal(protectedFuel(clone(rv)),600);
 assert.equal(setFuelPolicy(rv,NaN,80),false);assert.equal(fillFromStation(b,[rv,v],v,750,true),0);
 assert.equal(fillFromStation(b,[rv,rv,v],v,750),200);assert.equal(fuelIn(rv),600);assert.equal(fuelIn(v),200);assert.equal(v.mono,mono);assert.equal(fillFromStation(b,[rv,v],v,900),0);
 const other=position(ship('單推進劑',['probe','mono']));assert.equal(fillFromStation(b,[rv],other,500),0);assert.equal(fuelIn(other),0);assert.equal(b.gave,200);
 assert.ok(setFuelPolicy(v,700,200));assert.equal(fuelQuote(b,[v,rv],v).oversize,100);assert.equal(fuelQuote(b,[v,rv],v).gap,700);
});
test('在站製成且實際接管的油才可加注；空槽、遠處與空中均無流量',()=>{
 const {b,rv}=site(),v=position(ship('遠征',['probe','tank2']));pour(v,-800);b.town!.lots.push({id:9,k:16,x:0,z:0,r:0,left:0,fuel:300});
 b.town!.fuelLines=[door(b.town!.lots[0])];assert.equal(fillFromStation(b,[rv],v,250,true),250);assert.equal(fuelIn(v),250);assert.equal(b.town!.lots.at(-1)!.fuel,50);
 position(v,500);assert.equal(fillFromStation(b,[rv],v,500,true),0);position(v);v.phase='fly';assert.equal(fillFromStation(b,[rv],v,500,true),0);
});
test('離站預演不執行拆站：獨立地面資產保留，留站設備計入損失結果',()=>{
 const {b,rv}=site(),v=position(ship('研究站',['probe','labM','tank2']));link(b,[rv],v);
 const saved=JSON.stringify(b),warnings=departureWarnings(b,[v],v);assert.ok(warnings.some(x=>x.includes('最後一艘')));assert.ok(warnings.some(x=>x.includes('研究停機')));assert.equal(JSON.stringify(b),saved);
 assert.ok(!departureWarnings(b,[rv,v],v).some(x=>x.includes('最後一艘')));
});
test('工程就緒取決於實體裝備；尺寸重心數量為有限值，缺件不阻止裝載其他貨物',()=>{
 const {b,rv}=site(),v=ship('打包');const p=packingPlan(v,b,[rv]);assert.equal(p.ready,false);assert.ok(p.rows.find(r=>r.key==='rack')?.missing);
 const w={funds:1000};assert.equal(loadPack(v,'electrolyser',w),'');assert.equal(packingPlan(v,b,[]).rows.find(r=>r.key==='electrolyser')!.missing,0);
 assert.equal(holds(v)[0].kg,1020);assert.equal(w.funds,882);assert.ok(loadPack(v,'tank',w));assert.equal(w.funds,882);
 assert.ok(packingPlan(v,b,[rv]).podReports.every(h=>Number.isFinite(h.door)&&h.clear));
});

import {join,pair} from '../src/sim/dock.ts';
import {equipmentDesk} from '../src/ui/equipment-plan.ts';
import {undockWarnings} from '../src/sim/equipment-plan.ts';
import {place,equip,owned} from '../src/sim/town.ts';
test('重件需已接實際工具，坡道可共享；線材可直接鋪設，預製槽實際施工且不重扣材料',()=>{
 const {b,rv}=site(),freight=ship('重件'),tool=ship('坡道');
 assert.equal(loadPack(freight,'tank'),'');position(freight);link(b,[rv],freight);assert.ok(unloadPacks(freight,b));assert.equal(holds(freight)[0].kg,640);
 loadPack(tool,'ramp');loadPack(tool,'network');position(tool);link(b,[rv,freight],tool);assert.equal(unloadPacks(tool,b),'');
 assert.equal(unloadPacks(freight,b),'');assert.equal(b.town!.prefabs![16],1);assert.equal(b.fieldTools?.ramp,1);
 const t=b.town!,kg=[0,0,0];t.study=1;assert.equal(owned(t,'fuelLines'),8);assert.equal(equip(t,kg,[{x:0,z:4},{x:1,z:4}],'fuelLines'),'');assert.deepEqual(kg,[0,0,0]);
 assert.equal(place(t,kg,{id:-1,k:16,r:0,x:8,z:0,left:0}),'');assert.equal(t.prefabs![16],0);assert.ok(t.lots.some(l=>l.k===16&&l.prefab));assert.deepEqual(kg,[0,0,0]);
});
test('拆卸貨架改變救援車實載上限，未裝貨架不得遠距搬動 1020 kg 電解站',()=>{
 const {b,rv}=site(),s=ship('吊運',['probe','winch','fieldPod']);loadPack(s,'electrolyser');position(s,500);
 dispatchRecovery(b,s,[rv],0,true);advanceRecovery(b,[rv,s],550,true);assert.equal(b.pickup,undefined);assert.equal(holds(s)[0].kg,1020);
 const helper=ship('裝架');loadPack(helper,'rack');position(helper);link(b,[rv],helper);unloadPacks(helper,b);
 dispatchRecovery(b,s,[rv],600,true);advanceRecovery(b,[rv,s],1200,true);assert.equal(holds(s)[0].kg,0);assert.equal(b.town!.prefabs![15],1);
});
test('解除對接預演採用真實拆段與留站歸屬，不更動船、組員或燃料',()=>{
 const a=new Vessel(make('主站',['dock'],['probe','labM','tank2'])),d=new Vessel(make('運補艙',['dock'],['probe','tank1']));
 a.body=d.body=NEAR;a.phase=d.phase='fly';const j=join(a,d,pair(a,d)!);const w=newWorld(),b=found(w.bases,j,0);b.air=true;
 const before=JSON.stringify(pack('預演',j.design,j));const msg=undockWarnings(b,[j],j);assert.ok(msg.some(x=>x.includes('1,200')||x.includes('1200 → 800 kg')));assert.ok(msg.every(x=>!x.includes('最後一艘')));
 assert.equal(JSON.stringify(pack('預演',j.design,j)),before);assert.ok(j.joints.length);
});
test('工程手冊：開首座工程、數值保留、重開讀取同一編號並拒絕無效數值',()=>{
 const v=ship('手冊'),w=newWorld();let title='',body='',click:(id:string,el:HTMLElement)=>void=()=>{},count=0;
 equipmentDesk({w,v,base:null,ships:[v],now:0,online:true,ask:(t,b,_opts,fn)=>{title=t;body=b;click=fn;},notify:()=>{},save:()=>count++});
 click('assign',{} as HTMLElement);assert.match(title,/工地/);click('body:'+NEAR.id,{} as HTMLElement);assert.match(body,/工程 #1/);
 click('policy',{} as HTMLElement);click('apply',{querySelector:(s:string)=>({valueAsNumber:s.includes('home')?500:100})} as unknown as HTMLElement);
 assert.equal(protectedFuel(v),600);click('policy',{} as HTMLElement);click('apply',{querySelector:()=>({valueAsNumber:NaN})} as unknown as HTMLElement);assert.equal(protectedFuel(v),600);assert.equal(count,2);
});

import {autoLines,step,availableFuel} from '../src/sim/town.ts';
test('實際地面電解產油、液體加注、無人船使用當地燃料起飛；停站實物仍存在',()=>{
 const v=ship('原地出發',['probe','tank1','spike']);const dir=new Vector3(Math.sqrt(1-.9**2),.9,0);v.body=NEAR;v.phase='landed';v.restDir.copy(dir);v.restR=NEAR.radius+NEAR.height(dir)+4;
 v.restQ.setFromUnitVectors(new Vector3(0,1,0),dir);v.board([]);v.advance(.000001);const w=newWorld(),b=found(w.bases,v,v.t);b.town=createTown();
 const t=b.town,kg=[30000,15000,10000];t.sun=14;t.study=1;t.water=1000;
 for(const [k,x,z] of [[1,-4,0],[3,0,-4],[16,0,4],[15,4,0]]){assert.equal(place(t,kg,{k,x,z,r:0,left:0,id:-1}),'');t.lots.at(-1)!.left=0;}
 equip(t,kg,autoLines(t,'fuelLines'),'fuelLines');assert.equal(availableFuel(t),0);step(t,kg);assert.equal(availableFuel(t),150);
 pour(v,-fuelIn(v));setFuelPolicy(v,80,20);assert.equal(fillFromStation(b,[v],v,fuelQuote(b,[v],v).gap,true),100);assert.equal(availableFuel(t),50);
 const before=JSON.stringify(b.town);v.next();v.throttle=1;v.advance(.45);assert.equal(v.phase,'fly');v.advance(.1);assert.ok(fuelIn(v)<100&&fuelIn(v)>0);assert.equal(JSON.stringify(b.town),before);
});

test('不同船的返航／任務保留掛在真實主控艙：同名、對接編號改寫、存讀與分離各自保存',()=>{
 const a=new Vessel(make('雙子',['dock'],['probe','tank2'])),d=new Vessel(make('雙子',['dock'],['probe','tank1']));
 setFuelPolicy(a,400,80);setFuelPolicy(d,120,30);a.phase=d.phase='fly';
 const j=join(a,d,pair(a,d)!);assert.equal(protectedFuel(j),630);assert.equal(exportableFuel(j),570);
 const restored=clone(j);restored.undock();assert.equal(protectedFuel(restored),480);assert.equal(exportableFuel(restored),320);
 assert.equal(protectedFuel(restored.forks[0]),150);assert.equal(exportableFuel(restored.forks[0]),250);
});

test('異地貨物同守六十噸倉：預製件、在製品、實物原料無法各自再佔同一格',()=>{
 const {b,rv}=site(),cargo=ship('物料交付');loadPack(cargo,'sun');loadPack(cargo,'raw');position(cargo);link(b,[rv],cargo);
 b.plant={mode:0,kg:[59400,0,0],made:0};
 assert.equal(unloadPacks(cargo,b),'');assert.equal(b.town!.prefabs![1],1);assert.equal(holds(cargo)[0].kg,550);
 assert.ok(unloadPacks(cargo,b));b.town!.refinery=makeRefinery();b.town!.refinery.ore[0]=220;
 b.plant.kg[0]-=200;assert.ok(unloadPacks(cargo,b));assert.equal(holds(cargo)[0].kg,550);
 b.plant.kg[0]-=200;assert.equal(unloadPacks(cargo,b),'');assert.equal(holds(cargo)[0].kg,0);assert.deepEqual(b.plant.kg,[59400,100,50]);
});



import {spareJobs,replaceFieldPart,packs} from '../src/sim/payload.ts';
import {price} from '../src/sim/career.ts';import {PART} from '../src/sim/parts.ts';
test('01 外站精確換件：兩片折損同型板只能換一片；船貨與地庫逐件守恆、收據、存讀',()=>{
 const {b,rv}=site(),d=make('單件工位',['chute'],[['probe',{p:'panelL',n:2,a:0},{p:'legL',n:1,a:1.5}],'fieldPod']),v=new Vessel(d);
 const wallet={funds:100,tech:new Set(['power1','rocket2','land2']),books:undefined as import('../src/sim/treasury.ts').Books|undefined};
 assert.equal(loadPack(v,'sparePanel',wallet),'');assert.equal(loadPack(v,'spareChute',wallet),'');assert.equal(wallet.funds,100-price(PART.panelL)-price(PART.chute));
 assert.equal(wallet.books!.out['外購貨物：'+packs.sparePanel.name],price(PART.panelL));
 const panels=v.aero.insts.filter(i=>i.def.id==='panelL');assert.equal(panels.length,2);v.lose(panels,true,'撞擊');assert.equal(v.aero.insts.filter(i=>i.def.id==='panelL').length,0);
 assert.ok(replaceFieldPart(b,v,panels[0].k));position(v);link(b,[rv],v);const onShip=v.mass;
 const jobs=spareJobs(v,b);assert.equal(jobs.length,2);assert.ok(jobs.every(j=>j.carried===1));
 assert.equal(replaceFieldPart(b,v,panels[0].k),'');assert.equal(v.mass,onShip);assert.equal(v.aero.insts.filter(i=>i.def.id==='panelL').length,1);assert.equal(b.retiredParts,undefined);
 assert.ok(replaceFieldPart(b,v,panels[1].k));assert.ok(replaceFieldPart(b,v,panels[0].k));assert.equal(unloadPacks(v,b),'');assert.equal(b.fieldTools!.spareChute,1);
 const u=clone(v);u.chute='gone';u.stage=u.stages.length;const originalMass=u.mass,broken=u.aero.insts.find(i=>i.def.id==='chute')!;assert.equal(replaceFieldPart(b,u,broken.k),'');
 assert.equal(u.chute,'packed');assert.equal(u.mass,originalMass);assert.equal(b.retiredParts!.spareChute,1);assert.equal(b.fieldTools!.spareChute,0);assert.equal(u.peek().chute,PART.chute.chute);
 assert.ok(replaceFieldPart(b,clone(u),broken.k));assert.equal(b.retiredParts!.spareChute,1);assert.equal(holds(u)[0].kg,0);assert.equal(wallet.funds,80);
 const ferry=ship('腳架供應');assert.equal(loadPack(ferry,'spareLeg',wallet),'');position(ferry);link(b,[rv,u],ferry);assert.equal(unloadPacks(ferry,b),'');
 const leg=u.aero.insts.find(i=>i.def.id==='legL')!;u.lose([leg],false,'斷腳');const m=u.mass;assert.equal(replaceFieldPart(b,u,leg.k),'');assert.equal(u.mass,m+PART.legL.mass);
 assert.equal(b.fieldTools!.spareLeg,0);assert.equal(wallet.funds,80-price(PART.legL));assert.equal(u.aero.insts.filter(i=>i.def.id==='panelL').length,1);
});

