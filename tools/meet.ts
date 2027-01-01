// 會合對接：各種高度與相位，電腦從入軌飛到接上。node tools/meet.ts [我的高度km 目標高度km 相位度]
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { HOMEB } from '../src/sim/bodies.ts'; import { advise, autopilot } from '../src/sim/guide.ts'; import { magnet } from '../src/sim/dock.ts';
const find = (n: string) => SAMPLES.find(d => d.name === n)!, orb = (v: Vessel, h: number, a: number, inc = 0) => { v.phase = 'fly'; const R = HOMEB.radius + h; v.r.set(Math.cos(a) * R, 0, -Math.sin(a) * R); v.v.set(-Math.sin(a), inc, -Math.cos(a)).normalize().multiplyScalar(Math.sqrt(HOMEB.mu / R)); v.inOrbit = true; v.met = 1; };
const g = process.argv.slice(2).map(Number), list = g.length ? [g] : [[300, 300, 145], [300, 300, -145], [300, 300, 8], [300, 300, -8], [300, 300, 180], [300, 310, -90], [110, 110, 120], [90, 90, -60], [82, 300, 50], [300, 110, 200]]; let bad = 0;
for (const [h, H, ph] of list) {
  const A = new Vessel(find('來客')), B = new Vessel(find('驛站')); orb(A, h * 1e3, 0, .001); orb(B, H * 1e3, ph / 57.3); A.next(); A.next(); for (let i = 0; i < 3; i++) B.next(); A.drops.length = B.drops.length = A.forks.length = B.forks.length = 0; A.mate = B; const dv = A.deltaV; let ok = false, plans = 0, ms = 0, real = 0, last = '';
  for (let n = 0; n < 200_000 && !ok; n++) { const c = performance.now(), a = advise(A); if (a.plan && !A.node && A.cool <= 0) plans++; autopilot(A, a, .05); ms = Math.max(ms, performance.now() - c); last = a.text; const dt = .05 * (A.canRail ? Math.max(1, a.warp) : 1); real += .05; A.advance(dt); if (A.t > B.t) B.drift(A.t - B.t); if (A.phase !== 'fly') break; ok = !!magnet(A, B, dt); }
  if (!ok) bad++; console.log(ok ? '接上' : '失敗', `${h}→${H} km 相位 ${ph}°`, `Δv ${(dv - A.deltaV).toFixed(0)}/${dv.toFixed(0)}`, `算 ${plans} 次`, `遊戲 ${(A.t / 3600).toFixed(1)} 時`, `實際 ${(real / 60).toFixed(1)} 分`, `最慢一格 ${ms.toFixed(0)}ms`, ok ? '' : last);
}
if (bad) process.exit(1);
