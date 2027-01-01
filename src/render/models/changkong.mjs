// 長堤航空 — assembly dimensions and texture coordinates are in metres.
const turn = 2 * Math.PI;
const materials = new WeakMap();

const finishes = {
  paint_a: [0xcfd2d1, .27, .48], paint_b: [0x2f4f45, .30, .48],
  bare_alu: [0xa4aaa6, .72, .34], steel: [0x798482, .75, .36],
  heat_metal: [0x746d60, .72, .43], dark_metal: [0x333c3b, .64, .44],
  carbon: [0x292d2b, .22, .54], rubber: [0x242925, .04, .73],
  glass: [0x304d52, .52, .18], light: [0xb5d9d3, .25, .23],
};

const mix = (a, b, t) => a + (b - a) * t;
const range = (segments) => Array.from({ length: segments + 1 }, (_, i) => i / segments);
const offset = (point, delta) => point.map((value, i) => value + delta[i]);

function assembly(T, name) {
  let palette = materials.get(T);
  if (!palette) {
    palette = new Map();
    materials.set(T, palette);
  }
  const root = new T.Group();
  root.name = name;

  function group(parent, name, origin = [0, 0, 0]) {
    const child = new T.Group();
    child.name = name;
    child.position.set(...origin);
    parent.add(child);
    return child;
  }

  function mesh(parent, name, geometry, finish) {
    if (!palette.has(finish)) {
      const [color, metalness, roughness] = finishes[finish];
      palette.set(finish, new T.MeshStandardMaterial({ name: finish, color, metalness, roughness }));
    }
    const part = new T.Mesh(geometry, palette.get(finish));
    part.name = name;
    parent.add(part);
    return part;
  }

  function buffer(parent, name, points, uv, indices, finish, seams = []) {
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(points.flat(), 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(uv.flat(), 2));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    const normals = geometry.getAttribute('normal');
    const a = new T.Vector3();
    const b = new T.Vector3();
    for (const [first, last] of seams) {
      a.fromBufferAttribute(normals, first).add(b.fromBufferAttribute(normals, last)).normalize();
      normals.setXYZ(first, a.x, a.y, a.z);
      normals.setXYZ(last, a.x, a.y, a.z);
    }
    return mesh(parent, name, geometry, finish);
  }

  // A strip grid develops UVs by accumulating physical distances along the surface.
  function surface(parent, name, rows, finish, { reverse = false, wrap = false } = {}) {
    const width = rows[0].length;
    const points = rows.flat();
    const uv = [];
    const indices = [];
    const seams = [];
    const distance = (a, b) => Math.hypot(...a.map((value, i) => value - b[i]));
    for (let j = 0; j < rows.length; j++) {
      for (let i = 0; i < width; i++) {
        const k = j * width + i;
        const u = i ? uv[k - 1][0] + distance(points[k - 1], points[k]) : 0;
        const v = j ? uv[k - width][1] + distance(points[k - width], points[k]) : 0;
        uv.push([u, v]);
        if (j && i) {
          const a = k - width - 1;
          const b = k - width;
          const c = k - 1;
          indices.push(...(reverse ? [a, c, b, b, c, k] : [a, b, c, b, k, c]));
        }
      }
      if (wrap) seams.push([j * width, (j + 1) * width - 1]);
    }
    return buffer(parent, name, points, uv, indices, finish, seams);
  }

  // Profiles are [height, X radius, Z radius, Z offset] in bottom-to-top order.
  function skin(parent, name, profile, finish, options = {}) {
    const { from = 0, to = turn, segments = 48, reverse = false, power = 1 } = options;
    const angles = range(segments).map(t => mix(from, to, t));
    return surface(parent, name, profile.map(section => angles.map(angle =>
      polar(section, angle, power))), finish, { reverse, wrap: to - from === turn });
  }

  function plate(parent, name, outline, map, finish, reverse = false, steps = 1) {
    const triangles = T.ShapeUtils.triangulateShape(outline.map(p => new T.Vector2(...p)), []);
    const indices = [];
    const uv = steps === 1 ? outline : [];
    for (const triangle of triangles) {
      const [a, b, c] = reverse ? [triangle[0], triangle[2], triangle[1]] : triangle;
      if (steps === 1) {
        indices.push(a, b, c);
        continue;
      }
      const start = uv.length;
      for (let j = 0; j <= steps; j++) {
        const row = start + j * (2 * steps - j + 3) / 2;
        for (let i = 0; i <= steps - j; i++) {
          uv.push(outline[a].map((v, k) =>
            v + (outline[b][k] - v) * i / steps + (outline[c][k] - v) * j / steps));
          if (i === steps - j) continue;
          const here = row + i;
          const next = here + steps - j + 1;
          indices.push(here, here + 1, next);
          if (i < steps - j - 1) indices.push(here + 1, next + 1, next);
        }
      }
    }
    return buffer(parent, name, uv.map(([u, v]) => map(u, v)), uv, indices, finish);
  }

  function disk(parent, name, y, r, finish, top = true) {
    const outline = range(48).slice(0, -1).map(t => [r * Math.cos(t * turn), r * Math.sin(t * turn)]);
    return plate(parent, name, outline, (x, z) => [x, y, z], finish, top);
  }

  function rod(parent, name, a, b, radius, finish, segments = 48, tip = radius) {
    const start = new T.Vector3(...a);
    const axis = new T.Vector3(...b).sub(start);
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, segments);
    const uv = geometry.getAttribute('uv');
    const p = geometry.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (segments + 1)) {
        const perimeter = turn * (i <= segments ? tip : radius);
        uv.setXY(i, uv.getX(i) * perimeter, uv.getY(i) * Math.hypot(length, tip - radius));
      } else {
        uv.setXY(i, p.getX(i), p.getZ(i));
      }
    }
    const part = mesh(parent, name, geometry, finish);
    part.position.copy(start.addScaledVector(axis, .5));
    part.quaternion.setFromUnitVectors(new T.Vector3(0, 1, 0), axis.normalize());
    return part;
  }

  function pipe(parent, name, points, radius, finish, segments = 10) {
    const path = new T.CatmullRomCurve3(points.map(p => new T.Vector3(...p)));
    const geometry = new T.TubeGeometry(path, segments, radius, 48);
    const uv = geometry.getAttribute('uv');
    const length = path.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * turn * radius);
    return mesh(parent, name, geometry, finish);
  }

  function prism(parent, name, outline, width, finish, center = 0, bevel = .002) {
    // Outline is in the YZ plane. Extrusion local +Z maps to world +X.
    const shape = new T.Shape(outline.map(p => new T.Vector2(...p)));
    const edge = Math.min(width / 5, bevel);
    const geometry = new T.ExtrudeGeometry(shape, {
      depth: width - 2 * edge, steps: 1, bevelEnabled: edge > 0,
      bevelSize: edge, bevelThickness: edge, bevelSegments: 1,
    });
    const p = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    const a = new T.Vector3();
    const b = new T.Vector3();
    const c = new T.Vector3();
    const normal = new T.Vector3();
    for (let i = 0; i < p.count; i += 3) {
      a.fromBufferAttribute(p, i);
      b.fromBufferAttribute(p, i + 1).sub(a);
      c.fromBufferAttribute(p, i + 2).sub(a);
      normal.crossVectors(b, c).normalize();
      const u = normal.z > .98 || normal.z < -.98
        ? new T.Vector3(1, 0, 0) : new T.Vector3(-normal.y, normal.x, 0).normalize();
      const v = normal.clone().cross(u);
      for (let k = i; k < i + 3; k++) {
        b.fromBufferAttribute(p, k);
        uv.setXY(k, b.dot(u), b.dot(v));
        p.setXYZ(k, b.z + center - width / 2 + edge, b.x, b.y);
      }
    }
    geometry.computeVertexNormals();
    return mesh(parent, name, geometry, finish);
  }

  return { T, root, group, skin, surface, plate, disk, rod, pipe, prism };
}

function polar([y, rx, rz = rx, z = 0], angle, power = 1, lift = 0) {
  const curve = value => Math.sign(value) * Math.abs(value) ** power;
  return [(rx + lift) * curve(Math.sin(angle)), y, z + (rz + lift) * curve(Math.cos(angle))];
}

function atHeight(profile, y) {
  const i = profile.findIndex(row => row[0] >= y);
  if (i <= 0) return i === 0 ? profile[0] : profile.at(-1);
  const [lo, hi] = [profile[i - 1], profile[i]];
  const t = (y - lo[0]) / (hi[0] - lo[0]);
  return [y, mix(lo[1], hi[1], t), mix(lo[2] ?? lo[1], hi[2] ?? hi[1], t),
    mix(lo[3] ?? 0, hi[3] ?? 0, t)];
}

function rim(a, parent, name, y, outer, inner, finish, top = true, options = {}) {
  a.skin(parent, name, [[y, outer], [y, inner]], finish, { ...options, reverse: !top });
}

function sleeve(a, parent, name, y0, y1, outer, inner, finish, options = {}) {
  const b = Math.min((outer - inner) / 4, (y1 - y0) / 4, .008);
  // Separate planar faces keep the mating rings crisp.
  a.skin(parent, name + ' shoulder', [
    [y0, outer - b], [y0 + b, outer], [y1 - b, outer], [y1, outer - b],
  ], finish, options);
  a.skin(parent, name + ' bore', [[y0, inner], [y1, inner]], finish, { ...options, reverse: true });
  rim(a, parent, name + ' lower face', y0, outer - b, inner, finish, false, options);
  rim(a, parent, name + ' upper face', y1, outer - b, inner, finish, true, options);
}

const crest = [
  [[-.5, -.15], [-.14, -.36], [.48, .12], [.26, .12], [-.16, -.14], [-.5, .01]],
  [[-.22, .10], [.10, .36], [.5, .36], [.28, .20], [.09, .20], [-.09, .06]],
];

function emblem(a, parent, size, map, finish) {
  crest.forEach((stroke, i) => a.plate(parent, 'Breakwater emblem ' + (i + 1),
    stroke.map(([u, v]) => [u * size, v * size]), map, finish, false, 3));
}

function shellDetails(a, parent, profile, { angle = .57, y, size, maxRadius, fasteners = 6 }) {
  const base = atHeight(profile, y);
  const r = base[1];
  const panelPoint = (u, v, lift) => polar(atHeight(profile, y + v), angle + u / r, 1, lift);
  const panel = [[-.59, -.28], [.41, -.28], [.57, -.09], [.57, .20], [.30, .30], [-.59, .30]];
  // Break the cover into narrow strips so the perimeter follows the curvature of the shell.
  const cover = (name, scale, lift, finish) => {
    const outline = panel.map(([u, v]) => [u * size * scale, v * size * scale]);
    const [, , , , , [left, top]] = outline;
    const bottom = outline[0][1];
    const bands = [...new Set([bottom, outline[2][1], outline[3][1], top])];
    const rightAt = (v) => {
      for (let i = 1; i < outline.length - 1; i++) {
        const [u0, v0] = outline[i];
        const [u1, v1] = outline[i + 1];
        if (v <= v1) return mix(u0, u1, (v - v0) / (v1 - v0));
      }
      return outline[4][0];
    };
    a.surface(parent, name, bands.map(v => range(8).map(t =>
      panelPoint(mix(left, rightAt(v), t), v, lift))), finish);
  };
  cover('Gasket seam', 1, size * .009, 'dark_metal');
  cover('Clipped-corner inspection hatch', .94, size * .012, 'paint_b');
  emblem(a, parent, size * .47, (u, v) => panelPoint(u, v, size * .015), 'bare_alu');
  const flush = Math.min(maxRadius * .002, size * .008);
  for (let i = 0; i < fasteners; i++) {
    const v = mix(-.24, .25, i / (fasteners - 1)) * size;
    const u = -.46 * size;
    a.rod(parent, 'Captive hatch screw', panelPoint(u, v, size * .011),
      panelPoint(u, v, size * .011 + flush), size * .020, 'steel', 8, size * .016);
  }
}

function seamStrip(a, parent, profile, angle, width, start, end, rivets, finish = 'bare_alu') {
  const ys = [start, ...profile.map(p => p[0]).filter(y => y > start && y < end), end];
  a.surface(parent, 'Scarf joint cover strip', ys.map(y => {
    const row = atHeight(profile, y);
    return [-1, 0, 1].map(i => polar(row, angle + i * width / row[1], 1, width * (i ? .10 : .16)));
  }), finish);
  for (const t of range(rivets - 1)) {
    const row = atHeight(profile, mix(start, end, mix(.04, .96, t)));
    const p = polar(row, angle, 1, width * .13);
    const q = polar(row, angle, 1, width * .25);
    a.rod(parent, 'Flush skin rivet', p, q, width * .27, 'steel', 8, width * .21);
  }
}

function jointBolts(a, parent, y, r, count, direction) {
  const size = Math.min(.014, r * .025);
  for (let i = 0; i < count; i++) {
    const p = polar([y, r], turn * (i + .5) / count);
    a.rod(parent, 'Recessed flange head', p, offset(p, [0, direction * size * .30, 0]),
      size, 'steel', 6, size * .81);
  }
}


const bodyDesigns = {
  cock: {
    name: '霜汐・前視座艙', rows: [[0,0], [.025,.004], [.16,.02,.92,-.10], [.29,.065,.83,-.14],
      [.41,.13,.77,-.17], [.55,.24,.74,-.16], [.69,.41,.74,-.12], [.81,.61,.78,-.09],
      [.90,.78,.85,-.065], [.965,.92,.94,-.026], [1,1]],
    canopy: [.20,.30,.42,.53,.66,.75], hatch: .23,
  },
  cockI: {
    name: '蒼洄・通段座艙', rows: [[0,0], [.04,.008], [.17,.024,.94], [.28,.025,.90,-.03],
      [.43,.025,.86,-.04], [.58,.025,.88,-.04], [.74,.018,.92,-.03], [.87,.014,.96],
      [.96,.007], [1,1]], canopy: [.22,.33,.49,.60,.70,.80], hatch: .38,
  },
  fuse: {
    name: '銀堤・翼身槽', rows: [[0,0], [.023,.009], [.052,.009], [.055,0], [.23,0],
      [.49,0], [.74,0], [.945,0], [.948,.009], [.977,.009], [1,1]], hatch: .54,
  },
  tube: {
    name: '疏潮・通空段', rows: [[0,0], [.033,.018], [.085,.035], [.22,.035,.985],
      [.48,.034,.985], [.76,.035,.985], [.915,.035], [.967,.018], [1,1]], hatch: .48,
    open: true,
  },
  nose: {
    name: '聚霧・過渡錐', rows: [[0,0], [.035,.008], [.10,.018], [.18,.036], [.28,.070],
      [.40,.13], [.52,.23], [.64,.36], [.75,.52], [.84,.68], [.92,.83], [.97,.95], [1,1]], hatch: .28,
  },
  tailc: {
    name: '迴瀾・束尾段', rows: [[0,0], [.042,.009], [.14,.042,.94,.035], [.26,.145,.86,.08],
      [.43,.355,.82,.11], [.56,.56,.83,.10], [.69,.76,.85,.075], [.82,.91,.91,.05],
      [.94,.982,.96,.017], [1,1]], hatch: .29,
  },
  noseS: {
    name: '凝露・測風錐', rows: [[0,0], [.04,.006], [.15,.025], [.29,.075], [.46,.18],
      [.59,.29], [.70,.42], [.79,.55], [.87,.68], [.93,.80], [.97,.92], [1,1]], hatch: .36,
  },
};

function hullProfile(rows, h, r0, r1) {
  const limit = Math.max(r0, r1);
  return rows.map(([t, f, aspect = 1, offset = 0]) => {
    const cosine = aspect < 1 ? Math.min(1, Math.abs(offset) * aspect / (1 - aspect ** 2)) : 1;
    const extent = Math.hypot(Math.sqrt(1 - cosine ** 2), aspect * cosine + Math.abs(offset));
    const r = t === 0 ? r0 : t === 1 ? r1 : Math.min(mix(r0, r1, f), limit * .996 / extent);
    return [h * t, r, r * aspect, offset * r];
  });
}

function canopy(a, profile, h, layout, inline) {
  const frames = layout.map((t, i) => {
    const half = (inline ? [.41,.65,.75,.64,.49,.34] : [.35,.60,.67,.57,.42,.24])[i];
    return [atHeight(profile, t * h), half, atHeight(profile, t * h)[1] * .061];
  });
  const glaze = (section, half, crown, t, raise) =>
    polar(section, half * t, 1, raise + crown * (1 - t * t));
  a.surface(a.root, 'Raised canopy coaming', frames.map(([s, half, crown]) => range(36).map(t =>
    glaze(s, half + .047, crown * .75, 2 * t - 1, .016))), 'dark_metal');
  for (let i = 0; i < frames.length - 1; i++) {
    const [s0, w0, c0] = frames[i];
    const [s1, w1, c1] = frames[i + 1];
    for (const sign of [-1, 1]) {
      const rows = [.065, .32, .68, .935].map(t => {
        const row = atHeight(profile, mix(s0[0], s1[0], t));
        const width = mix(w0, w1, t);
        const crown = mix(c0, c1, t);
        return range(8).map(u => glaze(row, width, crown, sign * mix(.045, .955, u), .022));
      });
      a.surface(a.root, 'Faceted laminated window', rows, 'glass', { reverse: sign < 0 });
    }
    a.surface(a.root, 'Canopy crown spine', [frames[i], frames[i + 1]].map(([s, w, c]) =>
      [-.055, 0, .055].map(t => glaze(s, w, c, t, .025))), 'bare_alu');
  }
  for (const [section, half, crown] of frames) {
    const band = [-.004, .004].map(dy => range(16).map(t =>
      glaze(atHeight(profile, section[0] + dy), half, crown, 2 * t - 1, .025)));
    a.surface(a.root, 'Glazing transverse frame', band, 'bare_alu');
  }
}

function body(T, d, r0, r1, id) {
  const design = bodyDesigns[id];
  const a = assembly(T, design.name);
  const h = d.h;
  const profile = hullProfile(design.rows, h, r0, r1);
  const r = Math.max(r0, r1);
  // Separate nose shoes and green lap bands at the same loft stations as the main skin.
  a.skin(a.root, 'Base lap band', profile.slice(0, 2), 'paint_b');
  a.skin(a.root, 'Riveted outer skins', profile.slice(1, -2), 'paint_a');
  a.skin(a.root, 'Forward skin break', profile.slice(-3, -1), 'bare_alu');
  a.skin(a.root, 'Terminal shoe', profile.slice(-2), id === 'cock' ? 'heat_metal' : 'paint_b');

  if (design.open) {
    a.skin(a.root, 'Open aluminium liner', [[0,r0*.91], [h*.14,r0*.92], [h*.8,r1*.92],
      [h,r1*.91]], 'bare_alu', { reverse: true });
    rim(a, a.root, 'Lower mating annulus', 0, r0, r0*.91, 'steel', false);
    rim(a, a.root, 'Upper mating annulus', h, r1, r1*.91, 'steel');
    for (const t of [.16,.49,.82]) sleeve(a, a.root, 'Internal hoop frame',
      h * (t - .012), h * (t + .012), mix(r0,r1,t)*.93, mix(r0,r1,t)*.87, 'dark_metal');
  } else {
    a.disk(a.root, 'Lower mating face', 0, r0, 'steel', false);
    a.disk(a.root, 'Upper terminal face', h, r1, id === 'cock' ? 'heat_metal' : 'steel');
  }
  const size = Math.min(r0 * .51, h * .34, atHeight(profile, h * design.hatch)[1] * .59);
  shellDetails(a, a.root, profile, { angle: 1.51, y: h * design.hatch, size, maxRadius: r,
    fasteners: Math.max(4, Math.min(9, Math.ceil(r0 * 6))) });
  for (const angle of [-1.52, 2.75, -2.75]) seamStrip(a, a.root, profile, angle,
    Math.min(.021, r0 * .024), h * .09, h * (id === 'cock' || id === 'noseS' ? .72 : .87),
    Math.max(5, Math.min(15, Math.round(h * 3 + r0 * 2))));
  if (design.canopy) canopy(a, profile, h, design.canopy, id === 'cockI');
  if (id === 'noseS') {
    for (const angle of [-1.14, 0, 1.14, Math.PI]) {
      const s = atHeight(profile, h * .52);
      a.rod(a.root, 'Recessed trim port collar', polar(s, angle, 1, -.009),
        polar(s, angle, 1, .003), .025, 'heat_metal');
      a.rod(a.root, 'Trim port insert', polar(s, angle, 1, .002),
        polar(s, angle, 1, .004), .018, 'dark_metal');
    }
  }
  return a.root;
}

function bay(T, d, r0, r1) {
  const a = assembly(T, '潮棧・雙扇貨艙');
  const h = d.h;
  const lo = h * .055;
  const hi = h * .945;
  const r = t => mix(r0, r1, t);
  sleeve(a, a.root, 'Aft bulkhead frame', 0, lo, r0, r0 * .82, 'bare_alu');
  sleeve(a, a.root, 'Forward bulkhead frame', hi, h, r1, r1 * .82, 'bare_alu');
  // Thin datum strips carry the exact attachment radii through the bevel.
  const edge0 = Math.min(r0*.18/4,lo/4,.008);
  const edge1 = Math.min(r1*.18/4,(h-hi)/4,.008);
  rim(a, a.root, 'Aft mating datum', 0, r0, r0 - edge0, 'steel', false);
  rim(a, a.root, 'Forward mating datum', h, r1, r1 - edge1, 'steel');

  const profile = [[lo,r(.055)], [h*.08,r(.08)], [h*.26,r(.26)], [h*.49,r(.49)],
    [h*.72,r(.72)], [h*.92,r(.92)], [hi,r(.945)]];
  const split = Math.PI / 2;
  for (const [side, from, to] of [[0, split, 3 * split], [-1,-split,-.005], [1,.005,split]]) {
    const node = side ? a.group(a.root, side < 0 ? 'bayL' : 'bayR', [side * r0, 0, 0]) : a.root;
    const shell = side ? a.group(node, 'Door hinge datum', [-side * r0, 0, 0]) : a.root;
    const arc = { from, to, segments: side ? 14 : 28 };
    const wall = profile.map(([y, radius]) => [y, radius * .962]);
    a.skin(shell, 'Cargo skin', profile, side ? 'paint_a' : 'paint_b', arc);
    a.skin(shell, 'Cabin lining', wall, 'bare_alu', { ...arc, reverse: true });
    for (const t of [.13,.37,.63,.87]) {
      const outer = r(t)*.969;
      const inner = r(t)*.915;
      const low = h*(t-.009);
      const high = h*(t+.009);
      const section = [[high,outer],[high,inner+.004],[high-.004,inner],[low,inner],[low,outer]];
      a.skin(shell, 'Visible channel rib', section, 'dark_metal', arc);
      for (const [angle, reverse] of [[from, false], [to, true]]) {
        a.plate(shell, 'Rib end shoe', section.map(([y,radius]) => [radius,y]),
          (radius,y) => polar([y,radius],angle), 'steel', reverse);
      }
    }
    rim(a, shell, 'Door lower trim', lo, profile[0][1], wall[0][1], 'steel', false, arc);
    rim(a, shell, 'Door upper trim', hi, profile.at(-1)[1], wall.at(-1)[1], 'steel', true, arc);
    for (const [angle, reverse] of [[from, false], [to, true]]) {
      a.surface(shell, 'Longitudinal edge return', profile.map(([y,radius]) =>
        [polar([y,radius*.962],angle), polar([y,radius],angle)]), 'steel', { reverse });
    }
    if (side) {
      shellDetails(a, shell, profile, { angle: side * .68, y: h * .52, size: r0 * .59, maxRadius: r0 });
      for (const t of [.17,.50,.83]) {
        const p = [side*r0*.98, h*t, 0];
        a.rod(shell, 'Door hinge knuckle', offset(p,[0,-.026,0]), offset(p,[0,.026,0]),
          r0 * .024, 'dark_metal');
        a.rod(a.root, 'Fixed hinge pin', offset(p,[0,-.043,0]), offset(p,[0,.043,0]),
          r0 * .013, 'steel');
      }
    }
  }
  for (const angle of [2.39,3.89]) {
    a.skin(a.root, 'Cargo restraint track', [[lo,r0*.938], [hi,r1*.938]], 'steel',
      { from: angle - .022, to: angle + .022, segments: 4, reverse: true });
  }
  return a.root;
}

function fair(T, d, r0, r1) {
  const a = assembly(T, '環層・分離罩座');
  const h = d.h;
  const deck = r1 * .82;
  const profile = [[0,r0], [h*.09,r0*.997], [h*.18,r0*.968], [h*.40,r0*.955],
    [h*.60,r1*.944], [h*.77,r1*.961], [h*.92,r1*.998], [h,r1]];
  a.skin(a.root, 'Adapter skirt', profile.slice(0, 5), 'paint_a');
  a.skin(a.root, 'Shell separation shoulder', profile.slice(4), 'paint_b');
  a.disk(a.root, 'Base interface', 0, r0, 'bare_alu', false);
  rim(a, a.root, 'Forward shell land', h, r1, deck, 'bare_alu');
  a.skin(a.root, 'Recessed deck wall', [[h*.63,deck], [h,deck]], 'carbon', { reverse: true });
  a.disk(a.root, 'Recessed payload deck', h*.63, deck, 'dark_metal');
  for (let i = 0; i < 8; i++) {
    const angle = turn * i / 8;
    a.skin(a.root, 'Segment release shoe', [[h*.63, r1*.87],[h*.75,r1*.91],[h*.94,r1*.96]],
      'steel', { from: angle - .08, to: angle + .08, segments: 6 });
  }
  jointBolts(a, a.root, h*.63, deck*.93, 16, 1);
  emblem(a, a.root, h*.45, (u,v) => polar(atHeight(profile,h*.47+v), .7+u/r0, 1, .004), 'paint_b');
  return a.root;
}


const jets = {
  jet0: {
    name: '微澗・微型渦輪', shell: [[.23,.90],[.29,.89],[.37,.88],[.45,.87],[.55,.84],
      [.67,.81],[.74,.80],[.82,.82],[.88,.88],[.92,.94]], throat: .68, bell: .24,
    exponent: 1.7, pipes: [[.7,.35,.70,1.35]], grade: .62, blades: 9,
  },
  jet1: {
    name: '細潮・短涵渦輪', shell: [[.29,.72],[.34,.76],[.42,.82],[.49,.87],[.57,.90],
      [.67,.91],[.76,.90],[.82,.91],[.88,.94],[.94,.98]], throat: .56, bell: .30,
    exponent: 1.2, pipes: [[1.91,.35,.68,2.6],[-1.91,.39,.64,-2.48]], grade: .69, blades: 13,
  },
  jet2: {
    name: '穿湍・雙管衝壓段', shell: [[.37,.75],[.42,.80],[.49,.87],[.53,.937],[.58,.956],
      [.68,.956],[.75,.946],[.82,.937],[.87,.94],[.94,.98]], throat: .73, bell: .38,
    exponent: 2.45, pipes: [[2.30,.45,.80,1.64],[-2.3,.45,.80,-1.64],[3.07,.52,.72,2.66]], grade: .74,
  },
  jetL: {
    name: '闊瀾・旁通渦扇', shell: [[.22,.90],[.29,.94],[.37,.956],[.47,.964],[.56,.966],
      [.66,.973],[.74,.97],[.81,.968],[.89,.98],[.95,.99]], throat: .81, bell: .24,
    exponent: .85, pipes: [[1.20,.28,.62,1.61],[-2.50,.36,.72,-1.68]], grade: .81, blades: 19,
  },
};

function vanes(a, parent, y, inner, outer, count, sweep, finish) {
  const height = outer * .07;
  for (let i = 0; i < count; i++) {
    const theta = i * turn / count;
    const blade = a.group(parent, 'Swept stator vane');
    blade.rotation.y = theta;
    const span = outer - inner;
    const width = span * .15;
    const section = [[-height*.42, inner], [height*.37, inner], [height*.51, inner + span*.38],
      [height*.48, outer], [height*.16, outer], [-height*.40, inner + span*.65]];
    const vane = a.prism(blade, 'Formed stator section', section, width, finish, 0, width*.10);
    // Skew the section across the span while retaining the cap triangles.
    const geometry = vane.geometry;
    const p = geometry.getAttribute('position');
    for (let k = 0; k < p.count; k++) p.setXYZ(k,
      p.getX(k) + (p.getZ(k) - inner) * sweep, p.getY(k) + y, p.getZ(k));
    geometry.computeVertexNormals();
    for (let k = 0; k < p.count; k += 3) {
      const first = new a.T.Vector3().fromBufferAttribute(p, k);
      const second = new a.T.Vector3().fromBufferAttribute(p, k + 1).sub(first);
      const width = second.length();
      const third = new a.T.Vector3().fromBufferAttribute(p, k + 2).sub(first);
      const tangent = second.clone().normalize();
      const bitangent = second.cross(third).normalize().cross(tangent);
      const uv = geometry.getAttribute('uv');
      uv.setXY(k, 0, 0);
      uv.setXY(k + 1, width, 0);
      uv.setXY(k + 2, third.dot(tangent), third.dot(bitangent));
    }
  }
}

function jet(T, d, r0, r1, id) {
  const s = jets[id];
  const a = assembly(T, s.name);
  const h = d.h;
  const bell = range(id === 'jet2' ? 16 : 13).map(t =>
    [s.bell * h * t, r0 * mix(1, s.throat, .33*t + .67*t**s.exponent)]);
  const gauge = Math.min(.013, r0 * .04);
  const inner = bell.map(([y, r]) => [y, r - gauge]);
  const [throatY, throatR] = bell.at(-1);
  a.skin(a.root, 'Formed exhaust bell', bell, 'heat_metal');
  a.skin(a.root, 'Continuous exhaust liner', [...inner,
    [throatY + h*.09, throatR - gauge], [throatY + h*.14, throatR * .81]], 'dark_metal', { reverse: true });
  rim(a, a.root, 'Thin exhaust lip', 0, r0, r0 - gauge, 'steel', false);
  const seamCount = { jet0: 5, jet1: 7, jet2: 10, jetL: 14 }[id];
  for (let i = 0; i < seamCount; i++) {
    const angle = turn * i / seamCount;
    const strip = bell.slice(1,-1).map(([y,r]) => [-1,0,1].map(w =>
      polar([y,r], angle + w*gauge*.27/r, 1, gauge*(w ? .05 : .19))));
    a.surface(a.root, 'Exhaust jacket weld', strip, 'heat_metal');
  }
  a.disk(a.root, 'Recessed exhaust core face', throatY + h*.14, throatR*.81, 'heat_metal', false);
  const jacket = [[throatY,throatR], ...s.shell.map(([t,f]) => [t*h,r1*f]), [h,r1]];
  a.skin(a.root, 'Hot nacelle shoulder', jacket.slice(0, 3), 'heat_metal');
  a.skin(a.root, 'Longitudinal nacelle panels', jacket.slice(2,-3), 'paint_a');
  a.skin(a.root, 'Airframe attachment collar', jacket.slice(-4), 'paint_b');
  const intake = r1 * s.grade;
  rim(a, a.root, 'Forward mating annulus', h, r1, intake, 'bare_alu');
  a.skin(a.root, 'Recessed duct wall', [[h*.65,intake*.91],[h*.82,intake*.94],
    [h*.96,intake*.98],[h,intake]], 'dark_metal', { reverse: true });
  a.disk(a.root, 'Intake plenum back', h*.65, intake*.91, 'dark_metal');
  if (s.blades) {
    a.skin(a.root, 'Conical fan spinner', [[h*.65,intake*.34],[h*.79,intake*.31],
      [h*.855,intake*.20],[h*.881,intake*.068]], 'steel');
    a.disk(a.root, 'Spinner cap', h*.881, intake*.068, 'steel');
    vanes(a, a.root, h*.765, intake*.27, intake*.929, s.blades, id === 'jetL' ? -.42 : .29, 'bare_alu');
    if (id === 'jetL') sleeve(a, a.root, 'Bypass splitter ring', h*.72, h*.78, intake*.74, intake*.713, 'steel');
  } else {
    for (const sign of [-1, 1]) a.prism(a.root, 'Diffuser divider',
      [[h*.651,-intake*.87],[h*.78,-intake*.82],[h*.89,-intake*.63],
        [h*.89,intake*.63],[h*.78,intake*.82],[h*.651,intake*.87]], intake*.075,
      'bare_alu', sign * intake*.23);
  }
  sleeve(a, a.root, 'Exhaust clamping band', throatY - h*.012, throatY + h*.015,
    throatR + gauge*1.55, throatR - gauge*.70, 'steel');
  for (const [angle, lo, hi, bend] of s.pipes) {
    const diameter = r1 * (id === 'jet0' ? .036 : id === 'jet1' ? .029 : .018);
    const low = atHeight(jacket, h * lo);
    const high = atHeight(jacket, h * hi);
    const points = [
      polar(low, angle, 1, -diameter*.25),
      polar(atHeight(jacket,h*(lo+.065)), angle, 1, diameter*1.05),
      polar(atHeight(jacket,h*mix(lo,hi,.62)), bend, 1, diameter*1.02),
      polar(high, bend, 1, -diameter*.25),
    ];
    a.pipe(a.root, 'External service return', points, diameter*.5, 'steel', 9);
    for (const [section, theta] of [[low,angle],[high,bend]]) {
      a.rod(a.root, 'Bulkhead service coupling', polar(section,theta,1,-diameter*.30),
        polar(section,theta,1,diameter*.72), diameter*.92, 'dark_metal', 6, diameter*.70);
    }
  }
  const mid = id === 'jet2' ? .65 : .61;
  shellDetails(a, a.root, jacket, { angle: .6, y: h*mid, size: Math.min(r1*.55,h*.32), maxRadius: r1 });
  seamStrip(a, a.root, jacket, -.66, r1*.019, h*mid, h*.91, 7);
  jointBolts(a, a.root, h*.989, r1*.91, id === 'jetL' ? 20 : 12, 1);
  return a.root;
}

function axialInlet(T, d, r0, r1, ram) {
  const a = assembly(T, ram ? '分峽・衝壓捕氣口' : '凝灣・錐式集氣口');
  const h = d.h;
  const shell = hullProfile(ram
    ? [[0,0],[.04,.04],[.14,.11],[.31,.23],[.51,.46],[.67,.62],[.79,.78],[.92,.94],[1,1]]
    : [[0,0],[.035,.015],[.13,.045],[.23,.10],[.38,.21],[.54,.35],[.68,.57],
      [.80,.78],[.90,.94],[.97,1],[1,1]], h, r0, r1);
  const opening = r1 * (ram ? .894 : .84);
  const bore = shell.map(([y,r]) => [y, r * mix(.76,opening / r1,y/h)]);
  a.skin(a.root, 'Duct carrier lower collar', shell.slice(0, 3), 'paint_b');
  a.skin(a.root, 'Converging outer cowl', shell.slice(2, -2), 'paint_a');
  a.skin(a.root, 'Metal leading edge cuff', shell.slice(-3), 'bare_alu');
  a.skin(a.root, 'Continuous open duct', bore, 'dark_metal', { reverse: true });
  rim(a, a.root, 'Base duct annulus', 0, r0, bore[0][1], 'steel', false);
  rim(a, a.root, 'Intake mouth annulus', h, r1, opening, 'bare_alu');
  const size = Math.min(r0*.52, r1*1.6, h*.30);
  shellDetails(a, a.root, shell, { angle: .85, y: h*.36, size, maxRadius: Math.max(r0,r1),
    fasteners: Math.min(10,Math.max(4,Math.ceil(r0*6))) });
  for (const azimuth of [-1.10,2.95]) seamStrip(a, a.root, shell, azimuth, size*.043,
    h*.13, h*.78, Math.min(14,Math.max(5,Math.ceil(r0*7))));
  if (ram) {
    a.prism(a.root, 'Wedge-shaped compression splitter', [
      [h*.39,-opening*.87],[h*.58,-opening*.99],[h*.93,-opening*.89],
      [h*.982,-opening*.64],[h*.982,opening*.64],[h*.93,opening*.89],
      [h*.58,opening*.99],[h*.39,opening*.87],
    ], opening*.18, 'heat_metal');
    for (const side of [-1,1]) a.rod(a.root, 'Splitter setting trunnion',
      [side*opening*.04,h*.57,0], [side*atHeight(bore,h*.57)[1]*1.015,h*.57,0],
      opening*.043, 'steel');
  } else {
    vanes(a, a.root, h*.77, opening*.25, atHeight(bore,h*.77)[1]*.994, 5, .12, 'bare_alu');
    a.skin(a.root, 'Vane centre fairing', [[h*.735,opening*.28],[h*.805,opening*.26],
      [h*.864,opening*.09]], 'dark_metal');
    a.disk(a.root, 'Vane centre nose', h*.864, opening*.09, 'steel');
    a.disk(a.root, 'Vane centre base', h*.735, opening*.28, 'steel', false);
  }
  return a.root;
}


const wings = {
  fin: { name: '針岬・定向尾片', layout: [[0,0,1,1],[.15,-.02,.83,.86],[.60,-.12,.39,.52],
    [.92,-.16,.19,.34],[1,-.12,.13,.21]], cuffs: .15 },
  finL: { name: '瀾檻・重型定翼', layout: [[0,0,1,1],[.17,-.025,.97,.96],[.38,-.072,.66,.78],
    [.71,-.13,.34,.56],[.94,-.18,.21,.38],[1,-.15,.15,.25]], cuffs: .17 },
  wing: { name: '開汊・折緣三角翼', layout: [[0,0,1,1],[.14,-.03,.96,.96],[.43,-.09,.77,.77],
    [.77,-.14,.30,.51],[.94,-.16,.16,.34],[1,-.14,.08,.25]], cuffs: .14 },
  wingS: { name: '掠桓・折肩後掠翼', layout: [[0,0,1,1],[.12,-.037,.89,.93],[.39,-.07,.65,.69],
    [.72,-.12,.44,.53],[.94,-.16,.29,.36],[1,-.13,.21,.23]], cuffs: .12 },
  wingL: { name: '長潯・巡航翼', layout: [[0,0,1,1],[.11,-.014,.98,.97],[.49,-.05,.91,.80],
    [.82,-.13,.75,.55],[.94,-.18,.51,.36],[1,-.16,.23,.24]], cuffs: .11 },
  wingX: { name: '遠汀・客機後掠翼', layout: [[0,0,1,1],[.09,-.03,.86,.93],[.34,-.2,.42,.58],
    [.7,-.46,-.05,.3],[.95,-.645,-.36,.17],[1,-.66,-.44,.12]], cuffs: .09 },
  strake: { name: '沿汐・貼體邊條', layout: [[0,0,1,1],[.21,-.025,.96,.76],[.42,-.047,.64,.65],
    [.74,-.091,.26,.48],[.93,-.14,.15,.34],[1,-.11,.10,.19]], cuffs: .21 },
  elevon: { name: '聽流・全幅控制翼', layout: [[0,0,1,1],[.15,.045,.94,.92],[.45,.09,.82,.76],
    [.83,.17,.69,.50],[.96,.20,.57,.39],[1,.26,.51,.26]], whole: true },
  canard: { name: '尋風・前掠前翼', layout: [[0,0,1,1],[.14,.045,.94,.91],[.37,.13,.88,.76],
    [.68,.26,.88,.54],[.92,.35,.91,.34],[1,.41,.83,.25]], whole: true },
  winglet: { name: '飛檐・分片尾翼', layout: [[0,0,1,1],[.16,-.035,.90,.88],[.45,-.10,.55,.68],
    [.72,-.14,.36,.49],[.94,-.17,.20,.34],[1,-.12,.13,.23]], rudder: [.36,-.065] },
  tail: { name: '汐碑・鉸接垂尾', layout: [[0,0,1,1],[.18,-.035,.94,.90],[.38,-.08,.74,.67],
    [.68,-.11,.44,.48],[.92,-.17,.24,.33],[1,-.15,.14,.23]], rudder: [.40,-.034] },
};

function station(layout, span) {
  const i = layout.findIndex(s => s[0] >= span);
  if (i <= 0) return i === 0 ? layout[0] : layout.at(-1);
  const [lo, hi] = [layout[i - 1], layout[i]];
  return lo.map((value, j) => mix(value, hi[j], (span - lo[0]) / (hi[0] - lo[0])));
}

const foilThickness = (f) => .075 + .925 * Math.sin(Math.PI * f ** .83) ** .77;

function aerofoil(a, parent, layout, finish, detail, sample = 3, caps = [true,true]) {
  const rows = layout.slice(1).flatMap((hi, i) => range(sample).slice(0, -1).map(t =>
    hi.map((v, j) => mix(layout[i][j], v, t))));
  rows.push(layout.at(-1));
  const foilPoint = ([span, tail, nose, thick], f, sign, lift = 0) =>
    [sign * (thick * foilThickness(f) + lift), mix(tail, nose, f), span];
  for (const sign of [-1,1]) {
    a.surface(parent, 'Tapered skin panel', rows.map(row => range(12).map(t =>
      foilPoint(row, mix(.08,.87,t),sign))), finish, { reverse: sign < 0 });
    a.surface(parent, 'Formed leading-edge metal wrap', rows.map(row =>
      range(5).map(t => foilPoint(row,mix(.87,1,t),sign))), 'bare_alu', { reverse: sign < 0 });
    a.surface(parent, 'Trailing edge folded seam', rows.map(row =>
      range(3).map(t => foilPoint(row,mix(0,.08,t),sign))), 'paint_b', { reverse: sign < 0 });
  }
  for (const [chord, reverse] of [[0,false],[1,true]]) {
    a.surface(parent, 'Skin edge return', rows.map(row =>
      [-1,1].map(sign => foilPoint(row,chord,sign))), 'steel', { reverse });
  }
  for (const [row, reverse, closed] of [[layout[0],true,caps[0]],[layout.at(-1),false,caps[1]]]) {
    if (!closed) continue;
    const cuts = [...range(3).map(t => .08*t), ...range(12).slice(1).map(t => mix(.08,.87,t)),
      ...range(5).slice(1).map(t => mix(.87,1,t))];
    a.plate(parent, 'Planar rib closure', [
      ...cuts.map(f => foilPoint(row,f,1).slice(0,2)),
      ...cuts.reverse().map(f => foilPoint(row,f,-1).slice(0,2)),
    ], (x,y) => [x,y,row[0]], 'dark_metal', reverse);
  }

  if (!detail) return;
  const lo = layout[0][0];
  const hi = layout.at(-1)[0];
  const center = station(layout,mix(lo,hi,.41));
  const chord = center[2] - center[1];
  const sideLength = Math.min(chord*.31, (hi-lo)*.29);
  for (const sign of [-1,1]) {
    const scale = Math.min(chord*.46, (hi-lo)*.38);
    const fit = (u,v,lift) => {
      const row = station(layout,center[0] + v);
      return foilPoint(row, .58 + sign*u/(row[2]-row[1]),sign,lift);
    };
    const plate = [[-.65,-.44],[.61,-.44],[.66,.25],[.41,.44],[-.65,.44]];
    a.plate(parent, 'Wing access cover gasket', plate.map(([u,v]) => [u*scale,v*sideLength]),
      (u,v) => fit(u,v,.0042), 'dark_metal', false, 2);
    a.plate(parent, 'Green recessed spar cover', plate.map(([u,v]) => [u*scale*.92,v*sideLength*.90]),
      (u,v) => fit(u,v,.0056), 'paint_b', false, 2);
    emblem(a,parent,Math.min(scale,sideLength)*.84,(u,v) => fit(u,v,.0074),'bare_alu');
    const strip = rows.map(row => [.844,.851,.858].map(f => foilPoint(row,f,sign,.0014)));
    a.surface(parent, 'Raised overlap at leading edge', strip, 'steel', { reverse: sign < 0 });
    const count = Math.min(13, Math.max(5, Math.round((hi-lo)*4)));
    const pin = Math.min(.008, chord*.012);
    for (const t of range(count - 1)) {
      const row = station(layout,mix(lo,hi,mix(.045,.94,t)));
      a.rod(parent,'Countersunk leading edge rivet',foilPoint(row,.851,sign,.0008),
        foilPoint(row,.851,sign,.0026),pin,'steel',8,pin*.77);
    }
  }
}

function flightSurface(T, d, id, r0, r1) {
  const s = wings[id];
  const a = assembly(T, s.name);
  const h = d.h;
  const z = d.depth;
  const stations = s.layout.map(([span, rear, front, thickness]) =>
    [span*z,rear*h,front*h,thickness*mix(r0,r1,span)]);
  if (s.whole || s.rudder) {
    const rootSpan = (s.whole ? s.layout[1][0] : .035) * z;
    const rootSection = station(stations,rootSpan);
    const remaining = [rootSection,...stations.filter(row => row[0] > rootSpan)];
    const hingeAt = span => s.whole ? h * (id === 'canard' ? .63 : .48)
      : h * mix(...s.rudder,span/z);
    const pivot = [0,hingeAt(rootSpan),rootSpan];
    const moving = a.group(a.root,'move_control',pivot);
    const datum = a.group(moving,'Unrotated skin coordinates',pivot.map(v => -v));
    // Local Z follows the straight hinge line even where the trailing edge is swept.
    const slope = (hingeAt(z) - hingeAt(rootSpan)) / (z - rootSpan);
    const angle = -Math.atan(slope);
    moving.rotation.x = angle;
    datum.position.set(0,-pivot[1],-pivot[2]).applyAxisAngle(new T.Vector3(1,0,0),-angle);
    datum.rotation.x = -angle;
    if (s.whole) {
      const fixed = [stations[0], rootSection];
      const movingRows = remaining.map((row,i) => i ? row : [row[0]+z*.007,...row.slice(1)]);
      aerofoil(a,a.root,fixed,'paint_b',false,3);
      aerofoil(a,datum,movingRows,'paint_a',true,3);
      a.rod(moving,'Pitch journal',[0,0,-z*.055],[0,0,z*.075],r0*.45,'steel');
    } else {
      const gap = h*.005;
      const cuts = remaining.map(row => [row, Math.min(row[2] - gap*2, hingeAt(row[0]))]);
      const front = cuts.map(([row,y]) => [row[0],y+gap,row[2],row[3]]);
      const rear = cuts.map(([row,y]) => [row[0],row[1],y-gap,row[3]*.64]);
      aerofoil(a,a.root,[stations[0],rootSection],'paint_b',false,2);
      const sample = id === 'winglet' ? 1 : 2;
      aerofoil(a,a.root,front,'paint_a',true,sample);
      aerofoil(a,datum,rear,'paint_b',false,sample);
      const hingeLength = Math.hypot(z-rootSpan, hingeAt(z)-pivot[1]);
      for (const t of [.14,.47,.79]) {
        const at = t*hingeLength;
        a.rod(moving,'Rudder hinge bearing',[0,0,at-z*.018],[0,0,at+z*.018],r0*.33,'steel');
      }
    }
  } else {
    const cuff = s.cuffs*z;
    aerofoil(a,a.root,stations.filter(row => row[0] <= cuff+1e-9),'paint_b',false,3,[true,false]);
    aerofoil(a,a.root,stations.filter(row => row[0] >= cuff-1e-9),'paint_a',true,4,[false,true]);
  }
  return a.root;
}

const rectangle = (y0,y1,z0,z1) => [[y0,z0],[y1,z0],[y1,z1],[y0,z1]];

function pylon(T, d, r0) {
  const a = assembly(T, '桁棧・翼下吊接座');
  const { h, depth:z } = d;
  a.prism(a.root,'Wing hardpoint saddle',rectangle(0,h,0,z*.20),2*r0,'paint_b',0,0);
  a.prism(a.root,'Tapered load web',[[h*.06,z*.12],[h*.92,z*.10],[h*.83,z*.30],
    [h*.69,z*.91],[h*.31,z*.91],[h*.16,z*.63]],r0*1.46,'paint_a');
  a.prism(a.root,'Podded equipment mounting face',rectangle(h*.28,h*.72,z*.89,z),r0*1.7,'bare_alu',0,0);
  for (const sign of [-1,1]) {
    const x = sign*r0*.741;
    a.prism(a.root,'Inspection insert',[[h*.24,z*.24],[h*.69,z*.24],[h*.61,z*.64],
      [h*.47,z*.71],[h*.30,z*.53]],r0*.075,'dark_metal',x);
    emblem(a,a.root,h*.24,(u,v) => [x+sign*r0*.044,h*.46+u*sign,z*.44+v],'bare_alu');
    for (const t of [.31,.43,.55,.65]) {
      a.rod(a.root,'Saddle recessed bolt',[sign*r0*.97,t*h,z*.09],
        [sign*r0,t*h,z*.09],r0*.115,'steel',6,r0*.089);
    }
  }
  return a.root;
}

function grid(T, d, r0) {
  const a = assembly(T, '縷川・交錯格翼');
  const { h, depth:z } = d;
  const y0 = h*.14;
  const y1 = h*.86;
  const z0 = z*.13;
  const rail = Math.min(h,z)*.048;
  const mid = h*.50;
  a.prism(a.root,'Trunnion root socket',rectangle(0,h,0,z*.13),2*r0,'paint_b',0,0);
  const control = a.group(a.root,'move_control',[0,mid,z*.11]);
  const datum = a.group(control,'Lattice frame datum',[0,-mid,-z*.11]);
  a.prism(datum,'Root girder',rectangle(y0,y1,z0,z0+rail),r0*1.80,'steel');
  a.prism(datum,'Tip girder',rectangle(y0,y1,z-rail,z),r0*1.6,'steel',0,0);
  for (const y of [y0,y1-rail]) {
    a.prism(datum,'Chord edge rail',rectangle(y,y+rail,z0+rail,z-rail),r0*1.75,'paint_a');
  }
  const begin = z0+rail;
  const end = z-rail;
  const bottom = y0+rail;
  const top = y1-rail;
  const step = (top-bottom)/4;
  const band = rail*.48;
  for (let j = 1; j < 4; j++) {
    const y = bottom+j*step;
    a.prism(datum,'Continuous lattice spar',rectangle(y-band/2,y+band/2,begin,end),r0*.95,'heat_metal');
  }
  for (let j = 0; j < 4; j++) {
    const low = bottom+j*step+(j ? band/2 : 0);
    const high = bottom+(j+1)*step-(j===3 ? 0 : band/2);
    for (let i = 1; i <= 5; i++) {
      const zc = mix(begin,end,i/6);
      const tilt = (j%2===0 ? 1 : -1)*rail*.86;
      a.prism(datum,'Alternating louver web',
        [[low,zc-band],[high,zc-band+tilt],[high,zc+band+tilt],[low,zc+band]],r0*.82,'steel',0,.0011);
    }
  }
  a.rod(control,'Deployment shaft',[-r0*.91,0,0],[r0*.91,0,0],r0*.48,'steel');
  emblem(a,datum,rail*.80,(u,v) => [r0*.901,mid+u,z0+rail*.52+v],'paint_b');
  return a.root;
}

function abrake(T, d, r0) {
  const a = assembly(T, '斷流・開面減速板');
  const { h, depth:z } = d;
  const pivot = [0,h*.934,z*.43];
  a.prism(a.root,'Mounting backplate',rectangle(0,h,0,z*.27),r0*1.95,'paint_b',0,0);
  const brake = a.group(a.root,'brake',pivot);
  const datum = a.group(brake,'Brake panel datum',pivot.map(value => -value));
  a.prism(datum,'Clipped brake panel',[[h*.035,z*.53],[h*.098,z*.34],[h*.95,z*.37],
    [h*.96,z*.78],[h*.87,z],[h*.18,z],[h*.052,z*.81]],r0*1.92,'paint_a',0,0);
  for (const t of [.19,.42,.65,.84]) {
    a.prism(datum,'Panel stiffening jog',
      [[h*t,z*.32],[h*(t+.025),z*.33],[h*(t+.085),z*.94],[h*(t+.058),z*.94]],
      r0*1.35,'bare_alu',0,.0015);
  }
  a.rod(brake,'Upper hinge shaft',[-r0,0,0],[r0,0,0],r0*.34,'steel');
  for (const sign of [-1,1]) {
    a.rod(a.root,'Hinge bracket pin',[sign*r0*.70,pivot[1],z*.22],
      [sign*r0*.70,pivot[1],z*.42],r0*.22,'dark_metal');
    const x = sign*r0*.55;
    a.rod(a.root,'Linear actuator barrel',[x,h*.42,z*.20],[x,h*.62,z*.29],r0*.18,'dark_metal');
    a.rod(datum,'Actuator ram',[x,h*.57,z*.27],[x,h*.74,z*.40],r0*.095,'steel');
    emblem(a,datum,r0*1.06,(u,v) => [sign*r0*.965,h*.52+sign*u,z*.68+v],'paint_b');
  }
  return a.root;
}

function sideInlet(T, d, r0) {
  const a = assembly(T, '側汊・扁口集氣盒');
  const { h, depth:z } = d;
  const profile = [[0,r0*.83,z*.37,z*.37],[h*.10,r0*.82,z*.36,z*.36],
    [h*.22,r0*.78,z*.32,z*.36],[h*.38,r0*.81,z*.31,z*.42],
    [h*.52,r0*.87,z*.32,z*.52],[h*.68,r0*.92,z*.34,z*.58],
    [h*.82,r0*.97,z*.375,z*.61],[h*.94,r0,z*.39,z*.61],[h,r0*.98,z*.385,z*.61]];
  const power = .55;
  const mouth = profile.at(-1);
  const bore = profile.map(([y,x,r,c]) => [y,x*.83,r*.82,c]);
  a.skin(a.root,'Conformal base fairing',profile.slice(0,3),'paint_b',{power});
  a.skin(a.root,'Swept rectangular cowl',profile.slice(2,-2),'paint_a',{power});
  a.skin(a.root,'Rounded metal capture lip',profile.slice(-3),'bare_alu',{power});
  a.skin(a.root,'Blended duct interior',bore,'dark_metal',{power,reverse:true});
  for (const [i,top] of [[0,false],[profile.length-1,true]]) {
    a.surface(a.root,'Open duct annulus',[profile[i],bore[i]].map(row => range(48).map(t =>
      polar(row,t*turn,power))), 'steel', { reverse: !top, wrap:true });
  }
  a.prism(a.root,'Flush installation rail',rectangle(0,h*.34,0,z*.085),r0*.95,'paint_b',0,0);
  for (const side of [-1,1]) {
    a.prism(a.root,'Intake guide vane',[[h*.69,z*.35],[h*.9,z*.34],[h*.97,z*.43],
      [h*.84,z*.83],[h*.72,z*.83]],r0*.12,'bare_alu',side*r0*.23);
  }
  emblem(a,a.root,r0*.62,(u,v) => {
    const row = atHeight(profile,h*.65+v);
    return polar(row,u/mouth[1],power,.005);
  },'paint_b');
  return a.root;
}

export const parts = {
  cock: (T,d,r0,r1) => body(T,d,r0,r1,'cock'),
  cockI: (T,d,r0,r1) => body(T,d,r0,r1,'cockI'),
  fuse: (T,d,r0,r1) => body(T,d,r0,r1,'fuse'),
  jet1: (T,d,r0,r1) => jet(T,d,r0,r1,'jet1'),
  jet2: (T,d,r0,r1) => jet(T,d,r0,r1,'jet2'),
  jet0: (T,d,r0,r1) => jet(T,d,r0,r1,'jet0'),
  jetL: (T,d,r0,r1) => jet(T,d,r0,r1,'jetL'),
  bay,
  pylon,
  tube: (T,d,r0,r1) => body(T,d,r0,r1,'tube'),
  nose: (T,d,r0,r1) => body(T,d,r0,r1,'nose'),
  fair,
  fin: (T,d,r0,r1) => flightSurface(T,d,'fin',r0,r1),
  finL: (T,d,r0,r1) => flightSurface(T,d,'finL',r0,r1),
  wing: (T,d,r0,r1) => flightSurface(T,d,'wing',r0,r1),
  elevon: (T,d,r0,r1) => flightSurface(T,d,'elevon',r0,r1),
  grid,
  abrake,
  inlet: sideInlet,
  inletN: (T,d,r0,r1) => axialInlet(T,d,r0,r1,false),
  winglet: (T,d,r0,r1) => flightSurface(T,d,'winglet',r0,r1),
  tailc: (T,d,r0,r1) => body(T,d,r0,r1,'tailc'),
  noseS: (T,d,r0,r1) => body(T,d,r0,r1,'noseS'),
  wingS: (T,d,r0,r1) => flightSurface(T,d,'wingS',r0,r1),
  wingX: (T,d,r0,r1) => flightSurface(T,d,'wingX',r0,r1),
  wingL: (T,d,r0,r1) => flightSurface(T,d,'wingL',r0,r1),
  strake: (T,d,r0,r1) => flightSurface(T,d,'strake',r0,r1),
  canard: (T,d,r0,r1) => flightSurface(T,d,'canard',r0,r1),
  tail: (T,d,r0,r1) => flightSurface(T,d,'tail',r0,r1),
  inletR: (T,d,r0,r1) => axialInlet(T,d,r0,r1,true),
};

