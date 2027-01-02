import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Vessel } from '../sim/vessel.ts';
/** 姿態球：每像素反投影，中心是機頭方向 */
const RAD = Math.PI / 180, N = 196, C = N / 2, RR = C - 3;
/** 球面顏色預先算好存成立方體六面，每幀只查表，不必逐像素算三角函數 */
const F = 256; let LUT: Uint8Array | null = null;
function lut() {
  const L = new Uint8Array(6 * F * F * 3), ln = (v: number, st: number, w: number) => Math.max(0, 1 - Math.abs(v / st - Math.round(v / st)) * st / w);
  for (let q = 0; q < 6; q++) for (let j = 0; j < F; j++) for (let i = 0; i < F; i++) {
    const s = (i + .5) / F * 2 - 1, t = (j + .5) / F * 2 - 1, sg = q % 2 ? -1 : 1, v = q < 2 ? [sg, s, t] : q < 4 ? [s, sg, t] : [s, t, sg], l = Math.hypot(...v), e = v[0] / l, n = v[1] / l, u = v[2] / l, p = Math.asin(u) * 57.2958, h = Math.atan2(e, n) * 57.2958; let r, g, c;
    if (p > 0) { const t = p / 90; r = 63 - 40 * t; g = 109 - 55 * t; c = 135 - 63 * t; } else { const t = -p / 90; r = 128 - 66 * t; g = 95 - 46 * t; c = 65 - 30 * t; }
    const cp = Math.max(.05, Math.cos(p / 57.3)); let w = Math.max(ln(p, 30, .9) * .7, ln(p, 10, .6) * .28, ln(h, 45, .8 / cp) * .5 * (Math.abs(p) < 80 ? 1 : 0)); if (Math.abs(p) < 1.1) w = 1; const k = (q * F * F + j * F + i) * 3; L[k] = r + (236 - r) * w; L[k + 1] = g + (230 - g) * w; L[k + 2] = c + (214 - c) * w;
  } return L;
}
/** 車子的朝向：正對天頂時前方和上方會重合，換一個方向撐開 */
const basis = (f: Vector3, up: Vector3): [Vector3, Vector3, Vector3] => { let r = f.clone().cross(up); if (r.lengthSq() < 1e-8) r = f.clone().cross(new Vector3(0, 0, 1)); r.normalize(); return [r, f, up.clone()]; };
export class Navball {
  private g: CanvasRenderingContext2D; private img: ImageData; private pts: [number, number, number, number, number][] = []; private buf = document.createElement('canvas');
  constructor(cv: HTMLCanvasElement) {
    cv.width = cv.height = N * 2; this.g = cv.getContext('2d')!; this.g.scale(2, 2); this.buf.width = this.buf.height = N; this.img = new ImageData(N, N);
    for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const a = (x + .5 - C) / RR, b = (C - y - .5) / RR, r = a * a + b * b; if (r < 1.03) this.pts.push([(y * N + x) * 4, a, Math.sqrt(Math.max(0, 1 - r)), b, Math.min(1, (1.015 - Math.sqrt(r)) * RR)]); }
  }
  draw(s: Vessel, target: Vector3 | null, orbital: boolean, node: Vector3 | null = null, fwd: Vector3 | null = null, mate: { to: Vector3; vel: Vector3 } | null = null) {
    const up = s.up(new Vector3()), ew = new Vector3(0, 1, 0).cross(up), east = (ew.lengthSq() < 1e-8 ? new Vector3(1, 0, 0).addScaledVector(up, -up.x) : ew).normalize(), north = up.clone().cross(east), q = fwd ? new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(...basis(fwd, up))) : s.q;
    const X = new Vector3(1, 0, 0).applyQuaternion(q), Y = new Vector3(0, 1, 0).applyQuaternion(q), Z = new Vector3(0, 0, 1).applyQuaternion(q);
    const M = [east, north, up].map(v => [X.dot(v), Y.dot(v), Z.dot(v)]), d = this.img.data, L = LUT ??= lut();
    for (const [i, a, f, b, al] of this.pts) {
      const u = a * M[2][0] + f * M[2][1] + b * M[2][2], e = a * M[0][0] + f * M[0][1] + b * M[0][2], n = a * M[1][0] + f * M[1][1] + b * M[1][2];
      const ae = e < 0 ? -e : e, an = n < 0 ? -n : n, au = u < 0 ? -u : u, k = .62 + .38 * f; let q, x, y, m; if (ae >= an && ae >= au) { q = e > 0 ? 0 : 1; x = n; y = u; m = ae; } else if (an >= au) { q = n > 0 ? 2 : 3; x = e; y = u; m = an; } else { q = u > 0 ? 4 : 5; x = e; y = n; m = au; }
      const o = (q * F * F + Math.min(F - 1, (y / m + 1) * F / 2 | 0) * F + Math.min(F - 1, (x / m + 1) * F / 2 | 0)) * 3; d[i] = L[o] * k; d[i + 1] = L[o + 1] * k; d[i + 2] = L[o + 2] * k; d[i + 3] = al * 255;
    }
    this.buf.getContext('2d')!.putImageData(this.img, 0, 0); const g = this.g; g.clearRect(0, 0, N, N); g.drawImage(this.buf, 0, 0);
    const inv = new Quaternion().copy(q).invert(), proj = (v: Vector3) => { const p = v.clone().normalize().applyQuaternion(inv); return { x: C + p.x * RR, y: C - p.z * RR, f: p.y }; };
    g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#f7f3e8'; const at = (h: number, p: number) => north.clone().multiplyScalar(Math.cos(h * RAD) * Math.cos(p * RAD)).addScaledVector(east, Math.sin(h * RAD) * Math.cos(p * RAD)).addScaledVector(up, Math.sin(p * RAD));
    for (let h = 0; h < 360; h += 45) { const p = proj(at(h, 6)); if (p.f > .3) { g.font = h % 90 ? '600 9px sans-serif' : '700 12px sans-serif'; g.fillText(h % 90 ? String(h) : '北東南西'[h / 90], p.x, p.y); } }
    g.font = '600 9px sans-serif'; for (const e of [-60, -30, 30, 60]) for (let h = 0; h < 360; h += 90) { const p = proj(at(h + 7, e)); if (p.f > .35) g.fillText(String(Math.abs(e)), p.x, p.y); }
    const vel = orbital ? s.v.clone() : s.airVel(new Vector3()); g.lineWidth = 2;
    // 自己的一套符號：行進＝雙箭羽菱形，反向＝斷開的菱形加橫線；法向＝旗標；徑向＝同心弧
    const mark = (v: Vector3, c: string, f: (x: number, y: number) => void) => { const p = proj(v); if (p.f <= 0) return; g.strokeStyle = g.fillStyle = c; g.beginPath(); f(p.x, p.y); g.stroke(); };
    if (vel.length() > 3) {
      mark(vel, '#f2b65a', (x, y) => { g.moveTo(x, y - 9); g.lineTo(x + 9, y); g.lineTo(x, y + 9); g.lineTo(x - 9, y); g.closePath(); g.fillRect(x - 1.8, y - 1.8, 3.6, 3.6); });
      mark(vel.clone().negate(), '#f2b65a', (x, y) => { for (const k of [1, -1]) { g.moveTo(x + 3 * k, y - 7); g.lineTo(x + 10 * k, y); g.lineTo(x + 3 * k, y + 7); } g.moveTo(x - 4, y); g.lineTo(x + 4, y); });
    }
    if (orbital) { const v = s.v.clone().normalize(), n = s.r.clone().cross(s.v).normalize(), o = v.clone().cross(n);
      for (const k of [1, -1]) {
        mark(n.clone().multiplyScalar(k), '#f08fa0', (x, y) => { g.moveTo(x, y + 8 * k); g.lineTo(x, y - 8 * k); g.lineTo(x + 8, y - 4 * k); g.lineTo(x, y); });
        mark(o.clone().multiplyScalar(k), '#8fe0d4', (x, y) => { const a = k > 0 ? 0 : Math.PI; g.arc(x, y, 8, a + .5, a + Math.PI - .5); g.moveTo(x + Math.cos(a + .4) * 4, y + Math.sin(a + .4) * 4); g.arc(x, y, 4, a + .4, a + Math.PI - .4); g.fillRect(x - 1.2, y - 1.2, 2.4, 2.4); });
      } }
    if (mate) { mark(mate.to, '#b7a2ff', (x, y) => { g.arc(x, y, 7, 0, 7); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * 7, y + j * 7); g.lineTo(x + i * 12, y + j * 12); } }); mark(mate.to.clone().negate(), '#b7a2ff', (x, y) => { g.moveTo(x - 6, y - 6); g.lineTo(x + 6, y + 6); g.moveTo(x + 6, y - 6); g.lineTo(x - 6, y + 6); }); if (mate.vel.length() > .05) mark(mate.vel, '#7ff0b2', (x, y) => { g.moveTo(x, y - 8); g.lineTo(x + 8, y); g.lineTo(x, y + 8); g.lineTo(x - 8, y); g.closePath(); }); }
    if (node && node.lengthSq() > .001) { const p = proj(node); let { x, y } = p; if (p.f <= 0) { const L = Math.hypot(x - C, y - C) || 1; x = C + (x - C) / L * RR * .95; y = C + (y - C) / L * RR * .95; } g.strokeStyle = '#a9c8ff'; g.lineWidth = 3; g.globalAlpha = p.f > 0 ? 1 : .55; g.beginPath(); for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 2; g.moveTo(x + Math.cos(a) * 3, y + Math.sin(a) * 3); g.lineTo(x + Math.cos(a) * 11, y + Math.sin(a) * 11); } g.stroke(); g.globalAlpha = 1; }
    if (target) { const p = proj(target); let { x, y } = p; if (p.f <= 0) { const L = Math.hypot(x - C, y - C) || 1; x = C + (x - C) / L * RR * .96; y = C + (y - C) / L * RR * .96; } g.strokeStyle = '#55b4ff'; g.lineWidth = 2.6; g.beginPath(); for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) { g.moveTo(x + i * 3, y + j * 3); g.lineTo(x + i * 11, y + j * 11); } g.stroke(); }
    // Thin instrument bezel: fixed roll ticks, not an artificial horizon or a second attitude sensor.
    g.beginPath(); g.strokeStyle='#d9e2df'; g.lineWidth=1; for(const a of [-60,-45,-30,-20,-10,0,10,20,30,45,60]){
      const k=a*RAD, inner=(a%30===0?RR-8:RR-4);g.moveTo(C+Math.sin(k)*inner,C-Math.cos(k)*inner);g.lineTo(C+Math.sin(k)*RR,C-Math.cos(k)*RR);
    }g.stroke();
    g.strokeStyle = '#f1ece0'; g.lineWidth = 2.4; g.beginPath(); g.arc(C, C, 5, 0, 7); g.moveTo(C - 34, C); g.lineTo(C - 15, C); g.moveTo(C + 15, C); g.lineTo(C + 34, C); g.moveTo(C, C - 9); g.lineTo(C, C - 15); g.stroke();
  }
}
