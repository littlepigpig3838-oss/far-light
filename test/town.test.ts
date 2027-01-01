import test from 'node:test'
import assert from 'node:assert/strict'
import {createTown,check,place,removeLot,route,step,order,capacity,supply,recall,type Town} from '../src/sim/town.ts'
const kit=()=>[22000,10000,9000]
function add(t:Town,k:number,x:number,z:number){
 const err=place(t,kit(),{x,z,k,id:-1,left:0,r:0})
 assert.equal(err,'')
 t.lots.at(-1)!.left=0
}
test('自動補貨保留經費，旅客入住實際扣糧並結算一次',()=>{
 const t=site(),kg=kit();add(t,2,-8,0)
 t.cats.push({name:'灰',role:1,id:21},{name:'胖',role:2,id:22},{name:'黑',role:0,id:23})
 t.food=5;t.auto=true
 const w={funds:120}; supply(t,w);assert.equal(w.funds,120)
 w.funds=125;supply(t,w);supply(t,w);assert.equal(w.funds,101)
 for(let i=0;i<3;i++)step(t,kg)
 assert.equal(t.food,22)
 t.study=1;t.topic=3;t.notes=0
 for(let i=0;i<5;i++)step(t,kg)
 assert.ok(t.projects?.includes(3))
 assert.equal(order(t,4),'')
 let funds=0
 for(let i=0;i<10;i++)funds+=step(t,kg).cash
 assert.equal(funds,95);assert.equal(t.visits,1);assert.equal(t.visitor,0)
})
test('候船滿倉仍可取消，取消或重讀不能重領預付款',()=>{
 const t=createTown(),w={funds:0}
 order(t,0);t.flight!.deposit=100
 for(let i=0;i<4;i++)step(t,[60000,0,0])
 const a=JSON.parse(JSON.stringify(t));recall(a,w);recall(a,w)
 assert.equal(w.funds,100);assert.equal(a.flight,undefined)
})
test('溫室保留接駁糧位，滿倉時不會把已付費航班堵在站外',()=>{
 const t=site(),kg=kit()
 t.food=10
 assert.equal(order(t,2),'')
 for(let i=0;i<3;i++)step(t,kg)
 assert.equal(t.food,30);assert.equal(t.flight,undefined)
 assert.equal(t.yield,0)
})
test('旅客安排入住後，接待期間保留最後一座食堂',()=>{
 const t=site(),kg=kit()
 t.cats.push({name:'栗子',id:88,role:0})
 t.projects=[3];t.food=18
 assert.equal(order(t,4),'')
 const hall=t.lots.find(l=>l.k===8)!
 assert.ok(removeLot(t,kg,hall))
 for(let i=0;i<10;i++)step(t,kg)
 assert.equal(t.visits,1);assert.equal(removeLot(t,kg,hall),'')
})
function site(){
 const t=createTown()
 for(const [k,x,z] of [[1,-4,0],[1,4,0],[2,0,-4],[3,4,-4],[4,-4,-4],[4,0,4],[5,4,4],[8,-4,4],[9,8,0]])add(t,k,x,z)
 return t
}
test('自由施工保留出口、尋路繞過居住艙、拒絕重疊',()=>{
 const t=createTown()
 assert.ok(check(t,{id:-1,x:0,z:3,r:0,k:1,left:0}))
 assert.ok(check(t,{id:-1,x:0,z:0,r:1,k:3,left:0}))
 const path=route(t.lots,{x:-3,z:0},{x:3,z:0})
 assert.ok(path.length>7&&path.every(p=>Math.abs(p.x)>1||Math.abs(p.z)>1))
})
test('搬遷不重複扣料，未動工取消全退，完工不得套利',()=>{
 const t=createTown(),kg=kit(),l={k:2,r:0,x:5,z:5,id:-1,left:0}
 assert.equal(place(t,kg,l),'')
 assert.equal(place(t,kg,{...t.lots[1],x:6}),'')
 assert.equal(kg[0],21600)
 assert.equal(removeLot(t,kg,t.lots[1]),'')
 assert.deepEqual(kg,kit())
 place(t,kg,l);step(t,kg);step(t,kg)
 removeLot(t,kg,t.lots[1]);assert.ok(kg[0]<22000)
})
test('接駁需三日、不可重複派船或拆除預留床位，滿倉不吞貨',()=>{
 const t=site(),kg=kit();t.food=10
 assert.equal(order(t,1),'');assert.ok(order(t,1))
 assert.ok(removeLot(t,kg,t.lots.find(l=>l.k===2)!))
 step(t,kg);step(t,kg);assert.equal(t.cats.length,0)
 step(t,kg);assert.equal(t.cats.length,1)
 order(t,0);for(let i=0;i<3;i++)step(t,kg,19000)
 assert.ok(t.flight);step(t,kg);assert.equal(kg[0],23400)
})
test('斷電停產，恢復後研究獎勵及信件不重複，跨年存讀一致',()=>{
 const t=site(),kg=kit();t.food=25
 for(let i=0;i<2;i++){order(t,1);for(let j=0;j<3;j++)step(t,kg)}
 assert.equal(t.cats.length,2)
 const panel=t.lots.find(l=>l.k===1)!
 panel.left=5;step(t,kg);assert.ok(capacity(t).off.length>0)
 panel.left=0;let reward=0
 for(let i=0;i<40;i++)reward+=step(t,kg).cash
 assert.equal(reward,60);assert.ok(t.ending)
 const other=JSON.parse(JSON.stringify(t))
 for(let i=0;i<382;i++){step(t,kg);assert.equal(step(other,kg).rp,0)}
 assert.deepEqual(t,other)
})
