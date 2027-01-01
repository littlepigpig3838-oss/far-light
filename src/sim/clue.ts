import { Vector3 } from 'three';
import { BODY } from './bodies.ts';
/** 未知線索：散落在各星球上的舊燈塔。先在星圖上看到「不明反光」，走近才知道是什麼，每一座會指向下一座 */
export interface Clue { id: string; body: string; /** 經緯度（度） */ lat: number; lon: number; /** 還沒去時的傳聞 */ rumor: string; title: string; text: string; next: string }
export const CLUES: Clue[] = [
  { id: 'near', body: 'near', lat: 14, lon: 62, rumor: '測繪照片上，有一個太亮、太直的影子。', title: '第一座燈塔', text: '十四公尺高，表面沒有一粒灰。門廳的牆上刻著一排小小的貓，每一隻的額頭都有一盞燈。\n\n和我們一樣。可是我們的祖先，連船都還沒造出來。', next: '塔頂的光束朝著一個方向，那裡是赭原。' },
  { id: 'rust', body: 'rust', lat: -9, lon: 140, rumor: '沙暴過後，峽谷邊露出一截白色的東西。', title: '被沙埋住的燈塔', text: '這一座被風沙推歪了。牆上的畫裡，貓們站在海邊，海正在退走。\n\n最後一格誰也不在，只有一盞留在原地的燈。', next: '基座刻著一顆被雲包住的星球：霧海。' },
  { id: 'mist', body: 'mist', lat: 21, lon: -75, rumor: '雷達回波裡，島上有一個完美的圓。', title: '霧裡的燈塔', text: '它還亮著。每十一秒一次，光只能照出五十步，但它一直亮著。\n\n這次的畫很簡單：一隻貓把手掌放在另一隻貓的額頭上。', next: '地上有四圈同心的環，像是環冠。' },
  { id: 'rime', body: 'rime', lat: -32, lon: 18, rumor: '冰層底下有一點固定的光，不會隨裂縫移動。', title: '冰上的燈塔', text: '塔腳凍在冰裡，冰下是海。儀器聽見海裡有很輕的回聲，也是十一秒一次。\n\n有什麼東西，正在回答這座塔。', next: '塔頂的光束指著很暗、很遠的天區。' },
  { id: 'veil', body: 'veil', lat: 38, lon: 101, rumor: '甲烷湖的倒影裡，多了一座岸上沒有的塔。', title: '湖邊的燈塔', text: '牆上不是畫，是一張星圖。每一顆他們去過的星球，都點了一盞小燈。\n\n最外面那顆旁邊，刻著一個字。語言學家花了三天，說那個字的意思大概是「等」。', next: '最外面那顆，就是遠燈。' },
  { id: 'lamp', body: 'lamp', lat: 6, lon: -20, rumor: '每 11 秒一次的訊號，就從這裡發出來。', title: '最後一盞燈', text: '門開著。裡面有一張椅子，朝著太陽的方向，也就是家的方向。\n\n牆上寫著：「我們走得太遠，額頭的燈一盞一盞暗了。後來發現，只要有誰在另一頭點燈，它就不會滅。所以我們沿路點了這些燈。看到的貓，請繼續。」\n\n椅子旁邊，有一盞沒有點過的新燈。', next: '' },
];
const D = Math.PI / 180;
/** 地表座標裡的方向（和星圖的經緯線一致） */
export const dirOf = (c: Clue) => new Vector3(Math.cos(c.lat * D) * Math.cos(c.lon * D), Math.sin(c.lat * D), -Math.cos(c.lat * D) * Math.sin(c.lon * D));
/** 有海的星球，塔不能站在水裡：往附近找一塊夠高的平地 */
const cache = new Map<string, Vector3>();
export function spotOf(c: Clue): Vector3 { let r = cache.get(c.id); if (r) return r; const B = BODY[c.body], d0 = dirOf(c), e = new Vector3(0, 1, 0).cross(d0).normalize(), n = d0.clone().cross(e); let best = 1e9; r = d0; for (let i = 0; i < 900; i++) { const a = i * 2.4, k = Math.sqrt(i) * .0035, d = d0.clone().addScaledVector(e, Math.cos(a) * k).addScaledVector(n, Math.sin(a) * k).normalize(), h = B.height(d); if (B.sea && h < 12) continue; let s = 0; for (const [x, y] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) s = Math.max(s, Math.abs(B.height(d.clone().addScaledVector(e, x * 25 / B.radius).addScaledVector(n, y * 25 / B.radius).normalize()) - h) / 25); const q = s + k * 4; if (q < best) { best = q; r = d; } if (s < .04) break; } cache.set(c.id, r); return r; }
