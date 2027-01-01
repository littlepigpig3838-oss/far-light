import type { PartDef } from './parts.ts';
/** 直徑分級（公尺）。每個尺寸都是固定大小的零件，挑對了才接得平 */
export const SIZES = [0, .6, 1, 2, 3, 4.5, 6.5] as const;
/** 主軸零件的直徑；純側掛件是 0 */
export function sizeOf(p: PartDef) { if (!p.top && !p.bottom) return 0; const r = Math.max(p.r0, p.bottom && !p.top ? p.r0 : p.r1); return r <= .42 ? .6 : r <= .75 ? 1 : r <= 1.25 ? 2 : r <= 1.7 ? 3 : r <= 2.6 ? 4.5 : 6.5; }
type Row = [suffix: string, r: number];
const X: Row = ['x', .31], S: Row = ['s', .5], M: Row = ['m', .95], L: Row = ['l', 1.5], H: Row = ['h', 2.25];
/** 同一種零件的各種直徑。沒有列出的尺寸就是目錄裡原本那個（底徑最接近的） */
const FAM: Record<string, Row[]> = { dec: [X, S, L, H], sepr: [S, L, H], hotS: [S, L, H], core: [S, L, H], mono: [S, H], wheel: [S, L, H], nose: [X, S, L, H], inletN: [S, L], shield: [S, L, H], bat: [S, H], winch: [M, L], rcsR: [S, L, H], cap: [M, L], fair: [S, L, H], adpS: [], bay: [S, L, H], tube: [S, L, H], tailc: [S, L] };
const LONG = new Set(['nose', 'inletN', 'bay', 'tailc']), D: Record<string, string> = { x: '0.6', s: '1', m: '2', l: '3', h: '4.5' };
/** 舊設計裡「自動配合直徑」的零件：載入時換成對應的固定尺寸 */
export const WAS_AUTO = ['dec', 'sepr', 'hotS', 'core', 'mono', 'wheel', 'nose', 'inletN', 'shield', 'bat', 'winch', 'rcsR', 'cap'];
const near2 = (r: number) => r <= .4 ? '0.6' : r <= .75 ? '1' : r <= 1.25 ? '2' : r <= 1.7 ? '3' : '4.5', n1 = (v: number) => +v.toPrecision(2);
/** 整件等比放大或縮小，面積與重量跟著變 */
function scaled(b: PartDef, id: string, name: string, k: number, desc: string, x: Partial<PartDef> = {}): PartDef {
  const o: PartDef = { ...b, id, name, desc, like: b.id, k, h: +(b.h * k).toFixed(3), r0: b.r0 * k, r1: b.r1 * k, mass: Math.round(b.mass * k ** 2.2) }; if (b.depth) o.depth = b.depth * k; if (b.comY) o.comY = b.comY * k; if (b.box) o.box = [b.box[0] * k, b.box[1] * k];
  for (const f of ['fin', 'brake', 'intake', 'chute', 'drogue', 'sun', 'cool', 'rcs'] as const) if (b[f]) o[f] = n1(b[f]! * k * k); if (b.roll) o.roll = { ...b.roll, r: b.roll.r * k, off: b.roll.off * k }; return { ...o, ...x };
}
export function addSizes(L0: PartDef[]) {
  const P = Object.fromEntries(L0.map(p => [p.id, p])), out: PartDef[] = [], need = (r: number) => r > 2 ? 'heavy2' : r > 1.2 ? 'heavy' : undefined;
  for (const [id, rows] of Object.entries(FAM)) { const b = P[id]; b.desc = b.desc.replace(/^自動配合直徑，/, '').replace(/，?自動配合直徑。?/, '。').replace(/^。/, '').replace(/。。/g, '。'); if (!rows.length) continue; const nm = b.name.replace(/ \d.*$/, ''), len = LONG.has(id);
    for (const [s, r] of rows) { const k = r / b.r0, a = k * k, h = len ? b.h * (k > 1 ? k ** .85 : k ** .7) : b.h; out.push({ ...b, id: `${id}_${s}`, like: id, need: need(r), name: `${nm} ${D[s]} m`, h: +h.toFixed(2), r0: r, r1: b.r1 * k, mass: Math.max(3, Math.round(b.mass * a * h / b.h)), ...(b.torque ? { torque: Math.round(b.torque * a * Math.min(1.4, k)) } : {}), ...(b.bat ? { bat: n1(b.bat * a) } : {}), ...(b.mono ? { mono: n1(b.mono * a) } : {}), ...(b.rcs ? { rcs: n1(b.rcs * a) } : {}), ...(b.intake ? { intake: n1(b.intake * a) } : {}), ...(b.comY ? { comY: b.comY * h / b.h } : {}) }); }
    b.name = `${nm} ${near2(b.r0)} m`; if (id === 'bay') b.name = '貨艙 2 m'; }
  const sc = (b: string, id: string, name: string, k: number, desc: string, x: Partial<PartDef> = {}) => out.push(scaled(P[b], id, name, k, desc, x)), eng = (b: string, id: string, name: string, k: number, kN: number, mass: number, desc: string, x: Partial<PartDef['engine']> = {}, y: Partial<PartDef> = {}) => sc(b, id, name, k, desc, { mass, engine: { ...P[b].engine!, thrust: kN * 1000, ...x }, ...y });
  // ——— 氣動 ———
  sc('fin', 'finS', '小固定尾翼', .5, '給直徑 0.6 到 1 m 的小火箭。'); sc('finL', 'finH', '巨型尾翼', 1.45, '給直徑 4.5 m 的超重型火箭。', { need: 'heavy2' });
  sc('winglet', 'wingletS', '小可動尾翼', .6, '小火箭專用，會轉動。'); sc('elevon', 'elevonS', '小控制翼', .6, '輕飛機和滑翔機用的控制面。'); sc('elevon', 'elevonL', '大控制翼', 1.7, '客機和太空梭的控制面。', { need: 'aero2' });
  sc('tail', 'tailS', '小垂直尾翼', .6, '小飛機的方向舵。'); sc('tail', 'tailL', '高垂直尾翼', 1.7, '客機的方向舵，讓機頭穩穩指著前方。', { need: 'aero2' }); sc('canard', 'canardL', '大前翼', 1.6, '裝在機頭兩側，幫大飛機抬頭。', { need: 'aero2' });
  sc('grid', 'gridS', '小柵格翼', .6, '給直徑 1 m 的小推進節。'); sc('grid', 'gridL', '大柵格翼', 1.6, '給直徑 3 m 以上的推進節，回程才穩。', { need: 'heavy2' }); sc('abrake', 'abrakeL', '大減速板', 1.7, '按 B 張開，讓大飛機和大推進節煞車。', { need: 'aero2' });
  sc('inlet', 'inletL', '大側掛進氣口', 1.6, '一個抵兩個半。給大型噴射引擎。', { need: 'aero2' }); sc('pylon', 'pylonL', '大翼下掛架', 1.6, '掛得住客機引擎和大貨物。', { need: 'aero2' });
  // ——— 著陸 ———
  sc('chute', 'chuteS', '小降落傘', .6, '直徑 1 m 以下的小艙用，能讓 1 公噸安全落地。'); sc('chuteL', 'chuteH', '巨型降落傘', 1.7, '一組大傘，能讓 17 公噸安全落地。', { need: 'heavy2' }); sc('chuteR', 'chuteRL', '大側掛降落傘', 1.6, '側掛的大傘，一具抵兩個半。', { need: 'heavy' }); sc('drogue', 'drogueL', '大減速傘', 1.6, '給大型返回艙和推進節先減速。', { need: 'heavy' });
  sc('gearN', 'gearNL', '重型前起落架', 1.6, '客機的前輪，會跟著轉向。按 G 收放。', { need: 'aero2', tol: 26 }); sc('gearM', 'gearML', '重型主起落架', 1.6, '客機的主輪，按 G 收放，按 B 煞車。', { need: 'aero2', tol: 30 }); sc('bag', 'bagL', '大著陸氣囊', 1.5, '給一公噸以上的探測器。');
  // ——— 結構 ———
  sc('truss', 'trussB', '粗桁架 2 m', 2, '粗壯的骨架，太空站的大樑。', { need: 'heavy' }); sc('plate', 'plateS', '小平台', .5, '一公尺見方以下的小底板。'); sc('hub', 'hubL', '大節點艙', 1.58, '直徑 3 m 的轉角艙，大型太空站的中心。', { need: 'heavy2', mass: 2300 }); sc('node', 'nodeL', '中節點', 2.2, '介於小節點和節點艙之間的方塊接頭。');
  sc('rdec', 'rdecL', '重型側掛分離器', 1.7, '掛得住直徑 3 m 的助推器。', { need: 'heavy' });
  // ——— 引擎 ———
  eng('dawn', 'dawnS', '小晨星引擎', .53, 85, 190, '直徑 1 m 的第一節引擎，噴嘴能擺動。'); eng('dawn', 'dawnL', '大晨星引擎', 1.58, 860, 2200, '直徑 3 m，便宜可靠的第一節引擎。', {}, { need: 'heavy' });
  eng('ember', 'emberS', '小赤焰引擎', .53, 95, 165, '直徑 1 m，有力但噴嘴不能擺動。'); eng('night', 'nightS', '小夜鶯引擎', .53, 24, 65, '直徑 1 m 的真空引擎，效率比螢火更好。', {}); eng('spike', 'spikeS', '小寬域引擎', .53, 52, 160, '直徑 1 m，從海面到真空效率都好。'); eng('spike', 'spikeL', '大寬域引擎', 1.58, 560, 1700, '直徑 3 m，單節入軌的太空飛機用。', {}, { need: 'heavy2' });
  eng('steady', 'steadyS', '小核熱引擎', .53, 26, 560, '直徑 1 m，讓小探測器跑得很遠。', {}, { tol: 6 }); eng('steady', 'steadyL', '大核熱引擎', 1.58, 280, 4800, '直徑 3 m，整座太空站都推得動。', {}, { need: 'heavy2' }); eng('ion', 'ionL', '大離子引擎', 1.9, 14, 520, '直徑 2 m。耗電驚人，要配巨型太陽能板。', { ec: 30 });
  eng('trio', 'trioL', '大三聯引擎', 1.58, 1700, 3700, '直徑 3 m，三個噴嘴，適合可回收的第一節。', {}, { need: 'heavy2' }); eng('helio', 'helioL', '大日光引擎', 1.58, 70, 1050, '更大的鏡子，更多的陽光。', {}, { need: 'heavy' }); eng('thud', 'thudL', '巨型側掛引擎', 1.5, 460, 1150, '掛在側面的大引擎，起飛時多推一把。', {}, { need: 'heavy2' }); eng('jet2', 'jet2S', '小衝壓引擎', .53, 65, 270, '直徑 1 m 的高速噴射引擎，小型高速機用。', { jet: .11 });
  // ——— 電力 ———
  sc('rad', 'radL', '大型散熱翼', 1.8, '按 K 展開。大太空站和核熱引擎用。', { need: 'heavy2', cool: 4 }); sc('panelS', 'panelT', '小貼片板', .5, '巴掌大的太陽能板，給掌上衛星。'); sc('rcs', 'rcsS', '小姿態噴嘴', .55, '小衛星和小補給船用，按 R 開關。'); sc('rcs', 'rcsH', '大姿態噴嘴', 1.8, '太空站和重型船用，按 R 開關。', { need: 'heavy' }); sc('scope', 'scopeS', '小太空望遠鏡', .55, '輕巧的望遠鏡，小衛星也背得動。', { cam: 3.4, drain: .05 }); sc('mine', 'mineL', '工業採冰機', 1.6, '一整座煉油站。按 J 開關，非常耗電。', { mine: 2.2, need: 'heavy2' });
  return out;
}
