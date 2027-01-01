// 開傘過程：半開、全開時的 G 力與速度
import { Vessel } from '../src/sim/vessel.ts'; import { HOME } from '../src/sim/universe.ts'; import { Vector3 } from 'three';
const s = new Vessel(); s.next(); s.next(); s.next(); s.phase = 'fly'; s.throttle = 0; s.r.setLength(HOME.radius + 4200); s.v.set(-HOME.spin * -s.r.z, 0, -HOME.spin * s.r.x).addScaledVector(s.up(), -180); s.sas = 'off'; s.next(); let g = 0;
for (let i = 0; i < 60 * 400 && s.phase === 'fly'; i++) { s.advance(1 / 60); g = Math.max(g, s.g); if (i % 30 === 0 && (s.chuteT < 8 || i % 600 === 0 || s.events.length)) { console.log(s.met.toFixed(1), s.chute, 'fill', s.chuteFill.toFixed(2), 'h', s.radar().toFixed(0), 'v', s.airVel().length().toFixed(1), 'g', g.toFixed(1), 'tilt', (Math.acos(s.nose().dot(s.up())) * 57.3).toFixed(0), 'can', (Math.acos(s.canD.dot(s.up())) * 57.3).toFixed(0), String(s.events)); s.events.length = 0; g = 0; } }
console.log(s.phase, s.cause, s.touchSpeed.toFixed(1), new Vector3().length());
