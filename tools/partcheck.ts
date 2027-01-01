// 每個零件都裝到一艘船上，跑幾秒，檢查數值沒有壞掉
import { PARTS, PART } from '../src/sim/parts.ts'; import { make } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts';
let bad = 0; for (const p of PARTS) { try {
  const d = p.command ? make('t', [], [p.id, ...(p.bottom ? ['tank1'] : [])]) : p.side && !p.bottom ? make('t', [], ['probe', ['tank4', { p: p.id, y: 0, a: 0, n: 2 }]]) : p.bottom && !p.top ? make('t', [p.id], ['probe', 'tank1']) : make('t', [], ['probe', p.id]);
  const s = new Vessel(d); for (let i = 0; i < 60; i++) s.advance(.05); const n = [s.r.x, s.r.y, s.v.x, s.mass]; if (n.some(x => !Number.isFinite(x))) throw Error('數值壞掉 ' + n);
} catch (e) { bad++; console.log(p.id, (e as Error).message.slice(0, 140)); } } console.log(PARTS.length, '種零件，失敗', bad, PART.pod.name);
