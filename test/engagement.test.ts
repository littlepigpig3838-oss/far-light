import test from 'node:test';import assert from 'node:assert/strict';import {Vector3} from 'three';
import {BODY} from '../src/sim/bodies.ts';import {Vessel} from '../src/sim/vessel.ts';import {make} from '../src/sim/design.ts';import {digCell,relic,type Dig} from '../src/sim/extras.ts';import {Career,TECH,JOBS,JOB,isAuto} from '../src/sim/career.ts';import {newWorld,loadWorld} from '../src/sim/world.ts';
import {inspectRelic,relicOptions,relicId,settleRelics,chooseWork,eligibleWork,type EngagementState} from '../src/sim/engagement.ts';import {relicChoices,workChooser} from '../src/ui/engagement.ts';import type {World} from '../src/sim/world.ts';
type W=World&{engagement?:EngagementState};
const makeShip=(parts:string[])=>new Vessel(make('探索車',[],parts));const D=(body='near',n=0,angle=0):Dig=>({b:body,n,d:[Math.cos(angle),0,Math.sin(angle)],got:false});
function locate(v:Vessel,q:Dig,offset=0){v.body=BODY[q.b];v.phase='landed';const d=new Vector3(...q.d).applyAxisAngle(new Vector3(0,1,0),offset/v.body.radius+v.spinAngle);v.r.copy(d).multiplyScalar(v.body.radius+100);v.v.set(v.body.spin*v.r.z,0,-v.body.spin*v.r.x);}
const snapshot=(w:W)=>loadWorld(JSON.parse(JSON.stringify(w))) as W;
test('固定六星 seed 8844 行為原為90點/15全域描述；原場地種子與點數不因新版改變',()=>{
 let all:string[]=[];for(const b of [BODY.near,BODY.rust,BODY.rime,BODY.lamp,BODY.reef,BODY.glass]){let old:Dig[]=[];for(let i=0;i<9&&old.length<15;i++){const v=new Vector3(Math.cos(i*.54),.12,Math.sin(i*.54)).normalize();old.push(...digCell(b,v,8844,old))}assert.equal(old.length,15);all.push(...old.map(relic))}assert.equal(all.length,90);assert.equal(new Set(all).size,15);
});
test('首發挖掘保留12知識、舊收藏不重算、重複仍可收藏但不同世界/同地有不同收益',()=>{
 const w=newWorld() as W,v=makeShip(['probe','seek']),a=D(),b=D('near',0,.0002),c=D('rust',0,.0004);let digs=[a,b,c];
 locate(v,a);assert.equal(inspectRelic(w,v,a,digs,'excavate','舊船').reward,12);assert.equal(a.got,true);assert.equal(inspectRelic(w,v,a,digs,'excavate','舊船').ok,false);
 locate(v,b);assert.equal(inspectRelic(w,v,b,digs,'excavate','同地').reward,3);locate(v,c);assert.equal(inspectRelic(w,v,c,digs,'excavate','新星').reward,7);assert.equal(Object.values(w.engagement!.records).length,3);
 const old=newWorld() as W,q=D('near',0,.0007),legacy={...D('near'),got:true,foundAt:5};locate(v,q);assert.equal(inspectRelic(old,v,q,[legacy,q],'excavate','新航').reward,3);assert.equal(legacy.got,true);
});
test('地質兩點需要真儀器、不同位置至少12m和每筆18電，存讀後不能連按或多領',()=>{
 let w=newWorld() as W;const q=D('rime',2),v=makeShip(['probe','seek','gpr','batL']);locate(v,q,40);
 assert.equal(inspectRelic(w,v,q,[q],'excavate','無法夠到').ok,false);const before=v.charge,r=inspectRelic(w,v,q,[q],'survey','測量');
 assert.equal(r.ok,true);assert.equal(r.done,false);assert.equal(q.got,false);assert.equal(v.charge,before-18);w=snapshot(w);
 assert.match(inspectRelic(w,v,q,[q],'survey','重按').detail,/至少相距12m/);assert.equal(v.charge,before-18);
 locate(v,q,56);const s=inspectRelic(w,v,q,[q],'survey','測量');assert.equal(s.done,true);assert.equal(s.reward,16);assert.equal(v.charge,before-36);assert.equal(q.got,true);assert.match(s.detail,/含冰|儀器/);assert.equal(inspectRelic(w,v,q,[q],'excavate','其他方式').ok,false);
});
test('機械臂取回樣本要耗電及實際返回母星地表，軌道/死船不付款，讀檔付款一次',()=>{
 let w=newWorld() as W;const q=D('veil',1),v=makeShip(['probe','seek','arm','batL']);locate(v,q,0);
 const e=v.charge,r=inspectRelic(w,v,q,[q],'retrieve','回程');assert.equal(r.done,true);assert.equal(r.reward,0);assert.equal(v.charge,e-24);assert.equal(v.samples[0],r.sample);assert.equal(q.got,true);w=snapshot(w);
 assert.equal(settleRelics(w,v,v.samples).reward,0);v.body=BODY.home;v.phase='fly';assert.equal(settleRelics(w,v,v.samples).reward,0);v.phase='dead';assert.equal(settleRelics(w,v,v.samples).reward,0);v.phase='landed';assert.equal(settleRelics(w,v,v.samples).reward,20);w=snapshot(w);assert.equal(settleRelics(w,v,v.samples).reward,0);
});
test('採集介面可辨認不同選項，引導不齊備時拒絕；無回音儀不能繞過地點',()=>{
 const w=newWorld() as W,q=D(),v=makeShip(['probe']);locate(v,q);assert.match(relicOptions(w,v,q,[q]).methods[0].why,/回音儀/);
 const m=makeShip(['probe','seek','gpr']);locate(m,q);assert.match(relicChoices(w,m,q,[q]),/EngageScan/);assert.match(relicChoices(w,m,q,[q]),/EngageRecover/);assert.match(relicChoices(w,m,q,[q]),/機械臂/);
});
const closure=(id:string,set=new Set<string>()):Set<string>=>{if(set.has(id))return set;for(const n of TECH[id].need)closure(n,set);set.add(id);return set};
function unlocked(seed:number){const c=new Career();c.rp=10000;c.seed=seed;for(const k of ['orbit1','rover1','heavy','dockT','land','pax1'])for(const a of closure(k))if(!c.tech.has(a))assert.equal(c.learn(a),true);return c}
test('舊版30種子剛解鎖航空時全無付費新方向；現在主動刊入同一合法工作，不等月、不動資源或已接',()=>{
 let none=0;for(let seed=1;seed<=30;seed++){const c=unlocked(seed),active=c.jobs.filter(j=>!isAuto(j.k));if(!active.some(x=>x.k.startsWith('pax-')))none++;
 const pins=active.slice(0,3);for(const p of pins)assert.equal(c.take(p.id),true);const old=JSON.stringify(c.taken),month=c.month,funds=c.funds,rp=c.rp;const n=eligibleWork(c).find(j=>j.k==='pax-cape')!;assert.ok(n);const replace=active.find(x=>!x.on)!;
 assert.equal(chooseWork(c,'pax-cape',replace.id),'');assert.equal(c.jobs.filter(j=>!isAuto(j.k)).length,active.length);assert.equal(JSON.stringify(c.taken),old);assert.equal(c.month,month);assert.equal(c.funds,funds);assert.equal(c.rp,rp);
 const j=c.jobs.find(x=>x.k==='pax-cape')!;assert.equal(j.fund,JOB['pax-cape'].fund);assert.equal(j.rp,JOB['pax-cape'].rp);assert.equal(j.on,undefined);assert.match(chooseWork(c,'pax-cape',replace.id),/已列出/);
 const r=Career.load(c.save());assert.ok(r.jobs.some(j=>j.k==='pax-cape'));assert.ok(pins.every(p=>r.taken.some(x=>x.id===p.id)));
 }assert.equal(none,30)
});
test('無科技或完成次數上限不刊入，拒絕替換已接、未接可選確定的任務',()=>{
 const c=unlocked(7),active=c.jobs.filter(j=>!isAuto(j.k));assert.match(chooseWork(c,'pax-isle'),/六張/);assert.equal(c.take(active[0].id),true);assert.match(chooseWork(c,'pax-isle',active[0].id),/不可移除/);
 c.best['job:pax-isle']=2;assert.match(chooseWork(c,'pax-isle',active[1].id),/完成到上限/);assert.match(chooseWork(c,'st-city',active[1].id),/未解鎖/);assert.match(workChooser(c),/chooseWork/);
});

import {worldFieldCue as findCue} from '../src/sim/engagement.ts';import {worldFieldCue} from '../src/ui/engagement.ts';
test('下一個外星考察來自已在場船與實進度，不製造任務或虛稱裝備齊全，排除 NPC/完成/死船',()=>{
 const w=newWorld(),near=makeShip(['probe']),rust=makeShip(['probe']),dead=makeShip(['probe']),npc=makeShip(['probe']);locate(near,D());locate(rust,D('rust'));locate(dead,D('rime'));locate(npc,D('lamp'));dead.phase='dead';npc.feats.add('of:iron');
 w.done['survey:rust:duration']=45;const list=[{name:'近月小船',v:near},{name:'赭原探測器',v:rust},{name:'死船',v:dead},{name:'外國',v:npc}];
 const clean=JSON.stringify(w),q=findCue(w,list);assert.equal(q?.body,'rust');assert.equal(q?.progress,45);assert.match(worldFieldCue(w,list),/45\/60/);assert.match(worldFieldCue(w,list),/不代表當前裝備/);assert.equal(JSON.stringify(w),clean);
 w.done['survey:rust']=0;assert.equal(findCue(w,list)?.body,'near');w.done['survey:near']=0;assert.equal(findCue(w,list),null);
});
