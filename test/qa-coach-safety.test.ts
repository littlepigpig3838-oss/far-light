import test from 'node:test';import assert from 'node:assert/strict';
import {Vessel} from '../src/sim/vessel.ts';import {STARTER} from '../src/sim/design.ts';import {plan,Walk} from '../src/sim/steps.ts';import {coastLesson} from '../src/sim/coach-pace.ts';
test('真實小哨兵不備傘，等待捷徑不得替玩家開傘或掩蓋墜毀',()=>{
 const s=new Vessel(structuredClone(STARTER.find(q=>q.name==='小哨兵')!)),walk=new Walk(),landing=plan(s)!.at(-1)!;assert.equal(landing.coast,'landing');let last='',delay=0,sawChute=false,falling=false;
 for(let t=0;(s.phase==='pad'||s.phase==='fly')&&t<480;t+=.05){
  walk.look(s);const n=walk.now;if(n&&n.t!==last){last=n.t;delay=1.2;}
  delay-=.05;if(n?.key&&delay<=0){delay=1.6;if(n.key.code==='KeyO')s.feats.add(s.phase==='pad'?'sci':'sci@'+Math.floor(s.alt/1000));if(n.key.code==='Space'){if(n.t.includes('讓降落傘準備好'))sawChute=true;else s.tap();}}
  if(s.phase==='fly'&&s.airVel().dot(s.up())< -5&&s.radar()>25)falling=true;
  assert.equal(Boolean(coastLesson(s,landing)),false,'even a stale landing hint must refuse a ballistic fall without an armed parachute');
  s.advance(.05);
 }
 assert.ok(sawChute&&falling);assert.equal(s.phase,'dead');assert.match(s.cause,/降落傘|太快|撞/);
});
