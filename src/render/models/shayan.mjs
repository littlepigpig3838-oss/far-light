// Shayan running gear. Dimensions and texture coordinates are in metres.
const turn = 2 * Math.PI;
const materialsByThree = new WeakMap();

function workshop(T, name) {
  const root = new T.Group();
  root.name = name;
  if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
  const materials = materialsByThree.get(T);

  function group(parent, label, x = 0, y = 0, z = 0) {
    const node = new T.Group();
    node.name = label;
    node.position.set(x, y, z);
    parent.add(node);
    return node;
  }

  function mesh(parent, label, geometry, finish) {
    if (!materials.has(finish)) materials.set(finish, new T.MeshStandardMaterial({ name: finish }));
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = label;
    parent.add(node);
    return node;
  }

  function plate(parent, label, outline, lo, hi, finish, bevel = 0, holes = []) {
    if (hi < lo) [lo, hi] = [hi, lo];
    bevel = Math.min(bevel, (hi - lo) * 0.4);
    const path = (points, Path) => new Path(points.map(([x, y]) => new T.Vector2(x, y)));
    const shape = path(outline, T.Shape);
    shape.holes = holes.map((points) => path(points, T.Path));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: hi - lo - 2 * bevel, steps: 1, bevelEnabled: bevel > 0,
      bevelSize: bevel, bevelThickness: bevel, bevelSegments: 1,
      UVGenerator: {
        generateTopUV(_geometry, vertices, a, b, c) {
          return [a, b, c].map((i) => new T.Vector2(vertices[3 * i], vertices[3 * i + 1]));
        },
        generateSideWallUV(_geometry, vertices, a, b, c, d) {
          const points = [a, b, c, d].map((i) => new T.Vector3().fromArray(vertices, 3 * i));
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
    geometry.translate(0, 0, lo + bevel);
    return mesh(parent, label, geometry, finish);
  }

  function pin(parent, label, from, to, radius, finish, sides = 48, tip = radius) {
    const start = new T.Vector3(...from);
    const axis = new T.Vector3(...to).sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        uv.setXY(i, uv.getX(i) * turn * (i <= sides ? tip : radius),
          uv.getY(i) * Math.hypot(length, radius - tip));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const node = mesh(parent, label, geometry, finish);
    node.position.copy(start.addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  function cable(parent, label, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const geometry = new T.TubeGeometry(curve, 10, radius, 6);
    const uv = geometry.getAttribute('uv');
    const length = curve.getLength();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 6 * radius);
    }
    return mesh(parent, label, geometry, 'cable');
  }

  function drum(parent, radius, width, bevel) {
    const lip = radius - bevel;
    const contour = [[lip, -width], [radius, -width + bevel], [radius, width - bevel], [lip, width]];
    const geometry = new T.LatheGeometry(contour.map(([r, z]) => new T.Vector2(r, z)), 48);
    const distance = [0, bevel * Math.SQRT2, bevel * Math.SQRT2 + 2 * (width - bevel),
      2 * bevel * Math.SQRT2 + 2 * (width - bevel)];
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      const row = i % contour.length;
      uv.setXY(i, uv.getX(i) * turn * contour[row][0], distance[row]);
    }
    geometry.rotateX(Math.PI / 2);
    mesh(parent, 'Chamfered indigo load drum', geometry, 'paint_b');
    for (const sign of [-1, 1]) {
      const cap = new T.CircleGeometry(lip, 48);
      const { position, uv: capUV } = cap.attributes;
      for (let i = 0; i < capUV.count; i++) capUV.setXY(i, position.getX(i), position.getY(i));
      if (sign < 0) cap.rotateY(Math.PI);
      mesh(parent, 'Machined drum face', cap, 'paint_b').position.z = sign * width;
    }
  }

  return { T, root, group, mesh, plate, pin, cable, drum };
}

function chamfer(x0, x1, y0, y1, c) {
  return [[x0 + c, y0], [x1 - c, y0], [x1, y0 + c], [x1, y1 - c],
    [x1 - c, y1], [x0 + c, y1], [x0, y1 - c], [x0, y0 + c]];
}

function badge(s, face, x, y, z, width, finish) {
  const mark = s.group(face, 'Shayan split-tail stamp', x, y, z);
  const shapes = [
    [[-0.53, 0.14], [-0.21, 0.23], [0.49, 0.06], [0.13, -0.02], [-0.03, 0.04], [-0.34, 0.01]],
    [[-0.30, -0.10], [-0.04, -0.035], [0.23, -0.11], [-0.05, -0.23]],
  ];
  for (const outline of shapes) {
    s.plate(mark, 'Embossed die insert', outline.map(([u, v]) => [u * width, v * width]),
      -width * 0.008, width * 0.014, finish);
  }
}

function deckFrame(T, d, long) {
  const s = workshop(T, long ? '砂燕・稜渡長架' : '砂燕・折砂輕架');
  const [w, l] = d.box;
  const h = d.h;
  const b = h * 0.025;
  const deck = s.group(s.root, 'Horizontal mounting structure');
  deck.rotation.x = -Math.PI / 2;

  function deckPlate(label, outline, low, high, finish, bevel = b, holes = []) {
    const flip = (points) => points.map(([x, z]) => [x, -z]);
    return s.plate(deck, label, flip(outline), low * h, high * h, finish, bevel, holes.map(flip));
  }

  deckPlate('Central skid with clipped corners', chamfer(-0.54 * w, 0.54 * w, -0.69 * l, 0.75 * l, 0.12 * w),
    0, 0.15, 'dark_metal');
  deckPlate('Inset equipment sump', chamfer(-0.43 * w, 0.43 * w, -0.61 * l, 0.57 * l, 0.1 * w),
    0.12, 0.62, 'bare_alu');

  const stations = long ? [-0.67, 0, 0.67] : [-0.55, 0.54];
  for (const station of stations) {
    deckPlate('Transverse torsion member', chamfer(-0.92 * w, 0.92 * w,
      (station - 0.09) * l, (station + 0.09) * l, 0.025 * l), 0.32, 0.53, 'dark_metal');
  }
  for (const end of [-1, 1]) {
    const tip = end > 0 ? (long ? 0.37 : 0.24) : (long ? 0.55 : 0.44);
    const guard = [[-0.8, 0.64], [0.8, 0.64], [0.77, 0.79], [tip, 1 - b / l],
      [-tip, 1 - b / l], [-0.77, 0.79]].map(([x, z]) => [x * w, z * l * end]);
    const slot = chamfer(-0.15 * w, 0.15 * w, (end * 0.89 - 0.032) * l,
      (end * 0.89 + 0.032) * l, 0.012 * l);
    deckPlate(end > 0 ? 'Forward clevis and recovery slot' : 'Aft sill and hand slot',
      guard, 0.40, 0.63, 'paint_b', b, [slot]);
  }

  const trays = long ? [[-0.66, -0.26], [-0.23, 0.25], [0.28, 0.61]] : [[-0.66, 0.59]];
  for (const [lo, hi] of trays) {
    const [z0, z1] = [lo * l, hi * l];
    deckPlate('Gasketed sand-finish access lid', chamfer(-0.52 * w, 0.52 * w, z0, z1, 0.075 * w),
      0.59, long ? 0.83 : 0.89, 'paint_a');
    for (const sign of [-1, 1]) {
      for (const z of [z0 + 0.085 * w, z1 - 0.085 * w]) {
        const x = sign * 0.43 * w;
        s.pin(s.root, 'Captive lid screw', [x, h * (long ? 0.82 : 0.88), z],
          [x, h * (long ? 0.86 : 0.92), z], b * 0.94, 'steel', 6, b * 0.82);
      }
    }
  }
  badge(s, deck, 0, -0.42 * l, h * (long ? 0.83 : 0.89), w * 0.38, 'paint_b');

  for (const side of [-1, 1]) {
    const face = s.group(s.root, side < 0 ? 'Port rocker structure' : 'Starboard rocker structure',
      side * (w - 3 * b));
    face.rotation.y = side * Math.PI / 2;
    const along = (points) => points.map(([z, y]) => [-side * z * l, y * h]);
    const rocker = long
      ? [[-0.81, 0.34], [-0.75, 0.66], [-0.15, 0.79], [0.42, 0.76], [0.8, 0.53],
        [0.86, 0.29], [0.63, 0.36], [0.13, 0.44], [-0.45, 0.38]]
      : [[-0.78, 0.26], [-0.72, 0.57], [-0.30, 0.73], [0.17, 0.69], [0.76, 0.45],
        [0.78, 0.22], [0.36, 0.30], [-0.23, 0.37]];
    const windows = long
      ? [[[-0.72, 0.46], [-0.65, 0.59], [-0.29, 0.67], [-0.25, 0.52]],
        [[-0.17, 0.57], [-0.14, 0.68], [0.31, 0.66], [0.22, 0.54]],
        [[0.36, 0.53], [0.45, 0.64], [0.70, 0.49], [0.72, 0.43]]]
      : [[[-0.63, 0.44], [-0.45, 0.56], [-0.16, 0.60], [-0.23, 0.47]],
        [[-0.07, 0.47], [0.01, 0.59], [0.23, 0.55], [0.57, 0.42], [0.30, 0.39]]];
    s.plate(face, 'Windowed forged rocker', along(rocker), -2.4 * b, 1.5 * b,
      'paint_a', 0.45 * b, windows.map(along));

    const rail = long ? [[-0.74, -0.08], [-0.04, 0.36], [0.40, 0.70]] : [[-0.73, 0.62]];
    for (const [lo, hi] of rail) {
      deckPlate('Indigo equipment rail', chamfer(side * 0.66 * w - 2.8 * b,
        side * 0.66 * w + 2.8 * b, lo * l, hi * l, b), 0.68, 1, 'paint_b');
    }
    for (const station of stations) {
      deckPlate('Rail standoff', chamfer(side * 0.66 * w - 1.9 * b, side * 0.66 * w + 1.9 * b,
        station * l - 2.2 * b, station * l + 2.2 * b, 0.55 * b), 0.50, 0.78, 'bare_alu');
      const [u, y] = along([[station, 0.37]])[0];
      const pad = chamfer(u - 3.3 * b, u + 3.3 * b, y - 2.85 * b, y + 2.85 * b, b);
      s.plate(face, 'Flat suspension interface', pad, 1.3 * b, 3 * b, 'dark_metal', b * 0.28);
      s.pin(face, 'Rocker pivot shoulder', [u, y, 1.5 * b], [u, y, 3 * b], b * 1.42, 'bare_alu');
      for (const end of [-1, 1]) {
        s.pin(face, 'Mounting dowel', [u + end * 2.25 * b, y - 1.3 * b, 2.6 * b],
          [u + end * 2.25 * b, y - 1.3 * b, 3 * b], b * 0.53, 'steel', 6);
      }
    }

    const [u0, y0] = along([[-0.56, 0.54]])[0];
    const [u1, y1] = along([[long ? 0.53 : 0.42, 0.36]])[0];
    const damper = [[u0, y0, -3.15 * b], [u1, y1, -3.15 * b]];
    const collar = damper[0].map((p, i) => p + (damper[1][i] - p) * 0.48);
    s.pin(face, 'Rocker damper housing', damper[0], collar, 1.25 * b, 'dark_metal');
    s.pin(face, 'Rocker damper rod', collar, damper[1], 0.56 * b, 'steel');
    for (const [x, y, z] of damper) {
      s.pin(face, 'Damper clevis pin', [x, y, z - b], [x, y, 0], 0.9 * b, 'bare_alu', 12);
    }
    s.cable(face, 'Routed sealed harness', [
      [u0, y0, -3.15 * b], [u0 * 0.72, h * 0.26, -4.4 * b],
      [u1 * 0.48, h * 0.25, -4.6 * b], [u1, y1, -3.15 * b],
    ], b * 0.38);
  }
  return s.root;
}

// Each hand of the weave is a set of closed metal ribbons. At the two
// crossings the radial relief reverses, leaving air between adjacent ribbons.
function weave(s, spin, radius, half, count, steps, hand, large) {
  const { T } = s;
  const position = [], uv = [], indices = [];
  const pitch = turn / count;
  const width = pitch * (large ? 0.105 : 0.13);
  const gauge = radius * (large ? 0.009 : 0.014);
  const relief = gauge * 1.2;
  const corners = [[-width, 0], [width, 0], [width, -gauge], [-width, -gauge]];
  for (let strand = 0; strand < count; strand++) {
    const rows = [];
    for (let row = 0; row <= steps; row++) {
      const t = row / steps;
      const z = half * (2 * t - 1);
      const angle = (strand + (hand < 0 ? 0.5 : 0) + 1.5 * hand * (t - 0.5)) * pitch + width;
      const crown = radius * (1 - 0.43 * Math.pow(Math.abs(2 * t - 1), large ? 3.1 : 2.6));
      const lift = hand * relief * Math.sin(turn * t) * Math.abs(2 * t - 1) * 3;
      rows.push(corners.map(([da, dr]) => {
        const r = Math.min(radius, crown + lift) + dr;
        return new T.Vector3(r * Math.cos(angle + da), r * Math.sin(angle + da), z);
      }));
    }
    for (let edge = 0; edge < 4; edge++) {
      const next = (edge + 1) % 4;
      const start = position.length / 3;
      let distance = 0;
      for (let row = 0; row <= steps; row++) {
        const [a, b] = [rows[row][edge], rows[row][next]];
        if (row > 0) distance += a.distanceTo(rows[row - 1][edge]);
        position.push(...a, ...b);
        uv.push(distance, 0, distance, a.distanceTo(b));
        if (row === steps) continue;
        const i = start + 2 * row;
        indices.push(i, i + 1, i + 2, i + 1, i + 3, i + 2);
      }
    }
    for (const [row, reverse] of [[rows[0], true], [rows.at(-1), false]]) {
      const i = position.length / 3;
      for (const point of row) {
        position.push(...point);
        uv.push(point.x, point.y);
      }
      if (reverse) indices.push(i, i + 2, i + 1, i, i + 3, i + 2);
      else indices.push(i, i + 1, i + 2, i, i + 2, i + 3);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
  geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  s.mesh(spin, hand > 0 ? 'Clockwise woven steel ribbons' : 'Counterclockwise woven steel ribbons',
    geometry, hand > 0 ? 'steel' : 'bare_alu');
}

function netWheel(T, d, r0, r1, large) {
  const s = workshop(T, large ? '砂燕・礫緯網輪' : '砂燕・細緯網輪');
  const { r, off } = d.roll;
  const center = d.h / 2 - 0.4 * r;
  const reach = d.depth - off;
  const half = reach * 0.85;
  const rim = (r0 + r1) * 0.31;
  const steer = s.group(s.root, 'steer', 0, center, off);
  const spin = s.group(steer, 'spin');
  const mount = chamfer(-r * 0.33, r * 0.33, center - r * 0.42, center + r * 0.64, r * 0.10);
  s.plate(s.root, 'Flat side mounting shoe', mount, 0, off * 0.15, 'paint_a', r * 0.012);

  const cheek = [[-0.12, -0.36], [0.29, -0.25], [0.40, 0.10], [0.13, 0.48], [-0.16, 0.48]];
  const fork = s.group(s.root, 'Rear suspension clevis', 0, center, off * 0.21);
  fork.rotation.y = -Math.PI / 2;
  const cheekPoints = cheek.map(([z, y]) => [z * r, y * r]);
  for (const side of [-1, 1]) {
    const offset = side * r * 0.18;
    s.plate(fork, 'Tapered clevis cheek', cheekPoints, offset - r * 0.043, offset + r * 0.043,
      'dark_metal', r * 0.014);
  }
  const shoulder = off * 0.56;
  s.pin(s.root, 'Fixed kingpin collar', [0, center - 0.18 * r, shoulder],
    [0, center + 0.33 * r, shoulder], 0.115 * r, 'bare_alu');
  for (const x of [-0.21 * r, 0.21 * r]) {
    s.pin(s.root, 'Shoe retaining bolt', [x, center + 0.43 * r, off * 0.14],
      [x, center + 0.43 * r, off * 0.19], 0.052 * r, 'steel', 6);
  }
  // The arm stays on the steering carrier while the drum and weave roll.
  s.plate(steer, 'Offset steering carrier', [[-0.16 * r, -0.17 * r], [0.16 * r, -0.17 * r],
    [0.24 * r, 0], [0.14 * r, 0.27 * r], [-0.12 * r, 0.31 * r], [-0.22 * r, 0.08 * r]],
  shoulder - off - 0.08 * r, -half + 0.08 * r, 'dark_metal', r * 0.016);

  s.drum(spin, rim, half + 0.028 * r, 0.018 * r);
  const markWidth = r * 0.34;
  const capFace = reach - markWidth * 0.014;
  s.pin(spin, 'Recessed drive cap', [0, 0, half], [0, 0, capFace], r * 0.245, 'paint_b', 48, r * 0.215);
  const count = large ? 28 : 12;
  for (const hand of [-1, 1]) weave(s, spin, r, half, count, large ? 12 : 6, hand, large);
  const bolts = large ? 10 : 5;
  for (let i = 0; i < bolts; i++) {
    const theta = turn * i / bolts;
    const x = Math.cos(theta) * r * 0.477;
    const y = Math.sin(theta) * r * 0.477;
    s.pin(spin, 'Bead retention screw', [x, y, half + 0.02 * r], [x, y, half + 0.053 * r],
      r * 0.043, 'steel', 6, r * 0.038);
  }
  badge(s, spin, 0, 0, capFace, markWidth, 'paint_a');
  return s.root;
}

export const parts = {
  chasS: (T, d) => deckFrame(T, d, false),
  chasL: (T, d) => deckFrame(T, d, true),
  netS: (T, d, r0, r1) => netWheel(T, d, r0, r1, false),
  netL: (T, d, r0, r1) => netWheel(T, d, r0, r1, true),
};
