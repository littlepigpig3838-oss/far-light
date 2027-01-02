import test from 'node:test'
import assert from 'node:assert/strict'
import {Career} from '../src/sim/career.ts'
import {STARTER} from '../src/sim/design.ts'
import {Vessel} from '../src/sim/vessel.ts'
import {schedule,createTown,assign,nextResearch,supply,step,safeDays,capacity,fares,outlook} from '../src/sim/town.ts'
function town(){
 const t=createTown()
 t.cats=Array.from({length:4},(_,i)=>({name:'A'+i,id:i+1,role:2}))
 for(const k of [1,1,1,2,2,2,3,3,4,4,4,6])t.lots.push({id:t.serial++,k,x:0,z:0,r:0,left:0})
 t.food=60;return t
}
test('三次救濟失敗後仍可回收，借用船不入庫，結帳不可重領',()=>{
 const c=new Career();c.funds=0
 for(let i=0;i<4;i++){
  assert.ok(c.loan()>=0)
  const s=new Vessel(STARTER[0]);s.feats.add('loan');s.feats.add('lau:'+c.launches)
  s.phase=i===3?'landed':'dead';s.maxAlt=12000
  const f={s,mass:s.mass,deployed:0,sats:0,fresh:0,drove:0,solidOnly:false,ended:true,soft:Infinity,boosterHome:false}
  c.close(f,0,'');assert.equal(c.rp,0);assert.equal(c.depot.length,0)
  if(i===3){assert.equal(c.funds,110);c.funds=0;c.close(f,0,'');assert.equal(c.funds,0)}
 }
})
test('保留返航生活費，鎖定職務不被替換，預排研究跳過缺樣本課題',()=>{
 const c=new Career();c.funds=300;c.returnReserve=180;c.lifeReserve=70
 assert.equal(c.spendable(),50)
 const t=town();t.study=1;t.roster=true;t.priorityRole=1;t.cats[0].locked=true
 t.backlog=[4,1,3]
 nextResearch(t);assign(t)
 assert.equal(t.topic,1);assert.deepEqual(t.backlog,[4,3])
 assert.equal(t.cats[0].role,2);assert.ok(t.cats.some(a=>a.role===1))
 t.settlers=5
 for(const k of [4,4,3])t.lots.push({id:t.serial++,k,x:0,z:0,r:0,left:0})
 supply(t,c);assert.ok(!t.flight)
 c.funds+=fares[1];supply(t,c);assert.equal(t.flight?.kind,1)
})
test('四人三溫室 60 日、日結與快轉斷糧停表一致，水源限制第五座',()=>{
 const t=town(),kg=[0,0,0]
 assert.match(outlook(t,[]),/約剩 60 日/)
 assert.deepEqual(schedule(t,kg,90,()=>6).map(e=>[e.day,e.stop]),[[60,true]])
 assert.equal(safeDays(t,kg,Array(90).fill(6)),60)
 assert.equal(t.food,60)
 for(let i=0;i<60;i++)step(t,kg)
 assert.equal(t.food,0);assert.equal(t.blackout,0)
 for(let i=0;i<2;i++)t.lots.push({id:t.serial++,k:4,x:0,z:0,r:0,left:0})
 t.water=0
 assert.equal(capacity(t).grown,4)
 t.lots.push({id:t.serial++,k:7,x:0,z:0,r:0,left:0})
 assert.equal(capacity(t).grown,5)
})

test('借船領首筆科研必須保住 10 公里以上的真實儀器紀錄，第二艘／存讀不得重領',()=>{
 const c=new Career();c.funds=0;const run=(j:Career)=>{j.funds=0;assert.ok(j.loan()>=0);const s=new Vessel(STARTER[0]);s.feats.add('loan');s.phase='landed';s.maxAlt=12000;s.reads=[{h:10500,t:240,p:20000}];
 const f={s,mass:s.mass,deployed:0,sats:0,fresh:0,drove:0,solidOnly:false,ended:true,soft:Infinity,boosterHome:false};return j.close(f,0,'');};assert.equal(run(c).rp,6);const restored=Career.load(c.save());restored.rp=0;assert.equal(run(restored).rp,0);const prior=new Career();prior.rp=8;assert.equal(run(prior).rp,0);
});
