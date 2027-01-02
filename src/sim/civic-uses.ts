/** Civic refits: one paid use per real, finished structure. Daily power/water/food draw is included in capacity's forecast, not a second source of rewards. */
import {catalog,minor,inClass,population,queue,type Town,type Lot} from './town.ts'
export const uses={
 hospital:{name:'綜合醫院',k:[19],kg:[180,60,40],days:3,power:2,role:3,note:'提高同日可安全接待的救援名額；仍需實際床位與糧食。'},
 relax:{name:'休閒中心',k:[8],kg:[60,20,10],days:1,power:1,role:8,note:'維持旅客舒適與休息。'},
 vista:{name:'透明觀景艙／星空餐廳',k:[8],kg:[100,40,20],days:2,power:1,role:8,note:'接入已存在的觀景行程，增加舒適度。'},
 sport:{name:'低重力運動中心',k:[8],kg:[100,40,15],days:2,power:1,role:8,note:'僅低重力環境提升觀景團舒適度。'},
 resort:{name:'地面度假村／旅客中心',k:[8],kg:[150,45,25],days:3,power:2,role:8,note:'接待服務與原有床位共用，不創造人口或新床。'},
 seed:{name:'種子庫',k:[4,7,10,26],kg:[80,25,15],days:2,power:1,role:0,note:'已在執行的育苗研究可縮短一筆採樣。'},
 algae:{name:'藻類培養槽',k:[7],kg:[120,30,20],days:2,power:2,role:0,note:'缺糧時每日消耗 40 kg 餘水補一份口糧。'},
 pack:{name:'食品加工廠',k:[17,6,29],kg:[100,20,10],days:2,power:1,role:4,note:'將倉內現有口糧封成應急乾糧，每日兩份，最多增十份封存容量。'},
 bio:{name:'生物研究所',k:[5],kg:[100,45,35],days:2,power:1,role:1,note:'輔助低壓育苗／耐寒封裝的實際研究。'},
 astro:{name:'天文台',k:[5],kg:[120,45,35],days:3,power:1,role:1,note:'輔助長夜測繪研究，僅已開課題。'},
 materials:{name:'材料研究中心',k:[5],kg:[120,45,30],days:2,power:1,role:1,note:'輔助再生建材與低溫分離研究。'},
 medical:{name:'醫療研究站',k:[5],kg:[100,45,40],days:2,power:1,role:3,note:'醫師助研究員完成耐寒封裝；不發另一份研究獎。'},
 international:{name:'國際研究中心',k:[5],kg:[140,50,30],days:3,power:1,role:1,note:'配合正在履約的代管實驗室／跨國學院，提升接待容量。'},
 simulator:{name:'模擬訓練中心',k:[18],kg:[100,40,60],days:3,power:2,role:5,note:'實際工程師／飛行員授課時每日多一課時。'},
 archive:{name:'博物館／歷史登錄中心',k:[5,8],kg:[70,30,15],days:2,power:1,role:8,note:'已有地方史記錄才增加旅客舒適，不複製景點。'},
 commerce:{name:'商業／區域管制中心',k:[8,18],kg:[100,40,30],days:2,power:1,role:4,note:'共用現有輸配與服務；提升接待調度。'},
 shelter:{name:'地下住艙／隔離氣閘',k:[2,24,25],kg:[160,70,30],days:3,power:0,role:-1,note:'僅已完成地下調查，在長夜由地下保溫減少一單位負載。'},
 oxygen:{name:'氧氣再生站',k:[7],kg:[140,50,35],days:3,power:1,role:2,note:'供氣監測，提供已有床位的額外備援；不創造床位。'}
} as const
export type CivicMode=keyof typeof uses
export type CivicFit={mode:CivicMode;ordered:number;ready:number;left:number;last?:number}
export type CivicPlan={used:number,food:number,water:number,ready:Partial<Record<CivicMode,number>>,installed:number[],pack:number,packedCap:number,oxygenBeds:number}
const modeOf=(l:Lot)=>l.civic?.mode
const complete=(t:Town,l:Lot)=>!!l.civic&&l.civic.left===0&&t.age>=l.civic.ready&&!l.left&&!l.build?.pending
export function installCivic(t:Town,kg:number[],l:Lot,id:string){
 if(!Object.hasOwn(uses,id)||!t.lots.includes(l)||l.left||l.build?.pending)return '需已驗收的相容建築'
 if(!t.study)return '需傳回地層圖後再改裝'
 const mode=id as CivicMode,u=uses[mode];if(!(u.k as readonly number[]).includes(l.k))return '建築用途不相容'
 if(l.civic?.mode===mode)return '已選此用途'
 if(mode==='sport'&&(t.siteG??Infinity)>3)return '運動專區須低重力'
 if(mode==='shelter'&&!t.findings?.includes(8))return '地下住宅需實地地下測繪成果'
 if(t.service&&(l.k===5||l.k===8||l.k===19||l.k===18))return '先結束履約、訪客或回程'
 if(u.kg.some((n,i)=>!Number.isFinite(kg[i])||kg[i]<n))return '改裝材料不足'
 for(let i=0;i<3;i++)kg[i]-=u.kg[i];l.civic={mode,ordered:t.age,ready:t.age+u.days,left:u.days};return ''
}
/** Each employed engineer can progress one refit each powered day; leave inactive sites untouched. */
/** A free worker is physically available, not in class, a visiting project duty, a juvenile, or an absent role. Current on-site service claims one worker of every required specialty. */
export function eligibleCivicStaff(t:Town,role:number){
 return t.cats.filter(c=>c.role===role&&!minor(t,c)&&!inClass(t,c.id)&&!t.intlDuty?.includes(c.id))
}
const serviceAssigned=(t:Town,role:number)=>Number(t.service?.phase==='stay'&&t.service.roles.includes(role))
function serviceUse(t:Town,mode:CivicMode){
 const kind=t.service?.phase==='stay'?t.service.kind:undefined
 return ((kind==='rescue'||kind==='resettle')&&mode==='hospital')||
 ((kind==='lab'||kind==='academy')&&mode==='international')||
 (kind==='tour'&&['relax','vista','sport','resort','archive','commerce'].includes(mode))
}

export function advanceCivicFits(t:Town,active:Lot[]){
 if(t.blackout)return 0
 const building=Math.min(queue(t).length,1+Number(active.some(l=>l.k===14)));
 let crew=Math.max(0,eligibleCivicStaff(t,2).length-serviceAssigned(t,2)-building-t.lots.filter(l=>l.civic?.last===t.age).length),done=0;
 for(const l of active.slice().sort((a,b)=>a.id-b.id)){const f=l.civic;if(!crew||!f||f.left<=0||f.last===t.age)continue;
  if(!Object.hasOwn(uses,f.mode))continue;crew--;f.last=t.age;f.left--;f.ready=t.age+Math.max(1,f.left);if(!f.left)done++
 }return done
}

export function clearCivic(t:Town,l:Lot){if(!t.lots.includes(l)||!l.civic)return '未改裝';if(t.service&&(l.k===5||l.k===8||l.k===19||l.k===18))return '先結束服務合約';delete l.civic;return ''}
export function shelterDiscount(t:Town,l:Lot){return t.sun===0&&modeOf(l)==='shelter'&&complete(t,l)&&t.findings?.includes(8)?l.k===2?.5:1:0}
export function planCivic(t:Town,active:Lot[],spare:number,water:number,room:number):CivicPlan{
 const p:CivicPlan={used:0,food:0,water:0,ready:{},installed:[],pack:0,packedCap:0,oxygenBeds:0};
 if(!(spare>=0)||t.blackout)return p
 // Stable order, one specialist/shift can directly staff one added civic use. Existing base production is unchanged.
 const staff=new Map<number,number>(),shared=new Set<number>(),running=active.filter(l=>complete(t,l)).sort((a,b)=>a.id-b.id)
 const pop=population(t);for(const l of running){const key=modeOf(l)!;if(!Object.hasOwn(uses,key))continue;const u=uses[key];if(spare<p.used+u.power||key==='sport'&&(t.siteG??Infinity)>3)continue
  const borrowed=u.role>=0&&serviceAssigned(t,u.role)>0&&serviceUse(t,key)&&!shared.has(u.role);
  if(u.role>=0){const n=eligibleCivicStaff(t,u.role).length;if(!n||!borrowed&&(staff.get(u.role)??0)>=Math.max(0,n-serviceAssigned(t,u.role)))continue}
  if(key==='algae'&&(water-p.water<40||room-p.food<1||t.food+(t.packed??0)+p.food>=pop))continue
  if(key==='archive'&&!t.ending&&!(t.history?.length>=4))continue
  if(key==='shelter')continue;
  p.used+=u.power;p.installed.push(l.id);p.ready[key]=(p.ready[key]??0)+1;if(u.role>=0){if(borrowed)shared.add(u.role);else staff.set(u.role,(staff.get(u.role)??0)+1)}
  if(key==='algae'){p.food++;p.water+=40}if(key==='pack'){p.pack+=2;p.packedCap+=10}
  if(key==='oxygen')p.oxygenBeds+=Math.min(4,active.filter(x=>[2,24,25].includes(x.k)).reduce((n,x)=>n+(x.k===2?2:x.k===24?8:24),0))
 }p.oxygenBeds=Math.min(p.oxygenBeds,active.filter(x=>[2,24,25].includes(x.k)).reduce((n,x)=>n+(x.k===2?2:x.k===24?8:24),0));return p
}
export function settleCivic(t:Town,p:CivicPlan){if(!p.pack)return 0;const n=Math.max(0,Math.min(p.pack,(t.projects?.includes(5)?10:6)+p.packedCap-(t.packed??0),t.food-Math.max(4,population(t)*4)));if(n){t.food-=n;t.packed=(t.packed??0)+n}return n}
export function researchBonus(p:CivicPlan,topic:number,count:number){if(!count)return 0;const good=topic===1?['seed','bio']:topic===2||topic===4?['materials']:topic===3?['astro']:topic===5?['bio','medical']:[];return Number(good.some(k=>!!p.ready[k as CivicMode]))}
export function trainingBonus(p:CivicPlan,role:number){return Number([2,7].includes(role)&&!!p.ready.simulator)}
export function civicComfort(p:CivicPlan){return Math.min(3,['relax','vista','sport','resort','archive','commerce'].reduce((n,k)=>n+Number(!!p.ready[k as CivicMode]),0))}
export function rescueSlots(p:CivicPlan){return Math.min(6,(p.ready.hospital??0)*4+((p.ready.hospital??0)?Math.min(2,p.oxygenBeds):0))}
export function civicName(l:Lot){return l.civic&&Object.hasOwn(uses,l.civic.mode)?uses[l.civic.mode].name:catalog[l.k][0]}
