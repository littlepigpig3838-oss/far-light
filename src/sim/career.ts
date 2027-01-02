import {cash,reconcile,newBooks,type Books} from './treasury.ts';
import { leftSay } from './station.ts'; import { onAim, type Aim } from './extras.ts'; import { PROOF, type Proof } from './proof.ts';
import { KEY, recall, clean, lotOf, match, refit, ROOM, salvage, worth, type Unit } from './depot.ts';
import { income, parkedAt, seats, tour, type Leg } from './trade.ts'; import { PART, PARTS, type PartDef } from './parts.ts';
import { STARTER,layout, type Design } from './design.ts';
import { journal } from './journal.ts';
import { deliver, maintain, newWorks,migrateOrders } from './industry.ts';
import { SITE } from './terrain.ts'; import { BODY, DAY } from './bodies.ts';
import type { Vessel } from './vessel.ts';
/** 生涯模式的規則：純邏輯，不碰畫面。
 *  世界觀：貓族，住在海邊，額頭有一盞小燈。離群太遠，燈就會變暗，所以他們一直想知道遠方還有沒有別的光。 */
export const NATION = '穗灣';
export interface Rival { id: string; name: string; line: string; skill: number; nerve: number; color: string }
export const RIVALS: Rival[] = [
  { id: 'north', name: '北礁同盟', line: '國土最大，敢賭，消息封得很緊', skill: 1.12, nerve: .5, color: '#d9694f' },
  { id: 'iron', name: '鐵潮共和', line: '工業底子厚，火箭又大又重', skill: .98, nerve: .68, color: '#8fa6b8' },
  { id: 'sand', name: '白沙諸島', line: '錢少人聰明，擅長小衛星', skill: .82, nerve: .78, color: '#d8c27a' },
];
export type Mile = { id: string; name: string; hint: string; rp: number; trust: number; fund: number; /** 對手完成要幾個月；0 表示沒人在搶 */ mon: number };
/** 太空競賽的里程碑，依難度排 */
export const MILES: Mile[] = [
  { id: 'high', name: '把東西送上 10 公里高', hint: '先從氣球和小火箭練起', rp: 8, trust: 4, fund: 120, mon: 5 },
  { id: 'space', name: '第一個碰到太空', hint: '越過 70 公里，回不回來都算', rp: 12, trust: 6, fund: 160, mon: 5 },
  { id: 'sat', name: '第一顆人造衛星', hint: '在大氣層外繞著暖汐轉', rp: 20, trust: 9, fund: 260, mon: 7 },
  { id: 'crew', name: '第一位太空人', hint: '載人越過 70 公里，平安回家', rp: 20, trust: 10, fund: 260, mon: 7 },
  { id: 'crewOrbit', name: '第一次載人繞行', hint: '載人入軌，平安回家', rp: 24, trust: 10, fund: 300, mon: 6 },
  { id: 'nearBy', name: '第一次飛越近月', hint: '飛進近月的引力圈', rp: 26, trust: 8, fund: 320, mon: 9 },
  { id: 'dock', name: '第一次太空對接', hint: '讓兩艘船在軌道上接起來', rp: 28, trust: 7, fund: 340, mon: 7 },
  { id: 'nearLand', name: '第一次登上近月', hint: '無人探測器也算', rp: 34, trust: 10, fund: 420, mon: 9 },
  { id: 'nearWalk', name: '第一個踏上近月的腳印', hint: '出艙、插旗、帶石頭回家', rp: 50, trust: 18, fund: 700, mon: 14 },
  { id: 'rust', name: '抵達赭原', hint: '在組裝大樓的「星球任務」選赭原', rp: 40, trust: 9, fund: 460, mon: 14 },
  { id: 'rustLand', name: '降落赭原', hint: '空氣很薄，光靠傘不夠', rp: 50, trust: 12, fund: 560, mon: 12 },
  { id: 'mist', name: '看見霧海的地面', hint: '空氣很濃，小心高溫', rp: 50, trust: 11, fund: 520, mon: 14 },
  { id: 'station', name: '建成太空站', hint: '兩次以上對接，能住 4 人以上', rp: 44, trust: 10, fund: 480, mon: 16 },
  { id: 'ring', name: '抵達環冠', hint: '路很遠，要帶夠電', rp: 70, trust: 13, fund: 700, mon: 24 },
  { id: 'deep', name: '抵達靛淵', hint: '太陽在那裡只是一顆亮星', rp: 90, trust: 14, fund: 800, mon: 0 },
  { id: 'beyond', name: '飛出太陽系', hint: '自己發射的探測器，一去不回', rp: 120, trust: 22, fund: 1200, mon: 0 },
  { id: 'lamp', name: '找到訊號的來源', hint: '每 11 秒一次，從最遠的地方傳來', rp: 200, trust: 30, fund: 2000, mon: 0 },
];
const MILE = Object.fromEntries(MILES.map(m => [m.id, m]));
export interface Tech { id: string; name: string; rp: number; need: string[]; parts: string[]; line: string; /** 樹狀圖座標 */ x: number; y: number }
const T = (id: string, name: string, rp: number, need: string, parts: string, x: number, y: number, line: string): Tech => ({ id, name, rp, need: need ? need.split(' ') : [], parts: parts ? parts.split(' ') : [], line, x, y });
export const TECHS: Tech[] = [
  T('start', '高空氣象站', 0, '', 'probe balloon temp baro chuteR cube', 0, 3, '還沒有人會造火箭。先讓氣球帶著溫度計上去看看。'),
  T('field', '野外儀器', 6, 'start', 'goo batS antS balloonS', 1, 4, '多帶幾樣東西上去，就多知道幾件事。'),
  T('rocket1', '探空火箭', 8, 'start', 'srbS noseS fin dec', 1, 2, '戰時留下的小火箭，拆掉彈頭，換上溫度計。'),
  T('rocket2', '固態推進', 10, 'rocket1', 'srbM nose legS chute finT', 2, 2, '點著就停不下來，所以要先想清楚怎麼回來。'),
  T('liquid', '液態引擎', 14, 'rocket2', 'tank1 tank2 ember', 3, 2, '油門終於握在自己手裡。'),
  T('solid', '固態助推', 14, 'rocket2', 'srb srbL rdec', 3, 1, '便宜、有力，燒完就丟。'),
  T('plane', '噴射飛行', 22, 'orbit1 field', 'cock cockB prop jet0 inlet tailc wing elevon tail gearN gearM', 5, 7, '不離開空氣，也能飛得很遠。先會飛火箭，再學開飛機。'),
  T('plane2', '長程機身', 18, 'plane', 'jet1 fuse wingS wingL tube gearW', 6, 7, '油裝多一點，翅膀長一點。'),
  T('pax1', '客運航線', 24, 'plane2', 'cockD cab8', 7, 7, '有人願意付錢，只為了早一點回到家。'),
  T('pax2', '寬體客機', 40, 'pax1 aero2 heavy', 'cockL cabL wingX jetP', 8, 7, '一次載五十六個人，還有他們的行李和便當。'),
  T('tour', '太空旅行', 40, 'safety heavy2', 'podT', 8, 0, '不是太空人，也想看一次天空變黑。'),
  T('plane3', '靈活翼面', 16, 'plane2', 'winglet canard strake abrake rotor', 7, 9, '會轉彎、會煞車，也會原地懸停。'),
  T('aero2', '高速飛行', 30, 'plane2', 'cockI jet2 inletN inletR delta jato', 7, 8, '空氣稀薄的地方，飛機開始像火箭。'),
  T('aero3', '寬體運輸', 34, 'aero2', 'jetL pylon spike', 8, 8, '把整枚火箭掛在翅膀底下帶上去。'),
  T('fairT', '防護與供電', 12, 'field', 'fair panelS pen cam', 2, 4, '上面沒有插座，也沒有屋頂。'),
  T('orbit1', '入軌推進', 18, 'liquid', 'tank4 tank05 dawn night sep tankA tankL2 tankL atlas finL', 4, 2, '要繞著星球轉，靠的不是高，是快。'),
  T('light', '小型化', 14, 'liquid', 'tankS0 tankS tankS2 tankS4 spark ant adpS kick', 4, 3, '把一切做小，就能一次帶好幾顆。'),
  T('sat', '小衛星', 18, 'light fairT', 'busN truss trussL rdecS eject antR', 5, 3, '一枚火箭，三個小孩。'),
  T('survey', '軌道測繪', 16, 'sat', 'camW ball donut orb hex', 6, 3, '從上面看，家只有一個手掌大。'),
  T('crew1', '載人飛行', 18, 'liquid', 'pod shield wheel seat ladder daypack', 4, 1, '第一次，有人要坐在火箭頂上。'),
  T('safety', '逃生與回收', 12, 'crew1', 'drogue esc bag noseB', 5, 0, '每一個上去的人，都要回得來。'),
  T('rcsT', '姿態噴嘴', 16, 'crew1', 'rcs rcsR mono monoS gas gasB mote', 5, 1, '輕輕推一下，就會一直飄下去。'),
  T('dockT', '會合對接', 26, 'rcsT', 'dock dockS tug rcsL monoL node uni', 6, 1, '兩艘船，各自每秒兩千公尺，輕輕碰在一起。'),
  T('heavy', '重型火箭', 26, 'orbit1 solid', 'tankO tankL1 tankL8 lance trio vern', 5, 2, '想去更遠的地方，就要從更大的火箭開始。'),
  T('heavy2', '重型推進', 34, 'heavy', 'core mammoth polar chuteL hotS ogive', 6, 2, '點火的時候，海面會起波紋。'),
  T('rover1', '探測車', 18, 'light', 'rover roll1 netS arm', 5, 4, '有輪子，好奇心就能往前開。'),
  T('power1', '展開電力', 16, 'fairT', 'bat batM batP cap panelL panelM fanP rollP', 3, 4, '摺起來帶上去，到了再攤開曬太陽。'),
  T('rover2', '越野車', 22, 'rover1 power1', 'chasS roll2 lamp beam plate', 6, 4, '天黑了也能繼續走。'),
  T('sense', '感官', 22, 'rover1 sat', 'mic uv gyro', 6, 5, '不只是數字，也想知道那裡聽起來怎麼樣。'),
  T('track', '崎嶇地形', 26, 'rover2', 'spoke tread ballW', 7, 6, '路是走出來的，也可以是壓出來的。'),
  T('rover3', '長程探測車', 28, 'rover2', 'chasL netL mastC quake labB', 7, 4, '一次出門，就是好幾年。'),
  T('land', '軟著陸', 26, 'crew1 light', 'leg cabin twin orbit adpM grav ladderL', 6, 0, '沒有空氣的地方，只能用火焰踩煞車。'),
  T('land2', '貨物著陸', 28, 'land', 'podL legL thud lampL winch claw fieldPod', 7, 0, '把更重的東西，放得更輕。'),
  T('comm', '遠距通訊', 20, 'survey', 'dishS dish horn busF', 7, 3, '很遠的地方，也要聽得到彼此。'),
  T('comm2', '深空通訊', 30, 'comm', 'flatA mesh skinP busS laser', 8, 3, '訊號走了二十分鐘，還是認得出是家。'),
  T('probe2', '科學平台', 30, 'survey power1', 'busL spec mag dust tether', 7, 5, '不只看見，還要知道它是什麼做的。'),
  T('scopeT', '太空望遠鏡', 36, 'probe2', 'scope sail anchor', 8, 5, '離開空氣，星星就不閃了。'),
  T('lab', '地下探勘', 40, 'rover3 probe2', 'gpr core1 claw2 rad', 8, 4, '答案常常在腳底下三公尺。'),
  T('reuse', '火箭回收', 36, 'heavy2 land', 'grid legH', 7, 1, '丟掉的那一節，其實可以自己回家。'),
  T('station', '太空站', 42, 'dockT heavy2', 'crew hub dockL plateL beamL panelX store storeS', 7, 2, '不是路過，是住下來。'),
  T('station2', '長期居住', 46, 'station', 'crewL labM labG cup batL bay sepr dome cell rfeed pill', 8, 1, '有床、有窗，還有一間實驗室。'),
  T('station3', '太空城', 60, 'station2 reuse', 'labX habL', 9, 1, '孩子們問：你是哪裡人？我說，我是上面的人。'),
  T('deepT', '遠航電力', 46, 'comm2', 'rtg heatB ion', 9, 3, '太陽照不到的地方，就自己帶一點熱。'),
  T('deep2', '離子巡航', 40, 'deepT', 'ionS', 10, 3, '推得很輕，但是可以推一整年。'),
  T('mineT', '就地煉油', 44, 'lab', 'mine', 9, 4, '找到冰，就等於找到加油站。'),
  T('giant', '超重型火箭', 60, 'station', 'tankH1 tankH tankHA adpH quad titan', 8, 2, '一次把整座基地送上去。'),
  T('giant2', '行星遠征', 74, 'giant', 'summit coreL srbX shieldL pod3 roll3 gearL', 9, 2, '出發的時候，沒有人知道幾年後回來。'),
  T('sunT', '日光推進', 48, 'comm2 mineT', 'helio petal', 10, 4, '太陽一直都在，只是我們沒有好好用。'),
  T('jumpT', '低重力行走', 34, 'track', 'hop beacon', 8, 6, '地面不好走的時候，就先不要走。'),
  T('baseT', '移動基地', 52, 'jumpT mineT', 'roll4 mineS', 9, 5, '家也可以有輪子。'),
  T('festT', '煙與火花', 10, 'field', 'smokeP fwk toot', 2, 5, '不是每一次升空都為了數據。'),
  T('rescueT', '太空救援', 24, 'rcsT safety', 'resc', 9, 0, '海上的規矩是：聽見求救，就要掉頭。天上也一樣。'),
  T('echoT', '地下回音', 24, 'rover2', 'seek', 9, 6, '有些東西一直在那裡，只是沒有誰往下看。'),
  T('compT', '碳纖纏繞', 40, 'heavy2 light', 'cfrp cfrpA noseC', 10, 0, '把一根絲繞上三天三夜，就得到一節輕了一半的油箱。'),
  T('cryoT', '深冷推進劑', 44, 'heavy2 rcsT', 'cryo cryoA', 10, 1, '再冷二十度，同一個油箱就多裝六成。火箭不必再往上疊了。'),
  T('hiT', '高壓燃燒', 56, 'cryoT', 'toro dawn_2', 11, 1, '燃燒室裡的壓力，是海底三千公尺的深度。'),
  T('wideT', '超寬箭體', 80, 'giant compT', 'nona zenith tankG', 11, 2, '與其蓋一座塔，不如蓋一座島。'),
  T('rdeT', '旋爆推進', 78, 'hiT', 'rde hyper toroR', 12, 1, '讓爆炸繞著圈跑，永遠追不上自己的尾巴。'),
  T('crysT', '晶氫', 120, 'rdeT wideT', 'crys', 13, 2, '穗生把樣品放在桌上，說：這一小塊，夠你回家。'),
  T('jetT', '新一代渦輪', 40, 'aero3', 'jet1_2', 9, 8, '更安靜，也更省油。窗邊的客人睡著了。'),
  T('powT', '高效電力', 44, 'probe2 comm2', 'gaP scB', 10, 5, '同樣的陽光，多留住六成。'),
  T('smartT', '自主導航', 42, 'probe2 rover3', 'aiC', 10, 6, '訊號要走二十分鐘，所以讓它學會自己決定。'),
  T('plasT', '電漿推進', 90, 'deep2 powT', 'plas react', 11, 3, '一艘不需要太陽的船。'),
  T('fusT', '聚變推進', 150, 'plasT nuke', 'fus', 12, 3, '我們一直在找遠方的光，後來自己點了一盞。'),
  T('metalT','外星冶金',24,'lab land2','',10,7,'回收場增加 12.5% 產出。未研究時可用原有回收場或叫建材包。'),
  T('plantT','基地加工',30,'metalT','',11,7,'改良固定設備的電控加工，每批再增 12.5% 基礎產出。僅供地面建設，飛行器仍需採購。'),
  T('cityT','聚落工程',48,'station2 land2 power1','',11,0,'穀倉增設隔艙，每座多存 30 份口糧。也可用冷藏分倉。'),
  T('massT','電磁貨運',32,'baseT powT','',11,5,'地面站的無人運糧採用電磁輔助，節省 20% 運費。載人維持原價。'),
  T('nuke', '核熱推進', 84, 'deepT station2', 'steady', 10, 2, '一樣的燃料，走兩倍的路。'),
];
export const TECH: Record<string, Tech> = Object.fromEntries(TECHS.map(t => [t.id, t]));
const COST: Record<string, [number, number]> = { command: [26, .055], tank: [2, .05], engine: [14, .05], link: [3, .03], aero: [2, .04], land: [4, .06], util: [6, .22] };
/** 一個零件多少錢（萬銖） */
export function price(p: PartDef) { const [a, b] = COST[p.cat] ?? [4, .05]; let c = a + p.mass * b; if (p.solid) c = 5 + p.mass * .022; if (p.id === 'steady' || p.id === 'rtg' || p.id === 'heatB') c *= 2.4; if (p.id === 'scope') c *= 1.6; return Math.max(1, Math.round(c)); }
export const costOf = (d: Design) => d.root ? layout(d.root).insts.reduce((a, i) => a + price(i.def), 0) : 0;
export interface Job { id: string; k: string; name: string; text: string; rp: number; fund: number; trust: number; /** 已經接下 */ on?: boolean; done?: boolean }
/** 一趟任務裡可以拿來判斷任務的數字 */
export interface Flight { s: Vessel; /** 發射時的質量 */ mass: number; /** 這趟放出去的獨立載具 */ deployed: number; /** 繞著暖汐的載具總數 */ sats: number; /** 這趟放出去、而且還留在暖汐軌道上的 */ fresh: number; /** 開了幾公尺 */ drove: number; /** 整趟只用固態推進 */ solidOnly: boolean; /** 結束了，而且船還在 */ ended: boolean; /** 沒用傘的最輕落地 */ soft: number; boosterHome: boolean; /** 正在飛的航班，與這趟已經完成的航班 */ leg?: Leg | null; legs?: { from: string; to: string; pax: number; stars: number }[]; /** 回收第一節拿回的經費 */ rec?: number; /** 住著人的太空站與基地 */ bases?: Base[]; /** 換到舊載具時本來就已經符合的委託：不能拿以前做的事交差 */ stale?: string[] }
export interface Base { crew: number; labs: number; days: number; body: string; ports: number; /** 穩定繞行中，不是停在地面 */ orbit: boolean; /** 還剩幾人日的補給 */ food: number }
/** lv：難度 1～5；once：只出現一次的入門任務；after：要先完成哪一個；how：給新手的作法 */
type Spec = { /** 指定的目標軌道 */ aim?: Aim; k: string; name: string; text: string; rp: number; fund: number; trust: number; need: string[]; ok(f: Flight): boolean; lv?: number; once?: boolean; after?: string; how?: string };
/** 自己帶氧化劑的才叫火箭：噴射、旋翼、螺旋槳不算 */ const isRocket = (d: PartDef) => !!d.engine && !d.engine.jet && !d.engine.rotor && !d.engine.prop, rocket = (s: Vessel) => s.L.insts.some(i => isRocket(i.def)), carry = (s: Vessel, q: string) => s.L.insts.some(i => i.def.sci === q && s.on(i)), at = (s: Vessel, km: number) => [...s.feats].some(f => f.startsWith('sci@') && +f.slice(4) >= km);
/** 入門：從地面量溫度開始，一步一步往上。順序固定，但同時會開放好幾個讓玩家挑 */
export const FIRST: Spec[] = [
  { k: 'a-ground', name: '海風幾度', text: '在發射台上做一次實驗，留下第一筆紀錄。', how: '帶一支溫度計或氣壓計上發射台，按 O。不用起飛。', rp: 4, fund: 60, trust: 1, lv: 1, need: [], once: true, ok: f => f.s.feats.has('sci:home:land') },
  { k: 'a-lift', name: '離開地面', text: '讓氣球升到 500 公尺。', how: '在發射台按空白鍵充氣，等它自己飄起來。', rp: 4, fund: 60, trust: 1, lv: 1, need: [], once: true, ok: f => f.s.maxAlt > 500 && f.s.body.home && f.s.L.insts.some(i => i.def.lift) },
  { k: 'a-read', name: '越高越冷嗎', text: '在 1 公里以上的空中做一次實驗。', how: '氣球過了 1 公里後按 O，和地面的數字比一比。', rp: 6, fund: 70, trust: 1, lv: 1, need: [], once: true, ok: f => at(f.s, 1) },
  { k: 'a-home', name: '把儀器帶回來', text: '升到 1 公里以上，再平安落地。', how: '按空白鍵讓降落傘待命，再按 K 收起氣球。', rp: 6, fund: 80, trust: 2, lv: 1, need: [], once: true, ok: f => f.ended && f.s.body.home && f.s.maxAlt > 1000 && f.s.L.insts.some(i => i.def.sci && f.s.on(i)) },
  { k: 'a-diet', name: '輕一點，再高一點', text: '讓氣球升到 4 公里。', how: '氣球能到多高，要看吊著多重的東西。把用不到的零件拿掉。', rp: 8, fund: 90, trust: 2, lv: 2, need: [], once: true, after: 'a-home', ok: f => f.s.maxAlt > 4000 && f.s.L.insts.some(i => i.def.lift) },
  { k: 'b-fire', name: '第一次點火', text: '用火箭飛到海拔 300 公尺。', how: '小火箭上面放鼻錐，底下裝尾翼，按空白鍵。', rp: 6, fund: 90, trust: 3, lv: 1, need: ['rocket1'], once: true, ok: f => rocket(f.s) && f.s.maxAlt > 300 },
  { k: 'b-back', name: '回得來的火箭', text: '用火箭飛過 1 公里，再開傘平安落地。', how: '燒完後按空白鍵分離，再按一次讓降落傘待命。', rp: 8, fund: 100, trust: 3, lv: 2, need: ['rocket1'], once: true, after: 'b-fire', ok: f => f.ended && rocket(f.s) && f.s.maxAlt > 1000 && (f.s.feats.has('chuted') || f.s.chute === 'open' || f.s.chute === 'down') },
  { k: 'b-sound', name: '比聲音還快', text: '超過音速，大約每秒 340 公尺。', how: '外形越細長越好。側面掛太多東西會被空氣擋住。', rp: 8, fund: 110, trust: 3, lv: 2, need: ['rocket2'], once: true, ok: f => f.s.feats.has('mach1') },
  { k: 'b-ten', name: '雲的上面', text: '在 10 公里以上做一次實驗。', how: '快到最高點時按 O，那時最平穩。', rp: 10, fund: 130, trust: 3, lv: 2, need: ['rocket2'], once: true, ok: f => at(f.s, 10) },
  { k: 'b-moss', name: '苔蘚也想飛', text: '帶苔蘚瓶飛過 10 公里，再平安帶回來。', how: '苔蘚瓶掛在探測核心旁邊，和降落傘同一節。', rp: 10, fund: 120, trust: 4, lv: 2, need: ['rocket2', 'field'], once: true, ok: f => f.ended && f.s.maxAlt > 10_000 && carry(f.s, 'goo') },
  { k: 'b-photo', name: '看得見弧線', text: '帶相機飛過 30 公里，再平安回來。', how: '從那個高度看，地平線會彎。', rp: 12, fund: 150, trust: 5, lv: 3, need: ['liquid', 'fairT'], once: true, ok: f => f.ended && f.s.maxAlt > 30_000 && f.s.L.insts.some(i => i.def.cam && f.s.on(i)) },
  { k: 'c-plane', name: '貼著海面飛', text: '用噴射飛機飛到 1 公里高，再平安降落。', how: '從跑道出發。速度夠了再拉起機頭。', rp: 10, fund: 130, trust: 3, lv: 3, need: ['plane'], once: true, ok: f => f.ended && f.s.plane && f.s.maxAlt > 1000 },
];
const has = (s: Vessel, f: (d: PartDef) => unknown) => s.L.insts.some(i => s.on(i) && f(i.def)), sci = (s: Vessel) => has(s, d => d.sci);
/** 入門任務要帶什麼：這艘船缺的東西；空字串＝做得到 */
export function lacks(k: string, s: Vessel): string {
  if (k === 'a-ground' || k === 'a-read' || k === 'b-ten' || k === 'a-home') return sci(s) ? '' : '實驗儀器'; if (k === 'a-lift' || k === 'a-diet') return has(s, d => d.lift) ? '' : '氣球';
  if (k === 'b-fire' || k === 'b-back' || k === 'b-sound') return !has(s, isRocket) ? '火箭引擎' : k === 'b-back' && !has(s, d => d.chute) ? '降落傘' : ''; if (k === 'b-moss') return has(s, d => d.sci === 'goo') ? '' : '苔蘚瓶'; if (k === 'b-photo') return has(s, d => d.cam) ? '' : '相機';
  if (k === 'c-plane' || k.startsWith('pax-')) return s.plane ? '' : '飛機'; if (k === 'drive' || k === 'moonDrive') return s.wheels > 1 ? '' : '車輪'; return '';
}
/** 要飛到多高（公尺），用來顯示進度 */ export const RISE: Record<string, number> = { 'a-lift': 500, 'a-read': 1000, 'a-home': 1000, 'a-diet': 4000, 'b-fire': 300, 'b-back': 1000, 'b-ten': 10_000, 'b-moss': 10_000, 'b-photo': 30_000, 'c-plane': 1000, solid: 70_000 };
/** 自由委託：都是「想點子才做得到」的題目，不規定怎麼拼 */
export const JOBS: Spec[] = [
  { k: 'three', name: '一次放三台', text: '同一趟任務投放 3 台獨立運作的載具。母船帶小孩出門。', rp: 14, fund: 170, trust: 3, lv: 3, need: ['sat'], ok: f => f.deployed >= 3 },
  { k: 'six', name: '蒲公英', text: '同一趟任務投放 6 台獨立載具。', rp: 26, fund: 320, trust: 4, lv: 4, need: ['comm2'], ok: f => f.deployed >= 6 },
  { k: 'solid', name: '只有煙火', text: '只用固態火箭越過 70 公里。', rp: 10, fund: 110, trust: 3, lv: 3, need: ['solid'], ok: f => f.solidOnly && f.s.maxAlt > 70_000 },
  { k: 'tiny', name: '口袋衛星', text: '發射時不到 8 噸，照樣入軌。', rp: 14, fund: 150, trust: 3, lv: 3, need: ['light', 'orbit1'], ok: f => f.mass < 8000 && f.s.orbited },
  { k: 'soft', name: '像羽毛一樣', text: '不靠降落傘，以每秒 2 公尺以下落地。', rp: 14, fund: 160, trust: 4, lv: 3, need: ['land'], ok: f => f.ended && f.s.maxAlt > 300 && f.soft < 2 },
  { k: 'drive', name: '開車兜風', text: '開著自己拼的車跑 2 公里，哪一顆星球都可以。', rp: 10, fund: 100, trust: 2, lv: 2, need: ['rover1'], ok: f => f.drove > 2000 },
  { k: 'moonDrive', name: '近月越野', text: '在近月開車跑 1 公里。', rp: 24, fund: 300, trust: 5, lv: 5, need: ['rover1', 'heavy2'], ok: f => f.drove > 1000 && f.s.body.id === 'near' },
  { k: 'net', name: '圍成一圈', text: '讓 3 顆衛星同時繞著暖汐轉。', rp: 18, fund: 240, trust: 4, lv: 4, need: ['sat', 'orbit1'], ok: f => f.sats >= 3 },
  { k: 'heavy', name: '搬家公司', text: '把 8 噸以上的東西送進軌道。', rp: 18, fund: 260, trust: 3, lv: 3, need: ['heavy'], ok: f => f.s.orbited && f.s.body.home && f.s.mass > 8000 },
  { k: 'pax-one', name: '第一批乘客', text: '載客人到另一座機場，至少拿到 4 顆星。', how: '帶一節客艙從跑道出發，右邊的航班表選目的地。轉彎慢一點、落地輕一點。', rp: 16, fund: 160, trust: 5, lv: 3, need: ['pax1'], once: true, ok: f => !!f.legs?.some(l => l.stars >= 4) },
  { k: 'pax-cape', name: '北岬的郵包', text: '載客飛到 60 公里外的北岬。', how: '路比較長，巡航時可以按 . 加快時間。', rp: 14, fund: 140, trust: 4, lv: 3, need: ['pax1'], ok: f => !!f.legs?.some(l => l.to === 'cape') },
  { k: 'pax-round', name: '當天來回', text: '同一架飛機連續飛兩趟航班。', how: '落地停穩後，在航班表選下一個目的地，會自動加油、掉頭。', rp: 16, fund: 150, trust: 4, lv: 3, need: ['pax1'], ok: f => (f.legs?.length ?? 0) >= 2 },
  { k: 'pax-many', name: '五十六張機票', text: '一次載 50 位以上的客人平安抵達。', how: '兩節寬體客艙就有 56 個座位。機翼和引擎也要跟著加大。', rp: 24, fund: 300, trust: 6, lv: 4, need: ['pax2'], ok: f => !!f.legs?.some(l => l.pax >= 50) },
  { k: 'pax-isle', name: '島上的婚禮', text: '載客飛到 170 公里外的南汐，拿到 5 顆星。', how: '油要帶夠。全程溫柔一點，新娘抱著蛋糕。', rp: 26, fund: 320, trust: 7, lv: 5, need: ['pax1'], ok: f => !!f.legs?.some(l => l.to === 'isle' && l.stars >= 5) },
  { k: 'tour', name: '看一次黑色的天空', text: '載旅客飛上太空，再平安帶回來。', how: '用旅客返回艙。繞一圈的票價，比只上太空貴一倍多。', rp: 26, fund: 260, trust: 8, lv: 4, need: ['tour'], ok: f => f.ended && tour(f.s) > 0 },
  { k: 'st-core', name: '第一個房間', text: '讓一座住得了人、帶著補給的太空站繞著暖汐轉。', how: '客艙加補給艙，兩端留對接口。太空船本身有人有補給也算。', rp: 24, fund: 320, trust: 6, lv: 4, need: ['station'], once: true, ok: f => !!f.bases?.some(b => b.body === 'home' && b.orbit && b.food > 0 && b.ports > 0) },
  { k: 'st-food', name: '有人送信來', text: '派一艘補給船對接太空站，送上 20 人日以上的補給。', how: '補給船不用載人，探測核心、姿態噴嘴、補給艙和對接口就夠了。', rp: 24, fund: 300, trust: 5, lv: 4, need: ['station'], after: 'st-core', ok: f => f.s.feats.has('resupply') },
  { k: 'st-shift', name: '換班', text: '載人飛船對接太空站，分開後平安回家。', how: '分開時按對接面板上的「分離」，再照平常的方式返回。', rp: 30, fund: 380, trust: 8, lv: 5, need: ['station'], after: 'st-core', ok: f => f.ended && f.s.body.home && f.s.crew > 0 && f.s.feats.has('shift') },
  { k: 'st-long', name: '住滿六十天', text: '讓太空站連續有人住六十天，補給不能斷。', how: '時間在基地也會走。補給快用完時先送一趟。', rp: 34, fund: 420, trust: 8, lv: 4, need: ['station'], after: 'st-core', once: true, ok: f => !!f.bases?.some(b => b.days >= 60) },
  { k: 'st-lab', name: '樓上的實驗室', text: '太空站裝上軌道實驗艙，再住進兩個人以上。', how: '可以整座發射，也可以把實驗艙另外送上去對接。', rp: 34, fund: 440, trust: 6, lv: 5, need: ['station2'], after: 'st-core', once: true, ok: f => !!f.bases?.some(b => b.labs > 0 && b.crew >= 2) },
  { k: 'st-moon', name: '繞著月亮住', text: '讓一座有人、還有補給的太空站繞著近月轉。停在地面上的基地不算。', rp: 60, fund: 700, trust: 12, lv: 5, need: ['station2'], once: true, ok: f => !!f.bases?.some(b => b.body === 'near' && b.orbit && b.food > 0) },
  { k: 'st-city', name: '上面的人', text: '一座太空站住進十二個人。', rp: 80, fund: 900, trust: 14, lv: 5, need: ['station3'], once: true, ok: f => !!f.bases?.some(b => b.crew >= 12) },
  { k: 'home2', name: '飛回原來的地方', text: '同一趟任務，讓第一節折返，站回發射場。', how: '留多一點燃料，早一點分離。畫面右邊會寫夠不夠飛回來。', rp: 30, fund: 380, trust: 8, lv: 5, need: ['reuse'], after: 'home1', ok: f => f.s.feats.has('rtls') },
  { k: 'home1', name: '自己回家的火箭', text: '讓第一節自己飛回來，站穩。', rp: 26, fund: 340, trust: 7, lv: 4, need: ['reuse'], ok: f => f.boosterHome },
  { k: 'high', name: '借風飛高', text: '用噴射飛機爬到 12 公里高，再平安落地。', rp: 14, fund: 150, trust: 3, lv: 3, need: ['plane2'], ok: f => f.ended && f.s.plane && f.s.maxAlt > 12_000 },
  { k: 'moss', name: '苔蘚旅行團', text: '帶苔蘚瓶越過 70 公里，再平安帶回來。', rp: 10, fund: 100, trust: 3, lv: 3, need: ['liquid', 'field'], ok: f => f.ended && f.s.body.home && f.s.maxAlt > 70_000 && f.s.L.insts.some(i => i.def.sci === 'goo' && f.s.on(i)) },
  { k: 'fast', name: '最快的回家路', text: '進入暖汐大氣層的那一刻，速度超過每秒 3,000 公尺，再平安落地。', rp: 20, fund: 230, trust: 4, lv: 4, need: ['crew1', 'heavy'], ok: f => f.ended && f.s.body.home && f.s.feats.has('fastin') },
  { k: 'crane', name: '空中吊車', text: '用吊索絞盤把貨物輕輕放到地面，再切斷吊索。', rp: 22, fund: 280, trust: 5, lv: 4, need: ['land2', 'rover1'], ok: f => f.s.feats.has('crane') },
  { k: 'drone', name: '別的天空', text: '用電動旋翼在母星以外飛起來。', rp: 34, fund: 380, trust: 7, lv: 5, need: ['plane3', 'comm'], ok: f => f.s.feats.has('rotor:far') },
  { k: 'float', name: '飄在雲上', text: '讓氣球載著儀器，在 5 公里以上的高空停留一分鐘。', rp: 12, fund: 140, trust: 3, lv: 2, need: ['field'], ok: f => f.s.feats.has('float') },
  { k: 'escape', name: '虛驚一場', text: '發射途中啟動逃生塔，讓太空人平安落地。', rp: 12, fund: 120, trust: 4, lv: 3, need: ['safety'], ok: f => f.ended && f.s.crew > 0 && f.s.feats.has('abort') },
  { k: 'stack', name: '一疊盤子', text: '同一趟任務放出 4 台獨立載具，全部留在暖汐軌道上。以前放的不算。', rp: 22, fund: 300, trust: 4, lv: 4, need: ['comm'], ok: f => f.fresh >= 4 },
  { k: 'listen', name: '別的星球的聲音', text: '帶聲音桅杆去另一顆星球，在地面錄一段。', rp: 26, fund: 320, trust: 6, lv: 4, need: ['sense', 'land'], ok: f => f.s.feats.has('mic:far') },
  { k: 'tidy', name: '把天空打掃乾淨', text: '用電動力纜，不燒燃料，讓衛星的軌道慢慢變低。', rp: 20, fund: 240, trust: 5, lv: 3, need: ['probe2'], ok: f => f.s.feats.has('tether') },
  { k: 'skip', name: '踮腳尖', text: '降落在跳石上。輕輕的，不然會彈走。', rp: 40, fund: 420, trust: 6, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('land:skip') },
  { k: 'hop', name: '跳房子', text: '在母星以外，用彈跳腿跳一下，再穩穩落地。', rp: 28, fund: 320, trust: 6, lv: 4, need: ['jumpT'], ok: f => f.s.feats.has('hop:far') && f.s.phase === 'landed' && f.s.still > 0 },
  { k: 'lantern', name: '留一盞燈', text: '在另一顆星球停穩，點亮回聲燈。', how: '裝上回聲燈，落地後按 U。它會每十一秒閃一次。', rp: 30, fund: 300, trust: 9, lv: 4, need: ['jumpT', 'land'], ok: f => !f.s.body.home && f.s.phase === 'landed' && f.s.lampOn && f.s.aero.insts.some(i => i.def.beat) },
  { k: 'sunny', name: '不燒火的火箭', text: '在太空裡用日光引擎推進，讓船跑出暖汐的引力圈。', rp: 44, fund: 460, trust: 7, lv: 5, need: ['sunT'], ok: f => f.s.body.id !== 'home' && f.s.feats.has('helio') },
  { k: 'salt', name: '嚐一口海', text: '降落鹽鏡，做一次實驗。', rp: 40, fund: 420, trust: 7, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('sci:salt:land') },
  { k: 'plume', name: '追上彗星', text: '飛到白羽身邊 100 公里內，做一次實驗。', how: '它的軌道很扁，在它靠近太陽時出發最省力。', rp: 60, fund: 620, trust: 12, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('sci:plume:close') },
  { k: 'comb', name: '風琴手', text: '降落蜂月，待到能做一次實驗。', rp: 46, fund: 480, trust: 7, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('sci:comb:land') },
  { k: 'glass', name: '照照鏡子', text: '帶相機降落夜璃。', rp: 70, fund: 720, trust: 9, lv: 5, need: ['giant2'], ok: f => f.s.body.id === 'glass' && f.s.phase === 'landed' && f.s.aero.insts.some(i => i.def.cam) },
  { k: 'velvet', name: '赤腳的地方', text: '載人降落絨月，再帶一點樣本上船。', rp: 90, fund: 900, trust: 16, lv: 5, need: ['giant2'], ok: f => f.s.body.id === 'moss' && f.s.phase === 'landed' && f.s.crew > 0 && f.s.feats.has('sample:moss') },
  { k: 'drift', name: '漂流瓶', text: '讓探測器快到連太陽都拉不住。', how: '目的地選「飛出太陽系」。繞著暖汐加速，大約要 2,700 m/s。', rp: 60, fund: 620, trust: 10, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('escape') && !f.s.crew },
  { k: 'under', name: '環底下的雪', text: '降落牧石，做一次實驗。', rp: 56, fund: 600, trust: 9, lv: 5, need: ['deepT'], ok: f => f.s.feats.has('sci:herd:land') },
  { k: 'wall', name: '站在中間', text: '降落陰晴，插一面旗子。', rp: 84, fund: 860, trust: 12, lv: 5, need: ['giant2'], ok: f => f.s.feats.has('land:dusk') && f.s.feats.has('flag:dusk') },
  { k: 'half', name: '藍色半邊天', text: '帶相機降落潮痕。', rp: 88, fund: 900, trust: 12, lv: 5, need: ['giant2'], ok: f => f.s.body.id === 'tide' && f.s.phase === 'landed' && f.s.aero.insts.some(i => i.def.cam) },
  { k: 'coral', name: '摘一枝不會謝的', text: '在紅珊採樣。', rp: 90, fund: 920, trust: 13, lv: 5, need: ['giant2'], ok: f => f.s.feats.has('sample:reef') },
  { k: 'resc', name: '聽見求救', text: '一艘小艇在暖汐軌道上沒了燃料。把上面的人接回家。', how: '帶一個空的救援吊艙和姿態噴嘴。入軌後目標會自動選好，靠到 40 公尺內按 E 接人，再平安落地。', rp: 34, fund: 420, trust: 12, lv: 4, need: ['rescueT'], once: true, ok: f => f.ended && f.s.body.home && f.s.feats.has('saved:resc') && f.s.L.insts.some(i => i.def.save && f.s.on(i)) },
  { k: 'resc2', name: '近月的燈', text: '測量員困在近月軌道上。去接他們回來。', how: '和上次一樣靠過去接人，只是這次在近月旁邊。先照登月的航線飛，進入近月軌道後會自動對準小艇。範例船「漁火二號」燃料夠來回。', rp: 60, fund: 760, trust: 16, lv: 5, need: ['rescueT', 'land'], after: 'resc', once: true, ok: f => f.ended && f.s.body.home && f.s.feats.has('saved:resc2') && f.s.L.insts.some(i => i.def.save && f.s.on(i)) },
  { k: 'orb-mail', name: '郵差的路線', text: '把衛星放到 300 公里高的圓軌道，誤差 15 公里以內。', how: '入軌後打開星圖，填高度就能畫線。目標軌道是虛線圈。', rp: 16, fund: 200, trust: 3, lv: 3, need: ['orbit1'], aim: { ap: 300_000, pe: 300_000, tol: 15_000 }, ok: f => onAim(f.s, { ap: 300_000, pe: 300_000, tol: 15_000 }) },
  { k: 'orb-long', name: '長長的影子', text: '低的一邊 100 公里，高的一邊 2,000 公里。誤差 30 公里以內。', how: '扁的軌道，一邊飛得很快，一邊停得很久。只要在近地點加速一次。', rp: 22, fund: 280, trust: 4, lv: 3, need: ['sat'], aim: { ap: 2_000_000, pe: 100_000, tol: 30_000 }, ok: f => onAim(f.s, { ap: 2_000_000, pe: 100_000, tol: 30_000 }) },
  { k: 'orb-post', name: '高處的哨兵', text: '在 1,000 公里高的圓軌道放一顆衛星，誤差 25 公里以內。', how: '先把遠地點拉到 1,000 公里，飛到那裡再變圓。', rp: 26, fund: 340, trust: 4, lv: 4, need: ['survey'], aim: { ap: 1_000_000, pe: 1_000_000, tol: 25_000 }, ok: f => onAim(f.s, { ap: 1_000_000, pe: 1_000_000, tol: 25_000 }) },
  { k: 'dig-home', name: '海邊的鐵盒', text: '用地下回音儀，在暖汐挖出一樣東西。', how: '把回音儀裝在探測車上，跟著訊號開。到了停車，按 J。', rp: 18, fund: 200, trust: 6, lv: 2, need: ['echoT'], once: true, ok: f => f.s.feats.has('dig:home') },
  { k: 'dig-far', name: '不是我們埋的', text: '在別的星球，用地下回音儀挖出一樣東西。', how: '回音儀裝在車上，一起帶過去。', rp: 44, fund: 460, trust: 12, lv: 5, need: ['echoT', 'heavy2'], ok: f => f.s.feats.has('dig:far') },
  { k: 'fest', name: '港口的夏祭', text: '在 500 公尺以上的天空放三支煙火。', how: '裝上煙火箱，飛起來以後按 U，一次放一支。', rp: 8, fund: 90, trust: 8, lv: 2, need: ['festT'], ok: f => f.s.feats.has('fest') },
  { k: 'ribbon', name: '天上的緞帶', text: '拉著彩煙飛 20 秒。', how: '裝上彩煙罐，按 U 拉煙。', rp: 8, fund: 80, trust: 6, lv: 2, need: ['festT'], ok: f => f.s.feats.has('ribbon') },
  { k: 'grand', name: '走遍每一個地方', text: '同一艘船，在三顆不同的星球或衛星上降落。', rp: 80, fund: 850, trust: 12, lv: 5, need: ['mineT'], ok: f => [...f.s.feats].filter(q => q.startsWith('land:') && q !== 'land:home').length >= 3 },
];
export const JOB: Record<string, Spec> = Object.fromEntries([...FIRST, ...JOBS].map(j => [j.k, j])); /** 同時最多接幾件委託、釘選幾個目標 */ export const HANDS = 3;
/** 只出現一次，但有人付錢請你做：還是要先接 */ const HIRED = new Set(['resc', 'resc2', 'pax-one']);
import type { Order } from './order.ts';
/** 自動記錄的目標：做到就算，不用先接。委託才要接 */ export const isAuto = (k: string) => !!JOB[k]?.once && !HIRED.has(k); const AUTOS = Object.values(JOB).filter(j => isAuto(j.k));
export interface News { t: number; who: string; text: string; good?: boolean }
interface RS { i: number; p: number }
export interface Report { lines: string[]; rp: number; fund: number; trust: number; /** 進倉庫的估值，不是現金 */ stock?: number }
export const YEAR = 382 * DAY, MONTH = YEAR / 12;
/** 設計圖的指紋：零件、接法、位置和裝載都一樣才算同一張 */
/** 這艘船是第幾次發射的 */ const lauOf = (v: Vessel) => [...v.feats].find(f => f.startsWith('lau:'))?.slice(4);
const sameAs = (d: Design) => { const f = (n: import('./design.ts').Node): unknown => [n.p, n.at, n.n ?? 1, +(n.y ?? 0).toFixed(3), +(n.a ?? 0).toFixed(3), n.mir ? 1 : 0, n.fl ?? 1, n.tl ?? 1, n.rot?.map(x => +x.toFixed(3)) ?? 0, n.kids.map(f)], j = JSON.stringify(d.root ? f(d.root) : ''); let h = 5381; for (let i = 0; i < j.length; i++) h = h * 33 + j.charCodeAt(i) >>> 0; return `#${j.length}-${h}`; };
/** 下一次結帳是什麼時候：跨過月份界線一秒 */ export const nextMonth = (t: number) => (Math.floor(t / MONTH + 1e-9) + 1) * MONTH + 1;
export const dateOf = (t: number) => { const y = Math.floor(t / YEAR), m = Math.floor((t - y * YEAR) / MONTH) + 1; return `新曆 ${47 + y} 年 ${Math.min(12, m)} 月`; };
export class Career {
  works = newWorks();
  journal = journal();
  /** 蓋好的設施（每次載入由世界資料帶入） */ perk: Record<string, number> = {};
  /** 對手剛做到、還沒放進世界的事 */ deeds: { n: string; m: string; t: number }[] = [];
  /** 演過哪些劇情 */ told: string[] = []; funds = 260; rp = 0; trust = 50; /** 國家每月願意投入多少 */ commit = 160; tech = new Set(['start']); /** 誰最先做到 */ first: Record<string, { who: string; t: number }> = {}; mine: Record<string, number> = {}; news: News[] = []; rivals: Record<string, RS> = {}; jobs: Job[] = []; lessons: Record<string, number> = {}; launches = 0; failures = 0; lost = 0; streak = 0; month = 0; seed = 20471; live = true; /** 上次失敗的設計，趕工重做比較便宜 */ redo = ''; best: Record<string, number> = {}; /** 各航線最近飛了幾班：飛太密，客人會變少 */ routes: Record<string, { n: number; t: number }> = {}; seen = false; /** 跳過第一次飛行的引導 */ solo = false; jobN = 0;
  constructor() { for (const r of RIVALS) this.rivals[r.id] = { i: 0, p: 0 }; this.deal(); this.say(0, NATION, '議會通過成立航太局。經費不多，牆上只掛了一張空白的星圖。', true); }
  rnd() { this.seed = Math.imul(this.seed ^ (this.seed >>> 15), 1 | this.seed) + 0x6d2b79f5 | 0; let x = this.seed; x ^= x + Math.imul(x ^ (x >>> 7), 61 | x); return ((x ^ (x >>> 14)) >>> 0) / 4294967296; }
  say(t: number, who: string, text: string, good?: boolean) { this.news.unshift({ t, who, text, good }); this.news.length = Math.min(this.news.length, 60); }
  has(p: PartDef | string): boolean { const d = typeof p === 'string' ? PART[p] : p, id = d?.id ?? p as string; if(id==='medCab')return this.fieldFindings.includes(9);for (const t of this.tech) if (TECH[t].parts.includes(id)) return true; return !!d?.like && (!d.need || this.tech.has(d.need)) && !OWNED.has(id) && this.has(d.from ?? d.like); }
  /** 這艘船裡還沒解鎖的零件 */
  /** 還差哪一項科技才能用這個零件；沿著它的前一代往回找，已經會的不提 */
  lack(id: string): Tech | undefined { const p = PART[id]; if (!p || this.has(p)) return undefined; const own = TECHS.find(t => t.parts.includes(id)); if (own) return own; const up = p.from ?? p.like; return (up ? this.lack(up) : undefined) ?? (p.need && !this.tech.has(p.need) ? TECH[p.need] : undefined); }
  locked(d: Design) { return d.root ? [...new Set(layout(d.root).insts.map(i => i.def).filter(p => !this.has(p)).map(p => p.name))] : []; }
  can(t: Tech) { return !this.tech.has(t.id) && t.need.every(n => this.tech.has(n)); }
  /** 高階科技的證據：哪一條路、什麼時候、哪艘船 */ proof: Record<string, Proof> = {};
  /** 要不要證據、拿到了沒 */ proved(id: string) { return !PROOF[id] || !!this.proof[id]; }
  /** 記下一份證據；第一次才算，之後不覆寫 */ prove(id: string, way: string, t: number, ship: string) { if (this.proof[id] || !PROOF[id]) return false; this.proof[id] = { way, t, ship }; return true; }
  /** 可以研究了：前置、證據、知識都夠 */ ready(t: Tech) { return this.can(t) && this.proved(t.id) && this.rp >= t.rp; }
  learn(id: string) { const t = TECH[id]; if (!this.ready(t)) return false; this.rp -= t.rp; this.tech.add(id); this.deal(); return true; }
  // Existing cash and mission rewards are never clawed back.
  returnReserve=100
  lifeReserve=0
  spendable(){return Math.max(0,this.funds-this.returnReserve-this.lifeReserve)}
  books?:Books; lastCompleted?:number;
  grant=0
  canBorrow(){return this.funds<this.bill(STARTER[0])}
  loan(){
    if(!this.canBorrow())return -1
    this.share=0
    this.lau[++this.launches]={share:0,flew:{},called:{},k:sameAs(STARTER[0]),loan:true}
    return 1
  }
  funded:string[]=[]
  targets:string[]=[]
  researchPath(ids:string[]){
    const seen=new Set<string>(),missing:Tech[]=[]
    const visit=(id:string)=>{
      if(seen.has(id)||this.tech.has(id)||!TECH[id])return
      seen.add(id);TECH[id].need.forEach(visit);missing.push(TECH[id])
    }
    ids.forEach(visit)
    const total=missing.reduce((s,t)=>s+t.rp,0)
    return {missing,total,gap:Math.max(0,total-this.rp)}
  }
  supportLimit(){return 3*this.income()}
  support(months=1){return Math.max(0,Math.min(this.income()*months,Math.floor(this.supportLimit()-this.grant)))}
  // Shared across renamed, rebuilt or freshly docked stations in the same environment.
  papers:string[]=[]; fieldFindings:number[]=[];
  fieldWork:Record<string,{rp:number,fund:number}>={}
  fieldBudget(body:{home?:boolean,id:string},orbit:boolean){
    const key=body.id+(orbit?'/orbit':'/surface'),scale=body.home?1:body.id==='near'?1.6:2.6
    const spent=this.fieldWork[key]??{rp:0,fund:0}
    return {key,spent,rp:Math.max(0,3*Math.round(4*scale)-spent.rp),fund:Math.max(0,3*Math.round(70*scale)-spent.fund)}
  }
  report(body:{home?:boolean,id:string},orbit:boolean,m:{rp:number,fund:number,papers?:string[]}){
    const b=this.fieldBudget(body,orbit);
    if(m.papers?.length){const list=m.papers,unique=[...new Set(list)].filter(key=>{const id=Number(key.split('/')[2]);return key.startsWith(b.key+'/')&&Number.isInteger(id)&&id>=0&&id<=10&&!this.papers.includes(key);});
      for(const key of unique){this.papers.push(key);const id=Number(key.split('/')[2]);if(id>=5&&id<=10&&!this.fieldFindings.includes(id))this.fieldFindings.push(id);}
      if(!unique.length)return {rp:0,fund:0};
      // First verified samples/problems have their own international commission; ordinary baselines retain the old ceiling.
      const advanced=unique.filter(key=>Number(key.split('/')[2])>=5).length,ordinary=unique.length-advanced;
      const perRP=Math.round(m.rp/list.length),perCash=Math.round(m.fund/list.length),cash=Math.min(b.fund,ordinary*perCash),know=Math.min(b.rp,ordinary*perRP);
      if(cash||know)this.fieldWork[b.key]={rp:b.spent.rp+know,fund:b.spent.fund+cash};
      return {rp:this.tech.size>=TECHS.length?0:know+advanced*perRP,fund:cash+advanced*perCash};
    }
    const rp=Math.min(b.rp,m.rp),fund=Math.min(b.fund,m.fund)
    if(rp||fund)this.fieldWork[b.key]={rp:b.spent.rp+rp,fund:b.spent.fund+fund}
    return {rp,fund}
  }
  income() { return Math.round(this.commit * (.55 + this.trust / 100 * .9)) + ('museum' in this.perk ? 12 : 0); }
  /** 發射費用：失敗後馬上照同一張圖再造，備料都在，便宜四成 */
  /** 最近一次發射付了原價的幾成：重造打六折，回收也只能收回六折的份 */ share = 1; /** 每次發射各自的帳：實付幾成、舊件飛過幾次、取過的名字、照哪張圖。天上同時有好幾艘時才不會混 */ lau: Record<string, { loan?:boolean; share: number; flew: Record<string, number>; called: Record<string, string>; k: string }> = {};
  subsidy(d:Design,want?:number){
    if(!this.grant||!d.root)return 0
    const g=this.goal()
    if(!g||this.funded.includes(g.id))return 0
    const ids=layout(d.root).insts.map(i=>i.def.id)
    if(!ids.some(p=>['temp','baro','gpr','core1','rad','labM','labG','busN','aiC','claw','winch'].includes(p)))return 0
    const fresh=costOf(d)-match(d,this.depot,want).reduce((n,u)=>n+u.value,0)
    return Math.max(0,Math.min(this.grant,Math.round(fresh*(this.again(d)?.6:1))))
  }
  bill(d:Design,want?:number){return this.gross(d,want)-this.subsidy(d,want)}
  gross(d: Design, want?: number) { const U = match(d, this.depot, want), c = costOf(d) - U.reduce((a, u) => a + u.value, 0); return Math.round(this.again(d) ? c * .6 : c) + U.reduce((a, u) => a + refit(u), 0); }
  /** 補給船的造價：倉庫有同型的就拿去用，玩家取過名字的不動；重飛失事船的優惠不適用 */
  freight(d: Design) { const U = match(d, this.depot.filter(u => !u.named)); return { cost: Math.round(costOf(d) - U.reduce((a, u) => a + u.value, 0)) + U.reduce((a, u) => a + refit(u), 0), units: U }; }
  /** 派一班：付錢，用掉的庫存同時出庫，下一班就不能再抵一次 */
  ship(d: Design): Unit[] | null { const { cost, units } = this.freight(d); if (cost > this.funds) return null; cash(this,'航線載具與整備',-cost); this.depot = this.depot.filter(u => !units.includes(u)); return units; }
  /** 倉庫：付過錢又平安回來的火箭，或單獨一節 */ depot: Unit[] = []; unitN = 0; 
  /** 平安回來的收進倉庫；同一節重複結算只算一次 */
  stock(v: Vessel, name: string): Unit | null {
    if(v.feats.has('loan')||this.lau[lauOf(v)??this.launches]?.loan)return null
    const g = salvage(v); if (!g || g.value < 2) return null; const no = lauOf(v) ?? String(this.launches), rec = this.lau[no] ?? { share: no === String(this.launches) ? this.share : 1, flew: {}, called: {}, k: '' }, src = `${no}:${g.root}`, old = this.depot.find(u => u.src === src); if (old) return old; const plan = JSON.parse(JSON.stringify(v.design)) as Design;
    const u: Unit = { id: ++this.unitN, src, name: recall(rec.called, g.count) ?? name, ...(recall(rec.called, g.count) ? { named: true } : {}), ...(v.feats.has('caught') ? { soft: true } : {}), node: g.node, count: g.count, value: g.value, share: Math.min(1, rec.share), uses: 1 + (recall(rec.flew, g.count) ?? 0), wet: v.phase === 'splashed', plan }; this.depot.push(u); if (this.depot.length > ROOM) this.sell(this.depot.filter(x => x !== u).sort((a, b) => +!!a.named - +!!b.named || worth(a) - worth(b))[0].id); /* 滿了就讓出原本最不值錢的那一件，剛回來的一定留著 */ return u;
  }
  /** 一次訂 n 枚同一型，全新的直接進倉庫 */
  lotCost(d: Design, n: number) { return Math.round(costOf(d) * n * (1 - lotOf(n))); }
  buy(v: Vessel, n: number): string { const d = v.design, g = salvage(v), c = this.lotCost(d, n), lack = this.locked(d); if (!Number.isInteger(n) || n < 1) return '數量要是 1 以上的整數'; if (!g || g.value < 2) return '這張圖沒有東西可以訂'; if (lack.length) return `還沒研究出${lack.slice(0, 2).join('、')}`; if (this.depot.length + n > ROOM) return `倉庫只剩 ${ROOM - this.depot.length} 格`; if (c > this.funds) return `經費不夠，還差 ${Math.ceil(c - this.funds)} 萬銖`; cash(this,'購買整船',-c); const lot = this.unitN + 1; for (let i = 0; i < n; i++) { const id = ++this.unitN; this.depot.push({ id, src: `lot${id}`, name: d.name || '未命名', node: JSON.parse(JSON.stringify(g.node)), count: { ...g.count }, value: g.value, share: 1 - lotOf(n), uses: 0, wet: false, lot, ...(v.plane ? { plane: true } : {}), plan: JSON.parse(JSON.stringify(d)) }); } return ''; }
  name(id: number, to: string) { const u = this.depot.find(x => x.id === id), n = clean(to); if (!u || !n) return false; u.name = n; u.named = true; return true; }
  sell(id: number) { const u = this.depot.find(x => x.id === id); if (!u) return 0; const w = worth(u); this.depot = this.depot.filter(x => x !== u); cash(this,'庫存出售',w); return w; }
  /** 是不是失事那張圖：看零件和接法，不看船名 */ again(d: Design) { return !!this.redo && this.redo === sameAs(d); }
  prep(d: Design, want?: number) { const n = Math.min(20, 2 + (costOf(d) - match(d, this.depot, want).reduce((a, u) => a + u.value * .8, 0)) / 14) * ('hall' in this.perk ? .7 : 1); return Math.round(this.again(d) ? Math.min(6, n) : n); }
  adj(dt: number, k = 1) { this.trust = Math.max(5, Math.min(100, this.trust + dt * k)); }
  /** 付錢開工；回傳準備要花的天數，錢不夠回傳 -1 */
  /** want：玩家在發射台點的那一件，一定用它 */
  pay(d: Design, want?: number) { const c = this.bill(d, want); if (c > this.funds) return -1; const n = this.prep(d, want); const aid=this.subsidy(d,want); if(aid){this.grant-=aid;this.funded.push(this.goal()!.id)} cash(this,'發射與整備',-c); this.launches++; const U = match(d, this.depot, want), own = U.reduce((a, u) => a + u.value * u.share, 0), fresh = costOf(d) - U.reduce((a, u) => a + u.value, 0); this.share = Math.min(1, (own + Math.max(0,Math.round(fresh * (this.again(d) ? .6 : 1))-aid)) / Math.max(1, costOf(d))); const rec = this.lau[this.launches] = { share: this.share, flew: {} as Record<string, number>, called: {} as Record<string, string>, k: sameAs(d) }; for (const u of U) { rec.flew[KEY(u.count)] = u.uses; if (u.named) rec.called[KEY(u.count)] = u.name; } for (const n of Object.keys(this.lau)) if (+n < this.launches - 300) delete this.lau[n]; this.depot = this.depot.filter(u => !U.includes(u)); this.redo = ''; return n; }
  /** 時間走到 t：發薪水、對手前進、開聽證會 */
  tick(t: number) { let n = 0; while (this.month < Math.floor(t / MONTH) && n++ < 600) { this.month++; const at = this.month * MONTH; this.grant += this.support(); deliver(this,at); maintain(this,at); for (const r of RIVALS) this.rival(r, at); if (this.month % 3 === 0) this.deal(); if (this.month % 12 === 0) this.hearing(at); } deliver(this,t); return n; }
  private rival(r: Rival, t: number) {
    const S = this.rivals[r.id]; while (MILES[S.i] && (!MILES[S.i].mon)) S.i++; const m = MILES[S.i]; if (!m) return; const lead = Object.keys(this.first).length - S.i; S.p += r.skill * (.7 + this.rnd() * .6) * (1 + Math.max(0, Math.min(4, lead)) * .08); if (S.p < m.mon) return;
    if (this.rnd() > r.nerve + .12) { S.p = m.mon * .62; if (this.rnd() < .7) this.say(t, r.name, `試圖${verb(m)}，火箭${['在發射台上爆炸', '升空 40 秒後失聯', '第二節沒有點火', '偏離航道，被迫引爆'][Math.floor(this.rnd() * 4)]}。`); return; }
    S.p = 0; S.i++; this.deeds.push({ n: r.id, m: m.id, t }); if (!this.first[m.id]) { this.first[m.id] = { who: r.id, t }; this.adj(-4); this.say(t, r.name, `搶先${verb(m)}！議會希望我們完成自己的任務。`); } else this.say(t, r.name, `也${verb(m)}了。`);
  }
  private hearing(t: number) { if (this.trust >= 66 && [...Object.values(this.mine),this.lastCompleted??-Infinity].some(at=>at>t-YEAR&&at<=t)) { this.commit = Math.round(this.commit * 1.12); this.say(t, '年度預算', '民眾支持度很高，議會鼓掌通過加碼。', true); } else if (this.trust < 30) { this.commit = Math.max(150, Math.round(this.commit * .88)); this.say(t, '年度預算', '有議員問：「把錢燒在天上，值得嗎？」預算被砍了一些。'); } else this.say(t, '年度預算', '議會照舊通過預算。', true); }
  /** 任務板：入門任務排在前面，自由委託補到六張。已經接下的不會被換掉 */
  deal() {
    const did = (k: string) => (this.best['job:' + k] ?? 0) > 0, has = (k: string) => this.jobs.some(x => x.k === k), put = (j: Spec, again = 1) => this.jobs.push({ id: 'j' + this.jobN++, k: j.k, name: j.name, text: j.text, rp: Math.round(j.rp * again), fund: j.fund, trust: j.trust });
    this.jobs = this.jobs.filter(j => !j.done && JOB[j.k]); for (const j of [...FIRST, ...AUTOS]) if (!did(j.k) && !has(j.k) && j.need.every(n => this.tech.has(n)) && (!j.after || did(j.after))) put(j);
    const paid = () => this.jobs.filter(x => !isAuto(x.k)).length, pool = JOBS.filter(j => !isAuto(j.k) && j.need.every(n => this.tech.has(n)) && !has(j.k) && !(this.best['job:' + j.k] >= (j.once ? 1 : 2)) && (!j.after || did(j.after))); while (paid() < 6 && pool.length) { const j = pool.splice(Math.floor(this.rnd() * pool.length), 1)[0]; put(j, did(j.k) ? .5 : 1); }
    this.jobs.sort((a, b) => (JOB[a.k].lv ?? 3) - (JOB[b.k].lv ?? 3));
  }
  /** 上次換委託是哪個月 */ swapped = -1;
  /** 把一張不想接的委託換掉。一個月一次；入門任務不能換 */
  swap(id: string) {
    const j = this.jobs.find(x => x.id === id); if (!j || j.on || isAuto(j.k) || JOB[j.k].once || this.swapped === this.month) return false; const did = (k: string) => (this.best['job:' + k] ?? 0) > 0;
    const pool = JOBS.filter(q => !isAuto(q.k) && q.need.every(n => this.tech.has(n)) && !this.jobs.some(x => x.k === q.k) && !(this.best['job:' + q.k] >= (q.once ? 1 : 2)) && (!q.after || did(q.after))); if (!pool.length) return false;
    const q = pool[Math.floor(this.rnd() * pool.length)]; this.jobs[this.jobs.indexOf(j)] = { id: 'j' + this.jobN++, k: q.k, name: q.name, text: q.text, rp: Math.round(q.rp * (did(q.k) ? .5 : 1)), fund: q.fund, trust: q.trust }; this.swapped = this.month; return true;
  }
  get taken() { return this.jobs.filter(j => j.on && !j.done && !isAuto(j.k)); }
  /** 釘在飛行畫面上的自動目標 */ get pins() { return this.jobs.filter(j => j.on && !j.done && isAuto(j.k)); }
  /** 還沒做到的自動目標，簡單的在前 */ get aims() { return this.jobs.filter(j => !j.done && isAuto(j.k)); }
  /** 接下或放棄委託；自動目標則是釘選或取消。滿了回傳 false */
  take(id: string) { const j = this.jobs.find(x => x.id === id); if (!j || j.done) return false; if (!j.on && (isAuto(j.k) ? this.pins : this.taken).length >= HANDS) return false; j.on = !j.on; return true; }
  /** 做到一項里程碑 */
  mile(id: string, t: number): { m: Mile; first: boolean } | null {
    if (this.mine[id] !== undefined) return null; const m = MILE[id]; this.mine[id] = t; const f = !this.first[id]; if (f) this.first[id] = { who: 'me', t }; const k = f ? 1 : .45; this.rp += Math.round(m.rp * k); cash(this,'首次探索與工程里程碑',Math.round(m.fund*k));this.lastCompleted=t; this.adj(m.trust * k, this.live ? 1.35 : 1); this.commit += Math.round((f ? .07 : .025) * m.fund + 5); this.streak++; this.say(t, NATION, f ? `全世界第一次！我們${verb(m)}了。` : `我們也${verb(m)}了。`, true); return { m, first: f };
  }
  /** 飛行中隨時檢查 */
  watch(f: Flight, t: number): { miles: { m: Mile; first: boolean }[]; jobs: Job[] } {
    const s = f.s, F = s.feats, safe = f.ended && s.body.home; this.log(s, safe && s.phase !== 'dead'); const S: Record<string, boolean> = {
      high: s.maxAlt > 10_000, space: s.maxAlt > 70_000, sat: s.orbited && s.body.home, crew: safe && s.crew > 0 && s.maxAlt > 70_000, crewOrbit: safe && s.crew > 0 && s.orbits >= .9, nearBy: F.has('at:near') || s.body.id === 'near', dock: F.has('dock'), nearLand: F.has('land:near'), nearWalk: safe && F.has('land:near') && F.has('flag:near') && F.has('sample:near') && s.samples.length > 0, rust: F.has('at:rust') || s.body.id === 'rust', rustLand: F.has('land:rust'), mist: F.has('land:mist'), station: s.joints.length >= 2 && s.crew >= 4 && s.phase === 'fly', ring: F.has('at:ring') || s.body.id === 'ring', deep: F.has('at:deep') || s.body.id === 'deep', lamp: F.has('light:lamp'), beyond: F.has('edge'),
    };
    const miles = Object.keys(S).filter(k => S[k]).map(k => this.mile(k, t)).filter(x => !!x), jobs: Job[] = []; const auto = AUTOS.filter(q => !(this.best['job:' + q.k] > 0) && q.ok(f)).map(q => this.jobs.find(j => j.k === q.k && !j.done) ?? { id: 'j' + this.jobN++, k: q.k, name: q.name, text: q.text, rp: q.rp, fund: q.fund, trust: q.trust } as Job); for (const j of [...auto, ...this.taken.filter(q => !f.stale?.includes(q.id) && JOB[q.k].ok(f))]) { j.done = true; this.best['job:' + j.k] = (this.best['job:' + j.k] ?? 0) + 1; j.rp = this.more(j.rp); this.rp += j.rp; cash(this,'完成工程委託',j.fund);this.lastCompleted=t; this.adj(j.trust); this.say(t, isAuto(j.k) ? '紀錄' : '委託', `完成「${j.name}」。`, true); jobs.push(j); } if (jobs.length) this.deal(); return { miles, jobs };
  }
  /** 太空站寄回來的信 */
  mail(name: string, m: { rp: number; fund: number; low: boolean; dry: boolean }, left: number, t: number) { if (m.rp||m.fund) { this.best.mail = 1; this.rp += m.rp; cash(this,'研究成果驗收',m.fund);this.lastCompleted=t; this.adj(.6); this.say(t, name, `寄回本區研究成果：知識 +${m.rp}、經費 +${m.fund} 萬銖。`, true); } if (m.low) this.say(t, name, `補給只夠再吃 ${leftSay(left)}，該派補給船了。`); if (m.dry) { this.adj(-4); this.say(t, name, '補給吃完了，實驗停擺，組員靠備用口糧撐著，等下一艘船。'); } }
  /** 觀測研究棟：知識多一成，零頭累積起來，不會被四捨五入吃掉 */ labF = 0; more(n: number) { if (!('lab' in this.perk)) return n; this.labF += n * .1; const x = Math.floor(this.labF + 1e-9); this.labF -= x; return n + x; }
  /** 實驗第一次做才有知識；越遠越值錢 */
  science(key: string) { const b = key.split(':')[1], far = b === 'home' || b === undefined ? 1 : b === 'near' ? 2 : BODY[b]?.parent === BODY.home ? 2.4 : b === 'rust' || b === 'mist' || b === 'ember' ? 3 : 4.5, n = this.more(Math.round(2.4 * far)); this.rp += n; return n; }
  /** 同一型推進節第幾次回家 */ backs: Record<string, number> = {};
  reuse(name: string) { return this.backs[name] = (this.backs[name] ?? 0) + 1; }
  /** 這條航線現在坐得滿幾成 */
  demand(a: string, b: string, t: number) { const r = this.routes[[a, b].sort().join('-')]; return r ? Math.max(.4, 1 - .12 * Math.max(0, r.n - (t - r.t) / MONTH * 4)) : 1; }
  /** 航班落地結帳；回傳實收 */
  flown(L: Leg, stars: number, t: number) { const k = [L.from, L.to].sort().join('-'), q = this.demand(L.from, L.to, t), r = this.routes[k], pay = Math.round(income(L, stars) * q * ('view' in this.perk ? 1.1 : 1)); this.routes[k] = { n: (r ? Math.max(0, r.n - (t - r.t) / MONTH * 4) : 0) + 1, t }; cash(this,'旅客票款',pay); this.adj((stars - 3) * .35); this.best.pax = (this.best.pax ?? 0) + L.pax; return pay; }
  /** 一趟結束：失敗也一定學得到東西 */
  close(f: Flight, t: number, cause: string): Report {
    const s = f.s, T0 = this.trust, R: Report = { lines: [], rp: 0, fund: 0, trust: 0 }, d = this.best, up = (k: string, v: number) => { const o = d[k] ?? 0; if (v > o) d[k] = v; return v > o * 1.02 && o > 0; }, name = s.design.name;
    if (s.phase === 'dead') {
      this.failures++; this.streak = 0; const k = why(cause), n = this.lessons[k] = (this.lessons[k] ?? 0) + 1; R.rp = n === 1 ? 8 : n === 2 ? 5 : 2; R.lines.push(n === 1 ? `新的教訓：${LESSON[k]}` : `又一次：${LESSON[k]}`); const crew = s.crew, dt = crew ? -13 : n === 1 ? -1 : -3; if (crew) { this.lost += crew; this.say(t, NATION, `${name}失事，${crew} 位太空人沒有回來。全國的額燈暗了一夜。`); } else this.say(t, NATION, `${name}失敗。${this.live ? '全國都看到了，但也看到你們立刻回去重畫圖紙。' : '新聞只有一行字。'}`); if (f.leg) { this.adj(-8); this.say(t, NATION, `載客航班失事，${f.leg.pax} 位乘客沒有抵達。議會要求全面檢查。`); R.lines.push('乘客的家人在機場等了一整夜。先不載客，多練幾次降落吧。'); } this.adj(Math.round(dt * (this.live ? 1.3 : .7))); if(!s.feats.has('loan'))this.redo = this.lau[lauOf(s) ?? this.launches]?.k || sameAs(s.design); if(s.feats.has('loan'))R.lines.push('回管制中心可再借晨霧，升到 10 公里後放掉氣球，讓降落傘帶儀器回家。');else R.lines.push('備料都還在：照同一張圖重造，費用六折，只要 6 天。');
    } else if (s.body.home && (s.phase === 'landed' || s.phase === 'splashed') && (s.maxAlt > SITE.ground + 60 || f.legs?.length || s.plane && parkedAt(s)) && !s.feats.has('closed')) { s.feats.add('closed'); const flew = s.maxAlt > 1000 || !!f.legs?.length, hangar = s.plane && s.phase === 'landed' && !!parkedAt(s), oil = Math.ceil(s.cap.reduce((a, c, g) => a + (s.attached[g] ? Math.max(0, c - s.fuel[g]) : 0), 0) / 250); if(s.feats.has('loan')&&s.maxAlt>=10000){
        const grant=Math.max(0,110-this.funds)
        cash(this,'氣象站救濟（非營運利潤）',grant);R.fund+=grant;
        if(!this.best['weather:first-data']&&!this.best['earnedResearch']&&!this.rp&&this.tech.size<=1&&s.reads.some(q=>q.h>=10000&&(q.t!==null||q.p!==null))&&s.aero.insts.some(i=>i.def.id==='temp'||i.def.id==='baro')){this.best['weather:first-data']=1;s.feats.add('loanFirstData');R.lines.push('已回收首筆高空實測資料，知識 +6；以後借飛不再發知識。');}
        R.lines.push('氣象站已收回借用載具。試飛經費補足 '+grant+' 萬銖。')
      }
      const unit = this.stock(s, name); R.stock = (unit?.value ?? 0) + (f.rec ?? 0); if (unit && s.plane) { unit.plane = true; if (hangar) unit.oil = oil; } if (unit) R.lines.push(hangar ? `「${name}」開回機庫，收進倉庫了，值 ${unit.value} 萬銖。下次再飛，加滿油只要 ${refit(unit)} 萬銖。` : `「${name}」收進火箭倉庫，值 ${unit.value} 萬銖。下次用到同樣的部分，只付整備費 ${refit(unit)} 萬銖。`); if (f.legs?.length) R.lines.push(`載客 ${f.legs.length} 班、${f.legs.reduce((a, l) => a + l.pax, 0)} 位，票價已經入帳。`); if (f.rec) R.lines.push(`另外回收的部分也收進倉庫了，值 ${f.rec} 萬銖。`); if (s.crew && flew) this.adj(2); const tr = flew ? tour(s) : 0; if (tr) { this.funds += tr; R.fund += tr; this.best.tour = (this.best.tour ?? 0) + seats(s); R.lines.push(`${seats(s)} 位太空旅客平安回家，船票收入 ${tr} 萬銖。`); } }
    if (up('alt', s.maxAlt)) R.lines.push('刷新了最高紀錄。'); if (up('speed', s.maxSpeed)) R.lines.push('刷新了最快紀錄。'); R.rp = s.feats.has("loan")?s.feats.delete("loanFirstData")?6:0:this.more(R.rp); this.rp += R.rp;if(R.rp>0)this.best.earnedResearch=1; const near = this.almost(s); if (near && s.phase === 'dead') R.lines.push(near); R.trust = Math.round((this.trust - T0) * 10) / 10; /* 結算前後的實際差距：載客的扣分、上下限都算在內 */ return R;
  }
  /** 差一點就成功：讓人想馬上再試一次 */
  almost(s: Vessel) {
    const h = s.maxAlt; if (this.mine.high === undefined && h > 3000) return `離 10 公里只差 ${(10 - h / 1000).toFixed(1)} 公里。`; if (this.mine.space === undefined && h > 20_000) return `離太空只差 ${(70 - h / 1000).toFixed(1)} 公里。`;
    if (this.mine.sat === undefined && h > 60_000 && s.maxSpeed > 900) return `最快 ${s.maxSpeed.toFixed(0)} m/s，再快 ${Math.max(20, 2280 - s.maxSpeed).toFixed(0)} m/s 就入軌了。`; if (this.mine.nearLand === undefined && s.body.id === 'near') return `已經到近月表面了，落地速度 ${s.touchSpeed.toFixed(0)} m/s，再慢一點就站住了。`; return '';
  }
  /** 現在最該追的目標 */
  goal(): Mile | null { return MILES.find(m => this.mine[m.id] === undefined) ?? null; }
  /** 某項里程碑上，跑最前面的對手還要多久（月） */
  threat(m: Mile): { r: Rival; mon: number } | null { let b: { r: Rival; mon: number } | null = null; if (!m.mon || this.first[m.id]) return null; for (const r of RIVALS) { const S = this.rivals[r.id]; let mon = -S.p; for (let i = S.i; i < MILES.length; i++) { mon += MILES[i].mon; if (MILES[i] === m) { const q = Math.max(1, Math.round(mon / r.skill)); if (!b || q < b.mon) b = { r, mon: q }; break; } } } return b; }
  /** 親手做到過的事（orbit:near 這種寫法），電腦代飛只開放這些 */ runs: Record<string, number> = {};
  /** 記下做到了什麼；第一次才回傳 true */ ran(k: string) { if (this.runs[k]) return false; this.runs[k] = 1; return true; }
  /** 這件事能不能交給電腦；空字串就是可以 */
  may(o: Order): string {
    const R = this.runs; if (o.k === 'away') return R.away ? '' : '先親手飛出去一次'; if (o.k === 'back') return Object.keys(R).some(k => k.startsWith('back:')) ? '' : '先親手回家一次'; const k = o.k === 'round' ? o.b === 'home' ? 'orbit' : 'land' : o.k;
    if (!R[`${k}:${o.b}`]) return { orbit: '先親手進入這裡的軌道一次', drop: '先親手在這裡投放一次', land: '先親手在這裡降落一次', rover: '先親手在這裡放下車子一次' }[k as 'orbit'] ?? '先親手做到一次'; return (o.ret || o.k === 'round') && !R['back:' + o.b] ? '先親手從這裡回家一次' : '';
  }
  /** 從這趟飛行看出做到了哪些 */
  private log(s: Vessel, safe: boolean) {
    const b = s.body.id, o = s.orbit, F = s.feats; if (s.phase === 'fly' && b !== 'sun' && s.orbited && o.e < 1 && o.pe - s.body.radius > Math.max(s.body.atm?.top ?? 0, 5000) && o.ap < s.body.soi) { F.add('orb:' + b); this.ran('orbit:' + b); }
    if (s.phase === 'fly' && b === 'sun' && o.e < 1) { F.add('orb:sun'); this.ran('orbit:sun'); } if (s.phase === 'landed' && b !== 'home' && s.wheels > 1) this.ran('rover:' + b);   // 整台開著輪子降落，也算把車放到地面
    if (s.phase === 'splashed' && b !== 'home') F.add('land:' + b); if ((s.phase === 'landed' || s.phase === 'splashed') && b !== 'home' && F.has('land:' + b)) this.ran('land:' + b); if (F.has('escape')) this.ran('away'); if (safe) for (const f of F) { const [k, x] = f.split(':'); if (k === 'orb' || k === 'land' && x && x !== 'home') this.ran('back:' + x); }
  }
  /** 舊存檔沒有這份紀錄：從里程碑補回來 */
  private recall() { const M = this.mine, r = (...k: string[]) => k.forEach(x => this.ran(x)); if (M.sat !== undefined || M.crewOrbit !== undefined) r('orbit:home'); if (M.crewOrbit !== undefined) r('back:home'); if (M.nearLand !== undefined) r('orbit:near', 'land:near'); if (M.nearWalk !== undefined) r('back:near'); if (M.rustLand !== undefined) r('orbit:rust', 'land:rust'); if (M.mist !== undefined) r('orbit:mist', 'land:mist'); if (M.beyond !== undefined) r('away'); if (['rust', 'mist', 'ring', 'deep', 'lamp', 'beyond'].some(k => M[k] !== undefined)) r('orbit:sun'); if (this.best['job:three']) r('drop:home'); }
  save() { reconcile(this);return JSON.stringify({ ...this, tech: [...this.tech] }); }
  static load(j: string) { const c = new Career(), o = JSON.parse(j), old: string[] = o.tech ?? [], T = new Set<string>(['start', ...old.filter(t => TECH[t])]); /* 飛機改到中期才開放：還沒入軌就學過的，把知識退回去 */ if (T.has('plane') && !T.has('orbit1')) for (const [t, n] of [['plane', 12], ['plane2', 14], ['plane3', 14], ['aero2', 30], ['aero3', 34], ['pax1', TECH.pax1.rp], ['pax2', TECH.pax2.rp], ['jetT', TECH.jetT.rp]] as const) if (T.delete(t)) o.rp = (o.rp ?? 0) + n; /* 舊存檔：已掌握的科技，把新樹上的前置一起補上 */ const up = (id: string) => { for (const n of TECH[id].need) if (!T.has(n)) { T.add(n); up(n); } }; for (const t of [...T]) up(t); Object.assign(c, o, { tech: T, jobs: (o.jobs ?? []).filter((x: Job) => JOB[x.k]) }); c.books??=newBooks(c.funds);c.journal={...journal(),...c.journal}; if (!o.runs) c.recall();
    c.works={...newWorks(),...c.works};
    if(o.works&&!Array.isArray(o.works.credit)&&Array.isArray(o.works.bins)&&o.works.bins.length===3&&o.works.bins.every((n:unknown)=>typeof n==='number'&&Number.isFinite(n)&&n>=0)){c.works.credit=[...c.works.bins];c.works.bins=[0,0,0];}
    migrateOrders(c);
    if(!c.works.plan?.purchase)delete c.works.plan;
    c.deal(); return c; }
}
/** 科技樹上有自己位置的零件，不能靠「同系列」順便解鎖 */
const OWNED = new Set(Object.values(TECH).flatMap(t => t.parts));
const verb = (m: Mile) => ({ high: '把火箭送上 10 公里', space: '碰到太空', sat: '放上人造衛星', crew: '把太空人送上太空', crewOrbit: '載人繞行暖汐', nearBy: '飛越近月', dock: '完成太空對接', nearLand: '登上近月', nearWalk: '在近月留下腳印', rust: '抵達赭原', rustLand: '降落赭原', mist: '看見霧海的地面', station: '建成太空站', ring: '抵達環冠', deep: '抵達靛淵', lamp: '找到訊號的來源', beyond: '讓探測器飛出太陽系' } as Record<string, string>)[m.id] ?? `完成「${m.name}」`;
export const LESSON: Record<string, string> = { heat: '低空別飛太快；重返時讓隔熱盾朝前。', air: '橫著飛會被氣流折斷，尾翼和重心很重要。', chute: '傘要開得夠早、夠多。', brake: '沒有空氣的地方，要早一點點火減速。', tip: '落地前先站直，腳架要夠寬。', ram: '靠近別的船，先把相對速度降下來。', lava: '紅色發光的地方不能降落。', gas: '有些星球沒有地面。', hit: '撞地前要先分離或減速。' };
const why = (c: string) => /岩漿/.test(c) ? 'lava' : /另一艘船/.test(c) ? 'ram' : /沒有地面|熔化/.test(c) ? 'gas' : /過熱|燒/.test(c) ? 'heat' : /折斷|解體/.test(c) ? 'air' : /翻倒/.test(c) ? 'tip' : /沒有空氣/.test(c) ? 'brake' : /傘/.test(c) ? 'chute' : 'hit';
/** 每個零件屬於哪項科技 */
export const techOf = (id: string): Tech | undefined => TECHS.find(t => t.parts.includes(id)) ?? (PART[id]?.need ? TECH[PART[id].need!] : PART[id]?.like ? techOf(PART[id].like!) : undefined);
void PART; void PARTS;
