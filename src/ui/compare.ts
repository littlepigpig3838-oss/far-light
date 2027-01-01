/** 兩次量測並排：地面和現在。第一次在空中量到數字時跳出來，讓玩家自己看出差別 */
export interface Reading { h: string; t: number; p: number }
export class Compare {
  private el = document.createElement('div'); private left = 0;
  constructor() { this.el.id = 'cmp'; this.el.className = 'panel'; this.el.style.display = 'none'; document.body.append(this.el); this.el.addEventListener('click', e => { if ((e.target as HTMLElement).closest('button')) this.hide(); }); }
  get on() { return this.left > 0; }
  hide() { this.left = 0; this.el.style.display = 'none'; }
  /** ticks：氣壓線上那些每十一秒一根的小刺，只有生涯看得到 */
  show(a: Reading, b: Reading, ticks: boolean) {
    const d = b.t - a.t, col = (r: Reading) => `<div><small>${r.h}</small><b class="num">${r.t.toFixed(0)}<i>°C</i></b><span class="num">${r.p.toFixed(0)} 百帕</span></div>`;
    let line = 'M0 9'; for (let x = 4; x <= 220; x += 4) line += `L${x} ${(9 + 13 * x / 220 + Math.sin(x * 1.7) * .5).toFixed(1)}`; const tick = ticks ? [22, 66, 110, 154, 198].map(x => `<path class="tk" d="M${x} ${(9 + 13 * x / 220).toFixed(1)}v-8"/>`).join('') : '';
    this.el.innerHTML = `<header>量到了<button aria-label="關閉">×</button></header><div class="two">${col(a)}<em class="num">${d > 0 ? '+' : d < 0 ? '−' : ''}${Math.abs(d).toFixed(0)}°</em>${col(b)}</div><svg viewBox="0 0 220 28" aria-hidden="true"><path d="${line}"/>${tick}</svg><small>氣壓紀錄${ticks ? '　小刺的間隔：11 秒' : ''}</small>`;
    this.el.style.display = ''; this.left = 24;
  }
  update(dt: number, on: boolean) { if (this.left > 0 && ((this.left -= dt) <= 0 || !on)) this.hide(); }
}
