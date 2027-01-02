import test from 'node:test';import assert from 'node:assert/strict';
import {SAMPLES,clone,walk,make} from '../src/sim/design.ts';import {trial,trialAsync,trialRunway} from '../src/sim/guide.ts';import {Vessel} from '../src/sim/vessel.ts';
const named=(n:string)=>SAMPLES.find(d=>d.name===n)!;
test('跑道商用客機海燕、信天翁採原生飛機物理，持續離地後短爬100m；不冒稱完成航班',()=>{
 for(const name of ['海燕','信天翁']){const d=named(name),before=JSON.stringify(d);assert.ok(trialRunway(d));const r=trial(d);
  assert.equal(r.mode,'runway');assert.equal(r.runway,'climb');assert.ok(r.maxAlt>=100&&r.maxAlt<150);assert.ok(r.elapsed!>0&&r.elapsed!<=120);assert.ok(r.peakSpeed!>45);
  assert.equal(r.safe,false);assert.equal(r.orbit,false);assert.equal(r.moon,'');assert.equal(r.dvOrbit,0);assert.equal(r.cause,'');assert.equal(JSON.stringify(d),before);}
});
test('同客機不裝燃料，真實試跑無法加速；不是假成功或火箭發射台誤報',()=>{
 const d=clone(named('信天翁'));walk(d.root,n=>n.fl=0);const r=trial(d);assert.equal(r.mode,'runway');assert.equal(r.runway,'no');assert.ok(r.peakSpeed!<1&&r.maxAlt<1&&r.elapsed!<=120);assert.match(r.cause,/燃料槽已空/);
});
test('空氣動力與純旋翼、混合火箭飛機分開；非跑道設計不被改判',()=>{
 const P=Math.PI,base:[string,...any[]]=['cock',{p:'gearN',a:P}],body:[string,...any[]]=['fuse',{p:'gearM',n:2,a:P-.75},{p:'wingL',n:2,a:P/2}];
 for(const motors of [['spike'],['jet1','spike']]){const d=make('火箭飛機驗收',[],[base,body,...motors]);const v=new Vessel(d);assert.ok(v.plane);assert.ok(v.aero.engines.some(e=>!e.i.def.engine!.jet&&!e.i.def.engine!.prop));assert.equal(trialRunway(d),false);}
 assert.equal(trialRunway(named('蜻蜓')),false);assert.equal(trialRunway(named('紙鳶')),true);
});
test('編輯器分批試算與同步跑道試飛結果相同，取消不留下過期報告',async()=>{
 const d=named('信天翁'),r=trial(d);assert.deepEqual(await trialAsync(d),r);assert.equal(await trialAsync(d,false,()=>false),null);
});

