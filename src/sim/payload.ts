import {cash} from './treasury.ts';
import type {Vessel} from './vessel.ts';
import {newPlant,warehouseLimit,total} from './plant.ts';
import {capacity,catalog,createTown,owned,type Town} from './town.ts';
import {LINK,reachTo,type Base} from './outpost.ts';

/** Each package is a physical object. Aids are delivered once and remain station property. */
export const packs={
 raw:{name:'建材包',kg:550,m3:.42,fee:42,k:0},sun:{name:'預製展翼電站',kg:230,m3:.66,fee:30,k:1},
 home:{name:'預製固定居住艙',kg:550,m3:1.3,fee:55,k:2},well:{name:'預製融冰井',kg:295,m3:.65,fee:36,k:3},
 farm:{name:'預製水耕溫室',kg:550,m3:1.15,fee:55,k:4},food:{name:'密封口糧 20 份',kg:40,m3:.08,fee:18,k:-1},
 electrolyser:{name:'預製冰水電解站',kg:1020,m3:1.65,fee:118,k:15},tank:{name:'預製低溫燃料槽',kg:640,m3:1.4,fee:79,k:16},
 sparePanel:{name:'飛行備品：展開式太陽能板',kg:20,m3:.08,fee:10,k:-2},spareLeg:{name:'飛行備品：重型腳架',kg:140,m3:.36,fee:12,k:-2},spareChute:{name:'飛行備品：主降落傘',kg:100,m3:.22,fee:10,k:-2},
 pumpArm:{name:'可拆液態燃料加注臂',kg:105,m3:.35,fee:19,k:-2},melter:{name:'可回收表層融冰器',kg:115,m3:.24,fee:16,k:-2},network:{name:'水電油線組（各 8 段）',kg:160,m3:.32,fee:32,k:-3},rack:{name:'可拆標準貨架',kg:36,m3:.12,fee:6,k:-2},ramp:{name:'折疊卸載坡道',kg:64,m3:.21,fee:9,k:-2},
 sling:{name:'吊索與拖救接點',kg:28,m3:.07,fee:6,k:-2},marker:{name:'可攜定位信標',kg:16,m3:.035,fee:4,k:-2},
} as const;
export type PackageId=keyof typeof packs;
export type FieldItem=Vessel['fieldLoads'][number][number];
declare module './outpost.ts' {interface Base {fieldTools?:Partial<Record<PackageId,number>>}}
export function holds(v:Vessel){return v.aero.insts.filter(i=>i.def.id==='fieldPod').map(i=>{const load=v.fieldLoads[i.k]??[];return {id:i.k,load,kg:load.reduce((a,x)=>a+x.kg,0),m3:load.reduce((a,x)=>a+x.m3,0)};});}
/** Choose an admissible bin that minimises the actual lateral first moment after loading.
 * Tie-break by stable physical part order, not blueprint part ID (symmetric parts share it). */
export function chooseHold(v:Vessel,q:{kg:number;m3:number},openOnly=false){
 const hs=holds(v).filter(h=>(!openOnly||!v.aero.covered.has(h.id))&&h.kg+q.kg<=1400&&h.m3+q.m3<=2.2+1e-8);
 const rank=(id:number)=>{const i=v.aero.insts.find(x=>x.k===id)!;return Math.hypot(v.mass*v.com.x+q.kg*i.c.x,v.mass*v.com.z+q.kg*i.c.z);};
 return hs.sort((a,b)=>Math.round((rank(a.id)-rank(b.id))*1000)||a.id-b.id)[0];
}
export function loadPack(v:Vessel,key:string,w?:{funds:number;tech?:Set<string>}|null){
 if(v.phase!=='pad'||!v.body.home||!Object.hasOwn(packs,key))return '僅在暖汐發射台或跑道裝貨';const q=packs[key as PackageId],h=chooseHold(v,q);
 const spare=spareModel(key);if(spare&&w?.tech&&!w.tech.has(spare.tech))return '需先解鎖相同的飛行零件';
 if(w?.tech&&key==='electrolyser'&&!w.tech.has('mineT'))return '製油設備需「就地煉油」科技；先運成品油或用表層融冰器灌溉';
 if(w?.tech&&key==='melter'&&(!w.tech.has('land2')||!w.tech.has('power1')))return '可回收融冰器需「貨物著陸」與「展開電力」';
 if(!h)return '需要未滿的野外貨櫃（1.4 噸／2.2 m³）';if(w&&w.funds<q.fee)return '現金不足，發射補助不能購買貨物';
 if(w)cash(w,'外購貨物：'+q.name,-q.fee);(v.fieldLoads[h.id]??=[]).push({code:key,kg:q.kg,m3:q.m3,fee:w?q.fee:0});v.rebuild();return '';
}
export function returnPack(v:Vessel,w?:{funds:number}|null){if(v.phase!=='pad'||!v.body.home)return false;const h=holds(v).reverse().find(x=>x.load.length);if(!h)return false;
 const q=v.fieldLoads[h.id].pop()!;if(w&&q.fee)cash(w,'退貨：'+(packs[q.code as PackageId]?.name??q.code),q.fee);v.rebuild();return true;}
/** Delivers exactly one genuine package. Oversize, unknown or unrecognised old items remain on their carrier. */
export function storePack(item:FieldItem,b:Base,town:()=>Town=createTown){
 if(!Object.hasOwn(packs,item.code))return false;
 const key=item.code as PackageId,q=packs[key];if(item.kg!==q.kg||item.m3!==q.m3)return false;
 if(q.k===-2){const tools=b.fieldTools??={};tools[key]=(tools[key]??0)+1;if(key==='pumpArm')(b.town??=town()).fieldPump=tools[key];return true;}
 const p=b.plant??=newPlant(),t=b.town??=town();
 if(q.k===-3){for(const kind of ['pipes','cables','fuelLines'] as const){const count=owned(t,kind);(t.kits??={})[kind]=count+8;}return true;}
 // Materials and prefabs occupy the same warehouse as in-process refinery stock and incoming cargo.
 if(q.k>=0&&total(p.kg)+total(p.cargo?.kg??[0,0,0])+q.kg>warehouseLimit(b)+1e-8)return false;
 if(q.k===0){p.kg[0]+=400;p.kg[1]+=100;p.kg[2]+=50;}
 else if(q.k===-1){if(t.food+20>capacity(t).store)return false;t.food+=20;}
 else {const stock=t.prefabs??={};stock[q.k]=(stock[q.k]??0)+1;if(key==='tank'||key==='electrolyser')t.fieldPump??=b.fieldTools?.pumpArm??0;}
 return true;
}
export function unloadPacks(v:Vessel,b:Base,town:()=>Town=createTown){
 if(v.phase!=='landed'||v.body.home||v.body.id!==b.body||b.air||!v.feats.has('base:'+b.id)||(b.dir&&reachTo(b,v)>LINK))return '需在已接入的外星地面站 300 公尺內安全著陸';
 const assisted=canOffloadHeavy(v,b);let n=0,heavy=false,covered=false;
 for(const h of holds(v)){if(v.aero.covered.has(h.id)){covered=true;continue;}v.fieldLoads[h.id]=h.load.filter(item=>{if(item.kg>600&&!assisted){heavy=true;return true;}if(!storePack(item,b,town))return true;n++;return false;});}
 v.rebuild();return n?'':covered?'先開外層艙門或整流罩再卸載':heavy?'重型貨件需展開折疊坡道、接吊索、使用機械臂或本站吊機':'沒有可卸的貨物或專用倉已滿';
}
export function canOffloadHeavy(v:Vessel,b:Base){return !!(b.fieldTools?.ramp||b.fieldTools?.sling||b.plant?.fac?.includes(4)||v.aero.insts.some(i=>i.def.rope||i.def.arm)||holds(v).some(h=>!v.aero.covered.has(h.id)&&h.load.some(p=>p.code==='ramp'||p.code==='sling')));}
export function prefabList(t:Town){return Object.entries(t.prefabs??{}).filter(([k,n])=>n>0&&catalog[+k]).map(([k,n])=>catalog[+k][0]+' × '+n).join('、');}

/** Player-owned ship takes physical supplies from the actual local warehouse.
 * No purchase, no refund credit. The same hold capacity is enforced at both ends. */
export function stationStock(b:Base,key:PackageId){const q=packs[key],t=b.town;
 if(q.k===0)return b.plant?Math.floor(Math.min(...b.plant.kg.map((n,i)=>n/[400,100,50][i]))):0;
 if(q.k===-1)return Math.floor((t?.food??0)/20);
 if(q.k===-2)return b.fieldTools?.[key]??0;
 if(q.k===-3)return t?Math.floor(Math.min(...(['pipes','cables','fuelLines'] as const).map(k=>owned(t,k)-(t[k]?.length??0)))/8):0;
 return t?.prefabs?.[q.k]??0;
}
export function loadFromStation(v:Vessel,b:Base,key:string){if(!Object.hasOwn(packs,key))return '未知貨件';
 if(v.phase!=='landed'||v.body.id!==b.body||b.air||!v.feats.has('base:'+b.id)||reachTo(b,v)>LINK)return '需在已接入的地面站實際裝貨';
 const k=key as PackageId,q=packs[k],h=chooseHold(v,q,true);
 if(!h)return '沒有已開門且容積、承重足夠的貨櫃';if(q.kg>600&&!canOffloadHeavy(v,b))return '重件需坡道、吊索或吊機';
 if(stationStock(b,k)<1)return '本站未存有完整一包；不動用在途、已建成或已鋪設的物資';
 const t=b.town;if(q.k===0){[400,100,50].forEach((n,i)=>b.plant!.kg[i]-=n);}
 else if(q.k===-1)t!.food-=20;else if(q.k===-2){b.fieldTools![k]!--;if(k==='pumpArm'&&t)t.fieldPump=b.fieldTools![k]??0;}else if(q.k===-3){
  for(const kind of ['pipes','cables','fuelLines'] as const){const stock=owned(t!,kind);(t!.kits??={})[kind]=stock-8;}
 }else t!.prefabs![q.k]!--;
 (v.fieldLoads[h.id]??=[]).push({code:k,kg:q.kg,m3:q.m3,fee:0});v.rebuild();return '';
}

export const spares={
 sparePanel:{part:'panelL',tech:'power1'},spareLeg:{part:'legL',tech:'land2'},spareChute:{part:'chute',tech:'rocket2'}
} as const;
type Spare=keyof typeof spares;
const spareModel=(key:string)=>Object.hasOwn(spares,key)?spares[key as Spare]:null;
declare module './outpost.ts' {interface Base{retiredParts?:Partial<Record<Spare,number>>}}
const atBench=(b:Base,v:Vessel)=>!b.air&&v.phase==='landed'&&v.body.id===b.body&&v.feats.has('base:'+b.id)&&reachTo(b,v)<=LINK;
/** The old canopy can remain inside its housing after tearing. A member actually lost in flight is
 * absent from the ship; installing its replacement cannot create scrap from the missing mass. */
export function spareJobs(v:Vessel,b:Base){
 if(!atBench(b,v))return [];const h=holds(v).filter(q=>!v.aero.covered.has(q.id));
 return (Object.entries(spares) as [Spare,(typeof spares)[Spare]][]).flatMap(([key,model])=>
 v.L.insts.filter(i=>i.def.id===model.part&&v.attached[i.group]&&(!i.parent||v.on(i.parent))&&(v.gone[i.k]||
  // Torn canopy state is vessel-wide; only claim an identifiable worn physical canopy.
  (key==='spareChute'&&v.chute==='gone'&&v.on(i)&&v.aero.insts.filter(s=>s.def.chute).length===1))).map(i=>({key,id:i.k,part:model.part,name:i.def.name,
  carried:h.reduce((sum,q)=>sum+q.load.filter(p=>p.code===key&&p.kg===packs[key].kg&&p.m3===packs[key].m3).length,0),station:stationStock(b,key),worn:v.on(i)})));
}
export function replaceFieldPart(b:Base,v:Vessel,id:number){
 const job=spareJobs(v,b).find(j=>j.id===id);if(!job)return '需在已接入的地面站，且相同型號安裝位或損壞件必須留在船上';
 const k=job.key,q=packs[k],bin=holds(v).find(h=>!v.aero.covered.has(h.id)&&h.load.some(p=>p.code===k&&p.kg===q.kg&&p.m3===q.m3));
 if(!bin&&!job.station)return '需要已運抵的同型飛行備品；固定建物與原料不可替代';
 if(bin){const i=v.fieldLoads[bin.id].findIndex(p=>p.code===k&&p.kg===q.kg&&p.m3===q.m3);v.fieldLoads[bin.id].splice(i,1);}else b.fieldTools![k]!--;
 if(job.worn){const retired=b.retiredParts??={};retired[k]=(retired[k]??0)+1;}
 const i=v.L.insts.find(i=>i.k===id)!;v.gone[id]=false;v.temp[id]=290;v.rebuild();
 if(i.def.chute){v.chute='packed';v.chuteFill=0;v.chutes.delete(i.u);if(!v.stages.slice(v.stage).some(x=>x.includes(i.u)))v.stages.splice(v.stage,0,[i.u]);}
 v.feats.add('fieldRefit');return '';
}

