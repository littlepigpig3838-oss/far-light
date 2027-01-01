/** 第一次飛行的引導：只開放這一步要用的按鈕，其他先變暗，避免新手點錯地方。隨時可以跳過 */
export interface Stage { /** 現在在哪個畫面 */ at: 'base' | 'hq' | 'vab' | 'fly'; /** 該去的建築 */ place?: string; /** 已經接了任務 */ job?: boolean; /** 這一步要按的鍵；null 表示等待中；undefined 表示不鎖 */ key?: string | null }
const FREE = '#film,#talk,#pause,#end,#menu header,#keys,#tut,#wish,#gate,#hint,#warps,#jump,#helpb,#menub,#goals,#keptb,#saves,#ask,[data-tut]';
/** 不影響飛行的鍵：鏡頭、時間、選單 */
const CALM = /^(Key[VNMCWASDQEFT]|Comma|Period|Escape|F\d+|Slash|Backquote|Tab|Digit\d|Arrow\w+|Shift\w+|Control\w+|Minus|Equal|CapsLock|Pause|Menu|Help|KeyT)$/;
export class Tutor {
  el = document.createElement('div'); private t = 0; private hit = 0;
  constructor(private stage: () => Stage | null, skip: () => void) {
    this.el.id = 'tut'; this.el.innerHTML = '<span>先完成亮起來的這一步</span><button>跳過引導</button>'; this.el.style.display = 'none'; document.body.append(this.el); this.el.querySelector('button')!.onclick = () => { skip(); this.refresh(); };
    const stop = (e: Event) => { const S = this.stage(), t = e.target as HTMLElement; if (!S || !(t instanceof Element)) return; const b = t.closest<HTMLElement>('button,select,input,label,summary,[data-p],[data-su],[data-sn]') ?? (S.at === 'vab' && t.tagName === 'CANVAS' && (e as MouseEvent).button === 0 ? t as HTMLElement : null); if (!b || this.ok(b, S)) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.type !== 'click') this.nag(); };
    for (const k of ['pointerdown', 'click', 'change']) document.addEventListener(k, stop, true);
  }
  private ok(b: HTMLElement, S: Stage) {
    if (b.closest(FREE)) return true; if (S.at === 'base') return b.classList.contains('want') || b.classList.contains('pl') && S.job === true && b.dataset.p === 'jobs'; const h = b.dataset.h;
    if (S.at === 'hq') return h === 'take' || h === 'menu' || h === 'build' && !!S.job || h === 'tab' && b.dataset.v === 'jobs'; if (S.at === 'vab') return /^(launch|quit)$/.test(b.dataset.a ?? '');
    return S.key === undefined || !b.dataset.k || this.key(b.dataset.k, S);
  }
  private key(k: string, S: Stage) { return S.key === undefined || k === S.key || CALM.test(k); }
  /** 飛行中按下的鍵可不可以用；不行就提醒 */
  allow(k: string) { const S = this.stage(); if (!S || S.at !== 'fly' || this.key(k, S)) return true; this.nag(); return false; }
  /** 基地的建築可不可以進去 */
  enter(p: string) { const S = this.stage(); if (!S || S.at !== 'base' || p === S.place || p === 'jobs') return true; this.nag(); return false; }
  nag() { this.hit = 1.6; this.el.classList.remove('hit'); void this.el.offsetWidth; this.el.classList.add('hit'); }
  update(dt: number) { this.hit = Math.max(0, this.hit - dt); if (!this.hit) this.el.classList.remove('hit'); if ((this.t += dt) > .25) { this.t = 0; this.refresh(); } }
  private was = false;
  refresh() {
    const S = this.stage(), on = !!S; this.el.style.display = on ? '' : 'none'; if (on) this.el.dataset.at = S!.at; if (!on && !this.was) return; this.was = on;
    for (const b of document.querySelectorAll<HTMLElement>('#base .pl,#hq button,#vab button,#vab [data-p],#hud button,#hud select')) b.classList.toggle('lk', !!S && !this.ok(b, S));
  }
}
