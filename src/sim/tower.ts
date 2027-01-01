/** 六座燈塔的現場工作：線索 → 定位 → 操作 → 解讀 → 點亮。答案由世界種子決定，讀檔不變 */
import { Vector3 } from 'three'; import { BODY, eastOf, type Body } from './bodies.ts'; import { CLUES, spotOf, type Clue } from './clue.ts';
export interface Obs { d: [number, number, number]; /** 量到的方位（弧度，北為零、往東為正）或高度 */ v: number; t: number; how: string }
export interface Trace { obs: Obs[]; /** 定位好了 */ at: boolean; /** 解讀好了 */ read: boolean; miss: number; /** 用了哪種做法 */ way: string; dug: number[]; /** 點亮時：日期、船名、組員 */ t: number; ship: string; crew: string[]; /** 畫面上的進度 */ st: number[] }
export const newTrace = (): Trace => ({ obs: [], at: false, read: false, miss: 0, way: '', dug: [], t: -1, ship: '', crew: [], st: [] });
export interface Site { /** 出發前看的 */ gear: string; area: string; /** 沒帶那樣東西時 */ alt: string; /** 解開以後多會一件事 */ gain: string; gainText: string; act: string }
export const SITES: Record<string, Site> = {
  near: { gear: '一台探測車，或能走路的組員', area: '近月赤道以北的平原', alt: '也可以在低軌道上，相隔一段距離各收一次。', act: '收訊', gain: '訊號測向', gainText: '離燈塔 60 公里內，就看得到方向和距離。' },
  rust: { gear: '地下回音儀，加上機械臂、鑽機或組員', area: '赭原的峽谷邊', alt: '沒有回音儀，可以用腳敲地，一格一格比較。', act: '找入口', gain: '地下剖面', gainText: '在有冰的地方測量，會說出冰埋在幾公尺下。' },
  mist: { gear: '能在不同高度掃描的飛行器', area: '霧海的一座島', alt: '只有衛星也行：在軌道上隔 20 分鐘各掃一次。', act: '掃描雲下', gain: '低能見度導航', gainText: '離地 3 公里內，會顯示正下方有多斜。' },
  rime: { gear: '岩芯鑽機或長機械臂', area: '霜月南邊的冰原', alt: '組員可以用手持探頭，只是看得比較粗。', act: '選鑽點', gain: '冰下深度圖', gainText: '在有冰的地方測量，會說出冰有多厚。' },
  veil: { gear: '能浮在湖上的船或車', area: '紗月北邊的甲烷湖', alt: '也可以從岸邊的塔旁，把浮標拋進湖裡。', act: '放浮標', gain: '漂移預測', gainText: '開傘以後，會顯示風把你往哪裡吹、吹多遠。' },
  lamp: { gear: '任何能降落的船', area: '遠燈，最外面那一顆', alt: '少了前面的紀錄也沒關係，塔裡還有殘留的訊號。', act: '排回應', gain: '遠距信標', gainText: '每艘船的天線，都能傳到兩倍遠。' },
};
const H = (seed: number, k: number) => { const x = Math.sin(seed * 3.117 + k * 47.77) * 24634.6345; return x - Math.floor(x); }; export const clueOf = (id: string) => CLUES.find(c => c.id === id)!;
/** 從 a 看 b 的方位 */
export function bearing(a: Vector3, b: Vector3): number { const e = eastOf(a), n = a.clone().cross(e), d = b.clone().sub(a); return Math.atan2(d.dot(e), d.dot(n)); }
export const dist = (B: Body, a: Vector3, b: Vector3) => 2 * Math.asin(Math.min(1, a.distanceTo(b) / 2)) * B.radius;
/** 兩條方位線交在哪裡：大圓的交點，挑近的那個 */
export function cross(o: Obs, p: Obs): Vector3 | null { const G = (q: Obs) => { const a = new Vector3(...q.d), e = eastOf(a), n = a.clone().cross(e); return { a, g: a.clone().cross(e.multiplyScalar(Math.sin(q.v)).addScaledVector(n, Math.cos(q.v))).normalize() }; }, A = G(o), B = G(p), x = A.g.clone().cross(B.g); if (x.length() < 1e-5) return null; x.normalize(); return x.dot(A.a) < 0 ? x.negate() : x; }
export interface Here { d: Vector3; alt: number; /** 速度慢到算停住 */ still: boolean; orbit: boolean; t: number; /** 船上有的東西 */ echo: boolean; drill: boolean; crew: boolean; dish: boolean; wet: boolean; walk: boolean }
export interface Got { ok: boolean; say: string }
/** 現在能不能在這座塔做事；回傳按鈕上的字 */
export function can(id: string, T: Trace, h: Here): string | null {
  const c = clueOf(id), D = dist(BODY[c.body], h.d, spotOf(c)), by = D < (h.walk ? 40 : 260) && h.alt < 400;
  if (id === 'near') return !T.at ? D < 1.2e5 && (h.alt < 60_000) || h.orbit && h.alt < 200_000 ? T.obs.length ? '再收一次訊號' : '收訊' : null : by ? '比對訊號' : null;
  if (id === 'mist') return !T.at ? D < 9e5 && h.alt > 300 ? T.obs.length ? '再掃描一次' : '掃描雲下' : by ? '從頭掃描' : null : by ? '看看塔裡' : null;
  if (id === 'veil') return by ? SITES.veil.act : h.wet && D < 60_000 ? SITES.veil.act : null; return by ? SITES[id].act : null;
}
/** 收一筆觀測。夠了就把目標定下來 */
export function sense(id: string, T: Trace, h: Here, seed: number): Got {
  const c = clueOf(id), B = BODY[c.body], S = spotOf(c), D = dist(B, h.d, S), o: Obs = { d: h.d.toArray() as [number, number, number], v: 0, t: h.t, how: h.orbit ? 'orbit' : h.walk ? 'walk' : 'ship' };
  if (id === 'near') {
    o.v = bearing(h.d, S) + (H(seed, Math.round(h.d.x * 1e5)) - .5) * (h.dish ? .008 : .03); T.obs.push(o); if (T.obs.length > 6) T.obs.shift(); const deg = (o.v * 180 / Math.PI + 360) % 360, say = `每 11 秒一次的脈衝，來自方位 ${deg.toFixed(0)}°`; const wide = T.obs.some((p, i) => T.obs.slice(i + 1).some(q => { const x = angleAt(p, S) - angleAt(q, S), a = Math.abs(Math.atan2(Math.sin(x), Math.cos(x))); return a > .3 && a < 2.85; }));   // 任何兩次夾角夠大就行
    if (wide) { T.at = true; T.way = o.how === 'orbit' ? '從軌道測向' : h.walk ? '徒步測向' : '開車測向'; return { ok: true, say: `${say}。兩條線交會了，目標標在星圖上` }; } if (T.obs.length > 1) { const w = (o.v + Math.PI / 2) * 180 / Math.PI; return { ok: false, say: `${say}。兩次方向太接近，往 ${((w + 360) % 360).toFixed(0)}° 走 ${Math.max(.3, D * .4 / 1000).toFixed(1)} 公里再收一次` }; } return { ok: false, say: `${say}。換個地方再收一次，兩條線交會處就是它` };
  }
  if (id === 'mist') { o.v = h.alt; T.obs.push(o); if (T.obs.length > 4) T.obs.shift(); const p = T.obs.slice(0, -1).find(p => Math.max(p.v, h.alt) / Math.max(100, Math.min(p.v, h.alt)) > 2.2 || Math.abs(p.t - h.t) >= 1200); return p ? { ok: true, say: '兩次掃描可以疊起來比較了' } : { ok: false, say: T.obs.length > 1 ? '兩次太像了。換一個高度，或等 20 分鐘再掃' : '第一次掃描完成。換一個高度，或等 20 分鐘再掃一次' }; }
  return { ok: true, say: '' };
}
const angleAt = (o: Obs, S: Vector3) => bearing(S, new Vector3(...o.d)); export const twoScans = (T: Trace) => T.obs.some((a, i) => T.obs.slice(i + 1).some(b => Math.max(a.v, b.v) / Math.max(100, Math.min(a.v, b.v)) > 2.2 || Math.abs(a.t - b.t) >= 1200));
/** 目前要去的地方：定位好的塔，或已經會測向 */
export const targetOf = (id: string, T: Trace | undefined): Vector3 | null => T?.at ? spotOf(clueOf(id)) : null;
// ——— 解讀的題目 ———
export const waves = (seed: number) => { const a = Math.floor(H(seed, 1) * 3); return [0, 1, 2].map(i => ({ period: i === a ? 11 : [7, 9.2, 13.5, 16][Math.floor(H(seed, 9 + i) * 4)], double: i !== a && H(seed, 20 + i) > .5, ok: i === a })); };
export const SOIL = 9; export const holeOf = (seed: number) => 1 + Math.floor(H(seed, 2) * 7);
/** 第 i 格的回音：空腔讓聲音晚回來 */
export const echoAt = (seed: number, i: number) => { const h = holeOf(seed), d = Math.abs(i - h); return { depth: 6 + 3 * H(seed, 30 + i) + (d === 0 ? 6 : d === 1 ? 2.2 : 0), hollow: d === 0 ? 1 : d === 1 ? .35 : .05 + .1 * H(seed, 50 + i) }; };
export const blips = (seed: number) => { const a = Math.floor(H(seed, 3) * 5), w = [.12 + .08 * H(seed, 4), -.09 + .16 * H(seed, 5)]; return Array.from({ length: 5 }, (_, i) => { const x = .16 + .17 * i + .05 * (H(seed, 60 + i) - .5), y = .2 + .6 * H(seed, 70 + i); return { a: [x, y], b: i === a ? [x, y] : [x + w[0] * (.8 + .4 * H(seed, 80 + i)), y + w[1] * (.8 + .4 * H(seed, 90 + i))], ok: i === a }; }); };
export const ICES = 6; export const iceAt = (seed: number, i: number) => { const a = Math.floor(H(seed, 6) * ICES); return { thick: i === a ? 9 + 3 * H(seed, 100) : 16 + 40 * H(seed, 100 + i), crack: i !== a && (i % 2 === 0 || H(seed, 110 + i) > .6), ok: i === a }; };
/** 冰下的路：7 欄 9 列，true 是冰柱。一定走得到 */
export function cave(seed: number) { const W = 7, L = 9, g = Array.from({ length: L }, () => Array<boolean>(W).fill(true)); let x = 3; g[0][x] = false; for (let y = 1; y < L; y++) { g[y][x] = false; if (y % 2 === 0 && y < L - 1) { const to = Math.floor(H(seed, 120 + y) * W), s = Math.sign(to - x); while (x !== to) { x += s; g[y][x] = false; } } } for (let y = 1; y < L; y++) for (let i = 0; i < W; i++) if (H(seed, 200 + y * 9 + i) > .72) g[y][i] = false; return { g, W, L, end: [x, L - 1] as [number, number] }; }
/** 浮標會漂：每格代表 100 公尺，放下去 n 步後停住 */
export const drift = (seed: number) => { const a = Math.floor(H(seed, 7) * 8); return { v: [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]][a] as [number, number], n: 2 }; };
export const REPLY = ['呼叫', '空白 11 秒', '回答', '空白 11 秒', '名字'];
/** 前面每座塔的紀錄，都補上一塊提示 */
export const PIECES: [string, string][] = [['near', '一聲以後，是十一秒的空白。'], ['rust', '先呼叫，對方才知道有誰在。'], ['mist', '空白不是沒聲音，是在等。'], ['rime', '等過以後，才輪到回答。'], ['veil', '最後留下名字，下一隻貓才知道是誰。']];
export { type Clue };
