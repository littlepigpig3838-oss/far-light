/** 遊戲裡的確認框：一次一個。Esc 一定是「不要」（id 為 no），不看按鈕排在哪裡；沒有這個選項時也只回傳 no，不會替玩家做決定 */
export interface Choice { id: string; t: string; cls?: string }
let box: HTMLElement | null = null, off: (() => void) | null = null;
export const asking = () => !!box;
export function ask(title: string, body: string, list: Choice[], done: (id: string, el: HTMLElement) => void) {
  off?.(); const back = document.activeElement as HTMLElement | null, e = box = document.createElement('div'); e.id = 'ask'; e.setAttribute('role', 'dialog'); e.setAttribute('aria-modal', 'true'); e.setAttribute('aria-label', title);
  const h = document.createElement('h2'), b = document.createElement('div'), n = document.createElement('div'), p = document.createElement('div'); h.textContent = title; b.className = 'b'; b.innerHTML = body; n.className = 'n'; p.className = 'panel'; p.append(h, b, n); e.append(p);
  for (const c of list) { const x = document.createElement('button'); x.dataset.id = c.id; x.textContent = c.t; if (c.cls) x.className = c.cls; n.append(x); }
  const end = (id: string) => { off?.(); done(id, e); }, key = (k: KeyboardEvent) => {
    k.stopImmediatePropagation(); if (k.isComposing || k.keyCode === 229) return; /* 注音選字中的 Enter、Esc 是給輸入法的 */ if (k.key === 'Enter' && (k.target as HTMLInputElement).matches?.('input:not([type=checkbox])')) { k.preventDefault(); (n.querySelector('.green') as HTMLElement | null)?.click(); return; } if (k.code === 'Escape') { k.preventDefault(); end('no'); }
    if (k.code === 'Tab') { const f = [...e.querySelectorAll<HTMLElement>('button,input')], i = f.indexOf(document.activeElement as HTMLElement); k.preventDefault(); f[(i + (k.shiftKey ? -1 : 1) + f.length) % f.length]?.focus(); }
  }; off = () => { removeEventListener('keydown', key, true); e.remove(); box = null; off = null; if (back?.isConnected) back.focus({ preventScroll: true }); };
  n.addEventListener('click', v => { const id = (v.target as HTMLElement).closest<HTMLElement>('button')?.dataset.id; if (id) end(id); }); addEventListener('keydown', key, true); document.body.append(e); (n.querySelector('.green') as HTMLElement ?? n.lastElementChild as HTMLElement).focus({ preventScroll: true });
}
