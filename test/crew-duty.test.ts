import test from 'node:test';import assert from 'node:assert/strict';
import {experiments} from '../src/sim/science.ts';import {DAY,NEAR} from '../src/sim/bodies.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {Career} from '../src/sim/career.ts';import {PART} from '../src/sim/parts.ts';
import {createTown,assign,capacity} from '../src/sim/town.ts';import {ready,recoverFromCase,careUntil} from '../src/sim/people.ts';
import {setBackup,applyBackups,marginalDuties,crewFieldFind,lastCrewNotice,shipStay,stationDuty,crewStatus,type BackupTown} from '../src/sim/crew-duty.ts';import {crewDutyPage} from '../src/ui/crew-duty.ts';
const crewShip=()=>new Vessel(make('考察隊',[],[['pod',{p:'daypack',a:0},{p:'temp',a:2}],'pod']));
const marker='base:test';
test('contact, not a random illness: only case survivor recovers at actual date; old saves remain unchanged',()=>{
 const w=newWorld(),p=w.people[0],other=w.people[1],c={id:'res1',ship:'乙',who:[p.id],kind:'power' as const,t:DAY};
 assert.equal(p.care,undefined);assert.equal(recoverFromCase(other,c,DAY),false);assert.equal(recoverFromCase(p,c,0),false);
 assert.ok(recoverFromCase(p,c,2*DAY));assert.equal(recoverFromCase(p,c,4*DAY),false);assert.ok(Math.abs(careUntil(p)-5*DAY)<1e-8);assert.ok(!ready(w.people,[],5*DAY-1).includes(p));assert.ok(ready(w.people,[],careUntil(p)).includes(p));assert.equal(loadWorld(JSON.parse(JSON.stringify(w))).people[0].care?.length,1);assert.equal(other.care,undefined);
});
test('backup only fills a promised vacancy; never poaches a protected primary, student, or sole provider',()=>{
 const t:BackupTown=createTown();t.roster=true;t.cats=[{id:1,name:'甲',role:2},{id:2,name:'乙',role:3},{id:3,name:'丙',role:4,locked:true},{id:4,name:'丁',role:-1,born:0}];assert.ok(setBackup(t,5,1));assert.ok(!setBackup(t,5,4));assert.ok(!setBackup(t,5,3));assert.equal(applyBackups(t).size,0);assert.equal(t.cats[0].role,2);
 t.service={roles:[5,3],phase:'way'} as any;assert.ok(setBackup(t,5,2));assert.equal(applyBackups(t).size,0);assert.equal(t.cats[1].role,3);
 assert.ok(setBackup(t,5,1));t.lesson={teacher:1,student:2,role:2};assert.equal(applyBackups(t).size,0);delete t.lesson;assert.deepEqual([...applyBackups(t)],[1]);assert.equal(t.cats[0].role,5);assign(t);assert.equal(t.cats[0].role,5);t.service.phase='back';assert.equal(applyBackups(t).size,0);assert.ok(setBackup(t,5,null));assert.deepEqual(t.dutyBackups,{});
});
test('early crew actually carries ten person-days; two surveyed on deployed hull and low-tech outlet costs real cash',()=>{
 const c=new Career(),v=crewShip();c.tech.add('crew1');assert.ok(c.has('daypack'));assert.equal(c.has('storeS'),false);assert.ok(PART.daypack.supply===10);assert.equal(c.locked(v.design).length,0);const money=c.funds;assert.equal(c.buy(v,1),'');assert.ok(c.funds<money);
 const w=newWorld();v.board(['p0','p3']);v.body=NEAR;v.phase='landed';v.r.set(NEAR.radius+2,0,0);const q=shipStay(v,2,w,10*DAY);assert.equal(q.regular,5);assert.equal(q.emergency,6);assert.equal(q.deadline,15-q.trip!);assert.equal(crewFieldFind(v)?.key,'crewfield:near:land');assert.ok(experiments(v).some(x=>x.key==='crewfield:near:land'));v.food=0;assert.equal(crewFieldFind(v),null);v.food=10;v.phase='fly';assert.equal(crewFieldFind(v),null);v.phase='landed';v.board(['p0']);assert.equal(crewFieldFind(v),null);
});
test('visitors, residents, in-transit, and named crew stay separate; planning is read-only; last departure has consequences',()=>{
 const w=newWorld(),v=crewShip(),t=createTown();v.aboard=['p0'];v.crew=1;v.feats.add(marker);t.cats=[{id:1,name:'大人',role:0},{id:2,name:'幼年',role:-1,born:0}];t.visitor=2;t.transfers=[{id:'P',kind:'in',due:3,fare:20,pax:[{id:0,name:'乘客',role:1}]}];const b:any={id:'test',body:'near',name:'<試站>',town:t},f=[{name:'實船',v}];w.bases=[b];const before=JSON.stringify(t);const p=stationDuty(w,b,f,0,[]);assert.equal(p.young,1);assert.equal(p.residents[0],1);assert.equal(p.visitors,1);assert.equal(p.transit,1);assert.equal(p.vacancies.length,1);assert.equal(crewStatus(w,f,0)[0].status,'在船 · 實船');assert.equal(marginalDuties(createTown()).length,0);assert.match(crewDutyPage(w,f,0,()=>[]),/&#60;試站&#62;/);assert.equal(JSON.stringify(t),before);
 assert.match(lastCrewNotice(v,[v]),/最後一名/);const other=crewShip();other.feats.add(marker);other.crew=1;assert.equal(lastCrewNotice(v,[v,other]),'');
});
