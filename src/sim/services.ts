import {civicComfort,rescueSlots} from './civic-uses.ts';
import {DAY} from './bodies.ts';
import {cash} from './treasury.ts';
import type {Base} from './outpost.ts';
import type {World} from './world.ts';
import type {Career} from './career.ts';
import {capacity,roomReport,shortStayRoom,population,hasDuty,roles,catalog,type Town} from './town.ts';

export const terms={
 resettle:{name:'國際住民安置',client:'北礁同盟',seats:20,days:764,price:1520,roles:[3],kit:[19]},
 lab:{name:'代管實驗室',client:'鐵潮共和',seats:4,days:60,price:190,roles:[1],kit:[5]},
 mentor:{name:'培養訪學人才',client:'白沙諸島',seats:8,days:30,price:110,roles:[5],kit:[18]},
 academy:{name:'跨國學院',client:'北礁同盟',seats:12,days:90,price:260,roles:[1,5],kit:[5,18]},
 rescue:{name:'救援轉運',client:'白沙諸島',seats:6,days:7,price:70,roles:[3],kit:[19]},
 tour:{name:'星際觀景團',client:'鐵潮共和',seats:30,days:10,price:85,roles:[8],kit:[8]}
} as const;
export const itineraries={walk:{name:'基地屋頂觀景',price:70,fee:2,kit:8,staff:8},archive:{name:'站史與地質展廊',price:105,fee:8,kit:5,staff:1},garden:{name:'異星農場體驗',price:95,fee:6,kit:4,staff:0}} as const;
export type Itinerary=keyof typeof itineraries;
export function tourOffer(w:World,b:Base){const t=b.town!,id=t.tourPlan?.id??'walk',route=itineraries[id],tier=t.tourPlan?.tier??1,c=capacity(t);
 const ticket=Math.round(route.price*[.75,1,1.35][tier]),history=Math.min(6,Math.floor((b.log?.length??0)/3)+Number(!!t.ending)),scenery=1+Number(!!b.dir&&Math.abs(b.dir[1])>.55)+Number(!!t.study)+Math.min(4,t.projects?.length??0);
 const comfort=Math.min(6,c.at(19).length+c.at(8).length+civicComfort(c.civic)),safety=t.blackout?0:Math.max(0,4-Math.min(4,(t.serviceHistory??[]).filter(x=>x.early).length));
 const slot='tourMarket:'+b.body+':'+id;const seats=Math.max(0,Math.floor((10+scenery+history+comfort+safety)*[1.4,1,.65][tier])-(w.done[slot]??0));
 return {id,route,tier,ticket,seats,slot,scenery,history,comfort,safety,ready:!!c.at(route.kit).length&&hasDuty(t,route.staff)};
}
export function setTour(t:Town,id:string,tier:number){if(t.service||!Object.hasOwn(itineraries,id)||!Number.isSafeInteger(tier)||tier<0||tier>2)return false;t.tourPlan={id:id as Itinerary,tier};return true;}
export type Kind=keyof typeof terms;
export type Service={kind:Kind;uid:string;n:number;roles:number[];phase:'way'|'stay'|'back';due:number;start:number;days:number;streak:number;longest:number;fed:number;paid:number;held:number;max:number;last?:number;itinerary?:Itinerary;activityFee?:number;closedEarly?:boolean};
export type Receipt={id:string;name:string;n:number;days:number;served:number;paid:number;expense:number;day:number;early:boolean};
export function demand(w:World,k:Kind){
 // New observed destinations unlock a limited new audience. Waiting or duplicating a station creates no demand.
 const places=Object.keys(w.done).filter(key=>/^survey:[^:]+$/.test(key)).length;
 return terms[k].seats+(k==='tour'?Math.min(120,places*7):0);
}
const stockKey=(k:Kind)=>'service:reserved:'+k;
const envOK=(t:Town,k:Kind)=>{const p=terms[k],c=capacity(t);return p.kit.every(i=>c.at(i).length>0)&&p.roles.every(r=>hasDuty(t,r));};
export function quoteService(w:World,b:Base,key:string,n:number,daysLight?:number[]){
 if(!Object.hasOwn(terms,key)||!b.town||b.air||!Number.isSafeInteger(n)||n<=0)return;
 const k=key as Kind,o=terms[k],t=b.town,offer=k==='tour'?tourOffer(w,b):undefined,left=Math.min(offer?.seats??Infinity,Math.max(0,demand(w,k)-(w.done[stockKey(k)]??0))),lights=daysLight??[t.sun??6];
 const steady=roomReport(t,lights.length>7?lights.slice(0,7):lights).remaining;
 const actual=capacity(t),civicSeats=k==='rescue'?3+rescueSlots(actual.civic)+Number(actual.civic.oxygenBeds>=2):k==='lab'||k==='academy'?o.seats-1+Number(!!actual.civic.ready.international):Infinity;
 const rawRoom=o.days<=90&&steady<Math.min(left,o.seats)&&envOK(t,k)?Math.max(steady,shortStayRoom(t,Math.min(left,o.seats),o.days,lights)):steady;
 const room=Math.min(rawRoom,civicSeats);const charter=16+8*n,activityFee=(offer?.route.fee??0)*n,fare=charter+activityFee,cap=(offer?.ticket??o.price)*n,food=o.days*n,requirements=[...o.kit.map(i=>catalog[i][0]),...o.roles.map(i=>roles[i])].join('、');
 const error=t.service?'本站已有合約或回程':left<n?'國際市場剩餘名額不足':room<n?'持續供應、空床或已預留的名額不足':offer&&!offer.ready?'本行程缺少運轉中的'+catalog[offer.route.kit][0]+'與在職'+roles[offer.route.staff]:!envOK(t,k)?'待供電設施及在職人員：'+requirements:'';
 return {k,o,n,left,room,fare,charter,activityFee,offer,cap,food,requirements,error,net:cap-fare,importNet:cap-fare-Math.ceil(food/20)*24};
}
export function bookService(w:World,b:Base,c:Career,k:string,n:number,day:number,light?:number[]){
 const q=quoteService(w,b,k,n,light);if(!q||!Number.isSafeInteger(day))return '無效的合約';if(q.error)return q.error;if(c.spendable()<q.fare)return '扣除返航與生活預留後的現金不足';
 cash(c,'服務委外來回運費',-q.charter);if(q.offer){cash(c,'行程導覽及活動備料',-q.activityFee);w.done[q.offer.slot]=(w.done[q.offer.slot]??0)+n;}w.done[stockKey(q.k)]=(w.done[stockKey(q.k)]??0)+n;
 const serial=w.done['service:serial']=(w.done['service:serial']??0)+1;
 b.town!.service={kind:q.k,uid:'I'+serial,n,roles:[...new Set([...q.o.roles,...(q.offer?[q.offer.route.staff]:[])])],itinerary:q.offer?.id,activityFee:q.activityFee,phase:'way',due:day+3,start:day,days:0,streak:0,longest:0,fed:0,paid:0,held:q.fare,max:q.cap};return '';
}
export function prepareService(t:Town,day:number){
 const s=t.service;if(!s||s.phase!=='way'||day<s.due)return;
 const c=capacity(t);
 if(c.beds<population(t)+s.n||t.food+c.grown<population(t)+s.n)return;
 s.phase='stay';s.start=day;s.due=day+terms[s.kind].days-1;
}
export function stopService(t:Town,day:number){const s=t.service;if(!s||s.phase==='back')return false;
 s.phase='back';s.due=day+3;s.closedEarly=true;return true;}
export function settleService(t:Town,c:Career,day:number,w?:World){
 const s=t.service;if(!s||s.last!==undefined&&s.last>=day)return 0;s.last=day;
 if(s.phase==='back'){if(day>=s.due){
 if(w&&s.kind==='tour'&&!s.closedEarly&&s.fed===terms.tour.days&&!(('safeTour:'+s.uid) in w.done)){w.done['safeTour:'+s.uid]=s.n;w.done['tourists:safe']=(w.done['tourists:safe']??0)+s.n;}
 (t.serviceHistory??=[]).unshift({id:s.uid,name:terms[s.kind].name,n:s.n,days:s.days,served:s.fed,paid:s.paid,expense:s.held,day,early:!!s.closedEarly});t.serviceHistory!.length=Math.min(30,t.serviceHistory!.length);delete t.service;}return 0;}
 if(s.phase!=='stay')return 0;
 s.days++;const tour=s.itinerary?itineraries[s.itinerary]:undefined;const ok=!t.blackout&&envOK(t,s.kind)&&(!tour||!!capacity(t).at(tour.kit).length&&hasDuty(t,tour.staff));s.streak=ok?s.streak+1:0;s.longest=Math.max(s.longest,s.streak);if(ok)s.fed++;
 const total=terms[s.kind].days,arrival=Math.min(Math.floor(s.max*.1),Math.floor(s.held/2)),half=Math.ceil(total/2);
 let target=arrival;if(s.longest>=half)target+=Math.floor(s.max*.35);
 if(day>=s.due){if(s.fed===total)target=s.max;else target+=Math.floor((s.max-arrival-Math.floor(s.max*.35))*s.fed/total);s.phase='back';s.due=day+3;}
 const pay=Math.max(0,Math.min(s.max,target)-s.paid);s.paid+=pay;cash(c,'按日履約實收款',pay);if(pay>0)c.lastCompleted=day*DAY;return pay;
}

/** Only dated positive partial unloads count. Three depots sharing the same source in a
 * 30-day service period form a network. No return ticket, money, or heads are created. */
export function networkAwards(w:World,now:number){
 const src=new Map<string,Set<string>>(),outer=new Set<string>();
 for(const b of w.bases){for(const [id,line] of Object.entries(b.plant?.goodsReceipts??{})){
  if(!line.food||line.foodAt===undefined||line.foodAt>now||now-line.foodAt>30*DAY)continue;
  const peer=src.get(id)??new Set<string>();peer.add(b.id);src.set(id,peer);
  try{const [body]=JSON.parse(id);if(body!==b.body){outer.add(body);outer.add(b.body)}}catch{/* old unknown source cannot prove cross-world aid */}
 }}
 if([...src.values()].some(v=>v.size>=3))w.done['network:three']??=now;
 if(outer.size>=3)w.done['network:mutual']??=now;
 return {three:'network:three' in w.done,mutual:'network:mutual' in w.done};
}
