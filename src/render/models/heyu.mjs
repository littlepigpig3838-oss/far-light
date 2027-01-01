const tau = 2 * Math.PI;
const radialSegments = 48;
const polar = (r, y, a) => [r * Math.sin(a), y, r * Math.cos(a)];
const mix = (a, b, t) => a + (b - a) * t;
const materialsByThree = new WeakMap();

class Shop {
  constructor(T, name) {
    this.T = T;
    this.root = new T.Group();
    this.root.name = name;
    if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
    this.materials = materialsByThree.get(T);
  }

  group(parent, name, at = [0, 0, 0]) {
    const node = new this.T.Group();
    node.name = name;
    node.position.set(...at);
    parent.add(node);
    return node;
  }

  mesh(parent, name, geometry, finish) {
    if (!this.materials.has(finish)) {
      this.materials.set(finish, new this.T.MeshStandardMaterial({ name: finish }));
    }
    const node = new this.T.Mesh(geometry, this.materials.get(finish));
    node.name = name;
    parent.add(node);
    return node;
  }

  revolve(parent, name, profile, finish) {
    const { T } = this;
    const geometry = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), radialSegments);
    const distance = [0];
    const slopes = [];
    for (let row = 1; row < profile.length; row++) {
      const [r, y] = profile[row];
      const [priorR, priorY] = profile[row - 1];
      const length = Math.hypot(r - priorR, y - priorY);
      distance.push(distance.at(-1) + length);
      slopes.push(new T.Vector2((y - priorY) / length, (priorR - r) / length));
    }
    const closed = profile[0][0] === profile.at(-1)[0] && profile[0][1] === profile.at(-1)[1];
    const rowNormals = profile.map((_, i) => {
      const before = slopes[i - 1] ?? (closed ? slopes.at(-1) : slopes[0]);
      const after = slopes[i] ?? (closed ? slopes[0] : slopes.at(-1));
      return before.clone().add(after).normalize();
    });
    const { normal, uv } = geometry.attributes;
    for (let i = 0; i < uv.count; i++) {
      const row = i % profile.length;
      const fraction = Math.floor(i / profile.length) / radialSegments;
      uv.setXY(i, tau * profile[row][0] * fraction, distance[row]);
      const n = rowNormals[row];
      normal.setXYZ(i, n.x * Math.sin(tau * fraction), n.y, n.x * Math.cos(tau * fraction));
    }
    return this.mesh(parent, name, geometry, finish);
  }

  ring(parent, name, inner, outer, low, high, finish, flange = false) {
    const bevel = Math.min((outer - inner) / 3, (high - low) / 3);
    const profile = flange
      ? [[outer - bevel, low], [outer, low + bevel], [outer, high],
        [inner, high], [inner, low], [outer - bevel, low]]
      : [[outer, low], [outer, high], [inner, high], [inner, low], [outer, low]];
    return this.revolve(parent, name, profile, finish);
  }

  pin(parent, name, from, to, radius, finish, sides = radialSegments, tip = radius) {
    const { T } = this;
    const start = new T.Vector3(...from);
    const axis = new T.Vector3(...to).sub(start);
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
    const node = this.mesh(parent, name, geometry, finish);
    node.position.copy(start.addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  tube(parent, name, points, radius, finish, steps = 6, sides = 6) {
    const { T } = this;
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const geometry = new T.TubeGeometry(curve, steps, radius, sides);
    const length = curve.getLength();
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * length, uv.getY(i) * 2 * sides * radius * Math.sin(Math.PI / sides));
    }
    return this.mesh(parent, name, geometry, finish);
  }

  plate(parent, name, outline, depth, finish, bevel = 0, holes = []) {
    const { T } = this;
    const path = (points, Path) => new Path(points.map(([x, y]) => new T.Vector2(x, y)));
    const shape = path(outline, T.Shape);
    shape.holes = holes.map((points) => path(points, T.Path));
    const geometry = new T.ExtrudeGeometry(shape, {
      steps: 1, depth, bevelEnabled: bevel > 0, bevelSegments: 1,
      bevelSize: bevel, bevelThickness: bevel,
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
    return this.mesh(parent, name, geometry, finish);
  }
}

function makeBadge(s, parent, y, z, width) {
  const badge = s.group(parent, '鶴羽・三羽印', [0, y, z]);
  const feathers = [
    [[-0.54, -0.10], [-0.13, -0.02], [0.09, 0.30], [-0.06, 0.22]],
    [[-0.29, -0.19], [0.12, -0.09], [0.40, 0.23], [0.24, 0.19]],
    [[0.00, -0.24], [0.32, -0.16], [0.56, 0.08], [0.43, 0.04]],
  ];
  feathers.forEach((outline, i) => {
    s.plate(badge, 'Stamped vane ' + (i + 1),
      outline.map(([x, y]) => [x * width, y * width]), width * 0.025, 'paint_b');
  });
}

function frame(s, h, r, hub, spokes, light = false) {
  const top = 0.955 * h;
  const flangeInner = r * (light ? 0.74 : 0.80);
  s.ring(s.root, 'Top mating flange', flangeInner, r, top, h, 'paint_a', !light);
  const bolts = Math.max(6, Math.min(18, Math.round(10 * r)));
  for (let i = 0; i < bolts; i++) {
    const a = tau * (i + 0.5) / bolts;
    const pitch = (r + flangeInner) / 2;
    const size = Math.min(h * 0.025, r * 0.025);
    s.pin(s.root, 'Captive flange bolt ' + (i + 1), polar(pitch, top - size * 0.46, a),
      polar(pitch, top + size * 0.2, a), size, 'steel', 6, size * 0.88);
  }
  const web = Math.min(r * 0.095, h * 0.065);
  for (let i = 0; i < spokes; i++) {
    const a = tau * (i + 0.5) / spokes;
    const points = [
      [hub * 0.86, h * 0.804], [hub * 1.17, h * 0.813],
      [r * 0.925, top + 0.007 * h], [r * 0.77, top + 0.007 * h],
    ];
    const shoe = s.group(s.root, 'Thrust web ' + (i + 1));
    shoe.rotation.y = Math.PI / 2 - a;
    s.plate(shoe, 'Tapered triangular web', points, web, 'paint_a', web * 0.12).position.z = -web / 2;
    s.plate(shoe, 'Web doubler', [
      [hub, 0.829 * h], [r * 0.82, top - 0.002 * h], [r * 0.72, top - 0.003 * h],
    ], web * 0.065, 'bare_alu').position.z = web * 0.49;
  }
  const panel = s.plate(s.root, 'Identification shoe', [
    [-r * 0.16, h * 0.882], [r * 0.16, h * 0.882],
    [r * 0.22, h * 0.968], [-r * 0.22, h * 0.968],
  ], r * 0.014, 'paint_a');
  panel.position.z = r * 0.81;
  makeBadge(s, s.root, h * 0.924, r * 0.825, Math.min(r * 0.26, h * 0.13));
}

// Each contour has a different exit tangent, expansion knee and throat height.
function bell(s, parent, h, exit, throat, spec, compact = false) {
  const [length, exitSlope, knee, tubeCount, tubeSteps = 6] = spec;
  const span = length * h;
  const steps = compact ? 4 : 8;
  const radius = (t) => mix(exit, throat, exitSlope * t + (1 - exitSlope) * t ** knee);
  const wall = Math.min(exit * 0.023, h * 0.009);
  const skin = Array.from({ length: steps + 1 }, (_, i) => [radius(i / steps), span * i / steps]);
  const liner = skin.map(([r, y]) => [r - wall, y]);
  // Continuous sheet with a rolled lip and return into the injector neck.
  s.revolve(parent, 'Exit lip', [liner[0], [exit, 0], [exit - wall * 0.08, wall * 0.50], skin[1]],
    'heat_metal');
  s.revolve(parent, 'Drawn nozzle jacket', skin.slice(1), 'heat_metal');
  s.revolve(parent, 'Hot-face liner', [skin.at(-1), ...liner.toReversed()], 'heat_metal');
  const tubeRadius = Math.min(exit * 0.011, h * 0.008);
  for (let i = 0; i < tubeCount; i++) {
    const a = tau * i / tubeCount;
    const points = skin.slice(1).map(([r, y], j) => {
      const drift = (j / (steps - 1)) ** 2 * (compact ? 0.09 : 0.14);
      return polar(r + tubeRadius * 0.48, y, a + drift);
    });
    s.tube(parent, 'Cooling return ' + (i + 1), points, tubeRadius, 'bare_alu',
      compact ? steps - 1 : tubeSteps, compact ? 4 : 6);
  }
  return { span, radius };
}

function circuit(s, parent, h, hub, span, r, layout) {
  for (const [i, [a, reach, high, turn]] of layout.entries()) {
    const pod = r * reach;
    const y = h * high;
    const size = Math.min(h * 0.047, r * 0.049);
    const p = polar(pod, y, a);
    const end = polar(pod, y + 2.4 * size, a);
    s.pin(parent, 'Feed pump ' + (i + 1), p, end, size, 'bare_alu', radialSegments, size * 0.84);
    s.pin(parent, 'Pump hold-down ' + (i + 1), polar(hub * 0.89, y + size, a),
      polar(pod, y + size, a), size * 0.66, 'dark_metal', 6);
    const collar = polar(pod, y + size * 2.8, a);
    s.pin(parent, 'Oxide-red feed union ' + (i + 1), end, collar, size * 0.69, 'paint_b', 12);
    s.tube(parent, 'Inlet dogleg ' + (i + 1),
      [end, collar, polar(pod * 0.91, h * 0.875, a + turn), polar(hub * 0.93, h * 0.865, a + turn)],
      size * 0.37, 'steel');
    s.tube(parent, 'Cooling feed ' + (i + 1), [
      p, polar(pod, mix(y, span, 0.30), a - turn * 0.30),
      polar(mix(pod, hub, 0.55), mix(y, span, 0.72), a - turn),
      polar(hub * 0.94, span + size * 0.20, a - turn),
    ], size * 0.43, 'steel', 8);
  }
}

function actuator(s, parent, moving, upper, lower, size, index, sides = 12) {
  const { T } = s;
  const delta = new T.Vector3(...lower).sub(new T.Vector3(...upper));
  const length = delta.length();
  const hinge = s.group(parent, 'move_actuator_' + index, upper);
  hinge.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), delta.normalize());
  s.pin(parent, 'Fixed clevis ' + index, upper, [upper[0], upper[1] + size * 1.6, upper[2]],
    size * 1.03, 'dark_metal', sides);
  s.pin(moving, 'Moving clevis ' + index, lower, [lower[0], lower[1] + size * 1.6, lower[2]],
    size * 1.05, 'dark_metal', sides);
  s.pin(hinge, 'Actuator cylinder', [0, 0, 0], [0, length * 0.59, 0], size, 'bare_alu', sides);
  s.pin(hinge, 'Actuator gland', [0, length * 0.55, 0], [0, length * 0.63, 0], size * 1.07, 'paint_b', sides);
  s.pin(hinge, 'Slender actuator rod', [0, length * 0.60, 0], [0, length, 0], size * 0.44, 'steel', sides);
}

const axialModels = {
  titan: {
    name: '鶴羽・疏雲長筒', bell: [0.70, 0.19, 1.75, 28], throat: 0.25, spokes: 6,
    pumps: [[0.45, 0.64, 0.755, 0.43], [3.63, 0.57, 0.767, -0.35]], jacks: [1.96, 5.23],
  },
  night: {
    name: '鶴羽・伏汐', bell: [0.54, 0.43, 3.2, 18], throat: 0.34, spokes: 3,
    pumps: [[-0.96, 0.43, 0.67, -0.44], [0.89, 0.39, 0.72, 0.29]], jacks: [2.50, 4.58],
  },
  steady: {
    name: '鶴羽・砥晝', bell: [0.35, 0.30, 2.35, 20], throat: 0.52, spokes: 4,
    pumps: [[0.50, 0.63, 0.62, 0.48], [3.81, 0.65, 0.67, 0.44]], jacks: [], reactor: true,
  },
  polar: {
    name: '鶴羽・弦霽', bell: [0.51, 0.57, 2.7, 24], throat: 0.31, spokes: 4,
    pumps: [[0.50, 0.51, 0.65, -0.49], [2.60, 0.60, 0.69, -0.56],
      [4.70, 0.48, 0.72, -0.42]], jacks: [1.52, 5.21],
  },
  spark: {
    name: '鶴羽・絮燼', bell: [0.46, 0.21, 1.45, 12], throat: 0.42, spokes: 3,
    pumps: [[-0.70, 0.52, 0.63, 0.36]], jacks: [0.76, 3.90], light: true,
  },
  ant: {
    name: '鶴羽・毫曜', bell: [0.36, 0.74, 2.8, 8], throat: 0.59, spokes: 3,
    pumps: [[1.55, 0.48, 0.60, -0.59]], jacks: [], light: true,
  },
  summit: {
    name: '鶴羽・合岫', bell: [0.64, 0.32, 4.1, 36, 4], throat: 0.24, spokes: 8,
    pumps: [[-0.54, 0.62, 0.735, 0.55], [0.98, 0.59, 0.736, 0.40],
      [3.13, 0.66, 0.749, -0.52]], jacks: [1.97, 4.78],
  },
};

function axial(T, d, exit, mount, model) {
  const h = d.h;
  const s = new Shop(T, model.name);
  const hub = Math.min(exit * model.throat, mount * 0.42);
  const pivot = 0.83 * h;
  frame(s, h, mount, hub, model.spokes, model.light);
  const hinge = model.jacks.length ? s.group(s.root, 'move_gimbal', [0, pivot, 0]) : s.root;
  const engine = model.jacks.length ? s.group(hinge, 'Injector and nozzle', [0, -pivot, 0]) : s.root;
  const { span, radius } = bell(s, engine, h, exit, hub, model.bell);
  s.pin(engine, 'Injector closure', [0, span + h * 0.008, 0], [0, h * 0.884, 0],
    hub * 0.98, 'dark_metal', radialSegments, hub * 0.94);
  s.ring(engine, 'Cooling header', hub * 0.92, hub * 1.12, span - h * 0.014,
    span + h * 0.025, 'bare_alu');
  s.ring(engine, 'Oxide-red injector witness ring', hub * 0.91, hub * 1.06,
    h * 0.849, h * 0.872, 'paint_b');

  if (model.reactor) {
    s.pin(engine, 'Shielded thermal core shell', [0, h * 0.426, 0], [0, h * 0.784, 0],
      hub * 1.54, 'paint_a', radialSegments, hub * 1.39);
    for (const [i, y] of [0.428, 0.494, 0.693, 0.773].entries()) {
      s.ring(engine, 'Core casing hoop ' + (i + 1), hub * 1.32, hub * (1.57 - i * 0.04),
        y * h, (y + 0.016) * h, i === 2 ? 'paint_b' : 'bare_alu');
    }
  } else if (!model.light) {
    const lock = radius(0.30);
    s.ring(engine, 'Cooling bundle keeper', lock * 0.971, lock * 1.029,
      span * 0.288, span * 0.316, 'steel');
  }
  circuit(s, engine, h, hub, span, mount, model.pumps);
  model.jacks.forEach((a, i) => {
    const upper = polar(mix(hub, mount, 0.71), h * 0.929, a);
    const lower = polar(hub * 1.07, h * (0.76 + 0.027 * i), a);
    s.pin(s.root, 'Actuator saddle ' + (i + 1), upper, polar(mount * 0.89, h * 0.963, a),
      Math.min(h * 0.023, hub * 0.13), 'bare_alu', 6);
    actuator(s, s.root, engine, upper, lower, Math.min(h * 0.019, hub * 0.11), i + 1);
  });
  return s.root;
}

function spike(T, d, r0, r1) {
  const h = d.h;
  const s = new Shop(T, '鶴羽・環翎');
  const hub = Math.min(r0 * 0.68, r1 * 0.61);
  frame(s, h, r1, hub, 5);
  const cowl = [
    [r0, 0], [r0 * 0.998, 0.053 * h], [r0 * 0.99, 0.275 * h],
    [r0 * 0.90, 0.42 * h], [hub * 1.03, 0.61 * h], [hub * 0.98, 0.81 * h],
    [hub * 0.91, 0.81 * h], [hub * 0.95, 0.60 * h], [r0 * 0.86, 0.414 * h],
    [r0 * 0.947, 0.271 * h], [r0 * 0.976, 0.008 * h], [r0 * 0.98, 0], [r0, 0],
  ];
  s.revolve(s.root, 'Annular expansion cowl', cowl, 'heat_metal');
  const plug = [[r0 * 0.14, 0], [r0 * 0.19, 0.017 * h], [r0 * 0.235, 0.073 * h],
    [r0 * 0.31, 0.18 * h], [r0 * 0.46, 0.30 * h], [r0 * 0.60, 0.40 * h],
    [hub, 0.51 * h], [hub, 0.87 * h]];
  s.revolve(s.root, 'Base-truncated expansion plug', plug, 'heat_metal');
  s.pin(s.root, 'Truncation base', [0, 0, 0], [0, 0.019 * h, 0], plug[0][0],
    'dark_metal', radialSegments, r0 * 0.195);
  for (let i = 0; i < 24; i++) {
    const a = tau * i / 24;
    s.tube(s.root, 'Cowl coolant tube ' + (i + 1),
      cowl.slice(1, 5).map(([r, y], j) => polar(r + r0 * 0.003, y, a + j * 0.023)),
      Math.min(r0 * 0.010, h * 0.007), 'bare_alu', 5);
  }
  s.ring(s.root, 'Oxide-red injector manifold', hub * 0.94, hub * 1.10,
    h * 0.79, h * 0.832, 'paint_b');
  circuit(s, s.root, h, hub, h * 0.59, r1, [[0.78, 0.63, 0.65, 0.55], [3.65, 0.65, 0.716, -0.40]]);
  return s.root;
}

function ion(T, d, r0, r1) {
  const h = d.h;
  const s = new Shop(T, '鶴羽・棲電柵');
  const hub = Math.min(r0 * 0.91, r1 * 0.71);
  frame(s, h, r1, hub, 4, true);
  s.revolve(s.root, 'Grid rim and dielectric drum', [
    [r0, 0], [r0, h * 0.13], [r0 * 0.92, h * 0.20], [hub, h * 0.74],
    [hub, h * 0.87], [hub * 0.91, h * 0.87], [hub * 0.89, h * 0.68],
    [r0 * 0.79, h * 0.20], [r0 * 0.86, 0], [r0, 0],
  ], 'bare_alu');
  const circle = (r, sides, x = 0, y = 0, phase = 0) => Array.from({ length: sides }, (_, i) => {
    const a = tau * i / sides + phase;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
  const holes = [];
  const cell = r0 * 0.148;
  for (let row = -5; row <= 5; row++) {
    for (let col = -5; col <= 5; col++) {
      const x = (col + Math.abs(row % 2) * 0.5) * cell;
      const y = row * cell * Math.sqrt(3) / 2;
      if (Math.hypot(x, y) < r0 * 0.757) holes.push(circle(cell * 0.385, 6, x, y, 0.145));
    }
  }
  const grid = s.plate(s.root, 'Perforated extraction grid', circle(r0 * 0.89, radialSegments),
    h * 0.024, 'steel', 0, holes);
  grid.rotation.x = Math.PI / 2;
  grid.position.y = h * 0.104;
  s.pin(s.root, 'Recessed screen backing', [0, h * 0.22, 0], [0, h * 0.37, 0],
    Math.min(r0 * 0.82, hub * 0.95), 'dark_metal', radialSegments);
  s.ring(s.root, 'Oxide-red insulator clamp', hub * 0.92, hub * 1.05, h * 0.735,
    h * 0.775, 'paint_b');
  for (let i = 0; i < 4; i++) {
    const a = tau * i / 4 + 0.21;
    const riser = polar(hub * 1.12, h * 0.72, a + 0.19);
    s.tube(s.root, 'Shielded grid cable ' + (i + 1), [
      polar(r0 * 0.95, h * 0.16, a), polar(r0 * 1.04, h * 0.28, a),
      riser, polar(hub * 0.95, h * 0.84, a + 0.19),
    ], Math.min(r0 * 0.027, h * 0.021), 'cable');
  }
  return s.root;
}

const sideModels = {
  claw: {
    name: '鶴羽・折翮', bell: [0.44, 0.29, 2.6, 8], throat: 0.44,
    stance: 0.94, shoe: 0.55, heel: 0.49, jack: true,
  },
  twin: {
    name: '鶴羽・雙櫺', bell: [0.38, 0.57, 1.6, 6], throat: 0.46,
    stance: 0.75, shoe: 0.64, heel: 0.42, split: true,
  },
  thud: {
    name: '鶴羽・翼礎', bell: [0.53, 0.21, 2.05, 8], throat: 0.39,
    stance: 1.0, shoe: 0.78, heel: 0.31, jack: true,
  },
  orbit: {
    name: '鶴羽・移弧', bell: [0.26, 0.65, 3.4, 5], throat: 0.53,
    stance: 0.84, shoe: 0.47, heel: 0.39,
  },
};

function side(T, d, exit, mount, model) {
  const h = d.h;
  const s = new Shop(T, model.name);
  const hub = Math.min(exit * model.throat, mount * 0.55);
  const forwardRadius = Math.max(exit, mount);
  const minimumDepth = forwardRadius * 2 + mount * 0.04;
  const nominalDepth = minimumDepth + mount * model.stance * 0.36;
  const depth = d.depth ?? nominalDepth;
  const layoutDepth = Math.max(depth, minimumDepth);
  const center = layoutDepth - forwardRadius;
  const top = s.group(s.root, 'Side thrust head', [0, 0, center]);
  const hinge = model.jack ? s.group(top, 'move_gimbal', [0, h * 0.74, 0]) : top;
  const engine = model.jack ? s.group(hinge, 'Moving injector and bell', [0, -h * 0.74, 0]) : top;
  const { span } = bell(s, engine, h, exit, hub, model.bell, true);
  const chamber = [
    [hub * 0.94, span - h * 0.018], [hub * 1.06, span - h * 0.018],
    [hub * 1.14, span + h * 0.023], [hub * 0.92, h * 0.738],
    [hub * 0.82, h * 0.738], [hub * 0.94, span - h * 0.018],
  ];
  s.revolve(engine, 'Injector jacket and return header', chamber, 'bare_alu');
  s.ring(top, 'Side feed flange', mount * 0.75, mount, h * 0.956, h, 'paint_a');
  s.pin(top, 'Hexagonal distribution block', [0, h * 0.913, 0], [0, h * 0.982, 0],
    mount * 0.85, 'dark_metal', 6);
  const toe = model.shoe * mount;
  s.plate(s.root, 'Hull mating shoe', [
    [-toe, h * model.heel], [toe, h * model.heel], [toe * 1.16, h * (model.heel + 0.10)],
    [toe * 1.16, h * 0.89], [toe * 0.77, h * 0.958], [-toe * 0.77, h * 0.958],
    [-toe * 1.16, h * 0.89], [-toe * 1.16, h * (model.heel + 0.10)],
  ], mount * 0.18, 'paint_a');
  for (const sign of [-1, 1]) {
    const strut = s.plate(s.root, 'Folded mount web ' + sign, [
      [mount * 0.14, h * (model.heel + 0.05)], [center + hub * 0.09, h * 0.761],
      [center + mount * 0.09, h * 0.969], [mount * 0.12, h * 0.871],
    ], mount * 0.095, 'paint_a', Math.min(center, h, mount) * 0.014);
    strut.rotation.y = -Math.PI / 2;
    strut.position.x = sign * hub * 0.66 + mount * 0.0475;
  }
  const face = s.plate(top, 'Forward service cheek', [
    [-mount * 0.43, h * 0.721], [mount * 0.43, h * 0.721],
    [mount * 0.32, h * 0.963], [-mount * 0.32, h * 0.963],
  ], mount * 0.19, 'paint_a', mount * 0.025);
  face.position.z = hub * 0.88;
  makeBadge(s, top, h * 0.86, hub * 0.88 + mount * 0.22, mount * 0.53);
  for (const [i, a] of (model.split ? [-1.57, 1.57] : [model.jack ? -1.35 : 1.11]).entries()) {
    const from = polar(mount * 0.62, h * 0.921, a);
    const to = polar(hub * 1.03, span + h * 0.016, a * 0.87);
    const pipeR = Math.min(h * 0.018, hub * 0.14);
    s.tube(engine, 'Side feed dogleg ' + (i + 1), [
      from, polar(mount * 0.71, h * 0.81, a),
      polar(hub * 1.42, mix(span, h, 0.27), a + 0.22), to,
    ], pipeR, 'steel', 4);
    s.pin(top, 'Oxide-red quick disconnect ' + (i + 1), from,
      [from[0], h * 0.964, from[2]], pipeR * 1.65, 'paint_b', 12);
  }
  if (model.jack) {
    actuator(s, top, engine, [mount * 0.34, h * 0.91, hub * 0.88],
      [hub * 0.99, h * 0.63, hub * 0.35], Math.min(h * 0.016, hub * 0.105), 1, 6);
  }
  // A tighter bay keeps the mounting width and height and reduces the fore-aft envelope.
  s.root.scale.z = depth / layoutDepth;
  return s.root;
}

export const parts = {
  spike,
  titan: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.titan),
  claw: (T, d, r0, r1) => side(T, d, r0, r1, sideModels.claw),
  ion,
  night: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.night),
  steady: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.steady),
  polar: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.polar),
  spark: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.spark),
  ant: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.ant),
  twin: (T, d, r0, r1) => side(T, d, r0, r1, sideModels.twin),
  thud: (T, d, r0, r1) => side(T, d, r0, r1, sideModels.thud),
  summit: (T, d, r0, r1) => axial(T, d, r0, r1, axialModels.summit),
  orbit: (T, d, r0, r1) => side(T, d, r0, r1, sideModels.orbit),
};
