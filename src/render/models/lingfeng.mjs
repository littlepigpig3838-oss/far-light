// All profiles, tube paths and UV distances are expressed in metres.
const turn = 2 * Math.PI;
const palettes = new WeakMap();
const finishes = {
  paint_a: [0x838d90, .55, .43],
  paint_b: [0x12443f, .42, .39],
  bare_alu: [0xaeb7b6, .72, .36],
  steel: [0x647074, .75, .37],
  heat_metal: [0x775b57, .70, .40],
  dark_metal: [0x30383b, .66, .48],
  ablator: [0xd4cfc0, .04, .64],
};

const polar = (angle, radius, y) => [radius * Math.cos(angle), y, radius * Math.sin(angle)];
const profile = (radius, height, rows) => rows.map(([r, y]) => [r * radius, y * height]);
const each = (count, visit, phase = 0) => {
  for (let i = 0; i < count; i++) visit(phase + turn * i / count, i);
};

function workshop(T, name) {
  if (!palettes.has(T)) palettes.set(T, new Map());
  const palette = palettes.get(T);

  function group(label, parent, origin = [0, 0, 0]) {
    const node = new T.Group();
    node.name = label;
    node.position.set(...origin);
    if (parent) parent.add(node);
    return node;
  }

  function mesh(parent, label, geometry, finish) {
    if (!palette.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      palette.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const node = new T.Mesh(geometry, palette.get(finish));
    node.name = label;
    parent.add(node);
    return node;
  }

  // Walk the profile up the outside and down the inside. Radius-zero rows
  // make a single triangle per sector rather than a collapsed quad.
  function surface(parent, name, finish, rows, segments = 48, start = 0, sweep = turn, crown = 0) {
    const position = [], uv = [], index = [], distance = [0];
    const stride = segments + 1;
    const flat = rows.every((row) => row[1] === rows[0][1]);
    rows.forEach(([radius, y], j) => {
      if (j) distance.push(distance[j - 1] + Math.hypot(radius - rows[j - 1][0], y - rows[j - 1][1]));
      for (let i = 0; i <= segments; i++) {
        const raised = crown * Math.sin(Math.PI * i / segments) * Math.sin(Math.PI * j / (rows.length - 1));
        const point = polar(start + sweep * i / segments, radius + raised, y);
        position.push(...point);
        uv.push(...(flat ? [point[0], point[2]] : [radius * sweep * (i / segments - .5), distance[j]]));
        if (!j || !i) continue;
        const a = (j - 1) * stride + i - 1;
        const b = a + stride;
        if (rows[j - 1][0] > 0) index.push(a, b + 1, a + 1);
        if (radius > 0) index.push(a, b, b + 1);
      }
    });
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    const normal = geometry.getAttribute('normal');
    const first = new T.Vector3(), last = new T.Vector3();
    rows.forEach(([radius], j) => {
      const offset = j * stride;
      if (radius === 0) {
        const used = j === 0 ? offset : offset + 1;
        first.fromBufferAttribute(normal, used);
        for (let i = 0; i <= segments; i++) normal.setXYZ(offset + i, first.x, first.y, first.z);
      } else if (sweep === turn) {
        first.fromBufferAttribute(normal, offset);
        last.fromBufferAttribute(normal, offset + segments);
        first.add(last).normalize();
        normal.setXYZ(offset, first.x, first.y, first.z);
        normal.setXYZ(offset + segments, first.x, first.y, first.z);
      }
    });
    return mesh(parent, name, geometry, finish);
  }

  function ring(parent, name, finish, inner, outer, low, high, bevel, segments = 48) {
    surface(parent, name + ' underside', finish, [[inner + bevel, low], [outer - bevel, low]], segments);
    surface(parent, name + ' outer wall', finish, [
      [outer - bevel, low], [outer, low + bevel], [outer, high - bevel], [outer - bevel, high],
    ], segments);
    surface(parent, name + ' upper face', finish, [[outer - bevel, high], [inner + bevel, high]], segments);
    surface(parent, name + ' bore', finish, [
      [inner + bevel, high], [inner, high - bevel], [inner, low + bevel], [inner + bevel, low],
    ], segments);
  }

  function radialCap(parent, name, finish, rows, angle, atStart) {
    const shape = new T.Shape();
    const sign = atStart ? -1 : 1;
    shape.moveTo(sign * rows[0][0], rows[0][1]);
    for (const [r, y] of rows.slice(1)) shape.lineTo(sign * r, y);
    shape.closePath();
    const geometry = new T.ShapeGeometry(shape);
    geometry.rotateY((atStart ? Math.PI : 0) - angle);
    return mesh(parent, name, geometry, finish);
  }

  function box(parent, name, finish, dimensions, at, angle = 0) {
    const geometry = new T.BoxGeometry(...dimensions);
    const uv = geometry.getAttribute('uv');
    const [x, y, z] = dimensions;
    [[z, y], [z, y], [x, z], [x, z], [x, y], [x, y]].forEach(([u, v], face) => {
      for (let i = face * 4; i < face * 4 + 4; i++) uv.setXY(i, uv.getX(i) * u, uv.getY(i) * v);
    });
    const node = mesh(parent, name, geometry, finish);
    node.position.set(...at);
    node.rotation.y = -angle;
    return node;
  }

  function tube(parent, name, finish, radius, points, steps, sides = 8, closed = false) {
    const curve = new T.CatmullRomCurve3(points.map((point) => new T.Vector3(...point)), closed);
    const geometry = new T.TubeGeometry(curve, steps, radius, sides, closed);
    const uv = geometry.getAttribute('uv');
    const length = curve.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * turn * radius);
    return mesh(parent, name, geometry, finish);
  }

  function hoop(parent, name, finish, radius, y, wall) {
    const points = [];
    each(16, (angle) => points.push(polar(angle, radius, y)));
    return tube(parent, name, finish, wall, points, 48, 8, true);
  }

  function axis(parent, name, from, to) {
    const node = group(name, parent, from);
    const delta = new T.Vector3(...to).sub(node.position);
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.clone().normalize());
    return [node, delta.length()];
  }

  function pin(parent, name, finish, radius, from, to, sides = 6) {
    const [node, length] = axis(parent, name, from, to);
    surface(node, 'Barrel', finish, [[radius, 0], [radius, length]], sides);
    surface(node, 'Foot', finish, [[0, 0], [radius, 0]], sides);
    surface(node, 'Head', finish, [[radius, length], [0, length]], sides);
    return node;
  }

  const root = group(name);
  return { root, group, mesh, surface, ring, radialCap, box, tube, hoop, axis, pin };
}

function mounting(w, h, r, depth, bolts) {
  const roof = w.group('Milled thrust plate', w.root);
  const bevel = Math.min(depth * .14, r * .009);
  w.surface(roof, 'Flat mating face', 'paint_a', [[r - bevel, h], [0, h]]);
  w.surface(roof, 'Lower thrust flange shoulder', 'paint_a', [
    [r * .92, h - depth], [r - bevel, h - depth], [r, h - depth + bevel],
    [r, h - depth * .78],
  ]);
  w.surface(roof, 'Upper thrust flange shoulder', 'paint_a', [[r, h - depth * .40], [r, h - bevel], [r - bevel, h]]);
  w.surface(roof, 'Underside', 'steel', [[0, h - depth], [r * .92, h - depth]]);
  w.surface(roof, 'Deep teal identification band', 'paint_b', [[r, h - depth * .78], [r, h - depth * .40]]);
  each(bolts, (a) => {
    w.pin(roof, 'Captive flange fastener', 'dark_metal', r * .021,
      polar(a, r * .87, h - depth - r * .014), polar(a, r * .87, h - depth + r * .005));
  }, turn / bolts / 2);
}

function manifold(w, parent, radius, y, size, feeds) {
  w.ring(parent, 'Solid milled collector', 'paint_a', radius - size * 1.9, radius + size * .55,
    y + size * .47, y + size * 1.94, size * .18);
  w.hoop(parent, 'External gas crossover', 'steel', radius, y, size * .37);
  each(feeds, (a, i) => {
    w.box(parent, 'Crossover saddle', 'dark_metal', [size * 1.6, size * 1.45, size * 1.1],
      polar(a, radius - size * .22, y + size * .28), a);
    if (i % 2 === 0) {
      w.pin(parent, 'Saddle fastener', 'bare_alu', size * .22,
        polar(a, radius + size * .28, y - size * .52), polar(a, radius + size * .28, y - size * .37));
    }
  });
}

function weld(w, parent, r, y, size, segments = 48) {
  w.surface(parent, 'Heat-tinted weld crown', 'heat_metal', [
    [r, y - size], [r + size * .63, y - size * .34],
    [r + size * .71, y + size * .28], [r, y + size],
  ], segments);
}

function rde(T, { h }, r0, r1) {
  const w = workshop(T, 'Annular detonation assembly');
  const shell = (name, finish, rows) => w.surface(w.root, name, finish, profile(r0, h, rows), 64);
  mounting(w, h, r1, h * .19, 16);
  shell('Outer detonation chamber', 'paint_a', [
    [.965, .035], [1, .14], [1, .32], [.955, .40], [.865, .56], [.865, .82],
  ]);
  shell('Annular exit lip', 'heat_metal', [[.889, 0], [.992, 0], [.999, .016], [.965, .035]]);
  shell('Outer annular throat wall', 'dark_metal', [[.881, .32], [.897, .21], [.889, 0]]);
  shell('Inner annular throat wall', 'heat_metal', [[.777, .036], [.757, .16], [.791, .31], [.791, .34]]);
  shell('Truncated centerbody', 'steel', [[.562, 0], [.636, .007], [.704, .019], [.777, .036]]);
  shell('Centerbody face', 'paint_a', [[0, 0], [.562, 0]]);
  shell('Blind chamber crown', 'dark_metal', [[.925, .341], [.751, .341]]);
  weld(w, w.root, r0 * 1.001, h * .27, r0 * .013, 64);
  manifold(w, w.root, r0 * .873, h * .612, r0 * .080, 12);
  each(32, (a) => {
    w.pin(w.root, 'Annular injector ferrule', 'bare_alu', r0 * .022,
      polar(a, r0 * .897, h * .46), polar(a, r0 * .847, h * .664), 8);
  }, turn / 64);
  each(8, (a) => {
    w.tube(w.root, 'Bent collector supply', 'steel', r0 * .032, [
      polar(a, r0 * .816, h * .838), polar(a, r0 * .893, h * .781),
      polar(a, r0 * .93, h * .710), polar(a, r0 * .877, h * .634),
    ], 8);
  }, turn / 16);
  return w.root;
}

function perforatedPlate(T, w, parent, radius, y, depth) {
  const holeRadius = radius * .072;
  const shape = new T.Shape();
  function outline(path, x, z, r, count, direction) {
    path.moveTo(x + r, z);
    for (let i = 1; i < count; i++) {
      const a = direction * turn * i / count;
      path.lineTo(x + r * Math.cos(a), z + r * Math.sin(a));
    }
    path.closePath();
  }
  outline(shape, 0, 0, radius, 64, 1);
  const holes = [[0, 0]];
  each(6, (a) => holes.push([radius * .28 * Math.cos(a), radius * .28 * Math.sin(a)]), .127);
  each(12, (a) => holes.push([radius * .54 * Math.cos(a), radius * .54 * Math.sin(a)]), turn / 24);
  each(18, (a) => holes.push([radius * .80 * Math.cos(a), radius * .80 * Math.sin(a)]));
  for (const [x, z] of holes) {
    const path = new T.Path();
    outline(path, x, z, holeRadius, 12, -1);
    shape.holes.push(path);
    const bore = w.group('Recessed cooling perforation', parent, [x, 0, z]);
    w.surface(bore, 'Bore wall', 'steel', [[holeRadius, y + depth], [holeRadius, y]], 12);
  }
  const geometry = new T.ShapeGeometry(shape);
  geometry.rotateX(Math.PI / 2);
  const position = geometry.getAttribute('position');
  for (let i = 0; i < position.count; i++) position.setY(i, y);
  w.mesh(parent, 'Perforated plug face', geometry, 'bare_alu');
  w.surface(parent, 'Recess behind perforations', 'dark_metal', [[0, y + depth], [radius, y + depth]], 64);
}

function toro(T, { h }, r0, r1) {
  const w = workshop(T, 'Radial aerospike assembly');
  mounting(w, h, r1, h * .15, 20);
  const body = w.group('Truncated aerospike', w.root);
  const shell = (name, finish, rows) => w.surface(body, name, finish, profile(r0, h, rows), 64);
  shell('Convex plug expansion surface', 'heat_metal', [
    [.386, 0], [.407, .057], [.444, .136], [.50, .22], [.571, .31], [.66, .40], [.763, .50],
  ]);
  shell('Plug crown', 'paint_a', [[.763, .50], [.725, .60], [.58, .70], [.58, .85]]);
  perforatedPlate(T, w, body, r0 * .386, 0, h * .040);
  w.ring(w.root, 'Peripheral chamber carrier', 'paint_a', r0 * .847, r0, h * .37, h * .545, r0 * .013);
  manifold(w, w.root, r0 * .900, h * .647, r0 * .066, 12);
  each(6, (a) => {
    w.box(w.root, 'Carrier spoke', 'dark_metal', [r0 * .34, h * .067, r0 * .15],
      polar(a, r0 * .72, h * .47), a);
    const outer = profile(r0, h, [
      [.944, 0], [.993, 0], [.997, .034], [.976, .107], [.916, .347], [.909, .448],
    ]);
    const inner = profile(r0, h, [[.909, .448], [.898, .347], [.939, .105], [.944, 0]]);
    w.surface(w.root, 'Peripheral load shoe', 'paint_a', outer, 10, a - .085, .17);
    w.surface(w.root, 'Load shoe liner', 'steel', inner, 10, a - .085, .17);
    w.radialCap(w.root, 'Milled shoe flank', 'steel', [...outer, ...inner.slice(1, -1)], a - .085, true);
    w.radialCap(w.root, 'Milled shoe flank', 'steel', [...outer, ...inner.slice(1, -1)], a + .085, false);
  });
  each(24, (a) => {
    const [cell, length] = w.axis(w.root, 'Inward canted combustion cell',
      polar(a, r0 * .710, h * .334), polar(a, r0 * .946, h * .568));
    const nozzle = (name, finish, rows) => w.surface(cell, name, finish, profile(r0, length, rows), 12);
    nozzle('Inconel cell lip and contraction', 'heat_metal', [
      [.055, 0], [.074, 0], [.078, .077], [.066, .31], [.059, .43],
    ]);
    nozzle('Recessed jet passage', 'dark_metal', [[.046, .28], [.047, .13], [.055, 0]]);
    nozzle('Chamber closure', 'dark_metal', [[0, .28], [.046, .28]]);
    nozzle('Milled injector cartridge', 'paint_a', [[.059, .43], [.068, .56], [.068, .85], [.056, 1]]);
    nozzle('Injector end plate', 'steel', [[.056, 1], [0, 1]]);
    w.pin(w.root, 'Metering feed', 'bare_alu', r0 * .024,
      polar(a, r0 * .925, h * .536), polar(a, r0 * .895, h * .716), 8);
  }, turn / 48);
  return w.root;
}

function nona(T, { h }, r0, r1) {
  const w = workshop(T, 'Nine-engine thrust raft');
  mounting(w, h, r1, h * .105, 12);
  manifold(w, w.root, r1 * .751, h * .758, r1 * .053, 8);
  w.surface(w.root, 'Continuous skirt shoulder exterior', 'paint_a', [
    [r0 * .975, h * .682], [r0 * .990, h * .715], [r0 * .990, h * .816],
  ]);
  w.surface(w.root, 'Continuous skirt shoulder interior', 'steel', [
    [r0 * .990, h * .816], [r0 * .925, h * .816], [r0 * .925, h * .682], [r0 * .975, h * .682],
  ]);
  const pivot = h * .56;

  function engine(angle, i) {
    const center = i === 0;
    const offset = center ? 0 : r0 * .743;
    const radius = r0 * (center ? .278 : .257);
    const [x, , z] = polar(angle, offset, 0);
    const cell = w.group(center ? 'Center gimbal cradle' : 'Outboard gimbal cradle', w.root, [x, pivot, z]);
    const moving = w.group(center ? 'Center thrust chamber' : 'move_gimbal_' + i, cell);
    const bell = w.group('Short sea-level bell', moving, [0, -pivot, 0]);
    const shape = (label, finish, rows) => w.surface(bell, label, finish, profile(radius, pivot, rows), 48);
    shape('Formed bell wall', 'steel', [
      [.975, 0], [1, .045], [.871, .351], [.643, .663], [.379, .919],
    ]);
    shape('Hot-side flow surface', 'heat_metal', [
      [.338, .925], [.600, .663], [.828, .351], [.953, .045], [.95, 0],
    ]);
    shape('Turned exit edge', 'dark_metal', [[.95, 0], [.975, 0]]);
    shape('Closed chamber throat', 'dark_metal', [[0, .925], [.338, .925]]);
    shape('Gimbal collar', 'paint_b', [[.379, .919], [.444, .939], [.425, 1.035]]);
    w.pin(cell, 'Milled thrust post', 'paint_a', radius * .39,
      [0, pivot * .025, 0], [0, h * .90 - pivot, 0], 12);
    if (center) return;

    const dir = angle + Math.PI / 2;
    const [dx, , dz] = polar(dir, radius * .51, 0);
    const [tx, , tz] = polar(dir + .31, radius * .79, 0);
    w.pin(cell, 'Actuator housing', 'paint_a', radius * .102,
      [tx, h * .153, tz], [dx, -h * .031, dz], 10);
    w.pin(cell, 'Actuator piston', 'bare_alu', radius * .055,
      [dx, -h * .023, dz], [dx * 1.41, -h * .141, dz * 1.41], 8);
    w.box(moving, 'Bell steering clevis', 'dark_metal',
      [radius * .41, h * .046, radius * .21], [dx * 1.34, -h * .144, dz * 1.34], dir);
    w.box(cell, 'Actuator anchor clevis', 'dark_metal',
      [radius * .64, h * .08, radius * .23], [tx * .70, h * .15, tz * .70], dir + .31);
    w.box(w.root, 'Radial thrust frame web', 'dark_metal', [r1 * .40, h * .102, r1 * .084],
      polar(angle, r1 * .75, h * .844), angle);
    const skirt = [
      [r0 * .972, h * .296], [r0, h * .445], [r0 * .958, h * .70],
    ];
    const start = angle - turn * .057;
    const sweep = turn * .114;
    w.surface(w.root, 'Scalloped heat shield', 'dark_metal', skirt, 6, start, sweep);
    const liner = skirt.map(([r, y]) => [r - r0 * .011, y]).reverse();
    w.surface(w.root, 'Shield inner liner', 'heat_metal', liner, 6, start, sweep);
    w.surface(w.root, 'Shield lower hem', 'steel',
      [[r0 * .961, skirt[0][1]], skirt[0]], 6, start, sweep);
    w.radialCap(w.root, 'Shield side seam', 'steel', [...skirt, ...liner], start, true);
    w.radialCap(w.root, 'Shield side seam', 'steel', [...skirt, ...liner], start + sweep, false);
  }

  engine(0, 0);
  each(8, (angle, i) => engine(angle, i + 1));
  return w.root;
}

function zenith(T, { h }, r0, r1) {
  const w = workshop(T, 'Five-bell vacuum deck');
  mounting(w, h, r1, h * .134, 20);
  manifold(w, w.root, r1 * .808, h * .759, r1 * .048, 10);
  each(5, (angle) => {
    const offset = r0 * .635;
    const radius = r0 * .365;
    const bell = w.group('Vacuum nozzle and radiative extension', w.root, polar(angle, offset, 0));
    const shape = (label, finish, rows) => w.surface(bell, label, finish, profile(radius, h, rows), 48);
    shape('Thin-wall main bell', 'steel', [
      [.858, .264], [.705, .456], [.515, .636], [.277, .784],
    ]);
    shape('Inner main bell', 'heat_metal', [
      [.253, .788], [.493, .636], [.685, .456], [.839, .264],
    ]);
    shape('Radiative skirt exterior', 'dark_metal', [
      [.993, 0], [1, .009], [.939, .146], [.858, .264],
    ]);
    shape('Radiative skirt hot wall', 'heat_metal', [
      [.839, .264], [.920, .146], [.979, .009], [.981, 0],
    ]);
    shape('Rolled exit lip', 'steel', [[.981, 0], [.993, 0]]);
    shape('Brazed extension seam', 'heat_metal', [
      [.872, .252], [.873, .256], [.862, .267], [.852, .271],
    ]);
    shape('Upper chamber casing', 'paint_a', [[.277, .784], [.365, .818], [.365, .88]]);
    shape('Throat shadow plate', 'dark_metal', [[0, .788], [.253, .788]]);
    each(8, (rib) => {
      const rows = [[.967, .078], [.937, .146], [.860, .258]];
      w.surface(bell, 'Radiating skirt rib', 'steel', profile(radius, h, rows), 2, rib, .037, radius * .009);
      w.tube(bell, 'Chamber injector feed', 'bare_alu', radius * .023, [
        polar(rib, radius * .293, h * .793), polar(rib, radius * .379, h * .807),
        polar(rib, radius * .382, h * .840), polar(rib, radius * .338, h * .862),
      ], 4, 5);
    }, turn / 16);
    const offsetAngle = angle + .13;
    w.tube(w.root, 'Swept vacuum chamber supply', 'steel', r1 * .023, [
      polar(offsetAngle, offset + radius * .29, h * .843),
      polar(offsetAngle, r1 * .669, h * .812),
      polar(angle + .071, r1 * .743, h * .728),
      polar(angle, r1 * .808, h * .761),
    ], 11);
  });
  return w.root;
}

function crys(T, { h }, r0, r1) {
  const w = workshop(T, 'Jacketed crystalline-hydrogen assembly');
  const shell = (label, finish, rows) => w.surface(w.root, label, finish, profile(r0, h, rows), 64);
  mounting(w, h, r1, h * .112, 16);
  shell('Water-cooled forged bell', 'paint_a', [
    [.992, 0], [1, .014], [1, .081], [.952, .138], [.859, .223], [.763, .312], [.692, .395], [.656, .478],
  ]);
  shell('Pale ceramic liner', 'ablator', [
    [.503, .481], [.538, .391], [.607, .31], [.700, .222], [.798, .137], [.877, .061], [.899, .016], [.92, 0],
  ]);
  shell('Machined cooling jacket lip', 'steel', [[.92, 0], [.992, 0]]);
  shell('Closed ceramic throat', 'dark_metal', [[0, .481], [.503, .481]]);
  shell('Inner magnetic chamber jacket', 'dark_metal', [
    [.626, .433], [.669, .454], [.669, .78], [.635, .836], [.635, .897],
  ]);
  shell('Outer lower magnetic jacket', 'paint_a', [[.63, .486], [.788, .501], [.809, .523], [.809, .616], [.773, .629], [.704, .629]]);
  shell('Outer upper magnetic jacket', 'paint_a', [[.705, .664], [.818, .664], [.843, .685], [.843, .769], [.79, .788], [.666, .788]]);
  shell('Field jacket identification band', 'paint_b', [[.844, .717], [.844, .756]]);
  weld(w, w.root, r0 * .998, h * .064, r0 * .012, 64);
  manifold(w, w.root, r0 * .874, h * .800, r0 * .085, 12);
  w.hoop(w.root, 'Lower coolant reservoir', 'steel', r0 * .927, h * .148, r0 * .037);
  each(28, (a) => {
    w.tube(w.root, 'Formed water return', 'steel', r0 * .015, [
      polar(a, r0 * .926, h * .151), polar(a, r0 * .926, h * .183),
      polar(a + .032, r0 * .817, h * .295), polar(a + .061, r0 * .715, h * .407),
      polar(a + .061, r0 * .749, h * .478), polar(a + .061, r0 * .793, h * .511),
    ], 11, 6);
    w.pin(w.root, 'Magnetic chamber injector ferrule', 'bare_alu', r0 * .016,
      polar(a + .061, r0 * .814, h * .771), polar(a + .061, r0 * .880, h * .802), 6);
  });
  return w.root;
}

export const parts = { rde, toro, nona, zenith, crys };
