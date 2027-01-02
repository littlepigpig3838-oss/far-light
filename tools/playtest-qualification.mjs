// Reproduce the real-player regression routes against ONE frozen build. No player profile used.
// Run from the project root: node tools/playtest-qualification.mjs [--slow-baseline]
// Automated routes are not human 1/5/10/20-hour playtime, and late-game saves are fixtures.
import {spawn} from 'node:child_process';import {mkdtemp,readFile,writeFile} from 'node:fs/promises';import {join,resolve} from 'node:path';import {tmpdir} from 'node:os';import {createHash} from 'node:crypto';
const dir=await mkdtemp(join(tmpdir(),'far-light-qualification-')),file=join(dir,'frozen.html'),snapshot=await readFile(resolve('release/遠方有光.html'));await writeFile(file,snapshot);
const sha=createHash('sha256').update(snapshot).digest('hex'),results=[],args=process.argv.slice(2);const expected=args.find(s=>s.startsWith('--expect='))?.slice(9)?.toLowerCase();if(expected&&expected!==sha)throw Error('Requested build '+expected+' but disk contains '+sha);console.log('Frozen build:',sha,'Artifacts:',dir);
async function route(label,viewport,flags,script='tools/playtest-viewport.mjs'){const start=Date.now(),parts=[];console.log('RUN',label);const p=spawn(process.execPath,[script,...(viewport?[viewport]:[]),'--product='+file,...flags],{windowsHide:true,stdio:['ignore','pipe','pipe']});
 for(const stream of [p.stdout,p.stderr]){stream.setEncoding('utf8');stream.on('data',s=>{parts.push(s);for(const line of s.split(/\r?\n/))if(/^(PASS|FAIL|isolated milestone evidence:)/.test(line))console.log(line.slice(0,420));});}
 const code=await new Promise((a,b)=>{p.once('error',b);p.once('close',a)}),log=parts.join('');await writeFile(join(dir,label+'.log'),log,'utf8');
 const r={label,passed:code===0&&(script!=='test/engagement-smoke.mjs'||log.includes('"pointer":true')),elapsedSec:Math.round((Date.now()-start)/1000)};results.push(r);await writeFile(join(dir,'summary.json'),JSON.stringify({sha,scope:'Fresh first flight, real fork, crash/retry; synthetic three bases and game-year simulation are explicitly not a continuous human career.',results},null,2));return {code,log};}
const safe=await route('01-earned-first-flight','1100x760',['--firstflight','--coachpace','--research-exit']),mdir=safe.log.match(/isolated milestone evidence:\s*([^\r\n]+)/)?.[1]?.trim();
if(safe.code===0&&mdir)for(const [i,b] of ['field','rocket1'].entries())await route((i+2).toString().padStart(2,'0')+'-earned-'+b,'900x700',['--earned='+join(mdir,'03-first-safe-return.json'),'--branch='+b,...(b==='rocket1'?['--fly-unlocked','--expect-passive-skip']:[])]);
await route('04-first-crash-and-retry','1100x760',['--mishap']);await route('05-investigation-and-deadline','800x600',['--decisions']);await route('06-real-archived-save-upgrade','390x844',['--archived']);await route('07-three-station-settlement','800x600',['--pacing']);await route('08-shortage-to-correct-supply','800x600',['--board']);
await route('09-old-earned-save-migration','900x700',['--earned='+resolve('test/qa-earned-v1-03-first-safe-return.json'),'--branch=rocket1']);
await route('10-pacing-first-viewport','800x600',['--pacedmenus']);
await route('11-qualified-work-choice','900x700',['--works']);
await route('12-lunar-field-real-pointer',null,[],'test/engagement-smoke.mjs');
if(args.includes('--slow-baseline'))await route('13-unaccelerated-first-flight','1100x760',['--firstflight']);console.log('Result:',results,'Reports:',dir);if(results.some(r=>!r.passed))process.exitCode=1;
