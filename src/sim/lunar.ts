import { solidsNear } from './solid.ts';
import { Vector3 } from 'three';
import { HOMEB, NEAR, SUN, EDGE } from './bodies.ts';
import { mare } from './moon.ts'; import { destOf, leaveAt, legOf } from './voyage.ts';
import { advise, autopilot, cargo, fmtT, type Advice, type Plan } from './guide.ts';
import { highRound, PE_HOME, peOf, along, brief } from './plan.ts';
import { onPath } from './patch.ts'; import { elements } from './orbit.ts';
import { Vessel } from './vessel.ts';
const cl = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
const A = (text: string, x: Partial<Advice> = {}): Advice => ({ text, dir: null, sas: 'hold', throttle: 0, stage: false, warp: 1, ...x });
/** 腳架是不是已經在最底下（下面沒有還掛著的推進節） */
export function legsFree(s: Vessel) { const I = s.aero.insts, L = I.filter(i => i.def.leg || i.def.roll); if (!L.length) return true; const y = Math.min(...L.map(i => i.y)); return !I.some(i => i.y < y - 2.6 && !i.def.leg && !i.def.roll); }
/** 丟掉下一節之後，剩下的船有沒有足夠的燃料自己落地 */
export function ownWay(s: Vessel) { const g = s.peek().dec[0]; if (g === undefined || s.hasLift) return false; const U = s.under(g), I = s.aero.insts.filter(i => !U.includes(i.group) && s.on(i)), E = I.filter(i => i.def.engine && !i.def.solid); if (!E.length || !I.some(i => i.def.leg || i.def.roll)) return false; const G = new Set(I.map(i => i.group)); let f = 0; for (const k of new Set(E.map(i => i.group))) f += s.fuel[k]; let m = 0; for (const i of I) m += i.def.mass; for (const k of G) m += s.fuel[k]; const e = E[0].def.engine!, B = s.body; return e.ispVac * 9.81 * Math.log(m / Math.max(1, m - f)) > Math.sqrt(B.mu / B.radius) * (B.atm ? .75 : 1.3) + 60 && E.reduce((a, i) => a + i.def.engine!.thrust * (i.node.tl ?? 1), 0) > m * B.g * 1.6; }
/** 太陽照得到、夠平、少石頭的降落點 */
function pick(s: Vessel, ahead: number, span = 6.2): Vector3 | null {
  const B = s.body, H = (q: Vector3) => B.height(q), N = s.r.clone().cross(s.v).normalize(), sun = s.sun.clone(), w = s.orbit.n; let best: Vector3 | null = null, bs = 1e9;
  for (let a = ahead; a < ahead + span; a += span / 310) {
    const p = s.r.clone().applyAxisAngle(N, a).normalize(), el = p.dot(sun); if (el < .26 || el > .85) continue; const d = p.applyAxisAngle(new Vector3(0, 1, 0), -(B.phase + B.spin * (s.t + a / w))), E = new Vector3(0, 1, 0).cross(d).normalize(), M = d.clone().cross(E), h = H(d); let k = 0; if (B.sea && h < 30 || B.lava !== undefined && h < B.lava + 25) continue;
    for (const L of [15, 60, 300]) for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k = Math.max(k, Math.abs(H(d.clone().addScaledVector(E, x * L / B.radius).addScaledVector(M, y * L / B.radius).normalize()) - h) / L);
    if (B.lava !== undefined) { let wet = false; for (const L of [80, 200, 400]) for (let j = 0; j < 8; j++) wet ||= H(d.clone().addScaledVector(E, L * Math.cos(j * .785) / B.radius).addScaledVector(M, L * Math.sin(j * .785) / B.radius).normalize()) < B.lava + 12; if (wet) continue; }
    const sc = k * 20 + (B === NEAR ? (1 - mare(d)) * 3 : 0) + a * .25 + Math.abs(el - .5) * 1.5; if (sc < bs) { bs = sc; best = d.clone(); } }
  return best;
}
/** 快到地面了：在附近挑一塊最平的地 */
/** 這個方向的地面上有沒有大岩石或地標；回傳最大那塊的半徑，沒有就是 0。m 是要留的空地 */
const rockAt = (s: Vessel, d: Vector3, m: number) => { const L = solidsNear(s.body.id, d.clone().multiplyScalar(s.body.radius + s.body.height(d)), m); let r = 0; for (const q of L) r = Math.max(r, q.r); return r; };
const under = (s: Vessel) => s.r.clone().normalize().applyAxisAngle(new Vector3(0, 1, 0), -(s.body.phase + s.body.spin * s.t));
function levelSpot(s: Vessel, reach: number): Vector3 {
  const B = s.body, a = -(B.phase + B.spin * s.t), Y = new Vector3(0, 1, 0), d = s.r.clone().normalize().applyAxisAngle(Y, a), E = Y.clone().cross(d).normalize(), M = d.clone().cross(E), at = (x: number, y: number) => d.clone().addScaledVector(E, x / B.radius).addScaledVector(M, y / B.radius).normalize(); let best = d, bs = 1e9;
  for (let r = 0; r <= reach; r += reach / 9) for (let q = 0; q < (r ? 14 : 1); q++) { const x = r * Math.cos(q * .4488), y = r * Math.sin(q * .4488), h = B.height(at(x, y)); if (B.sea && h < 5 || B.lava !== undefined && h < B.lava + 12) continue; let k = 0; for (const L of [5, 14, 40]) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) k = Math.max(k, Math.abs(B.height(at(x + i * L, y + j * L)) - h) / L); const rk = rockAt(s, at(x, y), 7), sc = k * 20 + r / reach * 1.2 + (rk ? 40 + rk : 0); if (sc < bs) { bs = sc; best = at(x, y); } }
  return bs > 1e8 && s.site ? s.site : best;
}
/** 執行機動點：先對準，時間到就點火，剩一點點時收小油門 */
/** 點火要提前多久：一般是燒的時間的一半；低軌道上長時間點火會先往下掉，就挑一個掉不進大氣（或地面）的提前量 */
const leads = new WeakMap<object, { at: number; k: number }>();
function early(s: Vessel, dv: Vector3, acc: number, half: number): number {
  const B = s.body, floor = B.radius + Math.max(B.atm?.top ?? 0, B.gas ? 0 : 5000); if (half < 40 || s.alt > B.radius) return half; const had = leads.get(s.node!); if (had && Math.abs(had.at - half) < half * .05) return half * had.k;
  const u = dv.clone().normalize(), ps = s.path(); let k = 1, best = -1e9; for (const f of [1, .85, .72, .6, .48, .36]) {
    const { p, r: r0, v: v0 } = onPath(ps, Math.max(s.t, s.node!.t - half * f)); if (p.body !== B) break; const r = r0.clone(), v = v0.clone(), h = half * 2 / 160; let low = 1e12; for (let i = 0; i < 160; i++) { const R = r.length(); low = Math.min(low, R); v.addScaledVector(r, -B.mu / R ** 3 * h).addScaledVector(u, acc * h); r.addScaledVector(v, h); }
    const o = elements(r, v, B.mu); if (r.dot(v) < 0) low = Math.min(low, o.pe); if (low > floor + 1500) { k = f; break; } if (low > best) { best = low; k = f; } }
  leads.set(s.node!, { at: half, k }); return half * k;
}
function burn(s: Vessel, why: string): Advice {
  why = s.node!.why ?? why; const n = s.node!, v = s.nodeVec(new Vector3()), L = v.length(), acc = s.maxThrust() / s.mass, done = L < (s.body === SUN ? .12 : .03) || n.rem && (L < .03 || L < 3 && s.nose().dot(v) < 0 || L < 1.2 && s.throttle === 0 && s.t > n.t + 120);
  if (done) { if (!n.rem) s.idleFix = s.t; s.node = null; s.cutoff = true; return A(`${why}：完成`); } if (s.shouldStage || acc <= 0 && s.thrustLater) return A('這一節燒完了，按空白鍵換下一節', { stage: true, sas: 'node' });
  if (acc <= 0) return A('沒有燃料執行這次變軌了', { sas: 'node' });
  if (!s.powered) return A('沒電了，船轉不過去。展開太陽能板或等曬到太陽；下次多帶發電零件', { sas: 'node', warp: 1 });
  if (s.hand && !n.rem && L > s.deltaV + 15 && /^(transfer|depart|home|capture|leave)$/.test(pl())) return A(`${why}要 ${L.toFixed(0)} m/s，燃料只剩 ${s.deltaV.toFixed(0)} m/s，${pl() === 'capture' ? '飛不到。這次停不下來，先飛掠過去看一眼' : '飛不到。留在軌道上很安全'}，下次多帶幾節燃料`, { sas: 'node' });
  const half = L / acc / 2, wait = n.t - (n.rem ? half : early(s, v, acc, half)) - s.t; if (wait > 0 && !n.rem) return A(`${why}：${fmtT(wait)}後朝機動標記點火`, { sas: 'node', warp: wait > 45 ? Math.min(1e6, Math.max(1, (wait - 30) / 2)) : 1 });
  return A(`${why}：朝機動標記加速，還差 ${L.toFixed(0)} m/s`, { sas: 'node', throttle: s.nose().dot(v) / L > (s.throttle > 0 ? .93 : .985) ? cl(L / acc / 1.5, .004, 1) : 0 });
}
const LABEL: Record<Plan, string> = { transfer: '出發', fix: '航向修正', fixHome: '返航修正', capture: '進入環繞軌道', circ: '圓化軌道', home: '離開這裡', meet: '會合', depart: '星際出發', reaim: '航向修正', trim: '近點修正', leave: '離開太陽系' };
/** 正在替哪艘船想辦法；上次問的是哪一種航線記在船上，換船、讀檔都不會弄混 */
let cur: Vessel | null = null; const pl = () => (cur?.asked ?? 'transfer') as Plan;
const ask = (p: Plan, text: string): Advice => { if (cur) cur.asked = p; return A(`${text}。按 P 讓電腦算好機動點`, { plan: p, sas: 'prograde' }); };
/** 登月各階段的建議；回 null 表示交還給一般導引 */
export function moonAdvise(s: Vessel): Advice | null {
  const was = cur; cur = s; const a = s.target === 'beyond' ? outOf(s) : stepOf(s); cur = was; if (a && a.throttle > 0 && !a.stage && s.phase === 'fly' && s.shouldStage) return { ...a, text: '這一節燒完了，按空白鍵換下一節', stage: true }; return a;
}
/** 飛出太陽系：從行星軌道甩出去，在太陽軌道上補足速度，之後就一直滑行 */
function outOf(s: Vessel): Advice | null {
  if (s.phase !== 'fly') return null; const B = s.body, o = s.orbit, dry = s.maxThrust() <= 0 && !s.thrustLater;
  if (B === SUN) {
    const R = s.r.length(), need = Math.sqrt(2 * SUN.mu / R) * 1.01 - s.v.length(), left = EDGE - R; if (s.node) return burn(s, LABEL[pl()]);
    if (s.feats.has('echo')) return A('它不會停，也不會回來了。這盞燈會一直往前飛', { sas: 'prograde', warp: 1e6 }); if (s.feats.has('edge')) return A('已經離開太陽系。再往外一點，訊號就要聽不見了', { sas: 'prograde', warp: 1e6 });
    if (need <= 0 || s.throttle === 0 && s.feats.has('escape')) return s.throttle > 0 ? (s.cutoff = true, A('速度夠了，太陽拉不住它了。關閉引擎')) : A(`太陽拉不住它了。離太陽系邊緣還有 ${(left) >= 1e8 ? ((left) / 1e8).toFixed(0) + ' 億公尺' : '不到 1 億公尺'}，加快時間慢慢滑過去`, { sas: 'prograde', warp: Math.min(1e6, Math.max(1, left / s.v.length() / 5)) });
    if (dry) return A(`還差 ${need.toFixed(0)} m/s 才逃得出太陽。飛過環冠或靛淵旁邊，可以借它們的力`, { sas: 'prograde', warp: 1e5 }); return A(`順著前進方向加速，還差 ${need.toFixed(0)} m/s 就能逃離太陽`, { sas: 'prograde', throttle: s.nose().dot(s.v) / s.v.length() > .985 ? 1 : 0 });
  }
  if (s.alt < (s.node ? 58_000 : B.home ? 71_000 : 0)) return null; if (s.node) return burn(s, LABEL[pl()]);
  if (o.e >= 1) { const t = s.path()[0].t1 - s.t; return A(`正在離開${B.name}。${fmtT(t)}後進入太陽軌道`, { sas: 'prograde', warp: Math.min(1e5, Math.max(1, t / 3)) }); }
  if (B.parent === SUN) return dry ? A('沒有燃料離開軌道了') : ask('leave', '已進入軌道。下一步是甩開太陽，一去不回'); return dry ? A('沒有燃料離開軌道了') : A(`先離開${B.name}：順著前進方向加速`, { sas: 'prograde', throttle: s.nose().dot(s.v) / s.v.length() > .985 ? 1 : 0 });
}
function stepOf(s: Vessel): Advice | null {
  if (s.phase === 'dead' || s.phase === 'splashed') return null; const B = s.body, dest = destOf(s);
  // 等窗口等太久，又被衛星撈回來：先避開，再重算
  if (!B.home && B !== SUN && !B.atm && !B.gas && s.phase === 'fly' && (s.feats.has('land:' + B.id) || s.feats.has('round:' + B.id)) && (s.orbit.e >= 1 || !!s.node && /^(depart|home)$/.test(pl()) && s.alt > B.railAlt * 2) && s.orbit.pe < B.radius + 1500 && s.v.dot(s.r) < 0 && s.maxThrust() > 0) { s.node = null; return A(`這條路會撞上${B.name}！朝外加速避開`, { dir: s.up(), fine: true, sas: 'guide', throttle: 1 }); }
  // 離開衛星後又被它撈回來，軌道會落地：橫著推一把，讓近點離開地面
  if (!B.home && B !== SUN && !B.gas && s.phase === 'fly' && (s.feats.has('land:' + B.id) || s.feats.has('round:' + B.id)) && s.alt > 60_000 && s.v.dot(s.r) < 0 && s.orbit.pe < B.radius + (s.throttle > 0 ? 25_000 : 1500) && s.maxThrust() > 0) { s.node = null; const u = s.up(), d = s.v.clone().addScaledVector(u, -s.v.dot(u)); if (d.lengthSq() < 1) d.set(0, 1, 0).cross(u); return A(`這條路會撞上${B.name}！橫著加速，從旁邊繞過去`, { dir: d.normalize().addScaledVector(u, .25).normalize(), fine: true, sas: 'guide', throttle: 1 }); }
  // ——— 繞太陽 ———
  if (B === SUN) {
    if (s.node) return burn(s, LABEL[pl()]); if (!dest) return null; const T = legOf(s)!, m = s.path().find(p => p.body === T), t = m ? m.t0 - s.t : s.eta - s.t;
    if (m) { const pe = m.o.pe - T.radius, P = peOf(T); if ((!T.gas || t < 4000 || s.t - s.idleFix < 2e5 || along(T, m.r, m.v) > .5) && Math.abs(pe - P) < Math.max(80_000, P * .4, (t - 3e5) * 3, s.t - s.idleFix < 2e5 ? T.soi * .3 : 0) || t < 4000) return A(`星際滑行。${fmtT(t)}後進入${T.name}的引力圈`, { sas: 'prograde', warp: Math.min(1e6, Math.max(1, (t > 3.2e5 ? t - 3e5 : t) / 4)) }); if (s.maxThrust() <= 0 && !s.thrustLater) return A(`沒有燃料修正航向了，會從${T.name}旁邊掠過`); return ask('fix', `對準${T.name}，近點要在 ${(P / 1000).toFixed(0)} km 左右`); }
    if (s.maxThrust() <= 0 && !s.thrustLater) return A('沒有燃料修正航向了'); const left = s.eta - s.t; if (left > 2e4 && s.t - s.idleFix < Math.max(1e4, left * .25)) return A(`朝${T.name}滑行，航向已經很準了，靠近一點再修`, { sas: 'prograde', warp: Math.min(1e6, Math.max(1, left / 12)) }); return ask('reaim', `航向還沒對準${T.name}`);
  }
  if (B === HOMEB) {
    if (s.phase !== 'fly' || s.alt < (s.node ? 58_000 : 71_000)) return null; if (s.node) return burn(s, LABEL[pl()]); const o = s.orbit;
    if (dest === HOMEB) { const pe = o.pe - HOMEB.radius; if (Math.abs(pe - PE_HOME) > 7000 && s.alt > 1.5e6 && (s.maxThrust() > 0 || s.thrustLater) && (o.pe < 2e7 || o.e >= 1)) return ask('fixHome', '返航的近地點要在 33 km 左右'); return pe < 60_000 ? null : A('近地點還在大氣層外，逆行減速讓它低於 35 km', { sas: 'retrograde', throttle: 1 }); }
    if (!dest) return null;
  }
  if (B !== NEAR && dest && (dest === B || legOf(s)!.parent === B) && !s.node && s.phase === 'fly' && s.orbit.e >= 1 && s.orbit.tPe > 5000 && s.orbit.tPe < 1e9 && !s.feats.has('land:' + B.id) && (s.maxThrust() > 0 || s.thrustLater)) { const P = peOf(B), pe = s.orbit.pe - B.radius; if (Math.abs(pe - P) > Math.max(2500, P * .1) || B.gas && s.orbit.tPe > 1e5 && s.t - s.idleFix > 1e5 && along(B, s.r, s.v) < .3) return ask('trim', `把近點調到 ${(P / 1000).toFixed(0)} km`); }
  // ——— 還要去更遠的地方 ———
  if (dest && dest !== B && s.phase === 'fly' && (B === HOMEB || B.gas || !s.feats.has('land:' + B.id) && !s.feats.has('round:' + B.id) && !s.guests)) {
    const T = legOf(s)!, o = s.orbit; if (s.node) return burn(s, LABEL[pl()]); const dry = s.maxThrust() <= 0 && !s.thrustLater;
    if (T === SUN || T.parent === SUN && T !== B) { if (o.e >= 1) { if (s.path()[0].end === 'out') { const t = s.path()[0].t1 - s.t; return A(`正在離開${B.name}。${fmtT(t)}後進入太陽軌道`, { sas: 'prograde', warp: Math.min(1e5, Math.max(1, t / 3)) }); } if (o.tPe < 1e8) return ask('capture', `接近${B.name}，先進入環繞軌道`); } else if (o.ap > B.soi) { const t = s.path()[0].t1 - s.t; return A(`正在離開${B.name}`, { sas: 'prograde', warp: Math.min(1e5, Math.max(1, t / 3)) }); } if (dry) return null; return ask('depart', `已進入軌道，下一步等窗口飛往${dest === HOMEB ? '母星' : dest.name}`); }
    const close = (s.path()[0].near[T.id]?.d ?? 1e12) < T.soi * 5 || s.path().some(p => p.body === T), retry = s.t - s.idleFix < 900;
    if (o.e >= 1 && B !== HOMEB && (B.gas || !(T.parent === B && close))) return isFinite(o.tPe) ? ask('capture', `接近${B.name}，在近點減速進入軌道`) : A('速度太快，會飛離這裡。逆行減速', { sas: 'retrograde', throttle: 1 });
    const m = s.path().find(p => p.body === T); if (m) { const P = peOf(T), pe = m.o.pe - T.radius; if (Math.abs(pe - P) < Math.max(7000, P * .3)) { const t = m.t0 - s.t; if (t < 2400 && !dry && brief(s)) return ask('capture', `${T.name}很小，一下就會飛過去，先把煞車的機動點排好`); return A(`滑行前往${T.name}。${fmtT(t)}後進入它的引力圈`, { sas: 'prograde', warp: Math.min(1000, Math.max(1, t / 3)) }); } if (dry) return A(`沒有燃料修正航向了，會從${T.name}旁邊掠過`); return ask('fix', `需要小幅修正航向，讓近點在 ${(P / 1000).toFixed(0)} km 左右`); }
    if (dry) return null; if (o.ap < T.a * .7 || B !== HOMEB && (!close || retry)) return ask('transfer', `已進入軌道，下一步是飛往${T.name}`); return ask('fix', `航向還沒對準${T.name}`);
  }
  if (B === HOMEB) return null; if (B.gas) { if (s.node) return burn(s, LABEL[pl()]); return s.orbit.e >= 1 ? isFinite(s.orbit.tPe) ? ask('capture', `接近${B.name}，在近點減速進入軌道`) : A('已經飛過近點，立刻逆行減速', { sas: 'retrograde', throttle: 1 }) : A(`正在環繞${B.name}。它沒有地面可以降落，按 O 做觀測，再決定下一站`, { sas: 'prograde' }); } const R = B.radius;
  const up = s.up(), o = s.orbit, east = new Vector3(0, 1, 0).cross(up).normalize(), pe = o.pe - R, ap = o.ap - R, vs = s.v.dot(up), h = s.radar();
  const back = s.homer && s.order?.ret !== false && cargo(s) < 0 && s.feats.has('dropped') || !s.hand && s.order?.k === 'back';
  if (s.phase === 'landed' && !s.crew && !back) return s.rope ? A('探測車放到地面了，按 Y 切斷吊索，再按 ] 切過去開', { sas: 'off', done: true }) : cargo(s) >= 0 ? A('平安著陸。按空白鍵放開探測車，再按 ] 切過去開', { sas: 'off', drop: true }) : A(s.feats.has('deploy') ? '載具放出去了，按 ] 切過去開' : s.hasArm && s.wheels > 1 ? `到${B.name}了。W／S 開車，停穩後按 E 採樣` : `到${B.name}了`, { sas: 'off', done: s.still0 > 5 });
  if (!s.crew && !back && s.phase === 'fly' && h < 60 && s.feats.has('dropped') && s.feats.has('land:' + B.id) && !s.throttle) return A(s.rope ? '按 Y 切斷吊索，再按 ] 切過去開車' : '載具放出去了，按 ] 切過去開', { sas: 'hold' });
  if (s.phase === 'landed') { if (s.crew && (!s.feats.has('sample') || !s.feats.has('flag'))) return A(`你在${B.name}上了。按 E 出艙走走，插旗、採一塊石頭`, { eva: true, sas: 'off' }); if (s.deltaV < Math.sqrt(B.mu / B.radius) * 1.12) return A(`剩下的燃料回不到軌道，先別起飛。${B.name}成了這艘船的家，下次多帶幾節燃料來接他們`, { sas: 'off' }); return A('準備好就點火起飛（Z），先直上再往東壓低', { throttle: 1, dir: up, fine: true, sas: 'guide', gear: s.gear }); }
  if (s.node) return burn(s, LABEL[pl()]);
  const lifted = s.feats.has('land:' + B.id) || s.feats.has('round:' + B.id) || s.guests > 0 || s.order?.k === 'back' && !s.hand, P = B.parent!, thin = B.atm?.top ?? 0, HI = Math.max(16_000, thin + 9000);
  if (lifted) {
    // 等窗口時又被它拉回來，而且會撞上：往旁邊推一下，從上面掠過去
    if ((!isFinite(o.ap) || o.ap > B.soi) && vs < 0 && pe < thin + 4000 && h > 400) { const hv = s.airVel().addScaledVector(up, -s.airVel().dot(up)), dir = hv.length() > 1 ? hv.normalize() : east.clone(); return A(`又繞回${B.name}了，再不躲會撞上。朝標記推一下，讓近點高過 5 km`, { dir, sas: 'guide', throttle: s.nose().dot(dir) > .96 ? .4 : 0 }); }
    if (!isFinite(o.ap) || o.ap > B.soi) { const t = s.path()[0].t1 - s.t; return A(`離開${B.name}。${fmtT(t)}後回到${P.name}的引力圈`, { sas: 'prograde', warp: Math.min(1000, Math.max(1, t / 3)) }); }
    if ((s.orbited || pe > Math.max(8000, thin)) && P.parent === SUN && P !== HOMEB && dest === HOMEB) { const k = 'wait:' + B.id; if (!s.feats.has(k)) { s.feats.add(k); s.eta = leaveAt(s); } const w = s.eta - s.t; if (w > 0) return A(`在${B.name}軌道上等回家的窗口，還要 ${fmtT(w)}`, { sas: 'prograde', warp: Math.min(1e6, Math.max(1, w / 4)) }); }
    if (s.orbited || pe > Math.max(8000, thin)) return P === SUN ? ask('depart', `回到${B.name}軌道了，下一步等窗口回家`) : ask('home', `回到${B.name}軌道了，下一步是回家`);
    if (s.shouldStage) return A('燃料用完，按空白鍵換下一節', { stage: true });
    if (ap < (!thin ? HI : s.throttle > 0 ? HI + 5000 : thin + 1500)) { const p = h < 150 ? 90 : thin ? cl(82 - h / 300, 14, 82) : cl(46 - h / 7000 * 40, vs < 20 ? 40 : 6, 46), d = up.clone().multiplyScalar(Math.sin(p / 57.3)).addScaledVector(east, Math.cos(p / 57.3)); return A(`往東壓低，目標仰角 ${p.toFixed(0)}°，直到遠點 ${(HI / 1000).toFixed(0)} km`, { dir: d, fine: true, sas: 'guide', throttle: thin && s.maxThrust() / s.mass > 16 ? 16 * s.mass / s.maxThrust() : 1, gear: h > 30 ? false : s.gear }); }
    if (thin && s.alt < thin && vs > 0) return A('關引擎，滑行穿出大氣', { sas: 'prograde', warp: 4 });
    return s.alt > B.railAlt || o.tAp > 0 ? { ...ask('circ', '滑行到遠點，再加速成圓軌道') } : A('');
  }
  if ((o.e >= 1 || ap > B.low + 51_000) && pe > (thin || 6000)) {
    const enc = o.tPe; if (!isFinite(enc)) return A('已經飛過近點，立刻逆行減速', { sas: 'retrograde', throttle: 1 });
    if (highRound(s)) return ask('capture', `已經繞著${B.name}轉了，但軌道太高，先把近點降到 ${(peOf(B) / 1000).toFixed(0)} km`);
    return ask('capture', `正在接近${B.name}，近點 ${(pe / 1000).toFixed(0)} km`);
  }
  if (B.atm && B.atm.rho(0) > 1) return dive(s, up, vs, h, pe);
  if (thin && s.chute === 'packed' && h < 9000 && h > 900 && vs < -20 && s.airVel().length() < 420 && s.peek().chute && !s.peek().dec.length) return A('空氣稀薄，提早開傘幫忙減速（空白鍵）', { stage: true, sas: 'retrograde' });
  // 下面掛著的推進段沒有腳架，後面又有自己的著陸引擎：先丟掉它，免得整枚火箭站在地上
  if (!s.feats.has('descent:' + s.body.id) && !legsFree(s) && s.peek().dec.length && s.throttle === 0 && s.orbit.e < 1 && ownWay(s)) return A('入軌了，拋掉推進段，換著陸器自己的引擎（空白鍵）', { stage: true, sas: 'retrograde' });
  if (thin && !s.feats.has('descent:' + s.body.id)) { const q = glide(s, up, vs, h, pe); if (q) return q; }
  return descend(s, up, vs, h);
}
/** 海比陸地多的星球：先算一次從這裡減速會落在前方多遠，再等陸地轉到那個位置 */
function dryLand(s: Vessel): number {
  const B = s.body, c = new Vessel(s.design); c.restore(s.snap()); c.order = s.order && { ...s.order }; c.feats.add('dry:' + B.id); c.eta = 0; let t = 0, sum = 0; const N = s.r.clone().cross(s.v).normalize(), p = c.r.clone().normalize(), q = new Vector3(), T0 = performance.now();
  while (c.phase === 'fly' && c.radar() > 2500 && t < 6000 && performance.now() - T0 < 1500) { const a = advise(c); autopilot(c, a, .1); const h = .1 * (c.canRail ? Math.min(5, Math.max(1, a.warp)) : 1); c.advance(h); t += h; c.forks.length = c.events.length = c.drops.length = 0; q.copy(c.r).normalize(); sum += p.angleTo(q); p.copy(q); }
  const P = s.orbit.period, Y = new Vector3(0, 1, 0), at = (w: number, da: number) => B.height(s.r.clone().normalize().applyAxisAngle(N, w / P * Math.PI * 2 + sum + da).applyAxisAngle(Y, -(B.phase + B.spin * (s.t + w + t))));
  for (let w = 90; w < P * 1.3; w += P / 400) if ([-.05, -.03, -.015, 0, .015, .03, .05].every(x => at(w, x) > 15)) return s.t + w; for (let w = 90; w < P * 1.3; w += P / 400) if ([-.02, 0, .02].every(x => at(w, x) > 10)) return s.t + w; return 0;
}
/** 濃厚大氣：煞出軌道後交給空氣和降落傘 */
function dive(s: Vessel, _up: Vector3, vs: number, h: number, pe: number): Advice {
  const B = s.body, V = s.airVel().length(), n = s.peek(); if (B.sea && !s.hand && s.orbited && pe > B.atm!.top * .45 && s.throttle === 0) { const k = 'dry:' + B.id; if (!s.feats.has(k)) { s.feats.add(k); s.eta = dryLand(s); } if (s.eta - s.t > 2) return A(`等陸地轉到前面，${fmtT(s.eta - s.t)}後減速`, { sas: 'retrograde', warp: Math.min(50, Math.max(1, (s.eta - s.t) / 4)) }); }
  if (s.orbited && pe > B.atm!.top * .45) return s.maxThrust() > 0 || s.thrustLater ? A(`逆行減速，讓近點落進${B.name}的大氣`, { sas: 'retrograde', throttle: s.nose().dot(s.v) / s.v.length() < -.985 ? 1 : 0, stage: s.shouldStage }) : A('沒有燃料離開軌道了');
  const hot = n.dec.length > 0 && V > 280 && s.under(n.dec[0]).some(g => s.L.insts.some(i => i.group === g && i.def.shield && s.on(i)));
  if (n.dec.length && s.phase === 'fly' && !hot) return A(s.maxThrust() > 0 || h > B.atm!.top ? '按空白鍵分離推進節，只留下返回艙' : '夠慢了，丟掉隔熱盾（空白鍵）', { stage: true, sas: 'retrograde' }); if (h > B.atm!.top) return A('隔熱盾朝前，準備衝進濃霧', { sas: 'retrograde', warp: 20 }); if (s.chute === 'packed' && n.chute && !n.dec.length && V < 330 && h < 30_000) return A('夠慢了，按空白鍵開傘', { stage: true, sas: 'retrograde' });
  return A(s.chute === 'packed' ? '保持逆行，讓隔熱盾擋住高溫' : `空氣很濃，慢慢飄下去（${Math.abs(vs).toFixed(0)} m/s）`, { sas: s.chute === 'packed' ? 'retrograde' : 'off', warp: 4, gear: h < 2000 ? true : s.gear });
}
/** 稀薄大氣：近點先落進空氣裡，關著引擎讓阻力煞車，低空才點火。比在高空把速度全煞掉省很多燃料 */
function glide(s: Vessel, up: Vector3, vs: number, h: number, pe: number): Advice | null {
  const B = s.body, am = s.maxThrust() / s.mass; if (am <= 0) return null; const V = s.airVel().length();
  if (pe > B.atm!.top * .12) {
    const N = s.r.clone().cross(s.v).normalize(), el = up.clone().applyAxisAngle(N, 1.35).dot(s.sun), ready = s.throttle > 0 || el > .3 && el < .85 || pe < B.atm!.top;
    if (!ready) return A(`在${B.name}軌道上，等降落的那一面天亮`, { sas: 'retrograde', warp: 50 });
    return A(`逆行減速，讓近點落進${B.name}的大氣`, { sas: 'retrograde', throttle: s.nose().dot(s.v) / s.v.length() < -.985 ? 1 : 0, stage: s.shouldStage });
  }
  if (!legsFree(s) && s.peek().dec.length) return A('進大氣前先拋掉推進節，換著陸引擎（空白鍵）', { stage: true, sas: 'retrograde' });
  if (h > 2500 && (vs > -5 || h / -vs > V / (am * .8) * 1.35 + 14)) return A(`關著引擎往下滑，讓空氣幫忙減速（${V.toFixed(0)} m/s）`, { sas: 'retrograde', warp: h > B.atm!.top ? 20 : 4 });
  s.feats.add('descent:' + s.body.id); s.site = pick(s, V * V / (2 * Math.min(am * .8, 9)) / B.radius, .02); return null;
}
/** 動力下降：邊減水平速度邊控制下沉率，最後垂直輕放 */
function descend(s: Vessel, up: Vector3, vs: number, h: number): Advice {
  if (s.shouldStage) return A('這一節燒完了，按空白鍵換下一節', { stage: true, sas: 'retrograde' }); const am = s.maxThrust() / s.mass;
  if (am <= 0) return A('沒有推力了……');
  const vel = s.airVel(), vh = vel.clone().addScaledVector(up, -vel.dot(up)), H = vh.length(), low = h < 5500 && H < 260;
  if (low && !legsFree(s) && s.peek().dec.length) return A('拋掉推進節，換著陸引擎（空白鍵）', { stage: true, sas: 'retrograde' });
  const R0 = s.body.radius, brake = H * H / (2 * Math.min(am * .82, 7)); if (H > 400 && !s.feats.has('descent:' + s.body.id) && s.orbit.pe < R0 + 2500) { s.site = pick(s, brake / R0, .02); s.feats.add('descent:' + s.body.id); }   // 軌道已經撞進地面：沒有時間挑地方，馬上煞車
  if (!s.site) s.site = pick(s, brake / R0 + .12);
  let to = new Vector3(), d = 0; if (s.site) { to = s.toInertial(s.site, new Vector3()); d = Math.acos(cl(to.dot(up), -1, 1)); to.addScaledVector(up, -to.dot(up)).normalize(); if (to.dot(vh) < 0 && d > .4) d = Math.PI * 2 - d; d *= s.r.length(); }
  if (H > 400 && !s.feats.has('descent:' + s.body.id) && d > brake + 2500) { const t = (d - brake - 2500) / H; return A(`在${s.body.name}軌道上。${fmtT(t)}後開始減速下降`, { sas: 'retrograde', warp: Math.min(100, Math.max(1, t / 3)) }); }
  s.feats.add('descent:' + s.body.id); const ho = s.hand, B = s.body, G = B.g, tiny = G < .9, moon = B === NEAR, g = B.mu / s.r.lengthSq() - H * H / s.r.length(), goal = new Vector3(); if (!tiny && !moon && H < 90 && h < 3500 && h > 300 && !s.feats.has('flat:' + B.id)) { s.feats.add('flat:' + B.id); s.site = levelSpot(s, Math.min(1400, h * .45)); }
  // 岩石靠近了才看得到：一路檢查落點和正下方，有東西擋著就換地方
  let over = 0; if (!ho && h < 3000 && H < 150) { const c = s.dodge ??= { t: -1, over: 0, on: false }; if (Math.abs(s.t - c.t) > .25) { c.t = s.t; const me = under(s); c.over = rockAt(s, me, 5); if (c.over || (c.on || !tiny && !moon) && s.site && rockAt(s, s.site, 6)) { if (!c.on || !s.site || rockAt(s, s.site, 6)) { let q: Vector3 | null = null; for (const R of [30, 90, 260, 700]) { const p = levelSpot(s, R); if (!rockAt(s, p, 6)) { q = p; break; } } if (q) { s.site = q; c.on = true; to = s.toInertial(q, new Vector3()); d = Math.acos(cl(to.dot(up), -1, 1)); to.addScaledVector(up, -to.dot(up)).normalize(); d *= s.r.length(); } } } } over = c.over; }
  const dodge = !ho && !!s.dodge?.on;
  if (tiny && !over && h < 400 && vs < (ho ? 1 : .4) && H < (ho ? 3 : 1.3) && 2 * G * Math.max(0, h) + vs * vs < (ho ? 11 : 7)) return A(`${B.name}的引力很小，關掉引擎，讓船自己慢慢飄下去`, { dir: up.clone(), fine: true, sas: 'guide', gear: true, warp: 4 });
  if (ho && !tiny && vs < .6 && H < 1.8 && 2 * G * Math.max(0, h) + vs * vs < 11) { if (h < .35) s.cutoff = true; return A('夠低也夠慢了，關掉引擎，讓腳架接住', { dir: up.clone(), fine: true, sas: 'guide', gear: true }); }
  if (dodge && H < 300 && h > 8) goal.copy(to).multiplyScalar(Math.min(tiny ? 6 : 40, Math.sqrt((tiny ? G : 1.6) * d), d * .15, over ? 99 : Math.max(.5, h * .06))); else if (!tiny && s.site && H < 300 && h > 60) goal.copy(to).multiplyScalar(Math.min(60, Math.sqrt(1.6 * d), d * .12 + .3, Math.max(0, h - 60) * .035));
  const ab = Math.max(ho ? .3 : .6, Math.min(ho ? 99 : 5, (am - G) * (ho ? .16 : .42))), hz = Math.max(0, h - 3 - (ho ? Math.max(0, -vs) * 1.4 : 0)), prof = -Math.min(B.atm ? Math.min(280, 45 + h * .011) : ho ? 190 : 110, Math.sqrt(2 * ab * hz) * .9 + (ho ? 1.7 : 1.1)), T = H / Math.max(1, am * .8), v0 = H > 120 ? Math.max(prof, -Math.max(0, h - 2200) / Math.max(12, T)) : prof, v1 = !moon && h < 700 && H > 5 + h * .09 ? Math.max(v0, -Math.max(0, h - 14) * .12) : v0, vd = over && h < over * 3 + 60 ? Math.max(v1, h < over * 1.6 + 14 ? 1.5 : -Math.max(1, (h - over * 1.6 - 14) * .1)) : v1;   // 正下方是岩石：先停住，移開了再下去
  // 引力太弱，光等它拉要等很久，還可能越飄越高：高處先朝地面推一把，再關引擎滑下去
  if (tiny && (h > 1800 || vs > 1.5 && h > 25) && H < 25) { const vt = Math.min(60, Math.sqrt(2 * ab * h) * .45); if (vs > -vt * (s.throttle > 0 ? 1 : .5)) { const d = up.clone().multiplyScalar(-(vs + vt)).addScaledVector(vh, -1).normalize(), on = s.nose().dot(d) > .95; return A(`${B.name}的引力很弱，朝地面輕推一下，下沉到 ${vt.toFixed(0)} m/s 就關引擎`, { dir: d, fine: true, sas: 'guide', throttle: on ? cl((vs + vt) / am / 3, .05, .5) : 0 }); } if (h > 1800 && vs > vd) return A(`關著引擎滑下去，離地 ${(h / 1000).toFixed(1)} km`, { dir: up.clone(), fine: true, sas: 'guide', warp: cl((h - 1800) / Math.max(5, -vs) / 4, 1, 10) }); }
  const err = goal.sub(vh), acc = err.multiplyScalar(H > 120 ? .6 : .5); let av = g + (vd - vs) * (ho ? h < 60 ? .5 : .35 : .9) + (h > 4 && vd === prof && vd > (ho ? -189 : -109) && vs < vd + (ho ? 4 : 1) ? ab * .8 : 0); const ahm = Math.sqrt(Math.max(.01, (am * .97) ** 2 - cl(av, 0, am * .9) ** 2)); if (acc.length() > ahm) acc.setLength(ahm);
  if (tiny && H < 120) { const m = h < 700 ? G * (h < 25 ? .25 : .7) : Math.max(.5, H * .06); if (acc.length() > m) acc.setLength(m); } else if (h < 700) { const m = moon ? Math.max(.25, av) * (h < 25 ? .22 : .5) : Math.max(.5, Math.min(am * .2, 3)) * (h < 12 ? .3 : 1); if (acc.length() > m) acc.setLength(m); if (!moon && vs < 2) av = Math.max(av, acc.length() * .6); } acc.addScaledVector(up, Math.max(tiny ? (h < 1800 ? G * .45 : g * .3) : .15, av)); const L = acc.length(), dir = acc.divideScalar(L);
  const flat = h < 2.2 && Math.abs(vs) < .8; if (h < .35 && Math.abs(vs) < 2.5) s.cutoff = true; const text = H > 120 ? `逆行減速：水平速度 ${H.toFixed(0)} m/s，高度 ${(h / 1000).toFixed(1)} km` : h > 60 ? `下降到 ${h.toFixed(0)} m，下沉速度維持在 ${Math.abs(vd).toFixed(0)} m/s 以內` : '輕輕放下去，觸地後關引擎（X）';
  return A(text, { dir, fine: true, sas: 'guide', gear: h < 3000 ? true : s.gear, throttle: flat || h < .3 ? 0 : s.nose().dot(dir) > .9 || h < 300 ? cl((!ho && H > 60 && h > 3500 && d > brake ? Math.min(L, 7.6 + g) : L) / am, 0, 1) : 0 });
}
