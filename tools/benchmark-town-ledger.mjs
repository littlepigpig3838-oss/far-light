// Headless simulation benchmark. Compare view-on reads, off-station day steps, and checkpoint replay.
import {performance} from 'node:perf_hooks';
import {createTown,step,capacity} from '../src/sim/town.ts';import {dispatchLocal,roadTree,tier} from '../src/sim/traffic.ts';
import assert from 'node:assert/strict';
function scenario(n){const t=createTown();t.food=30;t.sun=10;t.cats=Array.from({length:n},(_,i)=>({name:'住民'+i,id:i+2,role:i%4}));t.radius=32;
 let id=1;for(const [k,count] of [[1,4],[2,7],[3,3],[4,4],[6,3],[17,1]])for(let i=0;i<count;i++){t.lots.push({id,k,x:((id%8)+1)*3.2-13,z:Math.floor(id/8)*4+6,r:0,left:0});id++}
 t.serial=id;t.food=30;const err=dispatchLocal(t,0,id-1,3);assert.equal(err,'');return t}
function order(v){return JSON.stringify(v,(_k,x)=>x&&typeof x==='object'&&!Array.isArray(x)?Object.fromEntries(Object.entries(x).sort(([a],[b])=>a.localeCompare(b))):x)}
for(const n of [0,20,100,1000]){const t=scenario(n),b=structuredClone(t),a=structuredClone(t),ka=[0,0,0],kb=[0,0,0];
 const saved=JSON.stringify(t),s=performance.now();JSON.parse(saved);const loadMs=performance.now()-s,off=performance.now();
 for(let d=0;d<30;d++)step(b,kb);const offMs=performance.now()-off,start=performance.now();
 for(let d=0;d<30;d++){const zoom=d%3===0?40:d%3===1?20:4;tier(zoom);capacity(a);roadTree(a.lots,{x:0,z:2},32)({x:2,z:2});step(a,ka);if(d===13)Object.assign(a,JSON.parse(JSON.stringify(a)))}
 assert.equal(order(a),order(b));assert.deepEqual(ka,kb);console.log(JSON.stringify({population:n,days:30,nearReadMs:performance.now()-start,offMs,serializedBytes:Buffer.byteLength(saved),parseMs:loadMs,conservation:'equal'}))}
const sites=Array.from({length:10},()=>createTown());const start=performance.now();for(let day=0;day<3820;day++)for(const t of sites)step(t,[0,0,0]);console.log(JSON.stringify({stations:10,people:0,days:3820,offMs:performance.now()-start}));
