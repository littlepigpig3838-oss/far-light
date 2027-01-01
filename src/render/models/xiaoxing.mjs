const sides = 48;
const turn = 2 * Math.PI;
const materialsByThree = new WeakMap();
const finishes = {
  paint_a: [0x33363a, 0.25, 0.60],
  paint_b: [0x6f5a8c, 0.37, 0.53],
  bare_alu: [0xa3aab0, 0.72, 0.37],
  steel: [0x788089, 0.78, 0.34],
  dark_metal: [0x252930, 0.68, 0.48],
  rubber: [0x17191d, 0.06, 0.88],
  glass: [0x24404b, 0.48, 0.17],
  cable: [0x27242d, 0.08, 0.76],
};

function workshop(T, name) {
  if (!materialsByThree.has(T)) materialsByThree.set(T, new Map());
  const materials = materialsByThree.get(T);
  const root = new T.Group();
  root.name = name;

  function group(parent, name, at = [0, 0, 0]) {
    const node = new T.Group();
    node.name = name;
    node.position.set(...at);
    parent.add(node);
    return node;
  }

  function mesh(parent, name, geometry, finish) {
    if (!materials.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      materials.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = name;
    parent.add(node);
    return node;
  }

  // A radius/axial profile runs up the outside and back down the bore.
  // Horizontal faces are planar-mapped. Tapered walls use slant distance.
  function turned(parent, name, profile, finish) {
    const position = [], normal = [], uv = [], index = [];
    let travel = 0;
    for (let row = 1; row < profile.length; row++) {
      const [ra, ya] = profile[row - 1];
      const [rb, yb] = profile[row];
      const dr = rb - ra, dy = yb - ya;
      const length = Math.hypot(dr, dy);
      const start = position.length / 3;
      for (let i = 0; i <= sides; i++) {
        const angle = turn * i / sides;
        const sin = Math.sin(angle), cos = Math.cos(angle);
        for (const [r, y, v] of [[ra, ya, travel], [rb, yb, travel + length]]) {
          position.push(r * sin, y, r * cos);
          normal.push(dy * sin / length, -dr / length, dy * cos / length);
          uv.push(...(dy === 0 ? [r * sin, r * cos] : [angle * r, v]));
        }
        if (i === sides) continue;
        const a = start + 2 * i;
        if (ra > 0) index.push(a, a + 2, a + 1);
        if (rb > 0) index.push(a + 2, a + 3, a + 1);
      }
      travel += length;
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(position, 3));
    geometry.setAttribute('normal', new T.Float32BufferAttribute(normal, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv, 2));
    geometry.setIndex(index);
    return mesh(parent, name, geometry, finish);
  }

  function plate(parent, name, outline, lo, hi, finish, bevel = 0) {
    const shape = new T.Shape(outline.map(([x, y]) => new T.Vector2(x, y)));
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: hi - lo - 2 * bevel,
      bevelEnabled: bevel > 0,
      bevelSize: bevel,
      bevelThickness: bevel,
      bevelSegments: 1,
      UVGenerator: {
        generateTopUV(_geometry, vertices, ...face) {
          return face.map((i) => new T.Vector2(vertices[3 * i], vertices[3 * i + 1]));
        },
        generateSideWallUV(_geometry, vertices, ...face) {
          const [a, b, , d] = face.map((i) => new T.Vector3().fromArray(vertices, 3 * i));
          const u = b.clone().sub(a).normalize();
          const v = d.clone().sub(a);
          v.addScaledVector(u, -v.dot(u)).normalize();
          return face.map((i) => {
            const p = new T.Vector3().fromArray(vertices, 3 * i).sub(a);
            return new T.Vector2(p.dot(u), p.dot(v));
          });
        },
      },
    });
    geometry.translate(0, 0, lo + bevel);
    return mesh(parent, name, geometry, finish);
  }

  function hinge(parent, at, half, radius) {
    const pivot = group(parent, 'Captured cover hinge', at);
    pivot.rotation.z = -Math.PI / 2;
    turned(pivot, 'Hinge axle and retained shoulder', [
      [0, -half], [radius * 0.56, -half], [radius * 0.56, half], [0, half],
    ], 'steel');
    for (const sign of [-1, 1]) {
      const x = sign * 0.62 * half;
      plate(parent, 'Hinge knuckle block', clipped(x - .23 * half, x + .23 * half,
        at[1] - radius, at[1] + radius, .25 * radius).map(([u, v]) => [u + at[0], v]),
      at[2] - radius, at[2] + .55 * radius, 'dark_metal');
    }
    return pivot;
  }

  return { root, group, turned, plate, hinge };
}

function clipped(x0, x1, y0, y1, cut) {
  return [
    [x0 + cut, y0], [x1 - cut, y0], [x1, y0 + cut], [x1, y1 - cut],
    [x1 - cut, y1], [x0 + cut, y1], [x0, y1 - cut], [x0, y0 + cut],
  ];
}

function screw(w, parent, x, y, z, r) {
  const hex = Array.from({ length: 6 }, (_, i) => {
    const a = turn * (i + 0.5) / 6;
    return [x + r * Math.cos(a), y + r * Math.sin(a)];
  });
  w.plate(parent, 'Captive hex fastener', hex, z - r * 0.18, z + r * 0.27, 'steel', r * 0.08);
}

function badge(w, parent, x, y, z, size) {
  const mark = w.group(parent, '曉星・錯光印', [x, y, z]);
  const strokes = [
    [[-0.51, -0.14], [-0.16, 0.30], [0.20, 0.29], [0.04, 0.13], [-0.10, 0.13], [-0.29, -0.14]],
    [[-0.09, -0.30], [0.07, -0.14], [0.23, -0.14], [0.43, 0.11], [0.61, 0.11], [0.27, -0.30]],
    [[0.30, 0.30], [0.43, 0.43], [0.54, 0.31], [0.41, 0.19]],
  ];
  for (const [i, outline] of strokes.entries()) {
    w.plate(mark, 'Raised aperture stamp ' + (i + 1),
      outline.map(([u, v]) => [u * size, v * size]), -0.017 * size, 0.025 * size, 'bare_alu');
  }
}

function forward(w, parent, name, x, y, z) {
  const node = w.group(parent, name, [x, y, z]);
  node.rotation.x = Math.PI / 2;
  return node;
}

function lens(w, parent, radius, length) {
  const r = radius, l = length;
  w.turned(parent, 'Flared hood with two machined light traps', [
    [0.67 * r, 0], [0.80 * r, 0], [r, 0.87 * l], [r, l], [0.89 * r, l],
    [0.74 * r, 0.68 * l], [0.81 * r, 0.60 * l],
    [0.65 * r, 0.40 * l], [0.71 * r, 0.32 * l],
    [0.67 * r, 0],
  ], 'dark_metal');
  w.turned(parent, 'Violet seal collar', [
    [0.77 * r, 0.07 * l], [0.90 * r, 0.07 * l], [0.95 * r, 0.17 * l],
    [0.89 * r, 0.25 * l], [0.77 * r, 0.07 * l],
  ], 'paint_b');
  w.turned(parent, 'Recessed optical glass', [
    [0, 0.11 * l], [0.69 * r, 0.11 * l], [0.69 * r, 0.22 * l],
    [0.42 * r, 0.27 * l], [0, 0.28 * l],
  ], 'glass');
}

function wideCamera(T, { h, depth }, r0, r1) {
  const w = workshop(T, '曉星・斜域');
  const p = w.root;
  const r = Math.max(r0, r1);
  const z = (f) => depth * f;
  const bevel = .002 * h;
  w.plate(p, 'Chamfered saddle', clipped(-r + bevel, r - bevel, bevel, h - bevel, 0.12 * r),
    0, z(0.18), 'dark_metal', bevel);
  w.plate(p, 'Offset detector casting', [
    [-0.85 * r, .13 * h], [0.49 * r, .13 * h], [0.82 * r, .32 * h], [0.82 * r, .74 * h],
    [0.48 * r, .93 * h], [-0.55 * r, .93 * h], [-0.85 * r, .76 * h],
  ], z(0.13), z(0.63), 'paint_a', 0.035 * r);
  w.plate(p, 'Side return of the violet carrier',
    clipped(-0.91 * r, -0.72 * r, 0.26 * h, 0.77 * h, 0.04 * r), z(0.17), z(0.57), 'paint_b');
  const optical = forward(w, p, 'Wide optical axis', 0.06 * r, 0.60 * h, z(0.57));
  lens(w, optical, 0.85 * r, z(0.43));
  const pivotY = 0.60 * h + 1.07 * r;
  w.plate(p, 'Axle carrier', clipped(-0.48 * r, 0.48 * r, pivotY - 0.17 * r, pivotY + 0.12 * r, 0.09 * r),
    z(0.54), z(0.70), 'paint_a');
  w.hinge(p, [0, pivotY, z(0.69)], 0.45 * r, 0.067 * r);
  const lid = w.group(p, 'Parked lens door', [0, pivotY, z(0.69)]);
  lid.rotation.x = -Math.PI / 2;
  w.plate(lid, 'Stiffened door leaf', clipped(-0.68 * r, 0.68 * r, -0.10 * r, 0.94 * r, 0.15 * r),
    -0.047 * r, 0.047 * r, 'paint_b', 0.012 * r);
  for (const x of [-0.64 * r, 0.64 * r]) screw(w, p, x, 0.10 * h, z(0.18), 0.067 * r);
  badge(w, p, -0.26 * r, 0.22 * h, z(0.63), 0.38 * r);
  return p;
}

function spectrometer(T, { h, depth }, r0, r1) {
  const w = workshop(T, '曉星・析壤');
  const p = w.root;
  const r = Math.max(r0, r1);
  const z = (f) => depth * f;
  const bevel = .003 * h;
  w.plate(p, 'Clamp plate', clipped(-r + bevel, r - bevel, bevel, h - bevel, 0.15 * r),
    0, z(0.14), 'dark_metal', bevel);
  w.plate(p, 'Grating bay casting', [
    [-0.91 * r, .11 * h], [0.66 * r, .11 * h], [0.91 * r, .25 * h], [0.91 * r, .62 * h],
    [0.15 * r, .91 * h], [-0.67 * r, .91 * h], [-0.91 * r, .79 * h],
  ], z(0.11), z(0.73), 'paint_a', 0.035 * r);
  const slitX = -0.27 * r, slitY = 0.60 * h;
  w.plate(p, 'Violet grating cartridge', clipped(slitX - .49 * r, slitX + .49 * r, .31 * h, .88 * h, .15 * r),
    z(0.67), z(0.81), 'paint_b', .028 * r);
  w.plate(p, 'Recessed spectral window', clipped(slitX - .17 * r, slitX + .17 * r, .37 * h, .83 * h, .075 * r),
    z(0.80), z(0.84), 'glass');
  for (const sign of [-1, 1]) {
    const x = slitX + sign * 0.31 * r;
    for (const [offset, front] of [[0, 1], [-sign * .09, .89]]) {
      const u = x + offset * r;
      w.plate(p, 'Knife-edge slit baffle', clipped(u - .085 * r, u + .085 * r, .34 * h, .86 * h, .045 * r),
        z(0.81), z(front), 'dark_metal', .014 * r);
    }
  }
  for (const y of [0.355 * h, 0.845 * h]) {
    w.plate(p, 'Slit hood end bridge',
      clipped(slitX - .29 * r, slitX + .29 * r, y - .049 * r, y + .049 * r, .025 * r),
      z(0.81), z(1), 'dark_metal', .012 * r);
  }
  const reference = forward(w, p, 'Reference beam receiver', 0.53 * r, 0.37 * h, z(.70));
  const socket = .31 * r;
  w.turned(reference, 'Calibration ferrule with recessed seat', [
    [.69 * socket, 0], [socket, 0], [socket, z(.19)], [.81 * socket, z(.22)],
    [.63 * socket, z(.12)], [.69 * socket, 0],
  ], 'dark_metal');
  w.turned(reference, 'Calibration window', [
    [0, z(.09)], [.70 * socket, z(.09)], [.68 * socket, z(.13)], [0, z(.13)],
  ], 'glass');
  for (const y of [.54, .595, .65]) {
    w.plate(p, 'Radiator fin', clipped(.40 * r, .76 * r, y * h, y * h + .064 * r, .025 * r),
      z(.67), z(.77), 'bare_alu');
  }
  w.plate(p, 'Hatch hinge seat', clipped(slitX - .41 * r, slitX + .41 * r, slitY - .81 * r, slitY - .63 * r, .05 * r),
    z(.72), z(.90), 'paint_b');
  w.hinge(p, [slitX, slitY - .78 * r, z(.87)], .40 * r, .054 * r);
  for (const x of [-.68 * r, .62 * r]) screw(w, p, x, .075 * h, z(.14), .054 * r);
  badge(w, p, 0.20 * r, .19 * h, z(.73), .50 * r);
  return p;
}

function telescope(T, { h }, r0, r1) {
  const w = workshop(T, '曉星・長宵');
  const p = w.root;
  const y = (f) => h * f;
  const r = Math.min(r0, r1);
  w.turned(p, 'Flat annular mounting shoe', [
    [0.48 * r0, 0], [r0, 0], [r0, y(.036)], [.96 * r0, y(.049)],
    [.76 * r, y(.049)], [.48 * r0, y(.036)], [.48 * r0, 0],
  ], 'bare_alu');
  w.turned(p, 'Rear bulkhead and primary cell', [
    [.56 * r, y(.033)], [.84 * r, y(.033)], [.92 * r, y(.075)], [.92 * r, y(.205)],
    [.83 * r, y(.235)], [.64 * r, y(.235)], [.56 * r, y(.181)], [.56 * r, y(.033)],
  ], 'paint_a');
  w.turned(p, 'Violet bulkhead seal', [
    [.84 * r, y(.089)], [.94 * r, y(.089)], [.96 * r, y(.101)],
    [.96 * r, y(.123)], [.90 * r, y(.129)], [.84 * r, y(.089)],
  ], 'paint_b');
  w.turned(p, 'Metering barrel', [
    [.67 * r, y(.207)], [.83 * r, y(.207)], [.86 * r, y(.245)], [.86 * r, y(.625)],
    [.91 * r, y(.683)], [.88 * r, y(.748)], [.76 * r, y(.748)],
    [.69 * r, y(.655)], [.69 * r, y(.260)], [.67 * r, y(.207)],
  ], 'paint_a');
  w.turned(p, 'Recessed primary mirror', [
    [0, y(.221)], [.71 * r, y(.221)], [.71 * r, y(.251)], [.50 * r, y(.242)],
    [.27 * r, y(.236)], [0, y(.233)],
  ], 'glass');
  w.turned(p, 'Extended shade with internal labyrinth', [
    [.74 * r, y(.654)], [.87 * r, y(.654)], [.95 * r1, y(.710)], [.95 * r1, y(.963)],
    [r1, y(.981)], [r1, h], [.873 * r1, h], [.837 * r1, y(.979)],
    [.783 * r1, y(.921)], [.835 * r1, y(.906)], [.811 * r1, y(.871)],
    [.765 * r1, y(.830)], [.818 * r1, y(.809)], [.792 * r1, y(.767)],
    [.722 * r, y(.732)], [.76 * r, y(.706)], [.74 * r, y(.654)],
  ], 'dark_metal');
  w.turned(p, 'Violet shade locking collar', [
    [.90 * r1, y(.938)], [.955 * r1, y(.938)], [.973 * r1, y(.949)],
    [.973 * r1, y(.962)], [.93 * r1, y(.964)], [.90 * r1, y(.938)],
  ], 'paint_b');

  for (const [i, angle] of [0, 0.66 * Math.PI, -0.73 * Math.PI].entries()) {
    const rail = w.group(p, 'Barrel spine ' + (i + 1));
    rail.rotation.y = angle;
    w.plate(rail, 'Chamfered barrel stiffener', [
      [-.13 * r, y(.222)], [.13 * r, y(.222)], [.21 * r, y(.297)], [.18 * r, y(.569)],
      [.11 * r, y(.673)], [-.10 * r, y(.673)], [-.16 * r, y(.563)], [-.19 * r, y(.295)],
    ], .78 * r, .905 * r, 'dark_metal', .016 * r);
    w.plate(rail, 'Removable spine service panel',
      clipped(-.11 * r, .11 * r, y(.329), y(.541), .06 * r),
      .89 * r, .943 * r, i === 0 ? 'paint_b' : 'paint_a', .01 * r);
    for (const station of [.265, .617]) screw(w, rail, 0, y(station), .905 * r, .030 * r);
    if (i === 0) badge(w, rail, 0, y(.451), .943 * r, .17 * r);
    for (let fin = 0; fin < 4; fin++) {
      const lo = y(.142) + fin * .042 * r;
      w.plate(rail, 'Readout heat sink fin', clipped(-.195 * r, .195 * r, lo, lo + .026 * r, .01 * r),
        .86 * r, .969 * r, 'dark_metal');
    }
  }

  const rear = w.group(p, 'Shade shutter cassette');
  rear.rotation.y = Math.PI;
  w.plate(rear, 'Shutter storage housing', [
    [-.29 * r, y(.733)], [.25 * r, y(.733)], [.38 * r, y(.768)], [.32 * r, y(.912)],
    [.21 * r, y(.935)], [-.24 * r, y(.935)], [-.39 * r, y(.889)], [-.40 * r, y(.777)],
  ], .85 * r, .975 * r, 'paint_a', .019 * r);
  w.plate(rear, 'Retracted cover with scalloped shoulder', [
    [-.15 * r, y(.764)], [.15 * r, y(.764)], [.20 * r, y(.797)], [.20 * r, y(.886)],
    [.09 * r, y(.918)], [-.15 * r, y(.918)], [-.23 * r, y(.871)], [-.23 * r, y(.802)],
  ], .965 * r, .986 * r, 'dark_metal', .006 * r);
  w.hinge(rear, [0, y(.919), .978 * r], .24 * r, .021 * r);
  return p;
}

function mastCamera(T, { h, depth }, r0, r1) {
  const w = workshop(T, '曉星・參差');
  const p = w.root;
  const y = (f) => h * f;
  const r = Math.min(r0, r1);
  const rear = -r0;
  const front = rear + depth;
  w.turned(p, 'Centered flat mast socket', [
    [0, 0], [r0, 0], [r0, y(.030)], [.87 * r0, y(.051)],
    [.57 * r, y(.051)], [0, y(.051)],
  ], 'dark_metal');
  w.plate(p, 'Slotted mast with setback neck', [
    [-.69 * r, y(.038)], [.59 * r, y(.038)], [.40 * r, y(.210)], [.38 * r, y(.678)],
    [.66 * r, y(.785)], [.31 * r, y(.837)], [-.51 * r, y(.837)], [-.48 * r, y(.675)],
    [-.42 * r, y(.219)],
  ], -.49 * r, .40 * r, 'paint_a', .068 * r);
  w.plate(p, 'Violet keyed mast collar', clipped(-.56 * r, .54 * r, y(.116), y(.168), .09 * r),
    -.52 * r, .54 * r, 'paint_b', .035 * r);
  w.plate(p, 'Harness raceway', [
    [-.15 * r, y(.161)], [.12 * r, y(.161)], [.12 * r, y(.668)], [.22 * r, y(.749)],
    [-.06 * r, y(.749)], [-.15 * r, y(.668)],
  ], .33 * r, .51 * r, 'cable', .027 * r);
  for (const station of [.274, .483, .651]) {
    w.plate(p, 'Harness saddle',
      clipped(-.26 * r, .25 * r, y(station) - .056 * r, y(station) + .056 * r, .024 * r),
      .35 * r, .58 * r, 'steel');
  }
  w.plate(p, 'Stepped binocular carrier', [
    [-r1, y(.794)], [.03 * r1, y(.794)], [.18 * r1, y(.838)], [.89 * r1, y(.838)],
    [r1, y(.857)], [r1, y(.978)], [.70 * r1, y(1)], [.13 * r1, y(1)],
    [-.04 * r1, y(.950)], [-.82 * r1, y(.950)], [-r1, y(.923)],
  ], -.66 * r, front - .55 * r, 'paint_a');
  for (const [x, centerY, radius, tip] of [
    [-.49 * r1, y(.872), .37 * r1, front],
    [.51 * r1, y(.918), .32 * r1, front - .16 * r],
  ]) {
    const start = front - .65 * r;
    const eye = forward(w, p, 'Stereo optical axis', x, centerY, start);
    const length = tip - start;
    w.turned(eye, 'Black stereo hood and inner baffle', [
      [.70 * radius, 0], [radius, 0], [radius, length],
      [.80 * radius, length], [.65 * radius, .62 * length], [.70 * radius, 0],
    ], 'dark_metal');
    w.turned(eye, 'Stereo objective', [
      [0, .11 * length], [.74 * radius, .11 * length],
      [.74 * radius, .28 * length], [0, .34 * length],
    ], 'glass');
    w.plate(p, 'Violet brow and gasket retainer', clipped(x - .40 * r1, x + .40 * r1,
      centerY + .31 * r1, centerY + .49 * r1, .06 * r1),
    start - .10 * r, start + .20 * r, 'paint_b');
  }
  w.hinge(p, [.49 * r1, y(.918) + .405 * r1, front - .49 * r], .29 * r, .053 * r);
  badge(w, p, 0, y(.131), .54 * r, .39 * r);
  return p;
}

export const parts = {
  camW: wideCamera,
  scope: telescope,
  spec: spectrometer,
  mastC: mastCamera,
};
