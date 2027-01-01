/** 零件系列與常用船：同一種零件的尺寸和變體收在一起，換尺寸前先看清楚會改變什麼 */
import { clone, find, flight, walk, type Design } from './design.ts'; import { PART, PARTS, type PartDef } from './parts.ts'; import { sizeOf } from './sizes.ts'; import { stats, Vessel } from './vessel.ts';
const plain = (p: PartDef) => p.name.replace(/ [\d.]+ m$/, ''), HEAD = new Map<string, string>(); for (const p of PARTS) if (!p.like && plain(p) !== p.name && !HEAD.has(p.cat + plain(p))) HEAD.set(p.cat + plain(p), p.id);
/** 系列的代表零件：變體看它從哪個零件來的，其餘看名字（只差長度的算同系列） */
export const rootOf = (p: PartDef): string => { const b = p.like ? PART[p.like] ?? p : p; return HEAD.get(b.cat + plain(b)) ?? b.id; };
const FAMS = new Map<string, PartDef[]>(); for (const p of PARTS) FAMS.set(rootOf(p), [...FAMS.get(rootOf(p)) ?? [], p]); for (const L of FAMS.values()) L.sort((a, b) => sizeOf(a) - sizeOf(b) || a.mass - b.mass);
export const family = (p: PartDef) => FAMS.get(rootOf(p))!;
export interface Swap { ok: boolean; why: string; d: Design; rows: [string, string, string][] }
const sum = (d: Design) => { const s = new Vessel(flight(d)), S = stats(s), f = S.find(x => x.thrust > 0); return { m: s.mass, h: s.L.maxY - s.L.minY, tw: f?.twr ?? 0, dv: S.reduce((a, x) => a + x.dv, 0), com: s.com.y - s.aero.minY, n: s.L.insts.length, st: d.stages.filter(x => x.length).length }; };
/** 把船上一個零件（連同它的對稱組）換成同系列的另一個。接不上就不動，並說明卡在哪裡 */
export function swap(d0: Design, u: number, id: string): Swap {
  const d = clone(d0), f = find(d, u), a = f && PART[f.node.p], b = PART[id], no = (why: string): Swap => ({ ok: false, why, d: d0, rows: [] }); if (!f || !a || !b || rootOf(a) !== rootOf(b)) return no('不是同一個系列的零件'); if (f.node.at === 'side' && !b.side) return no(`${b.name}不能掛在側面。`);
  for (const k of f.node.kids) { if (k.at === 'side' && (k.y ?? 0) > b.h) return no(`側面的「${PART[k.p].name}」裝得太高，${b.name}沒有那麼長。先把它往下移。`); if (k.at === 'top' && !b.top || k.at === 'bottom' && !b.bottom) return no(`${b.name}接不住「${PART[k.p].name}」。`); }
  const A = sum(d); f.node.p = id; const B = sum(d), g = (n: string, x: number, y: number, k: number, unit: string): [string, string, string] => [n, `${x.toFixed(k)}${unit}`, `${y.toFixed(k)}${unit}`];
  return { ok: true, why: '', d, rows: [g('總重', A.m / 1000, B.m / 1000, 1, ' 噸'), g('起飛推重比', A.tw, B.tw, 2, ''), g('Δv', A.dv, B.dv, 0, ' m/s'), g('高度', A.h, B.h, 1, ' m'), g('重心高度', A.com, B.com, 1, ' m'), g('零件數', A.n, B.n, 0, ''), g('分節數', A.st, B.st, 0, '')] };
}
/** 常用船分成幾類任務 */
export const ROLES = { air: '氣象', sat: '衛星', moon: '近月', far: '遠航', rescue: '救援', food: '補給', pax: '載客', rover: '探測車' } as const; export type Role = keyof typeof ROLES;
const BY: [Role, RegExp][] = [['air', /^(a-|b-|high|moss|float|solid|fast)/], ['pax', /^(pax-|tour|c-plane)/], ['rescue', /^resc/], ['food', /^st-/], ['sat', /^(three|six|tiny|net|orb-|stack|tidy|sunny)/], ['rover', /^(drive|moonDrive|dig-|skip|hop)/], ['moon', /^(lantern|soft|crane|heavy|home)/], ['far', /./]];
export const roleOf = (job: string): Role => BY.find(x => x[1].test(job))![0];
let made = 0; const uid = () => `d${Date.now().toString(36)}${(++made).toString(36)}${Math.floor(Math.random() * 1296).toString(36)}`;
const bones = (d: Design) => JSON.stringify([d.root, d.stages]);
/** 存檔前蓋上固定編號；內容改過就加一版。改名不換編號 */
export function stamp(now: Design, old?: Design): Design { const d = clone(now); if (old?.id) { d.id = old.id; if (old.role) d.role = old.role; else delete d.role; /* 用途以存檔那份為準，手上的可能是舊的 */ d.rev = (old.rev ?? 1) + (bones(old) === bones(now) ? 0 : 1); d.okRev = old.okRev; } else { d.id = uid(); d.rev = 1; delete d.role; delete d.okRev; } return d; }
/** 把一張設計設成某類任務的常用船；一類只留一艘，再按一次取消 */
export function assign(all: Record<string, Design>, name: string, role: Role | '') { const d = all[name]; if (!d) return; d.id ??= uid(); d.rev ??= 1; if (role) for (const k in all) if (all[k].role === role) delete all[k].role; if (role) { d.role = role; d.okRev = d.rev; } else delete d.role; }
/** 某類任務的常用船，以及不能直接用的原因 */
export function usual(all: Record<string, Design>, role: Role, has?: (p: PartDef) => boolean): { name: string; d: Design; lack: string[]; stale: boolean } | null { for (const [name, d] of Object.entries(all)) if (d.role === role) { const lack = new Set<string>(); walk(d.root, n => { if (has && !has(PART[n.p])) lack.add(PART[n.p].name); }); return { name, d, lack: [...lack], stale: (d.okRev ?? d.rev) !== d.rev }; } return null; }
