// 收件：檢查 GPT 交來的模型程式，通過才放進遊戲。用法 node tools/intake.mjs <廠牌…>
import fs from 'node:fs'; import * as T from 'three'; import { PARTS } from '../src/sim/parts.ts';
const SRC = '../far-light-models/out/', BAN = /\b(import|require|fetch|eval|Function|document|window|globalThis|process|localStorage|XMLHttpRequest|WebSocket|setTimeout|setInterval|Math\.random)\b/;
const MAT = new Set('paint_a paint_b bare_alu steel heat_metal dark_metal carbon foil_gold foil_silver ablator rubber fabric glass solar light cable cast_alu'.split(' '));
const NEED = { panelL: ['panel'], panelM: ['panel'], panelX: ['panel'], abrake: ['brake'], arm: ['arm'], bay: ['bayL', 'bayR'], leg: ['leg', 'rod', 'foot'], legS: ['leg', 'rod', 'foot'], legL: ['leg', 'rod', 'foot'], roll1: ['steer', 'spin'], roll2: ['steer', 'spin'], roll3: ['steer', 'spin'], gearW: ['steer', 'spin'], gearL: ['steer', 'spin'] };
for (const id of process.argv.slice(2)) {
  const f = SRC + id + '.mjs'; if (!fs.existsSync(f)) { console.log(id, '還沒交件'); continue; } const code = fs.readFileSync(f, 'utf8').replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, '').replace(/'[^'\n]*'|"[^"\n]*"/g, "''"), hit = code.match(BAN); if (hit) { console.log(id, '拒收，出現', hit[0]); continue; }
  const { parts = {} } = await import('file:///' + f), bad = []; let sum = 0, n = 0;
  for (const p of PARTS.filter(p => p.maker === id)) for (const [a, b] of p.auto ? [[.5, .5], [1.5, 1.5]] : [[p.r0, p.r1]]) {
    if (!parts[p.id]) { bad.push(p.id + ' 缺件'); break; } try {
      const g = parts[p.id](T, p, a, b), B = new T.Box3().setFromObject(g), s = B.getSize(new T.Vector3()); let tri = 0; g.traverse(o => { if (!o.isMesh) return; const q = o.geometry; if (!q.attributes.uv || !q.attributes.normal) bad.push(p.id + ' 缺屬性'); if (!MAT.has(o.material.name)) bad.push(p.id + ' 材質 ' + o.material.name); if (q.attributes.position.array.some(x => !Number.isFinite(x))) bad.push(p.id + ' NaN'); tri += (q.index ? q.index.count : q.attributes.position.count) / 3; }); sum += tri; n++;
      if (!p.leg && !p.roll && !p.fin && (s.y < p.h * .9 || s.y > p.h * 1.35)) bad.push(`${p.id} 高 ${s.y.toFixed(2)}／${p.h}`); if (!p.side && !p.box && Math.max(s.x, s.z) / 2 > Math.max(a, b) * 1.3 + .05) bad.push(`${p.id} 太寬 ${(Math.max(s.x, s.z) / 2).toFixed(2)}／${Math.max(a, b)}`); if (tri > 18000) bad.push(p.id + ' 面數 ' + tri); for (const k of NEED[p.id] ?? []) if (!g.getObjectByName(k)) bad.push(p.id + ' 缺 ' + k);
    } catch (e) { bad.push(p.id + ' 失敗 ' + e.message); } }
  console.log(id, n, '件，平均', Math.round(sum / n), '面', bad.length ? '\n  ' + [...new Set(bad)].join('\n  ') : '全部合格'); if (bad.length) { console.log('  沒有放進遊戲，請先修好'); process.exitCode = 1; } else fs.copyFileSync(f, 'src/render/models/' + id + '.mjs');
}
