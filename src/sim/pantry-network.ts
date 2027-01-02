import {portBusy} from './port-ops.ts';
import type {Base} from './outpost.ts';
import {population,availableFuel} from './town.ts';
import {dispatchRelay,relayQuote} from './relay.ts';
export interface Pantry {sources:string[];days:number;oil:number;sent:number;why:string}
export function planPantry(dest:Base,all:Base[],ids:string[],days:number,oil:number){if(!dest.town||dest.air)return '限地面聚落';if(!Number.isInteger(days)||days<1||days>30||!Number.isSafeInteger(oil)||oil<0)return '補貨門檻為 1–30 日；燃料底線不可為負值';const sources=[...new Set(ids.filter(Boolean))];if(!sources.length||sources.some(id=>!all.some(b=>b.id===id&&b!==dest&&b.town&&!b.air)))return '請選不同於本站的地面供應站';dest.town.pantry={sources,days,oil,sent:dest.town.pantry?.sent??0,why:'已啟用；每班 20 份'};return '';}
/** 一次真實的預付接駁。目的地只在實際到港後增加庫存。 */
export function runPantry(dest:Base,all:Base[],now:number,purse:{funds:number}){
 const t=dest.town,p=t?.pantry;if(!p||!t)return false;
 if(population(t)<=0||t.food>population(t)*p.days){p.why='庫存高於補貨線';return false;}
 if(portBusy(dest,now)){p.why='已有班次／貨物在途';return false;}
 const reasons:string[]=[];
 for(const id of p.sources){const src=all.find(x=>x.id===id),s=src?.town;if(!src||!s){reasons.push('供應站已撤站');continue;}
 const q=relayQuote(src,dest,now);if(!q){reasons.push(src.name+' 無可行窗口');continue;}
 if(portBusy(src,now)||availableFuel(s)-q.fuel<p.oil){reasons.push(src.name+' 泊位或保留油量不足');continue;}
 const reason=dispatchRelay(src,dest,q,0,purse);if(reason){reasons.push(src.name+'：'+reason);continue;}p.sent++;p.why=(id===p.sources[0]?'主線':'備援')+'已從'+src.name+'派出，'+q.days+' 日後靠港';return true;}
 p.why=reasons.join('；');return false;
}
