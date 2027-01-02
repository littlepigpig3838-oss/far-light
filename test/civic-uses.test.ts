import {test} from 'node:test';import assert from 'node:assert/strict'
import {createTown,capacity,step,type Town,type Lot} from '../src/sim/town.ts'
import {uses,eligibleCivicStaff,installCivic,clearCivic,advanceCivicFits,planCivic,settleCivic,shelterDiscount,researchBonus,trainingBonus,civicComfort,rescueSlots} from '../src/sim/civic-uses.ts'
const lot=(id:number,k:number):Lot=>({id,k,r:0,x:id*4,z:0,left:0})
function finish(t:Town,days=8){for(let i=0;i<days;i++){t.age++;advanceCivicFits(t,t.lots)}t.age++}
function town(){const t=createTown();t.study=1;t.age=30;t.food=20;t.siteG=1.6;t.cats=Array.from({length:8},(_,i)=>({id:i+1,name:'員'+i,role:i}));t.cats.push({id:9,name:'接待員',role:8});return t}
test('refits require compatible commissioned buildings, full payment, study and unique slot; no repeat debit or refund',()=>{const t=town(),l=lot(1,19),kg=[1000,1000,1000];t.lots.push(l);assert.notEqual(installCivic(t,kg,l,'algae'),'');assert.equal(installCivic(t,kg,l,'hospital'),'');const cost=uses.hospital.kg;assert.deepEqual(kg,cost.map(n=>1000-n));assert.notEqual(installCivic(t,kg,l,'hospital'),'');assert.deepEqual(kg,cost.map(n=>1000-n));assert.equal(clearCivic(t,l),'');assert.deepEqual(kg,cost.map(n=>1000-n))})
test('only staffed, commissioned, powered refit reserves electricity; one specialist cannot run two concurrent annexes',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,19),b=lot(2,19);t.lots.push(a,b);installCivic(t,kg,a,'hospital');installCivic(t,kg,b,'hospital');assert.equal(rescueSlots(planCivic(t,[a,b],10,0,0)),0);finish(t);assert.equal(rescueSlots(planCivic(t,[a,b],1,0,0)),0);const p=planCivic(t,[a,b],10,0,0);assert.equal(p.used,2);assert.equal(p.ready.hospital,1);assert.equal(rescueSlots(p),4)})
test('algae makes one ration only with real clean water and actual shortfall, packaging merely relocates rations',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,7),b=lot(2,17);t.lots.push(a,b);assert.equal(installCivic(t,kg,a,'algae'),'');assert.equal(installCivic(t,kg,b,'pack'),'');finish(t);t.food=1;let p=planCivic(t,[a,b],10,39,15);assert.equal(p.food,0);p=planCivic(t,[a,b],10,40,15);assert.equal(p.food,1);assert.equal(p.water,40);t.food=70;const n=t.food+(t.packed??0);assert.equal(settleCivic(t,p),2);assert.equal(t.food+(t.packed??0),n);p=planCivic(t,[a,b],10,90,15);assert.equal(p.food,0)})
test('study bonuses cannot create samples without an actual current research project and qualified staff; real training only',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,5),b=lot(2,18);t.lots.push(a,b);installCivic(t,kg,a,'bio');installCivic(t,kg,b,'simulator');finish(t);const p=planCivic(t,[a,b],10,0,0);assert.equal(researchBonus(p,1,0),0);assert.equal(researchBonus(p,1,1),1);assert.equal(researchBonus(p,2,1),0);assert.equal(trainingBonus(p,7),1);assert.equal(trainingBonus(p,0),0)})
test('underground shelter needs actual findings; low gravity restriction; installed comfort bounded under reload',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,2),b=lot(2,8);t.lots.push(a,b);assert.notEqual(installCivic(t,kg,a,'shelter'),'');t.findings=[8];assert.equal(installCivic(t,kg,a,'shelter'),'');t.sun=0;finish(t);assert.equal(shelterDiscount(t,a),.5);t.sun=12;assert.equal(shelterDiscount(t,a),0);t.siteG=10;assert.notEqual(installCivic(t,kg,b,'sport'),'');t.siteG=1.6;assert.equal(installCivic(t,kg,b,'sport'),'');finish(t);assert.equal(civicComfort(planCivic(t,[b],1,0,0)),1)})
test('calendar passage alone cannot commission a refit; one site per engineer per powered day',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,19),b=lot(2,19);t.lots.push(a,b);installCivic(t,kg,a,'hospital');installCivic(t,kg,b,'hospital');t.age+=50;assert.equal(planCivic(t,[a,b],10,0,0).ready.hospital,undefined);advanceCivicFits(t,[]);assert.equal(a.civic?.left,3);advanceCivicFits(t,[a,b]);advanceCivicFits(t,[a,b]);assert.equal(a.civic?.left,2);assert.equal(b.civic?.left,3);t.cats=t.cats.filter(c=>c.role!==2);t.age++;advanceCivicFits(t,[a,b]);assert.equal(a.civic?.left,2)})

test('actual town.step gives one powered engineer day, preserves progress across reload and activates only after final inspection',()=>{
 const t=createTown(),kg=[1000,1000,1000];t.study=1;t.food=20;t.cats=[{id:40,name:'技師',role:2},{id:41,name:'醫師',role:3}];const h=lot(1,19);t.lots.push(h,lot(2,13),lot(3,13),lot(4,2));assert.equal(installCivic(t,kg,h,'hospital'),'');for(let day=0;day<3;day++){step(t,kg);assert.equal(h.civic?.left,2-day)}
 let next=structuredClone(t);step(next,kg);assert.equal(next.lots[1].civic?.left,0);assert.equal(capacity(next).civic.ready.hospital,1)
})


test('workers in class or an international duty never count as available; one on-site medical worker may share the hospital service but cannot also staff medical research',()=>{
 const t=town(),kg=[2000,2000,2000],h=lot(1,19),m=lot(2,5);t.lots.push(h,m);installCivic(t,kg,h,'hospital');installCivic(t,kg,m,'medical');finish(t);
 t.intlDuty=[4];assert.equal(planCivic(t,[h,m],20,0,0).ready.hospital,undefined);assert.equal(planCivic(t,[h,m],20,0,0).ready.medical,undefined)
 t.intlDuty=[];t.lesson={teacher:4,student:5,role:3};assert.equal(eligibleCivicStaff(t,3).length,0);assert.equal(planCivic(t,[h,m],20,0,0).used,0);delete t.lesson;
 t.service={kind:'rescue',uid:'staffed',n:2,roles:[3],phase:'stay',due:t.age+1,start:t.age,days:0,streak:0,longest:0,fed:0,paid:0,held:0,max:0};
 const p=planCivic(t,[h,m],20,0,0);assert.equal(p.ready.hospital,1);assert.equal(p.ready.medical,undefined);assert.equal(p.used,2)
 t.service.kind='resettle';assert.equal(planCivic(t,[h,m],20,0,0).ready.hospital,1);t.intlDuty=[4];assert.equal(planCivic(t,[h,m],20,0,0).ready.hospital,undefined)
})
test('refit engineers in international duty, class or reserved primary construction cannot complete a second shift',()=>{
 const t=town(),kg=[2000,2000,2000],h=lot(1,19),regular={...lot(2,2),left:2};t.lots.push(h,regular);installCivic(t,kg,h,'hospital');t.age++;advanceCivicFits(t,[h]);assert.equal(h.civic?.left,3);regular.left=0;
 t.intlDuty=[3];t.age++;advanceCivicFits(t,[h]);assert.equal(h.civic?.left,3);t.intlDuty=[];t.lesson={teacher:3,student:5,role:2};t.age++;advanceCivicFits(t,[h]);assert.equal(h.civic?.left,3);delete t.lesson;
 t.age++;advanceCivicFits(t,[h]);assert.equal(h.civic?.left,2)
})

test('capacity and daily step share real crop water and refit power; legacy towns unchanged',()=>{const t=town(),kg=[1000,1000,1000],a=lot(1,7);t.lots.push(a,...[2,3,4].map(i=>lot(i,13)));t.water=300;t.food=1;assert.equal(installCivic(t,kg,a,'algae'),'');finish(t);const c=capacity(t);assert.equal(c.civic.food,1);assert.equal(c.grown,1);assert.equal(c.water,260);assert.equal(c.civic.used,2);const n=structuredClone(t);step(t,kg);assert.ok(t.water<=n.water);assert.equal(capacity(createTown()).civic.used,0)})
