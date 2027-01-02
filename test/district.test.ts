import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createTown,place,step,capacity} from '../src/sim/town.ts'

test('50 個獨立據點共千人運轉一年，單站失去農場不影響其他站',()=>{
 const t=createTown(),kg=[30000,12000,8000]
 const kinds=[...Array(9).fill(1),...Array(10).fill(2),...Array(10).fill(3),...Array(5).fill(10)]
 for(let x=-12;x<=12;x+=4)for(let z=-12;z<=12;z+=4){
  if(!kinds.length||!x&&!z)continue
  assert.equal(place(t,kg,{x,z,r:0,id:-1,left:0,k:kinds.pop()}),'')
  t.lots.at(-1)!.left=0
 }
 t.cats=Array.from({length:20},(_,i)=>({id:i+50,name:'居民'+i,role:1}))
 t.food=24
 assert.equal(capacity(t).grown,20)
 const sites=Array.from({length:50},()=>({town:structuredClone(t),stock:kg.slice()}))
 for(let i=0;i<382;i++)for(const s of sites)step(s.town,s.stock)
 for(const s of sites){
  assert.equal(s.town.streak,382)
  assert.equal(s.town.awards?.[2].day,30)
  assert.equal(s.town.awards?.[3].day,382)
  assert.equal(s.town.food,24)
  assert.equal(s.town.water,0)
 }
 const a=sites[0].town
 a.lots=a.lots.filter(l=>l.k!==10)
 for(let i=0;i<2;i++)for(const s of sites)step(s.town,s.stock)
 assert.equal(a.blackout,1)
 assert.equal(a.water,800)
 assert.ok(sites.slice(1).every(s=>s.town.streak===384))
})