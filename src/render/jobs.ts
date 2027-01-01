/** 背景執行緒：地形塊和星球地圖在這裡算，主畫面不用停下來等。開不起來時退回主執行緒 */
import Work from './jobs.worker.ts?worker&inline'; import type { TileData, TileJob } from '../sim/tiles.ts';
let ws: Worker[] | null = null, tried = false, seq = 0, turn = 0; const wait = new Map<number, (d: never) => void>();
function pool() {
  if (tried) return ws; tried = true;
  try {
    ws = []; for (let i = (c => c >= 8 ? 4 : c >= 6 ? 3 : 2)(navigator.hardwareConcurrency || 4); i > 0; i--) ws.push(new Work()); const fail = () => { ws?.forEach(w => w.terminate()); ws = null; wait.clear(); };
    for (const w of ws) { w.onmessage = (e: MessageEvent<{ n: number; d: never }>) => { const f = wait.get(e.data.n); wait.delete(e.data.n); f?.(e.data.d); }; w.onerror = e => { console.warn('背景執行緒停用，改在主執行緒計算', e.message); fail(); }; w.onmessageerror = fail; }
  } catch { ws?.forEach(w => w.terminate()); ws = null; }
  return ws;
}
export const able = () => !!pool();
/** 同時在算的地形塊上限 */ export const width = () => (pool()?.length ?? 1) - 1;
/** 第一條專門畫地圖，其餘的算地形 */
export function tile(o: TileJob, done: (d: TileData) => void) { const p = pool()!, n = ++seq; wait.set(n, done as (d: never) => void); p[1 + turn++ % (p.length - 1)].postMessage({ n, tile: o }); }
export function rows(id: string, W: number, H: number, from: number, to: number, done: (d: Uint8Array) => void) { const n = ++seq; wait.set(n, done as (d: never) => void); pool()![0].postMessage({ n, map: { id, W, H, from, to } }); }
