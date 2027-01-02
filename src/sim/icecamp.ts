import {BODY} from './bodies.ts';
import {gap,type Survey,type Base} from './outpost.ts';import type {Town} from './town.ts';import type {World} from './world.ts';
export interface IceLease {base:string;body:string;sample:[number,number,number]}
declare module './world.ts' {interface World{iceClaims?:IceLease[]}}

/** The carried apparatus is an irrigation-only loop; it has no product fuel or export buffer. */
export function surveyedIce(w:World,b:Base):Survey|undefined{if(b.air||!BODY[b.body])return;
 return [...w.surveys,...(b.planned?[b.planned]:[])].filter(s=>s.b===b.body&&s.ice>0&&Number.isFinite(s.t)&&s.d?.length===3&&s.d.every(Number.isFinite)&&gap(BODY[b.body],s.d,b.dir)<=150)
 .sort((a,c)=>gap(BODY[b.body],a.d,b.dir)-gap(BODY[b.body],c.d,b.dir))[0];
}
export function deploySurfaceMelter(w:World,b:Base){
 if(b.air||!b.town)return '先建立同一地表工地';if(b.town.surfaceMelter)return '本站已有回收式融冰器';if(!(b.fieldTools?.melter&&b.fieldTools.melter>=1))return '先從船上卸下一套表層融冰器';
 const sample=surveyedIce(w,b);if(!sample)return '需要 150 公尺內的實地露冰測量紀錄；軌道推測不能取代現勘';
 if((w.iceClaims??[]).some(c=>c.body===b.body&&gap(BODY[b.body],c.sample,sample.d)<=300))return '此露冰點已被另一部融冰器使用，不能重疊開採';
 (w.iceClaims??=[]).push({base:b.id,body:b.body,sample:[...sample.d]});b.fieldTools.melter--;b.town.surfaceMelter={sample:[...sample.d],enabled:true};return '';
}
export function recoverMelter(w:World,b:Base){if(!b.town?.surfaceMelter)return false;delete b.town.surfaceMelter;
 w.iceClaims=(w.iceClaims??[]).filter(c=>c.base!==b.id||c.body!==b.body);const tools=b.fieldTools??={};tools.melter=(tools.melter??0)+1;return true;}
/** Pure forecast. Call once per town's daily balance, after life support and greenhouse electricity. */
export function surfaceWater(t:Town,spare:number){return t.surfaceMelter?.enabled&&spare>=1?100:0;}

