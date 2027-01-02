import test from 'node:test'
import assert from 'node:assert/strict'
import {createTown,deposit,removeLot,autoLines,delivery,door,survey,step,order,capacity,place,check,route,link,type Lot,type Town} from '../src/sim/town.ts'

const lot=(k:number,x:number,z:number,r=0):Lot=>({id:-1,k,x,z,r,left:0})
const stock=()=>[10000,4000,2000]
test('電纜和水網各自重排，失去發電機會停機，讀檔後可接回',()=>{
 const t=createTown()
 const gen=install(t,lot(1,-4,0)),well=install(t,lot(3,0,-4))
 install(t,lot(4,4,0));install(t,lot(2,0,4))
 t.pipes=autoLines(t);t.cables=autoLines(t,'cables')
 const pipes=JSON.stringify(t.pipes)
 assert.equal(capacity(t).grown,1)
 assert.equal(link(t,door(gen),door(gen),true,'cables'),'')
 assert.equal(capacity(t).gen,0);assert.equal(capacity(t).grown,0)
 assert.equal(capacity(t).unwired[0],gen)
 assert.equal(JSON.stringify(t.pipes),pipes)
 const save=JSON.parse(JSON.stringify(t))
 assert.equal(link(save,door(gen),door(gen),false,'cables'),'')
 assert.equal(capacity(save).grown,1)
 assert.equal(link(save,door(well),door(well),true),'')
 assert.equal(capacity(save).gen,6)
 assert.equal(capacity(save).grown,0)
 assert.equal(capacity(save).unwired.length,0)
 delete save.pipes
 assert.equal(capacity(save).grown,1)
})

test('同區不重採，滿倉和在途預留不消耗礦，拆建不刷新',()=>{
 const t=createTown(),kg=[0,0,0]
 install(t,lot(1,0,4))
 const a=install(t,lot(11,4,0))
 const b=install(t,lot(11,-4,0))
 assert.deepEqual(capacity(t).idle,[b])
 step(t,kg,59999);assert.deepEqual(kg,[0,0,0]);assert.equal(t.dug,undefined)
 step(t,kg);assert.deepEqual(kg,[24,6,2])
 const n=deposit(t,a).initial
 for(let i=1;i<n+5;i++)step(t,kg)
 assert.deepEqual(kg,[24*n,6*n,2*n])
 assert.equal(capacity(t).idle.length,2)
 assert.ok(removeLot(t,kg,a,59000))
 assert.equal(removeLot(t,kg,a),'')
 install(t,lot(11,4,0))
 assert.equal(deposit(JSON.parse(JSON.stringify(t)),b).left,0)
 assert.equal(capacity(t).at(11).length,0)
 assert.equal(place(t,kg,{...b,x:-9}),'')
 assert.equal(capacity(t).at(11).length,1)
})

test('第二團校對岩芯、第三團循環供水，獎金僅入帳一次，沒達標仍安全返程',()=>{
 const t=createTown(),kg=stock()
 for(const a of [lot(1,-4,0),lot(1,4,0),lot(1,8,0),lot(2,-4,-4),lot(3,0,-4),lot(4,4,-4),lot(4,8,-4),lot(4,0,4),lot(7,-4,4),lot(8,4,4),lot(5,8,4),lot(9,-8,4),lot(3,-8,0)])install(t,a)
 t.cats=[{role:1,id:81,name:'阿咪'}];t.food=12;t.visits=1;t.study=1;t.projects=[3]
 function tour(s:Town){
  assert.equal(order(s,4),'')
  let total=0
  for(let i=0;i<12;i++)total+=step(s,kg).cash
  assert.equal(s.visitor,0)
  return total
 }
 const copy=JSON.parse(JSON.stringify(t))
 copy.cats[0].role=0
 assert.equal(tour(copy),95)
 assert.equal(tour(t),130)
 // Reserve a bed and ensure the third guest actually needs three portions.
 install(t,lot(2,-8,-4))
 t.cats.push({role:0,id:82,name:'花生'})
 assert.equal(tour(t),150)
 assert.deepEqual(t.souvenirs,[1,2])
 assert.ok(order(t,4))
})
test('穀倉微調後仍必須保留井口',()=>{
 const t=createTown()
 install(t,lot(3,0,-4))
 assert.match(check(t,lot(6,-.3,-7.3)),/氣閘/)
 assert.equal(check(t,lot(6,-.3,-8.5)),'')
})
function install(t:Town,l:Lot){
 assert.equal(place(t,stock(),l),'')
 const ready=t.lots.at(-1)!
 ready.left=0
 return ready
}

test('新站地形重讀不變，陡坡拒建，舊站仍為平地',()=>{
 const t=createTown(42)
 let rejected=0,clear=0
 for(let x=-13;x<=13;x++)for(let z=-13;z<=13;z++){
  const l=lot(1,x,z)
  assert.deepEqual(survey(t,l),survey(JSON.parse(JSON.stringify(t)),l))
  assert.equal(survey(createTown(),l).slope,0)
  if(survey(t,l).slope>13){assert.match(check(t,l),/高差/);rejected++}
  else if(!check(t,l))clear++
 }
 assert.ok(rejected>10&&clear>80)
})
test('精細放置的四向入口只連到整數路格，不能壓地基',()=>{
 for(let r=0;r<4;r++)for(let i=0;i<10;i++){
  const t=createTown(),m=install(t,lot(2,5+i/10,-4.3,r)),p=door(m)
  assert.ok(Number.isInteger(p.x)&&Number.isInteger(p.z))
  assert.ok(route(t.lots,door(t.lots[0]),p).length)
  assert.ok(check(t,lot(1,m.x+2.9,m.z)))
 }
})
test('手鋪管網支線、斷水、復原與地基保護',()=>{
 const t=createTown()
 install(t,lot(1,-4,0));install(t,lot(3,0,-4))
 const farm=install(t,lot(4,4,0))
 assert.equal(capacity(t).water,100)
 t.pipes=autoLines(t)
 assert.equal(capacity(t).water,110)
 const tap=door(farm)
 assert.equal(link(t,tap,tap,true),'')
 assert.equal(capacity(t).grown,0)
 assert.deepEqual(capacity(t).dry,[farm])
 assert.ok(link(t,farm,tap))
 assert.equal(link(t,door(t.lots[0]),tap),'')
 assert.equal(capacity(JSON.parse(JSON.stringify(t))).grown,1)
 assert.equal(link(t,{x:8,z:8},{x:9,z:8},false,'pipes',[10,10,0]),'')
 assert.match(check(t,lot(2,8,8)),/管線/)
 delete t.pipes
 assert.equal(capacity(t).water,100)
})
test('遠端運送分批到貨，施工存讀不複扣，缺料不運轉',()=>{
 const t=createTown(),kg=stock()
 assert.equal(place(t,kg,lot(2,13,13)),'')
 const job=t.lots[1]
 assert.equal(delivery(t,job).perDay,1)
 step(t,kg);assert.equal(job.sent,250)
 assert.ok(place(t,kg,{...job,x:5}))
 const copy=JSON.parse(JSON.stringify(t))
 step(copy,kg);assert.equal(copy.lots[1].sent,500)
 assert.equal(delivery(copy,copy.lots[1]).load,50)
 assert.ok(copy.lots[1].left>0)
 step(copy,kg);assert.equal(copy.lots[1].left,0)
 assert.deepEqual(kg,[9600,3900,1950])
})
test('新站零庫存出發，叫貨、擴建、接人、研究、回信、接待旅客',()=>{
 const t=createTown(42),kg=[0,0,0]
 let paid=0
 function days(n:number){for(let i=0;i<n;i++)paid+=step(t,kg).cash}
 function flight(k:number){assert.equal(order(t,k),'');days(3);assert.ok(!t.flight)}
 flight(0)
 for(const l of [lot(1,-4,0),lot(2,0,-4),lot(3,4,-4),lot(4,-4,-4)])assert.equal(place(t,kg,l),'')
 days(8);flight(1);flight(0)
 for(const l of [lot(1,4,0),lot(4,0,4)])assert.equal(place(t,kg,l),'')
 days(4);flight(1);flight(0)
 for(const l of [lot(5,4,4),lot(8,-4,4),lot(9,8,0)])assert.equal(place(t,kg,l),'')
 days(14);assert.ok(t.ending);assert.equal(paid,60)
 t.topic=3;t.notes=0;days(5)
 assert.ok(t.projects?.includes(3))
 assert.equal(place(t,kg,lot(2,-8,0)),'')
 days(4);flight(4);days(8)
 assert.equal(t.visits,1);assert.equal(paid,155);assert.equal(t.blackout,0)
})