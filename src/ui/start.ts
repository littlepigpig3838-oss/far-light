import { Premiere } from '../render/premiere.ts'; import premiereCSS from './premiere.css?raw'; import {visualSettings,setVisualSettings,reducedMotion} from '../render/visual-quality.ts';
import { dateOf } from '../sim/career.ts'; import * as store from './store.ts'; import { canDraw, canKeep } from './safe.ts'; import { saves } from './saves.ts';
/** 開場：先選生涯或自由，選了才載入遊戲。背景是夜裡的海，遠方那點光每十一秒亮一次 */
export type Mode = 'career' | 'free';
const KEY = 'far-light-1', get = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const el = () => document.querySelector<HTMLElement>('#start')!;
/** 這個模式的進度，沒玩過就是空的 */
function progress(m: Mode): string {
  try {
    const o = JSON.parse(get(KEY + (m === 'career' ? '-career' : '')) ?? 'null'); if (!o) return '';
    if (m === 'free') { const n = ['', '-sat', '-air'].reduce((a, x) => a + Object.keys(JSON.parse(get('far-light-crafts' + x) ?? '{}')).length, 0); return o.best?.intro || n || o.best?.alt ? n ? `存了 ${n} 艘自己的船` : '有上次的進度' : ''; }
    const c = JSON.parse(o.career ?? 'null'), k = typeof o.know === 'string' ? JSON.parse(o.know) : o.know; return c?.seen ? `${dateOf(k?.t ?? 0)}　發射 ${c.launches ?? 0} 次` : '';
  } catch { return ''; }
}
/** 這次是真的打開遊戲，還是在遊戲裡切換模式 */ export let fresh = true;
export async function choose(): Promise<Mode> {
  const last: Mode = get(KEY + '-mode') === 'career' ? 'career' : 'free', e = el(); let go = ''; try { go = sessionStorage.getItem(KEY + '-go') ?? ''; } catch { /* */ }
  sea(e); if (store.canFile()) await store.recall();
  if (go) { fresh = false; if (!store.folder()) { e.classList.add('wait'); return last; } if (await store.allowed(false)) { e.classList.add('wait'); try { news = await store.open(last); return last; } catch { e.classList.remove('wait'); } } }   // 在遊戲裡切換模式時已經選過了；檔案權限沒了才再問一次
  if (!canDraw()) return stop(e, '這個瀏覽器現在畫不出 3D 畫面', '遊戲需要 WebGL 2。請更新瀏覽器和顯示卡驅動程式，並在瀏覽器設定裡打開「圖形加速」，再按重試。進度沒有受影響。');
  const box = e.querySelector<HTMLElement>('.pick')!, foot = e.querySelector<HTMLElement>('.file')!; let files = store.canFile() && canKeep, skip = get(KEY + '-nofile') === '1', msg = '', busy = false, ask = false, old = false, kill = false, more = false;
  /** 打到一半、還沒存的名字 */ const typed: Partial<Record<Mode, string>> = {}, field = (m: Mode) => box.querySelector<HTMLInputElement>(`[data-t=${m}] input`)!;
  const draw = () => {
    const P = { career: progress('career'), free: progress('free') }, card = (m: Mode, n: string, d: string, list: string[]) => `<div class="card"><button data-m="${m}"><b>${n}</b><span>${d}</span><ul>${list.map(x => `<li>${x}</li>`).join('')}</ul><em>${P[m] ? `繼續　<small>${P[m]}</small>` : '開始'}</em></button><form data-t="${m}"><label>存檔名稱<input maxlength="40" autocomplete="off" spellcheck="false" placeholder="${P[m] ? '還沒取名字' : '可以先取個名字'}"></label><button>${store.title(m) ? '改名' : '命名'}</button></form></div>`;
    box.innerHTML = card('career', '生涯', '還沒有誰上過太空。你是新成立的航太局局長。', ['從一顆觀測氣球開始，一步步研究火箭', '自己挑任務，和另外三國競爭', '有經費、民眾信心和完整劇情']) + card('free', '自由', '所有零件都打開，想造什麼就造什麼。', ['沒有劇情、經費和科技限制', '適合試驗火箭、衛星和探測車', '所有星球一開始就能前往']);
    for (const m of ['career', 'free'] as Mode[]) { const i = field(m); i.value = typed[m] ?? store.title(m); const sh = () => { i.form!.classList.toggle('new', store.clean(i.value) !== store.title(m)); }; i.oninput = () => { typed[m] = i.value; sh(); }; sh(); }
    const f = store.folder(), t = document.createElement('p'); t.textContent = msg || (!canKeep ? '這個瀏覽器不准網頁存檔。可以玩，但關掉就會消失，離開前請下載備份。' : !files ? '這個瀏覽器不能直接寫檔，進度存在瀏覽器裡。記得偶爾下載備份。' : f ? `存檔資料夾「${f}」，邊玩邊自動儲存。` : skip ? '進度目前存在瀏覽器裡。' : '第一次開始時，會請你選一個資料夾放存檔檔案。');
    foot.replaceChildren(t); const b = (a: string, n: string) => { const x = document.createElement('button'); x.dataset.a = a; x.textContent = n; foot.append(x); return x; };
    if (ask) { t.textContent = `要重新開始生涯嗎？${P.career ? `目前的進度（${P.career}）` : '目前的進度'}和生涯裡存的船會先備份，再從頭開始。自由模式不受影響。`; b('again-yes', '備份並重新開始').className = 'warn'; b('again-no', '取消').focus({ preventScroll: true }); return; }
    if (kill) { t.textContent = `要刪除全部存檔嗎？生涯、自由、自己取名的存檔、自動備份和相簿都會刪掉${f ? `，資料夾「${f}」裡的遊戲存檔檔案也一起刪` : ''}。刪了就拿不回來；你下載到別處的備份檔不受影響。`; b('kill-yes', '全部刪除').className = 'warn'; b('kill-no', '取消').focus({ preventScroll: true }); return; }
    if (old) { const L = (['career', 'free'] as Mode[]).flatMap(m => store.snaps(m).map(x => ({ m, ...x }))); t.textContent = '每次開始玩之前會自動留一份。選一份換回去，目前的進度也會先留下來。'; for (const x of L) b(`re-${x.m}-${x.i}`, `${x.m === 'career' ? '生涯' : '自由'}　${x.when}　${x.line}`); b('old-no', '返回').focus({ preventScroll: true }); return; }
    // 常用的放外面，其他收進「更多」
    b('mine', '我的存檔').className = 'green'; if (P.career) b('again', '重新開始生涯'); if (store.hasOld()) b('undo', '復原上一個生涯'); b('more', more ? '收起' : '更多'); if (more) { if (files) b('dir', f ? '換資料夾' : '選擇存檔資料夾'); for (const m of ['career', 'free'] as Mode[]) if (store.filled(m)) b('out-' + m, `下載${m === 'career' ? '生涯' : '自由'}備份`); b('in', '從檔案還原'); if ((['career', 'free'] as Mode[]).some(m => store.snaps(m).length)) b('old', '自動備份');
    if (P.career || P.free || store.hasOld() || (['career', 'free'] as Mode[]).some(m => store.snaps(m).length)) b('kill', '刪除全部存檔'); }
    (box.querySelector(`[data-m=${P.career || !P.free ? 'career' : last}]`) as HTMLElement).focus({ preventScroll: true });
  }; draw(); presentation(e);
  const choosing = async () => { const r = await store.link(); if (r === 'no') { files = false; msg = ''; } if (r === 'ok') { skip = false; msg = ''; try { localStorage.removeItem(KEY + '-nofile'); } catch { /* */ } } return r; };
  return new Promise(ok => {
    const done = async (m: Mode, w: string) => { if (typed[m] !== undefined) try { await store.setTitle(m, typed[m]!, browser); } catch { /* 名字沒存到不影響開始玩 */ } e.removeEventListener('click', on); e.removeEventListener('submit', named); news = w; store.snapshot(m); try { localStorage.setItem(KEY + '-mode', m); } catch { /* 無痕模式 */ } e.classList.add('wait'); setTimeout(() => ok(m), 420); };
    let sick = ''; const start = async (m: Mode) => { premiere?.finish();
      if (files && !store.folder() && !skip) { const r = await choosing(); if (r === 'cancel') { skip = true; try { localStorage.setItem(KEY + '-nofile', '1'); } catch { /* */ } msg = '沒有選資料夾，進度會存在瀏覽器裡。再點一次就開始。'; return draw(); } if (r === 'no') { msg = '瀏覽器不允許寫入資料夾，進度會存在瀏覽器裡。再點一次就開始。'; return draw(); } }
      if (!files || !store.folder() || browser) { const w = store.sick(m); if (w && sick !== m) { sick = m; msg = `這份進度不能用：${w}。可以用「自動備份」或「從檔案還原」換回來；再點一次，會把壞掉的這份另外收著，從頭開始。`; return draw(); } if (w) try { await store.shelve(m); } catch (x) { sick = ''; msg = `${(x as Error).message}。`; return draw(); } return await done(m, ''); }
      if (!await store.allowed(true)) { browser = true; msg = '沒有得到寫入資料夾的許可。再點一次，這次就先存在瀏覽器裡。'; return draw(); }
      try { await done(m, await store.open(m)); } catch (x) { if ((x as Error).name === 'NotFoundError') { await store.forget(); msg = '找不到之前的存檔資料夾，再點一次重新選。'; } else { browser = true; msg = `存檔檔案打不開（${(x as Error).message}）。再點一次，這次就先存在瀏覽器裡。`; } draw(); }
    }; let browser = false;
    const guarded = async (f: () => Promise<string>) => { if (files && store.folder() && !await store.allowed(true)) { msg = '沒有得到寫入資料夾的許可，所以什麼都沒有改。'; return; } try { msg = await f(); } catch (x) { msg = (x as Error).name === 'NotFoundError' ? '找不到存檔資料夾，所以什麼都沒有改。請先按「換資料夾」。' : `沒有完成（${(x as Error).message}）。原本的進度還在。`; } };
    const named = async (ev: Event) => { ev.preventDefault(); const m = (ev.target as HTMLElement).dataset.t as Mode; if (busy || !m) return; busy = true; try { await guarded(async () => { const n = await store.setTitle(m, field(m).value); delete typed[m]; return n ? `${m === 'career' ? '生涯' : '自由'}存檔現在叫「${n}」。` : '名字拿掉了。'; }); draw(); field(m).focus({ preventScroll: true }); } finally { busy = false; } }; e.addEventListener('submit', named);
    const on = async (ev: Event) => {
      const t = ev.target as HTMLElement, m = t.closest<HTMLElement>('[data-m]')?.dataset.m as Mode | undefined, a = t.closest<HTMLElement>('[data-a]')?.dataset.a; if (busy || !m && !a) return; busy = true;
      const safe = guarded;
      try { if (m) await start(m); else if (a === 'more') { more = !more; draw(); foot.querySelector<HTMLElement>('[data-a=more]')?.focus({ preventScroll: true }); } else if (a === 'again') { ask = true; draw(); } else if (a === 'again-no') { ask = false; draw(); } else if (a === 'again-yes') { ask = false; delete typed.career; await safe(async () => { const n = await store.restart(); return `生涯已經重新開始。舊進度${n ? `備份成「${n}」` : '留在瀏覽器裡'}，按「復原上一個生涯」可以換回來。新的生涯可以在上面取個名字。`; }); draw(); } else if (a === 'kill' || a === 'kill-no') { kill = a === 'kill'; msg = ''; draw(); } else if (a === 'kill-yes') { kill = false; await safe(async () => { await store.wipe(); delete typed.career; delete typed.free; return '存檔都刪掉了，可以從頭開始。'; }); draw(); } else if (a === 'undo') { await safe(async () => { await store.undo(); return '已經換回上一個生涯。'; }); draw(); }
      else if (a === 'old' || a === 'old-no') { old = a === 'old'; msg = ''; draw(); } else if (a?.startsWith('re-')) { const [, q, i] = a.split('-'); old = false; await safe(async () => { await store.rewind(q as Mode, +i); return `已經換回${q === 'career' ? '生涯' : '自由'}的自動備份。`; }); draw(); } else if (a === 'mine') { if (files && store.folder()) await store.allowed(true); saves({ after: (q, was) => { delete typed[q]; msg = was ? `原本那份存成「${was}」了。` : ''; draw(); if (busy) return; busy = true; void start(q).finally(() => { busy = false; }); } }); } else if (a === 'dir') { browser = false; await choosing(); draw(); } else if (a?.startsWith('out-')) store.download(a.slice(4) as Mode); else if (a === 'in') { const f = document.createElement('input'); f.type = 'file'; f.accept = `${store.EXT},.json`; f.onchange = async () => { const q = f.files?.[0]; if (!q || busy) return; busy = true; try { await safe(() => store.upload(q, x => confirm(x))); draw(); } finally { busy = false; } }; f.click(); } } finally { busy = false; }
    }; e.addEventListener('click', on);
  });
}
/** 開不了遊戲：講清楚原因，留一個出口 */
export function stop(e: HTMLElement, t: string, why: string): Promise<never> {
  e.classList.remove('wait', 'gone'); const p = e.querySelector<HTMLElement>('.pick')!, f = e.querySelector<HTMLElement>('.file')!; p.innerHTML = ''; f.replaceChildren(); const h = document.createElement('p'), w = document.createElement('p'); h.className = 'big'; h.textContent = t; w.textContent = why; f.append(h, w);
  const b = (n: string, g: () => void) => { const x = document.createElement('button'); x.textContent = n; x.onclick = g; f.append(x); return x; }; b('重試', () => location.reload()).focus(); for (const m of ['career', 'free'] as Mode[]) if (store.filled(m)) b(`下載${m === 'career' ? '生涯' : '自由'}備份`, () => store.download(m)); return new Promise(() => {});
}
/** 地形還沒準備好就出錯：不要停在讀取畫面 */
export function guard(on: () => boolean) { const f = (m: string) => { const e = document.querySelector<HTMLElement>('#start'); if (on() && e) { try { sessionStorage.removeItem(KEY + '-go'); } catch { /* */ } void stop(e, '遊戲沒有順利打開', `原因：${m || '不明的錯誤'}。按重試會回到選擇畫面，進度沒有受影響。`); } }; addEventListener('error', v => { if (v.error) f((v.error as Error).message); }); addEventListener('unhandledrejection', v => f((v.reason as Error)?.message ?? '')); }
/** 讀檔時要告訴玩家的話 */ export let news = '';
/** 地形準備好了，收起開場畫面 */
export function leave(cut: boolean) { const e = el(); alive = false; closePresentation?.(); if (cut) { e.remove(); return; } e.classList.add('gone'); setTimeout(() => e.remove(), 700); }
let alive = true;
function sea(e: HTMLElement) {
  const c = e.querySelector('canvas')!, g = c.getContext('2d')!, still = matchMedia('(prefers-reduced-motion:reduce)').matches; let W = 0, H = 0, stars: number[][] = [], r = 7; const rnd = () => (r = r * 16807 % 2147483647) / 2147483647;
  const size = () => { W = c.width = Math.min(1920, innerWidth); H = c.height = Math.round(W * innerHeight / innerWidth); r = 7; stars = Array.from({ length: 420 }, () => [rnd() * W, rnd() ** 1.3 * H * .6, .4 + rnd() ** 4 * 1.5, rnd()]); }; size(); addEventListener('resize', size);
  const t0 = performance.now(); let last = 0; const draw = (now: number) => {
    if (!alive) return removeEventListener('resize', size); requestAnimationFrame(draw); if (c.style.visibility==='hidden' || now - last < 33) return; last = now; const t = still ? 1 : (now - t0) / 1000, hz = H * .53, x0 = W * .5, k = ((t + 9.6) % 11) / 11 * 11, on = Math.max(Math.exp(-(((k - .6) / .42) ** 2)), .1);
    const sky = g.createLinearGradient(0, 0, 0, hz); sky.addColorStop(0, '#05080c'); sky.addColorStop(.7, '#0c151c'); sky.addColorStop(1, '#1b2a31'); g.fillStyle = sky; g.fillRect(0, 0, W, hz + 1);
    for (const [x, y, s, p] of stars) { g.globalAlpha = (.35 + .4 * p) * (.8 + .2 * Math.sin(t * (1 + p * 2) + p * 40)); g.fillStyle = p > .8 ? '#ffe3bd' : '#dfe9f0'; g.fillRect(x, y, s, s); } g.globalAlpha = 1;
    const w = g.createLinearGradient(0, hz, 0, H); w.addColorStop(0, '#13212a'); w.addColorStop(.25, '#0a1319'); w.addColorStop(1, '#05090c'); g.fillStyle = w; g.fillRect(0, hz, W, H - hz);
    for (let i = 0; i < 90; i++) { const v = (i / 90) ** 1.8, y = hz + 2 + v * (H - hz), a = Math.sin(i * 12.9 + t * (.25 + v * .3)), L = W * (.02 + v * .16); g.fillStyle = `rgba(150,180,190,${.05 + .03 * a})`; g.fillRect((i * 0.618 % 1) * W + a * 14 - L / 2, y, L, 1 + v * 1.6); const b = on * (1 - v) ** 1.5; g.fillStyle = `rgba(255,200,120,${.5 * b * (.6 + .4 * Math.sin(i * 7.7 + t * 1.7))})`; const q = 4 + v * 70; g.fillRect(x0 - q / 2 + Math.sin(i * 3.1 + t) * (2 + v * 22), y, q, 1.2 + v * 1.4); }
    const R = 26 + on * H * .16, gl = g.createRadialGradient(x0, hz - 3, 0, x0, hz - 3, R); gl.addColorStop(0, `rgba(255,226,170,${.25 + on * .75})`); gl.addColorStop(.08, `rgba(255,196,110,${on * .55})`); gl.addColorStop(1, 'rgba(255,170,80,0)'); g.fillStyle = gl; g.fillRect(x0 - R, hz - 3 - R, R * 2, R * 2);
  }; requestAnimationFrame(draw);
}
/** First visual presentation is independent of save contents. Normal mode buttons remain reachable during the short montage. */
let premiere: Premiere | null = null;
let closePresentation: (()=>void) | null = null;
function presentation(e:HTMLElement) {
  e.classList.add('fl-premiere');
  const style=document.createElement('style');style.textContent=premiereCSS;document.head.append(style);
  const mark=document.createElement('div');mark.className='prem-mark';mark.textContent='穗灣航太局　／　星際紀事';e.prepend(mark);
  const ui=document.createElement('div');ui.className='prem-ui';ui.innerHTML='<div class="prem-caption" aria-live="off"></div><div class="prem-meter" aria-hidden="true"><b></b></div><div class="prem-buttons"><button type="button" data-premiere-replay>播放序幕</button><label><select aria-label="首頁與遊戲畫質" data-premiere-quality><option value="low">效能</option><option value="balanced">平衡</option><option value="cinema">電影</option></select></label><button type="button" data-premiere-motion></button></div>';
  e.append(ui);const cut=document.createElement('div');cut.className='prem-cut';cut.setAttribute('aria-hidden','true');e.append(cut); const caption=ui.querySelector<HTMLElement>('.prem-caption')!,meter=ui.querySelector<HTMLElement>('.prem-meter')!,bar=meter.querySelector<HTMLElement>('b')!,replay=ui.querySelector<HTMLButtonElement>('[data-premiere-replay]')!,quality=ui.querySelector<HTMLSelectElement>('[data-premiere-quality]')!,motion=ui.querySelector<HTMLButtonElement>('[data-premiere-motion]')!;
  const orig=e.querySelector('canvas')!,c=document.createElement('canvas');c.className='prem-canvas';c.setAttribute('aria-hidden','true');e.insertBefore(c,orig.nextSibling);
  const captions:Record<string,string>={dawn:'01　黎明・遠方的微光',planet:'02　晨昏線・海以外的世界',launchpad:'03　倒數・從地面出發',launch:'04　點火・穿過大氣',space:'05　星海・尋找那道訊號',title:'每一道光，都有回家的方向'};
  const remember=()=>{try {localStorage.setItem(KEY+'-premiere','1')}catch{/* visual preference only */}};
  const done=()=>{e.dataset.premierePlaying='0';e.dataset.premiereShot='title';replay.textContent='重播序幕';meter.hidden=true;caption.hidden=false;caption.textContent=captions.title;remember()};
  const refresh=()=>{const q=visualSettings();quality.value=q.quality;motion.textContent=q.motion==='reduced'?'動態：精簡':'動態：完整';motion.setAttribute('aria-pressed',String(q.motion==='reduced'));};
  refresh();
  function fallback(){c.remove();orig.style.visibility='visible';e.dataset.premierePlaying='0';e.dataset.premiereShot='title';replay.hidden=true;meter.hidden=true;caption.textContent='十一秒一次的光，來自天空之外';}
  const autoIntro=!get(KEY+'-premiere-seen')&&!get(KEY+'-career')&&!get(KEY)&&!reducedMotion(); try {premiere=new Premiere(c,(name,f)=>{const previous=e.dataset.premiereShot;e.dataset.premiereShot=name;if(previous&&previous!==name&&e.dataset.premierePlaying==='1'&&!reducedMotion())cut.animate([{opacity:.34},{opacity:0}],{duration:340,easing:'ease-out'});caption.textContent=captions[name]??'';bar.style.width=(Math.max(0,Math.min(1,f))*100)+'%';},done,autoIntro);orig.style.visibility='hidden';}
  catch {fallback();} c.addEventListener('webglcontextlost',()=>{if(e.isConnected&&!e.classList.contains('gone'))fallback()},{once:true});
  const play=()=>{if(!premiere)return;if(reducedMotion()){premiere.finish();return}e.dataset.premierePlaying='1';replay.textContent='跳過序幕';meter.hidden=false;caption.hidden=false;premiere.play()};
  replay.onclick=()=>{if(e.dataset.premierePlaying==='1')premiere?.finish();else play()};
  const escape=(ev:KeyboardEvent)=>{if(ev.key==='Escape'&&e.dataset.premierePlaying==='1'){ev.preventDefault();premiere?.finish();}};
  addEventListener('keydown',escape);
  quality.onchange=()=>{setVisualSettings({quality:quality.value as 'low'|'balanced'|'cinema'});premiere?.refreshQuality();refresh()};
  motion.onclick=()=>{setVisualSettings({motion:reducedMotion()?'normal':'reduced'});if(reducedMotion())premiere?.finish();refresh()};
  closePresentation=()=>{removeEventListener('keydown',escape);premiere?.dispose();premiere=null;ui.remove();cut.remove();setTimeout(()=>style.remove(),740);closePresentation=null;};
  if(premiere){done();if(autoIntro){try{localStorage.setItem(KEY+'-premiere-seen','1')}catch{}play()}}
}
