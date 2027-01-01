/** 家鄉設施：做到某件事才能蓋，蓋好以後園區看得到，也真的有用 */
export interface Hist { mine: Record<string, number>; launches: number; rec: number; depot: number; /** 倉庫裡飛過又回來的 */ back: number; samples: number; techs: number; flights: number; rescues: number; lost: number; best: Record<string, number> }
export interface Fac { id: string; n: string; cost: number; ok: (h: Hist) => boolean; when: string; look: string; use: string }
export const FACS: Fac[] = [
  { id: 'hall', n: '大型組裝廠', cost: 220, ok: h => h.mine.space !== undefined || h.mine.sat !== undefined || h.techs >= 9, when: '有東西到過太空', look: '木棚換成 60 公尺高的組裝廠，大門通到發射台', use: '準備發射的天數少三成' },
  { id: 'net', n: '衛星管制中心', cost: 160, ok: h => h.mine.sat !== undefined, when: '第一顆衛星入軌', look: '北邊蓋起長屋，屋頂有三座天線', use: '所有天線的距離多兩成，還能管理據點和補給航線' },
  { id: 'rec', n: '回收場', cost: 120, ok: h => h.rec > 0 || h.back > 0, when: '第一次安全回收', look: '西側多一座棚架，回收的火箭躺在架子上', use: '倉庫零件的整備費少三成' },
  { id: 'arms', n: '托臂塔', cost: 240, ok: h => h.rec >= 2 || h.techs >= 20, when: '安全回收兩次', look: '回收坪旁立起 66 公尺高塔，兩支長臂能上下移動', use: '推進節不用裝腳架，飛回來由塔抱住；整備費再少一半' },
  { id: 'museum', n: '太空博物館', cost: 90, ok: h => Object.keys(h.mine).length > 0 || h.rec > 0 || h.samples > 0, when: '第一次達成里程碑、回收，或帶回樣本', look: '議會廳前面開了一棟玻璃展廳，門口立著第一枚火箭', use: '展出樣本、信件和代表照，每月門票 +12' },
  { id: 'lab', n: '觀測研究棟', cost: 200, ok: h => h.samples > 0 || h.mine.nearBy !== undefined || h.techs >= 14, when: '帶回第一份樣本，或飛越近月', look: '西邊草坡上多一座小圓頂和觀測棚', use: '實驗、委託和飛行教訓的知識多一成' },
  { id: 'pad2', n: '第二發射台', cost: 380, ok: h => h.mine.crewOrbit !== undefined || h.mine.dock !== undefined || h.rescues > 0, when: '載人繞行、太空對接，或救過一次人', look: '發射台南邊多一座小型發射架', use: '先把一艘船準備好放著，要用的時候當天就能發射' },
  { id: 'view', n: '海邊觀景台', cost: 140, ok: h => h.flights > 0 || h.mine.nearWalk !== undefined || h.mine.station !== undefined, when: '開始載客，或完成登月、太空站', look: '發射場旁有看台、旗子和停車場', use: '載客收入多一成。攝影時能從看台拍發射' },
];
export const FAC = Object.fromEntries(FACS.map(f => [f.id, f]));
/** 已經玩到後面的人，做到的都直接有 */
export const grant = (h: Hist): string[] => FACS.filter(f => f.ok(h)).map(f => f.id);
export const has = (b: Record<string, number>, id: string) => id in b;
