import { HOMEB as HOMEB0 } from '../src/sim/bodies.ts';
import { found, fuelIn, fuelRoom, link, measure, members, pour, rates, refuel, run as runBase, stops, sunAt, dayOf, unlink, unload } from '../src/sim/outpost.ts'; import { path as netPath } from '../src/sim/net.ts'; import { haul, loadFor, newPlan, prove, turnBack, windowIn, phaseOf, type Route, type Run } from '../src/sim/route.ts'; import { BODY, DAY } from '../src/sim/bodies.ts';
import { fresh as person0, hire, legacy, pickCrew, ready as readyCrew, START } from '../src/sim/people.ts'; import { bridge, call as callHelp, crisis, move as moveCrew, review, room, wreckOf, type Case } from '../src/sim/rescue.ts'; import { loadWorld, once } from '../src/sim/world.ts'; import { orbit as putOrbit } from '../src/sim/school.ts';
import { at as homeFrom, normal as flyHome, quick as crewHome, twin } from '../tools/homing.ts'; import { blocked, Homing } from '../src/sim/homing.ts'; import { doneNow, learn as learnt, skilled } from '../src/sim/skill.ts';
import { PARTS } from '../src/sim/parts.ts';
import { assign, family, stamp, swap, usual } from '../src/sim/series.ts';
import { Career, TECH, TECHS } from '../src/sim/career.ts';
import { adopt as oldProof, PROOF } from '../src/sim/proof.ts'; import { RUN, SETUP } from '../src/sim/lab.ts';
import { PART } from '../src/sim/parts.ts';
import { allMissions, missionNamed } from '../src/sim/missions.ts'; import { decks } from '../src/sim/bodies.ts';
import test from 'node:test'; import assert from 'node:assert/strict'; import { Quaternion, Vector3 } from 'three';
import { HOME, MOONS } from '../src/sim/universe.ts'; import { elements, propagate } from '../src/sim/orbit.ts';
import { Vessel } from '../src/sim/vessel.ts'; import { advise, autopilot, goBack, sendDeck } from '../src/sim/guide.ts';
import { STARTER, SAMPLES, make, layout, clone, endOf, find, flight, reroot, setRoot, tidy, walk } from '../src/sim/design.ts'; import { trial } from '../src/sim/guide.ts'; import { stats } from '../src/sim/vessel.ts';
import { NEAR } from '../src/sim/bodies.ts'; import { Knowledge } from '../src/sim/knowledge.ts'; import { SITE, height, dirAt } from '../src/sim/terrain.ts';
const R = HOME.radius, find1 = (n: string) => SAMPLES.find(d => d.name === n)!;
test('克卜勒推進：繞一整圈回到原點、能量守恆', () => {
  const r = new Vector3(R + 60000, 0, 0), v = new Vector3(0, 300, -1600), o = elements(r, v, HOME.mu), r0 = r.clone(), E = v.lengthSq() / 2 - HOME.mu / r.length();
  for (let i = 0; i < 100; i++) propagate(r, v, HOME.mu, o.period / 100);
  assert.ok(r.distanceTo(r0) < 0.01, `誤差 ${r.distanceTo(r0)}`); assert.ok(Math.abs(v.lengthSq() / 2 - HOME.mu / r.length() - E) < 1e-3);
  propagate(r, v, HOME.mu, o.tAp); assert.ok(Math.abs(r.length() - o.ap) < 1);
});
test('發射場在陸地、東邊是海', () => {
  assert.ok(Math.abs(height(SITE.up) - SITE.ground) < 0.5);
  const sea = SITE.up.clone().addScaledVector(SITE.east, 1500 / R).normalize(); assert.ok(height(sea) < 0);
  let land = 0; const d = new Vector3(); for (let i = 0; i < 4000; i++) { d.set(Math.random() - .5, Math.random() - .5, Math.random() - .5).normalize(); if (height(d) > 0) land++; } console.log('陸地比例', land / 4000);
});
test('星球一開始就在星圖上，去過才算探測，存檔可還原', () => {
  const k = new Knowledge(); assert.ok(k.known('rust')); assert.equal(k.lv('rust'), 'orbit'); assert.equal(k.explore('rust'), 'explored'); assert.equal(k.explore('rust'), '', '第二次去就不算第一次'); assert.ok(MOONS.length > 1);
  k.survey(SITE.up, 60000); const p = k.percent; assert.ok(p > 0); const k2 = new Knowledge(); k2.load(k.save()); assert.ok(Math.abs(k2.percent - p) < 1e-9); assert.equal(k2.lv('rust'), 'explored'); k2.load(JSON.stringify({ ...JSON.parse(k.save()), level: { mist: 'suspected' }, obs: { mist: { n: 1 } } })); assert.equal(k2.lv('mist'), 'orbit', '舊存檔的觀測等級直接放行');
});
test('導引飛行：升空、入軌、繞一圈、返回著陸', () => {
  const s = new Vessel(); let last = '', log = '', n = 0;
  while (n++ < 3e5 && (s.phase === 'pad' || s.phase === 'fly')) {
    const a = advise(s); autopilot(s, a, 0.05); s.advance(0.05 * (s.canRail ? Math.max(1, a.warp) : 1));
    const k = a.text.replace(/[\d.]+/g, '#');
    if (k !== last || s.events.length) { last = k; const o = s.orbit; log += `T+${s.met.toFixed(0)} h${(s.alt / 1e3).toFixed(1)} v${s.v.length().toFixed(0)} ap${((o.ap - R) / 1e3).toFixed(0)} pe${((o.pe - R) / 1e3).toFixed(0)} dv${s.deltaV.toFixed(0)} hull${s.hull.toFixed(0)} sh${s.shield.toFixed(0)} g${s.g.toFixed(1)} q${(s.qdyn / 1e3).toFixed(1)} [${s.events}] ${a.text}\n`; s.events.length = 0; }
  }
  console.log(log, s.phase, s.cause, 'maxG', s.maxG.toFixed(1), 'touch', s.touchSpeed.toFixed(1), 'met', s.met.toFixed(0));
  assert.ok(['landed', 'splashed'].includes(s.phase)); assert.ok(s.orbits >= 1);
});
test('不分離就重返會燒毀；沒開傘會墜毀', () => {
  const s = new Vessel(); s.next(); s.next(); s.phase = 'fly'; s.throttle = 0; s.r.setLength(R + 46000); s.v.copy(SITE.east).multiplyScalar(2260).addScaledVector(SITE.up, -60); s.sas = 'prograde';
  for (let i = 0; i < 40000 && s.phase === 'fly'; i++) s.advance(0.05); console.log(s.cause); assert.match(s.cause, /過熱/);
  const c = new Vessel(); for (let i = 0; i < 3; i++) c.next(); c.phase = 'fly'; c.throttle = 0; c.r.setLength(R + 8000); c.v.set(0, 0, 0); for (let i = 0; i < 40000 && c.phase === 'fly'; i++) c.advance(0.05); console.log(c.cause); assert.match(c.cause, /降落傘/);
});
test('不同幀率、含靜置時間的導引飛行都能完成', () => {
  for (const [dt, idle] of [[0.0167, 3], [0.033, 11.3], [0.05, 40], [0.007, 0.4]]) {
    const s = new Vessel(); for (let t = 0; t < idle; t += dt) s.advance(dt);
    for (let n = 0; n < 2e6 && (s.phase === 'pad' || s.phase === 'fly'); n++) { const a = advise(s); autopilot(s, a, dt); s.advance(dt * (s.canRail ? Math.max(1, a.warp) : 1)); }
    assert.ok(['landed', 'splashed'].includes(s.phase) && s.orbits >= 1, `${dt}: ${s.phase} ${s.cause}`);
  }
});
test('範例船都能完成任務，分節與 Δv 合理', () => {
  for (const d of SAMPLES) { const v = new Vessel(d), t0 = performance.now(), r = trial(d); console.log(d.name, (v.mass / 1000).toFixed(1) + 't', stats(v).map(x => `${x.dv.toFixed(0)}/${x.twr.toFixed(2)}`).join(' '), JSON.stringify(r), (performance.now() - t0 | 0) + 'ms'); if (v.crew && !v.plane && !['驛站', '書房'].includes(d.name) || d.name === '小信使') assert.ok(r.safe, d.name); }
  assert.deepEqual(SAMPLES.map(d => trial(d).orbit), SAMPLES.map(d => !new Vessel(d).plane && !['海鷗', '小行者', '長路', '海燕', '耕山', '石縫', '蜻蜓', '跳蚤', '拾貝', '夏祭'].includes(d.name)));
});
test('設計有後果：偏心會翻、太重飛不起、沒傘會摔', () => {
  const a = trial(make('無尾翼', ['chute'], ['pod', 'tank4', 'tank4', 'dawn'])); console.log('無尾翼', a);
  const b = trial(make('偏心', ['chute'], ['pod', 'dec', ['tank4', { p: 'srb', n: 1 }], 'dawn']));  assert.ok(!b.orbit && b.maxAlt < 20_000);
  const c = trial(make('太重', ['chute'], ['pod', 'tankL', 'tankL', 'tankL', 'tankL', 'tankL', 'dawn'])); assert.match(c.cause, /推力不夠/);
  const e = trial(make('沒傘', [], ['pod', 'dec', ['tank2', { p: 'fin', a: .78, n: 4 }], 'dawn'])); console.log('沒傘', e); assert.match(e.cause, /沒有降落傘/);
});

test('坎巴拉式操控：D 往東倒、SAS 關閉時放手會繼續轉、開著會停住', () => {
  const fly = (sas: 'off' | 'hold') => { const d = JSON.parse(JSON.stringify(find1('遠方一號')), (k, v) => Array.isArray(v) ? v.filter(x => x?.node?.p !== 'finL' && x?.p !== 'finL') : v), s = new Vessel(d); s.throttle = 1; s.sas = sas; s.next(); for (let i = 0; i < 40; i++) s.advance(.05); s.steer.yaw = 1; for (let i = 0; i < 12; i++) s.advance(.05); s.steer.yaw = 0; const a = Math.acos(s.nose().dot(s.up())); for (let i = 0; i < 40; i++) s.advance(.05); const east = new Vector3(0, 1, 0).cross(s.up()).normalize(); return { a, b: Math.acos(s.nose().dot(s.up())), e: s.nose().dot(east), w: s.w.length() }; };
  const off = fly('off'), on = fly('hold'); console.log(off, on); assert.ok(on.e > .05 && off.e > .05); assert.ok(on.w < .03, '開 SAS 要停得住'); assert.ok(off.b > off.a * 3, '關 SAS 會繼續倒');
});
test('快速存檔可以完整還原', () => { const s = new Vessel(); s.throttle = 1; s.next(); for (let i = 0; i < 600; i++) s.advance(.05); const o = s.snap(), a = s.alt; s.next(); for (let i = 0; i < 200; i++) s.advance(.05); s.restore(o); assert.ok(Math.abs(s.alt - a) < 1e-6 && s.stage === 1 && s.attached.every(Boolean)); });
test('燃料與推力限制會反映在性能上', () => { const d = clone(SAMPLES[0]); const e = d.stages[0][0]; find(d, e)!.node.tl = .5; const a = stats(new Vessel()), b = stats(new Vessel(d)); assert.ok(Math.abs(b[0].twr / a[0].twr - .5) < .01 && Math.abs(b[0].dv - a[0].dv) < 1); });

const drop = (d: ReturnType<typeof make>, h: number, v: number, tilt = 0, stages = 0) => { const s = new Vessel(d); for (let i = 0; i < stages; i++) s.next(); s.phase = 'fly'; s.throttle = 0; s.sas = 'off'; s.r.copy(SITE.up).multiplyScalar(R + SITE.ground + h).addScaledVector(SITE.east, -60); s.v.set(HOME.spin * s.r.z, 0, -HOME.spin * s.r.x).addScaledVector(SITE.up, -v); s.q.premultiply(new Quaternion().setFromAxisAngle(SITE.north, -tilt)); s.r.addScaledVector(SITE.up, h - s.radar()); return s; };
const run = (s: Vessel, t: number) => { for (let i = 0; i < t * 60 && s.phase === 'fly'; i++) s.advance(1 / 60); return s; };
test('碰撞逐零件：慢慢放下站得住、快一點只爆引擎、很快就全毀', () => {
  const d = make('短', [], ['pod', 'tank2', 'dawn']), a = run(drop(d, .5, 1), 60); console.log(a.phase, a.blasts.length); assert.equal(a.phase, 'landed'); assert.equal(a.blasts.length, 0); assert.ok(a.nose().dot(a.up()) > .95);
  const b = run(drop(d, 1, 8.5), 60); console.log(b.phase, b.cause, b.blasts.map(i => i.def.name)); assert.ok(b.blasts.some(i => i.def.id === 'dawn') && !b.blasts.some(i => i.def.id === 'pod'));
  const c = run(drop(d, 40, 90), 60); assert.equal(c.phase, 'dead'); assert.ok(c.blasts.length >= 1);
});
test('歪著落地會倒下，躺著停住，不會自動扶正', () => { const s = run(drop(make('高', [], ['pod', 'tank4', 'dawn']), .3, .5, .5), 90); console.log(s.phase, s.cause, s.blasts.map(i => i.def.name), s.nose().dot(s.up()).toFixed(2)); assert.notEqual(s.phase, 'fly'); if (s.phase === 'landed') assert.ok(s.nose().dot(s.up()) < .6); });
test('零件旋轉：倒裝換端相接，斜裝引擎會產生側向力矩', () => {
  const d = make('轉', [], ['pod', 'tank2', 'dawn']), t = d.root!.kids[0], flip = [1, 0, 0, 0]; t.rot = flip; assert.equal(endOf('bottom', flip), 'bottom'); let L = layout(d.root); const i = L.insts[1]; assert.ok(Math.abs(i.c.y + 1) < 1e-6 && i.ax.y < -.99); assert.ok(L.insts[2].c.y > i.c.y, '倒裝後，原本接在底部的引擎會跟著朝上');
  delete t.rot; t.kids[0].rot = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), .3).toArray() as number[]; const s = new Vessel(d); s.throttle = 1; s.sas = 'off'; s.next(); for (let k = 0; k < 90; k++) s.advance(1 / 60); assert.ok(s.w.length() > .1, `角速度 ${s.w.length()}`);
  const e = make('平', [], ['pod', ['tank4', { p: 'tankS', y: 1, n: 2 }]]), q = e.root!.kids[0].kids[0]; q.rot = new Quaternion().setFromAxisAngle(new Vector3(1, 0, 0), Math.PI / 2).toArray() as number[]; L = layout(e.root); const [m, n] = L.insts.filter(x => x.def.id === 'tankS'); assert.ok(Math.abs(m.ax.y) < 1e-6 && m.c.distanceTo(n.c) > 2 && Math.abs(m.c.x + n.c.x) + Math.abs(m.c.z + n.c.z) < 1e-6);
});
test('飛行中可以增刪、搬動還沒啟動的分級', () => {
  const s = new Vessel(); s.next(); const n = s.stages.length, last = s.stages.length - 1, u = s.stages[last][0]; s.addStage(s.stages.length); assert.equal(s.stages.length, n + 1); s.movePart(u, last, n); assert.deepEqual(s.stages[n], [u]); assert.equal(s.stages[last].length, 0); s.delStage(last); assert.equal(s.stages.length, n);
  s.movePart(s.stages[0][0], 0, 1); assert.ok(s.stages[0].length, '啟動過的不能動'); const o = s.snap(); s.addStage(1); s.restore(o); assert.equal(s.stages.length, n); s.addStage(1); s.next(); assert.ok(!s.attached.every(Boolean), '空的分級會跳過');
});

test('登月：望月號到近月、插旗採樣，再平安回母星', () => {
  const s = new Vessel(SAMPLES[4]); s.target = 'moon'; let t = 0;
  while (s.phase !== 'dead' && s.phase !== 'splashed' && !(s.phase === 'landed' && s.body.air) && t < 4e5 && s.still0 < 60) { const a = advise(s); autopilot(s, a, .05); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(.05 * k); t += .05 * k; }
  assert.equal(s.cause, ''); for (const f of ['near', 'moonOrbit', 'land', 'flag', 'sample']) assert.ok(s.feats.has(f), f); assert.equal(s.body.id, 'home'); assert.ok(s.phase === 'landed' || s.phase === 'splashed', s.phase); assert.ok(s.samples.length > 0);
});
test('引力圈切換前後，絕對位置與速度連續', () => {
  const s = new Vessel(); s.phase = 'fly'; s.throttle = 0; const p = new Vector3(), v = new Vector3(); NEAR.pos(0, p); NEAR.vel(0, v); s.r.copy(p).multiplyScalar(1 - (NEAR.soi + 200) / p.length()); s.v.copy(v).addScaledVector(p.clone().normalize(), 400);
  const abs = () => ({ r: s.r.clone().add(s.body.pos(s.t, new Vector3())), v: s.v.clone().add(s.body.vel(s.t, new Vector3())) }); const a = abs(); s.advance(1); const b = abs(); assert.equal(s.body.id, 'near'); assert.ok(b.r.distanceTo(a.r.addScaledVector(a.v, 1)) < 3); assert.ok(b.v.distanceTo(a.v) < 1);
});

test('投放衛星：分離後各自獨立，燃料與零件不重複，母船還能飛', () => {
  const s = new Vessel(SAMPLES[5]); let t = 0; while (!s.inOrbit && s.phase !== 'dead' && t < 2000) { autopilot(s, advise(s), .05); s.advance(.05 * (s.canRail ? 5 : 1)); t += .05; } assert.ok(s.inOrbit, s.cause); s.throttle = 0; const m = s.mass, n = s.aero.insts.length;
  for (let k = 0; k < 9 && !s.forks.length; k++) s.next(); assert.equal(s.forks.length, 2); const [a, b] = s.forks; assert.equal(a.cmd.def.id, 'cube'); assert.notEqual(a.cmd.k, b.cmd.k); assert.ok(a.aero.insts.every(i => !b.on(b.L.insts[i.k]) && !s.on(s.L.insts[i.k])));
  const junk = s.drops.filter(d => d.kind === 'radial').flatMap(d => d.insts).reduce((q, i) => q + i.def.mass, 0); assert.ok(Math.abs(s.mass + a.mass + b.mass + junk - m) < 1, `${m} ${s.mass} ${a.mass}`); assert.ok(n > s.aero.insts.length);
  for (let i = 0; i < 600; i++) { s.advance(1); a.drift(1); b.drift(1); } assert.ok(a.r.distanceTo(b.r) > 200 && Math.abs(a.alt - s.alt) < 5000); assert.ok(Math.abs(a.t - s.t) < 1e-6); a.setPanels(true); a.r.copy(a.sun).multiplyScalar(R + 8e4); a.charge = 10; a.advance(.05); assert.ok(a.watts > 1);
  const o = a.snap(), c = new Vessel(a.design); c.restore(o); assert.equal(c.cmd.k, a.cmd.k); assert.ok(Math.abs(c.mass - a.mass) < 1e-6);
});
test('探測車：會前進、轉彎、煞車停住，不翻車，會耗電', () => {
  const s = new Vessel(SAMPLES[8]); assert.equal(s.phase, 'landed'); const e0 = s.charge, h0 = s.heading().clone(), p0 = s.toFixed(s.r); s.drive.fwd = 1; const H = Math.min(...s.aero.pts.map(q => q.p.y)); assert.ok(H < 0); for (let i = 0; i < 400; i++) s.advance(.02); const v = s.airVel().length(), d = s.toFixed(s.r).sub(p0); console.log('車速', v.toFixed(1), '距離', d.length().toFixed(1), 'tilt', s.nose().dot(s.up()).toFixed(3), 'E', s.charge.toFixed(0)); assert.ok(v > 4 && v < 14); assert.ok(s.toInertial(d.clone()).dot(h0) > 10, '往車頭方向走'); assert.ok(s.nose().dot(s.up()) > .95);
  s.drive.turn = 1; const h1 = s.heading().clone(), right = h1.clone().cross(s.up()); for (let i = 0; i < 75; i++) s.advance(.02); console.log('轉向', (h1.angleTo(s.heading()) * 57.3).toFixed(0)); assert.ok(s.heading().dot(right) > .15, '右轉'); assert.ok(s.nose().dot(s.up()) > .9);
  s.drive = { fwd: 0, turn: 0, brake: true }; for (let i = 0; i < 400; i++) s.advance(.02); assert.equal(s.phase, 'landed'); s.charge = 0; s.drive.fwd = 1; const q = s.toFixed(s.r); for (let i = 0; i < 100; i++) s.advance(.02); assert.ok(s.toFixed(s.r).distanceTo(q) < .1, '沒電不會動'); assert.ok(e0 > 0);
});
test('拓荒者：電腦降落近月，放下探測車後能開', () => {
  const s = new Vessel(SAMPLES[6]); s.target = 'moon'; let t = 0; while (s.phase !== 'dead' && !(s.phase === 'landed' && s.feats.has('land')) && t < 4e5) { const a = advise(s); autopilot(s, a, .05); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(.05 * k); t += .05 * k; }
  assert.equal(s.phase, 'landed', s.cause); assert.equal(s.body.id, 'near'); for (let k = 0; k < 9 && !s.forks.length; k++) s.next(); const r = s.forks[0]; assert.ok(r.wheels === 4 && r.cmd.def.id === 'rover'); for (let i = 0; i < 1500; i++) { s.advance(.02); r.advance(.02); } console.log(s.phase, s.cause, r.phase, r.cause); assert.notEqual(r.phase, 'dead'); assert.ok(r.nose().dot(r.up()) > .9);
  const p = r.toFixed(r.r); r.drive.fwd = 1; for (let i = 0; i < 600; i++) r.advance(.02); console.log('近月車速', r.airVel().length().toFixed(1)); assert.ok(r.toFixed(r.r).distanceTo(p) > 15); assert.ok(r.nose().dot(r.up()) > .85);
});

test('推進節回收：分離後自己飛回來，站在回收船上', () => {
  const s = new Vessel(SAMPLES[7]); let t = 0; while (!s.forks.length && s.phase !== 'dead' && t < 400) { autopilot(s, advise(s), .05); s.advance(.05); t += .05; } const b = s.forks[0]; assert.ok(b, s.cause); assert.ok(b.fuel.some(f => f > 0)); const t0 = performance.now(); assert.ok(sendDeck(b)); console.log('預測', (performance.now() - t0 | 0) + 'ms', 'dv', b.deltaV.toFixed(0), 'alt', b.alt.toFixed(0));
  for (let i = 0; i < 60000 && b.phase === 'fly'; i++) { autopilot(b, goBack(b), 1 / 60); b.advance(1 / 60); } console.log(b.phase, b.cause, '觸地', b.touchSpeed.toFixed(1), '離船心', (b.toFixed(b.r).normalize().distanceTo(b.deck!) * R).toFixed(1), '剩', b.deltaV.toFixed(0), b.blasts.map(i => i.def.name)); assert.equal(b.phase, 'landed'); assert.ok(b.nose().dot(b.up()) > .97); assert.equal(b.blasts.length, 0);
});
test('遠望與長路：新衛星入軌、六輪車開得動、新儀器有紀錄', async () => {
  const { experiments } = await import('../src/sim/science.ts');
  const s = new Vessel(SAMPLES[9]); let t = 0; while (!s.inOrbit && s.phase !== 'dead' && t < 2000) { autopilot(s, advise(s), .05); s.advance(.05); t += .05; } assert.ok(s.inOrbit); assert.ok(s.reach >= 2e10 && s.camK >= 3); assert.ok(experiments(s).some(e => e.key.startsWith('spec')) && experiments(s).some(e => e.key.startsWith('mag')));
  const v = new Vessel(SAMPLES[10]); assert.equal(v.phase, 'landed'); const p = v.toFixed(v.r); v.drive.fwd = 1; for (let i = 0; i < 400; i++) v.advance(.02); assert.ok(v.toFixed(v.r).distanceTo(p) > 15, '開得動'); assert.ok(v.nose().dot(v.up()) > .95); v.drive = { fwd: 0, turn: 0, brake: true }; for (let i = 0; i < 400; i++) v.advance(.02); assert.ok(experiments(v).some(e => e.key.startsWith('ice')));
});
const orb = (v: Vessel, h: number, a: number, inc = 0) => { v.phase = 'fly'; const q = R + h; v.r.set(Math.cos(a) * q, 0, -Math.sin(a) * q); v.v.set(-Math.sin(a), inc, -Math.cos(a)).normalize().multiplyScalar(Math.sqrt(HOME.mu / q)); v.inOrbit = true; v.met = 1; };
test('對接：會合、靠泊、合體、輸油、存檔、再分開', async () => {
  const { join, magnet } = await import('../src/sim/dock.ts'), A = new Vessel(find1('來客')), B = new Vessel(find1('驛站')); orb(A, 82_000, 0, .004); orb(B, 110_000, .9); A.next(); A.next(); for (let i = 0; i < 3; i++) B.next(); A.drops.length = B.drops.length = 0; A.forks.length = B.forks.length = 0; A.mate = B; let J: Vessel | null = null, m = 0;
  for (let n = 0; n < 60_000 && !J; n++) { const a = advise(A); autopilot(A, a, .05); const dt = .05 * (A.canRail ? Math.max(1, a.warp) : 1); A.advance(dt); if (A.t > B.t) B.drift(A.t - B.t); const p = magnet(A, B, dt); if (p) { A.refresh(); B.refresh(); m = A.mass + B.mass; J = join(A, B, p); } }
  assert.ok(J, '沒有接上'); assert.ok(Math.abs(J.mass - m) < 20, `質量 ${m} → ${J.mass}`); assert.equal(J.joints.length, 1); for (let i = 0; i < 100; i++) J.advance(.02); const f0 = J.fuel.reduce((a, b) => a + b, 0); J.pump = 1; for (let i = 0; i < 300; i++) J.advance(.02); assert.ok(Math.abs(J.fuel.reduce((a, b) => a + b, 0) - f0) < 1);
  const K = new Vessel(J.design); K.restore(J.snap()); assert.equal(K.mass, J.mass); assert.ok(J.undock()); assert.equal(J.forks.length, 1); assert.equal(J.joints.length, 0);
});
test('會合：兩艘船同高度、距離不變時也追得上', async () => {
  const { meet, closest } = await import('../src/sim/plan.ts'); for (const [h, ph] of [[300_000, 2.53], [300_000, -2.53], [90_000, -1]]) {
    const A = new Vessel(find1('來客')), B = new Vessel(find1('驛站')); orb(A, h, 0); orb(B, h, ph); A.mate = B; const n = meet(A); assert.ok(n, '算得出航線'); assert.ok(Math.hypot(n.pro, n.nor, n.rad) < 250, '不能太貴');
    A.advance(n.t - A.t); B.drift(A.t - B.t); A.node = n; A.v.add(A.nodeVec(new Vector3())); A.node = null; A.refresh(); assert.ok(A.orbit.pe - A.body.radius > 70_000, '不會掉進大氣'); assert.ok(closest(A, B).d < 12_000, `最近 ${closest(A, B).d}`); }
});
test('會合：反方向繞或斜太多、燃料不夠時，電腦會說明並停手', () => {
  for (const inc of [Math.PI, 1.4]) { const A = new Vessel(find1('來客')), B = new Vessel(find1('驛站')); orb(A, 300_000, 0); orb(B, 300_000, 2); const X = new Vector3(1, 0, 0); B.r.applyAxisAngle(X, inc); B.v.applyAxisAngle(X, inc); A.next(); A.next(); A.drops.length = A.forks.length = 0; A.mate = B; const a = advise(A); assert.ok(a.no, a.text); assert.equal(a.throttle, 0); assert.ok(!a.plan); }
});
test('回家：只繞行沒落地也記得要回母星；高軌道的等待時間不會是負數', async () => {
  const { setOrder } = await import('../src/sim/order.ts'), { destOf, legOf } = await import('../src/sim/voyage.ts'), { BODY, HOMEB, SUN } = await import('../src/sim/bodies.ts');
  const s = new Vessel(find1('來客')); orb(s, 300_000, 0); s.body = BODY.rust; setOrder(s, { k: 'back', b: 'home' }); for (const b of [BODY.rust, SUN, HOMEB]) { s.body = b; assert.equal(destOf(s), HOMEB); if (b !== HOMEB) assert.ok(legOf(s)); } s.order = null; s.body = SUN; assert.ok(legOf(s), '在太陽軌道上也有下一站');
  for (const h of [300_000, 2_500_000, 3_500_000, 12_000_000]) for (const a of [0, 2, 4]) { const v = new Vessel(find1('來客')); orb(v, h, a); v.inOrbit = true; v.orbits = 2; const x = advise(v); assert.ok(!/-\d/.test(x.text), x.text); }
});
test('飛機：從跑道加速起飛，離地後保持平穩', () => {
  const s = new Vessel(find1('海燕'), 'run'); assert.ok(s.plane); s.next(); s.throttle = 1; const { x, z } = s.toFixed(s.r); for (let i = 0; i < 4000 && s.radar() < 120 && s.phase !== 'dead'; i++) { const p = Math.asin(s.nose().dot(s.up())) * 57.3; s.setSas('hold'); s.steer.pitch = s.airVel().length() > 58 && p < 9 ? -.5 : 0; s.advance(.02); } void x; void z; console.log('離地', s.radar().toFixed(0), s.airVel().length().toFixed(0), s.cause); assert.equal(s.phase, 'fly'); assert.ok(s.radar() >= 100); assert.equal(s.blasts.length, 0);
});
test('遠行：飛到赭原著陸，再回到母星', () => {
  const s = new Vessel(make('遠行', ['chute'], ['pod', 'shield', 'dec', 'wheel', ['tank4', { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'rcs', y: -.6, a: Math.PI / 4, n: 4 }, { p: 'leg', y: -.1, a: Math.PI / 4, n: 4 }], 'night'])); orb(s, 82_000, 0); s.target = 'rust'; s.orbits = 2; const T0 = performance.now(), o = s as unknown as { fuel: number[]; cap: number[] };
  while (performance.now() - T0 < 60_000) { const a = advise(s); for (let i = 0; i < o.cap.length; i++) if (o.cap[i] && o.fuel[i] < o.cap[i] * .4) o.fuel[i] += o.cap[i] * .5; else if (o.cap[i] && s.phase === 'landed') o.fuel[i] = o.cap[i];   // 停穩後加滿才走：燃料不夠時引導會叫人先別起飛
    autopilot(s, a, .05); if (s.phase === 'dead' || s.phase === 'splashed' || s.phase === 'landed' && s.body.home) break; if (a.eva) { s.feats.add('sample'); s.feats.add('flag'); } s.advance(.05 * (s.canRail || s.phase === 'landed' ? Math.max(1, a.warp) : Math.min(4, Math.max(1, a.warp)))); }
  console.log(s.phase, s.body.id, s.cause); assert.ok(s.feats.has('land:rust')); assert.equal(s.body.id, 'home'); assert.notEqual(s.phase, 'dead');
});
test('星際出發：母星到霧海、環冠的窗口存在且 Δv 合理', async () => {
  const { windowTo } = await import('../src/sim/voyage.ts'), { BODY } = await import('../src/sim/bodies.ts'); for (const id of ['rust', 'mist', 'ring']) { const w = windowTo(BODY.home, BODY[id], 0, 682_000); console.log(id, w && [(w.t0 / 21600).toFixed(0) + ' 天', w.dv.toFixed(0)]); assert.ok(w && w.dv > 700 && w.dv < 4500, id); }
});

test('船身碰撞：低速彈開、動量守恆；高速撞壞；剛分離時不誤判', async () => {
  const { bump } = await import('../src/sim/dock.ts'); const mk = () => { const v = new Vessel(find1('織星')); orb(v, 120_000, 0); return v; };
  const run = (sp: number) => { const a = mk(), b = mk(); b.r.addScaledVector(new Vector3(0, 1, 0), 14); a.v.y += sp; const p0 = a.v.clone().multiplyScalar(a.mass).addScaledVector(b.v, b.mass), na = a.aero.insts.length + b.aero.insts.length; let hit = 0; for (let i = 0; i < 2000 && !hit; i++) { a.r.addScaledVector(a.v, .01); b.r.addScaledVector(b.v, .01); hit = bump(a, b); } const p1 = a.v.clone().multiplyScalar(a.mass).addScaledVector(b.v, b.mass); return { hit, a, b, dp: p1.sub(p0).length() / a.mass, lost: na - a.aero.insts.length - b.aero.insts.length }; };
  const s = run(2); assert.ok(s.hit > .5, '有撞到'); assert.ok(s.dp < 1e-6, '動量守恆'); assert.equal(s.lost, 0); assert.ok(s.a.v.y < s.b.v.y + 1e-3 || s.a.w.length() > .001); const f = run(60); assert.ok(f.lost > 0 || f.a.phase === 'dead' || f.b.phase === 'dead', '高速會撞壞'); const x = mk(), y = mk(); assert.equal(bump(x, y), 0, '一開始就重疊不算');
});
test('濃大氣裡低空引擎推力變小但不會變負；岩漿湖不能降落', async () => {
  const { BODY } = await import('../src/sim/bodies.ts'); for (const p of (await import('../src/sim/parts.ts')).PARTS) if (p.engine && !p.engine.jet) assert.ok(Math.max(.02, p.engine.ispVac + (p.engine.ispSl - p.engine.ispVac) * BODY.mist.atm!.p(0)) > 0); assert.ok(BODY.glow.lava! < 0);
});
test('生涯：每個零件都在科技樹裡，開局零件夠完成第一項目標，對手節奏合理，存讀一致', async () => {
  const { Career, TECHS, TECH, MILES, MONTH, costOf } = await import('../src/sim/career.ts'), { PARTS } = await import('../src/sim/parts.ts');
  const all = TECHS.flatMap(t => t.parts); assert.equal(new Set(all).size, all.length, '零件重複'); for (const p of PARTS) assert.ok(all.includes(p.id) || p.like && all.includes(p.like) && (!p.need || TECH[p.need]), `${p.id} 沒有科技`); for (const t of all) assert.ok(PARTS.some(p => p.id === t), `${t} 不存在`); for (const t of TECHS) for (const n of t.need) assert.ok(TECH[n]);
  const c = new Career(); c.tick(MONTH * 200); const got = Object.values(c.first); console.log(MILES.map(m => `${m.id}:${c.first[m.id] ? (c.first[m.id].t / MONTH).toFixed(0) + c.first[m.id].who : '-'}`).join(' ')); assert.ok(got.length >= 12); const sat = c.first.sat.t / MONTH, walk = c.first.nearWalk.t / MONTH; assert.ok(sat > 9 && sat < 30, `衛星 ${sat}`); assert.ok(walk > 50 && walk < 130, `登月 ${walk}`); assert.ok(!c.first.lamp);
  const d = Career.load(c.save()); assert.equal(d.save(), c.save()); assert.ok(costOf(find1('遠方一號')) > 100); const e = new Career(); assert.ok(e.locked(find1('望月')).length > 0);
});
test('線索：六座燈塔都站在陸地上，坡度不大', async () => { const { CLUES, spotOf } = await import('../src/sim/clue.ts'), { BODY } = await import('../src/sim/bodies.ts'); for (const c of CLUES) { const h = BODY[c.body].height(spotOf(c)); console.log(c.id, h.toFixed(0)); assert.ok(!BODY[c.body].sea || h >= 12, c.id); } });
test('教練：只照按鍵提示、反應慢的新手也能手動入軌並回家', async () => { const { novice } = await import('../tools/human.ts'); for (const n of ['遠方一號', '雙燕']) { const s = novice(n); assert.equal(s.phase, 'landed', n + s.cause); assert.ok(s.orbits > .9, n); } });
test('生涯開局：第一艘是氣球，之後一階一階變高，而且都付得起、回得來', async () => { const { STARTER } = await import('../src/sim/design.ts'), { Career, costOf } = await import('../src/sim/career.ts'); const c = new Career(); assert.deepEqual(c.locked(STARTER[0]), []); assert.ok(c.locked(STARTER[1]).length > 0, '開局不該有火箭'); STARTER.forEach((d, k) => { assert.ok(costOf(d) < c.funds, d.name); const r = trial(d); assert.ok(r.safe && r.maxAlt > [2000, 3000, 10_000, 70_000][k], `${d.name} ${r.maxAlt} ${r.cause}`); }); });
test('首飛四個目標不用接就會記錄；漏做的只漏那一項；不重複領', async () => { const { Career, isAuto, HANDS } = await import('../src/sim/career.ts'), { tested, experiments } = await import('../src/sim/science.ts'); const go = (hi: boolean) => { const c = new Career(), s = new Vessel(STARTER.find(x => x.name === '晨霧')!), f = (ended = false) => ({ s, mass: s.mass, deployed: 0, sats: 0, fresh: 0, drove: 0, solidOnly: true, ended, soft: 99, boosterHome: false }), got: string[] = [], w = (e = false) => got.push(...c.watch(f(e), 0).jobs.map(j => j.k)); w(); assert.equal(got.length, 0); tested(s, experiments(s)); w(); s.maxAlt = 1500; if (hi) s.feats.add('sci@1'); w(); w(true); w(true); return { c, got }; };
  assert.deepEqual(go(true).got.sort(), ['a-ground', 'a-home', 'a-lift', 'a-read']); const { c, got } = go(false); assert.deepEqual(got.sort(), ['a-ground', 'a-home', 'a-lift']); assert.ok(c.aims.some(j => j.k === 'a-read')); assert.equal(c.taken.length, 0); const d = Career.load(c.save()); assert.equal(d.best['job:a-lift'], 1); assert.ok(!d.aims.some(j => j.k === 'a-lift'));
  const { TECHS } = await import('../src/sim/career.ts'); for (const x of TECHS) d.tech.add(x.id); d.deal(); const P = d.jobs.filter(j => !isAuto(j.k)); assert.ok(P.length >= 4 && P.some(j => j.k === 'resc' || j.k === 'pax-one' || !isAuto(j.k))); assert.equal(P.slice(0, 4).filter(j => d.take(j.id)).length, HANDS); assert.equal(d.taken.length, HANDS); assert.ok(d.take(d.aims[0].id), '委託滿了仍可釘選'); });
test('獨特零件：彈射架一次送出三台、吊索能輕放貨物、旋翼飛得起來', async () => {
  const by = (n: string) => new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === n))));
  const s = by('三葉草'); s.phase = 'fly'; for (let k = 0; k < 9; k++) s.next(); assert.ok(s.forks.length === 3, '三台');
  const c = by('垂釣者'); c.phase = 'fly'; for (let k = 0; k < 9 && !c.rope; k++) c.next(); assert.ok(c.rope && c.rope.to.wheels > 1, '吊著車');
  const r = by('蜻蜓'); r.setSas('hold'); r.next(); r.throttle = 1; for (let t = 0; t < 5; t += .02) r.advance(.02); assert.ok(r.alt > 60 && r.phase === 'fly', '起飛');
});
test('岩石碰撞：站得上去、側面撞會壞、拱門中間過得去', async () => {
  const { addSolid, dropSolid, solidsNear, touch } = await import('../src/sim/solid.ts'), { BODY } = await import('../src/sim/bodies.ts'), T = await import('three'), B = BODY.near, d = new Vector3(.3, .2, -1).normalize(), at = d.clone().multiplyScalar(B.radius + B.height(d)), q = new Quaternion().setFromUnitVectors(new Vector3(0, 1, 0), d);
  const tri = (g: InstanceType<typeof T.BufferGeometry>) => ({ pos: g.attributes.position.array, index: g.index?.array ?? null }), P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(q).add(at);
  addSolid('near', 'arch', tri(new T.TorusGeometry(10, 2, 12, 32)), new T.Matrix4().compose(at, q, new Vector3(1, 1, 1))); let L = solidsNear('near', at, 20);
  assert.equal(touch(L, P(0, 5, 0), .3), null, '拱門中間是空的'); const h = touch(L, P(10, 2, 1.95), .3); assert.ok(h && h.pen > .1, '拱腳擋得住'); assert.ok(touch(L, P(0, 10, 1.5), .02)!.n.dot(new Vector3(0, 0, 1).applyQuaternion(q)) > .7, '往最近的外面推'); dropSolid('near', 'arch'); assert.equal(solidsNear('near', at, 20).length, 0);
  addSolid('near', 'slab', tri(new T.BoxGeometry(30, 12, 30, 10, 4, 10)), new T.Matrix4().compose(at, q, new Vector3(1, 1, 1)));
  const drop = (x: number, y: number, vx: number, vy: number) => { const s = new Vessel(make('方塊', [], ['cube'])); s.body = B; s.phase = 'fly'; s.t = 0; const S = new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), s.spinAngle); s.r.copy(P(x, y, 0)).applyQuaternion(S); s.q.copy(S).multiply(q); s.v.copy(new Vector3(0, B.spin, 0).cross(s.r)).add(new Vector3(vx, vy, 0).applyQuaternion(q).applyQuaternion(S)); return s; };
  const a = drop(0, 8, 0, -1); for (let t = 0; t < 25 && a.phase === 'fly'; t += .02) a.advance(.02); const top = a.toFixed(a.r).sub(at).dot(d); assert.ok(a.phase !== 'dead' && top > 5.8 && top < 7.2, `停在石頭上 ${a.phase} ${top}`);
  const b = drop(-30, 4, 60, 3); for (let t = 0; t < 3 && b.phase === 'fly'; t += .02) b.advance(.02); assert.equal(b.phase, 'dead'); assert.match(b.cause, /岩石/); dropSolid('near', 'slab');
});

test('修正：整流罩隨節丟掉後不再扣質量、落地後新傘能再待命、換引力圈不多算繞圈', async () => {
  const { stats } = await import('../src/sim/vessel.ts'), by = (n: string) => new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === n))));
  const s = by('織星'), q = stats(s); s.phase = 'fly'; let shut = 0; for (let k = 0; k < 12; k++) { const d = s.peek(), m = s.mass; s.next(); if (d.fair) { assert.ok(m - s.mass > 50, '拋罩變輕'); shut++; } } assert.equal(shut, 1); assert.ok(q.every(x => x.dv >= 0 && Number.isFinite(x.dv)));
  const c = new Vessel(make('傘', ['chute'], ['pod', 'dec', 'tank1', 'ember'])); c.phase = 'fly'; c.chute = 'down'; for (let k = 0; k < 6 && c.chute !== 'armed'; k++) c.next(); assert.equal(c.chute, 'armed'); assert.equal(c.chuteFill, 0);
});
test('新零件：履帶與星爪輪開得動、扁平衛星一片片放、熱分離推得快、踢級馬達點得著', async () => {
  const by = (n: string) => new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === n)))), { HOMEB } = await import('../src/sim/bodies.ts');
  for (const n of ['耕山', '石縫']) { const s = by(n); s.setSas('hold'); for (let t = 0; t < 3; t += .02) s.advance(.02); const a = s.r.clone(); s.drive.fwd = 1; for (let t = 0; t < 12; t += .02) s.advance(.02); const v = s.airVel(new Vector3()).length(); assert.ok(v > 3, `${n} 速度 ${v}`); assert.ok(s.nose(new Vector3()).dot(s.up(new Vector3())) > .9, n + ' 沒翻'); assert.notEqual(s.phase, 'dead'); s.drive.fwd = 0; s.drive.brake = true; for (let t = 0; t < 8; t += .02) s.advance(.02); assert.ok(s.airVel(new Vector3()).length() < .5, n + ' 停住'); void a; }
  const p = by('盤子塔'); p.phase = 'fly'; for (let k = 0; k < 14; k++) p.next(); assert.ok(p.forks.length >= 3, `放出 ${p.forks.length}`); assert.ok(p.forks.every(f => f.wheels === 0 && f.capE > 0));
  const h = new Vessel(make('熱', [], ['probe', 'tank2', 'night', 'hotS', ['core'], 'tank2', 'dawn'])); h.phase = 'fly'; for (let k = 0; k < 4 && !h.forks.length; k++) h.next(); const dv = h.forks[0].v.clone().sub(h.v).length(); assert.ok(dv > 3 && dv < 4.5, `推開 ${dv}`);
  const k = new Vessel(make('踢', [], ['probe', 'kick'])); k.r.setLength(HOMEB.radius + 2e5); k.phase = 'fly'; k.v.set(0, 0, 0); const v0 = k.v.length(); k.next(); for (let t = 0; t < 30; t += .02) k.advance(.02); assert.ok(k.v.length() - v0 > 1500, `踢 ${k.v.length()}`);
});
test('電動力纜：低軌道會發電並拖慢軌道，沒磁場的星球沒用；新儀器每顆星球都有紀錄', async () => {
  const { HOMEB, BODY } = await import('../src/sim/bodies.ts'), { experiments } = await import('../src/sim/science.ts'), mk = () => new Vessel(make('纜', [], [['cube', { p: 'tether', y: 0, a: 0 }, { p: 'mic', y: 0, a: 2 }, { p: 'uv', y: 0, a: 4 }]]));
  const go = (id: string, on: boolean) => { const s = mk(); s.body = BODY[id]; const R = s.body.radius + s.body.railAlt + 60_000; s.r.set(R, 0, 0); s.v.set(0, 0, -Math.sqrt(s.body.mu / R)); s.phase = 'fly'; s.setPanels(on); s.charge = 50; for (let t = 0; t < 2000; t += 10) s.advance(10); return s; };
  const a = go('home', true), b = go('home', false), c = go('near', true); assert.ok(a.orbit.ap < b.orbit.ap - 5000, `${a.orbit.ap} ${b.orbit.ap}`); assert.ok(a.charge > b.charge); assert.ok(a.feats.has('tether') && !c.feats.has('tether')); assert.ok(Math.abs(c.orbit.ap - c.r.length()) < 3000);
  void HOMEB; for (const id of Object.keys(BODY)) if (id !== 'sun') { const s = mk(); s.body = BODY[id]; s.r.set(s.body.radius + s.body.railAlt + 1e4, 0, 0); s.phase = 'fly'; const f = experiments(s); assert.ok(f.some(x => x.key.startsWith('uv:')), id); if (!s.body.gas) { s.phase = 'landed'; const g = experiments(s).find(x => x.key.startsWith('mic:')); assert.ok(g && g.text.length > 3 && g.text !== '風聲。', id); } }
});
test('生涯結算：沒落地不入庫、不能重複入庫；雷射通訊到得了最遠的星球', async () => {
  const { Career } = await import('../src/sim/career.ts') as unknown as { Career: new () => { funds: number; close(f: unknown, t: number, c: string): { fund: number }; depot: { value: number }[] } }, { PART } = await import('../src/sim/parts.ts'), { BODY } = await import('../src/sim/bodies.ts');
  const c = new Career(), s = new Vessel(make('退', ['chuteL'], ['pod'])), f = { s, mass: s.mass, deployed: 0, sats: 0, drove: 0, solidOnly: true, ended: true, soft: 99, boosterHome: false }; s.maxAlt = 5000;
  s.phase = 'fly'; c.close(f, 0, ''); assert.equal(c.depot.length, 0); s.phase = 'landed'; assert.equal(c.close(f, 0, '').fund, 0); assert.equal(c.depot.length, 1); c.close(f, 0, ''); assert.equal(c.depot.length, 1); assert.ok(PART.laser.ant! > (BODY.lamp as unknown as { a: number }).a);
});

test('新功能：彈跳腿在低重力跳得高、日光引擎照不到太陽就熄火、小氣球浮得起來、新車開得動', async () => {
  const { Vessel } = await import('../src/sim/vessel.ts'), { SAMPLES, make } = await import('../src/sim/design.ts'), { TECHS } = await import('../src/sim/career.ts');
  const f = new Vessel(SAMPLES.find(d => d.name === '跳蚤')!); for (let i = 0; i < 400 && f.phase !== 'landed'; i++) f.advance(.05); assert.equal(f.phase, 'landed', '停穩'); const r0 = f.r.length(), u = f.jump(); assert.ok(u > 2, `起跳速度 ${u}`); let top = 0; for (let i = 0; i < 400; i++) { f.advance(.05); top = Math.max(top, f.r.length() - r0); } assert.ok(top > .4, `跳了 ${top}`); assert.notEqual(f.phase, 'dead');
  const s = new Vessel(make('日光', [], ['probe', 'tankS4', 'helio'])) as any; const e = s.L.insts.find((i: any) => i.def.engine?.helio); assert.ok(e); s.r.copy(s.sun).multiplyScalar(s.body.radius + 200_000); const day = s.breath(e.def); s.r.negate(); const night = s.breath(e.def); assert.ok(day > .5 && night === 0, `日 ${day} 夜 ${night}`);
  const b = new Vessel(make('小飄', ['balloonS'], ['busN'])); b.setPanels(true); for (let i = 0; i < 900; i++) b.advance(.05); assert.ok(b.maxAlt > 20, `飄到 ${b.maxAlt}`);
  const seen = new Set<string>(); for (const q of TECHS) { const k = q.x + ',' + q.y; assert.ok(!seen.has(k), `科技樹位置重疊 ${q.name}`); seen.add(k); }
});

test('左右鏡像：兩邊的位置、姿態和掛在上面的零件都翻面', () => {
  const d = make('鏡', [], ['pod', ['tank4', { p: 'tank2', y: 0, a: 1, n: 2, sides: [{ p: 'fin', a: .7, n: 1 }] }]]), k = d.root!.kids[0].kids[0]; k.mir = true; k.rot = new Quaternion().setFromAxisAngle(new Vector3(.3, .5, .8).normalize(), .6).toArray() as number[]; k.kids[0].rot = new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), .4).toArray() as number[];
  const L = layout(d.root); for (const id of ['tank2', 'fin']) { const [a, b] = L.insts.filter(i => i.def.id === id); assert.ok(Math.abs(a.x) > .3); assert.ok(Math.abs(a.x + b.x) + Math.abs(a.y - b.y) + Math.abs(a.z - b.z) < 1e-6, id); for (const v of [new Vector3(0, 1, 0), new Vector3(0, 0, 1)]) { const p = v.clone().applyQuaternion(a.q), q = v.clone().applyQuaternion(b.q); assert.ok(Math.abs(p.x + q.x) + Math.abs(p.y - q.y) + Math.abs(p.z - q.z) < 1e-6, id + ' 姿態'); } }
  const s = new Vessel(d); assert.ok(Math.abs(s.com.x) < 1e-6, '左右重量平衡');
});
test('更換根零件：每個零件留在原位，飛行仍以指揮艙為主', () => {
  let n = 0; for (const d0 of SAMPLES) { const L0 = layout(d0.root), all: number[] = []; walk(d0.root, x => all.push(x.u)); for (const u of all) { const r = reroot(d0.root!, u); if (!r) continue; n++; const L = layout(r), a0 = L0.insts.find(i => i.u === d0.root!.u)!, a1 = L.insts.find(i => i.u === d0.root!.u)!; assert.equal(L.insts.length, L0.insts.length);
    const key = (i: typeof a0, o: typeof a0) => [i.u, ...[i.x - o.x, i.y - o.y, i.z - o.z, i.ax.x, i.ax.y, i.ax.z].map(v => Math.round(v * 1000) || 0)].join(); const A = L0.insts.map(i => key(i, a0)).sort(), B = L.insts.map(i => key(i, a1)).sort(); assert.deepEqual(B, A, d0.name + ' ' + u);
    const d = clone(d0); setRoot(d, u); tidy(d); if (!d.auto) continue; const f = flight(d), s0 = new Vessel(d0), s1 = new Vessel(f); if (find(d, u)!.node.p !== d0.root!.p && !['probe', 'rover', 'core', 'core_l', 'cube', 'busL', 'busF', 'crew', 'cock'].includes(find(d, u)!.node.p)) { assert.ok(Math.abs(s0.deltaV - s1.deltaV) < 1, d0.name + ' Δv'); assert.deepEqual(d.stages, d0.stages, d0.name + ' 分節'); } } }
  assert.ok(n > 60, String(n));
});

test('第一次玩：照步驟框一步一步就能完成，連按空白鍵也不會壞', async () => {
  const { first } = await import('../tools/first.ts');
  for (const n of ['晨霧', '小哨兵', '初啼']) for (const mash of [false, true]) { const r = first(n, mash); assert.equal(r.s.phase, 'landed', n + r.s.cause); assert.equal(r.w.i, r.w.list!.length, n + '沒走完：' + r.w.now?.t); assert.ok(!r.rise, n + '上升時就開傘'); assert.ok(r.s.touchSpeed < 6); if (!mash) assert.equal(r.seen.length, r.w.list!.length, n + '有步驟被跳過'); }
});

test('教練：升空途中油門收過頭，照提示還是救得回來', async () => { const { out } = await import('../tools/clumsy.ts'); assert.equal(out.length, 3); for (const r of out) assert.ok(r.orbit, `${r.name} 第 ${r.cut} 秒`); });
test('教練：小信使照提示飛，側掛的傘不會在升空時燒掉', async () => { const { novice } = await import('../tools/human.ts'); const s = novice('小信使'); assert.ok(s.phase === 'landed' || s.phase === 'splashed', s.cause); });

test('軌道推進：飛離天體很久也不會算壞', async () => {
  const { propagate, elements } = await import('../src/sim/orbit.ts'); const { BODY } = await import('../src/sim/bodies.ts');
  for (const b of [BODY.skip, BODY.home, BODY.sun]) for (const k of [.7, .99, .99999, 1.00001, 1.0005, 1.01, 1.3, 3, 20]) for (const f of [1e-3, -.05, 1, 30, 2000]) {
    const r = new Vector3(b.radius * 3, 0, 0), v = new Vector3(.3, .1, -1).normalize().multiplyScalar(k * Math.sqrt(2 * b.mu / r.length())), dt = f * Math.sqrt(r.length() ** 3 / b.mu), r0 = r.clone(), v0 = v.clone(), h = r.clone().cross(v).length(), E = (a: Vector3, w: Vector3) => w.lengthSq() / 2 - b.mu / a.length(), e0 = E(r, v), sc = b.mu / r.length();
    propagate(r, v, b.mu, dt); assert.ok(Number.isFinite(r.x + v.x), `${b.id} ${k} ${f}`); assert.ok(Math.abs(E(r, v) - e0) < sc * 1e-6, `能量 ${b.id} ${k} ${f}`); assert.ok(Math.abs(r.clone().cross(v).length() - h) < h * 1e-6, `角動量 ${b.id} ${k} ${f}`);
    if (Math.abs(f) <= 1) { propagate(r, v, b.mu, -dt); assert.ok(r.distanceTo(r0) < r0.length() * 1e-6 && v.distanceTo(v0) < v0.length() * 1e-6, `折返 ${b.id} ${k} ${f}`); }
  }
});

test('新衛星與資料齊全：每顆天體都有地形、文字與過場', async () => {
  const { BODIES, SUN, HOMEB, NEAR } = await import('../src/sim/bodies.ts'); const { SCENES } = await import('../src/ui/scenes.ts'); const { experiments } = await import('../src/sim/science.ts'); void experiments;
  for (const b of BODIES) { if (b === SUN) continue; if (b.parent && b.parent !== SUN) assert.ok(b.soi > b.radius * 1.4 && b.a > b.parent.radius * 1.5, b.id); if (!b.gas) for (let i = 0; i < 200; i++) { const d = new Vector3(Math.sin(i * 3.1), Math.cos(i * 1.7), Math.sin(i * 7.3 + 1)).normalize(), h = b.height(d); assert.ok(Number.isFinite(h) && (b.sea || Math.abs(h) < b.radius * .5) && (b.atm || b.railAlt > h * .9), `${b.id} ${h}`); } if (b !== HOMEB) assert.ok(SCENES[b.id], '過場 ' + b.id); if (!b.gas && b !== HOMEB && b !== NEAR) assert.ok(SCENES['land_' + b.id], '著陸過場 ' + b.id); }
});
test('漂流瓶：探測器能飛出太陽系', () => {
  const s = new Vessel(find1('漂流瓶')); s.target = 'beyond'; const T0 = performance.now(); let t = 0;
  while (!s.feats.has('echo') && s.phase !== 'dead' && performance.now() - T0 < 50_000) { const a = advise(s); autopilot(s, a, .05); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(.05 * k); t += .05 * k; }
  console.log(s.phase, s.body.id, (s.r.length() / 1e11).toFixed(2), s.deltaV.toFixed(0), t | 0); assert.ok(s.feats.has('escape') && s.feats.has('edge') && s.feats.has('echo'));
});
test('照步驟框能登陸小衛星與彗星，不會中途卡住', async () => {
  const { tour } = await import('../tools/faraway.ts');
  for (const id of ['herd', 'plume', 'hoar']) { const r = tour('遠行', id, { ms: 40_000, delay: .8 }); assert.ok(r.s.feats.has('land:' + id), `${id} ${r.s.phase} ${r.s.cause}`); assert.notEqual(r.s.phase, 'dead', `${id} ${r.s.cause}`); assert.ok(r.turns < 1500, `${id} 提示跳了 ${r.turns} 次`); }
});
test('組裝時的任務檢查會看船上帶了什麼', async () => {
  const { packOf, kids } = await import('../src/sim/pack.ts'), { JOB } = await import('../src/sim/career.ts'); const ship = (n: string) => { const s = new Vessel(SAMPLES.concat(STARTER).find(x => x.name === n)!); return { insts: s.L.insts, mass: s.mass }; };
  const bal = ship('晨霧'), all = (k: string, s: typeof bal) => packOf(k, s).every(p => p.ok); assert.ok(all('a-ground', bal) && all('a-lift', bal) && all('a-home', bal)); assert.ok(!all('b-fire', bal)); assert.ok(all('b-back', ship('小哨兵')));
  assert.equal(kids(bal), 0); assert.ok(kids(ship('盤子塔')) >= 4, String(kids(ship('盤子塔')))); for (const k in JOB) for (const p of packOf(k, bal)) assert.ok(p.text.length > 1);
});
test('實驗重做也算任務，但要在對的地方做', async () => {
  const { experiments, tested } = await import('../src/sim/science.ts'), { Career, JOB } = await import('../src/sim/career.ts'); const c = new Career(); c.deal(); const s = new Vessel(STARTER.find(x => x.name === '晨霧')!), f = () => ({ s, mass: s.mass, deployed: 0, sats: 0, drove: 0, solidOnly: true, ended: false, soft: 99, boosterHome: false });
  const L = experiments(s); assert.ok(L.length >= 2); for (const q of L) c.science(q.key); const s2 = f(); assert.equal(c.watch(s2, 0).jobs.length, 0);
  tested(s, L); assert.ok(JOB['a-ground'].ok(f())); assert.ok(c.watch(f(), 0).jobs.some(j => j.k === 'a-ground')); assert.ok(!JOB.salt.ok(f()), '在家做的實驗不能抵鹽鏡');
});
test('飛機好操控：轉彎不側滑，放手會改平，關油門也不翻', async () => {
  const { fly } = await import('../tools/planefeel.ts'); const f = fly(), { run, st, s } = f; for (let i = 0; i < 40 && st().V < 62; i++) run('', .5); run('', 1.8, { p: -1 }); run('', 14); s.setGear(false);
  for (const y of [1, -1]) { const h0 = st().hd; run('', 4, { y }); const a = st(); assert.ok(a.ph * y > 30 && a.ph * y < 55, `傾斜 ${a.ph}`); assert.ok(Math.abs(a.be) < 3, `側滑 ${a.be}`); assert.ok((h0 - a.hd) * y > 5, '有轉彎'); run('', 5); assert.ok(Math.abs(st().ph) < 3 && Math.abs(st().be) < 2, `放手後傾斜 ${st().ph}`); }
  run('', .5, { p: 1 }); run('', 2.5); const g = st().ga; run('', 4); assert.ok(Math.abs(st().ga - g) < 2, '放手後航跡不亂晃');
  run('', 2, { r: 1 }); run('', 7); assert.ok(Math.abs(st().ph) < 75, '滾轉後不會倒飛'); s.throttle = 0; run('', 50); assert.ok(s.phase === 'dead' || Math.abs(st().ph) < 75); run('', 3, { p: -1 }); assert.ok(Math.abs(st().be) < 8, '失速也不打轉');
});
test('新手照提示能起飛、繞回來、落在跑道上', async () => {
  const { flight } = await import('../tools/pilot.ts'), { fix } = await import('../src/sim/pilot.ts'); for (const d of [.4, .8]) { const { s } = flight(d), q = fix(s); assert.equal(s.phase, 'landed', `${d} ${s.cause}`); assert.equal(s.aero.insts.length, 15, '零件都在'); assert.ok(Math.abs(q.n) < 45 && q.e > -2100 && q.e < -100, `停在 ${q.e | 0}, ${q.n | 0}`); }
});
test('太空站：吃補給、寄研究成果、補給船與換班', async () => {
  const { settle, isBase, daysLeft } = await import('../src/sim/station.ts'), { join, pair } = await import('../src/sim/dock.ts'), { DAY } = await import('../src/sim/bodies.ts'), { Career } = await import('../src/sim/career.ts');
  const st = new Vessel(make('站', ['dock'], ['crew', 'core', 'labM', 'store', 'dock'])), up = new Vessel(make('補', ['dock'], ['core', 'store'])), man = new Vessel(find1('來客')); orb(st, 110_000, 0); orb(up, 110_000, .0001); orb(man, 110_000, .0001); assert.ok(isBase(st) && !isBase(up)); assert.equal(st.food, 240);
  let rp = 0; settle(st, 0); for (let d = 1; d <= 90; d++) rp += settle(st, d * DAY)?.rp ?? 0; assert.ok(rp >= 10 && rp <= 14, `知識 ${rp}`); assert.ok(Math.abs(st.food - 60) < 1 && st.stay > 89);
  const J = join(up, st, pair(up, st)!); assert.ok(J.feats.has('resupply')); assert.ok(Math.abs(J.food - 300) < 1); J.undock(); const F = J.forks[0]; assert.equal(F.named(), '站'); assert.equal(J.named(), '補'); assert.equal(F.food, 240, '有人的那一邊先補滿'); assert.ok(Math.abs(J.food - 60) < 1); assert.ok(F.stay > 89);
  let dry = 0, low = 0; F.foodT = 0; for (let d = 1; d < 200; d++) { const m = settle(F, d * DAY); dry += +!!m?.dry; low += +!!m?.low; } assert.equal(dry, 1); assert.equal(low, 1); assert.equal(F.stay, 0); assert.ok(daysLeft(F) < .1);
  const K = join(man, F, pair(man, F)!); K.undock(); assert.ok(K.feats.has('shift')); const c = new Career(), f0 = c.funds; c.mail('站', { rp: 4, fund: 70, low: false, dry: false }, 50, 0); assert.equal(c.funds - f0, 70);
});
test('推進節飛回發射場的回收坪', async () => {
  const { sendDeck, goBack } = await import('../src/sim/guide.ts'), s = new Vessel(find1('歸途')); let t = 0; while (!s.forks.length && t < 200) { const a = advise(s); if (s.fuel[2] < 3200 && s.stage < 2) a.stage = true; autopilot(s, a, .05); s.advance(.05); t += .05; } const b = s.forks[0]; assert.equal(sendDeck(b), 'home');
  while (b.phase === 'fly' && t < 900) { autopilot(b, goBack(b), .05); b.advance(.05); t += .05; } assert.equal(b.phase, 'landed'); assert.ok(b.touchSpeed < 4); assert.ok(b.toFixed(b.r).normalize().distanceTo(b.deck!) * 6e5 < 32);
});
test('近月救援：接到人以後會被帶回家', async () => { const { rescue } = await import('../tools/rescue.ts'), r = rescue('resc2'); assert.ok(r.saved > 0); assert.ok(['landed', 'splashed'].includes(r.s.phase)); assert.ok(r.s.body.home); assert.ok(r.s.L.insts.some(i => i.def.save && r.s.on(i))); });
test('軌道救援：吊艙跟著回到地面', async () => { const { rescue } = await import('../tools/rescue.ts'), r = rescue('resc'); assert.ok(r.saved > 0); assert.ok(['landed', 'splashed'].includes(r.s.phase)); assert.ok(r.s.L.insts.some(i => i.def.save && r.s.on(i))); });
test('設備指引一次只教一樣，學會就不再出現', async () => {
  const { gearSay } = await import('../src/sim/gear.ts'), { NEAR } = await import('../src/sim/bodies.ts'), s = new Vessel(find1('跳蚤')); assert.equal(gearSay(new Vessel(find1('遠方一號'))), null, '發射台上不打擾'); s.body = NEAR; s.phase = 'landed'; const q = gearSay(s, id => id === 'panel'); assert.ok(q && q.t && q.why); assert.equal(gearSay(s, () => true)?.key, undefined);
});
test('學校一課up：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('up').st, 'win'); });
test('學校二課round：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('round').st, 'win'); });
test('學校三課raise：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('raise').st, 'win'); });
test('學校四課dock：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('dock').st, 'win'); });
test('學校五課entry：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('entry').st, 'win'); });
test('學校六課moon：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('moon').st, 'win'); });
test('學校七課boost：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('boost').st, 'win'); });
test('學校八課wing：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('wing').st, 'win'); });
test('學校九課ring：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('ring').st, 'win'); });
test('學校十課dirt：照提示就能過', async () => { const { run } = await import('../tools/school.ts'); assert.equal(run('dirt').st, 'win'); });
test('兩種模式一開始都看得到所有星球', async () => {
  const { Knowledge } = await import('../src/sim/knowledge.ts'), { BODIES } = await import('../src/sim/bodies.ts');
  const a = new Knowledge(); assert.equal(a.bodies().length, BODIES.length - 2); assert.ok(BODIES.every(b => a.known(b.id))); assert.ok(a.of('rust').percent === 0, '地表仍要自己測繪'); a.unlock(); assert.ok(BODIES.every(b => a.lv(b.id) === 'explored'));
});
test('每艘範例都標了用途', async () => {
  const { DEMO } = await import('../src/sim/demo.ts'), { STARTER } = await import('../src/sim/design.ts'), { BODY } = await import('../src/sim/bodies.ts');
  assert.deepEqual([...STARTER, ...SAMPLES].map(d => d.name).sort(), Object.keys(DEMO).sort()); for (const d of Object.values(DEMO)) assert.ok(d.use && d.how && (!d.go || d.go === 'moon' || d.go === 'beyond' || BODY[d.go]));
});
test('電腦示範：投放型會放出載具，太空站不會掉回來', () => {
  const run = (n: string) => { const s = new Vessel(SAMPLES.find(d => d.name === n)!); let t = 0; while (s.phase !== 'dead' && t < 2e4) { const a = advise(s); if (a.done) break; autopilot(s, a, .04); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(.04 * k); t += .04 * k; } return s; };
  for (const [n, k] of [['織星', 2], ['三葉草', 3], ['盤子塔', 4], ['驛站', 0]] as const) { const s = run(n); assert.ok(s.inOrbit && s.phase === 'fly', n + s.cause); assert.equal(s.forks.length, k, n); }
  assert.equal(run('蜻蜓').phase, 'landed');
});
test('電腦示範：拓荒者各種畫面速率都能把車完整放到近月', () => {
  for (const dt of [.0167, .04]) { const s = new Vessel(SAMPLES.find(d => d.name === '拓荒者')!); s.target = 'moon'; let t = 0; while (s.phase !== 'dead' && !s.feats.has('dropped') && t < 1e5) { const a = advise(s); autopilot(s, a, dt); const k = s.canRail ? Math.max(1, a.warp) : 1; s.advance(dt * k); t += dt * k; } assert.equal(s.forks.length, 1, `dt ${dt} ${s.cause}`); assert.equal(s.forks[0].wheels, 4); }
});
test('近月救援：畫面慢一點也接得到人', async () => { const { rescue } = await import('../tools/rescue.ts'), r = rescue('resc2', false, .033); assert.ok(r.saved > 0); assert.ok(r.s.body.home && ['landed', 'splashed'].includes(r.s.phase)); });
test('代飛選單：每種任務都會照做', async () => {
  const { order } = await import('../tools/orders.ts'); let r = order('遠方一號', 'orbit', 'home'); assert.match(r.why, /完成/); assert.ok(r.s.inOrbit); r = order('織星', 'drop', 'home'); assert.equal(r.forks.length, 2);
  r = order('三葉草', 'drop', 'near'); assert.match(r.why, /完成/); assert.equal(r.forks.length, 3); assert.equal(r.s.body.id, 'near'); r = order('望月', 'land', 'near'); assert.match(r.why, /完成/); assert.equal(r.s.phase, 'landed'); assert.equal(r.s.body.id, 'near');
});
test('代飛選單：繞行近月後可以再叫它回家', async () => {
  const { order } = await import('../tools/orders.ts'), { setOrder } = await import('../src/sim/order.ts'); for (const k of ['orbit', 'land'] as const) { const s = order('望月', k, 'near').s; setOrder(s, { k: 'back', b: 'home' }); let t = 0; while (s.phase !== 'dead' && !((s.phase === 'landed' || s.phase === 'splashed') && s.body.home) && t < 1e6) { const a = advise(s); autopilot(s, a, .04); const h = .04 * (s.canRail ? Math.max(1, a.warp) : 1); s.advance(h); t += h; } assert.ok(s.body.home && s.phase !== 'dead', k + s.cause + advise(s).text); }
});
test('代飛選單：車落地赭原', async () => { const { order } = await import('../tools/orders.ts'), r = order('遠耕', 'rover', 'rust'); assert.match(r.why, /完成/); assert.equal(r.forks[0].wheels, 4); assert.equal(r.s.body.id, 'rust'); });
test('代飛選單：行星軌道投放，不會煞過頭墜地', async () => { const { order } = await import('../tools/orders.ts'), r = order('遠播', 'drop', 'salt'); assert.match(r.why, /完成/); assert.equal(r.forks.length, 3); });
test('代飛選單：做不到的會說原因', async () => {
  const { cannot, FLOWN } = await import('../src/sim/order.ts'), v = (n: string) => new Vessel(SAMPLES.find(d => d.name === n)!); assert.match(cannot(v('遠方一號'), { k: 'drop', b: 'home' }), /沒有可以投放/); assert.match(cannot(v('望月'), { k: 'rover', b: 'near' }), /沒有可以放下的車/); assert.match(cannot(v('遠行'), { k: 'land', b: 'ring' }), /沒有地面/); assert.match(cannot(v('遠方一號'), { k: 'orbit', b: 'rust' }), /燃料不夠/); assert.match(cannot(v('遠行'), { k: 'away', b: 'away' }), /一去不回/);
  for (const f of FLOWN) for (const b of f.b) assert.equal(cannot(v(f.n), { k: f.k, b }), '', f.n + f.k + b);
});
test('降落會避開岩石：近月', async () => { const { rocky } = await import('../tools/rocky.ts'), x = rocky('拓荒者', 'rover', 'near', 1); assert.match(x.why, /完成/); assert.ok(x.k > 45); });
test('降落會避開岩石：赭原', async () => { const { rocky } = await import('../tools/rocky.ts'), x = rocky('遠耕', 'rover', 'rust', 4); assert.match(x.why, /完成/); assert.ok(x.k > 45); });

test('火箭倉庫：回收過的只付整備費、用掉就出庫、可以單獨拿出來、賣掉不會倒賺', async () => {
  const { Career, costOf } = await import('../src/sim/career.ts'), { refit, worth, salvage, match } = await import('../src/sim/depot.ts'), { layout, make: mk } = await import('../src/sim/design.ts');
  const c = new Career(), d = find1('歸途'), cost = costOf(d); c.funds = 1e5; for (const i of layout(d.root!).insts) void i; assert.equal(c.bill(d), cost); c.pay(d); assert.equal(c.funds, 1e5 - cost);
  const s = new Vessel(d); s.next(); while (!s.forks.length && s.stage < s.stages.length) s.next(); const b = s.forks[0]; assert.ok(b, '第一節分離'); b.phase = 'landed'; const u = c.stock(b, '第一節')!; assert.ok(u && c.stock(b, '第一節') === u); assert.equal(c.depot.length, 1);
  assert.equal(c.bill(d), cost - u.value + refit(u)); assert.ok(refit(u) < u.value * .3); assert.ok(worth(u) < u.value); const g = salvage(b)!; assert.equal(g.node.p, 'tankA'); assert.equal(layout(g.node).insts.length, Object.values(u.count).reduce((a, x) => a + x, 0));
  assert.equal(match(mk('別的', [], ['pod']), c.depot).length, 0); const e = Career.load(c.save()); assert.equal(e.depot.length, 1); assert.equal(e.bill(d), c.bill(d)); const f0 = c.funds, w = c.bill(d); c.pay(d); assert.equal(c.funds, f0 - w); assert.equal(c.depot.length, 0); assert.ok(c.share <= 1 && c.share > .9);
  b.phase = 'landed'; const u2 = c.stock(b, '第一節')!; assert.equal(u2.uses, 2); assert.equal(c.sell(u2.id), worth(u2)); assert.equal(c.depot.length, 0); assert.equal(c.sell(u2.id), 0);
});
test('星球任務：每顆星球三選一，粗短不細長，零件都解鎖得到', async () => {
  const { allMissions, parse, PLACES, loads } = await import('../src/sim/missions.ts'), { Career, TECHS } = await import('../src/sim/career.ts'), { demoOf } = await import('../src/sim/demo.ts'), { pickShip } = await import('../src/sim/order.ts'); const A = allMissions(); assert.equal(A.length, PLACES.reduce((a, b) => a + loads(b).length, 0)); const c = new Career(); for (const t of TECHS) c.tech.add(t.id);
  for (const d of A) { const v = new Vessel(d), I = v.L.insts, h = Math.max(...I.map(i => i.y + i.def.h)) - Math.min(...I.map(i => i.y)); assert.ok(h < 42, `${d.name} 高 ${h}`); assert.ok(parse(d.name) && demoOf(d)?.go, d.name); assert.deepEqual(c.locked(d), [], d.name); } assert.equal(pickShip({ k: 'orbit', b: 'rust' }), '赭原・探測衛星');
});
const homeBoth = async (k: 'orbit' | 'round' | 'rover', l: string) => { const { order } = await import('../tools/orders.ts'), r = order(`近月・${l}`, k, 'near', .06); assert.match(r.why, /home→landed/); assert.ok(r.s.body.home && r.s.phase === 'landed', r.why); assert.ok(r.s.touchSpeed < 6, r.why); };
test('整枚回收近月衛星：兩節都飛回來站穩', () => homeBoth('orbit', '探測衛星'));
test('整枚回收近月登陸船：兩節都飛回來站穩', () => homeBoth('round', '登陸船'));
test('整枚回收近月登陸車：兩節都飛回來站穩', () => homeBoth('rover', '登陸車'));
test('航向修正不會亂推：紅珊與蜂月都到得了', async () => { const { order } = await import('../tools/orders.ts'); for (const [n, k, b] of [['紅珊・探測衛星', 'orbit', 'reef'], ['蜂月・登陸車', 'rover', 'comb']] as const) assert.match(order(n, k, b, .1).why, /完成/, n); });
test('回收開關：關掉後不留燃料、不提早分離，打開又恢復', () => {
  const s = new Vessel(JSON.parse(JSON.stringify(find1('歸途')))), g = s.boosterG; assert.ok(g > 0 && s.wants(g)); s.setWants(g, false); assert.ok(!s.wants(g)); let t = 0, dt = .05;
  while (!s.forks.length && s.phase !== 'dead' && t < 400) { autopilot(s, advise(s), dt); s.advance(dt); t += dt; } const b = s.forks[0]; assert.ok(b, s.cause); assert.ok(!b.wants()); assert.ok(b.fuel.reduce((a, x) => a + x, 0) < 60, '燃料用到底'); assert.ok(JSON.stringify(s.design).includes('"rec":false'));
  const v = new Vessel(find1('歸途')); v.setWants(v.boosterG, false); v.setWants(v.boosterG, true); assert.ok(v.wants() && !JSON.stringify(v.design).includes('"rec"'));
});
test('飛機入庫：停回機場收進倉庫，再飛只付油錢，存讀檔還在', async () => {
  const { Career, costOf } = await import('../src/sim/career.ts'), { refit } = await import('../src/sim/depot.ts'), { FIELD } = await import('../src/sim/trade.ts'); const c = new Career(), d = JSON.parse(JSON.stringify(SAMPLES.find(x => x.name === '白鷺')!)); c.funds = 1e5; c.pay(d); const f0 = c.funds, s = new Vessel(d); s.park(FIELD.home, 1); s.phase = 'landed'; s.fuel = s.fuel.map(x => x * .5);
  const R = c.close({ s } as never, 100, ''); assert.equal(c.depot.length, 1, R.lines.join()); assert.equal(c.funds, f0); const u = c.depot[0]; assert.ok(u.plane && u.oil! > 0); assert.ok(refit(u) < u.value * .2); assert.equal(c.bill(d), costOf(d) - u.value + refit(u)); assert.equal(R.trust, 0); c.close({ s } as never, 100, ''); assert.equal(c.depot.length, 1); assert.equal(Career.load(c.save()).depot[0].oil, u.oil);
});

test('遠航推進節能自己回來', () => {
  for (const d of allMissions()) { const v = new Vessel(d); assert.ok(v.boosterG >= 0, d.name + ' 的第一節收不回來'); }
});
test('兩艘回收船相鄰時也站得上去', () => {
  decks.length = 0; for (let n = 0; n < 2; n++) { const s = new Vessel(JSON.parse(JSON.stringify(missionNamed('遠燈・登陸船')!))); while (!s.forks.length && s.met < 900) { autopilot(s, advise(s), .05); s.advance(.05); } const f = s.forks[0]; assert.ok(sendDeck(f)); for (let q = 0; f.phase === 'fly' && q < 900; q += .05) { autopilot(f, goBack(f), .05); f.advance(.05); } assert.equal(f.phase, 'landed', `第 ${n + 1} 節沒站上回收船`); }   // 第二次旁邊已經停著一艘船
  decks.length = 0;
});

test('雙向分離環：上下兩面都鬆開，環自己飄走', () => {
  for (const id of ['sepr', 'sepr_s', 'sepr_l', 'sepr_h', 'sepr_g']) for (const core of [false, true]) {
    assert.ok(PART[id]?.both, id); const s = new Vessel(make('試', [], ['pod', 'tank2', 'night', id, ...(core ? ['core'] : []), 'tank2', 'dawn'])); s.phase = 'fly'; s.body = HOMEB0; s.r.copy(s.up(new Vector3())).multiplyScalar(HOME.radius + 200_000);
    const m0 = s.mass; let k = 0; while (!s.drops.length && k++ < 6) s.next(); const ring = s.drops.filter(d => d.kind === 'ring'), rest = s.drops.filter(d => d.kind !== 'ring');
    assert.equal(ring.length, 1, id); assert.deepEqual(ring[0].insts.map(i => i.def.id), [id]); assert.equal(s.forks.length, core ? 1 : 0, id); assert.equal(rest.length, core ? 0 : 1, id);
    if (core) { const f = s.forks[0]; assert.ok(!f.aero.insts.some(i => i.def.both)); assert.ok(f.v.clone().sub(s.v).dot(s.nose(new Vector3())) < -1, '下面那節往後退'); assert.ok(Math.abs(s.mass + f.mass + PART[id].mass - m0) < 2, `${m0} ${s.mass} ${f.mass}`); const t = new Vessel(s.design); t.restore(s.snap()); assert.ok(Math.abs(t.mass - s.mass) < 1); }
    else assert.ok(rest[0].insts.length >= 2 && !rest[0].insts.some(i => i.def.both));
  }
  const s = new Vessel(make('舊', [], ['pod', 'tank2', 'night', 'dec', 'tank2', 'dawn'])); s.phase = 'fly'; let k = 0; while (!s.drops.length && k++ < 6) s.next(); assert.equal(s.drops.length, 1); assert.equal(s.drops[0].kind, 'stack');
});
test('委託判定：只認文字寫的那件事', async () => {
  const { JOB, FIRST } = await import('../src/sim/career.ts'); const bal = STARTER.find(d => d.name === '晨霧')!, s = new Vessel(bal), rk = new Vessel(find1('遠方一號')), f = (v: Vessel, o = {}) => ({ s: v, mass: 0, deployed: 0, sats: 0, fresh: 0, drove: 0, solidOnly: false, ended: true, soft: 1, boosterHome: false, bases: [], legs: [], ...o }) as never;
  s.maxAlt = rk.maxAlt = 510; assert.ok(JOB['a-lift'].ok(f(s))); assert.ok(!JOB['a-lift'].ok(f(rk)), '沒有氣球不算'); assert.ok(!JOB.stack.ok(f(rk, { sats: 9, fresh: 3 })), '以前放的不算'); assert.ok(JOB.stack.ok(f(rk, { fresh: 4 })));
  rk.feats.add('land:reef'); rk.feats.add('sample'); assert.ok(!JOB.coral.ok(f(rk)), '別顆星球的石頭不算'); rk.feats.add('sample:reef'); assert.ok(JOB.coral.ok(f(rk)));
  rk.feats.add('land:dusk'); rk.feats.add('flag'); assert.ok(!JOB.wall.ok(f(rk))); assert.ok(!JOB['pax-cape'].ok(f(rk, { legs: [{ from: 'cape', to: 'home' }] }))); assert.ok(FIRST.filter(j => !j.after && !j.need.length).length >= 4, '首飛前就能先接');
});
test('等一個月：連按十二次剛好十二個月，換委託一個月一次', async () => {
  const { Career, nextMonth, JOB } = await import('../src/sim/career.ts'); const c = new Career(); let t = 0; for (let i = 1; i <= 12; i++) { t = nextMonth(t); c.tick(t); assert.equal(c.month, i); }
  const { TECHS } = await import('../src/sim/career.ts'); for (const x of TECHS) c.tech.add(x.id); c.best = Object.fromEntries(Object.keys(JOB).filter(k => JOB[k].once).map(k => ['job:' + k, 1])); c.jobs = []; c.deal(); const j = c.jobs.find(q => !JOB[q.k].once)!;
  const n = c.jobs.length; assert.ok(c.swap(j.id)); assert.ok(!c.jobs.some(q => q.k === j.k)); assert.equal(c.jobs.length, n); assert.ok(!c.swap(c.jobs.find(q => !JOB[q.k].once)!.id), '同一個月不能再換'); assert.ok(!c.news.some(q => q.text.includes('undefined')));
});
test('缺件提示：每一種缺件都找得到零件', async () => {
  const { packOf, wantOf } = await import('../src/sim/pack.ts'), { JOB } = await import('../src/sim/career.ts'), { PARTS } = await import('../src/sim/parts.ts'); const none = { insts: [], mass: 9e6 }, skip = /^(全船不到|沒有其他引擎|不載人)/;
  for (const k in JOB) for (const p of packOf(k, none as never)) { if (p.ok || skip.test(p.text)) continue; const w = wantOf(p.text); assert.ok(w, `${k}：${p.text}`); assert.ok(PARTS.some(d => w![1](d)), p.text); }
});
test('匯入存檔：壞的不收，好的照收', async () => {
  const { inspect } = await import('../src/ui/store.ts'), { Career } = await import('../src/sim/career.ts'); const know = new Knowledge(), K = ['far-light-1-career', 'far-light-1-career-fleet']; void K; const M = JSON.stringify({ know: know.save(), career: new Career().save() });
  const { KEYS } = await import('../src/ui/store.ts') as never as { KEYS: Record<string, string[]> }; if (!KEYS) return; const [a, b] = KEYS.career; assert.equal(inspect('career', { [a]: M }).bad, ''); assert.ok(inspect('career', { [a]: M.slice(0, 40) }).bad); assert.ok(inspect('career', { [a]: JSON.stringify({ know: know.save() }) }).bad); assert.ok(inspect('career', { [b]: '[{}]' }).bad); assert.deepEqual(inspect('career', { [a]: M, [b]: '[{"name":"壞船"}]' }).lost, ['壞船']);
});
test('失事重造：認設計，不認船名', async () => { const { Career } = await import('../src/sim/career.ts'); const c = new Career(), d = clone(STARTER[0]); c.funds = 9999; assert.ok(!c.again(d)); assert.ok(c.pay(d) >= 0); c.redo = c.lau[c.launches].k; const r = clone(d); r.name = '換了名字'; assert.ok(c.again(r)); const e = clone(find1('遠方一號')); (e as { name: string }).name = d.name; assert.ok(!c.again(e)); });

test('科技證據：沒證據不能研究，兩條路都通，重載不丟，而且不會互相卡死', () => {
  const c = new Career(); c.tech = new Set(TECHS.map(t => t.id).filter(t => { const up = (x: string): boolean => ['comm2', 'mineT', 'station2'].includes(x) || TECH[x].need.some(up); return !up(t); })); c.rp = 999;
  for (const [id, P] of Object.entries(PROOF)) {
    assert.ok(!c.learn(id), id); const far = new Set<string>(), dig = (t: string) => { for (const n of TECH[t].need) if (!far.has(n)) { far.add(n); dig(n); } }; dig(id);
    for (const w of P.ways) { const own = new Set<string>(), up = (t: string) => { own.add(t); TECH[t].need.forEach(up); }; w.tech.forEach(up); assert.ok(!own.has(id), `${id} 要先有自己`); assert.ok(w.parts.some(p => { const t = TECHS.find(q => q.parts.includes(p)); return t && own.has(t.id); }), `${id}/${w.id} 的零件拿不到`); for (const t of own) assert.ok(!PROOF[t], `${id} 卡在 ${t}`); }
    assert.ok(P.ways.some(w => w.tech.every(t => far.has(t))), `${id} 至少一條路不用多學別的`);
  }
  assert.ok(c.prove('mineT', 'spec', 5, '甲')); assert.ok(!c.prove('mineT', 'sample', 9, '乙')); const d = Career.load(c.save()); assert.equal(d.proof.mineT.ship, '甲'); const rp = d.rp; assert.ok(d.learn('mineT')); assert.equal(d.rp, rp - TECH.mineT.rp); assert.ok(!d.learn('mineT'));
  assert.deepEqual(oldProof({ 'spec:near:low': '反射光裡缺了一小段，那是水冰的指紋。' }, []).map(x => x[0]), ['comm2', 'mineT']); assert.deepEqual(oldProof({ 'temp:home:land': '海風' }, ['紅土']), []);
});
test('試驗場：缺油、過重、沒傘、翻倒都說得出原因，而且不動到原本的設計', () => {
  const d = clone(STARTER[0]), was = JSON.stringify(d), O = { ...SETUP }; for (const t of Object.keys(RUN) as (keyof typeof RUN)[]) RUN[t](d, O); assert.equal(JSON.stringify(d), was);
  const f = SAMPLES.find(x => x.name === '遠行')!; assert.ok(RUN.burn(f, O).ok); const dry = RUN.burn(f, { ...O, fuel: 0 }); assert.ok(!dry.ok, dry.head); assert.match(dry.say, /燃料/);
  assert.match(RUN.chute(f, { ...O, body: 'near' }).say, /沒有空氣/); assert.ok(RUN.chute(f, { ...O, last: true }).ok); const hard = RUN.legs(f, { ...O, last: false, down: 18, side: 6 }); assert.ok(!hard.ok);
  assert.ok(RUN.wind(f, O).ok); assert.ok(!RUN.tilt(f, { ...O, last: false, slope: 45 }).ok); const a = RUN.legs(f, O), b = RUN.legs(f, O); assert.deepEqual(a.rows, b.rows);
});

test('零件系列與常用船：換尺寸不動其他零件、接不上就不換、改名不失聯', () => {
  assert.equal(new Set(PARTS.flatMap(p => family(p).map(q => q.id))).size, PARTS.length); const d = clone(SAMPLES.find(x => x.name === '遠行')!), was = JSON.stringify(d); let n = 0;
  walk(d.root, k => { for (const q of family(PART[k.p])) if (q.id !== k.p) { const w = swap(d, k.u, q.id); n++; if (!w.ok) { assert.ok(w.why); assert.equal(w.d, d); continue; } const L: string[] = [], M: string[] = []; walk(d.root, x => { L.push(x.u === k.u ? '*' : `${x.u}${x.p}`); }); walk(w.d.root, x => { M.push(x.u === k.u ? '*' : `${x.u}${x.p}`); }); assert.deepEqual(M, L); } }); assert.ok(n > 5); assert.equal(JSON.stringify(d), was);
  const S: Record<string, typeof d> = { 甲: stamp(d) }; assign(S, '甲', 'moon'); const id = S['甲'].id; S['乙'] = S['甲']; delete S['甲']; S['乙'].name = '乙'; assert.equal(usual(S, 'moon')!.name, '乙'); assert.ok(!usual(S, 'moon')!.stale);
  const e = clone(S['乙']); e.stages.push([]); S['乙'] = stamp(e, S['乙']); assert.equal(S['乙'].id, id); assert.equal(S['乙'].rev, 2); assert.ok(usual(S, 'moon')!.stale); assert.ok(usual(S, 'moon', () => false)!.lack.length > 0); S['丙'] = stamp(d); assign(S, '丙', 'moon'); assert.equal(usual(S, 'moon')!.name, '丙'); assert.ok(!S['乙'].role);
});

test('委託返航：和一格一格飛的結果相同，缺設備就停下，不能免費回家', () => {
  for (const w of ['home', 'near'] as const) { const s = homeFrom(w); assert.equal(blocked(s), ''); const a = flyHome(twin(s)), q = twin(s), h = crewHome(q); assert.equal(h.end, 'near'); assert.equal(q.phase, a.phase); assert.ok(Math.abs(q.mass - a.mass) < 20 && Math.abs(q.t - a.t) < 120 && q.touchSpeed < 9, `${q.mass} ${a.mass} ${q.t - a.t}`); assert.equal(q.samples.length, a.samples.length); assert.equal(q.crew, a.crew);
    const e = twin(s); e.fuel = e.fuel.map(() => 0); e.rebuild(); assert.match(blocked(e), /燃料|引擎/); const c = twin(s); c.crew = 0; c.charge = 0; assert.match(blocked(c), /電/); }
  const m = homeFrom('near'); m.fuel = m.fuel.map(x => x * .3); m.rebuild(); const h = new Homing(m); while (!h.end) { h.run(20); m.events.length = 0; } assert.equal(h.end, 'stop'); assert.equal(m.body.id, 'near');
});
test('教學熟練度：同一趟只算一次，成功兩趟才縮短', () => {
  const b: Record<string, number> = {}, s = new Vessel(); s.feats.add('sci'); const trip: string[] = []; learnt(b, trip, doneNow(s)); learnt(b, trip, doneNow(s)); assert.equal(b['sk:sci'], 1); assert.ok(!skilled(b, 'sci')); learnt(b, [], doneNow(s)); assert.ok(skilled(b, 'sci'));
});

const near2 = (n: string, ids: string[], d = 20) => { const v = new Vessel(find1(n)); putOrbit(v, NEAR, 40_000, 40_000, 0); v.board(ids); if (d) v.r.addScaledVector(v.r.clone().normalize(), d); return v; };
test('救援：分兩趟接人，每個人永遠只在一個地方，落地才算完成', () => {
  const P = START(), L: Case[] = []; for (let i = 0; i < 3; i++) hire(P); const a = near2('遠方一號', [], 0); a.board(P.slice(0, a.seats).map(p => p.id)); const n0 = a.crew; assert.ok(n0 >= 1); const c = callHelp(L, a, '甲', 1); assert.equal(callHelp(L, a, '甲', 2), c); assert.equal(L.length, 1);
  const b = near2('遠方一號', []); assert.equal(room(b), b.seats); assert.ok(bridge(a, b)?.ok, bridge(a, b)?.why); const far = near2('遠方一號', [], 90); assert.ok(!bridge(a, far)?.ok);
  const all = [...a.aboard!]; assert.deepEqual(moveCrew(L, P, a, far, all, '丙', 3), []); const got = moveCrew(L, P, a, b, [...all, ...all, 'p99'], '乙', 4); assert.deepEqual(got, all.slice(0, b.seats)); const ids = [...a.aboard!, ...b.aboard!]; assert.equal(new Set(ids).size, n0); assert.equal(ids.length, n0);
  assert.equal(review(L, P, [a, b], null, '', 5).length, 0); assert.equal(review(L, P, [a], b, '乙', 6).length, a.crew ? 0 : 1); if (!a.crew) assert.equal(c.state, 'safe'); assert.equal(review(L, P, [], b, '乙', 7).length, 0);
});
test('救援：自行脫困解除求救，別國求援一次最多一件而且讀檔不重抽', () => {
  const P = START(), L: Case[] = [], a = near2('遠方一號', ['p0']); const c = callHelp(L, a, '甲', 1); review(L, P, [], a, '甲', 9); assert.equal(c.state, 'self');
  const run = () => { const Q = START(), K: Case[] = []; for (let m = 1; m < 80; m++) crisis(K, Q, m, m * 30 * DAY, 777, true); return K; }, x = run(), y = run(); assert.equal(x.length, 1); assert.deepEqual(x, y); const w = wreckOf(x[0], x[0].t); assert.deepEqual(w.aboard, x[0].who); assert.equal(w.crew, 2); assert.equal(w.deltaV, 0);
  const W = loadWorld({ people: [person0('p0', '甲', 'eng', 0)], later: 5 }); assert.equal((W as unknown as { later: number }).later, 5); assert.ok(once(W, 'k', 1)); assert.ok(!once(loadWorld(JSON.parse(JSON.stringify(W))), 'k', 2));
});
test('名冊：分離和對接都不會多出或少掉一個人，舊檔補歷史組員', () => {
  const P = START(), v = near2('遠方一號', []); v.aboard = null; v.rebuild(); const n = v.crew; assert.equal(legacy(P, v, '老船', 5), n); assert.equal(legacy(P, v, '老船', 5), 0); assert.equal(new Set(P.map(p => p.name)).size, P.length); assert.equal(readyCrew(P, [{ name: '老船', v }], 9).length, P.length - n);
  const ids = [...v.aboard!]; for (let k = 0; k < 6; k++) v.next(); const all = [v, ...v.forks].flatMap(q => q.aboard ?? []); assert.deepEqual([...all].sort(), [...ids].sort()); assert.equal(pickCrew(P, 3).length, 3);
});

const onMoon = (d: ReturnType<typeof make>, lat = .97, lon = 0) => { const v = new Vessel(d), k = Math.sqrt(1 - lat * lat), n = new Vector3(k * Math.cos(lon), lat, k * Math.sin(lon)); v.body = NEAR; v.phase = 'landed'; v.restDir.copy(n); v.restR = NEAR.radius + NEAR.height(n) + 3; v.restQ.setFromUnitVectors(new Vector3(0, 1, 0), n); v.board([]); v.advance(1e-6); return v; };
test('據點：接電、過夜、滿倉、加油都對得起總量，分幾次算結果一樣', () => {
  const mk = () => { const h = onMoon(make('艙', [], ['pod3', 'store', 'batL', 'batL', 'tank4', ['core', { p: 'panelX', y: 0, a: 0, n: 2 }, { p: 'mineS', y: 0, a: 1.6, n: 2 }]] as never)); h.board(['p0', 'p1']); h.fuel = h.fuel.map(() => 0); h.rebuild(); return h; };
  const a = mk(), L: Parameters<typeof found>[0] = [], b = found(L, a, a.t); assert.equal(members(b, [a]).length, 1); const r = rates(b, [a]); assert.ok(r.mine > 0 && r.cap > 1000 && r.fuelCap > 0, JSON.stringify(r)); const t0 = a.t, food0 = a.food;
  const c = mk(), b2 = found([], c, c.t); runBase(b, [a], t0 + 40 * DAY); for (let i = 1; i <= 80; i++) runBase(b2, [c], t0 + i * DAY / 2); assert.ok(Math.abs(a.food - c.food) < .01 && Math.abs(fuelIn(a) - fuelIn(c)) < 1 && Math.abs(b.ore - b2.ore) < 1 && Math.abs(b.e - b2.e) < .01, `${a.food} ${c.food} ${fuelIn(a)} ${fuelIn(c)} ${b.e} ${b2.e}`);
  assert.ok(Math.abs(food0 - a.food - 80) < .5); assert.ok(b.nights >= 5); assert.ok(fuelRoom(a) < 1 && b.ore <= r.oreCap); assert.match(stops(b, rates(b, [a]), b.t).join(), /滿/); assert.ok('mine' in b.done && 'stay' in b.done, JSON.stringify([b, rates(b, [a])]));
  const s = onMoon(make('船', [], ['core', 'tank4', 'night'])); s.fuel = s.fuel.map(() => 0); s.rebuild(); const all = fuelIn(a); const g = refuel(b, [a], s, 500); assert.equal(Math.round(g), 500); assert.ok(Math.abs(fuelIn(a) + fuelIn(s) - all) < .01); assert.equal(refuel(b, [a], s, 1e9) <= all, true); assert.ok(Math.abs(fuelIn(a) + fuelIn(s) - all) < .01);
  const e = s.charge + a.charge; link(b, [a], s); a.charge = a.capE * b.e; s.charge = s.capE * b.e; assert.ok(Math.abs(s.charge + a.charge - e) < 1); unlink(b, s); assert.equal(members(b, [a, s]).length, 1);
  a.food = 300; const sup = onMoon(make('補給', [], ['core', 'store'])); const f0 = a.food + sup.food, u = unload([a], sup, 240, 0); assert.ok(u.food <= a.larder()); assert.ok(Math.abs(a.food + sup.food - f0) < 1e-6);
});
test('通訊：背面連不上，一顆衛星經過才通，撤掉就恢復盲區', () => {
  const mk = (x: number) => { const v = new Vessel(make('車', [], [['core', { p: 'dishS', y: 0, a: 0 }, { p: 'batS', y: 0, a: 2 }]] as never)); const h = NEAR.pos(v.t, new Vector3()).normalize().multiplyScalar(x); v.body = NEAR; v.phase = 'landed'; v.restDir.copy(v.toFixed(h).normalize()); v.restR = NEAR.radius + NEAR.height(v.restDir) + 2; v.advance(1e-6); v.reach = Math.max(v.reach, 5e7); v.charge = 100; return v; };
  const back = mk(1), front = mk(-1); assert.ok(netPath(front, []).ok, netPath(front, []).why); const p = netPath(back, []); assert.ok(!p.ok); assert.match(p.why, /近月/);
  const sat = new Vessel(make('衛星', [], ['core'])); putOrbit(sat, NEAR, 900_000, 900_000, 0); sat.reach = 5e7; sat.charge = 100; const S = [{ name: '一號', v: sat }]; let n = 0; const T = sat.orbit.period; for (let i = 0; i < 60; i++) if (netPath(back, S, back.t + T * i / 60).ok) n++; assert.ok(n > 3 && n < 60, String(n)); assert.ok(!netPath(back, [], back.t).ok); sat.charge = 0; for (let i = 0; i < 20; i++) assert.ok(!netPath(back, S, back.t + T * i / 20).ok);
});
test('補給航線：補到二十只送十和二，錢和貨逐筆對得上', () => {
  assert.equal(loadFor(20, 8, 0, 10, 99), 10); assert.equal(loadFor(20, 18, 0, 10, 99), 2); assert.equal(loadFor(20, 8, 10, 10, 99), 2); const R: Route[] = [], U: Run[] = [], d = find1('遠方一號'); prove(R, 'b1', d, 10, 0, 5, null); assert.equal(R[0].n, 1); R[0].body = 'near'; const st = { body: 'near', food: 8, foodCap: 99, fuel: 0, fuelCap: 0 }; let funds = 5000, paid = 0; const w = { stock: () => st, bill: () => 100, funds: () => funds, pay: () => (funds -= 100, paid++, true), put: (_: string, f: number) => { st.food += f; return { food: f, fuel: 0 }; }, say: () => {} };
  Object.assign(R[0].plan, { ...newPlan(), on: true, target: 20 }); haul(R, U, 0, w); assert.equal(U.length, 0); prove(R, 'b1', d, 10, 0, 5, null); assert.equal(R.length, 1); haul(R, U, 0, w); haul(R, U, 0, w); assert.equal(U.length, 1); assert.equal(U[0].food, 10); for (let k = 1; k < 90; k++) haul(R, U, k * DAY, w); assert.equal(st.food, 20); assert.deepEqual(U.map(u => u.food), [10, 2]); assert.equal(paid, 2); assert.equal(funds, 4800);
  st.food = 5; R[0].plan.min = 10; haul(R, U, 90 * DAY, w); const u = U[U.length - 1]; turnBack(u, 91 * DAY); for (let k = 91; k < 95; k++) haul(R, U, k * DAY, w); assert.equal(u.gotFood, 0); assert.equal(u.state, 'done'); const e = clone(d); e.stages.push([]); prove(R, 'b1', make('別的', [], ['core']), 10, 0, 5, null); assert.equal(R.length, 2);
  const lead = phaseOf('rust', 5e6)!, x = windowIn({ lead }, 'rust', 9e6); assert.ok(x > 0); assert.ok(Math.abs(phaseOf('rust', 9e6 + x)! - lead) < .02); assert.equal(windowIn({ lead: null }, 'near', 0), 0);
});

test('天氣：同一天同一地點永遠一樣，真空沒有風，新手頭幾次是好天氣', async () => {
  const { airAt, clearAt, windVec, WIND } = await import('../src/sim/weather.ts'), { BODY, DAY, HOMEB } = await import('../src/sim/bodies.ts'), d = SITE.up.clone(); let bad = 0, dust = 0, n = 0;
  for (let i = 0; i < 600; i++) { const t = i * DAY / 3, a = airAt(HOMEB, d, t, .37); assert.deepEqual(a, airAt(HOMEB, d, t, .37)); if (a.level >= 2) bad++; assert.ok(airAt(HOMEB, d, t, .37, true).level < 2); assert.ok(a.sun > .1 && a.sun <= 1); if (airAt(BODY.rust, d, t * 4, .37).sun < .5) dust++; n++; const b = airAt(HOMEB, d, t + 60, .37); assert.ok(Math.hypot(a.e - b.e, a.n - b.n) < .3, '不會突然變'); }
  assert.ok(bad > n * .03 && bad < n * .4, `壞天氣 ${bad}/${n}`); assert.ok(dust > 5 && dust < n * .5, `沙塵 ${dust}`); const N = airAt(BODY.near, d, 1e6, .37); assert.equal(N.e, 0); assert.equal(N.n, 0); assert.equal(windVec(N, d, 1).length(), 0); assert.ok(clearAt(HOMEB, d, 0, .37) !== null); assert.equal(WIND({ ...N, e: 5 }), '西風 5 m/s');
});
test('天氣：風會把降落傘往下風處帶，大氣外沒有作用', async () => {
  const { windVec } = await import('../src/sim/weather.ts'), go = (e: number) => { const v = new Vessel(make('傘', ['chute'], ['pod', 'dec', 'tank1', 'ember'])); v.phase = 'fly'; const d = SITE.up.clone(); v.r.copy(v.toInertial(d.clone().multiplyScalar(HOME.radius + 2500))); v.v.copy(v.r).applyAxisAngle(new Vector3(0, 1, 0), Math.PI / 2); v.v.set(0, 0, 0); v.v.sub(v.airVel()); v.chute = 'armed'; windVec({ e, n: 0, sun: 1, view: 1, name: '', level: 0, tip: '', rain: 0, dust: 0 }, d, 1, v.gust); for (let i = 0; i < 4000 && v.phase === 'fly'; i++) v.advance(.02); const p = v.toFixed(v.r).normalize(), east = new Vector3(0, 1, 0).cross(d).normalize(); return p.sub(d).dot(east) * HOME.radius; };
  const a = go(0), b = go(8); assert.ok(b - a > 40, `漂了 ${(b - a).toFixed(0)} 公尺`); const v = new Vessel(STARTER[0]); v.r.setLength(HOME.radius + 2e5); v.gust.set(50, 0, 0); assert.ok(v.aerVel().distanceTo(v.airVel()) < 1e-9);
});
test('燈塔：六座都有主要與替代做法，擦身飛過不算，答案讀檔後不變', async () => {
  const K = await import('../src/sim/tower.ts'), { CLUES, spotOf } = await import('../src/sim/clue.ts'), { BODY } = await import('../src/sim/bodies.ts');
  const off = (p: Vector3, m: number, R: number, a = 0) => { const e = new Vector3(0, 1, 0).cross(p).normalize(), n = p.clone().cross(e); return p.clone().addScaledVector(e, Math.sin(a) * m / R).addScaledVector(n, Math.cos(a) * m / R).normalize(); }, H = (o: object) => ({ d: new Vector3(1, 0, 0), alt: 0, still: true, orbit: false, t: 0, echo: false, drill: false, crew: false, dish: true, wet: false, walk: false, ...o });
  for (const c of CLUES) { const p = spotOf(c), B = BODY[c.body], T = K.newTrace(); assert.ok(K.SITES[c.id].gear && K.SITES[c.id].alt); assert.equal(K.targetOf(c.id, T), null); if (!['near', 'mist'].includes(c.id)) { assert.equal(K.can(c.id, T, H({ d: off(p, 5000, B.radius) })), null, c.id + '還沒到'); assert.ok(K.can(c.id, T, H({ d: off(p, 100, B.radius) }))); assert.ok(K.can(c.id, T, H({ d: off(p, 20, B.radius), walk: true })), '沒有專用設備也能走過去做'); } }
  const n = spotOf(CLUES[0]), R = BODY.near.radius;
  for (const seed of [.1, .5, .93]) { for (const orbit of [false, true]) { const T = K.newTrace(), D = orbit ? 40_000 : 3000; assert.equal(K.sense('near', T, H({ d: off(n, D, R, 0), orbit }), seed).ok, false); assert.equal(K.sense('near', T, H({ d: off(n, D * .98, R, .02), orbit }), seed).ok, false, '太接近'); assert.ok(K.sense('near', T, H({ d: off(n, D, R, 1.3), orbit }), seed).ok); assert.ok(T.at); const x = K.cross(T.obs[0], T.obs[T.obs.length - 1])!; assert.ok(x.distanceTo(n) * R < D * .12, '兩條線真的交在塔附近'); }
    const M = K.newTrace(), m = spotOf(CLUES[2]); assert.equal(K.sense('mist', M, H({ d: m, alt: 2000 }), seed).ok, false); assert.ok(!K.twoScans(M)); assert.ok(K.sense('mist', M, H({ d: m, alt: 6000 }), seed).ok); const O = K.newTrace(); K.sense('mist', O, H({ d: m, alt: 90_000, orbit: true }), seed); assert.ok(K.sense('mist', O, H({ d: m, alt: 90_000, orbit: true, t: 1300 }), seed).ok, '從軌道掃兩次也行');
    assert.equal(K.waves(seed).filter(w => w.ok).length, 1); assert.ok(K.waves(seed).every(w => w.ok === (w.period === 11))); assert.equal(K.blips(seed).filter(b => b.ok).length, 1); for (const b of K.blips(seed)) if (!b.ok) assert.ok(Math.hypot(b.a[0] - b.b[0], b.a[1] - b.b[1]) > .05); const h = K.holeOf(seed); for (let i = 0; i < K.SOIL; i++) if (i !== h) assert.ok(K.echoAt(seed, i).depth < K.echoAt(seed, h).depth); const ice = Array.from({ length: K.ICES }, (_, i) => K.iceAt(seed, i)); assert.equal(ice.filter(i => i.ok && !i.crack).length, 1); assert.ok(ice.every(i => i.ok || i.thick > 15));
    const c = K.cave(seed), seen = new Set(['3,0']), q = [[3, 0]]; while (q.length) { const [x, y] = q.shift()!; for (const [a, b] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { const X = x + a, Y = y + b; if (X >= 0 && Y >= 0 && X < c.W && Y < c.L && !c.g[Y][X] && !seen.has(X + ',' + Y)) { seen.add(X + ',' + Y); q.push([X, Y]); } } } assert.ok(seen.has(c.end.join()), '冰下走得到塔'); assert.deepEqual(K.cave(seed), c); const d = K.drift(seed); assert.ok(3 - d.v[0] * 2 >= 0 && 3 - d.v[1] * 2 <= 6); }
});
test('出發時機：省油窗口不會比現在走更貴，較早抵達真的比較早', async () => {
  const { options, topOf } = await import('../src/sim/depart.ts'), { BODY } = await import('../src/sim/bodies.ts'); for (const id of ['rust', 'mist', 'salt']) for (const t of [0, 3e6]) { const L = options(BODY[id], t), N = L.find(o => o.k === 'now'), C = L.find(o => o.k === 'cheap'), F = L.find(o => o.k === 'fast'); assert.ok(C, id); assert.ok(C.dv > 300 && C.dv < 6000, `${id} ${C.dv}`); assert.ok(C.t0 > t && C.t1 > C.t0); if (N) assert.ok(C.dv + C.cap < (N.dv + N.cap) * 1.08); if (F) assert.ok(F.t1 < C.t1); } assert.equal(options(BODY.near, 0).length, 0); assert.equal(topOf(BODY.veil).id, topOf(BODY.rime).id);
});
import * as N from '../src/sim/nation.ts'; import { newWorld } from '../src/sim/world.ts'; import { YEAR } from '../src/sim/career.ts';
test('各國：里程碑變成一艘真的船，同一筆只登記一次', () => {
  const w = newWorld(); const f = N.deed(w, { n: 'iron', m: 'station', t: 5e6 })!; assert.ok(f && f.kind === 'station' && f.state === 'here'); assert.equal(N.deed(w, { n: 'iron', m: 'station', t: 6e6 }), null); assert.equal(N.deed(w, { n: 'iron', m: 'space', t: 6e6 }), null);
  for (const [n, m] of [['sand', 'sat'], ['north', 'crewOrbit'], ['north', 'nearBy'], ['iron', 'nearLand'], ['sand', 'nearWalk'], ['iron', 'dock'], ['north', 'rust'], ['sand', 'rustLand'], ['iron', 'mist'], ['north', 'ring']]) assert.ok(N.deed(w, { n, m, t: 7e6 }));
  for (const f of w.far) { const v = N.place(w, f, 8e6); assert.equal(N.natOf(v), f.nation); assert.equal(N.farId(v), f.id); assert.equal(v.body.id, f.body); if (f.kind === 'lander') { assert.equal(v.phase, 'landed'); v.advance(1); assert.equal(v.phase, 'landed', f.name); } else { assert.ok(v.orbit.e < .1, f.name); assert.ok(v.orbit.pe - v.body.radius > (v.body.atm?.top ?? 0), f.name); assert.ok(v.drift(86400), f.name); } const u = new Vessel(v.design); u.restore(v.snap()); assert.equal(N.farId(u), f.id); }
});
test('各國：每月往來會蓋站、補衛星，補給船靠站停在旁邊', () => {
  const w = newWorld(); N.deed(w, { n: 'iron', m: 'station', t: 0 }); N.deed(w, { n: 'sand', m: 'sat', t: 0 }); N.deed(w, { n: 'north', m: 'crewOrbit', t: 0 }); const said: string[] = []; for (let m = 1; m <= 36; m++) N.traffic(w, m, m * YEAR / 12, (n, x) => said.push(n + x));
  assert.equal(w.far.find(f => f.kind === 'station')!.part, 4); assert.equal(w.far.filter(f => f.nation === 'sand' && f.state !== 'gone').length, 4); assert.ok(w.far.some(f => f.kind === 'ship' && f.state === 'gone')); assert.ok(said.length > 10); assert.ok(w.far.length < 40);
  const c: N.Far = { id: 'i99', nation: 'iron', name: '試', kind: 'cargo', body: 'home', t0: 0, t1: 1, state: 'here', crew: [], ok: false, met: 0 }, st = w.far.find(f => f.kind === 'station')!; const d = N.place(w, c, 9e6).r.distanceTo(N.place(w, st, 9e6).r); assert.ok(d > 60 && d < 2000, `${d}`);
  assert.equal(N.offer(w, 'iron', 9e6), null); N.tie(w, 'iron', 1e6, '通話'); assert.ok(N.offer(w, 'iron', 9e6)); w.ties.iron.deal.push('share'); assert.ok(N.shared(w, 'iron')); assert.equal(N.offer(w, 'iron', 9e6), null); assert.ok(N.mail(w, 'a', 'x', 0, 't', 'x')); assert.ok(!N.mail(w, 'a', 'x', 0, 't', 'x'));
});
import { FACS, grant, type Hist } from '../src/sim/facility.ts'; import { AFTER, CHAPS, chapter, type Ctx } from '../src/sim/chapter.ts';
test('家鄉：新生涯什麼都還沒蓋，舊檔照做到的補，效果真的有', async () => {
  const h: Hist = { mine: {}, launches: 0, rec: 0, depot: 0, back: 0, samples: 0, techs: 1, flights: 0, rescues: 0, lost: 0, best: {} }; assert.deepEqual(grant(h), []); const late = { ...h, mine: { sat: 1, crewOrbit: 2, nearWalk: 3 }, rec: 2, samples: 3, techs: 30 }; assert.equal(grant(late).length, FACS.length);
  const w = newWorld(); assert.ok(!w.old); const { built: _b, ...old } = w; void _b; const { loadWorld } = await import('../src/sim/world.ts'); assert.ok(loadWorld(old).old); assert.ok(!loadWorld(JSON.parse(JSON.stringify(w))).old);
  const { Career } = await import('../src/sim/career.ts'), c = new (Career as unknown as new () => { perk: Record<string, number>; prep(d: unknown): number; income(): number })(), d = SAMPLES.find(d => d.name === '遠方一號')!, a = c.prep(d), i = c.income(); c.perk = { hall: 1, museum: 1 }; assert.ok(c.prep(d) < a); assert.equal(c.income(), i + 12);
});
test('章節：照順序往前，也能跳過；提早做到的自動算', () => {
  const c: Ctx = { mine: {}, best: {}, tech: new Set(['start']), samples: 0, rec: 0, towers: 0, allTowers: 6, bases: 0, runs: 0, rescues: 0, ties: 0, far: 0, end: false, oldHome: false, oldSat: false, shift: false, joint: false, light: false, readT: 0, jobs: {}, lit: [], lands: [] };
  assert.equal(chapter(c, {})!.i, 0); assert.equal(chapter(c, { c1: 1 })!.i, 1); c.mine = { high: 1, sat: 1, nearLand: 1, lamp: 1 }; assert.equal(chapter(c, {})!.ch.id, 'c5'); c.bases = 1; c.mine.rustLand = 1; assert.equal(chapter(c, {})!.ch.id, 'c8'); c.end = true; assert.equal(chapter(c, {}), null); assert.equal(CHAPS.length, 8); assert.equal(AFTER.length, 3); for (const q of [...CHAPS.flatMap(h => [h.main, ...h.alt]), ...AFTER.flatMap(a => a.aims)]) if (q.design) assert.ok([...SAMPLES, ...STARTER].some(d => d.name === q.design), q.design);
});
test('存檔名稱能安全當成檔名', async () => { const { clean, EXT } = await import('../src/ui/store.ts'); assert.equal(EXT, '.farlight'); assert.equal(clean('  登月/前:夜  '), '登月 前 夜'); assert.equal(clean('...'), ''); assert.equal(clean('CON'), '存檔 CON'); assert.equal(clean('遠方有光-生涯存檔'), '遠方有光-生涯存檔 2'); assert.equal([...clean('光'.repeat(90))].length, 40); assert.equal(clean('../../x'), 'x'); });

test('托臂塔接住沒有腳架的第一節，沒蓋塔就不接', async () => {
  const { sendDeck, goBack } = await import('../src/sim/guide.ts'), { arms } = await import('../src/sim/terrain.ts'), d = find1('歸巢');
  arms.on = false; assert.equal(new Vessel(d).boosterG, -1); arms.on = true; assert.ok(new Vessel(find1('歸途')).boosterG > 0);
  for (const dt of [.05, .02]) { const s = new Vessel(d); let t = 0; while (!s.forks.length && t < 200) { autopilot(s, advise(s), .05); s.advance(.05); t += .05; } const v = s.forks[0]; assert.equal(sendDeck(v), 'home'); let u = 0; while (v.phase === 'fly' && u < 700) { autopilot(v, goBack(v), dt); v.advance(dt); u += dt; } assert.equal(v.phase, 'landed'); assert.ok(v.feats.has('caught') && v.radar() > 10); for (let k = 0; k < 100; k++) v.advance(.05); assert.ok(v.phase === 'landed' && v.radar() > 10); }
});
test('同型號大量採購有折扣，倉庫的火箭能取名字', async () => {
  const { costOf } = await import('../src/sim/career.ts'), { match } = await import('../src/sim/depot.ts'), c = new Career(), d = find1('歸途'); c.funds = 1e5; for (const i of layout(d.root!).insts) if (!c.has(i.def)) for (const t of TECHS) c.tech.add(t.id); const one = costOf(d); assert.equal(c.lotCost(d, 1), one); assert.ok(c.lotCost(d, 5) < one * 5 * .85 && c.lotCost(d, 10) / 10 < c.lotCost(d, 5) / 5);
  assert.equal(c.buy(new Vessel(d), 5), ''); assert.equal(c.depot.length, 5); assert.equal(c.funds, 1e5 - c.lotCost(d, 5)); const u = c.depot[0], f0 = c.funds, id = u.id; assert.ok(c.bill(d) < one * .1); assert.ok(c.name(id, ' <晨歌> ')); assert.equal(u.name, '晨歌');
  assert.notEqual(match(d, c.depot)[0].id, id); assert.equal(match({ ...d, name: '晨歌' }, c.depot)[0].id, id);
  c.depot = [u]; c.pay(d); assert.equal(c.depot.length, 0); assert.ok(c.funds < f0); const v = new Vessel(d); v.phase = 'landed'; assert.equal(c.stock(v, '歸途')!.name, '晨歌'); assert.ok(c.sell(c.depot[0].id) < one * .5); assert.notEqual(c.buy(new Vessel(d), 41), '');
  const n = c.depot.length; c.funds = 1; assert.match(c.buy(new Vessel(d), 2), /經費/); assert.equal(c.depot.length, n);
});
test('飛行中的任務清單知道這艘船缺什麼', async () => {
  const { lacks, RISE, JOB: J } = await import('../src/sim/career.ts'); const s = new Vessel(SAMPLES.find(d => d.name === '遠方一號')!);
  assert.equal(lacks('b-fire', s), ''); assert.equal(lacks('b-back', s), ''); assert.equal(lacks('a-diet', s), '氣球'); assert.equal(lacks('c-plane', s), '飛機'); assert.equal(lacks('three', s), ''); for (const k of Object.keys(RISE)) assert.ok(J[k], k);
});
test('夜鶯被下面的助推器堵住會說原因，放了分離環就能點火', async () => {
  const { make, clogs, unclog } = await import('../src/sim/design.ts'); const d = make('夜鶯號', ['chute'], [['probe'], 'tank2', 'night', 'srbM'] as never); assert.equal(clogs(d)[0].e.def.id, 'night');
  const a = new Vessel(d); a.next(); for (const k of a.solid.keys()) a.solid.set(k, 0); assert.equal(a.dud?.why, 'block');
  assert.equal(unclog(d), 1); assert.equal(clogs(d).length, 0); const b = new Vessel(d); b.next(); for (const k of b.solid.keys()) b.solid.set(k, 0); b.next(); assert.ok(b.maxThrust() > 0, '點著了'); assert.equal(b.dud, null);
  for (const q of [...SAMPLES, ...STARTER]) assert.equal(clogs(q).length, 0, q.name);
});
test('代飛可以選繞多高，做完再決定回不回家', async () => {
  const { order } = await import('../tools/orders.ts'); let r = order('遠方一號', 'orbit', 'home', .08, false, 50_000, 0, { h: 300_000 }); assert.ok(Math.abs(r.s.orbit.pe - 9e5) < 8000 && Math.abs(r.s.orbit.ap - 9e5) < 8000, r.why);
  r = order('遠方一號', 'round', 'home', .08, false, 50_000, 0, { h: 300_000 }); assert.ok(r.s.maxAlt > 290_000 && r.s.body.home && r.s.phase !== 'dead' && r.s.phase !== 'fly', r.why);
});
test('代飛：可回收的船選了留下就不會自己飛走', async () => { const { order } = await import('../tools/orders.ts'), r = order('近月・登陸車', 'rover', 'near', .08, false, 50_000, 0, { ret: false }); assert.match(r.why, /完成/); assert.equal(r.s.body.id, 'near'); assert.equal(r.s.phase, 'landed'); });
test('生涯代飛只開放親手做到過的事，舊存檔照里程碑補回', async () => {
  const { Career } = await import('../src/sim/career.ts'), { order } = await import('../tools/orders.ts'), c = new Career(), N = { k: 'orbit', b: 'near' } as const; assert.ok(c.may({ k: 'orbit', b: 'home' }));
  const s = order('望月', 'orbit', 'near', .08).s, f = { s, ended: false, sats: 0, deployed: 0 } as never; c.watch(f, 0); assert.equal(c.may(N), ''); assert.ok(c.may({ ...N, ret: true })); assert.ok(c.may({ k: 'land', b: 'near' })); assert.ok(c.may({ k: 'orbit', b: 'rust' }));
  assert.equal(Career.load(c.save()).may(N), ''); const o = JSON.parse(new Career().save()); delete o.runs; o.mine = { sat: 1, nearLand: 2 }; const d = Career.load(JSON.stringify(o)); assert.equal(d.may({ k: 'orbit', b: 'home' }), ''); assert.equal(d.may({ k: 'land', b: 'near' }), ''); assert.ok(d.may({ k: 'round', b: 'near' }));
});
test('回到舊船再回收，不會和別次發射的同一節搞混', async () => {
  const { Career } = await import('../src/sim/career.ts'), c = new Career(), mk = (n: string) => { const v = new Vessel(SAMPLES.find(d => d.name === '遠方一號')!); v.phase = 'landed'; if (n) v.feats.add('lau:' + n); return v; };
  c.launches = 5; const a = c.stock(mk('5'), '甲')!, b = c.stock(mk('3'), '乙')!; assert.ok(a && b && a !== b); assert.equal(c.stock(mk('3'), '乙'), b); assert.equal(c.stock(mk(''), '甲'), a);
});

test('載具廠：分類、裝上火箭、放出來還是原來的名字', async () => {
  const { homeOf, payload, podName, cargo, PODS } = await import('../src/sim/shop.ts'), { STARTER, make, clone, flight, layout, tidy } = await import('../src/sim/design.ts'), { DEMO } = await import('../src/sim/demo.ts');
  for (const d of [...STARTER, ...SAMPLES]) { const k = DEMO[d.name].kind; assert.equal(homeOf(d), k === '飛機' ? 'air' : k === '探測車與小飛行器' ? 'shop' : 'rocket', d.name); }
  for (const p of PODS) assert.equal(homeOf(p), 'shop', p.name);
  const base = () => make('試驗車', [], ['core', 'tank4', 'night', 'dec', 'tankA', 'tankL', 'atlas']);
  for (const p of [...PODS, ...SAMPLES.filter(d => homeOf(d) === 'shop')]) for (const side of [false, true]) {
    const d = base(), r = payload(d, p, side); assert.ok(typeof r !== 'string', `${p.name} ${r}`); if (typeof r === 'string') continue; if (side) d.root!.kids.find(k => k.at === 'bottom')!.kids.push(r.node); else d.root!.kids.push(r.node); d.auto = true; tidy(d);
    assert.deepEqual(cargo(d), [p.name]); const n = layout(p.root).insts.length + 1; assert.equal(layout(d.root).insts.length, layout(base().root).insts.length + n, `${p.name} 零件都在`);
    const v = new Vessel(flight(clone(d))); assert.equal(podName(v), ''); v.phase = 'fly'; v.r.setLength(HOME.radius + 200_000); const names: string[] = []; for (let i = 0; i < 9; i++) { v.next(); for (const f of v.forks.splice(0)) names.push(podName(f)); if (podName(v)) names.push(podName(v)); } assert.ok(names.includes(p.name), `${p.name} ${side ? '側面' : '頂端'} 放得出來：${names}`);
  }
  const e = make('空', [], ['core']); e.root = null; const q = payload(e, PODS[3], false); assert.ok(typeof q !== 'string' && q.whole);
  assert.equal(typeof payload(base(), PODS[0], false, () => false), 'string', '沒學會分離環');
});
test('買下的飛機歸機庫，火箭歸發射台', async () => {
  const { Career } = await import('../src/sim/career.ts'), { homeOf } = await import('../src/sim/shop.ts'), c = new Career(); c.funds = 9e5; const { TECHS } = await import('../src/sim/career.ts'); for (const t of TECHS) c.tech.add(t.id);
  for (const d of SAMPLES) if (homeOf(d) !== 'shop' && c.depot.length < 38 && !c.locked(d).length) { assert.equal(c.buy(new Vessel(d), 1), '', d.name); assert.equal(!!c.depot.at(-1)!.plane, homeOf(d) === 'air', d.name); }
});
test('存檔空間滿了：舊備份不會消失，最新進度還下載得到', async () => {
  const g = globalThis as unknown as Record<string, unknown>; let room = 1e9; class Storage { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { let n = v.length; for (const [q, x] of this.m) if (q !== k) n += x.length; if (n > room) throw new Error('quota'); this.m.set(k, v); } }
  const L = new Storage(); g.Storage = Storage; g.localStorage = L; g.sessionStorage = new Storage(); g.window = g; const st = await import('../src/ui/store.ts'), { Knowledge } = await import('../src/sim/knowledge.ts'), K = st.KEYS.free, know = new Knowledge(), main = (n: number) => JSON.stringify({ know: know.save(), n, pad: 'x'.repeat(5000) }), used = () => [...L.m.values()].reduce((a, x) => a + x.length, 0), snapsNow = () => [0, 1, 2].map(i => L.getItem(`far-light-1-snap-free-${i}`));
  for (const n of [1, 2, 3]) { assert.ok(st.commit({ [K[0]]: main(n) })); assert.ok(st.snapshot('free')); } st.commit({ [K[0]]: main(4) }); const old = snapsNow(); assert.ok(old.every(Boolean));
  room = used() - 1; assert.equal(st.snapshot('free'), true, '換掉最舊的還放得下'); const now = snapsNow(); assert.equal(now[1], old[0]);
  st.commit({ [K[0]]: main(5) }); for (const i of [1, 2]) L.removeItem(`far-light-1-snap-free-${i}`); const last = snapsNow()[0]; room = used() + 50; assert.equal(st.snapshot('free'), false); assert.equal(snapsNow()[0], last, '最後一份備份原封不動');
  room = used(); assert.equal(st.commit({ [K[0]]: main(6) + ' '.repeat(900), [K[1]]: '[]' }), false); assert.ok(L.getItem(K[0])!.includes('"n":5'), '瀏覽器裡維持上一份'); let out = ''; const U = URL as unknown as Record<string, unknown>, c0 = U.createObjectURL, B = g.Blob; g.Blob = class { constructor(x: string[]) { out = x[0]; } }; U.createObjectURL = () => 'x'; g.document = { createElement: () => ({ click() {} }) }; st.download('free'); g.Blob = B; U.createObjectURL = c0; assert.ok(st.parse(out)!.data[K[0]].includes('"n":6'), '下載的是最新進度');
  delete g.document; delete g.window; delete g.localStorage;
});
test('對接與分離：實驗資料、客人、備件一份都不多不少', async () => {
  const { join, pair } = await import('../src/sim/dock.ts'), a = new Vessel(make('甲', ['dock'], ['core', 'store'])), b = new Vessel(make('乙', ['dock'], ['crew', 'core', 'store'])); orb(a, 110_000, 0); orb(b, 110_000, .0001); const D = (key: string) => ({ key, name: key, text: '' }); a.data = [D('x'), D('y')]; b.data = [D('y'), D('z')]; a.guests = 1; b.guests = 2; a.spare = 1; b.spare = 1;
  const J = join(a, b, pair(a, b)!); assert.deepEqual(J.data.map(x => x.key).sort(), ['x', 'y', 'z']); assert.equal(J.guests, 3); assert.equal(J.spare, 2); J.undock(); const F = J.forks[0]; assert.equal(J.guests + F.guests, 3); assert.equal(J.spare + F.spare, 2);
});
test('自動補給：倉庫滿了不派船，同一架庫存只抵一次', () => {
  const d = find1('遠方一號'), mk = (food: number, fuel: number) => { const R: Route[] = [], U: Run[] = []; for (let i = 0; i < 2; i++) prove(R, 'b1', d, food, fuel, 5, null); R[0].body = 'near'; return { R, U }; }, st = { body: 'near', food: 99, foodCap: 99, fuel: 1000, fuelCap: 1000 }; let paid = 0; const w = { stock: () => st, bill: () => 100, funds: () => 5000, pay: () => (paid++, true), put: () => ({ food: 0, fuel: 0 }), say: () => {} };
  for (const [f, o] of [[10, 0], [0, 800], [10, 800]]) for (const mode of ['every', 'below'] as const) for (const min of [0, 1]) { const { R, U } = mk(f, o); Object.assign(R[0].plan, { ...newPlan(), on: true, mode, min, target: 999 }); haul(R, U, 0, w); assert.equal(U.length, 0, `${f}/${o} ${mode}`); } assert.equal(paid, 0);
  st.fuel = 0; const { R, U } = mk(0, 800); Object.assign(R[0].plan, { ...newPlan(), on: true, mode: 'every' }); haul(R, U, 0, w); assert.equal(U.length, 1, '只送油的航線有空位就出發'); const twin = { ...clone(R[0]), id: 'v9' }; twin.plan.on = true; twin.plan.next = 0; R.push(twin); st.fuelCap = 800; haul(R, U, DAY, w); assert.equal(U.length, 1, '路上那班已經會裝滿');
  const c = new Career(); c.funds = 9e6; for (const t of TECHS) c.tech.add(t.id); assert.equal(c.buy(new Vessel(d), 1), ''); const cheap = c.freight(d).cost, f0 = c.funds; assert.equal(c.ship(d)!.length, 1); assert.equal(f0 - c.funds, cheap); assert.equal(c.depot.length, 0); const full = c.freight(d).cost; assert.ok(full > cheap); assert.equal(c.ship(d)!.length, 0); assert.equal(f0 - c.funds, cheap + full); c.buy(new Vessel(d), 1); c.name(c.depot[0].id, '老朋友'); c.ship(d); assert.equal(c.depot.length, 1, '取過名字的不拿去送貨');
});

test('修正：很扁的軌道推進不會發散', () => {
  const mu = HOME.mu; for (const e of [.9, .99, .999, .9999, .99999]) for (const f of [0, 2.2, 3, -1, -3]) for (const dt of [3600, 86400, 5e6, 3e8, -5e6]) {
    const p = 700e3 * (1 + e), k = Math.sqrt(mu / p), L = p / (1 + e * Math.cos(f)), r = new Vector3(L * Math.cos(f), 0, L * Math.sin(f)), v = new Vector3(-k * Math.sin(f), 0, k * (e + Math.cos(f))), r0 = r.clone(), h = r.clone().cross(v).length();
    propagate(r, v, mu, dt); const o = elements(r, v, mu); assert.ok(Math.abs(o.pe - 700e3) < 50 && Math.abs(r.clone().cross(v).length() / h - 1) < 1e-5 && r.length() < 700e3 * 2.01 / (1 - e), `e ${e} ν ${f} dt ${dt} r ${r.length()}`); propagate(r, v, mu, -dt); assert.ok(r.distanceTo(r0) < 1e-4 * Math.max(L, 1e8), `來回 ${r.distanceTo(r0)}`); }
});
test('修正：撤掉的據點編號不重用，舊航線不會送到別的星球', async () => {
  const { nextId } = await import('../src/sim/outpost.ts'), { heal, orphan } = await import('../src/sim/route.ts'); const d = find1('遠方一號'), R: Route[] = [], U: Run[] = []; for (let i = 0; i < 2; i++) prove(R, 'b1', d, 10, 0, 5, null); R[0].body = 'home'; R[0].air = true; Object.assign(R[0].plan, { ...newPlan(), on: true, mode: 'every' });
  assert.equal(nextId([], ['b1']), 2); assert.equal(nextId([], [], 4), 5); assert.equal(nextId([{ id: 'b3' }]), 4);
  let paid = 0, put = 0; const w = { stock: () => ({ body: 'near', food: 0, foodCap: 99, fuel: 0, fuelCap: 0 }), bill: () => 10, funds: () => 9e5, pay: () => { paid++; return true; }, put: () => { put++; return { food: 10, fuel: 0 }; }, say: () => {} };
  haul(R, U, 0, w); assert.equal(paid, 0); assert.equal(R[0].plan.on, false); U.push({ id: 'u1', route: 'v1', to: 'b1', body: 'home', name: '一', t0: 0, t1: 1, food: 10, fuel: 0, cost: 1, state: 'way', hand: false, gotFood: 0, gotFuel: 0 }); haul(R, U, DAY, w); assert.equal(put, 0); assert.equal(U[0].state, 'wait');
  R[0].plan.on = true; orphan(R, U, { id: 'b1', body: 'home', air: true }); assert.equal(R[0].plan.on, false);
  const old = clone(R[0]); delete old.body; delete old.air; old.snap = { o: { body: { $b: 'home' } } }; heal([old], [], [{ id: 'b1', body: 'near', air: true }]); assert.equal(old.body, 'home', '舊存檔照親手送到的地方認');
  const x = loadWorld({ routes: [old], runs: [], bases: [] }); assert.equal(x.baseNo, 1);
});
test('修正：據點接入再拆除，電量總和不變', () => {
  const mk = (q: number) => { const v = onMoon(make('電', [], ['core', 'batL'])); v.charge = v.capE * q; return v; }, a = mk(.2), c = mk(.9), z = mk(.5), b = found([], a, a.t); b.e = .77; const all = () => a.charge + c.charge + z.charge, e = all();
  link(b, [a], c); assert.ok(Math.abs(all() - e) < 1e-6); link(b, [a, c], z); assert.ok(Math.abs(all() - e) < 1e-6 && Math.abs(a.charge - z.charge) < 1e-6); b.e = 0; unlink(b, c); unlink(b, z); assert.ok(Math.abs(all() - e) < 1e-6); link(b, [a], c); assert.ok(Math.abs(all() - e) < 1e-6);
});
test('修正：研究收入不看快轉方式，採冰機沒開就不算採礦', async () => {
  const { settle } = await import('../src/sim/station.ts'); const go = (step: number) => { const v = new Vessel(make('站', ['dock'], ['crew', 'core', 'labM', 'store', 'dock'])); orb(v, 110_000, 0); settle(v, 0); let rp = 0, fund = 0; for (let t = step; t <= 90 + 1e-9; t += step) { const m = settle(v, t * DAY); rp += m?.rp ?? 0; fund += m?.fund ?? 0; } return `${rp} ${fund}`; };
  for (const x of [.25, 1, 7.5, 45, 90]) assert.equal(go(x), go(30), `每 ${x} 天結算一次`);
  const h = onMoon(make('艙', [], ['pod3', 'store', 'batL', 'tank4', ['core', { p: 'panelX', y: 0, a: 0, n: 2 }, { p: 'mineS', y: 0, a: 1.6, n: 2 }]] as never)); h.board(['p0']); assert.ok(fuelIn(h) > 100); const b = found([], h, h.t); b.off = ['mine']; runBase(b, [h], h.t + 5 * DAY); assert.ok(!('mine' in b.done)); pour(h, -500); b.off = []; runBase(b, [h], b.t + 5 * DAY); assert.ok('mine' in b.done);
});
test('修正：對稱掛的載具每一台都算', async () => {
  const { payload, cargo, cargoText, PODS } = await import('../src/sim/shop.ts'), { kids } = await import('../src/sim/pack.ts'); const d = make('母船', [], ['core', 'tank4']), r = payload(d, PODS[0], true); assert.ok(typeof r !== 'string'); if (typeof r === 'string') return;
  r.node.n = 4; d.root!.kids[0].kids.push(r.node); d.auto = true; tidy(d); assert.equal(cargo(d).length, 4); assert.equal(cargoText(d), `${PODS[0].name} × 4`); const L = layout(d.root); assert.equal(kids({ insts: L.insts, mass: 1 }), 4);
});

const twoShips = (A: string[], B: string[], p = 'pod3') => { const mk = (ids: string[]) => { const v = new Vessel(make('船', [], [p])); putOrbit(v, NEAR, 40_000, 40_000, 0); v.board(ids); return v; }; return [mk(A), mk(B)]; };
const crises = (n: number, x: (c: Case, P: ReturnType<typeof START>, L: Case[]) => void) => { const P = START(), L: Case[] = []; for (let m = 1; m < 900 && L.length < n; m++) { const c = crisis(L, P, m, m * 382 / 12 * DAY, 777, true); if (c && L.length < n) { x(c, P, L); assert.ok(!['found', 'help', 'part', 'aboard'].includes(c.state)); } } return { c: L[n - 1], P, L }; };
const decline = (c: Case, P: ReturnType<typeof START>) => { c.state = 'other'; for (const p of P) if (c.who.includes(p.id)) p.retired = true; };
test('救修：停電的站把人接回家也能結案，之後還有新的求援', () => {
  const { c, P, L } = crises(2, decline); assert.equal(c.kind, 'power'); c.state = 'help'; const a = wreckOf(c, c.t), b = new Vessel(make('乙', [], ['pod3'])); assert.equal(a.crew, 2); b.phase = 'fly'; b.body = a.body; b.r.copy(a.r); b.v.copy(a.v); b.board([]);
  assert.equal(review(L, P, [a], null, '', c.t).length, 0); assert.deepEqual(moveCrew(L, P, a, b, c.who, '乙', c.t + 1), c.who); assert.equal(c.state, 'aboard'); assert.equal(review(L, P, [a, b], null, '', c.t + 2).length, 0); b.phase = 'landed'; assert.equal(review(L, P, [a], b, '乙', c.t + 5000).length, 1); assert.equal(c.state, 'safe');
  const m0 = Math.floor(c.t / (382 / 12 * DAY)); let next: Case | null = null; for (let m = m0 + 1; m < m0 + 200 && !next; m++) next = crisis(L, P, m, m * 382 / 12 * DAY, 777, true); assert.ok(next);
});
test('救修：舊存檔裡人已經回家、案子卡住的，會自己結案', () => {
  const { c, P, L } = crises(2, decline); c.state = 'aboard'; c.by = '乙'; assert.equal(review(L, P, [], null, '', c.t + 9).length, 0); for (const p of P) if (c.who.includes(p.id)) p.trips.push({ t: c.t + 5, ship: '乙', far: '', days: 0, what: [], end: 'home' }); assert.equal(review(L, P, [], null, '', c.t + 9).length, 1); assert.equal(c.state, 'safe'); assert.match(c.log[c.log.length - 1][1], /乙/);
});
test('救修：求援再多次都有人可救，名字和編號不重複', () => {
  const { P, L } = crises(30, decline); assert.equal(L.length, 30); for (const c of L) assert.equal(c.who.length, 2); assert.equal(new Set(P.map(p => p.name)).size, P.length); assert.equal(new Set(P.map(p => p.id)).size, P.length);
  const K: Case[] = [{ ...L[0], id: 'r1', who: [], state: 'help' }]; crisis(K, START(), 500, 500 * 382 / 12 * DAY, 777, true); assert.equal(K[0].state, 'other', '舊存檔的空案會關掉');
});
test('救修：只救回一部分人，不會說成全員平安', async () => {
  const { share } = await import('../src/sim/rescue.ts'); const P = START(), L: Case[] = [], [a, b] = twoShips(['p0', 'p1'], []); const c = callHelp(L, a, '甲', 1); assert.deepEqual(moveCrew(L, P, a, b, ['p0'], '乙', 2), ['p0']); assert.equal(c.state, 'part'); b.phase = 'landed'; assert.equal(review(L, P, [a], b, '乙', 3).length, 0); P[1].gone = { t: 4, ship: '甲', why: '' };
  assert.equal(review(L, P, [], null, '', 5).length, 1); assert.equal(c.state, 'half'); assert.equal(share(c, P), .5); assert.match(c.log[c.log.length - 1][1], /沒有回來/); assert.doesNotMatch(c.log[c.log.length - 1][1], /全部/);
});
test('救修：同一艘船再次求救找得到新案，船名像編號也不會認錯', () => {
  const L: Case[] = [], P = START(), [a] = twoShips(['p0'], []); const c1 = callHelp(L, a, 'p0', 1); review(L, P, [], a, 'p0', 2); assert.equal(c1.state, 'self'); const c2 = callHelp(L, a, 'p0', 3); assert.notEqual(c2, c1); assert.equal(callHelp(L, a, 'p0', 4), c2); assert.equal(L.length, 2); assert.equal([...a.feats].filter(f => f.startsWith('case:')).length, 1);
});
test('救修：兩邊滿座也能對換，地面兩邊都要停穩', async () => {
  const { swap } = await import('../src/sim/rescue.ts'); const [a, b] = twoShips(['p0'], ['p1'], 'pod'); assert.equal(room(a), 0); assert.deepEqual(swap([], START(), a, b, ['p0'], ['p1'], '甲', '乙', 1), [['p0'], ['p1']]); assert.deepEqual([a.aboard, b.aboard], [['p1'], ['p0']]);
  assert.deepEqual(swap([], START(), a, b, ['p1'], [], '甲', '乙', 1), [[], []]); assert.deepEqual([a.aboard, b.aboard], [['p1'], ['p0']]);
  for (const v of [a, b]) { v.phase = 'landed'; v.r.set(NEAR.radius, 0, 0); v.v.set(0, 0, -NEAR.spin * NEAR.radius); } assert.ok(bridge(a, b)?.ok); b.v.y = 9; assert.ok(!bridge(a, b)?.ok); assert.ok(!bridge(b, a)?.ok);
});
test('場修：第二次點火、助推器用油、旋翼真空推力都和飛行一致', async () => {
  const { burn, burns } = await import('../src/sim/lab.ts'), val = (r: ReturnType<typeof burn>, k: string) => parseFloat(r.rows.find(x => x[0] === k)![1]);
  for (const d of SAMPLES) { const v = new Vessel(d), S = burns(v); S.forEach((k, i) => { const r = burn(d, { ...SETUP, stage: i }), w = new Vessel(clone(d)); for (let j = 0; j <= k; j++) for (const u of w.stages[j]) { const q = w.L.insts.find(x => x.u === u)!; if (q.def.dec) for (const g of w.under(q.group)) w.attached[g] = false; } w.rebuild(); const shut = w.aero.engines.filter(e => w.stages[k].includes(e.u) && e.blocked).length; assert.equal(r.head === '有引擎沒有出力' && /擋住/.test(r.say), shut > 0, d.name + i); }); }
  const f = SAMPLES.find(d => d.name === '遠方一號')!; assert.equal(burns(new Vessel(f)).length, 2); assert.ok(val(burn(f, { ...SETUP, stage: 1 }), '真空推力') > 0);
  const t = burn(make('四', [], ['probe', ['tank1', { p: 'srbS', n: 4, y: 0, a: 0 }]] as never), SETUP); assert.equal(val(t, '這次用掉'), 4 * PART.srbS.fuel! / 1000); assert.equal(val(burn(make('旋', [], ['core', 'rotor']), SETUP), '真空推力'), 0);
});
test('職修：醫官讓最後十天多撐兩成，分幾次算都一樣', async () => {
  const { settle, daysLeft, lasts } = await import('../src/sim/station.ts'); assert.equal(lasts(5, 1, true), 6); assert.equal(lasts(30, 1, true), 32); assert.equal(lasts(30, 1, false), 30);
  const go = (id: string, food: number, days: number, step: number) => { const v = new Vessel(make('站', [], ['crew', 'store'])); v.board([id]); v.phase = 'fly'; v.r.set(710_000, 0, 0); v.v.set(0, 0, -2230); v.foodT = 0; v.food = food; for (let t = step; t <= days + 1e-9; t += step) settle(v, t * DAY); return v; };
  assert.ok(Math.abs(go('p3', 5, 5, 5).food - (5 - 5 / 1.2)) < 1e-9); assert.equal(go('p1', 5, 5, 5).food, 0); for (const st of [.5, 1, 7]) assert.ok(Math.abs(go('p3', 20, 14, st).food - go('p3', 20, 14, 14).food) < 1e-9); assert.ok(Math.abs(daysLeft(go('p3', 20, 14, 7)) - 8) < 1e-9);
  const base = (id: string, step: number) => { const v = onMoon(make('艙', [], ['pod3', 'store', 'batL'])); v.board([id]); v.food = 15; const b = found([], v, v.t), t0 = v.t; for (let d = step; d <= 12; d += step) runBase(b, [v], t0 + d * DAY); return v.food; }; assert.ok(Math.abs(base('p1', 12) - 3) < .02); assert.ok(Math.abs(base('p3', 12) - (15 - 5 - 7 / 1.2)) < .02); assert.ok(Math.abs(base('p3', 3) - base('p3', 12)) < .02);
});
test('職修：機長報出往哪裡偏，也幫忙穩住船身', async () => {
  const { drift } = await import('../src/sim/drift.ts'); const go = (id: string) => { const v = new Vessel(make('船', [], ['pod3', 'tank2'])); v.board([id]); v.body = NEAR; v.phase = 'fly'; v.r.set(NEAR.radius + NEAR.height(new Vector3(1, 0, 0)) + 500, 0, 0); v.r.x += 500 - v.radar(); v.v.set(-10, 0, -NEAR.spin * v.r.x - 5); return v; };
  assert.match(drift(go('p0')), /往東偏 5\.0 m\/s/); assert.equal(drift(go('p1')), ''); const T = (id: string) => { const v = go(id); v.advance(.02); return (v as unknown as { maxPitch: number }).maxPitch; }; assert.ok(Math.abs(T('p0') / T('p1') - 1.3) < .01);
});
test('代飛修：引擎開著時接手，先關引擎再換高度，不會跑回家', async () => {
  const { setOrder } = await import('../src/sim/order.ts'); const { HOMEB } = await import('../src/sim/bodies.ts'); const s = new Vessel(make('船', ['chute'], ['pod', 'shield', 'dec', 'wheel', 'tank4', 'night'])); for (let i = 0; i < 4 && s.maxThrust() <= 0; i++) s.next();
  const p = HOMEB.radius + 9e4, q = HOMEB.radius + 2.5e6; s.phase = 'fly'; s.r.set(p, 0, 0); s.v.set(0, 0, -Math.sqrt(HOMEB.mu * (2 / p - 2 / (p + q)))); s.throttle = 1; s.sas = 'prograde'; s.advance(.02); assert.ok(s.inOrbit); setOrder(s, { k: 'orbit', b: 'home', h: 6e5, ret: false });
  const a = advise(s); assert.equal(a.throttle, 0); assert.match(a.text, /先關引擎/); s.throttle = 0; advise(s); assert.ok(s.node);
});
test('修正：存回舊的設計副本不會搶回用途；筆直上升的船有最高點', async () => {
  const { assign, stamp } = await import('../src/sim/series.ts'); const { elements, propagate } = await import('../src/sim/orbit.ts'); const { HOMEB } = await import('../src/sim/bodies.ts');
  const D = () => make('甲', [], ['pod', 'tank2']), a: Record<string, ReturnType<typeof D>> = { x: stamp(D()), y: stamp(D()) }; assign(a, 'x', 'sat'); const copy = clone(a.x); assign(a, 'y', 'sat'); a.x = stamp(copy, a.x); assert.deepEqual(Object.keys(a).filter(k => a[k].role === 'sat'), ['y']); a.y = stamp(D(), a.y); assert.equal(a.y.role, 'sat');
  const r = new Vector3(7e5, 0, 0), v = new Vector3(900, 0, 0), o = elements(r, v, HOMEB.mu); assert.ok(Math.abs(o.ap - 2 * o.a) < 1); propagate(r, v, HOMEB.mu, o.tAp); assert.ok(Math.abs(r.length() - o.ap) < 1); assert.ok(Math.abs(v.length()) < .01);
});
test('四輪：章節看真正的紀錄，補給只算送到的', async () => {
  const c = (o: Partial<Ctx>): Ctx => ({ mine: {}, best: {}, tech: new Set(['start']), samples: 0, rec: 0, towers: 0, allTowers: 6, bases: 0, runs: 0, rescues: 0, ties: 0, far: 0, end: false, oldHome: false, oldSat: false, shift: false, joint: false, light: false, readT: 0, jobs: {}, lit: [], lands: [], ...o });
  assert.ok(CHAPS[0].main.ok(c({ jobs: { 'job:a-read': 1 } })) && !CHAPS[0].main.ok(c({}))); assert.ok(!CHAPS[3].alt[0].ok(c({ towers: 1, lit: ['rust'] })) && CHAPS[3].alt[0].ok(c({ lit: ['near'] })));
  for (const b of ['mist', 'salt']) assert.ok(CHAPS[5].main.ok(c({ lands: [b] })), b); assert.ok(!CHAPS[5].main.ok(c({ lands: ['near'] })));
  const { loadWorld, tagShips } = await import('../src/sim/world.ts'), run = (state: string, gotFood: number) => ({ id: 'u1', route: 'v1', to: 'b1', name: '', t0: 0, t1: 1, food: 20, fuel: 0, cost: 0, state, hand: false, gotFood, gotFuel: 0 });
  const w = loadWorld({ ...newWorld(), sent: undefined, runs: [run('done', 20), run('done', 0), run('way', 0)] }); assert.equal(w.sent, 1); assert.equal(loadWorld({ ...newWorld(), sent: 14 }).sent, 14);
  w.done['born:甲'] = 5; w.done['born:乙'] = 6; w.lights.push({ t: 1, ship: '甲', msg: 'x', far: 1, v: 1 }); const F = [{ name: '甲', o: {} as { born?: number; light?: number } }, { name: '乙', o: {} as { born?: number } }, { name: '乙', o: {} as { born?: number } }]; tagShips(w, F); assert.equal(F[0].o.born, 5); assert.equal(F[0].o.light, w.lights[0].n); assert.equal(F[1].o.born, undefined); assert.ok(!Object.keys(w.done).some(k => k.startsWith('born:')));
});
test('四輪：採購數量、指名用哪一件、開傘才算開傘', async () => {
  const { match } = await import('../src/sim/depot.ts'), { JOB: J } = await import('../src/sim/career.ts'), c = new Career(), d = find1('歸途'); c.funds = 1e5; for (const t of TECHS) c.tech.add(t.id); for (const n of [0, -2, 1.5, NaN]) { assert.notEqual(c.buy(new Vessel(d), n), ''); assert.equal(c.funds, 1e5); }
  assert.equal(c.buy(new Vessel(d), 3), ''); const id = c.depot[2].id; c.depot[2].uses = 5; assert.notEqual(match(d, c.depot)[0].id, id); assert.equal(match(d, c.depot, id)[0].id, id); const f0 = c.funds, b = c.bill(d, id); c.pay(d, id); assert.equal(c.funds, f0 - b); assert.ok(!c.depot.some(u => u.id === id) && c.depot.length === 2);
  const s = new Vessel(find1('遠方一號')); s.maxAlt = 2000; const f = { s, ended: true } as never; assert.ok(!J['b-back'].ok(f)); s.feats.add('chuted'); assert.ok(J['b-back'].ok(f));
  const { unpack, pack } = await import('../src/sim/fleet.ts'); s.born = 77; s.light = 2; const v = unpack(JSON.parse(JSON.stringify(pack('甲', s.design, s)))); assert.deepEqual([v.born, v.light], [77, 2]);
});
test('五輪：最遠紀錄、駐站天數、點燈勳章都記在人身上', async () => {
  const { comeHome, reach, staff } = await import('../src/sim/people.ts'), { settle } = await import('../src/sim/station.ts'), was = staff.get, L = START(), p = L[0]; staff.get = () => L; try {
    assert.ok(reach('home') < reach('near') && reach('near') < reach('rust'));
    const st = new Vessel(make('站', [], ['pod3', 'store', 'store'])); st.phase = 'fly'; st.r.set(HOME.radius + 3e5, 0, 0); st.v.set(0, 0, -Math.sqrt(HOME.mu / (HOME.radius + 3e5))); (st as unknown as { track(): void }).track(); p.out = { t: 0, ship: '去', base: 0 }; st.board([p.id]); st.foodT = 0;
    for (let d = 1; d <= 104; d++) { st.food = 50; settle(st, d * DAY); } assert.ok(p.out.base! > 103); const cab = new Vessel(make('回', [], ['pod3'])); cab.board([p.id]); cab.way = 'near'; cab.feats.add('light:lamp'); comeHome(p, cab, '回', 106 * DAY); assert.ok(p.medals.hundred !== undefined && p.medals.lamp !== undefined); assert.equal(p.far, 'near');
    p.out = { t: 200 * DAY, ship: '近', base: 0 }; cab.way = 'home'; comeHome(p, cab, '近', 201 * DAY); assert.equal(p.far, 'near');
  } finally { staff.get = was; }
});
test('五輪：減速返航後不算在軌，圈數照走，舊存檔讀得回來', async () => {
  const s = new Vessel(make('船', [], ['pod', 'tank2'])), r = HOME.radius + 2e5; s.phase = 'fly'; s.r.set(r, 0, 0); s.v.set(0, 0, -Math.sqrt(HOME.mu / r) * 1.1); (s as unknown as { track(): void }).track(); assert.ok(s.inOrbit); const T = s.orbit.period; s.swept = s.orbits = 0; assert.ok(s.drift(T * 3.25)); assert.ok(s.orbits > 3 && s.orbits < 3.6, String(s.orbits));
  const o = s.snap() as Record<string, unknown>; delete o.orbited; o.inOrbit = true; const b = new Vessel(s.design); b.restore(o); assert.ok(b.orbited && b.inOrbit); b.v.multiplyScalar(.5); assert.ok(b.orbited && !b.inOrbit);
});
test('五輪：發射帳各記各的，存檔後還在', () => {
  const c = new Career(); c.funds = 1e6; for (const t of TECHS) c.tech.add(t.id); const a = find1('遠方一號'), b = find1('歸途'); c.pay(a); const k = c.lau[c.launches].k; c.pay(b); assert.notEqual(c.lau[c.launches].k, k); const d = Career.load(c.save()); assert.equal(d.lau[d.launches - 1].k, k);
});
test('五輪：分析紀錄不算帶回樣本，出發選項名副其實', async () => {
  const { options } = await import('../src/sim/depart.ts'), { BODY } = await import('../src/sim/bodies.ts'); assert.deepEqual(oldProof({}, ['含冰的砂（分析紀錄）']).map(x => x[1]), []); assert.deepEqual(oldProof({}, ['含冰的砂']).map(x => x[1]), ['sample']);
  for (const id of ['rust', 'mist', 'salt']) for (const t of [0, 1e6, 3e6, 8e6]) { const L = options(BODY[id], t), g = (k: string) => L.find(o => o.k === k), C = g('cheap'), F = g('fast'), N = g('now'), sum = (o: { dv: number; cap: number }) => o.dv + o.cap; if (C && N) assert.ok(sum(C) < sum(N), id + t); if (F) for (const o of [C, N]) if (o) assert.ok(F.t1 < o.t1, `${id} ${t}`); }
});
test('六輪課程：直接從軌道開始不跳「離開大氣層」，從下面飛上去才跳', async () => {
  const { orbit } = await import('../src/sim/school.ts'), { SAMPLES } = await import('../src/sim/design.ts'), { Vessel } = await import('../src/sim/vessel.ts'); const d = SAMPLES.find(x => x.name === '遠方一號')!;
  const a = new Vessel(d); orbit(a); a.events.length = 0; for (let i = 0; i < 30; i++) a.advance(.05); assert.ok(a.alt > 80_000); assert.ok(!a.events.includes('space'));
  const b = new Vessel(d); orbit(b, undefined, 90_000, 60_000, .5); b.r.setLength(b.r.length() - (b.alt - 69_900)); b.maxAlt = b.alt; b.v.copy(b.r).setLength(400); b.events.length = 0; let n = 0; for (let i = 0; i < 40; i++) { b.advance(.05); n += b.events.filter(e => e === 'space').length; b.events.length = 0; } assert.equal(n, 1);
});
test('總檢存檔：資料夾進度較新時，讀別份、寫滿、清除都不會弄丟', async () => {
  const g = globalThis as unknown as Record<string, unknown>; let room = 1e9; class Storage { m = new Map<string, string>(); get length() { return this.m.size; } key(i: number) { return [...this.m.keys()][i] ?? null; } getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { let n = v.length; for (const [q, x] of this.m) if (q !== k) n += x.length; if (n > room) throw new Error('quota'); this.m.set(k, v); } }
  const L = new Storage(); g.Storage = Storage; g.localStorage = L; g.sessionStorage = new Storage(); g.window = g;
  const files = new Map<string, string>(), h = (n: string) => ({ kind: 'file', name: n, getFile: async () => ({ text: async () => { if (n.startsWith('壞')) throw new Error('讀不到'); return files.get(n)!; } }), createWritable: async () => { let t = ''; return { write: async (x: string) => { t += x; }, close: async () => { files.set(n, t); }, abort: async () => {} }; } }), miss = () => Object.assign(new Error('沒有'), { name: 'NotFoundError' });
  const dir = { name: '存檔', getFileHandle: async (n: string, o?: { create?: boolean }) => { if (!files.has(n)) { if (!o?.create) throw miss(); files.set(n, ''); } return h(n); }, removeEntry: async (n: string) => { if (!files.delete(n)) throw miss(); }, async *keys() { yield* files.keys(); yield '子目錄.farlight'; }, async *entries() { for (const n of files.keys()) yield [n, h(n)]; yield ['子目錄.farlight', { kind: 'directory', name: '子目錄.farlight' }]; }, async *values() { for (const n of files.keys()) yield h(n); } };
  const kv = new Map<string, unknown>([['dir', dir]]), rq = (v: unknown) => { const r: Record<string, unknown> = { result: v }; queueMicrotask(() => (r.onsuccess as () => void)?.()); return r; }, os = { get: (k: string) => rq(kv.get(k)), put: (v: unknown, k: string) => { kv.set(k, v); return rq(k); }, delete: (k: string) => { kv.delete(k); return rq(0); }, getAllKeys: () => rq([...kv.keys()]) }; g.indexedDB = { open: () => rq({ createObjectStore() {}, close() {}, transaction: () => ({ objectStore: () => os }) }), deleteDatabase: () => rq(0) };
  const st = await import('../src/ui/store.ts'), { Knowledge } = await import('../src/sim/knowledge.ts'), K = st.KEYS.free, know = new Knowledge().save(), main = (n: number, pad = 0) => JSON.stringify({ know, n, pad: 'x'.repeat(pad) }), file = (n: number, pad = 0, saved: unknown = '2026/1/1') => JSON.stringify({ app: 'far-light', mode: 'free', stamp: n * 1000, saved, data: { [K[0]]: main(n, pad), [K[1]]: '[]' } }), all = () => [...L.m.values(), ...files.values(), ...[...kv.values()].filter(x => typeof x === 'string')].join('');
  await st.recall(); assert.equal(st.folder(), '存檔'); const N = '遠方有光-自由存檔.farlight'; files.set(N, file(9)); files.set('舊的.farlight', file(3)); files.set('壞的.farlight', '');
  assert.equal(typeof st.parse(file(1, 0, 12345))?.saved, 'string', '時間欄位是數字也不會弄壞清單');
  const S = await st.slots(); const old = S.find(x => x.name === '舊的')!; assert.ok(old, '壞檔和子資料夾不影響其他存檔'); await st.use(old); await st.flush(); assert.ok(L.getItem(K[0])!.includes('"n":3')); assert.ok(all().includes('"n\\":9'), '資料夾裡較新的那份有備份');
  await st.open('free'); room = [...L.m.values()].reduce((a, x) => a + x.length, 0); assert.equal(st.commit({ [K[0]]: main(12, 900) }), false); await st.flush(); assert.ok(files.get(N)!.includes('"n\\":12'), '瀏覽器寫滿了，資料夾仍拿到最新進度');
  room = 1e9; await st.wipe(); assert.equal(L.getItem(K[0]), null); for (const k of ['window', 'localStorage', 'indexedDB']) delete g[k];
});
test('總檢航行：外星海上濺落的船留得住，也算到過', async () => {
  const { keeps } = await import('../src/sim/fleet.ts'), { isBase } = await import('../src/sim/station.ts'), { BODY } = await import('../src/sim/bodies.ts'), v = new Vessel(make('浮舟', [], ['crew', 'core', 'store'])); v.body = BODY.veil; v.r.set(BODY.veil.radius, 0, 0); v.phase = 'splashed'; assert.ok(keeps(v)); void isBase; v.body = BODY.home; v.phase = 'splashed'; assert.ok(!keeps(v), '母星海上是要回收的');
});
test('總檢設計：逃生塔配手動分節不會當掉', () => {
  for (const n of ['歸途', '遠行', '遠方一號']) { const d = JSON.parse(JSON.stringify(find1(n))); d.auto = false; d.stages ??= []; tidy(d); assert.ok(layout(d.root).insts.length); }
  const esc = PARTS.find(p => p.esc)!, d = make('塔', [esc.id], ['pod', 'dec', 'tank4', 'night']); d.auto = false; tidy(d); assert.ok(new Vessel(d).stages.length);
});
test('總檢吊掛：重船吊輕貨，貨不會彈飛', async () => {
  const { haul: pull } = await import('../src/sim/dock.ts'), a = new Vessel(find1('遠方一號')), b = new Vessel(make('小車', [], ['probe'])); a.phase = 'fly'; b.phase = 'landed'; b.r.set(R, 0, 0); a.r.set(R + 40, 0, 0); b.v.set(0, 0, 0); a.v.set(5, 0, 0); a.w.set(0, 0, 0); b.w.set(0, 0, 0); a.rope = { to: b, mine: a.com.clone(), his: b.com.clone(), len: 38, max: 60 };
  for (let i = 0; i < 5; i++) pull(a, .02); assert.equal(b.phase, 'fly'); assert.ok(b.v.length() < 12, `貨物 ${b.v.length().toFixed(1)} m/s`);
});
test('總檢快照：還原空的位置不出錯，試算不動到原船', () => {
  const s = new Vessel(find1('歸途')), o = s.snap(); s.site = new Vector3(1, 0, 0); s.aim = new Vector3(0, 1, 0); s.restore(o); assert.equal(s.site, null); s.data = [{ key: 'a', name: 'a', text: '' }]; const p = s.snap(); s.data[0].name = 'b'; s.restore(p); assert.equal(s.data[0].name, 'a');
});
test('總檢軌道：拋物線、近拋物線與雙曲線進場都算得出數字', () => {
  const mu = HOME.mu, r = new Vector3(R + 1e5, 0, 0), ve = Math.sqrt(2 * mu / r.length()); for (const k of [1, 1 - 1e-12, 1 + 1e-12, 1.2]) for (const x of [-.5, 0, .5]) { const v = new Vector3(x, 0, -Math.sqrt(1 - x * x)).multiplyScalar(ve * k), o = elements(r, v, mu); assert.ok(!Number.isNaN(o.tPe) && !Number.isNaN(o.period)); for (const q of [o.e, o.pe, o.n]) assert.ok(Number.isFinite(q), `${k} ${x} ${JSON.stringify(o)}`); const a = r.clone(), b = v.clone(); propagate(a, b, mu, 600); assert.ok(Number.isFinite(a.x + b.x)); }
});
test('總檢分離：濃大氣的比衝不會是負的，拆下的油箱不再加油，姿態燃料不留幽靈重量', async () => {
  const { BODY } = await import('../src/sim/bodies.ts'), s = new Vessel(make('霧', [], ['core', 'tank4', 'night'])); s.body = BODY.mist; s.r.set(BODY.mist.radius + 10, 0, 0); s.phase = 'fly'; s.next(); assert.ok(s.density() > 1); console.log('T', s.maxThrust(), s.stage); assert.ok(s.maxThrust() > 0);
  const t = new Vessel(make('兩節', [], ['core', 'monoL', 'dec', 'monoL', 'tank4', 'night'])); t.phase = 'fly'; t.r.set(R + 2e5, 0, 0); for (let i = 0; i < 3; i++) t.next(); const m = t.mass; t.rebuild(); assert.ok(Math.abs(t.mass - m) < 1, `${m} ${t.mass}`); assert.ok(t.mono <= t.capM);
});
test('總檢分離：實驗資料、補給和駐站進度只跟一邊走', () => {
  const s = new Vessel(make('站', ['dock'], ['crew', 'core', 'store', 'dec', 'core', 'store', 'tank4', 'night'])); s.phase = 'fly'; s.r.set(R + 2e5, 0, 0); s.v.set(0, 0, -2000); s.data = [{ key: 'x', name: 'x', text: '' }]; s.food = s.larder(); s.stay = 9; const food = s.food; s.forks.length = 0; for (let i = 0; i < 4 && !s.forks.length; i++) s.next(); assert.ok(s.forks.length); const V = [s, ...s.forks], sum = (f: (v: Vessel) => number) => V.reduce((a, v) => a + f(v), 0); assert.equal(sum(v => v.data.length), 1); assert.ok(sum(v => v.food) <= food + 1e-6); assert.equal(sum(v => v.stay), 9);
});
test('總檢快轉：從高空直直往下掉，不會一步穿過星球', async () => {
  const { BODY } = await import('../src/sim/bodies.ts'), B = BODY.near, s = new Vessel(make('石頭', [], ['probe'])); s.body = B; s.phase = 'fly'; s.r.set(B.radius + 50_000, 0, 0); s.v.set(0, 0, 0); let n = 0; while (s.phase === 'fly' && s.body === B && n++ < 4000) { s.advance(Math.min(200, Math.max(.05, s.leap?.() ?? .05))); assert.ok(s.r.length() > B.radius - 9000, `鑽進地底 ${s.r.length() - B.radius}`); } assert.notEqual(s.phase, 'fly');
});
test('總檢航線：不排過去的點火、引力圈先到先算、海平線以外的氣體星不誤報', async () => {
  const { transfer, comeHome } = await import('../src/sim/plan.ts'), { BODY } = await import('../src/sim/bodies.ts'), { patches } = await import('../src/sim/patch.ts'), { options } = await import('../src/sim/depart.ts'), N = BODY.near, s = new Vessel(find1('遠行')); s.phase = 'fly'; s.t = 10_000; const a = N.a * 1.3; s.r.set(a, 0, 0); s.v.set(0, 0, -Math.sqrt(HOME.mu / a)); const b = transfer(s); if (b) assert.ok(b.t >= s.t, `${b.t}`);
  const k = BODY.skip; s.body = k; s.r.set(k.radius * 3, 0, 0); s.v.set(0, 0, -Math.sqrt(k.mu / s.r.length())); const h = comeHome(s); if (h) assert.ok(h.t >= s.t);
  const r = new Vector3(N.radius + 2000, 0, 0), v = new Vector3(Math.sqrt(2 * N.mu / r.length()) * .995, 0, -20), P = patches(N, r, v, 0); if (P[0].o.ap > N.soi) assert.equal(P[0].end, 'out');
  for (const id of ['ring', 'deep']) for (const o of options(BODY[id], 0)) assert.ok(o.cap > 60, `${id} ${o.cap}`);
});
test('總檢會合：同位置同速度時不會寫出 NaN', async () => {
  const { dockAdvise } = await import('../src/sim/rendez.ts'), a = new Vessel(find1('來客')), b = new Vessel(find1('驛站')); orb(a, 200_000, 0); orb(b, 200_000, .0005); a.mate = b; a.node = { t: a.t, pro: 0, nor: 0, rad: 0, rem: new Vector3() }; const x = dockAdvise(a) as { text: string } | null; assert.ok(!JSON.stringify(x).includes('NaN')); a.v.copy(b.v); assert.ok(!JSON.stringify(dockAdvise(a)).includes('NaN'));
});
test('總檢倉庫：滿倉回收一艘只收一次錢，兩種數量的船不共用紀錄', async () => {
  const { KEY, ROOM } = await import('../src/sim/depot.ts'); assert.notEqual(KEY({ tank1: 1, dawn: 1 }), KEY({ tank1: 3, dawn: 1 })); const c = new Career(); c.funds = 9e7; for (const t of TECHS) c.tech.add(t.id); for (let i = 0; i < ROOM; i++) assert.equal(c.buy(new Vessel(find1('遠行')), 1), ''); assert.equal(c.depot.length, ROOM); const v = new Vessel(find1('小信使')), f = c.funds; const one = c.stock(v, 'x:0', '小信使', 1), f1 = c.funds; c.stock(v, 'x:0', '小信使', 1); assert.ok(f1 >= f); assert.equal(c.funds, f1, '同一節不會再賣一次'); assert.ok(!one || c.depot.includes(one), '回報入庫的那件真的在倉庫裡'); assert.ok(c.depot.length <= ROOM);
});
test('總檢科技：換尺寸的零件要先學會自己那一項', () => {
  const c = new Career(), at = (p: string) => TECHS.find(t => t.parts.includes(p))!; for (const p of ['toroR', 'radL_2', 'rcsH_2']) if (PART[p] && at(p)) { c.tech = new Set(TECHS.map(t => t.id).filter(i => i !== at(p).id)); assert.ok(!c.has(p), p); c.tech.add(at(p).id); assert.ok(c.has(p), p); }
});
test('總檢補給：改成低於目標才送，就不再等舊的班次', () => {
  const d = find1('送信'), r = prove([], 'b1', d, 100, 100, 10, null); r.n = 2; r.body = 'near'; (r as Route).plan = { ...newPlan(), on: true, mode: 'below', target: 500, next: 1e9 }; const U: Run[] = []; let sent = 0; haul([r], U, 1000, { stock: () => ({ body: 'near', food: 0, foodCap: 1000, fuel: 0, fuelCap: 1000 }), bill: () => 1, funds: () => 1e9, pay: () => { sent++; return true; }, put: (_: string, f: number, g: number) => ({ food: f, fuel: g }), say() {} } as never); assert.equal(sent, 1, r.plan.why);
});
test('總檢座艙：座位沒了，名單跟著縮', () => {
  const s = new Vessel(find1('驛站')); s.board(['a', 'b', 'c', 'd'].slice(0, s.seats)); const n = s.aboard!.length; assert.ok(n > 0); const pod = s.aero.insts.find(i => i.def.crew && i !== s.cmd); if (pod) { s.lose([pod], true, ''); assert.ok(s.aboard!.length <= Math.max(0, s.seats)); }
});
test('總檢模型：鏡像零件的面朝外，三種對接口上下都看得到', async () => {
  const T = await import('three'), { parts } = await import('../src/render/models/heqiao.mjs') as unknown as { parts: Record<string, (t: typeof T, d: unknown, a: number, b: number) => import('three').Group> }; for (const id of ['dockS', 'dock', 'dockL']) { const p = PART[id], g = parts[id](T, p, p.r0, p.r1); g.updateMatrixWorld(true); let bad = 0; g.traverse(o => { if ((o as import('three').Mesh).isMesh && o.matrixWorld.determinant() < 0) bad++; }); assert.equal(bad, 0, id); }
});
test('總檢電力：星球任務的無人船，上路那一段都有自己的電', () => {
  for (const d of allMissions()) { const s = new Vessel(d); if (s.crew) continue; const top = s.L.insts.filter(i => i.def.gen || i.def.sun).map(i => i.def.id); assert.ok(top.includes('rtg') || top.filter(x => x === 'panelS').length >= 4, `${d.name}：${top}`); }
  const s = new Vessel(find1('遠播')); s.crew = 0; s.charge = 0; s.phase = 'fly'; s.r.set(R + 4e5, 0, 0); s.v.set(0, 0, -2000); const q = s.q.clone(); s.sas = 'prograde'; if (!s.powered) { s.drain; s.advance(5); assert.ok(s.charge > 0 || s.q.angleTo(q) < .01, '沒電的船不會自己轉'); }
});

// ——— 第二輪全面檢查 ———
test('二輪：繞太陽時太陽能板照樣發電', async () => {
  const { SUN } = await import('../src/sim/bodies.ts'); const s = new Vessel(make('日', [], ['probe', 'tank2'])); s.phase = 'fly'; s.body = SUN; for (const a of [0, 1, 2, 3, 4, 5]) { s.r.set(Math.cos(a) * 1.3e10, 0, Math.sin(a) * 1.3e10); s.v.set(0, 0, 0); s.advance(.02); assert.ok(s.sunlit, `角度 ${a}`); }
});
test('二輪：探測車停正時不算翻車，扶正以後輪子朝下', () => {
  const s = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => { const v = new Vessel(d); return v.wheels > 1 && !v.aero.engines.length && !v.plane; })!))); assert.ok(s.wheels > 1);
  s.phase = 'landed'; s.q.multiply(new Quaternion().setFromAxisAngle(new Vector3(0, 0, 1), 2.8)); s.righten(); assert.ok(s.roof().dot(s.up()) > .99);
});
test('二輪：直直往下掉的軌道算得出撞擊時間', () => {
  const R = HOMEB0.radius, r = new Vector3(R + 2e5, 0, 0), v = new Vector3(-10, 0, 0), o = elements(r, v, HOMEB0.mu); assert.ok(Number.isFinite(o.e) && Number.isFinite(o.ap) && o.pe < R * .05, `${o.pe}`); assert.ok(Math.abs(o.ap - r.length()) < 200);
});
test('二輪：正對面的航線也算得出來', async () => {
  const { lambert } = await import('../src/sim/plan.ts'), { SUN } = await import('../src/sim/bodies.ts'), N0 = new Vector3(0, 1, 0), a = 1.36e10, b = 2.07e10, H = Math.PI * Math.sqrt(((a + b) / 2) ** 3 / SUN.mu);
  for (const d of [0, 1e-5, -6e-4, 9e-4]) { const p = new Vector3(a, 0, 0), q = new Vector3(b, 0, 0).applyAxisAngle(N0, Math.PI + d), L = lambert(p, q, H, SUN.mu, N0); assert.ok(L, `偏 ${d}`); const v = L!.v1.clone(); propagate(p, v, SUN.mu, H); assert.ok(p.distanceTo(q) < b * 1e-4); }
});
test('二輪：載具廠的載具先放出去，自己的引擎最後才點', async () => {
  const { payload, PODS } = await import('../src/sim/shop.ts'); const pod = clone(PODS.find(p => layout(p.root).insts.some(i => i.def.engine)) ?? PODS[0]); if (!layout(pod.root).insts.some(i => i.def.engine)) { const n = layout(pod.root).insts.at(-1)!.node; n.kids.push({ u: pod.next++, p: 'spark', at: 'bottom', kids: [] }); }
  for (const side of [false, true]) { const h = make('主', [], ['pod', 'tank2', 'night']), q = payload(h, pod, side); assert.notEqual(typeof q, 'string', String(q)); h.root!.kids.push((q as { node: import('../src/sim/design.ts').Node }).node); h.auto = true; tidy(h); const id = (u: number) => find(h, u)!.node.p, S = h.stages.map(s => s.map(id)), go = S.findIndex(s => s.some(p => PART[p].dec)), eng = S.findIndex(s => s.includes('spark')); assert.ok(S[0].includes('night') && go >= 1 && (eng < 0 || eng > go), JSON.stringify(S)); }
});
test('二輪：對接過的船收進倉庫，拿出來還是原本的形狀', async () => {
  const { faces, join, pair } = await import('../src/sim/dock.ts'), { salvage } = await import('../src/sim/depot.ts'); const A = SAMPLES.filter(d => faces(new Vessel(d)).length); assert.ok(A.length > 2);
  for (const x of A) { const a = new Vessel(x), b = new Vessel(A[0]); a.phase = b.phase = 'fly'; const p = pair(a, b); if (!p) continue; const v = join(a, b, p), g = salvage(v)!; assert.ok(!JSON.stringify(g.node).includes('"fix"'), x.name); const D = (I: typeof v.aero.insts) => { const o: number[] = []; for (const i of I) for (const j of I) o.push(i.c.distanceTo(j.c)); return o.sort((m, n) => m - n); }, P = D(v.aero.insts), Q = D(layout({ ...g.node, at: 'root' }).insts); assert.equal(P.length, Q.length, x.name); P.forEach((k, i) => assert.ok(Math.abs(k - Q[i]) < .01, x.name)); }
});
test('二輪：4 公尺旋爆引擎跟著旋爆推進開放，提示說得出缺哪一項', () => {
  const c = new Career(); assert.ok(!c.has(PART.toroR4)); const t = c.lack('toroR4'); assert.ok(t && !c.tech.has(t.id)); c.tech.add(TECHS.find(q => q.parts.includes('toroR'))!.id); if (PART.toroR4.need) c.tech.add(PART.toroR4.need); assert.ok(c.has(PART.toroR4)); assert.equal(c.lack('toroR4'), undefined);
});
test('二輪：接到的人可以再換到另一艘船，案子跟著人走', () => {
  const P = START(), g = person0('g1', '客', 'pilot', 9, 'sand'); P.push(g); const mk = (ids: string[]) => { const v = new Vessel(JSON.parse(JSON.stringify(SAMPLES.reduce((a, d) => new Vessel(d).seats > new Vessel(a).seats ? d : a)!))); v.phase = 'fly'; v.r.setLength(HOMEB0.radius + 3e5); v.v.set(0, 0, 0); v.board(ids); return v; };
  const a = mk(['g1']), b = mk(['p0']), d = mk(['p1']), L: Case[] = []; callHelp(L, a, '甲', 0); moveCrew(L, P, a, b, ['g1'], '乙', 1); assert.equal(L[0].state, 'aboard'); moveCrew(L, P, b, d, ['g1'], '丙', 2); assert.equal(L[0].by, '丙'); assert.ok(d.feats.has('carry:' + L[0].id)); assert.equal(g.by, '丙');
});
test('二輪：等好天氣會等到早上，發射那一刻天氣真的好', async () => {
  const { airAt, clearDay } = await import('../src/sim/weather.ts'), { DAY } = await import('../src/sim/bodies.ts'); for (let i = 0; i < 40; i++) { const t0 = i * 3.37 * DAY, t = clearDay(HOMEB0, SITE.up, t0, 7); if (t === null) continue; assert.ok(t >= t0 - 1 && Math.abs(t / DAY - Math.round(t / DAY)) < 1e-6); assert.ok(airAt(HOMEB0, SITE.up, t, 7).level < 2); }
});
test('二輪：開著的探測車過一陣子還在原地，通訊不會算到地底', async () => {
  const { posAt } = await import('../src/sim/net.ts'); const v = new Vessel(make('車', [], ['probe'])); v.body = NEAR; v.phase = 'fly'; v.r.set(NEAR.radius + 3, 0, 0); v.v.set(0, 0, 5); for (const h of [600, 6000, 60_000]) { const p = posAt(v, v.t + h).sub(NEAR.pos(v.t + h, new Vector3())); assert.ok(Math.abs(p.length() - v.r.length()) < 1, `${h}`); }
});
test('二輪：飛往別顆行星的路上不算太空站，補給照樣會吃', async () => {
  const { isBase } = await import('../src/sim/station.ts'), { SUN } = await import('../src/sim/bodies.ts'); const v = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => d.name === '驛站')!))); v.phase = 'fly'; v.r.setLength(HOMEB0.radius + 3e5); const k = Math.sqrt(HOMEB0.mu / v.r.length()); v.v.set(0, 1, 0).cross(v.r).setLength(k); v.crew ||= 2; v.food ||= 100; assert.ok(isBase(v)); v.body = SUN; v.r.set(1.2e10, 0, 0); v.v.set(0, 0, -Math.sqrt(SUN.mu / 1.2e10)); assert.ok(!isBase(v));
});
test('二輪：繞太陽時做實驗有自己的紀錄', async () => {
  const { experiments } = await import('../src/sim/science.ts'), { SUN } = await import('../src/sim/bodies.ts'); const s = new Vessel(JSON.parse(JSON.stringify(SAMPLES.find(d => new Vessel(d).aero.insts.some(i => i.def.sci === 'temp' || i.def.sci === 'spec'))!))); s.phase = 'fly'; s.body = SUN; s.r.set(1.2e10, 0, 0); s.v.set(0, 0, 3e4); assert.ok(experiments(s).some(q => q.key.includes(':sun')));
});
test('二輪：名冊裡的客人不影響下個月誰來報名', async () => {
  const { applicants } = await import('../src/sim/people.ts'); const P = START(), a = applicants(P, 3); for (let i = 0; i < 9; i++) P.push(person0('g' + i, '客' + i, 'sci', 1, 'guest')); assert.deepEqual(applicants(P, 3), a);
});
test('二輪：掉頭的補給船不把等卸貨的時間算進回程', async () => {
  const { turnBack } = await import('../src/sim/route.ts'); const u = { id: 'u', route: 'v1', to: 'b1', name: '船', t0: 0, t1: 100, food: 1, fuel: 0, cost: 0, state: 'wait' as const, hand: false, gotFood: 0, gotFuel: 0 }; turnBack(u as never, 900); assert.equal(u.t1, 1000); const w = { ...u, t0: 0, t1: 100, state: 'way' as const }; turnBack(w as never, 40); assert.equal(w.t1, 80);
});
test('二輪：推進節在陸地上會挑平一點的地方落', async () => {
  const { flat } = await import('../src/sim/guide.ts'); const sl = (d: Vector3) => { const E = new Vector3(0, 1, 0).cross(d).normalize(), F = d.clone().cross(E), h = HOMEB0.height(d); let m = 0; for (let j = 0; j < 8; j++) m = Math.max(m, Math.abs(HOMEB0.height(d.clone().addScaledVector(E, 9 * Math.cos(j * Math.PI / 4) / HOMEB0.radius).addScaledVector(F, 9 * Math.sin(j * Math.PI / 4) / HOMEB0.radius).normalize()) - h) / 9); return m; };
  let a = 0, b = 0, n = 0; for (let i = 0; i < 1500; i++) { const u = Math.sin(i * 12.9898) * .5, w = i * 2.39996, d = new Vector3(Math.cos(w) * Math.sqrt(1 - u * u), u, Math.sin(w) * Math.sqrt(1 - u * u)); if (HOMEB0.height(d) < 4) continue; n++; const q = flat(d); assert.ok(q.angleTo(d) * HOMEB0.radius < 301); if (sl(d) > .12) a++; if (sl(q) > .12) b++; } assert.ok(n > 100 && a > 5 && b * 2 < a, `${n} ${a} ${b}`);
});

// ——— 地表看不出方塊 ———
import { tileData as flTile } from '../src/sim/tiles.ts'; import { tideHeight as flTide } from '../src/sim/worlds.ts'; import { readFileSync as flRead } from 'node:fs';
test('地表：細的地形塊能完全變成上一層的樣子，換粗細沒有跳動', () => {
  for (const [id, R] of [['home', 600_000], ['near', 200_000], ['rust', 320_000]] as const) {
    const fine = (l: number) => l * 1 + 1, job = (l: number, x: number, y: number) => ({ id, f: 0, l, x, y, fine: fine(l), up: fine(Math.max(0, l - 1)), R, TL: 16384, floor0: id === 'home', c: [R, 0, 0] as [number, number, number], drop: 1 });
    const big = flTile(job(5, 9, 6)), kid = flTile(job(6, 19, 12)); // 右上角那一塊
    for (let j = 0; j <= 16; j += 4) for (let i = 0; i <= 16; i += 4) { const a = j * 33 + 16 + i, b = j * 2 * 33 + i * 2; for (let q = 0; q < 3; q++) { assert.ok(Math.abs(big.pos[a * 3 + q] - kid.p2[b * 4 + q]) < .1, id + '位置'); assert.ok(Math.abs(big.col[a * 3 + q] - kid.c2[b * 3 + q]) < 1e-3, id + '顏色'); assert.ok(Math.abs(big.nor[a * 3 + q] - kid.n2[b * 3 + q]) < 2e-3, id + '法線'); } }
  }
});
test('地表：外星花紋的週期都能整除貼圖範圍，塊與塊之間不會斷線', () => {
  const s = flRead(new URL('../src/render/looks.ts', import.meta.url), 'utf8') + flRead(new URL('../src/render/worldground.ts', import.meta.url), 'utf8'); let n = 0;
  for (const m of s.matchAll(/nz\((q|qm|qw|qr)(?:\.yx)?, ([\d.]+)\)/g)) { const k = 16384 / +m[2] / (m[1] === 'qr' ? 5 : 1); n++; assert.ok(Math.abs(k - Math.round(k)) < .02, m[0] + ' 不整除'); } assert.ok(n > 40);
});
test('潮痕的冰崖是連續的坡，不會一步斷開', () => {
  let worst = 0; for (let i = 0; i < 60_000; i++) { const a = i * 1.05e-4, b = a + 1e-6, y = .3 * Math.sin(a * .7), p = new Vector3(Math.cos(a), y, Math.sin(a)).normalize(), q = new Vector3(Math.cos(b), y, Math.sin(b)).normalize(); worst = Math.max(worst, Math.abs(flTide(p) - flTide(q))); } assert.ok(worst < 6, `一步 ${worst.toFixed(1)} 公尺`);
});
test('換存檔：正在玩的那份先寫回自己名下，換回來接得上', async () => {
  const g = globalThis as unknown as Record<string, unknown>; class Storage { m = new Map<string, string>(); getItem(k: string) { return this.m.get(k) ?? null; } removeItem(k: string) { this.m.delete(k); } setItem(k: string, v: string) { this.m.set(k, String(v)); } }
  const DB = new Map<string, unknown>(), rq = <T>(v: T) => { const r = { result: v, onsuccess: null as null | (() => void) }; setTimeout(() => r.onsuccess?.(), 0); return r; }, store = { get: (k: string) => rq(DB.get(k)), put: (v: unknown, k: string) => rq(DB.set(k, v)), delete: (k: string) => rq(DB.delete(k)), getAllKeys: () => rq([...DB.keys()]) };
  const had = Object.fromEntries(['Storage', 'localStorage', 'sessionStorage', 'window', 'indexedDB'].map(k => [k, g[k]])); const L = new Storage(); g.Storage = Storage; g.localStorage = L; g.sessionStorage = new Storage(); g.window = g; g.indexedDB = { open: () => rq({ transaction: () => ({ objectStore: () => store }), close() {} }) };
  try {
    const st = await import('../src/ui/store.ts'), { Knowledge } = await import('../src/sim/knowledge.ts'), K = st.KEYS.free[0], know = new Knowledge().save(), play = (n: number) => st.commit({ [K]: JSON.stringify({ know, n }) }), now = () => JSON.parse(L.getItem(K)!).n, get = async (n: string) => (await st.slots()).find(s => s.name === n)!, at = async (n: string) => JSON.parse(st.parse((await get(n)).text)!.data[K]).n;
    play(1); await st.saveAs('free', '甲'); assert.equal(st.title('free'), '甲', '第一次取名就是這份的名字'); play(2); await st.saveAs('free', '留念'); assert.equal(st.title('free'), '甲'); assert.ok(st.playing(await get('甲')).on); assert.ok(!st.playing(await get('甲')).same); play(3);
    assert.equal(await st.use(await get('留念')), '甲'); assert.equal(now(), 2); assert.equal(await at('甲'), 3, '換走前的進度寫回甲'); play(20); await st.use(await get('甲')); assert.equal(now(), 3, '換回來接得上'); assert.equal(await at('留念'), 20);
    play(4); assert.equal(await st.use(await get('甲')), '', '退回同一份'); assert.equal(now(), 3); assert.ok(st.snaps('free').some(x => x.i === 0), '之後玩的留在自動備份');
    await assert.rejects(st.setTitle('free', '留念')); await st.setTitle('free', '乙'); assert.ok(!await get('甲')); assert.equal(await at('乙'), 3);
    await st.setTitle('free', ''); play(5); assert.equal(await st.use(await get('留念')), '沒取名的自由'); assert.equal(await at('沒取名的自由'), 5); assert.equal(now(), 20);
  } finally { for (const k in had) if (had[k] === undefined) delete g[k]; else g[k] = had[k]; }
});
test('海平面上的日照不會算出無效值', async () => { const { ATMO_GLSL } = await import('../src/render/atmosphere.ts'); assert.ok(!/1\.-\(RP\*RP\)/.test(ATMO_GLSL)); assert.match(ATMO_GLSL, /h=max\(l-RP,1e-4\)/); });
