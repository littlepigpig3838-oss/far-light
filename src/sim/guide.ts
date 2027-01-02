import { cargo, orderAdvise } from './order.ts';
import { planeAdvise } from './pilot.ts'; import type { Tip } from './coach.ts';
import { Vector3 } from 'three';
import { ATMO, HOME } from './universe.ts';
import { ARMS, SITE, ZONES, arms } from './terrain.ts'; import { ZONE_ARMS } from './vessel.ts';
import type { Design } from './design.ts';
import { CHUTE, Vessel, type Sas } from './vessel.ts'; import { HOMEB, decks } from './bodies.ts';
import { moonAdvise } from './lunar.ts'; import { dockAdvise } from './rendez.ts'; import { circular, comeHome, meet, correct, transfer } from './plan.ts'; import { depart, leave, destOf, legOf, reaim } from './voyage.ts';

const TARGET = 80_000, R = HOME.radius;
export interface Advice { /** 這件事這艘船做不到：代飛到這裡就停 */ no?: boolean; /** 進大氣前把貨艙門關上 */ shut?: boolean; /** 飛機：直接給按鍵與原因 */ air?: { keys: Tip['keys']; why: string }; /** 還要等很久，方向先不用管 */ rest?: boolean; /** 動力下降或從別的星球起飛：機頭交給「朝導引標記」，玩家專心管油門，油門要跟得很細 */ fine?: boolean; /** 該展開（true）或收起（false）氣球 */ panel?: boolean; text: string; dir: Vector3 | null; sas: Sas; throttle: number; stage: boolean; warp: number; plan?: Plan; gear?: boolean; eva?: boolean; /** 按空白鍵就會放出（或正要露出）獨立載具：玩家自己決定，電腦示範時會照做 */ drop?: boolean; /** 電腦示範：展開太陽能板 */ unfold?: boolean; /** 電腦示範：該做的都做完了 */ done?: boolean; /** 姿態噴嘴要給的速度變化（慣性座標） */ trans?: Vector3; /** 開姿態噴嘴扶正 */ rcs?: boolean; }
export type Plan = 'transfer' | 'fix' | 'fixHome' | 'capture' | 'circ' | 'home' | 'meet' | 'depart' | 'reaim' | 'trim' | 'leave';
export const PLANS: Record<Plan, (s: Vessel) => Vessel['node']> = { transfer: s => transfer(s, legOf(s) ?? undefined), fix: s => correct(s, legOf(s) ?? undefined), fixHome: s => correct(s, HOMEB), capture: s => circular(s), circ: s => circular(s, true), home: s => comeHome(s), meet: s => meet(s), depart: s => depart(s), trim: s => correct(s, s.body), reaim: s => reaim(s, legOf(s)!), leave: s => leave(s) };
export const fmtT = (s: number) => !isFinite(s) ? '—' : s < 60 ? `${Math.floor(s)} 秒` : s < 3600 ? `${Math.floor(s / 60)} 分 ${String(Math.floor(s % 60)).padStart(2, '0')} 秒` : `${Math.floor(s / 3600)} 時 ${Math.floor(s % 3600 / 60)} 分`;

/** 往東還要飛多少角度才到發射場正上方（0～2π） */
export function siteAngle(s: Vessel) { const p = s.toFixed(s.r), a = Math.atan2(-p.z, p.x), b = Math.atan2(-SITE.up.z, SITE.up.x); return ((b - a) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI); }
let BURN = 1.66; export const tune = (b: number) => { BURN = b; };   // 在這個角度減速會落在發射場西邊的陸地，由 tools/cal.ts 校正

/** 從現在這一節往後數，第幾節會放出有自己電腦的載具；沒有就是 -1 */
export { cargo };
/** 看目前狀態給建議。玩家手動飛時當提示，開啟「導引」時由電腦照做。 */
export function advise(s: Vessel, wantOrbits = 1): Advice {
  if (s.recover) return goBack(s); if (s.order && !s.hand) { const a = orderAdvise(s); if (a) return a; }
  { const a = planeAdvise(s); if (a) return a; }
  if (s.mate && s.phase === 'fly' && s.orbited) { const a = dockAdvise(s); if (a) return a; }
  if (s.wheels > 1 && !s.aero.engines.length && (s.phase === 'landed' || s.rolling)) return { text: `W／S 前進後退，A／D 轉彎，B 煞車${s.hasArm ? '。停穩後按 E 採樣' : ''}`, dir: null, sas: 'off', throttle: 0, stage: false, warp: 1 };
  if (s.rope && s.phase === 'fly' && s.rope.to.phase === 'landed') return { text: '貨物放到地面了，按 Y 切斷吊索，再飛到旁邊', dir: s.up(), sas: 'hold', throttle: s.throttle, stage: false, warp: 1 };
  if (s.rope && s.phase === 'fly' && s.radar() < 400 && s.airVel().length() < 40) { const v = s.airVel().dot(s.up()); return { text: `吊著貨物：保持直立，用油門讓下降速度在 ${s.radar() > 60 ? 8 : 2} m/s 以內（現在 ${Math.max(0, -v).toFixed(1)}）`, dir: s.up(), sas: 'hold', throttle: s.throttle, stage: false, warp: 1 }; }
  if (s.hasLift && !s.aero.engines.length && s.body.home && (s.phase === 'pad' || s.phase === 'fly')) {
    const X = { dir: null, sas: 'off' as const, throttle: 0, stage: false, warp: 1 }, vs = s.airVel().dot(s.up()), top = s.fillK > .98 && vs < .7 && s.alt > 300, sciOn = s.L.insts.some(i => i.def.sci), hasC = s.stage < s.stages.length && s.peek().chute;
    if (s.phase === 'pad') return s.deployed ? { ...X, text: '氣球正在充氣，浮力夠了就會離地' } : { ...X, text: sciOn && !s.feats.has('sci') ? '先按 O 在地面做一次實驗，再按空白鍵替氣球充氣' : '按空白鍵替氣球充氣', panel: true };
    if (s.chute === 'packed' && s.deployed && !top) return { ...X, text: `氣球上升中，每秒 ${Math.max(0, vs).toFixed(1)} 公尺${sciOn ? '。到新的高度就按 O 做實驗' : ''}`, warp: 4 };
    if (s.chute === 'packed' && hasC) return { ...X, text: '升到頂了。按空白鍵讓降落傘待命', stage: true };
    if (s.deployed) return { ...X, text: '按 K 收起氣球，準備下降', panel: false }; return { ...X, text: '降落傘帶著儀器慢慢下降，等它落地', warp: 4 };
  }
  if (s.copter && (s.phase === 'pad' || s.phase === 'fly')) {
    const show = !s.hand, hv = s.airVel().addScaledVector(s.up(), -s.airVel().dot(s.up())), hover = s.mass * s.body.g / Math.max(1, s.maxThrust()), low = s.charge < s.capE * .2 || show && s.met > 90, vs = s.airVel().dot(s.up()), want = low ? -Math.min(3, .8 + s.radar() * .05) : Math.max(-3, Math.min(4, (80 - s.radar()) * .1)), X = show ? { dir: s.up().addScaledVector(hv, -.04).normalize(), sas: 'guide' as const, warp: 1 } : { dir: null, sas: 'hold' as const, warp: 1 };   // 電腦示範時要自己穩住位置，不然會一直往旁邊飄
    return s.phase === 'pad' && !s.ignited ? { ...X, text: '按空白鍵啟動旋翼', stage: true, throttle: 1 } : { ...X, stage: false, throttle: s.maxThrust() > 0 ? Math.max(0, Math.min(1, hover * (1 + (want - vs) * .3))) : 0, text: low && s.charge >= s.capE * .2 ? '示範飛完了，慢慢降落' : low ? '電快用完了，用 Ctrl 慢慢收油門降落' : 'Shift／Ctrl 控制升降，W A S D 傾斜機身往旁邊飛' };
  }
  if (s.phase === 'fly' && s.throttle === 0 && s.alt > Math.max(s.body.home ? 62_000 : 0, s.body.atm?.top ?? 0) && s.stage < s.stages.length) { const p = s.peek(); if (p.fair && !p.dec.length && !p.eng.length) return { text: '已經沒有空氣了，按空白鍵拋開整流罩', dir: null, sas: s.sas, throttle: 0, stage: true, warp: 1 }; }
  if (s.phase !== 'pad' && (s.body.id !== 'home' || s.node || destOf(s) === HOMEB || (s.target !== 'orbit' && s.phase === 'fly' && s.orbited && (s.orbit.pe - R > ATMO.top || (s.orbit.e >= 1 || s.orbit.ap - R > 1.5e6) && s.alt > ATMO.top + 2000)) || (s.target !== 'orbit' && s.phase === 'fly' && !!s.node && s.maxAlt > ATMO.top && s.alt > 58_000))) { const a = moonAdvise(s); if (a) return a; }
  const up = s.up(), east = new Vector3(0, 1, 0).cross(up).normalize(), o = s.orbit;
  const ap = o.ap - R, pe = o.pe - R, vs = s.v.dot(up), h = s.alt;
  const at = (p: number) => up.clone().multiplyScalar(Math.sin(p * Math.PI / 180)).addScaledVector(east, Math.cos(p * Math.PI / 180));
  const A = (text: string, x: Partial<Advice> = {}): Advice => ({ text, dir: null, sas: 'hold', throttle: 0, stage: false, warp: 1, ...x });
  const power = s.maxThrust() > 0, next = s.peek(), more = s.stage < s.stages.length, hasChute = s.chute !== 'packed' || s.L.insts.some(i => i.def.chute && s.on(i));

  if (s.phase === 'pad' && !s.dv0) s.dv0 = Math.max(1, s.deltaV); const hopper = s.dv0 > 1 && s.dv0 < 2900 && !s.orbited;
  if (s.phase === 'pad' && s.ignited && s.throttle > .95 && s.maxThrust() > s.mass * 9.9) return A('點火了，等它離開發射台', { throttle: 1 });
  if (s.phase === 'pad') return s.ignited ? A(s.maxThrust() > s.mass * 9.9 ? '推力不足，把油門推到最大（Z）' : '推力小於船重，飛不起來。回建造廠減重或加引擎', { throttle: 1, stage: s.maxThrust() <= 0 && more }) : A('一切就緒。按空白鍵點火升空', { stage: true, throttle: 1, dir: up, sas: 'guide' });
  if (s.phase !== 'fly') return A('');
  if (next.fair && h > 62_000 && !next.dec.length && !next.eng.length) return A('空氣很薄了，按空白鍵拋開整流罩', { stage: true, sas: 'guide', dir: s.guideDir.clone(), throttle: s.throttle });

  const dry = !power && !s.thrustLater, stay = !hasChute && !s.L.insts.some(i => i.def.shield && s.on(i));
  if (stay && s.orbited && pe > ATMO.top) { const load = s.target === 'orbit' ? cargo(s) : -1; if (load >= 0) return A(load ? '已進入軌道。按空白鍵準備投放' : '已進入軌道。按空白鍵投放載具，再按 ] 切過去', { sas: 'prograde', drop: true }); const fold = s.hasPanels && !s.deployed; return A(fold ? `在軌道上運作中。按 K 展開${s.foldName}` : s.crew ? s.larder() ? '太空站在軌道上運作中' : '在軌道上。這艘船沒有降落傘，不能回家' : s.camK ? '正在測繪地表。切去別艘船，它也會繼續拍' : '在軌道上運作中', { sas: 'prograde', warp: 50, unfold: fold, done: !fold && s.orbits > .3 }); }
  if (s.orbited && dry && pe > ATMO.top) return A('沒有燃料減速了，船困在軌道上。下次多留一點 Δv', { sas: 'prograde', warp: 50 });
  // 剛起飛就往下掉，但燃料還很多：先救回來，不要急著丟掉推進節
  const can = s.maxAlt < 30_000 && h > 400 && s.dv0 >= 2900 && s.chute === 'packed' && s.deltaV > 800 && s.maxThrust() > s.mass * 11 && destOf(s) !== HOMEB; s.saving = can && (s.saving ? vs < 40 : vs < -8);
  if (s.saving) return A('正在往下掉！油門全開，把機頭抬高', { dir: at(75), sas: 'guide', throttle: 1 });
  const homeward = destOf(s) === HOMEB && pe < 60_000, returning = homeward || (dry && !(s.orbited && pe > ATMO.top)) || (s.orbited && pe < 14_000) || (vs < -8 && ap < ATMO.top && !(power && h > 25_000));
  if (returning) {
    if (homeward && h > 400_000) return A(`返航途中。${fmtT(o.tPe)}後進入大氣層`, { sas: 'retrograde', warp: Math.min(1000, Math.max(1, (h - 300_000) / Math.max(1, -vs) / 3)) });
    if (homeward && h > ATMO.top + 15_000 && s.v.length() > 3450 && vs < 0 && s.maxThrust() > 0 && s.deltaV > 60) return A('回來得太快，進大氣前先逆行減速，隔熱盾才撐得住', { sas: 'retrograde', throttle: s.nose().dot(s.v) / s.v.length() < -.985 ? 1 : 0 });
    if (s.orbited && !homeward && h > 300_000) return A(`返航途中。${fmtT(o.tPe)}後進入大氣層`, { sas: 'retrograde', warp: Math.min(1000, Math.max(1, o.tPe / 12)) });
    if (next.dec.length) return h > ATMO.top + (homeward ? 60_000 : 6000) && (s.orbited || homeward) ? A('正在返航。進入大氣前要分離推進節', { sas: 'retrograde', warp: 20 }) : A('按空白鍵分離推進節，只留下返回艙', { stage: true, sas: 'retrograde' });
    if (s.homer && power) { if (h > 66_000) return A('準備重返：保持逆行，讓冷盾引擎朝前', { shut: true, sas: 'retrograde', warp: h > ATMO.top + 2000 ? 20 : 1 }); if (vs < 0) { if (s.trimTo >= 0 && s.deltaV > s.trimTo + .1 && h > 45_000) return A('底下是山坡，先輕輕煞車，把落點挪到平地', { sas: 'retrograde', throttle: s.nose().dot(s.v) / s.v.length() < -.99 ? Math.max(.004, Math.min(.3, (s.deltaV - s.trimTo) * s.mass / Math.max(1, s.maxThrust()) / .5)) : 0 }); const cut = s.trimTo < 0 ? shy(s) : 0; if (cut > 0) { s.trimTo = Math.max(0, s.deltaV - cut); return A('底下是山坡，先輕輕煞車，把落點挪到平地', { sas: 'retrograde' }); } sendDeck(s, ZONES.map((_, i) => i)); s.recover = true; return goBack(s); } }
    if (!hasChute) return A('沒有降落傘。保持逆行，低空用引擎減速', { sas: 'retrograde', throttle: 0 });
    if (s.chute === 'packed') {
      const V = s.airVel().length();
      if (h < 12_000 && V < CHUTE.vRip && next.chute) return A('可以開傘了，按空白鍵', { stage: true, sas: 'retrograde' });
      if (vs > 0) return A('滑行到最高點，準備返航', { sas: 'prograde' });
      return A(h > ATMO.top ? '讓隔熱盾朝向前進方向（逆行），準備重返' : s.maxAlt < 30_000 ? '正在下墜，速度夠慢就開傘' : '重返大氣：保持逆行，讓隔熱盾擋住高溫', { sas: 'retrograde', warp: h > ATMO.top + 2000 ? 20 : 1, stage: more && !next.chute });
    }
    if (s.chute === 'gone') return A('降落傘被扯掉了……');
    return A(s.chute === 'armed' ? '降落傘待命，速度與高度適合時會自動張開' : '降落傘已張開，慢慢降落中。按 . 可以加快時間', { sas: 'off', warp: 4 });
  }
  if (s.shouldStage) return A(power ? '助推器燒完了，按空白鍵拋掉' : '燃料用完，按空白鍵換下一節', { stage: true, throttle: s.throttle, dir: s.sas === 'guide' ? s.guideDir.clone() : s.nose(), sas: 'guide' });

  if (s.orbited && pe > ATMO.top) {
    const far = o.a - R > 150_000, half = Math.PI * Math.sqrt(((o.a + R + 15_000) / 2) ** 3 / HOME.mu), lead = far ? 2.75 + HOME.spin * half : BURN;   // 從高處回來要滑行半圈，發射場也會跟著轉
    if (s.orbits < wantOrbits) return A(`已進入軌道！按 M 看星圖，飛過的地方會被測繪（${(s.orbits * 100).toFixed(0)}% 圈）`, { sas: 'prograde', warp: far ? 1000 : 50 });
    const left = ((siteAngle(s) - lead) % (2 * Math.PI) + 2 * Math.PI) % (2 * Math.PI), rate = 2 * Math.PI / o.period - HOME.spin, wait = Math.abs(rate) < 1e-9 ? Infinity : rate > 0 ? left / rate : (2 * Math.PI - left) / -rate, H = s.r.clone().cross(s.v).normalize().y, going = s.throttle > 0 && s.nose().dot(s.v) / s.v.length() < -.9;
    // 很扁的軌道：在最高點減速最省油。斜著、反著繞，或繞得跟自轉差不多快時，等不到發射場轉過來，直接減速
    const flat = o.e < .1, aim = flat && H > .8 && wait < 3 * 86400;
    if (!flat && !going && o.tAp > 40 && o.tAp < o.period - 40) return A(`${fmtT(o.tAp)}後到最高點，在那裡逆行減速最省燃料`, { sas: 'retrograde', warp: Math.min(1000, Math.max(1, (o.tAp - 30) / 3)) });
    if (aim && !going && left > 0.04 && left < 6.1 && pe > ATMO.top + 500) return A(`繞完一圈了！${fmtT(wait)}後逆行減速，就能落在發射場附近`, { sas: 'retrograde', warp: Math.min(far ? 1000 : 50, Math.max(1, wait / 3)) });
    const ret = s.nose().dot(s.v.clone().normalize()) < -0.985;
    return A('就是現在：保持逆行、點火減速，直到近地點低於 15 km', { sas: 'retrograde', throttle: ret ? 1 : 0 });
  }
  if (s.orbited) return A('繼續逆行點火，直到近地點低於 15 km', { sas: 'retrograde', throttle: pe > 12_000 ? 1 : 0 });

  if (hopper && vs > -8) return power ? A('探空火箭：保持筆直往上，能飛多高就多高', { dir: up, sas: 'guide', throttle: 1 }) : A(h < ATMO.top && ap > 3000 ? `滑行中，最高會到 ${(ap / 1000).toFixed(1)} 公里。按 O 做實驗` : '滑行到最高點，準備開傘', { dir: up, sas: 'guide' });
  if (ap < (s.throttle > 0 ? TARGET + Math.max(0, 58_000 - h) * .2 : TARGET - (h > 60_000 ? 3500 : 6000)) && vs > -20 && h < ATMO.top) {
    const V = s.airVel().length();
    if (V < 55) return A('垂直爬升，等速度超過 55 m/s', { dir: up, sas: 'guide', throttle: 1 });
    const p = Math.min(88, Math.max(4, 90 - 86 * Math.pow(Math.min(1, h / 45_000), 0.46)) + (h > 5000 ? Math.min(28, Math.max(0, 40 - o.tAp) * 1.1) : 0) + (s.hull > 960 ? Math.min(20, (s.hull - 960) * .12) : 0));   // 快要到頂還不夠高就抬頭
    const dir = at(p);
    if (s.qdyn > 3000) { const av = s.airVel().normalize(), ang = av.angleTo(dir), lim = Math.min(.6, Math.max(.08, 3000 / s.qdyn)); if (ang > lim) dir.copy(av.lerp(dir, lim / ang).normalize()); }   // 高速時不離氣流太遠
    return A(`把機頭慢慢往東壓低，目標仰角 ${p.toFixed(0)}°`, { dir, sas: 'guide', throttle: h < 42_000 ? Math.min(s.hull > 780 ? .3 : 1, (h < 22_000 ? 2.2 : 2.8) / Math.max(.1, s.twr)) : s.hull > 980 ? .2 : s.hull > 850 ? .45 : 1 });
  }
  // 滑行到最高點再圓化。需要的 Δv 決定提早多久點火
  const va = Math.sqrt(HOME.mu * (2 / o.ap - 1 / o.a)), need = Math.max(0, Math.sqrt(HOME.mu / o.ap) - va);
  const acc = s.maxThrust() / s.mass, half = need / Math.max(acc, 0.1) / 2, wait = vs < 0 ? 0 : o.tAp - half;
  const late = s.hand && power && vs < 0 && s.maxAlt > ATMO.top && h > 52_000 && s.chute === 'packed';   // 手動飛得慢，已經過了最高點：別關引擎，繼續加速
  if (h < ATMO.top && !late || wait > (s.throttle > 0 ? 5 : 0)) return A(`${s.throttle > 0 && power ? '關閉引擎（X）滑行' : '滑行中'}。${fmtT(Math.max(0, wait))}後在最高點附近朝東加速`, { rest: wait > 45, dir: at(0), sas: 'guide', warp: h > ATMO.top && wait > 25 ? Math.min(20, wait / 3) : 1 });
  const lead = Math.max(-20, Math.min(35, -vs * 0.18 + (ap < TARGET - 6000 ? 8 : 0)));
  return A('朝地平線方向全力加速，直到近地點也高過大氣層', { dir: at(lead), sas: 'guide', throttle: need < 25 ? 0.35 : 1 });
}
/** 讓電腦依建議操作 */
export function autopilot(s: Vessel, a: Advice, dt: number) { if (a.panel !== undefined && a.panel !== s.deployed) s.setPanels(a.panel);
  s.cool -= dt;
  if (a.sas === 'guide' && a.dir) { s.guideDir.copy(a.dir); s.sas = 'guide'; } else if (a.sas !== 'hold') s.sas = a.sas;
  if (!s.body.home && s.body.atm && s.capM && s.phase === 'fly' && s.pressure() > 1e-4) s.rcsOn = true;
  if (a.rcs && s.capM && s.phase === 'fly') s.rcsOn = true;   /* 腳架碰到斜坡時靠它把船身扶正 */
  if (a.trans) { if (!s.rcsOn && s.capM) s.rcsOn = true; s.trans.copy(a.trans).applyQuaternion(s.q.clone().invert()).multiplyScalar(s.mass / Math.max(1, s.rcsPush)); if (s.trans.length() > 1) s.trans.normalize(); } else s.trans.set(0, 0, 0);
  s.throttle = a.throttle; if (a.plan && !s.node && (s.cool <= 0)) { s.node = PLANS[a.plan](s); s.cool = 1; if (!s.node && a.plan === 'meet') { a.no = true; a.text = `剩下的燃料（${s.deltaV.toFixed(0)} m/s）不夠追上它，代飛先停在這裡`; } } if (a.gear !== undefined && a.gear !== s.gear) s.setGear(a.gear);
  if (s.body.gas && /沒有地面/.test(a.text)) s.feats.add('round:' + s.body.id);
  if (a.eva && s.still0 > 4) { s.feats.add('flag'); s.feats.add('sample'); s.feats.add(`flag:${s.body.id}`); s.feats.add(`sample:${s.body.id}`); if (!s.samples.length) s.samples.push('月岩'); } if (s.body.home && s.phase === 'fly' && s.v.dot(s.r) < 0 && !s.gear && s.alt < 6000 && s.radar() < 600) s.setGear(true);
  if (a.shut) s.setBay(false); if (a.stage && s.cool <= 0) { s.next(); s.cool = 1.5; }
  if (a.unfold) s.setPanels(true); if (a.drop && s.cool <= 0) { if (s.phase === 'landed') { if (s.still0 < 5) return; s.feats.add('dropped'); } else if (s.homer && !s.body.home) s.feats.add('dropped'); s.next(); s.cool = 5; }
}
/** 推進節回收：尾巴朝下落，低空點火煞停，落在回收船上（沒有船就落在腳下） */
export function goBack(s: Vessel): Advice {
  const A = (text: string, x: Partial<Advice> = {}): Advice => ({ text, dir: null, sas: 'retrograde', throttle: 0, stage: false, warp: 1, ...x }); if (s.phase !== 'fly') return A(s.phase === 'landed' ? s.feats.has('caught') ? '托臂塔抱住了' : '推進節回收成功' : '', { sas: 'off' });
  const up = s.up(), vel = s.airVel(), vs = vel.dot(up), TW = s.zone === ZONE_ARMS, h = s.radar() - (TW ? arms.perch : 0), am = s.maxThrust() / s.mass; if (am <= 0) return A(vs < 0 ? '推進節沒有燃料了……' : '滑行中'); if (s.aim && !s.turned) {   // 折返點火：先把橫向速度反過來，讓它自己拋回發射場
    const T = (vs + Math.sqrt(Math.max(0, vs * vs + 19 * h))) / 9.5, to = s.toInertial(s.aim), d = Math.acos(Math.min(1, to.dot(up))) * s.r.length(); to.addScaledVector(up, -to.dot(up)).normalize(); const need = to.multiplyScalar(d / Math.max(20, T)).sub(vel.clone().addScaledVector(up, -vs)), n = need.length();
    if (n < 2.5 || n < 22 && s.nose().dot(need) < n * .97) s.turned = true; else { const dir = need.divideScalar(n); return A(`折返點火，還差 ${n.toFixed(0)} m/s`, { dir, sas: 'guide', throttle: s.nose().dot(dir) > .985 ? Math.min(1, Math.max(.04, n / am / .8)) : 0 }); }
  }
  // 快到了再算一次落點，回收船趁還遠先開過去
  if (s.zone < 0 && s.deck && vs < 0 && h < 12_000 && !s.feats.has('redeck')) { s.feats.add('redeck'); const i = decks.findIndex(q => q.d.distanceTo(s.deck!) < 1e-9); if (i >= 0) decks.splice(i, 1); sendDeck(s, ZONES.map((_, j) => j)); }
  if (vs > -30 && h > 2000) return A('推進節轉身，尾巴朝前');
  const hs = vel.clone().addScaledVector(up, -vs), H = hs.length(), g = 9.6, ab = Math.min(Math.max(.5, am * .55 - g, Math.min(s.hand ? 8 : 3, (am - g) * .75)), 26), /* 推力小的也要算得出來，寧可早點煞 */ to = new Vector3(); let d = 0; if (s.deck) { to.copy(s.toInertial(s.deck)); d = Math.acos(Math.min(1, to.dot(up))) * s.r.length(); to.addScaledVector(up, -to.dot(up)).normalize(); }
  const stop = vs * vs / (2 * ab), burn = h < stop * (s.hand ? 1.35 : 1.12) + (s.hand ? 60 : 25) || s.throttle > 0 && h < stop * 1.5 + 60 || s.hand && s.feats.has('burnback'); if (burn && s.hand) s.feats.add('burnback');
  if (!burn && s.feats.has('wide') && h < 9000 && vs < -40 && s.hull < 880) { const tau = -vs / g, e = d - hs.dot(to) * tau * (1 - Math.exp(h / vs / tau)), /* 空氣會把橫向速度慢慢磨掉 */ k = Math.min(.2, Math.max(-.2, e * .01)); return A(`柵格翼修正落點，還偏 ${Math.abs(e).toFixed(0)} m`, { dir: vel.clone().normalize().negate().addScaledVector(to, -k).normalize(), sas: 'guide' }); } /* 尾巴朝下時，身體往哪邊斜，風就把它推向另一邊 */
  if (!burn) return A(s.hull > (s.homer ? 1010 : 880) && h > 9000 ? '重返減速，保護引擎' : `無動力下墜，${(h / 1000).toFixed(1)} km`, { throttle: s.hull > (s.homer ? 1010 : 880) && h > 9000 ? .5 : 0 });
  const hang = TW && h < 34 && d > 2.4, vd = hang ? -(h - 14) * .5 : TW && h < 24 ? -Math.max(1.2, Math.min(5, h * .4)) : -(Math.sqrt(2 * ab * Math.max(0, h - 1.5)) * (s.hand ? .72 : .93) + (s.hand ? 2 : 1)), goal = to.multiplyScalar(s.deck && (h > 25 || TW) && (s.zone >= 0 || d < 170 + h * .5) ? Math.min(28, Math.sqrt(3 * d), d * .22, TW ? 28 : 8 * h / Math.max(8, -vs)) : 0), /* 托臂塔：沒對準中間以前先懸停 */ acc = goal.sub(hs).multiplyScalar(h < 40 ? 1.1 : .8), av = Math.max(1.5, g + (vd - vs) * (h < 150 ? 3.2 : 1.6) + (hang ? 0 : 1) * Math.min(ab, vs * vs / (2 * Math.max(.6, h - .8)))), m = av * (h < 60 ? .2 : .42); if (acc.length() > m) acc.setLength(m);
  acc.addScaledVector(up, av); const L = acc.length(), dir = acc.divideScalar(L); void H; if (s.hand) { const tilt = Math.hypot(H, 0) > 6 && h > 40, dn = up.clone().multiplyScalar(Math.max(6, -vs)).addScaledVector(hs, tilt ? -1 : -.5).normalize(), am2 = Math.max(.1, am); return A(`著陸點火，把下沉速度收到 ${Math.abs(vd).toFixed(0)} m/s 以內（離地 ${h.toFixed(0)} m）`, { dir: dn, fine: true, sas: 'guide', gear: h < 900 ? true : s.gear, throttle: h < .5 && Math.abs(vs) < 3 ? 0 : Math.min(1, Math.max(0, av) / am2) }); } return A(TW ? h < 60 ? '對準托臂塔，等兩支臂合攏' : `減速，準備讓托臂塔接住，${h.toFixed(0)} m` : `著陸點火，${h.toFixed(0)} m`, { dir: h < .6 && Math.abs(vs) < 3 ? up.clone() : dir, rcs: h < 40, sas: 'guide', gear: h < 900 ? true : s.gear, throttle: h < .4 && Math.abs(vs) < 2 ? 0 : s.nose().dot(dir) > .85 ? Math.min(1, L / am) : 0 });
}
const zoneDir = (k: number) => { const [e, n] = k === ZONE_ARMS ? [ARMS.e, ARMS.n] : ZONES[k]; return SITE.up.clone().multiplyScalar(R).addScaledVector(SITE.east, e).addScaledVector(SITE.north, n).normalize(); };
/** 照現在的狀態把回程算到落地；沒能站穩就回傳 null */
/** 陸地上 300 公尺內最近的平地；都很斜就挑最平的 */
export function flat(d: Vector3, far = 300): Vector3 {
  const E = new Vector3(0, 1, 0).cross(d).normalize(), N = d.clone().cross(E), at = (x: number, y: number) => d.clone().addScaledVector(E, x / R).addScaledVector(N, y / R).normalize(), H = (x: number, y: number) => HOMEB.height(at(x, y)); let best = d.clone(), bs = 9;
  for (let r = 0; r <= far; r += 25) for (let k = 0, n = r ? Math.max(6, Math.round(r / 12)) : 1; k < n; k++) { const a = k / n * (Math.PI * 2), x = r * Math.cos(a), y = r * Math.sin(a), h = H(x, y); if (h < 1.5) continue; let g = 0; for (let j = 0; j < 6; j++) g = Math.max(g, Math.abs(H(x + 9 * Math.cos(j * (Math.PI * 2) / 6), y + 9 * Math.sin(j * (Math.PI * 2) / 6)) - h) / 9); if (g + r * 3e-5 < bs) { bs = g + r * 3e-5; best = at(x, y); if (g < .06) return best; } }
  return best;
}
/** 周圍 9 公尺內最陡的坡 */
const steep = (d: Vector3) => { const E = new Vector3(0, 1, 0).cross(d).normalize(), N = d.clone().cross(E), h = HOMEB.height(d); let g = 0; for (let j = 0; j < 8; j++) { const a = j * Math.PI / 4; g = Math.max(g, Math.abs(HOMEB.height(d.clone().addScaledVector(E, 9 * Math.cos(a) / R).addScaledVector(N, 9 * Math.sin(a) / R).normalize()) - h) / 9); } return g; };
/** 上面級照現在這樣會落在山坡上的話，要先煞多少才會落在平地附近（高空煞 1 m/s，落點大約近 2 公里） */
export function shy(s: Vessel): number { for (const dv of [0, 1, 2, 3, 5, 8, 12, 17, 23, 30]) { if (dv && s.deltaV < 400 + dv) return 0; const c = new Vessel(s.design); c.restore(s.snap()); c.v.addScaledVector(c.v.clone().normalize(), -dv); const e = homeward(c, null, null, 260); if (!e) return 0; const d = e.toFixed(e.r).normalize(); if (HOMEB.height(d) < 0) return dv; const q = flat(d, 200); if (steep(q) < .08) return dv; } return 0; }
function homeward(s: Vessel, aim: Vector3 | null, deck: Vector3 | null, low: number, zone = -1): Vessel | null {
  const c = new Vessel(s.design); c.restore(s.snap()); c.feats.add('redeck'); c.recover = true; c.deck = deck; c.aim = aim; c.turned = false; c.zone = zone; const T0 = performance.now(); let t = 0;
  while (c.phase === 'fly' && c.radar() > low && t < 700 && performance.now() - T0 < 2500) { const h = c.radar() > 14_000 ? .1 : .05; autopilot(c, goBack(c), h); c.advance(h); t += h; } return c.phase === 'fly' && c.radar() <= low || c.phase === 'landed' ? c : null;
}
/** 決定推進節怎麼回家：燃料夠就折返、落在發射場的回收坪；不夠就讓回收船到它會落下的地方等。taken：已經有推進節要用的回收坪 */
export function sendDeck(s: Vessel, taken: number[] = []): '' | 'home' | 'ship' {
  const legs = s.aero.insts.some(i => i.def.leg), k = legs ? ZONES.findIndex((_, i) => !taken.includes(i)) : arms.on && !taken.includes(ZONE_ARMS) ? ZONE_ARMS : -1, fuel = s.fuel.reduce((a, b) => a + b, 0);
  if (k >= 0 && fuel > 0) { const Z = zoneDir(k), aim = Z.clone(), go = (a: Vector3) => { s.aim = a; s.deck = Z; s.turned = false; s.zone = k; s.recover = true; return 'home' as const; }, best = { d: 1e9, a: aim }; let gain = 1.75, last: Vector3 | null = null, step = 0; for (let n = 0; n < 10; n++) { const c = homeward(s, aim.clone(), null, 260); if (!c || c.fuel.reduce((a, b) => a + b, 0) < c.mass * .045) break; const at = c.toFixed(c.r).normalize(), miss = Z.clone().sub(at); const off = miss.length() * R; if (off < best.d) { best.d = off; best.a = aim.clone(); } if (off < 26) return go(aim); if (last && step) { const mv = last.distanceTo(at); if (mv > 1e-6) gain = Math.min(2.6, Math.max(.8, step / mv)); } last = at; step = miss.length() * gain; aim.addScaledVector(miss, gain).normalize(); }
    // 差一點點：燃料夠的話最後靠引擎修得回來，先實際算到落地確認
    if (best.d < 200) { const c = homeward(s, best.a.clone(), Z, -99, k); if (c && (k === ZONE_ARMS ? c.feats.has('caught') : c.toFixed(c.r).normalize().distanceTo(Z) * R < 20)) return go(best.a); } }
  if (!legs) return ''; /* 沒有腳架，站不上回收船 */ const c = homeward(s, null, null, 260); if (!c) return ''; const d = c.toFixed(c.r).normalize(); s.feats.delete('wide'); while (decks.some(q => q.d.distanceTo(d) * R < 75)) { d.addScaledVector(SITE.north, 80 / R).normalize(); s.feats.add('wide'); } /* 旁邊已經有船：錯開停，早點點火移過去 */
  if (HOMEB.height(d) >= 4) { const q = flat(d); if (q.angleTo(d) * R > 12) s.feats.add('wide'); d.copy(q); }   /* 山坡上站不穩：往旁邊挪到平一點的地方 */
  s.deck = d; s.aim = null; if (HOMEB.height(d) < 4) decks.push({ d: d.clone() }); s.recover = true; return 'ship';
}
/** 分離後的推進節還剩多少 Δv，以及夠不夠回家。給飛行中的提示用 */
export function backFuel(s: Vessel): { dv: number; ship: number; home: number; /** 沒有腳架，只能靠托臂塔 */ arm: boolean } | null {
  if (s.phase !== 'fly' || !s.body.home || s.recover || s.alt > 60_000) return null; const g = s.boosterG; if (g < 0 || !s.reusable(g)) return null; const I = s.aero.insts.filter(i => i.group === g), dry = I.reduce((a, i) => a + i.def.mass, 0), e = I.find(i => i.def.engine && !i.def.solid)!.def.engine!, v = s.airVel(), vs = v.dot(s.up()), vh = Math.sqrt(Math.max(0, v.lengthSq() - vs * vs));
  return { dv: e.ispSl * 9.81 * Math.log((dry + s.fuel[g]) / dry), ship: 380, home: 380 + vh * .95, arm: !I.some(i => i.def.leg) };
}
/** 電腦試飛：用導引跑完整趟，回報結果 */
export interface Trial { mode?:'hover'|'runway';runway?:'climb'|'lift'|'no'|'manual';elapsed?:number;peakSpeed?:number;limited?:boolean;orbit: boolean; safe: boolean; maxAlt: number; dvOrbit: number; cause: string; tumble: boolean; moon: '' | 'near' | 'land' }
/** Only conventional air-breathing aircraft use the runway evaluation. Mixed/rocket
 * spaceplanes and rotorcraft keep their existing flight-test modes. */
const isRunway=(s:Vessel)=>s.plane&&!s.copter&&s.aero.engines.length>0&&s.aero.engines.every(e=>!!(e.i.def.engine!.jet||e.i.def.engine!.prop));
export const trialRunway=(d:Design)=>isRunway(new Vessel(d));
function* runwaySteps(d:Design):Generator<void,Trial>{
 const s=new Vessel(d,'run');s.climb=150;s.legTop=0;const base=s.radar();let t=0,peak=0,speed=0,air=0,rose=false,climbed=false,manual=false,reason='';
 for(let i=0;i<2400;i++){
  if((i&63)===0)yield;const a=planeAdvise(s,150);
  if(!a){manual=true;reason='現有飛行提示沒有適用的下一步，需手動試飛。';break;}
  s.steer={pitch:0,yaw:0,roll:0};
  for(const key of a.air?.keys??[]){
   const code=key.code;
   if(code==='Space')s.tap();
   else if(code==='KeyT'||code==='hold')s.setSas('hold');
   else if(code==='KeyZ')s.throttle=1;
   else if(code==='KeyX')s.throttle=0;
   else if((code==='ShiftLeft'||code==='ControlLeft')&&typeof key.to==='number')s.throttle=key.to;
   else if(code==='KeyB')s.brakes=!s.brakes;
   else if(code==='KeyG')s.setGear(!s.gear);
   else if(code==='KeyS')s.steer.pitch=-1;
   else if(code==='KeyW')s.steer.pitch=1;
   else if(code==='KeyD')s.steer.yaw=1;
   else if(code==='KeyA')s.steer.yaw=-1;
  }
  s.advance(.05);t+=.05;const h=Math.max(0,s.radar()-base);peak=Math.max(peak,h);speed=Math.max(speed,s.airVel().length());
  if(s.phase==='dead'){reason=s.cause||'試飛中機體受損，請檢查跑道配置。';break;}
  air=s.phase==='fly'&&s.airborne>.4&&h>3?air+.05:0;if(air>=.8)rose=true;
  if(rose&&s.phase==='fly'&&h>=100&&s.airVel().dot(s.up())>0){climbed=true;break;}
  if(rose&&s.phase!=='fly'){reason='曾離地，未完成短爬升就再次接地。';break;}
 }
 const runway=climbed?'climb':rose?'lift':manual?'manual':'no';
 if(!reason&&!climbed)reason=rose?'本次 120 秒內已離地，但未完成 100 公尺短爬升。':speed<1&&s.fuel.every(kg=>kg<=1e-8)?'液態燃料槽已空，機型在本次配置下無法加速。':'本次跑道操控未在 120 秒內持續離地；請手動檢查起飛速度、翼面及起落架配置。';
 return {mode:'runway',runway,elapsed:t,peakSpeed:speed,orbit:false,safe:false,maxAlt:peak,dvOrbit:0,tumble:s.cause.includes('折斷'),cause:reason,moon:''};
}
function* trialSteps(d: Design, moon:boolean): Generator<void,Trial> {
  const s = new Vessel(d);if(isRunway(s))return yield* runwaySteps(d); if (moon) s.target = 'moon'; let dvO = 0, t = 0, orb = false, stuck = 0; let steps=0;const hover=s.copter&&!s.L.insts.some(i=>i.def.engine&&!i.def.engine.rotor); const stepLimit=moon?360000:180001;
  while ((s.phase === 'pad' || s.phase === 'fly' || s.phase === 'landed' && !s.body.home) && s.still0 < 60 && steps < stepLimit && t < (hover ? 60 : moon ? 9e5 : 9000)) { if((++steps&63)===0)yield;const a = advise(s); autopilot(s, a, .05); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(.05 * k); t += .05 * k; if (s.orbited && !orb) { orb = true; dvO = s.deltaV; } if (s.phase === 'pad' && (stuck += .05) > 25) break; if (moon && s.maxThrust() <= 0 && !s.thrustLater && (s.body.id === 'near' && (s.phase === 'landed' || s.orbit.e < 1 && s.orbit.ap < s.body.soi && s.orbit.pe > s.body.radius) || s.feats.has('near') && s.body.home && s.orbit.pe - R > ATMO.top)) break; if (orb && !s.crew && s.orbits > .2 && !s.L.insts.some(i => i.def.chute || i.def.shield) && !moon) break; if (orb && s.maxThrust() <= 0 && !s.thrustLater && s.orbits > 1.1 && s.orbit.pe - R > ATMO.top) break; }
  s.forks.length = 0; const safe = (s.phase === 'landed' || s.phase === 'splashed') && s.body.home;
  return {...(hover?{mode:'hover' as const}:{}),limited:steps>=stepLimit, moon: s.feats.has('land') ? 'land' : s.feats.has('near') ? 'near' : '', orbit: orb, safe, maxAlt: s.maxAlt, dvOrbit: dvO, tumble: s.cause.includes('折斷'), cause: steps>=stepLimit?'達到試飛模擬步數上限，結果尚未確定。':!s.crew && (s.feats.has('land') && s.phase === 'landed' || orb && s.phase === 'fly' && s.orbit.pe - R > ATMO.top) ? '' : s.phase === 'dead' ? s.cause : s.phase === 'pad' ? s.hasLift ? '太重了，氣球帶不動。拿掉一些零件試試。' : '推力不夠，離不開發射台。' : safe ? '' : hover?'此為近地旋翼機，只測 60 秒起飛與懸停，不估算入軌。':s.body.id === 'near' ? '燃料不夠離開近月。' : '沒有燃料減速，困在軌道上。' };
}

/** Same fixed-step trajectory independent of machine speed. The editor yields between batches so controls remain usable. */
export function trial(d:Design,moon=false):Trial{const it=trialSteps(d,moon);for(;;){const step=it.next();if(step.done)return step.value;}}
export async function trialAsync(d:Design,moon=false,valid=()=>true):Promise<Trial|null>{const it=trialSteps(d,moon);while(valid()){const start=performance.now();do{const step=it.next();if(step.done)return step.value;}while(performance.now()-start<7);await new Promise<void>(r=>setTimeout(r,0));}return null;}
