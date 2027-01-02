// 零件目錄。尺寸單位公尺、質量公斤；h 是高度，r0/r1 是底／頂半徑。
// 比例參考坎巴拉：油箱滿重是空重的 9 倍、單個油箱不大，要遠就多疊幾節；名稱與外觀是自己的設計。
import { addSizes } from './sizes.ts'; import { addFuture } from './future.ts';
export type Sci = 'temp' | 'baro' | 'grav' | 'quake' | 'goo' | 'spec' | 'mag' | 'dust' | 'ice' | 'mic' | 'uv';
export type Cat = 'command' | 'tank' | 'engine' | 'link' | 'aero' | 'land' | 'util';
export const CAT_NAME: Record<Cat, string> = { command: '指揮', tank: '燃料', engine: '引擎', link: '連接與結構', aero: '氣動', land: '著陸與輪子', util: '電力與科學' };
export interface PartDef {
  id: string; name: string; cat: Cat; desc: string; h: number; r0: number; r1: number; mass: number;
  fuel?: number; solid?: boolean; engine?: { thrust: number; ispSl: number; ispVac: number; gimbal: number; /** 噴射：要空氣與這麼多進氣面積；離子：每秒耗電 */ jet?: number; ec?: number; /** 電動旋翼，靠空氣，不燒燃料 */ rotor?: boolean; /** 螺旋槳：燒油轉槳，低空有力，飛快就推不動 */ prop?: boolean; /** 靠陽光加熱推進劑 */ helio?: boolean };
  /** 進氣面積、單推進劑容量、姿態噴嘴推力、燃料電池、減速傘、減速板、天線距離、儀器 */
  intake?: number; mono?: number; rcs?: number; cell?: number; drogue?: number; brake?: number; ant?: number; sci?: Sci;
  torque?: number; chute?: number; shield?: boolean; command?: boolean; crew?: number; dec?: 'stack' | 'radial'; /** 兩面都鬆開，環自己飄走 */ both?: boolean;
  /** 側向升力面積與可動控制面 */
  fin?: number; ctrl?: boolean; /** 著陸腳架，數字是大小倍率 */ leg?: number;
  /** 輪子：半徑、最高速度、每輪馬達推力、輪子中心離安裝面多遠 */
  roll?: { r: number; v: number; f: number; off: number; /** 飛機起落架：輪軸橫著，可以收起 */ air?: boolean };
  /** 對接口：兩面都能接，數字是口徑（同口徑才能接） */ dock?: number;
  /** 電力：容量、耗電／秒、固定發電／秒、太陽能／秒、要展開才能追日 */
  bat?: number; drain?: number; gen?: number; sun?: number; track?: boolean;
  /** 測繪相機的視野倍率、取樣臂、探照燈、整流罩 */
  cam?: number; arm?: boolean; lamp?: boolean; fair?: boolean;
  /** 方形底盤的半寬與半長 */
  box?: [number, number];
  /** 供油給上一級的分離器、可開關的貨艙、採冰煉油（每秒公斤） */ feed?: boolean; bay?: boolean; mine?: number;
  /** 廠牌（makers.ts） */ maker?: string; /** 結構件的側向升力與跑道輪等用途見 fin／roll */
  /** 彈射速度、吊索長度、光帆面積、逃生塔、通用抓接、魚叉錨、氣囊能承受的速度、氣球體積、散熱能力、扎地探針 */ push?: number; rope?: number; sail?: number; esc?: boolean; uni?: boolean; anchor?: boolean; bag?: number; lift?: number; cool?: number; pen?: boolean;
  /** 導電纜：切過磁力線會發電，也會拖慢軌道 */ tether?: number;
  /** 爬梯 */ ladder?: boolean; /** 彈跳腿的衝量（牛頓秒） */ hop?: number; /** 信標：亮著時每 11 秒閃一次 */ beat?: boolean; /** 救援吊艙的空位 */ save?: number; /** 地下回音儀 */ seek?: boolean; /** 彩煙、煙火支數、霧號 */ smoke?: boolean; fire?: number; toot?: boolean;
  /** 沒有實體外殼，不算碰撞 */ solidless?: boolean;
  /** 乘客座位、補給容量（每人每天一份）、實驗艙、溫室 */ pax?: number; supply?: number; lab?: number; green?: number;
  /** 由哪個零件改尺寸而來、放大幾倍（沒有就是同模型換直徑）、還要哪項科技 */ from?: string; like?: string; k?: number; need?: string; /** 技術世代：2 先進、3 尖端、4 未來 */ tech?: number;
  top?: boolean; bottom?: boolean; side?: boolean; hold?: boolean;   // 頂／底可對接、可側掛在別人身上、側面可掛東西
  cdTop?: number; tol?: number; comY?: number; depth?: number;
}
const TB = { top: true, bottom: true }, TBH = { ...TB, hold: true }, ALL = { ...TBH, side: true };
/** 油箱：空重是燃料的八分之一 */
const tank = (id: string, name: string, h: number, r0: number, r1: number, fuel: number, desc: string, x: Partial<PartDef> = {}): PartDef => ({ id, name, cat: 'tank', desc, h, r0, r1, mass: Math.round(fuel / 8), fuel, ...ALL, ...x });
const eng = (id: string, name: string, h: number, r0: number, r1: number, mass: number, kN: number, ispSl: number, ispVac: number, gimbal: number, desc: string, x: Partial<PartDef> = {}): PartDef => ({ id, name, cat: 'engine', desc, h, r0, r1, mass, engine: { thrust: kN * 1000, ispSl, ispVac, gimbal }, ...TB, tol: 7, ...x });
const srb = (id: string, name: string, h: number, r: number, mass: number, fuel: number, kN: number, ispSl: number, ispVac: number, desc: string, x: Partial<PartDef> = {}): PartDef => eng(id, name, h, r, r, mass, kN, ispSl, ispVac, 0, desc, { fuel, solid: true, ...ALL, tol: 6, ...x });
const L: PartDef[] = [
  // ——— 指揮 ———
  { id: 'pod', name: '遠行返回艙', cat: 'command', desc: '載人艙，底部自帶隔熱盾，內建小型姿態控制。', h: 2.15, r0: 1.15, r1: .42, mass: 1300, torque: 9000, shield: true, command: true, crew: 1, bat: 200, ...TBH, cdTop: .3, tol: 11, comY: .66 },
  { id: 'cabin', name: '登月艙', cat: 'command', desc: '大窗戶的載人艙，適合著陸器和載人車。沒有隔熱盾，不能直接重返大氣。', h: 1.7, r0: .95, r1: .95, mass: 700, torque: 5000, command: true, crew: 1, bat: 200, ...TBH, cdTop: .8, tol: 9 },
  { id: 'probe', name: '探測核心', cat: 'command', desc: '無人電腦，很輕。要用電，沒電就不能操控。', h: .5, r0: .5, r1: .5, mass: 120, torque: 900, command: true, bat: 300, drain: .04, ...TBH, cdTop: .8, tol: 9 },
  { id: 'cube', name: '方塊核心', cat: 'command', desc: '最小的無人電腦，拼小衛星用，也能掛在別的船側面一起帶上去。', h: .45, r0: .3, r1: .3, mass: 60, torque: 300, command: true, bat: 200, drain: .03, box: [.24, .24], ...ALL, cdTop: .8, tol: 9 },
  { id: 'rover', name: '探測車底盤', cat: 'command', desc: '扁平的方形底盤，內建電腦和電池。側面裝四個輪子就能開。', h: .4, r0: .66, r1: .66, mass: 180, torque: 1400, command: true, bat: 400, drain: .04, box: [.55, 1], ...TBH, cdTop: .9, tol: 10 },
  { id: 'pod3', name: '長征返回艙', cat: 'command', desc: '直徑 3 m 的三人艙，很重，但轉向有力、帶隔熱盾。', h: 2.6, r0: 1.5, r1: .95, mass: 2600, torque: 18_000, shield: true, command: true, crew: 3, bat: 450, ...TBH, cdTop: .4, tol: 14, comY: .9 },
  { id: 'dome', name: '觀景艙', cat: 'command', desc: '一圈大窗戶的單人艙，風景最好，但不耐撞。', h: 1.3, r0: .95, r1: .5, mass: 900, torque: 9000, command: true, crew: 1, bat: 300, ...TBH, cdTop: .5, tol: 7 },
  { id: 'seat', name: '車用座椅', cat: 'command', desc: '露天座椅，讓太空人親自開車。', h: .7, r0: .3, r1: .3, mass: 80, command: true, crew: 1, bat: 20, bottom: true, side: true, tol: 7, cdTop: .9 },
  { id: 'core', name: '推進節電腦', cat: 'command', desc: '裝在第一節裡，分離後就能自己飛回來降落。自動配合直徑。', h: .3, r0: .95, r1: .95, mass: 90, torque: 9000, command: true, bat: 600, drain: .04, ...TBH, tol: 9 },
  { id: 'podL', name: '雙人著陸艙', cat: 'command', desc: '直徑 3 m 的寬敞著陸艙，兩人座。沒有隔熱盾。', h: 2, r0: 1.5, r1: 1.4, mass: 1500, torque: 13_000, command: true, crew: 2, bat: 300, ...TBH, cdTop: .8, tol: 10 },
  { id: 'cock', name: '尖頭駕駛艙', cat: 'command', desc: '飛機的機頭，流線、耐熱，前面不能再接東西。', h: 2.6, r0: .95, r1: .12, mass: 1150, torque: 9000, command: true, crew: 1, bat: 200, bottom: true, hold: true, cdTop: .12, tol: 12, comY: .95 },
  { id: 'cockI', name: '直列駕駛艙', cat: 'command', desc: '前後都能接東西的駕駛艙，適合機頭要裝進氣口的飛機。', h: 1.9, r0: .95, r1: .95, mass: 1050, torque: 9000, command: true, crew: 1, bat: 200, ...TBH, cdTop: .6, tol: 12 },
  { id: 'crew', name: '客艙', cat: 'command', desc: '載兩位乘客，不能操控。', h: 2, r0: .95, r1: .95, mass: 900, crew: 2, ...TBH, tol: 10 },
  { id: 'crewL', name: '生活艙', cat: 'command', desc: '直徑 3 m，四人住得下，太空站和長途旅行用。', h: 2.2, r0: 1.5, r1: 1.5, mass: 2400, crew: 4, ...TBH, tol: 9 },
  { id: 'hex', name: '六角核心', cat: 'command', desc: '比探測核心更小更輕，直徑 1 m 以下的衛星用。', h: .4, r0: .32, r1: .32, mass: 80, torque: 500, command: true, bat: 150, drain: .03, ...TBH, cdTop: .8, tol: 9 },
  { id: 'orb', name: '球形核心', cat: 'command', desc: '圓滾滾的簡單電腦，沒有姿態飛輪，要靠噴嘴轉向。', h: .6, r0: .28, r1: .28, mass: 50, command: true, bat: 100, drain: .02, ...TBH, cdTop: .4, tol: 11 },
  { id: 'coreL', name: '大型導引環', cat: 'command', desc: '直徑 3 m 的無人電腦，姿態控制有力。', h: .4, r0: 1.5, r1: 1.5, mass: 400, torque: 15_000, command: true, bat: 900, drain: .06, ...TBH, tol: 9 },
  { id: 'busS', name: '小型衛星平台', cat: 'command', desc: '方正的小衛星，電腦、電池、姿態飛輪都裝好了，加上太陽能板就能用。', h: .6, r0: .4, r1: .4, mass: 90, torque: 450, command: true, bat: 350, drain: .03, box: [.32, .32], ...ALL, cdTop: .8, tol: 9 },
  { id: 'busL', name: '大型衛星平台', cat: 'command', desc: '給中繼站和大望遠鏡用，內建單推進劑。', h: 1.5, r0: .7, r1: .7, mass: 320, torque: 2600, command: true, bat: 1200, drain: .05, mono: 80, box: [.55, .55], ...ALL, cdTop: .8, tol: 9 },
  { id: 'busN', name: '掌上衛星', cat: 'command', desc: '便當盒大小的衛星，一次可以帶很多顆。', h: .34, r0: .16, r1: .16, mass: 14, torque: 60, command: true, bat: 80, drain: .01, sun: .08, box: [.12, .12], ...ALL, cdTop: .8, tol: 10 },
  { id: 'chasS', name: '迷你車架', cat: 'command', desc: '一個人搬得動的小探索車，適合當副車。', h: .24, r0: .4, r1: .4, mass: 45, torque: 350, command: true, bat: 180, drain: .02, box: [.32, .5], ...ALL, cdTop: .9, tol: 11 },
  { id: 'chasL', name: '長程車架', cat: 'command', desc: '長車架，裝六個輪子最穩，上面空間很大。', h: .5, r0: .95, r1: .95, mass: 420, torque: 3200, command: true, bat: 1100, drain: .06, box: [.75, 1.6], ...ALL, cdTop: .9, tol: 11 },
  // ——— 燃料 ———
  tank('tank1', '燃料艙 1 m', 1, .95, .95, 400, '補一點 Δv 用。'),
  tank('tank2', '燃料艙 2 m', 2, .95, .95, 800, '上面級常用。想飛遠，就多疊幾節。'),
  tank('tank4', '燃料艙 4 m', 4, .95, .95, 1600, '第一節主力。船名會漆在上面。'),
  tank('tankS0', '小燃料艙 0.7 m', .7, .5, .5, 80, '直徑 1 m，給探測器和小衛星。'),
  tank('tankS', '小燃料艙 1.4 m', 1.4, .5, .5, 160, '直徑 1 m，給探測器用。'),
  tank('tankS2', '小燃料艙 2.8 m', 2.8, .5, .5, 320, '直徑 1 m 的長油箱，也能當側掛油箱。'),
  tank('ball', '球形燃料罐', .56, .28, .28, 60, '掛在側面，補一點點燃料。', { top: false, bottom: false, hold: false }),
  tank('donut', '環形燃料艙', .32, .95, .95, 130, '很扁，壓低著陸器的重心。', { side: false }),
  tank('tankL2', '大燃料艙 2.5 m', 2.5, 1.5, 1.5, 2500, '直徑 3 m。', { side: false }),
  tank('tankL', '大燃料艙 5 m', 5, 1.5, 1.5, 5000, '直徑 3 m，搭配潮湧引擎。', { side: false }),
  tank('tankA', '錐形燃料艙', 2, 1.5, .95, 1250, '大直徑接到中直徑，裡面也裝燃料。', { side: false, cdTop: .35 }),
  { id: 'mono', name: '單推進劑艙', cat: 'tank', desc: '姿態噴嘴（RCS）的燃料，自動配合直徑。', h: .4, r0: .95, r1: .95, mass: 40, mono: 240, ...TBH, tol: 8 },
  { id: 'monoS', name: '側掛單推進劑罐', cat: 'tank', desc: '小罐的姿態噴嘴燃料。', h: .7, r0: .16, r1: .16, mass: 12, mono: 60, side: true, tol: 8, depth: .34 },
  tank('tank05', '薄燃料艙 0.5 m', .5, .95, .95, 200, '微調燃料用。'),
  tank('tankL1', '大燃料艙 1.25 m', 1.25, 1.5, 1.5, 1250, '直徑 3 m 的矮油箱。', { side: false }),
  tank('tankH1', '巨型燃料艙 3 m', 3, 2.25, 2.25, 6500, '直徑 4.5 m，超重型火箭用。', { side: false }),
  tank('tankH', '巨型燃料艙 6 m', 6, 2.25, 2.25, 13_000, '直徑 4.5 m，超重型火箭的主體。', { side: false }),
  tank('tankHA', '巨型錐形燃料艙', 2.6, 2.25, 1.5, 4200, '4.5 m 接到 3 m，裡面也裝燃料。', { side: false, cdTop: .35 }),
  tank('fuse', '機身油箱', 3, .95, .95, 1000, '飛機的機身，蒙皮光滑。'),
  tank('pill', '側掛長油箱', 1.3, .3, .3, 130, '貼在側面的膠囊油箱。', { top: false, bottom: false, hold: false }),
  { id: 'monoL', name: '大單推進劑艙', cat: 'tank', desc: '直徑 3 m，太空站和大船的姿態噴嘴燃料。', h: .8, r0: 1.5, r1: 1.5, mass: 200, mono: 1500, ...TBH, tol: 8 },
  // ——— 引擎 ———
  eng('spike', '寬域引擎', 1.4, .6, .95, 600, 190, 290, 340, 0, '從海面到真空效率都好，適合一節入軌，但噴嘴不能擺動。'),
  eng('lance', '長槍引擎', 1.9, .55, .95, 2000, 900, 295, 315, .18, '推力極大、擺動也大，就是重。'),
  eng('atlas', '高原引擎', 2.2, 1.1, 1.5, 1900, 720, 280, 320, .035, '直徑 3 m，推力介於極光和巨象之間。'),
  eng('titan', '蒼穹引擎', 3, 1.4, 1.5, 4000, 2200, 205, 340, .07, '直徑 3 m 的巨型上面級引擎，高空才發揮得出來。'),
  eng('claw', '側掛爪引擎', .8, .2, .24, 60, 40, 275, 290, .14, '比側掛小引擎更有力，擺動角大。', { top: false, bottom: false, side: true }),
  eng('ion', '離子引擎', .4, .28, .5, 150, 4, 100, 4200, 0, '用電把燃料吹得飛快，幾乎不耗燃料，但推力很小。需要大太陽能板。', { engine: { thrust: 4000, ispSl: 100, ispVac: 4200, gimbal: 0, ec: 9 } }),
  eng('jet1', '小噴射引擎', 1.2, .3, .5, 200, 40, 6400, 6400, .05, '吸空氣的引擎，非常省油。大氣稀薄就熄火，需要進氣口。', { engine: { thrust: 40_000, ispSl: 6400, ispVac: 6400, gimbal: .05, jet: .1 } }),
  eng('jet2', '衝壓噴射引擎', 2.4, .6, .95, 1000, 240, 4000, 4000, .05, '越快越有力，能衝到 20 公里高。需要兩個進氣口。', { engine: { thrust: 240_000, ispSl: 4000, ispVac: 4000, gimbal: .05, jet: .4 } }),
  srb('srbS', '迷你固態助推器', 2.2, .3, 90, 350, 40, 185, 212, '直徑 0.6 m，小火箭的第一節。'),
  eng('dawn', '晨星引擎', 1.9, .62, .95, 800, 320, 250, 320, .09, '第一節用，噴嘴能擺動，好控制。'),
  eng('ember', '赤焰引擎', 1.8, .6, .95, 700, 360, 265, 310, 0, '比晨星更有力、更輕，但噴嘴不能擺動，要靠尾翼轉向。'),
  eng('night', '夜鶯引擎', 1, .52, .95, 280, 90, 85, 345, .07, '真空效率高，低空很弱，適合上面級和著陸器。'),
  eng('steady', '恆火核熱引擎', 3, .55, .95, 1800, 100, 185, 800, .03, '極省燃料，但很重、推力小。適合長途。'),
  eng('polar', '極光引擎', 1.8, 1.1, 1.5, 1100, 360, 90, 350, .07, '直徑 3 m 的真空引擎，給大型上面級。'),
  eng('mammoth', '潮湧引擎', 2.6, 1.2, 1.5, 2600, 1300, 285, 310, .08, '直徑 3 m 的重型引擎。'),
  eng('spark', '螢火引擎', .6, .28, .5, 70, 30, 265, 320, .07, '小型引擎，給探測器或輕型著陸器。'),
  eng('ant', '微光引擎', .3, .13, .28, 18, 4, 80, 315, 0, '最小的引擎，推小衛星剛剛好。'),
  eng('twin', '側掛小引擎', .7, .17, .22, 45, 26, 275, 290, .12, '裝在側面，燒所在艙段的燃料。著陸器底下就能空出來掛車子。', { top: false, bottom: false, side: true, tol: 7 }),
  eng('thud', '側掛大引擎', 1.5, .34, .42, 500, 190, 275, 305, .1, '裝在側面，替重火箭加推力。', { top: false, bottom: false, side: true, tol: 7 }),
  srb('srb', '固態助推器', 6.2, .55, 600, 3000, 300, 175, 210, '便宜有力，點著後不能調整也不能關。'),
  srb('srbM', '短固態助推器', 3.2, .55, 350, 1300, 240, 170, 195, '燒得很快，推一把用。'),
  srb('srbL', '重型固態助推器', 10.5, .75, 1700, 9000, 640, 195, 220, '給大火箭的助推器。'),
  srb('sep', '分離小火箭', .55, .1, 12, 14, 20, 118, 154, '很小的固態火箭，用來推開脫落的節，也能當緊急煞車。', { top: false, bottom: false, hold: false }),
  eng('quad', '四聯山嶽引擎', 3.4, 2.05, 2.25, 9000, 4000, 295, 315, .05, '直徑 4.5 m，四個噴嘴一起推。超重型第一節。'),
  eng('summit', '雲頂引擎', 3, 1.9, 2.25, 5200, 2600, 200, 345, .06, '直徑 4.5 m 的上面級引擎。'),
  eng('orbit', '軌道修正引擎', .7, .24, .32, 90, 12, 200, 310, .1, '裝在側面的小推力引擎，太空中微調軌道。', { top: false, bottom: false, side: true }),
  eng('jet0', '迷你噴射引擎', .8, .22, .32, 90, 20, 5200, 5200, .04, '小飛機或大氣探測器用。', { engine: { thrust: 20_000, ispSl: 5200, ispVac: 5200, gimbal: .04, jet: .06 } }),
  eng('jetL', '寬體渦扇引擎', 2.6, 1.3, 1.5, 3500, 300, 10_500, 10_500, 0, '直徑 3 m，非常省油，但飛不快也飛不高。', { engine: { thrust: 300_000, ispSl: 10_500, ispVac: 10_500, gimbal: 0, jet: .7 } }),
  srb('srbX', '巨型固態助推器', 14, 1.1, 4200, 24_000, 1700, 205, 235, '超重型火箭的助推器。'),
  eng('mote', '微塵噴嘴', .22, .07, .16, 6, 1.2, 140, 296, .05, '巴掌大的引擎，讓小衛星自己換軌道。'),
  eng('ionS', '小離子引擎', .25, .14, .3, 35, 1, 100, 3600, 0, '耗電少，適合小衛星慢慢加速。', { engine: { thrust: 1000, ispSl: 100, ispVac: 3600, gimbal: 0, ec: 2.4 } }),
  // ——— 連接與結構 ———
  { id: 'dec', name: '分離環', cat: 'link', desc: '自動配合直徑。啟動後，它以下的部分會脫離。下面如果有指揮核心，就成為能獨立操控的載具。', h: .3, r0: .95, r1: .95, mass: 50, dec: 'stack', ...TB },
  { id: 'rdec', name: '側掛分離器', cat: 'link', desc: '裝在側面，用來掛助推器，也能掛你自己拼的衛星或探測車。', h: 1, r0: .14, r1: .14, mass: 40, dec: 'radial', side: true, hold: true, depth: .28 },
  { id: 'rdecS', name: '小側掛分離器', cat: 'link', desc: '矮的側掛分離器，裝小衛星用。', h: .4, r0: .12, r1: .12, mass: 15, dec: 'radial', side: true, hold: true, depth: .28 },
  { id: 'rfeed', name: '輸油分離器', cat: 'link', desc: '掛在側面的油箱會先把油送給主體，燒完再丟，主體的油箱還是滿的。', h: 1, r0: .15, r1: .15, mass: 60, dec: 'radial', feed: true, side: true, hold: true, depth: .3 },
  { id: 'bay', name: '貨艙 3 m', cat: 'link', desc: '按 C 開關艙門。關著時，裡面的東西不受風也不受熱。', h: 3, r0: .95, r1: .95, mass: 250, bay: true, ...ALL, tol: 12 },
  { id: 'adpM', name: '轉接環 3→2 m', cat: 'link', desc: '大直徑接中直徑，不含燃料。', h: 1.3, r0: 1.5, r1: .95, mass: 120, ...TBH, cdTop: .35 },
  { id: 'adpS', name: '轉接環 2→1 m', cat: 'link', desc: '中直徑接小直徑，不含燃料。', h: .9, r0: .95, r1: .5, mass: 50, ...TBH, cdTop: .35 },
  { id: 'truss', name: '桁架 1 m', cat: 'link', desc: '輕巧的骨架，把東西架高或拉開距離。', h: 1, r0: .32, r1: .32, mass: 25, box: [.28, .28], ...ALL, tol: 12 },
  { id: 'trussL', name: '桁架 2.5 m', cat: 'link', desc: '長桁架，衛星的脊椎。', h: 2.5, r0: .32, r1: .32, mass: 60, box: [.28, .28], ...ALL, tol: 12 },
  { id: 'plate', name: '方形平台', cat: 'link', desc: '薄平台，四面都能裝東西。', h: .12, r0: .8, r1: .8, mass: 40, box: [.75, .75], ...ALL, tol: 12 },
  { id: 'wheel', name: '姿態飛輪', cat: 'link', desc: '不用燃料也能轉向，大船在太空中轉得更快。', h: .35, r0: .95, r1: .95, mass: 120, torque: 26_000, ...TB },
  { id: 'sepr', name: '雙向分離環', cat: 'link', desc: '啟動後上下兩面一起鬆開，環自己往旁邊飄走，不會卡在任何一節上。適合引擎對著引擎、或前後都要對接的船。', h: .3, r0: .95, r1: .95, mass: 60, dec: 'stack', both: true, push: 1.2, ...TB },
  { id: 'adpH', name: '轉接環 4.5→3 m', cat: 'link', desc: '超重型接大直徑，不含燃料。', h: 1.6, r0: 2.25, r1: 1.5, mass: 400, ...TBH, cdTop: .35 },
  { id: 'hub', name: '六向節點艙', cat: 'link', desc: '太空站的轉角，上下和四面都能接。', h: 2, r0: .95, r1: .95, mass: 900, box: [.95, .95], ...ALL, tol: 10 },
  { id: 'node', name: '小節點', cat: 'link', desc: '小小的方塊，四面都能裝東西。', h: .4, r0: .2, r1: .2, mass: 15, box: [.2, .2], ...ALL, tol: 14 },
  { id: 'beam', name: '工字梁 2 m', cat: 'link', desc: '細長的鋼梁。', h: 2, r0: .14, r1: .14, mass: 40, box: [.12, .12], ...ALL, tol: 16 },
  { id: 'beamL', name: '工字梁 5 m', cat: 'link', desc: '長鋼梁，搭大型結構用。', h: 5, r0: .14, r1: .14, mass: 95, box: [.12, .12], ...ALL, tol: 16 },
  { id: 'plateL', name: '大型平台', cat: 'link', desc: '3 m 見方的平台，基地和車子的底板。', h: .14, r0: 1.6, r1: 1.6, mass: 150, box: [1.5, 1.5], ...ALL, tol: 14 },
  { id: 'pylon', name: '翼下掛架', cat: 'link', desc: '把引擎或油箱掛離機翼的硬點。', h: .9, r0: .12, r1: .12, mass: 30, side: true, hold: true, tol: 14, depth: .34 },
  { id: 'tube', name: '空心機身', cat: 'link', desc: '輕巧的空殼，拉長機身用。', h: 2, r0: .95, r1: .95, mass: 100, ...ALL, tol: 14 },
  // ——— 氣動 ———
  { id: 'nose', name: '整流錐', cat: 'aero', desc: '自動配合直徑，大幅減少正面阻力。', h: 1.3, r0: .95, r1: .08, mass: 35, bottom: true, cdTop: .1 },
  { id: 'fair', name: '整流罩', cat: 'aero', desc: '把它上面的衛星或探測車整個包起來，擋風又擋熱。飛出大氣後在分節裡拋開。', h: .35, r0: .95, r1: .95, mass: 160, fair: true, ...TB, cdTop: .5 },
  { id: 'fin', name: '固定尾翼', cat: 'aero', desc: '裝在火箭底部，讓氣動中心往後，飛得穩。', h: 1.7, r0: .04, r1: .04, mass: 40, fin: 4.2, side: true, tol: 9, depth: 1.35 },
  { id: 'finL', name: '大型尾翼', cat: 'aero', desc: '給直徑 3 m 的大火箭。', h: 2.8, r0: .05, r1: .05, mass: 120, fin: 10, side: true, tol: 9, depth: 2.2 },
  { id: 'wing', name: '三角翼', cat: 'aero', desc: '大面積機翼，提供升力。', h: 3, r0: .05, r1: .05, mass: 150, fin: 14, side: true, tol: 10, depth: 2.6 },
  { id: 'elevon', name: '控制翼', cat: 'aero', desc: '整片都會轉動的翼面，大氣中轉向很有力。', h: .9, r0: .04, r1: .04, mass: 60, fin: 4, ctrl: true, side: true, tol: 9, depth: 1.5 },
  { id: 'grid', name: '柵格翼', cat: 'aero', desc: '裝在第一節頂部，回收時讓它尾部朝下穩穩落下。', h: .9, r0: .06, r1: .06, mass: 45, fin: 3, ctrl: true, brake: .5, side: true, tol: 9, depth: .95 },
  { id: 'abrake', name: '減速板', cat: 'aero', desc: '按 B 張開，用空氣阻力煞車。', h: .8, r0: .08, r1: .08, mass: 40, brake: 2.2, side: true, tol: 9, depth: .14 },
  { id: 'inlet', name: '側掛進氣口', cat: 'aero', desc: '噴射引擎需要的空氣從這裡進來。', h: .9, r0: .2, r1: .2, mass: 20, intake: .2, side: true, tol: 7, depth: .42 },
  { id: 'inletN', name: '錐形進氣口', cat: 'aero', desc: '裝在頂端的進氣口，自動配合直徑。', h: 1.2, r0: .95, r1: .2, mass: 60, intake: .4, bottom: true, cdTop: .15, tol: 7 },
  { id: 'winglet', name: '可動尾翼', cat: 'aero', desc: '尾翼加控制面，在大氣中能幫忙轉向。', h: 1.4, r0: .04, r1: .04, mass: 60, fin: 3.4, ctrl: true, side: true, tol: 9, depth: 1.15 },
  { id: 'tailc', name: '收尾錐', cat: 'aero', desc: '自動配合直徑，讓機尾收細、減少阻力。', h: 2.2, r0: .95, r1: .3, mass: 70, bottom: true, hold: true, cdTop: .1 },
  { id: 'noseS', name: '儀器鼻錐', cat: 'aero', desc: '細長鼻錐，內建一點姿態控制。', h: 1.7, r0: .5, r1: .04, mass: 45, torque: 600, bottom: true, cdTop: .08 },
  { id: 'wingS', name: '後掠翼', cat: 'aero', desc: '中型機翼，適合小飛機。', h: 1.8, r0: .05, r1: .05, mass: 70, fin: 6.5, side: true, tol: 11, depth: 2.3 },
  { id: 'wingL', name: '長直翼', cat: 'aero', desc: '又長又直，低速升力最好。', h: 2, r0: .05, r1: .05, mass: 190, fin: 17, side: true, tol: 10, depth: 5 },
  { id: 'strake', name: '邊條翼', cat: 'aero', desc: '沿著機身的窄翼，補一點升力。', h: 2.4, r0: .05, r1: .05, mass: 35, fin: 2.6, side: true, tol: 11, depth: .7 },
  { id: 'canard', name: '前翼', cat: 'aero', desc: '裝在機頭附近的可動小翼，抬頭更輕鬆。', h: .8, r0: .04, r1: .04, mass: 45, fin: 2.4, ctrl: true, side: true, tol: 10, depth: 1.3 },
  { id: 'tail', name: '垂直尾翼', cat: 'aero', desc: '後掠的大尾翼，讓飛機不會甩尾。', h: 2.2, r0: .05, r1: .05, mass: 110, fin: 7, ctrl: true, side: true, tol: 10, depth: 2.2 },
  { id: 'inletR', name: '衝壓進氣口', cat: 'aero', desc: '直徑 1 m，高速時最有效。', h: 1.1, r0: .5, r1: .38, mass: 40, intake: .3, bottom: true, cdTop: .2, tol: 8 },
  // ——— 著陸與輪子 ———
  { id: 'chute', name: '主降落傘', cat: 'land', desc: '裝在頂端，能讓 3 公噸安全落地。', h: .4, r0: .42, r1: .3, mass: 100, chute: 1250, bottom: true, cdTop: .45, tol: 9 },
  { id: 'chuteL', name: '大型降落傘', cat: 'land', desc: '裝在直徑 2 m 的頂端，能讓 6 公噸安全落地。', h: .55, r0: .7, r1: .45, mass: 220, chute: 2600, bottom: true, cdTop: .45, tol: 9 },
  { id: 'drogue', name: '減速傘', cat: 'land', desc: '小而強韌，很快、很高的時候就能先張開減速。', h: .7, r0: .18, r1: .18, mass: 50, drogue: 60, side: true, tol: 7 },
  { id: 'chuteR', name: '側掛降落傘', cat: 'land', desc: '裝在側面，較小，三個才抵一個主傘。', h: .8, r0: .2, r1: .2, mass: 80, chute: 420, side: true, tol: 7 },
  { id: 'shield', name: '隔熱盾', cat: 'land', desc: '自動配合直徑，裝在底部，重返時朝前。', h: .22, r0: .95, r1: .95, mass: 150, shield: true, ...TB, tol: 11 },
  { id: 'leg', name: '著陸腳架', cat: 'land', desc: '按 G 收放。放下後比第一節引擎還低，耐撞。', h: 1.5, r0: .1, r1: .1, mass: 50, leg: 1, side: true, tol: 12, depth: .9 },
  { id: 'ladder', name: '爬梯', cat: 'land', desc: '裝在艙門下方。出艙後沿著它上下，太高的地方多接幾段。', h: 1.8, r0: .06, r1: .06, mass: 9, ladder: true, side: true, tol: 10, depth: .2 },
  { id: 'ladderL', name: '長爬梯', cat: 'land', desc: '一次蓋過一整節油箱。沒有梯子的地方只能靠繩子慢慢爬。', h: 3.6, r0: .06, r1: .06, mass: 16, ladder: true, side: true, tol: 10, depth: .2 },
  { id: 'legS', name: '小腳架', cat: 'land', desc: '給探測器大小的著陸器，按 G 收放。', h: .75, r0: .06, r1: .06, mass: 15, leg: .5, side: true, tol: 12, depth: .5 },
  { id: 'legL', name: '重型腳架', cat: 'land', desc: '給大型火箭回收和重型著陸器，按 G 收放。', h: 2.4, r0: .14, r1: .14, mass: 140, leg: 1.5, side: true, tol: 14, depth: 1.2 },
  { id: 'gearW', name: '起落輪', cat: 'land', desc: '沒有馬達的輪子，滑行和拖曳用，煞車很有力。', h: .84, r0: .2, r1: .2, mass: 45, roll: { r: .3, v: 0, f: 0, off: .26 }, side: true, tol: 18, depth: .5 },
  { id: 'roll1', name: '小車輪', cat: 'land', desc: '電動輪，裝在底盤側面。數量選 4 會自動左右對稱、前後各兩個。', h: .5, r0: .24, r1: .24, mass: 25, roll: { r: .25, v: 12, f: 420, off: .24 }, side: true, tol: 14, depth: .4 },
  { id: 'roll2', name: '大車輪', cat: 'land', desc: '越野輪，跑得快、載得重，也比較耗電。', h: .84, r0: .4, r1: .4, mass: 70, roll: { r: .42, v: 24, f: 1700, off: .36 }, side: true, tol: 16, depth: .6 },
  { id: 'roll3', name: '重型車輪', cat: 'land', desc: '巨大的金屬網輪，給基地車和礦車。', h: 1.5, r0: .7, r1: .7, mass: 260, roll: { r: .75, v: 15, f: 6500, off: .6 }, side: true, tol: 20, depth: 1 },
  { id: 'gearL', name: '重型起落輪', cat: 'land', desc: '雙輪起落架，給大飛機。', h: 1.4, r0: .3, r1: .3, mass: 160, roll: { r: .48, v: 0, f: 0, off: .42 }, side: true, tol: 30, depth: .8 },
  { id: 'shieldL', name: '充氣隔熱盾', cat: 'land', desc: '直徑 4.5 m 的大盾，能罩住很寬的船。', h: .5, r0: 2.25, r1: 1.5, mass: 700, shield: true, ...TB, tol: 10 },
  // ——— 電力與科學 ———
  { id: 'panelS', name: '固定太陽能板', cat: 'util', desc: '貼在表面，不用展開。要面向太陽才有電。', h: .7, r0: .06, r1: .06, mass: 8, sun: .35, side: true, tol: 8, depth: .05 },
  { id: 'panelL', name: '展開式太陽能板', cat: 'util', desc: '按 K 展開，會自己追太陽。展開後怕強風。', h: .6, r0: .08, r1: .08, mass: 20, sun: 1.64, track: true, side: true, tol: 7, depth: .16 },
  { id: 'panelX', name: '巨型太陽能板', cat: 'util', desc: '按 K 展開，兩段長翼，電力充足。', h: 1.4, r0: .12, r1: .12, mass: 90, sun: 24.4, track: true, side: true, tol: 6, depth: .24 },
  { id: 'bat', name: '電池艙', cat: 'util', desc: '自動配合直徑，容量大。', h: .25, r0: .95, r1: .95, mass: 60, bat: 1500, ...TB },
  { id: 'batS', name: '側掛電池', cat: 'util', desc: '小電池，貼在側面。', h: .36, r0: .1, r1: .1, mass: 12, bat: 300, side: true, tol: 8, depth: .14 },
  { id: 'rtg', name: '同位素電池', cat: 'util', desc: '不靠太陽也有電，長夜和背陽面都能用。', h: .75, r0: .14, r1: .14, mass: 80, gen: .5, side: true, tol: 9, depth: .3 },
  { id: 'cell', name: '燃料電池', cat: 'util', desc: '沒有太陽時，燒一點點燃料來發電。', h: .5, r0: .14, r1: .14, mass: 50, cell: 1.5, side: true, tol: 8, depth: .3 },
  { id: 'rcs', name: '姿態噴嘴', cat: 'util', desc: '按 R 開關。幫忙轉向，也能用 I J K L 平移、H N 前進後退。需要單推進劑。', h: .3, r0: .1, r1: .1, mass: 10, rcs: 1200, side: true, tol: 9, depth: .2 },
  { id: 'antS', name: '鞭狀天線', cat: 'util', desc: '從近月也能把實驗結果傳回母星。', h: 1.1, r0: .05, r1: .05, mass: 6, ant: 1.6e7, side: true, tol: 7, depth: .12 },
  { id: 'dish', name: '碟形天線', cat: 'util', desc: '傳得非常遠，將來探索更遠的行星要靠它。', h: 1, r0: .2, r1: .2, mass: 50, ant: 4e9, side: true, tol: 7, depth: .6 },
  { id: 'temp', name: '溫度計', cat: 'util', desc: '按 O 做實驗，記錄當地溫度。', h: .4, r0: .04, r1: .04, mass: 5, sci: 'temp', side: true, tol: 8, depth: .08 },
  { id: 'baro', name: '氣壓計', cat: 'util', desc: '按 O 做實驗，量大氣壓力。', h: .3, r0: .08, r1: .08, mass: 5, sci: 'baro', side: true, tol: 8, depth: .14 },
  { id: 'quake', name: '地震儀', cat: 'util', desc: '著陸後按 O，聽聽地底下的動靜。', h: .3, r0: .12, r1: .12, mass: 10, sci: 'quake', side: true, tol: 9, depth: .24 },
  { id: 'grav', name: '重力儀', cat: 'util', desc: '按 O 做實驗，量重力的細微變化。', h: .4, r0: .12, r1: .12, mass: 12, sci: 'grav', side: true, tol: 8, depth: .24 },
  { id: 'goo', name: '苔蘚培養瓶', cat: 'util', desc: '玻璃瓶裡種著母星的苔蘚，看它離家以後還會不會長。', h: .5, r0: .15, r1: .15, mass: 40, sci: 'goo', side: true, tol: 8, depth: .32 },
  { id: 'mine', name: '採冰煉油機', cat: 'util', desc: '停在近月高緯度的冰層上，用電把冰煉成燃料。按 J 開關，很耗電。', h: 1.6, r0: .3, r1: .3, mass: 450, mine: .6, side: true, tol: 11, depth: .6 },
  { id: 'cam', name: '測繪相機', cat: 'util', desc: '在軌道上拍地表，拍照範圍加倍。就算你去開別的船，它也會繼續測繪星圖。', h: .4, r0: .12, r1: .12, mass: 25, cam: 2.4, drain: .02, side: true, tol: 7, depth: .3 },
  { id: 'arm', name: '取樣臂', cat: 'util', desc: '停穩後按 E 採樣，分析結果直接傳回母星。', h: .5, r0: .09, r1: .09, mass: 30, arm: true, side: true, tol: 8, depth: .4 },
  { id: 'lamp', name: '探照燈', cat: 'util', desc: '按 U 開關，夜裡開車必備。', h: .24, r0: .09, r1: .09, mass: 6, lamp: true, drain: .04, side: true, tol: 8, depth: .16 },
  { id: 'batL', name: '大型電池艙', cat: 'util', desc: '直徑 3 m，太空站的蓄電池。', h: .5, r0: 1.5, r1: 1.5, mass: 200, bat: 5000, ...TB },
  { id: 'batM', name: '側掛大電池', cat: 'util', desc: '比側掛電池大三倍。', h: .5, r0: .16, r1: .16, mass: 36, bat: 1000, side: true, tol: 8, depth: .2 },
  { id: 'panelM', name: '雙排太陽能板', cat: 'util', desc: '按 K 展開，短而寬。', h: .8, r0: .1, r1: .1, mass: 40, sun: 4.1, track: true, side: true, tol: 7, depth: .2 },
  { id: 'dishS', name: '小碟形天線', cat: 'util', desc: '比鞭狀天線遠得多，又不太重。', h: .6, r0: .12, r1: .12, mass: 20, ant: 5e8, side: true, tol: 7, depth: .4 },
  { id: 'rcsL', name: '直線噴嘴', cat: 'util', desc: '只朝外噴的強力姿態噴嘴，給大船用。', h: .3, r0: .1, r1: .1, mass: 15, rcs: 6000, side: true, tol: 10, depth: .2 },
  { id: 'lampL', name: '泛光燈', cat: 'util', desc: '按 U 開關，寬廣的照明。', h: .3, r0: .16, r1: .16, mass: 12, lamp: true, drain: .08, side: true, tol: 8, depth: .18 },
  { id: 'camW', name: '廣角相機', cat: 'util', desc: '拍得廣，測繪比一般相機快。', h: .3, r0: .1, r1: .1, mass: 14, cam: 3.2, drain: .02, side: true, tol: 7, depth: .26 },
  { id: 'scope', name: '太空望遠鏡', cat: 'util', desc: '長鏡筒，測繪能力最強，也最耗電。', h: 2, r0: .4, r1: .4, mass: 260, cam: 5, drain: .12, bottom: true, side: true, tol: 6, cdTop: .7 },
  { id: 'spec', name: '光譜儀', cat: 'util', desc: '按 O 分析反射光，看出岩石是什麼做的。', h: .36, r0: .12, r1: .12, mass: 16, sci: 'spec', side: true, tol: 7, depth: .32 },
  { id: 'mastC', name: '桅杆相機', cat: 'util', desc: '高高的一雙眼睛，探索車的招牌。', h: 1.2, r0: .1, r1: .1, mass: 18, cam: 1.6, drain: .02, bottom: true, side: true, tol: 8, depth: .3 },
  { id: 'horn', name: '號角天線', cat: 'util', desc: '短小耐用，近月以內都夠用。', h: .4, r0: .12, r1: .12, mass: 9, ant: 9e7, side: true, tol: 9, depth: .4 },
  { id: 'flatA', name: '平板天線', cat: 'util', desc: '貼在表面的相位陣列，不怕風。', h: .6, r0: .1, r1: .1, mass: 24, ant: 8e8, side: true, tol: 9, depth: .1 },
  { id: 'mesh', name: '傘狀網天線', cat: 'util', desc: '像傘一樣的金屬網面，中繼站用，一般天線裡傳得最遠。', h: 2.2, r0: .3, r1: .3, mass: 110, ant: 2e10, bottom: true, side: true, tol: 5, depth: 1.3, cdTop: 1 },
  { id: 'fanP', name: '扇形太陽能板', cat: 'util', desc: '按 K 展開，像扇子一樣的圓形板。', h: .5, r0: .1, r1: .1, mass: 26, sun: 3, track: true, side: true, tol: 7, depth: .2 },
  { id: 'rollP', name: '捲軸太陽能板', cat: 'util', desc: '按 K 把薄膜捲出來，又輕又長。', h: .7, r0: .1, r1: .1, mass: 34, sun: 8, track: true, side: true, tol: 6, depth: .22 },
  { id: 'skinP', name: '貼片太陽能板', cat: 'util', desc: '貼在車頂或側面的大片電池。', h: 1.1, r0: .06, r1: .06, mass: 14, sun: .9, side: true, tol: 8, depth: .05 },
  { id: 'heatB', name: '小同位素電源', cat: 'util', desc: '長夜裡讓小探索車不會睡著。', h: .4, r0: .1, r1: .1, mass: 28, gen: .16, side: true, tol: 9, depth: .22 },
  { id: 'gas', name: '冷氣噴嘴組', cat: 'util', desc: '輕巧的姿態噴嘴，按 R 開關，給小衛星用。', h: .2, r0: .06, r1: .06, mass: 4, rcs: 260, side: true, tol: 9, depth: .14 },
  { id: 'gasB', name: '球形氣瓶', cat: 'tank', desc: '小衛星的姿態噴嘴燃料。', h: .3, r0: .14, r1: .14, mass: 5, mono: 25, side: true, tol: 9, depth: .3 },
  { id: 'core1', name: '岩芯鑽機', cat: 'util', desc: '停穩後按 E，從地下鑽出樣本。', h: .9, r0: .14, r1: .14, mass: 60, arm: true, side: true, tol: 9, depth: .45 },
  { id: 'claw2', name: '長程機械臂', cat: 'util', desc: '停穩後按 E 採樣，伸得比較遠。', h: .7, r0: .12, r1: .12, mass: 55, arm: true, side: true, tol: 9, depth: .5 },
  { id: 'mag', name: '磁力伸桿', cat: 'util', desc: '按 O 量磁場。感測頭要離船身遠一點才準。', h: 1.6, r0: .05, r1: .05, mass: 9, sci: 'mag', side: true, tol: 6, depth: .2 },
  { id: 'dust', name: '塵埃收集器', cat: 'util', desc: '按 O，數一數撞上來的微小塵埃。', h: .4, r0: .14, r1: .14, mass: 11, sci: 'dust', side: true, tol: 7, depth: .2 },
  { id: 'gpr', name: '探冰雷達', cat: 'util', desc: '按 O 往地下看，找出哪裡有冰可以採。', h: .5, r0: .2, r1: .2, mass: 38, sci: 'ice', side: true, tol: 8, depth: .3 },
  { id: 'netS', name: '小網輪', cat: 'land', desc: '編織金屬輪，很輕，配迷你車架。', h: .36, r0: .17, r1: .17, mass: 9, roll: { r: .18, v: 9, f: 190, off: .17 }, side: true, tol: 14, depth: .3 },
  { id: 'netL', name: '大網輪', cat: 'land', desc: '編織金屬輪，抓地好，配長程車架。', h: .72, r0: .34, r1: .34, mass: 48, roll: { r: .36, v: 20, f: 1300, off: .32 }, side: true, tol: 17, depth: .55 },
  { id: 'dockS', name: '小對接口', cat: 'link', desc: '直徑 1 m。兩艘船口徑相同的對接口靠近時會互相吸住，合成一艘。', h: .28, r0: .5, r1: .5, mass: 20, dock: 1, ...TB, tol: 9 },
  { id: 'dock', name: '標準對接口', cat: 'link', desc: '直徑 2 m。慢慢靠近就會吸住、合成一艘，之後可以輸油，也能再分開。', h: .36, r0: .95, r1: .95, mass: 55, dock: 2, ...TB, tol: 10 },
  { id: 'dockL', name: '大型對接口', cat: 'link', desc: '直徑 3 m，給太空站的大艙段用。', h: .5, r0: 1.5, r1: 1.5, mass: 200, dock: 3, ...TB, tol: 12 },
  { id: 'gearN', name: '前起落架', cat: 'land', desc: '裝在機腹前方，會跟著轉向。按 G 收放。', h: .5, r0: .14, r1: .14, mass: 60, roll: { r: .24, v: 0, f: 0, off: 1.1, air: true }, side: true, tol: 20, depth: 1.35 },
  { id: 'gearM', name: '主起落架', cat: 'land', desc: '裝在機腹後方、左右各一。按 G 收放，按 B 煞車。', h: .7, r0: .18, r1: .18, mass: 95, roll: { r: .34, v: 0, f: 0, off: 1, air: true }, side: true, tol: 26, depth: 1.35 },
];
/** 腳架放下後的長度與外張角 */
export const LEG = { len: 3.65, ang: .42 };
/** 耐熱上限（K） */
export const heatMax = (d: PartDef) => d.shield && !d.command ? 2000 : d.engine || d.fin || d.dec || d.fair || d.leg ? 1500 : d.rcs || d.side && d.mono || d.id.startsWith('ladder') ? 1350 : 1150;
/** 放進分節清單、由空白鍵啟動的零件 */
export const staged = (d: PartDef) => !!(d.engine && !d.esc || d.dec || d.chute || d.fair || d.drogue);
L.push(
  { id: 'eject', name: '彈射投放架', cat: 'link', desc: '側掛分離器加上強力彈簧，以每秒 6 公尺把小衛星推出去。一圈裝三個，就能一次灑出三台。', h: .5, r0: .12, r1: .12, mass: 22, dec: 'radial', push: 6, side: true, hold: true, depth: .14 },
  { id: 'winch', name: '吊索絞盤', cat: 'link', desc: '像分離環一樣裝在貨物上方。啟動後貨物不會掉走，而是用 12 公尺的鋼索吊著，可以懸停把探測車輕輕放到地面，再切斷吊索。', h: .4, r0: .5, r1: .5, mass: 70, dec: 'stack', rope: 12, ...TB },
  { id: 'uni', name: '通用抓接環', cat: 'link', desc: '三支爪子能抓住任何口徑的對接口，救援沒燃料的船很好用。', h: .3, r0: .6, r1: .6, mass: 65, dock: 1.25, uni: true, ...TB, tol: 10 },
  { id: 'esc', name: '逃生塔', cat: 'command', desc: '裝在載人艙最頂端。出事時按 Backspace，它會切開下方的分離環，拉著船艙全速離開。用不到就在高空拋掉。', h: 3.2, r0: .42, r1: .1, mass: 260, fuel: 190, solid: true, esc: true, engine: { thrust: 190_000, ispSl: 205, ispVac: 225, gimbal: 0 }, bottom: true, cdTop: .15, tol: 7 },
  { id: 'anchor', name: '魚叉錨', cat: 'land', desc: '碰到地面就射出帶倒鉤的鋼索，把船拉住。重力很小的星球上，沒有它很容易彈走。', h: .6, r0: .09, r1: .09, mass: 24, anchor: true, side: true, tol: 12, depth: .22 },
  { id: 'bag', name: '著陸氣囊', cat: 'land', desc: '按 G 充氣。鼓起來以後能以每秒 25 公尺撞地，彈幾下再停住。適合小探測器，一圈裝三到四個。', h: .8, r0: .1, r1: .1, mass: 38, bag: 25, side: true, tol: 14, depth: .2 },
  { id: 'pen', name: '撞擊探針', cat: 'util', desc: '不減速、直接扎進地裡的尖錐，能承受每秒 140 公尺的撞擊。停穩後按 O 聽地震波。', h: 1.1, r0: .08, r1: .08, mass: 32, pen: true, sci: 'quake', side: true, tol: 140, depth: .22 },
  eng('rotor', '電動旋翼', .5, .1, .1, 9, .9, 1e7, 1e7, 0, '用電轉的螺旋槳，靠空氣飛，不燒燃料。對稱裝四個，就是能在別的星球飛的無人機。空氣越稀薄，能抬的越輕。', { engine: { thrust: 900, ispSl: 1e7, ispVac: 1e7, gimbal: 0, ec: .35, rotor: true }, torque: 500, top: false, bottom: false, side: true, tol: 9, depth: .35 }),
  { id: 'balloon', name: '高空氣球', cat: 'aero', desc: '在地面按空白鍵充氣，按 K 收起。直徑 9 公尺。靠浮力停在空氣裡，不用燃料。濃厚的大氣裡能吊起很重的實驗室。', h: .6, r0: .5, r1: .45, mass: 60, lift: 381, sun: 0, track: true, ...TB, cdTop: .6, tol: 8 },
  { id: 'sail', name: '光帆', cat: 'util', desc: '按 K 展開。太陽光推著薄帆走，力量極小但永遠不用加油。真實的光壓更弱，遊戲裡放大了。飛船越輕越有感，SAS 的方向就是帆面朝向。', h: .5, r0: .5, r1: .5, mass: 24, sail: 160, sun: 0, track: true, ...TB, tol: 6 },
  { id: 'rad', name: '散熱板', cat: 'util', desc: '按 K 展開。靠近太陽時電腦會過熱，風扇要一直耗電；裝了它就不用擔心。', h: 1.2, r0: .1, r1: .1, mass: 28, cool: 1, sun: 0, track: true, side: true, tol: 7, depth: .12 },
);
L.push(
  // ——— 火箭 ———
  eng('trio', '三聯引擎', 2, .9, .95, 1450, 660, 272, 312, .06, '三個小噴嘴擠在直徑 2 m 裡，推力是晨星的兩倍。中型第一節用。'),
  eng('vern', '游動引擎', .6, .1, .16, 35, 14, 240, 285, .6, '推力不大，噴嘴卻能甩到 34 度。搭配不能擺動的主引擎，一圈裝四個，火箭就聽話了。', { top: false, bottom: false, side: true, depth: .32 }),
  srb('kick', '踢級馬達', .95, .45, 55, 520, 62, 180, 292, '短胖的真空固態馬達。點著就全力燒完，把小探測器一腳踢向遠方。'),
  { id: 'hotS', name: '熱分離架', cat: 'link', desc: '開口桁架加上強力彈簧，上面級一鬆開就馬上推離，不怕追撞。自動配合直徑。', h: .7, r0: .95, r1: .95, mass: 90, dec: 'stack', push: 3.5, ...TB, tol: 9 },
  tank('ogive', '油箱鼻錐', 1.6, .95, .1, 320, '尖頂裡也裝燃料，助推油箱的頂蓋。', { top: false, side: false, hold: false, cdTop: .11 }),
  // ——— 衛星 ———
  { id: 'busF', name: '扁平衛星', cat: 'command', desc: '像盤子一樣扁，可以一層一層疊起來帶上天。中間夾分離環，到了軌道再一片片放出去。', h: .16, r0: .62, r1: .62, mass: 75, torque: 500, command: true, bat: 400, drain: .03, sun: .5, box: [.55, .55], ...ALL, cdTop: .8, tol: 9 },
  { id: 'gyro', name: '陀螺箱', cat: 'util', desc: '側掛的高速陀螺，不用燃料就能把船扭過來。翻倒的探索車也能靠它站起來。', h: .42, r0: .17, r1: .17, mass: 55, torque: 5200, drain: .03, side: true, tol: 9, depth: .3 },
  { id: 'uv', name: '氣輝相機', cat: 'util', desc: '按 O 拍下大氣邊緣微微發亮的那一層。要在太空中使用。', h: .4, r0: .12, r1: .12, mass: 13, sci: 'uv', side: true, tol: 7, depth: .33 },
  { id: 'laser', name: '雷射通訊鏡', cat: 'util', desc: '用一束光說話。只有它能從太陽系最邊緣傳回家，但很耗電。', h: .7, r0: .18, r1: .18, mass: 45, ant: 1.6e11, drain: .15, side: true, tol: 7, depth: .5 },
  { id: 'tether', name: '電動力纜', cat: 'util', desc: '按 K 放出一條長纜。它在低軌道切過磁力線就會發電，同時慢慢把船往下拉。衛星退役時，不用燃料也能回家。星球要有磁場才有效。', h: .5, r0: .14, r1: .14, mass: 38, tether: 1, sun: 0, track: true, side: true, tol: 7, depth: .34 },
  // ——— 探索車 ———
  { id: 'tread', name: '三角履帶', cat: 'land', desc: '橡膠履帶，跑不快，但拉得動最重的車，也爬得上最陡的坡。', h: .95, r0: .42, r1: .42, mass: 210, roll: { r: .42, v: 9, f: 5200, off: .42 }, side: true, tol: 20, depth: .66 },
  { id: 'spoke', name: '星爪輪', cat: 'land', desc: '沒有輪框，用十四根彈性爪子抓地。又輕又有力，適合亂石地。', h: .6, r0: .28, r1: .28, mass: 14, roll: { r: .3, v: 7, f: 900, off: .24 }, side: true, tol: 22, depth: .38 },
  { id: 'mic', name: '聲音桅杆', cat: 'util', desc: '按 O 聽聽別的星球是什麼聲音。有空氣的地方才聽得到風。', h: .5, r0: .06, r1: .06, mass: 6, sci: 'mic', side: true, tol: 8, depth: .2 },
);
L.push(
  // ——— 火箭 ———
  eng('helio', '日光引擎', 1.7, .7, .95, 420, 26, 300, 880, .02, '用兩面鏡子把陽光聚進爐心，燒熱推進劑噴出去。非常省，但進了影子就熄火，離太陽越遠越弱。', { engine: { thrust: 26_000, ispSl: 300, ispVac: 880, gimbal: .02, helio: true }, tol: 5 }),
  eng('tug', '拖船引擎', .7, .34, .5, 95, 34, 180, 338, .08, '短短的軌道拖船引擎，直徑 1 m，塞在貨物和油箱中間也不佔位置。'),
  tank('tankS4', '小燃料艙 4.2 m', 4.2, .5, .5, 480, '直徑 1 m 的細長油箱，少疊幾節。'),
  tank('tankL8', '大燃料艙 7.5 m', 7.5, 1.5, 1.5, 7500, '直徑 3 m 的長油箱，給大型第一節。', { side: false }),
  { id: 'rcsR', name: '環形噴嘴座', cat: 'util', desc: '一整圈八個姿態噴嘴，夾在中間就好，不用一個一個貼。自動配合直徑。', h: .24, r0: .95, r1: .95, mass: 48, rcs: 5200, mono: 60, ...TBH, tol: 9 },
  // ——— 衛星 ———
  { id: 'petal', name: '聚光花', cat: 'util', desc: '按 K 展開六片反光花瓣，把陽光集中到中間的電池上。在很遠的地方也能發出不少電。', h: .55, r0: .45, r1: .45, mass: 58, sun: 15, track: true, ...TB, tol: 6, cdTop: .6 },
  { id: 'cap', name: '飛輪電池', cat: 'util', desc: '用高速轉輪存電，順便能扭動船身。', h: .36, r0: .5, r1: .5, mass: 70, bat: 1500, torque: 1800, ...TBH, tol: 9 },
  { id: 'beacon', name: '回聲燈', cat: 'util', desc: '按 U 點亮，每十一秒閃一次。留一盞在別的星球上，下一個經過的誰就會看見。', h: .9, r0: .14, r1: .14, mass: 16, lamp: true, beat: true, drain: .02, gen: .03, bottom: true, side: true, tol: 11, depth: .3, cdTop: .6 },
  // ——— 探索車 ———
  { id: 'hop', name: '彈跳腿', cat: 'land', desc: '停穩後按 J，壓緊的彈簧一次放開，整台跳起來。在重力小的星球上，一跳就是幾十公尺，懸崖和裂縫都過得去。裝三到四支。', h: .7, r0: .12, r1: .12, mass: 26, hop: 900, side: true, tol: 26, depth: .26 },
  { id: 'ballW', name: '球輪', cat: 'land', desc: '一顆包著橡膠的大圓球。壓在沙地上不容易陷，掉下來也耐得住。', h: .6, r0: .26, r1: .26, mass: 24, roll: { r: .27, v: 13, f: 520, off: .32 }, side: true, tol: 30, depth: .6 },
  { id: 'roll4', name: '巨人輪', cat: 'land', desc: '比貓還高的輪子，直徑 2.4 m。載整座基地慢慢走。', h: 1.8, r0: .5, r1: .5, mass: 520, roll: { r: 1.2, v: 14, f: 9000, off: .85 }, side: true, tol: 24, depth: 1.35 },
  { id: 'mineS', name: '小採冰爪', cat: 'util', desc: '按 J 採冰煉油。量不多，但是小探索車也背得動。', h: .7, r0: .16, r1: .16, mass: 90, mine: .12, side: true, tol: 10, depth: .5 },
  { id: 'labB', name: '行動實驗箱', cat: 'util', desc: '車上的小實驗室，按 O 分析岩石。自帶同位素電源，長夜也不會停。', h: .6, r0: .4, r1: .4, mass: 130, sci: 'spec', bat: 400, gen: .22, box: [.4, .34], ...TB, side: false, tol: 9, cdTop: .9 },
  { id: 'balloonS', name: '小氣球', cat: 'aero', desc: '在地面按空白鍵充氣，按 K 收起。直徑 4 公尺。給掌上衛星大小的小東西，在濃霧裡飄好幾天。', h: .36, r0: .28, r1: .25, mass: 14, lift: 34, sun: 0, track: true, ...TB, cdTop: .6, tol: 9 },
);
L.push(
  // ——— 載客 ———
  { id: 'cockD', name: '雙人機頭', cat: 'command', desc: '兩個駕駛座的客機機頭，視野寬。', h: 2.9, r0: .95, r1: .16, mass: 1500, torque: 14_000, command: true, crew: 2, bat: 300, bottom: true, hold: true, cdTop: .12, tol: 12, comY: 1.05 },
  { id: 'cockL', name: '寬體機頭', cat: 'command', desc: '直徑 3 m 的大客機機頭，兩人座。', h: 3.6, r0: 1.5, r1: .3, mass: 2900, torque: 32_000, command: true, crew: 2, bat: 700, bottom: true, hold: true, cdTop: .12, tol: 13, comY: 1.35 },
  { id: 'cab8', name: '短程客艙', cat: 'command', desc: '八個乘客座位，兩排窗戶。載客到別的機場就有票價可以收。', h: 3, r0: .95, r1: .95, mass: 950, pax: 8, ...ALL, tol: 12 },
  { id: 'cabL', name: '寬體客艙', cat: 'command', desc: '直徑 3 m，二十八個座位，中間還有走道。', h: 4, r0: 1.5, r1: 1.5, mass: 2700, pax: 28, ...ALL, tol: 12 },
  { id: 'podT', name: '旅客返回艙', cat: 'command', desc: '一位駕駛、六位旅客，底部自帶隔熱盾。帶人上去看看天空變黑，平安回家才收錢。', h: 3, r0: 1.5, r1: .7, mass: 3300, torque: 22_000, shield: true, command: true, crew: 1, pax: 6, bat: 500, ...TBH, cdTop: .35, tol: 14, comY: 1 },
  // ——— 太空站 ———
  { id: 'labM', name: '軌道實驗艙', cat: 'command', desc: '太空站上有人、有電、有補給時，每個月都會寄回研究成果和經費。', h: 3, r0: .95, r1: .95, mass: 1500, lab: 1, bat: 300, ...ALL, tol: 9 },
  { id: 'labX', name: '大型實驗艙', cat: 'command', desc: '直徑 3 m，抵兩個半軌道實驗艙。', h: 4, r0: 1.5, r1: 1.5, mass: 4200, lab: 2.5, bat: 800, ...ALL, tol: 9 },
  { id: 'labG', name: '溫室艙', cat: 'command', desc: '粉紅色的燈底下種著菜。船上有它，補給消耗減半。', h: 2.6, r0: .95, r1: .95, mass: 1200, green: 1, ...ALL, tol: 8 },
  {id:'medCab',like:'crew',name:'長途醫療客艙',cat:'command',desc:'完成長途乘員醫學後才可訂購；四個乘員席位與 800 單位備用電池。固定聚落不能製造。',h:3.1,r0:.95,r1:.95,mass:1800,crew:4,bat:800,...TBH,tol:10},
  { id:'fieldPod', like:'store', name:'野外貨櫃', cat:'tank', desc:'每櫃最多 1.4 噸、2.2 立方公尺。到暖汐發射台購買並裝貨，地面外站卸貨。', h:1.6,r0:.95,r1:.95,mass:190,...ALL,tol:10 },
  { id: 'store', name: '補給艙', cat: 'tank', desc: '食物、水和信件，240 人日。一位組員一天吃一份。', h: 1.6, r0: .95, r1: .95, mass: 1300, supply: 240, ...ALL, tol: 10 },
  { id:'daypack',like:'storeS',name:'便攜口糧箱',cat:'tank',desc:'密封的 10 人日口糧，供兩位組員短期考察五天。跟船攜行，不提供動力或座位。',h:.45,r0:.22,r1:.22,mass:55,supply:10,side:true,tol:9,depth:.34 },
  { id: 'storeS', name: '側掛補給箱', cat: 'tank', desc: '60 人日的補給，貼在補給船側面。', h: .8, r0: .28, r1: .28, mass: 330, supply: 60, side: true, tol: 9, depth: .5 },
  { id: 'habL', name: '環廊居住艙', cat: 'command', desc: '直徑 4.5 m，八個人住得下，還有一條可以慢跑的走道。', h: 2.6, r0: 2.25, r1: 2.25, mass: 5200, crew: 8, ...ALL, tol: 9 },
  { id: 'cup', name: '觀景穹頂', cat: 'util', desc: '七片大窗，所有人下班後都擠在這裡。架上相機還能測繪。', h: .95, r0: .95, r1: .5, mass: 420, cam: 2, drain: .02, bottom: true, cdTop: .5, tol: 7 },
  // ——— 客機 ———
  { id: 'wingX', name: '客機主翼', cat: 'aero', desc: '長九公尺的後掠翼，撐得起整架客機。', h: 4.4, r0: .15, r1: .15, mass: 640, fin: 40, side: true, tol: 12, depth: 9 },
  eng('jetP', '翼掛渦扇', 2.6, .5, .58, 480, 44, 9000, 9000, 0, '自帶進氣口，掛在機翼或機身側面，左右各裝一具。燒所在機身的油。', { top: false, bottom: false, side: true, hold: false, intake: .16, tol: 9, engine: { thrust: 44_000, ispSl: 9000, ispVac: 9000, gimbal: 0, jet: .15 } }),
  // ——— 回收 ———
  { id: 'legH', name: '巨型腳架', cat: 'land', desc: '給直徑 4.5 m 的推進節。按 G 收放。', h: 3.4, r0: .2, r1: .2, mass: 330, leg: 2.2, side: true, tol: 16, depth: 1.7 },
);
L.push(
  // ——— 救援、探勘、慶典 ———
  { id: 'resc', name: '救援吊艙', cat: 'command', desc: '空著出門，載人回家。靠近沒燃料的船，相距 40 公尺內、速度差每秒 1 公尺以下，按 E 把船員接過來。', h: 1.7, r0: .44, r1: .3, mass: 210, save: 2, side: true, tol: 14, depth: .95 },
  { id: 'seek', name: '地下回音儀', cat: 'util', desc: '兩片折疊天線往地裡送出聲音，聽回音。離埋著的東西越近，訊號越強；停在正上方按 J 挖出來。', h: .7, r0: .16, r1: .16, mass: 34, seek: true, drain: .03, side: true, tol: 9, depth: .45 },
  { id: 'smokeP', name: '彩煙罐', cat: 'util', desc: '按 U 拉出一條彩色的煙。替降落點做記號，或是在天上寫字。', h: .7, r0: .08, r1: .08, mass: 12, smoke: true, side: true, tol: 9, depth: .2 },
  { id: 'fwk', name: '煙火箱', cat: 'util', desc: '六支煙火，按 U 一次放一支。沒有空氣的地方，火花會飛得更遠。', h: .56, r0: .2, r1: .2, mass: 18, fire: 6, side: true, tol: 8, depth: .34 },
  { id: 'toot', name: '霧號', cat: 'util', desc: '按 U 鳴一聲長長的霧號，和港口燈塔上的那支一樣。在真空裡，只有船上的人聽得見。', h: .8, r0: .12, r1: .12, mass: 15, toot: true, side: true, tol: 10, depth: .6 },
  // ——— 火箭與飛機 ———
  tank('tankO', '環形油箱', .7, .95, .95, 620, '中間空空的甜甜圈油箱。又短又寬，登陸艇不會頭重腳輕。'),
  { id: 'noseB', name: '鈍頭鼻錐 2 m', cat: 'aero', desc: '圓圓的頭。不夠快，但很耐熱，高速的助推器用它。', h: .8, r0: .95, r1: .2, mass: 95, bottom: true, cdTop: .2, tol: 12 },
  { id: 'finT', name: '梯形尾翼', cat: 'aero', desc: '前緣斜切的小尾翼，超過音速也穩。', h: 1.1, r0: .06, r1: .06, mass: 42, fin: 1.1, side: true, tol: 9, depth: .9 },
  { id: 'cockB', name: '氣泡駕駛艙', cat: 'command', desc: '整片透明的艙罩，往哪裡看都是天空。適合慢慢飛的小飛機。', h: 1.9, r0: .95, r1: .2, mass: 780, torque: 7000, command: true, crew: 1, bat: 160, bottom: true, hold: true, cdTop: .16, tol: 11, comY: .72 },
  eng('prop', '螺旋槳引擎', 1, .28, .5, 170, 15, 21000, 21000, 0, '四片彎刀槳葉，低空又慢又省油。飛得越高越沒力，超過每秒 170 公尺就推不動了。直徑 1 m。', { engine: { thrust: 15_000, ispSl: 21000, ispVac: 21000, gimbal: 0, jet: .03, prop: true }, bottom: false }),
  { id: 'delta', name: '箭形翼', cat: 'aero', desc: '大後掠的三角形機翼，高速飛機用。低速時要把機頭抬高一點。', h: 3.2, r0: .1, r1: .1, mass: 330, fin: 6.2, side: true, tol: 12, depth: 3 },
  srb('jato', '起飛助推瓶', 1.5, .17, 45, 130, 32, 170, 190, '小小一瓶，推十秒左右。讓太重的飛機離得了地。', { top: false, bottom: false, hold: false, depth: .4 }),
  // ——— 衛星 ———
  { id: 'batP', name: '貼片電池', cat: 'util', desc: '扁扁的電池，貼在哪裡都不突出。', h: .6, r0: .08, r1: .08, mass: 24, bat: 700, side: true, tol: 8, depth: .12 },
  { id: 'antR', name: '環形天線', cat: 'util', desc: '一圈細細的導線，很輕，到近月都聽得清楚。', h: 1.2, r0: .06, r1: .06, mass: 7, ant: 1.4e8, side: true, tol: 7, depth: .48 },
);
const MADE: Record<string, string> = {
  langzhan: 'labM labX labG store storeS habL cup',
  guangbin: 'helio petal',
  tiaosheng: 'hop ballW labB',
  xinghuo: 'beacon cap balloonS smokeP fwk toot',
  shiguang: 'resc seek',
  fengsui: 'tug rcsR trio vern kick hotS ogive',
  dieshi: 'busF gyro',
  changlan: 'laser tether',
  tingfeng: 'mic uv',
  lishan: 'tread spoke',
  duniao: 'eject winch uni esc anchor pen',
  fuyun: 'sail bag rotor balloon rad',
  haiyan: 'tankS4 tankL8 tank05 tank1 tank2 tank4 tankL1 tankL2 tankL tankA tankH1 tankH tankHA dawn ember lance mammoth atlas quad tankO',
  heyu: 'night polar titan summit spike steady ion spark ant twin claw thud orbit',
  tiehe: 'srb srbM srbL srbS srbX sep dec sepr rdec rdecS rfeed',
  lanting: 'podT pod pod3 cabin podL dome seat crew crewL hub',
  yinghuo: 'probe cube hex orb core coreL tankS0 tankS tankS2 ball donut mono monoS monoL panelS panelL panelM panelX bat batS batM batL rtg cell rcs rcsL antS dish dishS temp baro quake grav goo cam lamp lampL wheel pill',
  changkong: 'cockB prop delta jato noseB finT cockD cockL cab8 cabL wingX jetP cock cockI fuse tube tailc nose noseS fair bay fin finL wing wingS wingL strake canard tail elevon winglet grid abrake inlet inletN inletR jet0 jet1 jet2 jetL pylon',
  gebi: 'legH roll4 rover leg legS legL gearW gearL roll1 roll2 roll3 arm mine gearN gearM',
  yinxing: 'busS busL busN',
  xiaoxing: 'camW scope spec mastC',
  yuansheng: 'horn flatA mesh antR',
  fudao: 'fanP rollP skinP heatB batP',
  shayan: 'chasS chasL netS netL',
  shijiang: 'mineS core1 claw2',
  weichen: 'mote ionS gas gasB',
  fengling: 'mag dust gpr',
  heqiao: 'dockS dock dockL',
  suolian: 'ladder ladderL adpM adpS adpH truss trussL plate plateL node beam beamL chute chuteL drogue chuteR shield shieldL',
};
for (const [m, ids] of Object.entries(MADE)) for (const id of ids.split(' ')) { const p = L.find(x => x.id === id); if (p) p.maker = m; }
for (const q of addSizes(L)) { L.push(q); }
for (const q of addFuture(L)) L.push(q);
export const PARTS = L;
export const PART: Record<string, PartDef> = Object.fromEntries(L.map(p => [p.id, p]));
