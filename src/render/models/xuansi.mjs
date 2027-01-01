// 玄絲複材 (Xuansi Composites) — 原創航太碳纖纏繞複合材料零件模組
// 介面: export const parts = { cfrp, cfrpA, noseC }

const PI = Math.PI;
const TWO_PI = PI * 2;

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function norm3(x, y, z) {
  const len = Math.hypot(x, y, z);
  return len > 1e-12 ? [x / len, y / len, z / len] : [0, 1, 0];
}

function cross3(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot3(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function createBuilder(T) {
  const buckets = Object.create(null);

  function getBucket(mat) {
    let b = buckets[mat];
    if (!b) {
      b = { pos: [], nor: [], uv: [] };
      buckets[mat] = b;
    }
    return b;
  }

  function addTri(mat, a, b, c, na, nb, nc, ua, ub, uc) {
    const abx = b[0] - a[0], aby = b[1] - a[1], abz = b[2] - a[2];
    const acx = c[0] - a[0], acy = c[1] - a[1], acz = c[2] - a[2];
    const gx = aby * acz - abz * acy;
    const gy = abz * acx - abx * acz;
    const gz = abx * acy - aby * acx;
    const gLen = Math.hypot(gx, gy, gz);
    if (gLen < 1e-12) return;

    const nA = norm3(na[0], na[1], na[2]);
    const nB = norm3(nb[0], nb[1], nb[2]);
    const nC = norm3(nc[0], nc[1], nc[2]);

    const sx = nA[0] + nB[0] + nC[0];
    const sy = nA[1] + nB[1] + nC[1];
    const sz = nA[2] + nB[2] + nC[2];
    const flip = gx * sx + gy * sy + gz * sz < 0;

    const bk = getBucket(mat);
    const p = bk.pos, n = bk.nor, u = bk.uv;
    if (!flip) {
      p.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
      n.push(nA[0], nA[1], nA[2], nB[0], nB[1], nB[2], nC[0], nC[1], nC[2]);
      u.push(ua[0], ua[1], ub[0], ub[1], uc[0], uc[1]);
    } else {
      p.push(a[0], a[1], a[2], c[0], c[1], c[2], b[0], b[1], b[2]);
      n.push(nA[0], nA[1], nA[2], nC[0], nC[1], nC[2], nB[0], nB[1], nB[2]);
      u.push(ua[0], ua[1], uc[0], uc[1], ub[0], ub[1]);
    }
  }

  function addQuad(mat, p0, p1, p2, p3, n0, n1, n2, n3, u0, u1, u2, u3) {
    addTri(mat, p0, p1, p2, n0, n1, n2, u0, u1, u2);
    addTri(mat, p0, p2, p3, n0, n2, n3, u0, u2, u3);
  }

  function addFlatQuad(mat, p0, p1, p2, p3, u0, u1, u2, u3, hintN) {
    let e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
    let e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
    let gn = cross3(e1, e2);
    if (Math.hypot(gn[0], gn[1], gn[2]) < 1e-12) {
      e1 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
      e2 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
      gn = cross3(e1, e2);
    }
    let fn = norm3(gn[0], gn[1], gn[2]);
    if (hintN && dot3(fn, hintN) < 0) {
      fn = [-fn[0], -fn[1], -fn[2]];
    }
    addQuad(mat, p0, p1, p2, p3, fn, fn, fn, fn, u0, u1, u2, u3);
  }

  function addLathe(mat, profile, segs, thetaStart = 0, thetaLen = TWO_PI, capEnds = false) {
    const count = profile.length;
    if (count < 2) return;

    const segN = new Array(count - 1);
    const segFlat = new Array(count - 1);
    const arc = new Array(count);
    arc[0] = 0;

    for (let i = 0; i < count - 1; i++) {
      const dr = profile[i + 1][0] - profile[i][0];
      const dy = profile[i + 1][1] - profile[i][1];
      const len = Math.hypot(dr, dy);
      arc[i + 1] = arc[i] + len;
      if (len > 1e-10) {
        segN[i] = [dy / len, -dr / len];
        segFlat[i] = Math.abs(dy) < 1e-7;
      } else {
        segN[i] = [1, 0];
        segFlat[i] = false;
      }
    }

    for (let i = 0; i < count - 1; i++) {
      const rA = profile[i][0], yA = profile[i][1];
      const rB = profile[i + 1][0], yB = profile[i + 1][1];
      if (Math.hypot(rB - rA, yB - yA) < 1e-10) continue;

      let nA2 = segN[i];
      let nB2 = segN[i];
      if (i > 0 && segN[i - 1][0] * segN[i][0] + segN[i - 1][1] * segN[i][1] > 0.90) {
        const ax = segN[i - 1][0] + segN[i][0];
        const ay = segN[i - 1][1] + segN[i][1];
        const al = Math.hypot(ax, ay) || 1;
        nA2 = [ax / al, ay / al];
      }
      if (i < count - 2 && segN[i][0] * segN[i + 1][0] + segN[i][1] * segN[i + 1][1] > 0.90) {
        const bx = segN[i][0] + segN[i + 1][0];
        const by = segN[i][1] + segN[i + 1][1];
        const bl = Math.hypot(bx, by) || 1;
        nB2 = [bx / bl, by / bl];
      }

      const isFlat = segFlat[i];
      const vA = arc[i], vB = arc[i + 1];

      for (let s = 0; s < segs; s++) {
        const t0 = thetaStart + (s / segs) * thetaLen;
        const t1 = thetaStart + ((s + 1) / segs) * thetaLen;
        const c0 = Math.cos(t0), s0 = Math.sin(t0);
        const c1 = Math.cos(t1), s1 = Math.sin(t1);

        const p00 = [rA * c0, yA, rA * s0];
        const p10 = [rA * c1, yA, rA * s1];
        const p11 = [rB * c1, yB, rB * s1];
        const p01 = [rB * c0, yB, rB * s0];

        const n00 = rA < 1e-7 ? [0, nA2[1] >= 0 ? 1 : -1, 0] : [nA2[0] * c0, nA2[1], nA2[0] * s0];
        const n10 = rA < 1e-7 ? [0, nA2[1] >= 0 ? 1 : -1, 0] : [nA2[0] * c1, nA2[1], nA2[0] * s1];
        const n11 = rB < 1e-7 ? [0, nB2[1] >= 0 ? 1 : -1, 0] : [nB2[0] * c1, nB2[1], nB2[0] * s1];
        const n01 = rB < 1e-7 ? [0, nB2[1] >= 0 ? 1 : -1, 0] : [nB2[0] * c0, nB2[1], nB2[0] * s0];

        const u00 = isFlat ? [p00[0], p00[2]] : [t0 * rA, vA];
        const u10 = isFlat ? [p10[0], p10[2]] : [t1 * rA, vA];
        const u11 = isFlat ? [p11[0], p11[2]] : [t1 * rB, vB];
        const u01 = isFlat ? [p01[0], p01[2]] : [t0 * rB, vB];

        if (rA < 1e-7) {
          addTri(mat, p00, p01, p11, n00, n01, n11, u00, u01, u11);
        } else if (rB < 1e-7) {
          addTri(mat, p00, p01, p10, n00, n01, n10, u00, u01, u10);
        } else {
          addQuad(mat, p00, p01, p11, p10, n00, n01, n11, n10, u00, u01, u11, u10);
        }
      }
    }

    // Close cut ends when lathe is a partial arc (e.g. band gapped at a raceway)
    if (capEnds && thetaLen < TWO_PI - 1e-4 && count >= 3) {
      const capAt = (theta, sign) => {
        const ct = Math.cos(theta), st = Math.sin(theta);
        const fn = [-st * sign, 0, ct * sign];
        const p0 = [profile[0][0] * ct, profile[0][1], profile[0][0] * st];
        for (let i = 1; i < count - 1; i++) {
          const p1 = [profile[i][0] * ct, profile[i][1], profile[i][0] * st];
          const p2 = [profile[i + 1][0] * ct, profile[i + 1][1], profile[i + 1][0] * st];
          addTri(
            mat, p0, p1, p2, fn, fn, fn,
            [profile[0][0], profile[0][1]],
            [profile[i][0], profile[i][1]],
            [profile[i + 1][0], profile[i + 1][1]]
          );
        }
      };
      capAt(thetaStart, -1);
      capAt(thetaStart + thetaLen, 1);
    }
  }

  function addCyl(mat, p0, p1, r0, r1, segs, cap0 = true, cap1 = true) {
    const dx = p1[0] - p0[0], dy = p1[1] - p0[1], dz = p1[2] - p0[2];
    const len = Math.hypot(dx, dy, dz);
    if (len < 1e-9) return;
    const ax = [dx / len, dy / len, dz / len];
    const ref = Math.abs(ax[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const uA = norm3(...cross3(ref, ax));
    const vA = norm3(...cross3(ax, uA));
    const slope = (r0 - r1) / len;
    const nScale = 1 / Math.hypot(1, slope);

    for (let s = 0; s < segs; s++) {
      const a0 = (s / segs) * TWO_PI;
      const a1 = ((s + 1) / segs) * TWO_PI;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);

      const d0 = [uA[0] * c0 + vA[0] * s0, uA[1] * c0 + vA[1] * s0, uA[2] * c0 + vA[2] * s0];
      const d1 = [uA[0] * c1 + vA[0] * s1, uA[1] * c1 + vA[1] * s1, uA[2] * c1 + vA[2] * s1];

      const q00 = [p0[0] + d0[0] * r0, p0[1] + d0[1] * r0, p0[2] + d0[2] * r0];
      const q10 = [p0[0] + d1[0] * r0, p0[1] + d1[1] * r0, p0[2] + d1[2] * r0];
      const q11 = [p1[0] + d1[0] * r1, p1[1] + d1[1] * r1, p1[2] + d1[2] * r1];
      const q01 = [p1[0] + d0[0] * r1, p1[1] + d0[1] * r1, p1[2] + d0[2] * r1];

      const n0 = [(d0[0] + ax[0] * slope) * nScale, (d0[1] + ax[1] * slope) * nScale, (d0[2] + ax[2] * slope) * nScale];
      const n1 = [(d1[0] + ax[0] * slope) * nScale, (d1[1] + ax[1] * slope) * nScale, (d1[2] + ax[2] * slope) * nScale];

      addQuad(
        mat, q00, q10, q11, q01, n0, n1, n1, n0,
        [a0 * r0, 0], [a1 * r0, 0], [a1 * r1, len], [a0 * r1, len]
      );

      if (cap0 && r0 > 1e-7) {
        const cn = [-ax[0], -ax[1], -ax[2]];
        addTri(mat, p0, q10, q00, cn, cn, cn, [0, 0], [r0 * c1, r0 * s1], [r0 * c0, r0 * s0]);
      }
      if (cap1 && r1 > 1e-7) {
        addTri(mat, p1, q01, q11, ax, ax, ax, [0, 0], [r1 * c0, r1 * s0], [r1 * c1, r1 * s1]);
      }
    }
  }

  // Oriented box in local basis (center c, unit axes eU, eV, eW, half-extents hu, hv, hw)
  function addOrientedBox(mat, c, eU, eV, eW, hu, hv, hw, topScaleU = 1, topScaleV = 1) {
    const pt = (su, sv, sw) => {
      const kU = sw > 0 ? topScaleU : 1;
      const kV = sw > 0 ? topScaleV : 1;
      return [
        c[0] + eU[0] * (su * hu * kU) + eV[0] * (sv * hv * kV) + eW[0] * (sw * hw),
        c[1] + eU[1] * (su * hu * kU) + eV[1] * (sv * hv * kV) + eW[1] * (sw * hw),
        c[2] + eU[2] * (su * hu * kU) + eV[2] * (sv * hv * kV) + eW[2] * (sw * hw),
      ];
    };
    const b00 = pt(-1, -1, -1), b10 = pt(1, -1, -1), b11 = pt(1, 1, -1), b01 = pt(-1, 1, -1);
    const t00 = pt(-1, -1, 1), t10 = pt(1, -1, 1), t11 = pt(1, 1, 1), t01 = pt(-1, 1, 1);

    const w2 = hu * 2, l2 = hv * 2, h2 = hw * 2;
    const negU = [-eU[0], -eU[1], -eU[2]];
    const negV = [-eV[0], -eV[1], -eV[2]];
    const negW = [-eW[0], -eW[1], -eW[2]];

    // Top (+W) and bottom (-W)
    addFlatQuad(mat, t00, t10, t11, t01, [0, 0], [w2 * topScaleU, 0], [w2 * topScaleU, l2 * topScaleV], [0, l2 * topScaleV], eW);
    addFlatQuad(mat, b00, b01, b11, b10, [0, 0], [0, l2], [w2, l2], [w2, 0], negW);
    // Sides (+U, -U, +V, -V)
    addFlatQuad(mat, b10, b11, t11, t10, [0, 0], [l2, 0], [l2 * topScaleV, h2], [0, h2], eU);
    addFlatQuad(mat, b01, b00, t00, t01, [0, 0], [l2, 0], [l2 * topScaleV, h2], [0, h2], negU);
    addFlatQuad(mat, b11, b01, t01, t11, [0, 0], [w2, 0], [w2 * topScaleU, h2], [0, h2], eV);
    addFlatQuad(mat, b00, b10, t10, t00, [0, 0], [w2, 0], [w2 * topScaleU, h2], [0, h2], negV);
  }

  // Surface frame helper for any body of revolution rFn(y)
  function surfaceFrame(rFn, y, theta, eps = 1e-4) {
    const r = rFn(y);
    const drdy = (rFn(y + eps) - rFn(y - eps)) / (2 * eps);
    const ct = Math.cos(theta), st = Math.sin(theta);
    const eTan = [-st, 0, ct];
    const eMer = norm3(drdy * ct, 1, drdy * st);
    const eNor = norm3(ct, -drdy, st);
    return { r, drdy, ct, st, eTan, eMer, eNor };
  }

  // Shallow helical filament-wound raised band conforming exactly to rFn(y)
  function addHelicalBand(mat, rFn, y0, y1, theta0, turns, halfWidth, thickness, steps, taperWithRadius = false, rRef = 1) {
    const dTheta = turns * TWO_PI;
    const dyTotal = y1 - y0;
    const sink = thickness * 0.45;
    const eps = Math.max(1e-4, dyTotal * 1e-3);

    const rings = new Array(steps + 1);
    const arcLens = new Array(steps + 1);
    arcLens[0] = 0;

    let prevCenter = null;

    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const y = y0 + dyTotal * t;
      const theta = theta0 + dTheta * t;
      const r = rFn(y);
      const yLo = Math.max(y0, y - eps);
      const yHi = Math.min(y1, y + eps);
      const drdy = (yHi - yLo) > 1e-9 ? (rFn(yHi) - rFn(yLo)) / (yHi - yLo) : 0;

      const ct = Math.cos(theta), st = Math.sin(theta);
      const center = [r * ct, y, r * st];
      if (prevCenter) {
        arcLens[k] = arcLens[k - 1] + Math.hypot(
          center[0] - prevCenter[0],
          center[1] - prevCenter[1],
          center[2] - prevCenter[2]
        );
      }
      prevCenter = center;

      // Helix tangent vector
      const drdt = drdy * dyTotal;
      const Tvec = norm3(
        drdt * ct - r * st * dTheta,
        dyTotal,
        drdt * st + r * ct * dTheta
      );
      const Nvec = norm3(ct, -drdy, st);
      const Bvec = norm3(...cross3(Nvec, Tvec));
      const eTan = [-st, 0, ct];

      const bTheta = dot3(Bvec, eTan) / Math.max(r, 0.04);
      const bY = Bvec[1];

      const hw = taperWithRadius
        ? halfWidth * (0.42 + 0.58 * clamp(r / Math.max(rRef, 0.05), 0, 1))
        : halfWidth;
      const cw = hw * 0.28;
      // Radial lift scaled gently for sloped shells so perpendicular thickness stays crisp
      const nr = Math.max(0.55, Nvec[0] * ct + Nvec[2] * st);
      const drTop = Math.min(thickness / nr, r * 0.025);
      const drBot = -Math.min(sink / nr, r * 0.02);

      const sample = (w, dr) => {
        const yp = clamp(y + w * bY, y0, y1);
        const tp = theta + w * bTheta;
        const rp = Math.max(0.005, rFn(yp) + dr);
        return [rp * Math.cos(tp), yp, rp * Math.sin(tp)];
      };

      const q0 = sample(-hw, drBot);
      const q1 = sample(-(hw - cw), drTop);
      const q2 = sample(hw - cw, drTop);
      const q3 = sample(hw, drBot);

      const nLeft = norm3(Nvec[0] - Bvec[0] * 0.85, Nvec[1] - Bvec[1] * 0.85, Nvec[2] - Bvec[2] * 0.85);
      const nRight = norm3(Nvec[0] + Bvec[0] * 0.85, Nvec[1] + Bvec[1] * 0.85, Nvec[2] + Bvec[2] * 0.85);

      rings[k] = { q: [q0, q1, q2, q3], N: Nvec, nL: nLeft, nR: nRight, T: Tvec, hw, cw };
    }

    for (let k = 0; k < steps; k++) {
      const a = rings[k], b = rings[k + 1];
      const uA = arcLens[k], uB = arcLens[k + 1];
      // Left chamfer
      addQuad(mat, a.q[0], a.q[1], b.q[1], b.q[0], a.nL, a.nL, b.nL, b.nL,
        [uA, 0], [uA, a.cw], [uB, b.cw], [uB, 0]);
      // Top plateau
      addQuad(mat, a.q[1], a.q[2], b.q[2], b.q[1], a.N, a.N, b.N, b.N,
        [uA, a.cw], [uA, a.hw * 2 - a.cw], [uB, b.hw * 2 - b.cw], [uB, b.cw]);
      // Right chamfer
      addQuad(mat, a.q[2], a.q[3], b.q[3], b.q[2], a.nR, a.nR, b.nR, b.nR,
        [uA, a.hw * 2 - a.cw], [uA, a.hw * 2], [uB, b.hw * 2], [uB, b.hw * 2 - b.cw]);
    }

    // Close start and end caps
    const r0Ring = rings[0];
    const nStart = [-r0Ring.T[0], -r0Ring.T[1], -r0Ring.T[2]];
    addTri(mat, r0Ring.q[0], r0Ring.q[2], r0Ring.q[1], nStart, nStart, nStart, [0, 0], [r0Ring.hw, thickness], [r0Ring.cw, thickness]);
    addTri(mat, r0Ring.q[0], r0Ring.q[3], r0Ring.q[2], nStart, nStart, nStart, [0, 0], [r0Ring.hw * 2, 0], [r0Ring.hw, thickness]);

    const rERing = rings[steps];
    const nEnd = rERing.T;
    addTri(mat, rERing.q[0], rERing.q[1], rERing.q[2], nEnd, nEnd, nEnd, [0, 0], [rERing.cw, thickness], [rERing.hw, thickness]);
    addTri(mat, rERing.q[0], rERing.q[2], rERing.q[3], nEnd, nEnd, nEnd, [0, 0], [rERing.hw, thickness], [rERing.hw * 2, 0]);
  }

  // Conformal beveled reinforcement patch / bonded composite doubler on rFn(y)
  function addConformalPatch(mat, rFn, yCenter, thetaCenter, halfH, halfArc, thickness, topWidthScale, yMin, yMax, segsU = 2, segsV = 1) {
    const bevel = 0.22;
    const innerH = halfH * (1 - bevel);
    const innerA = halfArc * (1 - bevel);
    const sink = thickness * 0.45;

    function evalPt(u, v, isInner) {
      const hSpan = isInner ? innerH : halfH;
      const aSpan = isInner ? innerA : halfArc;
      const y = clamp(yCenter + v * hSpan, yMin, yMax);
      const r = rFn(y);
      const widthMul = 1 + (topWidthScale - 1) * (v + 1) * 0.5;
      const dTheta = (u * aSpan * widthMul) / Math.max(r, 0.05);
      const theta = thetaCenter + dTheta;
      const eps = Math.max(1e-4, halfH * 0.02);
      const yLo = Math.max(yMin, y - eps);
      const yHi = Math.min(yMax, y + eps);
      const drdy = (yHi - yLo) > 1e-9 ? (rFn(yHi) - rFn(yLo)) / (yHi - yLo) : 0;
      const ct = Math.cos(theta), st = Math.sin(theta);
      const N = norm3(ct, -drdy, st);
      const nr = Math.max(0.55, N[0] * ct + N[2] * st);
      const dr = isInner ? Math.min(thickness / nr, r * 0.03) : -Math.min(sink / nr, r * 0.02);
      const rp = Math.max(0.005, r + dr);
      return {
        p: [rp * ct, y, rp * st],
        n: N,
        uv: [u * aSpan * widthMul, v * hSpan],
        eTan: [-st, 0, ct],
        eMer: norm3(drdy * ct, 1, drdy * st),
      };
    }

    // Inner raised plateau grid
    const grid = [];
    for (let iv = 0; iv <= segsV; iv++) {
      const row = [];
      const v = -1 + (2 * iv) / segsV;
      for (let iu = 0; iu <= segsU; iu++) {
        const u = -1 + (2 * iu) / segsU;
        row.push(evalPt(u, v, true));
      }
      grid.push(row);
    }

    for (let iv = 0; iv < segsV; iv++) {
      for (let iu = 0; iu < segsU; iu++) {
        const a = grid[iv][iu], b = grid[iv][iu + 1], c = grid[iv + 1][iu + 1], d = grid[iv + 1][iu];
        addQuad(mat, a.p, b.p, c.p, d.p, a.n, b.n, c.n, d.n, a.uv, b.uv, c.uv, d.uv);
      }
    }

    // 4 beveled skirts
    // Bottom edge (v = -1)
    for (let iu = 0; iu < segsU; iu++) {
      const u0 = -1 + (2 * iu) / segsU, u1 = -1 + (2 * (iu + 1)) / segsU;
      const o0 = evalPt(u0, -1, false), o1 = evalPt(u1, -1, false);
      const i0 = grid[0][iu], i1 = grid[0][iu + 1];
      const n0 = norm3(i0.n[0] - i0.eMer[0] * 0.9, i0.n[1] - i0.eMer[1] * 0.9, i0.n[2] - i0.eMer[2] * 0.9);
      const n1 = norm3(i1.n[0] - i1.eMer[0] * 0.9, i1.n[1] - i1.eMer[1] * 0.9, i1.n[2] - i1.eMer[2] * 0.9);
      addQuad(mat, o0.p, o1.p, i1.p, i0.p, n0, n1, n1, n0, o0.uv, o1.uv, i1.uv, i0.uv);
    }
    // Top edge (v = +1)
    for (let iu = 0; iu < segsU; iu++) {
      const u0 = -1 + (2 * iu) / segsU, u1 = -1 + (2 * (iu + 1)) / segsU;
      const o0 = evalPt(u0, 1, false), o1 = evalPt(u1, 1, false);
      const i0 = grid[segsV][iu], i1 = grid[segsV][iu + 1];
      const n0 = norm3(i0.n[0] + i0.eMer[0] * 0.9, i0.n[1] + i0.eMer[1] * 0.9, i0.n[2] + i0.eMer[2] * 0.9);
      const n1 = norm3(i1.n[0] + i1.eMer[0] * 0.9, i1.n[1] + i1.eMer[1] * 0.9, i1.n[2] + i1.eMer[2] * 0.9);
      addQuad(mat, i0.p, i1.p, o1.p, o0.p, n0, n1, n1, n0, i0.uv, i1.uv, o1.uv, o0.uv);
    }
    // Left edge (u = -1)
    for (let iv = 0; iv < segsV; iv++) {
      const v0 = -1 + (2 * iv) / segsV, v1 = -1 + (2 * (iv + 1)) / segsV;
      const o0 = evalPt(-1, v0, false), o1 = evalPt(-1, v1, false);
      const i0 = grid[iv][0], i1 = grid[iv + 1][0];
      const n0 = norm3(i0.n[0] - i0.eTan[0] * 0.9, i0.n[1] - i0.eTan[1] * 0.9, i0.n[2] - i0.eTan[2] * 0.9);
      const n1 = norm3(i1.n[0] - i1.eTan[0] * 0.9, i1.n[1] - i1.eTan[1] * 0.9, i1.n[2] - i1.eTan[2] * 0.9);
      addQuad(mat, o0.p, i0.p, i1.p, o1.p, n0, n0, n1, n1, o0.uv, i0.uv, i1.uv, o1.uv);
    }
    // Right edge (u = +1)
    for (let iv = 0; iv < segsV; iv++) {
      const v0 = -1 + (2 * iv) / segsV, v1 = -1 + (2 * (iv + 1)) / segsV;
      const o0 = evalPt(1, v0, false), o1 = evalPt(1, v1, false);
      const i0 = grid[iv][segsU], i1 = grid[iv + 1][segsU];
      const n0 = norm3(i0.n[0] + i0.eTan[0] * 0.9, i0.n[1] + i0.eTan[1] * 0.9, i0.n[2] + i0.eTan[2] * 0.9);
      const n1 = norm3(i1.n[0] + i1.eTan[0] * 0.9, i1.n[1] + i1.eTan[1] * 0.9, i1.n[2] + i1.eTan[2] * 0.9);
      addQuad(mat, i0.p, o0.p, o1.p, i1.p, n0, n0, n1, n1, i0.uv, o0.uv, o1.uv, i1.uv);
    }
  }

  // Conformal longitudinal strip / rib following meridian theta0 from y0 to y1
  function addMeridianStrip(mat, rFn, y0, y1, theta0, halfW, height, steps, rampEnds = true) {
    const stations = [];
    const arcs = [0];
    let prev = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const y = y0 + (y1 - y0) * t;
      const r = rFn(y);
      const fr = surfaceFrame(rFn, y, theta0, Math.max(1e-4, (y1 - y0) * 1e-3));
      const cPt = [r * fr.ct, y, r * fr.st];
      if (prev) {
        arcs.push(arcs[arcs.length - 1] + Math.hypot(cPt[0] - prev[0], cPt[1] - prev[1], cPt[2] - prev[2]));
      }
      prev = cPt;

      let hMul = 1;
      if (rampEnds) {
        if (k === 0 || k === steps) hMul = 0.08;
      }
      const wCur = halfW * (0.55 + 0.45 * clamp(r / Math.max(rFn(y0), 0.1), 0.25, 1.2));
      const hCur = Math.min(height * hMul, r * 0.042);
      const sink = Math.min(height * 0.35, r * 0.02);
      const cw = wCur * 0.3;

      const sample = (w, dr) => {
        const tp = theta0 + w / Math.max(r, 0.05);
        const rp = Math.max(0.005, r + dr);
        return [rp * Math.cos(tp), y, rp * Math.sin(tp)];
      };
      const nL = norm3(fr.eNor[0] - fr.eTan[0] * 0.9, fr.eNor[1], fr.eNor[2] - fr.eTan[2] * 0.9);
      const nR = norm3(fr.eNor[0] + fr.eTan[0] * 0.9, fr.eNor[1], fr.eNor[2] + fr.eTan[2] * 0.9);
      stations.push({
        q: [
          sample(-wCur, -sink),
          sample(-(wCur - cw), hCur),
          sample(wCur - cw, hCur),
          sample(wCur, -sink),
        ],
        nL, nTop: fr.eNor, nR, eMer: fr.eMer, wCur, cw, hCur,
      });
    }

    for (let k = 0; k < steps; k++) {
      const a = stations[k], b = stations[k + 1];
      const uA = arcs[k], uB = arcs[k + 1];
      addQuad(mat, a.q[0], a.q[1], b.q[1], b.q[0], a.nL, a.nL, b.nL, b.nL,
        [uA, 0], [uA, a.cw], [uB, b.cw], [uB, 0]);
      addQuad(mat, a.q[1], a.q[2], b.q[2], b.q[1], a.nTop, a.nTop, b.nTop, b.nTop,
        [uA, a.cw], [uA, a.wCur * 2 - a.cw], [uB, b.wCur * 2 - b.cw], [uB, b.cw]);
      addQuad(mat, a.q[2], a.q[3], b.q[3], b.q[2], a.nR, a.nR, b.nR, b.nR,
        [uA, a.wCur * 2 - a.cw], [uA, a.wCur * 2], [uB, b.wCur * 2], [uB, b.wCur * 2 - b.cw]);
    }
    const s0 = stations[0], sE = stations[steps];
    const n0 = [-s0.eMer[0], -s0.eMer[1], -s0.eMer[2]];
    addTri(mat, s0.q[0], s0.q[2], s0.q[1], n0, n0, n0, [0, 0], [s0.wCur, s0.hCur], [s0.cw, s0.hCur]);
    addTri(mat, s0.q[0], s0.q[3], s0.q[2], n0, n0, n0, [0, 0], [s0.wCur * 2, 0], [s0.wCur, s0.hCur]);
    const nE = sE.eMer;
    addTri(mat, sE.q[0], sE.q[1], sE.q[2], nE, nE, nE, [0, 0], [sE.cw, sE.hCur], [sE.wCur, sE.hCur]);
    addTri(mat, sE.q[0], sE.q[2], sE.q[3], nE, nE, nE, [0, 0], [sE.wCur, sE.hCur], [sE.wCur * 2, 0]);
  }

  // Sculpted U-channel cable raceway with twin armored cables & aluminum saddle clamps
  function addCableRaceway(rFn, y0, y1, theta0, rMin, nClamps, yClampMin, yClampMax) {
    const maxDepth = Math.min(rMin * 0.044, 0.13);
    const halfOuter = Math.min(rMin * 0.105, 0.24);
    const halfCrest = halfOuter * 0.78;
    const halfInner = halfOuter * 0.56;
    const halfFloor = halfOuter * 0.48;
    const hFloor = maxDepth * 0.24;
    const sink = maxDepth * 0.35;
    const steps = 10;

    const profX = [-halfOuter, -halfCrest, -halfInner, -halfFloor, halfFloor, halfInner, halfCrest, halfOuter];
    const profH = [-sink, maxDepth, maxDepth, hFloor, hFloor, maxDepth, maxDepth, -sink];

    const stations = [];
    const arcs = [0];
    let prev = null;
    for (let k = 0; k <= steps; k++) {
      const t = k / steps;
      const y = y0 + (y1 - y0) * t;
      const r = rFn(y);
      const fr = surfaceFrame(rFn, y, theta0, Math.max(1e-4, (y1 - y0) * 1e-3));
      const cPt = [r * fr.ct, y, r * fr.st];
      if (prev) {
        arcs.push(arcs[arcs.length - 1] + Math.hypot(cPt[0] - prev[0], cPt[1] - prev[1], cPt[2] - prev[2]));
      }
      prev = cPt;

      // Smooth ramp down at very ends
      const ramp = (k === 0 || k === steps) ? 0.12 : 1.0;
      const pts = [];
      for (let j = 0; j < 8; j++) {
        const tp = theta0 + profX[j] / Math.max(r, 0.05);
        const dr = profH[j] > 0 ? Math.min(profH[j] * ramp, r * 0.046) : profH[j];
        const rp = Math.max(0.01, r + dr);
        pts.push([rp * Math.cos(tp), y, rp * Math.sin(tp)]);
      }
      stations.push({ pts, fr, ramp });
    }

    // 7 longitudinal wall/floor strips for U-channel ('dark_metal')
    for (let k = 0; k < steps; k++) {
      const a = stations[k], b = stations[k + 1];
      const uA = arcs[k], uB = arcs[k + 1];
      const fr = a.fr;
      const hints = [
        norm3(fr.eNor[0] - fr.eTan[0] * 0.85, fr.eNor[1], fr.eNor[2] - fr.eTan[2] * 0.85),
        fr.eNor,
        norm3(fr.eNor[0] + fr.eTan[0] * 0.85, fr.eNor[1], fr.eNor[2] + fr.eTan[2] * 0.85),
        fr.eNor,
        norm3(fr.eNor[0] - fr.eTan[0] * 0.85, fr.eNor[1], fr.eNor[2] - fr.eTan[2] * 0.85),
        fr.eNor,
        norm3(fr.eNor[0] + fr.eTan[0] * 0.85, fr.eNor[1], fr.eNor[2] + fr.eTan[2] * 0.85),
      ];
      for (let j = 0; j < 7; j++) {
        addFlatQuad(
          'dark_metal',
          a.pts[j], a.pts[j + 1], b.pts[j + 1], b.pts[j],
          [uA, profX[j]], [uA, profX[j + 1]], [uB, profX[j + 1]], [uB, profX[j]],
          hints[j]
        );
      }
    }

    // Close U-channel ends
    const capChannel = (st, sign) => {
      const fn = [st.fr.eMer[0] * sign, st.fr.eMer[1] * sign, st.fr.eMer[2] * sign];
      const p = st.pts;
      // Left wall cap, floor bridge, right wall cap
      addTri('dark_metal', p[0], p[1], p[2], fn, fn, fn, [0, 0], [0.02, 0.02], [0.04, 0.02]);
      addTri('dark_metal', p[0], p[2], p[3], fn, fn, fn, [0, 0], [0.04, 0.02], [0.04, 0]);
      addTri('dark_metal', p[0], p[3], p[4], fn, fn, fn, [0, 0], [0.04, 0], [0.08, 0]);
      addTri('dark_metal', p[0], p[4], p[7], fn, fn, fn, [0, 0], [0.08, 0], [0.12, 0]);
      addTri('dark_metal', p[4], p[5], p[6], fn, fn, fn, [0.08, 0], [0.08, 0.02], [0.10, 0.02]);
      addTri('dark_metal', p[4], p[6], p[7], fn, fn, fn, [0.08, 0], [0.10, 0.02], [0.12, 0]);
    };
    capChannel(stations[0], -1);
    capChannel(stations[steps], 1);

    // Twin armored cable conduits inside channel ('cable')
    const yC0 = y0 + (y1 - y0) * 0.06;
    const yC1 = y1 - (y1 - y0) * 0.06;
    const rCab = Math.min(maxDepth * 0.34, halfFloor * 0.42);
    const cabOff = halfFloor * 0.48;
    const rAt0 = rFn(yC0), rAt1 = rFn(yC1);
    for (const side of [-1, 1]) {
      const tA = theta0 + (side * cabOff) / Math.max(rAt0, 0.05);
      const tB = theta0 + (side * cabOff) / Math.max(rAt1, 0.05);
      const dr0 = hFloor + rCab * 0.85;
      const dr1 = hFloor + rCab * 0.85;
      const pA = [(rAt0 + dr0) * Math.cos(tA), yC0, (rAt0 + dr0) * Math.sin(tA)];
      const pB = [(rAt1 + dr1) * Math.cos(tB), yC1, (rAt1 + dr1) * Math.sin(tB)];
      addCyl('cable', pA, pB, rCab, rCab, 8, true, true);
    }

    // Periodic machined aluminum saddle clamps ('bare_alu') + flanking bonded anchor pads ('paint_b')
    const clampH = clamp((y1 - y0) * 0.028, 0.022, 0.065);
    const clampTh = Math.min(rMin * 0.009, 0.018);
    const padHalfH = clampH * 1.35;
    const padHalfW = halfOuter * 0.42;
    const padTh = Math.min(rMin * 0.008, 0.014);

    for (let i = 0; i < nClamps; i++) {
      const frac = (i + 0.5) / nClamps;
      const yc = y0 + (y1 - y0) * (0.12 + 0.76 * frac);
      const fr = surfaceFrame(rFn, yc, theta0, 1e-4);
      const radialCap = Math.min(maxDepth + clampTh, fr.r * 0.054);
      const center = [
        (fr.r + radialCap * 0.5) * fr.ct,
        yc,
        (fr.r + radialCap * 0.5) * fr.st,
      ];
      addOrientedBox('bare_alu', center, fr.eTan, fr.eMer, fr.eNor, halfOuter * 1.06, clampH * 0.5, radialCap * 0.5, 0.88, 0.85);

      // Flanking bonded reinforcement anchor pads
      for (const side of [-1, 1]) {
        const padTheta = theta0 + (side * (halfOuter + padHalfW * 0.72)) / Math.max(fr.r, 0.05);
        addConformalPatch('paint_b', rFn, yc, padTheta, padHalfH, padHalfW, padTh, 1.0, yClampMin, yClampMax, 1, 1);
      }
    }
  }

  // Ring of perimeter hex bolts ('steel') seated around a circular flange at (rBolt, yBolt)
  function addBoltRing(mat, rBolt, yBolt, count, boltR, boltLen, thetaOffset = 0, radialDir = 1) {
    for (let i = 0; i < count; i++) {
      const th = thetaOffset + (i / count) * TWO_PI;
      const ct = Math.cos(th), st = Math.sin(th);
      const p0 = [(rBolt - boltLen * 0.3 * radialDir) * ct, yBolt, (rBolt - boltLen * 0.3 * radialDir) * st];
      const p1 = [(rBolt + boltLen * radialDir) * ct, yBolt, (rBolt + boltLen * radialDir) * st];
      addCyl(mat, p0, p1, boltR, boltR * 0.92, 6, false, true);
    }
  }

  // Standard machined aluminum end ring (bottom or top) with recessed inner bulkhead
  function addEndRing(r, yEdge, hRing, isTop, segs) {
    const s = isTop ? -1 : 1; // direction moving inward from yEdge toward tank interior
    const rInner = r * 0.86;
    const rLip = r * 1.022;
    const rGroove = r * 1.003;
    const rCollar = r * 1.015;
    const rWall = r * 0.996;
    const y0 = yEdge;
    const y1 = yEdge + s * (hRing * 0.10);
    const y2 = yEdge + s * (hRing * 0.30);
    const y3 = yEdge + s * (hRing * 0.36);
    const y4 = yEdge + s * (hRing * 0.66);
    const y5 = yEdge + s * (hRing * 0.72);
    const y6 = yEdge + s * (hRing * 0.92);
    const y7 = yEdge + s * hRing;

    const pts = [
      [rInner, yEdge + s * (hRing * 0.16)],
      [rInner, y0],
      [rLip - hRing * 0.06, y0],
      [rLip, y1],
      [rLip, y2],
      [rGroove, y3],
      [rGroove, y4],
      [rCollar, y5],
      [rCollar, y6],
      [rWall, y7],
    ];
    if (isTop) pts.reverse();
    addLathe('bare_alu', pts, segs);

    // Recessed solid structural bulkhead closing the end ('dark_metal')
    const yBulk = yEdge + s * (hRing * 0.16);
    const bulkPts = [
      [0, yBulk + s * (hRing * 0.04)],
      [rInner * 0.62, yBulk + s * (hRing * 0.04)],
      [rInner, yBulk],
    ];
    if (isTop) bulkPts.reverse();
    addLathe('dark_metal', bulkPts, segs);

    // Perimeter machined steel bolts in the recessed groove
    const boltR = clamp(Math.min(hRing * 0.11, r * 0.018), 0.008, 0.032);
    const boltLen = clamp(r * 0.014, 0.007, 0.028);
    addBoltRing('steel', rGroove, yEdge + s * (hRing * 0.51), 12, boltR, boltLen, PI / 12, 1);
  }

  // Small umbilical / pressure sensor port assembly on shell
  function addUmbilicalPort(rFn, y, theta, rLocal, yMin, yMax) {
    const padH = clamp(rLocal * 0.085, 0.045, 0.16);
    const padW = padH * 1.15;
    const padTh = clamp(rLocal * 0.009, 0.004, 0.018);
    addConformalPatch('paint_a', rFn, y, theta, padH, padW, padTh, 1.0, yMin, yMax, 1, 1);

    const fr = surfaceFrame(rFn, y, theta, 1e-4);
    const rBezel = padH * 0.54;
    const hBezel = clamp(rLocal * 0.016, 0.008, 0.032);
    const base = [fr.r * fr.ct, y, fr.r * fr.st];
    const pMid = [base[0] + fr.eNor[0] * hBezel, base[1] + fr.eNor[1] * hBezel, base[2] + fr.eNor[2] * hBezel];
    const pTop = [base[0] + fr.eNor[0] * (hBezel * 1.55), base[1] + fr.eNor[1] * (hBezel * 1.55), base[2] + fr.eNor[2] * (hBezel * 1.55)];
    addCyl('bare_alu', base, pMid, rBezel, rBezel * 0.88, 8, false, true);
    addCyl('steel', pMid, pTop, rBezel * 0.45, rBezel * 0.36, 6, false, true);
  }

  function build() {
    const group = new T.Group();
    const names = Object.keys(buckets);
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const b = buckets[name];
      if (b.pos.length === 0) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      const mat = new T.MeshStandardMaterial({ name });
      const mesh = new T.Mesh(geo, mat);
      mesh.name = name;
      group.add(mesh);
    }
    return group;
  }

  return {
    addTri,
    addQuad,
    addFlatQuad,
    addLathe,
    addCyl,
    addOrientedBox,
    surfaceFrame,
    addHelicalBand,
    addConformalPatch,
    addMeridianStrip,
    addCableRaceway,
    addBoltRing,
    addEndRing,
    addUmbilicalPort,
    build,
  };
}

// ============================================================================
// 1. cfrp — 碳纖燃料艙 (Cylindrical CFRP Filament-Wound Propellant Tank)
// ============================================================================
function cfrp(T, d, r0, r1) {
  const h = clamp(Number(d && d.h != null ? d.h : 4), 0.4, 40);
  const rb = clamp(Number(r0 != null ? r0 : (d && d.r0 != null ? d.r0 : 0.95)), 0.15, 20);
  const rt = clamp(Number(r1 != null ? r1 : (d && d.r1 != null ? d.r1 : rb)), 0.15, 20);
  const rMin = Math.min(rb, rt);
  const rAvg = (rb + rt) * 0.5;
  const segs = 40;

  const b = createBuilder(T);

  const hRing = clamp(Math.min(h * 0.082, rMin * 0.14), 0.06, 0.26);
  const hGasket = clamp(hRing * 0.16, 0.008, 0.024);
  const yBody0 = hRing + hGasket;
  const yBody1 = h - hRing - hGasket;
  const L = Math.max(0.1, yBody1 - yBody0);

  const rFn = (y) => {
    const t = clamp((y - yBody0) / L, 0, 1);
    return rb + (rt - rb) * t;
  };

  // Bottom & top machined aluminum end rings + recessed bulkheads + steel bolts
  b.addEndRing(rb, 0, hRing, false, segs);
  b.addEndRing(rt, h, hRing, true, segs);

  // Elastomeric sealing gaskets ('rubber') at metal-to-composite transitions
  b.addLathe('rubber', [
    [rb * 0.996, hRing],
    [rb * 1.007, hRing + hGasket * 0.25],
    [rb * 1.007, hRing + hGasket * 0.75],
    [rb, yBody0],
  ], segs);
  b.addLathe('rubber', [
    [rt, yBody1],
    [rt * 1.007, yBody1 + hGasket * 0.25],
    [rt * 1.007, yBody1 + hGasket * 0.75],
    [rt * 0.996, h - hRing],
  ], segs);

  // Main filament-wound carbon shell ('carbon')
  const bev = Math.min(0.015, L * 0.02);
  b.addLathe('carbon', [
    [rb * 0.996, yBody0],
    [rb, yBody0 + bev],
    [rt, yBody1 - bev],
    [rt * 0.996, yBody1],
  ], segs);

  // Subtle circumferential hoop-overwrap consolidation bands ('carbon')
  const hoopPositions = h >= 2.2 ? [0.34, 0.66] : [0.50];
  const hoopH = clamp(L * 0.028, 0.024, 0.085);
  const hoopTh = clamp(rAvg * 0.0075, 0.0035, 0.018);
  for (let i = 0; i < hoopPositions.length; i++) {
    const yh = yBody0 + L * hoopPositions[i];
    const rh = rFn(yh);
    b.addLathe('carbon', [
      [rh - 0.001, yh - hoopH * 0.5],
      [rh + hoopTh, yh - hoopH * 0.34],
      [rh + hoopTh, yh + hoopH * 0.34],
      [rh - 0.001, yh + hoopH * 0.5],
    ], segs);
  }

  // Opposing shallow helical filament-wound raised bands ('carbon')
  const turns = clamp((L * 0.62) / (TWO_PI * rAvg), 0.14, 0.72);
  const helixSteps = clamp(Math.ceil(turns * 44), 16, 32);
  const bandHW = clamp(rAvg * 0.048, 0.022, 0.13);
  const bandThCW = clamp(rAvg * 0.0068, 0.0032, 0.016);
  const bandThCCW = bandThCW * 1.18; // Slight ply-over-ply lift avoids coplanar overlap
  for (let i = 0; i < 4; i++) {
    const thBase = (i / 4) * TWO_PI + PI * 0.125;
    b.addHelicalBand('carbon', rFn, yBody0, yBody1, thBase, turns, bandHW, bandThCW, helixSteps, false, rAvg);
    b.addHelicalBand('carbon', rFn, yBody0, yBody1, thBase + PI * 0.25, -turns, bandHW, bandThCCW, helixSteps, false, rAvg);
  }

  // Off-white secondary brand band ('paint_a') + fine accent pin-band ('paint_b'), gapped around +Z cable raceway
  const raceTheta = PI * 0.5;
  const raceHalfArc = Math.min(rMin * 0.125, 0.28);
  const gapAngle = clamp(raceHalfArc / Math.max(rMin, 0.2), 0.09, 0.34);
  const arcStart = raceTheta + gapAngle;
  const arcLen = TWO_PI - gapAngle * 2;

  const paintH = clamp(L * 0.088, 0.06, 0.34);
  const yPaint = yBody0 + L * 0.76;
  const rPaint = rFn(yPaint);
  const paintTh = clamp(rAvg * 0.0055, 0.0028, 0.014);
  b.addLathe('paint_a', [
    [rPaint - 0.001, yPaint - paintH * 0.5],
    [rPaint + paintTh, yPaint - paintH * 0.42],
    [rPaint + paintTh, yPaint + paintH * 0.42],
    [rPaint - 0.001, yPaint + paintH * 0.5],
  ], 36, arcStart, arcLen, true);

  const pinH = clamp(paintH * 0.22, 0.016, 0.06);
  const yPin = yPaint - paintH * 0.5 - pinH * 0.95;
  const rPin = rFn(yPin);
  b.addLathe('paint_b', [
    [rPin - 0.001, yPin - pinH * 0.5],
    [rPin + paintTh * 0.95, yPin - pinH * 0.38],
    [rPin + paintTh * 0.95, yPin + pinH * 0.38],
    [rPin - 0.001, yPin + pinH * 0.5],
  ], 36, arcStart, arcLen, true);

  // Bonded composite skirt load-transfer reinforcement patches ('paint_b') at both ends
  const patchH = clamp(Math.min(L * 0.11, rMin * 0.15), 0.036, 0.20);
  const patchArc = clamp(rMin * 0.115, 0.055, 0.28);
  const patchTh = clamp(rAvg * 0.010, 0.004, 0.020);
  for (let i = 0; i < 8; i++) {
    const th = raceTheta + (i + 0.5) * (TWO_PI / 8); // Symmetrically flanks +Z raceway
    b.addConformalPatch('paint_b', rFn, yBody0 + patchH * 0.55, th, patchH * 0.5, patchArc * 0.5, patchTh, 0.72, yBody0, yBody1, 2, 1);
    b.addConformalPatch('paint_b', rFn, yBody1 - patchH * 0.55, th, patchH * 0.5, patchArc * 0.5, patchTh, 1.38, yBody0, yBody1, 2, 1);
  }

  // Longitudinal cable raceway along +Z
  const nClamps = h >= 5.0 ? 6 : h >= 2.5 ? 5 : 4;
  b.addCableRaceway(rFn, yBody0 + L * 0.02, yBody1 - L * 0.02, raceTheta, rMin, nClamps, yBody0, yBody1);

  // Asymmetric umbilical & tank pressure-sensor ports
  b.addUmbilicalPort(rFn, yBody0 + L * 0.24, -PI * 0.35, rFn(yBody0 + L * 0.24), yBody0, yBody1);
  b.addUmbilicalPort(rFn, yBody0 + L * 0.58, PI * 1.15, rFn(yBody0 + L * 0.58), yBody0, yBody1);

  return b.build();
}

// ============================================================================
// 2. cfrpA — 碳纖錐形艙 (Conical CFRP Composite Interstage / Adapter Tank)
// ============================================================================
function cfrpA(T, d, r0, r1) {
  const h = clamp(Number(d && d.h != null ? d.h : 2), 0.4, 40);
  const rb = clamp(Number(r0 != null ? r0 : (d && d.r0 != null ? d.r0 : 1.5)), 0.15, 20);
  const rt = clamp(Number(r1 != null ? r1 : (d && d.r1 != null ? d.r1 : 0.95)), 0.15, 20);
  const rMin = Math.min(rb, rt);
  const rAvg = (rb + rt) * 0.5;
  const segs = 40;

  const b = createBuilder(T);

  const hRing = clamp(Math.min(h * 0.088, rMin * 0.14), 0.06, 0.24);
  const hGasket = clamp(hRing * 0.16, 0.008, 0.022);
  const yBody0 = hRing + hGasket;
  const yBody1 = h - hRing - hGasket;
  const L = Math.max(0.1, yBody1 - yBody0);

  const rFn = (y) => {
    const t = clamp((y - yBody0) / L, 0, 1);
    return rb + (rt - rb) * t;
  };

  // Bottom (rb) and top (rt) machined aluminum flanged end rings
  b.addEndRing(rb, 0, hRing, false, segs);
  b.addEndRing(rt, h, hRing, true, segs);

  // Elastomeric sealing gaskets ('rubber')
  b.addLathe('rubber', [
    [rb * 0.996, hRing],
    [rb * 1.007, hRing + hGasket * 0.25],
    [rb * 1.007, hRing + hGasket * 0.75],
    [rb, yBody0],
  ], segs);
  b.addLathe('rubber', [
    [rt, yBody1],
    [rt * 1.007, yBody1 + hGasket * 0.25],
    [rt * 1.007, yBody1 + hGasket * 0.75],
    [rt * 0.996, h - hRing],
  ], segs);

  // Main two-bay conical filament-wound shell ('carbon')
  const yMid = yBody0 + L * 0.52;
  const hSplice = clamp(L * 0.055, 0.036, 0.14);
  const ySp0 = yMid - hSplice * 0.5;
  const ySp1 = yMid + hSplice * 0.5;
  const rSp0 = rFn(ySp0), rSp1 = rFn(ySp1);

  b.addLathe('carbon', [
    [rb * 0.996, yBody0],
    [rb, yBody0 + Math.min(0.014, L * 0.02)],
    [rSp0, ySp0],
    [rSp1, ySp1],
    [rt, yBody1 - Math.min(0.014, L * 0.02)],
    [rt * 0.996, yBody1],
  ], segs);

  // Mid-height structural stiffening / circumferential splice ring ('dark_metal' + 'bare_alu' clamp collar)
  const spTh = clamp(rAvg * 0.016, 0.008, 0.036);
  const rMid = rFn(yMid);
  b.addLathe('dark_metal', [
    [rSp0 - 0.002, ySp0],
    [rSp0 + spTh * 0.75, ySp0 + hSplice * 0.14],
    [rSp1 + spTh * 0.75, ySp1 - hSplice * 0.14],
    [rSp1 - 0.002, ySp1],
  ], segs);
  b.addLathe('bare_alu', [
    [rMid + spTh * 0.55, yMid - hSplice * 0.24],
    [rMid + spTh * 1.15, yMid - hSplice * 0.15],
    [rMid + spTh * 1.15, yMid + hSplice * 0.15],
    [rMid + spTh * 0.55, yMid + hSplice * 0.24],
  ], segs);

  // Opposing geodesic helical filament-wound raised bands ('carbon') following the cone
  const turns = clamp((L * 0.60) / (TWO_PI * rAvg), 0.14, 0.65);
  const helixSteps = clamp(Math.ceil(turns * 44), 16, 28);
  const bandHW = clamp(rAvg * 0.046, 0.022, 0.12);
  const bandThCW = clamp(rAvg * 0.0068, 0.0032, 0.016);
  const bandThCCW = bandThCW * 1.18;
  for (let i = 0; i < 4; i++) {
    const thBase = (i / 4) * TWO_PI + PI * 0.125;
    b.addHelicalBand('carbon', rFn, yBody0, yBody1, thBase, turns, bandHW, bandThCW, helixSteps, true, Math.max(rb, rt));
    b.addHelicalBand('carbon', rFn, yBody0, yBody1, thBase + PI * 0.25, -turns, bandHW, bandThCCW, helixSteps, true, Math.max(rb, rt));
  }

  // Off-white secondary conical brand stripe ('paint_a') on lower-mid bay, gapped at +Z raceway
  const raceTheta = PI * 0.5;
  const raceHalfArc = Math.min(rMin * 0.125, 0.28);
  const gapAngle = clamp(raceHalfArc / Math.max(rMin, 0.2), 0.09, 0.34);
  const paintH = clamp(L * 0.11, 0.055, 0.28);
  const yPaint = yBody0 + L * 0.30;
  const rP0 = rFn(yPaint - paintH * 0.5);
  const rP1 = rFn(yPaint + paintH * 0.5);
  const paintTh = clamp(rAvg * 0.0055, 0.0028, 0.014);
  b.addLathe('paint_a', [
    [rP0 - 0.002, yPaint - paintH * 0.5],
    [rP0 + paintTh, yPaint - paintH * 0.42],
    [rP1 + paintTh, yPaint + paintH * 0.42],
    [rP1 - 0.002, yPaint + paintH * 0.5],
  ], 36, raceTheta + gapAngle, TWO_PI - gapAngle * 2, true);

  // Elongated chevron-style bonded reinforcement patches ('paint_b') at bottom and top transition knees
  const patchH = clamp(Math.min(L * 0.13, rMin * 0.16), 0.04, 0.20);
  const patchTh = clamp(rAvg * 0.010, 0.004, 0.020);
  const patchArcBot = clamp(rb * 0.105, 0.05, 0.26);
  const patchArcTop = clamp(rt * 0.105, 0.05, 0.26);
  for (let i = 0; i < 8; i++) {
    const th = raceTheta + (i + 0.5) * (TWO_PI / 8);
    b.addConformalPatch('paint_b', rFn, yBody0 + patchH * 0.56, th, patchH * 0.5, patchArcBot * 0.5, patchTh, 0.62, yBody0, yBody1, 2, 1);
    b.addConformalPatch('paint_b', rFn, yBody1 - patchH * 0.56, th, patchH * 0.5, patchArcTop * 0.5, patchTh, 1.55, yBody0, yBody1, 2, 1);
  }

  // 4 sleek longitudinal shear-transfer aero-ribs ('carbon') + bonded mid pads ('paint_b') at 45/135/225/315 deg from +Z
  const ribW = clamp(rMin * 0.032, 0.015, 0.07);
  const ribH = clamp(rMin * 0.022, 0.010, 0.048);
  for (let i = 0; i < 4; i++) {
    const th = raceTheta + (i + 0.5) * (PI * 0.5);
    b.addMeridianStrip('carbon', rFn, yBody0 + L * 0.08, yBody1 - L * 0.08, th, ribW, ribH, 8, true);
    b.addConformalPatch('paint_b', rFn, yMid, th, hSplice * 1.15, ribW * 2.1, patchTh * 0.9, 1.0, yBody0, yBody1, 1, 1);
  }

  // Sloped longitudinal cable raceway along +Z connecting seamlessly to cfrp
  const nClamps = h >= 3.6 ? 5 : 4;
  b.addCableRaceway(rFn, yBody0 + L * 0.03, yBody1 - L * 0.03, raceTheta, rMin, nClamps, yBody0, yBody1);

  // Recessed avionics / interstage inspection hatch on -Z (-PI/2)
  const yHatch = yBody0 + L * 0.74;
  const rHatch = rFn(yHatch);
  const hatchH = clamp(Math.min(L * 0.12, rHatch * 0.14), 0.055, 0.22);
  const hatchW = hatchH * 1.25;
  const hatchTh = clamp(rHatch * 0.011, 0.005, 0.022);
  b.addConformalPatch('paint_a', rFn, yHatch, -PI * 0.5, hatchH, hatchW, hatchTh, 0.92, yBody0, yBody1, 2, 1);
  b.addConformalPatch('dark_metal', rFn, yHatch, -PI * 0.5, hatchH * 0.72, hatchW * 0.72, hatchTh * 1.28, 0.92, yBody0, yBody1, 1, 1);
  // 4 corner latch fasteners on inspection hatch
  const latchR = clamp(hatchH * 0.09, 0.005, 0.016);
  for (const sy of [-0.62, 0.62]) {
    for (const sx of [-0.62, 0.62]) {
      const ly = yHatch + sy * hatchH;
      const rl = rFn(ly);
      const lt = -PI * 0.5 + (sx * hatchW) / Math.max(rl, 0.08);
      const fr = b.surfaceFrame(rFn, ly, lt, 1e-4);
      const p0 = [(rl + hatchTh * 0.8) * fr.ct, ly, (rl + hatchTh * 0.8) * fr.st];
      const p1 = [p0[0] + fr.eNor[0] * (hatchTh * 0.75), p0[1] + fr.eNor[1] * (hatchTh * 0.75), p0[2] + fr.eNor[2] * (hatchTh * 0.75)];
      b.addCyl('steel', p0, p1, latchR, latchR * 0.9, 6, false, true);
    }
  }

  return b.build();
}

// ============================================================================
// 3. noseC — 碳纖整流錐 (Ogive CFRP Fairing Nose Cone w/ Separation Ring & Pressure Probe)
// ============================================================================
function noseC(T, d, r0, r1) {
  const h = clamp(Number(d && d.h != null ? d.h : 1.9), 0.5, 40);
  const rb = clamp(Number(r0 != null ? r0 : (d && d.r0 != null ? d.r0 : 0.95)), 0.2, 20);
  const rtArg = Number(r1 != null ? r1 : (d && d.r1 != null ? d.r1 : 0.05));
  const segs = 40;

  const b = createBuilder(T);

  // Key vertical stations (exact y = 0 at bottom, exact y = h at probe apex)
  const hSep = clamp(Math.min(h * 0.092, rb * 0.14), 0.075, 0.26);
  const hGasket = clamp(hSep * 0.14, 0.008, 0.022);
  const yOgive0 = hSep + hGasket;

  const hProbe = clamp(h * 0.115, 0.11, 0.44);
  const yProbeBase = h - hProbe;
  const L_ogive = Math.max(0.15, yProbeBase - yOgive0);

  // Tip collar radius at base of pressure-sensing head
  const rTip = clamp(Math.max(rtArg, rb * 0.055), 0.032, Math.min(0.16, rb * 0.24));
  const delta = Math.max(0.01, rb - rTip);

  // Smooth C1 tangent-ogive radius profile (handles both slender L >= delta and stubby L < delta)
  const ogiveR = (y) => {
    const t = clamp((y - yOgive0) / L_ogive, 0, 1);
    if (L_ogive >= delta) {
      const rho = (delta * delta + L_ogive * L_ogive) / (2 * delta);
      const dy = t * L_ogive;
      return Math.max(rTip, rb - rho + Math.sqrt(Math.max(0, rho * rho - dy * dy)));
    }
    // Smooth elliptical arch with vertical base tangent and finite entry angle at tip
    const k = 0.94;
    const endV = Math.sqrt(1 - k * k);
    const val = (Math.sqrt(Math.max(0, 1 - (k * t) * (k * t))) - endV) / (1 - endV);
    return rTip + delta * clamp(val, 0, 1);
  };

  const hCap = clamp(L_ogive * 0.16, 0.10, Math.max(0.45, rb * 0.34));
  const yCap = Math.max(yOgive0 + L_ogive * 0.55, yProbeBase - hCap);

  // 1. Bottom Separation Ring ('bare_alu' + 'dark_metal' V-band clamp + 'rubber' seal + recessed bulkhead)
  const rInner = rb * 0.85;
  const rFlange = rb * 1.020;
  const rVBand = rb * 1.029;
  const rCollar = rb * 1.015;

  // Lower aluminum mating flange
  b.addLathe('bare_alu', [
    [rInner, hSep * 0.16],
    [rInner, 0],
    [rFlange - hSep * 0.06, 0],
    [rFlange, hSep * 0.09],
    [rFlange, hSep * 0.28],
    [rb * 1.004, hSep * 0.34],
  ], segs);

  // Recessed bottom bulkhead ('dark_metal')
  b.addLathe('dark_metal', [
    [0, hSep * 0.20],
    [rInner * 0.65, hSep * 0.20],
    [rInner, hSep * 0.16],
  ], segs);

  // Center V-band separation clamp ring ('dark_metal')
  b.addLathe('dark_metal', [
    [rb * 1.004, hSep * 0.34],
    [rVBand, hSep * 0.42],
    [rVBand, hSep * 0.62],
    [rb * 1.004, hSep * 0.70],
  ], segs);

  // Upper aluminum fairing retention collar ('bare_alu')
  b.addLathe('bare_alu', [
    [rb * 1.004, hSep * 0.70],
    [rCollar, hSep * 0.76],
    [rCollar, hSep * 0.94],
    [rb * 0.996, hSep],
  ], segs);

  // Elastomeric acoustic seal ('rubber')
  b.addLathe('rubber', [
    [rb * 0.996, hSep],
    [rb * 1.007, hSep + hGasket * 0.28],
    [rb * 1.007, hSep + hGasket * 0.76],
    [rb, yOgive0],
  ], segs);

  // 8 Separation actuator / pneumatic pusher latch housings around V-band ring (<= 1.045 * rb)
  const latchDepth = clamp(rb * 0.022, 0.018, 0.055);
  const latchW = clamp(rb * 0.044, 0.032, 0.11);
  const latchH = hSep * 0.36;
  const pinR = clamp(latchW * 0.22, 0.007, 0.024);
  for (let i = 0; i < 8; i++) {
    const th = (i / 8) * TWO_PI;
    const ct = Math.cos(th), st = Math.sin(th);
    const eNor = [ct, 0, st];
    const eTan = [-st, 0, ct];
    const eUp = [0, 1, 0];
    const rC = rb * 1.016 + latchDepth * 0.5;
    b.addOrientedBox('dark_metal', [rC * ct, hSep * 0.52, rC * st], eTan, eUp, eNor, latchW * 0.5, latchH * 0.5, latchDepth * 0.5, 0.80, 0.82);
    const p0 = [(rC + latchDepth * 0.25) * ct, hSep * 0.52, (rC + latchDepth * 0.25) * st];
    const p1 = [(rC + latchDepth * 0.72) * ct, hSep * 0.52, (rC + latchDepth * 0.72) * st];
    b.addCyl('steel', p0, p1, pinR, pinR * 0.85, 6, false, true);
  }

  // 12 clamp bolts along separation collar ('steel')
  const sepBoltR = clamp(Math.min(hSep * 0.09, rb * 0.015), 0.008, 0.028);
  b.addBoltRing('steel', rCollar, hSep * 0.84, 12, sepBoltR, clamp(rb * 0.010, 0.006, 0.022), PI / 12, 1);

  // 2. Main Filament-Wound Tangent-Ogive Carbon Shell ('carbon')
  const ogiveSegs = 14;
  const shellProfile = [];
  for (let i = 0; i <= ogiveSegs; i++) {
    const y = yOgive0 + (yCap - yOgive0) * (i / ogiveSegs);
    shellProfile.push([ogiveR(y), y]);
  }
  b.addLathe('carbon', shellProfile, segs);

  // Shallow opposing helical filament-wound raised bands ('carbon') spiraling up the curved ogive
  const cfrpSpan = yCap - yOgive0;
  const turns = clamp((cfrpSpan * 0.55) / (TWO_PI * rb * 0.72), 0.14, 0.55);
  const helixSteps = clamp(Math.ceil(turns * 40), 16, 24);
  const bandHW = clamp(rb * 0.044, 0.024, 0.11);
  const bandThCW = clamp(rb * 0.0062, 0.0035, 0.015);
  const bandThCCW = bandThCW * 1.18;
  for (let i = 0; i < 4; i++) {
    const thBase = (i / 4) * TWO_PI + PI * 0.125;
    b.addHelicalBand('carbon', ogiveR, yOgive0, yCap, thBase, turns, bandHW, bandThCW, helixSteps, true, rb);
    b.addHelicalBand('carbon', ogiveR, yOgive0, yCap, thBase + PI * 0.25, -turns, bandHW, bandThCCW, helixSteps, true, rb);
  }

  // Off-white secondary curved ogive stripe ('paint_a'), split cleanly into 2 arcs at ±X fairing seams
  const yBand0 = yOgive0 + cfrpSpan * 0.19;
  const yBand1 = yOgive0 + cfrpSpan * 0.31;
  const bandTh = clamp(rb * 0.0052, 0.003, 0.013);
  const bandProfile = [[ogiveR(yBand0) - 0.002, yBand0]];
  const bandSteps = 4;
  for (let i = 0; i <= bandSteps; i++) {
    const t = i / bandSteps;
    const y = yBand0 + (yBand1 - yBand0) * (0.08 + 0.84 * t);
    bandProfile.push([ogiveR(y) + bandTh, y]);
  }
  bandProfile.push([ogiveR(yBand1) - 0.002, yBand1]);

  const seamGap = clamp(0.055 / Math.max(rb, 0.3), 0.04, 0.12);
  b.addLathe('paint_a', bandProfile, 18, seamGap, PI - seamGap * 2, true);
  b.addLathe('paint_a', bandProfile, 18, PI + seamGap, PI - seamGap * 2, true);

  // 8 Bonded composite skirt load-transfer patches ('paint_b') above separation ring
  const patchH = clamp(Math.min(cfrpSpan * 0.12, rb * 0.14), 0.045, 0.19);
  const patchArc = clamp(rb * 0.105, 0.055, 0.26);
  const patchTh = clamp(rb * 0.009, 0.0045, 0.018);
  for (let i = 0; i < 8; i++) {
    const th = (i + 0.5) * (TWO_PI / 8); // Cleanly avoids ±X seams and ±Z vent ports
    b.addConformalPatch('paint_b', ogiveR, yOgive0 + patchH * 0.54, th, patchH * 0.5, patchArc * 0.5, patchTh, 0.72, yOgive0, yCap, 2, 1);
  }

  // 2 Fairing clam-shell split-seam rails along +X (0) and -X (PI) + paired bonded seam-bridge patches ('paint_b')
  const seamW = clamp(rb * 0.024, 0.014, 0.052);
  const seamH = clamp(rb * 0.012, 0.007, 0.026);
  const bridgeFracs = [0.18, 0.44, 0.68, 0.88];
  for (const seamTh of [0, PI]) {
    b.addMeridianStrip('dark_metal', ogiveR, yOgive0 + cfrpSpan * 0.02, yCap - cfrpSpan * 0.02, seamTh, seamW, seamH, 12, true);
    for (let j = 0; j < bridgeFracs.length; j++) {
      const yb = yOgive0 + cfrpSpan * bridgeFracs[j];
      const rbLoc = ogiveR(yb);
      const bH = clamp(cfrpSpan * 0.042, 0.024, 0.09);
      const bW = clamp(rbLoc * 0.055, 0.022, 0.095);
      b.addConformalPatch('paint_b', ogiveR, yb, seamTh, bH * 0.5, bW, patchTh * 0.9, 0.9, yOgive0, yCap, 2, 1);
    }
  }

  // 2 Recessed acoustic vent port grilles at +Z (PI/2) and -Z (-PI/2)
  const yVent = yOgive0 + cfrpSpan * 0.46;
  const rVent = ogiveR(yVent);
  const ventH = clamp(Math.min(cfrpSpan * 0.075, rVent * 0.11), 0.036, 0.14);
  const ventW = ventH * 1.15;
  const ventTh = clamp(rVent * 0.010, 0.005, 0.018);
  for (const vTh of [PI * 0.5, -PI * 0.5]) {
    b.addConformalPatch('paint_b', ogiveR, yVent, vTh, ventH * 1.25, ventW * 1.25, ventTh * 0.7, 0.92, yOgive0, yCap, 1, 1);
    b.addConformalPatch('bare_alu', ogiveR, yVent, vTh, ventH * 0.92, ventW * 0.92, ventTh * 1.15, 0.92, yOgive0, yCap, 1, 1);
    b.addConformalPatch('dark_metal', ogiveR, yVent, vTh, ventH * 0.62, ventW * 0.62, ventTh * 1.38, 0.92, yOgive0, yCap, 1, 1);
  }

  // 3. Machined Metallic Nose Cap ('bare_alu' + 'heat_metal' collar) from yCap to yProbeBase
  const capSegs = 5;
  const yHeatCollar = yCap + (yProbeBase - yCap) * 0.72;
  const capProf = [[ogiveR(yCap) * 0.985, yCap]];
  for (let i = 0; i <= capSegs; i++) {
    const y = yCap + (yHeatCollar - yCap) * (i / capSegs);
    const lip = i === 0 ? Math.min(rb * 0.004, 0.008) : 0;
    capProf.push([ogiveR(y) + lip, y]);
  }
  b.addLathe('bare_alu', capProf, 32);

  // Heat-resistant forward transition collar ('heat_metal')
  const yColMid = (yHeatCollar + yProbeBase) * 0.5;
  b.addLathe('heat_metal', [
    [ogiveR(yHeatCollar), yHeatCollar],
    [ogiveR(yColMid), yColMid],
    [rTip, yProbeBase],
  ], 32);

  // 8 precision counter-sunk fasteners around nose-cap base ('steel')
  const rCapBase = ogiveR(yCap + (yHeatCollar - yCap) * 0.12);
  const capBoltR = clamp(rCapBase * 0.025, 0.005, 0.018);
  b.addBoltRing('steel', rCapBase, yCap + (yHeatCollar - yCap) * 0.12, 8, capBoltR, clamp(rCapBase * 0.014, 0.004, 0.014), PI / 8, 1);

  // 4. Precision Metal Pressure-Sensing Pitot / Air-Data Head ('bare_alu' + 'steel' + 'dark_metal' + 'heat_metal')
  //    Reaches exact apex (0, h, 0)
  const rShaft = clamp(rTip * 0.44, 0.012, 0.065);
  const yP1 = yProbeBase + hProbe * 0.14; // flange step
  const yP2 = yProbeBase + hProbe * 0.28; // conical transition to shaft
  const yP3 = yProbeBase + hProbe * 0.48; // static port groove bottom
  const yP4 = yProbeBase + hProbe * 0.58; // static port groove top
  const yP5 = yProbeBase + hProbe * 0.76; // forward sensing barrel end
  const yP6 = yProbeBase + hProbe * 0.90; // ogive tip mid
  const yP7 = h;                          // exact apex = d.h

  // Mounting base collar ('bare_alu')
  b.addLathe('bare_alu', [
    [rTip * 1.03, yProbeBase],
    [rTip * 1.03, yP1],
    [rShaft * 1.38, yP1 + hProbe * 0.03],
  ], 24);

  // Tapered probe root & main shaft ('steel')
  b.addLathe('steel', [
    [rShaft * 1.38, yP1 + hProbe * 0.03],
    [rShaft, yP2],
    [rShaft, yP3],
  ], 24);

  // Recessed static-pressure sensing port ring ('dark_metal')
  b.addLathe('dark_metal', [
    [rShaft, yP3],
    [rShaft * 0.84, yP3 + hProbe * 0.02],
    [rShaft * 0.84, yP4 - hProbe * 0.02],
    [rShaft, yP4],
  ], 24);

  // Forward high-temp sensing barrel & pointed pitot tip ('heat_metal')
  b.addLathe('heat_metal', [
    [rShaft, yP4],
    [rShaft * 0.94, yP5],
    [rShaft * 0.58, yP6],
    [rShaft * 0.20, yProbeBase + hProbe * 0.97],
    [0, yP7],
  ], 24);

  // 4 radial alpha/beta pressure-sensing port bosses around probe root ('steel')
  const bossR = clamp(rShaft * 0.24, 0.004, 0.016);
  const bossLen = clamp(rShaft * 0.48, 0.006, 0.026);
  b.addBoltRing('steel', rShaft, (yP2 + yP3) * 0.5, 4, bossR, bossLen, PI * 0.25, 1);

  return b.build();
}

export const parts = {
  cfrp,
  cfrpA,
  noseC,
};
