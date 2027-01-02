import test from 'node:test';import assert from 'node:assert/strict';
import {createTown,step,capacity,roomReport,residentPage,type Town} from '../src/sim/town.ts';
function city(n:number){
 const t=createTown();t.radius=96;t.sun=14;t.food=22;t.water=0;t.cats=Array.from({length:n},(_,i)=>({id:5000+i,name:'市民'+i,role:i%10}));
 const lots=[...Array(Math.ceil(n/2)).fill(2),...Array(Math.ceil(n/2)).fill(3),...Array(Math.ceil(n/4)).fill(10),...Array(Math.ceil(n*.4)).fill(1)];
 for(const [i,k] of lots.entries()){const x=(i%45-22)*4,z=(Math.floor(i/45)-22)*4;if(!x&&!z){t.lots.push({x:92,z:92,k,id:i+1,r:0,left:0});continue;}t.lots.push({x,z,k,id:i+1,r:0,left:0});}
 return t;
}
test('單城千人：30 日、讀檔續跑、實際收成、名冊分組與千人紀念，不用拆成五十城',()=>{
 const t=city(1000),before=JSON.parse(JSON.stringify(t)) as Town;
 const c=capacity(t);assert.equal(c.beds,1000);assert.equal(c.grown,1000);
 const kg=[0,0,0];for(let i=0;i<30;i++)step(t,kg);
 for(let i=0;i<15;i++)step(before,kg);const resumed=JSON.parse(JSON.stringify(before));for(let i=15;i<30;i++)step(resumed,kg);
 assert.equal(t.food,22);assert.equal(t.yield,30000);assert.equal(t.blackout,0);assert.equal(t.awards?.[6].day,1);assert.deepEqual(resumed,t);
 const r=residentPage(t,7,2);assert.equal(r.n,100);assert.equal(r.items.length,24);assert.ok(r.items.every(x=>t.cats[x.i]===x.a&&x.a.role===7));
 assert.equal(roomReport(t,[14]).remaining,0);
});
test('百人五年按實際連續日數計算，中斷從頭，未達標不發章',()=>{const t=city(100),kg=[0,0,0];for(let day=0;day<1909;day++)step(t,kg);assert.equal(t.awards?.[5],undefined);step(t,kg);assert.equal(t.awards?.[5].day,1910);
 const bad=city(100);bad.centuryDays=1909;bad.lots=bad.lots.filter(l=>l.k!==2);step(bad,kg);assert.equal(bad.centuryDays,0);assert.equal(bad.awards?.[5],undefined);});
