// 載客來回：飛到外地、停好、加油，再照提示飛回來。node tools/roundtrip.ts 船名 機場 [反應秒] [log]
import { flight } from './pilot.ts'; import { fix } from '../src/sim/pilot.ts'; import { FIELD } from '../src/sim/trade.ts';
const [, , name = '白鷺', to = '', d = '.4', log] = process.argv, say = (k: string, r: ReturnType<typeof flight>) => { const q = fix(r.s); console.log(name, k, r.s.phase, r.s.cause, '時間', r.t | 0, '提示', r.n, '最大G', r.hard.toFixed(1), 'e', q.e | 0, 'n', q.n | 0, '油', r.s.fuel.map(f => f | 0).join()); };
const a = flight(+d, false, name, to); say('去 ' + FIELD[to]?.name, a);
if (a.s.phase === 'landed') { const s = a.s, h = FIELD[to], F = FIELD.home; s.refuel(); s.park(h, F.up.clone().sub(h.up).dot(h.east) >= 0 ? 1 : -1); s.brakes = false; s.maxAlt = 0; say('回', flight(+d, log === 'log', name, 'home', s, to)); }
