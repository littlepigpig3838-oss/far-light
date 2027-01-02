import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recall,revisit,createTown,place,step,capacity,enroll,pauseLesson,order} from '../src/sim/town.ts'
test('旅客回訪補紀念品，取消清除回訪，不重領獎金、不重計人次',()=>{
 const {t,kg}=setup()
 for(const [k,x,z] of [[1,-4,-4],[9,-4,4],[8,4,-4],[2,8,0]]){
  assert.equal(place(t,kg,{k,x,z,r:0,left:0,id:-1}),'')
  t.lots.at(-1)!.left=0
 }
 t.topic=0;t.projects=[3];t.visits=3;t.souvenirs=[0,2]
 assert.ok(revisit(t,2))
 assert.equal(revisit(t,1),'')
 recall(t)
 assert.equal(t.replay,undefined)
 assert.equal(revisit(t,1),'')
 for(let j=0;j<9;j++)assert.equal(step(t,kg).cash,0)
 assert.equal(t.visits,3)
 assert.equal(t.awards?.[4].day,9)
 assert.ok(revisit(t,1))
})
test('接駁新住民跳過舊名冊已使用的識別碼',()=>{
 const {t,kg}=setup()
 assert.equal(place(t,kg,{k:2,x:8,z:0,r:0,left:0,id:-1}),'')
 t.lots.at(-1)!.left=0
 t.serial=31
 t.sun=14
 assert.equal(order(t,1),'')
 for(let j=0;j<3;j++)step(t,kg)
 assert.deepEqual(t.cats.map(a=>a.id),[31,32,33])
})
function setup(){
 const t=createTown(),kg=[8000,5000,2000]
 for(const [k,x,z] of [[1,0,4],[2,4,0],[5,0,-4],[4,-4,0],[3,4,4]]){
  assert.equal(place(t,kg,{k,x,z,r:0,left:0,id:-1}),'')
  t.lots.at(-1)!.left=0
 }
 t.cats=[{name:'栗子',id:31,role:0},{name:'星禾',id:32,role:1}]
 t.food=28;t.study=1;t.topic=1
 return {t,kg}
}
test('師生不重複值勤，停課讀檔後續修，結業不增員，持證首日樣本不重複',()=>{
 const {t,kg}=setup()
 assert.ok(enroll(t,32,32))
 assert.equal(capacity(t).water,110)
 assert.equal(enroll(t,32,31),'')
 assert.equal(capacity(t).water,100)
 step(t,kg);step(t,kg)
 assert.equal(t.notes,0)
 pauseLesson(t)
 const copy=structuredClone(t)
 assert.equal(enroll(copy,32,31),'')
 for(let i=0;i<3;i++)step(copy,kg)
 assert.equal(copy.cats.length,2)
 assert.equal(copy.cats[0].role,1)
 assert.equal(copy.cats[0].diploma?.[1].mentor,'星禾')
 assert.equal(copy.lesson,undefined)
 assert.ok(enroll(copy,32,31))
 step(copy,kg);assert.equal(copy.notes,2)
 step(copy,kg);assert.equal(copy.notes,3)
})
test('觀測室夜停不累積課時，導師返航結束課程',()=>{
 const {t,kg}=setup()
 assert.equal(enroll(t,32,31),'')
 t.sun=0;t.lots[1].charge=21;t.lots[3].nightStop=true
 step(t,kg)
 assert.equal(t.cats[0].training,undefined)
 t.sun=12
 assert.equal(order(t,3),'')
 for(let i=0;i<3;i++)step(t,kg)
 assert.equal(t.cats.length,1)
 assert.equal(t.lesson,undefined)
 assert.equal(t.cats[0].training?.[1],2)
})