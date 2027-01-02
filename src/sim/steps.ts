import type { Vessel } from './vessel.ts'; import type { Advice } from './guide.ts'; import { PART } from './parts.ts';
/** 一步一步的飛行引導：一次只給一件事，做完才換下一件。條件只看船的狀態，提早做也算數 */
export interface Step { coast?:'landing'; /** 內容照當下的飛行建議走 */ live?: boolean; /** 現在要做的事 */ t: string; /** 完成後打勾的短句 */ ok: string; why: string; key?: { k: string; code: string; n: string }; done(s: Vessel): boolean; /** 等待時的進度 0～1 與說明 */ bar?(s: Vessel): [number, string] }
const O = { k: 'O', code: 'KeyO', n: '做實驗' }, SP = (n: string) => ({ k: '空白鍵', code: 'Space', n }), vs = (s: Vessel) => s.airVel().dot(s.up()), m = (x: number) => x < 1000 ? `${Math.max(0, x).toFixed(0)} 公尺` : `${(x / 1000).toFixed(1)} 公里`;
const over = (s: Vessel) => s.phase === 'landed' || s.phase === 'splashed', sci = (s: Vessel) => s.L.insts.some(i => i.def.sci), hi = (s: Vessel) => [...s.feats].some(f => f.startsWith('sci@') && +f.slice(4) >= 1);
const ground = (): Step => ({ t: '在地面做一次實驗', ok: '量好地面的數字了', why: '先知道地面幾度，等一下在高空量到的數字才有得比。', key: O, done: s => s.feats.has('sci') || s.phase !== 'pad' });
const land = (): Step => ({ coast:'landing',t: '等它落地，不用按任何鍵', ok: '平安落地', why: '太慢的話，按 . 可以加快時間，按 , 變慢。', done: over, bar: s => [1 - s.radar() / Math.max(1, s.maxAlt), `離地 ${m(s.radar())}`] });
/** 替這艘船排好步驟；軌道飛行太長，改用 stage() 分段 */
export function plan(s: Vessel, goal = 1000): Step[] | null {
  if (!s.body.home || s.crew || s.wheels > 1) return null; const eng = s.L.insts.filter(i => i.def.engine), chute = s.L.insts.some(i => i.def.chute), out: Step[] = [];
  if (s.hasLift && !eng.length) {
    const top = (q: Vessel) => q.fillK > .98 && q.maxAlt > 300 && vs(q) < .7; if (sci(s)) out.push(ground());
    out.push({ t: '替氣球充氣', ok: '氣球充氣了', why: '氣球裡的氣體比空氣輕。浮力大過重量，它就會自己飄起來。', key: SP('充氣'), done: q => q.deployed || q.phase !== 'pad' });
    out.push({ t: `等它飄到 ${m(goal)}，不用按任何鍵`, ok: '夠高了', why: '太慢的話，按 . 可以加快時間，按 , 變慢。', done: q => q.maxAlt >= goal || q.phase === 'fly' && top(q) || over(q) || q.phase === 'fly' && !q.deployed, bar: q => [q.alt / goal, q.phase === 'pad' ? q.fillK > .98 ? '太重了，飄不起來。按 Esc，選「回組裝大樓」拿掉零件' : '充氣中' : `高度 ${m(q.alt)}`] });
    if (sci(s)) out.push({ t: '在高空再做一次實驗', ok: '高空的數字也有了', why: '和地面比一比：這裡比較冷，空氣也比較少。', key: O, done: q => hi(q) || over(q) || !q.deployed && q.alt < 1000 || q.maxAlt < 1000 });
    if (chute) out.push({ t: '讓降落傘準備好', ok: '降落傘準備好了', why: '現在還不會張開。等一下開始往下掉，它會自己打開。', key: SP('準備降落傘'), done: q => q.chute !== 'packed' || over(q) });
    out.push({ t: '收起氣球，開始下降', ok: '開始下降', why: '沒有浮力，重力就會把它帶回家。', key: { k: 'K', code: 'KeyK', n: '收起氣球' }, done: q => !q.deployed && q.phase !== 'pad' || over(q) }); out.push(land()); return out;
  }
  if (!eng.length || eng.some(i => !i.def.solid) || !chute) return null; if (sci(s)) out.push(ground());   // 只用固態推進的小火箭
  s.stages.forEach((st, k) => {
    const P = st.map(u => PART[s.L.insts.find(i => i.u === u)?.def.id ?? '']).filter(Boolean), e = P.some(p => p.engine), c = P.some(p => p.chute), gone = (q: Vessel) => q.stage > k || over(q);
    if (c) { out.push({ t: '等它飛到最高點，不用按任何鍵', ok: '到最高點了', why: '燃料用完以後，它還會靠衝力往上滑一段。', done: q => q.phase === 'fly' && q.met > 3 && vs(q) < 12 || over(q), bar: q => [1 - Math.max(0, vs(q)) / Math.max(60, q.maxSpeed), `高度 ${m(q.alt)}`] }); if (sci(s)) out.push({ t: '趁最平穩的時候做實驗', ok: '高空的數字有了', why: '快要往下掉的這一刻最安靜，量得最準。', key: O, done: q => hi(q) || over(q) || q.maxAlt < 1000 || q.alt < 1000 }); }
    out.push(c ? { t: '讓降落傘準備好', ok: '降落傘準備好了', why: '速度夠慢時，它會自己打開。', key: SP('準備降落傘'), done: q => q.chute !== 'packed' || over(q) } : e ? { t: k ? '丟掉空的那一節，點燃下一節' : '點火升空', ok: k ? '下一節點燃了' : '升空了', why: k ? '空殼只是重量，丟掉才飛得快。' : '固態火箭一點燃就停不下來，會一路燒到完。', key: SP(k ? '下一節' : '點火'), done: gone } : { t: '分離空的推進器', ok: '推進器分開了', why: '少了空殼，降落傘才撐得住儀器。', key: SP('分離'), done: gone });
    if (e) out.push({ t: '等燃料燒完，不用按任何鍵', ok: '燃料燒完了', why: '尾翼會讓它自己保持筆直。', done: q => q.stage > k + 1 || over(q) || q.phase === 'fly' && q.met > 1 && q.thrustNow <= 0 && !st.some(u => (q.solid.get(u) ?? 0) > 1 && q.lit.has(u) && q.L.insts.some(i => i.u === u && q.on(i))), bar: q => [q.met / 20, `高度 ${m(q.alt)}`] });
  }); out.push(land()); return out;
}
/** 走到第幾步。只會往前，不會倒退 */
export class Walk { i = 0; list: Step[] | null = null; private of: Vessel | null = null; /** 剛完成的那一步 */ last = ''; look(s: Vessel, goal?: number): boolean { if (this.of !== s) { this.of = s; this.i = 0; this.last = ''; this.list = plan(s, goal); this.skip(s); this.last = ''; return false; } return this.skip(s); } private skip(s: Vessel) { const a = this.i; while (this.list && this.i < this.list.length && this.list[this.i].done(s)) this.last = this.list[this.i++].ok; return this.i > a; } get now() { return this.list?.[this.i] ?? null; } }
/** 軌道飛行的八個段落。教學時顯示「第幾步」 */
export const LEGS = ['點火升空', '往上爬，慢慢往東轉', '滑行到最高點', '橫向加速，進入軌道', '繞母星一圈', '減速，準備回家', '只留下返回艙', '開傘落地'];
/** 現在在哪一段。只往前走，不會因為一時的狀態倒退 */
export function leg(s: Vessel, a: Advice): number { return s.leg = s.phase === 'pad' ? 0 : Math.max(s.leg, now(s, a)); }
function now(s: Vessel, a: Advice): number {
  if (s.phase === 'pad') return 0; const t = a.text; if (s.orbited && s.orbit.pe - s.body.radius > 70_000) return /逆行減速|就是現在/.test(t) ? 5 : 4; if (/降落傘|開傘/.test(t)) return 7; if (/分離推進節|重返|隔熱盾/.test(t)) return 6; if (/逆行點火/.test(t)) return 5; if (/地平線方向/.test(t)) return 3; if (/關閉引擎|滑行/.test(t)) return 2; return 1;
}
