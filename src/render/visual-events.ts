import type {World} from '../sim/world.ts';
import type {Career} from '../sim/career.ts';
import {milestones} from '../sim/journal.ts';
export const visualEventIds=['new_outpost','build_complete','discovery','soundings','contract_complete','milestone_complete','personal_complete'] as const;
export type VisualEvent=typeof visualEventIds[number];
type Evidence=Record<VisualEvent,Set<string>>;
export function evidence(w:World,c:Career):Evidence{
 return {
 new_outpost:new Set(w.bases.filter(b=>b.body!=='home'&&!b.air).map(b=>b.body+'/'+b.id)),
 build_complete:new Set(w.bases.flatMap(b=>b.town?.lots.filter(l=>!l.left&&l.build?.phase===5&&!l.build.pending&&l.build.marks.some(m=>m.stage===5)).map(l=>b.id+'/'+l.id+'/'+l.build!.marks.find(m=>m.stage===5)!.day)??[])),
 discovery:new Set([...Object.keys(w.done).filter(k=>/^survey:[^:]+$/.test(k)),...Object.keys(w.engagement?.records??{})]),
 soundings:new Set(w.bases.flatMap(b=>b.sounding?.results.map(x=>b.id+'/'+x)??[])),
 contract_complete:new Set([...(w.international?.orders.filter(o=>o.phase==='done'&&o.paid>0).map(o=>o.uid)??[]),...Object.keys(w.done).filter(k=>k.startsWith('safeTour:'))]),
 milestone_complete:new Set(milestones(c,w).filter(([,n,to])=>n>=to).map(([name])=>name)),
 personal_complete:new Set((c.journal.endings??[]).map(p=>p.id+'/'+p.end))
 };
}
export class VisualEvents {
 private seen:Evidence;
 constructor(w:World,c:Career){this.seen=evidence(w,c);}
 poll(w:World,c:Career){const now=evidence(w,c),events:VisualEvent[]=[];for(const id of visualEventIds){for(const v of now[id])if(!this.seen[id].has(v)){if(!events.includes(id))events.push(id);this.seen[id].add(v);}}return events;}
}
