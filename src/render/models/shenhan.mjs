// Shenhan Cryogenics ("深寒低溫") spacecraft parts for 《遠方有光》
// Pure ES module: zero external dependencies, deterministic geometry, meter-scale UVs.

const TAU = Math.PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function norm3(x, y, z) {
  const len = Math.hypot(x, y, z);
  if (len < 1e-8) return [0, 1, 0];
  return [x / len, y / len, z / len];
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function dot3(ax, ay, az, bx, by, bz) {
  return ax * bx + ay * by + az * bz;
}

function makeBucket() {
  return { pos: [], norm: [], uv: [], idx: [] };
}

class MeshCollector {
  constructor(T) {
    this.T = T;
    this.buckets = new Map();
  }

  get(mat) {
    let b = this.buckets.get(mat);
    if (!b) {
      b = makeBucket();
      this.buckets.set(mat, b);
    }
    return b;
  }

  pushVert(b, x, y, z, nx, ny, nz, u, v) {
    const i = b.pos.length / 3;
    b.pos.push(x, y, z);
    b.norm.push(nx, ny, nz);
    b.uv.push(u, v);
    return i;
  }

  // Planar outward quad (p0, p1, p2, p3) in CCW order, exact meter-scale UV projection
  addQuad(mat, p0, p1, p2, p3) {
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    const c = cross3(e1x, e1y, e1z, e2x, e2y, e2z);
    const nLen = Math.hypot(c[0], c[1], c[2]);
    if (nLen < 1e-10) return;
    const nx = c[0] / nLen, ny = c[1] / nLen, nz = c[2] / nLen;
    const tx = norm3(e1x, e1y, e1z);
    const ty = cross3(nx, ny, nz, tx[0], tx[1], tx[2]);
    const b = this.get(mat);
    const pts = [p0, p1, p2, p3];
    const base = b.pos.length / 3;
    for (let k = 0; k < 4; k++) {
      const dx = pts[k][0] - p0[0], dy = pts[k][1] - p0[1], dz = pts[k][2] - p0[2];
      const u = dot3(dx, dy, dz, tx[0], tx[1], tx[2]);
      const v = dot3(dx, dy, dz, ty[0], ty[1], ty[2]);
      this.pushVert(b, pts[k][0], pts[k][1], pts[k][2], nx, ny, nz, u, v);
    }
    b.idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  }

  // Chamfered bar / frustum box protruding along +fwd from 0 to depth (right x up = fwd)
  addFrustumBox(mat, origin, right, up, fwd, w0, l0, w1, l1, depth, withBack = false) {
    const pt = (lx, ly, lz) => [
      origin[0] + right[0] * lx + up[0] * ly + fwd[0] * lz,
      origin[1] + right[1] * lx + up[1] * ly + fwd[1] * lz,
      origin[2] + right[2] * lx + up[2] * ly + fwd[2] * lz,
    ];
    const hw0 = w0 * 0.5, hl0 = l0 * 0.5;
    const hw1 = w1 * 0.5, hl1 = l1 * 0.5;
    const b0 = pt(-hw0, -hl0, 0);
    const b1 = pt(hw0, -hl0, 0);
    const b2 = pt(hw0, hl0, 0);
    const b3 = pt(-hw0, hl0, 0);
    const t0 = pt(-hw1, -hl1, depth);
    const t1 = pt(hw1, -hl1, depth);
    const t2 = pt(hw1, hl1, depth);
    const t3 = pt(-hw1, hl1, depth);
    this.addQuad(mat, t0, t1, t2, t3);
    this.addQuad(mat, b0, b1, t1, t0);
    this.addQuad(mat, b1, b2, t2, t1);
    this.addQuad(mat, b2, b3, t3, t2);
    this.addQuad(mat, b3, b0, t0, t3);
    if (withBack) {
      this.addQuad(mat, b1, b0, b3, b2);
    }
  }

  // Oriented box centered at `center` with orthonormal basis (right, up, fwd), right x up = fwd
  addBox(mat, center, right, up, fwd, sx, sy, sz) {
    const origin = [
      center[0] - fwd[0] * sz * 0.5,
      center[1] - fwd[1] * sz * 0.5,
      center[2] - fwd[2] * sz * 0.5,
    ];
    this.addFrustumBox(mat, origin, right, up, fwd, sx, sy, sx, sy, sz, true);
  }

  // Axis-aligned lathe around vertical axis (cx, *, cz).
  // Profile points [r, y] must trace CCW around the solid cross-section for outward normals.
  addLathe(mat, pts, seg, opts = {}) {
    const smooth = opts.smooth || false;
    const cx = opts.cx || 0;
    const cz = opts.cz || 0;
    const planarCap = opts.planarCap !== undefined ? opts.planarCap : true;
    const b = this.get(mat);
    let vAcc = opts.vOffset || 0;

    if (!smooth) {
      for (let i = 0; i < pts.length - 1; i++) {
        const r0 = pts[i][0], y0 = pts[i][1];
        const r1 = pts[i + 1][0], y1 = pts[i + 1][1];
        const dr = r1 - r0, dy = y1 - y0;
        const segLen = Math.hypot(dr, dy);
        if (segLen < 1e-7) continue;
        const nr = dy / segLen;
        const ny = -dr / segLen;
        const isFlat = planarCap && Math.abs(dy) < 1e-5;
        const rAvg = Math.max(0.5 * (r0 + r1), 0.02);
        const circ = TAU * rAvg;
        const base0 = b.pos.length / 3;
        for (let s = 0; s <= seg; s++) {
          const frac = s / seg;
          const th = frac * TAU;
          const ct = Math.cos(th), st = Math.sin(th);
          const x = cx + r0 * ct, z = cz + r0 * st;
          const u = isFlat ? r0 * ct : frac * circ;
          const v = isFlat ? r0 * st : vAcc;
          this.pushVert(b, x, y0, z, nr * ct, ny, nr * st, u, v);
        }
        const base1 = b.pos.length / 3;
        for (let s = 0; s <= seg; s++) {
          const frac = s / seg;
          const th = frac * TAU;
          const ct = Math.cos(th), st = Math.sin(th);
          const x = cx + r1 * ct, z = cz + r1 * st;
          const u = isFlat ? r1 * ct : frac * circ;
          const v = isFlat ? r1 * st : vAcc + segLen;
          this.pushVert(b, x, y1, z, nr * ct, ny, nr * st, u, v);
        }
        for (let s = 0; s < seg; s++) {
          const a = base0 + s, b0 = base0 + s + 1;
          const d = base1 + s, c = base1 + s + 1;
          if (r0 > 1e-6 && r1 > 1e-6) {
            b.idx.push(a, d, c, a, c, b0);
          } else if (r0 <= 1e-6 && r1 > 1e-6) {
            b.idx.push(a, d, c);
          } else if (r0 > 1e-6 && r1 <= 1e-6) {
            b.idx.push(a, c, b0);
          }
        }
        vAcc += segLen;
      }
      return vAcc;
    }

    // Smooth-shaded lathe (e.g. ellipsoidal domes)
    const nPts = pts.length;
    const segN = [];
    const vList = [vAcc];
    let rMax = 0.02;
    for (let i = 0; i < nPts; i++) {
      if (pts[i][0] > rMax) rMax = pts[i][0];
    }
    for (let i = 0; i < nPts - 1; i++) {
      const dr = pts[i + 1][0] - pts[i][0];
      const dy = pts[i + 1][1] - pts[i][1];
      const len = Math.hypot(dr, dy);
      segN.push(len > 1e-7 ? [dy / len, -dr / len] : [1, 0]);
      vAcc += len;
      vList.push(vAcc);
    }
    const vertN = [];
    for (let i = 0; i < nPts; i++) {
      if (pts[i][0] <= 1e-6) {
        const ref = i === 0 ? segN[0] : segN[nPts - 2];
        vertN.push([0, ref[1] >= 0 ? 1 : -1]);
      } else if (i === 0) {
        vertN.push(segN[0]);
      } else if (i === nPts - 1) {
        vertN.push(segN[nPts - 2]);
      } else {
        const ax = segN[i - 1][0] + segN[i][0];
        const ay = segN[i - 1][1] + segN[i][1];
        const l = Math.hypot(ax, ay);
        vertN.push(l > 1e-7 ? [ax / l, ay / l] : segN[i]);
      }
    }
    const circ = TAU * rMax;
    const ringBases = [];
    for (let i = 0; i < nPts; i++) {
      ringBases.push(b.pos.length / 3);
      const r = pts[i][0], y = pts[i][1];
      const nr = vertN[i][0], ny = vertN[i][1];
      for (let s = 0; s <= seg; s++) {
        const frac = s / seg;
        const th = frac * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        this.pushVert(b, cx + r * ct, y, cz + r * st, nr * ct, ny, nr * st, frac * circ, vList[i]);
      }
    }
    for (let i = 0; i < nPts - 1; i++) {
      const r0 = pts[i][0], r1 = pts[i + 1][0];
      const base0 = ringBases[i], base1 = ringBases[i + 1];
      for (let s = 0; s < seg; s++) {
        const a = base0 + s, b0 = base0 + s + 1;
        const d = base1 + s, c = base1 + s + 1;
        if (r0 > 1e-6 && r1 > 1e-6) {
          b.idx.push(a, d, c, a, c, b0);
        } else if (r0 <= 1e-6 && r1 > 1e-6) {
          b.idx.push(a, d, c);
        } else if (r0 > 1e-6 && r1 <= 1e-6) {
          b.idx.push(a, c, b0);
        }
      }
    }
    return vAcc;
  }

  // Oriented cylinder/frustum from point A to point B
  addCyl(mat, pA, pB, rA, rB, seg, capA = true, capB = true) {
    const dx = pB[0] - pA[0], dy = pB[1] - pA[1], dz = pB[2] - pA[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-7) return;
    const ax = dx / len, ay = dy / len, az = dz / len;
    const ref = Math.abs(az) < 0.9 ? [0, 0, 1] : [1, 0, 0];
    const r0 = cross3(ax, ay, az, ref[0], ref[1], ref[2]);
    const right = norm3(r0[0], r0[1], r0[2]);
    const fwd = cross3(right[0], right[1], right[2], ax, ay, az);

    const b = this.get(mat);
    const dr = rB - rA;
    const slant = Math.hypot(dr, len);
    const nr = len / slant;
    const ny = -dr / slant;
    const rAvg = Math.max(0.5 * (rA + rB), 0.01);
    const circ = TAU * rAvg;

    const base0 = b.pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const frac = s / seg;
      const th = frac * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      const rx = right[0] * ct + fwd[0] * st;
      const ry = right[1] * ct + fwd[1] * st;
      const rz = right[2] * ct + fwd[2] * st;
      this.pushVert(
        b,
        pA[0] + rx * rA, pA[1] + ry * rA, pA[2] + rz * rA,
        rx * nr + ax * ny, ry * nr + ay * ny, rz * nr + az * ny,
        frac * circ, 0
      );
    }
    const base1 = b.pos.length / 3;
    for (let s = 0; s <= seg; s++) {
      const frac = s / seg;
      const th = frac * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      const rx = right[0] * ct + fwd[0] * st;
      const ry = right[1] * ct + fwd[1] * st;
      const rz = right[2] * ct + fwd[2] * st;
      this.pushVert(
        b,
        pB[0] + rx * rB, pB[1] + ry * rB, pB[2] + rz * rB,
        rx * nr + ax * ny, ry * nr + ay * ny, rz * nr + az * ny,
        frac * circ, slant
      );
    }
    for (let s = 0; s < seg; s++) {
      const a = base0 + s, b0 = base0 + s + 1;
      const d = base1 + s, c = base1 + s + 1;
      if (rA > 1e-6 && rB > 1e-6) b.idx.push(a, d, c, a, c, b0);
      else if (rA <= 1e-6 && rB > 1e-6) b.idx.push(a, d, c);
      else if (rA > 1e-6 && rB <= 1e-6) b.idx.push(a, c, b0);
    }

    if (capA && rA > 1e-6) {
      const cIdx = this.pushVert(b, pA[0], pA[1], pA[2], -ax, -ay, -az, 0, 0);
      const ringStart = b.pos.length / 3;
      for (let s = 0; s < seg; s++) {
        const th = (s / seg) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const rx = right[0] * ct + fwd[0] * st;
        const ry = right[1] * ct + fwd[1] * st;
        const rz = right[2] * ct + fwd[2] * st;
        this.pushVert(b, pA[0] + rx * rA, pA[1] + ry * rA, pA[2] + rz * rA, -ax, -ay, -az, rA * ct, rA * st);
      }
      for (let s = 0; s < seg; s++) {
        b.idx.push(cIdx, ringStart + s, ringStart + ((s + 1) % seg));
      }
    }

    if (capB && rB > 1e-6) {
      const cIdx = this.pushVert(b, pB[0], pB[1], pB[2], ax, ay, az, 0, 0);
      const ringStart = b.pos.length / 3;
      for (let s = 0; s < seg; s++) {
        const th = (s / seg) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const rx = right[0] * ct + fwd[0] * st;
        const ry = right[1] * ct + fwd[1] * st;
        const rz = right[2] * ct + fwd[2] * st;
        this.pushVert(b, pB[0] + rx * rB, pB[1] + ry * rB, pB[2] + rz * rB, ax, ay, az, rB * ct, rB * st);
      }
      for (let s = 0; s < seg; s++) {
        b.idx.push(cIdx, ringStart + ((s + 1) % seg), ringStart + s);
      }
    }
  }

  // Horizontal torus ring centered at (0, yCenter, 0) in XZ plane
  addTorus(mat, yCenter, majorR, minorR, segM, segm) {
    const b = this.get(mat);
    const majorCirc = TAU * majorR;
    const minorCirc = TAU * minorR;
    const base = b.pos.length / 3;
    for (let i = 0; i <= segM; i++) {
      const uFrac = i / segM;
      const u = uFrac * TAU;
      const cu = Math.cos(u), su = Math.sin(u);
      for (let j = 0; j <= segm; j++) {
        const vFrac = j / segm;
        const v = vFrac * TAU;
        const cv = Math.cos(v), sv = Math.sin(v);
        const rr = majorR + minorR * cv;
        this.pushVert(
          b,
          rr * cu, yCenter + minorR * sv, rr * su,
          cv * cu, sv, cv * su,
          uFrac * majorCirc, vFrac * minorCirc
        );
      }
    }
    const stride = segm + 1;
    for (let i = 0; i < segM; i++) {
      for (let j = 0; j < segm; j++) {
        const a = base + i * stride + j;
        const b0 = base + (i + 1) * stride + j;
        const c = base + (i + 1) * stride + j + 1;
        const d = base + i * stride + j + 1;
        b.idx.push(a, d, c, a, c, b0);
      }
    }
  }

  toGroup() {
    const T = this.T;
    const group = new T.Group();
    for (const [name, b] of this.buckets.entries()) {
      if (b.idx.length === 0) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      const mat = new T.MeshStandardMaterial({ name });
      const mesh = new T.Mesh(geo, mat);
      mesh.name = name;
      group.add(mesh);
    }
    return group;
  }
}

// Compute right-handed orthonormal frame on a surface of revolution at angle theta
// slopeDr = rTop - rBot, slopeDy = yTop - yBot (dy > 0)
function surfaceFrame(theta, slopeDr, slopeDy) {
  const ct = Math.cos(theta), st = Math.sin(theta);
  const slant = Math.hypot(slopeDr, slopeDy);
  const up = [(slopeDr * ct) / slant, slopeDy / slant, (slopeDr * st) / slant];
  const fwd = [(slopeDy * ct) / slant, -slopeDr / slant, (slopeDy * st) / slant];
  const right = cross3(up[0], up[1], up[2], fwd[0], fwd[1], fwd[2]);
  return { right, up, fwd };
}

// Shared Shenhan Cryogenics signature component: low-profile cryogenic fill/drain umbilical panel
function addCryoUmbilical(col, origin, right, up, fwd, w, h, d) {
  const pt = (lx, ly, lz) => [
    origin[0] + right[0] * lx + up[0] * ly + fwd[0] * lz,
    origin[1] + right[1] * lx + up[1] * ly + fwd[1] * lz,
    origin[2] + right[2] * lx + up[2] * ly + fwd[2] * lz,
  ];
  const frameD = d * 0.58;
  // Ice-blue protective beveled shroud
  col.addFrustumBox('paint_b', origin, right, up, fwd, w, h, w * 0.88, h * 0.88, frameD, false);
  // Dark recessed valve deck
  col.addFrustumBox(
    'dark_metal',
    pt(0, 0, frameD * 0.85),
    right, up, fwd,
    w * 0.78, h * 0.78, w * 0.74, h * 0.74, frameD * 0.22, false
  );
  const deckZ = frameD * 1.07;
  const nozzleR = Math.min(w * 0.14, h * 0.15);
  const nozzleLen = d * 0.36;

  // Dual cryogenic quick-disconnect couplings (fill & drain)
  const ys = [h * 0.17, -h * 0.17];
  for (let k = 0; k < 2; k++) {
    const cx = -w * 0.14;
    const cy = ys[k];
    col.addCyl('rubber', pt(cx, cy, deckZ - 0.002), pt(cx, cy, deckZ + nozzleLen * 0.28), nozzleR * 1.12, nozzleR * 1.08, 8, false, true);
    col.addCyl('bare_alu', pt(cx, cy, deckZ + nozzleLen * 0.24), pt(cx, cy, deckZ + nozzleLen * 0.78), nozzleR * 0.86, nozzleR * 0.78, 8, false, true);
    col.addCyl('steel', pt(cx, cy, deckZ + nozzleLen * 0.74), pt(cx, cy, deckZ + nozzleLen), nozzleR * 0.54, nozzleR * 0.44, 6, false, true);
  }

  // Right-side cryo pressure sight gauge & status indicator
  const gx = w * 0.21;
  const gR = Math.min(w * 0.11, h * 0.11);
  col.addCyl('steel', pt(gx, h * 0.15, deckZ - 0.002), pt(gx, h * 0.15, deckZ + nozzleLen * 0.42), gR * 1.15, gR * 1.05, 6, false, true);
  col.addCyl('glass', pt(gx, h * 0.15, deckZ + nozzleLen * 0.38), pt(gx, h * 0.15, deckZ + nozzleLen * 0.48), gR * 0.84, gR * 0.80, 6, false, true);
  col.addFrustumBox(
    'light',
    pt(gx, -h * 0.06, deckZ),
    right, up, fwd,
    w * 0.12, h * 0.06, w * 0.10, h * 0.045, nozzleLen * 0.32, false
  );
  col.addFrustumBox(
    'bare_alu',
    pt(gx, -h * 0.22, deckZ),
    right, up, fwd,
    w * 0.16, h * 0.10, w * 0.12, h * 0.07, nozzleLen * 0.45, false
  );
}

// Shared Shenhan Cryogenics signature component: vacuum-jacket evacuation port
function addVacuumPort(col, origin, right, up, fwd, rad, depth) {
  const pt = (lx, ly, lz) => [
    origin[0] + right[0] * lx + up[0] * ly + fwd[0] * lz,
    origin[1] + right[1] * lx + up[1] * ly + fwd[1] * lz,
    origin[2] + right[2] * lx + up[2] * ly + fwd[2] * lz,
  ];
  col.addCyl('dark_metal', origin, pt(0, 0, depth * 0.35), rad * 1.05, rad * 0.96, 8, false, true);
  col.addCyl('bare_alu', pt(0, 0, depth * 0.30), pt(0, 0, depth * 0.78), rad * 0.72, rad * 0.66, 8, false, true);
  col.addCyl('steel', pt(0, 0, depth * 0.74), pt(0, 0, depth), rad * 0.46, rad * 0.42, 6, false, true);
  // Twin protective ice-blue guard cheeks
  const guardW = rad * 0.32;
  const guardL = rad * 1.55;
  col.addFrustumBox('paint_b', pt(-rad * 0.92, 0, 0), right, up, fwd, guardW, guardL, guardW * 0.72, guardL * 0.82, depth * 0.92, false);
  col.addFrustumBox('paint_b', pt(rad * 0.92, 0, 0), right, up, fwd, guardW, guardL, guardW * 0.72, guardL * 0.82, depth * 0.92, false);
}

// Shared annular boil-off recovery ring + clamps + pressure-relief valve
function addBoilOffRing(col, yCenter, ringR, tubeR, segM, nClamps, valveAngle) {
  col.addTorus('bare_alu', yCenter, ringR, tubeR, segM, 6);
  const clampW = tubeR * 2.1;
  const clampH = tubeR * 2.5;
  const clampD = tubeR * 2.2;
  for (let i = 0; i < nClamps; i++) {
    const th = (i / nClamps) * TAU + Math.PI / nClamps;
    const ct = Math.cos(th), st = Math.sin(th);
    const { right, up, fwd } = surfaceFrame(th, 0, 1);
    const baseR = ringR - tubeR * 1.4;
    col.addFrustumBox(
      'dark_metal',
      [baseR * ct, yCenter, baseR * st],
      right, up, fwd,
      clampW, clampH, clampW * 0.82, clampH * 0.82, clampD, false
    );
  }
  // Pressure relief T-valve boss
  const vc = Math.cos(valveAngle), vs = Math.sin(valveAngle);
  const vr = ringR;
  col.addCyl(
    'steel',
    [vr * vc, yCenter - tubeR * 1.4, vr * vs],
    [vr * vc, yCenter + tubeR * 1.7, vr * vs],
    tubeR * 1.25, tubeR * 1.15, 6, true, true
  );
}

// Shared builder for vacuum-jacketed cryo tanks (`cryo` cylinder and `cryoA` conical adapter)
function buildCryoTank(T, h, R0, R1, isConical) {
  const col = new MeshCollector(T);
  const seg = 32;
  const rAt = (y) => R0 + (R1 - R0) * (y / h);
  const rMin = Math.min(R0, R1);
  const rMid = 0.5 * (R0 + R1);
  const flangeH = clamp(h * 0.055, 0.032, 0.09);
  const grooveH = clamp(h * 0.09, 0.055, 0.135);
  const yBot = flangeH + grooveH;
  const yTop = h - flangeH - grooveH;
  const barrelH = yTop - yBot;
  const barrelSlant = Math.hypot(barrelH, rAt(yTop) - rAt(yBot));
  const lipY = Math.min(0.014, flangeH * 0.28);
  const capInset = Math.min(0.035, flangeH * 0.55);

  // 1. Bottom recessed cryo dome & machined flange (flat at y = 0)
  const rBotInner = 0.82 * R0;
  col.addLathe('foil_silver', [
    [0, capInset + 0.012],
    [rBotInner * 0.55, capInset + 0.008],
    [rBotInner * 0.92, capInset],
  ], seg, { planarCap: true });
  col.addLathe('dark_metal', [
    [rBotInner * 0.92, capInset],
    [rBotInner, capInset],
    [rBotInner, 0],
  ], seg, { planarCap: true });
  const rFlangeBotTop = rAt(flangeH);
  col.addLathe('bare_alu', [
    [rBotInner, 0],
    [R0, 0],
    [R0 * 1.006, lipY],
    [rFlangeBotTop * 1.006, flangeH - lipY * 0.5],
    [rFlangeBotTop * 0.955, flangeH],
  ], seg, { planarCap: true });

  // 2. Lower recessed thermal collar groove
  const gB1 = flangeH + grooveH * 0.25;
  const gB2 = flangeH + grooveH * 0.75;
  col.addLathe('dark_metal', [
    [rFlangeBotTop * 0.955, flangeH],
    [rAt(gB1) * 0.942, gB1],
  ], seg);
  col.addLathe('foil_silver', [
    [rAt(gB1) * 0.942, gB1],
    [rAt(gB2) * 0.942, gB2],
  ], seg);
  col.addLathe('steel', [
    [rAt(gB2) * 0.942, gB2],
    [rAt(gB2 + grooveH * 0.12) * 0.956, gB2 + grooveH * 0.12],
    [rAt(yBot) * 0.948, yBot],
  ], seg);

  // 3. Main vacuum-jacketed insulated barrel (frost white + ice blue collar stripes)
  const bandH = clamp(barrelH * 0.10, 0.04, 0.18);
  const chamH = Math.min(0.025, barrelH * 0.04);
  const yBCham = yBot + chamH;
  const yBBand0 = yBCham + Math.min(0.015, barrelH * 0.02);
  const yBBand1 = yBBand0 + bandH;
  const yTBand1 = yTop - chamH - Math.min(0.015, barrelH * 0.02);
  const yTBand0 = yTBand1 - bandH;
  const yTCham = yTop - chamH;

  col.addLathe('paint_a', [
    [rAt(yBot) * 0.948, yBot],
    [rAt(yBCham) * 0.994, yBCham],
    [rAt(yBBand0) * 0.994, yBBand0],
  ], seg);
  col.addLathe('paint_b', [
    [rAt(yBBand0) * 0.994, yBBand0],
    [rAt(yBBand0) * 1.002, yBBand0 + 0.004],
    [rAt(yBBand1) * 1.002, yBBand1 - 0.004],
    [rAt(yBBand1) * 0.994, yBBand1],
  ], seg);
  col.addLathe('paint_a', [
    [rAt(yBBand1) * 0.994, yBBand1],
    [rAt(yTBand0) * 0.994, yTBand0],
  ], seg);
  col.addLathe('paint_b', [
    [rAt(yTBand0) * 0.994, yTBand0],
    [rAt(yTBand0) * 1.002, yTBand0 + 0.004],
    [rAt(yTBand1) * 1.002, yTBand1 - 0.004],
    [rAt(yTBand1) * 0.994, yTBand1],
  ], seg);
  col.addLathe('paint_a', [
    [rAt(yTBand1) * 0.994, yTBand1],
    [rAt(yTCham) * 0.994, yTCham],
    [rAt(yTop) * 0.948, yTop],
  ], seg);

  // 4. Upper recessed thermal collar groove
  const gT1 = yTop + grooveH * 0.25;
  const gT2 = yTop + grooveH * 0.75;
  const rFlangeTopBot = rAt(h - flangeH);
  col.addLathe('steel', [
    [rAt(yTop) * 0.948, yTop],
    [rAt(yTop + grooveH * 0.12) * 0.956, yTop + grooveH * 0.12],
    [rAt(gT1) * 0.942, gT1],
  ], seg);
  col.addLathe('foil_silver', [
    [rAt(gT1) * 0.942, gT1],
    [rAt(gT2) * 0.942, gT2],
  ], seg);
  col.addLathe('dark_metal', [
    [rAt(gT2) * 0.942, gT2],
    [rFlangeTopBot * 0.955, h - flangeH],
  ], seg);

  // 5. Top machined flange & recessed cryo hatch (flat at y = h)
  const rTopInner = 0.82 * R1;
  col.addLathe('bare_alu', [
    [rFlangeTopBot * 0.955, h - flangeH],
    [rFlangeTopBot * 1.006, h - flangeH + lipY * 0.5],
    [R1 * 1.006, h - lipY],
    [R1, h],
    [rTopInner, h],
  ], seg, { planarCap: true });
  col.addLathe('dark_metal', [
    [rTopInner, h],
    [rTopInner, h - capInset],
    [rTopInner * 0.92, h - capInset],
  ], seg, { planarCap: true });
  col.addLathe('foil_silver', [
    [rTopInner * 0.92, h - capInset],
    [rTopInner * 0.35, h - capInset - 0.008],
    [rTopInner * 0.24, h - capInset - 0.012],
  ], seg, { planarCap: true });
  col.addLathe('bare_alu', [
    [rTopInner * 0.24, h - capInset - 0.012],
    [rTopInner * 0.24, h - capInset * 0.45],
    [0, h - capInset * 0.45],
  ], seg, { planarCap: true });

  // 6. Upper & lower annular boil-off recovery rings (環形蒸發回收管)
  const yLowRing = flangeH + grooveH * 0.5;
  const yHiRing = yTop + grooveH * 0.5;
  const rLowAt = rAt(yLowRing);
  const rHiAt = rAt(yHiRing);
  const tubeRLow = clamp(Math.min(rLowAt * 0.022, grooveH * 0.23), 0.010, 0.036);
  const tubeRHi = clamp(Math.min(rHiAt * 0.022, grooveH * 0.23), 0.010, 0.036);
  addBoilOffRing(col, yLowRing, rLowAt * 0.985, tubeRLow, seg, 6, Math.PI * 0.25);
  addBoilOffRing(col, yHiRing, rHiAt * 0.985, tubeRHi, seg, 6, Math.PI * 1.25);

  // 7. Fixed-spacing circumferential MLI blanket retaining straps (外露的多層隔熱毯壓條)
  const strapPitch = 0.56;
  const spanLen = isConical ? barrelSlant : barrelH;
  const maxStraps = isConical ? 8 : 10;
  const nStraps = Math.max(1, Math.min(maxStraps, Math.round(spanLen / strapPitch)));
  const strapZone0 = yBBand1;
  const strapZone1 = yTBand0;
  const strapZoneH = Math.max(0.08, strapZone1 - strapZone0);
  const foilHalfH = Math.min(0.026, strapZoneH / (nStraps * 4.2));
  const battenHalfH = foilHalfH * 0.52;

  for (let k = 0; k < nStraps; k++) {
    const sy = strapZone0 + ((k + 0.5) / nStraps) * strapZoneH;
    const rS0 = rAt(sy - foilHalfH);
    const rS1 = rAt(sy + foilHalfH);
    const rB0 = rAt(sy - battenHalfH);
    const rB1 = rAt(sy + battenHalfH);
    const rMidS = rAt(sy);
    const battenOut = Math.min(rMidS * 0.018, 0.026);
    // Exposed silver MLI seam band
    col.addLathe('foil_silver', [
      [rS0 * 1.000, sy - foilHalfH],
      [rS1 * 1.000, sy + foilHalfH],
    ], seg);
    // Beveled aluminum clamping batten ring
    const bHalfTop = battenHalfH * 0.62;
    col.addLathe('bare_alu', [
      [rB0 * 1.001, sy - battenHalfH],
      [rAt(sy - bHalfTop) + battenOut, sy - bHalfTop],
      [rAt(sy + bHalfTop) + battenOut, sy + bHalfTop],
      [rB1 * 1.001, sy + battenHalfH],
    ], seg);
    // 4 steel tension buckle locks per strap
    const buckW = clamp(rMidS * 0.045, 0.024, 0.075);
    const buckH = battenHalfH * 2.5;
    const buckD = Math.min(rMidS * 0.024, 0.032);
    for (let j = 0; j < 4; j++) {
      const th = j * (Math.PI * 0.5) + Math.PI * 0.25;
      const { right, up, fwd } = surfaceFrame(th, R1 - R0, h);
      const rBase = rMidS * 0.996;
      col.addFrustumBox(
        'steel',
        [rBase * Math.cos(th), sy, rBase * Math.sin(th)],
        right, up, fwd,
        buckW, buckH, buckW * 0.72, buckH * 0.76, buckD, false
      );
    }
  }

  // 8. Longitudinal battens (cryo) OR structural interstage stringer ribs (cryoA)
  if (!isConical) {
    // Fixed circumferential arc spacing (~0.90 m) for longitudinal MLI battens
    const nLong = Math.max(4, Math.min(22, 2 * Math.round((Math.PI * rMid) / 0.90)));
    const batW = clamp(rMid * 0.032, 0.020, 0.058);
    const batD = clamp(rMid * 0.018, 0.010, 0.026);
    const batLen = barrelH - chamH * 1.6;
    const yMid = 0.5 * (yBot + yTop);
    for (let i = 0; i < nLong; i++) {
      const th = (i / nLong) * TAU;
      // Leave clean bay for axial riser (0), umbilical (pi/2), vacuum port (-pi/2)
      const d0 = Math.abs(Math.sin(th));
      const d1 = Math.abs(Math.cos(th));
      if (d0 < 0.08 || d1 < 0.08) continue;
      const { right, up, fwd } = surfaceFrame(th, R1 - R0, h);
      const rBase = rAt(yMid) * 0.990;
      col.addFrustumBox(
        'bare_alu',
        [rBase * Math.cos(th), yMid, rBase * Math.sin(th)],
        right, up, fwd,
        batW, batLen, batW * 0.62, batLen - batW * 0.6, batD, false
      );
    }
    // 4 geometric ice-blue chevron/diamond emblem plaques near upper band (original, no text)
    const plW = clamp(rMid * 0.11, 0.06, 0.18);
    const plH = clamp(bandH * 0.72, 0.03, 0.11);
    const plD = Math.min(rMid * 0.015, 0.020);
    const yPl = 0.5 * (yTBand0 + yTBand1);
    for (let i = 0; i < 4; i++) {
      const th = i * (Math.PI * 0.5) + Math.PI * 0.25;
      const { right, up, fwd } = surfaceFrame(th, R1 - R0, h);
      const rBase = rAt(yPl) * 0.994;
      col.addFrustumBox(
        'bare_alu',
        [rBase * Math.cos(th), yPl, rBase * Math.sin(th)],
        right, up, fwd,
        plW, plH, plW * 0.65, plH * 0.55, plD, false
      );
    }
  } else {
    // Conical adapter: external slanted structural load-bearing stringer ribs
    const nRibs = Math.max(6, Math.min(12, 2 * Math.round((Math.PI * rMid) / 0.90)));
    const ribW = clamp(rMin * 0.055, 0.032, 0.085);
    const ribD = clamp(Math.min(rMin * 0.040, h * 0.045), 0.016, 0.052);
    const yRib0 = yBot + chamH * 1.2;
    const yRib1 = yTop - chamH * 1.2;
    const yRibMid = 0.5 * (yRib0 + yRib1);
    const ribSlant = Math.hypot(yRib1 - yRib0, rAt(yRib1) - rAt(yRib0));
    const gLen = Math.min(ribSlant * 0.14, 0.16);

    for (let i = 0; i < nRibs; i++) {
      const th = ((i + 0.5) / nRibs) * TAU;
      // Avoid blocking umbilical (pi/2) and vacuum port (-pi/2)
      const cosT = Math.cos(th), sinT = Math.sin(th);
      if (Math.abs(cosT) < 0.22 && Math.abs(sinT) > 0.92) continue;
      const { right, up, fwd } = surfaceFrame(th, R1 - R0, h);
      const rBase = rAt(yRibMid) * 0.986;
      const midPt = [rBase * cosT, yRibMid, rBase * sinT];
      // Main ice-blue tapered structural rib
      col.addFrustumBox('paint_b', midPt, right, up, fwd, ribW, ribSlant, ribW * 0.56, ribSlant * 0.92, ribD * 0.78, false);
      // Machined aluminum load cap along spine
      const capOrigin = [
        midPt[0] + fwd[0] * ribD * 0.72,
        midPt[1] + fwd[1] * ribD * 0.72,
        midPt[2] + fwd[2] * ribD * 0.72,
      ];
      col.addFrustumBox('bare_alu', capOrigin, right, up, fwd, ribW * 0.54, ribSlant * 0.90, ribW * 0.34, ribSlant * 0.84, ribD * 0.28, false);
      // Dark metal gusset load-transfer feet at top & bottom of rib
      const botFoot = [
        midPt[0] - up[0] * (ribSlant * 0.44),
        midPt[1] - up[1] * (ribSlant * 0.44),
        midPt[2] - up[2] * (ribSlant * 0.44),
      ];
      const topFoot = [
        midPt[0] + up[0] * (ribSlant * 0.44),
        midPt[1] + up[1] * (ribSlant * 0.44),
        midPt[2] + up[2] * (ribSlant * 0.44),
      ];
      col.addFrustumBox('dark_metal', botFoot, right, up, fwd, ribW * 1.25, gLen, ribW * 0.88, gLen * 0.78, ribD * 0.55, false);
      col.addFrustumBox('dark_metal', topFoot, right, up, fwd, ribW * 1.25, gLen, ribW * 0.88, gLen * 0.78, ribD * 0.55, false);
    }
  }

  // 9. Axial / slant boil-off transfer pipe(s) connecting lower and upper recovery rings
  const pipeAngles = isConical ? [0, Math.PI] : [0];
  const pipeR = clamp(Math.min(rMin * 0.017, 0.028), 0.010, 0.028);
  for (let p = 0; p < pipeAngles.length; p++) {
    const th = pipeAngles[p];
    const ct = Math.cos(th), st = Math.sin(th);
    const { right, up, fwd } = surfaceFrame(th, R1 - R0, h);
    const rOff = pipeR * 1.35;
    const pStart = [(rAt(yLowRing) + rOff) * ct, yLowRing, (rAt(yLowRing) + rOff) * st];
    const pEnd = [(rAt(yHiRing) + rOff) * ct, yHiRing, (rAt(yHiRing) + rOff) * st];
    // Ensure ends stay within 1.045 * rAt
    const pS = [Math.min(rAt(yLowRing) * 1.028, rAt(yLowRing) + rOff) * ct, yLowRing, Math.min(rAt(yLowRing) * 1.028, rAt(yLowRing) + rOff) * st];
    const pE = [Math.min(rAt(yHiRing) * 1.028, rAt(yHiRing) + rOff) * ct, yHiRing, Math.min(rAt(yHiRing) * 1.028, rAt(yHiRing) + rOff) * st];
    void pStart;
    void pEnd;
    col.addCyl('bare_alu', pS, pE, pipeR, pipeR, 8, true, true);
    // Two silver MLI thermal wrap sleeves along the transfer pipe
    for (let s = 0; s < 2; s++) {
      const f0 = s === 0 ? 0.20 : 0.62;
      const f1 = f0 + 0.16;
      const q0 = [pS[0] + (pE[0] - pS[0]) * f0, pS[1] + (pE[1] - pS[1]) * f0, pS[2] + (pE[2] - pS[2]) * f0];
      const q1 = [pS[0] + (pE[0] - pS[0]) * f1, pS[1] + (pE[1] - pS[1]) * f1, pS[2] + (pE[2] - pS[2]) * f1];
      col.addCyl('foil_silver', q0, q1, pipeR * 1.24, pipeR * 1.24, 8, true, true);
    }
    // Pipe saddle clamps
    const nPipeClamps = isConical ? 2 : Math.min(4, nStraps + 1);
    for (let c = 0; c < nPipeClamps; c++) {
      const f = (c + 0.5) / nPipeClamps;
      const cy = yBot + f * barrelH;
      const rC = rAt(cy) * 0.992;
      col.addFrustumBox(
        'dark_metal',
        [rC * ct, cy, rC * st],
        right, up, fwd,
        pipeR * 3.0, pipeR * 2.2, pipeR * 2.3, pipeR * 1.7, pipeR * 2.4, false
      );
    }
  }

  // 10. Signature cryogenic fill/drain umbilical panel (at theta = +pi/2) + sensor cable
  const yPod = 0.5 * h;
  const rPod = rAt(yPod);
  const podW = clamp(rPod * 0.25, 0.13, 0.38);
  const podH = clamp(Math.min(barrelSlant * 0.42, barrelH * 0.52), 0.16, 0.42);
  const podD = clamp(Math.min(rMin * 0.040, h * 0.042), 0.014, 0.048);
  const podTh = Math.PI * 0.5;
  const fPod = surfaceFrame(podTh, R1 - R0, h);
  const rPodBase = rPod * 0.986;
  addCryoUmbilical(
    col,
    [rPodBase * Math.cos(podTh), yPod, rPodBase * Math.sin(podTh)],
    fPod.right, fPod.up, fPod.fwd,
    podW, podH, podD
  );

  // Cryogenic thermometry sensor cable running from umbilical up to upper collar
  const cabTh = podTh + clamp(podW / (rPod * 1.65), 0.08, 0.24);
  const cabR = clamp(rMin * 0.009, 0.006, 0.015);
  const cabOff = cabR * 1.1;
  col.addCyl(
    'cable',
    [(rAt(yPod) + cabOff) * Math.cos(cabTh), yPod, (rAt(yPod) + cabOff) * Math.sin(cabTh)],
    [(rAt(yHiRing) + cabOff) * Math.cos(cabTh), yHiRing, (rAt(yHiRing) + cabOff) * Math.sin(cabTh)],
    cabR, cabR, 6, true, true
  );

  // 11. Vacuum jacket evacuation port (at theta = -pi/2)
  const vacTh = -Math.PI * 0.5;
  const fVac = surfaceFrame(vacTh, R1 - R0, h);
  const vacRad = clamp(Math.min(rMin * 0.065, barrelH * 0.12), 0.026, 0.075);
  const vacD = clamp(Math.min(rMin * 0.036, h * 0.038), 0.014, 0.044);
  addVacuumPort(
    col,
    [rPodBase * Math.cos(vacTh), yPod, rPodBase * Math.sin(vacTh)],
    fVac.right, fVac.up, fVac.fwd,
    vacRad, vacD
  );

  return col.toGroup();
}

// Part 1: 深冷燃料艙 (cylindrical cryo tank)
function cryo(T, d = {}, r0, r1) {
  const h = d?.h ?? 2;
  const rb = r0 ?? d?.r0 ?? 0.95;
  const rt = r1 ?? d?.r1 ?? rb;
  return buildCryoTank(T, h, rb, rt, false);
}

// Part 2: 深冷錐形艙 (conical cryo adapter tank)
function cryoA(T, d = {}, r0, r1) {
  const h = d?.h ?? 1.6;
  const rb = r0 ?? d?.r0 ?? 1.5;
  const rt = r1 ?? d?.r1 ?? 0.95;
  return buildCryoTank(T, h, rb, rt, true);
}

// Part 3: 超壓密燃料艙 (high-pressure caged multi-liner tank with ellipsoidal domes)
function hyper(T, d = {}, r0, r1) {
  const h = d?.h ?? 2;
  const rb = r0 ?? d?.r0 ?? 1.5;
  const rt = r1 ?? d?.r1 ?? rb;
  const R = 0.5 * (rb + rt);
  const col = new MeshCollector(T);

  const N = R < 1.30 ? 8 : (R < 2.25 ? 10 : 12);
  const seg = N === 8 ? 32 : (N === 10 ? 30 : 36);
  const endH = clamp(h * 0.062, 0.055, 0.11);
  const bayH = h - 2 * endH;
  const nHoops = Math.max(2, Math.min(5, Math.round(h / 0.8)));
  const lipY = Math.min(0.014, endH * 0.25);
  const capInset = Math.min(0.032, endH * 0.45);

  // 1. Heavy forged bottom & top bulkhead decks (flat at y = 0 and y = h)
  const rDeckIn = 0.62 * R;
  col.addLathe('foil_silver', [
    [0, capInset + 0.01],
    [rDeckIn, capInset],
  ], seg, { planarCap: true });
  col.addLathe('dark_metal', [
    [rDeckIn, capInset],
    [rDeckIn, 0],
  ], seg, { planarCap: true });
  col.addLathe('bare_alu', [
    [rDeckIn, 0],
    [R, 0],
    [R * 1.016, lipY],
    [R * 1.016, endH - lipY],
    [R * 0.985, endH],
  ], seg, { planarCap: true });
  col.addLathe('paint_b', [
    [R * 0.985, endH],
    [R * 0.48, endH],
  ], seg, { planarCap: true });

  // Top bulkhead mirror
  col.addLathe('paint_b', [
    [R * 0.48, h - endH],
    [R * 0.985, h - endH],
  ], seg, { planarCap: true });
  col.addLathe('bare_alu', [
    [R * 0.985, h - endH],
    [R * 1.016, h - endH + lipY],
    [R * 1.016, h - lipY],
    [R, h],
    [rDeckIn, h],
  ], seg, { planarCap: true });
  col.addLathe('dark_metal', [
    [rDeckIn, h],
    [rDeckIn, h - capInset],
  ], seg, { planarCap: true });
  col.addLathe('foil_silver', [
    [rDeckIn, h - capInset],
    [0, h - capInset - 0.01],
  ], seg, { planarCap: true });

  // 2. Heavy central cryogenic core column (structural spine behind exposed inner liners)
  const sinHalf = Math.sin(Math.PI / N);
  const rLinerOuter = 0.935 * R;
  const rTan = (rLinerOuter * sinHalf) / (1 + sinHalf);
  const rCell = rTan * 0.91;
  const rRing = rLinerOuter - rCell;
  const rCore = Math.max(0.26 * R, rRing - rCell * 0.62);

  col.addLathe('dark_metal', [
    [rCore, endH],
    [rCore, h - endH],
  ], 16);
  // Two internal structural stiffening rings on the core
  for (let s = 0; s < 2; s++) {
    const sy = endH + (s === 0 ? 0.30 : 0.70) * bayH;
    const sh = Math.min(0.05, bayH * 0.05);
    col.addLathe('steel', [
      [rCore, sy - sh],
      [rCore + 0.04 * R, sy - sh * 0.7],
      [rCore + 0.04 * R, sy + sh * 0.7],
      [rCore, sy + sh],
    ], 16);
  }

  // 3. Exposed ring of N ellipsoidal-ended high-pressure inner pressure liners
  const linerPad = bayH * 0.035;
  const yLBot = endH + linerPad;
  const yLTop = h - endH - linerPad;
  const lCell = yLTop - yLBot;
  const domeH = Math.min(rCell * 0.68, lCell * 0.36);
  const yCyl0 = yLBot + domeH;
  const yCyl1 = yLTop - domeH;
  const collarH = Math.min(domeH * 0.18, (yCyl1 - yCyl0) * 0.18);
  const segL = 10;
  const a1 = Math.PI * 0.18;
  const a2 = Math.PI * 0.35;

  const botDomePts = [
    [0, yLBot],
    [rCell * Math.sin(a1), yLBot + domeH * (1 - Math.cos(a1))],
    [rCell * Math.sin(a2), yLBot + domeH * (1 - Math.cos(a2))],
    [rCell, yCyl0],
  ];
  const topDomePts = [
    [rCell, yCyl1],
    [rCell * Math.sin(a2), yLTop - domeH * (1 - Math.cos(a2))],
    [rCell * Math.sin(a1), yLTop - domeH * (1 - Math.cos(a1))],
    [0, yLTop],
  ];
  const bossR = clamp(rCell * 0.22, 0.032, 0.095);

  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    const cx = rRing * Math.cos(th);
    const cz = rRing * Math.sin(th);
    // Gleaming metallic ellipsoidal end domes
    col.addLathe('foil_silver', botDomePts, segL, { smooth: true, cx, cz });
    col.addLathe('foil_silver', topDomePts, segL, { smooth: true, cx, cz });
    // Ice-blue equatorial weld collars
    col.addLathe('paint_b', [
      [rCell * 1.012, yCyl0],
      [rCell * 1.012, yCyl0 + collarH],
    ], segL, { cx, cz });
    col.addLathe('paint_b', [
      [rCell * 1.012, yCyl1 - collarH],
      [rCell * 1.012, yCyl1],
    ], segL, { cx, cz });
    // Frost-white super-insulated cylindrical liner barrel
    col.addLathe('paint_a', [
      [rCell, yCyl0 + collarH],
      [rCell, yCyl1 - collarH],
    ], segL, { cx, cz });
    // Steel polar pressure bosses connecting domes into top & bottom bulkheads
    col.addCyl('steel', [cx, endH * 0.92, cz], [cx, yLBot + domeH * 0.14, cz], bossR, bossR * 0.92, 6, false, false);
    col.addCyl('steel', [cx, yLTop - domeH * 0.14, cz], [cx, h - endH * 0.92, cz], bossR * 0.92, bossR, 6, false, false);
  }

  // 4. Equally spaced thick forged outer hoop rings (等間距的粗箍環)
  const hoopPitch = bayH / (nHoops + 1);
  const hoopH = clamp(hoopPitch * 0.26, 0.065, 0.14);
  const hHalf = hoopH * 0.5;
  const hBev = hoopH * 0.20;
  const rHoopIn = 0.932 * R;
  const rHoopOut = 1.022 * R;
  const rHoopStripe = 1.016 * R;
  const hoopYs = [];

  for (let k = 0; k < nHoops; k++) {
    const hy = endH + (k + 1) * hoopPitch;
    hoopYs.push(hy);
    // Forged frost-white upper/lower hoop flanges
    col.addLathe('paint_a', [
      [rHoopIn, hy - hHalf],
      [rHoopOut - hBev, hy - hHalf],
      [rHoopOut, hy - hHalf + hBev],
    ], seg);
    // Signature recessed ice-blue channel around outer hoop perimeter
    col.addLathe('paint_b', [
      [rHoopStripe, hy - hHalf + hBev],
      [rHoopStripe, hy + hHalf - hBev],
    ], seg);
    col.addLathe('paint_a', [
      [rHoopOut, hy + hHalf - hBev],
      [rHoopOut - hBev, hy + hHalf],
      [rHoopIn, hy + hHalf],
    ], seg);
    // Inner structural clamp face
    col.addLathe('dark_metal', [
      [rHoopIn, hy + hHalf],
      [rHoopIn, hy - hHalf],
    ], seg);
  }

  // 5. Heavy longitudinal tension tie-rods in the N valleys between inner liners (縱向拉桿)
  const rRod = 0.985 * R;
  const rodR = clamp(R * 0.022, 0.020, 0.046);
  const clevisW = rodR * 3.2;
  const clevisH = endH * 0.85;
  const clevisD = Math.min(R * 0.056, rodR * 2.7);
  const lugW = rodR * 2.9;
  const lugH = hoopH * 1.24;
  const lugD = Math.min(R * 0.054, rodR * 2.5);

  for (let i = 0; i < N; i++) {
    const th = ((i + 0.5) / N) * TAU;
    const ct = Math.cos(th), st = Math.sin(th);
    const { right, up, fwd } = surfaceFrame(th, 0, 1);
    const rx = rRod * ct, rz = rRod * st;
    // Continuous heavy steel tension rod
    col.addCyl('steel', [rx, endH * 0.72, rz], [rx, h - endH * 0.72, rz], rodR, rodR, 6, false, false);
    // Top & bottom forged aluminum anchor clevis blocks
    const anchorR = rRod - rodR * 0.85;
    col.addFrustumBox(
      'bare_alu',
      [anchorR * ct, endH, anchorR * st],
      right, up, fwd,
      clevisW, clevisH, clevisW * 0.78, clevisH * 0.78, clevisD, false
    );
    col.addFrustumBox(
      'bare_alu',
      [anchorR * ct, h - endH, anchorR * st],
      right, up, fwd,
      clevisW, clevisH, clevisW * 0.78, clevisH * 0.78, clevisD, false
    );
    // Turnbuckle tension clamp lugs locking each hoop ring to the tie-rod
    for (let k = 0; k < nHoops; k++) {
      col.addFrustumBox(
        'dark_metal',
        [anchorR * ct, hoopYs[k], anchorR * st],
        right, up, fwd,
        lugW, lugH, lugW * 0.76, lugH * 0.78, lugD, false
      );
    }
  }

  // 6. Annular boil-off recovery rings (top & bottom) + radial feeder stubs to each liner boss
  const tubeR = clamp(R * 0.017, 0.014, 0.036);
  const yRingBot = endH + tubeR * 1.45;
  const yRingTop = h - endH - tubeR * 1.45;
  const ringR = 0.985 * R;
  addBoilOffRing(col, yRingBot, ringR, tubeR, 24, 4, Math.PI * 0.75);
  addBoilOffRing(col, yRingTop, ringR, tubeR, 24, 4, Math.PI * 1.75);

  const feedR = tubeR * 0.72;
  for (let i = 0; i < N; i++) {
    const th = (i / N) * TAU;
    const ct = Math.cos(th), st = Math.sin(th);
    col.addCyl('bare_alu', [rRing * ct, yRingTop, rRing * st], [ringR * ct, yRingTop, ringR * st], feedR, feedR, 6, false, false);
  }

  // 7. Cryogenic fill/drain umbilical panel mounted on lower hoop at theta = 0 (between tie-rods)
  const podTh = 0;
  const fPod = surfaceFrame(podTh, 0, 1);
  const yPod = hoopYs[0];
  const podW = clamp(R * 0.21, 0.16, 0.40);
  const podH = clamp(Math.max(hoopH * 1.65, hoopPitch * 0.42), 0.16, 0.38);
  const podD = clamp(R * 0.042, 0.024, 0.056);
  const saddleR = 0.985 * R;
  col.addFrustumBox(
    'dark_metal',
    [saddleR * Math.cos(podTh), yPod, saddleR * Math.sin(podTh)],
    fPod.right, fPod.up, fPod.fwd,
    podW * 1.08, hoopH * 1.35, podW * 1.02, hoopH * 1.25, R * 0.022, false
  );
  addCryoUmbilical(
    col,
    [(saddleR + R * 0.018) * Math.cos(podTh), yPod, (saddleR + R * 0.018) * Math.sin(podTh)],
    fPod.right, fPod.up, fPod.fwd,
    podW, podH, podD
  );

  // Sensor cable harness running from umbilical up alongside adjacent tie-rod to upper boil-off ring
  const cabTh = (0.5 / N) * TAU - 0.05;
  const cabR = clamp(R * 0.009, 0.008, 0.016);
  const cabDist = rRod + rodR * 0.9;
  col.addCyl(
    'cable',
    [cabDist * Math.cos(cabTh), yPod, cabDist * Math.sin(cabTh)],
    [cabDist * Math.cos(cabTh), yRingTop, cabDist * Math.sin(cabTh)],
    cabR, cabR, 6, true, true
  );

  // 8. Vacuum jacket evacuation port on opposite upper hoop (theta = pi)
  const vacTh = Math.PI;
  const fVac = surfaceFrame(vacTh, 0, 1);
  const yVac = hoopYs[nHoops - 1];
  const vacRad = clamp(R * 0.052, 0.036, 0.082);
  const vacD = clamp(R * 0.038, 0.022, 0.048);
  addVacuumPort(
    col,
    [(rHoopOut - 0.008 * R) * Math.cos(vacTh), yVac, (rHoopOut - 0.008 * R) * Math.sin(vacTh)],
    fVac.right, fVac.up, fVac.fwd,
    vacRad, vacD
  );

  return col.toGroup();
}

export const parts = {
  cryo,
  cryoA,
  hyper,
};
