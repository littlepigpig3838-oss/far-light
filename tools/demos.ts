// 電腦代飛檢查：node tools/demos.ts 船名 目標 [dt]。逐步照遊戲裡的代飛走，印出每次說明變化與結局
import { SAMPLES, STARTER } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { advise, autopilot } from '../src/sim/guide.ts';
const [, , name, target = 'orbit', DT = '.04', log = ''] = process.argv, dt = +DT, d = [...STARTER, ...SAMPLES].find(x => x.name === name)!;
const s = new Vessel(d); if (target !== 'orbit') s.target = target as never; let t = 0, last = '', flips = 0, orb = false, still = 0, forks = 0; const T0 = performance.now(), L: string[] = [], ev: Record<string, number> = {}, parts0 = s.aero.insts.length;
const key = (x: string) => x.replace(/[-\d.,]+/g, '#').slice(0, 34); const seen: Record<string, number> = {}; let why = '';
while (true) {
  if (s.phase === 'dead') { why = '墜毀：' + s.cause; break; } if (performance.now() - T0 > 50_000) { why = '逾時'; break; } if (t > 3e8) { why = '太久'; break; }
  if ((s.phase === 'landed' || s.phase === 'splashed') && s.body.home) { why = '回到母星 ' + s.phase + ' ' + s.touchSpeed.toFixed(1); break; }
  const a = advise(s), k0 = key(a.text); if (k0 !== last) { seen[k0] = (seen[k0] ?? 0) + 1; flips++; last = k0; if (log) L.push(`${(t / 60).toFixed(1)}分 ${s.body.name} h${(s.alt / 1e3).toFixed(0)} dv${s.deltaV.toFixed(0)} ${a.text.slice(0, 60)}`); }
  autopilot(s, a, dt); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(dt * k); t += dt * k; for (const e of s.events.splice(0)) ev[e] = (ev[e] ?? 0) + 1; forks += s.forks.splice(0).length; if (s.inOrbit && !orb) orb = true;
  if (s.phase === 'pad' || s.phase === 'landed') { still += dt * k; if (s.phase === 'pad' && still > 60) { why = '停在發射台：' + a.text; break; } if (s.phase === 'landed' && still > 900) { why = '停在' + s.body.name + '：' + a.text; break; } } else still = 0;
  if (a.done || s.feats.has('dropped') && forks && t > 1e4 && !s.rope) { why = '完成：' + a.text; break; }
  if (orb && target === 'orbit' && !s.crew && s.orbits > 3) { why = '留在軌道：' + a.text; break; } if (s.feats.has('escape') && s.body.id === 'sun' && target === 'beyond' && t > 2e8) { why = '離開太陽系'; break; }
}
const many = Object.entries(seen).filter(x => x[1] > 6).map(x => x.join('×')).join('; ');
console.log(`${name}→${target} dt${dt} | ${why} | 軌道${orb ? '有' : '無'} 放出${forks} 剩Δv${s.deltaV.toFixed(0)} ${(t / 86400).toFixed(1)}天 說明${flips}次 ${[...s.feats].filter(f => /land|near|dock|flag|sample|escape|round/.test(f)).join(',')} ${JSON.stringify(Object.fromEntries(Object.entries(ev).filter(x => /lost|break|burn|chute|panels|over|heat/.test(x[0]))))} ${many ? '⚠反覆 ' + many : ''}`); if (log) console.log(L.join('\n'));
