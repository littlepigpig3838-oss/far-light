import type { Vessel } from '../sim/vessel.ts'; import { afterBurn, type Burn } from '../sim/patch.ts'; import { apsis } from '../sim/plan.ts';
/** 星圖裡的軌道規劃面板：直接填想要的高度，或一格一格微調機動點；每一步都能復原 */
type Snap = { t: number; pro: number; nor: number; rad: number } | null;
const ROW: [string, 'pro' | 'nor' | 'rad', string][] = [['加速', 'pro', '順行：正的加速，負的減速'], ['傾斜', 'nor', '改變軌道面的方向'], ['推向', 'rad', '正的往外推，負的往內推']];
export class Orbiter {
  root = document.createElement('div'); private past: Snap[] = []; private sig = ''; private $ = (q: string) => this.root.querySelector<HTMLElement>(q)!;
  constructor(private get: () => Vessel, private say: (t: string) => void) {
    this.root.id = 'orbp'; this.root.className = 'panel'; this.root.style.display = 'none';
    const f = (k: string) => `<div class="fl"><label for="o_${k}"></label><input id="o_${k}" type="number" inputmode="numeric" min="0" step="1"><span>km</span><button data-o="${k}">設定</button></div>`, st = [[-10, '−10'], [-1, '−1'], [1, '+1'], [10, '+10']];
    this.root.innerHTML = `<h2>軌道規劃</h2><div class="a"><p>想把軌道改成多高？</p>${f('ap')}${f('pe')}<div class="two"><button data-o="roundAp"></button><button data-o="roundPe"></button></div><p class="dim">也可以點一下軌道線，自己放機動點。</p></div>`
      + `<div class="b"><dl><dt></dt><dd class="num"></dd><dt></dt><dd class="num"></dd></dl>${ROW.map(([n, k, t]) => `<div class="rw" title="${t}"><span>${n}</span>${st.slice(0, 2).map(([v, l]) => `<button data-k="${k}" data-v="${v}">${l}</button>`).join('')}<b class="num" data-n="${k}"></b>${st.slice(2).map(([v, l]) => `<button data-k="${k}" data-v="${v}">${l}</button>`).join('')}</div>`).join('')}<div class="rw" title="點火的時間"><span>時間</span><button data-t="-60">−1 分</button><button data-t="-5">−5 秒</button><b></b><button data-t="5">+5 秒</button><button data-t="60">+1 分</button></div><div class="two"><button data-o="toAp"></button><button data-o="toPe"></button></div></div><div class="two"><button data-o="undo">復原</button><button data-o="del">刪除</button></div>`;
    this.root.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && !e.isComposing && (e.target as HTMLElement).id) this.act((e.target as HTMLElement).id.slice(2)); if (e.key === 'Escape') (e.target as HTMLElement).blur(); });
    this.root.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return; if (b.dataset.o) this.act(b.dataset.o); const n = this.get().node; if (n && !n.rem) { if (b.dataset.k) { this.keep(); n[b.dataset.k as 'pro'] += +b.dataset.v! * ((e as MouseEvent).shiftKey ? .1 : 1); } if (b.dataset.t) { this.keep(); n.t = Math.max(this.get().t + 5, n.t + +b.dataset.t); } } b.blur(); });
  }
  clear() { this.past = []; }
  /** 改動前先記下來 */
  keep() { const n = this.get().node; this.past.push(n ? { t: n.t, pro: n.pro, nor: n.nor, rad: n.rad } : null); if (this.past.length > 40) this.past.shift(); }
  private put(n: Snap) { this.get().node = n && { ...n, rem: null }; }
  act(k: string) {
    const s = this.get(), o = s.orbit, R = s.body.radius, n = s.node; if (n?.rem) return this.say('正在點火，等這次加速結束再改');
    if (k === 'undo') { if (!this.past.length) return this.say('沒有可以復原的步驟'); const p = this.past.pop()!; if (p && p.t < s.t + 5) return this.say('那個點火時間已經過了，沒辦法復原'); return this.put(p); } if (k === 'del') { if (n) { this.keep(); s.node = null; } return; }
    if (k === 'toAp' || k === 'toPe') { const t = k === 'toAp' ? o.tAp : o.tPe; if (!n || !isFinite(t)) return this.say('這條軌道沒有這個點'); this.keep(); n.t = s.t + t; return; }
    let b: Burn | null = null; if (k === 'roundAp') b = apsis(s, 'ap', o.ap); else if (k === 'roundPe') b = apsis(s, 'pe', o.pe); else {
      const h = parseFloat((this.$('#o_' + k) as HTMLInputElement).value) * 1000; if (!(h >= 0)) return this.say('先填想要的高度，單位是公里'); if (R + h > s.body.soi * .95) return this.say('太高了，會離開這裡的引力圈'); b = apsis(s, k === 'ap' ? 'pe' : 'ap', R + h); if (b && h < s.body.railAlt) this.say(s.body.home ? '這個高度在大氣層裡，會掉回地面' : s.body.atm ? '這個高度在大氣層裡，會越飛越慢掉下去' : s.body.gas ? '這個高度貼著雲頂，太低了' : '這個高度很低，小心撞山');
    }
    if (!b) return this.say(o.pe < R ? '還沒進入軌道，先在遠地點加速' : '這條軌道不會繞回來，先減速進入軌道'); this.keep(); s.node = b; for (const i of this.root.querySelectorAll('input')) i.value = '';
  }
  update(on: boolean, km: (m: number) => string) {
    const s = this.get(), o = s.orbit, B = s.body, n = s.node; on &&= s.phase === 'fly' && s.alt > B.railAlt * .3; this.root.style.display = on ? '' : 'none'; if (!on) return;
    const set = (q: string, t: string) => { const e = this.$(q); if (e.textContent !== t) e.textContent = t; }; this.$('.a').style.display = n ? 'none' : ''; this.$('.b').style.display = n ? '' : 'none'; (this.$('[data-o=undo]') as HTMLButtonElement).disabled = !this.past.length; (this.$('[data-o=del]') as HTMLButtonElement).disabled = !n;
    set('label[for=o_ap]', B.ap); set('label[for=o_pe]', B.pe); set('[data-o=roundAp]', `在${B.ap}變圓`); set('[data-o=roundPe]', `在${B.pe}變圓`); set('[data-o=toAp]', `移到${B.ap}`); set('[data-o=toPe]', `移到${B.pe}`);
    for (const [k, v] of [['ap', o.ap], ['pe', o.pe]] as const) { const i = this.$('#o_' + k) as HTMLInputElement, t = isFinite(v) ? String(Math.max(0, Math.round((v - B.radius) / 1000))) : ''; i.placeholder = t; if (this.sig !== B.id) i.value = ''; } this.sig = B.id;
    if (!n) return; if (n.rem) { this.root.querySelectorAll<HTMLElement>('dl > *').forEach((x, i) => { const t = i ? '' : '點火中'; if (x.textContent !== t) x.textContent = t; }); return; } const ps = afterBurn(s.path(), n, 1), q = ps[0]?.o, C = ps[0]?.body ?? B; if (q) { const e = this.root.querySelectorAll<HTMLElement>('dl > *'), v = [`點火後${C.ap}`, isFinite(q.ap) && q.ap < C.soi ? km(q.ap - C.radius) : '飛離', `點火後${C.pe}`, q.pe < C.radius ? '地表以下' : km(q.pe - C.radius)]; e.forEach((x, i) => { if (x.textContent !== v[i]) x.textContent = v[i]; }); }
    for (const [, k] of ROW) set(`[data-n=${k}]`, `${n[k].toFixed(Math.abs(n[k]) < 10 ? 1 : 0)}`);
  }
}
