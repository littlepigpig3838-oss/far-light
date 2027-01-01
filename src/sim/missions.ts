import { make, soft, type Design, type Item, type Side } from './design.ts'; import { BODIES, NEAR, SUN, type Body } from './bodies.ts'; import type { Demo } from './demo.ts';
/** 每顆星球一枚火箭，三種載荷可以換：探測衛星、登陸船、登陸車。箭體完全相同，只有整流罩以上不同 */
export type Load = 'sat' | 'land' | 'rover';
export const LOAD: Record<Load, { n: string; use: string; how: string }> = { sat: { n: '探測衛星', use: '繞著它飛，測繪地表', how: '入軌後放出衛星、展開太陽能板，相機會自動畫地圖。' }, land: { n: '登陸船', use: '載人降落，再飛回家', how: '落地後出艙插旗、採樣，準備好就飛回母星。' }, rover: { n: '登陸車', use: '放下一台探測車', how: '落地後按空白鍵放開車子，按 ] 切過去開。' } };
const Q = Math.PI / 4, boxy: Side[] = [{ p: 'roll1', y: -.12, a: Math.PI / 6, n: 4 }, { p: 'panelS', y: -.15, a: Math.PI }, { p: 'arm', y: 0, a: 0 }, { p: 'lamp', y: .1, a: .4 }, { p: 'antS', y: .2, a: 2.8 }, { p: 'temp', y: 0, a: -.45 }];
/** 空氣很濃、降落後飛不回來的地方：登陸船改成無人的 */
export const thick = (b: Body) => !!b.atm && b.atm.rho(0) > 1;
/** 箭體：近的用直徑 3 m，遠的用 4.5 m */
export const size = (b: Body) => reuse(b) ? 'R' : b.id === 'ember' || b.id === 'rime' || b.id === 'moss' ? 'X' : 'L';
/** 離母星近的：第一節飛回發射場，上面級整艘飛回來直立落地 */
export const reuse = (b: Body) => b === NEAR || b.id === 'hidden-1';
/** 遠航火箭的第一節：有電腦、柵格翼和腳架，把船送離母星後自己飛回來 */
const BACK: Item[] = ['dec_h', 'cryoA6', ['core_g', { p: 'gridG', y: 0, a: 0, n: 4 }], 'cryo62', ['cryo65', { p: 'legG', y: -.4, a: Q, n: 4 }, { p: 'finL', a: 0, n: 4 }], 'toro4'];
const LOWER: Record<string, Item[]> = {
  S: ['fair_l', 'cryo31', 'polar', 'dec_l', 'cryo36', ['cryo33', { p: 'finL', a: Q, n: 4 }], 'toro'],
  R: BACK,
  X: ['fair_l', 'cryoA4', 'cryo46', 'crys3', ...BACK],
  L: ['fair_l', 'cryoA4', 'cryo43', 'crys3', ...BACK],
};
const SHIP: Item[] = ['cryoA4', 'cryo41', ['cryo46', { p: 'legH', y: -1, a: Q, n: 4 }, { p: 'monoS', y: 1.6, a: 0, n: 2 }, { p: 'rcs', y: 2.2, a: Q, n: 4 }, { p: 'ladder', y: -1, a: 0 }], 'toroR4'];
function top(b: Body, k: Load): [Item[], Item[]] {
  if (reuse(b)) return k === 'land' ? [['noseB'], ['pod3', 'wheel_3', ...SHIP]] : [['noseC3'], ['aiC3', 'cryoA4', ['cryo43', { p: 'panelS', y: 0, a: Q, n: 4 }], ['cryo46', { p: 'monoS', y: 1.6, a: 0, n: 2 }], ['bay_h', { p: 'legH', y: -.6, a: Q, n: 4 }, k === 'sat' ? { p: 'rdecS', y: 0, a: 0, sides: [{ p: 'cube', y: 0, sides: [{ p: 'panelL', y: -.07, a: Math.PI / 2, n: 2 }, { p: 'camW', y: 0, a: 0 }, { p: 'antS', y: .1, a: 2.8 }] }] } : { p: 'rdecS', y: -.3, a: 0, sides: [{ p: 'rover', y: 0, sides: boxy }] }], 'toroR4']];
  if (k === 'sat') return [['mesh'], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'camW', y: 0, a: Math.PI / 2 }, { p: 'spec', y: 0, a: -Math.PI / 2 }], ['cryo21', { p: 'gaPS', y: 0, a: 0, n: 2 }], 'night', 'dec', 'adpM']];
  if (k === 'rover') return thick(b) ? [['chute_2'], [['rover', ...boxy], 'dec', 'shieldC2', 'dec', ['adpM', { p: 'rtg', y: 0, a: 0, n: 2 }]]] : [[], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }], ...(b.id === 'ember' ? ['cryo21'] : []), ['cryo21', { p: 'twin', y: 0, a: Q, n: 4 }], 'dec', ['rover', ...boxy], 'dec', 'adpM']];
  if (thick(b)) return [['chuteL'], [['probe', { p: 'rtg', y: 0, a: 0, n: 2 }, { p: 'antS', y: .2, a: 2.6 }, { p: 'temp', y: 0, a: 1 }], ['cryo', { p: 'leg', y: -.1, a: Q, n: 4 }], 'night', 'dec', 'adpM']];
  return [['chute'], ['pod', 'shield', 'dec', 'wheel', ['cryoA', { p: 'ladder', y: 0, a: 0 }], [b.id === 'ember' || b.id === 'moss' ? 'cryo33' : 'cryo31', { p: 'legL', y: -.1, a: Q, n: 4 }, { p: 'monoS', y: 0, a: 0, n: 2 }, { p: 'rcs', y: .4, a: Q, n: 4 }], 'crys', 'dec_l']];
}
export const nameOf = (b: Body, k: Load) => `${b.name}・${LOAD[k].n}`;
/** 沒有地面的只有衛星 */
export const loads = (b: Body): Load[] => b.gas || b === SUN ? ['sat'] : ['sat', 'land', 'rover'];
export const PLACES = BODIES.filter(b => !b.home);
const made = new Map<string, Design>();
export function mission(b: Body, k: Load): Design {
  const n = nameOf(b, k); let d = made.get(n); if (d) return d; const [up, down] = top(b, k); d = make(n, up, [...down, ...LOWER[size(b)]]);
  soft(d); made.set(n, d); return d;
}
export const parse = (name: string): { b: Body; k: Load } | null => { const cut = name.lastIndexOf('・'), a = name.slice(0, Math.max(0, cut)), c = name.slice(cut + 1), b = PLACES.find(x => x.name === a), k = (Object.keys(LOAD) as Load[]).find(x => LOAD[x].n === c); return b && k && loads(b).includes(k) ? { b, k } : null; };
export const missionNamed = (name: string) => { const p = parse(name); return p && mission(p.b, p.k); };
export const goal = (b: Body) => b === NEAR ? 'moon' : b.id;
export function missionDemo(name: string): Demo | undefined { const p = parse(name); if (!p) return; const q = LOAD[p.k], one = p.k === 'land' && thick(p.b); return { kind: '月球與遠航', use: `${p.b.name}：${one ? '無人降落，把資料傳回家' : q.use}`, how: one ? '空氣很濃，用降落傘落地。單程，不會回來。' : p.k === 'rover' && thick(p.b) ? '空氣很濃，車子自己帶著降落傘落地，落地後直接開。' : q.how, go: goal(p.b), fly: 'auto' }; }
export const allMissions = () => PLACES.flatMap(b => loads(b).map(k => mission(b, k)));

