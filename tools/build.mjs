// 打包成單一 HTML，直接點兩下就能玩
import { build } from 'vite'; import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
const r = await build({ configFile: false, logLevel: 'warn', define: { 'import.meta.env.DEV': 'false' }, build: { write: false, target: 'es2022', lib: { entry: 'src/main.ts', formats: ['es'] } } });
const js = (Array.isArray(r) ? r[0] : r).output[0].code.replace(/<\/script/gi, '<\\/script');
const h = readFileSync('index.html', 'utf8').replace('<link rel="stylesheet" href="/src/ui/skin.css">', () => `<style>${readFileSync('src/ui/skin.css', 'utf8')}\n${readFileSync('src/ui/village.css','utf8')}</style>`).replace('<script type="module" src="/src/main.ts"></script>', () => `<script type="module">${js}</script>`);
mkdirSync('release', { recursive: true }); writeFileSync('release/遠方有光.html', h); console.log((h.length / 1e6).toFixed(2), 'MB');
