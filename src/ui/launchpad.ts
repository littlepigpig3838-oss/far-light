/** 從基地點發射台或跑道：先挑要飛哪一架，再出發 */
import { flight, layout, type Design } from '../sim/design.ts'; import { refit, type Unit } from '../sim/depot.ts'; import { Vessel } from '../sim/vessel.ts'; import { cargo, cargoText } from '../sim/shop.ts';
const esc = (s: string) => s.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), $ = (q: string) => document.querySelector(q) as HTMLElement;
export interface PadHost { /** 倉庫；自由模式沒有 */ units: Unit[] | null; /** 存過的設計圖 */ saved: Record<string, Design>; /** 組裝大樓現在擺著的那張 */ now: Design | null; funds: number; bill(d: Design, unit?: number): number; /** 不能飛的原因 */ no(d: Design): string; go(d: Design, unit?: number): void; build(): void; fetch(u: Unit): void }
export const whole = (u: Unit) => Object.values(u.count).reduce((a, n) => a + n, 0) === layout(u.plan.root).insts.length;
export class Launchpad {
  private el = $('#lpick'); private acts: (() => void)[] = []; get on() { return !this.el.hidden; }
  constructor() { this.el.addEventListener('click', e => { if (e.target === this.el) return this.close(); const b = (e.target as HTMLElement).closest('button'); if (!b) return; const k = b.dataset.k; if (k === 'x') return this.close(); if (k !== undefined) { const f = this.acts[+k]; this.close(); f?.(); } }); addEventListener('keydown', e => { if (this.on && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.close(); } }, true); }
  close() { this.el.hidden = true; }
  open(run: boolean, h: PadHost) {
    this.acts = []; const act = (f: () => void) => this.acts.push(f) - 1, kind = run ? '飛機' : '火箭', verb = run ? '起飛' : '發射';
    const info = (d: Design) => { const v = new Vessel(d), c = cargo(d); return `${(v.mass / 1000).toFixed(1)} 噸${run ? '' : `　Δv ${v.deltaV.toFixed(0)} m/s`}${v.seats ? `　${v.seats} 個座位` : ''}${c.length ? `　載著${esc(cargoText(d))}` : ''}`; };
    const row = (n: string, sub: string, d: Design, price: number | null, label: string, unit?: number) => { const no = h.no(d) || (price !== null && price > h.funds ? `經費不夠，還差 ${price - h.funds} 萬銖` : ''); return `<div class="row"><div><b>${esc(n)}</b><span>${no ? `<em>${esc(no)}</em>` : sub}</span><small class="num">${info(d)}</small></div><button class="green" data-k="${act(() => h.go(d, unit))}"${no ? ' disabled' : ''}>${label}${price !== null ? ` <small class="num">${price} 萬銖</small>` : ''}</button></div>`; };
    let out = '';
    if (h.units) {
      const U = h.units.filter(u => !!u.plane === run), G = new Map<string, Unit[]>(); for (const u of U.filter(whole)) { const k = u.uses || u.named || !u.lot ? `#${u.id}` : `${u.lot}|${u.name}`; G.set(k, [...G.get(k) ?? [], u]); } const bits = U.filter(u => !whole(u));
      out = `<h3>倉庫裡可以飛的</h3>${G.size ? [...G.values()].map(L => { const u = L[0]; return row(u.name + (L.length > 1 ? ` × ${L.length}` : ''), u.uses ? `飛過 ${u.uses} 次，只要付${run ? '油錢' : '整備費'}` : '全新，已經付過錢', { ...flight(JSON.parse(JSON.stringify(u.plan))), name: u.name }, h.bill({ ...flight(JSON.parse(JSON.stringify(u.plan))), name: u.name }, u.id), verb, u.id); }).join('') : `<p>倉庫裡還沒有整架的${kind}。到${run ? '機庫' : '組裝大樓'}造一架，按「購買」就會放進來。</p>`}`;
      if (h.now) out += `<h3>還沒買：${run ? '機庫' : '組裝大樓'}裡擺著的</h3>${row(h.now.name, '照這張圖造一架', h.now, h.bill(h.now), `購買並${verb}`)}`;
      if (bits.length) out += `<h3>單獨一節</h3><p class="note">這些要先接上其他部分才能飛。</p>${bits.map(u => `<div class="row"><div><b>${esc(u.name)}</b><small class="num">新造 ${u.value} 萬銖　整備 ${refit(u)} 萬銖</small></div><button data-k="${act(() => h.fetch(u))}">拿去組裝</button></div>`).join('')}`;
    } else {
      const L = Object.entries(h.saved).filter(([n]) => n !== h.now?.name); out = h.now ? `<h3>${run ? '機庫' : '組裝大樓'}裡擺著的</h3>${row(h.now.name, '', h.now, null, verb)}` : ''; if (L.length) out += `<h3>存過的設計</h3>${L.map(([n, d]) => row(n, '', { ...flight(d), name: n }, null, verb)).join('')}`; if (!out) out = `<p>還沒有可以飛的${kind}。</p>`;
    }
    this.el.innerHTML = `<div class="panel" role="dialog" aria-label="選${kind}"><span class="fd-overline" aria-hidden="true">${run ? "FLIGHT OPS / RUNWAY" : "FLIGHT OPS / LAUNCH"}</span><h2>要${verb}哪一架？</h2><div class="mid">${out}</div><div class="b"><button data-k="${act(h.build)}">${run ? '去機庫' : '去組裝大樓'}</button><button data-k="x">關閉</button></div></div>`; this.el.hidden = false; this.el.querySelector<HTMLElement>('.green:not([disabled]),[data-k=x]')?.focus();
  }
}
