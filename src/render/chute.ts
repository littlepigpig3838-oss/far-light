import * as T from 'three';
import {reducedMotion} from './visual-quality.ts';
import type { Vessel } from '../sim/vessel.ts';
import { canvas, rng } from './textures.ts';

// 傘面每幀重算頂點：拉直 → 縮口半開（像燈泡） → 全開（傘瓣鼓起） → 落地塌下
const G = 24, S = G * 5, N = 20, R = 10, LINE = 21, st = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
let shared: { cloth: T.MeshStandardMaterial; line: T.LineBasicMaterial; bag: T.MeshStandardMaterial; index: number[]; uv: Float32Array } | null = null;
function kit() {
  if (shared) return shared; const r = rng(51);
  const map = canvas(2048, 1024, (g, W, H) => {
    for (let i = 0; i < G; i++) { g.fillStyle = i % 4 === 0 ? '#c68943' : '#e9e2d2'; g.fillRect(i * W / G, 0, W / G + 1, H); }
    g.fillStyle='#b87834'; g.fillRect(0, H * .02, W, H * .05); g.fillStyle = 'rgba(60,50,40,.05)'; for (let x = 0; x < W; x += 8) g.fillRect(x, 0, 1, H); for (let y = 0; y < H; y += 8) g.fillRect(0, y, W, 1);      // 防撕裂格紋
    for (let i = 0; i < G; i++) { const x = i * W / G; g.fillStyle = 'rgba(50,40,32,.45)'; g.fillRect(x - 2, 0, 4, H); g.fillStyle = 'rgba(255,255,255,.18)'; g.fillRect(x + 3, 0, 1, H); for (let k = 1; k < 9; k++) { g.fillStyle = 'rgba(50,40,32,.22)'; g.fillRect(x, k * H / 9 + (i % 2) * 5, W / G, 2); } }
    for (let i = 0; i < 900; i++) { const x = r() * W, y = r() * H, l = 20 + r() * 90; g.strokeStyle = `rgba(${r() < .5 ? '40,32,26' : '255,250,240'},${.03 + r() * .05})`; g.lineWidth = 1 + r() * 3; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + (r() - .5) * 30, y + l / 2, x + (r() - .5) * 40, y + l); g.stroke(); }
    g.fillStyle = 'rgba(60,46,34,.12)'; g.fillRect(0, 0, W, H * .06); g.fillStyle = 'rgba(40,32,26,.5)'; g.fillRect(0, H * .012, W, 5); g.fillRect(0, H * .985, W, 5);
  });
  const cloth = new T.MeshStandardMaterial({ map, side: T.DoubleSide, roughness: .82, color: 0xd8d8d8, emissive: 0xffffff, emissiveMap: map, emissiveIntensity:.15 }), index: number[] = [], uv = new Float32Array((S + 1) * (N + 1) * 2);
  for (let j = 0; j <= N; j++) for (let i = 0; i <= S; i++) { const o = j * (S + 1) + i; uv[o * 2] = i / S; uv[o * 2 + 1] = 1 - j / N; if (j < N && i < S) index.push(o, o + S + 1, o + 1, o + 1, o + S + 1, o + S + 2); }
  return shared = { cloth, index, uv, line: new T.LineBasicMaterial({ color: 0xcfc8b8, transparent: true, opacity: .5 }), bag: new T.MeshStandardMaterial({ color: 0xc4541f, roughness: .9, side: T.DoubleSide }) };
}
/** 一具降落傘。group 的原點是傘繩匯集點，+Y 朝向傘面 */
export class Canopy {
  group = new T.Group(); private geo = new T.BufferGeometry(); private pos = new Float32Array((S + 1) * (N + 1) * 3); private lg = new T.BufferGeometry(); private lp = new Float32Array(G * 4 * 6); private pilot: T.Mesh; private seed: number; private scale: number; private fall = 0; private lean = new T.Vector3();
  constructor(scale: number, seed: number) {
    const k=kit();this.scale = scale; this.seed = seed; this.geo.setIndex(k.index); this.geo.setAttribute('position', new T.BufferAttribute(this.pos, 3).setUsage(T.DynamicDrawUsage)); this.geo.setAttribute('uv', new T.BufferAttribute(k.uv, 2)); const m = new T.Mesh(this.geo, k.cloth); m.castShadow = m.receiveShadow = true; m.frustumCulled = false;
    this.lg.setAttribute('position', new T.BufferAttribute(this.lp, 3).setUsage(T.DynamicDrawUsage)); const l = new T.LineSegments(this.lg, k.line); l.frustumCulled = false; this.pilot = new T.Mesh(new T.SphereGeometry(.95, 20, 10, 0, Math.PI * 2, 0, 1.5), k.bag); this.pilot.frustumCulled = false; this.group.add(m, l, this.pilot); this.group.scale.setScalar(scale); this.group.visible = false;
  }
  /** up：地面朝上方向；ground：匯集點離地高度；都在 group 的父座標 */
  update(s: Vessel, dir: T.Vector3, up: T.Vector3, ground: number, t: number, dt: number, day: number) {
    const down = s.chute === 'down', on = s.chute === 'open' || down; this.group.visible = on; if (!on) { this.fall = 0; return; }
    this.fall = down ? Math.min(1, this.fall + dt / 6.5) : 0; const c = this.fall, tt = t + this.seed * 7, T0 = s.chuteT, ext = st(.02, .85, T0), w = down ? 1 - .45 * st(0, .5, c) : Math.min(1.12, s.chuteFill), m = st(.1, .75, w), q = Math.min(1.4, .35 + s.qdyn / 500) * (down ? 1 - c : 1), ph = 1.52 * st(0, .55, c), cp = Math.cos(ph), sp = Math.sin(ph), flat = st(.25, .95, c), gy = -ground / this.scale + .12; kit().cloth.emissiveIntensity=.02+day*.24; kit().line.opacity = .13 + .4 * m;
    if (down && !c || !down) this.lean.set(Math.sin(this.seed * 2.4), 0, Math.cos(this.seed * 2.4));
    this.group.quaternion.setFromUnitVectors(Yup, down ? tmp.copy(dir).lerp(up, st(0, .2, c)).normalize() : dir);
    // 縮口時布料收成一束：口徑小、身長長
    const open = Math.max(.05, w), rs = R * (.1 * (1 - m) + .965 * m) * Math.min(1.08, .55 + open * .55 + .02 * Math.sin(tt * 2.1) * m), skirt = Math.sqrt(Math.max(4, LINE * LINE - rs * rs)) * (.1 + .9 * ext) * (down ? 1 - .25 * c : 1), P = this.pos, lx = this.lean.x, lz = this.lean.z;
    for (let j = 0; j <= N; j++) {
      const u = j / N, a0 = .075 + u * 1.5, rf = Math.sin(a0) / Math.sin(1.575) * (1 - .035 * st(.88, 1, u)), yf = Math.cos(a0) * .66 * R, bulb = (.1 + 1.05 * Math.pow(Math.sin(Math.PI * Math.min(1, u * .86 + .05)), .8)) * R * (.075 + .95 * open * (1 - .2 * m)), yc = (1 - u) * R * 1.18, rr0 = m >= 1 ? rf * rs : bulb * (1 - m) + rf * rs * m, yy = yc * (1 - m) + yf * m;
      for (let i = 0; i <= S; i++) {
        const a = (i % S) / S * 6.2831853, v = Math.abs(Math.sin(a * G / 2)), fold = .5 + .5 * Math.sin(a * G + u * 3);
        let rr = rr0 * (1 - (.075 * m + .34 * (1 - m)) * (1 - Math.pow(v, .7)) * st(.02, .5, u)) * (1 - .12 * (1 - m) * fold), y = yy + skirt - .35 * v * u * u * m;
        const still=reducedMotion()?.25:1;const wob=(Math.sin(3*a+tt*2.3+this.seed)*.5+Math.sin(2*a-tt*1.7)*.5)*still,flap=(Math.sin(a*11+tt*15)*.5+Math.sin(a*17-tt*21)*.5)*still; rr += (wob * .022 * (1 + 3 * (1 - m)) * rr0 + flap * .055 * u ** 4 * q) * (1 - flat); y += (wob * .16 * u + flap * .1 * u ** 5 * q) * (1 - flat);
        let x = Math.sin(a) * rr, z = Math.cos(a) * rr;
        if (c > 0) { const along = x * lx + z * lz, na = along * cp + y * sp, ny = y * cp - along * sp; x += lx * (na - along); z += lz * (na - along); const cr = .3 + .34 * Math.sin(a * 5 + u * 9 + this.seed) * Math.sin(u * 14 - a * 3) + .2 * Math.sin(a * 13 + u * 21), pw = Math.max(gy + .04 + u * .05, ny); y = pw + (gy + .05 + Math.max(0, cr) * (1 - .3 * u) - pw) * flat; }
        const o = (j * (S + 1) + i) * 3; P[o] = x; P[o + 1] = y; P[o + 2] = z;
      }
    }
    this.geo.attributes.position.needsUpdate=true; this.geo.computeVertexNormals(); { const nn = this.geo.attributes.normal; for (let j = 0; j <= N; j++) { const a = j * (S + 1), b = a + S, x = nn.getX(a) + nn.getX(b), y = nn.getY(a) + nn.getY(b), z = nn.getZ(a) + nn.getZ(b), l = Math.hypot(x, y, z) || 1; nn.setXYZ(a, x / l, y / l, z / l); nn.setXYZ(b, x / l, y / l, z / l); } }
    // 傘繩：每條四段，張緊時筆直，鬆了會垂下
    const L = this.lp; for (let g = 0; g < G; g++) { const o = (N * (S + 1) + g * 5) * 3, x = P[o], y = P[o + 1], z = P[o + 2]; for (let k = 0; k < 4; k++) for (let e = 0; e < 2; e++) { const f = (k + e) / 4, sag = Math.sin(f * Math.PI) * (.9 * st(.05, .5, c) + .25 * (1 - ext)), i = (g * 4 + k) * 6 + e * 3; L[i] = x * f + Math.sin(tt * 3 + g) * .05 * Math.sin(f * 3.14) * (1 - c); L[i + 1] = Math.max(c > 0 ? gy : -9, y * f - sag); L[i + 2] = z * f; } }
    this.lg.attributes.position.needsUpdate = true;
    // 引導傘一路跟在頂端
    const top = skirt + R * (.7 + .5 * (1 - m)); this.pilot.position.set(lx * top * sp + Math.sin(tt * 1.6) * .5 * (1 - c), Math.max(gy + .1, top * cp + 3.2 * (1 - c)), lz * top * sp + Math.cos(tt * 1.3) * .5 * (1 - c)); this.pilot.scale.set(1, 1 - .85 * flat, 1);
  }
  dispose() { this.geo.dispose(); this.lg.dispose(); this.pilot.geometry.dispose(); }
}
const Yup = new T.Vector3(0, 1, 0), tmp = new T.Vector3();
