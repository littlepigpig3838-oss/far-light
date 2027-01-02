import test from 'node:test'
import assert from 'node:assert/strict'
import {Career,TECHS,MONTH,YEAR} from '../src/sim/career.ts'
import {shipment} from '../src/sim/plant.ts'
test('只缺 800 kg 電子時不載金屬，保留量、優先材料及噸位生效',()=>{
 const rule={target:[0,0,800],first:2,limit:1000,reserve:[0,0,0]} as const
 const f={...rule,target:[0,0,800] as [number,number,number],reserve:[0,0,0] as [number,number,number]}
 assert.deepEqual(shipment([9000,0,1000],[0,0,0],1000,f),[0,0,800])
 assert.deepEqual(shipment([9000,0,1000],[0,0,800],1000,f),[0,0,0])
 f.target[0]=9000;f.reserve[2]=300
 assert.deepEqual(shipment([9000,0,1000],[0,0,0],1000,f),[300,0,700])
})
import {STARTER} from '../src/sim/design.ts'
import {createTown,place,queue,prioritize,autoLines,planLayout,conveyor,step,layout,demolition} from '../src/sim/town.ts'

test('十年閒置無法把專款變現，舊現金保留，發射核銷只一次',()=>{
 const c=new Career(),d=STARTER[0]
 c.tick(3*MONTH)
 assert.equal(c.funds,260)
 const aid=c.subsidy(d)
 assert.ok(aid>0)
 const old=Career.load(JSON.stringify({funds:740,tech:['start']}))
 assert.equal(old.grant,0);assert.equal(old.funds,740)
 assert.equal(c.bill(d),c.gross(d)-aid)
 assert.ok(c.pay(d)>=0)
 assert.equal(c.share,0)
 const next=Career.load(c.save())
 next.tick(YEAR*10)
 assert.equal(next.subsidy(d),0)
 assert.equal(next.funds,260)
 const daily=new Career()
 for(let i=1;i<=3600;i++)daily.tick(YEAR*i/360)
 const idle=new Career();idle.tick(10*YEAR)
 assert.equal(idle.grant,daily.grant)
 assert.equal(idle.funds,daily.funds)
})
test('科技聯集與工地分流，目標跨讀檔保留，所有前置可解',()=>{
 const c=new Career()
 const done=new Set<string>()
 for(const t of TECHS){
  const path=c.researchPath([t.id]).missing
  done.clear();done.add('start')
  for(const node of path){assert.ok(node.need.every(n=>done.has(n)),node.id);done.add(node.id)}
 }
 const site=['power1','land2']
 assert.deepEqual([['rocket1'],['orbit1'],['sat'],site,...['tour','metalT','mineT','station2'].map(id=>[...site,id]),[...site,'mineT','station2']].map(ids=>c.researchPath(ids).total),[8,50,82,152,296,348,368,374,590])
 c.targets=site
 assert.deepEqual(Career.load(c.save()).targets,site)
 c.tech.add('rocket1');c.rp=10
 assert.equal(c.researchPath(site).gap,134)
})
test('工區藍圖整批試算，缺料與著陸物阻擋不寫入，暫停與插隊同步車輛及輸送帶',()=>{
 const t=createTown(),kg=[9000,5000,5000]
 for(const [x,k] of [[0,1],[4,2],[-4,3]])assert.equal(place(t,kg,{k,x,z:4,r:0,left:0,id:-1}),'')
 const copy=createTown(),plan=layout(t),before=JSON.stringify(copy)
 assert.match(planLayout(copy,[0,0,0],plan).error,/缺/)
 assert.match(planLayout(copy,kg,plan,l=>l.k===3).error,/降落/)
 const q=planLayout(copy,kg,plan)
 assert.ok(q.copy&&q.copy.belts?.length)
 assert.equal(JSON.stringify(copy),before)
 const a=t.lots[1],b=t.lots[3]
 a.left=0;t.belts=autoLines(t,'belts');b.hold=true
 assert.ok(!conveyor(t).loads.some(m=>m.lot===b))
 step(t,kg);assert.equal(b.sent,undefined)
 prioritize(t,b);assert.equal(queue(t)[0],b)
 assert.ok(conveyor(t).loads.some(m=>m.lot===b))
 assert.match(demolition(t,kg,b),/回收/)
 assert.equal(t.lots.length,4)
})