// Yinxing satellite buses. Geometry and UVs are in metres.
const turn = 2 * Math.PI;
const palettes = new WeakMap();
const finishes = {
  paint_a: [0xc6c3b4, 0.26, 0.50], paint_b: [0xb08a2e, 0.32, 0.50],
  bare_alu: [0xa4abb0, 0.78, 0.36], steel: [0x818d91, 0.80, 0.32],
  dark_metal: [0x353d40, 0.68, 0.46], foil_silver: [0xb5b4aa, 0.64, 0.58],
  heat_metal: [0x695e53, 0.73, 0.42], cable: [0x363938, 0.10, 0.76],
};

const inset = (outline, scale) => outline.map(([x, y]) => [x * scale, y * scale]);

function clipped(x, y, cutX, cutY = cutX) {
  return [
    [-x + cutX, -y], [x - cutX, -y], [x, -y + cutY], [x, y - cutY],
    [x - cutX, y], [-x + cutX, y], [-x, y - cutY], [-x, -y + cutY],
  ];
}

function rectangle(x, y) {
  return [[-x, -y], [x, -y], [x, y], [-x, y]];
}

// The straight edges hit the box envelope and the clipped vertices hit the mating radius.
function interfaceOutline(x, z, radius) {
  return clipped(x, z, x - Math.sqrt(radius ** 2 - z ** 2), z - Math.sqrt(radius ** 2 - x ** 2));
}

class Shop {
  constructor(T, name) {
    this.T = T;
    this.root = new T.Group();
    this.root.name = name;
    if (!palettes.has(T)) palettes.set(T, new Map());
    this.materials = palettes.get(T);
  }

  group(parent, name, x = 0, y = 0, z = 0) {
    const group = new this.T.Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  mesh(parent, name, geometry, finish) {
    const { T, materials } = this;
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const mesh = new T.Mesh(geometry, materials.get(finish));
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }

  // Rows are counterclockwise outlines in parallel XY planes. Each machined face
  // has its own normal and a planar UV basis measured along the actual surface.
  loft(parent, name, rows, finish) {
    const { T } = this;
    const positions = [], uvs = [];
    function face(points, triangles) {
      const u = points[1].clone().sub(points[0]).normalize();
      const n = u.clone().cross(points[2].clone().sub(points[0])).normalize();
      const v = n.cross(u);
      for (const i of triangles) {
        const point = points[i];
        positions.push(point.x, point.y, point.z);
        const relative = point.clone().sub(points[0]);
        uvs.push(relative.dot(u), relative.dot(v));
      }
    }
    const rings = rows.map(([level, outline]) => outline.map(([x, y]) => new T.Vector3(x, y, level)));
    for (let layer = 1; layer < rings.length; layer++) {
      const lower = rings[layer - 1], upper = rings[layer];
      for (let i = 0; i < lower.length; i++) {
        const next = (i + 1) % lower.length;
        face([lower[i], lower[next], upper[next], upper[i]], [0, 1, 2, 0, 2, 3]);
      }
    }
    for (const end of [0, rings.length - 1]) {
      const ring = rings[end];
      const triangles = T.ShapeUtils.triangulateShape(ring.map(({ x, y }) => new T.Vector2(x, y)), []);
      face(ring, end === 0 ? triangles.flat().reverse() : triangles.flat());
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return this.mesh(parent, name, geometry, finish);
  }

  slab(parent, name, outline, back, front, finish, bevel = 0) {
    const rows = bevel ? [
      [back, inset(outline, 0.94)], [back + bevel, outline],
      [front - bevel, outline], [front, inset(outline, 0.94)],
    ] : [[back, outline], [front, outline]];
    return this.loft(parent, name, rows, finish);
  }

  block(parent, name, x, y, width, height, back, front, finish) {
    const node = this.slab(parent, name, rectangle(width / 2, height / 2), back, front, finish,
      Math.min(width, height, front - back) * 0.18);
    node.position.set(x, y, 0);
    return node;
  }

  pin(parent, name, radius, length, finish, sides = 48) {
    const { T } = this;
    const geometry = new T.CylinderGeometry(radius, radius, length, sides);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) uv.setXY(i, uv.getX(i) * turn * radius, uv.getY(i) * length);
      else uv.setXY(i, position.getX(i), position.getZ(i));
    }
    return this.mesh(parent, name, geometry, finish);
  }

  pipe(parent, name, points, radius, finish, segments, sides = 8) {
    const { T } = this;
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const geometry = new T.TubeGeometry(path, segments, radius, sides);
    const { uv } = geometry.attributes;
    const length = path.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * turn * radius);
    return this.mesh(parent, name, geometry, finish);
  }

  bolt(parent, x, y, z, size) {
    const bolt = this.pin(parent, 'Captive hex fastener', size, size * 0.60, 'steel', 6);
    bolt.rotation.x = Math.PI / 2;
    bolt.position.set(x, y, z);
  }
}

function badge(s, { node, w, gap }, h) {
  const mark = s.group(node, '銀杏・裂葉角標', 0.64 * w, 0.808 * h, 0.17 * gap);
  const size = Math.min(0.59 * w, 0.18 * h);
  const stamp = (name, points, z, thickness, finish) =>
    s.slab(mark, name, inset(points, size), z, z + thickness, finish);
  const tab = [
    [-0.52, -0.29], [0.28, -0.29], [0.50, -0.06], [0.50, 0.35], [-0.52, 0.35],
  ];
  stamp('Riveted identification shoe', inset(tab, 1.09), -0.20 * gap, 0.193 * gap, 'bare_alu');
  stamp('Ochre clipped corner tab', tab, -0.025 * gap, 0.15 * gap, 'paint_b');
  // Two angular leaf lobes flank a split above a single folded petiole.
  stamp('Split-leaf inlay', [
    [-0.21, 0.24], [-0.07, 0.13], [0.01, 0.19], [0.30, 0.24], [0.24, 0.04],
    [0.09, -0.06], [0.03, -0.20], [-0.045, -0.20], [-0.01, -0.06], [-0.25, 0.035],
  ].reverse(), 0.124 * gap, 0.032 * gap, 'dark_metal');
}

function separationSeat(s, { node, w, gap }, h, offset) {
  const radius = Math.min(w * 0.26, gap * 0.55, h * 0.052);
  const spring = s.group(node, 'Exposed separation spring seat', offset * w, 0, -0.20 * gap);
  for (const y of [0.074, 0.193]) {
    s.pin(spring, 'Counterbored spring cup', radius, h * 0.025, 'bare_alu').position.y = y * h;
  }
  s.pin(spring, 'Hex-keyed spring guide', radius * 0.38, h * 0.117, 'dark_metal', 6).position.y = h * 0.133;
  const points = Array.from({ length: 33 }, (_, i) => {
    const phase = i / 32;
    return [radius * 0.70 * Math.sin(phase * 3 * turn), h * (0.083 + 0.10 * phase),
      radius * 0.70 * Math.cos(phase * 3 * turn)];
  });
  s.pipe(spring, 'Wound ejection spring', points, radius * 0.14, 'steel', 32, 6);
}

function chassis(T, { h, box }, r0, r1, name, core, seam) {
  const s = new Shop(T, name);
  const [x, z] = box;
  const size = Math.min(x, z);
  const lower = interfaceOutline(x, z, r0);
  const upper = interfaceOutline(x, z, r1);
  const skin = inset(clipped(x, z, 0.24 * size), core);
  function deck(name, rows, material) {
    // Positive local extrusion becomes +Y, with the centre of the lower deck at world zero.
    s.loft(s.root, name, rows.map(([v, outline]) => [v * h, outline]), material).rotation.x = -Math.PI / 2;
  }
  deck('Lower separation datum plate', [
    [0, lower], [0.045, lower], [0.072, inset(lower, 0.94)], [0.084, inset(lower, 0.94)],
  ], 'bare_alu');
  deck('Machined payload datum plate', [
    [0.922, inset(upper, 0.93)], [0.952, inset(upper, 0.93)], [0.972, upper], [1, upper],
  ], 'bare_alu');
  deck('Honeycomb aluminium lower shear box', [[0.184, skin], [seam - 0.008, skin]], 'paint_a');
  deck('Dark bonded panel joint', [[seam - 0.010, inset(skin, 0.992)], [seam + 0.010, inset(skin, 0.992)]], 'dark_metal');
  deck('Honeycomb aluminium upper shear box', [[seam + 0.008, skin], [0.928, skin]], 'paint_a');

  const faces = [];
  for (let i = 0; i < 4; i++) {
    const angle = i * turn / 4;
    const alongZ = i % 2 === 0;
    const extent = alongZ ? z : x;
    const w = ((alongZ ? x : z) - 0.24 * size) * core;
    const gap = extent * (1 - core);
    const node = s.group(s.root, `Quadrant ${i + 1} service face`,
      core * extent * Math.sin(angle), 0, core * extent * Math.cos(angle));
    node.rotation.y = angle;
    const face = { node, w, gap };
    faces.push(face);
    separationSeat(s, face, h, i % 2 ? 0.32 : -0.32);

    const a = skin[1 + i * 2], b = skin[(2 + i * 2) % skin.length];
    const rail = s.group(s.root, `Exposed corner load post ${i + 1}`, (a[0] + b[0]) / 2, 0, (a[1] + b[1]) / 2);
    rail.rotation.y = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const railWidth = Math.min(size * 0.14, Math.hypot(b[0] - a[0], b[1] - a[1]) * 0.62);
    const wall = size * 0.028;
    s.slab(rail, 'Tapered load post extrusion', [
      [-railWidth * 0.38, h * 0.063], [railWidth * 0.38, h * 0.063], [railWidth / 2, h * 0.19],
      [railWidth / 2, h * 0.87], [railWidth * 0.32, h * 0.942], [-railWidth * 0.32, h * 0.942],
      [-railWidth / 2, h * 0.87], [-railWidth / 2, h * 0.19],
    ], -2 * wall, wall, 'bare_alu', wall * 0.32);
    s.block(rail, 'Dark keyed post spine', 0, h * 0.53, railWidth * 0.42, h * 0.61, wall * 0.85, wall * 1.58, 'dark_metal');
    for (const y of [0.143, 0.882]) s.bolt(rail, 0, h * y, wall * 1.10, railWidth * 0.20);
  }
  badge(s, faces[0], h);
  return { s, faces, h };
}

function cover(s, { node, w, gap }, name, h, center, height, finish = 'foil_silver') {
  const x = 0.89 * w, y = height * h / 2;
  const bezel = s.slab(node, name, clipped(x, y, Math.min(x, y) * 0.20),
    -0.04 * gap, 0.21 * gap, 'dark_metal', 0.04 * gap);
  bezel.position.y = center * h;
  const panel = s.slab(node, 'Clamped honeycomb face sheet', clipped(x * 0.93, y * 0.91, Math.min(x, y) * 0.17),
    0.18 * gap, 0.31 * gap, finish, 0.025 * gap);
  panel.position.y = bezel.position.y;
  for (const sign of [-1, 1]) {
    s.block(node, 'Folded edge doubler', sign * x * 0.89, bezel.position.y, x * 0.095, y * 1.41,
      0.28 * gap, 0.42 * gap, 'bare_alu');
    for (const end of [-1, 1]) {
      s.bolt(node, sign * x * 0.89, bezel.position.y + end * y * 0.58, 0.43 * gap, x * 0.035);
    }
  }
}

function connectors(s, { node, w, gap }, h, y, count) {
  s.block(node, 'Keyed electrical bulkhead', 0, h * y, w * 1.22, h * 0.108, -0.03 * gap, 0.59 * gap, 'bare_alu');
  for (let i = 0; i < count; i++) {
    const x = ((i + 0.5) / count - 0.5) * w * 1.06;
    s.block(node, 'Dark connector insert', x, h * y, w * 0.66 / count, h * 0.047, 0.56 * gap, 0.67 * gap, 'dark_metal');
    for (const key of [-1, 1]) {
      s.block(node, 'Recessed connector key', x + key * 0.18 * w / count, h * y, w * 0.11 / count,
        h * 0.014, 0.665 * gap, 0.687 * gap, 'steel');
    }
  }
}

function busS(T, d, r0, r1) {
  const { s, faces, h } = chassis(T, d, r0, r1, '折籽・電控衛星平台', 0.865, 0.673);
  const front = faces[0];
  cover(s, front, 'Avionics cassette surround', h, 0.447, 0.39);
  connectors(s, front, h, 0.476, 3);
  const { node, w, gap } = front;
  s.block(node, 'Battery cassette extraction lip', 0, 0.334 * h, 0.96 * w, 0.043 * h, 0.29 * gap, 0.84 * gap, 'bare_alu');
  for (const face of faces.slice(1)) cover(s, face, 'Removable equipment bay cover', h, 0.481, 0.50, 'paint_a');
  for (const face of [faces[1], faces[3]]) connectors(s, face, h, 0.545, 2);
  return s.root;
}

function propulsionBay(s, { node, w, gap }, h) {
  s.block(node, 'Propellant service manifold', 0, 0.413 * h, 1.52 * w, 0.115 * h, -0.09 * gap, 0.65 * gap, 'dark_metal');
  const length = 0.36 * gap;
  const radius = Math.min(w * 0.15, gap * 0.34);
  const circle = (r) => Array.from({ length: 48 }, (_, i) => [r * Math.cos(i * turn / 48), r * Math.sin(i * turn / 48)]);
  for (const sign of [-1, 1]) {
    const outlet = s.group(node, 'Cant-mounted impulse outlet', sign * w * 0.53, h * 0.414, gap * 0.54);
    outlet.rotation.y = sign * 0.32;
    // Outer bell and inward-facing liner share a thin lip. The rear disk closes the chamber.
    s.loft(outlet, 'Thin-wall impulse nozzle and recessed chamber', [
      [-0.10 * length, circle(radius * 0.60)], [0.16 * length, circle(radius * 0.63)],
      [0.66 * length, circle(radius * 0.83)], [length, circle(radius)],
      [length, circle(radius * 0.87)], [0.65 * length, circle(radius * 0.64)],
      [0.17 * length, circle(radius * 0.48)],
    ], 'heat_metal');
    s.block(node, 'Feed valve service housing', sign * 0.52 * w, 0.681 * h, 0.35 * w, 0.106 * h,
      -0.035 * gap, 0.51 * gap, 'bare_alu');
    const from = sign * 0.54 * w, to = sign * 0.43 * w;
    s.pipe(node, 'Formed stainless manifold feed', [
      [from, 0.682 * h, 0.44 * gap], [from, 0.607 * h, 0.60 * gap],
      [to, 0.554 * h, 0.68 * gap], [to, 0.447 * h, 0.59 * gap],
    ], radius * 0.26, 'steel', 20);
  }
}

function busL(T, d, r0, r1) {
  const { s, faces, h } = chassis(T, d, r0, r1, '雙江・推進衛星平台', 0.83, 0.749);
  propulsionBay(s, faces[0], h);
  cover(s, faces[2], 'Full-height insulated tank service bay', h, 0.466, 0.50);
  connectors(s, faces[2], h, 0.816, 3);
  for (const face of [faces[1], faces[3]]) {
    cover(s, face, 'Raised thermal spreader', h, 0.507, 0.59, 'bare_alu');
    const { node, w, gap } = face;
    for (let i = -2; i <= 2; i++) {
      const fin = s.slab(node, 'Taper-ended radiator fin', clipped(0.042 * w, 0.264 * h, 0.020 * w, 0.026 * h),
        0.27 * gap, (0.90 - Math.abs(i) * 0.08) * gap, 'dark_metal', 0.032 * gap);
      fin.position.set(i * 0.28 * w, 0.506 * h, 0);
    }
  }
  return s.root;
}

function busN(T, d, r0, r1) {
  const { s, faces, h } = chassis(T, d, r0, r1, '窄匣・掌上衛星', 0.79, 0.612);
  cover(s, faces[0], 'Offset flight-board cover', h, 0.444, 0.335, 'paint_a');
  connectors(s, faces[0], h, 0.447, 1);
  cover(s, faces[2], 'Foil-backed access lid', h, 0.508, 0.54);
  for (const { node, w, gap } of [faces[1], faces[3]]) {
    for (const sign of [-1, 1]) {
      const guide = s.slab(node, 'Long tapered deployer shoe', [
        [-0.122 * w, 0.144 * h], [0.098 * w, 0.144 * h], [0.144 * w, 0.225 * h],
        [0.144 * w, 0.814 * h], [0.079 * w, 0.876 * h], [-0.144 * w, 0.876 * h],
      ], -0.033 * gap, 0.89 * gap, 'bare_alu', gap * 0.076);
      guide.position.x = sign * w * 0.66;
      for (const y of [0.285, 0.772]) s.bolt(node, guide.position.x, y * h, 0.90 * gap, w * 0.069);
    }
    s.block(node, 'Recessed harness channel', 0, 0.52 * h, 0.55 * w, 0.56 * h, -0.03 * gap, 0.31 * gap, 'dark_metal');
    s.block(node, 'Spring-contact terminal', 0, 0.716 * h, 0.41 * w, 0.104 * h, 0.30 * gap, 0.49 * gap, 'steel');
    s.block(node, 'Insulated harness retainer', 0, 0.373 * h, 0.41 * w, 0.058 * h, 0.30 * gap, 0.45 * gap, 'paint_a');
    s.pipe(node, 'Strapped flight harness', [
      [0.05 * w, 0.72 * h, 0.44 * gap], [0.10 * w, 0.61 * h, 0.45 * gap],
      [-0.11 * w, 0.49 * h, 0.40 * gap], [-0.04 * w, 0.37 * h, 0.41 * gap],
      [-0.04 * w, 0.255 * h, 0.29 * gap],
    ], 0.061 * w, 'cable', 16, 6);
  }
  return s.root;
}

export const parts = { busS, busL, busN };
