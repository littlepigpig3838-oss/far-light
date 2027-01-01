import { allMissions } from '../src/sim/missions.ts';
// 每艘範例的長寬比：node tools/shape.ts [船名…]
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel, stats } from '../src/sim/vessel.ts';
const N = process.argv.slice(2); for (const d of [...SAMPLES, ...allMissions()]) { if (N.length && !N.includes(d.name)) continue; const v = new Vessel(d), I = v.aero.insts.filter(i => !i.def.side); if (!I.length) continue; const len = Math.max(...I.map(i => i.y + i.def.h)) - Math.min(...I.map(i => i.y)), w = 2 * Math.max(...I.map(i => Math.max(i.r0, i.r1))); console.log(d.name, `長${len.toFixed(0)} 粗${w.toFixed(1)} 比${(len / w).toFixed(1)} dv${v.deltaV | 0} ${(v.mass / 1000).toFixed(0)}t`, (stats(v) as any[]).map(s => s ? `${s.dv | 0}/${(+s.twr).toFixed(1)}` : '-').join(' ')); }
