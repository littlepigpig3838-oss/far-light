// Coastal Spaceport Airfield Facilities (Original Procedural Geometry)
// Units: meters, +Y up, origin at bottom-center ground level (y = 0)

const ALLOWED_MATS = new Set([
  'concrete',
  'corrugated',
  'white_metal',
  'dark_metal',
  'steel',
  'glass',
  'rubber',
  'red_paint',
  'yellow_paint',
  'light_white',
  'light_red',
  'light_green',
  'fabric_orange',
]);

// --- Rigid 3D Transform Helpers (3x3 rotation + translation, det = +1) ---

function xfTranslate(x, y, z) {
  return [1, 0, 0, 0, 1, 0, 0, 0, 1, x, y, z];
}

function xfRotX(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [1, 0, 0, 0, c, -s, 0, s, c, 0, 0, 0];
}

function xfRotY(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, 0, s, 0, 1, 0, -s, 0, c, 0, 0, 0];
}

function xfRotZ(a) {
  const c = Math.cos(a), s = Math.sin(a);
  return [c, -s, 0, s, c, 0, 0, 0, 1, 0, 0, 0];
}

function xfMul(a, b) {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
    a[0] * b[9] + a[1] * b[10] + a[2] * b[11] + a[9],
    a[3] * b[9] + a[4] * b[10] + a[5] * b[11] + a[10],
    a[6] * b[9] + a[7] * b[10] + a[8] * b[11] + a[11],
  ];
}

function xfBasis(px, py, pz, xx, xy, xz, yx, yy, yz, zx, zy, zz) {
  return [xx, yx, zx, xy, yy, zy, xz, yz, zz, px, py, pz];
}

function cross3(ax, ay, az, bx, by, bz) {
  return [ay * bz - az * by, az * bx - ax * bz, ax * by - ay * bx];
}

function norm3(x, y, z) {
  const l = Math.hypot(x, y, z);
  if (l < 1e-8) return [0, 1, 0];
  return [x / l, y / l, z / l];
}

// --- Per-Material Mesh Builder ---

function createBuilder() {
  const buckets = new Map();

  function getBucket(mat) {
    if (!ALLOWED_MATS.has(mat)) {
      throw new Error('Disallowed material: ' + mat);
    }
    let b = buckets.get(mat);
    if (!b) {
      b = { pos: [], nor: [], uv: [], idx: [], count: 0 };
      buckets.set(mat, b);
    }
    return b;
  }

  function addVert(b, x, y, z, nx, ny, nz, u, v, xf) {
    let px = x, py = y, pz = z;
    let qx = nx, qy = ny, qz = nz;
    if (xf) {
      px = xf[0] * x + xf[1] * y + xf[2] * z + xf[9];
      py = xf[3] * x + xf[4] * y + xf[5] * z + xf[10];
      pz = xf[6] * x + xf[7] * y + xf[8] * z + xf[11];
      qx = xf[0] * nx + xf[1] * ny + xf[2] * nz;
      qy = xf[3] * nx + xf[4] * ny + xf[5] * nz;
      qz = xf[6] * nx + xf[7] * ny + xf[8] * nz;
    }
    const n = norm3(qx, qy, qz);
    b.pos.push(px, py, pz);
    b.nor.push(n[0], n[1], n[2]);
    b.uv.push(u, v);
    return b.count++;
  }

  function addTri(b, i0, i1, i2) {
    b.idx.push(i0, i1, i2);
  }

  function toGroup(T, name) {
    const group = new T.Group();
    if (name) group.name = name;
    for (const [matName, b] of buckets.entries()) {
      if (b.idx.length === 0) continue;
      const geom = new T.BufferGeometry();
      geom.setAttribute('position', new T.Float32BufferAttribute(b.pos, 3));
      geom.setAttribute('normal', new T.Float32BufferAttribute(b.nor, 3));
      geom.setAttribute('uv', new T.Float32BufferAttribute(b.uv, 2));
      geom.setIndex(b.idx);
      geom.computeBoundingBox();
      geom.computeBoundingSphere();
      const mat = new T.MeshStandardMaterial({ name: matName });
      const mesh = new T.Mesh(geom, mat);
      mesh.name = matName;
      group.add(mesh);
    }
    return group;
  }

  return { getBucket, addVert, addTri, toGroup };
}

// --- Core Geometric Primitives (Guaranteed Outward Normals & Meter-Scale UVs) ---

function planarUVAxes(nx, ny, nz) {
  if (Math.abs(ny) > 0.92) {
    return [[1, 0, 0], [0, 0, ny > 0 ? -1 : 1]];
  }
  const tU = norm3(...cross3(0, 1, 0, nx, ny, nz));
  const tV = norm3(...cross3(nx, ny, nz, tU[0], tU[1], tU[2]));
  return [tU, tV];
}

function addFlatTriOutward(builder, mat, p0, p1, p2, expectN, xf) {
  const b = builder.getBucket(mat);
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let c = cross3(e1[0], e1[1], e1[2], e2[0], e2[1], e2[2]);
  const len = Math.hypot(c[0], c[1], c[2]);
  if (len < 1e-10) return;
  let flip = false;
  if (expectN) {
    const d = c[0] * expectN[0] + c[1] * expectN[1] + c[2] * expectN[2];
    if (d < 0) {
      flip = true;
      c = [-c[0], -c[1], -c[2]];
    }
  }
  const n = [c[0] / len, c[1] / len, c[2] / len];
  const [tU, tV] = planarUVAxes(n[0], n[1], n[2]);
  const pts = flip ? [p0, p2, p1] : [p0, p1, p2];
  const ids = pts.map((p) => {
    const u = p[0] * tU[0] + p[1] * tU[1] + p[2] * tU[2];
    const v = p[0] * tV[0] + p[1] * tV[1] + p[2] * tV[2];
    return builder.addVert(b, p[0], p[1], p[2], n[0], n[1], n[2], u, v, xf);
  });
  builder.addTri(b, ids[0], ids[1], ids[2]);
}

function addFlatQuad(builder, mat, p0, p1, p2, p3, expectN, xf) {
  const b = builder.getBucket(mat);
  const e1 = [p1[0] - p0[0], p1[1] - p0[1], p1[2] - p0[2]];
  const e2 = [p2[0] - p0[0], p2[1] - p0[1], p2[2] - p0[2]];
  let c = cross3(e1[0], e1[1], e1[2], e2[0], e2[1], e2[2]);
  let len = Math.hypot(c[0], c[1], c[2]);
  if (len < 1e-10) {
    const e3 = [p3[0] - p0[0], p3[1] - p0[1], p3[2] - p0[2]];
    c = cross3(e2[0], e2[1], e2[2], e3[0], e3[1], e3[2]);
    len = Math.hypot(c[0], c[1], c[2]);
    if (len < 1e-10) return;
  }
  let flip = false;
  if (expectN) {
    const d = c[0] * expectN[0] + c[1] * expectN[1] + c[2] * expectN[2];
    if (d < 0) {
      flip = true;
      c = [-c[0], -c[1], -c[2]];
    }
  }
  const n = [c[0] / len, c[1] / len, c[2] / len];
  const [tU, tV] = planarUVAxes(n[0], n[1], n[2]);
  const pts = flip ? [p0, p3, p2, p1] : [p0, p1, p2, p3];
  const ids = pts.map((p) => {
    const u = p[0] * tU[0] + p[1] * tU[1] + p[2] * tU[2];
    const v = p[0] * tV[0] + p[1] * tV[1] + p[2] * tV[2];
    return builder.addVert(b, p[0], p[1], p[2], n[0], n[1], n[2], u, v, xf);
  });
  builder.addTri(b, ids[0], ids[1], ids[2]);
  builder.addTri(b, ids[0], ids[2], ids[3]);
}

function addBox(builder, mat, cx, cy, cz, sx, sy, sz, xf) {
  const b = builder.getBucket(mat);
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const x0 = cx - hx, x1 = cx + hx;
  const y0 = cy - hy, y1 = cy + hy;
  const z0 = cz - hz, z1 = cz + hz;

  const faces = [
    { n: [0, 0, 1], p: [[x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]], uv: [[0, 0], [sx, 0], [sx, sy], [0, sy]] },
    { n: [0, 0, -1], p: [[x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0]], uv: [[0, 0], [sx, 0], [sx, sy], [0, sy]] },
    { n: [1, 0, 0], p: [[x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1]], uv: [[0, 0], [sz, 0], [sz, sy], [0, sy]] },
    { n: [-1, 0, 0], p: [[x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0]], uv: [[0, 0], [sz, 0], [sz, sy], [0, sy]] },
    { n: [0, 1, 0], p: [[x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0]], uv: [[0, 0], [sx, 0], [sx, sz], [0, sz]] },
    { n: [0, -1, 0], p: [[x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1]], uv: [[0, 0], [sx, 0], [sx, sz], [0, sz]] },
  ];

  for (let f = 0; f < 6; f++) {
    const face = faces[f];
    const [nx, ny, nz] = face.n;
    const base = b.count;
    for (let i = 0; i < 4; i++) {
      const p = face.p[i];
      const u = face.uv[i];
      builder.addVert(b, p[0], p[1], p[2], nx, ny, nz, u[0], u[1], xf);
    }
    builder.addTri(b, base, base + 1, base + 2);
    builder.addTri(b, base, base + 2, base + 3);
  }
}

function addBevelBox(builder, mat, cx, cy, cz, sx, sy, sz, bevel, xf) {
  const b = Math.min(bevel, sx * 0.42, sy * 0.42, sz * 0.42);
  if (b < 1e-4) {
    addBox(builder, mat, cx, cy, cz, sx, sy, sz, xf);
    return;
  }
  const hx = sx * 0.5, hy = sy * 0.5, hz = sz * 0.5;
  const ix = hx - b, iy = hy - b, iz = hz - b;
  const P = (x, y, z) => [cx + x, cy + y, cz + z];

  // 6 flat faces
  addFlatQuad(builder, mat, P(-ix, -iy, hz), P(ix, -iy, hz), P(ix, iy, hz), P(-ix, iy, hz), [0, 0, 1], xf);
  addFlatQuad(builder, mat, P(ix, -iy, -hz), P(-ix, -iy, -hz), P(-ix, iy, -hz), P(ix, iy, -hz), [0, 0, -1], xf);
  addFlatQuad(builder, mat, P(hx, -iy, iz), P(hx, -iy, -iz), P(hx, iy, -iz), P(hx, iy, iz), [1, 0, 0], xf);
  addFlatQuad(builder, mat, P(-hx, -iy, -iz), P(-hx, -iy, iz), P(-hx, iy, iz), P(-hx, iy, -iz), [-1, 0, 0], xf);
  addFlatQuad(builder, mat, P(-ix, hy, iz), P(ix, hy, iz), P(ix, hy, -iz), P(-ix, hy, -iz), [0, 1, 0], xf);
  addFlatQuad(builder, mat, P(-ix, -hy, -iz), P(ix, -hy, -iz), P(ix, -hy, iz), P(-ix, -hy, iz), [0, -1, 0], xf);

  // 4 vertical edge bevels
  addFlatQuad(builder, mat, P(ix, -iy, hz), P(hx, -iy, iz), P(hx, iy, iz), P(ix, iy, hz), [1, 0, 1], xf);
  addFlatQuad(builder, mat, P(hx, -iy, -iz), P(ix, -iy, -hz), P(ix, iy, -hz), P(hx, iy, -iz), [1, 0, -1], xf);
  addFlatQuad(builder, mat, P(-ix, -iy, -hz), P(-hx, -iy, -iz), P(-hx, iy, -iz), P(-ix, iy, -hz), [-1, 0, -1], xf);
  addFlatQuad(builder, mat, P(-hx, -iy, iz), P(-ix, -iy, hz), P(-ix, iy, hz), P(-hx, iy, iz), [-1, 0, 1], xf);

  // 4 top edge bevels
  addFlatQuad(builder, mat, P(-ix, iy, hz), P(ix, iy, hz), P(ix, hy, iz), P(-ix, hy, iz), [0, 1, 1], xf);
  addFlatQuad(builder, mat, P(ix, iy, -hz), P(-ix, iy, -hz), P(-ix, hy, -iz), P(ix, hy, -iz), [0, 1, -1], xf);
  addFlatQuad(builder, mat, P(hx, iy, iz), P(hx, iy, -iz), P(ix, hy, -iz), P(ix, hy, iz), [1, 1, 0], xf);
  addFlatQuad(builder, mat, P(-hx, iy, -iz), P(-hx, iy, iz), P(-ix, hy, iz), P(-ix, hy, -iz), [-1, 1, 0], xf);

  // 4 bottom edge bevels
  addFlatQuad(builder, mat, P(-ix, -hy, iz), P(ix, -hy, iz), P(ix, -iy, hz), P(-ix, -iy, hz), [0, -1, 1], xf);
  addFlatQuad(builder, mat, P(ix, -hy, -iz), P(-ix, -hy, -iz), P(-ix, -iy, -hz), P(ix, -iy, -hz), [0, -1, -1], xf);
  addFlatQuad(builder, mat, P(ix, -hy, iz), P(ix, -hy, -iz), P(hx, -iy, -iz), P(hx, -iy, iz), [1, -1, 0], xf);
  addFlatQuad(builder, mat, P(-ix, -hy, -iz), P(-ix, -hy, iz), P(-hx, -iy, iz), P(-hx, -iy, -iz), [-1, -1, 0], xf);

  // 8 corner triangles
  for (const sgnX of [-1, 1]) {
    for (const sgnY of [-1, 1]) {
      for (const sgnZ of [-1, 1]) {
        const px = P(sgnX * hx, sgnY * iy, sgnZ * iz);
        const py = P(sgnX * ix, sgnY * hy, sgnZ * iz);
        const pz = P(sgnX * ix, sgnY * iy, sgnZ * hz);
        addFlatTriOutward(builder, mat, px, py, pz, [sgnX, sgnY, sgnZ], xf);
      }
    }
  }
}

function addCylinder(builder, mat, cx, cy, cz, rBot, rTop, h, segs, opts, xf) {
  const b = builder.getBucket(mat);
  const openEnded = opts && opts.openEnded;
  const flat = opts && opts.flat;
  const angleOffset = (opts && opts.angleOffset) || 0;
  const y0 = cy - h * 0.5;
  const y1 = cy + h * 0.5;
  const slant = Math.hypot(h, rTop - rBot);
  const nr = h / (slant || 1);
  const ny = (rBot - rTop) / (slant || 1);
  const circ = Math.PI * (rBot + rTop);

  if (flat) {
    for (let i = 0; i < segs; i++) {
      const a0 = angleOffset + (i / segs) * Math.PI * 2;
      const a1 = angleOffset + ((i + 1) / segs) * Math.PI * 2;
      const am = (a0 + a1) * 0.5;
      const c0 = Math.cos(a0), s0 = Math.sin(a0);
      const c1 = Math.cos(a1), s1 = Math.sin(a1);
      const nx = nr * Math.cos(am), nz = -nr * Math.sin(am);
      const u0 = (i / segs) * circ;
      const u1 = ((i + 1) / segs) * circ;
      const base = b.count;
      builder.addVert(b, cx + rBot * c0, y0, cz - rBot * s0, nx, ny, nz, u0, 0, xf);
      builder.addVert(b, cx + rBot * c1, y0, cz - rBot * s1, nx, ny, nz, u1, 0, xf);
      builder.addVert(b, cx + rTop * c1, y1, cz - rTop * s1, nx, ny, nz, u1, slant, xf);
      builder.addVert(b, cx + rTop * c0, y1, cz - rTop * s0, nx, ny, nz, u0, slant, xf);
      builder.addTri(b, base, base + 1, base + 2);
      builder.addTri(b, base, base + 2, base + 3);
    }
  } else {
    const base = b.count;
    for (let i = 0; i <= segs; i++) {
      const a = angleOffset + (i / segs) * Math.PI * 2;
      const c = Math.cos(a), s = Math.sin(a);
      const nx = nr * c, nz = -nr * s;
      const u = (i / segs) * circ;
      builder.addVert(b, cx + rBot * c, y0, cz - rBot * s, nx, ny, nz, u, 0, xf);
      builder.addVert(b, cx + rTop * c, y1, cz - rTop * s, nx, ny, nz, u, slant, xf);
    }
    for (let i = 0; i < segs; i++) {
      const k = base + i * 2;
      builder.addTri(b, k, k + 2, k + 3);
      builder.addTri(b, k, k + 3, k + 1);
    }
  }

  if (!openEnded && rTop > 1e-5) {
    const base = b.count;
    for (let i = 0; i < segs; i++) {
      const a = angleOffset + (i / segs) * Math.PI * 2;
      const dx = rTop * Math.cos(a), dz = -rTop * Math.sin(a);
      builder.addVert(b, cx + dx, y1, cz + dz, 0, 1, 0, dx + rTop, -dz + rTop, xf);
    }
    for (let i = 1; i < segs - 1; i++) {
      builder.addTri(b, base, base + i, base + i + 1);
    }
  }

  if (!openEnded && rBot > 1e-5) {
    const base = b.count;
    for (let i = 0; i < segs; i++) {
      const a = angleOffset + (i / segs) * Math.PI * 2;
      const dx = rBot * Math.cos(a), dz = -rBot * Math.sin(a);
      builder.addVert(b, cx + dx, y0, cz + dz, 0, -1, 0, dx + rBot, dz + rBot, xf);
    }
    for (let i = 1; i < segs - 1; i++) {
      builder.addTri(b, base, base + i + 1, base + i);
    }
  }
}

function addLathe(builder, mat, profile, segs, xf) {
  // profile: array of [r, y] from bottom to top
  const b = builder.getBucket(mat);
  const n = profile.length;
  if (n < 2) return;

  // Compute cumulative arc length V and smooth meridian normals
  const vCoord = [0];
  for (let j = 1; j < n; j++) {
    vCoord.push(vCoord[j - 1] + Math.hypot(profile[j][0] - profile[j - 1][0], profile[j][1] - profile[j - 1][1]));
  }
  const segNorms = [];
  for (let j = 0; j < n - 1; j++) {
    const dr = profile[j + 1][0] - profile[j][0];
    const dy = profile[j + 1][1] - profile[j][1];
    const l = Math.hypot(dr, dy) || 1;
    segNorms.push([dy / l, -dr / l]);
  }
  const ptNorms = [];
  for (let j = 0; j < n; j++) {
    if (j === 0) {
      ptNorms.push(segNorms[0]);
    } else if (j === n - 1) {
      ptNorms.push(segNorms[n - 2]);
    } else {
      const a = segNorms[j - 1], c = segNorms[j];
      const dot = a[0] * c[0] + a[1] * c[1];
      if (dot < 0.5) {
        ptNorms.push(null); // sharp crease
      } else {
        const l = Math.hypot(a[0] + c[0], a[1] + c[1]) || 1;
        ptNorms.push([(a[0] + c[0]) / l, (a[1] + c[1]) / l]);
      }
    }
  }

  for (let j = 0; j < n - 1; j++) {
    const [r0, y0] = profile[j];
    const [r1, y1] = profile[j + 1];
    const n0 = ptNorms[j] || segNorms[j];
    const n1 = ptNorms[j + 1] || segNorms[j];
    const v0 = vCoord[j], v1 = vCoord[j + 1];
    const circ = Math.PI * (r0 + r1);

    if (r0 < 1e-5 && r1 < 1e-5) continue;

    if (r0 < 1e-5) {
      // Bottom pole fan
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const am = (a0 + a1) * 0.5;
        const iPole = builder.addVert(b, 0, y0, 0, n0[0] * Math.cos(am), n0[1], -n0[0] * Math.sin(am), ((i + 0.5) / segs) * circ, v0, xf);
        const i2 = builder.addVert(b, r1 * c1, y1, -r1 * s1, n1[0] * c1, n1[1], -n1[0] * s1, ((i + 1) / segs) * circ, v1, xf);
        const i3 = builder.addVert(b, r1 * c0, y1, -r1 * s0, n1[0] * c0, n1[1], -n1[0] * s0, (i / segs) * circ, v1, xf);
        builder.addTri(b, iPole, i2, i3);
      }
    } else if (r1 < 1e-5) {
      // Top pole fan
      for (let i = 0; i < segs; i++) {
        const a0 = (i / segs) * Math.PI * 2;
        const a1 = ((i + 1) / segs) * Math.PI * 2;
        const c0 = Math.cos(a0), s0 = Math.sin(a0);
        const c1 = Math.cos(a1), s1 = Math.sin(a1);
        const am = (a0 + a1) * 0.5;
        const i0 = builder.addVert(b, r0 * c0, y0, -r0 * s0, n0[0] * c0, n0[1], -n0[0] * s0, (i / segs) * circ, v0, xf);
        const i1 = builder.addVert(b, r0 * c1, y0, -r0 * s1, n0[0] * c1, n0[1], -n0[0] * s1, ((i + 1) / segs) * circ, v0, xf);
        const iPole = builder.addVert(b, 0, y1, 0, n1[0] * Math.cos(am), n1[1], -n1[0] * Math.sin(am), ((i + 0.5) / segs) * circ, v1, xf);
        builder.addTri(b, i0, i1, iPole);
      }
    } else {
      const base = b.count;
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const c = Math.cos(a), s = Math.sin(a);
        const u = (i / segs) * circ;
        builder.addVert(b, r0 * c, y0, -r0 * s, n0[0] * c, n0[1], -n0[0] * s, u, v0, xf);
        builder.addVert(b, r1 * c, y1, -r1 * s, n1[0] * c, n1[1], -n1[0] * s, u, v1, xf);
      }
      for (let i = 0; i < segs; i++) {
        const k = base + i * 2;
        builder.addTri(b, k, k + 2, k + 3);
        builder.addTri(b, k, k + 3, k + 1);
      }
    }
  }
}

function addBeam(builder, mat, p1, p2, w, h) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return;
  const zx = dx / len, zy = dy / len, zz = dz / len;
  const rx = Math.abs(zy) > 0.98 ? 1 : 0;
  const ry = Math.abs(zy) > 0.98 ? 0 : 1;
  const X = norm3(...cross3(rx, ry, 0, zx, zy, zz));
  const Y = norm3(...cross3(zx, zy, zz, X[0], X[1], X[2]));
  const cx = (p1[0] + p2[0]) * 0.5;
  const cy = (p1[1] + p2[1]) * 0.5;
  const cz = (p1[2] + p2[2]) * 0.5;
  const xf = xfBasis(cx, cy, cz, X[0], X[1], X[2], Y[0], Y[1], Y[2], zx, zy, zz);
  addBox(builder, mat, 0, 0, 0, w, h, len, xf);
}

function addTube(builder, mat, p1, p2, rBot, rTop, segs, openEnded) {
  const dx = p2[0] - p1[0], dy = p2[1] - p1[1], dz = p2[2] - p1[2];
  const len = Math.hypot(dx, dy, dz);
  if (len < 1e-5) return;
  const yx = dx / len, yy = dy / len, yz = dz / len;
  const rx = 0;
  const ry = Math.abs(yy) > 0.98 ? 0 : 1;
  const rz = Math.abs(yy) > 0.98 ? 1 : 0;
  const X = norm3(...cross3(yx, yy, yz, rx, ry, rz));
  const Z = norm3(...cross3(X[0], X[1], X[2], yx, yy, yz));
  const cx = (p1[0] + p2[0]) * 0.5;
  const cy = (p1[1] + p2[1]) * 0.5;
  const cz = (p1[2] + p2[2]) * 0.5;
  const xf = xfBasis(cx, cy, cz, X[0], X[1], X[2], yx, yy, yz, Z[0], Z[1], Z[2]);
  addCylinder(builder, mat, 0, 0, 0, rBot, rTop, len, segs, { openEnded }, xf);
}

function addIBeamColumn(builder, mat, cx, cz, yBot, yTop, depthX, widthZ, thick) {
  const h = yTop - yBot;
  const cy = (yBot + yTop) * 0.5;
  // Two flanges along Z + central web along X
  addBox(builder, mat, cx - (depthX - thick) * 0.5, cy, cz, thick, h, widthZ);
  addBox(builder, mat, cx + (depthX - thick) * 0.5, cy, cz, thick, h, widthZ);
  addBox(builder, mat, cx, cy, cz, depthX - thick * 2, h, thick);
}

// ============================================================================
// 1. HANGAR — 34m (X) x 28m (Z) x 12m (Y), <= 14000 tris
// ============================================================================

function buildHangar(T) {
  const b = createBuilder();

  const archY = (x) => 8.40 + 3.05 * (1 - (x / 17.0) * (x / 17.0));
  const archYIn = (x) => archY(x) - 0.22;

  // --- Floor slab, concrete plinths & apron ---
  addBevelBox(b, 'concrete', 0, 0.08, 0, 33.6, 0.16, 27.4, 0.04);
  // Sloped front concrete threshold lip
  addFlatQuad(b, 'concrete', [-12.2, 0, 14.0], [12.2, 0, 14.0], [12.2, 0.16, 13.68], [-12.2, 0.16, 13.68], [0, 1, 1]);
  // Yellow taxiway centerline & bay boundary markings
  addBox(b, 'yellow_paint', 0, 0.165, 0.2, 0.24, 0.01, 26.2);
  addBox(b, 'yellow_paint', -11.5, 0.165, 0, 0.16, 0.01, 25.0);
  addBox(b, 'yellow_paint', 11.5, 0.165, 0, 0.16, 0.01, 25.0);
  addBox(b, 'yellow_paint', 0, 0.165, -11.8, 23.2, 0.01, 0.16);

  // Lower concrete wainscot curb along side and rear walls (y: 0.16..1.25)
  addBox(b, 'concrete', -16.58, 0.70, 0, 0.34, 1.10, 27.3);
  addBox(b, 'concrete', 16.58, 0.70, 0, 0.34, 1.10, 27.3);
  addBox(b, 'concrete', 0, 0.70, -13.52, 33.4, 1.10, 0.34);
  // Front wing wall concrete plinths
  addBox(b, 'concrete', -14.40, 0.70, 13.52, 4.70, 1.10, 0.34);
  addBox(b, 'concrete', 14.40, 0.70, 13.52, 4.70, 1.10, 0.34);

  // --- Exterior Corrugated Walls & Clerestory Glazing ---
  // Left & Right side walls (below glazing: 1.25..5.60, above glazing: 6.95..8.52)
  for (const sgn of [-1, 1]) {
    const wx = sgn * 16.60;
    addBox(b, 'corrugated', wx, 3.425, 0, 0.24, 4.35, 27.2);
    addBox(b, 'corrugated', wx, 7.735, 0, 0.24, 1.57, 27.2);
    // Clerestory glazing band (5 bays between structural frames)
    const bayCenters = [-10.56, -5.28, 0, 5.28, 10.56];
    for (let i = 0; i < bayCenters.length; i++) {
      const bz = bayCenters[i];
      addBox(b, 'glass', wx, 6.275, bz, 0.08, 1.25, 4.70);
      addBox(b, 'dark_metal', wx + sgn * 0.02, 5.62, bz, 0.28, 0.08, 4.86);
      addBox(b, 'dark_metal', wx + sgn * 0.02, 6.93, bz, 0.28, 0.08, 4.86);
      // Mullions
      for (const mz of [-2.35, -0.78, 0.78, 2.35]) {
        addBox(b, 'dark_metal', wx + sgn * 0.02, 6.275, bz + mz, 0.20, 1.26, 0.07);
      }
    }
    // Exterior vertical corrugated wall ribs (19 ribs per side)
    for (let r = 0; r < 19; r++) {
      const rz = -12.8 + r * (25.6 / 18);
      addBox(b, 'corrugated', wx + sgn * 0.14, 3.42, rz, 0.06, 4.30, 0.18);
      addBox(b, 'corrugated', wx + sgn * 0.14, 7.73, rz, 0.06, 1.52, 0.18);
    }
    // Corner white_metal trim pilasters
    addBox(b, 'white_metal', sgn * 16.70, 4.45, -13.62, 0.24, 8.55, 0.24);
    addBox(b, 'white_metal', sgn * 16.70, 4.45, 13.62, 0.24, 8.55, 0.24);
    // Eave fascia trim + red aviation accent stripe
    addBox(b, 'white_metal', sgn * 16.82, 8.22, 0, 0.14, 0.36, 27.6);
    addBox(b, 'red_paint', sgn * 16.76, 7.96, 0, 0.10, 0.18, 27.3);
  }

  // Rear (-Z) gable wall: segmented to match arch curve (16 strips)
  const archSegs = 16;
  const wallXMin = -16.68, wallXMax = 16.68;
  for (let i = 0; i < archSegs; i++) {
    const x0 = wallXMin + (i / archSegs) * (wallXMax - wallXMin);
    const x1 = wallXMin + ((i + 1) / archSegs) * (wallXMax - wallXMin);
    const yt0 = archYIn(x0), yt1 = archYIn(x1);
    const zOut = -13.65, zIn = -13.42;
    // Outer & inner rear wall quads
    addFlatQuad(b, 'corrugated', [x1, 1.25, zOut], [x0, 1.25, zOut], [x0, yt0, zOut], [x1, yt1, zOut], [0, 0, -1]);
    addFlatQuad(b, 'white_metal', [x0, 1.25, zIn], [x1, 1.25, zIn], [x1, yt1, zIn], [x0, yt0, zIn], [0, 0, 1]);
  }
  // Rear exterior corrugated ribs
  for (let r = 0; r < 17; r++) {
    const rx = -15.6 + r * (31.2 / 16);
    const ryTop = archYIn(rx) - 0.15;
    addBox(b, 'corrugated', rx, (1.25 + ryTop) * 0.5, -13.68, 0.18, ryTop - 1.25, 0.06);
  }

  // Front (+Z) wing walls flanking 24m doorway (X: -16.68..-12.0 and +12.0..+16.68, Y: 1.25..8.00)
  for (const sgn of [-1, 1]) {
    addBox(b, 'corrugated', sgn * 14.34, 4.625, 13.52, 4.68, 6.75, 0.24);
    // Wing wall ribs
    for (let k = 0; k < 3; k++) {
      const rx = sgn * (12.8 + k * 1.45);
      addBox(b, 'corrugated', rx, 4.625, 13.66, 0.18, 6.68, 0.05);
    }
    // Heavy steel door jamb columns at X = +-12.0
    addBox(b, 'steel', sgn * 12.0, 4.08, 13.52, 0.28, 7.90, 0.36);
  }
  // Front (+Z) arched spandrel above doorway (Y = 8.00 to archYIn(x))
  for (let i = 0; i < archSegs; i++) {
    const x0 = wallXMin + (i / archSegs) * (wallXMax - wallXMin);
    const x1 = wallXMin + ((i + 1) / archSegs) * (wallXMax - wallXMin);
    const yt0 = archYIn(x0), yt1 = archYIn(x1);
    const zOut = 13.65, zIn = 13.42;
    addFlatQuad(b, 'corrugated', [x0, 8.00, zOut], [x1, 8.00, zOut], [x1, yt1, zOut], [x0, yt0, zOut], [0, 0, 1]);
    addFlatQuad(b, 'white_metal', [x1, 8.00, zIn], [x0, 8.00, zIn], [x0, yt0, zIn], [x1, yt1, zIn], [0, 0, -1]);
    addFlatQuad(b, 'dark_metal', [x0, 8.00, zIn], [x1, 8.00, zIn], [x1, 8.00, zOut], [x0, 8.00, zOut], [0, -1, 0]);
  }
  // Front spandrel ribs
  for (let r = 0; r < 11; r++) {
    const rx = -13.0 + r * 2.6;
    const ryTop = archYIn(rx) - 0.12;
    if (ryTop > 8.2) {
      addBox(b, 'corrugated', rx, (8.05 + ryTop) * 0.5, 13.68, 0.18, ryTop - 8.05, 0.05);
    }
  }

  // --- Arched Barrel-Vault Roof Shell (X: -17..+17, Z: -14..+14) ---
  for (let i = 0; i < archSegs; i++) {
    const x0 = -17.0 + (i / archSegs) * 34.0;
    const x1 = -17.0 + ((i + 1) / archSegs) * 34.0;
    const y0Out = archY(x0), y1Out = archY(x1);
    const y0In = archYIn(x0), y1In = archYIn(x1);
    const zMin = -14.0, zMax = 14.0;
    // Outer corrugated roof surface
    addFlatQuad(b, 'corrugated', [x0, y0Out, zMax], [x1, y1Out, zMax], [x1, y1Out, zMin], [x0, y0Out, zMin], [0, 1, 0]);
    // Inner ceiling liner
    addFlatQuad(b, 'white_metal', [x1, y1In, zMax], [x0, y0In, zMax], [x0, y0In, zMin], [x1, y1In, zMin], [0, -1, 0]);
    // Front & rear arch fascia trim
    addFlatQuad(b, 'dark_metal', [x0, y0In, zMax], [x1, y1In, zMax], [x1, y1Out, zMax], [x0, y0Out, zMax], [0, 0, 1]);
    addFlatQuad(b, 'dark_metal', [x1, y1In, zMin], [x0, y0In, zMin], [x0, y0Out, zMin], [x1, y1Out, zMin], [0, 0, -1]);
    // Longitudinal standing-seam roof rib at segment joints
    if (i > 0) {
      const slope = -6.10 * x0 / 289.0;
      const a = Math.atan(slope);
      const xf = xfMul(xfTranslate(x0, y0Out + 0.04, 0), xfRotZ(a));
      addBox(b, 'white_metal', 0, 0, 0, 0.10, 0.08, 27.95, xf);
    }
  }
  // Eave end caps
  addFlatQuad(b, 'dark_metal', [-17.0, archYIn(-17.0), -14.0], [-17.0, archYIn(-17.0), 14.0], [-17.0, archY(-17.0), 14.0], [-17.0, archY(-17.0), -14.0], [-1, 0, 0]);
  addFlatQuad(b, 'dark_metal', [17.0, archYIn(17.0), 14.0], [17.0, archYIn(17.0), -14.0], [17.0, archY(17.0), -14.0], [17.0, archY(17.0), 14.0], [1, 0, 0]);

  // --- Interior Steel Portal Frames, Arched Trusses, Purlins & Bracing ---
  const frameZs = [-13.2, -7.92, -2.64, 2.64, 7.92, 13.2];
  const trussN = 8; // 8 bays across 32.4m span
  const spanHalf = 16.15;
  const botChordY = 8.12;

  for (let f = 0; f < frameZs.length; f++) {
    const fz = frameZs[f];
    // Left & right wide-flange steel columns + concrete pedestals + knee braces
    for (const sgn of [-1, 1]) {
      const cx = sgn * 16.18;
      addBevelBox(b, 'concrete', cx, 0.65, fz, 0.68, 1.00, 0.68, 0.05);
      addIBeamColumn(b, 'steel', cx, fz, 1.15, 8.35, 0.44, 0.34, 0.07);
      // Haunched diagonal knee brace into truss bottom chord
      addBeam(b, 'steel', [sgn * 16.0, 6.45, fz], [sgn * 13.9, botChordY, fz], 0.14, 0.18);
    }
    // Bottom horizontal chord
    addBeam(b, 'steel', [-spanHalf, botChordY, fz], [spanHalf, botChordY, fz], 0.18, 0.22);
    // Arched top chord + Warren vertical & diagonal web members
    for (let k = 0; k < trussN; k++) {
      const x0 = -spanHalf + (k / trussN) * (spanHalf * 2);
      const x1 = -spanHalf + ((k + 1) / trussN) * (spanHalf * 2);
      const y0 = archYIn(x0) - 0.14;
      const y1 = archYIn(x1) - 0.14;
      addBeam(b, 'steel', [x0, y0, fz], [x1, y1, fz], 0.18, 0.20);
      // Vertical post at x0 (skip outer ends where columns sit)
      if (k > 0) {
        addBeam(b, 'steel', [x0, botChordY, fz], [x0, y0, fz], 0.12, 0.12);
      }
      // Diagonal web brace alternating symmetrically from center
      if (k < trussN / 2) {
        addBeam(b, 'steel', [x0, botChordY, fz], [x1, y1, fz], 0.11, 0.11);
      } else {
        addBeam(b, 'steel', [x0, y0, fz], [x1, botChordY, fz], 0.11, 0.11);
      }
    }
  }

  // Longitudinal steel roof purlins & interior side wall girts
  for (let p = -3; p <= 3; p++) {
    const px = p * 4.4;
    const py = archYIn(px) - 0.14;
    addBox(b, 'steel', px, py, 0, 0.14, 0.16, 26.5);
  }
  for (const sgn of [-1, 1]) {
    for (const gy of [2.8, 4.4, 7.6]) {
      addBox(b, 'steel', sgn * 16.38, gy, 0, 0.10, 0.14, 26.5);
    }
  }
  // Roof X-bracing cables/rods in end bays
  for (const bz of [-10.56, 10.56]) {
    const z0 = bz - 2.64, z1 = bz + 2.64;
    for (const sx of [-1, 1]) {
      const xA = sx * 4.4, xB = sx * 8.8;
      const yA = archYIn(xA) - 0.18, yB = archYIn(xB) - 0.18;
      addBeam(b, 'steel', [xA, yA, z0], [xB, yB, z1], 0.06, 0.06);
      addBeam(b, 'steel', [xA, yA, z1], [xB, yB, z0], 0.06, 0.06);
    }
  }

  // Rear interior steel stiffening columns
  for (const rx of [-8.0, 0, 8.0]) {
    addIBeamColumn(b, 'steel', rx, -13.20, 0.16, archYIn(rx) - 0.14, 0.30, 0.36, 0.06);
  }

  // --- Interior Service Catwalk, Ladder & Walkway/Bay Lights ---
  // Elevated steel catwalk along rear wall (Y = 4.60, Z = -13.1..-12.0, X = -15.5..+15.5)
  addBox(b, 'dark_metal', 0, 4.58, -12.55, 31.0, 0.08, 1.15);
  addBox(b, 'steel', 0, 4.48, -12.02, 31.0, 0.14, 0.10);
  // Support brackets under catwalk
  for (let cx = -12; cx <= 12; cx += 4) {
    addBeam(b, 'steel', [cx, 3.45, -13.35], [cx, 4.48, -12.02], 0.10, 0.10);
  }
  // Catwalk yellow safety railing (top rail, mid rail, stanchions)
  addBox(b, 'yellow_paint', 0, 5.65, -12.02, 31.0, 0.05, 0.05);
  addBox(b, 'yellow_paint', 0, 5.12, -12.02, 31.0, 0.04, 0.04);
  for (let sx = -15.2; sx <= 15.3; sx += 2.54) {
    addBox(b, 'yellow_paint', sx, 5.14, -12.02, 0.05, 1.08, 0.05);
  }
  // Access ladder on left-rear corner (X = -14.8, Z = -11.95, Y = 0.16..5.4)
  addBox(b, 'steel', -15.08, 2.85, -11.95, 0.05, 5.38, 0.05);
  addBox(b, 'steel', -14.52, 2.85, -11.95, 0.05, 5.38, 0.05);
  for (let ly = 0.45; ly <= 4.75; ly += 0.34) {
    addBox(b, 'steel', -14.80, ly, -11.95, 0.56, 0.03, 0.03);
  }

  // Suspended high-bay lights (2 rows x 5 = 10 luminaires)
  const lightZs = [-10.56, -5.28, 0, 5.28, 10.56];
  for (const lx of [-5.6, 5.6]) {
    for (let i = 0; i < lightZs.length; i++) {
      const lz = lightZs[i];
      const topY = archYIn(lx) - 0.18;
      const lampY = 7.75;
      addBox(b, 'steel', lx, (topY + lampY) * 0.5, lz, 0.04, topY - lampY, 0.04);
      addCylinder(b, 'dark_metal', lx, lampY + 0.14, lz, 0.38, 0.14, 0.28, 8);
      addCylinder(b, 'light_white', lx, lampY - 0.01, lz, 0.32, 0.34, 0.05, 8);
    }
  }
  // Interior side-wall & rear catwalk walkway bulkhead lights (10 lights)
  for (const sgn of [-1, 1]) {
    for (const lz of [-10.56, -3.52, 3.52, 10.56]) {
      addBox(b, 'dark_metal', sgn * 16.40, 3.30, lz, 0.12, 0.24, 0.44);
      addBox(b, 'light_white', sgn * 16.32, 3.30, lz, 0.06, 0.16, 0.36);
    }
  }
  for (const lx of [-6.0, 0, 6.0]) {
    addBox(b, 'dark_metal', lx, 6.10, -13.35, 0.48, 0.24, 0.12);
    addBox(b, 'light_white', lx, 6.10, -13.27, 0.38, 0.16, 0.06);
  }

  // --- Front (+Z) Large Sliding Doors (Half-Open, 4 staggered leaves) ---
  // Overhead steel door track housing & rain hood (full width X = -16.8..+16.8, Z = 13.65..14.00)
  addBox(b, 'dark_metal', 0, 8.18, 13.82, 33.6, 0.34, 0.36);
  addBox(b, 'steel', 0, 8.00, 13.72, 33.4, 0.07, 0.06);
  addBox(b, 'steel', 0, 8.00, 13.88, 33.4, 0.07, 0.06);
  // Floor steel door guide tracks
  addBox(b, 'steel', 0, 0.03, 13.72, 33.4, 0.06, 0.06);
  addBox(b, 'steel', 0, 0.03, 13.88, 33.4, 0.06, 0.06);

  const doorLeaves = [
    { xMin: -16.55, xMax: -10.55, z: 13.88, leadX: -10.55 },
    { xMin: -11.40, xMax: -5.40, z: 13.72, leadX: -5.40 },
    { xMin: 5.40, xMax: 11.40, z: 13.72, leadX: 5.40 },
    { xMin: 10.55, xMax: 16.55, z: 13.88, leadX: 10.55 },
  ];

  for (let d = 0; d < doorLeaves.length; d++) {
    const dl = doorLeaves[d];
    const dw = dl.xMax - dl.xMin;
    const dcx = (dl.xMin + dl.xMax) * 0.5;
    // Lower & upper corrugated door body (leaving glazing strip Y: 5.65..6.85)
    addBox(b, 'corrugated', dcx, 2.86, dl.z, dw - 0.16, 5.52, 0.10);
    addBox(b, 'corrugated', dcx, 7.42, dl.z, dw - 0.16, 1.12, 0.10);
    // Steel perimeter frame & horizontal crossbars
    addBox(b, 'steel', dl.xMin + 0.08, 4.04, dl.z, 0.16, 7.90, 0.14);
    addBox(b, 'steel', dl.xMax - 0.08, 4.04, dl.z, 0.16, 7.90, 0.14);
    addBox(b, 'steel', dcx, 0.18, dl.z, dw, 0.20, 0.14);
    addBox(b, 'steel', dcx, 7.92, dl.z, dw, 0.16, 0.14);
    addBox(b, 'steel', dcx, 2.95, dl.z, dw - 0.16, 0.12, 0.13);
    addBox(b, 'steel', dcx, 5.62, dl.z, dw - 0.16, 0.10, 0.13);
    addBox(b, 'steel', dcx, 6.86, dl.z, dw - 0.16, 0.10, 0.13);
    // Clerestory glazing strip + 3 vertical mullions
    addBox(b, 'glass', dcx, 6.24, dl.z, dw - 0.24, 1.14, 0.04);
    for (let m = 1; m <= 3; m++) {
      const mx = dl.xMin + (m / 4) * dw;
      addBox(b, 'dark_metal', mx, 6.24, dl.z, 0.07, 1.16, 0.11);
    }
    // Exterior vertical door corrugation ribs
    for (let r = 1; r <= 5; r++) {
      const rx = dl.xMin + (r / 6) * dw;
      addBox(b, 'corrugated', rx, 2.86, dl.z + 0.06, 0.12, 5.42, 0.03);
    }
    // Bottom roller trucks & yellow hazard leading-edge bumper
    addBox(b, 'dark_metal', dl.xMin + 0.65, 0.14, dl.z, 0.55, 0.18, 0.15);
    addBox(b, 'dark_metal', dl.xMax - 0.65, 0.14, dl.z, 0.55, 0.18, 0.15);
    addBox(b, 'yellow_paint', dl.leadX, 1.85, dl.z, 0.12, 3.20, 0.15);
  }

  // Front entrance floodlights above header
  for (const fx of [-5.2, 0, 5.2]) {
    addBox(b, 'dark_metal', fx, 8.42, 13.78, 0.55, 0.22, 0.28);
    addBox(b, 'light_white', fx, 8.30, 13.84, 0.44, 0.06, 0.18);
  }

  // --- Exterior Gutters & Downspouts (排水管) ---
  for (const sgn of [-1, 1]) {
    // Full-length eave box gutter
    addBox(b, 'dark_metal', sgn * 16.92, 8.20, 0, 0.16, 0.18, 27.95);
    // 4 downspouts per side with top offset, wall clamps & concrete splash block
    const pipeZs = [-11.8, -4.0, 4.0, 11.8];
    for (let i = 0; i < pipeZs.length; i++) {
      const pz = pipeZs[i];
      addTube(b, 'dark_metal', [sgn * 16.92, 8.12, pz], [sgn * 16.82, 7.82, pz], 0.06, 0.06, 8, false);
      addTube(b, 'dark_metal', [sgn * 16.82, 7.82, pz], [sgn * 16.82, 0.34, pz], 0.06, 0.06, 8, false);
      addTube(b, 'dark_metal', [sgn * 16.82, 0.34, pz], [sgn * 16.92, 0.20, pz], 0.06, 0.06, 8, false);
      // Wall mounting straps
      for (const cy of [1.8, 4.2, 6.6]) {
        addBox(b, 'steel', sgn * 16.78, cy, pz, 0.14, 0.06, 0.16);
      }
      // Concrete splash pad
      addBox(b, 'concrete', sgn * 16.84, 0.05, pz, 0.30, 0.10, 0.42);
    }
  }

  // --- Side Personnel Door (+X side, Z = +8.8) & Secondary Equipment Door (-X side, Z = -8.8) ---
  // +X Personnel Door
  const pdz = 8.8;
  addBox(b, 'concrete', 16.84, 0.08, pdz, 0.32, 0.16, 1.50);
  addBox(b, 'dark_metal', 16.72, 1.28, pdz, 0.14, 2.26, 1.18);
  addBox(b, 'white_metal', 16.76, 1.26, pdz, 0.08, 2.14, 1.02);
  addBox(b, 'glass', 16.79, 1.72, pdz, 0.04, 0.46, 0.34);
  addBox(b, 'steel', 16.83, 1.16, pdz + 0.32, 0.08, 0.05, 0.22); // handle
  // Rain canopy above side door
  const canXf = xfMul(xfTranslate(16.86, 2.66, pdz), xfRotZ(-0.22));
  addBox(b, 'dark_metal', 0, 0, 0, 0.28, 0.06, 1.60, canXf);
  addBeam(b, 'steel', [16.72, 2.30, pdz - 0.68], [16.96, 2.62, pdz - 0.68], 0.04, 0.04);
  addBeam(b, 'steel', [16.72, 2.30, pdz + 0.68], [16.96, 2.62, pdz + 0.68], 0.04, 0.04);
  // Exterior bulkhead lamp above side door
  addBox(b, 'dark_metal', 16.78, 2.95, pdz, 0.10, 0.18, 0.28);
  addBox(b, 'light_white', 16.83, 2.95, pdz, 0.04, 0.12, 0.20);

  // -X Utility Double Door + Yellow Protective Bollards
  const udz = -8.8;
  addBox(b, 'dark_metal', -16.72, 1.38, udz, 0.14, 2.46, 2.20);
  addBox(b, 'steel', -16.76, 1.36, udz - 0.52, 0.08, 2.34, 1.00);
  addBox(b, 'steel', -16.76, 1.36, udz + 0.52, 0.08, 2.34, 1.00);
  for (const bz of [udz - 1.35, udz + 1.35]) {
    addCylinder(b, 'yellow_paint', -16.88, 0.48, bz, 0.08, 0.08, 0.96, 8);
  }

  // --- Roof Ventilators & Rear Exhaust Louvers (通風器) ---
  const ventZs = [-9.2, -3.1, 3.1, 9.2];
  for (let i = 0; i < ventZs.length; i++) {
    const vz = ventZs[i];
    // Square curb base straddling arch crest (Y = 11.35..11.62)
    addBevelBox(b, 'white_metal', 0, 11.48, vz, 0.92, 0.30, 0.92, 0.04);
    // Cylindrical throat & louvered rotary turbine drum
    addCylinder(b, 'steel', 0, 11.74, vz, 0.34, 0.36, 0.24, 10);
    addCylinder(b, 'dark_metal', 0, 11.86, vz, 0.42, 0.40, 0.12, 10);
    // Conical rain cap peaking at exact Y = 12.00m
    addCylinder(b, 'white_metal', 0, 11.96, vz, 0.48, 0.06, 0.08, 10);
  }

  // Rear gable large industrial exhaust louver boxes (2 units on -Z wall)
  for (const lx of [-5.2, 5.2]) {
    addBox(b, 'dark_metal', lx, 7.60, -13.78, 1.80, 1.40, 0.26);
    for (let s = 0; s < 5; s++) {
      const sy = 7.06 + s * 0.27;
      const slatXf = xfMul(xfTranslate(lx, sy, -13.86), xfRotX(0.45));
      addBox(b, 'steel', 0, 0, 0, 1.66, 0.14, 0.04, slatXf);
    }
  }

  // Aviation obstruction beacons at front & rear roof crest (peaking at Y = 12.00)
  for (const bz of [-13.55, 13.55]) {
    addCylinder(b, 'steel', 0, 11.68, bz, 0.04, 0.03, 0.46, 6);
    addCylinder(b, 'dark_metal', 0, 11.91, bz, 0.07, 0.06, 0.06, 8);
    addCylinder(b, 'light_red', 0, 11.97, bz, 0.055, 0.03, 0.06, 8);
  }

  return b.toGroup(T, 'hangar');
}

// ============================================================================
// 2. TOWER — Height 24m, Concrete Shaft + External Steel Stairs + Outward-Tilted Octagonal Cab, <= 12000 tris
// ============================================================================

function buildTower(T) {
  const b = createBuilder();
  const octRot = Math.PI / 8;

  // --- Base Plinth & Ground Entry Vestibule (Y = 0..2.8) ---
  addCylinder(b, 'concrete', 0, 0.40, 0, 3.55, 3.45, 0.80, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'concrete', 0, 1.80, 0, 3.20, 2.85, 2.00, 8, { flat: true, angleOffset: octRot });

  // Ground entry vestibule on +Z face
  addBevelBox(b, 'concrete', 0, 1.45, 3.30, 2.40, 2.90, 1.40, 0.06);
  addBox(b, 'concrete', 0, 0.10, 4.18, 1.80, 0.20, 0.55);
  addBox(b, 'dark_metal', 0, 1.28, 4.00, 1.24, 2.22, 0.10);
  addBox(b, 'steel', 0, 1.26, 4.03, 1.08, 2.10, 0.06);
  addBox(b, 'glass', 0, 1.72, 4.06, 0.42, 0.52, 0.03);
  addBox(b, 'dark_metal', 0, 2.58, 4.12, 1.60, 0.10, 0.48); // rain hood
  addBox(b, 'light_white', 0, 2.46, 4.08, 0.28, 0.08, 0.12);

  // --- Concrete Tower Shaft (Y = 2.8..13.8) ---
  addCylinder(b, 'concrete', 0, 8.30, 0, 2.75, 2.65, 11.00, 8, { flat: true, angleOffset: octRot });

  // Horizontal poured-concrete reveal rings & 4 diagonal corner buttress ribs
  for (const ry of [5.5, 8.3, 11.1, 13.7]) {
    addCylinder(b, 'concrete', 0, ry, 0, 2.84, 2.84, 0.22, 8, { flat: true, angleOffset: octRot });
  }
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI * 0.5;
    const rx = Math.cos(a) * 2.55;
    const rz = -Math.sin(a) * 2.55;
    const xf = xfMul(xfTranslate(rx, 8.30, rz), xfRotY(a));
    addBox(b, 'concrete', 0, 0, 0, 0.44, 11.0, 0.52, xf);
  }

  // Narrow vertical slit glazing on +X, +Z, -X shaft faces
  for (const faceAngle of [0, -Math.PI * 0.5, Math.PI]) {
    const dirX = Math.cos(faceAngle), dirZ = -Math.sin(faceAngle);
    const apothem = 2.48;
    for (const sy of [4.8, 7.6, 10.4, 12.6]) {
      const xf = xfMul(xfTranslate(dirX * apothem, sy, dirZ * apothem), xfRotY(faceAngle));
      addBox(b, 'dark_metal', 0, 0, 0, 0.16, 1.35, 0.62, xf);
      addBox(b, 'glass', 0.04, 0, 0, 0.06, 1.18, 0.46, xf);
    }
  }

  // --- Cantilevered Concrete Collar & Corbel Ribs (Y = 13.8..15.0) ---
  addCylinder(b, 'concrete', 0, 14.40, 0, 2.68, 4.68, 1.20, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'concrete', 0, 15.06, 0, 4.74, 4.74, 0.14, 8, { flat: true, angleOffset: octRot });
  // 8 radial structural corbel ribs supporting the overhang
  for (let i = 0; i < 8; i++) {
    const a = octRot + (i / 8) * Math.PI * 2;
    const c = Math.cos(a), s = -Math.sin(a);
    addBeam(b, 'concrete', [c * 2.50, 12.85, s * 2.50], [c * 4.42, 14.96, s * 4.42], 0.28, 0.36);
  }

  // --- External Steel Stair Tower (-Z side, Y = 0..15.0) ---
  // 4 vertical steel corner columns (X = +-1.95, Z = -2.55 and -4.55)
  const stZIn = -2.55, stZOut = -4.55;
  const stX = 1.95;
  const stTopY = 13.80;
  for (const sx of [-stX, stX]) {
    addBox(b, 'concrete', sx, 0.14, stZOut, 0.38, 0.28, 0.38);
    addBox(b, 'steel', sx, stTopY * 0.5, stZOut, 0.16, stTopY, 0.16);
    addBox(b, 'steel', sx, stTopY * 0.5, stZIn, 0.14, stTopY, 0.14);
  }
  // Horizontal tie-beams & exterior X-bracing on stair cage
  for (let lv = 1; lv <= 4; lv++) {
    const y0 = (lv - 1) * 3.40;
    const y1 = lv * 3.40;
    addBox(b, 'steel', 0, y1, stZOut, stX * 2, 0.12, 0.12);
    addBeam(b, 'steel', [-stX, y0 + 0.15, stZOut], [stX, y1, stZOut], 0.06, 0.06);
    addBeam(b, 'steel', [stX, y0 + 0.15, stZOut], [-stX, y1, stZOut], 0.06, 0.06);
    for (const sx of [-stX, stX]) {
      addBox(b, 'steel', sx, y1, (stZIn + stZOut) * 0.5, 0.12, 0.12, stZIn - stZOut);
    }
  }

  // 8 switchback half-flights (Y = 0 to 13.60, rise = 1.70m per half-flight)
  const halfRise = 1.70;
  const treadsPerFlight = 6;
  for (let k = 0; k < 8; k++) {
    const yStart = k * halfRise;
    const yEnd = (k + 1) * halfRise;
    const isOuter = (k % 2 === 0);
    const zCenter = isOuter ? -4.02 : -3.08;
    const xStart = isOuter ? -1.12 : 1.12;
    const xEnd = isOuter ? 1.12 : -1.12;

    // Two sloped stringer channels
    addBeam(b, 'steel', [xStart, yStart, zCenter - 0.42], [xEnd, yEnd, zCenter - 0.42], 0.05, 0.18);
    addBeam(b, 'steel', [xStart, yStart, zCenter + 0.42], [xEnd, yEnd, zCenter + 0.42], 0.05, 0.18);
    // Stair treads
    for (let t = 1; t <= treadsPerFlight; t++) {
      const f = (t - 0.5) / treadsPerFlight;
      const tx = xStart + (xEnd - xStart) * f;
      const ty = yStart + (yEnd - yStart) * f;
      addBox(b, 'dark_metal', tx, ty, zCenter, 0.28, 0.04, 0.80);
    }
    // Sloped handrail on outer edge of flight
    const railZ = isOuter ? zCenter - 0.42 : zCenter + 0.42;
    addBeam(b, 'yellow_paint', [xStart, yStart + 0.98, railZ], [xEnd, yEnd + 0.98, railZ], 0.04, 0.04);
    addBeam(b, 'yellow_paint', [xStart, yStart + 0.50, railZ], [xEnd, yEnd + 0.50, railZ], 0.03, 0.03);

    // Landing platform at yEnd
    const landX = isOuter ? 1.54 : -1.54;
    addBox(b, 'dark_metal', landX, yEnd - 0.03, -3.55, 0.84, 0.06, 2.00);
    addBox(b, 'steel', landX, yEnd - 0.08, -3.55, 0.88, 0.10, 2.04);
    // Landing perimeter safety rails (outer side + end)
    const endX = isOuter ? 1.94 : -1.94;
    addBox(b, 'yellow_paint', endX, yEnd + 0.98, -3.55, 0.04, 0.04, 2.00);
    addBox(b, 'yellow_paint', endX, yEnd + 0.50, -3.55, 0.03, 0.03, 2.00);
    addBox(b, 'yellow_paint', landX, yEnd + 0.98, stZOut, 0.84, 0.04, 0.04);
    addBox(b, 'yellow_paint', landX, yEnd + 0.50, stZOut, 0.84, 0.03, 0.03);
    addBox(b, 'steel', endX, yEnd + 0.50, -3.55, 0.04, 1.00, 0.04);
  }

  // Final exterior flight from Y = 13.60 landing up to Y = 15.10 observation balcony (outside collar at Z = -4.52)
  addBeam(b, 'steel', [-1.15, 13.60, -4.15], [0.55, 15.10, -4.15], 0.05, 0.18);
  addBeam(b, 'steel', [-1.15, 13.60, -4.85], [0.55, 15.10, -4.85], 0.05, 0.18);
  for (let t = 1; t <= 5; t++) {
    const f = (t - 0.5) / 5;
    addBox(b, 'dark_metal', -1.15 + 1.70 * f, 13.60 + 1.50 * f, -4.50, 0.28, 0.04, 0.68);
  }
  addBeam(b, 'yellow_paint', [-1.15, 14.58, -4.85], [0.55, 16.08, -4.85], 0.04, 0.04);
  addBeam(b, 'yellow_paint', [-1.15, 14.10, -4.85], [0.55, 15.60, -4.85], 0.03, 0.03);
  addBox(b, 'dark_metal', 0.82, 15.08, -4.50, 0.60, 0.06, 0.72); // step onto balcony

  // --- Observation Balcony Perimeter Guardrail (Y = 15.13..16.20) ---
  const balR = 4.62;
  for (let i = 0; i < 8; i++) {
    const a0 = octRot + (i / 8) * Math.PI * 2;
    const a1 = octRot + ((i + 1) / 8) * Math.PI * 2;
    const p0x = Math.cos(a0) * balR, p0z = -Math.sin(a0) * balR;
    const p1x = Math.cos(a1) * balR, p1z = -Math.sin(a1) * balR;
    // Corner post
    addBox(b, 'white_metal', p0x, 15.66, p0z, 0.06, 1.08, 0.06);
    // Mid-span post
    const mx = (p0x + p1x) * 0.5, mz = (p0z + p1z) * 0.5;
    // Leave small stair entry opening on the -Z face (i === 1 -> angles 67.5..112.5 deg -> sin > 0 -> -Z!)
    if (i !== 1) {
      addBox(b, 'white_metal', mx, 15.66, mz, 0.04, 1.08, 0.04);
      addBeam(b, 'white_metal', [p0x, 16.18, p0z], [p1x, 16.18, p1z], 0.05, 0.05);
      addBeam(b, 'white_metal', [p0x, 15.66, p0z], [p1x, 15.66, p1z], 0.035, 0.035);
      addBeam(b, 'steel', [p0x, 15.20, p0z], [p1x, 15.20, p1z], 0.03, 0.14);
    } else {
      // Partial rail to left of stair entry (stair lands near X = +0.82)
      addBeam(b, 'white_metal', [p1x, 16.18, p1z], [0.35, 16.18, p1z], 0.05, 0.05);
      addBeam(b, 'white_metal', [p1x, 15.66, p1z], [0.35, 15.66, p1z], 0.035, 0.035);
      addBox(b, 'white_metal', 0.35, 15.66, p1z, 0.04, 1.08, 0.04);
    }
  }

  // --- Outward-Tilted Octagonal Observation Cab (Y = 15.13..19.15) ---
  // Lower opaque angled apron wall (Y = 15.13..16.25, flares outward 3.35 -> 3.66)
  addCylinder(b, 'white_metal', 0, 15.69, 0, 3.35, 3.66, 1.12, 8, { flat: true, angleOffset: octRot });
  // Lower & upper glazing frame rings
  addCylinder(b, 'dark_metal', 0, 16.28, 0, 3.68, 3.70, 0.10, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'dark_metal', 0, 19.12, 0, 4.38, 4.40, 0.12, 8, { flat: true, angleOffset: octRot });

  // Outward-tilted octagonal glass panes (Y = 16.32..19.08, flares outward 3.64 -> 4.34, ~14 deg tilt!)
  addCylinder(b, 'glass', 0, 17.70, 0, 3.64, 4.34, 2.76, 8, { flat: true, openEnded: true, angleOffset: octRot });

  // 8 corner angled mullions + 8 mid-face angled mullions
  for (let i = 0; i < 8; i++) {
    const aCorner = octRot + (i / 8) * Math.PI * 2;
    const cC = Math.cos(aCorner), sC = -Math.sin(aCorner);
    addBeam(b, 'dark_metal', [cC * 3.67, 16.26, sC * 3.67], [cC * 4.37, 19.14, sC * 4.37], 0.14, 0.14);

    const aMid = (i / 8) * Math.PI * 2;
    const apB = 3.67 * Math.cos(octRot);
    const apT = 4.37 * Math.cos(octRot);
    const cM = Math.cos(aMid), sM = -Math.sin(aMid);
    addBeam(b, 'dark_metal', [cM * apB, 16.26, sM * apB], [cM * apT, 19.14, sM * apT], 0.08, 0.08);
  }

  // Interior ATC Cab Details (visible through glass)
  addCylinder(b, 'concrete', 0, 17.12, 0, 1.05, 1.05, 3.95, 8, { flat: true, angleOffset: octRot }); // core
  addCylinder(b, 'dark_metal', 0, 15.85, 0, 2.85, 2.95, 0.85, 8, { flat: true, angleOffset: octRot }); // console desk
  addCylinder(b, 'white_metal', 0, 16.32, 0, 2.98, 2.98, 0.08, 8, { flat: true, angleOffset: octRot });
  // 5 angled ATC radar/status screens around the desk
  for (let i = 0; i < 5; i++) {
    const a = -0.8 + i * 0.72;
    const mx = Math.cos(a) * 2.42, mz = -Math.sin(a) * 2.42;
    const xf = xfMul(xfMul(xfTranslate(mx, 16.62, mz), xfRotY(a)), xfRotZ(-0.28));
    addBox(b, 'dark_metal', 0, 0, 0, 0.08, 0.42, 0.62, xf);
    addBox(b, i % 2 === 0 ? 'light_green' : 'light_white', -0.045, 0, 0, 0.02, 0.34, 0.54, xf);
  }
  // Interior ceiling lighting ring
  addCylinder(b, 'light_white', 0, 18.96, 0, 2.40, 2.40, 0.06, 8, { flat: true, angleOffset: octRot });

  // --- Overhanging Sun-Visor Roof Canopy (Y = 19.16..20.00) ---
  addCylinder(b, 'white_metal', 0, 19.38, 0, 4.38, 4.86, 0.44, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'red_paint', 0, 19.68, 0, 4.86, 4.86, 0.18, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'white_metal', 0, 19.86, 0, 4.86, 4.55, 0.18, 8, { flat: true, angleOffset: octRot });
  addCylinder(b, 'concrete', 0, 19.98, 0, 4.25, 4.25, 0.08, 8, { flat: true, angleOffset: octRot });

  // --- Roof Deck Guardrails, Rotating Beacon, Radome & Antennas (Y = 20.0..24.0) ---
  // Octagonal roof perimeter guardrail
  const roofRailR = 4.05;
  for (let i = 0; i < 8; i++) {
    const a0 = octRot + (i / 8) * Math.PI * 2;
    const a1 = octRot + ((i + 1) / 8) * Math.PI * 2;
    const p0x = Math.cos(a0) * roofRailR, p0z = -Math.sin(a0) * roofRailR;
    const p1x = Math.cos(a1) * roofRailR, p1z = -Math.sin(a1) * roofRailR;
    addBox(b, 'white_metal', p0x, 20.56, p0z, 0.06, 1.08, 0.06);
    addBeam(b, 'white_metal', [p0x, 21.08, p0z], [p1x, 21.08, p1z], 0.045, 0.045);
    addBeam(b, 'white_metal', [p0x, 20.56, p0z], [p1x, 20.56, p1z], 0.035, 0.035);
  }

  // Roof access hatch & HVAC condenser box
  addBevelBox(b, 'white_metal', 0.2, 20.28, -1.6, 1.15, 0.52, 1.15, 0.04);
  addBevelBox(b, 'white_metal', 1.85, 20.42, -0.45, 0.95, 0.80, 1.25, 0.04);
  addBox(b, 'dark_metal', 1.85, 20.83, -0.45, 0.65, 0.04, 0.85);

  // Rotating Airport Beacon (front-right, Y = 20.0..22.45)
  const bx = 1.25, bz = 1.35;
  // Tripod/quad steel pedestal frame
  for (const ox of [-0.32, 0.32]) {
    for (const oz of [-0.32, 0.32]) {
      addBeam(b, 'steel', [bx + ox, 20.02, bz + oz], [bx + ox * 0.55, 21.65, bz + oz * 0.55], 0.05, 0.05);
    }
  }
  addBox(b, 'steel', bx, 21.68, bz, 0.52, 0.08, 0.52);
  addCylinder(b, 'dark_metal', bx, 21.86, bz, 0.16, 0.14, 0.28, 10);
  // Dual-ended rotating beacon drum (white + green opposing lenses)
  const beaconXf = xfMul(xfTranslate(bx, 22.16, bz), xfRotZ(Math.PI * 0.5));
  addCylinder(b, 'white_metal', 0, 0, 0, 0.24, 0.24, 0.64, 12, null, beaconXf);
  // +X end: white lens; -X end: green lens
  const lensPosXf = xfMul(xfTranslate(bx + 0.34, 22.16, bz), xfRotZ(-Math.PI * 0.5));
  const lensNegXf = xfMul(xfTranslate(bx - 0.34, 22.16, bz), xfRotZ(Math.PI * 0.5));
  addCylinder(b, 'light_white', 0, 0, 0, 0.18, 0.16, 0.06, 10, null, lensPosXf);
  addCylinder(b, 'glass', 0, 0.05, 0, 0.22, 0.14, 0.10, 10, null, lensPosXf);
  addCylinder(b, 'light_green', 0, 0, 0, 0.18, 0.16, 0.06, 10, null, lensNegXf);
  addCylinder(b, 'glass', 0, 0.05, 0, 0.22, 0.14, 0.10, 10, null, lensNegXf);

  // Weather Radar Radome (front-left, Y = 20.0..21.85)
  const rx = -1.35, rz = 1.20;
  addCylinder(b, 'steel', rx, 20.38, rz, 0.44, 0.48, 0.72, 12);
  const domeProf = [
    [0.48, 20.74],
    [0.64, 20.98],
    [0.68, 21.25],
    [0.60, 21.52],
    [0.42, 21.74],
    [0.18, 21.86],
    [0.0, 21.90],
  ];
  addLathe(b, 'white_metal', domeProf, 14, xfTranslate(rx, 0, rz));

  // Main Communications & Obstruction Mast (rear-left, reaching exact Y = 24.00m)
  const mx = -1.20, mz = -1.15;
  addCylinder(b, 'dark_metal', mx, 20.12, mz, 0.30, 0.26, 0.20, 8);
  addCylinder(b, 'white_metal', mx, 20.82, mz, 0.12, 0.10, 1.20, 10);
  addCylinder(b, 'red_paint', mx, 21.92, mz, 0.10, 0.08, 1.00, 10);
  addCylinder(b, 'white_metal', mx, 22.92, mz, 0.08, 0.06, 1.00, 10);
  addCylinder(b, 'steel', mx, 23.62, mz, 0.055, 0.04, 0.40, 8);
  // Top aviation red obstruction light peaking at exact Y = 24.00m
  addCylinder(b, 'dark_metal', mx, 23.84, mz, 0.08, 0.07, 0.06, 8);
  addCylinder(b, 'light_red', mx, 23.93, mz, 0.065, 0.025, 0.14, 8);
  // Dipole antenna cross-arms on mast
  for (const [ay, span, rot] of [[21.75, 1.25, 0], [22.55, 1.05, Math.PI * 0.5], [23.25, 0.85, 0.7]]) {
    const cx = Math.cos(rot) * span * 0.5;
    const cz = -Math.sin(rot) * span * 0.5;
    addBeam(b, 'steel', [mx - cx, ay, mz - cz], [mx + cx, ay, mz + cz], 0.035, 0.035);
    addCylinder(b, 'steel', mx - cx, ay, mz - cz, 0.018, 0.015, 0.72, 6);
    addCylinder(b, 'steel', mx + cx, ay, mz + cz, 0.018, 0.015, 0.72, 6);
  }
  // Secondary whip antenna & weather anemometer on rear-right
  const wx = 1.65, wz = -1.65;
  addCylinder(b, 'steel', wx, 21.20, wz, 0.045, 0.025, 2.36, 8);
  addBeam(b, 'steel', [wx - 0.45, 22.15, wz], [wx + 0.45, 22.15, wz], 0.025, 0.025);
  addCylinder(b, 'dark_metal', wx - 0.45, 22.25, wz, 0.07, 0.07, 0.08, 6);
  addBox(b, 'red_paint', wx + 0.45, 22.22, wz, 0.16, 0.12, 0.02);

  return b.toGroup(T, 'tower');
}

// ============================================================================
// 3. SHED — 10m (X) x 6m (Z) x 3.6m (Y), AC Units, Pipes, Door, Rain Awning, <= 5000 tris
// ============================================================================

function buildShed(T) {
  const b = createBuilder();

  // Main building body: X = -4.55..+4.25 (width 8.8m), Z = -2.60..+2.25 (depth 4.85m)
  // AC units on +X extend to X = +5.00; conduit/junction box on -X extends to X = -5.00
  // Rain awning on +Z extends to Z = +3.00; rear pipes/louver on -Z extend to Z = -3.00
  // Monopitch roof + vent peaks at Y = 3.60m

  const xL = -4.55, xR = 4.25, xC = (xL + xR) * 0.5, wMain = xR - xL;
  const zB = -2.60, zF = 2.25, zC = (zB + zF) * 0.5, dMain = zF - zB;

  // --- Concrete Foundation Pad, AC Pad & Entry Step ---
  addBevelBox(b, 'concrete', xC, 0.08, zC, wMain + 0.36, 0.16, dMain + 0.36, 0.03);
  addBevelBox(b, 'concrete', 4.66, 0.07, -0.30, 0.68, 0.14, 3.10, 0.03); // AC pad
  addBevelBox(b, 'concrete', -0.40, 0.07, 2.66, 2.20, 0.14, 0.58, 0.03); // Door step

  // --- Lower Concrete Curb & Corrugated Walls ---
  addBox(b, 'concrete', xC, 0.38, zC, wMain, 0.44, dMain);

  // Wall top heights for monopitch roof (sloping from Y = 3.32 at front +Z down to Y = 2.92 at rear -Z)
  const yWallF = 3.32, yWallB = 2.92;
  const yWallAtZ = (z) => yWallB + ((z - zB) / dMain) * (yWallF - yWallB);

  // Front (+Z) & Rear (-Z) corrugated walls
  addBox(b, 'corrugated', xC, (0.60 + yWallF) * 0.5, zF - 0.10, wMain, yWallF - 0.60, 0.20);
  addBox(b, 'corrugated', xC, (0.60 + yWallB) * 0.5, zB + 0.10, wMain, yWallB - 0.60, 0.20);

  // Side walls (trapezoids extruded in X via convex quads)
  for (const sgn of [-1, 1]) {
    const xOut = sgn < 0 ? xL : xR;
    const xIn = sgn < 0 ? xL + 0.20 : xR - 0.20;
    addFlatQuad(b, 'corrugated', [xOut, 0.60, zB], [xOut, 0.60, zF], [xOut, yWallF, zF], [xOut, yWallB, zB], [sgn, 0, 0]);
    addFlatQuad(b, 'corrugated', [xIn, 0.60, zF], [xIn, 0.60, zB], [xIn, yWallB, zB], [xIn, yWallF, zF], [-sgn, 0, 0]);
    // Side vertical wall ribs
    for (let r = 0; r < 6; r++) {
      const rz = zB + 0.45 + r * ((dMain - 0.90) / 5);
      const yt = yWallAtZ(rz) - 0.05;
      addBox(b, 'corrugated', xOut + sgn * 0.03, (0.62 + yt) * 0.5, rz, 0.05, yt - 0.62, 0.12);
    }
  }
  // Front & rear corrugated vertical ribs
  for (let r = 0; r < 10; r++) {
    const rx = xL + 0.45 + r * ((wMain - 0.90) / 9);
    addBox(b, 'corrugated', rx, (0.62 + yWallB) * 0.5, zB - 0.03, 0.12, yWallB - 0.64, 0.05);
    if (rx < -1.45 || rx > 0.70) {
      addBox(b, 'corrugated', rx, (0.62 + yWallF) * 0.5, zF + 0.03, 0.12, yWallF - 0.64, 0.05);
    }
  }
  // Corner trim flashing
  for (const cx of [xL, xR]) {
    addBox(b, 'white_metal', cx, (0.16 + yWallF) * 0.5, zF, 0.14, yWallF - 0.16, 0.14);
    addBox(b, 'white_metal', cx, (0.16 + yWallB) * 0.5, zB, 0.14, yWallB - 0.16, 0.14);
  }

  // --- Sloped Monopitch Standing-Seam Roof + Rear Gutter & Downspouts ---
  const roofPitch = Math.atan2(yWallF - yWallB, dMain); // positive pitch: front higher
  const roofLenZ = Math.hypot(dMain + 0.55, (yWallF - yWallB) * ((dMain + 0.55) / dMain));
  const roofMidY = (yWallF + yWallB) * 0.5 + 0.10;
  const roofXf = xfMul(xfTranslate(xC, roofMidY, zC), xfRotX(-roofPitch));
  addBox(b, 'corrugated', 0, 0, 0, wMain + 0.48, 0.14, roofLenZ, roofXf);
  // Roof fascia trim & standing seam ribs
  addBox(b, 'white_metal', 0, 0.01, roofLenZ * 0.5, wMain + 0.52, 0.18, 0.06, roofXf);
  addBox(b, 'white_metal', 0, 0.01, -roofLenZ * 0.5, wMain + 0.52, 0.18, 0.06, roofXf);
  for (let s = -4; s <= 4; s++) {
    addBox(b, 'white_metal', s * 1.04, 0.09, 0, 0.06, 0.05, roofLenZ - 0.04, roofXf);
  }
  // Rear gutter & 2 downspouts
  addBox(b, 'dark_metal', xC, yWallB - 0.02, zB - 0.30, wMain + 0.50, 0.12, 0.12);
  for (const dx of [xL + 0.25, xR - 0.25]) {
    addTube(b, 'dark_metal', [dx, yWallB - 0.06, zB - 0.30], [dx, yWallB - 0.32, zB - 0.14], 0.045, 0.045, 8, false);
    addTube(b, 'dark_metal', [dx, yWallB - 0.32, zB - 0.14], [dx, 0.22, zB - 0.14], 0.045, 0.045, 8, false);
    addTube(b, 'dark_metal', [dx, 0.22, zB - 0.14], [dx, 0.14, zB - 0.30], 0.045, 0.045, 8, false);
  }
  // Roof exhaust mushroom vent peaking at exact Y = 3.60m
  addCylinder(b, 'steel', 1.80, 3.36, 0.65, 0.18, 0.18, 0.28, 10);
  addCylinder(b, 'dark_metal', 1.80, 3.55, 0.65, 0.34, 0.08, 0.10, 10);

  // --- Front Double Equipment Door, Glazing & Rain Awning (門、雨遮) ---
  const doorX = -0.40;
  addBox(b, 'dark_metal', doorX, 1.28, zF + 0.02, 1.90, 2.26, 0.12);
  addBox(b, 'white_metal', doorX - 0.45, 1.26, zF + 0.05, 0.86, 2.14, 0.07);
  addBox(b, 'white_metal', doorX + 0.45, 1.26, zF + 0.05, 0.86, 2.14, 0.07);
  // Door louvers & lever handles
  addBox(b, 'dark_metal', doorX - 0.45, 0.62, zF + 0.09, 0.56, 0.36, 0.03);
  addBox(b, 'dark_metal', doorX + 0.45, 0.62, zF + 0.09, 0.56, 0.36, 0.03);
  addBox(b, 'steel', doorX + 0.10, 1.14, zF + 0.11, 0.16, 0.04, 0.08);
  addBox(b, 'steel', doorX - 0.10, 1.14, zF + 0.11, 0.16, 0.04, 0.08);

  // Front security glazing beside door
  addBox(b, 'dark_metal', 2.25, 1.72, zF + 0.02, 1.56, 0.96, 0.12);
  addBox(b, 'glass', 2.25, 1.72, zF + 0.05, 1.40, 0.80, 0.04);
  for (const bx of [1.75, 2.25, 2.75]) {
    addBox(b, 'steel', bx, 1.72, zF + 0.08, 0.03, 0.84, 0.03);
  }

  // Cantilevered Rain Awning (雨遮, extending to Z = +3.00)
  const awnXf = xfMul(xfTranslate(doorX, 2.66, 2.63), xfRotX(0.22));
  addBox(b, 'dark_metal', 0, 0, 0, 2.45, 0.08, 0.76, awnXf);
  addBox(b, 'white_metal', 0, 0.045, 0, 2.42, 0.03, 0.74, awnXf);
  for (const ax of [doorX - 1.12, doorX + 1.12]) {
    addBeam(b, 'steel', [ax, 2.15, zF + 0.04], [ax, 2.58, 2.94], 0.05, 0.05);
  }
  // Porch bulkhead light under awning
  addBox(b, 'dark_metal', doorX, 2.52, zF + 0.10, 0.34, 0.16, 0.14);
  addBox(b, 'light_white', doorX, 2.48, zF + 0.15, 0.26, 0.10, 0.06);

  // --- Two Industrial AC Outdoor Units (+X side, 冷氣外機) ---
  for (const az of [-1.05, 0.45]) {
    // Rubber vibration mounts
    for (const oz of [-0.42, 0.42]) {
      addBox(b, 'rubber', 4.66, 0.18, az + oz, 0.48, 0.08, 0.10);
    }
    // Main beveled condenser cabinet (X = 4.36..4.96)
    addBevelBox(b, 'white_metal', 4.66, 0.76, az, 0.60, 1.08, 1.14, 0.03);
    // Recessed circular fan shroud & protective cross grille on +X face
    const fanXf = xfMul(xfTranslate(4.97, 0.80, az - 0.14), xfRotZ(-Math.PI * 0.5));
    addCylinder(b, 'dark_metal', 0, 0, 0, 0.34, 0.32, 0.04, 12, null, fanXf);
    addCylinder(b, 'steel', 0, 0.025, 0, 0.09, 0.08, 0.03, 8, null, fanXf);
    addBox(b, 'dark_metal', 4.985, 0.80, az - 0.14, 0.02, 0.64, 0.03);
    addBox(b, 'dark_metal', 4.985, 0.80, az - 0.14, 0.02, 0.03, 0.64);
    // Side service louver & refrigerant pipe connection block
    addBox(b, 'dark_metal', 4.96, 0.55, az + 0.38, 0.04, 0.52, 0.22);
    // Insulated twin refrigerant lines with elbows entering +X wall
    addTube(b, 'rubber', [4.62, 0.45, az + 0.56], [4.62, 1.45, az + 0.56], 0.032, 0.032, 6, false);
    addTube(b, 'rubber', [4.62, 1.45, az + 0.56], [4.24, 1.45, az + 0.56], 0.032, 0.032, 6, false);
    addTube(b, 'steel', [4.52, 0.52, az + 0.56], [4.52, 1.32, az + 0.56], 0.022, 0.022, 6, false);
    addTube(b, 'steel', [4.52, 1.32, az + 0.56], [4.24, 1.32, az + 0.56], 0.022, 0.022, 6, false);
    addBox(b, 'dark_metal', 4.28, 1.38, az + 0.56, 0.10, 0.26, 0.16); // wall collar
  }
  // Yellow safety bollards protecting AC units
  for (const bz of [-1.76, 1.22]) {
    addCylinder(b, 'yellow_paint', 4.92, 0.46, bz, 0.065, 0.065, 0.92, 8);
  }

  // --- Exterior Electrical Box, Conduits & Rear Utility Piping (管線) ---
  // -X side: weatherproof electrical panel + conduits (extending to X = -5.00)
  addBevelBox(b, 'white_metal', -4.74, 1.45, 0.55, 0.34, 0.95, 0.72, 0.025);
  addBox(b, 'dark_metal', -4.92, 1.45, 0.78, 0.04, 0.18, 0.08); // latch
  addCylinder(b, 'red_paint', 0, 0, 0, 0.04, 0.04, 0.06, 8, null, xfMul(xfTranslate(-4.94, 1.65, 0.34), xfRotZ(Math.PI * 0.5))); // shutoff
  // Conduit drops & horizontal run along -X wall
  addTube(b, 'steel', [-4.72, 0.14, 0.42], [-4.72, 0.98, 0.42], 0.03, 0.03, 6, false);
  addTube(b, 'steel', [-4.72, 0.14, 0.66], [-4.72, 0.98, 0.66], 0.03, 0.03, 6, false);
  addTube(b, 'steel', [-4.72, 1.92, 0.55], [-4.72, 2.55, 0.55], 0.03, 0.03, 6, false);
  addTube(b, 'steel', [-4.72, 2.55, 0.55], [-4.72, 2.55, -2.10], 0.03, 0.03, 6, false);
  addTube(b, 'steel', [-4.72, 2.55, -2.10], [-4.54, 2.55, -2.10], 0.03, 0.03, 6, false);
  // Wall clamp brackets
  for (const cz of [-1.4, -0.4, 0.55]) {
    addBox(b, 'dark_metal', -4.64, 2.55, cz, 0.16, 0.05, 0.08);
  }
  // Warning bollard on -X side
  addCylinder(b, 'yellow_paint', -4.93, 0.46, 1.12, 0.065, 0.065, 0.92, 8);

  // Rear (-Z) exhaust louver box & utility fuel/water manifold pipes (extending to Z = -3.00)
  addBox(b, 'dark_metal', 1.45, 2.10, zB - 0.14, 1.35, 0.85, 0.24);
  for (let s = 0; s < 4; s++) {
    const slatXf = xfMul(xfTranslate(1.45, 1.80 + s * 0.19, zB - 0.24), xfRotX(0.45));
    addBox(b, 'steel', 0, 0, 0, 1.24, 0.11, 0.03, slatXf);
  }
  // Two flanged utility pipes descending on rear wall
  for (let p = 0; p < 2; p++) {
    const px = -2.20 + p * 0.42;
    const pMat = p === 0 ? 'yellow_paint' : 'steel';
    addTube(b, pMat, [px, 1.85, zB], [px, 1.85, zB - 0.34], 0.045, 0.045, 8, false);
    addTube(b, pMat, [px, 1.85, zB - 0.34], [px, 0.12, zB - 0.34], 0.045, 0.045, 8, false);
    addCylinder(b, 'dark_metal', px, 1.15, zB - 0.34, 0.085, 0.085, 0.06, 8); // valve flange
    addBox(b, 'red_paint', px, 1.15, zB - 0.38, 0.18, 0.04, 0.04); // valve handle
  }

  return b.toGroup(T, 'shed');
}

// ============================================================================
// 4. FUEL TRUCK — Length 7.0m (Z: -3.5..+3.5), Tank, Cab, Wheels, Reels, Handrails, <= 9000 tris
// ============================================================================

function buildFuelTruck(T) {
  const b = createBuilder();

  // --- Chassis Frame, Axles & Bumpers (Z: -3.50..+3.50) ---
  for (const sx of [-0.42, 0.42]) {
    addBox(b, 'dark_metal', sx, 0.62, 0.0, 0.12, 0.22, 6.72);
  }
  for (const cz of [-3.25, -1.65, -0.10, 1.25, 2.15, 3.25]) {
    addBox(b, 'dark_metal', 0, 0.62, cz, 0.92, 0.18, 0.12);
  }

  // Front & Rear axles + differential
  addTube(b, 'dark_metal', [-0.96, 0.44, 2.15], [0.96, 0.44, 2.15], 0.065, 0.065, 8, true);
  addTube(b, 'dark_metal', [-1.06, 0.44, -1.65], [1.06, 0.44, -1.65], 0.075, 0.075, 8, true);
  addCylinder(b, 'dark_metal', 0, 0, 0, 0.18, 0.18, 0.26, 8, null, xfMul(xfTranslate(0, 0.44, -1.65), xfRotX(Math.PI * 0.5)));

  // Front bumper (Z max = +3.50) + headlights + yellow hazard accents + tow hooks
  addBevelBox(b, 'dark_metal', 0, 0.60, 3.35, 2.26, 0.30, 0.28, 0.03);
  addBox(b, 'yellow_paint', -0.96, 0.60, 3.485, 0.30, 0.20, 0.03);
  addBox(b, 'yellow_paint', 0.96, 0.60, 3.485, 0.30, 0.20, 0.03);
  for (const hx of [-0.74, 0.74]) {
    addBox(b, 'dark_metal', hx, 0.64, 3.47, 0.26, 0.16, 0.05);
    addBox(b, 'light_white', hx, 0.64, 3.49, 0.20, 0.11, 0.02);
  }
  for (const tx of [-0.40, 0.40]) {
    addBox(b, 'steel', tx, 0.52, 3.44, 0.08, 0.08, 0.12);
  }

  // Rear underride bumper (Z min = -3.50) + tail lights
  addBevelBox(b, 'dark_metal', 0, 0.56, -3.37, 2.24, 0.24, 0.24, 0.025);
  addBox(b, 'yellow_paint', 0, 0.56, -3.485, 1.24, 0.10, 0.03);
  for (const tx of [-0.88, 0.88]) {
    addBox(b, 'red_paint', tx, 0.58, -3.48, 0.22, 0.12, 0.04);
    addBox(b, 'light_red', tx, 0.58, -3.49, 0.16, 0.08, 0.02);
  }

  // --- 6 Contoured Tires & Wheels (Front Single x2, Rear Dual x4, R = 0.44m, bottom Y = 0.00) ---
  function addWheel(wx, wy, wz, width, faceSign) {
    // faceSign: +1 faces +X, -1 faces -X
    const hw = width * 0.5;
    const rot = faceSign > 0 ? xfRotZ(-Math.PI * 0.5) : xfRotZ(Math.PI * 0.5);
    const xf = xfMul(xfTranslate(wx, wy, wz), rot);
    const tireProf = [
      [0.24, -hw],
      [0.39, -hw],
      [0.44, -hw * 0.78],
      [0.44, hw * 0.78],
      [0.39, hw],
      [0.24, hw],
    ];
    addLathe(b, 'rubber', tireProf, 18, xf);
    // Steel wheel rim & deep dish hub
    const rimProf = [
      [0.0, -hw * 0.55],
      [0.24, -hw * 0.55],
      [0.24, hw * 0.72],
      [0.19, hw * 0.72],
      [0.17, hw * 0.32],
      [0.10, hw * 0.32],
      [0.10, hw * 0.62],
      [0.0, hw * 0.66],
    ];
    addLathe(b, 'steel', rimProf, 14, xf);
  }

  // Front steer wheels (Z = +2.15)
  addWheel(-0.96, 0.44, 2.15, 0.28, -1);
  addWheel(0.96, 0.44, 2.15, 0.28, 1);
  // Rear dual drive wheels (Z = -1.65)
  addWheel(-0.74, 0.44, -1.65, 0.24, -1);
  addWheel(-1.02, 0.44, -1.65, 0.24, -1);
  addWheel(0.74, 0.44, -1.65, 0.24, 1);
  addWheel(1.02, 0.44, -1.65, 0.24, 1);

  // Rear wheel mudguards/fenders & rubber mudflaps
  for (const sgn of [-1, 1]) {
    addBox(b, 'dark_metal', sgn * 0.90, 0.96, -1.65, 0.62, 0.05, 1.12);
    const fFrontXf = xfMul(xfTranslate(sgn * 0.90, 0.80, -1.02), xfRotX(0.95));
    const fBackXf = xfMul(xfTranslate(sgn * 0.90, 0.80, -2.28), xfRotX(-0.95));
    addBox(b, 'dark_metal', 0, 0, 0, 0.62, 0.05, 0.40, fFrontXf);
    addBox(b, 'dark_metal', 0, 0, 0, 0.62, 0.05, 0.40, fBackXf);
    addBox(b, 'rubber', sgn * 0.90, 0.42, -2.42, 0.56, 0.46, 0.03);
  }

  // --- Side Under-Chassis Equipment (Filter Drum, Fire Extinguisher, Battery Box, Exhaust) ---
  // Left side (-X): aviation fuel filter/water separator drum + equipment box
  addBevelBox(b, 'dark_metal', -0.82, 0.62, 0.65, 0.48, 0.42, 0.78, 0.02);
  addCylinder(b, 'white_metal', 0, 0, 0, 0.20, 0.20, 0.76, 12, null, xfMul(xfTranslate(-0.82, 0.64, -0.35), xfRotX(Math.PI * 0.5)));
  addTube(b, 'steel', [-0.82, 0.74, -0.74], [-0.52, 0.84, -0.95], 0.035, 0.035, 6, false);

  // Right side (+X): chassis fuel tank + red fire extinguisher + exhaust stack
  addBevelBox(b, 'dark_metal', 0.82, 0.62, 0.55, 0.46, 0.38, 0.95, 0.02);
  addCylinder(b, 'red_paint', 0.92, 0.68, -0.32, 0.095, 0.095, 0.48, 10); // fire extinguisher
  addCylinder(b, 'dark_metal', 0.92, 0.95, -0.32, 0.04, 0.03, 0.08, 8);
  addCylinder(b, 'steel', 0, 0, 0, 0.09, 0.09, 0.58, 8, null, xfMul(xfTranslate(0.76, 0.55, 1.32), xfRotX(Math.PI * 0.5)));
  addTube(b, 'steel', [0.88, 0.68, 1.24], [0.88, 2.38, 1.24], 0.045, 0.045, 8, false); // vertical exhaust behind cab

  // --- Forward-Control Cab (駕駛室, Z = +1.35..+3.42, Y = 0.74..2.38) ---
  // Lower cab body
  addBevelBox(b, 'white_metal', 0, 1.18, 2.40, 2.20, 0.88, 2.04, 0.05);
  // Red aviation safety waist stripe around lower cab
  addBox(b, 'red_paint', 0, 1.06, 3.43, 2.12, 0.20, 0.03);
  addBox(b, 'red_paint', -1.11, 1.06, 2.40, 0.03, 0.20, 1.96);
  addBox(b, 'red_paint', 1.11, 1.06, 2.40, 0.03, 0.20, 1.96);
  // Front radiator grille slats
  addBox(b, 'dark_metal', 0, 1.04, 3.44, 1.36, 0.44, 0.04);
  for (let g = 0; g < 4; g++) {
    addBox(b, 'steel', 0, 0.90 + g * 0.10, 3.465, 1.26, 0.03, 0.02);
  }

  // Upper cab greenhouse with gently sloped front windshield (Y = 1.60..2.36)
  // Built from rear wall, roof, A/B pillars + recessed glazing so interior is visible!
  addBevelBox(b, 'white_metal', 0, 2.32, 2.30, 2.16, 0.16, 1.88, 0.04); // roof
  addBox(b, 'white_metal', 0, 1.96, 1.44, 2.16, 0.72, 0.14); // rear wall
  addBox(b, 'glass', 0, 1.96, 1.37, 1.30, 0.44, 0.04); // rear glass

  // Sloped front A-pillars & front windshield glazing
  for (const sgn of [-1, 1]) {
    addBeam(b, 'white_metal', [sgn * 1.02, 1.60, 3.36], [sgn * 1.00, 2.30, 3.16], 0.12, 0.12);
    addBox(b, 'white_metal', sgn * 1.02, 1.96, 1.50, 0.12, 0.72, 0.20); // B-pillar
    // Side door glazing
    addBox(b, 'glass', sgn * 1.05, 1.96, 2.36, 0.04, 0.62, 1.46);
    addBox(b, 'dark_metal', sgn * 1.08, 1.64, 2.36, 0.06, 0.05, 1.58);
    // Boarding steps & cab door handles
    addBox(b, 'dark_metal', sgn * 1.04, 0.46, 2.66, 0.18, 0.05, 0.46);
    addBox(b, 'dark_metal', sgn * 1.12, 1.30, 1.88, 0.04, 0.06, 0.18);
    // Cab boarding grab handrails (扶手)
    addTube(b, 'steel', [sgn * 1.13, 1.15, 1.56], [sgn * 1.13, 1.92, 1.56], 0.018, 0.018, 6, false);
    // Exterior side mirror arms & housings
    addTube(b, 'steel', [sgn * 1.08, 2.16, 3.06], [sgn * 1.24, 2.16, 3.18], 0.014, 0.014, 6, false);
    addTube(b, 'steel', [sgn * 1.08, 1.72, 3.16], [sgn * 1.24, 1.72, 3.18], 0.014, 0.014, 6, false);
    addBox(b, 'dark_metal', sgn * 1.24, 1.94, 3.18, 0.06, 0.34, 0.16);
  }
  // Sloped windshield glass + top visor + twin wipers
  const wsAngle = Math.atan2(3.36 - 3.16, 2.30 - 1.60); // ~16 deg backward tilt
  const wsXf = xfMul(xfTranslate(0, 1.95, 3.24), xfRotX(-wsAngle));
  addBox(b, 'glass', 0, 0, 0, 1.94, 0.68, 0.04, wsXf);
  addBox(b, 'dark_metal', 0, 0.34, 0.04, 2.02, 0.06, 0.08, wsXf);
  addBox(b, 'dark_metal', 0, 2.30, 3.24, 2.14, 0.08, 0.22); // sun visor
  for (const wx of [-0.42, 0.42]) {
    addBeam(b, 'dark_metal', [wx, 1.64, 3.37], [wx + 0.30, 1.92, 3.29], 0.025, 0.025);
  }
  // Cab interior silhouette (dashboard, steering wheel, 2 seats)
  addBox(b, 'dark_metal', 0, 1.56, 2.98, 1.92, 0.24, 0.48);
  addBox(b, 'dark_metal', -0.52, 1.64, 2.12, 0.52, 0.66, 0.46);
  addBox(b, 'dark_metal', 0.52, 1.64, 2.12, 0.52, 0.66, 0.46);
  addCylinder(b, 'dark_metal', 0, 0, 0, 0.18, 0.18, 0.04, 10, null, xfMul(xfTranslate(-0.52, 1.74, 2.74), xfRotX(0.95)));

  // Roof rotating airfield amber/red warning beacon (Y = 2.40..2.64)
  addCylinder(b, 'dark_metal', 0, 2.44, 2.65, 0.11, 0.10, 0.08, 10);
  addCylinder(b, 'yellow_paint', 0, 2.55, 2.65, 0.095, 0.08, 0.14, 10);
  addCylinder(b, 'light_red', 0, 2.62, 2.65, 0.075, 0.04, 0.04, 10);

  // --- Elliptical Aviation Fuel Tank (油罐, Z = -2.45..+1.10, Y = 0.88..2.06) ---
  // Smooth 24-point stadium/elliptical cross-section (width 2.12m, height 1.18m)
  const tankCy = 1.47;
  const tankRx = 1.06, tankRy = 0.59;
  const tankSegs = 24;
  const tankZ0 = -2.42, tankZ1 = 1.08;

  // Tank loft along Z with dished domed end caps (5 stations along Z)
  const tankStations = [
    { z: tankZ0 - 0.12, sx: 0.72, sy: 0.72 },
    { z: tankZ0, sx: 1.0, sy: 1.0 },
    { z: tankZ1, sx: 1.0, sy: 1.0 },
    { z: tankZ1 + 0.12, sx: 0.72, sy: 0.72 },
  ];

  // Build smooth elliptical tank shell in white_metal
  const bTank = b.getBucket('white_metal');
  const ringPts = [];
  for (let s = 0; s < tankStations.length; s++) {
    const st = tankStations[s];
    const pts = [];
    for (let i = 0; i <= tankSegs; i++) {
      const a = (i / tankSegs) * Math.PI * 2;
      // Superellipse (n=2.6) gives authentic flattened oval aviation fuel tank shape!
      const ca = Math.cos(a), sa = Math.sin(a);
      const sxp = Math.sign(ca) * Math.pow(Math.abs(ca), 0.80);
      const syp = Math.sign(sa) * Math.pow(Math.abs(sa), 0.80);
      pts.push([sxp * tankRx * st.sx, tankCy + syp * tankRy * st.sy, st.z, ca / tankRx, sa / tankRy]);
    }
    ringPts.push(pts);
  }
  const stV = [0, 0.28, 0.28 + (tankZ1 - tankZ0), 0.56 + (tankZ1 - tankZ0)];
  const tankPerim = 5.4;
  for (let s = 0; s < tankStations.length - 1; s++) {
    const r0 = ringPts[s], r1 = ringPts[s + 1];
    const base = bTank.count;
    for (let i = 0; i <= tankSegs; i++) {
      const p0 = r0[i], p1 = r1[i];
      const u = (i / tankSegs) * tankPerim;
      const n0 = norm3(p0[3], p0[4], s === 0 ? -0.4 : 0);
      const n1 = norm3(p1[3], p1[4], s === 2 ? 0.4 : 0);
      b.addVert(bTank, p0[0], p0[1], p0[2], n0[0], n0[1], n0[2], u, stV[s]);
      b.addVert(bTank, p1[0], p1[1], p1[2], n1[0], n1[1], n1[2], u, stV[s + 1]);
    }
    // Winding: (k, k+3, k+1) and (k, k+2, k+3) -> outward radial normal (+X at a=0)!
    for (let i = 0; i < tankSegs; i++) {
      const k = base + i * 2;
      b.addTri(bTank, k, k + 3, k + 1);
      b.addTri(bTank, k, k + 2, k + 3);
    }
  }
  // Flat dished center bulkheads closing both ends
  const endBackBase = bTank.count;
  const rBack = ringPts[0];
  for (let i = 0; i < tankSegs; i++) {
    b.addVert(bTank, rBack[i][0], rBack[i][1], rBack[i][2], 0, 0, -1, -rBack[i][0], rBack[i][1]);
  }
  for (let i = 1; i < tankSegs - 1; i++) {
    b.addTri(bTank, endBackBase, endBackBase + i + 1, endBackBase + i);
  }
  const endFrontBase = bTank.count;
  const rFront = ringPts[tankStations.length - 1];
  for (let i = 0; i < tankSegs; i++) {
    b.addVert(bTank, rFront[i][0], rFront[i][1], rFront[i][2], 0, 0, 1, rFront[i][0], rFront[i][1]);
  }
  for (let i = 1; i < tankSegs - 1; i++) {
    b.addTri(bTank, endFrontBase, endFrontBase + i, endFrontBase + i + 1);
  }

  // Red horizontal hazard stripe on both sides of the tank
  for (const sgn of [-1, 1]) {
    addBox(b, 'red_paint', sgn * 1.07, tankCy, -0.67, 0.025, 0.24, 3.42);
  }
  // 4 Structural chassis bolsters & steel tank-saddle cradles
  for (const bz of [-2.10, -1.15, -0.20, 0.75]) {
    addBox(b, 'dark_metal', 0, 0.82, bz, 1.56, 0.24, 0.16);
    // Steel tie-down strap hugging tank sides
    for (const sgn of [-1, 1]) {
      addBox(b, 'steel', sgn * 1.06, tankCy, bz, 0.04, 0.82, 0.07);
    }
  }

  // --- Tank Top Spill Coaming, Manholes, Walkway & Safety Handrails (扶手) ---
  addBox(b, 'steel', 0, 2.08, -0.67, 1.18, 0.12, 3.24); // coaming frame
  addBox(b, 'dark_metal', 0, 2.13, -0.67, 1.06, 0.04, 3.12); // anti-slip catwalk grating
  // Two bolted circular fuel manhole domes + pressure vents
  for (const mz of [-1.45, 0.15]) {
    addCylinder(b, 'steel', 0, 2.20, mz, 0.28, 0.26, 0.12, 12);
    addCylinder(b, 'dark_metal', 0, 2.28, mz, 0.22, 0.20, 0.04, 12);
    addBox(b, 'steel', 0, 2.31, mz, 0.42, 0.03, 0.05);
  }
  // Folding-style tubular steel safety handrails along top of tank (Y = 2.14..2.64)
  for (const sgn of [-1, 1]) {
    const rx = sgn * 0.56;
    addTube(b, 'yellow_paint', [rx, 2.62, -2.26], [rx, 2.62, 0.92], 0.02, 0.02, 6, false);
    addTube(b, 'yellow_paint', [rx, 2.38, -2.26], [rx, 2.38, 0.92], 0.016, 0.016, 6, false);
    for (const pz of [-2.26, -1.20, -0.14, 0.92]) {
      addTube(b, 'yellow_paint', [rx, 2.12, pz], [rx, 2.62, pz], 0.018, 0.018, 6, false);
    }
  }
  addTube(b, 'yellow_paint', [-0.56, 2.62, 0.92], [0.56, 2.62, 0.92], 0.02, 0.02, 6, false);

  // Rear access ladder on left side of rear cabinet (X = -0.82, Z = -3.38)
  for (const lx of [-0.96, -0.62]) {
    addTube(b, 'steel', [lx, 0.64, -3.36], [lx, 2.48, -3.36], 0.018, 0.018, 6, false);
    addTube(b, 'steel', [lx, 2.48, -3.36], [lx, 2.48, -2.26], 0.018, 0.018, 6, false);
  }
  for (let ly = 0.85; ly <= 2.30; ly += 0.28) {
    addTube(b, 'steel', [-0.96, ly, -3.36], [-0.62, ly, -3.36], 0.014, 0.014, 6, false);
  }

  // --- Rear Pumping Bay & Dual Aviation Hose Reels (捲盤, Z = -3.35..-2.50) ---
  // Pumping cabinet housing
  addBox(b, 'white_metal', 0, 1.38, -2.86, 2.10, 1.24, 0.68);
  addBox(b, 'dark_metal', 0.14, 1.36, -3.14, 1.72, 1.06, 0.24); // recessed bay
  // Side cabinet frame trims
  addBox(b, 'steel', -0.96, 1.38, -3.18, 0.12, 1.24, 0.08);
  addBox(b, 'steel', 0.98, 1.38, -3.18, 0.12, 1.24, 0.08);

  // Two large hose reels (捲盤) side by side inside/protruding from rear bay
  for (const rx of [-0.26, 0.56]) {
    const reelXf = xfMul(xfTranslate(rx, 1.46, -3.12), xfRotZ(Math.PI * 0.5));
    // Steel side flanges of spool
    addCylinder(b, 'steel', 0, -0.22, 0, 0.30, 0.30, 0.03, 14, null, reelXf);
    addCylinder(b, 'steel', 0, 0.22, 0, 0.30, 0.30, 0.03, 14, null, reelXf);
    // Coiled black rubber refueling hose drum (ribbed lathe profile)
    const hoseProf = [
      [0.14, -0.20],
      [0.26, -0.19],
      [0.24, -0.13],
      [0.26, -0.07],
      [0.24, -0.01],
      [0.26, 0.05],
      [0.24, 0.11],
      [0.26, 0.17],
      [0.14, 0.20],
    ];
    addLathe(b, 'rubber', hoseProf, 14, reelXf);
    // Central drive hub & rewind motor
    addCylinder(b, 'dark_metal', 0, 0.28, 0, 0.08, 0.07, 0.10, 8, null, reelXf);
    // Refueling nozzle holstered beneath reel
    addTube(b, 'steel', [rx, 1.04, -3.28], [rx + 0.14, 1.04, -3.28], 0.03, 0.025, 6, false);
    addTube(b, 'dark_metal', [rx + 0.14, 1.04, -3.28], [rx + 0.22, 0.94, -3.28], 0.02, 0.016, 6, false);
  }
  // Manifold pressure gauges, control valves & static grounding reel on rear bay
  addCylinder(b, 'yellow_paint', 0, 0, 0, 0.11, 0.11, 0.08, 10, null, xfMul(xfTranslate(-0.44, 0.96, -3.24), xfRotX(Math.PI * 0.5))); // grounding cable reel
  addBox(b, 'steel', 0.16, 1.94, -3.22, 1.46, 0.16, 0.10); // instrument bar
  for (let g = 0; g < 3; g++) {
    addCylinder(b, 'white_metal', 0, 0, 0, 0.055, 0.055, 0.04, 8, null, xfMul(xfTranslate(-0.22 + g * 0.24, 1.94, -3.28), xfRotX(Math.PI * 0.5)));
  }
  for (let v = 0; v < 2; v++) {
    addCylinder(b, 'red_paint', 0, 0, 0, 0.05, 0.05, 0.05, 8, null, xfMul(xfTranslate(0.58 + v * 0.22, 1.94, -3.28), xfRotX(Math.PI * 0.5)));
  }

  return b.toGroup(T, 'fuelTruck');
}

// ============================================================================
// 5. WINDSOCK — Pole Height 6m, Orange Fabric Sock in 'sock' Group (Origin at Pole Top Swivel), <= 1500 tris
// ============================================================================

function buildWindsock(T) {
  const root = new T.Group();
  root.name = 'windsock';

  // --- Stationary Pole Assembly (Y = 0..6.00) ---
  const bPole = createBuilder();

  // Concrete foundation plinth
  addCylinder(bPole, 'concrete', 0, 0.12, 0, 0.34, 0.28, 0.24, 8, { flat: true });
  // Steel base flange plate + 4 anchor bolts
  addCylinder(bPole, 'dark_metal', 0, 0.26, 0, 0.18, 0.18, 0.04, 10);
  for (let i = 0; i < 4; i++) {
    const a = (i + 0.5) * Math.PI * 0.5;
    addCylinder(bPole, 'steel', Math.cos(a) * 0.13, 0.30, -Math.sin(a) * 0.13, 0.016, 0.016, 0.05, 6);
  }
  // Maintenance tilt-hinge clevis bracket at Y = 0.85m
  addBox(bPole, 'steel', 0, 0.85, 0, 0.18, 0.22, 0.14);
  addCylinder(bPole, 'dark_metal', 0, 0, 0, 0.026, 0.026, 0.22, 8, null, xfMul(xfTranslate(0, 0.85, 0), xfRotZ(Math.PI * 0.5)));

  // Tapered 5-band red/white high-visibility mast (Y = 0.28..5.90)
  const bands = [
    { y0: 0.28, y1: 1.40, mat: 'red_paint' },
    { y0: 1.40, y1: 2.52, mat: 'white_metal' },
    { y0: 2.52, y1: 3.64, mat: 'red_paint' },
    { y0: 3.64, y1: 4.76, mat: 'white_metal' },
    { y0: 4.76, y1: 5.90, mat: 'red_paint' },
  ];
  const rAtY = (y) => 0.068 - (y / 6.0) * 0.030;
  for (let i = 0; i < bands.length; i++) {
    const seg = bands[i];
    addCylinder(bPole, seg.mat, 0, (seg.y0 + seg.y1) * 0.5, 0, rAtY(seg.y0), rAtY(seg.y1), seg.y1 - seg.y0, 12, { openEnded: true });
  }
  // Top swivel bearing spindle (Y = 5.90..6.00)
  addCylinder(bPole, 'dark_metal', 0, 5.95, 0, 0.046, 0.042, 0.10, 10);

  const poleGroup = bPole.toGroup(T);
  while (poleGroup.children.length > 0) {
    root.add(poleGroup.children[0]);
  }

  // --- Rotating 'sock' Group (Origin at Pole Top Swivel: Y = 6.00) ---
  const bSock = createBuilder();

  // Swivel sleeve & hub at local (0, 0, 0)
  addCylinder(bSock, 'dark_metal', 0, -0.02, 0, 0.052, 0.052, 0.14, 10);
  addCylinder(bSock, 'steel', 0, 0.06, 0, 0.044, 0.020, 0.04, 10);
  // Horizontal arm & 4 radial spreader struts holding throat ring at X = +0.32
  addTube(bSock, 'steel', [0, 0, 0], [0.14, 0, 0], 0.016, 0.016, 6, false);
  const throatX = 0.32;
  const throatR = 0.25;
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    addTube(bSock, 'steel', [0.12, 0, 0], [throatX, Math.sin(a) * throatR, Math.cos(a) * throatR], 0.010, 0.010, 6, false);
  }
  // Throat hoop ring (12 tube segments around circle in YZ plane at x = throatX)
  const hoopSegs = 12;
  for (let i = 0; i < hoopSegs; i++) {
    const a0 = (i / hoopSegs) * Math.PI * 2;
    const a1 = ((i + 1) / hoopSegs) * Math.PI * 2;
    const p0 = [throatX, Math.sin(a0) * throatR, Math.cos(a0) * throatR];
    const p1 = [throatX, Math.sin(a1) * throatR, Math.cos(a1) * throatR];
    addTube(bSock, 'steel', p0, p1, 0.012, 0.012, 6, true);
  }

  // Drooping double-walled orange fabric cone blowing toward +X
  const nLen = 8;
  const nCirc = 14;
  const sockLen = 2.25;
  const wallT = 0.008;

  const centerAt = (t) => [
    throatX + sockLen * t,
    -0.38 * Math.pow(t, 1.55) + 0.024 * Math.sin(t * Math.PI * 2.5),
    0.028 * Math.sin(t * Math.PI * 1.8) * t,
  ];
  const radiusAt = (t, a) => {
    const baseR = throatR * (1 - 0.56 * t);
    const ripple = 1 + 0.042 * t * Math.sin(a * 4 + t * 5.0);
    return baseR * ripple;
  };

  // Precompute rings (outer & inner) with smooth normals
  const outRings = [];
  const inRings = [];
  const ringS = [];
  let accumS = 0;
  let prevC = centerAt(0);

  for (let k = 0; k <= nLen; k++) {
    const t = k / nLen;
    const c = centerAt(t);
    if (k > 0) {
      accumS += Math.hypot(c[0] - prevC[0], c[1] - prevC[1], c[2] - prevC[2]);
    }
    prevC = c;
    ringS.push(accumS);

    const cPrev = centerAt(Math.max(0, t - 0.01));
    const cNext = centerAt(Math.min(1, t + 0.01));
    const Tvec = norm3(cNext[0] - cPrev[0], cNext[1] - cPrev[1], cNext[2] - cPrev[2]);
    const Vvec = norm3(...cross3(0, 0, 1, Tvec[0], Tvec[1], Tvec[2]));
    const Uvec = norm3(...cross3(Tvec[0], Tvec[1], Tvec[2], Vvec[0], Vvec[1], Vvec[2]));

    const rOut = [];
    const rIn = [];
    for (let i = 0; i <= nCirc; i++) {
      const a = (i / nCirc) * Math.PI * 2;
      const ca = Math.cos(a), sa = Math.sin(a);
      const rad = radiusAt(t, a);
      const rx = ca * Uvec[0] + sa * Vvec[0];
      const ry = ca * Uvec[1] + sa * Vvec[1];
      const rz = ca * Uvec[2] + sa * Vvec[2];
      // Taper tilts outward normal slightly toward +T
      const nOut = norm3(rx + 0.06 * Tvec[0], ry + 0.06 * Tvec[1], rz + 0.06 * Tvec[2]);
      rOut.push([c[0] + rx * rad, c[1] + ry * rad, c[2] + rz * rad, nOut[0], nOut[1], nOut[2], rad]);
      const radIn = Math.max(0.03, rad - wallT);
      rIn.push([c[0] + rx * radIn, c[1] + ry * radIn, c[2] + rz * radIn, -nOut[0], -nOut[1], -nOut[2], radIn]);
    }
    outRings.push(rOut);
    inRings.push(rIn);
  }

  const bf = bSock.getBucket('fabric_orange');
  // Outer wall (winding verified: e1 = +T, e2 = +V -> e1 x e2 = +U outward!)
  for (let k = 0; k < nLen; k++) {
    const r0 = outRings[k], r1 = outRings[k + 1];
    const base = bf.count;
    for (let i = 0; i <= nCirc; i++) {
      const p0 = r0[i], p1 = r1[i];
      const u0 = (i / nCirc) * (2 * Math.PI * p0[6]);
      const u1 = (i / nCirc) * (2 * Math.PI * p1[6]);
      bSock.addVert(bf, p0[0], p0[1], p0[2], p0[3], p0[4], p0[5], ringS[k], u0);
      bSock.addVert(bf, p1[0], p1[1], p1[2], p1[3], p1[4], p1[5], ringS[k + 1], u1);
    }
    for (let i = 0; i < nCirc; i++) {
      const idx0 = base + i * 2;
      bSock.addTri(bf, idx0, idx0 + 1, idx0 + 3);
      bSock.addTri(bf, idx0, idx0 + 3, idx0 + 2);
    }
  }
  // Inner wall (opposite winding -> normals face hollow interior!)
  for (let k = 0; k < nLen; k++) {
    const r0 = inRings[k], r1 = inRings[k + 1];
    const base = bf.count;
    for (let i = 0; i <= nCirc; i++) {
      const p0 = r0[i], p1 = r1[i];
      const u0 = (i / nCirc) * (2 * Math.PI * p0[6]);
      const u1 = (i / nCirc) * (2 * Math.PI * p1[6]);
      bSock.addVert(bf, p0[0], p0[1], p0[2], p0[3], p0[4], p0[5], ringS[k], u0);
      bSock.addVert(bf, p1[0], p1[1], p1[2], p1[3], p1[4], p1[5], ringS[k + 1], u1);
    }
    for (let i = 0; i < nCirc; i++) {
      const idx0 = base + i * 2;
      bSock.addTri(bf, idx0, idx0 + 3, idx0 + 1);
      bSock.addTri(bf, idx0, idx0 + 2, idx0 + 3);
    }
  }
  // Stitch throat hem (k = 0, facing -X) and tail hem (k = nLen, facing +X)
  for (let i = 0; i < nCirc; i++) {
    addFlatQuad(bSock, 'fabric_orange', outRings[0][i], outRings[0][i + 1], inRings[0][i + 1], inRings[0][i], [-1, 0, 0]);
    addFlatQuad(bSock, 'fabric_orange', outRings[nLen][i], inRings[nLen][i], inRings[nLen][i + 1], outRings[nLen][i + 1], [1, 0, 0]);
  }

  const sockGroup = bSock.toGroup(T, 'sock');
  sockGroup.position.set(0, 6.0, 0);
  root.add(sockGroup);

  return root;
}

// ============================================================================
// 6. EDGE LIGHT — Height 0.35m, Metal Base + Glass Fresnel Dome, <= 300 tris
// ============================================================================

function buildEdgeLight(T) {
  const b = createBuilder();

  // Mounting flange base plate (Y = 0.00..0.025, 28 tris)
  addCylinder(b, 'dark_metal', 0, 0.0125, 0, 0.085, 0.082, 0.025, 8);
  // Yellow frangible breakaway column (Y = 0.025..0.145, 16 tris)
  addCylinder(b, 'yellow_paint', 0, 0.085, 0, 0.024, 0.024, 0.120, 8, { openEnded: true });
  // Stepped metal lamp cup housing (Y = 0.140..0.205, ~68 tris)
  const cupProf = [
    [0.0, 0.140],
    [0.032, 0.140],
    [0.068, 0.168],
    [0.072, 0.205],
    [0.062, 0.205],
  ];
  addLathe(b, 'dark_metal', cupProf, 10);
  // Two stainless clamp latches (24 tris)
  addBox(b, 'steel', -0.074, 0.195, 0, 0.014, 0.032, 0.018);
  addBox(b, 'steel', 0.074, 0.195, 0, 0.014, 0.032, 0.018);
  // Inner glowing lamp emitter core (Y = 0.205..0.285, 24 tris)
  const bulbProf = [
    [0.026, 0.205],
    [0.026, 0.268],
    [0.0, 0.285],
  ];
  addLathe(b, 'light_white', bulbProf, 8);
  // Glass Fresnel dome lens peaking at exact Y = 0.350m (70 tris)
  const domeProf = [
    [0.063, 0.202],
    [0.061, 0.268],
    [0.052, 0.308],
    [0.032, 0.336],
    [0.0, 0.350],
  ];
  addLathe(b, 'glass', domeProf, 10);

  return b.toGroup(T, 'edgeLight');
}

// ============================================================================
// 7. PAPI — Width 1.2m (Z) x Height 0.6m (Y), Front Facing -X with 3 Lenses, <= 800 tris
// ============================================================================

function buildPapi(T) {
  const b = createBuilder();

  // --- Four Frangible Mounting Legs & Base Plates (Y = 0.00..0.22, 120 tris) ---
  for (const lx of [-0.16, 0.16]) {
    for (const lz of [-0.46, 0.46]) {
      addBox(b, 'dark_metal', lx, 0.01, lz, 0.12, 0.02, 0.12);
      addCylinder(b, 'steel', lx, 0.12, lz, 0.020, 0.020, 0.20, 6, { openEnded: true });
    }
    // Cross-tie bar between legs
    addBox(b, 'steel', lx, 0.11, 0, 0.025, 0.025, 0.90);
  }

  // --- Main High-Visibility Optical Housing Box (Width Z = 1.20, Height Y = 0.22..0.60) ---
  // Main beveled body (X = -0.22..+0.26, Y = 0.22..0.575, Z = -0.60..+0.60, 44 tris)
  addBevelBox(b, 'yellow_paint', 0.02, 0.3975, 0, 0.48, 0.355, 1.20, 0.022);
  // Top hinged service lid reaching exact Y = 0.600m (12 tris)
  addBox(b, 'yellow_paint', 0.02, 0.5875, 0, 0.50, 0.025, 1.20);
  // Rear hinges & front latch clips (48 tris)
  for (const hz of [-0.36, 0.36]) {
    addBox(b, 'dark_metal', 0.27, 0.57, hz, 0.04, 0.05, 0.08);
    addBox(b, 'steel', -0.225, 0.54, hz, 0.03, 0.06, 0.05);
  }
  // Recessed dark optical baffle face on -X side (12 tris)
  addBox(b, 'dark_metal', -0.225, 0.395, 0, 0.03, 0.28, 1.10);
  // Front glare/rain visor hood projecting toward -X (36 tris)
  addBox(b, 'dark_metal', -0.285, 0.555, 0, 0.12, 0.02, 1.14);
  addBox(b, 'dark_metal', -0.285, 0.41, -0.56, 0.12, 0.28, 0.02);
  addBox(b, 'dark_metal', -0.285, 0.41, 0.56, 0.12, 0.28, 0.02);
  // Rear junction box & heat sink ribs (48 tris)
  addBox(b, 'dark_metal', 0.29, 0.37, 0, 0.06, 0.18, 0.34);
  for (const fz of [-0.40, 0.0, 0.40]) {
    addBox(b, 'dark_metal', 0.27, 0.395, fz, 0.03, 0.26, 0.03);
  }

  // --- Three Optical Lenses Facing -X (at Z = -0.34, 0, +0.34, Y = 0.395) ---
  // Rotate lathe/cylinder so local +Y points along world -X: xfRotZ(Math.PI * 0.5)
  const faceNegX = xfRotZ(Math.PI * 0.5);
  const lensZs = [-0.34, 0, 0.34];

  for (let i = 0; i < 3; i++) {
    const lz = lensZs[i];
    const lXf = xfMul(xfTranslate(-0.235, 0.395, lz), faceNegX);

    // Protruding cylindrical lens bezel (open tube + beveled rim, 40 tris)
    const bezelProf = [
      [0.105, 0.0],
      [0.105, 0.052],
      [0.092, 0.056],
    ];
    addLathe(b, 'dark_metal', bezelProf, 10, lXf);

    // Inner PAPI split optics backing: upper white semicircle + lower red semicircle facing -X (8 tris)
    const segHalf = 4;
    const radOpt = 0.088;
    const xOpt = -0.258;
    // Upper half (light_white, angle 0..PI in Y >= 0)
    const bw = b.getBucket('light_white');
    const wBase = bw.count;
    for (let k = 0; k <= segHalf; k++) {
      const a = (k / segHalf) * Math.PI;
      const py = Math.sin(a) * radOpt;
      const pz = Math.cos(a) * radOpt;
      b.addVert(bw, xOpt, 0.395 + py, lz + pz, -1, 0, 0, pz + radOpt, py + radOpt);
    }
    // Check winding facing -X: as a increases 0..PI, (pz, py) goes (+r, 0) -> (0, +r) -> (-r, 0).
    // e1 = (0, +r, -r), e2 = (0, 0, -2r) -> e1 x e2 = (-2r^2, 0, 0) -> -X! Outward!
    for (let k = 1; k < segHalf; k++) {
      b.addTri(bw, wBase, wBase + k, wBase + k + 1);
    }
    // Lower half (light_red, angle PI..2PI in Y <= 0)
    const br = b.getBucket('light_red');
    const rBase = br.count;
    for (let k = 0; k <= segHalf; k++) {
      const a = Math.PI + (k / segHalf) * Math.PI;
      const py = Math.sin(a) * radOpt;
      const pz = Math.cos(a) * radOpt;
      b.addVert(br, xOpt, 0.395 + py, lz + pz, -1, 0, 0, pz + radOpt, py + radOpt);
    }
    for (let k = 1; k < segHalf; k++) {
      b.addTri(br, rBase, rBase + k, rBase + k + 1);
    }

    // Convex glass objective lens dome facing -X (30 tris)
    const lensProf = [
      [0.092, 0.036],
      [0.068, 0.056],
      [0.0, 0.066],
    ];
    addLathe(b, 'glass', lensProf, 10, lXf);
  }

  return b.toGroup(T, 'papi');
}

// ============================================================================
// EXPORTS
// ============================================================================

export const parts = {
  hangar: buildHangar,
  tower: buildTower,
  shed: buildShed,
  fuelTruck: buildFuelTruck,
  windsock: buildWindsock,
  edgeLight: buildEdgeLight,
  papi: buildPapi,
};
