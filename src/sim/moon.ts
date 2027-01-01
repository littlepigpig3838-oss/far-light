import type { Vector3 } from 'three';
import { fbm, smooth } from './noise.ts';
// 近月地形：月海、高地，加上十三層大小不一的隕石坑（半徑從 27 公里到 4 公尺）
export const MOON_R = 200_000;
const R = [0, 0, 0, 0, 0, 0];
function rnd(x: number, y: number, z: number, o: number) {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(o, 974634777) | 0;
  for (let i = 0; i < 6; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; R[i] = (h >>> 0) / 4294967296; h = h + 0x9e3779b9 | 0; }
}
export const mare = (d: Vector3) => smooth(.02, .2, fbm(d.x + 5.2, d.y - 1.4, d.z + 2.7, 1.5, 4) - d.x * .16 - .03);   // 面向母星的一側月海較多
let bright = 0;
/** 一層隕石坑的高度（公尺）；bright 累計新鮮坑的亮噴濺物 */
function craters(d: Vector3, f: number, o: number, sea: number) {
  const px = d.x * f, py = d.y * f, pz = d.z * f, ix = Math.floor(px - .5), iy = Math.floor(py - .5), iz = Math.floor(pz - .5), cell = MOON_R / f; let s = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
    rnd(ix + a, iy + b, iz + c, o); if (R[0] > .62) continue; const cx = ix + a + .5 + (R[1] - .5) * .5, cy = iy + b + .5 + (R[2] - .5) * .5, cz = iz + c + .5 + (R[3] - .5) * .5, dl = Math.sqrt(cx * cx + cy * cy + cz * cz) - f; if (Math.abs(dl) > .35) continue;
    const r = .1 + .3 * R[4] * R[4], q = (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2 - dl * dl, x = Math.sqrt(Math.max(0, q)) / r; if (x > 1.65) continue;
    const m = r * cell, fresh = R[5] ** 2 * .85 + .15, big = smooth(1500, 9000, m), depth = m * (.3 - .22 * big) * fresh, rim = depth * .22;
    let h = x < 1 ? -depth + (depth + rim) * x * x * (.35 + .65 * x) : rim * (1 - (x - 1) / .65) ** 3;
    if (big > 0 && x < 1) { h = Math.max(h, -depth * (1 - .3 * big)); h += depth * .4 * big * Math.max(0, 1 - x * 5) ** 2; }
    s += h * (1 - sea * (m > 400 ? .75 : .35)); if (fresh > .72 && m > 60) bright += (fresh - .72) * 3 * (x < 1 ? .8 : Math.max(0, 1 - (x - 1) / .65));
  }
  return s;
}
/** 地表高度；fine 越大細節越多，物理一律用預設值 */
export function moonHeight(d: Vector3, fine = 13) {
  bright = 0; const sea = mare(d); let h = fbm(d.x - 3, d.y + 8, d.z + 1, 2.4, 5) * 2600 * (1 - sea * .85) - sea * 900 + (1 - sea) * 350, f = 3;
  for (let o = 0; o < 13 && o < fine; o++) { h += craters(d, f, o, sea); f *= 2.12; }
  if (fine > 5) h += fbm(d.x, d.y, d.z, 190, Math.min(8, fine - 4)) * 60 * (1 - sea * .8); return h;
}
/** 顏色（線性）。要緊接在同一點的 moonHeight 之後呼叫，才拿得到噴濺物亮度 */
export function moonColor(d: Vector3, _h: number, slope: number, out: number[]) {
  const sea = mare(d), n = fbm(d.x, d.y, d.z, 26, 4), v = (.21 - .125 * sea) * (1 + n * .3) + Math.min(.12, bright * .1) + smooth(.35, .8, slope) * .035;
  out[0] = v * 1.04; out[1] = v * .985; out[2] = v * (.9 + sea * .05); return out;
}
