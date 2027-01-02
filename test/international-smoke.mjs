// Actual standalone release; synthetic isolated storage, never the player's save.
import {spawn} from 'node:child_process';import {mkdtemp,access,readFile,rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';import {join,resolve,dirname,basename} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {fixture} from '../tools/late-fixture.mjs';
const f=fixture(),slot=JSON.parse(f.slot),w=slot.world,b=w.bases[0];for(const n of ['north','iron','sand']){w.ties[n].n=1;w.ties[n].deal=['share']}
 b.town.cats.push({id:31,name:'驗收工程師',role:2},{id:32,name:'驗收物流員',role:4});b.town.lots.push({id:99,k:9,x:12,z:12,r:0,left:0});
 const original=JSON.parse(slot.career).funds;
const candidates=[process.env.CHROME,process.env.ProgramFiles&&join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),process.env['ProgramFiles(x86)']&&join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe'),'/usr/bin/chromium','/usr/bin/google-chrome'].filter(Boolean);
let exe;for(const x of candidates)try{await access(x);exe=x;break}catch{}if(!exe)throw Error('Need local Chromium');
const profile=await mkdtemp(join(tmpdir(),'far-light-intl-')),file=resolve('release/遠方有光.html');await access(file);
const app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking','--enable-unsafe-swiftshader','--window-size=900,700','--force-device-scale-factor=1','about:blank'],{windowsHide:true,stdio:'ignore'});let ws;
const wait=ms=>new Promise(r=>setTimeout(r,ms));const errors=[];async function until(fn,ms=120000){const end=Date.now()+ms;while(Date.now()<end){try{const v=await fn();if(v)return v}catch{}await wait(150)}throw Error('timed out waiting for Intl UI')}
try{
 const port=await until(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0]);
 const tab=await until(async()=>(await (await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(x=>x.type==='page'));ws=new WebSocket(tab.webSocketDebuggerUrl);await new Promise((res,rej)=>{ws.onopen=res;ws.onerror=rej});let serial=0;const pending=new Map();
 ws.onmessage=e=>{const m=JSON.parse(e.data);if(m.id&&pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text)};
 function rpc(method,params={}){const id=++serial;return new Promise((res,rej)=>{const timer=setTimeout(()=>{pending.delete(id);rej(Error('timeout '+method))},120000);pending.set(id,m=>{clearTimeout(timer);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({id,method,params}))})}
 const run=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.text);return r.result.value};
 const click=async sel=>run(`(()=>{let b=document.querySelector(${JSON.stringify(sel)});if(!b)return false;for(let x=b.parentElement;x;x=x.parentElement)if(x.tagName==='DETAILS')x.open=true;b.click();return true})()`);
 await rpc('Page.enable');await rpc('Runtime.enable');const preload=await rpc('Page.addScriptToEvaluateOnNewDocument',{source:`try{localStorage.setItem('far-light-1-nofile','1');localStorage.setItem('far-light-1-career',${JSON.stringify(JSON.stringify(slot))});localStorage.setItem('far-light-1-career-fleet',${JSON.stringify(f.fleet)})}catch{}`});
 await rpc('Page.navigate',{url:pathToFileURL(file).href});await until(()=>run("!!document.querySelector('#start [data-m=career]')"));await click('#start [data-m=career]');await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"));
 await run("document.querySelector('#film button:not([data-f])')?.click();(()=>{const b=document.querySelector('#tut button');if(b?.getClientRects().length)b.click()})()");
 await click('[data-p="yard"]');await until(()=>run("!!document.querySelector('[data-v=\"desk:village\"]')"));await click('[data-v="desk:village"]');
 await until(()=>run("!!document.querySelector('[data-v=\"intlBook:b1:build\"]')"));await click('[data-v="intlBook:b1:build"]');
 const get="JSON.parse(localStorage.getItem('far-light-1-career'))";
 await until(()=>run(`${get}.world.international?.orders.some(o=>o.kind==='build'&&o.phase==='active')`));
 const after=await run(`({funds:JSON.parse(${get}.career).funds,order:${get}.world.international.orders[0],seats:${get}.world.bases[0].town.cats.length,market:${get}.world.done['service:reserved:joint:build']})`);
 assert.equal(after.funds,original-65);assert.equal(after.order.paid,0);assert.equal(after.seats,4);assert.equal(after.market,1);console.log('PASS actual international booking, fee and worker')
 const id=after.order.uid;await click('[data-v="intlStop:b1:'+id+'"]');await until(()=>run(`${get}.world.international.orders[0].phase==='cancel'`));assert.equal(await run(`${get}.world.done['service:reserved:joint:build']`),1);console.log('PASS cancellation preserves finite slot')
 await rpc('Page.removeScriptToEvaluateOnNewDocument',{identifier:preload.identifier});await rpc('Page.reload');await until(()=>run("!!document.querySelector('#start [data-m=career]')"));await click('#start [data-m=career]');await until(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"));
 assert.equal(await run(`${get}.world.international.orders[0].phase`),'cancel');assert.equal(await run(`JSON.parse(${get}.career).funds`),original-65);assert.deepEqual(errors,[]);
 console.log('PASS actual standalone international booking, finite market, no extra residents, exact fee, cancellation, reload; no uncaught errors');
}finally{ws?.close();app.kill();await wait(500);if(dirname(resolve(profile))===resolve(tmpdir())&&basename(profile).startsWith('far-light-intl-'))await rm(profile,{recursive:true,force:true,maxRetries:3,retryDelay:200}).catch(()=>{})}

