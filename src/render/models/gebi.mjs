const TAU = 2 * Math.PI;
const materialsByThree = new WeakMap();

function material(T, name) {
  if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
  const materials = materialsByThree.get(T);
  if (!materials.has(name)) materials.set(name, new T.MeshStandardMaterial({ name }));
  return materials.get(name);
}

function group(T, parent, name, position = [0, 0, 0]) {
  const node = new T.Group();
  node.name = name;
  node.position.set(...position);
  parent?.add(node);
  return node;
}

function mesh(T, parent, name, geometry, finish) {
  const node = new T.Mesh(geometry, material(T, finish));
  node.name = name;
  parent.add(node);
  return node;
}

function vector(T, point) {
  return new T.Vector3(...point);
}

function surface(T, parent, name, finish) {
  const positions = [];
  const uvs = [];
  function face(points, map) {
    for (let corner = 1; corner < points.length - 1; corner++) {
      for (const index of [0, corner, corner + 1]) {
        positions.push(...points[index]);
        uvs.push(...map[index]);
      }
    }
  }
  function finishMesh() {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uvs, 2));
    geometry.computeVertexNormals();
    return mesh(T, parent, name, geometry, finish);
  }
  return { face, finishMesh };
}

// Counterclockwise perimeter in XY. The bevel follows the true offset of each edge.
function plate(T, parent, name, outline, back, front, bevel, finish) {
  const inset = outline.map(([x, y], i) => {
    const [px, py] = outline.at(i - 1);
    const [nx, ny] = outline[(i + 1) % outline.length];
    const before = [py - y, x - px];
    const after = [y - ny, nx - x];
    const a = Math.hypot(...before);
    const b = Math.hypot(...after);
    const cosine = (before[0] * after[0] + before[1] * after[1]) / (a * b);
    const offset = bevel / (1 + cosine);
    return [x + offset * (before[0] / a + after[0] / b),
      y + offset * (before[1] / a + after[1] / b)];
  });
  const { face, finishMesh } = surface(T, parent, name, finish);
  face([...inset].reverse().map(([x, y]) => [x, y, back]), [...inset].reverse());
  face(inset.map(([x, y]) => [x, y, front]), inset);
  const rings = [[inset, back], [outline, back + bevel], [outline, front - bevel], [inset, front]];
  for (let row = 0; row < rings.length - 1; row++) {
    const [lower, z0] = rings[row];
    const [upper, z1] = rings[row + 1];
    for (let i = 0; i < outline.length; i++) {
      const j = (i + 1) % outline.length;
      const [x, y] = lower[i];
      const [nx, ny] = lower[j];
      const [tx, ty] = upper[i];
      const width = Math.hypot(nx - x, ny - y);
      const upperWidth = Math.hypot(upper[j][0] - tx, upper[j][1] - ty);
      const shift = ((tx - x) * (nx - x) + (ty - y) * (ny - y)) / width;
      const slope = Math.hypot(tx - x, ty - y, z1 - z0);
      const rise = Math.sqrt(Math.max(0, slope ** 2 - shift ** 2));
      face([[x, y, z0], [nx, ny, z0], [...upper[j], z1], [tx, ty, z1]],
        [[0, 0], [width, 0], [shift + upperWidth, rise], [shift, rise]]);
    }
  }
  return finishMesh();
}

function block(T, parent, name, center, size, clip, bevel, finish) {
  const [x, y, z] = center;
  const [w, h, depth] = size.map((n) => n / 2);
  const outline = [[-w + clip, -h], [w - clip, -h], [w, -h + clip],
    [w, h - clip], [w - clip, h], [-w + clip, h], [-w, h - clip], [-w, -h + clip]];
  const node = plate(T, parent, name, outline, -depth, depth, bevel, finish);
  node.position.set(x, y, z);
  return node;
}

function axial(T, parent, name, from, to, bottomRadius, finish, topRadius = bottomRadius, sides = 48) {
  const start = vector(T, from);
  const direction = vector(T, to).sub(start);
  const length = direction.length();
  const geometry = new T.CylinderGeometry(topRadius, bottomRadius, length, sides);
  const pos = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) {
    if (i < 2 * (sides + 1)) {
      const radius = i <= sides ? topRadius : bottomRadius;
      uv.setXY(i, uv.getX(i) * TAU * radius, uv.getY(i) * Math.hypot(length, topRadius - bottomRadius));
    } else {
      uv.setXY(i, pos.getX(i), pos.getZ(i));
    }
  }
  const node = mesh(T, parent, name, geometry, finish);
  node.position.copy(start.addScaledVector(direction, 0.5));
  node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return node;
}

function revolve(T, parent, name, profile, finish, axis = 'z') {
  const segments = 48;
  const geometry = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), segments);
  const uv = geometry.getAttribute('uv');
  const distances = [0];
  for (let row = 1; row < profile.length; row++) {
    const [r, y] = profile[row];
    const [pr, py] = profile[row - 1];
    distances.push(distances[row - 1] + Math.hypot(r - pr, y - py));
  }
  for (let column = 0; column <= segments; column++) {
    for (let row = 0; row < profile.length; row++) {
      uv.setXY(column * profile.length + row,
        column / segments * TAU * profile[row][0], distances[row]);
    }
  }
  const node = mesh(T, parent, name, geometry, finish);
  if (axis === 'z') node.rotation.x = Math.PI / 2;
  return node;
}

function hose(T, parent, name, points, radius, finish = 'cable') {
  const path = new T.CatmullRomCurve3(points.map((p) => vector(T, p)));
  const geometry = new T.TubeGeometry(path, 9, radius, 6);
  const uv = geometry.getAttribute('uv');
  const length = path.getLength();
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * length, uv.getY(i) * TAU * radius);
  }
  return mesh(T, parent, name, geometry, finish);
}

function link(T, parent, name, from, to, width, thickness, finish, flange = 1) {
  const start = vector(T, from);
  const direction = vector(T, to).sub(start);
  const length = direction.length();
  const w = width / 2;
  const l = length / 2;
  const outline = [[-w * 0.72, -l], [w * 0.72, -l], [w, -l * 0.67],
    [w * flange, l * 0.65], [w * flange * 0.72, l], [-w * flange * 0.72, l],
    [-w * flange, l * 0.65], [-w, -l * 0.67]];
  const node = plate(T, parent, name, outline, -thickness / 2, thickness / 2,
    Math.min(width, thickness, length) * 0.13, finish);
  node.position.copy(start.addScaledVector(direction, 0.5));
  node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), direction.normalize());
  return node;
}

function bolt(T, parent, x, y, z, size) {
  return axial(T, parent, 'Captive hex fastener', [x, y, z], [x, y, z + size * 0.46],
    size, 'steel', size * 0.9, 6);
}

function mark(T, parent, at, size, tilt = 0) {
  const stamp = group(T, parent, '戈壁・斷脊印', at);
  stamp.rotation.x = tilt;
  const shapes = [
    [[-1, -0.44], [-0.55, -0.44], [0.08, 0.48], [-0.34, 0.48]],
    [[-0.33, -0.44], [0.16, -0.44], [0.37, -0.09], [-0.09, -0.09]],
    [[0.34, -0.44], [0.96, -0.44], [0.49, 0.48], [0.28, 0.17], [0.58, -0.21], [0.48, -0.21]],
  ];
  for (const [i, shape] of shapes.entries()) {
    // The last stroke has an open notch, built as two convex die segments.
    const outlines = i === 2 ? [shape.slice(1, 5), [shape[0], shape[1], shape[4], shape[5]]] : [shape];
    for (const outline of outlines) {
      plate(T, stamp, 'Raised ridge stroke ' + (i + 1), outline.map(([x, y]) => [x * size, y * size]),
        0, size * 0.033, size * 0.005, 'paint_b');
    }
  }
}

function mountingShoe(T, root, d, r0, r1) {
  const { h, depth } = d;
  const neck = Math.min(r0, r1);
  const front = Math.min(depth * 0.19, 0.115);
  const outline = [[-r0, 0], [r0, 0], [r0, h * 0.12], [neck * 0.72, h * 0.23],
    [neck * 0.72, h * 0.72], [r1, h * 0.84], [r1, h], [-r1, h],
    [-r1, h * 0.84], [-neck * 0.72, h * 0.72], [-neck * 0.72, h * 0.23], [-r0, h * 0.12]];
  // The mounting face is continuous. Its outline is concave at the neck.
  const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
  const bevel = Math.min(neck * 0.09, front * 0.08);
  const geometry = new T.ExtrudeGeometry(shape, {
    depth: front - 2 * bevel, bevelEnabled: true, bevelThickness: bevel, bevelSize: -bevel,
    bevelSegments: 1,
    UVGenerator: {
      generateTopUV(_geometry, vertices, a, b, c) {
        return [a, b, c].map((i) => new T.Vector2(vertices[i * 3], vertices[i * 3 + 1]));
      },
      generateSideWallUV(_geometry, vertices, a, b, c, e) {
        const points = [a, b, c, e].map((i) => new T.Vector3(...vertices.slice(i * 3, i * 3 + 3)));
        const along = points[1].clone().sub(points[0]).normalize();
        const across = points[3].clone().sub(points[0]);
        across.addScaledVector(along, -across.dot(along)).normalize();
        const origin = points[0].clone();
        return points.map((p) => {
          p.sub(origin);
          return new T.Vector2(p.dot(along), p.dot(across));
        });
      },
    },
  });
  geometry.translate(0, 0, bevel);
  mesh(T, root, 'Keyed hull mounting shoe', geometry, 'paint_a');
  for (const [y, radius] of [[h * 0.075, r0], [h * 0.92, r1]]) {
    for (const sign of [-1, 1]) bolt(T, root, sign * radius * 0.64, y, front, Math.min(radius * 0.16, 0.021));
  }
  mark(T, root, [0, h * 0.925, front], Math.min(r1 * 0.35, h * 0.045));
  return front;
}

function chassis(T, d) {
  const root = group(T, null, '戈壁・礫盤探測底盤');
  const [w, l] = d.box;
  const h = d.h;
  const horizontal = group(T, root, 'Monocoque and equipment decks', [0, 0, 0]);
  horizontal.rotation.x = -Math.PI / 2;
  block(T, horizontal, 'Faceted monocoque tub', [0, 0, h * 0.44],
    [w * 1.78, l * 1.89, h * 0.48], w * 0.19, h * 0.045, 'paint_a');
  block(T, horizontal, 'Full-length belly skid', [0, 0, h * 0.13],
    [w * 1.49, l * 1.67, h * 0.26], w * 0.18, h * 0.036, 'dark_metal');
  block(T, horizontal, 'Gasket under service deck', [0, 0, h * 0.68],
    [w * 1.76, l * 1.85, h * 0.075], w * 0.19, h * 0.012, 'rubber');
  block(T, horizontal, 'Removable upper deck', [0, 0, h * 0.74],
    [w * 1.83, l * 1.89, h * 0.09], w * 0.21, h * 0.016, 'paint_a');
  for (const sign of [-1, 1]) {
    block(T, horizontal, 'Forged end impact beam', [0, sign * l * 0.94, h * 0.46],
      [w * 1.60, l * 0.12, h * 0.20], l * 0.025, h * 0.02, 'dark_metal');
    block(T, horizontal, 'Battery cassette cover', [sign * w * 0.45, l * 0.16, h * 0.815],
      [w * 0.73, l * 0.88, h * 0.07], w * 0.13, h * 0.014, 'paint_a');
    for (const z of [-l * 0.59, l * 0.59]) {
      block(T, horizontal, 'Wheel hardpoint forging', [sign * w * 0.90, z, h * 0.48],
        [w * 0.20, l * 0.29, h * 0.40], w * 0.065, h * 0.021, 'paint_b');
      axial(T, root, 'Machined wheel locating boss', [sign * w * 0.91, h * 0.48, z],
        [sign * w, h * 0.48, z], h * 0.13, 'bare_alu');
    }
    link(T, root, 'Recessed side sill', [sign * w * 0.88, h * 0.49, -l * 0.43],
      [sign * w * 0.88, h * 0.49, l * 0.43], w * 0.17, h * 0.12, 'dark_metal');
    block(T, root, 'Forward navigation lamp', [sign * w * 0.49, h * 0.47, l * 0.979],
      [w * 0.27, h * 0.085, l * 0.020], h * 0.020, h * 0.006, 'light');
  }
  block(T, horizontal, 'Armored flight computer', [0, -l * 0.56, h * 0.885],
    [w * 0.87, l * 0.48, h * 0.16], w * 0.13, h * 0.038, 'paint_a');
  for (let i = -2; i <= 2; i++) {
    block(T, horizontal, 'Computer heat spreader fin', [i * w * 0.115, -l * 0.54, h * 0.9825],
      [w * 0.050, l * 0.21, h * 0.035], h * 0.008, h * 0.003, 'bare_alu');
  }
  for (const x of [-w * 0.68, w * 0.68]) {
    for (const y of [-l * 0.24, l * 0.50, l * 0.77]) bolt(T, horizontal, x, y, h * 0.79, h * 0.024);
  }
  mark(T, horizontal, [0, -l * 0.68, h * 0.965], w * 0.09);
  return root;
}

const wheelDesigns = {
  gearW: { name: '戈壁・泊石滑行輪', hub: 0.47, width: 1, mode: 'brake' },
  roll1: { name: '戈壁・砂針電驅輪', hub: 0.43, width: 1, mode: 'compact' },
  roll2: { name: '戈壁・疊丘越野輪', hub: 0.51, width: 1, mode: 'trail' },
  roll3: { name: '戈壁・礫柵網輪', hub: 0.48, width: 1, mode: 'mesh' },
  gearL: { name: '戈壁・並壑雙起落輪', hub: 0.53, width: 1, mode: 'twin' },
};

function wheelPoint(radius, angle, z) {
  return [radius * Math.sin(angle), -radius * Math.cos(angle), z];
}

function treadStrip(T, parent, name, r, inner, a, b, z0, z1, sweep, finish) {
  const { face, finishMesh } = surface(T, parent, name, finish);
  const points = [[a, z0], [b, z0], [b + sweep, z1], [a + sweep, z1]];
  const outer = points.map(([angle, z]) => wheelPoint(r, angle, z));
  const base = points.map(([angle, z]) => wheelPoint(inner, angle, z));
  const uv = points.map(([angle, z]) => [r * (angle - a), z - z0]);
  face(outer, uv);
  face([...base].reverse(), [...uv].reverse());
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    const width = Math.hypot(uv[j][0] - uv[i][0], uv[j][1] - uv[i][1]);
    face([base[i], base[j], outer[j], outer[i]], [[0, 0], [width, 0], [width, r - inner], [0, r - inner]]);
  }
  return finishMesh();
}

function rubberTyre(T, spin, r, hub, half, mode) {
  const shoulder = mode === 'trail' ? 0.92 : 0.95;
  const bead = [[hub * 0.99, -half], [r * 0.79, -half], [r * shoulder, -half * 0.81],
    [r * 0.987, -half * 0.52], [r * 0.987, half * 0.52], [r * shoulder, half * 0.81],
    [r * 0.79, half], [hub * 0.99, half]];
  revolve(T, spin, 'Molded tyre sidewalls and bead', bead, 'rubber');
  if (mode === 'trail' || mode === 'compact') {
    const count = mode === 'trail' ? 24 : 12;
    const pitch = TAU / count;
    for (let i = 0; i < count; i++) {
      const a = i * pitch;
      const span = pitch * (mode === 'trail' ? 0.47 : 0.29);
      treadStrip(T, spin, 'Inboard traction block', r, r * 0.91, a, a + span,
        -half * 0.76, -half * 0.05, pitch * 0.34, 'rubber');
      treadStrip(T, spin, 'Outboard traction block', r, r * 0.91, a + pitch * 0.34,
        a + pitch * 0.34 + span, half * 0.05, half * 0.76, -pitch * 0.34, 'rubber');
    }
  }
  if (mode === 'brake' || mode === 'twin') {
    for (const z of [-half * 0.28, half * 0.28]) {
      revolve(T, spin, 'Continuous runway tread rib', [
        [r * 0.986, z - half * 0.045], [r, z - half * 0.028],
        [r, z + half * 0.028], [r * 0.986, z + half * 0.045],
      ], 'rubber');
    }
  }
}

function meshTyre(T, spin, r, hub, half) {
  for (const sign of [-1, 1]) {
    const z = sign * half * 0.87;
    revolve(T, spin, 'Rolled lattice shoulder rail', [
      [r * 0.92, z - half * 0.13], [r * 0.99, z - half * 0.11], [r, z],
      [r * 0.99, z + half * 0.11], [r * 0.92, z + half * 0.13],
      [r * 0.915, z], [r * 0.92, z - half * 0.13],
    ], 'steel');
    for (let i = 0; i < 8; i++) {
      const a = i * TAU / 8 + sign * 0.12;
      link(T, spin, 'Forged lattice wheel spoke', wheelPoint(hub * 0.92, a, z * 0.31),
        wheelPoint(r * 0.94, a + sign * 0.15, z), r * 0.145, r * 0.052, 'paint_a', 0.62);
    }
  }
  const pitch = TAU / 32;
  for (let i = 0; i < 32; i++) {
    const a = i * pitch;
    for (const sign of [-1, 1]) {
      treadStrip(T, spin, 'Crossed spring steel lattice band', r * (sign > 0 ? 1 : 0.98),
        r * (sign > 0 ? 0.978 : 0.958), a, a + pitch * 0.24,
        -half * 0.88, half * 0.88, sign * pitch * 0.68, 'steel');
    }
  }
}

function wheel(T, d, r0, r1, design) {
  const { h, depth, roll: { r, off } } = d;
  const root = group(T, null, design.name);
  const front = mountingShoe(T, root, d, r0, r1);
  const y = h / 2 - 0.4 * r;
  const half = (depth - off) * design.width;
  const hub = design.hub * r;
  const steer = group(T, root, 'steer', [0, y, off]);
  const spin = group(T, steer, 'spin');

  const aircraft = design.mode === 'brake' || design.mode === 'twin';
  const cross = Math.min(r0 * 0.49, r * 0.33);
  const upper = h * (aircraft ? 0.82 : 0.65);
  const top = [0, upper, front * 0.84];
  const joint = [0, y, Math.max(front, off - half * 0.43)];
  if (design.mode === 'compact') {
    link(T, root, 'Single offset trailing link', top, joint, cross * 2.3, r * 0.21, 'paint_b', 0.66);
  } else {
    for (const sign of [-1, 1]) {
      link(T, root, aircraft ? 'Forged torque-scissor cheek' : 'Wide-track trailing arm',
        [sign * cross, upper, front * 0.75], [sign * cross * 0.72, y, joint[2]],
        cross * 0.80, r * 0.16, 'paint_b', 0.68);
    }
  }
  const shoulder = [0, y + (upper - y) * 0.49, (top[2] + joint[2]) / 2];
  axial(T, root, aircraft ? 'Exposed oleo barrel' : 'Damper pressure barrel',
    shoulder, top, r * 0.13, 'bare_alu');
  axial(T, root, 'Damper sliding rod', joint, shoulder, r * 0.062, 'steel');
  axial(T, steer, aircraft ? 'Stationary brake carrier' : 'Sealed drive carrier',
    [0, 0, joint[2] - off], [0, 0, -half * 0.16], hub * 0.59, 'dark_metal');
  if (design.mode !== 'compact') {
    hose(T, root, aircraft ? 'Brake hydraulic line' : 'Damper return line', [
      [cross * 0.51, upper, front * 0.82], [cross * 1.18, upper - r * 0.12, front * 1.22],
      [cross * 0.98, shoulder[1] + r * 0.048, shoulder[2]],
      [0, shoulder[1] + r * 0.04, shoulder[2]],
    ], r * 0.023);
    const b = r * 0.095;
    const boot = revolve(T, steer, 'Folded steering joint dust boot', [
      [b * 0.75, -half * 0.59], [b * 1.25, -half * 0.54], [b * 0.78, -half * 0.49],
      [b * 1.25, -half * 0.44], [b * 0.78, -half * 0.39],
    ], 'rubber');
    boot.position.x = hub * 0.40;
  }

  const tyreOffsets = design.mode === 'twin' ? [-half * 0.56, half * 0.56] : [0];
  const tyreHalf = design.mode === 'twin' ? half * 0.44 : half;
  if (design.mode === 'twin') {
    axial(T, spin, 'Dual-wheel axle spacer', [0, 0, -half * 0.62], [0, 0, half * 0.62],
      hub * 0.57, 'steel');
  }
  for (const offset of tyreOffsets) {
    const rim = group(T, spin, 'Removable wheel assembly', [0, 0, offset]);
    if (design.mode === 'mesh') {
      meshTyre(T, rim, r, hub, tyreHalf);
    } else {
      rubberTyre(T, rim, r, hub, tyreHalf, design.mode);
    }
    axial(T, rim, aircraft ? 'Brake drum and rim barrel' : 'Hub reduction casing',
      [0, 0, -tyreHalf], [0, 0, tyreHalf * 0.90], hub, 'bare_alu', hub * 1.025);
    axial(T, rim, 'Recessed axle end cap', [0, 0, tyreHalf * 0.89], [0, 0, tyreHalf * 0.99],
      hub * 0.65, 'paint_a', hub * 0.54);
    for (let i = 0; i < (design.mode === 'compact' ? 4 : 8); i++) {
      const angle = TAU * i / (design.mode === 'compact' ? 4 : 8);
      const [x, yy] = wheelPoint(hub * 0.81, angle, 0);
      bolt(T, rim, x, yy, tyreHalf * 0.899, Math.min(hub * 0.09, tyreHalf * 0.16));
    }
    mark(T, rim, [0, 0, tyreHalf * 0.99], Math.min(hub * 0.23, tyreHalf * 0.14));
  }
  return root;
}

const legDesigns = {
  legS: { name: '戈壁・沙棲折腳', spread: 0.095, pad: 0.14, braces: 1, folds: 2 },
  leg: { name: '戈壁・坳柱緩衝腳', spread: 0.14, pad: 0.20, braces: 2, folds: 4 },
  legL: { name: '戈壁・層岩承重腳', spread: 0.20, pad: 0.24, braces: 2, folds: 5 },
};

function landingLeg(T, d, r0, r1, design) {
  const root = group(T, null, design.name);
  const front = mountingShoe(T, root, d, r0, r1);
  const pivot = [0, 0.9 * d.h, 0.06];
  const leg = group(T, root, 'leg', pivot);
  leg.scale.setScalar(d.leg);
  const { spread, pad, braces, folds } = design;
  const reach = (d.depth - pivot[2]) / d.leg - pad;
  const at = (y) => -y * reach / 1.5;
  const barrelRadius = spread * 0.38;

  for (const sign of [-1, 1]) {
    link(T, root, 'Hull clevis ear', [sign * spread * d.leg, pivot[1] - d.h * 0.18, front * 0.6],
      [sign * spread * d.leg, pivot[1], pivot[2]],
      spread * d.leg * 0.53, Math.min(spread * d.leg * 0.44, 0.09), 'paint_b');
  }
  axial(T, leg, 'Pivot load pin', [-spread * 1.22, 0, 0], [spread * 1.22, 0, 0],
    Math.min(spread * 0.43, 0.054 / d.leg), 'steel');

  const spring = group(T, leg, 'Inclined exposed damper', [0, -0.12, at(-0.12)]);
  spring.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0),
    new T.Vector3(0, 1, -reach / 1.5).normalize());
  const slope = Math.hypot(1, reach / 1.5);
  axial(T, spring, 'Main oleo body', [0, -0.77 * slope, 0], [0, 0, 0], barrelRadius, 'bare_alu');
  axial(T, spring, 'Lower dust sleeve retaining collar',
    [0, -1.108 * slope, 0], [0, -1.080 * slope, 0],
    barrelRadius * 0.76, 'dark_metal', barrelRadius * 0.83);
  const profile = [[barrelRadius * 0.72, -1.10 * slope]];
  for (let i = 0; i <= folds; i++) {
    const y = (-1.10 + 0.35 * i / folds) * slope;
    profile.push([barrelRadius * 0.93, y + 0.014],
      [barrelRadius * 0.75, y + 0.035]);
  }
  revolve(T, spring, 'Convoluted cylinder dust sleeve', profile, 'rubber', 'y');
  for (let i = 0; i < braces; i++) {
    const sign = i === 0 ? -1 : 1;
    link(T, leg, 'Forged landing load link', [sign * spread * 0.79, -0.04, at(-0.04)],
      [sign * spread * 0.53, -1.25, at(-1.25)], spread * 0.60, spread * 0.54, 'paint_a', 0.72);
  }
  if (d.leg > 0.5) {
    hose(T, leg, 'Hydraulic return around pivot', [
      [spread * 0.61, -0.06, 0.025], [spread * 0.93, -0.18, at(-0.18) + spread * 0.61],
      [spread * 0.81, -0.58, at(-0.58) + spread * 0.51],
      [barrelRadius * 0.60, -0.69, at(-0.69) + barrelRadius * 0.72],
    ], spread * 0.12);
  }

  const rod = group(T, leg, 'rod');
  axial(T, rod, 'Hardened telescopic ram', [0, -1.53, at(-1.53)], [0, -0.012, at(-0.012)],
    barrelRadius * 0.7, 'steel');
  const foot = group(T, leg, 'foot', [0, -1.5, reach]);
  axial(T, foot, 'Ankle pin', [-spread * 0.49, 0, 0], [spread * 0.49, 0, 0],
    spread * 0.31, 'steel');
  const padPlane = group(T, foot, 'Articulated ground shoe');
  padPlane.rotation.x = -Math.PI / 2;
  block(T, padPlane, 'Beveled ground-contact plate', [0, 0, -0.025], [pad * 2.32, pad * 2, 0.05],
    pad * 0.26, 0.008, 'paint_b');
  if (d.leg > 0.5) {
    for (const sign of [-1, 1]) {
      block(T, padPlane, 'Removable ground shoe rib', [sign * pad * 0.62, 0, 0.013],
        [pad * 0.29, pad * 1.49, 0.027], 0.012, 0.004, 'bare_alu');
    }
  }
  return root;
}

function icePlant(T, d, r0, r1) {
  const root = group(T, null, '戈壁・霜餾取冰機');
  const front = mountingShoe(T, root, d, r0, r1);
  const { h, depth } = d;
  const size = Math.min(r0, r1);
  const mastZ = depth * 0.39;
  const toolZ = depth * 0.78;
  for (const sign of [-1, 1]) {
    block(T, root, 'Machined carriage guide', [sign * size * 0.61, h * 0.48, mastZ],
      [size * 0.19, h * 0.73, depth * 0.14], size * 0.029, size * 0.010, 'steel');
    for (const y of [h * 0.19, h * 0.78]) {
      link(T, root, 'Guide mast mounting web', [sign * size * 0.61, y, front * 0.76],
        [sign * size * 0.61, y, mastZ], size * 0.25, depth * 0.10, 'paint_b');
    }
  }
  axial(T, root, 'Feed actuator barrel', [0, h * 0.66, mastZ], [0, h * 0.83, mastZ],
    size * 0.16, 'bare_alu');
  axial(T, root, 'Feed actuator rod', [0, h * 0.48, mastZ], [0, h * 0.68, mastZ],
    size * 0.080, 'steel');
  block(T, root, 'Condenser and separator cover', [0, h * 0.875, depth * 0.62],
    [size * 1.83, h * 0.18, depth * 0.76], size * 0.15, depth * 0.023, 'paint_a');
  for (const sign of [-1, 1]) {
    for (let i = 0; i < 4; i++) {
      block(T, root, 'Condenser cooling fin', [sign * size * 0.91, h * (0.82 + i * 0.031), depth * 0.61],
        [size * 0.15, h * 0.013, depth * 0.46], size * 0.023, depth * 0.004, 'bare_alu');
    }
  }
  block(T, root, 'Proud instrument face', [0, h * 0.878, depth * 0.973],
    [size * 0.94, h * 0.072, depth * 0.034], size * 0.055, depth * 0.005, 'dark_metal');
  block(T, root, 'Process status window', [0, h * 0.895, depth * 0.995],
    [size * 0.52, h * 0.011, depth * 0.010], h * 0.003, h * 0.001, 'light');

  const feed = group(T, root, 'move_feed', [0, h * 0.49, mastZ]);
  block(T, feed, 'Sliding gearbox crosshead', [0, 0, depth * 0.16],
    [size * 1.37, h * 0.13, depth * 0.45], size * 0.13, depth * 0.014, 'paint_a');
  axial(T, feed, 'Rotary seal cartridge', [0, -h * 0.11, toolZ - mastZ], [0, h * 0.062, toolZ - mastZ],
    size * 0.33, 'dark_metal');
  const drill = group(T, feed, 'move_drill', [0, -h * 0.095, toolZ - mastZ]);
  axial(T, drill, 'Coring barrel', [0, -h * 0.335, 0], [0, 0, 0], size * 0.207, 'heat_metal');
  axial(T, drill, 'Tapered carbide cutter head', [0, -h * 0.385, 0], [0, -h * 0.32, 0],
    size * 0.11, 'heat_metal', size * 0.275);
  const flight = surface(T, drill, 'Twin helical chip extraction flights', 'steel');
  for (let start = 0; start < 2; start++) {
    for (let step = 0; step < 48; step++) {
      const section = (i, radius, lip) => {
        const angle = start * Math.PI + i * TAU * 2 / 48;
        return [radius * Math.cos(angle), -h * 0.324 + h * 0.31 * i / 48 + lip,
          -radius * Math.sin(angle)];
      };
      const scalars = [[size * 0.197, 0], [size * 0.325, h * 0.008],
        [size * 0.325, h * 0.015], [size * 0.197, h * 0.009]];
      for (let edge = 0; edge < scalars.length; edge++) {
        const a = scalars[edge];
        const b = scalars[(edge + 1) % scalars.length];
        const width = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const u = (radius) => Math.hypot(radius * TAU * 2, h * 0.31) / 48;
        flight.face([section(step, ...a), section(step + 1, ...a), section(step + 1, ...b),
          section(step, ...b)], [[0, 0], [u(a[0]), 0], [u(b[0]), width], [0, width]]);
        const endUV = (point) => [point[0], point[1]];
        if (step === 0 && edge === 0) {
          flight.face(scalars.map((point) => section(0, ...point)), scalars.map(endUV));
        }
        if (step === 47 && edge === 0) {
          const cap = [...scalars].reverse();
          flight.face(cap.map((point) => section(48, ...point)), cap.map(endUV));
        }
      }
    }
  }
  flight.finishMesh();
  for (const sign of [-1, 1]) {
    hose(T, root, sign > 0 ? 'Vapor return service loop' : 'Coolant supply service loop', [
      [sign * size * 0.55, h * 0.80, depth * 0.77],
      [sign * size * 0.94, h * 0.73, depth * 0.82],
      [sign * size * 0.91, h * 0.57, depth * 0.89],
      [sign * size * 0.55, h * 0.51, depth * 0.72],
    ], size * 0.072, 'steel');
  }
  return root;
}

function sampler(T, d, r0, r1) {
  const root = group(T, null, '戈壁・縫砂取樣臂');
  const front = mountingShoe(T, root, d, r0, r1);
  const { h, depth } = d;
  const width = Math.min(r0, r1);
  const pivot = [0, h * 0.74, depth * 0.28];
  const arm = group(T, root, 'arm', pivot);
  for (const sign of [-1, 1]) {
    link(T, root, 'Shoulder bearing cheek', [sign * width * 0.72, pivot[1], front * 0.7],
      [sign * width * 0.72, pivot[1], pivot[2]], width * 0.42, h * 0.09, 'paint_b');
  }
  axial(T, arm, 'Shoulder trunnion', [-width * 0.88, 0, 0], [width * 0.88, 0, 0],
    width * 0.44, 'steel');
  const elbowAt = [0, -h * 0.31, depth * 0.30];
  const elbow = group(T, arm, 'move_elbow', elbowAt);
  link(T, arm, 'Tapered upper arm forging', [0, 0, 0], elbowAt,
    width * 1.30, h * 0.12, 'paint_a', 0.66);
  axial(T, elbow, 'Sealed elbow pivot', [-width * 0.60, 0, 0], [width * 0.60, 0, 0],
    width * 0.42, 'dark_metal');
  const wrist = [0, -h * 0.25, depth * 0.30];
  link(T, elbow, 'Parallel wrist carrier', [0, 0, 0], wrist,
    width * 0.77, h * 0.081, 'paint_b', 0.66);
  axial(T, arm, 'Exposed miniature actuator', [width * 0.42, -h * 0.07, depth * 0.07],
    [width * 0.42, -h * 0.24, depth * 0.23], width * 0.19, 'bare_alu');
  hose(T, arm, 'Sensor harness in dust sleeve', [
    [-width * 0.45, -h * 0.045, depth * 0.012],
    [-width * 0.74, -h * 0.13, depth * 0.09],
    [-width * 0.59, -h * 0.27, depth * 0.24],
    [-width * 0.35, elbowAt[1], elbowAt[2]],
  ], width * 0.11);
  const scoop = group(T, elbow, 'move_scoop', wrist);
  block(T, scoop, 'Sealed sample cassette', [0, 0, depth * 0.058],
    [width * 1.13, h * 0.11, depth * 0.116], width * 0.15, h * 0.013, 'paint_a');
  for (const sign of [-1, 1]) {
    link(T, scoop, 'Forked sample jaw', [sign * width * 0.41, -h * 0.012, depth * 0.080],
      [sign * width * 0.64, -h * 0.072, depth * 0.106],
      width * 0.21, depth * 0.024, 'steel', 0.52);
  }
  // A flat sacrificial blade defines the forward envelope in the stowed pose.
  block(T, scoop, 'Scraper leading edge', [0, h * 0.01, depth * 0.11],
    [width * 0.83, h * 0.041, depth * 0.02], h * 0.008, h * 0.002, 'heat_metal');
  return root;
}

export const parts = {
  rover: chassis,
  leg: (T, d, r0, r1) => landingLeg(T, d, r0, r1, legDesigns.leg),
  legS: (T, d, r0, r1) => landingLeg(T, d, r0, r1, legDesigns.legS),
  legH: (T, d, r0, r1) => landingLeg(T, d, r0, r1, legDesigns.legL),
  legL: (T, d, r0, r1) => landingLeg(T, d, r0, r1, legDesigns.legL),
  gearW: (T, d, r0, r1) => wheel(T, d, r0, r1, wheelDesigns.gearW),
  roll1: (T, d, r0, r1) => wheel(T, d, r0, r1, wheelDesigns.roll1),
  roll2: (T, d, r0, r1) => wheel(T, d, r0, r1, wheelDesigns.roll2),
  roll3: (T, d, r0, r1) => wheel(T, d, r0, r1, wheelDesigns.roll3),
  gearL: (T, d, r0, r1) => wheel(T, d, r0, r1, wheelDesigns.gearL),
  mine: icePlant,
  arm: sampler,
};
