// 模擬新手：每 0.4 秒看一次提示，只會按方向鍵、空白鍵、Z／X 和 SAS 按鈕，方向差 4 度以內就放手
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { advise, type Advice } from '../src/sim/guide.ts'; import { coach, one } from '../src/sim/coach.ts'; import { HOME } from '../src/sim/universe.ts';
export function novice(name: string, o = { react: .4, delay: 1 }, log = false) {
  const s = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === name)))); s.throttle = .5; s.setSas('off'); let t = 0, look = 0, a: Advice = advise(s), said = '', since = 0, press = 0;
  while ((s.phase === 'pad' || s.phase === 'fly') && t < 9000) {
    if ((look += .05) >= o.react) { look = 0; a = advise(s); const k = a.text.replace(/[0-9.]+/g, '#'); if (k !== said) { said = k; since = 0; if (log) console.log(t.toFixed(0), (s.alt / 1000).toFixed(1), s.v.length().toFixed(0), ((s.orbit.ap - HOME.radius) / 1000).toFixed(0), ((s.orbit.pe - HOME.radius) / 1000).toFixed(0), a.text); } }
    since += .05; press -= .05; const st = s.steer; st.pitch = st.yaw = st.roll = 0;
    if (since > o.delay) {
      for (const q of one(coach(s, a))) { if (q.code === 'Space') { if (press <= 0) { s.next(); press = 2; } } else if (q.code === 'KeyZ') s.throttle = 1; else if (q.code === 'KeyX') s.throttle = 0; else if (q.code === 'ControlLeft') s.throttle = Math.max(0, s.throttle - .025); else if (q.code === 'ShiftLeft') s.throttle = Math.min(1, s.throttle + .025); else if (q.code === 'KeyT') s.setSas('hold'); else if (q.k === 'SAS') s.setSas(q.code as 'hold'); else if (q.code === 'KeyD') st.yaw = 1; else if (q.code === 'KeyA') st.yaw = -1; else if (q.code === 'KeyW') st.pitch = 1; else if (q.code === 'KeyS') st.pitch = -1; }
    }
    const k = s.canRail && !s.steering ? Math.max(1, Math.min(50, a.warp)) : 1; s.advance(.05 * k); t += .05 * k; if (process.env.HOT && s.alt < 70000 && s.v.dot(s.r) > 0 && (since * 20 | 0) % 60 === 0 && s.hull > 600) console.log('  熱', t.toFixed(0), (s.alt / 1000).toFixed(1), s.hull.toFixed(0), '油門', s.throttle.toFixed(2)); if (process.env.EV) { for (const e of s.events) if (!/^(tick)$/.test(String(e))) console.log('   事件', t.toFixed(0), (s.alt / 1000).toFixed(1), JSON.stringify(e).slice(0, 90), '外殼', s.hull.toFixed(0), 'q', s.qdyn.toFixed(0)); s.events.length = 0; }
  } return s;
}
if (process.argv[1]?.endsWith('human.ts')) for (const n of (process.argv[2] ?? '遠方一號,雙燕,小信使').split(',')) { const s = novice(n, undefined, process.argv[3] === 'log'); console.log(n, s.phase, s.cause, '最高', (s.maxAlt / 1000).toFixed(0), '最快', s.maxSpeed.toFixed(0), 'dv', s.deltaV.toFixed(0), s.touchSpeed.toFixed(1)); }
