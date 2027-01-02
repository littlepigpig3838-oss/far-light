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
const profile=await mkdtemp(join(tmpdir(),'far-light-hq-perf-')),app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--force-device-scale-factor=1','--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const target=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
 function rpc(method,params={}){return new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>{pending.delete(id);rej(Error('timeout: '+method))},180000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({method,params,id}))})}
 async function ev(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});

 const {fixture}=await import('./late-fixture.mjs');
 for(const size of (args.includes('--large')?[1000]:[6,1000])){
  const f=fixture(),slot=JSON.parse(f.slot),sites=slot.world.bases;
  for(let j=0;j<sites.length;j++){const t=sites[j].town;t.sun=12;if(size===1000){
    t.radius=40;const count=Math.floor(size/sites.length)+(j===0?size%sites.length:0);
    t.cats=Array.from({length:count},(_,i)=>({id:10000*(j+1)+i,name:'住民'+j+'-'+i,role:i%9}));t.food=8000;t.water=600;t.age=32;t.study=1;
    // Stress occupied capacity and simulation with actual lots, not merely string length. No changes to player save.
    t.lots=t.lots.filter(l=>l.id===0);for(let n=0;n<80;n++){const k=n<16?25:n<32?12:n<48?10:n<64?3:n<72?6:[2,19,14,8,5,9,13,17][n-72];
     t.lots.push({id:100+n,k,x:-30+(n%12)*5,z:-30+Math.floor(n/12)*5,r:0,left:0});}t.serial=1000;
   }}
   const src="localStorage.setItem('far-light-1-career',"+JSON.stringify(JSON.stringify(slot))+");localStorage.setItem('far-light-1-career-fleet',"+JSON.stringify(f.fleet)+")";
   const on=await rpc('Page.addScriptToEvaluateOnNewDocument',{source:src});
   await rpc('Page.navigate',{url:pathToFileURL(file).href});
   await until(()=>ev("!!document.querySelector('#start [data-m=career]')"));await ev("setTimeout(()=>document.querySelector('#start [data-m=career]').click(),0);true");
   await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"),180000);
   await ev("document.querySelector('#film button:not([data-f])')?.click();document.querySelector('#tut button')?.click()");
   await click('[data-p="yard"]');await until(()=>ev("!!document.querySelector('[data-v=\"desk:village\"]')"));
   const measure=async(label,selector,ready)=>{await until(()=>ev('!!document.querySelector('+JSON.stringify(selector)+')'));const t=performance.now();
    const c=await ev(`(async()=>{const s=performance.now();document.querySelector(${JSON.stringify(selector)}).click();const end=performance.now();await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));return {handler:Math.round(end-s),paint:Math.round(performance.now()-s)}})()`);
    await until(()=>ev(ready));const elapsed=Math.round(performance.now()-t),nodes=await ev("document.querySelector('#hq').querySelectorAll('*').length");
    const out={residents:size,sites:sites.length,label,...c,wall:elapsed,nodes};console.log(JSON.stringify(out));return out;};
   await measure('settlement + services','[data-v="desk:village"]',"!!document.querySelector('[data-service-site]')");
   await measure('rescue quotation shortcut','[data-v="quickService"]',"!!document.querySelector('[data-service-site=\"b1\"] [data-service-kind=\"rescue\"][open]')");
   await measure('all-station monitor','[data-v="desk:network"]',"document.querySelector('#hq').textContent.includes('全站監控')");
   await measure('reopen settlement','[data-v="desk:village"]',"!!document.querySelector('[data-service-site]')");
   await click('#hq [data-h=menu]');await measure('research page','[data-p="tech"]',"!!document.querySelector('[data-h=techAtlas]')");
   await measure('technology atlas','[data-h="techAtlas"]',"!!document.querySelector('#atlasRows')&&document.querySelector('#atlasRows').children.length>0");
   await rpc('Page.removeScriptToEvaluateOnNewDocument',{identifier:on.identifier});
 }
 if(errors.length)throw Error(errors.join('\n'));console.log('HQ latency benchmark done (real bundled HTML, disposable profile; no actual save touched)');
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-hq-perf-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});}

