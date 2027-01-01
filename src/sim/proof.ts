/** 少數高階科技要先拿出實際證據：做過才知道怎麼做。每一項都有兩條路，用前一階的設備就做得到 */
import { isBase } from './station.ts'; import type { Vessel } from './vessel.ts';
export interface Way { id: string; text: string; how: string; /** 走這條路用到的零件，以及要到得了哪裡 */ parts: string[]; tech: string[] }
export interface Proof { way: string; t: number; ship: string }
export const PROOF: Record<string, { ask: string; ways: Way[] }> = {
  comm2: { ask: '先證明訊號真的能從遠方傳回來', ways: [
    { id: 'near', text: '從近月傳回一份實驗資料', how: '帶一個儀器和碟形天線飛到近月，連得上家時按 O。無人也可以。', parts: ['dish'], tech: ['comm'] },
    { id: 'relay', text: '有兩顆通訊衛星時，傳回一次實驗資料', how: '軌道上先留兩顆帶碟形天線、有電的衛星，再從太空做一次實驗傳回來。', parts: ['dish'], tech: ['comm', 'orbit1'] } ] },
  mineT: { ask: '先證明那裡真的有冰', ways: [
    { id: 'spec', text: '驗出水冰', how: '到近月的南極或北極，用光譜儀按 O，在軌道上飛過也行；用探冰雷達就要先降落。無人也可以，只要資料傳得回來。', parts: ['spec', 'gpr'], tech: ['lab'] },
    { id: 'sample', text: '帶回一份含冰的樣本', how: '在有冰的地方採樣，平安帶回暖汐。', parts: ['claw2', 'arm'], tech: ['lab', 'rover1'] } ] },
  station2: { ask: '先證明有人能在上面住下來', ways: [
    { id: 'supply', text: '替有人的太空站補給一次', how: '把裝著補給的船對接到有人的太空站，至少送上十天份。', parts: ['store', 'dockS'], tech: ['station', 'dockT'] },
    { id: 'stay', text: '在太空站住滿五天，再做一次實驗', how: '載人太空站在軌道上住滿五天，然後按 O 做實驗。', parts: ['crew'], tech: ['station'] } ] },
};
const ICY = /水冰的指紋|地下有冰/, ICE = /冰/;
/** 做完一次實驗能證明什麼。sent：資料有沒有傳回家；sats：這時軌道上帶碟形天線、有電的其他衛星有幾顆 */
export function provesBy(s: Vessel, texts: string[], sent: boolean, sats: number): [string, string][] {
  const out: [string, string][] = []; if (!sent) return out;
  if (s.body.id === 'near') out.push(['comm2', 'near']); if (sats >= 2 && s.phase === 'fly' && s.density() <= 0) out.push(['comm2', 'relay']);
  if (texts.some(t => ICY.test(t)) || /* 光譜儀從軌道上往下看就行；探冰雷達要停在地面 */ !s.body.home && s.ice > .2 && s.aero.insts.some(i => i.def.sci === 'spec' || i.def.sci === 'ice' && s.phase === 'landed')) out.push(['mineT', 'spec']);
  if (s.phase === 'fly' && isBase(s) && s.stay >= 5) out.push(['station2', 'stay']); return out;
}
/** 樣本還在船上、只把分析結果傳回來的紀錄；不能當成帶回實物 */ export const REMOTE = '（分析紀錄）';
/** 舊存檔只留下文字紀錄：認得出來的就採認，認不出來就算沒有，不亂猜 */
export function adopt(sci: Record<string, string>, museum: string[]): [string, string][] { // museum：真的帶回家的標本
  const out: [string, string][] = []; if (Object.keys(sci).some(k => k.split(':')[1] === 'near')) out.push(['comm2', 'near']); if (Object.values(sci).some(t => ICY.test(t))) out.push(['mineT', 'spec']); if (museum.some(n => ICE.test(n) && !n.endsWith(REMOTE))) out.push(['mineT', 'sample']); return out;
}
