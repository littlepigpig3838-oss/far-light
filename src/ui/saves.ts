/** 存檔清單：取名字存一份、讀取、改名、下載、刪除。開場、基地和暫停選單都用這一個 */
import type { Mode } from './start.ts'; import * as store from './store.ts';
export interface Use { /** 現在在玩哪個模式；開場時沒有 */ mode?: Mode; /** 存之前先把目前進度寫好；回傳不能存的原因 */ ready?: () => string; /** 這一刻存檔會少掉什麼 */ warn?: () => string; /** 建議的名字 */ hint?: () => string; /** 讀取之前與之後 */ before?: () => void; after: (m: Mode) => void; /** 讀取失敗，繼續原本的 */ fail?: () => void }
let off: (() => void) | null = null; export const savesOpen = () => !!off;
const esc = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), M = { career: '生涯', free: '自由' };
export function saves(u: Use) {
  off?.(); const back = document.activeElement as HTMLElement | null, e = document.createElement('div'); e.id = 'saves'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', '存檔');
  e.innerHTML = `<div class="panel"><header><h2>存檔</h2><button data-v="x" aria-label="關閉">×</button></header>${u.mode ? `<form><input id="svname" maxlength="40" autocomplete="off" spellcheck="false" aria-label="存檔名稱" placeholder="幫這份存檔取個名字"><button class="green">存一份</button></form>` : ''}<p class="say" role="status"></p><div class="list"></div><footer><span></span><button data-v="in">加入存檔檔案</button>${u.mode ? '<button data-v="out">下載目前進度</button>' : ''}</footer></div>`;
  const q = <T extends HTMLElement>(s: string) => e.querySelector<T>(s)!, name = e.querySelector<HTMLInputElement>('#svname'); let L: store.Slot[] = [], act = '', at = -1, busy = false, lock = false, over = '';
  const say = (t: string, bad = false) => { q('.say').textContent = t; q('.say').classList.toggle('bad', bad); };
  const draw = () => {
    q('.list').innerHTML = L.length ? L.map((s, i) => `<article class="${i === at ? 'on' : ''}"><div>${i === at && act === 'name' ? `<input class="re" maxlength="40" value="${esc(s.name)}" aria-label="新名字">` : `<b>${esc(s.name)}</b>`}<small>${s.bad ? `不能用：${esc(s.bad)}` : `${M[s.mode]}・${esc(s.line)}`}</small>${s.lost.length ? `<small>有 ${s.lost.length} 艘讀不出來，會略過：${esc(s.lost.join('、'))}</small>` : ''}<small>${esc(s.saved)}・${s.file ? '在存檔資料夾' : '在瀏覽器裡'}</small></div><nav>${i === at ? act === 'use' ? `<em>${u.mode ? '會離開現在的畫面，回到基地。' : ''}目前的${M[s.mode]}進度會留成自動備份</em><button data-v="use!" data-i="${i}" class="green">讀取</button><button data-v="no">取消</button>` : act === 'del' ? `<em>刪了拿不回來</em><button data-v="del!" data-i="${i}" class="warn">刪除</button><button data-v="no">取消</button>` : `<button data-v="name!" data-i="${i}" class="green">改好了</button><button data-v="no">取消</button>` : `${s.bad ? '' : `<button data-v="use" data-i="${i}">讀取</button><button data-v="name" data-i="${i}">改名</button>`}<button data-v="get" data-i="${i}">下載</button><button data-v="del" data-i="${i}">刪除</button>`}</nav></article>`).join('') : `<p class="none">${u.mode ? '還沒有自己取名的存檔。平常的進度會自動存，想留住某一刻，就在上面取個名字存一份。' : '還沒有自己取名的存檔。進入遊戲後，在基地左下角或暫停選單按「存檔」。'}</p>`;
    q('footer span').textContent = store.status(); (e.querySelector<HTMLInputElement>('.re'))?.select();
  };
  const fresh = () => { if (over) { over = ''; q('form button').textContent = '存一份'; } };
  const load = async () => { try { L = await store.slots(); } catch (x) { L = []; say(`存檔清單讀不出來（${(x as Error).message}）`, true); } draw(); };
  const run = async (f: () => Promise<void>) => { if (busy) return; busy = true; e.classList.add('busy'); try { await f(); } catch (x) { say(`沒有完成（${(x as Error).message}）。原本的存檔還在。`, true); } busy = false; e.classList.remove('busy'); };
  const keepIt = () => run(async () => {
    const n = store.clean(name!.value); if (!n) { say('先取個名字', true); name!.focus(); return; } const no = u.ready?.(); if (no) return say(no, true); const had = L.find(s => s.name.toLowerCase() === n.toLowerCase());
    if (had && over !== n) { over = n; q('form button').textContent = '取代舊的'; return say(`已經有「${had.name}」了。再按一次就取代它，或換個名字。`, true); }
    await store.saveAs(u.mode!, n, had); over = ''; q('form button').textContent = '存一份'; at = -1; await load(); say(`存好了：${n}${u.warn?.() ? `。${u.warn()}` : ''}`);
  });
  const rename = (i: number) => run(async () => { const n = store.clean(e.querySelector<HTMLInputElement>('.re')!.value), s = L[i]; if (!n) return say('名字不能是空的', true); if (n !== s.name) { if (L.some(o => o.name.toLowerCase() === n.toLowerCase())) return say('已經有這個名字了（大小寫不算不同），換一個', true); await store.rename(s, n); fresh(); say(`改名為「${n}」`); } at = -1; await load(); });
  e.addEventListener('submit', v => { v.preventDefault(); void keepIt(); }); name?.addEventListener('input', () => { if (over) { over = ''; q('form button').textContent = '存一份'; say(''); } }); e.addEventListener('wheel', v => v.stopPropagation());
  e.addEventListener('click', v => {
    v.stopPropagation(); const b = (v.target as HTMLElement).closest<HTMLElement>('[data-v]'); if (!b) return; const a = b.dataset.v!, i = +(b.dataset.i ?? -1), s = L[i];
    if (a === 'x') return lock ? undefined : end(); if (busy) return; if (a === 'no') { at = -1; draw(); } if (a === 'use' || a === 'del' || a === 'name') { at = i; act = a; say(''); draw(); } if (a === 'name!') void rename(i); if (a === 'out') { const no = u.ready?.(); if (no) say(no, true); else store.download(u.mode!, name ? store.clean(name.value) : ''); } if (a === 'get') store.give(s.name, s.text);
    if (a === 'del!') void run(async () => { await store.drop(s); fresh(); at = -1; await load(); say(`刪掉了「${s.name}」`); });
    if (a === 'use!') void run(async () => { const no = u.ready?.(); if (no) return say(no, true); u.before?.(); lock = true; try { await store.use(s); } catch (x) { lock = false; u.fail?.(); throw x; } end(); u.after(s.mode); });
    if (a === 'in') { const f = document.createElement('input'); f.type = 'file'; f.accept = `${store.EXT},.json`; f.onchange = () => { const g = f.files?.[0]; if (g) void run(async () => { const n = await store.adopt(g, L); await load(); say(`加進來了：${n}。按「讀取」就能玩`); }); }; f.click(); }
  });
  const key = (k: KeyboardEvent) => {
    k.stopImmediatePropagation(); const re = (k.target as HTMLElement).classList?.contains('re'); if (k.isComposing || k.keyCode === 229) return; if (k.code === 'Escape') { k.preventDefault(); if (lock) return; if (at >= 0) { at = -1; draw(); } else end(); } if (k.key === 'Enter' && re) { k.preventDefault(); void rename(at); }
    if (k.code === 'Tab') { const f = [...e.querySelectorAll<HTMLElement>('button,input')], i = f.indexOf(document.activeElement as HTMLElement); k.preventDefault(); f[(i + (k.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  }; const end = () => { removeEventListener('keydown', key, true); e.remove(); if (off === end) off = null; if (back?.isConnected) back.focus({ preventScroll: true }); };
  off = end; addEventListener('keydown', key, true); document.body.append(e); say(u.warn?.() ?? ''); if (name) { name.value = u.hint?.() ?? ''; name.focus(); name.select(); } else q('[data-v=x]').focus(); void run(load);   // 清單還沒讀完不能存，不然會跳過「要不要取代」
}
