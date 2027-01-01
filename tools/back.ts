// 推進節回收的最後幾秒：node tools/back.ts
import { SAMPLES } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { advise, autopilot, goBack, sendDeck } from '../src/sim/guide.ts';
const s = new Vessel(SAMPLES[7]); while (!s.forks.length && s.phase !== 'dead') { autopilot(s, advise(s), .05); s.advance(.05); } const b = s.forks[0]; sendDeck(b); let k = 0;
while (b.phase === 'fly' && k++ < 60000) { const a = goBack(b); autopilot(b, a, 1 / 60); b.advance(1 / 60); if (b.radar() < 40 && k % 12 === 0) console.log(b.radar().toFixed(2), b.airVel().dot(b.up()).toFixed(2), 'thr', b.throttle.toFixed(2), 'am', (b.maxThrust() / b.mass).toFixed(0), b.nose().dot(b.up()).toFixed(3)); }
console.log(b.phase, b.touchSpeed, b.radar());
