/** A research adviser, not an alternative unlock system. All costs and prerequisites come from Career. */
import {Career, TECH, JOB, isAuto, MILES} from './career.ts';
import {catalog} from './town.ts';import {assignment} from './expedition.ts';import {BODY} from './bodies.ts';import type {World} from './world.ts';
import {upgrades} from './plant.ts';

type Entry={id:string;group:string;title:string;gear:string;paths:string[][];source:string;fallback:string;action:string;lots:number[];up:number[];evidence?:string};
const e=(id:string,group:string,title:string,gear:string,paths:string,source:string,fallback:string,action:string,lots:number[]=[],up:number[]=[],evidence?:string):Entry=>({id,group,title,gear,paths:paths.split('|').map(v=>v.split('+')),source,fallback,action,lots,up,evidence});
const kit='母星採購或由實際運抵的貨櫃卸下；飛行零件不能用建材製造。', metal='以倉內金屬、合金、電子施工；初期可從母星進口缺料。',route='款項、燃料與運力按實際出發的載具或委外貨單計算。';
export const BLUEPRINTS:Entry[]=[
 e('home','T0','母星整備','組裝、採購、倉庫、發射台、預製套件','start',kit,'先用晨霧，儀器回收後再換圖。','用氣球帶回氣象資料。'),
 e('solar','T1','展開電力','折疊電站、電纜、配電箱、儲能櫃','power1',metal,'短程可用飛船電池；等補給，不必趕著蓋廠。','比較當地日照與夜間續航。',[1,12]),
 e('survey','T2','選址初勘','軌道測繪、地面探測車、候選地比較','survey|rover1',kit,'沒有測繪衛星可運一台探測車採樣。','先釘選兩地，再比較地形與燃料成本。'),
 e('cores','T2','深層探勘','地質雷達、取芯機、地層資料','lab',kit,'先用表層樣本，不把未探明礦藏當庫存。','帶雷達或取芯機親自調查。',[5]),
 e('worksite','T3','第一座工地','工地艙、吊臂、道路、管線、工程車、露冰取水','land2+power1',metal,'先帶預製套件、電池與成品補給。','送材料、展開供電並實際卸貨。',[0,14]),
 e('refinery','T4','現地煉油','採冰井、冰水電解站、燃料槽、氣體分離塔','mineT',metal,'先運成品推進油，可先加注而不做當地製油。','按水、電及灌溉預留設置產線。',[3,15,16],[1]),
 e('smelting','T5','礦冶','分選、合金、真空精煉爐、回收場','metalT',metal,'先進口金屬、合金與電子。','先花進口材料建第一座設施，再核對日產。',[11],[0]),
 e('machining','T6','固定設備加工','基地加工、固定電控、建材回收','plantT',metal,'進口電子；飛船與零件一律採購。','改善固定設備的材料處理。',[11]),
 e('truck','T7','地面運輸','貨車、充電車位、工程庫','rover2',metal,'既有基本調運可繼續，無須重新研究。','先連通固定站點並觀察貨物抵達。',[14]),
 e('dispatch','T7','進階調度','調度塔、改送、避堵、自主導航','smartT',route,'人工改送或先用固定航線。','保留回程與最低存量再排程。'),
 e('beds','T8','短住與口糧','居住艙、氣閘、融冰井、溫室、診所','land2+power1',metal,'可以先帶密封口糧，不必先研究長期居住。','計算第一位居民所需的床位、水、電和七日口糧。',[2,3,4,6,19]),
 e('loop','T8','長期居住','生態循環艙、淨水、穀倉','station2',metal,'暫用外站進口水冰或密封口糧。','先找灌溉餘量，再比較循環與進口。',[7,17],[3]),
 e('isotope','T9','長夜電力','同位素電源、散熱器','deepT',metal,'有足夠日照時可用太陽能及儲能。','用最長黑夜驗證住艙能否持續供電。',[13],[2]),
 e('array','T9','高效陣列','高效板、儲能、日照','powT',kit,'偏遠處改用穩定同位素電源。','先量日照，再決定陣列與儲能量。',[1,12]),
 e('pad','T10','裝卸坪','貨運吊機、裝卸坪、轉運貨架、加注','land2',metal,'未建起重機，仍可用著陸船卸貨。','預留貨物與返程油量再安排交付。',[],[4]),
 e('port','T10','軌道碼頭','接駁廊橋、泊位、軌道碼頭','station',kit,'可直接讓兩船會合對接。','驗證中轉泊位與在途貨單。'),
 e('city','T11','聚落工程','區域供電、公寓、學院、診所、保鮮穀倉','cityT',metal,'可維持小型聚落，先運送短住所需的補給。','先查樓宇與供養能力，再增加住民。',[6,10,18,19]),
 e('export','T12','低重力出口','電磁貨運、貨運加速軌、脈衝儲能、軌道收貨','massT',metal,'沒有接收端可改用貨船；不彈射人員。','確認低重力出發地及軌道收貨端。',[],[5]),
 e('agro','R1','太空農業','低重力栽培、極夜補光、垂直農場','land2+power1',metal,'先做普通試種、從外站進口食物。','用實際收成與研究驗證品種。',[4,10],[],'溫室、實驗艙；高緯或低重力試種的成果不能用知識購買。'),
 e('medicine','R2','太空醫學','醫療客艙、診所、健康觀測','crew1',kit,'可維持短程考察；未實證不視為能做遠航。','安排醫官或醫師與實驗艙合作。',[19],[],'長途醫療艙須完成對應研究並送回成果。'),
 e('habitat','R3','外星工程','地層調查、地下住宅、氧氣循環','lab+land2+power1',metal,'地面住艙不必等地下住宅研究完成。','出動雷達調查或送實物回研究站。',[2,7],[],'地下住宅需在現場實證，不需先養到百人。'),
 e('public','R4','公共服務','觀光、社區、公共服務、國際長約','tour',route,'先安排小隊考察，無須先蓋旅館。','比較住床、交通席位與可服務期間。',[8,18,19],[],'實際接駁、客源與食宿仍須另外準備。'),
 e('science','R5','聯合研究','生物、天文、材料、國際合作、科學平台','probe2',kit,'先用船載儀器完成首份研究。','送出首筆新樣本再決定要哪個研究室。',[5],[],'不同課題需要實地樣本、儀器、人員或在地環境。')
];
export const blue=(id:string)=>BLUEPRINTS.find(b=>b.id===id);
type Stored=Career&{equipmentGoals?:string[]};
export function goals(c:Stored){return [...new Set(Array.isArray(c.equipmentGoals)?c.equipmentGoals:[])].filter(id=>!!blue(id)).slice(0,Math.max(0,3-c.targets.length));}
export const researchSlotCount=(c:Stored)=>c.targets.length+goals(c).length;
export function trackBlueprint(c:Stored,id:string){if(!blue(id))return false;const a=goals(c);if(a.includes(id)){c.equipmentGoals=a.filter(x=>x!==id);return true;}if(researchSlotCount(c)>=3)return false;c.equipmentGoals=[...a,id];return true;}
/** Enumerate the tiny OR branches jointly so a shared prerequisite is never paid twice. */
export function planUnion(c:Career,ids:string[],base=c.targets){
 let options=[base.filter(id=>!!TECH[id])];
 for(const id of [...new Set(ids)].slice(0,3)){const b=blue(id);if(b)options=options.flatMap(a=>b.paths.map(p=>[...new Set([...a,...p])]));}
 return options.map(ids=>({ids,...c.researchPath(ids)})).sort((a,b)=>a.total-b.total||a.ids.length-b.ids.length||a.ids.join(',').localeCompare(b.ids.join(',')))[0];
}
export const matchesBlueprint=(q:string)=>{const words=q.toLocaleLowerCase().trim().split(/\s+/).filter(Boolean);return BLUEPRINTS.filter(b=>words.every(k=>/^[tr][0-9]+$/.test(k)?b.group.toLowerCase()===k:[b.group,b.title,b.gear,b.source,b.fallback,b.action,...b.paths.flat().map(id=>TECH[id]?.name??id)].join(' ').toLocaleLowerCase().includes(k)));};
export function materialsFor(b:Entry){return [...b.lots.flatMap(i=>catalog[i]?[{name:catalog[i][0] as string,kg:catalog[i].slice(1,4).map(Number)}]:[]),...b.up.flatMap(i=>upgrades[i]?[{name:upgrades[i].name,kg:[...upgrades[i].kg]}]:[])];}
export const BRANCHES=[['短住與進口',['land2','power1']],['太空旅行',['land2','power1','tour']],['金屬冶煉',['land2','power1','metalT']],['現地燃料',['land2','power1','mineT']],['長期有人',['land2','power1','station2']],['燃料＋長住',['land2','power1','mineT','station2']]] as const;
export function branchCosts(c:Career){const first=c.researchPath(['land2','power1']);return BRANCHES.map(([name,ids])=>{const p=c.researchPath([...ids]);return {name,...p,extra:p.total-first.total,ready:p.missing.filter(t=>t.need.every(id=>c.tech.has(id))),common:p.missing.filter(t=>first.missing.some(x=>x.id===t.id))};});}
export function knowledgeOptions(c:Career){const done=(id:string)=>(c.best['job:'+id]??0)>0;return Object.values(JOB).filter(j=>j.rp>0&&!done(j.k)&&j.need.every(id=>c.tech.has(id))&&(!j.after||done(j.after))&&(isAuto(j.k)||c.jobs.some(x=>x.k===j.k&&!x.done))).map(j=>({id:j.k,name:j.name,how:j.how||j.text,rp:c.jobs.find(x=>x.k===j.k&&!x.done)?.rp??j.rp,auto:isAuto(j.k)}));}

export function nextPlayableAction(c:Career,b:Entry){
 if(!planUnion(c,[b.id],[]).missing.length)return b.action;
 if(c.tech.has('power1')&&c.tech.has('land2'))return '先用已有工地：運抵口糧、水冰或成品油，讓居住與補給獨立運作。'+b.fallback;
 if(c.tech.has('survey'))return '先買已解鎖的測繪設備送上軌道，觀測候選區；不需要先蓋工廠。';
 if(c.tech.has('rover1'))return '先駕現有探測車走到候選地，核對現地觀測；不用等測繪衛星。';
 if(c.tech.has('rocket1'))return '先用現有探空火箭分節並回收，帶儀器在新的高度帶實測。';
 return c.canBorrow()?'到管制中心借用晨霧，取得實際高空讀數並安全回收。':'用晨霧做地表與高空觀測，帶儀器回來；不用等待撥款。';
}
/** Conservative route budgets. Include only named nonrepeatable achievements and currently available jobs.
 * Flight qualification is a technology filter, not a promise that every design/order is achievable. */
export function expeditionOptions(c:Career,settled:boolean,w?:World){
 // Only count previously sighted destinations or the near moon. Unknown bodies and unverified random relics earn no projected points.
 if(!w||!c.tech.has('orbit1'))return [];
 const sites=new Set(['near',...(w.surveys??[]).map(x=>x.b),...(w.bases??[]).map(x=>x.body),...(w.first?[w.first.body]:[])]),has=(...ids:string[])=>ids.some(id=>c.has(id));
 const gear:Record<string,()=>boolean>={
  near:()=>has('mine','mineS'),rust:()=>has('roll1','roll2','roll3'),ember:()=>has('spec'),skip:()=>has('legS','leg','legL'),glow:()=>has('rtg'),rime:()=>has('gpr')&&has('mine','mineS'),veil:()=>has('arm'),deep:()=>has('mag'),hoar:()=>settled&&has('labG'),lamp:()=>has('scope'),salt:()=>has('labB')&&has('arm'),plume:()=>has('gpr')&&has('rtg'),comb:()=>has('cam','camW'),glass:()=>has('roll1','roll2')&&has('lamp','lampL'),herd:()=>has('dish'),dusk:()=>has('roll1','roll2'),tide:()=>has('mag')&&has('spec'),reef:()=>true,'hidden-1':()=>has('lamp','lampL')
 };
 return [...sites].filter(id=>{const b=BODY[id];if(!b||b.home||id==='sun'||('survey:'+id in w.done)||!gear[id])return false;
  if(!c.tech.has('sat')||id!=='near'&&!c.tech.has('deepT'))return false;const orbital=['deep','lamp','comb','herd','reef'].includes(id);
  return (orbital||c.tech.has('land'))&&gear[id]();
 }).map(id=>{const [name,how]=assignment(BODY[id]);return {id:'survey:'+id,name:BODY[id].name+' · '+name,rp:6,how:how+' 需有電，實際抵達完成才入帳。'};});
}
export function routeBudget(c:Career,settled:boolean,w?:World){
 const req:Record<string,string[]>={
 high:['start'],space:['orbit1'],sat:['orbit1','sat'],nearBy:['orbit1','sat'],nearLand:['land','sat'],dock:['dockT','orbit1'],rust:['deepT'],rustLand:['deepT','land'],mist:['deepT','land'],ring:['giant2','deepT'],deep:['giant2','deepT'],beyond:['deep2','giant2'],
 ...(settled?{crew:['orbit1','crew1'],crewOrbit:['orbit1','crew1'],nearWalk:['land','crew1'],station:['station']}:{}),
 };
 const miles=MILES.filter(m=>req[m.id]&&c.mine[m.id]===undefined&&req[m.id].every(t=>c.tech.has(t))).map(m=>({id:m.id,name:m.name,rp:c.first[m.id]?Math.round(m.rp*.45):m.rp,how:m.hint}));
 const crewRequired=new Set(['tour','velvet','resc','resc2','escape','pax-one','pax-cape','pax-round','pax-many','pax-isle','coral']);
 const jobs=knowledgeOptions(c).filter(j=>settled||(!j.id.startsWith('st-')&&!crewRequired.has(j.id)));
 const expeditions=expeditionOptions(c,settled,w);return {miles,jobs,expeditions,total:[...miles,...jobs,...expeditions].reduce((n,j)=>n+j.rp,0)};
}

/** Each profile compares real readings on the same flight. It goes through the science data store,
 * so repeated clicks, loading, and flights can never mint a second copy of an awarded profile. */
export function profileObservations(v:import('./vessel.ts').Vessel):import('./science.ts').Find[]{
 if(!v.body.home||v.phase==='dead'||!v.aero.insts.some(i=>i.def.sci==='temp'))return [];
 const h=v.phase==='fly'?Math.max(0,v.alt):0;if(h>=(v.body.atm?.top??70000))return [];
 const current=15-Math.min(11000,h)*.0065;
 const rows=[{id:'shore',name:'海岸混合層',a:[0,250],b:[750,2500]},{id:'cloud',name:'低雲層',a:[750,2500],b:[3000,6000]},{id:'upper',name:'高空遞減率',a:[3000,6000],b:[8000,11000]}];
 return rows.flatMap(q=>{const inBand=(x:number,range:number[])=>x>=range[0]&&x<=range[1];
 const other=inBand(h,q.b)?q.a:inBand(h,q.a)?q.b:null;if(!other)return [];
 const a=v.reads.find(x=>x.t!==null&&Number.isFinite(x.t)&&inBand(x.h,other));if(!a||a.t===null)return [];
 return [{key:'profile:home:'+q.id,name:q.name+'溫差剖面',text:'本次飛行分別於 '+Math.round(a.h)+' m、'+Math.round(h)+' m 實測 '+a.t.toFixed(1)+' °C、'+current.toFixed(1)+' °C，兩測點溫差 '+Math.abs(current-a.t).toFixed(1)+' °C。'}];});
}
