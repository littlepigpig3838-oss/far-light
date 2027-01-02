import test from 'node:test'
import assert from 'node:assert/strict'
import {Career,MONTH,YEAR} from '../src/sim/career.ts'
import {NEAR,floor} from '../src/sim/bodies.ts'
import {Vector3} from 'three'
import {surveySite,siteFrame,landingZones,obstructed} from '../src/sim/site.ts'
import {relief} from '../src/sim/town.ts'
import type {Base} from '../src/sim/outpost.ts'
import type {Vessel} from '../src/sim/vessel.ts'

test('快轉保留存款，停撥後有支出才補足，無新里程碑不滾利',()=>{
 const c=new Career()
 assert.equal(c.support(12),480)
 c.tick(3*MONTH+1)
 assert.ok(c.funds<=740)
 c.tick(YEAR*12)
 assert.ok(c.funds<=740)
 const rich=new Career()
 rich.funds=20000;rich.trust=100
 rich.tick(2*YEAR)
 assert.equal(rich.funds,20000)
 assert.equal(rich.commit,160)
 rich.funds=2
 rich.tick(2*YEAR+MONTH+1)
 assert.equal(rich.funds,2)
 assert.ok(rich.grant>0)
 assert.equal(c.funds,260)
 assert.equal(c.grant,480)
})
test('同一星球、地表和軌道各自限額，拆站重建或分期讀檔不可重領',()=>{
 const c=new Career(),m={rp:6,fund:112}
 for(let i=0;i<3;i++)assert.deepEqual(c.report(NEAR,false,m),m)
 const d=Career.load(c.save())
 assert.deepEqual(d.report(NEAR,false,m),{rp:0,fund:0})
 assert.deepEqual(d.report(NEAR,true,{rp:50,fund:1500}),{rp:18,fund:336})
 assert.deepEqual(d.fieldBudget(NEAR,true).spent,c.fieldBudget(NEAR,false).spent)
})
test('正式站取樣與飛行座標一致，地表載具保留降落空間',()=>{
 const b={body:NEAR.id,dir:[1,0,0]} as Base
 const t=surveySite(b),f=siteFrame(b)
 assert.equal(t.heights!.length,1089)
 assert.ok(Math.abs(relief(t,6,4)*3-floor(NEAR,f.dir(6,4))+floor(NEAR,f.dir(0,0)))<.006)
 const ship={body:NEAR,phase:'landed',toFixed:()=>f.dir(6,4),agg:{pts:[]}} as unknown as Vessel
 const zones=landingZones(b,[ship])
 assert.ok(obstructed(zones,{k:1,x:6,z:4,r:0,id:-1,left:0}))
 assert.ok(!obstructed(zones,{k:1,x:-6,z:-4,r:0,id:-1,left:0}))
 assert.ok(new Vector3(...b.dir).dot(f.dir(6,4))>0)
})