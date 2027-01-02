import { sweepStation,solidsNear, touch } from './solid.ts';
import { Quaternion, Vector3 } from 'three';
import { ATMO, G0 } from './universe.ts'; import { on as staffed } from './people.ts';
import { elements, propagate, type Orbit } from './orbit.ts';
import { ARMS, FIELDS, SITE, arms, type Field } from './terrain.ts'; import { HOMEB, NEAR, SUN, SUN0, deckAt, floor, sunFrom, type Body, EDGE } from './bodies.ts'; import { burnVec, onPath, patches, type Burn, type Patch } from './patch.ts';

import { layout, clone, shape, shroud, stowed, SAMPLES, type Design, type Inst, type Layout } from './design.ts';
import { heatMax, type PartDef } from './parts.ts';

// 機體座標：+Y 鼻尖、+Z 背脊、+X 右側；設計座標原點在指揮艙底部中心。
// 整艘船是一個剛體，但質量、推力、空氣力、溫度、碰撞都逐零件計算；零件毀掉或斷開時再把船拆開。
interface Aero { i: Inst; f: number; b: number; lat: number; c: Vector3; n: Vector3 | null }
/** 各星球磁場的相對強度，其他星球幾乎沒有 */
const MAG: Record<string, number> = { home: 1, ring: 6, deep: 2.5, ember: .25, glow: 1.5, rime: .4, moss: .5 };
interface Agg { insts: Inst[]; aero: Aero[]; cLat: Vector3; torque: number; ctrl: { s: number; c: Vector3 }[]; minY: number; size: number; engines: { u: number; i: Inst; blocked: boolean }[]; pts: { i: Inst; p: Vector3 }[]; wheels: Wheel[]; covered: Set<number> }
/** 輪子：軸心、軸向（船體座標），front 是在前輪還是後輪 */
export interface Wheel { i: Inst; c: Vector3; ax: Vector3; r: number; front: number }
export interface Drop { insts: Inst[]; kind: 'stack' | 'radial' | 'break' | 'ring' }
export const CHUTE = { vSafe: 270, vRip: 420, openAlt: 2600, fullAlt: 700 };
export const HULL_MAX = 1150;
export type Sas = 'off' | 'hold' | 'prograde' | 'retrograde' | 'normal' | 'antinormal' | 'radial' | 'antiradial' | 'up' | 'guide' | 'node' | 'target' | 'antitarget' | 'relpro' | 'relretro';
/** 回收坪之後的編號：托臂塔 */ export const ZONE_ARMS = 9;
export type Phase = 'pad' | 'fly' | 'landed' | 'splashed' | 'dead';
export type SimEvent = 'escape' | 'edge' | 'echo' | 'ignite' | 'liftoff' | 'sep' | 'chuteArm' | 'chute' | 'chuteRip' | 'touch' | 'splash' | 'crash' | 'burnup' | 'breakup' | 'burnout' | 'space' | 'orbit' | 'maxq' | 'blast' | 'snap' | 'chuteFull' | 'soiIn' | 'soiOut' | 'fork' | 'fairing' | 'panels' | 'undock' | 'pumped' | 'cut' | 'abort';

const Y = new Vector3(0, 1, 0), t1 = new Vector3(), t2 = new Vector3(), t3 = new Vector3(), t4 = new Vector3(), q1 = new Quaternion();
const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const vol = (i: Inst) => Math.PI * (i.r0 * i.r0 + i.r0 * i.r1 + i.r1 * i.r1) / 3 * i.def.h * (i.def.engine && !i.def.solid ? .3 : 1);

const wv = new Vector3();
/** 快照要整個複製的小物件，以及可能是空的向量 */
const DEEP = new Set(['fieldLoads','dodge', 'app', 'order', 'data', 'reads']), LOOSE = new Set(['site', 'deck', 'aim']);
export class Vessel {
  t = 0;
  /** 目前在誰的引力圈裡；r、v 都相對於它 */
  body: Body = HOMEB; node: Burn | null = null; feats = new Set<string>(); samples: string[] = []; target = 'orbit'; /** 預計抵達下一站的時刻 */ eta = 0; site: Vector3 | null = null; private ps: Patch[] | null = null; private psT = 0;
  r = new Vector3(); v = new Vector3(); q = new Quaternion(); w = new Vector3();   // w 是機體座標角速度
  readonly design: Design; readonly L: Layout;
  stage = 0;                                  // 已啟動幾個分節
  ignited = false; attached: boolean[] = []; gone: boolean[] = []; temp: number[] = []; fuel: number[] = []; cap: number[] = []; solid = new Map<number, number>(); lit = new Set<number>(); chutes = new Set<number>();
  com = new Vector3(); mass = 0; It = 1; Ir = 1; private J = [1, 1, 1, 0, 0, 0]; Ji = [1, 1, 1, 0, 0, 0]; drops: Drop[] = []; blasts: Inst[] = [];
  throttle = 1; sas: Sas = 'hold'; steer = { pitch: 0, yaw: 0, roll: 0 }; private stick = new Vector3(); private settle = false;
  guideDir = new Vector3(0, 1, 0);
  /** 船上的人（太空人編號）。null：不記名，照座位數坐滿（自由模式、課堂、舊檔） */ aboard: string[] | null = null; seats = 0; /** 工程師帶的備件 */ spare = 0; /** 還沒傳回家的實驗資料 */ data: { /** 做實驗當下能證明的事，傳到家才採認 */ p?: [string, string][]; key: string; name: string; text: string; /** 採集當時的知識加成 */ k?: number }[] = [];
  board(L: string[]) { this.aboard = L; this.rebuild(); }
  /** 去過的地方（最後一個天體），返航時用來認路 */ way = '';
  chute: 'packed' | 'armed' | 'open' | 'down' | 'gone' = 'packed'; chuteFill = 0;
  /** 開傘後幾秒、傘在船的哪個方向（慣性座標）。傘有自己的慣性，會落後、會擺 */
  chuteT = 0; canD = new Vector3(0, 1, 0); private canV = new Vector3(); private fillV = 0; fullOpen = false; gear = false;
  phase: Phase = 'pad'; cause = ''; private mishap = '';
  shield = 290; flux = 0; g = 1; qdyn = 0; thrustNow = 0; mach = 0;
  /** 引擎擺動角（畫面用） */
  swivel = new Vector3();
  /** 上次請電腦算的是哪一種航線 */ asked = 'transfer'; /** 飛機教學要爬到多高 */ climb = 1000;
  /** 降落時閃避岩石 */ dodge: { t: number; over: number; on: boolean } | null = null; /** 電腦代飛的任務 */ order: import('./order.ts').Order | null = null; met = 0; maxAlt = 0; maxSpeed = 0; maxG = 0; orbits = 0; /** 這趟在這顆星球入軌過；減速返航後仍是 true */ orbited = false; touchSpeed = 0; touchGround = 0;
  events: SimEvent[] = [];
  private holdQ = new Quaternion(); private wasSteer = false; private acc = 0; private lastLon = 0; private swept = 0;
  restDir = new Vector3(); restQ = new Quaternion(); restR = 0; still = 0; still0 = 0; airborne = 9; private wasSpace = false; agg!: Agg; private maxPitch = 0; private bias = new Vector3(); private expo: number[] = []; private expoN = 0;
  readonly sun = new Vector3();
  /** 指揮核心：這個載具的「頭」。分離出去的載具有自己的核心 */
  cmd!: Inst; /** 剛分離出去、自己能活的載具，由外面接手 */ forks: Vessel[] = []; open = new Set<number>(); /** 貨艙門開著、採冰機運轉中 */ bayOpen = false; mining = false; mineK = 0;
  /** 電力 */ charge = 0; capE = 0; watts = 0; deployed = false; lampOn = false; private drain = 0; crew = 0;
  /** RCS、減速板、單推進劑、減速傘張開程度、平移指令（機體座標） */
  /** 補給（人日）、上次結算的時間、連續住了幾天、研究累積的天數 */ food = 0; foodT = -1; stay = 0; work = 0; warned = false; /** 對接過的各段原本叫什麼（零件編號 → 名字），分開時還給它 */ tags = new Map<number, string>(); rcsOn = false; brakes = false; mono = 0; capM = 0; drogue = 0; trans = new Vector3(); private rcsF = 0; private jetK = 0; private draw = 0; cool = 0;
  /** 天線最遠能傳多遠；內建天線只夠在母星附近 */ reach = 3e6;
  /** 回收：這一節由電腦自己飛回去，deck 是回收船的方向（地表座標） */ recover = false; deck: Vector3 | null = null; /** 落點太斜，高空先輕煞到剩這麼多 Δv 再決定落點；負的是沒有 */ trimTo = -1; /** 飛回發射場：折返點火要瞄準的方向（地表座標），以及折返點火做完了沒 */ aim: Vector3 | null = null; turned = false; /** 正在飛回發射場的哪一座回收坪 */ zone = -1;
  /** 站好時朝上的那一面：飛機是背面（+Z），車子是車頂（+Y） */
  roof(out = new Vector3()) { return (this.plane ? out.set(0, 0, 1) : out.set(0, 1, 0)).applyQuaternion(this.q); }
  /** 把翻掉的車扶正 */
  righten() { const u = this.up(t1).clone(), z = this.roof(); this.q.premultiply(new Quaternion().setFromUnitVectors(z, u)); this.w.set(0, 0, 0); this.r.addScaledVector(u, Math.max(1, this.agg.size)); if (this.phase === 'landed') { this.phase = 'fly'; this.still = this.still0 = 0; this.airborne = 0; } }
  /** 開車：fwd 前進後退、turn 右轉為正、brake 煞車 */
  drive = { fwd: 0, turn: 0, brake: false }; rollV = 0; steerA = 0; private fwdB = new Vector3(); private axB = new Vector3(1, 0, 0); private wheelT = 9; private lull = 0; private gn = new Vector3(0, 1, 0);

  constructor(design: Design = SAMPLES[0], from: 'pad' | 'run' = 'pad') {
    this.design = clone(design); this.design.stages = this.design.stages.filter(x => x.length); this.L = layout(this.design.root); this.sane(); this.attached = this.L.groups.map(() => true); this.cap = this.L.groups.map(() => 0); this.gone = this.L.insts.map(() => false); this.temp = this.L.insts.map(() => 290);
    for (const i of this.L.insts) if (i.def.fuel) { if (i.def.solid) this.solid.set(i.u, i.def.fuel * (i.node.fl ?? 1)); else this.cap[i.group] += i.def.fuel; }
    this.fuel = this.cap.map(() => 0); this.charge = this.L.insts.reduce((a, i) => a + (i.def.bat ?? 0), 0); this.mono = this.L.insts.reduce((a, i) => a + (i.def.mono ?? 0), 0); this.food = this.larder(); for (const i of this.L.insts) if (i.def.fuel && !i.def.solid) this.fuel[i.group] += i.def.fuel * (i.node.fl ?? 1); this.rebuild();
    this.sun.copy(SUN0);
    this.restDir.copy(SITE.up);
    // 機體 +Y 朝上、+X 朝東、+Z 朝南：從南邊看，按 D 就往東倒
    const m = [SITE.east, SITE.up, SITE.north.clone().negate()];
    this.restQ.setFromRotationMatrix(mat(m[0], m[1], m[2]));
    if (this.agg.wheels.length > 1 && !this.agg.engines.length) {    // 沒有引擎的車子：直接停在發射台旁的空地
      this.restDir.copy(SITE.up).multiplyScalar(HOMEB.radius).addScaledVector(SITE.east, -34).addScaledVector(SITE.north, -26).normalize(); this.restR = HOMEB.radius + HOMEB.height(this.restDir) + this.com.y - this.agg.minY + .02; this.phase = 'landed';
    }
    if (from === 'run') {      // 停在跑道西端，機頭朝東、背脊朝天
      this.park(FIELDS[0], 1);
    }
    this.holdPad(); this.holdQ.copy(this.q);
  }
  /** 停到跑道頭：d = 1 從西端朝東，-1 從東端朝西 */
  /** 在機場加滿油，回傳油錢（萬銖） */
  refuel() { let kg = 0; for (let g = 0; g < this.fuel.length; g++) { if (!this.attached[g]) continue; kg += Math.max(0, this.cap[g] - this.fuel[g]); this.fuel[g] = this.cap[g]; } this.charge = this.capE; this.rebuild(); return Math.ceil(kg / 250); }
  park(f: Field, d: 1 | -1) {
    this.gear = true; this.rebuild(); this.fromRun = true; this.phase = 'landed'; const E = f.east.clone().multiplyScalar(d), S = f.north.clone().multiplyScalar(-d); this.restDir.copy(f.up).multiplyScalar(HOMEB.radius).addScaledVector(f.east, d > 0 ? f.e0 + 70 : f.e1 - 70).addScaledVector(f.north, f.n).normalize(); this.restQ.setFromRotationMatrix(mat(S, E, f.up)); let lo = 1e9; for (const p of this.agg.pts) lo = Math.min(lo, p.p.z); this.restR = HOMEB.radius + HOMEB.height(this.restDir) + this.com.z - lo + .01; this.throttle = 0; this.app = null; this.holdPad(); this.holdQ.copy(this.q);
  }
  /** 載客航班的目的地機場，以及這一段飛到過多高（一般飛行是 null，看 maxAlt） */ dest: string | null = null; legTop = -1; /** 這一段該飛多高 */ legH = 0;
  // ——— 逃生塔、吊索、光帆、氣球、散熱 ———
  /** 發射前的總 Δv：不夠入軌的探空火箭，導引會叫你直直往上飛 */ dv0 = 0; /** 剛起飛就往下掉、正在救回來 */ saving = false; /** 引導走到第幾段 */ leg = 0; /** 變軌剛好到位：玩家手動點火時，由這裡關引擎 */ cutoff = false; /** 上次算出來的修正小到不用點火，是什麼時候：再算一次也一樣，要換個方法 */ idleFix = -1e12; /** 玩家自己操作中：降落建議會慢一點、早一點，留下反應時間 */ hand = false;
  /** 吊著的貨物 */ rope: { to: Vessel; by?: number; mine: Vector3; his: Vector3; len: number; max: number } | null = null;
  /** 救援吊艙裡的客人、放掉的煙火、彩煙開關與秒數 */ guests = 0; fired = 0; smokeOn = false; ribbon = 0;
  /** 探針扎在地裡 */ private stuck = false;
  /** 展開程度 0～1，氣球與光帆用 */ fillK = 0; private floatT = 0;
  /** 太陽曬出來的環境溫度（K） */ envT = 290;
  get tower() { return this.agg.insts.find(i => i.def.esc) ?? null; }
  get hasBag() { return this.agg.insts.some(i => i.def.bag); } get hasLift() { return this.agg.insts.some(i => i.def.lift); } get cooled() { return this.deployed && this.agg.insts.some(i => i.def.cool); }
  get overheat() { return !this.crew && this.envT > 350 && !this.cooled && this.capE > 0; }
  /** 緊急逃生：關主引擎、切開最靠近船艙的分離環，讓逃生塔把船艙拉走 */
  abort() {
    const t = this.tower; if (!t || this.phase === 'dead' || this.lit.has(t.u)) return false; if (this.phase === 'pad') { this.phase = 'fly'; this.events.push('liftoff'); } this.throttle = 0; const keep = new Set<number>(); for (let i: Inst | null = this.cmd; i; i = i.parent) keep.add(i.group); keep.add(t.group);
    const gs = this.L.groups.filter(g => this.attached[g.id] && g.kind !== 'dock' && !this.under(g.id).some(x => keep.has(x)) && (g.parent === null || g.parent < 0 || keep.has(g.parent)) && this.agg.insts.some(i => i.group === g.id && i.def.dec)).map(g => g.id); this.lit.clear(); this.lit.add(t.u); this.ignited = true; if (gs.length) this.split(gs); this.setSas('hold'); this.feats.add('abort'); this.events.push('abort', 'ignite'); return true;
  }
  /** 拋掉用不到的逃生塔 */
  jettison() { const t = this.tower; if (!t || this.phase !== 'fly') return false; this.lose([t], false, ''); return true; }
  /** 有起落架的就當飛機操控 */ get plane() { return this.agg.insts.some(i => i.def.roll?.air); }
  /** 從跑道出發的飛機 */ fromRun = false;
  /** 這個零件還連在船上嗎 */
  on(i: Inst) { return this.attached[i.group] && !this.gone[i.k]; }
  /** 對接後重新統計 */
  refresh() { this.rebuild(); }
  /** 重新統計目前還連著的零件 */
  rebuild() {
    const insts = this.L.insts.filter(i => this.on(i)), A: Agg = { insts, aero: [], cLat: new Vector3(), torque: 0, ctrl: [], minY: 1e9, size: 1, engines: [], pts: [], wheels: [], covered: new Set() }, live = (i: Inst | null) => !!i && this.on(i); let W = 0; this.cmd = insts.find(i => i.def.command) ?? insts[0] ?? this.L.insts[0]; this.capE = this.drain = this.seats = this.capM = this.rcsF = 0; this.reach = 3e6; let air = 0, need = 0;
    for (const i of insts) if (i.def.fair && !this.open.has(i.u)) shroud(this.L, i, x => this.on(x))?.list.forEach(x => A.covered.add(x.k));
    if (!this.bayOpen) for (const b of insts) if (b.def.bay) for (const x of insts) { let q: Inst | null = x; while (q && q.parent !== b) q = q.parent; if (q && (q.node.fix ? q.node.fix.e : q.node.at) === 'side' && stowed(b.def, q.def)) A.covered.add(x.k); }
    for (const i of insts) {
      const d = i.def, R = Math.max(i.r0, i.r1); this.capE += d.bat ?? 0; this.drain += d.lamp ? 0 : d.drain ?? 0; this.seats += d.crew ?? 0; this.capM += d.mono ?? 0; this.rcsF += d.rcs ?? 0; this.reach = Math.max(this.reach, d.ant ?? 0); air += d.intake ?? 0; need += d.engine?.prop ? 0 : d.engine?.jet ?? 0; if (d.roll?.air) { if (this.gear) A.wheels.push({ i, c: new Vector3(0, d.h / 2, d.roll.off).applyQuaternion(i.q).add(t1.set(i.x, i.y, i.z)), ax: new Vector3(1, 0, 0).applyQuaternion(i.q), r: d.roll.r, front: 0 }); } else if (d.roll) A.wheels.push({ i, c: new Vector3(0, d.h / 2 - .1 * d.roll.r / .25, d.roll.off).applyQuaternion(i.q).add(t1.set(i.x, i.y, i.z)), ax: new Vector3(0, 0, 1).applyQuaternion(i.q), r: d.roll.r, front: 0 });
      const cT = live(i.topBy) ? i.topR : 0, cB = live(i.botBy) ? i.botR : 0; A.torque += d.torque ?? 0;
      // 迎風面：只算沒被上下零件遮住的部分
      const fT = Math.max(0, R * R - cT * cT) * Math.PI, fB = Math.max(0, R * R - cB * cB) * Math.PI, mid = new Vector3(0, d.command ? d.h * .52 : d.h / 2, d.fin ? d.depth! * .45 : 0).applyQuaternion(i.q).add(t1.set(i.x, i.y, i.z));
      const a: Aero = { i, f: d.fin ? .035 : fT * (d.cdTop ?? .85) + fB * .1 + 2 * R * d.h * .012, b: d.fin ? .1 : fB * (d.shield ? 1.25 : 1.05) + fT * .12, lat: d.fin ? 0 : (i.r0 + i.r1) * d.h * (d.command ? 1.35 : .62) * (d.dec === 'radial' ? .4 : 1), c: mid, n: d.fin ? new Vector3(1, 0, 0).applyQuaternion(i.q) : null }; if (!A.covered.has(i.k)) A.aero.push(a); else { a.lat = 0; }
      if (d.fair && !this.open.has(i.u)) { const q = shroud(this.L, i, x => this.on(x)); if (q) { a.f = q.R * q.R * Math.PI * .16; a.b = q.R * q.R * Math.PI; a.lat = 2 * q.R * q.H * .5; mid.set(0, q.H * .45, 0).applyQuaternion(i.q).add(t1.set(i.x, i.y, i.z)); } }
      const k = A.covered.has(i.k) ? 0 : d.fin ? d.fin * 1.5 * (1 - a.n!.y ** 2) : a.lat * (1 - .8 * (1 - i.ax.y ** 2)); A.cLat.addScaledVector(mid, k); W += k;
      if (d.ctrl && !A.covered.has(i.k)) A.ctrl.push({ s: d.fin! * .3, c: mid }); if (d.engine) A.engines.push({ u: i.u, i, blocked: live(i.botBy) && !d.esc });
      for (const p of shape(i, this.gear)) { A.pts.push({ i, p }); A.minY = Math.min(A.minY, p.y); }
    }
    A.cLat.divideScalar(W || 1); this.crew = this.aboard ? Math.min(this.aboard.length, this.seats) : this.seats; this.agg = A; this.expoN = 0; this.charge = Math.min(this.charge, this.capE); this.mono = Math.min(this.mono, this.capM); this.balance(); this.jetK = need ? Math.min(1, air / need) : 0;
    if (A.wheels.length > 1) { const w = A.wheels; this.axB.copy(w[0].ax); const f = w[0].i.def.roll!.air ? this.fwdB.copy(Y) : this.fwdB.crossVectors(Math.abs(this.axB.y) > .9 ? t1.set(0, 0, 1) : t1.copy(Y), this.axB).normalize(), at = w.map(x => t1.copy(x.c).sub(this.com).dot(f)), mid = (Math.max(...at) + Math.min(...at)) / 2; w.forEach((x, k) => { x.front = Math.abs(at[k] - mid) < .15 ? 0 : Math.sign(at[k] - mid); }); } for (const p of A.pts) A.size = Math.max(A.size, p.p.distanceTo(this.com));
  }
  fieldLoadVersion=2;
  fieldLoads:Record<number,{code:string;kg:number;m3:number;fee:number}[]>={};
  private massOf(i: Inst) { const d = i.def; return (this.fieldLoads[i.k]?.reduce((n,x)=>n+x.kg,0)??0)+(d.fair && this.open.has(i.u) ? 40 : d.mass) + (d.mono ? this.mono * d.mono / this.capM || 0 : 0) + (d.solid ? this.solid.get(i.u)! : d.fuel ? d.fuel * this.fuel[i.group] / (this.cap[i.group] || 1) : 0); }
  /** 依剩餘燃料更新質量、重心、慣量張量 */
  private balance() {
    const I = this.agg.insts, c = t3.set(0, 0, 0), ms: number[] = []; let m = 0; for (const i of I) { const k = this.massOf(i); ms.push(k); m += k; c.addScaledVector(i.c, k); } if (!m) return; c.divideScalar(m); this.mass = m; this.com.copy(c);
    let xx = 0, yy = 0, zz = 0, xy = 0, xz = 0, yz = 0;
    I.forEach((i, k) => { const n = ms[k], R = Math.max(i.r0, i.r1), a = i.ax, tr = n * (i.def.h ** 2 / 12 + R * R / 4), dl = n * R * R / 2 - tr, x = i.c.x - c.x, y = i.c.y - c.y, z = i.c.z - c.z; xx += tr + dl * a.x * a.x + n * (y * y + z * z); yy += tr + dl * a.y * a.y + n * (x * x + z * z); zz += tr + dl * a.z * a.z + n * (x * x + y * y); xy += dl * a.x * a.y - n * x * y; xz += dl * a.x * a.z - n * x * z; yz += dl * a.y * a.z - n * y * z; });
    xx = Math.max(20, xx); zz = Math.max(20, zz); yy = Math.max(8, yy); this.J = [xx, yy, zz, xy, xz, yz]; this.It = (xx + zz) / 2; this.Ir = yy;
    const A = yy * zz - yz * yz, B = xz * yz - xy * zz, C = xy * yz - xz * yy, D = 1 / (xx * A + xy * B + xz * C); this.Ji = [A * D, (xx * zz - xz * xz) * D, (xx * yy - xy * xy) * D, B * D, C * D, (xy * xz - xx * yz) * D];
  }
  mul(M: number[], v: Vector3) { const { x, y, z } = v; return v.set(M[0] * x + M[3] * y + M[4] * z, M[3] * x + M[1] * y + M[5] * z, M[4] * x + M[5] * y + M[2] * z); }
  get spinAngle() { return this.body.phase + this.body.spin * this.t; }
  density(h = this.alt) { return this.body.atm?.rho(h) ?? 0; } pressure(h = this.alt) { return this.body.atm?.p(h) ?? 0; }
  /** 慣性座標 → 隨星球自轉的座標 */
  toFixed(p: Vector3, out = new Vector3()) { return out.copy(p).applyAxisAngle(Y, -this.spinAngle); }
  toInertial(p: Vector3, out = new Vector3()) { return out.copy(p).applyAxisAngle(Y, this.spinAngle); }
  get alt() { return this.r.length() - this.body.radius; }
  up(out = new Vector3()) { return out.copy(this.r).normalize(); }
  nose(out = new Vector3()) { return out.copy(Y).applyQuaternion(this.q); }
  /** 風（天體固定座標，已含強度）、陽光剩幾成、天線倍率 */ gust = new Vector3(); dim = 1; amp = 1;
  /** 相對空氣的速度：貼地風小，越往上越接近風速，出大氣就沒有風 */
  aerVel(out = new Vector3()) { this.airVel(out); if (this.gust.x || this.gust.z || this.gust.y) { const top = (this.body.atm?.top ?? 0) * .55, k = top ? Math.min(1, .35 + Math.max(0, this.alt) / 900) * Math.max(0, 1 - this.alt / top) : 0; if (k) out.sub(wv.copy(this.gust).applyAxisAngle(Y, this.spinAngle).multiplyScalar(k)); } return out; }
  airVel(out = new Vector3()) { return out.set(-this.body.spin * this.r.z, 0, this.body.spin * this.r.x).add(this.v); } // v − ω×r
  ground() { const d = this.toFixed(this.r, t3).normalize(); return this.body.home ? deckAt(d) ?? floor(this.body, d) : floor(this.body, d); }
  /** 若照目前軌道滑行，dt 秒後在哪裡 */
  at(dt: number) { const r = this.r.clone(), v = this.v.clone(); propagate(r, v, this.body.mu, dt); return r; }
  /** 姿態噴嘴平移的總推力 */ get rcsPush() { return Math.min(this.rcsF, 6000) * 2; }
  get canGuide() { return this.alt > this.body.railAlt; }
  /** 船底離地高度 */
  radar() { return this.alt - this.ground() - this.bottom(); }
  /** 現在真的在穩定軌道上：不會掉回大氣或地面，也沒有要飛走 */
  get inOrbit() { if (!this.orbited) return false; const o = this.orbit; return o.e < 1 && o.pe - this.body.radius > (this.body.atm?.top ?? 0); } set inOrbit(on: boolean) { this.orbited = on; }
  get orbit(): Orbit { return elements(this.r, this.v, this.body.mu); }
  get aero() { return this.agg; }
  get twr() { return this.maxThrust() / (this.mass * this.body.mu / this.r.lengthSq()); }
  /** 最熱的零件，換算成以船艙耐熱為準的溫度 */
  get hull() { let m = 0; for (const i of this.agg.insts) m = Math.max(m, 290 + (this.temp[i.k] - 290) * (HULL_MAX - 290) / (heatMax(i.def) - 290)); return m || 290; }
  isp(d: PartDef) { const e = d.engine!; return Math.max(.02, e.ispVac + (e.ispSl - e.ispVac) * this.pressure()); }
  /** 噴射引擎隨空氣密度與速度變化，離子引擎要有電；火箭引擎恆為 1 */
  /** 只靠旋翼飛的機器 */ get copter() { const E = this.aero.engines; return E.length > 0 && E.every(e => e.i.def.engine!.rotor); }
  private breath(d: PartDef) { const e = d.engine!; if (e.rotor) return this.charge > 0 ? Math.min(1.25, Math.pow(this.density() / 1.2, .62)) : 0;   /* 空氣薄時槳葉會轉更快，補回一部分升力 */ if (e.prop) { const r = this.density() / 1.2; return r < .08 ? 0 : Math.min(1.1, Math.pow(r, .8)) * Math.max(0, 1.12 - (this.mach * 340 / 178) ** 2); } if (e.jet) { const r = this.density() / 1.2, M = Math.min(4, this.mach); return r < .012 ? 0 : this.jetK * Math.min(1.5, Math.pow(r, .75) * (.8 + .75 * M)); } if (e.helio) return this.sunlit ? Math.min(1.6, (1.2e10 / Math.max(3e8, this.sunD)) ** 2) : 0; return e.ec && this.charge <= 0 ? 0 : 1; }
  private hasFuel(e: { u: number; i: Inst }) { const en = e.i.def.engine!; if (en.rotor) return this.breath(e.i.def) > .001; if ((en.jet || en.ec || en.helio) && this.breath(e.i.def) < .004) return false; if ((en.jet || en.ec) && !this.breath(e.i.def)) return false; return e.i.def.solid ? this.solid.get(e.u)! > 0 : this.fuel[this.source(e.i.group)] > 0; }
  /** 引擎先燒誰的油：有輸油分離器掛著、而且還有油的那一組優先 */
  /** 這具引擎接不接得到燃料 */ fed(i: Inst) { return this.hasFuel({ u: i.u, i }); }
  source(g: number): number { for (const x of this.L.groups) if (x.parent === g && this.attached[x.id] && this.fuel[x.id] > 0 && this.L.insts.some(i => i.u === x.u && i.def.feed && this.on(i))) return this.source(x.id); return g; }
  get hopJ() { let a = 0; for (const i of this.agg.insts) a += i.def.hop ?? 0; return a; }
  /** 彈跳：彈簧給固定的衝量，所以越輕跳越快；用電把彈簧重新壓緊 */
  jump(): number {
    const J = this.hopJ; if (!J || this.phase !== 'landed' || this.charge < 4) return 0; const u = Math.min(9, J / this.mass), up = t1.copy(this.r).normalize(); this.v.addScaledVector(up, u); this.charge -= 4; this.phase = 'fly'; this.still = this.still0 = 0; this.airborne = 0; this.feats.add('hop'); if (!this.body.home) this.feats.add('hop:far'); return u;
  }
  get hasBay() { return this.agg.insts.some(i => i.def.bay); } get hasMine() { return this.agg.insts.some(i => i.def.mine); }
  setBay(on: boolean) { if (!this.hasBay || this.bayOpen === on) return false; this.bayOpen = on; this.rebuild(); return true; }
  /** 腳下的冰有多厚，0～1：只在近月高緯度才有 */
  get ice() { if (this.body.id === 'rime' || this.body.id === 'hoar' || this.body.id === 'veil' || this.body.id === 'plume') return 1; if (this.body !== NEAR && this.body.id !== 'rust') return 0; const d = this.toFixed(this.r, t3).normalize(); return cl((Math.abs(d.y) - .82) / .12, 0, 1); }
  /** 目前點著、有燃料的引擎全開時，沿船身方向的推力 */
  /** 已經啟動、卻點不著的引擎，和原因 */
  get dud(): { e: Inst; why: 'block' | 'fuel'; by?: Inst } | null { let r: { e: Inst; why: 'block' | 'fuel'; by?: Inst } | null = null; for (const e of this.agg.engines) { if (!this.lit.has(e.u)) continue; if (!e.blocked && this.hasFuel(e)) return null; if (!e.i.def.solid || e.blocked) r ??= { e: e.i, why: e.blocked ? 'block' : 'fuel', by: e.blocked ? e.i.botBy ?? undefined : undefined }; } return r; }
  maxThrust(/** 液態引擎的油門；固態永遠全開 */ thr = 1) { let T = 0; for (const e of this.agg.engines) if (this.lit.has(e.u) && !e.blocked && this.hasFuel(e)) T += (e.i.def.solid ? 1 : thr) * e.i.def.engine!.thrust * (e.i.node.tl ?? 1) * this.breath(e.i.def) * this.isp(e.i.def) / e.i.def.engine!.ispVac * e.i.ax.y; return Math.max(0, T); }
  /** 某引擎現在的推力比例，畫面用 */
  power(i: Inst) { return this.phase !== 'dead' && this.lit.has(i.u) && this.on(i) && this.thrustNow > 0 && this.hasFuel({ u: i.u, i }) ? (i.def.solid ? 1 : this.throttle) * (i.node.tl ?? 1) : 0; }
  get solidBurning() { return this.agg.engines.some(e => e.i.def.solid && this.lit.has(e.u) && this.solid.get(e.u)! > 0); }
  // ——— 分節 ———
  get stages() { return this.design.stages; }
  /** 下一節裡有什麼（只算還連著的） */
  peek(k = this.stage) { const r = { eng: [] as Inst[], dec: [] as number[], chute: 0, fair: false, drog: false }; for (const u of this.stages[k] ?? []) for (const i of this.L.insts) if (i.u === u && this.on(i)) { if (i.def.engine) r.eng.push(i); if (i.def.fair && !this.open.has(i.u)) r.fair = true; if (i.def.dec && !r.dec.includes(i.group)) r.dec.push(i.group); if (i.def.chute) r.chute += i.def.chute; if (i.def.drogue) r.drog = true; } return r; }
  /** 某組（含掛在它底下的）全部群組 */
  under(g: number): number[] { return [g, ...this.L.groups.filter(x => x.parent === g).flatMap(x => this.under(x.id))]; }
  private spent(g: number) { return this.under(g).every(k => !this.attached[k] || !this.agg.engines.some(e => e.i.group === k && this.hasFuel(e))); }
  /** 這一組是能自己飛回來的推進節：有電腦、有引擎、有腳架 */
  /** 第一節留多少燃料飛回發射場 */ keep = +(globalThis as any).KEEP || .2;
  /** 整艘上面級能自己飛回家：有腳架、有燃料，尾巴的引擎同時是隔熱盾 */
  get homer() { const I = this.agg.insts; return I.some(i => i.def.leg) && I.some(i => i.def.engine && i.def.shield && !i.def.solid); }
  /** 這一節有自己回家的裝備：核心、腳架、液態引擎 */
  kit(g: number) { const I = this.agg.insts.filter(i => i.group === g); return I.some(i => i.def.command) && (I.some(i => i.def.leg) || arms.on && I.some(i => (i.def.like ?? i.def.id) === 'core')) && I.some(i => i.def.engine && !i.def.solid); }
  /** 玩家要不要回收這一節（預設要）；不給 g 就看整艘 */
  wants(g?: number) { return !this.agg.insts.some(i => i.def.command && i.node.rec === false && (g === undefined || i.group === g)); }
  setWants(g: number, on: boolean) { for (const i of this.agg.insts) if (i.group === g && i.def.command) { if (on) delete i.node.rec; else i.node.rec = false; } }
  /** 還接在船上、會跟主艙分開的可回收節 */
  get boosterG() { return this.L.groups.find(q => this.attached[q.id] && q.id !== this.cmd.group && this.kit(q.id))?.id ?? -1; }
  reusable(g: number) { return this.kit(g) && this.wants(g) && this.agg.insts.some(i => i.group === g && i.def.engine && !i.def.solid && this.lit.has(i.u)); }
  /** 之後的分節還有沒有能點的引擎 */
  get thrustLater() { for (let k = this.stage; k < this.stages.length; k++) { const p = this.peek(k); if (p.eng.length) return true; } return false; }
  /** 現在該不該按下一節：要丟的都燒完了，或已經沒推力但後面還有引擎 */
  get shouldStage() { const p = this.peek(); if (p.dec.some(g => this.reusable(g) && this.fuel[g] < this.cap[g] * (this.homer ? this.keep : this.agg.insts.some(i => i.group === g && i.def.leg) ? .13 : .24))) return true; if (this.maxThrust() <= 0) return this.thrustLater; return p.dec.length > 0 && p.dec.every(g => this.spent(g) && this.under(g).some(k => this.agg.engines.some(e => e.i.group === k && this.lit.has(e.u)))); }
  get deltaV() { return stats(this).reduce((a, x) => a + x.dv, 0); }
  // 飛行中也能改還沒啟動的分級
  /** 分節清單裡只能有船上真的有的零件；有多的就拿掉（保留空節，節數不變） */
  private sane() { const U = new Set(this.L.insts.map(i => i.u)); if (this.design.stages.some(x => x.some(u => !U.has(u)))) { console.warn('分節清單有不存在的零件', this.design.name, JSON.stringify(this.design.stages), new Error().stack); this.design.stages = this.design.stages.map(x => x.filter(u => U.has(u))); } }
  addStage(k: number) { if (k >= this.stage) this.stages.splice(Math.min(k, this.stages.length), 0, []); }
  delStage(k: number) { if (k >= this.stage && this.stages[k] && !this.stages[k].length) this.stages.splice(k, 1); }
  moveStage(a: number, b: number) { if (Math.min(a, b) < this.stage || !this.stages[a]) return; const [x] = this.stages.splice(a, 1); this.stages.splice(b, 0, x); }
  movePart(u: number, a: number, b: number) { if (Math.min(a, b) < this.stage || a === b || !this.stages[a]?.includes(u) || !this.stages[b]) return; this.stages[a] = this.stages[a].filter(x => x !== u); this.stages[b].push(u); }

  /** 沿天頂方向，從重心到最低點的距離 */
  private bottom() { const u = this.up(t2).applyQuaternion(q1.copy(this.q).invert()), c = this.com.dot(u); let lo = 1e9; for (const p of this.agg.pts) lo = Math.min(lo, p.p.dot(u)); return c - lo; }
  private holdPad() {
    if (this.phase === 'pad') this.restR = this.body.radius + Math.max(this.body.height(this.restDir), 0) + this.com.y - this.agg.minY + 1.6;
    this.toInertial(this.restDir, this.r).multiplyScalar(this.restR); this.v.set(this.body.spin * this.r.z, 0, -this.body.spin * this.r.x);
    this.q.setFromAxisAngle(Y, this.spinAngle).multiply(this.restQ); this.w.set(0, 0, 0);
  }
  /** 重新統計，並讓留下來的零件待在原地（重心會跟著移動） */
  private resettle() { const old = this.com.clone(); this.rebuild(); if (!this.agg.insts.length) return; const d = t4.copy(this.com).sub(old), dv = t1.copy(this.w).cross(d).applyQuaternion(this.q); if (this.phase !== 'pad') { this.r.add(d.applyQuaternion(this.q)); this.v.add(dv); } if (this.phase === 'landed' || this.phase === 'splashed') this.settleHere(); }
  /** 零件毀掉或脫落。boom 的會爆炸，掛在它們後面的整串脫落 */
  /** 座艙沒了，名單也跟著縮：不能有人掛在不存在的座位上 */
  private squeeze() { if (!this.aboard) return; const n = this.seats + this.agg.insts.reduce((a, i) => a + (i.def.save ?? 0), 0); if (this.aboard.length > n) this.board(this.aboard.slice(0, n)); }
  lose(list: Inst[], boom: boolean, why: string) {
    const all = this.agg.insts.slice(); if (!list.length) return; this.mishap ||= boom ? '' : why; const cut = new Set(list), stay = new Set<Inst>([this.cmd]);
    for (let more = true; more;) { more = false; for (const i of all) { const p = i.parent; if (!p || !this.on(p) || cut.has(i) || boom && cut.has(p) || stay.has(i) === stay.has(p)) continue; stay.add(i); stay.add(p); more = true; } }
    const out = all.filter(i => !stay.has(i) && !(boom && cut.has(i)));
    for (const i of boom ? [...list, ...out] : out) { this.gone[i.k] = true;delete this.fieldLoads[i.k];if (i.def.fuel && !i.def.solid) { const c = this.cap[i.group]; if (c > 0) { this.fuel[i.group] *= 1 - i.def.fuel / c; this.cap[i.group] = Math.max(0, c - i.def.fuel); } } }
    if (boom) { this.blasts.push(...list); this.events.push('blast'); if (out.length) this.drops.push({ insts: out, kind: 'break' }); } else { this.drops.push({ insts: out, kind: 'break' }); this.events.push('snap'); }
    this.resettle(); if (this.chute !== 'packed' && this.chute !== 'gone' && !this.cda()) { this.chute = 'gone'; this.chuteFill = 0; } this.food = Math.min(this.food, this.larder()); this.squeeze();
  }
  private cda() { let a = 0; for (const i of this.agg.insts) if (i.def.chute && this.chutes.has(i.u)) a += i.def.chute; return a; }

  /** 玩家按空白鍵。點火了還沒離地時，多按的不算，才不會在台上把船拆開 */
  tap() { if (this.phase === 'pad' && this.ignited && this.maxThrust() > this.mass * 9.9) return; this.next(); }
  /** 空白鍵：啟動下一個分節 */
  next() {
    if (this.phase === 'dead') return; if (this.hasLift && !this.deployed && this.phase !== 'fly' && !this.aero.engines.length) { this.setPanels(true); return; }   // 掛氣球的船：第一下空白鍵是充氣，不是開傘
    while (this.stage < this.stages.length && !this.stages[this.stage].some(u => this.L.insts.some(i => i.u === u && this.on(i)))) this.stages.splice(this.stage, 1); if (this.stage >= this.stages.length) return;
    const p = this.peek(), n0 = this.forks.length; this.stage++; if (this.hasBay && !this.bayOpen && this.L.insts.some(i => this.on(i) && i.def.dec && this.stages[this.stage - 1].includes(i.u) && i.parent?.def.bay && (i.node.fix ? i.node.fix.e : i.node.at) === 'side')) this.setBay(true);   // 要放的東西在貨艙裡：先開門
    this.split(p.dec); if (!this.body.home && this.forks.length > n0) this.feats.add('dropped');
    if (p.fair) { for (const u of this.stages[this.stage - 1]) if (this.L.insts.some(i => i.u === u && i.def.fair)) this.open.add(u); this.resettle(); this.events.push('fairing'); }
    const eng = p.eng.filter(i => this.on(i)); if (eng.length) { for (const i of eng) this.lit.add(i.u); this.ignited = true; this.events.push('ignite'); }
    if (p.drog) for (const u of this.stages[this.stage - 1]) this.chutes.add(u);
    if (p.chute) { for (const u of this.stages[this.stage - 1]) this.chutes.add(u); if (this.chute !== 'armed' && this.chute !== 'open') { this.chute = 'armed'; this.chuteT = this.chuteFill = this.fillV = 0; this.fullOpen = false; this.events.push('chuteArm'); } }
  }
  /** 把這些群組（含掛在底下的）從船上分開；有自己核心的、或從對接口分開的，會變成獨立載具 */
  private split(gs: number[]) {
    const drop = [...new Set(gs.flatMap(g => this.under(g)))].filter(g => this.attached[g]); if (!drop.length) return;
    const kids: Vessel[] = [], eR = this.capE ? this.charge / this.capE : 1, mR = this.capM ? this.mono / this.capM : 1; let dk = false; const nest = gs.map(g => new Set(this.under(g)));   /* 同一節裡一層套一層的分離環：每一段只算一次 */
    for (const g of new Set(gs)) if (this.attached[g]) {
      const u = this.under(g).filter(x => !gs.some((q, k) => q !== g && this.under(g).includes(q) && nest[k].has(x))), insts = this.agg.insts.filter(i => u.includes(i.group)), own = new Set(insts), head = new Map<Inst, Inst>(), junk: Inst[] = [], free: Inst[] = [], kind = this.L.groups[g].kind as 'stack' | 'radial' | 'dock'; for (const i of insts) head.set(i, i.parent && own.has(i.parent) ? head.get(i.parent)! : i);
      for (const h of new Set(head.values())) { const part = insts.filter(i => head.get(i) === h); if (kind === 'dock') { dk = true; kids.push(this.fork(part, kind)); } else if (h.def.rope && part.some(i => i.def.command)) { const b = this.fork(part, kind), P = h.parent!; b.v.copy(this.v); kids.push(b); this.rope = { to: b, by: P.u, mine: new Vector3(0, P.botBy === h ? 0 : P.def.h, 0).applyQuaternion(P.q).add(new Vector3(P.x, P.y, P.z)), his: new Vector3(0, h.def.h, 0).applyQuaternion(h.q).add(new Vector3(h.x, h.y, h.z)), len: .2, max: h.def.rope }; } else if (part.some(i => i.def.command && i.group === g)) { if (h.def.both) free.push(h); else junk.push(h); kids.push(this.fork(part.filter(i => i !== h), kind)); } else if (h.def.both) { free.push(h); junk.push(...part.filter(i => i !== h)); } else junk.push(...part); } if (free.length) this.drops.push({ insts: free, kind: 'ring' }); if (junk.length) this.drops.push({ insts: junk, kind: kind as 'stack' });
    }
    for (const g of drop) this.attached[g] = false; this.pump = 0; this.mono = mR * this.L.insts.reduce((a, i) => a + (this.on(i) ? i.def.mono ?? 0 : 0), 0); this.resettle(); this.stages.forEach((x, k) => { if (k >= this.stage) this.stages[k] = x.filter(u => this.L.insts.some(i => i.u === u && this.on(i))); }); if (kids.length) { this.forks.push(...kids); this.events.push('fork'); if (this.phase === 'landed' || this.phase === 'splashed') { this.phase = 'fly'; this.still = this.still0 = 0; this.airborne = 0; this.v.addScaledVector(this.up(t1), 2.2).addScaledVector(t2.set(0, 0, 1).applyQuaternion(this.q), 1.6); } }
    if (this.chute !== 'packed' && this.chute !== 'gone' && !this.cda()) { this.chute = this.chute === 'armed' || this.agg.insts.some(i => i.def.chute) ? 'packed' : 'gone'; this.chuteFill = 0; }
    if (this.aboard && kids.length) {   // 每個人只跟著一艘走：先照玩家的安排，坐不下的才往別艘移
      const pods = (v: Vessel) => v.seats + v.agg.insts.reduce((a, i) => a + (i.def.save ?? 0), 0), all = [this, ...kids], put = new Map<Vessel, string[]>(all.map(v => [v, []])), left: string[] = []; for (const id of this.aboard) { const k = kids.find(v => this.leave.includes(id) && put.get(v)!.length < v.seats); if (k) put.get(k)!.push(id); else left.push(id); }
      for (const id of left) { const v = all.find(v => put.get(v)!.length < v.seats) ?? all.find(v => put.get(v)!.length < pods(v)); if (v) put.get(v)!.push(id); } for (const [v, L] of put) v.board(L); this.leave = [];
    } else this.squeeze();
    { const all = [this, ...kids]; let T = this.food; const S = this.stay, K = this.work; let first = true; const lab = (v: Vessel) => v.agg.insts.some(i => i.def.lab) ? 1e6 : v.crew ? 1e5 : 0; for (const v of all.sort((a, b) => lab(b) + b.larder() - lab(a) - a.larder())) { v.food = Math.min(T, v.larder()); T -= v.food; const own = first && v.food > 0; v.stay = own ? S : 0; v.work = own ? K : 0; first = false; } }
    if (this.guests && kids.length) {   // 救上來的客人只跟一艘走：先坐有救援吊艙、能開傘回家的，再坐有空位的
      const room = (v: Vessel) => v.agg.insts.reduce((a, i) => a + (i.def.save ?? 0), 0) + Math.max(0, v.seats - v.crew), home = (v: Vessel) => (v.agg.insts.some(i => i.def.save) ? 4 : 0) + (v.agg.insts.some(i => i.def.chute) ? 2 : 0) + +(v === this); let n = this.guests; this.guests = 0;
      for (const v of [this, ...kids].sort((a, b) => home(b) - home(a))) { v.guests = Math.min(n, room(v)); n -= v.guests; } this.guests += n;
    }
    if (this.spare && kids.length) { let n = this.spare; for (const v of [this, ...kids].sort((a, b) => +staffed(b, 'eng') - +staffed(a, 'eng'))) { v.spare = n; n = 0; } }   // 備件跟著工程師走
    if (this.fired && kids.length) { let n = this.fired; for (const v of [this, ...kids]) { v.fired = Math.min(n, v.agg.insts.reduce((a, i) => a + (i.def.fire ?? 0), 0)); n -= v.fired; } }
    if (dk) { this.charge = this.capE * eR; if (this.crew && kids.some(k => k.crew && k.larder())) this.feats.add('shift'); this.shy = true; for (const k of kids) k.shy = true; this.events.push('undock'); return; }
    if (this.phase === 'fly' && !this.rope) { this.v.addScaledVector(this.nose(t1), .6); this.w.multiplyScalar(.4); } this.events.push('sep');
  }
  // ——— 對接 ———
  /** 目前從對接口接上來的群組 */
  get joints() { return this.L.groups.filter(g => g.kind === 'dock' && this.attached[g.id] && this.agg.insts.some(i => i.group === g.id)); }
  /** 裝得下多少補給 */ larder() { return this.L.insts.reduce((a, i) => a + (this.on(i) ? i.def.supply ?? 0 : 0), 0); }
  /** 這一段原本的名字 */ named() { for (const i of this.aero.insts) { const t = this.tags.get(i.u); if (t) return t; } return ''; }
  undock() { const j = this.joints; if (!j.length || this.phase === 'pad' || this.phase === 'dead') return false; this.split([j[j.length - 1].id]); return true; }
  /** 分開時要留在另一艘上的人 */ leave: string[] = [];
  /** 對接後輸油：1 把對面的油抽過來，-1 送過去 */ pump = 0;
  /** 剛分開，先別急著吸回去 */ shy = false;
  /** 什麼時候第一次進太空（-1 還沒）；帶著第幾段話。都跟著這艘船走，不看船名 */ born = -1; light = 0;
  /** 選定的會合目標（另一艘船），不存檔 */ mate: Vessel | null = null;
  private pumping(dt: number) {
    const j = this.joints; if (!this.pump || !j.length) { this.pump = 0; return; } const far = new Set(this.under(j[j.length - 1].id)), A: number[] = [], B: number[] = []; this.fuel.forEach((_, g) => { if (this.attached[g] && this.cap[g] > 0) (far.has(g) ? B : A).push(g); }); const [from, to] = this.pump > 0 ? [B, A] : [A, B]; let left = 90 * dt, sent = 0;
    for (const f of from) for (const t of to) { const a = Math.min(left, this.fuel[f], this.cap[t] - this.fuel[t]); if (a <= 0) continue; this.fuel[f] -= a; this.fuel[t] += a; left -= a; sent += a; } if (sent < 1e-6) { this.pump = 0; this.events.push('pumped'); } else this.balance();
  }
  /** 帶著自己核心的那一串脫離後，變成另一艘船。燃料依油箱容量分配 */
  private fork(list: Inst[], kind: 'stack' | 'radial' | 'dock') {
    const v = new Vessel(this.design), keep = new Set(list.map(i => i.k)); v.restore(this.snap()); const f0 = [...this.fuel], c0 = [...this.cap]; v.gone = v.L.insts.map(i => !keep.has(i.k));for(const i of v.L.insts)if(!keep.has(i.k))delete v.fieldLoads[i.k]; v.attached = v.attached.map(() => true); v.cap = v.cap.map(() => 0); for (const i of v.L.insts) if (keep.has(i.k) && i.def.fuel && !i.def.solid) v.cap[i.group] += i.def.fuel; v.fuel = v.cap.map((c, g) => c0[g] ? f0[g] * c / c0[g] : 0);
    v.node = null; v.recover = false; v.trimTo = -1; v.deck = null; v.aim = null; v.turned = false; v.zone = -1; v.rcsOn = v.brakes = false; v.drogue = 0; v.trans.set(0, 0, 0); v.samples = []; v.data = []; v.reads = []; v.light = this.light ? -1 : 0; /* 話只有一份，留在原本那艘 */ v.dodge = null; v.app = null; v.stay = v.work = 0; v.guests = v.spare = v.fired = 0; v.feats.delete('closed'); v.feats.delete('caught'); v.site = null; v.sas = 'hold'; v.throttle = 0; v.steer = { pitch: 0, yaw: 0, roll: 0 }; v.drive = { fwd: 0, turn: 0, brake: false }; v.deployed = v.mining = false; v.lampOn = false; v.orbited = false; v.mate = null; v.rope = null; v.pump = 0; v.phase = this.phase === 'dead' ? 'dead' : 'fly'; const ek = kind === 'dock' && this.capE ? this.charge / this.capE : 1, mk = this.capM ? this.mono / this.capM : 1; v.mono = list.reduce((a, i) => a + (i.def.mono ?? 0), 0) * mk; v.resettle(); v.charge = v.capE * ek; v.holdQ.copy(v.q); v.lit = new Set([...v.lit].filter(u => list.some(i => i.u === u))); v.ignited = v.lit.size > 0; v.chutes = new Set([...v.chutes].filter(u => list.some(i => i.u === u))); if (!v.cda()) { v.chute = 'packed'; v.chuteFill = 0; }
    v.stages.length = v.stage; for (const x of this.stages.slice(this.stage)) { const q = x.filter(u => list.some(i => i.u === u)); if (q.length) v.stages.push(q); } v.still = v.still0 = 0; v.airborne = 0; v.g = 0;
    const out = t1.copy(v.com).sub(this.com); if (kind === 'dock') v.v.addScaledVector(out.normalize().applyQuaternion(this.q), .35); else if (kind === 'radial') { out.y = 0; const sp = this.L.insts.find(i => i.group === list[0].group && i.def.dec)?.def.push ?? 1.5, M = this.mass + v.mass; out.normalize().applyQuaternion(this.q); v.v.addScaledVector(out, sp * (sp > 2 ? this.mass / M : 1)); } else v.v.addScaledVector(this.nose(t1), -(this.L.insts.find(i => i.group === list[0].group && i.def.dec)?.def.push ?? .5)); return v;
  }
  /** 姿態噴嘴現在往哪推（機體座標的平移與轉動） */
  jetting(o: { f: Vector3; w: Vector3 }) { o.f.copy(this.trans); o.w.set(this.swivel.x, 0, this.swivel.z).multiplyScalar(this.draw > .12 ? 1.5 : 0); return o; }
  // ——— 電力與開關 ———
  /** 有人在船上，或電腦有電，才能操控 */
  get powered() { return this.crew > 0 || this.charge > 0; }
  get hasPanels() { return this.agg.insts.some(i => i.def.track); } get seeks() { return this.agg.insts.some(i => i.def.seek); } get fires() { return this.agg.insts.reduce((a, i) => a + (i.def.fire ?? 0), 0) - this.fired; } get smokes() { return this.agg.insts.some(i => i.def.smoke); } get toots() { return this.agg.insts.some(i => i.def.toot); } get hasLamp() { return this.agg.insts.some(i => i.def.lamp); } get hasArm() { return this.agg.insts.some(i => i.def.arm); }
  get camK() { let k = 0; for (const i of this.agg.insts) k = Math.max(k, i.def.cam ?? 0); return this.charge > 0 ? k : 0; }
  /** 按 K 會展開的東西叫什麼 */ get foldName() { const a = this.agg.insts; return this.hasLift ? '氣球' : this.sailA ? '光帆' : a.some(i => i.def.track && i.def.sun) ? '太陽能板' : a.some(i => i.def.tether) ? '電動力纜' : a.some(i => i.def.cool) ? '散熱板' : '太陽能板'; }
  setPanels(on: boolean) { if (!this.hasPanels || this.deployed === on) return false; this.deployed = on; return true; }
  /** 停在地面時充氣球：浮力大過重量才離地 */
  private buoy() { if (!this.deployed || !this.hasLift) return; let L = 0; for (const i of this.agg.insts) if (i.def.lift) L += i.def.lift * this.fillK * this.density(); if (L < this.mass * 1.04) return; if (this.phase === 'pad') { this.events.push('liftoff'); this.lastLon = Math.atan2(-this.r.z, this.r.x); } this.phase = 'fly'; this.still = this.still0 = 0; this.airborne = 0; }
  get sailA() { let a = 0; for (const i of this.agg.insts) a += i.def.sail ?? 0; return a; }
  /** 光壓：垂直帆面的分量，離太陽越近越強；比真實放大 200 倍，才在遊戲時間裡感覺得到 */
  /** 導電纜切過磁力線的強度：0 沒作用，1 是暖汐低軌道的標準值 */
  get wireK() { if (this.fillK < .5 || this.phase !== 'fly') return 0; let n = 0; for (const i of this.agg.insts) n += i.def.tether ?? 0; const b = MAG[this.body.id]; return n && b ? Math.min(3, n * b * (this.body.radius / this.r.length()) ** 3 * Math.min(1, this.airVel(t1).length() / 1500)) : 0; }
  /** 發電不是免費的：能量來自軌道速度 */
  private wiring(dt: number) { const k = this.wireK; if (!k) return; const a = this.airVel(t1), V = a.length(); this.v.addScaledVector(a, -Math.min(.02, 26 * k / this.mass) / V * dt); this.wired += Math.min(.02, 26 * k / this.mass) * dt; if (this.wired > 5) this.feats.add('tether'); }
  private wired = 0;
  private sailing(dt: number) { if (!this.sunlit) return; const n = this.nose(t1), k = n.dot(this.sun), d = this.sunD / 1.2e10; this.v.addScaledVector(n, -Math.sign(k) * k * k * 9.1e-6 * 200 * this.sailA / (d * d) / this.mass * dt); }
  /** 離太陽多遠 */ get sunD() { return this.body.pos(this.t, new Vector3()).add(this.r).sub(SUN.pos(this.t, new Vector3())).length(); }
  private unfold(dt: number) { this.fillK = cl(this.fillK + (this.deployed ? dt / 6 : -dt / 4), 0, 1); }
  private ambient(dt: number) { this.unfold(dt); const T = 278 * Math.sqrt(1.2e10 / Math.max(3e8, this.sunD)) * (this.sunlit ? 1.06 : .8); this.envT += (T - this.envT) * Math.min(1, dt / 40); }
  /** 太陽照得到這裡嗎 */
  get sunlit() { if (this.body === SUN) return true; const d = this.r.dot(this.sun); return d > 0 || this.r.lengthSq() - d * d > this.body.radius ** 2; }
  private electric(dt: number) { if (!(dt > 0)) return; this.ambient(dt);
    if (!this.capE) return; let gain = 0; const lit = this.sunlit; for (const i of this.agg.insts) { const d = i.def; gain += d.gen ?? 0; if (d.sun && lit && !this.agg.covered.has(i.k)) gain += (d.track ? this.deployed ? d.sun : 0 : d.command ? d.sun * .6 : d.sun * Math.max(0, t1.set(0, 0, 1).applyQuaternion(i.q).applyQuaternion(this.q).dot(this.sun))) * (this.alt < 25_000 ? this.dim : 1); }
    gain += this.wireK * 1.6; if (this.thrustNow > 0 && !this.solidBurning && this.agg.engines.some(e => !e.i.def.engine!.ec && this.lit.has(e.u))) gain += 2; let lack = this.capE * .9 - this.charge, fed = false; for (const i of this.agg.insts) if (i.def.cell && lack > 0) { const g = this.fuel[i.group] > 0 ? i.group : this.fuel.findIndex((q, k) => q > 0 && this.attached[k]); if (g >= 0) { const T = Math.min(dt, this.fuel[g] / .0004, lack / i.def.cell + 1); gain += i.def.cell * T / dt; lack -= i.def.cell * T; fed = true; this.fuel[g] = Math.max(0, this.fuel[g] - .0004 * T); } } if (fed) this.balance();
    let dig = 0; if (this.mining) { let W = 0; for (const i of this.agg.insts) W += i.def.mine ? 3 : 0; const run = W > gain ? Math.min(dt, this.charge / (W - gain)) : dt;   /* 電只夠挖多久，就挖多久 */ const k = this.phase === 'landed' && this.charge > 0 ? this.ice : 0; this.mineK = k; if (k > 0) for (const i of this.agg.insts) if (i.def.mine) { let left = i.def.mine * k * run; for (let g = 0; g < this.fuel.length && left > 0; g++) if (this.attached[g]) { const a = Math.min(left, this.cap[g] - this.fuel[g]); if (a > 0) { this.fuel[g] += a; left -= a; dig += 3 * a / (i.def.mine * dt); } } } if (dig <= 0) this.mining = false; else { this.balance(); } }
    this.watts = gain - dig - this.drain - (this.overheat ? .22 : 0) - (this.lampOn ? this.agg.insts.reduce((a, i) => a + (i.def.lamp ? i.def.drain ?? .04 : 0), 0) : 0) - (this.rolling && this.drive.fwd ? this.agg.wheels.reduce((a, w) => a + w.i.def.roll!.f / 3500, 0) : 0); this.charge = cl(this.charge + this.watts * dt, 0, this.capE); if (!this.charge) this.lampOn = false;
  }
  // ——— 開車 ———
  get wheels() { return this.agg.wheels.length; }
  /** 輪子剛剛有碰到地面 */
  get rolling() { return this.agg.wheels.length > 1 && (this.phase === 'landed' || this.wheelT < .3); }
  /** 車頭方向（慣性座標）：垂直於輪軸與地面 */
  heading(out = new Vector3()) { const up = t3.copy(this.up(out)).applyQuaternion(q1.copy(this.q).invert()); out.crossVectors(up, this.axB).normalize(); const s = out.dot(this.fwdB) + out.y * 2; if (s < 0) out.negate(); return out.applyQuaternion(this.q); }
  setGear(on: boolean) { if (this.gear === on || !this.agg.insts.some(i => i.def.leg || i.def.bag || i.def.roll?.air)) return false; this.gear = on; this.rebuild(); if (this.phase === 'landed') this.phase = 'fly', this.still = 0, this.airborne = 0; return true; }
  setSas(s: Sas) { this.sas = s; this.holdQ.copy(this.q); this.settle = this.phase === 'fly'; }
  get steering() { return !!(this.steer.pitch || this.steer.yaw || this.steer.roll); }

  private sasDir(out: Vector3): boolean {
    if (this.sas === 'guide') { out.copy(this.guideDir); return true; }
    if (this.sas === 'normal' || this.sas === 'antinormal') { out.crossVectors(this.r, this.v).normalize(); if (this.sas === 'antinormal') out.negate(); return true; }
    if (this.sas === 'radial' || this.sas === 'antiradial') { out.copy(this.v).cross(t2.crossVectors(this.r, this.v)).normalize(); if (this.sas === 'antiradial') out.negate(); return true; }
    if (this.sas === 'node') { this.nodeVec(out); if (out.lengthSq() < .0025) return false; out.normalize(); return true; }
    if (this.sas === 'target' || this.sas === 'antitarget' || this.sas === 'relpro' || this.sas === 'relretro') { const m = this.mate; if (!m || m.body !== this.body) return false; if (this.sas[0] === 'r') out.copy(this.v).sub(m.v); else out.copy(m.r).sub(this.r); if (out.lengthSq() < .01) return false; out.normalize(); if (this.sas === 'antitarget' || this.sas === 'relretro') out.negate(); return true; }
    if (this.sas === 'up') { this.up(out); return true; }
    if (this.sas === 'prograde' || this.sas === 'retrograde') {
      if (this.alt < 30_000) this.airVel(out); else out.copy(this.v);
      if (out.lengthSq() < 9) return false;
      out.normalize(); if (this.sas === 'retrograde') out.negate(); return true;
    }
    return false;
  }
  /** 在母星空中或地面實際量到的數字；沒帶的儀器是 null */ reads: { h: number; t: number | null; p: number | null }[] = [];
  /** 接下來的軌道，跨引力圈一段段接好 */
  path() { if (!this.ps || this.t > this.ps[0].t1) { this.ps = patches(this.body, this.r, this.v, this.t); this.psT = this.t; } return this.ps; }
  /** 機動點還要加多少速度（慣性座標） */
  nodeVec(out: Vector3) { const n = this.node; if (!n) return out.set(0, 0, 0); if (n.rem) return out.copy(n.rem); const { r, v } = onPath(this.path(), Math.max(n.t, this.t)); return out.copy(burnVec(r, v, n)); }
  /** 進出引力圈：位置速度換成新中心天體的座標 */
  private hop() {
    const b = this.body; let to: Body | null = null, k = 1;
    if (b.parent && this.r.length() > b.soi) { to = b.parent; b.rel(this.t, t1); b.relV(this.t, t2); } else for (const c of b.kids) if (this.r.distanceToSquared(c.rel(this.t, t1)) < c.soi ** 2) { to = c; k = -1; c.relV(this.t, t2); break; }
    if (!to) return false; this.r.addScaledVector(t1, k); this.v.addScaledVector(t2, k); this.body = to; if (k < 0 || !to.parent) this.feats.add('at:' + to.id); if (to === NEAR) this.feats.add('near'); this.events.push(k < 0 ? 'soiIn' : 'soiOut'); this.ps = null; this.site = null; this.dodge = null; this.orbited = false; this.swept = 0; this.lastLon = Math.atan2(-this.r.z, this.r.x); if (this.node && !this.node.rem && this.node.t < this.t) this.node = null; return true;
  }
  /** 回傳機體座標的控制角加速度 */
  /** 飛機輔助：放手時要維持的傾斜、俯仰與航跡 */ private bankT = 0; private pitT = 0; private gamT = 0; private calm = 0; private heldP = 0; private heldY = 0; private flew = false; private rolled = false;
  /** 降落航線：往哪個方向落地、是否已轉向跑道 */ app: { d: number; in: boolean } | null = null;
  /** 飛機在空氣中、開著 SAS 時，用飛機的方式操縱 */
  get winged() { return this.plane && this.sas === 'hold' && this.phase === 'fly' && this.qdyn > 350 && !this.copter; }
  /** A／D 傾斜轉彎，放手自動改平；W／S 改變俯仰，放手維持航跡；Q／E 自由滾轉。方向舵自動消除側滑，攻角太大時會壓低機頭 */
  private wing(out: Vector3, dt: number, max: number) {
    const S = this.stick, up = t2.copy(this.r).normalize().applyQuaternion(q1.copy(this.q).invert()), air = this.airVel(t3).applyQuaternion(q1), V = Math.max(20, air.length()), th = Math.asin(cl(up.y, -1, 1)), ph = Math.atan2(-up.x, up.z), al = Math.atan2(-air.z, air.y), be = Math.atan2(air.x, Math.max(1, air.y)), ga = Math.asin(cl(air.dot(up) / V, -1, 1));
    const ground = this.airborne < .25, steep = Math.abs(th) > 1.2, K = this.steer; this.holdQ.copy(this.q); this.settle = this.wasSteer = false;
    if (!this.flew || ground) { this.pitT = th; this.gamT = Math.max(0, ga); this.bankT = 0; this.flew = true; }
    // 輕點是小修正，按久才會用力
    this.heldP = K.pitch ? Math.min(1, this.heldP + dt / 1.6) : 0; this.heldY = K.yaw ? Math.min(1, this.heldY + dt / .9) : 0; const soft = (x: number) => .2 + .8 * x;
    // 滾轉：離地很近時少傾一點，翼尖才不會擦地
    let p = 0; const lim = Math.min(this.agg.insts.some(i => i.def.pax) ? .56 : .8, .1 + Math.max(0, this.radar()) * .03);
    if (K.roll) { p = S.y * 1.5; this.rolled = true; } else {
      if (this.rolled) { this.rolled = false; this.bankT = Math.abs(ph) < .17 || Math.abs(ph) > 1.25 ? 0 : ph; }
      if (K.yaw) this.bankT = K.yaw * lim * (.3 + .7 * this.heldY); else if (Math.abs(S.z) > .05) this.bankT = 0;
      if (!steep && !(K.pitch && Math.abs(ph) > 1.5)) p = cl((this.bankT - ph) * 1.8, -.9, .9);
    }
    // 俯仰：轉彎時補上機頭該有的轉動，才不會越轉越低
    const b = cl(ph, -1.1, 1.1), turn = ground ? 0 : this.body.g * Math.tan(b) / V, pax = this.agg.insts.some(i => i.def.pax), top = Math.min(.36, 45 / V, pax && !ground ? 8.5 / V : 9); let q = 0;   // 載客時操縱自動放軟，乘客的便當才不會飛起來
    if (K.pitch) { q = S.x * top * (ground ? .9 : soft(this.heldP) * (this.gear && this.radar() < 500 && this.maxAlt > 200 ? .6 : 1)); this.pitT = th; this.gamT = ga; this.calm = 1.6; }
    else if (ground) q = 0;
    else if (Math.abs(ph) < 1.4) { if ((this.calm -= dt) > 0) this.gamT = ga; else this.pitT = cl(this.pitT + (this.gamT - ga) * .8 * dt, ga - .1, ga + .24); q = cl((this.pitT - th) * 1.6, -top, top) * Math.cos(ph) + turn * Math.sin(ph) * Math.cos(th); }
    // 放下輪子、離地很近：下沉太快就自動抬一點機頭，落地才不會重摔
    if (!ground && this.gear && this.radar() < 90 && Math.abs(ph) < 1) { const lo = -.02 - this.radar() * .0017; if (ga < lo) { q = Math.max(q, (lo - ga) * 2.2 - Math.max(0, this.w.x) * .3); this.gamT = Math.max(this.gamT, lo); } }
    q = cl(q, (-.12 - al) * 3, (.23 - al) * 3);
    const r = ground ? S.z * .25 : -turn * Math.cos(ph) * Math.cos(th) - cl(be * 1.6, -.4, .4);
    out.set(q - this.w.x, p - this.w.y, r - this.w.z).multiplyScalar(5); out.sub(this.bias);
    return out.set(cl(out.x, -max, max), cl(out.y, -max * 3, max * 3), cl(out.z, -max, max));
  }

  private control(out: Vector3, dt: number) {
    if (!this.powered) return out.set(0, 0, 0);
    if (this.rolling && !this.agg.engines.length) { const a = Math.min(6, this.agg.torque / this.It); out.copy(this.w).addScaledVector(this.gn, -this.w.dot(this.gn)).multiplyScalar(-4); return out.set(cl(out.x, -a, a), cl(out.y, -a, a), cl(out.z, -a, a)); }   // 開車時只負責穩住，不讓車子翻
    const max = this.maxPitch / this.It, rate = Math.min(.7, Math.max(.12, Math.sqrt(max) * .75)), c = { rate };
    // 按鍵不是瞬間到底，約 0.3 秒推滿
    t1.set(-this.steer.pitch, this.steer.roll, -this.steer.yaw); const f = 1 - Math.exp(-dt / .11); this.stick.lerp(t1, f);
    if (this.winged) return this.wing(out, dt, max); this.flew = false;
    if (this.steering) {
      this.wasSteer = true; if (this.sas === 'guide') this.sas = 'hold'; const s = this.stick;
      if (this.sas === 'off') { const a = Math.min(max, 2.2) * .8; return out.set(s.x * a, s.y * a * 1.5, s.z * a); }   // 沒開 SAS：直接出力，放手還會繼續轉
      const r = Math.min(.8, Math.max(.12, Math.sqrt(max) * .6)); out.set(s.x * r, s.y * r * 1.5, s.z * r).sub(this.w).multiplyScalar(5);
    } else {
      if (this.wasSteer) { this.wasSteer = false; this.settle = true; }
      if (this.sas === 'off') { this.settle = false; return out.set(0, 0, 0); }
      const k = Math.min(3, max * 6);
      if (this.sas === 'hold' && this.settle) {       // 放手後先停住旋轉，再鎖定停下來的方向
        this.holdQ.copy(this.q); if (this.w.length() < .015) this.settle = false; out.copy(this.w).multiplyScalar(-Math.max(2.5, k * 1.6)); out.x -= this.bias.x; out.z -= this.bias.z; return out.set(cl(out.x, -max, max), cl(out.y, -max * 3, max * 3), cl(out.z, -max, max));
      }
      if (this.sas === 'hold') {
        q1.copy(this.q).invert().multiply(this.holdQ); const s = q1.w < 0 ? -2 : 2;
        out.set(q1.x * s, q1.y * s, q1.z * s);
      } else {
        if (!this.sasDir(t1)) return out.copy(this.w).multiplyScalar(-2);
        t1.applyQuaternion(q1.copy(this.q).invert());
        out.crossVectors(Y, t1); const s = out.length(), a = Math.atan2(s, t1.y);
        if (s > 1e-6) out.multiplyScalar(a / s); else if (t1.y < 0) out.set(1, 0, 0); else out.set(0, 0, 0);
      }
      // 期望角速度受煞車距離限制，避免大角度甩過頭
      const a = out.length(); if (a > 1e-7) out.multiplyScalar(Math.min(k * 0.5, Math.sqrt(0.9 * max / a), c.rate * 1.6 / a));
      out.sub(this.w).multiplyScalar(k * 1.6);
    }
    out.x -= this.bias.x; out.z -= this.bias.z;            // 抵銷偏心推力，抵不掉就會翻
    return out.set(cl(out.x, -max, max), cl(out.y, -max * 3, max * 3), cl(out.z, -max, max));
  }

  private step(dt: number) {
    const A = this.agg, h = this.alt; this.wheelT += dt; const rho = this.density(h), pr = this.pressure(h), R = this.r.length(), F = new Vector3(), tq = new Vector3(), com = this.com, f = new Vector3(), rel = new Vector3();
    const push = (p: Vector3) => { F.add(f); tq.add(t1.copy(p).sub(com).cross(f)); };           // 全部用機體座標
    // 推力：每具引擎沿自己的方向出力、各自耗油，裝歪或不對稱就會產生力矩
    this.thrustNow = 0; let gim = 0, burned = false, had = false;
    for (const e of A.engines) {
      if (!this.lit.has(e.u) || e.blocked || !this.hasFuel(e)) continue; const d = e.i.def, en = d.engine!, k = (d.solid ? 1 : this.throttle) * (e.i.node.tl ?? 1); had = true; if (k <= 0) continue; const br = this.breath(d); if (en.ec) this.charge = Math.max(0, this.charge - en.ec * k * dt);
      const flow = br * en.thrust * k / (en.ispVac * G0) * dt, T = br * en.thrust * k * Math.max(.02, en.ispVac + (en.ispSl - en.ispVac) * pr) / en.ispVac; burned = true;
      if (d.solid) this.solid.set(e.u, Math.max(0, this.solid.get(e.u)! - flow / Math.max(1, A.engines.filter(q => q.u === e.u).length))); else if (!en.rotor) { const g = this.source(e.i.group); this.fuel[g] = Math.max(0, this.fuel[g] - flow); }
      this.thrustNow += T; f.copy(e.i.ax).multiplyScalar(T); push(t2.set(e.i.x, e.i.y, e.i.z)); gim += T * en.gimbal * Math.abs(e.i.y - com.y);
    }
    if (burned && A.engines.some(e => e.i.def.engine!.helio && this.lit.has(e.u)) && this.density() <= 0) this.feats.add('helio');
    if (burned && !this.body.home && A.engines.some(e => e.i.def.engine!.rotor && this.lit.has(e.u)) && this.airborne > 3) this.feats.add('rotor:far');
    if (burned) { this.balance(); if (had && !A.engines.some(e => this.lit.has(e.u) && !e.blocked && this.hasFuel(e))) this.events.push('burnout'); }
    this.mul(this.Ji, this.bias.copy(tq)); const m = this.mass;
    if (this.node && this.thrustNow > 0) { const n = this.node, a = this.thrustNow / m; if (!n.rem && this.t > n.t - Math.hypot(n.pro, n.nor, n.rad) / a - 30) n.rem = this.nodeVec(new Vector3()); n.rem?.addScaledVector(t1.copy(F).applyQuaternion(this.q), -dt / m); }
    // 空氣動力：逐零件算，離重心遠的零件會自然產生阻尼
    const inv = q1.copy(this.q).invert(), air = this.aerVel(new Vector3()).applyQuaternion(inv), V = air.length(); this.mach = V / (this.body.sound ?? 320); if (this.mach > 1 && this.body.home && this.phase === 'fly') this.feats.add('mach1'); this.qdyn = .5 * rho * V * V; this.flux = 0; this.maxPitch = A.torque * (!this.plane && this.alt < 9000 && this.v.dot(this.r) < 0 && staffed(this, 'pilot') && this.radar() < 1500 ? 1.3 : 1) + gim;   /* 機長在快落地時幫忙穩住船身 */
    for (const c of A.ctrl) this.maxPitch += this.qdyn * c.s * Math.abs(c.c.y - com.y);
    let lifts = 0, drogs = 0; for (const i of A.insts) { if (i.def.lift) lifts++; if (i.def.drogue && this.chutes.has(i.u)) drogs++; }   // 阻力上限由所有傘（氣球）一起分，數量再多也不會一步煞過頭
    if (this.fillK > 0) for (const i of A.insts) if (i.def.lift) {      // 氣球：排開多少空氣就有多少浮力，大氣外沒有作用
      const vq = i.def.lift * this.fillK, up = t3.copy(this.r).normalize().applyQuaternion(inv); f.copy(up).multiplyScalar(rho * vq * this.body.mu / (R * R)); if (V > .01) f.addScaledVector(air, -Math.min(.5 * rho * V * 30 * this.fillK, .3 * m / dt / lifts)); push(t2.copy(i.ax).multiplyScalar(i.def.h).add(t3.set(i.x, i.y, i.z))); this.w.multiplyScalar(1 / (1 + .8 * this.fillK * dt));
    }
    if (this.fillK > 0 && A.insts.some(i => i.def.lift)) { if (this.radar() > 5000 && Math.abs(this.v.dot(this.r) / R) < 12 && A.insts.some(i => i.def.sci)) { if ((this.floatT += dt) > 60) this.feats.add('float'); } else this.floatT = 0; }   // 整艘船只計一次，儀器要還在船上
    if (rho > 0 && V > .1) {
      const wave = 1 + .9 * Math.exp(-(((this.mach - 1.05) / .28) ** 2)), kq = .5 * rho;
      for (const a of A.aero) {
        rel.copy(a.c).sub(com); const vp = t3.copy(this.w).cross(rel).add(air), W = vp.length(), va = vp.dot(a.i.ax);
        f.copy(a.i.ax).multiplyScalar(-kq * W * va * (va > 0 ? a.f : a.b) * wave); if (a.i.def.brake && this.brakes) f.addScaledVector(vp, -kq * W * a.i.def.brake); if (a.lat) { f.addScaledVector(vp, -kq * W * a.lat).addScaledVector(a.i.ax, kq * W * a.lat * va); }
        if (a.n) { const vn = vp.dot(a.n), s = Math.abs(vn) / (W + .01); f.addScaledVector(a.n, -kq * W * vn * a.i.def.fin! * 3 * (s < .3 ? 1 : Math.max(.42, 1 - (s - .3) * 1.6))); }   // 尾翼攻角太大會失速
        push(a.c);
      }
      if (this.drogue > 0) for (const i of A.insts) if (i.def.drogue && this.chutes.has(i.u)) { f.copy(air).multiplyScalar(-Math.min(kq * V * i.def.drogue * this.drogue, .3 * m / dt / drogs)); push(t2.copy(i.ax).multiplyScalar(i.def.h).add(t3.set(i.x, i.y, i.z))); }
      if (this.chuteFill > 0) {
        const dir = this.canD.clone().applyQuaternion(inv), vn = Math.max(0, -air.dot(dir)), kd = Math.min(kq * vn * vn * this.chuteFill ** 2, .4 * m * vn / dt / Math.max(1, this.cda())); for (const i of A.insts) if (i.def.chute && this.chutes.has(i.u)) { f.copy(dir).multiplyScalar(kd * i.def.chute); push(t2.copy(i.ax).multiplyScalar(i.def.h).add(t3.set(i.x, i.y, i.z))); }
        this.w.multiplyScalar(1 / (1 + .5 * Math.min(1, this.chuteFill * 3) * dt));
      }
      const sin = Math.sqrt(Math.max(0, 1 - (air.y / V) ** 2)); this.heat(dt, rho, V, air); if (this.phase !== 'fly' || this.agg !== A) return;   /* 有零件燒掉了：質量和外形都變了，下一步再用新的算 */
      if (this.deployed && this.qdyn > (this.hasLift ? 2600 : 1800)) { this.deployed = false; const P = A.insts.filter(i => i.def.track && !A.covered.has(i.k)); if (P.length) { this.lose(P, false, ''); this.events.push('panels'); return; } }
      if (this.agg === A && this.qdyn * sin > 16_000 && A.insts.length > 3 && -A.minY > 5) { const j = this.weakest(); if (j) { this.lose([j], false, `在 ${V.toFixed(0)} m/s 下橫著飛，船身被氣流折斷了。加尾翼、把重心往上移，或在低空轉彎慢一點。`); return; } }
    } else { for (const i of A.insts) this.temp[i.k] += (290 - this.temp[i.k]) * dt / 30; this.shield += (290 - this.shield) * dt / 40; }
    if (this.rcsOn && this.mono > 0 && this.rcsF) {
      const use = this.trans.length(); if (use) { F.addScaledVector(this.trans, Math.min(this.rcsF, 6000) * 2 / Math.max(1, use)); this.mono = Math.max(0, this.mono - this.rcsF * .0006 * dt * Math.min(1, use)); }
      this.maxPitch += this.rcsF * Math.max(1, A.size * .5); this.mono = Math.max(0, this.mono - this.rcsF * .0004 * dt * Math.min(1, this.draw)); if (use || this.draw > .01) this.balance();
    }
    if (this.plane) this.mul(this.Ji, this.bias.copy(tq));     // 飛機的電腦會一併配平氣動力矩，才抬得起機頭
    this.g = F.length() / m / G0;
    // 減速傘：很快、很高就能張開
    const drag = A.insts.some(i => i.def.drogue && this.chutes.has(i.u)); if (drag && V < 700 && rho > .008 && this.airborne > .3) { if (!this.drogue) this.events.push('chute'); this.drogue = Math.min(1, Math.max(.05, this.drogue) + dt * .7); } else if (this.drogue && (!drag || this.airborne < .3)) this.drogue = 0;
    // 降落傘
    if (this.chute === 'armed' && !(this.deployed && this.hasLift) && rho > .018 && V < CHUTE.vSafe && this.radar() < CHUTE.openAlt) { this.chute = 'open'; this.chuteT = 0; this.fillV = 0; this.fullOpen = false; this.canV.set(0, 0, 0); this.aerVel(this.canD).normalize().negate(); this.events.push('chute'); this.feats.add('chuted'); }
    if (this.chute === 'open') this.canopy(dt, V); else if (this.chute === 'down') this.chuteFill = Math.max(0, this.chuteFill - dt * 1.2);
    // 積分
    F.applyQuaternion(this.q).divideScalar(m).addScaledVector(this.r, -this.body.mu / R ** 3);
    this.r.addScaledVector(this.v, dt).addScaledVector(F, dt * dt / 2); this.v.addScaledVector(F, dt); if (this.fillK > .5) { if (this.sailA) this.sailing(dt); this.wiring(dt); }   // 不快轉時光帆和導電纜一樣有作用
    const ctl = this.control(new Vector3(), dt), lim = Math.max(1e-6, this.maxPitch / this.It); this.draw = ctl.length() / lim; this.swivel.set(cl(ctl.x / lim, -1, 1), 0, cl(ctl.z / lim, -1, 1));
    tq.sub(t1.copy(this.w).cross(this.mul(this.J, t2.copy(this.w)))); this.mul(this.Ji, tq); this.w.addScaledVector(tq, dt).addScaledVector(ctl, dt);
    this.spin(dt); this.t += dt; if (this.t > this.psT + .5 || this.thrustNow > 0 && this.t > this.psT + .1) this.ps = null; this.hop();
  }
  /** 開傘：先拉直傘繩，縮口半開減速，低空再全開。充氣會衝過頭再彈回來，傘在氣流裡慢慢打轉擺動 */
  private canopy(dt: number, V: number) {
    const T = this.chuteT += dt, full = this.radar() < CHUTE.fullAlt, goal = T < 1 ? .03 : full ? 1 : .2, w = goal > .5 ? 1.7 : 2.4;
    if (goal > .5 && !this.fullOpen) { this.fullOpen = true; this.events.push('chuteFull'); } this.fillV += (w * w * (goal - this.chuteFill) - 1.05 * w * this.fillV) * dt; this.chuteFill = Math.max(0, this.chuteFill + this.fillV * dt);
    const to = this.aerVel(t1).normalize().negate(), side = t2.crossVectors(to, Y).normalize(), k = .075 * Math.min(1, this.chuteFill * 2.5); to.addScaledVector(side, k * Math.sin(T * .83) + k * .5 * Math.sin(T * 1.9 + 1)).addScaledVector(t3.crossVectors(to, side), k * Math.cos(T * .71 + .6)).normalize();
    this.canV.addScaledVector(to.sub(this.canD), 11 * dt).multiplyScalar(1 - 3.4 * dt); this.canD.addScaledVector(this.canV, dt).normalize();
    if (this.airborne < .3) { this.chute = 'down'; return; } if (V > CHUTE.vRip) { this.chute = 'gone'; this.chuteFill = 0; for (const i of this.agg.insts) if (i.def.chute) this.chutes.delete(i.u); this.events.push('chuteRip'); }
  }
  /** 被折斷時從哪裡斷：離重心最近的分離環，沒有就挑最近的接點 */
  private weakest() { let best: Inst | null = null, s = 1e9; for (const i of this.agg.insts) if (i.parent && i.node.at !== 'side') { const d = Math.abs(i.c.y - this.com.y) * (i.def.dec ? .4 : 1); if (d < s) { s = d; best = i; } } return best; }
  private spin(dt: number) { const a = this.w.length(); if (a > 25) this.w.multiplyScalar(25 / a); if (a > 1e-9) this.q.multiply(q1.setFromAxisAngle(t1.copy(this.w).divideScalar(a), a * dt)).normalize(); }
  /** 逐零件加熱：躲在別的零件後面就安全，迎風的會先燒掉 */
  private heat(dt: number, rho: number, V: number, air: Vector3) {
    this.flux = Math.sqrt(rho) * V ** 3; const I = this.agg.insts, d = t2.copy(air).divideScalar(V);
    if (this.flux < 2e6 && this.hull < 330) { for (const i of I) this.temp[i.k] += (290 - this.temp[i.k]) * dt / 30; this.shield += (290 - this.shield) * dt / 20; return; }
    if (this.expoN-- <= 0) { this.expoN = 10; for (const i of I) { if (this.agg.covered.has(i.k)) { this.expo[i.k] = .1; continue; } const p = i.c.dot(d), R = Math.max(i.r0, i.r1); let e = i.def.fair && !this.open.has(i.u) ? .55 : 1; for (const j of I) { if (j === i) continue; const pj = j.c.dot(d), Rj = Math.max(j.r0, j.r1), face = j.def.shield && j.ax.dot(d) < -.7 ? 1.6 : 1; if (pj > p + .05 && Rj * face >= R * .75 && t4.copy(j.c).sub(i.c).addScaledVector(d, p - pj).length() < Rj * face) { e = Math.min(e, face > 1 ? .14 : .3); if (e <= .14) break; } } if (e === 1) { const a = i.ax.dot(d); if (i.def.shield && a < -.7) e = .24; else if (a > .85 && (i.def.cdTop ?? 1) < .5) e = .72; } this.expo[i.k] = e; } }
    const Teq = .0112 * this.flux ** .6, burn: Inst[] = []; let sh = false;
    for (const i of I) { const e = this.expo[i.k]; if (e === .24) sh = true; this.temp[i.k] += (290 + Teq * e - this.temp[i.k]) * dt / 6; if (this.temp[i.k] > heatMax(i.def)) burn.push(i); }
    this.shield += (290 + (sh ? Teq : Teq * .4) - this.shield) * dt / 5; if (!burn.length) return;
    if (burn.includes(this.cmd)) this.die('burnup', this.agg.engines.length && this.v.dot(this.r) > 0 ? '在低空飛得太快，船艙過熱。收一點油門，早點把速度留到高空再加。' : this.agg.engines.length && this.maxAlt > ATMO.top ? '重返大氣時還掛著推進節，船艙過熱解體。下次先分離，再用隔熱盾朝前。' : !this.L.insts.some(i => i.def.shield) ? '這艘船沒有隔熱盾，過熱解體了。' : this.agg.engines.length ? '在低空飛得太快，船艙過熱。早點把速度留到高空再加。' : '隔熱盾沒有朝向前進方向，船艙過熱解體。重返時請用「逆行」姿態。');
    else this.lose(burn, true, '');
  }
  die(e: SimEvent, why: string) { if (this.phase === 'dead') return; this.phase = 'dead'; this.cause = this.mishap || why; this.thrustNow = 0; this.events.push(e); }

  /** 碰撞：每個零件的外形頂點對地面，撞太快的零件會爆，其餘用衝量解彈跳、摩擦、翻倒 */
  private previousSite=new Vector3()
  private previousAxes=new Quaternion()
  private contact(dt: number,previous:string) {
    this.airborne += dt; const alt = this.alt, S = this.agg.size, B = this.body; if (alt > (B.gas ? Math.max(90_000, B.radius * .005) : 9000 + S + (B.home ? 0 : 4000))) return; const dir = this.toFixed(this.r, new Vector3()).normalize(), e0 = dir.dot(SITE.east) * this.body.radius, n0 = dir.y * this.body.radius, pad = B.home && dir.dot(SITE.up) > 0 && Math.abs(e0) < 23 && Math.abs(n0) < 23;
    const dk = B.home ? deckAt(dir) : null, gh = pad ? SITE.ground + .55 : dk ?? B.height(dir), wet = B.sea && gh < 0, g0 = B.sea ? Math.max(0, gh) : gh; if (B.gas) { if (alt < B.radius * .004 || this.pressure() > 14) this.die('breakup', B.parent ? `${B.name}沒有地面，只有越來越濃的雲。船被氣壓壓扁了。` : '離太陽太近，船熔化了。'); return; } const RQ = new Quaternion().setFromAxisAngle(Y, -this.spinAngle), at = this.toFixed(this.r, new Vector3()), travel=previous===B.id?at.distanceTo(this.previousSite):0,rocks = solidsNear(B.id, at, S + 2+travel); if (alt - g0 > S + 1 && !rocks.length) return;
    if (B.lava !== undefined && gh < B.lava + 4 && alt - g0 < S * .5 + 2) return this.die('burnup', '降落在岩漿湖上，船底一秒就熔穿了。下次挑顏色淺、沒有紅光的地方。');
    const up = this.up(new Vector3()), n = up.clone(), inv = new Quaternion().copy(this.q).invert();
    if (!wet && !pad && dk === null) { const E = new Vector3(0, 1, 0).cross(dir).normalize(), N = dir.clone().cross(E), k = 2, s = (a: Vector3) => (B.height(a.multiplyScalar(k / this.body.radius).add(dir).normalize()) - gh) / k; n.copy(dir).addScaledVector(E, -s(E.clone())).addScaledVector(N, -s(N.clone())).normalize(); this.toInertial(n, n); }
    const nb = n.clone().applyQuaternion(inv), h0 = (alt - g0) * n.dot(up), vb = this.airVel(new Vector3()).applyQuaternion(inv), com = this.com, w = this.w;
    if (wet) { this.float(dt, up.clone().applyQuaternion(inv), vb, gh); if (!rocks.length || this.phase !== 'fly') return; vb.copy(this.airVel(t1)).applyQuaternion(inv); }
    const bagV = this.gear ? Math.max(0, ...this.agg.insts.map(i => i.def.bag ?? 0)) : 0, spike = this.agg.insts.some(i => i.def.pen) && vb.dot(nb) < -8 && nb.y > .75, penV = spike ? 140 : 0;
    const hit: { i: Inst; r: Vector3; nn: Vector3; pen: number; ln: number; lt: Vector3; kn: number; v0: number; wh?: Wheel; f?: Vector3; s?: Vector3; kf?: number; ks?: number; lf?: number; ls?: number }[] = [], bad = new Map<Inst, number>(), vp = new Vector3();
    const wh = this.agg.wheels; for (const p of wet ? [] : [...this.agg.pts, ...wh.map(x => { const k = x.ax.dot(nb), e = t2.copy(nb).addScaledVector(x.ax, -k); return { i: x.i, p: x.c.clone().addScaledVector(e.lengthSq() > .02 ? e.normalize() : nb, -x.r), wh: x }; })] as { i: Inst; p: Vector3; wh?: Wheel }[]) { if (p.i.def.roll && !p.wh && (this.gear || !p.i.def.roll.air)) continue; const r = t1.copy(p.p).sub(com), d = h0 + r.dot(nb); if (d > 0) continue; vp.copy(w).cross(r).add(vb); const vn = vp.dot(nb), sp = vn < 0 ? Math.hypot(vn, .4 * (p.wh ? vp.dot(p.wh.ax) : Math.sqrt(Math.max(0, vp.lengthSq() - vn * vn)))) : 0; if (sp > Math.max(p.i.def.tol ?? 6, bagV, penV)) bad.set(p.i, Math.max(bad.get(p.i) ?? 0, sp)); hit.push({ i: p.i, r: r.clone(), nn: nb, pen: -d, ln: 0, lt: new Vector3(), kn: 0, v0: vn, wh: p.wh }); }
    // 岩石：除了外形頂點，長零件的腰部也要量，才不會讓尖石從側面穿進來
    let rn: Vector3 | null = null; if (rocks.length) { const boxes=travel>.04?rocks.filter(x=>x.key.startsWith('station:')):[],prev=new Vector3(); const toF = RQ.multiply(this.q), back = toF.clone().invert(), W = new Vector3(), list = this.agg.pts.map(p => ({ i: p.i, p: p.p, R: .02 })); for (const i of this.agg.insts) if (i.def.h > .9 && !i.def.side) for (let y = .5; y < i.def.h; y += .7) for (let k = 0; k < 8; k++) { const a = k * Math.PI / 4, R = i.r0 + (i.r1 - i.r0) * y / i.def.h; list.push({ i, p: new Vector3(Math.sin(a) * R, y, Math.cos(a) * R).applyQuaternion(i.q).add(t2.set(i.x, i.y, i.z)), R: .02 }); } for (const x of wh) list.push({ i: x.i, p: x.c, R: x.r });   /* 只有輪心用整個輪半徑；收起來的起落輪不在 wheels 裡 */
      for (const p of list) { const r = p.p.clone().sub(com), point=W.copy(r).applyQuaternion(toF).add(at),k = (boxes.length?sweepStation(boxes,prev.copy(r).applyQuaternion(this.previousAxes).add(this.previousSite),point,p.R):null)??touch(rocks,point,p.R); if (!k) continue; const nn = k.n.applyQuaternion(back), vr = new Vector3().copy(w).cross(r).add(vb), vn = vr.dot(nn), sp = vn < 0 ? Math.hypot(vn, .3 * Math.sqrt(Math.max(0, vr.lengthSq() - vn * vn))) : 0; if (sp > Math.max(p.i.def.tol ?? 6, bagV, penV)) { bad.set(p.i, Math.max(bad.get(p.i) ?? 0, sp)); rn = nn; } hit.push({ i: p.i, r, nn, pen: Math.min(.4, k.pen), ln: 0, lt: new Vector3(), kn: 0, v0: vn }); } }
    if (!hit.length) return; if (this.airborne > 1) { this.touchSpeed = vb.length(); this.touchGround = gh; } this.airborne = 0;
    if (bad.size) return rn ? this.smash(bad, rn.clone().applyQuaternion(this.q), vb.dot(rn), false, true) : this.smash(bad, n, vb.dot(nb), false);
    if (spike) { this.stuck = true; this.feats.add('pen'); } if (this.stuck && this.thrustNow <= 0) { w.set(0, 0, 0); this.v.set(this.body.spin * this.r.z, 0, -this.body.spin * this.r.x); return this.rest(dt, true, 'landed'); } this.stuck = false;   // 尖錐扎進地裡，一下就停住
    if (this.thrustNow <= 0 && this.body.g < 2.5 && this.agg.insts.some(i => i.def.anchor)) { vb.multiplyScalar(Math.max(0, 1 - 9 * dt)); w.multiplyScalar(Math.max(0, 1 - 7 * dt)); vb.addScaledVector(nb, -.25 * dt); this.feats.add('anchor'); }
    hit.sort((a, b) => b.pen - a.pen); hit.length = Math.min(hit.length, 14); const im = 1 / this.mass, K = (r: Vector3, d: Vector3) => im + this.mul(this.Ji, t2.copy(r).cross(d)).cross(r).dot(d), J = new Vector3(), imp = (r: Vector3) => { vb.addScaledVector(J, im); w.add(this.mul(this.Ji, t2.copy(r).cross(J))); };
    for (const c of hit) c.kn = 1 / K(c.r, c.nn);
    // 輪子：沿滾動方向由馬達或煞車出力，側向抓地
    const go = this.powered ? this.drive.fwd : 0, D = this.drive; if (hit.some(c => c.wh)) {
      this.wheelT = 0; this.gn.copy(nb); this.rollV = vb.dot(t3.crossVectors(nb, this.axB).normalize()) * (t3.dot(this.fwdB) + t3.y * 2 < 0 ? -1 : 1); const lim = .55 / (1 + Math.abs(this.rollV) / 7); this.steerA += (cl(D.turn, -1, 1) * lim - this.steerA) * Math.min(1, dt * 5);
      for (const c of hit) if (c.wh) { const f = new Vector3().crossVectors(nb, c.wh.ax).normalize(); if (f.dot(this.fwdB) + f.y * 2 < 0) f.negate(); if (c.wh.front > 0) f.applyAxisAngle(nb, -this.steerA); c.f = f; c.s = new Vector3().crossVectors(nb, f); c.kf = 1 / K(c.r, f); c.ks = 1 / K(c.r, c.s); c.lf = c.ls = 0; }
    }
    for (let it = 0; it < 10; it++) for (const c of hit) {
      vp.copy(w).cross(c.r).add(vb); const vn = vp.dot(c.nn), want = Math.max(c.v0 < -2 ? -c.v0 * (bagV ? .42 : .08) : 0, Math.min(1.5, Math.max(0, c.pen - .015) * 6)), l = Math.max(0, c.ln + (want - vn) * c.kn); J.copy(c.nn).multiplyScalar(l - c.ln); c.ln = l; imp(c.r);
      if (c.wh) {
        const mx = c.ln * .85, R = c.wh.i.def.roll!; vp.copy(w).cross(c.r).add(vb); const a = cl(c.ls! - vp.dot(c.s!) * c.ks!, -mx, mx); J.copy(c.s!).multiplyScalar(a - c.ls!); c.ls = a; imp(c.r);
        const slow = Math.abs(this.rollV) < .35, cap = Math.min(mx, go && !D.brake ? R.f * dt : c.ln * (c.wh.i.def.roll!.air ? D.brake ? .6 : .012 : D.brake || slow || this.agg.engines.length ? .8 : .22)), u = go && !D.brake ? go * R.v : 0; vp.copy(w).cross(c.r).add(vb); const b = cl(c.lf! + (u - vp.dot(c.f!)) * c.kf!, -cap, cap); J.copy(c.f!).multiplyScalar(b - c.lf!); c.lf = b; imp(c.r); continue;
      }
      vp.copy(w).cross(c.r).add(vb); vp.addScaledVector(c.nn, -vp.dot(c.nn)); const s = vp.length(); if (s < 1e-6) continue; const kt = K(c.r, t3.copy(vp).divideScalar(s)), lt = c.lt.clone().addScaledVector(vp, -1 / kt), L = lt.length(), mx = c.ln * .75; if (L > mx) lt.multiplyScalar(mx / L); J.copy(lt).sub(c.lt); c.lt.copy(lt); imp(c.r);
    }
    w.multiplyScalar(1 - Math.min(.5, .6 * dt)); this.v.copy(vb.applyQuaternion(this.q)).add(t1.set(this.body.spin * this.r.z, 0, -this.body.spin * this.r.x));
    this.rest(dt, vb.length() < .12 && w.length() < .05 || this.thrustNow <= 0 && vb.length() < .4 && w.length() < .16 && (this.lull += dt) > 4, 'landed'); if (vb.length() > .5) this.lull = 0;
  }
  /** 撞擊太快的零件爆開，並替後面的零件吸掉一點速度 */
  private smash(bad: Map<Inst, number>, n: Vector3, vn: number, wet: boolean, rock = false) {
    const top = Math.max(...bad.values()), V = Math.max(top, this.touchSpeed), where = rock ? '岩石' : wet ? '海面' : '地面'; let lost = 0; for (const i of bad.keys()) lost += this.massOf(i);
    if (bad.has(this.cmd)) { const tilt = Math.acos(cl(this.nose(t1).dot(this.up(t2)), -1, 1)) * 57.3; return this.die('crash', rock ? `以 ${top.toFixed(0)} m/s 撞上岩石。降落前先看清楚下方，挑一塊空曠的地方。` : this.touchSpeed < 9 && tilt > 40 ? `著陸後翻倒，船艙以 ${top.toFixed(0)} m/s 撞上${where}。` : this.chuteFill > 0 || this.agg.insts.length < 5 || !this.agg.engines.length ? `以 ${V.toFixed(0)} m/s 撞上${where}，太快了。${!this.body.atm ? `${this.body.name}沒有空氣，只能靠引擎減速，早一點開始煞車。` : this.chuteFill > .95 ? '降落傘不夠大，多裝幾個。' : this.chuteFill > 0 ? '降落傘還沒完全張開。' : this.L.insts.some(i => i.def.chute) ? '降落傘沒有打開。' : '這艘船沒有降落傘。'}` : `撞上${where}，速度 ${V.toFixed(0)} m/s。著陸前先分離推進節，或用引擎減速。`); }
    this.v.addScaledVector(n, Math.min(1, lost / this.mass * .8) * Math.max(0, -vn)); this.lose([...bad.keys()], true, '');
  }
  /** 水面：浮力與水阻，逐零件算 */
  private float(dt: number, ub: Vector3, vb: Vector3, gh: number) {
    const alt = this.alt, com = this.com, w = this.w, bad = new Map<Inst, number>(), F = new Vector3(), tq = new Vector3(), f = new Vector3(), W: { i: Inst; k: number; r: Vector3; v: Vector3 }[] = []; let C = 0, B = 0;
    for (const i of this.agg.insts) { const r = i.c.clone().sub(com), e = Math.max(.3, Math.abs(i.ax.dot(ub)) * i.def.h / 2 + Math.max(i.r0, i.r1) * .8), k = cl(.5 - (alt + r.dot(ub)) / (2 * e), 0, 1); if (k <= 0) continue; const v = new Vector3().copy(w).cross(r).add(vb), vn = -v.dot(ub); if (vn > (i.def.tol ?? 6) + 4) bad.set(i, vn); const V = vol(i) * k; W.push({ i, k: V, r, v }); C += V * 1500; B += V * 6000; }
    if (!W.length) return; if (this.airborne > 1) { this.touchSpeed = vb.length(); this.touchGround = gh; } this.airborne = 0; if (bad.size) return this.smash(bad, this.up(new Vector3()), vb.dot(ub), true);
    const kc = Math.min(1, .35 * this.mass / dt / C), kb = Math.min(1, this.mass * 40 / B); for (const c of W) { f.copy(ub).multiplyScalar(c.k * 6000 * kb).addScaledVector(c.v, -c.k * 1500 * kc); F.add(f); tq.add(t1.copy(c.r).cross(f)); }
    this.v.addScaledVector(F.applyQuaternion(this.q), dt / this.mass); w.add(this.mul(this.Ji, tq).multiplyScalar(dt)).multiplyScalar(1 / (1 + 1.6 * dt)); this.rest(dt, vb.length() < .8 && w.length() < .25, 'splashed');
  }
  private rest(dt: number, quiet: boolean, to: 'landed' | 'splashed') {
    this.still = quiet && (!this.steering || this.rolling) && !this.drive.fwd && this.thrustNow <= 0 ? this.still + dt : 0; if (this.still < 1) return; this.phase = to; this.still = 0; this.still0 = 0; this.settleHere(); if (this.chute === 'open') this.chute = 'down'; this.chuteFill = 0; this.thrustNow = 0; if (!this.body.home) { this.feats.add('land'); this.feats.add('land:' + this.body.id); this.orbited = false; this.swept = 0; } this.ps = null; this.events.push(to === 'landed' ? 'touch' : 'splash');
  }
  /** 離托臂塔的抱持點多遠：水平距離、底部比抱持高度高多少。太遠就回傳 null */
  toArms(): { d: number; h: number } | null { if (!arms.on || !this.body.home || this.alt > 9000) return null; const n = this.toFixed(this.r, t1).normalize(), c = n.dot(SITE.up); if (c < .9999) return null; return { d: Math.hypot(n.dot(SITE.east) / c * HOMEB.radius - ARMS.e, n.dot(SITE.north) / c * HOMEB.radius - ARMS.n), h: this.radar() - arms.perch }; }
  /** 兩支臂合攏：夠正、夠慢、剛好在中間才抱得住 */
  private caught() { if (this.zone !== ZONE_ARMS && this.aero.insts.some(i => i.def.leg || i.def.lift || i.def.chute)) return false; const q = this.toArms(); if (!q || q.d > 3.2 || q.h > .9 || q.h < -4) return false; const v = this.airVel(), u = this.up(t2), vs = v.dot(u); if (vs > .3 || vs < -4.5 || Math.sqrt(Math.max(0, v.lengthSq() - vs * vs)) > 2.4 || this.nose().dot(u) < .985) return false; this.throttle = 0; this.thrustNow = 0; this.w.set(0, 0, 0); this.q.premultiply(q1.setFromUnitVectors(this.nose().clone(), this.up(t2))); this.phase = 'landed'; this.still = this.still0 = 0; this.settleHere(); this.feats.add('caught'); this.events.push('touch'); return true; }
  private settleHere() { this.toFixed(this.r, this.restDir).normalize(); this.restR = this.r.length(); this.restQ.setFromAxisAngle(Y, -this.spinAngle).multiply(this.q); }
  /** 快速存檔：把會變的狀態全部複製出來 */
  snap() { const o: Record<string, unknown> = { stagesNow: clone(this.design.stages) }; for (const [k, v] of Object.entries(this)) { if (['design', 'L', 'agg', 'sun', 'events', 'drops', 'blasts', 'steer', 'drive', 'forks', 'cmd', 'ps', 'mate', 'rope'].includes(k)) continue; o[k] = k === 'node' ? v && { ...(v as Burn), rem: (v as Burn).rem?.clone() ?? null } : DEEP.has(k) ? v && clone(v) : v instanceof Vector3 || v instanceof Quaternion ? v.clone() : v instanceof Map ? new Map(v) : v instanceof Set ? new Set(v) : Array.isArray(v) ? [...v] : v; } return o; }
  restore(o: Record<string, unknown>) { const me = this as unknown as Record<string, unknown>; for (const [k, v] of Object.entries(o)) { if (k === 'stagesNow') { this.design.stages = clone(v as number[][]); this.sane(); continue; } const t = me[k]; if (v == null) me[k] = v; else if (DEEP.has(k)) me[k] = clone(v); else if (LOOSE.has(k)) me[k] = (v as Vector3).clone(); else if (t instanceof Vector3) t.copy(v as Vector3); else if (t instanceof Quaternion) t.copy(v as Quaternion); else if (k === 'node') me[k] = v && { ...(v as Burn), rem: (v as Burn).rem?.clone() ?? null }; else me[k] = v instanceof Map ? new Map(v) : v instanceof Set ? new Set(v) : Array.isArray(v) ? [...v] : v; } if(o.fieldLoads&&o.fieldLoadVersion!==2){const old=this.fieldLoads;this.fieldLoads={};const used=new Set<number>();for(const i of this.L.insts)if(!this.gone[i.k]&&i.def.id==='fieldPod'&&old[i.u]&&!used.has(i.u)){this.fieldLoads[i.k]=clone(old[i.u]);used.add(i.u);}this.fieldLoadVersion=2;} this.ps = null; this.rebuild(); sunFrom(this.body, this.r, this.t, this.sun); }
  /** 可以用解析軌道快轉嗎？ */
  get canRail() { return this.phase === 'fly' && !this.rope && this.alt > this.body.railAlt && this.thrustNow === 0 && !this.solidBurning && (this.throttle === 0 || this.maxThrust() <= 0) && !(this.rcsOn && this.mono > 0 && this.trans.lengthSq() > 1e-6); }

  /** 快轉時一步最多能跨多久，才不會跳過引力圈或大氣 */
  private leap() {
    const b = this.body, V = this.v.length(), R = this.r.length(), h = Math.max(0, R - b.radius - b.railAlt); let d = 2 * h / (V + Math.sqrt(V * V + 2 * b.mu / (b.radius * b.radius) * h) || 1);   /* 重力會讓它越掉越快 */ if (b.parent) d = Math.min(d, Math.max(0, b.soi - R) / V); for (const c of b.kids) d = Math.min(d, Math.max(0, this.r.distanceTo(c.rel(this.t, t1)) - c.soi) / (V + c.a * c.n));
    return Math.min(20_000, Math.max(1, Math.min(d * .8, .08 * R / (V || 1e-9))));
  }
  /** 推進 dt 秒模擬時間（已含快轉倍率） */
  /** 飛離太陽系的三個里程碑：夠快了、越過風停的地方、最後的訊號 */
  private leaving() { const F = this.feats, R = this.r.length(), hit = (k: 'escape' | 'edge' | 'echo') => { if (!F.has(k)) { F.add(k); this.events.push(k); } }; if (this.v.lengthSq() * R > 2 * SUN.mu && this.v.dot(this.r) > 0) { hit('escape'); if (R > EDGE) hit('edge'); if (R > EDGE * 1.3) hit('echo'); } }
  advance(dt: number) {
    if (this.body === SUN && this.phase === 'fly') this.leaving();
    if (this.pump) this.pumping(dt); sunFrom(this.body, this.r, this.t, this.sun);
    if (this.phase === 'dead') this.watts = 0; else if (this.phase !== 'pad') this.electric(dt);
    if (this.phase === 'dead') { this.t += dt; const a = this.body.spin * dt; this.r.applyAxisAngle(Y, a); this.q.premultiply(q1.setFromAxisAngle(Y, a)); return; }   // 殘骸留在原地，跟著地表轉
    if (this.phase === 'fly' && this.alt < 400 && this.caught()) return;
    if (this.phase === 'landed' || this.phase === 'splashed') {
      this.t += dt; this.still0 += dt; this.met += this.body.home ? 0 : dt; this.holdPad(); this.g = this.body.g / G0; this.flux = 0; for (const i of this.agg.insts) this.temp[i.k] += (290 - this.temp[i.k]) * Math.min(1, dt / 20); this.shield += (290 - this.shield) * Math.min(1, dt / 20);
      if (this.wheels > 1) { this.wheelT = 0; this.rollV = 0; } if (this.solidBurning || this.maxThrust() * this.throttle > 0 || this.wheels > 1 && this.drive.fwd && this.powered) { this.phase = 'fly'; this.still = 0; this.still0 = 0; this.airborne = 0; this.holdQ.copy(this.q); } this.buoy(); return;     // 著陸後再點火可以重新起飛
    }
    if (this.phase === 'pad') {
      this.unfold(dt); this.buoy(); this.t += dt; this.holdPad(); this.holdQ.copy(this.q); this.thrustNow = 0;
      if (this.ignited) {
        this.thrustNow = this.maxThrust(this.throttle);
        if (this.thrustNow > this.mass * G0 * 1.02) { this.phase = 'fly'; this.events.push('liftoff'); this.lastLon = Math.atan2(-this.r.z, this.r.x); }
      }
      return;
    }
    this.met += dt; this.acc += dt;
    if (this.canRail) {
      let left = this.acc; this.acc = 0; this.flux = 0; this.g = 0; this.qdyn = 0; this.swivel.set(0, 0, 0);
      while (left > 1e-9 && this.alt > this.body.railAlt) {
        const s = Math.min(left, this.leap()); this.coast(s); if (this.fillK > .5) { if (this.sailA) this.sailing(s); this.wiring(s); } this.t += s; left -= s; this.track(); if (this.hop()) { left = 0; break; }
      }
      for (const i of this.agg.insts) this.temp[i.k] += (290 - this.temp[i.k]) * Math.min(1, dt / 30); this.shield += (290 - this.shield) * Math.min(1, dt / 40);
      // 高倍率時直接擺到姿態目標
      if (dt > 0.5) { this.w.set(0, 0, 0); if (this.powered && (this.agg.torque > 0 || this.rcsOn && this.mono > 0 && this.rcsF > 0) && this.sasDir(t1)) this.q.premultiply(q1.setFromUnitVectors(this.nose(t2), t1)).normalize(); }
      else { this.bias.set(0, 0, 0); this.maxPitch = this.agg.torque + (this.rcsOn && this.mono > 0 ? this.rcsF * Math.max(1, this.agg.size * .5) : 0); const jet = this.rcsOn && this.mono > 0 && this.rcsF > 0, lim = Math.max(1e-6, this.maxPitch / this.It); let use = 0; for (let i = 0; i < 4; i++) { const c = this.control(t3, dt / 4); use += Math.min(1, c.length() / lim) / 4; this.w.addScaledVector(c, dt / 4); this.spin(dt / 4); } this.draw = use; if (jet && use > .01) { this.mono = Math.max(0, this.mono - this.rcsF * .0004 * dt * use); this.balance(); } }
      this.acc = left;
    }
    const n = Math.ceil(this.acc / 0.02 - 1e-9), H = n ? this.acc / n : 0; this.acc = 0;     // 每幀剛好走完，畫面才不會抖
    for (let i = 0; i < n && this.phase === 'fly'; i++) {
      const before=this.body.id
      this.toFixed(this.r,this.previousSite)
      this.previousAxes.setFromAxisAngle(Y,-this.spinAngle).multiply(this.q)
      this.step(H); this.track(); if (this.phase === 'fly') this.contact(H,before)
    }
  }
  /** 沒在看的載具：只走軌道或停在原地，回傳 false 表示它掉進大氣或地表了 */
  drift(dt: number) {
    sunFrom(this.body, this.r, this.t, this.sun);
    if (this.phase === 'landed' || this.phase === 'splashed') { this.t += dt; this.holdPad(); this.electric(dt); return true; }
    if (this.phase !== 'fly' || this.alt < this.body.railAlt) return false; let left = dt; while (left > 1e-9) { const s = Math.min(left, Math.max(Math.min(30, .05 * this.body.radius / Math.max(1, this.v.length())), this.leap())); this.coast(s); this.t += s; left -= s; if (this.hop()) this.orbited = false; if (this.alt < this.body.railAlt) return false; } this.g = 0; this.thrustNow = 0; this.throttle = 0; this.electric(dt); this.track(); this.events.length = 0; return true;
  }
  /** 沿軌道滑行 s 秒。一步可能超過半圈，圈數要照週期算，不能只看頭尾的經度差 */
  private coast(s: number) {
    const T = this.orbited ? this.orbit.period : 0, a = Math.atan2(-this.r.z, this.r.x), w = this.v.x * this.r.z - this.v.z * this.r.x >= 0 ? 1 : -1; propagate(this.r, this.v, this.body.mu, s);
    if (!(T > 0) || !isFinite(T)) return; const lon = Math.atan2(-this.r.z, this.r.x), P = 2 * Math.PI, n = Math.floor(s / T + 1e-9), rest = s - n * T; let d = (((lon - a) * w) % P + P) % P; if (rest < T * 1e-6 || d > P * .999 && rest < T / 2) d = 0;   // 整圈算圈數，零頭看經度走到哪
    this.swept += n * P + d; this.lastLon = lon;
  }
  private track() {
    const a = this.alt, was = this.maxAlt; this.maxAlt = Math.max(was, a); if (this.body.home && a < 70_000 && a > 50_000 && this.v.dot(this.r) < 0 && this.airVel().length() > 3000) this.feats.add('fastin'); this.maxSpeed = Math.max(this.maxSpeed, a > 36_000 ? this.v.length() : this.airVel().length()); this.maxG = Math.max(this.maxG, this.g);
    if (!this.wasSpace && this.body.home && a > ATMO.top) { this.wasSpace = true; if (was <= ATMO.top) this.events.push('space'); }   // 課程直接從軌道上開始，不算「剛離開大氣層」
    // 由慣性經度累計圈數
    const lon = Math.atan2(-this.r.z, this.r.x); let d = lon - this.lastLon; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; this.lastLon = lon;
    if (this.orbited) { this.swept += Math.abs(d); if (this.body.home) this.orbits = Math.max(this.orbits, this.swept / (2 * Math.PI)); }
    else if (a > this.body.railAlt && this.v.dot(this.r) ** 2 < this.r.lengthSq() * 4e4) { const o = this.orbit; if (o.pe - this.body.radius > this.body.low && o.e < 1 && o.ap < this.body.soi) { this.orbited = true; if (!this.body.home) this.feats.add('moonOrbit'); this.events.push('orbit'); } }
  }
}
import { Matrix4 } from 'three';
function mat(x: Vector3, y: Vector3, z: Vector3) { return new Matrix4().makeBasis(x, y, z); }

export interface StageStat { dv: number; twr: number; burn: number; mass: number; thrust: number }
/** 逐節估算 Δv（真空）與推重比；可用在設計或飛行途中的船 */
export function stats(s: Vessel): StageStat[] {
  const L = s.L, att = [...s.attached], fuel = [...s.fuel], solid = new Map(s.solid), lit = new Set(s.lit), out: StageStat[] = [], per = new Map<number, number>(); for (const i of L.insts) if (att[i.group] && !s.gone[i.k]) per.set(i.u, (per.get(i.u) ?? 0) + 1);
  
  const ok = (i: Inst) => att[i.group] && !s.gone[i.k], blocked = (i: Inst) => !!i.botBy && ok(i.botBy) && !i.def.esc;
  const shed = new Set(s.open), mass = () => { let m = 0; for (const i of L.insts) if (ok(i)) m += (i.def.fair && shed.has(i.u) ? 40 : i.def.mass) + (i.def.solid ? solid.get(i.u)! : 0) + (i.def.mono && s.capM ? s.mono * i.def.mono / s.capM : 0); fuel.forEach((f, g) => { if (att[g]) m += f; }); return m; };
  const src = (g: number): number => { for (const x of L.groups) if (x.parent === g && att[x.id] && fuel[x.id] > 1e-6 && L.insts.some(i => i.u === x.u && i.def.feed)) return src(x.id); return g; };
  const live = () => L.insts.filter(i => i.def.engine && ok(i) && lit.has(i.u) && !blocked(i) && (i.def.solid ? solid.get(i.u)! : fuel[src(i.group)]) > 1e-6);
  for (let k = s.stage - 1; k < s.stages.length; k++) {
    if (k >= s.stage) for (const u of s.stages[k]) { const i = L.insts.find(x => x.u === u)!; if (i.def.dec) for (const g of s.under(i.group)) att[g] = false; if (i.def.fair) shed.add(i.u); if (i.def.engine) lit.add(u); }
    const drop = new Set((s.stages[k + 1] ?? []).flatMap(u => { const i = L.insts.find(x => x.u === u)!; return i.def.dec ? s.under(i.group) : []; })), st: StageStat = { dv: 0, twr: 0, burn: 0, mass: mass(), thrust: 0 };
    for (let n = 0; n < 40; n++) {
      const E = live().filter(i => !i.def.engine!.jet && !i.def.engine!.rotor); if (!E.length) break; if (drop.size && st.burn > 0 && L.insts.some(i => i.def.engine && drop.has(i.group)) && !E.some(i => drop.has(i.group))) break;
      let T = 0, mf = 0; const use = new Map<string, number>(); for (const i of E) { const e = i.def.engine!, tl = i.node.tl ?? 1, f = e.thrust * tl / (e.ispVac * G0); if (tl <= 0) continue; T += e.thrust * tl * Math.max(0, i.ax.y); mf += f; const key = i.def.solid ? 'u' + i.u : 'g' + src(i.group); use.set(key, (use.get(key) ?? 0) + (i.def.solid ? f / per.get(i.u)! : f)); }
      if (!T) break; if (!st.thrust) { st.thrust = T; st.twr = T / (st.mass * G0); } let dt = 1e9; for (const [key, f] of use) dt = Math.min(dt, (key[0] === 'u' ? solid.get(+key.slice(1))! : fuel[+key.slice(1)]) / f);
      const m0 = mass(); for (const [key, f] of use) { const id = +key.slice(1); if (key[0] === 'u') solid.set(id, Math.max(0, solid.get(id)! - f * dt)); else fuel[id] = Math.max(0, fuel[id] - f * dt); if (key[0] === 'u' ? solid.get(id)! < 1e-3 : fuel[id] < 1e-3) key[0] === 'u' ? solid.set(id, 0) : fuel[id] = 0; }
      st.dv += T / mf * Math.log(m0 / mass()); st.burn += dt;
    }
    if (k >= s.stage || st.dv > 0) out.push(st); else if (k >= 0) out.push(st);
  }
  return out;
}
