import {dispatchRelay,relayQuote} from '../src/sim/relay.ts'
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {order,adultDays,enroll,family,createTown,capacity,place,step,autoLines,equip,link,door,removeLot,availableFuel,pump,conveyor,type Town} from '../src/sim/town.ts'
import {refuel,type Base} from '../src/sim/outpost.ts'
import type {Vessel} from '../src/sim/vessel.ts'
function setup(){
 const t=createTown(),kg=[27000,10000,7000]
 t.study=1;t.sun=14
 function add(k:number,x:number,z:number){
  assert.equal(place(t,kg,{k,x,z,r:0,left:0,id:-1}),'')
  const a=t.lots.at(-1)!;a.left=0;return a
 }
 add(1,-4,0);add(3,0,-4)
 return {t,kg,add}
}
test('燃料槽與加油共用泵量，斷管封存，供水先給農場',()=>{
 const {t,kg,add}=setup()
 const tank=add(16,0,4),backup=add(16,4,4)
 add(15,4,0);add(4,4,-4)
 assert.equal(equip(t,kg,autoLines(t,'fuelLines'),'fuelLines'),'')
 t.water=600-capacity(t).flow+50
 step(t,kg)
 assert.equal(t.water,550)
 assert.equal(availableFuel(t),0)
 step(t,kg)
 assert.equal(t.water,250+capacity(t).flow)
 assert.equal(availableFuel(t),150)
 assert.ok(removeLot(t,kg,tank))
 assert.equal(link(t,door(t.lots[0]),door(t.lots[0]),true,'fuelLines'),'')
 assert.equal(availableFuel(t),0)
 assert.equal(capacity(t).product,0)
 assert.equal(tank.fuel,150)
 assert.equal(equip(t,kg,autoLines(t,'fuelLines'),'fuelLines'),'')
 tank.fuel=4900;backup.fuel=4000
 const ship={fuel:[0],cap:[7000],attached:[true],rebuild(){}} as unknown as Vessel
 const b={town:t,gave:0} as Base
 assert.equal(refuel(b,[],ship,6200),5000)
 assert.equal(ship.fuel[0],5000)
 assert.equal(pump(structuredClone(t),100),0)
 assert.equal(availableFuel(t),3900)
 step(t,kg)
 assert.equal(refuel(b,[],ship,9000),2000)
 assert.equal(b.gave,7000)
})
test('冷藏倉入庫和回送不重算，斷帶封存，讀檔後可清倉',()=>{
 const {t,kg,add}=setup()
 const cold=add(17,4,0)
 t.food=24
 assert.equal(equip(t,kg,autoLines(t,'belts')),'')
 assert.equal(conveyor(t).total,20)
 step(t,kg)
 assert.equal(cold.rations,10);assert.equal(t.food,14)
 assert.ok(removeLot(t,kg,cold))
 assert.equal(equip(t,kg,[]),'')
 cold.drain=true
 step(t,kg);assert.equal(t.food,14)
 const copy:Town=JSON.parse(JSON.stringify(t))
 assert.equal(equip(copy,kg,autoLines(copy,'belts')),'')
 step(copy,kg)
 assert.equal(copy.food,24)
 assert.equal(copy.lots.at(-1)?.rations,0)
 assert.equal(copy.manifest?.[0].mode,'fetch')
})
test('成熟聚落自願成長，占床及口糧，讀檔後成年再受訓，學院不占用研究室',()=>{
 const {t,kg,add}=setup()
 add(1,8,0);add(2,0,4);add(2,4,0);add(18,4,4);add(19,-4,4)
 add(3,8,4);add(10,-4,-4);add(5,4,-4)
 t.ending=1;t.streak=50;t.food=26
 t.cats=[{id:31,name:'栗',role:0},{id:32,name:'星',role:1}]
 for(let j=0;j<95;j++)step(t,kg)
 assert.equal(t.cats.length,2)
 t.target=3
 assert.equal(family(t),'')
 for(let j=0;j<90;j++)step(t,kg)
 assert.equal(t.cats.length,3)
 const baby=t.cats.at(-1)!
 assert.equal(baby.role,-1)
 assert.ok(enroll(t,31,baby.id))
 assert.equal(capacity(t).grown,3)
 const next:Town=JSON.parse(JSON.stringify(t))
 for(let j=0;j<adultDays;j++)step(next,kg)
 assert.equal(next.cats.length,3)
 assert.equal(enroll(next,31,baby.id),'')
 next.topic=1;next.notes=0
 for(let j=0;j<5;j++)step(next,kg)
 assert.equal(next.notes,5)
 assert.equal(next.cats[2].role,0)
 assert.equal(next.cats.length,3)
})
test('轉站旅客候船時只算一次，讀檔後保留專業與出生年齡，貨運不刷錢',()=>{
 const source=setup(),target=setup()
 const a={body:'near',town:source.t,name:'北站'} as Base,b={body:'near',town:target.t,name:'南站'} as Base
 const tank=source.add(16,0,4)
 tank.fuel=600
 equip(source.t,source.kg,autoLines(source.t,'fuelLines'),'fuelLines')
 source.t.age=800
 source.t.cats.push({id:42,born:1,name:'小滿',role:1,diploma:{1:{day:766,mentor:'栗'}}})
 target.add(2,4,0);target.t.food=9
 const q=relayQuote(a,b,0)!,w={funds:100}
 assert.equal(dispatchRelay(a,b,q,42,w),'')
 assert.equal(source.t.cats.length,0)
 assert.equal(target.t.cats.length,0)
 assert.ok(dispatchRelay(a,b,q,42,w))
 assert.equal(w.funds,94)
 const restored=JSON.parse(JSON.stringify(target.t))
 b.town=restored
 step(restored,target.kg);step(source.t,source.kg)
 assert.equal(restored.cats[0].diploma[1].mentor,'栗')
 assert.equal(restored.age-restored.cats[0].born,800)
 assert.equal(restored.cats.length,1)
 source.t.food=25
 assert.equal(dispatchRelay(a,b,q,0,w),'')
 assert.equal(source.t.food,5)
 assert.equal(step(restored,target.kg).cash,0)
 assert.equal(restored.food,27)
 assert.equal(tank.fuel,420)
 assert.equal(w.funds,88)
})
test('舊聚落無新欄位，已有到料、充電和在途補給可繼續結算',()=>{
 const {t,kg,add}=setup()
 const job=add(10,4,0)
 job.left=2;job.sent=1600
 t.lots[1].charge=10
 t.flight={kind:2,left:2,deposit:24}
 const copy:Town=JSON.parse(JSON.stringify(t))
 const stock=kg.slice()
 for(let i=0;i<3;i++)step(copy,stock,900)
 assert.deepEqual(stock,kg)
 assert.equal(copy.lots.at(-1)?.sent,2150)
 assert.equal(copy.lots.at(-1)?.left,0)
 assert.equal(copy.flight,undefined)
 assert.ok(copy.food>=20&&copy.food<=30)
 assert.equal(copy.lots[1].charge,21)
})
test('目的站失電仍可訂物資，恢復後候船者只入住一次',()=>{
 const {t,kg,add}=setup()
 add(2,4,0)
 t.sun=0
 t.flight={kind:1,left:1,origin:'東站',passenger:{name:'星',role:2,id:99}}
 step(t,kg)
 assert.ok(t.waiting);assert.equal(t.flight,undefined)
 t.flight={kind:2,left:1}
 step(t,kg)
 assert.equal(t.food,20)
 t.sun=14;step(t,kg);step(t,kg)
 assert.equal(t.waiting,undefined)
 assert.equal(t.cats.length,1)
 assert.equal(t.cats[0].name,'星')
})
test('研究樣本受前置、設施及職務約束，非原始職務亦可取得學院證書',()=>{
 const {t,kg,add}=setup()
 add(2,4,0);add(2,4,4);add(9,0,4);add(5,-4,-4);add(18,4,-4);add(4,8,0)
 t.cats=[{name:'A',id:42,role:1},{name:'B',id:43,role:9},{name:'C',id:44,role:1,training:[0,0,0]}]
 t.food=30;t.topic=4
 step(t,kg)
 assert.equal(t.notes,0)
 t.projects=[1]
 step(t,kg)
 assert.equal(t.notes,1)
 assert.equal(enroll(t,43,44),'')
 for(let i=0;i<5;i++)step(t,kg)
 assert.equal(t.notes,1)
 assert.equal(t.cats[2].diploma?.[9].mentor,'B')
 for(let i=0;i<4;i++)step(t,kg)
 assert.ok(t.projects.includes(4))
})
test('跨行星長航程不占補給泊位，滿倉等待再卸貨',()=>{
 const {t,kg}=setup()
 const q=relayQuote({town:t,body:'near'} as Base,{town:createTown(),body:'rust'} as Base,0)
 assert.ok(q&&q.days>8)
 t.incoming={kind:2,origin:'遠站',left:5}
 assert.equal(order(t,2),'')
 for(let i=0;i<6;i++)step(t,kg)
 assert.equal(t.food,20)
 assert.equal(t.incoming?.left,0)
 assert.equal(t.flight,undefined)
 t.food=10
 step(t,kg)
 assert.equal(t.food,30)
 assert.equal(t.incoming,undefined)
})
