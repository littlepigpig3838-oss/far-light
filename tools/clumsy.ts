// 手忙腳亂的新手：升空途中油門收過頭，看引導能不能把船救回來
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { advise } from '../src/sim/guide.ts'; import { coach, one } from '../src/sim/coach.ts';
export const out: { name: string; cut: number; orbit: boolean }[] = [];
for (const [cut, name] of [[20, '遠方一號'], [30, '遠方一號'], [45, '雙燕']] as [number, string][]) {
  const s = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === name)))); s.throttle = .5; s.setSas('off'); let t = 0, press = 0, off = 0, a = advise(s), last = '', orbit = false; const said = new Set<string>();
  while ((s.phase === 'pad' || s.phase === 'fly') && t < 900) {
    if ((off += .05) >= .4) { off = 0; a = advise(s); const x = a.text.replace(/[0-9.]+/g, '#'); if (process.argv[2] && x !== last) { last = x; console.log(' ', t.toFixed(0), (s.alt / 1000).toFixed(1), 'v', s.v.length().toFixed(0), 'vs', s.v.dot(s.up()).toFixed(0), 'ap', ((s.orbit.ap - 6e5) / 1000).toFixed(0), 'dv', s.deltaV.toFixed(0), '油門', s.throttle.toFixed(2), '節', s.stage, a.text); } said.add(x); } press -= .05; const st = s.steer; st.pitch = st.yaw = st.roll = 0;
    if (t > cut && t < cut + 12) s.throttle = 0; else for (const q of one(coach(s, a))) { const c = q.code; if (c === 'Space') { if (press <= 0) { s.next(); press = 2; } } else if (c === 'KeyZ') s.throttle = 1; else if (c === 'KeyX') s.throttle = 0; else if (c === 'ControlLeft') s.throttle = Math.max(0, s.throttle - .025); else if (c === 'ShiftLeft') s.throttle = Math.min(1, s.throttle + .025); else if (c === 'KeyT') s.setSas('hold'); else if (q.k === 'SAS') s.setSas(c as 'hold'); else if (c === 'KeyD') st.yaw = 1; else if (c === 'KeyA') st.yaw = -1; else if (c === 'KeyW') st.pitch = 1; else if (c === 'KeyS') st.pitch = -1; }
    s.advance(.05); t += .05; if (s.inOrbit && s.orbit.pe > 670_000) { orbit = true; break; }
  } out.push({ name, cut, orbit }); console.log(name, `第 ${cut} 秒關油門 12 秒`, orbit ? '入軌' : '沒入軌', s.phase, s.cause, t.toFixed(0), 'dv', s.deltaV.toFixed(0), [...said].some(x => /往下掉/.test(x)) ? '有救援提示' : '');
}
