// Lanting crew hardware. Builders use metres and receive their Three.js namespace.
const turn = 2 * Math.PI;
const materialsByNamespace = new WeakMap();
const finishes = {
  paint_a: [0xe2e0da, 0.18, 0.55], paint_b: [0x7c8a86, 0.25, 0.55],
  bare_alu: [0xadb1ad, 0.76, 0.34], steel: [0x848d90, 0.8, 0.32],
  heat_metal: [0x6e625b, 0.68, 0.44], dark_metal: [0x343c3d, 0.63, 0.46],
  fabric: [0xb7b4a6, 0.03, 0.89], foil_silver: [0xc7c3b5, 0.66, 0.58],
  ablator: [0x493832, 0.04, 0.85], rubber: [0x222725, 0, 0.87],
  glass: [0x243e48, 0.42, 0.15], cable: [0x414844, 0.04, 0.78],
};

// Angles start at the forward (+Z) centerline and increase toward +X.
const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];
const mix = (a, b, t) => a + (b - a) * t;
const quad = (indices, a, b, c, d) => indices.push(a, b, d, b, c, d);

function workshop(T, name) {
  if (!materialsByNamespace.has(T)) materialsByNamespace.set(T, new Map());
  const materials = materialsByNamespace.get(T);
  const root = new T.Group();
  root.name = name;

  function group(parent, label, at = [0, 0, 0]) {
    const item = new T.Group();
    item.name = label;
    item.position.set(...at);
    parent.add(item);
    return item;
  }

  function mesh(parent, label, geometry, finish) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const item = new T.Mesh(geometry, materials.get(finish));
    item.name = label;
    parent.add(item);
    return item;
  }

  function buffer(position, uv, index, normal) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    if (normal) geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    else geometry.computeVertexNormals();
    return geometry;
  }

  // Each profile segment has an independent normal at machined breaks.
  // Horizontal faces use planar UVs and only one triangle per wedge at the axis.
  function lathe(parent, label, profile, finish, sides = 48) {
    const position = [], normal = [], uv = [], index = [];
    let distance = 0;
    for (let row = 1; row < profile.length; row++) {
      const [r0, y0] = profile[row - 1];
      const [r1, y1] = profile[row];
      const dr = r1 - r0, dy = y1 - y0;
      const length = Math.hypot(dr, dy);
      const start = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const angle = i * turn / sides;
        for (const [r, y, v] of [[r0, y0, distance], [r1, y1, distance + length]]) {
          const p = polar(r, y, angle);
          position.push(...p);
          normal.push(...polar(dy / length, -dr / length, angle));
          uv.push(...(dy === 0 ? [p[0], p[2]] : [r * angle, v]));
        }
        if (i === sides) continue;
        const a = start + 2 * i;
        if (r0 > 0) index.push(a, a + 2, a + 1);
        if (r1 > 0) index.push(a + 2, a + 3, a + 1);
      }
      distance += length;
    }
    return mesh(parent, label, buffer(position, uv, index, normal), finish);
  }

  function ring(parent, label, inner, outer, lo, hi, finish) {
    const b = Math.min(0.008, (hi - lo) / 4, (outer - inner) / 3);
    return lathe(parent, label, [
      [inner + b, lo], [outer - b, lo], [outer, lo + b], [outer, hi - b],
      [outer - b, hi], [inner + b, hi], [inner, hi - b], [inner, lo + b], [inner + b, lo],
    ], finish);
  }

  function pin(parent, label, a, b, radius, finish, sides = 48) {
    const axis = new T.Vector3(...b).sub(new T.Vector3(...a));
    const length = axis.length();
    const item = lathe(parent, label, [[0, 0], [radius, 0], [radius, length], [0, length]], finish, sides);
    item.position.set(...a);
    item.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return item;
  }

  function prism(parent, label, outline, lo, hi, finish, bevel = 0) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: hi - lo - 2 * bevel, bevelEnabled: bevel > 0,
      bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1,
    });
    geometry.translate(0, 0, lo + bevel);
    return mesh(parent, label, geometry, finish);
  }

  function line(parent, label, points, radius, finish, sides = 8, segments = 2 * (points.length - 1)) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const geometry = new T.TubeGeometry(path, segments, radius, sides, false);
    const uv = geometry.getAttribute('uv');
    const length = path.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * turn * radius);
    return mesh(parent, label, geometry, finish);
  }

  // A closed panel follows the shell across its full width. Rows specify shell
  // height, half-width in metres, and an optional lateral shift.
  function panel(parent, label, at, outline, back, front, finish, columns = 8) {
    const rows = [];
    for (const [i, row] of outline.entries()) {
      if (i > 0) {
        const [y, half, center = 0] = outline[i - 1];
        for (const station of at.stations ?? []) {
          if (station <= y + 0.00001 || station >= row[0] - 0.00001) continue;
          const t = (station - y) / (row[0] - y);
          rows.push([station, mix(half, row[1], t), mix(center, row[2] ?? 0, t)]);
        }
      }
      rows.push(row);
    }
    const position = [], uv = [], index = [];
    const stride = columns + 1;
    const count = rows.length * stride;
    const sectionY = [0];
    for (let row = 1; row < rows.length; row++) {
      const a = at(0, rows[row - 1][0], front);
      const b = at(0, rows[row][0], front);
      sectionY.push(sectionY.at(-1) + Math.hypot(...b.map((value, axis) => value - a[axis])));
    }
    for (const depth of [front, back]) {
      for (const [i, [y, half, center = 0]] of rows.entries()) {
        for (let col = 0; col <= columns; col++) {
          const x = center + half * (2 * col / columns - 1);
          position.push(...at(x, y, depth));
          uv.push(x, sectionY[i]);
          if (col === columns || i === rows.length - 1) continue;
          const a = (depth === front ? 0 : count) + i * stride + col;
          if (depth === front) quad(index, a, a + 1, a + stride + 1, a + stride);
          else quad(index, a + 1, a, a + stride, a + stride + 1);
        }
      }
    }
    const last = rows.length - 1;
    const rim = [];
    for (let i = 0; i < columns; i++) rim.push(i);
    for (let i = 0; i < last; i++) rim.push(i * stride + columns);
    for (let i = columns; i > 0; i--) rim.push(last * stride + i);
    for (let i = last; i > 0; i--) rim.push(i * stride);
    rim.push(0);
    let u = 0;
    for (const [i, vertex] of rim.entries()) {
      const f = position.slice(vertex * 3, vertex * 3 + 3);
      const b = position.slice((vertex + count) * 3, (vertex + count) * 3 + 3);
      if (i > 0) {
        const previous = rim[i - 1] * 3;
        u += Math.hypot(...f.map((value, axis) => value - position[previous + axis]));
        const a = 2 * count + 2 * (i - 1);
        quad(index, a + 1, a + 3, a + 2, a);
      }
      position.push(...f, ...b);
      uv.push(u, front - back, u, 0);
    }
    return mesh(parent, label, buffer(position, uv, index), finish);
  }

  return { root, group, lathe, ring, pin, prism, line, panel };
}

function shell(w, h, r0, r1, stations, shield = false) {
  const { root, lathe, ring } = w;
  const profile = stations.map(([y, taper, scale]) => [mix(r0, r1, taper) * scale, y * h]);
  lathe(root, 'Welded pressure shell', [
    [0, profile[0][1]], ...profile, [0, profile.at(-1)[1]],
  ], 'paint_a');

  const lower = 0.085 * h, upper = 0.083 * h;
  lathe(root, shield ? 'Ablative reentry shield' : 'Lower attachment flange', [
    [0, 0], [r0, 0], [r0, lower * 0.57], [r0 * 0.975, lower], [0, lower],
  ], shield ? 'ablator' : 'bare_alu');
  ring(root, shield ? 'Shield retention band' : 'Sill joint band',
    r0 * 0.92, r0 * 0.986, lower * 0.77, lower * 1.08, shield ? 'heat_metal' : 'paint_b');
  lathe(root, 'Upper attachment flange', [
    [0, h - upper], [r1 * 0.965, h - upper], [r1, h - upper * 0.72], [r1, h], [0, h],
  ], 'bare_alu');
  ring(root, 'Upper seal housing', r1 * 0.9, r1 * 0.995, h - upper * 1.14, h - upper * 0.7, 'paint_b');
  for (const [r, lo, hi, direction] of [
    [r0, lower * 0.22, lower * 0.48, -1], [r1, h - upper * 0.65, h - upper * 0.29, 1],
  ]) {
    // Bolt heads are countersunk into the collar wall, clear of the mating planes.
    const count = r > 1.25 ? 16 : 12;
    for (let i = 0; i < count; i++) {
      const a = (i + 0.5) * turn / count;
      const y = mix(lo, hi, 0.5);
      w.pin(root, direction < 0 ? 'Lower collar fastener' : 'Upper collar fastener',
        polar(r - 0.013, y, a), polar(r + 0.002, y, a), Math.min(0.012, r * 0.019), 'steel', 6);
    }
  }

  function radius(y) {
    let hi = 1;
    while (hi < profile.length - 1 && profile[hi][1] < y) hi++;
    const [a, ay] = profile[hi - 1];
    const [b, by] = profile[hi];
    return mix(a, b, Math.max(0, Math.min(1, (y - ay) / (by - ay))));
  }
  function surface(angle) {
    const at = (x, y, offset) => {
      const r = radius(y) + offset;
      return polar(r, y, angle + x / r);
    };
    at.stations = profile.map(([, y]) => y);
    return at;
  }
  return { radius, surface };
}

// All molded panels have clipped corners. Sweep offsets across the rows
// distinguish the cockpit window patterns while retaining a uniform gasket margin.
function clipped(y, height, width, corner, sweep = 0) {
  const half = width / 2;
  return [
    [y - height / 2, half - corner, -sweep],
    [y - height / 2 + corner, half, -sweep * 0.7],
    [y + height / 2 - corner, half, sweep * 0.7],
    [y + height / 2, half - corner, sweep],
  ];
}

function viewport(w, at, y, height, width, sweep = 0, thick = 0.044) {
  const { root, panel, pin } = w;
  const corner = Math.min(height, width) * 0.21;
  panel(root, 'Machined viewport surround', at, clipped(y, height, width, corner, sweep),
    -0.023, thick, 'bare_alu', 10);
  panel(root, 'Pressure glazing seal', at,
    clipped(y, height - 0.041, width - 0.048, corner * 0.82, sweep),
    thick - 0.008, thick + 0.008, 'rubber', 10);
  panel(root, 'Recessed pressure glass', at,
    clipped(y, height - 0.066, width - 0.076, corner * 0.67, sweep),
    thick - 0.010, thick + 0.012, 'glass', 10);
  for (const side of [-1, 1]) {
    for (const level of [-1, 1]) {
      const x = side * (width / 2 - corner * 0.7) + level * sweep * 0.67;
      const py = y + level * (height / 2 - corner * 0.75);
      pin(root, 'Viewport bezel screw', at(x, py, thick - 0.005),
        at(x, py, thick + 0.003), 0.007, 'steel', 6);
    }
  }
}

function blanket(w, at, y, height, width, quilt = 2, columns = 8) {
  const { root, panel, line } = w;
  const corner = Math.min(width, height) * 0.11;
  panel(root, 'Isolation blanket bound edge', at, clipped(y, height, width, corner),
    -0.022, 0.010, 'foil_silver', columns);
  panel(root, 'Raised stitched insulation', at, clipped(y, height - 0.018, width - 0.020, corner),
    0.005, 0.021, 'fabric', columns);
  for (let row = 0; row < quilt; row++) {
    const py = y + height * ((row + 1) / (quilt + 1) - 0.5);
    for (let col = 0; col < 7; col++) {
      const x = width * (col - 3) / 8;
      line(root, 'Blanket lock stitch', [
        at(x - width / 34, py - 0.002, 0.021), at(x, py, 0.023),
        at(x + width / 34, py + 0.002, 0.021),
      ], 0.0016, 'paint_b', 4, 2);
    }
  }
}

function rail(w, parent, at, y, length, x, horizontal = false) {
  const point = (along, depth) => horizontal ? at(x + along, y, depth) : at(x, y + along, depth);
  for (const side of [-1, 1]) {
    const end = side * length / 2;
    w.pin(parent, 'Handrail standoff', point(end, -0.012), point(end, 0.036), 0.018, 'dark_metal', 12);
  }
  w.line(parent, 'Tubular EVA handrail', [
    point(-length / 2, 0.030), point(-length * 0.47, 0.055),
    point(-length * 0.35, 0.069), point(length * 0.35, 0.069),
    point(length * 0.47, 0.055), point(length / 2, 0.030),
  ], 0.012, 'steel');
}

function hatch(w, at, y, height, width) {
  const { root, panel, pin } = w;
  const door = w.group(root, 'Sealed pressure hatch assembly');
  panel(door, 'Hatch load frame', at, clipped(y, height, width, 0.082), -0.024, 0.029, 'dark_metal');
  panel(door, 'Hatch gasket', at, clipped(y, height - 0.056, width - 0.053, 0.065), 0.024, 0.035, 'rubber');
  panel(door, 'Hatch leaf', at, clipped(y, height - 0.079, width - 0.078, 0.052), 0.032, 0.051, 'paint_b');
  panel(door, 'Hatch latch recess', at, clipped(y, 0.112, 0.115, 0.019, 0.008)
    .map(([py, half, center]) => [py, half, center - width * 0.26]), 0.046, 0.061, 'dark_metal', 4);
  pin(door, 'Latch paddle', at(-width * 0.29, y - 0.023, 0.063),
    at(-width * 0.21, y + 0.021, 0.067), 0.013, 'bare_alu', 12);
  for (const side of [-1, 1]) {
    const py = y + side * height * 0.28;
    const x = width * 0.48;
    panel(door, 'Hinge doubler', at, clipped(py, 0.112, 0.117, 0.015)
      .map(([hy, half]) => [hy, half, x]), -0.010, 0.049, 'paint_a', 4);
    pin(door, 'Hinge axle', at(x, py - 0.065, 0.051), at(x, py + 0.065, 0.051), 0.014, 'steel', 12);
    for (const shift of [-0.038, 0, 0.038]) {
      pin(door, 'Hinge knuckle', at(x, py + shift - 0.017, 0.051),
        at(x, py + shift + 0.017, 0.051), 0.024, shift === 0 ? 'bare_alu' : 'dark_metal', 12);
    }
  }
  rail(w, door, at, y - height * 0.30, width * 0.49, 0, true);
}

// Folded eaves: three separate pieces in an offset roof-and-courtyard mark.
function hallmark(w, at, y, x = 0, size = 0.14) {
  const mark = w.group(w.root, 'Lanting folded-eaves mark', at(x, y, 0.020));
  const p = at(x + 0.002, y, 0.020);
  const angle = Math.atan2(mark.position.z - p[2], p[0] - mark.position.x);
  mark.rotation.y = angle;
  const pieces = [
    [[-0.52, -0.01], [-0.09, 0.45], [0.37, 0.45], [0.24, 0.31], [-0.02, 0.31], [-0.32, -0.01]],
    [[-0.15, -0.14], [0.16, 0.18], [0.52, 0.18], [0.39, 0.04], [0.22, 0.04], [0.05, -0.14]],
    [[-0.23, -0.36], [-0.11, -0.23], [0.38, -0.23], [0.26, -0.36]],
  ];
  for (const [i, points] of pieces.entries()) {
    w.prism(mark, 'Raised eave ' + (i + 1), points.map(([u, v]) => [u * size, v * size]),
      0, 0.007, i === 1 ? 'paint_b' : 'dark_metal');
  }
}

function badge(w, at, y, x = 0) {
  w.panel(w.root, 'Embossed maker plate', at,
    clipped(y, 0.127, 0.182, 0.012).map(([py, half]) => [py, half, x]),
    -0.009, 0.023, 'bare_alu', 4);
  hallmark(w, at, y, x);
}

function jetPack(w, at, y, wide) {
  const width = wide ? 0.40 : 0.27;
  w.panel(w.root, 'Attitude thruster cassette', at, clipped(y, 0.208, width, 0.036),
    -0.023, 0.036, 'paint_b');
  for (const x of [-width * 0.25, width * 0.25]) {
    const jet = w.group(w.root, 'Recessed attitude jet', at(x, y, 0.025));
    const direction = Math.sign(x);
    const nozzleAxis = jet.position.clone().set(...at(x + direction * 0.020, y + 0.015, 0.071))
      .sub(jet.position).normalize();
    jet.quaternion.setFromUnitVectors(jet.up, nozzleAxis);
    const r = wide ? 0.043 : 0.032;
    w.lathe(jet, 'Attitude jet throat and lip', [
      [0, 0], [r * 0.74, 0], [r, 0.032], [r, 0.041],
      [r * 0.76, 0.041], [r * 0.30, 0.010], [0, 0.010],
    ], 'heat_metal');
  }
}

function returnCapsule(T, { h }, r0, r1) {
  const w = workshop(T, '折岬返航艙');
  const hull = shell(w, h, r0, r1, [
    [0.073, 0, 0.94], [0.14, 0, 0.96], [0.32, 0.23, 0.99],
    [0.56, 0.53, 1.02], [0.72, 0.74, 1.02], [0.82, 0.89, 0.995],
    [0.91, 1, 0.97], [0.94, 1, 0.92],
  ], true);
  for (const side of [-1, 1]) {
    viewport(w, hull.surface(side * 0.43), h * 0.64, h * 0.175, r0 * 0.46, side * 0.056);
    blanket(w, hull.surface(side * 1.65), h * 0.56, h * 0.30, r0 * 0.57, 3);
    jetPack(w, hull.surface(side * 1.32), h * 0.28, false);
    jetPack(w, hull.surface(side * 2.52), h * 0.34, false);
    rail(w, w.root, hull.surface(side * 2.66), h * 0.59, h * 0.22, 0);
  }
  badge(w, hull.surface(0), h * 0.45);
  hatch(w, hull.surface(Math.PI), h * 0.55, h * 0.45, r0 * 0.61);
  return w.root;
}

function roverCabin(T, { h }, r0, r1) {
  const w = workshop(T, '映脊巡地艙');
  const hull = shell(w, h, r0, r1, [
    [0.074, 0, 0.90], [0.19, 0.12, 0.86], [0.35, 0.28, 0.89],
    [0.49, 0.45, 0.91], [0.72, 0.64, 0.86], [0.85, 0.78, 0.80],
    [0.91, 1, 0.86], [0.94, 1, 0.92],
  ]);
  viewport(w, hull.surface(0), h * 0.65, h * 0.42, r0 * 0.91, 0, 0.054);
  for (const side of [-1, 1]) {
    viewport(w, hull.surface(side * 0.98), h * 0.61, h * 0.36, r0 * 0.65, -side * 0.07);
    blanket(w, hull.surface(side * 1.95), h * 0.65, h * 0.32, r0 * 0.48, 3);
    rail(w, w.root, hull.surface(side * 1.26), h * 0.31, r0 * 0.34, 0, true);
  }
  hatch(w, hull.surface(Math.PI), h * 0.54, h * 0.62, r0 * 0.76);
  badge(w, hull.surface(0), h * 0.33);
  return w.root;
}

function threeCrewReturn(T, { h }, r0, r1) {
  const w = workshop(T, '迴嶺三席艙');
  const hull = shell(w, h, r0, r1, [
    [0.075, 0, 0.97], [0.22, 0.08, 0.987], [0.40, 0.21, 1.005],
    [0.58, 0.38, 0.996], [0.72, 0.63, 0.99], [0.81, 0.85, 0.97],
    [0.90, 1, 0.96], [0.94, 1, 0.93],
  ], true);
  for (const [index, a] of [-0.61, 0, 0.61].entries()) {
    viewport(w, hull.surface(a), h * (index === 1 ? 0.70 : 0.645),
      h * 0.16, r0 * 0.36, a * 0.095);
  }
  for (const side of [-1, 1]) {
    for (const y of [0.325, 0.495]) jetPack(w, hull.surface(side * 1.49), h * y, true);
    for (const a of [0.66, 2.28]) blanket(w, hull.surface(side * a), h * 0.36, h * 0.28, r0 * 0.49);
    rail(w, w.root, hull.surface(side * 2.69), h * 0.62, h * 0.28, 0);
  }
  hatch(w, hull.surface(Math.PI), h * 0.56, h * 0.46, r0 * 0.55);
  badge(w, hull.surface(0), h * 0.49);
  return w.root;
}

function observatory(T, { h }, r0, r1) {
  const w = workshop(T, '環隙瞭望艙');
  const hull = shell(w, h, r0, r1, [
    [0.074, 0, 0.96], [0.17, 0, 0.97], [0.30, 0.09, 1.01],
    [0.43, 0.26, 0.98], [0.64, 0.45, 0.98], [0.82, 0.71, 0.975],
    [0.92, 1, 0.96], [0.94, 1, 0.93],
  ]);
  for (let i = 0; i < 8; i++) {
    const at = hull.surface(i * turn / 8);
    viewport(w, at, h * 0.588, h * 0.43, r0 * 0.51, 0, 0.037);
    if (i > 0 && i < 7) blanket(w, at, h * 0.229, h * 0.11, r0 * 0.50, 1);
  }
  for (const side of [-1, 1]) {
    rail(w, w.root, hull.surface(side * 0.48), h * 0.23, r0 * 0.29, 0, true);
  }
  const band = hull.radius(h * 0.32);
  w.ring(w.root, 'Window-belt structural sill', band - 0.028, band + 0.008,
    h * 0.303, h * 0.329, 'paint_b');
  badge(w, hull.surface(0), h * 0.23);
  return w.root;
}

function openSeat(T, { h, depth = 0.59 }, r0, r1) {
  const w = workshop(T, '折篁外掛座');
  const { root, prism, pin, line } = w;
  const plan = (x, y, corner) => [
    [-x + corner, -y], [x - corner, -y], [x, -y + corner], [x, y - corner],
    [x - corner, y], [-x + corner, y], [-x, y - corner], [-x, -y + corner],
  ];
  const rear = prism(root, 'Chamfered hull cleat', plan(r0 - 0.005, h * 0.435, 0.065),
    0, depth * 0.092, 'paint_b', 0.005);
  rear.position.y = h * 0.50;
  prism(root, 'Contoured seat back shell', [
    [-r0 * 0.72, h * 0.28], [r0 * 0.72, h * 0.28], [r1 * 0.77, h * 0.78],
    [r1 * 0.55, h - 0.005], [-r1 * 0.55, h - 0.005], [-r1 * 0.77, h * 0.78],
  ], depth * 0.073, depth * 0.215, 'paint_a', 0.005);

  prism(root, 'Sewn lumbar and shoulder pad', [
    [-r0 * 0.56, h * 0.33], [r0 * 0.56, h * 0.33], [r1 * 0.63, h * 0.82],
    [r1 * 0.44, h * 0.93], [-r1 * 0.44, h * 0.93], [-r1 * 0.63, h * 0.82],
  ], depth * 0.205, depth * 0.30, 'fabric', 0.007);
  const pan = prism(root, 'Cantilever seat pan', plan(r0 * 0.81, depth * 0.357 - 0.005, 0.05),
    h * 0.229, h * 0.345, 'paint_a', 0.005);
  pan.rotation.x = -Math.PI / 2;
  pan.position.z = depth * 0.643;
  const cushion = prism(root, 'Stitched seat cushion', plan(r0 * 0.73, depth * 0.317, 0.047),
    h * 0.340, h * 0.397, 'fabric', 0.006);
  cushion.rotation.x = -Math.PI / 2;
  cushion.position.z = depth * 0.63;
  for (const side of [-1, 1]) {
    const gusset = prism(root, 'Forged triangular pan support', [
      [depth * 0.05, 0.005], [depth * 0.135, 0.005], [depth * 0.78, h * 0.248],
      [depth * 0.28, h * 0.260], [depth * 0.05, h * 0.34],
    ], -0.022, 0.022, 'bare_alu', 0.005);
    gusset.rotation.y = -Math.PI / 2;
    gusset.position.x = side * r0 * 0.65;
    const x = side * r0 * 0.82;
    line(root, 'Suit restraint handhold', [
      [x, h * 0.38, depth * 0.18], [x, h * 0.49, depth * 0.26],
      [x, h * 0.49, depth * 0.64], [x, h * 0.34, depth * 0.75],
    ], 0.015, 'steel');
    for (const y of [h * 0.12, h * 0.88]) {
      pin(root, 'Mounting screw', [side * r0 * 0.84, y, depth * 0.087],
        [side * r0 * 0.84, y, depth * 0.105], 0.012, 'steel', 6);
    }
    prism(root, 'Woven shoulder restraint', [
      [side * r1 * 0.43, h * 0.87], [side * r1 * 0.31, h * 0.87],
      [side * r0 * 0.50, h * 0.45], [side * r0 * 0.62, h * 0.45],
    ], depth * 0.297, depth * 0.309, 'cable');

  }
  prism(root, 'Buckle body', plan(0.045, 0.029, 0.007), depth * 0.356, depth * 0.403,
    'dark_metal', 0.004).position.y = h * 0.422;
  badge(w, (x, y, z) => [x, y, depth * 0.299 + z], h * 0.729);
  return root;
}

function lander(T, { h }, r0, r1) {
  const w = workshop(T, '澄階雙席著陸艙');
  const hull = shell(w, h, r0, r1, [
    [0.075, 0, 0.94], [0.19, 0.08, 0.84], [0.33, 0.20, 0.93],
    [0.57, 0.43, 0.975], [0.69, 0.55, 0.965], [0.85, 0.78, 0.91],
    [0.91, 1, 0.95], [0.94, 1, 0.94],
  ]);
  for (const side of [-1, 1]) {
    viewport(w, hull.surface(side * 0.37), h * 0.64, h * 0.34, r0 * 0.60, side * 0.11, 0.055);
    viewport(w, hull.surface(side * 1.19), h * 0.52, h * 0.21, r0 * 0.36, -side * 0.045);
    blanket(w, hull.surface(side * 1.88), h * 0.50, h * 0.48, r0 * 0.61, 3);
    rail(w, w.root, hull.surface(side * 2.63), h * 0.57, h * 0.34, 0);
  }
  hatch(w, hull.surface(Math.PI), h * 0.51, h * 0.60, r0 * 0.62);
  badge(w, hull.surface(0), h * 0.36);
  return w.root;
}

function passengerCabin(T, { h }, r0, r1) {
  const w = workshop(T, '棲岫客艙');
  const hull = shell(w, h, r0, r1, [
    [0.074, 0, 0.95], [0.16, 0.08, 0.91], [0.25, 0.15, 0.87],
    [0.76, 0.85, 0.87], [0.87, 0.95, 0.92], [0.94, 1, 0.95],
  ]);
  for (const side of [-1, 1]) {
    viewport(w, hull.surface(side * 1.56), h * 0.64, h * 0.22, r0 * 0.63, 0.047 * side);
    blanket(w, hull.surface(side * 1.56), h * 0.38, h * 0.23, r0 * 0.79);
    blanket(w, hull.surface(side * 2.60), h * 0.55, h * 0.48, r0 * 0.70, 3);
    rail(w, w.root, hull.surface(side * 0.59), h * 0.53, h * 0.33, 0);
  }
  hatch(w, hull.surface(0), h * 0.53, h * 0.56, r0 * 0.70);
  badge(w, hull.surface(Math.PI), h * 0.65);
  return w.root;
}

function habitat(T, { h }, r0, r1) {
  const w = workshop(T, '織庭居住艙');
  const hull = shell(w, h, r0, r1, [
    [0.074, 0, 0.96], [0.20, 0.14, 0.88], [0.31, 0.24, 0.946],
    [0.69, 0.76, 0.946], [0.80, 0.86, 0.88], [0.94, 1, 0.96],
  ]);
  for (const side of [-1, 1]) {
    for (const a of [1.05, 2.16]) {
      viewport(w, hull.surface(side * a), h * 0.63, h * 0.159, r0 * 0.37, 0, 0.040);
      blanket(w, hull.surface(side * a), h * 0.397, h * 0.25, r0 * 0.66, 3);
    }
    rail(w, w.root, hull.surface(side * 0.57), h * 0.49, h * 0.35, 0);
    const spine = hull.surface(side * 1.61);
    w.panel(w.root, 'Longitudinal service duct', spine, clipped(h * 0.50, h * 0.64, 0.13, 0.023),
      -0.034, 0.038, 'paint_b', 4);
    w.line(w.root, 'External thermal return tube',
      [0.23, 0.28, 0.35, 0.65, 0.72, 0.77].map((v) => spine(0.027, h * v, v < 0.25 || v > 0.75 ? 0 : 0.050)),
      0.012, 'steel');
    for (const v of [0.32, 0.68]) {
      w.pin(w.root, 'Thermal line saddle', spine(0.027, h * v, 0.019),
        spine(0.027, h * v, 0.049), 0.024, 'dark_metal', 12);
    }
  }
  hatch(w, hull.surface(0), h * 0.51, h * 0.61, r0 * 0.61);
  blanket(w, hull.surface(Math.PI), h * 0.46, h * 0.38, r0 * 0.74, 3);
  badge(w, hull.surface(Math.PI), h * 0.72);
  return w.root;
}

function junction(T, { h, box }, r0, r1) {
  const w = workshop(T, '折簷六合節點');
  const { root, group, prism, lathe, pin } = w;
  const [x, z] = box;
  const a = x * 0.873, b = z * 0.873;
  const cut = Math.min(x, z) * 0.235;
  const outline = [
    [-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut],
    [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut],
  ];
  prism(root, 'Clipped square junction forging', outline, h * 0.066, h * 0.934,
    'paint_a', 0.023).rotation.x = -Math.PI / 2;
  lathe(root, 'Lower flush junction interface', [
    [0, 0], [r0, 0], [r0, h * 0.040], [r0 * 0.93, h * 0.082], [0, h * 0.082],
  ], 'bare_alu');
  lathe(root, 'Upper flush junction interface', [
    [0, h * 0.918], [r1 * 0.93, h * 0.918], [r1, h * 0.960], [r1, h], [0, h],
  ], 'bare_alu');

  for (let i = 0; i < 4; i++) {
    const angle = i * turn / 4;
    const extent = i % 2 === 0 ? z : x;
    const width = i % 2 === 0 ? x : z;
    const radius = Math.min(width * 0.64, h * 0.31);
    const port = group(root, 'Radial transfer interface ' + (i + 1), polar(extent, h * 0.52, angle));
    port.rotation.set(Math.PI / 2, 0, 0);
    port.rotateOnWorldAxis(new T.Vector3(0, 1, 0), angle);
    const rear = -extent * 0.157;
    const inner = radius * 0.73;
    lathe(port, 'Bolt flange and seal land', [
      [inner, rear], [radius - 0.009, rear], [radius, rear + 0.010],
      [radius, 0], [inner, 0], [inner, rear],
    ], 'bare_alu');
    lathe(port, 'Recessed coupling gasket', [
      [radius * 0.67, -extent * 0.111], [radius * 0.79, -extent * 0.111],
      [radius * 0.79, -extent * 0.022], [radius * 0.67, -extent * 0.022],
      [radius * 0.67, -extent * 0.111],
    ], 'rubber');
    lathe(port, 'Recessed pressure blank', [
      [0, rear], [radius * 0.71, rear], [radius * 0.71, -extent * 0.061], [0, -extent * 0.061],
    ], 'paint_b');
    for (let j = 0; j < 6; j++) {
      const phi = (j + 0.5) * turn / 6;
      pin(port, 'Captive coupling bolt', polar(radius * 0.88, -0.010, phi),
        polar(radius * 0.88, -0.003, phi), 0.017, 'steel', 6);
    }
    const face = (u, y, offset) => [
      u * Math.cos(angle) + (extent * 0.873 + offset) * Math.sin(angle),
      y,
      -u * Math.sin(angle) + (extent * 0.873 + offset) * Math.cos(angle),
    ];
    blanket(w, face, h * 0.127, h * 0.085, width * 0.83, 1, 4);
    rail(w, root, face, h * 0.862, width * 0.51, 0, true);
    if (i === 0) badge(w, face, h * 0.791, x * 0.49);
  }
  return root;
}

export const parts = {
  pod: returnCapsule,
  cabin: roverCabin,
  pod3: threeCrewReturn,
  dome: observatory,
  seat: openSeat,
  podL: lander,
  crew: passengerCabin,
  crewL: habitat,
  hub: junction,
};
