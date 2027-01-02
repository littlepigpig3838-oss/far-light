// Visual QA: isolated profile and synthetic archive access; never edits actual player saves.
// No DOM activation, no changes to production source. Run: node tools/playtest-visual-cinema.mjs --product=... --expect=... [--intro] [--mobile] [--subset=lift,end,...]
import {spawn} from 'node:child_process';import {readFile,writeFile,mkdtemp,access,mkdir} from 'node:fs/promises';import {join,resolve} from 'node:path';import{tmpdir}from'node:os';import{pathToFileURL}from'node:url';import{createHash}from'node:crypto';import assert from'node:assert/strict';
import {SCENES} from '../src/ui/scenes.ts';import{CLUES}from'../src/sim/clue.ts';import{Career}from'../src/sim/career.ts';import{Knowledge}from'../src/sim/knowledge.ts';import{newWorld}from'../src/sim/world.ts';
const arg=p=>process.argv.find(x=>x.startsWith('--'+p+'='))?.slice(p.length+3);
const product=await readFile(resolve(arg('product')||'release/遠方有光.html')),sha=createHash('sha256').update(product).digest('hex');assert.equal(sha,arg('expect'),'must test exact frozen version');
const mobile=process.argv.includes('--mobile'),intro=process.argv.includes('--intro'),bench=process.argv.includes('--bench-ending'),[W,H]=(arg('size')||(mobile?'390x844':'1280x800')).split('x').map(Number),dir=await mkdtemp(join(tmpdir(),'far-light-cinema-qa-')),profile=join(dir,'profile'),file=join(dir,'frozen.html');await writeFile(file,product);
let exe;for(const x of [process.env.CHROME,join(process.env.ProgramFiles,'Google/Chrome/Application/chrome.exe'),join(process.env['ProgramFiles(x86)'],'Microsoft/Edge/Application/msedge.exe')].filter(Boolean))try{await access(x);exe=x;break}catch{}assert.ok(exe);
const app=spawn(exe,['--headless=new','--remote-debugging-port=0','--remote-debugging-address=127.0.0.1','--user-data-dir='+profile,'--no-first-run','--no-default-browser-check','--disable-background-networking',...(bench?['--force-device-scale-factor=1']:['--enable-unsafe-swiftshader']),'--window-size='+W+','+H,'about:blank'],{windowsHide:true,stdio:'ignore'});let ws;const sleep=n=>new Promise(r=>setTimeout(r,n));
const results=[],errors=[],consoleErrors=[],net=[],screens=[];let gpu=null;const report=()=>writeFile(join(dir,'report.json'),JSON.stringify({sha,viewport:[W,H],syntheticArchive:!intro,results,errors,consoleErrors,net,screens,gpu},null,2));
console.log('Frozen cinematic QA',sha,dir);
async function wait(fn,label,ms=50000){const t=Date.now()+ms;let last;while(Date.now()<t){try{const a=await fn();if(a)return a}catch(e){last=e.message}await sleep(90)}throw Error('Timeout '+label+' '+(last||''))}
try {
const port=await wait(async()=>+(await readFile(join(profile,'DevToolsActivePort'),'utf8')).split('\n')[0],'browser'),page=await wait(async()=>(await(await fetch('http://127.0.0.1:'+port+'/json/list')).json()).find(t=>t.type==='page'),'page');
ws=new WebSocket(page.webSocketDebuggerUrl);await new Promise((a,b)=>{ws.onopen=a;ws.onerror=b});let seq=0,recording=null;const pending=new Map();
ws.onmessage=e=>{const m=JSON.parse(e.data);if(pending.has(m.id)){pending.get(m.id)(m);pending.delete(m.id)}if(m.method==='Page.screencastFrame'){const rec=recording;if(rec){const {data,metadata,sessionId}=m.params,n=rec.frames.length,time=metadata.timestamp;const name=String(n).padStart(5,'0')+'.jpg';rec.frames.push({name,t:time,timestamp:time});rec.writes.push(writeFile(join(rec.path,name),Buffer.from(data,'base64')))}ws.send(JSON.stringify({id:++seq,method:'Page.screencastFrameAck',params:{sessionId:m.params.sessionId}}));}if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);if(m.method==='Runtime.consoleAPICalled'&&m.params.type==='error')consoleErrors.push(m.params.args.map(x=>x.description||x.value).join(' '));if(m.method==='Network.requestWillBeSent'&&/^https?:/.test(m.params.request.url))net.push(m.params.request.url)};
const rpc=(method,params={})=>new Promise((res,rej)=>{const id=++seq,t=setTimeout(()=>rej(Error(method)),bench?180000:90000);pending.set(id,m=>{clearTimeout(t);m.error?rej(Error(m.error.message)):res(m.result)});ws.send(JSON.stringify({id,method,params}))});
const run=async expression=>{const r=await rpc('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true});if(r.exceptionDetails)throw Error(r.exceptionDetails.exception?.description??r.exceptionDetails.text);return r.result.value};
await rpc('Runtime.enable');await rpc('Page.enable');await rpc('Network.enable');await rpc('Emulation.setDeviceMetricsOverride',{width:W,height:H,deviceScaleFactor:1,mobile:false});if(mobile)await rpc('Emulation.setTouchEmulationEnabled',{enabled:true,maxTouchPoints:1});
let source="try{localStorage.setItem('far-light-1-nofile','1');}catch{}";
if(bench)source+=";try{localStorage.setItem('far-light-visual-v1',JSON.stringify({quality:'balanced',motion:'normal'}))}catch{};window.__frameDraw={draw:0,tris:0};for(const key of ['drawArrays','drawElements','drawArraysInstanced','drawElementsInstanced']){const proto=WebGL2RenderingContext.prototype,f=proto[key];if(typeof f==='function')proto[key]=function(...a){window.__frameDraw.draw++;if(a[0]===4)window.__frameDraw.tris+=Math.floor((key.startsWith('drawElements')?a[1]:a[2])/3)*(key.endsWith('Instanced')?a[key.startsWith('drawElements')?4:3]:1);return f.apply(this,a);}}";
if(!intro){const c=new Career(),w=newWorld(),k=new Knowledge();c.seen=true;c.launches=12;c.funds=777;c.rp=33;if(!bench){c.best['job:resc']=1;c.lost=1;}const best={intro:1};for(const id of Object.keys(SCENES))if(id!=='end'||bench)best['film:'+id]=1;if(!bench){delete best['film:build_complete'];best['visual:build_complete']=1;}const fixture=JSON.stringify({know:k.save(),world:w,career:c.save(),best,sci:{},flags:[],museum:[],quest:bench?[]:CLUES.map(x=>x.id),digs:[]});source+=";if(location.protocol==='file:'&&!sessionStorage.qaCinemaLoaded){localStorage.setItem('far-light-1-career',"+JSON.stringify(fixture)+");sessionStorage.qaCinemaLoaded='1'}";}
await rpc('Page.addScriptToEvaluateOnNewDocument',{source});await rpc('Page.navigate',{url:pathToFileURL(file).href});
const vis=s=>run("!!Array.from(document.querySelectorAll("+JSON.stringify(s)+")).find(x=>x.getClientRects().length&&getComputedStyle(x).visibility==='visible')");
const hit=(s,scroll=true)=>run('('+((s,scroll)=>{const e=Array.from(document.querySelectorAll(s)).find(x=>x.getClientRects().length&&getComputedStyle(x).visibility==='visible');if(!e)return null;if(scroll)e.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'});const r=e.getBoundingClientRect(),a=[];for(const fx of [.5,.25,.75])for(const fy of [.5,.25,.75]){const x=r.x+r.width*fx,y=r.y+r.height*fy;if(x<0||y<0||x>=innerWidth||y>=innerHeight)continue;const p=document.elementFromPoint(x,y);if(e.contains(p))return {x,y};a.push(p?.outerHTML.slice(0,120))}return {blocked:a,rect:[r.x,r.y,r.width,r.height]}}).toString()+')('+JSON.stringify(s)+','+scroll+')');
const press=async ({x,y},touch=false)=>{if(touch){await rpc('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x,y}]});await rpc('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});return}for(const [type,buttons] of [['mousePressed',1],['mouseReleased',0]])await rpc('Input.dispatchMouseEvent',{type,x,y,button:'left',buttons,clickCount:1})};
const click=async s=>{let p=await hit(s);assert.ok(p&&!p.blocked,'pointer '+s+': '+JSON.stringify(p));await press(p,mobile)};
const key=async (key,code=key,v=27)=>{for(const type of ['keyDown','keyUp'])await rpc('Input.dispatchKeyEvent',{type,key,code,windowsVirtualKeyCode:v,nativeVirtualKeyCode:v})};
const snap=async label=>{const p=join(dir,label+'.png'),r=await rpc('Page.captureScreenshot',{format:'png',fromSurface:true});await writeFile(p,Buffer.from(r.data,'base64'));screens.push({label,path:p});return p};
const active=()=>run("document.body.classList.contains('film')&&getComputedStyle(document.querySelector('#film')).display!=='none'");
const subtitle=()=>run("document.querySelector('#film p')?.textContent");
const core=()=>run("(()=>{const s=JSON.parse(localStorage.getItem('far-light-1-career')||'null');if(!s)return null;const c=JSON.parse(s.career),k=typeof s.know==='string'?JSON.parse(s.know):s.know;return {day:s.world.day,funds:c.funds,rp:c.rp,month:c.month,launches:c.launches,jobs:c.jobs,tech:c.tech,mine:c.mine,quest:s.quest,world:s.world,know:k,fleet:JSON.parse(localStorage.getItem('far-light-1-career-fleet')||'[]')}})()");
const clearGuide=async()=>{if(await vis('#tut button')){await click('#tut button');await sleep(150)}};
const boot=async()=>{await wait(()=>vis('#start [data-m=career]'),'title');if(await run("document.querySelector('#start')?.dataset.premierePlaying==='1'"))await click('[data-premiere-replay]');await click('#start [data-m=career]');await wait(()=>run("document.body.classList.contains('ready')&&!document.querySelector('#start')"),'loaded playable game',120000);if(await active())await click('#film button:not([data-f])');await clearGuide()};
const movieLabel=()=>run("document.querySelector('#start')?.dataset.premiereShot");
const layout=()=>run("(()=>{const button=Array.from(document.querySelectorAll('#film button')).filter(b=>b.getClientRects().length).map(b=>{const r=b.getBoundingClientRect();return {s:b.textContent,x:r.x,y:r.y,w:r.width,h:r.height}});const a=document.querySelector('#film p').getBoundingClientRect();return {button,sub:{x:a.x,y:a.y,w:a.width,h:a.height},width:innerWidth,height:innerHeight}})()");
const checkLayout=async()=>{const a=await layout(),q=a.sub;assert.ok(q.x>=0&&q.y>=0&&q.x+q.w<=W+1&&q.y+q.h<=H+1,'subtitle clipped '+JSON.stringify(a));for(const b of a.button){assert.ok(b.x>=0&&b.y>=0&&b.x+b.w<=W+1&&b.y+b.h<=H+1,'button clipped '+JSON.stringify(a));for(const c of a.button)if(b!==c)assert.ok(b.x+b.w<=c.x+1||c.x+c.w<=b.x+1||b.y+b.h<=c.y+1||c.y+c.h<=b.y+1,'button overlap '+JSON.stringify(a));}return a;};
if(bench){
 gpu=await run("(()=>{const c=document.createElement('canvas'),g=c.getContext('webgl2');if(!g)return 'no WebGL2';const e=g.getExtension('WEBGL_debug_renderer_info'),r=e?g.getParameter(e.UNMASKED_RENDERER_WEBGL):g.getParameter(g.RENDERER);g.getExtension('WEBGL_lose_context')?.loseContext();return r})()");await boot();
 for(let i=0;i<3;i++){if(!await vis('[data-h=film][data-v=end]')){await clearGuide();await wait(()=>vis('[data-p=log]'),'archive entry');await click('[data-p=log]');}await wait(()=>vis('[data-h=film][data-v=end]'),'archive end');await click('[data-h=film][data-v=end]');await wait(active,'ending archive opened');await sleep(500);const m=await run(`new Promise(done=>{const a=[],d=[],tr=[];let t=performance.now(),p={...window.__frameDraw};function f(now){if(!document.body.classList.contains('film')){done({invalid:'movie finished before sample',n:a.length});return;}if(now<=t){requestAnimationFrame(f);return;}a.push(now-t);d.push(window.__frameDraw.draw-p.draw);tr.push(window.__frameDraw.tris-p.tris);p={...window.__frameDraw};t=now;if(a.length<180)requestAnimationFrame(f);else{const s=a.slice().sort((x,y)=>x-y),q=p=>s[Math.min(s.length-1,Math.floor(s.length*p))];done({n:a.length,p50:q(.5),p95:q(.95),mean:a.reduce((x,y)=>x+y,0)/a.length,over50:a.filter(x=>x>50).length,drawCalls:d.reduce((x,y)=>x+y,0)/d.length,trianglesApprox:tr.reduce((x,y)=>x+y,0)/tr.length,heap:performance.memory?.usedJSHeapSize??null})}}requestAnimationFrame(f)})`);assert.equal(m.n,180,JSON.stringify(m));results.push({id:'ending-perf',round:i+1,...m,quality:'balanced if supported; baseline built-in adaptive'});console.log('Ending performance',JSON.stringify(results.at(-1)));await report();if(await active())await click('#film button:not([data-f])');await wait(async()=>!(await active()),'skip after sample');if(await vis('[data-h=menu]'))await click('[data-h=menu]');}
}else if(intro){await wait(()=>vis('#start [data-m=career]'),'title');const before=await core(),t=Date.now(),seen=[];while(await run("document.querySelector('#start')?.dataset.premierePlaying==='1'")){
 const shot=await movieLabel();if(shot&&!seen.includes(shot)){seen.push(shot);await sleep(150);await snap('premiere-'+shot)}await sleep(100)}
 assert.deepEqual(seen,['dawn','planet','launchpad','launch','space','title']);const wall=Date.now()-t;assert.equal(await core(),before);await snap('premiere-menu');
 await click('[data-premiere-replay]');await wait(()=>run("document.querySelector('#start')?.dataset.premierePlaying==='1'"),'replay starts');await click('[data-premiere-replay]');assert.equal(await core(),before);
 await click('[data-premiere-motion]');await click('[data-premiere-replay]');assert.equal(await run("document.querySelector('#start')?.dataset.premierePlaying"),'0');
 // CDP keyboard, via real focused select; confirm both selected and persisted settings.
 await click('[data-premiere-quality]');await key('Home','Home',36);await key('Enter','Enter',13);
 const settings=await run("JSON.parse(localStorage.getItem('far-light-visual-v1'))");assert.equal(settings.motion,'reduced');assert.equal(settings.quality,'low');await snap('premiere-low-reduced');
 await boot();await snap('career-base-low');assert.equal(await run("document.documentElement.dataset.quality"),'low');assert.equal(await run("document.documentElement.dataset.motion"),'reduced');
 results.push({id:'premiere',seen,wallMs:wall,controls:'real pointer/touch replay/skip/reduce, real keyboard quality select',settings});}
else {
await boot();const baseline=await core();await snap('career-base-before');
const archive=async()=>{await wait(async()=>{if(await vis('[data-h=film]'))return true;await clearGuide();if(await vis('[data-h=tab][data-v=log]'))await click('[data-h=tab][data-v=log]');else if(await vis('[data-p=log]'))await click('[data-p=log]');else if(await vis('[data-p=yard]'))await click('[data-p=yard]');else throw Error('archive entry absent');await sleep(220);return await vis('[data-h=film]')},'archive');};
const checkMovie=async(id,start,opts={})=>{await start();await wait(active,'movie '+id);const text=[],captures=[],points=new Set([0,Math.floor(SCENES[id].l.length/2),SCENES[id].l.length-1]);let n=0,cont='';while(await active()){
 const sub=await subtitle();if(sub===cont){await sleep(100);continue}text.push(sub);cont=sub;n++;
 if(points.has(n-1)||opts.all){await wait(()=>run("Number(document.querySelector('#film i').style.opacity||0)<.45"),'cinematic fade cleared '+id,12000);await checkLayout();captures.push(await snap((opts.tag||id)+'-'+n))}
 if(n>=SCENES[id].l.length&&!opts.all){await click('#film button:not([data-f])');break}
 // Actual mouse/touch input on substrate above the subtitle; not synthetic DOM calls.
 await press({x:Math.round(W*.51),y:Math.round(H*.42)},mobile);if(n>SCENES[id].l.length+8)throw Error('unexpected extra scenes '+id);await sleep(80);
 }await wait(async()=>!(await active()),'callback '+id);if(id!=='end')assert.deepEqual(text,SCENES[id].l.map(x=>x.t),id+' subtitle sequence');else assert.ok(text.length>=SCENES[id].l.length,id+' missing ending lines '+JSON.stringify(text));return {id,text,captures,method:'real input, all lines; archive evidence fixture, not actual mission completion'};};
await wait(async()=>{await clearGuide();if(await vis('#talk button'))await click('#talk button');return await vis('#shore')},'earned conditional ending button',120000);const first=await checkMovie('end',async()=>{if(!process.argv.includes('--key-ending'))return click('#shore');for(let n=0;n<120&&await run("document.activeElement?.id!=='shore'");n++)await key('Tab','Tab',9);assert.equal(await run('document.activeElement?.id'),'shore');await key('Enter','Enter',13);},{all:true,tag:'end-first'});const firstCore=await core();assert.deepEqual(firstCore,baseline,'ending must not alter science, balance, world or flights');assert.ok(first.text.some(x=>x.includes('六座塔都亮著')),'ending omitted six-tower branch');assert.ok(first.text.some(x=>x.includes('小艇上的人')),'ending omitted rescue');assert.ok(first.text.some(x=>x.includes('沒回來的人')),'ending omitted loss');
assert.equal(await run("JSON.parse(localStorage.getItem('far-light-1-career')).best['film:end']"),1);
results.push({...first,id:process.argv.includes('--key-ending')?'end-first-keyboard':'end-first'});
if(!process.argv.includes('--key-only')){
await rpc('Page.navigate',{url:'about:blank'});await wait(()=>run("location.href==='about:blank'"),'unload');await rpc('Page.navigate',{url:pathToFileURL(file).href});await boot();await wait(()=>vis('#visualMoment'),'optional earned visual event button');const cue=await checkMovie('build_complete',()=>click('#visualMoment'),{tag:'optional-visual'});assert.equal(await run("JSON.parse(localStorage.getItem('far-light-1-career')).best['film:build_complete']"),1);await wait(async()=>!(await vis('#visualMoment')),'once-only image cue disappears');assert.deepEqual(await core(),baseline);results.push({...cue,id:'optional-visual-cue'});await archive();
const replay=await checkMovie('end',()=>click('[data-h=film][data-v=end]'),{all:true,tag:'end-reload'});assert.deepEqual(replay.text,first.text,'ending after save/reopen must retain earned conditional story');results.push({...replay,id:'end-reload'});
const ids=(arg('subset')?.split(',')||Object.keys(SCENES)).filter(id=>id&&id!=='end');
for(const id of ids){await archive();const r=await checkMovie(id,()=>click('[data-h=film][data-v='+JSON.stringify(id)+']'));results.push(r);assert.deepEqual(await core(),baseline,id+' changed career world/date/resources');console.log('PASS cinematic',id,r.text.length,r.captures.length);await report();}
await archive();assert.equal(await run("document.querySelector('[data-h=film][data-v=end]')!==null"),true);
 await click('[data-h=film][data-v=lift]');await wait(active,'reduced motion replay');const oldSound=await run("document.querySelector('#film [data-f=sound]').getAttribute('aria-pressed')");await click('#film [data-f=sound]');assert.notEqual(await run("document.querySelector('#film [data-f=sound]').getAttribute('aria-pressed')"),oldSound);await click('#film [data-f=sound]');assert.equal(await run("document.querySelector('#film [data-f=sound]').getAttribute('aria-pressed')"),oldSound);await click('#film [data-f=motion]');assert.equal(await run("JSON.parse(localStorage.getItem('far-light-visual-v1')).motion"),'reduced');await checkLayout();await snap('lift-reduced-motion');await key('Tab','Tab',9);assert.ok(await run("document.querySelector('#film').contains(document.activeElement)"),'cinematic keyboard focus escaped');await key('Escape');await wait(async()=>!(await active()),'Escape finishes');await archive();assert.deepEqual(await core(),baseline);results.push({id:'motion-and-keyboard',restoredArchive:true,unchangedCore:true,soundToggle:true});
 for(const id of (arg('record')||'').split(',').filter(Boolean)){await archive();await click('[data-h=film][data-v='+JSON.stringify(id)+']');await wait(active,'record '+id);const motion=await run("document.querySelector('#film [data-f=motion]').getAttribute('aria-pressed')");if(motion==='true')await click('#film [data-f=motion]');const path=join(dir,'record-'+id);await mkdir(path);recording={path,frames:[],writes:[]};await rpc('Page.startScreencast',{format:'jpeg',quality:76,maxWidth:960,maxHeight:640,everyNthFrame:2});const start=Date.now();while(await active()&&Date.now()-start<Math.max(25000,Math.min(180000,Number(arg('record-max')||65)*1000)))await sleep(150);const finished=!(await active());await rpc('Page.stopScreencast');const rec=recording;recording=null;await Promise.all(rec.writes);await writeFile(join(path,'frames.json'),JSON.stringify({sha,id,finished,elapsedMs:Date.now()-start,frames:rec.frames},null,2));assert.ok(rec.frames.length>5,'too few screencast frames '+id);if(!finished)await click('#film button:not([data-f])');await archive();assert.deepEqual(await core(),baseline);results.push({id:'record-'+id,frames:rec.frames.length,finished,path});await report();console.log('PASS real cinematic recording',id,rec.frames.length,finished,path)}
}}
assert.deepEqual(errors,[]);assert.deepEqual(consoleErrors,[]);assert.deepEqual(net,[]);await report();console.log('PASS visual QA',results.length,'cases',screens.length,'shots',sha,dir);
}catch(e){await report();console.error('FAIL',e,dir);process.exitCode=1}finally{ws?.close();app.kill()}

































