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

function revolve(T, parent, name, profile, finish, axis = 'y') {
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
  if (axis === 'x') node.rotation.z = -Math.PI / 2;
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

const designs = {
  gearN: { name: '戈壁・岬梭前起落架', barrel: 0.043, wheelHalf: 0.072, track: [0] },
  gearM: { name: '戈壁・雙礫主起落架', barrel: 0.063, wheelHalf: 0.086, track: [-0.191, 0.191] },
};

function mount(T, root, h, r0, r1, barrel) {
  const base = group(T, root, 'Fixed hull saddle');
  const width = Math.min(r0, r1);
  const inside = width * 0.54;
  for (const sign of [-1, 1]) {
    // The bearing rails keep the center open for the folding oleo.
    const outline = [[inside, 0], [r0, 0], [r1, h], [inside, h]]
      .map(([x, y]) => [sign * x, y]);
    if (sign < 0) outline.reverse();
    plate(T, base, 'Tapered hull mounting rail', outline, 0, 0.024, 0.004, 'paint_a');
    const x = sign * (inside + width) / 2;
    block(T, base, 'Forged trunnion bearing', [x, h / 2, 0.037],
      [width * 0.37, barrel * 1.75, 0.070], 0.008, 0.004, 'paint_b');
    for (const y of [h * 0.11, h * 0.89]) bolt(T, base, x, y, 0.024, width * 0.08);
    const door = group(T, root, sign < 0 ? 'Port bay door' : 'Starboard bay door',
      [sign * width * 0.83, h / 2, 0.027]);
    door.rotation.y = -sign * 1.02;
    const w = width * 0.83;
    const l = h * 0.44;
    const skin = [[0, -l], [w * 0.66, -l], [w, -l * 0.66], [w, l * 0.72],
      [w * 0.60, l], [0, l]].map(([u, v]) => [sign * u, v]);
    if (sign < 0) skin.reverse();
    plate(T, door, 'Faceted bay door skin', skin, 0, 0.012, 0.003, 'paint_a');
    for (const y of [-l * 0.52, l * 0.52]) {
      block(T, door, 'Bay door inner reinforcing rib', [sign * w * 0.45, y, 0.015],
        [w * 0.72, 0.014, 0.012], 0.004, 0.002, 'paint_b');
    }
    axial(T, door, 'Continuous bay door hinge', [0, -l * 0.70, 0.005], [0, l * 0.70, 0.005],
      0.009, 'steel');
  }
  const badge = group(T, base, '戈壁・雙稜印', [width * 0.76, h * 0.72, 0.024]);
  const strokes = [
    [[-1, -0.55], [-0.65, -0.55], [0.08, 0.58], [-0.38, 0.34]],
    [[-0.25, -0.55], [0.97, -0.55], [0.64, 0.43], [0.32, 0.12], [0.52, -0.27], [-0.06, -0.27]],
  ];
  const stamp = width * 0.16;
  for (const outline of [strokes[0], strokes[1].slice(1, 5),
    [strokes[1][0], strokes[1][1], strokes[1][4], strokes[1][5]]]) {
    plate(T, badge, 'Raised split-ridge stamp', outline.map(([x, y]) => [x * stamp, y * stamp]),
      0, 0.0012, 0.00023, 'paint_b');
  }
}

function oleo(T, strut, reach, b, pin) {
  axial(T, strut, 'Folding trunnion pin', [-pin, 0, 0], [pin, 0, 0], b * 0.50, 'steel');
  block(T, strut, 'Trunnion crown forging', [0, 0, 0.026],
    [b * 2.15, b * 1.44, 0.086], b * 0.31, 0.006, 'paint_b');
  const collar = reach * 0.44;
  axial(T, strut, 'Oleo pressure barrel', [0, 0, 0.035], [0, 0, collar], b, 'bare_alu', b * 0.92);
  axial(T, strut, 'Oleo seal gland', [0, 0, collar - 0.021], [0, 0, collar + 0.017],
    b * 1.12, 'dark_metal', b * 0.98);
  axial(T, strut, 'Exposed hard-chromed piston', [0, 0, collar], [0, 0, reach * 0.74], b * 0.54, 'steel');

  const bootProfile = [[b * 0.91, collar + 0.013]];
  for (let i = 0; i < 2; i++) {
    bootProfile.push([b * 1.02, collar + 0.026 + i * b * 0.57],
      [b * 0.71, collar + 0.040 + i * b * 0.57]);
  }
  const bootEnd = collar + 0.053 + b * 0.57;
  bootProfile.push([b * 0.59, bootEnd], [b * 0.52, bootEnd],
    [b * 0.52, collar + 0.013], bootProfile[0]);
  const boot = revolve(T, strut, 'Stepped oleo dust bellows', bootProfile, 'rubber');
  boot.rotation.x = Math.PI / 2;

  const upper = [0, -b * 0.86, reach * 0.35];
  const knee = [0, -b * 2.45, reach * 0.48];
  const lower = [0, -b * 0.50, reach * 0.62];
  link(T, strut, 'Upper forged torque arm', upper, knee, b * 1.10, b * 0.51, 'paint_a', 0.76);
  link(T, strut, 'Lower forged torque arm', knee, lower, b * 0.91, b * 0.48, 'paint_b', 0.71);
  for (const [x, y, z] of [upper, knee, lower]) {
    axial(T, strut, 'Torque arm crosspin', [x - b * 0.61, y, z], [x + b * 0.61, y, z],
      b * 0.25, 'steel');
  }
}

function steeringHead(T, steer, track, half, reach, r, b) {
  const fork = track.length === 1;
  const axleEnd = fork ? half + b * 0.91 : track[1] + half * 0.73;
  const shoulder = -reach * 0.29;
  block(T, steer, 'Keyed steering crown', [0, 0, shoulder + b * 0.21],
    [b * 1.89, b * 1.64, b * 1.05], b * 0.29, 0.006, 'paint_b');
  if (fork) {
    for (const sign of [-1, 1]) {
      link(T, steer, 'Splayed forged wheel fork', [sign * b * 0.42, 0, shoulder],
        [sign * (half + b * 0.72), 0, -r * 1.06], b * 1.12, b * 0.65, 'paint_a', 0.78);
      link(T, steer, 'Forged fork dropout', [sign * (half + b * 0.72), 0, -r * 1.08],
        [sign * (half + b * 0.72), 0, r * 0.045], b * 0.89, b * 0.62, 'paint_a', 0.79);
    }
  } else {
    link(T, steer, 'Central forged twin-wheel carrier', [0, 0, shoulder], [0, 0, r * 0.07],
      b * 2.01, b * 1.63, 'paint_a', 0.84);
  }
  axial(T, steer, 'Stationary wheel axle', [-axleEnd, 0, 0], [axleEnd, 0, 0], b * 0.57, 'steel');

  for (const sign of fork ? [1] : [-1, 1]) {
    const x = sign * (fork ? half + b * 0.28 : track[1] - half - b * 0.20);
    block(T, steer, 'Stationary brake caliper', [x, b * 1.12, -b * 0.24],
      [b * 0.50, b * 1.40, b * 1.05], b * 0.16, 0.004, 'dark_metal');
    const anchorX = fork ? sign * (half + b * 0.72) : sign * b * 0.67;
    link(T, steer, 'Forged brake reaction bracket', [anchorX, b * 0.16, -b * 0.25],
      [x, b * 0.85, -b * 0.25], b * 0.47, b * 0.43, 'paint_b');
    hose(T, steer, 'Brake hose from swivel to caliper', [
      [0, b * 0.73, shoulder],
      [sign * (Math.abs(x) + b * 0.28), b * 0.77, shoulder + b * 0.85],
      [sign * (Math.abs(x) + b * 0.28), b * 1.84, -b * 1.66],
      [x, b * 1.12, -b * 0.71],
    ], b * 0.095);
  }
}

function wheel(T, spin, offset, r, half, twin) {
  const rim = group(T, spin, 'Removable wheel assembly', [offset, 0, 0]);
  const hub = r * 0.50;
  const tyre = [[hub * 0.98, -half * 0.88], [r * 0.76, -half], [r * 0.94, -half * 0.85],
    [r, -half * 0.48], [r, -half * 0.25],
    [r * 0.974, -half * 0.18], [r * 0.974, half * 0.18], [r, half * 0.25],
    [r, half * 0.48], [r * 0.94, half * 0.85],
    [r * 0.76, half], [hub * 0.98, half * 0.88], [hub * 0.98, -half * 0.88]];
  revolve(T, rim, 'Molded runway tyre and recessed tread channel', tyre, 'rubber', 'x');
  revolve(T, rim, 'Machined wheel hub with recessed webs', [
    [hub * 0.25, -half * 0.72], [hub * 0.64, -half * 0.72], [hub * 1.04, -half * 0.89],
    [hub * 1.04, half * 0.89], [hub * 0.64, half * 0.72], [hub * 0.25, half * 0.72],
    [hub * 0.25, -half * 0.72],
  ], 'bare_alu', 'x');
  const brakeSide = twin ? -Math.sign(offset) : 1;
  const disc = [[hub * 0.75, half * 0.84], [hub * 0.80, half * 1.14],
    [hub * 0.33, half * 1.14], [hub * 0.33, half * 0.84], [hub * 0.75, half * 0.84]]
    .map(([radius, x]) => [radius, brakeSide * x]);
  if (brakeSide < 0) disc.reverse();
  revolve(T, rim, 'Hub-mounted brake rotor', disc, 'steel', 'x');
  const faces = twin ? [Math.sign(offset)] : [-1, 1];
  for (const sign of faces) {
    for (let i = 0; i < 6; i++) {
      const angle = TAU * i / 6;
      const y = hub * 0.62 * Math.cos(angle);
      const z = hub * 0.62 * Math.sin(angle);
      axial(T, rim, 'Captive wheel hub fastener', [sign * half * 0.72, y, z],
        [sign * half * 0.82, y, z], hub * 0.088, 'steel', hub * 0.075, 6);
    }
  }
}

function landingGear(T, d, r0, r1, design) {
  const { h, roll: { r, off } } = d;
  const { barrel, track, wheelHalf } = design;
  const pivotZ = 0.05;
  const reach = off - pivotZ;
  const root = group(T, null, design.name);
  mount(T, root, h, r0, r1, barrel);
  const strut = group(T, root, 'strut', [0, h / 2, pivotZ]);
  oleo(T, strut, reach, barrel, Math.min(r0, r1) * 0.83);
  hose(T, strut, 'Oleo supply line', [
    [barrel * 0.89, 0, reach * 0.13], [barrel * 1.21, barrel * 0.43, reach * 0.18],
    [barrel * 1.28, barrel * 0.43, reach * 0.34], [barrel * 0.96, 0, reach * 0.43],
  ], barrel * 0.103);
  hose(T, strut, 'Brake feed service loop', [
    [barrel * 0.67, barrel * 0.62, reach * 0.15], [barrel * 0.88, barrel * 0.89, reach * 0.39],
    [barrel * 0.86, barrel * 1.14, reach * 0.60], [0, barrel * 0.73, reach * 0.71],
  ], barrel * 0.109);
  const steer = group(T, strut, 'steer', [0, 0, reach]);
  steeringHead(T, steer, track, wheelHalf, reach, r, barrel);
  const spin = group(T, steer, 'spin');
  for (const offset of track) wheel(T, spin, offset, r, wheelHalf, track.length > 1);
  return root;
}

export const parts = {
  gearN: (T, d, r0, r1) => landingGear(T, d, r0, r1, designs.gearN),
  gearM: (T, d, r0, r1) => landingGear(T, d, r0, r1, designs.gearM),
};

