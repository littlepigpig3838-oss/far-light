import { make } from '../src/sim/design.ts'; import { trial } from '../src/sim/guide.ts'; const Q = Math.PI / 4, leg = { p: 'leg', y: -.1, a: Q, n: 4 }, fin = { p: 'fin', a: Q, n: 4 };
const V: any[] = [
 ['少一桶升空', ['pod','dec','tank2',['tank2',leg],'night','dec','tank4','tank4','dawn','dec','tankA','tankL','tankL',['tankL',fin],'mammoth']],
 ['少一桶轉移', ['pod','dec','tank2',['tank2',leg],'night','dec','tank4','dawn','dec','tankA','tankL','tankL',['tankL',fin],'mammoth']],
 ['登月艙較大', ['pod','dec','tank4',['tank2',leg],'night','dec','tank4','tank4','dawn','dec','tankA','tankL','tankL','tankL',['tankL',fin],'mammoth']],
 ['大推力登月', ['pod','dec','tank4',['tank4',leg],'dawn','dec','tankA','tankL','tankL',['tankL',fin],'mammoth']],
 ['登月艙小', ['pod','dec',['tank2',leg],'night','dec','tank4','tank4','dawn','dec','tankA','tankL','tankL',['tankL',fin],'mammoth']],
 ['沒腳架', ['pod','dec','tank2','tank2','night','dec','tank4','tank4','dawn','dec','tankA','tankL','tankL',['tankL',fin],'mammoth']]];
for (const [n, d] of V) { const t = performance.now(); try { const r = trial(make(n, ['chute'], d), true); console.log(n, r.moon, r.safe, r.dvOrbit | 0, r.cause, performance.now() - t | 0, 'ms'); } catch (e) { console.log(n, String(e).slice(0, 200)); } }
