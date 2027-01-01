// 校正：在哪個相位減速會落在發射場附近
import { Vessel } from '../src/sim/vessel.ts'; import { advise, autopilot, siteAngle } from '../src/sim/guide.ts';
const s = new Vessel(); let burn = -1;
for (let n = 0; n < 1e6 && (s.phase === 'pad' || s.phase === 'fly'); n++) { const a = advise(s); const was = s.throttle; autopilot(s, a, .05); if (s.orbits >= 1 && was === 0 && s.throttle > 0 && burn < 0 && s.stage === 1) burn = siteAngle(s); s.advance(.05 * (s.canRail ? Math.max(1, a.warp) : 1)); }
console.log('減速時離發射場東向角', burn.toFixed(3), '落點還差', siteAngle(s).toFixed(3), 'rad', s.phase, s.orbits.toFixed(2));
{ const s = new Vessel(); let up = 0, dn = 0; for (let n = 0; n < 1e6 && (s.phase === 'pad' || s.phase === 'fly'); n++) { const a = advise(s); autopilot(s, a, .05); s.advance(.05 * (s.canRail ? Math.max(1, a.warp) : 1)); if (s.stage < 2) up = Math.max(up, s.flux); else dn = Math.max(dn, s.flux); } console.log('最大熱流 上升', up.toExponential(2), '重返', dn.toExponential(2)); }
