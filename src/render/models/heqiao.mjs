// Heqiao docking hardware. Geometry dimensions and UV distances are in metres.
const turn = 2 * Math.PI;
const finishes = {
  paint_a: [0xd3cfc2, 0.16, 0.5],
  paint_b: [0xc2782e, 0.36, 0.5],
  bare_alu: [0xaeb4b3, 0.76, 0.35],
  steel: [0x929c9f, 0.83, 0.34],
  dark_metal: [0x373d3e, 0.65, 0.46],
  rubber: [0x494741, 0.02, 0.88],
};
const materialSets = new WeakMap();

const designs = {
  dockS: {
    name: '辮徑小型對接口', petals: 3, weave: 48,
    waist: [[0.18, 0.935], [0.28, 0.805], [0.44, 0.805], [0.46, 0.831]],
    ribs: 0,
  },
  dock: {
    name: '衡橋補給對接口', petals: 4, weave: 48,
    waist: [[0.18, 0.958], [0.27, 0.958], [0.34, 0.887], [0.44, 0.887], [0.47, 0.924]],
    ribs: 4,
  },
  dockL: {
    name: '環梁站艙對接口', petals: 6, weave: 56,
    waist: [[0.18, 0.962], [0.26, 0.891], [0.39, 0.891], [0.43, 0.947], [0.47, 0.947]],
    ribs: 8,
  },
};

function workshop(T) {
  if (!materialSets.has(T)) materialSets.set(T, new Map());
  const materials = materialSets.get(T);

  function mesh(parent, name, finish, position, uv, index, normal) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    if (normal) geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    else geometry.computeVertexNormals();
    const object = new T.Mesh(geometry, materials.get(finish));
    object.name = name;
    parent.add(object);
    return object;
  }

  // Each machined surface has its own normal and developed UV island.
  function lathe(parent, name, profile, finish) {
    const sides = 48;
    const position = [], normal = [], uv = [], index = [];
    for (let row = 1; row < profile.length; row++) {
      const [ra, ya] = profile[row - 1];
      const [rb, yb] = profile[row];
      const dr = rb - ra, dy = yb - ya;
      const length = Math.hypot(dr, dy);
      const cone = Math.abs(dr) / length;
      const start = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const angle = i * turn / sides;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        for (const [r, y] of [profile[row - 1], profile[row]]) {
          position.push(r * sin, y, r * cos);
          normal.push(dy / length * sin, -dr / length, dy / length * cos);
          if (dy === 0) uv.push(r * sin, r * cos);
          else if (dr === 0) uv.push(r * angle, y - ya);
          else uv.push(r * Math.sin(angle * cone) / cone,
            (r - ra - 2 * r * Math.sin(angle * cone / 2) ** 2) / cone);
        }
        if (i === sides) continue;
        const a = start + 2 * i;
        if (ra > 0) index.push(a, a + 2, a + 1);
        if (rb > 0) index.push(a + 2, a + 3, a + 1);
      }
    }
    return mesh(parent, name, finish, position, uv, index, normal);
  }

  // A closed loft between horizontal XZ outlines. Planar faces have metre-scale UVs.
  function loft(parent, name, finish, rows) {
    const position = [], uv = [], index = [];
    for (const end of [0, rows.length - 1]) {
      const [y, outline] = rows[end];
      const offset = position.length / 3;
      for (const [x, z] of outline) {
        position.push(x, y, z);
        uv.push(x, z);
      }
      const points = outline.map(([x, z]) => new T.Vector2(x, z));
      for (const [a, b, c] of T.ShapeUtils.triangulateShape(points, [])) {
        if (end === 0) index.push(offset + a, offset + b, offset + c);
        else index.push(offset + a, offset + c, offset + b);
      }
    }
    for (let row = 1; row < rows.length; row++) {
      const [lo, lower] = rows[row - 1];
      const [hi, upper] = rows[row];
      for (let i = 0; i < lower.length; i++) {
        const next = (i + 1) % lower.length;
        const [a, b, c, d] = [lower[i], upper[i], upper[next], lower[next]];
        const start = position.length / 3;
        position.push(a[0], lo, a[1], b[0], hi, b[1], c[0], hi, c[1], d[0], lo, d[1]);
        const dx = d[0] - a[0], dz = d[1] - a[1];
        const span = Math.hypot(dx, dz);
        for (const [x, z, height] of [[...a, lo], [...b, hi], [...c, hi], [...d, lo]]) {
          const across = ((x - a[0]) * dx + (z - a[1]) * dz) / span;
          const inset = ((z - a[1]) * dx - (x - a[0]) * dz) / span;
          uv.push(across, Math.hypot(height - lo, inset));
        }
        index.push(start, start + 1, start + 2, start, start + 2, start + 3);
      }
    }
    return mesh(parent, name, finish, position, uv, index);
  }

  function block(parent, name, finish, outline, lo, hi, bevel) {
    const center = outline.reduce(([cx, cz], [x, z]) =>
      [cx + x / outline.length, cz + z / outline.length], [0, 0]);
    const inset = outline.map(([x, z]) =>
      [center[0] + (x - center[0]) * 0.82, center[1] + (z - center[1]) * 0.82]);
    return loft(parent, name, finish, bevel > 0
      ? [[lo, outline], [hi - bevel, outline], [hi, inset]]
      : [[lo, outline], [hi, outline]]);
  }

  return { mesh, lathe, loft, block };
}

function clock(outline, angle, radius) {
  const sin = Math.sin(angle), cos = Math.cos(angle);
  return outline.map(([x, z]) => [radius * (x * cos + z * sin), radius * (z * cos - x * sin)]);
}

function seal(w, face, h, r, segments) {
  const position = [], normal = [], uv = [], index = [];
  const major = 0.661 * r;
  const width = Math.min(0.023 * r, 0.083 * h);
  const thickness = 0.025 * h;
  const section = 5;
  const picks = segments / 4;

  function point(angle, around) {
    // Crossing diagonal strands swap which one rises above the other at each pick.
    const left = Math.cos(picks * angle + 2 * around);
    const right = Math.cos(picks * angle - 2 * around);
    const over = 0.5 + 0.30 * Math.cos(Math.floor(picks / 2) * angle) * Math.sin(around);
    const relief = 1 + 0.19 * (left * over + right * (1 - over));
    const radius = major + width * Math.cos(around) * relief;
    return [radius * Math.sin(angle), h * -0.101 + thickness * Math.sin(around) * relief,
      radius * Math.cos(angle)];
  }

  const epsilon = 0.0001;
  const arc = [0];
  for (let j = 1; j <= section; j++) {
    const a = (j - 1) * turn / section - Math.PI / 10, b = j * turn / section - Math.PI / 10;
    arc.push(arc[j - 1] + Math.hypot(width * (Math.cos(b) - Math.cos(a)),
      thickness * (Math.sin(b) - Math.sin(a))));
  }
  for (let i = 0; i <= segments; i++) {
    const angle = i * turn / segments;
    for (let j = 0; j <= section; j++) {
      const around = j * turn / section - Math.PI / 10;
      position.push(...point(angle, around));
      const a = point(angle + epsilon, around), b = point(angle - epsilon, around);
      const c = point(angle, around + epsilon), d = point(angle, around - epsilon);
      const [ax, ay, az] = a.map((value, axis) => value - b[axis]);
      const [bx, by, bz] = c.map((value, axis) => value - d[axis]);
      const x = ay * bz - az * by, y = az * bx - ax * bz, z = ax * by - ay * bx;
      const length = Math.hypot(x, y, z);
      normal.push(x / length, y / length, z / length);
      uv.push(major * angle, arc[j]);
      if (i === segments || j === section) continue;
      const v = i * (section + 1) + j, next = v + section + 1;
      index.push(v, next, v + 1, next, next + 1, v + 1);
    }
  }
  w.mesh(face, 'Braided pressure seal', 'rubber', position, uv, index, normal);
}

const octagon = (x, z, halfWidth, halfDepth, cut) => [
  [x - halfWidth + cut, z - halfDepth], [x + halfWidth - cut, z - halfDepth],
  [x + halfWidth, z - halfDepth + cut], [x + halfWidth, z + halfDepth - cut],
  [x + halfWidth - cut, z + halfDepth], [x - halfWidth + cut, z + halfDepth],
  [x - halfWidth, z + halfDepth - cut], [x - halfWidth, z - halfDepth + cut],
];

function hatch(w, face, h, r, design) {
  w.lathe(face, 'Pressure hatch', [
    [0, -0.26 * h], [0.615 * r, -0.26 * h], [0.615 * r, -0.184 * h],
    [0.561 * r, -0.159 * h], [0, -0.159 * h],
  ], 'paint_a');
  const mount = octagon(0, 0.38, 0.115, 0.118, 0.034);
  w.block(face, 'Hatch hinge housing', 'dark_metal', clock(mount, 0, r), -0.17 * h, -0.102 * h, 0.009 * h);
  w.block(face, 'Hatch hinge keeper', 'steel', clock(octagon(0, 0.447, 0.14, 0.026, 0.012), 0, r),
    -0.123 * h, -0.091 * h, 0.006 * h);
  const halfWidth = design.ribs ? 0.28 : 0.21;
  w.block(face, 'Recessed hatch crossbar', 'dark_metal', clock(octagon(0, -0.04, halfWidth, 0.058, 0.025), 0, r),
    -0.168 * h, -0.125 * h, 0.008 * h);
  for (const x of [-0.105, 0.105]) {
    w.block(face, 'Hatch release grip', 'bare_alu', clock(octagon(x, -0.04, 0.071, 0.029, 0.014), 0, r),
      -0.133 * h, -0.096 * h, 0.007 * h);
  }
  if (design.ribs === 8) {
    for (const x of [-0.29, 0.29]) {
      w.block(face, 'Hatch pressure rib', 'bare_alu', clock(octagon(x, -0.015, 0.039, 0.36, 0.016), 0, r),
        -0.17 * h, -0.132 * h, 0.007 * h);
    }
  }
}

function guide(w, face, h, r, angle, pitch) {
  function outline(inner, outer, halfAngle) {
    const corners = [
      [inner, -0.74], [outer - 0.018, -1], [outer, -0.62],
      [outer, 0.62], [outer - 0.018, 1], [inner, 0.74],
    ];
    return corners.reverse().map(([radius, fraction]) => {
      const a = angle + fraction * halfAngle;
      return [r * radius * Math.sin(a), r * radius * Math.cos(a)];
    });
  }
  w.loft(face, 'Guide petal', 'steel', [
    [-0.099 * h, outline(0.758, 0.855, 0.202 * pitch)],
    [-0.058 * h, outline(0.758, 0.855, 0.202 * pitch)],
    [0.027 * h, outline(0.774, 0.831, 0.159 * pitch)],
    [0.044 * h, outline(0.789, 0.821, 0.126 * pitch)],
  ]);
}

function alignmentMark(w, face, h, r, angle) {
  // Two offset, folded bridge spans form the Heqiao registration mark.
  const spans = [
    [[-0.052, 0.874], [-0.028, 0.874], [-0.004, 0.892], [0.034, 0.892],
      [0.034, 0.901], [-0.011, 0.901], [-0.035, 0.883], [-0.052, 0.883]],
    [[-0.010, 0.874], [0.033, 0.874], [0.059, 0.894], [0.048, 0.901],
      [0.027, 0.883], [-0.010, 0.883]],
  ];
  for (const span of spans) {
    w.block(face, 'Copper bridge registration mark', 'paint_b', clock(span, angle, r),
      -0.031 * h, -0.020 * h, 0);
  }
}

function dockingFace(T, w, h, r, design) {
  const face = new T.Group();
  face.name = 'Upper docking interface';
  w.lathe(face, 'Machined docking ring', [
    [0.594 * r, -0.18 * h], [0.972 * r, -0.18 * h], [r, -0.030 * h],
    [0.983 * r, 0], [0.929 * r, 0], [0.907 * r, -0.028 * h], [0.874 * r, -0.028 * h],
    [0.861 * r, -0.082 * h], [0.690 * r, -0.082 * h],
    [0.677 * r, -0.116 * h], [0.594 * r, -0.116 * h], [0.594 * r, -0.18 * h],
  ], 'bare_alu');
  hatch(w, face, h, r, design);
  seal(w, face, h, r, design.weave);

  const pitch = turn / design.petals;
  for (let i = 0; i < design.petals; i++) {
    const angle = pitch * i;
    guide(w, face, h, r, angle, pitch);
    const latch = angle + pitch / 2;
    w.block(face, 'Annular latch cassette', 'dark_metal',
      clock(octagon(0, 0.721, 0.066, 0.030, 0.013), latch, r),
      -0.092 * h, -0.056 * h, 0.007 * h);
    w.block(face, 'Annular capture tooth', 'steel',
      clock(octagon(0, 0.708, 0.050, 0.019, 0.009), latch, r),
      -0.063 * h, -0.025 * h, 0.008 * h);
    if (i === 0 || i === Math.floor(design.petals / 2)) alignmentMark(w, face, h, r, angle);
    else {
      const tick = [[-0.027, 0.879], [0.019, 0.879], [0.027, 0.898], [-0.019, 0.898]];
      w.block(face, 'Copper index tick', 'paint_b', clock(tick, angle, r), -0.033 * h, -0.021 * h, 0);
    }
  }
  return face;
}

function hull(w, root, h, r, design) {
  const stations = [[0.135, 0.963], ...design.waist];
  const outer = [...stations, ...stations.slice().reverse().map(([y, radius]) => [1 - y, radius])];
  const profile = [[0.60 * r, 0.135 * h], ...outer.map(([y, radius]) => [r * radius, h * y]),
    [0.60 * r, 0.865 * h], [0.60 * r, 0.135 * h]];
  w.lathe(root, 'Bevelled pressure housing', profile, 'paint_a');

  for (let i = 0; i < design.ribs; i++) {
    const angle = turn * (i + 0.5) / design.ribs;
    const halfWidth = design.ribs === 8 ? 0.061 : 0.103;
    const outline = clock(octagon(0, 0.922, halfWidth, 0.051, 0.017), angle, r);
    const end = clock(octagon(0, 0.921, halfWidth * 0.82, 0.040, 0.014), angle, r);
    w.loft(root, 'Waist load bridge', 'dark_metal', [[0.26 * h, end], [0.50 * h, outline], [0.74 * h, end]]);
    if (design.ribs === 4) {
      const cover = clock(octagon(0, 0.953, halfWidth * 0.7, 0.031, 0.013), angle, r);
      const tip = clock(octagon(0, 0.950, halfWidth * 0.59, 0.024, 0.011), angle, r);
      w.loft(root, 'Waist load bridge cladding', 'paint_a', [[0.32 * h, tip], [0.50 * h, cover], [0.68 * h, tip]]);
    }
  }
}

function port(T, { h }, r0, r1, design) {
  const root = new T.Group();
  root.name = design.name;
  // Both interfaces have the same aperture, even when supplied unequal end radii.
  const r = Math.min(r0, r1);
  const w = workshop(T);
  hull(w, root, h, r, design);
  const upper = dockingFace(T, w, h, r, design);
  const lower = upper.clone();
  upper.position.y = h;
  lower.name = 'Lower docking interface';
  lower.rotation.x = Math.PI;
  root.add(lower, upper);
  return root;
}

export const parts = {
  dockS: (T, d, r0, r1) => port(T, d, r0, r1, designs.dockS),
  dock: (T, d, r0, r1) => port(T, d, r0, r1, designs.dock),
  dockL: (T, d, r0, r1) => port(T, d, r0, r1, designs.dockL),
};
