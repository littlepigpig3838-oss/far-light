import test from 'node:test';import assert from 'node:assert/strict';
import {ahead,pinTime,firstClock,ring} from '../src/sim/calendar.ts';import {controlClock} from '../src/ui/calendar.ts';
import {loadWorld} from '../src/sim/world.ts';import {DAY} from '../src/sim/bodies.ts';import {Career} from '../src/sim/career.ts';import {fixture} from '../tools/late-fixture.mjs';
test('工程完工和救援同日：通知和需接手不混同，兩船衝突可見；讀回十年跳轉仍在第一個指定截止停下',()=>{
 const f=fixture(),o=JSON.parse(f.slot),w=loadWorld(o.world),c=Career.load(o.career),now=w.day*DAY,at=now+5*DAY;
 const l=w.bases[0].town!.lots[0];l.left=5;w.cases=[{id:'test',ship:'驗收救援',state:'open',until:at} as typeof w.cases[number]];
 w.runs=[{id:'r1',route:'route1',to:'b1',state:'way',t1:at,name:'接手船',hand:true},{id:'r2',route:'route2',to:'b2',state:'way',t1:at,name:'委託船',hand:false}] as typeof w.runs;
 const a=ahead(w,c,now).filter(i=>Math.abs(i.t-at)<1);
 assert.ok(a.some(i=>i.id==='rescue_test'&&i.kind==='hands'));assert.ok(a.some(i=>i.id==='work_b1_'+l.id&&i.kind==='notice'));
 assert.ok(a.some(i=>i.id==='run_r2'&&i.kind==='delegate'));assert.match(controlClock(w,c,now),/同日需接手/);
 assert.ok(pinTime(w,a.find(i=>i.id==='rescue_test')!,now));assert.ok(pinTime(w,{id:'later',t:at+DAY,label:'晚一日',kind:'hands'},now));
 const restored=loadWorld(JSON.parse(JSON.stringify(w)));const e=firstClock(restored,now,now+3820*DAY)!;
 assert.equal(e.id,'rescue_test');assert.equal(e.t,at);assert.deepEqual(ring(restored,at).map(r=>r.id),['rescue_test']);
 assert.equal(firstClock(restored,at,now+3820*DAY)?.id,'later');assert.equal(ring(restored,at).length,0);
});
