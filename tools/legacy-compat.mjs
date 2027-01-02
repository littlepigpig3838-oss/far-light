// Real serializers from the last committed gameplay release, in a disposable project directory.
// No checkout or reset; the player's working tree and browser profile are never opened for writing.
import {execFileSync} from 'node:child_process';import {mkdtemp,rm,writeFile} from 'node:fs/promises';import {resolve,join,dirname,basename} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';
const ref='98c4f50',root=resolve('.');
export async function legacyFixture(){
 const d=await mkdtemp(join(root,'.compat-check-'));try{
 const archive=join(d,'old.tar');execFileSync('git',['archive','--format=tar','-o',archive,ref,'src','package.json'],{cwd:root});execFileSync('tar',['-xf',archive,'-C',d]);await writeFile(join(d,'package.json'),JSON.stringify({type:'module'}));
 const mod=n=>import(pathToFileURL(join(d,'src','sim',n+'.ts')).href),{Career,TECHS}=await mod('career'),{newWorld}=await mod('world'),{Knowledge}=await mod('knowledge'),{STARTER,make}=await mod('design'),{Vessel}=await mod('vessel'),{submit}=await mod('industry'),{found}=await mod('outpost'),{NEAR,DAY}=await mod('bodies'),{pack}=await mod('fleet'),{createTown}=await mod('town'),{newPlant}=await mod('plant');
 const c=new Career(),w=newWorld(),k=new Knowledge();w.day=9;k.t=9*DAY;c.seen=true;c.funds=4200;c.tech=new Set(TECHS.map(x=>x.id));c.mine.sat=0;
 const v=new Vessel(make('舊版實際停泊船',[],['probe','tank4','rtg']));v.body=NEAR;v.t=k.t;v.phase='landed';v.restDir.set(1,0,0);v.restR=NEAR.radius+NEAR.height(v.restDir)+5;v.r.copy(v.restDir).multiplyScalar(v.restR);v.board([]);
 const b=found(w.bases,v,k.t);b.plant=newPlant();b.plant.kg=[1460,880,209];b.town=createTown();b.name='舊版實際據點';b.town.food=10;
 c.works.bins=[20,7,3];const g=new Vessel(STARTER[0]);assert.equal(c.buy(g,1),'');assert.equal(submit(c,g,2,k.t),'');
 return {slot:JSON.stringify({know:k.save(),world:w,best:{intro:1},career:c.save(),sci:{},flags:[],museum:[],quest:[],digs:[]}),fleet:JSON.stringify([pack(v.design.name,v.design,v)]),cash:c.funds,stock:c.depot.length,queue:c.works.queue[0],d:v.design};
 }finally{if(dirname(d)===root&&basename(d).startsWith('.compat-check-'))await rm(d,{recursive:true,force:true});}
}
if(import.meta.url===pathToFileURL(process.argv[1]??'').href){
 const f=await legacyFixture(),{Career}=await import('../src/sim/career.ts'),{loadWorld}=await import('../src/sim/world.ts'),{unpack}=await import('../src/sim/fleet.ts'),{applyLegacy}=await import('../src/sim/industry.ts');
 const old=JSON.parse(f.slot),c=Career.load(old.career),w=loadWorld(old.world),v=unpack(JSON.parse(f.fleet)[0]);assert.equal(c.funds,f.cash);assert.equal(c.depot.length,f.stock);assert.equal(c.works.queue.length,0);assert.equal(c.works.legacy.pending.length,1);
 const cash=c.works.legacy.pending[0].cash;assert.ok(applyLegacy(c));assert.equal(c.funds,f.cash+cash);const again=Career.load(c.save());assert.ok(!applyLegacy(again));assert.equal(again.funds,c.funds);assert.deepEqual(w.bases[0].plant.kg,[1460,880,209]);assert.equal(w.bases[0].town.food,10);assert.equal(v.design.name,f.d.name);assert.equal(v.phase,'landed');assert.equal(v.body.id,'near');
 console.log('PASS real historical revision '+ref+' serializers -> current career/world/fleet; paid in-progress factory order preview/confirm/reload; old warehouse, station and landed vessel preserved.');
}
