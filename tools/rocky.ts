// 落點放滿岩石再降落：node tools/rocky.ts 船 任務 星球 [種子] [每步秒數]
import { Matrix4, Vector3, BoxGeometry, Quaternion } from 'three'; import { addSolid, dropSolid } from '../src/sim/solid.ts'; import { bodyOf } from '../src/sim/order.ts'; import { order } from './orders.ts'; import type { Todo } from '../src/sim/order.ts'; import type { Vessel } from '../src/sim/vessel.ts';
const under = (s: Vessel) => s.r.clone().normalize().applyAxisAngle(new Vector3(0, 1, 0), -(s.body.phase + s.body.spin * s.t));
export function rocky(n: string, k: Todo, b: string, seed = 1, dt = .04) {
  const g = new BoxGeometry(1, 1, 1), src = { pos: g.attributes.position.array, index: g.index!.array }, B = bodyOf(b), a = order(n, k, b, dt, false, 60_000); if (!/完成/.test(a.why)) return { why: '原本就' + a.why, a, k: 0 };
  const d = under(a.s), E = new Vector3(0, 1, 0).cross(d).normalize(), M = d.clone().cross(E); let q = seed * 7919 + 13; const R = () => (q = q * 48271 % 2147483647) / 2147483647, put = (x: number, y: number, w: number, h: number) => { const p = d.clone().addScaledVector(E, x / B.radius).addScaledVector(M, y / B.radius).normalize(); addSolid(b, 'test', src, new Matrix4().compose(p.clone().multiplyScalar(B.radius + B.height(p) + h * .4), new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), p), new Vector3(w, h, w))); };
  put(R() * 20 - 10, R() * 20 - 10, 90, 160); for (let i = 0; i < 60; i++) { const w = 1 + R() ** 3 * 9; put((R() - .5) * 700, (R() - .5) * 700, w, w); }
  const r = order(n, k, b, dt, false, 60_000); dropSolid(b, 'test'); return { why: r.why, a, r, k: Math.acos(Math.min(1, under(r.s).dot(d))) * B.radius };
}
if (process.argv[1]?.endsWith('rocky.ts')) { const [, , n, k, b, s = '1', dt = '.04'] = process.argv, x = rocky(n, k as Todo, b, +s, +dt); console.log(n, k, b, '種子' + s, dt, '|', x.why, '| 移開', x.k | 0, 'm 剩', x.r ? x.r.s.deltaV | 0 : '', '原本剩', x.a.s.deltaV | 0, '觸地', x.r?.s.touchSpeed.toFixed(1)); }
