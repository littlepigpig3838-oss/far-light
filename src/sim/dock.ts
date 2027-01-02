import { Quaternion, Vector3 } from 'three';
import {partFuelPolicy} from './equipment-plan.ts';
import { clone, type Design, type End, type Inst, type Node } from './design.ts';
import { Vessel } from './vessel.ts';
/** 對接：兩艘船的對接口靠近、吸附，最後合成一艘。合成後每個零件都記住絕對位置，不再靠設計樹推算 */
export interface Face { i: Inst; end: End; size: number }
/** 還空著、可以接的對接面 */
export function faces(v: Vessel): Face[] { const o: Face[] = [], on = (x: Inst | null) => !!x && v.on(x); for (const i of v.aero.insts) if (i.def.dock && !v.aero.covered.has(i.k)) { if (!on(i.topBy)) o.push({ i, end: 'top', size: i.def.dock }); if (!on(i.botBy)) o.push({ i, end: 'bottom', size: i.def.dock }); } return o; }
const local = (f: Face) => new Vector3(0, f.end === 'top' ? f.i.def.h : 0, 0).applyQuaternion(f.i.q).add(new Vector3(f.i.x, f.i.y, f.i.z)), dirL = (f: Face) => f.i.ax.clone().multiplyScalar(f.end === 'top' ? 1 : -1);
/** 對接面在慣性座標的位置與朝向 */
export const faceAt = (v: Vessel, f: Face) => ({ p: local(f).sub(v.com).applyQuaternion(v.q).add(v.r), d: dirL(f).applyQuaternion(v.q) });
export interface Pair { a: Face; b: Face; /** 我方對接面到對方對接面 */ gap: Vector3; dist: number; /** 還差多少角度 */ ang: number; /** 橫向偏移 */ side: number; /** 我方看對方對接面的朝向 */ db: Vector3; da: Vector3 }
/** 兩艘船最適合對接的一對對接口 */
export function pair(a: Vessel, b: Vessel): Pair | null {
  let best: Pair | null = null, s = 1e18; const FB = faces(b).map(f => ({ f, ...faceAt(b, f) }));
  for (const fa of faces(a)) { const A = faceAt(a, fa); for (const B of FB) { if (B.f.size !== fa.size && !B.f.i.def.uni && !fa.i.def.uni) continue; const gap = B.p.clone().sub(A.p), dist = gap.length(), ang = Math.acos(Math.min(1, Math.max(-1, -A.d.dot(B.d)))), k = dist * (1 + ang * .4) + (gap.dot(B.d) > 0 ? dist * .8 : 0); if (k < s) { s = k; best = { a: fa, b: B.f, gap, dist, ang, side: gap.clone().addScaledVector(B.d, -gap.dot(B.d)).length(), db: B.d, da: A.d }; } } }
  return best;
}
/** 每幀呼叫：靠近時互相吸引、對正；夠近就回傳要合體的那一對 */
export function magnet(a: Vessel, b: Vessel, dt: number): Pair | null {
  if (a.body !== b.body || a.phase !== 'fly' || b.phase !== 'fly' || Math.abs(a.t - b.t) > .5 || a.r.distanceToSquared(b.r) > 1e4) return null; const p = pair(a, b); if (!p) return null;
  if (a.shy || b.shy) { if (p.dist > 4) a.shy = b.shy = false; else return null; } if (p.dist > 2.6 || p.ang > .7) return null;
  const vr = b.v.clone().sub(a.v), sp = vr.length(); if (p.dist < .3 && p.ang < .2) { if (sp < 1.6) return p; const n = p.gap.clone().normalize(), c = vr.dot(n); if (c < 0) { const M = a.mass + b.mass; a.v.addScaledVector(n, 1.3 * c * b.mass / M); b.v.addScaledVector(n, -1.3 * c * a.mass / M); } return null; }
  const M = a.mass + b.mass, f = p.gap.clone().multiplyScalar(.35).addScaledVector(vr, .9); if (f.length() > .5) f.setLength(.5); a.v.addScaledVector(f, dt * b.mass / M); b.v.addScaledVector(f, -dt * a.mass / M);
  if (p.ang > .002) { const ax = p.da.clone().cross(p.db.clone().negate()); if (ax.lengthSq() > 1e-12) { ax.normalize(); const st = Math.min(p.ang, dt * .22); a.q.premultiply(new Quaternion().setFromAxisAngle(ax, st * b.mass / M)); b.q.premultiply(new Quaternion().setFromAxisAngle(ax, -st * a.mass / M)); a.setSas(a.sas === 'off' ? 'off' : 'hold'); } } return null;
}
/** 兩艘船的關係：剛分離時外殼還疊在一起，先不算碰撞，分開過一次才開始算 */
const met = new WeakMap<Vessel, WeakMap<Vessel, boolean>>();
interface Ball { i: Inst; p: Vector3; r: number }
const balls = (v: Vessel): Ball[] => { const o: Ball[] = []; for (const i of v.aero.insts) { if (v.aero.covered.has(i.k) || i.def.solidless) continue; const r = i.def.box ? Math.min(...i.def.box) : Math.max(i.r0, i.r1) * .94, h = i.def.h, n = Math.max(1, Math.min(6, Math.ceil(h / (1.4 * r)))); if (r < .04) continue; for (let k = 0; k < n; k++) { const y = n === 1 ? h / 2 : Math.min(r, h / 2) + (h - 2 * Math.min(r, h / 2)) * k / (n - 1); o.push({ i, r, p: new Vector3(0, y, 0).applyQuaternion(i.q).add(t0.set(i.x, i.y, i.z)).sub(v.com).applyQuaternion(v.q).add(v.r) }); } } return o; };
const t0 = new Vector3();
/** 船身對船身：找疊得最深的一點，用衝量推開；撞太快的零件會爆。回傳撞擊速度 */
export function bump(a: Vessel, b: Vessel): number {
  if (a.body !== b.body || a.phase !== 'fly' || b.phase === 'dead' || b.phase === 'pad' || Math.abs(a.t - b.t) > .5) return 0; const reach = a.agg.size + b.agg.size + 2; if (a.r.distanceToSquared(b.r) > reach * reach) return 0;
  const A = balls(a), B = balls(b); let best: { x: Ball; y: Ball; d: number } | null = null, deep = 0; for (const x of A) for (const y of B) { const R = x.r + y.r, q = x.p.distanceToSquared(y.p); if (q >= R * R) continue; const d = R - Math.sqrt(q); if (d > deep) { deep = d; best = { x, y, d }; } }
  let m = met.get(a); if (!m) met.set(a, m = new WeakMap()); let live = m.get(b) ?? met.get(b)?.get(a); if (live === undefined) live = !best; else if (!best) live = true; m.set(b, live); let mb = met.get(b); if (!mb) met.set(b, mb = new WeakMap()); mb.set(a, live); if (!best || !live) return 0;
  const { x, y } = best; if (x.i.def.dock && y.i.def.dock && (x.i.def.dock === y.i.def.dock || x.i.def.uni || y.i.def.uni)) { const p = pair(a, b); if (p && p.ang < .5 && p.side < .6) return 0; }
  const n = x.p.clone().sub(y.p).normalize(), c = y.p.clone().addScaledVector(n, y.r - deep / 2), fixed = b.phase !== 'fly', at = (v: Vessel) => { const r = c.clone().sub(v.r), iq = v.q.clone().invert(); return { r, iq, v: v.v.clone().add(v.w.clone().applyQuaternion(v.q).cross(r)) }; }, pa = at(a), pb = at(b), rv = pa.v.clone().sub(pb.v), vn = rv.dot(n);
  const K = (v: Vessel, p: typeof pa, d: Vector3) => { const l = p.r.clone().cross(d).applyQuaternion(p.iq); return 1 / v.mass + l.dot(v.mul(v.Ji, l.clone())); }, ma = fixed ? 1 : b.mass / (a.mass + b.mass); a.r.addScaledVector(n, deep * ma); if (!fixed) b.r.addScaledVector(n, -deep * (1 - ma)); if (vn >= 0) return 0;
  const imp = (d: Vector3, j: number) => { for (const [v, p, s] of fixed ? [[a, pa, 1]] as const : [[a, pa, 1], [b, pb, -1]] as const) { v.v.addScaledVector(d, s * j / v.mass); const l = p.r.clone().cross(d).multiplyScalar(s * j).applyQuaternion(p.iq); v.w.add(v.mul(v.Ji, l)); } }, kn = K(a, pa, n) + (fixed ? 0 : K(b, pb, n)), j = -(1 + (vn < -1 ? .18 : 0)) * vn / kn; imp(n, j);
  const tv = rv.addScaledVector(n, -vn), ts = tv.length(); if (ts > .01) { tv.divideScalar(ts); imp(tv, -Math.min(j * .4, ts / (K(a, pa, tv) + (fixed ? 0 : K(b, pb, tv))))); }
  const sp = -vn; for (const [v, i] of [[a, x.i], [b, y.i]] as const) if (sp > (i.def.tol ?? 6)) { if (i === v.cmd) v.die('crash', `以 ${sp.toFixed(0)} m/s 撞上另一艘船。靠近時先把相對速度降到每秒幾公尺以下。`); else if (v.phase === 'fly') v.lose([i], true, ''); } return sp;
}
/** 吊索：放到全長後像真的鋼索，只拉不推。回傳目前拉力（牛頓） */
export function haul(a: Vessel, dt: number): number {
  const L = a.rope; if (!L) return 0; const b = L.to; if (a.phase === 'dead' || b.phase === 'dead' || a.body !== b.body) { a.rope = null; return 0; } if (L.by !== undefined && !a.aero.insts.some(i => i.u === L.by)) { a.rope = null; a.events.push('cut'); return 0; }   /* 掛點的零件毀了，繩子也跟著掉 */ L.len = Math.min(L.max, L.len + 1.6 * dt);
  const at = (v: Vessel, p: Vector3) => { const r = p.clone().sub(v.com).applyQuaternion(v.q), iq = v.q.clone().invert(); return { r, iq, p: v.r.clone().add(r), v: v.v.clone().add(v.w.clone().applyQuaternion(v.q).cross(r)) }; }, A = at(a, L.mine), B = at(b, L.his), n = A.p.clone().sub(B.p), D = n.length(); if (D < L.len || D < 1e-6) return 0; if (D > L.max + 25) { a.rope = null; a.events.push('cut'); return 0; } n.divideScalar(D);
  const hung = b.phase !== 'fly', pull = -(A.v.clone().sub(B.v).dot(n) + Math.min(1, (D - L.len) * 1.2)), K = (v: Vessel, q: typeof A) => { const l = q.r.clone().cross(n).applyQuaternion(q.iq); return 1 / v.mass + l.dot(v.mul(v.Ji, l.clone())); }, ka = K(a, A), kb = K(b, B); let j = pull / (ka + (hung ? 0 : kb)); if (j >= 0) return 0;
  if (hung && -j / dt > b.mass * b.body.g * 1.02) { b.phase = 'fly'; b.still = b.still0 = 0; b.airborne = 0; j = pull / (ka + kb); /* 離地了就不再是固定點，照兩邊的質量重算 */ } for (const [v, q, s] of [[a, A, 1], [b, B, -1]] as const) { if (v.phase !== 'fly') continue; v.v.addScaledVector(n, s * j / v.mass); v.w.add(v.mul(v.Ji, q.r.clone().cross(n).multiplyScalar(s * j).applyQuaternion(q.iq))).multiplyScalar(1 - Math.min(.3, .5 * dt)); } return -j / dt;
}
/** 把一艘船現存的零件攤平成記住絕對位置的節點。T 把它的船體座標轉到新船 */
function bake(v: Vessel, Tq: Quaternion, Tp: Vector3, d: Design, map: Map<number, number>, by: Map<number, number[]>): Node[] {
  const live = v.aero.insts, set = new Set(live), nodes = new Map<Inst, Node>(), roots: Node[] = [];
  for (const i of live) { const q = Tq.clone().multiply(i.q), p = new Vector3(i.x, i.y, i.z).applyQuaternion(Tq).add(Tp), n: Node = { u: d.next++, p: i.def.id, at: 'fix', fix: { p: p.toArray(), q: q.toArray(), r0: i.r0, r1: i.r1, e: 'side', f: 'side' }, kids: [] }; if (i.node.fl !== undefined) n.fl = i.node.fl; if (i.node.tl !== undefined) n.tl = i.node.tl; if (i.node.rec === false) n.rec = false; if (i.node.nm) n.nm = i.node.nm; nodes.set(i, n); map.set(i.k, n.u); by.set(i.u, [...(by.get(i.u) ?? []), n.u]); }
  for (const i of live) { const n = nodes.get(i)!, P = i.parent; if (P && set.has(P)) { n.fix!.e = P.topBy === i ? 'top' : P.botBy === i ? 'bottom' : 'side'; n.fix!.f = i.topBy === P ? 'top' : i.botBy === P ? 'bottom' : 'side'; if (v.L.groups[i.group].kind === 'dock' && i.group !== P.group) n.fix!.g = true; nodes.get(P)!.kids.push(n); } else roots.push(n); }
  return roots;
}
/** 換成以某個零件為根的樹：對方要從對接口那一端長出來 */
function reroot(roots: Node[], u: number): Node {
  const path: Node[] = [], seek = (n: Node): boolean => { if (n.u === u || n.kids.some(seek)) { path.unshift(n); return true; } return false; }; const top = roots.find(seek)!;
  // path 由根到目標；把沿路的父子關係反過來
  for (let k = 0; k < path.length - 1; k++) { const P = path[k], C = path[k + 1]; P.kids = P.kids.filter(x => x !== C); }
  const old = path.map(n => ({ e: n.fix!.e, f: n.fix!.f, g: n.fix!.g })); for (let k = path.length - 1; k > 0; k--) { const P = path[k - 1]; path[k].kids.push(P); P.fix!.e = old[k].f; P.fix!.f = old[k].e; P.fix!.g = old[k].g; } delete path[path.length - 1].fix!.g;
  const T = path[path.length - 1]; for (const r of roots) if (r !== top) T.kids.push(r); return T;
}
/** 合體：以 a 為主，回傳新的一艘船 */
export function join(a: Vessel, b: Vessel, p: Pair, name = a.design.name, na = a.design.name, nb = b.design.name): Vessel {
  const d: Design = { name, root: null, stages: [], auto: false, next: 1 }, ma = new Map<number, number>(), mb = new Map<number, number>(), ua = new Map<number, number[]>(), ub = new Map<number, number[]>();
  // b 的船體座標 → a 的船體座標：對接面貼齊、方向相反，滾轉角保持現狀
  const q = a.q.clone().invert().multiply(b.q), want = dirL(p.a).negate(); q.premultiply(new Quaternion().setFromUnitVectors(dirL(p.b).applyQuaternion(q).normalize(), want)); const off = local(p.a).sub(local(p.b).applyQuaternion(q));
  const A = bake(a, new Quaternion(), new Vector3(), d, ma, ua), root = A.find(n => n.u === ma.get(a.cmd.k)) ?? A[0]; for (const x of A) if (x !== root) root.kids.push(x);
  // 指揮核心不一定是樹根，統一以它為根，找起來才穩定
  const base = root.u === ma.get(a.cmd.k) ? root : reroot([root], ma.get(a.cmd.k)!), B = reroot(bake(b, q, off, d, mb, ub), mb.get(p.b.i.k)!); B.fix!.e = p.a.end; B.fix!.f = p.b.end; B.fix!.g = true;
  let port: Node | null = null; const seek = (n: Node) => { if (n.u === ma.get(p.a.i.k)) port = n; else n.kids.forEach(seek); }; seek(base); port!.kids.push(B); delete base.fix!.g; base.at = 'root'; d.root = base;
  const st = (v: Vessel, m: Map<number, number[]>) => v.stages.slice(v.stage).map(x => x.flatMap(u => m.get(u) ?? [])).filter(x => x.length), lit = (v: Vessel, m: Map<number, number[]>) => [...v.lit].flatMap(u => m.get(u) ?? []);
  const litB = lit(b, ub); d.stages = [...st(a, ua), ...(litB.length ? [litB] : []), ...st(b, ub)];
  const v = new Vessel(d), keep = a.snap(); for (const k of ['fieldFuelPlans','fieldLoads','fieldLoadVersion','stagesNow', 'attached', 'gone', 'temp', 'fuel', 'cap', 'solid', 'lit', 'chutes', 'open', 'com', 'mass', 'node', 'expo', 'stage', 'drogue', 'pump', 'site', 'It', 'Ir', 'J', 'Ji']) delete keep[k]; v.restore(keep);
  v.fieldFuelPlans={};v.fuel = v.cap.map(() => 0); for (const [s, m] of [[a, ma], [b, mb]] as const) for (const i of s.aero.insts) { const n = v.L.insts.find(x => x.u === m.get(i.k))!; v.temp[n.k] = s.temp[i.k];const fp=partFuelPolicy(s,i.k);if(fp)v.fieldFuelPlans[n.k]={...fp}; if(s.fieldLoads[i.k])v.fieldLoads[n.k]=structuredClone(s.fieldLoads[i.k]); if (i.def.fuel) i.def.solid ? v.solid.set(n.u, s.solid.get(i.u)!) : v.fuel[n.group] += i.def.fuel * (s.fuel[i.group] / (s.cap[i.group] || 1)); if (s.open.has(i.u)) v.open.add(n.u); if (s.chutes.has(i.u)) v.chutes.add(n.u); }
  v.lit = new Set(lit(a, ua)); v.ignited = v.lit.size > 0; const co = a.com.clone(), M = a.mass + b.mass; v.capE = v.capM = 0; const E = a.charge + b.charge, Mo = a.mono + b.mono; v.charge = E; v.mono = Mo; v.refresh(); v.charge = E; v.mono = Mo;
  v.v.copy(a.v).multiplyScalar(a.mass / M).addScaledVector(b.v, b.mass / M); v.r.copy(a.r).add(v.com.clone().sub(co).applyQuaternion(a.q)); v.w.multiplyScalar(.2); v.throttle = 0; v.rcsOn = false; v.trans.set(0, 0, 0); v.setSas('hold'); for (const f of b.feats) v.feats.add(f); v.tags = new Map(); for (const [q, m, n] of [[a, ua, na], [b, ub, nb]] as const) { let any = false; for (const i of q.aero.insts) { const t = q.tags.get(i.u), u = m.get(i.u)?.[0]; if (t && u !== undefined) { v.tags.set(u, t); any = true; } } if (!any) v.tags.set(m.get(q.cmd.u)![0], n); } if (a.aboard && b.aboard) v.board([...a.aboard, ...b.aboard]); else if ((a.aboard?.length ?? 0) + (b.aboard?.length ?? 0) || (a.aboard ? !b.crew : b.aboard ? !a.crew : false)) v.board([...a.aboard ?? [], ...b.aboard ?? []]); else v.aboard = null; v.guests = a.guests + b.guests; v.spare = a.spare + b.spare; v.fired = a.fired + b.fired; v.data = [...a.data, ...b.data.filter(x => !a.data.some(y => y.key === x.key))]; v.food = a.food + b.food; v.stay = Math.max(a.stay, b.stay); v.work = Math.max(a.work, b.work); v.foodT = Math.max(a.foodT, b.foodT); if (a.food >= 20 && b.larder() && b.crew || b.food >= 20 && a.larder() && a.crew) v.feats.add('resupply'); v.samples = [...a.samples, ...b.samples]; v.light = a.light > 0 ? a.light : b.light || a.light; if ((['packed', 'gone'] as string[]).includes(v.chute) && ['armed', 'open', 'down'].includes(b.chute)) { v.chute = b.chute; v.chuteFill = b.chuteFill; v.chuteT = b.chuteT; } if (v.chute === 'gone' && v.aero.insts.some(i => i.def.chute && !(a.chute === 'gone' && a.aero.insts.some(x => ma.get(x.k) === i.u)))) v.chute = 'packed';   /* 對方帶來的傘還沒用過 */ v.feats.add('dock'); v.phase = 'fly'; v.refresh(); return v;
}
export { clone };
