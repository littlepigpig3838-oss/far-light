const turn = 2 * Math.PI;
const palettes = new WeakMap();

function palette(T) {
  if (!palettes.has(T)) {
    // Solid preview finishes for the game's shared material slots.
    const finishes = {
      paint_a: [0xdcdad0, 0.15, 0.54], paint_b: [0x82643a, 0.68, 0.46],
      bare_alu: [0xa6adb0, 0.72, 0.38], steel: [0x727c80, 0.75, 0.35],
      heat_metal: [0x665549, 0.74, 0.45], dark_metal: [0x343a3d, 0.70, 0.50],
      carbon: [0x272e32, 0.28, 0.47], glass: [0x28454c, 0.38, 0.18],
      solar: [0x20374a, 0.45, 0.31], cable: [0x292a2c, 0.14, 0.66],
    };
    palettes.set(T, Object.fromEntries(Object.entries(finishes).map(([name, [color, metalness, roughness]]) =>
      [name, new T.MeshStandardMaterial({ name, color, metalness, roughness })])));
  }
  return palettes.get(T);
}

function polar(a, r, y, tangent = 0) {
  return [r * Math.cos(a) - tangent * Math.sin(a), y, r * Math.sin(a) + tangent * Math.cos(a)];
}

function shop(T, name) {
  const materials = palette(T);
  const root = new T.Group();
  root.name = name;
  const v = (point) => new T.Vector3(...point);
  const up = v([0, 1, 0]);

  function group(name, at, parent = root) {
    const node = new T.Group();
    node.name = name;
    node.position.set(...at);
    parent.add(node);
    return node;
  }

  function mesh(name, geo, finish, parent = root) {
    const node = new T.Mesh(geo, materials[finish]);
    node.name = name;
    parent.add(node);
    return node;
  }

  function box(name, size, at, finish, parent = root) {
    const geo = new T.BoxGeometry(...size);
    const { position: p, normal: n, uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) {
      const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
      if (n.getX(i)) uv.setXY(i, -Math.sign(n.getX(i)) * z, y);
      else if (n.getY(i)) uv.setXY(i, x, -Math.sign(n.getY(i)) * z);
      else uv.setXY(i, Math.sign(n.getZ(i)) * x, y);
    }
    const node = mesh(name, geo, finish, parent);
    node.position.set(...at);
    return node;
  }

  // Boxes in radial frames use local X for depth and local Z for tangent.
  function radial(name, size, a, radius, y, finish, tangent = 0) {
    const node = box(name, size, polar(a, radius, y, tangent), finish);
    node.rotation.y = -a;
    return node;
  }

  function beam(name, a, b, width, depth, finish, angle = 0, parent = root) {
    const axis = v(b).sub(v(a));
    const node = box(name, [depth, axis.length(), width], v(a).lerp(v(b), 0.5).toArray(), finish, parent);
    const radialFrame = new T.Quaternion().setFromAxisAngle(up, -angle);
    node.quaternion.setFromUnitVectors(up, axis.normalize()).multiply(radialFrame);
    return node;
  }

  function cylinder(name, a, b, radius, finish, sides = 48, parent = root) {
    const axis = v(b).sub(v(a));
    const geo = new T.CylinderGeometry(radius, radius, axis.length(), sides);
    const { position: p, normal: n, uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) {
      if (n.getY(i)) uv.setXY(i, p.getX(i), -Math.sign(n.getY(i)) * p.getZ(i));
      else uv.setXY(i, uv.getX(i) * turn * radius, uv.getY(i) * axis.length());
    }
    const node = mesh(name, geo, finish, parent);
    node.position.copy(v(a).lerp(v(b), 0.5));
    node.quaternion.setFromUnitVectors(up, axis.normalize());
    return node;
  }

  function tube(name, points, radius, finish, steps = 12, parent = root) {
    const path = new T.CatmullRomCurve3(points.map(v));
    const sides = 8;
    const geo = new T.TubeGeometry(path, steps, radius, sides, false);
    const { uv } = geo.attributes;
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * path.getLength(), uv.getY(i) * turn * radius);
    }
    return mesh(name, geo, finish, parent);
  }

  // Each profile runs from the lower inner edge outwards, then up the exterior.
  // Split bands give machined edges and independent meter-scale UV islands.
  function shell(name, outline, finish, segments = 48) {
    const position = [], normal = [], uv = [], index = [];
    for (let band = 0; band < outline.length; band++) {
      const [ra, ya] = outline[band];
      const [rb, yb] = outline[(band + 1) % outline.length];
      const dr = rb - ra, dy = yb - ya;
      const span = Math.hypot(dr, dy);
      const offset = position.length / 3;
      for (let i = 0; i <= segments; i++) {
        const angle = turn * i / segments;
        const c = Math.cos(angle), s = Math.sin(angle);
        for (const [r, y, distance] of [[ra, ya, 0], [rb, yb, span]]) {
          position.push(r * c, y, r * s);
          normal.push(c * dy / span, -dr / span, s * dy / span);
          if (dy === 0) uv.push(r * c, Math.sign(dr) * r * s);
          else uv.push(angle * r, distance);
        }
        if (i < segments) {
          const a = offset + 2 * i;
          index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
      }
    }
    const geo = new T.BufferGeometry();
    geo.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geo.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geo.setIndex(index);
    return mesh(name, geo, finish);
  }

  function ring(name, inside, outside, bottom, top, cut, finish) {
    return shell(name, [
      [inside, bottom], [outside - cut, bottom], [outside, bottom + cut],
      [outside, top - cut], [outside - cut, top], [inside, top],
    ], finish);
  }

  function winding(name, radius, y, radialSize, tall, finish, segments = 64) {
    const section = 8;
    const geo = new T.TorusGeometry(radius, radialSize, section, segments);
    // Three's torus is round in section. Apply the axial squash to the positions
    // and normals, then unwrap the perimeter using the resulting section lengths.
    geo.rotateX(Math.PI / 2);
    geo.scale(1, tall / radialSize, 1);
    const { uv } = geo.attributes;
    let distance = 0;
    for (let row = 0; row <= section; row++) {
      const a = turn * row / section;
      const prev = turn * (row - 1) / section;
      if (row) distance += Math.hypot(radialSize * (Math.cos(a) - Math.cos(prev)),
        tall * (Math.sin(a) - Math.sin(prev)));
      for (let col = 0; col <= segments; col++) {
        uv.setXY(row * (segments + 1) + col, turn * col / segments * (radius + radialSize * Math.cos(a)), distance);
      }
    }
    const node = mesh(name, geo, finish);
    node.position.y = y;
    return node;
  }

  function bolt(a, r, y, size, finish = 'steel') {
    return cylinder('hex fastener', polar(a, r, y), polar(a, r, y + size * 0.52), size, finish, 6);
  }

  return { root, group, mesh, box, radial, beam, cylinder, tube, shell, ring, winding, bolt };
}

function plasma(T, { h }, r0, r1) {
  const s = shop(T, 'plas');
  const y = (f) => h * f;
  s.ring('exit hoop', r0 * 0.87, r0, 0, y(0.045), y(0.008), 'heat_metal');
  s.ring('field throat', r1 * 0.48, r1 * 0.60, y(0.229), y(0.28), y(0.009), 'dark_metal');
  s.shell('ceramic discharge liner', [
    [r1 * 0.37, y(0.237)], [r1 * 0.46, y(0.237)], [r1 * 0.51, y(0.29)],
    [r1 * 0.51, y(0.76)], [r1 * 0.56, y(0.86)], [r1 * 0.37, y(0.86)],
  ], 'paint_a');
  s.ring('thick shielding collar', r1 * 0.40, r1 * 0.79, y(0.804), y(0.915), y(0.015), 'paint_a');
  s.ring('machined mounting flange', r1 * 0.67, r1, y(0.915), h, y(0.012), 'paint_a');
  s.cylinder('flat mounting web', [0, y(0.936), 0], [0, h, 0], r1 * 0.70, 'bare_alu');

  for (const f of [0.365, 0.51, 0.655]) {
    s.ring('coil carrier', r1 * 0.49, r1 * 0.59, y(f - 0.049), y(f + 0.049), y(0.009), 'dark_metal');
    s.winding('superconducting winding', r1 * 0.60, y(f), r1 * 0.089, y(0.039), 'paint_b', 48);
  }

  for (let i = 0; i < 8; i++) {
    const a = turn * i / 8;
    s.beam('flared magnetic pole', polar(a, r0 * 0.927, y(0.031)),
      polar(a, r1 * 0.548, y(0.26)), r1 * 0.095, r1 * 0.058, 'heat_metal', a);
    s.beam('pole reinforcement', polar(a, r0 * 0.901, y(0.044)),
      polar(a, r1 * 0.525, y(0.248)), r1 * 0.052, r1 * 0.023, 'steel', a);
    s.radial('winding bridge', [r1 * 0.085, y(0.579), r1 * 0.107],
      a, r1 * 0.659, y(0.55), 'paint_a');
    s.cylinder('flange underside fastener', polar(a, r1 * 0.90, y(0.901)),
      polar(a, r1 * 0.90, y(0.923)), r1 * 0.029, 'steel', 6);
  }
  for (const a of [turn / 16, turn * 9 / 16]) {
    s.radial('cryogenic manifold', [r1 * 0.20, y(0.10), r1 * 0.28], a, r1 * 0.69, y(0.832), 'dark_metal');
    s.radial('throat feed block', [r1 * 0.16, y(0.051), r1 * 0.24], a, r1 * 0.60, y(0.266), 'paint_b');
    for (const offset of [-0.059, 0.059]) {
      const t = offset * r1;
      s.tube('paired coolant feed', [
        polar(a, r1 * 0.64, y(0.265), t), polar(a, r1 * 0.743, y(0.346), t),
        polar(a, r1 * 0.743, y(0.736), t), polar(a, r1 * 0.71, y(0.813), t),
      ], r1 * 0.024, 'steel');
    }
  }
  return s.root;
}

function fusion(T, { h }, r0, r1) {
  const s = shop(T, 'fus');
  const y = (f) => h * f;
  const chamber = new T.SphereGeometry(r1 * 0.583, 48, 14);
  const { position: points, uv } = chamber.attributes;
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, uv.getX(i) * turn * Math.max(r1 * 0.01, Math.hypot(points.getX(i), points.getZ(i))),
      uv.getY(i) * Math.PI * r1 * 0.583);
  }
  s.mesh('spherical reaction vessel', chamber, 'paint_a').position.y = y(0.723);

  s.ring('equatorial pressure seam', r1 * 0.56, r1 * 0.604, y(0.714), y(0.728), y(0.0025), 'steel');
  s.shell('layered radiation shield', [
    [r1 * 0.32, y(0.871)], [r1 * 0.72, y(0.871)], [r1 * 0.945, y(0.922)],
    [r1 * 0.945, y(0.942)], [r1 * 0.92, y(0.949)], [r1 * 0.32, y(0.949)],
  ], 'paint_a');
  s.ring('shield laminations', r1 * 0.81, r1 * 0.944, y(0.945), y(0.965), y(0.004), 'paint_b');
  s.ring('flat docking flange', r1 * 0.69, r1, y(0.963), h, y(0.008), 'paint_a');
  s.cylinder('flat docking web', [0, y(0.968), 0], [0, h, 0], r1 * 0.72, 'bare_alu');
  s.cylinder('confinement barrel', [0, y(0.338), 0], [0, y(0.53), 0], r1 * 0.53, 'dark_metal');
  s.ring('confinement shoulder', r1 * 0.27, r1 * 0.75, y(0.516), y(0.546), y(0.005), 'paint_a');

  for (const [f, radius] of [[0.364, 0.58], [0.434, 0.65], [0.492, 0.70]]) {
    s.winding('main field winding', r1 * radius, y(f), r1 * 0.094, y(0.024), 'paint_b', 48);
  }
  s.ring('nozzle mouth hoop', r0 * 0.88, r0, 0, y(0.028), y(0.006), 'heat_metal');
  s.winding('exit field loop', r0 * 0.91, y(0.083), r0 * 0.067, y(0.018), 'paint_b', 48);
  s.winding('intermediate field loop', r0 * 0.82, y(0.184), r0 * 0.06, y(0.017), 'paint_b', 48);
  s.winding('throat field loop', r1 * 0.53, y(0.277), r1 * 0.061, y(0.017), 'paint_b', 48);

  for (let i = 0; i < 10; i++) {
    const a = turn * i / 10;
    const leg = [[r0 * 0.914, 0.018], [r0 * 0.925, 0.115],
      [r0 * 0.809, 0.193], [r1 * 0.546, 0.277], [r1 * 0.598, 0.361]];
    for (let j = 1; j < leg.length; j++) {
      const [ra, ya] = leg[j - 1];
      const [rb, yb] = leg[j];
      s.beam('longitudinal magnetic pole', polar(a, ra, y(ya)), polar(a, rb, y(yb)),
        r1 * 0.077, r1 * 0.085, 'heat_metal', a);
    }
    s.beam('slanted winding brace', polar(a, r1 * 0.66, y(0.346)),
      polar(a, r1 * 0.776, y(0.539)), r1 * 0.078, r1 * 0.090, 'paint_a', a);
    s.cylinder('docking flange underside fastener', polar(a, r1 * 0.97, y(0.953)),
      polar(a, r1 * 0.97, y(0.968)), r1 * 0.024, 'steel', 6);
  }

  for (const a of [0, Math.PI]) {
    s.radial('radiator mounting upright', [r1 * 0.17, y(0.42), r1 * 0.22],
      a, r1 * 0.737, y(0.703), 'paint_a');
    s.radial('radiator header manifold', [r1 * 0.11, y(0.367), r1 * 0.39],
      a, r1 * 0.854, y(0.679), 'dark_metal');
    for (let i = 0; i < 8; i++) {
      const reach = (0.103 - 0.010 * Math.abs(3.5 - i)) * r1;
      s.radial('radiator fin', [reach, y(0.009), r1 * 0.40],
        a, r1 * 0.888 + reach / 2, y(0.522 + i * 0.044), 'heat_metal');
    }
    for (const t of [-0.145, 0.145]) {
      s.radial('coil coolant terminal', [r1 * 0.12, y(0.040), r1 * 0.11],
        a, r1 * 0.753, y(0.477), 'dark_metal', r1 * t);
      s.tube('header return', [
        polar(a, r1 * 0.748, y(0.477), r1 * t), polar(a, r1 * 0.911, y(0.513), r1 * t),
        polar(a, r1 * 0.911, y(0.806), r1 * t), polar(a, r1 * 0.82, y(0.846), r1 * t),
      ], r1 * 0.026, 'steel');
    }
  }
  return s.root;
}

function reactor(T, { h }, r0, r1) {
  const s = shop(T, 'react');
  const r = Math.min(r0, r1);
  const y = (f) => h * f;
  s.ring('lower interface rim', r0 * 0.66, r0, 0, y(0.075), y(0.014), 'paint_a');
  s.cylinder('flat lower end web', [0, 0, 0], [0, y(0.073), 0], r0 * 0.69, 'bare_alu');
  s.shell('reactor core vessel', [
    [r * 0.27, y(0.069)], [r * 0.40, y(0.069)], [r * 0.49, y(0.139)],
    [r * 0.49, y(0.635)], [r * 0.44, y(0.70)], [r * 0.27, y(0.70)],
  ], 'paint_a');
  s.ring('vessel girth clamp', r * 0.46, r * 0.526, y(0.334), y(0.365), y(0.007), 'paint_b');
  s.shell('thick conical radiation shield', [
    [r * 0.31, y(0.634)], [r * 0.52, y(0.634)], [r * 0.558, y(0.675)],
    [r1 * 0.94, y(0.897)], [r1 * 0.94, y(0.935)], [r * 0.31, y(0.935)],
  ], 'paint_a');
  s.ring('shield edge band', r1 * 0.89, r1 * 0.954, y(0.899), y(0.925), y(0.004), 'paint_b');
  s.ring('upper interface rim', r1 * 0.69, r1, y(0.931), h, y(0.01), 'paint_a');
  s.cylinder('flat upper end web', [0, y(0.935), 0], [0, h, 0], r1 * 0.73, 'bare_alu');

  for (let i = 0; i < 4; i++) {
    const a = turn * i / 4;
    const at = (rad, f, tangent = 0) => polar(a, r * rad, y(f), r * tangent);
    s.radial('heat engine foot', [r * 0.35, y(0.065), r * 0.39], a, r * 0.702, y(0.122), 'dark_metal');
    s.cylinder('heat engine alternator', at(0.72, 0.144), at(0.72, 0.445), r * 0.176, 'paint_a');
    s.cylinder('hot-end expansion head', at(0.72, 0.435), at(0.72, 0.514), r * 0.144, 'heat_metal');
    s.cylinder('alternator service collar', at(0.72, 0.183), at(0.72, 0.211), r * 0.189, 'paint_b');
    s.radial('hot-side vessel port', [r * 0.12, y(0.08), r * 0.25], a, r * 0.49, y(0.596), 'dark_metal');
    for (const t of [-0.072, 0.072]) {
      s.tube('primary heat transfer tube', [
        at(0.71, 0.489, t), at(0.71, 0.566, t), at(0.639, 0.596, t), at(0.51, 0.596, t),
      ], r * 0.031, 'steel');
    }
    const b = a + turn / 8;
    s.radial('radiator bank heat spreader', [r * 0.24, y(0.64), r * 0.13],
      b, r * 0.58, y(0.394), 'dark_metal');
    for (let j = 0; j < 9; j++) {
      const edge = (0.975 - 0.023 * Math.abs(j - 4)) * r;
      const reach = edge - r * 0.65;
      s.radial('fixed radial fin', [reach, y(0.010), r * 0.29],
        b, r * 0.65 + reach / 2, y(0.163 + j * 0.061), 'heat_metal');
    }
    for (const delta of [-0.12, 0.12]) {
      s.bolt(a + delta, r1 * 0.944, y(0.917), r * 0.026);
      s.bolt(b + delta, r0 * 0.871, y(0.075), r * 0.022);
    }
  }
  return s.root;
}


function navigation(T, { h }, r0, r1) {
  const s = shop(T, 'aiC');
  const r = Math.min(r0, r1);
  const y = (f) => h * f;
  s.ring('lower annular guide', r0 - 0.244, r0, 0, y(0.12), y(0.027), 'paint_a');
  s.ring('upper annular guide', r1 - 0.244, r1, y(0.88), h, y(0.027), 'paint_a');
  s.shell('recessed backplane housing', [
    [r - 0.229, y(0.07)], [r - 0.157, y(0.07)],
    [r - 0.157, y(0.93)], [r - 0.229, y(0.93)],
  ], 'dark_metal');
  s.winding('lower laced cable trunk', r - 0.137, y(0.223), 0.013, y(0.038), 'cable', 48);

  const bays = Math.max(5, Math.floor(turn * (r - 0.115) / 0.33));
  for (let i = 0; i < bays; i++) {
    const a = turn * i / bays;
    s.radial('slide-out avionics cartridge', [0.146, y(0.615), 0.198],
      a, r - 0.096, y(0.50), 'paint_a');
    s.radial('recess grille backing', [0.005, y(0.254), 0.101],
      a, r - 0.022, y(0.45), 'dark_metal', -0.031);
    for (let j = 0; j < 3; j++) {
      s.radial('grille louver', [0.007, y(0.022), 0.103],
        a, r - 0.017, y(0.382 + j * 0.067), 'steel', -0.031);
    }
    s.radial('captive pull latch', [0.016, y(0.40), 0.027],
      a, r - 0.013, y(0.497), 'paint_b', 0.068);
    s.radial('backplane connector', [0.062, y(0.079), 0.06],
      a, r - 0.144, y(0.218), 'steel');
    if (i % 4 === 0) {
      s.radial('sensor frame', [0.018, y(0.139), 0.109],
        a, r - 0.015, y(0.694), 'dark_metal', -0.027);
      s.radial('flush sensor window', [0.008, y(0.091), 0.077],
        a, r - 0.004, y(0.699), 'glass', -0.027);
    }
  }
  return s.root;
}

function storage(T, { h }, r0, r1) {
  const s = shop(T, 'scB');
  const r = Math.min(r0, r1);
  const y = (f) => h * f;
  s.ring('lower cryostat flange', r0 - 0.272, r0, 0, y(0.119), y(0.026), 'paint_a');
  s.ring('upper suspension flange', r1 - 0.272, r1, y(0.881), h, y(0.026), 'paint_a');
  s.shell('closed inner cryogenic jacket', [
    [r - 0.250, y(0.1)], [r - 0.174, y(0.1)], [r - 0.152, y(0.227)],
    [r - 0.152, y(0.773)], [r - 0.174, y(0.9)], [r - 0.250, y(0.9)],
  ], 'paint_a');
  for (const f of [0.325, 0.675]) {
    s.winding('exposed superconducting bus', r - 0.107, y(f), 0.059, y(0.124), 'paint_b');
    s.shell('bus return seam', [
      [r - 0.059, y(f - 0.020)], [r - 0.045, y(f - 0.015)],
      [r - 0.045, y(f + 0.015)], [r - 0.059, y(f + 0.020)],
    ], 'heat_metal');
  }
  s.winding('central coolant header', r - 0.148, y(0.5), 0.017, y(0.043), 'steel', 48);

  const stations = Math.max(6, Math.round(turn * r / 0.58));
  for (let i = 0; i < stations; i++) {
    const a = turn * i / stations;
    s.radial('insulated winding restraint', [0.075, y(0.82), 0.065],
      a, r - 0.059, y(0.50), 'paint_a');
    for (const f of [0.325, 0.675]) {
      s.radial('steel saddle', [0.036, y(0.125), 0.100],
        a, r - 0.029, y(f), 'steel');
    }
    if (i % 4 === 0) {
      s.radial('quench control housing', [0.165, y(0.47), 0.174], a, r - 0.10, y(0.5), 'dark_metal');
      s.radial('quench service cover', [0.019, y(0.384), 0.161], a, r - 0.011, y(0.5), 'paint_a');
      s.radial('interlock cover strip', [0.006, y(0.083), 0.092], a, r - 0.004, y(0.568), 'paint_b');
      s.tube('controller sense lead', [
        polar(a, r - 0.095, y(0.499), 0.078), polar(a, r - 0.125, y(0.514), 0.122),
        polar(a + 0.156 / (r - 0.148), r - 0.148, y(0.516)),
      ], 0.008, 'cable', 6);
    }
  }
  return s.root;
}

function solar(T, { h, depth }, r0, r1) {
  const s = shop(T, 'gaP');
  const y = h * 0.60;
  const w = 2 * Math.min(r0, r1);
  s.box('flat ceramic mounting spine', [w, h, depth * 0.22], [0, h / 2, depth * 0.11], 'paint_a');
  s.box('drive housing', [w * 0.82, h * 0.32, depth * 0.50],
    [0, y, depth * 0.45], 'paint_a');
  s.box('gearbox inspection plate', [w * 0.64, h * 0.26, depth * 0.092],
    [0, y, depth * 0.701], 'paint_b');
  s.cylinder('tracking bearing', [0, y, depth * 0.64], [0, y, depth * 0.96],
    w * 0.40, 'dark_metal');
  s.cylinder('bearing seal', [0, y, depth * 0.91], [0, y, depth], w * 0.34, 'steel');
  for (const f of [0.073, 0.198, 0.804, 0.928]) {
    for (const x of [-w * 0.30, w * 0.30]) {
      s.cylinder('mount fastener', [x, h * f, depth * 0.211], [x, h * f, depth * 0.244],
        w * 0.063, 'steel', 6);
    }
  }

  const panel = s.group('panel', [0, y, depth]);
  const span = 5.2 / 6;
  let hinge = panel;
  let previousLeaf;
  let previousAxleY = 0;
  for (let i = 0; i < 6; i++) {
    const axleY = i ? (i % 2 ? -0.037 : 0.028) : 0;
    if (i) hinge = s.group('move_fold_' + (i + 1), [0, axleY - previousAxleY, span], hinge);
    const leaf = s.group('solar leaf ' + (i + 1), [0, -axleY, 0], hinge);
    s.box('cell substrate', [1.273, 0.014, span - 0.038], [0, 0, span / 2], 'dark_metal', leaf);
    for (const x of [-0.64, 0.64]) {
      s.box('carbon perimeter rail', [0.020, 0.038, span - 0.018],
        [x, -0.006, span / 2], 'carbon', leaf);
    }
    for (const z of [i ? 0.025 : 0.012, span - (i === 5 ? 0.012 : 0.025)]) {
      s.box('carbon edge spar', [1.3, 0.043, 0.024], [0, -0.005, z], 'carbon', leaf);
    }
    for (const x of [-0.421, 0, 0.421]) {
      s.beam('bonded backside rib', [x - 0.052, -0.018, 0.02], [x + 0.052, -0.018, span - 0.019],
        0.016, 0.024, 'carbon', 0, leaf);
    }
    for (let row = 0; row < 5; row++) {
      for (let col = 0; col < 8; col++) {
        s.box('photovoltaic cell', [0.151, 0.003, 0.149],
          [(col - 3.5) * 0.156, 0.008, 0.108 + row * 0.163], 'solar', leaf);
      }
    }
    for (const x of [-0.48, 0.48]) {
      if (i) {
        s.cylinder('fold hinge pin', [x - 0.063, 0, 0], [x + 0.063, 0, 0],
          0.014, 'steel', 12, hinge);
        s.box('moving hinge leaf', [0.063, 0.025, 0.076], [x - 0.027, axleY * 0.65, 0.044], 'paint_b', leaf);
        s.box('fixed hinge leaf', [0.063, 0.025, 0.076], [x + 0.027, axleY * 0.65, span - 0.044],
          'steel', previousLeaf);
      }
    }
    previousLeaf = leaf;
    previousAxleY = axleY;
  }
  s.box('tracking spindle crossbar', [0.51, 0.063, 0.132],
    [0, -0.032, 0.066], 'paint_a', panel);
  return s.root;
}

export const parts = {
  plas: plasma,
  fus: fusion,
  react: reactor,
  aiC: navigation,
  scB: storage,
  gaP: solar,
};

