import test from 'node:test';
import assert from 'node:assert/strict';
import {Career,YEAR} from '../src/sim/career.ts';
import {DAY,NEAR} from '../src/sim/bodies.ts';
import {first} from '../tools/first.ts';
import {bookService,settleService,prepareService} from '../src/sim/services.ts';
import {step} from '../src/sim/town.ts';
import {loadWorld} from '../src/sim/world.ts';
import {fixture} from '../tools/late-fixture.mjs';

// The checkpoint for this case is *earned* with a real physics flight; no all-tech seed.
test('開局氣球照教練指令回收，同一生涯可選儀器或探空火箭，未選分支不互相污染',()=>{
 const c=new Career(),{s}=first('晨霧');assert.ok(['landed','splash'].includes(s.phase));assert.ok(s.maxAlt>1000);
 assert.ok(c.pay(s.design)>=0);const mass=s.mass;
 c.watch({s,mass,deployed:0,sats:0,fresh:0,drove:0,solidOnly:true,ended:true,soft:s.touchSpeed,boosterHome:false},s.t);
 assert.ok(c.rp>=8,'returned balloon should earn either branch');const snap=c.save(),rp=c.rp,funds=c.funds;
 for(const [id,other,price] of [['field','rocket1',6],['rocket1','field',8]] as const){
  const b=Career.load(snap);assert.ok(b.learn(id));const after=Career.load(b.save());
  assert.ok(after.tech.has(id));assert.ok(!after.tech.has(other));assert.equal(after.rp,rp-price);assert.equal(after.funds,funds);
 }
 assert.deepEqual([...Career.load(snap).tech],['start']);
});

// One synthetic later-stage station checkpoint, branched before any choices.
// We test economy settlement, not 1 / 10 real years of hands-on play.
// Physics time and daily finance are two clocks: world settlement visits each
// elapsed day even at maximum warp; monthly career tick may run in batches.
function replay(branch:'idle'|'existing-contract'|'new-observation',years:1|10,mode:'daily'|'warp'|'reload',start:{slot:string}){
 const o=JSON.parse(start.slot);let w=loadWorld(o.world),c=Career.load(o.career);
 const sday=w.day,end=sday+years*(YEAR/DAY),orig=c.funds;
 if(branch==='existing-contract')assert.equal(bookService(w,w.bases[0],c,'rescue',1,sday),'');
 let paid=0,obtained=0;for(let d=sday+1;d<=end;d++){
  if(mode==='daily'||d===end)c.tick(d*DAY);
  const t=w.bases[0].town!;
  if(t.service){prepareService(t,d);step(t,w.bases[0].plant!.kg);paid+=settleService(t,c,d,w);}
  if(branch==='new-observation'&&(d===sday+15||d===end)){
   // Inject one legitimate observation receipt at the settlement boundary,
   // then attempt to deliver that identical receipt again after the time jump.
   const r=c.report(NEAR,false,{rp:5,fund:40,papers:['near/surface/0/']});c.funds+=r.fund;c.rp+=r.rp;obtained+=r.fund;
  }
  w.day=d;
  if(mode==='reload'&&(d===sday+4||d===sday+15||d===end-1)){c.tick(d*DAY);c=Career.load(c.save());w=loadWorld(JSON.parse(JSON.stringify(w)));}
 }
 assert.ok(c.grant>=0&&Number.isFinite(c.grant));if(c.grant>=c.supportLimit())assert.equal(c.support(120),0);assert.equal(c.funds,orig+paid+obtained-(branch==='existing-contract'?24:0));
 if(branch==='existing-contract'){assert.equal(paid,70);assert.equal(w.bases[0].town!.serviceHistory!.length,1);}
 else assert.equal(paid,0);if(branch==='new-observation')assert.equal(obtained,40);
 return {funds:c.funds,grant:c.grant,month:c.month,rp:c.rp,paid,obtained,receipts:w.bases[0].town!.serviceHistory??[]};
}
for(const years of [1,10] as const)test('同檔三分支：放置、有限履約、新探索；逐日、快轉、重讀 '+years+' 年',()=>{
 const seed=fixture();for(const k of ['idle','existing-contract','new-observation'] as const){const day=replay(k,years,'daily',seed);
 assert.deepEqual(replay(k,years,'warp',seed),day,k+' warp');assert.deepEqual(replay(k,years,'reload',seed),day,k+' reload');}
});
