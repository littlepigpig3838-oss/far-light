import type { Vessel } from './vessel.ts'; import type { Say } from './extras.ts';
/** 設備指引：主步驟沒有要按的鍵時，教一樣船上有、但這趟還沒用過的設備。一次只教一樣。knows 是以前用過的 */
export interface GearTip extends Say { id: string }
const J = (k: string, code: string, n: string) => [{ k, code, n }];
export function gearSay(s: Vessel, knows: (id: string) => boolean = () => false): GearTip | null {
  if (s.phase === 'dead' || s.phase === 'pad') return null; const F = s.feats, I = s.aero.insts, has = (f: (d: typeof I[0]['def']) => unknown) => I.some(i => f(i.def)), air = s.body.atm?.top ?? 0, land = s.phase === 'landed', space = s.phase === 'fly' && s.alt > Math.max(air, 1500), orbit = space && s.orbited && s.orbit.pe - s.body.radius > air && s.throttle === 0 && !s.node;
  const L: (GearTip | false)[] = [
    // 正在做的事先說完
    s.mining && { id: 'mine', n: '採冰煉油', t: '正在把冰變成燃料，不用按任何鍵', why: '這要一段時間，也很耗電。可以按 . 加快時間。', bar: ((): [number, string] => { const c = s.cap.reduce((a, b, k) => a + (s.attached[k] ? b : 0), 0), f = s.fuel.reduce((a, b, k) => a + (s.attached[k] ? b : 0), 0); return [c ? f / c : 0, `油箱 ${c ? Math.round(f / c * 100) : 0}%`]; })() },
    s.pump !== 0 && { id: 'pump', n: '輸送燃料', t: s.pump > 0 ? '正在把對面的燃料抽過來' : '正在把燃料送過去', why: '抽滿會自己停。想中途停下，再按一次同一個鈕。' },
    s.phase === 'fly' && s.hopJ > 0 && F.has('hop') && s.radar() < 800 && !s.orbited && s.thrustNow <= 0 && { id: 'air', n: '跳起來了', t: '讓船保持直立，等它落地', why: '歪了就用 W A S D 扶正。腳朝下才不會摔壞。', bar: [Math.min(1, s.radar() / 60), `離地 ${s.radar().toFixed(0)} 公尺`] as [number, string] },
    // 沒電最急
    (land || space) && s.hasPanels && !s.deployed && s.foldName === '太陽能板' && { id: 'panel', n: '設備：太陽能板', t: '按 K，把太陽能板展開', why: '展開才會發電。進大氣層或點火前記得收起來，不然會被扯掉。', key: J('K', 'Panel', '展開') },
    s.phase === 'fly' && s.alt > 60_000 && !!s.tower && { id: 'tower', n: '設備：逃生塔', t: '已經安全了，把逃生塔拋掉', why: '逃生塔只在升空時有用。丟掉它，船會輕很多。', key: J('拋', 'Jett', '拋掉逃生塔') },
    orbit && s.joints.length > 0 && s.fuel.some((f, k) => s.attached[k] && s.cap[k] - f > s.cap[k] * .1 && s.cap[k] > 0) && !knows('pump') && { id: 'pump', n: '設備：輸油', t: '兩艘船接在一起，可以互相送燃料', why: '右下角有兩個輸油鈕：一個抽過來，一個送過去。', key: J('抽', 'PumpIn', '把對面的燃料抽過來') },
    space && s.sailA > 0 && !s.deployed && { id: 'sail', n: '設備：光帆', t: '按 K，把光帆張開', why: '陽光會推著薄帆走。力氣很小，但永遠不用加油。', key: J('K', 'Panel', '張開光帆') },
    space && s.sailA > 0 && s.deployed && !s.sunlit && { id: 'sail', n: '設備：光帆', t: '現在在影子裡，等太陽出來', why: '沒有陽光就沒有推力。' },
    orbit && s.body.home && has(d => d.tether) && !s.deployed && s.foldName === '電動力纜' && { id: 'tether', n: '設備：電動力纜', t: '按 K，把長纜放下去', why: '纜線切過磁場會發電，也會慢慢把軌道拉低。', key: J('K', 'Panel', '放下纜線') },
    orbit && s.hasBay && !s.bayOpen && !F.has('deploy') && { id: 'bay', n: '設備：貨艙', t: '按 C，打開貨艙門', why: '門打開以後，裡面的衛星才放得出來，儀器也才看得到外面。', key: J('C', 'KeyC', '打開貨艙') },
    land && s.hasMine && s.ice > 0 && s.charge > 0 && s.fuel.some((f, k) => s.attached[k] && f < s.cap[k] * .97) && { id: 'mine', n: '設備：採冰機', t: '腳下有冰，按 J 開始煉油', why: `冰層濃度 ${Math.round(s.ice * 100)}%。煉出來的燃料會直接進油箱。`, key: J('J', 'Mine', '開始採冰') },
    land && s.hasMine && s.ice <= 0 && !knows('mine') && !s.body.home && { id: 'mine', n: '設備：採冰機', t: '這裡沒有冰，要換個地方', why: '近月的冰在南北極附近。霜月、寒鐸這種冷的星球到處都有。' },
    land && s.hopJ > 0 && !F.has('hop') && s.charge >= 4 && { id: 'hop', n: '設備：彈跳腿', t: '按 J，跳一下', why: '重力越小跳得越高。跳起來以後可以用 W A S D 調整姿勢。', key: J('J', 'Hop', '跳') },
    s.hasLamp && !s.lampOn && s.charge > 0 && land && !s.sunlit && { id: 'lamp', n: '設備：探照燈', t: '天黑了，按 U 打開探照燈', why: '亮著會耗電，天亮記得關。', key: J('U', 'KeyU', '開燈') },
    land && s.hasArm && !F.has('sample') && !s.body.home && { id: 'arm', n: '設備：機械臂', t: '按 E，用機械臂抓一塊石頭', why: '不用出艙也能採樣。', key: J('E', 'Arm', '採樣') },
    (land && !s.body.home || orbit) && has(d => d.sci) && !F.has('sci') && { id: 'sci', n: '設備：科學儀器', t: '按 O，在這裡做一次實驗', why: '同一個實驗在不同地方做，會得到不同的知識。', key: J('O', 'KeyO', '做實驗') },
    s.phase === 'fly' && s.smokes && !s.smokeOn && s.radar() > 300 && s.radar() < 9000 && !knows('smoke') && { id: 'smoke', n: '設備：彩煙', t: '按 U，拉出彩色的煙', why: '再按一次就會關掉。飛個圈，天上會留下痕跡。', key: J('U', 'Smoke', '拉彩煙') },
    s.phase === 'fly' && s.fires > 0 && s.body.home && s.radar() > 500 && s.radar() < 12_000 && !F.has('fest') && { id: 'fire', n: '設備：煙火', t: `按 U 放煙火，還有 ${s.fires} 支`, why: '在 500 公尺以上放滿三支，整個港口都看得見。', key: J('U', 'Fire', '放煙火') },
  ];
  return L.find((q): q is GearTip => !!q && (!q.key || !knows(q.id) || q.id === 'panel' && s.charge < s.capE * .4)) ?? null;
}
