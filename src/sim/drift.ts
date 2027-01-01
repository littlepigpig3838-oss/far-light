import { Vector3 } from 'three'; import { on } from './people.ts'; import type { Vessel } from './vessel.ts';
const u = new Vector3(), e = new Vector3(), n = new Vector3(), w = new Vector3(), DIR = ['北', '東北', '東', '東南', '南', '西南', '西', '西北'];
/** 有機長在船上、正要降落時，報出往哪裡偏、照現在這樣落地還會再偏多遠 */
export function drift(s: Vessel): string {
  if (s.phase !== 'fly' || s.plane || !s.crew || s.alt > 9000 || !on(s, 'pilot')) return ''; u.copy(s.r).normalize(); const V = s.airVel(w), down = -V.dot(u), h = s.radar(); if (down < .3 || h > 2500) return '';
  e.set(s.r.z, 0, -s.r.x).normalize(); n.crossVectors(u, e); const x = V.dot(e), y = V.dot(n), v = Math.hypot(x, y); if (v < .4) return '沒有偏，穩穩往下';
  return `往${DIR[(Math.round(Math.atan2(x, y) / (Math.PI / 4)) + 8) % 8]}偏 ${v.toFixed(1)} m/s，落地前還會移 ${Math.round(v * h / down)} 公尺`;
}
