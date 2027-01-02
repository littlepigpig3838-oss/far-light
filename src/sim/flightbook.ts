import {BODY,HOMEB,type Body} from './bodies.ts';import type {Design} from './design.ts';import type {Journal} from './journal.ts';import type {World} from './world.ts';
export interface FlightCard {id:string;ship:Design;body:string;origin:'pad'|'run';when:number;food:number;cargo:string[];reserve:number;steps:string[];kind:'orbit'|'land'}
/** Recent observed outcomes and manually kept cards have separate limits; never evict a player's saved card. */
export function recordCard(j:Journal,c:FlightCard){if(!BODY[c.body]||!c.ship.root||!c.id||c.reserve<0||!Number.isFinite(c.reserve))return false;
 const l=j.recentCards??=[];if(l.some(x=>x.id===c.id))return false;l.unshift(structuredClone(c));if(l.length>8)l.pop();return true;}
export function keepCard(j:Journal,id:string,reserve:number){const c=j.recentCards?.find(f=>f.id===id),l=j.cards??=[];if(!c||!Number.isSafeInteger(reserve)||reserve<0||reserve>1e9||l.some(f=>f.id===id)||l.length>=24)return false;l.unshift({...structuredClone(c),reserve});return true;}
export function differences(c:FlightCard,id:string,w:World){
 const a=BODY[c.body],b=BODY[id];if(!a||!b||a===b)return [];
 const escape=(x:Body)=>Math.sqrt(2*x.mu/x.radius),pos=(x:Body)=>w.bases.filter(v=>v.body===x.id).length;
 const diffs=[{n:'進出重力井（地表逃逸速度，只供比較）',v:Math.round(escape(a))+' → '+Math.round(escape(b))+' m/s',weight:Math.abs(Math.log(escape(a)/escape(b)))},
 {n:'地面環境',v:(a.gas?'無實心地面':a.atm?'有大氣':'無大氣')+' → '+(b.gas?'無實心地面':b.atm?'有大氣':'無大氣'),weight:a.gas!==b.gas?20:!!a.atm!==!!b.atm?4:0},
 {n:'當地補給選擇',v:pos(a)+' → '+pos(b)+' 處已設立據點',weight:Math.abs(pos(a)-pos(b))},
 {n:'飛行路徑',v:(a.parent===HOMEB?'暖汐衛星系':a.home?'暖汐近地':'跨星目的地')+' → '+(b.parent===HOMEB?'暖汐衛星系':b.home?'暖汐近地':'跨星目的地'),weight:a.parent!==b.parent?5:0},
 {n:'地面重力與著陸推力',v:a.g.toFixed(2)+' → '+b.g.toFixed(2)+' m/s²',weight:Math.abs(Math.log(a.g/b.g))}];
 return diffs.filter(x=>x.weight>0&&x.v.split(' → ')[0]!==x.v.split(' → ')[1]).sort((a,b)=>b.weight-a.weight).slice(0,3);
}
