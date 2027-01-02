import {retainPortCargo} from './port-ops.ts';
import type {World} from './world.ts';import {members,unlink,type Base} from './outpost.ts';import {orphan} from './route.ts';import type {Vessel} from './vessel.ts';
export type Heritage={site:Base;state:'cold'|'retired';at:number;ships:string[];reason:string};
export function stopReasons(w:World,b:Base,ships:Vessel[],now:number){
 const t=b.town,p=b.plant,m=members(b,ships),why:string[]=[];const heads=(t?.cats?.length??0)+(t?.visitor?1:0)+m.reduce((sum,v)=>sum+v.crew,0);
 if(heads)why.push('先撤離 '+heads+' 位居民、旅客與船員');if(t?.service||t?.flight||t?.incoming||t?.waiting||t?.outbound||t?.transfers?.length)why.push('先完成在途旅客、合約及回程');
 if(t?.traffic?.run)why.push('先結清站內貨車的實體貨物');if(b.pickup)why.push('本站有尚未收妥的工程車貨物或接貨指令，先完成接貨或撤回未出發指令');if(p?.cargo&&!w.portRuns?.some(r=>r.id===p.cargo?.booking&&r.state==='shipping'))why.push('先改送、取消或收妥本站貨物');if(p?.rack&&p.rack.until>now)why.push('先清空中轉泊位');
 if(w.bases.some(x=>x!==b&&x.plant?.cargo?.origin===b.id&&x.plant.cargo.depart>now))why.push('尚有未出發的訂單，請先撤單或等發車');
 if(w.portRuns?.some(r=>r.carrier&&r.from.id===b.id&&r.from.body===b.body&&r.state!=='done'))why.push('本站仍是自有貨船的返航泊位，先等承運結束');
 if(w.runs.some(r=>r.to===b.id&&r.state!=='back'&&r.state!=='done'))why.push('仍有補給航班，請先改送或安排返航');return why;
}
export function preserve(w:World,b:Base,ships:Vessel[],now:number,state:'cold'|'retired'){
 if(!w.bases.includes(b))return '站點不在運作名冊';const why=stopReasons(w,b,ships,now);if(why.length)return why.join('；');
 retainPortCargo(w,b);const m=members(b,ships);for(const v of m)unlink(b,v);orphan(w.routes,w.runs,b);const deps=w.bases.filter(x=>x.plant?.auto?.to===b.id);
 for(const x of deps){const a=x.plant?.auto;if(!a)continue;const alt=w.bases.find(o=>o!==b&&o.id===a.backup?.id&&o.body===a.backup.body);if(alt){a.to=alt.id;a.body=alt.body;delete a.backup;a.why='已依授權改送備站';}else if(x.plant)delete x.plant.auto;}if(b.plant)delete b.plant.auto;
 const h=w.heritage??=[];h.push({site:b,state,at:now,ships:m.map(v=>v.design.name),reason:'已停止 '+deps.length+' 條自動供應設定，原料、建物、旗幟與研究不重置'});w.baseNo=Math.max(w.baseNo??0,Number(b.id.replace(/^b/,''))||0);w.bases.splice(w.bases.indexOf(b),1);return '';
}
export function reopen(w:World,id:string,now:number){const h=w.heritage?.find(h=>h.site.id===id);if(!h||w.bases.some(b=>b.id===id))return false;
 const b=h.site;b.t=now;b.log.push([now,'原址重新開放，封存期間沒有產出、債務或新獎勵']);w.bases.push(b);w.heritage!.splice(w.heritage!.indexOf(h),1);(w.siteHistory??=[]).push({id,name:b.name,body:b.body,at:h.at,back:now});return true;}
