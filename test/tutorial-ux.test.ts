import test from 'node:test';
import assert from 'node:assert/strict';
import { Career, MONTH, dateOf,nextMonth } from '../src/sim/career.ts';
import { STARTER, SAMPLES } from '../src/sim/design.ts';
import { Vessel } from '../src/sim/vessel.ts';
import { launchAlternatives, assessWindow, retryTerms, starterBrief, nextFlightAction, WeatherDemo } from '../src/ui/tutorial-ux.ts';
test('new career gives achievable balloon before research, cash and knowledge are not fabricated',()=>{
 const c=new Career(),d=STARTER[0],h=starterBrief(c);
 assert.equal(c.funds,260);assert.equal(c.rp,0);assert.equal(c.locked(d).length,0);assert.equal(h.loan,false);assert.ok(h.cost<=260);assert.ok(h.fund>0&&h.rp>0&&h.rocket>0&&h.field>0);
 const s=retryTerms(c,d,MONTH-.5);assert.equal(s.next,dateOf(nextMonth(MONTH-.5)));assert.equal(s.until,1);c.funds=0;assert.equal(retryTerms(c,d,0).loan,true);
});
test('same drawing shows unopened and recovered stock separately without mutating real save',()=>{
 const c=new Career(),d=STARTER[0];c.funds=2000;c.grant=40;const v=new Vessel(d);assert.equal(c.buy(v,1),'');const stock=c.depot[0];assert.ok(stock);c.depot.push({...structuredClone(stock),id:stock.id+1,uses:1,wet:true});
 const before=JSON.stringify(c);const q=launchAlternatives(c,d,0);assert.equal(q.rows.length,3);assert.ok(q.rows.every(r=>r.available));assert.equal(q.current.cash,c.bill(d));assert.ok(q.rows[0].cash>q.rows[1].cash);assert.ok(q.rows[1].cash<q.rows[2].cash);assert.equal(JSON.stringify(c),before);
 c.depot=[];assert.deepEqual(launchAlternatives(c,d,0).rows.map(r=>r.available),[true,false,false]);assert.match(assessWindow(2,1),/錯過/);assert.match(assessWindow(2,2),/剛好/);assert.match(assessWindow(2,3),/提前/);assert.equal(assessWindow(2,null),'未指定窗口');
});
test('action advice recognises weather balloon and plane; isolated weather trial really flies',()=>{
 assert.match(nextFlightAction(STARTER[0]),/氣球/);assert.match(nextFlightAction(SAMPLES.find(d=>d.name==='海燕')!),/跑道/);
 const demo=new WeatherDemo();demo.act();for(let k=0;k<30&&demo.ship.radar()<200;k++)demo.tick(10);assert.equal(demo.ship.phase,'fly');assert.ok(demo.ship.radar()>=200);demo.act();assert.equal(demo.ship.chute,'armed');demo.act();assert.equal(demo.ship.deployed,false);for(let k=0;k<150&&demo.ship.phase==='fly';k++)demo.tick(10);assert.ok(['landed','splashed'].includes(demo.ship.phase),demo.ship.phase);assert.equal(demo.ship.feats.has('loan'),false);
});
