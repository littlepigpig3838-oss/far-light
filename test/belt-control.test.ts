import test from 'node:test';import assert from 'node:assert/strict';import {autoLines,catalog,conveyor,createTown,door,type Lot} from '../src/sim/town.ts';import {setGate,router} from '../src/sim/belt-control.ts';
test('分流方向與吞吐跟實鋪格走；兩支線共用主幹上限，重讀保留',()=>{
 const t=createTown();t.sun=6;const add=(k:number,x:number,z:number,left=0)=>{const l:Lot={k,x,z,r:0,id:t.lots.length,left};t.lots.push(l);return l;};
 add(13,-5,-6);const a=add(2,8,8,catalog[2][4]),b=add(2,-8,8,catalog[2][4]);t.belts=autoLines(t,'belts');const head=door(t.lots[0]);assert.equal(setGate(t,head,'out',75),'');const d=conveyor(t);assert.equal(d.total,75);
 assert.equal(setGate(t,head,'in',75),'');assert.equal(conveyor(t).total,0);assert.equal(setGate(t,head,'both',2000),'');assert.equal(setGate(t,door(a),'off',0),'');const e=conveyor(structuredClone(t));assert.ok(e.loads.some(l=>l.lot.id===b.id));assert.ok(!e.loads.some(l=>l.lot.id===a.id));assert.equal(router(t).max([door(a)],true),0);
});