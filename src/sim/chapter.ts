/** 章節：每章一個近期目標，加兩個可選的。做過就自動算，也能跳過 */
import { BODIES } from './bodies.ts';
export interface Ctx { mine: Record<string, number>; best: Record<string, number>; tech: Set<string>; samples: number; rec: number; towers: number; allTowers: number; bases: number; runs: number; rescues: number; ties: number; far: number; end: boolean; oldHome: boolean; oldSat: boolean; shift: boolean; joint: boolean; light: boolean; /** 重讀過燈塔紀錄 */ readT: number; /** 生涯任務紀錄 */ jobs: Record<string, number>; /** 點亮了哪幾座塔 */ lit: string[]; /** 親手降落過的星球 */ lands: string[] }
export type Go = 'build' | 'jobs' | 'tech' | 'shop' | 'race' | 'yard' | 'log' | 'crew';
export interface Aim { t: string; go: Go; ok: (c: Ctx) => boolean; design?: string }
export interface Chap { id: string; n: string; line: string; main: Aim; alt: [Aim, Aim] }
const J = (c: Ctx, k: string) => !!c.jobs['job:' + k], M = (c: Ctx, k: string) => c.mine[k] !== undefined;
/** 站得上去的其他行星，衛星不算 */ const PLANETS = BODIES.filter(b => b.parent?.id === 'sun' && !b.home && !b.gas).map(b => b.id);
export const CHAPS: Chap[] = [
  { id: 'c1', n: '第一章・海風', line: '先知道天上有多冷，再想怎麼上去。', main: { t: '讓儀器升上高空，帶著讀數回家', go: 'build', ok: c => J(c, 'a-read') || M(c, 'high') || M(c, 'space') }, alt: [{ t: '到研究院學「探空火箭」', go: 'tech', ok: c => c.tech.has('rocket1') }, { t: '上一堂飛行學校的課', go: 'crew', ok: c => Object.keys(c.best).some(k => k.startsWith('medal:')) }] },
  { id: 'c2', n: '第二章・點火', line: '點著以後就停不下來。要先想好怎麼回來。', main: { t: '讓一枚火箭平安回收', go: 'build', ok: c => c.rec > 0 || J(c, 'b-back') || M(c, 'sat') }, alt: [{ t: '飛到 10 公里高', go: 'build', ok: c => M(c, 'high') || M(c, 'space') }, { t: '學會液態引擎', go: 'tech', ok: c => c.tech.has('liquid') }] },
  { id: 'c3', n: '第三章・天外', line: '繞一圈回來，家還在原來的地方。', main: { t: '把第一顆衛星留在天上', go: 'build', design: '小信使', ok: c => M(c, 'sat') }, alt: [{ t: '載一位組員上太空，平安回家', go: 'build', ok: c => M(c, 'crew') }, { t: '在載具廠做一顆衛星，裝上火箭送上軌道', go: 'shop', ok: c => c.best.podUp > 0 || M(c, 'nearBy') || M(c, 'rust') || c.best.seenFar > 0 }] },
  { id: 'c4', n: '第四章・月光', line: '近月上有一盞燈，每 11 秒亮一次。', main: { t: '降落近月', go: 'build', design: '望月', ok: c => M(c, 'nearLand') }, alt: [{ t: '解開近月的燈塔', go: 'log', ok: c => c.lit.includes('near') }, { t: '帶一塊石頭回家', go: 'build', ok: c => c.samples > 0 }] },
  { id: 'c5', n: '第五章・留下來', line: '不是去一趟就走，是有人在那裡過夜。', main: { t: '建立一個據點', go: 'yard', ok: c => c.bases > 0 || M(c, 'station') }, alt: [{ t: '讓補給航線送到三趟', go: 'yard', ok: c => c.runs >= 3 }, { t: '接回一組求救的人', go: 'crew', ok: c => c.rescues > 0 }] },
  { id: 'c6', n: '第六章・遠航', line: '風暴、雲海、冰原，每個地方都要換一種船。', main: { t: '降落在另一顆行星', go: 'build', ok: c => M(c, 'rustLand') || M(c, 'mist') || PLANETS.some(b => c.lands.includes(b)) }, alt: [{ t: '解開三座燈塔', go: 'log', ok: c => c.towers >= 3 }, { t: '抵達環冠', go: 'build', ok: c => M(c, 'ring') }] },
  { id: 'c7', n: '第七章・回聲', line: '他們留下的不是答案，是問候。', main: { t: '找到訊號的來源', go: 'log', ok: c => M(c, 'lamp') }, alt: [{ t: '和另一個國家談成一件事', go: 'race', ok: c => c.ties > 0 }, { t: '點亮六座塔', go: 'log', ok: c => c.towers >= c.allTowers }] },
  { id: 'c8', n: '終章・請繼續', line: '回到海邊。奶奶以前就站在那裡。', main: { t: '在暖汐的海岸親自回應', go: 'log', ok: c => c.end }, alt: [{ t: '重讀檔案館裡的燈塔紀錄', go: 'log', ok: c => c.readT > 0 }, { t: '看看各國寄來的信', go: 'log', ok: c => c.far > 0 }] },
];
/** 終章之後三條路，各有可以做完的事 */
export const AFTER: { id: string; n: string; line: string; aims: Aim[] }[] = [
  { id: 'back', n: '回到舊地方', line: '以前急著往前，有些地方只看了一眼。', aims: [{ t: '點亮六座塔', go: 'log', ok: c => c.towers >= c.allTowers }, { t: '重返第一次登陸的地方', go: 'build', ok: c => c.oldHome }, { t: '靠近一艘一年以前的船，替它做最後一次檢查', go: 'build', ok: c => c.oldSat }] },
  { id: 'live', n: '讓基地長期運作', line: '燈一直亮著，因為有人記得換班。', aims: [{ t: '補給航線累計送到十趟', go: 'yard', ok: c => c.runs >= 10 }, { t: '完成一次據點輪班', go: 'yard', ok: c => c.shift }, { t: '和鐵潮共用鐵砧站', go: 'race', ok: c => c.joint }] },
  { id: 'light', n: '把光送得更遠', line: '選一段話，交給一艘不會回來的船。', aims: [{ t: '選好要帶走的訊息', go: 'log', ok: c => c.best.msg > 0 }, { t: '飛出太陽系', go: 'build', design: '漂流瓶', ok: c => M(c, 'beyond') }, { t: '傳回最後一次測量', go: 'build', ok: c => c.light }] },
];
export function chapter(c: Ctx, skip: Record<string, number>): { i: number; ch: Chap } | null { const i = CHAPS.findIndex(h => !(h.id in skip) && !h.main.ok(c)); return i < 0 ? null : { i, ch: CHAPS[i] }; }
