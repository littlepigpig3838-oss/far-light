// 發射場四周的草叢：跟著鏡頭搬動的一圈草，位置固定不會滑動，隨風輕擺。
import * as T from 'three'; import { RUN, SITE, height } from '../sim/terrain.ts'; import { HOME } from '../sim/universe.ts'; import { paved } from '../sim/plan.site.ts'; import { LEAF, ground, hasGround } from './forge.ts'; import { rng } from './textures.ts';
const CELL = 8, HALF = 6, PER = 100;
export class Grass {
  mesh: T.InstancedMesh | null = null; private key = ''; private time = { value: 0 };
  constructor(private root: T.Object3D) {
    if (!hasGround('tuft')) return; const p: number[] = [], uv: number[] = [], n: number[] = [], ix: number[] = [];
    for (let k = 0; k < 2; k++) { const a = k * Math.PI / 2 + .4, c = Math.cos(a) * .5, s = Math.sin(a) * .5, b = p.length / 3; p.push(-c, -.04, -s, c, -.04, s, c, .5, s, -c, .5, -s); uv.push(0, 0, 1, 0, 1, 1, 0, 1); for (let i = 0; i < 4; i++) n.push(0, 1, 0); ix.push(b, b + 1, b + 2, b, b + 2, b + 3); }
    const g = new T.BufferGeometry(); g.setAttribute('position', new T.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new T.Float32BufferAttribute(uv, 2)); g.setAttribute('normal', new T.Float32BufferAttribute(n, 3)); g.setIndex(ix);
    const m = new T.MeshLambertMaterial({ map: ground('tuft'), alphaTest: .4, side: T.DoubleSide }); m.map!.wrapS = m.map!.wrapT = T.ClampToEdgeWrapping;
    m.onBeforeCompile = s => { s.uniforms.uT = this.time; s.fragmentShader = s.fragmentShader.replace('#include <normal_fragment_begin>', LEAF); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uT;').replace('#include <begin_vertex>', '#include <begin_vertex>\nfloat ph = instanceMatrix[3].x * .35 + instanceMatrix[3].z * .22; transformed.x += max(0., position.y) * (sin(uT * 1.7 + ph) * .13 + sin(uT * 3.9 + ph * 2.3) * .05);'); };
    this.mesh = new T.InstancedMesh(g, m, (HALF * 2 + 1) ** 2 * PER); this.mesh.receiveShadow = true; this.mesh.frustumCulled = false; root.add(this.mesh);
  }
  private at(x: number, z: number) { const d = SITE.up.clone().multiplyScalar(HOME.radius).addScaledVector(SITE.east, x).addScaledVector(SITE.north, -z).normalize(); return height(d) - SITE.ground; }
  /** 鋪面、道路、建築上不長草 */
  private bare(x: number, z: number) { return paved(x, z) < .25; }
  update(cam: T.Vector3, t: number) {
    const M = this.mesh; if (!M) return; this.time.value = t; const c = this.root.worldToLocal(cam.clone()); M.visible = c.y < 160 && (Math.hypot(c.x, c.z) < 950 || c.x > RUN.e0 - 400 && c.x < RUN.e1 + 300 && Math.abs(c.z + RUN.n) < 400); if (!M.visible) return;
    const cx = Math.round(c.x / CELL), cz = Math.round(c.z / CELL), k = cx + ',' + cz; if (k === this.key) return; this.key = k; let n = 0; const m = new T.Matrix4(), q = new T.Quaternion(), Y = new T.Vector3(0, 1, 0), p = new T.Vector3(), s = new T.Vector3(), col = new T.Color();
    for (let i = -HALF; i <= HALF; i++) for (let j = -HALF; j <= HALF; j++) { const gx = cx + i, gz = cz + j, r = rng((gx * 73856093 ^ gz * 19349663) >>> 0); for (let a = 0; a < PER; a++) { const x = (gx + r() - .5) * CELL, z = (gz + r() - .5) * CELL, w = r(), h = r(), tone = r(), clump = Math.sin(x * .21 + Math.sin(z * .17) * 2) * Math.cos(z * .19) * .5 + .5; if (w > .3 + clump * .8 || this.bare(x, z)) continue; const y = this.at(x, z); if (y + SITE.ground < 5) continue; const far = Math.hypot(x - c.x, z - c.z) / (HALF * CELL), f = (.28 + h * h * .5) * Math.min(1, Math.max(0, (1.02 - far) * 3)); if (f < .05) continue; m.compose(p.set(x, y, z), q.setFromAxisAngle(Y, w * 40), s.set(f, f * (.7 + clump * .6), f)); M.setMatrixAt(n, m); M.setColorAt(n, tone > .95 ? col.setRGB(.34, .29, .16) : col.setRGB(.2 + tone * .1, .25 + tone * .1, .1 + tone * .04)); n++; } }
    M.count = n; M.instanceMatrix.needsUpdate = true; if (M.instanceColor) M.instanceColor.needsUpdate = true;
  }
}
