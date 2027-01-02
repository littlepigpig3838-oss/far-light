import test from 'node:test'
import assert from 'node:assert/strict'
import {found,canFound} from '../src/sim/outpost.ts'
import {DAY} from '../src/sim/bodies.ts'
import {daylight,surveySite} from '../src/sim/site.ts'
import {step,order,place,fares} from '../src/sim/town.ts'
import {experiments,tested} from '../src/sim/science.ts'
import {linked} from '../src/sim/net.ts'
import {STARTER,SAMPLES,layout,SCOUT} from '../src/sim/design.ts'
import {Career,TECH} from '../src/sim/career.ts'
import {advise,autopilot} from '../src/sim/guide.ts'
import {Vessel} from '../src/sim/vessel.ts'
test('同一生涯從晨霧、觀測委託、入軌、無人登月、空站叫貨到回信',()=>{
const seen=new Set()
let c=new Career(),time=0
function learn(id){
 if(c.tech.has(id))return
 for(const n of TECH[id].need)learn(n)
 if(!c.learn(id))throw Error(id+' 需要 '+TECH[id].rp+' 現有 '+c.rp)
}
const land=SCOUT
for(const d of [...STARTER,SAMPLES[3],SAMPLES[0],land]){
 for(const {def} of layout(d.root).insts)while(!c.has(def))learn(c.lack(def.id).id)
 assert.deepEqual(c.locked(d),[])
 for(const j of c.jobs)if((j.k==='moss'||j.k==='tiny')&&!j.done&&!c.taken.includes(j))c.take(j.id)
 if(c.pay(d)<0)throw Error('funds')
 const s=new Vessel(d),moon=d===land,mass=s.mass
 if(moon)s.target='moon'
 let t=0,n=0
 while(n++<65000&&(s.phase==='pad'||s.phase==='fly')&&s.still0<60&&t<(moon?4e5:9000)){
  if(n%40===0&&s.phase==='fly'&&s.body.home&&linked(s,[])){
   const data=experiments(s)
   for(const q of data)if(!seen.has(q.key)){seen.add(q.key);c.science(q.key)}
   tested(s,data)
  }
  const a=advise(s);autopilot(s,a,.05)
  const dt=.05*(s.canRail?Math.max(1,a.warp):1)
  s.advance(dt);t+=dt
  if(!moon&&!s.crew&&s.orbited)break
 }
 time+=t
 const f={s,mass,deployed:0,sats:0,fresh:0,drove:0,solidOnly:false,ended:s.phase!=='fly',soft:Infinity,boosterHome:false}
 c.watch(f,time)
 if(s.body.home&&f.ended)c.close(f,time,s.cause)
 assert.notEqual(s.phase,'dead')
 if(moon){
  assert.equal(s.body.id,'near');assert.ok(canFound(s))
  const base=found([],s,time)
  const start=Math.floor(time/DAY)*DAY
  let town=surveySite(base,start)
  const kg=[0,0,0]
  function days(count){
   for(let i=0;i<count;i++){
    const r=step(town,kg)
    town.sun=daylight(base,start+town.age*DAY)
    c.rp+=r.rp;c.funds+=r.cash
   }
   town=JSON.parse(JSON.stringify(town))
  }
  function ship(kind){
   assert.ok(c.funds>=fares[kind])
   assert.equal(order(town,kind),'')
   c.funds-=fares[kind];days(7)
   assert.ok(!town.flight)
  }
  function build(k,x,z){
   assert.equal(place(town,kg,{k,x,z,id:-1,r:0,left:0}),'')
  }
  ship(0)
  build(1,-4,0);build(2,0,-4);build(3,4,-4);build(4,-4,-4)
  days(7);ship(1);ship(0)
  build(1,0,4);build(4,4,0)
  days(7);ship(1);ship(0)
  build(5,4,4);build(8,-4,4);build(9,8,0)
  days(14)
  assert.ok(town.ending);assert.equal(town.cats.length,2);assert.equal(town.blackout,0)
  town.topic=3;town.notes=0;days(7)
  assert.ok(town.projects.includes(3))
 }
 c=Career.load(c.save())
}
})