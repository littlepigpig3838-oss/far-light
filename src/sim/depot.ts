// 火箭倉庫：付過錢、又平安回來的火箭或單獨一節。再飛一次只付整備費，不用重買。
import { boxAt, layout, type Design, type Inst, type Node } from './design.ts';
import { Quaternion, Vector3 } from 'three'; import { PART } from './parts.ts'; import { price } from './career.ts'; import type { Vessel } from './vessel.ts';
export interface Unit { id: number; /** 哪一次發射的哪一節：同一節只會入庫一次 */ src: string; name: string; /** 組裝時拿起來的樣子 */ node: Node; count: Record<string, number>; /** 全新的造價 */ value: number; /** 當初實際付了幾成 */ share: number; /** 飛過幾次 */ uses: number; /** 泡過海水，整備比較貴 */ wet: boolean; /** 飛機 */ plane?: boolean; /** 被托臂塔抱住的：沒碰到地，幾乎不用整備 */ soft?: boolean; /** 玩家自己取的名字 */ named?: boolean; /** 同一批訂的新箭 */ lot?: number; /** 停回機場的飛機：只要加滿油，這是油錢 */ oil?: number; /** 原本的整張設計 */ plan: Design }
export const ROOM = 40;
/** 把還在船上的零件收成一棵樹 */
export function salvage(v: Vessel): { node: Node; count: Record<string, number>; value: number; root: number } | null {
  const I = v.aero.insts, on = new Set(I), kids = new Map<Inst, Inst[]>(); for (const i of I) { if (i.parent && on.has(i.parent)) kids.set(i.parent, [...kids.get(i.parent) ?? [], i]); }
  const size = (i: Inst): number => 1 + (kids.get(i) ?? []).reduce((a, k) => a + size(k), 0);
  const loose = (n: Node, i: Inst) => { const P = i.parent, x = n.fix; if (!x || !P) return; delete n.fix; const back = P.q.clone().invert(), q = back.clone().multiply(i.q); if (x.e !== 'side') n.at = x.e; else {   // 對接過的零件記的是絕對位置：換回「接在哪裡、轉多少」，拿出來才接得上
      const c = new Vector3(0, i.def.h / 2, 0).applyQuaternion(i.q).add(new Vector3(i.x - P.x, i.y - P.y, i.z - P.z)).applyQuaternion(back), a = Math.atan2(c.x, c.z), f = P.def.box ? boxAt(P.def.box, a).f : i.def.roll?.air ? Math.round(a / (Math.PI / 2)) * Math.PI / 2 : i.def.roll ? Math.sin(a) >= -1e-9 ? Math.PI / 2 : -Math.PI / 2 : a; n.at = 'side'; n.a = a; n.y = c.y - i.def.h / 2; n.n = 1; q.premultiply(new Quaternion().setFromAxisAngle(new Vector3(0, 1, 0), -f)); } if (Math.abs(q.w) > .99999) delete n.rot; else n.rot = q.toArray().map(v => Math.abs(v) < 1e-9 ? 0 : +v.toFixed(9)); };
  const go = (i: Inst): Node => { const by = new Map<Node, Inst[]>(); for (const k of kids.get(i) ?? []) by.set(k.node, [...by.get(k.node) ?? [], k]); return { ...JSON.parse(JSON.stringify({ ...i.node, kids: [] })), kids: [...by].map(([n, L]) => { const c = go(L.reduce((a, b) => size(b) < size(a) ? b : a)); /* 對稱的一組有一邊壞了，就照壞的那邊算 */ if ((n.n ?? 1) > L.length) c.n = L.length; loose(c, L[0]); return c; }) }; };
  const tops = I.filter(i => !i.parent || !on.has(i.parent)); if (!tops.length) return null; const top = tops.sort((a, b) => size(b) - size(a))[0]; const node = go(top); node.at = 'bottom'; delete node.fix; delete node.rot; delete node.y; delete node.a; delete node.n; delete node.mir;
  let value = 0; const count: Record<string, number> = {}; for (const i of layout({ ...node, at: 'root' }).insts) { value += price(i.def); count[i.def.id] = (count[i.def.id] ?? 0) + 1; } return { node, count, value, root: top.k };
}
/** 這一件再飛一次的整備費：固態要重新灌藥，泡過海水要多擦幾遍 */
/** 回收場蓋好以後打折 */ export const fee = { k: 1 };
export const refit = (u: Unit) => u.oil !== undefined ? Math.max(1, u.oil) : Math.max(1, Math.round(fee.k * Object.entries(u.count).reduce((a, [p, n]) => a + (PART[p] ? price(PART[p]) * n * (!u.uses ? .02 : PART[p].solid ? .45 : u.wet ? .2 : u.soft ? .05 : .1) : 0), 0)));
/** 一次訂同一型，量越多越便宜 */
export const LOTS: [number, number][] = [[2, .08], [3, .12], [5, .18], [10, .25]];
export const lotOf = (n: number) => LOTS.reduce((a, [k, x]) => n >= k ? x : a, 0);
export const KEY = (count: Record<string, number>) => Object.keys(count).sort().map(k => `${k}:${count[k]}`).join();
/** 查這一件的紀錄：先找一模一樣的，再找掉了幾個零件的同一件；舊紀錄沒有數量也認得 */
export function recall<T>(rec: Record<string, T>, count: Record<string, number>): T | undefined {
  const k = KEY(count); if (k in rec) return rec[k]; let best: T | undefined, D = 1e9; const ids = Object.keys(count).sort().join();
  for (const q in rec) { const L = q.split(',').map(x => x.split(':')); if (L.map(x => x[0]).join() !== ids) continue; const d = L.reduce((a, [p, n]) => a + (n === undefined ? 1e6 : +n < count[p] ? 1e9 : +n - count[p]), 0); if (d < D) { D = d; best = rec[q]; } } return best;
}
export const clean = (s: string) => [...s.replace(/[<>&"]/g, '').replace(/\s+/g, ' ').trim()].slice(0, 14).join('');
export const worth = (u: Unit) => Math.round(u.value * Math.min(1, u.share) * .6);
/** 這張設計用得上倉庫裡的哪幾件：零件要整件都用得到，貴的先配 */
export function match(d: Design, all: Unit[], want?: number): Unit[] {
  if (!d.root || !all.length) return []; const left: Record<string, number> = {}; for (const i of layout(d.root).insts) left[i.def.id] = (left[i.def.id] ?? 0) + 1; const out: Unit[] = [];
  for (const u of [...all].sort((a, b) => +(b.id === want) - +(a.id === want) || b.value - a.value || /* 指名要的先拿，取過名字的留著 */ +(b.name === d.name) - +(a.name === d.name) || +!!a.named - +!!b.named || a.uses - b.uses)) { if (refit(u) >= u.value && u.id !== want || Object.entries(u.count).some(([p, n]) => (left[p] ?? 0) < n)) continue; for (const p in u.count) left[p] -= u.count[p]; out.push(u); } return out;
}

/** 與實際發射使用同一份整件配對，預覽不移動庫存，也不扣款。 */
export function purchaseItems(d:Design,all:Unit[],want?:number){
 const units=match(d,all,want), need=new Map<string,number>(),stock:Record<string,number>={};
 if(d.root)for(const i of layout(d.root).insts)need.set(i.def.id,(need.get(i.def.id)??0)+1);
 for(const u of units)for(const [id,n] of Object.entries(u.count))stock[id]=(stock[id]??0)+n;
 const rows=[...need].map(([id,total])=>({id,name:PART[id].name,total,stock:stock[id]??0,missing:total-(stock[id]??0),unitPrice:price(PART[id])}));
 return {rows,units,refit:units.reduce((a,u)=>a+refit(u),0),fresh:rows.reduce((a,r)=>a+r.missing*r.unitPrice,0)};
}
