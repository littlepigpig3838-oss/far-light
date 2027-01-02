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
const profile=await mkdtemp(join(tmpdir(),'far-light-runway-smoke-')),app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--force-device-scale-factor=1','--window-size=800,600','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const target=await until(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(target.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let seq=0;const pending=new Map(),errors=[];
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
 function rpc(method,params={}){return new Promise((res,rej)=>{const id=++seq,tm=setTimeout(()=>{pending.delete(id);rej(Error('timeout: '+method))},180000);pending.set(id,m=>{clearTimeout(tm);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({method,params,id}))})}
 async function ev(expression){const r=await rpc('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value}
 const click=s=>ev('document.querySelector('+JSON.stringify(s)+')?.click()');
 await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});

 const {createHash}=await import('node:crypto');const sha=createHash('sha256').update(await readFile(file)).digest('hex');console.log('release SHA256',sha);
 await rpc('Page.navigate',{url:pathToFileURL(file).href});
 await until(()=>ev("!!document.querySelector('#start [data-m=free]')"));await ev("setTimeout(()=>document.querySelector('#start [data-m=free]').click(),0);true");
 await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"),180000);
 await ev("document.querySelector('#film button:not([data-f])')?.click()");
 await click('[data-p="hangar"]');await until(()=>ev("!!document.querySelector('#vab')&&document.querySelector('#vab').style.display!=='none'"));
 for(const plane of ['信天翁','海燕']){
  await click('#vab [data-a=load]');await until(()=>ev("document.querySelector('#vshelf').style.display==='grid'"));
  const found=await ev(`Array.from(document.querySelectorAll('#vshelf [data-a=open]')).some(b=>b.querySelector('b')?.textContent===${JSON.stringify(plane)})`);
  if(!found)throw Error('Sample absent: '+plane);
  await ev(`Array.from(document.querySelectorAll('#vshelf [data-a=open]')).find(b=>b.querySelector('b')?.textContent===${JSON.stringify(plane)}).click()`);
  await until(()=>ev("document.querySelector('#vshelf').style.display==='none'"));await ev("if(document.querySelector('#vrep').style.display==='none')document.querySelector('#vrepb').click()");
  const text=await until(()=>ev("(()=>{const h=Array.from(document.querySelectorAll('#vrep h3')).find(h=>h.textContent==='電腦試飛');const v=h?.nextElementSibling?.textContent;return v?.includes('跑道起飛驗證')?v:null})()"));
  if(!text.includes('已離地並完成 100 公尺短爬升')||text.includes('飛不起來')||text.includes('能進入軌道')||!text.includes('不驗證航程、著陸或入軌'))throw Error(plane+': '+text);
  console.log('PASS',plane,text);
 }
 const shaAfter=createHash('sha256').update(await readFile(file)).digest('hex');if(shaAfter!==sha)throw Error('release changed during test');
 if(errors.length)throw Error(errors.join('\n'));console.log('PASS both real VAB runway reports, frozen HTML untouched, no uncaught page errors');
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-runway-smoke-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});}

