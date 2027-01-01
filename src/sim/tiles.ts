/** 地形塊與星球地圖的純計算：主執行緒和背景執行緒共用同一份，結果一模一樣 */
import { Color, Vector3 } from 'three'; import { BODY } from './bodies.ts'; import { color, height } from './terrain.ts'; import { moonColor, moonHeight } from './moon.ts';
import { combColor, duskColor, emberColor, farColor, glassColor, glowColor, herdColor, hoarColor, iceColor, lampColor, mistColor, mossColor, plumeColor, reefColor, rustColor, saltColor, skipColor, tideColor, veilColor } from './worlds.ts';
type Tint = (d: Vector3, h: number, slope: number, out: number[]) => unknown;
/** 各星球的地表顏色 */
export const TINT: Partial<Record<string, Tint>> = { rust: rustColor, mist: mistColor, rime: iceColor, 'hidden-1': farColor, ember: emberColor, skip: skipColor, glow: glowColor, veil: veilColor, hoar: hoarColor, lamp: lampColor, salt: saltColor, plume: plumeColor, comb: combColor, glass: glassColor, moss: mossColor, herd: herdColor, dusk: duskColor, tide: tideColor, reef: reefColor };
export const N = 32;
export const FACES = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]].map(a => { const n = new Vector3(...a as [number, number, number]), u = new Vector3(a[1], a[2], a[0]), v = n.clone().cross(u); return { n, u, v }; });
export const dirOf = (f: number, a: number, b: number, out: Vector3) => { const F = FACES[f], q = Math.PI / 4; return out.copy(F.n).addScaledVector(F.u, Math.tan(a * q)).addScaledVector(F.v, Math.tan(b * q)).normalize(); };
/** 邊緣一圈的頂點：往下垂成裙邊，遮住粗細交界的縫 */
export const RIM = (() => { const r: number[] = [], W = N + 1; for (let i = 0; i < N; i++) r.push(i); for (let j = 0; j < N; j++) r.push(j * W + N); for (let i = N; i > 0; i--) r.push(N * W + i); for (let j = N; j > 0; j--) r.push(j * W); return r; })();
export interface TileJob { /** 上一層的細節 */ up: number; id: string; f: number; l: number; x: number; y: number; fine: number; R: number; TL: number; floor0: boolean; c: [number, number, number]; drop: number }
export interface TileData { pos: Float32Array; nor: Float32Array; col: Float32Array; tex: Float32Array; ah: Float32Array; ad: Float32Array; /** 上一層粗細的位置與高度、法線、顏色：遠了慢慢變過去，換粗細時看不出方塊 */ p2: Float32Array; n2: Float32Array; c2: Float32Array }
export function tileData(o: TileJob): TileData {
  const H = o.id === 'home' ? height : o.id === 'near' ? moonHeight : BODY[o.id].height, C: Tint = o.id === 'home' ? color : o.id === 'near' ? moonColor : TINT[o.id]!, own = o.id === 'near', lift = (h: number) => o.floor0 ? Math.max(0, h) : h;
  const W = N + 1, X = W + 2, s = 2 / 2 ** o.l / N, x0 = -1 + o.x * 2 / 2 ** o.l, y0 = -1 + o.y * 2 / 2 ** o.l, fine = o.fine, R = o.R;
  const hs = new Float32Array(X * X), ps = new Float64Array(X * X * 3), d = new Vector3(), c = new Vector3(...o.c), raw = new Float32Array(own ? X * X * 3 : 0), rgb = [0, 0, 0];
  for (let j = 0; j < X; j++) for (let i = 0; i < X; i++) { dirOf(o.f, x0 + (i - 1) * s, y0 + (j - 1) * s, d); const h = H(d, fine), k = j * X + i, r = R + lift(h); if (own && i > 0 && j > 0 && i <= W && j <= W) { C(d, h, 0, rgb); raw.set(rgb, (j * X + i) * 3); } hs[k] = h; ps[k * 3] = d.x * r - c.x; ps[k * 3 + 1] = d.y * r - c.y; ps[k * 3 + 2] = d.z * r - c.z; }
  const nv = W * W + RIM.length, pos = new Float32Array(nv * 3), nor = new Float32Array(nv * 3), col = new Float32Array(nv * 3), tex = new Float32Array(nv * 3), ah = new Float32Array(nv), ad = new Float32Array(nv);
  const TL = o.TL, base = [c.x, c.y, c.z].map(v => ((v % TL) + TL) % TL), a = new Vector3(), b = new Vector3(), e = new Vector3();
  const at = (k: number, v: Vector3) => v.set(ps[k * 3], ps[k * 3 + 1], ps[k * 3 + 2]);
  for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) {
    const k = (j + 1) * X + i + 1, q0 = j * W + i; at(k + 1, a).sub(at(k - 1, b)); e.copy(a); at(k + X, a).sub(at(k - X, b)); e.cross(a).normalize();
    for (let q = 0; q < 3; q++) { pos[q0 * 3 + q] = ps[k * 3 + q]; tex[q0 * 3 + q] = ps[k * 3 + q] + base[q]; }
    nor[q0 * 3] = e.x; nor[q0 * 3 + 1] = e.y; nor[q0 * 3 + 2] = e.z; ah[q0] = hs[k];
    d.set(ps[k * 3] + c.x, ps[k * 3 + 1] + c.y, ps[k * 3 + 2] + c.z).normalize(); const cs = Math.min(1, Math.max(.05, e.dot(d))); ad[q0] = -hs[k]; /* 海水深淺一律用同樣粗細的海底來算，遠近交界才不會有色塊 */ if (o.floor0 && hs[k] < 0 && fine > 3) ad[q0] = -H(d, 3);
    if (own) { const v = Math.min(.035, Math.max(0, Math.sqrt(1 - cs * cs) / cs - .35) * .08); for (let q = 0; q < 3; q++) col[q0 * 3 + q] = raw[k * 3 + q] + v; } else { C(d, hs[k], Math.sqrt(1 - cs * cs) / cs, rgb); col.set(rgb, q0 * 3); }
  }
  const sz = 2 / 2 ** o.l; dirOf(o.f, -1 + (o.x + .5) * sz, -1 + (o.y + .5) * sz, d);
  RIM.forEach((r, k) => { const q0 = W * W + k; for (let q = 0; q < 3; q++) { pos[q0 * 3 + q] = pos[r * 3 + q] - d.getComponent(q) * o.drop; tex[q0 * 3 + q] = tex[r * 3 + q]; nor[q0 * 3 + q] = nor[r * 3 + q]; col[q0 * 3 + q] = col[r * 3 + q]; } ah[q0] = ah[r]; ad[q0] = ad[r]; });
  const p2 = new Float32Array(nv * 4), n2 = new Float32Array(nv * 3), c2 = new Float32Array(nv * 3);
  if (o.l) {
    // 粗的一層：間隔兩倍、細節用上一層的，只算這一塊蓋到的部分
    const M = N / 2 + 1, Y = M + 2, h2 = new Float32Array(Y * Y), q2 = new Float64Array(Y * Y * 3), nn = new Float32Array(M * M * 3), cc = new Float32Array(M * M * 3), rr = new Float32Array(Y * Y * 3), g2 = (k: number, v: Vector3) => v.set(q2[k * 3], q2[k * 3 + 1], q2[k * 3 + 2]);
    for (let j = 0; j < Y; j++) for (let i = 0; i < Y; i++) { dirOf(o.f, x0 + (i - 1) * 2 * s, y0 + (j - 1) * 2 * s, d); const h = H(d, o.up), k = j * Y + i, r = R + lift(h); h2[k] = h; if (own && i && j && i <= M && j <= M) { C(d, h, 0, rgb); rr.set(rgb, k * 3); } q2[k * 3] = d.x * r - c.x; q2[k * 3 + 1] = d.y * r - c.y; q2[k * 3 + 2] = d.z * r - c.z; }
    for (let j = 0; j < M; j++) for (let i = 0; i < M; i++) { const k = (j + 1) * Y + i + 1, t = (j * M + i) * 3; g2(k + 1, a).sub(g2(k - 1, b)); e.copy(a); g2(k + Y, a).sub(g2(k - Y, b)); e.cross(a).normalize(); nn[t] = e.x; nn[t + 1] = e.y; nn[t + 2] = e.z; d.set(q2[k * 3] + c.x, q2[k * 3 + 1] + c.y, q2[k * 3 + 2] + c.z).normalize(); const cs = Math.min(1, Math.max(.05, e.dot(d))), sl = Math.sqrt(1 - cs * cs) / cs; if (own) { const v = Math.min(.035, Math.max(0, sl - .35) * .08); for (let q = 0; q < 3; q++) cc[t + q] = rr[k * 3 + q] + v; } else { C(d, h2[k], sl, rgb); cc.set(rgb, t); } }
    // 夾在中間的點取兩端平均；正中間照三角形的斜邊
    for (let j = 0; j < W; j++) for (let i = 0; i < W; i++) { const x = i >> 1, y = j >> 1, xo = i & 1, yo = j & 1, x1 = x + xo, k0 = xo && yo ? [x1, y] : [x, y], k1 = xo && yo ? [x, y + 1] : [x1, y + yo], A = (k0[1] + 1) * Y + k0[0] + 1, B = (k1[1] + 1) * Y + k1[0] + 1, a0 = (k0[1] * M + k0[0]) * 3, b0 = (k1[1] * M + k1[0]) * 3, z = j * W + i; for (let q = 0; q < 3; q++) { p2[z * 4 + q] = (q2[A * 3 + q] + q2[B * 3 + q]) / 2; n2[z * 3 + q] = (nn[a0 + q] + nn[b0 + q]) / 2; c2[z * 3 + q] = (cc[a0 + q] + cc[b0 + q]) / 2; } p2[z * 4 + 3] = (h2[A] + h2[B]) / 2; }
  } else for (let z = 0; z < W * W; z++) { for (let q = 0; q < 3; q++) { p2[z * 4 + q] = pos[z * 3 + q]; n2[z * 3 + q] = nor[z * 3 + q]; c2[z * 3 + q] = col[z * 3 + q]; } p2[z * 4 + 3] = ah[z]; }
  dirOf(o.f, -1 + (o.x + .5) * sz, -1 + (o.y + .5) * sz, d); RIM.forEach((r, k) => { const z = W * W + k; for (let q = 0; q < 3; q++) { p2[z * 4 + q] = p2[r * 4 + q] - d.getComponent(q) * o.drop; n2[z * 3 + q] = n2[r * 3 + q]; c2[z * 3 + q] = c2[r * 3 + q]; } p2[z * 4 + 3] = p2[r * 4 + 3]; });
  return { pos, nor, col, tex, ah, ad, p2, n2, c2 };
}
type Paint = (d: Vector3, prev: number, c: number[]) => number;
function painter(id: string): Paint {
  const b = BODY[id]; if (b.home) return (d, _p, c) => { const h = height(d, 1); if (h > 0) color(d, h, .1, c); else { const s = Math.min(1, -h / 900); c[0] = .02 - s * .012; c[1] = .1 - s * .07; c[2] = .14 - s * .07; } return h; };
  const st = TINT[id], H = st ? (d: Vector3) => b.height(d, 6) : (d: Vector3) => moonHeight(d, 5), C = st ?? moonColor, k = b.radius / 200_000 * 420, g = st ? 1 : 1.7;
  return (d, p, c) => { const h = H(d); if (b.sea && h < 0) { c[0] = .012; c[1] = .035; c[2] = .04; return h; } C(d, h, 0, c); const e = 1 + Math.max(-.5, Math.min(.6, (h - (isNaN(p) ? h : p)) / k)); for (let i = 0; i < 3; i++) c[i] = Math.min(1, c[i] * e * g); return h; };
}
/** 逐列畫一顆天體的經緯度地圖 */
export class Rows {
  readonly px: Uint8Array<ArrayBuffer>; private paint: Paint; private d = new Vector3(); private c = [0, 0, 0]; private k = new Color();
  readonly W: number; readonly H: number;
  constructor(id: string, W: number, H: number, px?: Uint8Array<ArrayBuffer>) { this.W = W; this.H = H; this.px = px ?? new Uint8Array(W * H * 4); this.paint = painter(id); }
  row(j: number) {
    const { W, H, px, d, c, k } = this, la = ((j + .5) / H - .5) * Math.PI; let prev = NaN; for (let i = 0; i < W; i++) { const lo = ((i + .5) / W - .5) * 2 * Math.PI; d.set(Math.cos(la) * Math.cos(lo), Math.sin(la), -Math.cos(la) * Math.sin(lo)); const was = prev; prev = this.paint(d, prev, c);
      // 顏色突然變了（海岸、雪線）就多取幾點平均，邊緣才不會一格一格
      { const o = (j * W + i) * 4, y = k.setRGB(c[0], c[1], c[2]).convertLinearToSRGB().g * 255; if (i && Math.abs(y - px[o - 3]) > 22 || j && Math.abs(y - px[o - W * 4 + 1]) > 22) { let r = 0, g = 0, b = 0; for (let q = 0; q < 6; q++) { const x = lo + ((q + .5) / 6 - .5) * 2.4 * Math.PI * 2 / W, z = la + ((q * 5 % 6 + .5) / 6 - .5) * 2.4 * Math.PI / H; d.set(Math.cos(z) * Math.cos(x), Math.sin(z), -Math.cos(z) * Math.sin(x)); this.paint(d, was, c); r += c[0]; g += c[1]; b += c[2]; } c[0] = r / 6; c[1] = g / 6; c[2] = b / 6; } }
      k.setRGB(c[0], c[1], c[2]).convertLinearToSRGB(); const o = (j * W + i) * 4; px[o] = k.r * 255; px[o + 1] = k.g * 255; px[o + 2] = k.b * 255; px[o + 3] = 255; }
  }
}
