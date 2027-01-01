import * as T from 'three';
export function canvas(w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void, srgb = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d')!, w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = srgb ? T.SRGBColorSpace : T.NoColorSpace; t.anisotropy = 8; t.wrapS = t.wrapT = T.RepeatWrapping; return t;
}
/** 可無縫平鋪的雜訊：R 粗、G 細。方向隨機、座標先揉彎，斑塊才不會長成方的 */
export function noisePixels(n = 256) {
  const d = new Uint8Array(n * n * 4), A = new Float32Array(n * n), B = new Float32Array(n * n), r = rng(4021), S = (t: number) => t * t * t * (t * (t * 6 - 15) + 10);
  const layer = (f: number) => { const gx = new Float32Array(f * f), gy = new Float32Array(f * f); for (let i = 0; i < f * f; i++) { const a = r() * Math.PI * 2; gx[i] = Math.cos(a); gy[i] = Math.sin(a); } const ox = r(), oy = r();
    return (u: number, v: number) => { const x = (u + ox) * f, y = (v + oy) * f, i = Math.floor(x), j = Math.floor(y), p = x - i, q = y - j, i0 = ((i % f) + f) % f, i1 = (i0 + 1) % f, j0 = ((j % f) + f) % f * f, j1 = (j0 + f) % (f * f), a = gx[j0 + i0] * p + gy[j0 + i0] * q, b = gx[j0 + i1] * (p - 1) + gy[j0 + i1] * q, c = gx[j1 + i0] * p + gy[j1 + i0] * (q - 1), e = gx[j1 + i1] * (p - 1) + gy[j1 + i1] * (q - 1), s = S(p), t = S(q); return a + (b - a) * s + (c + (e - c) * s - a - (b - a) * s) * t; }; };
  const wx = [layer(4), layer(9), layer(19)], wy = [layer(4), layer(9), layer(19)], wa = [.075, .035, .017], a = [5, 7, 11, 21, 43, 83].map(layer), ak = [.8, .75, .55, .27, .14, .07], b = [28, 53, 107].map(layer);
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { const u0 = x / n, v0 = y / n; let u = u0, v = v0; for (let k = 0; k < 3; k++) { u += wx[k](u0, v0) * wa[k]; v += wy[k](u0, v0) * wa[k]; } const i = y * n + x; let s = 0; for (let k = 0; k < a.length; k++) s += a[k](u, v) * ak[k]; A[i] = s; s = 0; for (let k = 0; k < 3; k++) s += b[k](u0, v0) / 2 ** k; B[i] = s; }
  const put = (X: Float32Array, c: number, dev: number) => { let m = 0, q = 0; for (const x of X) m += x; m /= X.length; for (const x of X) q += (x - m) ** 2; q = dev / Math.sqrt(q / X.length); for (let i = 0; i < X.length; i++) d[i * 4 + c] = Math.max(0, Math.min(255, 128 + (X[i] - m) * q)); }; put(A, 0, 36.0); put(B, 1, 44.1); for (let i = 0; i < n * n; i++) { d[i * 4 + 2] = 128; d[i * 4 + 3] = 255; } return d;
}
export function tileNoise(n = 256) {
  const d = noisePixels(n);
  const t = new T.DataTexture(d, n, n); t.wrapS = t.wrapT = T.RepeatWrapping; t.minFilter = T.LinearMipmapLinearFilter; t.magFilter = T.LinearFilter; t.generateMipmaps = true; t.anisotropy = 8; t.needsUpdate = true; return t;
}
export const rng = (s: number) => () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return ((s >>> 8) & 0xffffff) / 0x1000000; };
