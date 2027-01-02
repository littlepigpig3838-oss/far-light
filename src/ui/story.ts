import { SCENES,type Shot } from './scenes.ts'; import type { Ship } from '../render/stage.ts'; import { Film, faces } from '../render/film.ts'; import { NAMES } from '../render/crew.ts'; import type { Texture } from 'three';
import {buildCinemaTimeline,cinemaFrame,type CinemaTake} from '../render/cinema.ts';import {reducedMotion,setVisualSettings} from '../render/visual-quality.ts';
const $ = <E extends HTMLElement>(q: string) => document.querySelector(q) as E;
export class Opening {
  on=false;id='';film:Film|null=null;
  private i=0;private t=0;private warm=0;private waited=0;private was=false;private lastCue='';private previous:HTMLElement|null=null;
  private end=()=>{};private el=$('#film');private L:CinemaTake[]=[];private title=document.createElement('div');private motion=document.createElement('button');private soundButton=document.createElement('button');private skip=this.el.querySelector<HTMLButtonElement>('button:not([data-f])')!;
  /** 開場專用：下次打開還要不要自動播。null 是第一次看，不顯示 */
  mute:boolean|null=null;onMute:(v:boolean)=>void=()=>{};isSoundMuted:()=>boolean=()=>false;onSound:()=>void=()=>{};
  constructor(private env:()=>Texture,private ship:(shot?:string)=>Ship|null,private sound:(f:number[])=>void){
    this.el.setAttribute('role','dialog');this.el.setAttribute('aria-modal','true');this.el.setAttribute('aria-label','故事過場');this.title.className='cinema-title';this.title.setAttribute('aria-hidden','true');this.el.insertBefore(this.title,this.el.querySelector('p'));
    const p=this.el.querySelector('p')!;p.setAttribute('aria-live','polite');p.setAttribute('aria-atomic','true');
    this.motion.dataset.f='motion';this.motion.type='button';this.el.insertBefore(this.motion,this.skip);this.soundButton.dataset.f='sound';this.soundButton.type='button';this.el.insertBefore(this.soundButton,this.skip);
    const style=document.createElement('style');style.id='cinema-story-style';style.textContent=`
    #film{isolation:isolate;--cinema-safe:clamp(18px,4vw,58px)}
    #film:before,#film:after{content:"";position:absolute;left:0;right:0;pointer-events:none;z-index:0}
    #film:before{top:0;height:23%;background:linear-gradient(180deg,rgba(2,9,16,.77),rgba(2,9,16,.13) 65%,transparent)}
    #film:after{bottom:0;height:36%;background:linear-gradient(0deg,rgba(2,9,16,.91),rgba(2,9,16,.38) 55%,transparent)}
    #film i{background:#051019!important;z-index:1;pointer-events:none}
    #film .cinema-title{position:absolute;left:var(--cinema-safe);top:calc(var(--cinema-safe) + env(safe-area-inset-top,0px));z-index:2;max-width:min(calc(100vw - 150px),680px);text-shadow:0 2px 8px #000;color:#f2e9db;font-size:clamp(18px,2.5vw,33px);font-weight:600;letter-spacing:.07em;line-height:1.25}
    #film .cinema-title small{display:block;font-size:11px;font-weight:500;color:#f1bc7b;letter-spacing:.16em;margin-bottom:6px}
    #film p{position:absolute!important;z-index:2!important;left:var(--cinema-safe)!important;right:var(--cinema-safe)!important;bottom:calc(76px + env(safe-area-inset-bottom,0px))!important;top:auto!important;width:auto!important;max-width:900px!important;margin:0 auto!important;padding:0 12px!important;transform:none!important;text-align:center!important;white-space:pre-line;font-size:clamp(16px,2.3vw,27px)!important;line-height:1.65!important;font-weight:500!important;color:#fff5e8!important;text-shadow:0 2px 7px #000,0 0 20px #000!important;animation:none!important;transition:none!important;opacity:1!important}
    #film button{z-index:3;position:absolute!important;bottom:calc(21px + env(safe-area-inset-bottom,0px))!important;top:auto!important;min-height:36px;line-height:1.2;background:#091925bd!important;border:1px solid #7490a5!important;color:#f5e9da!important;padding:8px 13px!important;border-radius:5px!important}
    #film button:not([data-f]){right:var(--cinema-safe)!important;left:auto!important}
    #film button[data-f=motion]{right:calc(var(--cinema-safe) + 82px)!important;left:auto!important}
    #film button[data-f=mute]{left:var(--cinema-safe)!important;right:auto!important}
    #film button[data-f=sound]{right:var(--cinema-safe)!important;left:auto!important;top:calc(var(--cinema-safe) + env(safe-area-inset-top,0px))!important;bottom:auto!important}
    #film button:focus-visible{outline:2px solid #ffd090!important;outline-offset:3px}
    @media(max-width:560px){#film .cinema-title{max-width:calc(100vw - 140px);font-size:19px}#film button{font-size:12px!important;padding:7px 8px!important}#film button[data-f=motion]{right:calc(var(--cinema-safe) + 66px)!important}#film p{bottom:88px!important}}
    `;document.head.append(style);
    this.el.addEventListener('click',e=>{const b=(e.target as HTMLElement).closest<HTMLButtonElement>('button');if(b?.dataset.f==='sound'){this.onSound();this.soundLabel();return;}if(b?.dataset.f==='motion'){setVisualSettings({motion:reducedMotion()?'normal':'reduced'});this.motionLabel();return;}if(b?.dataset.f==='mute'){this.mute=!this.mute;this.onMute(this.mute);this.muteLabel();this.stop();return;}if(b)this.stop();else this.next();});
    addEventListener('keydown',e=>{if(!this.on)return;if(e.key==='Tab'){const bs=Array.from(this.el.querySelectorAll<HTMLButtonElement>('button')).filter(b=>b.style.display!=='none');const j=bs.indexOf(document.activeElement as HTMLButtonElement);e.preventDefault();e.stopImmediatePropagation();bs[(j+(e.shiftKey?-1:1)+bs.length)%bs.length]?.focus();return;}e.stopImmediatePropagation();if(e.repeat){e.preventDefault();return;}if(e.code==='Escape'){e.preventDefault();this.stop();}else if(e.code==='Space'||e.code==='Enter'){if(document.activeElement?.tagName==='BUTTON'&&this.el.contains(document.activeElement))return;e.preventDefault();this.next();}else e.preventDefault();},true);
  }
  private muteLabel(){const b=this.el.querySelector<HTMLElement>('[data-f=mute]')!;b.style.display=this.id==='open'&&this.mute!==null?'':'none';b.textContent=this.mute?'以後打開時自動播':'以後打開時不播';}
  private soundLabel(){const mute=this.isSoundMuted();this.soundButton.textContent=mute?'聲音：關':'聲音：開';this.soundButton.setAttribute('aria-pressed',String(mute));}
  private motionLabel(){this.motion.textContent=reducedMotion()?'動態：低':'動態：電影';this.motion.setAttribute('aria-pressed',String(reducedMotion()));}
  play(id:string,end:()=>void,at='near',override?:Shot[]){
    const scene=SCENES[id];if(!scene?.l.length){end();return;}if(this.on)this.stop();this.id=id;this.muteLabel();this.motionLabel();this.soundLabel();this.L=buildCinemaTimeline(id,override?.length?override:scene.l,at);this.end=end;
    this.previous=document.activeElement instanceof HTMLElement?document.activeElement:null;
    try{this.film??=new Film(this.env(),this.ship);}catch(e){console.error('cinema initialization',e);this.end=()=>{};end();return;}
    this.on=true;this.i=-1;this.was=false;this.lastCue='';this.title.replaceChildren();const eyebrow=document.createElement('small');eyebrow.textContent=id==='open'?'穗灣航太局 · 序幕':id==='end'?'穗灣航太局 · 終章':'遠方有光 · 敘事重現';this.title.append(eyebrow,document.createTextNode(scene.n));this.el.style.display='block';document.body.classList.add('film');this.el.tabIndex=-1;this.el.focus({preventScroll:true});this.next();
  }
  private next(){if(!this.on)return;const old=this.L[this.i]?.shot;this.i++;const line=this.L[this.i];if(!line)return this.stop();this.t=0;this.waited=0;if(old!==line.shot)this.warm=2;this.el.querySelector('p')!.textContent=line.t;this.el.querySelector('p')!.classList.add('in');}
  stop(){if(!this.on)return;this.on=false;this.el.style.display='none';document.body.classList.remove('film');const end=this.end;this.end=()=>{};try{this.film?.dispose();}finally{this.film=null;if(this.previous?.isConnected)this.previous.focus({preventScroll:true});this.previous=null;end();}}
  get shot(){return this.L[this.i]?.shot??'sea'}
  /** 用真正的基地當背景 */
  get live(){return this.shot==='base'||this.shot==='pad'}
  get k(){if(!this.L[this.i])return 0;return this.live&&reducedMotion()?.5:cinemaFrame(this.L,this.i,this.t,reducedMotion()).whole}
  get cut():[number,number,number]{const l=this.L[this.i];if(!l)return[0,1,0];return[this.i-l.groupStart,l.groupEnd-l.groupStart,Math.max(0,Math.min(1,this.t/l.s))]}
  update(dt:number){if(!this.on)return;const line=this.L[this.i];if(!line)return this.stop();const real=Number.isFinite(dt)?Math.min(.5,Math.max(.001,dt)):.016;this.waited+=real;const paused=this.warm>0||(!this.live&&this.film?.at===this.shot&&!this.film.ready&&this.waited<2);if(this.warm>0)this.warm--;const step=paused?.001:Math.min(.12,real);this.t+=step;const frame=cinemaFrame(this.L,this.i,this.t,reducedMotion());this.el.querySelector('i')!.style.opacity=String(frame.fade);
    try{if(!this.live&&this.film){this.film.update(step,this.shot,frame.whole,innerWidth/innerHeight,...this.cut,frame);if(this.film.beat&&!this.was)this.sound(this.shot==='radar'?[1047]:[523,784]);this.was=this.film.beat;}else this.was=false;if(frame.cue.id!==this.lastCue){this.lastCue=frame.cue.id;if(frame.cue.audio.length&&!this.was)this.sound(frame.cue.audio);}}catch(e){console.error('cinema render',e);this.stop();return;}
    if(this.t>=line.s)this.next();
  }
}
/** 角色對話：不擋操作，飛行中自己翻頁。who 是組員編號 */
export type Line = [number, string];
export const BEATS: Record<string, Line[]> = {
  outpost: [[1, '插一根桿子，拉一條線，這裡就算有家了。'], [3, '先把燈點起來。晚上很長。']],
  route1: [[0, '箱子一個都沒少。'], [1, '再送一次，我就能把這條路寫成班表。']],
  routeok: [[1, '班表排好了。以後你可以去更遠的地方，這裡有誰會記得送飯。']],
  helpcall: [[2, '求救訊號收到了，位置也標在星圖上。'], [3, '他們有補給，等得了。慢慢來，把船造好再去。']],
  homeagain: [[3, '每一個都點過名了，都在。'], [0, '有人在下面等，回來的路就短很多。']],
  farhelp: [[2, '是別國的頻率。他們平常不用這個頻道跟我們說話。'], [0, '求救的時候，不用問是誰家的船。']],
  shop: [[1, '載具廠整理好了。衛星和探測車在那裡做，不用跟火箭擠在一起。'], [1, '做好記得取名字、存起來。組火箭時按「開啟」，再點「載具」，就能裝上去。']],
  depot: [[1, '回來的東西都收進倉庫了。組裝時用得到，就自動拿來用，只要付整備費。'], [1, '想單獨拿一節出來，在組裝大樓按「開啟」，再點「火箭倉庫」。']],
  whole: [[1, '上下兩節都飛回來了！整枚火箭，一個螺絲都沒丟。'], [1, '下一趟只要整備和加燃料。局長，我們是不是可以常常去近月了？']],
  tough: [[1, '新的引擎矮矮胖胖，火箭不用再疊得像竹竿。'], [0, '粗一點的火箭轉彎比較穩。飛的人會謝謝妳。']],
  school: [[0, '這裡是飛行學校。摔壞了算我的，你只要專心飛。'], [0, '左上角一次只教一件事。做完打勾，才會有下一件。']],
  sos: [[2, '聽見了嗎？三短、三長、三短。是那艘小艇。'], [3, '慢慢靠過去，不要急。四十公尺以內，按 E，我去開艙門。']],
  echo: [[1, '回音儀響了！底下有東西。聲音越急，表示越近。'], [2, '看右邊的訊號，照著方向開。到了記得先停車。']],
  base: [[0, '局長好，我是汐嵐，以前開水上飛機。這塊地、這幾棟房子，就是我們全部的家當。'], [2, '我是礁明。那個十一秒的訊號，我聽了三年。想知道是誰發的，得先學會離開地面。'], [1, '我是穗生，負責造東西。氣球「晨霧」拼好了，到組裝大樓來，先量量這裡的海風吧。']],
  took: [[1, '有人付錢請我們做事了。船上缺什麼，組裝大樓的任務欄會列出來，我照著準備。']],
  vab: [[1, '這就是「晨霧」：上面是氣球，下面掛著溫度計、氣壓計和降落傘。想改就改，不改也能飛。'], [1, '看好了就發射。左上角會告訴你每一步，一次只做一件事。']],
  cold: [[2, '地面十五度，上面冷了好幾度。再往上呢？會一直冷下去嗎？'], [2, '還有，氣壓那條線上有小小的刺。我量了間隔，每一根都隔十一秒。'], [0, '儀器壞了？'], [2, '也許吧。這張紙我先留著。']],
  pad: [[0, '不用急。照左上角的步驟來，做完一件，才會出現下一件。']],
  back: [[2, '我看過數字了。越往上越冷，空氣也越來越少。海風幾度，雲上幾度，這是第一次有貓知道。'], [2, '知識夠了就去研究院。氣球到不了更高的地方，我們得學會做火箭。']],
  rocket: [[1, '小火箭的圖紙畫好了！固態燃料，點著就停不下來，所以先想好什麼時候開傘。'], [0, '我去把海邊的漁船請遠一點。']],
  liquid: [[1, '這一型的引擎可以開、可以關，也可以調大小。就像水龍頭，只是比較燙。'], [2, '那就可以慢慢轉彎了。要留在天上，靠的是往旁邊飛得夠快，不是飛得夠高。']],
  oops: [[1, '零件我都撿回來了。不用道歉，每一塊都告訴我們一件事。'], [3, '沒有誰受傷就好。先喝口水，再看一次剛才的紀錄。']],
  orbit: [[2, '繞了一圈，它還在上面。局長，我們做到了。'], [1, '接下來我想讓推進節自己飛回來。載具每次都丟掉，我捨不得。'], [0, '還有飛機。研究院說可以開始學了，到時候讓我來飛。']],
  plane: [[0, '終於輪到我了。跑道一直空著，就是在等這一天。'], [0, '先繞著海灣飛一圈。要拉起機頭之前，先等速度夠。'], [3, '等你飛穩了，就能載客。其他機場的鎮長都寫信來問了。']],
  fare: [[3, '乘客說，降落的時候連茶都沒有灑出來。'], [1, '票價收入剛好夠再買一具引擎。航線飛越多種，客人越多。']],
  tired: [[3, '同一條航線飛太多趟，客人會變少。換一條飛，過幾天就回來了。']],
  hook: [[2, '兩艘船接起來，就是一艘更大的船。再接一節，就能住在上面了。'], [1, '太空站不用一次造完。先送一節有床的，其他慢慢補。']],
  base1: [[3, '有誰住在上面了。補給吃完之前，記得派船過去。'], [2, '裝上實驗艙，他們每個月會寄成果回來。']],
  low: [[3, '上面的補給快吃完了。就算吃完，他們也只是停下研究休息，不會有事，可是還是早點去吧。']],
  calib: [[2, '北礁同盟的觀測站寄來一張表，是我們衛星每一次飛過他們頭上的時間。算得比我們還準。'], [0, '他們的雷達應該是用來找轟炸機的。'], [2, '最後一行寫著：「貴方訊號慢了零點四秒，請校正。」我回了一句謝謝。']],
  calib2: [[2, '北礁同盟寄來一張表，幫我們校正衛星的訊號。這次有署名，是小艇上的那位報務員。'], [3, '背面寫著：「湯很好喝。」']],
  moon: [[0, '踏上近月的時候，鐵潮共和的廣播停了三分鐘。後來才知道，他們的主播在看轉播。'], [1, '他們的總工程師寄信來，問我們的腳架怎麼不會倒。我把圖寄過去了。局長，你不會生氣吧？']],
  sand: [[2, '白沙諸島想把他們的探測器，借放在我們下一艘船上。只有兩公斤。'], [1, '他們說付不起錢，不過可以教我們怎麼做到兩公斤。這筆生意很划算。']],
  iron: [[0, '四個國家的觀測站排了班表。我們這邊天亮的時候，換北礁幫我們聽。'], [2, '三年前，那些天線是拿來互相監聽的。現在都朝著同一個方向。']],
  mach1: [[0, '剛才那一聲你聽見了嗎？我們比聲音還快。']],
};
export class Talk {
  busy = false; private q: Line[] = []; private t = 0; private el = $('#talk'); private pic: string[] = [];
  constructor(private sound: (f: number[]) => void) { this.el.addEventListener('click', () => this.next()); }
  say(l: Line[]) { if (!this.pic.length) this.pic = faces(null); this.q.push(...l); if (!this.busy) this.next(); }
  clear() { this.q = []; this.busy = false; this.el.style.display = 'none'; }
  next() { const l = this.q.shift(); this.busy = !!l; this.el.style.display = l ? 'flex' : 'none'; if (!l) return; this.t = 3.2 + l[1].length * .15; this.el.innerHTML = `<img alt="" src="${this.pic[l[0]]}"><div><b>${NAMES[l[0]]}<small>${['機長', '工程師', '科學官', '醫官'][l[0]]}</small></b><p>${l[1]}</p></div><button>${this.q.length ? '下一句' : '知道了'}</button>`; this.sound([l[0] === 2 ? 440 : l[0] === 1 ? 330 : 262]); }
  update(dt: number, auto: boolean) { if (this.busy && auto && (this.t -= dt) <= 0) this.next(); }
}
