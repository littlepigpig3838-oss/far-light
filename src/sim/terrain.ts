import { Vector3 } from 'three';
import { HOME } from './universe.ts';
import { fbm, noise, smooth } from './noise.ts';

const R = HOME.radius;
// 發射場：赤道旁、東邊是海。東 = Y × 上
export let SITE_LON = 0;
export const SITE = { up: new Vector3(), east: new Vector3(), north: new Vector3(0, 1, 0), ground: 14 };
/** 回收坪：第一節飛回發射場時的落點（東向、北向，公尺） */
export const ZONES: [number, number][] = [[210, 450], [100, 660]];
/** 跑道：東西向，e0～e1 是東向座標，n 是離發射台多遠（往北） */
/** 托臂塔：在半空中抱住沒有腳架的推進節。perch 是抱住時火箭底部離地的高度 */
export const ARMS = { e: 40, n: 300 }, arms = { on: true, perch: 12 };
export const RUN = { e0: -2100, e1: -100, n: 520, w: 24 };
export function dirAt(lat: number, lon: number, out = new Vector3()) {
  const c = Math.cos(lat); return out.set(c * Math.cos(lon), Math.sin(lat), -c * Math.sin(lon));
}
const continent = (x: number, y: number, z: number, oct = 6) => fbm(x + 3.1, y + 1.7, z - 2.2, 1.55, oct) * 1.9 + 0.03;
{ // 找一段天然的東向海岸當發射場
  const d = new Vector3(); let best = -1e9;
  for (let i = 0; i < 720; i++) {
    const lon = i * Math.PI / 360, at = (o: number) => { dirAt(0, lon + o, d); return continent(d.x, d.y, d.z); };
    const land = Math.min(at(-0.02), at(-0.05), at(-0.1)), sea = Math.max(at(0.02), at(0.05), at(0.12));
    const s = Math.min(land, 0.12) - Math.max(sea, -0.15) - Math.abs(at(0)) * 2;
    if (s > best) { best = s; SITE_LON = lon; }
  }
  dirAt(0, SITE_LON, SITE.up); SITE.east.crossVectors(SITE.north, SITE.up).normalize();
}
function natural(x: number, y: number, z: number, fine: number) {
  const c = continent(x, y, z, 7);
  let h = c < 0 ? -Math.pow(-c, 0.8) * 5000 : c * 1100 + smooth(0, 0.03, c) * 12;
  if (c < -0.06) return h;
  const land = smooth(-0.02, 0.1, c);
  const mt = smooth(0.1, 0.42, c) * smooth(-0.12, 0.3, noise(x * 4.3 + 9, y * 4.3, z * 4.3)) ;
  if (mt > 0.001) {
    let f = 11, a = 1, s = 0, w = 1; const n = Math.min(10, 5 + fine);
    for (let i = 0; i < n; i++) { let r = 1 - Math.abs(noise(x * f + i * 7, y * f, z * f - i * 3)) * 1.7; r = Math.max(0, r); r *= r * w; w = Math.min(1, r * 1.6); s += r * a; a *= 0.47; f *= 2.07; }
    h += s * 3000 * mt;
  }
  h += fbm(x, y, z, 42, Math.min(9, 3 + fine)) * 420 * land * (0.35 + smooth(0.05, 0.4, c));
  return h;
}
/** 機場：東西向跑道。穗灣就是發射場旁邊那條，其他的蓋在找好的平地上 */
export interface Field { id: string; name: string; up: Vector3; east: Vector3; north: Vector3; ground: number; e0: number; e1: number; n: number }
export const FIELDS: Field[] = [{ id: 'home', name: '穗灣', up: SITE.up, east: SITE.east, north: SITE.north, ground: SITE.ground, e0: RUN.e0, e1: RUN.e1, n: RUN.n }];
const flat: Field[] = [];
for (const [id, name, D, a] of [['valley', '榕谷', 24_000, 150], ['cape', '北岬', 60_000, 95], ['isle', '南汐', 170_000, 345]] as const) {
  const t = a * Math.PI / 180, up = SITE.up.clone().multiplyScalar(Math.cos(D / R)).addScaledVector(SITE.east, Math.cos(t) * Math.sin(D / R)).addScaledVector(SITE.north, Math.sin(t) * Math.sin(D / R)).normalize(), east = new Vector3(0, 1, 0).cross(up).normalize();
  flat.push({ id, name, up, east, north: up.clone().cross(east).normalize(), ground: Math.round(natural(up.x, up.y, up.z, 9)), e0: -1000, e1: 1000, n: 0 });
}
FIELDS.push(...flat); const NEARF = Math.cos(4200 / R);
/** 把機場附近推平 */
function level(d: Vector3, h: number) {
  for (const f of flat) { const c = d.dot(f.up); if (c < NEARF) continue; const e = d.dot(f.east) * R / c, n = d.dot(f.north) * R / c, k = 1 - smooth(70, 900, Math.hypot(Math.max(f.e0 - 60 - e, e - f.e1 - 60, 0), Math.max(Math.abs(n) - 170, 0))); if (k > 0) return h + (f.ground - h) * k; } return h;
}
/** 離這個方向最近的機場，以及在它的跑道座標裡的位置 */
export const onField = (f: Field, d: Vector3) => { const k = R / d.dot(f.up); return { e: d.dot(f.east) * k, n: d.dot(f.north) * k - f.n }; };
export function fieldNear(d: Vector3): Field | null { for (const f of FIELDS) { if (d.dot(f.up) < NEARF) continue; const q = onField(f, d); if (q.e > f.e0 - 80 && q.e < f.e1 + 80 && Math.abs(q.n) < RUN.w + 70) return f; } return null; }
/** 地表高度（公尺，海平面為 0，海底為負）。fine 越大細節越多，物理一律用預設值。 */
export function height(d: Vector3, fine = 9) {
  const e = d.dot(SITE.east) * R, n = d.y * R, near = d.dot(SITE.up) > 0;
  const dist = near ? Math.hypot(e, n) : 1e9;
  const k = 1 - smooth(1500, 9000, dist);
  const base = k >= 1 ? 0 : natural(d.x, d.y, d.z, fine);
  if (k <= 0) return level(d, base);
  // 發射場平台與海灘
  const wig = noise(n / 420, 3.3, e / 900) * 130 + noise(n / 95, 8.1, 0) * 22;
  let s = SITE.ground - smooth(330, 760, e + wig) * 34;
  const bump = smooth(150, 700, Math.hypot(e, n)) * smooth(300, -200, e);
  s += bump * (fbm(e / 700, 1.5, n / 700, 1, 4) * 26 + 5);
  const re = Math.max(RUN.e0 - e, e - RUN.e1, 0), rn = Math.max(Math.abs(n - RUN.n) - 45, 0), rk = 1 - smooth(60, 330, Math.hypot(re, rn)), v = base + (s - base) * k; return v + (SITE.ground - v) * rk;
}
/** 地表顏色（線性 RGB），太空貼圖與近景共用 */
export function color(d: Vector3, h: number, slope: number, out: number[]) {
  const lat = Math.abs(d.y); let wet = fbm(d.x + 7, d.y - 4, d.z, 3.2, 4) * 1.8 + 0.5 - smooth(0.1, 0.35, lat) * smooth(0.6, 0.35, lat) * 0.35;
  const sd = d.dot(SITE.up) > 0 ? Math.hypot(d.dot(SITE.east), d.y) * R : 1e9; wet += (0.6 - wet) * smooth(16000, 5000, sd);
  const n = noise(d.x * 900, d.y * 900, d.z * 900) * 0.5 + noise(d.x * 5200, d.y * 5200, d.z * 5200) * 0.5;
  const calm = 1 - .8 * smooth(9000, 3500, sd);   // 基地一帶的草色連成一片
  const mix = (r: number, g: number, b: number, t: number) => { out[0] += (r - out[0]) * t; out[1] += (g - out[1]) * t; out[2] += (b - out[2]) * t; };
  out[0] = 0.27; out[1] = 0.2; out[2] = 0.105;                               // 乾草原
  mix(0.095, 0.12, 0.036, smooth(0.25, 0.55, wet + n * 0.2));                // 草地
  mix(0.03, 0.055, 0.02, smooth(0.5, 0.78, wet + n * 0.35) * calm * smooth(1700, 900, h)); // 森林
  mix(0.36, 0.23, 0.12, smooth(0.2, 0.02, wet + n * 0.1));                   // 沙漠
  mix(0.38, 0.31, 0.2, smooth(12, 6, h + n * 5));                             // 沙灘
  mix(0.17, 0.145, 0.12, Math.max(smooth(0.35, 0.7, slope + n * 0.12), smooth(1300, 2100, h + n * 300))); // 岩石
  mix(0.78, 0.82, 0.88, smooth(0, 350, h + n * 250 - (3000 - 3300 * smooth(0.45, 0.93, lat))) * smooth(1.1, 0.6, slope));
  return out;
}
