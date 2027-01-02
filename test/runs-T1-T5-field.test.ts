import test from 'node:test';import assert from 'node:assert/strict';import {Vector3} from 'three';
import {NEAR,DAY} from '../src/sim/bodies.ts';import {make} from '../src/sim/design.ts';import {Vessel} from '../src/sim/vessel.ts';
import {Career,TECHS} from '../src/sim/career.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';
import {provesBy} from '../src/sim/proof.ts';import {fillFromStation} from '../src/sim/equipment-plan.ts';import {autoLines,equip} from '../src/sim/town.ts';import {link,pour} from '../src/sim/outpost.ts';
import {newPlant} from '../src/sim/plant.ts';import {found,fuelIn,reachTo,unlink,flat,type Base} from '../src/sim/outpost.ts';
import {pack,unpack} from '../src/sim/fleet.ts';import {createTown,place,step,capacity,availableFuel} from '../src/sim/town.ts';
import {loadFromStation,loadPack,holds,unloadPacks} from '../src/sim/payload.ts';
import {deploySurfaceMelter,recoverMelter} from '../src/sim/icecamp.ts';
function landed(v:Vessel,dir:Vector3){v.body=NEAR;v.phase='landed';v.restDir.copy(dir);v.restR=NEAR.radius+NEAR.height(dir)+v.bottom();v.restQ.setFromUnitVectors(new Vector3(0,1,0),dir);v.board([]);v.advance(.000001);}
const capDir=new Vector3(Math.sqrt(1-.97**2),.97,0);
test('08-H 1 同船採購→庫存整備→實體回收少一件→補買；快轉沒有贈船',()=>{
 const c=new Career();c.funds=3000;c.grant=0;for(const tech of TECHS)c.tech.add(tech.id);
 const d=make('工地先遣',['beacon'],['probe','tank2','spike']),v=new Vessel(d),start=c.funds;
 const gross=c.lotCost(d,1);assert.equal(c.buy(v,1),'');assert.equal(start-c.funds,gross);
 const first=c.depot[0],prep=c.bill(d,first.id),n=c.depot.length;assert.ok(prep<gross&&prep>0);
 assert.ok(c.pay(d,first.id)>=0);assert.equal(c.depot.length,n-1);assert.equal(c.funds,start-gross-prep);
 // An actual detached/damaged installed part is absent from the recovered physical manifest.
 const light=v.aero.insts.find(i=>i.def.id==='beacon')!;v.gone[light.k]=true;v.rebuild();v.feats.add('lau:'+c.launches);
 const saved=c.stock(v,'工地先遣')!;assert.ok(saved&&!saved.count.beacon);const balance=c.funds,again=c.bill(d,saved.id);
 assert.ok(again>prep&&again<gross);assert.ok(c.pay(d,saved.id)>=0);assert.equal(c.funds,balance-again);
 c.tick(382*DAY);const reread=Career.load(c.save());assert.equal(reread.depot.length,0);
});
test('08-H 2 T3 露冰選址→取貨→部署試種；真測、單點限流、不可電解，收回再用',()=>{
 const w=newWorld(),v=new Vessel(make('試種班',[],['probe','fieldPod'])),wallet={funds:1000,tech:new Set(['land2','power1'])};
 assert.ok(loadPack(v,'electrolyser',wallet));assert.equal(loadPack(v,'melter',wallet),'');assert.equal(loadPack(v,'sun',wallet),'');assert.equal(loadPack(v,'farm',wallet),'');landed(v,capDir);
 const b=found(w.bases,v,v.t);b.town=createTown();b.plant=newPlant();assert.equal(unloadPacks(v,b),'');
 assert.ok(deploySurfaceMelter(w,b));w.surveys.push({b:b.body,d:b.dir,ice:v.ice,slope:flat(NEAR,capDir),sun:.7,t:v.t});
 assert.equal(deploySurfaceMelter(w,b),'');assert.ok(deploySurfaceMelter(w,b));
 const other:Base={...b,id:'b2',town:createTown(),fieldTools:{melter:1}};w.bases.push(other);assert.ok(deploySurfaceMelter(w,other));
 const t=b.town,kg=b.plant.kg;t.sun=14;assert.equal(place(t,kg,{id:-1,k:1,x:-4,z:0,r:0,left:0}),'');assert.equal(place(t,kg,{id:-1,k:4,x:4,z:0,r:0,left:0}),'');
 for(let i=0;i<8;i++)step(t,kg);assert.ok(t.food>0);assert.equal(t.water,0);assert.equal(availableFuel(t),0);assert.equal(capacity(t).grown,1);
 // Research branch from this *same* uncrewed T3 outpost save with no paid geologist or local study.
 const branch=loadWorld(JSON.parse(JSON.stringify(w))),bb=branch.bases[0],bt=bb.town!,bk=bb.plant!.kg;
 const c=new Career();c.funds=2000;c.rp=500;for(const id of ['land2','power1','lab'])c.tech.add(id);
 const surveyor=new Vessel(make('冰層光譜班',['spec'],['probe']));landed(surveyor,capDir);for(const [id,way] of provesBy(surveyor,[],true,0))c.prove(id,way,surveyor.t,surveyor.design.name);
 assert.ok(c.learn('mineT'));bt.upgrades=[...c.tech];assert.equal(bt.study,0);
 const receive=(keys:string[])=>{const truck=new Vessel(make('分批設備運輸',[],['probe','fieldPod']));for(const key of keys)assert.equal(loadPack(truck,key,c),'');
  landed(truck,capDir);link(bb,[],truck);assert.equal(unloadPacks(truck,bb),'');assert.equal(holds(truck)[0].kg,0);return truck;};
 receive(['ramp','electrolyser']);receive(['tank','well']);for(let k=0;k<4;k++)receive(['network']);
 const baseline=[...bk];for(const [k,x,z] of [[3,0,-4],[15,4,5],[16,0,5]])assert.equal(place(bt,bk,{id:-1,k,x,z,r:0,left:0}),'');
 for(const kind of ['pipes','cables','fuelLines'] as const)assert.equal(equip(bt,bk,autoLines(bt,kind),kind),'');assert.deepEqual(bk,baseline);
 for(let i=0;i<45;i++)step(bt,bk);const tank=bt.lots.find(l=>l.k===16)!;assert.ok((tank.fuel??0)>=100,'real production can store fuel before a loading arm arrives');
 const shuttle=new Vessel(make('返航驗收',[],['probe','tank1','spike']));landed(shuttle,capDir);link(bb,[],shuttle);pour(shuttle,-fuelIn(shuttle));assert.equal(fillFromStation(bb,[shuttle],shuttle,100,true),0);
 const armCarrier=receive(['pumpArm']),before=tank.fuel!;assert.ok(availableFuel(bt)>=100);assert.equal(fillFromStation(bb,[shuttle],shuttle,100,true),100);assert.equal(tank.fuel,before-100);
 assert.equal(loadFromStation(armCarrier,bb,'pumpArm'),'');assert.equal(availableFuel(bt),0);assert.equal(unloadPacks(armCarrier,bb),'');assert.equal(availableFuel(bt),before-100);
 unlink(bb,shuttle);shuttle.next();shuttle.throttle=1;shuttle.advance(.45);assert.equal(shuttle.phase,'fly');shuttle.advance(.1);assert.ok(fuelIn(shuttle)>0&&fuelIn(shuttle)<100);
 assert.equal(availableFuel(t),0,'original T3 save did not acquire any fuel');const snap=loadWorld(JSON.parse(JSON.stringify(w)));assert.ok(snap.bases[0].town!.surfaceMelter);assert.ok(recoverMelter(snap,snap.bases[0]));
 assert.equal(capacity(snap.bases[0].town!).grown,0);assert.equal(deploySurfaceMelter(snap,snap.bases[1]),'');assert.ok(!recoverMelter(snap,snap.bases[0]));
});
test('08-H 5 同一已購船實體裝貨、亞軌道短跳再降落、消耗首站庫存建成第二營地',()=>{
 // Later-stage save at the first outpost. No purchase bypass or transfer directly between station inventories.
 const c=new Career();c.funds=5000;c.grant=0;for(const q of TECHS)c.tech.add(q.id);
 const d=make('二站工程船',[],['probe','wheel','bat',['tank4',{p:'legL',n:4,a:0},{p:'fieldPod',n:2,a:1.57}],'spike']);
 let v=new Vessel(d);assert.equal(c.buy(v,1),'');assert.ok(c.pay(d,c.depot[0].id)>=0);const cash=c.funds;
 landed(v,capDir);v.feats.add('lau:'+c.launches);const w=newWorld(),a=found(w.bases,v,v.t);a.town=createTown();a.town.food=45;a.plant=newPlant();a.plant.kg=[800,200,100];const before=v.mass;
 assert.equal(loadFromStation(v,a,'raw'),'');assert.equal(loadFromStation(v,a,'raw'),'');assert.equal(loadFromStation(v,a,'food'),'');
 assert.equal(v.mass-before,1140);assert.deepEqual(a.plant.kg,[0,0,0]);assert.equal(a.town.food,25);assert.equal(c.funds,cash);assert.equal(c.depot.length,0);
 v=unpack(pack('二站工程船',d,v));const startFuel=fuelIn(v);unlink(a,v);v.gear=true;v.setSas('guide');v.guideDir.copy(v.up());v.throttle=1;v.next();v.advance(.08);
 let airborne=false,peak=0;const log:string[]=[];for(let i=0;i<4800;i++){const t=i*.05,h=v.radar(),up=v.up(),east=new Vector3(0,1,0).cross(up).normalize(),vel=v.airVel(),vs=vel.dot(up);
  airborne ||= v.phase==='fly';peak=Math.max(peak,h);if(v.phase==='dead'||airborne&&v.phase==='landed'&&t>2)break;
  if(i%400===0)log.push([t,h,vs,v.nose().dot(up),v.throttle,v.twr].map(z=>z.toFixed(2)).join(','));
  const targetV=t<70?Math.min(7,Math.max(-3,(50-h)*.2)):h>8?-2:-.65;
  const horizontal=vel.clone().addScaledVector(up,-vs);const lateral=east.multiplyScalar(t<55?12:0).sub(horizontal).multiplyScalar(.4).clampLength(0,1.0);
  const desired=up.multiplyScalar(Math.max(.5,NEAR.g+(targetV-vs)*.65)).add(lateral);v.guideDir.copy(desired).normalize();v.throttle=Math.max(.005,Math.min(1,desired.length()*v.mass/Math.max(1,v.maxThrust(1))));if(t>70&&h<.5)v.throttle=0;v.advance(.05);
 }
 const distance=reachTo(a,v);assert.ok(airborne&&peak>10&&distance>320&&v.phase==='landed','flight '+[v.phase,v.cause,peak,distance,v.radar(),fuelIn(v),log].join('/'));assert.ok(fuelIn(v)<startFuel);
 const b=found(w.bases,v,v.t);b.town=createTown();b.plant=newPlant();assert.equal(unloadPacks(v,b),'');assert.equal(holds(v).flatMap(h=>h.load).length,0);assert.equal(b.town.food,20);
 const kg=b.plant.kg;assert.equal(place(b.town,kg,{id:-1,k:2,x:-4,z:0,r:0,left:0}),'');assert.equal(place(b.town,kg,{id:-1,k:4,x:4,z:0,r:0,left:0}),'');
 for(let i=0;i<14;i++)step(b.town,kg);assert.ok(b.town.lots.some(l=>l.k===2&&!l.left));assert.ok(b.town.lots.some(l=>l.k===4&&!l.left));
 assert.deepEqual(kg,[0,0,0]);assert.equal(c.funds,cash);assert.equal(c.depot.length,0);assert.equal(b.town.cats.length,0);
});
