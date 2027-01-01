import type { Vector3 } from 'three';
import { fbm, noise, smooth } from './noise.ts';
/** 遠方各星球的地形與顏色。全部即時計算，從太空一路看到腳下都是同一份 */
const R = [0, 0, 0, 0, 0, 0];
function rnd(x: number, y: number, z: number, o: number) { let h = Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1274126177) + Math.imul(o, 974634777) | 0; for (let i = 0; i < 6; i++) { h = Math.imul(h ^ (h >>> 13), 1274126177); h ^= h >>> 16; R[i] = (h >>> 0) / 4294967296; h = h + 0x9e3779b9 | 0; } }
/** 一層隕石坑：f 是密度，soft 是風化程度，rad 是星球半徑 */
function pits(d: Vector3, f: number, o: number, rad: number, soft: number, dens = .5) {
  const px = d.x * f, py = d.y * f, pz = d.z * f, ix = Math.floor(px - .5), iy = Math.floor(py - .5), iz = Math.floor(pz - .5), cell = rad / f; let s = 0;
  for (let a = 0; a < 2; a++) for (let b = 0; b < 2; b++) for (let c = 0; c < 2; c++) {
    rnd(ix + a, iy + b, iz + c, o); if (R[0] > dens) continue; const cx = ix + a + .5 + (R[1] - .5) * .5, cy = iy + b + .5 + (R[2] - .5) * .5, cz = iz + c + .5 + (R[3] - .5) * .5, dl = Math.sqrt(cx * cx + cy * cy + cz * cz) - f; if (Math.abs(dl) > .35) continue;
    const r = .1 + .3 * R[4] * R[4], x = Math.sqrt(Math.max(0, (px - cx) ** 2 + (py - cy) ** 2 + (pz - cz) ** 2 - dl * dl)) / r; if (x > 1.6) continue; const depth = r * cell * .2 * (1 - soft * .7) * (.3 + .7 * R[5]), rim = depth * .2; s += x < 1 ? -depth + (depth + rim) * x * x * (.4 + .6 * x) : rim * (1 - (x - 1) / .6) ** 3;
  } return s;
}
const ridge = (x: number, y: number, z: number, f: number, n: number) => { let s = 0, a = 1, w = 1; for (let i = 0; i < n; i++) { let r = 1 - Math.abs(noise(x * f + i * 7, y * f, z * f - i * 3)) * 1.7; r = Math.max(0, r); r *= r * w; w = Math.min(1, r * 1.6); s += r * a; a *= .48; f *= 2.07; } return s; };

// ——— 紅色沙漠：台地、峽谷、沙海 ———
const plain = (d: Vector3) => smooth(-.08, .16, fbm(d.x + 1.3, d.y - 7, d.z + 4, 1.7, 5));
export function rustHeight(d: Vector3, fine = 13) {
  const p = plain(d); let h = fbm(d.x - 2, d.y + 3, d.z, 2.2, 5) * 2400;
  // 台地：把起伏切成一階一階的崖
  const m = fbm(d.x + 9, d.y, d.z - 5, 6, Math.min(8, 3 + fine)) * 2.6 + .3, t = m * 4, k = Math.floor(t), st = (k + smooth(.55, .95, t - k)) / 4; h += st * 1500 * (1 - p * .75);
  // 大峽谷：沿著噪聲零線切下去
  const v = Math.abs(noise(d.x * 1.9 + 3, d.y * 3.1, d.z * 1.9 - 6) + noise(d.x * 9, d.y * 9, d.z * 9) * .12), cy = smooth(.075, .012, v); h -= cy * (2600 + fbm(d.x, d.y, d.z, 40, 4) * 700) * smooth(.95, .5, Math.abs(d.y));
  let f = 4; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 40, 320_000, .55 + p * .3, .34); f *= 2.12; }
  if (fine > 4) { h += fbm(d.x, d.y, d.z, 130, Math.min(8, fine - 3)) * 70 * (1 - p * .6); const w = d.x * 5200 + d.z * 2100 + fbm(d.x, d.y, d.z, 700, 3) * 14; if (fine > 9) h += p * (Math.abs(Math.sin(w * 1.3)) * 7 + Math.abs(Math.sin(w * 7.1 + 2)) * 1.1); }
  return h + smooth(.8, .95, Math.abs(d.y)) * 500;
}
export function rustColor(d: Vector3, h: number, slope: number, out: number[]) {
  const p = plain(d), n = fbm(d.x, d.y, d.z, 30, 4), b = .5 + .5 * Math.sin(h / 47 + n * 5), cap = smooth(.83, .9, Math.abs(d.y) + n * .05);
  out[0] = .36 + .12 * p + n * .08; out[1] = .15 + .07 * p + n * .04; out[2] = .068 + .032 * p + n * .02; const k = smooth(.25, .7, slope) * .6; out[0] += (.25 + b * .13 - out[0]) * k; out[1] += (.105 + b * .055 - out[1]) * k; out[2] += (.06 + b * .035 - out[2]) * k;
  const dk = smooth(.05, .3, fbm(d.x + 4, d.y, d.z - 8, 3.1, 4)); for (let i = 0; i < 3; i++) out[i] *= 1 - dk * .42; out[0] += (.78 - out[0]) * cap; out[1] += (.74 - out[1]) * cap; out[2] += (.72 - out[2]) * cap; return out;
}
// ——— 濃霧海洋：大半是海，散落著黑色玄武岩群島 ———
export function mistHeight(d: Vector3, fine = 11) {
  const c = fbm(d.x - 6, d.y + 2.4, d.z + 8, 2.1, 6) * 2 - .22; let h = c < 0 ? -Math.pow(-c, .85) * 4200 : c * 900; if (c < -.12) return h;
  const isl = smooth(-.1, .12, c); h += ridge(d.x + 2, d.y, d.z - 1, 14, Math.min(9, 4 + fine)) * 900 * isl * smooth(-.02, .2, c); if (fine > 3) h += fbm(d.x, d.y, d.z, 90, Math.min(8, fine - 1)) * 160 * isl; return h - 14 * isl + 6;
}
export function mistColor(d: Vector3, h: number, slope: number, out: number[]) {
  const n = fbm(d.x, d.y, d.z, 60, 4), g = smooth(700, 60, h + n * 300) * smooth(.7, .3, slope) * smooth(2, 14, h + n * 6); out[0] = .05 + n * .02; out[1] = .052 + n * .02; out[2] = .056 + n * .02; const r = smooth(.05, .35, fbm(d.x + 3, d.y, d.z, 14, 3));
  out[0] += (.066 + r * .075 - out[0]) * g; out[1] += (.088 - r * .012 - out[1]) * g; out[2] += (.03 - out[2]) * g; return out;
}
// ——— 冰衛星：平滑冰原、縱橫裂谷、擠壓冰脊 ———
export function iceHeight(d: Vector3, fine = 13) {
  let h = fbm(d.x + 6, d.y, d.z - 3, 2.3, 4) * 900; for (const [a, b, c, f] of [[3, 1, 7, 2.1], [8, 4, 2, 3.4], [1, 9, 5, 5.6]]) { const v = Math.abs(noise(d.x * f + a, d.y * f + b, d.z * f + c) + noise(d.x * f * 7, d.y * f * 7 + a, d.z * f * 7) * .05), w = .02; h += smooth(w * 2.6, w, v) * smooth(w * .35, w, v) * 420 - smooth(w * .6, 0, v) * 520; }
  let f = 6; for (let o = 0; o < 8 && o < fine; o++) { h += pits(d, f, o + 80, 260_000, .6, .16); f *= 2.12; }
  if (fine > 4) { const j = smooth(.05, .3, fbm(d.x - 9, d.y + 1, d.z, 4, 3)); h += ridge(d.x, d.y, d.z, 160, Math.min(8, fine - 3)) * 65 * j + fbm(d.x, d.y, d.z, 240, Math.min(7, fine - 3)) * 26; } return h;
}
export function iceColor(d: Vector3, h: number, slope: number, out: number[]) {
  const n = fbm(d.x, d.y, d.z, 24, 4); let k = 0; for (const [a, b, c, f] of [[3, 1, 7, 2.1], [8, 4, 2, 3.4], [1, 9, 5, 5.6]]) k = Math.max(k, smooth(.055, .008, Math.abs(noise(d.x * f + a, d.y * f + b, d.z * f + c) + noise(d.x * f * 7, d.y * f * 7 + a, d.z * f * 7) * .05)));
  out[0] = .52 + n * .1; out[1] = .59 + n * .1; out[2] = .66 + n * .09; out[0] += (.33 - out[0]) * k * .75; out[1] += (.2 - out[1]) * k * .75; out[2] += (.13 - out[2]) * k * .75; const s = smooth(.3, .8, slope) * .35; out[0] += (.25 - out[0]) * s; out[1] += (.42 - out[1]) * s; out[2] += (.55 - out[2]) * s; void h; return out;
}
// ——— 遠月：不規則的暗色小天體 ———
export function farHeight(d: Vector3, fine = 13) { let h = fbm(d.x + 2, d.y - 3, d.z + 9, 1.3, 4) * 9000, f = 2.4; for (let o = 0; o < 12 && o < fine; o++) { h += pits(d, f, o + 120, 60_000, .25, .55); f *= 2.1; } if (fine > 5) h += fbm(d.x, d.y, d.z, 120, Math.min(7, fine - 4)) * 22; return h; }
export function farColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 12, 5), v = .085 + n * .04 + smooth(.4, .9, slope) * .03, r = smooth(.1, .35, fbm(d.x - 4, d.y, d.z + 3, 2, 3)); out[0] = v * (1 + r * .35); out[1] = v * (.98 + r * .05); out[2] = v * (1 - r * .12); return out; }
// ——— 燼石：貼著太陽的焦黑小行星，冷縮成一道道斷崖 ———
export function emberHeight(d: Vector3, fine = 13) {
  let h = fbm(d.x + 8, d.y - 1, d.z + 2, 1.9, 5) * 2200, f = 3.4; const v = noise(d.x * 2.3 + 5, d.y * 2.3, d.z * 2.3 - 4) + noise(d.x * 11, d.y * 11, d.z * 11) * .1; h += (smooth(-.01, .012, v) - smooth(.012, .16, v)) * 1300;
  for (let o = 0; o < 10 && o < fine; o++) { h += pits(d, f, o + 160, 240_000, .2, .5); f *= 2.12; } if (fine > 4) h += fbm(d.x, d.y, d.z, 150, Math.min(8, fine - 3)) * 45; return h;
}
export function emberColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 9, 5), r = smooth(.1, .42, fbm(d.x + 7, d.y, d.z, 3, 4)), v = .13 + n * .06 + r * .13 + smooth(.4, .9, slope) * .08; out[0] = v * 1.12; out[1] = v * .97; out[2] = v * .84; return out; }
// ——— 跳石：赭原的小衛星，一塊撞歪的石頭 ———
export function skipHeight(d: Vector3, fine = 9) { let h = fbm(d.x - 5, d.y + 6, d.z, 1.2, 4) * 5200 - smooth(.55, 1, d.x) * 1500, f = 2.2; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 200, 14_000, .35, .5); f *= 2.1; } h += (Math.abs(noise(d.y * 14, d.z * 14, 3)) - .3) * 60; return fine > 5 ? h + fbm(d.x, d.y, d.z, 60, 5) * 14 : h; }
export function skipColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 8, 4), v = .17 + n * .06 + smooth(.4, .9, slope) * .04; out[0] = v * 1.25; out[1] = v * .92; out[2] = v * .72; return out; }
// ——— 硫燈：被環冠揉得發燙，火山與岩漿湖 ———
export const LAVA = -420;
export function glowHeight(d: Vector3, fine = 13) {
  let h = fbm(d.x + 3, d.y + 3, d.z - 7, 2.4, 5) * 1900; h -= pits(d, 5, 240, 200_000, -.9, .4) * 1.5; h += pits(d, 5, 240, 200_000, -.2, .4) * smooth(.4, .9, Math.abs(noise(d.x * 5, d.y * 5, d.z * 5)) + .5) * .6; const L = smooth(LAVA - 60, LAVA + 60, h); h = LAVA + (h - LAVA) * (.02 + .98 * L);
  if (fine > 4) h += (ridge(d.x, d.y, d.z, 90, Math.min(8, fine - 2)) * 120 + fbm(d.x, d.y, d.z, 260, Math.min(7, fine - 3)) * 24) * smooth(LAVA, LAVA + 160, h); return h;
}
export function glowColor(d: Vector3, h: number, slope: number, out: number[]) {
  const a = fbm(d.x, d.y, d.z, 5, 5), b = smooth(-.05, .3, a), w = smooth(.12, .4, fbm(d.x - 9, d.y, d.z + 1, 3.3, 4)), k = Math.max(smooth(LAVA + 260, LAVA + 40, h), smooth(.5, .9, slope) * .7, smooth(.1, .3, fbm(d.x + 2, d.y - 8, d.z, 7, 4)) * .75);
  out[0] = .55 + b * .12; out[1] = .4 + b * .12 - (1 - b) * .16; out[2] = .09 + b * .03; out[0] += (.66 - out[0]) * w; out[1] += (.64 - out[1]) * w; out[2] += (.52 - out[2]) * w; out[0] += (.05 - out[0]) * k; out[1] += (.042 - out[1]) * k; out[2] += (.038 - out[2]) * k; return out;
}
// ——— 紗月：橙色霾氣底下有沙丘與液態甲烷湖 ———
export function veilHeight(d: Vector3, fine = 12) {
  const c = fbm(d.x + 5, d.y - 9, d.z + 1, 2, 6) * 2 + .16; let h = c < 0 ? -Math.pow(-c, .9) * 420 : c * 1100; if (c < -.1) return h; const up = smooth(-.04, .2, c), eq = smooth(.62, .3, Math.abs(d.y)), river = Math.abs(noise(d.x * 13 + 4, d.y * 13, d.z * 13) + noise(d.x * 50, d.y * 50, d.z * 50) * .25);
  h += ridge(d.x - 7, d.y, d.z + 5, 11, Math.min(8, 3 + fine)) * 520 * smooth(.2, .7, c) - smooth(.05, .01, river) * 90 * up; if (fine > 3) h += fbm(d.x, d.y, d.z, 110, Math.min(8, fine - 2)) * 60 * up; if (fine > 8) { const w = d.y * 4300 + fbm(d.x, d.y, d.z, 420, 3) * 9; h += eq * up * Math.abs(Math.sin(w)) * 26; } return h;
}
export function veilColor(d: Vector3, h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 20, 4), e = smooth(.62, .3, Math.abs(d.y)), v = .2 + n * .07 - e * .07 + smooth(200, 900, h) * .12; out[0] = v * 1.5; out[1] = v * .98; out[2] = v * .5; const s = smooth(.35, .8, slope) * .5; out[0] += (.3 - out[0]) * s; out[1] += (.24 - out[1]) * s; out[2] += (.18 - out[2]) * s; return out; }
// ——— 寒鐸：靛淵的衛星，青白冰殼上滿是噴泉吹出的雪 ———
export function hoarHeight(d: Vector3, fine = 13) {
  let h = fbm(d.x - 4, d.y + 8, d.z + 6, 2.6, 5) * 1300; const v = Math.abs(noise(d.x * 1.6, d.y * 4.2 + 2, d.z * 1.6)); h -= smooth(.05, 0, v) * 900 * smooth(.9, .5, Math.abs(d.y)); let f = 5; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 280, 150_000, .5, .3 * smooth(-.4, .3, d.y) + .05); f *= 2.12; }
  if (fine > 4) h += ridge(d.x + 1, d.y, d.z, 130, Math.min(8, fine - 3)) * 40 + fbm(d.x, d.y, d.z, 240, Math.min(7, fine - 3)) * 16; return h;
}
export function hoarColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 14, 4), k = smooth(.09, .0, Math.abs(noise(d.x * 1.6, d.y * 4.2 + 2, d.z * 1.6))) * .8, s = smooth(.3, .8, slope) * .5; out[0] = .6 + n * .08; out[1] = .7 + n * .08; out[2] = .72 + n * .07; const q = Math.max(k, s); out[0] += (.12 - out[0]) * q; out[1] += (.38 - out[1]) * q; out[2] += (.48 - out[2]) * q; return out; }
// ——— 遠燈：太陽系邊緣的暗紅矮行星，那個訊號就在這裡 ———
export function lampHeight(d: Vector3, fine = 13) {
  const c = fbm(d.x + 1, d.y + 5, d.z - 6, 1.6, 5), pl = smooth(.02, -.12, c); let h = c * 3200 * (1 - pl * .7) - pl * 900, f = 4; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 320, 180_000, .4, .42 * (1 - pl) + .02); f *= 2.12; }
  if (fine > 4) { const q = Math.abs(noise(d.x * 60, d.y * 60, d.z * 60)); h -= smooth(.05, 0, q) * 34 * pl; h += ridge(d.x, d.y + 3, d.z, 46, Math.min(8, fine - 2)) * 420 * smooth(.05, .25, c) + fbm(d.x, d.y, d.z, 210, Math.min(7, fine - 3)) * 18; } return h;
}
export function lampColor(d: Vector3, _h: number, slope: number, out: number[]) { const c = fbm(d.x + 1, d.y + 5, d.z - 6, 1.6, 5), pl = smooth(.02, -.12, c), n = fbm(d.x, d.y, d.z, 16, 4); out[0] = .2 + n * .06; out[1] = .1 + n * .03; out[2] = .07 + n * .02; out[0] += (.6 + n * .08 - out[0]) * pl; out[1] += (.55 + n * .08 - out[1]) * pl; out[2] += (.5 + n * .08 - out[2]) * pl; const s = smooth(.3, .8, slope) * .4; out[0] += (.36 - out[0]) * s; out[1] += (.36 - out[1]) * s; out[2] += (.4 - out[2]) * s; return out; }
// ——— 鹽鏡：小行星帶裡最大的一顆，古老的海曬乾後留下整片鹽原 ———
export const saltBed = (d: Vector3) => smooth(.03, -.1, fbm(d.x - 3, d.y + 7, d.z + 5, 2.1, 5));
export function saltHeight(d: Vector3, fine = 13) {
  const b = saltBed(d), c = fbm(d.x - 3, d.y + 7, d.z + 5, 2.1, 5); let h = c * 3600 * (1 - b * .85) - b * 1100, f = 3.6; for (let o = 0; o < 10 && o < fine; o++) { h += pits(d, f, o + 360, 170_000, .35, .5 * (1 - b) + .03) * (1 - b * .7); f *= 2.12; }
  const m = noise(d.x * 9 + 4, d.y * 9, d.z * 9 - 2); h += smooth(.42, .62, m) * 900 * b; if (fine > 4) h += fbm(d.x, d.y, d.z, 170, Math.min(8, fine - 3)) * 40 * (1 - b * .85) + ridge(d.x, d.y, d.z, 60, Math.min(8, fine - 2)) * 260 * (1 - b); return h;
}
export function saltColor(d: Vector3, _h: number, slope: number, out: number[]) { const b = saltBed(d), n = fbm(d.x, d.y, d.z, 14, 5), br = smooth(.4, .6, noise(d.x * 9 + 4, d.y * 9, d.z * 9 - 2)) * b, r = [.17 + n * .06, .145 + n * .05, .13 + n * .045], s = [.62 + n * .1, .57 + n * .09, .53 + n * .08]; for (let i = 0; i < 3; i++) { out[i] = r[i] + (s[i] - r[i]) * b; out[i] += ([.8, .84, .85][i] - out[i]) * br; } if (slope > .5) for (let i = 0; i < 3; i++) out[i] *= .8; return out; }
// ——— 蜂月：霧海的小衛星，揮發物跑光以後，整顆只剩蜂窩一樣的骨架 ———
export function combHeight(d: Vector3, fine = 12) { let h = fbm(d.x + 4, d.y - 8, d.z + 1, 1.25, 4) * 8200, f = 5; for (let o = 0; o < 10 && o < fine; o++) { h += pits(d, f, o + 400, 45_000, -.9, .92) * (o < 5 ? 1.15 : .8); f *= 2.05; } return fine > 5 ? h + fbm(d.x, d.y, d.z, 110, Math.min(6, fine - 4)) * 18 : h; }
export function combColor(d: Vector3, h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 10, 4), base = fbm(d.x + 4, d.y - 8, d.z + 1, 1.25, 4) * 8200, k = smooth(-150, -1300, h - base), v = .34 + n * .1 + smooth(.4, .9, slope) * .06; out[0] = v * 1.12 * (1 - k * .82); out[1] = v * .9 * (1 - k * .86); out[2] = v * .64 * (1 - k * .86); return out; }
// ——— 夜璃：靛淵的內側衛星，整個表面熔過一次，凝成黑色的玻璃 ———
export function glassHeight(d: Vector3, fine = 13) {
  const a = noise(d.x * 3.1 + 2, d.y * 3.1, d.z * 3.1 - 5), sh = smooth(.0, .2, a); let h = fbm(d.x + 5, d.y + 5, d.z, 1.8, 4) * 1700 + ridge(d.x - 3, d.y, d.z + 6, 6, Math.min(10, 4 + fine)) * 2100 * sh, f = 5; const t = h / 210, k = Math.floor(t); h += ((k + smooth(.35, .65, t - k)) * 210 - h) * .8 * (1 - sh * .5); for (let o = 0; o < 6 && o < fine; o++) { h += pits(d, f, o + 440, 110_000, .1, .14); f *= 2.12; }
  return fine > 5 ? h + Math.abs(noise(d.x * 420, d.y * 420, d.z * 420)) * 26 * sh : h;
}
export function glassColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 11, 5), t = smooth(.02, .3, fbm(d.x + 9, d.y, d.z - 1, 2.6, 4)), v = .05 + n * .03 + smooth(.3, .8, slope) * .035; out[0] = v * (.78 + t * .5); out[1] = v * (.9 + t * .1); out[2] = v * (1.3 - t * .1); const e = smooth(.09, .0, Math.abs(noise(d.x * 5, d.y * 5 + 3, d.z * 5))) * .14; out[0] += e * .3; out[1] += e * .75; out[2] += e; return out; }
// ——— 白羽：一顆還醒著的彗星 ———
export function plumeHeight(d: Vector3, fine = 9) { let h = fbm(d.x + 1, d.y - 2, d.z + 3, .95, 3) * 5200 - smooth(.42, 0, Math.abs(d.x + .12)) * 1500, f = 2.6; for (let o = 0; o < 8 && o < fine; o++) { h += pits(d, f, o + 480, 9000, -.2, .3); f *= 2.1; } const t = h / 90, k = Math.floor(t); h += ((k + smooth(.5, .9, t - k)) * 90 - h) * .55; return fine > 5 ? h + fbm(d.x, d.y, d.z, 50, 5) * 16 : h; }
export function plumeColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 7, 4), i = smooth(.16, .3, fbm(d.x - 6, d.y, d.z + 2, 4.4, 4)), v = .07 + n * .03 + smooth(.4, .9, slope) * .03; out[0] = v * 1.08 + (.5 - v) * i; out[1] = v + (.6 - v) * i; out[2] = v * .95 + (.68 - v) * i; return out; }
// ——— 絨月：環冠最外側的大衛星，薄薄的空氣底下長滿會發光的絨毯 ———
export const mossBed = (d: Vector3, h: number) => smooth(-.06, .14, fbm(d.x - 7, d.y + 1, d.z + 6, 4.6, 5)) * smooth(2, 26, h) * smooth(2300, 1300, h);
export function mossHeight(d: Vector3, fine = 13) {
  const c = fbm(d.x + 8, d.y - 5, d.z - 2, 1.9, 6) * 2 + .26; let h = c < 0 ? -Math.pow(-c, .9) * 1500 : c * 1700; if (c < -.1) return h; const l = smooth(-.08, .1, c), v = Math.abs(noise(d.x * 7 + 1, d.y * 7, d.z * 7) + noise(d.x * 29, d.y * 29, d.z * 29) * .13);
  h += ridge(d.x, d.y + 6, d.z, 9, Math.min(9, 4 + fine)) * 1050 * smooth(.12, .5, c) - smooth(.06, 0, v) * 260 * smooth(.04, .16, c); if (fine > 3) h += fbm(d.x, d.y, d.z, 80, Math.min(8, fine - 1)) * 70 * l; return h - 10 * l + 5;
}
export function mossColor(d: Vector3, h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 34, 4), g = mossBed(d, h) * smooth(.75, .35, slope), t = smooth(-.12, .22, fbm(d.x + 2, d.y + 9, d.z, 7, 4)), s = smooth(1500, 2400, h + n * 500); out[0] = .2 + n * .05; out[1] = .185 + n * .05; out[2] = .19 + n * .05; const m = [.2 - t * .135, .08 + t * .1, .125 + t * .015]; for (let i = 0; i < 3; i++) { out[i] += (m[i] * (1 + n * .5) - out[i]) * g; out[i] += ([.66, .7, .76][i] - out[i]) * s; } return out; }

// ——— 牧石：貼著環冠光環外緣的小衛星，赤道上積了一圈掉下來的環塵 ———
export function herdHeight(d: Vector3, fine = 12) {
  const e = Math.abs(d.y + fbm(d.x, d.y, d.z, 3, 3) * .05), rim = smooth(.2, .03, e); let h = fbm(d.x - 3, d.y + 7, d.z + 5, 1.3, 4) * 4200 * (1 - rim * .5) + rim * 3400, f = 4; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 520, 42_000, .55, .42 * (1 - rim) + .02); f *= 2.1; }
  return fine > 5 ? h + fbm(d.x, d.y, d.z, 90, Math.min(6, fine - 4)) * 16 + Math.abs(Math.sin(d.y * 1400 + fbm(d.x, d.y, d.z, 24, 3) * 9)) * 5 * rim : h;
}
export function herdColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 12, 4), rim = smooth(.2, .03, Math.abs(d.y + fbm(d.x, d.y, d.z, 3, 3) * .05)), s = smooth(.35, .8, slope) * .4, v = .42 + n * .1 + rim * .2 - s * .16; out[0] = v * 1.05; out[1] = v * .97; out[2] = v * (.86 - rim * .04); return out; }
// ——— 陰晴：一半黑一半白，赤道上立著一道高牆 ———
export const dusk = (d: Vector3) => smooth(-.09, .09, d.x * .8 + d.z * .6 + fbm(d.x + 2, d.y - 4, d.z + 1, 3.2, 6) * .55 + (Math.abs(d.y) - .55) * .25);
export function duskHeight(d: Vector3, fine = 13) {
  const e = Math.abs(d.y + noise(d.x * 2, 3, d.z * 2) * .006), wall = smooth(.03, .004, e) * (.55 + .45 * smooth(-.3, .2, noise(d.x * 5, 1, d.z * 5))); let h = fbm(d.x + 6, d.y - 2, d.z + 3, 1.8, 5) * 2600, f = 3; for (let o = 0; o < 10 && o < fine; o++) { h += pits(d, f, o + 560, 180_000, .35, .46); f *= 2.12; }
  h += wall * 7800 + ridge(d.x, d.y, d.z, 40, Math.min(8, 3 + fine)) * 900 * wall; return fine > 4 ? h + fbm(d.x, d.y, d.z, 150, Math.min(8, fine - 3)) * 30 : h;
}
export function duskColor(d: Vector3, _h: number, slope: number, out: number[]) { const n = fbm(d.x, d.y, d.z, 13, 5), k = Math.min(1, Math.max(0, dusk(d) + smooth(.35, .8, slope) * .3)); out[0] = .05 + n * .02 + (.62 + n * .08) * k; out[1] = .038 + n * .015 + (.6 + n * .08) * k; out[2] = .03 + n * .01 + (.58 + n * .08) * k; return out; }
// ——— 潮痕：靛淵把它反覆拉開又合上，留下一道道藍白相間的巨崖 ———
const tideS = (d: Vector3) => { const u = d.x * .9 + d.y * .5 - d.z * .3, w = noise(d.x * 1.4 + 6, d.y * 1.4, d.z * 1.4) * .5 + noise(d.x * 5, d.y * 5 + 2, d.z * 5) * .06; return (u + w) * 7; };
export function tideHeight(d: Vector3, fine = 13) {
  const u = tideS(d), k = Math.floor(u), t = u - k, /* 遠看用的粗格子接不住太陡的崖，跟著放寬 */ wd = .035 + (fine < 13 ? Math.min(.2, .9 / 2 ** fine) : 0), sc = smooth(.0, wd, t) * (1 - t * .85), at = (n: number) => 1200 + 2600 * Math.abs(noise(n * 3.7, 2, d.y * 1.2)), amp = at(k), /* 一階的尾巴接到下一階的崖腳，中間不能斷開 */ off = (sc - .5) * amp, tail = smooth(.9, 1, t); let h = fbm(d.x - 8, d.y + 1, d.z - 4, 2.1, 5) * 1100 + (tail ? off + (-.5 * at(k + 1) - off) * tail : off), f = 5; for (let o = 0; o < 9 && o < fine; o++) { h += pits(d, f, o + 600, 95_000, .3, .2); f *= 2.12; }
  if (fine > 4) h += Math.abs(noise(u * 9, 4, 1)) * 60 + ridge(d.x, d.y + 2, d.z, 70, Math.min(8, fine - 2)) * 90 + fbm(d.x, d.y, d.z, 190, Math.min(7, fine - 3)) * 14; return h;
}
export function tideColor(d: Vector3, _h: number, slope: number, out: number[]) { const u = tideS(d), n = fbm(d.x, d.y, d.z, 15, 4), b = .5 + .5 * Math.sin(u * 6.283 * 2 + n * 2.4), c = smooth(.3, .75, b), s = smooth(.3, .75, slope); out[0] = .2 + c * .42 + n * .06; out[1] = .34 + c * .32 + n * .06; out[2] = .47 + c * .22 + n * .05; const m = [.07, .24, .42]; for (let i = 0; i < 3; i++) out[i] += (m[i] - out[i]) * s * .8; return out; }
// ——— 紅珊：太陽風把冰霜曬成粉紅色，長出成片的尖塔 ———
export const reefBed = (d: Vector3) => smooth(.02, .2, fbm(d.x + 5, d.y + 5, d.z - 9, 3.4, 5));
export function reefHeight(d: Vector3, fine = 13) {
  const r = reefBed(d), c = fbm(d.x - 1, d.y - 6, d.z + 8, 1.7, 5); let h = c * 2100 * (.35 + .65 * r), f = 4; for (let o = 0; o < 8 && o < fine; o++) { h += pits(d, f, o + 640, 210_000, .5, .3 * r + .03); f *= 2.12; }
  h += ridge(d.x + 3, d.y - 3, d.z, 26, Math.min(10, 4 + fine)) * 760 * r; if (fine > 5) h += Math.pow(Math.max(0, noise(d.x * 900, d.y * 900, d.z * 900)), 2) * 240 * r + fbm(d.x, d.y, d.z, 200, Math.min(7, fine - 3)) * 12; return h;
}
export function reefColor(d: Vector3, _h: number, slope: number, out: number[]) { const r = reefBed(d), n = fbm(d.x, d.y, d.z, 18, 4), t = smooth(-.1, .25, fbm(d.x - 5, d.y + 2, d.z, 5, 4)), s = smooth(.35, .8, slope) * .4; const A = [.62, .5, .46], B = [.46 - t * .06, .16 + t * .05, .15 + t * .07]; for (let i = 0; i < 3; i++) out[i] = (A[i] + (B[i] - A[i]) * r + n * .07) * (1 - s * .5); return out; }
