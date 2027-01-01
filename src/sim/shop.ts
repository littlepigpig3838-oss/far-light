// 載具廠：衛星、探測車先在這裡做好、取名，組火箭時再整台裝上去
import { layout, make, reid, reroot, walk, type Design, type Node, type Side } from './design.ts'; import { PART, PARTS } from './parts.ts'; import type { Vessel } from './vessel.ts';
/** 三棟造東西的建築：組裝大樓（火箭）、載具廠（衛星、探測車）、機庫（飛機） */
export type Yard = 'rocket' | 'shop' | 'air';
export const YARD: Record<Yard, { n: string; what: string; sfx: string }> = { rocket: { n: '組裝大樓', what: '火箭', sfx: '' }, shop: { n: '載具廠', what: '載具', sfx: '-sat' }, air: { n: '機庫', what: '飛機', sfx: '-air' } };
/** 這張設計該在哪一棟做：有起落架的是飛機；有輪子、旋翼，或沒有分節也推不動自己的是載具；其他是火箭 */
export function homeOf(d: Design): Yard {
  if (!d.root) return 'rocket'; const I = layout(d.root).insts, D = I.map(i => i.def); if (D.some(p => p.roll?.air)) return 'air'; if (D.some(p => p.dec || p.lift)) return 'rocket'; if (D.filter(p => p.roll).length >= 3 || D.some(p => p.engine?.rotor)) return 'shop';
  const F = D.reduce((a, p) => a + (p.engine?.thrust ?? 0), 0), m = D.reduce((a, p) => a + p.mass + (p.fuel ?? 0), 0); return F < m * 9.81 || m < 3000 && !D.some(p => p.solid || p.fin) ? 'shop' : 'rocket';
}
const Q = Math.PI / 4, wing = (p: string, y = 0): Side => ({ p, y, a: Math.PI / 2, n: 2 });
/** 載具廠的衛星範例。火箭另外造，用「裝上火箭」帶上去 */
export const PODS: Design[] = [
  make('螢火', [], [['cube', wing('panelS', -.07), { p: 'cam', y: 0, a: 0 }, { p: 'antS', y: .1, a: Math.PI }]]),
  make('傳聲', ['mesh'], [['probe', { p: 'panelS', y: -.1, a: 0, n: 4 }, { p: 'batS', y: 0, a: Q, n: 2 }]]),
  make('遠眼', [], [['busL', wing('rollP', .1), { p: 'camW', y: -.3, a: 0 }, { p: 'spec', y: .3, a: 0 }, { p: 'antS', y: .3, a: Math.PI }]]),
  make('探路', ['antS'], [['probe', { p: 'panelS', y: -.1, a: 0, n: 4 }, { p: 'mag', y: 0, a: Q }], 'tankS2', 'spark']),
];
export const POD: Record<string, { use: string; how: string }> = {
  螢火: { use: '最小的測繪衛星', how: '很輕，適合掛在火箭側面，一次帶好幾顆。入軌後相機會自動畫地圖。' },
  傳聲: { use: '通訊衛星', how: '放高一點的軌道，替飛到背面的船轉傳訊號。' },
  遠眼: { use: '大型觀測衛星', how: '廣角相機加光譜儀，裝在火箭頂端，外面最好包整流罩。' },
  探路: { use: '會自己變軌的小探測器', how: '有小引擎和燃料，放出來以後還能自己去別的地方。' },
};
/** 底部那一端最後一個零件 */
const tail = (n: Node): Node => { let c = n; for (;;) { const k = c.kids.find(x => x.at === 'bottom'); if (!k) return c; c = k; } };
/** 把載具變成可以拿在手上的一串零件，附上分離器。ok：這個零件學會了沒 */
export function payload(host: Design, d: Design, side: boolean, ok: (id: string) => boolean = () => true): { node: Node; whole: boolean } | string {
  if (!d.root) return '這張圖是空的'; const src = JSON.parse(JSON.stringify(d.root)) as Node, end = tail(src), P = PART[end.p];
  if (side) { if (!ok('rdecS')) return '先研究「小側掛分離器」，才能掛在側面'; const n = reid(host, src); Object.assign(n, { at: 'side', y: 0, a: 0, n: 1, nm: d.name }); delete n.rot; return { node: { u: host.next++, p: 'rdecS', at: 'side', y: 0, a: 0, n: 1, kids: [n] }, whole: false }; }
  const PR = P.engine ? P.r1 : P.r0;   /* 引擎底下是噴嘴，分離環要照機身的粗細選 */ const dec = PARTS.filter(q => (q.id === 'dec' || q.like === 'dec' && !q.k) && ok(q.id)).sort((a, b) => Math.abs(a.r0 - PR) - Math.abs(b.r0 - PR))[0]; if (!dec) return '先研究「分離環」，到了太空才放得開'; if (!P.bottom) return `「${P.name}」下面接不了東西，把它換到別的位置`;
  if (!host.root) { const n = reid(host, src); n.nm = d.name; n.at = 'root'; tail(n).kids.push({ u: host.next++, p: dec.id, at: 'bottom', kids: [] }); return { node: n, whole: true }; }
  const r = end === src ? src : reroot(src, end.u); if (!r) return '這台載具接不到火箭上'; const n = reid(host, r); n.at = 'top'; n.nm = d.name; return { node: { u: host.next++, p: dec.id, at: 'top', kids: [n] }, whole: false };
}
/** 這艘如果就是載具廠做的那一台，回傳它的名字 */
export function podName(v: Vessel): string {
  const up = new Map<Node, Node | null>(); walk(v.design.root, (n, p) => { up.set(n, p); }); let name = '', any = false; const here = new Set(v.aero.insts.map(i => i.node));
  for (const i of v.aero.insts) { if (!i.def.command) continue; any = true; let n: Node | null | undefined = i.node; while (n && !n.nm) { n = up.get(n); if (n && !here.has(n)) n = null; } if (!n?.nm || name && name !== n.nm) return ''; name = n.nm; } return any ? name : '';
}
/** 這艘火箭載了哪幾台 */
export function cargo(d: Design): string[] { const L: string[] = [], go = (n: Node, many: number) => { const m = many * (n.at === 'side' ? n.n ?? 1 : 1); if (n.nm) for (let k = 0; k < m; k++) L.push(n.nm); for (const c of n.kids) go(c, m); }; if (d.root) go(d.root, 1); return L; }
/** 列成「小燈 × 4、探路」 */
export const cargoText = (d: Design) => { const L = cargo(d); return [...new Set(L)].map(n => { const k = L.filter(x => x === n).length; return k > 1 ? `${n} × ${k}` : n; }).join('、'); };
