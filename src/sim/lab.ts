/** 地面試驗場：拿設計圖另外造一艘，只在這裡試。不花錢、不進艦隊、不寫存檔 */
import { Quaternion, Vector3 } from 'three'; import { BODIES, floor, type Body } from './bodies.ts'; import { SITE } from './terrain.ts'; import { G0 } from './universe.ts'; import { clone, flight, shape, type Design, type Inst } from './design.ts'; import { Vessel } from './vessel.ts';
export type Test = 'burn' | 'chute' | 'legs' | 'wind' | 'tilt';
export interface Frame { t: number; /** 船底離地 */ h: number; x: number; /** 傾斜（弧度，往右為正） */ a: number; v: number; fill: number; gone: number }
export interface Result { ok: boolean; head: string; say: string; rows: [string, string, boolean?][]; frames?: Frame[]; ship: Vessel; /** 畫面要標的東西 */ mark?: { com?: Vector3; full?: Vector3; cop?: Vector3; wind?: number; edge?: [number, number]; tilt?: number; bad?: number[]; thrust?: boolean } }
export interface Setup { stage: number; power: number; secs: number; body: string; /** 剩多少燃料 */ fuel: number; /** 只留返回的那一節 */ last: boolean; alt: number; down: number; side: number; slope: number; aoa: number; speed: number; airAlt: number }
export const SETUP: Setup = { stage: 0, power: 1, secs: 30, body: 'home', fuel: 1, last: true, alt: 3000, down: 4, side: 1, slope: 3, aoa: 5, speed: 200, airAlt: 2000 };
const Y = new Vector3(0, 1, 0), D = 57.2958, n1 = (x: number) => x.toFixed(1), kN = (x: number) => `${(x / 1000).toFixed(0)} kN`;
/** 能站人的天體 */ export const PLACES = BODIES.filter(b => !b.gas);
/** 找一塊平地；同一顆星球每次都是同一個地方，才能前後比較 */
const spots = new Map<string, Vector3>();
function flat(b: Body): Vector3 {
  const had = spots.get(b.id); if (had) return had; let best = SITE.up.clone(), bs = 1e9; const E = new Vector3(), N = new Vector3(), q = new Vector3();
  for (let i = 0; i < 260; i++) { const y = 1 - 2 * (i + .5) / 260, a = i * 2.39996, r = Math.sqrt(1 - y * y), d = new Vector3(r * Math.cos(a), y * .7, r * Math.sin(a)).normalize(), h = b.height(d); if (b.sea && h < 5 || b.lava !== undefined && h < b.lava + 30) continue; E.crossVectors(Y, d).normalize(); N.crossVectors(d, E); let k = 0; for (const L of [6, 30, 90]) for (const [x, z] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k = Math.max(k, Math.abs(b.height(q.copy(d).addScaledVector(E, x * L / b.radius).addScaledVector(N, z * L / b.radius).normalize()) - h) / L); if (k < bs) { bs = k; best = d; } }
  spots.set(b.id, best); return best;
}
/** 另外造一艘：照設定留下零件和燃料 */
function build(d: Design, o: Setup, last = o.last) {
  const s = new Vessel(flight(clone(d))); if (last) { const g = s.cmd.group; s.attached = s.attached.map((_, k) => k === g); } s.fuel = s.fuel.map(f => f * o.fuel); for (const [u, f] of s.solid) s.solid.set(u, f * o.fuel); s.throttle = 0; s.sas = 'off'; s.rebuild(); return s;
}
/** 放到某顆星球的空中。tilt：往右傾斜幾弧度 */
function hang(s: Vessel, b: Body, h: number, down: number, side: number, tilt: number) {
  s.body = b; s.phase = 'fly'; const d = flat(b); s.toInertial(d, s.r).multiplyScalar(b.radius + floor(b, d) + 1); const up = s.up(), right = new Vector3().crossVectors(Y, up).normalize(), axis = new Vector3().crossVectors(up, right);
  s.q.setFromUnitVectors(Y, up).premultiply(new Quaternion().setFromAxisAngle(axis, -tilt)); s.r.addScaledVector(up, h - s.radar()); s.v.set(b.spin * s.r.z, 0, -b.spin * s.r.x).addScaledVector(up, -down).addScaledVector(right, side); s.w.set(0, 0, 0); s.airborne = 9; s.maxAlt = 1; s.met = 1; s.events.length = 0;
  const from = s.toFixed(s.r).normalize(), R = s.toFixed(right.clone()); let gone = 0; return (): Frame => { gone = Math.max(gone, s.L.insts.filter(i => !s.on(i)).length); const p = s.toFixed(s.r), u = p.clone().normalize(), n = s.toFixed(s.nose()); return { t: s.met, h: s.radar(), x: u.clone().sub(from).dot(R) * b.radius, a: Math.atan2(n.dot(R), n.dot(u)), v: s.airVel().length(), fill: s.chuteFill, gone }; };
}
const over = (s: Vessel) => s.phase === 'landed' || s.phase === 'splashed' || s.phase === 'dead';
/** 有引擎要點的分節，照順序 */
export const burns = (s: Vessel) => s.design.stages.map((_, k) => k).filter(k => s.design.stages[k].some(u => s.L.insts.some(i => i.u === u && i.def.engine)));
/** 靠空氣才有推力的引擎：真空裡一點都沒有 */
const airy = (i: Inst) => { const e = i.def.engine!; return !!(e.rotor || e.jet || e.prop); };
/** 引擎點火：船固定在台座上 */
export function burn(d: Design, o: Setup): Result {
  const s = build(d, o, false), S = burns(s), k = S[Math.min(o.stage, S.length - 1)]; if (k === undefined) return { ok: false, head: '沒有引擎', say: '分節裡一具引擎都沒有。先裝引擎再來。', rows: [], ship: s };
  for (let j = 0; j <= k; j++) /* 和飛行時一樣：同一節先分離、再點火 */ for (const u of s.stages[j]) { const i = s.L.insts.find(x => x.u === u)!; if (i.def.dec) for (const g of s.under(i.group)) s.attached[g] = false; } s.rebuild(); const E = s.aero.engines.filter(e => s.stages[k].includes(e.u)); for (const e of E) s.lit.add(e.u); s.throttle = o.power;
  const dry = E.filter(e => !e.blocked && !s.fed(e.i)), shut = E.filter(e => e.blocked), run = E.filter(e => !e.blocked && s.fed(e.i)), en = (e: typeof E[0]) => e.i.def.engine!, pow = (e: typeof E[0]) => (e.i.def.solid ? 1 : o.power) * (e.i.node.tl ?? 1), air = (e: typeof E[0]) => en(e).thrust * pow(e) * Math.max(.02, en(e).ispSl) / en(e).ispVac;
  let T = 0, vac = 0, flow = 0; const tq = new Vector3(); let gim = 0; for (const e of run) { const t = air(e); T += t; if (!airy(e.i)) vac += en(e).thrust * pow(e); if (!en(e).rotor) flow += en(e).thrust * pow(e) / (en(e).ispVac * G0); tq.add(new Vector3(e.i.x, e.i.y, e.i.z).sub(s.com).cross(e.i.ax.clone().multiplyScalar(t))); gim += t * en(e).gimbal * Math.abs(e.i.y - s.com.y); }
  const solid = run.some(e => e.i.def.solid), liq = run.filter(e => !e.i.def.solid && !en(e).rotor), lf = liq.reduce((a, e) => a + en(e).thrust * pow(e) / (en(e).ispVac * G0), 0), tank = [...new Set(liq.map(e => s.source(e.i.group)))].reduce((a, g) => a + s.fuel[g], 0), tL = lf ? tank / lf : liq.length ? 0 : run.length && !solid ? o.secs : 0, tS = Math.max(0, ...run.filter(e => e.i.def.solid && pow(e) > 0).map(e => s.solid.get(e.u)! / (en(e).thrust * pow(e) / (en(e).ispVac * G0)))), time = Math.max(solid ? tS : 0, Math.min(o.secs, tL)), used = Math.min(tank, lf * Math.min(o.secs, tL)) + run.filter(e => e.i.def.solid && pow(e) > 0).reduce((a, e) => a + s.solid.get(e.u)!, 0);
  const W = s.mass * G0, twr = T / W, off = tq.length() / Math.max(1, T), first = k === S[0], tilt = tq.length() > gim + s.aero.torque, bad = [...dry, ...shut].map(e => e.i.k), low = first ? twr < 1.15 : Math.max(T, vac) / W < .25;
  return { ok: !bad.length && !low && !tilt, head: bad.length ? '有引擎沒有出力' : low ? '推力不夠' : tilt ? '推力歪了' : '點火正常', ship: s, mark: { bad, thrust: true },
    say: shut.length ? '標紅的引擎被下面的零件擋住了。把它下面的東西拿掉，或換到別的分節。' : dry.length ? '標紅的引擎沒有接到燃料。油箱要和它在同一節，中間不能隔著分離環。' : low ? first ? `推重比只有 ${twr.toFixed(2)}，${twr < 1 ? '離不開地面' : '爬升會很慢，浪費燃料'}。換大一點的引擎，或拿掉一些重量。` : '這一節推力很小。在軌道上可以用，只是點火要很久。' : tilt ? `推力中心偏了 ${(off * 100).toFixed(0)} 公分，引擎擺動和陀螺都修不回來。左右裝成對稱的。` : solid ? '固態引擎一點燃就會燒到完，時間和油門都管不住它。' : '台座收好了，可以升空。',
    rows: [['海平面推力', kN(T)], ['真空推力', kN(vac)], ['推重比', twr.toFixed(2), first && twr < 1.15], ['燃燒時間', `${time.toFixed(0)} 秒`], ['耗油', `${flow.toFixed(1)} 公斤／秒`], ['這次用掉', `${(used / 1000).toFixed(2)} 噸`], ['推力偏心', `${(off * 100).toFixed(0)} 公分`, tilt]] };
}
/** 降落傘投放：從空中丟下來，真的落到地面 */
export function chute(d: Design, o: Setup): Result {
  const b = BODIES.find(x => x.id === o.body)!, s = build(d, o), C = s.aero.insts.filter(i => i.def.chute || i.def.drogue), snap = hang(s, b, o.alt, 60, 0, .05), L: Frame[] = []; if (!C.length) return { ok: false, head: '沒有降落傘', say: o.last ? '返回的那一節沒有降落傘。' : '這艘船沒有降落傘。', rows: [], ship: s };
  if (!b.atm) return { ok: false, head: '傘張不開', say: `${b.name}沒有空氣，降落傘完全沒有作用。改用引擎減速。`, rows: [['空氣密度', '0']], ship: s, mark: {} };
  for (const i of C) s.chutes.add(i.u); s.chute = 'armed'; if (s.aero.insts.some(i => i.def.leg)) s.setGear(true); let near = 0, openAt = -1, ripped = false; for (let k = 0; k < 24_000 && !over(s); k++) { if (k % 5 === 0) L.push(snap()); s.advance(.05); if ((s.chute as string) === 'open' && openAt < 0) openAt = s.radar(); if (s.events.includes('chuteRip')) ripped = true; s.events.length = 0; if (s.phase === 'fly' && s.radar() > 5) near = s.airVel().length(); } L.push(snap());
  const lost = s.L.insts.filter(i => !s.on(i)).length - build(d, o).L.insts.filter(i => !build(d, o).on(i)).length, ok = s.phase !== 'dead' && over(s) && !lost;
  return { ok, head: ok ? '平安落地' : s.phase === 'dead' ? '撞毀了' : over(s) ? `掉了 ${lost} 個零件` : '還在飄', ship: build(d, o), frames: L, mark: {},
    say: ripped ? '傘在高速下被扯破了。晚一點開，或先用減速傘。' : openAt < 0 ? '傘還沒張開就落地了。空氣太薄，或開得太低。' : s.phase === 'dead' ? s.cause : ok ? `穩定速度 ${n1(near)} m/s，${near < 6 ? '很輕' : '還可以，但再重一點就危險了'}。` : `觸地 ${n1(s.touchSpeed)} m/s，有零件承受不住。多裝一具傘，或減輕重量。`,
    rows: [['落下重量', `${(s.mass / 1000).toFixed(2)} 噸`], ['開傘高度', openAt < 0 ? '沒有張開' : `${openAt.toFixed(0)} 公尺`, openAt < 0], ['穩定速度', `${n1(near)} m/s`], ['觸地速度', `${n1(s.touchSpeed)} m/s`, !ok], ['落下時間', `${s.met.toFixed(0)} 秒`]] };
}
/** 腳架墜落：用指定的速度碰地，看會不會倒 */
export function legs(d: Design, o: Setup): Result {
  const b = BODIES.find(x => x.id === o.body)!, s = build(d, o), leg = s.aero.insts.filter(i => i.def.leg || i.def.bag || i.def.roll); s.gear = true; s.rebuild(); const n0 = s.L.insts.filter(i => !s.on(i)).length, snap = hang(s, b, .4, o.down, o.side, o.slope / D), L: Frame[] = [];
  const low = [...s.aero.pts].sort((x, y) => x.p.clone().applyQuaternion(s.q).dot(s.up()) - y.p.clone().applyQuaternion(s.q).dot(s.up()))[0]; for (let k = 0; k < 1600 && !over(s); k++) { if (k % 2 === 0) L.push(snap()); s.advance(.02); s.events.length = 0; } L.push(snap());
  const lost = s.L.insts.filter(i => !s.on(i)).length - n0, end = L[L.length - 1], tip = Math.abs(end.a) > .7, dead = s.phase === 'dead', rest = over(s), ok = !dead && !lost && !tip && rest;
  return { ok, head: ok ? '站穩了' : tip || /翻倒/.test(s.cause) ? '翻倒了' : dead ? '撞壞了' : !lost && !rest ? '還在彈跳' : `掉了 ${lost} 個零件`, ship: build(d, o), frames: L, mark: { bad: low ? [low.i.k] : [] },
    say: ok ? `標出來的「${low?.i.def.name ?? ''}」先碰到地，之後站穩。` : !dead && !lost && !tip ? '這裡引力很小，彈起來要很久才會停。速度再慢一點，或裝魚叉錨。' : tip || /翻倒/.test(s.cause) ? '重心太高，腳太窄。把腳架往外、往下裝，或讓側向速度小一點。' : leg.length ? `「${low?.i.def.name}」先碰地，承受不住 ${n1(Math.hypot(o.down, o.side))} m/s。落地前再慢一點，或多裝幾支腳架。` : '沒有腳架，船底直接撞上地面。裝三支以上的腳架。',
    rows: [['最先碰地', low?.i.def.name ?? '－'], ['碰地速度', `${n1(Math.hypot(o.down, o.side))} m/s`], ['最後傾斜', `${Math.abs(end.a * D).toFixed(0)}°`, tip], ['掉落零件', dead ? '船艙毀損' : `${Math.max(0, lost)} 個`, dead || lost > 0], ['腳架', `${leg.length} 支`, leg.length < 3]] };
}
/** 風洞：船不動，讓空氣吹過來。用飛行時同一套逐零件公式，但不算引擎噴流 */
export function wind(d: Design, o: Setup): Result {
  const s = build(d, o, false), rho = BODIES.find(b => b.home)!.atm!.rho(o.airAlt), a = o.aoa / D, air = new Vector3(Math.sin(a), Math.cos(a), 0).multiplyScalar(o.speed), V = o.speed, m = V / 320, kq = .5 * rho, wave = 1 + .9 * Math.exp(-(((m - 1.05) / .28) ** 2));
  const load = (air: Vector3) => { const F = new Vector3(), T = new Vector3(), f = new Vector3(); for (const x of s.aero.aero) { const va = air.dot(x.i.ax); f.copy(x.i.ax).multiplyScalar(-kq * V * va * (va > 0 ? x.f : x.b) * wave); if (x.lat) f.addScaledVector(air, -kq * V * x.lat).addScaledVector(x.i.ax, kq * V * x.lat * va); if (x.n) { const vn = air.dot(x.n), k = Math.abs(vn) / (V + .01); f.addScaledVector(x.n, -kq * V * vn * x.i.def.fin! * 3 * (k < .3 ? 1 : Math.max(.42, 1 - (k - .3) * 1.6))); } F.add(f); T.add(x.c.clone().sub(s.com).cross(f)); } return { F, T }; };
  const { F, T } = load(air), dir = air.clone().normalize(), drag = -F.dot(dir), side = F.clone().addScaledVector(dir, drag).length(), turn = T.z * (o.aoa >= 0 ? 1 : -1), arm = s.com.y - s.aero.cLat.y, len = Math.max(1, s.aero.size * 2), k = arm / len, steady = o.aoa === 0 ? k > .02 : turn < 0;
  // 側向力乘上力臂等於力矩：由此反推壓力中心，和飛行時的表現一致
  return { ok: steady, head: steady ? '會自己擺正' : '會越偏越大', ship: s, mark: { com: s.com.clone(), cop: s.aero.cLat.clone(), wind: a },
    say: steady ? `氣動中心在重心後面 ${n1(Math.abs(arm))} 公尺，像箭一樣，機頭會轉回風裡。` : `氣動中心跑到重心前面了。在尾端加尾翼，或把重的東西往上移。${o.fuel > .5 ? '也試試把燃料調少再看一次。' : ''}`,
    rows: [['阻力', kN(drag)], ['側向力', kN(side)], ['動壓', `${(kq * V * V / 1000).toFixed(1)} kPa`], ['氣動中心', `重心${arm > 0 ? '後' : '前'} ${n1(Math.abs(arm))} 公尺`, !steady], ['擺正力矩', `${turn < 0 ? '擺正' : '偏開'} ${(Math.abs(turn) / 1000).toFixed(1)} kN·m`, !steady && o.aoa !== 0], ['估算範圍', '只算外形，沒算噴流']] };
}
/** 傾斜平台：滿油和空油各在幾度翻倒 */
export function tilt(d: Design, o: Setup): Result {
  const f = (fuel: number) => { const s = build(d, { ...o, fuel }); s.gear = true; s.rebuild(); const lo = s.aero.minY, foot = s.aero.pts.filter(p => p.p.y < lo + .25).map(p => p.p), h = s.com.y - lo; let best = 90; for (let i = 0; i < 24; i++) { const a = i * Math.PI / 12, e = Math.max(...foot.map(p => (p.x - s.com.x) * Math.cos(a) + (p.z - s.com.z) * Math.sin(a))); best = Math.min(best, Math.atan2(e, h) * D); } const xs = foot.map(p => p.x); return { s, h, a: best, edge: [Math.min(...xs), Math.max(...xs)] as [number, number], com: s.com.clone() }; };
  const F = f(1), E = f(0), w = Math.min(F.a, E.a), ok = w > Math.max(12, o.slope);
  return { ok, head: ok ? '站得穩' : '容易翻倒', ship: F.s, mark: { com: E.com, full: F.com, edge: F.edge, tilt: o.slope / D },
    say: w <= o.slope ? `平台傾斜 ${o.slope}° 時，重心已經落在支撐範圍外面，會往低的那邊倒。` : ok ? `${E.a < F.a ? '空油' : '滿油'}時比較容易倒，要斜到 ${w.toFixed(0)}° 才會翻。` : `斜 ${w.toFixed(0)}° 就會翻。把腳架往外裝，或把重的東西放低。`,
    rows: [['滿油翻倒角', `${F.a.toFixed(0)}°`, F.a < 12], ['空油翻倒角', `${E.a.toFixed(0)}°`, E.a < 12], ['滿油重心高', `${n1(F.h)} 公尺`], ['空油重心高', `${n1(E.h)} 公尺`], ['支撐寬度', `${n1(F.edge[1] - F.edge[0])} 公尺`]] };
}
export const RUN: Record<Test, (d: Design, o: Setup) => Result> = { burn, chute, legs, wind, tilt };
/** 側面輪廓：每個零件一個四邊形；腳架只畫線 */
export function outline(s: Vessel): { k: number; pts: [number, number][]; line: boolean }[] {
  const p = new Vector3(), at = (i: Inst, x: number, y: number): [number, number] => { p.set(x, y, 0).applyQuaternion(i.q); return [p.x + i.x, p.y + i.y]; };
  return s.L.insts.filter(i => s.on(i)).map(i => i.def.leg ? { k: i.k, line: true, pts: shape(i, true).map(q => [q.x, q.y] as [number, number]) } : { k: i.k, line: false, pts: [at(i, -i.r0, 0), at(i, i.r0, 0), at(i, i.r1, i.def.h), at(i, -i.r1, i.def.h)] });
}
