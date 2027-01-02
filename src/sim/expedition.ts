/** 每一個存檔的地下訊號不同。先飛過、再實測，特殊發現只結算一次。 */
import { BODY, DAY, type Body } from './bodies.ts';
import type { Career } from './career.ts';
import { tie, NNAME, type Nid } from './nation.ts';
import type { World } from './world.ts';
import type { Vessel } from './vessel.ts';
import { strata } from './plant.ts';
import type { Survey } from './outpost.ts';
import {sunAt} from './outpost.ts';
type Project=[string,string,(v:Vessel)=>boolean];
const has=(v:Vessel,key:string)=>v.aero.insts.some(i=>(i.def.like??i.def.id)===key);
const grounded=(v:Vessel)=>v.phase==='landed';
const surface=(v:Vessel)=>sunAt(v.body,v.toFixed(v.r).normalize().toArray() as [number,number,number],v.t);
const project:Record<string,Project>={
 'hidden-1':['背面的長夜','停在夜側，打開探照燈。',v=>grounded(v)&&surface(v)<0&&v.lampOn],
 ember:['熾紅岩譜','讓裝有光譜儀的探測器在地表站穩。',v=>grounded(v)&&has(v,'spec')],
 skip:['比腳步還輕','以每秒 2 公尺以下觸地，放下腳架。',v=>grounded(v)&&v.touchSpeed<=2&&v.gear&&!v.feats.has('localBuild')],
 glow:['硫燈的影子','帶同位素電池在夜側地面記錄。',v=>grounded(v)&&surface(v)<0&&has(v,'rtg')],
 rime:['冰層剖面','在冰上放置探冰雷達和採冰機。',v=>grounded(v)&&has(v,'gpr')&&v.ice>0&&v.aero.insts.some(i=>i.def.mine)],
 veil:['雲海下方','帶取樣臂在海上濺落，分析海水。',v=>v.phase==='splashed'&&has(v,'arm')],
 deep:['深藍磁場','讓搭載磁力伸桿的無人衛星入軌。',v=>v.inOrbit&&!v.crew&&has(v,'mag')],
 hoar:['寒地溫室','在冰原著陸，維持有人居住的溫室。',v=>grounded(v)&&v.crew>0&&has(v,'labG')],
 lamp:['回望家園','以太空望遠鏡在軌道上觀測。',v=>v.inOrbit&&has(v,'scope')],
 salt:['鹽層切片','帶取樣臂與行動實驗箱在地面分析。',v=>grounded(v)&&has(v,'labB')&&has(v,'arm')],
 plume:['冰羽噴泉','在冰上放下探冰雷達和同位素電池。',v=>grounded(v)&&has(v,'gpr')&&has(v,'rtg')],
 comb:['蜂巢地形','在穩定軌道使用相機拍攝高緯地區。',v=>v.inOrbit&&v.camK>0&&Math.abs(v.r.y/v.r.length())>.6],
 glass:['暗面鏡光','在夜面用有電源的探測車打開工作燈。',v=>grounded(v)&&surface(v)<0&&v.lampOn&&v.wheels>1],
 herd:['牧石中繼站','為環繞衛星安裝碟形天線。',v=>v.inOrbit&&has(v,'dish')],
 dusk:['沿晨昏線','駕車到太陽接近地平線的位置，高度角約 ±12 度內。',v=>v.wheels>1&&grounded(v)&&Math.abs(surface(v))<.21],
 tide:['雙星潮汐','在地表放置磁力伸桿與光譜儀。',v=>grounded(v)&&has(v,'mag')&&has(v,'spec')],
 reef:['石礁上空','繞行時把軌道離心率降到 0.05 以下。',v=>v.inOrbit&&v.orbit.e<.05]
};
export function assignment(b:Body){
 if(project[b.id])return project[b.id].slice(0,2) as string[];
 if(b.id==='near')return ['極夜回聲','在南北緯 60° 以外有冰的地面停穩，帶著採冰機取樣。'];
 if(b.id==='rust')return ['沙海行跡','在地表以探測車移動，留下約一分鐘的行駛資料。'];
 if(b.gas)return ['環下的無線電','以無人衛星進入穩定軌道，保持供電一分鐘。'];
 if(b.atm && b.atm.rho(0)>1)return ['雲層浮標','展開浮空設備，在大氣中浮航一分鐘。'];
 if(b.sea)return ['聽潮','濺落後保持供電一分鐘。'];
 if(b.g<1)return ['輕落','以每秒 2 公尺以下觸地，展開腳架停駐。'];
 if(!b.atm)return ['漫長的夜','帶發電機在地表停駐，記錄一分鐘。'];
 return ['遠地觀象台','攜帶相機進入軌道，觀測一分鐘。'];
}
export function field(w:World,v:Vessel,c:Career|null,dt:number){
 const b=v.body,key='survey:'+b.id;
 if(b.home||b.id==='sun'||v.phase==='dead'||v.phase==='pad'||key in w.done||dt<=0)return '';
 const landed=v.phase==='landed', items=v.aero.insts;
 const ok=project[b.id]?project[b.id][2](v):b.id==='near'?landed&&Math.abs(v.restDir.y)>=Math.sin(Math.PI/3)&&v.ice>0&&items.some(i=>i.def.mine):
 b.id==='rust'?v.wheels>1&&v.rolling&&Math.abs(v.rollV)>1:
 b.gas?v.inOrbit&&!v.crew:
 b.atm&&b.atm.rho(0)>1?v.hasLift&&v.deployed&&v.phase==='fly'&&v.pressure()>0:
 b.sea?v.phase==='splashed':
 b.g<1?landed&&v.touchSpeed<=2&&v.gear&&!v.feats.has('localBuild'):
 !b.atm?landed&&items.some(i=>i.def.gen):v.inOrbit&&v.camK>0;
 if(!ok||!v.powered)return '';
 const score=key+':duration', goal=b.id==='near'||b.id==='skip'?1:60;
 w.done[score]=(w.done[score]??0)+Math.min(dt,2);
 if(w.done[score]<goal)return '';
 w.done[key]=v.t;
 if(c)c.rp+=6;
 return assignment(b)[0]+(c?' · 知識 +6':' · 已收錄');
}
const finds=['舊探測器的陶瓷銘牌','冰層深處的熱斑','中空岩壁的回聲','早期著陸器的支架','循環出現的微弱脈衝'];
export function inspect(w:World,m:Survey,c:Career|null){
 const g=strata(m.b,m.d,w.seed), code=Math.floor((g[0]*11+g[1]*17+g[2]*23)*7);
 const key='relic:'+m.b+':'+(code%finds.length);
 const text='金屬／合金／電子 '+g.map(n=>Math.floor(n*100)+'%').join('／');
 if(code%3||key in w.done)return text;
 w.done[key]=m.t;
 if(c)c.rp+=2;
 return text+' · 發現'+finds[code%finds.length]+(c?'，知識 +2':'');
}
export function relics(w:World){
 return Object.keys(w.done).filter(k=>k.startsWith('relic:')).map(k=>{
  const [,body,index]=k.split(':');return {body:BODY[body]?.name??'遠方',name:finds[+index],t:w.done[k]};
 });
}
const bulletins=[
 ['風暴前線','下一道沙暴抵達前，荒漠站需要一份實測氣壓資料。','rust','帶氣壓計的車在赤砂地表觀測', (v:Vessel)=>grounded(v)&&has(v,'baro')],
 ['衛星失聯','近月軌道的中繼衛星發出微弱訊號。','near','近月軌道派有天線的載具轉接', (v:Vessel)=>v.inOrbit&&v.aero.insts.some(i=>i.def.ant)],
 ['彗星窗口','海岸天文台預告彗星掠過的觀測窗口。','home','以相機或望遠鏡從暖汐軌道跟拍', (v:Vessel)=>v.inOrbit&&(v.camK>0||has(v,'scope'))],
 ['碎片通告','暖汐低軌將穿過碎片流。可先改繞高軌，沒有接受就不影響原任務。','home','進入近拱點高於大氣頂 60 公里的安全軌道', (v:Vessel)=>v.inOrbit&&v.orbit.pe-v.body.radius>(v.body.atm?.top??0)+60000],
 ['救援通信','近月極區考察隊需要短程通信保障。','near','在近月高緯地面啟動天線，替現場救援隊轉送訊息', (v:Vessel)=>grounded(v)&&Math.abs(v.restDir.y)>.65&&v.aero.insts.some(i=>i.def.ant)],
 ['國際聯測','海洋聯合考察徵求新的沿岸溫度樣本。','veil','在薄紗海上濺落，裝溫度計記錄', (v:Vessel)=>v.phase==='splashed'&&has(v,'temp')]
] as const;
export function alertOf(w:World,t:number){
 const season=Math.floor(t/(90*DAY)),i=(w.seed+season)%3,k=(w.seed+season)%bulletins.length,n=(['north','iron','sand'] as Nid[])[i],q=bulletins[k];
 const action=w.done['aid:'+season],left=Math.ceil(((season+1)*90*DAY-t)/DAY);
 return {season,n,who:NNAME[n],event:q[0]+'：'+q[1],next:bulletins[(k+1)%bulletins.length][0],k,body:q[2],task:q[3],left,action,bin:2-i};
}
/** Opt-in only. Watching the same condition from several vessels cannot multiply rewards. */
export function eventWatch(w:World,c:Career,v:Vessel,dt:number){
 const e=alertOf(w,v.t),key='aid:'+e.season;if(e.action!==4||v.body.id!==e.body||v.phase==='dead'||!v.powered||dt<=0||!bulletins[e.k][4](v))return '';
 const ticks=key+':watch';w.done[ticks]=Math.min(15,(w.done[ticks]??0)+Math.min(2,dt));if(w.done[ticks]<15)return '';
 w.done[key]=5;const first='event:file:'+e.k;const pay=first in w.done?0:35;if(pay){c.funds+=pay;w.done[first]=v.t;}
 tie(w,e.n,v.t,'共同完成「'+e.event.split('：')[0]+'」');return '實測已送交 '+e.who+' · 合作紀錄已保存'+(pay?' · 首份經費 +35':'，相同資料不重領經費');
}
export function respond(c:Career,w:World,t:number,id:number,choice:string){
 const e=alertOf(w,t);
 if(e.season!==id||e.action!==undefined||c.mine.sat===undefined)return false;
 if(choice==='supply'){
  if(c.works.bins[e.bin]<25)return false;
  c.works.bins[e.bin]-=25;tie(w,e.n,t,'送來急需的材料');w.done['aid:'+id]=1;
 }else if(choice==='study'){
  if(c.spendable()<70||('event:study:'+e.k) in w.done)return false;
  c.funds-=70;c.rp+=4;w.done['event:study:'+e.k]=t;w.done['aid:'+id]=2;
 }else if(choice==='field'){w.done['aid:'+id]=4;}else if(choice==='skip')w.done['aid:'+id]=3;else return false;
 return true;
}