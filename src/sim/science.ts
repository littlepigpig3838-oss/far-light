import {profileObservations} from './tech-atlas.ts';
import {crewFieldFind} from './crew-duty.ts';
import type { Vessel } from './vessel.ts'; import type { Sci } from './parts.ts'; import { HOMEB, NEAR, SUN } from './bodies.ts'; import { ATMO } from './universe.ts';
import { Vector3 } from 'three';
export type Sit = 'land' | 'air' | 'low' | 'high';
export const SIT: Record<Sit, string> = { land: '地表', air: '大氣中', low: '低軌道', high: '高空' };
const NAME: Record<Sci, string> = { temp: '溫度', baro: '氣壓', grav: '重力', quake: '地震', goo: '苔蘚', spec: '光譜', mag: '磁場', dust: '塵埃', ice: '地下冰', mic: '聲音', uv: '氣輝' };
/** 現在的處境：同一個處境只有第一次做實驗算新發現 */
export function situation(s: Vessel): Sit { return s.phase !== 'fly' ? 'land' : s.alt < (s.body.home ? ATMO.top : s.body.atm?.top ?? 0) ? 'air' : s.alt < s.body.radius * .6 ? 'low' : 'high'; }
/** 離母星多遠 */
export function homeDist(s: Vessel) { const p = new Vector3(); s.body.pos(s.t, p).add(s.r); return Math.max(0, p.length() - HOMEB.radius); }
export interface Find { key: string; name: string; text: string }
const FAR_SAY: Record<string, Partial<Record<Sci, string>>> = {
  sun: { temp: '隔熱層外面燙得能煎蛋，轉到背光面又立刻結霜。', baro: '指針完全不動。', grav: '這裡只剩太陽拉著你，連行星都是客人。', goo: '一整天都是白天。新葉長得很快，也黃得很快。', spec: '氫和氦，還有幾條很細的鐵線。所有的光都從這裡來。', mag: '太陽風把磁力線拉成一條長長的螺旋。', dust: '好久才撞上一粒。每一粒都比暖汐還老。' },
  rust: { temp: '白天零下 20 °C，天一黑就掉到零下 80 °C。', baro: '空氣只有家裡的十三分之一，傘要開得早。', grav: '走路像踩在彈簧上。', quake: '遠處有沙丘整片滑落，低低地響了一陣。', goo: '沙塵遮光，苔蘚把葉片轉向天空最亮的那邊。', spec: '氧化鐵蓋過一切，但峽谷底下有黏土，那裡曾經有水。', mag: '磁場一塊一塊的，是地殼記住了很久以前的樣子。', dust: '塵粒細得像麵粉，久久不落。', ice: '往下 3 公尺有一層髒冰。' },
  mist: { temp: '地表 58 °C，又濕又悶，連夜裡也不降溫。', baro: '氣壓是家裡的四倍，一把小傘就夠了。', grav: '比家裡輕一點點。', quake: '海底火山一整天都在低聲咕嚕。', goo: '苔蘚長得飛快，瓶蓋都頂起來了。', spec: '霧裡有水、二氧化碳和一點硫。藍光幾乎透不下來。', mag: '磁場很弱，自轉太慢了。', dust: '不是灰塵，是細細的鹽霧。', ice: '這裡只有熱泉，沒有冰。' },
  ring: { temp: '雲頂零下 140 °C，越往下越熱。', baro: '再往下，任何船都會被壓扁。', grav: '重力大得讓軌道速度嚇人。', spec: '氫、氦和一點氨。環是純淨的碎冰。', mag: '磁場強得讓指針打轉，極區有極光。', dust: '每小時上千粒冰塵，都來自那道環。', goo: '輻射比較強，新葉有點捲。' },
  rime: { temp: '零下 170 °C，陽光只剩一點點意思。', baro: '指針完全不動。', grav: '跳一下要很久才落回來。', quake: '冰殼每隔幾小時就裂一次，節奏和環冠的潮汐一致。', goo: '苔蘚休眠了，但沒有死。', spec: '裂縫邊的紅褐色是鹽和有機物，從底下滲上來的。', mag: '感應到一層會導電的東西。冰底下可能是一片鹹海。', dust: '細小的冰晶，像慢動作的雪。', ice: '整顆星球都是冰，厚得測不到底。' },
  ember: { temp: '白天 380 °C，太陽一落下，三分鐘內掉到零下。', baro: '指針完全不動。', grav: '小小一顆卻不輕，裡面幾乎全是鐵。', quake: '整顆星球還在慢慢縮，地面偶爾「喀」一聲。', goo: '苔蘚躲在瓶子的陰影裡，葉尖曬焦了。', spec: '硫、鐵、石墨。不該有的是極區坑底的水冰反光。', mag: '這麼小的星球居然有磁場。', dust: '太陽風裡全是帶電的粒子。', ice: '永遠曬不到太陽的坑底，真的有冰。' },
  skip: { temp: '零下 70 °C。', baro: '指針完全不動。', grav: '幾乎沒有重力，放手的筆要一分鐘才碰到地。', quake: '敲一下，整顆星球嗡嗡響：裡面是空的，或非常鬆。', goo: '苔蘚開始往四面八方亂長。', spec: '一半是自己的石頭，一半是從赭原濺上來的。', mag: '沒有磁場。', dust: '赭原的沙塵一路飄到這裡。', ice: '沒有冰。' },
  glow: { temp: '地面零下 130 °C，十步外的岩漿湖 1,200 °C。', baro: '極薄的二氧化硫，火山一噴就跳一下。', grav: '儀器一直飄：環冠的潮汐正在揉這顆星球。', quake: '沒有一刻安靜。', goo: '苔蘚變成金黃色，看起來很高興。', spec: '硫、硫、還是硫。', mag: '它拖著一條帶電的尾巴，一路連到環冠。', dust: '火山灰結成黃色的雪。', ice: '這裡一滴水都沒有。' },
  veil: { temp: '零下 175 °C，冷得能下甲烷雨。', baro: '氣壓是家裡的一點五倍。', grav: '輕，空氣又厚：揮揮手臂就快飛起來了。', quake: '潮汐讓地面一天起伏好幾公尺，底下有海。', goo: '苔蘚停住不動，像在等什麼。', spec: '橙色霾裡是長長的有機分子，和書上寫的「生命的原料」一樣。', mag: '沒有自己的磁場。', dust: '霾粒慢慢飄落，像深褐色的雪。', ice: '地面的「石頭」全是冰。' },
  deep: { temp: '雲頂零下 200 °C。', baro: '往下是一片沒有底的藍。', grav: '比看起來重得多。', spec: '甲烷把紅光吃掉了，所以藍得這麼深。', mag: '磁軸歪了快六十度，沒人知道為什麼。', dust: '乾淨得不像話。', goo: '苔蘚的光變得很暗，它們也想家。' },
  hoar: { temp: '零下 210 °C，噴泉口旁邊卻有零度。', baro: '噴泉經過時，指針輕輕抖了一下。', grav: '走一步要三秒才落地。', quake: '噴泉每 40 分鐘一次，準得像鐘。', goo: '噴泉的水滴進瓶子，苔蘚居然醒了。', spec: '噴出來的是鹹水、氨和矽砂，底下有熱泉。', mag: '感應到地下的鹹水層。', dust: '噴泉的雪在陽光裡發亮。', ice: '全是冰，噴泉旁邊的最乾淨。' },
  lamp: { temp: '零下 225 °C。太陽只是一顆比較亮的星。', baro: '薄薄一層氮氣，快凍光了。', grav: '有一處的讀數特別高，形狀太整齊了。', quake: '每 11 秒，地底傳來一下輕輕的敲擊。', goo: '苔蘚全部轉向同一個方向。那邊什麼都沒有。', spec: '紅色是曬了幾十億年的有機霜。其中混著一種不會自然形成的合金。', mag: '一個穩定的脈衝，每 11 秒一次。', dust: '安靜。', ice: '氮冰，像玻璃一樣透明。' },
  'hidden-1': { temp: '零下 110 °C，黑色的表面卻很會吸熱。', baro: '指針完全不動。', grav: '小到用力一跳就要飄好一陣子。', quake: '一片死寂。它是一堆鬆鬆疊著的碎石。', goo: '沒有變化。', spec: '黑得像煤，含碳和水合礦物，是太陽系剛誕生時留下的材料。', mag: '沒有磁場。', dust: '塵埃飄起來就不太想落下。', ice: '石頭縫裡有一點冰。' },
  salt: { temp: '白天零下 30 °C，鹽原把陽光全彈了回去。', baro: '鹽丘旁邊有一點點水氣，剛冒出來就不見了。', grav: '鹽原中央輕了一點，底下可能是空的，或是水。', quake: '每天太陽升起時，鹽殼會一片一片地響。', goo: '苔蘚把根伸向瓶底的鹽粒，喝得很起勁。', spec: '碳酸鈉、氯化銨，還有黏土。這裡從前是一片海。', mag: '沒有磁場。', dust: '鹽粉黏在手套上，拍不掉。', ice: '鹽殼底下兩公尺，有還沒乾的鹵水。' },
  plume: { temp: '零下 90 °C，向陽面的冰正在變成風。', baro: '噴口打開的時候，指針會跳一下。', grav: '輕得不能用跑的。跑起來就回不來了。', quake: '噴氣讓整顆彗星微微地抖。', goo: '苔蘚周圍結了一圈漂亮的羽毛霜。', spec: '水、氰、甲醇，還有甘胺酸。生命的零件，一直都在到處飄。', mag: '它自己沒有磁場，太陽風卻在它前面分成兩邊。', dust: '一分鐘三千粒。這裡就是流星雨的家。', ice: '半公尺下全是冰，比太陽還老。' },
  comb: { temp: '洞口 60 °C，洞底零下 100 °C，只差二十步。', baro: '指針完全不動。', grav: '這麼大一顆，卻輕得離譜。裡面大半是洞。', quake: '敲一下，整顆月亮像風琴一樣響。', goo: '苔蘚從瓶口爬向最近的一個洞。', spec: '會揮發的東西都跑光了，只留下撐著它的骨架。', mag: '沒有磁場。', dust: '洞裡很乾淨，洞口積了一圈塵。', ice: '最深的洞底，留著一點不肯走的冰。' },
  glass: { temp: '零下 195 °C。黑色的地面卻微微溫著。', baro: '指針完全不動。', grav: '讀數很平，像整顆星球被熨過一次。', quake: '玻璃很深的地方傳來一聲「叮」，再也沒有第二聲。', goo: '苔蘚的燈倒映在地面上，看起來有兩倍多。', spec: '幾乎全是熔過的矽。要多熱的東西，才能把整顆月亮一次熔掉？', mag: '玻璃記得它凝固那天的磁場，方向和現在完全相反。', dust: '塵埃落在上面會滑走。', ice: '裂縫裡填滿了藍色的冰。' },
  moss: { temp: '地面 4 °C。離太陽這麼遠，它卻不冷。', baro: '氣壓是家裡的一半，深呼吸還是會喘。', grav: '走路輕輕的，剛好不會踩壞什麼。', quake: '沒有地震。有很多很小的、走走停停的聲音。', goo: '瓶蓋一打開，苔蘚和地上的絨毯一起亮了。亮的節奏一模一樣。', spec: '葉綠素？不是。可是它做的是同一件事。', mag: '有一點點磁場，剛好夠擋住環冠的輻射。', dust: '飄在空中的不是灰，是孢子。', ice: '湖面夜裡會結一層薄冰，天亮就化。' },
  herd: { temp: '零下 175 °C。環的影子掃過來時，再降五度。', baro: '指針完全不動。', grav: '輕輕一跳，好幾分鐘才落地。環冠一直想把你拉走。', quake: '整天都有極細的沙沙聲：環上的冰粒正落在地面上。', goo: '苔蘚一會兒朝太陽長，一會兒朝環長，拿不定主意。', spec: '九成九是水冰，乾淨得可以直接泡茶。', mag: '環冠的磁場罩著這裡，指針慢慢轉圈。', dust: '每分鐘幾百粒，全部來自頭頂那道環。', ice: '腳下全部都是冰，隨便挖。' },
  dusk: { temp: '黑的那一半零下 145 °C，白的那一半零下 175 °C。', baro: '指針完全不動。', grav: '靠近赤道那道高牆時，讀數會悄悄升高。', quake: '牆腳偶爾有石頭滾下來，要滾很久。', goo: '瓶子放在黑白交界上，苔蘚也長成了兩種顏色。', spec: '黑的是從別處飄來的焦油塵，白的是它自己的冰。', mag: '沒有磁場。', dust: '只有朝前飛的那一面有黑塵，像車頭黏滿了蟲。', ice: '白面底下是冰，黑面要往下挖一公尺。' },
  tide: { temp: '零下 200 °C，崖底的裂縫卻暖了二十度。', baro: '噴冰的時候，指針跳了一下。', grav: '儀器跟著靛淵一起起伏，一天兩次。', quake: '地面每天張開一點，再合起來，像在呼吸。', goo: '苔蘚隨著潮汐捲起來，又放開。', spec: '藍的是壓緊的老冰，白的是昨天才裂開的新冰。', mag: '靛淵歪斜的磁場掃過時，指針會翻面。', dust: '裂縫裡噴出來的冰針，很細很直。', ice: '往下兩公里都是冰，再下面是水。' },
  reef: { temp: '零下 215 °C。', baro: '日出時有一點點氮氣，半小時就散了。', grav: '走起來像在水裡跳舞。', quake: '尖塔一根一根斷掉的聲音，很脆。', goo: '苔蘚學著尖塔的樣子，長成了一根一根。', spec: '甲烷和氮的冰，被太陽曬了幾十億年，曬成粉紅色。', mag: '沒有磁場。', dust: '粉紅色的細霜，沾在手套上不肯下來。', ice: '氮冰底下有水冰，硬得像花崗岩。' },
};
const HEAR: Record<string, string> = {
  herd: '沙沙，沙沙。是環上的冰，正在下雪。', dusk: '黑的那邊，冰一直輕輕地響；白的那邊，什麼都沒有。', tide: '很深很慢的一聲「吱——」，像推開一扇很重的門。', reef: '尖塔互相碰了一下，叮叮噹噹，像風鈴。',
  home: '海浪、海鳥，還有遠處有誰在喊開飯了。', near: '什麼都沒有。貼著地面，只聽見自己的輪子。', rust: '風聲比想像中低沉，沙粒打在外殼上，沙沙的。', mist: '雷聲悶在霧裡，很久才散。雨一直下。', ring: '低沉的隆隆聲，像一整片大陸在翻身。', veil: '甲烷雨一滴一滴落得很慢，每一滴都聽得清楚。', deep: '風快過音速，聽起來像一根拉長的弦。',
  ember: '太陽升起的那一刻，岩石啪地裂開，聲音從地面傳上來。', skip: '安靜。敲一下地面，回音繞了一圈才回來。', glow: '地面一直低低地震，像貓在打呼嚕。', rime: '冰在很深的地方唱歌，忽高忽低。', hoar: '噴泉噴發前，腳下會先嘶嘶作響。', lamp: '每 11 秒，一聲很輕的「叮」。不是石頭會發出的聲音。', 'hidden-1': '沙粒滑過沙粒，過了很久才停。', salt: '鹽殼在陽光裡裂開，劈啪，劈啪，一路響到地平線。', plume: '冰變成氣的嘶嘶聲，從腳底一直傳上來。', comb: '每一個洞的回音都不一樣高。走一圈，像吹完一首歌。', glass: '一聲很遠的「叮」。然後是很長、很長的安靜。', moss: '孢子落在絨毯上，沙沙的。很遠的地方，好像有誰在打呼嚕。',
};
const SEE: Record<string, string> = {
  sun: '太陽邊緣掛著一圈很薄的白光，一直延伸到星星之間。',
  home: '夜裡的地平線上，有一層薄薄的綠光。再往北，極光像簾子一樣。', rust: '一層很淡的紅暈，塵暴邊緣特別亮。', mist: '整顆星球都裹在紫外光裡，看不見雲，只看見波浪。', ring: '兩極各戴著一圈極光，比整顆暖汐還大。', veil: '橙色霾的外面還有一層藍，薄得像玻璃紙。', deep: '極光不在兩極，歪到了赤道旁邊。', glow: '夜面閃著藍綠色的光，火山正往太空噴硫。', rime: '地平線有一點點氧的光，是冰被曬散的。', hoar: '噴泉在背光裡亮成一把扇子。', lamp: '幾乎全黑，只有一點光每 11 秒亮一次。相機沒有壞。', ember: '一條淡黃色的鈉尾巴，被太陽吹得很長。', salt: '鹽丘上方有一小團水氣，每天早上準時出現。', plume: '一整片藍綠色的光，尾巴長得照不進一張相片。', moss: '夜面自己亮著。亮一片，暗一片，像在呼吸。', glass: '黑得什麼都沒有，只映出星星。',
};
/** 記下這趟在哪裡做過實驗，任務靠這個判斷。重做也算 */
export function tested(s: Vessel, L: Find[]) {
  const sit = situation(s), has = (k: Sci) => s.aero.insts.some(i => i.def.sci === k); if (s.body.home && (sit === 'land' || sit === 'air') && (has('temp') || has('baro'))) { const h = sit === 'land' ? 0 : s.alt; s.reads.push({ h, t: has('temp') ? 15 - Math.min(h, 11000) * .0065 : null, p: has('baro') ? 1013 * s.pressure(s.alt) : null }); if (s.reads.length > 40) s.reads.splice(1, 1); }
  s.feats.add('sci'); s.feats.add(`sci@${Math.floor(s.phase === 'fly' ? s.alt / 1000 : 0)}`); s.feats.add(`sci:${s.body.id}`); s.feats.add(`sci:${s.body.id}:${sit}`);
  if (s.body.id === 'plume' && s.alt < 100_000) s.feats.add('sci:plume:close');
  if (!s.body.home && sit === 'land' && L.some(q => q.key.startsWith('mic:'))) s.feats.add('mic:far');
}
/** 母星的空氣分三層，每一層都量得到不同的東西 */
export const layer = (s: Vessel, sit: Sit) => sit !== 'air' || !s.body.home ? '' : s.alt < 3000 ? '1' : s.alt < 15_000 ? '2' : '3';
const LAY: Record<string, string> = { 1: '低空', 2: '高空', 3: '稀薄大氣' };
export function experiments(s: Vessel): Find[] {
  const kinds = new Set(s.aero.insts.map(i => i.def.sci).filter(Boolean) as Sci[]), sit = situation(s), near = s.body === NEAR, day = s.r.dot(s.sun) > 0, out: Find[] = [], ly = layer(s, sit), w = `${s.body.name}${ly ? LAY[ly] : SIT[sit]}`;
  out.push(...profileObservations(s));const manned=crewFieldFind(s);if(manned)out.push(manned);
  // 聲音要有空氣才有風；氣輝要從太空往下看。兩種都是每顆星球各有一句
  if (kinds.has('mic') && (sit === 'land' || sit === 'air' || s.pressure() > 0)) out.push({ key: `mic:${s.body.id}:${sit}${ly}`, name: `${w}聲音紀錄`, text: s.pressure() > 0 ? sit === 'land' ? HEAR[s.body.id] ?? '風聲。' : '呼嘯的風，越高越細。' : HEAR[s.body.id] ?? '沒有空氣，只聽得見自己船身輕輕熱脹冷縮。' });
  if (kinds.has('uv') && (sit === 'low' || sit === 'high')) out.push({ key: `uv:${s.body.id}:${sit}`, name: `${w}氣輝紀錄`, text: SEE[s.body.id] ?? '地平線乾乾淨淨，沒有一絲光。這裡沒有空氣。' });
  if (s.body !== HOMEB && s.body !== NEAR) { for (const k of kinds) { if (k === 'mic' || k === 'uv') continue; const t = FAR_SAY[s.body.id]?.[k]; if (!t || (k === 'quake' || k === 'ice') && sit !== 'land') continue; const v = k === 'grav' ? `${(s.body.mu / s.r.lengthSq()).toFixed(3)} m/s²。` : k === 'baro' ? s.pressure() > 0 ? `${(1013 * s.pressure()).toPrecision(3)} 百帕。` : t.startsWith('指針完全不動') && sit === 'land' ? '' : '指針完全不動。' : ''; out.push({ key: `${k}:${s.body.id}:${sit}`, name: `${w}${NAME[k]}紀錄`, text: v + (sit === 'land' || s.body === SUN || k === 'spec' || k === 'mag' || k === 'grav' ? t : '離地面還遠，先記下這個高度的數值。') }); } return out; }
  for (const k of kinds) {
    if (k === 'mic' || k === 'uv') continue;
    let t = ''; if (k === 'temp') t = near && sit === 'land' ? day ? '岩面被太陽曬到 112 °C，影子裡卻是零下。' : '零下 160 °C。這裡的夜晚長達好幾小時。' : sit === 'air' ? `外面 ${(15 - Math.min(s.alt, 11000) * .0065).toFixed(0)} °C，越高越冷。` : sit === 'land' ? '海風 15 °C，很舒服。' : '向陽面發燙，背陽面結霜，轉一轉比較均勻。';
    if (k === 'baro') t = s.body.home && sit !== 'low' && sit !== 'high' ? `${(1013 * s.pressure(s.alt)).toFixed(sit === 'land' ? 0 : 2)} 百帕。` : '指針完全不動。這裡真的什麼都沒有。';
    if (k === 'grav') t = `${(s.body.mu / s.r.lengthSq()).toFixed(3)} m/s²` + (near ? '。飛過月海時讀數略為上升，底下埋著更密的岩石。' : '。'); if (k === 'quake') { if (sit !== 'land') continue; t = near ? '一陣很淺的震動，持續了好幾分鐘才安靜，像一口敲過的鐘。' : '規律的低頻起伏，是遠處的海浪。'; }
    if (k === 'goo') t = near ? sit === 'land' ? '苔蘚的葉尖結了一層細霜，根部還是綠的。它撐得住這裡的低溫。' : '沒有上下之分，新芽朝著窗邊的光長。' : sit === 'air' ? '加速時水珠全貼到瓶底，苔蘚伏倒，過一會又立起來。' : sit === 'land' ? '出發前的對照紀錄：葉片濕潤，顏色正常。' : '水珠離開葉片，在瓶裡飄成一顆顆小球。';
    if (k === 'spec') { if (sit === 'air') continue; t = near ? s.ice > .2 ? '反射光裡缺了一小段，那是水冰的指紋。' : '鐵和鈦的訊號很強，跟月海的玄武岩吻合。' : '葉綠素、海水和石英砂，都是家的顏色。'; }
    if (k === 'mag') t = near ? '幾乎沒有磁場。這顆星球的核心早就冷了。' : sit === 'high' ? '磁力線在這裡被太陽風壓得彎彎的。' : '指北針穩穩指著北方。';
    if (k === 'dust') { if (sit === 'air') continue; t = near ? '細塵帶著靜電，薄薄浮在地面上。' : sit === 'land' ? '鹽粒和花粉。' : '一小時撞上三粒，每粒都比頭髮細。'; }
    if (k === 'ice') { if (sit !== 'land') continue; t = near ? s.ice > 0 ? `地下有冰，濃度約 ${Math.round(s.ice * 100)}%，適合架採冰機。` : '下面只有乾燥的碎石。冰要往南北極找。' : '地下水位約 4 公尺。'; }
    out.push({ key: `${k}:${s.body.id}:${sit}${ly}`, name: `${w}${NAME[k]}紀錄`, text: t });
  } return out;
}
