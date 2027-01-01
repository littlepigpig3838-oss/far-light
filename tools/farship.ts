// 試「遠行」的不同配置：不補燃料、只照步驟框，能不能從赭原來回
import { SAMPLES, make } from '../src/sim/design.ts'; import { stats } from '../src/sim/vessel.ts'; import { tour } from './faraway.ts';
const Q = Math.PI / 4, [, , a, b, c, eng, goal = 'rust', side = '0'] = process.argv, n = (k: string, x: string) => Array(+x).fill(k), L = (x: string) => n('tankL', x);
const lander: any = ['tank4', { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'rcs', y: -.6, a: Q, n: 4 }, { p: process.env.LEG ?? 'leg', y: -.1, a: Q, n: +(process.env.N ?? 4) }];
const mid = eng === 'big' ? ['tankA', ...L(b), 'heron'] : [...n('tank4', b), eng === 'nuke' ? 'steady' : 'night'];
const d = make('遠行', ['chute'], ['pod', 'shield', 'dec', 'wheel', ...n('tank4', a), lander, 'night', 'dec', ...(mid as any), 'dec', ...(eng === 'big' ? [] : ['tankA']), ...L(c), ['tankL2', { p: 'finL', a: Q, n: 4 }], 'mammoth'] as any);
const i = SAMPLES.findIndex(x => x.name === '遠行'); SAMPLES[i] = d; const st = stats; void side;
const r = tour('遠行', goal, { ms: 30_000, log: !!process.env.LOG, delay: +(process.env.D ?? .8) }); console.log(process.env.LEG, process.env.N, 'D' + process.env.D, a, b, c, eng, goal, '|', r.left.join('/'), r.s.phase, r.s.body.id, r.s.cause.slice(0, 30), r.ms + 'ms'); void st;
