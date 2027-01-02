/** Blueprint v2 stores geometry and job preferences, never ores, free finished buildings or citizens. */
import {layout,catalog,place,autoLines,equip,needsLine,door,key,route,radiusOf,type Town,type Lot,type Layout,type Point,type Network} from './town.ts';
import {buildRefinery,machines,kindList,type RefineryMachine} from './refinery.ts';
import {pinWork} from './traffic.ts';
type Stock=[number,number,number];type Env={body:string;dir:[number,number,number];seed:number};type Kind=RefineryMachine['kind'];
const layers=['pipes','cables','belts','fuelLines'] as const;
export type District={v:2;lots:Layout;rigs:{kind:Kind;x:number;z:number;daylight?:boolean;hold?:boolean}[];lines:Partial<Record<Network,Point[]>>;pins:(Layout[number]|null)[]};
export function captureDistrict(t:Town):District{
 const lots=layout(t),at=(id:number|null|undefined)=>{const l=t.lots.find(a=>a.id===id);return l?{x:l.x,z:l.z,r:l.r,k:l.k}:null;};
 return {v:2,lots,rigs:(t.refinery?.machines??[]).map(({kind,x,z,daylight,hold})=>({kind,x,z,daylight:!!daylight,hold:!!hold})),lines:Object.fromEntries(layers.filter(s=>t[s]!==undefined).map(s=>[s,t[s]!.map(({x,z})=>({x,z}))])),pins:[at(t.traffic?.pins?.[0]),at(t.traffic?.pins?.[1])]};
}
type Preview={error:string;added:number;cost:Stock;notes:string[];copy?:Town};
const point=(p:Point)=>!!p&&Number.isSafeInteger(p.x)&&Number.isSafeInteger(p.z);
const same=(l:Lot,p:Layout[number])=>l.x===p.x&&l.z===p.z&&l.k===p.k&&l.r===p.r;
export function previewDistrict(t:Town,kg:number[],data:unknown,blocked:(l:Lot)=>boolean=()=>false,env?:Env):Preview{
 const fail=(error:string):Preview=>({error,added:0,cost:[0,0,0],notes:[]}),blue:District=Array.isArray(data)?{v:2,lots:data,rigs:[],lines:{},pins:[]}:data as District;
 if(!blue||blue.v!==2||!Array.isArray(blue.lots)||!Array.isArray(blue.rigs)||!blue.lines||!Array.isArray(blue.pins)||blue.pins.length>2||blue.lots.length+blue.rigs.length>300||!blue.lots.length&&!blue.rigs.length)return fail('無可用的廠區藍圖');
 if(kg.length!==3||!kg.every(x=>Number.isFinite(x)&&x>=0))return fail('建材庫存無效');
 const copy=structuredClone(t),reserve=1e8,stock:Stock=[reserve,reserve,reserve],notes:string[]=[];let added=0,wiring=false,pinned=false;
 for(const p of blue.lots){
  if(!p||!Number.isFinite(p.x)||!Number.isFinite(p.z)||!Number.isInteger(p.k)||!catalog[p.k]||p.k===0||!Number.isInteger(p.r)||p.r<0||p.r>3)return fail('建物圖面無效');
  if(copy.lots.some(l=>same(l,p)))continue;const l={k:p.k,x:p.x,z:p.z,r:p.r,id:-1,left:0},reason=blocked(l)?'需避開實測降落區':place(copy,stock,l);if(reason)return fail(catalog[p.k][0]+' ('+p.x+','+p.z+') · '+reason);added++;
 }
 for(const m of blue.rigs){
  if(!point(m)||!kindList.includes(m.kind))return fail('工業機位圖面無效');
  if(copy.refinery?.machines.some(o=>o.x===m.x&&o.z===m.z&&o.kind===m.kind))continue;
  if(blocked({id:-1,k:1,x:m.x,z:m.z,r:0,left:0}))return fail(machines[m.kind].name+' · 需避開實測降落區');
  if(!env&&!copy.refinery?.env)return fail('需目的地實測資料才能安置工業機位');
  const reason=buildRefinery(copy,stock,m.kind,{x:m.x,z:m.z},env);if(reason)return fail(machines[m.kind].name+' ('+m.x+','+m.z+') · '+reason);
  const unit=copy.refinery!.machines.at(-1)!;unit.daylight=!!m.daylight;unit.hold=!!m.hold;added++;
 }
 for(const layer of layers){
  const drawn=blue.lines[layer];if(drawn!==undefined&&(!Array.isArray(drawn)||drawn.length>38000||!drawn.every(point)))return fail('線路圖面無效');
  if(drawn===undefined&&!copy[layer]&&(layer==='pipes'||layer==='cables'))continue;
  if(drawn===undefined&&layer==='fuelLines'&&!copy.lots.some(l=>needsLine(l,layer)))continue;
  const prior=copy[layer]??[],cells=new Map(prior.map(p=>[key(p),p]));let auto=autoLines(copy,layer);
  const rigs=copy.refinery?.machines??[];
  const covered=(p:Point)=>rigs.some(m=>Math.max(Math.abs(m.x-p.x),Math.abs(m.z-p.z))<=machines[m.kind].size);
  if(drawn?.some(covered))return fail('指定管線會穿過工業機位，請先調整圖面');
  // Re-route generated lines around machine footprints; routes from the source cannot replace local terrain checks.
  if(rigs.length){const blockers=copy.lots.concat(rigs.map(m=>({id:-1,k:1,x:m.x,z:m.z,r:0,left:0})));auto=[];
   for(const l of copy.lots.filter(l=>needsLine(l,layer))){const path=route(blockers,door(copy.lots[0]),door(l),radiusOf(copy));if(!path.length)return fail('自動佈線無可通行路徑：'+catalog[l.k][0]);auto.push(...path);}
   if(layer==='belts'||layer==='cables')for(const m of rigs){const d=machines[m.kind].size+1;
    const paths=[[d,0],[-d,0],[0,d],[0,-d]].map(([x,z])=>route(blockers,door(copy.lots[0]),{x:m.x+x,z:m.z+z},radiusOf(copy))).filter(x=>x.length).sort((a,b)=>a.length-b.length);if(!paths.length)return fail(machines[m.kind].name+' · 管線無法抵達接點');auto.push(...paths[0]);}
  }
  for(const p of [...drawn??[],...auto])cells.set(key(p),p);const next=[...cells.values()];if(next.length!==prior.length||!copy[layer]&&drawn!==undefined)wiring=true;
  const reason=equip(copy,stock,next,layer);if(reason)return fail(reason);
 }
 for(let i=0;i<blue.pins.length;i++){
  const target=blue.pins[i];if(!target)continue;if(!Number.isFinite(target.x)||!Number.isFinite(target.z)||!Number.isSafeInteger(target.k)||!Number.isSafeInteger(target.r))return fail('車輛指派圖面無效');
  const l=copy.lots.find(l=>same(l,target));if(!l?.left||copy.traffic?.pins?.[i]===l.id)continue;const reason=pinWork(copy,i as 0|1,l.id);if(reason)notes.push('車輛 '+(i+1)+'：'+reason+'，未派車');else{pinned=true;notes.push('車輛 '+(i+1)+' → '+catalog[l.k][0]);}
 }
 if(!added&&!wiring&&!pinned)return fail('設施及線路皆已就位');
 const cost=stock.map(v=>reserve-v) as Stock,lack=cost.map((v,i)=>Math.max(0,Math.ceil(v-kg[i])));
 return {added,cost,notes,...(lack.some(Boolean)?{error:'金屬／合金／電子缺 '+lack.join('／')+' kg'}:{error:'',copy})};
}
