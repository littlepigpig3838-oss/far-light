// Fudao flight power hardware. Builders take dimensions in metres.
const caches = new WeakMap();
const tau = 2 * Math.PI;
const finishes = {
  paint_a: [0xaeb3b5, 0.32, 0.50], paint_b: [0xc0762f, 0.48, 0.50],
  bare_alu: [0xaab6b9, 0.72, 0.35], steel: [0x79878e, 0.77, 0.38],
  dark_metal: [0x30393c, 0.65, 0.43], heat_metal: [0x62564c, 0.69, 0.45],
  carbon: [0x20292e, 0.32, 0.56], solar: [0x21384f, 0.48, 0.30],
  foil_silver: [0xb6bdbe, 0.68, 0.43], cable: [0x424d50, 0.12, 0.72],
  rubber: [0x242728, 0.02, 0.84],
};

const clipped = (left, right, low, high, dx, dy) => [
  [left + dx, low], [right - dx, low], [right, low + dy], [right, high - dy],
  [right - dx, high], [left + dx, high], [left, high - dy], [left, low + dy],
];

function createShop(T, name, d, r0, r1) {
  const root = new T.Group();
  root.name = name;
  if (!caches.has(T)) caches.set(T, new Map());
  const materials = caches.get(T);
  const upright = d.side && d.bottomMount;
  const depth = d.depth ?? 2 * Math.max(r0, r1);
  const workHeight = d.h * (upright ? 0.90 : 1);
  const yAt = (y) => d.h * (upright ? 0.05 : 0) + workHeight * y;
  const zAt = (z) => depth * (z - (upright ? 0.5 : 0));
  const xAt = (x, y) => x * (r0 + (r1 - r0) * y);
  const point = ([x, y, z]) => new T.Vector3(xAt(x, y), yAt(y), zAt(z));

  function mesh(parent, label, geometry, finish) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const item = new T.Mesh(geometry, materials.get(finish));
    item.name = label;
    item.position.copy(parent.position).negate();
    parent.add(item);
    return item;
  }

  function group(name, pivot) {
    const item = new T.Group();
    item.name = name;
    item.position.copy(point(pivot));
    root.add(item);
    return item;
  }

  // The footprint is in XY. A linear slope sets the pitch of deployed membranes.
  function plate(parent, label, outline, back, front, finish, slope = 0, bevel = 0) {
    const pitch = slope * depth / workHeight;
    const stretch = Math.hypot(1, pitch);
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(xAt(x, y), yAt(y))));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: depth * (front - back), steps: 1,
      bevelEnabled: bevel > 0, bevelSegments: 1, bevelSize: bevel, bevelThickness: bevel,
      UVGenerator: {
        generateTopUV(_geometry, vertices, ...face) {
          return face.map((i) => new T.Vector2(vertices[3 * i], vertices[3 * i + 1] * stretch));
        },
        generateSideWallUV(_geometry, vertices, ...face) {
          const points = face.map((i) => {
            const v = new T.Vector3().fromArray(vertices, 3 * i);
            v.z += pitch * v.y;
            return v;
          });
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
    geometry.applyMatrix4(new T.Matrix4().set(
      1, 0, 0, 0,
      0, 1, 0, 0,
      0, pitch, 1, zAt(back) - pitch * yAt(0),
      0, 0, 0, 1,
    ));
    return mesh(parent, label, geometry, finish);
  }

  function pinBetween(parent, label, start, end, radius, finish, sides = 48, tip = radius) {
    const axis = end.clone().sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const { position, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        const edgeRadius = i <= sides ? tip : radius;
        uv.setXY(i, uv.getX(i) * tau * edgeRadius, uv.getY(i) * Math.hypot(length, radius - tip));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const item = mesh(parent, label, geometry, finish);
    item.position.add(start).addScaledVector(axis, 0.5);
    item.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
  }

  function pin(parent, label, start, end, radius, finish, sides = 48) {
    pinBetween(parent, label, point(start), point(end), radius, finish, sides);
  }

  function cord(parent, label, anchors, radius, finish, steps = 8) {
    const path = new T.CatmullRomCurve3(anchors.map(point));
    const geometry = new T.TubeGeometry(path, steps, radius, 6);
    const length = path.getLength();
    const uv = geometry.attributes.uv;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 6 * radius);
    }
    mesh(parent, label, geometry, finish);
  }

  function shoe(width, face, inset = 0.055) {
    plate(root, 'Keyed mount shoe', clipped(-width, width, 0, 1, width * 0.22, inset), 0, face, 'paint_a');
    if (upright) {
      const collar = d.h * 0.018;
      const taper = Math.min(0.004, r0 * 0.08, r1 * 0.08);
      pinBetween(root, 'Lower centered foot', new T.Vector3(0, 0, 0),
        new T.Vector3(0, collar, 0), r0, 'paint_b', 48, r0 - taper);
      pinBetween(root, 'Lower flange neck', new T.Vector3(0, collar, 0),
        new T.Vector3(0, yAt(0.12), 0), r0 - taper, 'dark_metal', 48, xAt(width * 0.85, 0.12));
      pinBetween(root, 'Upper flange neck', new T.Vector3(0, yAt(0.88), 0),
        new T.Vector3(0, d.h - collar, 0), xAt(width * 0.85, 0.88), 'dark_metal', 48, r1 - taper);
      pinBetween(root, 'Upper centered flange', new T.Vector3(0, d.h - collar, 0),
        new T.Vector3(0, d.h, 0), r1 - taper, 'paint_b', 48, r1);
    }
  }

  function stamp(y, z, width = 0.75) {
    const mark = group('Fudao suspended shoal mark', [0, y, z]);
    const marks = [
      [[-.59, .08], [-.14, .08], [-.01, .35], [-.29, .35]],
      [[-.06, .08], [.60, .08], [.37, .35], [.10, .35]],
      [[-.36, -.17], [.22, -.17], [.40, -.04], [-.54, -.04]],
    ];
    marks.forEach((shape, i) => {
      plate(mark, 'Stamped facet ' + (i + 1),
        shape.map(([x, dy]) => [x * width, y + dy * 0.085]), z - 0.002, z + 0.011, 'paint_b');
    });
  }

  return { root, group, plate, pin, cord, shoe, stamp };
}

function fan(T, d, r0, r1) {
  const s = createShop(T, '浮島・弧帷', d, r0, r1);
  const { root, plate, pin, cord } = s;
  s.shoe(0.62, 0.16);
  plate(root, 'Offset actuator saddle', [
    [-.60, .24], [.60, .24], [.75, .30], [.65, .58], [.34, .67], [-.34, .67], [-.65, .58], [-.75, .30],
  ], .145, .36, 'dark_metal', 0, .0012);
  plate(root, 'Copper keeper yoke', clipped(-.54, .54, .25, .35, .13, .021), .35, .49, 'paint_b');
  s.stamp(.155, .16);
  for (const sign of [-1, 1]) {
    pin(root, 'Saddle retaining screw', [sign * .46, .292, .48], [sign * .46, .292, .50], .005, 'steel', 6);
  }

  const cy = .48;
  const panel = s.group('panel', [0, cy, .49]);
  pin(root, 'Stationary tracking journal', [0, cy, .33], [0, cy, .515], .027, 'steel');
  pin(panel, 'Copper rotating hub', [0, cy, .48], [0, cy, .715], .024, 'paint_b');
  pin(panel, 'Hub nose locknut', [0, cy, .711], [0, cy, .759], .013, 'dark_metal', 6);

  const pitch = .6;
  const leading = 112 * Math.PI / 180;
  const polar = (angle, radius) => [.998 * radius * Math.sin(angle), cy + .39 * radius * Math.cos(angle)];
  function sector(start, end, inner, outer, steps) {
    const arc = Array.from({ length: steps + 1 }, (_, i) => start + (end - start) * i / steps);
    return [...arc.map((a) => polar(a, outer)), ...arc.reverse().map((a) => polar(a, inner))];
  }
  const membrane = .741 - pitch * cy;
  plate(panel, 'Pleated membrane carrier', sector(-leading, leading, .19, .996, 40),
    membrane - .018, membrane, 'carbon', pitch);
  plate(panel, 'Continuous tension hem', sector(-leading, leading, .94, 1, 40),
    membrane - .023, .766 - pitch * cy, 'bare_alu', pitch);

  const leaves = 8;
  const interval = 2 * leading / leaves;
  for (let leaf = 0; leaf < leaves; leaf++) {
    const start = -leading + leaf * interval;
    for (let row = 0; row < 3; row++) {
      const inner = .28 + row * .213;
      plate(panel, 'Photovoltaic fan gore', sector(start + .021, start + interval - .021, inner, inner + .19, 4),
        membrane - .001, membrane + .007, 'solar', pitch);
    }
  }
  for (let rib = 0; rib <= leaves; rib++) {
    const angle = -leading + rib * interval;
    const anchors = [.14, .54, .969].map((radius) => {
      const [x, y] = polar(angle, radius);
      return [x, y, membrane - .013 + pitch * y];
    });
    cord(panel, 'Radial tension stay', anchors, .00165, 'cable', 3);
  }
  return root;
}

function roll(T, d, r0, r1) {
  const s = createShop(T, '浮島・引緯', d, r0, r1);
  const { root, plate, pin, cord } = s;
  s.shoe(.66, .145);
  plate(root, 'Recessed power bay', clipped(-.53, .53, .092, .43, .12, .035), .13, .241, 'dark_metal', 0, .0013);
  plate(root, 'Service bay lid', clipped(-.45, .45, .12, .32, .10, .022), .235, .279, 'paint_a', 0, .001);
  s.stamp(.217, .284);

  const panel = s.group('panel', [0, .337, .447]);
  pin(root, 'Fixed tracking flange', [0, .337, .222], [0, .337, .460], .023, 'steel');
  plate(panel, 'Swivel cheek bridge', clipped(-.94, .94, .294, .391, .14, .020), .426, .549, 'dark_metal', 0, .0012);
  pin(panel, 'Foil supply drum', [-.84, .346, .573], [.84, .346, .573], .034, 'foil_silver');
  for (const sign of [-1, 1]) {
    pin(panel, 'Copper drum cap', [sign * .83, .346, .573], [sign * .987, .346, .573], .038, 'paint_b');
    pin(panel, 'Hex drive socket', [sign * .96, .346, .573], [sign * .998, .346, .573], .015, 'dark_metal', 6);
  }

  const pitch = .52;
  const foil = .624 - pitch * .34;
  plate(panel, 'Continuous roll laminate', clipped(-.84, .84, .343, .947, .06, .013),
    foil - .010, foil, 'carbon', pitch);
  for (let row = 0; row < 12; row++) {
    const y = .383 + row * .0455;
    for (const [left, right] of [[-.747, -.027], [.027, .747]]) {
      plate(panel, 'Transverse photovoltaic strip', clipped(left, right, y, y + .039, .018, .003),
        foil - .001, foil + .004, 'solar', pitch);
    }
  }
  for (const sign of [-1, 1]) {
    const edge = sign * .836;
    cord(panel, 'Braided selvage', [[edge, .354, foil + pitch * .354],
      [edge, .63, foil + pitch * .63], [edge, .936, foil + pitch * .936]], .0023, 'cable', 5);
    plate(panel, 'Tip beam end grip',
      clipped(sign * .75 - .18, sign * .75 + .18, .914, .968, .075, .012), .898, .989, 'paint_b');
  }
  plate(panel, 'Drawbar outer face', clipped(-.84, .84, .923, .973, .10, .014), .917, .996, 'bare_alu');
  plate(panel, 'Drawbar inset wedge', clipped(-.65, .65, .934, .96, .085, .006), .995, 1, 'dark_metal');
  return root;
}

function skin(T, d, r0, r1) {
  const s = createShop(T, '浮島・礫箔', d, r0, r1);
  const { root, plate, pin } = s;
  s.shoe(.88, .23, .03);
  plate(root, 'Conformal backing skin', clipped(-.975, .975, .025, .975, .22, .027),
    .205, .52, 'carbon', 0, .001);
  plate(root, 'Silver perimeter bondline', clipped(-.895, .895, .036, .964, .21, .027),
    .505, .61, 'foil_silver');
  plate(root, 'Flexible carrier face', clipped(-.815, .815, .055, .945, .15, .021), .60, .973, 'dark_metal');

  for (let row = 0; row < 13; row++) {
    const y = .102 + row * .061;
    for (let col = 0; col < 3; col++) {
      const x = -.742 + .494 * col;
      const skew = row % 2 === 0 ? .052 : -.052;
      const cell = clipped(x, x + .447, y, y + .054, .044, .006)
        .map(([px, py]) => [px + skew * ((py - y) / .054 - .5), py]);
      plate(root, 'Shingled thin-film cell', cell, .970, 1, 'solar');
    }
  }
  for (const sign of [-1, 1]) {
    const edge = sign * .845;
    plate(root, 'Folded side trim', clipped(edge - .035, edge + .035, .098, .902, .015, .011),
      .595, .889, 'bare_alu');
  }
  for (const y of [.063, .916]) {
    plate(root, 'Copper connector end shoe', clipped(-.62, .62, y - .025, y + .029, .16, .012), .59, .845, 'paint_b');
    for (const sign of [-1, 1]) {
      pin(root, 'End shoe rivet', [sign * .48, y, .84], [sign * .48, y, .91], .0027, 'steel', 6);
    }
  }
  plate(root, 'Upper junction cover', clipped(-.27, .27, .895, .942, .09, .010), .816, .965, 'paint_a');
  s.stamp(.917, .966, .37);
  return root;
}

function heat(T, d, r0, r1) {
  const s = createShop(T, '浮島・晷脊', d, r0, r1);
  const { root, plate, pin, cord } = s;
  s.shoe(.76, .19, .064);
  plate(root, 'Isolation gasket', clipped(-.82, .82, .064, .936, .19, .055), .16, .251, 'rubber');
  plate(root, 'Faceted thermal enclosure', clipped(-.90, .90, .085, .915, .25, .096),
    .235, .635, 'paint_a', 0, .002);
  plate(root, 'Recessed radiator backplane', clipped(-.89, .89, .143, .839, .19, .060),
    .61, .689, 'heat_metal', 0, .0011);

  for (const [low, high] of [[.072, .205], [.797, .945]]) {
    plate(root, 'Segmented copper end casting', clipped(-.86, .86, low, high, .19, .044),
      .26, .783, 'paint_b', 0, .0018);
    plate(root, 'Inset end service plate', clipped(-.53, .53, low + .031, high - .027, .15, .012),
      .775, .824, 'dark_metal');
    for (const sign of [-1, 1]) {
      const y = (low + high) / 2;
      pin(root, 'End casting lock screw', [sign * .63, y, .77], [sign * .63, y, .805],
        .005, 'steel', 6);
    }
  }

  for (let row = 0; row < 12; row++) {
    const y = .21 + row * .0504;
    const tip = row < 6 ? .89 + .019 * row : .89 + .019 * (11 - row);
    for (const sign of [-1, 1]) {
      const center = sign * .53;
      const stagger = sign === 1 ? .014 : 0;
      plate(root, 'Swept radiator lamella', [
        [center - .322, y + stagger + .008], [center - .265, y + stagger],
        [center + .248, y + stagger], [center + .322, y + stagger + .015],
        [center + .235, y + stagger + .028], [center - .24, y + stagger + .029],
      ], .67, tip, row % 3 === 0 ? 'bare_alu' : 'heat_metal');
    }
  }
  plate(root, 'Tapered copper collector spine', [
    [-.14, .171], [.15, .171], [.24, .26], [.19, .71],
    [.28, .814], [.21, .868], [-.21, .868], [-.28, .814],
    [-.20, .71], [-.24, .26],
  ], .752, .99, 'paint_b', 0, .001);
  plate(root, 'Collector bolt cover', clipped(-.123, .123, .392, .676, .051, .031),
    .985, 1, 'dark_metal');
  for (const sign of [-1, 1]) {
    cord(root, 'Shielded end-plate harness', [[sign * .67, .194, .57],
      [sign * .885, .228, .59], [sign * .96, .34, .60], [sign * .898, .67, .57],
      [sign * .71, .82, .54]], .0032, 'cable', 14);
  }
  s.stamp(.886, .824, .73);
  return root;
}

export const parts = { fanP: fan, rollP: roll, skinP: skin, heatB: heat };

