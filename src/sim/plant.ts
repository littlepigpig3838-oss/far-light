import { options,topOf } from './depart.ts';
import { Vector3 } from 'three';
import { BODY, DAY, eastOf } from './bodies.ts';
import type { Design } from './design.ts';
import { Vessel } from './vessel.ts';
import { flat, fuelIn, pour, type Base } from './outpost.ts';
import type { Career } from './career.ts';
export type Stock=[number,number,number];
export interface Plant {
 auto?:{to:string;body:string;min:number;keep:number;every:number;next:number;why:string};fac?:number[]; mode:number; kg:Stock; made:number;
 job?:{d:Design; left:number; total:number};
 cargo?:{from:string; kg:Stock; due:number; depart:number};
}
export const newPlant=():Plant=>({mode:0,kg:[0,0,0],made:0});
export const bins=['金屬','合金','電子'];
export const cap=60000;
export const upgrades=[
 {name:'真空精煉爐',kg:[1200,240,120],desc:'金屬、合金和電子產量提高 35%。'},
 {name:'氣體分離塔',kg:[800,500,200],desc:'有大氣的地面可收集原料製造燃料，使用採冰模式。'},
 {name:'同位素供電站',kg:[1800,1200,600],desc:'從稀有礦提取同位素。需接有同位素電池的載具，持續發電 +1。'},
 {name:'生態循環艙',kg:[450,150,500],desc:'溫室回收有機物，每份補給耗冰降至 70 kg。'},
 {name:'自動船塢',kg:[3000,1800,700],desc:'自動吊運重型部件，組裝速度加快 50%。'},
 {name:'貨運加速軌',kg:[3500,2000,1200],desc:'低重力地面用電磁軌道運貨，運往軌道的燃料少 40%。'}
];
export const installed=(b:Base,i:number)=>!!b.plant?.fac?.includes(i);
export function canExpand(b:Base,M:Vessel[],i:number){
 const p=b.plant, u=upgrades[i],B=BODY[b.body];
 if(!u||!M.length||!p)return '先接入載具並取得材料';
 if(installed(b,i))return '已建成';
 if(b.air&&[0,1,3,5].includes(i))return '只適用地面';
 if(i===1&&!B.atm)return '當地沒有大氣';
 if(i===2&&!M.some(v=>v.aero.insts.some(x=>x.def.gen)))return '需要同位素電池作為技術樣本';
 if(i===3&&!M.some(v=>v.aero.insts.some(x=>x.def.green)))return '先接入溫室';
 if(i===5&&B.g>3)return '重力太高';
 return p.kg.some((n,k)=>n<u.kg[k])?'材料不足':'';
}
export function expand(b:Base,M:Vessel[],i:number){
 if(canExpand(b,M,i))return false;
 const p=b.plant!;upgrades[i].kg.forEach((n,k)=>p.kg[k]-=n);(p.fac??=[]).push(i);return true;
}
export const total=(kg:Stock)=>kg[0]+kg[1]+kg[2];
/** 球面上的寬礦帶，同一存檔在重讀、縮放後都有相同的成分。 */
export function strata(body:string,d:number[],seed:number):Stock{
 const B=BODY[body], k=[...body].reduce((a,x)=>a*1.03+x.charCodeAt(0),seed%997);
 const band=(i:number)=>.4+.6*(.5+.5*Math.sin(d[0]*13+d[1]*(17+i)+d[2]*33+k*(1+i)));
 return [band(0)*(B.id==='rust'?1.6:1),band(1)*(B.g<2?1.5:1),band(2)*(B.atm?1.4:1)];
}
export function production(b:Base,seed:number,rig:number){
 const p=b.plant;
 if(!p||p.job||!p.mode||b.air||!rig||total(p.kg)+(p.cargo?total(p.cargo.kg):0)>=cap) return 0;
 const i=p.mode-1;
 return rig*(installed(b,0)?1.35:1)*strata(b.body,b.dir,seed)[i]*[.14,.055,.035][i];
}
export function processPlant(b:Base,h:number,rate:number){
 const p=b.plant;if(!p)return;
 if(p.job){p.job.left=Math.max(0,p.job.left-h*(installed(b,4)?1.5:1));return;}
 if(rate>0 && p.mode)p.kg[p.mode-1]+=Math.min(rate*h,Math.max(0,cap-total(p.kg)-(p.cargo?total(p.cargo.kg):0)));
}
export function manifest(d:Design){
 const v=new Vessel(d);v.board([]);v.food=0;v.rebuild();
 const fuel=fuelIn(v), dry=Math.ceil(v.mass-fuel);
 const kg:Stock=[Math.ceil(dry*.75),Math.ceil(dry*.35),Math.ceil(dry*.15)];
 return {kg,fuel,seconds:Math.ceil(2+dry/600)*DAY,v};
}
export function fabricate(b:Base,M:Vessel[],c:Career|null,d:Design){
 const p=b.plant??=newPlant();
 if(p.job||!M.length||!d.root)return '沒有可用的生產線';
 if(c && c.locked(d).length)return '設計含有未解鎖零件';
 const {kg,fuel,seconds,v}=manifest(d);
 if(!v.aero.insts.some(i=>i.def.command&&!i.def.crew)&&!M.some(u=>u.aboard?.length&&v.seats))return '需裝無人核心或有當地可上船的組員';
 if(v.plane)return '外站尚無飛機跑道';
 if(kg.some((n,i)=>p.kg[i]<n))return '材料不足，請切換生產項目或調入貨物';
 if(M.reduce((a,u)=>a+fuelIn(u),0)<fuel)return '燃料不足';
 if(!M.some(u=>u.aero.insts.some(i=>i.def.lab)))return '接上實驗艙才能精密組裝';
 let left=fuel;for(const u of M)if(left>0)left-=pour(u,-Math.min(left,fuelIn(u)));
 kg.forEach((n,i)=>p.kg[i]-=n);p.job={d:structuredClone(d),left:seconds,total:seconds};return '';
}
/** 一班運送同天體的材料。先拆帳，再裝船。飛行中目的地不得拆除。 */
export function cargoQuote(a:Base,b:Base,t:number){
 const p=a.plant, dest=b.plant??newPlant(), B=BODY[a.body], T=BODY[b.body];
 if(a===b||!p||dest.cargo)return null;
 const room=Math.min(a.air?3000:1000,cap-total(dest.kg)), mass=total(p.kg);
 if(room<=0||!mass)return null;
 const q=Math.min(1,room/mass), kg=p.kg.map(n=>n*q) as Stock;
 let due=t+(b.air?3:1)*DAY, depart=t;
 let factor=b.air?Math.max(.5,B.g/2):.15;
 if(B!==T){
  if(!a.air||!b.air)return null;
  const P=topOf(B), Q=topOf(T);
  if(P===Q){due=t+8*DAY;factor=1.6;}
  else {
   const flight=options(Q,t,P).sort((x,y)=>x.dv+x.cap-y.dv-y.cap)[0];
   if(!flight)return null;
   due=flight.t1;depart=flight.t0;
   factor=Math.expm1((flight.dv+flight.cap+600)/4400);
  }
 }else if(a.air)factor=.35;
 if(!a.air&&b.air&&installed(a,5))factor*=.6;
 const fuel=Math.ceil(total(kg)*factor+50);
 if(!Number.isFinite(fuel)||due<=t)return null;
 return {kg,fuel,due,depart};
}
export function transfer(a:Base,b:Base,M:Vessel[],t:number,quote=cargoQuote(a,b,t)){
 if(!quote)return '需要有庫存的起站、空倉位及可用的航線';
 const {kg,fuel,due,depart}=quote,p=a.plant!,dest=b.plant??=newPlant();
 if(M.reduce((a,u)=>a+fuelIn(u),0)<fuel)return '運輸需要 '+fuel+' kg 燃料';
 let left=fuel;for(const u of M)if(left>0)left-=pour(u,-Math.min(left,fuelIn(u)));
 kg.forEach((n,i)=>p.kg[i]=Math.max(0,p.kg[i]-n));dest.cargo={from:a.name,kg,due,depart};return '';
}
/** 每日由世界結算，跨行星報價失敗後等一個月再找窗口。 */
export function dispatch(b:Base,bases:Base[],M:Vessel[],t:number){
 const p=b.plant, a=p?.auto;if(!p||!a||t<a.next)return;
 const dest=bases.find(d=>d.id===a.to && d.body===a.body);
 if(!dest){a.why='目的地已撤站';return;}
 if(dest.plant?.cargo){a.why='對方有貨在途';return;}
 if(total(p.kg)<a.min){a.why='尚未達起運量';return;}
 const stock=M.reduce((n,v)=>n+fuelIn(v),0);
 if(stock<a.keep+50){a.why='保留返航燃料';return;}
 const q=cargoQuote(b,dest,t);
 if(!q||stock-q.fuel<a.keep){
   a.why=q?'保留返航燃料':'對方滿倉或沒有窗口';
   a.next=t+(b.body===dest.body?1:30)*DAY;return;
 }
 const why=transfer(b,dest,M,t,q);
 a.why=why||'貨物已裝船';a.next=t+a.every*DAY;
}
export function divert(src:Base,to:Base,t:number){
 const cargo=src.plant?.cargo;
 if(src===to||!src.plant||!cargo||cargo.due<=t||src.body!==to.body||src.air!==to.air||to.plant?.cargo)return false;
 const p=to.plant??=newPlant();if(total(p.kg)+total(cargo.kg)>cap)return false;
 p.cargo={...cargo,due:cargo.due+DAY};delete src.plant.cargo;return true;
}
export function receive(b:Base,t:number){
 const p=b.plant;if(!p?.cargo||p.cargo.due>t)return;
 p.cargo.kg.forEach((n,i)=>p.kg[i]+=n);delete p.cargo;
}
export function rollOut(b:Base,M:Vessel[],all:Vessel[],t:number) {
 const p=b.plant;if(!p?.job||p.job.left>0||!M.length)return;
 const {v}=manifest(p.job.d), B=v.body=BODY[b.body];v.t=t;v.throttle=0;v.feats.add('localBuild');
 const pilot=!v.aero.insts.some(i=>i.def.command&&!i.def.crew)?M.find(u=>u.aboard?.length):undefined;
 if(!pilot&&!v.aero.insts.some(i=>i.def.command&&!i.def.crew))return;
 if(pilot)v.board([pilot.aboard![0]]);
 if(b.air){
   const station=M[0];if(!station.inOrbit)return;
   const axis=station.r.clone().cross(station.v).normalize();
   v.phase='fly';v.r.copy(station.r);v.v.copy(station.v);
   const angle=(250+v.agg.size)/station.r.length();
   v.r.applyAxisAngle(axis,angle);v.v.applyAxisAngle(axis,angle);
   if(all.some(x=>x.body===B&&x.r.distanceTo(v.r)<v.agg.size+25))return;
   v.orbited=true;
 }else{
   const hub=new Vector3(...b.dir), east=eastOf(hub), north=hub.clone().cross(east);
   let placed=false;
   for(let i=0;i<32;i++){
    const angle=i*Math.PI/16, r=(140+v.agg.size)/B.radius;
    const u=hub.clone().addScaledVector(east,r*Math.cos(angle)).addScaledVector(north,r*Math.sin(angle)).normalize();
    if((B.sea&&B.height(u)<=0)||B.height(u)<(B.lava??-Infinity)||flat(B,u)>.15)continue;
    if(all.some(x=>x.body===B && x.toFixed(x.r).normalize().distanceTo(u)*B.radius<45+v.agg.size+x.agg.size))continue;
    v.feats.add('localGround');v.restDir.copy(u);v.restQ.setFromUnitVectors(new Vector3(0,1,0),u);
    v.phase='landed';v.restR=B.radius+B.height(u)+v.com.y-v.agg.minY+.08;
    v.advance(.000001);placed=true;break;
   }
   if(!placed)return;
 }
 if(pilot)pilot.board(pilot.aboard!.slice(1));v.setSas('hold');p.made++;delete p.job;return v;
}