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
const e={id:'real-crash-on-test-flight',kind:'wreck',body:'near',name:'迴音號',at:984,dir:[0,1,0]};
 const {fixture}=await import('../tools/late-fixture.mjs'),f=fixture(),slot=JSON.parse(f.slot);
 slot.world.exhibitBook={seen:[e]};slot.flags=[{b:'near',d:[1,0,0],name:'舊遠征旗',yaw:0}];f.slot=JSON.stringify(slot);
 await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"localStorage.setItem('far-light-1-career',"+JSON.stringify(f.slot)+");localStorage.setItem('far-light-1-career-fleet',"+JSON.stringify(f.fleet)+")"});
 await rpc('Page.navigate',{url:pathToFileURL(file).href});await until(()=>ev("!!document.querySelector('#start .pick button')"));await ev("setTimeout(()=>document.querySelector('#start [data-m=career]').click(),0);true");
 await until(()=>ev("document.body.classList.contains('ready')&&!document.querySelector('#start')"));await click('#film button:not([data-f])');await ev("document.querySelector('#tut button')?.click()");
 await click('[data-p=museum]');await until(()=>ev("!!document.querySelector('[data-v=exhibits]')"));await click('[data-v=exhibits]');await until(()=>ev("!!document.querySelector('#exhibit-hall canvas')"));
 const list=await ev("Array.from(document.querySelectorAll('#exhibit-hall select option'),o=>o.textContent)");if(!list.some(s=>s.includes('迴音號'))||!list.some(s=>s.includes('舊遠征旗')))throw Error('missing attested exhibit');
 await click('[data-e=front]');await click('[data-e=side]');await click('[data-e=top]');await click('[data-e=keep]');await until(()=>ev("document.querySelector('.ex-status')?.textContent.includes('已記下')"));
 await click('[data-e=photo]');await until(()=>ev("document.querySelector('.ex-status')?.textContent.includes('已收入')"));
 let data=await ev("JSON.parse(localStorage.getItem('far-light-1-career')).world");if(data.photos.at(-1)?.ship!=='迴音號'||data.exhibitBook.views[e.id].pitch!==1.32)throw Error('photo/view save mismatch');
 await ev("const sel=document.querySelector('#exhibit-hall select');sel.selectedIndex=1;sel.dispatchEvent(new Event('change'))");
 if(!await ev("document.querySelector('.ex-info').textContent.includes('日期未記載')"))throw Error('historic flag given invented date');
 await click('[data-e=close]');await click('[data-v=exhibits]');await until(()=>ev("!!document.querySelector('#exhibit-hall canvas')"));await click('[data-e=close]');
 if(errors.length)throw Error(errors.join(';'));console.log(JSON.stringify({flag:'unspecified date preserved',wreck:e.name,photo:data.photos.at(-1).id,angle:data.exhibitBook.views[e.id],renderer:'rebuilt after reopening',uncaught:errors.length}));
}finally{ws?.close();app.kill();await sleep(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-gallery-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:300}).catch(()=>{})}

