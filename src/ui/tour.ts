/** 新功能第一次用到時的小教學：圈出要按的地方，一次只說一件事。照著按就會往下，也可以先不看 */
export interface Stop { /** 要圈出來的東西；第一個看得到的 */ at: string; t: string; why: string; /** 這一步做完了沒；沒寫就是按到它 */ ok?: () => boolean; /** 只是說明，按「知道了」往下 */ read?: boolean }
export class Tour {
  id = ''; private L: Stop[] = []; private i = 0; private el = document.createElement('div'); private ring = document.createElement('div'); private miss = 0; private seen = 0; private end: (id: string) => void = () => {};
  constructor() {
    this.el.id = 'tour'; this.el.setAttribute('role', 'status'); this.ring.id = 'tourring'; this.el.hidden = this.ring.hidden = true; document.body.append(this.ring, this.el);
    this.el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest('button'); if (!b) return; if (b.dataset.t === 'no') this.stop(); else this.step(); });
    document.addEventListener('click', e => { const s = this.L[this.i]; if (this.id && s && !s.ok && !s.read && (e.target as Element).closest?.(s.at)) { const at = this.i, id = this.id; setTimeout(() => { if (this.id === id && this.i === at) this.step(); }, 60); } /* 連點兩下只算一步 */ }, true);
  }
  start(id: string, L: Stop[], end: (id: string) => void) { if (this.id) return; this.id = id; this.L = L; this.i = 0; this.miss = this.seen = 0; this.end = end; this.draw(); }
  private step() { this.i++; this.miss = this.seen = 0; if (this.i >= this.L.length) this.stop(); else this.draw(); }
  stop() { if (!this.id) return; const id = this.id; this.id = ''; this.el.hidden = this.ring.hidden = true; this.end(id); }
  private draw() { const s = this.L[this.i], one = this.L.length > 1; this.el.innerHTML = `${one ? `<small>第 ${this.i + 1} 步／共 ${this.L.length} 步</small>` : ''}<b></b><p></p><div>${s.read ? '<button data-t="ok" class="green">知道了</button>' : ''}<button data-t="no">${s.read && this.i === this.L.length - 1 ? '關閉' : '先不看'}</button></div>`; this.el.querySelector('b')!.textContent = s.t; this.el.querySelector('p')!.textContent = s.why; this.place(); }
  private target() { const m = document.querySelector<HTMLElement>('#vshelf'), over = !!m && getComputedStyle(m).display === 'grid'; /* 清單開著的時候，後面的東西先別圈 */ return [...document.querySelectorAll<HTMLElement>(this.L[this.i].at)].find(e => { const r = e.getBoundingClientRect(); return r.width > 0 && r.height > 0 && (!over || m!.contains(e)) && getComputedStyle(e).visibility !== 'hidden'; }); }
  /** 每幀跟著目標走；目標不見太久就收起來，不擋畫面 */
  update(dt: number) { if (!this.id) return; const s = this.L[this.i]; if (s.ok?.()) return this.step(); this.place(); /* 飛行中的說明看過就自己收起來，不一直擋著 */ if (s.read && !this.el.hidden && document.body.classList.contains('fly') && (this.seen += dt) > 18) return this.step(); if (this.el.hidden && (this.miss += dt) > 25) { this.id = ''; } }
  private place() {
    const e = this.target(); this.el.hidden = this.ring.hidden = !e; if (!e) return; const r = e.getBoundingClientRect(), R = this.ring.style, w = this.el.offsetWidth, h = this.el.offsetHeight, W = innerWidth, H = innerHeight; R.left = `${r.left - 5}px`; R.top = `${r.top - 5}px`; R.width = `${r.width + 10}px`; R.height = `${r.height + 10}px`;
    const under = r.bottom + h + 18 < H, over = r.top - h - 18 > 0, x = under || over ? Math.max(10, Math.min(W - w - 10, r.left + r.width / 2 - w / 2)) : r.left > w + 24 ? r.left - w - 16 : Math.min(W - w - 10, r.right + 16), y = under ? r.bottom + 14 : over ? r.top - h - 14 : Math.max(10, Math.min(H - h - 10, r.top)); let X = x, Y = y; const box = e.closest('#vshelf')?.querySelector('.panel')?.getBoundingClientRect();   // 圈的是清單裡的東西：卡片放到清單外面，不要蓋住第一艘船
    if (box) { X = W - box.right > w + 20 ? box.right + 10 : box.left > w + 20 ? box.left - w - 10 : W - w - 10; Y = W - box.right > w + 20 || box.left > w + 20 ? Math.max(10, Math.min(H - h - 10, r.top)) : H - h - 10; }
    this.el.style.left = `${X}px`; this.el.style.top = `${Y}px`;
  }
}
