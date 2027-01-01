/** 相簿：圖片放在瀏覽器的圖片庫，主存檔只記文字。圖片庫不能用時照樣能拍、能下載 */
export interface Shot { id: string; /** 遊戲時間 */ t: number; body: string; place: string; ship: string; /** 設計指紋 */ plan: string; crew: string[]; ev: string; cap: string; auto: boolean; rep?: boolean }
const DB = 'far-light-photos', MAX = 240; export const ROOM = MAX;
/** 匯進來的檔案可能缺欄位：文字一律轉成文字 */
const words = (q: Shot) => { const t = (x: unknown) => typeof x === 'string' ? x : x === undefined || x === null ? '' : String(x); return { body: t(q.body), place: t(q.place), ship: t(q.ship), plan: t(q.plan), ev: t(q.ev), cap: t(q.cap), auto: !!q.auto }; };
export class Album {
  ok = true; why = ''; thumbs = new Map<string, string>(); private mem = new Map<string, Blob>(); private db: Promise<IDBDatabase | null>;
  constructor() { this.db = new Promise(r => { try { const q = indexedDB.open(DB, 1); q.onupgradeneeded = () => { q.result.createObjectStore('full'); q.result.createObjectStore('thumb'); }; q.onsuccess = () => r(q.result); q.onerror = () => { this.off('這台瀏覽器不能存圖片'); r(null); }; } catch { this.off('這台瀏覽器不能存圖片'); r(null); } }); }
  private off(w: string) { this.ok = false; this.why = w; }
  private async run<R>(mode: IDBTransactionMode, f: (full: IDBObjectStore, th: IDBObjectStore) => IDBRequest<R> | void): Promise<R | null> { const d = await this.db; if (!d) return null; return new Promise((r, x) => { try { const t = d.transaction(['full', 'thumb'], mode), q = f(t.objectStore('full'), t.objectStore('thumb')); t.oncomplete = () => r(q ? q.result : null); t.onerror = t.onabort = () => x(t.error); } catch (e) { x(e); } }); }
  /** 存一張；空間不夠回傳 false，不影響遊戲存檔 */
  async put(id: string, full: Blob, thumb: string): Promise<boolean> { this.thumbs.set(id, thumb); try { if (!(await this.db)) { this.mem.set(id, full); return false; } await this.run('readwrite', (a, b) => { a.put(full, id); b.put(thumb, id); }); return true; } catch { this.off('圖片空間滿了，暫停自動留影。可以匯出或刪掉一些照片'); this.mem.set(id, full); return false; } }
  async load(ids: string[]) { try { const d = await this.db; if (!d) return; await Promise.all(ids.filter(i => !this.thumbs.has(i)).map(async i => { const s = await this.run<string>('readonly', (_, b) => b.get(i) as IDBRequest<string>); if (s) this.thumbs.set(i, s); })); } catch { /* 沒有就顯示缺圖 */ } }
  async full(id: string): Promise<Blob | null> { if (this.mem.has(id)) return this.mem.get(id)!; try { return await this.run<Blob>('readonly', a => a.get(id) as IDBRequest<Blob>); } catch { return null; } }
  async drop(id: string) { this.thumbs.delete(id); this.mem.delete(id); try { if (!(await this.db)) return; await this.run('readwrite', (a, b) => { a.delete(id); b.delete(id); }); this.ok = true; this.why = ''; } catch { /* */ } }
  async clear() { this.thumbs.clear(); this.mem.clear(); try { if (!(await this.db)) return; await this.run('readwrite', (a, b) => { a.clear(); b.clear(); }); this.ok = true; this.why = ''; } catch { /* */ } }
  async room(): Promise<string> { try { const e = await navigator.storage?.estimate?.(); return e?.usage !== undefined && e.quota ? `已用 ${(e.usage / 1e6).toFixed(0)} MB，還有 ${Math.max(0, (e.quota - e.usage) / 1e6).toFixed(0)} MB` : ''; } catch { return ''; } }
  /** 整本相簿打包成一個檔，換電腦可以再放回來。找不到原圖的只留文字；miss：有幾張 */
  async pack(list: Shot[]): Promise<{ file: Blob; miss: number }> { const out: { s: Shot; img: string }[] = []; let miss = 0; for (const s of list) { const b = await this.full(s.id); if (!b) miss++; out.push({ s, img: b ? await dataUrl(b) : '' }); } return { file: new Blob([JSON.stringify({ kind: 'far-light-album', list: out })], { type: 'application/json' }), miss }; }
  /** 放回相簿。had：已經在相簿裡的照片。重複的跳過、缺圖的補上，總數不超過上限 */
  async unpack(text: string, had: Shot[]): Promise<{ add: Shot[]; fix: number; same: number; full: number }> {
    const o = JSON.parse(text) as { kind: string; list: { s: Shot; img: string }[] }; if (o?.kind !== 'far-light-album' || !Array.isArray(o.list)) throw new Error('kind'); const seen = new Set<string>(), have = new Set(had.map(p => p.id)), r = { add: [] as Shot[], fix: 0, same: 0, full: 0 };
    for (const x of o.list) { const q = x?.s, img = x?.img ?? '', pic = /^data:image\/(jpeg|png);base64,/.test(img); if (typeof q?.id !== 'string' || !/^[\w-]+$/.test(q.id) || !pic && img) continue; if (seen.has(q.id)) { r.same++; continue; } seen.add(q.id);
      const old = have.has(q.id); if (old && (!pic || await this.full(q.id))) { r.same++; continue; } if (!old && had.length + r.add.length >= MAX) { r.full++; continue; }
      const was = this.thumbs.get(q.id), undo = () => { this.mem.delete(q.id); if (was === undefined) this.thumbs.delete(q.id); else this.thumbs.set(q.id, was); }; if (pic) try { const b = await (await fetch(img)).blob(); if (!(await this.put(q.id, b, await small(b)))) { undo(); r.full++; continue; } } catch { undo(); continue; } if (old) r.fix++; else r.add.push({ ...q, ...words(q), t: +q.t || 0, crew: Array.isArray(q.crew) ? q.crew.map(String) : [] }); }
    return r;
  }
}
export const dataUrl = (b: Blob) => new Promise<string>((r, x) => { const f = new FileReader(); f.onload = () => r(f.result as string); f.onerror = () => x(f.error); f.readAsDataURL(b); });
export async function small(b: Blob): Promise<string> { const i = await createImageBitmap(b), c = document.createElement('canvas'); c.width = 360; c.height = Math.round(360 * i.height / i.width); c.getContext('2d')!.drawImage(i, 0, 0, c.width, c.height); i.close(); return c.toDataURL('image/jpeg', .72); }
/** 把畫布拷出來，加上時間地點，存成圖 */
export function grab(src: HTMLCanvasElement, stamp: string[] | null): { c: HTMLCanvasElement; thumb: string } { const k = Math.min(1, 1920 / src.width), c = document.createElement('canvas'); c.width = Math.round(src.width * k); c.height = Math.round(src.height * k); const g = c.getContext('2d')!; g.drawImage(src, 0, 0, c.width, c.height); if (stamp) { const f = c.height / 40; g.font = `500 ${f}px "Microsoft JhengHei",sans-serif`; g.textBaseline = 'bottom'; g.shadowColor = '#000a'; g.shadowBlur = f * .4; g.fillStyle = '#efe6d2'; stamp.forEach((s, i) => g.fillText(s, f * 1.4, c.height - f * 1.2 - (stamp.length - 1 - i) * f * 1.5)); } const t = document.createElement('canvas'); t.width = 360; t.height = Math.round(360 * c.height / c.width); t.getContext('2d')!.drawImage(c, 0, 0, t.width, t.height); return { c, thumb: t.toDataURL('image/jpeg', .72) }; }
export const save = (b: Blob, name: string) => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000); };
