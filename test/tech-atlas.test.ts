import {newWorld} from '../src/sim/world.ts';import test from 'node:test';import assert from 'node:assert/strict';
import {Career,TECH,TECHS} from '../src/sim/career.ts';
import {BLUEPRINTS,blue,matchesBlueprint,goals,researchSlotCount,trackBlueprint,planUnion,materialsFor,branchCosts,knowledgeOptions,nextPlayableAction,routeBudget} from '../src/sim/tech-atlas.ts';
test('all T/R blueprints have research roots and their entire trees are acyclic',()=>{
 const seen=new Set<string>(),active=new Set<string>();function visit(id:string){assert.ok(TECH[id],id);assert.ok(!active.has(id),'cycle '+id);if(seen.has(id))return;active.add(id);TECH[id].need.forEach(visit);active.delete(id);seen.add(id);}
 for(const b of BLUEPRINTS)for(const p of b.paths)p.forEach(visit);TECHS.forEach(t=>visit(t.id));assert.equal(new Set(BLUEPRINTS.map(b=>b.group)).size,18);assert.equal(['metalT','plantT','cityT','massT'].reduce((n,id)=>n+TECH[id].rp,0),134);
});
test('six post-worksite academic routes sum actual unique costs; no double billing for shared roots',()=>{
 const c=new Career();const rows=branchCosts(c);assert.deepEqual(rows.map(r=>r.total),[152,296,348,368,374,590]);c.researchPath(['land2','power1']).missing.forEach(t=>c.tech.add(t.id));assert.deepEqual(branchCosts(c).map(r=>r.total),[0,144,196,216,222,438]);
 const p=planUnion(c,['beds','loop','refinery'],[]);assert.equal(p.total,438);assert.equal(new Set(p.missing.map(t=>t.id)).size,p.missing.length);
});
test('equipment tracking shares three slots with normal research and survives save/reload; no deduction',()=>{
 const c=new Career();c.rp=10;c.targets=['power1'];assert.equal(trackBlueprint(c,'beds'),true);assert.equal(trackBlueprint(c,'survey'),true);assert.equal(trackBlueprint(c,'missing'),false);assert.equal(trackBlueprint(c,'loop'),false);const d=Career.load(c.save());assert.equal(d.rp,10);assert.deepEqual(goals(d),['beds','survey']);assert.equal(researchSlotCount(d),3);assert.ok(trackBlueprint(d,'beds'));assert.ok(trackBlueprint(d,'loop'));assert.equal(d.tech.size,1);
});
test('OR chooses cheapest combined path; lookup recognises equipment, real costs, selectable knowledge',()=>{
 const c=new Career();assert.deepEqual(planUnion(c,['survey'],['lab']).ids.includes('lab'),true);c.tech.add('rover1');assert.equal(planUnion(c,['survey'],[]).total,0);assert.ok(matchesBlueprint('T3 工地').some(x=>x.id==='worksite'));assert.ok(matchesBlueprint('溫室').length);assert.deepEqual(materialsFor(blue('beds')!).find(i=>i.name==='居住艙')!.kg,[400,100,50]);
 const q=knowledgeOptions(c);assert.equal(new Set(q.map(x=>x.id)).size,q.length);assert.ok(q.some(x=>x.id==='a-ground'));c.best['job:a-ground']=1;assert.ok(!knowledgeOptions(c).some(x=>x.id==='a-ground'));
});

test('route projections remove earned milestones, adjust for rivals and never count manned-only records for unmanned path',()=>{
 const c=new Career();assert.ok(matchesBlueprint('T1').every(b=>b.group==='T1'));const before=routeBudget(c,false);
 assert.ok(before.miles.some(x=>x.id==='high'));c.first.high={who:'north',t:1};assert.equal(routeBudget(c,false).miles.find(x=>x.id==='high')?.rp,4);c.mine.high=0;
 assert.ok(!routeBudget(c,false).miles.some(x=>x.id==='high'));for(const t of c.researchPath(['station']).missing)c.tech.add(t.id);
 assert.ok(routeBudget(c,true).miles.some(x=>x.id==='crew'));assert.ok(!routeBudget(c,false).miles.some(x=>x.id==='crew'));assert.match(nextPlayableAction(new Career(),blue('worksite')!),/晨霧/);
});

test('verified expedition locations count only unclaimed objectives the chosen crew can equip',()=>{
 const w=newWorld(),c=new Career();c.tech=new Set(TECHS.map(x=>x.id));w.surveys=[{b:'hoar'},{b:'hoar'},{b:'skip'},{b:'no-such-place'}] as any;
 const a=routeBudget(c,false,w),b=routeBudget(c,true,w);assert.ok(a.expeditions.some(q=>q.id==='survey:near'));assert.ok(!a.expeditions.some(q=>q.id==='survey:hoar'));assert.equal(b.expeditions.filter(q=>q.id==='survey:hoar').length,1);assert.equal(b.expeditions.every(q=>q.rp===6),true);
 w.done['survey:skip']=0;assert.equal(routeBudget(c,false,w).total,a.total-6);assert.equal(routeBudget(c,true,w).total,b.total-6);assert.equal(c.rp,0);
});

test('real starter balloon earns a nonrepeating profile key using two measured heights and no new research',async()=>{
 const {WeatherDemo}=await import('../src/ui/tutorial-ux.ts'),{experiments,tested}=await import('../src/sim/science.ts'),{profileObservations}=await import('../src/sim/tech-atlas.ts');
 const d=new WeatherDemo(),v=d.ship,c=new Career();assert.equal(c.locked(v.design).length,0);assert.equal(profileObservations(v).length,0);tested(v,experiments(v));d.act();
 for(let i=0;i<180&&v.alt<850;i++)d.tick(10);
 assert.ok(v.alt>=850&&v.alt<2500);const q=profileObservations(v);assert.equal(q.length,1);assert.equal(q[0].key,'profile:home:shore');assert.deepEqual(q,profileObservations(v));assert.match(q[0].text,/測點溫差/);assert.equal(c.rp,0);
});
