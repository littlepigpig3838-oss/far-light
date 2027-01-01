// Fuyun Lab (浮雲實驗室) — Original Aerospace Deployables & Aero-Thermal Parts
// Primary: paint_a (light grey), Secondary: paint_b (coral orange)
// Signature: folded fabric packs, lightweight carbon-fiber trusses, tension cables & riveted straps

const PI = Math.PI;
const TAU = PI * 2;

const matCacheByT = new WeakMap();

function getMat(T, name) {
  let map = matCacheByT.get(T);
  if (!map) {
    map = Object.create(null);
    matCacheByT.set(T, map);
  }
  if (!map[name]) {
    map[name] = new T.MeshStandardMaterial({ name });
  }
  return map[name];
}

function smin(a, b, k) {
  const h = Math.max(k - Math.abs(a - b), 0) / k;
  return Math.min(a, b) - h * h * k * 0.25;
}

function smax(a, b, k) {
  return -smin(-a, -b, k);
}

function v3Sub(a, b) {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function v3Add(a, b) {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function v3Scale(a, s) {
  return [a[0] * s, a[1] * s, a[2] * s];
}

function v3Dot(a, b) {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function v3Cross(a, b) {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function v3Len(a) {
  return Math.hypot(a[0], a[1], a[2]);
}

function v3Norm(a, fallback = [0, 1, 0]) {
  const l = Math.hypot(a[0], a[1], a[2]);
  if (l < 1e-10) return [fallback[0], fallback[1], fallback[2]];
  return [a[0] / l, a[1] / l, a[2] / l];
}

function createBuilder() {
  const buckets = Object.create(null);

  function bucket(matName) {
    let b = buckets[matName];
    if (!b) {
      b = { pos: [], norm: [], uv: [], idx: [] };
      buckets[matName] = b;
    }
    return b;
  }

  function pushVert(b, p, n, u, v) {
    const id = b.pos.length / 3;
    b.pos.push(p[0], p[1], p[2]);
    b.norm.push(n[0], n[1], n[2]);
    b.uv.push(u, v);
    return id;
  }

  function addFlatTri(matName, p0, p1, p2, uv0, uv1, uv2) {
    const e1 = v3Sub(p1, p0);
    const e2 = v3Sub(p2, p0);
    const c = v3Cross(e1, e2);
    const l = v3Len(c);
    if (l < 1e-12) return;
    const n = [c[0] / l, c[1] / l, c[2] / l];
    const b = bucket(matName);
    const i0 = pushVert(b, p0, n, uv0[0], uv0[1]);
    const i1 = pushVert(b, p1, n, uv1[0], uv1[1]);
    const i2 = pushVert(b, p2, n, uv2[0], uv2[1]);
    b.idx.push(i0, i1, i2);
  }

  function addFlatQuad(matName, p0, p1, p2, p3, uv0, uv1, uv2, uv3) {
    const e1 = v3Sub(p1, p0);
    const e2 = v3Sub(p2, p0);
    let c = v3Cross(e1, e2);
    let l = v3Len(c);
    if (l < 1e-12) {
      c = v3Cross(v3Sub(p2, p0), v3Sub(p3, p0));
      l = v3Len(c);
      if (l < 1e-12) return;
    }
    const n = [c[0] / l, c[1] / l, c[2] / l];
    const b = bucket(matName);
    const i0 = pushVert(b, p0, n, uv0[0], uv0[1]);
    const i1 = pushVert(b, p1, n, uv1[0], uv1[1]);
    const i2 = pushVert(b, p2, n, uv2[0], uv2[1]);
    const i3 = pushVert(b, p3, n, uv3[0], uv3[1]);
    b.idx.push(i0, i1, i2, i0, i2, i3);
  }

  function addBox(matName, cx, cy, cz, sx, sy, sz, yaw = 0) {
    const hx = sx * 0.5;
    const hy = sy * 0.5;
    const hz = sz * 0.5;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const xform = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];

    const p000 = xform(-hx, -hy, -hz);
    const p100 = xform(hx, -hy, -hz);
    const p110 = xform(hx, hy, -hz);
    const p010 = xform(-hx, hy, -hz);
    const p001 = xform(-hx, -hy, hz);
    const p101 = xform(hx, -hy, hz);
    const p111 = xform(hx, hy, hz);
    const p011 = xform(-hx, hy, hz);

    // +Z
    addFlatQuad(matName, p001, p101, p111, p011, [0, 0], [sx, 0], [sx, sy], [0, sy]);
    // -Z
    addFlatQuad(matName, p100, p000, p010, p110, [0, 0], [sx, 0], [sx, sy], [0, sy]);
    // +X
    addFlatQuad(matName, p101, p100, p110, p111, [0, 0], [sz, 0], [sz, sy], [0, sy]);
    // -X
    addFlatQuad(matName, p000, p001, p011, p010, [0, 0], [sz, 0], [sz, sy], [0, sy]);
    // +Y
    addFlatQuad(matName, p011, p111, p110, p010, [0, 0], [sx, 0], [sx, sz], [0, sz]);
    // -Y
    addFlatQuad(matName, p000, p100, p101, p001, [0, 0], [sx, 0], [sx, sz], [0, sz]);
  }

  // Chamfered box along Y axis (8-sided perimeter + top/bottom beveled lips)
  function addChamferBox(matName, cx, cy, cz, sx, sy, sz, ch, yaw = 0) {
    const chX = Math.min(ch, sx * 0.35);
    const chZ = Math.min(ch, sz * 0.35);
    const chY = Math.min(ch, sy * 0.25);
    const hx = sx * 0.5;
    const hz = sz * 0.5;
    const hy = sy * 0.5;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const xf = (x, y, z) => [cx + x * c + z * s, cy + y, cz - x * s + z * c];

    // CCW when viewed from +Y -> (x, z) going from (+hx, +hz-ch) -> (+hx, -hz+ch) -> ...
    const ring = (rx, rz) => {
      const ix = Math.max(0, rx - chX);
      const iz = Math.max(0, rz - chZ);
      return [
        [ix, rz],
        [rx, iz],
        [rx, -iz],
        [ix, -rz],
        [-ix, -rz],
        [-rx, -iz],
        [-rx, iz],
        [-ix, rz],
      ];
    };

    const rOuter = ring(hx, hz);
    const rInner = ring(Math.max(0.001, hx - chY * 0.8), Math.max(0.001, hz - chY * 0.8));
    const levels = [
      { y: -hy, pts: rInner },
      { y: -hy + chY, pts: rOuter },
      { y: hy - chY, pts: rOuter },
      { y: hy, pts: rInner },
    ];

    for (let li = 0; li < levels.length - 1; li++) {
      const a = levels[li];
      const d = levels[li + 1];
      let accU = 0;
      for (let i = 0; i < 8; i++) {
        const j = (i + 1) % 8;
        const p00 = xf(a.pts[i][0], a.y, a.pts[i][1]);
        const p01 = xf(a.pts[j][0], a.y, a.pts[j][1]);
        const p11 = xf(d.pts[j][0], d.y, d.pts[j][1]);
        const p10 = xf(d.pts[i][0], d.y, d.pts[i][1]);
        const segW = Math.hypot(a.pts[j][0] - a.pts[i][0], a.pts[j][1] - a.pts[i][1]);
        const segH = Math.hypot(d.y - a.y, Math.hypot(d.pts[i][0] - a.pts[i][0], d.pts[i][1] - a.pts[i][1]));
        addFlatQuad(matName, p00, p01, p11, p10, [accU, a.y], [accU + segW, a.y], [accU + segW, a.y + segH], [accU, a.y + segH]);
        accU += segW;
      }
    }

    // Top cap (+Y)
    const topC = xf(0, hy, 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const pi = rInner[i];
      const pj = rInner[j];
      addFlatTri(matName, topC, xf(pi[0], hy, pi[1]), xf(pj[0], hy, pj[1]), [0, 0], [pi[0], pi[1]], [pj[0], pj[1]]);
    }
    // Bottom cap (-Y)
    const botC = xf(0, -hy, 0);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const pi = rInner[i];
      const pj = rInner[j];
      addFlatTri(matName, botC, xf(pj[0], -hy, pj[1]), xf(pi[0], -hy, pi[1]), [0, 0], [pj[0], pj[1]], [pi[0], pi[1]]);
    }
  }

  // Lathe around Y axis (optionally offset by ox, oy, oz).
  // Profile: array of [r, y] from bottom to top. Automatic sharp-corner splitting!
  function addLathe(matName, profile, segs, ox = 0, oy = 0, oz = 0, axis = 'y') {
    const clean = [];
    for (let i = 0; i < profile.length; i++) {
      const p = profile[i];
      if (clean.length === 0 || Math.hypot(p[0] - clean[clean.length - 1][0], p[1] - clean[clean.length - 1][1]) > 1e-7) {
        clean.push([Math.max(0, p[0]), p[1]]);
      }
    }
    if (clean.length < 2) return;

    const segNorms = [];
    for (let j = 0; j < clean.length - 1; j++) {
      const dr = clean[j + 1][0] - clean[j][0];
      const dy = clean[j + 1][1] - clean[j][1];
      const len = Math.hypot(dr, dy);
      segNorms.push([dy / len, -dr / len]); // [nr, ny]
    }

    const xformP = (x, y, z) => {
      if (axis === 'y') return [ox + x, oy + y, oz + z];
      if (axis === 'z') return [ox + x, oy - z, oz + y]; // +90 deg around X: (x, y, z) -> (x, -z, y)
      return [ox + y, oy - x, oz + z]; // -90 deg around Z: (x, y, z) -> (y, -x, z)
    };
    const xformN = (nx, ny, nz) => {
      if (axis === 'y') return [nx, ny, nz];
      if (axis === 'z') return [nx, -nz, ny];
      return [ny, -nx, nz];
    };

    const b = bucket(matName);
    let accV = 0;

    for (let j = 0; j < clean.length - 1; j++) {
      const r0 = clean[j][0];
      const y0 = clean[j][1];
      const r1 = clean[j + 1][0];
      const y1 = clean[j + 1][1];
      const segLen = Math.hypot(r1 - r0, y1 - y0);
      const sn = segNorms[j];

      // Determine smooth vs hard normal at j and j+1
      let n0r = sn[0], n0y = sn[1];
      if (j > 0 && (segNorms[j - 1][0] * sn[0] + segNorms[j - 1][1] * sn[1]) > 0.85) {
        const sr = segNorms[j - 1][0] + sn[0];
        const sy = segNorms[j - 1][1] + sn[1];
        const sl = Math.hypot(sr, sy);
        if (sl > 1e-8) { n0r = sr / sl; n0y = sy / sl; }
      }
      let n1r = sn[0], n1y = sn[1];
      if (j < clean.length - 2 && (segNorms[j + 1][0] * sn[0] + segNorms[j + 1][1] * sn[1]) > 0.85) {
        const sr = segNorms[j + 1][0] + sn[0];
        const sy = segNorms[j + 1][1] + sn[1];
        const sl = Math.hypot(sr, sy);
        if (sl > 1e-8) { n1r = sr / sl; n1y = sy / sl; }
      }

      const isFlatCap = Math.abs(y1 - y0) < 1e-6;
      const rMid = (r0 + r1) * 0.5;
      const v0 = accV;
      const v1 = accV + segLen;
      accV = v1;

      if (r0 < 1e-7 && r1 < 1e-7) continue;

      if (r0 < 1e-7) {
        // Bottom pole fan
        const cPos = xformP(0, y0, 0);
        const cNorm = xformN(0, n0y >= 0 ? 1 : -1, 0);
        const cIdx = pushVert(b, cPos, cNorm, 0, 0);
        const ringIds = [];
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * TAU;
          const ct = Math.cos(th), st = Math.sin(th);
          const px = r1 * ct, pz = -r1 * st;
          const pn = xformN(n1r * ct, n1y, -n1r * st);
          const u = isFlatCap ? px : th * rMid;
          const v = isFlatCap ? pz : v1;
          ringIds.push(pushVert(b, xformP(px, y1, pz), pn, u, v));
        }
        for (let i = 0; i < segs; i++) {
          b.idx.push(cIdx, ringIds[i + 1], ringIds[i]);
        }
      } else if (r1 < 1e-7) {
        // Top pole fan
        const cPos = xformP(0, y1, 0);
        const cNorm = xformN(0, n1y >= 0 ? 1 : -1, 0);
        const cIdx = pushVert(b, cPos, cNorm, 0, 0);
        const ringIds = [];
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * TAU;
          const ct = Math.cos(th), st = Math.sin(th);
          const px = r0 * ct, pz = -r0 * st;
          const pn = xformN(n0r * ct, n0y, -n0r * st);
          const u = isFlatCap ? px : th * rMid;
          const v = isFlatCap ? pz : v0;
          ringIds.push(pushVert(b, xformP(px, y0, pz), pn, u, v));
        }
        for (let i = 0; i < segs; i++) {
          b.idx.push(ringIds[i], ringIds[i + 1], cIdx);
        }
      } else {
        const ring0 = [];
        const ring1 = [];
        for (let i = 0; i <= segs; i++) {
          const th = (i / segs) * TAU;
          const ct = Math.cos(th), st = Math.sin(th);
          const x0 = r0 * ct, z0 = -r0 * st;
          const x1 = r1 * ct, z1 = -r1 * st;
          const u0 = isFlatCap ? x0 : th * rMid;
          const vv0 = isFlatCap ? z0 : v0;
          const u1 = isFlatCap ? x1 : th * rMid;
          const vv1 = isFlatCap ? z1 : v1;
          ring0.push(pushVert(b, xformP(x0, y0, z0), xformN(n0r * ct, n0y, -n0r * st), u0, vv0));
          ring1.push(pushVert(b, xformP(x1, y1, z1), xformN(n1r * ct, n1y, -n1r * st), u1, vv1));
        }
        for (let i = 0; i < segs; i++) {
          b.idx.push(ring0[i], ring0[i + 1], ring1[i + 1]);
          b.idx.push(ring0[i], ring1[i + 1], ring1[i]);
        }
      }
    }
  }

  function addCylinder(matName, pA, pB, rA, rB, segs, capA = true, capB = true) {
    const d = v3Sub(pB, pA);
    const len = v3Len(d);
    if (len < 1e-8) return;
    const w = [d[0] / len, d[1] / len, d[2] / len];
    const ref = Math.abs(w[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    const u = v3Norm(v3Cross(ref, w));
    const v = v3Cross(w, u);

    const b = bucket(matName);
    const dr = rB - rA;
    const slopeLen = Math.hypot(len, dr);
    const nRad = len / slopeLen;
    const nAx = -dr / slopeLen;
    const rMid = (rA + rB) * 0.5;

    const ring0 = [];
    const ring1 = [];
    for (let i = 0; i <= segs; i++) {
      const th = (i / segs) * TAU;
      const ct = Math.cos(th), st = Math.sin(th);
      const rx = ct * u[0] + st * v[0];
      const ry = ct * u[1] + st * v[1];
      const rz = ct * u[2] + st * v[2];
      const nx = rx * nRad + w[0] * nAx;
      const ny = ry * nRad + w[1] * nAx;
      const nz = rz * nRad + w[2] * nAx;
      const uu = th * rMid;
      ring0.push(pushVert(b, [pA[0] + rx * rA, pA[1] + ry * rA, pA[2] + rz * rA], [nx, ny, nz], uu, 0));
      ring1.push(pushVert(b, [pB[0] + rx * rB, pB[1] + ry * rB, pB[2] + rz * rB], [nx, ny, nz], uu, len));
    }
    for (let i = 0; i < segs; i++) {
      b.idx.push(ring0[i], ring0[i + 1], ring1[i + 1]);
      b.idx.push(ring0[i], ring1[i + 1], ring1[i]);
    }

    if (capA && rA > 1e-7) {
      const nw = [-w[0], -w[1], -w[2]];
      const cIdx = pushVert(b, pA, nw, 0, 0);
      const cRing = [];
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const rx = ct * u[0] + st * v[0];
        const ry = ct * u[1] + st * v[1];
        const rz = ct * u[2] + st * v[2];
        cRing.push(pushVert(b, [pA[0] + rx * rA, pA[1] + ry * rA, pA[2] + rz * rA], nw, ct * rA, st * rA));
      }
      for (let i = 0; i < segs; i++) {
        b.idx.push(cIdx, cRing[i + 1], cRing[i]);
      }
    }

    if (capB && rB > 1e-7) {
      const cIdx = pushVert(b, pB, w, 0, 0);
      const cRing = [];
      for (let i = 0; i <= segs; i++) {
        const th = (i / segs) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const rx = ct * u[0] + st * v[0];
        const ry = ct * u[1] + st * v[1];
        const rz = ct * u[2] + st * v[2];
        cRing.push(pushVert(b, [pB[0] + rx * rB, pB[1] + ry * rB, pB[2] + rz * rB], w, ct * rB, st * rB));
      }
      for (let i = 0; i < segs; i++) {
        b.idx.push(cIdx, cRing[i], cRing[i + 1]);
      }
    }
  }

  // Parallel-transport swept circular tube along 3D polyline
  function addTube(matName, rawPts, radius, segs, capA = true, capB = true) {
    const pts = [];
    for (let i = 0; i < rawPts.length; i++) {
      if (pts.length === 0 || v3Len(v3Sub(rawPts[i], pts[pts.length - 1])) > 1e-6) {
        pts.push(rawPts[i]);
      }
    }
    if (pts.length < 2) return;

    const nPts = pts.length;
    const tangents = [];
    for (let i = 0; i < nPts; i++) {
      const prev = pts[Math.max(0, i - 1)];
      const next = pts[Math.min(nPts - 1, i + 1)];
      tangents.push(v3Norm(v3Sub(next, prev)));
    }

    const us = [];
    const vs = [];
    const t0 = tangents[0];
    const ref = Math.abs(t0[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
    let u = v3Norm(v3Cross(ref, t0));
    let v = v3Cross(t0, u);
    us.push(u);
    vs.push(v);

    for (let i = 1; i < nPts; i++) {
      const ti = tangents[i];
      // Project previous u orthogonal to ti
      const dot = v3Dot(u, ti);
      let uNext = v3Sub(u, v3Scale(ti, dot));
      if (v3Len(uNext) < 1e-6) {
        const r2 = Math.abs(ti[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
        uNext = v3Cross(r2, ti);
      }
      u = v3Norm(uNext);
      v = v3Cross(ti, u);
      us.push(u);
      vs.push(v);
    }

    const b = bucket(matName);
    const rings = [];
    let accV = 0;
    for (let i = 0; i < nPts; i++) {
      if (i > 0) accV += v3Len(v3Sub(pts[i], pts[i - 1]));
      const r = typeof radius === 'function' ? radius(i / (nPts - 1)) : radius;
      const ring = [];
      for (let s = 0; s <= segs; s++) {
        const th = (s / segs) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const nx = ct * us[i][0] + st * vs[i][0];
        const ny = ct * us[i][1] + st * vs[i][1];
        const nz = ct * us[i][2] + st * vs[i][2];
        const p = [pts[i][0] + nx * r, pts[i][1] + ny * r, pts[i][2] + nz * r];
        ring.push(pushVert(b, p, [nx, ny, nz], th * r, accV));
      }
      rings.push(ring);
    }

    for (let i = 0; i < nPts - 1; i++) {
      for (let s = 0; s < segs; s++) {
        b.idx.push(rings[i][s], rings[i][s + 1], rings[i + 1][s + 1]);
        b.idx.push(rings[i][s], rings[i + 1][s + 1], rings[i + 1][s]);
      }
    }

    if (capA) {
      const r0 = typeof radius === 'function' ? radius(0) : radius;
      const nw = v3Scale(tangents[0], -1);
      const cIdx = pushVert(b, pts[0], nw, 0, 0);
      const cr = [];
      for (let s = 0; s <= segs; s++) {
        const th = (s / segs) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const p = [
          pts[0][0] + (ct * us[0][0] + st * vs[0][0]) * r0,
          pts[0][1] + (ct * us[0][1] + st * vs[0][1]) * r0,
          pts[0][2] + (ct * us[0][2] + st * vs[0][2]) * r0,
        ];
        cr.push(pushVert(b, p, nw, ct * r0, st * r0));
      }
      for (let s = 0; s < segs; s++) b.idx.push(cIdx, cr[s + 1], cr[s]);
    }
    if (capB) {
      const last = nPts - 1;
      const r1 = typeof radius === 'function' ? radius(1) : radius;
      const w = tangents[last];
      const cIdx = pushVert(b, pts[last], w, 0, 0);
      const cr = [];
      for (let s = 0; s <= segs; s++) {
        const th = (s / segs) * TAU;
        const ct = Math.cos(th), st = Math.sin(th);
        const p = [
          pts[last][0] + (ct * us[last][0] + st * vs[last][0]) * r1,
          pts[last][1] + (ct * us[last][1] + st * vs[last][1]) * r1,
          pts[last][2] + (ct * us[last][2] + st * vs[last][2]) * r1,
        ];
        cr.push(pushVert(b, p, w, ct * r1, st * r1));
      }
      for (let s = 0; s < segs; s++) b.idx.push(cIdx, cr[s], cr[s + 1]);
    }
  }

  // Rectangular strap / raised seam ribbon along curve pts[] with outward surface normals norms[]
  function addStrap(matName, pts, norms, width, thickness, closed = false) {
    const n = pts.length;
    if (n < 2) return;
    const hw = width * 0.5;
    const outerL = [], outerR = [], innerL = [], innerR = [];
    const accV = [0];
    for (let i = 1; i < n; i++) accV.push(accV[i - 1] + v3Len(v3Sub(pts[i], pts[i - 1])));

    for (let i = 0; i < n; i++) {
      const prev = closed ? pts[(i - 1 + n) % n] : pts[Math.max(0, i - 1)];
      const next = closed ? pts[(i + 1) % n] : pts[Math.min(n - 1, i + 1)];
      const tang = v3Norm(v3Sub(next, prev));
      const up = v3Norm(norms[i]);
      // side = up x tang -> right-handed: side x tang = -up, tang x side = up
      const side = v3Norm(v3Cross(up, tang));
      const p = pts[i];
      const top = v3Add(p, v3Scale(up, thickness));
      innerL.push(v3Add(p, v3Scale(side, -hw)));
      innerR.push(v3Add(p, v3Scale(side, hw)));
      outerL.push(v3Add(top, v3Scale(side, -hw)));
      outerR.push(v3Add(top, v3Scale(side, hw)));
    }

    const segCount = closed ? n : n - 1;
    for (let i = 0; i < segCount; i++) {
      const j = (i + 1) % n;
      const v0 = accV[i];
      const v1 = j === 0 ? accV[n - 1] + v3Len(v3Sub(pts[0], pts[n - 1])) : accV[j];
      // Top face (normal +up): (outerL[i], outerL[j], outerR[j], outerR[i])
      // Check: (outerL[j]-outerL[i]) = +tang; (outerR[i]-outerL[i]) = +side; tang x side = +up!
      addFlatQuad(matName, outerL[i], outerL[j], outerR[j], outerR[i], [0, v0], [0, v1], [width, v1], [width, v0]);
      // Left side (normal -side): (innerL[i], innerL[j], outerL[j], outerL[i])
      // Check: tang x (+up) = -side!
      addFlatQuad(matName, innerL[i], innerL[j], outerL[j], outerL[i], [0, v0], [0, v1], [thickness, v1], [thickness, v0]);
      // Right side (normal +side): (outerR[i], outerR[j], innerR[j], innerR[i])
      // Check: tang x (-up) = +side!
      addFlatQuad(matName, outerR[i], outerR[j], innerR[j], innerR[i], [0, v0], [0, v1], [thickness, v1], [thickness, v0]);
    }
    if (!closed) {
      // Start cap (-tang)
      addFlatQuad(matName, innerL[0], outerL[0], outerR[0], innerR[0], [0, 0], [0, thickness], [width, thickness], [width, 0]);
      // End cap (+tang)
      const e = n - 1;
      addFlatQuad(matName, innerR[e], outerR[e], outerL[e], innerL[e], [0, 0], [0, thickness], [width, thickness], [width, 0]);
    }
  }

  // Smooth parametric grid (nu+1 x nv+1), outward winding: (i,j)->(i+1,j)->(i+1,j+1)->(i,j+1)
  // i along U, j along V. Normal direction is dP/du x dP/dv.
  function addGrid(matName, nu, nv, evalPos, evalUV, closedU = false) {
    const cols = nu + 1;
    const rows = nv + 1;
    const pts = new Array(rows * cols);
    const uvs = new Array(rows * cols);
    const norms = new Array(rows * cols);

    for (let j = 0; j < rows; j++) {
      const vf = j / nv;
      for (let i = 0; i < cols; i++) {
        const uf = (closedU && i === nu) ? 0 : i / nu;
        const idx = j * cols + i;
        pts[idx] = evalPos(uf, vf, i, j);
        uvs[idx] = evalUV(uf, vf, pts[idx]);
        norms[idx] = [0, 0, 0];
      }
    }

    const tris = [];
    const accumTri = (a, bIdx, c) => {
      const pa = pts[a], pb = pts[bIdx], pc = pts[c];
      const cr = v3Cross(v3Sub(pb, pa), v3Sub(pc, pa));
      if (v3Len(cr) < 1e-12) return;
      tris.push(a, bIdx, c);
      norms[a][0] += cr[0]; norms[a][1] += cr[1]; norms[a][2] += cr[2];
      norms[bIdx][0] += cr[0]; norms[bIdx][1] += cr[1]; norms[bIdx][2] += cr[2];
      norms[c][0] += cr[0]; norms[c][1] += cr[1]; norms[c][2] += cr[2];
    };

    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * cols + i;
        const bIdx = j * cols + (i + 1);
        const c = (j + 1) * cols + (i + 1);
        const d = (j + 1) * cols + i;
        accumTri(a, bIdx, c);
        accumTri(a, c, d);
      }
    }

    if (closedU) {
      for (let j = 0; j < rows; j++) {
        const i0 = j * cols;
        const iN = j * cols + nu;
        const sx = norms[i0][0] + norms[iN][0];
        const sy = norms[i0][1] + norms[iN][1];
        const sz = norms[i0][2] + norms[iN][2];
        norms[i0] = [sx, sy, sz];
        norms[iN] = [sx, sy, sz];
      }
    }

    const b = bucket(matName);
    const base = b.pos.length / 3;
    for (let k = 0; k < pts.length; k++) {
      const n = v3Norm(norms[k], [0, 1, 0]);
      pushVert(b, pts[k], n, uvs[k][0], uvs[k][1]);
    }
    for (let t = 0; t < tris.length; t++) {
      b.idx.push(base + tris[t]);
    }
  }

  function addBolt(matName, pA, pB, r) {
    addCylinder(matName, pA, pB, r, r * 0.92, 6, false, true);
  }

  function toGroup(T, name = '') {
    const g = new T.Group();
    if (name) g.name = name;
    const keys = Object.keys(buckets);
    for (let k = 0; k < keys.length; k++) {
      const matName = keys[k];
      const b = buckets[matName];
      if (b.idx.length === 0) continue;
      const geo = new T.BufferGeometry();
      geo.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geo.setAttribute('normal', new T.Float32BufferAttribute(b.norm, 3));
      geo.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geo.setIndex(b.idx);
      const mesh = new T.Mesh(geo, getMat(T, matName));
      mesh.name = matName;
      g.add(mesh);
    }
    return g;
  }

  return {
    addFlatTri,
    addFlatQuad,
    addBox,
    addChamferBox,
    addLathe,
    addCylinder,
    addTube,
    addStrap,
    addGrid,
    addBolt,
    toGroup,
  };
}

// ============================================================================
// 1. sail — 光帆 (Cylindrical, h=0.5, r0=0.5)
// Stowed: stowage hub + 4 diagonal boom-reel canisters + folded fabric bays + riveted bands
// 'open': 4 diagonal 9m carbon booms + 4 double-sided triangular foil_silver sails at y=0.45
// ============================================================================
function buildSail(T, d, r0, r1) {
  const h = (d && typeof d.h === 'number') ? d.h : 0.5;
  const R0 = (typeof r0 === 'number') ? r0 : ((d && typeof d.r0 === 'number') ? d.r0 : 0.5);
  const R1 = (typeof r1 === 'number') ? r1 : R0;
  const R = Math.min(R0, R1);

  const main = createBuilder();

  // Bottom and top flat 48-seg mating flanges (exact y=0 and y=h, exact radii R0 & R1)
  main.addLathe('bare_alu', [
    [0, 0],
    [R0, 0],
    [R0, 0.022],
    [R0 - 0.012, 0.036],
    [R * 0.85, 0.036],
    [R * 0.85, 0.052],
    [0, 0.052],
  ], 48);

  main.addLathe('bare_alu', [
    [0, h - 0.048],
    [R * 0.85, h - 0.048],
    [R * 0.85, h - 0.032],
    [R1 - 0.012, h - 0.032],
    [R1, h - 0.018],
    [R1, h],
    [0, h],
  ], 48);

  // Recessed central cylindrical equipment drum (paint_a)
  const rCore = R * 0.72;
  main.addLathe('paint_a', [
    [rCore * 0.96, 0.045],
    [rCore, 0.058],
    [rCore, h - 0.055],
    [rCore * 0.96, h - 0.044],
  ], 48);

  // Coral-orange accent ring around mid-upper stowage deck
  main.addLathe('paint_b', [
    [rCore, h * 0.72],
    [rCore + 0.012, h * 0.735],
    [rCore + 0.012, h * 0.80],
    [rCore, h * 0.815],
  ], 48);

  // Flange bolts (scaled reasonably with radius)
  const nFlangeBolts = Math.max(12, Math.min(24, Math.round(R0 * 32)));
  for (let i = 0; i < nFlangeBolts; i++) {
    const a = (i / nFlangeBolts) * TAU;
    const rb = R0 - 0.028;
    const x = rb * Math.cos(a), z = -rb * Math.sin(a);
    main.addBolt('steel', [x, 0.034, z], [x, 0.048, z], 0.008);
    const rbTop = R1 - 0.028;
    const xt = rbTop * Math.cos(a), zt = -rbTop * Math.sin(a);
    main.addBolt('steel', [xt, h - 0.030, zt], [xt, h - 0.044, zt], 0.008);
  }

  // 4 diagonal boom-reel canisters (捲桿盒) at 45°, 135°, 225°, 315°
  const yBoom = Math.min(0.45, h * 0.90);
  for (let q = 0; q < 4; q++) {
    const ang = (q + 0.5) * (PI * 0.5); // 45, 135, 225, 315 deg
    const ca = Math.cos(ang), sa = Math.sin(ang);
    const rx = ca, rz = -sa;
    const tx = sa, tz = ca;

    // Reel housing box nestled between rCore and R*0.985
    const rBox = R * 0.82;
    const bx = rx * rBox, bz = rz * rBox;
    const boxY = h * 0.50;
    const boxH = h * 0.76;
    main.addChamferBox('paint_a', bx, boxY, bz, R * 0.24, boxH, R * 0.26, 0.014, ang);

    // Side-mounted cylindrical tape-reel drum & coral-orange drive cap
    const drumA = [bx - tx * (R * 0.145), boxY - 0.04, bz - tz * (R * 0.145)];
    const drumB = [bx + tx * (R * 0.145), boxY - 0.04, bz + tz * (R * 0.145)];
    main.addCylinder('dark_metal', drumA, drumB, 0.072, 0.072, 16, true, true);
    const capA = [bx + tx * (R * 0.145), boxY - 0.04, bz + tz * (R * 0.145)];
    const capB = [bx + tx * (R * 0.175), boxY - 0.04, bz + tz * (R * 0.175)];
    main.addCylinder('paint_b', capA, capB, 0.056, 0.048, 12, false, true);

    // Deployment throat nozzle at y = yBoom pointing radially outward along diagonal
    const nozA = [rx * (R * 0.82), yBoom, rz * (R * 0.82)];
    const nozB = [rx * (R * 0.985), yBoom, rz * (R * 0.985)];
    main.addCylinder('dark_metal', nozA, nozB, 0.036, 0.032, 10, false, true);
    main.addCylinder('paint_b', [rx * (R * 0.94), yBoom, rz * (R * 0.94)], [rx * (R * 0.98), yBoom, rz * (R * 0.98)], 0.040, 0.040, 10, true, true);

    // Lightweight carbon-fiber structural struts bracing the reel box to flanges
    for (const side of [-1, 1]) {
      const pBot = [rx * (R * 0.88) + tx * side * 0.085, 0.036, rz * (R * 0.88) + tz * side * 0.085];
      const pTop = [rx * (R * 0.88) + tx * side * 0.085, h - 0.032, rz * (R * 0.88) + tz * side * 0.085];
      main.addCylinder('carbon', pBot, pTop, 0.011, 0.011, 8, false, false);
    }

    // Tension retention cable crisscrossing reel box
    const c1 = [rx * (R * 0.93) - tx * 0.07, 0.07, rz * (R * 0.93) - tz * 0.07];
    const c2 = [rx * (R * 0.93) + tx * 0.07, h - 0.07, rz * (R * 0.93) + tz * 0.07];
    main.addCylinder('cable', c1, c2, 0.004, 0.004, 6, false, false);
  }

  // 4 Folded-fabric sail stowage cassettes (摺疊布料收納包) + riveted bands between reel boxes (0°, 90°, 180°, 270°)
  for (let q = 0; q < 4; q++) {
    const aMid = q * (PI * 0.5);
    const aSpan = 0.56;
    const yLo = 0.075, yHi = h - 0.075;
    // Pleated folded-fabric surface curving around the core bay
    main.addGrid('fabric', 10, 8, (u, v) => {
      const a = aMid + (u - 0.5) * aSpan;
      const y = yLo + v * (yHi - yLo);
      const edgeTaper = Math.sin(u * PI) * Math.sin(v * PI);
      const pleat = Math.sin(v * PI * 5.0) * 0.010 * Math.sin(u * PI);
      const rad = rCore + 0.012 + (R * 0.21) * Math.pow(edgeTaper, 0.45) + pleat;
      return [rad * Math.cos(a), y, -rad * Math.sin(a)];
    }, (u, v) => [u * R * aSpan, v * (yHi - yLo)], false);

    // Two riveted aluminum retention straps hugging each fabric sail pack
    for (const vf of [0.30, 0.70]) {
      const yStrap = yLo + vf * (yHi - yLo);
      const sPts = [], sNorms = [];
      for (let s = 0; s <= 6; s++) {
        const u = s / 6;
        const a = aMid + (u - 0.5) * (aSpan + 0.06);
        const edgeTaper = Math.sin(Math.max(0, Math.min(1, u)) * PI) * Math.sin(vf * PI);
        const rad = rCore + 0.018 + (R * 0.21) * Math.pow(edgeTaper, 0.45);
        sPts.push([rad * Math.cos(a), yStrap, -rad * Math.sin(a)]);
        sNorms.push([Math.cos(a), 0, -Math.sin(a)]);
      }
      main.addStrap('bare_alu', sPts, sNorms, 0.024, 0.005, false);
      // Rivets on each strap
      for (const idx of [1, 3, 5]) {
        const p = sPts[idx], n = sNorms[idx];
        main.addBolt('steel', v3Add(p, v3Scale(n, 0.004)), v3Add(p, v3Scale(n, 0.010)), 0.005);
      }
    }

    // Coral-orange quick-release rip-cord bar at center of fabric pack
    const ca = Math.cos(aMid), sa = Math.sin(aMid);
    const barR = R * 0.945;
    main.addCylinder(
      'paint_b',
      [barR * ca, yLo + 0.03, -barR * sa],
      [barR * ca, yHi - 0.03, -barR * sa],
      0.008, 0.008, 6, true, true
    );
  }

  // ---- 'open' Group: 4 diagonal 9 m carbon booms + 4 double-sided triangular foil_silver sails at y=0.45 ----
  const open = createBuilder();
  const rBoomStart = R * 0.84;
  const boomLen = 9.0;
  const rBoomEnd = rBoomStart + boomLen;

  for (let q = 0; q < 4; q++) {
    const ang = (q + 0.5) * (PI * 0.5);
    const rx = Math.cos(ang), rz = -Math.sin(ang);
    const tx = Math.sin(ang), tz = Math.cos(ang);

    // Main lightweight carbon-fiber tubular boom (tapered from 0.028m to 0.016m)
    const pStart = [rx * rBoomStart, yBoom, rz * rBoomStart];
    const pMid = [rx * (rBoomStart + boomLen * 0.5), yBoom, rz * (rBoomStart + boomLen * 0.5)];
    const pEnd = [rx * rBoomEnd, yBoom, rz * rBoomEnd];
    open.addCylinder('carbon', pStart, pMid, 0.028, 0.022, 8, false, false);
    open.addCylinder('carbon', pMid, pEnd, 0.022, 0.016, 8, false, true);

    // Parallel secondary slender carbon truss spine slightly below boom with diagonal struts for first 3m
    const pLowStart = [rx * (rBoomStart + 0.04), yBoom - 0.09, rz * (rBoomStart + 0.04)];
    const pLowEnd = [rx * (rBoomStart + 3.2), yBoom - 0.012, rz * (rBoomStart + 3.2)];
    open.addCylinder('carbon', pLowStart, pLowEnd, 0.010, 0.007, 6, true, true);
    for (let k = 0; k < 5; k++) {
      const f0 = k / 5, f1 = (k + 0.5) / 5;
      const a0 = [rx * (rBoomStart + 0.2 + f0 * 2.8), yBoom, rz * (rBoomStart + 0.2 + f0 * 2.8)];
      const b0 = [rx * (rBoomStart + 0.2 + f1 * 2.8), yBoom - 0.085 * (1 - f1), rz * (rBoomStart + 0.2 + f1 * 2.8)];
      open.addCylinder('carbon', a0, b0, 0.006, 0.006, 6, false, false);
    }

    // 9 Stainless-steel spreader/batten rings along the 9m boom
    for (let k = 1; k <= 9; k++) {
      const rRing = rBoomStart + k * 0.92;
      const radR = 0.032 - (k / 9) * 0.010;
      open.addCylinder(
        'steel',
        [rx * (rRing - 0.025), yBoom, rz * (rRing - 0.025)],
        [rx * (rRing + 0.025), yBoom, rz * (rRing + 0.025)],
        radR, radR, 8, true, true
      );
    }

    // Coral-orange tip pulley fitting & tensioner
    open.addCylinder('paint_b', [rx * (rBoomEnd - 0.08), yBoom, rz * (rBoomEnd - 0.08)], [rx * (rBoomEnd + 0.05), yBoom, rz * (rBoomEnd + 0.05)], 0.024, 0.018, 8, true, true);
    open.addCylinder('bare_alu', [rx * rBoomEnd - tx * 0.045, yBoom, rz * rBoomEnd - tz * 0.045], [rx * rBoomEnd + tx * 0.045, yBoom, rz * rBoomEnd + tz * 0.045], 0.009, 0.009, 6, true, true);
  }

  // 4 Triangular double-sided foil_silver thin sails at y = 0.45
  const N = 9; // 81 tris per side x 2 sides x 4 sails = 648 tris
  const rSailIn = R + 0.16;
  const rSailOut = rBoomEnd - 0.18;
  const sailGap = 0.075; // realistic clearance gap from diagonal booms

  for (let q = 0; q < 4; q++) {
    const a0 = (q + 0.5) * (PI * 0.5);
    const a1 = a0 + PI * 0.5;
    const aMid = a0 + PI * 0.25;

    // 3 vertices of quadrant triangle (with clean gap from booms)
    const d0 = [Math.cos(a0), 0, -Math.sin(a0)];
    const d1 = [Math.cos(a1), 0, -Math.sin(a1)];
    const dM = [Math.cos(aMid), 0, -Math.sin(aMid)];
    // Unit normals inward from booms a0 and a1
    const n0In = [-Math.sin(a0), 0, -Math.cos(a0)]; // points toward aMid
    const n1In = [Math.sin(a1), 0, Math.cos(a1)];   // points toward aMid

    const V0 = [dM[0] * rSailIn, yBoom, dM[2] * rSailIn];
    const V1 = [d0[0] * rSailOut + n0In[0] * sailGap, yBoom, d0[2] * rSailOut + n0In[2] * sailGap];
    const V2 = [d1[0] * rSailOut + n1In[0] * sailGap, yBoom, d1[2] * rSailOut + n1In[2] * sailGap];

    // Precompute grid points for subtle scalloped catenary edge + realistic foil ripple
    const topPts = [];
    const botPts = [];
    for (let i = 0; i <= N; i++) {
      topPts[i] = [];
      botPts[i] = [];
      for (let j = 0; j <= N - i; j++) {
        const u = i / N;
        const v = j / N;
        const w = 1 - u - v;
        let px = w * V0[0] + u * V1[0] + v * V2[0];
        let pz = w * V0[2] + u * V1[2] + v * V2[2];

        // Scalloped catenary curve along outer edge (u+v -> 1)
        const outerFactor = (u + v) * (u + v);
        const edgeArch = 4 * u * v; // peaks at 1.0 at midpoint of outer edge
        const scallop = 0.22 * edgeArch * outerFactor;
        px -= dM[0] * scallop;
        pz -= dM[2] * scallop;

        // Subtle realistic tensioned-membrane ripple (±1.2 cm)
        const interior = Math.sin(w * PI) * Math.sin(u * PI) * Math.sin(v * PI);
        const ripple = 0.014 * Math.sin((u + v) * PI * 6.0) * (0.35 + interior);
        const py = yBoom + ripple;

        topPts[i][j] = [px, py + 0.0018, pz];
        botPts[i][j] = [px, py - 0.0018, pz];
      }
    }

    // Emit BOTH top (+Y) and bottom (-Y) faces with true opposite winding and normals
    for (let i = 0; i < N; i++) {
      for (let j = 0; j < N - i; j++) {
        const tA = topPts[i][j], tB = topPts[i + 1][j], tC = topPts[i][j + 1];
        open.addFlatTri('foil_silver', tA, tB, tC, [tA[0], tA[2]], [tB[0], tB[2]], [tC[0], tC[2]]);
        const bA = botPts[i][j], bB = botPts[i + 1][j], bC = botPts[i][j + 1];
        open.addFlatTri('foil_silver', bA, bC, bB, [bA[0], bA[2]], [bC[0], bC[2]], [bB[0], bB[2]]);

        if (i + j + 2 <= N) {
          const tD = topPts[i + 1][j + 1];
          open.addFlatTri('foil_silver', tB, tD, tC, [tB[0], tB[2]], [tD[0], tD[2]], [tC[0], tC[2]]);
          const bD = botPts[i + 1][j + 1];
          open.addFlatTri('foil_silver', bB, bC, bD, [bB[0], bB[2]], [bC[0], bC[2]], [bD[0], bD[2]]);
        }
      }
    }

    // Corner tension cables anchoring sail vertices to hub and boom tips
    const pHubAnchor = [dM[0] * (R * 0.88), yBoom, dM[2] * (R * 0.88)];
    const pTip0 = [d0[0] * rBoomEnd, yBoom, d0[2] * rBoomEnd];
    const pTip1 = [d1[0] * rBoomEnd, yBoom, d1[2] * rBoomEnd];
    open.addCylinder('cable', pHubAnchor, V0, 0.004, 0.004, 6, false, false);
    open.addCylinder('cable', pTip0, V1, 0.004, 0.004, 6, false, false);
    open.addCylinder('cable', pTip1, V2, 0.004, 0.004, 6, false, false);

    // Coral-orange ripstop corner reinforcement tabs at sail vertices
    open.addCylinder('paint_b', [V0[0], yBoom - 0.005, V0[2]], [V0[0], yBoom + 0.005, V0[2]], 0.042, 0.042, 6, true, true);
    open.addCylinder('paint_b', [V1[0], yBoom - 0.005, V1[2]], [V1[0], yBoom + 0.005, V1[2]], 0.045, 0.045, 6, true, true);
    open.addCylinder('paint_b', [V2[0], yBoom - 0.005, V2[2]], [V2[0], yBoom + 0.005, V2[2]], 0.045, 0.045, 6, true, true);
  }

  const root = main.toGroup(T, 'sail');
  root.add(open.toGroup(T, 'open'));
  return root;
}

// ============================================================================
// 2. bag — 著陸氣囊 (Side-mounted, h=0.8, depth=0.2)
// Stowed: folded fabric pack + dual inflation gas bottles + riveted retention straps
// 'open': 3 mutually-squished spherical airbags (fabric, r~0.6, seams & straps), centered ~z=0.65
// ============================================================================
function buildBag(T, d) {
  const h = (d && typeof d.h === 'number') ? d.h : 0.8;
  const depth = (d && typeof d.depth === 'number') ? d.depth : 0.2;
  const w = 0.48;

  const main = createBuilder();

  // Mounting baseplate flush at z=0, y in [0, h]
  main.addChamferBox('bare_alu', 0, h * 0.5, 0.016, w, h, 0.032, 0.012);
  // Secondary painted armor backing tray
  main.addChamferBox('paint_a', 0, h * 0.5, 0.040, w - 0.04, h - 0.05, 0.036, 0.010);

  // 8 Steel mounting bolts along the baseplate perimeter
  for (const sx of [-1, 1]) {
    for (const fy of [0.08, 0.36, 0.64, 0.92]) {
      const bx = sx * (w * 0.44);
      const by = h * fy;
      main.addBolt('steel', [bx, by, 0.030], [bx, by, 0.044], 0.008);
    }
  }

  // Lightweight carbon-fiber side cradle rails
  for (const sx of [-1, 1]) {
    const rx = sx * (w * 0.42);
    main.addCylinder('carbon', [rx, 0.04, 0.055], [rx, h - 0.04, 0.055], 0.012, 0.012, 8, true, true);
    main.addCylinder('carbon', [rx, 0.06, 0.025], [rx, 0.06, 0.145], 0.009, 0.009, 6, false, true);
    main.addCylinder('carbon', [rx, h - 0.06, 0.025], [rx, h - 0.06, 0.145], 0.009, 0.009, 6, false, true);
    main.addCylinder('carbon', [rx, 0.06, 0.145], [rx, h - 0.06, 0.145], 0.009, 0.009, 6, false, false);
  }

  // Two high-pressure inflation gas bottles (充氣瓶) mounted horizontally at the bottom (y=0.11 & y=0.20)
  for (let i = 0; i < 2; i++) {
    const by = 0.095 + i * 0.095;
    const bz = 0.115;
    const rCyl = 0.042;
    const halfL = 0.155;
    // Cylinder body along X axis
    main.addLathe('paint_b', [
      [0, -halfL],
      [rCyl * 0.65, -halfL + 0.008],
      [rCyl * 0.95, -halfL + 0.024],
      [rCyl, -halfL + 0.042],
      [rCyl, halfL - 0.042],
      [rCyl * 0.95, halfL - 0.024],
      [rCyl * 0.65, halfL - 0.008],
      [0, halfL],
    ], 20, 0, by, bz, 'x');

    // Carbon filament overwrap band around bottle middle
    main.addLathe('carbon', [
      [rCyl + 0.002, -0.075],
      [rCyl + 0.002, 0.075],
    ], 20, 0, by, bz, 'x');

    // Valve neck & pyrotechnic initiator on +X side
    main.addCylinder('steel', [halfL - 0.004, by, bz], [halfL + 0.036, by, bz], 0.015, 0.012, 8, false, true);
    main.addCylinder('dark_metal', [halfL + 0.012, by, bz], [halfL + 0.028, by, bz], 0.020, 0.020, 6, true, true);

    // Riveted bottle mounting clamps
    for (const cx of [-0.085, 0.085]) {
      main.addLathe('bare_alu', [
        [rCyl + 0.004, cx - 0.009],
        [rCyl + 0.004, cx + 0.009],
      ], 16, 0, by, bz, 'x');
    }
  }

  // Braided stainless/cable fill manifold running from both bottle valves up into the folded airbag pack
  main.addTube('steel', [
    [0.175, 0.095, 0.115],
    [0.195, 0.145, 0.125],
    [0.175, 0.190, 0.115],
  ], 0.008, 8, true, true);
  main.addTube('cable', [
    [0.192, 0.155, 0.125],
    [0.198, 0.260, 0.135],
    [0.145, 0.330, 0.125],
    [0.060, 0.360, 0.115],
  ], 0.009, 8, true, true);
  // Central inflation manifold block
  main.addChamferBox('dark_metal', 0, 0.34, 0.090, 0.11, 0.07, 0.065, 0.008);

  // Folded fabric airbag pack (摺好的布包) in upper bay: y in [0.26, 0.76], z in [0.055, depth]
  const yPackLo = 0.26, yPackHi = h - 0.035;
  const xPackHalf = 0.185;
  const zPackBase = 0.055;
  const zPackMax = depth; // exact depth = 0.20

  // Front pleated cushion face
  main.addGrid('fabric', 14, 14, (u, v) => {
    const x = (u - 0.5) * 2 * xPackHalf;
    const y = yPackLo + v * (yPackHi - yPackLo);
    const domeU = Math.pow(Math.sin(u * PI), 0.35);
    const domeV = Math.pow(Math.sin(v * PI), 0.35);
    const pleatY = Math.sin(v * PI * 6.0) * 0.009 * domeU;
    const pleatX = Math.sin(u * PI * 4.0) * 0.005 * domeV;
    const z = zPackBase + (zPackMax - zPackBase - 0.010) * domeU * domeV + Math.max(0, pleatY + pleatX);
    return [x, y, Math.min(zPackMax, z)];
  }, (u, v) => [u * 2 * xPackHalf, v * (yPackHi - yPackLo)], false);

  // Three riveted retention straps over the folded fabric pack
  for (const fv of [0.24, 0.52, 0.80]) {
    const ys = yPackLo + fv * (yPackHi - yPackLo);
    const sPts = [], sNorms = [];
    for (let i = 0; i <= 10; i++) {
      const u = i / 10;
      const x = (u - 0.5) * 2 * (xPackHalf + 0.015);
      const du = Math.pow(Math.sin(Math.max(0.01, Math.min(0.99, u)) * PI), 0.35);
      const dv = Math.pow(Math.sin(fv * PI), 0.35);
      const z = zPackBase + (zPackMax - zPackBase - 0.012) * du * dv;
      sPts.push([x, ys, z]);
      const nx = (u - 0.5) * 0.8;
      sNorms.push(v3Norm([nx, 0, 1]));
    }
    main.addStrap('bare_alu', sPts, sNorms, 0.024, 0.005, false);
    // Coral-orange center release buckle
    main.addChamferBox('paint_b', 0, ys, Math.min(zPackMax - 0.002, sPts[5][2] + 0.006), 0.052, 0.032, 0.012, 0.003);
    // Rivets along strap
    for (const ri of [2, 8]) {
      const p = sPts[ri], n = sNorms[ri];
      main.addBolt('steel', v3Add(p, v3Scale(n, 0.004)), v3Add(p, v3Scale(n, 0.010)), 0.0045);
    }
  }

  // Criss-cross tension lacing cords on pack sides
  main.addCylinder('cable', [-xPackHalf, yPackLo + 0.05, 0.11], [xPackHalf, yPackHi - 0.05, 0.11], 0.0035, 0.0035, 6, false, false);
  main.addCylinder('cable', [xPackHalf, yPackLo + 0.05, 0.11], [-xPackHalf, yPackHi - 0.05, 0.11], 0.0035, 0.0035, 6, false, false);

  // ---- 'open' Group: 3 mutually-squished spherical airbags (fabric, R~0.60, seams & reinforcing straps) ----
  const open = createBuilder();

  const Rbag = 0.60;
  const centers = [
    [0.0, h * 0.5 + 0.41, 0.65],      // Top lobe
    [-0.365, h * 0.5 - 0.21, 0.65],   // Bottom-left lobe
    [0.365, h * 0.5 - 0.21, 0.65],    // Bottom-right lobe
  ];

  function evalSquishedLobe(k, u, v) {
    // u in [0, 1] -> azimuth [0, TAU], v in [0, 1] -> polar [0, PI] south to north
    const th = u * TAU;
    const phi = v * PI;
    const sp = Math.sin(phi);
    const cp = -Math.cos(phi); // -1 at south pole, +1 at north pole

    const dir = [sp * Math.cos(th), cp, -sp * Math.sin(th)];
    // Subtle 8-gore fabric puffing
    const gorePuff = 1.0 + 0.022 * Math.pow(Math.abs(Math.sin(th * 4.0)), 0.75) * sp;
    const r0 = Rbag * gorePuff;

    const c = centers[k];
    let p = [c[0] + dir[0] * r0, c[1] + dir[1] * r0, c[2] + dir[2] * r0];

    // Smoothly squish against the other 2 lobes along their mutual contact planes
    for (let j = 0; j < 3; j++) {
      if (j === k) continue;
      const diff = v3Sub(centers[j], c);
      const dist = v3Len(diff);
      const n = [diff[0] / dist, diff[1] / dist, diff[2] / dist];
      const limit = dist * 0.5 - 0.006;
      const rel = v3Sub(p, c);
      const proj = v3Dot(rel, n);
      const clamped = smin(proj, limit, 0.14);
      const comp = proj - clamped;
      if (comp > 0) {
        // Compress along normal and slight constant-volume radial bulge perpendicular to n
        const perp = v3Sub(rel, v3Scale(n, proj));
        const pLen = v3Len(perp);
        const bulge = pLen > 1e-5 ? v3Scale(perp, (0.075 * comp) / pLen) : [0, 0, 0];
        p = v3Add(v3Sub(p, v3Scale(n, comp)), bulge);
      }
    }

    // Smoothly flatten back against mounting hardware at z = 0.16 so nothing clips through z=0
    p[2] = smax(p[2], 0.16, 0.12);
    return p;
  }

  function evalLobeNormal(k, u, v) {
    const eps = 0.008;
    const u1 = (u + eps) % 1;
    const v0 = Math.max(0.01, Math.min(0.99, v));
    const v1 = Math.min(0.995, v0 + eps);
    const p = evalSquishedLobe(k, u, v0);
    const pu = evalSquishedLobe(k, u1, v0);
    const pv = evalSquishedLobe(k, u, v1);
    return v3Norm(v3Cross(v3Sub(pu, p), v3Sub(pv, p)), v3Norm(v3Sub(p, centers[k])));
  }

  // Build the 3 squished airbag lobes
  for (let k = 0; k < 3; k++) {
    open.addGrid(
      'fabric',
      24,
      14,
      (u, v) => evalSquishedLobe(k, u, v),
      (u, v) => [u * TAU * Rbag, v * PI * Rbag],
      true
    );

    // 4 stitched meridian seam welts (縫線) conforming to the squished lobe surface
    for (let s = 0; s < 4; s++) {
      const uSeam = s / 4 + 0.125;
      const pts = [], nms = [];
      for (let m = 1; m <= 11; m++) {
        const vf = m / 12;
        pts.push(evalSquishedLobe(k, uSeam, vf));
        nms.push(evalLobeNormal(k, uSeam, vf));
      }
      open.addStrap('paint_a', pts, nms, 0.022, 0.007, false);
    }

    // Equatorial heavy coral-orange reinforcing webbing belt (補強帶) around each lobe
    const eqPts = [], eqNms = [];
    const nEq = 20;
    for (let i = 0; i < nEq; i++) {
      const u = i / nEq;
      const vf = 0.50 + 0.06 * Math.sin(u * TAU);
      eqPts.push(evalSquishedLobe(k, u, vf));
      eqNms.push(evalLobeNormal(k, u, vf));
    }
    open.addStrap('paint_b', eqPts, eqNms, 0.052, 0.010, true);

    // Secondary carbon abrasion reinforcing band crossing the front impact face
    const frPts = [], frNms = [];
    for (let i = 0; i <= 10; i++) {
      const vf = 0.14 + (i / 10) * 0.72;
      const u = 0.75; // front +Z meridian (-sin(3pi/2) = +1)
      frPts.push(evalSquishedLobe(k, u, vf));
      frNms.push(evalLobeNormal(k, u, vf));
    }
    open.addStrap('carbon', frPts, frNms, 0.044, 0.009, false);

    // Polar valve cap at north and south pole of each lobe
    const pTop = evalSquishedLobe(k, 0, 0.995);
    open.addCylinder('dark_metal', [pTop[0], pTop[1] - 0.015, pTop[2]], [pTop[0], pTop[1] + 0.015, pTop[2]], 0.055, 0.048, 10, false, true);
  }

  // Inter-lobe tension restraint cables & anchor tethers connecting the 3 airbags back to the mounting frame
  const triadAnchors = [
    [0, h * 0.5 + 0.28, 0.17],
    [-0.17, h * 0.5 - 0.14, 0.17],
    [0.17, h * 0.5 - 0.14, 0.17],
  ];
  for (let k = 0; k < 3; k++) {
    const c = centers[k];
    const nextC = centers[(k + 1) % 3];
    // Front lacing cable tying adjacent lobes together
    const pA = [c[0] * 0.85, c[1] * 0.92 + h * 0.04, 1.18];
    const pB = [nextC[0] * 0.85, nextC[1] * 0.92 + h * 0.04, 1.18];
    open.addCylinder('cable', pA, pB, 0.008, 0.008, 6, true, true);
    // Side restraint tethers anchoring each lobe back to the spacecraft pack
    const rim = [c[0] * 1.15, c[1], 0.55];
    open.addCylinder('cable', triadAnchors[k], rim, 0.007, 0.007, 6, true, true);
    // Steel tie-down ring on rim
    open.addCylinder('steel', [rim[0] - 0.015, rim[1], rim[2]], [rim[0] + 0.015, rim[1], rim[2]], 0.022, 0.022, 8, true, true);
  }
  // Central inflation throat connecting stowed manifold (z=0.12) into the triad center (z=0.58)
  open.addCylinder('fabric', [0, h * 0.5, 0.12], [0, h * 0.5, 0.55], 0.075, 0.11, 14, false, false);

  const root = main.toGroup(T, 'bag');
  root.add(open.toGroup(T, 'open'));
  return root;
}

// ============================================================================
// 3. rotor — 電動旋翼 (Side-mounted, h=0.5, depth=0.35)
// Stationary: motor/ESC mount + carbon truss arm from z=0 to z=0.95 + outrunner motor pod
// 'rotor' Group: origin [0, 0.5, 0.95], rotates around Y, 2 twisted carbon airfoil blades (r=0.85)
// ============================================================================
function buildRotor(T, d) {
  const h = (d && typeof d.h === 'number') ? d.h : 0.5;
  const depth = (d && typeof d.depth === 'number') ? d.depth : 0.35;
  const zHub = 0.95;
  const yHub = 0.5;

  const main = createBuilder();

  // Mounting flange flush at z=0, y in [0, h]
  main.addChamferBox('bare_alu', 0, h * 0.5, 0.018, 0.30, h, 0.036, 0.014);
  for (const sx of [-1, 1]) {
    for (const fy of [0.12, 0.50, 0.88]) {
      main.addBolt('steel', [sx * 0.12, h * fy, 0.034], [sx * 0.12, h * fy, 0.048], 0.008);
    }
  }

  // Avionics / ESC fairing housing extending to z = depth (0.35)
  main.addChamferBox('paint_a', 0, h * 0.50, 0.165, 0.22, h * 0.72, depth - 0.04, 0.024);
  // Coral-orange top inspection hatch & service latch
  main.addChamferBox('paint_b', 0, h * 0.86, 0.17, 0.15, 0.036, 0.18, 0.008);

  // Cooling fin ribs on both sides of ESC housing
  for (const sx of [-1, 1]) {
    for (let f = 0; f < 5; f++) {
      const fy = h * 0.28 + f * 0.052;
      main.addBox('dark_metal', sx * 0.114, fy, 0.17, 0.016, 0.014, 0.21);
    }
  }

  // Riveted aluminum clamping band wrapping the ESC housing
  const bandPts = [
    [-0.112, h * 0.14, 0.24],
    [-0.112, h * 0.86, 0.24],
    [0.112, h * 0.86, 0.24],
    [0.112, h * 0.14, 0.24],
  ];
  const bandNorms = [
    [-0.7, -0.7, 0],
    [-0.7, 0.7, 0],
    [0.7, 0.7, 0],
    [0.7, -0.7, 0],
  ];
  main.addStrap('bare_alu', bandPts, bandNorms, 0.028, 0.006, true);
  for (const sx of [-1, 1]) {
    for (const fy of [0.30, 0.50, 0.70]) {
      main.addBolt('steel', [sx * 0.112, h * fy, 0.24], [sx * 0.122, h * fy, 0.24], 0.0045);
    }
  }

  // Folded fabric thermal boot around boom exit from housing (z = 0.29..0.38)
  main.addLathe('fabric', [
    [0.095, 0.28],
    [0.088, 0.30],
    [0.098, 0.32],
    [0.082, 0.34],
    [0.092, 0.36],
    [0.072, 0.38],
  ], 18, 0, h * 0.56, 0, 'z');

  // Lightweight carbon-fiber triangular truss boom running continuously from z=0 to z=0.95
  const topL0 = [-0.095, h * 0.82, 0.02];
  const topR0 = [0.095, h * 0.82, 0.02];
  const bot0 = [0.0, h * 0.16, 0.02];

  const topL1 = [-0.068, yHub - 0.12, zHub - 0.03];
  const topR1 = [0.068, yHub - 0.12, zHub - 0.03];
  const bot1 = [0.0, yHub - 0.22, zHub - 0.03];

  main.addCylinder('carbon', topL0, topL1, 0.017, 0.013, 10, true, true);
  main.addCylinder('carbon', topR0, topR1, 0.017, 0.013, 10, true, true);
  main.addCylinder('carbon', bot0, bot1, 0.019, 0.014, 10, true, true);

  // Truss cross-bracing & CNC aluminum node collars along the exposed span (z = 0.35..0.92)
  const lerp3 = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const stations = [0.38, 0.56, 0.74, 0.92];
  for (let i = 0; i < stations.length; i++) {
    const t = stations[i];
    const pL = lerp3(topL0, topL1, t);
    const pR = lerp3(topR0, topR1, t);
    const pB = lerp3(bot0, bot1, t);

    // Triangular frame ribs
    main.addCylinder('carbon', pL, pR, 0.008, 0.008, 6, false, false);
    main.addCylinder('carbon', pL, pB, 0.008, 0.008, 6, false, false);
    main.addCylinder('carbon', pR, pB, 0.008, 0.008, 6, false, false);

    // Machined aluminum node sleeves
    main.addCylinder('bare_alu', lerp3(topL0, topL1, t - 0.025), lerp3(topL0, topL1, t + 0.025), 0.020, 0.020, 8, true, true);
    main.addCylinder('bare_alu', lerp3(topR0, topR1, t - 0.025), lerp3(topR0, topR1, t + 0.025), 0.020, 0.020, 8, true, true);
    main.addCylinder('bare_alu', lerp3(bot0, bot1, t - 0.025), lerp3(bot0, bot1, t + 0.025), 0.022, 0.022, 8, true, true);

    if (i < stations.length - 1) {
      const tNext = stations[i + 1];
      const nL = lerp3(topL0, topL1, tNext);
      const nR = lerp3(topR0, topR1, tNext);
      const nB = lerp3(bot0, bot1, tNext);
      main.addCylinder('carbon', pL, nB, 0.007, 0.007, 6, false, false);
      main.addCylinder('carbon', pR, nB, 0.007, 0.007, 6, false, false);
      main.addCylinder('cable', pL, nR, 0.0035, 0.0035, 6, false, false);
      main.addCylinder('cable', pR, nL, 0.0035, 0.0035, 6, false, false);
    }
  }

  // Braided 3-phase motor power cable running cleanly from ESC housing into motor pod
  main.addTube('cable', [
    [0.032, h * 0.24, 0.30],
    [0.028, h * 0.25, 0.55],
    [0.022, yHub - 0.23, 0.78],
    [0.015, yHub - 0.21, zHub - 0.05],
  ], 0.009, 8, true, true);

  // Brushless electric motor nacelle centered at (0, yHub - 0.13, zHub)
  main.addLathe('paint_a', [
    [0, yHub - 0.255],
    [0.035, yHub - 0.252],
    [0.068, yHub - 0.232],
    [0.088, yHub - 0.195],
    [0.092, yHub - 0.145],
    [0.082, yHub - 0.140],
  ], 28, 0, 0, zHub);

  // Dark-metal stator / outrunner bell with cooling vents
  main.addLathe('dark_metal', [
    [0.082, yHub - 0.145],
    [0.096, yHub - 0.138],
    [0.096, yHub - 0.055],
    [0.086, yHub - 0.045],
    [0.058, yHub - 0.042],
    [0.058, yHub - 0.020],
    [0.030, yHub - 0.020],
  ], 28, 0, 0, zHub);

  // Coral-orange high-visibility motor collar ring
  main.addLathe('paint_b', [
    [0.093, yHub - 0.156],
    [0.100, yHub - 0.150],
    [0.100, yHub - 0.130],
    [0.093, yHub - 0.124],
  ], 28, 0, 0, zHub);

  // 12 vertical cooling fins around motor nacelle
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * TAU;
    const fx = Math.cos(a) * 0.098;
    const fz = zHub - Math.sin(a) * 0.098;
    main.addBox('dark_metal', fx, yHub - 0.096, fz, 0.012, 0.072, 0.008, a);
  }

  // Stationary steel drive shaft rising smoothly up to y = 0.50 (inside rotor hub)
  main.addCylinder('steel', [0, yHub - 0.045, zHub], [0, yHub + 0.012, zHub], 0.020, 0.020, 14, false, true);

  // ---- 'rotor' Group: origin at [0, 0.5, 0.95], rotates around Y, 2 twisted carbon blades (r=0.85) ----
  const rot = createBuilder();

  // Machined aluminum blade-grip yoke & pitch bearing housings
  rot.addLathe('bare_alu', [
    [0.020, -0.024],
    [0.052, -0.024],
    [0.058, -0.016],
    [0.058, 0.024],
    [0.048, 0.032],
    [0.020, 0.032],
  ], 24);
  rot.addCylinder('bare_alu', [-0.115, 0.004, 0], [0.115, 0.004, 0], 0.026, 0.026, 12, true, true);

  // Pitch-control swash collar & linkage rods
  rot.addLathe('dark_metal', [
    [0.032, -0.042],
    [0.046, -0.042],
    [0.046, -0.028],
    [0.032, -0.028],
  ], 16);
  for (const sx of [-1, 1]) {
    rot.addCylinder('steel', [sx * 0.038, -0.035, sx * 0.026], [sx * 0.072, 0.004, sx * 0.034], 0.0045, 0.0045, 6, true, true);
    rot.addBolt('steel', [sx * 0.088, 0.026, 0], [sx * 0.088, 0.038, 0], 0.007);
    rot.addBolt('steel', [sx * 0.088, -0.018, 0], [sx * 0.088, -0.030, 0], 0.007);
  }

  // Aerodynamic spinner nosecone (paint_a + coral-orange tip)
  rot.addLathe('paint_a', [
    [0.052, 0.028],
    [0.052, 0.042],
    [0.044, 0.068],
    [0.028, 0.092],
  ], 24);
  rot.addLathe('paint_b', [
    [0.028, 0.092],
    [0.016, 0.106],
    [0, 0.114],
  ], 20);

  // Two twisted cambered airfoil carbon-fiber blades extending to exact radius 0.85
  const rRoot = 0.095;
  const rTip = 0.85;
  const nSpan = 16;
  const nProf = 14; // points around closed airfoil

  // Precompute normalized cambered airfoil section (s in [0, 1] from TE -> upper -> LE -> lower -> TE)
  const profC = [];
  const profT = [];
  for (let i = 0; i <= nProf; i++) {
    const th = (i / nProf) * TAU; // 0 at TE, PI at LE
    const x01 = 0.5 * (1 + Math.cos(th)); // 1 at TE, 0 at LE
    // NACA-style thickness distribution + slight camber
    const yt = 5 * 0.13 * (
      0.2969 * Math.sqrt(Math.max(1e-5, x01))
      - 0.1260 * x01
      - 0.3516 * x01 * x01
      + 0.2843 * x01 * x01 * x01
      - 0.1015 * x01 * x01 * x01 * x01
    );
    const yc = 0.035 * Math.sin(x01 * PI);
    const sign = i < nProf / 2 ? 1 : (i === nProf / 2 || i === 0 || i === nProf ? 0 : -1);
    profC.push(x01 - 0.30); // quarter-chord pitch axis at c=0
    profT.push(yc + sign * Math.max(0.006, yt));
  }

  function evalBladePoint(bladeSign, spanFrac, profIdx) {
    const r = rRoot + spanFrac * (rTip - rRoot);
    // Chord planform: widens quickly after root shank, tapers smoothly to swept tip
    const rootBlend = Math.min(1, spanFrac / 0.16);
    const tipTaper = 1.0 - 0.38 * Math.pow(spanFrac, 1.35);
    const chord = (0.044 + 0.074 * Math.sin(rootBlend * PI * 0.5)) * tipTaper;
    // Tip rounding on outer 4%
    const tipRound = spanFrac > 0.94 ? Math.sqrt(Math.max(0.08, 1 - Math.pow((spanFrac - 0.94) / 0.06, 2))) : 1.0;
    const effChord = chord * (0.45 + 0.55 * tipRound);
    const thickScale = (1.35 - 0.55 * rootBlend) * (0.4 + 0.6 * tipRound);

    // Aerodynamic twist: 22 deg at root washing out to 6 deg at tip
    const pitchDeg = 22.0 - 16.0 * Math.pow(spanFrac, 0.85);
    const alpha = pitchDeg * (PI / 180);
    const ca = Math.cos(alpha), sa = Math.sin(alpha);

    const c = profC[profIdx] * effChord;
    const t = profT[profIdx] * effChord * thickScale;

    // Leading edge (-Z) tilted UP (+Y) for positive lift
    const zLocal = c * ca + t * sa;
    const yLocal = -c * sa + t * ca + 0.004 + 0.012 * spanFrac * spanFrac; // subtle pre-cone

    // Blade 2 is rotated 180 deg around Y: (x, y, z) -> (-x, y, -z)
    return [bladeSign * r, yLocal, bladeSign * zLocal];
  }

  for (const bladeSign of [1, -1]) {
    // Main carbon blade (spanFrac 0.0 .. 0.90)
    const nMain = 14;
    rot.addGrid('carbon', nMain, nProf, (u, v, iu, iv) => {
      const sf = (iu / nMain) * 0.90;
      return evalBladePoint(bladeSign, sf, iv);
    }, (u, v) => [u * (rTip - rRoot) * 0.90, v * 0.24], false);

    // High-visibility coral-orange blade tip stripe (spanFrac 0.90 .. 1.00)
    const nTip = 3;
    rot.addGrid('paint_b', nTip, nProf, (u, v, iu, iv) => {
      const sf = 0.90 + (iu / nTip) * 0.10;
      return evalBladePoint(bladeSign, sf, iv);
    }, (u, v) => [u * (rTip - rRoot) * 0.10, v * 0.16], false);

    // Closed tip cap at r = 0.85 (outward normal along bladeSign * +X)
    const tipRing = [];
    let cy = 0, cz = 0;
    for (let iv = 0; iv < nProf; iv++) {
      const pt = evalBladePoint(bladeSign, 1.0, iv);
      tipRing.push(pt);
      cy += pt[1]; cz += pt[2];
    }
    const tipCenter = [bladeSign * rTip, cy / nProf, cz / nProf];
    for (let iv = 0; iv < nProf; iv++) {
      const p1 = tipRing[iv];
      const p2 = tipRing[(iv + 1) % nProf];
      // Verified outward: (center, p2, p1)
      rot.addFlatTri('paint_b', tipCenter, p2, p1, [0, 0], [p2[2], p2[1]], [p1[2], p1[1]]);
    }

    // Stainless-steel leading-edge erosion strip along outer 65% of blade
    const lePts = [];
    for (let k = 0; k <= 8; k++) {
      const sf = 0.28 + (k / 8) * 0.68;
      lePts.push(evalBladePoint(bladeSign, sf, nProf / 2));
    }
    rot.addTube('steel', lePts, 0.0045, 6, true, true);
  }

  const root = main.toGroup(T, 'rotor');
  const rotorGrp = rot.toGroup(T, 'rotor');
  rotorGrp.position.set(0, yHub, zHub);
  root.add(rotorGrp);
  return root;
}

// ============================================================================
// 4. balloon — 高空氣球 (Top-mounted, h=0.6, r0=0.5)
// Stowed: stowage drum + inflation gas cylinders + folded liner + riveted straps
// 'open': 9m-diameter plump teardrop balloon (fabric, 16 seams), bottom at y=6, 8 cords to drum top
// ============================================================================
function buildBalloon(T, d, r0, r1) {
  const h = (d && typeof d.h === 'number') ? d.h : 0.6;
  const R0 = (typeof r0 === 'number') ? r0 : ((d && typeof d.r0 === 'number') ? d.r0 : 0.5);

  const main = createBuilder();

  // Flat 48-seg bottom mating flange (exact y=0, radius R0)
  main.addLathe('bare_alu', [
    [0, 0],
    [R0, 0],
    [R0, 0.024],
    [R0 - 0.014, 0.040],
    [R0 * 0.88, 0.040],
    [R0 * 0.88, 0.056],
    [0, 0.056],
  ], 48);

  // Main cylindrical stowage drum with recessed upper deployment well (paint_a)
  main.addLathe('paint_a', [
    [R0 * 0.94, 0.040],
    [R0 * 0.96, 0.058],
    [R0 * 0.96, h - 0.065],
    [R0 * 0.92, h - 0.045],
    [R0 * 0.84, h - 0.045],
    [R0 * 0.82, h - 0.24],
    [0, h - 0.24],
  ], 48);

  // Coral-orange top deployment lip collar (y up to exact h = 0.60)
  main.addLathe('paint_b', [
    [R0 * 0.84, h - 0.048],
    [R0 * 0.95, h - 0.048],
    [R0 * 0.985, h - 0.032],
    [R0 * 0.985, h - 0.010],
    [R0 * 0.95, h],
    [R0 * 0.84, h],
    [R0 * 0.83, h - 0.048],
  ], 48);

  // Bottom flange bolts
  const nBolts = Math.max(12, Math.min(24, Math.round(R0 * 32)));
  for (let i = 0; i < nBolts; i++) {
    const a = (i / nBolts) * TAU;
    const rb = R0 - 0.026;
    const x = rb * Math.cos(a), z = -rb * Math.sin(a);
    main.addBolt('steel', [x, 0.036, z], [x, 0.050, z], 0.008);
  }

  // 4 high-pressure helium inflation gas bottles (氣瓶) mounted vertically in external recessed cradles
  for (let q = 0; q < 4; q++) {
    const ang = q * (PI * 0.5) + PI * 0.25;
    const rCylPos = R0 * 0.84;
    const bx = rCylPos * Math.cos(ang), bz = -rCylPos * Math.sin(ang);
    const rBottle = R0 * 0.125;

    // Bottle body (paint_b)
    main.addLathe('paint_b', [
      [0, 0.065],
      [rBottle * 0.85, 0.082],
      [rBottle, 0.11],
      [rBottle, h - 0.14],
      [rBottle * 0.82, h - 0.105],
      [rBottle * 0.35, h - 0.088],
      [0, h - 0.085],
    ], 16, bx, 0, bz);

    // Carbon filament overwrap sleeve
    main.addLathe('carbon', [
      [rBottle + 0.003, 0.16],
      [rBottle + 0.003, h - 0.19],
    ], 16, bx, 0, bz);

    // Valve neck & pressure regulator feeding inward into deployment well
    main.addCylinder('steel', [bx, h - 0.090, bz], [bx, h - 0.058, bz], 0.015, 0.013, 8, false, true);
    main.addTube('steel', [
      [bx, h - 0.068, bz],
      [bx * 0.72, h - 0.068, bz * 0.72],
      [bx * 0.52, h - 0.16, bz * 0.52],
    ], 0.008, 6, true, true);

    // Two riveted aluminum bottle clamp straps
    for (const fy of [0.32, 0.64]) {
      main.addLathe('bare_alu', [
        [rBottle + 0.006, h * fy - 0.010],
        [rBottle + 0.006, h * fy + 0.010],
      ], 16, bx, 0, bz);
    }
  }

  // 8 Lightweight carbon-fiber vertical ribs + riveted seam strips & 8 top anchor cleats for cords
  const cleatRadius = R0 * 0.89;
  const cleatY = h - 0.018;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const ca = Math.cos(a), sa = Math.sin(a);
    const rx = ca, rz = -sa;

    // Carbon rib on drum exterior
    main.addCylinder('carbon', [rx * (R0 * 0.968), 0.042, rz * (R0 * 0.968)], [rx * (R0 * 0.968), h - 0.045, rz * (R0 * 0.968)], 0.011, 0.011, 6, false, false);

    // Top rim steel/alu shroud-line anchor cleat at y = h - 0.006
    const cx = rx * cleatRadius, cz = rz * cleatRadius;
    main.addChamferBox('bare_alu', cx, cleatY - 0.008, cz, 0.040, 0.022, 0.040, 0.004, a);
    main.addCylinder('steel', [cx, cleatY, cz], [cx, cleatY + 0.016, cz], 0.010, 0.008, 6, false, true);

    // Rivets along alternating seam straps
    if (i % 2 === 0) {
      for (const fy of [0.22, 0.42, 0.62, 0.80]) {
        const rr = R0 * 0.965;
        main.addBolt('steel', [rx * rr, h * fy, rz * rr], [rx * (rr + 0.010), h * fy, rz * (rr + 0.010)], 0.005);
      }
    }
  }

  // Circumferential riveted aluminum band around mid-drum
  const midPts = [], midNorms = [];
  for (let i = 0; i < 24; i++) {
    const a = (i / 24) * TAU;
    const rr = R0 * 0.962;
    midPts.push([rr * Math.cos(a), h * 0.48, -rr * Math.sin(a)]);
    midNorms.push([Math.cos(a), 0, -Math.sin(a)]);
  }
  main.addStrap('bare_alu', midPts, midNorms, 0.028, 0.005, true);

  // Pleated folded-fabric reserve/liner cushion sitting inside the top stowage well (rad decreases with v -> +Y outward)
  const rWell = R0 * 0.80;
  main.addGrid('fabric', 24, 6, (u, v) => {
    const th = u * TAU;
    const rv = 1 - v;
    const rad = rv * rWell;
    const pleat = 0.014 * Math.sin(th * 8.0) * Math.sin(rv * PI) + 0.008 * Math.cos(rv * PI * 4.0);
    const y = (h - 0.14) + 0.055 * (1 - rv * rv) + pleat;
    return [rad * Math.cos(th), y, -rad * Math.sin(th)];
  }, (u, v) => [u * TAU * rWell * 0.5, (1 - v) * rWell], true);

  // ---- 'open' Group: 9m diameter plump teardrop balloon (fabric, 16 seams), bottom at y=6, 8 cords ----
  const open = createBuilder();

  const yBot = 6.0;
  const rMax = 4.50; // exact 9.0 m diameter!
  const yEquator = 12.0; // bottom taper 6.0 -> 12.0, plump hemisphere 12.0 -> 16.5
  const rNadir = 0.52;
  const nGores = 16;

  function evalBalloonProfile(t) {
    // t in [0, 1]
    if (t <= 0.57) {
      const s = t / 0.57;
      const y = yBot + (yEquator - yBot) * s;
      const r = rNadir + (rMax - rNadir) * Math.pow(Math.sin(s * PI * 0.5), 1.35);
      return [r, y];
    }
    const phi = ((t - 0.57) / 0.43) * (PI * 0.5);
    const y = yEquator + rMax * Math.sin(phi);
    const r = rMax * Math.cos(phi);
    return [r, y];
  }

  function evalBalloonPoint(u, v) {
    const th = u * TAU;
    const [rBase, y] = evalBalloonProfile(v);
    // 16 scalloped gores (bulging outward between the 16 seam lines)
    const g = u * nGores;
    const f = g - Math.floor(g);
    const bulge = Math.sin(f * PI);
    const envFade = Math.sin(v * PI);
    const r = rBase * (1.0 - 0.020 * (1.0 - bulge) * envFade);
    return [r * Math.cos(th), y, -r * Math.sin(th)];
  }

  // Main 16-gore envelope: 48 circum segs (3 per gore) x 18 vertical rings = 1,728 tris
  open.addGrid(
    'fabric',
    48,
    18,
    (u, v) => evalBalloonPoint(u, v),
    (u, v) => [u * TAU * rMax, v * 12.5],
    true
  );

  // 16 Raised meridional seam load-tapes (16 道縫線) following the 16 gore valleys
  for (let g = 0; g < nGores; g++) {
    const uSeam = g / nGores;
    const th = uSeam * TAU;
    const ct = Math.cos(th), st = Math.sin(th);
    const pts = [], nms = [];
    const nSeg = 12;
    for (let m = 0; m <= nSeg; m++) {
      const vf = 0.015 + (m / nSeg) * 0.96;
      const p = evalBalloonPoint(uSeam, vf);
      // Outward normal estimate from adjacent v
      const pNext = evalBalloonPoint(uSeam, Math.min(0.995, vf + 0.02));
      const pPrev = evalBalloonPoint(uSeam, Math.max(0.005, vf - 0.02));
      const dr = Math.hypot(pNext[0], pNext[2]) - Math.hypot(pPrev[0], pPrev[2]);
      const dy = pNext[1] - pPrev[1];
      const nl = Math.hypot(dr, dy) || 1;
      const nr = dy / nl, ny = -dr / nl;
      pts.push(p);
      nms.push([nr * ct, ny, -nr * st]);
    }
    const tapeMat = (g % 2 === 0) ? 'paint_b' : 'paint_a';
    open.addStrap(tapeMat, pts, nms, 0.055, 0.014, false);
  }

  // Polar apex helium vent cap at top (y = 16.5)
  const yTop = yEquator + rMax;
  open.addLathe('bare_alu', [
    [0.42, yTop - 0.04],
    [0.45, yTop - 0.01],
    [0.36, yTop + 0.05],
    [0, yTop + 0.06],
  ], 24);
  open.addLathe('paint_b', [
    [0.46, yTop - 0.05],
    [0.48, yTop - 0.02],
    [0.44, yTop + 0.01],
  ], 24);

  // Reinforced nadir inflation throat & load-transfer ring right at y = 6.0
  open.addLathe('carbon', [
    [0.48, yBot - 0.02],
    [0.57, yBot - 0.02],
    [0.59, yBot + 0.05],
    [0.54, yBot + 0.11],
  ], 32);
  open.addLathe('bare_alu', [
    [0, yBot],
    [0.52, yBot],
    [0.52, yBot + 0.03],
    [0, yBot + 0.03],
  ], 24);
  open.addLathe('paint_b', [
    [0.57, yBot + 0.01],
    [0.60, yBot + 0.02],
    [0.60, yBot + 0.07],
    [0.57, yBot + 0.08],
  ], 32);

  // 8 thin suspension cords (8 條細索) connecting nadir load ring (y=6.0) down to stowage drum top (y=h)
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    const rx = Math.cos(a), rz = -Math.sin(a);
    const pDrum = [rx * cleatRadius, cleatY + 0.012, rz * cleatRadius];
    const pRing = [rx * 0.56, yBot + 0.02, rz * 0.56];
    open.addCylinder('cable', pDrum, pRing, 0.011, 0.011, 6, false, false);

    // Lower & upper steel swage turnbuckle ferrules
    const dir = v3Norm(v3Sub(pRing, pDrum));
    open.addCylinder('steel', pDrum, v3Add(pDrum, v3Scale(dir, 0.14)), 0.017, 0.014, 6, true, true);
    open.addCylinder('steel', v3Sub(pRing, v3Scale(dir, 0.14)), pRing, 0.014, 0.018, 6, true, true);
  }

  const root = main.toGroup(T, 'balloon');
  root.add(open.toGroup(T, 'open'));
  return root;
}

// ============================================================================
// 5. rad — 散熱板 (Side-mounted, h=1.2, depth=0.12)
// Stationary: hinge mounts + coolant pipes + rotary fluid union
// 'panel' Group: origin [0, 0.6, 0.1], +Z length 2.2m, height 1.0m, white-painted thin panel w/ parallel tubes
// ============================================================================
function buildRad(T, d) {
  const h = (d && typeof d.h === 'number') ? d.h : 1.2;
  const depth = (d && typeof d.depth === 'number') ? d.depth : 0.12;
  const yMid = h * 0.5;
  const zAxis = 0.10;

  const main = createBuilder();

  // Vertical chamfered mounting rail flush at z=0, y in [0, h]
  main.addChamferBox('bare_alu', 0, yMid, 0.014, 0.24, h, 0.028, 0.010);
  // Secondary light-grey painted thermal-interface shroud
  main.addChamferBox('paint_a', 0, yMid, 0.036, 0.18, h - 0.08, 0.036, 0.010);

  // 8 mounting bolts along baseplate
  for (const sx of [-1, 1]) {
    for (const fy of [0.06, 0.34, 0.66, 0.94]) {
      main.addBolt('steel', [sx * 0.095, h * fy, 0.026], [sx * 0.095, h * fy, 0.040], 0.007);
    }
  }

  // 4 riveted aluminum retention bands across the mounting shroud
  for (const fy of [0.14, 0.38, 0.62, 0.86]) {
    const yy = h * fy;
    main.addStrap(
      'bare_alu',
      [[-0.092, yy, 0.028], [-0.092, yy, 0.056], [0.092, yy, 0.056], [0.092, yy, 0.028]],
      [[-1, 0, 0], [-0.6, 0, 0.8], [0.6, 0, 0.8], [1, 0, 0]],
      0.024, 0.004, false
    );
    for (const rx of [-0.055, 0.055]) {
      main.addBolt('steel', [rx, yy, 0.058], [rx, yy, 0.064], 0.004);
    }
  }

  // Dual heavy rotary hinge clevis brackets at y = 0.22 and y = 0.98 (pin axis at z = 0.10, max z <= 0.12)
  for (const hy of [yMid - 0.38, yMid + 0.38]) {
    for (const dy of [-0.042, 0.042]) {
      // Clevis ear extending from z=0.04 to z=0.118
      main.addChamferBox('bare_alu', 0, hy + dy, 0.078, 0.056, 0.024, 0.080, 0.005);
    }
    // Vertical hinge pin & coral-orange end caps
    main.addCylinder('steel', [0, hy - 0.062, zAxis], [0, hy + 0.062, zAxis], 0.013, 0.013, 10, true, true);
    main.addCylinder('paint_b', [0, hy + 0.056, zAxis], [0, hy + 0.068, zAxis], 0.018, 0.016, 10, true, true);
    main.addCylinder('paint_b', [0, hy - 0.068, zAxis], [0, hy - 0.056, zAxis], 0.016, 0.018, 10, true, true);
  }

  // Central rotary fluid union & deployment stepper actuator at (0, yMid, zAxis)
  main.addCylinder('dark_metal', [0, yMid - 0.095, zAxis], [0, yMid + 0.095, zAxis], 0.017, 0.017, 14, true, true);
  main.addChamferBox('dark_metal', 0, yMid, 0.066, 0.088, 0.16, 0.052, 0.008);
  main.addCylinder('paint_b', [0, yMid - 0.105, zAxis], [0, yMid - 0.082, zAxis], 0.020, 0.020, 12, true, true);
  main.addCylinder('paint_b', [0, yMid + 0.082, zAxis], [0, yMid + 0.105, zAxis], 0.020, 0.020, 12, true, true);

  // Folded thermal fabric boot protecting the central fluid union
  main.addLathe('fabric', [
    [0.036, yMid - 0.065],
    [0.044, yMid - 0.042],
    [0.034, yMid - 0.020],
    [0.044, yMid],
    [0.034, yMid + 0.020],
    [0.044, yMid + 0.042],
    [0.036, yMid + 0.065],
  ], 14, 0, 0, 0.072);

  // Coolant supply & return rigid manifold pipes + braided flex loops (冷卻管)
  for (const sx of [-1, 1]) {
    const px = sx * 0.068;
    // Quick-disconnect bulkhead port at bottom/top
    const yPort = sx > 0 ? 0.11 : h - 0.11;
    main.addCylinder('paint_b', [px, yPort, 0.025], [px, yPort, 0.085], 0.018, 0.016, 10, false, true);
    main.addCylinder('bare_alu', [px, yPort, 0.020], [px, yPort, 0.042], 0.024, 0.024, 10, false, true);

    // Rigid steel coolant pipe running vertically along housing to rotary fluid union
    main.addTube('steel', [
      [px, yPort, 0.072],
      [px, yMid + (sx > 0 ? -0.14 : 0.14), 0.072],
      [sx * 0.042, yMid + (sx > 0 ? -0.08 : 0.08), 0.084],
      [sx * 0.018, yMid + (sx > 0 ? -0.055 : 0.055), zAxis],
    ], 0.010, 8, true, true);

    // Secondary braided flex bypass hose
    main.addTube('cable', [
      [sx * 0.048, yMid + (sx > 0 ? -0.26 : 0.26), 0.058],
      [sx * 0.056, yMid + (sx > 0 ? -0.17 : 0.17), 0.095],
      [sx * 0.020, yMid + (sx > 0 ? -0.075 : 0.075), zAxis],
    ], 0.0065, 6, true, true);

    // Pipe saddle clamps
    main.addBox('dark_metal', px, yMid + (sx > 0 ? -0.28 : 0.28), 0.065, 0.026, 0.022, 0.028);
  }

  // ---- 'panel' Group: origin [0, 0.6, 0.1], extends +Z by 2.2m, height 1.0m ----
  const pan = createBuilder();

  const pLen = 2.2;
  const pH = 1.0;
  const hyP = pH * 0.5; // [-0.5, +0.5]

  // Hinge knuckles at local z = 0 connecting to stationary clevises at y = ±0.38 and fluid union at y = 0
  for (const ky of [-0.38, 0.38]) {
    pan.addCylinder('bare_alu', [0, ky - 0.028, 0], [0, ky + 0.028, 0], 0.020, 0.020, 10, true, true);
    pan.addBox('bare_alu', 0, ky, 0.032, 0.028, 0.048, 0.064);
  }
  // Root fluid manifold header bar at local z = 0.045
  pan.addCylinder('steel', [0, -hyP + 0.05, 0.045], [0, hyP - 0.05, 0.045], 0.014, 0.014, 10, true, true);
  pan.addCylinder('steel', [0, -0.055, 0], [0, -0.055, 0.045], 0.010, 0.010, 8, true, true);
  pan.addCylinder('steel', [0, 0.055, 0], [0, 0.055, 0.045], 0.010, 0.010, 8, true, true);

  // Tip return manifold header bar at local z = 2.155
  pan.addCylinder('steel', [0, -hyP + 0.05, pLen - 0.045], [0, hyP - 0.05, pLen - 0.045], 0.012, 0.012, 10, true, true);

  // Lightweight carbon-fiber perimeter truss frame & 2 intermediate vertical ribs
  // Top & bottom long carbon edge spars (z = 0.03 .. 2.19)
  pan.addCylinder('carbon', [0, hyP - 0.014, 0.03], [0, hyP - 0.014, pLen - 0.01], 0.014, 0.014, 8, true, true);
  pan.addCylinder('carbon', [0, -hyP + 0.014, 0.03], [0, -hyP + 0.014, pLen - 0.01], 0.014, 0.014, 8, true, true);

  // Vertical carbon frame ribs dividing the 2.2m wing into 3 radiator sub-panel bays
  const bayZs = [0.045, 0.76, 1.47, pLen - 0.015];
  for (let i = 0; i < bayZs.length; i++) {
    const rz = bayZs[i];
    pan.addCylinder('carbon', [0, -hyP + 0.014, rz], [0, hyP - 0.014, rz], 0.014, 0.014, 8, true, true);
    // Aluminum gusset brackets & rivets at top/bottom junctions
    for (const sy of [-1, 1]) {
      pan.addBox('bare_alu', 0, sy * (hyP - 0.028), rz, 0.034, 0.038, 0.044);
      for (const sx of [-1, 1]) {
        pan.addBolt('steel', [sx * 0.016, sy * (hyP - 0.028), rz], [sx * 0.021, sy * (hyP - 0.028), rz], 0.004);
      }
    }
  }

  // Coral-orange high-visibility tip end-cap & root hinge cuff
  pan.addBox('paint_b', 0, 0, pLen - 0.008, 0.032, pH - 0.02, 0.016);
  for (const sy of [-1, 1]) {
    pan.addBox('paint_b', 0, sy * (hyP - 0.018), 0.14, 0.034, 0.036, 0.14);
  }

  // 3 Thin white-painted (paint_a) radiator sheet bays + 10 parallel raised horizontal coolant tubes on BOTH sides!
  const nTubes = 10;
  for (let b = 0; b < 3; b++) {
    const z0 = bayZs[b] + 0.018;
    const z1 = bayZs[b + 1] - 0.018;
    const zMid = (z0 + z1) * 0.5;
    const bayLen = z1 - z0;

    // Thin white-painted emitter plate (thickness 0.014m along X, height 0.94m)
    pan.addChamferBox('paint_a', 0, 0, zMid, 0.014, pH - 0.056, bayLen, 0.003);

    // 10 Parallel raised horizontal coolant-tube ridges along +Z on BOTH +X and -X faces
    for (let t = 0; t < nTubes; t++) {
      const ty = -hyP + 0.085 + (t / (nTubes - 1)) * (pH - 0.17);
      // Raised white-painted extruded heat-pipe channel on +X and -X faces
      for (const sx of [-1, 1]) {
        const pA = [sx * 0.008, ty, z0 + 0.006];
        const pB = [sx * 0.008, ty, z1 - 0.006];
        pan.addCylinder('paint_a', pA, pB, 0.0095, 0.0095, 6, true, true);
      }
      // Exposed steel coolant jumper coupling crossing each rib into the next bay
      if (b < 2) {
        pan.addCylinder('steel', [0, ty, z1 - 0.005], [0, ty, z1 + 0.041], 0.007, 0.007, 6, false, false);
      }
    }

    // Diagonal tension cross-wires on outer perimeter of each bay (Fuyun Lab signature)
    pan.addCylinder('cable', [0.017, -hyP + 0.03, z0], [0.017, hyP - 0.03, z1], 0.0025, 0.0025, 4, false, false);
    pan.addCylinder('cable', [-0.017, hyP - 0.03, z0], [-0.017, -hyP + 0.03, z1], 0.0025, 0.0025, 4, false, false);
  }

  // Root & tip steel feeder connections from parallel tubes to the vertical manifold headers
  for (let t = 0; t < nTubes; t++) {
    const ty = -hyP + 0.085 + (t / (nTubes - 1)) * (pH - 0.17);
    pan.addCylinder('steel', [0, ty, 0.045], [0, ty, bayZs[0] + 0.025], 0.0065, 0.0065, 6, false, false);
    pan.addCylinder('steel', [0, ty, bayZs[3] - 0.025], [0, ty, pLen - 0.045], 0.0065, 0.0065, 6, false, false);
  }

  const root = main.toGroup(T, 'rad');
  const panelGrp = pan.toGroup(T, 'panel');
  panelGrp.position.set(0, yMid, zAxis);
  root.add(panelGrp);
  return root;
}

export const parts = {
  sail: buildSail,
  bag: buildBag,
  rotor: buildRotor,
  balloon: buildBalloon,
  rad: buildRad,
};
