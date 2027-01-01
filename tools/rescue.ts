// 救援整趟：發射、會合、接人、返航。node tools/rescue.ts [反應秒] [log]
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { advise, autopilot, PLANS } from '../src/sim/guide.ts'; import { lostBoat, pickup } from '../src/sim/extras.ts'; import { nudge } from '../src/sim/rendez.ts'; import { coach, one } from '../src/sim/coach.ts';
export function rescue(k = 'resc', log = false, H = .05) {
  const s = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === (k === 'resc2' ? '漁火二號' : '漁火'))))), m = lostBoat(k, 0); let last = '', n = 0, saved = 0, t0 = Date.now(); s.throttle = .5; if (k === 'resc2') s.target = 'moon';
  while (s.phase !== 'dead' && !((s.phase === 'landed' || s.phase === 'splashed') && s.met > 60) && n++ < 900_000 && Date.now() - t0 < 50_000) {
    if (!saved && s.inOrbit && !s.mate && s.body === m.body && s.orbit.pe - s.body.radius > s.body.railAlt) s.mate = m; const a = advise(s); if (a.plan && !s.node) { s.node = (PLANS as any)[a.plan](s); if (log) console.log('  算航線', a.plan, !!s.node); }
    const near = s.mate && s.r.distanceTo(m.r) < 220 && s.v.distanceTo(m.v) < 9; if (near) { s.throttle = 0; s.sas = 'hold'; s.rcsOn = true; const T = [0, 0, 0]; for (const p of one(coach(s, a))) { const i = ['KeyL', 'KeyH', 'KeyK'].indexOf(p.code), j = ['KeyJ', 'KeyN', 'KeyI'].indexOf(p.code); if (i >= 0) T[i] = 1; if (j >= 0) T[j] = -1; } nudge(s, a, T[0], T[1], T[2]); } else autopilot(s, a, H);
    const q = pickup(s, s.mate); if (q?.ok) { saved = m.crew; s.guests += saved; s.feats.add('saved:' + k); s.mate = null; s.target = 'orbit'; s.orbits = Math.max(1, s.orbits); console.log('接到人', s.t | 0, '油', s.fuel.map(f => f | 0).join(), 'dv', s.deltaV | 0, 'mono', s.mono | 0); }
    const w = a.text.replace(/[\d.]+/g, '#'); if (w !== last) { last = w; if (log) console.log(s.mate ? 'V' + s.v.distanceTo(m.v).toFixed(0) + ' 夾角' + (s.r.clone().cross(s.v).angleTo(m.r.clone().cross(m.v)) * 57.3).toFixed(0) : '', s.t | 0, (s.alt / 1000).toFixed(0), s.mate ? 'd' + (s.r.distanceTo(m.r) | 0) : '', 'dv', s.deltaV | 0, a.text); }
    const dt = H * (s.canRail && !near ? Math.max(1, Math.min(100, a.warp)) : 1); s.advance(dt); m.drift(s.t - m.t); s.events.length = 0; s.drops.length = 0; s.forks.length = 0;
  } console.log(k, s.phase, s.cause, 't', s.t | 0, '落地', s.touchSpeed.toFixed(1), '接到', saved, '吊艙還在', s.L.insts.some(i => i.def.save && s.on(i))); return { s, saved };
}
if (process.argv[1]?.endsWith('rescue.ts')) rescue(process.argv[2] ?? 'resc', process.argv[3] === 'log', +(process.argv[4] ?? .05));
