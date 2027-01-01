const turn = 2 * Math.PI;
const segments = 48;
const materialSets = new WeakMap();
const finishes = {
  paint_a: [0xb5b9bb, 0.28, 0.42],
  paint_b: [0x3f6b4f, 0.27, 0.42],
  bare_alu: [0xbabdc0, 0.76, 0.32],
  steel: [0xa6aeb2, 0.80, 0.27],
  heat_metal: [0x777168, 0.71, 0.37],
  dark_metal: [0x383e3c, 0.62, 0.43],
  ablator: [0xb7ae96, 0.08, 0.70],
  cable: [0x343b35, 0.12, 0.68],
};

const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];

function shop(T, name) {
  if (!materialSets.has(T)) materialSets.set(T, new Map());
  const materials = materialSets.get(T);
  const root = new T.Group();
  root.name = name;

  function group(parent, label, at = [0, 0, 0]) {
    const node = new T.Group();
    node.name = label;
    node.position.set(...at);
    parent.add(node);
    return node;
  }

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

  // Meridian runs from the underside up the outside. Breaks are sharp unless
  // the caller supplies the outward normals of a smooth surface.
  function turnProfile(parent, label, profile, finish, sides = segments, smooth = []) {
    const position = [], normal = [], uv = [], index = [];
    let distance = 0;
    for (let row = 1; row < profile.length; row++) {
      const [r0, y0] = profile[row - 1], [r1, y1] = profile[row];
      const dr = r1 - r0, dy = y1 - y0;
      const length = Math.hypot(dr, dy);
      const start = position.length / 3;
      const slope = [dy / length, -dr / length];
      for (let i = 0; i <= sides; i++) {
        const angle = i * turn / sides;
        const sector = 2 * i * Math.sin(Math.PI / sides);
        for (const [r, y, v, n] of [
          [r0, y0, distance, smooth[row - 1] ?? slope],
          [r1, y1, distance + length, smooth[row] ?? slope],
        ]) {
          const p = polar(r, y, angle);
          position.push(...p);
          normal.push(...polar(n[0], n[1], angle));
          uv.push(...(dy === 0 ? [p[0], p[2]] : [r * sector, v]));
        }
        if (i === sides) continue;
        const a = start + 2 * i;
        if (r0 > 0) index.push(a, a + 2, a + 1);
        if (r1 > 0) index.push(a + 2, a + 3, a + 1);
      }
      distance += length;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return mesh(parent, label, geometry, finish);
  }

  function pin(parent, label, from, to, radius, finish, sides = 6) {
    const axis = new T.Vector3(...to).sub(new T.Vector3(...from));
    const length = axis.length();
    const node = turnProfile(parent, label, [[0, 0], [radius, 0], [radius, length], [0, length]],
      finish, sides);
    node.position.set(...from);
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  function plate(parent, label, outline, low, high, finish, bevel = 0, holes = []) {
    const vectors = (path) => path.map(([x, y]) => new T.Vector2(x, y));
    const shape = new T.Shape(vectors(outline));
    shape.holes = holes.map((path) => new T.Path(vectors(path)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: high - low - 2 * bevel, bevelEnabled: bevel > 0,
      bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1, steps: 1,
      UVGenerator: {
        generateTopUV(_geometry, vertices, ...face) {
          return face.map((i) => new T.Vector2(vertices[3 * i], vertices[3 * i + 1]));
        },
        generateSideWallUV(_geometry, vertices, ...face) {
          const points = face.map((i) => new T.Vector3().fromArray(vertices, 3 * i));
          const along = points[1].clone().sub(points[0]).normalize();
          const across = points[3].clone().sub(points[0]);
          across.addScaledVector(along, -across.dot(along)).normalize();
          return points.map((p) => {
            const delta = p.clone().sub(points[0]);
            return new T.Vector2(delta.dot(along), delta.dot(across));
          });
        },
      },
    });
    geometry.translate(0, 0, low + bevel);
    return mesh(parent, label, geometry, finish);
  }

  // Closed sweeps. The end disks lie inside the fittings, with the same
  // circumference vertices as the pipe so the sweeps weld without gaps.
  function tube(parent, label, points, radius, finish = 'steel', steps = 8) {
    const sides = 8;
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const tube = new T.TubeGeometry(path, steps, radius, sides, false);
    const { position: p, normal: n, uv: tex } = tube.attributes;
    const position = Array.from(p.array), normal = Array.from(n.array), uv = [];
    const index = Array.from(tube.index.array);
    const perimeter = 2 * sides * radius * Math.sin(Math.PI / sides);
    const length = path.getLength();
    for (let i = 0; i < tex.count; i++) uv.push(tex.getX(i) * length, tex.getY(i) * perimeter);
    for (const end of [0, 1]) {
      const center = path.getPointAt(end);
      const axis = path.getTangentAt(end).multiplyScalar(end ? 1 : -1);
      const start = position.length / 3;
      position.push(...center.toArray());
      normal.push(...axis.toArray());
      uv.push(0, 0);
      for (let i = 0; i < sides; i++) {
        const at = end * steps * (sides + 1) + i;
        position.push(p.getX(at), p.getY(at), p.getZ(at));
        normal.push(...axis.toArray());
        uv.push(radius * Math.cos(i * turn / sides), radius * Math.sin(i * turn / sides));
        const a = start + 1 + i, b = start + 1 + (i + 1) % sides;
        index.push(start, end ? b : a, end ? a : b);
      }
    }
    tube.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    tube.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    tube.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    tube.setIndex(index);
    return mesh(parent, label, tube, finish);
  }

  return { root, group, turnProfile, pin, plate, tube };
}

function clipped(x, y, width, height, cut) {
  const a = width / 2, b = height / 2;
  return [
    [-a + cut, -b], [a - cut, -b], [a, -b + cut], [a, b - cut],
    [a - cut, b], [-a + cut, b], [-a, b - cut], [-a, -b + cut],
  ].map(([u, v]) => [u + x, v + y]);
}

// Split orbit and a single displaced grain, stamped on the service cover.
function seal(s, parent, x, y, z, size) {
  const mark = s.group(parent, '微塵・離粒印', [x, y, z]);
  const shapes = [
    [[-0.53, -0.08], [-0.31, 0.33], [0.08, 0.43], [0.28, 0.32], [0.06, 0.25], [-0.24, 0.19], [-0.38, -0.08]],
    [[-0.31, -0.22], [-0.15, -0.22], [0.14, -0.16], [0.29, 0.06], [0.45, 0.09], [0.28, -0.29], [-0.14, -0.40]],
    [[0.40, 0.22], [0.52, 0.32], [0.63, 0.20], [0.52, 0.12]],
  ];
  for (const [i, shape] of shapes.entries()) {
    s.plate(mark, 'Stamp relief ' + (i + 1), shape.map(([u, v]) => [u * size, v * size]),
      0, size * 0.032, i === 2 ? 'dark_metal' : 'paint_b');
  }
}

function cover(s, parent, x, y, z, width, height, thick) {
  s.plate(parent, 'Pine-enamel valve lid', clipped(x, y, width, height, height * 0.17),
    z, z + thick, 'paint_b', thick * 0.17);
  s.plate(parent, 'Stamped aluminum nameplate', clipped(x, y, width * 0.58, height * 0.63, height * 0.09),
    z + thick * 0.86, z + thick * 1.23, 'bare_alu');
  seal(s, parent, x, y, z + thick * 1.22, Math.min(width * 0.40, height * 0.63));
}

function flange(s, r, h, low, seat, count) {
  s.turnProfile(s.root, 'Recessed satellite interface', [
    [0, low], [seat, low], [seat, h * 0.90], [r * 0.93, h * 0.914],
    [r, h * 0.947], [r, h], [r * 0.75, h], [r * 0.71, h * 0.961], [0, h * 0.961],
  ], 'bare_alu');
  for (let i = 0; i < count; i++) {
    const a = (i + 0.5) * turn / count;
    s.pin(s.root, 'Captive shoulder screw', polar(r * 0.83, h * 0.916, a),
      polar(r * 0.83, h * 0.895, a), Math.min(r * 0.040, h * 0.037), 'steel');
  }
}

function mote(T, { h }, r0, r1) {
  const s = shop(T, '微塵・澄屑');
  const { root, turnProfile, pin, plate, tube } = s;
  const waist = r0 * 0.46;
  const flangeLift = Math.min(h, r1);
  const jacket = [
    [r0, 0], [r0 * 0.992, h * 0.025], [r0 * 0.946, h * 0.102],
    [r0 * 0.861, h * 0.207], [r0 * 0.728, h * 0.317],
    [r0 * 0.558, h * 0.416], [waist, h * 0.487], [waist, h * 0.562],
  ];
  const liner = jacket.map(([r, y]) => [r - r0 * 0.047, y]);
  turnProfile(root, 'Thin drawn bell and rolled exit lip',
    [...jacket, ...liner.toReversed(), jacket[0]], 'heat_metal');
  turnProfile(root, 'Injector body and welded transition', [
    [0, h * 0.551], [waist * 0.95, h * 0.551], [waist * 1.10, h * 0.58],
    [waist * 1.22, h * 0.624], [waist * 1.22, h * 0.83], [waist * 1.49, h * 0.87],
    [waist * 1.49, h * 0.931], [0, h * 0.931],
  ], 'steel');
  flange(s, r1, h, h * 0.86, waist * 1.41, 8);
  for (const a of [0.72, 2.83, 4.92]) {
    const rib = s.group(root, 'Injector thrust web');
    rib.rotation.y = Math.PI / 2 - a;
    const t = flangeLift * 0.037;
    plate(rib, 'Chamfered load gusset', [
      [waist * 1.12, h * 0.714], [r1 * 0.43, h * 0.738],
      [r1 * 0.85, h * 0.922], [waist * 1.15, h * 0.923],
    ], -t / 2, t / 2, 'paint_a', t * 0.16);
  }
  const z = r1 * 0.51;
  plate(root, 'Offset propellant valve block', clipped(0, h * 0.735, r1 * 0.46, h * 0.20, h * 0.024),
    waist * 0.93, z, 'dark_metal', flangeLift * 0.018);
  cover(s, root, 0, h * 0.735, z - 0.001, r1 * 0.43, h * 0.15, flangeLift * 0.031);
  for (const [sign, endY] of [[-1, 0.624], [1, 0.805]]) {
    const start = [sign * r1 * 0.20, h * 0.72, z * 0.86];
    const union = [sign * r1 * 0.28, start[1], start[2]];
    pin(root, 'Hex tube union', start, union, r0 * 0.096, 'bare_alu');
    const end = [sign * waist * 0.46, h * endY, waist * 1.07];
    tube(root, 'Formed injector feed', [
      union, [sign * r1 * 0.39, h * (0.72 + sign * 0.026), z * 0.82],
      [sign * r1 * 0.40, h * (endY - sign * 0.022), z * 0.67],
      [sign * r1 * 0.29, h * endY, z * 0.58], end,
    ], r0 * 0.042, 'steel', 12);
  }
  return root;
}

function ionS(T, { h }, r0, r1) {
  const s = shop(T, '微塵・疊弧');
  const { root, turnProfile, plate, pin, tube } = s;
  turnProfile(root, 'Splayed electrode rim and dark recess liner', [
    [r0 * 0.79, 0], [r0, 0], [r0, h * 0.055], [r0 * 0.95, h * 0.14],
    [r0 * 0.93, h * 0.36], [r0 * 0.82, h * 0.42], [r0 * 0.75, h * 0.42],
    [r0 * 0.83, h * 0.32], [r0 * 0.84, h * 0.11], [r0 * 0.79, 0],
  ], 'dark_metal');
  turnProfile(root, 'Ceramic grid isolation', [
    [r0 * 0.78, h * 0.29], [r0 * 0.87, h * 0.29], [r0 * 0.98, h * 0.38],
    [r0 * 0.98, h * 0.46], [r0 * 0.91, h * 0.53], [r0 * 0.78, h * 0.53],
    [r0 * 0.78, h * 0.29],
  ], 'ablator');
  turnProfile(root, 'Discharge chamber', [
    [0, h * 0.26], [r0 * 0.80, h * 0.26], [r0 * 0.86, h * 0.59],
    [r0 * 0.81, h * 0.80], [r0 * 0.64, h * 0.89], [0, h * 0.89],
  ], 'bare_alu');

  const holes = [];
  for (const row of [-3, -2, -1, 1, 2, 3]) {
    const count = Math.abs(row) === 3 ? 3 : 5;
    for (let col = 0; col < count; col++) {
      const x = (col - (count - 1) / 2) * r0 * 0.275 + Math.sign(row) * r0 * 0.045;
      holes.push(clipped(x, row * r0 * 0.174, r0 * 0.202, r0 * 0.084, r0 * 0.029));
    }
  }
  const disk = Array.from({ length: segments }, (_, i) => {
    const a = i * turn / segments;
    return [r0 * 0.865 * Math.cos(a), r0 * 0.865 * Math.sin(a)];
  });
  const grid = plate(root, 'Recessed slotted extraction grid', disk, 0, h * 0.016, 'steel', 0, holes);
  grid.rotation.x = Math.PI / 2;
  grid.position.y = h * 0.099;
  flange(s, r1, h, h * 0.801, r0 * 0.73, 10);

  for (const [i, a] of [0.15, 2.33, 4.20].entries()) {
    const pod = s.group(root, 'Electrode support and harness ' + (i + 1));
    pod.rotation.y = a;
    const face = r0 * (i === 0 ? 1.56 : 1.20);
    const width = r0 * (i === 0 ? 0.68 : 0.43);
    plate(pod, 'Stepped mounting cheek', clipped(0, h * 0.74, width, h * 0.33, h * 0.027),
      r0 * 0.73, face, 'paint_a', h * 0.011);
    if (i === 0) cover(s, pod, 0, h * 0.755, face - h * 0.003, width * 0.86, h * 0.19, h * 0.025);
    pin(pod, 'Cable gland', [0, h * 0.60, face * 0.91], [0, h * 0.548, face * 0.91],
      r0 * 0.105, 'dark_metal');
    tube(pod, 'Shielded high-voltage lead', [
      [0, h * 0.567, face * 0.91], [0, h * 0.474, face * 0.94],
      [-r0 * 0.15, h * 0.415, r0 * 1.14], [-r0 * 0.15, h * 0.438, r0 * 0.93],
    ], r0 * 0.034, 'cable');
  }
  const z = r0 * 0.96;
  pin(root, 'Gas inlet ferrule', [r0 * 0.55, h * 0.75, z], [r0 * 0.73, h * 0.75, z],
    r0 * 0.077, 'steel');
  tube(root, 'Stainless chamber feed', [
    [r0 * 0.66, h * 0.75, z], [r0 * 1.14, h * 0.69, z],
    [r0 * 1.07, h * 0.534, r0 * 0.51], [r0 * 0.77, h * 0.528, r0 * 0.32],
  ], r0 * 0.039);
  return root;
}

function shoe(s, h, width, thick) {
  const { root, plate, pin } = s;
  plate(root, 'Flat spacecraft mounting shoe', clipped(0, h / 2, width, h * 0.65, width * 0.12),
    0, thick, 'paint_a', thick * 0.16);
  for (const sign of [-1, 1]) {
    const x = sign * width * 0.33;
    for (const y of [h * 0.25, h * 0.75]) {
      pin(root, 'Mounting shoe screw', [x, y, thick * 0.92], [x, y, thick * 1.23], width * 0.065, 'steel');
    }
    const web = plate(root, 'Tapered mounting saddle', [
      [thick * 0.78, h * 0.31], [thick * 2.62, h * 0.42],
      [thick * 2.62, h * 0.58], [thick * 0.78, h * 0.69],
    ], -thick * 0.21, thick * 0.21, 'bare_alu');
    web.rotation.y = -Math.PI / 2;
    web.position.x = x * 0.55;
  }
}

function gas(T, { h, depth, side, bottomMount }, r0, r1) {
  const s = shop(T, '微塵・迴簧');
  const radius = Math.max(r0, r1);
  const lateral = side && !bottomMount;
  const center = lateral ? depth - radius : 0;
  if (lateral) shoe(s, h, radius * 1.58, center * 0.32);
  const head = s.group(s.root, 'Opposed cold-gas cartridge', [0, 0, center]);
  for (const [i, r] of [r0, r1].entries()) {
    const cup = s.group(head, i === 0 ? 'Lower jet' : 'Upper jet', [0, i * h, 0]);
    cup.rotation.z = i * Math.PI;
    const knee = i === 0 ? 0.75 : 0.67;
    s.turnProfile(cup, 'Rolled nozzle wall and recessed throat', [
      [r, 0], [r, h * 0.022], [r * knee, h * 0.112], [r * 0.37, h * 0.223],
      [r * 0.37, h * 0.35], [r * 0.25, h * 0.35], [r * 0.25, h * 0.207],
      [r * (knee - 0.088), h * 0.105], [r * 0.91, 0], [r, 0],
    ], 'steel');
  }
  s.plate(head, 'Cross-drilled duplex valve block', clipped(0, h * 0.50, radius * 1.30, h * 0.34, h * 0.032),
    -radius * 0.53, radius * 0.53, 'dark_metal', radius * 0.064);
  cover(s, head, 0, h * 0.51, radius * 0.52, radius * 1.12, h * 0.19, radius * 0.096);
  for (const sign of [-1, 1]) {
    const from = [sign * radius * 0.49, h * 0.52, radius * 0.21];
    const x = sign * radius;
    s.pin(head, 'Valve union', from, [x * 0.76, from[1], from[2]], radius * 0.108, 'bare_alu');
    s.tube(head, 'Bent stainless feed leg', [
      [x * 0.73, from[1], from[2]], [x * 0.80, h * (0.52 + sign * 0.11), radius * 0.21],
      [x * 0.47, h * (0.5 + sign * 0.212), radius * 0.21],
      [x * 0.27, h * (0.5 + sign * 0.216), radius * 0.14],
    ], radius * 0.048, 'steel', 5);
  }
  return s.root;
}

function gasB(T, { h, depth, side, bottomMount }, r0, r1) {
  const s = shop(T, '微塵・凝珠');
  const radius = Math.max(r0, r1);
  const lateral = side && !bottomMount;
  const center = lateral ? depth - radius : 0;
  if (lateral) shoe(s, h, radius * 1.00, center * 0.17);
  const tank = s.group(s.root, 'Welded pressure vessel assembly', [0, 0, center]);
  const height = h * 0.463;
  const angles = Array.from({ length: 15 }, (_, i) => Math.PI * i / 14);
  angles.splice(7, 1, Math.PI / 2 - 0.028, Math.PI / 2, Math.PI / 2 + 0.028);
  const profile = angles.map((a, i) => [
    i === 0 || i === angles.length - 1 ? 0 : radius * Math.sin(a) * (i === 8 ? 1 : 0.995),
    h * 0.5 - height * Math.cos(a),
  ]);
  const normals = angles.map((a) => {
    const r = Math.sin(a) / radius, y = -Math.cos(a) / height;
    const len = Math.hypot(r, y);
    return [r / len, y / len];
  });
  s.turnProfile(tank, 'Spun hemispheres with raised equatorial weld', profile, 'steel', segments, normals);
  const foot = lateral ? radius * 0.185 : r0;
  s.turnProfile(tank, 'Lower pole boss', [
    [0, 0], [foot, 0], [foot, h * 0.024], [radius * 0.16, h * 0.059], [0, h * 0.059],
  ], 'bare_alu');
  s.pin(tank, 'Charge valve hex and upper pole boss', [0, h * 0.924, 0], [0, h, 0],
    lateral ? radius * 0.18 : r1, 'paint_b', lateral ? 6 : segments);
  s.pin(tank, 'Axial valve take-off', [0, h * 0.955, 0], [0, h * 0.955, radius * 0.29],
    radius * 0.072, 'bare_alu');

  const z = radius * 0.949;
  s.plate(tank, 'Shaped cylinder tag saddle', clipped(0, h * 0.74, radius * 0.56, h * 0.112, h * 0.015),
    radius * 0.75, z, 'dark_metal', h * 0.004);
  cover(s, tank, 0, h * 0.74, z - h * 0.003, radius * 0.52, h * 0.088, h * 0.012);
  s.pin(tank, 'Charge check-valve union', [0, h * 0.773, radius * 0.89],
    [0, h * 0.809, radius * 0.87], radius * 0.075, 'bare_alu');
  s.tube(tank, 'Formed stainless charge line', [
    [0, h * 0.955, radius * 0.26], [0, h * 0.941, radius * 0.51],
    [0, h * 0.868, radius * 0.73], [0, h * 0.783, radius * 0.89],
  ], radius * 0.033, 'steel', 7);
  return s.root;
}

export const parts = { mote, ionS, gas, gasB };
