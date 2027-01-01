// Original exoplanet landmark rock formations (6 assets)
// Allowed material names: redrock, ice, basalt, moss, dark_rock

function makeRng(seed) {
  let s = seed >>> 0;
  return function next() {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function hash3(ix, iy, iz, seed) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iy, 668265263) + Math.imul(iz, 2147483647) + Math.imul(seed, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return ((h >>> 0) / 4294967295) * 2 - 1;
}

function fade(t) {
  return t * t * t * (t * (t * 6 - 15) + 10);
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function smoothstep(edge0, edge1, x) {
  const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

function noise3(x, y, z, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const iz = Math.floor(z);
  const fx = fade(x - ix);
  const fy = fade(y - iy);
  const fz = fade(z - iz);

  const c000 = hash3(ix, iy, iz, seed);
  const c100 = hash3(ix + 1, iy, iz, seed);
  const c010 = hash3(ix, iy + 1, iz, seed);
  const c110 = hash3(ix + 1, iy + 1, iz, seed);
  const c001 = hash3(ix, iy, iz + 1, seed);
  const c101 = hash3(ix + 1, iy, iz + 1, seed);
  const c011 = hash3(ix, iy + 1, iz + 1, seed);
  const c111 = hash3(ix + 1, iy + 1, iz + 1, seed);

  const x00 = lerp(c000, c100, fx);
  const x10 = lerp(c010, c110, fx);
  const x01 = lerp(c001, c101, fx);
  const x11 = lerp(c011, c111, fx);

  return lerp(lerp(x00, x10, fy), lerp(x01, x11, fy), fz);
}

function fbm3(x, y, z, seed, octaves = 3, lacunarity = 2.05, gain = 0.5) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    sum += amp * noise3(x * freq, y * freq, z * freq, seed + o * 97);
    norm += amp;
    freq *= lacunarity;
    amp *= gain;
  }
  return norm > 0 ? sum / norm : 0;
}

function ridged3(x, y, z, seed, octaves = 3) {
  let sum = 0;
  let amp = 0.5;
  let freq = 1;
  let norm = 0;
  for (let o = 0; o < octaves; o++) {
    const n = 1 - Math.abs(noise3(x * freq, y * freq, z * freq, seed + o * 131));
    sum += amp * n * n;
    norm += amp;
    freq *= 2.08;
    amp *= 0.5;
  }
  return norm > 0 ? sum / norm : 0;
}

function strataWave(yBed, seed) {
  const major = Math.sin(yBed * 2.55 + 0.4) * 0.52 + Math.sin(yBed * 5.1 + 1.7) * 0.22;
  const step = Math.tanh(major * 2.1);
  const fine = Math.sin(yBed * 11.4 + seed * 0.13) * 0.22 + Math.sin(yBed * 18.2 + 0.9) * 0.10;
  return step * 0.68 + fine * 0.32;
}

function computeSignedVolume6(verts, tris) {
  let vol6 = 0;
  for (let t = 0; t < tris.length; t++) {
    const tri = tris[t];
    const a = verts[tri[0]];
    const b = verts[tri[1]];
    const c = verts[tri[2]];
    const cx = b[1] * c[2] - b[2] * c[1];
    const cy = b[2] * c[0] - b[0] * c[2];
    const cz = b[0] * c[1] - b[1] * c[0];
    vol6 += a[0] * cx + a[1] * cy + a[2] * cz;
  }
  return vol6;
}

function measureBounds(partGroups) {
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (let g = 0; g < partGroups.length; g++) {
    const parts = partGroups[g];
    for (let p = 0; p < parts.length; p++) {
      const verts = parts[p].verts;
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        if (v[0] < minX) minX = v[0];
        if (v[1] < minY) minY = v[1];
        if (v[2] < minZ) minZ = v[2];
        if (v[0] > maxX) maxX = v[0];
        if (v[1] > maxY) maxY = v[1];
        if (v[2] > maxZ) maxZ = v[2];
      }
    }
  }
  return { minX, minY, minZ, maxX, maxY, maxZ };
}

function calibrateBounds(partGroups, opts) {
  const b = measureBounds(partGroups);
  const cx = (b.minX + b.maxX) * 0.5;
  const cz = (b.minZ + b.maxZ) * 0.5;
  const sxCur = Math.max(1e-4, b.maxX - b.minX);
  const syCur = Math.max(1e-4, b.maxY - b.minY);
  const szCur = Math.max(1e-4, b.maxZ - b.minZ);

  const targetMinY = opts.minY !== undefined ? opts.minY : b.minY;
  const targetMaxY = opts.maxY !== undefined ? opts.maxY : b.maxY;
  const sy = (targetMaxY - targetMinY) / syCur;
  const sx = opts.sizeX !== undefined ? opts.sizeX / sxCur : sy;
  const sz = opts.sizeZ !== undefined ? opts.sizeZ / szCur : sx;

  for (let g = 0; g < partGroups.length; g++) {
    const parts = partGroups[g];
    for (let p = 0; p < parts.length; p++) {
      const verts = parts[p].verts;
      for (let i = 0; i < verts.length; i++) {
        const v = verts[i];
        v[0] = (v[0] - cx) * sx;
        v[1] = (v[1] - b.minY) * sy + targetMinY;
        v[2] = (v[2] - cz) * sz;
      }
    }
  }
}

function bakePartsToMesh(T, partsList, materialName) {
  let totalTris = 0;
  for (let p = 0; p < partsList.length; p++) {
    totalTris += partsList[p].tris.length;
  }

  const positions = new Float32Array(totalTris * 9);
  const normals = new Float32Array(totalTris * 9);
  const uvs = new Float32Array(totalTris * 6);

  let pOff = 0;
  let uOff = 0;

  for (let p = 0; p < partsList.length; p++) {
    const part = partsList[p];
    const verts = part.verts;
    const tris = part.tris;
    const creaseCos = part.creaseCos !== undefined ? part.creaseCos : -1.1;

    if (part.closed !== false && computeSignedVolume6(verts, tris) < 0) {
      for (let t = 0; t < tris.length; t++) {
        const tmp = tris[t][1];
        tris[t][1] = tris[t][2];
        tris[t][2] = tmp;
      }
    }

    const triCount = tris.length;
    const fnX = new Float32Array(triCount);
    const fnY = new Float32Array(triCount);
    const fnZ = new Float32Array(triCount);
    const unX = new Float32Array(triCount);
    const unY = new Float32Array(triCount);
    const unZ = new Float32Array(triCount);

    const vertTris = new Array(verts.length);
    for (let v = 0; v < verts.length; v++) {
      vertTris[v] = [];
    }

    for (let t = 0; t < triCount; t++) {
      const tri = tris[t];
      const a = verts[tri[0]];
      const b = verts[tri[1]];
      const c = verts[tri[2]];
      const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
      const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
      const nx = e1y * e2z - e1z * e2y;
      const ny = e1z * e2x - e1x * e2z;
      const nz = e1x * e2y - e1y * e2x;
      fnX[t] = nx;
      fnY[t] = ny;
      fnZ[t] = nz;
      const len = Math.hypot(nx, ny, nz);
      if (len > 1e-10) {
        unX[t] = nx / len;
        unY[t] = ny / len;
        unZ[t] = nz / len;
      } else {
        unX[t] = 0;
        unY[t] = 1;
        unZ[t] = 0;
      }
      vertTris[tri[0]].push(t);
      vertTris[tri[1]].push(t);
      vertTris[tri[2]].push(t);
    }

    for (let t = 0; t < triCount; t++) {
      const tri = tris[t];
      const tnx = unX[t], tny = unY[t], tnz = unZ[t];
      const ax = Math.abs(tnx), ay = Math.abs(tny), az = Math.abs(tnz);
      let plane = 2;
      if (ay >= ax && ay >= az) plane = 0;
      else if (ax >= az) plane = 1;

      for (let k = 0; k < 3; k++) {
        const vi = tri[k];
        const v = verts[vi];
        positions[pOff] = v[0];
        positions[pOff + 1] = v[1];
        positions[pOff + 2] = v[2];

        let sx = 0, sy = 0, sz = 0;
        const adj = vertTris[vi];
        for (let a = 0; a < adj.length; a++) {
          const t2 = adj[a];
          const dot = tnx * unX[t2] + tny * unY[t2] + tnz * unZ[t2];
          if (dot >= creaseCos) {
            sx += fnX[t2];
            sy += fnY[t2];
            sz += fnZ[t2];
          }
        }
        const slen = Math.hypot(sx, sy, sz);
        if (slen > 1e-10) {
          normals[pOff] = sx / slen;
          normals[pOff + 1] = sy / slen;
          normals[pOff + 2] = sz / slen;
        } else {
          normals[pOff] = tnx;
          normals[pOff + 1] = tny;
          normals[pOff + 2] = tnz;
        }
        pOff += 3;

        if (plane === 0) {
          uvs[uOff] = v[0];
          uvs[uOff + 1] = v[2];
        } else if (plane === 1) {
          uvs[uOff] = v[2];
          uvs[uOff + 1] = v[1];
        } else {
          uvs[uOff] = v[0];
          uvs[uOff + 1] = v[1];
        }
        uOff += 2;
      }
    }
  }

  const geo = new T.BufferGeometry();
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
  geo.computeBoundingBox();
  geo.computeBoundingSphere();

  const mat = new T.MeshStandardMaterial({ name: materialName });
  return new T.Mesh(geo, mat);
}

// Generic closed loft with S radial segments, H body segments, K top cap rings
// Exact triangle count = S * (2 * H + 2 * K)
function makeLoft(S, H, K, sampleRing, botCenter, topCenter, creaseCos = -1.1) {
  const R = H + K;
  const verts = new Array(R * S + 2);
  for (let r = 0; r < R; r++) {
    for (let i = 0; i < S; i++) {
      const theta = (i / S) * Math.PI * 2;
      verts[r * S + i] = sampleRing(r, i, theta, R, H, K);
    }
  }
  const botIdx = R * S;
  const topIdx = R * S + 1;
  verts[botIdx] = botCenter;
  verts[topIdx] = topCenter;

  const tris = [];
  for (let r = 0; r < R - 1; r++) {
    const r0 = r * S;
    const r1 = (r + 1) * S;
    for (let i = 0; i < S; i++) {
      const inext = (i + 1) % S;
      const a = r0 + i;
      const b = r0 + inext;
      const c = r1 + inext;
      const d = r1 + i;
      tris.push([a, b, c], [a, c, d]);
    }
  }
  const lastRing = (R - 1) * S;
  for (let i = 0; i < S; i++) {
    const inext = (i + 1) % S;
    tris.push([lastRing + i, lastRing + inext, topIdx]);
    tris.push([botIdx, inext, i]);
  }
  return { verts, tris, creaseCos, closed: true };
}

// Subdivided icosahedron sphere with exact 20 * N * N triangles
function makeSubdivSphere(N) {
  const phi = (1 + Math.sqrt(5)) * 0.5;
  const rawV = [
    [-1, phi, 0], [1, phi, 0], [-1, -phi, 0], [1, -phi, 0],
    [0, -1, phi], [0, 1, phi], [0, -1, -phi], [0, 1, -phi],
    [phi, 0, -1], [phi, 0, 1], [-phi, 0, -1], [-phi, 0, 1]
  ].map((p) => {
    const l = Math.hypot(p[0], p[1], p[2]);
    return [p[0] / l, p[1] / l, p[2] / l];
  });

  const baseFaces = [
    [0, 11, 5], [0, 5, 1], [0, 1, 7], [0, 7, 10], [0, 10, 11],
    [1, 5, 9], [5, 11, 4], [11, 10, 2], [10, 7, 6], [7, 1, 8],
    [3, 9, 4], [3, 4, 2], [3, 2, 6], [3, 6, 8], [3, 8, 9],
    [4, 9, 5], [2, 4, 11], [6, 2, 10], [8, 6, 7], [9, 8, 1]
  ];

  const verts = [];
  const vMap = new Map();
  function addDir(x, y, z) {
    const l = Math.hypot(x, y, z);
    const nx = x / l, ny = y / l, nz = z / l;
    const key = `${Math.round(nx * 100000)},${Math.round(ny * 100000)},${Math.round(nz * 100000)}`;
    let idx = vMap.get(key);
    if (idx === undefined) {
      idx = verts.length;
      verts.push([nx, ny, nz]);
      vMap.set(key, idx);
    }
    return idx;
  }

  const tris = [];
  for (let f = 0; f < baseFaces.length; f++) {
    let [i0, i1, i2] = baseFaces[f];
    const a = rawV[i0], b = rawV[i1], c = rawV[i2];
    const e1x = b[0] - a[0], e1y = b[1] - a[1], e1z = b[2] - a[2];
    const e2x = c[0] - a[0], e2y = c[1] - a[1], e2z = c[2] - a[2];
    const cx = e1y * e2z - e1z * e2y;
    const cy = e1z * e2x - e1x * e2z;
    const cz = e1x * e2y - e1y * e2x;
    const dot = a[0] * cx + a[1] * cy + a[2] * cz;
    const vA = a;
    const vB = dot >= 0 ? b : c;
    const vC = dot >= 0 ? c : b;

    const grid = [];
    for (let row = 0; row <= N; row++) {
      const rowArr = [];
      for (let col = 0; col <= N - row; col++) {
        const u = col / N;
        const v = row / N;
        const w = 1 - u - v;
        const px = w * vA[0] + u * vB[0] + v * vC[0];
        const py = w * vA[1] + u * vB[1] + v * vC[1];
        const pz = w * vA[2] + u * vB[2] + v * vC[2];
        rowArr.push(addDir(px, py, pz));
      }
      grid.push(rowArr);
    }

    for (let row = 0; row < N; row++) {
      const cols = N - row;
      for (let col = 0; col < cols; col++) {
        const p0 = grid[row][col];
        const p1 = grid[row][col + 1];
        const p2 = grid[row + 1][col];
        tris.push([p0, p1, p2]);
        if (col < cols - 1) {
          const p3 = grid[row + 1][col + 1];
          tris.push([p1, p3, p2]);
        }
      }
    }
  }
  return { dirs: verts, tris };
}

// ============================================================================
// 1. rustHoodoo: Red desert mushroom-rock hoodoo cluster (3 pillars, max H=14)
//    Material: redrock (1 Mesh), 5000 triangles
// ============================================================================
function rustHoodoo(T) {
  const partsList = [];

  function buildHoodooPillar(cfg) {
    const {
      S, H, K, cx, cz, yMin, yMax,
      baseR, neckR, capR, neckFrac, capStartFrac, capPeakFrac,
      leanX, leanZ, capShiftX, capShiftZ, seed, aspect, rotAngle, secondaryShelf
    } = cfg;

    const cosA = Math.cos(rotAngle);
    const sinA = Math.sin(rotAngle);
    const height = yMax - yMin;

    function profileRadius(t) {
      // Flared talus base -> pinched eroded neck -> wide overhanging capstone
      const baseFlare = baseR * Math.exp(-t * 5.2);
      const stem = neckR * (0.92 + 0.14 * Math.sin(t * Math.PI * 2.3 + seed));
      const neckPinch = 1.0 - 0.24 * Math.exp(-Math.pow((t - neckFrac) / 0.14, 2));
      const shelf = secondaryShelf
        ? secondaryShelf.amp * Math.exp(-Math.pow((t - secondaryShelf.at) / 0.055, 2))
        : 0;

      // Overhanging stepped mushroom cap
      let cap = 0;
      if (t > capStartFrac - 0.08) {
        const ct = smoothstep(capStartFrac - 0.06, capPeakFrac, t);
        const topTaper = 1.0 - 0.34 * smoothstep(capPeakFrac, 1.0, t);
        cap = (capR - neckR) * Math.pow(ct, 0.78) * topTaper;
      }
      return Math.max(0.45, (stem + baseFlare) * neckPinch + shelf + cap);
    }

    function spineOffset(t) {
      const swayX = leanX * Math.pow(t, 1.25) + Math.sin(t * 4.2 + seed) * 0.16 * t;
      const swayZ = leanZ * Math.pow(t, 1.25) + Math.cos(t * 3.7 + seed * 1.3) * 0.14 * t;
      const capW = smoothstep(capStartFrac - 0.05, capPeakFrac + 0.05, t);
      return [cx + swayX + capShiftX * capW, cz + swayZ + capShiftZ * capW];
    }

    function angularAsym(theta, t) {
      const a1 = 0.16 * Math.cos(theta + seed * 0.7 + t * 0.4);
      const a2 = 0.11 * Math.cos(2 * theta - seed * 1.1);
      const a3 = 0.07 * Math.cos(3 * theta + seed * 1.9);
      const a4 = 0.04 * Math.sin(5 * theta - seed * 0.5);
      // Angular fracture flats on cap rim
      const capBias = smoothstep(capStartFrac, 1.0, t);
      const capLobe = capBias * (0.14 * Math.cos(2 * theta + seed * 2.3) + 0.09 * Math.sin(3 * theta - seed));
      return 1.0 + a1 + a2 + a3 + a4 + capLobe;
    }

    const topSpine = spineOffset(1.0);
    const botSpine = spineOffset(0.0);

    const loft = makeLoft(
      S, H, K,
      (r, _i, theta, _R, Hseg, Kseg) => {
        if (r <= Hseg) {
          const t = r / Hseg;
          const y = yMin + t * height;
          const sp = spineOffset(t);
          const baseRad = profileRadius(t) * angularAsym(theta, t);

          const lx0 = Math.cos(theta);
          const lz0 = -Math.sin(theta);
          // Elliptical rotated planform
          const ex = lx0 * aspect;
          const ez = lz0 / aspect;
          const rx = ex * cosA - ez * sinA;
          const rz = ex * sinA + ez * cosA;

          const wx = sp[0] + rx * baseRad;
          const wz = sp[1] + rz * baseRad;

          // Shared geological bedding dip across the formation (~3.5 deg)
          const yBed = y + 0.06 * wx - 0.045 * wz;
          const strata = strataWave(yBed, seed);
          const strataStrength = (0.15 + 0.16 * smoothstep(0.15, 0.85, t)) * (0.55 + 0.45 * Math.min(1, baseRad / 1.5));
          const windFlute = fbm3(wx * 0.42, y * 0.95, wz * 0.42, seed + 19, 3) * 0.24;
          const finePits = noise3(wx * 1.15, y * 2.6, wz * 1.15, seed + 53) * 0.08;

          const radFinal = Math.max(0.32, baseRad + strata * strataStrength + windFlute + finePits);
          const yTerrace = y + strata * 0.09 * smoothstep(0.1, 0.95, t);
          return [sp[0] + rx * radFinal, yTerrace, sp[1] + rz * radFinal];
        } else {
          // Stepped flat-ish weathered tabletop cap rings
          const capStep = (r - Hseg) / Kseg; // 1/K .. (K-1)/K
          const radScale = 1.0 - capStep * 0.78;
          const baseRad = profileRadius(1.0) * angularAsym(theta, 1.0) * radScale;

          const lx0 = Math.cos(theta);
          const lz0 = -Math.sin(theta);
          const ex = lx0 * aspect;
          const ez = lz0 / aspect;
          const rx = ex * cosA - ez * sinA;
          const rz = ex * sinA + ez * cosA;

          const wx = topSpine[0] + rx * baseRad;
          const wz = topSpine[1] + rz * baseRad;
          const mesaBump = (1 - capStep) * 0.12 + 0.24 * Math.sin(capStep * Math.PI * 0.65);
          const topNoise = fbm3(wx * 0.55, yMax * 0.4, wz * 0.55, seed + 89, 3) * 0.28;
          const tiltY = 0.06 * (wx - topSpine[0]) - 0.05 * (wz - topSpine[1]);
          return [wx, yMax + mesaBump + topNoise + tiltY - 0.18, wz];
        }
      },
      [botSpine[0], yMin, botSpine[1]],
      [
        topSpine[0],
        yMax + 0.16 + fbm3(topSpine[0] * 0.5, yMax * 0.4, topSpine[1] * 0.5, seed + 89, 3) * 0.22,
        topSpine[1]
      ],
      Math.cos(62 * Math.PI / 180)
    );
    partsList.push(loft);
  }

  // Pillar 1: Hero giant hoodoo (14m class), 28*(72+6) = 2184 tris
  buildHoodooPillar({
    S: 28, H: 36, K: 3,
    cx: -0.9, cz: -0.5, yMin: -0.5, yMax: 13.85,
    baseR: 2.35, neckR: 1.02, capR: 2.95,
    neckFrac: 0.46, capStartFrac: 0.68, capPeakFrac: 0.86,
    leanX: 0.48, leanZ: -0.32, capShiftX: 0.42, capShiftZ: 0.26,
    seed: 101, aspect: 1.18, rotAngle: 0.35,
    secondaryShelf: { at: 0.34, amp: 0.42 }
  });

  // Pillar 2: Mid hoodoo (~9.8m), 24*(56+6) = 1488 tris
  buildHoodooPillar({
    S: 24, H: 28, K: 3,
    cx: 3.15, cz: 1.25, yMin: -0.45, yMax: 9.75,
    baseR: 1.85, neckR: 0.78, capR: 2.25,
    neckFrac: 0.50, capStartFrac: 0.71, capPeakFrac: 0.88,
    leanX: -0.35, leanZ: 0.28, capShiftX: -0.25, capShiftZ: 0.22,
    seed: 211, aspect: 1.14, rotAngle: -0.55,
    secondaryShelf: { at: 0.42, amp: 0.36 }
  });

  // Pillar 3: Short broad weathered hoodoo (~6.4m), 20*(40+4) = 880 tris
  buildHoodooPillar({
    S: 20, H: 20, K: 2,
    cx: -3.45, cz: 2.15, yMin: -0.4, yMax: 6.35,
    baseR: 1.65, neckR: 0.72, capR: 1.78,
    neckFrac: 0.45, capStartFrac: 0.66, capPeakFrac: 0.85,
    leanX: -0.28, leanZ: -0.18, capShiftX: -0.22, capShiftZ: -0.15,
    seed: 317, aspect: 1.22, rotAngle: 0.92,
    secondaryShelf: null
  });

  // 2 stratified desert talus / fallen cap-blocks around bases, 2 * 14*(12+4) = 448 tris
  const talusCfgs = [
    { cx: 0.85, cz: 2.35, rx: 1.75, rz: 1.25, h: 1.55, rot: 0.42, seed: 419 },
    { cx: -2.4, cz: -2.05, rx: 1.95, rz: 1.35, h: 1.85, rot: -0.68, seed: 523 }
  ];
  for (let b = 0; b < talusCfgs.length; b++) {
    const tc = talusCfgs[b];
    const cA = Math.cos(tc.rot), sA = Math.sin(tc.rot);
    const slab = makeLoft(
      14, 6, 2,
      (r, _i, theta, _R, Hseg, Kseg) => {
        const isTop = r > Hseg;
        const t = isTop ? 1.0 : r / Hseg;
        const capScale = isTop ? (1.0 - ((r - Hseg) / Kseg) * 0.72) : 1.0;
        const profile = (1.0 - 0.28 * Math.pow(t, 1.5)) * capScale;
        const asym = 1.0 + 0.18 * Math.cos(theta + tc.seed) + 0.12 * Math.sin(2 * theta - tc.seed);
        const lx = Math.cos(theta) * tc.rx * profile * asym;
        const lz = -Math.sin(theta) * tc.rz * profile * asym;
        const wx = tc.cx + lx * cA - lz * sA;
        const wz = tc.cz + lx * sA + lz * cA;
        const yRaw = -0.35 + t * (tc.h + 0.35);
        const st = strataWave(yRaw + 0.06 * wx, tc.seed) * 0.12;
        const n = fbm3(wx * 0.6, yRaw * 0.9, wz * 0.6, tc.seed + 7, 2) * 0.18;
        const radMul = isTop ? 1.0 : Math.max(0.4, 1.0 + (st + n) * 0.25);
        return [
          tc.cx + (wx - tc.cx) * radMul,
          yRaw + (isTop ? 0.12 + n * 0.4 : st * 0.25),
          tc.cz + (wz - tc.cz) * radMul
        ];
      },
      [tc.cx, -0.35, tc.cz],
      [tc.cx, tc.h + 0.08, tc.cz],
      Math.cos(58 * Math.PI / 180)
    );
    partsList.push(slab);
  }

  calibrateBounds([partsList], { minY: -0.42, maxY: 13.95 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, partsList, 'redrock'));
  return group;
}

// ============================================================================
// 2. rustFin: Wind-eroded thin sandstone fin wall (45 x 16 x 5) with natural aperture
//    Material: redrock (1 Mesh), 5472 triangles
// ============================================================================
function rustFin(T) {
  const nx = 54;
  const ny = 20;
  const holeI0 = 21, holeI1 = 31; // 10 cells wide
  const holeJ0 = 4, holeJ1 = 12;  // 8 cells tall
  const ci = (holeI0 + holeI1) * 0.5;
  const cj = (holeJ0 + holeJ1) * 0.5;
  const hi = (holeI1 - holeI0) * 0.5;
  const hj = (holeJ1 - holeJ0) * 0.5;
  const depthBands = 4;

  function isFilled(i, j) {
    if (i < 0 || i >= nx || j < 0 || j >= ny) return false;
    if (i >= holeI0 && i < holeI1 && j >= holeJ0 && j < holeJ1) return false;
    return true;
  }

  // Precompute 2D fin coordinates (x, y) and boundary outward normal for each grid node
  const nodeX = new Float32Array((nx + 1) * (ny + 1));
  const nodeY = new Float32Array((nx + 1) * (ny + 1));
  const bndNx = new Float32Array((nx + 1) * (ny + 1));
  const bndNy = new Float32Array((nx + 1) * (ny + 1));
  const isBndNode = new Uint8Array((nx + 1) * (ny + 1));

  function crestHeight(u) {
    // Asymmetric wind-sculpted sandstone fin silhouette (u in [0, 1])
    // Steep stepped cliff nose on -X, highest pinnacle left-of-center, saddle over aperture,
    // secondary ridge on +X, long weathered tail sloping down
    const leftRise = smoothstep(0.0, 0.14, u);
    const rightTail = smoothstep(1.0, 0.72, u);
    const mainPeak = 15.9 * Math.exp(-Math.pow((u - 0.33) / 0.28, 2));
    const rightPeak = 14.3 * Math.exp(-Math.pow((u - 0.67) / 0.24, 2));
    const bridgeCore = 13.6 * Math.exp(-Math.pow((u - 0.49) / 0.34, 2));
    const raw = Math.max(mainPeak, rightPeak, bridgeCore);
    const envelope = (0.20 + 0.80 * leftRise) * (0.16 + 0.84 * rightTail);
    const serration =
      Math.sin(u * 29.0 + 0.7) * 0.42 +
      Math.sin(u * 53.0 - 1.1) * 0.22 +
      Math.cos(u * 13.0 + 0.4) * 0.55;
    return Math.max(2.1, raw * envelope + serration * smoothstep(0.04, 0.16, u) * smoothstep(0.98, 0.84, u));
  }

  for (let j = 0; j <= ny; j++) {
    for (let i = 0; i <= nx; i++) {
      let fi = i;
      let fj = j;

      // Smoothly round the rectangular aperture hole into a natural eroded oval/arch
      const dx = (i - ci) / hi;
      const dy = (j - cj) / hj;
      const dSq = Math.max(Math.abs(dx), Math.abs(dy));
      const dEu = Math.hypot(dx, dy);
      if (dSq >= 0.999 && dSq < 2.35 && dEu > 1e-4) {
        const blend = smoothstep(2.35, 1.0, dSq);
        const targetFactor = dSq / dEu;
        const mul = 1.0 + blend * (targetFactor - 1.0) * 0.88;
        let ndx = dx * mul;
        let ndy = dy * mul;
        // Organic arch crown lift and slight asymmetry on the aperture perimeter
        const ang = Math.atan2(ndy, ndx);
        const org = 1.0 + blend * (0.09 * Math.sin(ang * 2.0 + 0.5) + 0.06 * Math.cos(ang * 3.0 - 0.8) + 0.08 * Math.max(0, Math.sin(ang)));
        fi = ci + ndx * hi * org;
        fj = cj + ndy * hj * org;
      }

      const u = clamp(fi / nx, 0, 1);
      const v = clamp(fj / ny, 0, 1);

      const xBase = (u - 0.5) * 44.6;
      const yTop = crestHeight(u);
      const yBot = -0.45;
      // Nonlinear vertical spacing slightly denser near mid-wall & crest
      let y = yBot + (yTop - yBot) * v;
      // Slight rocky irregularity at the stepped noses
      const endMask = 1.0 - smoothstep(0.0, 0.08, u) * smoothstep(1.0, 0.92, u);
      const xShift = endMask * (u < 0.5 ? -1 : 1) * (0.45 * Math.sin(v * 7.5 + 0.6) + 0.35 * v * (1 - v));

      const idx = j * (nx + 1) + i;
      nodeX[idx] = xBase + xShift;
      nodeY[idx] = y;
    }
  }

  // Collect boundary edges & accumulate 2D outward boundary normals for bevelled rounding
  const boundaryEdges = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (!isFilled(i, j)) continue;
      if (!isFilled(i, j - 1)) boundaryEdges.push([i, j, i + 1, j, 0, -1]);
      if (!isFilled(i + 1, j)) boundaryEdges.push([i + 1, j, i + 1, j + 1, 1, 0]);
      if (!isFilled(i, j + 1)) boundaryEdges.push([i + 1, j + 1, i, j + 1, 0, 1]);
      if (!isFilled(i - 1, j)) boundaryEdges.push([i, j + 1, i, j, -1, 0]);
    }
  }

  for (let e = 0; e < boundaryEdges.length; e++) {
    const [ia, ja, ib, jb, enx, eny] = boundaryEdges[e];
    const idA = ja * (nx + 1) + ia;
    const idB = jb * (nx + 1) + ib;
    isBndNode[idA] = 1;
    isBndNode[idB] = 1;
    bndNx[idA] += enx;
    bndNy[idA] += eny;
    bndNx[idB] += enx;
    bndNy[idB] += eny;
  }

  const verts = [];
  const stride = (nx + 1) * (ny + 1);
  const vLookup = new Int32Array((depthBands + 1) * stride).fill(-1);

  function getVert(layer, i, j) {
    const flat = layer * stride + j * (nx + 1) + i;
    const existing = vLookup[flat];
    if (existing !== -1) return existing;

    const nid = j * (nx + 1) + i;
    const x0 = nodeX[nid];
    const y0 = nodeY[nid];
    const u = i / nx;
    const v = j / ny;

    // Gentle sinuous spine curve in Z (keeps total bounding Z around 5m)
    const zSpine = Math.sin(u * Math.PI * 1.85 - 0.4) * 0.55 + Math.cos(u * Math.PI * 3.1 + 0.5) * 0.18;

    // Cross-sectional thickness: buttressed flared base tapering to thin wind-sculpted crest
    const buttress = 0.34 * Math.sin(u * 17.0 + 0.9) * (1.0 - v) + 0.22 * Math.cos(u * 27.0) * (1.0 - v * 0.7);
    const endTaper = 0.52 + 0.48 * smoothstep(0.0, 0.12, u) * smoothstep(1.0, 0.88, u);
    const holeDist = Math.hypot((i - ci) / hi, (j - cj) / hj);
    const holeThin = 0.72 + 0.28 * smoothstep(0.95, 1.85, holeDist);
    const baseHalfT = (1.85 * Math.pow(1.0 - v, 1.25) + 0.44 + buttress) * endTaper * holeThin;

    // Shared horizontal sedimentary bedding strata with subtle dip
    const yBed = y0 + 0.032 * x0;
    const strata = strataWave(yBed, 701);

    const tLayer = layer / depthBands; // 0 = front (+Z), 1 = back (-Z)
    const sZ = Math.cos(tLayer * Math.PI);
    const bulge = Math.sin(tLayer * Math.PI);

    // Side-specific wind erosion flutes & ledges
    const sideSeed = sZ >= 0 ? 733 : 797;
    const wallErode = fbm3(x0 * 0.16, y0 * 0.45, sZ * 1.4, sideSeed, 3) * 0.38;
    const strataOffset = strata * (0.24 + 0.12 * (1.0 - v));
    const halfT = Math.max(0.28, baseHalfT + strataOffset + wallErode * (0.4 + 0.6 * Math.abs(sZ)));

    let x = x0;
    let y = y0;
    const z = zSpine + sZ * halfT;

    // Rounded weathered profile along top crest, tapered ends, and inner aperture tunnel
    if (isBndNode[nid] && j > 0) {
      const nl = Math.hypot(bndNx[nid], bndNy[nid]);
      if (nl > 1e-4) {
        const ox = bndNx[nid] / nl;
        const oy = bndNy[nid] / nl;
        const isHoleEdge = holeDist < 1.35;
        const rimRound = isHoleEdge ? 0.24 : 0.30;
        const rimNoise = fbm3(x0 * 0.35, y0 * 0.45, z * 0.35, 829, 2) * 0.16;
        x += ox * (rimRound * bulge + rimNoise * bulge);
        y += oy * (rimRound * bulge + rimNoise * bulge);
      }
    }

    const idx = verts.length;
    verts.push([x, y, z]);
    vLookup[flat] = idx;
    return idx;
  }

  const tris = [];
  for (let j = 0; j < ny; j++) {
    for (let i = 0; i < nx; i++) {
      if (!isFilled(i, j)) continue;
      // Front face (+Z)
      const f0 = getVert(0, i, j);
      const f1 = getVert(0, i + 1, j);
      const f2 = getVert(0, i + 1, j + 1);
      const f3 = getVert(0, i, j + 1);
      tris.push([f0, f1, f2], [f0, f2, f3]);

      // Back face (-Z)
      const b0 = getVert(depthBands, i, j);
      const b1 = getVert(depthBands, i, j + 1);
      const b2 = getVert(depthBands, i + 1, j + 1);
      const b3 = getVert(depthBands, i + 1, j);
      tris.push([b0, b1, b2], [b0, b2, b3]);
    }
  }

  // Outer perimeter & inner aperture tunnel bands
  for (let e = 0; e < boundaryEdges.length; e++) {
    const [ia, ja, ib, jb] = boundaryEdges[e];
    for (let k = 0; k < depthBands; k++) {
      const v0 = getVert(k, ia, ja);
      const v1 = getVert(k + 1, ia, ja);
      const v2 = getVert(k + 1, ib, jb);
      const v3 = getVert(k, ib, jb);
      tris.push([v0, v1, v2], [v0, v2, v3]);
    }
  }

  const finPart = { verts, tris, creaseCos: Math.cos(65 * Math.PI / 180), closed: true };
  calibrateBounds([[finPart]], { sizeX: 45.0, minY: -0.45, maxY: 15.85, sizeZ: 5.0 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, [finPart], 'redrock'));
  return group;
}

// ============================================================================
// 3. mistArch: Columnar black basalt sea arch (W=26, H=16) + coastal moss top
//    Materials: basalt (Mesh 1, 4944 tris) + moss (Mesh 2, 1304 tris) = 6248 tris
// ============================================================================
function mistArch(T) {
  const basaltParts = [];
  const mossParts = [];
  const rng = makeRng(3037);

  // Arch profile functions (span centered near X = -0.3)
  function vaultY(x) {
    const u = Math.abs(x + 0.3) / 6.3;
    if (u >= 1.0) return -0.5;
    return 10.4 - 9.8 * Math.pow(u, 2.05);
  }

  function deckY(x) {
    // Asymmetric coastal basalt bridge deck crest
    const leftShoulder = 15.0 * Math.exp(-Math.pow((x + 5.8) / 8.5, 2));
    const rightShoulder = 14.7 * Math.exp(-Math.pow((x - 6.8) / 8.0, 2));
    const centerBridge = 13.95 + 0.35 * Math.sin(x * 0.38 + 0.5);
    const raw = Math.max(leftShoulder, rightShoulder, centerBridge * smoothstep(13.5, 9.5, Math.abs(x)));
    return clamp(raw, 12.2, 15.1);
  }

  function zCenter(x) {
    return -0.055 * x + 0.45 * Math.sin(x * 0.24 + 0.4);
  }

  // Bevelled hexagonal basalt column builder: S=6, H=4 (3 shaft + 1 top bevel), K=1 -> 60 tris exact
  function addHexColumn(cx, cz, yBot, yTop, radius, yaw, leanX, leanZ, colSeed) {
    const h = Math.max(0.8, yTop - yBot);
    const bevelH = Math.min(0.11, h * 0.08);
    const bevelR = radius * 0.87;
    const tiltX = (hash3(colSeed, 1, 2, 91) * 0.14);
    const tiltZ = (hash3(colSeed, 3, 4, 91) * 0.14);

    // Subtle organic polygon vertex radii so hexagons feel naturally fractured
    const cornerScale = [];
    for (let i = 0; i < 6; i++) {
      cornerScale.push(0.92 + 0.16 * ((hash3(colSeed, i, 7, 173) + 1) * 0.5));
    }

    const rFracs = [0.0, 0.36, 0.72, (h - bevelH) / h, 1.0];
    const loft = makeLoft(
      6, 4, 1,
      (r, i, theta) => {
        const frac = rFracs[r];
        const isBevelTop = r === 4;
        const baseRad = isBevelTop ? bevelR : radius;
        // Subtle horizontal cross-joint constriction at mid-shaft
        const jointPinch = r === 2 ? 0.965 : r === 1 ? 0.985 : 1.0;
        const rad = baseRad * cornerScale[i] * jointPinch;
        const a = theta + yaw;
        const lx = Math.cos(a) * rad;
        const lz = -Math.sin(a) * rad;
        const wx = cx + leanX * frac + lx;
        const wz = cz + leanZ * frac + lz;
        const topSlope = (r >= 3 ? (lx * tiltX + lz * tiltZ) : 0);
        return [wx, yBot + frac * h + topSlope, wz];
      },
      [cx, yBot, cz],
      [cx + leanX, yTop + 0.03, cz + leanZ],
      Math.cos(40 * Math.PI / 180)
    );
    basaltParts.push(loft);
  }

  // Generate rotated hexagonal lattice candidates for piers and hanging arch span
  const hexDx = 1.46;
  const hexDz = hexDx * Math.sqrt(3) * 0.5;
  const latRot = 0.19;
  const cR = Math.cos(latRot), sR = Math.sin(latRot);

  const leftCandidates = [];
  const rightCandidates = [];
  const spanCandidates = [];

  for (let row = -6; row <= 6; row++) {
    for (let col = -12; col <= 12; col++) {
      const gx = (col + (row & 1 ? 0.5 : 0)) * hexDx;
      const gz = row * hexDz;
      const x = gx * cR - gz * sR;
      const z = gx * sR + gz * cR;
      const zc = zCenter(x);
      const dz = z - zc;

      // Left pier zone
      const dLeft = Math.hypot((x + 9.2) / 3.9, (dz - 0.15) / 4.2);
      if (x <= -5.75 && dLeft < 1.12) {
        leftCandidates.push({ x, z, d: dLeft, dz });
        continue;
      }
      // Right pier zone
      const dRight = Math.hypot((x - 9.3) / 3.8, (dz + 0.15) / 4.0);
      if (x >= 5.75 && dRight < 1.12) {
        rightCandidates.push({ x, z, d: dRight, dz });
        continue;
      }
      // Arch span & hanging spandrel zone (prioritize visible outer cliff faces & vaulted organ pipes)
      if (x > -5.75 && x < 5.75 && Math.abs(dz) < 3.15) {
        const score = Math.abs(Math.abs(dz) - 2.15) * 1.1 + (Math.abs(x) > 5.4 ? 0.5 : 0);
        spanCandidates.push({ x, z, d: score, dz });
      }
    }
  }

  leftCandidates.sort((a, b) => a.d - b.d);
  rightCandidates.sort((a, b) => a.d - b.d);
  spanCandidates.sort((a, b) => a.d - b.d);

  // Place exact 24 left-pier columns (24 * 60 = 1440 tris)
  const leftCols = [];
  const leftCount = 24;
  for (let i = 0; i < leftCount; i++) {
    const c = leftCandidates[i % leftCandidates.length];
    const jx = (rng() - 0.5) * 0.14;
    const jz = (rng() - 0.5) * 0.14;
    const x = c.x + jx;
    const z = c.z + jz;
    const edgeFactor = clamp(c.d, 0, 1.1);
    const dk = deckY(x);
    let yTop;
    if (edgeFactor < 0.52 && x > -10.8) {
      yTop = dk - 0.15 + (rng() - 0.5) * 0.45;
    } else if (edgeFactor < 0.80) {
      // Dramatic mid-height Giant's Causeway stepped terraces
      const stepTier = Math.floor(rng() * 3);
      yTop = 6.2 + stepTier * 2.4 + (rng() - 0.5) * 0.9;
    } else {
      yTop = 1.6 + rng() * 4.4;
    }
    const rad = 0.78 + rng() * 0.18;
    const leanX = (x + 9.0) * 0.035 + (rng() - 0.5) * 0.12;
    const leanZ = c.dz * 0.03 + (rng() - 0.5) * 0.12;
    addHexColumn(x, z, -0.55, yTop, rad, latRot + (rng() - 0.5) * 0.16, leanX, leanZ, 1000 + i * 17);
    leftCols.push({ x: x + leanX, z: z + leanZ, yTop, rad, edgeFactor });
  }

  // Place exact 22 right-pier columns (22 * 60 = 1320 tris)
  const rightCols = [];
  const rightCount = 22;
  for (let i = 0; i < rightCount; i++) {
    const c = rightCandidates[i % rightCandidates.length];
    const jx = (rng() - 0.5) * 0.14;
    const jz = (rng() - 0.5) * 0.14;
    const x = c.x + jx;
    const z = c.z + jz;
    const edgeFactor = clamp(c.d, 0, 1.1);
    const dk = deckY(x);
    let yTop;
    if (edgeFactor < 0.52 && x < 10.9) {
      yTop = dk - 0.1 + (rng() - 0.5) * 0.45;
    } else if (edgeFactor < 0.80) {
      const stepTier = Math.floor(rng() * 3);
      yTop = 5.4 + stepTier * 2.6 + (rng() - 0.5) * 0.9;
    } else {
      yTop = 1.4 + rng() * 4.1;
    }
    const rad = 0.78 + rng() * 0.18;
    const leanX = (x - 9.1) * 0.035 + (rng() - 0.5) * 0.12;
    const leanZ = c.dz * 0.03 + (rng() - 0.5) * 0.12;
    addHexColumn(x, z, -0.55, yTop, rad, latRot + (rng() - 0.5) * 0.16, leanX, leanZ, 2000 + i * 19);
    rightCols.push({ x: x + leanX, z: z + leanZ, yTop, rad, edgeFactor });
  }

  // Place exact 22 hanging fractured columnar basalt span pieces (22 * 60 = 1320 tris)
  const spanCount = 22;
  for (let i = 0; i < spanCount; i++) {
    const c = spanCandidates[i % spanCandidates.length];
    const jx = (rng() - 0.5) * 0.12;
    const jz = (rng() - 0.5) * 0.12;
    const x = c.x + jx;
    const z = c.z + jz;
    const vY = vaultY(x);
    const dY = deckY(x);
    // Snapped organ-pipe ceiling stepped cleanly above the open sea passage
    const snapOff = Math.floor(rng() * 3) * 0.45 - 0.15;
    const yBot = Math.min(dY - 1.4, Math.max(vY + 0.15, vY + snapOff));
    const yTop = dY - 0.12 + (rng() - 0.5) * 0.35;
    const rad = 0.78 + rng() * 0.18;
    addHexColumn(x, z, yBot, yTop, rad, latRot + (rng() - 0.5) * 0.14, (rng() - 0.5) * 0.08, (rng() - 0.5) * 0.08, 3000 + i * 23);
  }

  // Core sculpted columnar-fluted arch lintel & pier core (26*16*2 + 32 = 864 tris)
  const Larch = 26;
  const Sarch = 16;
  const archCore = makeLoft(
    Sarch, Larch, 1,
    (r, i, theta) => {
      const t = r / Larch; // 0 = left pier base, 0.5 = crown, 1 = right pier base
      // Parametric arch centerline
      const ang = Math.PI * (1 - t); // PI -> 0
      const cxA = -0.25 + 9.15 * Math.cos(ang);
      const isSpan = Math.max(0, Math.sin(ang));
      const cyA = -0.35 + 12.8 * Math.pow(isSpan, 0.72);
      const czA = zCenter(cxA);

      // Centered finite-difference tangent & outward normal in XY plane
      const dt = 0.01;
      const t0 = clamp(t - dt, 0, 1);
      const t2 = clamp(t + dt, 0, 1);
      const ang0 = Math.PI * (1 - t0);
      const ang2 = Math.PI * (1 - t2);
      const x0 = -0.25 + 9.15 * Math.cos(ang0);
      const y0 = -0.35 + 12.8 * Math.pow(Math.max(0, Math.sin(ang0)), 0.72);
      const x2 = -0.25 + 9.15 * Math.cos(ang2);
      const y2 = -0.35 + 12.8 * Math.pow(Math.max(0, Math.sin(ang2)), 0.72);
      let tx = x2 - x0, ty = y2 - y0;
      const tl = Math.hypot(tx, ty) || 1;
      tx /= tl; ty /= tl;
      // Normal pointing outward from arch center
      const nxA = -ty, nyA = tx;

      // Cross section: thick at piers, sculpted bridge beam recessed slightly behind outer hex columns
      const radThick = lerp(2.15, 1.50, Math.pow(isSpan, 0.6));
      const zHalf = lerp(2.45, 1.85, Math.pow(isSpan, 0.5));
      // Vertical columnar flute ribs along sides
      const flute = 0.14 * Math.cos(theta * 6 + cxA * 1.1);
      const ca = Math.cos(theta);
      const sa = Math.sin(theta);

      // Local frame with +sa giving strictly outward CCW normals along arch sweep
      const localR = (radThick + flute) * ca;
      const localZ = (zHalf + flute * 0.8) * sa;

      let wx = cxA + nxA * localR;
      let wy = cyA + nyA * localR;
      const wz = czA + localZ;

      // Ensure core stays inside deck & above vault on the span
      if (Math.abs(wx) < 5.6) {
        wy = clamp(wy, vaultY(wx) + 0.35, deckY(wx) - 0.15);
      }
      return [wx, wy, wz];
    },
    [-9.4, -0.45, zCenter(-9.4)],
    [8.9, -0.45, zCenter(8.9)],
    Math.cos(42 * Math.PI / 180)
  );
  basaltParts.push(archCore);

  // Moss Layer (Mesh 2): Main draped coastal moss blanket across arch top
  // Closed pillow grid nu=24, nv=8, depthBands=2 -> 384 + 384 + 256 = 1024 tris
  function buildMossBlanket() {
    const nu = 24, nv = 8, db = 2;
    const verts = [];
    const stride = (nu + 1) * (nv + 1);
    const vMap = new Int32Array((db + 1) * stride).fill(-1);

    function getMVert(layer, i, j) {
      const flat = layer * stride + j * (nu + 1) + i;
      if (vMap[flat] !== -1) return vMap[flat];

      const u = i / nu; // 0..1 along arch X
      const v = j / nv; // 0..1 across arch Z
      const x = lerp(-10.1, 10.2, u);
      const endNarrow = smoothstep(0.0, 0.16, u) * smoothstep(1.0, 0.84, u);
      const edgeLobe = 0.48 * Math.sin(u * 13.5 + (v < 0.5 ? 0.3 : 2.1)) + 0.25 * Math.cos(u * 23.0 + v * 4.0);
      const halfZ = (2.15 + 0.85 * endNarrow) + edgeLobe * 0.55;
      const zc = zCenter(x);
      const zRaw = zc + (v - 0.5) * 2.0 * halfZ;

      // Organic oval/lobed corner pull
      const eu = (u - 0.5) * 2.0;
      const ev = (v - 0.5) * 2.0;
      const edgeDist = Math.max(Math.abs(eu), Math.abs(ev));
      const xW = x + 0.28 * Math.sin(v * Math.PI * 2 + u * 6.0) * (1 - Math.abs(eu) * 0.3);

      const baseDeck = deckY(xW);
      const hummock =
        0.55 * (1.0 - 0.55 * Math.pow(edgeDist, 2.2)) +
        0.34 * fbm3(xW * 0.45, 0.5, zRaw * 0.45, 4101, 3) +
        0.16 * ridged3(xW * 0.85, 1.2, zRaw * 0.85, 4211, 2);

      // Drooping coastal moss lip over outer basalt edges
      const rimDroop = smoothstep(0.68, 1.0, edgeDist) * (0.45 + 0.35 * Math.max(0, Math.sin(xW * 1.4 + zRaw)));

      let y;
      let z = zRaw;
      if (layer === 0) {
        // Lush billowy top surface
        y = baseDeck + 0.32 + hummock - rimDroop;
      } else if (layer === 1) {
        // Cushioned rolled overhanging edge
        y = baseDeck - 0.06 - rimDroop * 1.15;
        z = zc + (zRaw - zc) * 1.045;
      } else {
        // Underside tucked securely into basalt deck
        y = baseDeck - 0.48 - rimDroop * 0.35;
        z = zc + (zRaw - zc) * 0.92;
      }

      const idx = verts.length;
      verts.push([xW, y, z]);
      vMap[flat] = idx;
      return idx;
    }

    const tris = [];
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        // Top (+Y): x increases with i, z increases with j -> (i,j),(i,j+1),(i+1,j+1) gives +Y!
        // Check: (0,0,1) x (1,0,1) = (0,+1,0) -> +Y OUTWARD!
        const t0 = getMVert(0, i, j);
        const t1 = getMVert(0, i, j + 1);
        const t2 = getMVert(0, i + 1, j + 1);
        const t3 = getMVert(0, i + 1, j);
        tris.push([t0, t1, t2], [t0, t2, t3]);

        // Bottom (-Y)
        const b0 = getMVert(db, i, j);
        const b1 = getMVert(db, i + 1, j);
        const b2 = getMVert(db, i + 1, j + 1);
        const b3 = getMVert(db, i, j + 1);
        tris.push([b0, b1, b2], [b0, b2, b3]);
      }
    }

    // Perimeter edges with outward normal T x D (where D = (0, -1, 0))
    const edges = [];
    for (let i = 0; i < nu; i++) edges.push([i, 0, i + 1, 0]);       // z=min: T=+X -> T x D = (0,0,-1) OUTWARD
    for (let j = 0; j < nv; j++) edges.push([nu, j, nu, j + 1]);     // x=max: T=+Z -> T x D = (+1,0,0) OUTWARD
    for (let i = nu; i > 0; i--) edges.push([i, nv, i - 1, nv]);     // z=max: T=-X -> T x D = (0,0,+1) OUTWARD
    for (let j = nv; j > 0; j--) edges.push([0, j, 0, j - 1]);       // x=min: T=-Z -> T x D = (-1,0,0) OUTWARD

    for (let e = 0; e < edges.length; e++) {
      const [ia, ja, ib, jb] = edges[e];
      for (let k = 0; k < db; k++) {
        const v0 = getMVert(k, ia, ja);
        const v1 = getMVert(k + 1, ia, ja);
        const v2 = getMVert(k + 1, ib, jb);
        const v3 = getMVert(k, ib, jb);
        tris.push([v0, v2, v1], [v0, v3, v2]);
      }
    }

    return { verts, tris, creaseCos: -1.1, closed: true };
  }

  mossParts.push(buildMossBlanket());

  // 2 smaller lush moss cushions anchored directly on mid-height stepped pier basalt columns: 2 * 14*(6+4) = 280 tris
  function pickTerraceCol(cols) {
    let best = cols[0];
    let bestScore = Infinity;
    for (let i = 0; i < cols.length; i++) {
      const c = cols[i];
      if (c.edgeFactor >= 0.50 && c.yTop >= 4.5 && c.yTop <= 11.5) {
        const sc = Math.abs(c.yTop - 7.8);
        if (sc < bestScore) {
          bestScore = sc;
          best = c;
        }
      }
    }
    return best;
  }
  const lTerr = pickTerraceCol(leftCols);
  const rTerr = pickTerraceCol(rightCols);
  const mossPads = [
    { cx: lTerr.x, cy: lTerr.yTop, cz: lTerr.z, rx: lTerr.rad * 1.18, rz: lTerr.rad * 1.08, h: 0.56, seed: 4401 },
    { cx: rTerr.x, cy: rTerr.yTop, cz: rTerr.z, rx: rTerr.rad * 1.16, rz: rTerr.rad * 1.06, h: 0.54, seed: 4507 }
  ];
  for (let m = 0; m < mossPads.length; m++) {
    const mp = mossPads[m];
    const pad = makeLoft(
      14, 3, 2,
      (r, _i, theta, _R, Hseg, Kseg) => {
        const isTop = r > Hseg;
        const t = isTop ? 1.0 : r / Hseg;
        const capR = isTop ? (1.0 - ((r - Hseg) / Kseg) * 0.72) : Math.sin(t * Math.PI * 0.52 + 0.18);
        const asym = 1.0 + 0.22 * Math.cos(theta + mp.seed) + 0.14 * Math.sin(2 * theta - mp.seed);
        const wx = mp.cx + Math.cos(theta) * mp.rx * capR * asym;
        const wz = mp.cz - Math.sin(theta) * mp.rz * capR * asym;
        const dome = isTop ? (0.16 * (1 - capR)) : 0;
        const bump = fbm3(wx * 0.9, mp.cy, wz * 0.9, mp.seed + 5, 2) * 0.16;
        return [wx, mp.cy - 0.25 + t * (mp.h + 0.25) + dome + bump, wz];
      },
      [mp.cx, mp.cy - 0.25, mp.cz],
      [mp.cx, mp.cy + mp.h + 0.18, mp.cz],
      -1.1
    );
    mossParts.push(pad);
  }

  // Calibrate both basalt & moss together so width=26, height~16, moss stays locked to basalt
  calibrateBounds([basaltParts, mossParts], { sizeX: 26.0, minY: -0.45, maxY: 15.85 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, basaltParts, 'basalt'));
  group.add(bakePartsToMesh(T, mossParts, 'moss'));
  return group;
}

// ============================================================================
// 4. mistVent: Steaming hydrothermal vent (D=7, H=3) with mineral rings & cracks
//    Material: basalt (1 Mesh), 3480 triangles
// ============================================================================
function mistVent(T) {
  const partsList = [];

  // Radial crack angles slicing through the mineral rim & outer terraces
  const cracks = [
    { ang: 0.35, width: 0.16, depth: 0.42 },
    { ang: 1.48, width: 0.13, depth: 0.34 },
    { ang: 2.52, width: 0.18, depth: 0.48 },
    { ang: 3.74, width: 0.14, depth: 0.36 },
    { ang: 4.88, width: 0.17, depth: 0.45 },
    { ang: 5.72, width: 0.12, depth: 0.28 }
  ];

  function angleDist(a, b) {
    let d = Math.abs(a - b) % (Math.PI * 2);
    return d > Math.PI ? Math.PI * 2 - d : d;
  }

  function crackProfile(theta) {
    let cut = 0;
    let lip = 0;
    for (let c = 0; c < cracks.length; c++) {
      const ck = cracks[c];
      const d = angleDist(theta, ck.ang);
      if (d < ck.width * 2.2) {
        const u = d / ck.width;
        if (u < 1.0) {
          cut = Math.max(cut, ck.depth * Math.pow(1.0 - u, 1.6));
        } else {
          // Slightly raised mineral crust lip flanking each fissure
          lip = Math.max(lip, ck.depth * 0.24 * Math.exp(-Math.pow((u - 1.25) / 0.45, 2)));
        }
      }
    }
    return { cut, lip };
  }

  // Main fumarole cone: S=44, H=30 (20 outer terraced slope + 3 jagged lip + 7 inner throat), K=2 -> 44*(60+4) = 2816 tris
  const mainVent = makeLoft(
    44, 30, 2,
    (r, _i, theta, _R, Hseg, Kseg) => {
      const asym = 1.0 + 0.11 * Math.cos(theta + 0.6) + 0.08 * Math.sin(2 * theta - 0.9) + 0.05 * Math.cos(3 * theta + 1.4);
      const rimWave = 0.28 * Math.sin(theta - 0.4) + 0.19 * Math.cos(2 * theta + 0.8) + 0.12 * Math.sin(4 * theta + 0.2);
      const ck = crackProfile(theta);

      let rad, y;
      let shiftX = 0, shiftZ = 0;

      if (r <= 20) {
        // Outer terraced concentric mineral crust apron rising to jagged chimney rim
        const t = r / 20;
        const baseR = lerp(3.45, 1.52, Math.pow(t, 0.88));
        // 4 concentric sinter terrace steps
        const terracePhase = t * 4.0 * Math.PI * 2;
        const stepOut = (0.14 * Math.sin(terracePhase) + 0.07 * Math.sin(terracePhase * 2.0)) * (1 - 0.35 * t);
        const stepUp = -0.09 * Math.cos(terracePhase) * smoothstep(0.05, 0.9, t);

        const crackMask = smoothstep(0.12, 0.85, t);
        rad = baseR * asym + stepOut - ck.cut * 0.55 * crackMask + ck.lip * 0.45 * crackMask;
        y = -0.20 + Math.pow(t, 1.15) * (2.68 + rimWave) + stepUp - ck.cut * 0.65 * crackMask + ck.lip * 0.25 * crackMask;
        // Slight asymmetric offset of chimney core
        shiftX = 0.18 * t;
        shiftZ = -0.14 * t;
      } else if (r <= 23) {
        // Jagged eroded rim lip rolling over into the dark vent throat
        const lt = (r - 20) / 3;
        const angLip = lt * Math.PI;
        const lipR = 1.52 * asym - 0.34 * lt;
        rad = lipR - ck.cut * 0.55 + ck.lip * 0.40;
        y = 2.48 + rimWave + 0.24 * Math.sin(angLip) - 0.12 * lt - ck.cut * 0.85 + ck.lip * 0.28;
        shiftX = 0.18;
        shiftZ = -0.14;
      } else if (r <= Hseg) {
        // Deep recessed inner volcanic throat descending steeply
        const it = (r - 23) / (Hseg - 23);
        const throatR = lerp(1.18, 0.56, Math.pow(it, 0.85)) * (0.94 + 0.06 * asym);
        const crustRib = 0.08 * Math.sin(it * 14.0 + theta * 2.0);
        rad = Math.max(0.35, throatR + crustRib - ck.cut * 0.28 * (1 - it));
        y = lerp(2.36 + rimWave * (1 - it * 0.7), 0.24, Math.pow(it, 0.92)) - ck.cut * 0.45 * (1 - it);
        shiftX = lerp(0.18, 0.06, it);
        shiftZ = lerp(-0.14, -0.05, it);
      } else {
        // Inner crater floor closing smoothly
        const ft = (r - Hseg) / Kseg;
        rad = 0.56 * (1.0 - ft * 0.75);
        y = 0.24 - 0.04 * ft;
        shiftX = 0.06 * (1 - ft);
        shiftZ = -0.05 * (1 - ft);
      }

      const wx = shiftX + Math.cos(theta) * rad;
      const wz = shiftZ - Math.sin(theta) * rad;
      const nRough = fbm3(wx * 1.15, y * 1.35, wz * 1.15, 5107, 3) * 0.14;
      const nCrack = ridged3(wx * 1.8, y * 0.9, wz * 1.8, 5233, 2) * 0.07;
      const edgeFade = r === 0 ? 0.2 : 1.0;
      return [
        wx + Math.cos(theta) * nRough * 0.7 * edgeFade,
        y + (nRough * 0.5 + nCrack) * edgeFade,
        wz - Math.sin(theta) * nRough * 0.7 * edgeFade
      ];
    },
    [0, -0.20, 0],
    [0.02, 0.18, -0.02],
    Math.cos(52 * Math.PI / 180)
  );
  partsList.push(mainVent);

  // Satellite parasitic mini-vent on the flank: S=20, H=12, K=1 -> 20*(24+2) = 520 tris
  const sx = 2.05, sz = -1.25;
  const subVent = makeLoft(
    20, 12, 1,
    (r, _i, theta) => {
      const asym = 1.0 + 0.16 * Math.cos(theta - 0.8) + 0.09 * Math.sin(2 * theta + 0.5);
      let rad, y;
      if (r <= 7) {
        const t = r / 7;
        const step = 0.06 * Math.sin(t * Math.PI * 4);
        rad = lerp(1.18, 0.52, t) * asym + step;
        y = -0.18 + Math.pow(t, 1.1) * (1.35 + 0.14 * Math.sin(theta + 0.5));
      } else if (r <= 9) {
        const lt = (r - 7) / 2;
        rad = lerp(0.52, 0.34, lt) * asym;
        y = 1.17 + 0.14 * Math.sin(theta + 0.5) + 0.10 * Math.sin(lt * Math.PI);
      } else {
        const it = (r - 9) / 3;
        rad = lerp(0.34, 0.16, it);
        y = lerp(1.15, 0.35, it);
      }
      const wx = sx + Math.cos(theta) * rad;
      const wz = sz - Math.sin(theta) * rad;
      const n = fbm3(wx * 1.6, y * 1.8, wz * 1.6, 5413, 2) * 0.08;
      return [wx + Math.cos(theta) * n, y + n * 0.6, wz - Math.sin(theta) * n];
    },
    [sx, -0.18, sz],
    [sx, 0.30, sz],
    Math.cos(52 * Math.PI / 180)
  );
  partsList.push(subVent);

  // 3 fractured mineral crust slabs wedged around outer base cracks: 3 * 8*(4+2) = 144 tris
  const slabCfgs = [
    { cx: -2.25, cz: 1.45, rx: 0.95, rz: 0.62, h: 0.65, tiltX: 0.24, tiltZ: -0.18, rot: 0.75, seed: 5611 },
    { cx: 1.15, cz: 2.35, rx: 0.88, rz: 0.58, h: 0.54, tiltX: -0.16, tiltZ: -0.25, rot: -0.45, seed: 5717 },
    { cx: -1.85, cz: -2.05, rx: 0.92, rz: 0.60, h: 0.60, tiltX: 0.20, tiltZ: 0.22, rot: 1.25, seed: 5821 }
  ];
  for (let s = 0; s < slabCfgs.length; s++) {
    const sc = slabCfgs[s];
    const cA = Math.cos(sc.rot), sA = Math.sin(sc.rot);
    const slab = makeLoft(
      8, 2, 1,
      (r, _i, theta) => {
        const t = r / 2;
        const shrink = 1.0 - 0.22 * t;
        const asym = 1.0 + 0.20 * Math.cos(theta + sc.seed) + 0.10 * Math.sin(2 * theta);
        const lx = Math.cos(theta) * sc.rx * shrink * asym;
        const lz = -Math.sin(theta) * sc.rz * shrink * asym;
        const wx = sc.cx + lx * cA - lz * sA;
        const wz = sc.cz + lx * sA + lz * cA;
        const y = -0.15 + t * sc.h + lx * sc.tiltX + lz * sc.tiltZ;
        return [wx, y, wz];
      },
      [sc.cx, -0.15, sc.cz],
      [sc.cx, sc.h - 0.08, sc.cz],
      Math.cos(45 * Math.PI / 180)
    );
    partsList.push(slab);
  }

  calibrateBounds([partsList], { sizeX: 7.0, minY: -0.18, maxY: 2.98, sizeZ: 6.85 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, partsList, 'basalt'));
  return group;
}

// ============================================================================
// 5. iceBlades: Sun-etched penitente ice blades (14x14 footprint, max H=7)
//    Material: ice (1 Mesh), 4712 triangles
// ============================================================================
function iceBlades(T) {
  const partsList = [];
  const rng = makeRng(6101);

  // Common sun-etched direction: blades have broad faces facing ~az=0.35 rad and lean toward sun
  const sunYaw = 0.32;
  const sunDirX = Math.sin(sunYaw);
  const sunDirZ = Math.cos(sunYaw);

  function addIceBlade(S, H, cx, cz, height, chord, thick, yawOff, leanAmp, seed) {
    const yaw = sunYaw + yawOff;
    const cY = Math.cos(yaw);
    const sY = Math.sin(yaw);
    const leanX = sunDirX * leanAmp;
    const leanZ = sunDirZ * leanAmp;
    const yBase = -0.25;
    const tipAsym = (hash3(seed, 2, 5, 61) * 0.22) * chord;

    const blade = makeLoft(
      S, H, 1,
      (r, _i, theta) => {
        const t = r / H; // 0 = base, 1 = razor tip
        // Curved scimitar blade chord tapering sharply to a knife point
        const chordEnv = Math.pow(1.0 - t * 0.96, 0.72) * (1.0 + 0.14 * Math.sin(t * Math.PI));
        const halfC = Math.max(0.025, chord * 0.5 * chordEnv);
        const halfT = Math.max(0.014, thick * 0.5 * Math.pow(1.0 - t * 0.94, 0.85));

        const ct = Math.cos(theta);
        const st = Math.sin(theta);
        // Lenticular cusp cross-section: razor-sharp edges at theta=0 and theta=PI
        const sharpV = Math.sign(st) * Math.pow(Math.abs(st), 1.48);

        // Edge serration & vertical sunlight sublimation flutes on the broad faces
        const edgeNotch = Math.sin(t * 9.5 + seed + (ct > 0 ? 0 : 2.1)) * 0.08 * halfC * smoothstep(0.1, 0.9, t);
        const uLocal = ct * halfC + edgeNotch + tipAsym * Math.pow(t, 1.5);
        const flute = Math.sin(uLocal * 4.2 + seed * 0.7) * 0.055 * (1 - 0.55 * t) * Math.abs(st);
        const vLocal = sharpV * halfT + Math.sign(st) * flute;

        // Rotate local (uLocal along blade width, vLocal across blade thickness) into world XZ
        const rx = uLocal * cY - vLocal * sY;
        const rz = uLocal * sY + vLocal * cY;

        // Swept sunward lean curve
        const leanCurve = Math.pow(t, 1.28);
        const wx = cx + rx + leanX * leanCurve;
        const wz = cz + rz + leanZ * leanCurve;
        const wy = yBase + t * (height - yBase) + Math.sin(theta * 2 + seed) * 0.04 * (1 - t);
        return [wx, wy, wz];
      },
      [cx, yBase, cz],
      [cx + leanX + tipAsym * cY, height + 0.06, cz + leanZ + tipAsym * sY],
      Math.cos(46 * Math.PI / 180)
    );
    partsList.push(blade);
  }

  // 3 Hero tall blades (5.9 - 7.0 m): 3 * 14*(18+2) = 840 tris
  const heroSpecs = [
    { x: -0.6, z: -0.9, h: 7.05, c: 3.45, th: 0.54, yaw: 0.02, lean: 1.45, s: 6201 },
    { x: 2.15, z: -0.35, h: 6.25, c: 3.05, th: 0.48, yaw: -0.09, lean: 1.28, s: 6217 },
    { x: -2.45, z: 1.05, h: 5.85, c: 2.95, th: 0.46, yaw: 0.11, lean: 1.18, s: 6229 }
  ];
  for (let i = 0; i < heroSpecs.length; i++) {
    const b = heroSpecs[i];
    addIceBlade(14, 9, b.x, b.z, b.h, b.c, b.th, b.yaw, b.lean, b.s);
  }

  // 8 Medium echelon blades (3.4 - 5.2 m): 8 * 12*(14+2) = 1536 tris
  const medSpecs = [
    { x: 0.45, z: 2.15, h: 5.15, c: 2.55, th: 0.42, yaw: -0.06, lean: 1.05, s: 6301 },
    { x: -4.15, z: -1.45, h: 4.85, c: 2.45, th: 0.40, yaw: 0.08, lean: 0.96, s: 6311 },
    { x: 4.10, z: 1.25, h: 4.65, c: 2.35, th: 0.39, yaw: -0.12, lean: 0.92, s: 6323 },
    { x: 0.85, z: -3.55, h: 4.95, c: 2.50, th: 0.41, yaw: 0.05, lean: 1.02, s: 6337 },
    { x: -1.95, z: -3.45, h: 4.25, c: 2.15, th: 0.36, yaw: -0.08, lean: 0.85, s: 6353 },
    { x: 3.55, z: -2.95, h: 3.95, c: 2.05, th: 0.34, yaw: 0.10, lean: 0.80, s: 6367 },
    { x: -3.65, z: 3.35, h: 3.75, c: 1.98, th: 0.33, yaw: -0.05, lean: 0.76, s: 6379 },
    { x: 2.65, z: 3.65, h: 3.55, c: 1.90, th: 0.32, yaw: 0.07, lean: 0.72, s: 6397 }
  ];
  for (let i = 0; i < medSpecs.length; i++) {
    const b = medSpecs[i];
    addIceBlade(12, 7, b.x, b.z, b.h, b.c, b.th, b.yaw, b.lean, b.s);
  }

  // 12 Smaller peripheral blades & sharp ice needles (1.4 - 3.1 m): 12 * 10*(10+2) = 1440 tris
  const smallSpecs = [
    { x: -5.55, z: 0.45, h: 3.05, c: 1.65, th: 0.28 },
    { x: 5.45, z: -0.85, h: 2.85, c: 1.55, th: 0.27 },
    { x: -0.55, z: 4.95, h: 2.65, c: 1.50, th: 0.26 },
    { x: -0.25, z: -5.45, h: 2.95, c: 1.60, th: 0.28 },
    { x: -4.85, z: -4.15, h: 2.45, c: 1.40, th: 0.25 },
    { x: 4.75, z: -4.45, h: 2.35, c: 1.35, th: 0.24 },
    { x: 4.85, z: 4.15, h: 2.25, c: 1.30, th: 0.24 },
    { x: -5.05, z: 4.25, h: 2.15, c: 1.28, th: 0.23 },
    { x: 6.05, z: 2.35, h: 1.85, c: 1.15, th: 0.22 },
    { x: -6.10, z: -2.45, h: 1.95, c: 1.18, th: 0.22 },
    { x: 1.95, z: -5.75, h: 1.75, c: 1.10, th: 0.21 },
    { x: -2.45, z: 5.35, h: 1.65, c: 1.05, th: 0.20 }
  ];
  for (let i = 0; i < smallSpecs.length; i++) {
    const b = smallSpecs[i];
    const yawOff = (rng() - 0.5) * 0.28;
    addIceBlade(10, 5, b.x, b.z, b.h, b.c, b.th, yawOff, b.h * 0.21, 6500 + i * 29);
  }

  // Sculpted sun-cupped frozen ice crust base spanning ~14x14: S=32, H=12, K=2 -> 32*(24+4) = 896 tris
  const iceBase = makeLoft(
    32, 12, 2,
    (r, _i, theta, _R, Hseg, Kseg) => {
      const asym = 1.0 + 0.11 * Math.cos(theta * 2 + 0.6) + 0.08 * Math.sin(theta * 3 - 0.8) + 0.05 * Math.cos(theta * 5 + 0.3);
      let rad, y;
      if (r === 0) {
        rad = 6.75 * asym;
        y = -0.28;
      } else if (r <= Hseg) {
        const t = (r - 1) / (Hseg - 1); // 0 = outer rim, 1 = inner mound
        rad = lerp(6.65, 1.35, t) * asym;
        const wx0 = Math.cos(theta) * rad;
        const wz0 = -Math.sin(theta) * rad;
        // Sun-cup ablation hollows + aligned wind-scoured snow ridges
        const alongSun = wx0 * sunDirX + wz0 * sunDirZ;
        const acrossSun = -wx0 * sunDirZ + wz0 * sunDirX;
        const ridge = 0.16 * Math.sin(acrossSun * 1.45 + Math.sin(alongSun * 0.6)) * smoothstep(0.0, 0.35, t);
        const cups = -0.14 * Math.abs(fbm3(wx0 * 0.45, 0.3, wz0 * 0.45, 6803, 2)) * smoothstep(0.05, 0.4, t);
        const mound = 0.88 * Math.pow(t, 0.72);
        y = -0.05 + mound + ridge + cups;
      } else {
        const kt = (r - Hseg) / Kseg;
        rad = 1.35 * (1.0 - kt * 0.72) * asym;
        const wx0 = Math.cos(theta) * rad;
        const wz0 = -Math.sin(theta) * rad;
        y = 0.82 + 0.16 * (1 - kt * 0.5) + fbm3(wx0 * 0.5, 0.4, wz0 * 0.5, 6841, 2) * 0.14;
      }
      return [Math.cos(theta) * rad, y, -Math.sin(theta) * rad];
    },
    [0, -0.28, 0],
    [0, 0.96, 0],
    Math.cos(55 * Math.PI / 180)
  );
  partsList.push(iceBase);

  calibrateBounds([partsList], { sizeX: 14.0, minY: -0.28, maxY: 6.98, sizeZ: 14.0 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, partsList, 'ice'));
  return group;
}

// ============================================================================
// 6. farShard: Shattered dark moon monolith (L=18, H=11) with conchoidal fractures
//    Material: dark_rock (1 Mesh), 3520 triangles
// ============================================================================
function farShard(T) {
  const partsList = [];

  function buildConchoidalShard(N, cfg) {
    const { cx, cy, cz, sxPos, sxNeg, syPos, syNeg, szBase, prowLift, floorY, scoopDefs, seed } = cfg;
    const sphere = makeSubdivSphere(N);

    function macroRadius(dx, dy, dz) {
      const sx = dx >= 0 ? sxPos : sxNeg;
      const sy = dy >= 0 ? (syPos + prowLift * Math.max(0, dx)) : syNeg;
      // Wedged narrower dorsal crest & asymmetric flared flanks
      const dorsalNarrow = 1.0 - 0.36 * Math.max(0, dy);
      const flankAsym = 1.0 + 0.14 * Math.sin(dx * 2.2 + dz * 1.6 + seed) + 0.08 * Math.cos(dy * 2.8 - dx * 1.4);
      const sz = szBase * dorsalNarrow * flankAsym;
      const p = 1.65;
      const denom = Math.pow(
        Math.pow(Math.abs(dx) / sx, p) +
        Math.pow(Math.abs(dy) / sy, p) +
        Math.pow(Math.abs(dz) / sz, p),
        1.0 / p
      );
      return denom > 1e-6 ? 1.0 / denom : 1.0;
    }

    // Precompute exterior conchoidal scoop spheres guaranteed outside center O
    const scoops = scoopDefs.map((sd, idx) => {
      const l = Math.hypot(sd.ux, sd.uy, sd.uz) || 1;
      const ux = sd.ux / l, uy = sd.uy / l, uz = sd.uz / l;
      const rSurf = macroRadius(ux, uy, uz);
      const rBot = Math.max(1.15, rSurf * (1.0 - sd.biteFrac));
      const R = sd.curvR;
      const distC = rBot + R;
      // Offset focal impact point near the rim of the scoop for realistic Wallner shell ripples
      const fx = ux * rBot + sd.fox;
      const fy = uy * rBot + sd.foy;
      const fz = uz * rBot + sd.foz;
      return {
        lx: ux * distC,
        ly: uy * distC,
        lz: uz * distC,
        cConst: distC * distC - R * R,
        fx, fy, fz,
        ripFreq: sd.ripFreq,
        ripAmp: sd.ripAmp,
        phase: idx * 1.37 + seed
      };
    });

    const verts = new Array(sphere.dirs.length);
    for (let i = 0; i < sphere.dirs.length; i++) {
      const d = sphere.dirs[i];
      const dx = d[0], dy = d[1], dz = d[2];
      let rBest = macroRadius(dx, dy, dz);

      for (let k = 0; k < scoops.length; k++) {
        const sc = scoops[k];
        const b = dx * sc.lx + dy * sc.ly + dz * sc.lz;
        if (b <= 0) continue;
        const disc = b * b - sc.cConst;
        if (disc <= 0) continue;
        const rHit = b - Math.sqrt(disc);
        if (rHit > 0.65 && rHit < rBest + 0.18) {
          // Concentric conchoidal shell ripples (Wallner lines) inside concave scoop
          const px = dx * rHit;
          const py = dy * rHit;
          const pz = dz * rHit;
          const fd = Math.hypot(px - sc.fx, py - sc.fy, pz - sc.fz);
          const wave = Math.sin(fd * sc.ripFreq + sc.phase) * 0.65 + Math.sin(fd * sc.ripFreq * 2.1 + sc.phase) * 0.35;
          const rScoop = rHit + wave * sc.ripAmp;
          if (rScoop < rBest) {
            rBest = rScoop;
          }
        }
      }

      // Subtle micro-hackle & crystalline fracture grain
      const micro = fbm3(dx * 3.2, dy * 3.2, dz * 3.2, seed + 41, 2) * 0.08;
      const rFinal = Math.max(0.75, rBest + micro);

      let wx = cx + dx * rFinal;
      let wy = cy + dy * rFinal;
      let wz = cz + dz * rFinal;

      // Ground embedding cut (clean canted regolith contact)
      if (wy < floorY) {
        wy = floorY - 0.06 * smoothstep(0, 1.5, floorY - wy);
      }
      verts[i] = [wx, wy, wz];
    }

    return { verts, tris: sphere.tris, creaseCos: Math.cos(34 * Math.PI / 180), closed: true };
  }

  // Main giant conchoidal monolith: N=12 -> 20*144 = 2880 tris
  const mainScoops = [
    { ux: 0.42, uy: 0.45, uz: 0.78, biteFrac: 0.25, curvR: 7.2, fox: 1.8, foy: 1.6, foz: 0.2, ripFreq: 2.9, ripAmp: 0.095 },
    { ux: -0.38, uy: 0.38, uz: 0.84, biteFrac: 0.24, curvR: 6.8, fox: -1.5, foy: 1.2, foz: 0.4, ripFreq: 3.1, ripAmp: 0.090 },
    { ux: 0.25, uy: 0.52, uz: -0.82, biteFrac: 0.26, curvR: 7.5, fox: 1.4, foy: 1.8, foz: -0.3, ripFreq: 2.8, ripAmp: 0.095 },
    { ux: -0.45, uy: 0.35, uz: -0.82, biteFrac: 0.23, curvR: 6.5, fox: -1.8, foy: 1.0, foz: -0.4, ripFreq: 3.2, ripAmp: 0.088 },
    { ux: 0.88, uy: 0.36, uz: 0.30, biteFrac: 0.22, curvR: 6.0, fox: 0.6, foy: 2.2, foz: 0.5, ripFreq: 3.4, ripAmp: 0.085 },
    { ux: 0.86, uy: -0.18, uz: -0.48, biteFrac: 0.20, curvR: 5.8, fox: 0.5, foy: -1.2, foz: -0.8, ripFreq: 3.5, ripAmp: 0.080 },
    { ux: -0.88, uy: 0.42, uz: 0.22, biteFrac: 0.25, curvR: 7.0, fox: -0.8, foy: 1.8, foz: 0.6, ripFreq: 3.0, ripAmp: 0.092 },
    { ux: -0.85, uy: 0.25, uz: -0.46, biteFrac: 0.22, curvR: 6.2, fox: -0.7, foy: 1.0, foz: -0.9, ripFreq: 3.3, ripAmp: 0.084 },
    { ux: -0.15, uy: 0.92, uz: 0.35, biteFrac: 0.21, curvR: 6.6, fox: -1.6, foy: 0.4, foz: 0.8, ripFreq: 3.1, ripAmp: 0.086 },
    { ux: 0.48, uy: 0.82, uz: -0.30, biteFrac: 0.19, curvR: 6.2, fox: 1.4, foy: 0.6, foz: -0.7, ripFreq: 3.3, ripAmp: 0.082 },
    { ux: 0.05, uy: -0.12, uz: 0.99, biteFrac: 0.22, curvR: 6.4, fox: 0.9, foy: -1.4, foz: 0.2, ripFreq: 3.4, ripAmp: 0.080 },
    { ux: -0.08, uy: -0.15, uz: -0.98, biteFrac: 0.21, curvR: 6.0, fox: -1.0, foy: -1.2, foz: -0.2, ripFreq: 3.5, ripAmp: 0.078 },
    { ux: 0.62, uy: 0.12, uz: 0.77, biteFrac: 0.18, curvR: 5.5, fox: 1.2, foy: 0.4, foz: 0.5, ripFreq: 3.7, ripAmp: 0.072 },
    { ux: -0.68, uy: -0.10, uz: 0.72, biteFrac: 0.19, curvR: 5.6, fox: -1.1, foy: -0.6, foz: 0.6, ripFreq: 3.6, ripAmp: 0.074 }
  ];

  partsList.push(buildConchoidalShard(12, {
    cx: 0.0, cy: 3.75, cz: 0.0,
    sxPos: 9.6, sxNeg: 9.2, syPos: 7.5, syNeg: 4.3, szBase: 4.6,
    prowLift: 1.80, floorY: -0.42,
    scoopDefs: mainScoops, seed: 7103
  }));

  // 2 cleaved angular lunar splinters flanking the base: 2 * 20*16 = 640 tris
  const splinterScoopsA = [
    { ux: 0.3, uy: 0.65, uz: 0.7, biteFrac: 0.26, curvR: 3.2, fox: 0.6, foy: 0.5, foz: 0.2, ripFreq: 4.2, ripAmp: 0.05 },
    { ux: -0.5, uy: 0.45, uz: 0.74, biteFrac: 0.24, curvR: 3.0, fox: -0.5, foy: 0.4, foz: 0.3, ripFreq: 4.5, ripAmp: 0.05 },
    { ux: 0.4, uy: 0.55, uz: -0.73, biteFrac: 0.25, curvR: 3.1, fox: 0.5, foy: 0.5, foz: -0.3, ripFreq: 4.3, ripAmp: 0.05 },
    { ux: -0.7, uy: 0.35, uz: -0.62, biteFrac: 0.23, curvR: 2.9, fox: -0.6, foy: 0.3, foz: -0.3, ripFreq: 4.6, ripAmp: 0.05 },
    { ux: 0.85, uy: 0.35, uz: 0.38, biteFrac: 0.22, curvR: 2.8, fox: 0.3, foy: 0.6, foz: 0.2, ripFreq: 4.8, ripAmp: 0.045 },
    { ux: -0.1, uy: 0.94, uz: -0.32, biteFrac: 0.20, curvR: 3.2, fox: -0.4, foy: 0.2, foz: -0.4, ripFreq: 4.4, ripAmp: 0.045 }
  ];
  partsList.push(buildConchoidalShard(4, {
    cx: -5.4, cy: 0.95, cz: 2.65,
    sxPos: 2.6, sxNeg: 2.4, syPos: 2.1, syNeg: 1.5, szBase: 1.65,
    prowLift: 0.45, floorY: -0.40,
    scoopDefs: splinterScoopsA, seed: 7307
  }));

  const splinterScoopsB = [
    { ux: 0.45, uy: 0.55, uz: 0.70, biteFrac: 0.25, curvR: 3.0, fox: 0.5, foy: 0.6, foz: 0.2, ripFreq: 4.5, ripAmp: 0.048 },
    { ux: -0.4, uy: 0.6, uz: 0.69, biteFrac: 0.24, curvR: 2.9, fox: -0.5, foy: 0.5, foz: 0.2, ripFreq: 4.4, ripAmp: 0.048 },
    { ux: 0.3, uy: 0.5, uz: -0.81, biteFrac: 0.26, curvR: 3.1, fox: 0.4, foy: 0.4, foz: -0.3, ripFreq: 4.2, ripAmp: 0.05 },
    { ux: -0.65, uy: 0.45, uz: -0.61, biteFrac: 0.23, curvR: 2.8, fox: -0.6, foy: 0.4, foz: -0.2, ripFreq: 4.7, ripAmp: 0.045 },
    { ux: 0.88, uy: 0.28, uz: -0.38, biteFrac: 0.21, curvR: 2.7, fox: 0.3, foy: 0.5, foz: -0.3, ripFreq: 4.6, ripAmp: 0.045 },
    { ux: 0.15, uy: 0.95, uz: 0.28, biteFrac: 0.20, curvR: 3.0, fox: 0.4, foy: 0.2, foz: 0.4, ripFreq: 4.3, ripAmp: 0.045 }
  ];
  partsList.push(buildConchoidalShard(4, {
    cx: 4.6, cy: 1.15, cz: -2.55,
    sxPos: 2.1, sxNeg: 2.3, syPos: 2.55, syNeg: 1.6, szBase: 1.55,
    prowLift: 0.55, floorY: -0.40,
    scoopDefs: splinterScoopsB, seed: 7417
  }));

  calibrateBounds([partsList], { sizeX: 18.0, minY: -0.38, maxY: 10.88 });

  const group = new T.Group();
  group.add(bakePartsToMesh(T, partsList, 'dark_rock'));
  return group;
}

export const parts = {
  rustHoodoo,
  rustFin,
  mistArch,
  mistVent,
  iceBlades,
  farShard
};
