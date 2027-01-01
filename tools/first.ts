// 模擬第一次玩的人：只照步驟框按鍵，等待時什麼都不按。第二輪故意一開始就連按空白鍵
import { STARTER } from '../src/sim/design.ts'; import { Vessel } from '../src/sim/vessel.ts'; import { Walk } from '../src/sim/steps.ts';
export function first(name: string, mash = false, log = false) {
  const s = new Vessel(JSON.parse(JSON.stringify(STARTER.find(d => d.name === name)))), w = new Walk(); let t = 0, wait = 0, rise = false; const seen: string[] = [];
  w.look(s); if (mash) { s.tap(); s.tap(); s.tap(); }
  while ((s.phase === 'pad' || s.phase === 'fly') && t < 4000) {
    w.look(s); const n = w.now; if (n && seen[seen.length - 1] !== n.t) { seen.push(n.t); wait = 1.5; if (log) console.log(t.toFixed(0).padStart(5), `${w.i + 1}/${w.list!.length}`, n.key?.k ?? '等', n.t, `高 ${s.alt.toFixed(0)}`, s.chute); }
    if ((wait -= .05) <= 0 && n?.key) { wait = 2; const k = n.key.code; if (k === 'Space') s.tap(); if (k === 'KeyK') s.setPanels(!s.deployed); if (k === 'KeyO') s.feats.add(s.phase === 'pad' ? 'sci' : `sci@${Math.floor(s.alt / 1000)}`); }
    if (s.deployed && s.phase === 'fly' && s.chute === 'open') rise = true; s.advance(.05); t += .05;
  } w.look(s); return { s, w, seen, rise };
}
if (process.argv[1]?.endsWith('first.ts')) for (const n of ['晨霧', '小哨兵', '初啼']) for (const m of [false, true]) { console.log('——', n, m ? '亂按空白鍵' : '照步驟'); const r = first(n, m, true); console.log('  結果', r.s.phase, r.s.cause, '最高', r.s.maxAlt.toFixed(0), '觸地', r.s.touchSpeed.toFixed(1), '走完', r.w.i, '/', r.w.list?.length, '上升時開傘', r.rise); }
