import {test} from 'node:test'
import assert from 'node:assert/strict'
import {safeDays,createTown,capacity,place,step,autoLines,equip,link,conveyor,door,deposit,removeLot,type Town} from '../src/sim/town.ts'
const kit=()=>[18000,6000,3000]
test('兩輛車分送兩處，工程師只加速一處，車庫待命不耗電',()=>{
 const t=createTown(),kg=kit()
 const yard={k:14,x:4,z:0,r:0,id:-1,left:0}
 assert.ok(place(t,kg,yard))
 t.study=1;t.sun=0
 const power=build(t,1,-4,0)
 power.charge=6
 build(t,14,4,0)
 assert.ok(place(t,kg,{...yard,x:8}))
 assert.equal(capacity(t).spare,6)
 t.cats.push({id:49,role:2,name:'工程師'})
 t.food=10
 build(t,2,8,0)
 const a=build(t,2,0,-4,false),b=build(t,2,0,4,false)
 step(t,kg)
 assert.equal(a.left,.5)
 assert.equal(b.left,1)
 assert.equal(t.manifest?.filter(m=>m.mode==='helper').reduce((v,m)=>v+m.kg,0),550)
 assert.equal(power.charge,3)
 step(t,kg)
 assert.equal(a.left,0)
 assert.equal(b.left,0)
 assert.equal(power.charge,0)
 assert.equal(capacity(t).at(14).length,0)
})
test('機動工程庫失電後不派第二輛，恢復供電再處理第二處',()=>{
 const t=createTown(),kg=kit()
 t.study=1;t.sun=0
 build(t,1,-4,0)
 build(t,14,4,0)
 build(t,10,0,4,false)
 const b=build(t,6,0,-4,false)
 step(t,kg)
 assert.equal(b.sent,undefined)
 t.sun=14;step(t,kg)
 assert.equal(b.left,0)
 assert.equal(t.manifest?.find(m=>m.mode==='helper')?.kg,130)
})
test('到料單逐箱與工地一致，次日只補尾數，未送貨不保留上日貨單',()=>{
 const t=createTown(),kg=kit()
 build(t,1,4,0)
 const farm=build(t,10,0,4,false)
 install(t,kg)
 step(t,kg)
 assert.equal(t.manifest?.length,8)
 assert.ok(t.manifest?.every(m=>m.mode==='belt'&&m.kg===250&&m.id===farm.id))
 assert.equal(farm.sent,2000)
 delete t.belts
 step(t,kg)
 assert.deepEqual(t.manifest,[{mode:'rover',kg:150,k:10,id:farm.id}])
 assert.equal(farm.sent,2150)
 step(t,kg)
 assert.deepEqual(t.manifest,[])
})
test('七日預演與四人六十日缺糧一致，預演不改存檔，停表可關閉',()=>{
 const t=createTown(),kg=kit()
 for(const [k,x,z] of [[1,-4,0],[1,4,0],[2,0,-4],[2,0,4],[4,4,4],[4,-4,-4],[4,4,-4],[3,-4,4],[3,-8,0],[6,8,0]])build(t,k,x,z)
 for(let i=0;i<4;i++)t.cats.push({name:'貓',role:1,id:30+i})
 t.food=60
 const week=Array(7).fill(6)
 for(let i=0;i<60;i++){
  const before=JSON.stringify(t)
  assert.equal(safeDays(t,kg,week),Math.min(7,60-i))
  assert.equal(JSON.stringify(t),before)
  step(t,kg)
  assert.equal(t.food,59-i)
  assert.equal(t.blackout,0)
 }
 assert.equal(safeDays(t,kg,week),0)
 t.ignoreRisk=true
 assert.equal(safeDays(t,kg,week),7)
 step(t,kg)
 assert.equal(t.blackout,1)
})
test('同區冰層加成只計一次，舊站保留原取水量',()=>{
 const t=createTown(9)
 build(t,1,4,0)
 const a=build(t,3,0,4)
 build(t,3,4,4)
 assert.equal(capacity(t).flow,400)
 t.sun=14
 assert.equal(capacity(t).flow,400+deposit(t,a).bonusIce)
})
test('末度電送達後當天不能重複供應新完工設備',()=>{
 const t=createTown(),kg=kit()
 t.sun=0
 build(t,1,4,0).charge=1
 const well=build(t,3,-4,0,false)
 install(t,kg)
 step(t,kg)
 assert.equal(well.left,0)
 assert.equal(capacity(t).stored,0)
 assert.equal(t.water,0)
})
test('手動管網缺料不扣款，拆後存讀檔仍能重鋪，舊線免補費',()=>{
 const t=createTown(),kg=[6,2,0]
 const a={x:4,z:4},b={x:5,z:4}
 t.cables=[a,b]
 assert.equal(equip(t,[],[],'cables'),'')
 assert.equal(equip(t,[],[a,b],'cables'),'')
 assert.ok(equip(t,kg,[a,b,{x:6,z:4}],'pipes'))
 assert.deepEqual(kg,[6,2,0])
 assert.equal(equip(t,kg,[a,b],'pipes'),'')
 assert.deepEqual(kg,[0,0,0])
 assert.equal(equip(t,kg,[],'pipes'),'')
 assert.equal(equip(JSON.parse(JSON.stringify(t)),kg,[a,b],'pipes'),'')
})
test('長夜先用餘電、再放電，斷纜保留櫃內存量，夜停節省工業耗用',()=>{
 const t=createTown(),kg=kit()
 t.sun=14
 const panel=build(t,1,-4,0),battery=build(t,12,0,4)
 const mill=build(t,11,4,0)
 build(t,2,0,-4)
 for(let i=0;i<8;i++)step(t,kg)
 assert.equal(capacity(t).stored,57)
 t.sun=0;mill.nightStop=true
 step(t,kg)
 assert.equal(capacity(t).stored,56)
 assert.equal(capacity(t).at(11).length,0)
 t.cables=autoLines(t,'cables')
 assert.equal(link(t,door(battery),door(battery),true,'cables'),'')
 assert.equal(battery.charge,36)
 assert.equal(capacity(t).stored,20)
 step(t,kg);assert.equal(panel.charge,19)
 assert.equal(link(t,door(battery),door(battery),false,'cables'),'')
 assert.equal(capacity(t).stored,55)
 mill.nightStop=false;step(t,kg)
 assert.equal(capacity(t).stored,51)
})
test('長夜同位素供電與舊站平均供電獨立',()=>{
 const t=createTown(),kg=kit()
 build(t,1,4,0);build(t,13,-4,0)
 assert.equal(capacity(t).current,9)
 t.sun=0
 assert.equal(capacity(t).current,3)
 step(t,kg)
 assert.equal(capacity(t).stored,3)
})
function build(t:Town,k:number,x:number,z:number,done=true){
 assert.equal(place(t,kit(),{k,x,z,id:-1,r:0,left:0}),'')
 const l=t.lots.at(-1)!
 if(done)l.left=0
 return l
}
function install(t:Town,kg=kit()){
 assert.equal(equip(t,kg,autoLines(t,'belts')),'')
}
test('輸送節同格只收一次，缺料不動線路或庫存，拆後復用',()=>{
 const t=createTown(),kg=kit()
 build(t,11,7,0)
 assert.ok(equip(t,[0,0,0],autoLines(t,'belts')))
 assert.equal(t.belts,undefined)
 install(t,kg)
 const n=t.sections!
 assert.deepEqual(kg,[18000-6*n,6000-2*n,3000-n])
 const before=kg.slice()
 assert.equal(equip(t,kg,[]),'')
 install(t,kg)
 assert.equal(equip(t,kg,[...t.belts!,...t.belts!]),'')
 assert.equal(t.belts!.length,n)
 assert.ok(link(t,door(t.lots[0]),{x:13,z:13},false,'belts',[0,0,0]))
 assert.ok(equip(t,kg,[{x:0,z:0}]))
 assert.deepEqual(kg,before)
 assert.equal(t.belts!.length,n)
})
test('工地預配受共用兩噸上限約束，部分卸載存讀、施工與回收不複算',()=>{
 const t=createTown(),kg=kit()
 build(t,1,-4,0)
 const a=build(t,5,0,4,false),b=build(t,10,12,12,false)
 install(t)
 assert.equal(conveyor(t).total,2000)
 step(t,kg)
 assert.equal(a.sent,800)
 assert.equal(b.sent,1200)
 assert.ok(b.left)
 assert.equal(capacity(t).at(10).length,0)
 const copy=JSON.parse(JSON.stringify(t)) as Town
 step(copy,kg)
 assert.equal(copy.lots[3].sent,2150)
 assert.equal(conveyor(copy).total,0)
 assert.deepEqual(kg,kit())
 assert.equal(removeLot(copy,kg,copy.lots[3]),'')
 assert.equal(kg[0],kit()[0]+910)
})
test('失去供電、拆帶時僅由工程車運補，復接後恢復派送',()=>{
 const t=createTown(),kg=kit(),plant=build(t,1,-4,0)
 const l=build(t,10,13,13,false)
 install(t)
 assert.equal(link(t,door(l),door(l),true,'belts'),'')
 assert.equal(conveyor(t).total,0)
 step(t,kg);assert.equal(l.sent,250)
 install(t);plant.left=1;t.lots.push(t.lots.splice(1,1)[0])
 assert.equal(conveyor(t).total,0)
 step(t,kg);assert.equal(l.sent,500)
 plant.left=0;step(t,kg);assert.equal(l.sent,2150)
})
test('加班採礦扣同一礦層，尊重在途倉位與最後一批',()=>{
 const t=createTown(),kg=[0,0,0]
 build(t,1,-4,0)
 const l=build(t,11,4,0)
 install(t);step(t,kg)
 assert.deepEqual(kg,[48,12,4])
 const d=deposit(t,l)
 assert.equal(d.left,d.initial-2)
 step(t,kg,59904)
 assert.deepEqual(kg,[72,18,6])
 t.dug![d.id]=d.initial-1
 step(t,kg)
 assert.deepEqual(kg,[96,24,8])
 assert.equal(deposit(t,l).left,0)
 assert.equal(conveyor(t).total,0)
})
test('密封備糧只來自真實餘糧，缺糧耗盡後才避難，不能增加自給連勝',()=>{
 const t=createTown(),kg=kit()
 build(t,1,-4,0);build(t,1,-4,-4);build(t,2,4,0);build(t,3,0,-4)
 const a=build(t,4,4,-4),b=build(t,4,0,4)
 t.cats=[{id:40,name:'栗',role:0}]
 install(t)
 assert.equal(conveyor(t).total,4)
 for(let i=0;i<12;i++)step(t,kg)
 assert.equal(t.packed,6);assert.equal(t.food,6);assert.equal(t.yield,24)
 assert.equal(removeLot(t,kg,a),'');assert.equal(removeLot(t,kg,b),'')
 for(let i=0;i<12;i++)step(t,kg)
 assert.equal(t.packed,0);assert.equal(t.food,0);assert.equal(t.blackout,0)
 step(t,kg);assert.equal(t.blackout,1)
})