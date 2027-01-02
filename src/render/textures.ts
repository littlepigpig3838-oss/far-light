import * as T from 'three';
import {keep} from './free.ts';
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

/** Seamless, deterministic and entirely original material micro-geometries. Raw (linear)
 * normal and roughness data use two tiny mipmapped textures per family, generated on demand.
 * The heights are for shading only (no collision/damage changes). */
export type SurfaceFamily='paint'|'metal'|'cast'|'foil'|'ceramic'|'fiber'|'solar'|'stone'|'ice'|'rubber';
const surfaceSeed:Record<SurfaceFamily,number>={paint:331,metal:479,cast:613,foil:761,ceramic:829,fiber:947,solar:1069,stone:1171,ice:1319,rubber:1439};
export function microPixels(family:SurfaceFamily,n=128){const r=rng(surfaceSeed[family]),tau=Math.PI*2,h=new Float32Array(n*n),rough=new Uint8Array(n*n*4),normal=new Uint8Array(n*n*4),coarse=new Float32Array(16*16),detail=new Float32Array(32*32);
 for(let j=0;j<coarse.length;j++)coarse[j]=r()*2-1;for(let j=0;j<detail.length;j++)detail[j]=r()*2-1;
 const noise=(u:number,v:number,g:Float32Array,m:number)=>{const x=u*m,y=v*m,i=Math.floor(x),j=Math.floor(y),a=x-i,b=y-j,p=a*a*(3-2*a),q=b*b*(3-2*b),at=(s:number,t:number)=>g[((t%m+m)%m)*m+(s%m+m)%m];return (at(i,j)*(1-p)+at(i+1,j)*p)*(1-q)+(at(i,j+1)*(1-p)+at(i+1,j+1)*p)*q};
 const sin=(x:number)=>Math.sin(tau*x),abs=Math.abs;
 for(let y=0;y<n;y++)for(let x=0;x<n;x++){const i=y*n+x,u=x/n,v=y/n,A=noise(u,v,coarse,16),B=noise(u,v,detail,32),fine=r()*2-1;let z=0,k=0.9;
  switch(family){
   case 'paint': z=.38*A+.28*B+.06*fine;k=.88+.085*A+.035*B;break;
   case 'metal': {const grain=sin(v*30+.13*sin(u*3)+B*.09);z=.36*grain+.16*A+.06*B;k=.88+.07*grain+.045*A;break;}
   case 'cast': z=.52*A+.26*B+.11*fine;k=.93+.06*A+.035*B;break;
   case 'foil': z=.52*sin(u*5+.7*sin(v*2))+.3*sin(v*9+.3*sin(u*3))+.12*B;k=.91+.08*A+.035*B;break;
   case 'ceramic': z=.58*A+.28*B+.12*fine;k=.94+.045*A+.025*B;break;
   case 'fiber': z=.32*sin(u*16+v*16)*sin(u*16-v*16)+.2*B;k=.95+.035*A;break;
   case 'solar': z=.035*sin(u*32)+.018*sin(v*16)+.014*B;k=.92+.05*A+.02*B;break;
   case 'stone': z=.51*A+.35*B+.09*fine;k=.94+.045*A+.035*B;break;
   case 'ice': z=.43*sin(u*5+.85*sin(v*3))+.32*A+.14*B;k=.8+.16*abs(A)+.04*B;break;
   case 'rubber': z=.36*A+.29*B+.08*fine;k=.94+.05*A+.02*B;break;
  }
  h[i]=z;const c=Math.round(255*Math.min(1,Math.max(.35,k)));rough.set([c,c,c,255],i*4);
 }
 const at=(x:number,y:number)=>h[((y%n+n)%n)*n+(x%n+n)%n];for(let y=0;y<n;y++)for(let x=0;x<n;x++){const dx=(at(x+1,y)-at(x-1,y))*.72,dy=(at(x,y+1)-at(x,y-1))*.72,norm=Math.hypot(dx,dy,1);
  normal.set([Math.round(127.5-127.5*dx/norm),Math.round(127.5-127.5*dy/norm),Math.round(127.5+127.5/norm),255],(y*n+x)*4);}
 return {normal,rough};
}
const microCache=new Map<string,{normal:T.DataTexture;rough:T.DataTexture}>();
export function materialMicro(family:SurfaceFamily,tile=1){const id=family+':'+tile,old=microCache.get(id);if(old)return old;
 const n=128,d=microPixels(family,n);const texture=(rgba:Uint8Array<ArrayBufferLike>)=>{const t=new T.DataTexture(new Uint8Array(rgba),n,n);t.colorSpace=T.NoColorSpace;t.wrapS=t.wrapT=T.RepeatWrapping;t.repeat.setScalar(1/tile);t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter;t.magFilter=T.LinearFilter;t.anisotropy=2;t.needsUpdate=true;return keep(t)};
 const m={normal:texture(d.normal),rough:texture(d.rough)};microCache.set(id,m);return m;
}
