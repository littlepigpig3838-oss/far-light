// 產生零件列表：node tools/partlist.ts 輸出檔
import { writeFileSync } from 'node:fs';
import { PARTS, CAT_NAME } from '../src/sim/parts.ts'; import { MAKERS } from '../src/sim/makers.ts'; import { price, techOf } from '../src/sim/career.ts';
const n = (x: number, d = 1) => (+x.toFixed(d)).toLocaleString('en');
const rows = PARTS.map(p => {
  const s: string[] = [], e = p.engine, a = (k: string, v: string) => s.push(k + ' ' + v);
  if (p.fuel) a(p.solid ? '固態燃料' : '燃料', n(p.fuel / 1000, 2) + ' 噸');
  if (e) { a('推力', n(e.thrust / 1000) + ' kN'); a('比衝', `海面 ${n(e.ispSl, 0)}／真空 ${n(e.ispVac, 0)} 秒`); a('噴嘴擺動', e.gimbal ? n(e.gimbal * 57.3) + '°' : '無'); if (e.ec) a('點火耗電', n(e.ec) + '／秒'); if (e.jet) a('需要進氣', n(e.jet, 2)); }
  if (p.crew) a('乘員', p.crew + ' 人'); if (p.pax) a('乘客', p.pax + ' 人'); if (p.save) a('救援空位', p.save + ' 人');
  if (p.mono) a('單推進劑', n(p.mono) + ' kg'); if (p.rcs) a('噴嘴推力', n(p.rcs / 1000, 2) + ' kN'); if (p.torque) a('反作用輪', n(p.torque / 1000) + ' kN·m');
  if (p.bat) a('電量', n(p.bat)); if (p.sun) a('太陽能', n(p.sun * 60) + '／分'); if (p.gen || p.cell) a('發電', n((p.gen ?? p.cell)! * 60) + '／分'); if (p.drain) a('耗電', n(p.drain * 60) + '／分');
  if (p.intake) a('進氣', n(p.intake, 2)); if (p.fin) a('翼面', n(p.fin) + ' m²'); if (p.roll) a('最高速度', p.roll.v ? n(p.roll.v * 3.6, 0) + ' km/h' : '無馬達'); if (p.supply) a('補給', n(p.supply) + ' 人日'); if (p.tol) a('耐撞', n(p.tol) + ' m/s');
  if (p.shield) s.push('有隔熱盾');
  const t = techOf(p.id), k = p.box ? `${n(p.box[0] * 2)}×${n(p.box[1] * 2)}×${n(p.h, 2)}` : `直徑 ${n(Math.max(p.r0, p.r1) * 2)}・高 ${n(p.h, 2)}`;
  return { c: p.cat, n: p.name, d: p.desc, m: p.maker ? MAKERS[p.maker].name : '', k, w: (p.mass + (p.fuel ?? 0)) / 1000, s, p: price(p), t: t?.name ?? '', g: p.tech ?? 1 };
});
const makers = Object.values(MAKERS).map(m => [m.name, m.line, m.b]);
writeFileSync(process.argv[2], `<!DOCTYPE html><html lang="zh-Hant"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>遠方有光：零件列表</title>
<style>
:root{--bg:#f3f4f2;--fg:#1c2529;--mut:#5a676c;--line:#d3d8d7;--card:#fff;--ac:#1f5a5c}
@media(prefers-color-scheme:dark){:root{--bg:#141a1d;--fg:#e6eaea;--mut:#9dabaf;--line:#2d383c;--card:#1b2327;--ac:#8cc4c0}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--fg);font:15px/1.6 "Microsoft JhengHei UI","PingFang TC","Noto Sans TC",sans-serif}
main,header>div{max-width:1240px;margin:auto;padding:0 20px}h1{font-size:24px;margin:22px 0 2px}p.i{margin:0 0 12px;color:var(--mut)}
#bar{position:sticky;top:0;z-index:2;background:var(--bg);border-bottom:1px solid var(--line);padding:10px 0}#bar>div{max-width:1240px;margin:auto;padding:0 20px;display:flex;gap:8px;flex-wrap:wrap;align-items:center}
input,select{font:inherit;color:inherit;background:var(--card);border:1px solid var(--line);border-radius:4px;padding:6px 10px;min-width:0;max-width:100%}input{flex:1 1 220px}
#c{color:var(--mut);font-variant-numeric:tabular-nums}h2{font-size:18px;margin:26px 0 8px}h2 small{font-weight:400;color:var(--mut);font-size:14px}
.r{display:grid;grid-template-columns:210px minmax(0,1fr) 330px;gap:4px 20px;padding:11px 0;border-top:1px solid var(--line)}
.r b{display:block}.r span,.r .x{color:var(--mut);font-size:13px}.r p{margin:0}.x{font-variant-numeric:tabular-nums}
@media(max-width:860px){.r{grid-template-columns:1fr}}
details{margin:14px 0}summary{cursor:pointer;color:var(--ac)}details li{margin:3px 0}details ul{padding-left:0;list-style:none;columns:2 320px}i.q{display:inline-block;width:10px;height:10px;margin-right:6px}
</style><header><div><h1>遠方有光：零件列表</h1><p class="i">共 ${rows.length} 種，數據直接取自遊戲。質量含燃料；價格與解鎖科技只用在生涯模式。</p>
<details><summary>${makers.length} 家廠牌的專長</summary><ul>${makers.map(m => `<li><i class="q" style="background:${m[2]}"></i>${m[0]}：${m[1]}</li>`).join('')}</ul></details></div></header>
<div id="bar"><div><input id="q" type="search" placeholder="搜尋名稱、說明或科技" aria-label="搜尋"><select id="cat" aria-label="分類"><option value="">全部分類</option>${Object.entries(CAT_NAME).map(([k, v]) => `<option value="${k}">${v}</option>`).join('')}</select><select id="mk" aria-label="廠牌"><option value="">全部廠牌</option>${makers.map(m => `<option>${m[0]}</option>`).join('')}</select><select id="g" aria-label="技術"><option value="">全部技術</option><option value="1">一般</option><option value="2">先進</option><option value="3">尖端</option><option value="4">未來</option></select><span id="c" aria-live="polite"></span></div></div>
<main id="o"></main><script>
const R=${JSON.stringify(rows).replace(/</g, '\\u003c')},C=${JSON.stringify(CAT_NAME)},G=['','一般','先進','尖端','未來'],$=i=>document.getElementById(i),E=t=>String(t).replace(/[&<>]/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;'}[c]));
function draw(){const q=$('q').value.trim().toLowerCase(),L=R.filter(r=>(!$('cat').value||r.c===$('cat').value)&&(!$('mk').value||r.m===$('mk').value)&&(!$('g').value||r.g==$('g').value)&&(!q||(r.n+r.d+r.t+r.m).toLowerCase().includes(q)));
$('c').textContent=L.length+' 種';$('o').innerHTML=Object.keys(C).map(c=>{const l=L.filter(r=>r.c===c);return l.length?'<h2>'+C[c]+' <small>'+l.length+' 種</small></h2>'+l.map(r=>'<div class="r"><div><b>'+E(r.n)+'</b><span>'+E(r.m)+(r.g>1?'・'+G[r.g]+'技術':'')+'</span></div><div><p>'+E(r.d)+'</p><span>'+(r.t?'解鎖：'+E(r.t)+'・':'')+r.p.toLocaleString('en')+' 萬銖</span></div><div class="x">'+r.k+' m・'+(r.w<.1?(r.w*1000).toFixed(0)+' kg':r.w.toFixed(2)+' 噸')+'<br>'+r.s.map(E).join('・')+'</div></div>').join(''):''}).join('')||'<p>找不到符合的零件，換個關鍵字試試。</p>'}
for(const i of ['q','cat','mk','g'])$(i).addEventListener('input',draw);draw()</script></html>`);
const bad = rows.filter(r => !r.d || /^[，。]/.test(r.d) || !r.m || !r.t); console.log(rows.length, '缺漏', bad.map(b => b.n + '|' + b.d + '|' + b.t).join('\n'));
const cnt: any = {}; rows.forEach(r => cnt[r.c] = (cnt[r.c] || 0) + 1); console.log(JSON.stringify(cnt));
