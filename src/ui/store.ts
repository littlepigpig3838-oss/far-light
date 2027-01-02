/**
 * 存檔檔案。遊戲照舊讀寫 localStorage，這裡把它同步成資料夾裡的一個檔案：
 * 打開時檔案說了算；只有「上次沒寫完」才用瀏覽器裡較新的那份；兩邊對不上時先另存備份，不直接蓋掉。
 */
import type { Mode } from './start.ts'; import { canKeep } from './safe.ts'; import { Career, dateOf } from '../sim/career.ts'; import { unpack } from '../sim/fleet.ts';
type Perm = 'granted' | 'denied' | 'prompt'; type Dir = FileSystemDirectoryHandle & { queryPermission?(o: object): Promise<Perm>; requestPermission?(o: object): Promise<Perm> };
type Pack = { app: 'far-light'; mode: Mode; stamp: number; saved: string; data: Record<string, string> };
const A = 'far-light-1', C = 'far-light-crafts', META = A + '-file-', NAME: Record<Mode, string> = { career: '遠方有光-生涯存檔', free: '遠方有光-自由存檔' };
/** 存檔專用的副檔名 */ export const EXT = '.farlight';
const TITLE: Record<Mode, string> = { career: A + '-title-career', free: A + '-title-free' };
/** 載具廠和機庫的設計圖 */ const yards = (k: string) => ['-sat', '-sat-now2', '-air', '-air-now2'].map(x => k + x);
/** 前三個的順序有意義：主進度、艦隊、設計圖。最後一個是玩家取的名字 */
export const KEYS: Record<Mode, string[]> = { career: [A + '-career', A + '-career-fleet', C + '-career', C + '-career-now2', C + '-career-v3', ...yards(C + '-career'), TITLE.career], free: [A, A + '-fleet', C, C + '-now2', C + '-v3', ...yards(C), TITLE.free] };
const pick = () => (window as unknown as { showDirectoryPicker?: (o: object) => Promise<Dir> }).showDirectoryPicker, raw = Storage.prototype.setItem;
const get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } }, put = (k: string, v: string) => { try { if (canKeep) raw.call(localStorage, k, v); else localStorage.setItem(k, v); return true; } catch { return false; } };
const meta = (m: Mode): { w: number; d: number } => { try { return { w: 0, d: 0, ...JSON.parse(get(META + m) ?? '{}') }; } catch { return { w: 0, d: 0 }; } };
export const canFile = () => !!pick();
let dir: Dir | null = null, live: Mode | null = null, timer = 0, chain: Promise<unknown> = Promise.resolve(), failed = false;
export const folder = () => dir?.name ?? '';
/** 寫入失敗或恢復時通知遊戲 */ export const hooks = { say: (_: string) => {} };

// ——— 記住選過的資料夾 ———
const db = () => new Promise<IDBDatabase>((ok, no) => { const r = indexedDB.open('far-light-file', 1); r.onupgradeneeded = () => r.result.createObjectStore('h'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const tx = async <T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>) => { const d = await db(); try { return await new Promise<T>((ok, no) => { const r = f(d.transaction('h', mode).objectStore('h')); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); } finally { d.close(); } };
export async function recall() { try { dir = (await tx<Dir | undefined>('readonly', s => s.get('dir') as IDBRequest<Dir | undefined>)) ?? null; } catch { dir = null; } return dir; }
export async function forget() { dir = null; try { await tx('readwrite', s => s.delete('dir')); } catch { /* */ } }
/** 請玩家選資料夾。取消回傳 'cancel'，瀏覽器不允許回傳 'no' */
export async function link(): Promise<'ok' | 'cancel' | 'no'> { try { const d = await pick()!({ id: 'far-light', mode: 'readwrite', startIn: 'documents' }); dir = d; try { await tx('readwrite', s => s.put(d, 'dir')); } catch { /* 記不住，下次再選 */ } return 'ok'; } catch (e) { return (e as Error).name === 'AbortError' ? 'cancel' : 'no'; } }
export async function allowed(ask: boolean): Promise<boolean> { if (!dir) return false; if (!dir.queryPermission) return true; const o = { mode: 'readwrite' }; try { return await dir.queryPermission(o) === 'granted' || ask && await dir.requestPermission!(o) === 'granted'; } catch { return false; } }

// ——— 寫入：主進度和艦隊一起成功，不然就一起退回 ———
/** at：最後成功寫進瀏覽器；file：最後成功寫進檔案；bad：現在寫不進去 */ export const state = { at: 0, file: 0, bad: false }; let held: Record<string, string> = {};
/** 有內容還沒寫進檔案。瀏覽器滿到連記號都寫不下時，只剩這裡記得 */ const dirty = new Set<Mode>(), owed = (m: Mode) => dirty.has(m) || !!meta(m).d;
/** 清掉一種模式的進度，連同還沒放進瀏覽器的那份 */ const clear = (m: Mode) => { for (const k of KEYS[m]) { localStorage.removeItem(k); delete held[k]; } dirty.delete(m); };
export function commit(e: Record<string, string>): boolean {
  const old: [string, string | null][] = []; try { for (const k in e) { const w = get(k); if (w === e[k]) continue; old.push([k, w]); localStorage.setItem(k, e[k]); } } catch { for (const [k, w] of old.reverse()) /* 倒著退，每一步都是剛才放得下的樣子 */ if (w === null) localStorage.removeItem(k); else put(k, w); held = { ...held, ...e }; if (live && dir) { dirty.add(live); put(META + live, JSON.stringify({ ...meta(live), d: 1 })); if (!timer) timer = window.setTimeout(flush, 1500); } /* 瀏覽器放不下，檔案還是照寫 */ if (!state.bad) { state.bad = true; hooks.say('存不進去：瀏覽器的空間不夠或不准寫入。請按「存檔」再按「下載目前進度」'); } return false; }
  state.at = Date.now(); held = {}; if (state.bad) { state.bad = false; hooks.say('存檔恢復正常了'); } return true;
}
const hm = (t: number) => { const d = new Date(t); return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`; };
/** 給玩家看的一行：存在哪、什麼時候存的 */
export function status(): string {
  if (state.bad) return `存不進去${state.at ? `，最後成功是 ${hm(state.at)}` : ''}。請下載備份`; if (!canKeep) return '瀏覽器不准存檔，關掉就會消失。請下載備份'; if (!state.at) return '這次還沒有存過';
  return dir && live ? failed || !state.file ? `檔案還沒寫進去，先存在瀏覽器（${hm(state.at)}）` : `已存到「${dir.name}」（${hm(state.file)}）` : `已存在瀏覽器（${hm(state.at)}）`;
}
// ——— 檔案內容 ———
const gather = (m: Mode): Record<string, string> => Object.fromEntries(KEYS[m].map(k => [k, held[k] ?? get(k)]).filter((x): x is [string, string] => x[1] !== null));
/** 真的把內容讀一遍。bad：不能用的原因；lost：讀不出來、會略過的載具；line：這份進度的摘要 */
export function inspect(m: Mode, d: Record<string, string>): { bad: string; lost: string[]; line: string } {
  const [main, fleet, crafts] = KEYS[m], no = (bad: string) => ({ bad, lost: [], line: '' }), lost: string[] = []; let line = '沒有主要進度，讀了會從頭開始', n = 0;
  if (typeof d[main] === 'string') { try { const o = JSON.parse(d[main]); if (!o || typeof o !== 'object' || !o.know) return no('主要進度不完整'); const w = JSON.parse(o.know); if (!w || typeof w !== 'object' || !Number.isFinite(w.t ?? 0) || typeof w.map !== 'string') return no('星圖紀錄讀不懂'); if (m === 'career') { if (!o.career) return no('少了生涯紀錄'); const c = JSON.parse(o.career); if (!c || !Number.isFinite(c.funds)) return no('生涯紀錄讀不懂'); Career.load(o.career); line = `${dateOf(w.t ?? 0)}，發射 ${c.launches ?? 0} 次`; } else line = '自由模式的進度'; } catch { return no('主要進度讀不懂'); } }
  else if (d[fleet] && d[fleet] !== '[]') return no('少了主要進度');
  if (typeof d[fleet] === 'string') { let L: unknown; try { L = JSON.parse(d[fleet]); } catch { return no('載具資料讀不懂'); } if (!Array.isArray(L)) return no('載具資料讀不懂'); for (const q of L) { try { const v = unpack(q); if (![...v.r.toArray(), v.mass].every(Number.isFinite)) throw 0; n++; } catch { lost.push(String((q as { name?: string } | null)?.name ?? '沒有名字的載具')); } } }
  if (typeof d[crafts] === 'string') try { const o = JSON.parse(d[crafts]); if (!o || typeof o !== 'object' || Array.isArray(o)) throw 0; } catch { return no('設計圖讀不懂'); }
  return { bad: '', lost, line: `${line}，載具 ${n} 艘` };
}
const wrap = (m: Mode, stamp: number): Pack => ({ app: 'far-light', mode: m, stamp, saved: new Date(stamp).toLocaleString('zh-TW'), data: gather(m) });
export function parse(t: string): Pack | null { try { const o = JSON.parse(t) as Pack; return o?.app === 'far-light' && (o.mode === 'career' || o.mode === 'free') && Number.isFinite(o.stamp) && !!o.data && typeof o.data === 'object' ? { ...o, saved: typeof o.saved === 'string' ? o.saved : '' } : null; } catch { return null; } }
async function write(name: string, text: string) { const h = await dir!.getFileHandle(name, { create: true }), w = await h.createWritable(); try { await w.write(text); await w.close(); } catch (e) { try { await w.abort(); } catch { /* */ } throw e; } }
const clock = () => { const d = new Date(), p = (n: number) => String(n).padStart(2, '0'); return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`; };
/** 把檔案內容放進瀏覽器；放不下就還原 */
function load(o: Pack): boolean { const m = o.mode, old = Object.fromEntries(KEYS[m].map(k => [k, get(k)]).filter((x): x is [string, string] => x[1] !== null)); /* 退回時只放原本就在瀏覽器裡的，一定放得下 */ for (const k of KEYS[m]) localStorage.removeItem(k); for (const k of KEYS[m]) if (typeof o.data[k] === 'string' && !put(k, o.data[k])) { for (const q of KEYS[m]) localStorage.removeItem(q); for (const q in old) put(q, old[q]); return false; } for (const k of KEYS[m]) delete held[k]; dirty.delete(m); return true; }
async function push(m: Mode) {   // 寫完才清掉「沒寫完」的記號：途中關掉分頁，下次就會用瀏覽器裡較新的那份
  const stamp = Math.max(Date.now(), meta(m).w + 1), p = wrap(m, stamp), was = JSON.stringify(p.data); put(META + m, JSON.stringify({ w: meta(m).w, d: 1 }));
  await write(NAME[m] + EXT, JSON.stringify(p)); const same = JSON.stringify(gather(m)) === was; if (same) dirty.delete(m); else dirty.add(m); put(META + m, JSON.stringify({ w: stamp, d: same ? 0 : 1 })); state.file = Date.now();
}

const read = async (n: string) => (await (await dir!.getFileHandle(n)).getFile()).text();
const erase = (n: string) => (dir as unknown as { removeEntry(n: string): Promise<void> }).removeEntry(n);
/** 舊的 .json 換成專用副檔名：新檔寫好、讀回來沒問題，才收掉舊檔 */
async function moveOld(m: Mode) { await push(m); const o = parse(await read(NAME[m] + EXT)); if (o && !inspect(m, o.data).bad) try { await erase(NAME[m] + '.json'); } catch { /* 留著也沒關係，之後只看新檔 */ } }

/** 開始玩之前：讀檔案，和瀏覽器裡的對一對。回傳要告訴玩家的話 */
export async function open(m: Mode): Promise<string> {
  let text = '', say = '', was = false; try { try { text = await read(NAME[m] + EXT); } catch (e) { if ((e as Error).name !== 'NotFoundError') throw e; text = await read(NAME[m] + '.json'); was = true; } } catch (e) { if ((e as Error).name !== 'NotFoundError') throw e; for await (const _ of (dir as unknown as { keys(): AsyncIterable<string> }).keys()) break; }   // 沒有檔案和沒有資料夾要分清楚：列得出內容才算資料夾還在
  const mine = gather(m), has = Object.keys(mine).length > 0, t = meta(m), o0 = text.trim() ? parse(text) : null, o = o0 && o0.mode === m && !inspect(m, o0.data).bad ? o0 : null;
  if (text.trim() && !o) { const n = `${NAME[m]}-讀不懂-${clock()}${EXT}`; await write(n, text); say = `存檔檔案讀不懂，已另存成「${n}」，改用瀏覽器裡的進度。`; }
  else if (o && !(o.stamp === t.w && owed(m))) {
    if (has && KEYS[m].some(k => (mine[k] ?? null) !== (o.data[k] ?? null)) && o.stamp !== t.w) { const n = `${NAME[m]}-瀏覽器備份-${clock()}${EXT}`; await write(n, JSON.stringify(wrap(m, Date.now()))); say = `讀取了檔案裡的進度，瀏覽器原本那份另存成「${n}」。`; }
    if (!load(o)) throw new Error('瀏覽器空間不足'); put(META + m, JSON.stringify({ w: o.stamp, d: 0 })); if (was) await moveOld(m); live = m; state.file = o.stamp; return say;
  }
  await (was ? moveOld(m) : push(m)); live = m; return say;
}
/** 立刻把還沒寫的寫進檔案 */
export function flush() { clearTimeout(timer); timer = 0; const m = live; if (!m || !dir || !owed(m)) return chain; return chain = chain.then(async () => { if (!owed(m)) return; try { await push(m); if (failed) { failed = false; hooks.say('存檔檔案恢復寫入了'); } } catch { if (!failed) hooks.say('存檔檔案寫不進去，進度先留在瀏覽器裡'); failed = true; } }); }
// 遊戲每次寫存檔，都記下「有新內容」，稍後一起寫進檔案
Storage.prototype.setItem = function (k: string, v: string) { const m = this === localStorage && (['career', 'free'] as Mode[]).find(q => KEYS[q].includes(k)), same = m && this.getItem(k) === String(v); raw.call(this, k, v); if (!m || same) return; const t = meta(m); if (!t.d) put(META + m, JSON.stringify({ ...t, d: 1 })); if (m === live && dir && !timer) timer = window.setTimeout(flush, 1500); };

// ——— 重新開始生涯 ———
const OLD = A + '-old-career';
/** 有沒有可以復原的上一個生涯 */ export const hasOld = () => { const o = parse(get(OLD) ?? ''); return !!o && o.mode === 'career'; };
/** 和檔案對齊到最新，做完 f 再寫回檔案。沒有資料夾時只動瀏覽器裡的 */
/* safe：先留住目前這份。要等檔案讀進來才留，不然留到的是瀏覽器裡的舊進度 */
async function swap(f: () => void | Promise<void>, m: Mode = 'career', safe = false) { const was = live; await flush(); try { if (dir) { await open(m); live = null; } if (safe) await stash(m); await f(); if (dir) await push(m); } catch (e) { live = was; throw e; } }
/** 備份目前的生涯再清空。備份不成功就不清。回傳備份檔名（沒有資料夾時是空字串） */
export async function restart(): Promise<string> {
  let name = ''; await swap(async () => {
    const text = JSON.stringify(wrap('career', Date.now())); if (dir) { name = `${NAME.career}-重新開始前-${clock()}${EXT}`; await write(name, text); }
    const was = get(OLD), kept = put(OLD, text); if (!kept && !dir) throw new Error('瀏覽器空間不足，沒辦法備份'); if (!kept && was) { await write(`${NAME.career}-更早的備份-${clock()}${EXT}`, was); localStorage.removeItem(OLD); }   // 放不下就都放進資料夾，更早的那份也不丟
    clear('career');
  }); return name;
}
/** 換回上一個生涯；現在這個會變成可以復原的那份，所以按錯還能再換回來 */
export async function undo() { await swap(() => { const o = parse(get(OLD) ?? ''); if (!o || o.mode !== 'career') throw new Error('找不到備份'); const now = Object.keys(gather('career')).length ? JSON.stringify(wrap('career', Date.now())) : ''; const was = get(OLD)!; if (now && !put(OLD, now)) throw new Error('瀏覽器空間不足'); if (!load(o)) { put(OLD, was); throw new Error('瀏覽器空間不足'); } if (!now) localStorage.removeItem(OLD); }); }

/** 刪掉這個瀏覽器和存檔資料夾裡的兩份進度，連自動備份一起。不能復原 */
export async function wipe() {
  clearTimeout(timer); timer = 0; await chain; live = null; for (const x of await slots()) await drop(x); if (dir) for (const m of ['career', 'free'] as Mode[]) for (const x of [EXT, '.json']) try { await erase(NAME[m] + x); } catch (e) { if ((e as Error).name !== 'NotFoundError') throw e; }
  for (const m of ['career', 'free'] as Mode[]) for (const k of [...KEYS[m].flatMap(k => [k, k + '-bad']), META + m, `${A}-bad-${m}`, ...[0, 1, 2].map(i => SNAP(m, i))]) localStorage.removeItem(k); localStorage.removeItem(OLD); held = {}; dirty.clear(); state.at = state.file = 0; state.bad = false;
  try { indexedDB.deleteDatabase('far-light-photos'); } catch { /* 沒有相簿 */ }   // 會失敗的都過了才刪相簿
}

// ——— 瀏覽器不支援直接寫檔時：手動匯出、匯入 ———
export function give(name: string, text: string) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], { type: 'application/octet-stream' })); a.download = name + EXT; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
/** 目前這份進度的名字 */ export const title = (m: Mode) => get(TITLE[m]) ?? '';
/** 改這份進度的名字。它名下的存檔跟著改名；別的存檔已經用了這個名字就不准 */
export async function setTitle(m: Mode, t: string, only = false): Promise<string> {
  const n = clean(t), was = title(m); if (n === was || only || !n) return tag(m, n, only); const L = await slots(), own = was ? L.find(s => s.name === was && s.mode === m && !s.bad) : undefined, hit = L.find(s => s.name.toLowerCase() === n.toLowerCase());
  if (hit && hit !== own) throw new Error('已經有叫這個名字的存檔了，換一個'); await tag(m, n); if (own) { await keep(n, own.text); if (own.name.toLowerCase() !== n.toLowerCase()) await drop(own); } return n;
}
/** 正在玩的那份直接改；開場時還沒打開檔案，先對齊再寫回去 */
async function tag(m: Mode, t: string, /** 這次只存在瀏覽器，不碰資料夾 */ only = false): Promise<string> { const n = clean(t), f = () => { if (n) { if (!put(TITLE[m], n)) throw new Error('瀏覽器空間不足'); } else localStorage.removeItem(TITLE[m]); }; if (n === title(m)) return n; if (live === m || !dir || only) { f(); const w = meta(m); put(META + m, JSON.stringify({ ...w, d: 1 })); if (!only) await flush(); } else await swap(f, m); return n; }
export const download = (m: Mode, name = '') => give(name || title(m) || NAME[m], JSON.stringify(wrap(m, Date.now())));
export const filled = (m: Mode) => get(KEYS[m][0]) !== null;
/** 從備份檔還原。先整份讀過，確定能用才動現有的進度；原本那份留成自動備份 */
export async function upload(f: File, sure: (t: string) => boolean): Promise<string> {
  const o = parse(await f.text()); if (!o) return '這不是《遠方有光》的存檔檔案。'; const n = o.mode === 'career' ? '生涯' : '自由', q = inspect(o.mode, o.data); if (q.bad) return `這份備份不能用：${q.bad}。原本的進度沒有動。`;
  if (!sure(`讀入${n}進度\n${q.line}\n存檔時間：${o.saved}${q.lost.length ? `\n\n有 ${q.lost.length} 艘載具讀不出來，會略過：${q.lost.join('、')}` : ''}${filled(o.mode) ? `\n\n會換掉目前的${n}進度。目前這份會先存進「我的存檔」。` : ''}\n\n要讀入嗎？`)) return '沒有讀入，進度維持原樣。';
  let was = ''; await swap(async () => { was = await bank(o.mode); if (!load(o)) throw new Error('瀏覽器空間不足'); }, o.mode, true); return `已讀入${n}進度：${q.line}。${was ? `原本那份存成「${was}」。` : ''}`;
}
/** 目前這份進度壞在哪裡；好的就是空字串 */ export const sick = (m: Mode) => inspect(m, gather(m)).bad;
/** 把壞掉的那份另外收著，再從空的開始 */ export async function shelve(m: Mode) { const t = JSON.stringify(wrap(m, Date.now())); if (!put(`${A}-bad-${m}`, t)) try { await keep(`壞掉的進度 ${clock()}`, t); } catch { throw new Error('壞掉的這份沒有地方收，請先按「下載備份」'); } clear(m); }
// ——— 自動備份：每次開始玩之前留一份，內容不同才留，最多三份 ———
const SNAP = (m: Mode, i: number) => `${A}-snap-${m}-${i}`;
export function snapshot(m: Mode) {
  const d = gather(m); if (!d[KEYS[m][0]] || inspect(m, d).bad) return true; const L = [0, 1, 2].map(i => get(SNAP(m, i))); if (L[0] && JSON.stringify(parse(L[0])?.data) === JSON.stringify(d)) return true;
  const now = JSON.stringify(wrap(m, Date.now())), old = L.filter((x): x is string => !!x), lay = (A: (string | null)[]) => { for (let i = 0; i < 3; i++) localStorage.removeItem(SNAP(m, i)); return A.every((x, i) => !x || put(SNAP(m, i), x)); };
  // 放不下就少留幾份舊的，但至少留一份；連一份都擠不進去，就整組照原樣放回
  for (let n = Math.min(2, old.length); n >= Math.min(1, old.length); n--) if (lay([now, ...old.slice(0, n)])) return true;
  lay(L); return false;
}
export const snaps = (m: Mode) => [0, 1, 2].map(i => ({ i, o: parse(get(SNAP(m, i)) ?? '') })).filter((x): x is { i: number; o: Pack } => !!x.o && JSON.stringify(x.o.data) !== JSON.stringify(gather(m))).map(x => ({ i: x.i, when: x.o.saved, line: inspect(m, x.o.data).line }));
/** 換回某一份自動備份；目前這份會先留下來 */
/** 換成別份之前先留住目前這份：自動備份放不下，就改存成一份有名字的存檔。都存不了就不准換 */
async function stash(m: Mode) { if (snapshot(m)) return; try { await keep(`換存檔前 ${clock()}`, JSON.stringify(wrap(m, Date.now()))); } catch { throw new Error('目前的進度沒有地方備份，請先下載目前進度'); } }
/** 換成別份之前，正在玩的這份先寫回自己名下的存檔，之後換回來才會接得上。回傳存成什麼名字；不用存就是空字串 */
async function bank(m: Mode, /** 要換過去的那份 */ to?: Slot): Promise<string> {
  const d = gather(m), t = clean(title(m)); if (!d[KEYS[m][0]] || inspect(m, d).bad) return ''; const L = await slots(), at = (n: string) => L.find(s => s.name.toLowerCase() === n.toLowerCase());
  const body = (o: Record<string, string>) => JSON.stringify(KEYS[m].filter(k => k !== TITLE[m]).map(k => o[k] ?? null)), now = body(d); if (to && to.mode === m && t && at(t)?.name === to.name) return '';   // 回到同一份存檔以前的樣子：現在這份留在自動備份，不能把要讀的蓋掉
  if (L.some(s => s.mode === m && !s.bad && (!t || s.name === at(t)?.name) && body(parse(s.text)!.data) === now)) return ''; const had = t ? at(t) : undefined, own = had && had.mode === m && !had.bad;
  let n = t || `沒取名的${m === 'career' ? '生涯' : '自由'}`; const b = n; if (!own) for (let i = 2; at(n); i++) n = `${b.slice(0, 36)} ${i}`; if (own) n = had.name; const file = await keep(n, JSON.stringify(wrap(m, Date.now()))); if (own && had.file !== file) await drop(had); return n;
}
export async function rewind(m: Mode, i: number) { const o = parse(get(SNAP(m, i)) ?? ''); if (!o || inspect(m, o.data).bad) throw new Error('這份備份讀不懂'); await swap(() => { if (!load(o)) throw new Error('瀏覽器空間不足'); }, m, true); }

// ——— 自己取名的存檔：有資料夾就各寫成一個檔案，沒有就放在瀏覽器的資料庫 ———
export interface Slot { name: string; file: boolean; mode: Mode; saved: string; stamp: number; line: string; bad: string; /** 讀不出來、會略過的載具 */ lost: string[]; text: string }
/** 名字要能當檔名：拿掉不准用的字，避開系統保留字和自動存檔的名字 */
export function clean(t: string) { let n = [...t.replace(/[\\/:*?"<>|\u0000-\u001f\u200b-\u200f\u202a-\u202e]/g, ' ').replace(/\s+/g, ' ').trim()].slice(0, 40).join('').replace(/^[. ]+|[. ]+$/g, ''); if (/^(con|prn|aux|nul|com\d|lpt\d)(\..*)?$/i.test(n)) n = '存檔 ' + n; if (Object.values(NAME).includes(n)) n += ' 2'; return n; }
const slotOf = (name: string, file: boolean, text: string): Slot => { const o = parse(text), q = o ? inspect(o.mode, o.data) : null; return { name, file, mode: o?.mode ?? 'career', saved: o?.saved ?? '', stamp: o?.stamp ?? 0, line: q?.line ?? '', bad: o ? q!.bad : '讀不懂這個檔案', lost: q?.lost ?? [], text }; };
const webKeys = async () => (await tx<IDBValidKey[]>('readonly', s => s.getAllKeys())).map(String).filter(k => k.startsWith('slot:'));
export async function slots(): Promise<Slot[]> {
  const L: Slot[] = [], safe = async (f: () => Promise<string>) => { try { return await f(); } catch { return ''; } };   // 一份讀不出來，不影響其他份
  let W: string[] = []; try { W = await webKeys(); } catch { /* 瀏覽器不准用資料庫 */ } for (const k of W) L.push(slotOf(k.slice(5), false, await safe(async () => String(await tx('readonly', s => s.get(k))))));
  if (dir && await allowed(false)) for await (const [n, h] of (dir as unknown as { entries(): AsyncIterable<[string, FileSystemHandle]> }).entries()) if (h.kind === 'file' && n.toLowerCase().endsWith(EXT) && !Object.values(NAME).includes(n.slice(0, -EXT.length))) L.push(slotOf(n.slice(0, -EXT.length), true, await safe(() => read(n))));
  return L.sort((a, b) => b.stamp - a.stamp);
}
/** 寫完讀回來比對，確定存進去了才算數 */
async function keep(name: string, text: string): Promise<boolean> { const file = !!dir && await allowed(false); if (file) await write(name + EXT, text); else await tx('readwrite', s => s.put(text, 'slot:' + name)); if ((file ? await read(name + EXT) : await tx('readonly', s => s.get('slot:' + name))) !== text) throw new Error('寫入後對不起來'); return file; }
export const drop = async (s: Slot) => { if (s.file) await erase(s.name + EXT); else await tx('readwrite', q => q.delete('slot:' + s.name)); };
/** 這一份是不是正在玩的。same：內容和現在一模一樣 */
export function playing(s: Slot): { on: boolean; same: boolean; line: string } { const m = s.mode, on = !!title(m) && title(m) === s.name && filled(m); if (!on) return { on, same: false, line: '' }; const d = gather(m), o = parse(s.text); return { on, same: !!o && KEYS[m].every(k => k === TITLE[m] || (d[k] ?? null) === (o.data[k] ?? null)), line: inspect(m, d).line }; }
/** had：要取代的那一份 */
export async function saveAs(m: Mode, name: string, had?: Slot) { const n = had?.file && dir ? had.name : name, file = await keep(n, JSON.stringify(wrap(m, Date.now()))); if (had && (had.file !== file || !file && had.name !== n)) await drop(had); if (!title(m)) await tag(m, n); /* 第一次取名，這份進度就叫這個名字 */ }
export async function rename(s: Slot, name: string) { const mine = title(s.mode) === s.name; await keep(name, s.text); if (name.toLowerCase() !== s.name.toLowerCase()) await drop(s); if (mine) await tag(s.mode, name); }
/** 換成這一份：目前的進度先寫回它自己的存檔，也留一份自動備份。回傳目前那份存成什麼名字 */
export async function use(s: Slot): Promise<string> { let was = ''; const o = parse(s.text), q = o && inspect(o.mode, o.data); if (!o || q!.bad) throw new Error('這份存檔不能用'); await swap(async () => { was = await bank(o.mode, s); if (!load(o)) throw new Error('瀏覽器空間不足'); put(TITLE[o.mode], s.name); }, o.mode, true); return was; }
/** 把別處拿來的檔案加進清單，不動目前的進度 */
export async function adopt(f: File, L: Slot[]): Promise<string> { const t = await f.text(), o = parse(t); if (!o) throw new Error('這不是《遠方有光》的存檔'); const bad = inspect(o.mode, o.data).bad; if (bad) throw new Error(bad); const b = clean(f.name.replace(/\.(farlight|json)$/i, '')) || '存檔'; let n = b; for (let i = 2; L.some(s => s.name.toLowerCase() === n.toLowerCase()); i++) n = `${b.slice(0, 36)} ${i}`; await keep(n, t); return n; }
