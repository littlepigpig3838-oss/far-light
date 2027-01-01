// 渡鳥工坊 (Duniao Workshop) — Original Aerospace Parts
// Primary: paint_a (off-white enamel), Secondary: paint_b (indigo enamel)
// Signature: exposed springs & ratchets, grooved pulleys, cable reels, chamfered machined hardware

const TAU = Math.PI * 2;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z);
  return l > 1e-10 ? [x / l, y / l, z / l] : [0, 1, 0];
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

const ID = {
  ox: 0, oy: 0, oz: 0,
  xx: 1, xy: 0, xz: 0,
  yx: 0, yy: 1, yz: 0,
  zx: 0, zy: 0, zz: 1,
};

function frameAt(ox, oy, oz) {
  return { ox, oy, oz, xx: 1, xy: 0, xz: 0, yx: 0, yy: 1, yz: 0, zx: 0, zy: 0, zz: 1 };
}

function frameRotX(ox, oy, oz, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return { ox, oy, oz, xx: 1, xy: 0, xz: 0, yx: 0, yy: c, yz: s, zx: 0, zy: -s, zz: c };
}

function frameRotY(ox, oy, oz, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return { ox, oy, oz, xx: c, xy: 0, xz: -s, yx: 0, yy: 1, yz: 0, zx: s, zy: 0, zz: c };
}

function frameRotZ(ox, oy, oz, a) {
  const c = Math.cos(a), s = Math.sin(a);
  return { ox, oy, oz, xx: c, xy: s, xz: 0, yx: -s, yy: c, yz: 0, zx: 0, zy: 0, zz: 1 };
}

function compose(p, c) {
  return {
    ox: p.ox + c.ox * p.xx + c.oy * p.yx + c.oz * p.zx,
    oy: p.oy + c.ox * p.xy + c.oy * p.yy + c.oz * p.zy,
    oz: p.oz + c.ox * p.xz + c.oy * p.yz + c.oz * p.zz,
    xx: c.xx * p.xx + c.xy * p.yx + c.xz * p.zx,
    xy: c.xx * p.xy + c.xy * p.yy + c.xz * p.zy,
    xz: c.xx * p.xz + c.xy * p.yz + c.xz * p.zz,
    yx: c.yx * p.xx + c.yy * p.yx + c.yz * p.zx,
    yy: c.yx * p.xy + c.yy * p.yy + c.yz * p.zy,
    yz: c.yx * p.xz + c.yy * p.yz + c.yz * p.zz,
    zx: c.zx * p.xx + c.zy * p.yx + c.zz * p.zx,
    zy: c.zx * p.xy + c.zy * p.yy + c.zz * p.zy,
    zz: c.zx * p.xz + c.zy * p.yz + c.zz * p.zz,
  };
}

function frameAxisY(ax, ay, az, bx, by, bz) {
  const dx = bx - ax, dy = by - ay, dz = bz - az;
  const len = Math.hypot(dx, dy, dz);
  const [yx, yy, yz] = len > 1e-10 ? [dx / len, dy / len, dz / len] : [0, 1, 0];
  const [rx, ry, rz] = Math.abs(yz) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const [cx, cy, cz] = cross3(yx, yy, yz, rx, ry, rz);
  const [xx, xy, xz] = norm3(cx, cy, cz);
  const [zx, zy, zz] = cross3(xx, xy, xz, yx, yy, yz);
  return { frame: { ox: ax, oy: ay, oz: az, xx, xy, xz, yx, yy, yz, zx, zy, zz }, len };
}

function tfPt(f, x, y, z) {
  return [
    f.ox + x * f.xx + y * f.yx + z * f.zx,
    f.oy + x * f.xy + y * f.yy + z * f.zy,
    f.oz + x * f.xz + y * f.yz + z * f.zz,
  ];
}

function tfDir(f, x, y, z) {
  return [
    x * f.xx + y * f.yx + z * f.zx,
    x * f.xy + y * f.yy + z * f.zy,
    x * f.xz + y * f.yz + z * f.zz,
  ];
}

function createBuilder() {
  const buckets = Object.create(null);

  function bucket(mat) {
    let b = buckets[mat];
    if (!b) {
      b = { pos: [], norm: [], uv: [], idx: [] };
      buckets[mat] = b;
    }
    return b;
  }

  function pushV(b, p, n, u, v) {
    const i = b.pos.length / 3;
    b.pos.push(p[0], p[1], p[2]);
    b.norm.push(n[0], n[1], n[2]);
    b.uv.push(u, v);
    return i;
  }

  function uvBasis(nx, ny, nz) {
    const [rx, ry, rz] = Math.abs(ny) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const [ux, uy, uz] = norm3(...cross3(rx, ry, rz, nx, ny, nz));
    const [vx, vy, vz] = cross3(nx, ny, nz, ux, uy, uz);
    return [ux, uy, uz, vx, vy, vz];
  }

  function addOutwardTri(mat, f, p0, p1, p2, outHint) {
    const b = bucket(mat);
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    const c = cross3(e1x, e1y, e1z, e2x, e2y, e2z);
    const cl = Math.hypot(c[0], c[1], c[2]);
    if (cl < 1e-12) return;
    let nx = c[0] / cl, ny = c[1] / cl, nz = c[2] / cl;
    let a = p0, q = p1, r = p2;
    if (outHint && nx * outHint[0] + ny * outHint[1] + nz * outHint[2] < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      q = p2; r = p1;
    }
    const [ux, uy, uz, vx, vy, vz] = uvBasis(nx, ny, nz);
    const wn = tfDir(f, nx, ny, nz);
    const i0 = pushV(b, tfPt(f, a[0], a[1], a[2]), wn, a[0] * ux + a[1] * uy + a[2] * uz, a[0] * vx + a[1] * vy + a[2] * vz);
    const i1 = pushV(b, tfPt(f, q[0], q[1], q[2]), wn, q[0] * ux + q[1] * uy + q[2] * uz, q[0] * vx + q[1] * vy + q[2] * vz);
    const i2 = pushV(b, tfPt(f, r[0], r[1], r[2]), wn, r[0] * ux + r[1] * uy + r[2] * uz, r[0] * vx + r[1] * vy + r[2] * vz);
    b.idx.push(i0, i1, i2);
  }

  function addOutwardQuad(mat, f, p0, p1, p2, p3, outHint) {
    const b = bucket(mat);
    const e1x = p1[0] - p0[0], e1y = p1[1] - p0[1], e1z = p1[2] - p0[2];
    const e2x = p2[0] - p0[0], e2y = p2[1] - p0[1], e2z = p2[2] - p0[2];
    let c = cross3(e1x, e1y, e1z, e2x, e2y, e2z);
    let cl = Math.hypot(c[0], c[1], c[2]);
    if (cl < 1e-12) {
      const e3x = p3[0] - p0[0], e3y = p3[1] - p0[1], e3z = p3[2] - p0[2];
      c = cross3(e2x, e2y, e2z, e3x, e3y, e3z);
      cl = Math.hypot(c[0], c[1], c[2]);
      if (cl < 1e-12) return;
    }
    let nx = c[0] / cl, ny = c[1] / cl, nz = c[2] / cl;
    let pts = [p0, p1, p2, p3];
    if (outHint && nx * outHint[0] + ny * outHint[1] + nz * outHint[2] < 0) {
      nx = -nx; ny = -ny; nz = -nz;
      pts = [p0, p3, p2, p1];
    }
    const [ux, uy, uz, vx, vy, vz] = uvBasis(nx, ny, nz);
    const wn = tfDir(f, nx, ny, nz);
    const idx = [];
    for (let k = 0; k < 4; k++) {
      const p = pts[k];
      idx.push(pushV(b, tfPt(f, p[0], p[1], p[2]), wn, p[0] * ux + p[1] * uy + p[2] * uz, p[0] * vx + p[1] * vy + p[2] * vz));
    }
    b.idx.push(idx[0], idx[1], idx[2], idx[0], idx[2], idx[3]);
  }

  // Chamfered box centered at (cx, cy, cz) in local frame
  function addChamferBox(mat, f, sx, sy, sz, c = 0, cx = 0, cy = 0, cz = 0) {
    const lf = (cx || cy || cz) ? compose(f, frameAt(cx, cy, cz)) : f;
    const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
    const ch = Math.min(Math.max(0, c), hx * 0.85, hy * 0.85, hz * 0.85);
    if (ch <= 1e-6) {
      const P = (a, b, d) => [a * hx, b * hy, d * hz];
      addOutwardQuad(mat, lf, P(1, -1, -1), P(1, 1, -1), P(1, 1, 1), P(1, -1, 1), [1, 0, 0]);
      addOutwardQuad(mat, lf, P(-1, -1, -1), P(-1, -1, 1), P(-1, 1, 1), P(-1, 1, -1), [-1, 0, 0]);
      addOutwardQuad(mat, lf, P(-1, 1, -1), P(1, 1, -1), P(1, 1, 1), P(-1, 1, 1), [0, 1, 0]);
      addOutwardQuad(mat, lf, P(-1, -1, -1), P(-1, -1, 1), P(1, -1, 1), P(1, -1, -1), [0, -1, 0]);
      addOutwardQuad(mat, lf, P(-1, -1, 1), P(1, -1, 1), P(1, 1, 1), P(-1, 1, 1), [0, 0, 1]);
      addOutwardQuad(mat, lf, P(-1, -1, -1), P(-1, 1, -1), P(1, 1, -1), P(1, -1, -1), [0, 0, -1]);
      return;
    }
    const ix = hx - ch, iy = hy - ch, iz = hz - ch;
    const Px = (a, b, d) => [a * hx, b * iy, d * iz];
    const Py = (a, b, d) => [a * ix, b * hy, d * iz];
    const Pz = (a, b, d) => [a * ix, b * iy, d * hz];

    for (const s of [-1, 1]) {
      addOutwardQuad(mat, lf, Px(s, -1, -1), Px(s, 1, -1), Px(s, 1, 1), Px(s, -1, 1), [s, 0, 0]);
      addOutwardQuad(mat, lf, Py(-1, s, -1), Py(1, s, -1), Py(1, s, 1), Py(-1, s, 1), [0, s, 0]);
      addOutwardQuad(mat, lf, Pz(-1, -1, s), Pz(1, -1, s), Pz(1, 1, s), Pz(-1, 1, s), [0, 0, s]);
    }
    for (const sx_ of [-1, 1]) {
      for (const sy_ of [-1, 1]) {
        addOutwardQuad(mat, lf, Px(sx_, sy_, -1), Px(sx_, sy_, 1), Py(sx_, sy_, 1), Py(sx_, sy_, -1), [sx_, sy_, 0]);
      }
      for (const sz_ of [-1, 1]) {
        addOutwardQuad(mat, lf, Px(sx_, -1, sz_), Px(sx_, 1, sz_), Pz(sx_, 1, sz_), Pz(sx_, -1, sz_), [sx_, 0, sz_]);
      }
    }
    for (const sy_ of [-1, 1]) {
      for (const sz_ of [-1, 1]) {
        addOutwardQuad(mat, lf, Py(-1, sy_, sz_), Py(1, sy_, sz_), Pz(1, sy_, sz_), Pz(-1, sy_, sz_), [0, sy_, sz_]);
      }
    }
    for (const sx_ of [-1, 1]) {
      for (const sy_ of [-1, 1]) {
        for (const sz_ of [-1, 1]) {
          addOutwardTri(mat, lf, Px(sx_, sy_, sz_), Py(sx_, sy_, sz_), Pz(sx_, sy_, sz_), [sx_, sy_, sz_]);
        }
      }
    }
  }

  // Lathe around local Y axis. Profile [[r, y], ...] traced CCW in (r, y) half-plane
  function addLathe(mat, f, rawProfile, segs = 32, phiStart = 0, phiLen = TAU) {
    const b = bucket(mat);
    const pts = [];
    for (let i = 0; i < rawProfile.length; i++) {
      const p = rawProfile[i];
      if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1]) > 1e-7) {
        pts.push([Math.max(0, p[0]), p[1]]);
      }
    }
    if (pts.length < 2) return;
    const M = pts.length - 1;
    const segN = [];
    const segLen = [];
    const cumV = [0];
    for (let k = 0; k < M; k++) {
      const dr = pts[k + 1][0] - pts[k][0];
      const dy = pts[k + 1][1] - pts[k][1];
      const l = Math.hypot(dr, dy);
      segLen.push(l);
      cumV.push(cumV[k] + l);
      segN.push(l > 1e-10 ? [dy / l, -dr / l] : [1, 0]);
    }

    const smoothCos = 0.82;
    for (let k = 0; k < M; k++) {
      const r0 = pts[k][0], y0 = pts[k][1];
      const r1 = pts[k + 1][0], y1 = pts[k + 1][1];
      if (r0 < 1e-7 && r1 < 1e-7) continue;

      let n0r = segN[k][0], n0y = segN[k][1];
      if (k > 0 && segN[k - 1][0] * segN[k][0] + segN[k - 1][1] * segN[k][1] > smoothCos) {
        const sr = segN[k - 1][0] + segN[k][0], sy = segN[k - 1][1] + segN[k][1];
        const sl = Math.hypot(sr, sy);
        if (sl > 1e-10) { n0r = sr / sl; n0y = sy / sl; }
      }
      let n1r = segN[k][0], n1y = segN[k][1];
      if (k + 1 < M && segN[k][0] * segN[k + 1][0] + segN[k][1] * segN[k + 1][1] > smoothCos) {
        const sr = segN[k][0] + segN[k + 1][0], sy = segN[k][1] + segN[k + 1][1];
        const sl = Math.hypot(sr, sy);
        if (sl > 1e-10) { n1r = sr / sl; n1y = sy / sl; }
      }

      const isFlatCap = Math.abs(y1 - y0) < 1e-6;
      const rAvg = 0.5 * (r0 + r1);
      const v0 = cumV[k], v1 = cumV[k + 1];
      const row0 = [], row1 = [];

      for (let i = 0; i <= segs; i++) {
        const t = i / segs;
        const a = phiStart + t * phiLen;
        const ca = Math.cos(a), sa = Math.sin(a);
        const x0 = r0 * ca, z0 = r0 * sa;
        const x1 = r1 * ca, z1 = r1 * sa;

        const wn0 = (r0 < 1e-6 && Math.abs(n0r) < 0.08)
          ? tfDir(f, 0, n0y >= 0 ? 1 : -1, 0)
          : tfDir(f, n0r * ca, n0y, n0r * sa);
        const wn1 = (r1 < 1e-6 && Math.abs(n1r) < 0.08)
          ? tfDir(f, 0, n1y >= 0 ? 1 : -1, 0)
          : tfDir(f, n1r * ca, n1y, n1r * sa);

        const u0 = isFlatCap ? x0 : a * rAvg;
        const vv0 = isFlatCap ? z0 : v0;
        const u1 = isFlatCap ? x1 : a * rAvg;
        const vv1 = isFlatCap ? z1 : v1;

        row0.push(pushV(b, tfPt(f, x0, y0, z0), wn0, u0, vv0));
        row1.push(pushV(b, tfPt(f, x1, y1, z1), wn1, u1, vv1));
      }

      for (let i = 0; i < segs; i++) {
        if (r0 > 1e-7 && r1 > 1e-7) {
          b.idx.push(row0[i], row1[i], row1[i + 1], row0[i], row1[i + 1], row0[i + 1]);
        } else if (r0 <= 1e-7) {
          b.idx.push(row0[i], row1[i], row1[i + 1]);
        } else {
          b.idx.push(row0[i], row1[i + 1], row0[i + 1]);
        }
      }
    }
  }

  // Closed chamfered cylinder along local Y from y0 to y1
  function addCyl(mat, f, rBot, rTop, y0, y1, segs = 24, ch = 0, capBot = true, capTop = true) {
    const c = Math.min(ch, Math.abs(y1 - y0) * 0.35, rBot * 0.35, rTop * 0.35);
    const prof = [];
    if (capBot) prof.push([0, y0]);
    if (c > 1e-6) {
      prof.push([Math.max(1e-5, rBot - c), y0], [rBot, y0 + c]);
    } else {
      prof.push([rBot, y0]);
    }
    if (c > 1e-6) {
      prof.push([rTop, y1 - c], [Math.max(1e-5, rTop - c), y1]);
    } else {
      prof.push([rTop, y1]);
    }
    if (capTop) prof.push([0, y1]);
    addLathe(mat, f, prof, segs);
  }

  // Curved cylindrical shell sector (partial arc with solid wall thickness and end caps)
  function addShellArc(mat, f, rOut0, rOut1, rIn0, rIn1, y0, y1, segs, phiStart, phiLen) {
    const prof = [
      [rIn0, y0], [rOut0, y0], [rOut1, y1], [rIn1, y1], [rIn0, y0],
    ];
    addLathe(mat, f, prof, segs, phiStart, phiLen);
    // Cap start face (phiStart, outward -T_theta) and end face (phiStart + phiLen, outward +T_theta)
    const capAt = (phi, sign) => {
      const ca = Math.cos(phi), sa = Math.sin(phi);
      const out = [-sa * sign, 0, ca * sign];
      const p0 = [rIn0 * ca, y0, rIn0 * sa];
      const p1 = [rOut0 * ca, y0, rOut0 * sa];
      const p2 = [rOut1 * ca, y1, rOut1 * sa];
      const p3 = [rIn1 * ca, y1, rIn1 * sa];
      addOutwardQuad(mat, f, p0, p1, p2, p3, out);
    };
    capAt(phiStart, -1);
    capAt(phiStart + phiLen, 1);
  }

  // Strut / rod between two 3D points in local frame
  function addStrut(mat, f, ax, ay, az, bx, by, bz, r0, r1 = r0, segs = 12, cap = true) {
    const { frame, len } = frameAxisY(ax, ay, az, bx, by, bz);
    if (len < 1e-7) return;
    addCyl(mat, compose(f, frame), r0, r1, 0, len, segs, 0, cap, cap);
  }

  // Helical compression spring along local Y from y0 to y1
  function addHelix(mat, f, R, rWire, y0, y1, turns = 6, segsPerTurn = 12, rSegs = 6) {
    const b = bucket(mat);
    const steps = Math.max(8, Math.round(turns * segsPerTurn));
    const dy = y1 - y0;
    const omega = turns * TAU;
    const ringRows = [];
    let arcLen = 0;
    let px = R, py = y0, pz = 0;

    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const th = t * omega;
      const ct = Math.cos(th), st = Math.sin(th);
      const cx = R * ct, cy = y0 + t * dy, cz = R * st;
      if (i > 0) arcLen += Math.hypot(cx - px, cy - py, cz - pz);
      px = cx; py = cy; pz = cz;

      const [tx, ty, tz] = norm3(-R * omega * st, dy, R * omega * ct);
      const nx = ct, ny = 0, nz = st;
      const [bx, by, bz] = norm3(...cross3(tx, ty, tz, nx, ny, nz));
      const row = [];
      for (let j = 0; j <= rSegs; j++) {
        const ph = (j / rSegs) * TAU;
        const cp = Math.cos(ph), sp = Math.sin(ph);
        const snx = cp * nx + sp * bx;
        const sny = cp * ny + sp * by;
        const snz = cp * nz + sp * bz;
        const vx = cx + rWire * snx;
        const vy = cy + rWire * sny;
        const vz = cz + rWire * snz;
        row.push(pushV(b, tfPt(f, vx, vy, vz), tfDir(f, snx, sny, snz), ph * rWire, arcLen));
      }
      ringRows.push({ row, cx, cy, cz, tx, ty, tz, nx, ny, nz, bx, by, bz });
    }

    for (let i = 0; i < steps; i++) {
      const rA = ringRows[i].row, rB = ringRows[i + 1].row;
      for (let j = 0; j < rSegs; j++) {
        b.idx.push(rA[j], rA[j + 1], rB[j + 1], rA[j], rB[j + 1], rB[j]);
      }
    }

    // End caps
    const capEnd = (st, sign) => {
      const cen = [st.cx, st.cy, st.cz];
      const out = [st.tx * sign, st.ty * sign, st.tz * sign];
      for (let j = 0; j < rSegs; j++) {
        const p1a = (j / rSegs) * TAU, p2a = ((j + 1) / rSegs) * TAU;
        const p1 = [
          st.cx + rWire * (Math.cos(p1a) * st.nx + Math.sin(p1a) * st.bx),
          st.cy + rWire * (Math.cos(p1a) * st.ny + Math.sin(p1a) * st.by),
          st.cz + rWire * (Math.cos(p1a) * st.nz + Math.sin(p1a) * st.bz),
        ];
        const p2 = [
          st.cx + rWire * (Math.cos(p2a) * st.nx + Math.sin(p2a) * st.bx),
          st.cy + rWire * (Math.cos(p2a) * st.ny + Math.sin(p2a) * st.by),
          st.cz + rWire * (Math.cos(p2a) * st.nz + Math.sin(p2a) * st.bz),
        ];
        addOutwardTri(mat, f, cen, p1, p2, out);
      }
    };
    capEnd(ringRows[0], -1);
    capEnd(ringRows[steps], 1);
  }

  // Parallel-transport tube along 3D polyline pts = [[x,y,z], ...]
  function addTube(mat, f, rawPts, radius, rSegs = 8, capEnds = true) {
    const b = bucket(mat);
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      const p = rawPts[i];
      if (!pts.length || Math.hypot(p[0] - pts[pts.length - 1][0], p[1] - pts[pts.length - 1][1], p[2] - pts[pts.length - 1][2]) > 1e-6) {
        pts.push(p);
      }
    }
    const n = pts.length;
    if (n < 2) return;

    const tangs = [];
    for (let i = 0; i < n; i++) {
      const p0 = pts[Math.max(0, i - 1)];
      const p1 = pts[Math.min(n - 1, i + 1)];
      tangs.push(norm3(p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]));
    }

    const ns = [], bs = [];
    const t0 = tangs[0];
    const ref = Math.abs(t0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    ns.push(norm3(...cross3(ref[0], ref[1], ref[2], t0[0], t0[1], t0[2])));
    bs.push(norm3(...cross3(t0[0], t0[1], t0[2], ns[0][0], ns[0][1], ns[0][2])));

    for (let i = 1; i < n; i++) {
      const ti = tangs[i], pn = ns[i - 1];
      const d = pn[0] * ti[0] + pn[1] * ti[1] + pn[2] * ti[2];
      const px = pn[0] - d * ti[0], py = pn[1] - d * ti[1], pz = pn[2] - d * ti[2];
      const pl = Math.hypot(px, py, pz);
      const ni = pl > 1e-6 ? [px / pl, py / pl, pz / pl] : pn;
      ns.push(ni);
      bs.push(norm3(...cross3(ti[0], ti[1], ti[2], ni[0], ni[1], ni[2])));
    }

    const rows = [];
    let arcLen = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) arcLen += Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1], pts[i][2] - pts[i - 1][2]);
      const p = pts[i], ni = ns[i], bi = bs[i];
      const row = [];
      for (let j = 0; j <= rSegs; j++) {
        const ph = (j / rSegs) * TAU;
        const cp = Math.cos(ph), sp = Math.sin(ph);
        const snx = cp * ni[0] + sp * bi[0];
        const sny = cp * ni[1] + sp * bi[1];
        const snz = cp * ni[2] + sp * bi[2];
        row.push(pushV(
          b,
          tfPt(f, p[0] + radius * snx, p[1] + radius * sny, p[2] + radius * snz),
          tfDir(f, snx, sny, snz),
          ph * radius,
          arcLen,
        ));
      }
      rows.push(row);
    }

    for (let i = 0; i < n - 1; i++) {
      const rA = rows[i], rB = rows[i + 1];
      for (let j = 0; j < rSegs; j++) {
        b.idx.push(rA[j], rA[j + 1], rB[j + 1], rA[j], rB[j + 1], rB[j]);
      }
    }

    if (capEnds) {
      const cap = (idx, sign) => {
        const p = pts[idx], ni = ns[idx], bi = bs[idx], ti = tangs[idx];
        const out = [ti[0] * sign, ti[1] * sign, ti[2] * sign];
        for (let j = 0; j < rSegs; j++) {
          const a1 = (j / rSegs) * TAU, a2 = ((j + 1) / rSegs) * TAU;
          const q1 = [p[0] + radius * (Math.cos(a1) * ni[0] + Math.sin(a1) * bi[0]), p[1] + radius * (Math.cos(a1) * ni[1] + Math.sin(a1) * bi[1]), p[2] + radius * (Math.cos(a1) * ni[2] + Math.sin(a1) * bi[2])];
          const q2 = [p[0] + radius * (Math.cos(a2) * ni[0] + Math.sin(a2) * bi[0]), p[1] + radius * (Math.cos(a2) * ni[1] + Math.sin(a2) * bi[1]), p[2] + radius * (Math.cos(a2) * ni[2] + Math.sin(a2) * bi[2])];
          addOutwardTri(mat, f, p, q1, q2, out);
        }
      };
      cap(0, -1);
      cap(n - 1, 1);
    }
  }

  // Spur gear or sawtooth ratchet wheel centered at local origin, axis along Y
  function addGear(mat, f, rRoot, rTip, rBore, y0, y1, teeth = 14, isRatchet = false) {
    const outer = [];
    const inner = [];
    const dTh = TAU / teeth;
    for (let k = 0; k < teeth; k++) {
      const a0 = k * dTh;
      const spec = isRatchet
        ? [[a0, rRoot], [a0 + 0.09 * dTh, rTip], [a0 + 0.86 * dTh, rRoot]]
        : [[a0, rRoot], [a0 + 0.17 * dTh, rTip], [a0 + 0.49 * dTh, rTip], [a0 + 0.66 * dTh, rRoot]];
      for (const [a, r] of spec) {
        const ca = Math.cos(a), sa = Math.sin(a);
        outer.push([r * ca, r * sa]);
        if (rBore > 1e-5) inner.push([rBore * ca, rBore * sa]);
      }
    }
    const N = outer.length;
    for (let i = 0; i < N; i++) {
      const j = (i + 1) % N;
      const o0 = outer[i], o1 = outer[j];
      const outSide = [o1[1] - o0[1], 0, -(o1[0] - o0[0])];
      addOutwardQuad(mat, f, [o0[0], y0, o0[1]], [o0[0], y1, o0[1]], [o1[0], y1, o1[1]], [o1[0], y0, o1[1]], outSide);
      if (rBore > 1e-5) {
        const in0 = inner[i], in1 = inner[j];
        addOutwardQuad(mat, f, [in0[0], y1, in0[1]], [o0[0], y1, o0[1]], [o1[0], y1, o1[1]], [in1[0], y1, in1[1]], [0, 1, 0]);
        addOutwardQuad(mat, f, [in0[0], y0, in0[1]], [in1[0], y0, in1[1]], [o1[0], y0, o1[1]], [o0[0], y0, o0[1]], [0, -1, 0]);
        const inHint = [-(in0[0] + in1[0]), 0, -(in0[1] + in1[1])];
        addOutwardQuad(mat, f, [in0[0], y0, in0[1]], [in1[0], y0, in1[1]], [in1[0], y1, in1[1]], [in0[0], y1, in0[1]], inHint);
      } else {
        addOutwardTri(mat, f, [0, y1, 0], [o0[0], y1, o0[1]], [o1[0], y1, o1[1]], [0, 1, 0]);
        addOutwardTri(mat, f, [0, y0, 0], [o1[0], y0, o1[1]], [o0[0], y0, o0[1]], [0, -1, 0]);
      }
    }
  }

  // Grooved pulley wheel (axis along local Y) + axle pin
  function addPulley(matWheel, matAxle, f, rOuter, rGroove, width, segs = 18) {
    const hw = width * 0.5;
    const lip = width * 0.16;
    const ch = Math.min(width * 0.08, (rOuter - rGroove) * 0.25);
    const prof = [
      [0, -hw],
      [rOuter - ch, -hw],
      [rOuter, -hw + ch],
      [rOuter, -hw + lip],
      [rGroove, -hw + lip * 2.2],
      [rGroove, hw - lip * 2.2],
      [rOuter, hw - lip],
      [rOuter, hw - ch],
      [rOuter - ch, hw],
      [0, hw],
    ];
    addLathe(matWheel, f, prof, segs);
    if (matAxle) {
      addCyl(matAxle, f, rGroove * 0.38, rGroove * 0.38, -hw * 1.35, hw * 1.35, 10, rGroove * 0.08);
    }
  }

  // Compact chamfered hex bolt along local +Y (base at y=0, head extends to y=hHead)
  function addBolt(mat, f, rHead, hHead) {
    const ch = Math.min(rHead * 0.28, hHead * 0.35);
    const prof = [
      [rHead, 0],
      [rHead, hHead - ch],
      [rHead - ch, hHead],
      [0, hHead],
    ];
    addLathe(mat, f, prof, 6);
  }

  // Extrude 2D polygon [[x, y], ...] along local Z from z0 to z1
  function addExtrudeZ(mat, f, rawPts, z0, z1) {
    const n = rawPts.length;
    if (n < 3) return;
    let area = 0, cx = 0, cy = 0;
    for (let i = 0; i < n; i++) {
      const a = rawPts[i], q = rawPts[(i + 1) % n];
      area += a[0] * q[1] - q[0] * a[1];
      cx += a[0]; cy += a[1];
    }
    const pts = area < 0 ? rawPts.slice().reverse() : rawPts;
    cx /= n; cy /= n;
    for (let i = 0; i < n; i++) {
      const a = pts[i], q = pts[(i + 1) % n];
      addOutwardTri(mat, f, [cx, cy, z1], [a[0], a[1], z1], [q[0], q[1], z1], [0, 0, 1]);
      addOutwardTri(mat, f, [cx, cy, z0], [q[0], q[1], z0], [a[0], a[1], z0], [0, 0, -1]);
      const out = [q[1] - a[1], -(q[0] - a[0]), 0];
      addOutwardQuad(mat, f, [a[0], a[1], z0], [q[0], q[1], z0], [q[0], q[1], z1], [a[0], a[1], z1], out);
    }
  }

  // Build final THREE.Group with one shared MeshStandardMaterial and one merged Mesh per material name
  function build(T) {
    const group = new T.Group();
    const names = Object.keys(buckets);
    for (let i = 0; i < names.length; i++) {
      const name = names[i];
      const b = buckets[name];
      if (!b.idx.length) continue;
      const geom = new T.BufferGeometry();
      geom.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geom.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3));
      geom.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geom.setIndex(b.idx);
      const mat = new T.MeshStandardMaterial({ name });
      const mesh = new T.Mesh(geom, mat);
      mesh.name = name;
      group.add(mesh);
    }
    return group;
  }

  return {
    addOutwardTri,
    addOutwardQuad,
    addChamferBox,
    addLathe,
    addCyl,
    addShellArc,
    addStrut,
    addHelix,
    addTube,
    addGear,
    addPulley,
    addBolt,
    addExtrudeZ,
    build,
  };
}

// Helper: cubic Bezier sample points
function bezierPts(p0, p1, p2, p3, steps) {
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([
      u * u * u * p0[0] + 3 * u * u * t * p1[0] + 3 * u * t * t * p2[0] + t * t * t * p3[0],
      u * u * u * p0[1] + 3 * u * u * t * p1[1] + 3 * u * t * t * p2[1] + t * t * t * p3[1],
      u * u * u * p0[2] + 3 * u * u * t * p1[2] + 3 * u * t * t * p2[2] + t * t * t * p3[2],
    ]);
  }
  return out;
}

// ============================================================================
// 1. eject — 彈射投放架 (Side Ejector Rack)
// Side part: y in [0, h=0.5], width ~0.24 (x in [-0.12, 0.12]), z in [0, depth=0.14]
// Outer z=depth is a flat clamping frame; two compression springs & guide rods clearly visible
// ============================================================================
function eject(T, d = {}) {
  const h = d?.h ?? 0.5;
  const depth = d?.depth ?? 0.14;
  const w = 0.24;
  const hw = w * 0.5;
  const b = createBuilder();

  // 1) Mounting backplate flush at z = 0 (thickness 0.016)
  const bpT = Math.min(0.016, depth * 0.14);
  b.addChamferBox('paint_a', ID, w, h, bpT, 0.004, 0, h * 0.5, bpT * 0.5);
  // Indigo corner mounting ears & recessed center web
  b.addChamferBox('dark_metal', ID, w * 0.68, h * 0.84, 0.006, 0.002, 0, h * 0.5, bpT + 0.003);
  for (const sy of [0.09 * h, 0.91 * h]) {
    b.addChamferBox('paint_b', ID, w * 0.96, 0.044, 0.012, 0.003, 0, sy, bpT + 0.006);
  }
  // 6 mounting bolts along the backplate perimeter
  const boltF = frameRotX(0, 0, 0, Math.PI * 0.5);
  for (const sx of [-hw + 0.018, hw - 0.018]) {
    for (const sy of [0.08 * h, 0.5 * h, 0.92 * h]) {
      b.addBolt('steel', compose(frameAt(sx, sy, bpT), boltF), 0.007, 0.006);
    }
  }

  // 2) Open outer flat clamping frame at z = depth (thickness 0.018 -> z in [depth-0.018, depth])
  const frT = Math.min(0.018, depth * 0.15);
  const frZ = depth - frT * 0.5;
  const barW = 0.028;
  const barH = 0.044;
  // Top & bottom outer frame bars (flush at y=0, y=h, z=depth)
  b.addChamferBox('paint_a', ID, w, barH, frT, 0.003, 0, barH * 0.5, frZ);
  b.addChamferBox('paint_a', ID, w, barH, frT, 0.003, 0, h - barH * 0.5, frZ);
  // Left & right vertical clamping rails (flush at x=+-hw, z=depth)
  b.addChamferBox('paint_a', ID, barW, h - barH * 1.8, frT, 0.003, -hw + barW * 0.5, h * 0.5, frZ);
  b.addChamferBox('paint_a', ID, barW, h - barH * 1.8, frT, 0.003, hw - barW * 0.5, h * 0.5, frZ);
  // Indigo machined corner clamp shoes + flush rubber payload contact pads at z = depth
  for (const sx of [-1, 1]) {
    for (const sy of [0.055 * h, 0.945 * h]) {
      b.addChamferBox('paint_b', ID, 0.044, 0.036, 0.012, 0.0025, sx * (hw - 0.026), sy, depth - 0.012);
      b.addChamferBox('rubber', ID, 0.032, 0.024, 0.004, 0.001, sx * (hw - 0.026), sy, depth - 0.002);
    }
  }
  // 4 frame tie bolts on inner lips
  for (const sx of [-hw + barW * 0.5, hw - barW * 0.5]) {
    for (const sy of [0.25 * h, 0.75 * h]) {
      b.addBolt('steel', compose(frameAt(sx, sy, depth - frT), frameRotX(0, 0, 0, -Math.PI * 0.5)), 0.006, 0.005);
    }
  }

  // 3) Side structural cheek guide rails (open window profile leaving springs fully visible)
  const midZ = 0.5 * (bpT + (depth - frT));
  const spanZ = depth - frT - bpT;
  for (const sx of [-1, 1]) {
    // Upper & lower machined guide tracks
    for (const sy of [0.06 * h, 0.94 * h]) {
      b.addChamferBox('dark_metal', ID, 0.016, 0.028, spanZ + 0.004, 0.0025, sx * (hw - 0.016), sy, midZ);
    }
    // Thin chamfered diagonal tie struts on outer flanks (keep mid-bay wide open)
    b.addStrut('bare_alu', ID, sx * (hw - 0.018), 0.08 * h, bpT + 0.008, sx * (hw - 0.018), 0.22 * h, depth - frT - 0.004, 0.0055, 0.0055, 8);
    b.addStrut('bare_alu', ID, sx * (hw - 0.018), 0.92 * h, bpT + 0.008, sx * (hw - 0.018), 0.78 * h, depth - frT - 0.004, 0.0055, 0.0055, 8);
  }

  // 4) Two large exposed compression springs & telescoping steel guide rods (along Z)
  const springYs = [0.25 * h, 0.75 * h];
  const zSpring0 = bpT + 0.006;
  const zSpring1 = depth - frT - 0.002;
  const springLen = zSpring1 - zSpring0;
  const zAxisF = frameRotX(0, 0, 0, Math.PI * 0.5); // local +Y maps to world +Z

  for (const sy of springYs) {
    // Recessed spring-load crossbar on the clamping frame (behind z=depth)
    b.addChamferBox('bare_alu', ID, w - barW * 1.4, 0.036, 0.012, 0.0025, 0, sy, depth - frT + 0.004);
    const fSp = compose(frameAt(0, sy, zSpring0), zAxisF);
    // Base machined guide bushing & spring seat cup
    b.addLathe('bare_alu', fSp, [
      [0, 0], [0.044, 0], [0.044, 0.010], [0.039, 0.013],
      [0.023, 0.013], [0.023, 0.034], [0.019, 0.038], [0.015, 0.038], [0, 0.038],
    ], 22);
    // Outer spring seat collar at clamping frame
    b.addLathe('dark_metal', fSp, [
      [0, springLen - 0.012], [0.040, springLen - 0.012], [0.044, springLen - 0.009],
      [0.044, springLen], [0, springLen],
    ], 22);
    // Central polished steel guide rod spanning entire bay
    b.addCyl('steel', fSp, 0.0145, 0.0145, 0.004, springLen + 0.004, 20, 0.002);
    // Exposed coiled steel compression spring (6.5 turns, R=0.033, wire=0.0052)
    b.addHelix('steel', fSp, 0.033, 0.0052, 0.010, springLen - 0.008, 6.5, 14, 6);
  }

  // 5) Central Duniao signature ratchet-and-pawl release mechanism + guide pulleys & trigger cable
  const cy = h * 0.5;
  // Machined clevis mount on backplate
  b.addChamferBox('dark_metal', ID, 0.094, 0.068, 0.038, 0.004, 0, cy, bpT + 0.022);
  b.addChamferBox('paint_b', ID, 0.056, 0.044, 0.024, 0.003, -0.042, cy, bpT + 0.034);
  // Ratchet wheel (axis along X so sawteeth show clearly from front & side)
  const ratchF = compose(frameAt(0.010, cy, bpT + 0.044), frameRotZ(0, 0, 0, -Math.PI * 0.5));
  b.addGear('steel', ratchF, 0.020, 0.029, 0.007, -0.010, 0.010, 14, true);
  b.addCyl('bare_alu', ratchF, 0.007, 0.007, -0.028, 0.028, 12, 0.0015);
  // Locking pawl & tiny pawl coil spring
  b.addChamferBox('bare_alu', compose(frameAt(0.010, cy + 0.030, bpT + 0.044), frameRotX(0, 0, 0, -0.35)), 0.012, 0.010, 0.038, 0.002);
  b.addHelix('steel', compose(frameAt(0.010, cy + 0.034, bpT + 0.022), zAxisF), 0.006, 0.0016, 0, 0.022, 4, 8, 5);
  // Two small grooved guide pulleys & steel trigger cables linking central release drum to top/bottom frame hooks
  for (const sgn of [-1, 1]) {
    const py = cy + sgn * 0.088;
    const pulF = compose(frameAt(0.064, py, bpT + 0.040), frameRotZ(0, 0, 0, Math.PI * 0.5));
    b.addPulley('bare_alu', 'steel', pulF, 0.016, 0.011, 0.012, 16);
    b.addChamferBox('dark_metal', ID, 0.022, 0.020, 0.024, 0.002, 0.064, py, bpT + 0.024);
    b.addTube('cable', ID, [
      [0.022, cy + sgn * 0.018, bpT + 0.046],
      [0.064, py - sgn * 0.008, bpT + 0.042],
      [0.064, py + sgn * 0.012, bpT + 0.048],
      [0.072, cy + sgn * (0.43 * h), depth - frT],
    ], 0.0026, 6);
  }

  return b.build(T);
}

// ============================================================================
// 2. winch — 吊索絞盤 (Cylindrical Interstage Winch)
// Interstage: y in [0, h=0.4], bottom radius r0, top radius r1 (varies 0.25..2.25)
// Side windows reveal wound steel cable reel, gears & ratchet, and brake drum; flat top/bottom
// ============================================================================
function winch(T, d = {}, r0 = 0.6, r1 = r0) {
  const h = d?.h ?? 0.4;
  const R0 = r0 ?? 0.6;
  const R1 = r1 ?? R0;
  const rMin = Math.min(R0, R1);
  const rMid = 0.5 * (R0 + R1);
  const b = createBuilder();

  const flH = Math.min(0.048, h * 0.13);
  const ch = Math.min(0.008, rMin * 0.03);
  const tWall = clamp(rMin * 0.075, 0.024, 0.14);
  const rShell = (y) => lerp(R0, R1, y / h);

  // 1) Flat bottom flange & deck (y = 0 .. flH) and flat top flange & deck (y = h-flH .. h)
  const r0Top = rShell(flH);
  const r1Bot = rShell(h - flH);
  b.addLathe('paint_a', ID, [
    [0, 0], [R0, 0], [R0, flH * 0.55], [r0Top, flH], [0, flH],
  ], 48);
  b.addLathe('paint_a', ID, [
    [0, h - flH], [r1Bot, h - flH], [R1, h - flH * 0.55], [R1, h], [0, h],
  ], 48);

  // Indigo accent trim bands on top & bottom shoulders
  b.addLathe('paint_b', ID, [
    [r0Top - 0.006, flH], [r0Top - 0.002, flH + 0.012], [r0Top - tWall * 0.85, flH + 0.012], [r0Top - tWall * 0.85, flH],
  ], 48);
  b.addLathe('paint_b', ID, [
    [r1Bot - tWall * 0.85, h - flH], [r1Bot - tWall * 0.85, h - flH - 0.012], [r1Bot - 0.002, h - flH - 0.012], [r1Bot - 0.006, h - flH],
  ], 48);

  // Perimeter flange bolts (scaled with circumference, capped so tri count stays well within 2k..10k)
  const nBolts = clamp(Math.round(rMid * 16), 8, 18);
  const rBolt = clamp(rMin * 0.018, 0.007, 0.018);
  for (let i = 0; i < nBolts; i++) {
    const a = (i / nBolts) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const rb0 = r0Top - tWall * 0.42;
    const rb1 = r1Bot - tWall * 0.42;
    b.addBolt('steel', frameAt(rb0 * ca, flH + 0.011, rb0 * sa), rBolt, rBolt * 0.85);
    b.addBolt('steel', compose(frameAt(rb1 * ca, h - flH - 0.011, rb1 * sa), frameRotX(0, 0, 0, Math.PI)), rBolt, rBolt * 0.85);
  }

  // 2) Two curved structural side shells on +X and -X (leaving wide open windows on +Z and -Z)
  const winHalf = 0.88; // ~50 deg half-opening on +Z and -Z -> wide clear viewing windows
  const shellLen = Math.PI - 2 * winHalf;
  const yS0 = flH + 0.010, yS1 = h - flH - 0.010;
  const rOut0 = rShell(yS0), rOut1 = rShell(yS1);
  const rIn0 = Math.max(0.05, rOut0 - tWall), rIn1 = Math.max(0.05, rOut1 - tWall);

  // +X shell centered at angle 0, -X shell centered at angle PI
  b.addShellArc('paint_a', ID, rOut0, rOut1, rIn0, rIn1, yS0, yS1, 14, -shellLen * 0.5, shellLen);
  b.addShellArc('paint_a', ID, rOut0, rOut1, rIn0, rIn1, yS0, yS1, 14, Math.PI - shellLen * 0.5, shellLen);

  // Chamfered window framing columns & indigo side panels on the solid flanks
  const colAngs = [-shellLen * 0.5, shellLen * 0.5, Math.PI - shellLen * 0.5, Math.PI + shellLen * 0.5];
  for (const ang of colAngs) {
    const rm = 0.5 * (rOut0 + rOut1) - tWall * 0.5;
    const cf = compose(frameRotY(0, 0, 0, -ang), frameAt(rm, h * 0.5, 0));
    b.addChamferBox('dark_metal', cf, tWall * 0.90, yS1 - yS0, Math.max(0.022, rMin * 0.055), ch * 0.6);
  }
  for (const side of [-1, 1]) {
    const rm = 0.5 * (rOut0 + rOut1) - tWall * 0.34;
    const cf = frameAt(side * rm, h * 0.5, 0);
    b.addChamferBox('paint_b', cf, tWall * 0.46, (yS1 - yS0) * 0.62, Math.max(0.05, rMin * 0.22), ch);
  }

  // 3) Internal Winch Mechanism (positioned cleanly behind +Z window for any r0/r1 from 0.25 to 2.25)
  const rAvail = Math.max(0.14, rMin - tWall - 0.015);
  const bayH = yS1 - yS0;
  const yMid = h * 0.5;
  const halfSpan = Math.min(rAvail * 0.76, 0.54);
  const rDrumFlange = Math.min(bayH * 0.44, rAvail * 0.48, 0.132);
  const zWinch = rAvail > 0.65
    ? Math.min(rAvail - rDrumFlange - 0.10, Math.sqrt(Math.max(0, (rAvail - 0.12) * (rAvail - 0.12) - halfSpan * halfSpan)) - 0.04)
    : 0;

  // Inner structural spine/bulkhead behind the winch when radius is large so interior looks engineered
  if (rAvail > 0.55) {
    b.addCyl('dark_metal', ID, rAvail * 0.34, rAvail * 0.34, flH, h - flH, 24, 0.006, false, false);
  }

  // Main horizontal winch shaft (along local X at y=yMid, z=zWinch)
  const shaftF = compose(frameAt(0, yMid, zWinch), frameRotZ(0, 0, 0, -Math.PI * 0.5)); // local +Y -> world +X
  b.addCyl('steel', shaftF, rDrumFlange * 0.19, rDrumFlange * 0.19, -halfSpan, halfSpan, 16, 0.002);

  // Two chamfered bearing pillow blocks anchored firmly to bottom deck (y=flH)
  const pbH = (yMid - flH) + rDrumFlange * 0.34;
  for (const xPb of [-halfSpan * 0.90, halfSpan * 0.90]) {
    b.addChamferBox('bare_alu', ID, Math.max(0.022, halfSpan * 0.11), pbH, rDrumFlange * 0.66, 0.004, xPb, flH + pbH * 0.5, zWinch);
    b.addChamferBox('dark_metal', ID, Math.max(0.032, halfSpan * 0.15), 0.016, rDrumFlange * 0.96, 0.003, xPb, flH + 0.008, zWinch);
  }

  // Central Cable Take-up Reel (收線盤) spanning x in [-0.36*halfSpan, +0.34*halfSpan]
  const drumX0 = -halfSpan * 0.36;
  const drumX1 = halfSpan * 0.32;
  const drumLen = drumX1 - drumX0;
  const flT = Math.max(0.012, drumLen * 0.085);
  const rCore = rDrumFlange * 0.74;
  // Left & right machined indigo reel flanges
  b.addCyl('paint_b', shaftF, rDrumFlange, rDrumFlange, drumX0, drumX0 + flT, 28, 0.003);
  b.addCyl('paint_b', shaftF, rDrumFlange, rDrumFlange, drumX1 - flT, drumX1, 28, 0.003);
  // Wound steel wire rope turns on the drum (ribbed lathe profile for crisp individual cable coils!)
  const nCoils = 10;
  const coilProf = [];
  const cx0 = drumX0 + flT, cx1 = drumX1 - flT;
  const pitch = (cx1 - cx0) / nCoils;
  const rCable = Math.min(pitch * 0.46, rDrumFlange * 0.085);
  for (let i = 0; i < nCoils; i++) {
    const xa = cx0 + i * pitch;
    const xm = xa + pitch * 0.5;
    const xb = xa + pitch;
    coilProf.push([rCore - rCable * 0.42, xa], [rCore + rCable * 0.72, xm], [rCore - rCable * 0.42, xb]);
  }
  b.addLathe('steel', shaftF, coilProf, 24);

  // Grooved guide pulley / fairlead roller & taut steel wire rope emerging toward +Z window lip
  const zFair = Math.min(zWinch + rDrumFlange + 0.055, rAvail - 0.025);
  const yFair = flH + 0.048;
  const fairF = compose(frameAt(0, yFair, zFair), frameRotZ(0, 0, 0, -Math.PI * 0.5));
  b.addPulley('bare_alu', 'steel', fairF, 0.028, 0.020, Math.min(drumLen * 0.45, 0.085), 18);
  // Fairlead mounting clevis anchored to bottom deck
  for (const sgn of [-1, 1]) {
    b.addChamferBox('dark_metal', ID, 0.012, 0.052, 0.044, 0.002, sgn * (Math.min(drumLen * 0.225, 0.0425) + 0.008), flH + 0.026, zFair);
  }
  b.addTube('steel', ID, [
    [0, yMid - rCore * 0.92, zWinch + rCore * 0.35],
    [0, yFair + 0.021, zFair - 0.006],
    [0, yFair + 0.012, zFair + 0.018],
    [0, flH + 0.008, zFair + 0.024],
  ], Math.max(0.004, rCable * 0.85), 8);

  // Left side (-X): Spur Gear Train + Ratchet Lock + Electric Drive Motor
  const xGear = -halfSpan * 0.56;
  const rGearTip = rDrumFlange * 0.94;
  b.addGear('dark_metal', shaftF, rGearTip * 0.82, rGearTip, rDrumFlange * 0.20, xGear - 0.014, xGear + 0.014, 18, false);
  // Meshing pinion gear & drive motor tucked slightly behind/below shaft
  const rPinTip = rDrumFlange * 0.44;
  const meshDist = rGearTip * 0.91 + rPinTip * 0.88;
  const angM = -0.58; // rear-lower quadrant
  const yMot = yMid + Math.sin(angM) * meshDist;
  const zMot = zWinch - Math.cos(angM) * meshDist;
  if (Math.hypot(xGear, zMot) + rPinTip < rAvail && yMot - rPinTip > flH) {
    const pinF = compose(frameAt(0, yMot, zMot), frameRotZ(0, 0, 0, -Math.PI * 0.5));
    b.addGear('steel', pinF, rPinTip * 0.76, rPinTip, 0, xGear - 0.015, xGear + 0.015, 10, false);
    b.addCyl('paint_b', pinF, rPinTip * 0.96, rPinTip * 0.96, xGear + 0.018, xGear + Math.min(0.11, halfSpan * 0.34), 18, 0.004);
    b.addCyl('dark_metal', pinF, rPinTip * 0.78, rPinTip * 0.78, xGear - 0.036, xGear - 0.016, 16, 0.003);
    // Motor cradle anchored to bottom deck
    b.addChamferBox('dark_metal', ID, 0.055, yMot - flH, rPinTip * 1.1, 0.003, xGear + 0.048, flH + (yMot - flH) * 0.5, zMot);
  }
  // Exposed sawtooth ratchet wheel & spring-loaded locking pawl on -X drum shoulder
  const xRatch = -halfSpan * 0.73;
  b.addGear('steel', shaftF, rDrumFlange * 0.62, rDrumFlange * 0.80, rDrumFlange * 0.20, xRatch - 0.009, xRatch + 0.009, 14, true);
  // Pawl arm & exposed pawl return spring
  const yPawlSp0 = Math.min(yMid + rDrumFlange * 0.80, yS1 - 0.024);
  const pawlSpLen = Math.max(0.018, yS1 - yPawlSp0 - 0.004);
  b.addChamferBox('bare_alu', compose(frameAt(xRatch, yPawlSp0 - 0.002, zWinch + rDrumFlange * 0.16), frameRotX(0, 0, 0, 0.22)), 0.014, 0.014, rDrumFlange * 0.76, 0.002);
  b.addHelix('steel', frameAt(xRatch, yPawlSp0, zWinch + rDrumFlange * 0.42), 0.009, 0.0024, 0, pawlSpLen, 4, 9, 5);

  // Right side (+X): Ventilated Brake Drum + Band Caliper + Exposed Tension Spring
  const xBrake = halfSpan * 0.59;
  const rBrake = rDrumFlange * 0.84;
  const brW = Math.max(0.038, halfSpan * 0.22);
  b.addLathe('heat_metal', shaftF, [
    [rDrumFlange * 0.20, xBrake - brW * 0.5],
    [rBrake, xBrake - brW * 0.5],
    [rBrake, xBrake + brW * 0.5],
    [rBrake * 0.86, xBrake + brW * 0.5],
    [rBrake * 0.86, xBrake - brW * 0.35],
    [rDrumFlange * 0.20, xBrake - brW * 0.35],
  ], 24);
  // Brake hub ribs
  b.addCyl('dark_metal', shaftF, rBrake * 0.46, rBrake * 0.46, xBrake - brW * 0.56, xBrake + brW * 0.56, 16, 0.003);
  // Wrap-around machined caliper shoe gripping front-top of brake drum (facing +Z window)
  b.addShellArc('paint_b', shaftF, rBrake + 0.018, rBrake + 0.018, rBrake + 0.003, rBrake + 0.003, xBrake - brW * 0.44, xBrake + brW * 0.44, 12, 0.75, 1.85);
  // Brake caliper anchor bracket & exposed compression spring (clearly visible through +Z window)
  b.addChamferBox('dark_metal', ID, brW * 0.72, yMid - flH - rBrake * 0.42, 0.032, 0.003, xBrake, flH + (yMid - flH - rBrake * 0.42) * 0.5, zWinch + rBrake * 0.86);
  b.addHelix('steel', frameAt(xBrake, yMid - rBrake * 0.45, zWinch + rBrake * 0.92), 0.012, 0.0032, 0, rBrake * 0.92, 5.5, 11, 5);
  b.addCyl('bare_alu', frameAt(xBrake, yMid - rBrake * 0.48, zWinch + rBrake * 0.92), 0.0055, 0.0055, 0, rBrake * 0.98, 10, 0.001);

  return b.build(T);
}

// ============================================================================
// 3. uni — 通用抓接環 (Universal Grapple Docking Ring)
// Cylindrical docking ring: y in [0, h=0.3], radius r0 (0.6).
// Top face has 3 retractable grapple claws + conical guide ring; flat bottom face.
// ============================================================================
function uni(T, d = {}, r0 = 0.6) {
  const h = d?.h ?? 0.3;
  const R = r0 ?? 0.6;
  const b = createBuilder();

  // 1) Main machined cylindrical body + flat bottom at y=0 + inner conical guide ring
  // Single watertight lathe profile from bottom center -> outer rim -> upper docking lip -> inner conical funnel -> recessed center deck
  const yRim = h * 0.76;
  const yLip = h * 0.94;
  const yDeck = h * 0.36;
  const rInnerRim = R * 0.84;
  const rConeBot = R * 0.54;
  b.addLathe('paint_a', ID, [
    [0, 0],
    [R, 0],
    [R, h * 0.14],
    [R * 0.975, h * 0.17],
    [R * 0.975, yRim - 0.014],
    [R * 0.955, yRim],
    [R * 0.88, yRim],
    [rInnerRim, yLip],
    [rInnerRim - 0.016, yLip],
    [rInnerRim - 0.022, yLip - 0.012],
    [rConeBot + 0.02, yDeck + 0.015],
    [rConeBot, yDeck],
    [0, yDeck],
  ], 48);

  // Indigo-blue machined circumferential accent band on outer wall
  b.addLathe('paint_b', ID, [
    [R * 0.974, h * 0.26],
    [R * 0.992, h * 0.28],
    [R * 0.992, h * 0.56],
    [R * 0.974, h * 0.58],
  ], 36);

  // Machined aluminum conical guide liner (CCW profile: outer UP -> top INWARD -> inner conical funnel DOWN)
  b.addLathe('bare_alu', ID, [
    [rInnerRim + 0.026, yLip - 0.022],
    [rInnerRim + 0.016, yLip + 0.002],
    [rInnerRim - 0.010, yLip + 0.002],
    [rInnerRim - 0.018, yLip - 0.008],
    [rConeBot + 0.018, yDeck + 0.022],
    [rConeBot + 0.028, yDeck + 0.022],
  ], 36);
  // Rubber seal ring seated halfway down the conical guide (closed CCW loop)
  const rSeal = lerp(rConeBot, rInnerRim, 0.58);
  const ySeal = lerp(yDeck, yLip, 0.58);
  b.addLathe('rubber', ID, [
    [rSeal - 0.010, ySeal - 0.006],
    [rSeal + 0.008, ySeal + 0.004],
    [rSeal + 0.002, ySeal + 0.014],
    [rSeal - 0.014, ySeal + 0.004],
    [rSeal - 0.010, ySeal - 0.006],
  ], 36);

  // Central docking hatch plate & optical alignment target on recessed deck
  b.addLathe('dark_metal', ID, [
    [rConeBot * 0.86, yDeck],
    [rConeBot * 0.86, yDeck + 0.020],
    [rConeBot * 0.80, yDeck + 0.026],
    [rConeBot * 0.22, yDeck + 0.026],
    [rConeBot * 0.20, yDeck + 0.036],
    [0, yDeck + 0.036],
  ], 32);
  b.addCyl('glass', ID, rConeBot * 0.14, rConeBot * 0.14, yDeck + 0.036, yDeck + 0.044, 18, 0.002);

  // 9 radial flange stiffening ribs & hex bolts around the base collar (strictly within radius R)
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * TAU + Math.PI / 9;
    const rf = frameRotY(0, 0, 0, -a);
    b.addChamferBox('bare_alu', compose(rf, frameAt(R * 0.942, h * 0.18, 0)), 0.040, h * 0.22, 0.022, 0.003);
    b.addBolt('steel', compose(rf, frameAt(R * 0.935, h * 0.14, 0.038)), 0.009, 0.008);
  }

  // 6 inner radial guide ribs along the conical funnel + 3 outer alignment beacon modules
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6;
    const rf = frameRotY(0, 0, 0, -a);
    b.addStrut('dark_metal', rf, rInnerRim - 0.024, yLip - 0.016, 0, rConeBot + 0.014, yDeck + 0.018, 0, 0.011, 0.011, 8);
    if (i % 2 === 0) {
      b.addChamferBox('dark_metal', compose(rf, frameAt(R * 0.955, h * 0.42, 0)), 0.036, h * 0.26, 0.072, 0.005);
      b.addChamferBox('light', compose(rf, frameAt(R * 0.975, h * 0.42, 0)), 0.008, h * 0.14, 0.044, 0.002);
    }
  }

  // Circumferential synchronizing cable & guide pulleys linking the 3 claw bays
  const syncPts = [];
  for (let i = 0; i <= 24; i++) {
    const a = (i / 24) * TAU;
    syncPts.push([(R * 0.915) * Math.cos(a), yRim + 0.010, (R * 0.915) * Math.sin(a)]);
  }
  b.addTube('cable', ID, syncPts, 0.006, 6, false);

  // 2) Three Retractable Grapple Claws at 0, 120, 240 deg (peaks flush at y = h)
  for (let k = 0; k < 3; k++) {
    const a = (k / 3) * TAU;
    const cf = frameRotY(0, 0, 0, -a); // local +X is radial outward, +Y is up, +Z is tangent

    // Twin chamfered clevis housing cheeks mounted on upper collar deck
    const rPiv = R * 0.84;
    const yPiv = yRim + 0.030;
    for (const sz of [-0.044, 0.044]) {
      b.addChamferBox('dark_metal', compose(cf, frameAt(rPiv + 0.012, yRim + 0.026, sz)), 0.115, 0.068, 0.018, 0.003);
    }
    // Base anchor block for clevis
    b.addChamferBox('paint_b', compose(cf, frameAt(rPiv + 0.022, yRim + 0.002, 0)), 0.125, 0.028, 0.116, 0.004);
    // Horizontal steel pivot axle along local Z
    const pivAxF = compose(cf, compose(frameAt(rPiv, yPiv, 0), frameRotX(0, 0, 0, Math.PI * 0.5)));
    b.addCyl('steel', pivAxF, 0.013, 0.013, -0.060, 0.060, 14, 0.002);

    // Exposed toothed drive ratchet wheel & machined bearing collar coaxial with jaw pivot
    b.addGear('steel', pivAxF, 0.022, 0.031, 0, -0.032, -0.018, 12, true);
    b.addCyl('bare_alu', pivAxF, 0.024, 0.024, 0.018, 0.032, 14, 0.003);

    // Articulated curved grapple jaw reaching up to exact y = h and hooking inward over conical guide
    const jawProf = [
      [rPiv + 0.012, yPiv - 0.016],
      [rPiv + 0.024, yPiv + 0.012],
      [rPiv - 0.022, h],
      [rPiv - 0.095, h],
      [rPiv - 0.175, h - 0.036],
      [rPiv - 0.195, h - 0.072],
      [rPiv - 0.168, h - 0.082],
      [rPiv - 0.135, h - 0.048],
      [rPiv - 0.065, yPiv + 0.022],
      [rPiv - 0.014, yPiv - 0.014],
    ];
    b.addExtrudeZ('paint_b', cf, jawProf, -0.016, 0.016);
    // Machined bare aluminum inner spine & rubber gripping pad on the claw hook tip
    const tipProf = [
      [rPiv - 0.140, h - 0.052],
      [rPiv - 0.174, h - 0.076],
      [rPiv - 0.196, h - 0.070],
      [rPiv - 0.172, h - 0.038],
    ];
    b.addExtrudeZ('bare_alu', cf, tipProf, -0.022, 0.022);
    b.addChamferBox('rubber', compose(cf, compose(frameAt(rPiv - 0.165, h - 0.066, 0), frameRotZ(0, 0, 0, 0.55))), 0.040, 0.012, 0.038, 0.002);

    // Exposed diagonal retraction coil spring & pushrod driving the claw crank
    const { frame: spF, len: spL } = frameAxisY(rPiv + 0.068, yRim - 0.018, 0, rPiv - 0.016, h - 0.018, 0);
    const wSpF = compose(cf, spF);
    b.addCyl('steel', wSpF, 0.006, 0.006, 0, spL, 10, 0.001);
    b.addHelix('steel', wSpF, 0.014, 0.0032, 0.010, spL - 0.010, 5, 9, 5);
    // Small grooved sync-cable fairlead pulley on the side of the clevis
    b.addPulley('bare_alu', 'steel', compose(cf, frameAt(rPiv + 0.044, yRim + 0.010, 0.058)), 0.016, 0.011, 0.012, 12);
  }

  return b.build(T);
}

// ============================================================================
// 4. anchor — 魚叉錨 (Side Harpoon Anchor)
// Side part: y in [0, h=0.6], z in [0, depth=0.22].
// Downward launch barrel with barbed drill-tip protruding to y=0, gas bottle & rope box beside it.
// ============================================================================
function anchor(T, d = {}) {
  const h = d?.h ?? 0.6;
  const depth = d?.depth ?? 0.22;
  const b = createBuilder();

  const zBar = depth * 0.56; // 0.1232
  const rBar = 0.054;
  const yMuz = h * 0.27;     // 0.162 (muzzle bottom; drill tip extends down to y=0)
  const yBreech = h;         // 0.60

  // 1) Flat chamfered mounting backplate at z = 0 & structural cradle yokes
  b.addChamferBox('paint_a', ID, 0.24, h * 0.72, 0.016, 0.004, 0, h * 0.56, 0.008);
  b.addChamferBox('dark_metal', ID, 0.21, h * 0.60, 0.006, 0.002, 0, h * 0.56, 0.019);
  // Two horizontal machined cradle yokes holding barrel, gas cylinder (-X), and rope box (+X)
  for (const sy of [h * 0.38, h * 0.76]) {
    b.addChamferBox('dark_metal', ID, 0.256, 0.032, zBar * 0.88, 0.004, 0, sy, 0.016 + zBar * 0.44);
    b.addChamferBox('paint_b', ID, 0.116, 0.040, 0.024, 0.003, 0, sy, zBar + rBar * 0.85);
  }
  // 6 mounting hex bolts on backplate
  const boltF = frameRotX(0, 0, 0, Math.PI * 0.5);
  for (const sx of [-0.102, 0.102]) {
    for (const sy of [h * 0.26, h * 0.56, h * 0.86]) {
      b.addBolt('steel', compose(frameAt(sx, sy, 0.016), boltF), 0.007, 0.006);
    }
  }

  // 2) Downward-pointing Launch Barrel (x = 0, z = zBar, y = yMuz .. yBreech)
  const barF = frameAt(0, 0, zBar);
  // Main barrel lathe with real recessed muzzle bore & solid inner breech floor!
  b.addLathe('paint_a', barF, [
    [0, yMuz + 0.06],
    [0.032, yMuz + 0.06],
    [0.032, yMuz],
    [rBar * 0.92, yMuz],
    [rBar, yMuz + 0.014],
    [rBar, yBreech - 0.055],
    [rBar * 0.88, yBreech - 0.038],
    [rBar * 0.88, yBreech - 0.012],
    [rBar * 0.74, yBreech],
    [0, yBreech],
  ], 32);
  // Muzzle reinforcement brake collar & indigo band
  b.addLathe('dark_metal', barF, [
    [rBar * 0.98, yMuz + 0.004],
    [rBar * 1.12, yMuz + 0.012],
    [rBar * 1.12, yMuz + 0.058],
    [rBar * 0.98, yMuz + 0.066],
  ], 32);
  b.addLathe('paint_b', barF, [
    [rBar * 0.99, h * 0.52],
    [rBar * 1.07, h * 0.53],
    [rBar * 1.07, h * 0.64],
    [rBar * 0.99, h * 0.65],
  ], 32);
  // Breech machined cap & pressure manifold fitting
  b.addCyl('bare_alu', barF, rBar * 0.72, rBar * 0.64, yBreech - 0.044, yBreech - 0.014, 24, 0.003);

  // Forward recoil-damper guide rail & exposed compression spring reaching exact z = depth
  const zRec = depth - 0.018;
  b.addChamferBox('bare_alu', ID, 0.036, 0.022, depth - (zBar + rBar * 0.75), 0.003, 0, yMuz + 0.034, 0.5 * (zBar + rBar * 0.75 + depth));
  b.addChamferBox('bare_alu', ID, 0.036, 0.022, depth - (zBar + rBar * 0.75), 0.003, 0, h * 0.76, 0.5 * (zBar + rBar * 0.75 + depth));
  b.addCyl('steel', frameAt(0, 0, zRec), 0.007, 0.007, yMuz + 0.036, h * 0.76, 12, 0.001);
  b.addHelix('steel', frameAt(0, 0, zRec), 0.0145, 0.0034, yMuz + 0.052, h * 0.74, 8, 12, 5);

  // 3) Barbed Drill-Tip Harpoon Protruding from Muzzle (sharp tip at exact y = 0!)
  // Shank emerging from barrel bore
  b.addCyl('steel', barF, 0.017, 0.017, h * 0.17, yMuz + 0.06, 18, 0.002);
  // Hardened conical drill-tip head (heat_metal, y = 0 .. 0.17*h)
  b.addLathe('heat_metal', barF, [
    [0, 0],
    [0.003, 0.002],
    [0.026, h * 0.115],
    [0.031, h * 0.132],
    [0.028, h * 0.165],
    [0.019, h * 0.175],
    [0, h * 0.175],
  ], 24);
  // 4 machined auger cutting flutes around drill cone + 4 deployable swept-back barbs (倒鉤)
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI * 0.25;
    const rf = compose(barF, frameRotY(0, 0, 0, -a));
    // Helical/angled cutting flute rib on cone
    b.addStrut('dark_metal', rf, 0.005, 0.014, 0, 0.029, h * 0.125, 0.008, 0.003, 0.0055, 6);
    // Sharp deployable barb blade extending outward-upward from harpoon neck
    const barbProf = [
      [0.017, h * 0.128],
      [0.048, h * 0.215],
      [0.041, h * 0.222],
      [0.016, h * 0.164],
    ];
    b.addExtrudeZ('bare_alu', rf, barbProf, -0.0045, 0.0045);
    // Barb pivot pin
    b.addCyl('steel', compose(rf, compose(frameAt(0.021, h * 0.145, 0), frameRotX(0, 0, 0, Math.PI * 0.5))), 0.0035, 0.0035, -0.008, 0.008, 8);
  }
  // Tether attachment eye collar on harpoon neck
  b.addLathe('dark_metal', barF, [
    [0.017, h * 0.172], [0.025, h * 0.176], [0.025, h * 0.196], [0.017, h * 0.200],
  ], 18);

  // 4) High-Pressure Gas Cylinder (氣瓶) on -X side (x = -0.100, z = 0.102)
  const xGas = -0.100, zGas = 0.102, rGas = 0.041;
  const gasF = frameAt(xGas, 0, zGas);
  const yG0 = h * 0.30, yG1 = h * 0.86;
  const gasProf = [[0, yG0]];
  for (let i = 0; i <= 5; i++) {
    const th = (i / 5) * Math.PI * 0.5;
    gasProf.push([rGas * Math.sin(th), yG0 + rGas * (1 - Math.cos(th))]);
  }
  for (let i = 0; i <= 5; i++) {
    const th = (i / 5) * Math.PI * 0.5;
    gasProf.push([rGas * Math.cos(th), yG1 - rGas + rGas * Math.sin(th)]);
  }
  gasProf.push([0, yG1]);
  b.addLathe('paint_b', gasF, gasProf, 24);
  // Bare aluminum clamp bands around gas bottle
  for (const sy of [h * 0.38, h * 0.76]) {
    b.addLathe('bare_alu', gasF, [
      [rGas, sy - 0.014], [rGas + 0.005, sy - 0.011], [rGas + 0.005, sy + 0.011], [rGas, sy + 0.014],
    ], 24);
  }
  // Top brass/gold valve manifold & high-pressure steel feed tube into launch breech
  b.addCyl('foil_gold', gasF, 0.016, 0.014, yG1 - 0.004, yG1 + 0.036, 16, 0.002);
  b.addChamferBox('dark_metal', ID, 0.036, 0.028, 0.032, 0.003, xGas, yG1 + 0.038, zGas);
  b.addTube('steel', ID, bezierPts(
    [xGas, yG1 + 0.048, zGas],
    [xGas, h - 0.008, zGas],
    [-0.035, h - 0.008, zBar],
    [-rBar * 0.55, yBreech - 0.026, zBar],
    14,
  ), 0.0065, 8);

  // 5) Tether Rope Box & Exposed Spool/Pulley/Ratchet (繩盒) on +X side (x = +0.100, z = 0.102)
  const xBox = 0.100, zBox = 0.102;
  const bxW = 0.084, bxH = h * 0.52, bxD = 0.128;
  const yBoxMid = h * 0.57;
  // Open-front chamfered box frame (top, bottom, back, inner side walls + dark interior)
  b.addChamferBox('paint_a', ID, bxW, 0.018, bxD, 0.003, xBox, yBoxMid + bxH * 0.5 - 0.009, zBox);
  b.addChamferBox('paint_a', ID, bxW, 0.018, bxD, 0.003, xBox, yBoxMid - bxH * 0.5 + 0.009, zBox);
  b.addChamferBox('paint_a', ID, bxW, bxH - 0.03, 0.016, 0.003, xBox, yBoxMid, zBox - bxD * 0.5 + 0.008);
  b.addChamferBox('dark_metal', ID, 0.012, bxH - 0.03, bxD - 0.016, 0.002, xBox - bxW * 0.5 + 0.006, yBoxMid, zBox + 0.004);
  b.addChamferBox('paint_b', ID, 0.012, bxH - 0.03, bxD * 0.45, 0.002, xBox + bxW * 0.5 - 0.006, yBoxMid, zBox - bxD * 0.22);
  // Wound braided tether spool clearly visible inside rope box (axis along X)
  const spF = compose(frameAt(xBox + 0.004, yBoxMid + 0.012, zBox + 0.010), frameRotZ(0, 0, 0, -Math.PI * 0.5));
  b.addCyl('bare_alu', spF, 0.044, 0.044, -0.028, -0.022, 20, 0.0015);
  b.addCyl('bare_alu', spF, 0.044, 0.044, 0.022, 0.028, 20, 0.0015);
  const ropeProf = [];
  for (let i = 0; i < 7; i++) {
    const xa = -0.022 + i * (0.044 / 7);
    const xb = xa + 0.044 / 7;
    ropeProf.push([0.034, xa], [0.039, 0.5 * (xa + xb)], [0.034, xb]);
  }
  b.addLathe('fabric', spF, ropeProf, 20);
  // Exposed ratchet drag brake on outer side of rope spool
  b.addGear('dark_metal', spF, 0.026, 0.035, 0.008, 0.028, 0.036, 12, true);
  b.addCyl('steel', spF, 0.007, 0.007, -0.038, 0.040, 10, 0.001);
  // Grooved exit fairlead pulley at bottom of rope box + taut tether line to harpoon collar
  const yPul = yBoxMid - bxH * 0.5 - 0.018;
  b.addPulley('bare_alu', 'steel', compose(frameAt(xBox - 0.006, yPul, zBox + 0.022), frameRotX(0, 0, 0, Math.PI * 0.5)), 0.017, 0.011, 0.014, 16);
  b.addChamferBox('dark_metal', ID, 0.028, 0.026, 0.026, 0.002, xBox - 0.006, yPul + 0.012, zBox + 0.004);
  b.addTube('cable', ID, [
    [xBox + 0.004, yBoxMid - 0.024, zBox + 0.034],
    [xBox - 0.006, yPul + 0.004, zBox + 0.032],
    [xBox - 0.018, yPul - 0.012, zBox + 0.022],
    [0.023, h * 0.186, zBar],
  ], 0.0038, 6);

  return b.build(T);
}

// ============================================================================
// 5. pen — 撞擊探針 (Side Impact Penetrator)
// Side part: y in [0, h=1.1], z in [0, depth=0.22].
// Slender downward cone (tip at y=0), heat-metal nose, mid avionics bay, tail stabilizing fins.
// ============================================================================
function pen(T, d = {}) {
  const h = d?.h ?? 1.1;
  const depth = d?.depth ?? 0.22;
  const b = createBuilder();

  const zAxis = depth * 0.58; // 0.1276
  const rBody = Math.min(0.055, depth * 0.26);
  const rFin = depth - zAxis; // 0.0924 -> +Z fin reaches exact z = depth!
  const pF = frameAt(0, 0, zAxis);

  // 1) Side Release Pylon & Duniao Spring-Ratchet Ejector Cradle (z = 0 .. zAxis - rBody)
  const yPyl0 = h * 0.42, yPyl1 = h * 0.78;
  const pylH = yPyl1 - yPyl0;
  const yPylMid = 0.5 * (yPyl0 + yPyl1);
  // Flush chamfered mounting rail at z = 0
  b.addChamferBox('paint_a', ID, 0.088, pylH, 0.016, 0.004, 0, yPylMid, 0.008);
  b.addChamferBox('dark_metal', ID, 0.056, pylH * 0.84, 0.008, 0.002, 0, yPylMid, 0.018);
  // 4 mounting bolts on pylon rail
  const boltF = frameRotX(0, 0, 0, Math.PI * 0.5);
  for (const sx of [-0.030, 0.030]) {
    for (const sy of [yPyl0 + 0.028, yPyl1 - 0.028]) {
      b.addBolt('steel', compose(frameAt(sx, sy, 0.016), boltF), 0.006, 0.005);
    }
  }
  // Two C-shaped machined holding cradles gripping the avionics bay
  const gapZ = zAxis - rBody * 0.85;
  for (const sy of [h * 0.47, h * 0.73]) {
    b.addChamferBox('dark_metal', ID, 0.048, 0.036, gapZ, 0.004, 0, sy, 0.012 + gapZ * 0.5);
    // Partial wrap-around clamp jaws embracing the probe hull
    b.addShellArc('paint_b', frameAt(0, 0, zAxis), rBody + 0.011, rBody + 0.011, rBody + 0.001, rBody + 0.001, sy - 0.016, sy + 0.016, 12, Math.PI * 1.18, Math.PI * 0.64);
  }
  // Exposed spring-and-ratchet separation actuator between the two cradles
  const zSp0 = 0.022, zSp1 = zAxis - rBody - 0.004;
  const fZ = compose(frameAt(0, yPylMid, zSp0), frameRotX(0, 0, 0, Math.PI * 0.5));
  b.addCyl('bare_alu', fZ, 0.007, 0.007, 0, zSp1 - zSp0 + 0.006, 10, 0.001);
  b.addHelix('steel', fZ, 0.016, 0.0036, 0.004, zSp1 - zSp0 - 0.004, 5.5, 11, 5);
  // Compact ratchet lock & grooved release pulley on pylon flank
  const rF = compose(frameAt(0.026, yPylMid + 0.046, 0.040), frameRotZ(0, 0, 0, -Math.PI * 0.5));
  b.addGear('steel', rF, 0.013, 0.019, 0.005, -0.006, 0.006, 11, true);
  b.addPulley('bare_alu', 'steel', compose(frameAt(-0.026, yPylMid - 0.046, 0.040), frameRotZ(0, 0, 0, Math.PI * 0.5)), 0.013, 0.009, 0.010, 14);
  // Umbilical disconnect cable into probe avionics bay
  b.addTube('cable', ID, bezierPts(
    [-0.026, yPylMid - 0.046, 0.040],
    [-0.042, yPylMid - 0.020, 0.072],
    [-0.046, yPylMid + 0.010, zAxis - 0.022],
    [-rBody * 0.94, yPylMid + 0.024, zAxis],
    10,
  ), 0.0038, 6);

  // 2) Lower Hardened Impact Nosecone (heat_metal, tip at exact y = 0 .. 0.37*h)
  const yNoseEnd = h * 0.37;
  const noseProf = [[0, 0], [0.0022, 0.002]];
  for (let i = 1; i <= 10; i++) {
    const t = i / 10;
    // Sleek tangent-ogive ballistic profile
    const r = rBody * 0.94 * Math.pow(t, 0.82) * (1.06 - 0.06 * t);
    noseProf.push([r, t * yNoseEnd * 0.84]);
  }
  // Stepped shock-attenuation collar rings at nose shoulder
  noseProf.push(
    [rBody * 0.92, yNoseEnd * 0.87],
    [rBody * 0.97, yNoseEnd * 0.89],
    [rBody * 0.97, yNoseEnd * 0.95],
    [rBody * 0.91, yNoseEnd * 0.97],
    [rBody * 0.91, yNoseEnd],
  );
  b.addLathe('heat_metal', pF, noseProf, 32);

  // 4 longitudinal impact-relief flutes around upper nose cone
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + Math.PI * 0.25;
    const rf = compose(pF, frameRotY(0, 0, 0, -a));
    b.addStrut('dark_metal', rf, rBody * 0.56, yNoseEnd * 0.44, 0, rBody * 0.91, yNoseEnd * 0.86, 0, 0.004, 0.0055, 6);
  }
  // Shock-isolation collar (bare_alu + rubber damper ring) between nose and avionics bay
  const yBay0 = h * 0.40;
  b.addLathe('bare_alu', pF, [
    [rBody * 0.90, yNoseEnd], [rBody * 1.02, yNoseEnd + 0.006], [rBody * 1.02, yBay0 - 0.006], [rBody, yBay0],
  ], 32);
  b.addLathe('rubber', pF, [
    [rBody * 1.00, yNoseEnd + 0.011], [rBody * 1.045, yNoseEnd + 0.014], [rBody * 1.045, yBay0 - 0.014], [rBody * 1.00, yBay0 - 0.011],
  ], 32);

  // 3) Midsection Avionics Bay (y = 0.40*h .. 0.78*h)
  const yBay1 = h * 0.78;
  b.addLathe('paint_a', pF, [
    [rBody, yBay0],
    [rBody, yBay1 - 0.008],
    [rBody * 0.94, yBay1],
  ], 36);
  // Indigo machined telemetry bands
  b.addLathe('paint_b', pF, [
    [rBody * 0.995, h * 0.53], [rBody * 1.03, h * 0.54], [rBody * 1.03, h * 0.64], [rBody * 0.995, h * 0.65],
  ], 36);
  // Instrumentation access hatch + sensor window + status light on +Z outer face
  b.addChamferBox('dark_metal', pF, 0.044, h * 0.14, 0.014, 0.003, 0, h * 0.585, rBody - 0.002);
  b.addCyl('glass', compose(pF, compose(frameAt(0, h * 0.615, rBody + 0.002), frameRotX(0, 0, 0, Math.PI * 0.5))), 0.011, 0.011, 0, 0.007, 16, 0.0015);
  b.addChamferBox('light', pF, 0.016, 0.008, 0.008, 0.0015, 0, h * 0.545, rBody + 0.004);
  // External sensor cable conduits running along +X and -X up to tail
  for (const sgn of [-1, 1]) {
    b.addTube('cable', pF, [
      [sgn * (rBody + 0.003), yBay0 + 0.02, 0],
      [sgn * (rBody + 0.005), h * 0.59, 0],
      [sgn * (rBody + 0.003), yBay1 - 0.01, 0],
      [sgn * (rBody * 0.76), h * 0.88, 0],
    ], 0.0042, 6);
    for (const sy of [h * 0.48, h * 0.68]) {
      b.addChamferBox('bare_alu', pF, 0.014, 0.016, 0.018, 0.002, sgn * (rBody + 0.002), sy, 0);
    }
  }

  // 4) Tail Section & Four Cruciform Stabilizing Fins (y = 0.78*h .. h)
  const yTailTip = h;
  b.addLathe('dark_metal', pF, [
    [rBody * 0.94, yBay1],
    [rBody * 0.94, h * 0.82],
    [rBody * 0.76, h * 0.92],
    [rBody * 0.70, h * 0.95],
  ], 32);
  // Rear telemetry & micro-spool collar finishing flush at y = h
  b.addLathe('paint_a', pF, [
    [rBody * 0.70, h * 0.95],
    [rBody * 0.72, h * 0.96],
    [rBody * 0.68, h * 0.985],
    [rBody * 0.52, yTailTip],
    [0, yTailTip],
  ], 32);
  // Recessed rear lanyard/antenna spool ring (bare_alu + steel)
  b.addLathe('bare_alu', pF, [
    [rBody * 0.74, h * 0.925], [rBody * 0.80, h * 0.930], [rBody * 0.80, h * 0.948], [rBody * 0.74, h * 0.952],
  ], 24);

  // 4 Cruciform double-wedge swept stabilizing fins along +X, +Z, -X, -Z
  // +Z fin tip reaches exact z = zAxis + rFin = depth!
  const yF0 = h * 0.805, yF1 = h * 0.975;
  const rRoot0 = rBody * 0.90, rRoot1 = rBody * 0.68;
  const yTip0 = h * 0.865, yTip1 = h * 0.962;
  const finThick = 0.0065;
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU; // 0 (+X), PI/2 (-Z), PI (-X), 3PI/2 (+Z)
    const ff = compose(pF, frameRotY(0, 0, 0, -a));
    // Swept fin body (indigo paint_b) with double-wedge beveled cross-section
    const fBase = [
      [rRoot0 - 0.006, yF0],
      [rFin, yTip0],
      [rFin, yTip1],
      [rRoot1 - 0.006, yF1],
    ];
    b.addExtrudeZ('paint_b', ff, fBase, -finThick * 0.5, finThick * 0.5);
    // Sharp beveled leading-edge strip (bare_alu)
    b.addStrut('bare_alu', ff, rRoot0 - 0.002, yF0, 0, rFin - 0.001, yTip0, 0, finThick * 0.56, finThick * 0.36, 6);
    // Fin root fillet clamp
    b.addChamferBox('dark_metal', ff, 0.016, yF1 - yF0 - 0.012, finThick * 2.4, 0.002, rRoot0 - 0.008, 0.5 * (yF0 + yF1), 0);
  }

  return b.build(T);
}

// ============================================================================
// 6. esc — 逃生塔 (Launch Escape Tower)
// Top part: y in [0, h=3.2], bottom radius r0 (0.42), top radius r1 (0.1).
// Base truss + adapter ring, mid solid rocket motor, 4 outward-canted nozzles, small nosecone.
// ============================================================================
function esc(T, d = {}, r0 = 0.42, r1 = 0.1) {
  const h = d?.h ?? 3.2;
  const R0 = r0 ?? 0.42;
  const R1 = r1 ?? 0.1;
  const b = createBuilder();

  const rMotor = Math.min(R0 * 0.48, 0.21);
  const yRingTop = h * 0.032;  // ~0.102
  const yTrussMid = h * 0.16;  // ~0.512
  const yMotor0 = h * 0.285;   // ~0.912
  const yMotor1 = h * 0.685;   // ~2.192
  const yManTop = h * 0.825;   // ~2.640
  const yCone0 = h * 0.855;    // ~2.736

  // 1) Bottom Separation Adapter Ring (flat bottom face at y = 0, radius = R0)
  b.addLathe('paint_a', ID, [
    [0, 0],
    [R0, 0],
    [R0, yRingTop * 0.55],
    [R0 * 0.96, yRingTop],
    [R0 * 0.78, yRingTop],
    [R0 * 0.74, yRingTop * 0.38],
    [0, yRingTop * 0.38],
  ], 48);
  // Central heat-resistant blast-deflector cone on top of the adapter baseplate
  b.addLathe('heat_metal', ID, [
    [R0 * 0.58, yRingTop * 0.38],
    [R0 * 0.54, yRingTop * 0.72],
    [R0 * 0.18, yRingTop * 1.55],
    [0, yRingTop * 1.65],
  ], 20);
  // Indigo separation band around base adapter rim
  b.addLathe('paint_b', ID, [
    [R0 * 0.96, yRingTop * 0.56],
    [R0 * 0.992, yRingTop * 0.62],
    [R0 * 0.992, yRingTop * 0.90],
    [R0 * 0.955, yRingTop * 0.96],
  ], 32);

  // 12 perimeter separation bolts + 4 Duniao exposed spring-and-ratchet jettison latches
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU + Math.PI / 12;
    b.addBolt('steel', frameAt(R0 * 0.87 * Math.cos(a), yRingTop, R0 * 0.87 * Math.sin(a)), 0.0085, 0.008);
  }
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI * 0.25;
    const lf = frameRotY(0, 0, 0, -a);
    const rx = R0 * 0.88;
    b.addChamferBox('dark_metal', compose(lf, frameAt(rx, yRingTop + 0.036, 0)), 0.056, 0.072, 0.054, 0.004);
    // Exposed jettison compression spring & ratchet lock pawl
    b.addHelix('steel', compose(lf, frameAt(rx - 0.004, yRingTop + 0.008, 0.034)), 0.013, 0.0032, 0, 0.068, 3.5, 7, 4);
    b.addCyl('bare_alu', compose(lf, frameAt(rx - 0.004, yRingTop + 0.006, 0.034)), 0.0055, 0.0055, 0, 0.074, 8, 0);
    b.addGear('steel', compose(lf, compose(frameAt(rx, yRingTop + 0.042, -0.032), frameRotX(0, 0, 0, Math.PI * 0.5))), 0.014, 0.020, 0, -0.006, 0.006, 8, true);
  }

  // 2) Open Aerospace Truss Tower (y = yRingTop .. yMotor0)
  const rLegBot = R0 * 0.84;
  const rLegMid = lerp(rLegBot, rMotor * 0.94, (yTrussMid - yRingTop) / (yMotor0 - yRingTop));
  const rLegTop = rMotor * 0.94;
  const legAngs = [0, Math.PI * 0.5, Math.PI, Math.PI * 1.5];

  // Intermediate machined stiffening ring at yTrussMid
  b.addLathe('paint_b', ID, [
    [rLegMid - 0.024, yTrussMid - 0.018],
    [rLegMid + 0.012, yTrussMid - 0.018],
    [rLegMid + 0.018, yTrussMid - 0.010],
    [rLegMid + 0.018, yTrussMid + 0.010],
    [rLegMid + 0.012, yTrussMid + 0.018],
    [rLegMid - 0.024, yTrussMid + 0.018],
    [rLegMid - 0.024, yTrussMid - 0.018],
  ], 24);

  for (let k = 0; k < 4; k++) {
    const a0 = legAngs[k], a1 = legAngs[(k + 1) % 4];
    const c0 = Math.cos(a0), s0 = Math.sin(a0);
    const c1 = Math.cos(a1), s1 = Math.sin(a1);

    // Main canted tubular truss leg + machined end clevises
    b.addStrut('bare_alu', ID, rLegBot * c0, yRingTop - 0.005, rLegBot * s0, rLegTop * c0, yMotor0 + 0.02, rLegTop * s0, 0.024, 0.022, 10, false);
    b.addChamferBox('dark_metal', compose(frameRotY(0, 0, 0, -a0), frameAt(rLegBot, yRingTop + 0.024, 0)), 0.068, 0.056, 0.064, 0.005);
    b.addChamferBox('dark_metal', compose(frameRotY(0, 0, 0, -a0), frameAt(rLegTop, yMotor0 - 0.010, 0)), 0.056, 0.052, 0.056, 0.005);

    // Lower bay X-bracing struts
    b.addStrut('dark_metal', ID, rLegBot * c0, yRingTop + 0.02, rLegBot * s0, rLegMid * c1, yTrussMid, rLegMid * s1, 0.011, 0.011, 6, false);
    b.addStrut('dark_metal', ID, rLegBot * c1, yRingTop + 0.02, rLegBot * s1, rLegMid * c0, yTrussMid, rLegMid * s0, 0.011, 0.011, 6, false);
    // Upper bay X-bracing struts
    b.addStrut('dark_metal', ID, rLegMid * c0, yTrussMid, rLegMid * s0, rLegTop * c1, yMotor0 - 0.01, rLegTop * s1, 0.010, 0.010, 6, false);
    b.addStrut('dark_metal', ID, rLegMid * c1, yTrussMid, rLegMid * s1, rLegTop * c0, yMotor0 - 0.01, rLegTop * s0, 0.010, 0.010, 6, false);
  }

  // Two ignition/telemetry conduits climbing along +Z and -Z truss legs into motor
  for (const sgn of [-1, 1]) {
    b.addTube('cable', ID, [
      [0, yRingTop, sgn * (rLegBot - 0.035)],
      [0, yTrussMid, sgn * (rLegMid - 0.028)],
      [0, yMotor0 + 0.02, sgn * (rMotor + 0.008)],
    ], 0.009, 5);
  }
  // Aft motor bulkhead thermal foil dome inside top of truss
  b.addLathe('foil_gold', ID, [
    [0, yMotor0 - 0.095],
    [rMotor * 0.45, yMotor0 - 0.082],
    [rMotor * 0.82, yMotor0 - 0.042],
    [rMotor * 0.96, yMotor0 + 0.005],
  ], 20);

  // 3) Midsection Solid Rocket Motor Casing (y = yMotor0 .. yMotor1)
  b.addLathe('paint_a', ID, [
    [0, yMotor0],
    [rMotor * 0.96, yMotor0],
    [rMotor, yMotor0 + 0.016],
    [rMotor, yMotor1 - 0.014],
    [rMotor * 0.94, yMotor1],
    [0, yMotor1],
  ], 48);

  // Machined center weld-flange ring + two bold indigo identification bands
  const ymMid = lerp(yMotor0, yMotor1, 0.5);
  b.addLathe('bare_alu', ID, [
    [rMotor, ymMid - 0.018], [rMotor + 0.012, ymMid - 0.013], [rMotor + 0.012, ymMid + 0.013], [rMotor, ymMid + 0.018],
  ], 32);
  for (const [ya, yb] of [[lerp(yMotor0, yMotor1, 0.14), lerp(yMotor0, yMotor1, 0.28)], [lerp(yMotor0, yMotor1, 0.74), lerp(yMotor0, yMotor1, 0.86)]]) {
    b.addLathe('paint_b', ID, [
      [rMotor * 0.998, ya], [rMotor + 0.005, ya + 0.006], [rMotor + 0.005, yb - 0.006], [rMotor * 0.998, yb],
    ], 32);
  }

  // External avionics & pyro raceway tunnel along +Z face of solid motor
  const raceH = yMotor1 - yMotor0 + 0.08;
  b.addChamferBox('dark_metal', ID, 0.054, raceH, 0.034, 0.006, 0, 0.5 * (yMotor0 + yMotor1) + 0.03, rMotor + 0.012);
  b.addChamferBox('paint_b', ID, 0.034, raceH * 0.86, 0.014, 0.003, 0, 0.5 * (yMotor0 + yMotor1) + 0.03, rMotor + 0.028);
  // Clamping straps & secondary steel ignition line with guide pulleys on -Z face
  b.addTube('steel', ID, [
    [0, yMotor0 + 0.02, -(rMotor + 0.018)],
    [0, yMotor1 + 0.06, -(rMotor + 0.018)],
    [0, yMotor1 + 0.14, -(rMotor * 0.86)],
  ], 0.008, 6);
  for (let i = 0; i < 4; i++) {
    const ys = lerp(yMotor0 + 0.14, yMotor1 - 0.12, i / 3);
    b.addChamferBox('bare_alu', ID, 0.074, 0.024, 0.044, 0.003, 0, ys, rMotor + 0.012);
    if (i === 1 || i === 2) {
      b.addPulley('bare_alu', null, compose(frameAt(0, ys, -(rMotor + 0.018)), frameRotZ(0, 0, 0, Math.PI * 0.5)), 0.016, 0.010, 0.014, 10);
    }
  }

  // 4) Upper Nozzle Manifold & Four Outward-Canted Thin-Walled Bell Nozzles (y = yMotor1 .. yManTop)
  const rManTop = Math.max(R1 * 1.45, rMotor * 0.74);
  b.addLathe('dark_metal', ID, [
    [rMotor * 0.94, yMotor1],
    [rMotor * 1.03, yMotor1 + 0.020],
    [rMotor * 1.03, yMotor1 + 0.24],
    [rManTop, yManTop - 0.02],
    [rManTop * 0.96, yManTop],
    [0, yManTop],
  ], 36);
  // Indigo machined manifold reinforcement shroud
  b.addLathe('paint_b', ID, [
    [rMotor * 1.02, yMotor1 + 0.04],
    [rMotor * 1.06, yMotor1 + 0.055],
    [rMotor * 1.06, yMotor1 + 0.19],
    [rMotor * 1.02, yMotor1 + 0.21],
  ], 32);

  // Four outward-canted thin-walled parabolic bell nozzles at 45, 135, 225, 315 deg (clearing the 4 truss legs!)
  const yNozPivot = yMotor1 + 0.185;
  const rNozMount = rMotor * 0.72;
  const cant = 0.60; // ~34.4 deg outward-downward cant (stays strictly within r <= R0 = 0.42!)
  const nozLen = 0.29;
  const rThroat = 0.030;
  const rExit = 0.066;
  const wallT = 0.0065;

  // Build thin-walled bell nozzle lathe profile (local Y from 0 at manifold mount down to -nozLen at exit)
  const nozProf = [];
  const nBell = 4;
  // Inner surface going DOWN from throat (y=0) to exit lip (y=-nozLen)
  nozProf.push([0, -0.010], [rThroat - wallT, -0.010]);
  for (let i = 0; i <= nBell; i++) {
    const t = i / nBell;
    const y = -0.010 - t * (nozLen - 0.010);
    // Rao-style parabolic bell curve: rapid initial expansion tapering near exit
    const rBell = lerp(rThroat, rExit, Math.pow(t, 0.72));
    nozProf.push([Math.max(0.012, rBell - wallT), y]);
  }
  // Thin beveled exit lip
  nozProf.push([rExit, -nozLen + 0.003]);
  // Outer surface going UP from exit lip (y=-nozLen) back to throat collar (y=0)
  for (let i = nBell; i >= 0; i--) {
    const t = i / nBell;
    const y = -0.010 - t * (nozLen - 0.010);
    const rBell = lerp(rThroat, rExit, Math.pow(t, 0.72));
    nozProf.push([rBell, y]);
  }
  nozProf.push([rThroat + 0.012, 0.025], [0, 0.025]);

  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU + Math.PI * 0.25;
    const nf = compose(frameRotY(0, 0, 0, -a), compose(frameAt(rNozMount, yNozPivot, 0), frameRotZ(0, 0, 0, cant)));
    // Thin-walled heat-tinted bell nozzle (both inner and outer wall visible)
    b.addLathe('heat_metal', nf, nozProf, 18);
    // Machined nozzle root boss collar + external steel stiffening ring
    b.addCyl('dark_metal', nf, rThroat + 0.016, rThroat + 0.020, -0.045, 0.022, 16, 0, false, false);
    const yR = -0.010 - 0.78 * (nozLen - 0.010);
    const rR = lerp(rThroat, rExit, Math.pow(0.78, 0.72));
    b.addLathe('steel', nf, [
      [rR - 0.001, yR - 0.008], [rR + 0.006, yR], [rR - 0.001, yR + 0.008],
    ], 18);
    // Small radial pitch-control vernier thruster port above the main nozzle (CCW thin-walled bore)
    const vf = compose(frameRotY(0, 0, 0, -a), compose(frameAt(rManTop * 0.92, yManTop - 0.08, 0), frameRotZ(0, 0, 0, -Math.PI * 0.5)));
    b.addLathe('heat_metal', vf, [
      [0, 0.002], [0.022, 0.002], [0.019, 0.036], [0.016, 0.056], [0.011, 0.056], [0.011, 0.026], [0, 0.026],
    ], 8);
  }

  // 5) Top Small Aerodynamic Nosecone / Fairing (y = yManTop .. h = 3.2, shoulder radius R1 = 0.1)
  // Indigo chamfered transition skirt from rManTop down to R1
  b.addLathe('paint_b', ID, [
    [rManTop * 0.96, yManTop],
    [rManTop * 0.98, yManTop + 0.012],
    [R1 * 1.03, yCone0 - 0.010],
    [R1, yCone0],
  ], 28);

  // Main aerodynamic fairing cone / tangent ogive from R1 at yCone0 up to small tip probe at y = h
  const yTipCap = h - 0.095;
  const rTipCap = Math.min(R1 * 0.26, 0.028);
  const coneProf = [];
  for (let i = 0; i <= 6; i++) {
    const t = i / 6;
    const r = lerp(R1, rTipCap, Math.pow(t, 0.88));
    coneProf.push([r, lerp(yCone0, yTipCap, t)]);
  }
  b.addLathe('paint_a', ID, coneProf, 28);

  // Bare aluminum separation collar & hardened Q-ball aerodynamic sensor tip peaking at exact y = h
  b.addLathe('bare_alu', ID, [
    [rTipCap * 1.04, yTipCap - 0.008],
    [rTipCap * 1.08, yTipCap],
    [rTipCap * 0.96, yTipCap + 0.028],
    [rTipCap * 0.62, h - 0.024],
    [rTipCap * 0.36, h - 0.008],
    [0, h],
  ], 20);
  // 4 micro air-data sensor ports around the nose tip
  for (let k = 0; k < 4; k++) {
    const a = (k / 4) * TAU;
    const pf = compose(frameRotY(0, 0, 0, -a), compose(frameAt(rTipCap * 0.85, yTipCap + 0.022, 0), frameRotZ(0, 0, 0, -Math.PI * 0.5)));
    b.addCyl('dark_metal', pf, 0.0045, 0.0035, 0, 0.014, 6, 0);
  }

  return b.build(T);
}

export const parts = { eject, winch, uni, anchor, pen, esc };
