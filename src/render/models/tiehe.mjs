const tau = 2 * Math.PI;
const segments = 48;
const materialsByThree = new WeakMap();
const mix = (a, b, t) => a + (b - a) * t;

class Shop {
  constructor(T, name) {
    this.T = T;
    this.root = new T.Group();
    this.root.name = name;
    if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
    this.materials = materialsByThree.get(T);
  }

  mesh(parent, name, geometry, finish) {
    if (!this.materials.has(finish)) {
      this.materials.set(finish, new this.T.MeshStandardMaterial({ name: finish }));
    }
    const mesh = new this.T.Mesh(geometry, this.materials.get(finish));
    mesh.name = name;
    parent.add(mesh);
    return mesh;
  }

  station(parent, name, angle, y = 0, z = 0) {
    const group = new this.T.Group();
    group.name = name;
    group.position.set(z * Math.sin(angle), y, z * Math.cos(angle));
    group.rotation.y = angle;
    parent.add(group);
    return group;
  }

  turn(parent, name, profile, finish) {
    const T = this.T;
    const geometry = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), segments);
    const uv = geometry.attributes.uv;
    let distance = 0;
    for (let row = 0; row < profile.length; row++) {
      const [r, y] = profile[row];
      if (row > 0) distance += Math.hypot(r - profile[row - 1][0], y - profile[row - 1][1]);
      for (let column = 0; column <= segments; column++) {
        uv.setXY(column * profile.length + row, tau * r * column / segments, distance);
      }
    }
    return this.mesh(parent, name, geometry, finish);
  }

  disk(parent, name, radius, y, top, finish) {
    const geometry = new this.T.CircleGeometry(radius, segments);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
    geometry.rotateX(top ? -Math.PI / 2 : Math.PI / 2).translate(0, y, 0);
    return this.mesh(parent, name, geometry, finish);
  }

  collar(parent, name, inner, outer, low, high, finish, chamfer = 0.002) {
    const c = Math.min(chamfer, (outer - inner) / 4, (high - low) / 4);
    return this.turn(parent, name, [
      [outer - c, low], [outer, low + c], [outer, high - c], [outer - c, high],
      [inner + c, high], [inner, high - c], [inner, low + c], [inner + c, low], [outer - c, low],
    ], finish);
  }

  cylinder(parent, name, from, to, radius, finish, sides = segments, tip = radius) {
    const T = this.T;
    const start = new T.Vector3(...from);
    const axis = new T.Vector3(...to).sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        const rim = i <= sides ? tip : radius;
        uv.setXY(i, uv.getX(i) * tau * rim, uv.getY(i) * Math.hypot(length, tip - radius));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const node = this.mesh(parent, name, geometry, finish);
    node.position.copy(start.addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  line(parent, name, points, radius, finish, rows = 12) {
    const T = this.T;
    const path = new T.CatmullRomCurve3(points.map(point => new T.Vector3(...point)));
    const geometry = new T.TubeGeometry(path, rows, radius, 10);
    const uv = geometry.attributes.uv;
    const length = path.getLength();
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * tau * radius);
    }
    return this.mesh(parent, name, geometry, finish);
  }

  // XY is the mounting plane. Side UVs follow the edge and the extrusion in metres.
  plate(parent, name, outline, back, front, finish, bevel = 0) {
    const T = this.T;
    const shape = new T.Shape(outline.map(point => new T.Vector2(...point)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: front - back - 2 * bevel, bevelEnabled: bevel > 0,
      bevelThickness: bevel, bevelSize: bevel, bevelSegments: 1,
      UVGenerator: {
        generateTopUV: (geometry, vertices, ...ids) => ids.map(i =>
          new T.Vector2(vertices[3 * i], vertices[3 * i + 1])),
        generateSideWallUV: (geometry, vertices, a, b, c, d) => {
          const point = i => new T.Vector3().fromArray(vertices, 3 * i);
          const origin = point(a);
          const u = point(b).sub(origin).normalize();
          const across = point(d).sub(origin);
          const v = across.addScaledVector(u, -across.dot(u)).normalize();
          return [a, b, c, d].map(i => {
            const p = point(i).sub(origin);
            return new T.Vector2(p.dot(u), p.dot(v));
          });
        },
      },
    });
    geometry.translate(0, 0, back + bevel);
    return this.mesh(parent, name, geometry, finish);
  }

  block(parent, name, width, low, high, back, front, finish, bevel, x = 0) {
    const half = width / 2 - bevel;
    return this.plate(parent, name, [
      [x - half, low + bevel], [x + half, low + bevel],
      [x + half, high - bevel], [x - half, high - bevel],
    ], back, front, finish, bevel);
  }

  badge(parent, scale, y, z) {
    const badge = this.station(parent, '鐵禾・雙榫印', 0, y, z);
    const plate = (name, points, back, front, paint, bevel = 0) =>
      this.plate(badge, name, points.map(([x, y]) => [x * scale, y * scale]),
        back * scale, front * scale, paint, bevel * scale);
    plate('Inset enamel maker plate', [
      [-0.84, -0.36], [0.65, -0.36], [0.84, -0.17], [0.84, 0.36],
      [-0.65, 0.36], [-0.84, 0.17],
    ], -0.15, 0.025, 'paint_b', 0.018);
    const tine = [[-0.32, -0.23], [-0.10, -0.23], [0.17, 0.05], [0.17, 0.22],
      [-0.02, 0.22], [-0.02, 0.10], [-0.32, -0.14]];
    for (const [i, offset] of [-0.19, 0.35].entries()) {
      plate('Stamped tine ' + (i + 1), tine.map(([x, y]) => [x + offset, y]),
        0.021, 0.045, 'bare_alu');
    }
  }
}

function bell(shop, parent, height, exit, throat, slope, power, rows) {
  const wall = exit * 0.027;
  const contour = Array.from({ length: rows + 1 }, (_, i) => {
    const t = i / rows;
    return [mix(exit, throat, slope * t + (1 - slope) * t ** power), height * t];
  });
  const inner = contour.map(([r, y]) => [r - wall * (1 + 0.45 * y / height), y]);
  shop.turn(parent, 'Bell outer wall', contour, 'heat_metal');
  shop.turn(parent, 'Bell inner liner', [...inner].reverse(), 'ablator');
  shop.turn(parent, 'Machined exit lip', [[inner[0][0], 0], [exit, 0]], 'steel');
  shop.turn(parent, 'Recessed throat rim', [contour.at(-1), inner.at(-1)], 'heat_metal');
  shop.disk(parent, 'Recessed throat face', inner.at(-1)[0], height, false, 'dark_metal');
}

function pin(shop, parent, name, x, y, z, scale) {
  const w = scale * 0.43;
  const b = scale * 0.055;
  for (const side of [-1, 1]) {
    shop.block(parent, name + ' clevis ear ' + side, w * 0.42, y - scale * 0.39,
      y + scale * 0.39, z - scale * 0.53, z + scale * 0.13, 'paint_b', b, x + side * w);
  }
  shop.cylinder(parent, name + ' transverse pin', [x - 1.29 * w, y, z - b], [x + 1.29 * w, y, z - b],
    scale * 0.19, 'steel', 16);
  shop.cylinder(parent, name + ' pin head', [x - 1.53 * w, y, z - b], [x - 1.24 * w, y, z - b],
    scale * 0.26, 'bare_alu', 12, scale * 0.23);
}

function raceway(shop, parent, low, high, skin, width, offset) {
  const b = width * 0.075;
  const end = width * 0.78;
  const base = skin - width * 0.16;
  const rail = skin + width * 0.19;
  shop.block(parent, 'Recessed raceway bed', width, low + end, high - end, base, rail,
    'dark_metal', b);
  for (const side of [-1, 1]) {
    shop.block(parent, 'Folded channel edge ' + side, width * 0.18, low + end, high - end,
      rail - b, rail + width * 0.21, 'bare_alu', b * 0.49, side * width * 0.41);
  }
  for (const y of [low, high - end * 1.09]) {
    shop.block(parent, 'Harness terminal', width * 1.34, y, y + end * 1.09,
      base, rail + width * 0.31, 'paint_b', b);
  }
  const start = low + end * 0.80;
  const stop = high - end * 0.80;
  const length = stop - start;
  shop.line(parent, 'Clipped harness', [
    [-offset, start, rail], [-offset, start + length * 0.11, rail + width * 0.10],
    [0, start + length * 0.27, rail + width * 0.10],
    [0, start + length * 0.72, rail + width * 0.10],
    [offset, stop - length * 0.11, rail + width * 0.10], [offset, stop, rail],
  ], width * 0.073, 'cable', 18);
  for (const fraction of [0.25, 0.51, 0.75]) {
    const y = mix(low, high, fraction);
    shop.block(parent, 'Raceway cable keeper', width, y - b * 1.4, y + b * 1.4,
      rail + b * 0.2, rail + width * 0.22, 'paint_b', b * 0.4);
  }
}

function booster(T, d, r0, r1, spec) {
  const shop = new Shop(T, spec.name);
  const root = shop.root;
  const h = d.h;
  const size = Math.min(r0, r1);
  const skin = size * spec.shell;
  const aft = spec.bellLength * r0;
  const start = aft + size * spec.skirt;
  const shoulder = h - size * spec.head;
  const bevel = size * 0.018;

  bell(shop, root, aft, r0, r0 * spec.throat, spec.slope, spec.power, spec.rows);
  shop.turn(root, 'Recessed aft dome and thrust skirt', [
    [spec.throat * r0, aft],
    [spec.throat * r0 * 1.10, aft + size * 0.026],
    [skin * spec.haunch, aft + size * 0.059], [skin * 0.94, aft + size * 0.103],
    [skin, start - bevel], [skin, start],
  ], 'dark_metal');
  const tailY = start - size * 0.06;
  shop.collar(root, 'Aft indexing rim', skin * 0.88, size * 0.964,
    tailY, start + size * 0.065, 'paint_b', bevel * 0.55);

  const stations = [start, ...spec.joints.map(t => mix(start, shoulder, t)), shoulder];
  for (let i = 0; i < stations.length - 1; i++) {
    const low = stations[i];
    const high = stations[i + 1];
    shop.turn(root, 'Welded case course ' + (i + 1), [
      [skin - bevel, low], [skin, low + bevel], [skin, high - bevel], [skin - bevel, high],
    ], 'paint_a');
    if (i === 0) continue;
    shop.turn(root, 'Stepped splice and weld bead ' + i, [
      [skin - bevel, low - bevel * 2.0], [skin + bevel * 0.4, low - bevel * 1.5],
      [size * 0.947, low - bevel * 0.72], [size * 0.955, low],
      [size * 0.947, low + bevel * 0.72], [skin + bevel * 0.4, low + bevel * 1.5],
      [skin - bevel, low + bevel * 2.0],
    ], i % 2 ? 'steel' : 'paint_b');
  }

  const top = h - size * 0.08;
  shop.turn(root, 'Stepped forward head', [
    [skin - bevel, shoulder - bevel], [skin + bevel * 0.8, shoulder],
    [skin + bevel * 1.2, shoulder + bevel * 1.4], [r1 - r1 * 0.042, top - bevel * 1.7],
    [r1, top], [r1, h - r1 * 0.004], [r1 * 0.996, h],
  ], 'paint_b');
  shop.turn(root, 'Flat forward mating face', [
    [r1 * 0.996, h], [r1 * 0.70, h], [r1 * 0.675, h - size * 0.03],
  ], 'bare_alu');
  shop.disk(root, 'Recessed forward closure', r1 * 0.675, h - size * 0.03, true, 'dark_metal');
  for (let i = 0; i < spec.keys; i++) {
    const angle = tau * (i + 0.5) / spec.keys;
    const station = shop.station(root, 'Head key station ' + (i + 1), angle);
    const y = shoulder + (top - shoulder) * 0.73;
    const cap = size * 0.015;
    shop.cylinder(station, 'Countersunk flange screw',
      [0, h - size * 0.030, r1 * 0.63], [0, h - size * 0.014, r1 * 0.63],
      cap, 'steel', 6, cap * 0.88);
    pin(shop, station, 'Captive head key', 0, y, mix(skin, r1 * 0.958, 0.76), size * 0.083);
  }

  const stripe = mix(start, shoulder, spec.stripe);
  shop.turn(root, 'Olive identification band', [
    [skin - bevel * 0.5, stripe - size * spec.band * 0.5], [skin + bevel * 0.5, stripe - size * spec.band * 0.43],
    [skin + bevel * 0.5, stripe + size * spec.band * 0.43], [skin - bevel * 0.5, stripe + size * spec.band * 0.5],
  ], 'paint_b');
  shop.badge(root, size * 0.21, stripe, skin + bevel * 0.54);

  for (const [i, angle] of spec.trays.entries()) {
    const rail = shop.station(root, 'Aft-to-forward electrical tray ' + (i + 1), angle);
    const width = size * (i === 0 ? spec.trayWidth : spec.trayWidth * 0.80);
    raceway(shop, rail, start - size * 0.02, shoulder + size * 0.027, skin, width, width * 0.24);
    for (const y of stations.slice(1, -1)) {
      const half = width * 0.64;
      shop.plate(rail, 'Raised splice jumper guard', [
        [-half, y - bevel * 0.90], [-half * 0.76, y - bevel * 1.7],
        [half * 0.76, y - bevel * 1.7], [half, y - bevel * 0.90],
        [half, y + bevel * 0.90], [half * 0.76, y + bevel * 1.7],
        [-half * 0.76, y + bevel * 1.7], [-half, y + bevel * 0.90],
      ], skin + width * 0.17, size * 0.970, 'paint_b');
    }
  }
  return root;
}

const boosters = {
  srbS: {
    name: '鐵禾・岬砂', shell: 0.89, bellLength: 0.96, throat: 0.37, slope: 0.52, power: 2.1, rows: 13,
    skirt: 0.35, head: 0.49, haunch: 0.63, joints: [0.49], keys: 4,
    stripe: 0.79, band: 0.24, trays: [1.40], trayWidth: 0.14,
  },
  srb: {
    name: '鐵禾・礫脊', shell: 0.91, bellLength: 1.57, throat: 0.40, slope: 0.28, power: 2.55, rows: 18,
    skirt: 0.24, head: 0.76, haunch: 0.84, joints: [0.28, 0.60, 0.83], keys: 6,
    stripe: 0.71, band: 0.42, trays: [1.10], trayWidth: 0.16,
  },
  srbM: {
    name: '鐵禾・迴磧', shell: 0.88, bellLength: 0.62, throat: 0.53, slope: 0.70, power: 1.85, rows: 12,
    skirt: 0.53, head: 0.65, haunch: 0.90, joints: [0.33, 0.76], keys: 6,
    stripe: 0.52, band: 0.34, trays: [1.28, -1.4], trayWidth: 0.17,
  },
  srbL: {
    name: '鐵禾・層丘', shell: 0.90, bellLength: 1.29, throat: 0.47, slope: 0.38, power: 3.4, rows: 20,
    skirt: 0.48, head: 0.40, haunch: 0.71, joints: [0.14, 0.38, 0.63, 0.82], keys: 8,
    stripe: 0.28, band: 0.49, trays: [0.92, 3.82], trayWidth: 0.17,
  },
  srbX: {
    name: '鐵禾・稜原', shell: 0.89, bellLength: 1.91, throat: 0.42, slope: 0.18, power: 4.2, rows: 18,
    skirt: 0.37, head: 1.04, haunch: 0.95, joints: [0.18, 0.32, 0.56, 0.73, 0.88], keys: 10,
    stripe: 0.44, band: 0.64, trays: [0.80, 2.58, 4.63], trayWidth: 0.16,
  },
};

function separationRing(T, { h }, r0, r1, twin) {
  const shop = new Shop(T, twin ? '鐵禾・對楔' : '鐵禾・止齒');
  const root = shop.root;
  const waist = twin ? 0.5 : 0.41;
  const lower = (twin ? 0.32 : 0.27) * h;
  const upper = (twin ? 0.68 : 0.67) * h;
  const ringWall = r => Math.min(r * 0.27, 0.12);
  const edge = r => Math.min(r * 0.005, h * 0.016);
  const inner0 = r0 - ringWall(r0);
  const inner1 = r1 - ringWall(r1);
  const shoulder0 = r0 - ringWall(r0) * 0.60;
  const shoulder1 = r1 - ringWall(r1) * 0.60;
  const radiusAt = y => mix(r0, r1, (y - lower) / (upper - lower));
  const waistInset = r => Math.min(r * 0.14, 0.074);
  const sleeve = [(waist - 0.048) * h, (waist + 0.048) * h];
  const outside = y => radiusAt(y) - waistInset(radiusAt(y));
  const inside = y => radiusAt(y) - ringWall(radiusAt(y));

  shop.turn(root, 'Recessed shear sleeve', [
    [shoulder0, lower], ...sleeve.map(y => [outside(y), y]), [shoulder1, upper],
  ], 'dark_metal');
  shop.turn(root, 'Open bore and stepped inner seats', [
    [inner1 + edge(r1), h], [inner1, h - edge(r1)], [inner1, upper],
    ...[...sleeve].reverse().map(y => [inside(y), y]),
    [inner0, lower], [inner0, edge(r0)], [inner0 + edge(r0), 0],
  ], 'steel');
  shop.turn(root, 'Lower olive lug carrier', [
    [r0 - edge(r0), 0], [r0, edge(r0)], [r0, h * 0.11],
    [r0 - ringWall(r0) * 0.17, h * 0.16], [r0 - ringWall(r0) * 0.17, lower - h * 0.02],
    [shoulder0, lower],
  ], twin ? 'paint_b' : 'paint_a');
  shop.turn(root, 'Upper olive lug carrier', [
    [shoulder1, upper],
    [r1 - ringWall(r1) * 0.17, upper + h * 0.02], [r1 - ringWall(r1) * 0.17, h * 0.84],
    [r1, h * 0.89], [r1, h - edge(r1)], [r1 - edge(r1), h],
  ], 'paint_b');
  shop.turn(root, 'Planar lower interface', [[inner0 + edge(r0), 0], [r0 - edge(r0), 0]], 'bare_alu');
  shop.turn(root, 'Planar upper interface', [[r1 - edge(r1), h], [inner1 + edge(r1), h]], 'bare_alu');

  const stations = Math.min(10, Math.max(4, 2 * Math.round(2 + (r0 + r1) * 0.625)));
  for (const [r, y, reverse, count] of [
    [r1, h * 0.759, false, stations],
    [r0, h * (twin ? 0.241 : 0.207), true, twin ? stations : 0],
  ]) {
    const scale = Math.min(h * 0.169, r * 0.141, ringWall(r) * 0.83);
    for (let i = 0; i < count; i++) {
      const angle = tau * (i + (reverse ? 0.5 : 0.0)) / count + 0.11;
      const pocket = shop.station(root, 'Indexing pocket ' + (reverse ? 'B' : 'A') + (i + 1), angle);
      pin(shop, pocket, 'Captured crosskey', 0, y, r - ringWall(r) * 0.10, scale);
      shop.block(pocket, 'Machined seat', scale * 1.58, y - scale * 0.48, y + scale * 0.48,
        r - ringWall(r) * 0.25, r - ringWall(r) * 0.14, 'dark_metal', scale * 0.035);
    }
  }
  const badgeY = h * (twin ? 0.755 : 0.215);
  const badgeR = twin ? r1 : r0;
  const markSize = Math.min(h * 0.13, badgeR * 0.115);
  shop.badge(shop.station(root, 'Enamel plate station', 0.11 + Math.PI / stations),
    markSize, badgeY, badgeR - ringWall(badgeR) * 0.164);

  const z0 = r0 - ringWall(r0) * 0.16;
  const z1 = r1 - ringWall(r1) * 0.16;
  const harness = shop.station(root, 'Keyed electrical bridge', 0.11 + tau * 2.42 / stations);
  const wire = Math.min(h * 0.020, ringWall(r0) * 0.09, ringWall(r1) * 0.09);
  const y0 = lower - h * 0.044;
  const y1 = upper + h * 0.044;
  for (const [r, y, z] of [[r0, y0, z0], [r1, y1, z1]]) {
    shop.block(harness, 'Cable gland', wire * 5, y - h * 0.02, y + h * 0.02,
      z - ringWall(r) * 0.07, z + wire, 'paint_a', wire * 0.22);
  }
  if (r0 === r1) {
    shop.line(harness, 'Flexible bridge in recess', [
      [0, y0, z0], [0, lower, shoulder0 + wire * 1.5],
      ...sleeve.map(y => [wire * 2, y, outside(y) + wire * 1.5]),
      [0, upper, shoulder1 + wire * 1.5], [0, y1, z1],
    ], wire, 'cable', 16);
  } else {
    shop.cylinder(harness, 'Straight taper jumper', [0, y0, z0], [0, y1, z1], wire, 'cable', 12);
    const y = (y0 + y1) * 0.5;
    const t = (y - sleeve[0]) / (sleeve[1] - sleeve[0]);
    const back = mix(outside(sleeve[0]), outside(sleeve[1]), t) - wire;
    const front = (z0 + z1) * 0.5 + wire;
    if (front > back + wire) {
      shop.block(harness, 'Jumper saddle', wire * 4, y - wire * 2, y + wire * 2,
        back, front, 'paint_b', wire * 0.3);
    }
  }
  return root;
}

function kickMotor(T, d, r0, r1) {
  const shop = new Shop(T, '鐵禾・跳砂');
  const root = shop.root;
  const h = d.h;
  const r = Math.min(r0, r1);
  const depth = d.depth ?? 2 * r;
  const motor = shop.station(root, 'Offset motor housing', 0, 0, depth - r * 0.69);
  bell(shop, motor, h * 0.25, r * 0.66, r * 0.30, 0.44, 2.3, 4);
  shop.turn(motor, 'Turned motor canister', [
    [r * 0.31, h * 0.245], [r * 0.56, h * 0.32],
    [r * 0.63, h * 0.36], [r * 0.63, h * 0.88], [r * 0.58, h * 0.92],
  ], 'paint_a');
  shop.turn(motor, 'Olive canister closure', [
    [r * 0.57, h * 0.88], [r * 0.69, h * 0.92], [r * 0.69, h * 0.981],
    [r * 0.63, h],
  ], 'paint_b');
  shop.disk(motor, 'Ignition closure face', r * 0.63, h, true, 'steel');
  const bevel = r * 0.032;
  shop.block(root, 'Flush fixing plate', 2 * r, 0.29 * h, 0.92 * h, 0, depth * 0.13,
    'paint_b', bevel);
  for (const y of [0.34 * h, 0.83 * h]) {
    shop.block(root, 'Motor clamp saddle', r * 1.39, y, y + h * 0.061,
      depth * 0.10, depth * 0.56, 'steel', bevel);
  }
  shop.block(root, 'Ignition raceway', r * 0.23, 0.37 * h, 0.85 * h,
    depth * 0.09, depth * 0.27, 'dark_metal', bevel, r * 0.64);
  shop.line(root, 'Harness between saddles', [
    [r * 0.65, h * 0.38, depth * 0.24], [r * 0.70, h * 0.49, depth * 0.27],
    [r * 0.69, h * 0.71, depth * 0.27], [r * 0.65, h * 0.83, depth * 0.24],
  ], r * 0.034, 'cable', 6);
  shop.badge(root, r * 0.39, h * 0.67, depth - r * 0.050);
  return root;
}

function radialRelease(T, d, r0, r1, variant) {
  const names = { rail: '鐵禾・長榫', wedge: '鐵禾・扁扣', feed: '鐵禾・流鉤' };
  const shop = new Shop(T, names[variant]);
  const root = shop.root;
  const { h, depth } = d;
  const r = Math.max(r0, r1);
  const b = Math.min(0.006, r * 0.04);
  const xy = points => points.map(([x, y]) => [x * r, y * h]);
  shop.plate(root, 'Chamfered hull interface', xy([
    [-1, 0.09], [-0.69, 0], [0.69, 0], [1, 0.09], [1, 0.91],
    [0.69, 1], [-0.69, 1], [-1, 0.91],
  ]), 0, depth * 0.17, 'paint_b');

  const outer = {
    rail: [[-0.66, 0.12], [0.60, 0.12], [0.78, 0.23], [0.78, 0.80], [0.51, 0.92],
      [-0.51, 0.92], [-0.76, 0.74], [-0.76, 0.26]],
    wedge: [[-0.77, 0.20], [0.49, 0.18], [0.83, 0.44], [0.71, 0.73], [0.28, 0.88],
      [-0.77, 0.78]],
    feed: [[-0.78, 0.13], [-0.08, 0.13], [0.12, 0.29], [0.12, 0.69], [0.42, 0.78],
      [0.42, 0.89], [-0.66, 0.89], [-0.81, 0.72], [-0.46, 0.63], [-0.46, 0.37], [-0.78, 0.28]],
  }[variant];
  shop.plate(root, 'Bevelled shear body', xy(outer), depth * 0.13, depth * 0.68, 'paint_a', b);
  const heights = variant === 'wedge' ? [0.52] : [0.23, 0.79];
  const jawX = variant === 'feed' ? -0.35 * r : 0;
  for (const fraction of heights) {
    const y = fraction * h;
    const span = variant === 'wedge' ? h * 0.44 : h * 0.13;
    shop.block(root, 'Machined capture shoe', r * 1.23, y - span * 0.50, y + span * 0.50,
      depth * 0.62, depth * 0.89, 'dark_metal', b, jawX);
    for (const side of [-1, 1]) {
      shop.block(root, 'Contact wear pad', r * 0.23, y - span * 0.45, y + span * 0.45,
        depth * 0.86, depth, 'steel', b * 0.75, jawX + side * r * 0.52);
    }
    pin(shop, root, 'Captive transverse latch', jawX, y, depth * 0.93, Math.min(r * 0.50, h * 0.105));
  }
  const stampX = { rail: -0.33, wedge: 0, feed: -0.22 }[variant] * r;
  const stampY = variant === 'wedge' ? h * 0.805 : h * 0.55;
  const stampZ = variant === 'wedge' ? depth * 0.68 : depth * 0.675;
  shop.badge(shop.station(root, 'Release plate station', 0).translateX(stampX),
    Math.min(h * 0.11, r * 0.44), stampY, stampZ);
  if (variant === 'feed') {
    for (const y of [0.26 * h, 0.75 * h]) {
      shop.cylinder(root, 'Transfer line union', [0.40 * r, y, depth * 0.35], [0.40 * r, y, depth * 0.78],
        r * 0.20, 'steel', 16, r * 0.16);
      shop.block(root, 'Union mounting boss', r * 0.57, y - b * 3, y + b * 3,
        depth * 0.12, depth * 0.52, 'paint_b', b * 0.60, r * 0.35);
    }
    shop.line(root, 'Exposed offset transfer jumper', [
      [0.40 * r, 0.26 * h, depth * 0.75], [0.59 * r, 0.31 * h, depth * 0.83],
      [0.64 * r, 0.48 * h, depth * 0.84], [0.56 * r, 0.66 * h, depth * 0.84],
      [0.40 * r, 0.75 * h, depth * 0.75],
    ], r * 0.095, 'steel', 18);
    shop.block(root, 'Jumper vibration saddle', r * 1.08, h * 0.48, h * 0.52,
      depth * 0.12, depth * 0.89, 'paint_b', b, r * 0.23);
  } else if (variant === 'rail') {
    const rail = shop.station(root, 'Offset electrical tray', 0).translateX(r * 0.34);
    raceway(shop, rail, 0.33 * h, 0.72 * h, depth * 0.68, r * 0.29, r * 0.07);
  } else {
    shop.block(root, 'Short keyed cable cover', r * 0.23, h * 0.29, h * 0.69,
      depth * 0.625, depth * 0.76, 'paint_b', b * 0.6, r * 0.73);
  }
  return root;
}

export const parts = {
  srbS: (T, d, r0, r1) => booster(T, d, r0, r1, boosters.srbS),
  srb: (T, d, r0, r1) => booster(T, d, r0, r1, boosters.srb),
  srbM: (T, d, r0, r1) => booster(T, d, r0, r1, boosters.srbM),
  srbL: (T, d, r0, r1) => booster(T, d, r0, r1, boosters.srbL),
  sep: kickMotor,
  srbX: (T, d, r0, r1) => booster(T, d, r0, r1, boosters.srbX),
  dec: (T, d, r0, r1) => separationRing(T, d, r0, r1, false),
  rdec: (T, d, r0, r1) => radialRelease(T, d, r0, r1, 'rail'),
  rdecS: (T, d, r0, r1) => radialRelease(T, d, r0, r1, 'wedge'),
  rfeed: (T, d, r0, r1) => radialRelease(T, d, r0, r1, 'feed'),
  sepr: (T, d, r0, r1) => separationRing(T, d, r0, r1, true),
};
