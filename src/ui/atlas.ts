import { BODIES, HOMEB, SUN, type Body } from '../sim/bodies.ts';
/** 星球圖鑑：所有天體的大小、重力和大氣 */
const G0 = HOMEB.g, esc = (t: string) => t.replace(/[&<>"]/g, c => `&#${c.charCodeAt(0)};`), n = (x: number, d = 0) => x.toLocaleString('zh-TW', { maximumFractionDigits: d, minimumFractionDigits: d });
const airOf = (b: Body) => !b.atm ? ['沒有', '—', '只能靠引擎減速'] : [`${b.atm.p(0) < .1 ? b.atm.p(0).toFixed(3) : b.atm.p(0).toFixed(1)} 倍`, `${n(b.atm.top / 1000)} km`, b.gas ? '沒有地面，別往下掉' : b.home ? '開傘就能慢慢落地' : b.atm.p(0) < .2 ? '傘幫得上忙，最後要靠引擎' : b.atm.p(0) > 3 ? '小傘就夠，小心高溫' : '開傘就能落地'];
export function worldTable(): string {
  const row = (b: Body, sub: boolean) => { const a = airOf(b); return `<tr class="${sub ? 'sub' : ''} ${b.home ? 'me' : ''}"><th scope="row">${esc(b.name)}${b === HOMEB ? '<small>家</small>' : b.gas ? '<small>巨行星</small>' : ''}</th><td class="num">${n(b.radius / 1000) + ' km'}</td><td class="num">${`<span class="bar"><u style="width:${Math.min(100, b.g / G0 * 100).toFixed(1)}%"></u></span>${b.g < .1 ? b.g.toFixed(3) : b.g.toFixed(2)} m/s²`}</td><td class="num">${b.g / G0 < .01 ? '不到百分之一' : `${n(b.g / G0 * 100)}%`}</td><td class="num">${n(Math.sqrt(2 * b.mu / b.radius)) + ' m/s'}</td><td class="num">${a[0]}</td><td class="num">${a[1]}</td><td>${a[2]}</td></tr>`; };
  const out: string[] = [], near = (x: Body, y: Body) => x.a - y.a;
  for (const b of BODIES.filter(x => x.parent === SUN).sort(near)) { out.push(row(b, false)); for (const m of BODIES.filter(x => x.parent === b).sort(near)) out.push(row(m, true)); }
  return `<section class="atlas"><p class="tip">由內往外排，縮排的是衛星。</p><div class="wrap"><table><thead><tr><th scope="col">天體</th><th scope="col">半徑</th><th scope="col">地面重力</th><th scope="col">和家裡比</th><th scope="col">逃離速度</th><th scope="col">地面氣壓</th><th scope="col">大氣高度</th><th scope="col">怎麼降落</th></tr></thead><tbody>${out.join('')}</tbody></table></div></section>`;
}
