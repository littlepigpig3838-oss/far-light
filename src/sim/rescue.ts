/** 救援：自己的船回不來也好、別國求援也好，都是同一份紀錄。人只在各船名單之間搬，不會複製 */
import { Vector3 } from 'three'; import { make } from './design.ts'; import { orbit } from './school.ts'; import { BODY, DAY } from './bodies.ts'; import { need } from './homing.ts'; import { Vessel } from './vessel.ts'; import { farName, fresh, type Job, type Person } from './people.ts';
export type State = 'found' | 'help' | 'part' | 'aboard' | 'safe' | 'self' | 'other' | 'lost' | 'half'; export const STATE: Record<State, string> = { found: '收到求援', help: '等待救援', part: '接到一部分', aboard: '已接到，等著回家', safe: '平安落地', self: '自行脫困', other: '別人接走了', lost: '沒能救回', half: '只有一部分人回來' };
export interface Case { id: string; own: boolean; nation: string; kind: 'stuck' | 'boat' | 'power'; ship: string; who: string[]; body: string; t: number; until?: number; state: State; by?: string; paid?: boolean; /** 已經平安回到暖汐的人 */ back?: string[]; log: [number, string][] }
export const open = (c: Case) => c.state === 'found' || c.state === 'help' || c.state === 'part' || c.state === 'aboard';
/** 這艘船的求救：先找還沒結束的，沒有才是最近一次 */
export const caseOf = (L: Case[], v: Vessel) => { const M = L.filter(c => v.feats.has('case:' + c.id)); return M.find(open) ?? M[M.length - 1] ?? null; };
const put = (c: Case, t: number, s: State, x: string) => { c.state = s; c.log.push([t, x]); };
/** 回得了家嗎；只是估算，不會因此宣告失敗 */
export function trouble(v: Vessel): string { if (v.body.home && v.phase !== 'fly' || !v.crew || v.phase === 'dead' || v.phase === 'pad' || !v.body.home && v.phase === 'fly' && !v.inOrbit || v.thrustNow > 0 || v.food > 0 && v.larder() > 0) return ''; if (v.body.home && (!v.inOrbit || v.orbit.pe - v.body.radius < v.body.railAlt)) return ''; const n = need(v); return v.deltaV < n.dv * .95 ? `回家大約要 ${n.dv.toFixed(0)} m/s，只剩 ${v.deltaV.toFixed(0)} m/s` : ''; }
export function call(L: Case[], v: Vessel, ship: string, t: number): Case { const old = caseOf(L, v); if (old && open(old)) return old; const c: Case = { id: 'r' + (L.reduce((a, x) => Math.max(a, +x.id.slice(1) || 0), 0) + 1), own: true, nation: 'me', kind: 'stuck', ship, who: [...v.aboard ?? []], body: v.body.id, t, state: 'help', log: [[t, `${ship}在${v.body.name}發出求救`]] }; L.push(c); for (const f of [...v.feats]) if (f.startsWith('case:')) v.feats.delete(f); v.feats.add('help').add('case:' + c.id); return c; }
/** 還坐得下幾位：座艙加救援吊艙 */
export const room = (v: Vessel) => Math.max(0, v.seats + v.aero.insts.reduce((a, i) => a + (i.def.save ?? 0), 0) - v.guests - (v.aboard?.length ?? v.crew));
/** 兩艘船之間能不能走過去 */
export function bridge(a: Vessel, b: Vessel): { ok: boolean; why: string } | null {
  if (a === b || a.body !== b.body || a.phase === 'dead' || b.phase === 'dead' || !a.aboard || !b.aboard || a.aboard.length + b.aboard.length === 0) return null; const D = a.r.distanceTo(b.r), V = a.v.distanceTo(b.v), g = (v: Vessel) => v.phase === 'landed' || v.phase === 'fly' && v.wheels > 1 && v.radar() < 6; if (D > 400) return null;
  if (g(a) && g(b)) return D > 120 ? { ok: false, why: `還有 ${D.toFixed(0)} 公尺，再靠近一點才走得過去（120 公尺內）` } : Math.max(a.airVel(new Vector3()).length(), b.airVel(new Vector3()).length()) > .5 ? { ok: false, why: '先停穩' } : { ok: true, why: '' };
  if (a.phase !== 'fly' || b.phase !== 'fly' || g(a) || g(b)) return null; return D > 40 ? { ok: false, why: `還有 ${D.toFixed(0)} 公尺，要靠到 40 公尺內` } : V > 1 ? { ok: false, why: `速度差 ${V.toFixed(1)} m/s，要低於 1` } : { ok: true, why: '' };
}
/** 有人從遇險的船 a 上了 b：記進案子 */
function took(L: Case[], P: Person[], a: Vessel, b: Vessel, go: string[], bn: string, t: number) {
  let c: Case | null = caseOf(L, a); const relay = !c || !open(c); if (relay) c = L.find(x => open(x) && a.feats.has('carry:' + x.id) && !b.feats.has('case:' + x.id)) ?? null;   /* 接力：a 是先前接到人的船 */ if (!c || !open(c)) return; const C = c, got = go.filter(x => C.who.includes(x)), left = a.aboard!.filter(x => C.who.includes(x)); if (!got.length) return;
  c.by = bn; b.feats.add('helped').add('carry:' + c.id); for (const h of b.aboard!) { const p = P.find(q => q.id === h); if (p && !c.who.includes(h)) for (const g of got) if (!p.saved.includes(g)) p.saved.push(g); } for (const g of got) { const p = P.find(q => q.id === g); if (p) p.by = bn; }
  put(c, t, relay ? c.state : left.length ? 'part' : 'aboard', `${got.map(g => P.find(q => q.id === g)?.name ?? g).join('、')}上了${bn}`); if (!left.length && !relay) a.feats.delete('help');
}
/** 兩艘船同時換人：看換完以後坐不坐得下，所以兩邊都滿座也能對換。坐不下的留在原地；回傳 [從 a 過去的, 從 b 過來的] */
export function swap(L: Case[], P: Person[], a: Vessel, b: Vessel, A: string[], B: string[], an: string, bn: string, t: number): [string[], string[]] {
  if (!bridge(a, b)?.ok) return [[], []]; const x = [...new Set(A)].filter(i => a.aboard!.includes(i)), y = [...new Set(B)].filter(i => b.aboard!.includes(i)), ra = room(a), rb = room(b);
  for (;;) if (y.length - x.length > ra) y.pop(); else if (x.length - y.length > rb) x.pop(); else break;
  if (!x.length && !y.length) return [x, y]; const la = a.aboard!.filter(i => !x.includes(i)), lb = b.aboard!.filter(i => !y.includes(i)); a.board([...la, ...y]); b.board([...lb, ...x]); took(L, P, a, b, x, bn, t); took(L, P, b, a, y, an, t); return [x, y];
}
/** 搬人。只搬真的在 a 上的，坐不下的留在原地；回傳搬成功的 */
export const move = (L: Case[], P: Person[], a: Vessel, b: Vessel, ids: string[], bn: string, t: number): string[] => swap(L, P, a, b, ids, [], '', bn, t)[0];
/** 這個人在求救之後平安回到暖汐了嗎。舊存檔沒有名單，就看履歷和當時的日誌 */
const isBack = (c: Case, P: Person[], x: string) => !!c.back?.includes(x) || c.log.some(l => l[1].endsWith(`回到暖汐（${x}）`)) || !!P.find(p => p.id === x)?.trips.some(q => q.end === 'home' && q.t + q.days * DAY >= c.t - 1);
/** 看每個案子走到哪了。home：剛平安落地的船；fleet：還在外面的船。回傳剛結案的 */
export function review(L: Case[], P: Person[], fleet: Vessel[], home: Vessel | null, homeName: string, t: number): Case[] {
  const done: Case[] = [], nm = (I: string[]) => I.map(x => P.find(p => p.id === x)?.name ?? x).join('、'); for (const c of L) {
    if (!open(c) || c.state === 'found' || !c.who.length) continue; const gone = (x: string) => !!P.find(p => p.id === x)?.gone, now = home ? c.who.filter(x => home.aboard?.includes(x)) : [];
    for (const x of now) if (!isBack(c, P, x)) { (c.back ??= []).push(x); c.log.push([t, `${nm([x])}回到暖汐（${x}）`]); }
    const lost = c.who.filter(gone), safe = c.who.filter(x => !gone(x) && isBack(c, P, x)); if (safe.length + lost.length < c.who.length || c.who.some(x => !safe.includes(x) && fleet.some(v => v.aboard?.includes(x)))) continue;
    if (!safe.length) put(c, t, 'lost', '全員失去聯絡'); else if (lost.length) put(c, t, 'half', `${nm(safe)}${c.by ? `跟著${homeName || c.by}` : '靠自己的力量'}回來了，${nm(lost)}沒有回來`); else put(c, t, c.by ? 'safe' : 'self', c.by ? `全部跟著${homeName || c.by}平安落地` : '靠自己的力量回來了'); done.push(c);
  } return done;
}
/** 救回幾成的人：獎勵照這個比例算 */
export const share = (c: Case, P: Person[]) => c.state === 'safe' ? 1 : c.state === 'half' ? c.who.filter(x => !P.find(p => p.id === x)?.gone).length / c.who.length : 0;
/** 別國求援：一次最多一件，先通知、說清楚風險和期限 */
export function crisis(L: Case[], P: Person[], month: number, t: number, seed: number, able: boolean): Case | null {
  for (const c of L) if (!c.own && open(c) && !c.who.length) close(c, t, 'other', '對方自己解決了');   // 舊版可能發出沒有人的求援，會一直擋住後面的
  if (!able || L.some(c => !c.own && open(c))) return null; const last = Math.max(-9, ...L.filter(c => !c.own).map(c => Math.floor(c.t / (382 / 12 * DAY)))); if (month - last < 4) return null; const h = Math.abs(Math.sin(seed * 12.9898 + month * 78.233) * 43758.5453) % 1; if (h > .34) return null;
  const N = L.filter(c => !c.own).length, nation = ['north', 'sand', 'iron'][N % 3], kind = nation === 'sand' ? 'power' : 'boat', id = 'r' + (L.reduce((a, x) => Math.max(a, +x.id.slice(1) || 0), 0) + 1), who: string[] = [], ship = nation === 'north' ? '極光返回艙' : nation === 'iron' ? '重錨七號' : '白帆站';
  for (const k of [0, 1]) { const p = fresh(`${id}-${k}`, farName(P, nation), (['pilot', 'eng', 'sci', 'med'] as Job[])[(N + k) % 4], 20 + N * 2 + k, 'guest'); p.far = nation; P.push(p); who.push(p.id); }
  const c: Case = { id, own: false, nation, kind, ship, who, body: 'home', t, until: t + 120 * DAY, state: 'found', log: [[t, `${ship}發出求援`]] }; L.push(c); return c;
}
/** 求援的船本身。第一次有人答應才放進星圖 */
export function wreckOf(c: Case, t: number): Vessel { const st = c.kind === 'power', v = new Vessel(st ? make(c.ship, [], ['dock', 'pod3', 'batL', ['tank1', { p: 'panelX', y: 0, a: 0, n: 2 }]]) : make(c.ship, ['chute'], ['pod3', 'dec', 'tank2', 'night'])); v.t = t; orbit(v, BODY[c.body], st ? 210_000 : 172_000, st ? 205_000 : 160_000, st ? 2.4 : .7, 1.1); v.fuel = v.fuel.map(() => 0); v.charge = 0; v.feats.clear(); v.feats.add('help').add('case:' + c.id).add('wreck:' + c.ship); v.events.length = 0; v.sas = 'hold'; v.throttle = 0; v.board([...c.who]); return v; }
/** 站體恢復供電了嗎：接上來的船把電送到，或工程師在旁邊修好 */
export const powered = (v: Vessel, c: Case) => c.kind === 'power' && v.feats.has('case:' + c.id) && (v.feats.has('dock') && v.charge > 20 || v.feats.has('rewired'));
export function close(c: Case, t: number, s: State, x: string) { if (!open(c)) return false; put(c, t, s, x); return true; }
