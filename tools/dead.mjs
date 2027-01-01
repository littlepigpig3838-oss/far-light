// 找出沒有人用的匯出、CSS id／class：node tools/dead.mjs
import { readFileSync, readdirSync, statSync } from 'node:fs';
const walk = d => readdirSync(d).flatMap(f => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : /\.(ts|mjs|css)$/.test(f) ? [p] : []; });
const S = walk('src').map(p => [p, readFileSync(p, 'utf8')]), T = [...walk('test'), ...walk('tools')].map(p => readFileSync(p, 'utf8')).join('\n'), html = readFileSync('index.html', 'utf8'), ts = S.filter(([p]) => !p.endsWith('.css')), all = ts.map(x => x[1]).join('\n') + html, css = S.filter(([p]) => p.endsWith('.css')).map(x => x[1]).join('\n') + (html.match(/<style>[\s\S]*?<\/style>/g) ?? []).join('');
const count = (t, n) => (t.match(new RegExp(`(?<![\\w$])${n.replace('$', '\\$')}(?![\\w$])`, 'g')) ?? []).length;
for (const [p, t] of ts) for (const m of t.matchAll(/export (?:async )?(?:const|let|function|class|interface|type) (\w+)/g)) if (count(all, m[1]) < 2) console.log('沒用', p, m[1], count(T, m[1]) ? '（只有測試或工具用）' : '');
const code = ts.map(x => x[1]).join('\n') + html.replace(/<style>[\s\S]*?<\/style>/g, '');
const ids = new Set([...css.matchAll(/#([a-zA-Z][\w-]*)/g)].map(m => m[1]).filter(x => !/^[0-9a-fA-F]{3,8}$/.test(x))), cls = new Set([...css.replace(/url\([^)]*\)/g, '').matchAll(/\.([a-zA-Z][\w-]*)/g)].map(m => m[1]));
for (const x of [...ids, ...cls]) if (!new RegExp(`(?<![\\w-])${x}(?![\\w-])`).test(code)) console.log('CSS 沒用', x);
