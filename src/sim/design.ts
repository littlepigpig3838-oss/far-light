import { Quaternion, Vector3 } from 'three';
import { LEG, PART, PARTS, staged, type PartDef } from './parts.ts'; import { WAS_AUTO } from './sizes.ts';

/** 設計樹：根是指揮艙。side 節點的 n 是對稱份數，整個子樹會一起複製。 */
export type At = 'root' | 'top' | 'bottom' | 'side' | 'fix';
/** 對接後的零件：直接記住位置、姿態，以及和父件哪一端相接。g 表示從這裡可以分開 */
export interface Fix { p: number[]; q: number[]; r0: number; r1: number; e: 'top' | 'bottom' | 'side'; f: 'top' | 'bottom' | 'side'; g?: boolean }
export interface Node { u: number; p: string; at: At; y?: number; a?: number; n?: number; /** 左右鏡像：另一份連同掛在上面的零件一起翻面 */ mir?: boolean; /** 燃料裝填與推力限制，0～1，預設全滿 */ fl?: number; tl?: number; /** 裝在推進節的核心上：false 表示這一節不回收，燃料用到底 */ rec?: boolean; /** 相對於預設方向的旋轉（四元數） */ rot?: number[]; fix?: Fix; /** 載具廠做好的那一台，記住它的名字 */ nm?: string; kids: Node[] }
export interface Design { /** 固定編號、第幾版、當成哪類任務的常用船、確認過的版次 */ id?: string; rev?: number; role?: import('./series.ts').Role; okRev?: number; name: string; root: Node | null; stages: number[][]; auto: boolean; next: number; /** 根零件不是指揮艙時，記住飛行以哪個指揮艙為主 */ core?: number; /** 零件已經是固定尺寸 */ sz?: number }
export interface Inst {
  k: number; u: number; def: PartDef; node: Node; r0: number; r1: number; group: number; parent: Inst | null;
  /** 零件自己底部中心的位置、姿態、軸向與質心（船體座標） */
  x: number; y: number; z: number; q: Quaternion; ax: Vector3; c: Vector3;
  /** 頂、底接點上接著誰，以及被遮住的半徑 */
  topBy: Inst | null; botBy: Inst | null; topR: number; botR: number;
}
export interface Group { id: number; u: number; kind: 'root' | 'stack' | 'radial' | 'dock'; parent: number; uids: number[] }
export interface Layout { insts: Inst[]; groups: Group[]; minY: number; maxY: number; width: number }

export const newDesign = (name = '未命名'): Design => ({ name, root: null, stages: [], auto: true, next: 1, sz: 1 });
export const clone = <T>(x: T): T => JSON.parse(JSON.stringify(x));
export function walk(n: Node | null, f: (n: Node, parent: Node | null) => void, parent: Node | null = null) { if (!n) return; f(n, parent); for (const k of n.kids) walk(k, f, n); }
export function find(d: Design, u: number) { let r: { node: Node; parent: Node | null } | null = null; walk(d.root, (node, parent) => { if (node.u === u) r = { node, parent }; }); return r as { node: Node; parent: Node | null } | null; }
const YY = new Vector3(0, 1, 0), t = new Vector3();
export const rotOf = (n: Node, out = new Quaternion()) => n.rot ? out.fromArray(n.rot) : out.identity();
export type End = 'top' | 'bottom'; export const other = (e: End): End => e === 'top' ? 'bottom' : 'top';
/** 用自己的哪一端接上去：看旋轉後哪一端朝向父件 */
export function endOf(at: At, rot?: number[]): End { const up = rot ? t.copy(YY).applyQuaternion(new Quaternion().fromArray(rot)).y > -1e-4 : true; return at === 'top' ? (up ? 'bottom' : 'top') : (up ? 'top' : 'bottom'); }
/** 側掛件轉到這個角度時，中心要離表面多遠才剛好貼住 */
export function sideR(c: PartDef, R: Quaternion) { if (c.fin || c.leg || c.roll || c.cat === 'util') return 0; const z = t.copy(YY).applyQuaternion(R).z; return Math.abs(z) * c.h / 2 + Math.max(c.r0, c.r1) * Math.sqrt(Math.max(0, 1 - z * z)); }
/** 方形零件的表面：從中心朝角度 a 走多遠、那一面的法線朝哪 */
export const boxAt = (b: [number, number], a: number) => { const s = Math.abs(Math.sin(a)) / b[0], c = Math.abs(Math.cos(a)) / b[1]; return { s: 1 / Math.max(s, c), f: s > c ? Math.sign(Math.sin(a)) * Math.PI / 2 : Math.cos(a) > 0 ? 0 : Math.PI }; };
/** 對稱複製的角度。輪子左右鏡射，車子才開得直 */
export const spread = (c: PartDef, a: number, m: number, mir = false) => mir && m === 2 ? [a, -a] : c.roll && m === 4 ? [a, -a, Math.PI - a, Math.PI + a] : c.roll && m === 2 ? [a, -a] : c.roll && m === 6 ? [a, -a, Math.PI - a, Math.PI + a, Math.PI / 2, -Math.PI / 2] : Array.from({ length: m }, (_, i) => a + i * 2 * Math.PI / m);
/** 左右翻面後的姿態（以父件的左右為準） */
const flipQ = (q: Quaternion) => new Quaternion(q.x, -q.y, -q.z, q.w);
const skin = (p: Inst, y: number) => p.def.dec === 'radial' ? p.def.depth! - .14 : p.r0 + (p.r1 - p.r0) * Math.min(1, Math.max(0, y / p.def.h));
/** 展開成零件實例（含對稱複製），座標以指揮艙底部中心為原點 */
export function layout(root: Node | null): Layout {
  const insts: Inst[] = [], groups: Group[] = [{ id: 0, u: 0, kind: 'root', parent: -1, uids: [] }], byU = new Map<number, number>();
  /** at：自己的接點（自己的座標）要對到的船體座標位置 */
  const add = (n: Node, parent: Inst | null, at: Vector3, own: Vector3, q: Quaternion, rad: number, flip = false): Inst => {
    const def = PART[n.p], fx = n.fix, r0 = fx ? fx.r0 : def.r0, r1 = fx ? fx.r1 : def.r1; let group = parent?.group ?? 0;
    if (fx?.g || !fx && def.dock && parent?.def.dock && n.at !== 'side') { const g = groups.length; groups.push({ id: g, u: n.u, kind: 'dock', parent: group, uids: [] }); group = g; } else if (def.dec) { let g = byU.get(n.u); if (g === undefined) { g = groups.length; byU.set(n.u, g); groups.push({ id: g, u: n.u, kind: def.dec, parent: group, uids: [] }); } group = g; }
    if (!groups[group].uids.includes(n.u)) groups[group].uids.push(n.u);
    const o = at.clone().sub(own.clone().applyQuaternion(q)), P = (x: number, y: number, z: number) => new Vector3(x, y, z).applyQuaternion(q).add(o);
    const me: Inst = { k: insts.length, u: n.u, def, node: n, r0, r1, group, parent, x: o.x, y: o.y, z: o.z, q, ax: YY.clone().applyQuaternion(q), c: P(0, def.comY ?? def.h / 2, 0), topBy: null, botBy: null, topR: 0, botR: 0 }; insts.push(me);
    for (const k of n.kids) {
      if (k.fix) { const e = k.fix.e, w = k.fix.f, kid = add(k, me, new Vector3(...k.fix.p as [number, number, number]), new Vector3(), new Quaternion().fromArray(k.fix.q), 0), kr = w === 'top' ? kid.r1 : kid.r0, pr = e === 'top' ? r1 : r0; if (e === 'top') { me.topBy = kid; me.topR = kr; } if (e === 'bottom') { me.botBy = kid; me.botR = kr; } if (w === 'top') { kid.topBy = me; kid.topR = pr; } if (w === 'bottom') { kid.botBy = me; kid.botR = pr; } continue; }
      const c = PART[k.p], R = flip ? flipQ(rotOf(k)) : rotOf(k);
      if (k.at === 'side') {
        const m = k.n ?? 1, y = (k.y ?? 0) + c.h / 2, o = sideR(c, R); let j = -1; for (const a0 of spread(c, k.a ?? 0, m, k.mir)) { j++; const a = flip ? -a0 : a0, turn = !!k.mir && m === 2 && j === 1, over = flip !== turn, S = turn ? flipQ(R) : R; let f = a, x, z; if (def.box) { const b = boxAt(def.box, a); f = b.f; x = Math.sin(a) * b.s + Math.sin(f) * o; z = Math.cos(a) * b.s + Math.cos(f) * o; if (c.roll && m >= 4 && j < 4 && Math.cos(f) ** 2 < .5) z = (j < 2 ? 1 : -1) * (Math.cos(k.a ?? 0) >= 0 ? 1 : -1) * Math.max(Math.abs(z), def.box[1] * .62); }   // 前後輪至少拉開，車子才穩
         else { const s = stowed(def, c) ? o + .1 - skin(me, y) : skin(me, y) + o; x = Math.sin(a) * s; z = Math.cos(a) * s; } if (c.roll?.air) f = Math.round(a / (Math.PI / 2)) * Math.PI / 2; else if (c.roll) f = Math.sin(a) >= -1e-9 ? Math.PI / 2 : -Math.PI / 2; add(k, me, P(x, y, z), new Vector3(0, c.h / 2, 0), q.clone().multiply(new Quaternion().setFromAxisAngle(YY, f)).multiply(S), c.r0, over); }
      } else {
        const top = k.at === 'top', by = endOf(k.at, k.rot), pr = top || def.engine ? r1 : r0;      // 引擎下方有東西時，外面會包整流罩
        const kid = add(k, me, P(0, top ? def.h : 0, 0), new Vector3(0, by === 'top' ? c.h : 0, 0), q.clone().multiply(R), pr, flip), kr = by === 'top' ? kid.r1 : kid.r0;
        if (top) { me.topBy = kid; me.topR = kr; } else { me.botBy = kid; me.botR = kr; } if (by === 'top') { kid.topBy = me; kid.topR = pr; } else { kid.botBy = me; kid.botR = pr; }
      }
    }
    return me;
  };
  if (root) root.fix ? add(root, null, new Vector3(...root.fix.p as [number, number, number]), new Vector3(), new Quaternion().fromArray(root.fix.q), 0) : add(root, null, new Vector3(), new Vector3(), rotOf(root), PART[root.p].r0);
  let minY = 0, maxY = 0, width = 0;
  for (const i of insts) for (const p of shape(i)) { minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); width = Math.max(width, Math.hypot(p.x, p.z)); }
  return { insts, groups, minY, maxY, width };
}
/** 零件的外形頂點（船體座標），碰撞和量尺寸都用它。gear：腳架放下 */
export function shape(i: Inst, gear = false): Vector3[] {
  const d = i.def, o: number[][] = [], h = d.h, ring = (r: number, y: number) => { for (let k = 0; k < 6; k++) o.push([Math.sin(k * Math.PI / 3) * r, y, Math.cos(k * Math.PI / 3) * r]); };
  if (d.bag && gear) { const c = h * .5, z = .65, r = .62; o.push([0, c - r, z], [0, c + r, z], [r, c, z], [-r, c, z], [0, c, z + r], [r * .7, c - r * .7, z], [-r * .7, c - r * .7, z]); }
  else if (d.fin) o.push([0, 0, 0], [0, h, 0], [0, -h * .2, d.depth!], [0, h * .24, d.depth!]);
  else if (d.ladder) o.push([0, 0, d.depth!], [0, h, d.depth!]);
  else if (d.leg) { if (gear) o.push([0, h * .9 - LEG.len * d.leg * Math.cos(LEG.ang), .06 + LEG.len * d.leg * Math.sin(LEG.ang)]); else o.push([0, 0, .1], [0, h, .1]); }
  else if (d.roll?.air) { const w = d.roll, y = h / 2; if (gear) for (let k = 0; k < 8; k++) o.push([0, y + Math.sin(k * Math.PI / 4) * w.r, w.off + Math.cos(k * Math.PI / 4) * w.r]); else o.push([0, 0, .05], [0, h, .05]); }
  else if (d.roll) { const w = d.roll; for (let k = 0; k < 8; k++) o.push([Math.sin(k * Math.PI / 4) * w.r, h / 2 - .1 * w.r / .25 + Math.cos(k * Math.PI / 4) * w.r, w.off]); }
  else if (d.box) { for (const x of [-1, 1]) for (const z of [-1, 1]) o.push([x * d.box[0], 0, z * d.box[1]], [x * d.box[0], h, z * d.box[1]]); }
  else if (d.cat === 'util' && d.side && d.depth && (i.node.fix ? i.node.fix.e : i.node.at) === 'side') o.push([0, 0, d.depth!], [0, h, d.depth!]);
  else if (d.id === 'pod') { ring(1, .13); ring(.44, h); o.push([0, 0, 0]); } else if (d.dec === 'radial') o.push([0, 0, .1], [0, h, .1]); else { ring(i.r0, 0); ring(i.r1, h); }
  return o.map(p => new Vector3(...p as [number, number, number]).applyQuaternion(i.q).add(new Vector3(i.x, i.y, i.z)));
}
/** 自動分節：最外側的先點火，燒完先丟；側掛助推器和核心一起點火 */
export function autoStages(d0: Design): number[][] {
  const d = flight(d0), L = layout(d.root), out: number[][] = [], kids = (g: number, k: string) => L.groups.filter(x => x.parent === g && x.kind === k), eng = (g: number) => L.groups[g].uids.filter(u => { const p = PART[find(d, u)!.node.p]; return p.engine && !p.esc; });
  /** 這一組裡有指揮核心，就是要投放的載具，不是用完就丟的推進節 */
  const pods = new Set(L.insts.filter(i => i.node.nm && i.group && L.insts.some(x => x.group === i.group && x.def.command)).map(i => i.group)), load = (g: number) => { let T = 0, m = 0, c = false; for (const i of L.insts) { if (i.group !== g) continue; const p = i.def; T += p.engine?.thrust ?? 0; m += p.mass + (p.fuel ?? 0); if (p.command) c = true; } return c && (pods.has(g) || T < m * 11); };   // 推得動自己的是推進節（可以回收），不是貨物
  const run = (g: number) => {
    const st = kids(g, 'stack'), all = kids(g, 'radial'), rad = all.filter(x => !load(x.id)), drop: number[] = [], cargo: number[] = [], side: number[] = [];
    const own: number[] = []; for (const c of st) { if (pods.has(c.id)) { cargo.push(c.u); own.push(c.id); } else { run(c.id); if (load(c.id)) { cargo.push(c.u); own.push(-1); } else drop.push(c.u); } } for (const c of rad) { for (const s of kids(c.id, 'stack')) { run(s.id); drop.push(s.u); } for (const n of kids(c.id, 'radial')) { run(n.id); (load(n.id) ? side : drop).push(n.u); } }
    const fire = [...drop, ...eng(g), ...rad.flatMap(c => eng(c.id))]; if (fire.length) out.push(fire); for (const u of side) out.push([u]); for (const c of rad) out.push([c.u]);
    cargo.forEach((u, k) => { out.push([u]); if (own[k] >= 0) run(own[k]); });   /* 載具廠的載具：自己的引擎，放出去以後才點 */ for (const c of all) if (load(c.id)) { out.push([c.u]); run(c.id); }
  };
  if (d.root) run(0); for (const g of L.groups) if (g.kind === 'dock') run(g.id);   // 對接著的另一艘排在後面
  // 整流罩自成一節，排在第一次拋掉推進節之後
  const fr: number[] = []; walk(d.root, n => { if (PART[n.p].fair) fr.push(n.u); }); if (fr.length) { const i = out.findIndex((x, k) => k > 0 && x.some(u => PART[find(d, u)!.node.p].engine)); out.splice(i > 0 ? i + 1 : 1, 0, fr); }
  const ch: number[] = []; walk(d.root, n => { if (PART[n.p].chute || PART[n.p].drogue) ch.push(n.u); }); if (ch.length) out.push(ch); return out;
}
const BIG: Record<string, string> = { mono: 'monoL', bat: 'batL' };   // 目錄裡原本就有的 3 m 版本
/** 舊設計的「自動配合直徑」零件，換成最接近的固定尺寸；飛行中的船照原本的半徑挑 */
export function fit(d: Design, force = false): Design {
  if (!d.root || d.sz && !force) return d; const go = (n: Node, rad: number) => { if (WAS_AUTO.includes(n.p)) { const base = n.p, w = n.fix?.r0 ?? rad; let b = 1e9; for (const p of PARTS) if (p.id === base || p.like === base && !p.k || p.id === BIG[base]) { const e = Math.abs(p.r0 - w); if (e < b - 1e-6) { b = e; n.p = p.id; } } } const q = PART[n.p]; for (const k of n.kids) go(k, k.at === 'side' ? PART[k.p]?.r0 ?? .5 : k.at === 'top' || q.engine ? q.r1 : q.r0); };
  go(d.root, PART[d.root.p]?.r0 ?? .5); d.sz = 1; tidy(d); return d;
}
/** 噴口被堵住的引擎：下面直接接著不會脫離的零件，永遠點不著 */
export function clogs(d: Design): { e: Inst; by: Inst }[] { return d.root ? layout(d.root).insts.filter(i => i.def.engine && !i.def.esc && i.botBy && !i.botBy.def.dec).map(e => ({ e, by: e.botBy! })) : []; }
/** 在堵住的引擎和下面的零件之間放一個分離環；ok 判斷這個零件能不能用。回傳放了幾個 */
export function unclog(d: Design, ok: (id: string) => boolean = () => true): number {
  let n = 0; const seen = new Set<number>(); for (const { e, by } of clogs(d)) {
    if (seen.has(e.u)) continue; seen.add(e.u); const c = e.node.kids.find(k => k.u === by.u && !k.fix), w = by.topBy === e ? by.r1 : by.r0, p = PARTS.filter(q => (q.id === 'dec' || q.like === 'dec' && !q.k) && ok(q.id)).sort((a, b) => Math.abs(a.r0 - w) - Math.abs(b.r0 - w))[0]; if (!c || !p || c.at === 'side') continue;
    const k: Node = { u: d.next++, p: p.id, at: c.at, kids: [c] }; c.at = 'bottom'; if (k.at !== 'bottom') c.at = k.at; e.node.kids[e.node.kids.indexOf(c)] = k; n++;
  } if (n) { d.auto = true; tidy(d); } return n;
}
/** 編輯後整理分節清單：移除不存在的、補上新的 */
export function tidy(d: Design) {
  if (d.auto) { d.stages = autoStages(d); return; }
  const live = new Set<number>(); walk(d.root, n => { const p = PART[n.p]; if (staged(p)) live.add(n.u); });
  d.stages = d.stages.map(s => s.filter(u => live.has(u))); const have = new Set(d.stages.flat()), auto = autoStages(d);
  for (const u of live) if (!have.has(u)) { const i = auto.findIndex(s => s.includes(u)), mate = auto[i]?.find(x => have.has(x)), at = mate === undefined ? -1 : d.stages.findIndex(s => s.includes(mate)); if (at >= 0) d.stages[at].push(u); else d.stages.splice(i < 0 ? d.stages.length : Math.min(i, d.stages.length), 0, [u]); have.add(u); }
}
/** 整流罩包住哪些零件，以及罩子的半徑與高度（以罩座為準） */
export function shroud(L: Layout, i: Inst, on: (x: Inst) => boolean = () => true) {
  const head = i.parent && i.parent === i.topBy ? null : i.topBy, below = (x: Inst | null) => { for (; x; x = x.parent) if (x === i) return true; return false; }, inside = (x: Inst) => { for (let y: Inst | null = x; y; y = y.parent) if (y === head) return true; return false; };
  const list = L.insts.filter(x => x !== i && on(x) && (head ? inside(x) : !!i.topBy && !below(x))); if (!list.length) return null; const inv = i.q.clone().invert(), o = new Vector3(i.x, i.y, i.z); let R = i.r1, H = 1;
  for (const x of list) for (const p of shape(x)) { p.sub(o).applyQuaternion(inv); if (p.y < i.def.h) continue; R = Math.max(R, Math.hypot(p.x, p.z) + .12); H = Math.max(H, p.y); } return { list, R, H: H + R * .75 };
}
/** 從根走到這個零件的路 */
function path(root: Node, u: number): Node[] | null { if (root.u === u) return [root]; for (const k of root.kids) { const p = path(k, u); if (p) return [root, ...p]; } return null; }
/** 換一個零件當根：把沿路的上下關係反過來，每個零件的位置與方向都不變。側掛的零件沒有主軸接點，不能當根 */
export function reroot(root0: Node, u: number): Node | null {
  const root = clone(root0), P = path(root, u); if (!P || root.fix || P.slice(1).some(n => n.fix || n.at === 'side')) return null; const Q = rotOf(root), link = P.slice(1).map((c, i) => ({ p: P[i], c, by: endOf(c.at, c.rot), back: rotOf(c).invert() }));
  const put = (n: Node, q: Quaternion) => { if (Math.abs(q.w) > .99999) delete n.rot; else n.rot = q.toArray().map(x => Math.abs(x) < 1e-9 ? 0 : +x.toFixed(9)); };
  for (const { c } of link) Q.multiply(rotOf(c)); for (const { p, c, by, back } of link) { p.kids.splice(p.kids.indexOf(c), 1); c.kids.push(p); p.at = by; put(p, back); }
  const n = P[P.length - 1]; n.at = 'root'; put(n, Q); return n;
}
/** 飛行時以誰為主：根是指揮艙就是它，否則沿主軸找原本的那一個 */
export function coreOf(d: Design): number { if (!d.root || PART[d.root.p].command) return d.root?.u ?? 0; const c: number[] = [], go = (n: Node) => { if (PART[n.p].command) c.push(n.u); for (const k of n.kids) if (k.at === 'top' || k.at === 'bottom') go(k); }; go(d.root); return c.includes(d.core!) ? d.core! : c[0] ?? d.root.u; }
/** 換根。分離後跟著誰走仍由指揮艙決定 */
export function setRoot(d: Design, u: number): boolean { if (!d.root) return false; const was = coreOf(d), r = reroot(d.root, u); if (!r) return false; d.root = r; if (PART[r.p].command) delete d.core; else d.core = was; return true; }
/** 飛行用的設計：根一定是指揮艙，分離時才不會跟錯船 */
export function flight(d: Design): Design { const c = coreOf(d); if (!d.root || c === d.root.u) return d; const r = reroot(d.root, c); return r ? { ...d, root: r } : d; }
export function reid(d: Design, n: Node): Node { const c = clone(n); walk(c, k => { k.u = d.next++; }); return c; }

// ——— 內建設計 ———
/** 裝在貨艙上的東西放在艙裡：固定在背面的內壁，朝艙門那一側；腳架、翼面、輪子、引擎這些還是裝在外面 */
export const stowed = (p: PartDef, c: PartDef) => !!p.bay && !c.leg && !c.fin && !c.roll && !c.engine && !c.rcs && !c.sun && !c.id.startsWith('ladder');
export interface Side { p: string; y?: number; a?: number; n?: number; mir?: boolean; up?: string[]; down?: Item[]; sides?: Side[] }
export type Item = string | [string, ...Side[]];
/** 由上往下列出零件，陣列的後續元素是側掛物 */
/** 粗箭體的大引擎推力很足，太猛會在低空燒壞船身，也不好降落：範例先調小 */
const LIMIT: Record<string, number> = { crys: .3, crys3: .4, toro4: .45, toro: .45, polar: .6, quad: .45 };
export function soft(d: Design): Design { walk(d.root, n => { const t = LIMIT[n.p]; if (t) n.tl = t; }); return d; }
export function make(name: string, up: Item[], down: Item[]): Design {
  const d = newDesign(name), nd = (p: string, at: At): Node => ({ u: d.next++, p, at, kids: [] });
  const side = (par: Node, q: Side) => { const c = nd(q.p, 'side'); c.y = q.y ?? 0; c.a = q.a ?? 0; c.n = q.n ?? 1; if (q.mir) c.mir = true; par.kids.push(c); q.sides?.forEach(k => side(c, k)); chain(c, 'top', q.up ?? []); chain(c, 'bottom', q.down ?? []); };
  const chain = (from: Node, at: At, items: Item[]) => { let cur = from; for (const it of items) { const [p, ...sd] = typeof it === 'string' ? [it] : it, n = nd(p as string, at); cur.kids.push(n); for (const q of sd) side(n, q as Side); cur = n; } };
  const [rootItem, ...rest] = down; const [rp, ...rs] = typeof rootItem === 'string' ? [rootItem] : rootItem; d.root = nd(rp as string, 'root'); for (const q of rs) side(d.root, q as Side); chain(d.root, 'top', up); chain(d.root, 'bottom', rest); return fit(d, true);
}
const Q = Math.PI / 4, fins: Side = { p: 'fin', a: Q, n: 4 }, W4: Side = { p: 'roll1', y: -.12, a: Math.PI / 6, n: 4 };
const boxy: Side[] = [W4, { p: 'panelS', y: -.15, a: Math.PI }, { p: 'arm', y: 0, a: 0 }, { p: 'lamp', y: .1, a: .4 }, { p: 'antS', y: .2, a: 2.8 }, { p: 'temp', y: 0, a: -.45 }];
/** 生涯模式開局就造得出來的探空火箭 */
export const STARTER: Design[] = [
  make('晨霧', ['balloon'], [['probe', { p: 'temp', y: 0, a: 0, n: 1 }, { p: 'baro', y: 0, a: Math.PI / 2, n: 1 }, { p: 'chuteR', y: 0, a: Q, n: 2 }]]),
  make('小哨兵', ['noseS'], [['probe', { p: 'temp', y: 0, a: 0, n: 1 }, { p: 'chuteR', y: 0, a: Q, n: 2 }], 'dec', ['srbS', { p: 'fin', a: Q, n: 4 }]]),
  make('初啼', ['noseS'], [['probe', { p: 'temp', y: 0, a: 0, n: 1 }, { p: 'baro', y: 0, a: Math.PI / 2, n: 1 }, { p: 'chuteR', y: 0, a: Q, n: 2 }], 'dec', ['srbM', { p: 'fin', a: Q, n: 4 }]]),
  make('望潮', ['noseS'], [['probe', { p: 'temp', y: 0, a: 0, n: 1 }, { p: 'goo', y: 0, a: Math.PI / 2, n: 1 }, { p: 'chuteR', y: 0, a: Q, n: 2 }], 'dec', 'tank2', 'tank2', 'tank2', ['tank2', { p: 'fin', a: Q, n: 4 }], 'ember']),
];
walk(STARTER[2].root, n => { if (n.p === 'srbM') n.tl = .3; });   // 推太猛會被低空的空氣擋住
export const SCOUT=make('月光勘探者',[],[['probe',{p:'panelS',y:-.1,a:0,n:2}],['tank1',{p:'twin',y:.15,a:.7854,n:4}],'dec','tank4','tank2','night','dec','tankA','tankL2',['tankL',{p:'fin',a:.7854,n:4}],'atlas'])
export const SAMPLES: Design[] = [
  make('遠方一號', ['chute'], ['pod', 'dec', 'tank4', 'tank2', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'fin', a: Q, n: 4 }], 'atlas']),
  make('海鷗', ['chute'], ['pod', 'dec', ['tank2', fins], 'dawn']),
  make('雙燕', ['chute'], ['pod', 'dec', 'tank4', 'night', 'dec', 'tankA', ['tankL', { p: 'rdec', y: .6, a: Math.PI / 2, n: 2, sides: [{ p: 'srb', y: -1.6, up: ['nose'] }] }, { p: 'finL', a: 0, n: 2 }], 'atlas']),
  make('小信使', ['nose'], [['probe', { p: 'chuteR', y: -.15, n: 2 }], 'shield', 'dec', 'tankS4', 'spark', 'dec', 'adpS', 'tank4', ['tank4', fins], 'dawn']),
  soft(make('望月', ['chute'], ['pod', 'dec', ['tank2', { p: 'ladder', y: -.1, a: 0 }], ['tank4', { p: 'leg', y: -.1, a: Q, n: 4 }, { p: 'ladder', y: 0, a: 0 }], 'night', 'dec', 'tankA', 'tankL8', 'polar', 'dec_l', 'tankHA', ['tankH9', { p: 'finL', a: Q, n: 4 }], 'quad'])),
  make('織星', [], [['probe', { p: 'panelS', y: -.1, n: 4 }], 'tankS', ['trussL', { p: 'rdecS', y: .9, n: 2, a: 0, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelL', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'cam', y: 0, a: 0 }] }] }], 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  make('拓荒者', [], [['probe', { p: 'panelS', y: -.1, a: 0, n: 2 }], ['tank1', { p: 'twin', y: .15, a: Q, n: 4 }], 'dec', ['rover', ...boxy], 'dec', 'fair', 'tank4', 'tank4', 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL2', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  make('歸途', ['chute'], ['pod', 'dec', 'tank2', 'tank4', 'night', 'dec', 'tankA', ['core_l', { p: 'grid', y: -.1, a: 0, n: 4 }], 'tankL', ['tankL', { p: 'legL', y: 0, a: Q, n: 4 }], 'atlas']),
  make('小行者', [], [['rover', ...boxy]]),
  make('遠望', ['mesh'], [['busL', { p: 'rollP', y: .1, a: 0, n: 2 }, { p: 'camW', y: -.3, a: Math.PI / 2, n: 1 }, { p: 'spec', y: .3, a: Math.PI / 2, n: 1 }, { p: 'mag', y: 0, a: -Math.PI / 2, n: 1 }, { p: 'gas', y: -.5, a: Q, n: 4 }], 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  make('長路', ['mastC'], [['chasL', { p: 'netL', y: -.1, a: .52, n: 4 }, { p: 'netL', y: -.1, a: Math.PI / 2, n: 2 }, { p: 'heatB', y: 0, a: Math.PI, n: 1 }, { p: 'gpr', y: 0, a: 0, n: 1 }]]),
  make('海燕', [], [['cock', { p: 'gearN', y: -.2, a: Math.PI }], ['fuse', { p: 'inlet', y: .3, a: Math.PI / 2, n: 2 }, { p: 'gearM', y: -.95, a: Math.PI - .75, n: 2 }, { p: 'wingL', y: -1.1, a: Math.PI / 2, n: 2 }], 'fuse', ['tailc', { p: 'tail', y: -.9, a: 0 }, { p: 'elevon', y: -.7, a: Math.PI / 2, n: 2 }], 'jet1']),
  make('白鷺', [], [['cockD', { p: 'gearN', y: -.3, a: Math.PI }], 'cab8', ['fuse', { p: 'gearM', y: -.5, a: Math.PI - .75, n: 2 }, { p: 'wingL', y: .35, a: Math.PI / 2, n: 2 }, { p: 'jetP', y: -.2, a: .9, n: 2, mir: true }], 'cab8', ['tailc', { p: 'tail', y: -.9, a: 0 }, { p: 'elevon', y: -.7, a: Math.PI / 2, n: 2 }]]),
  make('信天翁', [], [['cockL', { p: 'gearNL', y: -.6, a: Math.PI }], 'cabL', ['tankL2', { p: 'wingX', y: -.7, a: Math.PI / 2, n: 2 }, { p: 'gearML', y: -.6, a: Math.PI - .75, n: 2 }], ['cabL', { p: 'jetP', y: -1.2, a: Math.PI / 2, n: 2 }, { p: 'jetP', y: -1.2, a: .75, n: 2, mir: true }], ['tailc_l', { p: 'tailL', y: -1, a: 0 }, { p: 'elevonL', y: -.8, a: Math.PI / 2, n: 2 }]]),
  soft(make('驛站', ['dock'], [['crew', { p: 'panelL', y: 0, a: 0, n: 2 }], 'core', 'store', 'tank2', 'dock', 'dec', 'tankA', 'tankL', 'polar', 'dec_l', 'tankHA', ['tankH9', { p: 'finL', a: Q, n: 4 }], 'quad'])),
  make('來客', ['dock'], [['cabin', { p: 'rcs', y: .5, a: Q, n: 4 }, { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'chuteR', y: .2, a: Math.PI / 2, n: 2 }], 'shield', 'dec', ['tank4', { p: 'rcs', y: -.6, a: Q, n: 4 }], 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  make('送信', ['dock'], ['core', 'store', ['tank2', { p: 'rcs', y: 0, a: Q, n: 4 }, { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'panelS', y: .3, a: Math.PI / 2, n: 2 }], 'night', 'dec', 'tank4', 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL2', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  make('書房', ['dock'], ['labM', 'dock', ['tank2', { p: 'rcs', y: 0, a: Q, n: 4 }, { p: 'monoS', y: 0, a: 0, n: 2 }], 'core', 'night', 'dec', 'tank4', 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL2', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  make('播種者', [], [['probe', { p: 'panelS', y: -.1, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }], 'tankS2', ['trussL', { p: 'rdecS', y: .9, a: 0, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelL', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'cam', y: 0, a: 0 }] }] }, { p: 'rdecS', y: .9, a: 2 * Math.PI / 3, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelS', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'antS', y: 0, a: 0 }] }] }, { p: 'rdecS', y: .9, a: 4 * Math.PI / 3, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelS', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'temp', y: 0, a: 0 }] }] }], 'spark', 'dec', 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  soft(make('遠行', ['chute'], ['pod', 'shield', 'dec', 'wheel', ['cryoA', { p: 'ladder', y: 0, a: 0 }], ['cryo31', { p: 'legL', y: -.1, a: Q, n: 4 }, { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'rcs', y: .4, a: Q, n: 4 }], 'crys', 'dec_l', 'fair_l', 'cryo36', 'crys3', 'dec_l', 'cryoA4', 'cryo46', ['cryo46', { p: 'finL', a: Q, n: 4 }], 'toro4'])),
  soft(make('遠耕', [], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }], ['cryo21', { p: 'twin', y: 0, a: Q, n: 4 }], 'dec', ['rover', ...boxy], 'dec', 'adpM', 'fair_l', 'cryo36', 'crys3', 'dec_l', 'cryoA4', 'cryo46', ['cryo46', { p: 'finL', a: Q, n: 4 }], 'toro4'])),
  soft(make('遠播', [], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }], 'tankS2', ['trussL', { p: 'eject', y: .5, a: 0, n: 3, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelS', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'cam', y: 0, a: 0 }] }] }], 'spark', 'dec', 'adpM', 'fair_l', 'cryo36', 'crys3', 'dec_l', 'cryoA4', 'cryo46', ['cryo46', { p: 'finL', a: Q, n: 4 }], 'toro4'])),
  soft(make('漂流瓶', ['mesh'], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'laser', y: 0, a: Math.PI / 2 }, { p: 'mag', y: 0, a: -Math.PI / 2 }], 'cryo21', 'night', 'dec', 'adpM', 'fair_l', 'cryo33', 'crys3', 'dec_l', 'cryoA4', ['cryo46', { p: 'finL', a: Q, n: 4 }], 'toro4'])),
  make('三葉草', [], [['probe', { p: 'panelS', y: -.1, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }], 'tankS2', ['trussL', { p: 'eject', y: .5, a: 0, n: 3, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelS', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'cam', y: 0, a: 0 }] }] }], 'spark', 'dec', 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  make('垂釣者', [], [['probe', { p: 'rtg', y: 0, n: 2 }], ['tank2', { p: 'twin', y: 0, a: Q, n: 4 }], 'winch', ['rover', ...boxy], 'dec', 'fair', 'tank4', 'tank4', 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL2', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  make('盤子塔', [], [['busF', { p: 'antS', y: 0, a: 0 }], 'dec', 'busF', 'dec', 'busF', 'dec', 'busF', 'dec', ['probe', { p: 'panelS', y: -.1, a: 0, n: 2 }], 'tankS', 'spark', 'hotS', 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  make('耕山', ['mastC'], [['chasL', { p: 'tread', y: -.12, a: .55, n: 4 }, { p: 'gyro', y: 0, a: Math.PI }, { p: 'mic', y: 0, a: 0 }, { p: 'lampL', y: 0, a: .25 }, { p: 'claw2', y: 0, a: -.25 }]]),
  make('跳蚤', ['beacon'], [['chasS', { p: 'ballW', y: -.06, a: .6, n: 4 }, { p: 'hop', y: -.1, a: 0, n: 2 }, { p: 'mic', y: 0, a: Math.PI / 2 }, { p: 'heatB', y: 0, a: -Math.PI / 2 }]]),
  make('向日葵', ['petal'], ['probe', 'cap', 'tankS4', 'helio', 'dec', 'fair', 'tank4', 'night', 'dec', 'tankA', 'tankL2', ['tankL', { p: 'finL', a: Q, n: 4 }], 'atlas']),
  make('石縫', [], [['chasS', { p: 'spoke', y: -.06, a: .6, n: 4 }, { p: 'mic', y: 0, a: 0 }, { p: 'heatB', y: 0, a: Math.PI }]]),
  make('漁火', ['chute'], [['pod', { p: 'rcs', y: .5, a: Q, n: 4 }], ['mono', { p: 'resc', y: 0, a: Math.PI / 2, n: 2 }], 'shield', 'dec', ['tank4', { p: 'rcs', y: -.6, a: Q, n: 4 }], 'tank2', 'night', 'dec', 'tankA', 'tankL', 'tankL', ['tankL', { p: 'finL', a: Q, n: 4 }], 'mammoth']),
  soft(make('漁火二號', ['chute'], [['pod', { p: 'rcs', y: .5, a: Q, n: 4 }], ['mono', { p: 'resc', y: 0, a: Math.PI / 2, n: 2 }], 'shield', 'dec', ['tankA', { p: 'rcs', y: -.6, a: Q, n: 4 }], 'tankL', 'polar', 'dec_l', 'tankL8', 'polar', 'dec_l', 'tankHA', ['tankH9', { p: 'finL', a: Q, n: 4 }], 'quad'])),
  make('拾貝', ['mastC'], [['chasL', { p: 'netL', y: -.1, a: .52, n: 4 }, { p: 'netL', y: -.1, a: Math.PI / 2, n: 2 }, { p: 'heatB', y: 0, a: Math.PI, n: 1 }, { p: 'seek', y: 0, a: 0, n: 1 }]]),
  make('夏祭', ['noseS'], ['chuteS', ['probe', { p: 'fwk', y: 0, a: 0, n: 2 }, { p: 'smokeP', y: 0, a: Math.PI / 2, n: 2 }], ['srbS', { p: 'finT', y: -.1, a: Q, n: 4 }]]),
  make('紙鳶', [], [['cockB', { p: 'gearN', y: -.2, a: Math.PI }], ['fuse', { p: 'gearM', y: -.95, a: Math.PI - .75, n: 2 }, { p: 'wingL', y: -.9, a: Math.PI / 2, n: 2 }], ['tailc', { p: 'tail', y: -.9, a: 0 }, { p: 'elevon', y: -.7, a: Math.PI / 2, n: 2 }], 'prop']),
  make('蜻蜓', [], [['cube', { p: 'rotor', y: 0, a: Q, n: 4 }, { p: 'batS', y: 0, a: 0, n: 2 }, { p: 'cam', y: 0, a: Math.PI / 2 }]]),
  make('歸巢', ['chute'], ['pod', 'dec', 'tank2', 'tank4', 'night', 'dec', 'tankA', ['core_l', { p: 'grid', y: -.1, a: 0, n: 4 }], 'tankL', 'tankL', 'atlas']),
  SCOUT,
];
