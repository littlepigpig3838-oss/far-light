// Smoke the actual standalone file in a disposable Chrome profile, never a player save.
import {spawn} from 'node:child_process';
import {mkdtemp,access,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';import {pathToFileURL} from 'node:url';
const old=false,late=true,free=false,own=process.argv.includes('--own');
const candidates=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean);
let exe;for(const x of candidates)try{await access(x);exe=x;break}catch{}
if(!exe)throw Error('Set CHROME to a locally installed Chromium executable');
const profile=await mkdtemp(join(tmpdir(),'far-light-smoke-port-')),file=resolve('release/遠方有光.html');await access(file);
const app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--window-size=800,600','--force-device-scale-factor=1','--autoplay-policy=no-user-gesture-required','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
const wait=ms=>new Promise(r=>setTimeout(r,ms)); const errors=[];
async function until(fn,ms=35000){const end=Date.now()+ms;let val;while(Date.now()<end){try{if(val=await fn())return val}catch{}await wait(120)}throw Error('timed out waiting for page state');}
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const tab=await until(async()=>(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));
 ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej;});let seq=0;const waiting=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&waiting.has(m.id)){waiting.get(m.id)(m);waiting.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);};
 function rpc(method,params={}){const id=++seq;return new Promise((res,rej)=>{const timer=setTimeout(()=>{waiting.delete(id);rej(Error('CDP timeout: '+method))},120000);waiting.set(id,m=>{clearTimeout(timer);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({id,method,params}));});}
 const run=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value;};
 await rpc('Page.enable');await rpc('Runtime.enable');await rpc('Page.addScriptToEvaluateOnNewDocument',{source:"try{localStorage.setItem('far-light-1-nofile','1')}catch{}"});if(late||old){const f=await fixture();await rpc('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('far-light-1-career',${JSON.stringify(f.slot)});localStorage.setItem('far-light-1-career-fleet',${JSON.stringify(f.fleet)})}catch{}`});}await rpc('Page.navigate',{url:pathToFileURL(file).href});
 await until(()=>run("!!document.querySelector('#start .pick button')"));
 console.log('release title:',await run('document.title'));
 await run(`setTimeout(()=>document.querySelector('#start [data-m="${free?'free':'career'}"]').click(),0);true`);
 await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"),120000);
 await run("document.querySelector('#film button:not([data-f])')?.click()");
 const click=sel=>run(`document.querySelector(${JSON.stringify(sel)})?.click()`);
 await run("(()=>{const b=document.querySelector('#tut button');if(b?.getClientRects().length)b.click()})()");

 await click('[data-p="yard"]');await until(()=>run("!!document.querySelector('[data-v=\"desk:line\"]')"));await click('[data-v="desk:line"]');await until(()=>run("!!document.querySelector('#destb1')"));
 const get=()=>JSON.parse(localStorage.getItem('far-light-1-career'));const initial=await run(`JSON.parse((${get})().career).funds`);
 await run("document.querySelector('#destb1').value='b2';document.querySelector('#mixb1').value='mix'");await click('[data-v="batch:b1:"]');
 await until(()=>run("document.querySelector('#ask')?.textContent.includes('調運原料')"));await click('#ask [data-id="yes"]');await until(()=>run("document.querySelector('#ask')?.textContent.includes('選擇實際承運船')"));
 console.log('carrier choices:',await run("Array.from(document.querySelectorAll('#ask button')).map(x=>[x.dataset.id,x.textContent,x.disabled])"));
 if(own)await click('#ask [data-id="0"]');else await click('#ask [data-id="contract"]');
 await until(()=>run(`!!(${get})().world.portRuns?.length&&!!(${get})().world.bases[1].plant.cargo`));
 const p=await run(`({r:(${get})().world.portRuns[0],funds:JSON.parse((${get})().career).funds})`);
 if(own?(!p.r.carrier||p.funds!==initial):(!p.r.fee||p.funds!==initial-p.r.fee))throw Error('paid carrier mismatch: '+JSON.stringify(p));console.log('PASS shipping transaction, carrier locks and actual charge',p.r.carrierName,p.r.fee);
 await click('[data-v="portLedger"]');await until(()=>run("document.querySelector('#ask')?.textContent.includes('共同港口航班')"));
 if(own){if(!await run("localStorage.getItem('far-light-1-career-fleet').includes('freight:carrier:')"))throw Error('carrier tag not saved');await click('#ask [data-id=no]');await click('#hq [data-h=menu]');await run("if(document.querySelector('#ships').hidden)document.querySelector('[data-b=ships]').click()");console.log('ship panel',await run("({hidden:document.querySelector('#ships').hidden,buttons:Array.from(document.querySelectorAll('#ships [data-ship]')).map(x=>[x.dataset.ship,x.parentElement.textContent])})"));await until(()=>run("Array.from(document.querySelectorAll('#ships .row')).some(x=>x.textContent.includes('驗收真購貨運船'))"));await run("Array.from(document.querySelectorAll('#ships .row')).find(x=>x.textContent.includes('驗收真購貨運船')).querySelector('button').click()");await until(()=>run("document.body.textContent.includes('返航前不能接手')"));if(await run("document.querySelector('#menu').style.display==='none'"))throw Error('reserved carrier entered direct control');console.log('PASS real resume button refuses booked physical carrier; fleet tag preserved');}
 if(errors.length)throw Error(errors.join('\n'));console.log('PASS real release port carrier action');
}finally{ws?.close();app.kill();await wait(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-smoke-port-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{});}
async function fixture(){
 const f=(await import('../tools/late-fixture.mjs')).fixture(),slot=JSON.parse(f.slot),fleet=JSON.parse(f.fleet);
 const {make}=await import('../src/sim/design.ts'),{Vessel}=await import('../src/sim/vessel.ts'),{pack,unpack}=await import('../src/sim/fleet.ts');
 const before=unpack(fleet[0]),v=new Vessel(make('驗收真購貨運船',[],[['probe',{p:'dish',a:0},{p:'rtg',a:3.14}],['tank4',{p:'fieldPod',n:2,a:1.57}],'spike']));
 v.body=before.body;v.phase='landed';v.r.copy(before.r);v.t=before.t;v.restDir.copy(before.restDir);v.restR=before.restR;v.restQ.copy(before.restQ);v.feats=new Set(before.feats);v.feats.add('lau:1');v.board([]);
 const wallet=JSON.parse(slot.career);wallet.lau={'1':{loan:false,share:1,flew:{},called:{},k:'fixture'}};wallet.launches=1;slot.career=JSON.stringify(wallet);
 fleet[0]=pack(v.design.name,v.design,v);return {slot:JSON.stringify(slot),fleet:JSON.stringify(fleet)};
}



