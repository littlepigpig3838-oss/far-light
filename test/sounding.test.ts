import test from 'node:test';import assert from 'node:assert/strict';
import {DAY} from '../src/sim/bodies.ts';
import {Vessel} from '../src/sim/vessel.ts';
import {make} from '../src/sim/design.ts';
import {fieldDirection,fieldFor} from '../src/sim/frontier.ts';import {newPlant} from '../src/sim/plant.ts';
import {soundingStart,soundingRequest,soundingQuote,soundingAbort,advanceSounding,soundingCharge,type Sounding} from '../src/sim/sounding.ts';
import {soundingPanel,soundingAction} from '../src/ui/sounding.ts';
import type {Base} from '../src/sim/outpost.ts';type B=Base&{sounding?:Sounding};
const craft=(parts:string[])=>new Vessel(make('探測',[],parts));
const mk=(body:string)=>{const b={body,id:'b1',air:false,dir:fieldDirection(fieldFor(body)!),plant:newPlant(),log:[]} as unknown as B;b.plant!.kg=[500,500,500];return b}
const close=(a:number,b:number)=>assert.ok(Math.abs(a-b)<1e-7);
const step=(b:B,M:Vessel[],op:'lower'|'scan'|'recover'|'raise',t:number)=>{assert.equal(soundingRequest(b,M,op,t),'');const d=b.sounding!.pending!.due;assert.equal(advanceSounding(b,M,d-1),false);assert.equal(advanceSounding(b,M,d),true);return d};
test('近月洞口需地點、雷達及真建材；下放耗電、時間未到不改深度',()=>{
 const b=mk('near'),M=[craft(['probe','gpr','batL'])];const stock=[...b.plant!.kg];assert.match(soundingStart(b,[craft(['probe'])],0),/雷達/);
 b.dir=[1,0,0];assert.match(soundingStart(b,M,0),/考察範圍/);assert.deepEqual(b.plant!.kg,stock);b.dir=fieldDirection(fieldFor('near')!);
 assert.equal(soundingStart(b,M,0),'');assert.deepEqual(b.plant!.kg,[440,485,480]);assert.match(soundingStart(b,M,0),/已架設/);
 const e=soundingCharge(M),q=soundingQuote(b,M,'lower',0);assert.equal(soundingRequest(b,M,'lower',0),'');close(soundingCharge(M),e-q.energy);assert.equal(b.sounding!.depth,0);
 assert.match(soundingRequest(b,M,'lower',1),/進行/);assert.equal(advanceSounding(b,M,q.due-1),false);assert.equal(advanceSounding(b,M,q.due),true);assert.equal(b.sounding!.depth,30);
});
test('洞穴深樣只能在實際深度採集並回收至站，存讀中的作業不重扣電或領取',()=>{
 const b=mk('near'),M=[craft(['probe','gpr','batL'])];soundingStart(b,M,0);let t=step(b,M,'lower',0);assert.match(soundingRequest(b,M,'scan',t),/深度/);
 t=step(b,M,'lower',t);assert.equal(b.sounding!.depth,60);assert.equal(soundingRequest(b,M,'scan',t),'');const copy=structuredClone(b),due=copy.sounding!.pending!.due,e=soundingCharge(M);
 assert.equal(advanceSounding(copy,M,due),true);close(soundingCharge(M),e);assert.equal(M[0].samples.length,0);assert.ok(copy.sounding!.sample);
 assert.equal(advanceSounding(copy,M,due+1),false);t=step(copy,M,'recover',due);assert.equal(copy.sounding!.depth,0);assert.equal(M[0].samples.length,1);assert.match(M[0].samples[0],/洞壁/);assert.equal(copy.sounding!.results.length,1);assert.equal(advanceSounding(copy,M,t+DAY),false);
});
test('海湖無人潛標需要同船測量設備；中途取消不退電、不瞬移；水樣與洞樣不同',()=>{
 const b=mk('veil'),M=[craft(['probe','baro','batL'])];assert.equal(soundingStart(b,M,0),'');const e=soundingCharge(M);
 assert.equal(soundingRequest(b,M,'lower',0),'');assert.equal(soundingAbort(b,1),'');assert.ok(soundingCharge(M)<e);assert.equal(b.sounding!.depth,0);assert.equal(advanceSounding(b,M,DAY),false);
 let t=step(b,M,'lower',DAY);t=step(b,M,'lower',t);assert.equal(b.sounding!.depth,80);t=step(b,M,'scan',t);t=step(b,M,'recover',t);assert.match(M[0].samples[0],/湖底/);assert.equal(b.sounding!.results.length,1);
});
test('低能量、有船員時可慢速手搖返還；無船員也無電時不允許虛構回收',()=>{
 const b=mk('near'),M=[craft(['probe','gpr','batL'])];soundingStart(b,M,0);const t=step(b,M,'lower',0);M[0].charge=0;
 assert.match(soundingQuote(b,M,'recover',t).why,/不足/);const v=craft(['pod']);v.crew=1;v.charge=0;
 const q=soundingQuote(b,[v],'recover',t);assert.equal(q.energy,0);assert.ok(q.manual);assert.equal(soundingRequest(b,[v],'recover',t),'');assert.equal(advanceSounding(b,[v],q.due-1),false);assert.equal(advanceSounding(b,[v],q.due),true);assert.equal(b.sounding!.depth,0);
});
test('介面實際掛點可推進、取消與報告深度，未操作不改舊站',()=>{
 const b=mk('near'),M=[craft(['probe','gpr','batL'])];assert.match(soundingPanel(b,M,0),/soundstart/);assert.equal(b.sounding,undefined);
 assert.equal(soundingAction(b,M,'soundstart',0),'');assert.match(soundingPanel(b,M,0),/soundlower/);assert.equal(soundingAction(b,M,'soundlower',0),'');assert.match(soundingPanel(b,M,0),/soundabort/);assert.match(soundingPanel(b,M,0),/industryWait/);
});
