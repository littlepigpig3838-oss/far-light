// Shijiang sampling equipment. Dimensions and UVs are in metres.
const tau = Math.PI * 2;
const palettes = new WeakMap();
const finishes = {
  paint_a: [0xc4bba9, 0.22, 0.70], paint_b: [0x8c3f34, 0.19, 0.70],
  bare_alu: [0xa3a9a8, 0.75, 0.37], steel: [0x777f81, 0.82, 0.34],
  dark_metal: [0x383c3c, 0.72, 0.50], heat_metal: [0x69635a, 0.76, 0.38],
  cable: [0x252623, 0.05, 0.84],
};

function shop(T, name) {
  if (!palettes.has(T)) palettes.set(T, new Map());
  const materials = palettes.get(T);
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
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = label;
    parent.add(node);
    return node;
  }

  function plate(parent, label, outline, back, front, finish, bevel = 0) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: front - back - 2 * bevel, bevelEnabled: bevel > 0, bevelSegments: 1,
      bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel,
      UVGenerator: {
        generateTopUV(_geometry, vertices, ...face) {
          return face.map((i) => new T.Vector2(vertices[3 * i], vertices[3 * i + 1]));
        },
        generateSideWallUV(_geometry, vertices, ...face) {
          const points = face.map((i) => new T.Vector3().fromArray(vertices, i * 3));
          const axis = points[1].clone().sub(points[0]).normalize();
          const rise = points[3].clone().sub(points[0]);
          rise.addScaledVector(axis, -rise.dot(axis)).normalize();
          return points.map((point) => {
            const delta = point.clone().sub(points[0]);
            return new T.Vector2(delta.dot(axis), delta.dot(rise));
          });
        },
      },
    });
    geometry.translate(0, 0, back + bevel);
    return mesh(parent, label, geometry, finish);
  }

  // Sweep a closed radial section, using a separate strip at each machined break.
  function turned(parent, label, profile, finish, sides = 48) {
    const position = [], normal = [], uv = [], index = [];
    let distance = 0;
    for (let j = 1; j < profile.length; j++) {
      const [a, low] = profile[j - 1];
      const [b, high] = profile[j];
      const dr = b - a, dy = high - low;
      const slant = Math.hypot(dr, dy);
      const start = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const angle = tau * i / sides;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        for (const [r, y, v] of [[a, low, distance], [b, high, distance + slant]]) {
          position.push(r * sin, y, r * cos);
          normal.push(dy * sin / slant, -dr / slant, dy * cos / slant);
          uv.push(...(dy === 0 ? [r * sin, r * cos] : [r * angle, v]));
        }
        if (i === sides) continue;
        const k = start + 2 * i;
        if (a > 0) index.push(k, k + 2, k + 1);
        if (b > 0) index.push(k + 2, k + 3, k + 1);
      }
      distance += slant;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return mesh(parent, label, geometry, finish);
  }

  function pin(parent, label, from, to, radius, finish, sides = 48) {
    const axis = new T.Vector3(...to).sub(new T.Vector3(...from));
    const length = axis.length();
    const node = turned(parent, label, [[0, 0], [radius, 0], [radius, length], [0, length]], finish, sides);
    node.position.set(...from);
    node.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return node;
  }

  function loom(parent, points, radius) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)));
    const sides = 6;
    const geometry = new T.TubeGeometry(curve, 9, radius, sides);
    const uv = geometry.getAttribute('uv');
    const length = curve.getLength();
    const perimeter = 2 * sides * radius * Math.sin(Math.PI / sides);
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * perimeter);
    return mesh(parent, 'Clamped motor loom', geometry, 'cable');
  }

  return { root, group, plate, turned, pin, loom };
}

function clipped(x, y, w, h, c) {
  return [[x - w + c, y - h], [x + w - c, y - h], [x + w, y - h + c],
    [x + w, y + h - c], [x + w - c, y + h], [x - w + c, y + h],
    [x - w, y + h - c], [x - w, y - h + c]];
}

// Coordinates in the side view are [depth, height]. The extrusion is along X.
function cheek(s, parent, label, outline, x, thickness, finish, bevel = 0) {
  const node = s.plate(parent, label, outline, -thickness / 2, thickness / 2, finish, bevel);
  node.rotation.y = -Math.PI / 2;
  node.position.x = x;
  return node;
}

function mark(s, parent, y, z, size) {
  const badge = s.group(parent, '雙鑿印', 0, y, z);
  const stamps = [
    [[-0.55, -0.29], [-0.27, -0.29], [0.10, 0.27], [-0.20, 0.27], [-0.40, 0.10]],
    [[-0.13, -0.29], [0.25, -0.29], [0.53, 0.07], [0.42, 0.27], [0.14, 0.06], [0.24, 0.02]],
  ];
  for (const outline of stamps) {
    s.plate(badge, 'Raised die stamp', outline.map(([x, y]) => [x * size, y * size]),
      0, size * 0.024, 'paint_b');
  }
}

function chassis(s, d, r0, r1, depth, pivotY, pivotZ) {
  const { h, bottomMount } = d;
  const rear = s.group(s.root, 'Fixed mount', 0, 0, bottomMount ? -depth / 2 : 0);
  const foot = bottomMount ? h * 0.052 : h * 0.29;
  const w = r1;
  const t = Math.min(w * 0.10, depth * 0.045);
  const top = h * 0.968;
  const c = w * 0.17;
  const mountingPlane = bottomMount ? Math.max(0, depth / 2 - r0 * 0.72) : 0;
  if (bottomMount) {
    s.pin(s.root, 'Centered sole flange', [0, 0, 0], [0, h * 0.057, 0], r0, 'bare_alu');
  }
  s.plate(rear, 'Keyed mounting spine', [
    [-w + c, foot], [w - c, foot], [w, foot + c], [w, top - c],
    [w - c, top], [-w + c, top], [-w, top - c], [-w, foot + c],
  ], mountingPlane, mountingPlane + t, 'bare_alu', t * 0.16);
  s.plate(rear, 'Sealed top cap', clipped(0, h * 0.977, w * 0.75, h * 0.023, h * 0.01),
    mountingPlane + t * 0.34, mountingPlane + t + depth * 0.15, 'paint_a', t * 0.15);
  mark(s, rear, h * 0.977, mountingPlane + t + depth * 0.15 - t * 0.05, w * 0.47);

  const boss = h * 0.064;
  const journal = w * 0.82;
  for (const sign of [-1, 1]) {
    cheek(s, rear, 'Triangulated bearing clevis', [
      [mountingPlane + t * 0.84, pivotY - boss * 2.2], [pivotZ - boss * 0.42, pivotY - boss * 1.08],
      [pivotZ + boss * 0.75, pivotY - boss * 0.54], [pivotZ + boss * 0.75, pivotY + boss * 0.54],
      [pivotZ + boss * 0.18, pivotY + boss * 0.94], [mountingPlane + t * 0.84, pivotY + boss * 1.29],
    ], sign * w * 0.72, w * 0.20, 'paint_a', t * 0.19);
    for (const y of [foot + c * 1.15, top - c * 1.1]) {
      const x = sign * w * 0.75;
      s.pin(rear, 'Captive spine screw', [x, y, mountingPlane + t * 0.88],
        [x, y, mountingPlane + t * 1.36], t * 0.45, 'steel', 6);
    }
    s.pin(rear, 'Axle locknut', [sign * journal, pivotY, pivotZ],
      [sign * w * 0.98, pivotY, pivotZ], boss * 0.39, 'steel', 6);
  }
  const arm = s.group(s.root, 'arm', 0, pivotY, pivotZ + rear.position.z);
  const tool = s.group(arm, 'Tool carrier', 0, -pivotY, -pivotZ);
  s.pin(tool, 'Exposed reduction drum', [-journal, pivotY, pivotZ], [journal, pivotY, pivotZ],
    boss, 'dark_metal');
  const teeth = 12;
  const gear = [];
  for (let i = 0; i < teeth; i++) {
    for (const [phase, radius] of [[0, 0.98], [0.18, 1.13], [0.53, 1.13], [0.72, 0.98]]) {
      const angle = (i + phase) * tau / teeth;
      gear.push([pivotZ + Math.cos(angle) * radius * boss, pivotY + Math.sin(angle) * radius * boss]);
    }
  }
  cheek(s, tool, 'Exposed reduction tooth rim', gear, w * 0.57, w * 0.085, 'steel');
  return tool;
}

function core1(T, d, r0, r1) {
  const { h } = d;
  const depth = d.depth ?? r1 * 3.2;
  const s = shop(T, '石匠機具・剖紋');
  const z = depth * 0.70;
  const pivotY = h * 0.78, pivotZ = depth * 0.49;
  const tool = chassis(s, d, r0, r1, depth, pivotY, pivotZ);
  const w = Math.min(r0, r1);
  const bit = Math.min(w * 0.44, depth * 0.23);
  const toe = d.bottomMount ? h * 0.073 : 0;
  const railX = w * 0.62;
  const carriage = [[-w * 0.70, h * 0.54], [w * 0.70, h * 0.54],
    [w * 0.78, h * 0.59], [w * 0.72, h * 0.75], [w * 0.49, h * 0.79],
    [-w * 0.48, h * 0.79], [-w * 0.70, h * 0.73]];
  s.plate(tool, 'Feed gearbox casting', carriage, depth * 0.39, depth * 0.86,
    'dark_metal', w * 0.035);
  s.plate(tool, 'Stepped brick-red service shroud', clipped(0, h * 0.671, w * 0.64, h * 0.093, w * 0.095),
    depth * 0.83, depth, 'paint_b', w * 0.028);
  s.plate(tool, 'Spindle guide bridge', clipped(0, h * 0.25, w * 0.78, h * 0.024, w * 0.08),
    z - bit * 0.50, z + bit * 0.58, 'paint_a', w * 0.02);
  for (const sign of [-1, 1]) {
    const x = sign * railX;
    s.plate(tool, 'Ground feed way', clipped(x, h * 0.422, w * 0.092, h * 0.17, w * 0.036),
      z - bit * 0.52, z - bit * 0.11, 'steel', w * 0.012);
    s.pin(tool, 'Shroud fastener', [sign * w * 0.45, h * 0.725, depth * 0.994],
      [sign * w * 0.45, h * 0.725, depth], w * 0.055, 'bare_alu', 6);
  }
  const crown = toe + h * 0.075;
  const barrel = s.turned(tool, 'Hollow core barrel and cutting crown', [
    [bit * 0.72, toe + h * 0.012], [bit, toe + h * 0.012], [bit, crown],
    [bit * 0.86, crown + h * 0.018], [bit * 0.86, h * 0.365],
    [bit * 0.72, h * 0.365], [bit * 0.72, toe + h * 0.012],
  ], 'steel');
  barrel.position.z = z;
  s.pin(tool, 'Feed spindle', [0, h * 0.355, z], [0, h * 0.584, z], bit * 0.83, 'bare_alu');
  for (let i = 0; i < 8; i++) {
    const tooth = s.group(tool, `Carbide crown insert ${i + 1}`, 0, 0, z);
    tooth.rotation.y = i * tau / 8;
    s.plate(tooth, 'Brazed cutting edge', [
      [-bit * 0.14, toe], [bit * 0.10, toe], [bit * 0.20, toe + h * 0.021],
      [bit * 0.18, toe + h * 0.043], [-bit * 0.17, toe + h * 0.043],
    ], bit * 0.79, bit * 1.035, 'heat_metal');
  }
  s.loom(tool, [[-w * 0.63, h * 0.75, depth * 0.54], [-w * 0.82, h * 0.70, depth * 0.68],
    [-w * 0.85, h * 0.60, depth * 0.78], [-w * 0.67, h * 0.567, depth * 0.80]], w * 0.043);
  return s.root;
}

function claw2(T, d, r0, r1) {
  const { h } = d;
  const depth = d.depth ?? r1 * 4.15;
  const s = shop(T, '石匠機具・探櫛');
  const w = Math.min(r0, r1);
  const pivotY = h * 0.79, pivotZ = depth * 0.40;
  const tool = chassis(s, d, r0, r1, depth, pivotY, pivotZ);
  const elbowY = h * 0.535, elbowZ = depth * 0.90;
  const wristY = h * 0.255, wristZ = depth * 0.72;
  for (const sign of [-1, 1]) {
    cheek(s, tool, 'Box-folded upper link', [
      [depth * 0.355, h * 0.76], [depth * 0.46, h * 0.842], [depth * 0.91, h * 0.605],
      [depth, h * 0.555], [depth, h * 0.520], [depth * 0.90, h * 0.47], [depth * 0.46, h * 0.717],
    ], sign * w * 0.38, w * 0.23, 'paint_b', w * 0.028);
    cheek(s, tool, 'Tapered forelink', [
      [depth * 0.852, h * 0.55], [depth * 0.947, h * 0.523], [depth * 0.804, h * 0.271],
      [depth * 0.763, h * 0.224], [depth * 0.676, h * 0.236], [depth * 0.661, h * 0.285],
    ], sign * w * 0.34, w * 0.19, 'paint_a', w * 0.024);
    s.pin(tool, 'Elbow retaining bolt', [sign * w * 0.46, elbowY, elbowZ],
      [sign * w * 0.56, elbowY, elbowZ], w * 0.12, 'steel', 6);
  }
  s.pin(tool, 'Sealed elbow gearcase', [-w * 0.49, elbowY, elbowZ], [w * 0.49, elbowY, elbowZ],
    Math.min(h * 0.050, depth * 0.092), 'dark_metal');
  s.pin(tool, 'Wrist drive shaft', [-w * 0.57, wristY, wristZ], [w * 0.57, wristY, wristZ],
    w * 0.31, 'dark_metal');
  const actuatorBase = [0, h * 0.757, depth * 0.449];
  const gland = [0, h * 0.533, depth * 0.605];
  s.pin(tool, 'Elbow actuator barrel', actuatorBase, gland, w * 0.22, 'paint_b');
  s.pin(tool, 'Elbow actuator rod', gland, [0, h * 0.389, depth * 0.716], w * 0.095, 'steel');
  s.plate(tool, 'Actuator rod saddle', clipped(0, h * 0.389, w * 0.36, h * 0.023, w * 0.065),
    depth * 0.695, depth * 0.760, 'dark_metal', w * 0.02);
  s.loom(tool, [[w * 0.42, h * 0.755, depth * 0.46], [w * 0.58, h * 0.665, depth * 0.62],
    [w * 0.58, h * 0.57, depth * 0.81], [w * 0.475, elbowY, elbowZ]], w * 0.041);

  const toe = d.bottomMount ? h * 0.073 : 0;
  for (const sign of [-1, 1]) {
    const mirror = (outline) => outline.map(([x, y]) => [sign * w * x, y]);
    s.plate(tool, 'Splayed jaw forging', mirror([
      [0.28, h * 0.278], [0.55, h * 0.278], [0.96, h * 0.182], [0.93, h * 0.099],
      [0.60, toe + h * 0.019], [0.22, toe + h * 0.016], [0.21, toe + h * 0.050],
      [0.57, h * 0.112], [0.59, h * 0.165], [0.27, h * 0.228],
    ]), depth * 0.66, depth * 0.839, 'steel', w * 0.024);
    s.plate(tool, 'Replaceable carbide jaw', mirror([
      [0.18, toe], [0.50, toe], [0.64, toe + h * 0.028], [0.47, toe + h * 0.060],
      [0.17, toe + h * 0.036],
    ]), depth * 0.652, depth * 0.851, 'heat_metal', w * 0.013);
  }
  return s.root;
}

export const parts = { core1, claw2 };
