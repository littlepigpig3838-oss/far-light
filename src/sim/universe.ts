// 宇宙的「真相」。畫面不可直接拿這裡的天體來畫星圖，必須經過 knowledge.ts。
export const G0 = 9.81;
export const HOME = {
  id: 'home', name: '母星', radius: 600_000, mu: G0 * 600_000 ** 2,
  spin: (2 * Math.PI) / 21_600,            // 一天 6 小時
};
export const ATMO = { top: 70_000, rho0: 1.225, p0: 101_325 };

export interface Moon { id: string; name: string; radius: number; mu: number; a: number; phase: number; incl: number; tint: number }
export const MOONS: Moon[] = [
  { id: 'near', name: '近月', radius: 200_000, mu: 1.63 * 200_000 ** 2, a: 12_000_000, phase: 2.2, incl: 0, tint: 0xb9b4aa },
  { id: 'hidden-1', name: '遠月', radius: 60_000, mu: 0.49 * 60_000 ** 2, a: 47_000_000, phase: 5.1, incl: 0.31, tint: 0x6d6a72 },
];
export function moonPos(m: Moon, t: number, out: { set(x: number, y: number, z: number): unknown }, mu = HOME.mu) {
  const th = m.phase + Math.sqrt(mu / m.a ** 3) * t;
  const x = Math.cos(th) * m.a, s = -Math.sin(th) * m.a;
  out.set(x, s * Math.sin(m.incl), s * Math.cos(m.incl));
}
/** 太陽方向（慣性座標，t=0 時發射場是清晨） */
export const SUN_ELEV0 = 24, SUN_SOUTH = 0.14;

// 大氣隨高度變薄的節奏：對流層裡很濃，10 km 剩兩成，30 km 以上幾乎沒有，70 km 歸零。[高度, 壓力比, 密度 kg/m³]
const AIR: [number, number, number][] = [[0, 1, 1.225], [2500, .681, .898], [5000, .450, .642], [7500, .285, .446], [10_000, .177, .288], [15_000, .0664, .108], [20_000, .0252, .0400], [25_000, .00984, .0151], [30_000, .00399, .00600], [40_000, .000787, .00103], [50_000, .000154, .000205], [60_000, .0000236, .0000352], [70_000, .000002, .000003]];
function air(h: number, c: 1 | 2) {
  if (h >= ATMO.top) return 0; if (h <= 0) return AIR[0][c]; let i = 1; while (AIR[i][0] < h) i++; const a = AIR[i - 1], b = AIR[i], k = (h - a[0]) / (b[0] - a[0]);
  return a[c] * Math.pow(b[c] / a[c], k) * Math.min(1, (ATMO.top - h) / 3000);
}
export const density = (h: number) => air(h, 2);
export const pressureRatio = (h: number) => air(h, 1);
