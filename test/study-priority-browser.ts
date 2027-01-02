// Compare the same shipped file/settings with isolated Chromium profiles. No player data.
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,basename,dirname} from 'node:path';import {pathToFileURL} from 'node:url';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,ms=120000){const deadline=Date.now()+ms;while(Date.now()<deadline){const v=await fn().catch(()=>false);if(v)return v;await sleep(140)}throw Error('page state timed out')}
const args=process.argv.slice(2),file=resolve(args.find(x=>!x.startsWith('--'))??'release/遠方有光.html');
const options=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium'].filter(Boolean);
let exe;for(const x of options){try{await access(x);exe=x;break}catch{}}
if(!exe)throw Error('Set CHROME to an installed Chromium executable');await access(file);
const profile=await mkdtemp(join(tmpdir(),'far-light-gallery-')),app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--force-device-scale-factor=1','--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const target=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
 function rpc(method,params={}){return new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>{pending.delete(id);rej(Error('timeout: '+method))},180000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({method,params,id}))})}
 async function ev(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});
 const {fixture}=await import('../tools/late-fixture.mjs'),f=fixture(),slot=JSON.parse(f.slot),saved=JSON.parse(f.fleet),b=slot.world.bases[0];
 const {Vessel}=await import('../src/sim/vessel.ts'),{make}=await import('../src/sim/design.ts'),{pack,unpack}=await import('../src/sim/fleet.ts');
 const old=unpack(saved[0]),v=new Vessel(make('研究驗收船',[],['crewL','labM','rtg','tank4']));v.body=old.body;v.t=old.t;v.phase='landed';v.restDir.copy(old.restDir);v.restR=old.restR;v.r.copy(old.r);v.feats.add('base:'+b.id);v.board(slot.world.people.slice(0,2).map(p=>p.id));v.food=100;
 saved[0]=pack('研究驗收船',v.design,v);b.studies=[{id:0,work:10},{id:4,work:12,sample:'實地冰樣'}];f.slot=JSON.stringify(slot);f.fleet=JSON.stringify(saved);
 await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('far-light-1-career',"+JSON.stringify(f.slot)+");localStorage.setItem('far-light-1-career-fleet',"+JSON.stringify(f.fleet)+")"});
 await rpc('Page.navigate',{url:pathToFileURL(file).href});await until(()=>ev("!!document.querySelector('#start .pick button')"));await ev("setTimeout(()=>document.querySelector('#start [data-m=career]').click(),0);true");
 await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"));await click('#film button:not([data-f])');await ev("document.querySelector('#tut button')?.click()");
 await click('[data-p=yard]');await until(()=>ev("!!document.querySelector('[data-v=\"desk:line\"]')"));await click('[data-v="desk:line"]');
 const targetSelector='[data-v="questionFirst:'+b.id+':4"]';await until(()=>ev('!!document.querySelector('+JSON.stringify(targetSelector)+')'));
 const info=await ev('document.querySelector('+JSON.stringify(targetSelector)+').parentElement.textContent');if(!info.includes('有效工日')||!info.includes('38.0 日')||!info.includes('18.0 日'))throw Error('study ETA mismatch: '+info);
 await click(targetSelector);const get=()=>JSON.parse(localStorage.getItem('far-light-1-career')).world.bases.find(b=>b.id==='b1').studies;await until(()=>ev('('+get+')()[0].id===4'));const got=await ev('('+get+')()');
 if(got[0].sample!=='實地冰樣'||got[0].work!==12||got[1].work!==10)throw Error('reorder lost reserved sample or saved work');if(errors.length)throw Error(errors.join(';'));console.log(JSON.stringify({before:38,after:18,order:got.map(x=>x.id),sample:got[0].sample,work:got.map(x=>x.work),uncaught:errors.length}));
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-gallery-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{})}


