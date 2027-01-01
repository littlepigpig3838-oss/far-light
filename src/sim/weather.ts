/** 天氣：由世界種子、天體、地點和日期算出來。預報、風、發電、視距都看同一份，讀檔也一樣 */
import { Vector3 } from 'three'; import { DAY, type Body } from './bodies.ts';
export interface Air { /** 東、北向風速 m/s */ e: number; n: number; /** 陽光剩幾成 */ sun: number; /** 看得多遠（公尺） */ view: number; name: string; level: 0 | 1 | 2 | 3; tip: string; rain: number; dust: number }
const CLEAR: Air = { e: 0, n: 0, sun: 1, view: 1e9, name: '沒有空氣', level: 0, tip: '', rain: 0, dust: 0 };
const h = (s: number, k: number) => { const x = Math.sin(s * 12.9898 + k * 78.233) * 43758.5453; return x - Math.floor(x); }, ease = (x: number) => x * x * (3 - 2 * x), ss = (a: number, b: number, x: number) => ease(Math.max(0, Math.min(1, (x - a) / (b - a))));
/** 慢慢變的亂數：每 P 秒一個新值，中間平滑接起來；地點差很遠就不同 */
function slow(seed: number, k: number, d: Vector3, t: number, P: number) { const u = t / P + 1.7 * d.x + 1.3 * d.y + 1.9 * d.z + h(seed, k) * 9, i = Math.floor(u), a = h(seed + i, k + 3), b = h(seed + i + 1, k + 3); return a + (b - a) * ease(u - i); }
const PER: Record<string, number> = { home: 1.4, rust: 9, mist: 3, veil: 6, moss: 2.5 };
/** env：0 關閉額外影響、1 標準、2 進階。calm：新手頭幾次飛行一定是好天氣 */
export function airAt(B: Body, d: Vector3, t: number, seed: number, calm = false): Air {
  if (!B.atm) return CLEAR; const P = (PER[B.id] ?? 4) * DAY, k0 = slow(seed, B.id.length * 7 + B.id.charCodeAt(0), d, t, P), k = calm ? k0 * .3 : k0, a = slow(seed, 5, d, t, P * 1.7) * 6.283 * 1.5, W = (v: number) => ({ e: Math.cos(a) * v, n: Math.sin(a) * v });
  if (B.id === 'rust') { const q = ss(.6, .9, k); return { ...W(3 + 22 * q), sun: 1 - .82 * q, view: q > .02 ? 40_000 * (1 - q) ** 2 + 260 : 1e9, name: q > .7 ? '沙塵暴' : q > .15 ? '揚沙' : '晴朗', level: q > .7 ? 3 : q > .15 ? 2 : 0, tip: q > .15 ? '太陽能板幾乎沒電，先充飽電池，等沙塵過去再上路。' : '', rain: 0, dust: q }; }
  if (B.id === 'mist') return { ...W(5 + 9 * k), sun: .45 - .2 * k, view: 1500 - 900 * k, name: k > .75 ? '濃霧' : '雲霧', level: k > .75 ? 2 : 1, tip: '看不見地面，靠雷達高度降落。', rain: ss(.7, .95, k) * .5, dust: 0 };
  if (B.id === 'veil') return { ...W(.6 + 2.6 * k), sun: .7, view: 9000 - 5000 * k, name: k > .8 ? '甲烷細雨' : '薄霾', level: k > .8 ? 1 : 0, tip: k > .6 ? '湖面有風，船會慢慢漂。' : '', rain: ss(.75, .95, k) * .6, dust: 0 };
  if (!B.home) return { ...W(1 + 6 * k), sun: 1 - .3 * ss(.6, .9, k), view: 1e9, name: k > .7 ? '有風' : '平靜', level: k > .7 ? 1 : 0, tip: '', rain: 0, dust: 0 };
  const c = ss(.5, .8, k), r = ss(.68, .9, k), g = ss(.86, .98, k), v = 1.5 + 5 * k + 9 * g; return { ...W(v), sun: 1 - .55 * c - .25 * g, view: r > .02 ? 26_000 * (1 - r) + 3500 : 1e9, name: g > .5 ? '雷雨' : r > .3 ? '下雨' : c > .5 ? '多雲' : k < .25 ? '晴朗' : '晴時多雲', level: g > .5 ? 3 : r > .3 ? 2 : v > 5 ? 1 : 0, tip: g > .5 ? '風大，氣球和降落傘會被吹得很遠。等天氣轉好再飛。' : r > .3 ? '降落傘會往下風處漂。' : '', rain: r, dust: 0 };
}
export const speed = (a: Air) => Math.hypot(a.e, a.n), WIND = (a: Air) => { const v = speed(a); if (v < .8) return '無風'; const from = (Math.atan2(-a.e, -a.n) * 180 / Math.PI + 382.5) % 360; return `${['北', '東北', '東', '東南', '南', '西南', '西', '西北'][Math.floor(from / 45) % 8]}風 ${v.toFixed(0)} m/s`; };
/** 風向量（天體固定座標） */
export function windVec(a: Air, d: Vector3, k: number, out = new Vector3()) { const e = new Vector3(0, 1, 0).cross(d); if (e.lengthSq() < 1e-8) return out.set(0, 0, 0); e.normalize(); return out.copy(d).cross(e).multiplyScalar(a.n * k).addScaledVector(e, a.e * k); }
/** 接下來幾天：每天看中午；第一個適合出發的時間 */
export const forecast = (B: Body, d: Vector3, t: number, seed: number, calm = false, days = 4) => Array.from({ length: days }, (_, i) => airAt(B, d, t + i * DAY, seed, calm));
/** 接下來哪一天早上適合出發（發射都在早上） */
export function clearDay(B: Body, d: Vector3, t: number, seed: number, calm = false): number | null { const t0 = Math.ceil(t / DAY - 1e-6) * DAY; for (let i = 0; i < 20; i++) if (airAt(B, d, t0 + i * DAY, seed, calm).level < 2) return t0 + i * DAY; return null; }
export function clearAt(B: Body, d: Vector3, t: number, seed: number, calm = false): number | null { for (let i = 0; i < 160; i++) if (airAt(B, d, t + i * DAY / 8, seed, calm).level < 2) return t + i * DAY / 8; return null; }
