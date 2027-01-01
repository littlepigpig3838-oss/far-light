/** 熟練度：同一件事自己做成功兩次，教學就只留下一步要做什麼 */
import type { Vessel } from './vessel.ts';
export const SKILLS = { stage: '分節', sci: '做實驗', chute: '開傘', orbit: '入軌', dock: '對接', land: '著陸', eva: '出艙', sample: '採樣' } as const; export type Skill = keyof typeof SKILLS; export const KNOWN = 2;
type Book = Record<string, number>;
export const skilled = (b: Book, k: Skill | '') => !!k && (b['sk:' + k] ?? 0) >= KNOWN;
/** 這趟已經做到哪些事 */
export function doneNow(s: Vessel): Skill[] { const f = (x: string) => s.feats.has(x), L: Skill[] = []; if (s.stage > 1 && s.phase !== 'pad') L.push('stage'); if (f('sci')) L.push('sci'); if ((s.phase === 'landed' || s.phase === 'splashed') && s.met > 5) { if (s.chute === 'open' || s.chute === 'down') L.push('chute'); if (!s.body.home) L.push('land'); } if (s.orbited) L.push('orbit'); if (f('dock')) L.push('dock'); if (f('sample')) L.push('sample'); return L; }
/** 一趟只記一次 */
export function learn(b: Book, had: string[], now: Skill[]) { for (const k of now) if (!had.includes(k)) { had.push(k); b['sk:' + k] = (b['sk:' + k] ?? 0) + 1; } }
/** 眼前這一步屬於哪一種本事 */
export function about(s: Vessel, code: string, text: string): Skill | '' { if (code === 'KeyO') return 'sci'; if (/降落傘|開傘/.test(text)) return 'chute'; if (s.mate && s.mate.body === s.body && s.phase === 'fly') return 'dock'; if (/旗|採樣/.test(text)) return 'sample'; if (/出艙/.test(text)) return 'eva'; if (code === 'Space' && s.phase !== 'pad') return 'stage'; if (!s.body.home && s.phase === 'fly' && /降|煞|著陸/.test(text)) return 'land'; return s.body.home && (s.phase === 'pad' || s.phase === 'fly' && !s.orbited) && (s.dv0 > 2900 || s.deltaV > 2900) ? 'orbit' : ''; }
/** 就算關掉一般提示也一定要說的事 */
export const urgent = (t: string) => /危險|撞|來不及|燃料不|沒有燃料|過熱|太熱|沒電|沒有電|失去|回不|飛不到|太快|往下掉/.test(t);
