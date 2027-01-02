/** A physical surface refinery. Every kilogram produced is removed from a real inlet.
 * A separate warehouse stores raw ores, intermediates and waste; finished materials share the existing warehouse. */
import {Vector3} from 'three';
import {BODY,eastOf} from './bodies.ts';
import {catalog,connected,key,radiusOf,relief,type Town,type Point} from './town.ts';
type Stock=[number,number,number];
type Ore=[number,number,number,number];
type Env={body:string;dir:[number,number,number];seed:number};
type Kind='store'|'drill'|'sort'|'smelt'|'alloy'|'silicon'|'electronics'|'kit';
export const oreNames=['鐵礦','稀有礦','矽礦','同位素礦'] as const;
export const machines:Record<Kind,{name:string;cost:Stock;days:number;power:number;size:number;mass:number;volume:number;description:string}>={
 store:{name:'原料尾礦分倉',cost:[100,20,10],days:1,power:0,size:1,mass:130,volume:.65,description:'2,000 kg 原礦與中間品、另 2,000 kg 尾料格；所有庫存仍共用 60 噸上限。'},
 drill:{name:'深層鑽機',cost:[400,100,50],days:3,power:2,size:1,mass:550,volume:2.4,description:'額定日採 300 kg 原礦，重疊礦區共用額度。'},
 sort:{name:'礦物分選機',cost:[400,100,50],days:3,power:1,size:1,mass:550,volume:1.8,description:'每日最多分選 300 kg 原礦，產鐵、稀有、矽、同位素礦與尾料。'},
 smelt:{name:'冶煉爐',cost:[400,100,50],days:3,power:2,size:1,mass:550,volume:2.6,description:'每日 200 kg 鐵礦 → 150 kg 金屬與 50 kg 尾料。'},
 alloy:{name:'合金爐',cost:[400,100,50],days:3,power:3,size:1,mass:550,volume:2.6,description:'每日 80 金屬＋20 稀有礦 → 90 合金與 10 尾料。'},
 silicon:{name:'矽材爐',cost:[400,100,50],days:3,power:2,size:1,mass:550,volume:2.2,description:'每日 80 矽礦 → 40 矽材與 40 尾料。'},
 electronics:{name:'電子裝配台',cost:[400,100,50],days:3,power:2,size:1,mass:550,volume:1.6,description:'每日 20 矽材＋10 金屬＋5 稀有礦 → 30 電子與 5 尾料。'},
 kit:{name:'預製建築裝配間',cost:[400,100,50],days:3,power:2,size:2,mass:550,volume:3.6,description:'用已入庫的現有建材製成有實際重量的施工套件，部署時不再扣材。'}
};
export const kindList=Object.keys(machines) as Kind[];
export interface RefineryMachine extends Point {id:number;kind:Kind;left:number;hold?:boolean;daylight?:boolean;wear:number;produced:number;why:string;last:number}
interface Raw {mass:number;ore:Ore}
interface KitJob {k:number;left:number;material:Stock}
export type RefineryLedger=Record<string,{by:Record<string,number>;day:number;used:number}>;
export type RefineryContext={ledger:RefineryLedger;day:number;stationId:string};
export interface Refinery {env?:Env;serial:number;machines:RefineryMachine[];raw:Raw[];ore:Ore;silicon:number;tailings:number;discarded:number;dug:Record<string,number>;boost?:boolean;kit?:KitJob;autoTailings?:boolean;lastPower:number}
type IndustryTown=Town&{refinery?:Refinery};
export const makeRefinery=():Refinery=>({serial:1,machines:[],raw:[],ore:[0,0,0,0],silicon:0,tailings:0,discarded:0,dug:{},lastPower:0});
const ref=(t:IndustryTown)=>t.refinery??=makeRefinery();
const sum=(x:number[])=>x.reduce((a,b)=>a+b,0);
const rawMass=(r:Refinery)=>r.raw.reduce((a,b)=>a+b.mass,0);
export const intermediateMass=(r:Refinery)=>rawMass(r)+sum(r.ore)+r.silicon;
export const prefabMass=(t:Town)=>Object.entries(t.prefabs??{}).reduce((s,[k,n])=>s+(catalog[+k]?sum(catalog[+k].slice(1,4).map(Number))*n:0),0);
/** Includes work-in-progress; it is not a usable building material. */
export function refineryMass(t:IndustryTown){const r=t.refinery;return (r?intermediateMass(r)+r.tailings+(r.kit?sum(r.kit.material):0):0)+prefabMass(t)}
export function configureRefinery(t:IndustryTown,body:string,dir:[number,number,number],seed:number){
 if(!t.refinery||!BODY[body])return;const r=t.refinery;r.env??={body,dir:[...dir],seed};
}
export function refineryCapacity(r:Refinery){const n=r.machines.filter(m=>m.kind==='store'&&!m.left).length;return {intermediate:2000*n,tailings:2000*n}}
function h(s:string){let x=2166136261;for(const c of s)x=Math.imul(x^c.charCodeAt(0),16777619);return (x>>>0)/4294967295}
export function refinerySeam(t:IndustryTown,p:Point,global?:RefineryLedger){
 const env=t.refinery?.env,zoneX=Math.floor((p.x+6)/12),zoneZ=Math.floor((p.z+6)/12);
 const oldKey=[env?.body??'local',env?.dir.map(v=>Math.round(v*1000)).join('/')??'0',env?.seed??t.seed??0,zoneX,zoneZ].join(':');
 let k=oldKey;
 if(env&&BODY[env.body]){const b=BODY[env.body],c=new Vector3(...env.dir).normalize(),e=eastOf(c),n=c.clone().cross(e).normalize();const v=c.clone().addScaledVector(e,(75+3*p.x)/b.radius).addScaledVector(n,-3*p.z/b.radius).normalize().multiplyScalar(b.radius);k=[env.body,env.seed,...v.toArray().map(x=>Math.floor(x/36))].join(':')}
 const local=Math.max(t.refinery?.dug[k]??0,t.refinery?.dug[oldKey]??0),world=global?.[k];
 const a=[.35+.25*h(k+'iron'),.06+.15*h(k+'rare'),.2+.2*h(k+'silicon'),.015+.06*h(k+'isotope')];
 const w=Math.max(1.12,sum(a)),ore=a.map(x=>x/w) as Ore;const total=18000+Math.floor(12000*h(k+'reserve'));
 return {key:k,reserve:total,local,remaining:Math.max(0,total-Math.max(local,world?sum(Object.values(world.by)):0)),ore,zone:[zoneX,zoneZ],tail:1-sum(ore)};
}
const onMap=(t:Town,p:Point,margin:number)=>Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.z)&&Math.max(Math.abs(p.x),Math.abs(p.z))<=radiusOf(t)-margin;
export function refineryCollision(t:IndustryTown,p:Point,margin=1){return !!t.refinery?.machines.some(m=>Math.abs(m.x-p.x)<=machines[m.kind].size+margin&&Math.abs(m.z-p.z)<=machines[m.kind].size+margin)}
export function canBuildRefinery(t:IndustryTown,kg:Stock,kind:string,p:Point){
 const def=machines[kind as Kind];if(!def||!Object.hasOwn(machines,kind))return '未知設備';
 if(!onMap(t,p,def.size+1))return '超出已整地邊界';
 if(t.lots.some(l=>Math.abs(l.x-p.x)<=def.size+2&&Math.abs(l.z-p.z)<=def.size+2)||refineryCollision(t,p,def.size))return '地基重疊';
 const q=relief(t,p.x,p.z);if([[-1,0],[1,0],[0,-1],[0,1]].some(([x,z])=>Math.abs(relief(t,p.x+x,p.z+z)-q)>.7))return '坡度過大';
 if(t.cables?.some(l=>Math.abs(l.x-p.x)<def.size+1&&Math.abs(l.z-p.z)<def.size+1))return '地基覆蓋電纜';
 if(def.cost.some((n,i)=>kg[i]<n||!Number.isFinite(kg[i])))return '不足已入庫的建材';return '';
}
export function buildRefinery(t:IndustryTown,kg:Stock,kind:string,p:Point,env?:Env){
 const err=canBuildRefinery(t,kg,kind,p);if(err)return err;const r=ref(t);if(env)r.env??=env;const def=machines[kind as Kind];def.cost.forEach((n,i)=>kg[i]-=n);
 r.machines.push({id:r.serial++,kind:kind as Kind,...p,left:def.days,wear:0,produced:0,last:0,why:'等待施工'});return '';
}
function wired(t:Town,m:RefineryMachine){if(!t.cables)return true;const c=connected(t,'cables');const n=machines[m.kind].size+1;for(const [dx,dz] of [[n,0],[-n,0],[0,n],[0,-n]])if(c.has(key({x:m.x+dx,z:m.z+dz})))return true;return false}
function conveyed(t:Town,m:RefineryMachine){if(!t.belts)return true;const c=connected(t,'belts');const n=machines[m.kind].size+1;for(const [dx,dz] of [[n,0],[-n,0],[0,n],[0,-n]])if(c.has(key({x:m.x+dx,z:m.z+dz})))return true;return false}
export function refPower(t:IndustryTown){return t.refinery?.machines.filter(m=>!m.left&&!m.hold&&!(m.daylight&&t.sun===0)&&wired(t,m)&&conveyed(t,m)).reduce((a,m)=>a+machines[m.kind].power*(t.refinery!.boost&&m.kind==='smelt'?1.35:1),0)??0}
export function setMachine(t:IndustryTown,id:number,mode:string){const m=t.refinery?.machines.find(m=>m.id===id);if(!m)return '未找到設備';if(mode==='pause')m.hold=!m.hold;else if(mode==='day')m.daylight=!m.daylight;else return '未知排班';return ''}
export function repairRefinery(t:IndustryTown,kg:Stock,id:number){const m=t.refinery?.machines.find(m=>m.id===id);if(!m||m.left)return '設備尚未完成';if(!m.wear)return '不需維修';const cost=[20,5,5];if(cost.some((n,i)=>kg[i]<n))return '維修需 20／5／5 kg';cost.forEach((n,i)=>kg[i]-=n);m.wear=0;return ''}
export function discardWaste(t:IndustryTown){const r=t.refinery;if(!r)return 0;const n=r.tailings;r.tailings=0;r.discarded+=n;return n}
export function startKit(t:IndustryTown,kg:Stock,k:number){const r=t.refinery;if(!r?.machines.some(m=>m.kind==='kit'&&!m.left))return '先完成裝配間';if(r.kit)return '已有預製工單';
 const d=catalog[k];if(!d||k<1)return '該設施不可預製';const material=d.slice(1,4).map(Number) as Stock;if(material.some((n,i)=>kg[i]<n||!Number.isFinite(kg[i])))return '缺已入庫建材';
 material.forEach((n,i)=>kg[i]-=n);r.kit={k,left:Math.max(1,d[4]),material};return '';
}
export function cancelKit(t:IndustryTown,kg:Stock){const r=t.refinery;if(!r?.kit)return '無預製工單';if(r.kit.left!==Math.max(1,catalog[r.kit.k][4]))return '已施工，不可撤回';r.kit.material.forEach((n,i)=>kg[i]+=n);delete r.kit;return ''}
export function retrofit(t:IndustryTown,kg:Stock){const r=t.refinery;if(!r?.machines.some(m=>m.kind==='smelt'&&!m.left))return '先建冶煉爐';if(r.boost)return '已裝設真空套件';if([1200,240,120].some((n,i)=>kg[i]<n))return '需要 1200／240／120 kg';[1200,240,120].forEach((n,i)=>kg[i]-=n);r.boost=true;return ''}
export interface RefForecast {rated:number;power:number;space:number;tailSpace:number;seam?:ReturnType<typeof refinerySeam>}
export function machineForecast(t:IndustryTown,kg:Stock,m:RefineryMachine,reserved=0,ledger?:RefineryLedger):RefForecast{
 const r=t.refinery!,c=refineryCapacity(r),d=machines[m.kind];const boost=r.boost&&m.kind==='smelt'?1.35:1;
 return {rated:({store:0,drill:300,sort:300,smelt:150,alloy:90,silicon:40,electronics:30,kit:1})[m.kind]*boost,power:d.power*boost,space:Math.max(0,Math.min(c.intermediate-intermediateMass(r),60000-sum(kg)-reserved-refineryMass(t))),tailSpace:Math.max(0,c.tailings-r.tailings),...(m.kind==='drill'?{seam:refinerySeam(t,m,ledger)}:{})};
}
/** Run once per game day; only actual surplus energy is spent after life, crops, and transport. */
export function advanceRefinery(t:IndustryTown,kg:Stock,power:number,reserved=0,constructionFree=true,ctx?:RefineryContext){
 const r=t.refinery;if(!r)return 0;let left=Math.max(0,Number.isFinite(power)?power:0),used=0;for(const m of r.machines)m.last=0;
 const waiting=r.machines.find(m=>m.left>0&&!m.hold);
 if(constructionFree&&waiting){waiting.left=Math.max(0,waiting.left-1);waiting.why=waiting.left?'工地配送與安裝':'完工'}
 if(r.autoTailings)discardWaste(t);
 const cap=refineryCapacity(r),seams=new Set<string>();let beltLeft=t.belts?2000:Infinity;
 const spend=(q:number)=>{left-=q;used+=q};
 for(const kind of kindList)for(const m of r.machines.filter(m=>m.kind===kind)){
  if(m.left){if(m!==waiting||!constructionFree)m.why='等待工程車';continue}
  const def=machines[m.kind];if(m.kind==='store'){m.why='分倉可用';continue}
  if(m.hold||m.daylight&&t.sun===0){m.why='依排程停工';continue}
  if(!wired(t,m)){m.why='無接通電纜';continue}if(!conveyed(t,m)){m.why='輸送帶未接通，原料留倉';continue}
  if(m.wear>=90){m.why='需定期維修';continue}
  const boost=r.boost&&kind==='smelt'?1.35:1,p=def.power*boost,flow=({drill:300,sort:300,smelt:200*boost,alloy:100,silicon:80,electronics:35,kit:r.kit?sum(r.kit.material)/Math.max(1,catalog[r.kit.k][4]):550,store:0})[kind], f=Math.min(1,left/p,flow?beltLeft/flow:1);
  if(!(f>1e-9)){m.why=left<1e-8?'無剩餘電力':'輸送帶每日已達 2 噸';continue}
  const tailRoom=Math.max(0,cap.tailings-r.tailings);
  let amount=0,frac=0;
  if(kind==='drill'){
   let s=refinerySeam(t,m,ctx?.ledger),entry:RefineryLedger[string]|undefined;
   if(ctx){entry=ctx.ledger[s.key]??={by:{},day:ctx.day,used:0};entry.by[ctx.stationId]=Math.max(entry.by[ctx.stationId]??0,s.local);if(ctx.day>entry.day){entry.day=ctx.day;entry.used=0}if(ctx.day<entry.day){m.why='世界已進入較後的採礦日';continue} s=refinerySeam(t,m,ctx.ledger)}
   if(seams.has(s.key)){m.why='與另一鑽機重疊，同區每日共用 300 kg';continue}
   amount=Math.max(0,Math.min(300*f,entry?300-entry.used:300,s.remaining,cap.intermediate-intermediateMass(r),60000-sum(kg)-reserved-refineryMass(t)));
   if(amount>0){r.raw.push({mass:amount,ore:s.ore});r.dug[s.key]=s.local+amount;if(entry&&ctx){entry.by[ctx.stationId]=r.dug[s.key];entry.used+=amount}seams.add(s.key);frac=amount/300}
  }else if(kind==='sort'){
   let max=300*f;
   while(max>1e-9&&r.raw.length){const q=r.raw[0],tail=1-sum(q.ore),space=Math.max(0,cap.tailings-r.tailings);
    const n=Math.min(max,q.mass,tail>0?space/tail:Infinity);if(n<1e-8)break;
    q.mass-=n;max-=n;amount+=n;q.ore.forEach((v,i)=>r.ore[i]+=n*v);r.tailings+=n*tail;if(q.mass<1e-8)r.raw.shift();
   }frac=amount/300;
  }else if(kind==='smelt'){
   frac=Math.max(0,Math.min(f,r.ore[0]/(200*boost),tailRoom/(50*boost)));r.ore[0]-=200*boost*frac;amount=150*boost*frac;kg[0]+=amount;r.tailings+=50*boost*frac;
  }else if(kind==='alloy'){
   const downstream=r.machines.some(e=>e.kind==='electronics'&&!e.left&&!e.hold&&e.wear<90&&wired(t,e)&&!(e.daylight&&t.sun===0));
   frac=Math.max(0,Math.min(f,Math.max(0,kg[0]-(downstream?10:0))/80,Math.max(0,r.ore[1]-(downstream?5:0))/20,tailRoom/10));kg[0]-=80*frac;r.ore[1]-=20*frac;amount=90*frac;kg[1]+=amount;r.tailings+=10*frac;
  }else if(kind==='silicon'){
   frac=Math.max(0,Math.min(f,r.ore[2]/80,tailRoom/40));r.ore[2]-=80*frac;amount=40*frac;r.silicon+=amount;r.tailings+=40*frac;
  }else if(kind==='electronics'){
   frac=Math.max(0,Math.min(f,r.silicon/20,kg[0]/10,r.ore[1]/5,tailRoom/5));r.silicon-=20*frac;kg[0]-=10*frac;r.ore[1]-=5*frac;amount=30*frac;kg[2]+=amount;r.tailings+=5*frac;
  }else if(kind==='kit'){
   if(r.kit){frac=Math.min(f,r.kit.left);r.kit.left-=frac;if(r.kit.left<1e-8){const k=r.kit.k,stock=t.prefabs??={};stock[k]=(stock[k]??0)+1;amount=1;delete r.kit;}}
  }
  if(!(frac>1e-9)){// No consumption/output while stationary; modest standby only if possible.
   const standby=Math.min(left,.025);spend(standby);m.why=tailRoom<1e-8?'尾礦格已滿':kind==='drill'?'原礦倉滿或礦脈耗盡':kind==='kit'?'無待裝配工單':'缺少配方入料';continue}
  beltLeft=Math.max(0,beltLeft-flow*frac);spend(p*frac);m.last=amount;m.produced+=amount;m.wear+=frac;m.why=frac<1?'受電力／入料／容量限制':'運轉正常';
 }
 if(r.autoTailings)discardWaste(t);
 r.lastPower=used;return used
}
/** Physical intermediate freight; callers must use the normal paid cargo dispatch and arrival. */
import {refineryGoods} from './raw-goods.ts';export {refineryGoods};
export type RefineryGood=keyof typeof refineryGoods;
const oreIndex:Record<Exclude<RefineryGood,'silicon'>,number>={iron:0,rare:1,silica:2,isotope:3};
export const isRefineryGood=(k:string):k is RefineryGood=>Object.hasOwn(refineryGoods,k);
type CargoBase={town?:IndustryTown;plant?:{kg:Stock;cargo?:{kg:Stock}}}
export function refineryGoodsStock(b:CargoBase,k:RefineryGood){const r=b.town?.refinery;if(!r)return 0;return Math.floor(Math.max(0,k==='silicon'?r.silicon:r.ore[oreIndex[k]]))}
export function refineryGoodsRoom(b:CargoBase,k:RefineryGood){
 const t=b.town,r=t?.refinery;if(!t||!r||!isRefineryGood(k))return 0;
 return Math.max(0,Math.floor(Math.min(refineryCapacity(r).intermediate-intermediateMass(r),60000-(b.plant?sum(b.plant.kg)+sum(b.plant.cargo?.kg??[]):0)-refineryMass(t))));
}
export function moveRefineryGoods(b:CargoBase,k:RefineryGood,delta:number){const r=b.town?.refinery;if(!r||!Number.isFinite(delta)||!isRefineryGood(k))return 0;
 const n=delta>=0?Math.min(delta,refineryGoodsRoom(b,k)):-Math.min(-delta,refineryGoodsStock(b,k));
 if(k==='silicon')r.silicon+=n;else r.ore[oreIndex[k]]+=n;return n;
}
