import type {Base} from '../sim/outpost.ts';
import {catalog,capacity,type Town} from '../sim/town.ts';
import {kindList,machines,refineryMass,intermediateMass,refineryCapacity,machineForecast,refPower,oreNames,discardWaste,buildRefinery,repairRefinery,setMachine,startKit,cancelKit,retrofit,configureRefinery,type Refinery,type RefineryLedger} from '../sim/refinery.ts';
type T=Town&{refinery?:Refinery};type Stock=[number,number,number];
const esc=(s:string)=>s.replace(/[&<>"']/g,x=>'&#'+x.charCodeAt(0)+';');
const kg=(n:number)=>Math.round(n*10)/10;
export function refineryPanel(t:T,stock:Stock,b:Base,ledger?:RefineryLedger){
 const r=t.refinery,tag=esc(b.id),btn=(a:string,x:string,n:string)=>'<button data-h="yard" data-v="'+a+':'+tag+':'+x+'">'+n+'</button>';
 const c=capacity(t),demand=refPower(t);
 return '<details><summary>深層原礦、冶金及電子工區</summary><p>本線處理新開採的深層原礦，不重算既有採冰或回收場。所有原料與在製套件都按 kg 計，無功率則停機。工區採用聚落座標（每格 3 m）；安裝設備需空地、可接線。</p>'+
 '<p>材料倉：'+stock.map(kg).join('／')+' kg；工區佔倉 '+kg(refineryMass(t))+' kg。住艙等優先，剩電 '+kg(c.spare)+'，設備額定負載 '+kg(demand)+'；不足時按實際剩電處理。夜間可排停工。昨日實耗 '+kg(r?.lastPower??0)+'。</p>'+
 (r?'<p>原礦與中間品 '+kg(intermediateMass(r))+'/'+refineryCapacity(r).intermediate+' kg；尾料 '+kg(r.tailings)+'/'+refineryCapacity(r).tailings+' kg；從倉實際清運 '+kg(r.discarded)+' kg。</p><p>'+oreNames.map((name,i)=>name+' '+kg(r.ore[i])+' kg').join('；')+'；矽材 '+kg(r.silicon)+' kg。'+btn('refDump','once','清運尾料')+' '+btn('refDump','auto',r.autoTailings?'停用自動清運':'開啟自動清運')+'</p>':'')+
 '<label>工地 X <input id="refX_'+tag+'" type="number" value="6" step="1"></label> <label>Z <input id="refZ_'+tag+'" type="number" value="6" step="1"></label><p>選設備、座標與報價（材料金／合／電）。每個設備需實際交料及工程車日，不能免費疊加。</p>'+
 kindList.map(k=>{const m=machines[k];return '<details><summary>'+m.name+' · '+m.cost.join('／')+' kg · '+m.days+' 日</summary><p>收納 '+m.mass+' kg／'+m.volume+' m³，展開 '+(m.size*2+1)*3+' m 見方；限整地與連續地基。電纜與輸送帶應接至機台側邊一格。功率 '+m.power+'，無料待機 0.025。 '+m.description+'</p>'+btn('refBuild',k,'此座標建造')+'</details>'}).join('')+
 (r?.machines.map(m=>{const f=machineForecast(t,stock,m,b.plant?.cargo?.kg.reduce((a,n)=>a+n,0)??0,ledger);return '<p><b>'+machines[m.kind].name+' #'+m.id+'</b>（'+m.x+','+m.z+'）'+(m.left?' · 施工尚 '+m.left+' 日':' · '+esc(m.why)+'；額定 '+kg(f.rated)+'，昨日入出量 '+kg(m.last)+'，耗損 '+kg(m.wear)+'%')+(f.seam?'<br>深礦剩 '+kg(f.seam.remaining)+' kg，每區共用日產 300 kg；成分 '+f.seam.ore.map(x=>Math.round(x*100)+'%').join('／')+'，同區鑽機不疊產。':'')+'<br>'+btn('refToggle',m.id+'/pause',m.hold?'恢復':'停工')+' '+btn('refToggle',m.id+'/day',m.daylight?'允許夜班':'只白日運轉')+' '+btn('refRepair',String(m.id),'維修（20／5／5 kg）')+'</p>'}).join('')??'')+
 (r?.machines.some(m=>m.kind==='smelt'&&!m.left)?'<p>真空精煉套件（1200／240／120 kg）：工速、電力、入料同比 +35%，配方守恆。'+(r.boost?'已裝備':btn('refBoost','','購買'))+'</p>':'')+
 (r?.machines.some(m=>m.kind==='kit'&&!m.left)?'<h4>現場預製工單</h4>'+(r.kit?'<p>'+catalog[r.kit.k]?.[0]+'，剩 '+kg(r.kit.left)+' 日。已鎖入工單 '+r.kit.material.join('／')+' kg，不可再次使用。'+btn('refKit','cancel','撤回尚未施工工單')+'</p>':catalog.map((d,i)=>i?'<p>'+d[0]+' · '+d.slice(1,4).join('／')+' kg '+btn('refKit',String(i),'裝配一件')+'</p>':'').join('')):'')+'</details>'
}
export function refineryAction(b:Base,action:string,arg:string,seed:number,p?:{x:number;z:number}):string{
 const t=b.town as T|undefined,stock=b.plant?.kg;if(!t||!stock)return '需已接入聚落與建材倉';
 configureRefinery(t,b.body,b.dir,seed);
 if(action==='refBuild')return p?buildRefinery(t,stock,arg,p,{body:b.body,dir:[...b.dir],seed}):'請輸入施工座標';
 if(action==='refToggle'){const [id,mode]=arg.split('/');return setMachine(t,+id,mode)}
 if(action==='refRepair')return repairRefinery(t,stock,+arg)
 if(action==='refDump'){if(!t.refinery)return '未建工區';if(arg==='auto')t.refinery.autoTailings=!t.refinery.autoTailings;else if(arg==='once')discardWaste(t);else return '未知清運方式';return ''}
 if(action==='refKit')return arg==='cancel'?cancelKit(t,stock):startKit(t,stock,+arg)
 if(action==='refBoost')return retrofit(t,stock)
 return '不支援工區操作'
}
