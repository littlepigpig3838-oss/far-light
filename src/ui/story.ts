import { SCENES, type Shot } from './scenes.ts'; import type { Ship } from '../render/stage.ts'; import { Film, faces } from '../render/film.ts'; import { NAMES } from '../render/crew.ts'; import type { Texture } from 'three';
const $ = <E extends HTMLElement>(q: string) => document.querySelector(q) as E;
export class Opening {
  on = false; id = ''; film: Film | null = null; private i = 0; private t = 0; private hold = 0; /** 換場後先在黑幕下畫幾格，材質準備好才開始計時 */ private warm = 0; private was = false; private end: () => void = () => {}; private el = $('#film'); private L: Shot[] = [];
  constructor(private env: () => Texture, private ship: () => Ship | null, private sound: (f: number[]) => void) { this.el.addEventListener('click', e => { const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (b?.dataset.f === 'mute') this.onMute(!this.mute); if (b) this.stop(); else this.next(); }); addEventListener('keydown', e => { if (!this.on) return; e.preventDefault(); e.stopImmediatePropagation(); if (e.repeat) return; if (e.code === 'Escape') this.stop(); else if (e.code === 'Space' || e.code === 'Enter') this.next(); }, true); }
  /** 開場專用：下次打開還要不要自動播。null 是第一次看，不顯示 */ mute: boolean | null = null; onMute: (v: boolean) => void = () => {};
  play(id: string, end: () => void, at = 'near') { const m = this.el.querySelector<HTMLElement>('[data-f=mute]')!; m.style.display = id === 'open' && this.mute !== null ? '' : 'none'; m.textContent = this.mute ? '以後打開時自動播' : '以後打開時不播'; this.id = id; this.L = SCENES[id].l.map(l => l.shot.includes('~') ? { ...l, shot: l.shot.replace('~', at) } : l); this.end = end; this.film ??= new Film(this.env(), this.ship); this.on = true; this.i = -1; this.el.style.display = 'block'; document.body.classList.add('film'); this.next(); }
  private next() { const a = this.L[this.i]?.shot; this.i++; const l = this.L[this.i]; if (!l) return this.stop(); this.t = 0; if (l.shot !== a) { this.hold = 1; this.warm = 4; } const p = this.el.querySelector('p')!; p.classList.remove('in'); void p.offsetWidth; p.innerHTML = l.t.replace('\n', '<br>'); p.classList.add('in'); }
  stop() { if (!this.on) return; this.on = false; this.el.style.display = 'none'; document.body.classList.remove('film'); this.film?.dispose(); this.film = null; this.end(); }
  get shot() { return this.L[this.i]?.shot ?? 'sea'; }
  /** 用真正的基地當背景 */ get live() { return this.shot === 'base' || this.shot === 'pad'; }
  /** 這一幕的進度 */
  get k() { let a = 0, b = 0; this.L.forEach((l, j) => { if (l.shot !== this.shot) return; if (j < this.i) a += l.s; b += l.s; }); return Math.min(1, (a + Math.min(this.t, this.L[this.i].s)) / b); }
  /** 第幾句、共幾句、這一句的進度 */
  get cut(): [number, number, number] { let n = 0, of = 0; this.L.forEach((l, j) => { if (l.shot !== this.shot) return; if (j < this.i) n++; of++; }); return [n, of, Math.min(1, this.t / this.L[this.i].s)]; }
  update(dt: number) { if (this.warm > 0 || this.film && !this.live && this.film.at === this.shot && !this.film.ready) { this.warm--; dt = .001; } this.t += dt; this.hold = Math.max(0, this.hold - dt * 1.1); ($('#film i')).style.opacity = String(this.hold); if (!this.live && this.film) { this.film.update(dt, this.shot, this.k, innerWidth / innerHeight, ...this.cut); if (this.film.beat && !this.was) this.sound(this.shot === 'radar' ? [1047] : [523, 784]); this.was = this.film.beat; } if (this.t > this.L[this.i].s) this.next(); }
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
  depot: [[1, '回來的東西都收進倉庫了。造船時用得到，就自動拿來用，只要付整備費。'], [1, '想單獨拿一節出來，在組裝大樓按「開啟」，再點「火箭倉庫」。']],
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
