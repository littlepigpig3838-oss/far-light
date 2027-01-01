/**
 * 基地的鋪面平面圖。每一點存「離鋪面邊緣幾公尺」（裡面是負的），地面著色、草叢和樹都看同一張，
 * 所以路、路緣、泥邊和草地會自然接在一起。座標同發射場：x 東、z 南。
 */
import { ARMS, RUN, ZONES } from './terrain.ts';
export const X0 = -780, Z0 = -740, SIZE = 1200, RES = 1536; const CAP = 10, STEP = SIZE / RES;
type P = [number, number];
/** 柏油路：經過的點、寬度。彎道會自動變圓滑 */
const ROADS: [P[], number][] = [
  [[[-446, -424], [-500, -400], [-556, -320], [-572, -200], [-540, -90], [-470, -32], [-400, -20], [-200, -20], [-48, -20]], 11],                                       // 運火箭的大路
  [[[-372, 56.5], [-250, 56.5], [-98, 56.5], [-72, 52], [-62, 30], [-66, -6], [-84, -20]], 8.5],               // 園區主街，東端彎回大路
  [[[-176.5, -20], [-176.5, 60], [-177, 140], [-172, 168], [-150, 196], [-104, 204], [-40, 200], [20, 172], [58, 132], [72, 84], [64, 40]], 7.5],  // 出大門沿海邊到第二發射台
  [[[-251.5, -20], [-251.5, 140]], 7.5], [[[-313.5, -20], [-313.5, 140]], 7.5], [[[-103, 56], [-103, 130], [-116, 140], [-176, 140], [-250, 140], [-312, 140]], 7],
  [[[-372, 56.5], [-392, 62], [-398, 84]], 6],                                                               // 觀測研究棟
  [[[-360, -20], [-360, -120], [-360, -300], [-360, -405]], 14],                                              // 往跑道
  [[[-360, -112], [-300, -122], [-210, -116], [-150, -112], [-122, -92], [-112, -56], [-110, -20]], 6.5],      // 廠房後面
  [[[-42, 46], [-42, 28], [-54, 6], [-58, -20]], 6],                                                         // 燃料區
  [[[44, -46], [92, -120], [150, -250], [206, -340], [212, -420]], 7], [[[206, -350], [150, -470], [112, -560], [100, -630]], 7],  // 回收坪
  [[[-249, -428], [-120, -424], [40, -390], [160, -330], [196, -318]], 6.5], [[[150, -250], [110, -262], [72, -286], [50, -300]], 6.5],
];
/** 發射台的環路 */ const RINGS: [number, number, number, number][] = [[0, 0, 64, 7.5], ...ZONES.map(([e, n]): [number, number, number, number] => [e, -n, 41, 6])];
/** 水泥地：中心、寬、深、圓角 */
const PADS: [number, number, number, number, number][] = [
  [0, 0, 60, 60, 12], [-262, -76, 92, 78, 8], [-338, -84, 52, 46, 6], [-196, -88, 26, 26, 12], [-140, -92, 28, 22, 6], [-222, -47, 26, 12, 3],
  [-140, 26, 56, 34, 5], [-215, 26, 72, 54, 5], [-140, 86, 56, 46, 5], [-215, 92, 60, 40, 5], [-226, 124, 44, 28, 5], [-283, 26, 54, 46, 5], [-283, 92, 40, 38, 5], [-82, -58, 40, 36, 5], [-344, 18, 50, 38, 4], [-344, 88, 50, 74, 4], [-352, 48, 30, 14, 3],
  [-42, 66, 36, 50, 6], [66, 118, 40, 40, 14], [-398, 96, 26, 28, 8], [-70, 178, 54, 28, 6], [-150, 178, 24, 24, 12], [-36.8, 32, 9, 9, 3], [-360, -469, 268, 58, 9], [-370, -424, 150, 40, 8], [-300, -424, 50, 46, 8], [-262, -428, 24, 24, 10], [ARMS.e - 5, -ARMS.n, 46, 34, 14],
];
/** 停車場（柏油） */ const LOTS: [number, number, number, number, number][] = [[-132, 125, 32, 28, 4], [-283, 125, 38, 28, 4]];
/** 修剪過的草坪 */ const LAWN: [number, number, number, number, number][] = [[-236, 60, 300, 190, 46], [-250, -74, 270, 120, 40], [0, 0, 120, 120, 60], [-70, 178, 90, 60, 28], [-360, -430, 330, 150, 40], [ARMS.e, -ARMS.n, 110, 110, 55]];

const curve = (L: P[]): P[] => { const o: P[] = []; for (let i = 0; i < L.length - 1; i++) { const a = L[Math.max(0, i - 1)], b = L[i], c = L[i + 1], d = L[Math.min(L.length - 1, i + 2)], len = Math.hypot(c[0] - b[0], c[1] - b[1]), n = Math.max(1, Math.round(len / 7)), t0 = Math.sqrt(Math.hypot(b[0] - a[0], b[1] - a[1])) || Math.sqrt(len), t1 = Math.sqrt(len), t2 = Math.sqrt(Math.hypot(d[0] - c[0], d[1] - c[1])) || t1; for (let k = 0; k < n; k++) { const t = k / n, q: P = [0, 0]; for (const x of [0, 1] as const) { const m1 = i ? t1 * ((b[x] - a[x]) / t0 - (c[x] - a[x]) / (t0 + t1) + (c[x] - b[x]) / t1) : c[x] - b[x], m2 = i < L.length - 2 ? t1 * ((c[x] - b[x]) / t1 - (d[x] - b[x]) / (t1 + t2) + (d[x] - c[x]) / t2) : c[x] - b[x]; q[x] = (2 * t ** 3 - 3 * t * t + 1) * b[x] + (t ** 3 - 2 * t * t + t) * m1 + (3 * t * t - 2 * t ** 3) * c[x] + (t ** 3 - t * t) * m2; } o.push(q); } } o.push(L[L.length - 1]); return o; };
const rr = (x: number, z: number, [cx, cz, w, d, r]: number[]) => { const a = Math.abs(x - cx) - w / 2 + r, b = Math.abs(z - cz) - d / 2 + r; return Math.hypot(Math.max(a, 0), Math.max(b, 0)) + Math.min(Math.max(a, b), 0) - r; };
/** 圓滑地接在一起，交叉口自然帶圓角 */
const join = (a: number, b: number, k: number) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * .25; };

let done: { asph: Float32Array; conc: Float32Array; lawn: Float32Array } | null = null;
function bake() {
  if (done) return done; const n = RES * RES, mk = () => new Float32Array(n).fill(CAP), asph = mk(), conc = mk(), lawn = mk(), tmp = mk();
  const box = (x0: number, z0: number, x1: number, z1: number, f: (i: number, x: number, z: number) => void) => { const a = Math.max(0, Math.floor((x0 - X0) / STEP)), b = Math.min(RES - 1, Math.ceil((x1 - X0) / STEP)), c = Math.max(0, Math.floor((z0 - Z0) / STEP)), d = Math.min(RES - 1, Math.ceil((z1 - Z0) / STEP)); for (let j = c; j <= d; j++) for (let i = a; i <= b; i++) f(j * RES + i, X0 + (i + .5) * STEP, Z0 + (j + .5) * STEP); };
  for (const [L, w] of ROADS) {
    const C = curve(L), g = CAP + w / 2, bb = [1e9, 1e9, -1e9, -1e9]; for (let k = 1; k < C.length; k++) { const [ax, az] = C[k - 1], [bx, bz] = C[k], ux = bx - ax, uz = bz - az, q = ux * ux + uz * uz || 1; box(Math.min(ax, bx) - g, Math.min(az, bz) - g, Math.max(ax, bx) + g, Math.max(az, bz) + g, (i, x, z) => { const t = Math.min(1, Math.max(0, ((x - ax) * ux + (z - az) * uz) / q)), d = Math.hypot(x - ax - ux * t, z - az - uz * t) - w / 2; if (d < tmp[i]) tmp[i] = d; }); bb[0] = Math.min(bb[0], ax, bx); bb[1] = Math.min(bb[1], az, bz); bb[2] = Math.max(bb[2], ax, bx); bb[3] = Math.max(bb[3], az, bz); }
    box(bb[0] - g, bb[1] - g, bb[2] + g, bb[3] + g, i => { if (tmp[i] < CAP) { asph[i] = join(asph[i], tmp[i], 9); tmp[i] = CAP; } });
  }
  for (const [cx, cz, r, w] of RINGS) { const g = r + w + CAP; box(cx - g, cz - g, cx + g, cz + g, (i, x, z) => { asph[i] = join(asph[i], Math.abs(Math.hypot(x - cx, z - cz) - r) - w / 2, 9); }); }
  for (const [e, m] of ZONES) box(e - 48, -m - 48, e + 48, -m + 48, (i, x, z) => { conc[i] = join(conc[i], Math.hypot(x - e, z + m) - 33, 4); });
  const all = (L: number[][], T: Float32Array, k: number) => { for (const q of L) box(q[0] - q[2] / 2 - CAP, q[1] - q[3] / 2 - CAP, q[0] + q[2] / 2 + CAP, q[1] + q[3] / 2 + CAP, (i, x, z) => { T[i] = join(T[i], rr(x, z, q), k); }); }; all(LOTS, asph, 9); all(PADS, conc, 7); all(LAWN, lawn, 8);
  return done = { asph, conc, lawn };
}
const get = (T: Float32Array, x: number, z: number) => { const i = Math.floor((x - X0) / STEP), j = Math.floor((z - Z0) / STEP); return i < 0 || j < 0 || i >= RES || j >= RES ? CAP : T[j * RES + i]; };
/** 離最近的鋪面多遠（最多 10 公尺） */
export const paved = (x: number, z: number) => { const d = bake(), r = Math.max(Math.abs(z + RUN.n) - RUN.w, RUN.e0 - x, x - RUN.e1); return Math.min(CAP, get(d.asph, x, z), get(d.conc, x, z), r); };
export const mown = (x: number, z: number) => get(bake().lawn, x, z) < 0;
/** 給著色器的貼圖：R 柏油、G 水泥、B 草坪 */
export function planPixels() { const { asph, conc, lawn } = bake(), o = new Uint8Array(RES * RES * 4), e = (v: number) => Math.round((Math.min(CAP, Math.max(-CAP, v)) / CAP * .5 + .5) * 255); for (let i = 0; i < RES * RES; i++) { o[i * 4] = e(asph[i]); o[i * 4 + 1] = e(conc[i]); o[i * 4 + 2] = e(lawn[i]); o[i * 4 + 3] = 255; } return o; }
