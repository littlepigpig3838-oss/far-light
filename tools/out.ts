// 新手照步驟框把探測器送出太陽系：node tools/out.ts [船]
import { tour } from './faraway.ts';
if (process.argv[1]?.endsWith('out.ts')) { const r = tour(process.argv[2] ?? '漂流瓶', 'beyond', { ms: 40_000, log: !!process.env.LOG }), s = r.s; console.log(s.design.name, s.phase, s.body.id, 'R', (s.r.length() / 1e11).toFixed(2), 'e11 v', s.v.length().toFixed(0), 'dv', s.deltaV.toFixed(0), [...s.feats].join(), s.cause); }
