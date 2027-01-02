import { layout, type Design } from './design.ts';
import { DAY } from './bodies.ts';
import { costOf, MONTH, type Career } from './career.ts';
import type { World } from './world.ts';
import { worth } from './depot.ts';

interface RecordRun { replacement?:number; name:string; t:number; parts:number; cost:number; seconds:number; assist:boolean; mass:number }
export interface Journal {
 cards?:import('./flightbook.ts').FlightCard[];recentCards?:import('./flightbook.ts').FlightCard[];
 personal?:import('./personal.ts').PersonalPlan; endings?:import('./personal.ts').Ending[];
  challenge?:string;awards:Record<string,{name:string;t:number}>;first?:string; runs:RecordRun[]; goals?:[number,number,number]; badges:Record<string,number>;
  lastExport?:number; exports:number; partners:Record<string,number>;
}
export const journal=():Journal=>({runs:[],awards:{},badges:{},exports:0,partners:{}});
export function orbitRecord(c:Career,d:Design,t:number,cost:number,seconds:number,assist:boolean,mass:number) {
  if(!d.root || seconds<=0 || cost<0 || !Number.isFinite(seconds)) return [];
  const j=c.journal, parts=layout(d.root).insts.length;
  const run={replacement:costOf(d),name:d.name,t,parts,cost,seconds,assist,mass};
  const old=j.runs.filter(x=>x.assist===assist);
  const wins:string[]=[];
  for(const [k,label] of [['cost','最低實付'],['parts','最少零件'],['seconds','最快入軌']] as const) {
    if(!old.some(x=>x[k]<=run[k])) wins.push(label);
  }
  if(!old.some(x=>x.mass>=mass)) wins.push('最大入軌質量');
  const goals=j.goals??[320,18,480];
  if(!assist && cost<=goals[0] && parts<=goals[1] && seconds<=goals[2]){
    const key=goals.join('-');
    if(!(key in j.badges)){j.badges[key]=t; wins.push('通過自訂挑戰');}
  }
  // 每組保存各項最佳及最近五次，長期存檔不隨發射次數膨脹
  j.runs.unshift(run);
  const keep=new Set<RecordRun>();
  for(const group of [true,false]){
    const L=j.runs.filter(x=>x.assist===group);
    L.slice(0,5).forEach(x=>keep.add(x));
    for(const k of ['cost','parts','seconds','mass'] as const) if(L.length) keep.add(L.reduce((a,b)=>(k==='mass'?a[k]>=b[k]:a[k]<=b[k])?a:b));
  }
  j.runs=j.runs.filter(x=>keep.has(x)); return wins;
}
export function setGoal(c:Career,key:string){
  const m=/^([1-9]\d{0,4})-([1-9]\d{0,2})-([1-9]\d{0,4})$/.exec(key);
  if(!m) return false;
  c.journal.goals=[+m[1],+m[2],+m[3]];return true;
}
export function order(c:Career,w:World,t:number) {
  const month=Math.floor(t/MONTH), id=(month+w.seed)%3;
  const buyer=['北礁同盟','鐵潮共和','白沙諸島'][id], material=['電子','合金','金屬'][id];
  const amount=20+((Math.floor(w.seed/7)+month*7)%5)*10;
  const bin=[2,1,0][id], stock=c.works.bins[bin], reward=Math.floor(amount*.94);
  return {buyer,material,month,amount,bin,stock,reward,days:Math.ceil(((month+1)*MONTH-t)/DAY),
    filled:(c.journal.lastExport??-1)>=month};
}
export function shipOrder(c:Career,w:World,t:number,month:number){
  const q=order(c,w,t);
  if(q.filled||q.month!==month||q.stock<q.amount||c.mine.sat===undefined) return false;
  c.works.bins[q.bin]-=q.amount;c.funds+=q.reward;
  c.journal.exports++;c.journal.lastExport=month;
  c.journal.partners[q.buyer]=(c.journal.partners[q.buyer]??0)+1;
  return true;
}
export const milestones=(c:Career,w:World)=>[
 ['從圖紙到實物',c.works.built,1],['第一條量產線',c.works.built,10],
 ['重用材料',c.works.recycled,3],['三國供應商',Object.keys(c.journal.partners).length,3],
 ['自訂軌道挑戰',Object.keys(c.journal.badges).length,3],
 ['在地收成',Math.floor(w.bases.reduce((n,b)=>n+(b.harvest??0),0)),100],
 ['百日常駐',Math.floor(Math.max(0,...w.bases.map(b=>b.stay))),100],
 ['服役中的載具',c.depot.filter(u=>u.uses>0 && worth(u)>0).length,5]
] as const;