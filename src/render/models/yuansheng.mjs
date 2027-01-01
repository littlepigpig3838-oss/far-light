const tau = 2 * Math.PI;
const finishesByThree = new WeakMap();
const finishes = {
  paint_a: [0xd3d0c6, 0.19, 0.50], paint_b: [0x2f6a73, 0.23, 0.50],
  bare_alu: [0xa8aca9, 0.72, 0.37], steel: [0x838e8d, 0.74, 0.42],
  dark_metal: [0x363e3e, 0.61, 0.44], rubber: [0x222a29, 0, 0.86],
};

const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

function clipped(x, y, width, height, cut) {
  const a = width / 2, b = height / 2;
  return [
    [-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut],
    [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut],
  ].map(([u, v]) => [x + u, y + v]);
}

function shop(T, name) {
  if (!finishesByThree.has(T)) finishesByThree.set(T, new Map());
  const materials = finishesByThree.get(T);
  const root = new T.Group();
  root.name = name;

  function group(parent, label, x = 0, y = 0, z = 0) {
    const node = new T.Group();
    node.name = label;
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  function mesh(parent, label, geometry, finish) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      const side = finish === 'steel' ? T.DoubleSide : T.FrontSide;
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness, side }));
    }
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = label;
    parent.add(node);
    return node;
  }

  function buffer(position, uv, index, normals) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    if (index) geometry.setIndex(index);
    if (normals) geometry.setAttribute('normal', new T.Float32BufferAttribute(normals, 3));
    else geometry.computeVertexNormals();
    return geometry;
  }

  // Project each formed face onto its own plane. A one-metre edge stays one UV unit.
  function faces(parent, label, polygons, finish) {
    const position = [], uv = [];
    for (const polygon of polygons) {
      const vertices = polygon.map((point) => new T.Vector3(...point));
      const origin = vertices[0];
      const u = vertices[1].clone().sub(origin).normalize();
      const n = u.clone().cross(vertices[2].clone().sub(origin)).normalize();
      const v = n.cross(u);
      for (let i = 1; i < vertices.length - 1; i++) {
        for (const vertex of [origin, vertices[i], vertices[i + 1]]) {
          position.push(...vertex.toArray());
          const offset = vertex.clone().sub(origin);
          uv.push(u.dot(offset), v.dot(offset));
        }
      }
    }
    return mesh(parent, label, buffer(position, uv), finish);
  }

  function skin(parent, label, loops, finish, caps = false) {
    const polygons = [];
    if (caps) {
      const back = loops[0], front = loops.at(-1);
      for (const loop of [back, front]) {
        const triangles = T.ShapeUtils.triangulateShape(loop.map(([x, y]) => new T.Vector2(x, y)), []);
        for (const corners of triangles) {
          const polygon = corners.map((i) => loop[i]);
          polygons.push(loop === back ? polygon.reverse() : polygon);
        }
      }
    }
    for (let row = 1; row < loops.length; row++) {
      const back = loops[row - 1], front = loops[row];
      for (let i = 0; i < back.length; i++) {
        const j = (i + 1) % back.length;
        polygons.push([back[i], back[j], front[j], front[i]]);
      }
    }
    return faces(parent, label, polygons, finish);
  }

  function plate(parent, label, outline, low, high, finish) {
    return skin(parent, label, [low, high].map((z) => outline.map(([x, y]) => [x, y, z])), finish, true);
  }

  function cover(parent, label, x, y, width, height, cut, low, high, bevel, finish) {
    const loops = [
      [low, bevel], [low + bevel, 0], [high - bevel, 0], [high, bevel],
    ].map(([z, inset]) => clipped(x, y, width - 2 * inset, height - 2 * inset, cut)
      .map(([u, v]) => [u, v, z]));
    return skin(parent, label, loops, finish, true);
  }

  function turned(parent, label, profile, finish, sides = 48) {
    const position = [], normals = [], uv = [], index = [];
    let v = 0;
    for (let row = 1; row < profile.length; row++) {
      const [ra, ya] = profile[row - 1], [rb, yb] = profile[row];
      const dr = rb - ra, dy = yb - ya, length = Math.hypot(dr, dy);
      const start = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const a = i * tau / sides;
        for (const [r, y, distance] of [[ra, ya, v], [rb, yb, v + length]]) {
          const p = polar(r, y, a);
          position.push(...p);
          normals.push(...polar(dy / length, -dr / length, a));
          uv.push(...(dy === 0 ? [p[0], p[2]] : [r * a, distance]));
        }
        if (i === sides) continue;
        const k = start + 2 * i;
        if (ra > 0) index.push(k, k + 2, k + 1);
        if (rb > 0) index.push(k + 2, k + 3, k + 1);
      }
      v += length;
    }
    return mesh(parent, label, buffer(position, uv, index, normals), finish);
  }

  function pin(parent, label, from, to, radius, finish, sides = 48) {
    const axis = new T.Vector3(...to).sub(new T.Vector3(...from));
    const length = axis.length();
    const node = turned(parent, label, [[0, 0], [radius, 0], [radius, length], [0, length]], finish, sides);
    node.position.set(...from);
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  return { root, group, faces, skin, plate, cover, turned, pin };
}

function badge(s, parent, x, y, z, size) {
  const stamp = s.group(parent, '遠聲・錯距印', x, y, z);
  const strokes = [
    [[-0.50, -0.28], [-0.20, -0.28], [0.04, 0.10], [-0.26, 0.10]],
    [[-0.12, -0.28], [0.02, -0.28], [0.37, 0.28], [0.23, 0.28]],
    [[0.27, -0.23], [0.44, -0.23], [0.53, -0.08], [0.36, -0.08]],
  ];
  for (const outline of strokes) {
    s.plate(stamp, 'Raised die mark', outline.map(([u, v]) => [u * size, v * size]),
      -0.0003, size * 0.024, 'paint_b');
  }
}

function horn(T, { h, depth }, r0, r1) {
  const s = shop(T, '遠聲・岬折');
  const { root, plate, cover, skin, pin } = s;
  const mouthHalf = Math.min(r1, h * 0.34);
  const w = Math.max(r0, mouthHalf);
  cover(root, 'Hull shoe', 0, h / 2, 2 * r0, h, r0 * 0.20, 0, depth * 0.109, depth * 0.009, 'paint_a');
  cover(root, 'Cast feed enclosure', w * 0.09, h * 0.483, w * 1.02, h * 0.40, w * 0.13,
    depth * 0.096, depth * 0.331, depth * 0.018, 'paint_b');
  cover(root, 'Feed-to-horn gasket', w * 0.10, h * 0.516, w * 0.80, h * 0.235, w * 0.11,
    depth * 0.311, depth * 0.353, depth * 0.006, 'dark_metal');

  const section = (x, y, width, height, cut, z) => clipped(x * w, y * h, width * mouthHalf, height * h,
    cut * mouthHalf).map(([u, v]) => [u, v, z * depth]);
  const throat = section(0.10, 0.516, 0.59, 0.167, 0.09, 0.344);
  const shoulder = section(0.01, 0.523, 1.04, 0.345, 0.15, 0.628);
  const shoulderInner = section(0.01, 0.523, 0.96, 0.322, 0.14, 0.627);
  const mouth = section(-0.04, 0.57, 1.82, 0.738, 0.28, 0.951);
  const rim = section(-0.04, 0.57, 1.92, 0.782, 0.29, 0.974);
  const face = section(-0.04, 0.57, 1.89, 0.770, 0.28, 1);
  const aperture = section(-0.04, 0.57, 1.71, 0.702, 0.26, 1);
  const innerMouth = section(-0.04, 0.57, 1.68, 0.685, 0.25, 0.969);
  const throatInner = section(0.10, 0.516, 0.51, 0.143, 0.08, 0.347);
  skin(root, 'Brake-formed flared jacket', [throat, shoulder, mouth], 'paint_a');
  skin(root, 'Closed machined aperture lip', [mouth, rim, face, aperture, innerMouth], 'bare_alu');
  skin(root, 'Conducting throat and wall', [innerMouth, shoulderInner, throatInner], 'steel');
  plate(root, 'Recessed launch backshort', throatInner.map(([x, y]) => [x, y]),
    depth * 0.329, depth * 0.347, 'dark_metal');

  for (const edge of [2, 6]) {
    const sign = edge === 2 ? 1 : -1;
    for (const fraction of [0.30, 0.68]) {
      const seams = [throat, shoulder, mouth, rim].map((station) => {
        const [x, y, z] = station[edge];
        const center = y + (station[edge + 1][1] - y) * fraction;
        const half = h * 0.0045;
        const base = [[x - sign * w * 0.004, center - half], [x + sign * w * 0.015, center - half],
          [x + sign * w * 0.015, center + half], [x - sign * w * 0.004, center + half]];
        return (sign > 0 ? base : base.reverse()).map(([u, v]) => [u, v, z]);
      });
      skin(root, 'Folded aperture seam', seams, 'bare_alu', true);
    }
  }

  const waveguide = [
    [0.09, 0.253], [0.226, 0.253], [0.272, 0.328], [0.272, 0.475], [0.307, 0.515],
    [0.364, 0.515], [0.364, 0.560], [0.282, 0.560], [0.226, 0.496], [0.226, 0.347],
    [0.201, 0.308], [0.09, 0.308],
  ].map(([z, y]) => [z * depth, y * h]);
  plate(root, 'External mitred waveguide', waveguide, w * 0.46, w * 0.65, 'steel').rotation.y = -Math.PI / 2;
  cover(root, 'Waveguide inlet cleat', -w * 0.55, h * 0.28, w * 0.33, h * 0.082,
    w * 0.05, depth * 0.093, depth * 0.136, depth * 0.004, 'bare_alu');
  cover(root, 'Throat waveguide union', -w * 0.38, h * 0.536, w * 0.55, h * 0.086,
    w * 0.055, depth * 0.317, depth * 0.355, depth * 0.004, 'paint_b');

  for (const sign of [-1, 1]) {
    const gusset = plate(root, 'Folded shoe rib', [[0.097, 0.169], [0.34, 0.319], [0.30, 0.384], [0.097, 0.365]]
      .map(([z, y]) => [z * depth, y * h]), -w * 0.05, w * 0.05, 'bare_alu');
    gusset.rotation.y = -Math.PI / 2;
    gusset.position.x = sign * w * 0.43;
    for (const y of [0.092, 0.907]) {
      pin(root, 'Captive shoe screw', [sign * r0 * 0.70, y * h, depth * 0.105],
        [sign * r0 * 0.70, y * h, depth * 0.123], r0 * 0.071, 'steel', 6);
    }
  }
  badge(s, root, 0, h * 0.139, depth * 0.109, r0 * 0.76);
  return root;
}

function flatA(T, { h, depth }, r0, r1) {
  const s = shop(T, '遠聲・疊簇');
  const { root, plate, cover, pin } = s;
  const w = Math.min(r0, r1);
  cover(root, 'Flush mounting backplate', 0, h / 2, 2 * r0, h, w * 0.26,
    0, depth * 0.27, depth * 0.025, 'paint_a');
  cover(root, 'Conductive perimeter seal', 0, h * 0.51, 1.96 * w, h * 0.917, w * 0.24,
    depth * 0.25, depth * 0.38, depth * 0.013, 'rubber');
  cover(root, 'Array chassis', 0, h * 0.51, 1.94 * w, h * 0.913, w * 0.26,
    depth * 0.35, depth * 0.83, depth * 0.044, 'paint_b');
  cover(root, 'Recessed array ground plane', 0, h * 0.526, 1.49 * w, h * 0.72, w * 0.10,
    depth * 0.81, depth * 0.87, depth * 0.013, 'dark_metal');
  for (let row = 0; row < 7; row++) {
    for (let col = -1; col <= 1; col++) {
      const x = col * w * 0.459 + (row % 2 === 0 ? -0.016 : 0.016) * w;
      const y = (0.227 + row * 0.100) * h;
      cover(root, `Dielectric tile ${row + 1}.${col + 2}`, x, y, w * 0.40, h * 0.087, w * 0.073,
        depth * 0.86, depth, depth * 0.031, 'paint_a');
    }
  }
  for (const sign of [-1, 1]) {
    for (const y of [0.102, 0.903]) {
      pin(root, 'Captive cover screw', [sign * w * 0.69, y * h, depth * 0.81],
        [sign * w * 0.69, y * h, depth * 0.874], w * 0.079, 'steel', 6);
    }
  }
  for (let i = 0; i < 5; i++) {
    const y = (0.310 + i * 0.089) * h;
    plate(root, 'Folded heat spreader fin', [[0.83, -0.019], [0.99, -0.010], [0.99, 0.005], [0.83, 0.014]]
      .map(([x, dy]) => [x * w, y + dy * h]), depth * 0.43, depth * 0.67, 'bare_alu');
  }
  cover(root, 'Lower feed access cover', 0, h * 0.098, w * 0.89, h * 0.077, w * 0.08,
    depth * 0.82, depth * 0.915, depth * 0.017, 'bare_alu');
  badge(s, root, 0, h * 0.098, depth * 0.915, w * 0.55);
  return root;
}

function mesh(T, { h, depth }, r0, r1) {
  const s = shop(T, '遠聲・環棲');
  const { root, turned, pin, group, plate, faces } = s;
  const edge = depth / 2;
  const hub = Math.min(r0 * 0.45, edge * 0.23);
  const lip = Math.min(edge * 0.021, h * 0.007);
  const inner = edge - lip * 0.65;
  const bowl = (r) => h * (0.438 + 0.243 * (r / edge) ** 2);

  turned(root, 'Flat-bottom foundation flange', [[0, 0], [r0, 0], [r0, h * 0.027],
    [r0 * 0.91, h * 0.052], [0, h * 0.052]], 'bare_alu');
  turned(root, 'Drive pedestal', [[0, h * 0.046], [r0 * 0.75, h * 0.046], [r0 * 0.75, h * 0.167],
    [hub * 0.89, h * 0.229], [hub * 0.89, h * 0.283], [0, h * 0.283]], 'paint_a');
  pin(root, 'Fixed elevation mast', [0, h * 0.271, 0], [0, h * 0.476, 0], hub * 0.67, 'steel');
  turned(root, 'Petal root carrier', [[0, h * 0.414], [hub * 0.84, h * 0.414],
    [hub * 1.13, h * 0.444], [hub * 1.13, h * 0.468], [0, h * 0.468]], 'paint_b');
  for (let i = 0; i < 8; i++) {
    const a = (i + 0.5) * tau / 8;
    pin(root, 'Foundation flange fastener', polar(r0 * 0.83, h * 0.050, a),
      polar(r0 * 0.83, h * 0.057, a), r0 * 0.059, 'steel', 6);
  }
  s.cover(root, 'Pedestal identification shoe', 0, h * 0.121, r0 * 0.72, h * 0.059, r0 * 0.075,
    r0 * 0.67, r0 * 0.78, r0 * 0.021, 'bare_alu');
  badge(s, root, 0, h * 0.121, r0 * 0.78, r0 * 0.56);

  const rimY = bowl(inner);
  turned(root, 'Rolled outer tension hoop', [[inner - lip * 0.38, rimY - lip * 0.48],
    [edge - lip * 0.23, rimY - lip * 0.48], [edge, rimY - lip * 0.15], [edge, rimY + lip * 0.38],
    [inner - lip * 0.38, rimY + lip * 0.38], [inner - lip * 0.38, rimY - lip * 0.48]], 'bare_alu');

  const span = tau / 8;
  const first = hub * 1.04;
  for (let sector = 0; sector < 8; sector++) {
    const a = sector * span;
    const rib = group(root, `Folded reflector rib ${sector + 1}`);
    rib.rotation.y = a - Math.PI / 2;
    const stations = [first, edge * 0.40, edge * 0.67, inner];
    const ribGauge = lip * 0.64;
    for (let i = 1; i < stations.length; i++) {
      const lo = stations[i - 1], hi = stations[i];
      const foot = (r) => bowl(r) - lip * (1.68 - r / edge);
      plate(rib, 'Pressed radial web', [[lo, foot(lo)], [hi, foot(hi)],
        [hi, bowl(hi) + lip * 0.15], [lo, bowl(lo) + lip * 0.15]],
      -ribGauge / 2, ribGauge / 2, i === 2 ? 'paint_b' : 'paint_a');
    }
    const joint = stations[1];
    pin(rib, 'Rib knuckle pin', [joint, bowl(joint) - lip * 0.60, -lip * 0.61],
      [joint, bowl(joint) - lip * 0.60, lip * 0.61], lip * 0.62, 'dark_metal', 12);

    // Narrow slats form real open cells. The two wire families are offset in height.
    const strips = [];
    const strip = (sample, steps) => {
      for (let i = 0; i < steps; i++) {
        const t = i / steps, next = (i + 1) / steps;
        strips.push([sample(t, -1), sample(next, -1), sample(next, 1), sample(t, 1)]);
      }
    };
    const wire = lip * 0.073;
    for (let i = 1; i <= 7; i++) {
      const angle = a + i * span / 8;
      strip((t, side) => {
        const r = first + (inner - first) * t;
        return polar(r, bowl(r) + wire * 0.52, angle + side * wire / r);
      }, 13);
    }
    for (let i = 1; i <= 12; i++) {
      const radius = first + (inner - first) * i / 13;
      strip((t, side) => {
        const r = radius + side * wire;
        return polar(r, bowl(r) - wire * 0.52, a + span * t);
      }, 8);
    }
    faces(root, `Open metal mesh gore ${sector + 1}`, strips, 'steel');
  }

  pin(root, 'Central feed stalk', [0, h * 0.461, 0], [0, h * 0.816, 0], hub * 0.29, 'bare_alu');
  turned(root, 'Capped teal feed head', [[0, h * 0.784], [hub * 0.62, h * 0.784],
    [hub * 0.81, h * 0.813], [hub * 0.81, h * 0.900], [hub * 0.61, h * 0.93],
    [0, h * 0.93]], 'paint_b');
  // An open guard preserves the coaxial upper envelope without capping the reflector.
  turned(root, 'Open feed crown', [[r1 - lip, h - lip], [r1, h - lip], [r1, h],
    [r1 - lip, h], [r1 - lip, h - lip]], 'bare_alu');
  for (let i = 0; i < 3; i++) {
    const a = (i + 0.5) * tau / 3;
    const brace = group(root, 'Folded crown brace');
    brace.rotation.y = a - Math.PI / 2;
    plate(brace, 'Formed bridge', [[hub * 0.67, h * 0.856], [r1 - lip * 0.57, h - lip * 0.97],
      [r1 - lip * 0.57, h - lip * 0.60], [hub * 0.75, h * 0.901]],
    -lip * 0.46, lip * 0.46, 'paint_b');
  }
  const guide = group(root, 'External folded feed waveguide');
  guide.rotation.y = -Math.PI * 0.39;
  const duct = [[0.36, 0.190], [0.39, 0.149], [0.62, 0.199], [0.62, 0.348],
    [0.31, 0.425], [0.31, 0.764], [0.26, 0.798], [0.17, 0.798], [0.17, 0.781],
    [0.24, 0.750], [0.24, 0.399], [0.55, 0.324], [0.55, 0.223]].map(([r, y]) => [r * r0, y * h]);
  plate(guide, 'Rectangular mitred waveguide', duct, -lip * 0.65, lip * 0.65, 'steel');
  for (const y of [0.538, 0.698]) {
    plate(guide, 'Waveguide saddle', [[0.10, y - 0.006], [0.33, y - 0.006],
      [0.33, y + 0.006], [0.10, y + 0.006]].map(([r, height]) => [r * r0, height * h]),
    -lip * 0.85, lip * 0.85, 'dark_metal');
  }
  return root;
}

export const parts = { horn, flatA, mesh };
