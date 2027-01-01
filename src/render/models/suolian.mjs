const tau = 2 * Math.PI;
const materialCache = new WeakMap();
const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];
const mix = (a, b, t) => a + (b - a) * t;

function clipped(x, y, c) {
  return [[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c],
    [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]];
}

// Project each extruded wall along its edge and across its actual slant.
const sheetUV = {
  generateTopUV(_, vertices, ...indices) {
    return indices.map((i) => ({ x: vertices[3 * i], y: vertices[3 * i + 1] }));
  },
  generateSideWallUV(_, vertices, ...indices) {
    const points = indices.map((i) => vertices.slice(3 * i, 3 * i + 3));
    const [a, b, , d] = points;
    const edge = b.map((v, i) => v - a[i]);
    const length = Math.hypot(...edge);
    return points.map((p) => {
      const delta = p.map((v, i) => v - a[i]);
      const x = delta.reduce((sum, v, i) => sum + v * edge[i], 0) / length;
      const y = Math.hypot(...delta.map((v, i) => v - x * edge[i] / length));
      return { x, y: p[2] === a[2] ? 0 : y * Math.sign(d[2] - a[2]) };
    });
  },
};

class Mill {
  constructor(T, name) {
    this.T = T;
    this.root = new T.Group();
    this.root.name = '索連結構｜' + name;
    if (!materialCache.has(T)) materialCache.set(T, new Map());
    this.materials = materialCache.get(T);
  }

  group(parent, name, at = [0, 0, 0], angle = 0) {
    const node = new this.T.Group();
    node.name = name;
    node.position.set(...at);
    node.rotation.y = angle;
    parent.add(node);
    return node;
  }

  mesh(parent, name, geometry, finish, at) {
    if (!this.materials.has(finish)) {
      this.materials.set(finish, new this.T.MeshStandardMaterial({ name: finish }));
    }
    const node = new this.T.Mesh(geometry, this.materials.get(finish));
    node.name = name;
    if (at) node.position.set(...at);
    parent.add(node);
    return node;
  }

  sheet(parent, name, outline, thickness, finish, at, bevel = 0, holes = []) {
    const { T } = this;
    const points = (polygon) => polygon.map(([x, y]) => new T.Vector2(x, y));
    const shape = new T.Shape(points(outline));
    shape.holes = holes.map((hole) => new T.Path(points(hole)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: thickness, bevelEnabled: bevel > 0, bevelSize: bevel,
      bevelThickness: bevel, bevelSegments: 1, UVGenerator: sheetUV,
    });
    return this.mesh(parent, name, geometry, finish, at);
  }

  block(parent, name, [x, y, z], at, finish, bevel = 0) {
    if (bevel) {
      const [a, b, c] = at;
      return this.sheet(parent, name, clipped(x / 2 - bevel, y / 2 - bevel, bevel),
        z - 2 * bevel, finish, [a, b, c - z / 2 + bevel], bevel);
    }
    const geometry = new this.T.BoxGeometry(x, y, z);
    const { uv } = geometry.attributes;
    const sizes = [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]];
    for (let i = 0; i < uv.count; i++) {
      const [u, v] = sizes[Math.floor(i / 4)];
      uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    }
    return this.mesh(parent, name, geometry, finish, at);
  }

  // Each section has independent normals across machined edges. Planar faces use XZ UVs.
  turn(parent, name, profile, finish, segments = 48, smooth = false) {
    const { T } = this;
    const positions = [], normals = [], uvs = [], indices = [];
    const edges = profile.slice(1).map(([r, y], i) => {
      const [r0, y0] = profile[i];
      return new T.Vector2(y - y0, r0 - r).normalize();
    });
    const blend = (a, b) => a.clone().add(b).normalize();
    let along = 0;
    for (let i = 0; i < edges.length; i++) {
      const [r0, y0] = profile[i];
      const [r1, y1] = profile[i + 1];
      const length = Math.hypot(r1 - r0, y1 - y0);
      const normal = edges[i];
      const flat = y0 === y1;
      const n0 = smooth && !flat && edges[i - 1]?.x > 0 ? blend(normal, edges[i - 1]) : normal;
      const n1 = smooth && !flat && edges[i + 1]?.x > 0 ? blend(normal, edges[i + 1]) : normal;
      const start = positions.length / 3;
      for (let j = 0; j <= segments; j++) {
        const angle = tau * j / segments;
        for (const [r, y, n, v] of [[r0, y0, n0, along], [r1, y1, n1, along + length]]) {
          const point = polar(r, y, angle);
          positions.push(...point);
          normals.push(...polar(n.x, n.y, angle));
          uvs.push(...(flat ? [point[0], point[2]] : [angle * r, v]));
        }
        if (j < segments) {
          const a = start + j * 2;
          if (r0 > 0) indices.push(a, a + 2, a + 1);
          if (r1 > 0) indices.push(a + 1, a + 2, a + 3);
        }
      }
      along += length;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.setIndex(indices);
    return this.mesh(parent, name, geometry, finish);
  }

  ring(parent, name, inner, outer, low, high, finish, bevel = 0) {
    const profile = bevel ? [[outer, low], [outer, high - bevel], [outer - bevel, high],
      [inner, high], [inner, low], [outer, low]]
      : [[outer, low], [outer, high], [inner, high], [inner, low], [outer, low]];
    return this.turn(parent, name, profile, finish);
  }

  pin(parent, name, from, to, radius, finish, sides = 48, tip = radius) {
    const { T } = this;
    const start = new T.Vector3(...from);
    const axis = new T.Vector3(...to).sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        const edge = i <= sides ? tip : radius;
        const perimeter = 2 * sides * edge * Math.sin(Math.PI / sides);
        uv.setXY(i, uv.getX(i) * perimeter, uv.getY(i) * Math.hypot(length, radius - tip));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const node = this.mesh(parent, name, geometry, finish, start.addScaledVector(axis, 0.5).toArray());
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  screw(parent, x, y, z, size) {
    this.pin(parent, '六角沉座螺頭', [x, y, z - size * 0.2], [x, y, z + size * 0.42],
      size, 'steel', 6, size * 0.83);
  }

  mark(parent, at, size, tilt = 0) {
    const badge = this.group(parent, '索連｜錯齒印', at);
    badge.rotation.x = tilt;
    const outline = [[-1, -0.47], [-0.15, 0.39], [0.55, 0.39], [0.28, 0.12],
      [-0.02, 0.12], [-0.61, -0.47]];
    const reverse = outline.map(([x, y]) => [-x + 0.1, -y + 0.15]);
    for (const [i, stroke] of [outline, reverse].entries()) {
      this.sheet(badge, '咬合齒 ' + (i + 1), stroke.map(([x, y]) => [x * size, y * size]),
        size * 0.025, 'paint_b');
    }
  }
}

function adapter(T, { h }, r0, r1, name, bays, knee) {
  const m = new Mill(T, name);
  const root = m.root;
  const wall = r1 * 0.065;
  const base = h * 0.105;
  const top = h * 0.105;
  const lower = r0 - wall * 1.65;
  const upper = r1 - wall * 1.2;
  const mid = mix(lower, upper, knee);
  m.ring(root, '下端定位法蘭', lower - wall * 1.2, r0, 0, base, 'bare_alu', wall * 0.2);
  m.ring(root, '上端鎖緊法蘭', upper - wall * 1.2, r1, h - top, h, 'bare_alu');
  m.turn(root, '貫通式錐筒與銑削折肩', [[lower, base * 0.8], [lower, h * 0.17],
    [mid, h * 0.56], [mid - wall * 0.13, h * 0.59], [upper, h - top * 1.2],
    [upper, h - top * 0.75], [upper - wall, h - top * 0.75],
    [upper - wall, h - top * 1.2], [mid - wall, h * 0.56], [lower - wall, h * 0.17],
    [lower - wall, base * 0.8], [lower, base * 0.8]], 'paint_a');
  m.ring(root, '下端磚紅對位帶', r0 - wall * 0.27, r0 + wall * 0.025,
    base * 0.49, base * 0.64, 'paint_b');
  m.ring(root, '上端磚紅對位帶', r1 - wall * 0.23, r1 + wall * 0.025,
    h - top * 0.65, h - top * 0.52, 'paint_b');
  for (let i = 0; i < bays; i++) {
    const a = tau * i / bays;
    const bay = m.group(root, '徑向補強座 ' + (i + 1), [0, 0, 0], a + Math.PI / 2);
    const thickness = wall * 0.74;
    m.sheet(bay, '開孔三角補強片',
      [[lower - wall * 0.35, base * 0.94], [r0 - wall * 0.3, base * 0.94],
        [r0 - wall * 0.34, base * 1.42], [upper + wall * 0.33, h - top * 0.96],
        [upper - wall * 0.18, h - top * 0.96], [mid - wall * 0.19, h * 0.55]],
      thickness, 'bare_alu', [0, 0, -thickness / 2], wall * 0.065,
      [[[mix(lower, mid, 0.24), h * 0.235], [mix(lower, mid, 0.13), h * 0.235],
        [mix(lower, mid, 0.61) + wall * 0.24, h * 0.37]]]);
    const lock = m.group(root, '鎖緊爪座 ' + (i + 1), polar(upper, h - top * 1.15, a), a);
    m.sheet(lock, '階梯鎖爪', [[-1.15, -0.82], [0.68, -0.82], [1.15, -0.35],
      [1.15, 0.85], [0.70, 1.10], [-0.76, 1.10], [-0.76, 0.25], [-1.15, 0.05]]
      .map(([x, y]) => [x * wall, y * top * 0.37]), wall * 1.1, 'dark_metal',
      [0, 0, -wall * 0.45], wall * 0.065);
    m.screw(lock, wall * 0.28, -top * 0.09, wall * 0.65, wall * 0.24);
    for (const offset of [-0.20, 0.20]) {
      const b = a + tau * offset / bays;
      m.pin(root, '下法蘭肩部螺頭', polar(r0 - wall * 0.77, base, b),
        polar(r0 - wall * 0.77, base + wall * 0.23, b), wall * 0.28, 'steel', 6);
    }
  }
  const badge = m.group(root, '下端銘座', polar(lower, base * 0.82, Math.PI / bays), Math.PI / bays);
  m.mark(badge, [0, 0, r0 - lower - wall * 0.003], base * 0.27);
  return root;
}

function deck(m, parent, name, outline, low, high, finish, holes = []) {
  const node = m.sheet(parent, name, outline, high - low, finish, [0, low, 0], 0, holes);
  node.rotation.x = -Math.PI / 2;
  return node;
}

function brace(m, parent, name, [x0, y0], [x1, y1], width, depth, z, finish) {
  const length = Math.hypot(x1 - x0, y1 - y0);
  const node = m.group(parent, name, [(x1 + x0) / 2, (y1 + y0) / 2, z]);
  node.rotation.z = Math.atan2(y1 - y0, x1 - x0);
  m.block(node, name, [length, width, depth], [0, 0, 0], finish, width * 0.12);
}

function truss(T, { h, box: [x, z] }, name, bays) {
  const m = new Mill(T, name);
  const root = m.root;
  const lip = 0.052;
  const outline = clipped(x, z, 0.018);
  const bore = clipped(x * 0.72, z * 0.72, 0.024);
  for (const y of [0, h - lip]) {
    deck(m, root, '方口端框', outline, y, y + lip, 'bare_alu', [bore]);
    deck(m, root, '凸榫端框', clipped(x * 0.94, z * 0.94, 0.019),
      y + lip * 0.25, y + lip * 0.73, 'dark_metal', [clipped(x * 0.67, z * 0.67, 0.021)]);
  }
  const rail = 0.042;
  for (const a of [-1, 1]) {
    for (const b of [-1, 1]) {
      m.block(root, '抽製角柱', [rail, h - lip * 1.7, rail],
        [a * (x - rail * 0.66), h / 2, b * (z - rail * 0.66)], 'paint_a', 0.004);
    }
  }
  for (let side = 0; side < 4; side++) {
    const a = side * tau / 4;
    const half = side % 2 ? z : x;
    const radius = side % 2 ? x : z;
    const face = m.group(root, '格構面 ' + (side + 1), polar(radius - 0.028, 0, a), a);
    const leg = half - 0.028;
    for (let i = 0; i < bays; i++) {
      const y0 = mix(lip * 0.8, h - lip * 0.8, i / bays);
      const y1 = mix(lip * 0.8, h - lip * 0.8, (i + 1) / bays);
      const direction = (i + side) % 2 ? -1 : 1;
      brace(m, face, '格構斜撐', [-direction * leg, y0], [direction * leg, y1],
        0.031, 0.024, 0, 'bare_alu');
      if (bays === 1) {
        brace(m, face, '交叉拉條', [direction * leg, y0], [-direction * leg, y1],
          0.023, 0.015, -0.012, 'dark_metal');
      }
      for (const [s, y, up] of [[-direction, y0, 1], [direction, y1, -1]]) {
        const heel = s * leg;
        m.sheet(face, '折角補強片', [[heel + s * 0.014, y], [heel - s * 0.075, y],
          [heel + s * 0.014, y + up * 0.142]], 0.006, 'paint_a', [0, 0, 0.012], 0.002);
        m.screw(face, heel - s * 0.012, y + up * 0.024, 0.019, 0.007);
        m.screw(face, heel + s * 0.003, y + up * 0.070, 0.019, 0.006);
      }
      if (i > 0) {
        m.block(face, '格構橫繫桿', [leg * 2, 0.023, 0.024], [0, y0, 0], 'bare_alu', 0.0025);
      }
    }
    for (const y of [lip * 0.5, h - lip * 0.5]) {
      m.block(face, '端框對位線', [0.145, 0.009, 0.002], [0, y, 0.027], 'paint_b');
    }
    if (side === 0) {
      m.block(face, '識別銘座', [0.12, 0.05, 0.018], [0, h / (2 * bays), 0], 'dark_metal', 0.003);
      m.mark(face, [0, h / (2 * bays), 0.0088], 0.038);
    }
  }
  return root;
}

function platform(T, { h, box: [x, z] }, name, ribs) {
  const m = new Mill(T, name);
  const root = m.root;
  const outline = clipped(x, z, x * 0.059);
  const rim = Math.min(0.13, x * 0.14);
  const holes = [];
  const divisions = ribs * 2 + 1;
  for (let i = 0; i < divisions; i++) {
    const cellX = (x - rim) / divisions;
    const center = -x + rim + (2 * i + 1) * cellX;
    for (const side of [-1, 1]) {
      const cut = clipped(cellX * 0.82, (z - rim) * 0.41, cellX * 0.22);
      holes.push(cut.map(([u, v]) => [u + center, v + side * (z - rim) * 0.51]));
    }
  }
  deck(m, root, '雙列減重格柵底板', outline, 0, h * 0.30, 'bare_alu', holes);
  const seat = clipped(rim * 0.99, rim * 0.65, rim * 0.12)
    .map(([u, v]) => [u + x * 0.67, v - z * 0.70]);
  deck(m, root, '上層安裝蒙皮', clipped(x * 0.986, z * 0.986, x * 0.065),
    h * 0.75, h, 'paint_a', [seat]);
  deck(m, root, '內嵌銘座', seat, h * 0.75, h * 0.96, 'bare_alu');
  deck(m, root, '四邊銑削框', outline, h * 0.25, h * 0.81, 'dark_metal',
    [clipped(x - rim, z - rim, rim * 0.6)]);
  m.block(root, '中央縱肋', [x * 1.88, h * 0.53, rim * 0.88],
    [0, h * 0.52, 0], 'bare_alu', h * 0.035);
  for (let i = 1; i < divisions; i++) {
    const u = mix(-x + rim, x - rim, i / divisions);
    m.block(root, '橫向承力腹板', [rim * 0.38, h * 0.53, (z - rim) * 2.04],
      [u, h * 0.52, 0], 'bare_alu', h * 0.035);
  }
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    const half = i % 2 ? z : x;
    const radius = i % 2 ? x : z;
    const face = m.group(root, '側向裝配軌 ' + (i + 1), polar(radius, 0, a), a);
    for (let j = -ribs; j <= ribs; j++) {
      const u = (j / (ribs + 0.65)) * half;
      m.block(face, '銑削鎖爪座', [rim * 1.85, h * 0.38, rim * 0.46],
        [u, h * 0.53, -rim * 0.23], 'bare_alu', h * 0.045);
      m.block(face, '開口鍵', [rim * 0.66, h * 0.14, 0.003], [u, h * 0.55, -0.002], 'dark_metal');
      for (const s of [-1, 1]) m.screw(face, u + s * rim * 0.63, h * 0.53, -0.004, h * 0.067);
    }
    m.block(face, '磚紅基準段', [half * 0.37, h * 0.075, 0.002],
      [0, h * 0.215, -0.001], 'paint_b');
  }
  m.mark(root, [x * 0.67, h * 0.96 - 0.0002, z * 0.70], rim * 0.75, -Math.PI / 2);
  return root;
}

function node(T, { h, box: [x, z] }) {
  const m = new Mill(T, '四向扣芯');
  const root = m.root;
  const outline = clipped(x, z, 0.026);
  const inner = clipped(x * 0.50, z * 0.50, 0.024);
  deck(m, root, '下端方口銑框', outline, 0, h * 0.16, 'bare_alu', [inner]);
  deck(m, root, '上端方口銑框', outline, h * 0.84, h, 'bare_alu', [inner]);
  for (let i = 0; i < 4; i++) {
    const a = i * tau / 4;
    const half = i % 2 ? z : x;
    const radius = i % 2 ? x : z;
    const face = m.group(root, '接點面 ' + (i + 1), polar(radius - 0.022, h * 0.5, a), a);
    m.sheet(face, '開孔承力面', clipped(half - 0.021, h * 0.39, 0.026), 0.028,
      'paint_a', [0, 0, -0.022], 0.003,
      [clipped(half * 0.46, h * 0.213, 0.026)]);
    m.sheet(face, '鎖緊窗框', clipped(half * 0.65, h * 0.285, 0.027), 0.011,
      'dark_metal', [0, 0, 0.007], 0.002,
      [clipped(half * 0.37, h * 0.16, 0.019)]);
    for (const s of [-1, 1]) {
      m.sheet(face, '斜角剪力鍵', [[s * half * 0.43, -0.046], [s * half * 0.35, -0.035],
        [s * half * 0.35, 0.027], [s * half * 0.51, 0.048], [s * half * 0.62, 0.048],
        [s * half * 0.62, -0.046]], 0.009, 'bare_alu', [0, 0, 0.009], 0.0015);
      for (const y of [-0.094, 0.094]) {
        m.screw(face, s * half * 0.72, y, 0.008, 0.0085);
      }
    }
    m.block(face, '孔口對位線', [half * 0.74, 0.010, 0.006],
      [0, -h * 0.288, 0.009], 'paint_b', 0.001);
    if (i === 0) m.mark(face, [0, h * 0.31, 0.0088], 0.039);
  }
  return root;
}

function beam(T, { h, box: [x, z] }, name, windows) {
  const m = new Mill(T, name);
  const root = m.root;
  const end = 0.055;
  const flange = 0.033;
  const web = 0.023;
  for (const y of [0, h - end]) {
    deck(m, root, '端接矩形底座', clipped(x, z, 0.013), y, y + end, 'bare_alu',
      [clipped(x * 0.31, z * 0.40, 0.010)]);
  }
  for (const s of [-1, 1]) {
    m.block(root, '工字梁翼緣', [x * 1.93, h - end * 1.7, flange],
      [0, h / 2, s * (z - flange * 0.59)], 'steel', 0.003);
  }
  const plane = m.group(root, '帶減重孔的梁腹板', [-web / 2, h / 2, 0], Math.PI / 2);
  const span = (h - 2 * end) / windows;
  const holes = Array.from({ length: windows }, (_, i) => clipped(z * 0.49, span * 0.36, z * 0.20)
    .map(([u, v]) => [u, v + (i + 0.5 - windows / 2) * span]));
  m.sheet(plane, '工字梁腹板', clipped(z - flange * 0.64, h / 2 - end * 0.85, 0.012),
    web, 'dark_metal', [0, 0, 0], 0.002, holes);
  for (const side of [-1, 1]) {
    const angle = side > 0 ? 0 : Math.PI;
    const face = m.group(root, '翼緣接合面', [0, 0, side * (z - 0.004)], angle);
    for (let i = 0; i <= windows; i++) {
      const y = end + i * span;
      m.block(face, '翼緣拼接板', [x * 1.68, 0.068, 0.011],
        [0, y, -0.006], 'bare_alu', 0.002);
      for (const u of [-x * 0.64, x * 0.64]) m.screw(face, u, y, -0.001, 0.008);
      if (i === 0 || i === windows) {
        m.block(face, '端面對位短線', [0.067, 0.012, 0.003], [0, y, 0], 'paint_b', 0.0008);
      }
    }
    if (side > 0) {
      m.block(face, '梁身識別銘座', [0.11, 0.047, 0.007],
        [0, end + span * 0.5, -0.003], 'dark_metal', 0.001);
      m.mark(face, [0, end + span * 0.5, 0.00035], 0.035);
    }
  }
  for (let i = 0; i <= windows; i++) {
    const y = end + span * i;
    const up = i === windows ? -1 : 1;
    for (const s of [-1, 1]) {
      m.sheet(root, '腹板三角肋', [[s * web * 0.43, y - up * 0.036], [s * x * 0.79, y - up * 0.035],
        [s * web * 0.43, y + up * 0.063]], 0.012, 'bare_alu', [0, 0, z - flange], 0.0015);
    }
  }
  return root;
}

function chute(T, { h }, r0, r1, name, latches, tall) {
  const m = new Mill(T, name);
  const root = m.root;
  const shoe = tall ? h * 0.22 : h * 0.17;
  const shoulder = tall ? h * 0.60 : h * 0.74;
  const crown = h * 0.91;
  const rim = r0 * 0.047;
  const barrel = r0 - rim * 1.35;
  m.ring(root, '承重底座', r0 * 0.71, r0, 0, shoe, 'bare_alu', rim * 0.32);
  m.turn(root, '傘筒及脫離肩線', [[barrel, shoe * 0.85], [barrel, shoulder - h * 0.065],
    [barrel - rim * 0.42, shoulder], [r1 - rim * 0.65, crown],
    [r1 - rim * 0.65, h * 0.963], [r1 * 0.83, h * 0.963], [r1 * 0.83, h * 0.88],
    [barrel - rim * 1.35, shoulder - h * 0.07],
    [barrel - rim * 1.35, shoe * 0.85], [barrel, shoe * 0.85]], 'paint_a');
  m.ring(root, '磚紅脫離檢查線', r0 - rim * 0.20, r0 + rim * 0.02,
    shoe * 0.37, shoe * 0.56, 'paint_b');
  m.ring(root, '開傘口金屬座', r1 * 0.83, r1 - rim * 0.22, h * 0.934, h * 0.979, 'dark_metal');
  m.turn(root, '可分離式傘包壓蓋', [[0, h * 0.971], [r1 * 0.88, h * 0.971],
    [r1, h * 0.988], [r1, h], [r1 * 0.855, h], [r1 * 0.82, h * 0.987], [0, h * 0.987]],
  'bare_alu');
  for (let i = 0; i < latches; i++) {
    const a = i * tau / latches;
    const face = m.group(root, '傘筒徑向鎖座 ' + (i + 1), polar(barrel, 0, a), a);
    const end = shoulder - h * 0.09;
    m.sheet(face, '傘繩拉力肋', [[-rim * 0.95, shoe * 0.83], [rim * 0.95, shoe * 0.83],
      [rim * 0.76, end - h * 0.075], [0, end], [-rim * 0.65, end - h * 0.055]],
    rim * 0.52, 'bare_alu', [0, 0, -rim * 0.16], rim * 0.10);
    m.block(face, '機械鎖座', [rim * 2.65, h * 0.104, rim * 0.89],
      [0, shoe + h * 0.074, rim * 0.34], 'dark_metal', rim * 0.13);
    m.screw(face, 0, shoe + h * 0.075, rim * 0.8, rim * 0.34);
    const cap = m.group(root, '上蓋咬合扣 ' + (i + 1), polar(r1 - rim * 0.38, h * 0.939, a), a);
    m.sheet(cap, '斜齒壓扣', [[-rim, 0], [rim, 0], [rim * 0.73, h * 0.049],
      [-rim * 0.37, h * 0.049], [-rim, h * 0.025]],
    rim * 0.32, 'steel', [0, 0, -rim * 0.4], rim * 0.05);
    if (tall) {
      m.block(face, '拉緊爪磚紅行程標', [rim * 1.2, h * 0.041, rim * 0.21],
        [0, end - h * 0.068, rim * 0.38], 'paint_b', rim * 0.046);
    }
  }
  m.mark(root, [r1 * 0.32, h * 0.9867, r1 * 0.25], r1 * 0.17, -Math.PI / 2);
  return root;
}

function sideChute(T, d, radius, name, drogue) {
  const { h, depth = radius * (drogue ? 1.59 : 1.83) } = d;
  const m = new Mill(T, name);
  const root = m.root;
  const y = h * 0.5;
  const w = radius * (drogue ? 0.78 : 0.94);
  const base = depth * 0.13;
  const lip = depth * 0.08;
  const front = depth * 0.88;
  const outline = clipped(radius, y, radius * 0.21);
  m.sheet(root, '貼船固定背板', outline, base, 'bare_alu', [0, y, 0]);
  m.sheet(root, '傘盒外殼', clipped(w, h * 0.409, w * 0.24), front - base,
    'paint_a', [0, y - h * 0.022, base - 0.002], depth * 0.021);
  for (const s of [-1, 1]) {
    m.sheet(root, '掛耳三角補強', [[s * radius * 0.74, h * 0.17],
      [s * radius * 0.97, h * 0.17], [s * radius * 0.87, h * 0.31],
      [s * radius * 0.72, h * 0.42]], depth * 0.19, 'bare_alu', [0, 0, base * 0.75], 0.001);
    for (const yy of [0.135, 0.865]) {
      m.screw(root, s * radius * 0.79, h * yy, base, radius * 0.07);
    }
    m.block(root, '背板對位線', [radius * 0.18, h * 0.25, depth * 0.032],
      [s * radius * 0.87, y, base], 'paint_b', depth * 0.007);
  }
  const hingeY = h * 0.89;
  const hingeZ = front - lip * 0.38;
  const pivot = m.group(root, 'move_cover', [0, hingeY, hingeZ]);
  const lidY = y - hingeY - h * 0.01;
  const halfHeight = h * (drogue ? 0.341 : 0.359);
  const lid = clipped(w * 0.89, halfHeight, w * 0.31);
  // Recessed witness slots stop at the dark liner behind the lid.
  const slots = (drogue ? [-1, 0, 1] : [-1, 1]).map((s) => clipped(w * 0.43, h * 0.018, h * 0.008)
    .map(([u, v]) => [u, v + h * (0.045 + s * 0.067)]));
  m.sheet(pivot, '傘盒活動蓋', lid, depth - front - depth * 0.026,
    'paint_a', [0, lidY, front - hingeZ + depth * 0.013], depth * 0.013, slots);
  m.sheet(pivot, '蓋板槽底襯片', clipped(w * 0.61, h * 0.158, w * 0.11), lip * 0.37,
    'dark_metal', [0, lidY + h * 0.045, front - hingeZ - lip * 0.24], lip * 0.075);
  m.pin(root, '上緣鉸鏈固定軸', [-w * 0.81, hingeY, hingeZ], [w * 0.81, hingeY, hingeZ],
    depth * 0.041, 'steel');
  for (const s of [-1, 1]) {
    m.block(root, '鉸鏈固定耳', [w * 0.32, h * 0.067, lip * 1.35],
      [s * w * 0.59, hingeY - h * 0.029, hingeZ - lip * 0.59], 'dark_metal', lip * 0.2);
  }
  m.block(pivot, '活動蓋鉸座', [w * 0.68, h * 0.079, lip],
    [0, -h * 0.038, lip * 0.21], 'bare_alu', lip * 0.18);
  m.block(pivot, '下端鎖爪', [w * 0.58, h * 0.085, lip * 1.05],
    [0, lidY - h * 0.31, depth - hingeZ - lip * 0.47], 'dark_metal', lip * 0.15);
  // The lid's maximum depth is the outer tooling datum. Seat the thin mark in the lid.
  m.mark(pivot, [w * 0.29, lidY - h * 0.118, depth - hingeZ - w * 0.0012], w * 0.30);
  return root;
}

function shieldTiles(m, radius, lip, count) {
  const root = m.root;
  const gap = Math.min(lip * 0.17, radius * 0.009);
  const hub = radius * 0.43;
  m.turn(root, '中心隔熱磚', [[0, 0], [hub, 0], [hub, lip * 0.38], [0, lip * 0.38]], 'ablator');
  m.ring(root, '磚縫背襯', hub * 0.93, radius, lip * 0.10, lip * 0.55, 'heat_metal');
  const inner = hub + gap;
  const segments = Math.ceil(64 / count);
  for (let i = 0; i < count; i++) {
    const arc = (r) => {
      const trim = Math.asin(gap / (2 * r));
      return Array.from({ length: segments + 1 }, (_, j) => {
        const angle = (i * tau / count) + mix(trim, tau / count - trim, j / segments);
        return [r * Math.cos(angle), r * Math.sin(angle)];
      });
    };
    deck(m, root, '扇形隔熱磚 ' + (i + 1),
      [...arc(radius), ...arc(inner).reverse()], 0, lip * 0.15, 'ablator');
  }
}

function shield(T, { h }, r0, r1, inflated) {
  const m = new Mill(T, inflated ? '紋環展盾' : '合磚止熱盤');
  const root = m.root;
  const lip = Math.min(h * 0.15, r0 * 0.055);
  const rail = r1 * 0.083;
  const core = inflated ? r0 * 0.47 : r0 * 0.94;
  m.turn(root, '背板與同心止口', [[r0, 0], [r0, lip * 0.25],
    [r0 - lip * 0.24, lip], [core, h * 0.44], [r1 - rail * 0.62, h * 0.72],
    [r1 - rail * 0.62, h * 0.88], [r1 - rail * 1.27, h * 0.88],
    [r1 - rail * 1.27, h * 0.69], [core - lip, h * 0.43],
    [r0 - lip, lip * 0.39], [r0 - lip, 0], [r0, 0]], 'heat_metal');
  m.ring(root, '背向承力端環', r1 - rail * 1.33, r1, h * 0.82, h, 'bare_alu');
  m.ring(root, '背環對位線', r1 - rail * 0.21, r1 + rail * 0.020,
    h * 0.914, h * 0.937, 'paint_b');
  const count = Math.max(5, Math.min(12, Math.round(r1 * 5.4 + 3)));
  if (inflated) {
    const face = r0 * 0.64;
    m.turn(root, '主止熱面', [[0, 0], [face * 0.43, 0], [face * 0.43, lip * 0.08],
      [face * 0.439, lip * 0.08], [face * 0.44, 0], [face, 0],
      [face, lip * 0.56], [0, lip * 0.56]], 'ablator');
    // Overlapping fabric lobes form the inflated perimeter; each has a raised seam.
    for (const [i, [inner, outer, low, tall]] of [
      [0.61, 0.994, 0.018, 0.49], [0.56, 0.910, 0.19, 0.48], [0.49, 0.839, 0.35, 0.42],
    ].entries()) {
      const a = inner * r0, b = outer * r0, y = low * h, rise = tall * h;
      m.turn(root, '充氣環囊 ' + (i + 1), [[a, y + rise * 0.18], [mix(a, b, 0.55), y],
        [mix(a, b, 0.86), y + rise * 0.10], [b, y + rise * 0.30],
        [b, y + rise * 0.52], [mix(a, b, 0.88), y + rise * 0.78],
        [mix(a, b, 0.60), y + rise], [a, y + rise * 0.84], [a, y + rise * 0.18]],
      'fabric', 48, true);
      m.ring(root, '環囊周向車縫', b - lip * 0.32, b + lip * 0.035,
        y + rise * 0.36, y + rise * 0.41, 'heat_metal');
    }
  } else {
    shieldTiles(m, r0 - lip * 0.57, lip, count);
  }
  const q = Math.min(0.029, r1 * 0.053);
  for (let i = 0; i < count; i++) {
    const a = tau * i / count;
    const fixture = m.group(root, '背環鎖爪 ' + (i + 1), polar(r1 - rail * 1.02, 0, a), a);
    m.sheet(fixture, '止口三角爪', [[-q * 1.6, h * 0.65], [q * 1.6, h * 0.65],
      [q * 1.18, h * 0.87], [-q * 0.65, h * 0.87], [-q * 1.6, h * 0.77]],
    rail * 0.63, 'dark_metal', [0, 0, -rail * 0.28], q * 0.15);
    m.pin(fixture, '鎖爪六角螺頭', [0, h * 0.705, rail * 0.29],
      [0, h * 0.705, rail * 0.50], q * 0.60, 'steel', 6);
    if (inflated) {
      const key = m.group(root, '環囊根部固定點 ' + (i + 1), [0, 0, 0], a);
      m.sheet(key, '環囊根部連接耳', [[-q * 1.8, h * 0.64], [q * 1.8, h * 0.64],
        [q * 1.25, h * 0.75], [-q * 0.86, h * 0.78]],
      r0 * 0.13, 'bare_alu', [0, 0, r1 - rail * 0.65], lip * 0.056);
    }
  }
  const badgeAngle = tau / count / 2;
  const badge = m.group(root, '背環識別座', polar(r1 - rail * 1.33, h * 0.90, badgeAngle),
    badgeAngle + Math.PI);
  const stamp = Math.min(q * 1.6, h * 0.135);
  m.block(badge, '識別座', [stamp * 2.5, h * 0.18, rail * 0.31],
    [0, 0, rail * 0.045], 'dark_metal', rail * 0.045);
  m.mark(badge, [0, 0, rail * 0.199], stamp);
  return root;
}

export const parts = {
  adpM: (T, d, r0, r1) => adapter(T, d, r0, r1, '折肩環・中徑', 8, 0.61),
  adpS: (T, d, r0, r1) => adapter(T, d, r0, r1, '束徑環・小徑', 6, 0.73),
  truss: (T, d) => truss(T, d, '交肋格節', 1),
  trussL: (T, d) => truss(T, d, '連格長脊', 4),
  plate: (T, d) => platform(T, d, '四軌方盤', 1),
  adpH: (T, d, r0, r1) => adapter(T, d, r0, r1, '展肩環・重型', 12, 0.54),
  node,
  beam: (T, d) => beam(T, d, '穿腹節梁', 3),
  beamL: (T, d) => beam(T, d, '穿腹長梁', 7),
  plateL: (T, d) => platform(T, d, '雙列廣盤', 3),
  chute: (T, d, r0, r1) => chute(T, d, r0, r1, '斜扣傘筒', 5, false),
  chuteL: (T, d, r0, r1) => chute(T, d, r0, r1, '厚肩集傘筒', 8, true),
  drogue: (T, d, r0) => sideChute(T, d, r0, '三槽先導傘匣', true),
  chuteR: (T, d, r0) => sideChute(T, d, r0, '雙窗側掛傘匣', false),
  shield: (T, d, r0, r1) => shield(T, d, r0, r1, false),
  shieldL: (T, d, r0, r1) => shield(T, d, r0, r1, true),
};
