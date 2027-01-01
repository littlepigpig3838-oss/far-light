const TAU = 2 * Math.PI;
const SIDES = 48;

const polar = (radius, y, angle) => [radius * Math.sin(angle), y, radius * Math.cos(angle)];
const mix = (a, b, t) => a + (b - a) * t;

function workshop(T, name) {
  const root = new T.Group();
  root.name = name;
  const materials = new Map();
  const up = new T.Vector3(0, 1, 0);
  const vector = (point) => new T.Vector3(...point);

  function mesh(parent, name, geometry, finish) {
    if (!materials.has(finish)) {
      materials.set(finish, new T.MeshStandardMaterial({ name: finish }));
    }
    const node = new T.Mesh(geometry, materials.get(finish));
    node.name = name;
    parent.add(node);
    return node;
  }

  function group(parent, name, position = [0, 0, 0]) {
    const node = new T.Group();
    node.name = name;
    node.position.set(...position);
    parent.add(node);
    return node;
  }

  function turn(parent, name, profile, finish) {
    const geometry = new T.LatheGeometry(profile.map(([r, y]) => new T.Vector2(r, y)), SIDES);
    const uv = geometry.getAttribute('uv');
    let distance = 0;
    for (let row = 0; row < profile.length; row++) {
      const [r, y] = profile[row];
      if (row > 0) distance += Math.hypot(r - profile[row - 1][0], y - profile[row - 1][1]);
      for (let column = 0; column <= SIDES; column++) {
        uv.setXY(column * profile.length + row, column / SIDES * TAU * r, distance);
      }
    }
    return mesh(parent, name, geometry, finish);
  }

  function disk(parent, name, radius, y, top, finish) {
    const geometry = new T.CircleGeometry(radius, SIDES);
    const position = geometry.getAttribute('position');
    const uv = geometry.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, position.getX(i), position.getY(i));
    geometry.rotateX(top ? -Math.PI / 2 : Math.PI / 2);
    geometry.translate(0, y, 0);
    return mesh(parent, name, geometry, finish);
  }

  function tube(parent, name, start, end, radius, finish, sides = SIDES, tip = radius) {
    const axis = vector(end).sub(vector(start));
    const length = axis.length();
    const geometry = new T.CylinderGeometry(tip, radius, length, sides);
    const uv = geometry.getAttribute('uv');
    const position = geometry.getAttribute('position');
    for (let i = 0; i < uv.count; i++) {
      if (i < 2 * (sides + 1)) {
        const edge = i <= sides ? tip : radius;
        uv.setXY(i, uv.getX(i) * TAU * edge, uv.getY(i) * Math.hypot(length, tip - radius));
      } else {
        uv.setXY(i, position.getX(i), position.getZ(i));
      }
    }
    const node = mesh(parent, name, geometry, finish);
    node.position.copy(vector(start).addScaledVector(axis, 0.5));
    node.quaternion.setFromUnitVectors(up, axis.normalize());
    return node;
  }

  function line(parent, name, points, radius, finish, segments = 9) {
    const path = new T.CatmullRomCurve3(points.map(vector), false, 'centripetal');
    const geometry = new T.TubeGeometry(path, segments, radius, 8);
    const uv = geometry.getAttribute('uv');
    const length = path.getLength();
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * length, uv.getY(i) * TAU * radius);
    return mesh(parent, name, geometry, finish);
  }

  // A solid polygon let into the skin. Its tangential coordinates are in metres.
  function plate(parent, name, outline, radiusAt, angle, depth, finish, divisions = 1) {
    const polygon = outline.map(([x, y]) => new T.Vector2(x, y));
    if (T.ShapeUtils.isClockWise(polygon)) polygon.reverse();
    const faces = T.ShapeUtils.triangulateShape(polygon, []);
    const positions = [];
    const texels = [];
    function vertex(point, rise, u, v) {
      const { x, y } = point;
      const r = radiusAt(y);
      positions.push(...polar(r + rise, y, angle + x / r));
      texels.push(u, v);
    }
    function skins(a, b, c) {
      for (const p of [a, b, c]) vertex(p, depth, p.x, p.y);
      for (const p of [a, c, b]) vertex(p, 0, -p.x, p.y);
    }
    for (const face of faces) {
      const [a, b, c] = face.map((i) => polygon[i]);
      const across = b.clone().sub(a).divideScalar(divisions);
      const along = c.clone().sub(a).divideScalar(divisions);
      const at = (i, j) => a.clone().addScaledVector(across, i).addScaledVector(along, j);
      for (let i = 0; i < divisions; i++) {
        for (let j = 0; j < divisions - i; j++) {
          skins(at(i, j), at(i + 1, j), at(i, j + 1));
          if (i + j < divisions - 1) skins(at(i + 1, j), at(i + 1, j + 1), at(i, j + 1));
        }
      }
    }
    let u = 0;
    for (let i = 0; i < polygon.length; i++) {
      const j = (i + 1) % polygon.length;
      const step = polygon[i].distanceTo(polygon[j]) / divisions;
      for (let k = 0; k < divisions; k++) {
        const from = polygon[i].clone().lerp(polygon[j], k / divisions);
        const to = polygon[i].clone().lerp(polygon[j], (k + 1) / divisions);
        const next = u + step;
        vertex(from, 0, u, 0);
        vertex(to, 0, next, 0);
        vertex(to, depth, next, depth);
        vertex(from, 0, u, 0);
        vertex(to, depth, next, depth);
        vertex(from, depth, u, depth);
        u = next;
      }
    }
    const geometry = new T.BufferGeometry();
    geometry.setAttribute('position', new T.Float32BufferAttribute(positions, 3));
    geometry.setAttribute('uv', new T.Float32BufferAttribute(texels, 2));
    geometry.computeVertexNormals();
    return mesh(parent, name, geometry, finish);
  }

  return { root, group, turn, disk, tube, line, plate };
}

function octagon(width, low, high, clip) {
  const x = width / 2;
  return [
    [-x + clip, low], [x - clip, low], [x, low + clip], [x, high - clip],
    [x - clip, high], [-x + clip, high], [-x, high - clip], [-x, low + clip],
  ];
}

// The stepped sill and split crest form the Haiyan maker's mark.
function crest(w, parent, at, angle, size, radiusAt, finish) {
  const strokes = [
    [[-.53, -.24], [-.09, -.24], [.18, -.42], [.52, -.42], [.52, -.22], [.23, -.22],
      [-.02, -.04], [-.53, -.04]],
    [[-.53, .08], [-.31, .08], [-.02, .39], [.09, .27], [-.22, -.008], [-.53, -.008]],
    [[.06, .08], [.22, .25], [.52, .25], [.52, .05], [.29, .05], [.20, -.035]],
  ];
  strokes.forEach((stroke, i) => {
    w.plate(parent, 'Haiyan crest stroke ' + (i + 1),
      stroke.map(([x, y]) => [x * size, at + y * size]), radiusAt, angle, .005, finish,
      size > .48 ? 3 : 2);
  });
}

function fastenerRows(w, parent, radiusAt, rows, count, size) {
  rows.forEach((y, row) => {
    for (let i = 0; i < count; i++) {
      const a = TAU * (i + row * .5) / count;
      const r = radiusAt(y);
      w.tube(parent, 'Flange bolt ' + (row + 1) + '.' + (i + 1),
        polar(r - size * .21, y, a), polar(r + size * .35, y, a),
        size, 'steel', 6, size * .84);
    }
  });
}

function weld(w, parent, name, radiusAt, y, width, height) {
  w.turn(parent, name, [
    [radiusAt(y - width) - height * .12, y - width],
    [radiusAt(y - width * .42) + height * .72, y - width * .42],
    [radiusAt(y + width * .28) + height, y + width * .28],
    [radiusAt(y + width) - height * .12, y + width],
  ], 'bare_alu');
}

function tank(T, d, r0, r1, spec) {
  const { h } = d;
  const w = workshop(T, spec.name);
  const shell = w.group(w.root, 'Pressure shell and bolt flanges');
  const rails = w.group(w.root, 'Longitudinal reinforcement');
  const service = w.group(w.root, 'Inspection and identification');
  const scale = Math.min(r0, r1);
  const flange = Math.min(h * .23, scale * spec.flange);
  const bevel = flange * .14;
  const inset = scale * spec.inset;
  const low = flange + bevel;
  const high = h - flange - bevel;
  const skin = (y) => mix(r0, r1, (y - low) / (high - low)) - inset;
  const rim0 = r0 - inset * .36;
  const rim1 = r1 - inset * .36;
  const landing0 = r0 * .994;
  const landing1 = r1 * .994;
  const join = spec.band * flange;

  w.turn(shell, 'Lower planar mating face and rolled edge', [
    [rim0 - inset * .38, 0], [landing0, 0], [r0, bevel], [rim0, bevel * 2],
  ], 'bare_alu');
  w.turn(shell, 'Deep blue lower flange', [
    [rim0, bevel * 2], [rim0, flange - bevel], [landing0, flange], [landing0, flange + bevel * .35],
    [skin(low), low],
  ], 'paint_b');
  w.turn(shell, 'Upper flange shoulder', [
    [skin(high), high], [landing1, h - flange - bevel * .35], [landing1, h - flange],
    [rim1, h - flange + bevel],
    [rim1, h - bevel * 2], [r1, h - bevel], [landing1, h], [rim1 - inset * .38, h],
  ], 'bare_alu');
  w.disk(shell, 'Lower mating closure', rim0 - inset * .38, 0, false, 'dark_metal');
  w.disk(shell, 'Upper mating closure', rim1 - inset * .38, h, true, 'dark_metal');
  w.turn(shell, 'Formed pressure skin', [[skin(low), low], [skin(high), high]], 'paint_a');

  const bolt = Math.min(scale * .021, flange * .103);
  const count = Math.round(10 * Math.sqrt(scale));
  fastenerRows(w, shell, () => rim0, [flange * .43, flange * .69], count, bolt);
  fastenerRows(w, shell, () => rim1, [h - flange * .67, h - flange * .43], count, bolt);
  w.turn(shell, 'Blue flange rolled bead', [
    [rim0 - inset * .01, join - bevel * .22], [rim0 + inset * .09, join],
    [rim0 + inset * .06, join + bevel * .18], [rim0 - inset * .01, join + bevel * .38],
  ], 'paint_b');

  const run = high - low;
  const seamWidth = Math.min(.009 * scale, run * .028);
  for (const t of spec.seams) {
    weld(w, shell, 'Circumferential weld ' + t, skin, low + run * t, seamWidth, inset * .09);
  }

  const railWidth = scale * spec.width;
  const railLow = low + run * spec.start;
  const railHigh = high - run * spec.end;
  for (let i = 0; i < spec.rails; i++) {
    const angle = TAU * (i + .5) / spec.rails;
    const splay = Math.min((railHigh - railLow) * .11, railWidth * .24);
    const z = railWidth / 2;
    w.plate(rails, 'Tapered stringer foot ' + (i + 1), [
      [-z, railLow], [z, railLow], [z * .73, railLow + splay], [z * .73, railHigh - splay],
      [z, railHigh], [-z, railHigh], [-z * .73, railHigh - splay], [-z * .73, railLow + splay],
    ], (y) => skin(y) - inset * .018, angle, inset * .29, 'dark_metal');
    w.plate(rails, 'Raised stringer web ' + (i + 1),
      octagon(railWidth * .47, railLow + splay * .42, railHigh - splay * .42, splay * .25),
      (y) => skin(y) + inset * .25, angle, inset * .42, 'bare_alu');
    for (const t of spec.saddles) {
      const y = low + run * t;
      const cap = Math.min(run * .027, railWidth * .22);
      w.plate(rails, 'Stringer splice ' + (i + 1) + '/' + t,
        octagon(railWidth * 1.17, y - cap, y + cap, cap * .37),
        (y) => skin(y) + inset * .15, angle, inset * .57, 'steel');
    }
  }

  const hatchY = low + run * spec.hatch;
  const hatchW = Math.min(scale * .18, run * .53);
  const hatchH = hatchW * .83;
  const hatchAngle = TAU * Math.round(spec.rails / 4) / spec.rails;
  w.plate(service, 'Inspection port surround',
    octagon(hatchW, hatchY - hatchH / 2, hatchY + hatchH / 2, hatchW * .14),
    (y) => skin(y) - inset * .012, hatchAngle, inset * .38, 'dark_metal');
  w.plate(service, 'Inspection port cover',
    octagon(hatchW * .78, hatchY - hatchH * .36, hatchY + hatchH * .36, hatchW * .09),
    (y) => skin(y) + inset * .33, hatchAngle, inset * .13, 'bare_alu');
  for (const side of [-1, 1]) {
    const angle = hatchAngle + side * hatchW * .34 / skin(hatchY);
    w.tube(service, 'Inspection port screw ' + side,
      polar(skin(hatchY) + inset * .38, hatchY, angle),
      polar(skin(hatchY) + inset * .52, hatchY, angle), hatchW * .053, 'steel', 6);
  }
  const markSize = Math.min(scale * .34, run * .57, scale * TAU / spec.rails * .53);
  const markY = low + run * spec.mark;
  crest(w, service, markY, 0, markSize, (y) => skin(y) + .0008, 'paint_b');
  return w.root;
}

const tankSpecs = {
  tank05: { name: '礫閘 HG-05', flange: .16, inset: .074, band: .83, rails: 8, width: .106,
    start: .08, end: .08, seams: [.17, .84], saddles: [], hatch: .5, mark: .5 },
  tank1: { name: '短汐 HG-10', flange: .18, inset: .057, band: .81, rails: 6, width: .122,
    start: .05, end: .10, seams: [.12, .88], saddles: [], hatch: .53, mark: .48 },
  tank2: { name: '雙埠 HG-20', flange: .18, inset: .064, band: .86, rails: 8, width: .094,
    start: .025, end: .035, seams: [.17, .52, .87], saddles: [.49], hatch: .33, mark: .63 },
  tank4: { name: '承潮 HG-40', flange: .20, inset: .057, band: .80, rails: 8, width: .127,
    start: .016, end: .026, seams: [.1, .36, .69, .92], saddles: [.34, .67],
    hatch: .18, mark: .78 },
  tankL1: { name: '低壘 HB-12', flange: .16, inset: .094, band: .88, rails: 10, width: .126,
    start: .06, end: .10, seams: [.22, .74], saddles: [.52], hatch: .42, mark: .54 },
  tankL2: { name: '汊灣 HB-25', flange: .17, inset: .067, band: .82, rails: 12, width: .075,
    start: .052, end: .08, seams: [.18, .48, .84], saddles: [.54], hatch: .30, mark: .63 },
  tankL: { name: '護岸 HB-50', flange: .20, inset: .091, band: .84, rails: 10, width: .114,
    start: .035, end: .035, seams: [.09, .28, .52, .76, .93], saddles: [.3, .57, .81],
    hatch: .38, mark: .68 },
  tankA: { name: '收潮 HB-32', flange: .22, inset: .083, band: .84, rails: 8, width: .154,
    start: .015, end: .06, seams: [.17, .68, .87], saddles: [.64], hatch: .42, mark: .43 },
  tankH1: { name: '沉箱 HX-30', flange: .155, inset: .105, band: .82, rails: 12, width: .122,
    start: .05, end: .042, seams: [.14, .37, .75, .90], saddles: [.43, .69],
    hatch: .29, mark: .58 },
  tankH: { name: '連堰 HX-60', flange: .18, inset: .093, band: .83, rails: 14, width: .098,
    start: .024, end: .038, seams: [.08, .25, .42, .62, .79, .94],
    saddles: [.29, .59, .84], hatch: .15, mark: .72 },
  tankHA: { name: '合汐 HX-43', flange: .20, inset: .094, band: .85, rails: 12, width: .142,
    start: .03, end: .07, seams: [.12, .40, .81], saddles: [.32, .71], hatch: .59, mark: .57 },
};

function thrustDeck(w, h, r, spec, cluster = false) {
  const frame = w.group(w.root, 'Fixed thrust deck');
  const depth = h * spec.skirt;
  const lower = h - depth;
  const lip = Math.min(depth * .14, r * .022);
  const wall = r * spec.wall;
  const ledge = h - lip * 3.5;
  const neck = r * spec.neck;
  const skirt = (y) => mix(neck, wall, (y - lower - lip) / (ledge - lower - lip));
  w.disk(frame, 'Machined upper mating face', r, h, true, 'bare_alu');
  w.turn(frame, 'Mounting flange', [
    [wall, ledge], [r - lip * .45, ledge + lip * .4], [r, h - lip], [r, h],
  ], 'steel');
  w.turn(frame, 'Load transfer skirt', [
    [neck, lower + lip], [wall, ledge],
  ], 'paint_a');
  w.turn(frame, 'Deep blue skirt hem', [
    [neck * .75, lower], [neck - lip, lower], [neck + lip, lower + lip * .36],
    [neck + lip, lower + lip * .88], [neck, lower + lip],
  ], 'paint_b');
  w.turn(frame, 'Under-skirt return', [
    [neck * .75, ledge], [neck * .75, lower],
  ], 'dark_metal');
  w.disk(frame, 'Recessed thrust plate', neck * .75, lower + h * .025, false, 'dark_metal');
  fastenerRows(w, frame, (y) => Math.min(r - lip * .35, wall + (y - ledge) * .4),
    [ledge + lip * .73, ledge + lip * 1.86], cluster ? 8 : 12, lip * .30);
  const railLow = lower + lip * 1.32;
  const railHigh = ledge - lip * .21;
  const width = r * spec.webWidth;
  for (let i = 0; i < spec.webs; i++) {
    const angle = TAU * (i + .5) / spec.webs;
    w.plate(frame, 'Skirt stringer ' + (i + 1), [
      [-width * .32, railLow], [width * .32, railLow], [width * .46, railLow + lip],
      [width * .5, railHigh], [-width * .5, railHigh], [-width * .46, railLow + lip],
    ], (y) => skirt(y) - lip * .12, angle, lip * .57, 'dark_metal');
  }
  crest(w, frame, (railLow + railHigh) / 2, 0,
    Math.min(r * .26, (railHigh - railLow) * .80), (y) => skirt(y) + .001, 'paint_b');
  return frame;
}

function bell(w, parent, radius, h, spec, cluster = false) {
  const nozzleEnd = h * spec.bell;
  const throat = radius * spec.throat;
  const chamber = radius * spec.chamber;
  const thickness = radius * .024;
  const exitLip = thickness * .54;
  const rows = cluster ? 4 : 9;
  const wall = (t) => throat + (radius - throat) *
    (1 - t) * (1 - spec.flare * t + spec.curl * t * t);
  const outside = [[radius, 0]];
  if (!cluster) outside.push([radius - thickness * .17, exitLip]);
  for (let row = 1; row <= rows; row++) {
    const t = row / rows;
    outside.push([wall(t), nozzleEnd * t]);
  }
  const inner = outside.slice(cluster ? 1 : 2).map(([r, y]) => [r - thickness, y]);
  const injectorY = h * spec.injector;
  const shoulderY = mix(nozzleEnd, injectorY, .34);
  const chamfer = (injectorY - shoulderY) * .10;
  w.turn(parent, 'Contoured bell outer wall', outside, 'heat_metal');
  w.turn(parent, 'Throat and chamber jacket', [
    [throat, nozzleEnd], [chamber, shoulderY],
    ...(cluster ? [] : [[chamber, injectorY - chamfer]]), [chamber - thickness, injectorY],
  ], 'steel');
  w.disk(parent, 'Injector upper face', chamber - thickness, injectorY, true, 'dark_metal');
  w.turn(parent, 'Thin machined exit lip', [
    [radius - thickness, 0], [radius, 0],
  ], 'steel');
  const chamberInner = throat - thickness;
  w.turn(parent, 'Continuous internal liner', [
    [chamberInner, shoulderY], ...inner.reverse(), [radius - thickness, 0],
  ], 'heat_metal');
  w.disk(parent, 'Recessed injector face', chamberInner, shoulderY, false, 'dark_metal');
  if (!cluster) {
    for (const t of spec.bands) {
      const y = nozzleEnd * t;
      // Sample the fabricated section so the weld feet stay seated on the faceted bell.
      const skin = (at) => {
        const upper = outside.findIndex((point) => point[1] >= at);
        const [rA, yA] = outside[upper - 1];
        const [rB, yB] = outside[upper];
        return mix(rA, rB, (at - yA) / (yB - yA));
      };
      weld(w, parent, 'Bell jacket joint ' + t, skin, y, thickness * .52, thickness * .32);
    }
  }
  return { nozzleEnd, throat, chamber, shoulderY, injectorY };
}

function engine(T, d, r0, r1, spec) {
  const { h } = d;
  const w = workshop(T, spec.name);
  const frame = thrustDeck(w, h, r1, spec);
  const pivotY = h * spec.pivot;
  const lowerDeck = h * (1 - spec.skirt);
  const anchor = spec.gimbal ? w.group(w.root, 'move_gimbal', [0, pivotY, 0]) : w.root;
  const moving = w.group(anchor, 'Combustion and feed assembly', [0, spec.gimbal ? -pivotY : 0, 0]);
  const shape = bell(w, moving, r0, h, spec);
  w.tube(frame, 'Fixed thrust journal', [0, pivotY, 0], [0, lowerDeck + h * .045, 0],
    shape.chamber * .78, 'dark_metal');
  w.turn(moving, 'Injector clamp', [
    [shape.chamber, shape.injectorY - .027], [shape.chamber * 1.17, shape.injectorY - .024],
    [shape.chamber * 1.17, shape.injectorY + .017], [shape.chamber * .82, shape.injectorY + .025],
  ], 'bare_alu');
  w.tube(moving, 'Thrust neck', [0, shape.injectorY, 0], [0, pivotY + .017, 0],
    shape.chamber * .67, 'steel', SIDES, shape.chamber * .59);

  for (const [i, pump] of spec.pumps.entries()) {
    const [angle, height, reach, orientation, size, returnAngle] = pump;
    const y = h * height;
    const r = r1 * reach;
    const p = polar(r, y, angle);
    const pr = r0 * size;
    const dir = orientation === 'upright' ? [0, 1, 0] :
      polar(1, 0, orientation === 'tangent' ? angle + Math.PI / 2 : angle);
    const along = (offset) => p.map((v, j) => v + offset * dir[j]);
    w.tube(moving, 'Machined pump casing ' + i, along(-pr * .8), along(pr * .75),
      pr, 'bare_alu');
    w.tube(moving, 'Pump volute cover ' + i, along(pr * .69), along(pr * 1.04),
      pr * 1.05, 'dark_metal', SIDES, pr * .73);
    const support = polar(shape.chamber * .91, h * spec.support, angle);
    w.tube(moving, 'Pump load strut ' + i, support, p, pr * .45, 'dark_metal', 8);
    const inlet = polar(r1 * (reach + .062), lowerDeck + h * .028, angle + returnAngle * .22);
    w.tube(frame, 'Feed deck bulkhead union ' + i, inlet,
      [inlet[0], inlet[1] + h * .035, inlet[2]], pr * .59, 'steel', 12);
    w.line(moving, 'High-side feed ' + i, [
      inlet, polar(r1 * (reach + .08), y + pr * 1.7, angle + returnAngle * .25),
      along(pr * .76),
    ], pr * .33, 'steel', 7);
    const outletY = mix(shape.nozzleEnd, shape.shoulderY, .51);
    const outletR = mix(shape.throat, shape.chamber, .51);
    const drain = along(-pr * .68);
    w.line(moving, 'Regenerative cooling return ' + i, [
      drain,
      polar(mix(r, outletR, .29), mix(drain[1], outletY, .38), angle + returnAngle * .46),
      polar(outletR + pr * .51, mix(drain[1], outletY, .77), angle + returnAngle * .83),
      polar(outletR * .98, outletY, angle + returnAngle),
    ], pr * .24, 'steel', 9);
  }

  if (spec.gimbal) {
    const yoke = shape.chamber * .87;
    for (const sign of [-1, 1]) {
      const x = yoke * sign;
      w.tube(anchor, 'Gimbal trunnion ' + sign, [x * .58, 0, 0], [x * 1.26, 0, 0],
        r0 * .060, 'steel', 12);
    }
    for (const [i, angle] of spec.gimbal.entries()) {
      const top = polar(r1 * (spec.neck - .075), lowerDeck + h * .022, angle);
      const end = polar(shape.chamber * 1.03, shape.injectorY - .009, angle);
      const middle = top.map((v, j) => mix(v, end[j], .59));
      const act = w.group(frame, 'move_actuator_' + (i + 1), top);
      const local = (point) => point.map((v, j) => v - top[j]);
      w.tube(frame, 'Actuator clevis ' + i, top,
        [top[0], top[1] + h * .032, top[2]], r0 * .070, 'dark_metal', 12);
      w.tube(act, 'Hydraulic actuator barrel', [0, 0, 0], local(middle), r0 * .052, 'dark_metal', 12);
      w.tube(act, 'Hydraulic actuator rod', local(middle), local(end), r0 * .023, 'steel', 12);
    }
  }
  return w.root;
}

const engines = {
  lance: { name: '錨脊 HE-19', skirt: .20, wall: .94, neck: .67, webs: 8, webWidth: .078,
    bell: .61, throat: .32, chamber: .49, flare: .05, curl: .09, injector: .729,
    bands: [.79], pivot: .773, support: .67,
    pumps: [[1.18, .690, .42, 'upright', .16, .36], [3.66, .714, .32, 'radial', .11, -.54]],
    gimbal: [.38, 2.44, 4.49] },
  atlas: { name: '厚浦 HE-31', skirt: .25, wall: .92, neck: .65, webs: 10, webWidth: .091,
    bell: .49, throat: .35, chamber: .49, flare: .48, curl: .14, injector: .639,
    bands: [.34, .70], pivot: .708, support: .575,
    pumps: [[1.04, .617, .49, 'tangent', .108, -.56], [4.16, .617, .49, 'tangent', .108, -.56]],
    gimbal: [2.67, 5.62] },
  dawn: { name: '引汐 HE-22', skirt: .17, wall: .97, neck: .78, webs: 6, webWidth: .111,
    bell: .51, throat: .39, chamber: .51, flare: .28, curl: .22, injector: .697,
    bands: [.60], pivot: .777, support: .632,
    pumps: [[-.81, .665, .47, 'radial', .141, .81]],
    gimbal: [.86, 3.70] },
  ember: { name: '灼礫 HE-24', skirt: .147, wall: .96, neck: .55, webs: 6, webWidth: .073,
    bell: .58, throat: .42, chamber: .56, flare: .68, curl: .12, injector: .747,
    bands: [.24, .43, .63], pivot: .787, support: .71,
    pumps: [[2.85, .718, .43, 'tangent', .142, 1.16]] },
  mammoth: { name: '鎮堤 HE-44', skirt: .28, wall: .94, neck: .82, webs: 12, webWidth: .110,
    bell: .46, throat: .41, chamber: .55, flare: .25, curl: -.13, injector: .602,
    bands: [.37], pivot: .655, support: .556,
    pumps: [[.83, .59, .55, 'upright', .102, -.51], [2.87, .568, .56, 'radial', .092, .66],
      [4.86, .59, .55, 'upright', .102, -.51]],
    gimbal: [1.76, 5.71] },
};

function quad(T, { h }, r0, r1) {
  const spec = { skirt: .23, wall: .96, neck: .91, webs: 12, webWidth: .094,
    bell: .44, throat: .36, chamber: .52, flare: .39, curl: .05, injector: .65 };
  const w = workshop(T, '四口潮門 HX-84');
  const frame = thrustDeck(w, h, r1, spec, true);
  const cluster = w.group(w.root, 'Four-chamber thrust cluster');
  const reach = r0 * .56;
  const exit = r0 - reach;
  const headY = h * spec.injector;
  const deckY = h * (1 - spec.skirt);
  w.tube(frame, 'Central distribution drum', [0, headY, 0], [0, deckY + h * .037, 0],
    r1 * .25, 'dark_metal', SIDES, r1 * .29);
  for (let i = 0; i < 4; i++) {
    const angle = Math.PI / 4 + i * Math.PI / 2;
    const module = w.group(cluster, 'Combustion module ' + (i + 1), polar(reach, 0, angle));
    const shape = bell(w, module, exit, h, spec, true);
    w.tube(module, 'Chamber load post', [0, headY, 0], [0, deckY + h * .033, 0],
      shape.chamber * .79, 'steel', 8);
    const pump = polar(r1 * .23, headY + h * .046, angle);
    const end = polar(reach * .68, pump[1], angle);
    w.tube(frame, 'Radial pump housing ' + (i + 1), pump, end, exit * .124, 'bare_alu', 12);
    w.line(cluster, 'Manifold branch ' + (i + 1), [
      end, polar(reach * .87, headY + h * .019, angle + .18),
      polar(reach, headY - h * .029, angle + .15),
      polar(reach, headY - h * .047, angle),
    ], exit * .062, 'steel', 6);
  }
  return w.root;
}

export const parts = {
  tank1: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tank1),
  tank2: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tank2),
  tank4: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tank4),
  tankL2: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankL2),
  tankL: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankL),
  tankA: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankA),
  tank05: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tank05),
  tankL1: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankL1),
  tankH1: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankH1),
  tankH: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankH),
  tankHA: (T, d, r0, r1) => tank(T, d, r0, r1, tankSpecs.tankHA),
  lance: (T, d, r0, r1) => engine(T, d, r0, r1, engines.lance),
  atlas: (T, d, r0, r1) => engine(T, d, r0, r1, engines.atlas),
  dawn: (T, d, r0, r1) => engine(T, d, r0, r1, engines.dawn),
  ember: (T, d, r0, r1) => engine(T, d, r0, r1, engines.ember),
  mammoth: (T, d, r0, r1) => engine(T, d, r0, r1, engines.mammoth),
  quad,
};

