// Fengling instruments. All geometry and UVs are built in metres.
const materialsByThree = new WeakMap();
const finishes = {
  paint_a: [0xdad6ca, 0.16, 0.55], paint_b: [0x8a4f6d, 0.22, 0.55],
  bare_alu: [0x9da1a0, 0.78, 0.37], dark_metal: [0x39383c, 0.67, 0.45],
  carbon: [0x34343a, 0.28, 0.62], fabric: [0xa7a199, 0.04, 0.88],
  foil_silver: [0xc1bbb0, 0.66, 0.53], rubber: [0x2c282d, 0.02, 0.87],
  cable: [0x464047, 0.06, 0.79], glass: [0x534955, 0.34, 0.28],
};

function instrument(T, d, r0, r1, name) {
  if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
  const materials = materialsByThree.get(T);
  const root = new T.Group();
  root.name = name;

  const upright = !d.side || d.bottomMount;
  const depth = d.depth ?? 2 * Math.max(r0, r1);
  const base = upright ? Math.min(d.h * 0.05, r0 * 0.16) : 0;
  const radiusAt = (v) => r0 + (r1 - r0) * v;
  const y = (v) => base + v * (d.h - base);
  const z = (v) => (v - (upright ? 0.5 : 0)) * depth;
  const point = ([u, v, w]) => [u * radiusAt(v), y(v), z(w)];

  function mesh(parent, label, geometry, finish) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = label;
    parent.add(node);
    return node;
  }

  // A skinned stack of XY outlines, with a separate metric chart for each facet.
  // Open rims turn over into a real cavity instead of painting a hole on a cap.
  function skin(parent, label, loops, finish, open = false) {
    const positions = [], uvs = [];
    function face(vertices, triangles = [[0, 1, 2], [0, 2, 3]]) {
      const tangent = vertices[1].clone().sub(vertices[0]).normalize();
      const across = vertices[2].clone().sub(vertices[0]);
      across.addScaledVector(tangent, -across.dot(tangent)).normalize();
      for (const triangle of triangles) {
        for (const i of triangle) {
          const delta = vertices[i].clone().sub(vertices[0]);
          positions.push(...vertices[i].toArray());
          uvs.push(delta.dot(tangent), delta.dot(across));
        }
      }
    }

    for (let layer = 1; layer < loops.length; layer++) {
      const back = loops[layer - 1], front = loops[layer];
      for (let i = 0; i < back.length; i++) {
        const next = (i + 1) % back.length;
        face([back[i], back[next], front[next], front[i]]);
      }
    }
    if (!open) {
      for (const loop of [[...loops[0]].reverse(), loops.at(-1)]) {
        const outline = loop.map(({ x, y }) => new T.Vector2(x, y));
        const triangles = T.ShapeUtils.triangulateShape(outline, []);
        if (T.ShapeUtils.isClockWise(outline)) triangles.forEach((triangle) => triangle.reverse());
        // Cap charts stay in the XY plane, including outlines with clipped corners.
        for (const triangle of triangles) {
          for (const i of triangle) {
            positions.push(...loop[i].toArray());
            uvs.push(loop[i].x, loop[i].y);
          }
        }
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return mesh(parent, label, geometry, finish);
  }

  function loopsFor(outline, sections) {
    const xy = outline.map(([u, v]) => [u * radiusAt(v), y(v)]);
    if (T.ShapeUtils.isClockWise(xy.map(([a, b]) => new T.Vector2(a, b)))) xy.reverse();
    const center = xy.reduce(([a, b], [x, y]) => [a + x / xy.length, b + y / xy.length], [0, 0]);
    return sections.map(([w, scale]) => xy.map(([x, y]) => new T.Vector3(
      center[0] + (x - center[0]) * scale, center[1] + (y - center[1]) * scale, z(w),
    )));
  }

  function panel(label, outline, from, to, bevel, finish, parent = root) {
    const step = Math.min((to - from) * 0.24, 0.018);
    const sections = bevel
      ? [[from, 1 - bevel], [from + step, 1], [to - step, 1], [to, 1 - bevel]]
      : [[from, 1], [to, 1]];
    return skin(parent, label, loopsFor(outline, sections), finish);
  }

  function rim(label, outline, sections) {
    return skin(root, label, loopsFor(outline, sections), 'paint_b', true);
  }

  function pin(label, start, end, radius, finish, sides = 48, tip = radius) {
    const a = new T.Vector3(...start);
    const axis = new T.Vector3(...end).sub(a);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const { position, uv } = geometry.attributes;
    const stride = sides + 1;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * stride) {
        const rowRadius = i < stride ? tip : radius;
        const perimeter = 2 * sides * rowRadius * Math.sin(Math.PI / sides);
        uv.setXY(i, uv.getX(i) * perimeter, uv.getY(i) * Math.hypot(length, radius - tip));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const node = mesh(root, label, geometry, finish);
    node.position.copy(a.addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
  }

  function bolt(u, v, face) {
    pin('Captive hex fastener', point([u, v, face - 0.016]), point([u, v, face + 0.009]),
      Math.min(radiusAt(v) * 0.06, 0.005), 'bare_alu', 6);
  }

  function loom(label, points) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...point(p))));
    const wire = Math.min(r0 * 0.045, depth * 0.012);
    const geometry = new T.TubeGeometry(curve, 8, wire, 8, false);
    const uv = geometry.attributes.uv;
    const length = curve.getLength();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 16 * wire * Math.sin(Math.PI / 8));
    }
    mesh(root, label, geometry, 'cable');
  }

  function mark(u, v, width, height, face) {
    const badge = new T.Group();
    badge.name = '風鈴・懸弦印';
    root.add(badge);
    const strokes = [
      [[-0.53, 0.23], [0.06, 0.49], [0.53, 0.18], [0.42, 0.05], [0.05, 0.30], [-0.45, 0.09]],
      [[-0.10, 0.24], [0.04, 0.29], [0.04, -0.12], [-0.10, -0.20]],
      [[-0.22, -0.34], [-0.02, -0.23], [0.17, -0.37], [-0.03, -0.51]],
    ];
    strokes.forEach((outline, i) => panel(`Raised maker stroke ${i + 1}`,
      outline.map(([x, y]) => [u + x * width, v + y * height]), face - 0.003, face + 0.007,
      0, 'paint_b', badge));
  }

  function blanket(u, lo, hi, half, back, front, stitchCount) {
    const span = hi - lo;
    panel('Clipped thermal sleeve', clipped(u, lo, hi, half, 0.19), back, front, 0.13, 'fabric');
    for (const sign of [-1, 1]) {
      const x = u + sign * half * 0.72;
      const strip = half * 0.11;
      panel('Folded blanket seam', clipped(x, lo + span * 0.12, hi - span * 0.12, strip, 0.24),
        front - 0.005, front + 0.005, 0, 'rubber');
      for (let i = 0; i < stitchCount; i++) {
        const v = lo + span * (0.17 + (i + 0.5) * 0.66 / stitchCount);
        const s = span * 0.14 / stitchCount;
        panel('Raised diagonal lock stitch', [
          [x - strip, v - s], [x + strip, v], [x + strip, v + s], [x - strip, v],
        ], front + 0.003, front + 0.010, 0, 'foil_silver');
      }
    }
  }

  if (upright) {
    pin('Centered bottom mounting flange', [0, 0, 0], [0, base * 0.69, 0], r0, 'bare_alu');
    pin('Tapered mounting neck', [0, base * 0.67, 0], [0, base * 1.13, 0], r0 * 0.98,
      'dark_metal', 48, r0 * 0.84);
  }
  return { root, point, panel, rim, pin, bolt, loom, mark, blanket };
}

function clipped(cx, lo, hi, half, cut) {
  const x = half * cut, y = (hi - lo) * cut;
  return [
    [cx - half + x, lo], [cx + half - x, lo], [cx + half, lo + y], [cx + half, hi - y],
    [cx + half - x, hi], [cx - half + x, hi], [cx - half, hi - y], [cx - half, lo + y],
  ];
}

function magnetometer(T, d, r0, r1) {
  const s = instrument(T, d, r0, r1, '弦隙・離體磁力伸桿');
  const { point, panel, pin, bolt, loom, mark, blanket } = s;
  const shaft = Math.min(r0, r1, d.depth ?? 2 * r0);
  panel('Hull shoe', clipped(0, 0, 0.185, 1, 0.22), 0, 0.57, 0.10, 'bare_alu');
  panel('Launch restraint cassette', clipped(0, 0.018, 0.161, 0.77, 0.18), 0.50, 0.84, 0.12, 'paint_a');
  mark(0, 0.063, 0.78, 0.038, 0.84);
  for (const u of [-0.52, 0.52]) bolt(u, 0.126, 0.84);
  pin('Drawn carbon boom', point([0, 0.133, 0.65]), point([0, 0.819, 0.65]), shaft * 0.34, 'carbon');
  pin('Lower boom socket', point([0, 0.148, 0.65]), point([0, 0.206, 0.65]), shaft * 0.52,
    'dark_metal', 48, shaft * 0.43);
  pin('Rose ferrule', point([0, 0.772, 0.65]), point([0, 0.822, 0.65]), shaft * 0.45,
    'paint_b', 48, shaft * 0.52);
  blanket(0, 0.213, 0.403, 0.39, 0.58, 0.75, 6);
  panel('Harness capture strap', clipped(0, 0.414, 0.427, 0.45, 0.18), 0.55, 0.77, 0.10, 'dark_metal');
  loom('Boom harness through sleeve and strap', [[0.34, 0.147, 0.65], [0.40, 0.225, 0.70],
    [0.41, 0.423, 0.67], [0.34, 0.765, 0.66], [0.22, 0.807, 0.65]]);

  for (const sign of [-1, 1]) {
    const prong = [[0.12, 0.805], [0.41, 0.804], [0.83, 0.868], [0.90, 0.932],
      [0.63, 0.951], [0.54, 0.882]].map(([u, v]) => [sign * u, v]);
    panel('Tapered nonmagnetic suspension prong', prong, 0.53, 0.78, 0.12, 'paint_a');
    panel('Head isolator', clipped(sign * 0.49, 0.906, 0.943, 0.25, 0.24), 0.55, 0.77, 0.15, 'rubber');
  }
  panel('Suspended ceramic sensing head', clipped(0, 0.898, 0.992, 0.46, 0.19), 0.44, 0.92, 0.14, 'paint_a');
  const edge = clipped(0, 0.909, 1, 0.53, 0.21);
  s.rim('Rose sensing head rim', edge, [[0.85, 1], [0.982, 1], [1, 0.92], [1, 0.74],
    [0.928, 0.69], [0.854, 0.69], [0.85, 1]]);
  panel('Recessed magnetic sensing face', clipped(0, 0.912, 0.995, 0.43, 0.21), 0.909, 0.951, 0.10, 'glass');
  return s.root;
}

function dustCollector(T, d, r0, r1) {
  const s = instrument(T, d, r0, r1, '砂弦・斜口塵埃收集器');
  const { panel, bolt, loom, mark, blanket, rim } = s;
  panel('Flat-backed hull cradle', clipped(0, 0, 0.77, 0.84, 0.17), 0, 0.28, 0.07, 'bare_alu');
  panel('Collector signal housing', clipped(-0.07, 0.035, 0.74, 0.74, 0.15), 0.20, 0.54, 0.11, 'paint_a');
  for (const u of [-0.65, 0.65]) bolt(u, 0.17, 0.53);
  blanket(-0.16, 0.055, 0.218, 0.41, 0.49, 0.59, 5);
  panel('Identification shoulder', clipped(0.52, 0.073, 0.27, 0.22, 0.23), 0.50, 0.615, 0.12, 'paint_a');
  mark(0.52, 0.172, 0.33, 0.13, 0.615);
  loom('Collector head pigtail', [[-0.67, 0.28, 0.47], [-0.77, 0.31, 0.53],
    [-0.81, 0.43, 0.64], [-0.73, 0.46, 0.70]]);

  const mouth = [[-0.76, 0.29], [0.49, 0.275], [0.91, 0.46], [1, 0.73],
    [0.74, 0.932], [0.18, 1], [-0.28, 1], [-0.87, 0.83], [-1, 0.55]];
  panel('Drawn collector well', mouth, 0.39, 0.71, 0.13, 'dark_metal');
  rim('Rose rolled intake rim', mouth, [[0.62, 0.91], [0.80, 1], [0.971, 1], [1, 0.94],
    [1, 0.81], [0.949, 0.78], [0.705, 0.66], [0.664, 0.66], [0.62, 0.91]]);
  const target = [[-0.49, 0.407], [0.36, 0.395], [0.63, 0.55], [0.66, 0.70],
    [0.45, 0.837], [0.03, 0.89], [-0.22, 0.87], [-0.57, 0.75], [-0.68, 0.59]];
  panel('Recessed impact foil', target, 0.703, 0.731, 0.05, 'foil_silver');
  for (let i = 0; i < 5; i++) {
    const u = (i - 2) * 0.20;
    panel('Impact foil isolation trace', [[u - 0.012, 0.474 + i * 0.012], [u + 0.012, 0.474 + i * 0.012],
      [u + 0.059, 0.806 - Math.abs(i - 2) * 0.026], [u + 0.035, 0.806 - Math.abs(i - 2) * 0.026]],
    0.728, 0.736, 0, 'dark_metal');
  }
  return s.root;
}

function iceRadar(T, d, r0, r1) {
  const s = instrument(T, d, r0, r1, '霜柵・雙窗探冰雷達');
  const { panel, rim, bolt, loom, mark, blanket } = s;
  panel('Radar mounting keel', clipped(0, 0, 0.94, 0.62, 0.13), 0, 0.45, 0.08, 'bare_alu');
  panel('Stepped radar electronics case', clipped(0, 0.025, 0.915, 0.80, 0.16), 0.30, 0.59, 0.10, 'paint_a');
  blanket(0, 0.027, 0.207, 0.45, 0.56, 0.645, 6);
  for (const sign of [-1, 1]) {
    panel('Folded head support', clipped(sign * 0.65, 0.168, 0.869, 0.17, 0.16), 0.40, 0.79, 0.12, 'dark_metal');
    bolt(sign * 0.58, 0.126, 0.59);
  }
  loom('Radar feed dogleg', [[0.71, 0.12, 0.48], [0.76, 0.15, 0.54],
    [0.79, 0.23, 0.65], [0.70, 0.29, 0.70]]);

  const shield = [[-0.69, 0.182], [0.69, 0.182], [0.96, 0.36], [1, 0.73],
    [0.84, 0.91], [0.45, 1], [-0.45, 1], [-0.84, 0.91], [-1, 0.73], [-0.96, 0.36]];
  panel('Faceted antenna backing shield', shield, 0.48, 0.83, 0.085, 'paint_a');
  rim('Rose perimeter bumper', shield, [[0.77, 0.97], [0.83, 1], [0.979, 1], [1, 0.945],
    [1, 0.82], [0.951, 0.78], [0.821, 0.78], [0.77, 0.97]]);
  panel('Recessed dielectric bed', shield, 0.819, 0.893, 0.14, 'dark_metal');
  for (const sign of [-1, 1]) {
    const pane = [[0.098, 0.320], [0.49, 0.326], [0.70, 0.426], [0.746, 0.70],
      [0.56, 0.822], [0.14, 0.878], [0.082, 0.809]].map(([u, v]) => [sign * u, v]);
    panel('Inset ceramic antenna pane', pane, 0.883, 0.958, 0.10, 'paint_a');
    for (let i = 0; i < 3; i++) {
      const v = 0.48 + 0.10 * i;
      const lane = [[0.20, v], [0.62, v + 0.032], [0.62, v + 0.048], [0.20, v + 0.015]];
      panel('Embedded radar pane conductor', lane.map(([u, y]) => [sign * u, y]),
        0.956, 0.963, 0, 'foil_silver');
    }
  }
  panel('Antenna isolation spine', clipped(0, 0.332, 0.892, 0.091, 0.14), 0.877, 0.974, 0.15, 'bare_alu');
  mark(0, 0.676, 0.13, 0.105, 0.974);
  return s.root;
}

export const parts = { mag: magnetometer, dust: dustCollector, gpr: iceRadar };
